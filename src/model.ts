// 2D board geometry → printable relief solid (manifold-3d).
import type { ManifoldToplevel, Manifold, CrossSection as CS } from 'manifold-3d';
import { buildStencil, type StencilSettings } from './stencil';
import { widenThin } from './silk';
import { ringArea, type BoardGeometry, type Ring } from './geometry';

export interface ModelSettings {
  /** Substrate thickness, mm. */
  substrate: number;
  /** Copper relief height above the substrate, mm. */
  relief: number;
  /** Which copper layer forms the relief. */
  side: 'top' | 'bottom';
  /** Also split the board into per-filament bodies with the silkscreen inlaid. */
  silk?: SilkSettings;
}

export interface SilkSettings {
  /** Legend on the flat underside, on the copper side, or both. */
  under: boolean;
  over: boolean;
  /** Inlay depth, mm. */
  depth: number;
  /** Strokes thinner than this are widened, mm. */
  minWidth: number;
}

export type BodyName = 'substrate' | 'copper' | 'silkscreen';
export interface Body {
  name: BodyName;
  mesh: MeshData;
}

export interface MeshData {
  positions: Float32Array; // xyz per vertex, mm
  indices: Uint32Array; // 3 per triangle
  volume: number;
  triangles: number;
}

const HOLE_SEGMENTS_TOL = 0.01;

function circleSegments(r: number) {
  const step = r > HOLE_SEGMENTS_TOL ? 2 * Math.acos(1 - HOLE_SEGMENTS_TOL / r) : Math.PI / 4;
  return Math.max(12, Math.ceil((2 * Math.PI) / step));
}

/**
 * Single-sided relief board: substrate in the board outline, copper raised on
 * top of it (clipped to the outline), every drill and slot cut through both.
 * Bottom copper is mirrored so the relief reads correctly from the printed side.
 */
export function buildRelief(m: ManifoldToplevel, g: BoardGeometry, s: ModelSettings): { mesh: MeshData; bodies?: Body[]; warnings: string[] } {
  const warnings: string[] = [];
  const trash: { delete(): void }[] = [];
  const keep = <T extends { delete(): void }>(x: T) => (trash.push(x), x);
  const cs = (rings: Ring[]) => keep(rings.length ? new m.CrossSection(rings, 'NonZero') : m.CrossSection.square(0));

  try {
    if (!g.outline.length) throw new Error('No closed board outline — assign the outline layer first.');
    const copper = s.side === 'top' ? g.copperTop : g.copperBottom;
    if (!copper.length) warnings.push(`No ${s.side} copper: the model is a bare substrate.`);

    const outline = cs(g.outline);
    const copperCs = keep(cs(copper).intersect(outline));

    // All holes as one 2D cut.
    const cuts: CS[] = [cs(g.slots)];
    for (const h of g.holes) cuts.push(keep(m.CrossSection.circle(h.d / 2, circleSegments(h.d / 2)).translate([h.x, h.y])));
    const holes2d = keep(m.CrossSection.union(cuts));

    const total = s.substrate + s.relief;
    const substrate = keep(outline.extrude(s.substrate));
    const relief = keep(keep(copperCs.extrude(s.relief)).translate([0, 0, s.substrate]));
    const drill = keep(keep(holes2d.extrude(total + 2)).translate([0, 0, -1]));
    const raw = keep(keep(substrate.add(relief)).subtract(drill));
    // Mirror in X, then shift back so the board keeps its original footprint.
    const { min, max } = raw.boundingBox();
    const place = (x: Manifold) =>
      s.side === 'bottom' ? keep(keep(x.mirror([1, 0, 0])).translate([min[0] + max[0], 0, 0])) : x;
    const mesh = toMesh(place(raw));
    if (!s.silk) return { mesh, warnings };

    // The legend is cut into the substrate and filled flush with its own body.
    const { depth, minWidth, under, over } = s.silk;
    if (!(depth > 0) || depth * (under && over ? 2 : 1) >= s.substrate) throw new Error('Silkscreen depth must be above 0 and less than the substrate thickness (half of it with both sides).');
    const inlay = (rings: Ring[], z: number, clip: CS) => {
      const art = keep(keep(cs(widenThin(m, rings, minWidth)).intersect(clip)).subtract(holes2d));
      // Clipping at copper, holes and the edge leaves slivers no nozzle can print.
      const clean = keep(keep(art.offset(-minWidth / 4, 'Miter', 4)).offset(minWidth / 4, 'Miter', 4));
      return clean.isEmpty() ? [] : [keep(keep(clean.extrude(depth)).translate([0, 0, z]))];
    };
    const [same, opposite] = s.side === 'top' ? [g.silkTop, g.silkBottom] : [g.silkBottom, g.silkTop];
    const inlays = [
      ...(under ? inlay(opposite, 0, outline) : []),
      ...(over ? inlay(same, s.substrate - depth, keep(outline.subtract(copperCs))) : []),
    ];
    const board = keep(substrate.subtract(drill));
    const bodies: Body[] = [];
    const add = (name: BodyName, x: Manifold) => {
      if (!x.isEmpty()) bodies.push({ name, mesh: toMesh(place(x)) });
    };
    const silk = keep(m.Manifold.union(inlays));
    add('substrate', inlays.length ? keep(board.subtract(silk)) : board);
    add('copper', keep(relief.subtract(drill)));
    if (inlays.length) add('silkscreen', silk);
    else if (under || over) warnings.push('No silkscreen on the chosen side.');
    return { mesh, bodies, warnings };
  } finally {
    for (const t of trash) t.delete();
  }
}

/** Binary STL (little-endian), units mm. */
export function toStl(mesh: MeshData, name = 'fdm-pcb'): Blob {
  const tris = mesh.indices.length / 3;
  const buf = new ArrayBuffer(84 + tris * 50);
  const dv = new DataView(buf);
  const header = `${name} - generated by FDM-PCB`.slice(0, 80);
  for (let i = 0; i < header.length; i++) dv.setUint8(i, header.charCodeAt(i) & 0x7f);
  dv.setUint32(80, tris, true);
  const p = mesh.positions;
  let o = 84;
  for (let t = 0; t < tris; t++) {
    const a = mesh.indices[3 * t] * 3, b = mesh.indices[3 * t + 1] * 3, c = mesh.indices[3 * t + 2] * 3;
    const ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2];
    const vx = p[c] - p[a], vy = p[c + 1] - p[a + 1], vz = p[c + 2] - p[a + 2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const len = Math.hypot(nx, ny, nz) || 1;
    nx /= len; ny /= len; nz /= len;
    for (const v of [nx, ny, nz, p[a], p[a + 1], p[a + 2], p[b], p[b + 1], p[b + 2], p[c], p[c + 1], p[c + 2]]) {
      dv.setFloat32(o, v, true);
      o += 4;
    }
    o += 2; // attribute byte count
  }
  return new Blob([buf], { type: 'model/stl' });
}

export type PartName = 'single' | 'top' | 'bottom' | 'fixture' | 'fixture-top' | 'fixture-bottom' | 'stencil' | 'stencil-top' | 'stencil-bottom';

export interface Part {
  part: PartName;
  mesh: MeshData;
  /** Per-filament bodies of a single-sided board. */
  bodies?: Body[];
}

export interface FixtureSettings {
  /** Indices into BoardGeometry.holes that get a pin. */
  holes: number[];
  /** Pin diameter = hole diameter − clearance, mm. */
  clearance: number;
  /** Base plate thickness, mm. */
  base: number;
  /** How far pins stick out above the stacked parts, mm. */
  extra: number;
}

const toMesh = (solid: Manifold): MeshData => {
  const mesh = solid.getMesh();
  const n = mesh.numProp;
  const positions = new Float32Array((mesh.vertProperties.length / n) * 3);
  for (let i = 0, j = 0; i < mesh.vertProperties.length; i += n, j += 3) {
    positions[j] = mesh.vertProperties[i];
    positions[j + 1] = mesh.vertProperties[i + 1];
    positions[j + 2] = mesh.vertProperties[i + 2];
  }
  return { positions, indices: new Uint32Array(mesh.triVerts), volume: solid.volume(), triangles: solid.numTri() };
};

/**
 * Alignment jig: a tray with a pocket in the board outline and pins at the
 * chosen drill holes. The part (flat side down) drops into the pocket; the rim
 * is flush with the top of the copper relief, so a paper template or foil lies
 * flat across board and rim. Pins stick out above that by `extra` and taper
 * at the tip so parts and foil slide on easily.
 */
export function buildFixture(
  m: ManifoldToplevel,
  g: BoardGeometry,
  f: FixtureSettings,
  partHeight: number,
  mirror: boolean,
): { mesh: MeshData; warnings: string[] } {
  const warnings: string[] = [];
  const trash: { delete(): void }[] = [];
  const keep = <T extends { delete(): void }>(x: T) => (trash.push(x), x);
  try {
    if (!g.outline.length) throw new Error('No closed board outline — assign the outline layer first.');
    if (!f.holes.length) throw new Error('Select at least one hole for a pin (click holes in Processed geometry).');
    const outline = keep(new m.CrossSection(g.outline, 'NonZero'));
    const tray = keep(keep(keep(outline.offset(3, 'Round', 2, 32)).hull()).extrude(f.base + partHeight));
    const pocket2d = keep(keep(new m.CrossSection(g.outline.filter((r) => ringArea(r) > 0), 'NonZero')).offset(f.clearance, 'Round', 2, 32));
    const pocket = keep(keep(pocket2d.extrude(partHeight + 1)).translate([0, 0, f.base]));
    const parts: Manifold[] = [keep(tray.subtract(pocket))];
    const height = partHeight + f.extra;
    const tip = Math.min(0.8, height / 3);
    for (const i of f.holes) {
      const h = g.holes[i];
      if (!h) continue;
      const r = (h.d - f.clearance) / 2;
      if (r < 0.3) {
        warnings.push(`Hole ${i + 1} (⌀${h.d.toFixed(2)}) is too small for a printable pin; skipped.`);
        continue;
      }
      const seg = circleSegments(r);
      const body = keep(m.Manifold.cylinder(height - tip + 0.01, r, r, seg));
      const cone = keep(keep(m.Manifold.cylinder(tip, r, r * 0.6, seg)).translate([0, 0, height - tip]));
      parts.push(keep(keep(body.add(cone)).translate([h.x, h.y, f.base - 0.01])));
    }
    let solid = keep(m.Manifold.union(parts));
    if (mirror) {
      const { min, max } = solid.boundingBox();
      solid = keep(keep(solid.mirror([1, 0, 0])).translate([min[0] + max[0], 0, 0]));
    }
    return { mesh: toMesh(solid), warnings };
  } finally {
    for (const t of trash) t.delete();
  }
}

export interface BoardSettings {
  sides: 1 | 2;
  /** Substrate of a single-sided board, mm. */
  substrate: number;
  /** Substrate of each half of a double-sided board, mm. */
  halfSubstrate: number;
  relief: number;
  /** Relief side for a single-sided board. */
  side: 'top' | 'bottom';
  /** Single-sided only: per-filament bodies for the colour 3MF. */
  silk?: SilkSettings;
  /** Also build an alignment fixture. */
  fixture?: FixtureSettings;
  /** Also build a foil-cutting stencil per relief side. */
  stencil?: Omit<StencilSettings, 'side' | 'pins'>;
}

/**
 * Single-sided: one part. Double-sided: the board is cut through the middle of
 * the substrate into two halves, each printed flat side down with its own
 * copper relief. The bottom half is mirrored, so flipping it over puts every
 * hole back above the matching hole of the top half.
 */
export function buildBoard(m: ManifoldToplevel, g: BoardGeometry, s: BoardSettings) {
  const r = buildWithFixture(m, g, s);
  if (!s.stencil) return r;
  // Stencils get holes for the fixture pins, so they drop onto the same jig.
  const pins = s.fixture ? { holes: s.fixture.holes, clearance: s.fixture.clearance } : undefined;
  const sides: ['stencil' | 'stencil-top' | 'stencil-bottom', 'top' | 'bottom'][] =
    s.sides === 1 ? [['stencil', s.side]] : [['stencil-top', 'top'], ['stencil-bottom', 'bottom']];
  for (const [part, side] of sides) {
    const st = buildStencil(m, g, { ...s.stencil, side, pins });
    r.parts.push({ part, mesh: st.mesh });
    r.warnings.push(...st.warnings);
  }
  return r;
}

function buildWithFixture(m: ManifoldToplevel, g: BoardGeometry, s: BoardSettings) {
  const r = buildParts(m, g, s);
  if (!s.fixture) return r;
  // Each jig holds one part; its rim is flush with that part's copper top.
  const stack = (s.sides === 2 ? s.halfSubstrate : s.substrate) + s.relief;
  if (s.sides === 1) {
    // A single-sided bottom relief is printed mirrored; the jig must match the printed part.
    const f = buildFixture(m, g, s.fixture, stack, s.side === 'bottom');
    return { parts: [...r.parts, { part: 'fixture' as PartName, mesh: f.mesh }] as Part[], warnings: [...r.warnings, ...f.warnings] };
  }
  // Double-sided: one jig per half; the bottom half is printed mirrored, so is its jig.
  const top = buildFixture(m, g, s.fixture, stack, false);
  const bottom = buildFixture(m, g, s.fixture, stack, true);
  return {
    parts: [...r.parts, { part: 'fixture-top' as PartName, mesh: top.mesh }, { part: 'fixture-bottom' as PartName, mesh: bottom.mesh }] as Part[],
    warnings: [...r.warnings, ...top.warnings],
  };
}

function buildParts(m: ManifoldToplevel, g: BoardGeometry, s: BoardSettings) {
  if (s.sides === 1) {
    const r = buildRelief(m, g, { substrate: s.substrate, relief: s.relief, side: s.side, silk: s.silk });
    return { parts: [{ part: 'single' as PartName, mesh: r.mesh, bodies: r.bodies }] as Part[], warnings: r.warnings };
  }
  const top = buildRelief(m, g, { substrate: s.halfSubstrate, relief: s.relief, side: 'top' });
  const bottom = buildRelief(m, g, { substrate: s.halfSubstrate, relief: s.relief, side: 'bottom' });
  return {
    parts: [
      { part: 'top' as PartName, mesh: top.mesh },
      { part: 'bottom' as PartName, mesh: bottom.mesh },
    ] as Part[],
    warnings: [...top.warnings, ...bottom.warnings],
  };
}

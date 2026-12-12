// Silkscreen → printable inlay areas for multi-filament printing.
import type { ManifoldToplevel, CrossSection as CS } from 'manifold-3d';
import type { Ring } from './geometry';

/** Width bands used to measure strokes, mm. Strokes end up at most this much wider than asked. */
const BAND = 0.05;
/** Residue thinner than this is numeric noise, not artwork, mm. */
const NOISE = 0.02;

/**
 * Widen strokes thinner than `minWidth` to about that width and leave wider
 * features alone. Morphological opening tells which parts are at least w wide,
 * so each band of widths [w, w + BAND) is cut out and grown by what it lacks.
 */
export function widenThin(m: ManifoldToplevel, rings: Ring[], minWidth: number): Ring[] {
  if (!rings.length || minWidth <= 0) return rings;
  const trash: CS[] = [];
  const keep = (x: CS) => (trash.push(x), x);
  // Mitred offsets keep square corners, so corners are not mistaken for thin strokes.
  const open = (x: CS, w: number) => keep(keep(x.offset(-w / 2, 'Miter', 4)).offset(w / 2, 'Miter', 4));
  try {
    const all = keep(new m.CrossSection(rings, 'NonZero'));
    const out: CS[] = [all];
    let rest = all;
    for (let w = 0; w < minWidth - 1e-6; w += BAND) {
      const next = Math.min(w + BAND, minWidth);
      const wide = open(all, next);
      const thin = open(keep(rest.subtract(wide)), NOISE);
      if (!thin.isEmpty()) out.push(keep(thin.offset((minWidth - w) / 2, 'Round', 2, 24)));
      rest = wide;
    }
    return keep(m.CrossSection.union(out)).toPolygons() as Ring[];
  } finally {
    for (const t of trash) t.delete();
  }
}

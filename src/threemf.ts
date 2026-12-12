// Per-filament bodies → 3MF. The geometry is plain 3MF core (one object made of
// components); Bambu Studio reads part names and filaments from its own metadata.
import { strToU8, zipSync } from 'fflate';
import type { Body, BodyName } from './model';

export type Colors = Record<BodyName, string>;

const xml = (s: string) => s.replace(/[<>&"']/g, (c) => `&#${c.charCodeAt(0)};`);
const num = (v: number) => String(+v.toFixed(5));

/** Distinct colours in body order: bodies of the same colour share a filament. */
export function filaments(bodies: Body[], colors: Colors): string[] {
  return [...new Set(bodies.map((b) => colors[b.name].toUpperCase()))];
}

export function to3mf(bodies: Body[], colors: Colors, name: string): Uint8Array<ArrayBuffer> {
  const used = filaments(bodies, colors);
  const slot = (b: Body) => used.indexOf(colors[b.name].toUpperCase());
  const root = bodies.length + 1;
  const objects = bodies.map(({ mesh: { positions: p, indices: t } }, i) => {
    const v: string[] = [];
    for (let j = 0; j < p.length; j += 3) v.push(`<vertex x="${num(p[j])}" y="${num(p[j + 1])}" z="${num(p[j + 2])}"/>`);
    const f: string[] = [];
    for (let j = 0; j < t.length; j += 3) f.push(`<triangle v1="${t[j]}" v2="${t[j + 1]}" v3="${t[j + 2]}"/>`);
    return `<object id="${i + 1}" type="model" name="${bodies[i].name}" pid="${root + 1}" pindex="${slot(bodies[i])}"><mesh><vertices>${v.join('')}</vertices><triangles>${f.join('')}</triangles></mesh></object>`;
  });
  const model = `<?xml version="1.0" encoding="UTF-8"?>
<model unit="millimeter" xml:lang="en-US" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02">
<metadata name="Application">FDM-PCB</metadata>
<resources>
<basematerials id="${root + 1}">${used.map((c, i) => `<base name="Filament ${i + 1}" displaycolor="${c}"/>`).join('')}</basematerials>
${objects.join('\n')}
<object id="${root}" type="model" name="${xml(name)}"><components>${bodies.map((_, i) => `<component objectid="${i + 1}"/>`).join('')}</components></object>
</resources>
<build><item objectid="${root}"/></build>
</model>`;
  const config = `<?xml version="1.0" encoding="UTF-8"?>
<config>
<object id="${root}">
<metadata key="name" value="${xml(name)}"/>
<metadata key="extruder" value="1"/>
${bodies.map((b, i) => `<part id="${i + 1}" subtype="normal_part"><metadata key="name" value="${b.name}"/><metadata key="extruder" value="${slot(b) + 1}"/></part>`).join('\n')}
</object>
</config>`;
  return zipSync({
    '[Content_Types].xml': strToU8(`<?xml version="1.0" encoding="UTF-8"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml"/></Types>`),
    '_rels/.rels': strToU8(`<?xml version="1.0" encoding="UTF-8"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Target="/3D/3dmodel.model" Id="rel0" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/></Relationships>`),
    '3D/3dmodel.model': strToU8(model),
    'Metadata/model_settings.config': strToU8(config),
  }) as Uint8Array<ArrayBuffer>;
}

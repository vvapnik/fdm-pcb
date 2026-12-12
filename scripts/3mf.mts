// Dev check: write the colour 3MF (substrate, copper, silkscreen inlay) in Node.
// Usage: [FLIP=1] [SILK=under|over|both] [WIDTH=0.52] [DEPTH=0.4] npx tsx scripts/3mf.mts <board.zip|dir> <out.3mf> [top|bottom]
import fs from 'node:fs';
import { unzipSync, strFromU8 } from 'fflate';
import { parse } from '@tracespace/parser';
import { plot } from '@tracespace/plotter';
import { plotLevels } from '../src/polarity.ts';
import Module from 'manifold-3d';
import { detectLayers } from '../src/layers.ts';
import { Geometry } from '../src/geometry.ts';
import { buildRelief } from '../src/model.ts';
import { to3mf } from '../src/threemf.ts';
const [zipOrDir, out] = process.argv.slice(2);
const files = zipOrDir.endsWith('.zip')
  ? Object.entries(unzipSync(fs.readFileSync(zipOrDir))).filter(([n]) => !n.endsWith('/')).map(([name, d]) => ({ name, text: strFromU8(d) }))
  : fs.readdirSync(zipOrDir).map((n) => ({ name: n, text: fs.readFileSync(zipOrDir + '/' + n, 'utf8') }));
const L = detectLayers(files);
const im = (r: string) => L.filter((l) => l.role === r).map((l) => plot(parse(l.text)));
const pl = (r: string) => L.filter((l) => l.role === r).map((l) => { const t = parse(l.text); return { image: plot(t), levels: plotLevels(t) }; })[0];
const m = await Module(); m.setup();
const g = new Geometry(m).build({ copperTop: pl('copper-top'), copperBottom: pl('copper-bottom'), silkTop: pl('silk-top'), silkBottom: pl('silk-bottom'), outline: im('outline')[0], drills: im('drill'), copperOffset: Number(process.env.OFFSET ?? 0), minClearance: Number(process.env.CLEAR ?? 0.4), flip: !!process.env.FLIP });
const silk = process.env.SILK ?? 'under';
const r = buildRelief(m, g, {
  substrate: 1.6,
  relief: 0.8,
  side: process.argv[4] === 'bottom' ? 'bottom' : 'top',
  silk: { under: silk !== 'over', over: silk !== 'under', depth: Number(process.env.DEPTH ?? 0.4), minWidth: Number(process.env.WIDTH ?? 0.52) },
});
fs.writeFileSync(out, to3mf(r.bodies!, { substrate: '#1F6B3A', copper: '#1F6B3A', silkscreen: '#FFFFFF' }, 'test'));
const sum = r.bodies!.reduce((a, b) => a + b.mesh.volume, 0);
console.log(r.bodies!.map((b) => `${b.name} ${b.mesh.volume.toFixed(1)} mm3, ${b.mesh.triangles} tris`).join(' | '), `| sum ${sum.toFixed(1)} vs solid ${r.mesh.volume.toFixed(1)}`, r.warnings);

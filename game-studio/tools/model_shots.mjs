// Pictures of the sample models, made without a browser: each is built at final detail and drawn by tools/model_render.mjs.
//   node tools/model_shots.mjs                 the contact sheets, into shots/model/
//   node tools/model_shots.mjs --one fox --size 900 --yaw 40 --pitch 15 --out /tmp/fox.png [--wire] [--draft] [--zoom 2 --target x,y,z]
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { SAMPLES, buildModel, validateModel } from '../engine/model/index.js';
import { makeRig } from '../engine/figure/rig.js';
import { render, sheet, writePNG, text, skinPose } from './model_render.mjs';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..'), OUT = path.join(ROOT, 'shots/model'), arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i < 0 ? d : process.argv[i + 1] ?? true; };
export const VIEW = { mug: { yaw: 40, pitch: 24 }, sword: { yaw: 18, pitch: 8 }, car: { yaw: 42, pitch: 16 }, humanoid: { yaw: 24, pitch: 8 }, creature: { yaw: 48, pitch: 14 }, chest: { yaw: 32, pitch: 20 }, lowTable: { yaw: 35, pitch: 22 }, potion: { yaw: 20, pitch: 14 }, crate: { yaw: 35, pitch: 22 } };
// a pose to bend the character with: elbows, a knee, the head and the back
export const BENT = { forearmR: [-95, 0, 0], upperArmR: [-28, 0, 10], upperArmL: [14, 0, -14], forearmL: [-30, 0, 0], upperLegR: [-48, 0, 0], lowerLegR: [72, 0, 0], upperLegL: [8, 0, 0], lowerLegL: [10, 0, 0], head: [4, 28, 0], spine: [6, 0, 0], chest: [0, -12, 0] };
const rig = makeRig();
const build = (name, opts = {}) => buildModel(SAMPLES[name], name === 'humanoid' ? { rig, ...opts } : opts);

if (arg('one')) {
  const name = arg('one'), r = build(name, arg('draft') ? { detail: 'draft' } : {}), size = +arg('size', 800), tgt = arg('target') ? String(arg('target')).split(',').map(Number) : undefined;
  let mesh = r.mesh; if (arg('pose')) mesh = skinPose(r.mesh, rig, BENT);
  console.log(name, r.stats, r.def.collider?.type, r.problems, validateModel(SAMPLES[name]));
  writePNG(arg('out', path.join(os.tmpdir(), `arcadia-model-${name}.png`)), render(mesh, { size, ...(VIEW[name] || {}), ...(arg('yaw') ? { yaw: +arg('yaw') } : {}), ...(arg('pitch') ? { pitch: +arg('pitch') } : {}), wire: !!arg('wire'), flat: !!arg('flat'), zoom: +arg('zoom', 1), target: tgt, label: name }));
} else {
  fs.mkdirSync(OUT, { recursive: true }); const names = Object.keys(SAMPLES), tiles = [], backs = [];
  for (const name of names) {
    let r = build(name); const again = build(name), v = VIEW[name] || {}; if (again.stats.ms < r.stats.ms) r = again;      // the first build of anything pays for the engine warming up; the second is what an editor sees console.log(name.padEnd(14), `${r.stats.triangles} triangles  ${r.stats.ms} ms  grid ${r.stats.grid.join('x')}  collider ${r.def.collider?.type}${r.def.collider?.hulls ? ' x' + r.def.collider.hulls.length : ''}${r.problems.length ? '  PROBLEMS ' + JSON.stringify(r.problems) : ''}`);
    tiles.push(render(r.mesh, { size: 400, ...v, label: SAMPLES[name].name, note: `${SAMPLES[name].shapes.length} shapes  ${r.stats.triangles} triangles` }));
    backs.push(render(r.mesh, { size: 400, yaw: (v.yaw ?? 35) + 180, pitch: (v.pitch ?? 18) + 8, label: SAMPLES[name].name + ' (back)' }));
    if (name === 'humanoid') { const posed = skinPose(r.mesh, rig, BENT); tiles.push(render(posed, { size: 400, yaw: 24, pitch: 8, label: 'Humanoid, posed by its bones', note: 'the built weights, skinned' })); backs.push(render(posed, { size: 400, yaw: 204, pitch: 14, label: 'Humanoid, posed (back)' })); }
  }
  writePNG(path.join(OUT, 'samples.png'), sheet(tiles, 4)); writePNG(path.join(OUT, 'samples_back.png'), sheet(backs, 4));
  // close in: edges, borders, faces
  const near = [['crate', 'Crate corner: hard edges', { zoom: 3.4, target: [0.24, 0.5, 0.24], yaw: 40, pitch: 22 }], ['mug', 'Mug rim: the cut has its colour', { zoom: 2.6, target: [0, 0.085, 0], yaw: 40, pitch: 38 }], ['chest', 'Lock: cuts in a small part', { zoom: 4.2, target: [0, 0.25, 0.2], yaw: 22, pitch: 12 }], ['potion', 'Paint: a label and its mark', { zoom: 2.8, target: [0, 0.055, 0.04], yaw: 12, pitch: 8 }],
    ['creature', 'Face: blends, painted eyes', { zoom: 3.2, target: [0, 0.66, 0.46], yaw: 52, pitch: 10 }], ['humanoid', 'Head: paint and a crisp hairline', { zoom: 5, target: [0, 1.62, 0.02], yaw: 22, pitch: 4 }], ['car', 'Windows painted on a blend', { zoom: 2.2, target: [0.2, 0.95, 0.3], yaw: 50, pitch: 16 }], ['creature', 'The same face, as triangles', { zoom: 3.2, target: [0, 0.66, 0.46], yaw: 52, pitch: 10, wire: true }]];
  writePNG(path.join(OUT, 'closeups.png'), sheet(near.map(([name, label, view]) => render(build(name).mesh, { size: 400, label, ...view })), 4));
  // draft beside final, and the wire of each, for three of them
  const cmp = []; for (const name of ['creature', 'crate', 'car']) for (const mode of ['draft', 'final']) { const r = build(name, mode === 'draft' ? { detail: 'draft' } : {}), v = VIEW[name] || {}; cmp.push(render(r.mesh, { size: 400, ...v, label: `${SAMPLES[name].name}: ${mode}`, note: `${r.stats.triangles} triangles` })); cmp.push(render(r.mesh, { size: 400, ...v, wire: true, label: `${SAMPLES[name].name}: ${mode}, wire` })); }
  writePNG(path.join(OUT, 'draft_final.png'), sheet(cmp, 4));
  console.log('wrote', OUT);
}

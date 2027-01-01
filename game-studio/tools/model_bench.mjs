// How long models take to build on this machine.   node tools/model_bench.mjs [--runs 12]
// Three things are timed, each against the target it was built to meet: a 30-shape model at final detail (about 96 cells along its
// longest side), the same as a draft (cells twice the size), and a simple 3-shape prop at final detail. Each is built once cold (the
// first build of a session, while the engine is still warming to the code) and then `runs` times; the least and the middle of
// those are what an editor sees while a model is being worked on. Every sample is timed after that.
import os from 'node:os';
import { SCHEMA, SAMPLES, buildModel, buildModelAsync, pickShape, validateModel } from '../engine/model/index.js';

const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i < 0 ? d : +process.argv[i + 1]; }, RUNS = arg('runs', 12);
const S = (kind, name, p, rest = {}) => ({ kind, name, p, ...rest }), FUR = '#c98a4b', DARK = '#3a2a22', PALE = '#f1e3cc';
// a pack animal with its load: thirty shapes of every sort, blended, cut, painted, mirrored and repeated
const thirty = { schema: SCHEMA, name: 'Pack beast', settings: { detail: 0.0146 }, shapes: [      // 1.4 m from nose to tail: 96 cells
  S('ellipsoid', 'Body', { size: [0.34, 0.36, 0.7] }, { pos: [0, 0.5, 0], color: FUR }), S('ellipsoid', 'Chest', { size: [0.32, 0.36, 0.3] }, { pos: [0, 0.53, 0.24], blend: 0.06, color: FUR }),
  S('ellipsoid', 'Rump', { size: [0.33, 0.34, 0.3] }, { pos: [0, 0.5, -0.26], blend: 0.06, color: FUR }), S('ellipsoid', 'Belly', { size: [0.26, 0.2, 0.7] }, { pos: [0, 0.37, 0], op: 'paint', blend: 0.05, color: PALE }),
  S('capsule', 'Neck', { radius: 0.09, height: 0.3, top: 0.075 }, { pos: [0, 0.68, 0.36], rot: [38, 0, 0], blend: 0.06, color: FUR }), S('ellipsoid', 'Head', { size: [0.2, 0.2, 0.26] }, { pos: [0, 0.8, 0.46], blend: 0.04, color: FUR }),
  S('cone', 'Muzzle', { radius: 0.075, top: 0.05, height: 0.14, round: 0.02 }, { pos: [0, 0.77, 0.6], rot: [86, 0, 0], blend: 0.03, color: PALE }), S('ball', 'Nose', { radius: 0.03 }, { pos: [0, 0.79, 0.67], color: DARK, finish: 'gloss' }),
  S('cone', 'Ear', { radius: 0.045, top: 0.008, height: 0.13 }, { pos: [0.07, 0.92, 0.42], rot: [-10, 0, -18], scale: [1, 1, 0.5], blend: 0.02, color: FUR, mirror: 'x' }), S('ball', 'Eye white', { radius: 0.03 }, { pos: [0.065, 0.83, 0.55], op: 'paint', color: '#ffffff', finish: 'gloss', mirror: 'x' }),
  S('ball', 'Pupil', { radius: 0.016 }, { pos: [0.067, 0.83, 0.568], op: 'paint', color: '#17120f', finish: 'gloss', mirror: 'x' }), S('tube', 'Horn', { points: [[0, 0, 0], [0.03, 0.07, -0.02], [0.08, 0.1, -0.06]], radius: 0.022, end: 0.006 }, { pos: [0.07, 0.93, 0.47], color: PALE, finish: 'gloss', mirror: 'x' }),
  S('capsule', 'Front thigh', { radius: 0.06, height: 0.26, top: 0.08 }, { pos: [0.11, 0.36, 0.24], blend: 0.05, color: FUR, mirror: 'x' }), S('capsule', 'Front shin', { radius: 0.042, height: 0.28, top: 0.055 }, { pos: [0.11, 0.16, 0.25], rot: [-6, 0, 0], blend: 0.03, color: FUR, mirror: 'x' }),
  S('capsule', 'Back thigh', { radius: 0.065, height: 0.28, top: 0.09 }, { pos: [0.115, 0.36, -0.26], rot: [12, 0, 0], blend: 0.05, color: FUR, mirror: 'x' }), S('capsule', 'Back shin', { radius: 0.042, height: 0.28, top: 0.055 }, { pos: [0.115, 0.16, -0.3], rot: [-14, 0, 0], blend: 0.03, color: FUR, mirror: 'x' }),
  S('cylinder', 'Hoof', { radius: 0.05, height: 0.05, round: 0.012 }, { pos: [0.11, 0.025, 0.26], color: DARK, finish: 'gloss', mirror: 'x' }), S('cylinder', 'Hoof', { radius: 0.05, height: 0.05, round: 0.012 }, { pos: [0.115, 0.025, -0.33], color: DARK, finish: 'gloss', mirror: 'x' }),
  S('tube', 'Tail', { points: [[0, 0, 0], [0, 0.03, -0.1], [0, -0.08, -0.18], [0, -0.2, -0.2]], radii: [0.03, 0.028, 0.03, 0.045] }, { pos: [0, 0.5, -0.5], blend: 0.03, color: DARK }), S('box', 'Saddle blanket', { size: [0.4, 0.1, 0.36], round: 0.04 }, { pos: [0, 0.66, -0.02], color: '#b3323a', finish: 'fabric' }),
  S('box', 'Blanket stripe', { size: [0.5, 0.2, 0.04] }, { pos: [0, 0.66, -0.12], op: 'paint', color: '#f0c651', finish: 'fabric', mods: { repeat: { count: 3, axis: 'z', spacing: 0.1 } } }), S('box', 'Crate', { size: [0.2, 0.16, 0.24] }, { pos: [0.2, 0.62, -0.02], color: '#9a6638', finish: 'wood', mirror: 'x' }),
  S('box', 'Crate panel', { size: [0.05, 0.11, 0.18] }, { pos: [0.3, 0.62, -0.02], op: 'cut', color: '#b9864c', finish: 'wood', mirror: 'x' }), S('torus', 'Girth strap', { radius: 0.19, tube: 0.013 }, { pos: [0, 0.52, 0.1], rot: [90, 0, 0], scale: [1, 1, 1], color: DARK, finish: 'fabric' }),
  S('cylinder', 'Bedroll', { radius: 0.06, height: 0.34, round: 0.02 }, { pos: [0, 0.76, -0.16], rot: [0, 0, 90], color: '#5e7d4a', finish: 'fabric' }), S('torus', 'Bedroll tie', { radius: 0.062, tube: 0.008 }, { pos: [-0.09, 0.76, -0.16], rot: [0, 0, 90], color: PALE, finish: 'fabric', mods: { repeat: { count: 2, axis: 'y', spacing: -0.18 } } }),
  S('lathe', 'Water jar', { points: [[0.03, 0], [0.05, 0.03], [0.05, 0.09], [0.025, 0.12], [0.03, 0.14]], smooth: true }, { pos: [0, 0.8, 0.06], color: '#4f7ea8', finish: 'gloss' }), S('ball', 'Bell', { radius: 0.03 }, { pos: [0, 0.6, 0.47], color: '#d9a93a', finish: 'metal', mods: { shell: 0.006 } }),
  S('box', 'Bell mouth', { size: [0.1, 0.03, 0.1] }, { pos: [0, 0.575, 0.47], op: 'cut', color: '#8a6a1f', finish: 'metal' }), S('ball', 'Spot', { radius: 0.07 }, { pos: [0.12, 0.6, -0.3], op: 'paint', blend: 0.02, color: DARK, mods: { radial: { count: 3, axis: 'y', angle: 60 } } }),
].map((s, i) => ({ id: 's' + (i + 1), ...s })) };
// a desk lamp: a base, a stem, a shade
const three = { schema: SCHEMA, name: 'Lamp', settings: { detail: 0.006 }, shapes: [
  S('cylinder', 'Base', { radius: 0.09, height: 0.025, round: 0.008 }, { id: 'a', pos: [0, 0.0125, 0], color: '#2f3b46', finish: 'metal' }), S('tube', 'Stem', { points: [[0, 0, 0], [0, 0.2, 0], [0.05, 0.32, 0], [0.12, 0.36, 0]], radius: 0.01 }, { id: 'b', pos: [0.06, 0.2, 0], color: '#2f3b46', finish: 'metal' }),
  S('cone', 'Shade', { radius: 0.085, top: 0.035, height: 0.11, round: 0.004 }, { id: 'c', pos: [0.15, 0.335, 0], rot: [0, 0, 38], color: '#e8b23a', finish: 'gloss', mods: { shell: 0.006 } })] };

const stat = (list) => { const s = list.slice().sort((a, b) => a - b); return { min: s[0], median: s[s.length >> 1], max: s[s.length - 1] }; }, f = (v) => v.toFixed(1).padStart(7);
function time(label, doc, opts, target) {
  const t0 = performance.now(), first = buildModel(doc, opts), cold = performance.now() - t0, ms = [], col = [];
  for (let i = 0; i < RUNS; i++) { const t = performance.now(), r = buildModel(doc, opts); ms.push(performance.now() - t); col.push(r.stats.colliderMs); }
  const s = stat(ms), c = stat(col), g = first.stats.grid, verdict = target ? (s.median <= target ? 'MET' : s.min <= target ? 'met at best, not in the middle' : 'NOT MET') : '';
  console.log(`${label.padEnd(34)} ${f(s.min)} ${f(s.median)} ${f(s.max)} ${f(cold)}   ${String(first.stats.triangles).padStart(6)}  ${g.join('x').padEnd(11)} ${String(first.stats.evals).padStart(7)}  ${(first.def.collider?.type || 'none').padEnd(8)}${f(c.median)}${target ? `   under ${target} ms: ${verdict}` : ''}`);
  return { label, ...s, cold, target, verdict, stats: first.stats };
}
console.log(`node ${process.version}, ${os.cpus().length} cores (${os.cpus()[0]?.model?.trim()}), load ${os.loadavg().map((v) => v.toFixed(2)).join(' ')} (anything much above ${os.cpus().length - 1} means other work is competing for the cores)`);
console.log(`${thirty.shapes.length} shapes in the big model, problems: ${JSON.stringify(validateModel(thirty))}; ${three.shapes.length} in the small one, problems: ${JSON.stringify(validateModel(three))}\n`);
console.log(`${'milliseconds, ' + RUNS + ' builds after one cold'.padEnd(34)}     min  median     max    cold     tris  grid         evals   collider     ms`);
const results = [time('30 shapes, final detail', thirty, {}, 400), time('30 shapes, draft', thirty, { detail: 'draft' }, 80), time('3-shape prop, final detail', three, {}, 60)];
time('30 shapes, final, no collider', thirty, { collider: false }); time('30 shapes, draft, no collider', thirty, { detail: 'draft', collider: false }); time('30 shapes, finer: 144 cells long', thirty, { detail: 0.0097 });
console.log(''); for (const [name, doc] of Object.entries(SAMPLES)) time('sample ' + name, doc, {});
console.log(''); for (const [name, doc] of Object.entries(SAMPLES)) time('sample ' + name + ', draft', doc, { detail: 'draft' });
// the sliced build: the same work with the page given its turn every few milliseconds
{ const t = []; for (let i = 0; i < 5; i++) { const t0 = performance.now(); await buildModelAsync(thirty, { slice: 8 }); t.push(performance.now() - t0); } console.log(`\n30 shapes, final, built in 8 ms slices: ${stat(t).median.toFixed(1)} ms in the middle of 5`); }
{ const t0 = performance.now(); let hits = 0; for (let i = 0; i < 200; i++) if (pickShape(thirty, [Math.sin(i) * 0.3, 0.5 + Math.cos(i * 1.3) * 0.3, 3], [0, 0, -1])) hits++; console.log(`pickShape on the 30-shape model: ${((performance.now() - t0) / 200).toFixed(2)} ms a ray (${hits} of 200 hit)`); }
console.log(`\ntargets: ${results.map((r) => `${r.label} ${r.median.toFixed(0)} ms against ${r.target} (${r.verdict})`).join('; ')}`);

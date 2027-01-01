// A thinned figure (thin.py) on Arcadia's skeleton, by its recipe:   node rig.mjs <recipe.json> <thinned folder> <out folder>
// The work is engine/figure/fit.js, the same as the studio does in the page when somebody brings a figure of their own. Out come person.json (what the engine must know at once) and, for each
// fineness, lodN.npz for pictures.py and lodN.*.bin for pack.mjs.
import fs from 'node:fs'; import path from 'node:path'; import { createRequire } from 'node:module';
import { fit } from '../../engine/figure/fit.js'; import { thinned, writeNpz, pictureOf } from './read.mjs';
const [recipe, thin, out] = process.argv.slice(2), rec = JSON.parse(fs.readFileSync(recipe, 'utf8')); fs.mkdirSync(out, { recursive: true });
const surfaces = [0, 1, 2].map((k) => thinned(thin, k)); if (!surfaces[0].C && (rec.parts || []).some((q) => q.straw || q.brown)) {      // (what is told by its colour needs the colours: from the picture, where thin.py was not asked for them)
  const sharp = createRequire((process.env.ARCADIA_MODULES || process.cwd()).replace(/\/?$/, '/'))('sharp'), { data, info } = await sharp(pictureOf(thin)).removeAlpha().raw().toBuffer({ resolveWithObject: true }), at = (v, n) => Math.min(n - 1, Math.max(0, Math.floor(v * n))); for (const S of surfaces) { S.C = new Uint8Array(S.I.length * 3); for (let c = 0; c < S.I.length; c++) { const o = (at(1 - S.U[c * 2 + 1], info.height) * info.width + at(S.U[c * 2], info.width)) * info.channels; for (let k = 0; k < 3; k++) S.C[c * 3 + k] = data[o + k]; } } }
const F = fit(rec, surfaces), S = F.skeleton, r = (v) => v.toFixed(3);
for (const L of F.lods) { const n = L.P.length / 3; writeNpz(path.join(out, L.name + '.npz'), { P: [L.P, [n, 3]], N: [L.N, [n, 3]], U: [L.U, [n, 2]], J: [L.J, [n, 4]], W: [L.W, [n, 4]], I: [L.I, [L.I.length / 3, 3]] }); for (const k of 'PNUJWI') fs.writeFileSync(path.join(out, `${L.name}.${k}.bin`), Buffer.from(L[k].buffer, L[k].byteOffset, L[k].byteLength)); console.log(L.name, L.I.length / 3, 'triangles', n, 'corners'); }
fs.writeFileSync(path.join(out, 'person.json'), JSON.stringify(F.info));
console.log(rec.name, '|', Object.entries(F.say).map(([k, v]) => `${k} ${v}`).join(', '), `| at rest: hips ${r(S.hip)} shoulders ${r(S.sh)} thigh ${r(S.thigh)} shin ${r(S.shin)} arm ${r(S.upper)} ${r(S.fore)}`);

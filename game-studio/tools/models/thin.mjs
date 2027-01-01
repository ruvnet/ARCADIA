// The pieces carve.py cut, thinned together to the number of triangles the whole model may have. Called by carve.py; not by hand.
//
//   node thin.mjs <file> <triangles>                       read, and written back
//   node thin.mjs --order <file>                           only put in the order that makes the shortest file
//
// The file: how many meshes; then for each: corners, indices; 8 numbers a corner (place, normal, what it is made of, how finely it is to be
// kept); the triangles. Every mesh is thinned to the same error, a length, and that length is sought which gives the triangles asked for:
// so each piece gets as many as its shape needs. Where a corner says 2, half the error is allowed there.
//
// The simplifier is meshoptimizer's (Arseny Kapoulkine, MIT); it moves the corners that stay so that they fit the full surface best. It comes
// from vendor/meshopt if the tree has it, else from the npm package "meshoptimizer" (its folder in ARCADIA_MESHOPT).
import fs from 'node:fs'; import { pathToFileURL, fileURLToPath } from 'node:url';
const pack = process.env.ARCADIA_MESHOPT || '/usr/lib/node_modules/meshoptimizer', own = fileURLToPath(new URL('../../vendor/meshopt/', import.meta.url)), at = (list) => { const f = list.find((x) => fs.existsSync(x)); if (!f) throw new Error('meshoptimizer is not here: set ARCADIA_MESHOPT to the folder of the npm package'); return import(pathToFileURL(f)); };
const { MeshoptSimplifier: S } = await at([own + 'simplifier.js', pack + '/meshopt_simplifier.js']), { MeshoptEncoder: E } = await at([pack + '/meshopt_encoder.js']); await S.ready; await E.ready;
const args = process.argv.slice(2), only = args[0] === '--order', [file, goal] = only ? [args[1], 0] : [args[0], +args[1]], raw = fs.readFileSync(file), buf = raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.length), M = []; let o = 4;
for (let k = 0, n = raw.readUInt32LE(0); k < n; k++) { const nv = raw.readUInt32LE(o), ni = raw.readUInt32LE(o + 4), X = new Float32Array(buf, o + 8, nv * 8), I = new Uint32Array(buf, o + 8 + nv * 32, ni); o += 8 + nv * 32 + ni * 4; M.push({ X, I, nv }); }
// a normal that is off by 57 degrees counts as much as a place that is off by this share of the model's size: little, for the picture of the full surface brings the normals back
const NORMAL = 0.012, KIND = 4;
function thinned({ X, I, nv }, error) {
  const P = new Float32Array(nv * 3), A = new Float32Array(nv * 4), fine = new Set(); for (let i = 0; i < nv; i++) { for (let c = 0; c < 3; c++) { P[i * 3 + c] = X[i * 8 + c]; A[i * 4 + c] = X[i * 8 + 3 + c]; } A[i * 4 + 3] = X[i * 8 + 6]; fine.add(X[i * 8 + 7]); }
  let J = I.slice(); for (const f of [...fine].sort((a, b) => b - a)) { const lock = fine.size > 1 ? Uint8Array.from({ length: nv }, (_, i) => (X[i * 8 + 7] === f ? 0 : 1)) : null, [n] = S.simplifyWithUpdate(J, P, 3, A, 4, [NORMAL, NORMAL, NORMAL, KIND], lock, 0, error / f, ['ErrorAbsolute']); J = J.slice(0, n); }
  return { P, A, J };
}
let out;
if (only) out = M.map(({ X, I, nv }) => { const J = I.slice(), [to, count] = E.reorderMesh(J, true, true), Y = new Float32Array(count * 8); for (let i = 0; i < nv; i++) if (to[i] !== 0xffffffff) Y.set(X.subarray(i * 8, i * 8 + 8), to[i] * 8); return { Y, J }; });      // (corners are numbered as they are first used, so that each lies near the one before)
else {
  let lo = 1e-5, hi = 0.2, best = null; const all = (e) => { const r = M.map((m) => thinned(m, e)); return { r, n: r.reduce((a, x) => a + x.J.length / 3, 0), e }; };
  for (let i = 0; i < 13; i++) { const e = Math.sqrt(lo * hi), t = all(e); if (t.n > goal) lo = e; else { hi = e; if (!best || t.n > best.n) best = t; } if (best && best.n > goal * 0.985) break; }
  best ||= all(hi); console.log(`  thinned to within ${(best.e * 1000).toFixed(1)} mm: ${M.reduce((a, m) => a + m.I.length / 3, 0)} -> ${best.n} triangles (${best.r.map((x) => x.J.length / 3).join(', ')})`);
  out = best.r.map(({ P, A, J }) => { const n = P.length / 3, Y = new Float32Array(n * 8); for (let i = 0; i < n; i++) { for (let c = 0; c < 3; c++) { Y[i * 8 + c] = P[i * 3 + c]; Y[i * 8 + 3 + c] = A[i * 4 + c]; } Y[i * 8 + 6] = Math.round(A[i * 4 + 3]); } return { Y, J }; });
}
const parts = [Buffer.alloc(4)]; parts[0].writeUInt32LE(out.length); for (const { Y, J } of out) { const h = Buffer.alloc(8); h.writeUInt32LE(Y.length / 8, 0); h.writeUInt32LE(J.length, 4); parts.push(h, Buffer.from(Y.buffer, Y.byteOffset, Y.byteLength), Buffer.from(J.buffer, J.byteOffset, J.byteLength)); } fs.writeFileSync(file, Buffer.concat(parts));

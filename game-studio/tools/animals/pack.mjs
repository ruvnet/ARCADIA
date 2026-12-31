// A rigged animal (rig.py) as files a page can fetch: each version of the surface as one text file of meshopt streams, and what the
// engine must know at once (its skeleton, how it was tied, what its coat is like) in the manifest, under `animals`.
//   node pack.mjs <rigged folder> <repository> <id>        (ARCADIA_MODULES: where meshoptimizer is; the pictures are made by pictures.py)
// The streams are those of the people (tools/people/pack.mjs) and one more: dye, four bytes a corner: how much of it is coat, dark leg, mane or tail,
// and something it wears. The triangles of the body come first (`bare` of them stay when the saddle is off, `body` is with those at its edge), then those
// of what it wears; bare.txt is the back that is seen instead (bare.py).
import fs from 'node:fs'; import path from 'node:path'; import { createRequire } from 'node:module';
const { MeshoptEncoder: E, MeshoptDecoder: D } = createRequire((process.env.ARCADIA_MODULES || process.cwd()).replace(/\/?$/, '/'))('meshoptimizer'); await E.ready; await D.ready;
const [src, repo, id] = process.argv.slice(2), out = path.join(repo, 'assets/animals', id); fs.mkdirSync(out, { recursive: true });
const info = JSON.parse(fs.readFileSync(path.join(src, 'animal.json'))), files = [];
for (const L of [...info.lods, ...(info.bare ? [info.bare] : [])]) {
  const rd = (n, T) => { const b = fs.readFileSync(path.join(src, `${L.name}.${n}.bin`)); return new T(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)); };
  const P = rd('P', Float32Array), N = rd('N', Float32Array), U = rd('U', Float32Array), J = rd('J', Uint8Array), W = rd('W', Float32Array), Y = rd('D', Float32Array), I0 = rd('I', Uint32Array), n = P.length / 3;
  // each part's triangles in an order that is quick to draw, and the corners in the order they are first asked for
  const keep = L.bare ?? L.body, cuts = [I0.slice(0, keep * 3), I0.slice(keep * 3, L.body * 3), I0.slice(L.body * 3)], I = new Uint32Array(I0.length), map = new Int32Array(n).fill(-1); let at0 = 0, nv = 0;
  for (const part of cuts) { if (!part.length) continue; const [remap] = E.reorderMesh(part, true, false), back = new Uint32Array(n); remap.forEach((v, o) => { if (v !== 0xffffffff) back[v] = o; }); for (const v of part) { const o = back[v]; if (map[o] < 0) map[o] = nv++; I[at0++] = map[o]; } }
  const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (let i = 0; i < P.length; i++) { lo[i % 3] = Math.min(lo[i % 3], P[i]); hi[i % 3] = Math.max(hi[i % 3], P[i]); } const span = Math.max(...hi.map((v, k) => v - lo[k]));
  const pos = new Uint16Array(nv * 4), nrm = new Int8Array(nv * 4), uv = new Uint16Array(nv * 2), jw = new Uint8Array(nv * 8), dye = new Uint8Array(nv * 4), sgn = (v) => (v < 0 ? -1 : 1);
  for (let o = 0; o < n; o++) { const v = map[o]; if (v < 0) continue;
    for (let k = 0; k < 3; k++) pos[v * 4 + k] = Math.round((P[o * 3 + k] - lo[k]) / span * 65535);
    let [x, y, z] = [N[o * 3], N[o * 3 + 1], N[o * 3 + 2]]; const s = Math.abs(x) + Math.abs(y) + Math.abs(z) || 1; x /= s; y /= s; z /= s; if (z < 0) [x, y] = [(1 - Math.abs(y)) * sgn(x), (1 - Math.abs(x)) * sgn(y)]; nrm[v * 4] = Math.round(x * 127); nrm[v * 4 + 1] = Math.round(y * 127);
    uv[v * 2] = Math.round(Math.max(0, Math.min(1, U[o * 2])) * 65535); uv[v * 2 + 1] = Math.round(Math.max(0, Math.min(1, U[o * 2 + 1])) * 65535);
    const w = [0, 1, 2, 3].map((k) => Math.round(W[o * 4 + k] * 255)); w[0] += 255 - w.reduce((p, q) => p + q, 0); for (let k = 0; k < 4; k++) { jw[v * 8 + k] = J[o * 4 + k]; jw[v * 8 + 4 + k] = w[k]; dye[v * 4 + k] = Math.round(Y[o * 4 + k] * 255); } }
  const by = (q) => new Uint8Array(q.buffer, q.byteOffset, q.byteLength), parts = [['pos', E.encodeVertexBuffer(by(pos), nv, 8), 8], ['nrm', E.encodeVertexBuffer(by(nrm), nv, 4), 4], ['uv', E.encodeVertexBuffer(by(uv), nv, 4), 4], ['jw', E.encodeVertexBuffer(by(jw), nv, 8), 8], ['dye', E.encodeVertexBuffer(by(dye), nv, 4), 4], ['idx', E.encodeIndexBuffer(by(I), I.length, 4), 4]];
  const all = Buffer.concat(parts.map(([, q]) => Buffer.from(q))), streams = {}; let at = 0; for (const [k, q, stride] of parts) { streams[k] = [at, q.length, stride]; at += q.length; }
  const file = `${L.name}.txt`; fs.writeFileSync(path.join(out, file), all.toString('base64')); files.push([file, Math.ceil(all.length / 3) * 4]);
  Object.assign(L, { vertices: nv, file, streams, lo: lo.map((v) => +v.toFixed(5)), span: +span.toFixed(5) });
  const back = new Uint8Array(nv * 8); D.decodeVertexBuffer(back, nv, 8, all.subarray(streams.pos[0], streams.pos[0] + streams.pos[1])); if (Buffer.compare(Buffer.from(back), Buffer.from(by(pos)))) throw new Error('the packed corners do not come back as they went in');
}
info.textures = { albedo: 'color.jpg', normal: 'normal.jpg', orm: 'orm.jpg' }; info.small = { albedo: 'color_s.jpg', normal: 'normal_s.jpg', orm: 'orm_s.jpg' }; info.dir = `assets/animals/${id}/`;
// (only its own lines are written: the rest of the file stays as its own writer left it)
const mf = path.join(repo, 'assets/manifest.json'), was = fs.readFileSync(mf, 'utf8'), M = JSON.parse(was), sp = /\n( +)"/.exec(was)?.[1] || ' ', animals = { ...(M.animals || {}), [id]: info }, last = Object.keys(M).pop() === 'animals', at = last ? was.lastIndexOf(`,\n${sp}"animals": {`) : -1;
if (M.animals && at < 0) fs.writeFileSync(mf, JSON.stringify({ ...M, animals }, null, sp.length) + '\n'); else fs.writeFileSync(mf, (at < 0 ? was.replace(/\s*}\s*$/, '') : was.slice(0, at)) + ',\n' + JSON.stringify({ animals }, null, sp.length).slice(2, -2) + '\n}\n');
const size = (f) => fs.statSync(path.join(out, f)).size, whole = (T, l) => (Object.values(T).reduce((s, f) => s + size(f), 0) + size(l)) / 1e6;
console.log(id, files.map(([f, q]) => `${f} ${(q / 1e6).toFixed(2)} MB`).join(', '), `| computer ${whole(info.textures, 'lod0.txt').toFixed(2)} MB, phone ${whole(info.small, 'lod1.txt').toFixed(2)} MB, no card ${((size('lod2.txt') + size('color_s.jpg')) / 1e6).toFixed(2)} MB`);

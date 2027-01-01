// A rigged figure (rig.py) as files a page can fetch: each version of the surface as one text file of meshopt streams, its pictures
// as JPEGs, and what the engine must know at once (its skeleton, how it was tied) in the manifest.
//   node pack.mjs <rigged folder> <repository> <id>        (ARCADIA_MODULES: where meshoptimizer is; pictures are made by pictures.py)
import fs from 'node:fs'; import path from 'node:path'; import { createRequire } from 'node:module';
const { MeshoptEncoder: E, MeshoptDecoder: D } = createRequire((process.env.ARCADIA_MODULES || process.cwd()).replace(/\/?$/, '/'))('meshoptimizer'); await E.ready; await D.ready;
const [src, repo, id] = process.argv.slice(2), out = path.join(repo, 'assets/people', id); fs.mkdirSync(out, { recursive: true });
const info = JSON.parse(fs.readFileSync(path.join(src, 'person.json'))), files = [];
for (const L of info.lods) {
  const rd = (n, T) => { const b = fs.readFileSync(path.join(src, `${L.name}.${n}.bin`)); return new T(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)); };
  const P = rd('P', Float32Array), N = rd('N', Float32Array), U = rd('U', Float32Array), J = rd('J', Uint8Array), W = rd('W', Float32Array); let I = rd('I', Uint32Array); const [remap, nv] = E.reorderMesh(I, true, false), n = nv;      // (reorderMesh renumbers I in place)
  const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (let i = 0; i < P.length; i++) { lo[i % 3] = Math.min(lo[i % 3], P[i]); hi[i % 3] = Math.max(hi[i % 3], P[i]); } const span = Math.max(...hi.map((v, k) => v - lo[k]));
  const pos = new Uint16Array(n * 4), nrm = new Int8Array(n * 4), uv = new Uint16Array(n * 2), jw = new Uint8Array(n * 8), sgn = (v) => (v < 0 ? -1 : 1);
  for (let o = 0; o < remap.length; o++) { const v = remap[o]; if (v === 0xffffffff) continue;
    for (let k = 0; k < 3; k++) pos[v * 4 + k] = Math.round((P[o * 3 + k] - lo[k]) / span * 65535);
    let [x, y, z] = [N[o * 3], N[o * 3 + 1], N[o * 3 + 2]]; const s = Math.abs(x) + Math.abs(y) + Math.abs(z) || 1; x /= s; y /= s; z /= s; if (z < 0) [x, y] = [(1 - Math.abs(y)) * sgn(x), (1 - Math.abs(x)) * sgn(y)]; nrm[v * 4] = Math.round(x * 127); nrm[v * 4 + 1] = Math.round(y * 127);
    uv[v * 2] = Math.round(Math.max(0, Math.min(1, U[o * 2])) * 65535); uv[v * 2 + 1] = Math.round(Math.max(0, Math.min(1, U[o * 2 + 1])) * 65535);
    const w = [0, 1, 2, 3].map((k) => Math.round(W[o * 4 + k] * 255)); w[0] += 255 - w.reduce((a, b) => a + b, 0); for (let k = 0; k < 4; k++) { jw[v * 8 + k] = J[o * 4 + k]; jw[v * 8 + 4 + k] = w[k]; } }
  const by = (a) => new Uint8Array(a.buffer, a.byteOffset, a.byteLength), parts = [['pos', E.encodeVertexBuffer(by(pos), n, 8), 8], ['nrm', E.encodeVertexBuffer(by(nrm), n, 4), 4], ['uv', E.encodeVertexBuffer(by(uv), n, 4), 4], ['jw', E.encodeVertexBuffer(by(jw), n, 8), 8], ['idx', E.encodeIndexBuffer(by(I), I.length, 4), 4]];
  const all = Buffer.concat(parts.map(([, b]) => Buffer.from(b))), streams = {}; let at = 0; for (const [k, b, stride] of parts) { streams[k] = [at, b.length, stride]; at += b.length; }
  const file = `${L.name}.txt`; fs.writeFileSync(path.join(out, file), all.toString('base64')); files.push([file, Math.ceil(all.length / 3) * 4]);
  Object.assign(L, { vertices: n, file, streams, lo: lo.map((v) => +v.toFixed(5)), span: +span.toFixed(5) });
  const back = new Uint8Array(n * 8); D.decodeVertexBuffer(back, n, 8, all.subarray(streams.pos[0], streams.pos[0] + streams.pos[1])); if (Buffer.compare(Buffer.from(back), Buffer.from(by(pos)))) throw new Error('the packed corners do not come back as they went in');
}
// (small: for a phone)
info.textures = { albedo: 'color.jpg', normal: 'normal.jpg', orm: 'orm.jpg' }; info.small = { albedo: 'color_s.jpg', normal: 'normal_s.jpg', orm: 'orm_s.jpg' }; info.dir = `assets/people/${id}/`; delete info.name;
const mf = path.join(repo, 'assets/manifest.json'), M = JSON.parse(fs.readFileSync(mf)), indent = /\n( +)"/.exec(fs.readFileSync(mf, 'utf8'))?.[1].length || 1; M.people = { ...(M.people || {}), [id]: info }; fs.writeFileSync(mf, JSON.stringify(M, null, indent) + '\n');
console.log(id, files.map(([f, b]) => `${f} ${(b / 1e6).toFixed(2)} MB`).join(', '));

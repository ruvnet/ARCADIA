// Reads what thin.py leaves (NumPy's .npz: a zip of plain arrays) and draws figures flat without a browser, so that a find or a pose can be
// looked at in a second.
//   npz(file) -> { name: { shape, data } }        thinned(folder, 0..2) -> { P, I, U, N, C }: corners; triangles; and for each corner of a triangle its place on the picture, its direction, its colour
//   draw({ P, I, N?, C?, uv?, tex? }, { view: 'front' | 'side' | 'back' | 'top' | [yaw, pitch], box: [x0, x1, y0, y1], px }) -> { w, h, rgba, X, Y }: X and Y take a place in metres to a pixel
import fs from 'node:fs'; import path from 'node:path'; import zlib from 'node:zlib'; import { zip } from '../../studio/files.js';

const TYPES = { f4: Float32Array, f8: Float64Array, i4: Int32Array, u4: Uint32Array, u1: Uint8Array, i1: Int8Array, u2: Uint16Array, i2: Int16Array, i8: BigInt64Array };
export function npz(file) {
  const b = fs.readFileSync(file), out = {}; let e = b.length - 22; while (e >= 0 && b.readUInt32LE(e) !== 0x06054b50) e--; if (e < 0) throw new Error(`${file} is not an .npz`);
  for (let n = b.readUInt16LE(e + 10), at = b.readUInt32LE(e + 16); n > 0; n--) {
    const how = b.readUInt16LE(at + 10), size = b.readUInt32LE(at + 20), nl = b.readUInt16LE(at + 28), name = b.toString('utf8', at + 46, at + 46 + nl), o = b.readUInt32LE(at + 42), from = o + 30 + b.readUInt16LE(o + 26) + b.readUInt16LE(o + 28), raw = how ? zlib.inflateRawSync(b.subarray(from, from + size)) : b.subarray(from, from + size);
    const hl = raw[6] > 1 ? raw.readUInt32LE(8) : raw.readUInt16LE(8), h0 = raw[6] > 1 ? 12 : 10, head = raw.toString('latin1', h0, h0 + hl), T = TYPES[/'descr': '[<|=](\w\d)'/.exec(head)?.[1]], shape = /'shape': \(([^)]*)\)/.exec(head)[1].split(',').filter((v) => v.trim()).map(Number), body = raw.subarray(h0 + hl);
    if (T && !/'fortran_order': True/.test(head)) out[name.replace(/\.npy$/, '')] = { shape, data: new T(body.buffer.slice(body.byteOffset, body.byteOffset + body.length)) };
    at += 46 + nl + b.readUInt16LE(at + 30) + b.readUInt16LE(at + 32);
  }
  return out;
}
export function thinned(dir, lod = 0) { const d = npz(path.join(dir, `lod${lod}.npz`)); return { P: d.P.data, I: Uint32Array.from(d.L.data), U: d.U.data, N: d.N.data, C: d.C?.data || null }; }

// ...and the other way: { name: [array, shape] } as an .npz (nothing in it squeezed), for the Python that makes the pictures
export function writeNpz(file, arrays) {
  const name = (a) => Object.keys(TYPES).find((k) => a instanceof TYPES[k]);
  fs.writeFileSync(file, zip(Object.entries(arrays).map(([k, [a, shape]]) => { const t = name(a); let h = `{'descr': '${/1$/.test(t) ? '|' : '<'}${t}', 'fortran_order': False, 'shape': (${shape.join(', ')}${shape.length === 1 ? ',' : ''}), }`; h += ' '.repeat(63 - (10 + h.length) % 64) + '\n'; const H = Buffer.alloc(10); H.write('\x93NUMPY\x01\x00', 'latin1'); H.writeUInt16LE(h.length, 8); return [k + '.npy', new Uint8Array(Buffer.concat([H, Buffer.from(h, 'latin1'), Buffer.from(a.buffer, a.byteOffset, a.byteLength)]))]; })));
}

// N, C: for each corner of a triangle (as thinned gives them) or for each point; uv with tex { w, h, data (rgb or rgba), ch }: the picture itself
export function draw(m, o = {}) {
  const { P, I } = m, n = P.length / 3, v = o.view || 'front', [yaw, pitch] = Array.isArray(v) ? v.map((a) => a * Math.PI / 180) : [{ front: 0, side: Math.PI / 2, back: Math.PI, left: -Math.PI / 2, top: 0 }[v], v === 'top' ? Math.PI / 2 : 0], ss = o.ss || 2;
  // the camera looks along -d; r is to its right, u its up
  const r = [Math.cos(yaw), 0, -Math.sin(yaw)], d = [Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)], u = [d[1] * r[2] - d[2] * r[1], d[2] * r[0] - d[0] * r[2], d[0] * r[1] - d[1] * r[0]];
  const S = new Float32Array(n * 3); let lo = [1e9, 1e9], hi = [-1e9, -1e9]; for (let i = 0; i < n; i++) { const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2]; S[i * 3] = x * r[0] + y * r[1] + z * r[2]; S[i * 3 + 1] = x * u[0] + y * u[1] + z * u[2]; S[i * 3 + 2] = x * d[0] + y * d[1] + z * d[2]; for (let k = 0; k < 2; k++) { lo[k] = Math.min(lo[k], S[i * 3 + k]); hi[k] = Math.max(hi[k], S[i * 3 + k]); } }
  const [x0, x1, y0, y1] = o.box || [lo[0] - 0.03, hi[0] + 0.03, lo[1] - 0.03, hi[1] + 0.03], k = (o.px || 500) / (o.fit === 'w' ? x1 - x0 : y1 - y0), w = Math.round((x1 - x0) * k), h = Math.round((y1 - y0) * k), W = w * ss, H = h * ss, K = k * ss;
  const depth = new Float32Array(W * H).fill(-1e9), out = new Float32Array(W * H * 3), bg = o.bg || [226, 229, 234]; for (let i = 0; i < W * H; i++) { out[i * 3] = bg[0]; out[i * 3 + 1] = bg[1]; out[i * 3 + 2] = bg[2]; }
  const per = m.N && m.N.length === I.length * 3, perC = m.C && m.C.length === I.length * 3, perU = m.uv && m.uv.length === I.length * 2, L = o.light || [0.35 * r[0] + 0.55 * u[0] + 0.75 * d[0], 0.35 * r[1] + 0.55 * u[1] + 0.75 * d[1], 0.35 * r[2] + 0.55 * u[2] + 0.75 * d[2]], gain = o.gain || 1.5, T = m.tex;
  for (let t = 0; t < I.length; t += 3) {
    const a = I[t], b = I[t + 1], c = I[t + 2], ax = (S[a * 3] - x0) * K, ay = (y1 - S[a * 3 + 1]) * K, bx = (S[b * 3] - x0) * K, by = (y1 - S[b * 3 + 1]) * K, cx = (S[c * 3] - x0) * K, cy = (y1 - S[c * 3 + 1]) * K, area = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax); if (Math.abs(area) < 1e-9) continue;
    const back = area > 0, ia = 1 / area, X0 = Math.max(0, Math.floor(Math.min(ax, bx, cx))), X1 = Math.min(W - 1, Math.ceil(Math.max(ax, bx, cx))), Y0 = Math.max(0, Math.floor(Math.min(ay, by, cy))), Y1 = Math.min(H - 1, Math.ceil(Math.max(ay, by, cy))); if (back && o.cull) continue;
    const g = (j, q, i, z) => (q ? (t + j) : i) * 3 + z, nn = m.N ? [0, 1, 2].map((j) => { const i = [a, b, c][j]; const s = 0.42 + 0.72 * Math.max(0, m.N[g(j, per, i, 0)] * L[0] + m.N[g(j, per, i, 1)] * L[1] + m.N[g(j, per, i, 2)] * L[2]); return back ? s * (o.back ?? 0.5) : s; }) : [1, 1, 1], cc = m.C ? [0, 1, 2].map((j) => { const i = [a, b, c][j]; return [0, 1, 2].map((z) => m.C[g(j, perC, i, z)]); }) : null, uu = T ? [0, 1, 2].map((j) => { const i = perU ? t + j : [a, b, c][j]; return [m.uv[i * 2], m.uv[i * 2 + 1]]; }) : null;
    for (let y = Y0; y <= Y1; y++) for (let x = X0; x <= X1; x++) {
      const px = x + 0.5, py = y + 0.5, w0 = ((bx - px) * (cy - py) - (by - py) * (cx - px)) * ia, w1 = ((cx - px) * (ay - py) - (cy - py) * (ax - px)) * ia, w2 = 1 - w0 - w1; if (w0 < 0 || w1 < 0 || w2 < 0) continue;
      const z = w0 * S[a * 3 + 2] + w1 * S[b * 3 + 2] + w2 * S[c * 3 + 2], p = y * W + x; if (z <= depth[p]) continue; depth[p] = z; const s = (w0 * nn[0] + w1 * nn[1] + w2 * nn[2]) * gain; let R = 150, G = 150, B = 155;
      if (T) { const q = (Math.min(T.h - 1, Math.max(0, Math.floor((w0 * uu[0][1] + w1 * uu[1][1] + w2 * uu[2][1]) * T.h))) * T.w + Math.min(T.w - 1, Math.max(0, Math.floor((w0 * uu[0][0] + w1 * uu[1][0] + w2 * uu[2][0]) * T.w)))) * (T.ch || 4); R = T.data[q]; G = T.data[q + 1]; B = T.data[q + 2]; }
      else if (cc) { R = w0 * cc[0][0] + w1 * cc[1][0] + w2 * cc[2][0]; G = w0 * cc[0][1] + w1 * cc[1][1] + w2 * cc[2][1]; B = w0 * cc[0][2] + w1 * cc[1][2] + w2 * cc[2][2]; }
      if (o.paint) { const q = o.paint(t / 3, [a, b, c], [w0, w1, w2]); if (q) [R, G, B] = q; } out[p * 3] = R * s; out[p * 3 + 1] = G * s; out[p * 3 + 2] = B * s;
    }
  }
  const rgba = new Uint8Array(w * h * 4); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { for (let c = 0; c < 3; c++) { let s = 0; for (let j = 0; j < ss; j++) for (let i = 0; i < ss; i++) s += out[((y * ss + j) * W + x * ss + i) * 3 + c]; rgba[(y * w + x) * 4 + c] = Math.min(255, s / (ss * ss)); } rgba[(y * w + x) * 4 + 3] = 255; }
  const at = (p) => [(p[0] * r[0] + p[1] * r[1] + p[2] * r[2] - x0) * k, (y1 - (p[0] * u[0] + p[1] * u[1] + p[2] * u[2])) * k];
  return { w, h, rgba, at, k };
}
const put = (im, x, y, c, a = 1) => { x |= 0; y |= 0; if (x < 0 || y < 0 || x >= im.w || y >= im.h) return; const q = (y * im.w + x) * 4; for (let k = 0; k < 3; k++) im.rgba[q + k] = im.rgba[q + k] * (1 - a) + c[k] * a; };
export function line(im, a, b, c, wide = 1, alpha = 1) { const [x0, y0] = a, [x1, y1] = b, n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) * 2)); for (let i = 0; i <= n; i++) { const x = x0 + (x1 - x0) * i / n, y = y0 + (y1 - y0) * i / n; for (let j = 0; j < wide; j++) for (let k = 0; k < wide; k++) put(im, x + j - (wide - 1) / 2, y + k - (wide - 1) / 2, c, alpha); } }
export function dot(im, a, r, c, edge = [20, 20, 24]) { for (let y = -r - 1; y <= r + 1; y++) for (let x = -r - 1; x <= r + 1; x++) { const d = Math.hypot(x, y); if (d <= r) put(im, a[0] + x, a[1] + y, d > r - 1.3 ? edge : c); } }
export function pictureOf(dir, kind = 'Color') { const f = fs.existsSync(dir) && fs.readdirSync(dir).find((n) => n.startsWith(kind) && /\.(jpe?g|png)$/i.test(n)); return f ? path.join(dir, f) : null; }

// A small software renderer for looking at built models without a browser or a GPU: triangles into a depth buffer, shading from
// the mesh's own normals and vertex colours (so a flat face reads flat and a blend reads smooth, exactly as the data says), a key
// light with shadows, sky light with ambient occlusion, and a ground to stand on. It is a judge of the mesher, not a pretty picture
// maker: nothing is smoothed or hidden that the mesh does not smooth itself.
//
//   import { render, sheet, writePNG } from './model_render.mjs';
//   const img = render(mesh, { size: 420, yaw: 35, pitch: 18, label: 'Mug' });      // -> { w, h, rgba }
//   writePNG('out.png', sheet([img, img2, ...], 4));
import zlib from 'node:zlib'; import fs from 'node:fs';

const norm = (v) => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

// fill triangles of `pts` (x, y, depth per vertex, already in pixels) into a depth buffer; cb(pixel, w0, w1, w2, triangle) on each pixel won
function raster(pts, index, w, h, depth, cb) {
  for (let t = 0; t < index.length; t += 3) {
    const a = index[t] * 3, b = index[t + 1] * 3, c = index[t + 2] * 3, ax = pts[a], ay = pts[a + 1], bx = pts[b], by = pts[b + 1], cx = pts[c], cy = pts[c + 1];
    const area = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax); if (!(Math.abs(area) > 1e-12)) continue;
    const x0 = Math.max(0, Math.floor(Math.min(ax, bx, cx))), x1 = Math.min(w - 1, Math.ceil(Math.max(ax, bx, cx))), y0 = Math.max(0, Math.floor(Math.min(ay, by, cy))), y1 = Math.min(h - 1, Math.ceil(Math.max(ay, by, cy))), ia = 1 / area;
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const px = x + 0.5, py = y + 0.5, w0 = ((bx - px) * (cy - py) - (by - py) * (cx - px)) * ia, w1 = ((cx - px) * (ay - py) - (cy - py) * (ax - px)) * ia, w2 = 1 - w0 - w1;
      if (w0 < -1e-9 || w1 < -1e-9 || w2 < -1e-9) continue;
      const z = w0 * pts[a + 2] + w1 * pts[b + 2] + w2 * pts[c + 2], p = y * w + x; if (z < depth[p]) { depth[p] = z; if (cb) cb(p, w0, w1, w2, t); }
    }
  }
}

// mesh: { position, normal, color (linear), surface, index }. o: { size, yaw, pitch (degrees), label, ss, bg, flat, zoom, target, wire }
export function render(mesh, o = {}) {
  const size = o.size || 420, ss = o.ss || 2, W = (o.width || size) * ss, H = (o.height || size) * ss, P = mesh.position, N = mesh.normal, Cc = mesh.color, Sf = mesh.surface, idx = mesh.index, nv = P.length / 3;
  let lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (let i = 0; i < nv; i++) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], P[i * 3 + k]); hi[k] = Math.max(hi[k], P[i * 3 + k]); }
  if (!nv) { lo = [-0.5, 0, -0.5]; hi = [0.5, 1, 0.5]; }
  const ctr = o.target || [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2], rad = Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) / 2 || 1, groundY = o.ground ?? lo[1];
  const yaw = (o.yaw ?? 35) * Math.PI / 180, pitch = (o.pitch ?? 18) * Math.PI / 180, fov = 24 * Math.PI / 180, dist = rad / Math.sin(fov / 2) * 1.08 / (o.zoom || 1);
  const fwd = norm([-Math.sin(yaw) * Math.cos(pitch), -Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)]), eye = [ctr[0] - fwd[0] * dist, ctr[1] - fwd[1] * dist, ctr[2] - fwd[2] * dist], right = norm(cross(fwd, [0, 1, 0])), up = cross(right, fwd), f = H / 2 / Math.tan(fov / 2);
  // ---- the model into the frame
  const pts = new Float32Array(nv * 3), depth = new Float32Array(W * H).fill(1e9), tri = new Int32Array(W * H).fill(-1), bw = new Float32Array(W * H * 2);
  for (let i = 0; i < nv; i++) { const d = [P[i * 3] - eye[0], P[i * 3 + 1] - eye[1], P[i * 3 + 2] - eye[2]], z = dot(d, fwd); pts[i * 3] = W / 2 + dot(d, right) / z * f; pts[i * 3 + 1] = H / 2 - dot(d, up) / z * f; pts[i * 3 + 2] = z; }
  raster(pts, idx, W, H, depth, (p, w0, w1, w2, t) => { tri[p] = t; bw[p * 2] = w0; bw[p * 2 + 1] = w1; });
  // ---- the key light's view, for shadows
  const Ld = norm(o.light || [-0.45, 0.82, 0.55]), lr = norm(cross(Ld, [0.01, 1, 0.02])), lu = cross(lr, Ld), SM = 1024, sdepth = new Float32Array(SM * SM).fill(1e9), spts = new Float32Array(nv * 3), sscale = SM / (rad * 2.3);
  const toLight = (x, y, z) => [SM / 2 + ((x - ctr[0]) * lr[0] + (y - ctr[1]) * lr[1] + (z - ctr[2]) * lr[2]) * sscale, SM / 2 + ((x - ctr[0]) * lu[0] + (y - ctr[1]) * lu[1] + (z - ctr[2]) * lu[2]) * sscale, -((x - ctr[0]) * Ld[0] + (y - ctr[1]) * Ld[1] + (z - ctr[2]) * Ld[2])];
  for (let i = 0; i < nv; i++) { const q = toLight(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]); spts[i * 3] = q[0]; spts[i * 3 + 1] = q[1]; spts[i * 3 + 2] = q[2]; }
  raster(spts, idx, SM, SM, sdepth, null);
  const lit = (x, y, z, bias) => { const q = toLight(x, y, z); let s = 0, n = 0; for (let dy = -1.5; dy <= 1.5; dy++) for (let dx = -1.5; dx <= 1.5; dx++) { const sx = Math.round(q[0] + dx * 1.3), sy = Math.round(q[1] + dy * 1.3); n++; if (sx < 0 || sy < 0 || sx >= SM || sy >= SM || q[2] - bias <= sdepth[sy * SM + sx]) s++; } return s / n; };
  // ---- shade
  const out = new Float32Array(W * H * 3), bgTop = o.bg || [0.80, 0.84, 0.90], bgBot = [0.60, 0.63, 0.69], ground = [0.66, 0.68, 0.72], view = [0, 0, 0], sky = [0.62, 0.70, 0.86], bounce = [0.34, 0.31, 0.28], sun = [1.0, 0.95, 0.86];
  const wpos = new Float32Array(W * H * 3), wnor = new Float32Array(W * H * 3);
  for (let p = 0; p < W * H; p++) {
    const t = tri[p]; if (t < 0) continue; const a = idx[t], b = idx[t + 1], c = idx[t + 2], w0 = bw[p * 2], w1 = bw[p * 2 + 1], w2 = 1 - w0 - w1;
    // perspective-correct weights
    const za = pts[a * 3 + 2], zb = pts[b * 3 + 2], zc = pts[c * 3 + 2], k0 = w0 / za, k1 = w1 / zb, k2 = w2 / zc, ks = 1 / (k0 + k1 + k2), u = k0 * ks, v = k1 * ks, w = k2 * ks;
    for (let k = 0; k < 3; k++) wpos[p * 3 + k] = u * P[a * 3 + k] + v * P[b * 3 + k] + w * P[c * 3 + k];
    let n = o.flat ? norm(cross([P[b * 3] - P[a * 3], P[b * 3 + 1] - P[a * 3 + 1], P[b * 3 + 2] - P[a * 3 + 2]], [P[c * 3] - P[a * 3], P[c * 3 + 1] - P[a * 3 + 1], P[c * 3 + 2] - P[a * 3 + 2]])) : norm([u * N[a * 3] + v * N[b * 3] + w * N[c * 3], u * N[a * 3 + 1] + v * N[b * 3 + 1] + w * N[c * 3 + 1], u * N[a * 3 + 2] + v * N[b * 3 + 2] + w * N[c * 3 + 2]]);
    wnor[p * 3] = n[0]; wnor[p * 3 + 1] = n[1]; wnor[p * 3 + 2] = n[2];
  }
  // ambient occlusion from the depth buffer: how much of the half-ball above each point is filled
  const aoR = rad * 0.11, K = 14, kern = []; for (let i = 0; i < K; i++) { const z = (i + 0.5) / K, r = Math.sqrt(1 - z * z), a = i * 2.399963; kern.push([Math.cos(a) * r, Math.sin(a) * r, z, 0.35 + 0.65 * ((i * 7) % K) / K]); }
  for (let p = 0; p < W * H; p++) {
    const py = Math.floor(p / W), px = p - py * W, t = tri[p]; let col;
    view[0] = (px + 0.5 - W / 2) / f; view[1] = -(py + 0.5 - H / 2) / f; const dir = norm([fwd[0] + right[0] * view[0] + up[0] * view[1], fwd[1] + right[1] * view[0] + up[1] * view[1], fwd[2] + right[2] * view[0] + up[2] * view[1]]);
    if (t < 0) {
      const g = py / H; col = [bgTop[0] + (bgBot[0] - bgTop[0]) * g, bgTop[1] + (bgBot[1] - bgTop[1]) * g, bgTop[2] + (bgBot[2] - bgTop[2]) * g];
      if (dir[1] < -1e-4 && !o.noGround) { const s = (groundY - eye[1]) / dir[1], gx = eye[0] + dir[0] * s, gz = eye[2] + dir[2] * s, r = Math.hypot(gx - ctr[0], gz - ctr[2]) / rad, fade = Math.max(0, Math.min(1, (2.6 - r) / 1.4));
        if (fade > 0) { const sh = lit(gx, groundY, gz, rad * 0.004), gcol = ground.map((v2) => v2 * (0.42 + 0.58 * sh)); col = col.map((v2, k) => v2 + (gcol[k] - v2) * fade); } }
    } else {
      const a = idx[t], b = idx[t + 1], c = idx[t + 2], w0 = bw[p * 2], w1 = bw[p * 2 + 1], w2 = 1 - w0 - w1, za = pts[a * 3 + 2], zb = pts[b * 3 + 2], zc = pts[c * 3 + 2], k0 = w0 / za, k1 = w1 / zb, k2 = w2 / zc, ks = 1 / (k0 + k1 + k2), u = k0 * ks, v = k1 * ks, w = k2 * ks;
      const alb = [0, 1, 2].map((k) => u * Cc[a * 3 + k] + v * Cc[b * 3 + k] + w * Cc[c * 3 + k]), rough = u * Sf[a * 4] + v * Sf[b * 4] + w * Sf[c * 4], metal = u * Sf[a * 4 + 1] + v * Sf[b * 4 + 1] + w * Sf[c * 4 + 1], glow = u * Sf[a * 4 + 2] + v * Sf[b * 4 + 2] + w * Sf[c * 4 + 2];
      let n = [wnor[p * 3], wnor[p * 3 + 1], wnor[p * 3 + 2]]; const pos = [wpos[p * 3], wpos[p * 3 + 1], wpos[p * 3 + 2]]; if (dot(n, dir) > 0.2) n = n.map((x) => -x);
      // occlusion
      const tx = norm(cross(n, Math.abs(n[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0])), ty = cross(n, tx); let occ = 0;
      for (const kq of kern) { const s = aoR * kq[3], q = [pos[0] + (tx[0] * kq[0] + ty[0] * kq[1] + n[0] * kq[2]) * s, pos[1] + (tx[1] * kq[0] + ty[1] * kq[1] + n[1] * kq[2]) * s, pos[2] + (tx[2] * kq[0] + ty[2] * kq[1] + n[2] * kq[2]) * s];
        if (q[1] < groundY && !o.noGround) { occ += 1; continue; }
        const d = [q[0] - eye[0], q[1] - eye[1], q[2] - eye[2]], z = dot(d, fwd), sx = Math.floor(W / 2 + dot(d, right) / z * f), sy = Math.floor(H / 2 - dot(d, up) / z * f); if (sx < 0 || sy < 0 || sx >= W || sy >= H) continue;
        const dz = z - depth[sy * W + sx]; if (dz > aoR * 0.04 && dz < aoR * 2.5) occ += 1; }
      const ao = 1 - 0.85 * occ / K, ndl = Math.max(0, dot(n, Ld)), off = rad * (0.006 + 0.012 * (1 - ndl)), sh = ndl > 0 ? lit(pos[0] + n[0] * off, pos[1] + n[1] * off, pos[2] + n[2] * off, rad * 0.006) : 0;      // (stand off the surface further where the light only grazes it, or it shadows itself in spots)
      const hemi = 0.5 + 0.5 * n[1], amb = [0, 1, 2].map((k) => (bounce[k] + (sky[k] - bounce[k]) * hemi) * ao), hv = norm([Ld[0] - dir[0], Ld[1] - dir[1], Ld[2] - dir[2]]), ndh = Math.max(0, dot(n, hv)), ndv = Math.max(0, -dot(n, dir));
      const shin = 2 / Math.max(0.002, rough ** 4) - 2, spec = Math.pow(ndh, shin) * (shin + 2) / 8 * ndl * sh, fres = Math.pow(1 - ndv, 5), f0 = [0, 1, 2].map((k) => 0.04 + (alb[k] - 0.04) * metal), rim = Math.pow(1 - ndv, 3) * 0.25 * ao;
      // a glossy thing mirrors its surroundings: stand in a soft sky-to-ground gradient for them
      const rv = dir.map((x, k) => x - 2 * dot(dir, n) * n[k]), envK = (1 - rough) ** 2 * ao, env = [0, 1, 2].map((k) => (bounce[k] + (sky[k] * 1.25 - bounce[k]) * Math.max(0, Math.min(1, 0.5 + rv[1] * 0.9))));
      col = [0, 1, 2].map((k) => { const dif = alb[k] * (1 - metal) * (amb[k] * 0.62 + sun[k] * ndl * sh * 1.55 + rim * sky[k]), sp = (f0[k] + (1 - f0[k]) * fres) * (sun[k] * spec * 1.3 + env[k] * envK * (0.25 + 0.75 * metal) + amb[k] * metal * 0.6); return dif + sp + alb[k] * glow * 1.6; });
      if (o.wire) { const m = Math.min(w0, w1, w2); if (m < 0.03) col = col.map((x) => x * 0.55); }
    }
    out[p * 3] = col[0]; out[p * 3 + 1] = col[1]; out[p * 3 + 2] = col[2];
  }
  // ---- down to size, tone and gamma
  const w = W / ss, h = H / ss, rgba = new Uint8Array(w * h * 4), tone = (x) => { x *= 0.92; const y = (x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14); return Math.pow(Math.max(0, Math.min(1, y)), 1 / 2.2); };
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let r = 0, g = 0, b = 0; for (let j = 0; j < ss; j++) for (let i = 0; i < ss; i++) { const p = ((y * ss + j) * W + x * ss + i) * 3; r += out[p]; g += out[p + 1]; b += out[p + 2]; } const k = 1 / (ss * ss), q = (y * w + x) * 4; rgba[q] = tone(r * k) * 255; rgba[q + 1] = tone(g * k) * 255; rgba[q + 2] = tone(b * k) * 255; rgba[q + 3] = 255; }
  const img = { w, h, rgba }; if (o.label) text(img, 10, h - 20, o.label, [24, 28, 36]); if (o.note) text(img, 10, 10, o.note, [60, 66, 78]);
  return img;
}

// ---- a 5x7 font, enough for labels ----
const FONT = { A: '0e11111f111111', B: '1e11111e11111e', C: '0e11101010110e', D: '1e11111111111e', E: '1f10101e10101f', F: '1f10101e101010', G: '0e11101711110f', H: '1111111f111111', I: '0e04040404040e', J: '0702020202120c', K: '11121418141211', L: '1010101010101f', M: '111b1515111111', N: '11191513111111', O: '0e11111111110e', P: '1e11111e101010', Q: '0e11111115120d', R: '1e11111e141211', S: '0f10100e01011e', T: '1f040404040404', U: '1111111111110e', V: '1111111111 0a04'.replace(' ', ''), W: '11111115151b11', X: '11110a040a1111', Y: '11110a04040404', Z: '1f01020408101f',
  0: '0e11131519110e', 1: '040c040404040e', 2: '0e11010204081f', 3: '1f02040201110e', 4: '02060a121f0202', 5: '1f101e0101110e', 6: '0608101e11110e', 7: '1f010204080808', 8: '0e11110e11110e', 9: '0e11110f01020c', ' ': '00000000000000', '.': '0000000000000c', ',': '00000000000408', ':': '000c0c000c0c00', '-': '0000001f000000', '/': '01010204081010', '(': '02040808080402', ')': '08040202020408', '%': '18190204081303', '+': '0004041f040400', '=': '00001f001f0000', "'": '04040800000000' };
export function text(img, x, y, str, col = [20, 20, 20], scale = 2) {
  for (const ch of String(str).toUpperCase()) { const g = FONT[ch] || FONT[' ']; for (let r = 0; r < 7; r++) { const bits = parseInt(g.slice(r * 2, r * 2 + 2), 16); for (let c = 0; c < 5; c++) if (bits >> (4 - c) & 1) for (let sy = 0; sy < scale; sy++) for (let sx = 0; sx < scale; sx++) { const px = x + c * scale + sx, py = y + r * scale + sy; if (px >= 0 && py >= 0 && px < img.w && py < img.h) { const q = (py * img.w + px) * 4; img.rgba[q] = col[0]; img.rgba[q + 1] = col[1]; img.rgba[q + 2] = col[2]; } } } x += 6 * scale; }
}
// tiles side by side, `cols` to a row
export function sheet(tiles, cols = 4, gap = 4, bg = [236, 238, 242]) {
  const tw = Math.max(...tiles.map((t) => t.w)), th = Math.max(...tiles.map((t) => t.h)), rows = Math.ceil(tiles.length / cols), w = cols * tw + (cols + 1) * gap, h = rows * th + (rows + 1) * gap, rgba = new Uint8Array(w * h * 4);
  for (let i = 0; i < w * h; i++) { rgba[i * 4] = bg[0]; rgba[i * 4 + 1] = bg[1]; rgba[i * 4 + 2] = bg[2]; rgba[i * 4 + 3] = 255; }
  tiles.forEach((t, i) => { const ox = gap + (i % cols) * (tw + gap), oy = gap + Math.floor(i / cols) * (th + gap); for (let y = 0; y < t.h; y++) rgba.set(t.rgba.subarray(y * t.w * 4, (y + 1) * t.w * 4), ((oy + y) * w + ox) * 4); });
  return { w, h, rgba };
}
const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
const crc = (buf) => { let c = 0xffffffff; for (let i = 0; i < buf.length; i++) c = CRC[(c ^ buf[i]) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
export function writePNG(file, img) {
  const raw = Buffer.alloc((img.w * 4 + 1) * img.h); for (let y = 0; y < img.h; y++) { raw[y * (img.w * 4 + 1)] = 0; Buffer.from(img.rgba.buffer, img.rgba.byteOffset + y * img.w * 4, img.w * 4).copy(raw, y * (img.w * 4 + 1) + 1); }
  const chunk = (type, data) => { const len = Buffer.alloc(4); len.writeUInt32BE(data.length); const td = Buffer.concat([Buffer.from(type), data]), c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([len, td, c]); };
  const head = Buffer.alloc(13); head.writeUInt32BE(img.w, 0); head.writeUInt32BE(img.h, 4); head[8] = 8; head[9] = 6;
  fs.writeFileSync(file, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', zlib.deflateSync(raw, { level: 6 })), chunk('IEND', Buffer.alloc(0))]));
}

// ---- a built character bent by its bones: linear blend skinning, as a renderer would do it ----
// mesh: with skinIndex and skinWeight; rig: { bones: [{ name, parent, pos }] }; turns: { boneName: [pitch, yaw, roll] degrees }. Returns a mesh with moved positions and normals.
export function skinPose(mesh, rig, turns = {}) {
  const RAD = Math.PI / 180, nB = rig.bones.length, W = [], rot = (r) => { const cx = Math.cos(r[0] * RAD), sx = Math.sin(r[0] * RAD), cy = Math.cos(r[1] * RAD), sy = Math.sin(r[1] * RAD), cz = Math.cos(r[2] * RAD), sz = Math.sin(r[2] * RAD); return [cy * cz + sy * sx * sz, -cy * sz + sy * sx * cz, sy * cx, cx * sz, cx * cz, -sx, -sy * cz + cy * sx * sz, sy * sz + cy * sx * cz, cy * cx]; };
  const mul = (a, b) => { const o = new Array(12); for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) o[r * 4 + c] = a[r * 4] * b[c] + a[r * 4 + 1] * b[4 + c] + a[r * 4 + 2] * b[8 + c] + (c === 3 ? a[r * 4 + 3] : 0); return o; };
  for (let i = 0; i < nB; i++) { const b = rig.bones[i], R = rot(turns[b.name] || [0, 0, 0]), p = b.pos;      // turn about the bone's own joint, then whatever its parent does
    const local = [R[0], R[1], R[2], p[0] - (R[0] * p[0] + R[1] * p[1] + R[2] * p[2]), R[3], R[4], R[5], p[1] - (R[3] * p[0] + R[4] * p[1] + R[5] * p[2]), R[6], R[7], R[8], p[2] - (R[6] * p[0] + R[7] * p[1] + R[8] * p[2])];
    W.push(b.parent >= 0 ? mul(W[b.parent], local) : local); }
  const P = mesh.position, N = mesh.normal, n = P.length / 3, pos = new Float32Array(P.length), nor = new Float32Array(N.length);
  for (let v = 0; v < n; v++) { let x = 0, y = 0, z = 0, nx = 0, ny = 0, nz = 0; const px = P[v * 3], py = P[v * 3 + 1], pz = P[v * 3 + 2], ax = N[v * 3], ay = N[v * 3 + 1], az = N[v * 3 + 2];
    for (let k = 0; k < 4; k++) { const w = mesh.skinWeight[v * 4 + k]; if (!(w > 0)) continue; const m = W[mesh.skinIndex[v * 4 + k]]; x += w * (m[0] * px + m[1] * py + m[2] * pz + m[3]); y += w * (m[4] * px + m[5] * py + m[6] * pz + m[7]); z += w * (m[8] * px + m[9] * py + m[10] * pz + m[11]); nx += w * (m[0] * ax + m[1] * ay + m[2] * az); ny += w * (m[4] * ax + m[5] * ay + m[6] * az); nz += w * (m[8] * ax + m[9] * ay + m[10] * az); }
    const l = Math.hypot(nx, ny, nz) || 1; pos[v * 3] = x; pos[v * 3 + 1] = y; pos[v * 3 + 2] = z; nor[v * 3] = nx / l; nor[v * 3 + 1] = ny / l; nor[v * 3 + 2] = nz / l; }
  return { ...mesh, position: pos, normal: nor };
}

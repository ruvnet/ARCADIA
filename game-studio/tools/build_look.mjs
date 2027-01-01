// Looks at what engine/build makes without a browser or a graphics card: triangles into a depth buffer, one sun with shadows, a sky, the shade
// each corner carries, and the same grain the page's shader draws (engine/build/skin.js), written again in plain JavaScript. It is for judging
// form and proportion from the street, from above and at arm's length, many times an hour.
//
//   import { look, sheet, writePNG } from './build_look.mjs';
//   writePNG('house.png', look(mesh, { eye: [6, 1.7, 9], target: [0, 1.6, 0], fov: 40, width: 960, height: 600, hour: 'day' }));
//   node tools/build_look.mjs teahouse [--view street|above|near|inside|...] [--seed 3] [--p width=5.46,lit=1] [--level 0] [--dusk] [--out x.png]
import { sheet, writePNG, text } from './model_render.mjs';
import { BY_NUMBER, STUFF } from '../engine/build/stuff.js';
export { sheet, writePNG };

const norm = (v) => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const lin = (c) => (c <= 0 ? 0 : Math.pow(c, 2.2)), clamp = (v, a, b) => (v < a ? a : v > b ? b : v), smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }, mix = (a, b, t) => a + (b - a) * t;
const hash = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
export const vnoise = (x, y) => { const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi, u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf); return mix(mix(hash(xi, yi), hash(xi + 1, yi), u), mix(hash(xi, yi + 1), hash(xi + 1, yi + 1), u), v); };
const band = (px, f) => 1 - smooth(0.22, 0.7, px * f);      // how much of a grain of f lines a metre is left when a pixel covers px metres

// What a stuff looks like at a place on its piece (a: metres along the grain, c: metres across, sd: the piece's own number, x: the stuff's extra), as
// skin.js has it: -> [how much lighter or darker, roughness]
export function grain(kind, a, c, sd, x, px, wx, wy, wz, ny) {
  switch (kind) {
    case 'wood': case 'char': case 'paint': { const o = sd * 61.7, w = vnoise(a * 1.7 + o, c * 7 + o) * 0.05, k = 1 - (0.30 * (vnoise(a * 2.2 + o, (c + w) * 95) - 0.35)) * band(px, 60) - 0.22 * (vnoise(a * 0.9 + o, (c + w) * 26) - 0.5) * band(px, 18); return kind === 'paint' ? 1 - (1 - k) * 0.3 : kind === 'char' ? 1 - (1 - k) * 1.6 : k; }
    case 'plaster': return (0.93 + 0.14 * vnoise(a * 1.1 + 3, c * 0.9 + sd * 9)) * (1 - 0.07 * (vnoise(a * 9, c * 23) - 0.5) * band(px, 15)) * (1 - 0.05 * (vnoise(a * 90, c * 90) - 0.5) * band(px, 60));
    case 'tile': return 0.92 + 0.16 * vnoise(a * 14 + sd * 30, c * 14) * band(px, 10);
    case 'thatch': { const k = band(px, 60); return ((0.72 + 0.5 * vnoise(c * 95 + sd * 40, a * 3.2)) * k + 0.97 * (1 - k)) * (0.86 + 0.24 * vnoise(c * 9, a * 1.4)) * (0.95 + 0.07 * smooth(0, 0.3, (a * 1.9 + vnoise(c * 1.3, 1) * 0.5) % 1)); }
    case 'stone': case 'slate': { const k = 0.82 + 0.3 * vnoise(a * 3 + sd * 50, c * 3 + sd * 20); return k * (1 - 0.22 * (vnoise(a * 38, c * 38 + sd * 9) - 0.45) * band(px, 26)); }
    case 'brick': return (0.86 + 0.26 * vnoise(a * 24 + sd * 70, c * 24)) * (1 - 0.2 * (vnoise(a * 90, c * 90) - 0.5) * band(px, 60));
    case 'bamboo': { const n = (a * 3.1 + sd) % 1; return (1 - 0.35 * smooth(0.06, 0.0, Math.abs(n - 0.5)) * band(px, 12)) * (0.94 + 0.1 * vnoise(a * 3, c * 160)); }
    case 'mat': { const w = Math.sin(c * 1100) * 0.06 * band(px, 170); return 0.95 + w + 0.08 * (vnoise(a * 3, c * 40 + sd * 9) - 0.5); }
    case 'cloth': return 0.97 + 0.05 * Math.sin(a * 2200) * Math.sin(c * 2200) * band(px, 360) + 0.06 * (vnoise(a * 6, c * 6) - 0.5);
    case 'straw': return 0.8 + 0.4 * vnoise(c * 260, a * 9) * band(px, 90);
    case 'earth': return 0.82 + 0.3 * vnoise(wx * 2.3, wz * 2.3) - 0.2 * (vnoise(wx * 23, wz * 23) - 0.5) * band(px, 16);
    case 'leaf': return 0.75 + 0.5 * vnoise(a * 30 + sd * 9, c * 30);
    case 'paper': return 0.97 + 0.05 * vnoise(a * 30, c * 30) * band(px, 20);
  } return 1;
}
// the bond of a brick wall drawn on a flat face (extra 1): courses of 75 mm, stretchers and headers by turns, joints of 10 mm. -> [how light, mortar 0..1]
export function bond(a, c, px) { const row = Math.floor(c / 0.075), v = c - row * 0.075, per = 0.3375, u0 = a + (row & 1 ? 0.16875 : 0), n = Math.floor(u0 / per), u = u0 - n * per, head = u > 0.225, h = hash(n * 2 + (head ? 1 : 0), row), k = band(px, 14), mortar = Math.max(v > 0.065 ? 1 : 0, (u > 0.215 && u < 0.225) || u > 0.3275 ? 1 : 0); return [1 + (h - 0.5) * 0.4 * k, mortar * k + 0.17 * (1 - k)]; }

// mesh: { position, normal, color, lay, aux, index } with the many-times shapes already spread (solid.js spread). A ground is laid at y = 0 unless o.ground is false.
export function look(mesh, o = {}) {
  const w = o.width || 900, h = o.height || 600, ss = o.ss || 2, W = w * ss, H = h * ss, P = mesh.position, N = mesh.normal, C = mesh.color, L = mesh.lay, A = mesh.aux, I = mesh.index, nv = P.length / 3, shadeOf = mesh.shade;
  const eye = o.eye || [6, 2, 9], tgt = o.target || [0, 1.5, 0], fov = (o.fov || 40) * Math.PI / 180, fwd = norm([tgt[0] - eye[0], tgt[1] - eye[1], tgt[2] - eye[2]]), right = norm(cross(fwd, [0, 1, 0])), up = cross(right, fwd), f = H / 2 / Math.tan(fov / 2), near = o.near || 0.05;
  const depth = new Float32Array(W * H).fill(1e9), tri = new Int32Array(W * H).fill(-1), b0 = new Float32Array(W * H), b1 = new Float32Array(W * H);
  // corners in the camera's frame; a triangle that crosses the near side is cut there
  const V = new Float32Array(nv * 3); for (let i = 0; i < nv * 3; i += 3) { const x = P[i] - eye[0], y = P[i + 1] - eye[1], z = P[i + 2] - eye[2]; V[i] = x * right[0] + y * right[1] + z * right[2]; V[i + 1] = x * up[0] + y * up[1] + z * up[2]; V[i + 2] = x * fwd[0] + y * fwd[1] + z * fwd[2]; }
  const draw = (t, q) => {      // q: three or more of [x, y, z, w0, w1] in the camera's frame
    const s = q.map(([x, y, z, a, b]) => [W / 2 + x / z * f, H / 2 - y / z * f, 1 / z, a / z, b / z]);
    for (let k = 1; k < s.length - 1; k++) {
      const p = s[0], r = s[k], u = s[k + 1], area = (r[0] - p[0]) * (u[1] - p[1]) - (r[1] - p[1]) * (u[0] - p[0]); if (area >= -1e-9) { if (!o.both || !(Math.abs(area) > 1e-9)) continue; } const ia = 1 / area;
      const x0 = Math.max(0, Math.floor(Math.min(p[0], r[0], u[0]) - 0.5)), x1 = Math.min(W - 1, Math.ceil(Math.max(p[0], r[0], u[0]) - 0.5)), y0 = Math.max(0, Math.floor(Math.min(p[1], r[1], u[1]) - 0.5)), y1 = Math.min(H - 1, Math.ceil(Math.max(p[1], r[1], u[1]) - 0.5));
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const px = x + 0.5, py = y + 0.5, a = ((r[0] - px) * (u[1] - py) - (r[1] - py) * (u[0] - px)) * ia, b = ((u[0] - px) * (p[1] - py) - (u[1] - py) * (p[0] - px)) * ia, c = 1 - a - b; if (a < 0 || b < 0 || c < 0) continue; const iz = a * p[2] + b * r[2] + c * u[2], z = 1 / iz, i = y * W + x; if (z < depth[i]) { depth[i] = z; tri[i] = t; b0[i] = (a * p[3] + b * r[3] + c * u[3]) * z; b1[i] = (a * p[4] + b * r[4] + c * u[4]) * z; } }
    }
  };
  for (let t = 0; t < I.length; t += 3) {
    const a = I[t] * 3, b = I[t + 1] * 3, c = I[t + 2] * 3, za = V[a + 2], zb = V[b + 2], zc = V[c + 2]; if (za < near && zb < near && zc < near) continue; const q = [[V[a], V[a + 1], za, 1, 0], [V[b], V[b + 1], zb, 0, 1], [V[c], V[c + 1], zc, 0, 0]];
    if (za >= near && zb >= near && zc >= near) { draw(t, q); continue; } const cutq = []; for (let i = 0; i < 3; i++) { const p = q[i], r = q[(i + 1) % 3]; if (p[2] >= near) cutq.push(p); if ((p[2] >= near) !== (r[2] >= near)) { const k = (near - p[2]) / (r[2] - p[2]); cutq.push(p.map((v, j) => v + (r[j] - v) * k)); } } if (cutq.length > 2) draw(t, cutq);
  }
  // the sun's own view
  const dusk = o.hour === 'dusk', night = o.hour === 'night', Ld = norm(o.sun || (dusk ? [-0.85, 0.22, 0.3] : [-0.5, 0.75, 0.62])), sunC = night ? [0.10, 0.14, 0.24] : dusk ? [0.95, 0.42, 0.18] : [3.1, 2.85, 2.45], skyC = night ? [0.035, 0.05, 0.10] : dusk ? [0.16, 0.17, 0.27] : [0.62, 0.78, 1.05], gndC = night ? [0.02, 0.02, 0.03] : dusk ? [0.12, 0.09, 0.08] : [0.34, 0.31, 0.25], glowK = night ? 1 : dusk ? 0.8 : o.glow || 0;
  let lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (let i = 0; i < nv; i++) for (let k = 0; k < 3; k++) { const v = P[i * 3 + k]; if (v < lo[k]) lo[k] = v; if (v > hi[k]) hi[k] = v; }
  const mid = [0, 1, 2].map((k) => (lo[k] + hi[k]) / 2), rad = Math.min(o.reach || 1e9, Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) / 2) * 1.05, at = o.reach ? tgt : mid, lr = norm(cross(Ld, [0.01, 1, 0.02])), lu = cross(lr, Ld), SM = o.shadow || 2048, sd = new Float32Array(SM * SM).fill(1e9), sk = SM / (rad * 2);
  const ls = (x, y, z) => { const a = x - at[0], b = y - at[1], c = z - at[2]; return [SM / 2 + (a * lr[0] + b * lr[1] + c * lr[2]) * sk, SM / 2 + (a * lu[0] + b * lu[1] + c * lu[2]) * sk, -(a * Ld[0] + b * Ld[1] + c * Ld[2])]; };
  { const S = new Float32Array(nv * 3); for (let i = 0; i < nv; i++) { const q = ls(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]); S[i * 3] = q[0]; S[i * 3 + 1] = q[1]; S[i * 3 + 2] = q[2]; }
    for (let t = 0; t < I.length; t += 3) { const a = I[t] * 3, b = I[t + 1] * 3, c = I[t + 2] * 3, ax = S[a], ay = S[a + 1], bx = S[b], by = S[b + 1], cx = S[c], cy = S[c + 1], area = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax); if (!(Math.abs(area) > 1e-9)) continue; const ia = 1 / area, x0 = Math.max(0, Math.floor(Math.min(ax, bx, cx))), x1 = Math.min(SM - 1, Math.ceil(Math.max(ax, bx, cx))), y0 = Math.max(0, Math.floor(Math.min(ay, by, cy))), y1 = Math.min(SM - 1, Math.ceil(Math.max(ay, by, cy)));
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const px = x + 0.5, py = y + 0.5, u = ((bx - px) * (cy - py) - (by - py) * (cx - px)) * ia, v = ((cx - px) * (ay - py) - (cy - py) * (ax - px)) * ia, k = 1 - u - v; if (u < -1e-6 || v < -1e-6 || k < -1e-6) continue; const z = u * S[a + 2] + v * S[b + 2] + k * S[c + 2], i = y * SM + x; if (z < sd[i]) sd[i] = z; } } }
  const lit = (x, y, z, bias) => { const q = ls(x, y, z); let s = 0; for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const sx = Math.floor(q[0] + i * 1.2), sy = Math.floor(q[1] + j * 1.2); if (sx < 0 || sy < 0 || sx >= SM || sy >= SM || q[2] - bias <= sd[sy * SM + sx]) s++; } return s / 9; };
  const out = new Float32Array(W * H * 3), bias = 1.6 / sk + 0.01, ground = o.ground ?? 0, water = o.water ?? null, hAt = o.heightAt || null, sky = (d) => { const u = clamp(d[1] * 1.6 + 0.08, 0, 1), top = night ? [0.012, 0.02, 0.05] : dusk ? [0.12, 0.16, 0.34] : [0.22, 0.42, 0.85], bot = night ? [0.03, 0.04, 0.07] : dusk ? [0.75, 0.40, 0.24] : [0.80, 0.88, 0.95]; return [0, 1, 2].map((k) => mix(bot[k], top[k], Math.sqrt(u))); };
  const lamps = (o.lamps || []).map((l) => ({ at: l.at, c: l.color || [1, 0.72, 0.4], k: l.strength ?? 5, r: l.range || 8 }));
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x, t = tri[i], sx = (x + 0.5 - W / 2) / f, sy = -(y + 0.5 - H / 2) / f, dir = norm([fwd[0] + right[0] * sx + up[0] * sy, fwd[1] + right[1] * sx + up[1] * sy, fwd[2] + right[2] * sx + up[2] * sy]); let col, p, n, alb, rough = 0.9, metal = 0, ao = 1, em = [0, 0, 0], hit = t >= 0;
    let far = hit ? depth[i] / (dir[0] * fwd[0] + dir[1] * fwd[1] + dir[2] * fwd[2]) : 1e9;
    if (ground !== false && dir[1] < 0) { let g = (ground - eye[1]) / dir[1]; if (hAt) { let s = 0; for (let k = 0; k < 60; k++) { const q = eye[1] + dir[1] * s - hAt(eye[0] + dir[0] * s, eye[2] + dir[2] * s); if (q < 0.004) break; s += Math.max(0.01, q * 0.6); if (s > 120) break; } g = s; } if (g < far && g > 0 && g < 400) { far = g; hit = true; p = [eye[0] + dir[0] * g, eye[1] + dir[1] * g, eye[2] + dir[2] * g]; n = [0, 1, 0]; const v = 0.75 + 0.35 * vnoise(p[0] * 0.7, p[2] * 0.7) + 0.2 * (vnoise(p[0] * 9, p[2] * 9) - 0.5); alb = [0.20 * v, 0.19 * v, 0.12 * v]; ao = mesh.groundShade ? mesh.groundShade(p[0], p[2]) : 1; if (water != null && p[1] < water) alb = [0.05, 0.06, 0.05]; } }
    if (hit && !p) {
      const a = I[t], b = I[t + 1], c = I[t + 2], u = b0[i], v = b1[i], k = 1 - u - v, m3 = (B, s, j) => u * B[a * s + j] + v * B[b * s + j] + k * B[c * s + j]; p = [m3(P, 3, 0), m3(P, 3, 1), m3(P, 3, 2)]; n = norm([m3(N, 3, 0), m3(N, 3, 1), m3(N, 3, 2)]); if (o.both && n[0] * dir[0] + n[1] * dir[1] + n[2] * dir[2] > 0.15) n = n.map((q) => -q);
      const kind = BY_NUMBER[Math.round(A[a * 3])] || 'plain', px = far / f * ss * 0.9 / Math.max(0.25, Math.abs(n[0] * dir[0] + n[1] * dir[1] + n[2] * dir[2])), ex = m3(A, 3, 2), la = m3(L, 2, 0), lc = m3(L, 2, 1); let g = grain(kind, la, lc, A[a * 3 + 1], ex, px, p[0], p[1], p[2], n[1]);
      alb = [0, 1, 2].map((j) => lin(m3(C, 3, j))); if (kind === 'brick' && ex > 0.5) { const [q, mo] = bond(la, lc, px); alb = alb.map((c2, j) => mix(c2 * q, [0.42, 0.40, 0.36][j], mo)); } alb = alb.map((c2) => c2 * Math.pow(g, 1.6)); ao = shadeOf ? m3(shadeOf, 1, 0) : 1; rough = STUFF[kind].rough; metal = STUFF[kind].metal || 0;
      if (kind === 'paper') em = ex < 0 ? alb.map((e) => e * -ex * (1 - glowK) * 1.1) : [2.2, 1.2, 0.42].map((e) => e * ex * glowK * g); else if (kind === 'glass') em = [1.5, 0.85, 0.34].map((e) => e * ex * glowK); else if (kind === 'lamp') em = alb.map((e) => e * 5);
      if (o.clay) { alb = [0.45, 0.445, 0.435]; em = [0, 0, 0]; }
    }
    if (!hit && o.backdrop) { out[i * 3] = -1; continue; }      // (a plain sheet behind it, as the shelf's pictures have: painted at the end)
    if (!hit) col = sky(dir); else {
      const nl = Math.max(0, n[0] * Ld[0] + n[1] * Ld[1] + n[2] * Ld[2]), sh = nl > 0 ? lit(p[0] + n[0] * bias, p[1] + n[1] * bias, p[2] + n[2] * bias, bias * 0.6) : 0, hemi = 0.5 + 0.5 * n[1], hv = norm([Ld[0] - dir[0], Ld[1] - dir[1], Ld[2] - dir[2]]), nh = Math.max(0, n[0] * hv[0] + n[1] * hv[1] + n[2] * hv[2]), nv2 = Math.max(0.02, -(n[0] * dir[0] + n[1] * dir[1] + n[2] * dir[2])), al = rough * rough, dd = nh * nh * (al * al - 1) + 1, D = al * al / (Math.PI * dd * dd), fr = 0.04 + 0.96 * Math.pow(1 - nv2, 5), spec = Math.min(6, D * 0.25 / Math.max(0.1, nv2)) * nl * sh, rv = [0, 1, 2].map((k) => dir[k] - 2 * (dir[0] * n[0] + dir[1] * n[1] + dir[2] * n[2]) * n[k]), refl = sky(rv), rk = (1 - rough) ** 2;
      const lampL = [0, 0, 0]; if (glowK) for (const l of lamps) { const d = [l.at[0] - p[0], l.at[1] - p[1], l.at[2] - p[2]], r2 = d[0] ** 2 + d[1] ** 2 + d[2] ** 2, r = Math.sqrt(r2), q = Math.max(0, (n[0] * d[0] + n[1] * d[1] + n[2] * d[2]) / r), fall = Math.max(0, 1 - (r / l.r) ** 4) ** 2 / Math.max(0.05, r2); for (let k = 0; k < 3; k++) lampL[k] += l.c[k] * l.k * q * fall * glowK * 0.32; }
      col = [0, 1, 2].map((k) => { const amb = mix(gndC[k], skyC[k], hemi) * ao, dif = alb[k] * (1 - metal) * (amb + sunC[k] * nl * sh * 0.9 / 1 * (1 / 1.6) + lampL[k]), sp = mix(1, alb[k] * 3, metal) * (fr * rk * refl[k] * ao * (metal ? 1.4 : 1) + spec * sunC[k] * 0.35 * (metal ? 1.5 : 0.4)); return dif + sp + em[k]; });
      const fog = 1 - Math.exp(-far * (o.fog ?? 0.0035)); const hz = sky([dir[0], 0.02, dir[2]]); col = col.map((c, k) => mix(c, hz[k], fog));
    }
    out[i * 3] = col[0]; out[i * 3 + 1] = col[1]; out[i * 3 + 2] = col[2];
  }
  const rgba = new Uint8Array(w * h * 4), ex = (o.exposure ?? 1) * (night ? 2.2 : dusk ? 1.5 : 0.85), tone = (v) => { v *= ex; const q = (v * (2.51 * v + 0.03)) / (v * (2.43 * v + 0.59) + 0.14); return Math.pow(clamp(q, 0, 1), 1 / 2.2); };
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let r = 0, g = 0, b = 0; for (let j = 0; j < ss; j++) for (let i = 0; i < ss; i++) { const q = ((y * ss + j) * W + x * ss + i) * 3; if (out[q] < 0) { r += o.backdrop[0] / 255; g += o.backdrop[1] / 255; b += o.backdrop[2] / 255; continue; } r += tone(out[q]); g += tone(out[q + 1]); b += tone(out[q + 2]); } const k = 255 / (ss * ss), q = (y * w + x) * 4; rgba[q] = r * k; rgba[q + 1] = g * k; rgba[q + 2] = b * k; rgba[q + 3] = 255; }
  const img = { w, h, rgba }; if (o.label) text(img, 10, h - 22, o.label, [20, 24, 30]); return img;
}

// Filling triangles into a picture with plain arithmetic, cut-outs tested as they are filled. Two things are drawn this way: a tree's
// picture of itself for when it is far off (picture.js), and the pictures its makers judge it by (tools/tree_look.mjs).
//
//   const G = page(w, h);   fill(G, part, id, view)
//     part: { position, index, uv, tex: { levels: [{ w, h, data }], cut } | null }      view(x, y, z, out) -> puts pixel x, y and distance into out
//     G.depth, G.id (part and triangle that won: part * 2^24 + triangle, -1 none), G.u, G.v (how the three corners share the pixel)
import { hash } from './sums.js';
export const page = (w, h) => ({ w, h, depth: new Float32Array(w * h).fill(1e9), id: new Float64Array(w * h).fill(-1), u: new Float32Array(w * h), v: new Float32Array(w * h) });

export function fill(G, part, id, view, o = {}) {
  const { w, h, depth } = G, P = part.position, I = part.index, UV = part.uv, T = part.tex, n = P.length / 3, S = new Float32Array(n * 3), out = [0, 0, 0], flat = !!o.flat;
  for (let i = 0; i < n; i++) { view(P[i * 3], P[i * 3 + 1], P[i * 3 + 2], out); S[i * 3] = out[0]; S[i * 3 + 1] = out[1]; S[i * 3 + 2] = out[2]; }
  const near = o.near ?? 0.02, cut0 = T ? T.cut ?? 128 : 0, veil = !!T?.veil, f2 = o.focal ? o.focal * o.focal : 0, chance = o.per ? draw(o.per) : (x, y, p, t) => hash(p, t, 5) >>> 24; let cut = cut0;
  for (let t = 0; t < I.length; t += 3) {
    const a = I[t], b = I[t + 1], c = I[t + 2], az = S[a * 3 + 2], bz = S[b * 3 + 2], cz = S[c * 3 + 2]; if (!flat && (az < near || bz < near || cz < near)) continue;
    const ax = S[a * 3], ay = S[a * 3 + 1], bx = S[b * 3], by = S[b * 3 + 1], cx = S[c * 3], cy = S[c * 3 + 1], area = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax); if (!(Math.abs(area) > 1e-9)) continue;
    let x0 = Math.min(ax, bx, cx), x1 = Math.max(ax, bx, cx), y0 = Math.min(ay, by, cy), y1 = Math.max(ay, by, cy); if (x1 < 0 || y1 < 0 || x0 > w || y0 > h) continue; x0 = Math.max(0, Math.floor(x0)); y0 = Math.max(0, Math.floor(y0)); x1 = Math.min(w - 1, Math.ceil(x1)); y1 = Math.min(h - 1, Math.ceil(y1));
    // a card turned nearly edge on is let go: what is left of its picture would only be a smear
    if (f2 && T) { const ux = P[b * 3] - P[a * 3], uy = P[b * 3 + 1] - P[a * 3 + 1], uz = P[b * 3 + 2] - P[a * 3 + 2], vx = P[c * 3] - P[a * 3], vy = P[c * 3 + 1] - P[a * 3 + 1], vz = P[c * 3 + 2] - P[a * 3 + 2], full = Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx), z = (az + bz + cz) / 3, face = Math.abs(area) * z * z / (f2 * full + 1e-12), k = Math.max(0, Math.min(1, (face - 0.10) / 0.24)); if (k <= 0.02) continue; cut = cut0 / (k * k * (3 - 2 * k)); if (cut > 255) continue; }
    const sunk = o.floor != null && Math.min(P[a * 3 + 1], P[b * 3 + 1], P[c * 3 + 1]) < o.floor, ia = 1 / area, wa = flat ? 1 : 1 / az, wb = flat ? 1 : 1 / bz, wc = flat ? 1 : 1 / cz; let L = null, ua, va, ub, vb, uc, vc;
    if (T) { ua = UV[a * 2]; va = UV[a * 2 + 1]; ub = UV[b * 2]; vb = UV[b * 2 + 1]; uc = UV[c * 2]; vc = UV[c * 2 + 1]; const ta = Math.abs((ub - ua) * (vc - va) - (vb - va) * (uc - ua)) * T.levels[0].w * T.levels[0].h, lod = Math.max(0, 0.5 * Math.log2(ta / Math.abs(area)) + (o.bias ?? 0)); L = T.levels[Math.min(T.levels.length - 1, Math.round(lod))]; }
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const px = x + 0.5, py = y + 0.5, e0 = ((bx - px) * (cy - py) - (by - py) * (cx - px)) * ia, e1 = ((cx - px) * (ay - py) - (cy - py) * (ax - px)) * ia, e2 = 1 - e0 - e1; if (e0 < -1e-7 || e1 < -1e-7 || e2 < -1e-7) continue;
      const q0 = e0 * wa, q1 = e1 * wb, q2 = e2 * wc, qs = 1 / (q0 + q1 + q2), u = q0 * qs, v = q1 * qs, z = flat ? e0 * az + e1 * bz + e2 * cz : qs, p = y * w + x; if (z >= depth[p]) continue;
      if (sunk && u * P[a * 3 + 1] + v * P[b * 3 + 1] + (1 - u - v) * P[c * 3 + 1] < o.floor) continue;
      if (L) { const k = 1 - u - v, tu = u * ua + v * ub + k * uc, tv = u * va + v * vb + k * vc, tx = Math.min(L.w - 1, Math.max(0, (tu * L.w) | 0)), ty = Math.min(L.h - 1, Math.max(0, (tv * L.h) | 0)); const al = L.data[(ty * L.w + tx) * 4 + 3]; if (veil ? al < 4 || al < 4 + chance(x, y, p, t) : al < cut) continue; }      // (what is blended on the card is left to chance here: enough samples come to the same)
      depth[p] = z; G.id[p] = id * 16777216 + t / 3; G.u[p] = u; G.v[p] = v;
    }
  }
}
// where a square of `ss` by `ss` samples makes one pixel, each of them has its own turn (a different one for each card), so that a card that covers half covers half of them, not half on average
const draw = (ss) => (x, y, p, t) => { const n = ss * ss, k = hash((x / ss) | 0, (y / ss) | 0, t), r = (((x % ss) + (y % ss) * ss) * ((k & 6) * 2 + 1) + (k >>> 8)) % n; return (r + ((k >>> 16) & 255) / 256) / n * 251; };
// a colour out of a picture at u, v: [r, g, b, a] as numbers 0 to 255, from the level whose texels are nearest a pixel's size
export function pick(T, u, v, lod, out) {
  const L = T.levels[Math.max(0, Math.min(T.levels.length - 1, Math.round(lod)))], wrap = T.wrap, fx = u * L.w - 0.5, fy = v * L.h - 0.5, x0 = Math.floor(fx), y0 = Math.floor(fy), fu = fx - x0, fv = fy - y0, X = (x) => (wrap ? ((x % L.w) + L.w) % L.w : Math.max(0, Math.min(L.w - 1, x))), Y = (y) => (wrap ? ((y % L.h) + L.h) % L.h : Math.max(0, Math.min(L.h - 1, y)));
  const a = (Y(y0) * L.w + X(x0)) * 4, b = (Y(y0) * L.w + X(x0 + 1)) * 4, c = (Y(y0 + 1) * L.w + X(x0)) * 4, d = (Y(y0 + 1) * L.w + X(x0 + 1)) * 4, D = L.data; for (let k = 0; k < 4; k++) out[k] = (D[a + k] * (1 - fu) + D[b + k] * fu) * (1 - fv) + (D[c + k] * (1 - fu) + D[d + k] * fu) * fv; return out;
}

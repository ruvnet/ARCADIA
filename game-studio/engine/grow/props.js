// What stands with a plant and is not grown: the timber frame a vine lies on, the stone a pine has its roots over. Closed forms, in
// the same shape of data as the wood (skin.js), to be joined to it.
import { norm, lumps, stream, hash } from './sums.js';

export const none = () => ({ position: [], normal: [], uv: [], flex: [], look: [], index: [], same: [] });
const corner = (M, p, n, u, v, kind, sky, moss) => { M.position.push(p[0], p[1], p[2]); M.normal.push(n[0], n[1], n[2]); M.uv.push(u, v); M.flex.push(0, 0, 0, 0); M.look.push(0, sky, moss, kind); M.same.push(M.same.length); return M.same.length - 1; };

// a sawn timber (or a footing of stone): six faces, the grain along its length, its edges a little worn out of true
export function timber(M, b) {
  const [cx, cy, cz] = b.at, h = b.size.map((v) => v / 2), long = h[0] >= h[1] && h[0] >= h[2] ? 0 : h[1] >= h[2] ? 1 : 2, R = stream(b.seed ?? 1, 71), kind = b.stone ? 2 : 1, off = R(), wob = Math.min(h[0], h[1], h[2]) * (b.stone ? 0.16 : 0.05), jog = Array.from({ length: 24 }, () => (R() - 0.5) * wob * 2), P = (i, j, k) => { const q = ((i > 0) * 4 + (j > 0) * 2 + (k > 0)) * 3; return [cx + i * h[0] + jog[q], cy + j * h[1] + jog[q + 1], cz + k * h[2] + jog[q + 2]]; };
  const F = [[[1, 0, 0], [1, -1, 1], [1, -1, -1], [1, 1, -1], [1, 1, 1]], [[-1, 0, 0], [-1, -1, -1], [-1, -1, 1], [-1, 1, 1], [-1, 1, -1]], [[0, 1, 0], [-1, 1, 1], [1, 1, 1], [1, 1, -1], [-1, 1, -1]], [[0, -1, 0], [-1, -1, -1], [1, -1, -1], [1, -1, 1], [-1, -1, 1]], [[0, 0, 1], [-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]], [[0, 0, -1], [1, -1, -1], [-1, -1, -1], [-1, 1, -1], [1, 1, -1]]];
  const first = M.same.length, at = new Map(); for (const [n, ...c] of F) { const ids = c.map((q) => { const p = P(...q), across = [0, 1, 2].filter((a) => a !== long).map((a) => p[a] - b.at[a]), u = off + (n[long] ? across[0] : across[n.findIndex((v, a) => v && a !== long) === [0, 1, 2].filter((a) => a !== long)[0] ? 1 : 0]) * 2.2, v = n[long] ? across[1] * 2.2 : (p[long]) * 1.1, id = corner(M, p, n, u, v, kind, n[1] < 0 ? 0.4 : 0.9, b.stone ? 0.35 : 0.1), key = q.join(); if (at.has(key)) M.same[id] = at.get(key); else at.set(key, id); return id; }); M.index.push(ids[0], ids[1], ids[2], ids[0], ids[2], ids[3]); } void first;
}

// The stone of habits.js (stoneOf), as a skin: rings from under the ground up to its middle, closer together where it is steep.
export function boulder(M, st, fine = 1, size = 1) {
  const n = Math.max(9, Math.round(34 * fine)), m = Math.max(5, Math.round(15 * fine)), first = M.same.length, id = (r, k) => first + r * (n + 1) + k, edge = []; for (let k = 0; k < n; k++) { const a = k / n * Math.PI * 2; let lo = 0.05, hi = (st.a + st.b) * 2; for (let i = 0; i < 16; i++) { const q = (lo + hi) / 2; if (st.raw(Math.cos(a) * q, Math.sin(a) * q) > -0.22) lo = q; else hi = q; } edge.push(lo); }
  for (let r = 0; r <= m; r++) for (let k = 0; k <= n; k++) { const t = r / m, a = (k % n) / n * Math.PI * 2, d = edge[k % n] * (1 - Math.pow(t, 1.35)), x = Math.cos(a) * d, z = Math.sin(a) * d, y = Math.max(-0.22, st.raw(x, z)); corner(M, [x * size, y * size, z * size], [0, 1, 0], x * 1.6 + z * 0.9, y * 1.6 + z * 0.7, 2, 0.45 + 0.55 * Math.min(1, Math.max(0, y / st.h)), 0.8 * Math.max(0, t - 0.25)); if (k === n) M.same[M.same.length - 1] = id(r, 0); if (r === m && k) M.same[M.same.length - 1] = id(m, 0); }
  for (let r = 0; r < m; r++) for (let k = 0; k < n; k++) { const A = id(r, k), B = id(r, k + 1), C = id(r + 1, k + 1), D = id(r + 1, k); M.index.push(A, D, B); if (r < m - 1) M.index.push(B, D, C); } const low = corner(M, [0, -0.3, 0], [0, -1, 0], 0, 0, 2, 0.1, 0); for (let k = 0; k < n; k++) M.index.push(low, id(0, k), id(0, k + 1));
  smoothly(M, first);
}
// normals from the faces, from this corner on, shared by corners in one place
function smoothly(M, first) {
  const P = M.position, N = M.normal; for (let i = first * 3; i < N.length; i++) N[i] = 0;
  for (let t = 0; t < M.index.length; t += 3) { const [a, b, c] = [M.index[t], M.index[t + 1], M.index[t + 2]]; if (a < first) continue; const ux = P[b * 3] - P[a * 3], uy = P[b * 3 + 1] - P[a * 3 + 1], uz = P[b * 3 + 2] - P[a * 3 + 2], vx = P[c * 3] - P[a * 3], vy = P[c * 3 + 1] - P[a * 3 + 1], vz = P[c * 3 + 2] - P[a * 3 + 2], n = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx]; for (const q of [a, b, c]) { const k = M.same[q] * 3; N[k] += n[0]; N[k + 1] += n[1]; N[k + 2] += n[2]; } }
  for (let i = first; i < M.same.length; i++) { const k = M.same[i] * 3; if (k === i * 3) { const n = norm([N[k], N[k + 1], N[k + 2]]); N[k] = n[0]; N[k + 1] = n[1]; N[k + 2] = n[2]; } } for (let i = first; i < M.same.length; i++) { const k = M.same[i] * 3; if (k !== i * 3) { N[i * 3] = N[k]; N[i * 3 + 1] = N[k + 1]; N[i * 3 + 2] = N[k + 2]; } }
}
// the wood and what stands with it, as one mesh
export function join(wood, M) {
  if (!M.same.length) return wood; const n = wood.count, cat = (a, b, T) => { const o = new T(a.length + b.length); o.set(a); o.set(b, a.length); return o; };
  return { ...wood, position: cat(wood.position, M.position, Float32Array), normal: cat(wood.normal, M.normal, Float32Array), uv: cat(wood.uv, M.uv, Float32Array), flex: cat(wood.flex, M.flex, Float32Array), look: cat(wood.look, M.look, Float32Array), index: cat(wood.index, M.index.map((i) => i + n), Uint32Array), same: cat(wood.same, M.same.map((i) => i + n), Uint32Array), count: n + M.same.length, triangles: wood.triangles + M.index.length / 3 };
}
export { hash };

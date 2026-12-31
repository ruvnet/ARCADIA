// Level ground with ponds sunk into it, as solid shapes that either physics engine can take. Each pond lies in a square that is left out of the
// slab; the square is filled with the ground round its rim and with the basin itself, as triangles that all face up.
//   sunken([x, y, z], half, ponds) -> { slabs: [{ center, half }], basins: [{ vertices, indices }] }      about the point given (the middle of the slab, half a metre under the ground)
//   ponds: [{ x, z, yaw, y, rim(angle), depth, reach }] (creatures/home.js). None: one slab, whole.
import { bedAt } from './creatures/home.js';

export function sunken(t, half, ponds = []) {
  let slabs = [[-half, -half, half, half]]; const basins = [];
  for (const p of ponds) {
    const r = Math.ceil((p.reach + 0.35) * 10) / 10, [x0, z0, x1, z1] = [p.x - r, p.z - r, p.x + r, p.z + r], next = [];
    for (const [a, c, d, e] of slabs) {
      if (x1 <= a || x0 >= d || z1 <= c || z0 >= e) { next.push([a, c, d, e]); continue; }
      const l = Math.max(a, x0), u = Math.max(c, z0), m = Math.min(d, x1), n = Math.min(e, z1); if (l > a) next.push([a, c, l, e]); if (m < d) next.push([m, c, d, e]); if (u > c) next.push([l, c, m, u]); if (n < e) next.push([l, n, m, e]);
    } slabs = next;
    const N = 48, V = [], I = [], cy = Math.cos(p.yaw || 0), sy = Math.sin(p.yaw || 0), K = [1.001, 0.97, 0.9, 0.82, 0.74, 0.5], y0 = p.y || 0, at = (x, y, z) => V.push(x - t[0], y - t[1], z - t[2]);
    // (from above it is seen the right way round, whichever way its corners were given)
    const tri = (a, b, c) => { const x = (i) => V[i * 3], z = (i) => V[i * 3 + 2], up = (z(b) - z(a)) * (x(c) - x(a)) - (x(b) - x(a)) * (z(c) - z(a)); if (up >= 0) I.push(a, b, c); else I.push(a, c, b); };
    for (let i = 0; i < N; i++) {
      const a = i / N * Math.PI * 2, q = p.rim(a), lx = Math.sin(a), lz = Math.cos(a), dx = cy * lx + sy * lz, dz = -sy * lx + cy * lz, e = r / Math.max(Math.abs(dx), Math.abs(dz)); at(p.x + dx * e, 0, p.z + dz * e); at(p.x + dx * q * 1.002, y0, p.z + dz * q * 1.002);
      for (const k of K) at(p.x + dx * q * k, y0 - 0.06 + bedAt(Math.min(1, k), p.depth), p.z + dz * q * k);
    } at(p.x, y0 - 0.06 + bedAt(0, p.depth), p.z);
    const M = K.length + 2, mid = N * M; for (let i = 0; i < N; i++) { const j = (i + 1) % N; for (let k = 0; k < M - 1; k++) { tri(i * M + k, i * M + k + 1, j * M + k); tri(j * M + k, i * M + k + 1, j * M + k + 1); } tri(i * M + M - 1, mid, j * M + M - 1); }
    // (the four corners of the square, which no ray of the forty-eight need meet)
    for (let i = 0; i < N; i++) {
      const j = (i + 1) % N, ax = V[i * M * 3] + t[0] - p.x, az = V[i * M * 3 + 2] + t[2] - p.z, bx = V[j * M * 3] + t[0] - p.x, bz = V[j * M * 3 + 2] + t[2] - p.z, on = (v) => Math.abs(Math.abs(v) - r) < 1e-4;
      if (on(ax) && on(bz) && !on(bx)) { const c = V.length / 3; at(p.x + Math.sign(ax) * r, 0, p.z + Math.sign(bz) * r); tri(i * M, j * M, c); } else if (on(az) && on(bx) && Math.abs(Math.abs(az) - Math.abs(bz)) > 1e-4) { const c = V.length / 3; at(p.x + Math.sign(bx) * r, 0, p.z + Math.sign(az) * r); tri(i * M, j * M, c); }
    }
    basins.push({ vertices: new Float32Array(V), indices: new Uint32Array(I) });
  }
  return { basins, slabs: slabs.filter(([a, c, d, e]) => d - a > 1e-3 && e - c > 1e-3).map(([a, c, d, e]) => ({ center: [(a + d) / 2 - t[0], -0.5 - t[1], (c + e) / 2 - t[2]], half: [(d - a) / 2, 0.5, (e - c) / 2] })) };
}

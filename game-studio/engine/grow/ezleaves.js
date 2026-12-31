// Leaves where EZ-Tree has put them (ez.js): at so far along this shoot, facing so, so large. Its leaf is a picture of a whole spray, and so is ours, so one stands for one; the shape, the light and the wind are what every leaf here has (foliage.js: places).
import { clamp, lerp, norm } from './sums.js';
import { spun } from './ez.js';
export function ezLeaves(T, S, L) {
  const out = [], full = T.full ?? 1, all = T.plan.leaves, size = T.size ?? 1, big = L.ez ?? 1; for (const l of all) {
    const A = T.axes[l.A]; if (!A || A.f < 0.05) continue; const n = A.s.length, u0 = l.u; let k = 0; while (k < n - 2 && A.us[k + 1] < u0) k++; const u = clamp((u0 - A.us[k]) / (A.us[k + 1] - A.us[k] || 1e-9), 0, 1), y = (i) => lerp(A.q[k * 3 + i], A.q[k * 3 + 3 + i], u), p = [y(0), y(1), y(2)]; if (p[1] < 0.05) continue;
    const [rank, spin, tone, cell] = l.dice, w = l.size * size * big * Math.pow(A.f, 0.35); if (w < 0.01) continue; const t = norm([A.q[k * 3 + 3] - A.q[k * 3], A.q[k * 3 + 4] - A.q[k * 3 + 1], A.q[k * 3 + 5] - A.q[k * 3 + 2]]), d0 = spun([0, 1, 0], l.q), d = norm([d0[0], d0[1] - (L.hang ?? 0) * 0.5, d0[2]]);
    const count = full >= 1 ? 1 + (spin < full - 1 ? 1 : 0) : rank < full ? 1 : 0; for (let c = 0; c < count; c++) out.push({ a: A.id, p, d: c ? norm([d[2] + d[0] * 0.4, d[1], -d[0] + d[2] * 0.4]) : d, w, h: w * (L.tall ?? 1), rank: c ? spin : full < 1 ? rank / full : rank, cell: cell < 0.5 ? 0 : 1, spin, tone, fx: [A.fx.p0, lerp(A.fx.w0[k], A.fx.w0[k + 1], u), A.fx.p1, lerp(A.fx.w1[k], A.fx.w1[k + 1], u)], along: t, face: null });
  }
  return out;
}

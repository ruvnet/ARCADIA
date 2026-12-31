// A crown as a cloud of points: where there is light to be had, for branches to reach for (reach.js). A shape is an outline turned
// about the trunk: how wide the crown is at each height, from its underside (0) to its top (1). Or it is painted: a few round
// clouds put where somebody wants the tree to grow.
//
//   cloud('spreading', 2400, { wide: 5, tall: 4, foot: 2.2, hollow: 0.6, seed }) -> xyz after xyz, in metres
import { clamp, smooth, stream } from './sums.js';

const cap = (y, m) => Math.sqrt(Math.max(0, 1 - ((y - m) / (1 - m)) ** 2));      // closing over the top, from its widest at m
export const CROWNS = {
  spreading: { label: 'Spreading', wide: (y) => (y < 0.24 ? 0.86 + 0.14 * smooth(0, 0.24, y) : cap(y, 0.24)) },
  round: { label: 'Round', wide: (y) => Math.sqrt(Math.max(0, 1 - (2 * y - 1) ** 2)) },
  oval: { label: 'Oval', wide: (y) => Math.pow(Math.max(0, 1 - (2 * y - 0.86) ** 2 / (y < 0.43 ? 0.74 : 1.3)), 0.6) },
  cone: { label: 'Cone', wide: (y) => Math.pow(1 - y, 0.85) },
  column: { label: 'Column', wide: (y) => 0.9 * Math.pow(Math.max(0, 1 - (2 * y - 1) ** 6), 0.5) },
  vase: { label: 'Vase', wide: (y) => (y < 0.66 ? 0.26 + 0.74 * Math.pow(y / 0.66, 0.8) : cap(y, 0.66)) },
  umbrella: { label: 'Umbrella', wide: (y) => (y < 0.55 ? 0 : cap(y, 0.5) * 0.35 + 0.65 * cap(y, 0.55)) },
  tiers: { label: 'In layers', wide: (y) => (y < 0.2 ? 0.8 + 0.2 * smooth(0, 0.2, y) : cap(y, 0.2)), layers: 5 },
  windswept: { label: 'Windswept', wide: (y) => (y < 0.3 ? 0.7 + 0.3 * smooth(0, 0.3, y) : cap(y, 0.3)), blown: 0.62 },
  painted: { label: 'Painted', wide: () => 0 },
};

export function cloud(shape, n, o = {}) {
  const S = CROWNS[shape] || CROWNS.round, R = stream(o.seed ?? 1, 31), out = [], wide = o.wide ?? 4, tall = o.tall ?? 3, foot = o.foot ?? 2, hollow = o.hollow ?? 0.5;
  if (shape === 'painted') {
    const B = (o.blobs || []).filter((b) => b && b[3] > 0), vol = B.map((b) => b[3] ** 3), all = vol.reduce((a, v) => a + v, 0); if (!B.length) return out;
    for (let i = 0; i < n; i++) { let q = R() * all, k = 0; while (k < B.length - 1 && (q -= vol[k]) > 0) k++; const b = B[k]; let x, y, z, d; do { x = R() * 2 - 1; y = R() * 2 - 1; z = R() * 2 - 1; d = x * x + y * y + z * z; } while (d > 1); const s = Math.pow(d, -0.5 * hollow * 0.5); out.push(b[0] + x * s * b[3], Math.max(0.15, b[1] + y * s * b[3]), b[2] + z * s * b[3]); }
    return out;
  }
  // light is not even either: points gather in clouds with gaps between them, and the boughs that reach for them carry clouds of leaves
  const clumps = o.clumps ? Array.from({ length: o.clumps }, () => [0, 0, 0]) : null; if (clumps) { const c = cloud(shape, o.clumps, { ...o, clumps: 0, seed: (o.seed ?? 1) + 17 }); for (let i = 0; i < o.clumps; i++) clumps[i] = [c[i * 3], c[i * 3 + 1], c[i * 3 + 2], 0.7 + 0.6 * R()]; }
  if (clumps) { const g = () => (R() + R() + R() - 1.5) / 1.5, size = o.clump ?? 0.7; for (let i = 0; i < n; i++) { const c = clumps[(R() * clumps.length) | 0]; if (c[0] === undefined || Number.isNaN(c[0])) continue; const s = size * c[3]; out.push(c[0] + g() * s, Math.max(0.3, c[1] + g() * s * 0.62), c[2] + g() * s); } return out; }
  const tiers = S.layers ? Array.from({ length: S.layers }, (_, i) => ({ y: clamp((i + 0.35 + 0.4 * R()) / S.layers, 0, 0.97), dx: (R() - 0.5) * 0.5, dz: (R() - 0.5) * 0.5 })) : null;
  // A dome is narrow at its top, so of points dealt by its width next to none fall over the trunk, and from above the tree would be a ring. Some of the light is dealt by the ground it
  // stands over instead: evenly over the middle of the crown, just under its roof
  const roof = (q) => { let y = 1; while (y > 0.05 && S.wide(y) < q) y -= 0.01; return y; }, over = tiers || S.blown || shape === 'vase' || shape === 'cone' || shape === 'column' || shape === 'umbrella' ? 0 : o.roof ?? 1.1;
  for (let tries = 0; out.length < n * 3 && tries < n * 60; tries++) {
    if (over && R() < over * 0.16) { const a = R() * 6.283185, q = Math.sqrt(R()) * 0.66, y = roof(q) - R() * 0.14, x = Math.cos(a) * q * wide, z = Math.sin(a) * q * wide; out.push(x, foot + y * tall - (o.sag ?? 0) * q * q, z); continue; }
    let y = R(), T = null; if (tiers) { T = tiers[(R() * tiers.length) | 0]; y = clamp(T.y + (R() - 0.5) * 0.05, 0, 1); }
    const w = S.wide(y); if (R() > w * w) continue; const a = R() * 6.283185, r = Math.pow(R(), 0.5 / (1 + hollow * 1.6));
    // towards the inside fewer: leaves hang where the light is, and what is inside is only the way there
    if (!T) { const inTop = clamp((y - 0.4) / 0.6, 0, 1), depth = Math.min(1 - r, (S.wide(Math.min(1, y + 0.16)) > w * r ? 0.16 : 0) + (1 - inTop) * 0.3); if (depth > 0.12 && R() < hollow * 0.85) continue; }
    let x = Math.cos(a) * r * w * wide, z = Math.sin(a) * r * w * wide; if (T) { const k = 1 - 0.35 * y; x = x * k + T.dx * wide * w; z = z * k + T.dz * wide * w; if (Math.hypot(x, z) > wide * w) continue; }
    if (S.blown) { x = x * (1 - 0.28 * S.blown) + wide * S.blown * (0.25 + 0.75 * y); }
    const sag = (o.sag ?? 0) * (Math.hypot(x, z) / wide) ** 2; out.push(x, foot + y * tall - sag, z);
  }
  return out;
}

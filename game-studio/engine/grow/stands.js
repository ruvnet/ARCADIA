// The other ways to be a plant (habits.js holds the trees): strands let down from a crown, canes standing together, a vine over a
// frame, a tuft of fronds or blades from one root, a bush. What hangs or arches as one long leaf is a shoot whose tag is LEAF: it has a
// line like any shoot, is born and grows like one, and is drawn as a strip of picture along that line (foliage.js).
import { clamp, lerp, norm, stream, hash, lumps } from './sums.js';
import { nodes, put, reach, axesOf } from './reach.js';
import { line } from './rule.js';
import { HABITS, twigs, rootsOf, crook, lineIn, inTime, no } from './habits.js';
import { LEAF } from './foliage.js';

const RAD = Math.PI / 180, TAU = Math.PI * 2;

// Strands: from the thin ends of a crown long shoots go out a little and then straight down, each till it is near the ground or as long
// as it cares to be. S.strands: { every, long: [least, most], wide, off (how far above the ground the lowest hang) }
export function strands(axes, S, o) {
  const Q = S.strands; if (!Q) return; const n = axes.length;
  for (let i = 0; i < n; i++) {
    const A = axes[i]; if (A.tag === 2 || A.tag === LEAF) continue; const m = A.p.length / 3 - 1; let long = 0; const s = [0]; for (let k = 1; k <= m; k++) s.push(long += Math.hypot(A.p[k * 3] - A.p[k * 3 - 3], A.p[k * 3 + 1] - A.p[k * 3 - 2], A.p[k * 3 + 2] - A.p[k * 3 - 1])); if (long < (Q.least ?? 0)) continue; const R = stream(o.seed, 610, i), first = Math.max(long * 0.12, long - Q.reach);
    for (let d = long, j = 0; d >= first; d -= Q.every * (0.7 + 0.6 * R()) / Math.max(0.25, o.full), j++) {
      let k = 1; while (k < m && s[k] < d) k++; const p = [A.p[k * 3], A.p[k * 3 + 1], A.p[k * 3 + 2]], q = [A.p[k * 3 - 3], A.p[k * 3 - 2], A.p[k * 3 - 1]], t = norm([p[0] - q[0], p[1] - q[1], p[2] - q[2]]), a = R() * TAU, out = norm([p[0] + 0.001, 0, p[2]]), room = p[1] - (Q.off ?? 0.5) - R() * 1.2; if (room < 0.5) continue;
      const L = Math.min(room, lerp(Q.long[0], Q.long[1], R() * R() * 0.6 + R() * 0.4)), steps = Math.max(4, Math.round(L / 0.42)), dir = norm([t[0] * 0.5 + Math.cos(a) * 0.5 + out[0] * 0.3, 0.10 + Math.max(0, t[1]) * 0.3, t[2] * 0.5 + Math.sin(a) * 0.5 + out[2] * 0.3]);
      axes.push({ up: i, at: k, order: A.order + 1, tag: LEAF, wide: Q.wide * (0.85 + 0.3 * R()), leaf: { cell: null, repeat: Q.wide * 4, down: true, cross: true, spin: true, soft: 0.45 }, p: line({ from: p, dir, length: L * 1.04, steps, limp: Q.limp ?? 0.55, wander: 0.05, seed: hash(o.seed, 611, i, j) }) });
    }
  }
}
const broad = HABITS.broad; HABITS.weeping = (S, o) => { const P = broad(S, o); strands(P.axes, S, o); return P; };

// Canes: a stand of hollow stems from one creeping root, jointed, straight till near the top and there bowed over; thin branches in
// pairs at the upper joints, a spray of leaves at the end of each.
HABITS.canes = (S, o) => {
  const axes = [], R = stream(o.seed, 1), wide = S.wide * o.spread, m = Math.max(1, Math.round(S.canes * (0.35 + 0.65 * o.full) * o.spread)), spots = [];
  for (let i = 0; i < m; i++) { let best = null; for (let t = 0; t < 12; t++) { const a = R() * TAU, r = Math.sqrt(R()) * wide * 0.5, x = Math.cos(a) * r, z = Math.sin(a) * r, gap = Math.min(9, ...spots.map((q) => Math.hypot(q[0] - x, q[1] - z))); if (!best || gap > best[2]) best = [x, z, gap]; if (gap > S.gap) break; } spots.push(best); }
  spots.sort((a, b) => Math.hypot(a[0], a[1]) - Math.hypot(b[0], b[1]));
  for (const [i, q] of spots.entries()) {
    const tall = S.tall * o.height * (0.72 + 0.38 * R()), joint = S.joint * (0.9 + 0.2 * R()), n = Math.max(6, Math.round(tall / joint)), a = Math.atan2(q[1], q[0]) + (R() - 0.5) * 1.6, lean = (0.03 + 0.07 * R()) * o.lean + 0.05 * Math.hypot(q[0], q[1]) / wide, id = axes.length;
    axes.push({ up: -1, at: 0, order: 0, tag: 4, first: i ? 0.02 + 0.5 * i / m : 0, cane: true, p: line({ from: [q[0], 0, q[1]], dir: [Math.cos(a) * lean, 1, Math.sin(a) * lean], length: tall, steps: n, light: 0, weight: 0.055 * (1 + 0.8 * R()) + o.weight * 0.2, wander: 0.018 * o.gnarl, seed: hash(o.seed, 2, i) }) }); const P = axes[id].p, round = R() * TAU;
    for (let k = Math.round(n * (S.bare ?? 0.38)); k < n; k++) {
      const t = k / n; if (R() > 0.93 || no(o, 'rule')) continue; const side = round + k * Math.PI + (R() - 0.5) * 0.7, L = S.branch * (0.45 + 0.75 * Math.sin(Math.PI * clamp((t - 0.30) / 0.72, 0.06, 0.97))) * (0.8 + 0.4 * R()), down = lerp(0.85, 0.55, t);
      // (a pair at each joint: the lesser leaves the greater close to its foot)
      const b = axes.length, dir = (w) => [Math.cos(side + w) * Math.sin(down), Math.cos(down), Math.sin(side + w) * Math.sin(down)]; axes.push({ up: id, at: k, order: 1, tag: 5, p: line({ from: [P[k * 3], P[k * 3 + 1], P[k * 3 + 2]], dir: dir(0), length: L, steps: 6, weight: 1.0 + o.weight, light: 0.1, wander: 0.12, seed: hash(o.seed, 3, i, k) }) });
      const Q = axes[b].p; axes.push({ up: b, at: 1, order: 2, tag: 5, p: line({ from: [Q[3], Q[4], Q[5]], dir: dir(0.7), length: L * 0.6, steps: 4, weight: 1.2 + o.weight, light: 0.1, wander: 0.12, seed: hash(o.seed, 4, i, k) }) });
    }
  }
  return { axes, tall: S.tall * o.height, wide, foot: 0.4 };
};

// A vine over a frame: posts, beams and laths of old timber; one or two stems that wind up the posts; shoots that spread over the
// laths; and what hangs from them through the gaps.
HABITS.vine = (S, o) => {
  const w = S.frame[0] * o.spread, d = S.frame[1] * o.spread, h = S.frame[2] * o.height, R = stream(o.seed, 1), N = nodes(), boxes = [], pw = 0.13, posts = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => [a * (w / 2 - 0.12), b * (d / 2 - 0.12)]);
  if (w > 4.2) posts.push([0, -(d / 2 - 0.12)], [0, d / 2 - 0.12]);
  for (const p of posts) { boxes.push({ at: [p[0], (h - 0.05) / 2 - 0.15, p[1]], size: [pw, h + 0.25, pw], seed: 1 }); boxes.push({ at: [p[0], 0.03, p[1]], size: [0.30, 0.16, 0.30], stone: true, seed: 2 }); }
  for (const z of [-1, 1]) boxes.push({ at: [0, h + 0.06, z * (d / 2 - 0.12)], size: [w + 0.55, 0.16, 0.10], seed: 3 }); const m = Math.round(w / 0.42); for (let i = 0; i <= m; i++) boxes.push({ at: [lerp(-w / 2 + 0.05, w / 2 - 0.05, i / m), h + 0.18, 0], size: [0.055, 0.09, d + 0.55], seed: 4 + i }); const m2 = Math.round(d / 0.36); for (let i = 0; i <= m2; i++) boxes.push({ at: [0, h + 0.245, lerp(-d / 2 + 0.05, d / 2 - 0.05, i / m2)], size: [w + 0.36, 0.04, 0.045], seed: 40 + i });
  const top = h + 0.30, stems = Math.min(posts.length, S.stems ?? 2), start = (R() * 4) | 0;
  for (let i = 0; i < stems; i++) {
    const p = posts[(start + i * 2 + (i > 1 ? 1 : 0)) % posts.length], out = Math.atan2(p[1], p[0]), turns = 1.6 + 0.8 * R(), dir = R() < 0.5 ? 1 : -1, a0 = out + (R() - 0.5), P = [], steps = Math.round(h / 0.10), foot = [p[0] + Math.cos(a0) * 0.42, p[1] + Math.sin(a0) * 0.42]; P.push(foot[0], 0, foot[1]);
    for (let k = 1; k <= steps; k++) { const t = k / steps, a = a0 + dir * turns * TAU * t, r = lerp(0.42, 0.165, clamp(t * 2.4, 0, 1)) + 0.02 * lumps(t * 6, i, 0, o.seed); P.push(p[0] + Math.cos(a) * r, t * (top - 0.02), p[1] + Math.sin(a) * r); }
    const root = put(N, -1, [foot[0], 0, foot[1]], 0, 1), ids = lineIn(N, root, P, 0.004, 0.10, 1); let up = ids[ids.length - 1]; const e = [N.x[up], N.y[up], N.z[up]];
    // over the top: two leading shoots towards the far corners
    for (const g of [0, 1]) { const to = [-Math.sign(p[0] || 1) * w * (0.30 + 0.14 * R()), g ? -Math.sign(p[1]) * d * 0.38 : Math.sign(p[1]) * d * 0.25], L = Math.hypot(to[0] - e[0], to[1] - e[2]); lineIn(N, up, line({ from: e, dir: [to[0] - e[0], 0.02, to[1] - e[2]], length: L, steps: Math.round(L / 0.13), wander: 0.30 * o.gnarl, light: 0, seed: hash(o.seed, 5, i, g) }).map((v, k) => (k % 3 === 1 ? top + 0.02 : v)), 0.12, 0.5, 1); }
  }
  const pts = []; for (let i = 0; i < S.points; i++) pts.push((R() - 0.5) * (w + 0.9), top + 0.02 + R() * R() * 0.28, (R() - 0.5) * (d + 0.9));
  if (!no(o, 'reach')) reach(N, pts, { step: 0.12, see: 1.3, kill: 0.24, rounds: 80, from: 0.15, to: 0.9, wander: 0.7, straight: 0.4, keep: (q) => [q[0], Math.max(top, q[1]), q[2]], seed: hash(o.seed, 6) }); inTime(N);
  const axes = axesOf(N, { ease: 2 }); twigs(axes, S.twigs, o); const n = axes.length, H = S.hang;
  for (let i = 0; H && i < n; i++) {
    const A = axes[i], k0 = A.p.length / 3; if (A.tag === 2) continue; const Q = stream(o.seed, 620, i);
    for (let k = 1; k < k0; k++) { const y = A.p[k * 3 + 1]; if (y < top - 0.05 || Q() > H.often * o.full) continue; const L = lerp(H.long[0], H.long[1], Q()), x = A.p[k * 3], z = A.p[k * 3 + 2]; axes.push({ up: i, at: k, order: A.order + 1, tag: LEAF, wide: L * (H.wide ?? 0.24), leaf: { cell: null, down: true, cross: true, spin: true, soft: 0.35 }, p: [x, y, z, x + (Q() - 0.5) * 0.05, y - L * 0.34, z + (Q() - 0.5) * 0.05, x + (Q() - 0.5) * 0.07, y - L * 0.68, z + (Q() - 0.5) * 0.07, x + (Q() - 0.5) * 0.08, y - L, z + (Q() - 0.5) * 0.08] }); }
  }
  return { axes, tall: h + 0.6, wide: Math.max(w, d) / 2, foot: h * 0.7, boxes };
};

// A tuft: fronds or blades from one crown, those inside upright, those outside arching over. S.tuft: a list of what it is made of:
//   { many, long: [least, most], wide, cell, rows, from (degrees from upright, inside and outside), weight, fold, ring, taper, cross }
HABITS.tuft = (S, o) => {
  const axes = [], R = stream(o.seed, 1), spread = o.spread; axes.push({ up: -1, at: 0, order: 0, tag: 4, p: [0, -0.02, 0, 0, 0.02, 0] });
  for (const [q, T] of S.tuft.entries()) {
    const m = Math.max(1, Math.round(T.many * (0.3 + 0.7 * o.full))), spin = R() * TAU;
    for (let i = 0; i < m; i++) {
      const t = (i + 0.5) / m, a = spin + i * 137.508 * RAD + (R() - 0.5) * 0.4, r = (T.ring ?? 0.05) * spread * Math.sqrt(t), tilt = clamp(lerp(T.from[0], T.from[1], Math.pow(t, 0.8)) + (R() - 0.5) * 14, 0, 88) * RAD * lerp(0.6, 1, clamp(spread, 0.4, 1.2)), L = lerp(T.long[0], T.long[1], R()) * o.height * (1 - 0.18 * t), at = [Math.cos(a) * r, (T.rise ?? 0) * L, Math.sin(a) * r], d = [Math.cos(a) * Math.sin(tilt), Math.cos(tilt), Math.sin(a) * Math.sin(tilt)];
      axes.push({ up: 0, at: 1, order: 1, tag: LEAF, first: 0, base: at, wide: T.wide * (0.85 + 0.3 * R()), leaf: { cell: T.cell, fold: T.fold, taper: T.taper, cross: T.cross, soft: T.soft ?? 0.45, face: [Math.cos(a + Math.PI / 2), 0, Math.sin(a + Math.PI / 2)] }, p: line({ from: at, dir: d, length: L, steps: T.rows ?? 6, weight: (T.weight ?? 0.5) / Math.max(0.3, L) + o.weight, wander: 0.05 * o.gnarl, seed: hash(o.seed, 3, q, i) }) });
    }
  }
  return { axes, tall: S.tall * o.height, wide: S.wide * spread, foot: 0 };
};

// A palm: a stem with no branches, leaning and bowed, and at its top a wheel of fronds: the young ones upright, the old ones hanging.
HABITS.palm = (S, o) => {
  const R = stream(o.seed, 1), tall = S.tall * o.height, a0 = R() * TAU, lean = (S.lean ?? 0.1) * o.lean * (0.5 + R()), bow = (S.bow ?? 0.1) * o.gnarl * (0.4 + R()), n = 14, p = []; for (let i = 0; i <= n; i++) { const t = i / n, out = tall * (lean * t + bow * Math.sin(t * Math.PI * 0.55) * 0.5); p.push(Math.cos(a0) * out, tall * t, Math.sin(a0) * out); }
  const axes = [{ up: -1, at: 0, order: 0, born: 0, takes: 0.5, tag: 1, p }], top = HABITS.tuft({ ...S, tall: 1 }, { ...o, height: 1, seed: o.seed + 5 }).axes.slice(1); for (const A of top) axes.push({ ...A, at: n }); rootsOf(axes, S, o); return { axes, tall: tall + 1.4, wide: S.wide * o.spread, foot: tall * 0.86 };
};

// A bush: many thin stems from the ground and a low close crown, wider than it is high.
HABITS.bush = (S, o) => {
  const N = nodes(), R = stream(o.seed, 1), wide = S.wide * o.spread, tall = S.tall * o.height, pts = [], root = put(N, -1, [0, 0, 0], 0, 1);
  for (let i = 0; i < S.stems; i++) { const a = i * 137.508 * RAD + R() * 0.6, tilt = (10 + 66 * Math.sqrt((i + 0.5) / S.stems)) * RAD * o.angle, L = lerp(tall, wide, Math.sin(tilt)) * (0.55 + 0.2 * R()); lineIn(N, root, line({ from: [0, 0, 0], dir: [Math.cos(a) * Math.sin(tilt), Math.cos(tilt), Math.sin(a) * Math.sin(tilt)], length: L, steps: Math.max(3, Math.round(L / S.step)), wander: 0.45 * o.gnarl, light: 0.5 + o.light, seed: hash(o.seed, 3, i) }), 0.01, 0.3, 1); }
  for (let i = 0; i < S.points; i++) { const a = R() * TAU, r = Math.pow(R(), 0.42), up = Math.sqrt(Math.max(0, 1 - r * r * 0.99)), dent = 1 + 0.13 * Math.sin(a * 3 + o.seed) + 0.09 * Math.sin(a * 5 + o.seed * 2), y = tall * (0.05 + 0.95 * up * (0.45 + 0.55 * Math.pow(R(), 0.35))); pts.push(Math.cos(a) * r * wide * dent, y, Math.sin(a) * r * wide * dent); }
  if (!no(o, 'reach')) reach(N, pts, { step: S.step, see: S.step * 9, kill: S.kill, rounds: 60, wander: 0.6, straight: 0.3, pull: [0, 0.05, 0], seed: hash(o.seed, 6) }); inTime(N); const axes = axesOf(N, { ease: 1 }); crook(axes, 0.012, o.gnarl, o.seed); twigs(axes, S.twigs, o);
  return { axes, tall, wide, foot: tall * 0.15 };
};
export { HABITS, rootsOf };

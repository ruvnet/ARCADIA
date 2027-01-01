// Growing by rule: a branch bears branches that bear branches, each like the one it sits on but smaller. The numbers are the ones
// botanists and modellers have found to matter: the angle a branch leaves at and how much shorter it is than its parent (Honda,
// "Description of the form of trees by the parameters of the tree-like body", 1971); how its line bends, wanders and tapers, how
// long branches are at each height, and the turn of 137.5 degrees from one to the next (Weber and Penn, "Creation and Rendering of
// Realistic Trees", 1995); a rule that is applied to its own result (Lindenmayer's systems: "The Algorithmic Beauty of Plants", 1990).
//
//   line({ from, dir, length, steps, wander, light, weight, bend, twist, seed })      one shoot's line, xyz after xyz
//   sprout(axes, parent index, level)                                                 the shoots along a shoot, and along those
import { clamp, lerp, norm, cross, dot, turn, square, stream, hash, smooth } from './sums.js';

const RAD = Math.PI / 180;

// One shoot. It sets out the way it is told and at each step
//   turns by `bend` degrees over its whole length, back the other way after its middle by `back`      (Weber and Penn's curve)
//   is drawn up towards the light by `light` and down by its own weight, more the further out, by `weight`
//   wanders by `wander` (gnarl): a turn that is itself a slow walk, so the line is crooked and not shaky
//   is turned straight down by `limp`, a share of the way each quarter of a metre (a willow's strand)
//   and leans into a spiral by `twist` degrees a metre
export function line(o) {
  const n = Math.max(1, o.steps | 0), step = o.length / n, R = stream(o.seed ?? 1, 11), p = [o.from[0], o.from[1], o.from[2]]; let d = norm(o.dir), w = [0, 0, 0], side = o.across ? norm(o.across) : square(d);
  const light = o.light || 0, weight = o.weight || 0, wander = o.wander || 0, bend = (o.bend || 0) * RAD, back = (o.back || 0) * RAD, twist = (o.twist || 0) * RAD;
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n; side = norm([side[0] - d[0] * dot(side, d), side[1] - d[1] * dot(side, d), side[2] - d[2] * dot(side, d)]);
    if (bend || back) d = turn(d, side, (t < 0.5 || !back ? bend : back) / n * (back ? 2 : 1));
    if (twist) side = turn(side, d, twist * step);
    const k = step * (light * (1 - Math.abs(d[1])) - weight * t); d = norm([d[0], d[1] + k, d[2]]);
    if (o.limp) { const q = 1 - Math.pow(1 - o.limp, step * 4); d = norm([d[0] * (1 - q), d[1] * (1 - q) - q, d[2] * (1 - q)]); }
    if (wander) { w = [w[0] * 0.62 + (R() - 0.5) * wander, w[1] * 0.62 + (R() - 0.5) * wander * 0.8, w[2] * 0.62 + (R() - 0.5) * wander]; const q = Math.sqrt(step * 4); d = norm([d[0] + w[0] * q, d[1] + w[1] * q, d[2] + w[2] * q]); }
    p.push(p[p.length - 3] + d[0] * step, p[p.length - 2] + d[1] * step, p[p.length - 1] + d[2] * step);
    if (o.floor != null && p[p.length - 2] < o.floor) p[p.length - 2] = o.floor;
  }
  return p;
}

// How long a branch is by how far down the crown it sits (1 at the foot of the crown, 0 at its top): the outline of the tree.
export const OUTLINE = {
  cone: (h) => 0.12 + 0.88 * h, spire: (h) => 0.035 + 0.965 * Math.pow(h, 0.86), round: (h) => 0.22 + 0.78 * Math.sin(Math.PI * clamp(h * 0.92 + 0.08, 0, 1)), dome: (h) => 0.25 + 0.75 * Math.sin(Math.PI / 2 * h),
  column: (h) => 0.75 + 0.25 * Math.sin(Math.PI * h), egg: (h) => 0.18 + 0.82 * (h < 0.7 ? smooth(0, 0.7, h) : 1 - 0.45 * smooth(0.7, 1, h)), fan: (h) => 1 - 0.72 * h, even: () => 1,
};

// A point and a way on along a shoot's line, t from 0 to 1. -> { p, d, k (the nearest corner before it) }
export function along(p, t) {
  const n = p.length / 3 - 1, f = clamp(t, 0, 1) * n, k = Math.min(n - 1, Math.floor(f)), u = f - k, a = k * 3, b = a + 3;
  return { p: [lerp(p[a], p[b], u), lerp(p[a + 1], p[b + 1], u), lerp(p[a + 2], p[b + 2], u)], d: norm([p[b] - p[a], p[b + 1] - p[a + 1], p[b + 2] - p[a + 2]]), k: u > 0.5 ? k + 1 : k };
}

// The branches along one shoot, and the branches along those. rules: one entry a level:
//   { every (metres between branches) | many (how many), first, last (shares of the parent's length), whorl (how many leave at one
//     place), angle, angleTop (degrees from the parent's line, at its foot and at its top), spin (degrees round from one to the
//     next), length (a share of the parent's) | metres (the same for all), outline, steps, light, weight, wander, bend, back, flat (0 to 1: how far the shoots
//     are laid into one level plane), jitter }
export function sprout(axes, parent, rules, o = {}) {
  const depth = o.depth ?? 0, L = rules[depth]; if (!L) return; const P = axes[parent], R = stream(o.seed ?? 1, parent, depth, 5), n0 = P.p.length / 3 - 1; let long = 0; for (let i = 0; i < n0; i++) long += Math.hypot(P.p[i * 3 + 3] - P.p[i * 3], P.p[i * 3 + 4] - P.p[i * 3 + 1], P.p[i * 3 + 5] - P.p[i * 3 + 2]);
  const first = L.first ?? 0.2, last = L.last ?? 0.98, whorl = L.whorl || 1, places = Math.max(1, Math.round((L.many ? L.many / whorl : long * (last - first) / L.every) * (o.many ?? 1))), jit = L.jitter ?? 0.35; let az = R() * 360;
  for (let i = 0; i < places; i++) {
    const t = clamp(first + (last - first) * (places < 2 ? 0.5 : (i + (R() - 0.5) * jit) / (places - 1)), 0.01, 0.999), h = clamp(1 - (t - first) / Math.max(1e-6, last - first), 0, 1), A = along(P.p, t), across = square(A.d);
    az += (L.spin ?? 137.5) + (R() - 0.5) * 24 * jit;
    for (let w = 0; w < whorl; w++) {
      const r1 = R(), r2 = R(), r3 = R(), r4 = R(), a = (az + w * 360 / whorl + (r1 - 0.5) * 60 * jit) * RAD, down = (lerp(L.angleTop ?? L.angle, L.angle, h) + (r2 - 0.5) * 26 * jit) * RAD;
      let d = turn(A.d, turn(across, A.d, a), down); if (L.flat) d = norm([d[0], d[1] * (1 - L.flat), d[2]]);
      const length = (L.metres ?? long * L.length) * (OUTLINE[L.outline || 'even'])(h) * (1 - 0.5 * jit * r3); if (length < (L.least ?? 0.05)) continue;
      const born = P.born + (P.takes || 0) * t + (L.wait ?? 0.03) + 0.05 * r4, id = axes.length;
      axes.push({ up: parent, at: A.k, order: P.order + 1, p: line({ from: [P.p[A.k * 3], P.p[A.k * 3 + 1], P.p[A.k * 3 + 2]], dir: d, across: cross(d, [0, 1, 0]), length, steps: L.steps ?? 4, light: L.light, weight: L.weight, wander: L.wander, bend: L.bend, back: L.back, twist: L.twist, limp: L.limp, floor: o.floor, seed: hash(o.seed ?? 1, parent, depth, i, w) }), born: Math.min(0.93, born), takes: Math.max(0.07, (L.takes ?? 0.3) * (1 - born)), tag: P.tag });
      if (rules[depth + 1]) sprout(axes, id, rules, { ...o, depth: depth + 1 });
    }
  }
}

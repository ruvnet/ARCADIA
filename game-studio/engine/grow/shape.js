// The plant at an age. What habits.js gives is the old tree, whole. A younger one is the same tree looked at earlier: smaller all
// over, straighter, and with only the shoots that had been born by then, each as long as it had got. Boughs are born before what
// they bear. All of it moves smoothly with the age, so a slider drawn from 1 to 100 grows the tree without a jump.
//
// How thick the wood is comes last, from the tips down: a branch is as thick as everything it feeds taken together. Leonardo wrote
// it down for areas (r2 = the sum of r2 above the fork); the pipe model (Shinozaki and others, 1964) says why: each leaf hangs on
// its own thread of wood, and the threads run down side by side. Measured trees have powers from 1.8 to 2.3 in their grown wood, and
// less in the young shoots, which thin faster: here POWER and YOUNG, with the change where a branch feeds a hundredth part of the tree.
import { clamp, lerp, smooth, stream, hash } from './sums.js';

// how far along its life a tree is: how high (a share of its full height), how wide, and which shoots have been born
export function clock(age) {
  const a = clamp(age, 0.5, 100), k = 4.1, h = Math.pow((1 - Math.exp(-k * a / 100)) / (1 - Math.exp(-k)), 0.92);
  return { high: h, wide: h * (0.70 + 0.30 * smooth(0, 78, a)), born: Math.pow(h, 1.12), ripe: smooth(0, 46, a) };
}
export const POWER = 1.95, YOUNG = 1.5;
const LEAF = 6;      // (foliage.js: the tag of a shoot that is itself a leaf)
const TIP = 0.05;      // (what the very end of a shoot feeds: next to nothing)
const WINDOW = 0.17;      // how much of a life a shoot takes to reach its length

// once for a plant: what each shoot feeds, and so when it is born. Every shoot's parent comes before it in the list.
export function settle(axes, seed) {
  const n = axes.length, W = new Float64Array(n);
  for (const [i, A] of axes.entries()) { let l = 0; for (let k = 3; k < A.p.length; k += 3) l += Math.hypot(A.p[k] - A.p[k - 3], A.p[k + 1] - A.p[k - 2], A.p[k + 2] - A.p[k - 1]); A.long = l; W[i] += l; A.kids = []; A.id = i; }
  for (let i = n - 1; i >= 0; i--) if (axes[i].up >= 0) { W[axes[i].up] += W[i]; }
  for (let i = 0; i < n; i++) if (axes[i].up >= 0) axes[axes[i].up].kids.push(i);
  let all = 0; for (let i = 0; i < n; i++) if (axes[i].up < 0) all += W[i];
  for (let i = 0; i < n; i++) { const A = axes[i], R = stream(seed, 501, i), up = A.up; if (up < 0) { A.born = A.first ?? 0; continue; } const b = 1 - Math.pow(clamp(W[i] / Math.max(1e-6, all), 1e-7, 1), 0.2) + (R() - 0.5) * 0.16; A.born = clamp(Math.max(axes[up].born + 0.01, A.tag === 2 ? 0.16 + 0.3 * R() : b), 0, 1); }
  return axes;
}

// -> { axes: [{ ...what it was, q (where each point is now), r (how thick), f (how much of its length it has), s (how far along) }], n (the power), tall, wide }
export function grown(plan, S, o) {
  const C = clock(o.age), size = o.size ?? 1, still = !!plan.boxes, sx = (still ? 1 : C.wide) * size, sy = (still ? 1 : C.high) * size, axes = plan.axes, out = new Array(axes.length), feeds = (S.feeds ?? 4) * (o.taper ?? 1), base = S.base * Math.pow(o.height ?? 1, 0.5);
  const straight = still ? 1 : 0.30 + 0.70 * C.ripe, up0 = plan.y0 || 0, rock = plan.stone;      // (up0: a tree on a stone starts from the top of it, whatever its age: the stone does not grow)
  for (let i = 0; i < axes.length; i++) {
    const A = axes[i], n = A.p.length / 3, f = A.up < 0 && !A.first ? 1 : smooth(0, 1, (C.born - A.born * (1 - WINDOW)) / WINDOW);
    if (f <= 0.002 || (A.up >= 0 && !out[A.up])) { out[i] = null; continue; }
    const q = new Float64Array(n * 3), P = A.up >= 0 ? out[A.up] : null, O = A.base || [0, 0, 0], bx = (P ? P.q[A.at * 3] : A.p[0] * sx) + O[0] * sx, by = (P ? P.q[A.at * 3 + 1] : up0 * size + (A.p[1] - up0) * sy) + O[1] * sy, bz = (P ? P.q[A.at * 3 + 2] : A.p[2] * sx) + O[2] * sx, ex = A.p[n * 3 - 3] - A.p[0], ey = A.p[n * 3 - 2] - A.p[1], ez = A.p[n * 3 - 1] - A.p[2]; let along = 0;
    const ks = A.tag === 2 ? sx * 1.0 : sx, ky = A.tag === 2 ? sx : sy, c = A.tag === 2 ? 1 : straight;
    for (let k = 0; k < n; k++) { if (k) along += Math.hypot(A.p[k * 3] - A.p[k * 3 - 3], A.p[k * 3 + 1] - A.p[k * 3 - 2], A.p[k * 3 + 2] - A.p[k * 3 - 1]); const t = A.long > 0 ? along / A.long : 0, x = lerp(ex * t, A.p[k * 3] - A.p[0], c), y = lerp(ey * t, A.p[k * 3 + 1] - A.p[1], c), z = lerp(ez * t, A.p[k * 3 + 2] - A.p[2], c); q[k * 3] = bx + x * ks * f; q[k * 3 + 1] = by + y * ky * f; q[k * 3 + 2] = bz + z * ks * f; }
    if (rock && A.tag === 2) for (let k = 1; k < n; k++) { const on = rock.lie(q[k * 3] / size, q[k * 3 + 2] / size, 0.022 + 0.02 * (1 - k / n)); if (on) for (let j = 0; j < 3; j++) q[k * 3 + j] = on[j] * size; else q[k * 3 + 1] = Math.max(0.004, 0.02 * (1 - k / n)); }
    // (a vine does not swell, it gets longer: it lies where it lies, as far as it has got)
    if (still && A.tag !== LEAF) { const end = A.long * (A.up < 0 ? smooth(0, 0.62, C.born) : f), late = P && P.cut != null ? smooth(0, 0.35, P.cut - P.reach[A.at]) : 1; let l = 0, last = [bx, by, bz]; const at = [0]; for (let k = 1; k < n; k++) { const d = Math.hypot(A.p[k * 3] - A.p[k * 3 - 3], A.p[k * 3 + 1] - A.p[k * 3 - 2], A.p[k * 3 + 2] - A.p[k * 3 - 1]); at.push(at[k - 1] + d); } for (let k = 1; k < n; k++) { l = at[k]; if (l <= end * late) last = [bx + (A.p[k * 3] - A.p[0]) * size, by + (A.p[k * 3 + 1] - A.p[1]) * size, bz + (A.p[k * 3 + 2] - A.p[2]) * size]; else { const d = at[k] - at[k - 1], u = clamp((end * late - at[k - 1]) / (d || 1e-9), 0, 1), w = (j) => A.p[k * 3 - 3 + j] + (A.p[k * 3 + j] - A.p[k * 3 - 3 + j]) * u - A.p[j]; if (u > 0) last = [bx + w(0) * size, by + w(1) * size, bz + w(2) * size]; last = [last[0], last[1] + 1e-5, last[2]]; } q.set(last, k * 3); } A.at2 = at; }
    const s = new Float64Array(n); for (let k = 1; k < n; k++) s[k] = s[k - 1] + Math.hypot(q[k * 3] - q[k * 3 - 3], q[k * 3 + 1] - q[k * 3 - 2], q[k * 3 + 2] - q[k * 3 - 1]);
    out[i] = { ...A, q, s, f, r: new Float64Array(n), kids: null, kidsAt: [], cut: still && A.tag !== LEAF ? A.long * (A.up < 0 ? smooth(0, 0.62, C.born) : f) : null, at: A.at }; if (still && A.at2) out[i].reach = A.at2;
  }
  // ---- threads of wood, counted from the tips: w at each point of each shoot. A root's threads are its own affair: they do not run up the trunk
  const threads = (list) => { for (let i = list.length - 1; i >= 0; i--) { const A = list[i]; if (!A) continue; const n = A.q.length / 3, w = A.w = new Float64Array(n), L = A.s[n - 1]; let sum = TIP * A.f; const at = new Map(); for (const [k, v] of A.kidsAt) at.set(k, (at.get(k) || 0) + v); for (let k = n - 1; k >= 0; k--) { if (k < n - 1) sum += (A.s[k + 1] - A.s[k]) * feeds; w[k] = sum; sum += at.get(k) || 0; if (k === 0) w[0] = sum - (A.up < 0 ? 0 : at.get(0) || 0); } if (A.up >= 0 && list[A.up] && A.tag !== 2 && A.tag !== LEAF) list[A.up].kidsAt.push([A.at, w[0]]); } };
  threads(out);
  // how many threads the full-grown tree has at its foot, whatever the age: a young tree is thin because it has few of them
  let W = plan.threads; if (!W) { let all = 0; for (const A of axes) if (A.tag !== 2 && A.tag !== LEAF) all += TIP + A.long * feeds; W = plan.threads = all / Math.max(1, axes.filter((A) => A.up < 0).length); }
  const k = Math.pow(size, 1.12), few = W * 0.012, r1 = base * Math.pow(few / W, 1 / POWER), thick = (w) => (w > few ? base * Math.pow(w / W, 1 / POWER) : r1 * Math.pow(Math.max(w, 1e-4) / few, 1 / YOUNG)) * k;
  for (const A of out) { if (!A) continue; const m = A.r.length; if (A.tag === 2) { const T = out[A.up], t0 = T ? (T.tag === 2 ? T.r[A.at] * 0.72 : T.r[0] * (S.roots?.thick ?? 0.34) * (rock ? 1.45 : 1)) : base * 0.3; for (let q = 0; q < m; q++) A.r[q] = Math.max(0.004, t0 * A.f * Math.pow(1 - 0.94 * q / Math.max(1, m - 1), 0.8)); } else if (A.rr) { const b = k * C.wide * Math.pow(A.f, 0.5); for (let q = 0; q < m; q++) A.r[q] = Math.max(0.0008, A.rr[q] * b * Math.pow(o.taper ?? 1, q / Math.max(1, m - 1))); } else if (A.cane) { const b = base * k * (A.first ? 0.8 + 0.3 * ((A.id * 37 % 11) / 11) : 1) * Math.pow(A.f, 0.5) * C.high; for (let q = 0; q < m; q++) A.r[q] = b * (1 - 0.93 * Math.pow(q / Math.max(1, m - 1), 2.4)); } else if (A.tag === 5) { const T = out[A.up]; for (let q = 0; q < m; q++) A.r[q] = Math.min(T.r[A.at] * 0.5, 0.0042) * (1 - 0.75 * q / Math.max(1, m - 1)); } else for (let q = 0; q < m; q++) A.r[q] = thick(A.w[q]); }
  for (const A of out) if (A) { A.kids = []; } for (const A of out) if (A && A.up >= 0) out[A.up].kids.push(A.id);
  return { axes: out, thick, threads: W, few, tall: up0 * size + (plan.tall - up0) * sy, wide: plan.wide * sx, foot: (plan.foot || 0) * sy, clock: C, size };
}
export { hash };

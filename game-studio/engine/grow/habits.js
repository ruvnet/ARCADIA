// The ways a plant is put together, one function for each habit: a broad crown on a short trunk, a straight stem with whorls, a
// crooked pine with pads, a stand of canes, a vine over a frame, a tuft. Each takes a species' numbers (species.js) and what this
// one is asked to be (o), and gives the whole plant as it will be when it is old: its shoots, each born at its own time, so that
// any younger age is found by looking earlier (shape.js). Metres; the plant stands on y = 0 at the origin.
//
//   HABITS[habit](S, o) -> { axes, tall, wide, foot, boxes }
//   o: { seed, crown, blobs, spread, height, lean, gnarl, twist, angle, light, weight, full, stone,
//        without: 'reach' leaves out the boughs that grow towards the light, 'rule' the shoots that branch by rule (techniques.js: to see what each does) }
import { clamp, lerp, norm, turn, square, cross, stream, hash, smooth, lumps } from './sums.js';
import { nodes, put, reach, axesOf } from './reach.js';
import { cloud } from './crown.js';
import { line, sprout, along } from './rule.js';

const no = (o, what) => !!o.without && o.without.includes(what);
const RAD = Math.PI / 180, at = (N, i) => [N.x[i], N.y[i], N.z[i]];
const lineIn = (N, from, p, b0, b1, tag) => { let up = from; const n = p.length / 3 - 1, ids = []; for (let i = 1; i <= n; i++) { up = put(N, up, [p[i * 3], p[i * 3 + 1], p[i * 3 + 2]], lerp(b0, b1, i / n), tag); ids.push(up); } return ids; };
// nothing is born before what it grows from
const inTime = (N) => { for (let i = 0; i < N.x.length; i++) { const u = N.up[i]; if (u >= 0 && N.born[i] < N.born[u] + 0.0004) N.born[i] = N.born[u] + 0.0004; } };
const longOf = (p) => { let l = 0; for (let i = 3; i < p.length; i += 3) l += Math.hypot(p[i] - p[i - 3], p[i + 1] - p[i - 2], p[i + 2] - p[i - 1]); return l; };

// Short shoots along the last stretch of every branch: what bears the leaves. reach: how far back from a branch's end they stand.
function twigs(axes, T, o) {
  if (!T || no(o, 'rule')) return; const n = axes.length;
  for (let i = 0; i < n; i++) {
    const A = axes[i]; if (A.tag === 2) continue; const long = longOf(A.p); if (long < 0.06) continue; const back = Math.min(1, T.reach / long);
    sprout(axes, i, [{ every: T.every / (o.full > 0.05 ? clamp(0.6 + 0.4 * o.full, 0.6, 1.5) : 1), first: 1 - back * 0.98, last: 0.985, metres: T.length * (0.55 + 0.45 * Math.min(1, long / 0.9)), outline: 'fan', angle: T.angle ?? 55, angleTop: T.angleTop ?? 38, steps: T.steps ?? 2, light: T.light ?? 0.5, weight: T.weight ?? 0, wander: (T.wander ?? 0.3), flat: T.flat, jitter: 0.6, takes: 0.12, wait: 0.05, least: 0.03 }, ...(T.more || [])], { seed: hash(o.seed, 900), floor: 0.05 });
  }
}

// Roots: over the ground, or over a stone it stands on, reaching for points strewn round the foot. They are born with the trunk.
function rootsOf(axes, S, o, rock = null) {
  const ground = rock ? rock.at : () => 0, over = !!rock, Q = S.roots && (over ? { ...S.roots, many: S.roots.many + 2, thick: (S.roots.thick ?? 0.3) * 1.35 } : S.roots); if (!Q) return; const R = stream(o.seed, 41), N = nodes(), n = Q.many, wide = Q.wide, first = [], step = 0.11; put(N, -1, [0, ground(0, 0) + 0.02, 0], 0, 2);
  const spin = R() * 360, lie = (p) => { const r = Math.hypot(p[0], p[2]), g = ground(p[0], p[2]);
    const on = rock?.lie(p[0], p[2]); if (on) return on;      // (on a stone it clings to the face it runs down)
    // (it shows where it leaves the trunk, goes under within a step or two, and here and there comes up again)
    return [p[0], g + (Q.proud ?? 0.03) - (0.05 + 0.07 * wide / 2.3) * smooth(0.12, 0.46, r / wide) + 0.045 * smooth(0.1, 0.4, r / wide) * (lumps(p[0] * 2.2, 0, p[2] * 2.2, o.seed) - 0.5), p[2]]; };
  for (let i = 0; i < n; i++) { const a = (spin + i * 360 / n + (R() - 0.5) * 34) * RAD; let up = 0; const L = 0.42 + 0.25 * R(); first.push(a); for (let k = 1; k <= 5; k++) up = put(N, up, lie([Math.cos(a) * L * k / 5 * (Q.start ?? 1), 0, Math.sin(a) * L * k / 5 * (Q.start ?? 1)]), 0.02 * k, 2); }
  const pts = []; for (let i = 0; i < n * 16; i++) { const a = R() * 6.2832, r = 0.45 + (wide - 0.45) * Math.pow(R(), 0.8), x = Math.cos(a) * r, z = Math.sin(a) * r; pts.push(x, ground(x, z), z); }
  reach(N, pts, { step, see: 0.9, kill: 0.22, rounds: 60, from: 0.12, to: 0.75, wander: 0.7, straight: 0.9, keep: lie, seed: hash(o.seed, 42), tag: 2, forks: 2 }); inTime(N);
  const all = axesOf(N, { ease: 1 }), own = [], went = new Map(), base = axes.length; for (const [i, A] of all.entries()) { if (A.p.length <= 6 || (A.up >= 0 && !went.has(A.up))) continue; went.set(i, own.length); if (A.up >= 0) A.up = went.get(A.up); own.push(A); } if (!own.length) return;      // (a root of one step is no root)
  // the first of them runs through the middle of the trunk: each root is hung on the trunk's own line, low down
  const trunk = axes[0]; for (const A of own) { if (A.up < 0 || (A.up === 0 && A.at === 0)) { A.up = 0; A.at = 0; A.order = 1; } else { A.up += base; A.order++; } A.tag = 2; A.takes = Math.max(0.2, A.takes); axes.push(A); }
  trunk.lobes = first;
}

const HABITS = {
  // A trunk that soon divides into a few heavy limbs, and a crown that fills the light it is given.
  broad(S, o) {
    const N = nodes(), R = stream(o.seed, 1), wide = S.wide * o.spread, foot = S.foot * o.height, tall = S.tall * o.height, H = S.trunk * o.height, gn = o.gnarl, step = S.step, laz = R() * 6.2832, ln = (S.lean ?? 0.1) * o.lean;
    const root = put(N, -1, [0, 0, 0], 0, 1), T = line({ from: [0, 0, 0], dir: [Math.cos(laz) * ln, 1, Math.sin(laz) * ln], length: H, steps: Math.max(4, Math.round(H / 0.16)), wander: (S.wander ?? 0.2) * 0.7 * gn, light: 0.25, twist: o.twist * 4, seed: hash(o.seed, 2) }), trunk = lineIn(N, root, T, 0.002, 0.07, 1);
    const m = S.limbs, spin = R() * 360, [a0, a1] = S.limbAngle;
    for (let i = 0; i < m; i++) {
      // limbs leave from the upper part of the trunk, the last of them from its very top
      const t = m < 2 ? 1 : lerp(S.limbFrom ?? 0.62, 1, i / (m - 1)), k = trunk[clamp(Math.round(t * trunk.length) - 1, 0, trunk.length - 1)], az = (spin + i * (S.limbSpin ?? 137.5) + (R() - 0.5) * 30) * RAD, down = clamp((lerp(a1, a0, i / Math.max(1, m - 1)) + (R() - 0.5) * 12) * o.angle, 4, 100) * RAD;
      const dir = [Math.sin(down) * Math.cos(az), Math.cos(down), Math.sin(down) * Math.sin(az)], L = Math.hypot(wide, tall - H) * S.limbLength * (0.82 + 0.36 * R()), P = line({ from: at(N, k), dir, length: L, steps: Math.max(4, Math.round(L / 0.17)), wander: (S.wander ?? 0.2) * gn, light: (S.limbLight ?? 0.1) + o.light, weight: (S.limbWeight ?? 0.1) + o.weight, bend: S.limbBend, twist: o.twist * 8, seed: hash(o.seed, 3, i) }), b0 = N.born[k] + 0.02 + 0.03 * i / m, ids = lineIn(N, k, P, b0, b0 + 0.36, 1);
      for (let f = 0; f < (S.limbForks ?? 1); f++) { const q = ids[Math.round(ids.length * lerp(0.3, 0.62, S.limbForks > 1 ? f / (S.limbForks - 1) : 0.5) + (R() - 0.5) * 3)]; if (q == null) continue; const A = norm([N.x[q] - N.x[N.up[q]], N.y[q] - N.y[N.up[q]], N.z[q] - N.z[N.up[q]]]), side = turn(square(A), A, R() * 6.2832), D = turn(A, side, (28 + 22 * R()) * RAD), L2 = L * (0.42 + 0.2 * R()); lineIn(N, q, line({ from: at(N, q), dir: D, length: L2, steps: Math.max(3, Math.round(L2 / 0.17)), wander: (S.wander ?? 0.2) * gn, light: (S.limbLight ?? 0.1) + o.light, weight: (S.limbWeight ?? 0.1) + o.weight, seed: hash(o.seed, 4, i, f) }), N.born[q] + 0.02, N.born[q] + 0.3, 1); }
    }
    const pts = cloud(o.crown || S.crown, Math.round(S.points), { wide, tall: tall - foot, foot, hollow: S.hollow, sag: S.sag, clumps: S.clumps, clump: S.clump, blobs: o.blobs, seed: hash(o.seed, 5) });
    if (!no(o, 'reach')) reach(N, pts, { step, see: S.see ?? step * 11, kill: S.kill ?? step * 2.6, pull: [0, (S.pull ?? 0.05) + o.light * 0.4 - o.weight * 0.4, 0], rounds: S.rounds ?? 90, from: 0.16, to: 0.96, wander: 0.5 * (S.wander ?? 0.2) * 4 * gn, straight: S.straight ?? 0.3, forks: S.forks ?? 3, seed: hash(o.seed, 6) }); inTime(N);
    const axes = axesOf(N, { ease: S.ease ?? 2 }); crook(axes, S.crook ?? 0.05, gn, o.seed); twigs(axes, S.twigs, o); rootsOf(axes, S, o);
    return { axes, tall, wide, foot };
  },

  // One straight stem, branches all the way up it.
  stem(S, o) {
    const R = stream(o.seed, 1), tall = S.tall * o.height, laz = R() * 6.2832, ln = (S.lean ?? 0.03) * o.lean, axes = [];
    axes.push({ up: -1, at: 0, order: 0, born: 0, takes: 0.9, tag: 1, p: line({ from: [0, 0, 0], dir: [Math.cos(laz) * ln, 1, Math.sin(laz) * ln], length: tall, steps: Math.round(tall / 0.32), wander: (S.wander ?? 0.05) * o.gnarl, light: 0.4, twist: o.twist, seed: hash(o.seed, 2) }) });
    const bent = (L) => ({ ...L, light: (L.light || 0) + o.light, weight: (L.weight || 0) + o.weight, angle: L.angle * o.angle, angleTop: (L.angleTop ?? L.angle) * o.angle, wander: (L.wander || 0) * o.gnarl, twist: o.twist, outline: L === S.rules[0] && o.crown ? { cone: 'spire', round: 'round', oval: 'egg', column: 'column', vase: 'fan' }[o.crown] || L.outline : L.outline, ...(L === S.rules[0] ? { length: L.length * o.spread } : {}) });
    sprout(axes, 0, (no(o, 'rule') ? S.rules.slice(0, 1) : S.rules).map(bent), { seed: hash(o.seed, 3), floor: 0.12 }); crook(axes, S.crook ?? 0.01, o.gnarl, o.seed); twigs(axes, S.twigs, o); rootsOf(axes, S, o);
    return { axes, tall, wide: tall * S.rules[0].length * o.spread, foot: tall * (S.rules[0].first ?? 0.2) };
  },

  // A pine that has stood in the wind: a trunk of a few bends, a limb on the outside of each, and at each limb's end a pad, a low
  // cloud of shoots with a flat underside.
  pads(S, o) {
    const N = nodes(), R = stream(o.seed, 1), tall = S.tall * o.height, wide = S.wide * o.spread, gn = o.gnarl, side = R() < 0.5 ? 1 : -1, az = R() * 6.2832, ax = [Math.cos(az), Math.sin(az)], rock = o.stone > 0.05 ? stoneOf(o.stone, o.seed) : null, y0 = rock ? Math.min(rock.at(0, 0), rock.at(0.2, 0), rock.at(-0.2, 0), rock.at(0, 0.2), rock.at(0, -0.2)) - 0.04 : 0, root = put(N, -1, [0, y0, 0], 0, 1), bends = S.bends, T = [0, y0, 0];
    // the trunk goes through a few places set to the left and the right of a leaning line, each a little nearer to the last
    const spots = [[0, y0, 0]]; for (let i = 1; i <= bends; i++) { const t = i / bends, h = y0 + (tall - 0.35) * Math.pow(t, 0.9), off = (i === bends ? 0.15 : 1) * side * (i % 2 ? 1 : -1) * S.sway * tall * (1 - 0.55 * t) * (0.8 + 0.4 * R()) * gn + (S.lean ?? 0.14) * o.lean * h * side, off2 = (R() - 0.5) * S.sway * tall * 0.7 * gn; spots.push([ax[0] * off - ax[1] * off2, h, ax[1] * off + ax[0] * off2]); }
    const sp = (a, b, c, d, t) => { const f = (k) => 0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t * t * t); return [f(0), f(1), f(2)]; };
    for (let i = 0; i < bends; i++) { const a = spots[Math.max(0, i - 1)], b = spots[i], c = spots[i + 1], d = spots[Math.min(bends, i + 2)], m = Math.max(4, Math.round(Math.hypot(c[0] - b[0], c[1] - b[1], c[2] - b[2]) / 0.13)); for (let k = 1; k <= m; k++) T.push(...sp(a, b, c, d, k / m)); }
    const trunk = lineIn(N, root, T, 0.002, 0.55, 1), pads = [], limbs = S.limbs;
    const pad = (c, r, h, from, to) => pads.push({ c, r, h, from, to });
    for (let i = 0; i < limbs; i++) {
      const t = lerp(S.limbFrom, 0.93, Math.pow(i / Math.max(1, limbs - 1), 0.85)), k = trunk[clamp(Math.round(t * trunk.length) - 1, 1, trunk.length - 2)], p = at(N, k), q = at(N, trunk[clamp(Math.round(t * trunk.length) - 5, 0, trunk.length - 1)]), out = Math.atan2(p[2] - q[2], p[0] - q[0]);
      const a = (i % 3 === 2 ? out + (R() - 0.5) * 2.4 : az + (i % 2 ? 0 : Math.PI) + (R() - 0.5) * 1.5), L = wide * (1.05 - 0.62 * t) * (0.72 + 0.5 * R()), down = (S.limbAngle + (R() - 0.5) * 16) * o.angle * RAD, dir = [Math.sin(down) * Math.cos(a), Math.cos(down), Math.sin(down) * Math.sin(a)];
      const P = line({ from: p, dir, length: L, steps: Math.max(4, Math.round(L / 0.13)), wander: 0.42 * gn, light: 0.28 + o.light, weight: 0.42 + o.weight, twist: o.twist * 10, seed: hash(o.seed, 3, i) }), ids = lineIn(N, k, P, N.born[k] + 0.03, N.born[k] + 0.3, 1), e = at(N, ids[ids.length - 1]), r = S.pad * (1.12 - 0.5 * t) * (0.8 + 0.45 * R()) * (0.6 + 0.4 * o.spread); pad([e[0] - dir[0] * r * 0.25, e[1] + 0.05, e[2] - dir[2] * r * 0.25], r, r * S.padTall, ids[Math.max(0, ids.length - 5)], ids[ids.length - 1]);
      if (L > 1.1 && R() < 0.75) { const m = ids[Math.round(ids.length * (0.45 + 0.15 * R()))], b = at(N, m), a2 = a + (R() < 0.5 ? 1 : -1) * (0.7 + 0.5 * R()), l2 = L * 0.45, ids2 = lineIn(N, m, line({ from: b, dir: [Math.cos(a2), 0.25, Math.sin(a2)], length: l2, steps: Math.max(3, Math.round(l2 / 0.13)), wander: 0.4 * gn, light: 0.2, weight: 0.3, seed: hash(o.seed, 4, i) }), N.born[m] + 0.03, N.born[m] + 0.26, 1), f = at(N, ids2[ids2.length - 1]), r2 = r * 0.72; pad([f[0], f[1] + 0.04, f[2]], r2, r2 * S.padTall, ids2[ids2.length - 2], ids2[ids2.length - 1]); }
    }
    { const e = at(N, trunk[trunk.length - 1]), r = S.pad * 0.86; pad([e[0], e[1] - 0.1, e[2]], r, r * (S.padTall + 0.18), trunk[trunk.length - 4], trunk[trunk.length - 1]); }
    for (const [i, Q] of pads.entries()) {
      const pts = [], m = Math.round(S.points * Q.r * Q.r); for (let k = 0; k < m; k++) { const a = R() * 6.2832, r = Math.sqrt(R()), y = (0.12 + 0.88 * R()) * Math.sqrt(1 - r * r * 0.96), dent = 1 + 0.16 * Math.sin(a * 3 + i) + 0.1 * Math.sin(a * 5 + i * 2.1); pts.push(Q.c[0] + Math.cos(a) * r * Q.r * dent, Q.c[1] + y * Q.h, Q.c[2] + Math.sin(a) * r * Q.r * dent); }
      if (!no(o, 'reach')) reach(N, pts, { step: S.step, see: Q.r * 1.15, kill: S.kill, pull: [0, 0.02, 0], rounds: 40, from: Math.min(0.8, N.born[Q.from] + 0.05), to: Math.min(0.97, N.born[Q.from] + 0.42), wander: 0.45 * gn, straight: 0.35, first: Q.from, last: Q.to, seed: hash(o.seed, 6, i), tag: 3 });
    }
    inTime(N); const axes = axesOf(N, { ease: 2 }); crook(axes, 0.02, gn, o.seed); twigs(axes, S.twigs, o); rootsOf(axes, S, o, rock);
    return { axes, tall: tall + y0, wide, foot: tall * 0.35, stone: rock, y0 };
  },
};

// A crooked line is crooked in the same way for everything that sits on it: the whole plant is pushed about by one field of lumps.
function crook(axes, amount, gnarl, seed) {
  if (!(amount * gnarl > 0)) return; const f = 1.15, g = 3.1, a = amount * gnarl;
  for (const A of axes) for (let i = 0; i < A.p.length; i += 3) { const x = A.p[i], y = A.p[i + 1], z = A.p[i + 2], k = a * smooth(0, 1.2, y + 0.15); if (k <= 0 || A.tag === 2) continue; A.p[i] += k * (lumps(x * f, y * f, z * f, seed + 1) + 0.45 * lumps(x * g, y * g, z * g, seed + 4)); A.p[i + 1] += k * 0.55 * lumps(x * f, y * f, z * f, seed + 2); A.p[i + 2] += k * (lumps(x * f, y * f, z * f, seed + 3) + 0.45 * lumps(x * g, y * g, z * g, seed + 5)); }
}

// A stone to stand on: a low lump, wider than it is high. at(x, z): how high its top is there (0 beyond it).
export function stoneOf(h, seed) {
  // a boulder is what is left under a few planes: a top that is not quite level, steep sides, and corners knocked off between them
  const a = 0.72 * h + 0.58, b = 0.58 * h + 0.5, th = (hash(seed, 8) % 628) / 100, c = Math.cos(th), s = Math.sin(th), P = [[0.10 * h * c / a, 0.10 * h * s / a, h * 0.98]], R = (k) => (hash(seed, 9, k) & 1023) / 1023;
  for (let k = 0; k < 7; k++) { const f = (k + 0.7 * R(k)) / 7 * 6.2832, x = Math.cos(f), z = Math.sin(f), r = 1 / Math.hypot((x * c + z * s) / a, (z * c - x * s) / b) * (0.86 + 0.26 * R(k + 20)), steep = 1.5 + 2.4 * R(k + 40); P.push([-x * steep, -z * steep, r * steep]); if (k % 2 === 0) { const g = f + 0.45, x2 = Math.cos(g), z2 = Math.sin(g), low = 0.55 + 0.35 * R(k + 60); P.push([-x2 * low, -z2 * low, h * 0.92 + r * low * 0.42]); } }
  const raw = (x, z) => { let e = 0; const k = 13 / h; for (const q of P) e += Math.exp(-k * (q[2] + q[0] * x + q[1] * z)); return -Math.log(e) / k + 0.035 * h * lumps(x * 4.2, 0.5, z * 4.2, seed) + 0.018 * h * lumps(x * 11, 1.5, z * 11, seed + 4); };
  const at = (x, z) => Math.max(0, raw(x, z));
  // lie: the place a little way off its face, over a point of the ground: where a root clings
  return { h, a, b, th, seed, raw, at, lie(x, z, off = 0.03) { const e = 0.03, g = at(x, z); if (g <= 0.02) return null; const gx = (at(x + e, z) - at(x - e, z)) / (2 * e), gz = (at(x, z + e) - at(x, z - e)) / (2 * e), l = off / Math.hypot(gx, 1, gz); return [x - gx * l, g + l, z - gz * l]; } };
}

export { HABITS, twigs, rootsOf, crook, lineIn, inTime, longOf, no };

// The pictures leaves, blossoms and needles are cut from, painted by code (paint.js), once for a species in a season and kept.
// A sheet is square, 512 or 1024 texels a side, and holds a few cells. For most: two near clusters, a mass (the same at half the size,
// for a card that stands for several when the tree is far off), and one leaf or petal by itself, which is also what falls. In every
// cell the stem comes in at the middle of the foot and the leaves reach up from there; what hangs is painted hanging, stem at the top.
// Leaves are painted at their true size for the card they go on (species.js, leaf.card): a cherry's blossom is 3.5 cm across.
//
//   leafage('cherry', 'spring', 1024) -> { levels, cut, cells: { a: [u0, v0, u1, v1], b, mass, one }, size }
import { canvas, cutout, quiver, oval, tiled } from './paint.js';
import { clamp, lerp, smooth, stream } from './sums.js';

const mixc = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t], TAU = Math.PI * 2, UP = -Math.PI / 2;
const QUARTERS = { a: [0, 0, 0.5, 0.5], b: [0.5, 0, 1, 0.5], mass: [0, 0.5, 0.5, 1], one: [0.5, 0.5, 1, 1] };
// tall things hang or stand in columns; the last quarter holds the mass above and the single leaf below
const COLUMNS = { a: [0, 0, 0.25, 1], b: [0.25, 0, 0.5, 1], mass: [0.5, 0, 1, 0.5], one: [0.5, 0.5, 1, 1] };
const table = (f, n = 96) => { const T = Float32Array.from({ length: n + 2 }, (_, i) => f(Math.min(1, i / n))); return (t) => { const x = t * n, i = x | 0; return T[i] + (T[i + 1] - T[i]) * (x - i); }; };

// ---------------------------------------------------------------------------------------------------- blossoms
const PETAL = table((t) => Math.pow(Math.sin(Math.PI * Math.min(1, Math.pow(t * 0.985, 0.72))), 0.72) * (t < 0.2 ? 0.55 + 2.25 * t : 1));
// A blossom of five notched petals, seen from in front or tipped away: `face` is how round it is seen (1 square on), `lie` the way
// along which it keeps its width. r: how long a petal is, in texels. dim: how much light gets to it.
function blossom(C, R, o) {
  const { x, y, r } = o, lie = o.lie ?? 0, face = o.face ?? 1, turn = o.turn ?? 0, cl = Math.cos(lie), sl = Math.sin(lie), n = o.petals ?? 5, P = o.colors, dim = o.dim ?? 1, order = Array.from({ length: n }, (_, i) => i).sort(() => R() - 0.5), notch0 = o.notch ?? 0.10, fine = r > 9;
  C.shade(x, y + r * 0.14, r * 1.12, 0.26); C.leaf(o.held ? o.held[0] : x, o.held ? o.held[1] : y + r * 1.6, 0.075);      // (it nods on its stem, and all its petals with it)
  for (const i of order) {
    const th = turn + i * TAU / n + (R() - 0.5) * 0.16, ct = Math.cos(th), st = Math.sin(th), long = r * (0.92 + 0.16 * R()), wide = r * (o.wide ?? 0.44) * (0.92 + 0.16 * R()), notch = notch0 * (0.6 + 0.8 * R()), tone = (0.965 + 0.05 * R()) * dim, cup = (R() - 0.5) * 0.10;
    const a0 = ct * cl + st * sl, b0 = (-ct * sl + st * cl) * face, ex = x + (a0 * cl - b0 * sl) * long, ey = y + (a0 * sl + b0 * cl) * long, m = wide + 1.5;
    C.each(Math.min(x, ex) - m, Math.min(y, ey) - m, Math.max(x, ex) + m, Math.max(y, ey) + m, (px, py, c) => {
      const a = px - x, b = py - y, p = a * cl + b * sl, q = (-a * sl + b * cl) / face, X = p * cl - q * sl, Y = p * sl + q * cl, t = (X * ct + Y * st) / long; if (t < 0.02 || t > 1.02) return 0; const s = -X * st + Y * ct, as = Math.abs(s), hw = wide * PETAL(t > 1 ? 1 : t); if (as > hw + 1) return 0;
      const tip = 1 - notch * Math.max(0, 1 - as / (wide * 0.30)) - 0.02 * as / wide, k = Math.min((hw - as) * (0.55 + 0.45 * face), (tip - t) * long * 0.9) + 0.5; if (k <= 0) return 0;
      const e = s / (hw + 0.01), w1 = smooth(0.08, 0.42, t), w2 = smooth(0.38, 0.95, t), rim = clamp((hw - as) / (wide * 0.16), 0, 1), vein = fine ? 0.5 + 0.5 * Math.cos(e * 15 + t * 4) : 0.5, light = tone * (0.985 + cup * e + 0.035 * (1 - rim) - 0.022 * vein * (1 - t) - 0.055 * smooth(0.55, 0, t));
      for (let j = 0; j < 3; j++) { const u = P.base[j] + (P.mid[j] - P.base[j]) * w1; c[j] = Math.min(1, (u + (P.edge[j] - u) * w2) * light); } return Math.min(1, k);
    });
  }
  if (o.plain || r < 5) { if (r >= 3) C.dot(x, y, r * 0.16, mixc(P.base, P.eye, 0.35), 0.55); C.leaf(); return; }
  // the heart: a dark eye, threads with a grain of yellow at the end of each
  C.shade(x, y, r * 0.34, 0.20, { warm: true }); C.dot(x, y, r * 0.075, P.eye, 0.9); const m = r > 24 ? 13 : 8;
  for (let i = 0; i < m; i++) { const th = i * TAU / m + R() * 0.5, l = r * (0.20 + 0.24 * R()), a = Math.cos(th) * l, b = Math.sin(th) * l * face, X = x + a * cl - b * sl, Y = y + a * sl + b * cl; if (r > 18) C.stroke(x, y, X, Y, Math.max(0.35, r * 0.010), Math.max(0.3, r * 0.008), P.thread); C.dot(X, Y, Math.max(0.55, r * 0.030), P.grain, 0.95); }
  C.leaf();
}
function bud(C, x, y, x1, y1, r, P) { C.blade({ x, y, x1, y1, wide: r, shape: (t) => Math.pow(Math.sin(Math.PI * Math.pow(t, 0.75)), 0.7), paint: (t, s, c) => { const q = mixc(P.base, P.mid, smooth(0.1, 0.9, t)), k = 1.03 - 0.16 * s * s - 0.10 * s; c[0] = q[0] * k; c[1] = q[1] * k * 0.94; c[2] = q[2] * k * 0.95; } }); C.blade({ x, y, x1: lerp(x, x1, 0.42), y1: lerp(y, y1, 0.42), wide: r * 0.62, shape: (t) => 1 - 0.75 * t, paint: (t, s, c) => { c[0] = P.calyx[0]; c[1] = P.calyx[1]; c[2] = P.calyx[2]; } }); }
const CHERRY = { edge: [1.0, 0.935, 0.952], mid: [0.988, 0.850, 0.892], base: [0.925, 0.610, 0.700], eye: [0.62, 0.16, 0.26], thread: [0.95, 0.80, 0.84], grain: [0.93, 0.80, 0.42], calyx: [0.46, 0.17, 0.19], stem: [0.42, 0.35, 0.19] };

// Blossoms on long stems from a few points along a twig, together a loose ball: those in the middle look at you, those at the rim
// are seen from the side, those behind stand in the shade of the rest. gap: how far apart they keep, in their own size.
function ball(C, cell, R, P, o = {}) {
  const [x0, y0, w, h] = cell, r = w * o.size, cx = x0 + w * 0.5, cy = y0 + h * (o.mid ?? 0.46), rx = w * 0.5 - r * 1.02, ry = h * (o.mid ?? 0.46) - r * 1.02, list = [], fx = x0 + w * 0.5, fy = y0 + h * 0.995, head = y0 + h * 0.34;
  for (let i = 0; i < o.many; i++) { let best = null; for (let t = 0; t < 10; t++) { const a = R() * TAU, d = Math.sqrt(R()) * (0.86 + 0.14 * Math.sin(a * 3 + o.many)), x = cx + Math.cos(a) * d * rx, y = cy + Math.sin(a) * d * ry; let gap = 9e9; for (const q of list) gap = Math.min(gap, Math.hypot(q.x - x, q.y - y)); if (!best || gap > best.gap) best = { x, y, d, a, gap }; if (gap > r * (o.gap ?? 1.2)) break; } best.z = R() * 0.8 + 0.4 * (1 - best.d); list.push(best); }
  list.sort((a, b) => a.z - b.z); C.stroke(fx, fy, cx, head, w * 0.0095, w * 0.005, o.twig || [0.30, 0.21, 0.17], (R() - 0.5) * 0.08);
  for (const q of list) { const from = clamp(q.y + r * 1.6 + h * 0.05, head, fy); C.stroke(cx, from, q.x, q.y, w * 0.0044, w * 0.0034, P.stem, (R() - 0.5) * 0.25); }
  for (let i = 0; i < (o.leaves || 0); i++) { const a = UP + (i % 2 ? 1 : -1) * (0.7 + 0.6 * R()), l = w * 0.24, y = lerp(fy, head, 0.3 + 0.5 * R()); leaf(C, R, { x: cx, y, x1: cx + Math.cos(a) * l, y1: y + Math.sin(a) * l, wide: l * 0.17, kind: 'cherry', color: [0.50, 0.36, 0.16], back: [0.58, 0.42, 0.18] }); }
  const n = list.length; for (const [i, q] of list.entries()) { const back = i / n; if (o.buds && i % o.buds === 0) { const a = q.a; bud(C, q.x, q.y, q.x + Math.cos(a) * r * 0.72, q.y + Math.sin(a) * r * 0.72, r * 0.27, P); continue; } blossom(C, R, { x: q.x, y: q.y, r: r * (0.88 + 0.22 * R()), face: clamp(Math.sqrt(1 - 0.78 * q.d * q.d) + 0.10 * (R() - 0.5), 0.40, 1), lie: q.a + Math.PI / 2 + (R() - 0.5) * 0.5, turn: R() * TAU, colors: P, dim: (0.80 + 0.20 * smooth(0, 0.6, back)) * (1.01 - 0.07 * (q.y - cy) / ry), petals: o.petals, notch: o.notch, wide: o.wide, plain: o.plain }); }
}

// ---------------------------------------------------------------------------------------------------- leaves
const SHAPES = {
  cherry: { form: table((t) => Math.pow(Math.sin(Math.PI * Math.pow(t, 0.82)), 0.85) * (1 - 0.35 * smooth(0.72, 1, t))), teeth: 24, bite: 0.10, veins: 9, lean: 0.55 },
  birch: { form: table((t) => (t < 0.26 ? Math.pow(t / 0.26, 0.5) : Math.pow(1 - (t - 0.26) / 0.74, 1.15))), teeth: 14, bite: 0.18, veins: 7, lean: 0.55 },
  willow: { form: table((t) => Math.sin(Math.PI * Math.pow(t, 0.70))), teeth: 0, bite: 0, veins: 0, lean: 0.3 },
  bamboo: { form: table((t) => Math.pow(clamp(t / 0.12, 0, 1), 0.7) * Math.pow(1 - t, 0.62) * 1.02), teeth: 0, bite: 0, veins: 0, lean: 0, lines: 6 },
  oak: { form: table((t) => { const e = Math.pow(Math.sin(Math.PI * Math.pow(t, 1.42)), 0.62), l = 0.5 + 0.5 * Math.cos(TAU * (t * 4.35 - 0.10)); return e * (0.60 + 0.40 * l * (0.55 + 0.45 * smooth(0, 0.35, t))) + 0.03; }), teeth: 0, bite: 0, veins: 4.35, lean: 0.62 },
  azalea: { form: table((t) => Math.pow(Math.sin(Math.PI * Math.pow(t, 1.12)), 0.8)), teeth: 0, bite: 0, veins: 5, lean: 0.4 },
};
// one leaf from its stalk's foot to its tip. color: its upper side; the half towards the light is a little brighter, the veins paler
function leaf(C, R, o) { C.leaf(o.x, o.y, o.free ?? 0.17); greenLeaf(C, R, o); C.leaf(); }
function greenLeaf(C, R, o) {
  const S = SHAPES[o.kind], col = o.color, back = o.back || mixc(col, [0.75, 0.8, 0.45], 0.35), lean = (R() - 0.5) * 0.18, seed = (R() * 9999) | 0, L = Math.hypot(o.x1 - o.x, o.y1 - o.y), stalk = o.stalk ?? 0.10, sx = lerp(o.x, o.x1, stalk), sy = lerp(o.y, o.y1, stalk), spot = L > 24 ? o.spots ?? 0 : 0, tooth = S.teeth, dim = o.dim ?? 1, big = L > 34;
  if (stalk > 0) C.stroke(o.x, o.y, sx, sy, Math.max(0.5, L * 0.012), Math.max(0.45, L * 0.010), mixc(col, [0.55, 0.35, 0.18], 0.45));
  C.blade({ x: sx, y: sy, x1: o.x1, y1: o.y1, wide: o.wide, bend: o.bend ?? (R() - 0.5) * 0.16, shape: (t, s) => { let k = S.form(t); if (tooth && L > 26) k *= 1 - S.bite * ((t * tooth + (s > 0 ? 0.3 : 0)) % 1); return k; },
    paint: (t, s, c, x, y) => {
      const as = Math.abs(s), mid = 1 - smooth(0, 0.085 + 0.02 * (1 - t), as), v = S.veins && big ? Math.abs(((t - as * S.lean * 0.36) * S.veins + 40) % 1 - 0.5) * 2 : 0, side = v ? smooth(0.86, 1, v) * (1 - as) * 0.8 : S.lines ? 0.35 * smooth(0.6, 1, Math.abs(((s * S.lines + 40) % 1) - 0.5) * 2) : 0, m = clamp(mid * 0.55 + side * 0.30 + 0.10 * t, 0, 1);
      let k = (s > 0 ? 1.07 : 0.93) + lean * s + (v ? 0.05 * (0.5 - Math.abs(v - 0.5)) : 0) - 0.12 * smooth(0.35, 0, t) + (big ? 0.05 * (tiled(x / 7, y / 7, 97, 97, seed) - 0.5) : 0); if (spot) k *= 1 - 0.42 * smooth(1 - spot, 1 - spot + 0.10, tiled(x / 6 + 9, y / 6, 89, 89, seed + 1)); k *= dim;
      c[0] = (col[0] + (back[0] - col[0]) * m) * k; c[1] = (col[1] + (back[1] - col[1]) * m) * k; c[2] = (col[2] + (back[2] - col[2]) * m) * k;
    } });
}
// A maple's leaf: seven fingers from one point, the middle one longest, each toothed and drawn out to a fine tip.
const LONG = [0.46, 0.76, 0.95, 1, 0.95, 0.76, 0.46];
function star(C, R, o) {
  const { x, y, a, l } = o, col = o.color, tip = o.tip || col, n = 7, spread = 0.60, seed = (R() * 9999) | 0, bend = (R() - 0.5) * 0.10, fold = (0.9 + 0.12 * R()) * (o.dim ?? 1), sq = o.face ?? 1, lie = o.lie ?? 0, cl = Math.cos(lie), sl = Math.sin(lie), m = l * 1.03 + 1, ca = Math.cos(a), sa = Math.sin(a), big = l > 34, vein0 = o.vein || mixc(col, [1, 0.9, 0.55], 0.45); C.shade(x + ca * l * 0.42, y + sa * l * 0.42 + l * 0.10, l * 0.78, 0.30);
  const F = []; for (let i = 0; i < n; i++) { const th = a + (i - 3) * spread * (1 + 0.05 * (R() - 0.5)); F.push([Math.cos(th), Math.sin(th), l * LONG[i] * (0.95 + 0.1 * R()), l * 0.108 * (0.72 + 0.28 * LONG[i])]); }
  C.leaf(o.held ? o.held[0] : x, o.held ? o.held[1] : y, 0.15); C.each(x - m, y - m, x + m, y + m, (px, py, c) => {
    const A = px - x, B = py - y; if (A * A + B * B > m * m || A * ca + B * sa < -l * 0.34) return 0; const p0 = A * cl + B * sl, q0 = (-A * sl + B * cl) / sq, X = p0 * cl - q0 * sl, Y = p0 * sl + q0 * cl; let best = -1e9, bt = 0, bs = 0, bi = 0;
    for (let i = 0; i < n; i++) { const f = F[i], t = (X * f[0] + Y * f[1]) / f[2]; if (t < -0.05 || t > 1) continue; const s = -X * f[1] + Y * f[0] - bend * f[2] * t * t, w0 = f[3] * (t < 0.42 ? 0.62 + 0.92 * t : (1 - t) * 1.735), w = w0 * (t > 0.14 && big ? 1.08 - 0.26 * ((t * 11 + (s > 0 ? 0.35 : 0)) % 1) : 1), d = Math.min(w - Math.abs(s), (1 - t) * f[2] * 0.7); if (d > best) { best = d; bt = t; bs = s / (w0 + 0.01); bi = i; } }
    const web = l * 0.20 - Math.hypot(X - ca * l * 0.10, Y - sa * l * 0.10); if (web > best) best = web; const k = best * (0.5 + 0.5 * sq) + 0.5; if (k <= 0) return 0;
    const vein = 0.55 * (1 - smooth(0, 0.16, Math.abs(bs))) * (1 - 0.7 * bt), w = smooth(0.25, 1, bt), g = fold + (bs > 0 ? 0.065 : -0.065) + (bi - 3) * 0.018 + (big ? 0.09 * (tiled(px / 9, py / 9, 83, 83, seed) - 0.5) : 0); for (let j = 0; j < 3; j++) { const u = col[j] + (tip[j] - col[j]) * w; c[j] = (u + (vein0[j] - u) * vein) * g; } return Math.min(1, k);
  }); C.leaf();
}
const twigPaint = (col) => (t, s, c) => { const k = 1.1 - 0.3 * Math.max(0, s); c[0] = col[0] * k; c[1] = col[1] * k; c[2] = col[2] * k; };

// A bough's end: a thin twig with side twigs, leaves either side of each. The lower and hinder leaves are in the shade of the rest.
//   o: { leaves, long (a leaf, as a share of the cell), wide (of its length), kind, color(R), arms, angle, hang, stalk, twig, put }
function bough(C, cell, R, o) {
  const [x0, y0, w, h] = cell, fx = x0 + w * 0.5, fy = y0 + h * 0.995, L = w * o.long, arms = o.arms ?? 5, lines = [], tw = o.twig || [0.30, 0.22, 0.17], top = [x0 + w * (0.5 + (R() - 0.5) * 0.10), y0 + h * (0.06 + o.long * 0.55)];
  lines.push({ a: [fx, fy], b: top, from: 0.34, n: 0 }); const on = (l, t) => [lerp(l.a[0], l.b[0], t), lerp(l.a[1], l.b[1], t)];
  for (let i = 0; i < arms; i++) { const t = lerp(0.22, 0.80, i / Math.max(1, arms - 1)), p = on(lines[0], t), side = i % 2 ? 1 : -1, a = UP + side * (o.angle ?? 0.85) * (1.10 - 0.35 * t) + (R() - 0.5) * 0.2, room = side > 0 ? x0 + w - p[0] : p[0] - x0, l = Math.min(w * (0.44 - 0.20 * t), (room - L * 0.62) / Math.max(0.25, Math.abs(Math.cos(a)))); lines.push({ a: p, b: [p[0] + Math.cos(a) * l, clamp(p[1] + Math.sin(a) * l, y0 + L * 0.5, y0 + h)], from: 0.10, n: 0 }); }
  const longs = lines.map((l) => Math.hypot(l.b[0] - l.a[0], l.b[1] - l.a[1]) * (1 - l.from)), sum = longs.reduce((a, b) => a + b, 0), all = [];
  for (const [i, l] of lines.entries()) { const n = Math.max(2, Math.round(o.leaves * longs[i] / sum)), dir = Math.atan2(l.b[1] - l.a[1], l.b[0] - l.a[0]); C.stroke(l.a[0], l.a[1], l.b[0], l.b[1], w * (i ? 0.0045 : 0.0085), w * 0.0028, tw); for (let k = 0; k < n; k++) { const end = k === n - 1, t = lerp(l.from, 1, (k + (end ? 1 : 0.6 * R())) / n), side = end ? 0 : (k + i) % 2 ? 1 : -1; all.push({ p: on(l, Math.min(1, t)), a: dir + side * ((o.open ?? 0.8) + 0.5 * (R() - 0.5)) + (R() - 0.5) * 0.3, z: R() }); } }
  all.sort((a, b) => a.z - b.z); const n = all.length;
  for (const [i, q] of all.entries()) {
    const l = L * (0.78 + 0.36 * R()), x1 = clamp(q.p[0] + Math.cos(q.a) * l, x0 + 2, x0 + w - 2), y1 = clamp(q.p[1] + Math.sin(q.a) * l + (o.hang ?? 0) * l, y0 + 2, y0 + h - 2), dim = (0.74 + 0.26 * smooth(0, 0.7, i / n)) * (1.03 - 0.10 * (q.p[1] - y0) / h);
    C.shade((q.p[0] + x1) / 2 + l * 0.04, (q.p[1] + y1) / 2 + l * 0.10, l * 0.46, 0.24); if (o.put) o.put(C, R, q.p, x1, y1, l, dim); else { const col = o.color(R); leaf(C, R, { x: q.p[0], y: q.p[1], x1, y1, wide: l * o.wide * (0.85 + 0.3 * R()) * (R() < 0.25 ? 0.55 : 1), kind: o.kind, color: col, back: o.back, stalk: o.stalk, spots: o.spots, dim }); }
  }
}

// The same end of a bough with its leaves down: twigs that fork and fork again, each thinner than the last, a bud at every tip.
function barren(C, cell, R, o) {
  const [x0, y0, w, h] = cell, col = o.color, grow = (x, y, a, l, r, depth) => {
    const n = depth > 2 ? 5 : 3, bend = (R() - 0.5) * 0.16, x1 = clamp(x + Math.cos(a) * l, x0 + 1.5, x0 + w - 1.5), y1 = clamp(y + Math.sin(a) * l, y0 + 1.5, y0 + h - 1.5), k = 0.86 + 0.28 * R() + 0.10 * (3 - depth); C.stroke(x, y, x1, y1, Math.max(o.least, r), Math.max(o.least, r * 0.55), [col[0] * k, col[1] * k, col[2] * k], bend);
    if (depth <= 0) { if (o.bud) C.dot(x1, y1, Math.max(0.8, w * 0.0042), o.bud, 0.9); return; }
    for (let i = 0; i < n; i++) { const t = lerp(0.22, 0.97, (i + 0.6 * R()) / n), side = (i + depth) % 2 ? 1 : -1, b = bend * l * 4 * t * (1 - t), px = x + (x1 - x) * t - Math.sin(a) * b, py = y + (y1 - y) * t + Math.cos(a) * b; grow(px, py, a + side * ((o.angle ?? 0.62) + 0.35 * (R() - 0.5)) + (UP - a) * (o.lift ?? 0.10), l * (0.62 - 0.20 * t) * (0.8 + 0.4 * R()), r * 0.60, depth - 1); }
  };
  grow(x0 + w / 2, y0 + h * 0.997, UP + (R() - 0.5) * 0.1, h * 0.80, w * (o.thick ?? 0.0075), o.depth ?? 3); for (const side of [-1, 1]) grow(x0 + w / 2, y0 + h * (0.90 - 0.10 * R()), UP + side * (0.55 + 0.2 * R()), h * 0.60, w * 0.0055, (o.depth ?? 3) - 1);
}
const TWIGS = { cherry: [0.34, 0.25, 0.22], oak: [0.40, 0.34, 0.28], maple: [0.46, 0.25, 0.21], winter: [0.40, 0.335, 0.29], willow: [0.58, 0.50, 0.22], birch: [0.24, 0.15, 0.14], wisteria: [0.42, 0.37, 0.31] };

// ---------------------------------------------------------------------------------------------------- needles
// A pine's tuft: a fan of long needles in pairs from the end of a shoot, the hinder ones darker, a pale candle in the middle.
function tuft(C, cell, R, o) {
  const [x0, y0, w, h] = cell, fx = x0 + w * 0.5, fy = y0 + h * 0.88, n = o.needles, L = Math.min(w * 0.49, h * 0.86); C.stroke(fx, y0 + h * 0.998, fx, fy - h * 0.05, w * 0.020, w * 0.014, [0.36, 0.26, 0.18]);
  for (let i = 0; i < n; i++) { const back = i / n, a = UP + (R() - 0.5) * (o.fan ?? 3.0) * (0.55 + 0.45 * R()), l = L * (0.74 + 0.26 * R()), k = (0.55 + 0.50 * back) * (0.92 + 0.16 * R()), c0 = o.colors[(R() * o.colors.length) | 0], b = (R() - 0.5) * 0.10, sx = fx + (R() - 0.5) * w * 0.05, sy = fy - R() * h * 0.10; for (const d of [-0.035, 0.035]) { const x1 = sx + Math.cos(a + d) * l, y1 = sy + Math.sin(a + d) * l; C.blade({ x: sx, y: sy, x1, y1, wide: Math.max(0.62, w * 0.0052), bend: b, shape: (t) => (t < 0.9 ? 1 : (1 - t) * 10) * (0.85 + 0.15 * t), paint: (t, s, c) => { const q = k * (0.80 + 0.32 * t) * (s > 0 ? 1.10 : 0.90); c[0] = c0[0] * q; c[1] = c0[1] * q; c[2] = c0[2] * q; } }); } }
  if (o.candle) { C.stroke(fx, fy - h * 0.06, fx + w * 0.006, fy - h * 0.17, w * 0.011, w * 0.005, [0.66, 0.60, 0.40]); }
}
// A spruce's shoot, seen from above: short stiff needles set all along a brown twig and its side twigs, like a feather of feathers.
// (fronds: several slim ones fanned out from one foot, with the sky between their ends. Seen small they are still points; one full feather is a disc)
function feather(C, cell, R, o) {
  const [x0, y0, w, h] = cell, fx = x0 + w * 0.5, fy = y0 + h * 0.995, tw = [0.44, 0.30, 0.19], lines = [[fx, fy, fx + w * 0.01, y0 + h * 0.05, 1]], nl = w * 0.060; const arms = o.arms ?? 7;
  if (o.fronds) { lines.length = 0; for (let k = 0; k < o.fronds; k++) { const q = (k + 0.5) / o.fronds * 2 - 1, a = UP + q * 0.98 + (R() - 0.5) * 0.10, l = Math.min(h * (0.95 - 0.16 * Math.abs(q) - 0.10 * R()), (w * 0.5 - nl) / Math.max(0.01, Math.abs(Math.cos(a)))), ca = Math.cos(a), sa = Math.sin(a); lines.push([fx, fy, fx + ca * l, fy + sa * l, 0.9]); for (let i = 0; i < arms * 2; i++) { const t = 0.16 + 0.70 * ((i >> 1) + 0.5 * R()) / arms, b = a + (i % 2 ? 1 : -1) * (0.62 + 0.14 * R()), m = w * (0.02 + 0.15 * Math.pow(1 - t, 0.8)), x = fx + ca * l * t, y = fy + sa * l * t; lines.push([x, y, clamp(x + Math.cos(b) * m, x0 + nl, x0 + w - nl), y + Math.sin(b) * m, 0.7]); } } }
  else for (let i = 0; i < arms * 2; i++) { const t = 0.10 + 0.74 * ((i >> 1) + 0.3 * R()) / arms, side = i % 2 ? 1 : -1, y = lerp(fy, y0 + h * 0.05, t), a = UP + side * (0.80 + 0.12 * R()), l = Math.min(w * 0.60 * Math.pow(1 - t, 0.72) + w * 0.06, (w * 0.5 - nl) / Math.abs(Math.cos(a))); lines.push([fx, y, fx + Math.cos(a) * l, y + Math.sin(a) * l, 0.8]); }
  lines.reverse(); for (const [k, l] of lines.entries()) {
    const [ax, ay, bx, by, big] = l, long = Math.hypot(bx - ax, by - ay), dir = Math.atan2(by - ay, bx - ax), n = Math.round(long / (w * (o.dense ?? 0.0092))), shade = 0.80 + 0.20 * k / lines.length; C.stroke(ax, ay, bx, by, w * 0.0065 * big, w * 0.0035, tw);
    for (let i = 0; i < n; i++) { const t = (i + R()) / n, side = i % 2 ? 1 : -1, a = dir + side * (0.62 + 0.46 * R()) * (1 - 0.55 * smooth(0.86, 1, t)), q = nl * (0.8 + 0.4 * R()), x = lerp(ax, bx, t), y = lerp(ay, by, t), c0 = o.colors[(R() * o.colors.length) | 0], g = shade * (0.82 + 0.34 * R()); C.blade({ x, y, x1: clamp(x + Math.cos(a) * q, x0 + 1, x0 + w - 1), y1: clamp(y + Math.sin(a) * q, y0 + 1, y0 + h - 1), wide: Math.max(0.6, w * 0.0046), shape: (u) => (u < 0.7 ? 1 : (1 - u) / 0.3), paint: (u, s, c) => { const e = g * (0.88 + 0.22 * u) * (s > 0 ? 1.08 : 0.92); c[0] = c0[0] * e; c[1] = c0[1] * e; c[2] = c0[2] * e; } }); }
  }
}

// ---------------------------------------------------------------------------------------------------- what hangs, and what stands in a tuft
// A length of a willow's strand, hanging: a thin yellow-green twig, narrow leaves either side with their tips down.
function strand(C, cell, R, o) {
  const [x0, y0, w, h] = cell, cx = x0 + w * 0.5, n = o.leaves; C.stroke(cx, y0, cx, y0 + h, w * 0.016, w * 0.012, o.twig || [0.52, 0.48, 0.22], 0.01);
  const all = Array.from({ length: n }, (_, i) => ({ t: (i + 0.5 * R()) / n, side: i % 2 ? 1 : -1, z: R() })).sort((a, b) => a.z - b.z);
  for (const [i, q] of all.entries()) { const l = w * o.long * (0.8 + 0.35 * R()), y = y0 + h * q.t * 0.985, a = Math.PI / 2 - q.side * (0.42 + 0.34 * R()), x1 = clamp(cx + Math.cos(a) * l, x0 + 2, x0 + w - 2), y1 = Math.min(y0 + h - 1, y + Math.sin(a) * l), dim = 0.78 + 0.24 * i / n; C.shade((cx + x1) / 2, (y + y1) / 2 + l * 0.08, l * 0.36, 0.20); leaf(C, R, { x: cx, y, x1, y1, wide: l * o.wide, kind: o.kind || 'willow', color: o.color(R), stalk: 0.05, dim, bend: q.side * 0.08 }); }
}
// A bamboo's spray: a few long blades from the end of a wiry twig, falling open like fingers.
function fingers(C, cell, R, o) {
  const [x0, y0, w, h] = cell, fx = x0 + w * 0.5, fy = y0 + h * 0.995, tw = [0.46, 0.46, 0.22], hub = [[fx, y0 + h * 0.62]]; for (let i = 0; i < (o.hubs ?? 3) - 1; i++) hub.push([fx + (i % 2 ? 1 : -1) * w * (0.15 + 0.06 * R()), y0 + h * (0.70 - 0.20 * i)]);
  for (const b of hub) C.stroke(fx, fy, b[0], b[1], w * 0.007, w * 0.004, tw, (b[0] - fx) / w * 0.4); const all = []; for (const b of hub) for (let i = 0; i < o.leaves; i++) all.push({ b, a: UP + ((i + 0.5) / o.leaves - 0.5) * 3.3 + (R() - 0.5) * 0.35, z: R() }); all.sort((a, b) => a.z - b.z);
  for (const [i, q] of all.entries()) { const l = w * o.long * (0.72 + 0.4 * R()), x1 = clamp(q.b[0] + Math.cos(q.a) * l, x0 + 2, x0 + w - 2), y1 = clamp(q.b[1] + Math.sin(q.a) * l + l * 0.22, y0 + 2, y0 + h - 2); C.shade((q.b[0] + x1) / 2, (q.b[1] + y1) / 2 + l * 0.07, l * 0.4, 0.22); leaf(C, R, { x: q.b[0], y: q.b[1], x1, y1, wide: l * o.wide, kind: 'bamboo', color: o.color(R), stalk: 0.03, dim: 0.76 + 0.28 * i / all.length, bend: (R() - 0.5) * 0.3 }); }
}
// Wisteria: a raceme, hanging. Pea flowers in rings down a green stem, open and pale at the top, shut and deep at the tip.
function raceme(C, cell, R, o) {
  const [x0, y0, w, h] = cell, cx = x0 + w * 0.5, P = o.colors; C.stroke(cx, y0, cx, y0 + h * 0.985, w * 0.018, w * 0.006, [0.46, 0.52, 0.24]); const rows = o.rows, all = [];
  for (let i = 0; i < rows; i++) { const t = Math.pow((i + 0.5) / rows, 0.94), wide = w * 0.36 * Math.pow(1 - t, 0.62) + w * 0.05, y = y0 + h * (0.035 + 0.94 * t), n = t > 0.86 ? 2 : o.ring ?? 5; for (let k = 0; k < n; k++) { const s = n === 1 ? 0 : (k + 0.5) / n * 2 - 1; all.push({ x: cx + s * wide * (0.86 + 0.2 * R()), y: y + (R() - 0.3) * h * 0.018 + Math.abs(s) * h * 0.012, t, s, z: (1 - Math.abs(s)) * 0.7 + R() * 0.6 }); } }
  all.sort((a, b) => a.z - b.z);
  for (const [i, q] of all.entries()) {
    const open = 1 - smooth(0.55, 0.92, q.t), r = w * (0.060 + 0.085 * open) * (0.88 + 0.24 * R()), dim = 0.74 + 0.30 * i / all.length; C.stroke(cx, q.y - r * 0.5, q.x, q.y, w * 0.006, w * 0.004, [0.50, 0.50, 0.42]); C.shade(q.x, q.y + r * 0.4, r * 1.25, 0.24);
    if (open < 0.25) { C.blade({ x: q.x, y: q.y - r * 0.4, x1: q.x + q.s * r * 0.5, y1: q.y + r * 1.1, wide: r * 0.62, shape: (t) => Math.sin(Math.PI * Math.pow(t, 0.7)), paint: (t, s, c) => { const k = dim * (1.02 - 0.15 * s); c[0] = P.keel[0] * k; c[1] = P.keel[1] * k; c[2] = P.keel[2] * k; } }); continue; }
    // the standard, turned up and back like a sun-bonnet, with a yellow mark; two wings and the keel below it, darker
    const back = mixc(P.back, P.keel, smooth(0.25, 0.75, q.t) * 0.6), tilt = q.s * 0.7; C.blade({ x: q.x, y: q.y + r * 0.35, x1: q.x + Math.sin(tilt) * r * 0.9, y1: q.y - r * 1.15, wide: r * 1.02, shape: oval, paint: (t, s, c) => { const y = smooth(0.52, 0.20, t) * smooth(0.5, 0, Math.abs(s)), k = dim * (1.04 - 0.14 * Math.abs(s) - 0.12 * s + 0.04 * Math.cos(s * 14)); c[0] = lerp(back[0], 0.97, y * 0.8) * k; c[1] = lerp(back[1], 0.90, y * 0.8) * k; c[2] = lerp(back[2], 0.52, y * 0.8) * k; } });
    C.blade({ x: q.x, y: q.y - r * 0.10, x1: q.x + q.s * r * 0.30, y1: q.y + r * 1.15, wide: r * 0.52, shape: (t) => Math.pow(Math.sin(Math.PI * Math.pow(t, 0.62)), 0.8), paint: (t, s, c) => { const k = dim * (1.0 - 0.22 * Math.abs(s) - 0.08 * s); c[0] = P.wing[0] * k; c[1] = P.wing[1] * k; c[2] = P.wing[2] * k; } });
  }
}
// A fern's frond, standing: a stem with leaflets paired up it, each itself cut into small round lobes, longest a third of the way up.
function frond(C, cell, R, o) {
  const [x0, y0, w, h] = cell, cx = x0 + w * 0.5, n = o.pairs, stem = [0.40, 0.36, 0.16], at = (t) => y0 + h * (0.995 - 0.985 * t); C.stroke(cx, y0 + h * 0.998, cx, y0 + h * 0.01, w * 0.018, w * 0.004, stem);
  for (let i = 0; i < n; i++) for (const side of [-1, 1]) {
    const t = lerp(0.10, 0.985, Math.pow((i + 0.5) / n, 0.92)), l = w * 0.485 * (t < 0.34 ? 0.45 + 0.55 * smooth(0.06, 0.34, t) : Math.pow(1 - (t - 0.34) / 0.68, 0.85)), a = UP + side * lerp(1.42, 0.62, t), y = at(t) + (side > 0 ? h * 0.004 : 0), wide = Math.min(l * 0.15, h * 0.42 / n), col = o.color(R), lobes = Math.max(4, Math.round(l / (w * 0.036)));
    if (l < 2) continue; C.blade({ x: cx, y, x1: cx + Math.cos(a) * l, y1: y + Math.sin(a) * l, wide, bend: side * 0.05, shape: (q) => (0.35 + 0.65 * smooth(0, 0.08, q)) * Math.pow(1 - q, 0.42) * (l > 16 ? 0.50 + 0.50 * Math.sqrt(Math.abs(Math.sin(Math.PI * q * lobes))) : 0.9), paint: (q, s, c) => { const mid = 1 - smooth(0, 0.16, Math.abs(s)), k = (0.90 + 0.16 * q) * (s * side > 0 ? 0.92 : 1.08) * (0.94 + 0.12 * mid); c[0] = lerp(col[0], 0.62, mid * 0.22) * k; c[1] = lerp(col[1], 0.68, mid * 0.22) * k; c[2] = lerp(col[2], 0.28, mid * 0.22) * k; } });
  }
}

// A palm's frond: a stiff rib, and narrow leaflets close together along it, the longest in the middle, hanging a little from it
function palmFrond(C, cell, R, o) {
  const [x0, y0, w, h] = cell, cx = x0 + w * 0.5, n = o.pairs, at = (t) => y0 + h * (0.995 - 0.985 * t); C.stroke(cx, y0 + h * 0.998, cx, y0 + h * 0.02, w * 0.026, w * 0.006, [0.56, 0.55, 0.26]);
  for (let i = 0; i < n; i++) for (const side of [-1, 1]) { const t = lerp(0.12, 0.99, (i + 0.5 + (R() - 0.5) * 0.3) / n), l = w * 0.49 * (0.42 + 0.58 * Math.sin(Math.PI * Math.pow(t, 0.8) * 0.96 + 0.08)) * (0.92 + 0.12 * R()), a = UP + side * lerp(1.36, 0.42, t * t), y = at(t), col = o.color(R), dim = 0.86 + 0.2 * R(); if (l < 2) continue; C.blade({ x: cx, y, x1: cx + Math.cos(a) * l, y1: y + Math.sin(a) * l, wide: Math.max(1.1, h * 0.36 / n), bend: side * 0.07, shape: (q) => Math.pow(Math.sin(Math.PI * Math.min(1, 0.12 + q * 0.88)), 0.5), paint: (q, s, c) => { const k = dim * (s * side > 0 ? 0.88 : 1.10) * (0.92 + 0.14 * q); c[0] = col[0] * k; c[1] = col[1] * k; c[2] = col[2] * k; } }); }
}
// One great leaf: a pale rib, veins that leave it in pairs, the blade between them a little puffed, here and there torn along a vein
function blade(C, cell, R, o) {
  const [x0, y0, w, h] = cell, cx = x0 + w * 0.5, col = o.color(R), veins = 15, tears = Array.from({ length: 5 }, () => [0.25 + 0.65 * R(), R() < 0.5 ? -1 : 1, 0.45 + 0.4 * R()]);
  C.blade({ x: cx, y: y0 + h * 0.995, x1: cx, y1: y0 + h * 0.01, wide: w * 0.94, bend: 0.01, shape: (t) => (t < 0.12 ? 0.05 + 0.35 * smooth(0.03, 0.12, t) : Math.pow(Math.sin(Math.PI * clamp(0.13 + (t - 0.12) * 0.99, 0, 1)), 0.62)), paint: (t, s, c) => { const e = Math.abs(s), mid = 1 - smooth(0.0, 0.07, e), v = Math.abs(Math.sin((t * veins - e * 1.6) * Math.PI)), k = (0.80 + 0.26 * Math.pow(v, 0.5)) * (s > 0 ? 0.95 : 1.06) * (0.94 + 0.1 * t); let torn = 1; for (const [a, d, from] of tears) if (s * d > 0 && e > from && Math.abs(t - a - e * 0.10) < 0.007) torn = 0.35; c[0] = lerp(col[0], 0.62, mid * 0.8) * k * torn; c[1] = lerp(col[1], 0.70, mid * 0.8) * k * torn; c[2] = lerp(col[2], 0.34, mid * 0.8) * k * torn; } });
}

// ---------------------------------------------------------------------------------------------------- a sheet for each species and season
const clampc = (c, k, g = 1) => [clamp(c[0] * k * g, 0, 1), clamp(c[1] * k, 0, 1), clamp(c[2] * k, 0, 1)];
const pickOf = (list, j = 0.09) => (R) => clampc(list[(R() * list.length) | 0], 1 - j + 2 * j * R(), 1 + 0.08 * (R() - 0.5));
const GREENS = { spring: [[0.48, 0.60, 0.22], [0.56, 0.68, 0.28], [0.42, 0.56, 0.20]], summer: [[0.27, 0.43, 0.15], [0.33, 0.50, 0.18], [0.23, 0.38, 0.14]] };
const AUTUMN = { cherry: [[0.80, 0.36, 0.13], [0.86, 0.50, 0.16], [0.68, 0.22, 0.12], [0.88, 0.62, 0.22]], maple: [[0.80, 0.10, 0.07], [0.88, 0.20, 0.08], [0.68, 0.05, 0.08], [0.92, 0.36, 0.10], [0.76, 0.08, 0.10]], oak: [[0.66, 0.42, 0.16], [0.74, 0.48, 0.18], [0.56, 0.34, 0.14], [0.64, 0.50, 0.20]], birch: [[0.92, 0.72, 0.16], [0.95, 0.80, 0.24], [0.86, 0.62, 0.14]], willow: [[0.82, 0.72, 0.26], [0.74, 0.68, 0.26], [0.88, 0.78, 0.32]], azalea: [[0.62, 0.30, 0.16], [0.42, 0.40, 0.16]], wisteria: [[0.86, 0.76, 0.24], [0.78, 0.68, 0.22]], fern: [[0.74, 0.52, 0.20], [0.64, 0.42, 0.16]], reed: [[0.80, 0.68, 0.38], [0.72, 0.60, 0.34]], bamboo: [[0.52, 0.62, 0.24], [0.60, 0.66, 0.28]] };
const cols = (species, season) => pickOf(season === 'autumn' && AUTUMN[species] ? AUTUMN[species] : GREENS[season] || GREENS.summer);
const lone = (C, b, R, kind, col, wide) => { const [x, y, w, h] = b; leaf(C, R, { x: x + w / 2, y: y + h * 0.97, x1: x + w / 2, y1: y + h * 0.05, wide: w * wide * 0.86, kind, color: col(R), stalk: 0.12, bend: 0.04 }); };
// The end of a bough, for a tree seen from further off: several sprays on forking twigs, with air between them, so that it is not taken for one large leaf
const SPRAYS = [[0.33, 0.00, 0.37], [0.01, 0.10, 0.39], [0.63, 0.07, 0.36], [0.33, 0.30, 0.36], [0.00, 0.44, 0.35], [0.62, 0.37, 0.38], [0.17, 0.62, 0.32], [0.50, 0.64, 0.33]];
const sprays = (C, box, R, col, draw) => { const [x, y, w, h] = box; C.stroke(x + w / 2, y + h * 0.998, x + w * 0.48, y + h * 0.45, w * 0.010, w * 0.006, col, 0.05); for (const [u, v, k] of SPRAYS) C.stroke(x + w * 0.49, y + h * Math.min(0.97, v + k + 0.16), x + (u + k / 2) * w, y + (v + k * 0.8) * h, w * 0.006, w * 0.004, col, 0.08); for (const [u, v, k] of SPRAYS) { C.shade(x + (u + k * 0.52) * w, y + (v + k * 0.50) * h, k * w * 0.74, 0.46); draw([x + u * w, y + v * h, k * w, k * h], R); } };
const leafy = (o) => (C, box, season, R, id) => { const col = o.greens && season !== 'autumn' ? pickOf(o.greens[season] || o.greens.summer) : cols(id, season), q = { ...o, color: col, spots: season === 'autumn' ? 0.22 : 0 }; bough(C, box.a, R, q); bough(C, box.b, R, { ...q, arms: (o.arms ?? 5) - 1, angle: (o.angle ?? 0.85) * 1.12 }); sprays(C, box.mass, R, o.twig || [0.32, 0.26, 0.20], (b) => bough(C, b, R, { ...q, leaves: Math.round(o.leaves * 0.62), long: o.long * 1.18, arms: 5 })); lone(C, box.one, R, o.kind, col, o.lone ?? o.wide); };
const LILAC = { back: [0.80, 0.70, 0.93], wing: [0.56, 0.38, 0.80], keel: [0.42, 0.25, 0.66] }, AZALEA = { edge: [0.95, 0.36, 0.60], mid: [0.93, 0.30, 0.54], base: [0.80, 0.16, 0.40], eye: [0.60, 0.08, 0.26], thread: [0.96, 0.62, 0.74], grain: [0.40, 0.18, 0.22], calyx: [0.40, 0.42, 0.20], stem: [0.40, 0.42, 0.20] };
const NEEDLES = { blackpine: [[0.20, 0.33, 0.17], [0.24, 0.38, 0.19], [0.17, 0.29, 0.17], [0.30, 0.42, 0.20]], spruce: [[0.17, 0.29, 0.20], [0.20, 0.34, 0.22], [0.15, 0.25, 0.18], [0.24, 0.37, 0.23]] };

const SHEETS = {
  cherry(C, box, season, R) {
    if (season !== 'spring') return leafy({ leaves: 34, long: 0.22, wide: 0.24, arms: 7, kind: 'cherry', hang: 0.10, twig: [0.30, 0.20, 0.16] })(C, box, season, R, 'cherry');
    ball(C, box.a, R, CHERRY, { many: 40, size: 0.078, buds: 19, gap: 1.1 }); ball(C, box.b, R, CHERRY, { many: 34, size: 0.080, buds: 11, leaves: 3, gap: 1.15 }); 
    sprays(C, box.mass, R, [0.30, 0.22, 0.19], (b) => ball(C, b, R, CHERRY, { many: 15, size: 0.125, buds: 5, gap: 1.75 }));
    const [x, y, w] = box.one; petal(C, x + w * 0.25, y + w * 0.5, w * 0.42, CHERRY); blossom(C, R, { x: x + w * 0.74, y: y + w * 0.5, r: w * 0.225, face: 0.95, colors: CHERRY });
  },
  maple(C, box, season, R) {
    const red = season === 'autumn', col = red ? pickOf(AUTUMN.maple) : pickOf(season === 'spring' ? [[0.64, 0.68, 0.26], [0.74, 0.56, 0.26], [0.56, 0.66, 0.24]] : [[0.38, 0.55, 0.17], [0.46, 0.62, 0.21], [0.32, 0.49, 0.16]]), tip = (c) => (red ? mixc(c, [0.55, 0.03, 0.05], 0.4) : mixc(c, [0.62, 0.50, 0.20], 0.30)), vein = red ? [0.96, 0.50, 0.22] : [0.72, 0.76, 0.36], stalk = red ? [0.62, 0.14, 0.10] : [0.52, 0.34, 0.16];
    const put = (C2, R2, p, x1, y1, l, dim) => { const c = col(R2), a = Math.atan2(y1 - p[1], x1 - p[0]), mx = lerp(p[0], x1, 0.34), my = lerp(p[1], y1, 0.34); C2.stroke(p[0], p[1], mx, my, l * 0.014, l * 0.011, stalk); star(C2, R2, { x: mx, y: my, held: p, a, l: l * 0.66, color: c, tip: tip(c), vein, face: 0.70 + 0.30 * R2(), lie: R2() * 3, dim }); };
    const o = { leaves: 22, long: 0.30, arms: 6, put, twig: [0.32, 0.15, 0.12], open: 0.95 }; bough(C, box.a, R, o); bough(C, box.b, R, { ...o, leaves: 19, arms: 5 }); sprays(C, box.mass, R, o.twig, (b) => bough(C, b, R, { ...o, leaves: 13, long: 0.36, arms: 4 }));
    const [x, y, w] = box.one, c = col(R); star(C, R, { x: x + w / 2, y: y + w * 0.76, a: UP, l: w * 0.62, color: c, tip: tip(c), vein }); C.stroke(x + w / 2, y + w * 0.99, x + w / 2, y + w * 0.76, w * 0.012, w * 0.009, stalk);
  },
  oak: leafy({ leaves: 34, long: 0.24, arms: 7, wide: 0.29, kind: 'oak', stalk: 0.04, twig: [0.32, 0.26, 0.20], greens: { spring: [[0.46, 0.56, 0.20], [0.52, 0.60, 0.24]], summer: [[0.27, 0.42, 0.15], [0.33, 0.48, 0.18], [0.23, 0.36, 0.14]] } }),
  camphor: leafy({ leaves: 40, long: 0.20, arms: 7, wide: 0.27, kind: 'azalea', stalk: 0.16, angle: 0.9, twig: [0.40, 0.40, 0.18], greens: { spring: [[0.58, 0.60, 0.24], [0.62, 0.50, 0.26]], summer: [[0.26, 0.43, 0.15], [0.33, 0.50, 0.18], [0.22, 0.37, 0.14], [0.44, 0.55, 0.22]] } }),
  birch: leafy({ leaves: 58, long: 0.155, arms: 8, wide: 0.36, kind: 'birch', stalk: 0.24, hang: 0.30, angle: 0.75, twig: [0.26, 0.16, 0.13], greens: { spring: GREENS.spring, summer: [[0.40, 0.55, 0.19], [0.47, 0.62, 0.23], [0.34, 0.49, 0.18]] } }),
  blackpine(C, box, season, R) { const o = { needles: 110, colors: NEEDLES.blackpine, candle: true }; tuft(C, box.a, R, o); tuft(C, box.b, R, { ...o, needles: 95, fan: 3.5 }); const [x, y, w, h] = box.mass; for (const [u, v, s] of [[0.24, 0.02, 0.5], [0.02, 0.22, 0.5], [0.46, 0.20, 0.5], [0.24, 0.40, 0.56]]) tuft(C, [x + u * w, y + v * h, s * w, s * h], R, { ...o, needles: 60, candle: false }); tuft(C, box.one, R, { ...o, needles: 8 }); },
  spruce(C, box, season, R) { const o = { colors: NEEDLES.spruce }; feather(C, box.a, R, o); feather(C, box.b, R, { ...o, arms: 6 }); feather(C, box.mass, R, { ...o, fronds: 5, arms: 5, dense: 0.0080 }); feather(C, box.one, R, { ...o, arms: 2 }); },
  willow(C, box, season, R) { const col = pickOf(season === 'autumn' ? AUTUMN.willow : season === 'spring' ? [[0.62, 0.70, 0.26], [0.70, 0.76, 0.30]] : [[0.46, 0.57, 0.23], [0.53, 0.64, 0.27], [0.39, 0.50, 0.21]]), o = { leaves: 46, long: 0.52, wide: 0.085, color: col }; strand(C, box.a, R, o); strand(C, box.b, R, { ...o, leaves: 38 }); const [x, y, w, h] = box.mass; for (const u of [0.02, 0.35, 0.68, 0.18, 0.52]) strand(C, [x + u * w, y, w * 0.30, h], R, { ...o, leaves: 40, long: 0.5 }); lone(C, box.one, R, 'willow', col, 0.10); },
  bamboo(C, box, season, R) { const col = pickOf(season === 'spring' ? [[0.56, 0.68, 0.26]] : [[0.42, 0.58, 0.20], [0.50, 0.65, 0.24], [0.35, 0.50, 0.18], [0.60, 0.66, 0.28]]), o = { leaves: 7, long: 0.46, wide: 0.075, color: col }; fingers(C, box.a, R, o); fingers(C, box.b, R, { ...o, leaves: 6, hubs: 2 }); fingers(C, box.mass, R, { ...o, leaves: 9, long: 0.36, hubs: 6 }); lone(C, box.one, R, 'bamboo', col, 0.12); },
  wisteria(C, box, season, R) {      // (racemes in the columns; its leaves, a feather of eleven leaflets, in the mass; one flower by itself)
    if (season === 'spring') { raceme(C, box.a, R, { rows: 21, ring: 5, colors: LILAC }); raceme(C, box.b, R, { rows: 18, ring: 4, colors: { ...LILAC, back: [0.86, 0.77, 0.95] } }); } else { const c2 = cols('wisteria', season); for (const b of [box.a, box.b]) strand(C, b, R, { leaves: 26, long: 0.62, wide: 0.20, kind: 'cherry', color: c2, twig: [0.42, 0.42, 0.2] }); }
    const col = pickOf(season === 'autumn' ? AUTUMN.wisteria : season === 'spring' ? [[0.55, 0.64, 0.26], [0.62, 0.62, 0.28], [0.48, 0.60, 0.24]] : GREENS.summer); bough(C, box.mass, R, { leaves: 40, long: 0.22, wide: 0.19, kind: 'cherry', color: col, arms: 6, angle: 1.05, stalk: 0.04 }); raceme(C, box.one, R, { rows: 3, ring: 3, colors: LILAC });
  },
  palm(C, box, season, R) { const col = pickOf([[0.34, 0.50, 0.17], [0.40, 0.56, 0.20], [0.29, 0.44, 0.15]], 0.07), one = (b, pairs) => palmFrond(C, b, R, { pairs, color: col }); one(box.a, 40); one(box.b, 36); const [x, y, w, h] = box.mass; for (const u of [0, 0.5, 0.25]) one([x + u * w, y, w * 0.5, h], 26); one(box.one, 20); },
  broadleaf(C, box, season, R) { const col = pickOf([[0.24, 0.43, 0.13], [0.30, 0.50, 0.16], [0.20, 0.37, 0.12]], 0.06), one = (b) => blade(C, b, R, { color: col }); one(box.a); one(box.b); const [x, y, w, h] = box.mass; for (const u of [0, 0.5, 0.25]) one([x + u * w, y, w * 0.5, h]); one(box.one); },
  acacia(C, box, season, R) { SHEETS.birch(C, box, 'summer', R, 'birch'); },
  fern(C, box, season, R) { const col = pickOf(season === 'autumn' ? AUTUMN.fern : season === 'spring' ? [[0.50, 0.66, 0.24], [0.56, 0.72, 0.28]] : [[0.31, 0.50, 0.17], [0.37, 0.56, 0.20], [0.27, 0.44, 0.16]], 0.06); frond(C, box.a, R, { pairs: 26, color: col }); frond(C, box.b, R, { pairs: 23, color: col }); const [x, y, w, h] = box.mass; for (const u of [0, 0.5, 0.25]) frond(C, [x + u * w, y, w * 0.5, h], R, { pairs: 18, color: col }); frond(C, box.one, R, { pairs: 14, color: col }); },
  azalea(C, box, season, R) {
    const col = pickOf(season === 'autumn' ? AUTUMN.azalea : [[0.29, 0.42, 0.16], [0.35, 0.48, 0.19], [0.24, 0.36, 0.15]]), leafs = { leaves: 30, long: 0.17, wide: 0.27, kind: 'azalea', color: col, arms: 6, open: 0.7, stalk: 0.05 };
    if (season === 'spring') { bough(C, box.a, R, { ...leafs, leaves: 18 }); ball(C, box.a, R, AZALEA, { many: 17, size: 0.115, notch: 0.02, wide: 0.50, gap: 1.25 }); bough(C, box.b, R, { ...leafs, leaves: 26 }); ball(C, [box.b[0] + box.b[2] * 0.12, box.b[1] + box.b[3] * 0.06, box.b[2] * 0.76, box.b[3] * 0.80], R, AZALEA, { many: 8, size: 0.155, notch: 0.02, wide: 0.50, gap: 1.5 }); bough(C, box.mass, R, { ...leafs, leaves: 46, long: 0.11 }); ball(C, box.mass, R, AZALEA, { many: 40, size: 0.072, notch: 0.02, wide: 0.50, gap: 1.15 }); const [x, y, w] = box.one; blossom(C, R, { x: x + w / 2, y: y + w / 2, r: w * 0.45, colors: AZALEA, notch: 0.02, wide: 0.50 }); }
    else { bough(C, box.a, R, leafs); bough(C, box.b, R, { ...leafs, arms: 5 }); bough(C, box.mass, R, { ...leafs, leaves: 80, long: 0.10, arms: 9 }); lone(C, box.one, R, 'azalea', col, 0.27); }
  },
  // a reed: its blade in the first column, its plume in the second
  reed(C, box, season, R) {
    const dry = season === 'autumn' || season === 'winter', col = pickOf(dry ? AUTUMN.reed : [[0.45, 0.57, 0.26], [0.52, 0.63, 0.30], [0.40, 0.52, 0.24]]); { const [x, y, w, h] = box.a, c0 = col(R); C.blade({ x: x + w / 2, y: y + h * 0.998, x1: x + w / 2, y1: y + h * 0.004, wide: w * 0.47, shape: (t) => Math.pow(clamp(t / 0.05, 0, 1), 0.5) * Math.pow(1 - t, 0.55), paint: (t, s, c) => { const mid = 1 - smooth(0, 0.10, Math.abs(s)), l = 0.94 + 0.07 * Math.cos(s * 24) + (s > 0 ? 0.05 : -0.05) + 0.10 * mid; c[0] = lerp(c0[0], 0.80, smooth(0.72, 1, t) * 0.6) * l; c[1] = lerp(c0[1], 0.70, smooth(0.72, 1, t) * 0.5) * l; c[2] = lerp(c0[2], 0.40, smooth(0.72, 1, t) * 0.4) * l; } }); }
    // a plume is the top of its stalk: loose branches, most of them to the side the wind goes, each hung with fine spikelets. tall: how much of the cell it takes
    const plume = (b, tall) => {
      const [x, y, w, h] = b, cx = x + w * 0.40, P = dry ? [[0.88, 0.80, 0.66], [0.78, 0.69, 0.54], [0.94, 0.88, 0.76]] : [[0.66, 0.53, 0.45], [0.75, 0.63, 0.50], [0.56, 0.43, 0.40]], foot = y + h * (0.05 + tall), top = y + h * 0.05 + w * 0.10, T = foot - top, at = (t) => [cx + w * 0.16 * t * t, foot - T * t], thin = Math.max(0.5, w * 0.008);
      C.stroke(cx, y + h * 0.998, cx, foot, w * 0.030, w * 0.020, [0.60, 0.57, 0.33], 0.004); C.stroke(cx, foot, ...at(1), w * 0.020, thin, P[1], -0.05);
      for (let i = 0; i < 30; i++) {
        const t = Math.pow((i + R()) / 30, 0.9) * 0.94, side = R() < 0.74 ? 1 : -1, L = w * (side > 0 ? 0.50 : 0.32) * Math.pow(Math.sin(Math.PI * (0.16 + 0.76 * (1 - t))), 0.7) * (0.7 + 0.5 * R()), p = at(t), rise = L * (0.55 + 0.6 * R()), e = [clamp(p[0] + side * L, x + 2, x + w - 2), Math.max(y + 2, p[1] - rise)], c0 = P[(R() * 3) | 0], k = 0.82 + 0.28 * R(), col2 = [c0[0] * k, c0[1] * k, c0[2] * k], bow = side * -0.20; C.stroke(p[0], p[1], e[0], e[1], thin, thin * 0.8, col2, bow);
        for (let j = 0; j < 9; j++) { const u = 0.18 + 0.82 * (j + R()) / 9, q = bow * 4 * u * (1 - u), dx = e[0] - p[0], dy = e[1] - p[1], sx = p[0] + dx * u - dy * q, sy = p[1] + dy * u + dx * q, a = Math.atan2(dy, dx) + (R() - 0.5) * 1.3 + side * 0.35, l = w * (0.075 + 0.05 * R()), g = 0.86 + 0.3 * R(); C.stroke(sx, sy, clamp(sx + Math.cos(a) * l, x + 1, x + w - 1), clamp(sy + Math.sin(a) * l, y + 1, y + h - 1), thin * 1.3, thin * 0.7, [col2[0] * g, col2[1] * g, col2[2] * g], 0.1); }
      }
    };
    plume(box.b, 0.21); const [x, y, w, h] = box.mass; for (const u of [0.0, 0.25, 0.5, 0.75]) { C.within([x + u * w, y, w * 0.25, h]); if (u === 0.25) plume([x + u * w, y, w * 0.25, h], 0.4); else { const c0 = col(R); C.blade({ x: x + (u + 0.125) * w, y: y + h, x1: x + (u + 0.05 + 0.15 * R()) * w, y1: y + h * 0.02, wide: w * 0.05, bend: (R() - 0.5) * 0.1, shape: (t) => Math.pow(1 - t, 0.5), paint: twigPaint(c0) }); } } C.within(box.one); plume(box.one, 0.5);
  },
};
SHEETS.winter = SHEETS.cherry;      // (the bare tree of the shelf, should somebody ask it for leaves)
const LOW = { a: [0, 0, 0.5, 0.28], b: [0.5, 0, 1, 0.28], mass: [0, 0.28, 0.5, 0.78], one: [0.5, 0.28, 1, 0.56] };      // (a pine's tufts are wider than they are high)
export const LAYOUT = { blackpine: LOW, willow: COLUMNS, wisteria: COLUMNS, fern: COLUMNS, reed: COLUMNS, palm: COLUMNS, broadleaf: COLUMNS };
// one petal lying by itself
function petal(C, x, y, r, P) { C.each(x - r, y - r, x + r, y + r, (px, py, c) => { const t = (y + r * 0.62 - py) / (r * 1.24), s = px - x; if (t < 0 || t > 1) return 0; const hw = r * 0.42 * PETAL(t), tip = 1 - 0.12 * Math.max(0, 1 - Math.abs(s) / (r * 0.13)), k = Math.min(hw - Math.abs(s), (tip - t) * r) + 0.5; if (k <= 0) return 0; const q = mixc(mixc(P.base, P.mid, smooth(0.02, 0.32, t)), P.edge, smooth(0.3, 0.9, t)), g = 1.01 - 0.06 * s / (hw + 1) - 0.02 * Math.cos(s / r * 46); c[0] = Math.min(1, q[0] * g); c[1] = Math.min(1, q[1] * g); c[2] = Math.min(1, q[2] * g); return Math.min(1, k); }); }

const kept = new Map();
export function leafage(species, season, size = 1024, o = {}) {
  const key = `${species}|${season}|${size}|${o.seed ?? 1}`; let P = kept.get(key); if (P) return P; const draw = SHEETS[species]; if (!draw) return null;
  const cells = leafage.cells(species, season), C = canvas(size, size), box = {}, inner = {}, m = Math.max(2, Math.round(size / 200)); for (const k in cells) { const c = cells[k], b = box[k] = [Math.round(c[0] * size), Math.round(c[1] * size), Math.round((c[2] - c[0]) * size), Math.round((c[3] - c[1]) * size)]; inner[k] = [b[0] + m, b[1] + m, b[2] - 2 * m, b[3] - m]; }
  const bare = season === 'winter' && TWIGS[species];
  // each cell is painted inside a margin, so that what is seen small never borrows from its neighbour. (Asking for a cell sets the painter to keep to it)
  const within = new Proxy(inner, { get: (t, k) => { if (box[k]) C.within([box[k][0] + 1, box[k][1] + 1, box[k][2] - 2, box[k][3] - 1]); return t[k]; } });
  const R = stream(o.seed ?? 1, species.length * 31 + species.charCodeAt(0), season.length, 71);
  if (bare) { const q = { color: bare, least: size / 1500, bud: mixc(bare, [0.55, 0.30, 0.20], 0.5), angle: species === 'maple' ? 0.72 : species === 'birch' ? 0.50 : 0.62 }; barren(C, within.a, R, q); barren(C, within.b, R, { ...q, angle: q.angle * 1.15 }); barren(C, within.mass, R, { ...q, depth: 3, thick: 0.006, angle: q.angle * 1.05 }); barren(C, within.one, R, { ...q, depth: 1 }); } else draw(C, within, season, R, species); { const [x, y, w, h] = box.one, col = TWIGS[species] || BARE[species] || [0.36, 0.27, 0.21], x0 = x + SWATCH[0] * w, x1 = x + SWATCH[2] * w; C.within(box.one).each(x0, y + SWATCH[1] * h, x1, y + SWATCH[3] * h, (px, py, c) => { const s = (px - x0) / (x1 - x0) * 2 - 1, k = (1.10 - 0.42 * s * s) * (0.92 + 0.16 * ((Math.sin(py * 0.9) + 1) / 2)); c[0] = col[0] * k; c[1] = col[1] * k; c[2] = col[2] * k; return 1; }); }
  P = { ...cutout(C, Object.values(box), { veil: !!bare }), cells, size, wrap: false, veil: !!bare, quiver: size >= 512 ? quiver(C, Object.values(box), 256) : null }; kept.set(key, P); if (kept.size > 24) kept.delete(kept.keys().next().value); return P;
}

// where one petal lies by itself on the sheet (what falls is a petal, not the whole flower beside it)
const PETAL_AT = { cherry: [0, 0.22, 0.5, 0.76], wisteria: [0.34, 0.06, 0.66, 0.38] };
leafage.petal = (species, season) => { const c = leafage.cells(species, season).one, p = (season === 'spring' && PETAL_AT[species]) || [0.064, 0, 1, 1], w = c[2] - c[0], h = c[3] - c[1]; return [c[0] + p[0] * w, c[1] + p[1] * h, c[0] + p[2] * w, c[1] + p[3] * h]; };
// a swatch of plain twig in a corner of the same cell, for the finest shoots (foliage.js ribbons)
const SWATCH = [0.010, 0.80, 0.054, 0.99], BARE = { spruce: [0.44, 0.31, 0.21], blackpine: [0.40, 0.29, 0.21], bamboo: [0.52, 0.53, 0.25], azalea: [0.40, 0.33, 0.25] };
leafage.twig = (species, season) => { const c = leafage.cells(species, season).one, w = c[2] - c[0], h = c[3] - c[1]; return [c[0] + 0.018 * w, c[1] + 0.83 * h, c[0] + 0.046 * w, c[1] + 0.97 * h]; };
// how much of each cell is leaf: what a card of one stands for in cards of another (told by a small painting of the sheet, made once)
const covers = new Map(); leafage.cover = (species, season) => { const key = species + '|' + season; let c = covers.get(key); if (!c) { const P = leafage(species, season, 256); if (!P) return { a: 0.3, b: 0.3, mass: 0.3 }; c = {}; Object.keys(P.cells).forEach((k, i) => { c[k] = Math.max(0.02, P.share[i]); }); covers.set(key, c); } return c; };
leafage.cells = (species, season) => (season === 'winter' && TWIGS[species] ? QUARTERS : LAYOUT[species] || QUARTERS);

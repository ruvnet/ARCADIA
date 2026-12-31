// The bodies of the smaller company: fry, butterflies, dragonflies, ducks, frogs, a heron. Each is a mesh of a few hundred triangles at most (hide.js), and a
// pose: a few numbers that say how it holds itself just now, turned into bones. No drawing here (render/herd.js), and no will (others.js).
//
//   BODIES.duck -> { mesh(variant), bones, pose(M, o, s) }      s: { x, y, z, yaw, pitch, roll, size, ... and what its own kind asks for }
// All face +z, and are one long (the heron: one high); y = 0 is the water's line for a duck, the ground for a frog and a heron, the middle for what flies and swims.
import { Hide, B12 } from './hide.js';

const TAU = Math.PI * 2, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t), sm = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
// a skin over ovals strung along a line: rows of { c: [x, y, z], w, h, bone, tip }: half width, half height; n sides. paint(k, a) -> colour (a: 0 the back, 1 the belly)
function hull(h, rows, n, paint, o = {}) {
  const R = rows.map((r, k) => { const prev = rows[Math.max(0, k - 1)].c, next = rows[Math.min(rows.length - 1, k + 1)].c; let d = next.map((v, i) => v - prev[i]); const l = Math.hypot(...d) || 1; d = d.map((v) => v / l); const up0 = r.up || o.up || [0, 1, 0]; let side = [up0[1] * d[2] - up0[2] * d[1], up0[2] * d[0] - up0[0] * d[2], up0[0] * d[1] - up0[1] * d[0]]; const m = Math.hypot(...side) || 1; side = side.map((v) => v / m); const up = [d[1] * side[2] - d[2] * side[1], d[2] * side[0] - d[0] * side[2], d[0] * side[1] - d[1] * side[0]];
    const row = []; for (let i = 0; i <= n; i++) { const a = i / n * TAU, s = Math.sin(a), c = Math.cos(a), hh = c < 0 && r.low != null ? r.low : r.h; row.push(h.at([0, 1, 2].map((q) => r.c[q] + side[q] * s * r.w + up[q] * c * hh), [0, 0], r.bone || [0, 0, 0], 0, paint(k, Math.abs(a > Math.PI ? TAU - a : a) / Math.PI, s))); } return row; });
  // both ends are closed
  for (const [k, g] of [[0, 1], [rows.length - 1, -1]]) { const r = rows[k], ring = R[k]; if (Math.max(r.w, r.h) < 0.004) continue; const m = h.at(r.c, [0, 0], r.bone || [0, 0, 0], 0, paint(k, 0.5, 0)); for (let i = 1; i <= n; i++) if ((o.turn ?? -1) * g > 0) h.tri(m, ring[i], ring[i - 1]); else h.tri(m, ring[i - 1], ring[i]); }
  return h.loft(R, o.turn ?? -1);
}
const frame = (M, o, s, k) => { const cy = Math.cos(s.yaw || 0), sy = Math.sin(s.yaw || 0), cp = Math.cos(s.pitch || 0), sp = Math.sin(s.pitch || 0), cr = Math.cos(s.roll || 0), sr = Math.sin(s.roll || 0), f = [sy * cp, sp, cy * cp], r0 = [cy, 0, -sy], u0 = [-sy * sp, cp, -cy * sp], r = r0.map((v, i) => v * cr + u0[i] * sr), u = u0.map((v, i) => v * cr - r0[i] * sr); B12.set(M, o, r, u, f, [s.x, s.y, s.z], [0, 0, 0], k); }, T = new Float32Array(12);
const hang = (M, o, child, parent, at, rx, ry, rz) => { B12.hinge(T, 0, at, rx, ry, rz, 1); B12.mul(M, o + child * 12, M, o + parent * 12, T, 0); };

// ------------------------------------------------------------------------------------------------ fry: a sliver of silver, three bones
const fry = {
  bones: 3, mesh() { const h = new Hide(), back = [0.1, 0.11, 0.07], side = [0.55, 0.6, 0.58], belly = [0.8, 0.82, 0.78]; hull(h, [[0.5, 0.012, 0.014], [0.36, 0.055, 0.075], [0.1, 0.066, 0.1], [-0.2, 0.042, 0.066], [-0.42, 0.014, 0.03]].map(([z, w, y]) => ({ c: [0, 0, z], w, h: y, bone: z > 0.05 ? [0, 0, 0] : z > -0.3 ? [0, 1, 0.6] : [1, 2, 0.5] })), 6, (k, a) => (a < 0.3 ? back : a < 0.62 ? side : belly)); const c = [0.42, 0.45, 0.4], a = h.at([0, 0, -0.4], [0, 0], [2, 2, 0], 0, c), b = h.at([0, 0.09, -0.58], [0, 0], [2, 2, 0], 0, c), d = h.at([0, -0.09, -0.58], [0, 0], [2, 2, 0], 0, c), e = h.at([0, 0, -0.52], [0, 0], [2, 2, 0], 0, c); h.tri(a, b, e).tri(a, e, b).tri(a, e, d).tri(a, d, e); return h.done(); },
  pose(M, o, s) { frame(M, o, s, s.size); const a = s.amp ?? 0.4; hang(M, o, 1, 0, [0, 0, 0], 0, Math.sin(s.beat) * a * 0.5 + (s.bend || 0), 0); hang(M, o, 2, 1, [0, 0, -0.3], 0, Math.sin(s.beat - 1.1) * a + (s.bend || 0), 0); },
};

// ------------------------------------------------------------------------------------------------ butterflies: two wings to a side, hinged at the back; a pattern in white and dark that takes any colour
const butterfly = {
  bones: 3, mesh() {
    const h = new Hide(), dark = [0.03, 0.025, 0.025]; hull(h, [[0.2, 0.012, 0.012], [0.14, 0.024, 0.026], [0.04, 0.026, 0.03], [-0.12, 0.018, 0.02], [-0.26, 0.008, 0.008]].map(([z, w, y]) => ({ c: [0, 0, z], w, h: y })), 5, () => [0.05, 0.04, 0.035]);
    for (const s of [1, -1]) { h.tri(h.at([0, 0.01, 0.19], [0, 0], [0, 0, 0], 0, dark), h.at([s * 0.05, 0.05, 0.34], [0, 0], [0, 0, 0], 0, dark), h.at([s * 0.008, 0.012, 0.2], [0, 0], [0, 0, 0], 0, dark));
      // each wing a fan of rings: the root, the middle, inside the edge, the edge
      const wing = (root, edge, spot) => { const mid = (k) => edge.map((p) => root.map((v, i) => v + (p[i] - v) * k)), ring = (pts, c) => pts.map((p, i) => h.at([p[0] * s, p[1], p[2]], [0, 0], [s > 0 ? 1 : 2, 0, 0], 1, typeof c === 'function' ? c(i) : c)), r0 = h.at([root[0] * s, root[1], root[2]], [0, 0], [s > 0 ? 1 : 2, 0, 0], 1, [0.55, 0.55, 0.55]), r1 = ring(mid(0.45), [0.92, 0.92, 0.92]), r2 = ring(mid(0.8), (i) => (spot === i ? dark : [1, 1, 1])), r3 = ring(mid(0.9), dark), r4 = ring(edge, (i) => (i % 2 ? dark : [0.6, 0.6, 0.6])); for (let i = 1; i < r1.length; i++) h.tri(r0, r1[i - 1], r1[i]); for (const [a, b] of [[r1, r2], [r2, r3], [r3, r4]]) for (let i = 1; i < a.length; i++) h.quad(a[i - 1], b[i - 1], b[i], a[i]); };
      wing([0.015, 0.012, 0.1], [[0.2, 0.012, 0.33], [0.4, 0.012, 0.4], [0.5, 0.012, 0.35], [0.47, 0.012, 0.18], [0.4, 0.012, 0.05], [0.2, 0.012, -0.01]], 2); wing([0.015, 0.01, 0.02], [[0.24, 0.008, 0.02], [0.37, 0.008, -0.04], [0.38, 0.008, -0.17], [0.28, 0.008, -0.29], [0.13, 0.008, -0.28], [0.04, 0.008, -0.14]], 1); }
    return h.done(); },
  pose(M, o, s) { frame(M, o, s, s.size); const a = s.wing; hang(M, o, 1, 0, [0.012, 0.012, 0], 0, 0, a); hang(M, o, 2, 0, [-0.012, 0.012, 0], 0, 0, -a); },
};

// ------------------------------------------------------------------------------------------------ dragonflies: a needle with a round head and four clear wings
const dragonfly = {
  bones: 5, mesh() {
    const h = new Hide(), eye = [0.12, 0.05, 0.03]; hull(h, [[0.34, 0.02, 0.02], [0.3, 0.05, 0.045], [0.18, 0.052, 0.062], [0.08, 0.03, 0.034], [-0.1, 0.017, 0.018], [-0.5, 0.013, 0.014], [-0.64, 0.02, 0.012], [-0.68, 0.006, 0.006]].map(([z, w, y]) => ({ c: [0, 0, z], w, h: y })), 6, (k, a) => (k > 3 && k % 2 ? [0.25, 0.25, 0.25] : a < 0.55 ? [1, 1, 1] : [0.45, 0.45, 0.45])); for (const s of [1, -1]) h.egg([s * 0.038, 0.012, 0.335], [0.036, 0.036, 0.034], [0, 0, 0], [0, 0], eye, 3, 6);
    [[1, 0.2, 0.62, 0.085], [-1, 0.2, 0.62, 0.085], [1, 0.12, 0.58, 0.11], [-1, 0.12, 0.58, 0.11]].forEach(([s, z, long, wide], i) => { const a = [], b = []; for (const [u, w] of [[0.03, 0.25], [0.3, 0.75], [0.65, 1], [0.92, 0.8], [1, 0.3]]) { const back = (i > 1 ? -0.09 : 0.05) * u, vein = u > 0.85 ? [0.25, 0.2, 0.18] : [0.75, 0.82, 0.86]; a.push(h.at([s * u * long, 0.05, z + back + 0.012], [0, 0], [i + 1, 0, 0], 1, vein)); b.push(h.at([s * u * long, 0.05, z + back - wide * w], [0, 0], [i + 1, 0, 0], 1, [0.8, 0.88, 0.92])); } for (let k = 1; k < a.length; k++) h.quad(a[k - 1], a[k], b[k], b[k - 1]); }); return h.done(); },
  pose(M, o, s) { frame(M, o, s, s.size); for (let i = 0; i < 4; i++) { const g = i % 2 ? -1 : 1, z = i > 1 ? 0.12 : 0.2; hang(M, o, i + 1, 0, [g * 0.03, 0.05, z], 0, 0, g * (s.wing[i > 1 ? 1 : 0] ?? 0)); } },
};

// ------------------------------------------------------------------------------------------------ ducks: a boat, a neck of two bones, a head. Drake or hen
const DUCK = { drake: { back: [0.3, 0.27, 0.24], side: [0.56, 0.55, 0.52], belly: [0.62, 0.61, 0.58], breast: [0.13, 0.055, 0.035], stern: [0.018, 0.018, 0.02], tail: [0.75, 0.74, 0.7], wing: [0.24, 0.2, 0.17], neck: [0.013, 0.1, 0.05], ring: [0.85, 0.85, 0.82], bill: [0.55, 0.48, 0.08] }, hen: { back: [0.15, 0.1, 0.06], side: [0.32, 0.22, 0.13], belly: [0.42, 0.33, 0.22], breast: [0.27, 0.17, 0.09], stern: [0.24, 0.16, 0.09], tail: [0.48, 0.39, 0.28], wing: [0.2, 0.14, 0.08], neck: [0.31, 0.22, 0.13], ring: [0.31, 0.22, 0.13], bill: [0.38, 0.24, 0.07] } };
const duck = {
  bones: 4, mesh(variant = 'drake') {
    const C = DUCK[variant] || DUCK.drake, h = new Hide(), rows = [[0.4, 0.035, 0.06, 0.05, 0.04], [0.34, 0.1, 0.13, 0.12, 0.05], [0.2, 0.165, 0.155, 0.15, 0.05], [0.0, 0.19, 0.16, 0.15, 0.05], [-0.18, 0.17, 0.145, 0.12, 0.055], [-0.33, 0.115, 0.1, 0.07, 0.075], [-0.44, 0.06, 0.045, 0.028, 0.1], [-0.54, 0.028, 0.012, 0.01, 0.125]];
    const speck = (x, y) => 0.82 + 0.36 * (((Math.sin(x * 127.1 + y * 311.7) * 43758.5) % 1 + 1) % 1); hull(h, rows.map(([z, w, up, low, y]) => ({ c: [0, y, z], w, h: up, low })), 12, (k, a, s) => { const c = k < 2 ? C.breast : k > 6 ? C.tail : k > 4 ? C.stern : a < 0.36 ? C.back : a < 0.7 ? C.side : C.belly; return variant === 'hen' ? c.map((v) => v * speck(k, Math.round(s * 7))) : c; });
    // folded wings lie over the sides, with the blue bar at their hinder edge
    for (const s of [1, -1]) { const P = (z, y, x, c) => h.at([s * x, y, z], [0, 0], [0, 0, 0], 0, c), up = [[0.2, 0.17, 0.12], [0.0, 0.21, 0.125], [-0.2, 0.195, 0.1], [-0.42, 0.155, 0.04]], lo = [[0.19, 0.09, 0.175], [0.0, 0.08, 0.2], [-0.2, 0.1, 0.176], [-0.4, 0.135, 0.075]], a = up.map(([z, y, x]) => P(z, y, x, C.back)), b = lo.map(([z, y, x], i) => P(z, y, x, i === 2 ? [0.05, 0.09, 0.34] : C.wing)); for (let i = 1; i < 4; i++) if (s > 0) h.quad(a[i - 1], b[i - 1], b[i], a[i]); else h.quad(a[i - 1], a[i], b[i], b[i - 1]); }
    const N = [[[0, 0.11, 0.3], 0.075, 0.07, [0, 0, 0]], [[0, 0.2, 0.36], 0.056, 0.056, [0, 1, 0.6]], [[0, 0.28, 0.375], 0.045, 0.046, [1, 2, 0.4]], [[0, 0.355, 0.38], 0.046, 0.05, [2, 3, 0.5]]]; hull(h, N.map(([c, w, y, bone]) => ({ c, w, h: y, bone, up: [0, 0, -1] })), 9, (k) => (k === 0 ? C.breast : k === 1 ? C.ring : C.neck), { turn: -1 });
    h.egg([0, 0.41, 0.405], [0.055, 0.058, 0.075], [3, 3, 0], [0, 0], C.neck, 6, 10); for (const s of [1, -1]) h.egg([s * 0.047, 0.425, 0.432], [0.011, 0.012, 0.012], [3, 3, 0], [0, 0], [0.012, 0.01, 0.01], 3, 5);
    hull(h, [[0.455, 0.026, 0.03, 0.4], [0.5, 0.027, 0.017, 0.388], [0.55, 0.031, 0.01, 0.38], [0.575, 0.018, 0.004, 0.378]].map(([z, w, y, at]) => ({ c: [0, at, z], w, h: y, bone: [3, 3, 0] })), 8, () => C.bill); return h.done(); },
  // neck: how far it is stretched forward and down (0 upright, 1 to the water), turn: the head's to the side
  pose(M, o, s) { frame(M, o, s, s.size); const n = s.neck || 0, t = s.turn || 0; hang(M, o, 1, 0, [0, 0.12, 0.3], n * 0.75, t * 0.3, 0); hang(M, o, 2, 1, [0, 0.22, 0.36], n * 0.5 - (s.tuck || 0) * 0.5, t * 0.35, 0); hang(M, o, 3, 2, [0, 0.36, 0.38], n * 0.15 + (s.nod || 0) - n * 0.4, t * 0.5, 0); },
};

// ------------------------------------------------------------------------------------------------ frogs: sat, or stretched in a leap
const frog = {
  bones: 7, mesh() {
    const h = new Hide(), back = [0.1, 0.19, 0.04], side = [0.17, 0.25, 0.07], belly = [0.6, 0.6, 0.42], dark = [0.04, 0.07, 0.02], skin = (k, a, s) => (a < 0.42 ? (Math.sin(k * 5.1 + Math.round(s * 4) * 2.3) > 0.55 ? dark : back) : a < 0.66 ? side : belly);
    hull(h, [[0.5, 0.05, 0.03, 0.2], [0.42, 0.17, 0.08, 0.215], [0.24, 0.235, 0.14, 0.225], [0.0, 0.25, 0.17, 0.21], [-0.24, 0.21, 0.15, 0.165], [-0.42, 0.11, 0.09, 0.12], [-0.5, 0.03, 0.03, 0.1]].map(([z, w, y, at]) => ({ c: [0, at, z], w, h: y, low: y * 0.85 })), 10, skin); for (const s of [1, -1]) { h.egg([s * 0.145, 0.33, 0.27], [0.062, 0.062, 0.066], [0, 0, 0], [0, 0], (a) => (a < 0.2 ? back : [0.45, 0.3, 0.05]), 4, 7); h.egg([s * 0.185, 0.335, 0.285], [0.03, 0.026, 0.04], [0, 0, 0], [0, 0], [0.012, 0.01, 0.01], 3, 5); }
    h.egg([0, 0.13, 0.3], [0.13, 0.09, 0.14], [6, 6, 0], [0, 0], belly, 4, 8);
    [1, -1].forEach((s, i) => { const th = 1 + i * 2, sh = th + 1, leg = (pts, bone, n, c) => hull(h, pts.map(([x, y, z, r]) => ({ c: [s * x, y, z], w: r, h: r, bone })), n, c), tone = (k, a) => (a < 0.5 ? (k % 2 ? dark : back) : side); leg([[0.12, 0.16, -0.3, 0.085], [0.24, 0.17, -0.16, 0.085], [0.33, 0.13, 0.02, 0.05]], [th, th, 0], 6, tone); leg([[0.33, 0.12, 0.03, 0.045], [0.32, 0.09, -0.16, 0.045], [0.27, 0.05, -0.32, 0.025]], [sh, sh, 0], 6, tone); leg([[0.27, 0.035, -0.32, 0.022], [0.34, 0.015, -0.16, 0.05], [0.38, 0.006, 0.0, 0.004]], [sh, sh, 0], 5, tone); leg([[0.18, 0.15, 0.26, 0.045], [0.25, 0.08, 0.3, 0.032], [0.27, 0.01, 0.38, 0.03], [0.28, 0.004, 0.45, 0.003]], [5, 5, 0], 5, tone); }); return h.done(); },
  // leap: 0 sat, 1 stretched out; puff: the throat
  pose(M, o, s) { frame(M, o, s, s.size); const l = s.leap || 0, p = 1 + (s.puff || 0) * 0.35; [1, -1].forEach((g, i) => { const th = 1 + i * 2; hang(M, o, th, 0, [g * 0.12, 0.16, -0.3], -l * 0.35, g * l * 2.2, 0); hang(M, o, th + 1, th, [g * 0.33, 0.125, 0.025], 0, -g * l * 2.6, 0); }); hang(M, o, 5, 0, [0, 0.15, 0.26], l * 0.9, 0, 0); B12.hinge(T, 0, [0, 0.16, 0.28], 0, 0, 0, p); B12.mul(M, o + 72, M, o, T, 0); },
};

// ------------------------------------------------------------------------------------------------ the grey heron: one high as it stands at ease; six bones of neck, two to a leg
const NECK = [[0.47, 0.13], [0.55, 0.185], [0.62, 0.155], [0.69, 0.115], [0.76, 0.115], [0.83, 0.15], [0.885, 0.2]], HIP = [0.045, 0.42, -0.02], KNEE = 0.235;
const heron = {
  bones: 12, neck: NECK, hip: HIP, knee: KNEE, mesh() {
    const h = new Hide(), grey = [0.33, 0.36, 0.41], pale = [0.72, 0.72, 0.7], white = [0.86, 0.86, 0.84], ink = [0.02, 0.022, 0.03], leg = [0.24, 0.2, 0.12], bill = [0.62, 0.46, 0.12];
    hull(h, [[0.17, 0.02, 0.03, 0.47], [0.13, 0.055, 0.07, 0.46], [0.03, 0.082, 0.092, 0.45], [-0.09, 0.075, 0.08, 0.43], [-0.2, 0.045, 0.05, 0.395], [-0.29, 0.02, 0.02, 0.365], [-0.33, 0.006, 0.006, 0.35]].map(([z, w, y, at]) => ({ c: [0, at, z], w, h: y })), 10, (k, a) => (a < 0.62 ? (k > 3 && a > 0.4 ? ink : grey) : pale));
    hull(h, NECK.map(([y, z], k) => ({ c: [0, y, z], w: [0.034, 0.026, 0.021, 0.019, 0.018, 0.019, 0.02][k], h: [0.034, 0.028, 0.022, 0.02, 0.019, 0.02, 0.02][k], bone: k === 0 ? [0, 1, 0.3] : [k, Math.min(6, k + 1), 0.35], up: [0, 0.2, -1] })), 8, (k, a, s) => (a > 0.8 && Math.abs(s) < 0.5 && k % 2 ? ink : a > 0.6 ? white : [0.55, 0.57, 0.6]));
    h.egg([0, 0.9, 0.225], [0.023, 0.024, 0.045], [6, 6, 0], [0, 0], (a) => (a < 0.25 ? ink : white), 5, 8); for (const s of [1, -1]) h.egg([s * 0.02, 0.905, 0.245], [0.005, 0.006, 0.006], [6, 6, 0], [0, 0], [0.75, 0.6, 0.1], 3, 5); hull(h, [[0.262, 0.011, 0.012], [0.32, 0.007, 0.008], [0.4, 0.001, 0.0015]].map(([z, w, y]) => ({ c: [0, 0.897, z], w, h: y, bone: [6, 6, 0] })), 6, () => bill);
    { const a = h.at([0, 0.922, 0.205], [0, 0], [6, 6, 0], 0, ink), b = h.at([0.006, 0.915, 0.19], [0, 0], [6, 6, 0], 0, ink), c = h.at([0, 0.88, 0.06], [0, 0], [6, 6, 0], 0, ink); h.tri(a, b, c).tri(a, c, b); }      // (the plume)
    [1, -1].forEach((s, i) => { const u = 7 + i * 2, l = u + 1, x = HIP[0] * s; hull(h, [[0.42, 0.024], [0.36, 0.013], [KNEE, 0.009]].map(([y, r], k) => ({ c: [x, y, HIP[2]], w: r, h: r, bone: [u, u, 0], up: [0, 0, 1] })), 6, (k) => (k ? leg : pale)); hull(h, [[KNEE + 0.004, 0.0105], [0.1, 0.0065], [0.012, 0.0075]].map(([y, r]) => ({ c: [x, y, HIP[2]], w: r, h: r, bone: [l, l, 0], up: [0, 0, 1] })), 5, () => leg); for (const a of [-0.5, 0, 0.5, 3.1]) hull(h, [[0, 0.006], [a > 2 ? 0.035 : 0.075, 0.002]].map(([d, r]) => ({ c: [x + Math.sin(a) * d, 0.006, HIP[2] + Math.cos(a) * d], w: r, h: r, bone: [l, l, 0] })), 4, () => leg); }); return h.done(); },
  // neck: 0 drawn into its S, 1 stretched out ahead and down; look: to the side; lift: [left, right] 0 to 1, how far each foot is off the ground, step: [.., ..] how far ahead it is
  pose(M, o, s) { frame(M, o, s, s.size); const n = s.neck || 0, a = s.look || 0, F = [0.5, 0.75, 0.55, 0.1, -0.35, -0.55]; for (let k = 1; k <= 6; k++) { const [y, z] = NECK[k - 1]; hang(M, o, k, k === 1 ? 0 : k - 1, [0, y, z], n * F[k - 1] + (k === 6 ? (s.nod || 0) - n * 0.3 : 0), a * 0.18, 0); }
    [0, 1].forEach((i) => { const u = 7 + i * 2, g = i ? -1 : 1, up = s.lift?.[i] || 0, go = s.step?.[i] || 0, bend = up * 1.25; hang(M, o, u, 0, [HIP[0] * g, HIP[1], HIP[2]], -go * 1.3 - bend * 0.9 - (s.pitch || 0) * -1, 0, 0); hang(M, o, u + 1, u, [HIP[0] * g, KNEE, HIP[2]], bend * 1.7, 0, 0); }); B12.mul(M, o + 11 * 12, M, o, ID, 0); },
};
const ID = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0]);

export const BODIES = { fry, butterfly, dragonfly, duck, frog, heron };
export { mix, sm, hull, frame, hang };      // (hull, frame, hang: for those who live in the sea, sea.js)

// Lifted from Kawabe (js/props.js) by tools/pipeline/lift_hamlet.py: Kawabe's own code, unchanged but for its imports. Do not edit here.
// Meshes for the adventure: the wayfarer, the Keeper, the still things, shrines, props and effects.
// Everything here is built from the same mesh builder as the village (see geo.js).
import { M, rng } from '../math.js';
import { MB } from '../mesh.js';

export const GLOW = -1.25;                       // attribute: self-lit, in the vertex colour
const STONE = -4, WOOD = -3, TILE = -6;
const mul = (c, k) => [c[0] * k, c[1] * k, c[2] * k];
const rx = (x, y, z, a) => { const m = M.ident(), c = Math.cos(a), s = Math.sin(a); m[5] = c; m[6] = s; m[9] = -s; m[10] = c; m[12] = x; m[13] = y; m[14] = z; return m; };
const rz = (x, y, z, a) => { const m = M.ident(), c = Math.cos(a), s = Math.sin(a); m[0] = c; m[1] = s; m[4] = -s; m[5] = c; m[12] = x; m[13] = y; m[14] = z; return m; };
// both faces of every triangle, for meshes drawn through the blended (back-culled) pass
function two(m) {
  const d = m.data, n = d.length, out = new Float32Array(n * 2); out.set(d);
  for (let t = 0; t < n; t += 30) for (let k = 0; k < 3; k++) { const src = t + [0, 2, 1][k] * 10, dst = n + t + k * 10; for (let q = 0; q < 10; q++) out[dst + q] = d[src + q]; out[dst + 3] *= -1; out[dst + 4] *= -1; out[dst + 5] *= -1; }
  return { data: out, count: m.count * 2, cum: [m.count * 2], stages: [0] };
}
// a surface of revolution about the Y axis, smooth-shaded. prof is [[radius, y], ...] from bottom to top.
function lathe(mb, prof, n, col, attr = 0) {
  const C = (y) => typeof col === 'function' ? col(y) : col;
  for (let k = 0; k < prof.length - 1; k++) {
    const [r0, y0] = prof[k], [r1, y1] = prof[k + 1], dr = r1 - r0, dy = y1 - y0, l = Math.hypot(dr, dy) || 1, ny = -dr / l, nr = dy / l;
    for (let i = 0; i < n; i++) {
      const a0 = i / n * 6.2832, a1 = (i + 1) / n * 6.2832, c0 = Math.cos(a0), s0 = Math.sin(a0), c1 = Math.cos(a1), s1 = Math.sin(a1);
      const A = [r0 * c0, y0, r0 * s0], B = [r1 * c0, y1, r1 * s0], Cc = [r1 * c1, y1, r1 * s1], D = [r0 * c1, y0, r0 * s1], n0 = [nr * c0, ny, nr * s0], n1 = [nr * c1, ny, nr * s1];
      mb.raw(A, n0, C(y0), attr); mb.raw(B, n0, C(y1), attr); mb.raw(Cc, n1, C(y1), attr);
      mb.raw(A, n0, C(y0), attr); mb.raw(Cc, n1, C(y1), attr); mb.raw(D, n1, C(y0), attr);
    }
  }
}

// the wayfarer, the Keeper and the Still One are people: see people.js
export { buildHero, buildKeeper, buildStillOne } from '../figure/people.js';

// ---------------------------------------------------------------- the still things
export function buildWisp() {                                           // a cold light in a cracked grey shell
  const mb = new MB(), R = rng(5);
  mb.ball(0, 0, 0, 0.23, 0.25, 0.23, [0.34, 0.50, 0.78], GLOW, 5, 8);
  for (const s of [-1, 1]) mb.ball(s * 0.085, 0.03, 0.19, 0.032, 0.05, 0.03, [0.03, 0.04, 0.08], 0, 3, 6);
  for (let k = 0; k < 3; k++) { mb.push(M.trs(0, 0, 0, k * 2.094 + 0.3)); mb.blob(0.27, 0.02, 0, 0.075, 0.25, 0.19, [0.31, 0.30, 0.37], R, 0.22, 0.12); mb.pop(); }
  for (let k = 1; k <= 3; k++) { const r = 0.115 - k * 0.026; mb.ball(0, -0.2 - k * 0.19, -0.05 * k, r, r, r, [0.28, 0.42, 0.66], GLOW, 3, 6); }
  return mb.finish();
}
export function buildHopper() {                                         // a stillstone: a boulder that has learned to jump
  const mb = new MB(), R = rng(21), st = [0.47, 0.47, 0.45], dk = [0.33, 0.34, 0.34];
  mb.stone(0, 0.34, 0, 0.46, 0.34, 0.52, st, R, 0.16);
  mb.stone(0, 0.57, -0.12, 0.34, 0.15, 0.36, dk, R, 0.2);
  for (const sx of [-1, 1]) {
    mb.stone(sx * 0.36, 0.12, 0.27, 0.16, 0.12, 0.2, dk, R, 0.15); mb.stone(sx * 0.38, 0.14, -0.3, 0.18, 0.14, 0.22, dk, R, 0.15);
    mb.ball(sx * 0.17, 0.46, 0.41, 0.06, 0.042, 0.035, [1.4, 0.78, 0.2], GLOW, 3, 6);
  }
  mb.leaves([0, 0.76, -0.12], 0.17, 14, [[0.30, 0.42, 0.20], [0.40, 0.50, 0.24]], R, 0.3, { len: 0.2, wid: 0.05 });
  return mb.finish();
}
const BELL = [[1.40, 0.0], [1.50, 0.06], [1.50, 0.22], [1.36, 0.34], [1.31, 0.9], [1.35, 0.95], [1.35, 1.03], [1.30, 1.08], [1.28, 1.7], [1.24, 2.0], [1.27, 2.04], [1.27, 2.1], [1.20, 2.16], [1.02, 2.55], [0.70, 2.82], [0.30, 2.95], [0.0, 2.98]];
export function buildBell(gold) {                                       // the Year Bell: stone-skinned while the Hush wears it, bronze once it is freed
  const mb = new MB(), att = gold ? 0 : STONE;
  const col = gold ? (y) => { const k = 0.82 + 0.25 * Math.sin(y * 2.1 + 0.4) ** 2; return [0.80 * k, 0.56 * k, 0.22 * k]; } : (y) => { const k = 0.9 + 0.12 * Math.sin(y * 3.0); return [0.30 * k, 0.31 * k, 0.34 * k]; };
  lathe(mb, BELL, 22, col, att);
  mb.sw = att; mb.cyl(0, 0.02, 0, 1.36, 1.36, 0.02, 18, gold ? [0.10, 0.07, 0.04] : [0.03, 0.03, 0.05]); mb.sw = 0;     // the dark of the mouth
  const st = gold ? [0.86, 0.62, 0.26] : [0.24, 0.25, 0.28];
  for (let k = 0; k < 14; k++) { const a = k / 14 * 6.2832; for (const y of [1.3, 1.5]) mb.ball(Math.cos(a) * 1.3, y, Math.sin(a) * 1.3, 0.075, 0.075, 0.075, st, att, 3, 6); }
  for (const sx of [-1, 1]) mb.limb([sx * 0.34, 2.9, 0], [sx * 0.16, 3.32, 0], 0.11, 0.10, st, 7, att, att);     // the crown loop
  mb.limb([-0.18, 3.32, 0], [0.18, 3.32, 0], 0.10, 0.10, st, 7, att, att);
  return mb.finish();
}
export function buildBellCracks() {                                     // one lit slit that looks at you, then cracks that spread as it is hurt
  const mb = new MB(), R = rng(9), col = [1.25, 0.85, 1.7];
  mb.ball(0, 1.42, 1.3, 0.11, 0.46, 0.05, [1.5, 1.2, 1.9], GLOW, 4, 6);
  const rAt = (y) => { for (let k = 0; k < BELL.length - 1; k++) if (y <= BELL[k + 1][1]) { const t = (y - BELL[k][1]) / (BELL[k + 1][1] - BELL[k][1] || 1); return BELL[k][0] + (BELL[k + 1][0] - BELL[k][0]) * t; } return 0.3; };
  for (let c = 0; c < 9; c++) {
    mb.part(1 + c, 0);
    let a = c * 0.698 + R() * 0.3 + 0.5, y = 0.3 + R() * 0.3; const top = 1.2 + R() * 1.3;
    while (y < top) {
      const y2 = y + 0.16 + R() * 0.2, a2 = a + (R() - 0.5) * 0.34, r0 = rAt(y) + 0.02, r1 = rAt(y2) + 0.02, w = 0.028;
      const P = (aa, r, yy, d) => [Math.cos(aa + d / r) * r, yy, Math.sin(aa + d / r) * r], nn = [Math.cos(a), 0, Math.sin(a)];
      for (const v of [P(a, r0, y, -w), P(a, r0, y, w), P(a2, r1, y2, w), P(a, r0, y, -w), P(a2, r1, y2, w), P(a2, r1, y2, -w)]) mb.raw(v, nn, col, GLOW);
      y = y2; a = a2;
    }
  }
  return mb.finish();
}

// ---------------------------------------------------------------- shrines and what stands around them
export const ACCENT = { spring: [1.0, 0.60, 0.74], summer: [0.48, 0.92, 0.52], autumn: [1.0, 0.60, 0.20], winter: [0.62, 0.84, 1.0] };
export function buildShrine(accent) {                                   // a small wayside shrine behind its gate, with banners in its season's colour
  const mb = new MB(); mb.ao = 0.3;
  const st = [0.52, 0.52, 0.49], sd = [0.40, 0.41, 0.39], wd = [0.38, 0.28, 0.20], dk = [0.22, 0.17, 0.13], red = [0.66, 0.22, 0.15], roof = [0.27, 0.29, 0.31], white = [0.92, 0.90, 0.84], brass = [0.80, 0.62, 0.26];
  mb.sw = STONE; mb.box(0, -0.5, 0, 3.0, 1.48, 3.0, sd, st); mb.box(0, 0.30, -0.1, 2.3, 0.14, 2.2, st); mb.box(0, -0.5, 1.78, 1.4, 1.24, 0.56, sd, st); mb.box(0, 0.74, -0.2, 0.82, 0.74, 0.82, st);
  mb.sw = WOOD; mb.box(0, 1.15, -0.2, 1.34, 0.09, 1.34, dk); mb.box(0, 1.62, -0.25, 1.0, 0.86, 0.9, wd);
  for (const sx of [-1, 1]) { mb.box(sx * 0.23, 1.60, 0.215, 0.40, 0.72, 0.03, dk); mb.box(sx * 0.78, 1.22, 0.62, 0.09, 1.72, 0.09, red); }
  mb.box(0, 2.04, 0.62, 1.74, 0.09, 0.11, red); mb.box(0, 0.50, 0.80, 0.62, 0.26, 0.34, dk);
  mb.sw = TILE; mb.push(M.trs(0, 0, -0.1, 0)); mb.gable(-1.02, 1.02, 2.05, 2.1, 0.62, 0.08, roof, dk); mb.pop();
  mb.sw = WOOD; mb.box(0, 2.72, -0.1, 2.2, 0.1, 0.13, dk);
  mb.sw = 0; mb.box(0, 1.94, 0.63, 1.5, 0.05, 0.06, white); for (const x of [-0.5, -0.17, 0.17, 0.5]) mb.box(x, 1.82, 0.64, 0.07, 0.2, 0.012, white);
  mb.cyl(0, 1.66, 0.64, 0.095, 0.04, 0.15, 8, brass); mb.box(0, 1.86, 0.64, 0.015, 0.12, 0.015, dk);
  const tz = 3.0;                                                       // the gate
  mb.sw = STONE; for (const sx of [-1, 1]) mb.box(sx * 1.15, -0.5, tz, 0.36, 1.4, 0.36, sd);
  mb.sw = WOOD; for (const sx of [-1, 1]) { mb.cyl(sx * 1.15, 0.18, tz, 0.12, 0.10, 2.56, 8, red); mb.box(sx * 1.66, 2.93, tz, 0.24, 0.13, 0.27, dk); }
  mb.box(0, 2.84, tz, 3.25, 0.16, 0.27, dk); mb.box(0, 2.70, tz, 2.95, 0.12, 0.2, red); mb.box(0, 2.26, tz, 2.75, 0.13, 0.13, red);
  mb.sw = 0; mb.box(0, 2.48, tz, 0.28, 0.32, 0.07, accent);
  for (const sx of [-1, 1]) { mb.sw = WOOD; mb.box(sx * 1.8, 0.85, 1.2, 0.05, 3.7, 0.05, dk); mb.box(sx * 1.8, 2.6, 1.38, 0.04, 0.04, 0.44, dk); mb.sw = 0.3; mb.box(sx * 1.8, 1.86, 1.4, 0.025, 1.4, 0.36, accent); }
  mb.sw = 0;
  return mb.finish();
}
export function buildShrineGlow(accent) {                               // what shows once a shrine's voice is awake
  const mb = new MB(), c = mul(accent, 1.5);
  mb.sw = GLOW; mb.box(0, 1.60, 0.235, 0.06, 0.68, 0.02, c); mb.box(0, 2.48, 3.04, 0.2, 0.24, 0.02, c); mb.sw = 0;
  mb.ball(0, 3.35, -0.1, 0.17, 0.17, 0.17, c, GLOW, 4, 8);
  for (let k = 0; k < 6; k++) { const a = k / 6 * 6.2832; mb.ball(Math.cos(a) * 0.42, 3.35 + Math.sin(a * 2) * 0.08, -0.1 + Math.sin(a) * 0.42, 0.04, 0.04, 0.04, c, GLOW, 2, 5); }
  return mb.finish();
}
export function buildToro() {                                           // a stone lantern with an open fire box
  const mb = new MB(); mb.ao = 0.3; const st = [0.52, 0.52, 0.49], sd = [0.40, 0.41, 0.39];
  mb.sw = STONE; mb.box(0, -0.3, 0, 0.8, 1.04, 0.8, sd); mb.cyl(0, 0.22, 0, 0.17, 0.14, 0.9, 8, st); mb.box(0, 1.17, 0, 0.66, 0.1, 0.66, sd);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) mb.box(sx * 0.21, 1.42, sz * 0.21, 0.07, 0.4, 0.07, st);
  mb.frustum(0, 1.62, 0, 0.98, 0.98, 0.16, 0.16, 0.36, sd); mb.box(0, 2.04, 0, 0.14, 0.14, 0.14, st); mb.sw = 0;
  return mb.finish();
}
export function buildBrazier() {                                        // an iron fire bowl on three legs
  const mb = new MB(), ir = [0.16, 0.15, 0.16];
  for (let k = 0; k < 3; k++) { const a = k * 2.094 + 0.5; mb.limb([Math.cos(a) * 0.36, 0, Math.sin(a) * 0.36], [Math.cos(a) * 0.16, 0.78, Math.sin(a) * 0.16], 0.035, 0.03, ir, 5); }
  lathe(mb, [[0.10, 0.70], [0.30, 0.80], [0.42, 0.98], [0.44, 1.02], [0.36, 1.0], [0.0, 0.92]], 12, ir);
  mb.ball(0, 0.96, 0, 0.30, 0.07, 0.30, [0.20, 0.07, 0.05], 0, 3, 8);
  return mb.finish();
}
export function buildFlame() {
  const mb = new MB();
  mb.ball(0, 0.0, 0, 0.12, 0.2, 0.12, [1.6, 0.85, 0.25], GLOW, 4, 7); mb.ball(0, -0.04, 0, 0.07, 0.11, 0.07, [1.8, 1.6, 0.9], GLOW, 3, 6); mb.ball(0.03, 0.2, 0.02, 0.05, 0.12, 0.05, [1.5, 0.6, 0.15], GLOW, 3, 5);
  return mb.finish();
}
export function buildThorn() {                                          // hush-thorn: a tangle that shrinks from light
  const mb = new MB(), R = rng(17), c = [0.19, 0.14, 0.24];
  for (let k = 0; k < 9; k++) {
    const x0 = (R() - 0.5) * 2.6, x1 = (R() - 0.5) * 2.6, z0 = (R() - 0.5) * 0.9, z1 = (R() - 0.5) * 0.9, hgt = 1.0 + R() * 1.1; let prev = null;
    for (let s = 0; s <= 7; s++) {
      const t = s / 7, p = [x0 + (x1 - x0) * t + Math.sin(t * 9 + k) * 0.12, Math.sin(t * 3.1416) * hgt + 0.02, z0 + (z1 - z0) * t + Math.cos(t * 7 + k) * 0.12];
      if (prev) { mb.limb(prev, p, 0.065, 0.055, c, 5); if (s % 2) { const d = [(R() - 0.5) * 0.5, 0.15 + R() * 0.2, (R() - 0.5) * 0.5]; mb.limb(p, [p[0] + d[0], p[1] + d[1], p[2] + d[2]], 0.04, 0.0, mul(c, 0.8), 4); } }
      prev = p;
    }
  }
  for (let k = 0; k < 6; k++) mb.ball((R() - 0.5) * 2.2, 0.5 + R() * 1.0, (R() - 0.5) * 0.7, 0.05, 0.05, 0.05, [0.9, 0.45, 1.3], GLOW, 2, 5);
  return mb.finish();
}
export function buildGlass(n = 9, spread = 1.5) {                       // hush-glass: stillness grown into crystal
  const mb = new MB(), R = rng(41);
  for (let k = 0; k < n; k++) {
    const a = R() * 6.28, d = Math.sqrt(R()) * spread, h = 1.2 + R() * 2.4 - d * 0.5, r = 0.2 + R() * 0.22, c = [0.50 + R() * 0.12, 0.47 + R() * 0.08, 0.72 + R() * 0.1];
    mb.push(M.mul(M.trs(Math.cos(a) * d, 0, Math.sin(a) * d, a), rz(0, 0, 0, 0.1 + d * 0.22 * (R() + 0.3))));
    mb.cyl(0, -0.2, 0, r, r * 0.8, h, 6, c); mb.cyl(0, h - 0.2, 0, r * 0.8, 0.0, r * 2.2, 6, mul(c, 1.25));
    mb.pop();
  }
  return two(mb.finish());
}
export function buildChime(n) {                                         // a standing stone that keeps one note
  const mb = new MB(), R = rng(60 + n);
  mb.stone(0, 0.78, 0, 0.42, 0.86, 0.30, [0.50, 0.50, 0.48], R, 0.1); mb.stone(0.3, 0.14, 0.2, 0.3, 0.16, 0.26, [0.40, 0.41, 0.39], R, 0.2); mb.stone(-0.32, 0.12, -0.15, 0.26, 0.14, 0.3, [0.42, 0.42, 0.40], R, 0.2);
  return mb.finish();
}
export function buildChimeGlow() {                                      // its mark; tinted per stone
  const mb = new MB(), c = [1.1, 1.1, 1.1];
  mb.sw = GLOW; mb.box(0, 0.95, 0.31, 0.07, 0.62, 0.02, c); mb.box(0, 1.02, 0.315, 0.34, 0.07, 0.02, c); mb.box(0, 0.95, -0.31, 0.07, 0.62, 0.02, c); mb.sw = 0;
  const y = 2.1, r = 0.16, P = [[r, y, 0], [0, y, r], [-r, y, 0], [0, y, -r]], T = [0, y + 0.26, 0], B = [0, y - 0.26, 0];
  for (let k = 0; k < 4; k++) { const a = P[k], b = P[(k + 1) % 4]; mb.raw(a, [0, 1, 0], c, GLOW); mb.raw(T, [0, 1, 0], c, GLOW); mb.raw(b, [0, 1, 0], c, GLOW); mb.raw(a, [0, -1, 0], c, GLOW); mb.raw(b, [0, -1, 0], c, GLOW); mb.raw(B, [0, -1, 0], c, GLOW); }
  return mb.finish();
}
export function buildKnot() {                                           // a hush-knot: a clenched fist of thorn
  const mb = new MB(), R = rng(13), c = [0.20, 0.15, 0.25];
  mb.blob(0, 0.46, 0, 0.42, 0.40, 0.42, c, R, 0.2, 0.15);
  for (let k = 0; k < 12; k++) { const u = R() * 2 - 1, a = R() * 6.28, q = Math.sqrt(1 - u * u), d = [q * Math.cos(a), Math.abs(u) * 0.8 + 0.1, q * Math.sin(a)]; mb.limb([d[0] * 0.3, 0.46 + d[1] * 0.3, d[2] * 0.3], [d[0] * 0.74, 0.46 + d[1] * 0.7, d[2] * 0.74], 0.07, 0.0, mul(c, 0.8), 4); }
  for (let k = 0; k < 4; k++) { const a = k * 1.57 + 0.4; mb.limb([Math.cos(a) * 0.3, 0.1, Math.sin(a) * 0.3], [Math.cos(a) * 0.85, 0.03, Math.sin(a) * 0.85], 0.06, 0.02, c, 4); }
  for (let k = 0; k < 4; k++) { const a = k * 1.57 + 1.1; mb.ball(Math.cos(a) * 0.36, 0.56, Math.sin(a) * 0.36, 0.06, 0.06, 0.06, [0.9, 0.45, 1.3], GLOW, 2, 5); }
  return mb.finish();
}
export function buildCoin() {                                           // a mon: a round coin with a square hole
  const mb = new MB(), g = [0.66, 0.47, 0.11];
  mb.sw = GLOW; mb.push(rx(0, 0, 0, 1.5708)); mb.cyl(0, -0.02, 0, 0.15, 0.15, 0.04, 10, g); mb.cyl(0, 0.02, 0, 0.15, 0.15, -0.04, 10, g); mb.pop(); mb.sw = 0;
  mb.box(0, 0, 0, 0.085, 0.085, 0.05, [0.12, 0.08, 0.03]);
  return mb.finish();
}
export function buildBlossom() {                                        // a fallen blossom that mends the wayfarer
  const mb = new MB();
  for (let k = 0; k < 5; k++) { const a = k / 5 * 6.2832; mb.ball(Math.cos(a) * 0.105, 0, Math.sin(a) * 0.105, 0.09, 0.03, 0.075, [0.74, 0.27, 0.40], GLOW, 3, 6); }
  mb.ball(0, 0.018, 0, 0.045, 0.04, 0.045, [0.72, 0.56, 0.16], GLOW, 3, 6);
  return mb.finish();
}
export function buildPearl() {
  const mb = new MB();
  mb.ball(0, 0, 0, 0.14, 0.14, 0.14, [0.33, 0.43, 0.57], GLOW, 5, 8);
  mb.ball(-0.045, 0.055, 0.09, 0.04, 0.03, 0.02, [0.95, 0.98, 1.0], GLOW, 3, 5);                              // a catchlight
  for (let k = 0; k < 8; k++) { const a = k / 8 * 6.2832; mb.ball(Math.cos(a) * 0.26, 0, Math.sin(a) * 0.26, 0.02, 0.02, 0.02, [0.42, 0.52, 0.66], GLOW, 2, 5); }
  return mb.finish();
}
export function buildTarget() {                                         // a straw mark on a post, for the archery wager; it faces +z
  const mb = new MB(), straw = [0.78, 0.66, 0.38];
  mb.box(0, 0.6, -0.06, 0.09, 1.2, 0.09, [0.42, 0.32, 0.22]); mb.ball(0, 1.25, 0, 0.46, 0.46, 0.10, straw, 0, 5, 12);
  mb.ball(0, 1.25, 0.055, 0.30, 0.30, 0.07, [0.93, 0.90, 0.82], 0, 4, 12); mb.ball(0, 1.25, 0.10, 0.14, 0.14, 0.05, [0.74, 0.20, 0.16], 0, 4, 10);
  return mb.finish();
}
export function buildArrow() {                                          // an arrow in flight, pointing along +z
  const mb = new MB();
  mb.limb([0, 0, -0.42], [0, 0, 0.36], 0.012, 0.012, [0.62, 0.48, 0.30], 5); mb.limb([0, 0, 0.36], [0, 0, 0.50], 0.022, 0.002, [0.78, 0.80, 0.86], 5);
  for (const a of [0, 2.094, 4.189]) { const c = Math.cos(a) * 0.045, s = Math.sin(a) * 0.045; mb.quad([0, 0, -0.42], [c, s, -0.44], [c, s, -0.30], [0, 0, -0.26], [0.95, 0.93, 0.88]); mb.quad([0, 0, -0.26], [c, s, -0.30], [c, s, -0.44], [0, 0, -0.42], [0.95, 0.93, 0.88]); }
  return mb.finish();
}
export function buildStar() {                                           // a thrown star: four points of dark steel, flat, spinning about its middle
  const mb = new MB(), c = [0.62, 0.66, 0.74], d = [0.30, 0.32, 0.38];
  for (let k = 0; k < 4; k++) { const a = k * 1.5708, b = a + 0.7854, p = [Math.sin(a) * 0.2, 0, Math.cos(a) * 0.2], q0 = [Math.sin(b) * 0.07, 0, Math.cos(b) * 0.07], q1 = [Math.sin(a - 0.7854) * 0.07, 0, Math.cos(a - 0.7854) * 0.07];
    mb.tri(p, q0, [0, 0.025, 0], c); mb.tri(p, [0, 0.025, 0], q1, c); mb.tri(p, [0, -0.025, 0], q0, d); mb.tri(p, q1, [0, -0.025, 0], d); }
  return mb.finish();
}
export function buildPot() {                                            // a fire pot: fired clay the size of two fists, its fuse alight
  const mb = new MB();
  mb.ball(0, 0, 0, 0.16, 0.14, 0.16, [0.46, 0.30, 0.22], 0, 5, 8); mb.cyl(0, 0.1, 0, 0.07, 0.06, 0.06, 7, [0.36, 0.24, 0.18]); mb.limb([0, 0.15, 0], [0.05, 0.27, 0.02], 0.012, 0.01, [0.75, 0.68, 0.5], 4);
  mb.ball(0.05, 0.29, 0.02, 0.04, 0.04, 0.04, [2.0, 1.1, 0.3], GLOW, 3, 6);
  return mb.finish();
}
export function buildShard() {                                          // a hush shard: a sliver of grey glass with a cold core
  const mb = new MB(), r = 0.085, top = [0, 0.2, 0], bot = [0, -0.16, 0], P = [[r, 0.02, 0], [0, -0.01, r * 0.8], [-r, 0.03, 0], [0, 0, -r * 0.8]];
  for (let k = 0; k < 4; k++) {
    const a = P[k], b = P[(k + 1) % 4];
    for (const [A, B, C] of [[a, top, b], [b, bot, a]]) { const u = [B[0] - A[0], B[1] - A[1], B[2] - A[2]], v = [C[0] - A[0], C[1] - A[1], C[2] - A[2]], n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...n) || 1, s = n[0] * A[0] + n[1] * (A[1] - 0.02) + n[2] * A[2] < 0 ? -1 : 1, nn = [n[0] / l * s, n[1] / l * s, n[2] / l * s], c = k % 2 ? [0.50, 0.50, 0.62] : [0.62, 0.62, 0.74]; mb.raw(A, nn, c, 0); mb.raw(B, nn, c, 0); mb.raw(C, nn, c, 0); }
  }
  mb.ball(0, 0.02, 0, 0.03, 0.05, 0.03, [0.55, 0.7, 1.0], GLOW, 3, 5);
  return mb.finish();
}
export function buildSign() {                                           // a carpenter's mark where a bridge could stand
  const mb = new MB(); mb.ao = 0.2; const wd = [0.42, 0.32, 0.22];
  mb.sw = WOOD; mb.box(0, 0.75, 0, 0.1, 1.5, 0.1, wd); mb.box(0, 1.32, 0.03, 0.95, 0.5, 0.06, [0.56, 0.45, 0.31]); mb.sw = 0;
  mb.box(0, 1.27, 0.065, 0.6, 0.05, 0.012, [0.2, 0.15, 0.1]); for (const x of [-0.26, 0, 0.26]) mb.box(x, 1.2, 0.065, 0.04, 0.16, 0.012, [0.2, 0.15, 0.1]);
  mb.box(0, 1.42, 0.065, 0.66, 0.035, 0.012, [0.2, 0.15, 0.1]);
  return mb.finish();
}
export function buildWaymark() {                                        // where the far road leaves the valley: a tall post on a stone foot, two finger boards, a pennant and a lamp
  const mb = new MB(); mb.ao = 0.2; const wd = [0.42, 0.32, 0.22], pale = [0.80, 0.74, 0.60], ink = [0.2, 0.15, 0.1], red = [0.74, 0.20, 0.15];
  mb.sw = STONE; mb.box(0, 0.12, 0, 0.62, 0.24, 0.56, [0.50, 0.50, 0.47]); mb.box(0.04, 0.33, -0.02, 0.42, 0.2, 0.4, [0.56, 0.55, 0.51]);
  mb.sw = WOOD; mb.box(0, 1.45, 0, 0.13, 2.9, 0.13, wd); mb.box(0, 2.93, 0, 0.26, 0.06, 0.26, [0.30, 0.23, 0.17]);
  mb.box(0.37, 2.42, 0.02, 0.86, 0.22, 0.05, pale); mb.box(-0.31, 2.08, -0.02, 0.74, 0.2, 0.05, [0.60, 0.50, 0.36]); mb.box(0, 2.66, 0.3, 0.05, 0.05, 0.62, wd); mb.box(-0.2, 1.92, 0, 0.42, 0.045, 0.045, wd);
  mb.sw = 0; mb.box(0.37, 2.42, 0.05, 0.6, 0.04, 0.012, ink); mb.box(0.37, 2.42, -0.01, 0.6, 0.04, 0.012, ink); mb.box(-0.31, 2.08, 0.01, 0.5, 0.04, 0.012, ink); mb.box(-0.31, 2.08, -0.05, 0.5, 0.04, 0.012, ink);
  mb.box(0, 2.38, 0.5, 0.02, 0.5, 0.36, red); mb.box(0, 2.15, 0.5, 0.024, 0.05, 0.38, [0.92, 0.86, 0.74]);
  mb.box(-0.38, 1.74, 0, 0.2, 0.26, 0.2, [1.5, 1.05, 0.5]); mb.box(-0.38, 1.89, 0, 0.24, 0.04, 0.24, [0.30, 0.23, 0.17]); mb.box(-0.38, 1.6, 0, 0.24, 0.04, 0.24, [0.30, 0.23, 0.17]);
  return mb.finish();
}
export function buildBellHouse() {                                      // the open bell house on the bank, waiting for its bell
  const mb = new MB(); mb.ao = 0.3; const st = [0.52, 0.52, 0.49], sd = [0.40, 0.41, 0.39], wd = [0.42, 0.25, 0.18], dk = [0.22, 0.17, 0.13], roof = [0.27, 0.29, 0.31];
  mb.sw = STONE; mb.box(0, -0.6, 0, 4.2, 2.0, 4.2, sd, st); mb.box(0, 0.47, 0, 3.6, 0.16, 3.6, st);
  mb.sw = WOOD; for (const sx of [-1, 1]) for (const sz of [-1, 1]) mb.box(sx * 1.45, 2.1, sz * 1.45, 0.2, 3.1, 0.2, wd);
  for (const s of [-1, 1]) { mb.box(0, 3.55, s * 1.45, 3.4, 0.2, 0.22, dk); mb.box(s * 1.45, 3.55, 0, 0.22, 0.2, 3.4, dk); mb.box(0, 1.25, s * 1.45, 3.0, 0.1, 0.1, wd); }
  mb.box(0, 3.72, 0, 0.26, 0.2, 3.3, dk); mb.box(0, 3.5, 0, 0.05, 0.3, 0.05, [0.7, 0.66, 0.55]);
  mb.sw = TILE; mb.frustum(0, 3.66, 0, 5.0, 5.0, 0.5, 0.5, 1.25, roof); mb.sw = WOOD; mb.box(0, 5.0, 0, 0.3, 0.26, 0.3, dk); mb.sw = 0;
  return mb.finish();
}

// ---------------------------------------------------------------- effects (unit-sized; scaled, tinted and faded per use)
export function buildFlutter() {                                        // a butterfly: two pairs of wings in a shallow V (the draw call flaps them)
  const mb = new MB();
  for (const s of [-1, 1]) { mb.tri([0, 0, 0.05], [s * 0.17, 0.06, 0.11], [s * 0.14, 0.05, -0.02], [1, 1, 1]); mb.tri([0, 0, 0.02], [s * 0.13, 0.05, -0.03], [s * 0.09, 0.03, -0.11], [0.82, 0.82, 0.82]); }
  mb.box(0, 0, 0, 0.02, 0.02, 0.15, [0.14, 0.11, 0.1]);
  return mb.finish();
}
export function buildArc() {                                            // the sweep of a staff
  const mb = new MB(), up = [0, 1, 0], N = 18;
  for (let i = 0; i < N; i++) {
    const P = (k) => { const a = -1.3 + 2.6 * k / N, w = 0.72 * Math.cos(a / 1.3 * 1.5708) ** 0.7; return [[Math.sin(a) * (2.15 - w), 0, Math.cos(a) * (2.15 - w)], [Math.sin(a) * 2.15, 0, Math.cos(a) * 2.15]]; };
    const [a0, b0] = P(i), [a1, b1] = P(i + 1), ci = [0.75, 0.62, 0.36], co = [1.7, 1.55, 1.15];
    mb.raw(a0, up, ci, GLOW); mb.raw(b0, up, co, GLOW); mb.raw(b1, up, co, GLOW); mb.raw(a0, up, ci, GLOW); mb.raw(b1, up, co, GLOW); mb.raw(a1, up, ci, GLOW);
  }
  return two(mb.finish());
}
export function buildRing() {
  const mb = new MB(), up = [0, 1, 0], N = 44, c = [1, 1, 1];
  for (let i = 0; i < N; i++) { const a0 = i / N * 6.2832, a1 = (i + 1) / N * 6.2832, P = (a, r) => [Math.cos(a) * r, 0, Math.sin(a) * r]; for (const v of [P(a0, 0.84), P(a0, 1), P(a1, 1), P(a0, 0.84), P(a1, 1), P(a1, 0.84)]) mb.raw(v, up, c, GLOW); }
  return two(mb.finish());
}
export function buildDisc() {
  const mb = new MB(), up = [0, 1, 0], N = 30, c = [1, 1, 1];
  for (let i = 0; i < N; i++) { const a0 = i / N * 6.2832, a1 = (i + 1) / N * 6.2832; mb.raw([0, 0, 0], up, c, GLOW); mb.raw([Math.cos(a0), 0, Math.sin(a0)], up, c, GLOW); mb.raw([Math.cos(a1), 0, Math.sin(a1)], up, c, GLOW); }
  return two(mb.finish());
}
export function buildPuff() { const mb = new MB(); mb.ball(0, 0, 0, 1, 1, 1, [1, 1, 1], GLOW, 4, 6); return two(mb.finish()); }
export function buildPillar() {                                         // a column of light, bright at the foot
  const mb = new MB(), N = 14;
  for (let i = 0; i < N; i++) {
    const a0 = i / N * 6.2832, a1 = (i + 1) / N * 6.2832, P = (a, y) => [Math.cos(a), y, Math.sin(a)], lo = [1.3, 1.3, 1.3], hi = [0.5, 0.5, 0.5], nn = [Math.cos(a0), 0, Math.sin(a0)];
    mb.raw(P(a0, 0), nn, lo, GLOW); mb.raw(P(a0, 1), nn, hi, GLOW); mb.raw(P(a1, 1), nn, hi, GLOW); mb.raw(P(a0, 0), nn, lo, GLOW); mb.raw(P(a1, 1), nn, hi, GLOW); mb.raw(P(a1, 0), nn, lo, GLOW);
  }
  return two(mb.finish());
}
export function buildDiamond() {                                        // the mark that hangs over where the story goes next
  const mb = new MB(), c = [1.6, 1.25, 0.5], r = 0.3, P = [[r, 0, 0], [0, 0, r], [-r, 0, 0], [0, 0, -r]], T = [0, 0.5, 0], B = [0, -0.5, 0];
  for (let k = 0; k < 4; k++) { const a = P[k], b = P[(k + 1) % 4]; for (const v of [a, T, b, a, b, B]) mb.raw(v, [0, 1, 0], c, GLOW); }
  return two(mb.finish());
}

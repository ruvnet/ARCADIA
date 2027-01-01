// Lifted from Kawabe (js/sitekit.js) by tools/pipeline/lift_hamlet.py: Kawabe's own code, unchanged but for its imports. Do not edit here.
// Meshes for the landmarks of a valley (js/sites.js) and for its wildlife. Built from the same mesh builder as the
// village and the shrines (geo.js). Every landmark is modelled about its own origin, facing +z, standing on y = 0.
import { M, rng } from '../math.js';
import { MB } from '../mesh.js';

const GLOW = -1.25, STONE = -4, WOOD = -3, TILE = -6;                  // vertex attributes: self-lit, and the materials snow settles on
const mul = (c, k) => [c[0] * k, c[1] * k, c[2] * k];
const rotZ = (x, y, z, a) => { const m = M.ident(), c = Math.cos(a), s = Math.sin(a); m[0] = c; m[1] = s; m[4] = -s; m[5] = c; m[12] = x; m[13] = y; m[14] = z; return m; };
const rotX = (x, y, z, a) => { const m = M.ident(), c = Math.cos(a), s = Math.sin(a); m[5] = c; m[6] = s; m[9] = -s; m[10] = c; m[12] = x; m[13] = y; m[14] = z; return m; };
const ST = [0.52, 0.52, 0.49], SD = [0.40, 0.41, 0.39], MOSS = [0.42, 0.47, 0.37], WD = [0.40, 0.29, 0.20], DK = [0.22, 0.17, 0.13], PALE = [0.74, 0.66, 0.50], RED = [0.66, 0.22, 0.15], IRON = [0.20, 0.20, 0.22];
const TILEC = [0.27, 0.29, 0.31], THATCH = [0.63, 0.53, 0.33], PLASTER = [0.86, 0.82, 0.72], WHITE = [0.93, 0.91, 0.85], BAMBOO = [0.66, 0.64, 0.38], STRAW = [0.80, 0.70, 0.45], BLACK = [0.035, 0.035, 0.045];
// a surface of revolution about the Y axis at (cx, cz), smooth-shaded. prof is [[radius, y], ...] from bottom to top.
function lathe(mb, cx, cz, prof, n, col, attr = 0) {
  for (let k = 0; k < prof.length - 1; k++) {
    const [r0, y0] = prof[k], [r1, y1] = prof[k + 1], dr = r1 - r0, dy = y1 - y0, l = Math.hypot(dr, dy) || 1, ny = -dr / l, nr = dy / l;
    for (let i = 0; i < n; i++) {
      const a0 = i / n * 6.2832, a1 = (i + 1) / n * 6.2832, c0 = Math.cos(a0), s0 = Math.sin(a0), c1 = Math.cos(a1), s1 = Math.sin(a1), sh = 0.86 + 0.14 * c0, lo = mul(col, sh * 0.86), hi = mul(col, sh);
      const A = [cx + r0 * c0, y0, cz + r0 * s0], B = [cx + r1 * c0, y1, cz + r1 * s0], C = [cx + r1 * c1, y1, cz + r1 * s1], D = [cx + r0 * c1, y0, cz + r0 * s1], n0 = [nr * c0, ny, nr * s0], n1 = [nr * c1, ny, nr * s1];
      mb.raw(A, n0, lo, attr); mb.raw(B, n0, hi, attr); mb.raw(C, n1, hi, attr); mb.raw(A, n0, lo, attr); mb.raw(C, n1, hi, attr); mb.raw(D, n1, lo, attr);
    }
  }
}
const jar = (mb, x, y, z, s, col) => lathe(mb, x, z, [[0.07 * s, y], [0.16 * s, y + 0.10 * s], [0.17 * s, y + 0.24 * s], [0.10 * s, y + 0.36 * s], [0.12 * s, y + 0.42 * s]], 7, col);

// ---------------------------------------------------------------- the old beacon: a fire basket on a timber frame, on a stone foot
export function buildBeacon() {
  const mb = new MB(); mb.ao = 0.3;
  mb.sw = STONE; mb.frustum(0, -1.5, 0, 3.6, 3.6, 2.4, 2.4, 2.2, SD, ST); mb.box(0, -0.3, 1.45, 1.0, 1.2, 0.6, SD, ST); mb.box(0, -0.5, 1.9, 1.0, 1.1, 0.5, SD, ST);      // (the foot goes deep: high ground is seldom level)
  mb.sw = WOOD;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) mb.limb([sx * 0.95, 0.7, sz * 0.95], [sx * 0.36, 3.35, sz * 0.36], 0.085, 0.07, WD, 6);
  for (const y of [1.5, 2.5]) { const k = 0.95 - (y - 0.7) / 2.65 * 0.59; for (const s of [-1, 1]) { mb.box(0, y, s * k, k * 2 + 0.1, 0.09, 0.09, DK); mb.box(s * k, y, 0, 0.09, 0.09, k * 2 + 0.1, DK); } }
  mb.limb([-0.9, 0.7, 0.95], [0.6, 2.5, 0.52], 0.04, 0.04, DK, 4); mb.limb([0.9, 0.7, -0.95], [-0.6, 2.5, -0.52], 0.04, 0.04, DK, 4);
  mb.box(0, 3.36, 0, 1.0, 0.1, 1.0, DK);
  for (const sx of [-0.22, 0.22]) mb.limb([sx + 1.15, 0.7, 0.2], [sx * 0.8 + 0.5, 3.3, 0.1], 0.035, 0.035, PALE, 4);                    // a ladder up one side
  for (let k = 0; k < 7; k++) { const t = (k + 0.5) / 7, x = 1.15 + (0.5 - 1.15) * t, y = 0.7 + 2.6 * t; mb.box(x, y, 0.2 - 0.1 * t, 0.5 - 0.09 * t, 0.045, 0.045, PALE); }
  mb.sw = 0; lathe(mb, 0, 0, [[0.26, 3.41], [0.5, 3.95], [0.52, 4.0]], 9, IRON); mb.cyl(0, 3.41, 0, 0.27, 0.27, 0.05, 9, IRON);
  for (const a of [0.3, 1.6, 2.8, 4.1, 5.3]) mb.limb([Math.cos(a) * 0.12, 3.5, Math.sin(a) * 0.12], [Math.cos(a) * 0.4, 4.08, Math.sin(a) * 0.4], 0.055, 0.05, [0.34, 0.25, 0.18], 5);      // logs, laid ready
  return mb.finish();
}

// ---------------------------------------------------------------- the tea house: an open-fronted hut, a counter, a bench under a red umbrella
export function buildTeaHouse() {
  const mb = new MB(); mb.ao = 0.3; const indigo = [0.19, 0.25, 0.42];
  mb.sw = STONE; mb.box(0, -0.4, -0.2, 4.7, 1.0, 3.5, SD, ST);
  mb.sw = WOOD; mb.box(0, 0.16, -0.2, 4.3, 0.12, 3.1, WD, [0.52, 0.40, 0.28]);
  for (const x of [-2.05, 2.05]) for (const z of [-1.65, 1.25]) mb.box(x, 1.36, z, 0.15, 2.3, 0.15, DK);
  mb.box(0.55, 1.36, 1.25, 0.13, 2.3, 0.13, DK);
  mb.sw = 0; mb.box(0, 1.36, -1.66, 4.0, 2.2, 0.08, PLASTER); for (const sx of [-1, 1]) mb.box(sx * 2.07, 1.0, -0.2, 0.08, 1.5, 2.8, PLASTER);
  mb.sw = WOOD; mb.box(0, 2.44, 1.25, 4.25, 0.14, 0.15, DK); mb.box(0, 2.44, -1.65, 4.25, 0.14, 0.15, DK); for (const sx of [-1, 1]) { mb.box(sx * 2.05, 2.44, -0.2, 0.15, 0.14, 3.05, DK); mb.box(sx * 2.07, 1.76, -0.2, 0.1, 0.07, 2.8, DK); }
  mb.box(-0.75, 0.86, 1.02, 2.5, 0.08, 0.56, [0.50, 0.37, 0.25]); mb.box(-0.75, 0.52, 1.27, 2.5, 0.62, 0.06, DK);                       // the counter
  mb.box(0.9, 1.55, -1.52, 1.7, 0.05, 0.26, WD); mb.box(0.9, 1.1, -1.52, 1.7, 0.05, 0.26, WD);
  mb.sw = TILE; mb.push(M.trs(0, 0, -0.2, 0)); mb.gable(-2.75, 2.75, 2.5, 4.5, 1.15, 0.12, THATCH, mul(THATCH, 0.6)); mb.pop();
  mb.sw = WOOD; mb.box(0, 3.68, -0.2, 5.7, 0.14, 0.2, DK);
  mb.sw = 0; for (const [x, c] of [[0.5, WHITE], [0.8, [0.55, 0.70, 0.62]], [1.1, WHITE], [1.4, [0.72, 0.50, 0.36]]]) { mb.cyl(x, 1.58, -1.52, 0.055, 0.07, 0.1, 6, c); mb.cyl(x + 0.02, 1.13, -1.52, 0.055, 0.07, 0.1, 6, c); }
  jar(mb, 1.7, 0.22, -1.2, 1.3, [0.50, 0.34, 0.26]); jar(mb, 1.25, 0.22, -1.25, 1.0, [0.30, 0.40, 0.40]);
  mb.cyl(-1.55, 0.22, -0.9, 0.26, 0.3, 0.34, 8, IRON); lathe(mb, -1.55, -0.9, [[0.12, 0.56], [0.2, 0.64], [0.2, 0.76], [0.08, 0.84]], 7, [0.16, 0.16, 0.18]); mb.box(-1.36, 0.74, -0.9, 0.14, 0.03, 0.03, [0.16, 0.16, 0.18]);      // the kettle on its brazier
  mb.sw = GLOW; mb.box(-1.55, 0.57, -0.9, 0.3, 0.02, 0.3, [1.5, 0.55, 0.15]); mb.sw = 0;
  mb.sw = 0.3; for (let k = 0; k < 4; k++) { const x = -1.78 + k * 0.7; mb.box(x, 2.14, 1.34, 0.64, 0.48, 0.02, indigo); mb.sw = 0; mb.cyl(x, 2.12, 1.36, 0.11, 0.11, 0.012, 8, WHITE); mb.sw = 0.3; }       // the door curtain
  mb.sw = WOOD; mb.box(1.35, 0.44, 2.15, 1.7, 0.08, 0.55, WD); for (const sx of [-1, 1]) mb.box(1.35 + sx * 0.7, 0.2, 2.15, 0.08, 0.44, 0.5, DK);      // the bench
  mb.sw = 0; mb.box(1.35, 0.49, 2.15, 1.3, 0.02, 0.5, [0.74, 0.18, 0.15]);
  mb.sw = WOOD; mb.limb([2.45, -0.1, 2.5], [2.45, 2.55, 2.5], 0.035, 0.03, DK, 5);
  mb.sw = 0; { const n = 12, r = 1.3, y0 = 2.2, y1 = 2.62, c = [0.74, 0.17, 0.14]; for (let i = 0; i < n; i++) { const a0 = i / n * 6.2832, a1 = (i + 1) / n * 6.2832, p0 = [2.45 + Math.cos(a0) * r, y0, 2.5 + Math.sin(a0) * r], p1 = [2.45 + Math.cos(a1) * r, y0, 2.5 + Math.sin(a1) * r], top = [2.45, y1, 2.5], k = i % 2 ? 0.86 : 1; mb.tri(top, p1, p0, mul(c, k)); mb.tri(top, p0, p1, mul(c, 0.55)); } }      // the umbrella
  mb.sw = WOOD; mb.box(-2.35, 1.95, 1.3, 0.05, 0.62, 0.36, PALE); mb.box(-2.2, 2.3, 1.3, 0.36, 0.05, 0.05, DK);
  mb.sw = 0; mb.box(-2.38, 1.95, 1.3, 0.012, 0.36, 0.08, DK);
  mb.sw = GLOW; lathe(mb, 2.05, 1.52, [[0.07, 1.42], [0.15, 1.5], [0.15, 1.74], [0.07, 1.82]], 7, [1.5, 1.02, 0.5], GLOW); mb.sw = 0; mb.box(2.05, 1.86, 1.52, 0.1, 0.05, 0.1, DK);
  return mb.finish();
}

// ---------------------------------------------------------------- the hot spring: a pool in a ring of rocks, a bamboo spout, a screen
export function buildSpring() {
  const mb = new MB(); mb.ao = 0.25; const R = rng(4411);
  for (let k = 0; k < 13; k++) { const a = k / 13 * 6.2832 + (R() - 0.5) * 0.2, r = 2.45 + R() * 0.35, s = 0.5 + R() * 0.38; mb.stone(Math.cos(a) * r, 0.05 + s * 0.2, Math.sin(a) * r, s, s * (0.55 + R() * 0.3), s * (0.8 + R() * 0.3), k % 4 === 0 ? MOSS : k % 3 ? SD : ST, R, 0.2); }
  mb.sw = STONE; mb.cyl(0, -1.5, 0, 3.25, 3.0, 1.44, 16, SD); mb.sw = 0;                                        // a drum of fitted stone under it all: on a slope the basin stands built up on the low side
  mb.cyl(0, -0.3, 0, 2.5, 2.5, 0.2, 14, [0.24, 0.27, 0.27]);
  mb.cyl(0, 0.1, 0, 2.42, 2.42, 0.03, 16, [0.40, 0.61, 0.62]);                                                 // the water: milky, and warm to look at
  mb.sw = WOOD; mb.limb([-2.75, -1.2, -0.9], [-2.75, 1.15, -0.9], 0.05, 0.045, DK, 5); mb.limb([-2.95, 1.12, -1.0], [-1.75, 0.82, -0.5], 0.06, 0.055, BAMBOO, 6);
  mb.sw = 0; mb.box(-1.72, 0.48, -0.49, 0.035, 0.7, 0.035, [0.80, 0.92, 0.94]);
  mb.sw = WOOD; for (let k = 0; k < 15; k++) { const x = -1.4 + k * 0.2; mb.box(x, 0.35, -3.05, 0.11, 2.9 + (k % 3) * 0.05, 0.09, k % 2 ? BAMBOO : mul(BAMBOO, 0.88)); }
  for (const y of [0.5, 1.4]) mb.box(0, y, -3.0, 3.1, 0.07, 0.07, DK);
  mb.sw = 0.3; mb.box(0.9, 1.5, -2.96, 0.5, 0.62, 0.02, WHITE); mb.sw = 0;
  mb.sw = WOOD; lathe(mb, 2.02, 2.02, [[0.17, -0.06], [0.21, 0.26]], 8, WD, WOOD); mb.limb([1.92, 0.26, 2.02], [2.3, 0.38, 2.2], 0.02, 0.02, PALE, 4);      // a bucket and its dipper, on the rim
  mb.limb([2.9, -1.2, -1.6], [2.9, 1.5, -1.6], 0.045, 0.04, DK, 5); mb.box(2.72, 1.46, -1.6, 0.4, 0.04, 0.04, DK);
  mb.sw = GLOW; lathe(mb, 2.56, -1.6, [[0.06, 1.06], [0.12, 1.13], [0.12, 1.32], [0.06, 1.39]], 7, [1.45, 1.0, 0.5], GLOW); mb.sw = 0;
  return mb.finish();
}

// ---------------------------------------------------------------- the climbing kiln: three chambers stepping up the slope, a wheel, shelves of pots
export function buildKiln() {
  const mb = new MB(); mb.ao = 0.3; const BRICK = [0.63, 0.40, 0.30], CLAY = [0.72, 0.52, 0.38];
  mb.sw = STONE;
  for (let k = 0; k < 3; k++) { const z = 0.5 - k * 1.5, y = k * 0.42; mb.box(0, (y + 0.3) / 2, z, 2.3, y + 1.5, 1.5, BRICK, mul(BRICK, 0.9)); mb.frustum(0, y + 0.9, z, 2.3, 1.5, 1.2, 1.5, 0.5, mul(CLAY, 0.92), CLAY); for (const sx of [-1, 1]) mb.box(sx * 1.16, y + 0.42, z, 0.04, 0.3, 0.3, BLACK); }
  mb.box(0, 0.2, 1.55, 1.5, 1.0, 0.7, mul(BRICK, 0.92), mul(BRICK, 0.8)); mb.box(0, 0.32, 1.92, 0.6, 0.56, 0.05, BLACK);
  mb.box(0, 1.5, -3.25, 0.66, 4.2, 0.66, mul(BRICK, 0.85)); mb.box(0, 3.64, -3.25, 0.8, 0.12, 0.8, SD); mb.box(0, 3.72, -3.25, 0.44, 0.06, 0.44, BLACK);
  mb.sw = GLOW; mb.box(0, 0.27, 1.93, 0.42, 0.34, 0.03, [1.6, 0.6, 0.16]); mb.sw = 0;
  mb.sw = WOOD; for (let r = 0; r < 4; r++) for (let c = 0; c < 5; c++) { const z = 0.2 + c * 0.3 + (r % 2) * 0.15; mb.limb([-2.75, 0.14 + r * 0.24, z], [-1.75, 0.14 + r * 0.24, z], 0.115, 0.115, r % 2 ? WD : mul(WD, 1.15), 6); }      // split wood, stacked
  for (const x of [1.95, 3.25]) mb.box(x, 0.75, -0.6, 0.1, 1.7, 0.1, DK); for (const y of [0.55, 1.1]) mb.box(2.6, y, -0.6, 1.5, 0.06, 0.5, WD);
  mb.sw = 0; { const cols = [CLAY, [0.50, 0.34, 0.26], [0.30, 0.42, 0.42], [0.82, 0.78, 0.68], CLAY, [0.42, 0.30, 0.24]]; for (let k = 0; k < 5; k++) { jar(mb, 2.05 + k * 0.28, 0.58, -0.6, 0.6 + (k % 2) * 0.12, cols[k]); jar(mb, 2.1 + k * 0.27, 1.13, -0.6, 0.55 + ((k + 1) % 2) * 0.15, cols[(k + 2) % 6]); } }
  jar(mb, 3.3, 0, 0.5, 1.9, [0.50, 0.34, 0.26]); jar(mb, 2.85, 0, 0.75, 1.3, [0.30, 0.42, 0.42]);
  mb.sw = WOOD; mb.cyl(2.3, -0.05, 1.7, 0.34, 0.3, 0.36, 10, WD); mb.sw = STONE; mb.cyl(2.3, 0.31, 1.7, 0.32, 0.32, 0.05, 12, SD); mb.sw = 0; lathe(mb, 2.3, 1.7, [[0.1, 0.36], [0.13, 0.44], [0.09, 0.56], [0.1, 0.6]], 8, [0.58, 0.46, 0.38]);      // the wheel, a pot half thrown
  mb.sw = WOOD; mb.box(3.0, 0.14, 1.9, 0.4, 0.28, 0.3, WD);
  return mb.finish();
}

// ---------------------------------------------------------------- the standing stones: five old stones in a ring about a flat one
export const STONE_RING = [0, 1, 2, 3, 4].map(k => { const a = k / 5 * 6.2832 + 0.5; return { x: Math.cos(a) * 2.8, z: Math.sin(a) * 2.8, a, h: [2.5, 1.8, 2.9, 2.1, 1.6][k] }; });
// up(x, z): how far the ground at that spot lies above the ring's own level, so each stone stands on the slope as it finds it
export function buildStones(up = () => 0) {
  const mb = new MB(); mb.ao = 0.25; const R = rng(9102);
  for (const [k, s] of STONE_RING.entries()) { const c = k % 2 ? MOSS : mul(ST, 0.92), lean = (R() - 0.5) * 0.16, y = up(s.x, s.z); mb.stone(s.x + lean * s.h * 0.5, y + s.h * 0.42 - 0.12, s.z, 0.42 + R() * 0.1, s.h * 0.62 + 0.12, 0.30 + R() * 0.08, c, R, 0.12); mb.stone(s.x, y + 0.02, s.z, 0.6, 0.24, 0.5, SD, R, 0.2); }
  mb.stone(0, up(0, 0) + 0.18, 0, 1.0, 0.3, 0.7, mul(ST, 0.95), R, 0.08);
  for (let k = 0; k < 7; k++) { const a = R() * 6.28, r = 1.2 + R() * 2.6, x = Math.cos(a) * r, z = Math.sin(a) * r; mb.stone(x, up(x, z) + 0.03, z, 0.16 + R() * 0.14, 0.09, 0.14 + R() * 0.1, SD, R, 0.2); }
  return mb.finish();
}
export function buildStonesGlow(up = () => 0) {                        // the marks that show on them after dark
  const mb = new MB(), c = [0.75, 1.5, 1.35]; mb.sw = GLOW;
  for (const s of STONE_RING) { const ix = -Math.cos(s.a), iz = -Math.sin(s.a), x = s.x + ix * 0.36, z = s.z + iz * 0.36, y = up(s.x, s.z); for (let k = 0; k < 3; k++) mb.ball(x, y + 0.75 + k * 0.32, z, 0.055, 0.055, 0.055, c, GLOW, 3, 5); mb.ball(x, y + 0.75 + 3 * 0.32 + 0.05, z, 0.1, 0.1, 0.1, c, GLOW, 3, 6); }
  mb.ball(0, up(0, 0) + 0.52, 0, 0.09, 0.09, 0.09, c, GLOW, 3, 6); mb.sw = 0;
  return mb.finish();
}

// ---------------------------------------------------------------- the great tree: an old camphor with a rope about its trunk
export const TREE_PERCH = [1.35, 3.44, 1.33];                          // where the owl sits, on the low bough
// grown: the tree itself is a grown one (grow/instead.js), and this is only what people have hung on it and set before it
export function buildGreatTree(grown = false) {
  const mb = new MB(); mb.ao = 0.2; const R = rng(7731), BARK = [0.36, 0.28, 0.21], GRN = [[0.26, 0.40, 0.22], [0.33, 0.48, 0.25], [0.22, 0.34, 0.20], [0.40, 0.52, 0.27]], tips = [];
  if (!grown) {
  mb.limb([0, -0.4, 0], [0.15, 2.2, 0.05], 1.05, 0.86, BARK, 10); mb.limb([0.15, 2.2, 0.05], [0.25, 4.3, 0.1], 0.86, 0.66, BARK, 10);
  for (let k = 0; k < 7; k++) { const a = k / 7 * 6.2832 + R() * 0.4; mb.limb([Math.cos(a) * 0.75, 0.7, Math.sin(a) * 0.75], [Math.cos(a) * (1.7 + R() * 0.5), -0.3, Math.sin(a) * (1.7 + R() * 0.5)], 0.34, 0.12, mul(BARK, 0.92), 6); }
  for (let k = 0; k < 6; k++) {
    const a = k / 6 * 6.2832 + R() * 0.5, y0 = 3.5 + R() * 0.8, e = [Math.cos(a) * (2.6 + R() * 0.8), 5.6 + R() * 1.2, Math.sin(a) * (2.6 + R() * 0.8)];
    mb.limb([0.2, y0, 0.08], e, 0.4, 0.2, BARK, 7); tips.push(e);
    for (let j = 0; j < 2; j++) { const b = a + (j ? 0.7 : -0.7) + (R() - 0.5) * 0.4, f = [e[0] + Math.cos(b) * (1.5 + R() * 0.7), e[1] + 0.6 + R() * 0.9, e[2] + Math.sin(b) * (1.5 + R() * 0.7)]; mb.limb(e, f, 0.2, 0.09, BARK, 5); tips.push(f); }
  }
  mb.limb([0.25, 4.3, 0.1], [0.3, 6.9, 0.0], 0.6, 0.2, BARK, 8); tips.push([0.3, 7.2, 0]);
  }
  if (!grown) mb.limb([0.5, 3.0, 0.55], [1.75, 3.45, 1.7], 0.2, 0.11, BARK, 6);                                           // a low bough, bare enough to perch on
  for (const t of tips) mb.leaves(t, 1.55 + R() * 0.5, 150, GRN, R, 0.6, { len: 0.36, wid: 0.13, squash: 0.72 });
  mb.sw = 0; for (let k = 0; k < 12; k++) { const a0 = k / 12 * 6.2832, a1 = (k + 1) / 12 * 6.2832, r = grown ? 0.96 : 0.98, y = 1.45, cx = grown ? -0.03 : 0.1, cz = grown ? 0.18 : 0; mb.limb([cx + Math.cos(a0) * r, y + Math.sin(a0 * 3) * 0.03, cz + Math.sin(a0) * r], [cx + Math.cos(a1) * r, y + Math.sin(a1 * 3) * 0.03, cz + Math.sin(a1) * r], 0.085, 0.085, STRAW, 5); }      // the rope
  mb.sw = 0.3; for (const a of [0.5, 1.25, 1.95, 2.65]) { const x = (grown ? -0.03 : 0.1) + Math.cos(a) * 1.08, z = (grown ? 0.18 : 0) + Math.sin(a) * 1.08; mb.box(x, 1.2, z, 0.14, 0.2, 0.02, WHITE); mb.box(x + 0.05, 1.02, z, 0.14, 0.2, 0.02, WHITE); mb.box(x, 0.84, z, 0.14, 0.2, 0.02, WHITE); } mb.sw = 0;
  if (!grown) mb.box(0.12, 0.62, 0.99, 0.42, 0.66, 0.1, BLACK);                                                            // the hollow
  mb.sw = WOOD; mb.box(0.1, 0.3, 1.95, 0.8, 0.5, 0.5, WD, DK); for (let k = 0; k < 4; k++) mb.box(-0.2 + k * 0.2, 0.56, 1.95, 0.07, 0.03, 0.5, PALE); mb.box(0.1, -0.3, 1.95, 0.95, 0.74, 0.62, DK);
  return mb.finish();
}

// ---------------------------------------------------------------- the wayside statues: six small stone figures in red bibs, and a cut stone beside them
export function buildJizo() {
  const mb = new MB(); mb.ao = 0.25; const R = rng(2207);
  mb.sw = STONE; mb.box(-0.3, -0.5, 0, 3.6, 1.5, 0.95, SD, ST);
  for (let k = 0; k < 6; k++) {
    const x = -1.7 + k * 0.56, s = 0.9 + R() * 0.25, c = k % 3 === 1 ? MOSS : mul(ST, 0.95 + R() * 0.1);
    lathe(mb, x, 0, [[0.17 * s, 0.25], [0.15 * s, 0.5 * s + 0.25], [0.1 * s, 0.62 * s + 0.25]], 7, c, STONE); mb.ball(x, 0.25 + 0.76 * s, 0, 0.125 * s, 0.135 * s, 0.125 * s, c, STONE, 4, 7);
    mb.sw = 0; mb.box(x, 0.25 + 0.55 * s, 0.14 * s, 0.24 * s, 0.17 * s, 0.03, [0.76, 0.18, 0.14]); if (k % 2 === 0) mb.ball(x, 0.25 + 0.86 * s, 0, 0.13 * s, 0.075 * s, 0.13 * s, [0.76, 0.18, 0.14], 0, 3, 7); mb.sw = STONE;
  }
  mb.push(rotZ(2.25, 0, -0.05, -0.06)); mb.box(0, -0.5, 0, 1.2, 1.5, 0.6, SD, ST); mb.box(0, 1.0, 0, 0.95, 1.6, 0.24, MOSS, mul(MOSS, 1.1));
  mb.sw = 0; for (let k = 0; k < 4; k++) for (let j = 0; j < 5; j++) mb.box(-0.28 + k * 0.19, 1.5 - j * 0.24, 0.125, 0.035, 0.16 - (j + k) % 2 * 0.05, 0.012, mul(MOSS, 0.5)); mb.pop();      // what is cut into it
  mb.cyl(-0.3, 0.25, 0.38, 0.08, 0.1, 0.08, 7, WHITE); lathe(mb, 0.4, 0.38, [[0.05, 0.25], [0.05, 0.5]], 6, BAMBOO);      // an offering cup and a few flowers, on the plinth's edge
  for (const [dx, c] of [[-0.04, [0.95, 0.75, 0.25]], [0.04, [0.9, 0.5, 0.6]], [0, WHITE]]) mb.ball(0.4 + dx, 0.6 + Math.abs(dx), 0.38, 0.045, 0.045, 0.045, c, 0, 3, 5);
  return mb.finish();
}

// ---------------------------------------------------------------- the fishing stage: a plank walk on tall legs, out from a pond's rim over the water
// drop: how far below the planks the water lies. len: how far the stage runs out (+z) from the rim. The planks' top is y = 0.1.
export function buildPier(drop = 3, len = 7) {
  const mb = new MB(); mb.ao = 0.2; const foot = -(drop + 1.3), end = len - 0.08;
  mb.sw = WOOD; mb.box(0, 0.055, (len - 0.6) / 2, 1.7, 0.09, len + 0.6, WD, [0.54, 0.42, 0.30]);
  for (let z = -0.3; z < len; z += 0.56) mb.box(0, 0.105, z, 1.7, 0.012, 0.03, DK);
  const bays = Math.max(2, Math.round((len - 0.6) / 1.7)), zs = Array.from({ length: bays + 1 }, (_, k) => 0.5 + (end - 0.6) * k / bays);
  for (const sx of [-1, 1]) {
    for (const z of zs) mb.limb([sx * 0.8, foot, z], [sx * 0.8, 1.0, z], 0.075, 0.065, DK, 5);                  // legs, and the same posts carry the rail
    for (let k = 0; k < bays; k++) { mb.limb([sx * 0.8, -0.25, zs[k]], [sx * 0.8, Math.max(foot + 0.4, -2.6), zs[k + 1]], 0.04, 0.04, WD, 4); mb.limb([sx * 0.8, 0.95, zs[k]], [sx * 0.8, 0.95, zs[k + 1]], 0.035, 0.035, PALE, 4); mb.limb([sx * 0.8, 0.52, zs[k]], [sx * 0.8, 0.52, zs[k + 1]], 0.022, 0.022, STRAW, 3); }
  }
  for (const z of zs) mb.limb([-0.8, -0.3, z], [0.8, -0.3, z], 0.05, 0.05, DK, 4);
  mb.limb([-0.8, 0.95, end - 0.52], [0.8, 0.95, end - 0.52], 0.035, 0.035, PALE, 4);
  mb.push(M.trs(2.0, -drop - 0.08, len - 1.2, 0.3));                                                             // the boat, far below
  mb.frustum(0, 0, 0, 0.55, 2.5, 1.0, 3.2, 0.42, mul(WD, 0.85), DK); mb.box(0, 0.33, 0, 0.8, 0.05, 2.8, mul(WD, 0.55)); for (const z of [-0.7, 0.6]) mb.box(0, 0.4, z, 0.98, 0.05, 0.2, WD); mb.pop();
  mb.limb([0.8, -0.3, zs[bays]], [1.75, -drop + 0.32, len - 0.6], 0.012, 0.012, STRAW, 3);                       // its painter, made fast to a leg
  mb.limb([0.45, 0.1, end - 0.9], [0.5, 0.98, end - 0.5], 0.02, 0.02, DK, 4); mb.limb([0.5, 0.95, end - 0.52], [0.62, 1.85, len + 1.5], 0.022, 0.008, BAMBOO, 4);      // a rod, propped on the rail
  mb.sw = 0; mb.box(0.62, (1.85 - drop) / 2, len + 1.5, 0.008, 1.85 + drop, 0.008, [0.9, 0.9, 0.9]);
  lathe(mb, -0.45, end - 0.95, [[0.14, 0.1], [0.2, 0.27], [0.15, 0.45]], 7, STRAW);
  mb.sw = WOOD; for (const sx of [-1, 1]) mb.limb([-2.3 + sx * 0.7, -0.4, -1.5], [-2.3 + sx * 0.7, 1.4, -1.5], 0.04, 0.035, DK, 4); mb.limb([-3.1, 1.36, -1.5], [-1.5, 1.36, -1.5], 0.03, 0.03, PALE, 4);
  mb.sw = 0; for (let k = 0; k < 5; k++) { const x = -2.85 + k * 0.28; mb.ball(x, 1.14, -1.5, 0.035, 0.17, 0.07, [0.72, 0.76, 0.80], 0, 4, 6); mb.box(x, 1.32, -1.5, 0.006, 0.1, 0.006, STRAW); }      // the day's catch, drying
  return mb.finish();
}
export function buildFloat() { const mb = new MB(); mb.ball(0, 0.05, 0, 0.07, 0.09, 0.07, [0.86, 0.2, 0.16], 0, 4, 7); mb.ball(0, 0.13, 0, 0.045, 0.05, 0.045, WHITE, 0, 3, 6); mb.box(0, 0.24, 0, 0.012, 0.14, 0.012, DK); return mb.finish(); }

// ---------------------------------------------------------------- the old mine: a timbered mouth in the bank, rails, a cart
export function buildMine() {
  const mb = new MB(); mb.ao = 0.3; const R = rng(5561), RUST = [0.42, 0.30, 0.24];
  mb.sw = STONE; mb.frustum(0, -0.4, -1.95, 4.6, 3.6, 2.6, 1.8, 3.2, [0.38, 0.43, 0.34], [0.42, 0.48, 0.36]);       // the shoulder of earth and rock it is cut into
  mb.sw = 0; mb.box(0, 0.9, -1.3, 1.6, 2.2, 2.6, BLACK);
  mb.sw = WOOD; for (const sx of [-1, 1]) { mb.box(sx * 0.95, 0.95, 0.05, 0.26, 2.3, 0.28, WD); mb.box(sx * 0.95, 0.95, -0.9, 0.2, 2.3, 0.2, DK); mb.box(sx * 0.86, 0.95, -0.45, 0.1, 2.3, 1.0, mul(DK, 0.9)); }
  mb.box(0, 2.18, 0.05, 2.5, 0.28, 0.34, DK); mb.box(0, 2.36, -0.4, 2.3, 0.1, 1.2, WD); mb.box(0, 2.14, -0.9, 2.1, 0.2, 0.2, DK);
  for (const sx of [-1, 1]) for (let k = 0; k < 4; k++) mb.stone(sx * (1.5 + k * 0.42 + R() * 0.2), 0.3 + R() * 0.9 - k * 0.12, -0.1 - R() * 0.3, 0.45 + R() * 0.25, 0.4 + R() * 0.3, 0.4, k % 2 ? SD : mul(ST, 0.9), R, 0.22);
  for (let k = 0; k < 5; k++) mb.stone(-0.9 + k * 0.45, 2.72 + R() * 0.15, -0.75, 0.42, 0.3, 0.4, k % 2 ? MOSS : SD, R, 0.22);
  mb.sw = WOOD; for (let k = 0; k < 8; k++) mb.box(0, 0.03, 0.2 + k * 0.5, 1.1, 0.07, 0.16, DK);
  mb.sw = 0; for (const sx of [-1, 1]) mb.box(sx * 0.36, 0.1, 1.6, 0.06, 0.08, 4.2, RUST);
  mb.sw = WOOD; mb.box(0, 0.62, 2.7, 0.9, 0.56, 1.25, mul(WD, 0.9), BLACK); mb.sw = 0; for (const z of [2.25, 3.15]) { mb.box(0, 0.62, z, 0.94, 0.6, 0.05, RUST); for (const sx of [-1, 1]) mb.box(sx * 0.36, 0.26, z, 0.1, 0.32, 0.32, IRON); }
  for (let k = 0; k < 5; k++) mb.stone(-0.25 + R() * 0.5, 0.92 + R() * 0.08, 2.35 + k * 0.17, 0.16, 0.13, 0.15, [0.26, 0.27, 0.30], R, 0.25);
  for (let k = 0; k < 7; k++) { const a = R() * 2.2 - 0.2, r = 0.3 + R() * 1.1; mb.stone(2.4 + Math.cos(a) * r, 0.12 + R() * 0.25, 2.0 + Math.sin(a) * r, 0.3 + R() * 0.25, 0.22 + R() * 0.16, 0.3, k % 3 ? [0.33, 0.33, 0.35] : SD, R, 0.25); }      // the spoil heap
  mb.sw = WOOD; mb.limb([-1.5, -0.1, 0.9], [-1.5, 1.7, 0.9], 0.05, 0.045, DK, 5); mb.box(-1.3, 1.66, 0.9, 0.44, 0.045, 0.045, DK);
  mb.sw = 0; lathe(mb, -1.12, 0.9, [[0.05, 1.3], [0.1, 1.36], [0.1, 1.52], [0.05, 1.58]], 6, [0.34, 0.33, 0.30]);
  return mb.finish();
}

// ---------------------------------------------------------------- the old stones: a small walled burying ground
// up(x, z): how far the ground at that spot lies above the plot's own level; walls step and every stone stands where the slope puts it
export function buildGraves(up = () => 0) {
  const mb = new MB(); mb.ao = 0.3; const R = rng(3319);
  mb.sw = STONE;
  const wall = (x0, z0, x1, z1) => { const L = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.round(L / 0.95)), along = Math.abs(x1 - x0) > Math.abs(z1 - z0); for (let k = 0; k < n; k++) { const x = x0 + (x1 - x0) * (k + 0.5) / n, z = z0 + (z1 - z0) * (k + 0.5) / n; mb.box(x, up(x, z) - 0.3, z, along ? L / n + 0.02 : 0.34, 1.4, along ? 0.34 : L / n + 0.02, SD, ST); } };
  wall(-2.97, -2.0, 2.97, -2.0); wall(-2.8, -1.83, -2.8, 1.05); wall(2.8, -1.83, 2.8, 1.05);
  for (let k = 0; k < 9; k++) {
    const x = -2.0 + (k % 5) * 1.0 + (k > 4 ? 0.5 : 0), z = k > 4 ? 0.45 : -1.0, h = 0.75 + R() * 0.6, c = k % 3 === 0 ? MOSS : mul(ST, 0.9 + R() * 0.14), y = up(x, z);
    mb.push(rotZ(x, y, z, (R() - 0.5) * 0.14)); mb.box(0, -0.12, 0, 0.56, 0.6, 0.56, SD, ST);
    if (k === 3) { mb.pop(); mb.stone(x, y + 0.5, z, 0.28, 0.42, 0.22, c, R, 0.15); mb.push(M.trs(x, 0, z, 0)); } else { mb.box(0, 0.26, 0, 0.42, 0.16, 0.42, SD, ST); mb.box(0, 0.34 + h / 2, 0, 0.3, h, 0.3, c, mul(c, 1.08)); if (k === 6) mb.frustum(0, 0.34 + h, 0, 0.44, 0.44, 0.1, 0.1, 0.2, SD); }
    mb.pop();
  }
  mb.sw = WOOD; for (let k = 0; k < 5; k++) { const x = 1.0 + k * 0.22; mb.push(rotZ(x, up(x, -1.72), -1.72, (R() - 0.5) * 0.1)); mb.box(0, 0.8 + R() * 0.2, 0, 0.1, 2.5, 0.03, k % 2 ? PALE : mul(PALE, 0.86)); mb.pop(); }
  mb.sw = STONE; mb.push(M.trs(0, up(-2.2, 1.5), 0, 0)); mb.box(-2.2, -0.1, 1.5, 0.5, 1.0, 0.5, SD); mb.cyl(-2.2, 0.4, 1.5, 0.11, 0.09, 0.55, 7, ST); mb.box(-2.2, 1.02, 1.5, 0.42, 0.08, 0.42, SD); mb.frustum(-2.2, 1.3, 1.5, 0.62, 0.62, 0.12, 0.12, 0.26, SD);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) mb.box(-2.2 + sx * 0.13, 1.18, 1.5 + sz * 0.13, 0.05, 0.26, 0.05, ST); mb.pop();
  mb.sw = 0; { const y = up(0, 1.3); lathe(mb, 0, 1.3, [[0.1, y - 0.1], [0.16, y + 0.12], [0.15, y + 0.2]], 8, [0.35, 0.36, 0.38]); mb.push(M.trs(0, y, 0, 0)); for (const dx of [-0.03, 0.03, 0]) mb.box(dx, 0.3, 1.3 + dx, 0.012, 0.2, 0.012, [0.5, 0.36, 0.3]); mb.pop(); }
  for (const x of [-1.5, 0.9]) { const y = up(x, 1.25); lathe(mb, x, 1.25, [[0.05, y - 0.2], [0.05, y + 0.3]], 6, BAMBOO); for (const [dx, c] of [[-0.05, [0.95, 0.8, 0.3]], [0.05, WHITE], [0, [0.85, 0.45, 0.6]]]) mb.ball(x + dx, y + 0.38 + Math.abs(dx), 1.25, 0.05, 0.05, 0.05, c, 0, 3, 5); }
  return mb.finish();
}

// ---------------------------------------------------------------- small things
export function buildMound() {                                          // turned earth where something lies buried
  const mb = new MB(), R = rng(88), E = [0.46, 0.36, 0.26];
  mb.stone(0, 0.02, 0, 0.5, 0.16, 0.42, E, R, 0.15); mb.stone(0.3, 0.02, 0.2, 0.14, 0.08, 0.12, SD, R, 0.2); mb.stone(-0.28, 0.02, -0.16, 0.1, 0.06, 0.1, ST, R, 0.2);
  return mb.finish();
}
export function buildGlint() { const mb = new MB(); mb.ball(0, 0, 0, 1, 1, 1, [1.6, 1.4, 0.8], GLOW, 3, 6); return mb.finish(); }
export function buildSteamRock() { const mb = new MB(), R = rng(5); mb.stone(0, 0.1, 0, 0.3, 0.2, 0.26, SD, R, 0.2); return mb.finish(); }

// ---------------------------------------------------------------- wildlife (each stands on y = 0 and faces +z)
export function buildHeron(white) {
  const mb = new MB(), G = white ? [0.95, 0.95, 0.93] : [0.62, 0.67, 0.74], D = white ? [0.2, 0.2, 0.22] : [0.26, 0.30, 0.38], Y = [0.92, 0.74, 0.3];
  mb.ball(0, 0.9, 0, 0.15, 0.19, 0.33, G, 0, 5, 8); mb.ball(0, 0.92, -0.08, 0.16, 0.14, 0.28, mul(G, 0.8), 0, 4, 8); mb.limb([0, 0.86, -0.3], [0, 0.72, -0.55], 0.07, 0.02, D, 5);
  mb.limb([0, 0.98, 0.24], [0, 1.28, 0.2], 0.055, 0.04, G, 6); mb.limb([0, 1.28, 0.2], [0, 1.5, 0.36], 0.04, 0.035, G, 6); mb.ball(0, 1.53, 0.42, 0.055, 0.055, 0.085, G, 0, 4, 7);
  mb.limb([0, 1.52, 0.48], [0, 1.47, 0.8], 0.024, 0.004, Y, 5); mb.limb([0, 1.58, 0.4], [0, 1.6, 0.2], 0.012, 0.003, D, 3);
  if (white) mb.ball(0, 1.59, 0.42, 0.04, 0.02, 0.05, [0.8, 0.16, 0.14], 0, 3, 6);
  for (const sx of [-1, 1]) { mb.limb([sx * 0.05, 0.74, 0], [sx * 0.05, 0.36, 0.04], 0.016, 0.013, D, 4); mb.limb([sx * 0.05, 0.36, 0.04], [sx * 0.05, 0, 0], 0.013, 0.012, D, 4); mb.ball(sx * 0.03, 1.55, 0.46, 0.012, 0.012, 0.012, [0.1, 0.1, 0.1], 0, 2, 4); }
  return mb.finish();
}
export function buildWings(span = 0.9, white, sides = [-1, 1]) {        // wings hinged at the origin (one side only, to be drawn twice and beaten)
  const mb = new MB(), G = white ? [0.95, 0.95, 0.93] : [0.58, 0.63, 0.70], D = white ? [0.25, 0.25, 0.28] : [0.24, 0.28, 0.36];
  for (const s of sides) { const a = [0, 0, 0.16], b = [s * span * 0.55, 0.04, 0.22], c = [s * span, 0, -0.02], d = [s * span * 0.5, 0, -0.3], e = [0, 0, -0.24]; for (const [p, q, r, col] of [[a, b, e, G], [b, d, e, G], [b, c, d, D]]) { mb.tri(p, q, r, col); mb.tri(p, r, q, mul(col, 0.8)); } }
  return mb.finish();
}
export function buildDeer(stag) {
  const mb = new MB(), T = [0.64, 0.47, 0.31], Dk = [0.30, 0.22, 0.16], W = [0.93, 0.90, 0.84];
  mb.ball(0, 0.98, 0, 0.23, 0.25, 0.52, T, 0, 5, 8); mb.ball(0, 0.9, 0.05, 0.2, 0.16, 0.44, mul(W, 0.92), 0, 4, 8);
  mb.limb([0, 1.08, 0.4], [0, 1.5, 0.62], 0.13, 0.085, T, 6); mb.ball(0, 1.56, 0.7, 0.1, 0.105, 0.15, T, 0, 4, 8); mb.limb([0, 1.52, 0.8], [0, 1.47, 0.95], 0.06, 0.04, mul(T, 0.9), 5); mb.ball(0, 1.47, 0.97, 0.03, 0.025, 0.02, [0.1, 0.08, 0.08], 0, 2, 5);
  for (const sx of [-1, 1]) {
    mb.limb([sx * 0.08, 1.62, 0.64], [sx * 0.2, 1.74, 0.58], 0.035, 0.012, T, 4); mb.ball(sx * 0.075, 1.6, 0.76, 0.016, 0.018, 0.016, [0.08, 0.06, 0.06], 0, 2, 5);
    for (const z of [0.36, -0.36]) { mb.limb([sx * 0.13, 0.8, z], [sx * 0.12, 0.42, z + (z > 0 ? 0.02 : -0.05)], 0.055, 0.032, T, 5); mb.limb([sx * 0.12, 0.42, z + (z > 0 ? 0.02 : -0.05)], [sx * 0.12, 0, z], 0.03, 0.024, Dk, 5); }
    if (stag) { mb.limb([sx * 0.06, 1.64, 0.66], [sx * 0.2, 1.98, 0.56], 0.02, 0.014, PALE, 4); mb.limb([sx * 0.2, 1.98, 0.56], [sx * 0.24, 2.22, 0.66], 0.014, 0.006, PALE, 3); mb.limb([sx * 0.16, 1.88, 0.59], [sx * 0.3, 2.0, 0.74], 0.012, 0.005, PALE, 3); }
  }
  mb.ball(0, 1.06, -0.54, 0.07, 0.09, 0.06, W, 0, 3, 6);
  for (const [x, y, z] of [[0.1, 1.2, 0.1], [-0.12, 1.19, -0.05], [0.05, 1.21, -0.25], [-0.06, 1.2, 0.26], [0.14, 1.14, -0.15], [-0.15, 1.13, 0.15]]) mb.ball(x, y, z, 0.026, 0.012, 0.026, W, 0, 2, 5);
  return mb.finish();
}
export function buildFox() {
  const mb = new MB(), O = [0.84, 0.46, 0.18], W = [0.95, 0.92, 0.86], Dk = [0.18, 0.13, 0.11];
  mb.ball(0, 0.42, 0, 0.14, 0.15, 0.34, O, 0, 5, 8); mb.ball(0, 0.36, 0.12, 0.11, 0.1, 0.2, W, 0, 4, 7);
  mb.ball(0, 0.58, 0.4, 0.11, 0.1, 0.12, O, 0, 4, 8); mb.limb([0, 0.55, 0.48], [0, 0.51, 0.68], 0.06, 0.018, W, 5); mb.ball(0, 0.515, 0.69, 0.02, 0.018, 0.018, Dk, 0, 2, 5);
  for (const sx of [-1, 1]) { mb.limb([sx * 0.065, 0.64, 0.38], [sx * 0.085, 0.8, 0.36], 0.04, 0.005, O, 4); mb.ball(sx * 0.05, 0.6, 0.5, 0.014, 0.014, 0.012, Dk, 0, 2, 5); for (const z of [0.22, -0.24]) { mb.limb([sx * 0.08, 0.34, z], [sx * 0.08, 0.16, z + 0.02], 0.035, 0.024, O, 4); mb.limb([sx * 0.08, 0.16, z + 0.02], [sx * 0.08, 0, z + 0.03], 0.024, 0.02, Dk, 4); } }
  mb.limb([0, 0.44, -0.3], [0, 0.56, -0.62], 0.07, 0.11, O, 6); mb.limb([0, 0.56, -0.62], [0, 0.66, -0.88], 0.11, 0.06, O, 6); mb.ball(0, 0.68, -0.92, 0.065, 0.065, 0.08, W, 0, 3, 6);
  return mb.finish();
}
export function buildHare(white) {
  const mb = new MB(), B = white ? [0.95, 0.95, 0.95] : [0.60, 0.50, 0.40], W = [0.95, 0.94, 0.9];
  mb.ball(0, 0.17, 0, 0.1, 0.12, 0.19, B, 0, 4, 8); mb.ball(0, 0.16, -0.14, 0.1, 0.11, 0.1, B, 0, 4, 7); mb.ball(0, 0.3, 0.17, 0.075, 0.075, 0.09, B, 0, 4, 7);
  for (const sx of [-1, 1]) { mb.limb([sx * 0.035, 0.35, 0.13], [sx * 0.05, 0.6, 0.06], 0.024, 0.014, B, 4); mb.ball(sx * 0.045, 0.32, 0.23, 0.012, 0.012, 0.01, [0.1, 0.08, 0.08], 0, 2, 5); mb.ball(sx * 0.08, 0.05, 0.1, 0.03, 0.05, 0.05, B, 0, 3, 5); mb.ball(sx * 0.09, 0.05, -0.12, 0.04, 0.05, 0.1, B, 0, 3, 5); }
  mb.ball(0, 0.18, -0.25, 0.05, 0.05, 0.05, W, 0, 3, 6);
  return mb.finish();
}
export function buildTanuki() {
  const mb = new MB(), B = [0.50, 0.43, 0.35], Dk = [0.17, 0.14, 0.13], W = [0.86, 0.82, 0.74];
  mb.ball(0, 0.3, 0, 0.2, 0.2, 0.3, B, 0, 5, 8); mb.ball(0, 0.24, 0.05, 0.16, 0.13, 0.22, mul(W, 0.9), 0, 4, 7);
  mb.ball(0, 0.4, 0.33, 0.15, 0.13, 0.13, B, 0, 4, 8); mb.limb([0, 0.37, 0.4], [0, 0.34, 0.54], 0.07, 0.03, W, 5); mb.ball(0, 0.345, 0.55, 0.022, 0.02, 0.02, Dk, 0, 2, 5);
  for (const sx of [-1, 1]) { mb.ball(sx * 0.07, 0.41, 0.42, 0.05, 0.04, 0.035, Dk, 0, 3, 6); mb.ball(sx * 0.07, 0.415, 0.45, 0.014, 0.014, 0.012, [1.2, 1.0, 0.5], 0, 2, 5); mb.ball(sx * 0.11, 0.52, 0.3, 0.045, 0.045, 0.03, Dk, 0, 3, 6); for (const z of [0.18, -0.18]) mb.limb([sx * 0.11, 0.18, z], [sx * 0.11, 0, z + 0.02], 0.05, 0.04, Dk, 5); }
  mb.limb([0, 0.3, -0.26], [0, 0.34, -0.56], 0.1, 0.12, B, 6); mb.ball(0, 0.35, -0.62, 0.1, 0.1, 0.1, Dk, 0, 3, 6);
  return mb.finish();
}
export function buildOwl() {
  const mb = new MB(), B = [0.52, 0.42, 0.31], Dk = [0.30, 0.24, 0.18], W = [0.86, 0.80, 0.68];
  mb.ball(0, 0.22, 0, 0.14, 0.21, 0.13, B, 0, 5, 8); mb.ball(0, 0.2, 0.05, 0.11, 0.16, 0.1, W, 0, 4, 7); mb.ball(0, 0.48, 0.02, 0.135, 0.115, 0.125, B, 0, 4, 8);
  for (const sx of [-1, 1]) { mb.ball(sx * 0.13, 0.24, -0.02, 0.05, 0.17, 0.11, Dk, 0, 4, 6); mb.ball(sx * 0.055, 0.5, 0.115, 0.045, 0.045, 0.02, W, 0, 3, 7); mb.ball(sx * 0.055, 0.5, 0.13, 0.027, 0.027, 0.014, [1.5, 1.15, 0.3], GLOW, 3, 6); mb.ball(sx * 0.055, 0.5, 0.142, 0.012, 0.012, 0.008, [0.05, 0.05, 0.05], 0, 2, 5); mb.limb([sx * 0.09, 0.57, 0.0], [sx * 0.12, 0.66, -0.02], 0.025, 0.004, Dk, 3); mb.limb([sx * 0.05, 0.02, 0.03], [sx * 0.05, 0.0, 0.1], 0.015, 0.01, [0.8, 0.66, 0.3], 3); }
  mb.limb([0, 0.47, 0.13], [0, 0.43, 0.16], 0.018, 0.004, [0.8, 0.66, 0.3], 4);
  return mb.finish();
}

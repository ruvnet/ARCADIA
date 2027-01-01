// Shapes that are drawn many times: one tile, one brick, one shingle, each made once and put down a thousand times over (solid.js inst).
// Each lies in its own small frame: for what covers a roof, x runs along the eave, y stands off the roof, z points down the slope, and the
// piece begins at its lower edge (z = 0) and runs up under the next course. Sizes are those of real ones.
import { Solid } from './solid.js';

const W = { s: 0, c: [1, 1, 1], vary: 0 }, stuff = (n) => ({ ...W, s: n });
const sheet = (S, prof, z0, z1, lift0, lift1, thick, o = {}) => {      // a bent sheet (prof: [[x, y], ...] left to right), its lower edge at z0, thick there
  const n = prof.length - 1; S.net(n, 1, (i, j) => [prof[i][0], prof[i][1] + (j ? lift1 : lift0), j ? z1 : z0], { grain: 'v' });
  S.net(n, 1, (i, j) => [prof[i][0], prof[i][1] + lift0 - (j ? 0 : thick), z0], { grain: 'u', shade: () => 0.9 });
  if (o.side !== false) S.net(1, 1, (i, j) => [prof[n][0], prof[n][1] + (i ? lift1 : lift0) - (j ? 0 : thick), i ? z1 : z0], { grain: 'u', shade: () => 0.85 });
};
const few = (prof, q) => (q > 0.7 ? prof : prof.filter((_, i) => i === 0 || i === prof.length - 1 || i % 2 === 0 || prof.length < 6));
// the bent tile of an ordinary house: a trough and a roll in one piece, 265 mm of it seen across and 235 mm up the slope
export const PAN = { across: 0.265, up: 0.235 }, ROLL = { across: 0.29, up: 0.25 }, SLATE = { across: 0.26, up: 0.17 }, FLAT = { across: 0.17, up: 0.11 }, SHINGLE = { across: 0.52, up: 0.115 };
const panProfile = [[0, 0.014], [0.024, 0.006], [0.07, 0], [0.12, 0], [0.165, 0.005], [0.2, 0.016], [0.228, 0.03], [0.252, 0.036], [0.276, 0.031], [0.296, 0.017]];
const arc = (r, n, a0 = 0, a1 = Math.PI, cx = 0, cy = 0) => Array.from({ length: n + 1 }, (_, i) => { const a = a1 + (a0 - a1) * i / n; return [cx + Math.cos(a) * r, cy + Math.sin(a) * r]; });
const disc = (S, cx, cy, z, r, n) => { S.net(n, 1, (i, j) => { const a = i / n * Math.PI * 2; return [cx + Math.cos(a) * r * (j ? 0.001 : 1), cy + Math.sin(a) * r * (j ? 0.001 : 1), z]; }, { round: true }); S.net(n, 1, (i, j) => { const a = i / n * Math.PI * 2; return [cx + Math.cos(a) * r, cy + Math.sin(a) * r, j ? z : z - 0.05]; }, { round: true }); };

export const SHAPES = {
  pan: { stuff: 4, make(S, q) { sheet(S, few(panProfile, q), 0, -0.29, 0.034, 0.008, 0.017); } },
  // at the eave: the same tile with a lip hanging over the edge, and a small round face under its roll
  paneave: { stuff: 4, make(S, q) { const P = few(panProfile, q), n = P.length - 1; sheet(S, P, 0.02, -0.27, 0.034, 0.008, 0.017); S.net(n, 1, (i, j) => [P[i][0], P[i][1] + (j ? 0.034 : -0.03 + 0.012 * Math.cos(P[i][0] / 0.265 * 6.28)), 0.024], { grain: 'u' }); disc(S, 0.246, 0.012, 0.034, 0.042, q > 0.7 ? 14 : 8); } },
  // at a gable: the last tile turns down over the barge board
  panverge: { stuff: 4, make(S, q) { sheet(S, [[0, 0.014], [0.05, 0.004], [0.12, 0], [0.18, 0.006], [0.215, 0.012], [0.23, 0.006], [0.236, -0.012], [0.236, -0.085]], 0, -0.29, 0.034, 0.008, 0.017, { side: false }); } },
  pancorner: { stuff: 4, make(S, q) { const P = [[0, 0.014], [0.05, 0.004], [0.12, 0], [0.18, 0.006], [0.215, 0.012], [0.23, 0.006], [0.236, -0.012], [0.236, -0.085]]; sheet(S, P, 0.02, -0.27, 0.034, 0.008, 0.017, { side: false }); S.net(5, 1, (i, j) => [P[i][0], j ? P[i][1] + 0.034 : -0.05, 0.024], { grain: 'u' }); disc(S, 0.2, 0.004, 0.034, 0.046, q > 0.7 ? 14 : 8); } },
  // the older roof of halls and gates: broad shallow tiles, and half-round ones over their joints
  under: { stuff: 4, make(S, q) { sheet(S, arc(0.32, q > 0.7 ? 7 : 4, Math.PI * 1.5 + 0.44, Math.PI * 1.5 - 0.44, 0, 0.32).map(([x, y]) => [x, y + 0.004]).reverse().sort((a, b) => a[0] - b[0]), 0, -0.31, 0.03, 0.008, 0.018, { side: false }); } },
  over: { stuff: 4, make(S, q) { sheet(S, arc(0.074, q > 0.7 ? 8 : 5).map(([x, y]) => [x, y + 0.022]), 0, -0.29, 0.014, 0.004, 0.015, { side: false }); } },
  overeave: { stuff: 4, make(S, q) { const n = q > 0.7 ? 18 : 10; sheet(S, arc(0.076, q > 0.7 ? 8 : 5).map(([x, y]) => [x, y + 0.022]), 0.03, -0.28, 0.016, 0.004, 0.015, { side: false }); const r = [[0.088, 0.02], [0.088, 0.042], [0.078, 0.048], [0.068, 0.042], [0.03, 0.042], [0.022, 0.05], [0.0005, 0.052]]; S.in([1, 0, 0, 0, 0, 1, 0, -1, 0, 0, 0.026, 0], () => { S.lathe(0, 0, r, n); }); } },
  undereave: { stuff: 4, make(S, q) { const n = q > 0.7 ? 7 : 4, P = arc(0.32, n, Math.PI * 1.5 + 0.44, Math.PI * 1.5 - 0.44, 0, 0.32).sort((a, b) => a[0] - b[0]); sheet(S, P, 0.02, -0.29, 0.03, 0.008, 0.018, { side: false }); S.net(n, 1, (i, j) => [P[i][0], P[i][1] + (j ? 0.03 : -0.045), 0.024], { grain: 'u' }); } },
  // the roll along a ridge, laid lengthwise in x
  cap: { stuff: 4, make(S, q) { const n = q > 0.7 ? 8 : 5; S.net(n, 1, (i, j) => { const a = Math.PI * i / n, r = j ? 0.074 : 0.082; return [j ? 0.29 : 0, Math.sin(a) * r, -Math.cos(a) * r]; }, { grain: 'v' }); S.net(n, 1, (i, j) => { const a = Math.PI * (1 - i / n), r = j ? 0.066 : 0.082; return [0, Math.sin(a) * r, -Math.cos(a) * r]; }, {}); } },
  // thin stone, split; plain burnt clay; both lie flat and break joint
  slate: { stuff: 18, make(S) { S.in([1, 0, 0, 0, 0.9994, 0.034, 0, -0.034, 0.9994, 0, 0.012, 0], () => S.box(0.0015, 0, -0.36, 0.2585, 0.008, 0, 0.002, 2, 4 | 16)); } },
  flat: { stuff: 4, make(S) { S.in([1, 0, 0, 0, 0.998, 0.06, 0, -0.06, 0.998, 0, 0.02, 0], () => S.box(0.0015, 0, -0.24, 0.1685, 0.013, 0, 0.0025, 2, 4 | 16)); } },
  // four cedar shingles of uneven width, side by side
  shingle: { stuff: 1, make(S) { S.in([1, 0, 0, 0, 0.9976, 0.07, 0, -0.07, 0.9976, 0, 0.013, 0], () => { const cuts = [0, 0.148, 0.262, 0.421, 0.52], out = [0, 0.004, -0.003, 0.002]; for (let i = 0; i < 4; i++) leafOf(S, cuts[i] + 0.0015, cuts[i + 1] - 0.0015, -0.3, out[i], 0.009, 0.002); }); } },
  // bricks of 215 by 102 by 65 mm, seen from in front: the long side, the short side; and a rough block of stone
  stretcher: { stuff: 7, make(S) { faced(S, 0.215); } },
  header: { stuff: 7, make(S) { faced(S, 0.1025); } },
  rubble: { stuff: 6, make(S, q) { pillow(S, 0, q); } }, rubble2: { stuff: 6, make(S, q) { pillow(S, 3.7, q); } }, rubble3: { stuff: 6, make(S, q) { pillow(S, 8.1, q); } },
  // a stone of a dry wall or a stream's edge, about a metre across, to be made smaller; a leaf; a tuft of moss
  cobble: { stuff: 6, make(S, q) { boulder(S, 1.3, q > 0.7 ? 9 : 6); } }, cobble2: { stuff: 6, make(S, q) { boulder(S, 5.9, q > 0.7 ? 9 : 6); } },
  fallen: { stuff: 17, make(S) { const p = [[0, 0], [0.32, 0.3], [0.36, 0.62], [0, 1], [-0.36, 0.62], [-0.32, 0.3]], y = [0, 0.05, 0.12, 0.05, 0.1, 0.06]; for (const s of [1, -1]) { const id = p.map(([x, z], i) => S.v(x, y[i], z, 0, s, 0, z, x)); for (let i = 1; i < 5; i++) { if (s < 0) S.t(id[0], id[i], id[i + 1]); else S.t(id[0], id[i + 1], id[i]); } } } },
  // a pebble, half in the ground: five sides and a top
  pebble: { stuff: 6, make(S) { const n = 5, r = [1, 0.78, 0.001], y = [-0.12, 0.3, 0.42]; S.net(n, 2, (i, j) => { const a = -i / n * Math.PI * 2, k = r[j] * (0.86 + 0.16 * Math.sin(a * 2 + 1) + 0.08 * Math.cos(a * 3)); return [Math.cos(a) * k * 0.5, y[j], Math.sin(a) * k * 0.42]; }, { round: true }); } },
  tuft: { stuff: 17, make(S, q) { const n = q > 0.7 ? 9 : 6; S.net(n, 3, (i, j) => { const a = i / n * Math.PI * 2, r = [1, 0.86, 0.5, 0.001][j] * (0.86 + 0.14 * Math.sin(a * 3 + 1)); return [Math.cos(-a) * r * 0.5, [0, 0.2, 0.34, 0.38][j], Math.sin(-a) * r * 0.5]; }, { round: true }); } },
  bamboo: { stuff: 14, make(S, q) { S.rod([0, 0, 0], [0, 1, 0], 0.5, 0.5, q > 0.7 ? 8 : 5, 0); } },
  baluster: { stuff: 13, make(S, q) { S.lathe(0, 0, [[0.5, 0], [0.5, 0.06, 1], [0.3, 0.08], [0.42, 0.16], [0.5, 0.28], [0.36, 0.44], [0.24, 0.6], [0.3, 0.8], [0.4, 0.88], [0.3, 0.92], [0.5, 0.94, 1], [0.5, 1]], q > 0.7 ? 12 : 8); } },
};
// a stone with its face to the front, 1 by 1, a little fat in the middle and its corners knocked off
function pillow(S, k, q) {
  const U = q > 0.7 ? [0, 0.06, 0.36, 0.68, 0.94, 1] : [0, 0.07, 0.93, 1], n = U.length - 1, h = (i, j) => { const s = Math.sin(i * 12.9 + j * 78.2 + k) * 43758.5; return s - Math.floor(s) - 0.5; };
  S.net(n, n, (i, j) => { const ei = i === 0 || i === n, ej = j === 0 || j === n, ri = i === 1 || i === n - 1, rj = j === 1 || j === n - 1, cut = (ei || ri) && (ej || rj) ? 0.045 + 0.05 * (h(i > 1 ? 1 : 0, j > 1 ? 5 : 4) + 0.5) : 0, x = U[i] + (i < n / 2 ? cut : -cut) + (ei || ri ? h(i, j) * 0.022 : h(i, j) * 0.1), y = U[j] + (j < n / 2 ? cut : -cut) + (ej || rj ? h(j, i + 9) * 0.03 : h(j, i + 9) * 0.1); return [x, y, ei || ej ? -0.05 : ri || rj ? 0.012 : 0.026 + h(i + 3, j + 5) * 0.02]; }, { grain: 'u' });
}
// the face of a brick with its edges broken, as far back as the mortar; the rest of it nobody sees
function faced(S, w) { const h = 0.065, b = 0.0045, z = -0.0095, q = (a, n, lay) => { const i = S.v(...a[0], ...n, ...lay(a[0])); for (let k = 1; k < 4; k++) S.v(...a[k], ...n, ...lay(a[k])); S.t(i, i + 1, i + 2); S.t(i, i + 2, i + 3); }, at = (p) => [p[0], p[1]], F = [[b, b, 0], [w - b, b, 0], [w - b, h - b, 0], [b, h - b, 0]], B = [[0, 0, z], [w, 0, z], [w, h, z], [0, h, z]], N = [[0, -0.9, 0.43], [0.9, 0, 0.43], [0, 0.9, 0.43], [-0.9, 0, 0.43]]; q(F, [0, 0, 1], at); for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; q([B[i], B[j], F[j], F[i]], N[i], at); } }
// a thin leaf of wood that lies under the next: its top, its lower edge with the corner broken, its two sides
function leafOf(S, x0, x1, z0, z1, t, b) { const q = (a, n) => { const i = S.v(...a[0], ...n, -a[0][2], a[0][0]); for (let k = 1; k < 4; k++) S.v(...a[k], ...n, -a[k][2], a[k][0]); S.t(i, i + 1, i + 2); S.t(i, i + 2, i + 3); }; S.piece(x0, 0, 0); q([[x0, t, z1 - b], [x1, t, z1 - b], [x1, t, z0], [x0, t, z0]], [0, 1, 0]); q([[x0, t - b, z1], [x1, t - b, z1], [x1, t, z1 - b], [x0, t, z1 - b]], [0, 0.707, 0.707]); q([[x0, 0, z1], [x1, 0, z1], [x1, t - b, z1], [x0, t - b, z1]], [0, 0, 1]); q([[x1, 0, z1], [x1, 0, z0], [x1, t, z0], [x1, t, z1]], [1, 0, 0]); q([[x0, 0, z0], [x0, 0, z1], [x0, t, z1], [x0, t, z0]], [-1, 0, 0]); }
function boulder(S, k, n) { const h = (a, b) => 0.82 + 0.13 * Math.sin(a * 2 + k) + 0.09 * Math.sin(a * 3 + b * 4 + k * 2.3) + 0.07 * Math.cos(b * 5 + k * 1.7 + a); S.net(n, Math.max(4, n - 3), (i, j) => { const m = Math.max(4, n - 3), a = -i / n * Math.PI * 2, b = (j / m - 0.5) * Math.PI, r = 0.5 * h(-a, b); return [Math.cos(a) * Math.cos(b) * r, Math.sin(b) * r * 0.72, Math.sin(a) * Math.cos(b) * r]; }, { round: true }); }

const made = new Map();
// a shape's mesh. fine: 1 as it is, less for a phone (rounder things have fewer sides)
export function shape(name, fine = 1) {
  const q = fine > 0.7 ? 1 : 0.5, key = name + q; let m = made.get(key); if (m) return m; const d = SHAPES[name]; if (!d) throw new Error('no shape called ' + name);
  const S = new Solid({ level: 0 }); S.of(stuff(d.stuff)); S.vary = 0; d.make(S, q); m = S.done(); m.stuff = d.stuff; m.aux = m.aux.slice(); made.set(key, m); return m;
}
export const triangles = (name, fine) => shape(name, fine).k / 3;

// The maps the shader reads: what place.js says of the land, laid down as small pictures of four bytes a point.
//
//   the near maps   a quarter of a metre a point, over a square that goes with the eye and wraps round on itself (a point of the land always
//                   lies at the same place of the picture, so nothing slides when it moves on)
//   the wide maps   the whole land, as fine as the picture allows
//   what is in them     place: how tall, how thick, how far to the nearest thing, how deep in shade      groom: combed which way (2), which mixture, how moist
//                   seen (wide only): the colour of the meadow there as it looks from far off, and how much of the ground it hides
//
//   const F = createField({ place, table, near: 512, wide: 512, seed });
//   F.wide()                     the whole land, all at once (when a world is built)
//   F.move(x, z)  F.work(ms)     the eye is here; fill plots, nearest first, for so long and no longer (what comes back: how many were finished). F.ready: metres round the eye that are filled
//   F.stale(x0, z0, x1, z1)      something changed there: those plots are filled again when their turn comes, and stand as they are until then
//   F.sample(x, z, out)          what the shader reads there: { tall, thick, room, shade, wx, wz, moist }   F.mixAt(x, z)
//   F.tiles                      for each square of TILE metres: the thickest, the tallest, the lowest and highest ground in it (list.js); F.tiles.finer[1..4]: the same for its quarters, their quarters and so on, down to a metre
//                                (two or four on a large land)
//   F.dirty                      { near, wide }: what must be sent to the card again
import { TILE, lump, even } from './numbers.js';
import { MIXTURE_IDS } from './mixtures.js';

export const POINT = 0.25, PLOT = 32, PLOT_M = POINT * PLOT;       // metres a point of the near maps; points a side of a plot; metres a plot
export const MARGIN = POINT * Math.SQRT1_2;                         // how far a root keeps from things: half a point's diagonal. (The room of a place read from between four points is never more than what it truly is plus this, so nothing roots inside a thing.)
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), sm = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }, wrap = (i, n) => ((i % n) + n) % n;
export const HIGH = 2.5, THICK = 1.6;                                // the most a byte of height and of thickness stand for

// How the meadow looks from far off where the place is like this: the mixture's colour, darker and greener where it is moist, bleached where it is dry, lower down the blade where it was cut
// `at` 0..1: which of its kinds do best just there (S.blade in sow.js: a tussock is of the kind at 0.7 of this and 0.3 of its own chance, and a blade in five of any)
export const OWN = 0.22, LUMP = 5.5, whichAt = (x, z, seed) => even(lump(x, z, LUMP, seed + 31)) * 0.7;
const M3 = [0, 0, 0];
export function seen(table, id, q, out, at = -1) {
  let m = table.mean[id]; if (at >= 0) { const { cum, of } = table.each[id]; M3[0] = M3[1] = M3[2] = 0; for (let k = 0, from = 0; k < of.length; k++) { const share = (1 - OWN) * Math.max(0, Math.min(cum[k], at + 0.3) - Math.max(from, at)) / 0.3 + OWN * (cum[k] - from), c = of[k]; from = cum[k]; M3[0] += c[0] * share; M3[1] += c[1] * share; M3[2] += c[2] * share; } m = M3; }
  const dry = clamp(-q.moist, 0, 1), wet = clamp(q.moist, 0, 1), low = 1 - sm(0.03, 0.30, q.tall), k = (1 - 0.16 * wet) * (1 + 0.13 * dry) * (1 - 0.42 * q.shade) * (1 + 0.05 * low);
  out[0] = m[0] * k * (1 + 0.30 * dry - 0.14 * wet - 0.10 * low); out[1] = m[1] * k * (1 + 0.06 * dry + 0.03 * wet); out[2] = m[2] * k * (1 + 0.22 * dry - 0.02 * wet - 0.12 * low);
  out[3] = clamp(q.thick / 0.62, 0, 1) * sm(0.004, 0.03, q.tall) * sm(-0.1, 0.3, q.room); return out;
}

export function createField(o) {
  let { place, table } = o; const seed = o.seed || 1, lie = place.lie, half = lie.half, N = o.near || 512, W = o.wide || 512, n = N / PLOT, q = { tall: 0, thick: 0, room: 0, shade: 0, moist: 0, wx: 0, wz: 0, mix: 0 }, col = [0, 0, 0, 0];
  const F = { N, W, half, span: N * POINT, cell: 2 * half / W, place: new Uint8Array(N * N * 4), groom: new Uint8Array(N * N * 4), widePlace: new Uint8Array(W * W * 4), wideGroom: new Uint8Array(W * W * 4), wideSeen: new Uint8Array(W * W * 4), dirty: { near: false, wide: false }, ready: 0, made: 0, laid: 0, x: 0, z: 0 };      // (made: plots filled, laid: points of the wide maps worked out, since it was made)
  const put = (A, B, k) => { A[k] = Math.round(Math.sqrt(clamp(q.tall / HIGH, 0, 1)) * 255); A[k + 1] = Math.round(clamp(q.thick / THICK, 0, 1) * 255); A[k + 2] = Math.round(clamp((q.room + 0.5) / 2, 0, 1) * 255); A[k + 3] = Math.round(clamp(q.shade, 0, 1) * 255);
    B[k] = Math.round(128 + clamp(q.wx, -1, 1) * 127); B[k + 1] = Math.round(128 + clamp(q.wz, -1, 1) * 127); B[k + 2] = q.mix; B[k + 3] = Math.round(128 + clamp(q.moist, -1, 1) * 127); };

  // ---- the whole land. (Where a point stands for more ground than a thing is wide, the thing is not missed: the room of a place is a distance)
  const T = F.tiles = { n: Math.ceil(half / TILE) * 2, of: null, thick: null, tall: null, lo: null, hi: null }, most = T.n * T.n; T.of = T.n / 2; T.thick = new Float32Array(most); T.tall = new Float32Array(most); T.lo = new Float32Array(most); T.hi = new Float32Array(most);
  // (a list that went by what a whole square has at most would ask after three blades for each that is there: patches are thin and thick within two metres, and a slope is ten metres high within sixteen)
  const deepest = T.n <= 32 ? 4 : T.n <= 64 ? 3 : T.n <= 128 ? 2 : 1; T.finer = [null]; for (let d = 1; d <= deepest; d++) { const m = T.n << d; T.finer.push({ n: m, thick: new Float32Array(m * m), tall: new Float32Array(m * m), lo: new Float32Array(m * m), hi: new Float32Array(m * m) }); }
  // (how high the ground is at the corners of the smallest of them, and at their sides and middles unless the ground's own triangles meet only at such corners; each point is asked for once and used by all that meet in it)
  const parts = lie.flat || Number.isInteger(lie.size / lie.n / (TILE / (1 << deepest))) ? 1 : 2, rise = new Float64Array(((parts << deepest) + 1) ** 2);
  const finerOf = (ti, tj) => { const e = T.finer[deepest], s = 1 << deepest, size = TILE / s, a0 = (ti + T.of) * s, b0 = (tj + T.of) * s, near = lie.near, flat = lie.flat, w = parts * s + 1; if (!flat) for (let v = 0, k = 0; v < w; v++) for (let u = 0; u < w; u++) rise[k++] = near(ti * TILE + u * size / parts, tj * TILE + v * size / parts);
    for (let b = 0; b < s; b++) for (let a = 0; a < s; a++) { const x0 = ti * TILE + a * size, z0 = tj * TILE + b * size, k = (b0 + b) * e.n + a0 + a, i0 = clamp(Math.floor((x0 + half) / F.cell - 0.5), 0, W - 1), i1 = clamp(Math.ceil((x0 + size + half) / F.cell - 0.5), 0, W - 1), j0 = clamp(Math.floor((z0 + half) / F.cell - 0.5), 0, W - 1), j1 = clamp(Math.ceil((z0 + size + half) / F.cell - 0.5), 0, W - 1); let g = 0, t = 0; for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const c = (j * W + i) * 4; if (F.widePlace[c + 1] > g) g = F.widePlace[c + 1]; if (F.widePlace[c] > t) t = F.widePlace[c]; } e.thick[k] = g / 255 * THICK; e.tall[k] = (t / 255) ** 2 * HIGH;
      if (flat) { e.lo[k] = e.hi[k] = 0; continue; } let lo = 1e9, hi = -1e9; for (let v = 0, r = parts * (b * w + a); v <= parts; v++, r += w) for (let u = 0; u <= parts; u++) { const y = rise[r + u]; if (y < lo) lo = y; if (y > hi) hi = y; } e.lo[k] = lo - 0.05 - size * 0.04; e.hi[k] = hi + 0.05 + size * 0.04; }
    for (let d = deepest - 1; d >= 1; d--) { const f = T.finer[d + 1], c = T.finer[d], m = 1 << d; for (let b = (tj + T.of) * m; b < (tj + T.of + 1) * m; b++) for (let a = (ti + T.of) * m; a < (ti + T.of + 1) * m; a++) { const k = b * c.n + a, p = 2 * b * f.n + 2 * a, q = p + f.n; c.thick[k] = Math.max(f.thick[p], f.thick[p + 1], f.thick[q], f.thick[q + 1]); c.tall[k] = Math.max(f.tall[p], f.tall[p + 1], f.tall[q], f.tall[q + 1]); c.lo[k] = Math.min(f.lo[p], f.lo[p + 1], f.lo[q], f.lo[q + 1]); c.hi[k] = Math.max(f.hi[p], f.hi[p + 1], f.hi[q], f.hi[q + 1]); } } };
  const wideRow = (j, i0, i1) => { const z = -half + (j + 0.5) * F.cell; for (let i = i0; i <= i1; i++) { const x = -half + (i + 0.5) * F.cell, k = (j * W + i) * 4; place.at(x, z, q); const keep = F.cell * Math.SQRT1_2 - MARGIN, room = q.room; if (keep > 0) q.room -= keep; put(F.widePlace, F.wideGroom, k); q.room = room; seen(table, MIXTURE_IDS[q.mix], q, col, whichAt(x, z, seed)); F.wideSeen[k] = Math.round(Math.sqrt(clamp(col[0], 0, 1)) * 255); F.wideSeen[k + 1] = Math.round(Math.sqrt(clamp(col[1], 0, 1)) * 255); F.wideSeen[k + 2] = Math.round(Math.sqrt(clamp(col[2], 0, 1)) * 255); F.wideSeen[k + 3] = Math.round(col[3] * 255); } };
  const tileOf = (ti, tj) => { const k = (tj + T.of) * T.n + ti + T.of, x0 = ti * TILE, z0 = tj * TILE, i0 = clamp(Math.floor((x0 + half) / F.cell) - 1, 0, W - 1), i1 = clamp(Math.ceil((x0 + TILE + half) / F.cell) + 1, 0, W - 1), j0 = clamp(Math.floor((z0 + half) / F.cell) - 1, 0, W - 1), j1 = clamp(Math.ceil((z0 + TILE + half) / F.cell) + 1, 0, W - 1); let g = 0, t = 0, lo = 1e9, hi = -1e9;
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const c = (j * W + i) * 4; if (F.widePlace[c + 1] > g) g = F.widePlace[c + 1]; if (F.widePlace[c] > t) t = F.widePlace[c]; }
    const step = lie.flat ? TILE : Math.min(4, 2 * half / lie.n); for (let z = z0; z <= z0 + TILE + 0.01; z += step) for (let x = x0; x <= x0 + TILE + 0.01; x += step) { const y = lie.near(x, z); if (y < lo) lo = y; if (y > hi) hi = y; }
    T.thick[k] = g / 255 * THICK; T.tall[k] = (t / 255) ** 2 * HIGH; T.lo[k] = lo - (lie.flat ? 0 : 0.4); T.hi[k] = hi + (lie.flat ? 0 : 0.4); finerOf(ti, tj); };
  F.wide = (x0 = -half, z0 = -half, x1 = half, z1 = half) => { const at = (v, d) => clamp((d < 0 ? Math.floor : Math.ceil)((v + half) / F.cell) + d, 0, W - 1), a = at(z0, -1), b = at(z1, 1), c = at(x0, -1), e = at(x1, 1); for (let j = a; j <= b; j++) wideRow(j, c, e); F.laid += (b - a + 1) * (e - c + 1); for (let j = clamp(Math.floor(z0 / TILE) - 1, -T.of, T.of - 1); j <= clamp(Math.floor(z1 / TILE) + 1, -T.of, T.of - 1); j++) for (let i = clamp(Math.floor(x0 / TILE) - 1, -T.of, T.of - 1); i <= clamp(Math.floor(x1 / TILE) + 1, -T.of, T.of - 1); i++) tileOf(i, j); F.dirty.wide = true; };

  // ...or little by little, for a change that nobody is to wait for: a row of the maps (F.W of them, from -half towards +z), and the squares over a stretch of it. F.dirty.wide is for the caller to set
  F.row = (j) => wideRow(clamp(j, 0, W - 1), 0, W - 1); F.tilesOf = (z0, z1) => { for (let j = clamp(Math.floor(z0 / TILE) - 1, -T.of, T.of - 1); j <= clamp(Math.floor(z1 / TILE) + 1, -T.of, T.of - 1); j++) for (let i = -T.of; i < T.of; i++) tileOf(i, j); };
  // (all of the wide maps for the first time, a few rows at a time: what it hands back is how much of it is done, 0 to 1)
  F.whole = function* () { for (let j = 0; j < W; j++) { wideRow(j, 0, W - 1); if (j % 3 === 2) yield 0.8 * j / W; } F.laid += W * W; for (let j = -T.of; j < T.of; j++) { for (let i = -T.of; i < T.of; i++) tileOf(i, j); yield 0.8 + 0.2 * (j + T.of) / (2 * T.of); } F.dirty.wide = true; };

  // ---- the near maps, plot by plot
  const own = new Int32Array(n * n * 2).fill(1 << 30), old = new Uint8Array(n * n), order = []; for (let j = -n / 2; j < n / 2; j++) for (let i = -n / 2; i < n / 2; i++) order.push([i, j, Math.max(Math.abs(i + 0.5), Math.abs(j + 0.5)), Math.hypot(i + 0.5, j + 0.5)]); order.sort((a, b) => a[2] - b[2] || a[3] - b[3]);
  // (a few rows at a time, so that a slow device does not give more of a frame to it than it is told to: a plot is made when its last row is)
  const ROWS = 4; let row = 0; const rows = (pi, pj) => { const ox = wrap(pi, n) * PLOT, oz = wrap(pj, n) * PLOT, to = Math.min(PLOT, row + ROWS); for (let j = row; j < to; j++) { const z = (pj * PLOT + j + 0.5) * POINT; let k = ((oz + j) * N + ox) * 4; for (let i = 0; i < PLOT; i++, k += 4) { place.at((pi * PLOT + i + 0.5) * POINT, z, q); put(F.place, F.groom, k); } } row = to; if (row < PLOT) return false; const s = wrap(pj, n) * n + wrap(pi, n); own[s * 2] = pi; own[s * 2 + 1] = pj; old[s] = 0; F.made++; F.dirty.near = true; row = 0; return true; };
  let at = 0, ci = 1 << 29, cj = 1 << 29, pending = false;
  F.move = (x, z) => { F.x = x; F.z = z; const i = Math.round(x / PLOT_M), j = Math.round(z / PLOT_M); if (i !== ci || j !== cj) { ci = i; cj = j; at = row = 0; pending = true; } };
  // fill what is missing, nearest first. A plot out of the land is filled too (with nothing), once: it costs next to nothing
  F.work = (ms = 1, clock = () => performance.now()) => {
    if (!pending) return 0; const t0 = clock(); let did = 0, some = false;
    while (at < order.length) { const o1 = order[at], pi = ci + o1[0], pj = cj + o1[1], s = wrap(pj, n) * n + wrap(pi, n); if (own[s * 2] === pi && own[s * 2 + 1] === pj && !old[s]) { at++; continue; } if (some && clock() - t0 >= ms) break; some = true; if (rows(pi, pj)) { at++; did++; } }
    if (at >= order.length) { pending = false; F.ready = N * POINT / 2 - PLOT_M; } else F.ready = Math.max(0, (order[at][2] - 0.5) * PLOT_M - PLOT_M * 0.5);
    return did;
  };
  F.stale = (x0 = -1e9, z0 = -1e9, x1 = 1e9, z1 = 1e9) => { for (let s = 0; s < n * n; s++) { const x = own[s * 2] * PLOT_M, z = own[s * 2 + 1] * PLOT_M; if (x < x1 + POINT && x + PLOT_M > x0 - POINT && z < z1 + POINT && z + PLOT_M > z0 - POINT) old[s] = 1; } at = row = 0; pending = true; };
  F.waiting = () => pending;
  F.of = (p, t) => { place = p; table = t; };      // from now on by these rules: what is stale is filled by them

  // ---- what the shader reads: between four points, in the near maps near the eye and in the wide ones beyond
  const four = (A, B, u, v, n1, round, out) => { u -= 0.5; v -= 0.5; const i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, X = (k) => (round ? wrap(k, n1) : clamp(k, 0, n1 - 1)), p = (X(j) * n1 + X(i)) * 4, r = (X(j) * n1 + X(i + 1)) * 4, s = (X(j + 1) * n1 + X(i)) * 4, t = (X(j + 1) * n1 + X(i + 1)) * 4, w = [(1 - a) * (1 - b), a * (1 - b), (1 - a) * b, a * b], g = (M, c) => (M[p + c] * w[0] + M[r + c] * w[1] + M[s + c] * w[2] + M[t + c] * w[3]) / 255;
    const h = g(A, 0); out.tall = h * h * HIGH; out.thick = g(A, 1) * THICK; out.room = g(A, 2) * 2 - 0.5; out.shade = g(A, 3); out.wx = (g(B, 0) - 128 / 255) * 255 / 127; out.wz = (g(B, 1) - 128 / 255) * 255 / 127; out.moist = (g(B, 3) - 128 / 255) * 255 / 127; return out; };
  F.isNear = (x, z) => Math.max(Math.abs(x - F.x), Math.abs(z - F.z)) < F.ready;
  F.sample = (x, z, out) => (F.isNear(x, z) ? four(F.place, F.groom, x / POINT, z / POINT, N, true, out) : four(F.widePlace, F.wideGroom, (x + half) / F.cell, (z + half) / F.cell, W, false, out));
  F.mixAt = (x, z) => (F.isNear(x, z) ? F.groom[(wrap(Math.floor(z / POINT), N) * N + wrap(Math.floor(x / POINT), N)) * 4 + 2] : F.wideGroom[(clamp(Math.floor((z + half) / F.cell), 0, W - 1) * W + clamp(Math.floor((x + half) / F.cell), 0, W - 1)) * 4 + 2]);
  return F;
}

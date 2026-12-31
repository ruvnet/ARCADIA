// White water close by: a picture of its own, made in the page the first time a world has waves that break. A heap of round lumps in three sizes, the small ones on the large, as
// tumbling foam has them. It repeats without a seam.    froth(n) -> { n, data, slope }
//   red, green: how it leans along x and y, 0.5 for level, `slope` at either end      blue: how high it stands      alpha: threads, long along y: what runs down the front of falling water
// spatter(n) -> { n, data }      four cards side by side in one picture, two by two (red: how much of it hides what is behind, green: how it stands to the light from above):
//   drops flung out, drawn out along y      finer ones, more of them      a puff of mist      torn water, a sheet with holes on its way to drops
import { rng } from '../math.js';

// (both are made in steps, a few milliseconds each, for a page that is being looked at: ahead.js. frothSteps, spatterSteps yield how far along they are)
export const atOnce = (it) => { for (;;) { const r = it.next(); if (r.done) return r.value; } }, froth = (n, seed) => atOnce(frothSteps(n, seed)), spatter = (n, seed) => atOnce(spatterSteps(n, seed));
const PIECE = 24;      // (rows of a picture done at a time)

export function* frothSteps(n = 256, seed = 77) {
  const h = new Float32Array(n * n), th = new Float32Array(n * n);
  // round lumps, one to a cell: the top of each is a ball, and of two that meet the higher one is seen
  const lumps = function* (c, share, s) { const R = rng(s), p = Array.from({ length: c * c }, () => [R(), R(), 0.62 + R() * 0.55, R()]); for (let j = 0; j < n; j++) { if (j % PIECE === PIECE - 1) yield; for (let i = 0; i < n; i++) { const u = i / n * c, v = j / n * c, a = Math.floor(u), b = Math.floor(v); let top = 0; for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) { const q = p[((b + dj + c) % c) * c + (a + di + c) % c], x = a + di + q[0] - u, y = b + dj + q[1] - v, r = q[2], d = r * r - x * x - y * y; if (d > 0) top = Math.max(top, Math.sqrt(d) * (0.75 + 0.35 * q[3])); } h[j * n + i] += top * share; } } };
  let step = 0; for (const [c, share, s] of [[5, 0.52, seed], [12, 0.30, seed + 1], [29, 0.15, seed + 2]]) for (const _ of lumps(c, share, s)) { void _; yield 0.7 * ++step / (3 * n / PIECE); }
  { const R = rng(seed + 3), lat = (c, d) => { const v = Array.from({ length: c * d }, () => R()); return (i, j) => { const u = i / n * c, w = j / n * d, a = Math.floor(u), b = Math.floor(w), f = u - a, g = w - b, s = f * f * (3 - 2 * f), t = g * g * (3 - 2 * g), at = (x, y) => v[(y % d) * c + x % c]; return (at(a, b) * (1 - s) + at(a + 1, b) * s) * (1 - t) + (at(a, b + 1) * (1 - s) + at(a + 1, b + 1) * s) * t; }; }, A = lat(23, 3), B = lat(51, 6), C = lat(9, 2), D = lat(97, 13); for (let j = 0; j < n; j++) { if (j % PIECE === 0) yield 0.7 + 0.25 * j / n; for (let i = 0; i < n; i++) th[j * n + i] = A(i, j) * 0.38 + B(i, j) * 0.30 + C(i, j) * 0.18 + D(i, j) * 0.14; } } yield 0.96;
  const data = new Uint8Array(n * n * 4), byte = (v) => Math.max(0, Math.min(255, Math.round(v * 255))); let lo = 1e9, hi = -1e9, sq = 0; for (const v of h) { lo = Math.min(lo, v); hi = Math.max(hi, v); } const sx = new Float32Array(n * n), sy = new Float32Array(n * n), k = n / (2 * 5);      // (slopes against the width of a large lump)
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const q = j * n + i; sx[q] = (h[j * n + (i + 1) % n] - h[j * n + (i + n - 1) % n]) * k; sy[q] = (h[((j + 1) % n) * n + i] - h[((j + n - 1) % n) * n + i]) * k; sq += sx[q] * sx[q] + sy[q] * sy[q]; }
  const SPAN = 3.2 * Math.sqrt(sq / (n * n) / 2); for (let q = 0; q < n * n; q++) { data[q * 4] = byte(sx[q] / (2 * SPAN) + 0.5); data[q * 4 + 1] = byte(sy[q] / (2 * SPAN) + 0.5); data[q * 4 + 2] = byte((h[q] - lo) / (hi - lo)); data[q * 4 + 3] = byte((th[q] - 0.25) / 0.5); }
  return { n, data, slope: SPAN };
}

export function* spatterSteps(n = 256, seed = 31) {
  const data = new Uint8Array(n * n * 4), h = n / 2, put = (x, y, c, l) => { const o = (y * n + x) * 4; data[o] = Math.max(data[o], Math.min(255, Math.round(c * 255))); data[o + 1] = Math.max(data[o + 1], Math.min(255, Math.round(l * 255))); data[o + 2] = data[o]; data[o + 3] = 255; };
  // (drops lie in a ring of room round the middle, thinner towards the edge, so that the card itself is never seen)
  const drops = (cx, cy, many, small, large, long, s) => { const R = rng(s); for (let k = 0; k < many; k++) { const a = R() * 6.2832, d = Math.sqrt(R()) * 0.43 * h, x = cx + h / 2 + Math.cos(a) * d, y = cy + h / 2 + Math.sin(a) * d, r = (small + (large - small) * R() ** 3) * h, l = r * (1 + long * R()), show = 0.55 + 0.45 * R(); for (let j = Math.floor(y - l - 1); j <= y + l + 1; j++) for (let i = Math.floor(x - r - 1); i <= x + r + 1; i++) { if (i < cx + 1 || j < cy + 1 || i >= cx + h - 1 || j >= cy + h - 1) continue; const u = (i - x) / r, v = (j - y) / l, q = 1 - Math.sqrt(u * u + v * v), w = Math.min(1, Math.max(0, q * r * 0.9 + 0.12)); if (w > 0.02) put(i, j, w * show, 0.95 - 0.4 * (v * 0.5 + 0.5)); } } };
  drops(0, 0, 110, 0.005, 0.019, 2.2, seed); yield 0.05; drops(h, 0, 280, 0.004, 0.0125, 1.7, seed + 1); yield 0.1;
  // soft heaps for mist, and a net with holes for water that is being torn
  const R = rng(seed + 2), lat = (c) => { const v = Array.from({ length: c * c }, () => R()); return (x, y) => { const u = x * c, w = y * c, a = Math.floor(u), b = Math.floor(w), f = u - a, g = w - b, s = f * f * (3 - 2 * f), t = g * g * (3 - 2 * g), at = (i, j) => v[((j % c + c) % c) * c + ((i % c) + c) % c]; return (at(a, b) * (1 - s) + at(a + 1, b) * s) * (1 - t) + (at(a, b + 1) * (1 - s) + at(a + 1, b + 1) * s) * t; }; }, N = [lat(4), lat(8), lat(16), lat(32)], fog = (x, y) => N[0](x, y) * 0.42 + N[1](x, y) * 0.28 + N[2](x, y) * 0.18 + N[3](x, y) * 0.12;
  for (let j = 0; j < h; j++) { if (j % 8 === 0) yield 0.1 + 0.9 * j / h; for (let i = 0; i < h; i++) { const x = (i + 0.5) / h, y = (j + 0.5) / h, d = Math.hypot(x - 0.5, y - 0.5) * 2, f = fog(x, y), round = Math.max(0, 1 - d * d), puff = Math.max(0, Math.min(1, f * 2.6 - 0.95 + round * 0.35)) * Math.pow(round, 1.3), up = N[0](x, (y + 0.12) % 1) - N[0](x, y) + (N[1](x, (y + 0.06) % 1) - N[1](x, y)) * 0.5; put(i, j + h, puff, Math.max(0.5, 0.80 + (0.5 - y) * 0.30 - up * 0.22));
    const cell = Math.abs(N[1](x, y * 0.55) - 0.5) * 3.4 + Math.abs(N[2](x, y * 0.6) - 0.5) * 1.5, net = Math.max(0, 1 - cell) ** 1.4, torn = Math.max(0, Math.min(1, (net * 1.5 + f * 0.35 - 0.34) * round * 1.5)); put(i + h, j + h, torn, 0.55 + f * 0.4 + (0.5 - y) * 0.2); } }
  return { n, data };
}

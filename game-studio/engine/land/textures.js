// Small pictures the land and the water are detailed with, made in the page the first time a world needs them (a few hundredths of a
// second each) and kept for as long as it is open. Every one of them repeats without a seam. Nothing here knows of the renderer: each
// comes as bytes, four to a place, and engine/land/water.js and ground.js make textures of them.
//
//   ripples(n) -> { n, data, slope }   wind on water: which way the surface leans, how rough it is there, and where it is breaking
//   foam(n)    -> { n, data }          foam: a net of bubbles at three sizes, and the patches it lies in
//   grain(n)   -> { n, data }          soil, rubble, streaks and broad patches, one to a channel
//   cliff(n)   -> { n, data }          rock seen from the side: blocks, the cracks between them, stains
import { rng } from '../math.js';

// ---- a small Fourier transform, in place: re and im hold n numbers each, n a power of two; stride and start pick a row or a column
function fft(re, im, n, start, stride, cos, sin) {
  for (let i = 1, j = 0; i < n; i++) { let bit = n >> 1; for (; j & bit; bit >>= 1) j ^= bit; j ^= bit; if (i < j) { const a = start + i * stride, b = start + j * stride; let t = re[a]; re[a] = re[b]; re[b] = t; t = im[a]; im[a] = im[b]; im[b] = t; } }
  for (let len = 2; len <= n; len <<= 1) { const half = len >> 1, step = n / len;
    for (let i = 0; i < n; i += len) for (let k = 0; k < half; k++) { const c = cos[k * step], s = sin[k * step], a = start + (i + k) * stride, b = a + half * stride, x = re[b] * c - im[b] * s, y = re[b] * s + im[b] * c; re[b] = re[a] - x; im[b] = im[a] - y; re[a] += x; im[a] += y; } }
}
function fft2(re, im, n) { const cos = new Float64Array(n / 2), sin = new Float64Array(n / 2); for (let i = 0; i < n / 2; i++) { cos[i] = Math.cos(2 * Math.PI * i / n); sin[i] = Math.sin(2 * Math.PI * i / n); } for (let j = 0; j < n; j++) fft(re, im, n, j * n, 1, cos, sin); for (let i = 0; i < n; i++) fft(re, im, n, i, n, cos, sin); }
const byte = (v) => Math.max(0, Math.min(255, Math.round(v * 255)));

// Wind on water. A sum of every wave that fits the tile whole, from a fourth of its width down to a twenty-eighth: strongest along +x (the way
// the wind goes), fading to nothing across it, each with a phase of its own. So the crests lie long across the wind, as they do.
//   red, green: the slope along x and z, 0.5 for level, `slope` times as steep as the average at either end;   blue: the square of the
//   slope there (averaged with the picture's smaller copies, it says how much roughness a far view has lost);   alpha: how pinched the surface is
export function ripples(n = 256, seed = 11) {
  const R = rng(seed), re = new Float64Array(n * n), im = new Float64Array(n * n), pr = new Float64Array(n * n), pi = new Float64Array(n * n), lo = 4, hi = Math.min(28, n / 5);
  for (let j = -hi; j <= hi; j++) for (let i = 1; i <= hi; i++) {      // (one of each pair of opposite waves: the surface is a real number, and its two slopes go into one transform as its two halves)
    const k = Math.hypot(i, j); if (k < lo - 0.5 || k > hi) continue; const along = i / k, fan = along * along * (0.25 + 0.75 * along * along), a = Math.sqrt(-2 * Math.log(1 - R() * 0.9999)) / Math.pow(k, 1.02) * Math.sqrt(fan) * Math.min(1, (k - lo + 0.5) / 2) * Math.min(1, (hi - k) / 6 + 0.15), ph = R() * 6.28318, c = Math.cos(ph) * a, s = Math.sin(ph) * a;
    // slope x = Re sum(i*kx*A e^ikx), slope z likewise. Packed: F = Sx + i Sz, so each wave writes itself at k and its mirror at -k
    const p = ((j + n) % n) * n + i, q = ((n - j) % n) * n + ((n - i) % n), sxr = -i * s, sxi = i * c, szr = -j * s, szi = j * c;
    re[p] += sxr - szi; im[p] += sxi + szr; re[q] += sxr + szi; im[q] += -sxi + szr;
    // how the surface is pinched where waves lean forward: the second slopes added together, which is the height with each wave k times itself
    pr[p] += k * k / hi * c; pi[p] += k * k / hi * s; pr[q] += k * k / hi * c; pi[q] -= k * k / hi * s;
  }
  fft2(re, im, n); fft2(pr, pi, n); let sq = 0, pq = 0; for (let k = 0; k < n * n; k++) { sq += re[k] * re[k] + im[k] * im[k]; pq += pr[k] * pr[k]; }
  const rms = Math.sqrt(sq / (n * n)), prms = Math.sqrt(pq / (n * n)), SPAN = 3.2, data = new Uint8Array(n * n * 4);      // (rms: the whole slope's, both ways together)
  for (let k = 0; k < n * n; k++) { const x = re[k] / rms, z = im[k] / rms; data[k * 4] = byte(x / (2 * SPAN) + 0.5); data[k * 4 + 1] = byte(z / (2 * SPAN) + 0.5); data[k * 4 + 2] = byte((x * x + z * z) / (SPAN * SPAN * 1.2)); data[k * 4 + 3] = byte(pr[k] / prms / 6 + 0.5); }
  return { n, data, slope: SPAN, square: SPAN * SPAN * 1.2 };
}

// distance to the nearest and the second nearest of points strewn over a tile of c by c cells, one to a cell
function cells(n, c, seed) {
  const R = rng(seed), px = new Float32Array(c * c), pz = new Float32Array(c * c); for (let i = 0; i < c * c; i++) { px[i] = R(); pz[i] = R(); }
  const near = new Float32Array(n * n), next = new Float32Array(n * n);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const u = i / n * c, v = j / n * c, iu = Math.floor(u), iv = Math.floor(v); let a = 9, b = 9; for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) { const k = ((iv + dj + c) % c) * c + (iu + di + c) % c, x = iu + di + px[k] - u, z = iv + dj + pz[k] - v, d = x * x + z * z; if (d < a) { b = a; a = d; } else if (d < b) b = d; } near[j * n + i] = Math.sqrt(a); next[j * n + i] = Math.sqrt(b); }
  return { near, next };
}
// noise that repeats: a lattice of c by d random numbers, smoothly joined
function lattice(n, c, seed, d = c) { const R = rng(seed), v = new Float32Array(c * d); for (let i = 0; i < c * d; i++) v[i] = R(); return (i, j) => { const u = i / n * c, w = j / n * d, a = Math.floor(u), b = Math.floor(w), f = u - a, g = w - b, s = f * f * (3 - 2 * f), t = g * g * (3 - 2 * g), at = (x, z) => v[(z % d) * c + x % c]; return (at(a, b) * (1 - s) + at(a + 1, b) * s) * (1 - t) + (at(a, b + 1) * (1 - s) + at(a + 1, b + 1) * s) * t; }; }

// Foam. red: a net of bubbles, thick where the walls between them meet;   green: the same, finer;   blue: broad soft patches, where foam lies thick or thin
export function foam(n = 256, seed = 23) {
  const a = cells(n, 9, seed), b = cells(n, 21, seed + 1), c = cells(n, 47, seed + 2), p = lattice(n, 5, seed + 3), q = lattice(n, 11, seed + 4), w = lattice(n, 23, seed + 5), data = new Uint8Array(n * n * 4);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const k = j * n + i, wall = (o, t) => Math.max(0, 1 - (o.next[k] - o.near[k]) / t), patch = p(i, j) * 0.5 + q(i, j) * 0.32 + w(i, j) * 0.18, A = wall(a, 0.42), B = wall(b, 0.5), C = wall(c, 0.6);
    data[k * 4] = byte(Math.min(1, A * A * 0.62 + B * 0.36 + C * 0.14) * (0.55 + 0.9 * patch)); data[k * 4 + 1] = byte(Math.min(1, B * B * 0.6 + C * 0.5) * (0.6 + 0.8 * w(i, j))); data[k * 4 + 2] = byte((patch - 0.2) / 0.6); data[k * 4 + 3] = 255; }
  return { n, data };
}

// The ground's own grain. red: soil and turf, four sizes of noise added;   green: rubble, stones lying close;   blue: broad patches;   alpha: fine speckle
export function grain(n = 256, seed = 37) {
  const o = [6, 13, 29, 61].map((c, i) => lattice(n, c, seed + i)), b = [3, 7, 15].map((c, i) => lattice(n, c, seed + 10 + i)), s1 = cells(n, 17, seed + 20), s2 = cells(n, 37, seed + 21), f = lattice(n, 128, seed + 30), data = new Uint8Array(n * n * 4);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const k = j * n + i, t = o[0](i, j) * 0.4 + o[1](i, j) * 0.28 + o[2](i, j) * 0.19 + o[3](i, j) * 0.13, big = Math.max(0, 1 - s1.near[k] * 1.5), small = Math.max(0, 1 - s2.near[k] * 1.5);
    data[k * 4] = byte((t - 0.2) / 0.6); data[k * 4 + 1] = byte(Math.max(big, small * 0.72)); data[k * 4 + 2] = byte((b[0](i, j) * 0.55 + b[1](i, j) * 0.3 + b[2](i, j) * 0.15 - 0.2) / 0.6); data[k * 4 + 3] = byte(f(i, j)); }
  return { n, data };
}

// Rock as it breaks: blocks standing in blocks, at three sizes, every one leaning its own way, taller than wide and a little aslant.
// red: how far a place stands out;   green: cracks, wider between the large blocks;   blue: stains that water has drawn down it;   alpha: fine speckle
export function cliff(n = 256, seed = 51) {
  const size = [[5, 3], [13, 9], [31, 23]].map(([cx, cy], q) => { const R = rng(seed + q), m = cx * cy, at = Array.from({ length: m }, () => ({ x: R() * 0.86 + 0.07, y: R() * 0.86 + 0.07, h: R(), ax: R() - 0.5, ay: R() - 0.5 })); return { cx, cy, at }; });
  const warp = lattice(n, 5, seed + 9), warp2 = lattice(n, 17, seed + 10), streak = lattice(n, 37, seed + 11, 3), wide = lattice(n, 9, seed + 12, 4), fine = lattice(n, n / 2, seed + 13), data = new Uint8Array(n * n * 4), W = [0.40, 0.36, 0.24];
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const wx = (warp(i, j) - 0.5) * 0.09 + (warp2(i, j) - 0.5) * 0.022, wy = (warp(j, i) - 0.5) * 0.07 + (warp2(j, i) - 0.5) * 0.02; let h = 0, crack = 0;
    size.forEach(({ cx, cy, at }, q) => { const u = (i / n + wx + 1 + j / n) % 1 * cx, v = (j / n + wy + 1) % 1 * cy, iu = Math.floor(u), iv = Math.floor(v); let a = 9, b = 9, P = null, dx = 0, dy = 0;      // (+ j / n: one tile up is one tile across, so the joints lean and it still repeats)
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) { const p = at[((iv + dj + cy) % cy) * cx + (iu + di + cx) % cx], x = iu + di + p.x - u, y = iv + dj + p.y - v, d = Math.max(Math.abs(x), Math.abs(y)) * 0.55 + Math.hypot(x, y) * 0.45; if (d < a) { b = a; a = d; P = p; dx = x; dy = y; } else if (d < b) b = d; }
      h += W[q] * (P.h * 0.7 + 0.15 + dx * P.ax * 0.9 + dy * P.ay * 0.9); crack = Math.max(crack, Math.max(0, 1 - (b - a) / [0.055, 0.10, 0.20][q]) * [1, 0.75, 0.45][q]); });
    const down = streak(i, j) * 0.5 + wide(i, j) * 0.5, k = (j * n + i) * 4; data[k] = byte((h - crack * 0.12 - 0.12) / 0.72); data[k + 1] = byte(crack); data[k + 2] = byte((down - 0.2) / 0.6); data[k + 3] = byte(fine(i, j)); }
  return { n, data };
}

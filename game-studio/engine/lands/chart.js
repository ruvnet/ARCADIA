// A land as a map: seen from straight above, shaded as if the sun stood in the north-west, with its water and its woods.
//
//   chart(L, { x, z, wide, w, h, woods, lines }) -> { data: Uint8ClampedArray (RGBA), w, h }      L: land.js      x, z: the middle      wide: metres from the left edge to the right
//   charting(L, o) -> the same, a few rows at a time (a generator; yields how much is done, 0..1)
import { clamp, lerp } from './sums.js';
import { COUNTRIES } from './recipe.js';
export const WOODS = { forest: [0.24, 0.36, 0.15], pines: [0.13, 0.25, 0.17], jungle: [0.12, 0.27, 0.12], bamboo: [0.42, 0.50, 0.23], blossom: [0.86, 0.62, 0.68], marsh: [0.38, 0.45, 0.20], snow: [0.35, 0.44, 0.42], savanna: [0.42, 0.45, 0.20], meadow: [0.30, 0.42, 0.16], alpine: [0.22, 0.32, 0.20], moor: [0.30, 0.36, 0.20], dunes: [0.4, 0.5, 0.25] };
const TURNED = { forest: [0.62, 0.38, 0.14], blossom: [0.60, 0.30, 0.14], meadow: [0.55, 0.42, 0.18] };
export function* charting(L, o) {
  const w = o.w, h = o.h || w, step = o.wide / w, x0 = o.x - o.wide / 2, z0 = o.z - step * h / 2, out = new Uint8ClampedArray(w * h * 4), H = new Float32Array((w + 2) * 3), q = {}, row = (j, r) => { for (let i = -1; i <= w; i++) H[r * (w + 2) + i + 1] = L.heightAt(x0 + (i + 0.5) * step, z0 + (j + 0.5) * step); }, autumn = L.recipe.season === 'autumn';
  row(-1, 0); row(0, 1); for (let j = 0; j < h; j++) { const a = (j % 3) * (w + 2), b = ((j + 1) % 3) * (w + 2), c = ((j + 2) % 3) * (w + 2); row(j + 1, (j + 2) % 3);
    for (let i = 0; i < w; i++) { const x = x0 + (i + 0.5) * step, z = z0 + (j + 0.5) * step, y = H[b + i + 1], gx = (H[b + i + 2] - H[b + i]) / (2 * step), gz = (H[c + i + 1] - H[a + i + 1]) / (2 * step), l = Math.hypot(gx, 1, gz), sun = clamp((gx * 0.52 + 0.72 + gz * 0.46) / l, 0, 1.3); let [r, g, d] = L.colour(x, z, y, 1 / l); L.country(x, z, y, q); const wet = L.waterAt(x, z, y);
      if (wet == null) { const k = clamp(q.trees * 1.15 * (L.recipe.growth ?? 1), 0, 1) * (1 - clamp((0.80 - 1 / l) / 0.12, 0, 1)) * (o.woods ?? 1); if (k > 0.03) { const c = autumn && TURNED[q.is] || WOODS[q.is], n = 0.86 + 0.3 * L.noise.cell(Math.floor(x / 7), Math.floor(z / 7), 9); r = lerp(r, c[0] * n, k); g = lerp(g, c[1] * n, k); d = lerp(d, c[2] * n, k); } const s = 0.34 + 0.92 * sun; r *= s; g *= s; d *= s; }
      else { const k = clamp(1 - Math.exp(-(wet - y) * (wet === 0 ? 0.20 : 0.5)), 0, 1), S = wet === 0 ? [[0.36, 0.66, 0.66], [0.07, 0.22, 0.34]] : [[0.38, 0.56, 0.52], [0.12, 0.32, 0.40]]; r = lerp(S[0][0], S[1][0], k); g = lerp(S[0][1], S[1][1], k); d = lerp(S[0][2], S[1][2], k); }
      const p = (j * w + i) * 4; out[p] = r * 255; out[p + 1] = g * 255; out[p + 2] = d * 255; out[p + 3] = 255; } if (j % 4 === 3) yield (j + 1) / h; } return { data: out, w, h };
}
export function chart(L, o) { const g = charting(L, o); for (;;) { const s = g.next(); if (s.done) return s.value; } }
export const labelOf = (id) => COUNTRIES[id]?.label || id;

// Grass as it looks from a few steps off, painted once: a square of meadow that repeats, some thousands of blades in tussocks, laid down from the
// lowest to the highest. The ground wears it, in the meadow's own colour, under the blades that are drawn and wherever none are: a phone draws a few
// dozen blades to a square metre where a meadow has thousands, and this is the rest of them. Being a picture, it is smoothed with distance by the card
// itself: nothing in it is ever finer than the points of the screen, and far off it is the plain colour.
//
//   paintTurf(n, metres, seed) -> { data: n * n * 4 bytes, n, metres }      // plain numbers, some thousandths of a second
//   red      how light it is there: 128 as the meadow as a whole, 0 none, 255 twice as light
//   green    how dry: 128 as the whole, more is yellower       blue   how high the grass reaches there, 0 the ground .. 255 the tips
import { mix } from './numbers.js';

// how light and dark it is worn: [the painting as it is, the larger one] close by, between blades, and as the meadow further off. (Laid beside the same view on High, with every blade drawn: there it is lighter and darker
// by a third from point to point at ten metres; tools/grass_look.mjs)
export const WORN = [1.05, 0.70], FARTHER = [1.35, 0.95];
export const TURNED = [0.8, 0.6, 4.3];      // it is laid a second time turned by this (its cosine and sine) and so much larger, so that no pattern is seen to repeat

export function paintTurf(n = 512, metres = 2.4, seed = 1) {
  let s = mix(seed + 77 | 0); const chance = () => (s = mix(s + 0x9e3779b9 | 0)) / 4294967296, light = new Float32Array(n * n).fill(0.30), dry = new Float32Array(n * n), high = new Float32Array(n * n), per = n / metres, m = Math.round(metres / 0.4), cell = n / m;
  // the tussocks: where each has its middle, how tall it stands, which way it leans, how light and how dry it is
  const T = []; for (let j = 0; j < m; j++) for (let i = 0; i < m; i++) { const a = chance() * Math.PI * 2; T.push({ x: (i + 0.15 + chance() * 0.7) * cell, y: (j + 0.15 + chance() * 0.7) * cell, tall: 0.55 + chance() * 0.45, dx: Math.sin(a) * 0.55, dy: Math.cos(a) * 0.55, light: 0.78 + chance() * 0.44, dry: (chance() - 0.45) * 0.9 }); }
  const round = (d) => d - Math.round(d / n) * n, count = Math.round(n * n * 0.088), B = []; for (let k = 0; k < count; k++) { const x = chance() * n, y = chance() * n; let best = 1e9, t = T[0]; for (const q of T) { const d = round(x - q.x) ** 2 + round(y - q.y) ** 2; if (d < best) { best = d; t = q; } } const r = Math.sqrt(best) / (cell * 0.55), a = chance() * Math.PI * 2, out = 0.75 * Math.min(1.2, r); let dx = round(x - t.x) / (Math.sqrt(best) || 1) * out + t.dx + Math.sin(a) * 0.65, dy = round(y - t.y) / (Math.sqrt(best) || 1) * out + t.dy + Math.cos(a) * 0.65; const l = Math.hypot(dx, dy) || 1; dx /= l; dy /= l;
    const top = t.tall * (1 - 0.30 * Math.min(1, r * r)) * (0.45 + 0.55 * chance()); B.push({ x, y, dx, dy, top, long: (0.05 + 0.13 * chance()) * per * (0.55 + 0.6 * top), wide: (0.0032 + 0.0036 * chance()) * per, curve: (chance() - 0.5) * 0.9, light: t.light * (0.80 + 0.40 * chance()), dry: t.dry + (chance() - 0.5) * 0.7 }); }
  B.sort((a, b) => a.top - b.top);
  for (const b of B) { let { x, y, dx, dy } = b; const steps = Math.max(3, Math.ceil(b.long * 1.6)), h = b.long / steps, turn = b.curve / steps, half = Math.max(0.5, b.wide / 2); for (let k = 0; k <= steps; k++) { const t = k / steps, up = b.top * Math.sin(Math.min(1, t * 1.15) * Math.PI / 2), w = half * (1 - t * t * 0.75), lit = b.light * (0.42 + 0.74 * up) * (1 + 0.16 * t), parch = b.dry + (t > 0.7 ? (t - 0.7) * 1.1 : 0);
      for (let o = -Math.ceil(w); o <= Math.ceil(w); o++) { if (Math.abs(o) > w + 0.35) continue; const px = ((Math.round(x - dy * o) % n) + n) % n, py = ((Math.round(y + dx * o) % n) + n) % n, q = py * n + px; if (up + 0.02 < high[q]) continue; high[q] = up; light[q] = lit * (1 - 0.12 * Math.abs(o) / (w + 1)); dry[q] = parch; }
      x += dx * h; y += dy * h; const c = Math.cos(turn), e = Math.sin(turn), nx = dx * c - dy * e; dy = dx * e + dy * c; dx = nx; } }
  // No part of it lighter or drier than another: what is slow in it, from a third of its breadth up, is taken out (its own blur, wrapped round), or from above one would see the same patch again and again, like a
  // woven cloth. What is slow in a meadow is in the map of what grows where, which does not repeat
  const slow = (A) => { let a = A; const r = Math.round(n / 9), w = 2 * r + 1; for (let pass = 0; pass < 2; pass++) for (const along of [1, n]) { const b = new Float32Array(n * n), across = along === 1 ? n : 1; for (let l = 0; l < n; l++) { let s = 0; const o = l * across; for (let k = -r; k <= r; k++) s += a[o + ((k + n) % n) * along]; for (let k = 0; k < n; k++) { b[o + k * along] = s / w; s += a[o + ((k + r + 1) % n) * along] - a[o + ((k - r + n) % n) * along]; } } a = b; } return a; };
  { const l = slow(light), d = slow(dry); for (let i = 0; i < n * n; i++) { light[i] /= l[i]; dry[i] -= d[i]; } }
  // as light as the whole is light, and neither drier nor greener
  let ml = 0, md = 0; for (let i = 0; i < n * n; i++) { ml += light[i]; md += dry[i]; } ml /= n * n; md /= n * n; const data = new Uint8Array(n * n * 4); for (let i = 0; i < n * n; i++) { data[i * 4] = Math.max(0, Math.min(255, Math.round(light[i] / ml * 127.5))); data[i * 4 + 1] = Math.max(0, Math.min(255, Math.round(127.5 + (dry[i] - md) * 85))); data[i * 4 + 2] = Math.round(Math.min(1, high[i]) * 255); data[i * 4 + 3] = 255; }
  return { data, n, metres };
}

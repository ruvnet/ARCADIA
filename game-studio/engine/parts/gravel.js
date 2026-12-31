// The bottom of a pond, painted once: rounded pebbles lying on one another, with silt between them. A square that repeats without a seam.
//   paintGravel(256, seed) -> RGBA bytes: colour (as the eye sees it: sRGB), and in the fourth number how high it lies
import { rng } from '../math.js';
const TONES = [[116, 108, 94], [96, 92, 84], [134, 122, 100], [84, 80, 70], [122, 104, 82], [104, 106, 104], [148, 140, 122], [92, 84, 70]];

export function paintGravel(n = 256, seed = 1) {
  const H = new Float32Array(n * n), out = new Uint8Array(n * n * 4), R = rng((seed * 2654435761) >>> 0); for (let i = 0; i < n * n; i++) { const g = R() * 14; out[i * 4] = 60 + g; out[i * 4 + 1] = 58 + g; out[i * 4 + 2] = 44 + g; }
  const many = Math.round(n * n / 74); for (let k = 0; k < many; k++) {
    // from the small to the large: the large ones lie on top. Each an oval, a little squared, lit from above where it is round
    const u = k / many, a = (0.011 + 0.042 * Math.pow(u, 3.2) * (0.6 + 0.8 * R()) + 0.007 * R()) * n, b = a * (0.6 + 0.35 * R()), t = R() * 3.1416, c = Math.cos(t), s = Math.sin(t), cx = R() * n, cz = R() * n, T = TONES[Math.floor(R() * TONES.length)], tone = 0.72 + 0.5 * R(), base = 0.12 + 0.5 * u, tall = b / n * 9, vein = R() < 0.16 ? R() * 1.4 - 0.7 : 9, r = Math.ceil(a) + 1;
    for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) { const p = (i * c + j * s) / a, q = (j * c - i * s) / b, d = Math.pow(Math.pow(Math.abs(p), 2.4) + Math.pow(Math.abs(q), 2.4), 1 / 2.4); if (d >= 1) continue; const x = ((Math.floor(cx) + i) % n + n) % n, z = ((Math.floor(cz) + j) % n + n) % n, o = z * n + x, h = base + tall * Math.sqrt(1 - d * d); if (h < H[o]) continue; H[o] = h; const shade = tone * (0.5 + 0.5 * Math.pow(1 - d * d, 0.32)) * (0.94 + 0.12 * R()) * (Math.abs(q - vein) < 0.1 ? 1.35 : 1); for (let e = 0; e < 3; e++) out[o * 4 + e] = Math.min(255, T[e] * shade); } }
  let hi = 0; for (let i = 0; i < n * n; i++) hi = Math.max(hi, H[i]); for (let i = 0; i < n * n; i++) out[i * 4 + 3] = H[i] / hi * 255; return out;
}

// Noise for the lie of the land. Fast, and the same on every machine: whole numbers decide, and only the last step is a fraction.
//
//   const N = noiseOf(seed)       N(x, z) -> -1..1, smooth; 0 on the average      N.fbm(x, z, n) n octaves, each half the size and half as high
//   N.ridge(x, z, n) -> 0..1      sharp along its crests, flat in its hollows     N.cell(i, j, k) -> 0..1 a roll of the dice for a square
export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), lerp = (a, b, t) => a + (b - a) * t, sm = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const mixed = (h) => { h = Math.imul(h ^ (h >>> 15), 0x85ebca6b); h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35); return (h ^ (h >>> 16)) >>> 0; };
export const roll = (seed, i, j, k = 0) => mixed(Math.imul(i | 0, 0x9e3779b1) ^ Math.imul(j | 0, 0x27d4eb2f) ^ Math.imul((k | 0) + 1, 0x165667b1) ^ Math.imul(seed | 0, 0x2545f491)) / 4294967296;
const GX = new Float64Array(16), GZ = new Float64Array(16); for (let i = 0; i < 16; i++) { const a = (i + 0.5) / 16 * Math.PI * 2; GX[i] = Math.cos(a) * 1.5; GZ[i] = Math.sin(a) * 1.5; }
export function noiseOf(seed = 1) {
  const P = new Uint8Array(1024); { const p = Array.from({ length: 512 }, (_, i) => i & 255); for (let i = 255; i > 0; i--) { const j = Math.floor(roll(seed, i, 7, 3) * (i + 1)); [p[i], p[j]] = [p[j], p[i]]; } for (let i = 0; i < 1024; i++) P[i] = p[i & 255]; }
  const N = (x, z) => {
    const i = Math.floor(x), j = Math.floor(z), u = x - i, v = z - j, a = P[(i & 255) + P[j & 255]], b = P[((i + 1) & 255) + P[j & 255]], c = P[(i & 255) + P[(j + 1) & 255]], d = P[((i + 1) & 255) + P[(j + 1) & 255]];
    const s = u * u * u * (u * (u * 6 - 15) + 10), t = v * v * v * (v * (v * 6 - 15) + 10), g = a & 15, h = b & 15, k = c & 15, l = d & 15, p = GX[g] * u + GZ[g] * v, q = GX[h] * (u - 1) + GZ[h] * v, r = GX[k] * u + GZ[k] * (v - 1), w = GX[l] * (u - 1) + GZ[l] * (v - 1); return (p + (q - p) * s) * (1 - t) + (r + (w - r) * s) * t;
  };
  N.fbm = (x, z, n = 4) => { let a = 0.5, s = 0, m = 0; for (let i = 0; i < n; i++) { s += N(x, z) * a; m += a; a *= 0.5; const X = x * 1.62 - z * 1.18 + 17.3; z = x * 1.18 + z * 1.62 - 9.1; x = X; } return s / m; };
  N.ridge = (x, z, n = 4) => { let a = 0.5, s = 0, m = 0, w = 1; for (let i = 0; i < n; i++) { let r = 1 - Math.abs(N(x, z)) * 1.35; r = r < 0 ? 0 : r * r; s += r * a * w; m += a; w = clamp(r * 1.6, 0, 1); a *= 0.5; const X = x * 1.62 - z * 1.18 + 31.7; z = x * 1.18 + z * 1.62 + 5.3; x = X; } return s / m; };
  N.cell = (i, j, k = 0) => roll(seed, i, j, k); return N;
}
// something kept by a pair of whole numbers, and thrown away when there is too much of it
export function kept(most, make) { let M = new Map(); return (i, j) => { const k = (i + 4194304) * 8388608 + (j + 4194304); let v = M.get(k); if (v === undefined) { if (M.size >= most) M = new Map(); M.set(k, v = make(i, j)); } return v; }; }

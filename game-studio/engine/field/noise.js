// The noise that math shapes are roughened with: one small cube of numbers, repeating without a seam, read in the same way by a processor and by a graphics card, so that what is seen is what is stood on.
//   noiseCube() -> { data: Float32Array(N^3), N, P }      N texels along each side, P bumps along each side        noiseAt(x, y, z) -> -1..1        fbm(x, y, z): three of them, finer and finer
export const N = 64, P = 8;
let cube = null;
const ih = (x, y, z) => { let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 1274126177); h = Math.imul(h ^ (h >>> 13), 1103515245); return (h ^ (h >>> 16)) >>> 0; };
export function noiseCube() {
  if (cube) return cube; const data = new Float32Array(N * N * N), G = new Float32Array(P * P * P * 3), m = (v) => ((v % P) + P) % P;
  for (let z = 0; z < P; z++) for (let y = 0; y < P; y++) for (let x = 0; x < P; x++) { const h = ih(x + 11, y + 5, z + 23), a = (h & 0xffff) / 65536 * Math.PI * 2, c = ((h >>> 16) & 0xffff) / 32768 - 1, s = Math.sqrt(1 - c * c), i = (z * P * P + y * P + x) * 3; G[i] = Math.cos(a) * s; G[i + 1] = c; G[i + 2] = Math.sin(a) * s; }
  const f = (t) => t * t * t * (t * (t * 6 - 15) + 10), g = (X, Y, Z, a, b, c) => { const i = (m(Z) * P * P + m(Y) * P + m(X)) * 3; return G[i] * a + G[i + 1] * b + G[i + 2] * c; }, L = (a, b, t) => a + (b - a) * t; let most = 0;
  for (let k = 0; k < N; k++) for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const x = i / N * P, y = j / N * P, z = k / N * P, X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z), a = x - X, b = y - Y, c = z - Z, u = f(a), v = f(b), w = f(c); const q = L(L(L(g(X, Y, Z, a, b, c), g(X + 1, Y, Z, a - 1, b, c), u), L(g(X, Y + 1, Z, a, b - 1, c), g(X + 1, Y + 1, Z, a - 1, b - 1, c), u), v), L(L(g(X, Y, Z + 1, a, b, c - 1), g(X + 1, Y, Z + 1, a - 1, b, c - 1), u), L(g(X, Y + 1, Z + 1, a, b - 1, c - 1), g(X + 1, Y + 1, Z + 1, a - 1, b - 1, c - 1), u), v), w); data[(k * N + j) * N + i] = q; most = Math.max(most, Math.abs(q)); }
  for (let i = 0; i < data.length; i++) data[i] /= most; return (cube = { data, N, P });
}
// (as a card reads a picture: a texel's number stands at its middle, and between middles it is the mean of its neighbours)
export function noiseAt(x, y, z) {
  const D = (cube || noiseCube()).data, k = N / P, a = x * k - 0.5, b = y * k - 0.5, c = z * k - 0.5, X = Math.floor(a), Y = Math.floor(b), Z = Math.floor(c), u = a - X, v = b - Y, w = c - Z, M = N - 1, x0 = X & M, x1 = (X + 1) & M, y0 = (Y & M) * N, y1 = ((Y + 1) & M) * N, z0 = (Z & M) * N * N, z1 = ((Z + 1) & M) * N * N;
  const e = D[z0 + y0 + x0] * (1 - u) + D[z0 + y0 + x1] * u, f = D[z0 + y1 + x0] * (1 - u) + D[z0 + y1 + x1] * u, g = D[z1 + y0 + x0] * (1 - u) + D[z1 + y0 + x1] * u, h = D[z1 + y1 + x0] * (1 - u) + D[z1 + y1 + x1] * u; return (e * (1 - v) + f * v) * (1 - w) + (g * (1 - v) + h * v) * w;
}
export const OCT = [[1, 0.58, 0, 0, 0], [2.03, 0.29, 0.37, 1.11, 2.71], [4.11, 0.14, 1.93, 0.47, 0.83]];
export const fbm = (x, y, z) => { let s = 0; for (const [f, a, i, j, k] of OCT) s += a * noiseAt(x * f + i, y * f + j, z * f + k); return s; };
// a number of its own for every copy of a thing that is repeated: three of them, 0 to 1. Whole numbers small enough for a card to keep exactly, so that both come to the same
const m289 = (x) => x - Math.floor(x / 289) * 289, perm = (x) => m289((34 * x + 10) * x);
export const cellHash = (i, j, k, out) => { const a = perm(m289(perm(m289(perm(m289(Math.floor(2 * i + 0.5))) + m289(Math.floor(2 * j + 0.5)))) + m289(Math.floor(2 * k + 0.5)))); out[0] = perm(a + 17) / 289; out[1] = perm(a + 71) / 289; out[2] = perm(a + 113) / 289; return out; };

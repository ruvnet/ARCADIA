// Small sums that everything grown shares: triples, a frame carried along a line, lumps of chance in space, and a stream of chance
// for each shoot by name, so that a change to one twig leaves every other twig as it was.
import { rng } from '../math.js';

export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a || 1e-9), 0, 1); return t * t * (3 - 2 * t); };
export const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const len = (a) => Math.hypot(a[0], a[1], a[2]), norm = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
export const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
// turned about an axis (a unit) by an angle
export const turn = (v, k, a) => { const c = Math.cos(a), s = Math.sin(a), d = dot(k, v) * (1 - c), x = cross(k, v); return [v[0] * c + x[0] * s + k[0] * d, v[1] * c + x[1] * s + k[1] * d, v[2] * c + x[2] * s + k[2] * d]; };
// some direction square to this one, always the same for the same one
export const square = (t) => norm(cross(Math.abs(t[1]) < 0.92 ? [0, 1, 0] : [1, 0, 0], t));

export const hash = (...n) => { let h = 0x9e3779b9; for (const v of n) { h = Math.imul(h ^ (v | 0), 0x85ebca6b); h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35); h ^= h >>> 16; } return h >>> 0; };
export const stream = (...n) => rng(hash(...n));
const at = (i, j, k, s) => hash(i, j, k, s) / 4294967296;
// smooth lumps in space, -1 to 1, the same on every machine (whole numbers are mixed, not sines)
export function lumps(x, y, z, s = 0) {
  const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), u = x - i, v = y - j, w = z - k, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v), c = w * w * (3 - 2 * w);
  const e = (jj, kk) => lerp(at(i, jj, kk, s), at(i + 1, jj, kk, s), a); return lerp(lerp(e(j, k), e(j + 1, k), b), lerp(e(j, k + 1), e(j + 1, k + 1), b), c) * 2 - 1;
}
// Frames along a line without needless twist: the first across is given or chosen, each next is the last one laid square to the new
// way on. p: xyz after xyz. -> { t, u, v } as flat lists, and s, how far along each point is.
export function frames(p, across = null) {
  const n = p.length / 3, t = new Float64Array(n * 3), u = new Float64Array(n * 3), v = new Float64Array(n * 3), s = new Float64Array(n); let U = null;
  for (let i = 0; i < n; i++) {
    const a = Math.max(0, i - 1) * 3, b = Math.min(n - 1, i + 1) * 3; let T = norm([p[b] - p[a], p[b + 1] - p[a + 1], p[b + 2] - p[a + 2]]); if (!Number.isFinite(T[0]) || (T[0] === 0 && T[1] === 0 && T[2] === 0)) T = i ? [t[i * 3 - 3], t[i * 3 - 2], t[i * 3 - 1]] : [0, 1, 0];
    if (!U) U = across ? norm(sub(across, mul(T, dot(across, T)))) : square(T); else { U = sub(U, mul(T, dot(U, T))); U = len(U) < 1e-5 ? square(T) : norm(U); }
    const V = cross(T, U); t.set(T, i * 3); u.set(U, i * 3); v.set(V, i * 3); if (i) s[i] = s[i - 1] + Math.hypot(p[i * 3] - p[i * 3 - 3], p[i * 3 + 1] - p[i * 3 - 2], p[i * 3 + 2] - p[i * 3 - 1]);
  }
  return { t, u, v, s };
}

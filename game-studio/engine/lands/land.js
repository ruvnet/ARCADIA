// The lie of a land without an end, from a short list of numbers (recipe.js) and what hands have done to it (strokes.js). Ask about any place, in any order: the answer is the same.
//
//   const L = createLand(recipe)
//   L.heightAt(x, z)          metres; the sea stands at 0        L.normalAt(x, z)        L.waterAt(x, z, h?) -> how high water stands there, or null
//   L.climate(x, z, h, out)   out: { t: warmth, w: rain, e: metres to the nearest bank }        L.country(x, z, h, out) -> out { is, next, edge: 0 on the border between the two .. 1, trees, bush }
//   L.colour(x, z, h, ny) -> [r, g, b]      the ground without what grows on it      L.drain    where the water goes (drain.js)      L.ponds(x0, z0, x1, z1)      L.start -> [x, z, yaw] a good place to begin
//
// How a place gets its height:
//   1  how far inland it is, and whether mountains stand there: broad shapes, kilometres across
//   2  water runs over those shapes (drain.js), and where it runs, wet or dry, there is a valley; the land rises from every valley to a crest between it and the next
//   3  hills, steps, pillars and dunes on top, which keep away from the rivers
//   4  gullies down every slope, and smaller ones down the sides of those
//   5  the beds of rivers, lakes and ponds; the beach
//   6  what hands did
// 1 to 3 change slowly, and are worked out every 16 metres and drawn smoothly between; the rest is asked at the place itself.
import { noiseOf, kept, clamp, lerp, sm } from './sums.js';
import { createDrain } from './drain.js';
import { COUNTRIES, COUNTRY_IDS, FIELDS } from './recipe.js';
import { FIRST, laid, off, smoothed, soft } from './strokes.js';

const G = 16, M = 16, W = M + 3, TILE = G * M, LAPSE = 0.0034, TAU = Math.PI * 2;
// what comes before hands (1 to 5) is the same for two lands that differ in nothing but what was done to them: kept, so that a brush need not wait for the rivers
const bases = []; const baseOf = (R) => { const key = JSON.stringify([...Object.keys(FIELDS).map((k) => R[k]), R.seed, (R.strokes || []).filter((s) => FIRST[s.do])]); let b = bases.find((q) => q.key === key); if (!b) { b = lieOf(R); b.key = key; } else bases.splice(bases.indexOf(b), 1); bases.unshift(b); bases.length = Math.min(bases.length, 3); return b; };
function lieOf(R) {
  const N = noiseOf(R.seed * 7 + 1), K = noiseOf(R.seed * 13 + 5), S = R.scale, D = 190 * Math.sqrt(S), big = 1900 * S, peak = R.peak, strokes = R.strokes || [];
  const firsts = strokes.filter((s) => FIRST[s.do]), firstAt = laid(firsts, (s) => s.r * 1.3);
  // ---- 1: the broad shapes
  const shore = lerp(-0.62, 0.50, Math.pow(R.sea, 0.85)) - (R.sea < 0.02 ? 1 : 0), inland = (x, z) => (K.fbm(x / big + 3.7, z / big - 1.9, 3) * 1.25 - shore + N.fbm(x / (380 * S), z / (380 * S), 4) * 0.13);
  const range = (x, z) => { const m = K(x / (big * 0.8) + 11.3, z / (big * 0.8) + 4.1) * 0.9 + 0.5 + N(x / (760 * S), z / (760 * S)) * 0.10; return sm(1.02 - R.mountains * 0.98, 1.34 - R.mountains * 0.72, m + 0.16); };
  const ground = (x, z) => {
    const i = inland(x, z); let h = i < 0 ? Math.max(-46, i * 130) : 20 * (1 - Math.exp(-i * 4)) + i * 62; if (i > 0) { const m = range(x, z) * sm(0.03, 0.3, i); if (m > 0) h += peak * m * (0.16 + 0.84 * Math.pow(N.ridge(x / (1050 * S) + 7.7, z / (1050 * S), 3), 1.25)); }
    for (const n of firstAt(x, z)) { const s = firsts[n], [d] = off(s.at, x, z), a = d / s.r; if (a >= 1.3) continue; const wob = 1 + 0.22 * N(x / (s.r * 0.55) + n, z / (s.r * 0.55)), t = a * wob; if (s.do === 'mountain') { if (t < 1) h += s.by * Math.pow(1 - t, 1.35) * (0.78 + 0.44 * N.ridge(x / (s.r * 0.8) + n * 3.3, z / (s.r * 0.8), 3)); } else if (s.do === 'valley') h -= Math.min(s.by, Math.max(0, h - 3) * 0.9) * (1 - sm(0.2, 1, t)); else if (s.do === 'sea') h = lerp(h, -s.by, 1 - sm(0.55, 1, t)); else h = lerp(h, Math.max(h, s.by * (0.35 + 0.65 * (1 - t))), 1 - sm(0.5, 1, t)); }
    return h;
  };
  // ---- the climate of a place at the height of the sea
  const warmth = (x, z) => R.warmth + R.variety * 0.95 * K.fbm(x / (big * 0.72) + 20.1, z / (big * 0.72) + 8.3, 2), rain = (x, z) => R.wet + R.variety * 0.95 * K.fbm(x / (big * 0.6) - 14.2, z / (big * 0.6) + 31.7, 2);
  // ---- 2: water. (rivers 0: none at all, but their valleys stay)
  const drain = createDrain({ seed: R.seed, D, ground, rain: (x, z) => clamp(0.85 + rain(x, z) * 0.7, 0.12, 1.9), from: R.rivers < 0.01 ? 1e9 : lerp(12, 1.3, Math.pow(R.rivers, 0.6)), broad: lerp(0.55, 1.5, R.rivers), lakes: R.rivers < 0.01 ? 0 : R.lakes });
  // rivers wind: what is asked about a place is asked about one a little beside it
  const wind = 27 * Math.sqrt(S), wx = (x, z) => N(x / 210 + 40.5, z / 210) * wind + N(x / 84, z / 84 + 17.1) * wind * 0.34, wz = (x, z) => N(x / 210, z / 210 + 71.5) * wind + N(x / 84 + 53.3, z / 84) * wind * 0.34, back = (qx, qz) => { let x = qx, z = qz; for (let k = 0; k < 7; k++) { const a = qx - wx(x, z), b = qz - wz(x, z); x = a; z = b; } return [x, z]; };
  // ---- 3: what is worked out every sixteen metres: [height, warmth, rain, how much mountain, dunes]
  const V = {}, near = { e: 0 };
  const tile = kept(1600, (ti, tj) => {
    const T = { h: new Float32Array(W * W), t: new Float32Array(W * W), w: new Float32Array(W * W), m: new Float32Array(W * W), d: new Float32Array(W * W), i: new Float32Array(W * W) };
    for (let j = 0, k = 0; j < W; j++) for (let i = 0; i < W; i++, k++) {
      const x = (ti * M + i - 1) * G, z = (tj * M + j - 1) * G, qx = x + wx(x, z), qz = z + wz(x, z), t = warmth(x, z), w = rain(x, z); drain.near(qx, qz, V); let h = ground(qx, qz); const g = h, up = Math.sqrt(V.dry * V.dry + 196) - 14, m = range(qx, qz) * sm(3, 30, h), calm = sm(4, 130, V.e), coast = sm(0, 16, h);
      h += up * (R.relief * 0.13 + m * (0.16 + 0.40 * R.rugged) * sm(0, 320, peak)) * (0.72 + 0.56 * (N(x / 170 + 9, z / 170) * 0.5 + 0.5)) * coast; h += R.relief * (N.fbm(x / (330 * S) + 2.2, z / (330 * S) + 8.8, 2) * 24 + N(x / 125, z / 125 + 5.5) * 5.5) * calm * coast * (1 + m * 0.6); if (V.e < 400) { const e = Math.max(0, V.e), top = V.level + 3 + e * 0.62 + e * e * 0.013; if (h > top) h = top + (h - top) * 0.04; }
      const dry = sm(-0.55, -1.0, w) * sm(0.15, 0.5, t - g * LAPSE) * sm(0.6, 5, h) * (1 - m); T.h[k] = h; T.t[k] = t; T.w[k] = w; T.m[k] = m; T.d[k] = dry; T.i[k] = g;
    } return T;
  });
  // drawn between the corners: smoothly for the height (and its slope), straight for the rest
  const C = { h: 0, gx: 0, gz: 0, t: 0, w: 0, m: 0, d: 0, i: 0 }; let lx = NaN, lz = NaN;
  const coarse = (x, z) => {
    if (x === lx && z === lz) return C; lx = x; lz = z; const ti = Math.floor(x / TILE), tj = Math.floor(z / TILE), T = tile(ti, tj), u = (x - ti * TILE) / G, v = (z - tj * TILE) / G, i = Math.min(M - 1, Math.floor(u)), j = Math.min(M - 1, Math.floor(v)), a = u - i, b = v - j, o = (j + 1) * W + i + 1, H = T.h;
    const a0 = ((-0.5 * a + 1) * a - 0.5) * a, a1 = (1.5 * a - 2.5) * a * a + 1, a2 = ((-1.5 * a + 2) * a + 0.5) * a, a3 = (0.5 * a - 0.5) * a * a, d0 = (-1.5 * a + 2) * a - 0.5, d1 = (4.5 * a - 5) * a, d2 = (-4.5 * a + 4) * a + 0.5, d3 = (1.5 * a - 1) * a, b0 = ((-0.5 * b + 1) * b - 0.5) * b, b1 = (1.5 * b - 2.5) * b * b + 1, b2 = ((-1.5 * b + 2) * b + 0.5) * b, b3 = (0.5 * b - 0.5) * b * b, e0 = (-1.5 * b + 2) * b - 0.5, e1 = (4.5 * b - 5) * b, e2 = (-4.5 * b + 4) * b + 0.5, e3 = (1.5 * b - 1) * b;
    const p = o - W, q = o, r = o + W, s = o + 2 * W, r0 = H[p - 1] * a0 + H[p] * a1 + H[p + 1] * a2 + H[p + 2] * a3, r1 = H[q - 1] * a0 + H[q] * a1 + H[q + 1] * a2 + H[q + 2] * a3, r2 = H[r - 1] * a0 + H[r] * a1 + H[r + 1] * a2 + H[r + 2] * a3, r3 = H[s - 1] * a0 + H[s] * a1 + H[s + 1] * a2 + H[s + 2] * a3;
    C.h = r0 * b0 + r1 * b1 + r2 * b2 + r3 * b3; C.gz = (r0 * e0 + r1 * e1 + r2 * e2 + r3 * e3) / G; C.gx = ((H[p - 1] * d0 + H[p] * d1 + H[p + 1] * d2 + H[p + 2] * d3) * b0 + (H[q - 1] * d0 + H[q] * d1 + H[q + 1] * d2 + H[q + 2] * d3) * b1 + (H[r - 1] * d0 + H[r] * d1 + H[r + 1] * d2 + H[r + 2] * d3) * b2 + (H[s - 1] * d0 + H[s] * d1 + H[s + 1] * d2 + H[s + 2] * d3) * b3) / G;
    const flat = (Y) => (Y[q] * (1 - a) + Y[q + 1] * a) * (1 - b) + (Y[r] * (1 - a) + Y[r + 1] * a) * b; C.t = flat(T.t); C.w = flat(T.w); C.m = flat(T.m); C.d = flat(T.d); C.i = flat(T.i); return C;
  };
  // ---- 4: gullies. Stripes that run down the slope, a different set in every cell and drawn over into each other; each size turns the slope the next one follows, so that they branch. (After an idea by Clay John, "Eroded terrain noise", 2018; the sums are our own)
  const gully = (x, z, gx, gz, amount) => {
    let sum = 0, a = 1, size = 78; for (let o = 0; o < 4; o++) { const l = Math.hypot(gx, gz); if (l < 0.02) break; const nx = -gz / l, nz = gx / l, u = x / size, v = z / size, i = Math.floor(u), j = Math.floor(v), f = u - i, g = v - j, s = f * f * (3 - 2 * f), t = g * g * (3 - 2 * g); let c = 0, e = 0;
      for (let q = 0; q < 2; q++) for (let p = 0; p < 2; p++) { const k = (p ? s : 1 - s) * (q ? t : 1 - t), ph = N.cell(i + p, j + q, o) * TAU + ((f - p) * nx + (g - q) * nz) * 5.2; c += k * Math.cos(ph); e -= k * Math.sin(ph); }
      const st = Math.min(1, l * 1.25) * a * size * 0.085; sum += st * (c - 0.15); const t2 = st * e * 5.2 / size * 1.5; gx += t2 * nx; gz += t2 * nz; a *= 0.86; size *= 0.5; } return sum * amount;
  };
  // ---- stone pillars: one, or none, to a square of 74 metres
  const pillar = kept(8000, (i, j) => { if (R.pillars < 0.01 || N.cell(i, j, 21) > R.pillars * 0.75) return null; const x = (i + 0.36 + N.cell(i, j, 22) * 0.28) * 74, z = (j + 0.36 + N.cell(i, j, 23) * 0.28) * 74, a = sm(0.05, 0.3, N(x / 560 + 3.3, z / 560 + 1.1) + (R.pillars - 0.5) * 0.5); return a < 0.25 ? null : { x, z, r: 8 + 8 * N.cell(i, j, 24), h: (20 + 46 * N.cell(i, j, 25)) * a }; });
  // ---- ponds of their own: in every square of 150 metres one, or none, where the ground is level enough
  const pond = kept(8000, (i, j) => { if (R.ponds < 0.01 || N.cell(i, j, 31) > R.ponds * 0.62) return null; const x = (i + 0.3 + 0.4 * N.cell(i, j, 32)) * 150, z = (j + 0.3 + 0.4 * N.cell(i, j, 33)) * 150, r = 7 + 13 * N.cell(i, j, 34); let lo = 1e9, hi = -1e9; for (let k = 0; k < 8; k++) { const h = bare(x + Math.cos(k * TAU / 8) * r * 1.25, z + Math.sin(k * TAU / 8) * r * 1.25); lo = Math.min(lo, h); hi = Math.max(hi, h); } if (hi - lo > 2.6 || lo < 1.6 || V.e < 26 || V.lake < 1.6 || C.w < -0.75) return null; return { x, z, r, y: lo - 0.22, deep: 0.8 + r * 0.05 }; });
  // the ground before ponds and hands
  function bare(x, z) {
    const c = coarse(x, z); drain.near(x + wx(x, z), z + wz(x, z), V); let h = c.h; const steep = Math.hypot(c.gx, c.gz), calm = sm(1, 46, V.e) * sm(1, 1.7, V.lake);
    if (h > -6) {
      if (R.rugged > 0.01 && steep > 0.03) h += gully(x, z, c.gx, c.gz, R.rugged * (0.45 + 0.75 * c.m)) * calm * sm(0.5, 9, h); h += (N(x / 31, z / 31 + 3.3) * 0.75 + N(x / 12.7 + 9.1, z / 12.7) * 0.24) * (0.35 + R.rugged * (0.5 + c.m)) * (0.25 + 0.75 * calm) * sm(0.3, 4, h);
      if (c.d > 0.01) { const u = (x * 0.83 + z * 0.56) / 64 + N(x / 150, z / 150) * 1.1, f = u - Math.floor(u), s = f < 0.72 ? sm(0, 0.72, f) : 1 - sm(0.72, 1, f); h += c.d * calm * (s * 7.5 * (0.6 + 0.5 * N(x / 210 + 5, z / 210)) + N(x / 420, z / 420 + 8) * 7 + 3); }
      if (R.terraces > 0.01 && steep > 0.05 && steep < 0.75 && h > 4) { const a = R.terraces * sm(0.05, 0.14, steep) * (1 - sm(0.5, 0.75, steep)) * calm * (1 - c.m * 0.8) * sm(-0.1, 0.25, N(x / 300 + 1.7, z / 300) + R.terraces - 0.3); if (a > 0) { const step = 2.4, u = h / step, f = u - Math.floor(u); h = lerp(h, (Math.floor(u) + sm(0.62, 0.98, f)) * step, a); } }
      if (R.cliffs > 0.01 && h > -1.5) { const k = sm(0.02, 0.3, N(x / 520 + 30.3, z / 520 + 4.4) + (R.cliffs - 0.5) * 0.9) * R.cliffs; if (k > 0) { h += k * 15 * sm(0.4, 3.4, h + N(x / 22, z / 22) * 0.9) * sm(0, 26, V.e) * (1 - sm(30, 70, h)); if (h > 26) { const step = 19, u = h / step + N(x / 190, z / 190 + 9) * 0.5, q = u - Math.floor(u); h += k * c.m * calm * (sm(0.3, 0.72, q) - q) * step * 0.6 * sm(-0.1, 0.35, N(x / 260 + 6, z / 260)); } } }
      if (R.pillars > 0.01) { const i = Math.floor(x / 74), j = Math.floor(z / 74), p = pillar(i, j); if (p) { const d = Math.hypot(x - p.x, z - p.z) * (1 + 0.2 * N(x / 9, z / 9)); if (d < p.r * 1.5) h += p.h * sm(p.r * 1.35, p.r * 0.8, d) * sm(4, 22, V.e) * (1 + 0.05 * N(x / 6, z / 6)); } }
    }
    // ---- 5: lakes, then the beds of rivers through them, then the beach
    if (V.lake < 1.9) { const s = V.lake + N(x / 46, z / 46) * 0.14 + N(x / 15, z / 15) * 0.04; if (s < 1) h = V.ly + 0.18 * (1 - sm(0, 0.02, 1 - s)) - (0.15 + (2.4 + V.lr * 0.05) * (1 - s * s)) * sm(0, 0.18, 1 - s); else { const y = V.ly + 0.18 + (s - 1) * V.lr * 0.07; h = lerp(y, h, sm(1.04, 1.75, s)); if (s < 1.5) h = lerp(h, Math.max(h, V.ly + 0.18), sm(1.5, 1.2, s)); } }
    if (V.e < 90) { const w = V.w, dryland = sm(-0.6, 1.4, c.h) * sm(1.0, 1.5, V.lake), deep = 0.35 + 0.34 * Math.pow(w, 0.72), wide = Math.min(88, 12 + w * 2.6 + 66 * (1 - Math.min(1, steep * 1.9))); if (V.e < 0) { const s = 1 + V.e / w, bed = V.y + 0.1 - (deep + 0.15) * (1 - s * s * s); h = lerp(Math.min(h, bed), bed, dryland); } else if (dryland > 0) { const rim = V.level + 0.1 + 0.18 * sm(0, 1.5, V.e) + V.e * 0.035 + V.e * V.e * 0.0012 + 0.25 * sm(0.5, 5, V.e) * (N(x / 9, z / 9 + 2) + 0.4); h = lerp(h, lerp(rim, h, Math.pow(sm(0, wide, V.e), 1.2)), dryland); if (V.e < 9 && dryland > 0) h = lerp(h, Math.max(h, V.y + 0.1), dryland * sm(9, 3, V.e)); } }
    return h > 0 ? h - 1.1 * (1 - Math.exp(-h / 1.1)) * sm(0, 14, V.e) * (1 - R.cliffs * 0.4) : h;
  }
  const note = () => { near.e = V.e; near.w = V.w; near.y = V.y; near.dx = V.dx; near.dz = V.dz; near.fall = V.fall; near.flow = V.flow; near.lake = V.lake; near.ly = V.ly; near.lr = V.lr; near.still = -1e9; };
  // (what was found out about the water here is noted before anything else is asked about some other place)
  const withPonds = (x, z) => { let h = bare(x, z); note(); if (R.ponds > 0.01) { const P = pond(Math.floor(x / 150), Math.floor(z / 150)); if (P) { const s = Math.hypot(x - P.x, z - P.z) / P.r + N(x / 8, z / 8) * 0.12; if (s < 1.5) { h = s < 1 ? P.y + 0.14 - (P.deep + 0.14) * (1 - s * s) : lerp(P.y + 0.14, h, sm(1, 1.5, s)); near.still = s < 1.15 ? P.y : -1e9; } } } return h; };
  const ponds = (x0, z0, x1, z1) => { const out = []; if (R.ponds > 0.01) for (let j = Math.floor(z0 / 150); j <= Math.floor(z1 / 150); j++) for (let i = Math.floor(x0 / 150); i <= Math.floor(x1 / 150); i++) { const P = pond(i, j); if (P) out.push(P); } return out; };
  return { N, S, V, near, coarse, drain, back, withPonds, ponds };
}
export function createLand(R) {
  const B0 = baseOf(R), { N, S, near, coarse, drain, back, withPonds } = B0, strokes = R.strokes || [], after = strokes.filter((s) => ['raise', 'lower', 'level', 'soften'].includes(s.do)), afterAt = laid(after);
  // ---- rivers drawn by hand: a smooth line whose level only ever falls
  const drawn = strokes.filter((s) => s.do === 'river').map((s) => ({ s, pts: smoothed(s.at, 10), levels: null })), drawnAt = laid(drawn.map((q) => ({ at: q.pts, r: q.s.r })), (s) => s.r + 60);
  const pool = strokes.filter((s) => s.do === 'pond' || s.do === 'lake').map((s) => ({ s, x: s.at[0][0], z: s.at[0][1], r: s.r, y: null, deep: s.do === 'lake' ? 2.2 + s.r * 0.03 : 0.9 + s.r * 0.04 })), poolAt = laid(pool.map((q) => ({ at: [[q.x, q.z]], r: q.r })), (s) => s.r * 1.7);
  // ---- 6: hands. A river's level: what the ground is along it, but never higher than it was before
  const levels = (q) => { if (q.levels) return q.levels; const P = q.pts, L = q.levels = new Float64Array(P.length); let y = 1e9; P.forEach(([x, z], k) => { y = Math.min(y, Math.max(0, withPonds(x, z) - 0.5)); L[k] = y; }); for (let k = P.length - 2; k >= 0; k--) L[k] = Math.max(L[k], L[k + 1]); return L; };
  const still = (q) => { if (q.y != null) return q.y; let lo = 1e9; for (let k = 0; k < 12; k++) lo = Math.min(lo, worked(q.x + Math.cos(k * TAU / 12) * q.r, q.z + Math.sin(k * TAU / 12) * q.r)); return (q.y = Math.max(0.1, lo - 0.2)); };
  const worked = (x, z) => { let h = withPonds(x, z); for (const n of afterAt(x, z)) { const s = after[n], [d] = off(s.at, x, z); if (d >= s.r) continue; const k = soft(d, s.r); if (s.do === 'raise') h += s.by * k; else if (s.do === 'lower') h -= s.by * k; else if (s.do === 'level') h = lerp(h, s.y, sm(1, 0.72, d / s.r)); else { const c = coarse(x, z).h; h = lerp(h, c, k); } } return h; };
  let hx = NaN, hz = NaN, hh = 0; const own = { e: 1e9, w: 0, y: 0, dx: 0, dz: 0, still: -1e9 };
  function heightAt(x, z) {
    if (x === hx && z === hz) return hh; if (drawn.length) for (const n of drawnAt(x, z)) levels(drawn[n]); if (pool.length) for (const n of poolAt(x, z)) still(pool[n]); let h = worked(x, z); own.e = 1e9; own.still = -1e9;
    if (drawn.length) for (const n of drawnAt(x, z)) { const q = drawn[n], P = q.pts, L = levels(q); let best = 1e9, y = 0, bx = 0, bz = 0; for (let k = 0; k + 1 < P.length; k++) { const ax = P[k][0], az = P[k][1], ux = P[k + 1][0] - ax, uz = P[k + 1][1] - az, l2 = ux * ux + uz * uz || 1, t = clamp(((x - ax) * ux + (z - az) * uz) / l2, 0, 1), d = Math.hypot(x - ax - ux * t, z - az - uz * t); if (d < best) { best = d; y = lerp(L[k], L[k + 1], t); bx = ux / Math.sqrt(l2); bz = uz / Math.sqrt(l2); } }
      const w = q.s.r, e = best - w * (1 + 0.18 * N(x / 19, z / 19)), wide = 8 + w * 2.4; if (e > wide) continue; if (e < 0) { const s = 1 + e / w; h = y + 0.1 - (0.5 + 0.3 * Math.pow(w, 0.75)) * (1 - s * s * s); } else { h = lerp(y + 0.1 + e * 0.07, h, sm(0, wide, e)); if (e < 6) h = lerp(h, Math.max(h, y + 0.1), sm(6, 2, e)); } if (e < own.e) { own.e = e; own.w = w; own.y = y; own.dx = bx; own.dz = bz; } }
    if (pool.length) for (const n of poolAt(x, z)) { const q = pool[n], y = still(q); const s = Math.hypot(x - q.x, z - q.z) / q.r + N(x / (4 + q.r * 0.35), z / (4 + q.r * 0.35)) * 0.14; if (s > 1.6) continue; h = s < 1 ? y + 0.1 - (q.deep + 0.1) * (1 - s * s) : lerp(y + 0.1, h, sm(1, 1.6, s)); if (s >= 1) h = lerp(h, Math.max(h, y + 0.1), sm(1.5, 1.15, s)); if (s < 1.15) own.still = y; }
    hx = x; hz = z; hh = h; return h;
  }
  const waterAt = (x, z, h = heightAt(x, z)) => { heightAt(x, z); let y = h < 0 ? 0 : null; if (near.e < 1.5 && near.y > h) y = Math.max(y ?? -1e9, near.y); if (near.lake < 1.35 && near.ly > h) y = Math.max(y ?? -1e9, near.ly); if (near.still > h) y = near.still; if (own.e < 1.5 && own.y > h) y = Math.max(y ?? -1e9, own.y); if (own.still > h) y = own.still; return y; };
  // how fast water runs at a place, metres a second: [x, z]. Fastest in the middle of a bed, and where it falls steeply
  const runs = (x, z) => { heightAt(x, z); const q = own.e < 0 ? own : near.e < 0 ? near : null; if (!q || (q === near && near.lake < 1)) return [0, 0]; const v = Math.min(2.2, 0.35 + 5 * Math.sqrt(Math.max(0, q === near ? near.fall : 0.01))) * sm(0, 0.6, -q.e / Math.max(1, q.w)); return [q.dx * v, q.dz * v]; };
  const normalAt = (x, z, e = 1.2) => { const a = heightAt(x - e, z) - heightAt(x + e, z), b = heightAt(x, z - e) - heightAt(x, z + e), l = Math.hypot(a, 2 * e, b); return [a / l, 2 * e / l, b / l]; };

  // ---- what grows there. Each country says how warm and how wet it likes it; the one that likes a place best has it
  const list = COUNTRY_IDS.map((id, n) => ({ id, n, ...COUNTRIES[id], fav: R.favour?.[id] ?? 1 })), TOP = list.find((q) => q.id === 'snow'), ALP = list.find((q) => q.id === 'alpine'), growing = strokes.filter((s) => s.do === 'grow' || s.do === 'clear' || s.do === 'path'), growAt = laid(growing, (s) => s.r + 3);
  const climate = (x, z, h, out) => { heightAt(x, z); const c = coarse(x, z), e = Math.min(near.e, own.e); out.t = c.t - Math.max(0, h) * LAPSE; out.e = e; out.w = c.w + 0.38 * (1 - sm(2, 70, e)) * sm(-1.1, -0.5, c.w) + 0.25 * (1 - sm(1, 1.7, near.lake)); out.m = c.m; out.d = c.d; out.slope = Math.hypot(c.gx, c.gz); return out; };
  const at = {}; let kx = NaN, kz = NaN; const last = { is: 'meadow', next: 'meadow', edge: 1, trees: 0, bush: 0, path: 9, clear: 0, by: 1 };
  function country(x, z, h, out = {}) {
    if (x === kx && z === kz) return Object.assign(out, last); climate(x, z, h, at); const jt = N(x / 23 + 5, z / 23) * 0.07 + N(x / 6.1, z / 6.1) * 0.045, jw = N(x / 27, z / 27 + 9) * 0.07 + N(x / 6.9 + 4, z / 6.9) * 0.045, t = at.t + jt, w = at.w + jw, level = 1 - sm(0.05, 0.2, at.slope); let a = null, b = null, A = -1, B = -1, sum = 0, tr = 0, bu = 0;
    for (const q of list) { if (q.fav <= 0) continue; let s; if (q === TOP && t < q.t) s = 1; else { const u = (t - q.t) / q.a, v = (w - q.w) / q.b; s = Math.exp(-u * u - v * v); } s *= q.often * q.fav; if (q.patch) s *= clamp(1 + q.keen * (N.fbm(x / q.patch + q.n * 5.1, z / q.patch - q.n * 3.7, 2) * 2.2 - 0.12), 0.02, 2.6); if (q.id === 'marsh') s *= level * (0.25 + 2.2 * (1 - sm(4, 44, at.e))); if (q.id === 'dunes') s *= 1 + at.d; const k = s * s * s * s; sum += k; tr += k * q.trees; bu += k * q.bush; if (s > A) { B = A; b = a; A = s; a = q; } else if (s > B) { B = s; b = q; } }
    a ||= list[0]; b ||= a; last.is = a.id; last.next = b.id; last.edge = A > 0 ? clamp((A - B) / A * 2.2, 0, 1) : 1; last.trees = sum ? tr / sum : 0; last.bush = sum ? bu / sum : 0; last.path = 9; last.clear = 0; last.by = 1;
    if (t < ALP.t) last.trees *= 1 - 0.75 * sm(ALP.t, ALP.t - 0.35, t); if (growing.length) for (const n of growAt(x, z)) { const s = growing[n], [d] = off(s.at, x, z); if (s.do === 'path') { last.path = Math.min(last.path, d - s.r + N(x / 2.3, z / 2.3) * 0.25); continue; } const k = d + N(x / 17 + n, z / 17) * Math.min(9, s.r * 0.22) + N(x / 5, z / 5) * 1.2; if (k > s.r) continue; if (s.do === 'clear') { last.clear = 1; last.trees = last.bush = 0; continue; } const q = COUNTRIES[s.is]; last.is = last.next = s.is; last.edge = 1; last.clear = 0; last.by = s.by; last.trees = q.trees * s.by; last.bush = q.bush * s.by; }
    last.t = at.t; last.w = at.w; last.e = at.e; last.slope = at.slope; kx = x; kz = z; return Object.assign(out, last);
  }
  // ---- the ground's own colours
  const CANOPY = { forest: [0.23, 0.31, 0.13], pines: [0.17, 0.25, 0.15], jungle: [0.14, 0.27, 0.11], bamboo: [0.38, 0.43, 0.20], blossom: [0.58, 0.50, 0.40] }, FALLEN = { forest: [0.52, 0.34, 0.14], blossom: [0.52, 0.36, 0.16] };      // (what a wood looks like from so far off that its trees are no longer drawn)
  const ROCK = [[0.44, 0.42, 0.39], [0.54, 0.49, 0.42], [0.36, 0.36, 0.35]], SAND = [0.80, 0.72, 0.54], MUD = [0.30, 0.26, 0.18], SNOW = [0.93, 0.95, 0.98], q = {}; const winter = R.season === 'winter', autumn = R.season === 'autumn';
  const colour = (x, z, h, ny) => {
    country(x, z, h, q); const A = COUNTRIES[q.is].soil, B = COUNTRIES[q.next].soil, e = 0.5 + 0.5 * q.edge, v = N(x / 19, z / 19 + 2), u = N(x / 3.7 + 7, z / 3.7), g = 1 + v * 0.16 + u * 0.08; let r0 = lerp(B[0], A[0], e) * g, r1 = lerp(B[1], A[1], e) * g, r2 = lerp(B[2], A[2], e) * g; const to = (c, k) => { if (k > 0) { r0 += (c[0] - r0) * k; r1 += (c[1] - r1) * k; r2 += (c[2] - r2) * k; } };
    { const k = clamp(q.trees * 1.3, 0, 1) * 0.62, c = CANOPY[q.is]; if (c) to(autumn && FALLEN[q.is] || c, k); } if (autumn && q.t > -0.8) to([0.50, 0.40, 0.18], 0.22); const shoreline = 1 - sm(1.1, 2.6, h + v * 0.7); if (shoreline > 0 && R.sea > 0.01) to(SAND, shoreline * (1 - sm(0.28, 0.6, q.slope)) * (q.e < 3 ? 0.4 : 1)); if (q.e < 2.4) to(q.w < -0.5 ? SAND : [0.47, 0.44, 0.38], (1 - sm(0.2, 2.4, q.e)) * 0.85); const wet = waterAt(x, z, h); if (wet != null) to(wet === 0 && h < 0 ? [0.62, 0.58, 0.44] : MUD, 0.75);
    const bareness = sm(0.76, 0.60, ny + v * 0.05 + u * 0.03); if (bareness > 0) { const b = N(h / 11 + N(x / 210 + 3, z / 210) * 7, (x - z) / 340 + 20) * 0.5 + 0.5, c = q.w < -0.3 ? [0.66, 0.47, 0.32] : ROCK[0]; to([lerp(c[0], ROCK[1][0], b * 0.5) * (1 + u * 0.16), lerp(c[1], ROCK[1][1], b * 0.5) * (1 + u * 0.16), lerp(c[2], ROCK[2][2], b * 0.4) * (1 + u * 0.16)], bareness); }
    const snow = q.is === 'snow' ? 1 : sm(-1.0, -1.28, q.t + v * 0.12) + (winter ? sm(0.1, -0.35, q.t + v * 0.1) : 0); if (snow > 0 && wet == null) to(SNOW, clamp(snow, 0, 1) * sm(0.58, 0.76, ny + u * 0.04)); if (q.path < 0.8) to([0.50, 0.42, 0.30], 1 - sm(-0.1, 0.8, q.path)); return [clamp(r0, 0, 1), clamp(r1, 0, 1), clamp(r2, 0, 1)];
  };
  // ---- a good place to begin: dry, fairly level, near water, and with something to look at. Spirals out from the middle until it likes what it sees
  let begin = null; const start = () => {
    if (begin) return begin; if (R.start) { const [x, z] = R.start; return (begin = [x, z, 0]); } let best = -1e9; for (let n = 0; n < 420; n++) { const a = n * 2.39996, r = 46 * Math.sqrt(n) * Math.sqrt(S), x = Math.cos(a) * r, z = Math.sin(a) * r, h = heightAt(x, z); if (h < 2.2 || waterAt(x, z, h) != null) continue; const e = Math.min(near.e, (near.lake - 1) * 60), ny = normalAt(x, z, 4)[1]; if (ny < 0.94) continue; let view = 0, yaw = 0, far = -1e9; for (let k = 0; k < 8; k++) { const b = k * TAU / 8, p = coarse(x + Math.sin(b) * 420, z + Math.cos(b) * 420).h - h, m = coarse(x + Math.sin(b) * 110, z + Math.cos(b) * 110).h - h, v = Math.min(p, 120) - Math.max(0, m) * 1.6; view += Math.abs(p) * 0.02; if (v > far) { far = v; yaw = b; } } let wood = 0; for (const d of [-55, -30, 0, 30, 60]) { const X = x + Math.sin(yaw) * d, Z = z + Math.cos(yaw) * d; country(X, Z, heightAt(X, Z), q); wood += q.trees * (d < 0 ? 0.3 : 0.18); } const s = -Math.abs(e - 24) * 0.05 + view + far * 0.03 - Math.min(1, wood) * 9 - r * 0.0012; if (s > best) { best = s; begin = [Math.round(x * 10) / 10, Math.round(z * 10) / 10, Math.round(yaw * 100) / 100]; } } return (begin ||= [0, 0, 0]);
  };
  const ponds = (x0, z0, x1, z1) => { const out = B0.ponds(x0, z0, x1, z1); for (const p of pool) if (p.x + p.r * 1.4 > x0 && p.x - p.r * 1.4 < x1 && p.z + p.r * 1.4 > z0 && p.z - p.r * 1.4 < z1) out.push({ x: p.x, z: p.z, r: p.r, y: still(p), deep: p.deep }); return out; };
  return { recipe: R, heightAt, normalAt, waterAt, runs, climate, country, colour, drain, back, ponds, near, own, drawn: () => drawn.map((d) => ({ pts: d.pts, levels: levels(d), r: d.s.r })), get start() { return start(); }, coarse, noise: N, LAPSE };
}

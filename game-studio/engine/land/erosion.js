// Land that looks as if water had run off it for ten thousand years: gullies straight down the slope and joining as they go, sharp
// ridges between them, fans at the foot. No water is simulated. A filter is laid over the height function of terrain.js: noise made
// of stripes that run the way the land falls, in several sizes, each size following the slope that the one before it left, so that
// small gullies run off the sides of large ones and into them. (The idea is Clay John's eroded terrain noise, refined by Fewes and
// by Rune Skovbo Johansen in his erosion filter; this is written afresh from the idea.)
//
//   const F = createFilter({ amount, gullies, ridges, detail, seed });      // what the ground's settings say
//   F.begin(S, gx, gz, hollow, turning, even);  F.carve(S, x, z, finest);         // S: the state of one point, a Float64Array(7)
//   S[LOW] how much lower the point is now;   S[RIDGE] -1 in the bed of a gully .. 1 on a ridge;   S[GX], S[GZ] the slope now
//
//   const L = erode(H, { size, cells, ...settings });      // the land itself: H(x, z) is the height before
//   L.heightAt(x, z)   L.ridgeAt(x, z)   L.node(i, j)   L.fill()   L.skin(n)
//
// One ground for everything: the filter is asked once for each corner of the grid the physics stands on, the first time anybody
// needs that corner, and kept. heightAt is the height of that very grid, triangle by triangle, so what is drawn, what is walked on
// and what a check with no screen is told are the same surface. Gullies too fine for the grid go on in L.skin, a picture of which
// way the ground faces that only the eye sees.
import { clamp } from '../math.js';

const TAU = Math.PI * 2, sm = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const LOW = 0, RIDGE = 1, KEEP = 2, GX = 3, GZ = 4, NEXT = 5, TURN = 6;      // the state: lowered by; ridge or bed; how much is left to finer gullies; the slope now; the octave to go on with; how fast the way down turns
const FINER = 0.46;      // each size of gully is this much of the one before
const CELL = 1.15;       // a patch of stripes that agree is about this many gullies wide
const REACH = 1.2;       // and reaches this many cells out, fading
const STEEP = 0.95;      // ground up to this steep can be walked (about 43 degrees): a gully never takes it past what a walker can climb

export function createFilter(o = {}) {
  const amount = Math.max(0, o.amount ?? 1), size = Math.max(2, o.gullies ?? 26), sharp = clamp(o.ridges ?? 0.6, 0, 1), octaves = clamp(Math.round(o.detail ?? 5), 1, 8);
  // where each patch has its middle, inside its cell: a table shuffled by the seed, the same on every machine
  const P = new Uint8Array(256), PX = new Float64Array(256), PZ = new Float64Array(256); let q = (Math.imul((o.seed | 0) + 1, 7919) + 13) >>> 0; const rnd = () => { q = (Math.imul(q, 1664525) + 1013904223) >>> 0; return q / 4294967296; };
  for (let i = 0; i < 256; i++) P[i] = i; for (let i = 255; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)), t = P[i]; P[i] = P[j]; P[j] = t; } for (let i = 0; i < 256; i++) { PX[i] = 0.2 + 0.6 * rnd(); PZ[i] = 0.2 + 0.6 * rnd(); }
  const R2 = REACH * REACH, W0 = TAU * CELL;
  const F = { octaves, sizes: Array.from({ length: octaves }, (_, k) => size * FINER ** k), amount };

  // One point begins: the slope of the land there, how far it lies in a hollow (positive) or on a rise (negative), and how fast the way down
  // turns from one place to the next (radians a metre): where it turns within the width of a gully no gully of that size can run. even: 0..1, how
  // far the ground above the place and the ground below it are of one slope: at the very foot of a wall, and at its brink, nothing is dug
  F.begin = (S, gx, gz, hollow = 0, turning = 0, even = 1) => { S[LOW] = 0; S[RIDGE] = clamp(-hollow, -1, 1); S[KEEP] = even; S[GX] = gx; S[GZ] = gz; S[NEXT] = 0; S[TURN] = turning; return S; };
  // ...and is carved, by every size of gully down to `finest` metres across that has not been at it yet
  F.carve = (S, x, z, finest = 0) => {
    let ridge = S[RIDGE], keep = S[KEEP], gx = S[GX], gz = S[GZ], low = S[LOW], k = S[NEXT];
    for (; k < octaves; k++) {
      const s = size * FINER ** k; if (s < finest) break; const steep = Math.hypot(gx, gz); if (steep < 1e-4) { k = octaves; break; }
      // The stripes: in each of the nine cells round the point a wave runs across the slope as it is here; they are added as arrows,
      // so what comes out is one wave whose place in its cycle is agreed on by whichever patches are near.
      const tx = -gz / steep, tz = gx / steep, c = s * CELL, u = x / c, v = z / c, iu = Math.floor(u), iv = Math.floor(v), fu = u - iu, fv = v - iv; let a = 0, b = 0, W = 0;
      for (let dj = -1; dj <= 1; dj++) { const row = P[(iv + dj + k * 37) & 255]; for (let di = -1; di <= 1; di++) {
        const h = P[(iu + di + row) & 255], dx = fu - di - PX[h], dz = fv - dj - PZ[h], d2 = dx * dx + dz * dz; if (d2 >= R2) continue;
        let w = 1 - d2 / R2; w *= w; const ph = W0 * (dx * tx + dz * tz); a += w * Math.cos(ph); b += w * Math.sin(ph); W += w;
      } }
      const m = Math.hypot(a, b), sure = sm(0, 0.35, m / (W || 1)); if (m < 1e-12) continue;
      // the shape across a gully: 1 on the ridge, -1 in its bed. Round, or with an edge along the ridge and a narrower bed
      const co = a / m, si = b / m, half = Math.sqrt(Math.max(0, (1 - co) / 2)), side = si < 0 ? -1 : 1, ph = Math.atan2(si, co), hard = 0.5 * (1 - 2 * Math.abs(ph) / Math.PI) + 0.5 * (1 - 2 * half);
      const f = (co + (hard - co) * sharp) * sure, df = (-si + (-side * (1 / Math.PI + 0.5 * Math.sqrt(Math.max(0, (1 + co) / 2))) + si) * sharp) * sure;
      // how deep: with the size of the gully and the steepness of the ground; nothing on nearly level ground
      const on = k ? 1 : sm(0.07, 0.34, steep), most = steep < STEEP ? s / TAU * Math.sqrt(Math.max(0, 1.08 - steep * steep)) : Infinity, turns = s * S[TURN] * 1.3, calm = 1 / (1 + turns * turns), deep = Math.min(amount * 0.155 * s * steep / (0.45 + steep), most) * calm, part = keep * on, was = ridge;
      ridge = was + (f - was) * part; low += deep * part * (0.35 - ridge);
      // the foot of a slope: what came down the largest gullies lies below them in fans, highest where each comes out
      if (k === 0) low -= amount * s * 0.045 * calm * sm(0.03, 0.1, steep) * (1 - sm(0.14, 0.34, steep)) * Math.max(0, -f) * (1 - 0.6 * sm(0, 0.8, S[RIDGE]));
      const g = deep * part * df * TAU / s; gx += g * tx; gz += g * tz;
      keep = part * (1 - 0.95 * Math.abs(f * f * f));      // the crest of a ridge and the bed of a gully are left to themselves: finer gullies begin and end beside them
    }
    S[LOW] = low; S[RIDGE] = ridge; S[KEEP] = keep; S[GX] = gx; S[GZ] = gz; S[NEXT] = k; return S;
  };
  return F;
}

// ---- the land, carved ----
// The last few lands worked out are kept: a scene, its physics, its checks and the command that moved a slider all ask for the same one.
const KNOWN = new Map(), MOST = 4;

// H: (x, z) -> the height before. o: { size, cells, water (level or null), key, erosion, gullies, ridges, detail, seed, reach }
// key: a text that is the same for the same land (H and everything in o), or nothing if the land is not to be kept.
export function erode(H, o) {
  if (o.key && KNOWN.has(o.key)) { const L = KNOWN.get(o.key); KNOWN.delete(o.key); KNOWN.set(o.key, L); return L; }
  const { size, cells: n } = o, half = size / 2, c = size / n, N = n + 1, F = createFilter({ amount: o.erosion, gullies: o.gullies, ridges: o.ridges, detail: o.detail, seed: o.seed }), S = new Float64Array(7);
  const M = clamp(Math.round(0.16 * F.sizes[0] / c), 1, 8), e = M * c, B = n + 1 + 2 * M;      // the slope that gullies follow is taken over e metres: wide enough to pass over the land's own small bumps
  const base = new Float64Array(B * B).fill(NaN), high = new Float32Array(N * N).fill(NaN), ridge = new Float32Array(N * N), rest = new Float32Array(N * N * 3), W = o.water ?? null;
  const at = (i, j) => { const k = i + M + (j + M) * B; let v = base[k]; if (v !== v) v = base[k] = H(-half + i / n * size, -half + j / n * size); return v; };
  // A knife's edge in the land, such as the crest of a dune, would cross the square grid as the teeth of a saw. There a corner is as high as the land is on the
  // average a little to either side of the edge, measured between the corners too: so the crest is worn round, and runs smoothly from one square into the next.
  const ACROSS = [-3, -2, -1, 0, 1, 2, 3].map((q) => [q * 0.5 * c, Math.exp(-((q * 0.5) ** 2) / 1.7)]), WHOLE = ACROSS.reduce((s, [, w]) => s + w, 0);
  const worn = (i, j) => { const h = at(i, j), a = at(i - 1, j), b = at(i + 1, j), d = at(i, j - 1), f = at(i, j + 1), sharp = sm(0.05, 0.2, (h - (a + b + d + f) / 4) / c); if (sharp <= 0) return h;
    const xx = a + b - 2 * h, zz = d + f - 2 * h, xz = (at(i + 1, j + 1) - at(i + 1, j - 1) - at(i - 1, j + 1) + at(i - 1, j - 1)) / 4, turn = 0.5 * Math.atan2(2 * xz, xx - zz) + Math.PI / 2, ux = Math.cos(turn), uz = Math.sin(turn), x = -half + i * c, z = -half + j * c; let s = 0; for (const [q, w] of ACROSS) s += w * (q ? H(x + ux * q, z + uz * q) : h); return h + (Math.min(h, s / WHOLE) - h) * sharp; };      // (turn: the way in which the land bends most, which is across the edge)
  // under water the filter fades: a bed is smoothed by what settles on it. h: the height before
  const wet = (h) => (W == null ? 1 : 1 - 0.8 * sm(0.5, 5, W - h));
  // How much a place is lowered in the end. h: how high it was; lie: the lowest of the ground beside it, e metres off. Two things hold it: a gully
  // digs no deeper than the ground it runs out onto (so there are no pits for a walker to be caught in, and no ponds at the foot of a slope),
  // and on gentle ground the water's edge stays where it was (on a steep shore gullies run down into the water: that is how coves are made).
  const EASE = 0.5, lower = (h, lie, steep) => { let low = S[LOW] * wet(h); if (low <= 0) return low; if (W != null) { const t = sm(0.16, 0.42, steep); if (t < 1) low = Math.min(low, (Math.abs(h - W) * 0.8 + 0.04) / (1 - t)); } const d = h - low - lie + EASE; return d >= EASE ? low : h - lie + EASE - (d <= -EASE ? 0 : (d + EASE) ** 2 / (4 * EASE)); };
  // h: the height here; a, b: e metres to -x and +x; d, f: to -z and +z; p, q, r, t: at the corners (-x -z, +x -z, -x +z, +x +z)
  const begin = (h, a, b, d, f, p, q, r, t) => { const gx = (b - a) / (2 * e), gz = (f - d) / (2 * e), xx = (a + b - 2 * h) / (e * e), zz = (d + f - 2 * h) / (e * e), xz = (t - q - r + p) / (4 * e * e), g2 = gx * gx + gz * gz + 1e-4;
    const one = (u, v, m) => (u * v <= 0 ? 0 : Math.min(2.4 * Math.abs(u), 2.4 * Math.abs(v), Math.abs(m))), ex = one((h - a) / e, (b - h) / e, gx), ez = one((h - d) / e, (f - h) / e, gz); F.begin(S, gx, gz, (a + b + d + f - 4 * h) / (e * 1.4), Math.hypot(gx * xz - gz * xx, gx * zz - gz * xz) / g2, Math.min(1, Math.sqrt((ex * ex + ez * ez) / g2))); return Math.sqrt(g2); };
  const L = { cells: n, size, step: c, filter: F, ridge, high,
    // one corner of the grid (i along x, j along z), worked out the first time it is asked for
    node(i, j) { const k = i + j * N; let v = high[k]; if (v === v) return v; const h = worn(i, j), a = at(i - M, j), b = at(i + M, j), d = at(i, j - M), f = at(i, j + M); const steep = begin(h, a, b, d, f, at(i - M, j - M), at(i + M, j - M), at(i - M, j + M), at(i + M, j + M)); F.carve(S, -half + i * c, -half + j * c, 2.2 * c);
      ridge[k] = S[RIDGE]; rest[k * 3] = S[KEEP]; rest[k * 3 + 1] = S[GX]; rest[k * 3 + 2] = S[GZ]; high[k] = h - lower(h, Math.min(h, a, b, d, f), steep); return high[k]; },      // (as it is kept: the first to ask hears the same as the next)
    fill() { for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) L.node(i, j); return L; },
    // The same, and the skin m by m after it, for a page that somebody is looking at: a few rows at a time (scene.js). What it hands back is how far along it is, 0 to 1. Whoever asks for either
    // before this is through gets the rest of it at once
    *slowly(m = 0) { for (let j = 0; j <= n; j++) { for (let i = 0; i <= n; i++) L.node(i, j); if (j & 1) yield j / n * (m ? 0.6 : 1); } if (m) { const d = begun = { m, it: skinning(m), at: null }; while (begun === d) { d.at = d.it.next(); if (d.at.done) break; yield 0.6 + 0.4 * d.at.value; } } },
    // Any point, worked out afresh with no gully finer than `finest`: how the land beyond the ground's edge is asked for
    // (out: if given, takes [height, ridge])
    afresh(x, z, finest, out) { const h = H(x, z), a = H(x - e, z), b = H(x + e, z), d = H(x, z - e), f = H(x, z + e); const steep = begin(h, a, b, d, f, H(x - e, z - e), H(x + e, z - e), H(x - e, z + e), H(x + e, z + e)); F.carve(S, x, z, finest); const y = h - lower(h, Math.min(h, a, b, d, f), steep); if (out) { out[0] = y; out[1] = S[RIDGE]; } return y; },
    // the height of the ground's own triangles (each cell is split from its corner at +x to its corner at +z, as the physics splits it)
    heightAt(x, z) { let u = (x + half) / c, v = (z + half) / c; const i = clamp(Math.floor(u), 0, n - 1), j = clamp(Math.floor(v), 0, n - 1); u -= i; v -= j; const b = L.node(i, j + 1), d = L.node(i + 1, j);
      if (u + v <= 1) { const a = L.node(i, j); return a + (d - a) * u + (b - a) * v; } const q = L.node(i + 1, j + 1); return q + (b - q) * (1 - u) + (d - q) * (1 - v); },
    ridgeAt(x, z) { let u = clamp((x + half) / c, 0, n - 1e-6), v = clamp((z + half) / c, 0, n - 1e-6); const i = Math.floor(u), j = Math.floor(v), k = i + j * N; u -= i; v -= j; L.node(i, j); L.node(i + 1, j); L.node(i, j + 1); L.node(i + 1, j + 1); return (ridge[k] * (1 - u) + ridge[k + 1] * u) * (1 - v) + (ridge[k + N] * (1 - u) + ridge[k + N + 1] * u) * v; },
    // A picture of the ground's skin, m by m, four bytes a place: which way it faces (x and z of its normal), ridge or bed, and how
    // much of the finer gullies it still has. The gullies go on here past what the grid can hold.
    skin(m) { const d = begun?.m === m ? begun : { it: skinning(m), at: null }; begun = null; while (!d.at?.done) d.at = d.it.next(); return d.at.value; },
  };
  let begun = null;      // (a skin that is being drawn, or that is drawn and has not been asked for)
  function* skinning(m) {
      L.fill(); const px = new Uint8Array(m * m * 4), t = size / m, fine = 2.2 * t, node = (k, q) => rest[k * 3 + q];
      const nx = new Float32Array(N * N), nz = new Float32Array(N * N), y = (i, j) => high[clamp(i, 0, n) + clamp(j, 0, n) * N];
      for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) { const k = i + j * N, wi = i === 0 || i === n ? c : 2 * c, wj = j === 0 || j === n ? c : 2 * c; nx[k] = (y(i + 1, j) - y(i - 1, j)) / wi; nz[k] = (y(i, j + 1) - y(i, j - 1)) / wj; }
      for (let j = 0, o4 = 0; j < m; j++) { if (j % 12 === 11) yield j / m; const z = -half + (j + 0.5) * t, v0 = clamp((j + 0.5) / m * n, 0, n - 1e-6), jj = Math.floor(v0), v = v0 - jj; for (let i = 0; i < m; i++, o4 += 4) {
        const x = -half + (i + 0.5) * t, u0 = clamp((i + 0.5) / m * n, 0, n - 1e-6), ii = Math.floor(u0), u = u0 - ii, a = ii + jj * N, b = a + 1, d = a + N, q = d + 1, wa = (1 - u) * (1 - v), wb = u * (1 - v), wd = (1 - u) * v, wq = u * v;
        const g0 = nx[a] * wa + nx[b] * wb + nx[d] * wd + nx[q] * wq, g1 = nz[a] * wa + nz[b] * wb + nz[d] * wd + nz[q] * wq; let gx = g0, gz = g1, rd = ridge[a] * wa + ridge[b] * wb + ridge[d] * wd + ridge[q] * wq;
        const kp = node(a, 0) * wa + node(b, 0) * wb + node(d, 0) * wd + node(q, 0) * wq;
        if (kp > 0.02) { S[LOW] = 0; S[RIDGE] = rd; S[KEEP] = kp; S[GX] = node(a, 1) * wa + node(b, 1) * wb + node(d, 1) * wd + node(q, 1) * wq; S[GZ] = node(a, 2) * wa + node(b, 2) * wb + node(d, 2) * wd + node(q, 2) * wq; S[NEXT] = L.held; S[TURN] = 0; const sx = S[GX], sz = S[GZ], under = wet(high[a]); F.carve(S, x, z, fine); gx += (S[GX] - sx) * under; gz += (S[GZ] - sz) * under; rd += (S[RIDGE] - rd) * under; }
        const l = 1 / Math.hypot(gx, 1, gz); px[o4] = Math.round((-gx * l * 0.5 + 0.5) * 255); px[o4 + 1] = Math.round((-gz * l * 0.5 + 0.5) * 255); px[o4 + 2] = Math.round(clamp(rd * 0.5 + 0.5, 0, 1) * 255); px[o4 + 3] = Math.round(clamp(kp, 0, 1) * 255);
      } }
      return px;
  }
  L.held = F.sizes.filter((s) => s >= 2.2 * c).length;      // how many sizes of gully the grid itself holds
  if (o.key) { KNOWN.set(o.key, L); if (KNOWN.size > MOST) KNOWN.delete(KNOWN.keys().next().value); }
  return L;
}

// ---- put to the ground of a world (terrain.js) ----
// T: what createTerrain made; H: its height function; g: the world's ground settings; sea: where water usually lies in this kind of
// land (whether this world has any or not, so that the land is the same with water and without). T is told of the carved ground.
const RIM = 4;      // beyond the ground's edge the country is drawn in rings (land/ground.js): the first with cells this many of the ground's own, each further one twice as wide with cells twice the size
export function carve(T, H, g, sea) {
  const { size, half, vista } = T, rim = T.rim = RIM, n = clamp(Math.round(size / 1.25 / 8) * 8, 24, 320), c = size / n;
  const L = T.eroded = erode(H, { size, cells: n, water: sea, erosion: g.erosion, gullies: g.gullies, ridges: g.ridges, detail: g.detail, seed: g.seed, key: JSON.stringify([T.land, T.relief, g.scale, g.seed, g.level, size, vista, g.erosion, g.gullies, g.ridges, g.detail, g.shape || "", g.river, g.deep]) });
  // beyond the ground's edge no gully is finer than the mesh out there can show; that mesh grows coarser with the distance
  const finest = T.finest = (d) => 2.1 * c * rim * Math.max(1, d / half) * 0.75, out = [0, 0], far = (x, z) => Math.max(Math.abs(x), Math.abs(z));
  T.cells = n; T.heightAt = (x, z) => { const d = far(x, z); return (d <= half ? L.heightAt(x, z) : L.afresh(x, z, finest(d))) + 0; };
  T.ridgeAt = (x, z) => { const d = far(x, z); if (d <= half) return L.ridgeAt(x, z); L.afresh(x, z, finest(d), out); return out[1]; };
  T.normalAt = (x, z, e = 0.5) => { const y = T.heightAt, gx = (y(x + e, z) - y(x - e, z)) / (2 * e), gz = (y(x, z + e) - y(x, z - e)) / (2 * e), l = Math.hypot(gx, 1, gz); return [-gx / l, 1 / l, -gz / l]; };
  T.gridHeight = (i, j) => {      // (where a vista begins, the last line runs straight between the vista's points: terrain.js)
    const edge = i === 0 || i === n, along = edge ? j : i; if (!vista || !(edge || j === 0 || j === n) || along % rim === 0) return L.node(i, j) + 0;
    const a = along - along % rim, b = a + rim, u = (along - a) / rim; return edge ? L.node(i, a) * (1 - u) + L.node(i, b) * u : L.node(a, j) * (1 - u) + L.node(b, j) * u;
  };
  return T;
}

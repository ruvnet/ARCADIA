// A sea raised by wind. Where waves.js adds up a handful of waves from a table, here there are some four thousand of them, each as high
// as the wind over that much open water makes it, and a swell from far away may run through them. All are added up at once by a Fourier
// transform (Cooley and Tukey, 1965), on squares of water that repeat: two large ones turned against each other, so that nobody sees them
// repeat, one for the waves between, and one for the small ones.
//
// After NVIDIA WaveWorks 2.2 (github.com/NVIDIA-RTX/WaveWorks-Library, MIT, (c) 2026 NVIDIA CORPORATION; its licence is in vendor/waveworks):
// the spectrum and how it spreads about the wind, squares one inside another, each with its own range of waves, and the sideways pull that makes crests
// sharp are its methods, said again in this language. tests/ocean.test.mjs holds the two against each other, number for number.
//
//   const O = createOcean(settings.water)
//   O.at(x0, z0, t, out)    the speck of water that rests at (x0, z0): how far it has been carried (dx, y, dz), how the surface leans and draws together there, how it moves
//   O.moved(x0, z0, t, to)  only how far: to = [dx, y, dz]      O.knot(k)  the sheets at k * TICK seconds, for the graphics card      O.ahead(t)  a little of the work for what comes next
//   O.grids                 the squares: { period, turn: [cos, sin], lean2 (how steep its waves are, squared, on the whole), short, long (metres) }
//
// It is a function of the time alone: whoever asks for a moment gets the same sea, on a phone, a computer, in a game played by several, and in a check with
// no screen. Worked out twenty times a second; in between it is drawn from one to the next, which for waves one can float on is the same to within a hundredth.
import { clamp } from '../math.js';

const TAU = Math.PI * 2, G = 9.81, RAD = Math.PI / 180, TENSION = 0.074 / 1000;
export const N = 64, TICK = 1 / 20, CARRY = 3, RATIO = 4.73, KEEP = 18, FINE = 26;      // N: squares are this many points wide; KEEP: waves that go into a square more often than this are left to the next, so that the shortest still has three points and a half; CARRY: how many of the squares lift what floats

// ---- the spectrum
// How much of the sea is in waves of one length going one way (Hasselmann and others, 1973: JONSWAP; spread about the wind after Donelan, Hamilton and Hui, 1985).
//   s: { peak (the circular frequency of the waves that are highest), alpha, gamma (how far they stand out), ways (1: all go with the wind; 0: every way alike), dir, cut (metres: shorter ones are left out), much }
export function energyOf(s, k, angle) {
  if (s.cut && TAU / k < s.cut) return 0;
  const w2 = k * G + k * k * k * TENSION, w = Math.sqrt(w2), dw = 0.5 * (G + 3 * k * k * TENSION) / w, sigma = w < s.peak ? 0.07 : 0.09, r = Math.exp(-((w - s.peak) ** 2) / (2 * sigma * sigma * s.peak * s.peak));
  let e = s.alpha * G * G * Math.exp(-1.25 * (s.peak / w) ** 4) * s.gamma ** r / w ** 5; e *= 0.5 * 4 * Math.PI * Math.PI * dw / (k * 2);
  const q = w / s.peak, beta = q < 0.95 ? 2.61 * q ** 1.3 : q < 1.6 ? 2.28 * q ** -1.3 : 1.24; let a = angle - s.dir; if (a > Math.PI) a -= TAU; if (a < -Math.PI) a += TAU;
  return e * ((1 - s.ways) / TAU + s.ways * beta / Math.cosh(beta * a) ** 2 / (2 * Math.tanh(beta * Math.PI)));
}
// a wind of v metres a second that has blown over so many metres of water: the waves that are highest, and how high the whole stands
export const windSea = (v, fetch, o = {}) => ({ peak: 22 * (G * G / (Math.max(v, 1e-6) * fetch)) ** 0.33, alpha: 0.076 * (v * v / (fetch * G)) ** 0.22, gamma: o.gamma ?? 3.3, ways: o.ways ?? 1, dir: o.dir ?? 0, cut: o.cut || 0, much: o.much ?? 1 });
// ...and the other way round: what wind, over how much water, raises a sea so high and so long
export function windFor(height, length) { const peak = Math.sqrt(G * TAU / length), alpha = (height / 4) ** 2 * (1 - 0.287 * Math.log(3.3)) * peak ** 4 / (0.25 * G * G), A = G * G * (22 / peak) ** (1 / 0.33), B = G * (alpha / 0.076) ** (1 / 0.22), v = (A * B) ** (1 / 3); return { wind: v, fetch: A / v }; }

// chance, the same every time (Marsaglia's xorshift; a pair of it makes one number that lies about nought: Box and Muller)
export function dice(seed = 0) { let x = 123456789 ^ seed, y = 362436069, z = 521288629, w = 88675123; const next = () => { const t = (x ^ (x << 11)) >>> 0; x = y; y = z; z = w; w = (w ^ (w >>> 19) ^ t ^ (t >>> 8)) >>> 0; return w; }; next(); return () => { const a = Math.max(next() / 4294967296, 1e-6), b = next() / 4294967296; return Math.sqrt(-2 * Math.log(a)) * Math.cos(TAU * b); }; }

// ---- one square: its waves by twos, one going one way and its like going the other. n: points a side; from, to: how often a wave goes into the square; energy(kx, kz): how much is in it; gauss(i, j): two numbers of chance for the wave that goes i times across and j times down
export function makeGrid({ n = N, period, from = 0, to, energy, gauss }) {
  const h = n / 2, list = [], dk = TAU / period; let lift2 = 0, lean2 = 0, pinch = 0;
  const amp = (i, j) => { const q = Math.hypot(i, j); if (!q || q < from || q >= to || i <= -h || j <= -h || i >= h || j >= h) return null; const a = Math.sqrt(energy(i * dk, j * dk)) / period, g = gauss(i, j); return [a * g[0], a * g[1]]; };
  for (let j = 0; j < h; j++) for (let i = -h + 1; i < h; i++) { if (j === 0 && i <= 0) continue; const a = amp(i, j), b = amp(-i, -j); if (!a && !b) continue; const k = Math.hypot(i, j) * dk, w = Math.sqrt(k * G + k * k * k * TENSION), e = 2 * ((a ? a[0] ** 2 + a[1] ** 2 : 0) + (b ? b[0] ** 2 + b[1] ** 2 : 0)); if (e < 1e-14) continue; lift2 += e; lean2 += e * k * k; pinch += e * k; list.push(i, j, w, a ? a[0] : 0, a ? a[1] : 0, b ? b[0] : 0, b ? b[1] : 0, i / Math.hypot(i, j), j / Math.hypot(i, j)); }
  return { n, period, waves: Float64Array.from(list), count: list.length / 9, lift2, lean2, pinch, short: period / to, long: from ? period / from : period };
}
// Two fields of numbers go through one transform, one as its real half and one as its imaginary half; each square has three (carried along x, up, along z). pull: how far crests are drawn together
export function createTransform(n = N) {
  const bits = Math.log2(n), rev = new Uint16Array(n), co = new Float64Array(n / 2), si = new Float64Array(n / 2), re = new Float64Array(n * n), im = new Float64Array(n * n); for (let i = 0; i < n; i++) { let r = 0; for (let b = 0; b < bits; b++) r |= ((i >> b) & 1) << (bits - 1 - b); rev[i] = r; } for (let i = 0; i < n / 2; i++) { co[i] = Math.cos(TAU * i / n); si[i] = Math.sin(TAU * i / n); }
  const used = new Uint8Array(n), cols = new Uint16Array(n);
  // the sum of waves at time t, for one field of a grid, added to what is to be transformed. field: 0 along x, 1 up, 2 along z; half: 0 the real half, 1 the imaginary one
  const pour = (g, field, half, t, pull) => {
    const W = g.waves, m = n - 1, many = W.length / 9, H = g.now ||= new Float64Array(many * 2); if (g.at !== t) { g.at = t; for (let q = 0, h = 0; q < W.length; q += 9, h += 2) { let p = W[q + 2] * t; p -= Math.floor(p / TAU) * TAU; const c = Math.cos(p), s = Math.sin(p), a = W[q + 3], b = W[q + 4], d = W[q + 5], e = W[q + 6]; H[h] = (a + d) * c + (b + e) * s; H[h + 1] = (b - e) * c + (d - a) * s; } }      // (each wave at that moment: one that goes with the wind, and its like that goes against it; the three fields are made from the same)
    for (let q = 0, h = 0; q < W.length; q += 9, h += 2) {
      const i = W[q], j = W[q + 1]; let x = H[h], y = H[h + 1];
      if (field !== 1) { const k = (field ? W[q + 8] : W[q + 7]) * pull, was = x; x = -y * k; y = was * k; }
      const u = rev[i & m], v = rev[j & m] * n, u2 = rev[-i & m], v2 = rev[-j & m] * n; used[u] = used[u2] = 1;
      if (half) { re[v + u] -= y; im[v + u] += x; re[v2 + u2] += y; im[v2 + u2] += x; } else { re[v + u] += x; im[v + u] += y; re[v2 + u2] += x; im[v2 + u2] -= y; }
    }
  };
  const run = () => {
    let c = 0; for (let i = 0; i < n; i++) if (used[i]) cols[c++] = i;      // (most columns are empty: waves that would go in too often are not there)
    for (let half = 1, step = n / 2; half < n; half <<= 1, step >>= 1) for (let s = 0; s < n; s += half * 2) for (let j = 0; j < half; j++) { const wr = co[j * step], wi = si[j * step], A = (s + j) * n, B = A + half * n; for (let q = 0; q < c; q++) { const a = A + cols[q], b = B + cols[q], x = re[b], y = im[b], tr = wr * x - wi * y, ti = wr * y + wi * x; re[b] = re[a] - tr; im[b] = im[a] - ti; re[a] += tr; im[a] += ti; } }
    for (let row = 0, end = n * n; row < end; row += n) {
      for (let a = row; a < row + n; a += 4) {      // (the first two rounds at once: nothing in them has to be multiplied)
        const r0 = re[a] + re[a + 1], r1 = re[a] - re[a + 1], r2 = re[a + 2] + re[a + 3], r3 = re[a + 2] - re[a + 3], i0 = im[a] + im[a + 1], i1 = im[a] - im[a + 1], i2 = im[a + 2] + im[a + 3], i3 = im[a + 2] - im[a + 3];
        re[a] = r0 + r2; im[a] = i0 + i2; re[a + 2] = r0 - r2; im[a + 2] = i0 - i2; re[a + 1] = r1 - i3; im[a + 1] = i1 + r3; re[a + 3] = r1 + i3; im[a + 3] = i1 - r3; }
      for (let half = 4, step = n / 8; half < n; half <<= 1, step >>= 1) for (let s = row; s < row + n; s += half * 2) for (let j = 0, w = 0; j < half; j++, w += step) { const wr = co[w], wi = si[w], a = s + j, b = a + half, x = re[b], y = im[b], tr = wr * x - wi * y, ti = wr * y + wi * x; re[b] = re[a] - tr; im[b] = im[a] - ti; re[a] += tr; im[a] += ti; }
    }
  };
  // (turn: what stands in the order waves come in is put in the order the transform wants it, so that what one transform gave can go through another)
  const turn = () => { for (let j = 0; j < n; j++) { const v = rev[j]; for (let i = 0; i < n; i++) { const a = j * n + i, b = v * n + rev[i]; if (a < b) { let t = re[a]; re[a] = re[b]; re[b] = t; t = im[a]; im[a] = im[b]; im[b] = t; } } } };
  return { n, re, im, rev, pour, run, turn, all: () => used.fill(1), clear: () => { re.fill(0); im.fill(0); used.fill(0); } };
}

// ---- the sea
let shared = null;      // (one transform's working room for every sea there is)
const SEAS_KEPT = new Map(), kept = (key, make) => { let v = SEAS_KEPT.get(key); if (!v) { v = make(); SEAS_KEPT.set(key, v); if (SEAS_KEPT.size > 6) SEAS_KEPT.delete(SEAS_KEPT.keys().next().value); } return v; };      // (the waves of a sea one metre high, each as high as it is against the others: a storm that comes up has them only made higher)
export function createOcean(w = {}, o = {}) {
  const T = shared ||= createTransform(N), len = clamp(w.length ?? 20, 0.5, 400), Hs = clamp(w.height ?? 0, 0, len / 7), chop = clamp(w.chop ?? 0.5, 0, 1), dir = (w.direction ?? 57) * RAD, ways = 1 - clamp(w.spread ?? 0.1, 0, 1), seed = w.seed | 0;
  const Hl = Math.max(0, w.swell ?? 0), Ll = clamp(w.swellLength ?? 90, 10, 400), far = Hl > 0, dirL = (w.swellDirection ?? 20) * RAD, reach = 8 * Math.max(len, far ? Ll : 0);
  // (direction is where the waves go, from north by east as everywhere here: along x its sine, along z its cosine. The spectrum counts from x.)
  const turned = (d) => Math.PI / 2 - d, near = { peak: Math.sqrt(G * TAU / (len * 1.08)), alpha: 1, gamma: 3.3, ways, dir: turned(dir), cut: 0 }, swell = { peak: Math.sqrt(G * TAU / Ll), alpha: 1, gamma: 7, ways: 1, dir: turned(dirL), cut: Ll * 0.45 };
  const PLAN = [[1, 0, 0, KEEP, 0.5], [0.79, 37, 0, KEEP * 0.79, 0.5], [1 / RATIO, -19, KEEP / RATIO, KEEP, 1], [1 / RATIO ** 2, 52, KEEP / RATIO, FINE, 1]];      // for each square: how wide, turned how far, which waves, and how much of them
  const both = [[near, Hs], [swell, Hl]].map(([s, H], which) => {      // each sea by itself first, so that each can be made as high as it was asked to be
    const grids = which && !far ? [] : kept(JSON.stringify([which, seed, reach, s]), () => PLAN.map(([size, turn, from, to, share], g) => { const roll = dice(seed * 97 + g * 1013 + which * 7919 + 1), a = turn * RAD, chance = new Map(), m = Math.ceil(to); for (let j = -m; j <= m; j++) for (let i = -m; i <= m; i++) chance.set(j * 256 + i, [roll(), roll()]); return makeGrid({ period: reach * size, from, to, energy: (x, z) => share * energyOf(s, Math.hypot(x, z), ((Math.atan2(z, x) + a + Math.PI * 3) % TAU) - Math.PI), gauss: (i, j) => chance.get(j * 256 + i) }); }));
    const all = grids.reduce((q, g) => q + g.lift2, 0), k = all > 0 ? H / 4 / Math.sqrt(all) : 0; return { grids, k }; });
  // the two put together: one list of waves a square
  const grids = PLAN.map(([, turn], g) => { const [A, B] = both.map((q) => q.grids[g]), put = (G0, k) => { const a = G0.waves.slice(); for (let q = 0; q < a.length; q += 9) for (let e = 3; e < 7; e++) a[q + e] *= k; return a; }, parts = [...(Hs > 0 ? [put(A, both[0].k)] : []), ...(far ? [put(B, both[1].k)] : [])], all = new Float64Array(parts.reduce((s, p) => s + p.length, 0)); let at = 0; for (const p of parts) { all.set(p, at); at += p.length; }
    const sum = (f) => A[f] * both[0].k ** 2 + (far ? B[f] * both[1].k ** 2 : 0); return { n: N, period: A.period, turn: [Math.cos(turn * RAD), Math.sin(turn * RAD)], waves: all, lift2: sum('lift2'), lean2: sum('lean2'), pinch: sum('pinch'), short: A.short, long: A.long }; });
  const lean = Math.sqrt(grids.reduce((s, g) => s + g.lean2, 0)), pull = lean > 0 ? chop * Math.min(2.2, 0.36 / lean) : 0;      // pull: at chop 1 about three crests in a thousand fold over
  const O = { grids, pull, lean, height: Math.hypot(Hs, Hl), raise: pull * grids.reduce((s, g) => s + g.pinch, 0), fold: pull * lean, wind: Hs > 0 ? windFor(Hs, len) : { wind: 0, fetch: 0 }, made: 0, still: !(Hs > 0 || far) };
  // (raise: crests are narrow and troughs broad, so that the whole lies lower than still water, by as much)

  // ---- the sheets at a moment. Six transforms make one; `ahead` does them two at a time, a step before they are wanted
  const SIZE = N * N, held = [], WORK = 6, NEED = 5;
  const fresh = (k) => { let K = held.length < 4 ? { data: new Float32Array(SIZE * 4 * grids.length) } : held.reduce((a, b) => (a.used < b.used ? a : b)); if (held.length < 4) held.push(K); K.k = k; K.done = 0; K.used = ++O.made; return K; };
  const work = (K) => { const s = K.done++, t = K.k * TICK; T.clear(); for (let half = 0; half < 2; half++) { const f = s * 2 + half; T.pour(grids[(f / 3) | 0], f % 3, half, t, pull); } T.run(); const D = K.data; for (let half = 0; half < 2; half++) { const f = s * 2 + half, from = half ? T.im : T.re, at = ((f / 3) | 0) * SIZE * 4 + f % 3; for (let q = 0; q < SIZE; q++) D[at + q * 4] = from[q]; } };
  O.knot = (k, much = WORK) => { let K = null; for (const h of held) if (h.k === k) { K = h; break; } if (!K) K = fresh(k); K.used = ++O.made; while (K.done < much) work(K); return K; };
  O.ahead = (t) => { if (O.still) return; const k = Math.floor(t / TICK + 1e-6) + 2; let K = null; for (const h of held) if (h.k === k) { K = h; break; } if (!K) { O.knot(k - 2); O.knot(k - 1); K = fresh(k); } for (let i = 0; i < 2 && K.done < WORK; i++) work(K); K.used = ++O.made; };
  // two sheets and how far it is from one to the other. (Whoever floats needs only the squares that carry: the last transform is left until a picture wants it)
  const held2 = { t: NaN, a: null, b: null, f: 0, ka: -1, kb: -1 }, moment = (t) => { const q = t / TICK, k = Math.floor(q + 1e-9); if (held2.t !== t || held2.ka.k !== k || held2.kb.k !== k + 1) { const a = O.knot(k, NEED), b = O.knot(k + 1, NEED); held2.t = t; held2.ka = a; held2.kb = b; held2.a = a.data; held2.b = b.data; held2.f = Math.max(0, q - k); } return held2; };

  // ---- a place on it. Between the points of a square a curve is laid through the four nearest each way (Catmull and Rom, 1974): the graphics card does the same (swell.js)
  const wx = new Float64Array(4), wz = new Float64Array(4), vx = new Float64Array(4), vz = new Float64Array(4);
  const weigh = (f, w) => { const f2 = f * f, f3 = f2 * f; w[0] = -0.5 * f3 + f2 - 0.5 * f; w[1] = 1.5 * f3 - 2.5 * f2 + 1; w[2] = -1.5 * f3 + 2 * f2 + 0.5 * f; w[3] = 0.5 * f3 - 0.5 * f2; }, slope = (f, w) => { const f2 = f * f; w[0] = -1.5 * f2 + 2 * f - 0.5; w[1] = 4.5 * f2 - 5 * f; w[2] = -4.5 * f2 + 4 * f + 0.5; w[3] = 1.5 * f2 - f; };
  O.moved = (x, z, t, to = [0, 0, 0]) => {
    let dx = 0, y = 0, dz = 0; if (!O.still) { const M = moment(t), A = M.a, B = M.b, F = M.f; for (let g = 0; g < CARRY; g++) {
      const G0 = grids[g], s = N / G0.period, c = G0.turn[0], q = G0.turn[1], U = (x * c + z * q) * s, V = (z * c - x * q) * s, i0 = Math.floor(U), j0 = Math.floor(V), m = N - 1, at = g * SIZE; weigh(U - i0, wx); weigh(V - j0, wz); let px = 0, pz = 0;
      for (let j = 0; j < 4; j++) { const r = at + ((j0 + j - 1) & m) * N, kz = wz[j]; let a0 = 0, a1 = 0, a2 = 0; for (let i = 0; i < 4; i++) { const p = (r + ((i0 + i - 1) & m)) * 4, k = wx[i], A0 = A[p], A1 = A[p + 1], A2 = A[p + 2]; a0 += (A0 + (B[p] - A0) * F) * k; a1 += (A1 + (B[p + 1] - A1) * F) * k; a2 += (A2 + (B[p + 2] - A2) * F) * k; } px += a0 * kz; y += a1 * kz; pz += a2 * kz; }
      dx += px * c - pz * q; dz += pz * c + px * q; } }
    to[0] = dx; to[1] = y; to[2] = dz; return to;
  };
  // (xx, zz, xz: how much the surface is drawn together, by way; yx, yz: how it rises. In the square's own frame first, then turned. One walk over the sixteen points for all of it: this is asked for every block of everything that floats)
  O.at = (x, z, t, out = {}) => {
    let dx = 0, y = 0, dz = 0, xx = 0, zz = 0, xz = 0, yx = 0, yz = 0, mx = 0, my = 0, mz = 0; if (!O.still) { const M = moment(t), A = M.a, B = M.b, F = M.f;
      for (let g = 0; g < CARRY; g++) {
        const G0 = grids[g], s = N / G0.period, c = G0.turn[0], q = G0.turn[1], U = (x * c + z * q) * s, V = (z * c - x * q) * s, i0 = Math.floor(U), j0 = Math.floor(V), fu = U - i0, fv = V - j0, m = N - 1, at = g * SIZE; weigh(fu, wx); weigh(fv, wz); slope(fu, vx); slope(fv, vz);
        let px = 0, py = 0, pz = 0, qx = 0, qy = 0, qz = 0, uu = 0, vv = 0, uv = 0, yu = 0, yv = 0;
        for (let j = 0; j < 4; j++) { const r = at + ((j0 + j - 1) & m) * N, kz = wz[j], lz = vz[j]; let a0 = 0, a1 = 0, a2 = 0, b0 = 0, b1 = 0, b2 = 0, e0 = 0, e1 = 0, e2 = 0;
          for (let i = 0; i < 4; i++) { const p = (r + ((i0 + i - 1) & m)) * 4, k = wx[i], l = vx[i], A0 = A[p], A1 = A[p + 1], A2 = A[p + 2], D0 = B[p] - A0, D1 = B[p + 1] - A1, D2 = B[p + 2] - A2, v0 = A0 + D0 * F, v1 = A1 + D1 * F, v2 = A2 + D2 * F; a0 += v0 * k; a1 += v1 * k; a2 += v2 * k; b0 += v0 * l; b1 += v1 * l; b2 += v2 * l; e0 += D0 * k; e1 += D1 * k; e2 += D2 * k; }
          px += a0 * kz; py += a1 * kz; pz += a2 * kz; qx += e0 * kz; qy += e1 * kz; qz += e2 * kz; uu -= b0 * kz; yu += b1 * kz; uv -= b2 * kz + a0 * lz; yv += a1 * lz; vv -= a2 * lz; }
        uu *= s; vv *= s; uv *= s * 0.5; yu *= s; yv *= s; dx += px * c - pz * q; y += py; dz += pz * c + px * q; mx += qx * c - qz * q; my += qy; mz += qz * c + qx * q;
        yx += yu * c - yv * q; yz += yv * c + yu * q; xx += uu * c * c - 2 * uv * c * q + vv * q * q; zz += uu * q * q + 2 * uv * c * q + vv * c * c; xz += (uu - vv) * c * q + uv * (c * c - q * q);
      } }
    out.dx = dx; out.y = y; out.dz = dz; out.xx = xx; out.zz = zz; out.xz = xz; out.yx = yx; out.yz = yz; out.vx = mx / TICK; out.vy = my / TICK; out.vz = mz / TICK; return out;
  };
  return O;
}

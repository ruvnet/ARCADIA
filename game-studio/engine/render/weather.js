// Where the clouds are and what they are made of, as numbers. Nothing here draws: the same map, the same formulas and the same
// noise are used by the shader that shows the clouds (render/clouds.js), by the shade they throw on the land, and by whoever asks
// in plain JavaScript how much of the sun is covered at a place (cloudAt). One seed gives one sky, on every machine.
//
//   KINDS[kind]                what a kind of cloud is like, in numbers
//   weatherMap(kind, seed)     a generator: the map of a stretch of sky MAP metres across that repeats without a seam. It works a few rows
//                              at a time (each `yield` is a place to stop), so that a page can make it between two pictures.
//   lumps(n, seed), wisps(n, seed)    generators of the two blocks of noise a cloud is cut from, n cells a side, repeating
//   amount(field, cover)       how much cloud stands over a point of the map, 0 (clear) to 1 (the middle of a cloud)
//   createWeather()            the map as somebody on the ground meets it: .set({ kind, seed }), .at(x, z, C), .cover(x, z, C)
//
// The block a cloud is cut from mixes Perlin's smooth noise with Worley's cells, which is what gives the cauliflower; cutting clouds
// out of a small tiling block by a map of where they stand is Andrew Schneider's way ("The Real-Time Volumetric Cloudscapes of
// Horizon Zero Dawn", 2015). Written here from the idea.
export const MAP = 26000, MAP_N = 256;                    // metres the map covers before it repeats, and how many points a side
export const LUMP = 2600, WISP = 420, HIGH = 34000;      // metres the block of lumps, the block of wisps and the high sheet cover before they repeat
export const MARGIN = 0.45;                               // how far past full the cover is pushed at the end, so that no gap is left

// cell: how far apart the clouds stand (m); round: how much the map is separate heaps (1) or a broad sheet (0); streets: how far
// heaps gather in some places and leave others bare; dome: how quickly a cloud rises from its edge (a half: like a ball); low: the
// least of its height a small cloud reaches; edge: how far in from its edge a cloud is eaten into lumps; thick: what a metre of it
// takes from the light; ragged: how unevenly its underside hangs (0: flat, as a heap's is; 1: a storm's)
export const KINDS = {
  fair: { label: 'Fair', about: 'Heaps with flat undersides and room between them.', cell: 1500, round: 1, streets: 0.5, dome: 0.62, low: 0.35, edge: 1.5, thick: 0.045, ragged: 0 },
  deck: { label: 'Deck', about: 'A low sheet of rolls and lumps, cracked where the light comes through.', cell: 1900, round: 0.45, streets: 0.25, dome: 0.28, low: 0.6, edge: 1.15, thick: 0.046, ragged: 0.3 },
  towering: { label: 'Towering', about: 'Tall heaps growing on a warm afternoon.', cell: 3600, round: 1, streets: 0.6, dome: 0.8, low: 0.2, edge: 1.7, thick: 0.051, ragged: 0 },
  storm: { label: 'Storm', about: 'Dark, tall and spread out at the top.', cell: 6500, round: 0.7, streets: 0.35, dome: 0.5, low: 0.35, edge: 1.5, thick: 0.063, ragged: 1 },
};
export const CLOUD_KINDS = Object.keys(KINDS);

// How a cloud is cut out of the noise, the same for every kind. It is taken for solid, full in the middle (1) and running out at its
// skin (0); then the lumps bite into it by as much as `bite`, and the wisps by `wisp` more; what is left counts as whole cloud from
// `soft` on. `foot`: how many metres its underside takes to thicken, flat and ragged;
// `hang`: how unevenly the underside of a ragged one hangs (m), and `broad`: how much of that is in slow rolls (the map's third number) and not in lumps; `finer`: how much smaller the first block's second number is drawn where it stands in for the wisps; `head`: how blunt its top is; `closed`: how much of the bite
// is left when the sky is wholly covered (a closed sky has no holes); `turn`: the lumps lie at an angle to the map, so that the two repeat out of step
export const SHAPE = { bite: 0.95, wisp: 0.5, soft: 0.14, foot: [70, 220], hang: 420, broad: 0.8, finer: 2.7, head: 2.2, closed: 0.3, turn: [0.81, 0.59], rise: 0.0004, stir: 0.004 };
// How far towards the sun the light on a point of cloud is looked for: n distances in metres, the first about as far as light gets into
// this kind of cloud, the last through the whole layer, each the same number of times further than the one before
export const sunward = (thick, deep, n) => { const a = Math.max(10, Math.min(40, 0.9 / Math.max(1e-4, thick))), b = Math.max(300, Math.min(1500, deep * 1.1)); return Array.from({ length: n }, (_, i) => a * (b / a) ** (i / (n - 1))); };

const { floor, sqrt, min, max, abs, exp, sin, cos, PI } = Math, clamp = (v, a, b) => (v < a ? a : v > b ? b : v), smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }, lerp = (a, b, t) => a + (b - a) * t;
// a number from 0 to 1 for a cell, the same everywhere: whole-number arithmetic only
const hash = (x, y, z, s) => { let h = Math.imul(x | 0, 0x27d4eb2d) ^ Math.imul(y | 0, 0x165667b1) ^ Math.imul(z | 0, 0x9e3779b1) ^ Math.imul(s | 0, 0x85ebca6b); h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d); h = Math.imul(h ^ (h >>> 12), 0x297a2d39); return ((h ^ (h >>> 15)) >>> 0) / 4294967296; };

// ---- the two noises, both repeating after f cells ----
const fade = (t) => t * t * t * (t * (t * 6 - 15) + 10);
const grad = (h, x, y, z) => { const k = (h * 16) | 0, u = k < 8 ? x : y, v = k < 4 ? y : k === 12 || k === 14 ? x : z; return ((k & 1) ? -u : u) + ((k & 2) ? -v : v); };
export function perlin(x, y, z, f, s) {      // about -1 to 1
  const i = floor(x), j = floor(y), k = floor(z), a = x - i, b = y - j, c = z - k, u = fade(a), v = fade(b), w = fade(c), m = (q) => ((q % f) + f) % f, i0 = m(i), i1 = m(i + 1), j0 = m(j), j1 = m(j + 1), k0 = m(k), k1 = m(k + 1);
  return lerp(lerp(lerp(grad(hash(i0, j0, k0, s), a, b, c), grad(hash(i1, j0, k0, s), a - 1, b, c), u), lerp(grad(hash(i0, j1, k0, s), a, b - 1, c), grad(hash(i1, j1, k0, s), a - 1, b - 1, c), u), v),
    lerp(lerp(grad(hash(i0, j0, k1, s), a, b, c - 1), grad(hash(i1, j0, k1, s), a - 1, b, c - 1), u), lerp(grad(hash(i0, j1, k1, s), a, b - 1, c - 1), grad(hash(i1, j1, k1, s), a - 1, b - 1, c - 1), u), v), w);
}
// the points one to a cell that the cells grow round, worked out once for a given f
const seeds = (f, s) => { const p = new Float32Array(f * f * f * 3); for (let k = 0, q = 0; k < f; k++) for (let j = 0; j < f; j++) for (let i = 0; i < f; i++) { p[q++] = hash(i, j, k, s); p[q++] = hash(i, j, k, s + 101); p[q++] = hash(i, j, k, s + 202); } return p; };
const cells = (p, f, x, y, z) => {      // one less the distance to the nearest point: round lumps, 1 at their middles
  const i = floor(x), j = floor(y), k = floor(z); let best = 9;
  for (let c = -1; c <= 1; c++) for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const q = ((((k + c + f) % f) * f + ((j + b + f) % f)) * f + ((i + a + f) % f)) * 3, dx = i + a + p[q] - x, dy = j + b + p[q + 1] - y, dz = k + c + p[q + 2] - z, d = dx * dx + dy * dy + dz * dz; if (d < best) best = d; }
  return 1 - min(1, sqrt(best));
};

// The block of lumps: n cells a side, two bytes a cell. First: the lumps themselves, smooth swells with cells upon them, as heaps are;
// second: finer cells alone, for eating into the edge where there is no second block to do it with.
export function* lumps(n = 64, seed = 1) {
  const out = new Uint8Array(n * n * n * 2), A = [4, 8, 16].map((f, i) => [f, seeds(f, seed + i * 7)]), B = [8, 16].map((f, i) => [f, seeds(f, seed + 50 + i * 7)]);
  for (let k = 0; k < n; k++) {
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const x = i / n, y = j / n, z = k / n, sm = perlin(x * 4, y * 4, z * 4, 4, seed) * 0.62 + perlin(x * 8, y * 8, z * 8, 8, seed + 1) * 0.30 + perlin(x * 16, y * 16, z * 16, 16, seed + 2) * 0.14;
      const w = cells(A[0][1], 4, x * 4, y * 4, z * 4) * 0.40 + cells(A[1][1], 8, x * 8, y * 8, z * 8) * 0.34 + cells(A[2][1], 16, x * 16, y * 16, z * 16) * 0.26, p = clamp(sm * 0.75 + 0.5, 0, 1);
      const fine = cells(B[0][1], 8, x * 8, y * 8, z * 8) * 0.62 + cells(B[1][1], 16, x * 16, y * 16, z * 16) * 0.38, q = (k * n * n + j * n + i) * 2;
      out[q] = clamp((w * 0.72 + p * 0.42 - 0.358) * 2.55, 0, 1) * 255; out[q + 1] = clamp((fine - 0.25) * 2.17, 0, 1) * 255;      // (stretched, so that nearly every value from 0 to 1 is used)
      if (i === n - 1 && j % 4 === 3) yield k / n;      // (in small pieces: some of it is made while a game goes on)
    }
  }
  return out;
}
// The block of wisps: small cells upon cells, one byte each
export function* wisps(n = 32, seed = 9) {
  const out = new Uint8Array(n * n * n), A = [4, 8, 16].map((f, i) => [f, seeds(f, seed + i * 7)]);
  for (let k = 0; k < n; k++) {
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const x = i / n, y = j / n, z = k / n, w = cells(A[0][1], 4, x * 4, y * 4, z * 4) * 0.55 + cells(A[1][1], 8, x * 8, y * 8, z * 8) * 0.30 + cells(A[2][1], 16, x * 16, y * 16, z * 16) * 0.15; out[(k * n + j) * n + i] = clamp((w - 0.276) * 2.33, 0, 1) * 255; if (i === n - 1 && j % 16 === 15) yield k / n; }
  }
  return out;
}

// The points in the order of what they hold, the least first: in pieces that are then put together two by two, so that nothing has to wait for all of it
function* ranked(field) {
  const n = field.length, P = 2048; let a = new Uint32Array(n), b = new Uint32Array(n); for (let i = 0; i < n; i++) a[i] = i;
  for (let s = 0; s < n; s += P) { a.subarray(s, s + P).sort((p, q) => field[p] - field[q]); yield 0.92; }
  for (let w = P; w < n; w *= 2) { for (let s = 0; s < n; s += 2 * w) { const m = Math.min(n, s + w), e = Math.min(n, s + 2 * w); let i = s, j = m; for (let k = s; k < e; k++) b[k] = i < m && (j >= e || field[a[i]] <= field[a[j]]) ? a[i++] : a[j++]; } [a, b] = [b, a]; yield 0.94; }
  return a;
}

// ---- the map ----
// Four bytes a point: where cloud is likeliest (every value taken by as many points as any other, so that a cover of 0.4 covers 0.4
// of the sky), how tall it grows there, how thick it is, and the high sheet's streaks.
export function* weatherMap(kind = 'fair', seed = 1) {
  const K = KINDS[kind] || KINDS.fair, n = MAP_N, field = new Float32Array(n * n), tall = new Float32Array(n * n), out = new Uint8Array(n * n * 4), s = (seed | 0) * 31 + 7, c = max(3, Math.round(MAP / K.cell));
  const fbm = (x, y, f, z) => perlin(x * f, y * f, z, f, s) * 0.55 + perlin(x * f * 2, y * f * 2, z, f * 2, s + 1) * 0.28 + perlin(x * f * 4, y * f * 4, z, f * 4, s + 2) * 0.17;
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const u = i / n, v = j / n, wx = fbm(u, v, 9, 0.3) * 0.045, wy = fbm(u, v, 9, 0.7) * 0.045, x = (u + wx) * c, y = (v + wy) * c, a = floor(x), b = floor(y);      // (the cells are bent a little, so that no cloud is a circle)
      let best = -9, h = 0, sum = 0;
      for (let q = -2; q <= 2; q++) for (let p = -2; p <= 2; p++) { const ci = (a + p + c * 4) % c, cj = (b + q + c * 4) % c, r = 0.55 + 0.75 * hash(ci, cj, 1, s), dx = a + p + 0.15 + 0.7 * hash(ci, cj, 2, s) - x, dy = b + q + 0.15 + 0.7 * hash(ci, cj, 3, s) - y, d = 1 - sqrt(dx * dx + dy * dy) / r, w = exp(d * 7); if (d > best) best = d; h += w * hash(ci, cj, 4, s); sum += w; }
      const broad = fbm(u, v, 5, 1.3), roll = fbm(u, v, max(4, Math.round(c * 0.7)), 2.1);
      field[j * n + i] = lerp(roll * 1.3 + 0.2 * best, best, K.round) + broad * K.streets * 1.6; tall[j * n + i] = h / sum;
    }
    yield (j / n) * 0.9;
  }
  const order = yield* ranked(field);
  for (let r = 0; r < order.length; r++) out[order[r] * 4] = Math.round((r + 0.5) / order.length * 255);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    if (i === 0 && j % 2 === 0) yield 0.95;
    const u = i / n, v = j / n, q = (j * n + i) * 4; out[q + 1] = clamp(tall[j * n + i], 0, 1) * 255; out[q + 2] = clamp(fbm(u, v, 13, 3.7) * 1.1 + 0.5, 0, 1) * 255;
    // the high sheet: streaks drawn out along one way, gathered in places, torn across
    const bend = perlin(u * 3, v * 3, 5.2, 3, s) * 0.10, a = perlin(u * 4, (v + bend) * 22, 6.1, 44, s + 5) * 0.5 + perlin(u * 9, (v + bend) * 44, 7.3, 88, s + 6) * 0.32 + perlin(u * 24, (v + bend) * 88, 8.3, 176, s + 7) * 0.18, where = perlin(u * 3, v * 3, 9.4, 3, s + 8);
    out[q + 3] = clamp(a * 0.9 + where * 0.75 + 0.42, 0, 1) * 255;
  }
  return out;
}
export const bite = (cover) => SHAPE.bite * lerp(1, SHAPE.closed, smooth(0.7, 1, cover));
export const run = (gen) => { let r = gen.next(); while (!r.done) r = gen.next(); return r.value; };      // all of it at once (tests, tools)

// ---- how much cloud ----
// field: the map's first number, 0..1. None at a cover of 0; a share of the sky equal to the cover; nothing left open at 1.
export const amount = (field, cover) => { const c = clamp(cover, 0, 1); return clamp((field - 1 + c + MARGIN * smooth(0.7, 1, c)) / max(0.25, c), 0, 1); };
// how high it reaches there, as a share of the layer (tall: the map's second number)
export const reach = (K, k, tall) => lerp(K.low, 1, tall) * k ** K.dome;
// how much light a column of it lets through, straight down, for the shade on the land and for whoever asks: thick: metres of layer
export const passing = (K, k, tall, thickness, density) => (k <= 0 ? 1 : exp(-min(1, k * K.edge) * reach(K, k, tall) * thickness * K.thick * density * 0.147));

// how much of the light on top of a cloud has seeped down to a point that so much of it stands over (0 at the very top, where nothing has been thrown about yet)
export const seeping = (over) => 0.9 * (exp(-0.3 * over) - exp(-over)) + 0.35 / (1 + 0.5 * over) * (1 - exp(-over));

// The map as it lies over the land now. C: the world's settings (cloud.*), sun: which way the light comes from, time in seconds
export function createWeather() {
  const W = { map: null, kind: '', seed: null };
  const read = (x, z, c) => { const n = MAP_N, m = W.map, a = ((x / MAP) % 1 + 1) % 1 * n - 0.5, b = ((z / MAP) % 1 + 1) % 1 * n - 0.5, i = floor(a), j = floor(b), u = a - i, v = b - j, at = (p, q) => m[(((q + n) % n) * n + ((p + n) % n)) * 4 + c] / 255; return lerp(lerp(at(i, j), at(i + 1, j), u), lerp(at(i, j + 1), at(i + 1, j + 1), u), v); };
  W.read = read;
  // how far the clouds have drifted (metres), t seconds into the world
  W.drift = (C, t) => { const a = (C.direction || 0) * PI / 180, d = (C.speed || 0) * t; return [sin(a) * d, cos(a) * d]; };
  // how much of the sun is covered at a point of the world, 0 to 1: up along the light to the middle of the layer, and what is there
  W.cover = (x, z, C, sun, t, y = 0) => {
    if (!W.map || !C) return 0; const K = KINDS[C.kind] || KINDS.fair, up = max(0.12, sun[1]), d = (C.base + C.thickness * 0.35 - y) / up, o = W.drift(C, t), px = x + sun[0] * d - o[0], pz = z + sun[2] * d - o[1];
    const k = amount(read(px, pz, 0), C.cover); return 1 - passing(K, k, read(px, pz, 1), C.thickness, C.density);
  };
  // how much of the sky is shut off altogether, taken over the whole map: 0 none, 1 all of it
  W.shut = (C) => { if (!W.map || !C) return 0; const K = KINDS[C.kind] || KINDS.fair; let s = 0, c = 0; for (let i = 0; i < W.map.length; i += 4 * 61) { s += 1 - passing(K, amount(W.map[i] / 255, C.cover), W.map[i + 1] / 255, C.thickness, C.density); c++; } return s / c; };
  return W;
}

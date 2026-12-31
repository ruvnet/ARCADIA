// The coats of koi, painted by rule: no two alike, and each of a kind that breeders know by name. A coat is a small picture laid round
// the fish: along it from the lips to the root of the tail, and round it from the belly up one side, over the back and down the other.
//
//   const px = paintKoi('kohaku', seed, { w: 256, h: 128 });      // RGBA bytes: colour as a screen has it; the last is relief on the body, cover on the fins
//   CELL            where in the picture the body lies, and the fins, the eye and the lips (shares of a cell, u0 v0 u1 v1)
//   KOI             the kinds: { label, metal, rough, share }       KOI_MIX   how often each turns up in a mixed pond
//   coatOf(seed)    which kind a fish of a mixed pond is
//
// Marks on the body are worked out scale by scale, not point by point: the red of a koi ends along the edges of its scales, which is
// what gives a mark its clean, notched border. Red is soft along its front edge, where the white scales lie over it, and sharp behind.
import { rng } from '../math.js';
import { koiGirth } from './koi-shape.js';

export const CELL = { body: [0, 0, 1, 0.84], fin: [0.004, 0.865, 0.246, 0.995], tail: [0.254, 0.865, 0.496, 0.995], sail: [0.504, 0.865, 0.746, 0.995], eye: [0.754, 0.865, 0.86, 0.995], lips: [0.87, 0.865, 0.93, 0.995], whisker: [0.94, 0.865, 0.996, 0.995] };
// share: how many of a hundred in a mixed pond; metal: the skin shines like metal and not like wet lacquer
export const KOI = {
  kohaku: { label: 'White and red', share: 26 }, sanke: { label: 'White, red and small black', share: 17 }, showa: { label: 'Black, red and white', share: 15 }, tancho: { label: 'White with a red crown', share: 4 },
  shiro: { label: 'Black and white', share: 8 }, hi: { label: 'Black and orange', share: 4 }, bekko: { label: 'White with black spots', share: 3 }, asagi: { label: 'Blue net, red below', share: 6 },
  ogon: { label: 'Gold', share: 7, metal: 0.55 }, platinum: { label: 'White gold', share: 4, metal: 0.5 }, kujaku: { label: 'Net, orange and white gold', share: 3, metal: 0.4 }, chagoi: { label: 'Tea brown', share: 2 }, karasu: { label: 'Black', share: 1 },
};
export const KOI_KINDS = Object.keys(KOI);
export const coatOf = (seed) => { const R = rng(seed * 7919 + 17); R(); let v = R() * 100; for (const k of KOI_KINDS) if ((v -= KOI[k].share) < 0) return k; return 'kohaku'; };

// ---- noise: smooth, from whole numbers, the same on every machine
const h2 = (x, y, s) => { let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(s, 1442695041)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const noise = (x, y, s) => { const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v), p = h2(i, j, s), q = h2(i + 1, j, s), r = h2(i, j + 1, s), t = h2(i + 1, j + 1, s); return p + (q - p) * a + (r - p) * b + (p - q - r + t) * a * b; };
const two = (x, y, s) => noise(x, y, s) * 0.66 + noise(x * 2.3 + 7, y * 2.3 + 3, s + 1) * 0.34;
const sm = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const mix = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
const rgb = (h) => [(h >> 16) / 255, ((h >> 8) & 255) / 255, (h & 255) / 255];
const INK = { white: rgb(0xf5f0e4), blush: rgb(0xf3e3d6), red: rgb(0xd23a12), redDeep: rgb(0xa61d08), orange: rgb(0xe8701a), black: rgb(0x14151a), blackSoft: rgb(0x30323a), gold: rgb(0xe3ab35), goldPale: rgb(0xf6dc8e), platinum: rgb(0xe9e9e2), platinumDeep: rgb(0xb9bcbc), blue: rgb(0x55758f), navy: rgb(0x24405c), sky: rgb(0xb9cad3), tea: rgb(0x94683a), teaDeep: rgb(0x5f3f20), lip: rgb(0xe9c4b0) };

// Marks: soft-edged shapes along the back. at(s, t) is above 0 inside. t runs from -1 (belly) over 0 (the back) to 1 (belly).
const marks = (list, seed, rough = 0.42, fine = 9) => (s, t) => { let f = -9; for (const m of list) { const c = Math.cos(m.lean || 0), n = Math.sin(m.lean || 0), x = (s - m.s) / m.a, y = (t - m.t) / m.b, d = 1 - Math.hypot(x * c + y * n, y * c - x * n); f = Math.max(f, d); } return f + (two(s * fine + seed * 0.13, t * fine * 0.42, seed) - 0.5) * rough; };
// The red of a kohaku: a cap on the head, then steps down the back, leaning now to one side and now to the other, and white before the
// tail. On one fish in three the steps run together into a streak of lightning. The edges wander: the whole pattern is laid on cloth that is pulled about.
function steps(R, seed) {
  const n = 2 + Math.floor(R() * 2.99), list = [], cap = R() < 0.88, side = R() < 0.5 ? 1 : -1, bolt = R() < 0.34; if (cap) list.push({ s: 0.142 + R() * 0.022, t: (R() - 0.5) * 0.1, a: 0.08 + R() * 0.026, b: 0.42 + R() * 0.14 });
  const from = cap ? 0.265 + R() * 0.03 : 0.235, to = 0.86 + R() * 0.05, each = (to - from) / n; let g = side;
  for (let i = 0; i < n && !bolt; i++) { const len = each * (0.66 + R() * 0.3), at = from + each * (i + 0.5) + (R() - 0.5) * each * 0.16, wide = 0.36 + R() * 0.3; list.push({ s: at, t: g * (0.04 + R() * 0.2), a: len * 0.6, b: wide, lean: (R() - 0.5) * 0.9 }); for (let k = 0, m = 1 + Math.floor(R() * 2.4); k < m; k++) list.push({ s: at + (R() - 0.45) * len * 0.75, t: g * (R() - 0.62) * 0.72, a: len * (0.22 + R() * 0.2), b: 0.16 + R() * 0.2, lean: (R() - 0.5) * 1.4 }); g = -g; }
  const f = marks(list, seed, 0.46), amp = 0.16 + R() * 0.16, turns = 1.4 + R() * 1.3, off = R() * 6, cut = from + (to - from) * (0.35 + R() * 0.4), gap = R() < 0.6 ? 0.012 + R() * 0.02 : 0;
  return (s, t) => { const S = s + (two(s * 5 + 3, t * 2.2 + off, seed + 60) - 0.5) * 0.085, T = t + (two(s * 6 + off, t * 1.7 + 9, seed + 61) - 0.5) * 0.42; let v = f(S, T); if (bolt) { const mid = amp * Math.sin((S - from) * turns * 7 + off) * side, w = 0.3 + 0.2 * noise(S * 7, off, seed + 62), b = Math.min((S - from) / 0.05, (to - S) / 0.06, (w - Math.abs(T - mid)) / w * 1.2, gap ? (Math.abs(S + T * 0.05 - cut) - gap) / 0.05 : 9); v = Math.max(v, b + (two(s * 13, t * 5, seed + 63) - 0.5) * 0.25); } return v; };
}
const spots = (R, seed, n, from, to, big = 1) => { const list = []; for (let i = 0; i < n; i++) { const a = (0.018 + R() * R() * 0.05) * big; list.push({ s: from + (to - from) * ((i + R() * 0.9) / n), t: (R() - 0.5) * 0.7, a, b: a * (2.4 + R() * 2.4), lean: (R() - 0.5) * 1.2 }); } return marks(list, seed, 0.55, 16); };
// great black bands that go right round, thrown across the body at a slant
const bands = (R, seed, cover) => { const lean = (R() - 0.5) * 1.6, off = R() * 9; return (s, t) => { const w = two(s * 3.4 + off + t * lean * 0.5, t * 1.25 + seed * 0.31, seed) + 0.35 * (noise(s * 9 + 4, t * 3.4 + off, seed + 5) - 0.5); return (w - (1 - cover)) * 3.4; }; };

export function paintKoi(kind, seed = 1, o = {}) {
  const W = o.w || 256, H = o.h || 128, px = new Uint8Array(W * H * 4), R = rng((seed * 2654435761) >>> 0), K = KOI[kind] ? kind : 'kohaku', rows = Math.round(H * CELL.body[3]); for (let i = 0; i < 5; i++) R();
  const red = K === 'hi' ? null : steps(R, seed + 11), small = spots(R, seed + 23, 5 + Math.floor(R() * 6), 0.29, 0.93), wide = bands(R, seed + 31, K === 'showa' ? 0.42 + R() * 0.1 : 0.47 + R() * 0.1), face = R() * 6, hue = R(), crown = { s: 0.142 + R() * 0.008, t: (R() - 0.5) * 0.03, a: 0.05 + R() * 0.014 };
  const HI = mix(INK.red, INK.orange, hue * hue * 0.6), DEEP = mix(INK.redDeep, INK.red, hue * 0.4);
  // the colour of a point: s along, t round; c: how far from the middle of its scale (0) to its edge (1), or -1 where there are no scales; soft: how soft an edge may be
  const colour = (s, t, c, soft) => {
    const side = Math.abs(t), white = mix(INK.white, INK.blush, sm(0.24, 0.02, s) * 0.5 + (noise(s * 14, t * 6, seed) - 0.5) * 0.25), edge = (f, k = 1) => sm(-0.02 * k - soft, 0.02 * k + soft, f);
    const hi = (f) => { const k = edge(f, 1.2); return [k, mix(DEEP, HI, 0.45 + 0.55 * sm(0, 0.35, f) + (c >= 0 ? (0.5 - c) * 0.35 : 0))]; }, low = (f, a = 0.62, b = 0.8) => f - sm(a, b, side + (noise(s * 17, t * 5, seed + 3) - 0.5) * 0.12) * 1.5;      // (red stays above the lateral line, black may go round)
    const over = (base, [k, col]) => mix(base, col, k), black = (base, f) => mix(base, mix(INK.black, INK.blackSoft, 0.35 * noise(s * 30, t * 9, seed + 9)), edge(f, 0.8));
    switch (K) {
      case 'kohaku': return over(white, hi(low(red(s, t)) - sm(0.065, 0.03, s) * 2));
      case 'sanke': return black(over(white, hi(low(red(s, t)) - sm(0.065, 0.03, s) * 2)), low(small(s, t), 0.5, 0.66) - (s < 0.245 ? 2 : 0));
      case 'tancho': { const d = Math.hypot((s - crown.s) / crown.a, (t - crown.t) * koiGirth(s) / crown.a) + (noise(s * 60, t * 12, seed) - 0.5) * 0.12; return mix(white, HI, sm(1.04 + soft, 0.94 - soft, d)); }
      case 'bekko': return black(white, low(small(s, t), 0.5, 0.66) - (s < 0.245 ? 2 : 0));
      case 'showa': return black(over(white, hi(low(red(s, t), 0.72, 0.9))), wide(s, t) + (s < 0.22 ? (noise(s * 13 + face, t * 2.2 + face, seed + 2) - 0.42) * 0.9 : 0));
      case 'shiro': return black(white, wide(s, t));
      case 'hi': return black(mix(HI, INK.orange, 0.45), wide(s, t));
      case 'asagi': { const net = c < 0 ? 0 : 1 - sm(0.42, 0.86, c), back = c < 0 ? mix(INK.sky, INK.white, 0.45 + 0.3 * sm(0.3, 0.6, side)) : mix(INK.sky, mix(INK.blue, INK.navy, sm(0.4, 0.05, side)), 0.25 + 0.75 * net), belly = mix(INK.white, HI, sm(0.56, 0.66, side + (noise(s * 9, t * 4, seed) - 0.5) * 0.16) * (1 - sm(0.86, 0.97, side))); return mix(back, belly, sm(0.46, 0.6, side + (noise(s * 11, t * 5, seed + 1) - 0.5) * 0.1 + (s < 0.235 ? 0.02 : 0))); }
      case 'ogon': return mix(mix(INK.gold, INK.goldPale, 0.25 + 0.35 * sm(0.3, 0.9, side) + (s < 0.235 ? 0.3 : 0)), INK.goldPale, c < 0 ? 0 : 0.55 * sm(0.55, 0.95, c));
      case 'platinum': return mix(INK.platinum, INK.platinumDeep, c < 0 ? 0.05 : 0.45 * (1 - sm(0.2, 0.9, c)) * sm(0.9, 0.3, side));
      case 'kujaku': { const base = over(INK.platinum, hi(low(red(s, t), 0.6, 0.85) + 0.12)), net = c < 0 ? 0 : (1 - sm(0.3, 0.72, c)) * sm(0.62, 0.42, side); return mix(base, INK.black, net * 0.8); }
      case 'chagoi': return mix(mix(INK.tea, INK.goldPale, 0.3 * sm(0.4, 0.95, side)), INK.teaDeep, c < 0 ? 0.1 : 0.6 * sm(0.5, 0.95, c));
      default: return mix(INK.black, INK.blackSoft, 0.5 * (c < 0 ? 0.2 : sm(0.5, 1, c)) + 0.25 * sm(0.6, 1, side));
    }
  };
  const put = (i, j, c, a) => { const k = (j * W + i) * 4; for (let q = 0; q < 3; q++) px[k + q] = Math.max(0, Math.min(255, Math.round(c[q] * 255))); px[k + 3] = Math.max(0, Math.min(255, Math.round(a * 255))); };
  // ---- the body. Scales lie like tiles from the head back, each over the one behind it: a point belongs to the foremost scale that reaches it
  const ds = 0.0236, dq = 0.0142, r = ds * 0.83, dark = K === 'showa' || K === 'shiro' || K === 'hi' || K === 'karasu';
  for (let j = 0; j < rows; j++) for (let i = 0; i < W; i++) {
    const s = (i + 0.5) / W, t = (j + 0.5) / rows * 2 - 1, g = koiGirth(s), q = t * g; let c = -1, es = s, et = t, a = 0.62;
    const skin = sm(0.228, 0.25, s + 0.012 * Math.cos(t * 4));      // the head has skin, the body scales
    if (skin > 0.5) {
      const r0 = Math.round(q / dq); let best = 9, bd = 0, bq = 0;
      for (let k = r0 - 1; k <= r0 + 1; k++) { const dy = q - k * dq, reach = Math.sqrt(Math.max(0, r * r - dy * dy)), off = (k & 1) * 0.5, n = Math.ceil((s - reach) / ds - off), sc = (n + off) * ds, dx = s - sc; if (dx > reach) continue; if (sc < best) { best = sc; bd = Math.hypot(dx, dy) / r; bq = k * dq; } }
      if (best < 9) { c = bd; const m = 0.72; es = s + (best + r * 0.5 - s) * m; et = t + (bq / g - t) * m; a = 0.35 + 0.65 * (1 - bd ** 3) * (0.55 + 0.45 * sm(-r, r, s - best)); } else { c = 1; a = 0.3; }
    }
    const inside = c >= 0, front = 0.012; let col = colour(es, et, c, front);
    // a scale's rim is a hair darker, and light catches its middle; more on a dark or a metal fish, where the skin is all there is to see
    if (inside) { const k = K === 'asagi' || K === 'chagoi' || K === 'kujaku' ? 0 : KOI[K].metal ? 0.1 : dark ? 0.1 : 0.075; col = mix(col, [col[0] * 0.72, col[1] * 0.74, col[2] * 0.8], k * 2.4 * sm(0.72, 0.98, c)); col = mix(col, INK.white, k * 0.7 * (1 - sm(0.0, 0.6, c)) * (dark ? 0.7 : 1)); }
    const side = Math.abs(t), gill = Math.abs(s - (0.224 + 0.018 * Math.sin((side - 0.14) * 4.1))), line = (w, d) => 1 - sm(w * 0.4, w, d);
    let shade = 0.5 * line(0.007, gill) * sm(0.17, 0.27, side) * sm(0.98, 0.86, side);                        // the edge of the gill cover
    shade = Math.max(shade, 0.75 * line(0.0075, Math.hypot(s - 0.052, (side - 0.2) * g)), 0.2 * line(0.05, Math.hypot(s - 0.1, (side - 0.42) * g)));      // nostrils; a little shade round the eye
    if (s < 0.03) col = mix(col, dark ? INK.blackSoft : INK.lip, 0.5 * sm(0.03, 0.006, s));
    shade = Math.max(shade, 0.12 * sm(0.75, 1, side)); col = [col[0] * (1 - shade), col[1] * (1 - shade * 1.02), col[2] * (1 - shade * 0.98)]; put(i, j, col, a);
  }
  // ---- the fins: rays with skin between them, clearer towards the edge. u runs out along the rays, v across them
  const root = colour(0.3, 0.6, -1, 0.02), pale = K === 'ogon' ? INK.goldPale : K === 'chagoi' ? mix(INK.tea, INK.goldPale, 0.35) : K === 'karasu' ? INK.blackSoft : mix(INK.white, INK.sky, 0.12), moto = K === 'showa' || K === 'shiro' || K === 'hi', strip = K === 'sanke' || K === 'bekko';
  for (const [name, seedF, n] of [['fin', 41, 13], ['tail', 43, 19], ['sail', 47, 17]]) { const [u0, v0, u1, v1] = CELL[name], x0 = Math.round(u0 * W), x1 = Math.round(u1 * W), y0 = Math.round(v0 * H), y1 = Math.min(H, Math.round(v1 * H));
    for (let j = y0 - 1; j < y1 + 1; j++) for (let i = x0 - 1; i < x1 + 1; i++) { if (j < rows || j >= H || i < 0 || i >= W) continue; const u = Math.max(0, Math.min(1, (i + 0.5 - x0) / (x1 - x0))), v = Math.max(0, Math.min(1, (j + 0.5 - y0) / (y1 - y0))), ray = 0.5 + 0.5 * Math.cos(v * n * Math.PI * 2);
      let col = mix(pale, root, 0.25 * sm(0.4, 0, u)); if (K === 'asagi' && name === 'fin') col = mix(col, HI, sm(0.55, 0.05, u)); if (K === 'kohaku' && name === 'sail') col = mix(col, INK.white, 0.5);
      if (moto) col = mix(col, INK.black, name === 'fin' ? sm(0.62, 0.3, u + (noise(v * 6, u * 3, seed + seedF) - 0.5) * 0.3) : sm(0.5, 0.62, noise(u * 3.2, v * 4, seed + seedF))); if (strip) col = mix(col, INK.black, sm(0.62, 0.7, noise(v * 9, u * 1.2, seed + seedF)) * sm(1, 0.5, u) * 0.85); if (K === 'karasu') col = mix(INK.black, INK.blackSoft, u);
      col = mix(col, [col[0] * 0.82, col[1] * 0.82, col[2] * 0.86], ray * 0.3); put(i, j, col, (0.93 - 0.42 * sm(0.15, 1, u)) * (0.72 + 0.28 * ray) * (moto || K === 'karasu' ? 1 : 0.94)); } }
  // ---- the eye: a gold ring round a dark pupil, looking out; the lips; the whiskers
  { const [u0, v0, u1, v1] = CELL.eye, x0 = Math.round(u0 * W), x1 = Math.round(u1 * W), y0 = Math.round(v0 * H), y1 = Math.round(v1 * H); for (let j = y0 - 1; j < Math.min(H, y1 + 1); j++) for (let i = x0 - 1; i < Math.min(W, x1 + 1); i++) { if (j < rows) continue; const u = (i + 0.5 - x0) / (x1 - x0); put(i, j, u < 0.5 ? INK.black : u < 0.72 ? mix(INK.gold, INK.black, 0.25) : mix(INK.blackSoft, root, 0.45), 1); } }
  for (const [name, col] of [['lips', dark ? INK.blackSoft : rgb(0x5a2f28)], ['whisker', K === 'ogon' ? INK.gold : dark ? INK.blackSoft : mix(INK.lip, INK.white, 0.4)]]) { const [u0, , u1] = CELL[name]; for (let j = rows + 1; j < H; j++) for (let i = Math.round(u0 * W) - 1; i < Math.min(W, Math.round(u1 * W) + 2); i++) put(i, j, col, 1); }
  return px;
}

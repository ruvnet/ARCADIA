// What grows: the kinds of grass, the mixtures they are sown in, the flowers among them, and what the seasons and a dry summer do to all of it.
// All of it is numbers; nothing here draws. The shader reads them from one small table (tableOf), so a season costs no new shader.
//
//   KINDS[id]      one kind of grass: how long, how broad, how it stands, its colours
//   MIXTURES[id]   what is sown together, in what shares, how tall and how thick, and which flowers
//   tableOf({ season, drought, autumn }) -> { data (Float32Array, four numbers a cell, WIDE cells a row), rows, mean: { id: [r, g, b] }, tall: { id: m }, thick: { id: share }, flowers: { id: a square metre } }
//
// Lengths are in metres, angles in radians, colours as the eye sees them (they are turned into light once, here).
const lin = (c) => c.map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)), lerp = (a, b, t) => a + (b - a) * t, lerp3 = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)], clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// long: its length as a share of how tall the grass stands; vary: how far one blade differs from the next; wide: metres at its broadest; taper: 0 a strap .. 1 a needle
// lean: how far it leans at the root; curl: how far it bends over by the tip; stiff: how little the wind does; pull: how closely it keeps to its tussock
// root, tip: its colours; dry: the colour it dies to, and sere: how much of it has; gloss; through: how much light comes through it; bloom: a bluish bloom some of its tussocks have
// head: { share: how many blades bear one, from: where on the blade it begins, wide: metres, nod: how far it hangs over, color }
export const KINDS = {
  fescue:   { label: 'Fescue', long: 0.74, vary: 0.40, wide: 0.0036, taper: 0.8, lean: 0.42, curl: 0.95, stiff: 0.9, pull: 0.62, root: [0.22, 0.27, 0.14], tip: [0.52, 0.59, 0.34], dry: [0.74, 0.67, 0.45], sere: 0.20, gloss: 0.10, through: 0.8, bloom: 0.55, head: { share: 0.10, from: 0.82, wide: 0.0065, nod: 0.25, color: [0.72, 0.62, 0.47] } },
  meadow:   { label: 'Meadow grass', long: 0.86, vary: 0.45, wide: 0.0062, taper: 0.55, lean: 0.38, curl: 1.25, stiff: 0.7, pull: 0.35, root: [0.22, 0.30, 0.11], tip: [0.51, 0.62, 0.25], dry: [0.72, 0.66, 0.40], sere: 0.10, gloss: 0.16, through: 1.0, bloom: 0.1, head: { share: 0.05, from: 0.78, wide: 0.012, nod: 0.35, color: [0.68, 0.60, 0.46] } },
  cocksfoot:{ label: 'Cocksfoot', long: 0.95, vary: 0.38, wide: 0.0088, taper: 0.5, lean: 0.42, curl: 1.35, stiff: 0.75, pull: 0.72, root: [0.18, 0.26, 0.13], tip: [0.42, 0.56, 0.30], dry: [0.70, 0.62, 0.40], sere: 0.12, gloss: 0.20, through: 0.9, bloom: 0.45, head: { share: 0.05, from: 0.87, wide: 0.014, nod: 0.15, color: [0.60, 0.57, 0.44] } },
  oat:      { label: 'Oat-grass', long: 1.32, vary: 0.26, wide: 0.0034, taper: 0.35, lean: 0.13, curl: 0.32, stiff: 0.55, pull: 0.45, root: [0.27, 0.31, 0.15], tip: [0.66, 0.65, 0.41], dry: [0.80, 0.72, 0.50], sere: 0.32, gloss: 0.08, through: 0.8, bloom: 0, head: { share: 0.55, from: 0.78, wide: 0.0066, nod: 0.40, color: [0.80, 0.70, 0.52] } },
  rye:      { label: 'Rye-grass', long: 1.00, vary: 0.18, wide: 0.0046, taper: 0.6, lean: 0.20, curl: 0.55, stiff: 1.0, pull: 0.15, root: [0.20, 0.30, 0.11], tip: [0.40, 0.56, 0.21], dry: [0.70, 0.66, 0.40], sere: 0.05, gloss: 0.26, through: 0.9, bloom: 0, head: null },
  feather:  { label: 'Feather-grass', long: 1.15, vary: 0.25, wide: 0.0034, taper: 0.7, lean: 0.30, curl: 1.25, stiff: 0.45, pull: 0.78, root: [0.36, 0.35, 0.20], tip: [0.75, 0.70, 0.50], dry: [0.83, 0.77, 0.58], sere: 0.55, gloss: 0.12, through: 0.9, bloom: 0.1, head: { share: 0.50, from: 0.52, wide: 0.0080, nod: 0.9, color: [0.88, 0.84, 0.71] } },
  straw:    { label: 'Last year\u2019s straw', long: 0.75, vary: 0.45, wide: 0.0040, taper: 0.4, lean: 0.55, curl: 0.8, stiff: 0.8, pull: 0.40, root: [0.40, 0.35, 0.22], tip: [0.75, 0.68, 0.48], dry: [0.78, 0.71, 0.51], sere: 0.9, gloss: 0.06, through: 0.7, bloom: 0, head: null },
  marram:   { label: 'Marram', long: 1.00, vary: 0.30, wide: 0.0050, taper: 0.85, lean: 0.38, curl: 0.60, stiff: 1.1, pull: 0.80, root: [0.36, 0.37, 0.22], tip: [0.60, 0.65, 0.47], dry: [0.80, 0.73, 0.52], sere: 0.30, gloss: 0.14, through: 0.6, bloom: 0.5, head: { share: 0.03, from: 0.80, wide: 0.022, nod: 0.05, color: [0.80, 0.73, 0.52] } },
  sedge:    { label: 'Sedge', long: 0.85, vary: 0.25, wide: 0.0100, taper: 0.55, lean: 0.36, curl: 1.30, stiff: 0.9, pull: 0.80, root: [0.17, 0.23, 0.09], tip: [0.36, 0.48, 0.18], dry: [0.62, 0.52, 0.32], sere: 0.16, gloss: 0.30, through: 0.7, bloom: 0, head: { share: 0.05, from: 0.86, wide: 0.014, nod: 0.3, color: [0.30, 0.22, 0.14] } },
  reed:     { label: 'Reed', long: 1.00, vary: 0.24, wide: 0.0135, taper: 0.6, lean: 0.12, curl: 0.55, stiff: 0.8, pull: 0.25, root: [0.38, 0.40, 0.20], tip: [0.48, 0.58, 0.28], dry: [0.76, 0.68, 0.46], sere: 0.18, gloss: 0.16, through: 0.8, bloom: 0.3, head: { share: 0.30, from: 0.86, wide: 0.017, nod: 0.38, color: [0.60, 0.50, 0.40] } },
  rice:     { label: 'Rice', long: 1.00, vary: 0.14, wide: 0.0088, taper: 0.55, lean: 0.24, curl: 0.95, stiff: 0.75, pull: 0.86, root: [0.30, 0.41, 0.13], tip: [0.60, 0.70, 0.25], dry: [0.82, 0.71, 0.38], sere: 0.10, gloss: 0.18, through: 1.0, bloom: 0, head: { share: 0.38, from: 0.74, wide: 0.013, nod: 1.1, color: [0.84, 0.72, 0.36] } },
  wheat:    { label: 'Wheat', long: 1.00, vary: 0.10, wide: 0.0058, taper: 0.3, lean: 0.10, curl: 0.30, stiff: 0.6, pull: 0.55, root: [0.55, 0.46, 0.25], tip: [0.83, 0.70, 0.40], dry: [0.88, 0.75, 0.45], sere: 0.65, gloss: 0.12, through: 0.7, bloom: 0, head: { share: 0.66, from: 0.88, wide: 0.0155, nod: 0.5, color: [0.86, 0.68, 0.36] } },
  wood:     { label: 'Wood grass', long: 0.95, vary: 0.35, wide: 0.0070, taper: 0.55, lean: 0.42, curl: 1.45, stiff: 0.7, pull: 0.55, root: [0.13, 0.20, 0.08], tip: [0.31, 0.45, 0.16], dry: [0.55, 0.47, 0.29], sere: 0.10, gloss: 0.18, through: 1.2, bloom: 0, head: null },
  matgrass: { label: 'Mat-grass', long: 0.90, vary: 0.35, wide: 0.0036, taper: 0.85, lean: 0.40, curl: 0.50, stiff: 1.2, pull: 0.72, root: [0.27, 0.28, 0.14], tip: [0.55, 0.55, 0.30], dry: [0.74, 0.65, 0.42], sere: 0.32, gloss: 0.10, through: 0.7, bloom: 0.2, head: { share: 0.03, from: 0.70, wide: 0.008, nod: 0.1, color: [0.58, 0.46, 0.34] } },
};
export const KIND_IDS = Object.keys(KINDS);

// The flowers and leaves among the grass (their shapes: flora.js). when: how many there are in spring, summer, autumn, winter
export const FLOWERS = {
  daisy: { label: 'Daisies', when: [1, 0.7, 0.2, 0] }, oxeye: { label: 'Oxeye daisies', when: [0.2, 1, 0.1, 0] }, dandelion: { label: 'Dandelions', when: [1, 0.35, 0.15, 0] }, buttercup: { label: 'Buttercups', when: [0.7, 1, 0.1, 0] },
  clover: { label: 'Clover', when: [0.6, 1, 0.5, 0.1] }, sorrel: { label: 'Sorrel', when: [0.5, 1, 0.6, 0.1] }, thistle: { label: 'Thistles', when: [0.2, 1, 0.7, 0.2] }, cornflower: { label: 'Cornflowers', when: [0.1, 1, 0.1, 0] },
  poppy: { label: 'Poppies', when: [0.2, 1, 0, 0] }, mace: { label: 'Reed mace', when: [0.4, 1, 1, 0.7] }, gentian: { label: 'Gentians', when: [0.8, 1, 0.3, 0] },
};
export const FLOWER_IDS = Object.keys(FLOWERS);

// of: [kind, share] (four at most; neighbours in this list grow beside each other); tall: metres; thick: 1 is as thick as a good meadow; clump: how much one tussock differs from the next, 0..1
// low: how much of it is short under-growth, where that is drawn at all (sow.js TIERS); rows: sown in rows this far apart (0: not); bald: how much of it is bare patches; ground: the colour of the earth between; flowers: [which, a square metre] (four at most)
export const MIXTURES = {
  meadow:  { label: 'Summer meadow', about: 'Tall, mixed and in flower.', of: [['fescue', 0.28], ['meadow', 0.36], ['cocksfoot', 0.16], ['oat', 0.20]], tall: 0.55, thick: 1, clump: 0.55, low: 0.46, bald: 0.05, ground: [0.30, 0.27, 0.18], flowers: [['oxeye', 0.45], ['buttercup', 0.6], ['sorrel', 0.22], ['clover', 0.5]] },
  lawn:    { label: 'Lawn', about: 'Short, even and thick.', of: [['rye', 0.72], ['meadow', 0.28]], tall: 0.06, thick: 1.35, clump: 0.12, bald: 0, ground: [0.29, 0.29, 0.16], flowers: [['daisy', 0.5], ['clover', 0.25]] },
  pasture: { label: 'Pasture', about: 'Grazed short, with tufts the animals leave.', of: [['rye', 0.30], ['meadow', 0.36], ['cocksfoot', 0.20], ['oat', 0.14]], tall: 0.20, thick: 1.1, clump: 0.85, low: 0.4, bald: 0.04, ground: [0.31, 0.27, 0.18], flowers: [['buttercup', 0.5], ['dandelion', 0.35], ['thistle', 0.05], ['clover', 0.5]] },
  steppe:  { label: 'Dry steppe', about: 'Feather-grass in tussocks on dry earth.', of: [['feather', 0.50], ['fescue', 0.26], ['straw', 0.24]], tall: 0.45, thick: 0.6, clump: 0.7, low: 0.36, bald: 0.32, ground: [0.49, 0.41, 0.28], flowers: [['cornflower', 0.05], ['poppy', 0.015]] },
  dune:    { label: 'Dune grass', about: 'Stiff grey-green tufts in sand.', of: [['marram', 0.86], ['straw', 0.14]], tall: 0.70, thick: 0.42, clump: 0.8, low: 0.3, bald: 0.45, ground: [0.76, 0.67, 0.48], flowers: [] },
  marsh:   { label: 'Marsh', about: 'Sedge and wet meadow, with reed near the water.', of: [['meadow', 0.28], ['sedge', 0.52], ['reed', 0.20]], tall: 0.75, thick: 0.85, clump: 0.7, low: 0.36, bald: 0.05, ground: [0.23, 0.20, 0.13], flowers: [['mace', 0.12], ['buttercup', 0.2]] },
  reed:    { label: 'Reed bed', about: 'Taller than anybody, at the water\u2019s edge.', of: [['reed', 0.88], ['sedge', 0.12]], tall: 1.85, thick: 0.45, clump: 0.4, low: 0.3, bald: 0.02, ground: [0.24, 0.21, 0.14], flowers: [['mace', 0.5]] },
  rice:    { label: 'Rice field', about: 'In rows, bright and even.', of: [['rice', 1]], tall: 0.80, thick: 0.8, clump: 0.18, rows: 0.30, bald: 0, ground: [0.26, 0.23, 0.15], flowers: [] },
  wheat:   { label: 'Wheat', about: 'Golden, in drilled rows.', of: [['wheat', 1]], tall: 0.85, thick: 0.85, clump: 0.12, rows: 0.17, bald: 0, ground: [0.45, 0.36, 0.23], flowers: [['poppy', 0.045], ['cornflower', 0.06]] },
  wood:    { label: 'Wood floor', about: 'Sparse and dark, under trees.', of: [['wood', 0.82], ['meadow', 0.18]], tall: 0.24, thick: 0.26, clump: 0.6, low: 0.3, bald: 0.35, ground: [0.24, 0.19, 0.13], flowers: [] },
  alpine:  { label: 'Alpine turf', about: 'Low and wiry, with small bright flowers.', of: [['matgrass', 0.46], ['fescue', 0.32], ['meadow', 0.22]], tall: 0.15, thick: 0.95, clump: 0.5, low: 0.3, bald: 0.12, ground: [0.35, 0.31, 0.23], flowers: [['gentian', 0.35], ['daisy', 0.25], ['buttercup', 0.2]] },
  bare:    { label: 'Bare earth', about: 'Nothing grows here.', of: [['meadow', 1]], tall: 0, thick: 0, clump: 0, bald: 1, ground: [0.36, 0.30, 0.21], flowers: [] },
};
export const MIXTURE_IDS = Object.keys(MIXTURES);
export const SEASONS = ['spring', 'summer', 'autumn', 'winter'];

// what a season does: tall, sere (how much of each blade has died back, added), fresh (young growth, paler and yellower), laid (beaten down), heads (how many are out), flowers: which column of `when`
const TURN = {
  spring: { tall: 0.62, sere: -0.05, fresh: 1, laid: 0, heads: 0.12, col: 0 }, summer: { tall: 1, sere: 0, fresh: 0, laid: 0, heads: 1, col: 1 },
  autumn: { tall: 0.90, sere: 0.42, fresh: 0, laid: 0.14, heads: 0.75, col: 2 }, winter: { tall: 0.55, sere: 0.66, fresh: 0, laid: 0.42, heads: 0.3, col: 3 },
};
export const WIDE = 8, KIND_ROWS = 24, ROWS = 48;      // cells a row of the table; the mixtures begin at row KIND_ROWS
const FRESH = [1.05, 1.18, 0.82];
const LEVEL = [1.03, 0.90, 1];      // (what the mean colour lacked beside a full meadow close by, from two degrees above it to eighty, with the sun before, behind and overhead: tools/grass_look.mjs)

// o: { season, drought 0..1, autumn 0..1 (the world's own turning of the leaves: look.autumn) }
export function tableOf(o = {}) {
  const T = TURN[o.season] || TURN.summer, k = clamp(o.autumn || 0, 0, 1), A = TURN.autumn, S = k > 0 ? { tall: Math.min(T.tall, lerp(T.tall, A.tall, k)), sere: Math.max(T.sere, A.sere * k), fresh: T.fresh * (1 - k), laid: Math.max(T.laid, A.laid * k), heads: lerp(T.heads, Math.min(T.heads, A.heads), k), col: T.col } : T, dry = clamp(o.drought || 0, 0, 1);
  const data = new Float32Array(WIDE * ROWS * 4), put = (row, c, v) => data.set(v, (row * WIDE + c) * 4), out = { data, rows: ROWS, mean: {}, each: {}, tall: {}, thick: {}, flowers: {}, ground: {}, sere: {} }, seen = {};
  KIND_IDS.forEach((id, i) => {
    const K = KINDS[id], H = K.head, sere = clamp(K.sere + (S.sere + dry * 0.8) * (1 - K.sere * 0.6), 0, 1), fresh = lin(K.tip).map((v, q) => v * lerp(1, FRESH[q], S.fresh)), root = lerp3(lin(K.root), lin(K.tip), 0.30), dead = lin(K.dry);
    put(i, 0, [K.long, K.vary, K.wide, K.taper]); put(i, 1, [K.lean + S.laid, K.curl * (1 + dry * 0.25), K.stiff, K.pull]); put(i, 2, [...root, K.gloss]); put(i, 3, [...fresh, K.through]); put(i, 4, [...dead, sere]);
    put(i, 5, H ? [H.share * S.heads, H.from, H.wide, H.nod] : [0, 1, 0, 0]); put(i, 6, [...(H ? lin(H.color) : fresh), K.bloom]);
    // what a stand of it looks like from far off: the upper part of its blades, some of it dead, a little of its heads
    const live = lerp3(root, fresh, 0.74), all = lerp3(live, dead, sere * 0.62), heads = H ? clamp(H.share * S.heads * H.wide / K.wide * 0.10, 0, 0.35) : 0; seen[id] = lerp3(all, H ? lin(H.color) : all, heads);
  });
  MIXTURE_IDS.forEach((id, i) => {
    const M = MIXTURES[id], row = KIND_ROWS + i, n = M.of.length, ks = [0, 1, 2, 3].map((q) => KIND_IDS.indexOf(M.of[Math.min(q, n - 1)][0])), cum = []; let s = 0; for (let q = 0; q < 4; q++) { s += q < n ? M.of[q][1] : 0; cum.push(q >= n - 1 ? 1 : s); }
    put(row, 0, ks); put(row, 1, cum); put(row, 2, [M.clump, M.rows || 0, M.bald, M.low || 0]);
    const f = M.flowers.map(([w, d]) => [FLOWER_IDS.indexOf(w), d * FLOWERS[w].when[S.col] * (1 - dry * 0.7)]), sum = f.reduce((a, q) => a + q[1], 0); let c = 0; const fk = [], fc = []; for (let q = 0; q < 4; q++) { const w = f[Math.min(q, f.length - 1)]; fk.push(w ? w[0] : 0); c += q < f.length && sum > 0 ? w[1] / sum : 0; fc.push(q >= f.length - 1 ? 1 : c); } put(row, 3, fk); put(row, 4, fc);
    let mean = [0, 0, 0]; for (const [kind, w] of M.of) mean = mean.map((v, q) => v + seen[kind][q] * w * LEVEL[q]); put(row, 5, [...mean, sum]); put(row, 6, [...lin(M.ground), 0]);
    out.mean[id] = mean; out.each[id] = { cum, of: M.of.map(([kind]) => seen[kind].map((v, q) => v * LEVEL[q])) }; out.ground[id] = lin(M.ground); out.tall[id] = M.tall * S.tall * (1 - dry * 0.22); out.thick[id] = M.thick * (1 - dry * 0.25); out.flowers[id] = sum; out.sere[id] = clamp(S.sere + dry * 0.8, 0, 1);
  });
  return out;
}
// The same for the shader, with as little to look up for a blade as may be: a colour is one number (its square root in 256 steps each of red, green and blue). Of a kind: [long, vary, wide, taper],
// [lean, curl, stiff, pull], [root, tip, dry, head], [gloss, through, sere, bloom], [head share, from, wide, nod]; of a mixture: [its four kinds, the first three sums of their shares], [clump, rows, low, 0]
export const PACKED = 5;
export function packed(table) {
  const D = table.data, at = (row, c, k) => D[(row * WIDE + c) * 4 + k], out = new Float32Array(PACKED * ROWS * 4), put = (row, c, v) => out.set(v, (row * PACKED + c) * 4), dye = (row, c) => [0, 1, 2].reduce((s, k) => s * 256 + Math.round(Math.sqrt(clamp(at(row, c, k), 0, 1)) * 255), 0), four = (row, c) => [0, 1, 2, 3].map((k) => at(row, c, k));
  KIND_IDS.forEach((id, i) => { put(i, 0, four(i, 0)); put(i, 1, four(i, 1)); put(i, 2, [dye(i, 2), dye(i, 3), dye(i, 4), dye(i, 6)]); put(i, 3, [at(i, 2, 3), at(i, 3, 3), at(i, 4, 3), at(i, 6, 3)]); put(i, 4, four(i, 5)); });
  MIXTURE_IDS.forEach((id, i) => { const r = KIND_ROWS + i; put(r, 0, [at(r, 0, 0) + at(r, 0, 1) * 16 + at(r, 0, 2) * 256 + at(r, 0, 3) * 4096, at(r, 1, 0), at(r, 1, 1), at(r, 1, 2)]); put(r, 1, [at(r, 2, 0), at(r, 2, 1), at(r, 2, 3), 0]); });
  return out;
}
export { lin };

// One blade, worked out from its place in the list of its square. The graphics card does these very sums (blade.js) for what it draws; here
// they are done in plain JavaScript, for tests, for the tour that looks for faults, and for looking at a meadow without a page (tools/grass_look.mjs).
//
// A blade belongs to a tussock. The land is a lattice of jittered points, a tussock to each; a blade belongs to the nearest one, and takes
// from it what it is (its kind), how tall it grows, which way it leans and a cast of colour, and is drawn towards its middle. (Tussocks as
// cells round scattered points, and what a blade takes from them, are Eric Wohllaib's, "Procedural Grass in 'Ghost of Tsushima'", GDC 2021;
// that a blade is worked out alone, and bends as a whole under forces, is after Klemens Jahrmann and Michael Wimmer, "Responsive Real-Time Grass
// Rendering for General 3D Scenes", I3D 2017. The sums are our own.)
//
// Its shape is a strip along an arc of a circle. An arc keeps its length however far it is bent, so nothing stretches in wind or underfoot;
// it leans by one angle at the root and curls by another towards the tip, each with the way it goes.
//
//   const S = createSower({ field, lie, table, seed, under });      // under: the tier's, how much of what it draws is under-growth
//   S.blade(tx, tz, i, r)          // r: see BLADE; r.ok: does anything grow there at all
//   S.corner(r, t, side, out)      // a point of its strip: t up it, side -1 or 1. out: x, y, z      push: { x, z } how far it is pressed, wind: { x, z } an angle
import { TILE, SQ, part, half, mix, cell, lump, even, spot } from './numbers.js';
import { WIDE, KIND_ROWS } from './mixtures.js';
import { MARGIN, OWN, whichAt } from './field.js';

export const TUSSOCK = 0.46;      // metres between tussocks
export const SINK = 0.02;         // a root stands this far in the ground, or an eighth of its blade where that is less
export const sunk = (long) => Math.min(SINK, long * 0.12);
export const HEADS = 0.12;        // grass cut lower than this bears no heads
export const STALK = 0.5, CLOSER = 0.6;      // (where few are drawn: how much sooner the flowering stems thin out, and how much closer a tussock keeps together, so that it is seen to be one)
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), lerp = (a, b, t) => a + (b - a) * t, sm = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }, TAU = Math.PI * 2;

export const BLADE = () => ({ ok: false, x: 0, y: 0, z: 0, long: 0, wide: 0, taper: 0, bx: 0, bz: 0, kx: 0, kz: 0, fx: 0, fz: 1, kind: 0, mix: 0, stiff: 1, tone: 0, warm: 0, bloom: 0, dry: 0, head: 0, from: 1, headWide: 0, nod: 0, tall: 0, thick: 0, room: 0, shade: 0, moist: 0, rank: 0, own: 0, ux: 0, uz: 0, cx: 0, cz: 0 });

export function createSower({ field, lie, table, seed = 1, under = 0 }) {
  const D = table.data, T = (row, c, k) => D[(row * WIDE + c) * 4 + k], P = [0, 0, 0], q = { tall: 0, thick: 0, room: 0, shade: 0, wx: 0, wz: 0, moist: 0 }, G = [0, 0], S = { seed };
  // the tussock a place belongs to: out = [its middle, x and z, its number]
  S.tussock = (x, z, out) => {
    const u = x / TUSSOCK, v = z / TUSSOCK, i = Math.floor(u), j = Math.floor(v); let best = 9, bx = 0, bz = 0, bh = 0;
    for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const c = cell(i + a, j + b, seed + 21), px = i + a + 0.1 + 0.8 * half(c, 0), pz = j + b + 0.1 + 0.8 * half(c, 1), d = (u - px) ** 2 + (v - pz) ** 2; if (d < best) { best = d; bx = px; bz = pz; bh = c; } }
    out[0] = bx * TUSSOCK; out[1] = bz * TUSSOCK; out[2] = bh; return out;
  };
  const Q = [0, 0, 0];
  S.blade = (tx, tz, i, r) => {
    spot(tx, tz, i, seed, P); const h1 = P[2], h2 = mix(h1 + 1 | 0), b0 = part(h1, 0), b1 = part(h1, 1), b2 = part(h1, 2), b3 = part(h1, 3), c0 = part(h2, 0), c1 = part(h2, 1), c2 = part(h2, 2), c3 = part(h2, 3);
    S.tussock(P[0], P[1], Q); const cx = Q[0], cz = Q[1], g1 = mix(Q[2]), g2 = mix(g1 + 1 | 0), a0 = part(g1, 0), a1 = part(g1, 1), a2 = part(g1, 2) * TAU, a3 = part(g1, 3), a4 = part(g2, 0), a5 = part(g2, 1), a6 = part(g2, 2);
    r.mix = field.mixAt(cx, cz); const M = KIND_ROWS + r.mix, clump = T(M, 2, 0), rows = T(M, 2, 1);
    // which kind: neighbouring tussocks are mostly of one kind, and each has a few blades of the others
    const pick = c0 < OWN ? c1 : whichAt(cx, cz, seed) + a0 * 0.3, w = pick < T(M, 1, 0) ? 0 : pick < T(M, 1, 1) ? 1 : pick < T(M, 1, 2) ? 2 : 3, K = T(M, 0, w); r.kind = K;
    const pull = rows > 0 ? 0 : T(K, 1, 3) * (0.35 + 0.3 * b2) * (1 + under * CLOSER); r.x = rows > 0 ? lerp(P[0], (Math.floor(P[0] / rows) + 0.5) * rows, 0.8) : lerp(P[0], cx, pull); r.z = lerp(P[1], cz, pull); r.cx = cx; r.cz = cz;
    field.sample(r.x, r.z, q); r.tall = q.tall; r.thick = q.thick; r.room = q.room - MARGIN; r.shade = q.shade; r.moist = q.moist; r.own = b1; r.ok = r.room > 0 && q.thick > 0.01 && q.tall > 0.004;
    lie.slope(r.x, r.z, G);
    // where it stands in its tussock: 0 in the middle, 1 at its edge. The outer ones are shorter and lean outward
    const ox = rows > 0 ? 0 : (r.x - cx) / (TUSSOCK * 0.55), oz = rows > 0 ? 0 : (r.z - cz) / (TUSSOCK * 0.55), rr = Math.min(1, ox * ox + oz * oz); r.ux = ox; r.uz = oz;
    // some of them are the short, broader growth at the foot of the others. Where thousands stand to a square metre it is there by itself; of a few hundred, some must be it
    const few = T(M, 2, 3) * under, low = b0 < few, b = low ? b0 / few : (b0 - few) / (1 - few);
    r.long = q.tall * T(K, 0, 0) * (low ? 0.32 + 0.24 * b : 1 - T(K, 0, 1) * (1 - b)) * (1 + (a1 - 0.5) * 0.9 * clump) * (1 - 0.3 * rr * T(K, 1, 3));
    r.y = lie.at(r.x, r.z) - sunk(r.long);
    const lean = T(K, 1, 0), own = lean * (0.35 + 0.9 * b2) * (low ? 1.5 : 1), all = lean * 0.55 * clump * (0.4 + 1.2 * a4), out = lean * 0.75 * T(K, 1, 3) * (1 + under * 0.8), an = b1 * TAU;
    let bx = Math.sin(an) * own + Math.sin(a2) * all + ox * out - clamp(G[0], -1, 1) * 0.35, bz = Math.cos(an) * own + Math.cos(a2) * all + oz * out - clamp(G[1], -1, 1) * 0.35;
    const cw = Math.min(1, Math.hypot(q.wx, q.wz)); if (cw > 0.02) { bx += (q.wx / cw * 1.15 - bx) * cw; bz += (q.wz / cw * 1.15 - bz) * cw; }
    // it curls over the way it leans, and shows its flat that way, more or less
    const l = Math.hypot(bx, bz), nx = l > 1e-4 ? bx / l : 0, nz = l > 1e-4 ? bz / l : 1, curl = T(K, 1, 1) * (0.5 + 0.8 * c3) * (0.8 + 0.4 * a1), turn = (c1 - 0.5) * 1.5, st = Math.sin(turn), ct = Math.cos(turn);
    r.bx = bx; r.bz = bz; r.kx = nx * curl; r.kz = nz * curl; r.fx = nx * ct + nz * st; r.fz = nz * ct - nx * st; r.wide = T(K, 0, 2) * (0.72 + 0.56 * b3) * (low ? 1.3 : 1); r.taper = T(K, 0, 3); r.stiff = T(K, 1, 2);
    const cut = clamp(q.tall * 6, 0.3, 1); r.tone = (a3 - 0.5) * 0.30 + (c3 - 0.5) * 0.22; r.warm = a6 - 0.5; r.bloom = a5 < T(K, 6, 3) ? 1 : 0; r.dry = clamp(T(K, 4, 3) * cut * (0.35 + 1.3 * c1) - q.moist * 0.28 + (a6 - 0.5) * 0.24, 0, 1);
    r.head = !low && c2 < T(K, 5, 0) && q.tall > HEADS ? 1 : 0; if (r.head) { r.kx *= 0.4; r.kz *= 0.4; }      // (a stem that bears a head is stiffer than a leaf)
    r.rank = i / SQ * (1 + r.head * under * STALK);      // (where few are drawn the stems go first with distance: one by itself on a green floor is a stroke, not grass)
    r.from = T(K, 5, 1); r.headWide = T(K, 5, 2); r.nod = T(K, 5, 3); return r;
  };
  S.table = T;
  return S;
}

// Where few are drawn each stands with two more from its own root (TIERS tips), one to either side, shorter and leaning further out: three blades for the work of one, since it is the corners
// that cost and a blade far off needs one of its own. k: -1, 0 or 1; 0 is the blade itself. The other two bear no head
export const BESIDE = [0.20, 0.30, 0.06, 0.08, 0.30];      // how far they lean aside, by as much more as chance has it, how far forward; how much shorter, by as much more as chance has it
const L1 = BLADE(); export function beside(r, k) {
  if (!k) return r; Object.assign(L1, r); const c = (r.own * 7.3 + k * 0.37 + 1) % 1, a = k * (BESIDE[0] + BESIDE[1] * c); L1.bx += -r.fz * a + r.fx * BESIDE[2]; L1.bz += r.fx * a + r.fz * BESIDE[2]; L1.long *= 1 - BESIDE[3] - BESIDE[4] * c; L1.tone += (c - 0.5) * 0.16; L1.head = 0; return L1;
}

// how broad a blade is along its length, as a share of its broadest: a strap keeps its breadth and runs to a point at the last, a needle narrows all the way
export const breadth = (t, taper) => lerp(1 - t * t * t * t, 1 - t, taper) * (0.62 + 0.38 * sm(0, 0.3, t));
// a blade that bears a head has more of its joints there
export const spread = (t, head, from) => (head ? (t < 0.43 ? t / 0.43 * from : from + (t - 0.43) / 0.57 * (1 - from)) : t);
const sinc = (x) => { const s = x * x; return 1 - s / 6 * (1 - s / 20 * (1 - s / 42)); };
// a point of its strip. more: { x, z } an angle added to its lean by wind and feet; wide: how much broader it is drawn
// straight: it is drawn as one triangle, and goes in one line from its root to where its tip hangs
export function corner(r, t, side, out, mx = 0, mz = 0, wide = 1, size = 1, straight = false) {
  const L = r.long * size, h = r.head && t > r.from ? (t - r.from) / (1 - r.from) : 0, bow = straight ? 1 : t, nod = (straight ? r.head : h * h) * r.nod, kl = Math.hypot(r.kx, r.kz) || 1, bx = r.bx + mx + (r.kx * 0.5) * bow + r.kx / kl * nod * 0.5, bz = r.bz + mz + (r.kz * 0.5) * bow + r.kz / kl * nod * 0.5, m = Math.hypot(bx, bz), e = Math.min(m, 1.52), dx = m > 1e-4 ? bx / m : r.fx, dz = m > 1e-4 ? bz / m : r.fz;
  const s = t * L * sinc(Math.hypot(r.kx, r.kz) * bow * 0.5), b = Math.max(r.wide * breadth(t, r.taper) * wide, h > 0 ? r.headWide * Math.sin(Math.PI * Math.min(1, h * 0.93 + 0.07)) * Math.max(1, wide * 0.62) : 0) * 0.5 * Math.min(1, 0.35 + size); out[0] = r.x + dx * Math.sin(e) * s - r.fz * side * b; out[1] = r.y + Math.cos(e) * s; out[2] = r.z + dz * Math.sin(e) * s + r.fx * side * b; return out;
}

// ---- how many are drawn how far off
// near: roots a square metre by the eye (a meadow has several thousand blades); bulk: how much broader than grown each is drawn to stand for the rest; from: metres to which all of them are drawn, and to: as far as that may be let out while there is room left (list.js: it goes in and out by itself until `most` and `triangles` are used and not passed); thin: how quickly they thin out beyond that (a power of the distance: where there are few to give they are given to what is near); reach: how far off the last one stands; joints: how many pieces a blade has, near, further and far off; tips: how many blades stand on one root; at: where one goes over into the next
// full: how much of the ground the near blades hide, beside the third of these; most, triangles: blades and triangles that are drawn, never gone beyond; flowers: a share of the flowers a mixture has; under: how much of a mixture's under-growth is drawn (sow.js S.blade); listed: how many may be asked after for each that is drawn, roots: how many altogether where that is said outright, corners: how many corners they may have (WebGL 2 works a blade out at each of them); high: how many times as high as the grass is said to be its blades are looked for; block: they are asked for so many at a time, and cut: a square of them is quartered while it is larger than this share of its distance (finer at the rim of the view). What is asked after and not drawn costs too: on WebGL 2 at each of its corners; fill: how much of the ground between them wears painted grass (turf.js) for the thousands that are not drawn; deep: how much of the dark there is down among them, which so few do not make. (Distances are for a picture 1080 high through a 34 degree lens; a longer lens or a larger picture sees further: list.js)
// What a root costs, in triangles and in corners. Three on one root come out of one point: a triangle less for each, and two corners. With a single joint such a blade is one triangle: root,
// shoulder, tip, and at the shoulder twice as broad to one side as it would be to both (SHOULDER: how far up that is). A triangle standing on its broad end has its breadth where nobody sees it
export const SHOULDER = 0.6;
export const SOFTER = 2;      // on Low no edge is smoothed but by what is laid over the finished picture (FXAA): there a blade is at least so many points wide, and so much the fainter, that it does not crawl from one to the next
export const sides = (tier, l) => (tier.tips > 1 ? Math.max(1, tier.joints[l] * 2 - 2) : tier.joints[l] * 2 - 1) * tier.tips;
export const corners = (tier, l) => (tier.tips > 1 ? 1 + tier.tips * (tier.joints[l] > 1 ? tier.joints[l] * 2 - 1 : 2) : tier.joints[l] * 2 + 1);
// how many roots there is room for on the card once it has chosen (WebGPU, pick.js): it keeps what stands in a cone round the way one looks, and that is more than is in the picture. What found no room would be missing, now here, now there
export const keeps = (tier) => Math.ceil(tier.roots ? tier.roots * 1.05 : tier.most * 1.3 / tier.tips);
export const TIERS = {
  minimal: null,
  low: { near: 150, bulk: 2.0, from: 5, to: 26, thin: 3.0, reach: 62, full: 0.62, under: 0.6, listed: 1.48, roots: 32000, corners: 210000, high: 1.05, block: 8, cut: 0.20, fill: 1, deep: 0.5, joints: [4, 2, 1], tips: 3, at: [3.5, 9], most: 39000, triangles: 100000, flowers: 0.5, window: 256, wide: 256 },
  medium: { near: 420, bulk: 2.0, from: 6.5, to: 11, thin: 1.8, reach: 88, full: 0.80, under: 0.6, listed: 1.42, high: 1.6, block: 64, cut: 0.30, fill: 0.75, deep: 0.75, joints: [5, 3, 1], tips: 1, at: [9, 32], most: 120000, triangles: 480000, flowers: 1, window: 512, wide: 512 },
  high: { near: 640, bulk: 1.65, from: 8, to: 8, thin: 1.5, reach: 115, full: 1, under: 0.3, listed: 1.42, high: 1.6, block: 64, cut: 0.30, fill: 0.45, deep: 1, joints: [7, 3, 1], tips: 1, at: [10, 40], most: 250000, triangles: 1100000, flowers: 1, window: 512, wide: 512 },
  ultra: { near: 760, bulk: 1.5, from: 9.5, to: 9.5, thin: 1.5, reach: 145, full: 1.08, under: 0.3, listed: 1.42, high: 1.6, block: 64, cut: 0.30, fill: 0.4, deep: 1, joints: [7, 3, 1], tips: 1, at: [13, 50], most: 400000, triangles: 1900000, flowers: 1, window: 512, wide: 512 },
};
export const density = (tier, d) => (d >= tier.reach ? 0 : tier.near * Math.min(1, (tier.from / Math.max(d, 1e-3)) ** tier.thin) * (1 - sm(0.70 * tier.reach, tier.reach, d)));
// how far a blade is grown when blades stand `rho` to a square metre and it is the one that comes at `rank`: the last quarter of them are on their way up, so none is there all at once
export const grown = (rho, rank) => clamp((rho - rank) / (0.28 * rho + 1e-4), 0, 1);
// How far, there, the ground between the blades has the look of the meadow as a whole (0: earth in deep shade; 1: the meadow from far off), and with it the shade at the foot of a blade
// goes. steep: how steeply one looks down there (the sine of it). As blades thin out more ground is seen between them, much more from above than along it; were it still dark, or they
// still dark at the foot on ground that is light, there would be a ring of the one or of the other round the eye. So it goes by how much more ground is seen than in the full meadow.
export const LONE = 1.06, lone = (tier, d, steep) => { const k = LONE * tier.full / Math.max(steep, 0.05), more = Math.max(0, Math.exp(-k * Math.sqrt(density(tier, d) / tier.near)) - Math.exp(-k)); return more / (more + 0.12); };
// those that are left are drawn broader, so that the meadow stays as full
export const WIDEST = 0.030, broader = (tier, d, wide = 0) => Math.min(tier.bulk * Math.min(3.2, Math.max(1, d / tier.from) ** (tier.thin * 0.5)), wide > 0 ? Math.max(1, WIDEST / wide) : 99);      // (but no blade is made broader than this many metres: grass would turn into leaves)

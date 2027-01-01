// Leaves on the wood: every cluster is a card folded down its middle, set on a twig that is there, turned by 137.5 degrees from the one
// before it; what hangs or arches as one long thing (a willow's strand, a fern's frond, a reed's blade) is a strip laid along a shoot
// of its own. Each knows how much sky it sees and from which side most of it comes: that way its light is turned, so that a crown
// is lit as the round mass it is and not as a thousand flat things.
//
//   sway(tree, S)                    which bough and which twig each point of the wood belongs to: what the wind needs
//   const L = leaves(tree, S, { most: 38000, share: 1, big: 1, cell }) -> { position, normal, uv, flex, look, index, count, triangles, cards }
//     share: how many of the cards are kept (the same ones each time, each made larger so that as much is covered); big: that, by hand
//     look: how much sky it sees; a shade of its own; how far it is from its stalk (what flutters); whose pictures' cell (0 a, 1 b, 2 mass)
import { clamp, lerp, smooth, norm, cross, dot, turn, square, frames, stream, hash, lumps } from './sums.js';

const GOLD = 137.508 * Math.PI / 180, TAU = Math.PI * 2;
export const LEAF = 6;      // the tag of a shoot that is itself a leaf

export function sway(tree, S) {
  const reachB = S.sway?.bough ?? Math.max(1.6, tree.wide * 0.75), reachT = S.sway?.twig ?? 1.1, thin = S.sway?.thin ?? 0.012;
  for (const A of tree.axes) {
    if (!A) continue; const n = A.s.length, P = A.up >= 0 ? tree.axes[A.up] : null, f = A.fx = { p0: 0, w0: new Float32Array(n), p1: 0, w1: new Float32Array(n) }, d0 = P ? P.d0[A.at] : 0, d1 = P ? P.d1[A.at] : 0, bough = P && P.up >= 0 && P.bough != null ? P.bough : A.up < 0 ? null : A.id, twig = P && P.twig != null ? P.twig : A.r[0] < thin && P || A.tag === LEAF ? A.id : null;
    A.bough = bough; A.twig = twig; A.d0 = new Float32Array(n); A.d1 = new Float32Array(n); f.p0 = bough == null ? 0 : (hash(bough, 3) & 255) / 255; f.p1 = twig == null ? 0 : (hash(twig, 5) & 255) / 255;
    // (the end of a trunk is a bough and a twig too: it bends the more the thinner it gets, on a beat of its own)
    for (let k = 0; k < n; k++) { A.d0[k] = bough == null ? 0 : d0 + A.s[k]; A.d1[k] = twig == null ? 0 : d1 + A.s[k]; f.w0[k] = clamp(A.d0[k] / reachB, 0, 1); f.w1[k] = clamp(A.d1[k] / reachT, 0, 1); }
  }
}

// How open the crown is about a place: leaves are counted into boxes, and from anywhere a few looks are taken through them to the sky.
export function canopy(points, weight, o = {}) {
  const cell = o.cell ?? 0.4, lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9], n = points.length / 3; if (!n) return { look: () => [0, 1, 0, 1] }; for (let i = 0; i < n * 3; i++) { const k = i % 3; if (points[i] < lo[k]) lo[k] = points[i]; if (points[i] > hi[k]) hi[k] = points[i]; }
  const nx = Math.max(1, Math.ceil((hi[0] - lo[0]) / cell) + 3), ny = Math.max(1, Math.ceil((hi[1] - lo[1]) / cell) + 3), nz = Math.max(1, Math.ceil((hi[2] - lo[2]) / cell) + 3), G = new Float32Array(nx * ny * nz), ox = lo[0] - cell * 1.5, oy = lo[1] - cell * 1.5, oz = lo[2] - cell * 1.5;
  for (let i = 0; i < n; i++) { const x = (points[i * 3] - ox) / cell - 0.5, y = (points[i * 3 + 1] - oy) / cell - 0.5, z = (points[i * 3 + 2] - oz) / cell - 0.5, a = Math.floor(x), b = Math.floor(y), c = Math.floor(z), u = x - a, v = y - b, w = z - c, W = weight[i] / (cell * cell); for (let q = 0; q < 8; q++) { const i2 = a + (q & 1), j2 = b + ((q >> 1) & 1), k2 = c + (q >> 2); if (i2 < 0 || j2 < 0 || k2 < 0 || i2 >= nx || j2 >= ny || k2 >= nz) continue; G[(j2 * nz + k2) * nx + i2] += W * (q & 1 ? u : 1 - u) * ((q >> 1) & 1 ? v : 1 - v) * (q >> 2 ? w : 1 - w); } }
  const D = []; for (const [y, m] of [[1, 1], [0.62, 6], [0.12, 6], [-0.55, 4]]) for (let i = 0; i < m; i++) { const a = (i + y * 0.7) * TAU / m, r = Math.sqrt(1 - y * y); D.push([Math.cos(a) * r, y, Math.sin(a) * r, y > 0.9 ? 1 : 0.55 + 0.45 * y]); }
  const at = (x, y, z) => { const i = Math.floor((x - ox) / cell), j = Math.floor((y - oy) / cell), k = Math.floor((z - oz) / cell); return i < 0 || j < 0 || k < 0 || i >= nx || j >= ny || k >= nz ? 0 : G[(j * nz + k) * nx + i]; }, thick = o.thick ?? 0.55, memo = new Map();
  const ask = (x, y, z) => { let sx = 0, sy = 0, sz = 0, open = 0, all = 0; for (const d of D) { let t = 0; for (let s = 0.9; s < 7; s += 1) { t += at(x + d[0] * s * cell, y + d[1] * s * cell, z + d[2] * s * cell); if (t > 9) break; } const l = Math.exp(-t * thick); sx += d[0] * l; sy += d[1] * l; sz += d[2] * l; if (d[1] > -0.1) { open += l * d[3]; all += d[3]; } } const q = Math.hypot(sx, sy, sz) || 1; return [sx / q, sy / q, sz / q, open / all]; };
  // (asked once for each half box: a leaf's neighbours see what it sees)
  return { look(x, y, z) { const h = cell * 0.5, i = Math.floor((x - ox) / h), j = Math.floor((y - oy) / h), k = Math.floor((z - oz) / h), key = (j * 4096 + k) * 4096 + i; let r = memo.get(key); if (!r) memo.set(key, r = ask(ox + (i + 0.5) * h, oy + (j + 0.5) * h, oz + (k + 0.5) * h)); return r; } };
}

// Where every card goes. -> [{ p, d (the way it reaches), n (its face), w, h, rank, cell, fx, tone }], and the strips
function places(tree, S, L, o) {
  const out = [], full = tree.full ?? 1, rmax = L.rmax ?? 0.012, every = L.every, seed = tree.seed;
  for (const A of tree.axes) {
    if (!A || A.tag === 2 || A.tag === LEAF || A.tag === 4) continue; const n = A.s.length, long = A.s[n - 1]; if (long < 0.012) continue; const F = frames(A.q), R0 = hash(seed, A.id, 77);
    const one = (s, j, tip) => {
      const R = stream(R0, j), rank = R(), second = R(); let k = 0; while (k < n - 2 && A.s[k + 1] < s) k++; const u = clamp((s - A.s[k]) / (A.s[k + 1] - A.s[k] || 1e-9), 0, 1), r = lerp(A.r[k], A.r[k + 1], u), young = 1 - smooth(rmax * 0.7, rmax * 1.25, r); if (young < 0.02) return; const y = (i) => lerp(A.q[k * 3 + i], A.q[k * 3 + 3 + i], u), p = [y(0), y(1), y(2)]; if (p[1] < (L.above ?? 0.12)) return;
      const t = [F.t[k * 3], F.t[k * 3 + 1], F.t[k * 3 + 2]], b = [F.u[k * 3], F.u[k * 3 + 1], F.u[k * 3 + 2]], az = j * GOLD + (R() - 0.5) * 0.9 + (R0 & 255), bud = tip ? 1 : smooth(0, every * 1.6, long - s), grow = Math.pow(A.f, 0.35) * bud * (0.35 + 0.65 * young);
      const count = full >= 1 ? 1 + (second < full - 1 ? 1 : 0) : rank < full ? 1 : 0; for (let c = 0; c < count; c++) {
        const side = turn(b, t, az + c * 2.4), away = (tip ? 14 : L.out ?? 55) * (0.75 + 0.5 * R()) * Math.PI / 180, d0 = turn(t, norm(cross(t, side)), away); let d = norm([d0[0], d0[1] * (1 - (L.flat ?? 0)) + (L.up ?? 0.2) - (L.hang ?? 0) * (0.6 + 0.8 * R()), d0[2]]); const w = L.card * (0.80 + 0.40 * R()) * grow, h = w * (L.tall ?? 1); if (w < L.card * 0.08) continue;
        out.push({ a: A.id, p: [p[0] + side[0] * r, p[1] + side[1] * r, p[2] + side[2] * r], d, w, h, rank: c ? R() : full < 1 ? rank / full : rank, cell: R() < 0.5 ? 0 : 1, spin: R(), tone: R(), fx: [A.fx.p0, lerp(A.fx.w0[k], A.fx.w0[k + 1], u), A.fx.p1, lerp(A.fx.w1[k], A.fx.w1[k + 1], u)], along: t, face: null });
      }
    };
    if (L.on === 'ends') { one(long * 0.985, 0, true); continue; }
    if (L.on === 'along') {      // (one card for the whole of a side shoot, as long as the shoot: a spruce's feathers)
      if (A.order >= (L.order ?? 2) || long < (L.whole ?? 0.7)) { const R = stream(R0, 1), rank = R(), roll = (R() - 0.5) * 0.9, p = [A.q[0], A.q[1], A.q[2]], e = [A.q[n * 3 - 3], A.q[n * 3 - 2], A.q[n * 3 - 1]], d = norm([e[0] - p[0], e[1] - p[1], e[2] - p[2]]), h = Math.max(long * (L.long ?? 1.12), 0.12), w = Math.min(h * (L.slim ?? 0.8), 1.05); const planes = L.planes ?? 1; for (let c = 0; c < planes; c++) { const tilt = planes > 1 ? (c - (planes - 1) / 2) * 1.15 : 0, side = norm(cross(d, [0, 1, 0])), rk = c ? 0.5 + 0.5 * R() : rank * (planes > 1 ? 0.55 : 1); if (rk < full) out.push({ a: A.id, p, d, w, h, rank: rk, cell: R() < 0.5 ? 0 : 1, spin: 0.5 + 0.25 * (R() - 0.5), tone: R(), fx: [A.fx.p0, A.fx.w0[n - 1] * 0.6 + A.fx.w0[0] * 0.4, A.fx.p1, (A.fx.w1[n - 1] + A.fx.w1[0]) / 2], along: d, face: norm([p[0] + d[0] * 0.5 + roll * d[2] + side[0] * tilt * 1.6, 0.85 * Math.hypot(p[0], p[2]) + 0.25, p[2] + d[2] * 0.5 - roll * d[0] + side[2] * tilt * 1.6]) }); } }      // (laid like shingles: each looks up and out)
      else { let k = Math.max(0, n - 3); if (A.up < 0) while (k > 0 && long - A.s[k] < 1.0) k--; const p = [A.q[k * 3], A.q[k * 3 + 1], A.q[k * 3 + 2]], e = [A.q[n * 3 - 3], A.q[n * 3 - 2], A.q[n * 3 - 1]], d = norm([e[0] - p[0], e[1] - p[1], e[2] - p[2]]), h = Math.hypot(e[0] - p[0], e[1] - p[1], e[2] - p[2]) * 1.15; out.push({ a: A.id, p, d, w: h * (A.up < 0 ? 0.44 : 0.62), h, rank: 0.01, cell: 0, own: A.up < 0, spin: 0.5, tone: 0.5, fx: [A.fx.p0, A.fx.w0[n - 1], A.fx.p1, A.fx.w1[n - 1]], along: d, face: Math.abs(d[1]) > 0.8 ? [1, 0, 0] : [0, 1, 0] }); }
      continue;
    }
    const from = Math.max(0.02, A.up < 0 ? 0.3 : 0.05), m = Math.floor((long - from) / every); for (let j = 0; j <= m; j++) { const s = from + (j + 0.5 * ((hash(R0, j, 3) & 255) / 255)) * every; if (s < long * 0.97) one(s, j + 1, false); } one(long * 0.99, 0, true);
  }
  return out;
}

// How much sky there is about each place in the crown: asked of every card there is, whatever the level draws, so that a tree is as dark inside from afar as from near
export function skyOf(tree, S, L, all) {
  if (tree.canopy || !L) return tree.canopy; const strips = tree.axes.filter((A) => A && A.tag === LEAF && A.s[A.s.length - 1] > 0.02), P = new Float32Array((all.length + strips.length * 4) * 3), W = new Float32Array(all.length + strips.length * 4); let c = 0; const put = (x, y, z, w) => { P[c * 3] = x; P[c * 3 + 1] = y; P[c * 3 + 2] = z; W[c++] = w; };
  for (const q of all) put(q.p[0] + q.d[0] * q.h * 0.5, q.p[1] + q.d[1] * q.h * 0.5, q.p[2] + q.d[2] * q.h * 0.5, q.w * q.h * (L.cover ?? 0.35)); for (const A of strips) { const n = A.s.length; for (let k = 0; k < 4; k++) { const i = Math.round((k + 0.5) / 4 * (n - 1)) * 3; put(A.q[i], A.q[i + 1], A.q[i + 2], A.s[n - 1] / 4 * (A.wide || 0.15) * 0.35); } }
  return (tree.canopy = canopy(P.subarray(0, c * 3), W, { cell: L.cell ?? Math.max(0.16, Math.min(0.5, tree.wide * 0.085)), thick: L.dense ?? 0.55 }));
}

// The finest shoots of a tree seen from near by: too many to be wood (skin.js), and without them the clusters would hang in the air. Each is a ribbon
// as wide as the shoot is thick, its face turned outwards, painted in a twig's own colour (pictures.js leafage.twig).
//   want: the numbers of the shoots, parents before children; most: about how many triangles there are for them  -> a mesh like that of the leaves, and which were made (held)
export function ribbons(tree, S, want, cell, most) {
  const pos = [], nor = [], uvs = [], flex = [], look = [], idx = [], held = new Set(), sky = tree.canopy, long0 = (id) => { const A = tree.axes[id]; return A ? A.s[A.s.length - 1] : 0; }; let each = 0.16; for (let i = 0; i < 12; i++) { let sum = 0; for (const id of want) sum += Math.max(1, Math.min(6, Math.round(long0(id) / each))); if (sum * 2 <= most) break; each *= 1.25; }      // (each: how long a piece is. Many of them: longer pieces, and none left out)
  for (const id of want) {
    const A = tree.axes[id]; if (!A) continue; const n = A.s.length, long = A.s[n - 1], m = Math.min(n - 1, Math.max(1, Math.min(6, Math.round(long / each)))); held.add(id); let last = -1; const mid = ((n - 1) >> 1) * 3, O = sky ? sky.look(A.q[mid], A.q[mid + 1], A.q[mid + 2]) : [0, 1, 0, 1], T = norm([A.q[n * 3 - 3] - A.q[0], A.q[n * 3 - 2] - A.q[1], A.q[n * 3 - 1] - A.q[2]]); let x = cross(T, O); if (Math.hypot(x[0], x[1], x[2]) < 0.1) x = square(T); x = norm(x); const face = norm(cross(x, T)), nn = norm([face[0] + O[0] * 0.6, face[1] + O[1] * 0.6, face[2] + O[2] * 0.6]);
    for (let i = 0; i <= m; i++) { const d = i / m * long; let k = 0; while (k < n - 2 && A.s[k + 1] < d) k++; const u = clamp((d - A.s[k]) / (A.s[k + 1] - A.s[k] || 1e-9), 0, 1), g = (j) => lerp(A.q[k * 3 + j], A.q[k * 3 + 3 + j], u), w = Math.min(0.006, Math.max(0.0013, lerp(A.r[k], A.r[k + 1], u))) * (i === m ? 0.6 : 1), at = pos.length / 3; for (const e of [-1, 1]) { pos.push(g(0) + x[0] * w * e, g(1) + x[1] * w * e, g(2) + x[2] * w * e); nor.push(nn[0], nn[1], nn[2]); uvs.push(e < 0 ? cell[0] : cell[2], lerp(cell[3], cell[1], i / m)); flex.push(A.fx.p0, lerp(A.fx.w0[k], A.fx.w0[k + 1], u), A.fx.p1, lerp(A.fx.w1[k], A.fx.w1[k + 1], u)); look.push(O[3] * 0.9, 0.5, 0, 3); } if (last >= 0) idx.push(last, last + 1, at + 1, last, at + 1, at); last = at; }
  }
  return { position: new Float32Array(pos), normal: new Float32Array(nor), uv: new Float32Array(uvs), flex: new Float32Array(flex), look: new Float32Array(look), index: new Uint32Array(idx), count: pos.length / 3, triangles: idx.length / 3, held };
}
// two such meshes as one
export function both(a, b) { if (!b || !b.count) return a; if (!a || !a.count) return { ...b, cards: 0, of: 0 }; const cat = (x, y) => { const o = new x.constructor(x.length + y.length); o.set(x); o.set(y, x.length); return o; }; return { ...a, position: cat(a.position, b.position), normal: cat(a.normal, b.normal), uv: cat(a.uv, b.uv), flex: cat(a.flex, b.flex), look: cat(a.look, b.look), index: cat(a.index, b.index.map((i) => i + a.count)), count: a.count + b.count, triangles: a.triangles + b.triangles }; }

export function leaves(tree, S, L, o = {}) {
  if (!L) return null; const pos = [], nor = [], uvs = [], flex = [], look = [], idx = [], cells = o.cells || { a: [0, 0, 0.5, 0.5], b: [0.5, 0, 1, 0.5], mass: [0, 0.5, 0.5, 1] }, all = o.places || (o.places = L.card ? places(tree, S, L, o) : []), strips = tree.axes.filter((A) => A && A.tag === LEAF && A.s[A.s.length - 1] > 0.02);
  const sky = skyOf(tree, S, L, all);
  const share = clamp(o.share ?? 1, 0.004, 1), big = o.big ?? Math.pow(1 / share, 0.46), flat = !!o.flat, soft = flat ? 1 - (1 - (L.soft ?? 0.72)) * 0.55 : L.soft ?? 0.72, fold = (L.fold ?? 26) * Math.PI / 180, mass = o.mass && cells.mass ? cells.mass : null; let cards = 0;
  const vert = (x, y, z, n, u, v, fx, a, b, c, d) => { pos.push(x, y, z); nor.push(n[0], n[1], n[2]); uvs.push(u, v); flex.push(fx[0], fx[1], fx[2], fx[3]); look.push(a, b, c, d); return pos.length / 3 - 1; };
  for (const q of all) {
    if (q.rank >= share || (o.on && !o.on(q.a))) continue; cards++; const edge = o.fade ? smooth(0, o.fade, share - q.rank) : 1, k = q.own ? 1 : big * edge, w = q.w * k, h = q.h * k, mx = q.p[0] + q.d[0] * h * 0.5, my = q.p[1] + q.d[1] * h * 0.5, mz = q.p[2] + q.d[2] * h * 0.5, O = sky.look(mx, my, mz), out = [O[0], O[1], O[2]];
    // its face: outwards for the most part, never quite the same way twice; across: square to the way it reaches
    const want = q.face || norm([out[0] + (q.spin - 0.5) * 1.5, out[1] * 0.8 + 0.25 + (q.tone - 0.5) * 0.8, out[2] + (((q.spin * 7.3) % 1) - 0.5) * 1.5]); let n = norm([want[0] - q.d[0] * dot(want, q.d), want[1] - q.d[1] * dot(want, q.d), want[2] - q.d[2] * dot(want, q.d)]); if (!(Math.abs(dot(n, q.d)) < 0.2) || !Number.isFinite(n[0])) n = square(q.d); let x = norm(cross(q.d, n)); if (q.spin > 0.5 && !q.face) x = [-x[0], -x[1], -x[2]];
    const C = q.own ? cells.a : mass || (L.only ? cells[L.only] : q.cell ? cells.b : cells.a), flip = q.tone > 0.5, uL = flip ? C[2] : C[0], uR = flip ? C[0] : C[2], uM = (C[0] + C[2]) / 2, f = flat ? 0 : fold, cf = Math.cos(f), sf = Math.sin(f), sag = (L.droop ?? 0.10) * h, bend = (a, t) => norm([a[0] * (1 - soft) + out[0] * soft, a[1] * (1 - soft) + out[1] * soft + t * 0.12, a[2] * (1 - soft) + out[2] * soft]), id = q.own ? 0 : mass ? 2 : q.cell, base = O[3];      // (own: a leader's tip is one feather at every level: a spray would leave a gap under it)
    if (flat) { const nn = bend(n, 0), a = vert(q.p[0] - x[0] * w / 2, q.p[1] - x[1] * w / 2, q.p[2] - x[2] * w / 2, nn, uL, C[3], q.fx, base * 0.9, q.tone, 0, id), b = vert(q.p[0] + x[0] * w / 2, q.p[1] + x[1] * w / 2, q.p[2] + x[2] * w / 2, nn, uR, C[3], q.fx, base * 0.9, q.tone, 0, id), t = [q.p[0] + q.d[0] * h, q.p[1] + q.d[1] * h - sag, q.p[2] + q.d[2] * h], c = vert(t[0] + x[0] * w / 2, t[1] + x[1] * w / 2, t[2] + x[2] * w / 2, nn, uR, C[1], q.fx, base, q.tone, 1, id), d = vert(t[0] - x[0] * w / 2, t[1] - x[1] * w / 2, t[2] - x[2] * w / 2, nn, uL, C[1], q.fx, base, q.tone, 1, id); idx.push(a, b, c, a, c, d); continue; }
    // folded down its middle: the two halves lean back from its face
    const lx = [-x[0] * cf - n[0] * sf, -x[1] * cf - n[1] * sf, -x[2] * cf - n[2] * sf], rx = [x[0] * cf - n[0] * sf, x[1] * cf - n[1] * sf, x[2] * cf - n[2] * sf], nl = bend(norm([n[0] * cf - x[0] * sf, n[1] * cf - x[1] * sf, n[2] * cf - x[2] * sf]), 0), nr = bend(norm([n[0] * cf + x[0] * sf, n[1] * cf + x[1] * sf, n[2] * cf + x[2] * sf]), 0), nm = bend(n, 0), t = [q.p[0] + q.d[0] * h, q.p[1] + q.d[1] * h - sag, q.p[2] + q.d[2] * h];
    const a = vert(q.p[0] + lx[0] * w / 2, q.p[1] + lx[1] * w / 2, q.p[2] + lx[2] * w / 2, nl, uL, C[3], q.fx, base * 0.88, q.tone, 0.35, id), b = vert(q.p[0], q.p[1], q.p[2], nm, uM, C[3], q.fx, base * 0.8, q.tone, 0, id), c = vert(q.p[0] + rx[0] * w / 2, q.p[1] + rx[1] * w / 2, q.p[2] + rx[2] * w / 2, nr, uR, C[3], q.fx, base * 0.88, q.tone, 0.35, id), d = vert(t[0] + lx[0] * w / 2, t[1] + lx[1] * w / 2, t[2] + lx[2] * w / 2, nl, uL, C[1], q.fx, base, q.tone, 1, id), e = vert(t[0], t[1], t[2], nm, uM, C[1], q.fx, base, q.tone, 0.8, id), g = vert(t[0] + rx[0] * w / 2, t[1] + rx[1] * w / 2, t[2] + rx[2] * w / 2, nr, uR, C[1], q.fx, base, q.tone, 1, id);
    idx.push(a, b, e, a, e, d, b, c, g, b, g, e);
  }
  // ---- strips: one long leaf, or a string of them, laid along its own shoot
  for (const A of strips) {
    const R = stream(tree.seed, A.id, 91), rank = R(); if (rank >= (o.strips ?? share)) continue; cards++; const kind = A.leaf || {}, n = A.s.length, long = A.s[n - 1], step = o.coarse ?? 1, F = frames(A.q, kind.face || null), C = cells[kind.cell || (R() < 0.5 ? 'a' : 'b')], repeat = kind.repeat ? Math.max(1, Math.round(long / kind.repeat)) : 1, wide = (A.wide ?? kind.wide ?? 0.15) * Math.pow(A.f, 0.5) * (kind.grow ? 1 : 1) * (o.stripBig ?? 1), tone = R(), planes = kind.cross && !o.flat ? 2 : 1, f = (kind.fold ?? 0) * Math.PI / 180, rows = Math.max(1, Math.round((n - 1) / step)), down = !!kind.down, spin = kind.spin ? R() * TAU : 0;
    for (let pl = 0; pl < planes; pl++) for (let rep = 0; rep < repeat; rep++) {
      let last = null; const per = Math.max(1, Math.round(rows / repeat));
      for (let r = 0; r <= per; r++) {
        const s = (rep + r / per) / repeat * long; let k = 0; while (k < n - 2 && A.s[k + 1] < s) k++; const u = clamp((s - A.s[k]) / (A.s[k + 1] - A.s[k] || 1e-9), 0, 1), g = (T, i) => lerp(T[k * 3 + i], T[k * 3 + 3 + i], u), p = [g(A.q, 0), g(A.q, 1), g(A.q, 2)], t = norm([g(F.t, 0), g(F.t, 1), g(F.t, 2)]); let x = norm([g(F.v, 0), g(F.v, 1), g(F.v, 2)]); if (spin || pl) x = turn(x, t, spin + pl * Math.PI / 2); const nn = norm(cross(x, t)), O = sky.look(p[0], p[1], p[2]), sf = kind.soft ?? soft * 0.7, q = norm([nn[0] * (1 - sf) + O[0] * sf, nn[1] * (1 - sf) + O[1] * sf, nn[2] * (1 - sf) + O[2] * sf]), v = down ? lerp(C[1], C[3], r / per) : lerp(C[3], C[1], r / per), w = wide * (kind.taper ? 1 - kind.taper * s / long : 1), fx = [A.fx.p0, lerp(A.fx.w0[k], A.fx.w0[k + 1], u), A.fx.p1, lerp(A.fx.w1[k], A.fx.w1[k + 1], u)], id = kind.cell === 'mass' ? 2 : 0, far = s / long, cf = Math.cos(f), sn = Math.sin(f);
        const e = f ? [vert(p[0] - (x[0] * cf + nn[0] * -sn) * w / 2, p[1] - (x[1] * cf + nn[1] * -sn) * w / 2, p[2] - (x[2] * cf + nn[2] * -sn) * w / 2, q, C[0], v, fx, O[3], tone, far, id), vert(p[0], p[1], p[2], q, (C[0] + C[2]) / 2, v, fx, O[3], tone, far, id), vert(p[0] + (x[0] * cf + nn[0] * sn) * w / 2, p[1] + (x[1] * cf + nn[1] * sn) * w / 2, p[2] + (x[2] * cf + nn[2] * sn) * w / 2, q, C[2], v, fx, O[3], tone, far, id)] : [vert(p[0] - x[0] * w / 2, p[1] - x[1] * w / 2, p[2] - x[2] * w / 2, q, C[0], v, fx, O[3], tone, far, id), vert(p[0] + x[0] * w / 2, p[1] + x[1] * w / 2, p[2] + x[2] * w / 2, q, C[2], v, fx, O[3], tone, far, id)];
        if (last) for (let i = 0; i + 1 < e.length; i++) idx.push(last[i], last[i + 1], e[i + 1], last[i], e[i + 1], e[i]); last = e;
      }
    }
  }
  return { position: new Float32Array(pos), normal: new Float32Array(nor), uv: new Float32Array(uvs), flex: new Float32Array(flex), look: new Float32Array(look), index: new Uint32Array(idx), count: pos.length / 3, triangles: idx.length / 3, cards, of: all.length + strips.length };
}
export { places, lumps };

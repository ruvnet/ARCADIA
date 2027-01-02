// Where the water goes. Rivers in a land without an end, worked out on the spot: nobody need know the whole of a river to know that it passes here.
//
// The land is strewn with points, one to a square of D metres. The water of each goes to the lowest of its eight neighbours; where none is lower there is a
// way over the rim to the nearest lower point, two or three squares off, and mostly a lake; where there is none of those either, the water stays. That is asked of
// a few points only, so it is the same whoever asks and from wherever. How much water there is at a point is its own rain
// and that of all the points that run to it, and of those that run to them: uphill always, so it comes to an end at the watershed. Two ways never
// cross (of four points round a square the lowest is the one that two of them would choose). (Rivers first and the land drawn up to them: after Génevaux et al.,
// "Terrain generation using procedural models based on hydrology", 2013. That one plans a whole island at once; this one never sees more than a few valleys)
//
//   const W = createDrain({ seed, D, ground(x, z), rain(x, z), from, broad, lakes })
//     ground: how high the land lies before there is any water, metres (below 0: sea)      from: how much water makes a stream      broad: how wide they are      lakes: how often one widens into a lake, 0..1
//   W.near(x, z, out) -> out { e: metres to the nearest stream's bank (below 0 in it), w: half its width, y: its level there, level: the level of the streams about, by how near they are, dx, dz: which way it runs, fall: metres a metre, flow,
//                              dry: metres to the nearest way water takes at all, with or without a stream     lake: below 1 in a lake, ly: its level, lr: its radius }
//   W.node(i, j) -> { x, z, y, to, flow, lake }      W.runs(x0, z0, x1, z1) -> streams in a square: [{ pts: [x, z, level, half width, ...] }]      W.lakes(x0, z0, x1, z1)
import { roll, kept, clamp, sm, lerp } from './sums.js';
import { atLake } from './afloat.js';

const AT = [[1, 0], [0, 1], [-1, 0], [0, -1], [1, 1], [-1, 1], [-1, -1], [1, -1]], BITS = 8, OVER = [2, 3].map((r) => { const out = []; for (let b = -r; b <= r; b++) for (let a = -r; a <= r; a++) if (Math.max(Math.abs(a), Math.abs(b)) === r) out.push([a, b]); return out; });
export function createDrain(o) {
  const { seed, D, ground } = o, rain = o.rain || (() => 1), from = o.from ?? 4, broad = o.broad ?? 1, often = o.lakes ?? 0.3, SEA = -2.5;
  const node = kept(60000, (i, j) => { const x = (i + 0.5 + (roll(seed, i, j, 1) - 0.5) * 0.66) * D, z = (j + 0.5 + (roll(seed, i, j, 2) - 0.5) * 0.66) * D, y = ground(x, z) + (roll(seed, i, j, 3) - 0.5) * 0.9; return { i, j, x, z, y, to: undefined, flow: -1, runs: null, lake: undefined, sea: y < SEA }; });
  const to = (n) => { if (n.to !== undefined) return n.to; let best = null; n.hole = false; if (!n.sea) { for (const [a, b] of AT) { const m = node(n.i + a, n.j + b); if (m.y < n.y && (!best || m.y < best.y)) best = m; } if (!best) { n.hole = true; for (const ring of OVER) { for (const [a, b] of ring) { const m = node(n.i + a, n.j + b); if (m.y < n.y && (!best || m.y < best.y) && Math.max(ground(n.x + (m.x - n.x) * 0.33, n.z + (m.z - n.z) * 0.33), ground(n.x + (m.x - n.x) * 0.66, n.z + (m.z - n.z) * 0.66)) < n.y + 16) best = m; } if (best) break; } } } return (n.to = best); };
  const ups = (n) => { const out = []; for (const [a, b] of AT) { const m = node(n.i + a, n.j + b); if (m.y > n.y && !m.sea && to(m) === n) out.push(m); } for (const ring of OVER) for (const [a, b] of ring) { const m = node(n.i + a, n.j + b); if (m.y > n.y && !m.sea && to(m) === n && m.hole) out.push(m); } return out; };
  const flow = (n) => { if (n.flow >= 0) return n.flow; let f = Math.max(0, rain(n.x, n.z)); n.flow = f; if (!n.sea) for (const m of ups(n)) f += flow(m); return (n.flow = f); };
  const half = (f) => clamp(0.62 * broad * Math.pow(f, 0.62), 0.55, 30);
  // a lake where nothing is lower, and here and there on the way of a stream
  // (never two side by side: of neighbours that would both have one, the larger has it)
  const wish = (n) => { if (n.wish !== undefined) return n.wish; n.wish = 0; if (n.sea || n.y < 1.2) return 0; const f = flow(n), pit = !to(n), r = roll(seed, n.i, n.j, 5); if (pit ? f < 1.5 || often <= 0 : n.hole ? f < from || r > 0.25 + often : f < from * 1.5 || r > often * 0.30 || n.y - to(n).y > D * 0.16) return 0; const q = D * 0.3; let lo = 1e9, hi = -1e9; for (const [a, b] of AT) { const y = ground(n.x + a * q, n.z + b * q); lo = Math.min(lo, y); hi = Math.max(hi, y); } if (hi - lo > D * 0.14) return 0; return (n.wish = 0.01 + roll(seed, n.i, n.j, 6)); };
  const lakeAt = (n) => { if (n.lake !== undefined) return n.lake; n.lake = null; const mine = wish(n); if (!mine) return null; for (let b = -2; b <= 2; b++) for (let a = -2; a <= 2; a++) { if (!a && !b) continue; const m = node(n.i + a, n.j + b); if (wish(m) > mine && Math.hypot(m.x - n.x, m.z - n.z) < D * 1.25) return null; } const pit = !to(n), long = 0.72 + 0.5 * roll(seed, n.i, n.j, 8); let R = D * (0.17 + 0.27 * roll(seed, n.i, n.j, 6) * (0.5 + often)) * (pit ? 1.12 : 1);
    // (and clear of the streams that only pass by: they run at heights of their own)
    for (let b = -2; b <= 2; b++) for (let a = -2; a <= 2; a++) { const m = node(n.i + a, n.j + b), t = to(m); if (m === n || !t || t === n || flow(m) < from) continue; const ux = t.x - m.x, uz = t.z - m.z, q = clamp(((n.x - m.x) * ux + (n.z - m.z) * uz) / (ux * ux + uz * uz || 1), 0, 1), d = Math.hypot(n.x - m.x - ux * q, n.z - m.z - uz * q) - half(flow(m)) - 6; R = Math.min(R, d / Math.max(1.12, long) * 0.86); } if (R < D * 0.1) return null;
    return (n.lake = { x: n.x, z: n.z, y: n.y - 0.5, r: R, turn: roll(seed, n.i, n.j, 7) * 6.283, long, pit }); };
  // (how far into a lake a place is: below 1 in it)
  const into = (K, x, z) => { const a = x - K.x, b = z - K.z, c = Math.cos(K.turn), s = Math.sin(K.turn); return Math.hypot((a * c + b * s) / (K.r * 1.12), (b * c - a * s) / (K.r * K.long)); };
  // the middle of the way from a to b, and how high the water is there: as high as the lake, where it lies in one
  const half2 = (a, b) => { const m = mid(a, b), K = lakeAt(a), L = lakeAt(b); if (K) m.y = into(K, m.x, m.z) < 1.12 ? K.y : Math.min(m.y, K.y); if (L) m.y = into(L, m.x, m.z) < 1.12 ? L.y : Math.max(m.y, L.y); return m; };
  const mid = (a, b) => { const x = (a.x + b.x) / 2, z = (a.z + b.z) / 2; return { x, z, y: clamp(Math.min((a.y + b.y) / 2, ground(x, z) - 0.6), b.y, a.y) }; };
  // what runs through a point: from the middle of each way in, round the point, to the middle of the way out. So all joins are smooth and two waters meet side by side
  const runsOf = (n) => {
    if (n.runs) return n.runs; const out = [], t = to(n), f = flow(n), L = lakeAt(n); if (n.sea) return (n.runs = out); const J = t ? lakeAt(t) : null, end = t ? half2(n, t) : { x: n.x, z: n.z, y: n.y }, ins = ups(n), yn = L ? L.y : n.y;
    const lay = (a, fa, K) => {
      const P = new Float64Array((BITS + 1) * 4), straight = !a, A = a || { x: n.x, z: n.z, y: n.y }, wa = a ? half(fa) : 0.4, wb = half(f); let y = A.y;
      for (let k = 0; k <= BITS; k++) { const s = k / BITS, u = 1 - s, x = straight || !t ? lerp(A.x, end.x, s) : u * u * A.x + 2 * u * s * n.x + s * s * end.x, z = straight || !t ? lerp(A.z, end.z, s) : u * u * A.z + 2 * u * s * n.z + s * s * end.z; let l = k === 0 ? A.y : k === BITS ? (t ? end.y : yn) : Math.min(y, Math.max(end.y, ground(x, z) - 0.6)); if (L && k > 0) { if (into(L, x, z) < 1.12) l = s < 0.5 || !t ? Math.max(L.y, Math.min(l, L.y + 0.05)) : L.y; } if (K && l < K.y && into(K, x, z) < 1.12) l = K.y; if (J && l > J.y && into(J, x, z) < 1.12) l = J.y; y = Math.min(y, l); P[k * 4] = x; P[k * 4 + 1] = z; P[k * 4 + 2] = y; P[k * 4 + 3] = lerp(wa, wb, s); } return P; };
    const wet = (v) => v >= from; let any = false; for (const u of ins) { const fu = flow(u), a = half2(u, n), K = lakeAt(u); out.push({ pts: lay(a, fu, K), flow: fu, wet: wet(fu) });      // (out of a lake it leaves at the lake's level, and does not fall before it is out of it)
      if (wet(fu)) any = true; }
    if (t && !any && (wet(f) || !ins.length)) out.push({ pts: lay(null, f), flow: f, wet: wet(f) }); if (t?.sea) { const P = new Float64Array(8); P.set([end.x, end.z, end.y, half(f), t.x, t.z, Math.min(end.y, 0), half(f) * 1.7]); out.push({ pts: P, flow: f, wet: wet(f) }); } return (n.runs = out);
  };
  // what lies about a square of the lookup: pieces of streams (and of dry ways) near enough to matter, and lakes
  const C = D / 2, FAR = D * 0.75, cell = kept(20000, (ci, cj) => {
    const x = (ci + 0.5) * C, z = (cj + 0.5) * C, S = [], lakes = [], i0 = Math.floor((x - FAR - D * 1.5) / D), i1 = Math.floor((x + FAR + D * 1.5) / D), j0 = Math.floor((z - FAR - D * 1.5) / D), j1 = Math.floor((z + FAR + D * 1.5) / D), lim = FAR + C * 0.71;
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const n = node(i, j), L = lakeAt(n); if (L && Math.hypot(n.x - x, n.z - z) < L.r * 1.9 + C) lakes.push(L); for (const r of runsOf(n)) { const P = r.pts; for (let k = 0; k + 7 < P.length; k += 4) { const ax = P[k], az = P[k + 1], bx = P[k + 4] - ax, bz = P[k + 5] - az, q = clamp(((x - ax) * bx + (z - az) * bz) / (bx * bx + bz * bz || 1), 0, 1); if (Math.hypot(x - ax - bx * q, z - az - bz * q) < lim) S.push(ax, az, bx, bz, P[k + 2], P[k + 6] - P[k + 2], P[k + 3], P[k + 7] - P[k + 3], r.wet ? r.flow : -1, Math.hypot(bx, bz)); } } }
    return { S: Float64Array.from(S), lakes };
  });
  const W = { D, node, to, flow, ups, lakeAt, half };
  W.near = (x, z, out) => {
    const { S, lakes } = cell(Math.floor(x / C), Math.floor(z / C)); let best = 1e9, dry = FAR, sw = 0, sy = 0; out.e = 1e9; out.w = 0; out.y = 0; out.flow = 0; out.fall = 0; out.dx = out.dz = 0; out.lake = 9; out.ly = 0; out.lr = 0;
    for (let k = 0; k < S.length; k += 10) { const px = x - S[k], pz = z - S[k + 1], bx = S[k + 2], bz = S[k + 3], l = S[k + 9], t = clamp((px * bx + pz * bz) / (l * l || 1), 0, 1), d = Math.hypot(px - bx * t, pz - bz * t); if (d < dry) dry = d; if (S[k + 8] < 0) continue; const w = S[k + 6] + S[k + 7] * t, e = d - w, y = S[k + 4] + S[k + 5] * t, g = 1 / (Math.max(e, 0) + 0.6), q = g * g * g * g * Math.max(0, 1 - d / FAR) ** 2; sw += q; sy += q * y; if (e < best) { best = e; out.e = e; out.w = w; out.y = y; out.flow = S[k + 8]; out.fall = -S[k + 5] / (l || 1); out.dx = bx / (l || 1); out.dz = bz / (l || 1); } }
    out.level = sw ? sy / sw : 0; out.dry = dry;
    for (const L of lakes) { const a = x - L.x, b = z - L.z, c = Math.cos(L.turn), s = Math.sin(L.turn), q = Math.hypot((a * c + b * s) / (L.r * 1.12), (b * c - a * s) / (L.r * L.long)); if (q < out.lake) { out.lake = q; out.ly = L.y; out.lr = L.r; } }
    // (what comes to a lake, or leaves it, is at the lake's own level by the time it is there)
    if (sw && out.lake < 1.45) { const k = atLake(out.lake); out.y = lerp(out.y, out.ly, k); out.level = lerp(out.level, out.ly, k); } return out;
  };
  const each = (x0, z0, x1, z1, f) => { for (let j = Math.floor(z0 / D) - 1; j <= Math.floor(z1 / D) + 1; j++) for (let i = Math.floor(x0 / D) - 1; i <= Math.floor(x1 / D) + 1; i++) f(node(i, j)); };
  W.runs = (x0, z0, x1, z1) => { const out = []; each(x0, z0, x1, z1, (n) => { for (const r of runsOf(n)) if (r.wet) out.push(r); }); return out; };
  W.lakes = (x0, z0, x1, z1) => { const out = []; each(x0 - D, z0 - D, x1 + D, z1 + D, (n) => { const L = lakeAt(n); if (L && L.x + L.r * 1.5 > x0 && L.x - L.r * 1.5 < x1 && L.z + L.r * 1.5 > z0 && L.z - L.r * 1.5 < z1) out.push(L); }); return out; };
  return W;
}

// A street or a hamlet as one thing: lots along a line that was drawn, a house on each, a way between them, all fitted to the slope.
//
// Rules are data here as well ("arcadia.town/1"): which houses, how often, how wide, how near each other, what the way is made of.
//   { schema, id, name, about, settings: { line: { t: 'line', d: [[x, z], ...] }, ... },
//     lots: [[weight, 'townhouse', { width: [a, b], depth: [a, b], storeys: [a, b], manner: ['old', 'white'] }], ...],
//     way: { of: 'stone #8f8b80', kind: 'flags' | 'earth' | 'setts' | 'none', wide: 4.2 }, gap: [a, b], back: [a, b], end: 'gate' | null }
//
// A street has a small pool of designs and gives them out by turns, so forty houses are a dozen meshes. A lot is as long as its house is wide,
// measured along the front and not along the middle of the way, so houses meet at a bend and do not cross. Where the ground falls, each lot has a
// plinth of its own at the height of its highest corner, with steps down to the way; ground too steep for a house is left open.
import { rng, clamp, lerp, vnoise } from '../math.js';
import { Solid, HIDE, point, mul, at, turned } from './solid.js';
import { finish, shade } from './stuff.js';
import { NOWHERE } from './grammar.js';
import { raise, airOf, airAt } from './raise.js';
import { HOUSES } from './houses.js';

export const TOWN = 'town:', TOWN_SCHEMA = 'arcadia.town/1';
const mixed = (a, b) => (Math.imul((a | 0) + 1, 0x9E3779B1) ^ Math.imul((b | 0) + 7, 0x85EBCA6B)) >>> 0;

// ------------------------------------------------------------------------------------------------ the line, made smooth
// A curve through the points that were drawn (Catmull and Rom's), as places half a metre apart: { x, z, tx, tz, s }
export function smooth(line, step = 0.5) {
  const P = line.map((p) => [+p[0], +p[1]]).filter((p, i, a) => !i || Math.hypot(p[0] - a[i - 1][0], p[1] - a[i - 1][1]) > 0.05); if (P.length < 2) return []; const raw = [], n = P.length, get = (i) => (i < 0 ? [2 * P[0][0] - P[1][0], 2 * P[0][1] - P[1][1]] : i >= n ? [2 * P[n - 1][0] - P[n - 2][0], 2 * P[n - 1][1] - P[n - 2][1]] : P[i]);
  for (let i = 0; i < n - 1; i++) { const a = get(i - 1), b = get(i), c = get(i + 1), d = get(i + 2), len = Math.hypot(c[0] - b[0], c[1] - b[1]), m = Math.max(2, Math.ceil(len / 0.25)), k = 0.42; for (let j = 0; j < m; j++) { const t = j / m, t2 = t * t, t3 = t2 * t, h0 = 2 * t3 - 3 * t2 + 1, h1 = t3 - 2 * t2 + t, h2 = -2 * t3 + 3 * t2, h3 = t3 - t2, f = (q) => h0 * b[q] + h1 * k * (c[q] - a[q]) + h2 * c[q] + h3 * k * (d[q] - b[q]); raw.push([f(0), f(1)]); } } raw.push(P[n - 1]);
  const out = []; let s = 0, next = 0, L = 0; for (let i = 1; i < raw.length; i++) L += Math.hypot(raw[i][0] - raw[i - 1][0], raw[i][1] - raw[i - 1][1]); const N = Math.max(1, Math.round(L / step)), d = L / N;
  for (let i = 1; i < raw.length; i++) { const a = raw[i - 1], b = raw[i], l = Math.hypot(b[0] - a[0], b[1] - a[1]); while (next <= s + l + 1e-9 && out.length <= N) { const t = l ? (next - s) / l : 0; out.push({ x: lerp(a[0], b[0], t), z: lerp(a[1], b[1], t), s: next }); next += d; } s += l; } if (out.length <= N) out.push({ x: P[n - 1][0], z: P[n - 1][1], s: L });
  for (let i = 0; i < out.length; i++) { const a = out[Math.max(0, i - 2)], b = out[Math.min(out.length - 1, i + 2)], l = Math.hypot(b.x - a.x, b.z - a.z) || 1; out[i].tx = (b.x - a.x) / l; out[i].tz = (b.z - a.z) / l; } return out;
}
const along = (C, s) => { const L = C[C.length - 1].s, k = clamp(s / L, 0, 1) * (C.length - 1), i = Math.min(C.length - 2, Math.floor(k)), t = k - i, a = C[i], b = C[i + 1]; return { x: lerp(a.x, b.x, t), z: lerp(a.z, b.z, t), tx: lerp(a.tx, b.tx, t), tz: lerp(a.tz, b.tz, t), s }; };

// do two rectangles on the ground cross? { x, z, w, d, c, s }: middle, size, and the cosine and sine of its turn
const corners = (r, g = 0) => { const a = r.w / 2 + g, b = r.d / 2 + g; return [[-a, -b], [a, -b], [a, b], [-a, b]].map(([x, z]) => [r.x + r.c * x + r.s * z, r.z - r.s * x + r.c * z]); };
export function crosses(p, q, g = 0) { if (Math.hypot(p.x - q.x, p.z - q.z) > (Math.hypot(p.w, p.d) + Math.hypot(q.w, q.d)) / 2 + g) return false; const A = corners(p, g / 2), B = corners(q, g / 2); for (const r of [p, q]) for (const [ax, az] of [[r.c, -r.s], [r.s, r.c]]) { let a0 = 1e9, a1 = -1e9, b0 = 1e9, b1 = -1e9; for (const [x, z] of A) { const v = x * ax + z * az; a0 = Math.min(a0, v); a1 = Math.max(a1, v); } for (const [x, z] of B) { const v = x * ax + z * az; b0 = Math.min(b0, v); b1 = Math.max(b1, v); } if (a1 <= b0 + 1e-4 || b1 <= a0 + 1e-4) return false; } return true; }

// What of a house stands on the ground outside its own walls (a veranda, steps, a ramp, a well's flagstones): how far it reaches at each side. pole: how far
// out an awning stands on its poles.
export function apron(b) {
  if (b.apron) return b.apron; const W = b.lot[0] / 2, D = b.lot[2] / 2, o = { f: 0, b: 0, l: 0, r: 0, pole: 0, stones: [] };
  for (const p of b.parts) { if (['roof', 'mould', 'curtain'].includes(p.part)) continue; const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (let c = 0; c < 8; c++) { const q = point(p.m, c & 1 ? p.s[0] : 0, c & 2 ? p.s[1] : 0, c & 4 ? p.s[2] : 0); for (let i = 0; i < 3; i++) { lo[i] = Math.min(lo[i], q[i]); hi[i] = Math.max(hi[i], q[i]); } } if (p.part === 'awning') { o.pole = Math.max(o.pole, hi[2] - D); continue; } if (p.part === 'flatstone') { if (lo[2] > D - 0.2) o.stones.push([lo[0], hi[0], hi[2]]); continue; } if (lo[1] > 0.06) continue; o.f = Math.max(o.f, hi[2] - D); o.b = Math.max(o.b, -D - lo[2]); o.r = Math.max(o.r, hi[0] - W); o.l = Math.max(o.l, -W - lo[0]); }
  for (const k of ['f', 'b', 'l', 'r']) if (o[k] < 0.125) o[k] = 0; return b.apron = o;
}
// ------------------------------------------------------------------------------------------------ the plan: who stands where
const span = (R, v) => (Array.isArray(v) ? (typeof v[0] === 'number' ? lerp(v[0], v[1], R()) : v[Math.floor(R() * v.length)]) : v);
// the ground a house takes with all that stands about it; more: a margin all round
const room = (r, a, more = 0) => { const dx = (a.r - a.l) / 2, dz = (a.f - a.b) / 2; return { x: r.x + r.c * dx + r.s * dz, z: r.z - r.s * dx + r.c * dz, w: r.w + a.l + a.r + 2 * more, d: r.d + a.f + a.b + 2 * more, c: r.c, s: r.s }; };
const plans = new Map();
export function planTown(T, p, sets = HOUSES) {
  const key = T.id + JSON.stringify(p), had = plans.get(key); if (had) return had; const C = smooth(p.line), way = T.way?.kind === 'none' ? 0.5 : p.way ?? T.way?.wide ?? 4, seed = p.seed | 0, out = { C, way, houses: [], designs: [], L: C.length ? C[C.length - 1].s : 0 };
  if (C.length > 1) {
    // the pool
    const total = T.lots.reduce((s, l) => s + l[0], 0), n = clamp(p.designs ?? 8, 1, 24); for (let k = 0; k < n; k++) { const R = rng(mixed(seed, k * 13 + 5)); let r = (k + R()) / n * total, l = T.lots[0]; for (const q of T.lots) { if (r < q[0]) { l = q; break; } r -= q[0]; } const doc = sets[l[1]]; if (!doc) continue; const q = { seed: (seed * 37 + k * 101) % 9973 }; for (const [name, f] of Object.entries(doc.settings)) { let v = l[2]?.[name] !== undefined ? span(R, l[2][name]) : f.d; if (name === 'seed') continue; if (name === 'wear' || name === 'lit') v = p[name] ?? f.d; if (f.t === 'int') v = Math.round(v); if (f.t === 'num') v = +v.toFixed(3); q[name] = v; } if (p.manner && p.manner !== 'mixed' && doc.manners[p.manner]) q.manner = p.manner; const B = raise(doc, q, NOWHERE, l[1]); out.designs.push({ set: l[1], params: q, w: B.lot[0], d: B.lot[2], h: B.size[1], a: apron(B) }); }
    const most = p.houses ?? 60, both = p.sides !== 'left' && p.sides !== 'right', set = [];
    for (const side of both ? [1, -1] : [p.sides === 'left' ? 1 : -1]) {
      const from = set.length, share = both ? (side > 0 ? Math.ceil(most / 2) : most - Math.min(from, Math.ceil(most / 2))) : most, R = rng(mixed(seed, side + 400)), off = way / 2 + (T.verge ?? 0.45), Q = (s) => { const c = along(C, s); return [c.x + c.tz * side * off, c.z - c.tx * side * off]; }; let s = 0.2 + R() * 0.8, last = -1, tries = 0;
      while (s < out.L && set.length - from < share && out.designs.length && tries < 4000) {
        let k = Math.floor(R() * out.designs.length); if (k === last && out.designs.length > 1) k = (k + 1 + Math.floor(R() * (out.designs.length - 1))) % out.designs.length; const gap = span(R, T.gap || [0.2, 0.4]) * (p.apart ?? 1), back = span(R, T.back || [0, 0.4]); let done = false;
        for (let a = 0; a < out.designs.length && !done; a++) {      // (the one drawn by lot, or the next that still fits before the end)
          const g = out.designs[(k + a) % out.designs.length], [x0, z0] = Q(s), verge = T.verge ?? 0.45, set2 = back + Math.max(0, g.a.f + 0.12 - verge, g.a.pole - verge - 0.75);      // (steps stay off the way, and an awning's poles near its edge)
          let e = s + g.w * 0.8; while (e < out.L && Math.hypot(Q(e)[0] - x0, Q(e)[1] - z0) < g.w) e += 0.05; if (e >= out.L) { tries++; continue; }
          const [x1, z1] = Q(e), l = Math.hypot(x1 - x0, z1 - z0), ux = (x1 - x0) / l, uz = (z1 - z0) / l, fx = -uz * side, fz = ux * side, yaw = Math.atan2(fx, fz), r = { x: (x0 + x1) / 2 - fx * (g.d / 2 + set2), z: (z0 + z1) / 2 - fz * (g.d / 2 + set2), w: g.w, d: g.d, c: Math.cos(yaw), s: Math.sin(yaw), yaw, side, k: (k + a) % out.designs.length, at: s, to: e, h: g.h, out: verge + set2 - g.a.f - 0.12 }; r.all = room(r, g.a);
          if (set.some((q) => crosses(q.all, r.all, 0.06)) || C.some((c) => { const dx = c.x - r.x, dz = c.z - r.z, lx = r.c * dx - r.s * dz, lz = r.s * dx + r.c * dz; return Math.abs(lx) < r.w / 2 + 0.2 && Math.abs(lz) < r.d / 2 + way / 2 - 0.05; })) { tries++; continue; }
          set.push(r); last = r.k; s = e + gap; done = true;
        }
        if (!done) { s += 0.5; tries++; }
      }
    }
    out.houses = set;
  }
  plans.set(key, out); if (plans.size > 40) plans.delete(plans.keys().next().value); return out;
}
// the ground it covers, as small rectangles in its own frame: [x, z, half width, half depth, cos, sin]: grass keeps off them, and so does whoever plants
export function townRects(T, p) { const P = planTown(T, p), out = P.houses.map((r) => [r.all.x, r.all.z, r.all.w / 2 + 0.3, r.all.d / 2 + 0.3, r.c, r.s]); if (P.C.length > 1 && T.way?.kind !== 'none') for (let i = 0; i < P.C.length - 1; i += 6) { const a = P.C[i], b = P.C[Math.min(P.C.length - 1, i + 6)], l = Math.hypot(b.x - a.x, b.z - a.z); out.push([(a.x + b.x) / 2, (a.z + b.z) / 2, l / 2 + 0.4, P.way / 2 + 0.15, (b.x - a.x) / l, -(b.z - a.z) / l]); } return out; }

// The ground as it is drawn and stood on: level triangles between the corners of terrain.js's grid, a few centimetres off the true height where the land
// is round. What lies flat on it is laid on this, or the grass would come through.
export const drawnAt = (T, x, z) => { const n = T.cells, c = T.size / n, u = (x + T.half) / c, v = (z + T.half) / c, i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, h = T.gridHeight; if (!h || i < 0 || j < 0 || i >= n || j >= n) return T.heightAt(x, z); return a + b < 1 ? h(i, j) * (1 - a - b) + h(i + 1, j) * a + h(i, j + 1) * b : h(i + 1, j + 1) * (a + b - 1) + h(i + 1, j) * (1 - b) + h(i, j + 1) * (1 - a); };

// ------------------------------------------------------------------------------------------------ steps up to a door
// From the plinth's edge straight out, the top one deep enough for the stone before the door; or, where that would stand in the way, along the front
// with a landing before the door, as in any old street on a hill. x, wide: the door. Local frame: z runs down the flight, x across it.
//   -> { m, w, land, run, n, hd: from the door's height to the ground at its foot, deep: to the lowest ground under it } or null where it is level
function flight(x, wide, { r, A, m, y, H, poles, mine }) {
  const zz = r.d / 2 + A.f + 0.12, stone = Math.max(0, ...A.stones.map((q) => (q[0] < x + 0.4 && q[1] > x - 0.4 ? q[2] - zz + 0.03 : 0))), all = [];
  for (const way of [0, 1, -1]) {
    let xa = x - Math.min(1.7, wide + 0.5) / 2, xb = 2 * x - xa; if (!way) for (const p of poles) if (p[2] > zz - 0.05) { if (p[0] > x) xb = Math.min(xb, Math.max(x + wide / 2, p[0] - 0.06)); else xa = Math.max(xa, Math.min(x - wide / 2, p[0] + 0.06)); }
    const w = way ? Math.max(0.95, stone) : xb - xa, land = way ? Math.max(1, wide + 0.2) : Math.max(0.44, stone), f = way > 0 ? [0, 0, -1, 0, 1, 0, 1, 0, 0, x - land / 2, 0, zz + w] : way ? [0, 0, 1, 0, 1, 0, -1, 0, 0, x + land / 2, 0, zz] : [1, 0, 0, 0, 1, 0, 0, 0, 1, xa, 0, zz], F = mul(m, f), fall = (...zs) => Math.max(...zs.flatMap((z) => [0, w / 2, w].map((u) => { const q = point(F, u, 0, z); return y - H(q[0], q[2]); })));
    let n = 1, run = land, hd = fall(0, land); if (!way && hd < 0.05) return null; for (let i = 0; i < 4; i++) { n = Math.max(1, Math.ceil(hd / 0.17)); run = land + (n - 1) * 0.29; hd = Math.max(0.05, way ? fall(run) : fall(0, run)); }
    const o = { m: f, w, land, run, n, hd, deep: Math.max(hd, fall(0, run * 0.25, run * 0.5, run * 0.75, run)), x0: way < 0 ? x + land / 2 - run : way ? x - land / 2 : xa, z0: zz, x1: way < 0 ? x + land / 2 : way ? x - land / 2 + run : xb, z1: zz + (way ? w : run) }; if (!way && (n < 3 || run < r.out + 0.3)) return o;
    o.no = way && (o.x0 < -r.w / 2 - A.l - 0.12 || o.x1 > r.w / 2 + A.r + 0.12 || poles.some((p) => p[0] > o.x0 - 0.05 && p[0] < o.x1 + 0.05 && p[2] > zz && p[2] < o.z1 + 0.05) || mine.some((q) => q.x0 < o.x1 && q.x1 > o.x0 && q.z0 < o.z1 && q.z1 > o.z0)); all.push(o);
  }
  return all.slice(1).filter((o) => !o.no).sort((a, b) => a.n - b.n)[0] || all[0];
}

// ------------------------------------------------------------------------------------------------ the street itself
// quick: only who stands where and what is bumped into, for whoever reads the world; nothing is cut
export function raiseTown(T, p, site = NOWHERE, quick = false) {
  const P = planTown(T, p), H = site.heightAt, G = site.standAt || H, houses = [], S = new Solid({ level: 1, fine: 1, salt: p.seed || 0 }), solids = [], marks = [], feet = [], gaps = [], stone = finish(T.plinth || 'stone #8b877c');
  for (const r of P.houses) {
    const g = P.designs[r.k], A = g.a, F = mul(at(r.x, 0, r.z), turned(1, r.yaw)), E = room(r, A, 0.12), hs = []; for (let i = 0; i <= 4; i++) for (let j = 0; j <= 4; j++) { const u = (i / 4 - 0.5) * E.w, v = (j / 4 - 0.5) * E.d; const x = E.x + E.c * u + E.s * v, z = E.z - E.s * u + E.c * v; hs.push(H(x, z)); if (G !== H) hs.push(G(x, z)); } const top = Math.max(...hs), low = Math.min(...hs); if (top - low > (T.steep ?? 2.4) || (site.water != null && low < site.water + 0.15)) continue;
    // what stands close on either side, told in round numbers, so that houses of one design stay one design
    const near = (sx) => P.houses.some((q) => { if (q === r) return false; const a = point(F, sx * (r.w / 2 + 0.75), 0, r.d * 0.2), dx = a[0] - q.x, dz = a[2] - q.z; return Math.abs(q.c * dx - q.s * dz) < q.w / 2 + 0.3 && Math.abs(q.s * dx + q.c * dz) < q.d / 2 + 0.3; }), box = (sx) => ({ x0: sx < 0 ? -r.w / 2 - 6 : r.w / 2 + 0.3, x1: sx < 0 ? -r.w / 2 - 0.3 : r.w / 2 + 6, z0: -r.d / 2, z1: r.d / 2, h: 5 }), nb = [-1, 1].filter(near).map(box);
    const b = raise(HOUSES[g.set], g.params, nb.length ? { ...NOWHERE, neighbours: nb } : NOWHERE, g.set), y = top + 0.02, m = mul(at(r.x, y, r.z), turned(1, r.yaw)); const raised = y - low > 0.05; houses.push({ b, m, set: g.set, y, edge: raised ? { front: A.f + 0.12, back: A.b + 0.12, right: A.r + 0.12, left: A.l + 0.12 } : null });
    const add = (box2) => solids.push(box2); if (!p.bare) { for (const c of b.collider.parts || [b.collider]) add(turn(c, m)); for (const k of b.marks) marks.push({ ...k, m: mul(m, k.m) }); }
    if (raised) {
      const d = y - low + 0.18, x0 = -r.w / 2 - A.l - 0.12, x1 = r.w / 2 + A.r + 0.12, z0 = -r.d / 2 - A.b - 0.12, z1 = r.d / 2 + A.f + 0.12; feet.push({ ...E, top: y, plinth: true }); solids.push(turn({ type: 'box', half: [(x1 - x0) / 2, d / 2, (z1 - z0) / 2], center: [(x0 + x1) / 2, -d / 2, (z0 + z1) / 2] }, m)); if (!quick) { S.of(stone); S.in(m, () => { const n = Math.max(1, Math.round(d / 0.26)); for (let i = 0; i < n; i++) S.box(x0, -d + d * i / n, z0, x1, -d + d * (i + 1) / n - 0.006, z1, 0.012, 0, i < n - 1 ? HIDE.top : 0); }); }
    }
    // the poles of an awning go down to the street, however far below the house it lies
    if (!quick) for (const p of b.parts) if (p.part === 'awning') for (const x of [0.03, p.s[0] - 0.03]) { const q = point(mul(m, p.m), x, 0, p.s[2] - 0.05), down = H(q[0], q[2]) - 0.06; if (q[1] - down > 0.08) { S.of(p.a.pole); S.rod([q[0], down, q[2]], [q[0], q[1] + 0.01, q[2]], 0.029, 0.028, 8, 0); } }
    // steps from the way up to each door that looks onto it
    const mine = [], poles = b.parts.filter((p) => p.part === 'awning').flatMap((p) => [0.03, p.s[0] - 0.03].map((x) => point(p.m, x, 0, p.s[2] - 0.05)));
    for (const k of b.marks) if (k.mark === 'door' && k.m[8] > 0.7) {
      const c = point(k.m, k.s[0] / 2, 0, 0); if (c[2] < r.d / 2 - 0.2) continue; const f = flight(c[0], k.s[0], { r, A, m, y, H, poles, mine }); if (!f) continue; mine.push(f); const { w, run, n, land, hd, deep } = f, F2 = mul(m, f.m), P3 = (x, up, z) => point(F2, x, up, z), side = Math.abs(f.m[6]) > 0.5, mid = P3(w / 2, 0, run / 2), end = P3(w / 2, 0, run + 0.45), turn2 = (a, b2) => (side ? { w: b2, d: a } : { w: a, d: b2 });
      feet.push({ x: mid[0], z: mid[2], ...turn2(w, run), c: r.c, s: r.s, low: y - deep - 0.1 }); gaps.push({ x: end[0], z: end[2], ...turn2(w + 0.1, 0.9), c: r.c, s: r.s });
      if (!quick) { S.of(stone); S.in(F2, () => { for (let i = 0; i < n; i++) S.box(0, -deep - 0.1, i < n - 1 ? run - (i + 1) * 0.29 : 0, w, hd * ((i + 1) / (n + 0.0001) - 1) - 0.001, run - i * 0.29, 0.012, 0, i < n - 1 ? HIDE.back : 0); }); }
      const pts = []; for (const [up, z] of [[-deep - 0.1, 0], [-deep - 0.1, run], [-hd, run], [0, 0], [0, land - 0.29]]) for (const x of [0, w]) pts.push(...P3(x, up, z).map((v) => +v.toFixed(3))); solids.push({ type: 'hulls', hulls: [pts], volumes: [1] });
    }
  }
  if (!quick) way(S, T, P, G); const M = S.done(), still = []; if (M.k) { const light = new Float32Array(M.n).fill(1); M.shade = light; if (houses.length) shadeWay(M, houses, P); still.push(Object.assign(M, { lies: true })); }
  return { houses: p.bare ? [] : houses, still, plan: P, marks, feet, gaps, collider: solids.length ? { type: 'multi', parts: solids } : { type: 'box', half: [0.05, 0.05, 0.05], center: [0, 0.05, 0] } };
}
// a collider of a house, set down where the house stands: a box that is turned becomes the hull of its corners
const r3 = (v) => Math.round(v * 1000) / 1000;
function turn(c, m) {
  if (c.type === 'cylinder') return { ...c, center: point(m, ...c.center).map(r3) }; if (c.type === 'hulls') return { ...c, hulls: c.hulls.map((h) => { const o = []; for (let i = 0; i < h.length; i += 3) o.push(...point(m, h[i], h[i + 1], h[i + 2]).map(r3)); return o; }) };
  if (Math.abs(m[0]) > 0.99999 && m[0] > 0) return { ...c, center: point(m, ...c.center).map(r3) }; const o = []; for (let i = 0; i < 8; i++) o.push(...point(m, c.center[0] + (i & 1 ? 1 : -1) * c.half[0], c.center[1] + (i & 2 ? 1 : -1) * c.half[1], c.center[2] + (i & 4 ? 1 : -1) * c.half[2]).map(r3)); return { type: 'hulls', hulls: [o], volumes: [1] };
}
// ---- the way: flagstones laid across it, small setts, or earth with two ruts in it. It lies on the ground wherever the ground goes, and hardly
// higher: whoever walks on it stands on the ground, and his feet should not be in the stone
function way(S, T, P, H) {
  const W = T.way || {}, C = P.C, half = P.way / 2; if (!W.kind || W.kind === 'none' || C.length < 2) return; const col = finish(W.of || 'stone #8f8b80'), place = (s, u, up) => { const c = along(C, s), x = c.x + c.tz * u, z = c.z - c.tx * u; return [x, H(x, z) + up, z]; }, L = P.L;
  if (W.kind === 'earth') {      // two ruts a cart's width apart, and a strip between them where nobody treads and something grows
    const n = Math.max(2, Math.round(L / Math.max(0.4, L / 300))), X = [-1, -0.86, -0.64, -0.5, -0.36, -0.14, 0.14, 0.36, 0.5, 0.64, 0.86, 1], up = [-0.02, 0.012, 0.018, 0.004, 0.016, 0.02], edge = [1, 0.6, 0.2], dark = [0.92, 0.98, 0.9, 0.72, 0.94, 1.04], of = (i) => Math.min(i, X.length - 1 - i), broad = (s) => 0.6 + 0.4 * Math.sqrt(clamp(Math.min(s, L - s) / 1.4, 0, 1));      // (it runs out at its ends, and is not cut off)
    S.of(col); S.net(X.length - 1, n, (i, j) => { const s = L * j / n, k = of(i), e = edge[k] ? edge[k] * ((vnoise(s * 0.55, (i > k) * 9) - 0.35) * 0.55 + (vnoise(s * 2.3, (i > k) * 9 + 4) - 0.5) * 0.24) : 0; return place(s, -(X[i] * half * broad(s) + e * Math.sign(X[i])), up[k]); }, { grain: 'v', shade: (i, j) => { const k = of(i), s = L * j / n; return dark[k] + (k === 3 ? 0.16 : 0.08) * (vnoise(s * 0.8, i * 5) - 0.5) * 2; } });
    const grown = (s) => clamp((vnoise(s * 0.33, 21) - 0.3) / 0.3, 0, 1); S.of(finish('earth #77754f'));
    S.net(2, n, (i, j) => { const s = L * j / n; return place(s, (1 - i) * half * 0.19 * grown(s) * broad(s) * (0.55 + 0.9 * vnoise(s * 2.1, i * 7)), 0.017 + (i === 1 ? 0.011 * grown(s) : 0)); }, { grain: 'v', keep: (i, j) => grown(L * j / n) + grown(L * (j + 1) / n) > 0.02 }); return;
  }
  const big = W.kind === 'flags', a = big ? 0.62 : 0.24, rows = Math.max(1, Math.round(L / a)); S.of(col, 0); if (!big) { const n = Math.max(2, Math.round(L / 0.6)); S.of({ ...col, vary: 0 }, 0.7); S.net(6, n, (i, j) => place(L * j / n, half - i / 3 * half, 0.028 - 0.012 * Math.abs(i / 3 - 1) ** 2), { grain: 'v' }); }
  else { S.of(shade(col, 0.5)); const n = Math.max(2, Math.round(L / 0.62)); S.net(4, n, (i, j) => place(L * j / n, half - i / 2 * half, 0.006), {}); S.of(col); for (let j = 0; j < rows; j++) { const s0 = L * j / rows + 0.008, s1 = L * (j + 1) / rows - 0.008, R = rng(mixed(j, 91)); let u = -half; while (u < half - 0.05) { let w = 0.5 + R() * 0.75; if (half - u - w < 0.4) w = half - u; const up = 0.02 + R() * 0.008, q = [place(s0, u + 0.008, up), place(s0, u + w - 0.008, up), place(s1, u + w - 0.008, up), place(s1, u + 0.008, up)]; slab(S, q); u += w; } } }
  // the strip between the way and the houses: gravel, trodden
  if ((T.verge ?? 0.45) < 1.2) { const v = (T.verge ?? 0.45) + 0.5, n = Math.max(2, Math.round(L / 0.8)); S.of(finish(T.strip || 'earth #8a8272')); for (const sd of [1, -1]) S.net(2, n, (i, j) => { const k = sd > 0 ? 1 - i / 2 : i / 2; return place(L * j / n, sd * (half + 0.1 + k * v), 0.014 - 0.03 * (k === 1 ? 1 : 0)); }, { grain: 'v' }); }
  // a gutter stone along either side
  if (W.kerb !== false) { S.of(shade(col, 0.9)); for (const sd of [1, -1]) { const n = Math.max(1, Math.round(L / 1.1)); for (let j = 0; j < n; j++) { const s0 = L * j / n + 0.01, s1 = L * (j + 1) / n - 0.01, u0 = sd * half, u1 = sd * (half + 0.2); slab(S, sd > 0 ? [place(s0, u0, 0.07), place(s0, u1, 0.07), place(s1, u1, 0.07), place(s1, u0, 0.07)] : [place(s0, u1, 0.07), place(s0, u0, 0.07), place(s1, u0, 0.07), place(s1, u1, 0.07)], 0.11, 0.75); } } }
}
// edge: how much light its sides get: next to nothing in a joint a finger wide, however low the sun stands
function slab(S, q, deep = 0.06, edge = 0.3) { if ((q[1][2] - q[0][2]) * (q[2][0] - q[0][0]) < (q[1][0] - q[0][0]) * (q[2][2] - q[0][2])) q = [q[0], q[3], q[2], q[1]]; S.piece(q[0][0], q[0][1], q[0][2]); const up = (p, d) => [p[0], p[1] - d, p[2]], e = [q[0], q[1], q[2], q[3]], ux = Math.hypot(q[1][0] - q[0][0], q[1][2] - q[0][2]), uz = Math.hypot(q[3][0] - q[0][0], q[3][2] - q[0][2]), side = (a, b) => { const l = Math.hypot(b[0] - a[0], b[2] - a[2]), n = [(b[2] - a[2]) / l, 0, -(b[0] - a[0]) / l], i = S.v(...a, ...n, 0, 0, edge); S.v(...b, ...n, l, 0, edge); S.v(...up(b, deep), ...n, l, deep, edge * 0.6); S.v(...up(a, deep), ...n, 0, deep, edge * 0.6); S.t(i, i + 1, i + 2); S.t(i, i + 2, i + 3); }; const i = S.v(...e[0], 0, 1, 0, 0, 0); S.v(...e[1], 0, 1, 0, ux, 0); S.v(...e[2], 0, 1, 0, ux, uz); S.v(...e[3], 0, 1, 0, 0, uz); S.t(i, i + 1, i + 2); S.t(i, i + 2, i + 3); side(e[1], e[0]); side(e[3], e[2]); side(e[0], e[3]); side(e[2], e[1]); }
// the way is darker along the foot of the houses
function shadeWay(M, houses, P) { for (let i = 0; i < M.n; i++) { const x = M.position[i * 3], z = M.position[i * 3 + 2]; let k = 1; for (const r of P.houses) { const dx = x - r.x, dz = z - r.z; if (Math.abs(dx) > 14 || Math.abs(dz) > 14) continue; const ax = Math.abs(r.c * dx - r.s * dz) - r.w / 2, az = Math.abs(r.s * dx + r.c * dz) - r.d / 2, d = Math.hypot(Math.max(0, ax), Math.max(0, az)); k = Math.min(k, 0.45 + 0.55 * clamp(d / 1.6, 0, 1)); } M.shade[i] = k; } }

// ------------------------------------------------------------------------------------------------ rule sets
const num = (label, d, min, max, step = 0.1, unit = 'm') => ({ t: 'num', d, min, max, step, unit, label }), int = (label, d, min, max) => ({ t: 'int', d, min, max, label }), pick = (label, d, options) => ({ t: 'pick', d, options, label });
const town = (id, o) => ({ schema: TOWN_SCHEMA, id, group: 'Streets', ...o, settings: { seed: int('Seed', 1, 0, 9999), line: { t: 'line', d: [[-24, 0], [-8, 2.5], [8, -2.5], [24, 0]], max: 40, label: 'Line' }, houses: int('Houses at most', 24, 0, 60), sides: pick('Sides', 'both', ['both', 'left', 'right']), way: num('Way', o.way?.wide ?? 4, 1.2, 12, 0.1), apart: num('Space between', 1, 0.2, 12, 0.1, ''), designs: int('Designs', 8, 1, 20), wear: num('Wear', 0.35, 0, 1, 0.05, ''), lit: num('Lit windows', 0.8, 0, 1, 0.05, ''), bare: { t: 'bool', d: false, label: 'Only the ground' } } });      // (bare: the way, the plinths and the steps, for a street whose houses stand by themselves: work.js, takeApart)
export const TOWNS = {
  street: town('street', { name: 'Street of townhouses', about: 'Townhouses and shops wall to wall along a paved way, their eaves in a row, a storehouse here and there.', way: { kind: 'flags', of: 'stone #938e82', wide: 4 }, gap: [0.24, 0.36], back: [0, 0.35], lots: [[6, 'townhouse', { width: [4.6, 6.9], depth: [6.4, 9.1], storeys: [1.6, 2.2], manner: ['old', 'old', 'white', 'dark'] }], [3, 'shop', { width: [3.7, 5.6], storeys: [1.2, 2.4], manner: ['old', 'white', 'green'] }], [1, 'storehouse', { width: [3.7, 4.6], manner: ['white', 'black'] }]] }),
  hamlet: town('hamlet', { name: 'Hamlet', about: 'Farmhouses under thatch along a way of earth, with room between them, storehouses and a well among them.', way: { kind: 'earth', of: 'earth #7c6b50', wide: 2.8 }, verge: 1.6, gap: [3, 6], back: [0.5, 3], steep: 2, lots: [[5, 'farmhouse', { width: [8.4, 12.5], depth: [5.6, 7.2], manner: ['earth', 'white', 'grey'] }], [2, 'storehouse', { width: [3.7, 4.6], storeys: [1, 1.6], manner: ['white', 'boards'] }], [1, 'well', {}]] }),
  terrace: town('terrace', { name: 'Brick terrace', about: 'Town houses of brick wall to wall, three storeys and four, along a way of setts.', way: { kind: 'setts', of: 'stone #918d83', wide: 6 }, verge: 1.7, gap: [0.02, 0.02], back: [0, 0], steep: 1.8, lots: [[1, 'brickhouse', { width: [4.8, 6.4], depth: [7.8, 9.2], storeys: [2.6, 3.4], manner: ['red', 'red', 'stock', 'brown'] }]] }),
  quay: town('quay', { name: 'Harbour row', about: 'Boarded sheds gable by gable along a quay, tarred, red and faded blue.', way: { kind: 'flags', of: 'stone #8f8b81', wide: 5 }, verge: 1.6, gap: [0.7, 1.4], back: [0, 0.8], steep: 1.8, lots: [[1, 'shed', { width: [4.8, 7.2], depth: [7.2, 11], height: [2.8, 4], manner: ['red', 'tar', 'grey', 'blue'] }]] }),
  cottages: town('cottages', { name: 'Row of cottages', about: 'Stone cottages along a lane of earth, slate and thatch, with gardens between.', way: { kind: 'earth', of: 'earth #80705a', wide: 2.6 }, verge: 1.4, gap: [2, 4.5], back: [0.3, 1.6], steep: 1.8, lots: [[1, 'cottage', { width: [6.2, 9], depth: [4.4, 5.4], storeys: [1, 1.7], manner: ['slate', 'slate', 'white', 'thatch'] }]] }),
};
export const townRules = (id) => TOWNS[id];
export function townKind(id, T) {
  return { label: T.name, group: 'Houses', body: 'fixed', follows: true, town: id, about: T.about, params: T.settings, rects: (p) => townRects(T, p), read: (p, ctx) => raiseTown(T, p, ctx?.heightAt ? { ...NOWHERE, heightAt: ctx.heightAt, standAt: ctx.standAt, water: ctx.water ?? null } : NOWHERE, true),
    make(p, ctx) { const site = ctx?.heightAt ? { ...NOWHERE, heightAt: ctx.heightAt, standAt: ctx.standAt, water: ctx.water ?? null } : NOWHERE, B = raiseTown(T, p, site); let x = 1, z = 1, h = 1; for (const c of B.plan.C) { x = Math.max(x, Math.abs(c.x) + B.plan.way / 2); z = Math.max(z, Math.abs(c.z) + B.plan.way / 2); } for (const k of B.houses) { x = Math.max(x, Math.abs(k.m[9]) + k.b.size[0]); z = Math.max(z, Math.abs(k.m[11]) + k.b.size[2]); h = Math.max(h, k.m[10] + k.b.size[1]); } return { build: { houses: B.houses, still: B.still }, raised: B, def: { label: T.name, size: [2 * x, h, 2 * z], mass: 9000, friction: 0.8, restitution: 0.05, collider: B.collider } }; } };
}
export const townKinds = () => Object.fromEntries(Object.entries(TOWNS).map(([id, T]) => [TOWN + id, townKind(id, T)]));

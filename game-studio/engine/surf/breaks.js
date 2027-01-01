// Waves that break: where, when and how high, as numbers that the picture and the game share. A break is a line in the sea along which waves stand up and fall over (a thing
// in the world, "water:break"). They come in from the open side in sets, each a little different; the crest of each runs straight across the way it goes, and
// breaks first at the place where the thing stands and then on along the crest, so that at one moment one part is still a swell, the next stands up, then comes the tube, and then
// white water. That is all there is to it: how far along in its life a wave is (table.js) depends on the place along its crest and on the time.
//
//   const B = createBreaks(breaksOf(doc), { level, depthAt });      B.live(t) -> the waves there are just now      B.on: is there any?
//   const W = withBreaks(createWaves(...), B);                      the sea of land/waves.js with these waves in it: the same questions, the same answers
//   B.line(w, s, t, L)  how the wave w lies across a place s metres along its crest      B.at(L, q, o)  the point in column q of that line: x (metres before the crest's own
//                       place, the way it goes), y, rest, white, thick, open, u, v      B.place(w, t, s, x) -> [x, z] in the world      B.local(w, x, z, t) -> { s, x }
//   B.under(x, z, t, o)      the surface that lies lowest over or under a point: o = { hit, y, dx, dy, dz, u, v, white, roof, ... }: what floats goes by it; roof: the underside of the lip, if it hangs over
//
// A wave w: { b: its break, k: its number, H: height, T: root of (H / g), c: how fast it goes, V: how fast the break runs along it, L: how far, t0: when it breaks at the
// thing itself, table, slot, vary, p1, p2, slip: how many seconds its break has been held back, for whoever rides it (ride.js) }. Along the crest s grows the way the break runs; where it runs both ways, side says to which hand.
import { waveTable, COLS, AT } from './table.js';
import { clamp } from '../math.js';
import { seaOn } from './day.js';

const G = 9.81, RAD = Math.PI / 180, lerp = (a, b, t) => a + (b - a) * t, sm = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const KIND = 'water:break', TABLES = 5, BACK = 14, END = 26, SHOULDER = 70;      // (tables: from a wave that crumbles to a hollow one in so many steps; how far white water reaches behind the place where a wave begins to break, how that end and the other, the shoulder, run out)
export const tableAt = (i) => waveTable(i / (TABLES - 1));
const hash = (a, b) => { let h = Math.imul(a | 0, 374761393) ^ Math.imul(b | 0, 668265263) ^ 0x5bd1e995; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };

// the breaks of a world, as its document has them
export const breaksOf = (doc) => (doc?.settings?.ground?.water ? (doc.order || []).map((id) => doc.entities[id]).filter((e) => e && (e.kind === KIND || e.kind.startsWith(KIND + '-')) && !e.hidden).map((e) => ({ id: e.id, x: e.pos[0], z: e.pos[2], yaw: (e.rot?.[1] || 0) * RAD, ...e.p })) : []);

export function createBreaks(list = [], o = {}) {
  const known = new Map(), seen = { t: null, live: [] };      // (each wave is worked out once, and is then one thing for the picture and the game alike)
  const B = { list: [], on: false, most: 0, depthAt: o.depthAt || null, level: o.level ?? 0, today: null }; let made = [];
  // B.day(D): the same breaks as they are on a day (day.js), or as they were made (null). A game asks for it as it begins, and the world is given back as it was
  B.day = (D = null) => { if (JSON.stringify(D) === JSON.stringify(B.today)) return; B.today = D; B.set(made); }; B.made = () => made;
  B.set = (all) => {
    made = all; B.list = all.slice(0, 4).map((e, i) => { e = seaOn(B.today, e);
      const Fx = Math.sin(e.yaw), Fz = Math.cos(e.yaw), hand = e.side === 'left' ? -1 : 1, H = clamp(e.height ?? 1.8, 0.2, 8), n = Math.max(1, Math.round(e.waves ?? 4)), P = clamp(e.period ?? 11, 4, 60), lull = Math.max(0, e.lull ?? 12);
      return { i, id: e.id, x: e.x, z: e.z, Fx, Fz, Sx: -Fz * hand, Sz: Fx * hand, both: e.side === 'both', H, L: clamp(e.length ?? 90, 8, 600), P, n, lull, V: clamp(e.peel ?? 5.5, 1, 40), character: clamp(e.character ?? 0.5, 0, 1), vary: clamp(e.vary ?? 0.3, 0, 1), build: clamp(e.build ?? 0, 0, 1), blown: clamp(e.blown ?? 0.4, 0, 1), dolphins: clamp(e.dolphins | 0, 0, 8), whales: clamp(e.whales | 0, 0, 2), birds: clamp(e.birds | 0, 0, 30), seed: (e.seed | 0) + 1, round: n * P + lull };      // (dolphins, whales, birds: who lives there, surf/life.js)
    }); known.clear(); B.on = B.list.length > 0; B.most = B.list.reduce((a, b) => Math.max(a, b.H * 1.25), 0); seen.t = null;
  };
  // the k-th wave of a break: its set, its place in the set, and so its height, its kind and its moment. The sets of the past are there too, so that a world does not begin with an empty sea
  B.wave = (b, k) => {
    const key = `${b.i}:${k}:${b.H}:${b.P}:${b.n}:${b.lull}:${b.V}:${b.character}:${b.vary}:${b.build}:${b.L}:${b.seed}`; if (known.has(key)) return known.get(key);
    const q = Math.floor(k / b.n), j = k - q * b.n, r = (n) => hash(k * 7 + n, b.seed * 131) * 2 - 1, up = b.n > 1 ? 0.84 + 0.16 * Math.sin(Math.PI * (j + 0.6) / b.n) : 1, grown = q < 0 ? 0.75 : Math.min(1, (q + j / b.n) / 2.6), g = 1 - b.build * (1 - grown) * 0.46, first = b.build > 0 && k === 0 ? 0.92 : 1;      // (grown: where waves begin small, how far they have come: the third set is as high as it says)
   
    const H = b.H * up * g * first * (1 + 0.2 * b.vary * r(1)), ch = clamp(b.character * lerp(1, 0.62 + 0.38 * grown, b.build) + 0.22 * b.vary * r(2) * (b.build ? grown : 1), 0, 1), slot = Math.round(ch * (TABLES - 1)), table = tableAt(slot), T = Math.sqrt(H / G), c = table.speed * Math.sqrt(H * G), t0 = (q < 0 ? -5 - (b.n - 1) * b.P + (q + 1) * b.round : 10 + q * b.round) + j * b.P + b.P * 0.12 * b.vary * r(3) * (k === 0 ? 0 : 1);
    const V = b.V * lerp(1, 0.74 + 0.26 * grown, b.build) * (1 + 0.14 * b.vary * r(4)), w = { key, b, k, set: q, nth: j, H, T, c, V, L: b.L * (1 + 0.1 * b.vary * r(5)), t0, table, slot, vary: Math.min(0.5 * b.vary, 1.6 / V), p1: hash(k, 17 + b.seed) * 6.2832, p2: hash(k, 91 + b.seed) * 6.2832, slip: 0 };
    w.last = w.L / w.V + 15 * T; w.from = w.t0 + w.table.begin * T - (b.both ? 0 : (BACK + END) / V); w.to = w.t0 + w.last + 8; if (known.size > 400) known.clear(); known.set(key, w); return w;
  };
  // when the break comes to a place along the crest, after it began: it runs on, faster here and slower there
  B.when = (w, s) => s / w.V + w.vary * (0.64 * Math.sin(s / 9.1 + w.p1) + 0.36 * Math.sin(s / 4.7 + w.p2) - 0.64 * Math.sin(w.p1) - 0.36 * Math.sin(w.p2)) * sm(0, 8, s);
  // how far along in its life the wave is there, and how much of its height it has
  const soft = (s) => Math.sqrt(s * s + 9) - 3; B.soft = soft;
  B.tau = (w, s, t) => { const a = w.b.both ? soft(s) : s, run = (t - w.t0 - w.slip - B.when(w, a)) / w.T, stay = -2.6 + 4.2 * (1 - sm(w.L - 6, w.L + 13, a)) + 28 * (1 - sm(w.L - 18, w.L - 4, a)) - Math.max(0, a - w.L - 13) * 0.10; return Math.min(run, stay); };
  B.share = (w, s, t) => { const a = Math.abs(s); return (w.b.both ? 1 : sm(-BACK - END, -BACK, s)) * (1 - sm(w.L + 14, w.L + 14 + SHOULDER, a)) * (1 - sm(w.last, w.last + 8, t - w.t0)); };
  B.live = (t) => { if (seen.t === t) return seen.live; const out = []; for (const b of B.list) { const q0 = Math.floor((t - 10) / b.round) - 1, k0 = q0 * b.n, k1 = (q0 + 6) * b.n + 40; for (let k = k0; k < k1; k++) { const w = B.wave(b, k); if (w.from > t + b.P * 2) break; if (w.from <= t && w.to >= t) out.push(w); } } seen.t = t; seen.live = out; return out; };

  // ---- a place in the world, as the wave has it: s along the crest, x before the line the crest runs on
  B.local = (w, x, z, t, out = {}) => { const b = w.b, dx = x - b.x, dz = z - b.z; out.s = dx * b.Sx + dz * b.Sz; out.x = dx * b.Fx + dz * b.Fz - w.c * (t - w.t0); return out; };
  B.place = (w, t, s, x, out = [0, 0]) => { const b = w.b, f = w.c * (t - w.t0) + x; out[0] = b.x + b.Fx * f + b.Sx * s; out[1] = b.z + b.Fz * f + b.Sz * s; return out; };
  // the line of the surface there: which rows of the table, and how high it stands. In water too shallow to carry it a wave is lower (what the bed has left of it)
  B.line = (w, s, t, L = {}) => {
    const T = w.table, tau = B.tau(w, s, t), r = T.row(tau), i = Math.min(T.rows - 2, Math.floor(r)); L.w = w; L.s = s; L.t = t; L.tau = tau; L.i = i * COLS * 4; L.u = r - i; L.H = w.H; L.A = w.H * B.share(w, s, t); L.P = T.pos; L.Q = T.aux; return L;
  };
  const shoal = (L, rest) => { if (!B.depthAt) return 1; const b = L.w.b, f = L.w.c * (L.t - L.w.t0) + rest; return sm(-0.05, 0.9 * L.H, B.depthAt(b.x + b.Fx * f + b.Sx * L.s, b.z + b.Fz * f + b.Sz * L.s)); }; B.shoal = shoal;
  B.at = (L, q, o = {}) => {
    const c = clamp(q, 0, COLS - 1.0001), j = Math.floor(c), f = c - j, a = L.i + j * 4, b = a + COLS * 4, u = L.u, k00 = (1 - u) * (1 - f), k01 = (1 - u) * f, k10 = u * (1 - f), k11 = u * f, P = L.P, Q = L.Q, m = (A, e) => A[a + e] * k00 + A[a + 4 + e] * k01 + A[b + e] * k10 + A[b + 4 + e] * k11;
    const rest = m(P, 2) * L.H, S = L.A / L.H * (L.shoal ?? shoal(L, rest)), x = m(P, 0) * L.H; o.rest = rest; o.dx = (x - rest) * S; o.x = rest + o.dx; o.y = m(P, 1) * L.H * S; o.white = m(P, 3); o.thick = m(Q, 0) * L.H; o.open = m(Q, 1); const v = Math.sqrt(G * L.H) * S; o.u = m(Q, 2) * v; o.v = m(Q, 3) * v; o.share = S; return o;
  };
  // Where a line passes over a point x: the lowest place, and (where the lip hangs over it) the underside of the roof and its top. -> columns, as { q, roof, top } (-1: not there)
  const lo = {}, hi = {};
  B.cross = (L, x, out = {}) => {
    out.q = -1; out.roof = -1; out.top = -1; const hang = L.tau > -0.05 && L.tau < L.w.table.shut + 0.1;
    if (!hang) { let a = 0, b = COLS - 1; if (B.at(L, 0, lo).x > x || B.at(L, b, hi).x < x) return out; while (b - a > 1) { const c = (a + b) >> 1; if (B.at(L, c, lo).x <= x) a = c; else b = c; } const xa = B.at(L, a, lo).x, xb = B.at(L, b, hi).x; out.q = a + clamp((x - xa) / (xb - xa || 1), 0, 1); return out; }
    let was = B.at(L, 0, lo).x, wasY = lo.y; const found = []; for (let c = 1; c < COLS; c++) { B.at(L, c, hi); if ((was <= x && hi.x > x) || (was > x && hi.x <= x)) { const f = (x - was) / (hi.x - was); found.push([wasY + (hi.y - wasY) * f, c - 1 + f, hi.x > was]); } was = hi.x; wasY = hi.y; }
    if (!found.length) return out; found.sort((a, b) => a[0] - b[0]); out.q = found[0][1]; if (found.length >= 3) { out.roof = found[1][1]; out.top = found[found.length - 1][1]; } return out;
  };

  // ---- what lies over a point of the sea: of all the waves that pass there, the one that raises it most
  const L0 = {}, X = {}, P0 = {}, loc = {};
  B.under = (x, z, t, out) => {
    out.hit = false; let best = -1; for (const w of B.live(t)) {
      B.local(w, x, z, t, loc); if (loc.x < -15 * w.H || loc.x > 13 * w.H) continue; const a = Math.abs(loc.s); if (a > w.L + 14 + SHOULDER || (!w.b.both && loc.s < -BACK - END)) continue; B.line(w, loc.s, t, L0); if (L0.A <= 0.002) continue;
      const fit = B.cross(L0, loc.x, X); if (fit.q < 0) continue; B.at(L0, fit.q, P0); if (P0.y <= best) continue; best = P0.y; const b = w.b;
      out.hit = true; out.w = w; out.s = loc.s; out.x = loc.x; out.q = fit.q; out.tau = L0.tau; out.y = P0.y; out.dx = P0.dx * b.Fx; out.dz = P0.dx * b.Fz; out.u = P0.u; out.v = P0.v; out.white = P0.white; out.H = w.H; out.roof = out.top = null; if (fit.roof >= 0) { out.roof = B.at(L0, fit.roof, P0).y; out.top = B.at(L0, fit.top, P0).y; } }
    return out;
  };
  B.set(list); return B;
}

// The sea of land/waves.js with these waves in it. Everything is asked as before; the wind's own waves ride on the breaking ones, as they do in the picture.
export function withBreaks(W, B) {
  if (!B?.on) return W; const base = { ...W }, V = { ...W, breaks: B, still: false, crest: W.crest + B.most, plain: W }, u = {}, a = {}, s = {}, depth = (x, z) => (B.depthAt ? W.shoal(B.depthAt(x, z)) : 1);
  // the speck of the sea whose place is (x, z) once both have moved it: the breaking wave's share is looked for first, then what the wind's waves add, and that again
  const look = (x, z, t) => { let dx = 0, dz = 0, y = 0; for (let i = 0; i < 3; i++) { B.under(x - dx, z - dz, t, u); if (!u.hit) return false; const rx = x - dx - u.dx, rz = z - dz - u.dz; if (W.still) { y = W.level; break; } const p = W.speck(rx, rz, t, 5, depth(rx, rz)); y = p[1]; const ex = p[0] - rx, ez = p[2] - rz; if (Math.abs(ex - dx) + Math.abs(ez - dz) < 1e-3) break; dx = ex; dz = ez; } u.base = y; return true; };
  V.heightAt = (x, z, t, n) => (look(x, z, t) ? u.base + u.y : base.heightAt(x, z, t, n));
  V.at = (x, z, t, out = {}, n) => {
    base.at(x, z, t, out, n); out.white = 0; out.roof = null; if (!look(x, z, t)) return out; const w = u.w, b = w.b, y = u.base + u.y, e = 0.12 * w.H, v0 = out.v, P = { u: u.u, v: u.v, white: u.white, roof: u.roof, w, s: u.s, q: u.q };
    const gx = (V.heightAt(x + e, z, t) - V.heightAt(x - e, z, t)) / (2 * e), gz = (V.heightAt(x, z + e, t) - V.heightAt(x, z - e, t)) / (2 * e), l = Math.hypot(gx, 1, gz); out.y = y; out.n = [-gx / l, 1 / l, -gz / l]; out.v = [v0[0] + b.Fx * P.u, v0[1] + P.v, v0[2] + b.Fz * P.u]; out.white = P.white; out.roof = P.roof == null ? null : u.base + P.roof; out.wave = w; return out;
  };
  V.normalAt = (x, z, t) => V.at(x, z, t).n;
  return V;
}
export { AT, COLS };

// What a car drives on, and where it is best driven. It draws nothing and knows only the world file.
//
//   const ground = createGround(doc, { thingOf, source, weather });     ground(x, y, z, owner) -> one of play/car.js SURFACES (a wheel asks it, once in each step)
//       what a thing is made of, if the wheel stands on one; else a road laid there (road:way, with what it is made of); else a laid floor (a slab); else the ground of the world.
//       weather() -> { wet, white } from 0 to 1: rain takes a quarter of a hard road's grip, snow that lies takes more
//   const line = createCourse(gates, roads, o)       the way round for those who race: the road that the gates stand on, and on it the line on which it bends least (out, in, out),
//       and how fast each place of it can be taken. null where no one road goes past all the gates
//   line.near(x, z, from) -> the index of the nearest place     line.at(i) -> { x, z, yaw, side (metres right of the middle), fast (m/s, for a car that holds 1 g) }     line.slow(i, metres, g) -> the least speed in the next so many metres, as seen from here: how fast one may still be
import { smoothLine } from '../roadkit.js';
import { footprints, outside, KIT } from '../kit.js';
import { SURFACES as S } from './car.js';
import { courseOf } from '../race/course.js';
import { clamp } from '../math.js';

const RAD = Math.PI / 180;
// what a surface's name says of it (the library's ids, a maker's own names, a thing's name)
const SAID = [[/asphalt|tarmac/i, 'tarmac'], [/concrete|terrazzo|marble|tile/i, 'concrete'], [/cobble|flagstone|brick|setts/i, 'cobbles'], [/gravel|pebble/i, 'gravel'], [/wood|board|plank|deck|parquet|pallet|bridge|oak|cedar/i, 'wood'], [/iron|steel|metal|plate|brass|copper|grid/i, 'metal'], [/ice\b/i, 'ice'], [/snow/i, 'snow'], [/mud/i, 'mud'], [/sand/i, 'sand'],
  [/earth|dirt|forest|leaves|bark/i, 'dirt'], [/grass|meadow|moss|turf|lawn/i, 'grass'], [/stone|rock|slate/i, 'stone']];
export const surfaceNamed = (text, usual = null) => { for (const [re, kind] of SAID) if (re.test(text)) return S[kind]; return usual; };
const SOIL = { meadow: 'grass', concrete: 'concrete', sand: 'sand', snow: 'snow', none: 'concrete' };

// a road as it lies in the world: the middle of it about every two metres
const laid = (e) => { const p = { ...Object.fromEntries(Object.entries(KIT['road:way'].params).map(([k, f]) => [k, f.d])), ...e.p }, c = Math.cos((e.rot?.[1] || 0) * RAD), s = Math.sin((e.rot?.[1] || 0) * RAD), k = e.scale || 1; return { id: e.id, name: e.name, half: p.width / 2 * k, closed: !!p.closed, mat: p.mat, kerbs: !!p.kerbs, on: surfaceNamed(String(p.mat || 'asphalt'), S.tarmac), pts: smoothLine(p.line, p.closed).map((q) => ({ x: e.pos[0] + (c * q.x + s * q.z) * k, z: e.pos[2] + (c * q.z - s * q.x) * k })) }; };
export const roadsOf = (doc) => (doc.order || Object.keys(doc.entities || {})).map((id) => doc.entities[id]).filter((e) => e && !e.hidden && e.kind === 'road:way').map(laid);

export function createGround(doc, o = {}) {
  const roads = roadsOf(doc), g = doc.settings?.ground || {}, base = (g.surface && surfaceNamed(g.surface)) || S[SOIL[g.type] || 'grass'], CELL = 12, grid = new Map();
  // the roads as short pieces, found by the square they are in
  roads.forEach((R, r) => { const n = R.pts.length, m = R.closed ? n : n - 1, reach = R.half + (R.kerbs ? 0.6 : 0.1); for (let i = 0; i < m; i++) { const a = R.pts[i], b = R.pts[(i + 1) % n], q = [a.x, a.z, b.x - a.x, b.z - a.z, reach * reach, r]; for (let X = Math.floor((Math.min(a.x, b.x) - reach) / CELL); X <= Math.floor((Math.max(a.x, b.x) + reach) / CELL); X++) for (let Z = Math.floor((Math.min(a.z, b.z) - reach) / CELL); Z <= Math.floor((Math.max(a.z, b.z) + reach) / CELL); Z++) { const key = X * 65536 + Z; let l = grid.get(key); if (!l) grid.set(key, l = []); l.push(q); } } });
  const slabs = footprints((doc.order || []).map((id) => doc.entities[id]).filter((e) => e && !e.hidden && e.kind !== 'road:way' && !KIT[e.kind]?.rects)), floors = (doc.order || []).map((id) => doc.entities[id]).filter((e) => e && e.kind === 'build:slab'), slabOn = (floors[0]?.p?.mat && surfaceNamed(String(floors[0].p.mat))) || S.concrete;
  const circuits = (doc.order || []).map((id) => doc.entities[id]).filter((e) => e && !e.hidden && e.kind === 'race:course').map((e) => ({ C: courseOf(e.p), x: e.pos[0], z: e.pos[2] })), ON = { tarmac: S.tarmac, kerb: S.kerb, gravel: S.gravel };
  const survey = o.source?.survey || null, SEEN = [0, 0, 0, 0], things = new Map();
  const dry = (x, y, z, owner) => {
    const T = owner && !owner.ground ? o.thingOf?.(owner) : null;
    if (circuits.length && (!T || T.e.kind === 'race:course')) for (const q of circuits) { const k = q.C.kind(x - q.x, z - q.z); if (k) return ON[k]; else if (T) return base; }
    if (T) { let s = things.get(T.id); if (s === undefined) { const e = T.e; s = surfaceNamed(String(e.p?.mat || '')) || surfaceNamed(`${e.name || ''} ${e.kind || ''}`) || S.concrete; things.set(T.id, s); } return s; }
    const l = grid.get(Math.floor(x / CELL) * 65536 + Math.floor(z / CELL)); let on = null; if (l) for (const q of l) { const dx = x - q[0], dz = z - q[1], u = clamp((dx * q[2] + dz * q[3]) / (q[2] * q[2] + q[3] * q[3] || 1), 0, 1), ex = dx - q[2] * u, ez = dz - q[3] * u; if (ex * ex + ez * ez <= q[4] && (!on || q[5] >= on.r)) on = roads[q[5]].on; }
    if (on) return on; if (slabs.length && outside(slabs, x, z) < 0) return slabOn;
    if (survey) { SEEN[0] = 99; survey(x, z, SEEN); if (Math.abs(SEEN[0]) < 3.1) return S.dirt; }
    return base;
  };
  // rain and snow over all of it (each made once for how wet and how white it is just now)
  let key = '', made = new Map(), W = null;
  return (x, y, z, owner) => {
    const s = dry(x, y, z, owner); W = o.weather?.() || null; const wet = W?.wet || 0, white = W?.white || 0; if (wet < 0.05 && white < 0.05) return s;
    const k = Math.round(wet * 10) + '/' + Math.round(white * 10); if (k !== key) { key = k; made = new Map(); } let q = made.get(s); if (!q) { const lies = s === S.snow || s === S.ice ? 0 : clamp((white - 0.15) / 0.5, 0, 1), rained = s.grip * (1 - wet * (s.loose ? 0.16 : 0.26)); q = { kind: lies > 0.5 ? 'snow' : s.kind, grip: rained + (S.snow.grip - rained) * lies, drag: s.drag + (S.snow.drag - s.drag) * lies * 0.8, loose: s.loose || lies > 0.5, wet: wet > 0.25 && lies < 0.5 }; made.set(s, q); } return q;
  };
}

export function createCourse(gates, roads, o = {}) {
  if (gates.length < 2) return null; const off = (R, g) => { let best = 1e9, at = 0; R.pts.forEach((p, i) => { const d = (p.x - g[0]) ** 2 + (p.z - g[2]) ** 2; if (d < best) { best = d; at = i; } }); return [Math.sqrt(best), at]; };
  let R = null, places = null; for (const r of roads) { const P = gates.map((g) => off(r, g)); if (P.every((p) => p[0] < r.half + 2.5)) { R = r; places = P.map((p) => p[1]); break; } } if (!R) return null;
  // which way round the gates are taken
  const n0 = R.pts.length; let steps = 0; for (let i = 1; i < places.length; i++) { let d = places[i] - places[i - 1]; if (R.closed) { if (d > n0 / 2) d -= n0; if (d < -n0 / 2) d += n0; } steps += Math.sign(d); } const pts = steps < 0 ? [...R.pts].reverse() : R.pts, N = pts.length, closed = R.closed, id = (i) => (closed ? ((i % N) + N) % N : clamp(i, 0, N - 1));
  const half = Math.max(0.3, R.half - (o.wide ?? 1.5)), rx = new Float64Array(N), rz = new Float64Array(N), e = new Float64Array(N), X = new Float64Array(N), Z = new Float64Array(N);
  for (let i = 0; i < N; i++) { const a = pts[id(i - 1)], b = pts[id(i + 1)], l = Math.hypot(b.x - a.x, b.z - a.z) || 1; rx[i] = -(b.z - a.z) / l; rz[i] = (b.x - a.x) / l; X[i] = pts[i].x; Z[i] = pts[i].z; }      // (to the right of the way it goes)
  // the line that bends least: each place is put where its neighbours would have it (what makes the sum of the squared bends least), and kept on the road. Far neighbours first, then near ones
  for (const [k, rounds] of [[8, 60], [4, 80], [2, 100], [1, 60]]) for (let r = 0; r < rounds; r++) for (let q = 0; q < N; q++) { const i = r % 2 ? N - 1 - q : q; if (!closed && (i < 2 * k || i >= N - 2 * k)) continue; const a = id(i - 2 * k), b = id(i - k), c = id(i + k), d = id(i + 2 * k), wx = (4 * (X[b] + X[c]) - X[a] - X[d]) / 6, wz = (4 * (Z[b] + Z[c]) - Z[a] - Z[d]) / 6, w = clamp((wx - pts[i].x) * rx[i] + (wz - pts[i].z) * rz[i], -half, half); e[i] += (w - e[i]) * 0.9; X[i] = pts[i].x + rx[i] * e[i]; Z[i] = pts[i].z + rz[i] * e[i]; }
  // how far it is from each place to the next, how sharply it bends, and how fast a car that holds one g may take it; then backwards round it, so that there is room to brake
  const ds = new Float64Array(N), yaw = new Float64Array(N), bend = new Float64Array(N), fast = new Float64Array(N); for (let i = 0; i < N; i++) { const j = id(i + 1), h = id(i - 1); ds[i] = Math.hypot(X[j] - X[i], Z[j] - Z[i]) || 0.01; yaw[i] = Math.atan2(X[j] - X[h], Z[j] - Z[h]); }
  for (let i = 0; i < N; i++) { const a = id(i - 2), c = id(i + 2), ax = X[i] - X[a], az = Z[i] - Z[a], bx = X[c] - X[i], bz = Z[c] - Z[i], la = Math.hypot(ax, az) || 1, lb = Math.hypot(bx, bz) || 1, lc = Math.hypot(ax + bx, az + bz) || 1; bend[i] = 2 * (az * bx - ax * bz) / (la * lb * lc); }
  for (let i = 0; i < N; i++) fast[i] = Math.sqrt(9.81 / Math.max(1e-4, Math.abs(bend[i])));
  let long = 0; for (const d of ds) long += d;
  const tilt = R.pts[0]?.tilt != null ? Float64Array.from(pts, (p) => p.tilt * (steps < 0 ? -1 : 1)) : null, L = { road: R, count: N, closed, half, long, bend, x: X, z: Z, yaw, ds, side: e, fast,
    near(x, z, from = -1) { let best = 1e9, at = 0; const look = from < 0 ? N : 24; for (let k = 0; k < look; k++) { const i = from < 0 ? k : id(from - 6 + k), d = (X[i] - x) ** 2 + (Z[i] - z) ** 2; if (d < best) { best = d; at = i; } } return from >= 0 && best > 400 ? L.near(x, z) : at; },
    ahead(i, m) { let k = i; while (m > ds[k] && (closed || k < N - 1)) { m -= ds[k]; k = id(k + 1); if (k === i) break; } return k; },
    // how fast one may be going here, for a car that holds `g` g in a bend and stops at 0.8 of that, looking so many metres on
    slow(i, m, g, press = 0) { let k = i, far = 0, best = 1e9; while (far < m) { const c = Math.abs(bend[k]), hold = g + (tilt ? Math.max(-0.3, Math.min(0.5, tilt[k] * Math.sign(bend[k]))) : 0), v = press ? Math.min(1e4, hold * 9.81 / Math.max(1e-4, c - hold * press)) : c > 1e-4 ? hold * 9.81 / c : 1e4; best = Math.min(best, Math.sqrt(v + 2 * 0.8 * g * 9.81 * Math.max(0, far - 2))); far += ds[k]; if (!closed && k >= N - 1) break; k = id(k + 1); } return best; } };
  return L;
}

// Hands for a racing car on a course: it looks along the line by as far as it is fast, turns for what it sees there, brakes in time for what is coming, and goes round whoever is in the way.
//   drive(car, { x, z, yaw }, line, state, { pace, others: [{ x, z, vx, vz }] }) -> { move: [steer, throttle], a }      state: { i } is kept from one step to the next; pace: how near the limit, 1 is at it
export function drive(car, at, line, state, o = {}) {
  const v = Math.max(0, car.speed), i = state.i = line.near(at.x, at.z, state.i ?? -1), pace = o.pace ?? 0.92, here = line.yaw[i], fx = Math.sin(at.yaw), fz = Math.cos(at.yaw), look = 5 + v * 0.42, t = line.ahead(i, look), grip = car.grip * Math.max(0.15, state.hold ?? 1); { let g = 0, n = 0; for (const W of car.wheels) if (W.contact && W.on) { g += W.on.grip * (W.gives ?? 1); n++; } if (n) state.hold = (state.hold ?? 1) + (g / n - (state.hold ?? 1)) * 0.05; }
  // somebody in the way: over to the side on which there is more road
  let shift = 0; for (const q of o.others || []) { const dx = q.x - at.x, dz = q.z - at.z, far = dx * fx + dz * fz, side = -dx * fz + dz * fx, gain = v - (q.vx * fx + q.vz * fz); if (far < 1 || far > 5 + Math.max(4, gain * 2.2 + 6) || Math.abs(side) > 2.4) continue; const e = line.side[t]; shift = (side > 0.15 ? -1 : side < -0.15 ? 1 : e > 0 ? -1 : 1) * (2.6 - Math.abs(side)); break; }
  // and no faster than they are, where one would run into them before one is past
  let hold = 1e9; for (const q of o.others || []) { const dx = q.x - at.x, dz = q.z - at.z, far = dx * fx + dz * fz, side = -dx * fz + dz * fx, on = q.vx * fx + q.vz * fz; if (far < 2 || far > 40 || Math.abs(side) > 1.9 + far * 0.03 || v - on < 0.5) continue; hold = Math.min(hold, Math.sqrt(Math.max(0, on) ** 2 + 2 * 7 * Math.max(0, far - 6.5))); }
  state.shift = (state.shift || 0) + clamp(shift - (state.shift || 0), -0.06, 0.06); const e = clamp(line.side[t] + state.shift, -line.half, line.half) - line.side[t], c = Math.cos(line.yaw[t]), s = Math.sin(line.yaw[t]), tx = line.x[t] - c * e, tz = line.z[t] + s * e;
  const dx = tx - at.x, dz = tz - at.z, l = Math.hypot(dx, dz) || 1; let err = Math.atan2(dx, dz) - at.yaw; err = Math.atan2(Math.sin(err), Math.cos(err)); state.err = err; state.to = [tx, tz];
  const front = Math.atan(2 * car.base * Math.sin(-err) / l) * 1.25, turn = clamp(front / Math.max(0.05, car.most || 0.5), -1, 1);
  const g = 1.02 * grip * pace, may = Math.min(car.top * 1.06, line.slow(i, 12 + v * v / 10, g, car.press || 0) * (Math.abs(state.shift) > 1 ? 0.92 : 1), hold), over = v - may; state.may = may; let push = over < -0.6 ? 1 : over < 0.3 ? 0.35 : over < 0.8 ? 0 : -clamp(over * 0.35, 0.15, 1);
  if (Math.abs(err) > 0.9 && v > 7) push = Math.min(push, -0.4); else if (Math.abs(err) > 0.5) push = Math.min(push, 0.55); if (Math.abs(car.slide) > 0.3 && push > 0) push *= 0.6; if (v < 1.5 && push < 0) push = 0.3;
  return { move: [turn, push], a: false, wrong: Math.cos(here - at.yaw) < -0.3 };
}

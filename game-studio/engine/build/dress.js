// World dressing: what lies about, put there by rules that know why. A barrel stands where the eave drips, a broom by the door, leaves where the
// wind drops them, stones along the water's edge, the big ones in it and the small ones up the bank.
//
//   const F = readWorld(doc, manifest);                    // walls, doors, ways, water, trees, and what must stay free
//   (read: readWorld(doc, manifest, KIT), where a place is dressed in several goes: what is put down does not change what was read)
//   const r = dress(doc, { rules: 'living', density: 0.5, seed: 1, near: { x, z, r } }, manifest);      -> { ops, things, scattered, why }
//   const c = undress(doc);                                -> ops that take all of it away again and nothing else
//
// A set of rules is a document ("arcadia.dress/1"); its conditions are the same sums in words the houses' rules use (grammar.js), never code:
//   { schema, id, name, about, rules: [{ put: 'barrel', where: 'wall', when: 'corner < 1.1 && eave > 0.3', chance: 0.4, out: 0.05, apart: 2, set: { full: 'water' }, why: '...' }, ...] }
//   put: a thing of props.js     scatter: leaves, moss, pebbles, stones, tread (small things by the hundred, kept as one thing in the world)
//   where: wall (along every wall), corner (of a house), way (beside a way), shore, tree, open (round about a house), between (two walls that face each other), door
// What a condition may ask: house (its rule set), side ('front', ...), front, door (metres along the wall to the nearest door), corner (metres to the end of the
// wall), len, eave (how far the roof stands out), clear (metres of room before the wall), way, water, tree (metres to the nearest), up (at the shore: metres above the water), wind (1: it blows onto this
// wall, -1: this is its lee), slope (metres up and down under the place), high (how high the house is), n (how many houses there are).
//
// Every place a rule could use has a number of its own, drawn from where it is: the density from which on it is used. So the slider adds and takes
// away, and never moves what is there; the same seed gives the same dressing; and nothing is put on a way, before a door, on a start or a goal.
// What is put down carries the mark `c.dressing`, and by that mark it is found again.
import { rng, clamp } from '../math.js';
import { createTerrain } from '../terrain.js';
import { sum } from './grammar.js';
import { raise } from './raise.js';
import { mul, at, turned, point, hash3 } from './solid.js';
import { PROPS } from './props.js';
import { useRules } from './kinds.js';
import { crosses } from './town.js';

export const DRESS_SCHEMA = 'arcadia.dress/1', SCATTERS = ['leaves', 'moss', 'pebbles', 'stones', 'tread'];
const RAD = Math.PI / 180, WHERE = ['wall', 'corner', 'way', 'shore', 'tree', 'open', 'between', 'door'], r2 = (v) => Math.round(v * 100) / 100, r3 = (v) => Math.round(v * 1000) / 1000;
const mixed = (a, b) => (Math.imul((a | 0) + 1, 0x9E3779B1) ^ Math.imul((b | 0) + 7, 0x85EBCA6B)) >>> 0;

// ------------------------------------------------------------------------------------------------ what is there
// what of a house stands outside its own walls and low enough to be walked into: a porch, steps, a stone before the door, the leaves of open doors
function skirts(b) {
  if (b.skirts) return b.skirts; const W = b.lot[0] / 2, D = b.lot[2] / 2, out = [];
  for (const p of b.parts) { if (p.part === 'roof' || p.part === 'mould' || p.part === 'awning') continue; let [w, h, d] = p.s, x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9, y0 = 1e9; const more = p.part === 'door' && !p.a.slide && p.a.open > 0.15 ? w / (p.a.leaves || 1) : 0; for (let c = 0; c < 8; c++) { const q = point(p.m, c & 1 ? w + more : -more, c & 2 ? h : 0, c & 4 ? d + more * (p.a.swing > 140 ? 0.35 : 1) : 0); x0 = Math.min(x0, q[0]); x1 = Math.max(x1, q[0]); z0 = Math.min(z0, q[2]); z1 = Math.max(z1, q[2]); y0 = Math.min(y0, q[1]); } if (y0 > 1.7) continue; if (x0 < -W - 0.09 || x1 > W + 0.09 || z0 < -D - 0.09 || z1 > D + 0.09) out.push([x0, z0, x1, z1]); }
  return b.skirts = out;
}
const HOLD = { player: 1.8, bot: 1, pickup: 0.6, trigger: 0.8, zone: 0, mover: 0.8, talk: 1.1, sling: 1.6 };

export function readWorld(doc, manifest = { assets: {} }, KIT) {
  useRules(KIT, doc);
  const T = createTerrain(doc.settings.ground), F = { T, half: T.half ?? (doc.settings.ground?.size ?? 90) / 2, houses: [], walls: [], doors: [], ways: [], trees: [], blocks: [], gaps: [], hold: [], shore: [], water: T.water ?? null, wind: windOf(doc) }, flat = (x, z) => T.heightAt(x, z);
  for (const id of doc.order) {
    const e = doc.entities[id]; if (e.hidden || e.c?.dressing) continue; const K = KIT[e.kind], M = mul(at(...e.pos), turned(1, (e.rot?.[1] || 0) * RAD)), k = e.scale || 1;
    for (const name in HOLD) if (e.c?.[name]) { const c = e.c[name], r = HOLD[name] + (name === 'pickup' || name === 'trigger' || name === 'talk' ? Math.min(6, c.reach || 0) : name === 'zone' ? 0 : 0); if (r) F.hold.push([e.pos[0], e.pos[2], r]); if (name === 'mover' && c.to) for (let i = 1; i <= 4; i++) F.hold.push([e.pos[0] + c.to[0] * i / 4, e.pos[2] + c.to[2] * i / 4, r]); }
    if (/^figure:|^item:/.test(e.kind) && !e.c?.player) F.hold.push([e.pos[0], e.pos[2], 0.9]);
    if (K?.rules || K?.town) {
      let made; try { const ctx = { keep: () => true, heightAt: (x, z) => { const q = point(M, x, 0, z); return flat(q[0], q[2]) - e.pos[1]; }, water: F.water == null ? null : F.water - e.pos[1] }; made = K.read ? K.read(e.p, ctx) : K.make(e.p, ctx).raised; } catch { continue; }
      if (K.town) { const c = Math.cos((e.rot?.[1] || 0) * RAD), s = Math.sin((e.rot?.[1] || 0) * RAD); const to = (f) => { const q = point(M, f.x, 0, f.z); return { x: q[0], z: q[2], w: f.w, d: f.d, c: f.c * c - f.s * s, s: f.s * c + f.c * s, ...(f.plinth ? { plinth: true } : {}) }; }; for (const h of made.houses) house(id, h.set, h.b, mul(M, h.m), h.edge); for (const f of made.feet) F.blocks.push(to(f)); for (const f of made.gaps) F.gaps.push(to(f));      // (plinths, and the steps up to doors)
        const C = made.plan.C; if (C.length > 1) F.ways.push({ id, half: made.plan.way / 2, kind: K.surface, line: C.filter((_, i) => i % 2 === 0 || i === C.length - 1).map((c) => { const q = point(M, c.x, 0, c.z); return [q[0], q[2]]; }) }); }
      else house(id, K.rules, made, M);
      continue;
    }
    if (/^plant:|greattree/.test(e.kind)) { if (!/shrub|boulder/.test(e.kind)) F.trees.push([e.pos[0], e.pos[2], /bamboo/.test(e.kind) ? 1.2 : 3.2]); F.hold.push([e.pos[0], e.pos[2], /shrub|boulder/.test(e.kind) ? 0.9 : 0.6]); continue; }
    if (e.kind.startsWith('mark:') || e.kind === 'nature:belt') continue;
    // anything else that stands there: a box of its size
    let size = manifest.assets?.[e.kind.slice(6)]?.size; if (!size && K) try { size = K.make(e.p, { keep: () => true, heightAt: () => 0 }).def?.size; } catch { size = null; } if (!size) continue; const w = size[0] * k, h = size[1] * k, d = size[2] * k; if (e.pos[1] + h - flat(e.pos[0], e.pos[2]) < 0.12) continue;
    F.blocks.push({ x: e.pos[0], z: e.pos[2], w, d, c: Math.cos((e.rot?.[1] || 0) * RAD), s: Math.sin((e.rot?.[1] || 0) * RAD) });
    if (h > 2 && w > 2 && d > 1.8 && e.body !== 'dynamic' && !/bridge|pier|tree/.test(e.kind)) { const b = { lot: [w, h, d], marks: [], size: [w, h, d], parts: [] }; walls(id, e.kind, b, M); }
  }
  // the water's edge near anything that was built: a net of places a metre and a bit apart, how high each lies over the water and how far it is from it
  if (F.water != null && F.houses.length) { const seen = new Set(); for (const h of F.houses) for (let i = -22; i <= 22; i++) for (let j = -22; j <= 22; j++) { const gx = Math.round(h.x / 1.25) + i, gz = Math.round(h.z / 1.25) + j, key = gx + ',' + gz; if (seen.has(key) || i * i + j * j > 484) continue; seen.add(key); const jx = (gx + (hash3(gx, gz, 1) - 0.5) * 0.9) * 1.25, jz = (gz + (hash3(gx, gz, 2) - 0.5) * 0.9) * 1.25, up = flat(jx, jz) - F.water; if (up <= -0.3 || up >= 1.2) continue; let off = up < 0 ? 0 : 9; for (let q = 0.5; q <= 3.5 && off > 8; q += 0.5) for (let a = 0; a < 8; a++) if (flat(jx + Math.cos(a * 0.785) * q, jz + Math.sin(a * 0.785) * q) < F.water) { off = q; break; } if (off < 8) F.shore.push([jx, jz, up, off]); } }
  return F;
  function house(id, set, b, m, edge = null) { F.houses.push({ id, set, b, m, x: m[9], z: m[11], high: b.size[1] }); F.blocks.push({ x: m[9], z: m[11], w: b.lot[0], d: b.lot[2], c: m[0], s: -m[2], open: set === 'gate' || /bridge$/.test(set) }); for (const [x0, z0, x1, z1] of skirts(b)) { const q = point(m, (x0 + x1) / 2, 0, (z0 + z1) / 2); F.blocks.push({ x: q[0], z: q[2], w: x1 - x0, d: z1 - z0, c: m[0], s: -m[2] }); } walls(id, set, b, m, edge); }
  // (edge: how far the plinth stands out before each wall, for a house that has one)
  function walls(id, set, b, m, edge = null) {
    const W = b.lot[0] / 2, D = b.lot[2] / 2, eave = b.marks.find((k) => k.mark === 'eave')?.a?.out ?? 0.2, first = F.doors.length;
    for (const k of b.marks) if (k.mark === 'door') { const w = mul(m, k.m), p = point(w, k.s[0] / 2, 0, 0); F.doors.push({ id, set, x: p[0], z: p[2], n: [w[6], w[8]], w: k.s[0], l: point(k.m, k.s[0] / 2, 0, 0) }); }
    if (/bridge$|wall$/.test(set) && set !== 'castlewall') return; for (const [side, a, q, n] of [['front', [-W, D], [W, D], [0, 1]], ['back', [W, -D], [-W, -D], [0, -1]], ['right', [W, D], [W, -D], [1, 0]], ['left', [-W, -D], [-W, D], [-1, 0]]]) {
      const A = point(m, a[0], 0, a[1]), B = point(m, q[0], 0, q[1]), N = [m[0] * n[0] + m[6] * n[1], m[2] * n[0] + m[8] * n[1]], len = Math.hypot(B[0] - A[0], B[2] - A[2]), ux = (B[0] - A[0]) / len, uz = (B[2] - A[2]) / len;
      F.walls.push({ id, set, side, a: [A[0], A[2]], u: [ux, uz], n: N, len, edge: edge?.[side] ?? 0, y: m[10], eave, high: b.size[1], doors: F.doors.slice(first).filter((d) => d.n[0] * N[0] + d.n[1] * N[1] > 0.7).map((d) => { const t = (d.x - A[0]) * ux + (d.z - A[2]) * uz; return [t - d.w / 2, t + d.w / 2]; }) });
    }
  }
}
// where the wind blows to: the world says how strong it is, not whence, so its name decides, and always in the same way
function windOf(doc) { const s = String(doc.meta?.name || 'x'); let h = 7; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0; const a = (h % 360) * RAD; return [Math.cos(a), Math.sin(a)]; }
const toLine = (L, x, z) => { let d = 1e9; for (let i = 1; i < L.length; i++) { const [ax, az] = L[i - 1], [bx, bz] = L[i], ux = bx - ax, uz = bz - az, l = ux * ux + uz * uz || 1, t = clamp(((x - ax) * ux + (z - az) * uz) / l, 0, 1); d = Math.min(d, Math.hypot(x - ax - ux * t, z - az - uz * t)); } return d; };

// ------------------------------------------------------------------------------------------------ putting it there
const LANE = 0.35;      // metres at either side of a way that something may stand on; the rest of it stays free
export function checkDress(D) {
  const bad = [], say = (m) => { if (bad.length < 12) bad.push(m); }; if (!D || typeof D !== 'object' || !Array.isArray(D.rules)) return { ok: false, problems: ['a set of dressing rules is { "schema": "arcadia.dress/1", "name": "...", "rules": [ ... ] }'] }; if (D.schema !== DRESS_SCHEMA) say(`the schema should be "${DRESS_SCHEMA}"`); if (D.rules.length > 80) say('at most 80 rules');
  D.rules.slice(0, 80).forEach((q, i) => { const n = `rule ${i + 1}`; if (!q || typeof q !== 'object') { say(`${n} is not a rule`); return; } if (!q.put === !q.scatter) say(`${n} says either "put" or "scatter"`); if (q.put && !Object.hasOwn(PROPS, q.put)) say(`${n}: there is nothing called "${String(q.put).slice(0, 30)}" to put; there are ${Object.keys(PROPS).join(', ')}`); if (q.scatter && !SCATTERS.includes(q.scatter)) say(`${n}: what can be scattered is ${SCATTERS.join(', ')}`); if (!WHERE.includes(q.where)) say(`${n}: "where" is one of ${WHERE.join(', ')}`); for (const v of [q.when, q.chance, q.out, ...Object.values(q.set || {})]) if (typeof v === 'string' && !(typeof v === 'string' && /^[a-z]+$/.test(v))) try { sum(v[0] === '=' ? v.slice(1) : v); } catch (e) { say(`${n}: ${e.message}`); } });
  return { ok: !bad.length, problems: bad };
}

export function dress(doc, o = {}, manifest, KIT) {
  const D = typeof o.rules === 'object' && o.rules ? o.rules : Object.hasOwn(DRESSINGS, o.rules || '') ? DRESSINGS[o.rules] : DRESSINGS[suits(doc)], C = checkDress(D); if (!C.ok) throw new Error('dressing: ' + C.problems.join('; ')); const F = o.read || readWorld(doc, manifest, KIT), seed = (o.seed ?? 1) | 0, density = clamp(o.density ?? 0.5, 0, 1), near = o.near, mine = o.things ? new Set(o.things) : null, all = [], top = (x, z) => F.T.heightAt(x, z);
  const edge = (x, z) => { let d = 99; for (const w of F.ways) d = Math.min(d, toLine(w.line, x, z) - w.half); return d; }, toTree = (x, z) => { let d = 99; for (const t of F.trees) d = Math.min(d, Math.hypot(x - t[0], z - t[1])); return d; }, toWater = (x, z) => { if (F.water == null) return 99; let d = 99; for (const s of F.shore) if (Math.abs(s[0] - x) < d && Math.abs(s[1] - z) < d) d = Math.min(d, Math.hypot(s[0] - x, s[1] - z)); return d; };
  const clear = (w, u) => { w.near ||= F.blocks.filter((b) => !b.open && !b.plinth && Math.hypot(b.x - w.a[0] - w.u[0] * w.len / 2, b.z - w.a[1] - w.u[1] * w.len / 2) < w.len / 2 + 9 + Math.hypot(b.w, b.d) / 2); const x = w.a[0] + w.u[0] * u, z = w.a[1] + w.u[1] * u; for (let q = 0.3; q < 8; q += 0.3) { const p = { x: x + w.n[0] * q, z: z + w.n[1] * q, w: 0.05, d: 0.05, c: 1, s: 0 }; if (w.near.some((b) => crosses(p, b))) return q; } return 8; };
  const put = (rule, i, key, names, place) => {      // one place a rule could use: the draw it gets, and from which density on it is used
    const R = rng(mixed(mixed(seed, i * 977 + 13), Math.floor(hash3(key[0], key[1], key[2] ?? 0) * 1e9))), e = (id) => (id in names ? (typeof names[id] === 'function' ? (names[id] = names[id]()) : names[id]) : id === 'n' ? F.houses.length : undefined), first = R(); let ok; try { ok = rule.when === undefined || sum(rule.when)(e, R); if (!ok) return; const c = clamp(+sum(rule.chance ?? 0.5)(e, R), 0, 0.999), from = c <= 0 ? 9 : Math.log(1 - first * 0.9999) / (2 * Math.log(1 - c)); if (from > density) return; all.push({ from, rule, i, names, e, R, ...place }); } catch (err) { throw new Error(`dressing rule ${i + 1}: ${err.message}`); }
  };
  const inside = (x, z) => Math.abs(x) < F.half - 1 && Math.abs(z) < F.half - 1 && (!near || Math.hypot(x - near.x, z - near.z) < near.r);
  D.rules.forEach((rule, i) => {
    const step = rule.step || 1.5;
    if (rule.where === 'wall') for (const w of F.walls) { if (mine && !mine.has(w.id)) continue; const n = Math.max(1, Math.round(w.len / step)); for (let k = 0; k < n; k++) { const u = (k + 0.15 + 0.7 * hash3(w.a[0] + k, w.a[1], i)) / n * w.len, x = w.a[0] + w.u[0] * u, z = w.a[1] + w.u[1] * u; if (!inside(x, z)) continue; put(rule, i, [x, z, k], { house: w.set, side: w.side, front: w.side === 'front' ? 1 : 0, len: w.len, eave: w.eave, high: w.high, corner: Math.min(u, w.len - u), door: () => Math.min(99, ...w.doors.map(([a, b]) => Math.max(a - u, u - b, 0))), clear: () => clear(w, u), way: () => edge(x + w.n[0] * 0.5, z + w.n[1] * 0.5), tree: () => toTree(x, z), water: () => toWater(x, z), wind: -(w.n[0] * F.wind[0] + w.n[1] * F.wind[1]), slope: 0 }, { wall: w, u, x, z }); } }
    if (rule.where === 'corner') for (const w of F.walls) { if (mine && !mine.has(w.id)) continue; const x = w.a[0] + (w.n[0] - w.u[0]) * 0.7, z = w.a[1] + (w.n[1] - w.u[1]) * 0.7; if (inside(x, z)) put(rule, i, [x, z, 5], { house: w.set, side: w.side, front: w.side === 'front' ? 1 : 0, len: w.len, eave: w.eave, high: w.high, corner: 0, door: () => Math.min(99, ...w.doors.map(([a]) => Math.max(0, a))), clear: () => clear(w, 0.3), way: () => edge(x, z), tree: () => toTree(x, z), water: () => toWater(x, z), wind: -(w.n[0] * F.wind[0] + w.n[1] * F.wind[1]), slope: 0 }, { x, z, yaw: Math.atan2(w.n[0], w.n[1]) }); }
    if (rule.where === 'door') for (const d of F.doors) { if (mine && !mine.has(d.id) || !inside(d.x, d.z)) continue; put(rule, i, [d.x, d.z, 3], { house: d.set, way: () => edge(d.x, d.z), tree: () => toTree(d.x, d.z), water: () => toWater(d.x, d.z), wind: 0, slope: 0, door: 0, len: d.w }, { x: d.x, z: d.z, door: d, yaw: Math.atan2(d.n[0], d.n[1]) }); }
    if (rule.where === 'way') for (const w of F.ways) { if (mine && !mine.has(w.id)) continue; let gone = 0; for (let k = 1; k < w.line.length; k++) { const [ax, az] = w.line[k - 1], [bx, bz] = w.line[k], l = Math.hypot(bx - ax, bz - az); gone += l; if (gone < step) continue; gone = 0; for (const s of [1, -1]) { const nx = (bz - az) / l * s, nz = -(bx - ax) / l * s, q = w.half + 0.32, x = bx + nx * q, z = bz + nz * q; if (inside(x, z)) put(rule, i, [x, z, s], { house: '', way: 0.3, tree: () => toTree(x, z), water: () => toWater(x, z), wind: 0, slope: 0, door: () => Math.min(...F.doors.map((d) => Math.hypot(d.x - x, d.z - z)), 99), corner: 99, len: l }, { x, z, yaw: Math.atan2(-nx, -nz) }); } } }
    if (rule.where === 'shore') for (const [x, z, up, off] of F.shore) if (inside(x, z)) put(rule, i, [x, z, 8], { up, water: off, house: () => F.houses.reduce((a, h) => (Math.hypot(h.x - x, h.z - z) < a[0] ? [Math.hypot(h.x - x, h.z - z), h.set] : a), [1e9, ''])[1], way: () => edge(x, z), tree: () => toTree(x, z), door: () => Math.min(...F.doors.map((d) => Math.hypot(d.x - x, d.z - z)), 99), wind: 0, slope: 0 }, { x, z, wet: true });
    if (rule.where === 'tree') for (const [tx, tz, r] of F.trees) for (let k = 0; k < (rule.many || 3); k++) { const a = (k + hash3(tx, tz, k)) * 2.4, q = r * (0.35 + 0.8 * hash3(tz, tx, k)), x = tx + Math.cos(a) * q + F.wind[0] * r * 0.25, z = tz + Math.sin(a) * q + F.wind[1] * r * 0.25; if (inside(x, z)) put(rule, i, [x, z, k], { house: '', tree: q, way: () => edge(x, z), water: () => toWater(x, z), door: 99, wind: 0, slope: 0 }, { x, z }); }
    if (rule.where === 'open') for (const h of F.houses) { if (mine && !mine.has(h.id)) continue; for (let k = 0; k < (rule.many || 4); k++) { const a = (k + hash3(h.x, h.z, k + i)) / (rule.many || 4) * Math.PI * 2, q = Math.hypot(h.b.lot[0], h.b.lot[2]) / 2 + 0.6 + 2.6 * hash3(h.z, h.x, k + i), x = h.x + Math.cos(a) * q, z = h.z + Math.sin(a) * q; if (inside(x, z)) put(rule, i, [x, z, k], { house: h.set, high: h.high, way: () => edge(x, z), tree: () => toTree(x, z), water: () => toWater(x, z), door: () => Math.min(...F.doors.map((d) => Math.hypot(d.x - x, d.z - z)), 99), wind: 0, slope: 0 }, { x, z }); } }
    if (rule.where === 'between') F.walls.forEach((w, a) => { if (mine && !mine.has(w.id)) return; for (let b = a + 1; b < F.walls.length; b++) { const q = F.walls[b]; if (q.n[0] * w.n[0] + q.n[1] * w.n[1] > -0.93) continue; const u = w.len * (0.25 + 0.5 * hash3(w.a[0], q.a[1], 4)), x = w.a[0] + w.u[0] * u, z = w.a[1] + w.u[1] * u, t = (x - q.a[0]) * q.u[0] + (z - q.a[1]) * q.u[1], x2 = q.a[0] + q.u[0] * t, z2 = q.a[1] + q.u[1] * t, l = Math.hypot(x2 - x, z2 - z); if (t < 0.4 || t > q.len - 0.4 || l < 2 || l > 8 || (x2 - x) * w.n[0] + (z2 - z) * w.n[1] < l * 0.97 || !inside(x, z)) continue; let cut = false; for (let s = 0.12; s < 0.9 && !cut; s += 0.06) { const p = { x: x + (x2 - x) * s, z: z + (z2 - z) * s, w: 0.1, d: 0.1, c: 1, s: 0 }; cut = F.blocks.some((o2) => !o2.open && crosses(p, o2) && Math.hypot(o2.x - (w.a[0] + w.u[0] * w.len / 2), o2.z - (w.a[1] + w.u[1] * w.len / 2)) > 0.01 && (o2.w > 2 && o2.d > 2)); } if (cut) continue; put(rule, i, [x, z, b], { house: w.set, other: q.set, high: Math.min(w.high, q.high), len: l, way: () => edge((x + x2) / 2, (z + z2) / 2), door: 99, tree: 99, water: 99, wind: 0, slope: 0 }, { x: (x + x2) / 2, z: (z + z2) / 2, line: [x, z, x2, z2, l], base: Math.max(w.y, q.y) }); } });
  });
  // the ones wanted soonest are put down first, so what is there at a low density is there at a high one
  all.sort((a, b) => a.from - b.from || a.i - b.i || a.x - b.x || a.z - b.z); const ops = [], done = [], spots = Object.fromEntries(SCATTERS.map((s) => [s, []])), counts = new Map(), why = [], thing = {};
  const doors = F.doors.map((d) => ({ x: d.x + d.n[0] * 0.55, z: d.z + d.n[1] * 0.55, w: d.w + 0.24, d: 1.5, c: d.n[1], s: d.n[0] })), free = (r, wet, on) => {
    if (corners(r).some(([x, z]) => Math.abs(x) > F.half - 0.6 || Math.abs(z) > F.half - 0.6 || (F.water != null && !wet && top(x, z) < F.water + 0.06))) return false; if (F.blocks.some((b) => !(on && b.plinth) && crosses(r, b, -0.02)) || F.gaps.some((g) => crosses(r, g)) || doors.some((d) => crosses(r, d)) || done.some((d) => crosses(r, d, 0.04))) return false; const R = Math.hypot(r.w, r.d) / 2; if (F.hold.some(([x, z, q]) => Math.hypot(x - r.x, z - r.z) < q + R * 0.8)) return false; for (const w of F.ways) if (corners(r).some(([x, z]) => toLine(w.line, x, z) < w.half - LANE)) return false; return true;
  };
  for (const p of all) {
    const { rule, R, e } = p, value = (v) => (typeof v === 'string' ? (v[0] === '=' ? sum(v.slice(1))(e, R) : /^[a-z]+$/.test(v) ? v : sum(v)(e, R)) : v);
    if (rule.scatter) { const S = spots[rule.scatter], many = Math.max(1, Math.round(value(rule.many2 ?? 6))), r = +value(rule.reach ?? 0.5), o2 = p.wall ? r * 0.55 + p.wall.edge + (value(rule.out) || 0) : 0, x = p.x + (p.wall ? p.wall.n[0] * o2 : 0), z = p.z + (p.wall ? p.wall.n[1] * o2 : 0); if (S.length >= 380) continue;
      if (rule.scatter === 'tread') { const w = nearestWay(F, p.x, p.z); if (!w || w[2] > 16 || w[2] < 0.4) continue; const l = Math.max(1, Math.ceil(w[2] / 0.8)); for (let k = 0; k <= l; k++) S.push([r2(p.x + (w[0] - p.x) * k / l), r2(p.z + (w[1] - p.z) * k / l), 0.5, 0]); tell(rule); continue; }
      if (F.blocks.some((b) => !b.open && crosses({ x, z, w: 0.05, d: 0.05, c: 1, s: 0 }, b)) || Math.abs(x) > F.half - 1 || Math.abs(z) > F.half - 1) continue; if (rule.scatter === 'stones' && (F.ways.some((w) => toLine(w.line, x, z) < w.half + 0.4) || doors.some((d) => crosses({ x, z, w: 0.8, d: 0.8, c: 1, s: 0 }, d)) || F.hold.some(([hx, hz, q]) => Math.hypot(hx - x, hz - z) < q + 0.5) || F.houses.some((h) => /bridge/.test(h.set) && Math.hypot(h.x - x, h.z - z) < h.b.lot[0] / 2 + 1))) continue; S.push([r2(x), r2(z), r2(r), many]); tell(rule); continue; }
    const had = counts.get(p.i) || 0; if (had >= (rule.most ?? 40)) continue; const doc2 = PROPS[rule.put], q = { seed: Math.floor(R() * 9999) }; for (const [k, v] of Object.entries(rule.set || {})) q[k] = typeof value(v) === 'number' ? r2(value(v)) : value(v); if (p.line) { q.width = r2(p.line[4] - 0.06); } const full = { ...Object.fromEntries(Object.entries(doc2.settings).map(([k, f]) => [k, f.d])), ...q }, key = rule.put + JSON.stringify(full), lot = (thing[key] ||= raise(doc2, full).lot);
    let x = p.x, z = p.z, yaw = p.yaw ?? R() * Math.PI * 2, on = false; if (p.wall) { const w = p.wall, gap = value(rule.out) ?? 0.03; on = w.edge > 0 && gap + lot[2] < w.edge - 0.01;      // (on the plinth, if that is wide enough; else before it)
      const out = (on ? 0 : w.edge) + gap + lot[2] / 2, u = clamp(p.u, lot[0] / 2 + 0.05, Math.max(lot[0] / 2 + 0.05, w.len - lot[0] / 2 - 0.05)); if (w.len < lot[0] + 0.1) continue; x = w.a[0] + w.u[0] * u + w.n[0] * out; z = w.a[1] + w.u[1] * u + w.n[1] * out; yaw = Math.atan2(w.n[0], w.n[1]); }
    if (rule.turn === 'any') yaw += (R() - 0.5) * 6.28; else if (rule.turn) yaw += (R() - 0.5) * 2 * rule.turn * RAD; if (p.line) yaw = Math.atan2(-(p.line[3] - p.line[1]), p.line[2] - p.line[0]);
    const r = { x, z, w: lot[0], d: lot[2], c: Math.cos(yaw), s: Math.sin(yaw) }; let y;
    if (p.line) { const high = p.names.high; q.height = r2(clamp(high > 5.6 ? 4.05 : 2.5, 1.8, 5)); y = p.base; if (done.some((d) => d.line && Math.hypot(d.x - x, d.z - z) < 5)) continue; done.push({ x, z, w: 0.01, d: 0.01, c: 1, s: 0, line: true }); }
    else { if (rule.apart && done.some((d) => d.i === p.i && Math.hypot(d.x - x, d.z - z) < rule.apart)) continue; if (!free(r, false, on)) continue; const hs = [[x, z], ...corners(r)].map(([a, b]) => top(a, b)), lo = Math.min(...hs), hi = Math.max(...hs); if (on) y = p.wall.y; else { if (hi - lo > (rule.steep ?? 0.09)) continue; y = lo + onWay(F, x, z); if (hi - lo > 0.03) y = (lo + hi) / 2 - 0.015; } done.push({ ...r, i: p.i }); }
    counts.set(p.i, had + 1); ops.push({ op: 'add', entity: { kind: 'prop:' + rule.put, name: doc2.name, pos: [r3(x), r3(y), r3(z)], rot: [0, r2(((yaw / RAD) % 360 + 360) % 360), 0], p: q, c: { dressing: { by: D.id || 'own' }, ...(doc2.settings.lit && (q.lit ?? 1) > 0 ? { light: { color: [1, 0.72, 0.42], strength: 4, range: 5, when: 'at dusk', flicker: 0.06 } } : {}) } } }); tell(rule);
  }
  let scattered = 0; for (const [k, S] of Object.entries(spots)) if (S.length) { scattered += S.reduce((a, s) => a + s[3], 0); ops.push({ op: 'add', entity: { kind: 'dress:' + k, name: LAID[k], pos: [0, 0, 0], p: { spots: S, seed }, c: { dressing: { by: D.id || 'own' } } } }); }
  return { ops, things: ops.length, scattered, why, rules: D.id, facts: { houses: F.houses.length, walls: F.walls.length, doors: F.doors.length, ways: F.ways.length, trees: F.trees.length, shore: F.shore.length } };
  function tell(rule) { let w = why.find((q) => q.what === (rule.put || rule.scatter) && q.why === rule.why); if (!w) why.push(w = { what: rule.put || rule.scatter, why: rule.why || '', n: 0 }); w.n++; }
}
const corners = (r) => { const a = r.w / 2, b = r.d / 2; return [[-a, -b], [a, -b], [a, b], [-a, b]].map(([x, z]) => [r.x + r.c * x + r.s * z, r.z - r.s * x + r.c * z]); };
const onWay = (F, x, z) => { for (const w of F.ways) if (toLine(w.line, x, z) < w.half) return 0.02; return 0; };
function nearestWay(F, x, z) { let best = null; for (const w of F.ways) for (let i = 1; i < w.line.length; i++) { const [ax, az] = w.line[i - 1], [bx, bz] = w.line[i], ux = bx - ax, uz = bz - az, l = ux * ux + uz * uz || 1, t = clamp(((x - ax) * ux + (z - az) * uz) / l, 0, 1), px = ax + ux * t, pz = az + uz * t, d = Math.hypot(x - px, z - pz); if (!best || d < best[3]) { const k = d > w.half ? (d - w.half) / d : 0; best = [x + (px - x) * k, z + (pz - z) * k, Math.max(0, d - w.half), d]; } } return best; }
export const LAID = { leaves: 'Fallen leaves', moss: 'Moss', pebbles: 'Pebbles', stones: 'Stones at the water', tread: 'Trodden paths' };

// all of it away again: what carries the mark, and nothing else
export const dressed = (doc) => doc.order.filter((id) => doc.entities[id].c?.dressing);
export const undress = (doc) => dressed(doc).map((id) => ({ op: 'remove', id }));
// which of our sets suits a world, by what stands in it
export function suits(doc) { const k = doc.order.map((id) => doc.entities[id].kind); if (k.some((v) => v === 'house:shed' || v === 'town:quay')) return 'harbour'; if (k.some((v) => v.startsWith('town:') || /^house:(townhouse|shop|farmhouse|brickhouse|cottage|storehouse)$/.test(v))) return 'living'; return k.includes('house:teahouse') || k.includes('hamlet:teahouse') ? 'garden' : 'living'; }

// ------------------------------------------------------------------------------------------------ rule sets
const HOME = "(house == 'townhouse' || house == 'shop' || house == 'farmhouse' || house == 'storehouse' || house == 'cottage' || house == 'brickhouse' || house == 'shed')", OLD = "(house == 'townhouse' || house == 'shop' || house == 'farmhouse' || house == 'storehouse')";
const GROUND = [
  { scatter: 'leaves', where: 'wall', when: 'wind > 0.35 && clear > 0.6', chance: 0.4, reach: 0.55, many2: 'int(5, 12)', step: 1.8, why: 'The wind drops its leaves at the foot of the walls it blows against.' },
  { scatter: 'leaves', where: 'tree', many: 5, chance: 0.6, reach: 1.1, many2: 'int(8, 18)', why: 'Leaves lie under the trees they fell from, a little downwind.' },
  { scatter: 'moss', where: 'wall', when: "wind < -0.2 && side != 'front' && door > 1", chance: 0.4, reach: 0.4, many2: 'int(4, 9)', step: 1.2, why: 'Moss grows where neither wind nor feet come.' },
  { scatter: 'stones', where: 'shore', when: 'up < 0.12', chance: 0.32, reach: 0.7, many2: 'int(1, 3)', why: 'The water has washed the big stones bare and left them at its edge.' },
  { scatter: 'pebbles', where: 'shore', when: 'water < 2.6', chance: 0.5, reach: 0.8, many2: 'int(6, 18) * (1.1 - water / 3)', why: 'Pebbles lie up the bank, smaller the further from the water.' },
  { scatter: 'moss', where: 'shore', when: 'water > 0.4 && water < 2.6', chance: 0.14, reach: 0.6, many2: 'int(3, 7)', why: 'It is damp enough for moss just above the water.' },
  { scatter: 'tread', where: 'door', when: 'way > 0.6 && way < 14', chance: 0.95, why: 'Whoever lives here has trodden a path from the door to the way.' },
];
export const DRESSINGS = {
  living: { schema: DRESS_SCHEMA, id: 'living', name: 'Lived in', about: 'A place where people live and work: rain barrels, brooms, firewood under the eaves, washing, lanterns along the way.', rules: [
    { put: 'broom', where: 'wall', when: `${HOME} && door > 0.05 && door < 0.8`, step: 0.6, chance: 0.4, out: 0.02, apart: 5, turn: 4, why: 'The step is swept every morning, and the broom stays by the door.' },
    { put: 'barrel', where: 'wall', when: `${HOME} && corner < 1 && eave > 0.25 && door > 0.4`, step: 0.9, chance: 0.3, out: 0.05, apart: 4, set: { full: 'water', big: '=rand(0.85, 1.1)' }, turn: 180, why: 'Rain runs off the eave at a corner, and a barrel catches it.' },
    { put: 'firewood', where: 'wall', when: `${HOME} && side != 'front' && clear > 1.1 && door > 1.2 && len > 2.4`, chance: 0.3, out: 0.06, apart: 3, set: { width: '=rand(1.1, 2.2)', height: '=rand(0.7, 1.15)' }, why: 'Wood dries under the eave, out of the way of the door.' },
    { put: 'pots', where: 'wall', when: `${HOME} && front && door > 0.25 && door < 3 && clear > 0.8`, chance: 0.34, out: 0.06, apart: 2.4, set: { width: '=rand(0.6, 1.4)' }, why: 'Somebody likes flowers, and waters them on the way in.' },
    { put: 'bench', where: 'wall', when: `${HOME} && front && door > 0.5 && clear > 1.4`, chance: 0.2, out: 0.05, apart: 6, set: { width: '=rand(1.2, 1.7)' }, why: 'One sits in the sun before the house of an evening.' },
    { put: 'baskets', where: 'wall', when: "house == 'shop' && front && door < 4", chance: 0.6, out: 0.5, apart: 3, why: 'What is in season stands before the counter.' },
    { put: 'sacks', where: 'wall', when: "(house == 'shop' || house == 'storehouse' || house == 'farmhouse') && door > 0.3 && door < 2.6", chance: 0.34, out: 0.05, apart: 5, why: 'Sacks were brought to the door and are not yet carried in.' },
    { put: 'jars', where: 'wall', when: `${OLD} && door > 0.4 && eave > 0.4 && side != 'back'`, chance: 0.16, out: 0.08, apart: 5, why: 'What keeps, keeps in jars, in the shade of the eave.' },
    { put: 'crates', where: 'wall', when: "(house == 'shop' || house == 'storehouse' || house == 'brickhouse') && door > 0.5 && clear > 1.3", chance: 0.24, out: 0.05, apart: 6, turn: 5, why: 'Goods come in crates, and the crates are kept.' },
    { put: 'ladder', where: 'wall', when: `${HOME} && side != 'front' && clear > 1.3 && door > 1`, chance: 0.1, out: 0.02, apart: 12, most: 6, set: { height: '=rand(2.2, 2.9)' }, why: 'Somebody was on the roof, and will be again.' },
    { put: 'bucket', where: 'wall', when: "(house == 'well' || door < 1.4) && clear > 0.6", step: 1, chance: 0.18, out: 0.1, apart: 4, turn: 180, why: 'A bucket is left where water is drawn or carried in.' },
    { put: 'cart', where: 'open', when: "(house == 'farmhouse' || house == 'storehouse' || house == 'shop' || house == 'shed') && way > 0.2 && way < 6 && door > 2", chance: 0.24, apart: 12, most: 5, steep: 0.16, why: 'A cart stands near where it is loaded, off the way.' },
    { put: 'washing', where: 'between', when: 'len > 2.4 && len < 7.5', chance: 0.16, most: 6, why: 'Two houses share a line across the gap between them.' },
    { put: 'lamppost', where: 'way', step: 7, when: 'door > 1.6', chance: 0.45, apart: 8, why: 'A way is lit where one has to see it.' },
    ...GROUND] },
  garden: { schema: DRESS_SCHEMA, id: 'garden', name: 'Garden by the water', about: 'A garden that is looked after: a stone lantern or two, a broom, a bucket, moss, stones along the water.', rules: [
    { put: 'stonelamp', where: 'shore', when: 'water > 0.9 && water < 2.6 && door > 3', chance: 0.06, apart: 7, most: 3, steep: 0.2, set: { big: '=rand(0.85, 1.15)' }, turn: 'any', why: 'A lantern stands where its light falls on the water.' },
    { put: 'stonelamp', where: 'open', when: 'door > 1.5 && door < 7', chance: 0.35, apart: 9, most: 2, steep: 0.16, turn: 'any', why: 'A lantern shows the way to the door at night.' },
    { put: 'broom', where: 'wall', when: "door < 1.2 && side != 'front'", step: 0.6, chance: 0.5, out: 0.02, most: 1, why: 'The garden is swept before guests come.' }, { put: 'bucket', where: 'wall', when: "door < 2.2 && side != 'front'", step: 0.8, chance: 0.5, out: 0.1, most: 1, turn: 180, why: 'Water is carried in for the kettle.' },
    { put: 'pots', where: 'wall', when: "side == 'back' && door > 0.4", chance: 0.3, out: 0.08, most: 2, set: { width: 0.7 }, why: 'A pot or two by the back door.' }, { put: 'firewood', where: 'wall', when: "side == 'back' && door > 1.2 && len > 3", chance: 0.4, out: 0.06, most: 1, set: { width: 1.2, height: 0.7 }, why: 'The hearth wants wood.' },
    ...GROUND.map((q) => (q.scatter === 'moss' ? { ...q, chance: 0.55 } : q))] },
  harbour: { schema: DRESS_SCHEMA, id: 'harbour', name: 'Harbour', about: 'A working quay: ropes and posts, crates and barrels before the sheds, carts, sacks, lanterns.', rules: [
    { put: 'crates', where: 'wall', when: 'clear > 1.3 && door > 0.3', chance: 0.34, out: 0.06, apart: 3, turn: 6, why: 'What came by boat waits before the shed.' }, { put: 'barrel', where: 'wall', when: 'clear > 1 && door > 0.3', chance: 0.4, out: 0.06, apart: 0.8, turn: 180, set: { big: '=rand(0.9, 1.15)' }, why: 'Fish and oil are kept in barrels.' }, { put: 'sacks', where: 'wall', when: 'door > 0.3 && door < 3', chance: 0.24, out: 0.06, apart: 4, why: 'Salt comes in sacks.' },
    { put: 'ropes', where: 'way', step: 5, when: 'door > 1.5', chance: 0.4, apart: 4, why: 'There is always a rope to hand, and a post to tie it to.' }, { put: 'cart', where: 'open', when: 'way < 5 && door > 2', chance: 0.3, apart: 10, most: 5, steep: 0.16, why: 'A cart takes it from here.' }, { put: 'ladder', where: 'wall', when: "side != 'front' && clear > 1.2", chance: 0.12, out: 0.02, apart: 12, most: 4, why: 'Boards have to be tarred every spring.' }, { put: 'lamppost', where: 'way', step: 8, when: 'door > 1.6', chance: 0.5, apart: 9, why: 'Boats come in at night.' }, { put: 'bench', where: 'wall', when: 'clear > 1.4 && door > 0.6', chance: 0.12, out: 0.05, apart: 8, why: 'Nets are mended sitting down.' },
    ...GROUND] },
};

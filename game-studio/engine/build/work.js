// What is done with buildings by hand, by the chat and by an agent, in one place: each function looks at a world and answers with the commands
// that change it (world.js: store.apply), so whatever it does is one step to undo.
//
//   streetOps(doc, { rules, line, houses, sides, way, seed })          a street along a line of [x, z] places
//   takeApart(doc, id, KIT)                                            a town into its houses, a house into its named pieces, a piece into its posts and boards
//   dress / undress (dress.js)                                         what lies about, and all of it away again
import { createTerrain } from '../terrain.js';
import { mul, at, turned, point } from './solid.js';
import { toHex } from './stuff.js';
import { HOUSE, PART, partParams, useRules } from './kinds.js';
import { TOWN, TOWNS, smooth, drawnAt } from './town.js';
import { PARTS } from './parts.js';
export { dress, undress, dressed, suits, checkDress, readWorld, DRESSINGS } from './dress.js';

const RAD = Math.PI / 180, r2 = (v) => Math.round(v * 100) / 100, r3 = (v) => Math.round(v * 1000) / 1000;
const wrap = (d) => r2(((d % 360) + 540) % 360 - 180);

// ------------------------------------------------------------------------------------------------ a street
// line: places on the ground in the world, at least two. The street stands in the middle of its own line, at the height of the ground there.
// rules 'road': a road and no houses (roadkit.js: road:way), as wide as `way` says; closed: its end runs back into its beginning; kerbs in its bends
export const streetName = (rules) => (rules === 'road' ? 'Road' : TOWNS[rules || 'street']?.name || 'Street');
export function streetOps(doc, o = {}) {
  const rules = o.rules || 'street', road = rules === 'road', T = Object.hasOwn(TOWNS, rules) ? TOWNS[rules] : null; if (!T && !road) throw new Error(`there is no street called "${String(rules).slice(0, 40)}"; there are ${Object.keys(TOWNS).join(', ')}, road`);
  const L = (Array.isArray(o.line) ? o.line : []).map((p) => (Array.isArray(p) ? [+p[0], +(p.length > 2 ? p[2] : p[1])] : [+p?.x, +p?.z])).filter((p) => p.every(Number.isFinite)); if (L.length < 2) throw new Error('a street needs a line of at least two places on the ground, like [[-20, 0], [0, 3], [20, 0]]'); const C = smooth(L), long = C.length ? C[C.length - 1].s : 0; if (long < 4) throw new Error('that line is shorter than one house is wide');
  const x = r2(L.reduce((a, p) => a + p[0], 0) / L.length), z = r2(L.reduce((a, p) => a + p[1], 0) / L.length), H = createTerrain(doc.settings.ground).heightAt(x, z), p = { line: L.map(([a, b]) => [r2(a - x), r2(b - z)]) };
  if (road) return { ops: [{ op: 'add', entity: { kind: 'road:way', name: o.name || 'Road', pos: [x, r3(H), z], p: { ...p, ...(o.way ? { width: o.way } : {}), ...(o.closed ? { closed: true } : {}), ...(o.kerbs ? { kerbs: true } : {}) } } }], long: r2(long) };
  for (const k of ['houses', 'sides', 'way', 'apart', 'designs', 'seed', 'wear', 'lit']) if (o[k] !== undefined) p[k] = o[k]; return { ops: [{ op: 'add', entity: { kind: TOWN + rules, name: o.name || T.name, pos: [x, r3(H), z], p } }], long: r2(long) };
}

// ------------------------------------------------------------------------------------------------ taking apart
const rotOf = (m) => { const x = Math.asin(Math.max(-1, Math.min(1, -m[7]))), k = Math.abs(m[7]) < 0.99999; return [wrap(x / RAD), wrap((k ? Math.atan2(m[6], m[8]) : Math.atan2(-m[2], m[0])) / RAD), wrap((k ? Math.atan2(m[1], m[4]) : 0) / RAD)]; };
// a frame in the world as a thing's place and turning; [mx, my, mz]: which point of the frame the thing stands on
const placed = (M, mx, my, mz) => { const p = point(M, mx, my, mz); return { pos: p.map(r3), rot: rotOf(M) }; };
export function takeApart(doc, id, KIT) {
  const e = doc.entities[id]; if (!e) throw new Error(`nothing has the id "${id}"`); useRules(KIT, doc); const K = KIT[e.kind]; if (!K || !(K.town || K.rules || K.prop)) throw new Error(`"${e.name}" is not something that was built by rules`);
  const T = createTerrain(doc.settings.ground), k = e.scale || 1, q = (e.rot || [0, 0, 0]), M = mul(at(...e.pos), mul(turned(1, q[1] * RAD), mul(turned(0, q[0] * RAD), turned(2, q[2] * RAD)))), mine = e.c?.dressing ? { dressing: { ...e.c.dressing } } : {};
  const made = K.make(e.p, { keep: () => true, heightAt: (x, z) => { const w = point(M, x, 0, z); return T.heightAt(w[0], w[2]) - e.pos[1]; }, standAt: (x, z) => { const w = point(M, x, 0, z); return drawnAt(T, w[0], w[2]) - e.pos[1]; }, water: T.water == null ? null : T.water - e.pos[1] }).raised, ops = [], add = (kind, name, m, mid, p, c = {}) => ops.push({ op: 'add', entity: { kind, name, ...placed(m, ...mid), p, c: { ...mine, ...c } } });
  if (K.town) {      // its houses, each a thing of its own; the way stays, and the plinths and steps they stand on
    if (e.p.bare) throw new Error(`"${e.name}" is taken apart already: its houses stand by themselves`); const P = made.plan; made.houses.forEach((h, i) => { const r = P.houses.find((v) => Math.abs(v.x - h.m[9]) < 1e-6 && Math.abs(v.z - h.m[11]) < 1e-6), p = { ...P.designs[r.k].params }, f = mul(M, h.m); if (KIT[HOUSE + h.set].params.beside) { const on = (s) => P.houses.some((o) => o !== r && Math.hypot(o.x - r.x - r.c * s * (r.w + o.w) / 2, o.z - r.z + r.s * s * (r.w + o.w) / 2) < 1.6), l = on(-1), t = on(1); p.beside = l && t ? 'both' : l ? 'left' : t ? 'right' : 'none'; } add(HOUSE + h.set, `${KIT[HOUSE + h.set].label} ${i + 1}`, f, [0, 0, 0], p, KIT[HOUSE + h.set].comps ? structuredClone(KIT[HOUSE + h.set].comps) : {}); });
    return { ops: [...ops, { op: 'set', id, path: 'p.bare', value: true }], what: 'houses', things: ops.length };
  }
  const groups = [...new Set(made.parts.map((p) => p.group || 'Rest'))];
  if (K.rules && !e.p.only && groups.length > 1) {      // its named pieces: each is the same house by the same rules, of which only that piece stands
    for (const g of groups) { const lamp = made.marks.some((m) => m.mark === 'lamp' && (m.group || 'Rest') === g); ops.push({ op: 'add', entity: { kind: e.kind, name: `${e.name}: ${g.toLowerCase()}`.slice(0, 80), pos: [...e.pos], rot: [...e.rot], p: { ...structuredClone(e.p), only: g }, c: { ...mine, ...(lamp && e.c?.light ? { light: structuredClone(e.c.light) } : {}) } } }); }
    return { ops: [{ op: 'remove', id }, ...ops], what: 'pieces', things: ops.length };
  }
  if (made.parts.length > 400) throw new Error(`"${e.name}" is made of ${made.parts.length} parts; more than 400 are not taken apart at once`);
  for (const p of made.parts) { const f = mul(M, p.m), params = partParams(p.part), a = { size: p.s.map((v) => r3(Math.max(0.004, v))) }; for (const [name, fld] of Object.entries(PARTS[p.part].params)) { const v = p.a[name]; if (v === undefined) continue; if (fld.t === 'finish') { if (name === 'of') { a.stuff = v.name; a.color = v.c.map(r3); } else a[name] = v.text || `${v.name} ${toHex(v.c)}`; } else if (params[name]) a[name] = fld.t === 'bool' ? !!v : typeof v === 'number' ? r3(v) : v; } add(PART + p.part, KIT[PART + p.part].label, f, [p.s[0] / 2, 0, p.s[2] / 2], a); }
  return { ops: [{ op: 'remove', id }, ...ops], what: 'parts', things: ops.length };
}

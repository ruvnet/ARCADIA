// Houses, fields and mills put up inside a game by whoever plays it: "Can be put up" (c.raise, on a thing that waits hidden in the document) and "Building yard" (c.yard, on whatever opens the
// work when something sets it going). What a building costs, when people come to live there and when the place has grown into something are the rules of the settlement (settle.js), the same
// that run the game where one builds a town from above; where a thing may stand is asked here, by its own feet on the land. Nothing is made that the document does not hold: a house that is put
// up is a thing with a name, and whoever comes to live in it is a figure with a life of their own who waited too.
//
//   const R = createRaising(G, { list, host, at, fx, doc, P, named, setOff })      null when nothing here can be put up. It wraps the buttons, the hud and what is kept of a game
//   R.open     the yard has been set going      R.things     what can be put up, in the order it stands in the document      R.up     what stands already
//   R.choose(T | null)     one of them is taken in hand: R.ghost = { T, x, y, z, yaw, size, ok, why } goes before the player until it is put down
//   R.point(x, z)          it is shown there instead: a tap or a click on the ground      R.put() -> true, or why not, in words
//   R.fits(T, x, z, yaw) -> true | 'why not'      R.state() -> for the hud, or null while there is nothing to build
import { createSettlement, WORKS } from './settle.js';
import { each } from './components.js';
import { readGroom } from '../grass/groom.js';

export const AS = { house: 'hamlet:house', field: 'hamlet:field', workshop: 'hamlet:workshop', mill: 'hamlet:mill', storehouse: 'hamlet:store', kiln: 'hamlet:kiln', market: 'hamlet:market', 'tea house': 'hamlet:teahouse' };
const RAD = Math.PI / 180, low = (v) => String(v ?? '').trim().toLowerCase(), r2 = (v) => Math.round(v * 100) / 100, NEAR = 58, STEEP = { field: 0.75 }, FLAT = /^(dress|effect|creature|mark|part:flatstone|road:way|tree:wood|nature)/;      // (NEAR: how close to the village the row of buildings shows, in metres; FLAT: what may lie under a house, and woods, whose trees are asked for one by one)
const said = (name) => (/^(the|a|an) /i.test(name) ? name[0].toLowerCase() + name.slice(1) : /['\u2019]s\b/.test(name) ? name : 'the ' + name[0].toLowerCase() + name.slice(1));

export function createRaising(G, o) {
  const { list, host, at, fx, doc, P, named, setOff } = o, yard = list.find((T) => T.c.yard), things = list.filter((T) => T.c.raise && T.e.hidden); if (!yard || !things.length) return null;
  const T = host.terrain, tall = doc.groom ? (() => { const M = readGroom(doc.groom), q = { tall: 1 }; return (x, z) => { q.tall = 1; M.at(x, z, 1, q); return q.tall; }; })() : () => 1, trodden = (x, z) => tall(x, z) < 0.22;
  const R = { open: false, told: false, ghost: null, things, up: [], town: null, queue: [], asked: -9 }, labelOf = (O) => String(O.c.raise.label || O.e.name || 'Building').trim(), here = () => list.filter((O) => O.c.lives && (!O.gone || O.indoors));
  // what stands here already, to the settlement: roofs enough for whoever lives here and not one more, two fields and a workshop; everything else only says how far it is to the village
  const homes = [...new Set(list.map((O) => low(O.c.lives?.home)).filter(Boolean))].flatMap(named).filter((O) => !O.gone);
  function found(stock, people, up = []) {
    const c = yard.c.yard, pos = (O) => at(O), full = Math.max(1, Math.ceil(people / 4)), fields = list.filter((O) => !O.gone && /field/.test(O.e.kind)).slice(0, 2), first = [{ kind: AS.workshop, pos: pos(yard), id: 'yard' }, ...fields.map((O) => ({ kind: AS.field, pos: pos(O), id: O.id })), ...Array.from({ length: full }, (_, i) => ({ kind: AS.house, pos: pos(homes[i % homes.length] || yard), id: homes[i]?.id || 'home' + i }))];
    R.town = createSettlement({ stock, people, buildings: [...first, ...up].map((b) => ({ ...b, own: true })), about: homes.map((O) => ({ pos: pos(O), name: O.e.name })), stages: [{ name: c.village, ask: { people: 1e9 }, text: '' }], dry: () => true });
  }
  // may it stand there? The rules of the settlement first (what it costs, how far from the rest), then the land under it, the ways past it, and whatever stands there
  R.fits = (O, x, z, yaw) => {
    const c = O.c.raise, w = O.size[0] / 2, d = O.size[2] / 2, s = Math.sin(yaw), k = Math.cos(yaw), y = T ? T.heightAt(x, z) : 0, rule = R.town.canBuild(AS[c.as], [x, y, z]); if (rule !== true) return rule; let lo = 1e9, hi = -1e9, way = false;
    for (let i = -3; i <= 3; i++) for (let j = -3; j <= 3; j++) { const a = w * i / 3, b = d * j / 3, px = x + a * k + b * s, pz = z - a * s + b * k, h = T ? T.heightAt(px, pz) : 0; lo = Math.min(lo, h); hi = Math.max(hi, h); if (trodden(px, pz)) way = true; }
    if (T?.water != null && lo < T.water + 0.3) return 'That is too near the water'; if (hi - lo > (STEEP[c.as] || 1.25)) return 'The ground is too steep there'; if (way) return 'That would stand in the way'; const R0 = Math.hypot(w, d);
    for (const Q of list) { if (Q === O || Q.gone || Q.walker || Q.steed || FLAT.test(Q.e.kind) || !Q.size || Q.size[0] * Q.size[2] < 0.3) continue; const p = at(Q), r = Math.hypot(Q.size[0], Q.size[2]) / 2 * (Q.e.scale || 1); if (Math.hypot(p[0] - x, p[2] - z) > R0 + r) continue; if (over([x, z, w + 0.3, d + 0.3, yaw], [p[0], p[2], Q.size[0] / 2 * (Q.e.scale || 1), Q.size[2] / 2 * (Q.e.scale || 1), (Q.e.rot?.[1] || 0) * RAD])) return `Too close to ${Q.e.name ? said(Q.e.name) : 'what stands there'}`; }
    for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) { const a = w * i / 2, b = d * j / 2, px = x + a * k + b * s, pz = z - a * s + b * k; if (!P.room(px, (T ? T.heightAt(px, pz) : 0) + 0.12, pz, 0.45, 2)) return 'Something stands there'; }      // (a tree of a wood, a stone: whatever the physics finds there)
    return true;
  };
  // do two rectangles on the ground lie over each other? (each: middle, half its width and depth, and which way it faces)
  const corners = ([x, z, w, d, a]) => { const c = Math.cos(a), s = Math.sin(a); return [[-w, -d], [w, -d], [w, d], [-w, d]].map(([p, q]) => [x + p * c + q * s, z - p * s + q * c]); };
  function over(A, B) { const a = corners(A), b = corners(B); for (const [U, V] of [[a, b], [b, a]]) for (let i = 0; i < 4; i++) { const n = [U[(i + 1) % 4][1] - U[i][1], U[i][0] - U[(i + 1) % 4][0]], pr = (S) => S.map((q) => q[0] * n[0] + q[1] * n[1]), p = pr(U), q = pr(V); if (Math.min(...q) >= Math.max(...p) || Math.min(...p) >= Math.max(...q)) return false; } return true; }

  // a house looks at the way that is nearest to it, if there is one near; else at whoever puts it up
  function facing(x, z, reach) { for (let r = reach; r < reach + 12; r += 1) { let best = null; for (let i = 0; i < 24; i++) { const a = i / 24 * Math.PI * 2; if (trodden(x + Math.sin(a) * r, z + Math.cos(a) * r)) { best = best == null ? [a] : [...best, a]; } } if (best) { const sx = best.reduce((t, a) => t + Math.sin(a), 0), cx = best.reduce((t, a) => t + Math.cos(a), 0); if (Math.hypot(sx, cx) > 0.2 * best.length) return Math.atan2(sx, cx); } } return null; }
  function show(O, x, z) {
    x = Math.round(x * 2) / 2; z = Math.round(z * 2) / 2; const g = R.ghost; if (g && g.T === O && g.x === x && g.z === z && g.wood === Math.floor(R.town.has.wood)) return; const p = at(G.player), street = facing(x, z, Math.max(O.size[0], O.size[2]) / 2), face = Math.round((street ?? Math.atan2(p[0] - x, p[2] - z)) / RAD / 5) * 5 * RAD, y = T ? T.heightAt(x, z) : 0; let yaw = face, r = R.fits(O, x, z, yaw); for (const q of [90, -90, 180]) { if (r === true || !/close|way|stands/.test(r)) break; const s = R.fits(O, x, z, face + q * RAD); if (s === true) { r = s; yaw = face + q * RAD; } }      // (where it does not fit with its face to the street it is tried the other ways round)
   
    R.ghost = { T: O, x, y, z, yaw, size: O.size, ok: r === true, why: r === true ? '' : r, fixed: g?.T === O ? g.fixed : null, wood: Math.floor(R.town.has.wood), n: (g?.n || 0) + 1 };
  }
  R.choose = (O) => { if (!O || !R.open || R.up.includes(O) || R.ghost?.T === O) { R.ghost = null; return; } R.ghost = null; before(O); fx('choose', O); };
  const before = (O) => { const p = at(G.player), a = G.player.mount?.steed?.yaw ?? G.player.walker?.yaw ?? 0, d = Math.max(O.size[0], O.size[2]) / 2 + 3.4; show(O, p[0] + Math.sin(a) * d, p[2] + Math.cos(a) * d); };
  R.point = (x, z) => { const O = R.ghost?.T; if (!O) return false; R.ghost = { ...R.ghost, fixed: [x, z] }; show(O, x, z); R.ghost.fixed = [x, z]; return true; };
  // it stands: what it costs is taken from the yard, and those who are to live by it will be on their way
  function stand(O, x, y, z, yaw) { O.e = { ...O.e, pos: [r2(x), r2(y + (/^house:/.test(O.e.kind) ? 0.1 : 0)), r2(z)], rot: [0, Math.round(yaw / RAD), 0], hidden: false }; host.put?.(O); O.gone = false; O.why = null; O.raised = [x, y, z, yaw]; host.show(O, true); R.up.push(O); R.queue.push(...each(O.c.raise.comes)); }
  R.put = () => {
    const g = R.ghost; if (!g) return 'Nothing is chosen'; const O = g.T, r = R.fits(O, g.x, g.z, g.yaw); if (r !== true) { G.say(r + '.', 2.8); fx('cannot', O); return r; } { const b = R.town.build(AS[O.c.raise.as], [g.x, g.y, g.z], O.id); if (b.pos) b.own = true; } R.ghost = null; stand(O, g.x, g.y, g.z, g.yaw);
    fx('raised', O, { kind: O.e.kind, label: labelOf(O), pos: O.e.pos }); if (O.c.raise.says) G.say(O.c.raise.says, 6); if (DOES_(O.c.raise.then)) setOff(O.c.raise.then, O.c.raise.thing, O); return true;
  };
  const DOES_ = (t) => t && t !== 'nothing';
  // set going (by a shrine that wakes, a word with somebody): the yard is open from here on
  R.start = (O) => { if (O !== yard || R.open) return false; R.open = true; const c = yard.c.yard; found({ wood: c.wood, food: c.food, stone: c.stone }, here().length); fx('yard', yard); return true; };

  const near = () => { const p = G.player && !G.player.gone ? at(G.player) : null; return !!p && R.town.buildings.some((b) => Math.hypot(b.pos[0] - p[0], b.pos[2] - p[2]) < NEAR); };
  R.step = (dt, inp, was) => {
    if (!R.open || G.status !== 'playing') return; if (!R.told && near()) { R.told = true; if (yard.c.yard.text) G.say(yard.c.yard.text, 9); }      // (said when the player is where something can be done about it)
    const left = things.filter((O) => !R.up.includes(O)); if (R.ghost && (!near() || G.player.gone || G.player.inside)) R.ghost = null;
    if (R.ghost) { const g = R.ghost; if (G.time - R.asked > 0.14) { R.asked = G.time; if (g.fixed) show(g.T, g.fixed[0], g.fixed[1]); else before(g.T); } if (inp?.b && !was?.b) R.choose(null); }
    // people come while there is a roof for them and food to spare, one after another, by the road their figures wait on
    const T0 = R.town; if (!R.queue.length && !left.length) { if (!R.whole) { R.whole = true; fx('grown', yard, { village: yard.c.yard.village }); if (yard.c.yard.done) G.say(yard.c.yard.done, 7); } return; } const full = T0.people; for (const e of T0.step(dt)) if (e.type === 'arrive') { const name = R.queue.shift(); if (!name) T0.people = full; else { setOff('brings', name, yard); fx('arrives', named(name)[0] || null, { people: T0.people }); } }
  };
  R.state = () => { if (!R.open) return null; const left = things.filter((O) => !R.up.includes(O)), s = R.town.state(); if (!left.length || !near() || G.player.inside) return null; const g = R.ghost; return { village: yard.c.yard.village, wood: Math.floor(s.wood), stone: Math.floor(s.stone), food: Math.floor(s.food), people: here().length, waiting: R.queue.length, chosen: g ? g.T.id : null, ok: g ? g.ok : null, why: g ? g.why : '', items: left.map((O) => { const w = WORKS[AS[O.c.raise.as]], r = R.town.canBuild(AS[O.c.raise.as], null); return { id: O.id, label: labelOf(O), cost: Object.entries(w.cost).map(([a, n]) => `${n} ${a}`).join(', '), can: r === true, why: r === true ? '' : r }; }) }; };

  // ---- the two buttons, the hud and what is kept
  const press = G.press, hud = G.hud;
  G.press = (name) => { if (name === 'a' && R.ghost && G.status === 'playing') { R.put(); return; } press(name); };
  G.hud = () => { const h = hud(), y = R.state(); h.yard = y; if (R.ghost) h.buttons = { ...h.buttons, a: 'Put it here', b: 'Leave it' }; return h; };
  R.takes = () => !!R.ghost;      // (while something is in hand the second button puts it away, and does nothing else)
  G.keeper?.('raised', {
    keep: () => (R.open ? { stock: Object.fromEntries(Object.entries(R.town.has).map(([k, v]) => [k, r2(v)])), people: R.town.people, told: R.told, whole: !!R.whole, queue: R.queue.slice(), up: R.up.map((O) => [O.id, ...O.raised.map((v) => Math.round(v * 1000) / 1000), O.e.name]) } : null),
    back(k) { R.open = true; R.told = !!k.told; R.whole = !!k.whole; const by = new Map(list.map((O) => [String(O.id), O])), up = []; let lost = 0; for (const [id, x, y, z, yaw, name] of k.up) { const here = by.get(id), O = here?.c.raise && (name == null || here.e.name === name) ? here : list.find((q) => q.c.raise && q.e.name === name && !q.raised); if (!O) { lost++; continue; } stand(O, x, y, z, yaw); up.push({ kind: AS[O.c.raise.as], pos: [x, y, z], id }); G.folk?.heard('raised', O, { again: true }); } R.queue = k.queue.slice(); found(k.stock, k.people, up); return lost ? 'something you put up is not there any more' : ''; },
  });
  return R;
}

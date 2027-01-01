// What engine/build makes, as kinds a world can hold, in the form the kit's other kinds have (../kit.js):
//   house:<rules>   a building raised from a rule set (houses.js, or one of the world's own: doc.rules)
//   town:<rules>    a street or a hamlet as one thing (town.js)
//   prop:<name>     what lies about (props.js); dress:<name>  small things strewn (scatter.js)
//   part:<name>     one part by itself: a post, a screen, a roof (parts.js); what a house becomes when it is taken apart
// A building reads the ground it stands on: its posts go down to it and its walls step with it. So it is made anew when it is set down
// somewhere else (follows: true; scene.js waits until the dragging has stopped).
import { raise } from './raise.js';
import { HOUSES } from './houses.js';
import { PARTS } from './parts.js';
import { point } from './solid.js';
import { STUFFS, STUFF, finish, toHex } from './stuff.js';
import { checkRules, NOWHERE } from './grammar.js';
import { townKinds } from './town.js';
import { PROPS } from './props.js';
import { scatterKinds } from './scatter.js';

export const HOUSE = 'house:', PART = 'part:', PROP = 'prop:';
const IDENT = [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0];
// the site as grammar.js asks about it, from what a spreading thing is told (kit.js spreadCtx)
export const siteOf = (ctx, p, doc) => { const nb = ctx?.neighbours || (p?.beside && p.beside !== 'none' ? [-1, 1].filter((s) => p.beside === 'both' || p.beside === (s < 0 ? 'left' : 'right')).map((s) => { const w = (p.width || 6) / 2, d = (p.depth || 8) / 2; return { x0: s < 0 ? -w - 7 : w + 0.4, x1: s < 0 ? -w - 0.4 : w + 7, z0: -d, z1: d, h: 5 }; }) : []); return ctx?.heightAt ? { ...NOWHERE, heightAt: ctx.heightAt, water: ctx.water ?? null, neighbours: nb, street: ctx.street || [0, 1] } : nb.length ? { ...NOWHERE, neighbours: nb } : NOWHERE; };
// houses that stand in rows can be told that somebody stands beside them: that wall is then blind
const ROWS = ['townhouse', 'shop', 'brickhouse'];
// the settings of a rule set as the kit's fields
export const settingsOf = (doc) => ({ ...doc.settings, ...(ROWS.includes(doc.id) ? { beside: { t: 'pick', d: 'none', options: ['none', 'left', 'right', 'both'], label: 'Neighbour' } } : {}), only: { t: 'text', d: '', max: 60, label: 'Only this piece', hide: true } });
const lampOf = (B) => { const l = B.marks.find((m) => m.mark === 'lamp'); return l ? { at: point(l.m, l.s[0] / 2, l.s[1] / 2, l.s[2] / 2).map((v) => +v.toFixed(2)) } : null; };

// (our own sets are known by their name; one of a world's own may be changed under the same name, so it is known by what it says)
const stamps = new WeakMap(); function stamp(id, doc) { if (HOUSES[id] === doc) return id; let s = stamps.get(doc); if (!s) { const t = JSON.stringify(doc); let h = 5381; for (let i = 0; i < t.length; i++) h = (h * 33 ^ t.charCodeAt(i)) >>> 0; stamps.set(doc, s = id + '~' + h.toString(36)); } return s; }
export function houseKind(id, doc) {
  const lamp = JSON.stringify(doc.rules).includes('"mark":"lamp"');
  return { label: doc.name, group: doc.group || 'Houses', body: 'fixed', follows: true, rules: id, about: doc.about || '', params: settingsOf(doc), foot: (p) => { const B = raise(doc, p, NOWHERE, stamp(id, doc)); return [B.lot[0] + (doc.skirt || 0.6), B.lot[2] + (doc.skirt || 0.6)]; },
    ...(lamp ? { comps: { light: { color: [1, 0.72, 0.42], strength: 9, range: 9, when: 'at dusk', flicker: 0.05 } } } : {}),
    make(p, ctx) { const B = raise(doc, p, siteOf(ctx, p, doc), stamp(id, doc)), light = lampOf(B); return { build: { houses: [{ b: B, m: IDENT }] }, raised: B, def: { label: p.only ? `${doc.name}: ${p.only}` : doc.name, size: B.size, mass: 9000, friction: 0.8, restitution: 0.05, collider: B.collider, ...(light ? { light } : {}) } }; } };
}
export const houseKinds = (sets) => Object.fromEntries(Object.entries(sets).map(([id, doc]) => [HOUSE + id, houseKind(id, doc)]));

// ---- one part by itself. Its finishes are set as a stuff and a colour; what a part is made of beside its first finish follows from its own usual ones
const TITLE = { sill: 'Slab', cask: 'Barrel', logs: 'Firewood', linen: 'Washing line', sprig: 'Small plant', shoots: 'Rows of young plants', rope: 'Coil of rope', mould: 'Moulding', round: 'Wall with a round window', curb: 'Well curb', span: 'Arched bridge', loop: 'Loophole', reveal: 'Jambs of an opening', post: 'Post', shoji: 'Paper screens', mats: 'Mats' };
const USUAL = { shoots: [4, 0.4, 6], post: [0.12, 2.6, 0.12], beam: [3.64, 0.18, 0.12], brace: [1.6, 1.6, 0.09], bracket: [0.7, 0.3, 0.12], boards: [1.82, 2, 0.03], floor: [3.64, 0.06, 1.82], joists: [3.64, 0.08, 1.82], ceiling: [3.64, 0.05, 3.64], plaster: [1.82, 2.4, 0.08], lattice: [1.7, 1.9, 0.06], shoji: [1.7, 1.87, 0.1], round: [2.6, 2.3, 0.08], door: [0.9, 2, 0.06], window: [1, 1.5, 0.2], loop: [0.4, 0.4, 0.28], reveal: [1, 2.1, 0.34], curtain: [1.7, 0.7, 0.05], blind: [1.7, 1.5, 0.03], block: [1.2, 0.4, 0.4], rubble: [2, 1.4, 0.4], brick: [2.25, 1.5, 0.1125], arch: [1.2, 0.225, 0.11], mould: [2, 0.16, 0.14], footing: [0.4, 0.2, 0.4], flatstone: [0.8, 0.2, 0.55], steps: [1.4, 0.54, 0.9], chimney: [0.9, 1.6, 0.45], railing: [3.64, 0.8, 0.1], stairs: [0.9, 2.7, 2.6], ladder: [0.45, 2.7, 0.6], roof: [5.46, 1.6, 3.64], awning: [3.6, 2.4, 1.5], pipe: [0.12, 5, 0.12], lantern: [0.28, 0.48, 0.28], sign: [0.7, 0.45, 0.04], mats: [2.73, 0.055, 2.73], hearth: [0.72, 0.09, 0.72], kettle: [0.24, 0.2, 0.24], table: [0.9, 0.32, 0.55], cushion: [0.52, 0.07, 0.52], jar: [0.34, 0.4, 0.34], scroll: [0.42, 1.3, 0.02], bell: [0.5, 0.75, 0.5], curb: [1.1, 0.8, 1.1], bucket: [0.3, 0.28, 0.3], pulley: [0.3, 0.3, 0.08], sill: [1.2, 0.1, 0.4], cask: [0.58, 0.74, 0.58], broom: [0.3, 1.5, 0.12], logs: [1.5, 0.9, 0.42], sack: [0.46, 0.66, 0.4], wheel: [0.9, 0.9, 0.07], linen: [3.4, 0.2, 0.1], sprig: [0.4, 0.4, 0.4], rope: [0.6, 0.18, 0.6], span: [10, 2, 2.4] };
const PLAIN = { post: 'wood #5e4a38', beam: 'wood #554231', wall: 'plaster #c9bda4', roof: 'tile #50565f', rafter: 'wood #5f4b39', gablewall: 'plaster #c9bda4', stone: 'stone #8c897f', brick: 'brick #a4543c', floor: 'wood #8b6c4c', screen: 'wood #8a6a48', lattice: 'wood #4e3b2c', boards: 'wood #6a5340', ceiling: 'wood #9a7c58', door: 'wood #6b513b', rail: 'wood #6a533e', dark: 'plain #17130f', sign: 'wood #4a3526', deck: 'wood #8a7050', frame: 'wood #5e4a38' };
export const plainFinish = (name) => finish(PLAIN[name] || name);
export const partParams = (name) => { const P = PARTS[name], first = P.params.of ? finish(PLAIN[P.params.of.d] || P.params.of.d) : null, o = { size: { t: 'vec3', d: USUAL[name] || [1, 1, 1], min: 0.004, max: 60, step: 0.05, unit: 'm' } }; if (first) { o.stuff = { t: 'pick', d: first.name, options: STUFFS, label: 'Made of' }; o.color = { t: 'color', d: first.c.map((v) => +v.toFixed(3)) }; } for (const [k, f] of Object.entries(P.params)) if (f.t !== 'finish') o[k] = { ...f }; else if (k !== 'of') o[k] = { t: 'text', d: plainFinish(f.d).text, max: 40, label: k === 'of2' ? 'Second colour' : k === 'of3' ? 'Third colour' : k[0].toUpperCase() + k.slice(1) }; return o; };
export function partArgs(name, p) { const P = PARTS[name], a = {}; for (const [k, f] of Object.entries(P.params)) a[k] = f.t === 'finish' ? (k === 'of' && p.stuff ? { s: STUFF[p.stuff]?.n ?? 0, c: p.color, vary: STUFF[p.stuff]?.vary ?? 0.05, name: p.stuff, text: `${p.stuff} ${toHex(p.color)}` } : finish(p[k] || plainFinish(f.d).text)) : f.t === 'bool' ? (p[k] ? 1 : 0) : p[k] ?? f.d; return a; }
export function partKind(name) {
  const P = PARTS[name], label = TITLE[name] || name[0].toUpperCase() + name.slice(1); return { label, group: 'Building parts', body: P.body || 'fixed', about: P.about, params: partParams(name), foot: ['floor', 'mats', 'flatstone'].includes(name) ? (p) => [p.size[0], p.size[2]] : undefined,
    make(p) { const s = p.size, m = [1, 0, 0, 0, 1, 0, 0, 0, 1, -s[0] / 2, 0, -s[2] / 2], a = partArgs(name, p), part = { part: name, m, s, a, sd: 7, o: [0, 0] }, B = lone(part, JSON.stringify(p)); return { build: { houses: [{ b: B, m: IDENT }] }, def: { label, size: s.map((v) => Math.max(0.02, v)), mass: Math.max(0.2, s[0] * s[1] * s[2] * 300), friction: 0.7, restitution: 0.1, collider: P.solid ? B.collider : { type: 'box', half: s.map((v) => Math.max(0.01, v / 2)), center: [0, s[1] / 2, 0] } } }; } };
}
const loneKept = new Map();
// a part as if it were a whole building: the same levels, the same shade
function lone(part, key) { const k = part.part + '|' + key; let B = loneKept.get(k); if (!B) { B = raise.lone(part, k); loneKept.set(k, B); if (loneKept.size > 160) loneKept.delete(loneKept.keys().next().value); } return B; }
export const partKinds = () => Object.fromEntries(Object.keys(PARTS).map((n) => [PART + n, partKind(n)]));

// barrels, brooms and washing (props.js): made as houses are, but they ask nothing of the ground
export const propKinds = () => Object.fromEntries(Object.entries(PROPS).map(([id, doc]) => { const { follows, foot, ...K } = houseKind(id, doc); return [PROP + id, { ...K, prop: id, rules: undefined, make: (p, ctx) => { const made = K.make(p); made.build.small = true; made.def.mass = 20; return made; } }]; }));

export const BUILDINGS = { ...houseKinds(HOUSES), ...townKinds(), ...propKinds(), ...scatterKinds(), ...partKinds() };
// The kit is one table for every world that is open. Two worlds may each have a rule set called "hut", so whoever is about to build a world lays out
// that world's own sets first (sim.js, scene.js, dress.js, work.js).
export function useRules(KIT, doc) { for (const [k, v] of Object.entries(KIT)) if (v.own && !doc?.rules?.[v.rules]) delete KIT[k]; for (const [id, r] of Object.entries(doc?.rules || {})) if (KIT[HOUSE + id]?.own !== r) KIT[HOUSE + id] = { ...houseKind(id, r), own: r }; return KIT; }
// a world's own rule sets become kinds of that world: checked first, and never carried out as anything but rules
export const okRules = (doc) => checkRules(doc, PARTS);

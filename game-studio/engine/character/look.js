// A lifelike look: the numbers by which the Kawabe page's open character kit (figure/kawabe/kit.js) shapes, paints and dresses its
// body. A character of a world may carry one (characters.<id>.lifelike); the figure is then that body in place of the one the
// designer sculpts (figure/lifelike.js). The form is the kit's own, so a look kept on the Kawabe page can be set here and the other
// way round:
//
//   { on, s: { weight: -0.4, jaw: 0.5, ... }, x: { m26: 0.8, ... }, tone, eye, lip, hair, hairCol, brows, top, topCol, trim, sash, bottom, botCol, socks, under }
//       s: the sliders, each from -1 to 1 (only those that were moved are kept)      x: shape components that have no slider, from -2.5 to 2.5
//       the rest: which of a list (the lists are the kit's: TONES, EYES, ...), as a number from 0
//
//       armour: { head: { set: 2, hue: 0 }, body, arms, legs, hip }, each piece by itself, or left out: the Kawabe page's armour, cut to this body (figure/kawabe/suits.js)
//
//       mane: hair that came from a model, worn in place of the hair style (figure/mane.js): { name, d: its locks, shell, face, fit }
//
//   cleanLook(any, problems?, path?) -> a look made whole (the rules are the Kawabe page's own, js/wardrobe.js)      newLook() -> the kit's starting look, switched on
//   lookKey(look) -> a string that two looks share exactly when they give the same body      tallOf(look) -> how tall, in metres
//   anyLook(look?) -> somebody new (the kit's "Surprise me")      LOOK: what the designer and Claude are told about each choice
import { SLIDERS, TONES, EYES, HAIRS, LIPS, CLOTHS, STYLES, TOPS, BOTTOMS, SOCKS, FACES, HATS, SANDALS, freshLook, createKit } from '../figure/kawabe/kit.js';
import { cleanMane, maneKey, FIT } from '../figure/mane.js';
export { SLIDERS, TONES, EYES, HAIRS, LIPS, CLOTHS, STYLES, TOPS, BOTTOMS, SOCKS, FACES, HATS, SANDALS };

export const HIDDEN = ['m3', 'm4', 'm26', 'm27', 'm28', 'm29', 'm30', 'm31', 'm40'];      // (the kit's own list of components without a slider; it does not export it)
export const BROWS = ['None', 'Light', 'Full'];      // (the Kawabe page offers a fourth, Heavy, which its kit draws as Full: a look that says 3 is kept as it is)
export const TALL = 1.66, GROWS = 0.07;      // the body's height in the middle of the slider, and what the slider adds at its end (as on the Kawabe page: 1 + 0.07 x)
const names = (l) => l.map((x) => (Array.isArray(x) ? x[0] : x));
// every choice: its key in a look, what it is called, its tab, the names it can have, and their colours where they have one
export const LOOK = [
  ['tone', 'Skin', 'body', names(TONES), TONES.map((t) => t[1])], ['face', 'Face', 'face', FACES.slice(), null], ['eye', 'Eyes', 'face', names(EYES), EYES.map((t) => t[1])], ['lip', 'Lips', 'face', names(LIPS), null],
  ['hair', 'Hair style', 'hair', names(STYLES), null], ['hairCol', 'Hair and brows', 'hair', names(HAIRS), HAIRS.map((t) => t[1])], ['brows', 'Brows', 'hair', BROWS, null], ['hat', 'Hat', 'hair', HATS.slice(), null],
  ['top', 'Top', 'clothes', names(TOPS), null], ['topCol', 'Jacket', 'clothes', names(CLOTHS), CLOTHS.map((t) => t[1])], ['trim', 'Its bands', 'clothes', names(CLOTHS), CLOTHS.map((t) => t[1])], ['sash', 'Sash', 'clothes', names(CLOTHS), CLOTHS.map((t) => t[1])],
  ['bottom', 'Legs', 'clothes', names(BOTTOMS), null], ['botCol', 'Trousers', 'clothes', names(CLOTHS), CLOTHS.map((t) => t[1])], ['under', 'Under-clothes', 'clothes', names(CLOTHS), CLOTHS.map((t) => t[1])], ['socks', 'Feet', 'clothes', SOCKS.slice(), null], ['sandals', 'Sandals', 'clothes', SANDALS.slice(), null]];
export const TABS = [['body', 'Body'], ['face', 'Face'], ['hair', 'Hair'], ['clothes', 'Clothes']];
// armour: its pieces, the makes each comes in (by their number, 0: not worn) and the colours of its lacing. The makes and colours are those of the Kawabe page (kawabe/suits.js MAKE, HUES); what the makes are called here is Arcadia's
export const MAKES = ['None', 'Foot soldier', 'Lacquered', 'Lord', 'Shade', 'Mail', 'Splinted', 'Storm'];
export const ARMOUR = [['head', 'Helmet', 7], ['body', 'Cuirass', 7], ['arms', 'Sleeves', 7], ['legs', 'Shin guards', 7], ['hip', 'Two swords at the hip', 1]];
export const LACES = [['Crimson', [178, 34, 30]], ['Indigo', [46, 74, 158]], ['Black', [52, 50, 56]], ['Pine', [40, 104, 72]], ['White', [214, 208, 194]], ['Violet', [108, 62, 138]]];
const byName = (list, v) => (typeof v === 'string' ? list.findIndex((n) => n.toLowerCase() === v.trim().toLowerCase()) : -1);
// a whole suit of one make in one colour (hip: with the two swords)
export const suitOf = (set, hue = 0, hip = true) => (set ? { head: { set, hue }, body: { set, hue }, arms: { set, hue }, legs: { set, hue }, ...(hip ? { hip: { set: 1, hue } } : {}) } : null);
export function cleanArmour(given, say = () => {}) {
  if (given == null || given === false) return null; if (typeof given !== 'object') { const make = Number.isInteger(given) ? given : byName(MAKES, given); if (make >= 0 && make < MAKES.length) return suitOf(make); say('armour', `Armour is one of ${MAKES.join(', ')}, or its pieces one by one; none was put on`); return null; }
  const out = {}; for (const key of Object.keys(given)) if (!ARMOUR.some((a) => a[0] === key)) say('armour.' + key, `there is no piece of armour called "${String(key).slice(0, 24)}"; the pieces are ${ARMOUR.map((a) => a[0]).join(', ')}`);
  for (const [key, label, most] of ARMOUR) { const v = given[key]; if (v == null || v === 0 || v === false) continue; const o = typeof v === 'object' ? v : { set: v === true ? 1 : v }; let set = Number.isInteger(o.set) ? o.set : byName(MAKES, o.set), hue = o.hue === undefined ? 0 : Number.isInteger(o.hue) ? o.hue : byName(LACES.map((l) => l[0]), o.hue); if (set === 0) continue;
    if (!(set > 0 && set <= most)) { say('armour.' + key, `${label} is one of ${MAKES.slice(1, most + 1).map((n, i) => `${i + 1} ${n}`).join(', ')}; it was left off`); continue; } if (!(hue >= 0 && hue < LACES.length)) { say(`armour.${key}.hue`, `its lacing is one of ${LACES.map((l, i) => `${i} ${l[0]}`).join(', ')}; Crimson was used`); hue = 0; } out[key] = { set, hue }; }
  return Object.keys(out).length ? out : null;
}
export const armourSays = (A) => { if (!A) return 'no armour'; const l = ARMOUR.filter(([k]) => A[k] && k !== 'hip').map(([k]) => A[k].set), one = l.length === 4 && l.every((s) => s === l[0]); return one ? `${MAKES[l[0]].toLowerCase()} armour` : ARMOUR.filter(([k]) => A[k]).map(([, n]) => n.toLowerCase()).join(', '); };
const MOST = Object.fromEntries(LOOK.map(([k, , , l]) => [k, k === 'brows' ? 4 : l.length])), KEYS = new Set(SLIDERS.map((s) => s[0])), fix2 = (v) => +(+v).toFixed(2);

export const newLook = () => ({ on: true, ...freshLook() });
export function cleanLook(input, problems = null, path = 'lifelike') {
  const src = input && typeof input === 'object' ? input : {}, fresh = src.hair !== undefined && src.sandals === undefined ? { ...freshLook(), sandals: 0 } : freshLook(), out = { on: src.on === undefined ? true : !!src.on, s: {}, x: {} }, say = (p, message) => problems?.push({ path: `${path}.${p}`, message });
  const s = src.s && typeof src.s === 'object' ? src.s : {}, x = src.x && typeof src.x === 'object' ? src.x : {};
  for (const [key, label] of SLIDERS) { const v = +s[key]; if (s[key] === undefined || s[key] === null) continue; if (!Number.isFinite(v)) { say('s.' + key, `${label} is a number from -1 to 1; it was left in the middle`); continue; } const fit = fix2(Math.max(-1, Math.min(1, v))); if (fit !== fix2(v)) say('s.' + key, `${label} was brought within -1 to 1`); if (fit) out.s[key] = fit; }
  for (const key of Object.keys(s)) if (!KEYS.has(key)) say('s.' + key, `there is no slider called "${String(key).slice(0, 24)}"; the sliders are ${SLIDERS.map((q) => q[0]).join(', ')}`);
  for (const id of HIDDEN) { const v = +x[id]; if (x[id] === undefined || x[id] === null || !Number.isFinite(v)) continue; const fit = fix2(Math.max(-2.5, Math.min(2.5, v))); if (fit) out.x[id] = fit; }
  for (const [key, label, , list] of LOOK) { const v = src[key]; if (v === undefined || v === null) { out[key] = fresh[key]; continue; } if (Number.isInteger(v) && v >= 0 && v < MOST[key]) { out[key] = v; continue; } const named = typeof v === 'string' ? list.findIndex((n) => n.toLowerCase() === v.trim().toLowerCase()) : -1; if (named >= 0) { out[key] = named; continue; } say(key, `${label} is one of ${list.map((n, i) => `${i} ${n}`).join(', ')}; ${list[fresh[key]]} was used`); out[key] = fresh[key]; }
  const armour = cleanArmour(src.armour, say), mane = cleanMane(src.mane, say); if (armour) out.armour = armour; if (mane) out.mane = mane; return out;
}
// (in a fixed order, and only what was moved: two documents written by different hands still agree)
export const lookKey = (L) => JSON.stringify([SLIDERS.map((q) => q[0]).filter((k) => L.s?.[k]).map((k) => [k, L.s[k]]), HIDDEN.filter((k) => L.x?.[k]).map((k) => [k, L.x[k]]), LOOK.map(([k]) => L[k] | 0), ...(L.armour ? [ARMOUR.map(([k]) => (L.armour[k] ? [L.armour[k].set, L.armour[k].hue] : 0))] : []), ...(L.mane ? [maneKey(L.mane)] : [])]);
export const tallOf = (L) => +(TALL * (1 + GROWS * Math.max(-1, Math.min(1, +L?.s?.height || 0)))).toFixed(3);
// what somebody is, in a few words (the designer's list, a card)
export const lookSays = (L) => `${tallOf(L).toFixed(2)} m, ${TONES[L.tone]?.[0].toLowerCase() || 'medium'} skin, ${L.mane ? 'their own' : STYLES[L.hair]?.[0].toLowerCase() || 'short'} hair${L.armour ? ', ' + armourSays(L.armour) : ''}`;
// what whoever designs through commands is told about it (the studio's chat, the MCP tools): every slider and every choice, by name
export const lookGuide = () => ({
  what: 'A character may stand as a lifelike body in place of the sculpted one: give it "lifelike". Its other fields (build, face, hair, outfit) stay, and are what is seen where that body cannot be had; abilities work as ever. It is one adult body, in the clothes listed here: make nobody real with it.',
  shape: '"lifelike": { "on": true, "s": { "weight": -0.4, "jaw": 0.5 }, "tone": 3, "eye": 0, "hair": 2, "hairCol": 0, "top": 1, "topCol": 1, "bottom": 1, "botCol": 10 }',
  sliders: Object.fromEntries(TABS.slice(0, 3).map(([tab]) => [tab, Object.fromEntries(SLIDERS.filter((q) => q[2] === tab).map(([key, label]) => [key, label]))])), sliders_note: 'under "s", each a number from -1 to 1 with 0 the middle; give only those you move. Height runs from ' + (TALL * (1 - GROWS)).toFixed(2) + ' m to ' + (TALL * (1 + GROWS)).toFixed(2) + ' m.',
  choices: Object.fromEntries(LOOK.map(([key, label, , list]) => [key, `${label}: ${list.map((n, i) => `${i} ${n}`).join(', ')}`])), choices_note: 'each by its number, or by its name; one left out keeps the usual',
  armour: 'under "armour", each piece by itself: ' + ARMOUR.map(([k, n, most]) => `${k} (${n}: ${most > 1 ? MAKES.slice(1).map((m, i) => `${i + 1} ${m}`).join(', ') : '1'})`).join('; ') + `. Each is { "set": <its make>, "hue": <its lacing: ${LACES.map((l, i) => `${i} ${l[0]}`).join(', ')}> }; "armour": "Lord" puts on a whole suit. A helmet hides the hair, shin guards take the place of the wide trousers.`,
  hair_from_a_model: 'Where a character has "mane", it is hair that the person brought in as a model, worn in place of the hair style. Never write its "d" yourself. You may set "mane.face" (1 with its beard and moustache, 0 without), "mane.fit" (' + FIT.map(([k, n]) => `${k}: ${n.toLowerCase()}`).join(', ') + ', each from -1 to 1), and the hair sliders under "s" but for the parting; "mane": null takes it off.',
  off: 'set "on": false, or leave "lifelike" out, for the sculpted body' });
let dice = null;
export function anyLook(from = null) { const L = cleanLook(from || newLook()); (dice ||= createKit({})).any(L); L.on = true; return cleanLook(L); }      // (the kit draws; nothing is fetched for it)

// The valley's people. Their bodies are modelled in Blender (tools/blender/models.py) as modules: a head, hair in six
// styles, hats, a torso, arms, two kinds of legs, and everything that can be worn or carried. This file loads those
// modules (js/people-data.js, written by the Blender build) and puts a figure together from them: which modules, and which colours in which slots.
// Shade (how open each point is to the sky) was baked into the vertices in Blender and is multiplied into the colour here.
//
// Figures are drawn in figure mode (see figure() in gfx.js): the fourth vertex attribute names the body part
// (0 body, 1/2 legs, 3/4 arms, 8 a cane, 9 a tool, 10 a lantern, 11 head, 12 the wayfarer's staff, 13 their lantern,
// 14 whatever trails, 15 their bell), and its fraction marks an eye (.1, it blinks) or something self-lit (.4, .7).
import { ACT } from './actions.js';
import { PEOPLE } from './people-data.js';

export const FIG = ACT.rig.fig;                                         // people are drawn a little larger than life, so they read at a distance
const mul = (c, k) => [c[0] * k, c[1] * k, c[2] * k];
const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const SKIN = [[0.93, 0.76, 0.62], [0.84, 0.64, 0.49], [0.97, 0.82, 0.70]];
const HAIR = [[0.13, 0.10, 0.09], [0.24, 0.15, 0.10], [0.09, 0.09, 0.12]];
const ROBES = [[0.26, 0.35, 0.60], [0.80, 0.42, 0.27], [0.43, 0.57, 0.34], [0.85, 0.67, 0.30], [0.58, 0.36, 0.54], [0.47, 0.60, 0.68]];
const WOOD = [0.50, 0.38, 0.26], STRAW = [0.74, 0.63, 0.36], BRASS = [0.92, 0.70, 0.27], CREAM = [0.95, 0.92, 0.84];
const IRIS = [[0.22, 0.13, 0.08], [0.14, 0.22, 0.34], [0.16, 0.27, 0.17], [0.10, 0.08, 0.09]];
const FLAG = [0, 0.1, 0.4, 0.7];

let M = null;                                                           // the modules, unpacked on first use: { slots, mods: { name: { pos, nrm, slot, shade, attr, idx } } }
function unpack() {
  const bin = atob(PEOPLE), buf = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) buf[i] = bin.charCodeAt(i);
  const dv = new DataView(buf.buffer); if (dv.getUint32(0, true) !== 0x5042574b) throw new Error('the people\u2019s models are not in the expected form');
  const hl = dv.getUint32(4, true), head = JSON.parse(new TextDecoder().decode(buf.subarray(8, 8 + hl))), nv = Object.values(head.modules).reduce((a, m) => a + m.vn, 0), v0 = 8 + hl, i0 = v0 + nv * 12, mods = {};
  for (const [name, m] of Object.entries(head.modules)) {
    const pos = new Float32Array(m.vn * 3), nrm = new Float32Array(m.vn * 3), slot = new Uint8Array(m.vn), shade = new Float32Array(m.vn), attr = new Float32Array(m.vn), idx = new Uint16Array(m.in);
    for (let k = 0; k < m.vn; k++) {
      const o = v0 + (m.v0 + k) * 12; for (let c = 0; c < 3; c++) { pos[k * 3 + c] = dv.getInt16(o + c * 2, true) / head.scale; nrm[k * 3 + c] = dv.getInt8(o + 6 + c) / 127; }
      slot[k] = dv.getUint8(o + 9); shade[k] = dv.getUint8(o + 10) / 200; const pf = dv.getUint8(o + 11); attr[k] = (pf & 15) + FLAG[pf >> 4];
    }
    for (let k = 0; k < m.in; k++) idx[k] = dv.getUint16(i0 + (m.i0 + k) * 2, true);
    mods[name] = { pos, nrm, slot, shade, attr, idx };
  }
  return { slots: head.slots, mods };
}

/* o: { skin, hair, robe, trim, sash, legs, wraps (shin colour), shoes, guards (forearms), under, long (wide trousers to the ankle, not a short robe),
        hairStyle: tail|spiky|top|bun|low|bob|kid|bald, tie, iris, cuff (the band at the top of the shin), sole, brows, beard, blush, hat: straw|band|cap, band, cap, mask, eyes, vest, apron, scarf, kasa, satchel, basket,
        cane, tool: hoe|hammer|mallet, lantern, staff: { rings, long, col }, weapon: katana|naginata|yari|kanabo|tessen|yumi (in place of a staff), heroLantern, heroBell } */
export function buildPerson(o) {
  if (!M) M = unpack();
  const skin = o.skin || SKIN[0], hair = o.hair || HAIR[0], robe = o.robe, legs = o.legs || mul(robe, 0.55), hand = o.mask ? mul(robe, 0.7) : skin;
  const pal = {
    skin, hand, hair, robe, trim: o.trim || mul(robe, 0.62), sash: o.sash || mix(robe, [0.95, 0.85, 0.6], 0.55), legs, wraps: o.wraps || legs, cuff: o.cuff || o.wraps || legs, shoes: o.mask ? legs : o.shoes || CREAM, sole: o.mask ? mul(legs, 0.7) : o.sole || STRAW, guards: o.guards || hand,
    under: o.under || CREAM, tie: o.tie || mul(hair, 1.5), vest: o.vest || robe, apron: o.apron || CREAM, scarf: o.scarf || robe, hat: o.band || o.cap || (o.hat === 'cap' ? [0.42, 0.48, 0.55] : CREAM),
    straw: o.mask ? mul(legs, 0.7) : STRAW, strawdark: mul(STRAW, 0.52), wood: WOOD, brass: BRASS, iron: o.steel ? mul(o.steel, 0.62) : [0.50, 0.52, 0.56], paper: [0.97, 0.88, 0.66], ember: [1.0, 0.80, 0.42], eye: o.iris || [0.12, 0.08, 0.07], white: [1.02, 1.01, 0.99],
    blush: mix(skin, [1.0, 0.45, 0.42], o.blush ?? 0.4), mouth: [0.62, 0.26, 0.24], brows: o.brows || mul(hair, 1.15), inside: mul(robe, 0.42), glow: [1.35, 0.98, 0.40], mask: o.mask || CREAM, pin: o.pin || BRASS, beard: o.beard || hair,
    steel: o.steel || [0.80, 0.83, 0.88], satchel: o.satchel || WOOD, hood: mul(robe, 0.80), slit: o.eyes || [0.8, 0.95, 1.4], strap: o.mask ? mul(legs, 0.6) : [0.50, 0.20, 0.16], green: [0.36, 0.50, 0.27], ink: [0.20, 0.15, 0.12], stone: [0.6, 0.6, 0.62], staff: (o.staff && o.staff.col) || WOOD,
  };
  const use = ['torso', 'arm_L', 'arm_R'];
  if (o.long) use.push('hakama_L', 'hakama_R'); else use.push('leg_L', 'leg_R', 'skirt_L', 'skirt_R', 'flaps');
  if (o.mask) use.push('head_mask'); else { use.push('knot', 'collar', 'head', 'hair_' + (o.hairStyle || 'top')); if (o.brows !== false) use.push('brows'); if (o.beard) use.push('beard'); if (o.hat) use.push('hat_' + o.hat); }
  for (const [flag, name] of [[o.vest, 'vest'], [o.apron, 'apron'], [o.scarf, 'scarf'], [o.kasa, 'kasa_back'], [o.satchel, 'satchel'], [o.basket, 'basket'], [o.cane, 'cane'], [o.tool, 'tool_' + o.tool], [o.lantern, 'lantern_R'], [o.heroLantern, 'lantern_L'], [o.heroBell, 'bell']]) if (flag) use.push(name);
  if (o.weapon) { use.push('w_' + o.weapon); if (o.weapon === 'yumi') use.push('quiver'); }
  else if (o.staff) { use.push(o.staff.long ? 'staff_long' : 'staff'); if (o.staff.rings) use.push(o.staff.rings > 1 ? 'crown3' : 'crown1'); }
  const list = use.map(n => M.mods[n]).filter(Boolean), count = list.reduce((a, m) => a + m.idx.length, 0), data = new Float32Array(count * 10), cols = M.slots.map(s => pal[s] || [0.6, 0.6, 0.6]); let w = 0;
  // wlen: the blade in hand is drawn longer or shorter than it was modelled (a great blade, a short one): only its steel stretches, from the guard up
  const blade = o.weapon && o.wlen && o.wlen !== 1 ? M.mods['w_' + o.weapon] : null, steel = M.slots.indexOf('steel'); let foot = 9;
  if (blade) for (let i = 0; i < blade.slot.length; i++) if (blade.slot[i] === steel) foot = Math.min(foot, blade.pos[i * 3 + 1]);
  for (const m of list) for (let k = 0; k < m.idx.length; k++) {
    const i = m.idx[k], c = cols[m.slot[i]], s = m.shade[i], y = m.pos[i * 3 + 1];
    data[w++] = m.pos[i * 3]; data[w++] = m === blade && m.slot[i] === steel ? foot + (y - foot) * o.wlen : y; data[w++] = m.pos[i * 3 + 2]; data[w++] = m.nrm[i * 3]; data[w++] = m.nrm[i * 3 + 1]; data[w++] = m.nrm[i * 3 + 2];
    data[w++] = c[0] * s; data[w++] = c[1] * s; data[w++] = c[2] * s; data[w++] = m.attr[i];
  }
  return { data, count, cum: [count], stages: [0] };
}

// ---------------------------------------------------------------- who is who
export const buildHero = (rings, weapon, arm = {}) => buildPerson({ weapon: weapon && weapon !== 'staff' ? weapon : null, steel: arm.steel || undefined, wlen: arm.wlen || 1, robe: [0.93, 0.89, 0.78], trim: [0.22, 0.28, 0.48], sash: [0.78, 0.18, 0.15], legs: [0.20, 0.26, 0.46], wraps: [0.45, 0.29, 0.18], cuff: [0.62, 0.43, 0.25], shoes: [0.40, 0.25, 0.15], sole: [0.24, 0.16, 0.11], guards: [0.45, 0.29, 0.18],
  skin: [0.95, 0.78, 0.63], hair: [0.17, 0.12, 0.10], hairStyle: 'tail', tie: [0.84, 0.2, 0.16], blush: 0.28, iris: [0.16, 0.30, 0.42], scarf: [0.82, 0.19, 0.16], kasa: true, satchel: [0.48, 0.34, 0.22],
  staff: { rings: rings ? 3 : 1 }, heroLantern: true, heroBell: true });
export const buildKeeper = (o = {}) => buildPerson({ ...KEEPER_LOOK, ...o });
const KEEPER_LOOK = ({ robe: [0.96, 0.94, 0.90], trim: [0.74, 0.20, 0.15], sash: [0.74, 0.20, 0.15], legs: [0.66, 0.18, 0.14], long: true, skin: [0.90, 0.72, 0.58], hair: [0.86, 0.86, 0.84],
  hairStyle: 'bun', pin: [0.74, 0.2, 0.15], brows: [0.8, 0.8, 0.78], blush: 0.22, vest: [0.74, 0.20, 0.15], shoes: [0.95, 0.92, 0.84] });
export const buildStillOne = () => buildPerson({ robe: [0.36, 0.37, 0.42], trim: [0.24, 0.24, 0.29], sash: [0.25, 0.25, 0.30], legs: [0.22, 0.22, 0.26], long: true, mask: [0.93, 0.93, 0.89], eyes: [0.8, 0.95, 1.4],
  staff: { long: true, col: [0.17, 0.16, 0.20] } });

// a villager: the trade sets the outfit, hue the cloth, tone the skin and hair
export function buildFigure(role, hue, tone) {
  const robe = ROBES[hue % ROBES.length], skin = SKIN[tone % SKIN.length], kid = role === 'child', old = role === 'elder', style = (hue + tone) % 3, grey = [0.80, 0.80, 0.78];
  const o = { robe, skin, hair: old ? grey : HAIR[tone % 3], trim: hue % 2 ? mix(robe, CREAM, 0.7) : mul(robe, 0.6), sash: kid ? [0.92, 0.42, 0.30] : mix(robe, [0.98, 0.86, 0.55], 0.62), legs: mul(robe, 0.5),
    iris: IRIS[(hue + tone * 2) % IRIS.length], lantern: !kid, blush: kid ? 0.6 : 0.4 };
  if (kid) { o.hairStyle = ['kid', 'spiky', 'bob'][style]; o.wraps = skin; o.tie = [0.95, 0.45, 0.35]; }
  else if (old) { o.long = true; o.vest = mul(robe, 0.55); o.cane = true; o.brows = grey; o.hairStyle = ['bald', 'bun', 'top'][style]; if (style !== 1) o.beard = grey; }
  else if (role === 'farmer') { o.hat = 'straw'; o.wraps = mix(robe, CREAM, 0.75); o.tool = 'hoe'; o.basket = true; o.hairStyle = ['bun', 'bob', 'tail'][style]; }         // (nothing that would come through the hat)
  else if (role === 'carpenter') { o.hat = 'band'; o.wraps = mul(robe, 0.45); o.cuff = mul(robe, 0.7); o.tool = 'hammer'; o.apron = [0.34, 0.30, 0.27]; o.hairStyle = ['spiky', 'top', 'tail'][style]; }
  else if (role === 'mason') { o.hat = 'cap'; o.tool = 'mallet'; o.apron = [0.74, 0.69, 0.58]; o.hairStyle = ['bob', 'low', 'bun'][style]; }
  else if (role === 'weaver') { o.apron = mix(robe, CREAM, 0.8); o.tool = 'mallet'; o.wraps = skin; o.hairStyle = ['bun', 'low', 'bob'][style]; o.trim = mix(robe, [0.95, 0.80, 0.45], 0.7); }      // (the mallet is a weaver's beater)
  else if (role === 'smith') { o.hat = 'band'; o.band = [0.30, 0.28, 0.30]; o.tool = 'hammer'; o.apron = [0.22, 0.19, 0.18]; o.guards = [0.24, 0.20, 0.18]; o.wraps = [0.24, 0.20, 0.18]; o.hairStyle = ['spiky', 'top', 'tail'][style]; }
  else if (role === 'merchant') { o.hat = 'cap'; o.cap = [0.50, 0.24, 0.26]; o.vest = [0.50, 0.24, 0.26]; o.satchel = [0.48, 0.34, 0.22]; o.sash = [0.90, 0.74, 0.30]; o.hairStyle = ['top', 'low', 'bob'][style]; }
  else o.hairStyle = ['spiky', 'low', 'bob', 'top', 'bun', 'tail'][(hue + tone * 2) % 6];
  return buildPerson(o);
}

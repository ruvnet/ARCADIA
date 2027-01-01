// Characters: a person described by a short document, and made from it into a model on the skeleton.
//
// The document says how the person is built (height, proportions, bulk), what their face and hair are like, what they wear, what
// they carry (models made in the studio, worn on a bone) and what they can do. Nothing in it is a mesh. characterModel() writes,
// from the document, an ordinary model (engine/model/: simple shapes joined, cut and painted, each following a bone), and the
// modelling core builds and skins it. So a character is edited with sliders, drawn by the same renderer as everything else, moved
// by the same clips as Kawabe's people (figure/rig.js), and changed by Claude through one command, like a model.
//
//   newCharacter(name)            -> a document
//   repairCharacter(doc)          -> { doc, problems }      every value fitted to its limits; unknown things dropped
//   characterModel(doc, models)   -> { parts: [{ name, model }], rig, head }     models: the world's own models, for what the character wears
//   characterComps(doc)           -> the behaviours a figure of this character starts with (walk, health, and player or bot)
//   PARTS                         the designer's sections, each with its fields
//   PRESETS, randomCharacter(seed)
import { makeRig, BONE_NAMES } from '../figure/rig.js';
import { cleanLook, lookSays, SLIDERS, LOOK } from './look.js';

export const SCHEMA = 'arcadia.character/1';
export const RESERVED = ['wayfarer', 'villager', 'still'];      // figure kinds that are not characters of a world
export const LIMITS = { extras: 8 };

const num = (d, min, max, step, label, unit) => ({ t: 'num', d, min, max, step, label, ...(unit ? { unit } : {}) });
const pick = (d, options, label) => ({ t: 'pick', d, options, label });
const hex = (d, label) => ({ t: 'hex', d, label });
const bool = (d, label) => ({ t: 'bool', d, label });
const text = (d, max, label) => ({ t: 'text', d, max, label });

export const HAIR = ['bald', 'crop', 'short', 'side', 'bob', 'long', 'pony', 'bun', 'spikes', 'mohawk', 'curls', 'afro', 'flowing', 'topknot'];      // (flowing and topknot hang loose down the back, and move)
export const HATS = ['none', 'cap', 'straw', 'helmet', 'hood', 'crown'];
export const TOPS = ['tee', 'shirt', 'tunic', 'jacket', 'vest', 'armour', 'robe', 'longrobe', 'none'];
export const BOTTOMS = ['trousers', 'shorts', 'skirt'];
export const WEAR = { hat: 'On the head', face: 'On the face', hand: 'In the right hand', off: 'In the left hand', back: 'On the back', belt: 'At the hip' };

// The designer's sections. A field's key is its path in the document.
export const PARTS = {
  body: { label: 'Body', icon: 'body', fields: {
    'build.height': num(1.62, 0.8, 2.4, 0.01, 'Height', 'm'), 'build.head': num(1.28, 0.8, 1.9, 0.01, 'Head size'), 'build.legs': num(0.94, 0.7, 1.25, 0.01, 'Leg length'), 'build.arms': num(1, 0.75, 1.25, 0.01, 'Arm length'),
    'build.shoulders': num(1, 0.7, 1.45, 0.01, 'Shoulders'), 'build.bulk': num(0.1, -1, 1, 0.05, 'Build'), 'build.chest': num(1, 0.75, 1.45, 0.01, 'Chest'), 'build.belly': num(0, 0, 1, 0.05, 'Belly'), 'build.hips': num(1, 0.75, 1.45, 0.01, 'Hips'),
    'build.hands': num(1.15, 0.7, 1.8, 0.05, 'Hands'), 'build.feet': num(1.15, 0.7, 1.8, 0.05, 'Feet'), 'colors.skin': hex('#e2a878', 'Skin') } },
  face: { label: 'Face', icon: 'face', fields: {
    'face.width': num(1, 0.85, 1.25, 0.01, 'Width'), 'face.chin': num(0, -1, 1, 0.05, 'Chin'), 'face.eyes': pick('round', ['round', 'oval', 'narrow', 'big', 'dot'], 'Eyes'), 'face.eyeSize': num(1.15, 0.6, 1.8, 0.05, 'Eye size'),
    'face.eyeGap': num(1.06, 0.75, 1.35, 0.01, 'Eyes apart'), 'face.eyeHeight': num(0, -1, 1, 0.05, 'Eye height'), 'colors.eyes': hex('#3a2a20', 'Eye colour'), 'face.brows': pick('soft', ['none', 'soft', 'straight', 'angled', 'thick'], 'Brows'),
    'face.nose': pick('button', ['none', 'button', 'small', 'long', 'wide'], 'Nose'), 'face.mouth': pick('smile', ['smile', 'line', 'small', 'open', 'none'], 'Mouth'), 'face.ears': num(1, 0, 1.8, 0.05, 'Ears'), 'face.pointed': bool(false, 'Pointed ears'),
    'face.blush': num(0.25, 0, 1, 0.05, 'Blush'), 'face.beard': pick('none', ['none', 'stubble', 'short', 'full', 'moustache'], 'Beard') } },
  hair: { label: 'Hair', icon: 'hair', choice: 'hair.style', fields: { 'hair.style': pick('short', HAIR, 'Style'), 'colors.hair': hex('#4a2f1d', 'Hair colour'), 'hair.hat': pick('none', HATS, 'Headwear'), 'colors.hat': hex('#c8402f', 'Headwear colour') } },
  outfit: { label: 'Outfit', icon: 'outfit', choice: 'outfit.top', fields: {
    'outfit.top': pick('tunic', TOPS, 'Top'), 'outfit.sleeves': pick('long', ['long', 'short', 'none', 'wide'], 'Sleeves'), 'colors.top': hex('#ece3cf', 'Top colour'), 'outfit.bottom': pick('trousers', BOTTOMS, 'Bottom'), 'colors.bottom': hex('#3f4a66', 'Bottom colour'),
    'outfit.shoes': pick('boots', ['shoes', 'boots', 'bare'], 'Shoes'), 'colors.shoes': hex('#6b4630', 'Shoe colour'), 'outfit.belt': bool(true, 'Belt'), 'outfit.sash': bool(false, 'Sash'), 'outfit.gloves': bool(false, 'Gloves'), 'outfit.neck': pick('none', ['none', 'scarf', 'cape', 'cloak'], 'Scarf, cape or cloak'), 'colors.cloak': hex('#3b4350', 'Cloak colour'),
    'colors.trim': hex('#c8402f', 'Trim colour') } },
  extras: { label: 'Extras', icon: 'accessory', fields: {} },
  abilities: { label: 'Abilities', icon: 'ability', fields: {
    'abilities.role': pick('player', ['player', 'bot', 'stand'], 'When placed'), 'abilities.pace': num(5.2, 0.5, 14, 0.1, 'Speed', 'm/s'), 'abilities.jump': num(5, 0, 14, 0.5, 'Jump', 'm/s'), 'abilities.hp': num(3, 1, 1000, 1, 'Hit points'),
    'abilities.strike': bool(true, 'Can strike'), 'abilities.bot': pick('wander', ['wander', 'patrol', 'chase', 'guard'], 'As a bot'), 'abilities.sight': num(9, 0, 200, 0.5, 'Sees', 'm'), 'abilities.damage': num(1, 0, 1000, 1, 'Damage'), 'abilities.says': text('', 600, 'Says') } },
};
export const FIELDS = Object.assign({}, ...Object.values(PARTS).map((p) => p.fields));
const EXTRA = { model: text('', 32, 'Model'), wear: pick('hand', Object.keys(WEAR), 'Worn'), pos: { t: 'vec3', d: [0, 0, 0], min: -2, max: 2, step: 0.01, unit: 'm', label: 'Offset' }, rot: { t: 'vec3', d: [0, 0, 0], min: -360, max: 360, step: 1, unit: '\u00b0', label: 'Turned' }, scale: num(1, 0.05, 20, 0.01, 'Size') };
export const EXTRA_FIELDS = EXTRA;

const isHex = (v) => typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v);
const getPath = (o, path) => path.split('.').reduce((x, k) => (x == null ? undefined : x[k]), o);
export const setPath = (o, path, v) => { const ks = path.split('.'); let x = o; for (let i = 0; i < ks.length - 1; i++) { if (x[ks[i]] == null || typeof x[ks[i]] !== 'object') x[ks[i]] = {}; x = x[ks[i]]; } x[ks.at(-1)] = v; return o; };
const fitNum = (f, v) => { const n = Number(v); if (!Number.isFinite(n)) return null; const c = Math.min(f.max, Math.max(f.min, n)); return +c.toFixed(4); };
// one value fitted to its field: the value, or undefined when it cannot be used at all
function fitField(f, v) {
  if (f.t === 'num') { const n = fitNum(f, v); return n == null ? undefined : n; }
  if (f.t === 'pick') return f.options.includes(v) ? v : undefined;
  if (f.t === 'hex') return isHex(v) ? v.toLowerCase() : undefined;
  if (f.t === 'bool') return typeof v === 'boolean' ? v : undefined;
  if (f.t === 'text') return typeof v === 'string' ? v.slice(0, f.max) : undefined;
  if (f.t === 'vec3') return Array.isArray(v) && v.length === 3 && v.every((n) => Number.isFinite(+n)) ? v.map((n) => +Math.min(f.max, Math.max(f.min, +n)).toFixed(4)) : undefined;
  return undefined;
}

export function newCharacter(name = 'Someone') { const doc = { schema: SCHEMA, name: String(name).slice(0, 80), extras: [] }; for (const [path, f] of Object.entries(FIELDS)) setPath(doc, path, f.d); return doc; }

// The document made whole: every field present and within its limits, nothing else kept. problems says, in plain words, what was changed.
export function repairCharacter(input) {
  const problems = [], src = input && typeof input === 'object' ? input : {}, doc = { schema: SCHEMA, name: typeof src.name === 'string' && src.name.trim() ? src.name.trim().slice(0, 80) : 'Someone', extras: [] };
  if (src.schema != null && src.schema !== SCHEMA) problems.push({ path: 'schema', message: `this is not a character (its schema is "${String(src.schema).slice(0, 40)}"); it was read as one anyway` });
  for (const [path, f] of Object.entries(FIELDS)) {
    const v = getPath(src, path), fit = v === undefined ? undefined : fitField(f, v);
    if (v !== undefined && fit === undefined) problems.push({ path, message: `${f.label} cannot be ${JSON.stringify(v)?.slice(0, 40)}${f.t === 'pick' ? '; it is one of ' + f.options.join(', ') : ''}; the usual ${JSON.stringify(f.d)} was used` });
    else if (f.t === 'num' && v !== undefined && fit !== +(+v).toFixed(4)) problems.push({ path, message: `${f.label} was brought within ${f.min} to ${f.max}` });
    setPath(doc, path, fit === undefined ? f.d : fit);
  }
  for (const x of Array.isArray(src.extras) ? src.extras : []) {
    if (doc.extras.length >= LIMITS.extras) { problems.push({ path: 'extras', message: `a character wears at most ${LIMITS.extras} extras; the rest were left off` }); break; }
    if (!x || typeof x.model !== 'string' || !/^[a-z][a-z0-9_-]{0,31}$/.test(x.model)) { problems.push({ path: 'extras', message: 'an extra names the model it is made from (a model of this world); one without was left off' }); continue; }
    const e = { model: x.model }; for (const k of ['wear', 'pos', 'rot', 'scale']) { const fit = x[k] === undefined ? undefined : fitField(EXTRA[k], x[k]); e[k] = fit === undefined ? (Array.isArray(EXTRA[k].d) ? EXTRA[k].d.slice() : EXTRA[k].d) : fit; }
    doc.extras.push(e);
  }
  if (src.lifelike && typeof src.lifelike === 'object') doc.lifelike = cleanLook(src.lifelike, problems);      // (lifelike: a body of the open character kit, shaped by this look, in place of the one sculpted here: look.js, figure/lifelike.js)
  if (src.brought && typeof src.brought === 'object') doc.brought = { from: String(src.brought.from || 'a file').slice(0, 80), height: Number.isFinite(+src.brought.height) ? +(+src.brought.height).toFixed(3) : doc.build.height };      // (brought: this one stands in for somebody whose surface is a file kept in one browser: figure/own.js)
  return { doc, problems };
}
export const validateCharacter = (doc) => repairCharacter(doc).problems;

// ---------------------------------------------------------------------------------------------- colour
const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const toHex = (c) => '#' + c.map((v) => Math.round(Math.min(255, Math.max(0, v))).toString(16).padStart(2, '0')).join('');
export const mix = (a, b, t) => { const A = rgb(a), B = rgb(b); return toHex(A.map((v, i) => v + (B[i] - v) * t)); };
const shade = (h, k) => toHex(rgb(h).map((v) => v * k));

// ---------------------------------------------------------------------------------------------- the model
// Sizes are those of an adult 1.75 m tall, scaled to the character's height; places come from the skeleton's joints, so longer
// legs or wider shoulders move everything that hangs on them.
const EYES = { round: [1, 1], oval: [1.2, 0.84], narrow: [1.28, 0.52], big: [1.28, 1.36], dot: [0, 0] };
const WEAR_AT = { hat: 'head', face: 'head', hand: 'handR', off: 'handL', back: 'chest', belt: 'hips' };

// The body is built with its arms held away from its sides, SPREAD degrees out from where they hang: a hand that hung against a hip
// or a skirt would be made one surface with it, and pull it along whenever the arm was raised. `bind` is the skeleton as it was built
// on (body.js ties the surface to the bones in that pose); `rig` is the skeleton at rest, arms hanging, which every clip is a turn from.
export const SPREAD = 24;
const spreadArms = (rig) => { const a = SPREAD * Math.PI / 180, out = rig.bones.map((b) => ({ ...b, pos: b.pos.slice() })); for (const [side, s] of [['L', -1], ['R', 1]]) { const sh = rig.joints['upperArm' + side], c = Math.cos(a), q = Math.sin(a) * s; for (const n of ['forearm', 'hand']) { const b = out.find((x) => x.name === n + side), dx = b.pos[0] - sh[0], dy = b.pos[1] - sh[1]; b.pos[0] = sh[0] + dx * c - dy * q; b.pos[1] = sh[1] + dx * q + dy * c; } } return { ...rig, bones: out, joints: Object.fromEntries(out.map((b) => [b.name, b.pos])) }; };

export function characterModel(input, models = {}) {
  const ch = repairCharacter(input).doc, b = ch.build, f = ch.face, o = ch.outfit, c = ch.colors;
  const rig = makeRig({ height: b.height, legs: b.legs, arms: b.arms, shoulders: b.shoulders, head: b.head }), bind = spreadArms(rig), J = bind.joints, U = rig.height / 1.75, u = (v) => +(v * U).toFixed(4), r4 = (v) => +v.toFixed(4);
  const B = 1 + 0.26 * b.bulk, T = 1 + 0.3 * b.bulk, sh = J.upperArmR, el = J.forearmR, ha = J.handR, hip = J.upperLegR, kn = J.lowerLegR, an = J.footR, ny = J.neck[1], hy = J.hips[1], trunk = ny - hy;
  // Two models on one skeleton: the head (face, hair, what is worn on it) is built much finer than the body, because a face is
  // small and is what gets looked at. They overlap at the neck and are drawn together.
  const made = { body: [], head: [] }; let shapes = made.body, n = 0;
  const S = (kind, name, p, rest = {}) => { const s = { id: rest.id || 'c' + (++n), name, kind, p, ...rest }; shapes.push(s); return s; };
  // a limb piece from joint a down to joint b: an upright capsule (r0 at the top, r1 at the bottom) turned to lie along them
  const limb = (name, a, d, r0, r1, rest) => { const v = [d[0] - a[0], d[1] - a[1], d[2] - a[2]], len = Math.hypot(v[0], v[1], v[2]), roll = Math.atan2(v[0], -v[1]) * 180 / Math.PI, pitch = -Math.atan2(v[2], Math.hypot(v[0], v[1])) * 180 / Math.PI;
    return S('capsule', name, { radius: r4(r1), top: r4(r0), height: r4(len + r0 + r1) }, { pos: [0, 1, 2].map((k) => r4((a[k] + d[k]) / 2 + (k === 1 ? (r0 - r1) / 2 : 0))), rot: [+pitch.toFixed(2), 0, +roll.toFixed(2)], ...rest }); };

  // a tube (like a lathe) is centred on its own box, wherever its path was drawn: this is where that box's middle lies, so the path can be put where it was drawn
  const tubeMid = (pts, radii) => { const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; pts.forEach((q, i) => { for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], q[k] - radii[i]); hi[k] = Math.max(hi[k], q[k] + radii[i]); } }); return [0, 1, 2].map((k) => (lo[k] + hi[k]) / 2); };
  // part of a limb, from t0 to t1 of the way down it, a little fatter than the limb is there: a sleeve, a trouser leg, a boot
  const cuff = (name, a, d, r0, r1, t0, t1, fat, rest) => { const at3 = (t) => [0, 1, 2].map((k) => a[k] + (d[k] - a[k]) * t); return limb(name, at3(t0), at3(t1), (r0 + (r1 - r0) * t0) * fat, (r0 + (r1 - r0) * t1) * fat, rest); };
  // what the clothes are made of and where their colours go
  const bare = o.top === 'none', gown = o.top === 'longrobe', robe = o.top === 'robe' || gown, armour = o.top === 'armour', wide = o.sleeves === 'wide' && !bare && o.top !== 'vest' && o.top !== 'armour', sleeves = o.top === 'vest' || bare ? 'none' : wide ? 'long' : o.sleeves === 'wide' ? 'long' : o.top === 'tee' && o.sleeves === 'long' ? 'short' : o.sleeves;
  const topCol = bare ? c.skin : c.top, topFin = bare ? 'skin' : armour ? 'metal' : 'fabric', legCol = robe ? c.top : c.bottom, skirt = o.bottom === 'skirt' && !robe, shorts = o.bottom === 'shorts' && !robe;
  const thighCol = skirt || shorts ? c.skin : legCol, shinCol = skirt || shorts ? c.skin : legCol, thighFin = skirt || shorts ? 'skin' : 'fabric', shinFin = skirt || shorts ? 'skin' : 'fabric';
  const upperCol = sleeves === 'long' ? topCol : c.skin, upperFin = sleeves === 'long' ? topFin : 'skin', foreCol = sleeves === 'long' ? topCol : c.skin, foreFin = sleeves === 'long' ? topFin : 'skin';

  // ---- trunk: one soft body in the top's colour; what is worn below the waist is then painted on, so the waistline is a line
  const wy = hy + u(0.1);
  S('ellipsoid', 'Pelvis', { size: [u(0.31) * b.hips * T, u(0.25), u(0.21) * T * (1 + 0.2 * b.belly)].map(r4) }, { pos: [0, r4(hy + u(0.02)), 0], color: topCol, finish: topFin, bone: 'hips' });
  S('ellipsoid', 'Waist', { size: [u(0.262) * T * (1 + 0.5 * b.belly), trunk * 0.56, u(0.19) * T * (1 + b.belly)].map(r4) }, { pos: [0, r4(hy + trunk * 0.32), u(0.006 + 0.06 * b.belly)], blend: u(0.06), color: topCol, finish: topFin, bone: 'spine' });
  S('ellipsoid', 'Chest', { size: [u(0.3) * b.chest * T, trunk * 0.64, u(0.215) * T * (0.85 + 0.15 * b.chest)].map(r4) }, { pos: [0, r4(hy + trunk * 0.62), 0], blend: u(0.06), color: topCol, finish: topFin, bone: 'chest' });
  S('ellipsoid', 'Shoulders', { size: [2 * sh[0] * 0.97 + u(0.012) * b.bulk, u(0.11) * T, u(0.165) * T].map(r4) }, { pos: [0, r4(sh[1] - u(0.008)), 0], blend: u(0.045), color: topCol, finish: topFin, bone: 'chest' });
  if (!robe) S('box', 'Bottoms', { size: [u(1.2), r4(wy + u(0.5)), u(1.2)] }, { pos: [0, r4((wy - u(0.5)) / 2), 0], op: 'paint', color: legCol, finish: 'fabric' });
  if (o.belt && !bare && !o.sash) S('cylinder', 'Belt', { radius: u(0.4), height: u(0.032) }, { pos: [0, r4(wy + u(0.012)), 0], op: 'paint', color: c.trim, finish: 'matte' });

  // ---- neck and head. Everything on the head is placed from its centre and grows with it.
  const H = b.head * U, fw = f.width, hc = [0, ny + u(0.012) + 0.124 * H, 0.015 * H], at = (x, y, z) => [r4(hc[0] + x * H), r4(hc[1] + y * H), r4(hc[2] + z * H)], hs = (...v) => v.map((x) => r4(x * H));
  S('capsule', 'Neck', { radius: r4(u(0.052) * (1 + 0.22 * b.bulk)), height: u(0.16) }, { pos: [0, r4(ny + u(0.012)), u(0.005)], blend: u(0.012), color: c.skin, finish: 'skin', bone: 'neck' });
  shapes = made.head;
  S('ellipsoid', 'Head', { size: hs(0.24 * fw, 0.262, 0.25) }, { pos: at(0, 0, 0), color: c.skin, finish: 'skin', bone: 'head', ...(f.chin < -0.02 ? { mods: { taper: +(0.38 * f.chin).toFixed(3) } } : {}) });
  if (f.chin > 0.02) S('ellipsoid', 'Jaw', { size: hs(0.19 * fw * (1 + 0.28 * f.chin), 0.12, 0.185) }, { pos: at(0, -0.072, 0.014), blend: r4(0.035 * H), color: c.skin, finish: 'skin', bone: 'head' });
  if (f.ears > 0.04) {
    if (f.pointed) S('cone', 'Ear', { radius: r4(0.03 * H * f.ears), top: 0, height: r4(0.11 * H * f.ears) }, { pos: at(0.125 * fw, 0.012, -0.02), rot: [-8, 0, -62], scale: [1, 1, 0.45], blend: r4(0.012 * H), color: c.skin, finish: 'skin', bone: 'head', mirror: 'x' });
    else S('ball', 'Ear', { radius: r4(0.03 * H * f.ears) }, { pos: at(0.12 * fw, -0.006, -0.015), scale: [0.5, 1, 0.8], blend: r4(0.01 * H), color: c.skin, finish: 'skin', bone: 'head', mirror: 'x' });
  }
  if (f.nose === 'button') S('ball', 'Nose', { radius: r4(0.019 * H) }, { pos: at(0, -0.021, 0.125), blend: r4(0.02 * H), color: c.skin, finish: 'skin', bone: 'head' });
  else if (f.nose === 'small') S('ball', 'Nose', { radius: r4(0.013 * H) }, { pos: at(0, -0.022, 0.124), blend: r4(0.016 * H), color: c.skin, finish: 'skin', bone: 'head' });
  else if (f.nose === 'long') S('capsule', 'Nose', { radius: r4(0.013 * H), height: r4(0.058 * H) }, { pos: at(0, -0.012, 0.122), rot: [-22, 0, 0], blend: r4(0.016 * H), color: c.skin, finish: 'skin', bone: 'head' });
  else if (f.nose === 'wide') S('ellipsoid', 'Nose', { size: hs(0.052, 0.03, 0.036) }, { pos: at(0, -0.027, 0.118), blend: r4(0.018 * H), color: c.skin, finish: 'skin', bone: 'head' });
  // a beard goes on before the mouth, which is painted over it
  const jawPaint = () => S('ellipsoid', 'Beard', { size: hs(0.25 * fw, 0.13, 0.21) }, { pos: at(0, -0.116, 0.035), op: 'paint', blend: f.beard === 'stubble' ? r4(0.02 * H) : 0, color: f.beard === 'stubble' ? mix(c.skin, c.hair, 0.4) : c.hair, finish: 'matte' });
  if (f.beard === 'stubble' || f.beard === 'short') jawPaint();
  if (f.beard === 'full') { jawPaint(); S('ellipsoid', 'Beard', { size: hs(0.17 * fw, 0.16, 0.15) }, { pos: at(0, -0.118, 0.05), blend: r4(0.02 * H), color: c.hair, finish: 'matte', bone: 'head' }); }
  if (f.beard === 'moustache' || f.beard === 'full') S('ellipsoid', 'Moustache', { size: hs(0.085, 0.024, 0.034) }, { pos: at(0, -0.05, 0.122), blend: r4(0.006 * H), color: c.hair, finish: 'matte', bone: 'head' });
  // the face is painted on: eyes, brows, mouth, a little colour in the cheeks
  const ex = 0.052 * f.eyeGap * Math.sqrt(fw), ey = 0.012 + 0.022 * f.eyeHeight, es = f.eyeSize, [ew, eh] = EYES[f.eyes] || EYES.round;
  if (f.blush > 0.02) S('ball', 'Cheek', { radius: r4(0.03 * H) }, { pos: at(0.074 * fw, -0.036, 0.09), op: 'paint', blend: r4(0.022 * H), color: mix(c.skin, '#e2665c', 0.5 * f.blush), finish: 'skin', mirror: 'x' });
  if (f.eyes === 'dot') S('ball', 'Eye', { radius: r4(0.021 * H * es) }, { pos: at(ex, ey, 0.108), op: 'paint', color: '#1c1614', finish: 'gloss', mirror: 'x' });
  else {
    S('ball', 'Eye white', { radius: r4(0.031 * H * es) }, { pos: at(ex, ey, 0.097), scale: [ew, eh, 1], op: 'paint', color: '#fbfaf7', finish: 'gloss', mirror: 'x' });
    S('ball', 'Iris', { radius: r4(0.0185 * H * es * Math.min(1.12, Math.max(0.8, eh))) }, { pos: at(ex * 0.97, ey - 0.002, 0.119), op: 'paint', color: c.eyes, finish: 'gloss', mirror: 'x' });
  }
  if (f.brows !== 'none') S('ellipsoid', 'Brow', { size: hs(0.052, f.brows === 'thick' ? 0.026 : 0.0165, 0.05) }, { pos: at(ex, ey + 0.022 + 0.021 * es * Math.max(0.6, eh), 0.106), rot: [0, 0, f.brows === 'angled' ? -16 : f.brows === 'soft' ? 8 : 0], op: 'paint', color: shade(c.hair, 0.72), finish: 'matte', mirror: 'x' });
  if (f.mouth === 'smile') { const g = S('group', 'Mouth', {}, { op: 'paint', color: '#a8473f', finish: 'skin' }); S('ellipsoid', 'Smile', { size: hs(0.086, 0.05, 0.09) }, { parent: g.id, pos: at(0, -0.062, 0.1) }); S('ellipsoid', 'Smile top', { size: hs(0.12, 0.05, 0.11) }, { parent: g.id, pos: at(0, -0.044, 0.1), op: 'cut' }); }
  else if (f.mouth === 'line') S('ellipsoid', 'Mouth', { size: hs(0.072, 0.019, 0.08) }, { pos: at(0, -0.071, 0.1), op: 'paint', color: '#a8473f', finish: 'skin' });
  else if (f.mouth === 'small') S('ellipsoid', 'Mouth', { size: hs(0.036, 0.022, 0.08) }, { pos: at(0, -0.071, 0.1), op: 'paint', color: '#a8473f', finish: 'skin' });
  else if (f.mouth === 'open') S('ellipsoid', 'Mouth', { size: hs(0.052, 0.038, 0.08) }, { pos: at(0, -0.072, 0.1), op: 'paint', color: '#5a2420', finish: 'skin' });

  // ---- hair
  const hair = (kind, name, p, rest) => S(kind, name, p, { color: c.hair, finish: 'matte', bone: 'head', ...rest }), st = ch.hair.style;
  const cap = () => hair('ellipsoid', 'Hair', { size: hs(0.25 * fw, 0.15, 0.266) }, { pos: at(0, 0.07, -0.026), rot: [-15, 0, 0] });
  const short = () => { hair('ellipsoid', 'Hair', { size: hs(0.266 * fw, 0.16, 0.285) }, { pos: at(0, 0.068, -0.04), rot: [-17, 0, 0] }); hair('ball', 'Hair back', { radius: r4(0.118 * H) }, { pos: at(0, -0.006, -0.067), blend: r4(0.02 * H) }); };
  const bob = () => { hair('ellipsoid', 'Hair', { size: hs(0.29 * fw, 0.19, 0.29) }, { pos: at(0, 0.046, -0.03), rot: [-8, 0, 0] }); hair('ellipsoid', 'Hair sides', { size: hs(0.288 * fw, 0.25, 0.2) }, { pos: at(0, -0.04, -0.062), blend: r4(0.02 * H) }); hair('ellipsoid', 'Fringe', { size: hs(0.22 * fw, 0.055, 0.08) }, { pos: at(0, 0.09, 0.09), blend: r4(0.015 * H) }); };
  if (st === 'crop') cap();
  else if (st === 'short') short();
  else if (st === 'side') { short(); hair('ellipsoid', 'Fringe', { size: hs(0.2, 0.07, 0.1) }, { pos: at(0.032, 0.086, 0.084), rot: [0, 0, -12], blend: r4(0.02 * H) }); }
  else if (st === 'bob') bob();
  else if (st === 'long') { bob(); hair('ellipsoid', 'Hair length', { size: hs(0.25 * fw, 0.4, 0.115) }, { pos: at(0, -0.2, -0.1), blend: r4(0.03 * H), bone: 'chest' }); }
  else if (st === 'flowing') { bob(); hair('ellipsoid', 'Hair length', { size: hs(0.235 * fw, 0.56, 0.085) }, { pos: at(0, -0.285, -0.125), rot: [4, 0, 0], blend: r4(0.03 * H), bone: 'trail' }); }
  else if (st === 'topknot') { short(); hair('ball', 'Knot', { radius: r4(0.05 * H) }, { pos: at(0, 0.158, -0.035), blend: r4(0.012 * H) }); hair('cylinder', 'Knot band', { radius: r4(0.034 * H), height: r4(0.026 * H) }, { pos: at(0, 0.128, -0.03), blend: 0, color: c.trim, finish: 'fabric' }); hair('ellipsoid', 'Hair length', { size: hs(0.2 * fw, 0.46, 0.075) }, { pos: at(0, -0.225, -0.125), rot: [4, 0, 0], blend: r4(0.03 * H), bone: 'trail' }); }
  else if (st === 'pony') { short(); const pts = [[0, 0.02, -0.12], [0, -0.03, -0.185], [0, -0.15, -0.2], [0, -0.26, -0.165]], rr = [0.034, 0.044, 0.038, 0.014], mid = tubeMid(pts, rr); hair('tube', 'Ponytail', { points: pts.map((q) => hs(...q)), radii: hs(...rr), smooth: true }, { pos: at(...mid), blend: r4(0.012 * H), bone: 'trail', rigid: true }); }
  else if (st === 'bun') { short(); hair('ball', 'Bun', { radius: r4(0.06 * H) }, { pos: at(0, 0.112, -0.09), blend: r4(0.01 * H) }); }
  else if (st === 'spikes') { cap(); for (const [x, y, z, tip, lean] of [[0, 0.15, 0.04, 34, 0], [0.06, 0.14, -0.01, 8, -30], [-0.06, 0.14, -0.01, 8, 30], [0, 0.155, -0.04, -6, 0], [0.045, 0.125, -0.09, -40, -22], [-0.045, 0.125, -0.09, -40, 22], [0, 0.11, -0.12, -62, 0]]) hair('cone', 'Spike', { radius: r4(0.042 * H), top: 0, height: r4(0.13 * H) }, { pos: at(x, y, z), rot: [tip, 0, lean], blend: r4(0.012 * H) }); }
  else if (st === 'mohawk') hair('ellipsoid', 'Mohawk', { size: hs(0.045, 0.15, 0.3) }, { pos: at(0, 0.115, -0.03), rot: [-14, 0, 0] });
  else if (st === 'curls') { hair('ball', 'Hair', { radius: r4(0.15 * H) }, { pos: at(0, 0.05, -0.03) }); const g = S('group', 'Curls', {}, { pos: at(0, 0.07, -0.03), blend: r4(0.03 * H), color: c.hair, finish: 'matte', bone: 'head' }); S('ball', 'Curl', { radius: r4(0.062 * H) }, { parent: g.id, pos: hs(0.112, 0, 0), blend: r4(0.02 * H), color: c.hair, finish: 'matte', mods: { radial: { count: 8, axis: 'y', angle: 360 } } }); }
  else if (st === 'afro') hair('ball', 'Hair', { radius: r4(0.178 * H) }, { pos: at(0, 0.082, -0.068) });
  // headwear
  const hat = ch.hair.hat;
  if (hat === 'cap') { S('ellipsoid', 'Cap', { size: hs(0.27 * fw, 0.15, 0.285) }, { pos: at(0, 0.078, -0.016), rot: [-6, 0, 0], color: c.hat, finish: 'fabric', bone: 'head' }); S('ellipsoid', 'Peak', { size: hs(0.19, 0.022, 0.15) }, { pos: at(0, 0.052, 0.15), rot: [8, 0, 0], blend: r4(0.008 * H), color: c.hat, finish: 'fabric', bone: 'head' }); }
  else if (hat === 'straw') S('lathe', 'Straw hat', { points: [[0.3, 0], [0.3, 0.014], [0.135, 0.03], [0.125, 0.085], [0.09, 0.12], [0.001, 0.128]].map((p) => hs(...p)), smooth: false }, { pos: at(0, 0.112, -0.012), rot: [-6, 0, 0], color: c.hat, finish: 'fabric', bone: 'head' });
  else if (hat === 'helmet') { const g = S('group', 'Helmet', {}, { color: c.hat, finish: 'metal', bone: 'head' }); S('ellipsoid', 'Dome', { size: hs(0.29 * fw, 0.3, 0.3) }, { parent: g.id, pos: at(0, 0.012, -0.008), color: c.hat, finish: 'metal' }); S('box', 'Face opening', { size: hs(0.2 * fw, 0.2, 0.3), round: r4(0.03 * H) }, { parent: g.id, pos: at(0, -0.062, 0.14), op: 'cut', color: shade(c.hat, 0.6), finish: 'metal' }); S('box', 'Open below', { size: hs(0.5, 0.2, 0.5) }, { parent: g.id, pos: at(0, -0.21, 0), op: 'cut', color: shade(c.hat, 0.6), finish: 'metal' }); }
  else if (hat === 'hood') { const g = S('group', 'Hood', {}, { color: c.hat, finish: 'fabric', bone: 'head', blend: u(0.02) }); S('ellipsoid', 'Hood', { size: hs(0.325 * fw, 0.345, 0.34) }, { parent: g.id, pos: at(0, 0.008, -0.028), color: c.hat, finish: 'fabric' }); S('ellipsoid', 'Face opening', { size: hs(0.215 * fw, 0.25, 0.3) }, { parent: g.id, pos: at(0, -0.012, 0.135), op: 'cut', color: shade(c.hat, 0.55), finish: 'fabric' }); }
  else if (hat === 'crown') { const g = S('group', 'Crown', {}, { pos: at(0, 0.108, -0.012), color: c.hat, finish: 'metal', bone: 'head' }); S('cylinder', 'Band', { radius: r4(0.104 * H), height: r4(0.04 * H) }, { parent: g.id, color: c.hat, finish: 'metal' }); S('cone', 'Point', { radius: r4(0.026 * H), top: 0, height: r4(0.07 * H) }, { parent: g.id, pos: hs(0.09, 0.05, 0), color: c.hat, finish: 'metal', mods: { radial: { count: 6, axis: 'y', angle: 360 } } }); S('cylinder', 'Hollow', { radius: r4(0.088 * H), height: r4(0.3 * H) }, { parent: g.id, op: 'cut', color: shade(c.hat, 0.7), finish: 'metal' }); }

  shapes = made.body;
  // ---- legs, then arms: each limb is a group whose pieces blend with one another, mirrored across the body. Legs first, or a
  // thigh's wide blend would web across to the forearm hanging beside it.
  const leg = S('group', 'Leg', {}, { blend: u(0.04), mirror: 'x' }), fe = b.feet;
  limb('Thigh', hip, kn, u(0.084) * B * Math.sqrt(b.hips), u(0.062) * B, { parent: leg.id, color: thighCol, finish: thighFin, bone: 'upperLegR' });
  limb('Shin', kn, an, u(0.062) * B, u(0.043) * B, { parent: leg.id, blend: u(0.03), color: shinCol, finish: shinFin, bone: 'lowerLegR' });
  S('ellipsoid', 'Foot', { size: [u(0.1) * fe, u(0.085) * (0.85 + 0.15 * fe), u(0.24) * fe].map(r4) }, { parent: leg.id, pos: [an[0], u(0.044), r4(u(0.045) * fe)], blend: u(0.012), color: o.shoes === 'bare' ? c.skin : c.shoes, finish: o.shoes === 'bare' ? 'skin' : 'rubber', bone: 'footR' });
  if (shorts) cuff('Shorts leg', hip, kn, u(0.084) * B * Math.sqrt(b.hips), u(0.062) * B, 0, 0.56, 1.13, { parent: leg.id, color: c.bottom, finish: 'fabric', bone: 'upperLegR' });
  if (o.shoes === 'boots') cuff('Boot', kn, an, u(0.062) * B, u(0.043) * B, 0.42, 1, 1.16, { parent: leg.id, color: c.shoes, finish: 'rubber', bone: 'lowerLegR' });
  if (skirt) S('cone', 'Skirt', { radius: r4(u(0.215) * b.hips * T), top: r4(u(0.145) * b.hips * T), height: u(0.27) }, { pos: [0, r4(hy - u(0.065)), 0], blend: u(0.015), color: c.bottom, finish: 'fabric', bone: 'hips' });
  if (o.top === 'tunic') { S('cone', 'Tunic hem', { radius: r4(u(0.185) * b.hips * T), top: r4(u(0.158) * b.hips * T), height: u(0.22) }, { pos: [0, r4(hy - u(0.04)), 0], blend: u(0.015), color: c.top, finish: 'fabric', bone: 'hips' }); S('cylinder', 'Tunic', { radius: u(0.4), height: u(0.24) }, { pos: [0, r4(wy - u(0.1)), 0], op: 'paint', color: c.top, finish: 'fabric' }); if (o.belt) S('cylinder', 'Belt', { radius: u(0.4), height: u(0.032) }, { pos: [0, r4(wy + u(0.012)), 0], op: 'paint', color: c.trim, finish: 'matte' }); }
  // (a long robe falls to the ankle and flares; a band of the trim runs round its hem)
  if (robe) { const up = gown ? 0.02 : 0.35, low = an[1] + (kn[1] - an[1]) * up; S('cone', 'Robe', { radius: r4(u(gown ? 0.3 : 0.25) * T), top: r4(u(0.155) * b.hips * T), height: r4(hy - low) }, { pos: [0, r4((hy + low) / 2 + u(0.02)), 0], blend: u(0.02), color: c.top, finish: 'fabric', bone: 'hips' }); if (gown) S('cylinder', 'Hem', { radius: u(0.6), height: u(0.05) }, { pos: [0, r4(low + u(0.045)), 0], op: 'paint', color: c.trim, finish: 'fabric' }); }
  // a sash: a wide band at the waist, knotted behind, its two tails hanging loose
  if (o.sash && !bare) { S('cylinder', 'Sash', { radius: u(0.4), height: u(0.085) }, { pos: [0, r4(wy + u(0.02)), 0], op: 'paint', color: c.trim, finish: 'fabric' }); S('ball', 'Sash knot', { radius: u(0.042) }, { pos: [0, r4(wy + u(0.02)), -u(0.125) * T], scale: [1.25, 0.85, 0.7], blend: u(0.01), color: c.trim, finish: 'fabric', bone: 'hips' });
    for (const sx of [-1, 1]) { const pts = [[0.014 * sx, 0, 0], [0.034 * sx, -0.17, -0.016], [0.05 * sx, -0.37, -0.008]], rr = [0.034, 0.04, 0.032], mid = tubeMid(pts, rr); S('tube', 'Sash tail', { points: pts.map((q) => q.map(u)), radii: rr.map(u), smooth: true }, { pos: [u(mid[0]), r4(wy + u(0.005 + mid[1])), r4(-u(0.135) * T + u(mid[2]))], scale: [1.3, 1, 0.75], blend: u(0.006), color: c.trim, finish: 'fabric', bone: 'sash', rigid: true }); } }
  if (o.top === 'jacket') { S('cylinder', 'Jacket hem', { radius: u(0.4), height: u(0.11) }, { pos: [0, r4(wy - u(0.045)), 0], op: 'paint', color: c.top, finish: 'fabric' }); S('box', 'Jacket front', { size: [u(0.034), r4(trunk * 0.86), u(0.2)] }, { pos: [0, r4(hy + trunk * 0.5), u(0.1)], op: 'paint', color: c.trim, finish: 'fabric' }); }
  if (o.top === 'shirt' || o.top === 'jacket') S('torus', 'Collar', { radius: u(0.062), tube: u(0.017) }, { pos: [0, r4(ny - u(0.004)), u(0.008)], rot: [8, 0, 0], blend: u(0.006), color: o.top === 'jacket' ? c.trim : mix(c.top, '#ffffff', 0.35), finish: 'fabric', bone: 'chest' });
  if (armour) S('ball', 'Shoulder guard', { radius: r4(u(0.082) * B) }, { pos: [r4(sh[0] + u(0.012)), r4(sh[1] + u(0.02)), 0], scale: [1, 0.78, 1], blend: u(0.008), color: c.trim, finish: 'metal', bone: 'chest', mirror: 'x' });

  const arm = S('group', 'Arm', {}, { blend: u(0.022), mirror: 'x' }), hd = b.hands;
  limb('Upper arm', sh, el, u(0.056) * B, u(0.045) * B, { parent: arm.id, color: upperCol, finish: upperFin, bone: 'upperArmR' });
  limb('Forearm', el, ha, u(0.045) * B, u(0.035) * B, { parent: arm.id, blend: u(0.025), color: foreCol, finish: foreFin, bone: 'forearmR' });
  S('ellipsoid', 'Hand', { size: [u(0.054) * hd, u(0.104) * hd, u(0.08) * hd].map(r4) }, { parent: arm.id, pos: [r4(ha[0] + u(0.045) * hd * Math.sin(SPREAD * Math.PI / 180) + u(0.004)), r4(ha[1] - u(0.045) * hd * Math.cos(SPREAD * Math.PI / 180)), u(0.005)], rot: [0, 0, SPREAD], blend: u(0.02), color: o.gloves ? c.trim : c.skin, finish: o.gloves ? 'fabric' : 'skin', bone: 'handR' });
  if (sleeves === 'short') cuff('Sleeve', sh, el, u(0.056) * B, u(0.045) * B, 0, 0.5, 1.15, { parent: arm.id, color: topCol, finish: topFin, bone: 'upperArmR' });
  // a wide sleeve opens like a bell from the elbow to past the wrist, and hangs below the hand
  if (wide) { const a3 = (t) => [0, 1, 2].map((k) => el[k] + (ha[k] - el[k]) * t), top3 = a3(-0.12), low3 = a3(1.06); limb('Wide sleeve', top3, [low3[0], low3[1] - u(0.02), low3[2]], u(0.058) * B, u(0.108), { parent: arm.id, blend: u(0.02), color: topCol, finish: topFin, bone: 'forearmR' }); }

  // ---- round the neck: a scarf whose tail streams behind (it rides the bone that flutters), or a cape down the back
  if (o.neck === 'scarf') { S('torus', 'Scarf', { radius: u(0.082), tube: u(0.03) }, { pos: [0, r4(ny - u(0.012)), u(0.008)], rot: [6, 0, 0], scale: [1.08, 1, 1], blend: u(0.008), color: c.trim, finish: 'fabric', bone: 'chest' }); const pts = [[-0.03, 0, -0.07], [-0.05, -0.1, -0.135], [-0.062, -0.27, -0.16]], rr = [0.03, 0.036, 0.02], mid = tubeMid(pts, rr); S('tube', 'Scarf tail', { points: pts.map((q) => q.map(u)), radii: rr.map(u), smooth: true }, { pos: [u(mid[0]), r4(ny + u(0.005 + mid[1])), u(mid[2])], blend: u(0.008), color: c.trim, finish: 'fabric', bone: 'trail', rigid: true }); }
  // a cloak: a mantle over the shoulders and a long fall behind, hollow like a bell cut down the front, so that it stands off the
  // back and wraps the sides. It rides the three cloak bones, which the wind and its owner's going swing (body.js).
  else if (o.neck === 'cloak') { const top = ny - u(0.02), low = kn[1] - (kn[1] - an[1]) * 0.42, tall = top - low, mid = (top + low) / 2, rb = u(0.33) * T, rt = u(0.2) * T;
    S('ellipsoid', 'Mantle', { size: [r4(2 * sh[0] + u(0.16)), u(0.19), u(0.4) * T].map(r4) }, { pos: [0, r4(sh[1] - u(0.012)), -u(0.012)], blend: u(0.02), color: c.cloak, finish: 'fabric', bone: 'chest' });
    const g = S('group', 'Cloak', {}, { blend: u(0.02), color: c.cloak, finish: 'fabric', bone: 'cape1' });
    S('cone', 'Fall', { radius: r4(rb), top: r4(rt), height: r4(tall) }, { parent: g.id, pos: [0, r4(mid), -u(0.035)], scale: [1, 1, 0.8], color: c.cloak, finish: 'fabric' });
    S('cone', 'Hollow', { radius: r4(rb - u(0.034)), top: r4(rt - u(0.034)), height: r4(tall + u(0.08)) }, { parent: g.id, pos: [0, r4(mid - u(0.03)), -u(0.035)], scale: [1, 1, 0.8], op: 'cut', color: shade(c.cloak, 0.7), finish: 'fabric' });
    S('box', 'Open front', { size: [u(1.2), r4(tall + u(0.2)), u(0.6)] }, { parent: g.id, pos: [0, r4(mid), u(0.3) - u(0.03)], op: 'cut', color: shade(c.cloak, 0.7), finish: 'fabric' });
    S('torus', 'Cloak tie', { radius: u(0.07), tube: u(0.022) }, { pos: [0, r4(ny + u(0.006)), u(0.004)], blend: u(0.008), color: c.trim, finish: 'fabric', bone: 'chest' }); }
  else if (o.neck === 'cape') { S('box', 'Cape', { size: [r4(2 * sh[0] * 0.96), r4(trunk * 1.18), u(0.03)], round: u(0.013) }, { pos: [0, r4(ny - trunk * 0.6), -u(0.135)], rot: [7, 0, 0], color: c.trim, finish: 'fabric', bone: 'chest', rigid: true }); S('torus', 'Cape tie', { radius: u(0.07), tube: u(0.024) }, { pos: [0, r4(ny + u(0.006)), u(0.004)], blend: u(0.008), color: c.trim, finish: 'fabric', bone: 'chest' }); }

  // ---- what they wear and carry: models of the world, each riding one bone as a stiff piece
  const headTop = hc[1] + 0.131 * H - ny, base = { hat: [0, headTop - 0.03 * H, hc[2]], face: [0, hc[1] - ny + 0.012 * H, hc[2] + 0.125 * H], hand: [0, -u(0.075), u(0.03)], off: [0, -u(0.075), u(0.03)], back: [0, (sh[1] - J.chest[1]) * 0.4, -u(0.14)], belt: [u(0.17) * b.hips * T, u(0.03), 0] };
  const turn = { hand: [52, 0, 0], off: [52, 0, 0], back: [0, 0, 28] };
  // what is held goes out with the hand it is in: its place turned about the wrist, and its own turns with a further one about z after them
  const tilted = (v, s) => { const a = s * SPREAD * Math.PI / 180, c = Math.cos(a), q = Math.sin(a); return [v[0] * c - v[1] * q, v[0] * q + v[1] * c, v[2]]; };
  const spun = (deg, by) => { if (!by) return deg; const R = Math.PI / 180, [x, y, z] = deg.map((d) => d * R), a = by * R, cx = Math.cos(x), sx = Math.sin(x), cy = Math.cos(y), sy = Math.sin(y), cz = Math.cos(z), sz = Math.sin(z), ca = Math.cos(a), sa = Math.sin(a);      // (as a model's shapes are turned, model/sdf.js: M = Ry Rx Rz)
    const m = [[cy * cz + sy * sx * sz, -cy * sz + sy * sx * cz, sy * cx], [cx * sz, cx * cz, -sx], [-sy * cz + cy * sx * sz, sy * sz + cy * sx * cz, cy * cx]], n = [m[0].map((v, k) => ca * v - sa * m[1][k]), m[0].map((v, k) => sa * v + ca * m[1][k]), m[2]];
    return [Math.asin(Math.max(-1, Math.min(1, -n[1][2]))) / R, Math.atan2(n[0][2], n[2][2]) / R, Math.atan2(n[1][0], n[1][1]) / R]; };
  ch.extras.forEach((x, i) => {
    const m = models[x.model]; if (!m || !Array.isArray(m.shapes) || !m.shapes.length) return;
    shapes = x.wear === 'hat' || x.wear === 'face' ? made.head : made.body;
    const bone = WEAR_AT[x.wear] || 'handR', jp = J[bone], side = x.wear === 'hand' ? 1 : x.wear === 'off' ? -1 : 0, off = side ? tilted([0, 1, 2].map((k) => base[x.wear][k] + x.pos[k]), side) : [0, 1, 2].map((k) => (base[x.wear] || [0, 0, 0])[k] + x.pos[k]), t = turn[x.wear] || [0, 0, 0], g = S('group', m.name || x.model, {}, { id: `x${i}`, pos: [0, 1, 2].map((k) => r4(jp[k] + off[k])), rot: spun([0, 1, 2].map((k) => t[k] + x.rot[k]), side * SPREAD).map((v) => +v.toFixed(2)), scale: x.scale, bone });
    const ids = new Set(m.shapes.map((s) => s.id));
    for (const s of m.shapes) { const copy = JSON.parse(JSON.stringify(s)); copy.id = `x${i}-${s.id}`; copy.parent = s.parent && ids.has(s.parent) ? `x${i}-${s.parent}` : g.id; copy.rigid = true; delete copy.bone; shapes.push(copy); }
  });
  shapes = made.body;
  S('box', 'Sole cut', { size: [u(1.4), u(0.2), u(1.4)] }, { pos: [0, -u(0.1), 0], op: 'cut', color: o.shoes === 'bare' ? c.skin : shade(c.shoes, 0.7), finish: 'rubber' });

  const settings = (detail) => ({ detail: +detail.toFixed(4), crease: 40, collider: 'none', density: 985, mass: 0, friction: 0.6, restitution: 0 });
  const body = { schema: 'arcadia.model/1', name: ch.name, settings: settings(0.0118 * Math.max(0.6, U)), shapes: made.body };
  const head = { schema: 'arcadia.model/1', name: ch.name + ', head', settings: settings(0.0056 * Math.max(0.6, U) * Math.pow(b.head, 0.75)), shapes: made.head };
  return { parts: [{ name: 'body', model: body }, { name: 'head', model: head }], rig, bind, spread: SPREAD, character: ch, head: { center: hc, radius: 0.16 * H } };
}

// the behaviours a figure of this character starts with when it is placed
export function characterComps(input) {
  const a = repairCharacter(input).doc.abilities, out = { walk: { pace: a.pace, jump: a.jump, lane: 'free' }, health: { hp: a.hp, breakAt: 0, points: a.role === 'bot' ? 5 : 0, counts: false } };
  if (a.role === 'player') out.player = {};
  if (a.role === 'bot') out.bot = { mode: a.bot, range: 6, sight: a.sight, damage: a.damage, every: 1.2 };
  if (a.says) out.talk = { says: a.says, reach: 2.2 };
  return out;
}

// one line a section, for Claude to read
export function characterText(input) {
  const ch = repairCharacter(input).doc, line = (part) => Object.keys(PARTS[part].fields).map((p) => `${p.split('.')[1]} ${JSON.stringify(getPath(ch, p))}`).join(', ');
  const L = ch.lifelike, life = L ? [`lifelike${L.on ? '' : ' (switched off: the sculpted body is seen)'}: ${lookSays(L)}; ${LOOK.map(([k, label, , list]) => `${label.toLowerCase()} ${list[Math.min(L[k], list.length - 1)].toLowerCase()}`).join(', ')}; sliders ${SLIDERS.filter((q) => L.s[q[0]]).map((q) => `${q[0]} ${L.s[q[0]]}`).join(', ') || 'all in the middle'}`] : [];
  return [`${ch.name}: a character${L?.on ? ' with a lifelike body (the lines for body, face, hair and outfit below are the sculpted one, seen where the lifelike body cannot be had)' : ''}`, ...life, ...['body', 'face', 'hair', 'outfit', 'abilities'].map((p) => `${p}: ${line(p)}`), `extras: ${ch.extras.map((x) => `${x.model} (${x.wear})`).join(', ') || 'none'}`].join('\n');
}

// ---------------------------------------------------------------------------------------------- people to start from
const make = (name, over) => { const d = newCharacter(name); for (const [p, v] of Object.entries(over)) setPath(d, p, v); return d; };
export const PRESETS = {
  wayfarer: make('Wayfarer', { 'hair.style': 'pony', 'colors.hair': '#2e2320', 'outfit.top': 'tunic', 'colors.top': '#ece3cf', 'colors.bottom': '#3f4a66', 'outfit.neck': 'scarf', 'colors.trim': '#c8402f', 'outfit.shoes': 'boots', 'colors.shoes': '#6b4630', 'colors.skin': '#d99c6c', 'face.eyes': 'round' }),
  farmer: make('Farmer', { 'hair.style': 'short', 'hair.hat': 'straw', 'colors.hat': '#d8b56a', 'colors.hair': '#5a3a22', 'outfit.top': 'shirt', 'outfit.sleeves': 'short', 'colors.top': '#7fa66a', 'colors.bottom': '#6a5238', 'colors.trim': '#4a3626', 'build.bulk': 0.3, 'build.belly': 0.25, 'face.nose': 'wide', 'colors.skin': '#c98d5e', 'abilities.role': 'bot', 'abilities.says': 'Fine weather for it.' }),
  smith: make('Smith', { 'hair.style': 'bald', 'face.beard': 'full', 'colors.hair': '#3a2a22', 'outfit.top': 'vest', 'colors.top': '#5d4636', 'colors.bottom': '#3b3b40', 'build.bulk': 0.75, 'build.shoulders': 1.25, 'build.chest': 1.3, 'build.height': 1.74, 'build.head': 1.15, 'face.brows': 'thick', 'face.mouth': 'line', 'face.chin': 0.6, 'colors.skin': '#b97a52', 'outfit.gloves': true, 'colors.trim': '#2c2622', 'abilities.role': 'bot', 'abilities.hp': 6 }),
  elder: make('Elder', { 'hair.style': 'bun', 'colors.hair': '#d9d6cf', 'face.beard': 'none', 'outfit.top': 'robe', 'colors.top': '#7a5a8a', 'colors.trim': '#d8b56a', 'build.height': 1.5, 'build.bulk': -0.2, 'build.shoulders': 0.9, 'face.eyes': 'narrow', 'face.brows': 'soft', 'face.blush': 0.1, 'colors.skin': '#e6bfa0', 'abilities.role': 'bot', 'abilities.pace': 2.4, 'abilities.says': 'Sit a while. The river is in no hurry.' }),
  child: make('Child', { 'build.height': 1.12, 'build.head': 1.62, 'build.legs': 0.86, 'build.bulk': 0.05, 'build.hands': 1.3, 'build.feet': 1.3, 'hair.style': 'bob', 'colors.hair': '#7a4a22', 'outfit.top': 'tee', 'outfit.sleeves': 'short', 'colors.top': '#f2c14e', 'outfit.bottom': 'shorts', 'colors.bottom': '#3d6a8a', 'outfit.shoes': 'shoes', 'colors.shoes': '#d9534f', 'outfit.belt': false, 'face.eyes': 'big', 'face.blush': 0.6, 'face.nose': 'small', 'abilities.pace': 4.2 }),
  knight: make('Knight', { 'hair.style': 'crop', 'hair.hat': 'helmet', 'colors.hat': '#aab3bd', 'outfit.top': 'armour', 'colors.top': '#aab3bd', 'colors.trim': '#c8a13a', 'colors.bottom': '#4a4f5a', 'outfit.neck': 'cape', 'outfit.gloves': true, 'build.bulk': 0.45, 'build.shoulders': 1.18, 'build.height': 1.78, 'build.head': 1.12, 'face.mouth': 'line', 'face.brows': 'straight', 'colors.shoes': '#3a3d44', 'abilities.hp': 8 }),
  ranger: make('Ranger', { 'hair.style': 'side', 'hair.hat': 'hood', 'colors.hat': '#3f5a3c', 'colors.hair': '#8a5a2a', 'outfit.top': 'jacket', 'colors.top': '#4f6b46', 'colors.trim': '#2f3f2c', 'colors.bottom': '#5a4a36', 'outfit.neck': 'cape', 'build.bulk': -0.15, 'face.eyes': 'oval', 'face.pointed': true, 'face.ears': 1.3, 'abilities.pace': 6.4 }),
  dancer: make('Dancer', { 'hair.style': 'afro', 'colors.hair': '#241a16', 'outfit.top': 'tee', 'outfit.sleeves': 'none', 'colors.top': '#e0569a', 'outfit.bottom': 'skirt', 'colors.bottom': '#f2c14e', 'outfit.shoes': 'shoes', 'colors.shoes': '#f5f1e8', 'outfit.belt': false, 'colors.skin': '#8a5a3c', 'face.eyes': 'big', 'face.mouth': 'open', 'build.bulk': -0.1, 'build.hips': 1.12, 'abilities.jump': 9 }),
  brute: make('Brute', { 'hair.style': 'mohawk', 'colors.hair': '#c8402f', 'outfit.top': 'none', 'outfit.bottom': 'shorts', 'colors.bottom': '#4a3a2a', 'outfit.shoes': 'bare', 'colors.skin': '#7fa07a', 'build.height': 1.95, 'build.head': 1.05, 'build.bulk': 1, 'build.shoulders': 1.4, 'build.chest': 1.4, 'build.arms': 1.15, 'build.hands': 1.6, 'face.eyes': 'dot', 'face.brows': 'angled', 'face.mouth': 'line', 'face.chin': 1, 'face.pointed': true, 'face.blush': 0, 'colors.trim': '#2c2622', 'abilities.role': 'bot', 'abilities.bot': 'chase', 'abilities.hp': 5, 'abilities.pace': 3.4 }),
};
// three in long robes, built as people are built (a head a seventh and a half of the height), for a traced picture
const REAL = { 'build.head': 0.98, 'build.hands': 1, 'build.feet': 1, 'build.legs': 1.03, 'face.eyes': 'oval', 'face.eyeSize': 0.8, 'face.blush': 0.08, 'face.nose': 'small', 'face.mouth': 'line', 'outfit.belt': false, 'outfit.sash': true, 'outfit.shoes': 'boots' };
Object.assign(PRESETS, {
  roamer: make('Roamer', { ...REAL, 'build.height': 1.78, 'build.shoulders': 1.1, 'build.bulk': 0.12, 'hair.style': 'topknot', 'colors.hair': '#1d1a1c', 'outfit.top': 'longrobe', 'outfit.sleeves': 'wide', 'colors.top': '#6f7f8c', 'colors.trim': '#b08a45', 'outfit.neck': 'cloak', 'colors.cloak': '#39424f', 'colors.shoes': '#2a2523', 'colors.skin': '#d9a57c', 'abilities.pace': 4.2 }),
  pilgrim: make('Pilgrim', { ...REAL, 'build.height': 1.66, 'build.shoulders': 0.94, 'build.bulk': -0.2, 'build.hips': 1.06, 'hair.style': 'flowing', 'colors.hair': '#231c1a', 'hair.hat': 'straw', 'colors.hat': '#cdb27a', 'outfit.top': 'longrobe', 'outfit.sleeves': 'wide', 'colors.top': '#e9e2d2', 'colors.trim': '#b5412f', 'colors.shoes': '#4a3626', 'colors.skin': '#e6bfa0', 'abilities.role': 'stand', 'abilities.says': 'They say the town below has never seen its own valley floor.' }),
  scholar: make('Scholar', { ...REAL, 'build.height': 1.72, 'build.shoulders': 1.0, 'build.bulk': -0.05, 'hair.style': 'flowing', 'colors.hair': '#2a2422', 'outfit.top': 'longrobe', 'outfit.sleeves': 'wide', 'colors.top': '#3f6f6a', 'colors.trim': '#d8c08a', 'outfit.neck': 'cloak', 'colors.cloak': '#274a48', 'colors.shoes': '#2a2523', 'colors.skin': '#cf9a72', 'abilities.role': 'stand', 'abilities.says': 'Count the ranges. I make it five, and then the sky.' }),
  fighter: make('Fighter', { ...REAL, 'build.height': 1.76, 'build.shoulders': 1.12, 'build.bulk': 0.18, 'build.chest': 1.08, 'hair.style': 'crop', 'colors.hair': '#2a1c16', 'outfit.top': 'vest', 'colors.top': '#1f6f73', 'outfit.bottom': 'trousers', 'colors.bottom': '#d9cbb0', 'colors.trim': '#b8392e', 'outfit.shoes': 'bare', 'outfit.gloves': true, 'colors.skin': '#b77a52', 'face.brows': 'straight', 'abilities.pace': 4.6, 'abilities.hp': 6 }),
});
export const preset = (name) => JSON.parse(JSON.stringify(PRESETS[name]));

// a person nobody chose: the same seed always gives the same one
const SKINS = ['#f3d2b3', '#e8b792', '#d99c6c', '#c98d5e', '#b97a52', '#8a5a3c', '#6a432c', '#4f3222'], HAIRS = ['#241a16', '#3a2a22', '#5a3a22', '#7a4a22', '#b07a3a', '#d9b46a', '#c8402f', '#d9d6cf', '#5a6a8a'], CLOTH = ['#ece3cf', '#c8402f', '#3f4a66', '#4f6b46', '#f2c14e', '#7a5a8a', '#3d6a8a', '#e0569a', '#5d4636', '#2f3f2c', '#e9e5dc', '#39424e'];
export function randomCharacter(seed = 1, name = 'Someone') {
  let s = (seed >>> 0) || 1; const rnd = () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }, of = (list) => list[Math.floor(rnd() * list.length)], between = (a, b, step = 0.01) => +(Math.round((a + (b - a) * rnd()) / step) * step).toFixed(4);
  const d = newCharacter(name), top = of(CLOTH);
  for (const [p, v] of Object.entries({ 'build.height': between(1.35, 1.9), 'build.head': between(1.1, 1.5), 'build.legs': between(0.86, 1.04), 'build.shoulders': between(0.88, 1.22), 'build.bulk': between(-0.4, 0.7, 0.05), 'build.belly': rnd() < 0.3 ? between(0.1, 0.6, 0.05) : 0, 'build.hips': between(0.9, 1.2),
    'colors.skin': of(SKINS), 'colors.hair': of(HAIRS), 'colors.eyes': of(['#3a2a20', '#2f4f6a', '#3f5a3c', '#5a4022', '#1c1614']), 'face.width': between(0.92, 1.14), 'face.chin': between(-0.6, 0.7, 0.05), 'face.eyes': of(['round', 'round', 'oval', 'narrow', 'big', 'dot']), 'face.eyeSize': between(0.95, 1.4, 0.05), 'face.eyeGap': between(0.9, 1.15),
    'face.brows': of(['soft', 'soft', 'straight', 'angled', 'thick', 'none']), 'face.nose': of(['button', 'button', 'small', 'long', 'wide']), 'face.mouth': of(['smile', 'smile', 'line', 'small', 'open']), 'face.blush': between(0, 0.6, 0.05), 'face.beard': rnd() < 0.25 ? of(['stubble', 'short', 'full', 'moustache']) : 'none', 'face.pointed': rnd() < 0.12,
    'hair.style': of(HAIR), 'hair.hat': rnd() < 0.3 ? of(['cap', 'straw', 'hood', 'helmet', 'crown']) : 'none', 'colors.hat': of(CLOTH), 'outfit.top': of(['tee', 'shirt', 'tunic', 'tunic', 'jacket', 'vest', 'armour', 'robe']), 'outfit.sleeves': of(['long', 'long', 'short', 'none']), 'colors.top': top,
    'outfit.bottom': of(['trousers', 'trousers', 'shorts', 'skirt']), 'colors.bottom': of(CLOTH.filter((x) => x !== top)), 'outfit.shoes': of(['shoes', 'boots', 'boots', 'bare']), 'colors.shoes': of(['#6b4630', '#2a2523', '#3a3d44', '#d9534f', '#f5f1e8']), 'outfit.belt': rnd() < 0.6, 'outfit.gloves': rnd() < 0.2, 'outfit.neck': rnd() < 0.35 ? of(['scarf', 'cape']) : 'none', 'colors.trim': of(CLOTH) })) setPath(d, p, v);
  return repairCharacter(d).doc;
}

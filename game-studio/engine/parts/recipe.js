// Particle recipes: smoke, sparks, rain, petals, each a short piece of data that says where the specks come from, how they move and what
// they look like. Nothing in one is code, so the inspector, the chat and an agent can all write them, and a world keeps its own.
//
//   { schema: 'arcadia.particles/1', name: 'Smoke', layers: [ { name: 'Smoke', from: 'disc', size: [0.3, 0, 0.3], rate: 9, ... }, ... ] }
//
// A layer is one kind of speck. FIELDS says what each may hold (the same field language as engine/world.js), in the groups they are shown in; what
// a layer leaves out takes its usual value. repairRecipe(any) makes one whole; compile(layer) turns it into the numbers that the simulation and the
// graphics card work from (sim.js, render/particles.js). RECIPES are the ones that ship.
export const SCHEMA = 'arcadia.particles/1', LAYERS = 6;
const num = (label, d, min, max, step, unit, about) => ({ t: 'num', label, d, min, max, step, ...(unit ? { unit } : {}), ...(about ? { about } : {}) });
const span = (label, d, min, max, step, unit, about) => ({ t: 'vec2', label, d, min, max, step, ...(unit ? { unit } : {}), ...(about ? { about } : {}) });
const vec = (label, d, min, max, step, unit, about) => ({ t: 'vec3', label, d, min, max, step, ...(unit ? { unit } : {}), ...(about ? { about } : {}) });
const pick = (label, d, options, about) => ({ t: 'pick', label, d, options, ...(about ? { about } : {}) }), color = (label, d) => ({ t: 'color', label, d });

// where they come from. air: a box that goes with the eye, for weather; ground: specks that begin on the ground (or on water) inside the size; skin: all over the thing it is put on
export const FROM = ['point', 'line', 'ring', 'disc', 'box', 'ball', 'skin', 'ground', 'air'];
export const MEETS = ['nothing', 'ends', 'bounces', 'settles'], WATER = ['nothing', 'ends', 'floats'];
// what one looks like. Cards always face the eye and take their picture from atlas.js; the others are small meshes, lit and shadowed like everything else
export const CARDS = ['puff', 'wisp', 'flame', 'dot', 'spark', 'drop', 'flake', 'ring', 'crown', 'spray', 'bubble', 'taper'], MESHES = ['petal', 'leaf', 'maple', 'splinter', 'chip', 'moth', 'scrap'];
export const LOOKS = [...CARDS, ...MESHES], isMesh = (look) => MESHES.includes(look);
export const TAGS = ['none', 'spray', 'mist', 'petals'];      // which switch of engine/techniques.js a layer answers to beside the general one

export const FIELDS = {
  name: { t: 'text', label: 'Name', d: 'Layer', max: 40, group: 'Look' },
  // ---- where from
  from: { ...pick('From', 'point', FROM), group: 'Where from' }, size: { ...vec('Size', [0.2, 0.2, 0.2], 0, 60, 0.05, 'm'), group: 'Where from' }, at: { ...vec('Offset', [0, 0, 0], -40, 40, 0.05, 'm'), group: 'Where from' },
  // ---- how many
  rate: { ...num('Each second', 10, 0, 4000, 1), group: 'How many' }, burst: { ...num('All at once', 0, 0, 2000, 1, '', 'how many at the start, and at each event'), group: 'How many' }, every: { ...num('Again every', 0, 0, 120, 0.1, 's', '0: once only'), group: 'How many' },
  most: { ...num('At most', 400, 1, 200000, 1, '', 'a phone is held to a share of it'), group: 'How many' }, life: { ...span('Lasts', [1, 2], 0.05, 60, 0.05, 's'), group: 'How many' },
  // ---- how they move
  way: { ...vec('Sent towards', [0, 1, 0], -1, 1, 0.05), group: 'Movement' }, spread: { ...num('Spread', 10, 0, 180, 1, '\u00b0'), group: 'Movement' }, speed: { ...span('Speed', [0.5, 1], 0, 60, 0.05, 'm/s'), group: 'Movement' }, out: { ...num('Outwards', 0, -20, 20, 0.05, 'm/s', 'away from the middle, along the ground'), group: 'Movement' },
  gravity: { ...num('Weight', 0, -2, 2, 0.01, '', '1 falls as a stone does, below 0 it rises'), group: 'Movement' }, drag: { ...num('Held by the air', 0.5, 0, 30, 0.05, '1/s'), group: 'Movement' }, wind: { ...num('Goes with the wind', 0, 0, 2, 0.05), group: 'Movement' },
  swirl: { ...num('Swirl', 0, 0, 12, 0.02, 'm/s'), group: 'Movement' }, swirlSize: { ...num('Size of a swirl', 1, 0.05, 40, 0.05, 'm'), group: 'Movement' }, flutter: { ...num('Glides to and fro', 0, 0, 2, 0.05), group: 'Movement' }, pull: { ...num('Drawn to the middle', 0, 0, 40, 0.1, '1/s\u00b2'), group: 'Movement' },
  // ---- what happens when they meet something
  meets: { ...pick('On the ground', 'nothing', MEETS), group: 'Where they land' }, bounce: { ...num('Bounce', 0.35, 0, 0.95, 0.01), group: 'Where they land' }, rest: { ...num('Lies for', 4, 0, 120, 0.5, 's'), group: 'Where they land' }, water: { ...pick('On water', 'nothing', WATER), group: 'Where they land' }, rings: { ...num('Rings on water', 0, 0, 1, 0.01), group: 'Where they land' },
  // ---- what they look like
  look: { ...pick('Look', 'puff', LOOKS), group: 'Look' }, big: { ...span('How big', [0.2, 0.3], 0.001, 20, 0.005, 'm'), group: 'Look' }, grow: { ...vec('Size at birth, midway, at the end', [1, 1, 1], 0, 20, 0.05), group: 'Look' }, stretch: { ...num('Drawn out along its way', 0, 0, 0.5, 0.002, 's', 'as far as it goes in this time'), group: 'Look' }, tall: { ...num('Height to width', 1, 0.2, 8, 0.05), group: 'Look' },
  turn: { ...span('Turns', [0, 0], -1440, 1440, 5, '\u00b0/s'), group: 'Look' }, trail: { ...num('Trail', 0, 0, 1, 0.01, 's'), group: 'Look' }, wear: { ...num('Comes apart', 0, 0, 1, 0.05), group: 'Look' }, blink: { ...num('Blinks', 0, 0, 4, 0.02, '1/s'), group: 'Look' },
  color0: { ...color('Colour at birth', [0.8, 0.8, 0.8]), group: 'Colour and light' }, color1: { ...color('Midway', [0.8, 0.8, 0.8]), group: 'Colour and light' }, color2: { ...color('At the end', [0.8, 0.8, 0.8]), group: 'Colour and light' }, vary: { ...num('Differs from one to the next', 0.1, 0, 1, 0.02), group: 'Colour and light' },
  cover: { ...num('Hides what is behind', 0.5, 0, 1, 0.01), group: 'Colour and light' }, fade: { ...span('Fades in, fades out', [0.1, 0.5], 0, 1, 0.01, '', 'shares of its life'), group: 'Colour and light' }, glow: { ...num('Gives light', 0, 0, 40, 0.1), group: 'Colour and light' }, lit: { ...num('Lit by sun and sky', 1, 0, 1, 0.05), group: 'Colour and light' }, beam: { t: 'bool', label: 'Seen only in sunlight', d: false, group: 'Colour and light' },
  soft: { ...num('Soft where it meets things', 0.3, 0, 5, 0.01, 'm'), group: 'Colour and light' }, tag: { ...pick('Switch', 'none', TAGS), group: 'Look', hide: true },
};
export const FIELD_GROUPS = ['Look', 'Colour and light', 'How many', 'Where from', 'Movement', 'Where they land'];
const clone = (v) => JSON.parse(JSON.stringify(v)), isNum = (v) => typeof v === 'number' && Number.isFinite(v), hold = (v, f) => Math.max(f.min ?? -Infinity, Math.min(f.max ?? Infinity, v));

// one value brought to what its field allows: [value, whether it had to be changed]
export function fitField(f, v) {
  if (v === undefined || v === null) return [clone(f.d), false];
  switch (f.t) {
    case 'num': { const n = isNum(+v) && typeof v !== 'boolean' && v !== '' ? hold(+v, f) : f.d; return [n, n !== v]; }
    case 'vec2': case 'vec3': { const n = f.t === 'vec2' ? 2 : 3, a = isNum(v) ? new Array(n).fill(v) : Array.isArray(v) ? v : null; if (!a) return [clone(f.d), true]; const out = f.d.map((d, i) => (isNum(a[i]) ? hold(a[i], f) : d)); return [out, !Array.isArray(v) || v.length !== n || out.some((x, i) => x !== v[i])]; }
    case 'color': { if (!Array.isArray(v) || v.length !== 3 || !v.every(isNum)) return [clone(f.d), true]; const out = v.map((x) => Math.max(0, Math.min(1, x))); return [out, out.some((x, i) => x !== v[i])]; }
    case 'pick': return f.options.includes(v) ? [v, false] : [f.d, true];
    case 'bool': return [!!v, typeof v !== 'boolean'];
    default: { const s = String(v).slice(0, f.max || 80); return [s, s !== v]; }
  }
}
// A recipe made whole. problems: what had to be mended. sparse: only what differs from the usual is kept, which is how a world stores it
export function repairRecipe(r, o = {}) {
  const problems = [], out = { schema: SCHEMA, name: String(r?.name || 'Effect').slice(0, 60), layers: [] }; if (r?.about) out.about = String(r.about).slice(0, 200);
  if (r?.schema !== undefined && r.schema !== SCHEMA) problems.push({ path: 'schema', message: `expected ${SCHEMA}` });
  const list = Array.isArray(r?.layers) ? r.layers : []; if (list.length > LAYERS) problems.push({ path: 'layers', message: `at most ${LAYERS} layers; the rest are left out` });
  list.slice(0, LAYERS).forEach((l, i) => {
    if (!l || typeof l !== 'object') { problems.push({ path: 'layers.' + i, message: 'not a layer; left out' }); return; } const L = {};
    for (const [k, f] of Object.entries(FIELDS)) { const [v, changed] = fitField(f, Object.hasOwn(l, k) ? l[k] : undefined); if (changed) problems.push({ path: `layers.${i}.${k}`, message: `out of range or the wrong type; set to ${JSON.stringify(v)}` }); if (!o.sparse || JSON.stringify(v) !== JSON.stringify(f.d)) L[k] = v; }
    for (const k of Object.keys(l)) if (!Object.hasOwn(FIELDS, k)) problems.push({ path: `layers.${i}.${k}`, message: 'there is no such setting; dropped' });
    out.layers.push(L);
  });
  if (!out.layers.length) { problems.push({ path: 'layers', message: 'a recipe needs at least one layer; it was given a plain one' }); out.layers.push(o.sparse ? { name: 'Specks' } : repairRecipe({ layers: [{ name: 'Specks' }] }).doc.layers[0]); }
  return { doc: out, problems };
}
export const whole = (layer) => Object.fromEntries(Object.entries(FIELDS).map(([k, f]) => [k, layer[k] === undefined ? clone(f.d) : layer[k]]));

// ---- as numbers. The order is the same in the list a processor reads and in the one the graphics card is handed (four to a row there).
const LIN = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4), RAD = Math.PI / 180;
export const N = Object.fromEntries(['from', 'sx', 'sy', 'sz', 'ax', 'ay', 'az', 'life0', 'life1', 'wx', 'wy', 'wz', 'cone', 'speed0', 'speed1', 'out', 'gravity', 'drag', 'wind', 'swirl', 'wave', 'flutter', 'pull', 'meets', 'bounce', 'rest', 'water', 'rings', 'big0', 'big1', 'grow0', 'grow1', 'grow2', 'stretch', 'tall', 'turn0', 'turn1', 'trail', 'wear', 'blink',
  'r0', 'g0', 'b0', 'r1', 'g1', 'b1', 'r2', 'g2', 'b2', 'vary', 'cover', 'fadeIn', 'fadeOut', 'glow', 'lit', 'soft', 'look', 'beam'].map((k, i) => [k, i]));
export const NUMBERS = Object.keys(N).length;
export function compile(layer) {
  const l = whole(layer), w = l.way, m = Math.hypot(w[0], w[1], w[2]) || 1, c = [l.color0, l.color1, l.color2].flatMap((x) => x.map(LIN)), lo = (a) => Math.min(a[0], a[1]), hi = (a) => Math.max(a[0], a[1]), P = new Float32Array(NUMBERS), put = (o) => { for (const [k, v] of Object.entries(o)) P[N[k]] = v; };
  put({ from: FROM.indexOf(l.from), sx: l.size[0], sy: l.size[1], sz: l.size[2], ax: l.at[0], ay: l.at[1], az: l.at[2], life0: lo(l.life), life1: hi(l.life), wx: w[0] / m, wy: w[1] / m, wz: w[2] / m, cone: l.spread * RAD, speed0: lo(l.speed), speed1: hi(l.speed), out: l.out, gravity: l.gravity, drag: l.drag, wind: l.wind, swirl: l.swirl, wave: Math.PI * 2 / Math.max(0.05, l.swirlSize), flutter: l.flutter, pull: l.pull,
    meets: MEETS.indexOf(l.meets), bounce: l.bounce, rest: l.rest, water: WATER.indexOf(l.water), rings: l.rings, big0: lo(l.big), big1: hi(l.big), grow0: l.grow[0], grow1: l.grow[1], grow2: l.grow[2], stretch: l.stretch, tall: l.tall, turn0: lo(l.turn) * RAD, turn1: hi(l.turn) * RAD, trail: l.trail, wear: l.wear, blink: l.blink, r0: c[0], g0: c[1], b0: c[2], r1: c[3], g1: c[4], b1: c[5], r2: c[6], g2: c[7], b2: c[8],
    vary: l.vary, cover: l.cover, fadeIn: l.fade[0], fadeOut: l.fade[1], glow: l.glow, lit: l.lit, soft: l.soft, look: LOOKS.indexOf(l.look), beam: l.beam ? 1 : 0 });
  return { P, layer: l, rate: l.rate, burst: Math.round(l.burst), every: l.every, most: Math.round(l.most), mesh: isMesh(l.look), tag: l.tag, lasts: hi(l.life) + (l.meets === 'settles' || l.water === 'floats' ? l.rest : 0) };
}

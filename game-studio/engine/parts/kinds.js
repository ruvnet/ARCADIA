// What this part puts on the shelves: things that give something off (smoke, a camp fire, a candle, falling petals), water to look into, and what lives in it
// and over it. A kind here is an ordinary kind of the kit (../kit.js): a small mesh and a collider, so it stands, is picked, moved and checked like any
// other, with or without a screen. What moves (specks, water, animals) is made for it by ../life.js from its values and its behaviours.
import { MB, VERT } from '../mesh.js';
import { rng } from '../math.js';
import { RECIPES, ABOUT } from './recipes.js';
import { POND_SHAPES, rimOf } from '../creatures/home.js';

const num = (d, min, max, step = 0.1, unit = '') => ({ t: 'num', d, min, max, step, unit }), int = (d, min, max) => ({ t: 'int', d, min, max }), pick = (d, options) => ({ t: 'pick', d, options }), color = (d) => ({ t: 'color', d }), vec2 = (d, min, max, step, unit) => ({ t: 'vec2', d, min, max, step, unit });
const shade = (c, k) => c.map((v) => v * k), post = (r, h, y = 0) => ({ type: 'cylinder', axis: 'y', halfHeight: h / 2, radius: r, center: [0, y + h / 2, 0] }), def = (label, size, mass, collider) => ({ label, size, mass, friction: 0.7, restitution: 0.05, collider });
void VERT;

// a place marker: what has no body of its own shows this while the world is being edited, and nothing in play (life.js hides it)
function marker(mb, col, r = 0.16) { for (let i = 0; i < 20; i++) { const a = i / 20 * 6.2832, b = (i + 1) / 20 * 6.2832, p = (t, q, y) => [Math.sin(t) * q, y, Math.cos(t) * q]; if (i % 2) continue; mb.quad(p(a, r * 0.8, 0.012), p(b, r * 0.8, 0.012), p(b, r, 0.012), p(a, r, 0.012), col); } mb.ball(0, 0.05, 0, 0.035, 0.035, 0.035, col, 0, 4, 8); }
const MARK = [0.36, 0.72, 0.8];

// ---- things to look at that belong to what they give off
const LOOK = {
  campfire(mb) { const R = rng(7), bark = [0.17, 0.12, 0.09], char = [0.05, 0.045, 0.045];
    for (let i = 0; i < 11; i++) { const a = i / 11 * 6.2832 + R() * 0.2, r = 0.44 + R() * 0.05, s = 0.09 + R() * 0.045, g = 0.3 + R() * 0.12; mb.blob(Math.sin(a) * r, s * 0.45, Math.cos(a) * r, s, s * 0.72, s * 0.9, [g, g * 0.97, g * 0.92], R, 0.16, 0.12); }
    for (let i = 0; i < 6; i++) { const a = i / 6 * 6.2832 + 0.3, x = Math.sin(a), z = Math.cos(a), w = 0.035 + R() * 0.012; const base = [x * 0.34, 0.03, z * 0.34], tip = [x * 0.03, 0.3 + R() * 0.06, z * 0.03], side = [z * w, 0, -x * w], up = [0, w, 0], q = (p, sx, sy) => [p[0] + side[0] * sx + up[0] * sy, p[1] + side[1] * sx + up[1] * sy + w * 0, p[2] + side[2] * sx + up[2] * sy], c4 = [[-1, 0], [0, 1.2], [1, 0], [0, -1.2]]; for (let k = 0; k < 4; k++) { const A = c4[k], B = c4[(k + 1) % 4]; mb.quad(q(base, ...A), q(base, ...B), q(tip, B[0] * 0.7, B[1] * 0.7), q(tip, A[0] * 0.7, A[1] * 0.7), k % 2 ? bark : shade(bark, 1.25)); mb.tri(q(base, ...A), q(base, 0, 0), q(base, ...B), [0.42, 0.31, 0.2]); } }
    mb.ball(0, 0.02, 0, 0.27, 0.05, 0.27, char, 0, 4, 12); return { size: [1.05, 0.36, 1.05], col: post(0.5, 0.16) }; },
  candle(mb) { const wax = [0.86, 0.8, 0.68]; mb.cyl(0, 0, 0, 0.055, 0.05, 0.012, 14, [0.42, 0.32, 0.16]); mb.cyl(0, 0.012, 0, 0.022, 0.021, 0.13, 12, wax, shade(wax, 1.06)); mb.cyl(0, 0.142, 0, 0.002, 0.0015, 0.014, 5, [0.06, 0.05, 0.04]); return { size: [0.11, 0.156, 0.11], col: post(0.04, 0.156), body: 'dynamic', mass: 0.2 }; },
  steam(mb) { const clay = [0.24, 0.29, 0.27], in0 = shade(clay, 1.3); mb.cyl(0, 0, 0, 0.026, 0.028, 0.012, 16, shade(clay, 0.8)); mb.cyl(0, 0.012, 0, 0.032, 0.044, 0.062, 18, clay); mb.cyl(0, 0.0665, 0, 0.0405, 0.0405, 0.0005, 18, [0.18, 0.24, 0.07]); for (let i = 0; i < 18; i++) { const a = i / 18 * 6.2832, b = (i + 1) / 18 * 6.2832, p = (t, r, y) => [Math.sin(t) * r, y, Math.cos(t) * r]; mb.quad(p(a, 0.044, 0.074), p(b, 0.044, 0.074), p(b, 0.0405, 0.075), p(a, 0.0405, 0.075), in0); } return { size: [0.09, 0.075, 0.09], col: post(0.042, 0.074), body: 'dynamic', mass: 0.35 }; },
  fountain(mb) { const st = [0.42, 0.41, 0.38]; mb.cyl(0, 0, 0, 0.62, 0.66, 0.2, 24, st, shade(st, 1.08)); mb.cyl(0, 0.2, 0, 0.56, 0.56, 0.004, 24, [0.05, 0.1, 0.11]); mb.cyl(0, 0.2, 0, 0.1, 0.07, 0.24, 12, st); mb.cyl(0, 0.44, 0, 0.2, 0.24, 0.05, 16, st, shade(st, 1.1)); return { size: [1.32, 0.49, 1.32], col: post(0.64, 0.22) }; },
  waterfall(mb) { marker(mb, MARK, 0.3); return null; },
};
// how each is set up when it is put into a world: the emitter it carries, and any light
const WITH = {
  smoke: { emit: { recipe: 'smoke', up: 0 } }, campfire: { emit: { recipe: 'campfire', up: 0.06 }, light: { color: [1, 0.55, 0.22], strength: 6, range: 8, flicker: 0.55, up: 0.35 } }, candle: { emit: { recipe: 'candle', up: 0 }, light: { color: [1, 0.68, 0.34], strength: 1.2, range: 3, flicker: 0.22, up: 0.05 } },
  steam: { emit: { recipe: 'steam', up: 0 } }, fountain: { emit: { recipe: 'fountain', up: 0 } }, moths: { emit: { recipe: 'moths', when: 'at dusk', up: 0 } },
};
const NAMES = { petals: 'Falling petals', leaves: 'Falling leaves', pollen: 'Motes in a sunbeam', waterfall: 'Waterfall spray and mist', bubbles: 'Bubbles', tyres: 'Dust' };
export const EFFECTS = {};
for (const [id, kind] of Object.entries(ABOUT)) if (kind === 'stands' && !['breath', 'tyres', 'pour', 'overflow', 'cascade'].includes(id)) {
  EFFECTS['effect:' + id] = { label: NAMES[id] || RECIPES[id].name, group: 'Effects', body: LOOK[id] && id !== 'waterfall' ? (id === 'campfire' || id === 'fountain' ? 'fixed' : 'dynamic') : 'none', params: {}, comps: WITH[id] || { emit: { recipe: id } }, scalable: false, effect: id, ...(id === 'campfire' || id === 'fountain' ? { foot: () => (id === 'campfire' ? [1.5, 1.5] : [1.5, 1.5]) } : {}),
    make() { const mb = new MB(), L = LOOK[id]?.(mb); if (!L) { if (!LOOK[id]) marker(mb, MARK); return { mesh: mb.finish(), def: def(this.label, [0.4, 0.4, 0.4], 1, post(0.18, 0.12)) }; } return { mesh: mb.finish(), def: def(this.label, L.size, L.mass || 40, L.col) }; } };
}

// ---- a pond: here only its rim, stones laid round it. Its bed, its water and its lilies are drawn by render/pond.js; the ground under it is cut out by ../life.js
// ---- what flows over a patch: mist, ink, tall grass (../render/flow.js). The kind is a mark; the behaviour "Flows" says what and how
const flows = (label, fluid) => ({ label, group: 'Effects', body: 'none', scalable: false, params: {}, comps: { fluid }, flows: true, make() { const mb = new MB(); marker(mb, MARK, 0.24); return { mesh: mb.finish(), def: def(label, [0.5, 0.3, 0.5], 1, post(0.24, 0.12)) }; } });
export const FLOWS = { 'effect:mist': flows('Ground mist', { look: 'mist' }), 'effect:ink': flows('Ink in water', { look: 'ink', size: [3, 2.4], color: [0.74, 0.055, 0.035] }), 'effect:tallgrass': flows('Tall grass', { look: 'tall grass', size: [8, 8], height: 0.8 }) };
export const RIMS = ['stones', 'low stones', 'none'];
function pondRim(p) {
  const mb = new MB(), rim = rimOf({ size: p.size, shape: p.shape, seed: p.seed }), R = rng(((p.seed | 0) + 3) * 7919 >>> 0), cols = [], tall = p.rim === 'low stones' ? 0.6 : 1; let reach = 0; for (let i = 0; i < 64; i++) reach = Math.max(reach, rim(i / 64 * 6.2832));
  if (p.rim !== 'none') { let a = 0; while (a < 6.2832 - 0.02) { const r = rim(a), s = (0.13 + 0.13 * R() * (R() < 0.3 ? 1.6 : 1)) * (0.75 + 0.1 * Math.min(4, reach)), step = Math.min(6.2832 - a, s * 1.72 / r), t = a + step / 2, q = rim(t) + s * 0.42, x = Math.sin(t) * q, z = Math.cos(t) * q, h = s * (0.5 + 0.35 * R()) * tall, g = 0.36 + R() * 0.2, moss = R() < 0.35 ? 0.35 : 0, col = [g * (1 - 0.35 * moss), g * (0.99 + 0.05 * moss), g * (0.94 - 0.45 * moss)]; mb.stone(x, h * 0.25, z, s * 0.98, h, s * (0.8 + 0.25 * R()), col, R, 0.1); cols.push({ type: 'ball', radius: Math.min(s * 0.72, h * 1.1), center: [x, h * 0.25, z] }); a += step; } }
  else marker(mb, MARK, 0.2);
  return { mesh: mb.finish(), def: def('Pond', [p.size[0] + 0.5, 0.3, p.size[1] + 0.5], 4000, cols.length ? { type: 'multi', parts: cols } : post(0.2, 0.05)) };
}
// ---- a basin of water that moves as water does: it pours, fills, slops and runs over. Here only the stone it stands in; the water is made by ../life.js
// (render/tank.js where the graphics card can, parts/trough.js everywhere else)
export const BASIN = { wall: 0.09, foot: 0.12 };
function basin(p) {
  const [w, h, d] = p.size, t = BASIN.wall, f = BASIN.foot, mb = new MB(), st = [0.5, 0.48, 0.44], lip = shade(st, 1.12), W = w + 2 * t, D = d + 2 * t, H = f + h; mb.ao = 0.1; mb.sw = -4;
  mb.box(0, f / 2, 0, W, f, D, st, shade(st, 0.7)); for (const s of [1, -1]) { mb.box(s * (w + t) / 2, f + h / 2, 0, t, h, D, st, lip); mb.box(0, f + h / 2, s * (d + t) / 2, w, h, t, st, lip); }
  const parts = [{ type: 'box', half: [W / 2, f / 2, D / 2], center: [0, f / 2, 0] }]; for (const s of [1, -1]) { parts.push({ type: 'box', half: [t / 2, h / 2, D / 2], center: [s * (w + t) / 2, f + h / 2, 0] }); parts.push({ type: 'box', half: [w / 2, h / 2, t / 2], center: [0, f + h / 2, s * (d + t) / 2] }); }
  if (p.pour > 0) { mb.sw = -4; const x = -(w + t) / 2; mb.box(x - 0.02, H + 0.25, 0, t + 0.05, 0.5, 0.2, st, lip); mb.box(x + 0.09, H + 0.44, 0, 0.22, 0.06, 0.12, shade(st, 0.85)); parts.push({ type: 'box', half: [0.07, 0.25, 0.1], center: [x - 0.02, H + 0.25, 0] }); }
  return { mesh: mb.finish(), def: def('Basin', [W, H + (p.pour > 0 ? 0.5 : 0), D], 900, { type: 'multi', parts }) };
}
// ---- a waterfall: a heap of rock with a lip, wet and mossy where the water runs. The water itself is a recipe ("Falling water"), as high as the rock is
const courses = (H) => { const n = Math.max(2, Math.round(H / (0.4 + 0.13 * H))); return [n, H / n]; };      // (how many stones stand one on another, and how high each is: a tall fall has larger ones, not many more)
function fall(p) {
  const mb = new MB(), R = rng(((p.seed | 0) + 11) * 6151 >>> 0), H = p.height, W = p.width, side = W / 2, [n, gap] = courses(H), front = 0.035 * H, cols = [], stone = (x, y, z, r, tall, wet = 0) => { const g = 0.3 + R() * 0.16, c = [g * (1 - 0.35 * wet), g * (1 - 0.18 * wet), g * (0.95 - 0.35 * wet)]; mb.stone(x, y, z, r * (0.95 + 0.2 * R()), r * tall, r * (0.85 + 0.25 * R()), c, R, 0.14); cols.push({ type: 'ball', radius: r * 0.82, center: [x, y, z] }); }, off = (k) => (R() - 0.5) * k;
  for (let k = 0; k < n; k++) { const t = k / (n - 1), y = gap * 0.24 + t * (H - gap * 0.56), r = gap * 0.78 * (1 - 0.24 * t), many = Math.max(2, Math.round(W / r / 1.1));
    for (const s of [1, -1]) { const q = r * (0.85 + 0.35 * R()); stone(s * (side + q * 0.64), y, -0.2 * r + off(0.3 * r), q, 0.72); if (t < 0.8) stone(s * (side + r * 1.6), y * 0.72, -0.65 * r + off(0.4 * r), r * (0.8 + 0.3 * R()), 0.75); }
    for (let q = 0; q < many; q++) stone(((q + 0.5) / many - 0.5) * W * 1.15 + off(0.3 * r), y + off(0.2 * gap), front - 0.72 - 0.35 * r, r * (0.75 + 0.3 * R()), 0.7, 0.6); }
  // behind the water the rock goes on, ledge upon ledge, dark with wet: white water is seen against it
  mb.sw = -4; for (let y = 0; y < H - 0.13;) { const h = Math.min(H - 0.12 - y, gap * (0.3 + 0.3 * R())), g = 0.13 + R() * 0.05; mb.box(off(0.08), y + h / 2, front - 0.5 + off(0.1), W + gap * (0.35 + 0.35 * R()), h, 0.4, [g, g * 1.06, g * 0.94], [g * 0.9, g * 1.25, g * 0.65]); y += h; }
  mb.box(0, H - 0.06, front - 0.31, W * 1.08, 0.12, 0.62, [0.24, 0.25, 0.22], [0.2, 0.24, 0.17]); cols.push({ type: 'box', half: [W * 0.54, 0.06, 0.31], center: [0, H - 0.06, front - 0.31] }, { type: 'box', half: [W * 0.6, H / 2 - 0.06, 0.2], center: [0, H / 2 - 0.06, front - 0.5] }); for (const s of [1, -1]) stone(s * side * 1.15, 0.09 * gap, 0.63 * gap, 0.36 * gap, 0.6, 0.5);
  return { mesh: mb.finish(), def: def('Waterfall', [W + 4 * gap, H + 0.2, 1 + gap], 6000, { type: 'multi', parts: cols }) };
}
export const WATERS = {
  'water:fall': { label: 'Waterfall', group: 'Effects', body: 'fixed', scalable: false, comps: { emit: { recipe: 'cascade' } }, params: { height: num(2, 0.8, 9, 0.1, 'm'), width: num(1.2, 0.5, 6, 0.1, 'm'), seed: int(1, 0, 9999) }, make: fall, foot: (p) => [p.width + 4 * courses(p.height)[1], 1.2 + courses(p.height)[1]] },
  'water:basin': { label: 'Basin of water', group: 'Effects', body: 'fixed', scalable: false, params: { size: { t: 'vec3', d: [1.6, 0.5, 1], min: 0.4, max: 4, step: 0.1, unit: 'm' }, fill: num(0.6, 0, 0.95, 0.05), pour: num(0.5, 0, 1, 0.05) }, make: basin, foot: (p) => [p.size[0] + 0.5, p.size[2] + 0.5] },
  'water:pond': { label: 'Pond', group: 'Effects', body: 'fixed', scalable: false, params: { size: vec2([4.4, 3.2], 1, 24, 0.1, 'm'), shape: pick('bean', POND_SHAPES), depth: num(0.7, 0.2, 2, 0.05, 'm'), rim: pick('stones', RIMS), clarity: num(0.7, 0, 1, 0.05), water: color([0.03, 0.075, 0.055]), lilies: int(9, 0, 60), seed: int(1, 0, 9999) }, make: pondRim, foot: (p) => [p.size[0] * 0.98, p.size[1] * 0.98] },
};

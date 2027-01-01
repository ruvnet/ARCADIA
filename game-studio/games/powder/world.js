// Two runs down one kind of mountain (the land "slope"): a morning of new snow with kickers and rails, where tricks are points; and a face that lets go behind whoever rides it. Original mountains, drawn by
// numbers: no slope in the world is meant.
import { newWorld, createStore } from '../../engine/world.js';
import { createTerrain } from '../../engine/terrain.js';
const r2 = (v) => Math.round(v * 100) / 100, DEG = 180 / Math.PI;
const SNOW = { 'ground.type': 'snow', 'ground.soft': 'snow', 'ground.softDeep': 11, 'ground.grass': 0, 'look.snow': 0.9, 'look.trees': 'grown', 'look.fog': 0.0011, 'look.ranges': 0.9, 'look.clouds': 0.3, 'look.wind': 0.5, 'look.bloom': 0.5, 'look.shadowFar': 60, 'look.skyLight': 0.9, 'look.motion': 0.7, 'look.vignette': 0.3, 'camera.mode': 'follow', 'camera.dist': 6, 'camera.fov': 56, 'sound.air': 'wind' };

function mountain(cat, o) {
  const ground = { land: 'slope', size: 1000, relief: 110, scale: 70, level: 0, vista: 1400, water: false, ...o.ground }, T = createTerrain(ground), half = ground.size / 2, run = T.places.run, store = createStore(newWorld(o.name), cat), ops = [], h = (x, z) => T.faceAt(x, z);
  const add = (kind, x, z, e = {}) => { const { up = 0, ...rest } = e; ops.push({ op: 'add', entity: { kind, pos: [r2(x), r2(h(x, z) + up), r2(z)], ...rest } }); }, set = (path, value) => ops.push({ op: 'set', id: 'world', path: 'settings.' + path, value });
  for (const [k, v] of Object.entries(ground)) set('ground.' + k, v); for (const [k, v] of Object.entries({ ...SNOW, ...o.look })) set(k, v);
  const Z = (s) => half - s * ground.size, aim = (z, e = 14) => Math.atan2(run(z - e)[0] - run(z + e)[0], -2 * e) * DEG, lies = (x, z, yaw, L) => { const a = yaw / DEG, s = Math.sin(a) * L / 2, c = Math.cos(a) * L / 2; return r2(Math.max(0, Math.min(45, Math.atan2(h(x - s, z - c) - h(x + s, z + c), L) * DEG))); };
  // on the run: [what, how far down (0..1), to the side of its middle, its own numbers]
  for (const [what, s, side, p = {}] of o.things) { const z = Z(s), yaw = aim(z), x = run(z)[0] + side, L = p.long ?? (what === 'rail' ? 9 : 7); add('slope:' + what, x, z, { name: what === 'kicker' ? 'Kicker' : 'Rail', rot: [0, r2(yaw), 0], p: { ...p, long: L, lies: lies(x, z, yaw, L) } }); }
  { const z = Z(0.945), yaw = aim(z); add('slope:finish', run(z)[0], z, { name: 'Finish', rot: [0, r2(yaw), 0], p: { wide: 20 } }); }
  // woods to either side, in stretches that follow the run; thinner towards the top
  let n = 0; for (let s = 0.10; s < 0.95; s += 0.05) for (const g of [-1, 1]) { const z = Z(s), [cx, w] = run(z), wide = 74, x = cx + g * (w * 1.3 + wide / 2 + 9); add('tree:wood', x, z, { name: 'Wood', p: { species: 'spruce', many: Math.round((o.trees ?? 30) * 0.62 * (0.45 + 0.6 * s)), area: [wide, 50], gap: 5.5, kinds: 2, age: 55 + Math.round(s * 20), season: 'winter', seed: 3 + (n++ % 4) } }); }
  for (const e of o.more?.({ add, run, Z, aim, h }) || []) ops.push(e);
  const z0 = T.places.top[1], x0 = T.places.top[0]; add('figure:wayfarer', x0, z0, { name: 'You', rot: [0, 180, 0], p: o.who || {}, c: { player: {}, walk: { pace: 3 }, snowboard: o.board || {} } }); set('game.title', o.name); set('game.brief', o.brief); set('game.goal', o.goal); if (o.target) set('game.target', o.target); if (o.time) set('game.time', o.time); set('sound.music', o.music || 'drive'); set('sound.tune', o.tune || 3); set('sound.musicVolume', 0.4);
  { const s = 0.2, z = Z(s), x = run(z)[0]; set('camera.card', `${r2(x + 9)} ${r2(h(x + 9, z + 26) + 4)} ${r2(z + 26)}, ${r2(run(Z(0.3))[0])} ${r2(h(x, Z(0.3)) + 6)} ${r2(Z(0.3))}, 52`); }
  store.apply(ops, { label: o.name }); return store.doc;
}
export const powderWorld = (cat) => mountain(cat, {
  name: 'First chair', brief: 'New snow, nobody up here yet. Hold the button to crouch, let go to jump; turn in the air, and hold on to the board.', goal: 'session', target: 12000, time: 150, tune: 3, ground: { seed: 21 }, look: { hour: 9.3, 'look.sunHaze': 0.5, 'look.keyLight': 1.25, 'look.exposure': 0.88, 'look.contrast': 1.08, 'look.warmth': 0.04 }, trees: 26,
  things: [['kicker', 0.155, 0, { high: 1.3, long: 7 }], ['rail', 0.225, -5, { long: 9 }], ['kicker', 0.30, 5, { high: 1.9, long: 8 }], ['kicker', 0.30, -7, { high: 1.2, long: 6 }], ['rail', 0.375, 4, { long: 12 }], ['kicker', 0.44, 0, { high: 2.3, long: 9, wide: 7 }], ['rail', 0.53, -4, { long: 10 }], ['rail', 0.53, 5, { long: 14, high: 0.7 }], ['kicker', 0.61, -3, { high: 2.0, long: 8 }], ['kicker', 0.68, 4, { high: 2.6, long: 10, wide: 7 }], ['rail', 0.75, 0, { long: 14 }], ['kicker', 0.82, 0, { high: 3.0, long: 11, wide: 9 }]],
  more({ add, run, Z }) { for (const [s, side, name, hue] of [[0.046, 5, 'Somebody who came up too', 0]]) { const z = Z(s); add(cat.kinds['figure:courier'] ? 'figure:courier' : 'figure:wayfarer', run(z)[0] + side, z, { name: 'Ilse', rot: [0, 180, 0], c: { bot: {}, walk: {}, snowboard: { bold: 0.7, color: [0.55, 0.10, 0.09], stripe: [0.94, 0.90, 0.82] } } }); void name; void hue; } },
});
export const outrunWorld = (cat) => mountain(cat, {
  name: 'Let go', brief: 'The whole face is loaded with snow. Once it goes, do not stop.', goal: 'reach', tune: 9, ground: { seed: 5, relief: 120 }, look: { hour: 16.1, 'look.sunHaze': 0.7, 'look.keyLight': 1.3, 'look.exposure': 0.84, 'look.contrast': 1.08, 'look.warmth': 0.08, 'look.weather': 'snow', 'look.weatherAmount': 0.1 }, trees: 24,
  things: [['kicker', 0.34, 3, { high: 1.6, long: 8 }], ['kicker', 0.52, -3, { high: 2.0, long: 9, wide: 7 }], ['kicker', 0.70, 2, { high: 2.2, long: 9, wide: 7 }], ['kicker', 0.84, 0, { high: 2.4, long: 10, wide: 9 }]],
  more({ add, run, Z, aim }) { const z = Z(0.10); add('slope:snowpack', run(z)[0], z, { name: 'Loose snow', rot: [0, r2(180), 0], p: { wide: 110, pace: 16.7, near: 60 } }); void aim; },
});

// The light in the window: a house on a winter's night, and the way up to it through new snow. It is here for ground that gives way (engine/render/softly.js), for a camera with a lens and a hand behind
// it (look.lens, look.halation, look.hand), and for a night that is lit by a few lamps and nothing else. Whoever walks leaves a trail, and the falling snow slowly fills it. An original scene.
import { newWorld, createStore } from '../../engine/world.js';
const r2 = (v) => Math.round(v * 100) / 100;
export const SNOWED_LOOK = {
  'ground.type': 'snow', 'ground.size': 220, 'ground.surface': 'snow', 'ground.soft': 'snow', 'ground.softDeep': 17, 'ground.grass': 0, hour: 20.7,
  'look.snow': 0.85, 'look.weather': 'snow', 'look.weatherAmount': 0.2, 'look.wind': 0.35, 'look.trees': 'grown', 'look.clouds': 0.35, 'look.fog': 0.004, 'look.mist': 0.008, 'look.mistTop': 3, 'look.skyLight': 0.95, 'look.keyLight': 0.9, 'look.lampLight': 2.2, 'look.exposure': 1.35, 'look.tone': 'agx',
  'look.bloom': 0.75, 'look.halation': 0.5, 'look.lens': 0.32, 'look.hand': 0.35, 'look.vignette': 0.42, 'look.grain': 0.05, 'look.dof': 0.25, 'look.contrast': 1.08, 'look.warmth': -0.08, 'look.split': 0.5, 'look.saturation': 0.96,
  'camera.mode': 'follow', 'camera.dist': 5.2, 'camera.pitch': 11, 'camera.yaw': 8, 'camera.fov': 44, 'camera.card': '-0.2 1.9 27.5, -0.8 1 21, 44', 'game.goal': 'quest', 'game.title': 'The light in the window',
  'game.quest': 'collect 5 | Five logs have been left out in the snow. Bring them in\nreach Door | Go up to the door. They have seen you', 'game.brief': 'Late, and it is snowing. Somebody has left the lamp on for you.', 'sound.music': 'mist', 'sound.tune': 8, 'sound.musicVolume': 0.35, 'sound.air': 'wind',
};
export function snowedWorld(cat) {
  const store = createStore(newWorld('The light in the window'), cat), ops = [], add = (kind, x, z, o = {}) => { const { up = 0, ...rest } = o; if (cat.kinds[kind] || kind.startsWith('figure:')) ops.push({ op: 'add', entity: { kind, pos: [r2(x), r2(up), r2(z)], ...rest } }); };
  for (const [k, v] of Object.entries(SNOWED_LOOK)) ops.push({ op: 'set', id: 'world', path: 'settings.' + k, value: v });
  // the house, with its wood and its chair by the wall
  add('house:cottage', 0, -4, { name: 'The house', locked: true, rot: [0, 0, 0], p: { manner: 'slate', seed: 11, lit: 1, wear: 0.5 } }); add('asset:gen_woodshed', 7.4, -4.6, { name: 'Woodshed', rot: [0, -14, 0], body: 'fixed' }); add('prop:firewood', -5.2, -2.2, { name: 'Firewood', rot: [0, 90, 0], body: 'fixed' }); add('prop:bench', -2.9, -0.7, { name: 'Bench', body: 'fixed' }); add('shape:throw', -2.75, -0.7, { name: 'Blanket on the bench', rot: [0, 8, 0], p: { size: [0.9, 1.3], color: [0.62, 0.1, 0.07] } }); add('effect:smoke', 2.1, -4.4, { name: 'Smoke from the chimney', up: 5.6 });
  add('asset:gen_lantern', 4.6, -0.4, { name: 'Lantern by the door', body: 'fixed' });
  // the way up from the road: lamps far enough apart that there is dark between them
  for (const [x, z, t] of [[-2.7, 6.2, 90], [2.9, 13.6, -90], [-2.2, 22, 90]]) add('prop:lamppost', x, z, { name: 'Lamp', rot: [0, t, 0], body: 'fixed' }); for (const s of [-1, 1]) for (let i = 0; i < 4; i++) add('road:fence', s * (4.6 + i * 3.1), 27.5 + i * 0.25 * s, { name: 'Fence', rot: [0, 0, 0], body: 'fixed' });
  add('asset:gen_van', 6.2, 32.4, { name: 'The van', rot: [0, 97, 0], c: { drive: { top: 11, power: 4, grip: 0.7, turn: 0.9, drives: 'front' }, enter: {} } }); add('asset:gen_letterbox', 2.4, 27.1, { name: 'Letterbox', rot: [0, 10, 0], body: 'fixed' });
  // five logs, each at the edge of a light: three by the lamps, one by the van, one by the lantern
  for (const [x, z] of [[-4.5, 7.7], [4.9, 11.9], [-4.4, 20.5], [9.3, 29.2], [6.1, -0.6]]) add('shape:cylinder', x, z, { name: 'Log', up: 0.2, body: 'none', rot: [90, (x * 37) % 180, 0], p: { radius: 0.11, height: 0.62, mat: 'cedar-bark' }, c: { pickup: { give: 'score', amount: 1, reach: 1.1 } } });
  add('shape:box', -0.42, -0.98, { name: 'Door', up: 0.13, body: 'none', p: { size: [0.66, 0.03, 0.4], color: [0.16, 0.09, 0.05] } });
  // the wood: spruces near, and more of them behind
  for (const [x, z, seed, age, size] of [[-11, 3, 2, 60, 1], [-13.5, 12, 5, 80, 1.1], [11.5, 1, 3, 70, 1], [12.8, 14, 6, 50, 0.9], [-10.5, 24, 7, 45, 0.9], [13, 23, 4, 75, 1.05]]) add('tree:spruce', x, z, { p: { seed, age, size } }); add('tree:winter', 9.4, 9.2, { p: { seed: 3, age: 80, size: 0.8 }, rot: [0, 40, 0] });
  add('tree:wood', 0, 6, { name: 'The wood', p: { species: 'spruce', many: 150, area: [150, 130], gap: 6, clear: 24, kinds: 3, age: 65, season: 'winter', seed: 9 } });
  add('figure:wayfarer', 0.6, 29.6, { name: 'You', rot: [0, 180, 0], c: { player: {}, walk: { pace: 2.6, jump: 0.8 } } });
  store.apply(ops, { label: 'The light in the window' }); return store.doc;
}

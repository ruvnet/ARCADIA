// The overlook: a grassy spur high on a mountainside, late in the day, and the whole of a valley below it: hills standing out of
// a sea of cloud, a walled town small on the plain, ranges fading one behind another to the horizon. It is here for the picture
// (docs/PICTURE.md): a land that falls away (ground.land 'overlook'), mist that lies from far below (look.mistBase), ranges on
// the horizon (look.ranges), haze that glows towards the sun (look.sunHaze), a camera at the shoulder. There is little to do
// but walk out to the cairn at the end of the spur and look.
import { newWorld, createStore } from '../../engine/world.js';
import { createTerrain } from '../../engine/terrain.js';
import { preset } from '../../engine/character/character.js';

export const OVERLOOK_LOOK = {
  'ground.type': 'meadow', 'ground.size': 416, 'ground.vista': 1100, 'ground.land': 'overlook', 'ground.relief': 8, 'ground.scale': 150, 'ground.level': 12, 'ground.seed': 3, 'ground.grass': 30000, 'ground.grassTall': 0.55,
  hour: 16.8, 'look.clouds': 0.24, 'look.style': 'traced', 'look.wind': 1.3, 'look.fog': 0.00052, 'look.mist': 0.03, 'look.mistTop': 12, 'look.mistBase': -128, 'look.mistWide': 260, 'look.mistDrift': 0.8, 'look.ranges': 0.5, 'look.sunHaze': 1.3, 'look.hazeLight': 1.45,
  'look.tone': 'agx', 'look.exposure': 1.05, 'look.warmth': 0.45, 'look.split': 0.5, 'look.bloom': 0.75, 'look.dof': 0, 'look.contrast': 1.06, 'look.saturation': 1.08, 'look.vignette': 0.3, 'look.grain': 0.012,
  'camera.mode': 'shoulder', 'camera.dist': 5.6, 'camera.pitch': 33, 'camera.fov': 40, 'game.title': 'The overlook', 'game.brief': 'Late light. The whole valley lies below.',
  'game.goal': 'quest', 'game.quest': 'reach Cairn | Walk out to the cairn at the end of the spur', 'game.fall': -24, 'sound.music': 'mist', 'sound.tune': 3, 'sound.musicVolume': 0.5, 'sound.air': 'meadow',
};

export function overlookWorld(cat) {
  const store = createStore(newWorld('The overlook'), cat), ops = [], ground = Object.fromEntries(Object.entries(OVERLOOK_LOOK).filter(([k]) => k.startsWith('ground.')).map(([k, v]) => [k.slice(7), v]));
  const T = createTerrain(ground), r1 = (v) => +v.toFixed(2), has = (kind) => !!cat.kinds[kind] || kind.startsWith('figure:');
  const add = (kind, x, z, o = {}) => { if (has(kind)) ops.push({ op: 'add', entity: { kind, pos: [r1(x), r1(T.heightAt(x, z) + (o.up || 0)), r1(z)], ...Object.fromEntries(Object.entries(o).filter(([k]) => k !== 'up')) } }); };
  for (const [k, v] of Object.entries(OVERLOOK_LOOK)) ops.push({ op: 'set', id: 'world', path: 'settings.' + k, value: v });
  // the company: three in long robes, made in the character designer's terms, so each can be opened there and changed
  { const who = { roamer: preset('roamer'), pilgrim: preset('pilgrim'), scholar: preset('scholar') }; who.roamer.abilities.pace = 2.6; store.apply(Object.entries(who).map(([id, value]) => ({ op: 'set', id: 'world', path: 'characters.' + id, value })), { label: 'The company' }); }

  // -- the spur: stones and a lantern by the way out, a cairn at its end, scrub and boulders round the level part, pines behind
  add('nature:belt', 0, 22, { name: 'The spur', p: { inner: 30, outer: 52, far: 90, trees: 7, boulders: 18, shrubs: 50, flowers: 0, farTrees: 30, seed: 12 } });
  add('hamlet:waymark', 6.4, -16.6, { name: 'Cairn', rot: [0, 160, 0] });
  add('hamlet:stones', -9.6, -2.5, { rot: [0, 35, 0] }); add('hamlet:toro', 6.6, -7.2, { p: { lit: true } }); add('hamlet:jizo', 7.4, 1.5, { rot: [0, -60, 0] });

  // -- the town on its tableland, far out over the valley: a tower and a great tree among houses, a wall round them
  const [cx, cz] = T.places.town, turn = (i) => (i * 137.5) % 360;
  let n = 0;
  for (let ring = 0; ring < 3; ring++) for (let i = 0; i < 5 + ring * 5; i++) { const a = (i / (5 + ring * 5)) * Math.PI * 2 + ring * 0.7, r = 15 + ring * 16 + (i % 3) * 3, x = cx + Math.cos(a) * r * 1.25, z = cz + Math.sin(a) * r;
    add(ring === 0 ? (i % 2 ? 'hamlet:market' : 'hamlet:store') : i % 7 === 3 ? 'hamlet:workshop' : 'hamlet:house', x, z, { rot: [0, turn(n++), 0], p: { tier: ring < 2 ? 2 : 1 } }); }
  add('hamlet:tower', cx, cz, { name: 'Town tower', p: { tier: 3 } }); add('hamlet:greattree', cx + 26, cz + 20, {}); add('hamlet:shrine', cx - 34, cz - 30, { p: { season: 'autumn', awake: true } });
  for (let i = 0; i < 24; i++) { const a = (i / 24) * Math.PI * 2, x = cx + Math.cos(a) * 84, z = cz + Math.sin(a) * 68; if (i % 6 === 2) continue;      // (gaps in it: the gates)
    add('build:wall', x, z, { rot: [0, r1(90 - a * 180 / Math.PI), 0], p: { size: [21, 6, 1.4], color: [0.66, 0.62, 0.54], mat: 'stone' }, body: 'fixed' }); }
  for (const [x, z, t] of [[-112, 20, 10], [116, 6, 100], [-30, 96, 55], [50, 100, 190]]) add('hamlet:field', cx + x, cz + z, { rot: [0, t, 0] });
  add('nature:belt', cx, cz, { p: { inner: 96, outer: 150, far: 190, trees: 40, boulders: 0, shrubs: 0, flowers: 0, farTrees: 160, seed: 5 } });

  // -- who is here (the robed company comes with the character designer's new clothes)
  add('figure:roamer', 0, -11.5, { name: 'Roamer', rot: [0, 180, 0] });
  add('figure:pilgrim', -3.5, -13.9, { name: 'Pilgrim', rot: [0, 170, 0] }); add('figure:scholar', 3.3, -13.6, { name: 'Scholar', rot: [0, 200, 0] });
  store.apply(ops, { label: 'The overlook' });
  return store.doc;
}

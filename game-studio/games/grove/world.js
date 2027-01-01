// Under the cherries: a river valley in the one week when the old cherries let go of their petals. It is here for the grown trees
// (docs/TREES.md): a row of cherries along the bank, no two alike, petals on the path and on the water; willows across the river, reeds
// at its edge; woods that climb the slopes on either side with their feet in the hillside; bamboo, a pine on its stone, a frame of
// wisteria to sit under. There is little to do but walk from the pine to the oldest tree, and look up on the way.
import { newWorld, createStore } from '../../engine/world.js';
import { cast } from '../cast.js';
import { createTerrain } from '../../engine/terrain.js';

export const GROVE_LOOK = {
  'ground.type': 'meadow', 'ground.size': 300, 'ground.land': 'valley', 'ground.relief': 17, 'ground.scale': 70, 'ground.level': 13, 'ground.seed': 7, 'ground.water': true, 'ground.grass': 22000, 'ground.grassTall': 0.62,
  hour: 8.4, 'look.clouds': 0.3, 'look.wind': 1.15, 'look.fog': 0.0011, 'look.mist': 0.004, 'look.mistTop': 3.5, 'look.sunHaze': 0.6, 'look.shafts': 0.6, 'look.petals': 1,
  'look.tone': 'agx', 'look.exposure': 1.08, 'look.warmth': 0.2, 'look.bloom': 0.5, 'look.dof': 0, 'look.contrast': 1.04, 'look.saturation': 1.06, 'look.vignette': 0.2,
  'camera.mode': 'follow', 'camera.dist': 6.4, 'camera.pitch': 9, 'camera.fov': 46, 'game.title': 'Under the cherries', 'game.brief': 'One week in the year. The path runs from the pine to the oldest tree.',
  'game.goal': 'quest', 'game.quest': 'reach Wisteria | Follow the stones to the wisteria frame\nreach The oldest cherry | Walk on under the cherries to the oldest of them', 'sound.music': 'mist', 'sound.tune': 2, 'sound.musicVolume': 0.4, 'sound.air': 'meadow',
};

export function groveWorld(cat) {
  const store = createStore(newWorld('Under the cherries'), cat), ops = [], ground = Object.fromEntries(Object.entries(GROVE_LOOK).filter(([k]) => k.startsWith('ground.')).map(([k, v]) => [k.slice(7), v]));
  const T = createTerrain(ground), r2 = (v) => +v.toFixed(2), high = (x, z) => T.heightAt(x, z), bank = (z) => { let x = 4; while (x < 60 && high(x, z) > -0.06) x += 0.25; return x; };      // (where the ground begins to go down to the river)
  const add = (kind, x, z, o = {}) => { if (cat.kinds[kind] || kind.startsWith('figure:')) ops.push({ op: 'add', entity: { kind, pos: [r2(x), r2(high(x, z) + (o.up || 0)), r2(z)], ...Object.fromEntries(Object.entries(o).filter(([k]) => k !== 'up')) } }); };
  for (const [k, v] of Object.entries(GROVE_LOOK)) ops.push({ op: 'set', id: 'world', path: 'settings.' + k, value: v });

  // -- the row of cherries along the bank, three trees grown and each stood where it leans out over the water another way; the oldest at the end
  const row = [[34, 3, 78, 1.0, 40], [24.5, 8, 66, 0.92, 200], [15.5, 3, 78, 1.06, 160], [6, 11, 84, 1.0, 310], [-4, 8, 66, 1.0, 95], [-14, 3, 78, 0.95, 250], [-23.5, 11, 84, 1.08, 20]];
  for (const [i, [z, seed, age, size, turn]] of row.entries()) add('tree:cherry', bank(z) - 3.6 - (i % 3) * 0.5, z, { rot: [0, turn, 0], p: { seed, age, size, shed: i % 2 ? 9 : 16 } });
  add('tree:cherry', bank(-36) - 5.4, -36, { name: 'The oldest cherry', rot: [0, 130, 0], p: { seed: 5, age: 100, size: 1.34, shed: 30 } });

  // -- the path: flat stones a stride apart, from the pine to the oldest tree
  const path = (z) => bank(z) - 8.2 + 0.9 * Math.sin(z * 0.17); for (let z = 37, i = 0; z > -33; z -= 1.12, i++) { const x = path(z), a = Math.atan2(path(z - 0.5) - path(z + 0.5), -1) * 180 / Math.PI; add('build:wall', x + (i % 2 ? 0.16 : -0.16), z, { up: 0.012, rot: [0, r2(a + (i * 53 % 25) - 12), 0], body: 'fixed', p: { size: [r2(0.78 + 0.2 * ((i * 7 % 5) / 5)), 0.07, r2(0.58 + 0.12 * ((i * 3 % 4) / 4))], color: [0.42, 0.41, 0.39], mat: 'stone' } }); }

  // -- what stands by it: a pine on its stone, a frame of wisteria to pass under, lanterns, stones, a few azaleas in flower
  add('tree:blackpine', path(35) - 4.6, 35.5, { name: 'The pine', rot: [0, 60, 0], p: { seed: 6, age: 90, stone: 0.95 } });
  add('tree:wisteria', path(3), 3, { name: 'Wisteria', rot: [0, 90, 0], p: { seed: 2 } });
  for (const [z, dx] of [[28, -1.7], [13, 1.7], [-7.5, -1.8], [-24, 1.8]]) add('hamlet:toro', path(z) + dx, z, { p: { lit: false } });
  add('hamlet:stones', path(20) - 4, 20, { rot: [0, 35, 0] }); add('hamlet:jizo', path(-30.5) - 1.9, -30.5, { rot: [0, 70, 0] });
  for (const [i, [dx, z]] of [[-3.2, 30], [-4.3, 24.5], [-2.9, 16.5], [-3.4, 8.8], [2.2, 9.4], [-2.8, -3.2], [-3.3, -11.8], [-4.1, -13.0], [-3.0, -20.6], [2.1, -27.4]].entries()) add('tree:azalea', path(z) + dx, z, { rot: [0, i * 67 % 360, 0], p: { seed: 1 + i % 3, size: r2(0.8 + 0.4 * ((i * 5 % 7) / 7)) } });

  // -- at the water: reeds in clumps, willows on the far bank
  for (const [i, z] of [41, 30.5, 29.6, 19, 10.6, 9.8, 1, -8.4, -9.1, -19, -28.5, -29.6].entries()) add('tree:reed', bank(z) + 1.35 + 0.5 * ((i * 3 % 5) / 5), z, { rot: [0, i * 77 % 360, 0], p: { seed: 1 + i % 3, size: r2(0.8 + 0.3 * ((i * 5 % 7) / 7)) } });
  for (const [i, [z, seed, age]] of [[27, 1, 65], [7, 4, 72], [-15, 1, 65], [-33, 4, 72]].entries()) { let x = bank(z) + 2; while (high(x, z) < 0.05 && x < 80) x += 0.25; add('tree:willow', x + 1.6, z, { rot: [0, i * 105, 0], p: { seed, age, season: 'spring', size: 0.92 } }); }

  // -- the foot of the hill: bamboo in three stands, two maples just come into leaf, ferns in the shade
  for (const [i, [x, z]] of [[-9.5, 12], [-12.5, 17], [-10.5, 21.5]].entries()) add('tree:bamboo', x, z, { rot: [0, i * 120, 0], p: { seed: 1 + i % 2, season: 'summer' } });
  add('tree:maple', -7.5, -4, { p: { seed: 1, season: 'spring' } }); add('tree:maple', -9.5, -20, { rot: [0, 140, 0], p: { seed: 5, season: 'spring', size: 1.1 } });
  for (let i = 0; i < 16; i++) { const z = 28 - i * 3.7, x = -8.2 - 3.4 * ((i * 7 % 5) / 5) - (i % 2) * 1.2; add('tree:fern', x, z, { rot: [0, i * 71 % 360, 0], p: { seed: 1 + i % 4, size: r2(0.8 + 0.5 * ((i * 3 % 7) / 7)) } }); }

  // -- the woods on either slope, and a dark edge of spruces along the top
  add('tree:wood', -52, 0, { name: 'The near wood', p: { species: 'mixed', many: 150, area: [70, 170], gap: 5.4, kinds: 5, season: 'spring', age: 62, seed: 3 } });
  add('tree:wood', 92, 0, { name: 'The far wood', p: { species: 'mixed', many: 130, area: [70, 190], gap: 6, kinds: 5, season: 'spring', age: 66, seed: 9 } });
  add('tree:wood', -100, -10, { name: 'The spruces', p: { species: 'spruce', many: 70, area: [30, 190], gap: 5.5, kinds: 2, age: 60, seed: 4 } });

  // -- who is out this morning
  add('figure:wanderer', path(33), 33, { name: 'You', rot: [0, 180, 0], c: { player: {}, walk: { pace: 3.1, jump: 4.6 } } });
  const haru = cast(cat, 'weaver', {}); add(haru.kind, path(5.6) - 1.7, 5.9, { name: 'Haru', rot: [0, 40, 0], p: haru.p, c: { talk: { says: 'My grandmother planted the wisteria when the frame was new. It has pulled two of the posts straight since.' } } });
  add('figure:porter', path(-29) + 1.4, -29.6, { name: 'Old Sakae', rot: [0, 20, 0], c: { talk: { says: 'A hundred years, that one. Stand under it with the sun behind and you will see why nobody has cut it down.' } } });
  store.apply(ops, { label: 'Under the cherries' });
  return store.doc;
}

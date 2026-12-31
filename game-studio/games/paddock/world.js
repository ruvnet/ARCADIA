// The paddock: a railed ring with six low fences and a round to ride against the clock, open land beside it to gallop over, and three horses:
// one saddled for you, two loose and without. A template: the horse is a thing with Can be ridden, each fence is a gate of a race that has to be jumped, and
// everything can be moved, raised or taken away in the studio.
import { newWorld, createStore } from '../../engine/world.js';
import { cast } from '../cast.js';

export function paddockWorld(cat) {
  const store = createStore(newWorld('The paddock'), cat), ops = [], add = (kind, pos, o = {}) => { if (cat.kinds[kind]) ops.push({ op: 'add', entity: { kind, pos, ...o } }); };
  for (const [k, v] of Object.entries({ 'game.goal': 'race', 'game.target': 1, 'game.clock': 'at the first gate', 'game.title': 'The paddock', 'game.brief': 'Walk up to the bay and mount. Push the stick where you want to go. Take the six fences in order: press Jump as you come up to each.',
    'ground.type': 'meadow', 'ground.size': 420, 'ground.land': 'hills', 'ground.relief': 7, 'ground.scale': 70, 'ground.level': 46, 'ground.seed': 4, 'ground.grass': 22000, 'camera.mode': 'follow', 'camera.dist': 7.4, 'camera.pitch': 17, 'camera.yaw': 180, 'camera.fov': 38,
    hour: 9.4, 'look.dof': 0.2, 'look.fog': 0.0032, 'look.clouds': 0.42, 'look.mist': 0.02, 'sound.music': 'village', 'sound.tune': 4, 'sound.musicVolume': 0.4, 'sound.air': 'meadow' })) ops.push({ op: 'set', id: 'world', path: 'settings.' + k, value: v });
  // the ring: sand on the grass, rails round it, the way in at its near end
  add('shape:box', [0, -0.035, -4], { name: 'Sand', body: 'fixed', locked: true, p: { size: [58, 0.05, 38], color: [0.74, 0.64, 0.46], mat: 'plain' } });
  add('build:rails', [0, 0, -4], { name: 'Riding ring', locked: true, p: { size: [58, 38], height: 1.3, gap: 5 } });
  // you, and the bay beside the way in
  add('figure:traveller', [1.75, 0, 19.0], { name: 'You', rot: [0, -100, 0], c: { player: {}, walk: { pace: 4.2, jump: 0 } } });
  add('animal:horse', [0, 0, 18.6], { name: 'The bay', rot: [0, 180, 0], c: { ride: { wander: 0 } } });
  // the course: in at the gate, where the clock begins, straight on over the first; round to the left, home along the near rails, round again and across
  const fence = (n, x, z, yaw, h, color) => add('item:jump', [x, 0, z], { name: 'Fence ' + n, rot: [0, yaw, 0], p: { height: h, width: 3.4, color } });
  add('item:gate', [0, 0, 15], { name: 'Start', rot: [0, 180, 0], p: { width: 5, height: 3.4, color: [0.93, 0.92, 0.88] }, c: { trigger: { action: 'checkpoint', reach: 2.4, once: false } } });
  const RED = [0.80, 0.18, 0.14], BLUE = [0.16, 0.34, 0.66], YELLOW = [0.90, 0.68, 0.14];
  fence(1, 0, 2, 180, 0.5, RED); fence(2, -21, 0, 0, 0.6, BLUE); fence(3, -5, 9, 90, 0.65, YELLOW); fence(4, 12, 9, 90, 0.7, RED); fence(5, 6, -16.5, 270, 0.75, BLUE); fence(6, -11, -2, 38, 0.8, YELLOW);
  // two loose ones on the open land, a trough, some straw, somebody by the rails
  add('animal:horse', [41, 0, 6], { name: 'Clover', rot: [0, 70, 0], p: { coat: 'chestnut', saddle: false, size: 0.96 }, c: { ride: { wander: 14 } } }); add('animal:horse', [47, 0, -8], { name: 'Ash', rot: [0, 200, 0], p: { coat: 'grey', saddle: false, size: 1.03 }, c: { ride: { wander: 14 } } });
  add('build:trough', [35.5, 0, 14], { name: 'Trough', rot: [0, 20, 0] }); for (const [x, z, y] of [[-33.5, 9, 12], [-33.6, 10.4, 5], [-33.4, 7.6, 20]]) add('item:bale', [x, 0, z], { rot: [0, y, 0] }); add('item:bale', [-33.5, 0.445, 9.7], { rot: [0, 80, 0] });
  const groom = cast(cat, 'farmer', { role: 'farmer' }); add(groom.kind, [4.4, 0, 17.2], { name: 'Groom', rot: [0, 215, 0], p: groom.p, c: { talk: { says: 'She is quiet. Get up on her near side, and let her find her own stride to a fence: just say jump, and she goes when it is right.' } } });
  add('nature:belt', [0, 0, 0], { name: 'Trees', locked: true, p: { inner: 74, outer: 150, far: 205, trees: 34, boulders: 10, shrubs: 70, flowers: 420, farTrees: 120, seed: 9 } });
  store.apply(ops, { label: 'Lay out the paddock' });
  store.doc.meta.notes = 'A horse is a thing with the behaviour Can be ridden. The six fences are gates of a race, taken in the order they stand in the list; raise one with its Height (a horse jumps up to 1.1 m). A bot rides too: give a figure a Bot in race mode, and write its name as the Rider of a horse.';
  return store.doc;
}

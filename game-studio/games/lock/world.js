// Lock and key: two walled courts, one behind the other, and four things that each set off the next. A stone plate opens the
// sliding door; a knot of thorn in the first court has swallowed the key, and breaking it brings the key; the key opens the gate
// to the second court, where the shrine is. It is here to show how one thing sets off another (engine/play/components.js: DOES):
//   the Plate   a Trigger that "sets going" the Door (a box that Moves, waits, and goes once)
//   the Knot    Health whose defeat "brings" the Key (hidden in the document: it is in the game, and gone until it is brought)
//   the Gate    a Trigger that needs the Key and "takes away" itself
// Every one of them is a setting on a thing, so all of it can be changed in the inspector or by asking in chat.
import { newWorld, createStore } from '../../engine/world.js';
import { cast } from '../cast.js';

// the key is a model of this world, made from four simple shapes (engine/model): a ring for the bow, a shaft, two teeth
export const KEY = { schema: 'arcadia.model/1', name: 'Key', settings: { detail: 0.008, collider: 'box' }, shapes: [
  { id: 's1', name: 'Bow', kind: 'torus', p: { radius: 0.11, tube: 0.03 }, pos: [0, 0.52, 0], rot: [90, 0, 0], color: '#e2b23c', finish: 'metal' },
  { id: 's2', name: 'Shaft', kind: 'cylinder', p: { radius: 0.026, height: 0.4 }, pos: [0, 0.21, 0], color: '#e2b23c', finish: 'metal' },
  { id: 's3', name: 'Tooth', kind: 'box', p: { size: [0.11, 0.04, 0.034] }, pos: [0.06, 0.05, 0], color: '#e2b23c', finish: 'metal' },
  { id: 's4', name: 'Second tooth', kind: 'box', p: { size: [0.08, 0.04, 0.034] }, pos: [0.045, 0.13, 0], color: '#e2b23c', finish: 'metal' },
] };

export function lockWorld(cat) {
  const store = createStore(newWorld('Lock and key'), cat), ops = [];
  const has = (kind) => !!cat.kinds[kind], add = (kind, x, z, o = {}) => { if (has(kind) || kind.startsWith('model:')) ops.push({ op: 'add', entity: { kind, pos: [x, o.y || 0, z], ...o, y: undefined } }); }, put = ({ kind, p }, x, z, o = {}) => add(kind, x, z, { p, ...o });
  const quest = ['reach Plate | Step on the stone plate to open the door', 'clear | Break the knot of thorn in the first court', 'take Key | Take the key it had swallowed', 'reach Shrine | Unlock the gate and go through to the shrine'].join('\n');
  ops.push({ op: 'set', id: 'world', path: 'models.key', value: KEY });
  for (const [k, v] of Object.entries({ 'ground.type': 'meadow', 'ground.size': 180, 'ground.grass': 16000, hour: 16.4, 'look.fog': 0.003, 'look.bloom': 0.5,
    'camera.mode': 'follow', 'camera.dist': 9.5, 'camera.pitch': 33, 'game.goal': 'quest', 'game.quest': quest, 'game.lives': 0, 'game.title': 'Lock and key',
    'game.brief': 'A plate, a door, a knot of thorn, a key and a gate. Each one sets off the next.', 'sound.music': 'village', 'sound.tune': 5, 'sound.air': 'meadow' })) ops.push({ op: 'set', id: 'world', path: 'settings.' + k, value: v });

  // -- two courts, one behind the other: plaster walls, a door in the first wall and a gate in the second
  const WALL = { color: [0.84, 0.80, 0.72], mat: 'plaster' }, H = 2.8;
  add('build:wall', -4.825, 0, { name: 'Outer wall, west', p: { size: [6.65, H, 0.3], ...WALL } });
  add('build:wall', 4.825, 0, { name: 'Outer wall, east', p: { size: [6.65, H, 0.3], ...WALL } });
  add('build:wall', -4.825, -11, { name: 'Inner wall, west', p: { size: [6.65, H, 0.3], ...WALL } });
  add('build:wall', 4.825, -11, { name: 'Inner wall, east', p: { size: [6.65, H, 0.3], ...WALL } });
  add('build:wall', 0, -22, { name: 'Back wall', p: { size: [16.3, H, 0.3], ...WALL } });
  add('build:wall', -8, -11, { name: 'West wall', rot: [0, 90, 0], p: { size: [22.3, H, 0.3], ...WALL } });
  add('build:wall', 8, -11, { name: 'East wall', rot: [0, 90, 0], p: { size: [22.3, H, 0.3], ...WALL } });

  // -- the door: it waits, and when the plate sets it going it slides aside into the wall, once
  add('shape:box', 0, 0, { name: 'Door', body: 'fixed', p: { size: [3, 2.5, 0.18], color: [0.36, 0.25, 0.16], mat: 'wood' }, c: { mover: { to: [3.05, 0, 0], seconds: 1.4, pause: 0, waits: true, once: true } } });
  add('shape:cylinder', -4.5, 5, { name: 'Plate', body: 'none', p: { radius: 0.62, height: 0.07, color: [0.62, 0.62, 0.60], mat: 'stone' },
    c: { trigger: { reach: 1.1, who: 'player', once: true, action: 'sets going', thing: 'Door', text: 'Stone grinds on stone: the door is sliding open.' } } });
  // -- the knot, and the key it has swallowed: the key is hidden, so it waits until the knot's defeat brings it
  add('hamlet:knot', 1.2, -6, { name: 'Knot', c: { health: { hp: 2, points: 0, counts: true, then: 'brings', thing: 'Key' } } });
  add('model:key', 1.2, -6, { name: 'Key', y: 0.35, body: 'none', hidden: true, c: { pickup: { give: 'nothing', reach: 1.1 }, spin: { speed: 80, axis: 'y' } } });
  // -- the gate: locked until the player comes carrying the key, which it uses up
  add('shape:box', 0, -11, { name: 'Gate', body: 'fixed', p: { size: [3, 2.5, 0.18], color: [0.27, 0.18, 0.12], mat: 'wood' },
    c: { trigger: { reach: 2.2, who: 'player', once: true, action: 'takes away', thing: 'Gate', needs: 'Key', locked: 'Locked. The keyhole wants a key.', text: 'The key turns, and the gate gives.' } } });

  // -- what the courts keep, and the way up to them
  add('hamlet:shrine', 0, -18.6, { name: 'Shrine', p: { season: 'spring', awake: true } });
  add('hamlet:toro', -2.6, -15.4, { p: { lit: true } }); add('hamlet:toro', 2.6, -15.4, { p: { lit: true } });
  add('hamlet:jizo', -5.6, -20, { rot: [0, 35, 0] }); add('hamlet:brazier', 5.6, -19.6, { p: { lit: true } });
  add('hamlet:toro', -5.6, -3.2, { p: { lit: true } }); add('hamlet:stones', -4.6, -7.2, {});
  add('hamlet:brazier', -6.1, 4.4, { p: { lit: true } }); add('hamlet:toro', 2.4, 3.2, { p: { lit: true } });
  add('hamlet:waymark', -3.4, 10.4, { rot: [0, 180, 0] }); add('hamlet:greattree', -12.5, -27.5, {});
  add('nature:belt', 0, -6, { name: 'Meadow belt', p: { inner: 26, outer: 54, far: 140, trees: 26, boulders: 10, shrubs: 80, flowers: 260, farTrees: 110, seed: 14 } });

  // -- the people: the player, and the mason who built the place and will say how it works
  add('figure:wayfarer', 0, 12, { name: 'Wayfarer', rot: [0, 180, 0], c: { player: {}, walk: { pace: 5.2 } } });
  put(cast(cat, 'farmer', { role: 'mason', hue: 2, act: 'idle' }), 2.6, 8.2, { name: 'Mason', rot: [0, -150, 0], c: { talk: {
    says: 'The plate by the brazier works the door. Inside, a knot of thorn has swallowed the key to the gate: break it.', reach: 2.6,
    persona: 'The mason who built these two courts and their door, and is quietly proud of the mechanism: a stone plate by the brazier that slides the door into the wall. Plain-spoken and practical. He knows a knot of hush thorn has grown over the key in the first court and must be broken with a staff, that the key opens the gate to the second court, and that the shrine stands beyond. He does not know why the thorn came.' } } });

  store.apply(ops, { label: 'Lock and key' });
  return store.doc;
}

// The long night: a shrine court at night, and three waves of still ones that come out of the dark on a clock. It is here to show
// rules (engine/play/components.js: timer, counter), which are behaviours like any other:
//   the Bell     one Timer that goes three times and brings "Wave {n}": Wave 1, then Wave 2, then Wave 3 (hidden until then)
//   the Tally    a Counter that every still one sets going as it falls; at six it brings the rice cake, which mends
//   the quest    three steps, each done when so many have fallen
// The clock does not wait for the player: a wave that is not dealt with is still there when the next one comes.
import { newWorld, createStore } from '../../engine/world.js';

export function nightWorld(cat) {
  const store = createStore(newWorld('The long night'), cat), ops = [];
  const has = (kind) => !!cat.kinds[kind], add = (kind, x, z, o = {}) => { if (has(kind)) ops.push({ op: 'add', entity: { kind, pos: [x, o.y || 0, z], ...o, y: undefined } }); };
  const quest = ['clear 3 | Hold the court: three are coming out of the dark', 'clear 7 | Four more, from the east', 'clear 12 | The last five, from every side'].join('\n');
  for (const [k, v] of Object.entries({ 'ground.type': 'meadow', 'ground.size': 160, 'ground.grass': 14000, hour: 21.6, 'look.fog': 0.009, 'look.bloom': 0.8, 'look.dof': 0.25, 'look.skyLight': 2.6, 'look.exposure': 1.35, 'look.mist': 0.12, 'look.mistTop': 2.2, 'look.split': 0.35,
    'camera.mode': 'follow', 'camera.dist': 12, 'camera.pitch': 23, 'game.goal': 'quest', 'game.balance': true, 'game.quest': quest, 'game.lives': 3, 'game.title': 'The long night',
    'game.brief': 'Three waves come for the shrine before dawn. Hold the court with your staff.', 'sound.music': 'village', 'sound.tune': 2, 'sound.air': 'meadow' })) ops.push({ op: 'set', id: 'world', path: 'settings.' + k, value: v });

  // -- the court: a shrine with its lanterns, a brazier each side of it, and a bell house to the west, clear of the ways in
  add('hamlet:shrine', 0, -9, { name: 'Shrine', p: { season: 'autumn', awake: true } });
  for (const [x, z] of [[-3.2, -5.5], [3.2, -5.5], [-7, 0], [7, 0], [-5, 6], [5, 6]]) add('hamlet:toro', x, z, { p: { lit: true } });
  add('hamlet:brazier', -8, -10.5, { p: { lit: true } }); add('hamlet:brazier', 8, -10.5, { p: { lit: true } });
  add('hamlet:jizo', -4.6, -10.4, { rot: [0, 25, 0] }); add('hamlet:stones', 4.8, -10.2, {});
  add('hamlet:waymark', 0, 12.5, { rot: [0, 180, 0] });
  add('nature:belt', 0, 0, { name: 'Dark wood', p: { inner: 30, outer: 58, far: 130, trees: 34, boulders: 8, shrubs: 70, flowers: 0, farTrees: 120, seed: 31 } });

  // -- the rules. The bell is a timer: at 4 s, and twice more 26 s apart, it brings the next wave. Its label puts the wait on the screen.
  add('hamlet:bellhouse', -8.5, -3.6, { name: 'Bell', rot: [0, 90, 0], p: { bell: 'bronze' }, c: { timer: { after: 4, every: 26, times: 3, does: 'brings', thing: 'Wave {n}', text: 'The bell tolls: wave {n} of 3.', label: 'Next wave' } } });
  // the tally is a counter on the shrine's own lantern: every still one that falls sets it going, and at six it brings the rice cake
  add('hamlet:toro', 0, -5.2, { name: 'Tally', p: { lit: true }, c: { counter: { count: 6, does: 'brings', thing: 'Rice cake', text: 'Six have fallen. Someone has left a rice cake at the shrine.', label: 'Fallen' } } });
  add('item:heart', 0, -6.6, { name: 'Rice cake', y: 0.2, hidden: true, c: { pickup: { give: 'health', amount: 4, reach: 1.1 }, spin: { speed: 60, axis: 'y' } } });

  // -- the waves: still ones that see the whole court and come for the player. Hidden, so each waits for the drum to bring it.
  const still = (wave, x, z) => add('figure:still', x, z, { name: `Wave ${wave}`, hidden: true, rot: [0, Math.atan2(-x, -z) * 180 / Math.PI, 0],
    c: { walk: { pace: 2.5 }, bot: { mode: 'chase', sight: 90, range: 4, damage: 1, every: 1.6 }, health: { hp: 2, points: 10, counts: true, then: 'sets going', thing: 'Tally' } } });
  for (const [x, z] of [[-4, -22], [0, -24], [4, -22]]) still(1, x, z);                                   // from behind the shrine
  for (const [x, z] of [[22, -5], [24, -1], [23, 3], [21, 7]]) still(2, x, z);                             // from the east
  for (const [x, z] of [[-22, -4], [-23, 2], [0, 24], [-4, 23], [20, -14]]) still(3, x, z);                // from every side

  // -- the player, with a staff and enough in hand to make a mistake or two
  add('figure:wayfarer', 0, 5, { name: 'Wayfarer', rot: [0, 180, 0], c: { player: {}, walk: { pace: 5.2 }, health: { hp: 6 } } });
  store.apply(ops);
  return store.doc;
}

// The gatekeeper: a walled court with a shrine in it, a gate, and a keeper who asks a riddle. It is here to show what a person
// who talks can do (engine/play/components.js: talk.does). Where Claude can be asked, the keeper has a persona and a condition:
// answer the riddle and he takes the gate away. Where it cannot, he does it for anyone who speaks to him, so the game can always
// be finished (which is also how the bot wins it with no screen).
import { newWorld, createStore } from '../../engine/world.js';
import { cast } from '../cast.js';

export const RIDDLE = 'I run but never walk. I have a mouth but never speak, and a bed but never sleep. What am I?';

export function keeperWorld(cat) {
  const store = createStore(newWorld('The gatekeeper'), cat), ops = [];
  const has = (kind) => !!cat.kinds[kind], add = (kind, x, z, o = {}) => { if (has(kind)) ops.push({ op: 'add', entity: { kind, pos: [x, o.y || 0, z], ...o, y: undefined } }); }, put = ({ kind, p }, x, z, o = {}) => add(kind, x, z, { p, ...o });
  const quest = ['talk Keeper | Speak with the keeper of the gate', 'reach Shrine | Answer his riddle, and go through to the shrine'].join('\n');
  for (const [k, v] of Object.entries({ 'ground.type': 'meadow', 'ground.size': 180, 'ground.grass': 16000, hour: 17.3, 'look.fog': 0.003, 'look.bloom': 0.5,
    'camera.mode': 'follow', 'camera.dist': 8.5, 'camera.pitch': 20, 'game.goal': 'quest', 'game.quest': quest, 'game.lives': 0, 'game.title': 'The gatekeeper',
    'game.brief': 'A keeper, a riddle and a gate. Where Claude is listening you must answer him; elsewhere he lets through anyone who speaks to him.', 'sound.music': 'village', 'sound.tune': 3, 'sound.air': 'meadow' })) ops.push({ op: 'set', id: 'world', path: 'settings.' + k, value: v });

  // -- the court: plaster walls on three sides and across the front, with a gap for the gate
  const WALL = { color: [0.84, 0.80, 0.72], mat: 'plaster' }, H = 2.8;
  add('build:wall', 0, -12, { name: 'Back wall', p: { size: [14.3, H, 0.3], ...WALL } });
  add('build:wall', -7, -7, { name: 'West wall', rot: [0, 90, 0], p: { size: [10, H, 0.3], ...WALL } });
  add('build:wall', 7, -7, { name: 'East wall', rot: [0, 90, 0], p: { size: [10, H, 0.3], ...WALL } });
  add('build:wall', -4.325, -2, { name: 'Front wall, west', p: { size: [5.65, H, 0.3], ...WALL } });
  add('build:wall', 4.325, -2, { name: 'Front wall, east', p: { size: [5.65, H, 0.3], ...WALL } });
  add('shape:box', 0, -2, { name: 'Gate', body: 'fixed', p: { size: [3, 2.5, 0.18], color: [0.30, 0.20, 0.13], mat: 'wood' } });
  // -- what the court keeps
  add('hamlet:shrine', 0, -9.4, { name: 'Shrine', p: { season: 'spring', awake: true } });
  add('hamlet:toro', -2.6, -6.2, { p: { lit: true } }); add('hamlet:toro', 2.6, -6.2, { p: { lit: true } });
  add('hamlet:jizo', -5, -10.4, { rot: [0, 35, 0] }); add('hamlet:brazier', 5, -10.2, { p: { lit: true } });
  // -- outside: the way up to the gate
  add('hamlet:toro', -2.4, 2.6, { p: { lit: true } }); add('hamlet:toro', 2.4, 6.4, { p: { lit: true } });
  add('hamlet:sign', -3.2, 8.2, { rot: [0, 160, 0] }); add('hamlet:waymark', 3.4, 9.6, { rot: [0, 180, 0] });
  add('hamlet:greattree', -11.5, 3.5, {}); add('hamlet:brazier', 4.3, -0.9, { p: { lit: true } });
  add('nature:belt', 0, 0, { name: 'Meadow belt', p: { inner: 19, outer: 48, far: 140, trees: 26, boulders: 10, shrubs: 80, flowers: 260, farTrees: 110, seed: 9 } });

  // -- the people
  add('figure:wayfarer', 0, 11, { name: 'Wayfarer', rot: [0, 180, 0], c: { player: {}, walk: { pace: 5.2 } } });
  put(cast(cat, 'crane', { role: 'elder', hue: 1, act: 'idle' }), 2.7, 0.3, { name: 'Keeper', rot: [0, -25, 0], c: { talk: {
    says: 'None pass without an answer. ' + RIDDLE, reach: 3,
    persona: 'Keeper of the gate to the old court, as his mother was before him. Stern but fair, a little weary, fond of riddles and of people who think before they speak. He asks every traveller the same riddle; its answer is a river. He gives no hints beyond saying the riddle again, cannot be bribed, flattered or ordered, and is pleased, in his dry way, when someone gets it right.',
    does: 'takes away', thing: 'Gate', when: 'The player gives the answer to the riddle: a river (any wording that plainly means a river or a stream).' } } });
  put(cast(cat, 'weaver', { role: 'weaver', hue: 4, act: 'sit' }), -4.6, 5.2, { name: 'Nan', rot: [0, 70, 0], c: { talk: {
    says: 'He asks everyone the same thing. I would think about what goes past the mill all day and all night.', reach: 2.6,
    persona: 'An old weaver who sits by the path most afternoons and has heard the keeper\u2019s riddle a thousand times. Kind, talkative, enjoys being asked. She knows the answer is a river, and she would rather nudge someone towards it (water, the mill, the bridge, the sea it reaches) than say it outright; pressed a third time, she laughs and tells them.' } } });

  store.apply(ops);
  return store.doc;
}

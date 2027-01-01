// The alley: a lone wanderer in a misty, abandoned village lane at dawn.
// The place is a baked set (assets/sets/alley; tools/alley builds it): modelled, unwrapped and lit before the page loads, as
// ADR-001 decides. This world puts someone in it and says how it is filmed: a camera at the shoulder, mist lying low, AgX film.
// Everything here can be changed in the studio like any other world; the set itself is changed where it is built.
import { newWorld, createStore } from '../../engine/world.js';

export const ALLEY_LOOK = {
  'ground.type': 'none', 'ground.grass': 0, 'look.sky': 'set', 'look.tone': 'agx',
  'look.fog': 0.027, 'look.mist': 0.012, 'look.mistTop': 1.4, 'look.mistDrift': 0.6, 'look.bloom': 0.7, 'look.dof': 0.16,
  'look.contrast': 1.14, 'look.saturation': 0.95, 'look.warmth': -0.3, 'look.split': 1, 'look.shafts': 1.25, 'look.exposure': 0.94, 'look.vignette': 0.34, 'look.grain': 0.016,
  'camera.mode': 'shoulder', 'camera.dist': 3.2, 'game.title': 'The alley', 'game.brief': 'Dawn. Nobody is here.',
  'game.goal': 'quest', 'game.quest': 'reach Waymark | Walk up the lane to the waymark beyond the gate', 'sound.music': 'mist', 'sound.tune': 5, 'sound.musicVolume': 0.5, 'sound.air': 'mist',
};

export function alleyWorld(cat) {
  const store = createStore(newWorld('The alley'), cat), ops = [];
  for (const [k, v] of Object.entries(ALLEY_LOOK)) ops.push({ op: 'set', id: 'world', path: 'settings.' + k, value: v });
  ops.push({ op: 'add', entity: { kind: 'set:alley', pos: [0, 0, 0], name: 'The alley', locked: true } });
  // the traveller, who came from a generator and was given Arcadia's skeleton (tools/people); without those files, the stand-in built in code
  ops.push({ op: 'add', entity: { kind: cat.kinds['figure:traveller'] ? 'figure:traveller' : 'figure:wanderer', pos: [0, 0, -4.6], rot: [0, 180, 0], name: 'Wanderer', c: { player: {}, walk: { pace: 1.4 }, health: { hp: 5 } } } });
  ops.push({ op: 'add', entity: { kind: 'hamlet:waymark', pos: [1.05, 1.53, -27.6], rot: [0, 200, 0], name: 'Waymark' } });      // what the lane leads to: beyond the gate, at the head of the steps
  store.apply(ops, { label: 'The alley' });
  return store.doc;
}

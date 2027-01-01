// The mat: a practice yard behind a village school at the end of the day. Three rounds with hands and feet, in moves taken from
// film (engine/figure/moves.js). It is here to show the Fights behaviour, and everything in it is one that any world can use:
//   each opponent is a character of the designer's, with Walks, Fights, Health and a Bot that closes in
//   whoever goes down brings the next (Health: then "brings", thing "Ash")
//   between rounds somebody leaves a rice cake at the edge of the mat
import { newWorld, createStore } from '../../engine/world.js';
import { preset, setPath } from '../../engine/character/character.js';

// Each opponent is somebody (assets/people). Where only the traveller's files are there, all three are the traveller, in clothes of their own colour.
const SELF = { reed: ['reed', { tall: 1 }], ash: ['porter', { cloth: [0.37, 0.19, 0.14], tall: 1.03 }], crane: ['crane', { tall: 1 }] };
export const opponent = (cat, id) => (cat.kinds['figure:' + SELF[id][0]]?.person ? { kind: 'figure:' + SELF[id][0], p: SELF[id][1] } : { kind: 'figure:traveller', p: DRESSED[id] });
const DRESSED = { reed: { cloth: [0.21, 0.245, 0.15], tall: 0.95 }, ash: { cloth: [0.37, 0.19, 0.14], tall: 1.06 }, crane: { cloth: [0.50, 0.47, 0.41], tall: 0.98 } };      // moss, rust, undyed
const person = (name, o) => { const c = preset('fighter'); c.name = name; for (const [k, v] of Object.entries(o)) setPath(c, k, v); return c; };

const NAMES = ['Reed', 'Ash', 'Old Crane'];
// a rice cake: three balls of rice pressed into one, with a strip of seaweed to hold it by
export const RICE = { schema: 'arcadia.model/1', name: 'Rice cake', settings: { detail: 0.007, collider: 'box' }, shapes: [
  { id: 's1', name: 'Left corner', kind: 'ball', p: { radius: 0.075 }, pos: [-0.062, 0.078, 0], scale: [1, 1, 0.68], color: '#f4f0e6', finish: 'matte' },
  { id: 's2', name: 'Right corner', kind: 'ball', p: { radius: 0.075 }, pos: [0.062, 0.078, 0], scale: [1, 1, 0.68], blend: 0.07, color: '#f4f0e6', finish: 'matte' },
  { id: 's3', name: 'Top corner', kind: 'ball', p: { radius: 0.072 }, pos: [0, 0.182, 0], scale: [1, 1, 0.68], blend: 0.07, color: '#f4f0e6', finish: 'matte' },
  { id: 's4', name: 'Seaweed', kind: 'box', p: { size: [0.09, 0.12, 0.3] }, pos: [0, 0.05, 0], op: 'paint', color: '#1f2f26', finish: 'matte' },
] };

export function matWorld(cat) {
  // You are the traveller; the other three are themselves (without the figures' files, all four are characters of the designer's)
  const same = !!cat.kinds['figure:traveller'];
  const store = createStore(newWorld('The mat'), cat), ops = [], has = (kind) => !!cat.kinds[kind], add = (kind, x, z, o = {}) => { if (has(kind)) ops.push({ op: 'add', entity: { kind, pos: [x, o.y || 0, z], ...o, y: undefined } }); };
  if (!same) store.apply([['fighter', preset('fighter')],
    ['reed', person('Reed', { 'build.height': 1.66, 'build.shoulders': 0.96, 'build.bulk': -0.15, 'hair.style': 'bun', 'colors.hair': '#3a2a20', 'colors.top': '#efe9da', 'colors.bottom': '#4c5a48', 'colors.trim': '#4c5a48', 'colors.skin': '#e0b08a' })],
    ['ash', person('Ash', { 'build.height': 1.84, 'build.shoulders': 1.22, 'build.bulk': 0.5, 'hair.style': 'mohawk', 'colors.hair': '#8a4a24', 'face.beard': 'short', 'colors.top': '#5a3f35', 'colors.bottom': '#33363d', 'colors.trim': '#c98a2f', 'colors.skin': '#8f5b3c' })],
    ['crane', person('Old Crane', { 'build.height': 1.72, 'build.bulk': -0.1, 'hair.style': 'topknot', 'colors.hair': '#e4e1da', 'face.beard': 'full', 'outfit.top': 'jacket', 'colors.top': '#2c3e57', 'colors.bottom': '#e6dfcf', 'colors.trim': '#8f2f2a', 'colors.skin': '#cf9a72' })],
  ].map(([id, value]) => ({ op: 'set', id: 'world', path: 'characters.' + id, value })), { label: 'Who is here' });
  ops.push({ op: 'set', id: 'world', path: 'models.rice', value: RICE });
  const quest = ['clear 1 | Reed is waiting on the mat. Press to strike, again for the next blow', 'clear 2 | Ash is bigger. High blows go over you when you duck', 'clear 3 | Old Crane sees them coming. Wait, then strike'].join('\n');
  for (const [k, v] of Object.entries({ 'ground.type': 'meadow', 'ground.size': 160, 'ground.grass': 9000, hour: 16.9, 'look.fog': 0.003, 'look.bloom': 0.5, 'look.dof': 0.15, 'look.mist': 0.005, 'look.mistTop': 1.2, 'look.warmth': 0.12, 'look.split': 0.45, 'look.contrast': 1.12, 'look.saturation': 1.05,
    'camera.mode': 'follow', 'camera.dist': 7.5, 'camera.pitch': 17, 'game.goal': 'quest', 'game.balance': true, 'game.quest': quest, 'game.lives': 2, 'game.title': 'The mat', 'game.brief': 'Three rounds before the light goes.', 'sound.music': 'village', 'sound.tune': 1, 'sound.air': 'meadow' })) ops.push({ op: 'set', id: 'world', path: 'settings.' + k, value: v });

  // -- the mat: a low deck of boards, and sixteen straw mats laid on it, end to side
  add('shape:box', 0, 0, { name: 'Deck', body: 'fixed', p: { size: [9.6, 0.16, 9.6], color: [0.24, 0.15, 0.09], mat: 'wood' } });
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { const turned = (i + j) % 2, x = (i - 1.5) * 2.12, z = (j - 1.5) * 2.12;
    for (const s of [-0.53, 0.53]) add('shape:box', x + (turned ? s : 0), z + (turned ? 0 : s), { name: 'Straw mat', y: 0.16, body: 'fixed', locked: true, p: { size: turned ? [1.03, 0.05, 2.08] : [2.08, 0.05, 1.03], color: (i * 3 + j + (s > 0 ? 1 : 0)) % 3 ? [0.60, 0.56, 0.30] : [0.55, 0.52, 0.29], mat: 'thatch' } }); }
  for (const [x, z] of [[-5.6, -5.6], [5.6, -5.6], [-5.6, 5.6], [5.6, 5.6]]) add('hamlet:toro', x, z, { p: { lit: true } });
  add('hamlet:school', 0, -12.5, { name: 'School' }); add('hamlet:brazier', -7.6, -7.4, { p: { lit: true } }); add('hamlet:brazier', 7.6, -7.4, { p: { lit: true } });
  add('hamlet:greattree', -13.5, -5.5, { name: 'Old tree' }); add('hamlet:target', -8.2, 1.6, { rot: [0, 90, 0] }); add('hamlet:target', -8.2, -1.2, { rot: [0, 90, 0] }); add('hamlet:lantern', 7.4, 5.4);
  add('nature:belt', 0, 0, { name: 'Wood', p: { inner: 24, outer: 50, far: 120, trees: 30, boulders: 6, shrubs: 60, flowers: 40, farTrees: 110, seed: 12 } });

  // -- three rounds. The first stands there; the others are hidden until the one before goes down
  const foe = (id, round, hp, fight, bot, o = {}) => add(same ? opponent(cat, id).kind : 'figure:' + id, 0, -3, { name: NAMES[round - 1], y: 0.21, rot: [0, 0, 0], ...(same ? { p: { ...opponent(cat, id).p } } : {}), hidden: round > 1, c: { walk: { pace: 3.2 }, fight, health: { hp, points: 100 * round, counts: true, ...(round < 3 ? { then: 'brings', thing: NAMES[round] } : {}) }, bot: { mode: 'chase', sight: 40, range: 2, damage: 1, ...bot } }, ...o });
  foe('reed', 1, 8, { skill: 0.15, power: 0.5, quick: 1 }, { every: 1.5 }); foe('ash', 2, 14, { skill: 0.35, power: 1, quick: 1 }, { every: 1.1 }); foe('crane', 3, 16, { skill: 0.75, power: 0.75, quick: 1.3 }, { every: 0.8 });
  const cake = (x, name) => ops.push({ op: 'add', entity: { kind: 'model:rice', pos: [x, 0.55, 3.9], scale: 1.5, body: 'none', hidden: true, name, c: { pickup: { give: 'health', amount: 4, reach: 1 }, spin: { speed: 50, axis: 'y' } } } }); cake(-3.9, NAMES[1]); cake(3.9, NAMES[2]);      // (left by whoever comes next: a defeat brings everything of that name)
  add(same ? 'figure:traveller' : 'figure:fighter', 0, 3.2, { name: 'You', y: 0.21, rot: [0, 180, 0], c: { player: {}, walk: { pace: 4.4, jump: 0 }, fight: { power: 1, quick: 1.2 }, health: { hp: 10 } } });
  store.apply(ops, { label: 'The mat' }); return store.doc;
}

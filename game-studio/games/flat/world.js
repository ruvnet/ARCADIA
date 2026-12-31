// The flat: the top floor of an old town block on the day of a move, late in the afternoon, cut open like a model and looked
// into from one corner. The place is a baked set (assets/sets/flat; tools/flat builds it, and Arcadia's own path tracer,
// tools/trace, works out its stored light). This world puts people in it and says how it is filmed (camera.mode 'iso': one fixed
// side and height).
//
// The story: a courier has come to help an old lady move. She wants three things and will leave the rest. The rest has stood here
// for fifty years and does not care to be left: each thing that is taken wakes a piece of furniture. What follows is played in
// turns (game.turns): so many points to walk, throw a book, shove or kick with; a door post or a table to stand behind.
// The lamp, the wardrobe and the clock are people like any other (figure:lamp, figure:wardrobe, figure:clock), asleep until they
// are set going. Everything here can be changed in the studio like any other world; the set itself is changed where it is built.
import { newWorld, createStore } from '../../engine/world.js';
import { preset } from '../../engine/character/character.js';

export const FLAT_LOOK = {
  'ground.type': 'none', 'ground.grass': 0, 'look.sky': 'set', 'look.tone': 'agx',
  'look.fog': 0.0035, 'look.mist': 0.05, 'look.mistTop': -1.2, 'look.mistBase': -13, 'look.mistDrift': 0.3, 'look.bloom': 0.55, 'look.dof': 0.0,
  'look.contrast': 1.08, 'look.saturation': 1.04, 'look.warmth': 0.12, 'look.split': 0.6, 'look.shafts': 0.7, 'look.exposure': 1.0, 'look.vignette': 0.26, 'look.grain': 0.012,
  'camera.mode': 'iso', 'camera.yaw': 45, 'camera.pitch': 40, 'camera.dist': 24, 'camera.fov': 22,
  'game.title': 'Moving day', 'game.brief': 'Flat 9, Tern House. The van comes at seven. Mrs Abel wants three things; the furniture would rather she stayed.',
  'game.goal': 'quest', 'game.turns': true, 'game.lives': 2,
  'sound.music': 'village', 'sound.tune': 2, 'sound.musicVolume': 0.4, 'sound.air': 'none',
};

// the key to the tall clock: a model of this world (engine/model), small enough to lie on a desk
export const CLOCK_KEY = { schema: 'arcadia.model/1', name: 'Clock key', settings: { detail: 0.004, collider: 'box' }, shapes: [
  { id: 's1', name: 'Bow', kind: 'torus', p: { radius: 0.035, tube: 0.009 }, pos: [0, 0.012, 0], rot: [0, 0, 0], color: '#d9a83a', finish: 'metal' },
  { id: 's2', name: 'Shaft', kind: 'cylinder', p: { radius: 0.008, height: 0.11 }, pos: [0.09, 0.012, 0], rot: [0, 0, 90], color: '#d9a83a', finish: 'metal' },
  { id: 's3', name: 'Bit', kind: 'box', p: { size: [0.024, 0.012, 0.03] }, pos: [0.13, 0.012, 0.016], color: '#d9a83a', finish: 'metal' },
] };
export const PHOTOGRAPH = { schema: 'arcadia.model/1', name: 'Photograph', settings: { detail: 0.005, collider: 'box' }, shapes: [
  { id: 's1', name: 'Frame', kind: 'box', p: { size: [0.2, 0.26, 0.02] }, pos: [0, 0.13, 0], rot: [-12, 0, 0], color: '#3a2418', finish: 'wood' },
  { id: 's2', name: 'Picture', kind: 'box', p: { size: [0.15, 0.2, 0.006] }, pos: [0, 0.13, 0.01], rot: [-12, 0, 0], color: '#cfc4a8', finish: 'matte' },
  { id: 's3', name: 'Two people', kind: 'box', p: { size: [0.09, 0.1, 0.004] }, pos: [0, 0.11, 0.0125], rot: [-12, 0, 0], color: '#5a5048', finish: 'matte' },
] };
export const LETTER_TIN = { schema: 'arcadia.model/1', name: 'Tin of letters', settings: { detail: 0.006, collider: 'box' }, shapes: [
  { id: 's1', name: 'Tin', kind: 'box', p: { size: [0.24, 0.1, 0.16] }, pos: [0, 0.05, 0], color: '#1f5a52', finish: 'gloss' },
  { id: 's2', name: 'Lid', kind: 'box', p: { size: [0.25, 0.025, 0.17] }, pos: [0, 0.108, 0], color: '#c9a23c', finish: 'metal' },
] };

// one of the people in the manifest if they are there, else somebody of this world's own
const person = (base, name, changes) => { const c = preset(base); c.name = name; for (const [k, v] of Object.entries(changes)) { const [a, b] = k.split('.'); c[a][b] = v; } return c; };
const REAL = { 'build.head': 0.98, 'build.hands': 1, 'build.feet': 1, 'build.legs': 1.03, 'face.eyes': 'oval', 'face.eyeSize': 0.8, 'face.blush': 0.08, 'face.nose': 'small', 'face.mouth': 'line' };

const QUEST = ['talk Mrs Abel | The door is open. Find Mrs Abel: she is in the kitchen', 'take Clock key | Take the clock\u2019s key from the desk in the study',
  'clear 1 | The lamp by the armchair has got up. It does not want you here', 'take Photograph | The photograph is by the bed', 'clear 2 | The wardrobe would like you to put that back',
  'take Tin of letters | The tin of letters is on the racking in the box room', 'clear | Seven. The tall clock has come for its key, and it has brought a friend', 'reach Stair | Out, and down the stairs, before anything else gets up'].join('\n');

export function flatWorld(cat) {
  const store = createStore(newWorld('The flat'), cat), ops = [], has = (id) => !!cat.kinds['figure:' + id]?.person, add = (entity) => ops.push({ op: 'add', entity });
  for (const [k, v] of Object.entries({ ...FLAT_LOOK, 'game.quest': QUEST })) ops.push({ op: 'set', id: 'world', path: 'settings.' + k, value: v });
  // (without the people who come as files, two of the character designer's stand in; and the furniture is played by the lamp, or by Kawabe's still ones)
  if (!has('courier')) store.apply([{ op: 'set', id: 'world', path: 'characters.mover', value: person('wayfarer', 'Courier', { ...REAL, 'build.height': 1.72, 'hair.style': 'short', 'colors.hair': '#2a211c', 'outfit.top': 'jacket', 'colors.top': '#8a6a42', 'colors.bottom': '#2f3a4f', 'outfit.neck': 'none', 'colors.trim': '#3a2a20', 'outfit.shoes': 'shoes', 'colors.shoes': '#3a2c24', 'colors.skin': '#d6a27c', 'abilities.pace': 3.0, 'abilities.jump': 0 }) }], { label: 'Who is here' });
  if (!has('tenant')) store.apply([{ op: 'set', id: 'world', path: 'characters.abel', value: person('elder', 'Mrs Abel', { ...REAL, 'build.height': 1.58, 'hair.style': 'bun', 'colors.hair': '#cfcac0', 'outfit.top': 'jacket', 'colors.top': '#5f7a5a', 'outfit.bottom': 'skirt', 'colors.bottom': '#5a4638', 'colors.trim': '#d8cfb8', 'outfit.shoes': 'shoes', 'colors.shoes': '#2c2420', 'colors.skin': '#e0b596' }) }], { label: 'Who is here' });
  const plays = (id) => ({ kind: 'figure:' + (has(id) ? id : has('lamp') ? 'lamp' : 'still') });
  ops.push({ op: 'set', id: 'world', path: 'models.clockkey', value: CLOCK_KEY }, { op: 'set', id: 'world', path: 'models.photograph', value: PHOTOGRAPH }, { op: 'set', id: 'world', path: 'models.lettertin', value: LETTER_TIN });
  add({ kind: 'set:flat', pos: [0, 0, 0], name: 'The flat', locked: true });
  add({ kind: has('courier') ? 'figure:courier' : 'figure:mover', pos: [6.35, 0, 2.55], rot: [0, -90, 0], name: 'Courier', c: { player: {}, walk: { pace: 2.8, jump: 0 }, health: { hp: 12 }, fight: { power: 1, quick: 1.15 }, shoot: { damage: 2, every: 0.8, speed: 12, range: 9, spread: 2, looks: 'book' }, turn: { points: 9, aim: 74, first: 6, shot: 'Throw a book', blow: 'Shove' } } });
  add({ kind: has('tenant') ? 'figure:tenant' : 'figure:abel', pos: [0.1, 0, -2.85], rot: [0, 35, 0], name: 'Mrs Abel', c: { talk: { reach: 2.4,
    says: 'You are the one with the van? Good. Three things, and then we go: the clock\u2019s key from the study, the photograph by my bed, the tin of letters in the box room. The rest stays. Only\u2026 it has stood here fifty years, and it has its pride. If anything moves, stand behind something.',
    persona: 'Mrs Abel, eighty-one, a retired proofreader. Has lived in flat 9 of Tern House for fifty years and is moving to her daughter\u2019s by the sea at seven this evening. Dry, exact and fond; corrects small mistakes of speech without noticing she does it. Knows perfectly well that the furniture gets up when something is taken: the standing lamp is quick and touchy, the wardrobe slow and heavy and best kept at a distance, the tall clock proud, and it wants its key back. Will not say why she is leaving it all behind, but may admit that the letters are from the man who bought the clock. Advises tea, and standing behind a table.' } } });
  // ---- the three things, and what each of them wakes
  add({ kind: 'model:clockkey', pos: [-4.72, 0.77, 3.01], rot: [0, 30, 0], body: 'none', name: 'Clock key', c: { pickup: { give: 'nothing', reach: 0.8, then: 'sets going', thing: 'Standing lamp' } } });
  add({ kind: 'model:photograph', pos: [2.12, 0.57, -1.17], rot: [0, 70, 0], body: 'none', name: 'Photograph', c: { pickup: { give: 'nothing', reach: 0.8, then: 'sets going', thing: 'Wardrobe' } } });
  add({ kind: 'model:lettertin', pos: [0.62, 0.98, 2.32], rot: [0, 80, 0], body: 'none', name: 'Tin of letters', c: { pickup: { give: 'nothing', reach: 0.8, then: 'sets going', thing: 'Tall clock, Reading lamp' } } });
  const asleep = (id, name, pos, yaw, c, p) => add({ ...plays(id), pos, rot: [0, yaw, 0], name, ...(p ? { p } : {}), c }), LIT = { color: [1.0, 0.74, 0.44], strength: 16, range: 5, up: 0.05, flicker: 0.06 };
  asleep('lamp', 'Standing lamp', [-1.66, 0, -3.02], 200, { walk: { pace: 2.6 }, health: { hp: 6, points: 50, counts: true }, bot: { mode: 'chase', sight: 14, range: 1.6, damage: 1, every: 1.4, waits: true }, shoot: { damage: 1, every: 1.4, speed: 16, range: 7, spread: 2 }, turn: { points: 7, aim: 58, first: 4, shot: 'Glare' }, light: LIT });
  asleep('wardrobe', 'Wardrobe', [2.55, 0, -3.5], 0, { walk: { pace: 1.7 }, health: { hp: 12, points: 100, counts: true }, bot: { mode: 'chase', sight: 14, range: 1.8, damage: 3, every: 2, waits: true }, fight: { power: 1.25, quick: 0.8 }, turn: { points: 6, aim: 60, first: 3, blow: 'Slam' } });
  asleep('clock', 'Tall clock', [-4.56, 0, -3.5], 0, { walk: { pace: 2.3 }, health: { hp: 15, points: 200, counts: true }, bot: { mode: 'chase', sight: 16, range: 1.8, damage: 2, every: 1.6, waits: true }, fight: { power: 1, quick: 1 }, turn: { points: 8, aim: 66, first: 5, blow: 'Strike' } });
  asleep('lamp', 'Reading lamp', [-3.95, 0, -3.3], 160, { walk: { pace: 2.6 }, health: { hp: 4, points: 50, counts: true }, bot: { mode: 'chase', sight: 14, range: 1.6, damage: 1, every: 1.4, waits: true }, shoot: { damage: 1, every: 1.4, speed: 16, range: 7, spread: 2 }, turn: { points: 7, aim: 52, first: 2, shot: 'Glare' }, light: { ...LIT, strength: 10, range: 4 } }, has('lamp') ? { tall: 0.82 } : null);
  // ---- tea: Mrs Abel's answer to most things
  const tea = (pos, name) => add({ kind: 'asset:mug', pos, body: 'none', name, c: { pickup: { give: 'health', amount: 5, reach: 0.8 } } }); tea([0.62, 0.755, -1.62], 'Tea'); tea([-3.1, 0.43, -1.02], 'Tea, gone cold'); tea([2.62, 0.79, 2.22], 'Tea for the road');
  add({ kind: 'shape:cylinder', pos: [6.1, -0.024, 2.15], body: 'none', name: 'Stair', p: { radius: 0.45, height: 0.03, color: [0.30, 0.27, 0.24], mat: 'stone' } });
  store.apply(ops, { label: 'The flat' });
  return store.doc;
}

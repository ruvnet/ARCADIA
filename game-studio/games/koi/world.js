// The koi garden: a small tea garden at first light, and all that this engine can put into the air and the water, each where it would be: a pond with its
// koi, frogs on the lily leaves and a heron in the shallows; a waterfall with its spray and its mist; petals that fall from the cherries and drift; ground mist
// among the bamboo; tall grass that shows the wind; a fire with a kettle, steam from a cup, a stone basin that fills from a spout. There is a little to do as
// well: the keeper has left three pails of rice bran about, and the koi have not had their breakfast.
import { newWorld, createStore } from '../../engine/world.js';
import { cast } from '../cast.js';

export function koiWorld(cat) {
  const store = createStore(newWorld('The koi garden'), cat), ops = [], has = (kind) => !!cat.kinds[kind], add = (kind, x, z, o = {}) => { if (has(kind)) ops.push({ op: 'add', entity: { kind, pos: [x, o.y || 0, z], ...o, y: undefined } }); };
  const quest = ['talk O-Kiku | Speak with O-Kiku, who keeps the garden', 'collect 3 | Find the three pails of rice bran she has put down somewhere', 'reach Feeding stone | Stand on the flat stone by the pond, keep still, and see who comes', 'reach Tea house | The kettle is on: go and sit down'].join('\n');
  for (const [k, v] of Object.entries({ 'ground.type': 'meadow', 'ground.size': 150, 'ground.grass': 9000, hour: 6.9, 'look.fog': 0.006, 'look.bloom': 0.5, 'look.weather': 'petals', 'look.weatherAmount': 0.1, 'look.wind': 0.8, 'camera.mode': 'follow', 'camera.card': '3.3 2.9 -6.4, -0.5 0.2 0.5, 42', 'camera.dist': 8, 'camera.pitch': 24,
    'game.goal': 'quest', 'game.quest': quest, 'game.lives': 0, 'game.title': 'The koi garden', 'game.brief': 'First light in a tea garden. Find what O-Kiku has mislaid, feed the koi, and come in for tea.', 'sound.music': 'calm', 'sound.tune': 11, 'sound.air': 'meadow' })) ops.push({ op: 'set', id: 'world', path: 'settings.' + k, value: v });

  // ---- the pond, and who lives there
  add('water:pond', 0, 0, { name: 'Koi pond', p: { size: [7.4, 5.2], shape: 'bean', depth: 0.85, clarity: 0.72, lilies: 24, seed: 8 } });
  add('creature:koi', 0, 0, { name: 'The koi', p: { count: 14, length: 0.52, seed: 5, tame: 0.95 } }); add('creature:frog', 0.6, 0.6, { name: 'Frogs', p: { count: 4 } }); add('creature:dragonfly', 0, 0, { name: 'Dragonflies', p: { count: 4 } }); add('creature:heron', 2.9, 1.7, { name: 'The heron' }); add('creature:fry', -1.2, 0.8, { name: 'Small fry', p: { count: 34 } });
  add('water:fall', -0.4, 3.1, { name: 'Waterfall', rot: [0, 180, 0], p: { height: 1.9, width: 1.3, seed: 3 } });
  add('shape:cylinder', 0.4, -3.35, { name: 'Feeding stone', body: 'fixed', p: { radius: 0.85, height: 0.14, color: [0.55, 0.54, 0.5], mat: 'stone' }, c: { trigger: { action: 'say', reach: 1.05, text: 'They know that step. Stand still, and throw them a little at a time.' } } });
  // ---- round it: cherries in flower, bamboo with mist in it, tall grass, lanterns
  add('plant:cherry', -5.4, 1.6, { name: 'Old cherry' }); add('plant:cherry', 5.2, 3.6, { name: 'Young cherry' }); add('effect:petals', -3.6, 0.4, { name: 'Petals from the old cherry' }); add('effect:petals', 4.2, 2.4, { name: 'Petals from the young cherry', c: { emit: { recipe: 'petals', amount: 0.6 } } });
  for (const [x, z] of [[-11, 8.5], [-9.4, 9.6], [-7.7, 8.8], [-12.2, 6.6], [-10, 7]]) add('plant:bamboo', x, z); add('effect:mist', -9.4, 6.4, { name: 'Mist in the bamboo', c: { fluid: { look: 'mist', size: [13, 9], height: 0.95, amount: 0.9 } } });
  add('effect:tallgrass', 11.5, -3.2, { name: 'Tall grass', c: { fluid: { look: 'tall grass', size: [9, 11], height: 0.85, amount: 1 } } }); add('creature:butterfly', 8.4, -1.6, { name: 'Butterflies', p: { count: 7, range: 3.4 } });
  for (const [x, z] of [[-4.6, -2.7], [4.7, -2.3]]) add('hamlet:toro', x, z, { p: { lit: true }, c: { emit: { recipe: 'moths', when: 'at dusk', from: 'foot', up: 1.5 } } }); add('hamlet:jizo', -6.4, -1.2, { rot: [0, 70, 0] }); for (const [x, z, s] of [[-3.3, 3.9, 4], [2.6, 4.2, 9], [6.6, 1.1, 2]]) add('plant:boulder', x, z, { rot: [0, s * 40, 0] }); for (const [x, z] of [[-4.6, 4.2], [4.3, 4.9], [-6.6, 3.2], [6.9, 5]]) add('plant:shrub', x, z);
  // ---- the tea house, its fire and its cup, and the basin where one washes one's hands
  add('hamlet:teahouse', 6.2, -13.2, { name: 'Tea house', rot: [0, -28, 0], c: { trigger: { action: 'say', reach: 4.2, text: 'O-Kiku pours. Out on the pond a ring runs outwards, and another.' } } }); add('effect:campfire', 2.4, -9.8, { name: 'Kettle fire' }); add('effect:smoke', 7.4, -13.8, { name: 'Smoke of the tea house', y: 3.4, c: { emit: { recipe: 'smoke', amount: 0.5, size: 0.7 } } });
  add('shape:cylinder', 0.7, -9.9, { name: 'Stump', body: 'fixed', p: { radius: 0.28, height: 0.42, color: [0.36, 0.25, 0.16], mat: 'wood' } }); add('effect:steam', 0.7, -9.9, { name: 'Cup of tea', y: 0.422, body: 'fixed' });
  add('water:basin', -5.6, -7.6, { name: 'Stone basin', rot: [0, 62, 0], p: { size: [1.3, 0.4, 0.8], fill: 0.7, pour: 0.45 } });

  // ---- what is to be found, and who is here
  const bran = { body: 'none', c: { pickup: { give: 'score', amount: 1, reach: 1.1 } } }; add('asset:bucket', -9.6, 4.6, { name: 'Pail in the bamboo', rot: [0, 40, 0], ...bran }); add('asset:bucket', 9.4, -5.4, { name: 'Pail in the grass', rot: [0, 200, 0], ...bran }); add('asset:bucket', -6.9, -6.4, { name: 'Pail by the basin', rot: [0, 110, 0], ...bran });
  const kiku = cast(cat, 'keeper', { role: 'elder', hue: 2, act: 'idle' }); add(kiku.kind, 2.7, -6.1, { name: 'O-Kiku', rot: [0, 200, 0], p: kiku.p, c: { talk: { says: 'Good morning. I had three pails of rice bran for the koi, and I have put them all down somewhere. By the basin, was it? In the long grass? In among the bamboo?', reach: 2.6, persona: 'O-Kiku has kept this garden for forty years, knows each koi by its markings and is fond of all of them but the heron. Forgetful of things, never of people. Talks of petals, weather and tea, in short plain sentences.' } } });
  add('figure:wayfarer', 1.6, -12.4, { name: 'Wayfarer', rot: [0, 0, 0], c: { player: {}, walk: { pace: 4.6 } } });
  add('nature:belt', 0, 0, { name: 'Woods round the garden', p: { inner: 20, outer: 46, far: 120, trees: 26, boulders: 9, shrubs: 80, flowers: 300, farTrees: 110, seed: 4 } });
  store.apply(ops, { label: 'The koi garden' }); return store.doc;
}

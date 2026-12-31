// The arboretum: the sixteen trees that come with EZ-Tree (engine/grow/ez.js, ezpresets.js), full-grown in a park of an autumn morning, each by a post that tells what it is and which numbers make it so.
// Select one, choose Grow it on, and every number is a slider. The limbs are EZ-Tree's (by Daniel Greenheck, MIT licence); leaves, bark, wind and seasons are Arcadia's.
import { newWorld, createStore } from '../../engine/world.js';
import { EZ_PRESETS } from '../../engine/grow/ezpresets.js';
const r2 = (v) => Math.round(v * 100) / 100, A = 31, B = 21, TAU = Math.PI * 2;
export const ARBORETUM_LOOK = {
  'ground.type': 'meadow', 'ground.size': 260, 'ground.grass': 15000, 'ground.grassTall': 0.4, hour: 8.3,
  'look.trees': 'grown', 'look.autumn': 0.25, 'look.clouds': 0.34, 'look.wind': 0.9, 'look.fog': 0.0022, 'look.mist': 0.004, 'look.mistTop': 3, 'look.sunHaze': 0.5, 'look.shafts': 0.4, 'look.warmth': 0.18, 'look.bloom': 0.45, 'look.contrast': 1.06, 'look.saturation': 1.04, 'look.vignette': 0.2, 'look.dof': 0, 'look.tone': 'agx',
  'camera.mode': 'follow', 'camera.dist': 6.6, 'camera.pitch': 7, 'camera.fov': 50, 'game.goal': 'collect', 'game.title': 'The arboretum',
  'game.brief': 'Sixteen trees, each grown from a page of numbers. Follow the gravel round, read the posts, and pick up the eight gold leaves under the crowns.', 'sound.music': 'mist', 'sound.tune': 5, 'sound.musicVolume': 0.35, 'sound.air': 'meadow',
};
// round the walk, as one meets them: which tree, outside the gravel or within it, how far from its middle, in what season, what its post says
const ROUND = [
  ['oak-large', 1, 10, 'summer', 'Nine boughs, and five branches on each. They leave the trunk at 54 degrees, which is what makes it broad.'],
  ['bush-1', -1, 5, 'summer', 'Hardly any trunk: seven boughs, all from the ground.'],
  ['ash-medium', 1, 8, 'summer', 'Seven boughs at 48 degrees, so they reach for the sky.'],
  ['oak-small', -1, 7.5, 'autumn', 'The same angle as the large oak, but four boughs in place of nine, and short ones.'],
  ['aspen-large', 1, 7, 'autumn', 'A tall bare trunk: no bough leaves it below three fifths of its height.'],
  ['aspen-small', 1, 6, 'autumn', 'Four boughs. The large aspen has ten.'],
  ['aspen-medium', -1, 6.5, 'autumn', 'Its boughs are a third as long as those of the large aspen, so it stays narrow.'],
  ['pine-large', 1, 8, 'summer', 'One trunk to the very top, and a hundred boughs that hang below level.'],
  ['pine-small', 1, 6.5, 'summer', 'Ninety-one boughs, a third as long as those of the large pine.'],
  ['pine-medium', -1, 7, 'summer', 'It branches once. The broad trees here branch two or three times.'],
  ['ash-large', 1, 10, 'summer', 'The seed decides every small turn. Change it in the studio, and it is another ash.'],
  ['trellis', -1, 5.5, 'autumn', 'Every shoot bends a little towards the nearest bar of its frame.'],
  ['oak-medium', 1, 9, 'autumn', 'The pull of the light is one number. Set it below nothing, and the boughs weep.'],
  ['bush-2', -1, 5, 'spring', 'Ten stems, twenty degrees from upright.'],
  ['ash-small', 1, 6.5, 'summer', 'Three branches to a bough, and thirty leaves to a twig.'],
  ['bush-3', -1, 5, 'autumn', 'Thirteen boughs that start low and are held out wide, and three leaves to a twig.'],
];
export function arboretumWorld(cat) {
  const store = createStore(newWorld('The arboretum'), cat), ops = [], add = (kind, x, z, o = {}) => { const { up = 0, ...rest } = o; ops.push({ op: 'add', entity: { kind, pos: [r2(x), r2(up), r2(z)], ...rest } }); };
  for (const [k, v] of Object.entries(ARBORETUM_LOOK)) ops.push({ op: 'set', id: 'world', path: 'settings.' + k, value: v });
  for (const [id, , , season] of ROUND) ops.push({ op: 'set', id: 'world', path: `trees.${id}`, value: { ez: id, season } });
  add('road:way', 0, 0, { name: 'The gravel walk', locked: true, up: 0.02, p: { line: Array.from({ length: 24 }, (_, i) => [r2(Math.sin(i / 24 * TAU) * A), r2(Math.cos(i / 24 * TAU) * B)]), width: 2.8, closed: true, lines: false, kerbs: false, color: [0.86, 0.8, 0.7], mat: 'gravel' } });
  ROUND.forEach(([id, side, off, , says], i) => {
    const a = (i + 0.5) / ROUND.length * TAU, s = Math.sin(a), c = Math.cos(a), n = Math.hypot(s / A, c / B), nx = s / A / n * side, nz = c / B / n * side, x = s * A, z = c * B, P = EZ_PRESETS[id], name = P.name, face = Math.atan2(-nx, -nz) * 180 / Math.PI;
    add(`tree:${id}`, x + nx * off, z + nz * off, { name, rot: [0, (i * 77) % 360, 0] });
    add('part:post', x + nx * 2.1 - nz * 1.5, z + nz * 2.1 + nx * 1.5, { name: `Post by the ${name.toLowerCase()}`, rot: [0, r2(face), 0], p: { size: [0.1, 1.15, 0.1] }, c: { trigger: { action: 'say', reach: 2.6, once: false, text: `${name}. ${says}` } } });
    add('part:sign', x + nx * 2.04 - nz * 1.5, z + nz * 2.04 + nx * 1.5, { name: `Board by the ${name.toLowerCase()}`, up: 0.86, body: 'none', rot: [0, r2(face), 0], p: { size: [0.62, 0.36, 0.03], hung: false, mark: 'leaf' } });
    if (i % 2 === 0) add('item:star', x + nx * Math.max(3, off - 2.2), z + nz * Math.max(3, off - 2.2), { name: 'Gold leaf', up: 1 });
  });
  for (const [x, z, t] of [[0, B - 3.4, 180], [0, 3.4 - B, 0], [3.8 - A, 0, 90], [A - 3.8, 0, -90]]) add('prop:bench', x, z, { rot: [0, t + 180, 0] });
  add('tree:wood', 0, 0, { name: 'The wood', p: { species: 'mixed', many: 190, area: [230, 210], gap: 7, clear: 56, kinds: 4, age: 70, season: 'autumn', seed: 5 } });
  add('figure:wayfarer', 0, B, { name: 'You', up: 0.05, rot: [0, 90, 0], c: { player: {}, walk: { pace: 3.6, jump: 1.1 } } });
  store.apply(ops, { label: 'The arboretum' }); return store.doc;
}

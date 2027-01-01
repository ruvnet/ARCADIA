// The animals on the shelf. One entity is a small company of them: five koi, a shoal of fry, a pair of ducks. Where it stands is where they live; what they do
// there is in the files beside this one, and ../life.js brings them into the world. Here is only what can be set, and the mark that shows their place while the
// world is being edited (in play nothing is seen but the animals).
import { WILD } from './wilds.js';
import { MB } from '../mesh.js';
import { VARIETIES } from './variety.js';

const num = (d, min, max, step = 0.1, unit = '') => ({ t: 'num', d, min, max, step, unit }), int = (d, min, max) => ({ t: 'int', d, min, max }), pick = (d, options) => ({ t: 'pick', d, options });
const FISH = [0.93, 0.45, 0.22], WING = [0.95, 0.76, 0.24], FEATHER = [0.72, 0.76, 0.8], FROG = [0.36, 0.62, 0.22];
// the mark: a little ring on the ground with the animal's sign over it
function sign(kind, col) {
  const mb = new MB(); for (let i = 0; i < 20; i += 2) { const a = i / 20 * 6.2832, b = (i + 1) / 20 * 6.2832, p = (t, q) => [Math.sin(t) * q, 0.015, Math.cos(t) * q]; mb.quad(p(a, 0.17), p(b, 0.17), p(b, 0.21), p(a, 0.21), col); }
  const y = 0.12, two = (a, b, c) => { mb.tri(a, b, c, col); mb.tri(a, c, b, col); };
  if (kind === 'fish') { mb.ball(0, y, 0.02, 0.028, 0.036, 0.085, col, 0, 6, 10); two([0, y, -0.05], [0, y + 0.045, -0.12], [0, y - 0.045, -0.12]); }
  else if (kind === 'wings') for (const s of [1, -1]) { two([0, y, 0.03], [s * 0.1, y + 0.05, 0.05], [s * 0.05, y + 0.02, -0.03]); two([0, y, -0.01], [s * 0.05, y + 0.02, -0.03], [s * 0.06, y + 0.03, -0.09]); }
  else if (kind === 'bird') { mb.ball(0, y, 0, 0.045, 0.04, 0.08, col, 0, 6, 10); mb.ball(0, y + 0.07, 0.07, 0.024, 0.026, 0.03, col, 0, 5, 8); two([-0.008, y + 0.07, 0.095], [0.008, y + 0.07, 0.095], [0, y + 0.065, 0.13]); }
  else if (kind === 'paw') { mb.ball(0, 0.03, -0.02, 0.05, 0.016, 0.042, col, 0, 5, 10); for (const [x, z] of [[-0.062, 0.03], [-0.024, 0.062], [0.024, 0.062], [0.062, 0.03]]) mb.ball(x, 0.03, z, 0.018, 0.013, 0.022, col, 0, 4, 8); }
  else { mb.ball(0, y - 0.05, 0, 0.055, 0.035, 0.065, col, 0, 6, 10); for (const s of [1, -1]) mb.ball(s * 0.028, y - 0.015, 0.035, 0.014, 0.014, 0.014, col, 0, 4, 7); }
  return mb.finish();
}
const kind = (label, mark, col, params, about) => ({ label, group: 'Animals', body: 'none', scalable: false, params, about, animal: true, make() { return { mesh: sign(mark, col), def: { label, size: [0.42, 0.3, 0.42], mass: 1, friction: 0.5, restitution: 0, collider: { type: 'cylinder', axis: 'y', halfHeight: 0.13, radius: 0.2, center: [0, 0.13, 0] } } }; } });

// the animals of field and wood (wild.js): each keeps to the place it is put
const GROUND = [0.72, 0.52, 0.34], WHAT = { deer: 'Graze at the edge of a wood. They lift their heads when somebody comes, and are gone when somebody comes near.', stag: 'Stands by himself and looks at you.', fox: 'Goes about its own business and never near yours.', hare: 'Hind feet together, then the fore.', snowhare: 'Hares in their winter coat.', boar: 'Rooting under the trees.', monkey: 'Sit together and look at whoever comes.', tanuki: 'Busy about nothing much.', raccoon: 'Busy about nothing much.', sheep: 'A small flock on its pasture. They let you come near.', cow: 'Graze and lie about, and swish their tails.', dog: 'Comes to whoever comes, wagging, and goes back to its door.', cat: 'Sits, mostly.', crane: 'Step through the grass, and fly off together.', gull: 'Some stand, some ride the wind.', eagle: 'Turns high up over its country.', crow: 'On the ground and over it.', pigeon: 'Peck about by the houses.' };
const wild = Object.fromEntries(Object.entries(WILD).map(([id, K]) => ['creature:' + id, kind(K.label, K.bird ? 'bird' : 'paw', K.tint || GROUND, { count: int(K.count, 1, 24), range: num(K.range, 1, 60, 0.5, 'm'), size: num(1, 0.5, 2, 0.05), ...(K.bird ? { aloft: num((K.aloft || 0) / 10, 0, 1, 0.1) } : {}), seed: int(1, 0, 9999) }, WHAT[id])]));
export const CREATURES = {
  ...wild,
  'creature:koi': kind('Koi', 'fish', FISH, { count: int(5, 1, 40), length: num(0.5, 0.15, 1.2, 0.01, 'm'), variety: pick('mixed', VARIETIES), tame: num(0.8, 0, 1, 0.05), seed: int(1, 0, 9999) }, 'Live in the pond they are put in (or in the water of the land). They come to who stands still beside the water, gather for food and shoot away from a splash.'),
  'creature:fry': kind('Small fry', 'fish', [0.6, 0.72, 0.72], { count: int(40, 4, 120), size: num(1, 0.5, 3, 0.05), seed: int(1, 0, 9999) }, 'A shoal of small fish that turn together. They live in a pond or in the water of the land.'),
  'creature:duck': kind('Ducks', 'bird', FEATHER, { count: int(2, 1, 12), size: num(1, 0.4, 2, 0.05), seed: int(1, 0, 9999) }, 'Drakes and ducks that swim together, look about, and tip up to feed with their tails in the air. They need water.'),
  'creature:heron': kind('Heron', 'bird', [0.55, 0.62, 0.72], { count: int(1, 1, 3), size: num(1, 0.5, 2, 0.05), range: num(3, 1, 20, 0.5, 'm'), seed: int(1, 0, 9999) }, 'Stands in the shallows and does nothing for a long time; then a slow step, another, and the neck goes out.'),
  'creature:frog': kind('Frogs', 'frog', FROG, { count: int(3, 1, 12), size: num(1, 0.5, 3, 0.05), range: num(2, 0.5, 12, 0.5, 'm'), seed: int(1, 0, 9999) }, 'Sit on the lily leaves or on the bank. Come too near and they are in the water.'),
  'creature:dragonfly': kind('Dragonflies', 'wings', [0.3, 0.6, 0.85], { count: int(3, 1, 20), size: num(1, 0.5, 4, 0.05), range: num(3, 0.5, 20, 0.5, 'm'), seed: int(1, 0, 9999) }, 'Hang in the air over the water, are gone in one straight dash, and hang again.'),
  'creature:butterfly': kind('Butterflies', 'wings', WING, { count: int(5, 1, 40), size: num(1, 0.5, 4, 0.05), range: num(4, 0.5, 30, 0.5, 'm'), seed: int(1, 0, 9999) }, 'Flutter about a place, never straight, and sit now and then, opening and shutting their wings.'),
};

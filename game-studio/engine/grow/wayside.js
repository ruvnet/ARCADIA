// The trees at the side of a road that is travelled. A wood of tens of thousands is planted from a handful of light shapes (../trees.js, drawn by ../render/grove.js), which is
// what they are from fifty metres on. Those one drives past are grown ones (tree.js) in the same places, of the same height, on the same trunks to the physics, and come and go with the squares
// they stand in (../country.js). Which of a country's trees stand at the side is said by its rules (front(x, z), engine/sources.js).
//
//   waysideOf(which, x, y, z, yaw, size, { few }) -> { doc, pos, yaw, scale, tint, shed }      which: as in trees.js; few: a phone, one shape of each kind
// Only trees that have a picture taken beforehand (afar.js): something stands there from the first moment.
import { whole } from './species.js';
import { shapeOf } from './instead.js';
import { pickOf } from './afar.js';
import { hash } from './sums.js';
import { TREES } from '../trees.js';

// for each of trees.js: what it is grown from, how many in a hundred have turned, and how much of the other's height it is given (a maple is broader than it is tall)
const PINE = { species: 'blackpine', seed: 1, age: 80 }, FOR = [['pine', 0, 0.95], [PINE, 0, 0.78], ['oak', 35, 1], ['maple', 100, 0.86], ['birch', 100, 0.98], ['birch', 100, 0.98], ['willow', 0, 1]], made = new Map();
const kind = (which, two, season) => { const key = which + '|' + two + '|' + season; let k = made.get(key); if (!k) { const [name] = FOR[which], doc = whole({ ...(name === PINE ? PINE : shapeOf(name, two)), season, full: 1 }); made.set(key, k = { doc, tall: pickOf(doc)?.tall || 9 }); } return k; };
export function waysideOf(which, x, y, z, yaw, size, o = {}) {
  const even = (k) => hash(Math.round(x * 97), Math.round(z * 89), k) / 4294967296, [, turned, share] = FOR[which], k = kind(which, !o.few && turned < 100 && even(5) < 0.5 ? 1 : 0, even(7) * 100 < turned ? 'autumn' : 'summer');
  return { doc: k.doc, pos: [x, y, z], yaw: yaw * 180 / Math.PI, scale: TREES[which].height * size * share / k.tall, tint: [0.93 + 0.14 * even(3), 0.95 + 0.10 * even(4), 0.92 + 0.14 * even(6)], shed: 0 };
}

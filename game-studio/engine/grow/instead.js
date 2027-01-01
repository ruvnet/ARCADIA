// Grown trees where the simple ones of the Plants shelf would stand. A world that says so (look.trees: 'grown') keeps its things as they are: a cherry is still
// "plant:cherry" to whoever edits it, stands on the same trunk to the physics, and a belt of trees has its trees in the same places. Only what is seen is
// another tree: one that is grown (species.js), in a few shapes for the whole world, so that they are drawn together (render/grown.js).
//
//   PLANTED.test(kind)                            is it one of those?
//   insteadOf(name, x, z, o) -> { doc, pos, yaw, scale, tint, shed }      name: cherry, oak, pine, willow, bamboo, shrub, fern, birch, maple, great; near, far: whatever grows at that place of a belt.  o: { y, size, seed, look, few }
//     look: the world's settings.look (its season); few: on a phone, one shape of each kind instead of two
//   inBelt(x, z, far, few) -> name                what grows at a place of a belt
// Every tree that can come of this has a picture taken beforehand (afar.js): after a change here run tools/tree_afar.mjs.
import { whole } from './species.js';
import { hash, lumps } from './sums.js';

export const PLANTED = /^(plant:(cherry|oak|pine|willow|bamboo|shrub)|nature:belt|hamlet:greattree)$/;
// which species stands for which, how old it is, and how large it is beside one as old as that (a clearing in a game wants smaller trees than a park has)
export const AS = { cherry: ['cherry', 48, 0.80], oak: ['oak', 44, 0.72], pine: ['spruce', 38, 0.80], willow: ['willow', 46, 0.86], bamboo: ['bamboo', 46, 0.78], shrub: ['azalea', 60, 1.05], fern: ['fern', 60, 1], birch: ['birch', 44, 0.66], maple: ['maple', 52, 0.95], great: ['camphor', 100, 1] };
const even = (x, z, k) => hash(Math.round(x * 97), Math.round(z * 89), k) / 4294967296;      // (the same for the same place, whoever asks)
const TURNS = /^(cherry|oak|maple|birch|willow)$/;      // (whose leaves turn and fall)

// What time of year a tree is in, by what the world says of its blossom, its autumn and its snow. In between they go one by one: at the half of autumn half of
// them have turned, and leaves that have not are still tinted a little (render/leafage.js). A phone, which has one shape of each, turns them all at the half
export function seasonOf(species, look = {}, own = 0.5) {
  if (TURNS.test(species)) { if ((look.snow || 0) > 0.55) return 'winter'; if ((look.autumn || 0) > 0.15 + 0.7 * own) return 'autumn'; }
  return species === 'cherry' && (look.blossom ?? 1) > 0.45 && !((look.autumn || 0) > 0.4) ? 'spring' : 'summer';      // (nothing flowers while the rest of the wood is red)
}
export const shapeOf = (name, two) => { const [species, age] = AS[name] || AS.oak; if (name === 'great') return { species, seed: 7, age }; return { species, seed: 3 + two * 8, age: Math.round(age * (two ? 1 : 0.8)) }; };
export function insteadOf(name, x, z, o = {}) {
  const belt = name === 'near' || name === 'far'; if (belt) name = inBelt(x, z, name === 'far', o.few); if (name === 'great') return { doc: whole({ ...shapeOf(name), season: 'summer', full: 1 }), pos: [x, o.y || 0, z], yaw: 0, scale: o.size || 1, tint: [1, 1, 1], shed: 0 };      // (the old tree of a shrine: there is one, and its rope is tied round it as it stands)
  const [species, , size] = AS[name] || AS.oak, two = o.few ? 0 : even(x, z, 5) < 0.5 ? 0 : 1, big = 0.80 + 0.46 * Math.pow(even(x, z, 1), 1.25), season = seasonOf(species, o.look, o.few ? 0.45 : even(x, z, 7));      // (most of middling size, a few a good deal larger)
  return { doc: whole({ ...shapeOf(name, two), season, full: 1 }), pos: [x, o.y || 0, z], yaw: Math.round(even(x, z, 2) * 360), scale: size * big * (o.size || 1), tint: [0.93 + 0.14 * even(x, z, 3), 0.95 + 0.10 * even(x, z, 4), 0.92 + 0.14 * even(x, z, 6)], shed: belt ? 0 : season === 'autumn' ? 1.2 : season === 'spring' ? 2.5 : 0 };      // (one that was planted by hand lets a petal or a leaf go now and then)
}
// Trees keep company: pines stand with pines, broad trees with broad trees, and cherries by threes and fours where the wood is open. Further out there are more pines
export function inBelt(x, z, far, few) {
  const a = lumps(x * 0.026 + 3.1, 0, z * 0.026, 11) + (even(x, z, 8) - 0.5) * 0.5, b = lumps(x * 0.040, 0, z * 0.040 + 7.7, 23) + (even(x, z, 9) - 0.5) * 0.4;
  if (b > (far ? 0.42 : 0.36)) return 'cherry'; if (a < (far ? 0.23 : 0.03)) return 'pine'; const q = even(x, z, 10); return few || q < 0.62 ? 'oak' : q < 0.86 ? 'birch' : 'maple';
}

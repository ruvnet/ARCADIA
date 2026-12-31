// The paces of a four-legged animal, as numbers: in which order and when the feet come down, how much of a stride each stays down, and
// how long a stride is at each speed. docs/ANIMALS.md says where the numbers come from.
//
// `at` is when each foot comes down, as a share of a stride, for an animal on the left lead (a canter and a gallop have a leading side;
// on the right lead left and right change places). `stride` (m) and `duty` (the share of a stride a foot is down) are given at a speed
// v in m/s for a horse whose hip stands 1.34 m high; for a bigger or smaller animal both are taken at the same v / sqrt(g l), as Alexander
// showed animals of different sizes to move alike. `hind`: how much longer a hind foot stays down than a fore foot (the figure given is the fore's).
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const HIP = 1.34;      // the hip the figures are for

export const GAITS = {
  walk: { beats: 4, at: { LH: 0, LF: 0.24, RH: 0.5, RF: 0.74 }, stride: (v) => 0.48 + 0.80 * v, duty: (v) => clamp(0.74 - 0.07 * v, 0.56, 0.74),
    bob: 0.028, low: 0.012, run: 0, neck: 11, nose: 0, nod: 7, lift: 0.085, liftH: 0.055, knee: 16, fold: 26, heel: 46, drop: 6, tail: 5, wide: 0.86 },
  trot: { beats: 2, at: { LH: 0, RF: 0, RH: 0.5, LF: 0.5 }, stride: (v) => 0.555 + 0.607 * v, duty: (v) => clamp(0.56 - 0.045 * v, 0.29, 0.5),
    bob: 0.052, low: 0.035, run: 1, neck: 2, nose: 0, nod: 1.6, lift: 0.19, liftH: 0.11, knee: 18, fold: 44, heel: 52, drop: 12, tail: 11, wide: 0.62 },
  canter: { beats: 3, lead: true, at: { RH: 0, LH: 0.29, RF: 0.31, LF: 0.57 }, stride: (v) => 0.21 + 0.548 * v, duty: (v) => clamp(0.47 - 0.022 * v, 0.24, 0.42),
    bob: 0.07, low: 0.04, run: 1, neck: 6, nose: -4, nod: 7, lift: 0.30, liftH: 0.16, knee: 20, fold: 56, heel: 55, drop: 16, tail: 20, wide: 0.5 },
  gallop: { beats: 4, lead: true, at: { RH: 0, LH: 0.12, RF: 0.31, LF: 0.49 }, stride: (v) => v / (1.7052 + 0.0305 * v + 0.0004 * v * v), duty: (v) => clamp(0.4334 - 0.0274 * v + 0.0008 * v * v, 0.17, 0.3), hind: 0.024,
    bob: 0.05, low: 0.055, run: 1, neck: 25, nose: -17, nod: 8.5, lift: 0.46, liftH: 0.22, knee: 22, fold: 66, heel: 60, drop: 20, tail: 32, wide: 0.32 },
  back: { beats: 2, at: { LH: 0, RF: 0.04, RH: 0.5, LF: 0.54 }, stride: (v) => 0.42 + 0.62 * v, duty: (v) => clamp(0.72 - 0.1 * v, 0.56, 0.72),
    bob: 0.012, low: 0.035, run: 0, neck: 3, nose: 12, nod: 1, lift: 0.045, liftH: 0.05, knee: 8, fold: 20, heel: 26, drop: 5, tail: 2, wide: 0.9 },
};
// the speeds (m/s) an animal of a horse's size is asked for, and those at which one pace gives way to the next going up and coming down
export const PACE = { walk: 1.7, trot: 3.6, canter: 6.5, gallop: 13, back: 0.9 };
const UP = [['walk', 2.35], ['trot', 4.7], ['canter', 9.0], ['gallop', Infinity]], DOWN = { trot: 2.0, canter: 4.2, gallop: 8.2 };
// which pace at speed v (m/s in a horse's measure), given the one it is in now; have: the paces this animal has
export function paceFor(v, now = null, have = null) {
  const all = have ? UP.filter(([g]) => have.includes(g)) : UP; let g = (all.find(([, top]) => v < top) || all[all.length - 1])[0];
  if (now && now !== g && DOWN[now] != null && v > DOWN[now] && all.findIndex(([n]) => n === g) < all.findIndex(([n]) => n === now)) g = now;      // (it keeps a pace a little longer than it needed to take it up)
  return g;
}
const SWAP = { LF: 'RF', RF: 'LF', LH: 'RH', RH: 'LH' };
// when the feet of a pace come down on a given lead: 1 the left, -1 the right
export const footfall = (gait, lead = 1) => { const G = GAITS[gait]; return G.lead && lead < 0 ? Object.fromEntries(Object.entries(G.at).map(([l, t]) => [SWAP[l], t])) : G.at; };
export const NUMBERS = ['bob', 'low', 'run', 'neck', 'nose', 'nod', 'lift', 'liftH', 'knee', 'fold', 'heel', 'drop', 'tail', 'wide'];

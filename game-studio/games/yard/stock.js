// What stands in the yard, as data: a list of { kind, pos, yaw | quat } that the game spawns and the tests can simulate.
// Everything is set down where it would rest (GAP above what carries it), so the yard opens with nothing moving.
import { rng, qaxis, yawQuat } from '../../engine/math.js';

export const START = { x: 0, z: 6.2, yaw: Math.PI };
export const PAD = { x0: -12, x1: 12, z0: -9, z1: 9 };              // the concrete, in metres

export function yardStock(A) {                                       // A(id) -> the manifest entry
  const R = rng(5), out = [], GAP = 0.002, hP = A('pallet').size[1];
  const put = (kind, x, y, z, yaw = 0) => out.push({ kind, pos: [x, y, z], yaw });
  const pallets = (x, z, n, yaw = 0) => { for (let i = 0; i < n; i++) put('pallet', x, i * (hP + GAP), z, yaw + (R() - 0.5) * 0.04); return n * (hP + GAP); };

  // the bays: stacks of pallets, crates and cartons on them
  pallets(2.45, -5.35, 5); let top = pallets(4.2, -5.35, 2);
  put('crate', 3.95, top, -5.5, 0.05); put('crate', 3.98, top + A('crate').size[1] + GAP + 0.004, -5.48, -0.08); put('box_blue', 4.55, top, -5.1, 1.5);
  top = pallets(5.95, -5.35, 1); put('box_a', 5.75, top, -5.45, 0.1); put('box_a', 5.8, top + A('box_a').size[1] + GAP, -5.4, -0.2); put('box_c', 6.3, top, -5.0, 0.3);
  // a wall of cartons, to knock down
  const b = A('box_b').size; for (let j = 0; j < 3; j++) for (let i = 0; i < 4; i++) put('box_b', -5.6 + i * (b[0] + 0.03) + (j & 1) * 0.07, j * (b[1] + GAP), -3.4, (R() - 0.5) * 0.04);
  put('box_cube', -3.1, 0, -2.3, 0.4); put('box_cube', -3.0, A('box_cube').size[1] + GAP, -2.35, 0.9); put('box_c', -2.3, 0, -2.9, 0.2); put('box_c', -2.32, A('box_c').size[1] + GAP, -2.88, 0.5);
  // the stacker and the bicycle
  put('forklift', 7.6, 0, -1.5, -2.2); put('bicycle', -8.3, 0, 3.4, 0.5);
  // cones in a line, a wet-floor sign, buckets, bins, drums
  for (let i = 0; i < 6; i++) put('cone', -2.6 + i * 1.3, 0, 3.0 + i * 0.28, R() * 6.28);
  put('wetsign', 1.2, 0, 1.1, 0.5); put('bucket', 5.4, 0, 2.3, 1); put('bucket', 5.9, 0, 2.7, 2.2);
  put('trashcan', -10.6, 0, 0.2, 1.57); put('trashcan', -10.6, 0, 0.75, 1.57);
  put('drum', 8.6, 0, 4.6); put('drum', 8.89, 0, 4.6, 1); put('drum', 8.745, 0, 4.852, 2); put('drum', 8.745, A('drum').size[1] + GAP, 4.684, 3);
  // tyres: three lying in a stack, one standing ready to roll
  const flat = qaxis(1, 0, 0, Math.PI / 2), tr = A('tire').size[0] / 2, tw = A('tire').size[2];
  for (let i = 0; i < 3; i++) out.push({ kind: 'tire', pos: [-8.6, i * (tw + GAP) + tw / 2 + 0.001, -5.2 - tr], quat: flat });      // turned onto its side, the model's origin is at the rim
  put('tire', -7.3, 0, -4.6, 0.35);
  // a table of small things: two cartons on a pallet, set out with tins, drinks, fruit and a cake
  const tx = -0.9, tz = -1.2, ca = A('box_a').size; top = pallets(tx, tz, 1, 1.5708);
  put('box_a', tx, top, tz - ca[0] / 2 - 0.006, 1.5708); put('box_a', tx, top, tz + ca[0] / 2 + 0.006, 1.5708); top += ca[1] + GAP;
  const tin = A('tin').size, row = (n, z0, y) => { for (let i = 0; i < n; i++) put('tin', tx - 0.06, y, z0 + i * (tin[0] + 0.004), R() * 6.28); };
  row(3, tz - 0.6, top); row(2, tz - 0.6 + tin[0] / 2, top + tin[1] + GAP); row(1, tz - 0.6 + tin[0], top + 2 * (tin[1] + GAP));
  for (let i = 0; i < 4; i++) put('can', tx + 0.08 + (i & 1) * 0.085, top, tz - 0.2 - (i >> 1) * 0.085);
  put('cereal', tx - 0.14, top, tz - 0.16, 1.2); put('cereal', tx + 0.15, top, tz - 0.5, 0.4);
  put('cake', tx - 0.04, top, tz + 0.16); put('mug', tx + 0.14, top, tz + 0.2, 2.2); put('rubiks', tx - 0.16, top, tz + 0.34, 0.6);
  put('apple', tx + 0.04, top, tz + 0.42); put('apple', tx + 0.14, top, tz + 0.47, 2); put('orange', tx - 0.03, top, tz + 0.56); put('orange', tx - 0.15, top, tz + 0.52); put('banana', tx + 0.12, top, tz + 0.62, 0.8);
  for (const s of out) if (!s.quat) s.quat = yawQuat(s.yaw);
  return out;
}

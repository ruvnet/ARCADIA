// The shape of moving water. A few settings (how high, how long, which way, how choppy) are turned once into a short table of
// numbers: trochoidal waves, each a circle that every speck of the surface goes round, so that crests are sharp and troughs broad.
// (Gerstner's waves of 1802.) The table is all there is: the shader raises the surface from it (water.js), and heightAt below answers
// from the very same numbers for whatever floats, in play and in a check with no screen.
//
//   const W = createWaves(doc.settings.water, { level, depthAt, current });      // level: where still water lies; depthAt(x, z): metres of water there; current(x, z): how fast a river runs there, [x, z] in metres a second
//   W.heightAt(x, z, t) -> the surface's height above the point x, z at t seconds
//   W.normalAt(x, z, t) -> [x, y, z];   W.at(x, z, t, out) -> all of it at once, and how the water moves there
//   W.table -> the numbers (see NUMBERS below);   W.still -> true when there are no waves to speak of
//
// A sea of its own kind is one that wind has raised (settings.water.sea: 'wind'; ocean.js): thousands of waves, and the same questions answered.
//
// The first five waves carry the sea: a phone draws those, and they are what things float on everywhere, so a race is the same race
// on every device. A bigger picture adds up to five more, shorter and lower (a few centimetres), as detail on top.
import { clamp } from '../math.js';
import { createOcean } from './ocean.js';

const TAU = Math.PI * 2, G = 9.81, RAD = Math.PI / 180;
const sm = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const SWELL = 5, MOST = 10;
// NUMBERS, for each wave: its length against the sea's own, how high it is against the first, how far it runs off the wind (degrees), where it starts.
// Lengths that lie close together beat against each other, which is what makes sets of larger waves come and go; the long ones run
// nearly with the wind, so their crests lie long across it; only the short ones fan out.
const NUMBERS = [
  [1.000, 1.00, 5, 0.31], [0.812, 0.80, -10, 2.17], [1.270, 0.58, 13, 4.53], [0.627, 0.56, 20, 1.09], [0.463, 0.40, -26, 5.41],
  [0.347, 0.265, 34, 3.02], [0.262, 0.19, -39, 0.77], [0.196, 0.135, 16, 2.64], [0.147, 0.095, -20, 4.98], [0.109, 0.068, 47, 1.66],
];

// Seas to start from: what each of the studio's buttons sets. height: metres from trough to crest of the larger waves; length: from
// one crest to the next. (A sea is about thirty times as long as it is high; a storm that has only just begun is steeper.)
export const SEAS = {
  calm: { label: 'Calm', about: 'Hardly a breath: the land stands in it upside down.', height: 0.02, length: 3, chop: 0.2, foam: 0 },
  lake: { label: 'Lake', about: 'Small waves from a light air.', height: 0.12, length: 5, chop: 0.35, foam: 0.1 },
  breeze: { label: 'Breeze', about: 'Short waves, a few of them breaking.', height: 0.4, length: 12, chop: 0.5, foam: 0.45 },
  sea: { label: 'Sea', about: 'Waves about as high as a table, with white tops.', height: 1.1, length: 30, chop: 0.6, foam: 0.8 },
  storm: { label: 'Storm', about: 'Waves as high as a room, streaked with foam. Small boats should be ashore.', height: 3, length: 62, chop: 0.75, foam: 1.4 },
};
// ...and seas that the wind has raised over open water (settings.water.sea 'wind': ocean.js), some with a swell from far away running through them
export const OPEN = {
  swell: { label: 'Long swell', about: 'Hardly any wind here, and long hills of water from a storm far away.', height: 0.35, length: 11, chop: 0.6, foam: 0.3, spread: 0.15, swell: 2, swellLength: 130, swellDirection: 20 },
  open: { label: 'Open sea', about: 'A fresh wind over forty kilometres of water, and a swell across it. White crests here and there.', height: 1.3, length: 32, chop: 0.8, foam: 0.9, spread: 0.1, swell: 1, swellLength: 110, swellDirection: 110 },
  gale: { label: 'Gale', about: 'Steep grey seas as high as a house wall, streaked with foam. For ships.', height: 4.6, length: 66, chop: 1, foam: 1.4, spread: 0.05, swell: 1.6, swellLength: 150, swellDirection: 80 },
};
export const OPEN_KEYS = ['height', 'length', 'chop', 'foam', 'spread', 'swell', 'swellLength', 'swellDirection'];
export const openOf = (w = {}) => (isOpen(w) ? Object.keys(OPEN).find((id) => OPEN_KEYS.every((k) => Math.abs((w[k] ?? 0) - OPEN[id][k]) < 1e-6)) || null : null);
export const isOpen = (w) => w?.sea === 'wind';
export const SEA_KEYS = ['height', 'length', 'chop', 'foam'];
// which of them the water is just now, if any
export const seaOf = (w = {}) => (isOpen(w) ? null : Object.keys(SEAS).find((id) => SEA_KEYS.every((k) => Math.abs((w[k] ?? 0) - SEAS[id][k]) < 1e-6)) || null);
// are there waves at all? With a height of nothing the water is the plain sheet that worlds had before there were waves.
export const hasWaves = (w) => !!w && (w.height > 0 || (isOpen(w) && w.swell > 0));
// the wind that raises such waves (metres a second), after Pierson and Moskowitz: it says how rough the water is between the waves
export const windOf = (height) => Math.sqrt(Math.max(0, height) * G / 0.21);

export function createWaves(w = {}, o = {}) {
  const len = clamp(w.length ?? 20, 0.5, 400), Hs = clamp(w.height ?? 0, 0, len / 7), chop = clamp(w.chop ?? 0.5, 0, 1), dir = (w.direction ?? 57) * RAD, level = o.level ?? 0, depthAt = o.depthAt || null;
  // (a wave can be no higher than a seventh of its length: it would break. Asked for more, it is that high.)
  // heights so that the larger waves are as high as asked: a third of all waves are at least that high when the squares add up to an eighth of its square
  const sum = NUMBERS.slice(0, SWELL).reduce((a, n) => a + n[1] * n[1], 0), one = Math.sqrt(Hs * Hs / 8 / sum);
  const waves = NUMBERS.map(([l, h, off, ph]) => { const L = len * l, k = TAU / L, a = dir + off * RAD; return { length: L, k, x: Math.sin(a), z: Math.cos(a), a: one * h, w: Math.sqrt(G * k), phase: ph, d: 0 }; });
  // choppiness: how far the surface is drawn together at the crests. At 1 the sharpest crest that can come up just does not cross itself.
  const pinch = waves.slice(0, SWELL).reduce((a, v) => a + v.k * v.a, 0), draw = pinch > 0 ? chop * Math.min(2.6, 0.92 / pinch) : 0, small = waves.slice(SWELL).reduce((a, v) => a + v.k * v.a, 0); waves.forEach((v, i) => { v.d = v.a * (i < SWELL ? draw : Math.min(draw, small > 0 ? 0.3 / small : 0)); });      // (the short waves of the larger picture only a little: they would tear crests that are drawn together already)
  // The crests are narrow and the troughs broad, so the whole of it would lie lower than still water: it is raised by as much. (Half the sum of k, a and d.)
  const raise = waves.slice(0, SWELL).reduce((a, v) => a + v.k * v.a * v.d, 0) / 2;
  const fold = Math.sqrt(waves.slice(0, SWELL).reduce((a, v) => a + (v.k * v.d) ** 2 / 2, 0));      // how much the drawing together varies, for saying where a crest breaks
  // in shallow water waves are lower: at the water's edge they only lap
  const shoal = (depth) => 0.2 + 0.8 * sm(0.1, 0.9 + 1.4 * Hs, depth), deepFrom = 0.9 + 1.4 * Hs;
  const W = { height: Hs, length: len, chop, direction: dir, level, still: Hs <= 0, table: waves, raise, fold, crest: Hs * 0.95, shoal, deepFrom, wind: windOf(Hs), current: o.current || null, depthAt };

  // the speck of water that was at rest at (x0, z0): where it is now. out: x, y, z, then how the surface leans, how pinched it is, how it moves
  const speck = (x0, z0, t, n, s, out) => {
    let X = 0, Y = raise * s * s, Z = 0, xx = 0, zz = 0, xz = 0, yx = 0, yz = 0, vx = 0, vy = 0, vz = 0;
    for (let i = 0; i < n; i++) { const v = waves[i], th = v.k * (v.x * x0 + v.z * z0) - v.w * t + v.phase, c = Math.cos(th), q = Math.sin(th), a = v.a * s, d = v.d * s;
      X -= v.x * d * q; Z -= v.z * d * q; Y += a * c; const kd = v.k * d * c, ka = v.k * a * q; xx += v.x * v.x * kd; zz += v.z * v.z * kd; xz += v.x * v.z * kd; yx -= v.x * ka; yz -= v.z * ka; vx += v.x * d * v.w * c; vz += v.z * d * v.w * c; vy += a * v.w * q; }
    out.dx = X; out.dz = Z; out.y = Y; out.xx = xx; out.zz = zz; out.xz = xz; out.yx = yx; out.yz = yz; out.vx = vx; out.vy = vy; out.vz = vz; return out;
  };
  const tmp = {};
  // Everything about the surface above a point: out = { y, n: [x, y, z], v: [x, y, z] (how the water there moves), fold (how pinched, in units of its usual) }.
  // The surface is drawn sideways as well as up, so the speck that is above the point now is looked for: guessed, and the guess put right by how far it missed.
  // near: a list of whoever asks again and again for nearly the same place, a block of a boat sixty times a second. How far the speck had come is kept in it, so that it need not be looked for from
  // the beginning: one guess is then nearer than four were
  const drawn = [0, 0], sideways = (x0, z0, t, n, s) => { let X = 0, Z = 0; for (let i = 0; i < n; i++) { const v = waves[i], q = Math.sin(v.k * (v.x * x0 + v.z * z0) - v.w * t + v.phase), d = v.d * s; X -= v.x * d * q; Z -= v.z * d * q; } drawn[0] = X; drawn[1] = Z; };
  W.at = (x, z, t, out = {}, n = SWELL, near = null) => {
    const s = depthAt ? shoal(depthAt(x, z)) : 1; let x0 = x, z0 = z; if (Hs > 0) { let i = 0; if (near && near.length) { x0 -= near[0]; z0 -= near[1]; i = 3; } for (; i < 4; i++) { sideways(x0, z0, t, n, s); x0 = x - drawn[0]; z0 = z - drawn[1]; } } speck(x0, z0, t, n, s, tmp); if (near) { near[0] = tmp.dx; near[1] = tmp.dz; }
    // the normal: the two ways along the surface, crossed
    const ax = 1 - tmp.xx, az = -tmp.xz, bx = -tmp.xz, bz = 1 - tmp.zz, nx = az * tmp.yz - bz * tmp.yx, ny = bz * ax - bx * az, nz = bx * tmp.yx - ax * tmp.yz, l = Math.hypot(nx, ny, nz) || 1;
    out.y = level + tmp.y; out.n = [nx / l, ny / l, nz / l]; out.v = [tmp.vx, tmp.vy, tmp.vz]; if (W.current) { const c = W.current(x, z); out.v[0] += c[0]; out.v[2] += c[1]; } out.fold = fold > 0 ? (tmp.xx + tmp.zz) / fold / Math.max(s, 0.2) : 0; return out;
  };
  // only the height: what is asked most
  W.heightAt = (x, z, t, n = SWELL) => {
    if (Hs <= 0) return level; const s = depthAt ? shoal(depthAt(x, z)) : 1; let x0 = x, z0 = z, Y = raise * s * s;
    for (let k = 0; k < 3; k++) { let X = 0, Z = 0; for (let i = 0; i < n; i++) { const v = waves[i], q = v.d * s * Math.sin(v.k * (v.x * x0 + v.z * z0) - v.w * t + v.phase); X -= v.x * q; Z -= v.z * q; } x0 = x - X; z0 = z - Z; }
    for (let i = 0; i < n; i++) { const v = waves[i]; Y += v.a * s * Math.cos(v.k * (v.x * x0 + v.z * z0) - v.w * t + v.phase); } return level + Y;
  };
  W.normalAt = (x, z, t) => W.at(x, z, t).n;
  // Where the speck at rest at (x0, z0) is at t, without looking for anything: what the shader works out at each corner of its mesh, for the test that holds the two to each other
  W.speck = (x0, z0, t, n = MOST, s = 1) => { const q = speck(x0, z0, t, n, s, {}); return [x0 + q.dx, level + q.y, z0 + q.dz]; };
  if (isOpen(w)) openSea(W, w, { Hs, level, depthAt });
  // The numbers as the shader is given them: two rows of four a wave. A: the wave's number times its direction (x, z), where in its cycle it is now, how high.
  // B: its direction (x, z), how far it draws sideways, its length.
  W.write = (t, A, B, n = MOST) => { for (let i = 0; i < n; i++) { const v = waves[i], ph = (v.phase - v.w * t) % TAU; A[i].set(v.k * v.x, v.k * v.z, ph, v.a); B[i].set(v.x, v.z, v.d, v.length); } };
  return W;
}

// The same questions, answered by a sea that the wind has raised (ocean.js): everything that floats, and the picture, ask W and need not know which it is.
// (The table stays where it was, for whoever reads from it how long and how high the sea's waves are on the whole.)
function openSea(W, w, { Hs, level, depthAt }) {
  const O = W.ocean = createOcean(w), H = O.height, deepFrom = 0.9 + 1.4 * H, shoal = (depth) => 0.2 + 0.8 * sm(0.1, deepFrom, depth), to = [0, 0, 0], q = {};
  Object.assign(W, { height: H, still: O.still, crest: H * 0.95, raise: O.raise, fold: O.fold, deepFrom, shoal, wind: windOf(Hs) });
  const find = (x, z, t, s, near) => { let x0 = x, z0 = z, i = 0; if (near && near.length) { x0 -= near[0]; z0 -= near[1]; i = 3; } for (; i < 4; i++) { O.moved(x0, z0, t, to); x0 = x - to[0] * s; z0 = z - to[2] * s; } if (near) { near[0] = x - x0; near[1] = z - z0; } return [x0, z0]; };
  W.at = (x, z, t, out = {}, n = SWELL, near = null) => {
    const s = depthAt ? shoal(depthAt(x, z)) : 1, [x0, z0] = find(x, z, t, s, near); O.at(x0, z0, t, q);
    const ax = 1 - q.xx * s, az = -q.xz * s, bz = 1 - q.zz * s, yx = q.yx * s, yz = q.yz * s, ny = Math.max(bz * ax - az * az, 0.08), nx = az * yz - bz * yx, nz = az * yx - ax * yz, l = Math.hypot(nx, ny, nz);
    out.y = level + q.y * s + O.raise * s * s; const on = out.n ||= [0, 1, 0], ov = out.v ||= [0, 0, 0]; on[0] = nx / l; on[1] = ny / l; on[2] = nz / l; ov[0] = q.vx * s; ov[1] = q.vy * s; ov[2] = q.vz * s; if (W.current) { const c = W.current(x, z); out.v[0] += c[0]; out.v[2] += c[1]; } out.fold = O.fold > 0 ? (q.xx + q.zz) / O.fold : 0; return out;
  };
  W.heightAt = (x, z, t) => { if (O.still) return level; const s = depthAt ? shoal(depthAt(x, z)) : 1, [x0, z0] = find(x, z, t, s, null); O.moved(x0, z0, t, to); return level + to[1] * s + O.raise * s * s; };
  W.normalAt = (x, z, t) => W.at(x, z, t).n;
  W.speck = (x0, z0, t, n, s = 1) => { O.moved(x0, z0, t, to); return [x0 + to[0] * s, level + to[1] * s + O.raise * s * s, z0 + to[2] * s]; };
}

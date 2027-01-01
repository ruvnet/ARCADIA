// Moves: a stretch of filmed movement (moves-data.js) that a figure can be asked to do, laid over whatever it was doing.
// Knows nothing of a renderer or of the game; what a blow does to anybody is the game's business (play/fight.js).
//
//   const m = createMover();  m.play('hook');  m.step(dt) -> { x, z } how far the hips went, in the figure's own frame (z: the way it faces)
//   m.lay(pose)       turns the bones of a pose (rig.js createPose) towards the move, by how far the move has been let in
//   m.on, m.name, m.u (0..1 through it), m.hits -> the blows whose moment has just come: [{ limb, high, power }]
import { BONES, FPS, CLIPS } from './moves-data.js';
import { BONE } from './rig.js';
import { RISE_KEYS, RISES } from './rise.js';

const NB = BONES.length, AT = BONES.map((b) => BONE[b]), LOWER = BONES.map((b) => /^(hips|upperLeg|lowerLeg|foot)/.test(b));

// ---- what nobody was filmed doing: taking a blow, and going down. Keyed by hand, in degrees about each joint's own axes (x: a nod or a
// fold forward, y: a turn, z: a lean to the side), eased from one key to the next. at: frames, thirty a second. hips: metres from rest.
const GUARD = { hips: [6, 26, 0], spine: [6, 6, 0], chest: [4, 6, 0], head: [0, -26, 0], upperArmR: [-46, 0, 14], forearmR: [-104, 0, 0], upperArmL: [-34, 0, -10], forearmL: [-118, 0, 0], upperLegR: [-26, 0, 6], lowerLegR: [28, 0, 0], footR: [-4, 0, 0], upperLegL: [14, 0, -8], lowerLegL: [26, 0, 0], footL: [-34, 0, 0], at: [0, -0.05, 0] };
const KEYED = {
  flinch: [[0, {}], [3, { spine: [-14, 10, 0], chest: [-16, 14, 0], head: [-30, 6, 0], upperArmR: [-18, 0, 34], upperArmL: [-10, 0, -34], at: [0, -0.03, -0.07] }], [7, { spine: [-6, 4, 0], chest: [-8, 4, 0], head: [-10, -10, 0], upperArmR: [-30, 0, 24], at: [0, -0.06, -0.12] }], [14, {}]],
  reel: [[0, {}], [3, { spine: [-20, 26, 0], chest: [-20, 30, 6], head: [-34, 30, 10], upperArmR: [-4, 0, 58], forearmR: [-60, 0, 0], upperArmL: [14, 0, -52], forearmL: [-50, 0, 0], at: [0, -0.04, -0.12] }], [9, { hips: [-10, 50, 0], spine: [-10, 20, 0], chest: [-6, 18, 0], head: [-6, 0, 0], upperArmR: [-10, 0, 44], upperArmL: [6, 0, -40], upperLegL: [30, 0, -10], lowerLegL: [46, 0, 0], at: [0, -0.09, -0.42] }], [18, { at: [0, -0.1, -0.5] }], [24, { at: [0, -0.05, -0.5] }]],
  fall: [[0, {}], [4, { hips: [-12, 20, 0], spine: [-16, 10, 0], chest: [-18, 10, 0], head: [-26, 0, 0], upperArmR: [-20, 0, 62], forearmR: [-50, 0, 0], upperArmL: [-14, 0, -62], forearmL: [-46, 0, 0], at: [0, -0.06, -0.12] }],
    [10, { hips: [-46, 12, 0], spine: [6, 4, 0], chest: [10, 0, 0], head: [24, 0, 0], upperArmR: [-60, 0, 56], forearmR: [-40, 0, 0], upperArmL: [-54, 0, -56], forearmL: [-40, 0, 0], upperLegR: [-66, 0, 8], lowerLegR: [62, 0, 0], footR: [0, 0, 0], upperLegL: [-52, 0, -8], lowerLegL: [70, 0, 0], footL: [0, 0, 0], at: [0, -0.5, -0.42] }],
    [15, { hips: [-86, 8, 0], spine: [4, 0, 0], chest: [4, 0, 0], head: [16, 0, 0], upperArmR: [-20, 0, 70], forearmR: [-30, 0, 0], upperArmL: [-16, 0, -66], forearmL: [-34, 0, 0], upperLegR: [-42, 0, 12], lowerLegR: [58, 0, 0], footR: [18, 0, 0], upperLegL: [-26, 0, -8], lowerLegL: [44, 0, 0], footL: [22, 0, 0], at: [0, -0.745, -0.62] }],
    [21, { hips: [-90, 6, 0], spine: [2, 0, 0], chest: [0, 0, 0], head: [2, 18, 0], upperArmR: [-4, 0, 74], forearmR: [-24, 0, 0], upperArmL: [-2, 0, -58], forearmL: [-40, 0, 0], upperLegR: [-30, 0, 14], lowerLegR: [52, 0, 0], footR: [26, 0, 0], upperLegL: [-4, 0, -9], lowerLegL: [8, 0, 0], footL: [34, 0, 0], at: [0, -0.755, -0.64] }], [24, { hips: [-90, 6, 0], spine: [2, 0, 0], chest: [0, 0, 0], head: [2, 24, 0], upperArmR: [0, 0, 74], forearmR: [-20, 0, 0], upperArmL: [2, 0, -56], forearmL: [-40, 0, 0], upperLegR: [-28, 0, 15], lowerLegR: [50, 0, 0], footR: [28, 0, 0], upperLegL: [-2, 0, -9], lowerLegL: [4, 0, 0], footL: [36, 0, 0], at: [0, -0.758, -0.64] }]],
};
Object.assign(KEYED, RISE_KEYS);      // (getting up again: rise.js)
function keyed(k) {      // -> the same shape as a filmed clip
  const keys = KEYED[k], n = keys[keys.length - 1][0] + 1, q = new Float32Array(n * NB * 4), m = [], R = Math.PI / 360, turn = (e) => { const [x, y, z] = e, sx = Math.sin(x * R), cx = Math.cos(x * R), sy = Math.sin(y * R), cy = Math.cos(y * R), sz = Math.sin(z * R), cz = Math.cos(z * R);      // x, then y, then z, each about the bone's own axes
    const a = [sx * cy, cx * sy, sx * sy, cx * cy]; return [a[0] * cz + a[1] * sz, a[1] * cz - a[0] * sz, a[2] * cz + a[3] * sz, a[3] * cz - a[2] * sz]; };
  for (let f = 0; f < n; f++) {
    let i = 0; while (i + 2 < keys.length && keys[i + 1][0] <= f) i++; const [a, A] = keys[i], [b, B] = keys[i + 1], u = Math.max(0, Math.min(1, (f - a) / (b - a))), w = u * u * (3 - 2 * u);
    BONES.forEach((name, j) => { const x = A[name] || GUARD[name] || [0, 0, 0], y = B[name] || GUARD[name] || [0, 0, 0]; q.set(turn([0, 1, 2].map((c) => x[c] + (y[c] - x[c]) * w)), (f * NB + j) * 4); });
    const x = A.at || GUARD.at, y = B.at || GUARD.at; for (let c = 0; c < 3; c++) m.push((x[c] + (y[c] - x[c]) * w) * 1000);
  }
  return { n, q, m, down: null };
}

const DATA = {};
function clip(k) {
  if (DATA[k]) return DATA[k]; if (KEYED[k]) return (DATA[k] = keyed(k)); const c = CLIPS[k], bin = atob(c.q), n = bin.length / 2, q = new Float32Array(n);
  for (let i = 0; i < n; i++) { let v = bin.charCodeAt(i * 2) | (bin.charCodeAt(i * 2 + 1) << 8); if (v > 32767) v -= 65536; q[i] = v / 32767; }
  return (DATA[k] = { n: c.n, q, m: c.m, down: c.down });
}

// from, to: frames of the clip. hits: { at (frame), limb, high: 'high' | 'body' | 'low', power, reach (m from the hips) }
// hold: the last frame is stood in until something else is asked for. next: the frame from which the next blow of a combination may cut in.
// fist: how far the hands are closed, on a figure whose hands can close (all the way, unless it is said).
// limb names are the skeleton's: R is the side at +x, which is the person's own left.
export const MOVES = {
  guard:    { name: 'Guard', clip: 'd', from: 0, to: 9, loop: true, rate: 0.35 },
  hook:     { name: 'Lead hook', clip: 'd', from: 9, to: 24, hits: [{ at: 17, limb: 'handR', high: 'high', power: 1, reach: 1.15 }], next: 20 },
  duck:     { name: 'Duck', clip: 'd', from: 20, to: 43, low: [25, 36] },
  overhand: { name: 'Overhand', clip: 'd', from: 41, to: 70, hits: [{ at: 53, limb: 'handL', high: 'high', power: 2, reach: 1.3 }], next: 60 },
  block:    { name: 'High block', clip: 'c', from: 0, to: 18, fist: 0.6, guard: [3, 14] },
  flying:   { name: 'Flying kick', clip: 'c', from: 18, to: 64, hits: [{ at: 35, limb: 'footR', high: 'high', power: 3, reach: 1.7 }] },
  crescent: { name: 'Crescent kick', clip: 'b', from: 20, to: 44, hits: [{ at: 36, limb: 'footR', high: 'high', power: 2, reach: 1.45 }], next: 41 },
  spin:     { name: 'Turning kicks', clip: 'b', from: 20, to: 75, hits: [{ at: 36, limb: 'footR', high: 'high', power: 1, reach: 1.45 }, { at: 55, limb: 'footL', high: 'high', power: 3, reach: 1.65 }] },
  leap:     { name: 'Tuck jump', clip: 'a', from: 21, to: 68, fist: 0.7 },
  flinch:   { name: 'Takes a blow', clip: 'flinch', from: 0, to: 14, taken: true, fist: 0.7 },
  reel:     { name: 'Takes a hard blow', clip: 'reel', from: 0, to: 24, taken: true, fist: 0.5 },
  fall:     { name: 'Goes down', clip: 'fall', from: 0, to: 24, taken: true, hold: true, fist: 0.2 },
  ...RISES,
};
export const FILMED = Object.keys(MOVES).filter((k) => !MOVES[k].taken);
export const secondsOf = (name) => { const M = MOVES[name]; return M ? (M.to - M.from) / FPS / (M.rate || 1) : 0; };

const slerp = (o, i, bx, by, bz, bw, t) => {      // the pose's quaternion at i, turned towards b by t
  let ax = o[i], ay = o[i + 1], az = o[i + 2], aw = o[i + 3], d = ax * bx + ay * by + az * bz + aw * bw; if (d < 0) { d = -d; bx = -bx; by = -by; bz = -bz; bw = -bw; }
  let s0 = 1 - t, s1 = t; if (d < 0.9995) { const th = Math.acos(d), s = Math.sin(th); s0 = Math.sin((1 - t) * th) / s; s1 = Math.sin(t * th) / s; }
  ax = ax * s0 + bx * s1; ay = ay * s0 + by * s1; az = az * s0 + bz * s1; aw = aw * s0 + bw * s1; const l = 1 / Math.hypot(ax, ay, az, aw); o[i] = ax * l; o[i + 1] = ay * l; o[i + 2] = az * l; o[i + 3] = aw * l;
};
// one frame of a clip (a fractional one), as quaternions in `out` (17 of them) and the hips' place in out.m
export function sample(k, f, out = { q: new Float32Array(NB * 4), m: [0, 0, 0] }) {
  const c = clip(k), g = Math.max(0, Math.min(c.n - 1.0001, f)), i = Math.floor(g), t = g - i, a = i * NB * 4, b = Math.min(c.n - 1, i + 1) * NB * 4, j = Math.min(c.n - 1, i + 1);
  for (let n = 0; n < NB * 4; n++) out.q[n] = c.q[a + n]; for (let n = 0; n < NB; n++) slerp(out.q, n * 4, c.q[b + n * 4], c.q[b + n * 4 + 1], c.q[b + n * 4 + 2], c.q[b + n * 4 + 3], t);
  for (let n = 0; n < 3; n++) out.m[n] = (c.m[i * 3 + n] * (1 - t) + c.m[j * 3 + n] * t) / 1000; return out;
}

export function createMover(o = {}) {
  const A = { q: new Float32Array(NB * 4), m: [0, 0, 0] }, F = { q: new Float32Array(NB * 4), y: 0 }, IN = o.fadeIn ?? 0.1, OUT = o.fadeOut ?? 0.18;
  // legs: how much of the move the hips and legs take (1: all of it; somebody who walks with their guard up keeps their own legs)
  const S = { on: false, name: '', u: 0, w: 0, t: 0, hits: [], legs: 1, rate: 1, done: false, count: 0 }; let M = null, px = 0, pz = 0, cross = 1, was = 0, held = 0;
  const frameOf = () => { const len = M.to - M.from, f = S.t * FPS * (M.rate || 1) * S.rate; return M.loop ? M.from + (len - Math.abs((f % (len * 2)) - len)) : M.from + Math.min(len, f); };      // (a stance is rocked there and back: its two ends need not meet)
  S.play = (name, opts = {}) => {
    const next = MOVES[name]; if (!next) return false;
    if (S.w > 0.02) { F.q.set(A.q); F.y = A.m[1]; cross = 0; } else cross = 1;      // from the middle of another move: that one is let go of as this one comes in
    M = next; S.name = name; S.t = 0; S.on = true; S.done = false; S.rate = opts.rate || 1; S.count++; was = M.from - 1; sample(M.clip, M.from, A); px = A.m[0]; pz = A.m[2]; S.hits = []; return true;
  };
  S.stop = () => { S.on = false; };
  S.hold = (seconds) => { held = Math.max(held, seconds); };      // the moment a blow lands is held, for both: it is what makes it look as if it landed
  S.step = (dt) => {
    if (held > 0) { held -= dt; S.hits.length = 0; return { x: 0, z: 0 }; }
    S.hits.length = 0; const go = { x: 0, z: 0 };
    if (S.on) S.w = Math.min(1, S.w + dt / IN); else S.w = Math.max(0, S.w - dt / OUT);
    cross = Math.min(1, cross + dt / IN); if (!M || (!S.on && S.w <= 0)) return go;
    if (S.on && !M.loop) S.legs = Math.min(1, S.legs + dt * 8);      // a whole move has the legs too, even if it caught somebody in mid-stride
    S.t += dt; const f = frameOf(); sample(M.clip, f, A); S.u = (f - M.from) / (M.to - M.from);
    if (!M.loop) { go.x = A.m[0] - px; go.z = A.m[2] - pz; } px = A.m[0]; pz = A.m[2];
    if (M.hits) for (const h of M.hits) if (h.at > was && h.at <= f) S.hits.push(h); was = f;
    if (!M.loop && f >= M.to && !S.done) { S.done = true; if (!M.hold) S.on = false; }
    return go;
  };
  Object.defineProperty(S, 'fist', { get: () => (S.on && M ? M.fist ?? 1 : 0.3) });      // how far the hands should be closed now
  S.busy = () => !!(S.on && M && !M.loop); S.ripe = () => !!(S.on && M?.next && frameOf() >= M.next);      // ripe: far enough through for the next blow
  S.due = () => { if (!S.on || !M?.hits) return Infinity; const f = frameOf(); for (const h of M.hits) if (h.at > f) return (h.at - f) / FPS / ((M.rate || 1) * S.rate); return Infinity; };      // seconds until its next blow lands
  S.low = () => !!(S.on && M?.low && frameOf() >= M.low[0] && frameOf() <= M.low[1]); S.guarding = () => !!(S.on && M?.guard && frameOf() >= M.guard[0] && frameOf() <= M.guard[1]);
  // k: how tall the figure's hips stand against the skeleton the moves were made on
  S.lay = (pose, k = 1) => {
    if (S.w <= 0 || !M) return; const w = S.w * S.w * (3 - 2 * S.w), q = pose.quat;
    for (let n = 0; n < NB; n++) { const i = n * 4, wn = LOWER[n] ? w * S.legs : w; let x = A.q[i], y = A.q[i + 1], z = A.q[i + 2], v = A.q[i + 3]; if (cross < 1) { const T = [F.q[i], F.q[i + 1], F.q[i + 2], F.q[i + 3]]; slerp(T, 0, x, y, z, v, cross); [x, y, z, v] = T; } slerp(q, AT[n] * 4, x, y, z, v, wn); }
    const y = cross < 1 ? F.y + (A.m[1] - F.y) * cross : A.m[1]; const wl = w * S.legs; pose.move[0] *= 1 - wl; pose.move[1] += (y * k - pose.move[1]) * wl; pose.move[2] *= 1 - wl;
  };
  return S;
}

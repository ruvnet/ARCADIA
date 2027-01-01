// A person who has let go: which sixteen parts of the common skeleton (rig.js) fall, how heavy each is, how far each joint gives, and how a
// pose becomes places for those parts and their places a pose again. Nothing here knows of a physics: jolt/ragdoll.js makes the parts fall.
//
// Every bone stands upright at rest, along the figure's own axes (x to its R side, y up, z the way it faces). So a joint is told of in those:
//   along: which way the limb goes from it      middle: the middle of all the ways it can point      bend: how far to either side of that it
//   goes when it turns about `hinge` (degrees)      side: how far across that      twist: how far it turns about its own length, each way
import { BONE } from './rig.js';

const R = Math.PI / 180, UP = [0, 1, 0], DOWN = [0, -1, 0], X = [1, 0, 0];
const about = (v, deg) => { const a = deg * R, c = Math.cos(a), s = Math.sin(a); return [v[0], v[1] * c - v[2] * s, v[1] * s + v[2] * c]; };      // turned about x
const unit = (v) => { const l = Math.hypot(...v); return v.map((n) => n / l); };
// share: of the body's weight (after de Leva's measurements of 1996, the hands and feet a little heavier than they are: a light thing on the end
// of a heavy one shakes). grip: how strong the muscles of its joint are, in newton metres. shape: a box { half } or a capsule { r, to }, from the joint on
export const PARTS = [
  { bone: 'hips', share: 0.13, box: [0.145, 0.085, 0.092], at: [0, 0.01, -0.005] },
  { bone: 'spine', on: 'hips', share: 0.14, box: [0.125, 0.095, 0.085], at: [0, 0.145, 0], along: UP, middle: about(UP, 14), hinge: X, bend: 36, side: 20, twist: 24, grip: 130 },
  { bone: 'chest', on: 'spine', share: 0.179, box: [0.155, 0.125, 0.098], at: [0, 0.125, 0], along: UP, middle: about(UP, 8), hinge: X, bend: 24, side: 16, twist: 26, grip: 110 },
  { bone: 'head', on: 'chest', share: 0.075, ball: 0.105, long: 0.05, at: [0, 0.165, 0.012], along: UP, middle: about(UP, 4), hinge: X, bend: 46, side: 34, twist: 62, grip: 22 },
  ...['L', 'R'].flatMap((s) => { const o = s === 'R' ? 1 : -1; return [
    { bone: 'upperArm' + s, on: 'chest', share: 0.029, limb: 'forearm' + s, r: 0.05, along: DOWN, middle: unit([o * 0.62, -0.5, 0.6]), hinge: X, bend: 92, side: 92, twist: 62, grip: 42 },
    { bone: 'forearm' + s, on: 'upperArm' + s, share: 0.018, limb: 'hand' + s, r: 0.042, along: DOWN, middle: about(DOWN, -70), hinge: X, bend: 73, side: 6, twist: 45, grip: 28 },
    { bone: 'hand' + s, on: 'forearm' + s, share: 0.009, r: 0.034, reach: 0.105, along: DOWN, middle: DOWN, hinge: X, bend: 48, side: 24, twist: 12, grip: 6 },
    { bone: 'upperLeg' + s, on: 'hips', share: 0.118, limb: 'lowerLeg' + s, r: 0.074, along: DOWN, middle: about([o * 0.14, -1, 0], -46), hinge: X, bend: 68, side: 34, twist: 28, grip: 120 },
    { bone: 'lowerLeg' + s, on: 'upperLeg' + s, share: 0.047, limb: 'foot' + s, r: 0.055, along: DOWN, middle: about(DOWN, 68), hinge: X, bend: 71, side: 5, twist: 8, grip: 90 },
    { bone: 'foot' + s, on: 'lowerLeg' + s, share: 0.017, box: [0.043, 0.034, 0.118], at: [0, -0.042, 0.052], along: DOWN, middle: about(DOWN, 12), hinge: X, bend: 30, side: 12, twist: 10, grip: 26 },
  ]; }),
];
export const ORDER = Object.fromEntries(PARTS.map((p, i) => [p.bone, i]));
// pairs that overlap where they meet, over and above each part and the one it hangs from
export const NEAR = [['hips', 'chest'], ['spine', 'head'], ['upperLegL', 'upperLegR'], ['spine', 'upperLegL'], ['spine', 'upperLegR'], ['head', 'upperArmL'], ['head', 'upperArmR'], ['spine', 'upperArmL'], ['spine', 'upperArmR'], ['upperArmL', 'handL'], ['upperArmR', 'handR'], ['upperLegL', 'footL'], ['upperLegR', 'footR'], ['hips', 'lowerLegL'], ['hips', 'lowerLegR']];

export const mul = (a, b) => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
export const turn = (q, v) => { const [x, y, z, w] = q, tx = 2 * (y * v[2] - z * v[1]), ty = 2 * (z * v[0] - x * v[2]), tz = 2 * (x * v[1] - y * v[0]); return [v[0] + w * tx + y * tz - z * ty, v[1] + w * ty + z * tx - x * tz, v[2] + w * tz + x * ty - y * tx]; };
export const back = (q) => [-q[0], -q[1], -q[2], q[3]];
export const yawed = (a) => [0, Math.sin(a / 2), 0, Math.cos(a / 2)];

// where each part is while the figure stands at `pos`, facing `yaw`, in `pose` (rig.js createPose) -> [{ pos, quat }] in the order of PARTS. tall: the size it is drawn at
export function partsAt(rig, pose, pos, yaw, tall = 1) {
  const B = rig.bones, P = [], Q = [], q = pose.quat; P[0] = pos.slice(); Q[0] = yawed(yaw);
  for (let i = 1; i <= BONE.footR; i++) { const p = B[i].parent, d = [0, 1, 2].map((k) => (B[i].pos[k] - B[p].pos[k] + (i === BONE.hips ? pose.move[k] : 0)) * tall), t = turn(Q[p], d); P[i] = [P[p][0] + t[0], P[p][1] + t[1], P[p][2] + t[2]]; Q[i] = mul(Q[p], [q[i * 4], q[i * 4 + 1], q[i * 4 + 2], q[i * 4 + 3]]); }
  return PARTS.map((p) => ({ pos: P[BONE[p.bone]], quat: Q[BONE[p.bone]] }));
}
// and back: hips: where the hip joint is; quats: the turn of each part in the world -> the pose of a figure that stands at `pos` facing `yaw`
export function poseOf(rig, hips, quats, pos, yaw, tall, out) {
  const y = back(yawed(yaw)), d = turn(y, [hips[0] - pos[0], hips[1] - pos[1], hips[2] - pos[2]]), rest = rig.bones[BONE.hips].pos; for (let k = 0; k < 3; k++) out.move[k] = d[k] / tall - rest[k];
  for (let i = 0; i < PARTS.length; i++) { const p = PARTS[i], q = mul(p.on ? back(quats[ORDER[p.on]]) : y, quats[i]); out.quat.set(q, BONE[p.bone] * 4); }
  const n = BONE.neck * 4; out.quat[n] = out.quat[n + 1] = out.quat[n + 2] = 0; out.quat[n + 3] = 1; return out;      // (the neck goes with the head)
}
// How somebody lies: which way they would face if they stood up from there, and whether they are on their back.
export function lying(quats) {
  const hips = quats[ORDER.hips], chest = quats[ORDER.chest], up = turn(chest, UP), f = turn(chest, [0, 0, 1]), h = turn(hips, UP), a = [up[0] + h[0], up[2] + h[2]], onBack = f[1] > 0;
  const flat = Math.hypot(a[0], a[1]); if (flat < 0.35) { const z = turn(hips, [0, 0, 1]); return { onBack: false, sat: true, yaw: Math.atan2(z[0], z[2]) }; }      // (still upright, more or less: sitting against something)
  const s = onBack ? -1 : 1; return { onBack, sat: false, yaw: Math.atan2(a[0] * s, a[1] * s) };
}

// Getting up is a move keyed for a flat floor and one build of body, blended from however they lay: on the way a foot or a hand would pass through
// the floor. Whichever end is under it is set down on it: knee or elbow bends to suit, and if that takes the joint itself under, the limb is turned
// about the line from its root to its end until the joint is clear, outward if that is not much farther. The end keeps the way it points.
//   floor: how high the floor is under each end, against the ground they stand on      seen(i, x, z): where each end is, in the figure's own frame
//   mind: [{ way, w }] a limb: which way round its joint went and how far, kept from call to call, dt seconds apart, so that nothing jumps
const LIMBS = ['upperLegL lowerLegL footL', 'upperLegR lowerLegR footR', 'upperArmL forearmL handL', 'upperArmR forearmR handR'].map((l) => l.split(' ').map((n) => BONE[n])), TRUNK = PARTS.slice(0, 4), TAU = Math.PI * 2;
const SOLE = [-0.55, 0.55].flatMap((x) => [-0.976, -0.1].flatMap((y) => [[x, y, -0.84], [x, y, 2.18]]));      // the corners of a foot from the ankle, in heights of the ankle
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const from = (a, b) => { const c = cross(a, b), w = 1 + dot(a, b); if (w < 1e-4) return [1, 0, 0, 0]; const l = 1 / Math.hypot(c[0], c[1], c[2], w); return [c[0] * l, c[1] * l, c[2] * l, w * l]; };      // the shortest turn that takes direction a to b
export function clear(rig, pose, floor = [0, 0, 0, 0], seen, mind, dt = 1 / 60) {
  const B = rig.bones, q = pose.quat, P = [[0, 0, 0]], Q = [[0, 0, 0, 1]], ankle = B[BONE.footR].pos[1], size = ankle / 0.0784; let most = 0, up = 0;
  for (let i = 1; i <= BONE.footR; i++) { const p = B[i].parent, a = B[i].pos, b = B[p].pos, m = i === BONE.hips ? pose.move : null; P[i] = add(P[p], turn(Q[p], [a[0] - b[0] + (m ? m[0] : 0), a[1] - b[1] + (m ? m[1] : 0), a[2] - b[2] + (m ? m[2] : 0)])); Q[i] = mul(Q[p], [q[i * 4], q[i * 4 + 1], q[i * 4 + 2], q[i * 4 + 3]]); }
  // the trunk first: all of them is lifted by as much as it is under
  for (const p of TRUNK) { const n = BONE[p.bone], o = P[n][1] + turn(Q[n], p.at)[1] * size, half = p.ball || [0, 1, 2].reduce((r, k) => r + Math.abs(turn(Q[n], [0, 1, 2].map((j) => (j === k ? p.box[k] : 0)))[1]), 0); up = Math.max(up, half * size - o); }
  if (up > 0) { pose.move[1] += up; for (const p of P) p[1] += up; }
  LIMBS.forEach(([u, l, e], i) => {
    const leg = i < 2, A = P[u], K = P[l], C = P[e], f = floor[i], r = (leg ? 0.055 : 0.043) * size, low = leg ? Math.min(...SOLE.map((v) => C[1] + turn(Q[e], v)[1] * ankle)) : Math.min(C[1], C[1] + turn(Q[e], [0, -0.09, 0])[1]) - 0.032 * size, need = Math.max(0, f - low), S = mind?.[i] || { way: 0, w: 0 }; seen?.(i, C[0], C[2]);
    if (!need && K[1] - r >= f && Math.abs(S.w) < 0.01) { S.way = S.w = 0; return; } most = Math.max(most, need);
    const t = add(K, A, -1), s = add(C, K, -1), l1 = Math.hypot(...t), l2 = Math.hypot(...s), to = add([C[0], C[1] + need, C[2]], A, -1), far = Math.hypot(...to) || 1, d = Math.max(Math.abs(l1 - l2) + 0.09, Math.min(l1 + l2 - 1e-4, far)), n = to.map((v) => v / far), a = (l1 * l1 - l2 * l2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, l1 * l1 - a * a)), M = add(A, n, a);
    // the joint goes round a ring about that line: from where it is now (or, in a straight limb, the way it bends) as far as it has to. The ring is clear for `c` to either side of its top
    let k = add(t, n, -dot(t, n)); k = add(k, turn(Q[u], [0, 0, (leg ? 1 : -1) * Math.max(0.03, 0.13 - Math.hypot(...k))])); k = unit(add(k, n, -dot(k, n))); const v = cross(n, k), R1 = h * Math.hypot(k[1], v[1]), lack = f + r - M[1], on = (w) => add(add(M, k, h * Math.cos(w)), v, h * Math.sin(w)); let w = 0;
    if (h * k[1] < lack) {
      const top = (Math.atan2(v[1], k[1]) + TAU) % TAU, c = lack >= R1 ? 0 : Math.acos(Math.max(-1, lack / R1)), one = top - c, other = top - TAU + c, out = (on(one)[0] - on(other)[0]) * (i % 2 ? 1 : -1);
      if (!S.way) S.way = one > -other + 1.7 ? -1 : -other > one + 1.7 ? 1 : out > 0 ? 1 : -1; else if (one - other < 1.2 && Math.abs(out) > 0.02) S.way = out > 0 ? 1 : -1;      // (while the part of the ring that is under is short, it may still change its mind)
      w = S.way > 0 ? one : other;
    }
    if (mind) { const step = 16 * dt; w = S.w += Math.max(-step, Math.min(step, w - S.w)); }
    const J = on(w), end = add(A, n, d), Qu = mul(from(t.map((x) => x / l1), unit(add(J, A, -1))), Q[u]), Ql = mul(from(s.map((x) => x / l2), unit(add(end, J, -1))), Q[l]);
    q.set(mul(back(Q[B[u].parent]), Qu), u * 4); q.set(mul(back(Qu), Ql), l * 4); q.set(mul(back(Ql), Q[e]), e * 4);
  });
  return Math.max(most, up);      // how far under the worst of them would have been
}

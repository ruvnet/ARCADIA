// Arms that keep out of what their owner is made of. The moves were filmed on a person, whose arms pass close before the chest; a wardrobe's would go
// through its own door. keep: { x: half as wide as the trunk, z: [back, front], y: [low, high] }, in metres, as the skeleton stands at rest. An elbow that lands
// inside is brought out by turning the upper arm about the shoulder, then a hand by turning the forearm about the elbow, each by the shortest way.
// legs: a robe to the ground opens only so far: the thighs are never further apart than so many degrees, and of the two the one that is lifted gives way (a high kick becomes a low one).
import { BONE } from './rig.js';

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul = (a, b) => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]], back = (q) => [-q[0], -q[1], -q[2], q[3]];
const turn = (q, v) => { const [x, y, z, w] = q, tx = 2 * (y * v[2] - z * v[1]), ty = 2 * (z * v[0] - x * v[2]), tz = 2 * (x * v[1] - y * v[0]); return [v[0] + w * tx + y * tz - z * ty, v[1] + w * ty + z * tx - x * tz, v[2] + w * tz + x * ty - y * tx]; };
const least = (a, b) => { const la = Math.hypot(...a) || 1, lb = Math.hypot(...b) || 1, d = (a[0] * b[0] + a[1] * b[1] + a[2] * b[2]) / la / lb, q = [(a[1] * b[2] - a[2] * b[1]) / la / lb, (a[2] * b[0] - a[0] * b[2]) / la / lb, (a[0] * b[1] - a[1] * b[0]) / la / lb, 1 + Math.max(-0.999, d)], l = Math.hypot(...q); return q.map((v) => v / l); };
// where p has to go to be r clear of the box: straight to the front, to its own side or behind, whichever is nearest; null if it is clear
function clear(p, k, r, g) { const w = k.x + r, f = k.z[1] + r, b = k.z[0] - r; if (p[0] * g > w || p[0] * g < -w || p[2] > f || p[2] < b || p[1] < k.y[0] - r || p[1] > k.y[1] + r) return null; const out = [[f - p[2], [p[0], p[1], f]], [w - p[0] * g, [w * g, p[1], p[2]]], [p[2] - b + 0.1, [p[0], p[1], b]]]; return out.reduce((m, q) => (q[0] < m[0] ? q : m))[1]; }

// rig: with .keep; pose: rig.js createPose, changed where it has to be
export function keepOut(rig, pose) {
  const k = rig.keep, q = pose.quat, J = rig.joints, get = (n) => { const i = BONE[n] * 4; return [q[i], q[i + 1], q[i + 2], q[i + 3]]; }, put = (n, v) => q.set(v, BONE[n] * 4);
  if (k.legs) { const DOWN = [0, -1, 0], R = get('upperLegR'), L = get('upperLegL'), a = turn(R, DOWN), b = turn(L, DOWN), dot = a[0] * b[0] + a[1] * b[1] + a[2] * b[2], open = Math.acos(Math.max(-1, Math.min(1, dot))), most = k.legs * Math.PI / 180;
    if (open > most) { const up = a[1] > b[1], v = up ? a : b, w = up ? b : a, t = most / open, s0 = Math.sin((1 - t) * open) / Math.sin(open), s1 = Math.sin(t * open) / Math.sin(open), to = w.map((c, i) => c * s0 + v[i] * s1); put(up ? 'upperLegR' : 'upperLegL', mul(least(v, to), up ? R : L)); } }
  if (k.x == null) return;
  for (const [s, g] of [['R', 1], ['L', -1]]) {
    const S = J['upperArm' + s], u = sub(J['forearm' + s], S), v = sub(J['hand' + s], J['forearm' + s]); let U = get('upperArm' + s), F = get('forearm' + s), E = add(S, turn(U, u)), moved = false;
    for (let r = 0, to; r < 4 && (to = clear(E, k, k.arm ?? 0.05, g)); r++) { U = mul(least(sub(E, S), sub(to, S)), U); E = add(S, turn(U, u)); moved = true; }      // (an arm is as long as it is: turned towards a place it lands a little beside it, so it is asked again)
    if (moved) put('upperArm' + s, U); moved = false; for (let r = 0; r < 4; r++) { const UF = mul(U, F), W = add(E, turn(UF, v)), to = clear(W, k, k.hand ?? 0.1, g); if (!to) break; F = mul(back(U), mul(least(sub(W, E), sub(to, E)), UF)); moved = true; } if (moved) put('forearm' + s, F);
  }
}

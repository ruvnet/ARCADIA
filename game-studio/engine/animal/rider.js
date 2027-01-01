// Somebody on an animal's back: how the people's own skeleton (figure/rig.js) sits, holds the reins, rises and gives with the pace, and how
// it gets up there and down again. It is laid over a pose the way a walk is (figure/gait.js: g.lay), so everybody who can walk can ride.
//
//   const r = createRider(rig);                        rig: a person's skeleton
//   const at = r.step(dt, { steed: the animal's stride (stride.js), about: its marks, x, y, z, yaw, size, tall, up (0..1: 0 on the ground beside it, 1 in the saddle), dir: 1 | -1 })
//                                                      -> where the person's own frame stands: { x, y, z, yaw }
//   r.lay(pose)      r.hands -> where the two hands are, in the world (for the reins)
import { BONE } from '../figure/rig.js';
import { DEG, TAU, clamp, mix, ease, wrap, mul, inv, qx, qy, qz, turn, add, sub, scale, unit, cross, dot, len, lerp3, slerp, basis } from './turns.js';

export function createRider(rig) {
  const J = rig.joints, hx = Math.abs(J.upperLegR[0]), hip = J.hips[1], a = len(sub(J.upperLegR, J.lowerLegR)), b = len(sub(J.lowerLegR, J.footR)), ankle = J.footR[1], ua = len(sub(J.upperArmR, J.forearmR)), fa = len(sub(J.forearmR, J.handR));
  const Q = {}, move = [0, 0, 0], R = { hands: null, seat: 0 }; let lean = 0, rise = 0, sway = 0, brace = 0;
  // the frame a limb's piece has at rest, and the one it is to have: its own length down -y, its hinge along x
  const frame = (dir, hinge) => { const y = scale(unit(dir), -1); let x = sub(hinge, scale(y, dot(hinge, y))); x = unit(x); return basis(x, y, cross(x, y)); };
  const restArm = {}, restFore = {}; for (const n of ['L', 'R']) { restArm[n] = inv(frame(sub(J['forearm' + n], J['upperArm' + n]), [1, 0, 0])); restFore[n] = inv(frame(sub(J['hand' + n], J['forearm' + n]), [1, 0, 0])); }
  // two pieces from p to `to`, bent towards `pole`: the way each of them points
  function two(p, to, l1, l2, pole) { const d = sub(to, p), l = clamp(len(d), Math.abs(l1 - l2) + 0.02, (l1 + l2) * 0.9985), u = unit(d), t = dot(pole, u); let w = sub(pole, scale(u, t)); w = unit(w); const ca = clamp((l1 * l1 + l * l - l2 * l2) / (2 * l1 * l), -1, 1), sa = Math.sqrt(1 - ca * ca), up = add(scale(u, ca), scale(w, sa)), kn = scale(up, l1), low = unit(sub(scale(u, l), kn)); return [up, low, w]; }

  R.step = (dt, o) => {
    const kq = (r) => (dt > 0 ? 1 - Math.exp(-dt * r) : 1), S = o.steed, sad = S.saddle, big = o.size || 1, T = o.tall || 1, up = clamp(o.up ?? 1, 0, 1), c = Math.cos(o.yaw), s = Math.sin(o.yaw), out = (v) => [o.x + (v[0] * c + v[2] * s) * big, o.y + v[1] * big, o.z + (v[2] * c - v[0] * s) * big];
    // how it is sat: deep in a walk, rising in a trot once a stride, following in a canter, out of the saddle and forward in a gallop and over a jump
    const g = S.gait, w = S.go, air = S.legs.some((l) => l.air), fwd = air ? 40 : g === 'gallop' ? 38 : g === 'trot' ? 9 : g === 'canter' ? 5 : g === 'back' ? -2 : 1, beat = TAU * S.phase, post = g === 'trot' ? 0.095 * Math.max(0, Math.sin(beat + 0.5)) : g === 'canter' ? 0.025 * (0.5 + 0.5 * Math.sin(beat + 2.2)) : g === 'gallop' ? 0.13 : 0; lean += (fwd * (air ? 1 : w) - lean) * kq(air ? 9 : 4); rise += ((air ? 0.14 : post * w) - rise) * kq(g === 'trot' ? 26 : 9); sway += ((g === 'canter' ? 7 * Math.sin(beat + 0.6) : g === 'walk' ? 2.2 * Math.sin(beat * 2) : 0) * w - sway) * kq(12); brace += ((S.legs[2].slides ? 1 : 0) - brace) * kq(7);
    const pitch = Math.asin(clamp(2 * (sad.q[3] * sad.q[0] - sad.q[1] * sad.q[2]), -1, 1)), seat = out(add(sad.at, turn(sad.q, [0, 0.085 * T / big + rise, rise * 0.45]))), L = lean * DEG - pitch * 0.72 - brace * 14 * DEG;
    // ---- the way up: from beside its near shoulder, a foot in the stirrup, over its back and down into the saddle
    const e = ease(0, 1, up), beside = out([(0.62 + 0.05) / big * 1, 0, 0.05]), rootY = mix(beside[1], seat[1] - hip * T, ease(0.18, 0.72, up)) + Math.sin(Math.PI * ease(0.25, 1, up)) * 0.26, side = ease(0.35, 0.95, up), yaw = o.yaw + (1 - ease(0.45, 0.95, up)) * -1.25, P = [mix(beside[0], seat[0], side), rootY, mix(beside[2], seat[2], side)];
    const cy = Math.cos(yaw), sy = Math.sin(yaw), mine = (v) => { const dx = v[0] - P[0], dz = v[2] - P[2]; return [(dx * cy - dz * sy) / T, (v[1] - P[1]) / T, (dx * sy + dz * cy) / T]; }, rel = wrap(o.yaw - yaw), stoop = (1 - ease(0.7, 1, up)) * ease(0.05, 0.3, up) * 26 * DEG;
    const hipsQ = mul(slerp([0, 0, 0, 1], mul(mul(qy(rel), sad.q), inv(qy(rel))), e * 0.75), qx(L * 0.5 + stoop * 0.6 + sway * 0.4 * DEG * e)); Q.hips = hipsQ; move[0] = move[1] = move[2] = 0; const H = [0, hip, 0];
    Q.spine = qx(L * 0.28 + stoop * 0.3 - sway * 0.25 * DEG); Q.chest = qx(L * 0.22 + stoop * 0.2 - sway * 0.2 * DEG); Q.head = mul(qx(-L * 0.85 - stoop * 0.7 + 4 * DEG), qy(clamp(S.turnRate() * 0.22, -0.4, 0.4) * e)); const spineQ = mul(hipsQ, Q.spine), chestQ = mul(spineQ, Q.chest), chest = add(add(H, turn(hipsQ, sub(J.spine, J.hips))), turn(spineQ, sub(J.chest, J.spine)));
    // ---- legs: down along the flaps, knees in, heels down, feet in the irons
    const K = o.about.marks, iron = (sd) => { const m = K[sd > 0 ? 'ironL' : 'ironR'] || [sd * 0.35, 0.95, 0.38], q = sad.q, back = K.seat || [0, 1.57, 0.1]; return out(add(sad.at, turn(q, [m[0] - back[0], m[1] - back[1], m[2] - back[2] + (g === 'gallop' ? -0.03 : 0)]))); };
    for (const [n, sd] of [['R', 1], ['L', -1]]) {      // (the people's R is the side at +x: the horse's near side)
      const h0 = add(H, turn(hipsQ, [sd * hx, 0, 0])), st = mine(iron(sd)), foot0 = [st[0], st[1] + ankle * 1.0, st[2] - 0.075]; let to = foot0, face = rel + sd * 13 * DEG, pit = -9 * DEG;
      if (up < 1) {
        const ground = [sd * hx * 1.1, ankle, 0.02 * sd], gl = [ground[0], ground[1] - (P[1] - o.y) / T, ground[2]];
        if (sd > 0) { const k = ease(0.02, 0.2, up); to = lerp3(gl, foot0, k); to[1] += Math.sin(Math.PI * k) * 0.1; face = mix(sd * 7 * DEG, face, k); pit = mix(0, 12 * DEG, k) * (1 - ease(0.7, 1, up)) + pit * ease(0.7, 1, up); }      // the near foot goes into the stirrup first
        else { const k = ease(0.3, 0.92, up), croup = mine(out([0.05, 1.86, -0.62])); const q0 = [gl[0], Math.max(gl[1], -0.02 + ankle), gl[2]], m1 = lerp3(q0, croup, k), m2 = lerp3(croup, foot0, k); to = lerp3(m1, m2, k); face = mix(sd * 7 * DEG, face, k); pit = mix(25 * DEG * ease(0, 0.2, k), pit, k); }      // the off leg is swung over the croup
      }
      const knee = unit([Math.sin(rel) * 0.9 + sd * 0.42 * e * Math.cos(rel), 0.12, Math.cos(rel) * 0.9]), [t1, t2, pole] = two(h0, to, a, b, up > 0.6 ? knee : [sd * 0.1, 0, 1]);
      const ax = unit(cross(scale(t1, -1), pole)), qA = basis(ax, scale(t1, -1), cross(ax, scale(t1, -1))), qB = basis(ax, scale(t2, -1), cross(ax, scale(t2, -1))), qF = mul(qy(face), qx(pit)); Q['upperLeg' + n] = mul(inv(hipsQ), qA); Q['lowerLeg' + n] = mul(inv(qA), qB); Q['foot' + n] = mul(inv(qB), qF);
    }
    // ---- arms: a hand each side of the neck, low, giving with the horse's mouth; on the way up at the mane and the pommel
    R.hands = []; const nod = S.legs ? (g === 'gallop' || air ? 0.16 : 0.02) : 0;
    for (const [n, sd] of [['R', 1], ['L', -1]]) {
      const sh = add(chest, turn(chestQ, sub(J['upperArm' + n], J.chest))), hold = out(add(sad.at, turn(sad.q, [sd * 0.075, 0.30 - nod * 0.5, 0.36 + nod + lean * 0.002]))), grab = sd > 0 ? out(add(sad.at, turn(sad.q, [0.04, 0.22, 0.42]))) : out(add(sad.at, turn(sad.q, [0.10, 0.12, -0.12]))), rest = [sh[0] + sd * 0.05, sh[1] - ua - fa * 0.9, sh[2] + 0.05];
      const t = up >= 1 ? mine(hold) : lerp3(lerp3(rest, mine(grab), ease(0.03, 0.22, up)), mine(hold), ease(0.72, 1, up)), [d1, d2] = two(sh, t, ua, fa, unit([sd * 0.45, -0.75, -0.6])), hinge = scale(unit(cross(d1, d2)), -1), q1 = mul(frame(d1, hinge), restArm[n]), q2 = mul(frame(d2, hinge), restFore[n]);
      Q['upperArm' + n] = mul(inv(chestQ), q1); Q['forearm' + n] = mul(inv(q1), q2); Q['hand' + n] = qx(-8 * DEG * e); const el = add(sh, scale(d1, ua)), hd = add(el, scale(d2, fa * 1.12)), w0 = [P[0] + (hd[0] * cy + hd[2] * sy) * T, P[1] + hd[1] * T, P[2] + (hd[2] * cy - hd[0] * sy) * T]; R.hands.push(w0);
    }
    return { x: P[0], y: P[1], z: P[2], yaw };
  };
  R.lay = (pose) => { if (!Q.hips) return; const q = pose.quat; for (const n in Q) { const i = BONE[n] * 4, v = Q[n]; q[i] = v[0]; q[i + 1] = v[1]; q[i + 2] = v[2]; q[i + 3] = v[3]; } pose.move[0] = move[0]; pose.move[1] = move[1]; pose.move[2] = move[2]; pose.flags = 0; };
  return R;
}

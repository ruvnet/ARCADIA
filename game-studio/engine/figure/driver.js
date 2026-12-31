// Somebody at the wheel of an open car, on a tractor, in a small boat: seated where the vehicle's own entry says its seat is (manifest: seat), hands on the
// wheel and going round with it, feet at the pedals, the head turned into the bend and the body held against it. They belong to the vehicle: they are drawn where
// it is drawn, tipped as it is tipped, and weigh nothing.
//   const D = createDriver(rig);                            rig: a person's skeleton (rig.js)
//   const at = D.step(dt, { x, y, z, q, scale, seat, steer, tall, speed })      q: how the vehicle is turned [x, y, z, w]; steer: the front wheels, in radians; -> where the person's own frame stands
//   D.lay(pose)                                             laid over a pose, as a move is
// seat: { at: [x, y, z] of the hips, lean (degrees; ahead is positive), wheel: [x, y, z], round (its radius), tilt (degrees: 90 upright like a cart's, 0 flat like a bus's), turns (how far it goes round for the
// front wheels), feet: [half their distance, y, z], toes (degrees up), who: who sits there if nobody
// else is asked for }. Or hands: { L: [x, y, z], R: [x, y, z] } in place of a wheel: one on a tiller and one on a rope, say. (R is the side at +x, as in rig.js.)
import { BONE } from './rig.js';
import { DEG, clamp, mul, inv, qx, qy, qz, turn, add, sub, scale, unit, cross, dot, len, basis } from '../animal/turns.js';

// Who sits there: whoever the Driver field of the vehicle says, or, left to itself, whoever suits it as long as somebody or something drives it
export const sitsAt = (e, seat) => { const goes = (e.c?.drive || e.c?.sail || e.c?.fly) && !e.c.enter, asked = e.p?.driver || 'auto'; return !seat ? 'nobody' : asked === 'auto' ? (goes ? seat.who : 'nobody') : asked; };

export function createDriver(rig) {
  const J = rig.joints, hx = Math.abs(J.upperLegR[0]), hip = J.hips[1], a = len(sub(J.upperLegR, J.lowerLegR)), b = len(sub(J.lowerLegR, J.footR)), ankle = J.footR[1], ua = len(sub(J.upperArmR, J.forearmR)), fa = len(sub(J.forearmR, J.handR)) + 0.05;
  const Q = {}, move = [0, 0, 0], D = { on: true, fist: 0.95, hands: null }; let wheel = 0, side = 0, look = 0, push = 0, was = 0;
  const frame = (dir, hinge) => { const y = scale(unit(dir), -1); let x = sub(hinge, scale(y, dot(hinge, y))); x = unit(x); return basis(x, y, cross(x, y)); }, restArm = {}, restFore = {};
  for (const n of ['L', 'R']) { restArm[n] = inv(frame(sub(J['forearm' + n], J['upperArm' + n]), [1, 0, 0])); restFore[n] = inv(frame(sub(J['hand' + n], J['forearm' + n]), [1, 0, 0])); }
  // two pieces from p to `to`, bent towards `pole`: the way each of them points
  const two = (p, to, l1, l2, pole) => { const d = sub(to, p), l = clamp(len(d), Math.abs(l1 - l2) + 0.02, (l1 + l2) * 0.9985), u = unit(d), w = unit(sub(pole, scale(u, dot(pole, u)))), ca = clamp((l1 * l1 + l * l - l2 * l2) / (2 * l1 * l), -1, 1), up = add(scale(u, ca), scale(w, Math.sqrt(1 - ca * ca))); return [up, unit(sub(scale(u, l), scale(up, l1))), w]; };
  D.step = (dt, o) => {
    const S = o.seat, k = o.scale || 1, T = o.tall || 1, ease = (r) => (dt > 0 ? 1 - Math.exp(-dt * r) : 1), steer = clamp(o.steer || 0, -0.8, 0.8), v = o.speed || 0, on = clamp(Math.abs(v) / 14, 0, 1), gain = dt > 0 ? clamp((v - was) / Math.max(dt, 0.008), -14, 14) : 0; was = v;
    wheel += (steer * (S.turns ?? 2.2) - wheel) * ease(12); side += (steer * on * 0.42 - side) * ease(4); look += (clamp(steer * 1.5, -0.7, 0.7) - look) * ease(5); push += (gain * -0.008 - push) * ease(5);      // (side: held against the bend; push: thrown ahead when it brakes, back when it pulls)
    const yaw = Math.atan2(2 * (o.q[0] * o.q[2] + o.q[3] * o.q[1]), 1 - 2 * (o.q[0] * o.q[0] + o.q[1] * o.q[1])), tip = mul(inv(qy(yaw)), o.q), local = (p) => scale(turn(tip, scale(p, k)), 1 / T);      // a place of the vehicle's, in the person's frame (which only turns)
    const seat = local(S.at), P = [0, seat[1] - hip, 0]; const mine = (p) => { const q = local(p); return [q[0] - seat[0], q[1] - P[1], q[2] - seat[2]]; };
    const L = (S.lean || 0) * DEG + push, hips = mul(tip, qx(L * 0.7)), chestQ = mul(mul(hips, qx(L * 0.3 + 0.10)), qz(-side * 0.6)); Q.hips = hips; move[0] = move[1] = move[2] = 0; const H = [0, hip, 0];
    Q.spine = mul(qx(L * 0.15 + 0.05), qz(-side * 0.3)); Q.chest = mul(inv(mul(hips, Q.spine)), chestQ); Q.neck = qx(-L * 0.25 - 0.03); Q.head = mul(qy(look), mul(qx(-L * 0.7 - 0.10), qz(side * 0.7)));
    const chest = add(add(H, turn(hips, sub(J.spine, J.hips))), turn(mul(hips, Q.spine), sub(J.chest, J.spine)));
    for (const [n, sd] of [['R', 1], ['L', -1]]) {
      const h0 = add(H, turn(hips, [sd * hx, 0, 0])), f = mine([S.at[0] + sd * S.feet[0], S.feet[1], S.feet[2]]), to = [f[0], f[1] + ankle * 0.9, f[2] - 0.05], [t1, t2, pole] = two(h0, to, a, b, turn(tip, [sd * 0.16, 1, 0.35])), ax = unit(cross(scale(t1, -1), pole));
      const qA = basis(ax, scale(t1, -1), cross(ax, scale(t1, -1))), qB = basis(ax, scale(t2, -1), cross(ax, scale(t2, -1))), qF = mul(tip, mul(qy(sd * 7 * DEG), qx(-(S.toes ?? 28) * DEG))); Q['upperLeg' + n] = mul(inv(hips), qA); Q['lowerLeg' + n] = mul(inv(qA), qB); Q['foot' + n] = mul(inv(qB), qF);
    }
    // hands at a quarter to three, going round with the wheel: each lets go and takes hold again before it is turned further than an arm likes
    D.hands = []; const tilt = (S.tilt ?? 65) * DEG, hold = clamp(wheel, -1.15, 1.15), R = (S.round ?? 0.17) / 1;
    for (const [n, sd] of [['R', 1], ['L', -1]]) {
      const sh = add(chest, turn(chestQ, sub(J['upperArm' + n], J.chest))), w = -hold + (sd > 0 ? 0.12 : Math.PI - 0.12), rim = [Math.cos(w) * R, Math.sin(w) * R * Math.sin(tilt), Math.sin(w) * R * Math.cos(tilt)], at = mine(S.hands ? S.hands[n] : add(S.wheel, rim));
      const [d1, d2] = two(sh, at, ua, fa, turn(tip, unit([sd * 0.75, -0.85, -0.25]))), hinge = scale(unit(cross(d1, d2)), -1), q1 = mul(frame(d1, hinge), restArm[n]), q2 = mul(frame(d2, hinge), restFore[n]); Q['upperArm' + n] = mul(inv(chestQ), q1); Q['forearm' + n] = mul(inv(q1), q2); Q['hand' + n] = qx(-14 * DEG);
      const e = add(add(sh, scale(d1, ua)), scale(d2, fa)); D.hands.push(e); D['miss' + n] = len(sub(e, at));
    }
    const c = Math.cos(yaw), s = Math.sin(yaw), px = seat[0] * T, pz = seat[2] * T; return { x: o.x + px * c + pz * s, y: o.y + P[1] * T, z: o.z + pz * c - px * s, yaw };
  };
  D.lay = (pose) => { if (!Q.hips) return; const q = pose.quat; for (const n in Q) { const i = BONE[n] * 4, v = Q[n]; q[i] = v[0]; q[i + 1] = v[1]; q[i + 2] = v[2]; q[i + 3] = v[3]; } pose.move[0] = move[0]; pose.move[1] = move[1]; pose.move[2] = move[2]; pose.flags = 0; };
  return D;
}

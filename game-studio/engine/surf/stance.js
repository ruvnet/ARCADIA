// How somebody stands, lies and sits on a surfboard, worked out from where the board is and what they are doing on it; laid over a pose as a driver's is (figure/driver.js).
//
//   const S = createStance(rig);                 rig: a person's skeleton (figure/rig.js)
//   const at = S.step(dt, { x, y, z, f, n, hand, lean, low, prone, sits, stroke, thrown, tube, air, grab, load, weight, look, tall })      -> { x, y, z, yaw }: where the person's own frame stands
//     f, n: the way the board points and straight off its deck (as it is drawn, banked)      hand: on which side the wave stands up, seen along the board (1: at +x of a board that points to +z)
//     lean: how hard it is turned, to that side or the other      low: how far down they are      prone, sits: lying, sitting (0..1); neither: standing      stroke: how far the arms have paddled
//     thrown: seconds since they fell, or null      tube: under the lip      look: which way the head is turned (a direction)
//     rope: they are towed, both hands on the rope (0..1)
//     grab: they have hold of the board (in the air), gk: how ('indy' the back hand on the rail before the toes, 'mute' the front hand there, 'stale' the back hand behind the heels, 'nose', 'tail',
//     'double' both hands, 'superman' both hands on the rails and the feet off the deck, the body flung out behind)      up: what is up for them, if not the sky (head over heels it is the deck's own way)
//     yaw: which way their own frame is turned, if not as the board points (which is no direction while it stands on end)
//     ski: they ride a ski, not a board: x, y, z is the middle of its keel, f and n the way its bow points and straight off its deck (ASTRIDE says where its seat, bars and footwells are)
//   S.lay(pose)
//
// Standing: feet across the board, the back one over the fins, the front one a little turned towards the nose; knees bent and pressed in over the toes; the hips turned half towards the nose, the chest
// more, the eyes all the way to where they are going. The body stands between straight up and straight off the board, and hangs into a turn. The front arm shows the way, the back one keeps the balance:
// both come up when a turn is hard, and in the tube the back hand is laid on the wall. They always face the wave: whoever wants to see their face looks from its shoulder.
import { BONE } from '../figure/rig.js';
import { clamp, mix, mul, inv, qx, qy, qz, turn, add, sub, scale, unit, cross, dot, len, basis, slerp } from '../animal/turns.js';

const ease = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }, blend = (a, b, t) => add(scale(a, 1 - t), scale(b, t)), off = (v, n) => unit(sub(v, scale(n, dot(v, n)))), UP = [0, 1, 0];
// (where one sits on a ski, holds on to it and stands in it, each from the middle of its keel: to the side, up, towards the bow. skimodel.js builds the hull to these)
export const ASTRIDE = { seat: [0, 0.98, -0.42], bars: [0.34, 1.10, 0.20], well: [0.33, 0.42, -0.14] };
const NAMES = ['hips', 'spine', 'chest', 'neck', 'head', 'upperArmL', 'upperArmR', 'forearmL', 'forearmR', 'handL', 'handR', 'upperLegL', 'upperLegR', 'lowerLegL', 'lowerLegR', 'footL', 'footR'];

export function createStance(rig) {
  const J = rig.joints, hx = Math.abs(J.upperLegR[0]), hip = J.hips[1], thigh = len(sub(J.upperLegR, J.lowerLegR)), shin = len(sub(J.lowerLegR, J.footR)), ankle = J.footR[1], ua = len(sub(J.upperArmR, J.forearmR)), fa = len(sub(J.forearmR, J.handR)) + 0.06, S = { on: true, fist: 0.35 };
  const frame = (dir, hinge) => { const y = scale(unit(dir), -1), x = unit(sub(hinge, scale(y, dot(hinge, y)))); return basis(x, y, cross(x, y)); }, restArm = {}, restFore = {}; for (const n of ['L', 'R']) { restArm[n] = inv(frame(sub(J['forearm' + n], J['upperArm' + n]), [1, 0, 0])); restFore[n] = inv(frame(sub(J['hand' + n], J['forearm' + n]), [1, 0, 0])); }
  // two pieces from p to `to`, bent towards `pole`: the way each of them points
  const two = (p, to, l1, l2, pole) => { const d = sub(to, p), l = clamp(len(d), Math.abs(l1 - l2) + 0.03, (l1 + l2) * 0.997), u = unit(d), w = off(pole, u), ca = clamp((l1 * l1 + l * l - l2 * l2) / (2 * l1 * l), -1, 1), up = add(scale(u, ca), scale(w, Math.sqrt(1 - ca * ca))); return [up, unit(sub(scale(u, l), scale(up, l1)))]; };
  // the whole body from a few places: where the hips are and how they are turned, how the back bends, where hands and feet go. Everything in the person's own frame
  function body(o) {
    const Q = {}, H = o.at, hips = Q.hips = o.hips; Q.spine = o.spine; Q.chest = o.chest; const low = mul(hips, Q.spine), chestQ = mul(low, Q.chest), waist = add(H, turn(hips, sub(J.spine, J.hips))), chest = add(waist, turn(low, sub(J.chest, J.spine)));
    // the head turns towards what is looked at, as far as a neck does
    { const l = turn(inv(chestQ), o.look), yaw = clamp(Math.atan2(l[0], l[2]), -1.45, 1.45), pitch = clamp(-Math.atan2(l[1], Math.hypot(l[0], l[2])), -0.95, 0.6); Q.neck = mul(qy(yaw * 0.35), qx(pitch * 0.4)); Q.head = mul(qy(yaw * 0.65), mul(qx(pitch * 0.6), qz(o.tilt || 0))); }
    for (const [n, sd] of [['R', 1], ['L', -1]]) {
      const F = o.feet[n], h0 = add(H, turn(hips, [sd * hx, 0, 0])), to = add(F.at, scale(F.n, ankle)), pole = F.pole, [t1, t2] = two(h0, to, thigh, shin, pole), ax = unit(cross(scale(t1, -1), off(pole, t1))), qA = basis(ax, scale(t1, -1), cross(ax, scale(t1, -1))), ab = unit(sub(ax, scale(t2, dot(ax, t2)))), qB = basis(ab, scale(t2, -1), cross(ab, scale(t2, -1))), toe = off(F.toe, F.n), qF = basis(cross(F.n, toe), F.n, toe);
      Q['upperLeg' + n] = mul(inv(hips), qA); Q['lowerLeg' + n] = mul(inv(qA), qB); Q['foot' + n] = mul(inv(qB), qF);
      const A = o.hands[n], sh = add(chest, turn(chestQ, sub(J['upperArm' + n], J.chest))), [d1, d2] = two(sh, A.at, ua, fa, A.pole), hinge = scale(unit(cross(d1, d2)), -1), q1 = mul(frame(d1, hinge), restArm[n]), q2 = mul(frame(d2, hinge), restFore[n]); Q['upperArm' + n] = mul(inv(chestQ), q1); Q['forearm' + n] = mul(inv(q1), q2); Q['hand' + n] = qx(A.bend ?? -0.25);
    }
    return { at: H, q: Q };
  }
  const chestAt = (H, hips, spine) => add(add(H, turn(hips, sub(J.spine, J.hips))), turn(mul(hips, spine), sub(J.chest, J.spine)));

  // ---- standing. B: the board in the person's frame: o the middle of its deck, f its nose's way, n off the deck, b to its +x side
  function stands(B, s, t) {
    // (s.nose, 0..1: walked to the nose of a long board, s.noseAt metres ahead of where they stand to turn it: upright, the feet close together and both turned towards the nose, the toes of the front one over it)
    const g = s.hand, nose = clamp(s.nose || 0, 0, 1), { f, n, b } = B, o = nose ? add(B.o, scale(f, nose * (s.noseAt || 1))) : B.o, side = scale(b, g), lean = clamp(s.lean, -1, 1), hard = Math.abs(lean), low = clamp(s.low + hard * 0.22 + (s.air ? 0.45 : 0) + clamp((s.load - 1.3) * 0.25, 0, 0.3), 0, 1) * (1 - 0.8 * nose), front = g > 0 ? 'L' : 'R', back = g > 0 ? 'R' : 'L';
    const apart = mix(0.40 + 0.05 * low, 0.15, nose), toeF = unit(add(scale(side, mix(0.87, 0.25, nose)), scale(f, mix(0.50, 0.97, nose)))), toeB = unit(add(scale(side, mix(0.99, 0.55, nose)), scale(f, mix(-0.10, 0.83, nose)))), pF = add(add(o, scale(f, apart * 0.95)), scale(side, -0.06)), pB = add(add(o, scale(f, -apart)), scale(side, -0.06));
    // the way the body stands: between straight up and off the board, and into the turn
    const U = unit(add(add(scale(n, 0.58), scale(s.up || UP, 0.42)), scale(side, lean * 0.42 + 0.02))), breath = Math.sin(t * 2.3) * 0.006, h = mix(0.70, 0.43, low) * hip / 0.8736 + breath, shift = (s.weight || 0) * 0.10 + 0.02 + 0.05 * low, H = add(add(add(o, scale(U, h)), scale(f, shift)), scale(side, -0.10 - 0.10 * low + 0.03 * lean));
    const face = off(add(scale(side, 0.80), scale(f, 0.60)), U), bow = 0.42 + 0.42 * low, y = unit(add(scale(U, Math.cos(bow * 0.62)), scale(face, Math.sin(bow * 0.62)))), z = off(face, y), hips = basis(cross(y, z), y, z), twist = -g * (0.42 + 0.10 * low) + lean * g * 0.10, spine = mul(qx(bow * 0.45), qy(-twist * 0.4 * -1)), chest = mul(qy(twist * 0.7), qx(0.10 + 0.12 * low));
    const C = chestAt(H, hips, spine), swing = Math.sin(t * 1.9) * 0.02, tube = s.tube ? 1 : 0, wall = scale(side, 1);
    // the front hand shows the way, low; the back one is out behind and up, more so in a hard turn; in the tube it lies on the wall; in the air it takes the rail
    let hf = add(add(add(C, scale(f, 0.46)), scale(face, 0.16)), scale(U, -0.02 + 0.14 * hard + swing)), hb = add(add(add(C, scale(f, -0.40)), scale(face, 0.10)), scale(U, 0.10 + 0.26 * hard - swing)); if (tube) { hf = add(add(add(C, scale(f, 0.44)), scale(face, 0.10)), scale(U, -0.16)); hb = add(add(add(C, scale(f, -0.22)), scale(wall, 0.46)), scale(U, 0.06)); }
    if (s.grab > 0) { const k = s.grab, rail = (along, sd) => add(add(o, scale(side, sd * 0.24)), scale(f, along)), G = s.gk; if (G === 'mute') hf = blend(hf, rail(0.14, 1), k); else if (G === 'stale') hb = blend(hb, rail(-0.16, -1), k); else if (G === 'nose') hf = blend(hf, add(add(o, scale(f, 0.74)), scale(n, 0.02)), k); else if (G === 'tail') hb = blend(hb, add(add(o, scale(f, -0.72)), scale(n, 0.02)), k); else if (G === 'double') { hf = blend(hf, rail(0.46, 1), k); hb = blend(hb, rail(-0.14, 1), k); } else hb = blend(hb, rail(0.02, 1), k); }
    if (s.rising > 0) { const k = s.rising; hf = blend(hf, add(add(o, scale(side, 0.17)), scale(f, 0.42)), k); hb = blend(hb, add(add(o, scale(side, -0.17)), scale(f, 0.30)), k); }
    if (s.rope > 0) { const k = s.rope, grip = add(add(C, scale(f, 0.50)), scale(U, -0.24)); hf = blend(hf, add(grip, scale(face, 0.08)), k); hb = blend(hb, add(grip, scale(face, -0.08)), k); }      // (towed: both hands on the handle of the rope, low before them)
    const kneeIn = (toe, k) => add(add(scale(toe, 0.85), scale(U, 0.25)), scale(f, k)), feet = { [front]: { at: pF, n, toe: toeF, pole: kneeIn(toeF, -0.10) }, [back]: { at: pB, n, toe: toeB, pole: kneeIn(toeB, 0.34) } };
    return body({ at: H, hips, spine, chest, look: s.look, tilt: -lean * 0.18 * g, feet, hands: { [front]: { at: hf, pole: add(scale(U, -0.8), scale(face, -0.5)) }, [back]: { at: hb, pole: add(scale(U, -0.8), scale(face, -0.45)), bend: tube ? 0.7 : -0.2 } } });
  }
  // ---- lying: the back hollow, the head up, arms pulling through the water one after the other
  function lies(B, s) {
    const { o, f, n, b } = B, out = s.flung || 0, H = add(add(o, scale(f, -0.18 - 0.20 * out)), scale(n, 0.125 + 0.17 * out)), hips = out ? (() => { const y = unit(add(scale(f, 1), scale(n, 0.30 * out))), z = off(scale(n, -1), y); return basis(cross(y, z), y, z); })() : basis(b, f, scale(n, -1)), arch = 0.30 + 0.25 * out, spine = qx(-arch * 0.55), chest = qx(-arch * 0.75), feet = {}, hands = {}; const C = chestAt(H, hips, spine);
    for (const [k, sd] of [['R', 1], ['L', -1]]) {
      const w = s.stroke * 6.2832 + (sd > 0 ? 0 : Math.PI), kick = Math.sin(w) * 0.015; feet[k] = { at: add(add(add(o, scale(f, -0.18 - (thigh + shin) * 0.975 - 0.12 * out)), scale(b, sd * (0.075 + 0.13 * out))), scale(n, 0.135 + kick + 0.62 * out)), n: scale(f, 1), toe: scale(n, -1), pole: scale(n, -1) };
      // round and round: in ahead, down and back under the board's edge, out at the hip and forward over the water
      const a = Math.cos(w), d = Math.sin(w), deep = d > 0 ? -0.36 * d : 0.13 * -d, reach = s.still ? 0.30 : 0.06 + 0.50 * a, hang = s.still ? 0.02 : deep, strokes = add(add(add(o, scale(f, 0.26 + reach)), scale(b, sd * (0.29 + 0.05 * Math.abs(d)))), scale(n, 0.04 + hang)); hands[k] = { at: out ? blend(strokes, add(add(add(o, scale(f, 0.34)), scale(b, sd * 0.25)), scale(n, 0.02)), out) : strokes, pole: add(scale(b, sd * 0.8), scale(n, d > 0 ? 0.55 : 0.9)), bend: -0.1 };
    } void C; return body({ at: H, hips, spine, chest, look: s.look, feet, hands });
  }
  // ---- sitting: astride, legs hanging in the water, hands on the board before them
  function sitting(B, s, t) {
    const { o, f, n, b } = B, U = off(add(scale(UP, 0.8), scale(n, 0.2)), b), H = add(add(o, scale(f, -0.26)), scale(U, 0.10)), z = off(f, U), slouch = 0.16 + Math.sin(t * 1.1) * 0.015, y = unit(add(scale(U, Math.cos(slouch)), scale(z, -Math.sin(slouch * 0.6)))), zz = off(f, y), hips = basis(cross(y, zz), y, zz), spine = qx(0.20), chest = qx(0.14), feet = {}, hands = {};
    for (const [k, sd] of [['R', 1], ['L', -1]]) { const w = Math.sin(t * 1.7 + (sd > 0 ? 0 : 2.2)); feet[k] = { at: add(add(add(o, scale(f, 0.13 + 0.05 * w)), scale(b, sd * 0.36)), scale(UP, -0.47)), n: unit(add(UP, scale(f, -0.5))), toe: unit(add(f, scale(UP, -0.5))), pole: add(scale(b, sd * 0.75), scale(f, 0.9)) }; hands[k] = { at: add(add(add(o, scale(f, 0.14)), scale(b, sd * 0.13)), scale(U, 0.10)), pole: add(scale(b, sd * 0.9), scale(U, -0.3)), bend: 0.3 }; }
    return body({ at: H, hips, spine, chest, look: s.look, feet, hands });
  }
  // ---- on a ski: astride its seat, both hands on its bars, a foot in the well on each side. They ride it up off the seat, on bent legs, hang into a turn, come up further while it flies, and flung
  // (0..1) they have let go with their feet and lie out behind the bars in the air, holding on by their hands alone.      s.ski: how large the ski is, against the one ASTRIDE is told for
  function astride(B, s, t, flung) {
    const { o, f, n, b } = B, T = s.tall || 1, K = s.ski === true ? 1 : s.ski, A = ASTRIDE, at = (x, y, z) => add(o, scale(add(add(scale(b, x), scale(n, y)), scale(f, z)), 1 / T)), lean = clamp(s.lean, -1, 1), air = s.air ? 1 : 0, fast = clamp((s.pace || 0) / 16, 0, 1), feet = {}, hands = {};
    // (the right hand's side is the other one from the ski's +x: leaning to the right is towards -b)
    const bob = Math.sin(t * 2.1) * 0.006 * (1 - fast), up = 0.03 + 0.06 * fast + 0.14 * air, bow = flung ? 0 : 0.34 + 0.16 * fast + 0.10 * air, H = flung ? at(0, A.bars[1] * K + 0.20, A.bars[2] * K - 0.62) : at(-0.07 * lean, A.seat[1] * K + up + bob, A.seat[2] * K + 0.02 * fast - 0.03 * air);
    const y = flung ? unit(add(f, scale(n, 0.16))) : unit(add(add(scale(n, Math.cos(bow)), scale(f, Math.sin(bow))), scale(b, -lean * 0.24))), z = flung ? off(scale(n, -1), y) : off(f, y), hips = basis(cross(y, z), y, z), spine = flung ? qx(-0.16) : mul(qx(0.10 + 0.05 * fast), qz(lean * 0.10)), chest = flung ? qx(-0.22) : qx(0.08);
    for (const [k, sd] of [['R', 1], ['L', -1]]) {
      feet[k] = flung ? { at: at(sd * 0.15, A.bars[1] * K + 0.34, A.bars[2] * K - 0.62 - (thigh + shin) * 0.96 * T), n: f, toe: scale(n, -1), pole: scale(n, -1) } : { at: at(sd * A.well[0] * K, A.well[1] * K, A.well[2] * K - 0.05 * air), n, toe: unit(add(f, scale(b, sd * 0.18))), pole: unit(add(add(scale(f, 0.9), scale(n, 0.4)), scale(b, sd * 0.75))) };
      hands[k] = { at: at(sd * A.bars[0] * K, A.bars[1] * K, A.bars[2] * K), pole: unit(add(add(scale(n, flung ? 0.3 : -0.75), scale(b, sd * 0.7)), scale(f, -0.25))), bend: 0.2 };
    }
    return body({ at: H, hips, spine, chest, look: s.look, tilt: lean * 0.12, feet, hands });
  }
  // ---- in the water with no board: o is where their hips are, f the way the body points, n off its back. Flat, they swim: the hands go out and back and in under the chest, are shot forward, and while they
  // are, the heels come up and the legs close with a kick; then they glide. Upright they tread water. (s.stroke: whole strokes; deep/swim.js)
  const ARMS = [[0, 0.66, 0.07, 0.00], [0.16, 0.50, 0.40, -0.06], [0.30, 0.14, 0.44, -0.16], [0.42, 0.08, 0.13, -0.20], [0.58, 0.46, 0.06, -0.06], [0.68, 0.66, 0.07, 0.00], [1, 0.66, 0.07, 0.00]], LEGS = [[0, 1, 0.07, 0.02], [0.34, 1, 0.08, 0.02], [0.54, 0.50, 0.17, 0.13], [0.63, 0.66, 0.40, 0.06], [0.78, 0.99, 0.09, 0.00], [1, 1, 0.07, 0.02]];
  const key = (K, u) => { let i = 0; while (i < K.length - 2 && u > K[i + 1][0]) i++; const a = K[i], b = K[i + 1], t = ease(a[0], b[0], u); return [1, 2, 3].map((j) => mix(a[j], b[j], t)); };
  function swims(B, s, t) {
    const { o: H, f, n, b } = B, L = (thigh + shin) * 0.985, u = ((s.stroke % 1) + 1) % 1, k = clamp(s.flat, 0, 1), y = f, hips = basis(b, y, scale(n, -1)), pull = Math.sin(Math.PI * clamp((u - 0.1) / 0.4, 0, 1)), arch = (0.10 + 0.24 * pull) * k, spine = qx(-arch * 0.5 + 0.08 * (1 - k)), chest = qx(-arch * 0.6 + 0.06 * (1 - k)), C = chestAt(H, hips, spine), feet = {}, hands = {}, A = key(ARMS, u), G = key(LEGS, u), treads = { a: Math.sin(t * 3.1), b: Math.cos(t * 3.1) };
    for (const [q, sd] of [['R', 1], ['L', -1]]) {
      const w = t * 4.2 + (sd > 0 ? 0 : Math.PI), flatFoot = add(add(add(H, scale(f, -L * G[0])), scale(b, sd * G[1])), scale(n, G[2])), hang = add(add(add(H, scale(f, -L * (0.80 + 0.08 * Math.sin(w)))), scale(b, sd * (0.20 + 0.06 * Math.cos(w)))), scale(n, 0.02 - 0.16 * Math.cos(w))), flex = G[0] < 0.9 ? 1 : 0;
      feet[q] = { at: blend(hang, flatFoot, k), n: unit(blend(add(scale(f, 1), scale(n, 0.2)), add(scale(n, flex ? 0.3 : -0.4), scale(f, flex ? 0.9 : 0.75)), k)), toe: unit(blend(add(scale(n, -0.9), scale(b, sd * 0.3)), add(scale(f, flex ? -0.2 : -0.9), add(scale(n, -0.5), scale(b, sd * (flex ? 0.9 : 0.1)))), k)), pole: unit(blend(add(scale(n, -1), scale(b, sd * 0.5)), add(scale(n, -0.85), scale(b, sd * 0.75)), k)) };
      const sw = add(add(add(C, scale(f, A[0])), scale(b, sd * A[1])), scale(n, A[2])), scull = add(add(add(C, scale(f, -0.16 + 0.05 * treads.b)), scale(b, sd * (0.44 + 0.14 * treads.a))), scale(n, -0.34)); hands[q] = { at: blend(scull, sw, k), pole: unit(blend(add(scale(f, -0.8), scale(b, sd * 0.6)), add(scale(b, sd * 0.9), scale(n, 0.35)), k)), bend: mix(-0.1, 0.05, k) };
    }
    return body({ at: H, hips, spine, chest, look: s.look, feet, hands });
  }
  // ---- thrown off: over and over, loose, slower and slower as the water lets go
  function tumbles(B, s) {
    const T = s.thrown, a = 7.5 * (1 - Math.exp(-T * 0.9)) / 0.9, ax = unit([0.75, 0.25, 0.6]), h = a / 2, spin = [ax[0] * Math.sin(h), ax[1] * Math.sin(h), ax[2] * Math.sin(h), Math.cos(h)], hips = mul(spin, basis(B.b, B.f, scale(B.n, -1))), H = add(B.o, scale(UP, 0.25)), loose = (k, r, w) => Math.sin(T * r + k) * w, spine = mul(qx(0.25 + loose(1, 5, 0.3)), qz(loose(2, 4.1, 0.25))), chest = mul(qx(0.15 + loose(3, 6, 0.2)), qy(loose(0, 5.2, 0.3))), feet = {}, hands = {}, at = (v) => add(H, turn(hips, v)), way = (v) => turn(hips, v);
    for (const [k, sd] of [['R', 1], ['L', -1]]) { feet[k] = { at: at([sd * (0.18 + loose(sd, 4.4, 0.10)), -0.62 + loose(sd * 2, 5.1, 0.10), loose(sd * 3, 4.7, 0.30)]), n: way([0, 0.7, -0.7]), toe: way([0, -0.6, 0.8]), pole: way([sd * 0.3, 0, 1]) }; hands[k] = { at: at([sd * (0.42 + loose(sd + 4, 5.7, 0.14)), 0.60 + loose(sd * 2 + 1, 4.9, 0.32), 0.14 + loose(sd + 2, 5.3, 0.30)]), pole: way([sd * 0.6, -0.5, -0.6]) }; }
    return body({ at: H, hips, spine, chest, look: way([0.2, 0.1, 1]), feet, hands });
  }
  const between = (A, B, t) => { if (t <= 0.001) return A; if (t >= 0.999) return B; const q = {}; for (const n of NAMES) q[n] = slerp(A.q[n], B.q[n], t); return { at: blend(A.at, B.at, t), q }; };

  let now = null, clock = 0, tubed = 0, grabs = 0, gk = null, lets = 0;
  S.step = (dt, s) => {
    clock += dt; const T = s.tall || 1, yaw = s.yaw ?? Math.atan2(s.f[0], s.f[2]), c = Math.cos(yaw), sn = Math.sin(yaw), mine = (v) => [v[0] * c - v[2] * sn, v[1], v[0] * sn + v[2] * c], f = mine(s.f), n = mine(s.n), B = { o: scale(scale(n, s.deck ?? 0.06), 1 / T), f, n, b: unit(cross(n, f)) }, k = 1 - Math.exp(-dt * 7);
    tubed += ((s.tube ? 1 : 0) - tubed) * k; if (s.grab && s.gk) gk = s.gk; grabs += ((s.grab ? 1 : 0) - grabs) * (1 - Math.exp(-dt * (s.grab ? 12 : 9))); if (grabs < 0.02 && !s.grab) gk = null; const look = unit(mine(s.look)), up = clamp(1 - s.prone - s.sits, 0, 1), own = s.up ? mine(s.up) : null; let P;
    if (s.swim) P = swims(B, { ...s, look }, clock);
    else if (s.thrown != null) P = tumbles(B, s);
    else if (s.ski && s.prone < 0.5) { lets += ((s.gk === 'superman' ? 1 : 0) - lets) * (1 - Math.exp(-dt * 11)); const sat = astride(B, { ...s, look }, clock, 0); P = lets > 0.01 ? between(sat, astride(B, { ...s, look }, clock, 1), ease(0, 1, lets)) : sat; }
    else { const lie = s.prone > 0.001 ? lies(B, { ...s, look }) : null, sit = s.sits > 0.001 ? sitting(B, { ...s, look }, clock) : null, stand = up > 0.001 ? stands(B, { ...s, look, up: own, tube: tubed > 0.5, grab: gk === 'superman' ? 0 : grabs, gk, rising: ease(0.75, 0.15, up) }, clock) : null; P = stand; if (stand && gk === 'superman' && grabs > 0.01) P = between(stand, lies(B, { ...s, look, flung: 1, still: true }), ease(0, 1, grabs)); if (lie) { const k = ease(0.05, 0.95, up / Math.max(1e-3, up + s.prone)); P = P ? between(lie, P, k) : lie; P = { ...P, at: add(P.at, scale(n, 0.22 * Math.sin(Math.PI * (stand ? k : 0)))) }; }      // (getting up they push themselves off the deck, and the feet swing in under them)
      if (sit) P = P ? between(P, sit, s.sits) : sit; }
    now = P && now && dt > 0 && dt < 0.2 ? between(now, P, 1 - Math.exp(-dt * 22)) : P; return { x: s.x, y: s.y, z: s.z, yaw };
  };
  // where a joint is just now, in the person's frame (for whoever checks the pose)
  S.joints = () => { const Q = now.q, H = now.at, out = { hips: H }, W = { hips: Q.hips }, up = { spine: 'hips', chest: 'spine', neck: 'chest', head: 'neck', upperArmL: 'chest', upperArmR: 'chest', forearmL: 'upperArmL', forearmR: 'upperArmR', handL: 'forearmL', handR: 'forearmR', upperLegL: 'hips', upperLegR: 'hips', lowerLegL: 'upperLegL', lowerLegR: 'upperLegR', footL: 'lowerLegL', footR: 'lowerLegR' }; for (const n of NAMES.slice(1)) { const p = up[n]; out[n] = add(out[p], turn(W[p], sub(J[n], J[p]))); W[n] = mul(W[p], Q[n]); } return { at: out, turned: W }; };
  S.lay = (pose) => { if (!now) return; const q = pose.quat; for (const n of NAMES) { const i = BONE[n] * 4, v = now.q[n]; q[i] = v[0]; q[i + 1] = v[1]; q[i + 2] = v[2]; q[i + 3] = v[3]; } pose.move[0] = now.at[0] - J.hips[0]; pose.move[1] = now.at[1] - J.hips[1]; pose.move[2] = now.at[2] - J.hips[2]; pose.flags = 0; };
  S.reset = () => { now = null; }; return S;
}

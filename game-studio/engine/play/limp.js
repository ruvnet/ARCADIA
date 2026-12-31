// Somebody who goes limp (the Goes limp behaviour): what a walker does from the moment they are knocked off their feet to the moment they stand
// again. Where the physics can (Jolt), the body falls by itself (jolt/ragdoll.js), lies as it fell, and gets up by a move that begins in
// the pose it lay in. Where it cannot (Rapier, or the technique switched off), `fall` says no and the caller plays the fall it always played.
//
//   const L = goesLimp(P, H, { drop, blow, rise, wait, can() })      H: a walker (walker.js), which gets H.limp = L
//   L.fall({ push: [x, y, z] N s, part, vel, spin, stay }) -> true if they fell      stay: seconds, or Infinity for good
//   L.on · L.state 'down' | 'rise' · L.step(dt) instead of the walker's own step · L.lay(pose, k), L.see(x, y, z, alpha): for whoever draws
import { createMover } from '../figure/moves.js';
import { makeRig, createPose, BONE } from '../figure/rig.js';
import { clear } from '../figure/limp.js';
import { clamp } from '../math.js';

const PLAIN = makeRig(), ease = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
// the pose's turn at i, taken towards p's by w. There are two ways round from one turn to another: the short one is taken at first (m.fresh), and then
// kept to, or a limb that is half a circle from where it lay would jump from one side to the other.      m: { was, way } from picture to picture
const blend = (q, i, p, w, m) => {
  if (!m.fresh && q[i] * m.was[i] + q[i + 1] * m.was[i + 1] + q[i + 2] * m.was[i + 2] + q[i + 3] * m.was[i + 3] < 0) for (let j = i; j < i + 4; j++) q[j] = -q[j]; for (let j = i; j < i + 4; j++) m.was[j] = q[j];
  let bx = p[i], by = p[i + 1], bz = p[i + 2], bw = p[i + 3], d = q[i] * bx + q[i + 1] * by + q[i + 2] * bz + q[i + 3] * bw; if (m.fresh || d * m.way[i >> 2] < -0.8) m.way[i >> 2] = d < 0 ? -1 : 1; if (m.way[i >> 2] < 0) { bx = -bx; by = -by; bz = -bz; bw = -bw; d = -d; }
  const c = Math.min(1, d); let a = 1 - w, b = w; if (c < 0.9995) { const th = Math.acos(c), s = Math.sin(th); a = Math.sin((1 - w) * th) / s; b = Math.sin(w * th) / s; }
  const x = q[i] * a + bx * b, y = q[i + 1] * a + by * b, z = q[i + 2] * a + bz * b, v = q[i + 3] * a + bw * b, l = 1 / Math.hypot(x, y, z, v); q[i] = x * l; q[i + 1] = y * l; q[i + 2] = z * l; q[i + 3] = v * l;
};

export function goesLimp(P, H, o = {}) {
  const rig = () => H.body3?.rig || PLAIN, tall = () => H.tall || 1, mover = createMover({ fadeIn: 0.001, fadeOut: 0.22 }), at = [0, 0, 0]; let D = null, t = 0, stay = 0, from = null, alpha = 1, lean = 0, dives = false, stood = [H.x, H.y, H.z];
  const ends = [0, 1, 2, 3].map(() => ({ x: 0, z: 0, g: 0, way: 0, w: 0 })), memo = { fresh: true, was: null, way: null }; let drawn = -1;      // ends: the two feet and the two hands of somebody who gets up: where they are, how high the floor is there, and which way knee or elbow went. drawn: when they were last looked at, if they are
  const L = { on: false, state: '', fist: 0.2, get doll() { return D; }, o, count: 0, landed: 0 };
  const floorAt = (x, y, z, far = 3) => { const h = P.ray([x, y + 0.25, z], [0, -1, 0], far, H.body.body, true, false); return h ? h.point[1] : null; };
  const under = (e, y) => { const g = floorAt(e.x, y + 0.2, e.z, 1.4); return g == null || g - y > 0.32 ? 0 : g - y; };      // (a stair's next step up or down, not a cask that lies there)
  // where a foot or a hand is in the world, from where it is in the figure's own frame
  const noteEnd = (i, x, z, o, yaw) => { const T = tall(), c = Math.cos(yaw), s = Math.sin(yaw), e = ends[i]; e.x = o[0] + (x * c + z * s) * T; e.z = o[2] + (z * c - x * s) * T; };
  L.able = () => !!P.can?.ragdoll && (o.can?.() ?? true);
  L.fall = (f = {}) => {
    if (!L.able()) return false; if (L.state === 'down') { if (f.push) D.push(f.part || 'chest', f.push); if (f.stay != null) stay = f.stay; return true; }
    const R = rig(), n = R.bones.length, pose = createPose(R), seen = H.posed?.(); if (seen) { pose.quat.set(seen.quat.subarray ? seen.quat.subarray(0, n * 4) : seen.quat); pose.move = seen.move.slice(); } else H.mover?.lay(pose);
    const vel = f.vel || [H.vx, H.vy, H.vz]; if (L.state === 'rise') mover.stop();
    D = P.ragdoll({ rig: R, tall: tall(), pose, pos: [H.x, H.y, H.z], yaw: H.yaw, vel, spin: f.spin, mass: H.mass ?? 70, owner: H.owner || H.body.body.owner, hit: f.push ? { part: f.part || 'chest', push: f.push, point: f.point } : null, strength: f.strength, air: f.air, dive: f.dive });
    if (f.slick != null) D.slick(f.slick); dives = !!f.dive;
    H.body.body.setEnabled(false); H.st = 'limp'; H.stun = 0; H.emote = null; H.down = true; L.on = true; L.state = 'down'; L.count++; t = 0; stay = f.stay ?? o.wait ?? 0.7; H.onFall?.(); return true;
  };
  // the walker's place goes with the hips (its feet on whatever is under them), so that a camera, a zone and a foe all know where they are
  L.step = (dt) => {
    H.px = H.x; H.py = H.y; H.pz = H.z; t += dt;
    if (L.state === 'down') {
      const h = D.at(1), g = floorAt(h[0], h[1], h[2], 1.5), low = Math.min(h[1] - 0.05, g ?? h[1] - 0.87 * tall()); H.x = h[0]; H.z = h[2]; H.y += (Math.max(low, h[1] - 1.1) - H.y) * Math.min(1, dt * 14); H.amp = 0; H.vx = H.vy = H.vz = 0; H.grounded = g != null; if (D.landed) { L.landed = Math.max(L.landed, D.landed); H.onLand?.(D.landed); D.landed = 0; }
      if (t > stay && (D.still || (dives && D.speed < 1.1) || t > stay + 4) && g != null) L.rise(h, g);
      return;
    }
    // getting up: the move carries the hips over the feet
    const go = mover.step(dt), c = Math.cos(H.yaw), s = Math.sin(H.yaw), k = tall(); H.vy = H.body.grounded ? 0 : Math.max(-12, H.vy - 22 * dt); H.body.move((go.x * c + go.z * s) * k, H.vy * dt, (-go.x * s + go.z * c) * k); H.x = H.body.x; H.y = H.body.y; H.z = H.body.z; H.grounded = H.body.grounded;
    if (drawn >= 0) for (const e of ends) e.g += (under(e, H.y) - e.g) * Math.min(1, dt * 16);
    if (mover.u > 0.72) H.st = 'free', H.down = false; if (!mover.on && mover.w <= 0) L.end();
  };
  L.rise = (h, g) => {
    // room to stand, here or a step to one side; else they lie a while longer
    let spot = null; for (const [dx, dz] of [[0, 0], [0.4, 0], [-0.4, 0], [0, 0.4], [0, -0.4], [0.6, 0.6], [-0.6, -0.6], [0.6, -0.6], [-0.6, 0.6]]) { const y = dx || dz ? floorAt(h[0] + dx, h[1] + 0.3, h[2] + dz, 2) : g; if (y == null || Math.abs(y - g) > 0.5) continue; if (P.room(h[0] + dx, y + 0.01, h[2] + dz, 0.28, 1.6 * tall())) { spot = [h[0] + dx, y, h[2] + dz]; break; } }
    if (!spot) { stay = t + 0.4; if (t < 5 || !P.room(stood[0], stood[1] + 0.02, stood[2], 0.28, 1.6 * tall())) return; spot = stood.slice(); }      // (after five seconds under a table: back to where they last stood)
    const how = D.lying(), yaw = how.yaw; from = createPose(rig()); D.lay(from, spot, yaw, 1); D.destroy(); D = null; L.state = 'rise'; drawn = -1; memo.fresh = true; memo.was = new Float32Array(from.quat.length); memo.way = new Int8Array(from.quat.length / 4);
    clear(rig(), { quat: from.quat.slice(), move: from.move.slice() }, [-9, -9, -9, -9], (i, x, z) => noteEnd(i, x, z, spot, yaw)); for (const e of ends) { e.g = under(e, spot[1]); e.way = e.w = 0; }
    H.body.body.setEnabled(true); H.place(spot[0], spot[1] + 0.01, spot[2], yaw); H.vy = 0; H.st = 'rise'; t = 0; lean = 0.5; mover.play(how.onBack || how.sat ? 'riseBack' : 'riseFront', { rate: (o.quick || 1) * (dives ? 1.5 : 1) }); mover.legs = 1; H.onRise?.();
  };
  const level = (pose) => { if (pose) { const i = BONE.hips * 4, q = pose.quat; q[i] = q[i + 1] = q[i + 2] = 0; q[i + 3] = 1; } };      // (no clip has a turn for the hips: what was last put there would stay)
  L.end = () => { level(H.posed?.()); if (D) { D.destroy(); D = null; H.body.body.setEnabled(true); } mover.stop(); mover.w = 0; from = null; L.on = false; L.state = ''; H.down = false; if (H.st === 'limp' || H.st === 'rise') H.st = 'free'; };
  // for whoever draws: where the figure is stood, and how far between the last two steps; then its pose, over whatever else it would have done
  L.see = (x, y, z, a) => { at[0] = x; at[1] = y; at[2] = z; alpha = a; };
  L.lay = (pose, k = 1) => {
    if (D) { D.lay(pose, at, H.yaw, alpha); pose.flags = 0; return; } if (!L.on) return; level(pose); H.mover?.lay(pose, k); mover.lay(pose, k); if (H.st !== 'free') pose.flags = 0;      // (what they held is not in their hand while they lie)
    if (from && t < lean) { const w = 1 - ease(t / lean); for (let i = 1; i < from.quat.length / 4; i++) blend(pose.quat, i * 4, from.quat, w, memo); memo.fresh = false; for (let a = 0; a < 3; a++) pose.move[a] += (from.move[a] - pose.move[a]) * w; }
    if (L.state === 'rise') { clear(rig(), pose, ends.map((e) => e.g / tall()), (i, x, z) => noteEnd(i, x, z, at, H.yaw), ends, drawn < 0 ? 1 / 60 : Math.max(0, Math.min(0.1, t - drawn))); drawn = t; }
  };
  H.limp = L; const step = H.step, place = H.place, gone = H.destroy, up = H.up, knock = H.knock, mass = H.mass ?? 70, blow = o.blow ?? 4.5, dive = (o.drop ?? 3) > 0 ? Math.sqrt(2 * 22 * (o.drop ?? 3)) : Infinity;      // (22: how fast a walker falls, walker.js)
  // thrown (by a hazard, a bolt, a burst), dropped from too high, or struck by something loose that is heavy enough or fast enough
  H.knock = (vx, vy, vz, stun) => { if (Math.hypot(vx, vy, vz) >= blow && L.fall({ vel: [vx, vy, vz] })) return; if (L.on) return; knock(vx, vy, vz, stun); };
  // a dive: headlong, arms out, sliding on whatever is smooth enough
  const strike = H.strike; H.strike = () => { if (o.dive && !L.on && H.st === 'free' && H.body.grounded && L.able()) { const s = Math.sin(H.yaw), c = Math.cos(H.yaw), v = 5.5 + Math.min(2.5, Math.hypot(H.vx, H.vz) * 0.5); if (L.fall({ vel: [s * v, 2.7, c * v], spin: [c * 3.6, 0, -s * 3.6], strength: 1.6, air: true, dive: true, slick: 0.06, stay: 0.4 })) return; } strike(); };
  const upset = () => { const S = H.body.struck; if (H.vy <= -dive && L.fall({ vel: [H.vx, H.vy, H.vz], strength: 1.2, air: true })) return; if (S && S.owner !== H.last && (S.push > mass * blow * 0.22 || (S.speed > blow && S.mass > 12))) { const j = Math.min(S.push, mass * 7); L.fall({ push: [S.dir[0] * j, j * 0.25, S.dir[2] * j], part: 'chest' }); } };
  H.step = (dt, ...rest) => { if (L.on) { L.step(dt); if (L.state !== 'rise' || H.st !== 'free') return; H.st = 'free'; const mv = rest[0]; if (Math.hypot(mv[0], mv[1]) < 0.05) return; mover.stop(); return; } const r = step(dt, ...rest); if (H.body.grounded && !H.body.struck) { stood[0] = H.x; stood[1] = H.y; stood[2] = H.z; } if (L.able()) upset(); return r; };
  H.place = (...a) => { if (L.state === 'down') L.end(); return place(...a); }; H.up = () => { L.end(); up(); }; H.destroy = () => { if (D) { D.destroy(); D = null; } return gone(); };
  return L;
}

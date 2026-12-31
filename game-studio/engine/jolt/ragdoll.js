// A person who falls, on Jolt: sixteen parts (figure/limp.js) held together at fifteen joints that give as far as a body's do and no farther.
// Muscles hold them in the pose they were caught in, or bring the arms out and the chin in against the fall, and are let go by degrees; a
// little friction is left in every joint, so that nobody swings like a chain. What falls slowly is held back more and more, and comes to rest.
//
//   const D = createRagdoll(W, P, { rig, pose, pos, yaw, tall, vel: [x, y, z], mass, owner, hit: { part, push: [x, y, z] } })
//   D.hips [x, y, z] · D.lay(out, pos, yaw, alpha) the pose of a figure that stands at pos · D.still: it lies, and has for a moment
//   D.push(part, [x, y, z])  a blow, in newton seconds · D.speed · D.age · D.landed: how hard it met the ground, once · D.lying() · D.destroy()
import { PARTS, ORDER, NEAR, partsAt, poseOf, lying, turn, mul, back } from '../figure/limp.js';

const RAD = Math.PI / 180, cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const least = (a, b) => { const c = cross(a, b), w = 1 + dot(a, b), l = Math.hypot(c[0], c[1], c[2], w); return [c[0] / l, c[1] / l, c[2] / l, w / l]; };      // the shortest turn that takes a to b
const qx = (d) => [Math.sin(d * RAD / 2), 0, 0, Math.cos(d * RAD / 2)], qz = (d) => [0, 0, Math.sin(d * RAD / 2), Math.cos(d * RAD / 2)];
// What the muscles want in the first moments: falling backward the chin comes in, the back rounds and the arms go out behind; forward the arms come up in front.
const BRACE = {
  back: { spine: qx(18), chest: qx(14), head: qx(30), upperArmL: mul(qx(26), qz(-52)), upperArmR: mul(qx(26), qz(52)), forearmL: qx(-34), forearmR: qx(-34), upperLegL: qx(-42), upperLegR: qx(-34), lowerLegL: qx(50), lowerLegR: qx(38) },
  front: { spine: qx(-4), chest: qx(-6), head: qx(-22), upperArmL: mul(qx(-88), qz(-24)), upperArmR: mul(qx(-88), qz(24)), forearmL: qx(-42), forearmR: qx(-42), handL: qx(-30), handR: qx(-30), upperLegL: qx(-10), upperLegR: qx(-16), lowerLegL: qx(26), lowerLegR: qx(34) },
};
// (a dive: stretched out, arms ahead, the head up)
BRACE.dive = { spine: qx(-6), chest: qx(-10), head: qx(-30), upperArmL: mul(qx(-158), qz(-12)), upperArmR: mul(qx(-158), qz(12)), forearmL: qx(-14), forearmR: qx(-14), upperLegL: qx(6), upperLegR: qx(2), lowerLegL: qx(10), lowerLegR: qx(16), footL: qx(34), footR: qx(34) };
let groups = 1;

export function createRagdoll(W, P, o) {
  const { J, sys } = W, K = o.tall || 1, mass = o.mass || 70, rig = o.rig, start = partsAt(rig, o.pose, o.pos, o.yaw || 0, K), n = PARTS.length, group = groups++;
  const table = new J.GroupFilterTable(n), v = (a) => new J.Vec3(a[0], a[1], a[2]), bodies = [], joints = [], vel = o.vel || [0, 0, 0], spin = o.spin || [0, 0, 0]; table.AddRef();
  PARTS.forEach((p, i) => { if (p.on) table.DisableCollision(i, ORDER[p.on]); }); for (const [a, b] of NEAR) table.DisableCollision(ORDER[a], ORDER[b]);
  const joint = (name) => rig.joints[name], hips0 = start[0].pos;
  PARTS.forEach((p, i) => {
    let shape, at = p.at; const k = rig.scale / 1.12 * K;
    if (p.box) { const h = p.box.map((x) => x * k), box = v(h); shape = new J.BoxShapeSettings(box, Math.min(...h) * 0.55); J.destroy(box); at = at.map((x) => x * k); }
    else if (p.ball) { shape = new J.CapsuleShapeSettings(p.long * k, p.ball * k); at = at.map((x) => x * k); }
    else { const a = joint(p.bone), b = p.limb ? joint(p.limb) : [a[0], a[1] - p.reach * rig.scale / 1.12, a[2]], long = Math.abs(a[1] - b[1]) * K, r = p.r * k; shape = new J.CapsuleShapeSettings(Math.max(0.01, long / 2 - r * (p.limb ? 0.35 : 1)), r); at = [(b[0] - a[0]) * K / 2, -long / 2, 0]; }
    const off = v(at), one = new J.Quat(0, 0, 0, 1), set = new J.RotatedTranslatedShapeSettings(off, one, shape), made = set.Create(), whole = made.Get(); whole.AddRef(); made.Clear(); J.destroy(set); J.destroy(one); J.destroy(off);
    const g = new J.CollisionGroup(table, group, i), s = start[i], d = [s.pos[0] - hips0[0], s.pos[1] - hips0[1], s.pos[2] - hips0[2]], w = cross(spin, d);
    const b = W.body({ shape: J.getPointer(whole), pos: s.pos, quat: { x: s.quat[0], y: s.quat[1], z: s.quat[2], w: s.quat[3] }, kind: 0, layer: W.layer.LIMB, mass: mass * p.share, friction: 0.85, bounce: 0, owner: o.owner, damping: [0.06, 0.7], group: g, spin: 40, inertia: /foot|hand/.test(p.bone) ? 3 : /head|lower|fore/.test(p.bone) ? 1.6 : 1.2,      // (the ends of a body are a little harder to turn than they are: they would tremble at the end of heavy limbs)
      fast: /head|hand|foot/.test(p.bone) });
    J.destroy(g); whole.Release(); b.limb = p.bone; b.setLinvel({ x: vel[0] + w[0], y: vel[1] + w[1], z: vel[2] + w[2] }); b.setAngvel({ x: spin[0], y: spin[1], z: spin[2] }); bodies.push(b);
  });
  PARTS.forEach((p, i) => {
    if (!p.on) return; const s = new J.SwingTwistConstraintSettings(), a = bodies[ORDER[p.on]], b = bodies[i], put = (name, x) => { const t = v(x); s[name] = t; J.destroy(t); }, frame = least(p.along, p.middle), off = [0, 1, 2].map((k) => (joint(p.bone)[k] - joint(p.on)[k]) * K);
    s.mSpace = J.EConstraintSpace_LocalToBodyCOM; const ca = a.localCom(), cb = b.localCom(), at = (name, x, c) => { const t = new J.RVec3(x[0] - c.x, x[1] - c.y, x[2] - c.z); s[name] = t; J.destroy(t); };
    at('mPosition1', off, ca); at('mPosition2', [0, 0, 0], cb); put('mTwistAxis1', p.middle); put('mPlaneAxis1', turn(frame, p.hinge)); put('mTwistAxis2', p.along); put('mPlaneAxis2', p.hinge);
    s.mNormalHalfConeAngle = p.bend * RAD; s.mPlaneHalfConeAngle = p.side * RAD; s.mTwistMinAngle = -p.twist * RAD; s.mTwistMaxAngle = p.twist * RAD; s.mMaxFrictionTorque = p.grip * 0.035;
    for (const m of [s.mSwingMotorSettings, s.mTwistMotorSettings]) { m.mSpringSettings.mFrequency = 5; m.mSpringSettings.mDamping = 1; m.mMinTorqueLimit = -p.grip; m.mMaxTorqueLimit = p.grip; }
    const c = J.castObject(s.Create(J.wrapPointer(a.ptr, J.Body), J.wrapPointer(b.ptr, J.Body)), J.SwingTwistConstraint); J.destroy(s); c.SetNumVelocityStepsOverride(16); c.SetNumPositionStepsOverride(4); sys.AddConstraint(c); joints.push({ c, p, i });
  });
  // the muscles: each joint is asked for the turn it has in `want` (parts' turns against the part they hang from), with a share of its strength
  const q1 = new J.Quat(0, 0, 0, 1), local = (i, from) => { const p = PARTS[i]; return mul(back(from[ORDER[p.on]]), from[i]); }, first = start.map((s) => s.quat);
  const muscles = (share, want) => {
    const on = share > 0.004, state = on ? J.EMotorState_Position : J.EMotorState_Off;
    for (const { c, p, i } of joints) { const g = p.grip * share; for (const m of [c.GetSwingMotorSettings(), c.GetTwistMotorSettings()]) { m.mMinTorqueLimit = -g; m.mMaxTorqueLimit = g; } c.SetSwingMotorState(state); c.SetTwistMotorState(state); if (on && want) { const q = want(i); q1.Set(q[0], q[1], q[2], q[3]); c.SetTargetOrientationBS(q1); } }
  };
  const D = { bodies, hips: hips0.slice(), was: hips0.slice(), age: 0, still: false, speed: 0, landed: 0, group, owner: o.owner, mass };
  let quats = first.map((q) => q.slice()), before = quats, calm = 0, held = 0, vy = vel[1], gone = false;
  const brace = () => { const h = bodies[ORDER.chest].linvel(), f = turn(quats[ORDER.chest], [0, 0, 1]); return h.x * f[0] + h.z * f[2] < 0 ? BRACE.back : BRACE.front; };
  const toward = (a, b, t) => { let d = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3]; const s = d < 0 ? -1 : 1, q = a.map((x, k) => x * (1 - t) + b[k] * s * t), l = Math.hypot(...q); return q.map((x) => x / l); };
  const LET = o.letGo ?? 0.95, want = o.dive ? BRACE.dive : brace(); let firmly = !!o.dive;      // (firmly: a dive holds its shape for as long as it slides)
  let since = o.air ? -1 : 0;      // (in the air the muscles hold: they are let go of from the moment they land)
  D.before = () => {
    if (D.still && bodies[0].isSleeping()) return; if (firmly && D.age > 0.5 && D.speed < 1.6) { firmly = false; since = D.age; } const t = since < 0 || firmly ? 0.28 : D.age - since, k = Math.max(0, 1 - t / LET), share = (o.strength ?? 1) * k * k * 0.8;
    if (t < LET + 0.05) { const w = Math.min(1, t / 0.28); muscles(share, (i) => { const b = want[PARTS[i].bone], a = local(i, first); return b ? toward(a, b, w) : a; }); }
  };
  D.after = (dt) => {
    if (gone) return; const asleep = bodies[0].isSleeping(); D.was = D.hips; before = quats; if (asleep && D.still) { D.speed = 0; D.age += dt; return; }
    const h = bodies[0].translation(); D.hips = [h.x, h.y, h.z]; quats = bodies.map((b) => { const q = b.rotation(); return [q.x, q.y, q.z, q.w]; }); D.age += dt;
    let top = 0; for (const b of bodies) { const u = b.linvel(), w = b.angvel(); top = Math.max(top, Math.hypot(u.x, u.y, u.z), Math.hypot(w.x, w.y, w.z) * 0.14); } const u = bodies[0].linvel(); D.speed = top; if (since < 0 && (u.y > vy + 1 || D.age > 6)) since = D.age; if (firmly && D.age > 5) firmly = false; D.landed = u.y > vy + 1.2 ? Math.max(D.landed, u.y - vy) : D.landed; vy = u.y;
    // what is all but lying still is held back, the more the longer it is so; and then it is
    const slow = D.age > 0.5 && top < 0.7, grip = slow ? Math.min(1, held + dt * 1.6) : Math.max(0, held - dt * 4); if (grip !== held) { held = grip; for (const b of bodies) { b.setLinearDamping(0.06 + held * held * 5); b.setAngularDamping(0.7 + held * held * 11); } }
    calm = D.age > 0.5 && top < 0.09 ? calm + dt : 0; if (calm > 0.35 && !D.still) { D.still = true; for (const b of bodies) b.sleep(); } else if (D.still && top > 0.35) { D.still = false; calm = 0; }
  };
  D.lay = (out, pos, yaw, a = 1) => { const h = [0, 1, 2].map((k) => D.was[k] + (D.hips[k] - D.was[k]) * a); return poseOf(rig, h, a >= 1 ? quats : quats.map((q, i) => toward(before[i], q, a)), pos, yaw, K, out); };
  D.at = (a = 1) => [0, 1, 2].map((k) => D.was[k] + (D.hips[k] - D.was[k]) * a);
  D.lying = () => lying(quats);
  // a blow: what a light part cannot take (more than fourteen metres a second of it) goes on into the chest, as it does through a neck or an arm
  D.push = (part, j, point) => {
    const b = bodies[ORDER[part] ?? ORDER.chest], chest = bodies[ORDER.chest], take = Math.min(1, b.mass() * 14 / (Math.hypot(...j) || 1)), of = (k) => ({ x: j[0] * k, y: j[1] * k, z: j[2] * k });
    if (point) b.applyImpulseAtPoint(of(take), { x: point[0], y: point[1], z: point[2] }); else b.applyImpulse(of(take)); if (take < 1) chest.applyImpulse(of(1 - take)); b.wakeUp(); D.still = false; calm = 0;
  };
  D.part = (name) => bodies[ORDER[name]];
  D.slick = (f) => { for (const b of bodies) W.call.SetFriction(W.bi, b.id, f); };
  D.wake = () => { D.still = false; calm = 0; for (const b of bodies) b.wakeUp(); };
  D.destroy = () => { if (gone) return; gone = true; W.parts.delete(D); for (const { c } of joints) { sys.RemoveConstraint(c); } for (const b of bodies) P.remove(b); table.Release(); J.destroy(q1); };
  W.parts.add(D); if (o.hit) D.push(o.hit.part || 'chest', o.hit.push, o.hit.point); return D;
}

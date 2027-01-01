// A small sailing boat, as the physics sees it: a loose body that floats (float.js), pushed along by its sail, held from slipping
// sideways by its keel, turned by its rudder. It has the same handles as a car (car.js), so whatever drives a car, a person's stick, a
// bot, a race through gates, a camera that chases, drives a boat. It draws nothing and runs with no screen.
//
//   const boat = createBoat(P, body, { size: [w, h, d], power, top, turn, wind, draught, float });     float: createFloat's, which holds it up
//   boat.step(dt, throttle (-1..1: backwards it is rowed), steer (-1..1, right is positive), slow)      before each physics step
//   boat.speed (m/s, forward positive)   boat.yaw()   boat.heel (radians, to the right positive)   boat.trim (how full the sail stands, 0..1)
//
// The keel pushes below the boat's weight and the sail above it, so it leans outwards in a turn and away from the wind, and rights
// itself. `wind` is how much the wind has to say: at 0 it sails as well in any direction, at 1 hardly at all straight into the wind.
// `by`: what moves it, if not a sail: 'engine', or 'pole', pushed against the bottom in strokes with a glide after each. The wind has no say then.
import { clamp } from '../math.js';

const rot = (q, v) => { const x = v[0], y = v[1], z = v[2], ix = q.w * x + q.y * z - q.z * y, iy = q.w * y + q.z * x - q.x * z, iz = q.w * z + q.x * y - q.y * x, iw = -q.x * x - q.y * y - q.z * z; return [ix * q.w - iw * q.x - iy * q.z + iz * q.y, iy * q.w - iw * q.y - iz * q.x + ix * q.z, iz * q.w - iw * q.z - ix * q.y + iy * q.x]; };
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], sm = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

export function createBoat(P, body, o = {}) {
  const [w, , d] = o.size || [1.4, 1, 4.2], mass = body.mass() || o.mass || 200, F = o.float, W = F.waves, draught = o.draught ?? clamp(0.055 * d, 0.12, 0.8);
  const held = F.add(body, { size: [w, Math.min(o.size?.[1] ?? 1, d * 0.3), d] }, { hull: { length: d, beam: w, draught }, ballast: 0.7, mass });      // (a boat that waits to be brought weighs nothing to the physics until then)
  const C = { body, boat: true, speed: 0, grounded: 4, steer: 0, power: o.power ?? 3.2, top: o.top ?? 7.5, turn: o.turn ?? 1, wheels: [], heel: 0, trim: 0.5, up: 1, draught, windy: o.by === 'engine' || o.by === 'pole' ? 0 : o.wind ?? 0.25, held, by: o.by || 'sail', engine: o.by === 'engine' ? 'slow' : null, stroke: 0 };
  // where the wind goes and how hard it blows (metres a second): the wind that raised the waves, and in still water a light air from the same quarter
  C.wind = [Math.sin(W.direction), Math.cos(W.direction), Math.max(3, W.wind)];
  body.setLinearDamping(0); body.setAngularDamping(0.25);
  for (let i = 0; i < body.numColliders(); i++) body.collider(i).setFriction(0.2);      // (run ashore, it slides off again)
  const inertia = mass * (d * d + w * w) / 12 + 1e-6, roll = mass * w * w / 6;

  C.step = (dt, throttle = 0, steer = 0, slow = false) => {
    const q = body.rotation(), v = body.linvel(), om = body.angvel(), c = body.worldCom(), up = rot(q, [0, 1, 0]), f0 = rot(q, [0, 0, 1]), l = Math.hypot(f0[0], f0[2]) || 1, fw = [f0[0] / l, 0, f0[2] / l], rt = [-fw[2], 0, fw[0]];      // (ahead and to the right, laid level; right of +z is -x)
    C.up = up[1]; C.steer += clamp(clamp(steer, -1, 1) - C.steer, -dt * 3.5, dt * 3.5); const wet = clamp(held.under * 1.6, 0, 1); C.grounded = held.wet ? 4 : 0;
    // what it does is measured against the water it lies in, which in a river goes somewhere itself
    const run = W.current ? W.current(c.x, c.z) : null, vx = v.x - (run ? run[0] : 0), vz = v.z - (run ? run[1] : 0); C.speed = vx * fw[0] + vz * fw[2]; const side = vx * rt[0] + vz * rt[2], sp = Math.abs(C.speed);
    // the wind over the boat, and what the sail makes of it: nothing within a hand's breadth of the wind's eye, most with the wind on the beam or a little behind it
    const off = Math.acos(clamp(C.wind[0] * fw[0] + C.wind[1] * fw[2], -1, 1)), polar = 0.12 + 0.88 * sm(2.75, 2.05, off) * (1 - 0.16 * sm(0.7, 0, off)), drive = 1 - C.windy + C.windy * polar * 1.12, from = Math.sign(C.wind[0] * rt[0] + C.wind[1] * rt[2]) || 1;      // (off: 0 with the wind dead behind, pi straight into it)
    throttle = clamp(throttle, -1, 1); const sail = slow ? 0 : Math.max(0, throttle); C.trim += (sail - C.trim) * Math.min(1, dt * 2.5);
    const best = C.top * (0.6 + 0.4 * drive); let push = 0; if (sail > 0) push = sail * C.power * drive * clamp(1 - Math.max(0, C.speed / best) ** 2, -0.4, 1); else if (throttle < 0) push = throttle * C.power * 0.5 * Math.max(0, 1 + C.speed / (C.top * 0.25));
    let full = sail; if (C.by === 'pole') { C.stroke = throttle ? (C.stroke + dt / 2.6) % 1 : 0; if (C.stroke < 0.55) push *= Math.sin(C.stroke / 0.55 * Math.PI) * 2.85; else push = full = 0; }      // (as much in all as if it were pushed the whole time)
    const drag = C.speed * ((1 - full) * (0.10 + 0.04 * sp) + (slow ? 0.55 : 0)), along = (push - drag) * mass * wet, keel = -side * (1.7 + 0.35 * sp) * mass * wet;      // (with the sail full the water's drag is already in `best`, the speed at which the two come out even)
    // the keel's push is taken well below the boat's weight and the sail's above it: that is what makes it lean
    const low = -0.10 - draught * 0.5, high = Math.min(1.3, d * 0.28), lean = from * C.windy * 1.25 * C.trim * Math.sin(off) * clamp(C.wind[2] / 9, 0.3, 1) * Math.max(0, up[1]) ** 3 * mass * wet;      // (lean: the part of the wind's push that goes sideways; a sail that leans over lets the wind go)
    const fx = fw[0] * along + rt[0] * keel, fz = fw[2] * along + rt[2] * keel; body.applyImpulse({ x: fx * dt, y: 0, z: fz * dt }, true);
    // a push sideways at a height h above the weight turns the boat about its length: r x F with r = (0, h, 0)
    const sx = rt[0] * keel, sz = rt[2] * keel, tx = low * sz + high * rt[2] * lean, tz = -low * sx - high * rt[0] * lean;
    // the rudder: how fast it should be turning, and what brings it there. It bites with speed, and a little while the sail draws at a standstill
    const bite = sm(0, C.top * 0.45, sp) * 0.82 + 0.18 * Math.max(sail, throttle < 0 ? 0.8 : 0), want = -C.steer * C.turn * 1.05 * bite * (C.speed < -0.3 ? -1 : 1), ty = (want - om.y) * inertia * 3.2 * wet;
    body.applyTorqueImpulse({ x: (tx - dot([om.x, om.y, om.z], fw) * fw[0] * roll * 1.6) * dt, y: ty * dt, z: (tz - dot([om.x, om.y, om.z], fw) * fw[2] * roll * 1.6) * dt }, true);
    if (up[1] < 0.35) { const k = mass * 6 * dt * w; body.applyTorqueImpulse({ x: (up[2] * -1) * k, y: 0, z: up[0] * k }, true); }      // over on its side: its lead brings it up again
    C.heel = Math.atan2(-(up[0] * rt[0] + up[2] * rt[2]), up[1]) * -1;
  };
  // put it somewhere, upright, at rest, afloat: the height asked for is not kept, it lies where the water is
  C.place = (x, y, z, yaw = 0) => { const s = F.heightAt(x, z); body.setTranslation({ x, y: (Number.isFinite(s) ? s : y) - draught, z }, true); body.setRotation({ x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) }, true); body.setLinvel({ x: 0, y: 0, z: 0 }, true); body.setAngvel({ x: 0, y: 0, z: 0 }, true); C.steer = 0; };
  C.yaw = () => { const f = rot(body.rotation(), [0, 0, 1]); return Math.atan2(f[0], f[2]); };
  return C;
}

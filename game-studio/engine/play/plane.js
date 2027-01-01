// An aeroplane, the arcade way: it always flies, at a speed between slow and boost; the stick banks it into turns and tips its
// nose up or down; it cannot stall. The body is a loose rigid body with no weight whose velocity and attitude are set every
// step, so that it still collides: running into the ground, the water or anything solid is a crash, which the game hears about.
// It draws nothing and runs with no screen.
//
//   const plane = createPlane(P, body, { speed, boost, turn, climb });
//   plane.step(dt, turn (-1..1, right is positive), pitch (-1..1, up is positive), fast, slow)   before each physics step
//   plane.speed, plane.yaw, plane.pitch, plane.roll, plane.crashed -> true for the step in which it hit something
import { clamp } from '../math.js';

export function createPlane(P, body, o = {}) {
  const C = { body, cruise: o.speed ?? 26, boost: o.boost ?? 40, turn: o.turn ?? 1.1, climb: o.climb ?? 0.6, speed: o.speed ?? 26, yaw: o.yaw || 0, pitch: 0, roll: 0, crashed: false, last: null };
  body.setGravityScale(0, true); body.setLinearDamping(0); body.setAngularDamping(0); body.setCcdEnabled?.(true);
  const aim = () => { const cp = Math.cos(C.pitch); return [Math.sin(C.yaw) * cp, Math.sin(C.pitch), Math.cos(C.yaw) * cp]; };
  const attitude = () => {                                      // yaw about y, then pitch about the wing, then roll about the nose
    const hy = C.yaw / 2, hp = -C.pitch / 2, hr = C.roll / 2, qy = { x: 0, y: Math.sin(hy), z: 0, w: Math.cos(hy) }, qp = { x: Math.sin(hp), y: 0, z: 0, w: Math.cos(hp) }, qr = { x: 0, y: 0, z: Math.sin(hr), w: Math.cos(hr) };
    const mul = (a, b) => ({ x: a.w * b.x + a.x * b.w + a.y * b.z - a.z * b.y, y: a.w * b.y - a.x * b.z + a.y * b.w + a.z * b.x, z: a.w * b.z + a.x * b.y - a.y * b.x + a.z * b.w, w: a.w * b.w - a.x * b.x - a.y * b.y - a.z * b.z });
    return mul(mul(qy, qp), qr);
  };
  C.step = (dt, turn = 0, pitch = 0, fast = false, slow = false) => {
    // what it was told to do last step, against what the physics let it do: a sudden loss of speed is a collision
    const v = body.linvel(); C.crashed = false;
    if (C.last) { const lost = Math.hypot(v.x - C.last[0], v.y - C.last[1], v.z - C.last[2]); if (lost > Math.max(5, C.speed * 0.3)) C.crashed = true; }
    const want = fast ? C.boost : slow ? C.cruise * 0.6 : C.cruise; C.speed += clamp(want - C.speed, -dt * 9, dt * 12);
    turn = clamp(turn, -1, 1); pitch = clamp(pitch, -1, 1);
    C.roll += (turn * 0.95 - C.roll) * Math.min(1, dt * 3.4);                                  // it leans into the turn
    C.yaw -= C.roll / 0.95 * C.turn * dt;                                                      // and turns as far as it leans (right is towards -x when facing +z)
    C.pitch += (pitch * C.climb - C.pitch) * Math.min(1, dt * 2.6);
    const f = aim(); C.last = [f[0] * C.speed, f[1] * C.speed, f[2] * C.speed];
    body.setLinvel({ x: C.last[0], y: C.last[1], z: C.last[2] }, true); body.setAngvel({ x: 0, y: 0, z: 0 }, true); body.setRotation(attitude(), true);
  };
  // put it somewhere in the air, level, on a heading
  C.place = (x, y, z, yaw = 0) => { C.yaw = yaw; C.pitch = 0; C.roll = 0; C.speed = C.cruise; C.last = null; C.crashed = false; body.setTranslation({ x, y, z }, true); body.setRotation(attitude(), true); body.setLinvel({ x: 0, y: 0, z: 0 }, true); body.setAngvel({ x: 0, y: 0, z: 0 }, true); };
  return C;
}

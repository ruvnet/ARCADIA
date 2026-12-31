// The ski that tows somebody into waves: where it is and which way it points, worked out from what its surfer is doing. It is of the game, not of the picture: it steps with the game, so a check
// sees the same ski as a phone does; surf/skiview.js draws it. Nothing here pushes anybody: ride.js moves whoever is towed, and the ski keeps the rope's length ahead of them.
//
//   const K = createSki(W, R, { rope })      W: the sea (its waves and its level), R: the ride of whoever it tows      K.step(dt, t)
//   K.x, y, z, yaw, pitch, roll, speed      K.rope: true while somebody hangs on it      K.mode: 'by' (waiting beside them) 'pull' 'off' (away over the shoulder of the wave) 'fetch' (to whoever fell)
import { SKI } from './skimodel.js';
import { clamp } from '../math.js';

const turn = (a, b) => { let d = (a - b) % 6.283185; if (d > 3.141593) d -= 6.283185; if (d < -3.141593) d += 6.283185; return d; }, S = {};
export function createSki(W, R, o = {}) {
  const rope = o.rope ?? SKI.rope, K = { x: R.x, y: 0, z: R.z, yaw: 0, pitch: 0, roll: 0, speed: 0, vx: 0, vz: 0, rope: false, mode: 'by', spray: 0, t: 0 }; let was = '', lean = 0;
  const lie = (t, dt) => { W.at(K.x, K.z, t, S); const n = S.n, f = [Math.sin(K.yaw), Math.cos(K.yaw)], along = n[0] * f[0] + n[2] * f[1], across = n[0] * f[1] - n[2] * f[0], k = dt > 0 ? Math.min(1, dt * 7) : 1; K.y += (S.y - K.y) * (dt > 0 ? Math.min(1, dt * 14) : 1); K.pitch += (Math.atan2(along, n[1]) * 0.9 - 0.05 * Math.min(1, K.speed / 9) - K.pitch) * k; K.roll += (Math.atan2(across, n[1]) * 0.9 + lean - K.roll) * k; };
  // towards a place, as a ski goes: it turns no faster than its pace lets it, and slows as it comes there
  const go = (dt, tx, tz, most, near = 2.5) => { const dx = tx - K.x, dz = tz - K.z, d = Math.hypot(dx, dz), want = d < near ? 0 : Math.min(most, 1.6 + d * 0.9), yaw = d > 0.6 ? Math.atan2(dx, dz) : K.yaw, by = clamp(turn(yaw, K.yaw), -dt * 2.4, dt * 2.4); K.yaw += by; lean = clamp(-by / Math.max(dt, 1e-4) * 0.13, -0.4, 0.4) * Math.min(1, K.speed / 6); K.speed += clamp(want - K.speed, -dt * 9, dt * 6.5); K.vx = Math.sin(K.yaw) * K.speed; K.vz = Math.cos(K.yaw) * K.speed; K.x += K.vx * dt; K.z += K.vz * dt; };
  K.was = [K.x, K.y, K.z, K.yaw, K.pitch, K.roll];      // (where it was a step ago: a picture between two steps lies between the two)
  K.step = (dt, t) => {
    const b = R.wave?.b || R.spot.b, sd = b.both ? R.side : 1, st = R.state; K.t += dt; const p = K.was; p[0] = K.x; p[1] = K.y; p[2] = K.z; p[3] = K.yaw; p[4] = K.pitch; p[5] = K.roll;
    if (st === 'tow') {      // the rope's length ahead of them, the way they are going
      const v = Math.hypot(R.vx, R.vz), fx = v > 0.4 ? R.vx / v : b.Sx * sd, fz = v > 0.4 ? R.vz / v : b.Sz * sd, tx = R.x + fx * rope, tz = R.z + fz * rope, k = was === 'tow' ? Math.min(1, dt * 6) : Math.min(1, dt * 2.5); K.x += (tx - K.x) * k; K.z += (tz - K.z) * k; const by = clamp(turn(Math.atan2(fx, fz), K.yaw), -dt * 4, dt * 4); K.yaw += by; lean = 0; K.speed += (v - K.speed) * Math.min(1, dt * 4); K.vx = fx * K.speed; K.vz = fz * K.speed; K.rope = Math.hypot(K.x - R.x, K.z - R.z) > rope * 0.6; K.mode = 'pull';
    } else if (st === 'catch' || st === 'rise' || st === 'ride' || st === 'air') {      // away: on along the crest and out to sea over the shoulder, where the wave has not yet stood up
      K.rope = false; K.mode = 'off'; const w = R.wave, far = w ? Math.min(w.L * 0.9, 70) + 40 : 60; go(dt, R.spot.x + b.Sx * sd * far - b.Fx * 34, R.spot.z + b.Sz * sd * far - b.Fz * 34, 17, 6);
    } else if (st === 'lost' || st === 'back') { K.rope = false; K.mode = 'fetch'; go(dt, R.x - b.Fx * 3, R.z - b.Fz * 3, 19, 3.5);      // to whoever fell
    } else {      // waiting: beside them, a few lengths to seaward and along, its nose to the open sea; brought there at once when they are (the curtain has just been drawn)
      K.rope = false; K.mode = 'by'; const tx = R.x - b.Fx * 3.2 + b.Sx * sd * 4.6, tz = R.z - b.Fz * 3.2 + b.Sz * sd * 4.6; if (was === 'back' || was === '' || Math.hypot(tx - K.x, tz - K.z) > 60) { K.x = tx; K.z = tz; K.yaw = Math.atan2(b.Sx * sd - b.Fx * 0.4, b.Sz * sd - b.Fz * 0.4); K.speed = 0; K.vx = K.vz = 0; lie(t, 0); p[0] = K.x; p[1] = K.y; p[2] = K.z; p[3] = K.yaw; p[4] = K.pitch; p[5] = K.roll; } else go(dt, tx, tz, 5, 1.2);
    }
    lie(t, dt); K.spray = Math.min(1, K.speed / 12); was = st; return K;
  };
  K.step(0, o.t || 0); return K;
}

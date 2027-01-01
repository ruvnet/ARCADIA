// How a board goes down a mountain, as plain numbers: nothing here knows of a game or of a picture.
//
//   const R = createRide({ height(x, z), x, z, yaw, features, hits, seed })      features: what stands on the slope to be used: kickers and rails (features.js)      hits(p, d, far) -> is something solid there
//   R.step(dt, { steer -1..1, pitch -1..1 (forward is +), brake, a, b, tuck })
//   R.at, R.was      [x, y, z, the board's way x y z, straight off it x y z, lean, how low, spin, flip, 0]      now and a step ago, for whoever draws it
//   R.state      'stand' | 'ride' | 'air' | 'rail' | 'lost'      R.speed      R.events      what has happened since it was last asked: [{ k, ... }] (take() empties it)
//
// On the snow the board runs where it points and holds sideways by its edge, as long as it is not asked for more than an edge can hold: then it skids, throws snow and loses speed. Gravity pulls it down the
// slope, the air holds it back with the square of its speed, less when they are tucked. Where the ground falls away faster than they fall, they fly. In the air the stick turns them round and over, a
// button takes hold of the board. They land well when the board lies along the way they are going and along the slope; landed across it, they skid; worse, and they fall.
import { clamp } from '../math.js';
const G = 9.81, FLY = 8.4, PI = Math.PI, TAU = PI * 2, wrap = (a) => a - TAU * Math.round(a / TAU), sm = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const HOLDS = ['indy', 'nose', 'tail', 'mute', 'stale'];      // (none, forward, back, one side, the other)
export function createRide(o) {
  const features = o.features || [], high = (x, z) => { let y = o.height(x, z); for (const f of features) if (f.rise) { const h = f.rise(x, z); if (h != null && h > y) y = h; } return y; };
  const R = { x: o.x, z: o.z, y: 0, vx: 0, vy: 0, vz: 0, yaw: o.yaw || 0, lean: 0, low: 0, charge: 0, spin: 0, flip: 0, spun: 0, flipped: 0, state: 'stand', t: 0, air: 0, top: 0, speed: 0, skid: 0, grab: 0, gk: null, holds: [], held: 0, side: 1, rail: null, far: 0, drop: 0, fastest: 0, events: [], at: new Float64Array(14), was: new Float64Array(14), n: [0, 1, 0] };
  const under = (x, z) => { const y = o.height(x, z); let on = null, top = y; for (const f of features) if (f.rise) { const h = f.rise(x, z); if (h != null && h > top) { top = h; on = f; } } return on; }, normal = (x, z, e = 0.45) => { const k = under(x, z), hi = k ? (x1, z1) => k.rise(x1, z1, true) : (x1, z1) => o.height(x1, z1), a = hi(x + e, z) - hi(x - e, z), b = hi(x, z + e) - hi(x, z - e), l = Math.hypot(a, 2 * e, b); return [-a / l, 2 * e / l, -b / l]; }, say = (k, d) => R.events.push({ k, ...(d || {}) }); R.take = () => R.events.splice(0); R.height = high; R.y = high(R.x, R.z); const start = R.y; let pressed = false, heldB = false, stood = 0;
  const put = () => { const [nx, ny, nz] = R.n, h = [Math.sin(R.yaw), 0, Math.cos(R.yaw)], d = h[0] * nx + h[2] * nz, f = [h[0] - nx * d, -ny * d, h[2] - nz * d], l = Math.hypot(...f) || 1; R.was.set(R.at); R.at.set([R.x, R.y, R.z, f[0] / l, f[1] / l, f[2] / l, nx, ny, nz, R.lean, R.low, R.spin, R.flip, 0]); };
  put(); put();
  function lose(why) { if (R.state === 'lost') return; R.state = 'lost'; R.t = 0; R.grab = 0; R.gk = null; R.rail = null; say('lost', { why, speed: R.speed }); }
  function fly(pop) { R.state = 'air'; R.air = 0; R.top = 0; R.spin = R.flip = R.spun = R.flipped = 0; R.holds = []; R.held = 0; R.from = [R.x, R.y, R.z]; R.hop = pop; R.turning = R.over = 0; say('off', { pop }); }
  function land(n) {
    // how far the board is from lying along the way they go, either end first, and from lying on the snow
    const way = Math.atan2(R.vx, R.vz), off = wrap(R.yaw + R.spin - way), half = Math.round(off / PI), miss = Math.abs(off - half * PI), over = Math.abs(wrap(R.flip)), hard = -(R.vx * n[0] + R.vy * n[1] + R.vz * n[2]), flat = R.speed < 4, d = { spin: Math.round(Math.abs(R.spun) / PI), flip: Math.round(R.flipped / TAU), grabs: R.holds.slice(), held: R.held, air: R.air, high: R.top, hop: R.hop && R.top < 1.2, long: Math.hypot(R.x - R.from[0], R.z - R.from[2]), clean: miss < 0.42 && over < 0.5 && !R.grab, hard };
    R.yaw = wrap(R.yaw + R.spin); R.spin = R.flip = 0; R.grab = 0; R.gk = null;
    if (!flat && (miss > 1.05 || over > 0.95 || hard > 15.5)) { lose(over > 0.95 ? 'over' : hard > 15.5 ? 'hard' : 'across'); return; }
    const k = R.vx * n[0] + R.vy * n[1] + R.vz * n[2]; R.vx -= n[0] * k; R.vy -= n[1] * k; R.vz -= n[2] * k; if (miss > 0.42) { const q = 1 - 0.35 * sm(0.42, 1.05, miss); R.vx *= q; R.vy *= q; R.vz *= q; } R.state = 'ride'; R.t = 0; R.low = Math.min(1, 0.35 + hard * 0.05); say('down', d);
  }
  R.step = (dt, i) => {
    R.t += dt; const press = i.a && !pressed, let1 = !i.a && pressed; pressed = !!i.a;
    if (R.state === 'stand') { R.n = normal(R.x, R.z); R.y = high(R.x, R.z); R.speed = 0; if (i.a || Math.abs(i.steer) > 0.3 || i.pitch > 0.3) stood += dt; if (stood > 0.05) { R.state = 'ride'; R.t = 0; stood = 0; R.vx = Math.sin(R.yaw) * 3.5; R.vz = Math.cos(R.yaw) * 3.5; say('go'); } put(); return; }
    if (R.state === 'lost') {      // down, and sliding; then up again and on
      R.n = normal(R.x, R.z); const k = Math.exp(-dt * 1.5); R.vx *= k; R.vz *= k; R.vy -= G * dt; R.x += R.vx * dt; R.z += R.vz * dt; R.y += R.vy * dt; const g = high(R.x, R.z); if (R.y < g) { R.y = g; R.vy = 0; } R.speed = Math.hypot(R.vx, R.vz); R.lean *= k; if (R.t > 2.1) { R.state = 'ride'; R.t = 0; const d = Math.atan2(R.n[0], R.n[2]); R.yaw = Number.isFinite(d) ? d : R.yaw; R.vx = Math.sin(R.yaw) * 4; R.vz = Math.cos(R.yaw) * 4; R.vy = 0; say('up'); } put(); return;
    }
    if (R.state === 'rail') {      // along a rail: speed kept, less a little; off at its end, or by a jump
      const f = R.rail; R.along += R.go * dt; R.go = Math.max(3, R.go - 0.5 * dt); R.low += (0.45 - R.low) * Math.min(1, dt * 8); R.spin += (Math.round((R.spin + i.steer * 1.2) / (PI / 2)) * (PI / 2) * 0.9 - R.spin) * Math.min(1, dt * 7); const p = f.on(R.along), out = R.along < 0 || R.along > f.long; if (i.a) R.charge = Math.min(1, R.charge + dt * 2.2);
      R.x = p[0]; R.y = p[1]; R.z = p[2]; R.vx = f.way[0] * R.go * R.dir; R.vz = f.way[2] * R.go * R.dir; R.vy = f.way[1] * R.go * R.dir; R.speed = R.go; R.grind = (R.grind || 0) + dt; if (out || let1) { const long = R.grind; R.rail = null; R.off = R.t; R.yaw = wrap(R.yaw + R.spin); const keep = R.charge; R.charge = 0; fly(let1); R.vy += let1 ? 2.6 + 2.2 * keep : 0.6; say('rail', { secs: long }); } put(); return;
    }
    const h = [Math.sin(R.yaw), Math.cos(R.yaw)];
    if (R.state === 'ride') {
      const n = R.n = normal(R.x, R.z), d = h[0] * n[0] + h[1] * n[2], f0 = [h[0] - n[0] * d, -n[1] * d, h[1] - n[2] * d], l = Math.hypot(...f0) || 1, f = [f0[0] / l, f0[1] / l, f0[2] / l], r = [n[1] * f[2] - n[2] * f[1], n[2] * f[0] - n[0] * f[2], n[0] * f[1] - n[1] * f[0]];
      let vf = R.vx * f[0] + R.vy * f[1] + R.vz * f[2], vs = R.vx * r[0] + R.vy * r[1] + R.vz * r[2]; const sp = Math.hypot(vf, vs);
      // turning: the harder the slower they go; and a board left alone looks for the way down
      const want = clamp(i.steer, -1, 1); R.lean += (want - R.lean) * Math.min(1, dt * 6.5); const down = Math.atan2(n[0], n[2]), steep = Math.hypot(n[0], n[2]); R.yaw = wrap(R.yaw + (R.lean * (1.05 + 9 / (sp + 4)) + (Math.abs(want) < 0.1 && sp < 9 ? clamp(wrap(down - R.yaw), -1, 1) * steep * 1.6 : 0)) * dt);
      const tuck = i.tuck || (i.pitch > 0.5 ? 1 : 0), stop = i.brake || (i.pitch < -0.5 ? 1 : 0); R.charge = i.a ? Math.min(1, R.charge + dt * 1.9) : R.charge; R.low += (Math.max(R.charge * 0.95, tuck * 0.75, Math.abs(R.lean) * 0.35) - R.low) * Math.min(1, dt * 9);
      // what pulls, what holds back
      vf += -G * f[1] * dt; vs += -G * r[1] * dt; const drag = (tuck ? 0.0034 : 0.0052) * sp, rub = 0.045 * G * n[1]; const slow = (drag + (sp > 0.05 ? rub / sp : 0)) * dt; vf -= vf * Math.min(1, slow); vs -= vs * Math.min(1, slow);
      const hold = (12.5 + 4 * n[1]) * dt, slip = clamp(vs * Math.min(1, dt * 9), -hold, hold); vs -= slip; R.skid = Math.min(1.5, Math.abs(vs) / 5 + Math.abs(slip) / dt / 26 * sm(5, 14, sp)); if (Math.abs(vs) > 2) { const q = Math.min(1, dt * 0.5); vf -= vf * q; } if (stop) { const q = Math.min(1, 7.5 * dt / Math.max(0.5, sp)); vf -= vf * q; vs -= vs * q; R.skid = Math.max(R.skid, sm(1, 9, sp)); }
      R.vx = f[0] * vf + r[0] * vs; R.vy = f[1] * vf + r[1] * vs; R.vz = f[2] * vf + r[2] * vs; R.speed = Math.hypot(vf, vs); if (vf < -1.5) { R.yaw = wrap(R.yaw + PI); R.lean = -R.lean; }
      const px = R.x, pz = R.z, go = [R.vx * dt, R.vy * dt, R.vz * dt]; if (o.hits && R.speed > 3 && o.hits([R.x, R.y + 0.7, R.z], [R.vx / R.speed, 0, R.vz / R.speed], R.speed * dt + 0.45)) { R.vx *= -0.25; R.vz *= -0.25; lose('hit'); put(); return; }
      R.x += go[0]; R.z += go[2]; R.y += go[1]; const g = high(R.x, R.z), free = R.y - 0.5 * G * dt * dt; R.far += Math.hypot(R.x - px, R.z - pz);
      if (let1) { const c = R.charge; R.charge = 0; const pop = 2.7 + 3.3 * c; R.y = Math.max(R.y, g); R.vx += n[0] * pop; R.vy += n[1] * pop; R.vz += n[2] * pop; fly(true); R.y += 0.03; }
      else if (free > g + 0.05 && R.speed > 5) { R.charge *= 0.5; fly(false); }      // (the ground has gone from under them)
      else { R.y = g; }
    } else {      // in the air
      R.air += dt; R.vy -= FLY * dt; const v = Math.hypot(R.vx, R.vz), ax = R.vx / (v || 1), az = R.vz / (v || 1), q = Math.min(1, dt * 0.02 * v); R.vx -= R.vx * q * 0.3; R.vz -= R.vz * q * 0.3; R.x += R.vx * dt; R.y += R.vy * dt; R.z += R.vz * dt; R.speed = v; R.far += v * dt; void ax; void az; const g = high(R.x, R.z), up = R.y - g; R.top = Math.max(R.top, up);
      if (i.b) { if (!heldB) R.gk = HOLDS[i.pitch > 0.45 ? 1 : i.pitch < -0.45 ? 2 : i.steer > 0.45 ? 3 : i.steer < -0.45 ? 4 : 0]; R.grab = Math.min(1, R.grab + dt * 6); R.held += dt; if (R.grab > 0.6 && R.gk && !R.holds.includes(R.gk)) R.holds.push(R.gk); } else R.grab = Math.max(0, R.grab - dt * 7); if (!i.b && R.grab <= 0) R.gk = null;
      // round and over; and when nothing is asked and the snow comes near, the board comes round by itself to lie along their way
      const n = normal(R.x, R.z, 0.8), close = R.vy - (R.vx * -n[0] + R.vz * -n[2]) / Math.max(0.3, n[1]), left = close < -0.1 ? up / -close : 9, free = Math.abs(i.steer) < 0.25 && Math.abs(i.pitch) < 0.25;
      R.turning += (clamp(i.steer, -1, 1) * 6.4 - R.turning) * Math.min(1, dt * (free ? 5 : 7)); const over = !i.b && Math.abs(i.pitch) > 0.45 && (up > 1.1 || Math.abs(R.flip) > 0.6) ? -Math.sign(i.pitch) * 5.6 : 0; R.over += (over - R.over) * Math.min(1, dt * 6); let turn = R.turning * dt, roll = R.over * dt;
      if (free || left < 0.18) { const way = Math.atan2(R.vx, R.vz), off = wrap(R.yaw + R.spin - way), to = Math.round(off / PI) * PI - off, near = sm(0.75, 0.1, left); turn += to * Math.min(1, dt * 9 * near) * (free ? 1 : 0.4); } if (!over) { const a = wrap(R.flip), near = sm(1.1, 0.15, left); roll += -a * Math.min(1, dt * (3 + 9 * near)) * (Math.abs(a) < 1.9 ? 1 : 0); if (Math.abs(a) >= 1.9) roll += Math.sign(R.over || R.flip) * 5.2 * dt; }
      R.spin += turn; R.spun += turn; R.flip += roll; R.flipped += roll; R.low += (0.35 + 0.4 * R.grab - R.low) * Math.min(1, dt * 6); R.lean *= 1 - Math.min(1, dt * 4); R.n = R.n.map((a, k) => a + (n[k] - a) * Math.min(1, dt * (left < 0.5 ? 5 : 1.2))); { const l = Math.hypot(...R.n) || 1; R.n = R.n.map((a) => a / l); }
      for (const f of features) if (f.catches && R.vy < 1.5 && (R.off == null || R.air > 0.25)) { const c = f.catches(R.x, R.y, R.z); if (c && Math.abs(Math.cos(R.yaw + R.spin - f.yaw)) >= 0 && Math.abs(R.vx * f.way[0] + R.vz * f.way[2]) > 0.75 * v) { const way = { spin: Math.round(Math.abs(R.spun) / PI), flip: Math.round(R.flipped / TAU), grabs: R.holds.slice(), held: R.held, air: R.air, high: R.top, hop: R.hop && R.top < 1.2, clean: true }; R.state = 'rail'; R.t = 0; R.rail = f; R.along = c.along; R.dir = R.vx * f.way[0] + R.vz * f.way[2] >= 0 ? 1 : -1; if (R.dir < 0) { R.state = 'air'; break; } R.go = v; R.grind = 0; R.spin = wrap(R.spin); R.flip = 0; R.grab = 0; R.gk = null; R.charge = 0; say('on', way); break; } }
      if (R.state === 'air' && R.y <= g) { R.y = g; land(n); }
    }
    heldB = !!i.b; R.fastest = Math.max(R.fastest, R.speed); R.drop = start - R.y; put(); void press;
  };
  R.toStart = (x, z, yaw) => { R.x = x; R.z = z; R.yaw = yaw; R.vx = R.vy = R.vz = 0; R.y = high(x, z); R.n = normal(x, z); R.state = 'stand'; R.t = 0; R.spin = R.flip = R.lean = R.low = R.charge = 0; R.rail = null; put(); put(); };
  return R;
}

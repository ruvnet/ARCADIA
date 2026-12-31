// Walking and running that keep their feet where they were put.
//
// A clip of a walk is made for one pace and one length of leg; at any other the feet slide. Here nothing is played back: each foot is
// set down somewhere in the world, stays there while the body passes over it (first on the heel, then flat, then up on the ball), and
// swings to where the body is going to be. The legs are bent to reach their feet, and hips, trunk and arms go with them. So it holds at
// any pace from a stroll to a run, sideways and backwards, round corners, on a slope and on stairs, for any length of leg.
//
//   const g = createGait(rig);                     rig: a skeleton (rig.js makeRig, a designed character's, a person's from a file)
//   g.step(dt, { x, y, z, yaw, tall, grounded, ground })   once a drawn frame, where the figure stands now. ground(x, z, y) -> height, if there is one
//   g.lay(pose, legs, upper)                       turns a pose (rig.js createPose) towards the walk; the two shares are 0..1
//   g.struck                                       the feet that came down in the last step: [{ side, x, z, speed }]
//
// Lengths, times and angles are those of people walking and running, from memory of the usual tables of gait, and rounded: at 1.4 m/s a
// stride of about 1.4 m, 61% of it on the ground; at 4.4 m/s about 2.7 m, 36%.
import { BONE } from './rig.js';

const PI = Math.PI, TAU = PI * 2, DEG = PI / 180;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), mix = (a, b, t) => a + (b - a) * t, sst = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const wrap = (d) => { d = (d + PI) % TAU; if (d < 0) d += TAU; return d - PI; };
const mul = (a, b) => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
const inv = (q) => [-q[0], -q[1], -q[2], q[3]], qx = (a) => [Math.sin(a / 2), 0, 0, Math.cos(a / 2)], qy = (a) => [0, Math.sin(a / 2), 0, Math.cos(a / 2)], qz = (a) => [0, 0, Math.sin(a / 2), Math.cos(a / 2)];
const turn = (q, v) => { const [x, y, z, w] = q, tx = 2 * (y * v[2] - z * v[1]), ty = 2 * (z * v[0] - x * v[2]), tz = 2 * (x * v[1] - y * v[0]); return [v[0] + w * tx + y * tz - z * ty, v[1] + w * ty + z * tx - x * tz, v[2] + w * tz + x * ty - y * tx]; };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], unit = (v) => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
// the turn whose axes are X, Y, Z
const basis = (X, Y, Z) => {
  const m00 = X[0], m10 = X[1], m20 = X[2], m01 = Y[0], m11 = Y[1], m21 = Y[2], m02 = Z[0], m12 = Z[1], m22 = Z[2], t = m00 + m11 + m22; let s;
  if (t > 0) { s = Math.sqrt(t + 1) * 2; return [(m21 - m12) / s, (m02 - m20) / s, (m10 - m01) / s, s / 4]; }
  if (m00 > m11 && m00 > m22) { s = Math.sqrt(1 + m00 - m11 - m22) * 2; return [s / 4, (m01 + m10) / s, (m02 + m20) / s, (m21 - m12) / s]; }
  if (m11 > m22) { s = Math.sqrt(1 + m11 - m00 - m22) * 2; return [(m01 + m10) / s, s / 4, (m12 + m21) / s, (m02 - m20) / s]; }
  s = Math.sqrt(1 + m22 - m00 - m11) * 2; return [(m02 + m20) / s, (m12 + m21) / s, s / 4, (m10 - m01) / s];
};
const slerpAt = (o, i, b, t) => {      // the pose's turn at i, taken towards b by t
  let ax = o[i], ay = o[i + 1], az = o[i + 2], aw = o[i + 3], [bx, by, bz, bw] = b, d = ax * bx + ay * by + az * bz + aw * bw; if (d < 0) { d = -d; bx = -bx; by = -by; bz = -bz; bw = -bw; }
  let s0 = 1 - t, s1 = t; if (d < 0.9995) { const th = Math.acos(d), s = Math.sin(th); s0 = Math.sin((1 - t) * th) / s; s1 = Math.sin(t * th) / s; }
  ax = ax * s0 + bx * s1; ay = ay * s0 + by * s1; az = az * s0 + bz * s1; aw = aw * s0 + bw * s1; const l = 1 / Math.hypot(ax, ay, az, aw); o[i] = ax * l; o[i + 1] = ay * l; o[i + 2] = az * l; o[i + 3] = aw * l;
};

export function createGait(rig, o = {}) {
  const J = rig.joints, H0 = J.hips[1], hx = Math.abs(J.upperLegR[0]), a = J.upperLegR[1] - J.lowerLegR[1], b = J.lowerLegR[1] - J.footR[1], ankle = J.footR[1], leg = a + b, k = leg / 0.848;
  const BALL = 0.125 * k, HEEL = 0.05 * k, WIDE = Math.max(hx * 0.72, 0.05 * k), OUT = 7 * DEG;      // the foot: from the ankle forward to the ball, back to the heel; how far apart feet stand; how far toes turn out
  const foot = (side) => ({ side, x: 0, y: 0, z: 0, yaw: 0, on: true, s: 1, dur: 0.3, from: [0, 0, 0], fp: 0, fyaw: 0, at: [0, 0, 0], pitch: 0, face: 0 });
  const F = [foot(-1), foot(1)], G = { struck: [], speed: 0, phase: 0, moving: false, run: 0, duty: 0.62, stride: 1, away: 0 };
  let px = 0, py = 0, pz = 0, pyaw = 0, first = true, vx = 0, vz = 0, om = 0, ax = 0, az = 0, hip = 0, side = 0, air = 0, scale = 1; const Q = {}; let move = [0, 0, 0];

  const strideAt = (v) => { const walk = 1.38 * Math.pow(Math.max(v, 0.05) / 1.4, 0.56), run = 0.95 + 0.4 * v; return mix(walk, run, sst(1.9, 2.7, v)) * k; };      // v in the figure's own measure (a leg of 0.848 m)
  const dutyAt = (v) => mix(clamp(0.66 - 0.035 * v, 0.56, 0.66), clamp(0.46 - 0.024 * v, 0.28, 0.42), sst(1.9, 2.7, v));
  const restOf = (f, at) => { const w = f.side * WIDE, y = at.yaw + f.side * OUT; return { x: at.x + Math.cos(at.yaw) * w * scale, z: at.z - Math.sin(at.yaw) * w * scale, yaw: y }; };
  const put = (f, p, at) => { f.x = p.x; f.z = p.z; f.yaw = p.yaw; f.y = at.ground ? clamp(at.ground(p.x, p.z, at.y), at.y - 0.45 * scale, at.y + 0.45 * scale) : at.y; };
  G.reset = () => { first = true; };

  // the ankle of a foot that is down: turned about its heel or its ball by the pitch, over the spot where it was set
  const planted = (f, pitch) => { const piv = pitch < 0 ? -HEEL : BALL, c = Math.cos(pitch), s = Math.sin(pitch), dz = piv - piv * c + ankle * s, dy = ankle * c + piv * s, fz = dz * scale; f.at = [f.x + Math.sin(f.yaw) * fz, f.y + (dy) * scale, f.z + Math.cos(f.yaw) * fz]; f.pitch = pitch; f.face = f.yaw; };

  G.step = (dt, at) => {
    G.struck.length = 0; scale = at.tall || 1; const grounded = at.grounded !== false;
    if (first || Math.hypot(at.x - px, at.z - pz) > 1.6 * scale) { for (const f of F) { put(f, restOf(f, at), at); f.on = true; f.s = 1; planted(f, 0); } first = false; vx = vz = om = ax = az = 0; px = at.x; py = at.y; pz = at.z; pyaw = at.yaw; G.moving = false; hip = 0; }
    if (!(dt > 0)) return; dt = Math.min(dt, 0.1);
    // how it is going, from where it is drawn: smooth enough that a frame late or early is not a stumble
    const q = 1 - Math.exp(-dt * 16), nx = (at.x - px) / dt, nz = (at.z - pz) / dt, no = wrap(at.yaw - pyaw) / dt, ox = vx, oz = vz; vx += (nx - vx) * q; vz += (nz - vz) * q; om += (clamp(no, -9, 9) - om) * q; const qa = 1 - Math.exp(-dt * 7); ax += ((vx - ox) / dt - ax) * qa; az += ((vz - oz) / dt - az) * qa; px = at.x; py = at.y; pz = at.z; pyaw = at.yaw;
    const sp = Math.hypot(vx, vz), v = sp / (scale * k), fw = [Math.sin(at.yaw), Math.cos(at.yaw)], along = sp > 1e-3 ? (vx * fw[0] + vz * fw[1]) / sp : 1; G.speed = sp; G.along = along;
    const L = strideAt(v) * scale * (0.78 + 0.22 * Math.abs(along)), D = dutyAt(v), T = clamp(L / Math.max(sp, 0.05), 0.3, 1.9); G.run = sst(1.9, 2.7, v); G.duty = D; G.stride = L; air = clamp(air + (grounded ? -dt * 9 : dt * 9), 0, 1);

    const was = G.moving; G.moving = grounded && (was ? v > 0.1 : v > 0.2);
    if (!grounded) { for (const f of F) { f.on = false; f.s = 1; f.air = true; } }
    else if (F[0].air || F[1].air) {      // down again: each foot where it is, or under the body
      for (const f of F) { f.air = false; const r = restOf(f, at), d = f.side * 0.1 * scale; put(f, { x: r.x + vx * 0.05 + fw[0] * d, z: r.z + vz * 0.05 + fw[1] * d, yaw: r.yaw }, at); f.on = true; f.s = 1; G.struck.push({ side: f.side, x: f.x, z: f.z, speed: 3 }); } }
    if (G.moving) {
      if (!was) {      // setting off: the foot that is further behind goes first, or the one already in the air goes on
        const up = F.find((f) => !f.on && !f.air), back = up || F.reduce((m, f) => ((f.x - at.x) * vx + (f.z - at.z) * vz < (m.x - at.x) * vx + (m.z - at.z) * vz ? f : m)); G.phase = D + (up ? up.s * (1 - D) : 0) - (back.side > 0 ? 0.5 : 0); G.phase -= Math.floor(G.phase);
        if (!up) lift(back);
      } else G.phase = (G.phase + dt / T) % 1;
      const theta = mix(17, 9, G.run) * DEG * sst(0.3, 1.2, v), off = mix(60, 66, G.run) * DEG * sst(0.15, 1.1, v), front = mix(0.43, 0.36, G.run), S = sp * T * D, A = clamp(along * 1.4, -0.35, 1);
      for (const f of F) {
        const ph = (G.phase + (f.side > 0 ? 0.5 : 0)) % 1;
        if (ph < D) {
          if (!f.on) { land(f); G.struck.push({ side: f.side, x: f.x, z: f.z, speed: sp }); }
          const u = ph / D, down = 1 - sst(0, mix(0.17, 0.12, G.run), u), up = Math.pow(sst(mix(0.5, 0.36, G.run), 1.04, u), 1.25); planted(f, A >= 0 ? -theta * A * down + off * A * up : -off * A * 0.6 * down);
        } else {
          if (f.on) lift(f); const s = (ph - D) / (1 - D), left = (1 - ph) * T, w = f.side * mix(WIDE * mix(1, 0.8, sst(0.4, 1.6, v)), WIDE * 0.45, G.run), yw = at.yaw + clamp(om * left, -0.7, 0.7), lead = S * front;
          const ux = sp > 1e-3 ? vx / sp : 0, uz = sp > 1e-3 ? vz / sp : 0; put(f, { x: at.x + vx * left + ux * lead + Math.cos(yw) * w * scale, z: at.z + vz * left + uz * lead - Math.sin(yw) * w * scale, yaw: yw + f.side * OUT * mix(1, 0.4, G.run) }, at);
          swing(f, s, -theta * Math.max(0, A), mix(0.055 + 0.028 * v, 0.1 + 0.055 * v, G.run) * k);
        }
      }
    } else if (grounded) {      // standing: whatever is out of place is put right, one foot at a time
      for (const f of F) if (!f.on) { f.s = Math.min(1, f.s + dt / f.dur); put(f, restOf(f, at), at); if (f.s >= 1) { land(f); planted(f, 0); G.struck.push({ side: f.side, x: f.x, z: f.z, speed: 0.6 }); } else swing(f, f.s, 0, 0.055 * k); }
      if (F[0].on && F[1].on) {
        let worst = null, most = 1; for (const f of F) { const r = restOf(f, at), e = Math.max(Math.hypot(r.x - f.x, r.z - f.z) / (0.075 * k * scale), Math.abs(wrap(r.yaw - f.yaw)) / 0.6); if (e > most) { most = e; worst = f; } planted(f, f.pitch * Math.exp(-dt * 10)); }
        if (worst) { lift(worst); worst.s = 0; worst.dur = 0.3; }
      }
    }
    body(dt, at, v, sp, A0(along));
  };
  const A0 = (along) => clamp(along * 1.3, -1, 1);
  function lift(f) { f.on = false; f.s = 0; f.from = [...f.at]; f.fp = f.pitch; f.fyaw = f.face; f.gy = f.y; }      // (gy: the height it stood at: a step up is lifted over)
  function land(f) { f.on = true; f.s = 1; }
  // through the air from where it was lifted to where it will be set down (the spot is known by then: put() has just moved it there)
  function swing(f, s, end, high) {
    const from = f.from, fp = f.fp; planted(f, end); const to = f.at, e = s * s * s * (s * (s * 6 - 15) + 10), g = mix(s, e, 0.48), bump = Math.pow(s, 0.8) * Math.pow(1 - s, 1.35) / 0.327;      // (highest a little before half way)
    f.at = [mix(from[0], to[0], g), mix(from[1], to[1], e) + bump * (high * scale + Math.max(0, f.y - f.gy) * 0.8), mix(from[2], to[2], g)]; f.pitch = fp * Math.pow(1 - s, 1.5) + end * s * s; f.face = f.fyaw + wrap(f.yaw - f.fyaw) * e; f.s = s;
  }

  // hips, trunk and arms, and the legs bent to reach the feet; all in the figure's own frame
  function body(dt, at, v, sp, A) {
    const c = Math.cos(at.yaw), s = Math.sin(at.yaw), local = (p) => { const dx = p[0] - at.x, dz = p[2] - at.z; return [(dx * c - dz * s) / scale, (p[1] - at.y) / scale, (dx * s + dz * c) / scale]; };
    const go = G.moving ? 1 : 0, w = (G.go = (G.go || 0) + (go - (G.go || 0)) * (1 - Math.exp(-dt * 11))), p = G.phase * TAU, R = G.run, m = w * sst(0.15, 1.1, v);
    // up and down twice a stride: walking, highest as the body passes over a foot; running, highest in the air
    const mid = (G.duty * 0.5) * TAU * 2, bob = Math.cos(2 * p - mid) * mix(0.02 * sst(0.2, 1.3, v), -0.036, R) * k * w, low = mix(0.006, mix(0.028, 0.05, R), m) * k; let y = H0 - low + bob;
    const want = (F[0].on ? 1 : 0.25) * -hx + (F[1].on ? 1 : 0.25) * hx, over = go ? Math.sin(p - (G.duty * 0.5 - 0.25) * TAU) * -0.022 * k * (1 - 0.5 * R) * w : 0; side += (over - side) * (1 - Math.exp(-dt * 14)); void want;
    const lean = (mix(1.5, mix(3.5, 9, R), m) * A) * DEG + clamp((ax * s + az * c) * 0.011, -0.09, 0.12) * (1 - air), roll = clamp((ax * c - az * s) * -0.009, -0.13, 0.13);
    const yawH = Math.cos(p) * mix(5, 7, R) * DEG * m * A, drop = Math.sin(p - (G.duty * 0.5 - 0.25) * TAU) * 3.2 * DEG * m;
    let hips = mul(mul(qy(-yawH), qz(-drop + roll * 0.6)), qx(lean * 0.55));
    // the hips come down as far as the legs need them to
    const joints = F.map((f) => turn(hips, [f.side * hx, 0, 0])), feet = F.map((f) => local(f.at));
    if (air > 0) { const t = [[-hx * 1.1, ankle + 0.3 * k, 0.17 * k], [hx * 1.1, ankle + 0.16 * k, -0.2 * k]]; feet.forEach((p3, i) => { for (let n = 0; n < 3; n++) p3[n] = mix(p3[n], t[i][n], air); }); }
    let cap = Infinity; F.forEach((f, i) => { const dx = feet[i][0] - joints[i][0] - side, dz = feet[i][2] - joints[i][2], reach = leg * (f.on ? 0.994 : 0.985), h = Math.sqrt(Math.max(0.05, reach * reach - dx * dx - dz * dz)) + feet[i][1] - joints[i][1], soft = f.on ? 0 : (1 - f.s) * 0.02 * k; cap = Math.min(cap, h + soft); });
    y = Math.min(y, cap); const top = H0 - (first ? 0 : 0); hip = hip ? hip + (y - hip) * (1 - Math.exp(-dt * (y < hip ? 40 : 22))) : y; hip = Math.min(hip, cap + 0.004, top + 0.05 * k); move = [side, hip - H0, 0];
    Q.hips = hips;
    F.forEach((f, i) => {
      const J0 = [joints[i][0] + side, joints[i][1] + hip, joints[i][2]], d = [feet[i][0] - J0[0], feet[i][1] - J0[1], feet[i][2] - J0[2]], len = clamp(Math.hypot(...d), Math.abs(a - b) + 0.02, leg * 0.9985), u = unit(d), face = wrap(f.face - at.yaw), yk = face * 0.55 - yawH * 0.3, fwd = [Math.sin(yk), 0, Math.cos(yk)];
      const t0 = dot(fwd, u); let pole = unit([fwd[0] - u[0] * t0, fwd[1] - u[1] * t0, fwd[2] - u[2] * t0]); const ca = clamp((a * a + len * len - b * b) / (2 * a * len), -1, 1), sa = Math.sqrt(1 - ca * ca), th = [0, 1, 2].map((n) => u[n] * ca + pole[n] * sa), kn = [0, 1, 2].map((n) => th[n] * a), sh = unit([u[0] * len - kn[0], u[1] * len - kn[1], u[2] * len - kn[2]]);
      const X = unit(cross([-u[0], -u[1], -u[2]], pole)), Y1 = th.map((n) => -n), Y2 = sh.map((n) => -n), q1 = basis(X, Y1, cross(X, Y1)), q2 = basis(X, Y2, cross(X, Y2)), n = f.side > 0 ? 'R' : 'L', q3 = mul(mul(qy(face), qx(f.pitch)), air > 0 ? qx(air * 0.5) : [0, 0, 0, 1]);
      Q['upperLeg' + n] = mul(inv(hips), q1); Q['lowerLeg' + n] = mul(inv(q1), q2); Q['foot' + n] = mul(inv(q2), q3);
    });
    // the trunk turns against the hips, the head stays with where it is going; the arms swing against the legs
    const back = Math.cos(p) * mix(9, 13, R) * DEG * m * A; Q.spine = mul(qx(lean * 0.3), qy(back * 0.5)); Q.chest = mul(qx(lean * 0.25), qy(back * 0.5)); Q.head = mul(qx(-lean * 0.75), qy(yawH - back + clamp(om * 0.05, -0.25, 0.25) * w));
    for (const sd of [-1, 1]) {
      const n = sd > 0 ? 'R' : 'L', ph = Math.cos(p + (sd > 0 ? PI : 0)), sw = ph * mix(17 * sst(0.3, 1.3, v), 34, R) * DEG * A, bias = mix(3, 6, R) * DEG;      // (ph 1: this side's foot is just landing, so this arm is back)
      Q['upperArm' + n] = mul(qx((sw + bias) * w - air * 0.5), qz(sd * mix(7, 11, R) * DEG + sd * air * 0.6)); Q['forearm' + n] = qx(-(mix(16, 84, R) + (1 - ph) * mix(7, 8, R)) * DEG * w - (1 - w) * 12 * DEG - air * 0.5);
    }
  }

  const LEGS = ['upperLegL', 'upperLegR', 'lowerLegL', 'lowerLegR', 'footL', 'footR'], UPPER = ['spine', 'chest', 'head', 'upperArmL', 'upperArmR', 'forearmL', 'forearmR'];
  G.lay = (pose, legs = 1, upper = 1) => {
    if (!Q.hips) return; const q = pose.quat;
    if (legs > 0) { slerpAt(q, BONE.hips * 4, Q.hips, legs); for (const n of LEGS) slerpAt(q, BONE[n] * 4, Q[n], legs); for (let i = 0; i < 3; i++) pose.move[i] = mix(pose.move[i], move[i], legs); }
    if (upper > 0) for (const n of UPPER) slerpAt(q, BONE[n] * 4, Q[n], upper);
  };
  // for checks and for the sounds of feet: where the ankles are, in the world
  G.feet = () => F.map((f) => ({ side: f.side, on: f.on, at: [...f.at], pitch: f.pitch, plant: [f.x, f.y, f.z], s: f.s }));
  return G;
}

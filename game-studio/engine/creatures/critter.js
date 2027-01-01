// Brought as it is from the Kawabe game, (c) 2026 rUv (github.com/ruvnet/kawabe, js/critter.js at commit 54de877). What asks it: wild.js.
// How the animals move. One small solver for three kinds of body (made by tools/skeleton/critter.py): four legs, wings, and a spine that swims. Nothing here is a recording:
// feet are planted by the distance travelled, so they never slide, and find the ground each for itself; necks, tails, ears and wings follow from what the animal is doing.
// It speaks the people's language (js/puppet.js): a player with a wish (`req`) and a puppet whose palette the graphics card reads. (docs/adr/0017)
const TAU = Math.PI * 2, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), mix = (a, b, t) => a + (b - a) * t, ease = (x) => x * x * (3 - 2 * x), ez = (x) => ease(clamp(x, 0, 1));
const NB = 26, tmp = new Float32Array(4), v0 = new Float32Array(3), v1 = new Float32Array(3), v2 = new Float32Array(3), v3 = new Float32Array(3);
const qmul = (o, i, a, j, b, k) => { const ax = a[j], ay = a[j + 1], az = a[j + 2], aw = a[j + 3], bx = b[k], by = b[k + 1], bz = b[k + 2], bw = b[k + 3]; o[i] = aw * bx + ax * bw + ay * bz - az * by; o[i + 1] = aw * by - ax * bz + ay * bw + az * bx; o[i + 2] = aw * bz + ax * by - ay * bx + az * bw; o[i + 3] = aw * bw - ax * bx - ay * by - az * bz; };
const rot = (o, q, i, x, y, z) => { const qx = q[i], qy = q[i + 1], qz = q[i + 2], qw = q[i + 3], tx = 2 * (qy * z - qz * y), ty = 2 * (qz * x - qx * z), tz = 2 * (qx * y - qy * x); o[0] = x + qw * tx + qy * tz - qz * ty; o[1] = y + qw * ty + qz * tx - qx * tz; o[2] = z + qw * tz + qx * ty - qy * tx; };
// turns about x (nod: + is nose down), then y (turn: + is to the left), then z (tilt)
const euler = (o, i, x, y, z) => { const cx = Math.cos(x / 2), sx = Math.sin(x / 2), cy = Math.cos(y / 2), sy = Math.sin(y / 2), cz = Math.cos(z / 2), sz = Math.sin(z / 2); const ax = sx * cz, ay = sx * sz, az = cx * sz, aw = cx * cz; o[i] = cy * ax + sy * az; o[i + 1] = cy * ay * -1 + sy * aw; o[i + 2] = cy * az - sy * ax; o[i + 3] = cy * aw + sy * ay; };
const Q = Object.fromEntries(['root', 'spine', 'chest', 'neck', 'neck2', 'head', 'jaw', 'earL', 'earR', 'tail1', 'tail2', 'tail3', 'FL', 'FLb', 'FLc', 'FR', 'FRb', 'FRc', 'HL', 'HLb', 'HLc', 'HR', 'HRb', 'HRc'].map((n, i) => [n, i]));
const B = Object.fromEntries(['root', 'neck', 'head', 'tail', 'L1', 'L2', 'L3', 'R1', 'R2', 'R3', 'gL', 'fL', 'gR', 'fR'].map((n, i) => [n, i]));
const GAITS = [[0, 0.25, 0.5, 0.75, 0.64], [0, 0.5, 0.5, 0, 0.5], [0, 0.42, 0.12, 0.56, 0.36], [0, 0.50, 0.05, 0.56, 0.34]];      // walk, trot, gallop: when hind left, fore left, hind right, fore right come down, and how much of a stride each stays down

export function createCritter(seed = Math.random() * 100) {
  // what is asked of it. v: how fast it is going (metres a second);  act: stand, graze, sniff, sit, lie, sleep, alert;  look, nod: where the head is turned;  wag: 0..1;  up: a bird off the ground (0..1);  flap: 0 gliding, 1 beating;  bank
  const req = { v: 0, act: 'stand', look: 0, nod: 0, wag: 0, up: 0, flap: 0, bank: 0, turn: 0, scale: 1, dt: 0, props: 0 };
  const L = new Float32Array(NB * 4), W = new Float32Array(NB * 4), P = new Float32Array(NB * 3), pal = new Float32Array(NB * 8), s = { graze: 0, sit: 0, lie: 0, sniff: 0, alert: 0, sleep: 0, amp: 0, look: 0, nod: 0, wag: 0, v: 0, up: 0, flap: 0, bank: 0, turn: 0, pitch: 0, lift: 0 }, off = [0, 0.25, 0.5, 0.75, 0.64];
  let t = seed, ph = seed % 1, ear = 0, earT = 1, beat = seed;
  const arr = new Float32Array(24), player = { req, puppet: null }; arr.player = player;
  const set = (i, x, y, z) => euler(L, i * 4, x, y, z);
  function chain(J, par, n) {                                            // from the root outward: where each joint is, and which way it is turned
    for (let i = 0; i < n; i++) { const p = par[i]; if (p < 0) { W.set(L.subarray(0, 4), 0); continue; } qmul(W, i * 4, W, p * 4, L, i * 4); rot(v0, W, p * 4, J[i * 3] - J[p * 3], J[i * 3 + 1] - J[p * 3 + 1], J[i * 3 + 2] - J[p * 3 + 2]); P[i * 3] = P[p * 3] + v0[0]; P[i * 3 + 1] = P[p * 3 + 1] + v0[1]; P[i * 3 + 2] = P[p * 3 + 2] + v0[2]; }
  }
  const aim = (i, fx, fy, fz, tx, ty, tz, base) => {                      // turn joint i the shortest way that takes one direction to another, on top of how `base` is turned
    const l = 1 / (Math.hypot(fx, fy, fz) || 1), k = 1 / (Math.hypot(tx, ty, tz) || 1); fx *= l; fy *= l; fz *= l; tx *= k; ty *= k; tz *= k; const w = 1 + fx * tx + fy * ty + fz * tz; tmp[0] = fy * tz - fz * ty; tmp[1] = fz * tx - fx * tz; tmp[2] = fx * ty - fy * tx; tmp[3] = Math.max(w, 1e-4); const n = 1 / Math.hypot(tmp[0], tmp[1], tmp[2], tmp[3]); for (let c = 0; c < 4; c++) tmp[c] *= n; qmul(W, i * 4, tmp, 0, W, base * 4);
  };
  function leg(J, a, hang, tx, ty, tz, bend, out, curl) {                 // a: the joint at the top; the two below it follow. bend: +1 the joint gives forward (a foreleg's knee), -1 backward (a hock)
    const b = a + 1, c = a + 2, h = hang * 3, H = hang * 4; rot(v0, W, H, J[a * 3] - J[h], J[a * 3 + 1] - J[h + 1], J[a * 3 + 2] - J[h + 2]); const ax = P[h] + v0[0], ay = P[h + 1] + v0[1], az = P[h + 2] + v0[2];
    const x1 = J[b * 3] - J[a * 3], y1 = J[b * 3 + 1] - J[a * 3 + 1], z1 = J[b * 3 + 2] - J[a * 3 + 2], x2 = J[c * 3] - J[b * 3], y2 = J[c * 3 + 1] - J[b * 3 + 1], z2 = J[c * 3 + 2] - J[b * 3 + 2], l1 = Math.hypot(x1, y1, z1), l2 = Math.hypot(x2, y2, z2);
    let dx = tx - ax, dy = ty - ay, dz = tz - az, d = Math.hypot(dx, dy, dz) || 1e-3; const far = (l1 + l2) * 0.998, r = clamp(d, Math.abs(l1 - l2) * 1.02 + 0.01, far); dx /= d; dy /= d; dz /= d;
    const al = (l1 * l1 - l2 * l2 + r * r) / (2 * r), hh = Math.sqrt(Math.max(0, l1 * l1 - al * al)); let px = out, py = 0.12, pz = bend; const k = px * dx + py * dy + pz * dz; px -= dx * k; py -= dy * k; pz -= dz * k; const pl = 1 / (Math.hypot(px, py, pz) || 1);
    const kx = dx * al + px * pl * hh, ky = dy * al + py * pl * hh, kz = dz * al + pz * pl * hh, ex = dx * r, ey = dy * r, ez2 = dz * r;
    P[a * 3] = ax; P[a * 3 + 1] = ay; P[a * 3 + 2] = az; P[b * 3] = ax + kx; P[b * 3 + 1] = ay + ky; P[b * 3 + 2] = az + kz; P[c * 3] = ax + ex; P[c * 3 + 1] = ay + ey; P[c * 3 + 2] = az + ez2;
    rot(v1, W, H, x1, y1, z1); aim(a, v1[0], v1[1], v1[2], kx, ky, kz, hang); rot(v2, W, a * 4, x2, y2, z2); aim(b, v2[0], v2[1], v2[2], ex - kx, ey - ky, ez2 - kz, a); euler(W, c * 4, curl, 0, 0);
  }
  function quad(body, m, o, dt) {
    const J = body.joints, R = body.rig, k = req.scale || 1, hip = J[1], len = J[Q.chest * 3 + 2] - J[2], legL = J[Q.FL * 3 + 1], v = s.v / k;
    const fr = v / Math.sqrt(9.8 * legL), G = GAITS[R.hop ? 3 : fr < 0.62 ? 0 : fr < 1.7 || !R.run ? 1 : 2], run = R.hop ? ez(fr / 0.9) : ez((fr - 1.2) / 1.2) * (R.run ? 1 : 0); /* the last gait: a hare's bound, hind feet together and then the fore, at any pace */ for (let i = 0; i < 4; i++) { let d = G[i] - off[i]; d -= Math.round(d); off[i] += d * Math.min(1, dt * 5); } off[4] += (G[4] - off[4]) * Math.min(1, dt * 5);
    const stride = legL * mix(1.55, R.run ? 4.6 : 3.0, ez(fr / 2.2)), beta = off[4]; ph = (ph + v * dt / stride) % 1; const amp = s.amp, D = Math.min(stride * beta, legL * 1.55) * amp, lift = legL * mix(0.14, 0.34, ez(fr / 1.6)) * amp;
    // the lie of the land: how much higher the ground is under the forefeet than the hind
    let gF = 0, gH = 0; const gy = o.ground && o.detail > 0 ? (x, z) => clamp((o.ground(m[12] + m[0] * x + m[8] * z, m[14] + m[2] * x + m[10] * z) - m[13]) / k, -legL * 0.45, legL * 0.45) : () => 0;
    if (o.detail > 0) { gF = gy(0, J[Q.FLc * 3 + 2]); gH = gy(0, J[Q.HLc * 3 + 2]); } s.pitch += (Math.atan2(gF - gH, len) * 0.85 - s.pitch) * Math.min(1, dt * 8); s.lift += ((gF + gH) * 0.5 - s.lift) * Math.min(1, dt * 10);
    const c2 = Math.cos(ph * TAU * 2), s1 = Math.sin(ph * TAU), c1 = Math.cos(ph * TAU), br = Math.sin(t * 1.7) * (1 - amp), sit = ease(s.sit), lie = ease(s.lie), low = Math.max(sit, lie), graze = ease(s.graze) * (1 - low), sniff = ease(s.sniff) * (1 - low);
    let y = hip - legL * (0.02 * amp - 0.018 * c2 * amp) + s.lift + legL * run * (R.hop ? 0.42 * Math.max(0, s1) : 0.10 * s1) * amp - legL * 0.02 * graze; y = mix(y, hip * 0.46 + s.lift, sit); y = mix(y, hip * R.lie + s.lift, lie);
    P[0] = s1 * legL * 0.02 * amp * (1 - run); P[1] = y; P[2] = J[2] + (sit * -0.05) * len;
    const pit = -s.pitch * (1 - low) + run * 0.13 * c1 * amp + graze * 0.05 - sit * 0.72 - lie * 0.02; set(Q.root, pit, s.turn * -0.10, s1 * 0.025 * amp + lie * 0.10 * (seed % 2 > 1 ? 1 : -1));
    const flex = run * 0.24 * Math.sin(ph * TAU + 0.6) * amp; set(Q.spine, flex + sit * 0.10 + br * 0.006, s.turn * 0.16, 0); set(Q.chest, -flex * 0.8 + sit * 0.10 + br * 0.008 + graze * 0.10, s.turn * 0.16, 0);
    const nod = s.nod + amp * 0.035 * Math.sin(ph * TAU * 2 + 0.7) * (1 - run) - run * 0.10 * c1, down = graze * R.neckdown, dip = sniff * R.neckdown * 0.72, up = s.alert * 0.16 * (1 - graze), cud = graze * 0.05 * Math.sin(t * 5.3), sl = s.sleep * (0.75), lk = s.look * (1 - graze * 0.8);
    set(Q.neck, s.pitch * 0.4 * (1 - low) + down * 0.78 + dip * 0.70 - up + sit * 0.42 - lie * 0.12 + sl * 0.5 + nod * 0.25, lk * 0.34 + graze * 0.10 * Math.sin(t * 0.7), 0); set(Q.neck2, down * 0.62 + dip * 0.5 - up * 0.6 + sit * 0.22 + sl * 0.3 + nod * 0.25, lk * 0.30, 0);
    set(Q.head, -down * 0.74 - dip * 0.55 + up * 0.9 + cud + nod * 0.5 + run * 0.10 + sl * 0.1, lk * 0.42 + sniff * 0.12 * Math.sin(t * 3.1), graze * 0.06 * Math.sin(t * 2.65) + (s.alert > 0.5 ? 0.14 * Math.sin(t * 0.6) : 0)); set(Q.jaw, 0, 0, 0);
    if ((earT -= dt) < 0) { earT = 1.2 + Math.random() * 4; ear = Math.random() < 0.5 ? 1 : -1; } const fl = Math.max(0, 1 - Math.abs(earT - 0.9) * 6) * ear; set(Q.earL, run * 0.5 - s.alert * 0.1, (fl > 0 ? 0.6 : 0) * Math.abs(fl), (fl > 0 ? 0.35 : 0) * Math.abs(fl)); set(Q.earR, run * 0.5 - s.alert * 0.1, (fl < 0 ? -0.6 : 0) * Math.abs(fl), (fl < 0 ? -0.35 : 0) * Math.abs(fl));
    const tw = s.wag * 0.55 * Math.sin(t * 15), sw = (R.tail === 'swish' ? Math.max(0, Math.sin(t * 0.43 + seed)) ** 6 * 1.0 * Math.sin(t * 3.4) : 0.10 * Math.sin(t * 1.1 + seed)) + tw, tr = run * (R.curl ? 0.15 : 0.42), ts = R.curl ? 0 : sit * 0.55;
    set(Q.tail1, tr + ts + s.pitch * 0.3 + 0.05 * c2 * amp, sw * 0.6 - s.turn * 0.4, 0); set(Q.tail2, tr * 0.5 + ts * 0.3 + 0.08 * Math.sin(ph * TAU * 2 - 1) * amp, sw * 0.7 - s.turn * 0.3, 0); set(Q.tail3, tr * 0.2, sw * 0.8 + (R.cat ? 0.35 * Math.sin(t * 1.9) : 0), 0);
    chain(J, R.par, 12);
    // feet: the four in turn: hind left, fore left, hind right, fore right
    const feet = [[Q.HL, 0, 0], [Q.FL, 2, 1], [Q.HR, 0, 2], [Q.FR, 2, 3]];
    for (const [a, hang, i] of feet) {
      const fore = hang === 2, c = a + 2, p = (ph + 1 - off[i]) % 1, sgn = J[c * 3] > 0 ? 1 : -1; let fz, fy = 0, curl = 0;
      if (p < beta) fz = D * (0.5 - p / beta); else { const q = (p - beta) / (1 - beta); fz = D * (-0.5 + ease(q)); fy = lift * Math.sin(Math.PI * q) * (fore ? 1.05 : 1); curl = Math.sin(Math.PI * Math.min(1, q * 1.25)) * mix(0.55, 1.1, run) * amp; }
      let x = J[c * 3] * (1 - 0.25 * run), z = J[c * 3 + 2] + fz, yy = J[c * 3 + 1] + fy; yy += o.detail > 1 ? gy(x, z) : fore ? gF : gH;
      if (sit > 0) { if (fore) { x = mix(x, J[c * 3] * 0.8, sit); z = mix(z, J[2] + len * 0.80, sit); } else { x = mix(x, J[c * 3] * 1.35, sit); z = mix(z, J[2] + legL * 0.30, sit); } }
      if (lie > 0) { x = mix(x, J[c * 3] * (fore ? 0.9 : 1.5), lie); z = mix(z, fore ? J[a * 3 + 2] + legL * (R.fold ? 0.22 : 0.72) : J[2] + legL * 0.42, lie); yy = mix(yy, J[c * 3 + 1] * 1.05 + s.lift, lie); if (R.fold && fore) curl = lie * 1.5; }
      leg(J, a, hang, x, yy, z, fore ? (lie > 0.5 && !R.fold ? -1 : 1) : -1, sgn * (0.10 + lie * 0.7 + sit * 0.4), curl);
    }
  }
  function bird(body, m, o, dt) {
    const J = body.joints, R = body.rig, up = ease(s.up), fold = 1 - ez(s.up * 2.2), fl = s.flap * up; beat += dt * R.flap * (0.85 + 0.3 * s.flap); const w = beat * TAU, a1 = fl * 0.85 * Math.sin(w) + up * (1 - fl) * (0.14 + 0.03 * Math.sin(t * 1.3)) + fl * 0.10, a2 = fl * 0.42 * Math.sin(w - 0.75) - up * (1 - fl) * 0.04, a3 = fl * 0.50 * Math.sin(w - 1.4) + up * (1 - fl) * 0.22, rec = fl * Math.max(0, Math.cos(w)) * 0.55;      // on the way up the wing is drawn in, on the way down it is spread
    const peck = ease(s.graze) * (1 - up), walk = s.amp * (1 - up); ph = (ph + s.v * dt / 0.11) % 1; const jerk = walk * (((ph * 2) % 1) < 0.35 ? 1 - ((ph * 2) % 1) / 0.35 * 2 : -1 + (((ph * 2) % 1) - 0.35) / 0.65 * 2);
    P[0] = 0; P[1] = J[1] - up * 0.0 + fl * 0.030 * -Math.sin(w - 0.5) * (R.span || 1); P[2] = J[2]; set(B.root, peck * 0.62 + up * (0.10 - 0.55 * s.sniff) - s.nod * up, 0, s.bank);
    set(B.neck, peck * 0.85 - up * 0.45 * (1 - 1) - up * 0.10 + s.sniff * up * 0.35 + (peck > 0.6 ? 0.35 * Math.max(0, Math.sin(t * 9)) : 0), s.look * 0.5, 0); set(B.head, -peck * 0.35 + up * 0.0 + s.nod * up * 0.8, s.look * 0.6 - s.bank * 0.2, -s.bank * 0.7);
    set(B.tail, up * (0.05 - 0.5 * s.sniff) + (1 - up) * 0.02 - s.bank * 0, 0, -s.bank * 0.5 * up + Math.sin(t * 1.9) * 0.10 * up);
    for (const [q, i] of [[1, B.L1], [-1, B.R1]]) { const roll = (a1 * (1 - fold)) * q, side = 1 + q * s.bank * 0.12; euler(L, i * 4, fold * 0.16, q * (fold * 1.34 + rec * 0.35), roll * side - q * fold * 0.24); euler(L, (i + 1) * 4, 0, q * (-rec * 0.45 + fold * 0.10), q * a2 * (1 - fold) - q * fold * 0.05); euler(L, (i + 2) * 4, 0, q * (rec * 0.95 + fold * 0.20), q * a3 * (1 - fold)); }
    for (const [i, f, off2] of [[B.gL, B.fL, 0], [B.gR, B.fR, 0.5]]) { const p = (ph + off2) % 1, sw = p < 0.6 ? 0.5 - p / 0.6 : -0.5 + (p - 0.6) / 0.4, ang = -walk * sw * 0.75, tuck = up * (1 - s.sniff) * 1.35 - up * s.sniff * 0.5; set(i, ang + tuck - peck * 0.62, 0, 0); set(f, -ang + (p > 0.6 ? walk * Math.sin((p - 0.6) / 0.4 * Math.PI) * 0.8 : 0) + up * 0.4, 0, 0); }
    chain(J, R.par, 14);
    if (R.tuck && fold > 0) for (const a of [B.L1 * 3, B.R1 * 3]) { const b = a + 3, c = a + 6, k1 = 1 - (1 - R.tuck[0]) * fold, k2 = 1 - (1 - R.tuck[1]) * fold; for (let j = 0; j < 3; j++) { const fore = P[c + j] - P[b + j]; P[b + j] = P[a + j] + (P[b + j] - P[a + j]) * k1; P[c + j] = P[b + j] + fore * k2; } }      // a long wing is drawn up short when it is shut
  }
  function fish(body, dt) {
    const J = body.joints; ph = (ph + dt * (0.9 + s.v * 2.6)) % 1; const A = 0.10 + Math.min(0.20, s.v * 0.10) + Math.abs(s.turn) * 0.04; P[0] = 0; P[1] = J[1]; P[2] = J[2]; set(0, s.nod, -A * 0.35 * Math.sin(ph * TAU), s.bank);
    for (let i = 1; i < 6; i++) set(i, 0, A * (0.35 + 0.26 * i) * Math.sin(ph * TAU - i * 0.95) - s.turn * 0.10, 0); const f = 0.35 * Math.sin(t * 5 + seed); set(6, 0, 0.2, -0.2 + f); set(7, 0, -0.2, 0.2 - f); set(8, 0, 0, 0); chain(J, body.rig.par, 9);
  }
  player.puppet = {
    solved: false, pal,
    solve(rq, body, m, o) {
      const dt = Math.min(0.25, rq.dt); rq.dt = 0; t += dt; if (!body.rig) return false; const go = (k, to, r) => { s[k] += (to - s[k]) * Math.min(1, dt * r); }, to = (k, on, r = 2.2) => { s[k] = clamp(s[k] + (on ? dt : -dt) * r, 0, 1); }, a = rq.act;
      go('v', rq.v, 7); go('amp', rq.v > 0.05 ? 1 : 0, 6); go('look', clamp(rq.look, -1.5, 1.5), 4); go('nod', rq.nod, 5); go('wag', rq.wag, 4); go('bank', rq.bank, 3); go('turn', clamp(rq.turn, -1.5, 1.5), 4); go('flap', rq.flap, 4); go('up', rq.up, 5);
      to('graze', a === 'graze', 1.3); to('sniff', a === 'sniff', 1.8); to('sit', a === 'sit', 1.6); to('lie', a === 'lie' || a === 'sleep', 0.9); to('sleep', a === 'sleep', 0.6); to('alert', a === 'alert', 3); if (!this.solved) { for (const k of ['graze', 'sniff', 'sit', 'alert', 'sleep']) s[k] = a === k ? 1 : 0; s.lie = a === 'lie' || a === 'sleep' ? 1 : 0; s.up = rq.up; s.flap = rq.flap; }
      const kind = body.rig.kind; if (kind === 'quad') quad(body, m, o || {}, dt); else if (kind === 'bird') bird(body, m, o || {}, dt); else fish(body, dt);
      const J = body.joints; for (let i = 0; i < NB; i++) { const q = i * 8, w = i * 4, j = i * 3; if (i >= body.rig.par.length) { pal[q + 3] = 1; continue; } pal[q] = W[w]; pal[q + 1] = W[w + 1]; pal[q + 2] = W[w + 2]; pal[q + 3] = W[w + 3]; rot(v3, W, w, J[j], J[j + 1], J[j + 2]); pal[q + 4] = P[j] - v3[0]; pal[q + 5] = P[j + 1] - v3[1]; pal[q + 6] = P[j + 2] - v3[2]; }
      this.solved = true; return true;
    },
    item() { return null; },
  };
  return { req, player, pose(dt, wish) { if (wish) Object.assign(req, wish); req.dt = Math.min(0.25, req.dt + dt); return arr; } };
}

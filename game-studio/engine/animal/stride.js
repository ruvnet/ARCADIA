// How a four-legged animal goes: worked out as it goes, not played back. Each hoof is set down somewhere in the world and stays there
// while the body passes over it, first flat, then up on the toe; then it swings to where the body is going to be. When each comes down
// is the pace's business (gaits.js), and one pace turns into another by the feet drifting to their new times, so nothing is ever
// skipped. The legs are bent to reach their hooves the way such legs bend: a hind leg's stifle and hock fold together (a horse's are
// tied so by its sinews), a fore leg stands on a straight knee and folds it only in the air. Back, neck, head and tail go with them.
//
//   const g = createStride(rig);                rig: skeleton.js makeBeast
//   g.step(dt, at)                              once a drawn frame, where the animal stands now:
//        at: { x, y, z, yaw, size, ground(x, z, y) -> height, gait (asked for, else by speed), lead (1 | -1, else by the turn), grounded,
//              fore, hind (how high the ground is under each end, if whoever moves it knows), air: { fore, hind } (0..1 through a leap, null: on the ground), wait (seconds until the hind end follows the fore), slide (0..1), look, mood }
//   g.lay(stance)                               the turns of its bones (skeleton.js createStance)
//   g.feet()  -> [{ leg, down, slides, x, y, z (of the toe), speed, pitch }]      g.struck -> the hooves that came down in the last step
import { BONE, LEGS, NECK, sideOf, isFore } from './skeleton.js';
import { GAITS, HIP, NUMBERS, footfall, paceFor } from './gaits.js';
import { DEG, TAU, ONE, clamp, mix, ease, wrap, mul, inv, qx, qy, qz, turn, add, sub, scale, len, slerp } from './turns.js';

const G9 = 9.81, ang = (v) => Math.atan2(v[2], -v[1]);      // how far forward of straight down a piece of leg points
const bump = (s) => Math.pow(s, 1.4) * Math.pow(1 - s, 1.9) / 0.10023;      // up to 1 and down again, highest a little before half way, and in low over the ground

export function createStride(rig, o = {}) {
  const J = rig.joints, K = rig.marks, hipY = J.upperLH[1], k = hipY / HIP, base = J.hoofLF[2] - J.hoofLH[2];
  // ---- the measures of each leg: its pieces as they lie at rest, their lengths and slopes
  const legs = LEGS.map((leg) => {
    const p = ['upper', 'fore', 'cannon', 'pastern', 'hoof'].map((n) => J[n + leg]), toe = K['toe' + leg], heel = K['heel' + leg], a = sub(p[1], p[0]), b = sub(p[2], p[1]), c = sub(p[3], p[2]), q = sub(p[4], p[3]), h = sub(toe, p[4]);
    const flat = (v) => Math.hypot(v[1], v[2]), L = { leg, side: sideOf(leg), fore: isFore(leg), a, b, c, q, h, long: toe[2] - heel[2], la: flat(a), lb: flat(b), lc: flat(c), A: ang(a), B: ang(b), C: ang(c), dx: a[0] + b[0] + c[0], home: [toe[0], 0, toe[2]], ids: ['upper', 'fore', 'cannon', 'pastern', 'hoof'].map((n) => BONE[n + leg]) };
    // state: where it stands or is going, and how far through its stance or swing it is
    return Object.assign(L, { on: true, u: 0.5, s: 1, phase: 0, at: 0, x: 0, y: 0, z: 0, yaw: 0, tilt: ONE, from: [0, 0, 0], fromYaw: 0, fromTilt: ONE, p0: 0, h0: 0, toe: [0, 0, 0], face: 0, lean: ONE, hoof: 0, past: 0, was: null, speed: 0, slides: false, over: 0, taut: 0, k0: 0, cannon: 0, fetlock: 0, flex: 0, air: false, gy: 0, wait: 0, rest: 0 });
  });
  const by = Object.fromEntries(legs.map((l) => [l.leg, l])), FORE = [by.LF, by.RF], HIND = [by.LH, by.RH], N = {}; for (const n of NUMBERS) N[n] = GAITS.walk[n];
  const S = { rig, struck: [], gait: 'walk', lead: 1, phase: 0, speed: 0, moving: false, stride: 1.6, duty: 0.62, clock: o.seed || 0, bones: null, legs, go: 0 };
  let first = true, px = 0, py = 0, pz = 0, pyaw = 0, vx = 0, vz = 0, om = 0, acc = 0, size = 1, yF = 0, yH = 0, sF = 0, sH = 0, leanNow = 0, bendNow = 0, gF = 0, gH = 0, nodNow = 0, tailYaw = 0, tailV = 0, slideNow = 0, airNow = 0, extra = 0, look = [0, 0], graze = 0, legTurn = 0, hillNow = 0; const Q = new Float32Array(rig.bones.length * 4), M = [0, 0, 0];
  const set = (id, q) => { const i = id * 4; Q[i] = q[0]; Q[i + 1] = q[1]; Q[i + 2] = q[2]; Q[i + 3] = q[3]; };
  S.reset = () => { first = true; };

  // where a leg's toe belongs when the animal stands at `p` turned `yaw`, its feet `wide` apart
  const homeOf = (l, p, yaw, wide = 1) => { const x = l.home[0] * wide * size, z = l.home[2] * size, c = Math.cos(yaw), s = Math.sin(yaw); return [p[0] + x * c + z * s, p[1] - x * s + z * c]; };
  // the ground under a spot, and how it slopes there: taken over a hoof's length, and as level where it is the edge of something
  function floor(l, at, x, z, yaw, tilt = true) {
    const y = at.y, near = 0.7 * size, h = (a, b) => (at.ground ? clamp(at.ground(a, b, y), y - near, y + near) : y); l.x = x; l.z = z; l.yaw = yaw; l.y = h(x, z); if (!tilt || !at.ground) { l.tilt = ONE; return; }
    const e = 0.09 * size, s = Math.sin(yaw), c = Math.cos(yaw), b = l.y - h(x - s * e * 1.4, z - c * e * 1.4), w = h(x + c * e, z - s * e) - h(x - c * e, z + s * e), up = Math.abs(b) > 0.09 * size ? 0 : Math.atan2(b, e * 1.4), over = Math.abs(w) > 0.11 * size ? 0 : Math.atan2(w, e * 2);
    l.tilt = mul(qx(-clamp(up, -0.6, 0.6)), qz(clamp(over, -0.5, 0.5)));      // (in the hoof's own frame, before its yaw)
  }

  S.step = (dt, at) => {
    S.struck.length = 0; size = at.size || 1; S.size = size; const w0 = size * k, vk = Math.sqrt(w0), here = [at.x, at.z];
    if (first || Math.hypot(at.x - px, at.z - pz) > 2.6 * size) {
      for (const l of legs) { const [x, z] = homeOf(l, here, at.yaw); floor(l, at, x, z, at.yaw); l.on = true; l.s = 1; l.u = 0.5; l.toe = [l.x, l.y, l.z]; l.face = l.yaw; l.lean = l.tilt; l.hoof = l.past = 0; l.was = null; l.slides = false; l.air = false; l.at = footfall('walk')[l.leg]; }
      first = false; vx = vz = om = acc = 0; px = at.x; py = at.y; pz = at.z; pyaw = at.yaw; S.moving = false; S.go = 0; S.gait = 'walk'; for (const n of NUMBERS) N[n] = GAITS.walk[n]; gF = at.fore ?? at.y; gH = at.hind ?? at.y; yF = yH = 0; leanNow = bendNow = nodNow = 0; S.duty = 0.72;
    }
    if (!(dt > 0)) { body(0, at); return; } dt = Math.min(dt, 0.1); S.clock += dt;
    // ---- how it is going, from where it is drawn: smooth enough that a frame late or early is not a stumble
    const q = 1 - Math.exp(-dt * 18), nx = (at.x - px) / dt, nz = (at.z - pz) / dt, no = wrap(at.yaw - pyaw) / dt, was = Math.hypot(vx, vz); vx += (nx - vx) * q; vz += (nz - vz) * q; om += (clamp(no, -5, 5) - om) * q; px = at.x; py = at.y; pz = at.z; pyaw = at.yaw;
    const fw = [Math.sin(at.yaw), Math.cos(at.yaw)], along = vx * fw[0] + vz * fw[1], sp = Math.hypot(vx, vz), spin = Math.abs(om) * 0.62 * size, eff = Math.hypot(sp, spin), v = eff / vk; acc += ((sp - was) / dt - acc) * (1 - Math.exp(-dt * 5)); S.speed = sp; S.along = along;
    const inAir = !!at.air && (at.air.fore != null || at.air.hind != null), slide = clamp(at.slide || 0, 0, 1); slideNow += (slide - slideNow) * (1 - Math.exp(-dt * 9)); airNow += ((inAir ? 1 : 0) - airNow) * (1 - Math.exp(-dt * 10));
    // ---- which pace, on which lead
    const backing = along < -0.12 * vk && sp > spin * 0.6, was0 = S.gait; let want = backing ? 'back' : at.gait && at.gait !== 'halt' && GAITS[at.gait] ? at.gait : paceFor(v, S.gait === 'back' ? null : S.gait, o.gaits); if (!backing && at.gait) { const byV = paceFor(v, null, o.gaits), order = ['walk', 'trot', 'canter', 'gallop']; want = order[clamp(order.indexOf(want), order.indexOf(byV) - 1, order.indexOf(byV) + 1)] || byV; if (want === 'walk' && v > 2.9) want = 'trot'; if ((want === 'canter' || want === 'gallop') && v < 2.6) want = 'trot'; if (want === 'gallop' && v < 7) want = 'canter'; }
    if (sp < 0.6 * vk && !backing) want = 'walk';
    const lead0 = S.lead; if (at.lead) S.lead = at.lead; else if (Math.abs(om) > 0.22) { S.turned = (S.turned || 0) + dt * Math.sign(om) * 1; S.turned = clamp(S.turned, -0.35, 0.35); if (Math.abs(S.turned) >= 0.35) S.lead = Math.sign(S.turned); } else S.turned = (S.turned || 0) * Math.exp(-dt * 2);
    S.gait = want; const g = GAITS[want], fall = footfall(want, S.lead);
    if (want !== was0 || S.lead !== lead0 || S.shift == null) {      // the new pace's times, laid over the old ones where they fit best: no foot has further to drift than it must
      let bestE = 1e9, best = 0; for (let i = 0; i < 40; i++) { const sh = i / 40; let e = 0; for (const l of legs) { let d = (fall[l.leg] + sh - l.at) % 1; if (d < 0) d += 1; if (d > 0.5) d -= 1; e += d * d * (d < 0 ? 1.15 : 1); } if (e < bestE) { bestE = e; best = sh; } } S.shift = best;
    }
    const r1 = 1 - Math.exp(-dt * (g.lead ? 5 : 4)); for (const n of NUMBERS) N[n] += (g[n] - N[n]) * r1;
    // ---- the clock of the stride
    // (down again in front after a leap it is in its stride at once, though its hind end is still in the air: the fore foot that does not lead has just landed)
    const foreUp = inAir && at.air.fore != null, trail = S.lead > 0 ? 'R' : 'L', since = (a, b) => (fall[a] - fall[b] + 1) % 1; if (foreUp) S.leapt = 1; else if (S.leapt === 1) { S.leapt = 2; S.moving = true; S.phase = (fall[trail + 'F'] + S.shift + 1) % 1; for (const l of FORE) l.at = (fall[l.leg] + S.shift + 1) % 1; } else if (!inAir) S.leapt = 0;
    const go = (!inAir || S.leapt === 2) && (S.moving ? eff > 0.07 * vk : eff > 0.16 * vk), wasMoving = S.moving; S.moving = go;
    const L = g.stride(v) * k * size * (1 - 0.4 * Math.min(0.5, Math.abs(hillNow))), D1 = g.duty(v), T = clamp(L / Math.max(eff, 0.1 * vk), 0.36 * Math.sqrt(k * size), 2.1 * Math.sqrt(k * size)); S.duty += (D1 - S.duty) * (1 - Math.exp(-dt * 7)); S.stride = L; S.time = T; const D = S.duty;
    if (go && !wasMoving) {      // setting off: whichever hoof is furthest behind goes first, and the others fall in after it
      const back = legs.reduce((m, l) => { const h = homeOf(l, here, at.yaw), d = (l.x - h[0]) * vx + (l.z - h[1]) * vz + (l.rest > 0.3 ? -9 : 0) + (l.fore ? 0 : -0.02); return d < m[1] ? [l, d] : m; }, [null, 1e9])[0]; S.duty = Math.max(S.duty, 0.75); const f0 = footfall('walk', S.lead); for (const l of legs) l.at = f0[l.leg]; S.shift = 0; S.phase = (f0[back.leg] + 0.745) % 1; for (const l of legs) { l.on = true; l.u = 0.5; }
    } else if (go) S.phase = (S.phase + dt / T) % 1;
    S.go += ((go ? 1 : 0) - S.go) * (1 - Math.exp(-dt * 7));

    // ---- each leg
    const slow = clamp(0.5 / Math.max(T, 0.1) * dt, 0, 0.2); extra += ((g.hind || 0) - extra) * (1 - Math.exp(-dt * 7)); S.extra = extra;
    for (const l of legs) {
      const air = at.air ? (l.fore ? at.air.fore : at.air.hind) : null, turnAt = (t) => at.yaw + clamp(om * t, -1.2, 1.2); l.rest = Math.max(0, (l.rest || 0) - dt * 3);
      if (air != null) { leap(l, at, clamp(air, 0, 1)); continue; }
      if (l.air) {      // down again after a leap, and its stride goes on from there: of each pair the one that leads reaches on, and lands a moment later
        l.air = false; const late = go && l.leg[0] !== trail; if (!l.fore) l.at = (S.phase + (late ? since(l.leg, trail + 'H') : 0)) % 1; if (late) { lift(l); l.from0 = (S.phase - l.at + 2) % 1; } else { land(l, at, 2.5); l.u = 0; }
      }
      if (go && (!inAir || l.fore)) {
        // the foot drifts towards its time in the pace it is in, never so fast that it goes backwards or doubles its step
        let e = (fall[l.leg] + S.shift - l.at) % 1; if (e < 0) e += 1; if (e > 0.5) e -= 1; l.at = (l.at + clamp(e, -slow, slow) + 1) % 1;
        const ph = (S.phase - l.at + 2) % 1, D = S.duty + (l.fore ? 0 : extra);
        if (!l.fore && slideNow > 0.35) { skid(l, at); continue; }
        // it is in the air from where it left the ground until its time comes round again; a foot whose time has come before it is there hurries, it never skips
        const due = ph < D && !(!l.on && l.from0 != null && ph >= l.from0);
        if (due && (l.on || l.s > 0.93)) {
          if (!l.on) land(l, at, sp); l.u = ph / D; l.slides = false;
          // a leg stretched as far as it goes comes up early rather than drag its hoof
          const h = homeOf(l, here, at.yaw, N.wide), off = Math.hypot(l.x - h[0], l.z - h[1]); if ((off > 0.86 * w0 || l.taut > 0.03 * k) && l.u > 0.3) { lift(l); l.from0 = ph; } else stand(l);
        }
        if (!due || !l.on) {
          if (l.on) { lift(l); l.from0 = ph; } const s0 = l.from0 ?? D, s = due ? 1 : clamp((ph < s0 ? ph + 1 - s0 : ph - s0) / Math.max(0.05, 1 - s0), 0, 1); l.s = Math.max(l.s, Math.min(s, l.s + dt / (0.14 * vk))); const left = (1 - l.s) * (1 - D) * T, yaw = turnAt(left), mid = turnAt(left / 2) - at.yaw, c = Math.cos(mid), sn = Math.sin(mid), p = [at.x + (vx * c + vz * sn) * left, at.z + (vz * c - vx * sn) * left];
          const h = homeOf(l, p, yaw, N.wide), rx = h[0] - p[0], rz = h[1] - p[1], fvx = vx + om * rz, fvz = vz - om * rx, ahead = clamp(D * T * (l.fore ? 0.43 : 0.47), 0, 0.62 * w0 / Math.max(0.2, Math.hypot(fvx, fvz))), hill = hillNow * 0.66 * w0 * S.go; floor(l, at, h[0] + fvx * ahead + fw[0] * hill, h[1] + fvz * ahead + fw[1] * hill, yaw + l.side * (l.fore ? 0.02 : 0.08) * (1 - N.run * 0.6), l.s > 0.4);
          swing(l, at, l.s, (l.fore ? N.lift : N.liftH) * w0 * ease(0.05, 1.1, v / (g === GAITS.back ? 0.6 : 1)) * (1 - 0.8 * Math.min(0.5, Math.abs(hillNow))) + 0.02 * w0);
        }
      } else if (inAir) {      // the other end is up already: this one pushes off. A foot that is in the air then, or stands where it could not push for as long as it has to, steps in close under it first
        const left = Math.max(0, at.wait || 0), h = homeOf(l, here, at.yaw, 0.8), behind = (h[0] - l.x) * fw[0] + (h[1] - l.z) * fw[1]; if (l.on && !l.push && behind + sp * left > 0.62 * w0 && left > 0.1) { lift(l); l.push = 1; }
        if (l.on) { l.u = Math.min(1, l.u + dt / 0.36); stand(l); if (l.taut > 0.02 * k || behind > 0.8 * w0) { lift(l); l.push = 2; } }
        if (!l.on) {
          if (!l.push) { lift(l); l.push = 1; } l.s = Math.min(1, l.s + dt / 0.08);
          if (l.push === 1) { const to = clamp(sp * left * 0.5, 0, 0.55 * w0); floor(l, at, h[0] + fw[0] * to, h[1] + fw[1] * to, at.yaw, false); if (l.s >= 1) { land(l, at, 2.5); l.u = 0.5; stand(l); } else swing(l, at, l.s, 0.03 * w0); }
          else { const e = ease(0, 1, l.s); l.toe = [mix(l.from[0], h[0] - fw[0] * 0.66 * w0, e), mix(l.from[1], at.y + 0.05 * w0, e), mix(l.from[2], h[1] - fw[1] * 0.66 * w0, e)]; }      // (it has pushed as far as it goes, and trails)
        }
      }
      else {      // standing: whatever is out of its place is put right, one hoof at a time
        const [x, z] = homeOf(l, here, at.yaw), others = legs.some((q2) => q2 !== l && !q2.on), out = Math.hypot(x - l.x, z - l.z) / (0.1 * w0), round = Math.abs(wrap(at.yaw - l.yaw)) / 0.4; l.slides = false;
        if (!l.on) { l.s = Math.min(1, l.s + dt / 0.42); floor(l, at, x, z, at.yaw, true); if (l.s >= 1) { land(l, at, 0.5); stand(l); } else swing(l, at, l.s, 0.07 * w0); }
        else { l.u = 0.5; if ((out > 1 || round > 1) && !others && (l.wait += dt) > 0.05) { lift(l); l.s = 0; l.wait = 0; } else stand(l, dt); }
      }
    }
    body(dt, at);
    // how fast each hoof moves over the ground
    for (const l of legs) { l.speed = l.was ? Math.hypot(l.toe[0] - l.was[0], l.toe[1] - l.was[1], l.toe[2] - l.was[2]) / dt : 0; l.was = [...l.toe]; }
  };

  function lift(l) { l.on = false; l.s = 0; l.from = [...l.toe]; l.fromYaw = l.face; l.fromTilt = l.lean; l.h0 = l.hoof; l.p0 = l.past; l.gy = l.toe[1]; l.from0 = null; l.slides = false; l.over = 0; l.taut = 0; l.k0 = l.flex; }
  function land(l, at, speed) { l.on = true; l.s = 1; l.u = 0; l.toe = [l.x, l.y, l.z]; l.face = l.yaw; l.lean = l.tilt; S.struck.push({ leg: l.leg, x: l.x, y: l.y, z: l.z, speed, fore: l.fore }); }
  // on the ground: flat, the pastern giving under the weight, then the heel comes up and it rolls off its toe
  function stand(l, dt = 0) {
    l.toe[0] = l.x; l.toe[1] = l.y; l.toe[2] = l.z; l.face = l.yaw; l.lean = l.tilt; const u = l.u, w = S.go, fast = 1 - 0.18 * N.run, off = N.heel * DEG * Math.pow(ease(0.64 * fast, 1.03, u), 1.35) * w, load = Math.sin(Math.PI * clamp(u, 0, 1)) * N.drop * DEG * w + (1 - w) * 1.5 * DEG;
    const rest = l.rest > 0 ? ease(0, 1, l.rest) : 0; const h1 = off + rest * 24 * DEG, p1 = off * 0.62 - load + rest * 20 * DEG; if (dt) { const q = 1 - Math.exp(-dt * 9); l.hoof += (h1 - l.hoof) * q; l.past += (p1 - l.past) * q; } else { l.hoof = h1; l.past = p1; }
  }
  // through the air, from where it was lifted to where it will be set down
  function swing(l, at, s, high) {
    const e = s * s * s * (s * (s * 6 - 15) + 10), g = mix(s, e, 0.62), x = mix(l.from[0], l.x, g), z = mix(l.from[2], l.z, g), y = mix(l.from[1], l.y, g); l.s = s;
    // what stands between the two places (a step's edge, a kerb) is seen a little before the hoof is there, and cleared
    if (at.ground) { const g2 = Math.min(1, g + 0.2), q = clamp(at.ground(mix(l.from[0], l.x, g2), mix(l.from[2], l.z, g2), at.y), at.y - 0.7 * size, at.y + 0.7 * size), q1 = clamp(at.ground(x, z, at.y), at.y - 0.7 * size, at.y + 0.7 * size); l.over += (Math.max(0, q - mix(l.from[1], l.y, g2), q1 - y) - l.over) * 0.4; }
    l.toe = [x, y + bump(s) * high + Math.max(0, l.over - bump(s) * high * 0.5) * ease(0, 0.12, s) * (1 - ease(0.9, 1, s)), z]; l.face = l.fromYaw + wrap(l.yaw - l.fromYaw) * e; l.lean = slerp(l.fromTilt, l.tilt, ease(0.4, 1, s)); l.swing = true;
  }
  // the hind feet of a horse that stops all at once: down, and sliding under it
  function skid(l, at) { const h = homeOf(l, [at.x, at.z], at.yaw, 0.9), f = 0.34 * size * k * slideNow; if (!l.on) land(l, at, S.speed); floor(l, at, h[0] + Math.sin(at.yaw) * f, h[1] + Math.cos(at.yaw) * f, at.yaw); l.u = 0.35; l.slides = true; stand(l); l.hoof = -3 * DEG; }
  // over something: folded under the body, then reaching for the ground
  function leap(l, at, p) {
    if (!l.air) { lift(l); l.air = true; l.p = 0; l.push = false; } l.p = p; const h = homeOf(l, [at.x, at.z], at.yaw, 0.6), c = Math.cos(at.yaw), s = Math.sin(at.yaw), rise = l.fore ? at.riseF ?? 0 : at.riseH ?? 0, w0 = size * k, lead = l.side === S.lead ? 1 : 0, on = clamp(S.duty * S.time * S.speed * 0.45 / w0, 0.12, 0.58);
    // tucked: how far forward of its place and how high under the body the toe is carried
    const tz = l.fore ? mix(0.10, on, ease(0.35, 1, p)) + lead * 0.05 : mix(-0.42, on * 0.8, ease(0.25, 0.95, p)), ty = l.fore ? 0.50 : 0.44, tuck = ease(0, 0.38, p) * (1 - ease(0.62, 1, p)), y0 = at.y + rise;
    const T = [h[0] + s * tz * w0, y0 + ty * w0 * tuck, h[1] + c * tz * w0], a = ease(0, 0.22, p); floor(l, at, T[0], T[2], at.yaw, false); l.toe = [mix(l.from[0], T[0], a), mix(l.from[1], T[1], a), mix(l.from[2], T[2], a)]; l.face = at.yaw; l.lean = ONE; l.s = p; l.swing = true; l.on = false; l.tuck = tuck;
  }

  // ------------------------------------------------------------------------------------------------ the body over the legs, in its own frame
  const P0 = {}; for (const n of ['hips', 'loin', 'back', 'withers']) P0[n] = J[n];
  function body(dt, at) {
    const c = Math.cos(at.yaw), s = Math.sin(at.yaw), local = (p) => { const dx = p[0] - at.x, dz = p[2] - at.z; return [(dx * c - dz * s) / size, (p[1] - at.y) / size, (dx * s + dz * c) / size]; }, kq = (r) => (dt > 0 ? 1 - Math.exp(-dt * r) : 1), w = S.go, R = N.run;
    // how the ground lies under each end (from the feet that stand on it, if nobody says)
    const under = (pair, given) => { if (given != null) return (given - at.y) / size; let y = 0, n = 0; for (const l of pair) { const q = l.on ? 1 : 0.35; y += (l.on ? l.y : at.ground ? l.y : at.y) * q; n += q; } return (y / n - at.y) / size; };
    const tF = under(FORE, at.fore), tH = under(HIND, at.hind); gF += (tF - gF) * kq(at.air ? 30 : 11); gH += (tH - gH) * kq(at.air ? 30 : 11); hillNow += (clamp((gF - gH) / base, -0.6, 0.6) * (at.air ? 0 : 1) - hillNow) * kq(5);
    // how loaded each end is: a walking horse is highest over a leg that stands, a trotting or galloping one sinks on it and is highest in the air
    const load = (pair) => pair.reduce((m, l) => m + (l.on && !l.air ? Math.sin(Math.PI * clamp(l.u, 0, 1)) ** 2 : 0), 0); sF += (load(FORE) - sF) * kq(26); sH += (load(HIND) - sH) * kq(26);
    const mean = mix(0.62, 0.4, R), wave = (x) => mix(1.5, -1.25, R) * (x - mean) * N.bob * k * w, low = -N.low * k * w, air = airNow; let hF = gF + low + wave(sF) + (at.air ? 0 : 0), hH = gH + low + wave(sH) - slideNow * 0.24 * k;
    hF += slideNow * 0.03 * k - graze * 0.085 * k * (1 - w);
    // leaning into a turn, and bending along it
    const lean = clamp(-Math.atan(S.speed * om / G9) * 0.72, -0.34, 0.34) * (1 - air), bend = clamp(om / Math.max(1.2, S.speed) * 0.62, -0.32, 0.32) * ease(0.1, 0.8, S.speed + Math.abs(om)); leanNow += (lean - leanNow) * kq(5); bendNow += (bend - bendNow) * kq(5);
    // the pelvis goes with the hind legs: turned after the one that reaches forward, dropped on the side of the one in the air
    const F = legs.map((l) => local(l.toe)), reachH = clamp((F[2][2] - F[3][2]) / (1.1 * k), -1, 1), reachF = clamp((F[0][2] - F[1][2]) / (1.1 * k), -1, 1), stH = (by.LH.on ? 1 : 0) - (by.RH.on ? 1 : 0); legTurn += (stH - legTurn) * kq(8);
    const yawP = -reachH * mix(4, 2.2, R) * DEG * w, rollP = legTurn * mix(2.2, 1, R) * DEG * w + (by.LH.rest - by.RH.rest) * -2.6 * DEG, mid = ((F[2][2] + F[3][2]) / 2 - by.LH.home[2]) / k, tuck = clamp(mid * mix(4, 17, R) * w, -9, 13) * DEG + slideNow * 13 * DEG - (at.air ? (at.air.hind ?? 0) > 0 ? ease(0.1, 0.5, at.air.hind) * 5 * DEG : 0 : 0);
    const zf = J.upperLF[2], zh = J.upperLH[2], span = zf - zh; hF += clamp(acc * 0.004, -0.02, 0.02) * w; hH += clamp(-acc * 0.004, -0.02, 0.02) * w;
    // no higher than the standing legs can reach: worked out from where their hooves are
    yF = first ? hF : yF + (hF - yF) * kq(28); yH = first ? hH : yH + (hH - yH) * kq(28);
    let H, pose;
    for (let turnN = 0; turnN < 3; turnN++) { pose = trunk(yF, yH, zf, zh, span, tuck, yawP, rollP); let over = 0; for (const l of legs) { if (l.air) continue; const m = reach(l, pose, F[legs.indexOf(l)], at); if (m > 1e-4) { over = 1; if (l.fore) yF -= m; else yH -= m; } } if (!over) break; }
    H = pose; M[0] = H.hips[0] - J.hips[0]; M[1] = H.hips[1] - J.hips[1]; M[2] = H.hips[2] - J.hips[2];
    set(BONE.hips, H.qp); set(BONE.loin, mul(inv(H.qp), H.ql)); set(BONE.back, mul(inv(H.ql), H.qb)); set(BONE.withers, mul(inv(H.qb), H.qw));
    for (const l of legs) solve(l, H, F[legs.indexOf(l)], at, true);
    head(dt, at, H, w, R, bendNow); S.saddle = { q: H.qb, at: add(H.back, turn(H.qb, sub(S.seat || [0, J.back[1], J.back[2]], J.back))) };
  }
  // the trunk with its fore end raised by yF and its hind end by yH: where the hips are, and how each piece of the back is turned
  function trunk(yF, yH, zf, zh, span, tuck, yawP, rollP) {
    let pitch = -Math.asin(clamp((yF - yH) / span, -0.8, 0.8)), out; const side = -Math.sin(leanNow) * hipY * 0.9, B = bendNow;
    for (let i = 0; i < 3; i++) {
      const qp = mul(mul(qy(-B * 0.34 + yawP), qz(leanNow + rollP)), qx(pitch + tuck)), qb = mul(mul(qy(B * 0.10 - yawP * 0.25), qz(leanNow - rollP * 0.25)), qx(pitch)), ql = slerp(qp, qb, 0.55), qw = mul(qb, mul(qy(B * 0.16), qx(-tuck * 0.12)));
      // the hips are where their own joint of the legs comes out at the right height
      const hipJ = turn(qp, sub([0, J.upperLH[1], zh], J.hips)), hips = [J.hips[0] + side, J.upperLH[1] + yH - hipJ[1], zh - hipJ[2] + (span - span * Math.cos(pitch)) * 0.5], loin = add(hips, turn(qp, sub(J.loin, J.hips))), back = add(loin, turn(ql, sub(J.back, J.loin))), withers = add(back, turn(qb, sub(J.withers, J.back))), sh = add(withers, turn(qw, sub([0, J.upperLF[1], zf], J.withers)));
      out = { hips, loin, back, withers, qp, ql, qb, qw }; const miss = J.upperLF[1] + yF - sh[1]; if (Math.abs(miss) < 1e-4) break; pitch -= miss / span;
    }
    return out;
  }
  // where a leg hangs from: a fore leg from the point of its shoulder blade, which swings forward with it
  function root(l, H, toe) {
    if (!l.fore) return [add(H.hips, turn(H.qp, sub(J['upper' + l.leg], J.hips))), H.qp]; const b = J['blade' + l.leg], ahead = clamp((toe[2] - l.home[2]) / (0.62 * k), -1, 1.15) * 11 * DEG + (l.tuck || 0) * 7 * DEG * (l.air ? 1 : 0), q = mul(H.qw, qx(-ahead)), at = add(H.withers, turn(H.qw, sub(b, J.withers))); l.blade = q; return [add(at, turn(q, sub(J['upper' + l.leg], b))), q];
  }
  // the fetlock over a hoof whose toe is at `toe`: up the hoof, up the pastern, each at its own slope
  function ankle(l, toe, hoof, past, at) { const yw = wrap(l.face - at.yaw), hq = mul(mul(qy(yw), l.lean), qx(hoof)), pq = mul(mul(qy(yw * 0.5), slerp(ONE, l.lean, 0.7)), qx(past)), c = sub(toe, turn(hq, l.h)); l.hq = hq; l.pq = pq; return sub(c, turn(pq, l.q)); }
  const most = (l) => l.max ||= l.fore ? Math.sqrt(l.la ** 2 + (l.lb + l.lc) ** 2 + 2 * l.la * (l.lb + l.lc) * Math.cos(23 * DEG)) : hindLong(l, -27 * DEG);
  const least = (l) => l.min ||= l.fore ? (() => { const g = l.C - l.B - 138 * DEG, x = l.lb + l.lc * Math.cos(g), z = l.lc * Math.sin(g), Lb = Math.hypot(x, z), w = 95 * DEG + Math.atan2(z, x); return Math.sqrt(l.la ** 2 + Lb ** 2 + 2 * l.la * Lb * Math.cos(w)); })() : hindLong(l, 80 * DEG);      // (folded as far as it goes)
  const hindLong = (l, f) => { const a = l.A, b = a + (l.B - l.A) - f, g = b + (l.C - l.B) + f; return Math.hypot(l.la * Math.sin(a) + l.lb * Math.sin(b) + l.lc * Math.sin(g), l.la * Math.cos(a) + l.lb * Math.cos(b) + l.lc * Math.cos(g)); };
  // by how much an end of the body must come down for this leg to reach its hoof (the heel is let up first, as far as it goes)
  function reach(l, H, toe, at) {
    if (!l.on && l.s < 0.55) return 0; const S0 = root(l, H, toe)[0], can = most(l) * 0.997, soon = l.on ? 1 : ease(0.55, 1, l.s); let d = 0; for (let i = 0; i < 7; i++) { const p = ankle(l, toe, l.hoof, l.past, at); d = len(sub(p, S0)); if (d <= can || !l.on || l.u < 0.45 || toe[2] > S0[2]) break; l.hoof = Math.min(l.hoof + 7 * DEG, 74 * DEG); l.past = Math.min(l.past + 4.5 * DEG, 46 * DEG); }
    l.taut = Math.max(0, d - can); if (d <= can) return 0; const p = ankle(l, toe, l.hoof, l.past, at), flat = Math.hypot(p[0] - S0[0], p[2] - S0[2]), h = Math.sqrt(Math.max(0.01, can * can - flat * flat)); return Math.max(0, S0[1] - p[1] - h) * soon;
  }
  // the leg bent to its hoof. In the air the hoof hangs from the leg, so the two are worked out in turns until they agree
  function solve(l, H, toe, at, write) {
    const [S0, qr] = root(l, H, toe), up = !l.on, s = l.s, tk = l.air ? l.tuck : 0; let F, r;
    for (let i = 0; i < (up ? 6 : 1); i++) {
      if (up) {
        const start = l.air ? 1 - ease(0, 0.2, l.p) : 1 - ease(0, 0.24, s), end = l.air ? ease(0.72, 1, l.p) : ease(0.7, 0.985, s), fold = (l.air ? 78 * tk : N.fold * (l.fore ? 1 : 0.86) * ease(0, 0.3, s) * (1 - ease(0.42, 0.9, s))) * DEG, own = Math.max(0, 1 - start - end), cannon = l.cannon, p = cannon + 16 * DEG * (1 - end) + fold, h = p + (l.fore ? 10 : 14) * DEG;
        l.past = cannon + clamp(l.p0 * start + p * own + -3 * DEG * end - cannon, -52 * DEG, 88 * DEG); l.hoof = l.past + clamp(l.h0 * start + h * own + -4 * DEG * end - l.past, -24 * DEG, 40 * DEG);
      }
      F = ankle(l, toe, l.hoof, l.past, at); r = bend(l, S0, F, up ? (l.air ? 112 * DEG * tk : l.k0 * (1 - ease(0, 0.3, s))) : l.fore ? N.knee * DEG * ease(0.8, 1.02, l.u) * S.go : 0, up ? (l.air ? 1 : ease(0, 0.3, s) * (1 - ease(0.8, 0.99, s))) : 0, up ? (l.air ? 0.6 : ease(0, 0.12, s) * (1 - ease(0.8, 1, s))) : 0); l.cannon += (-(r.c - l.C) - l.cannon) * (up && i ? 0.6 : 1);
    }
    // (what is left between the two is taken up by the toe, which is in the air)
    if (up) { const c1 = -(r.c - l.C), p1 = c1 + clamp(l.past - c1, -56 * DEG, 92 * DEG); if (Math.abs(p1 - l.past) > 1e-3) { l.hoof += p1 - l.past; l.past = p1; ankle(l, toe, l.hoof, l.past, at); } l.cannon = c1; }
    if (!write) return; const rl = qz(r.roll), q1 = mul(rl, qx(-(r.a - l.A))), q2 = mul(rl, qx(-(r.b - l.B))), q3 = mul(rl, qx(-(r.c - l.C))), [i1, i2, i3, i4, i5] = l.ids;
    if (l.fore) { set(BONE['blade' + l.leg], mul(inv(H.qw), qr)); } set(i1, mul(inv(qr), q1)); set(i2, mul(inv(q1), q2)); set(i3, mul(inv(q2), q3)); set(i4, mul(inv(q3), l.pq)); set(i5, mul(inv(l.pq), l.hq)); l.miss = r.miss; l.angles = { a: r.a, b: r.b, c: r.c };
  }
  // the three long pieces between S (shoulder or hip) and F (fetlock): the slope of each, and how the whole leg leans sideways
  function bend(l, S0, F0, knee, free, soft = 0) {
    let F = F0; if (soft > 0) { const v = sub(F0, S0), d = len(v), can = most(l) * 0.997, ds = 0.075 * can * soft, da = can - ds; if (d > da) F = add(S0, scale(v, (da + ds * (1 - Math.exp((da - d) / ds))) / d)); else { const near = least(l); if (d < near) F = add(S0, scale(v, near / Math.max(1e-3, d))); } }
    const d3 = sub(F, S0), ry = Math.hypot(d3[0], d3[1]), dx = clamp(l.dx, -ry * 0.9, ry * 0.9), roll = Math.atan2(d3[1], d3[0]) - Math.atan2(-Math.sqrt(ry * ry - dx * dx), dx), ty = Math.sqrt(ry * ry - dx * dx), tz = d3[2], d = Math.hypot(ty, tz), to = Math.atan2(tz, ty); let a, b, c, miss = 0;
    if (l.fore) {      // knee: how far it is folded; the elbow does the rest, and the knee helps out where the elbow has gone as far as it goes
      const lo = 24 * DEG, hi = 97 * DEG, tr = (kn) => { const g = l.C - l.B - kn, x = l.lb * 1 + l.lc * Math.cos(g), z = l.lc * Math.sin(g), Lb = Math.hypot(x, z), off = Math.atan2(z, x), cw = (d * d - l.la * l.la - Lb * Lb) / (2 * l.la * Lb), om2 = Math.acos(clamp(cw, -1, 1)); return { Lb, off, e: om2 - off, om2, cw }; };
      // in the air knee and elbow share what the leg has to shorten, about two to one: of the many ways to fold that reach the hoof this is one that changes evenly with the distance
      const far = (q) => q.cw > 1 || q.e < lo, e0 = Math.max(l.B - l.A, tr(0).e * (1 - free)); let kn = 0; if (free > 0 && !far(tr(0))) { const odd = (m) => tr(m).e - e0 - 0.5 * m; if (odd(0) > 0) { let p = 0, q = 145 * DEG; for (let i = 0; i < 16; i++) { const m = (p + q) / 2; if (odd(m) > 0) p = m; else q = m; } kn = p; } }
      { const want = Math.max(0, knee), d0 = kn - want, soft = 14 * DEG; kn = (kn + want + Math.sqrt(d0 * d0 + soft * soft * Math.min(1, want / soft))) / 2; } let t = tr(kn);
      if (far(t)) { let p = 0, q = kn; for (let i = 0; i < 16; i++) { const m = (p + q) / 2; if (far(tr(m))) q = m; else p = m; } kn = p; t = tr(kn); } else if (t.e > hi) { let p = kn, q = 145 * DEG; for (let i = 0; i < 14; i++) { const m = (p + q) / 2; if (tr(m).e > hi) p = m; else q = m; } kn = q; t = tr(kn); }
      const w2 = clamp(t.om2, lo * 0.6, hi + 0.9), phi = Math.atan2(t.Lb * Math.sin(w2), l.la + t.Lb * Math.cos(w2)); a = to - phi; b = a + w2 - t.off; c = b + (l.C - l.B) - kn; l.flex = kn; miss = Math.abs(d - Math.hypot(t.Lb * Math.sin(w2), l.la + t.Lb * Math.cos(w2)));
    } else {      // stifle and hock fold as one
      let p = -27 * DEG, q = 82 * DEG; const lf = (f) => { const b1 = l.B - l.A - f, g1 = b1 + (l.C - l.B) + f; return Math.hypot(l.la + l.lb * Math.cos(b1) + l.lc * Math.cos(g1), l.lb * Math.sin(b1) + l.lc * Math.sin(g1)); };
      for (let i = 0; i < 18; i++) { const m = (p + q) / 2; if (lf(m) > d) p = m; else q = m; } const f = (p + q) / 2, b1 = l.B - l.A - f, g1 = b1 + (l.C - l.B) + f, phi = Math.atan2(l.lb * Math.sin(b1) + l.lc * Math.sin(g1), l.la + l.lb * Math.cos(b1) + l.lc * Math.cos(g1)); a = to - phi; b = a + b1; c = a + g1; l.flex = f; miss = Math.abs(d - lf(f));
    }
    return { a, b, c, roll, miss };
  }

  // ---- neck, head, ears and tail
  // how far the neck has to come down for the muzzle to be in the grass in front of the fore feet, the head hanging nearly upright
  let eat = 0; const LONGER = 0.17, restHead = ang(sub(K.nose, J.head)), headDown = restHead + 14 * DEG;
  function feed(H, at, pb) {
    const foot = add(H.withers, turn(H.qw, sub(J.neck1, J.withers))), c = Math.cos(at.yaw), s = Math.sin(at.yaw), a = scale(sub(J.neck2, J.neck1), 1 + LONGER), b = scale(sub(J.neck3, J.neck2), 1 + LONGER), e = scale(sub(J.head, J.neck3), 1 + LONGER), n = sub(K.nose, J.head), end = (q) => { const g1 = pb + q * 0.66, g2 = g1 + q * 0.27, g3 = g2 + q * 0.07, p = add(add(add(foot, turn(qx(g1), a)), turn(qx(g2), b)), turn(qx(g3), e)); return add(p, turn(qx(headDown), n)); }; let lo = 20 * DEG, hi = 145 * DEG;
    for (let i = 0; i < 12; i++) { const m = (lo + hi) / 2, p = end(m), x = at.x + p[2] * s * size, z = at.z + p[2] * c * size, gy = at.ground ? (clamp(at.ground(x, z, at.y), at.y - 0.6, at.y + 0.6) - at.y) / size : 0; if (p[1] > gy + 0.035) lo = m; else hi = m; } return hi;
  }
  function head(dt, at, H, w, R, B) {
    const kq = (r) => (dt > 0 ? 1 - Math.exp(-dt * r) : 1), t = S.clock, mood = at.mood || {}, noise = (f, p) => Math.sin(t * f + p) * 0.6 + Math.sin(t * f * 1.73 + p * 2.1) * 0.4;
    // the neck goes down as the fore end takes the weight: twice a stride in a walk, once in a canter
    nodNow += (((sF - mix(0.62, 0.4, R)) * N.nod * w) - nodNow) * kq(13); const down = (N.neck * w + (mood.low || 0) + nodNow - slideNow * 16 - airNow * (at.air ? mix(8, -26, clamp(at.air.fore ?? 1, 0, 1)) : 0) + (1 - w) * noise(0.31, 1) * 2) * DEG, turnTo = clamp((mood.yaw ?? 0) + B * 1.1 + (1 - w) * (noise(0.23, 4) * 0.10), -0.9, 0.9);
    look[0] += (turnTo - look[0]) * kq(4); look[1] += (down - look[1]) * kq(w > 0.5 ? 30 : 5); graze += (((mood.graze || 0)) - graze) * kq(1.9);
    const pb = Math.asin(clamp(2 * (H.qb[3] * H.qb[0] - H.qb[1] * H.qb[2]), -1, 1)), lvl = -pb * 0.55, gz = graze * graze * (3 - 2 * graze), y = look[0] * (1 - gz * 0.6), shake = mood.shake ? Math.sin(t * 21) * mood.shake * 0.2 : 0;
    if (gz > 0.01) { eat += (feed(H, at, pb) - eat) * (first || eat === 0 ? 1 : kq(6)); } const n1 = mix(look[1] * 0.5 + lvl * 0.4, eat * 0.66, gz), n2 = mix(look[1] * 0.3 + lvl * 0.3, eat * 0.27, gz), n3 = mix(look[1] * 0.2 + lvl * 0.3, eat * 0.07, gz); S.stretch = gz * LONGER;
    set(BONE.neck1, mul(qy(y * 0.30), qx(n1))); set(BONE.neck2, mul(qy(y * 0.28), qx(n2))); set(BONE.neck3, mul(qy(y * 0.24), qx(n3))); set(BONE.head, mul(mul(qy(y * 0.18 + shake), qz(shake * 1.4)), qx(mix(-look[1] * 0.78 + (N.nose * w + (mood.nose || 0)) * DEG, headDown - pb - eat, gz)))); const chew = mood.graze > 0.5 ? Math.max(0, Math.sin(t * 7.5)) * 7 * DEG : 0; set(BONE.jaw, qx(chew));
    // ears: forward to what it attends to, each on its own now and then, back when it is cross or going flat out
    const back = clamp((mood.ears != null ? -mood.ears : 0) + (S.gait === 'gallop' ? 0.35 * w : 0), -1, 1); for (const sd of [1, -1]) { const own = Math.max(0, noise(0.9 + sd * 0.13, sd * 2) - 0.45) * 1.3, a = -14 * DEG * Math.max(0, -back) + (back > 0 ? back : own * 0.6) * 42 * DEG; set(sd > 0 ? BONE.earL : BONE.earR, mul(qy(sd * own * 0.7), qx(-a * 1 + 0))); }
    // the tail: carried higher the faster it goes, swung after the turns of its owner, and at flies when it stands
    const fly = Math.max(0, Math.sin(t * 0.37 + 2) * Math.sin(t * 0.83) - 0.55) * 2.2 * (1 - w), force = -om * 1.6 - tailYaw * 26 - tailV * 6 + legTurn * w * 1.6; if (dt > 0) { tailV += force * dt * 4; tailYaw = clamp(tailYaw + tailV * dt, -0.7, 0.7); } const sw = Math.sin(t * 5.2) * fly * 0.55, lift = (N.tail * w + airNow * 14 - slideNow * 12) * DEG, wob = (a) => Math.sin(t * 2.1 + a) * 0.025 + Math.sin(TAU * S.phase * (R > 0.5 ? 1 : 2) + a) * 0.06 * w;
    set(BONE.tail1, mul(qy(tailYaw * 0.3 + sw * 0.35), qx(lift * 0.7 + wob(0)))); set(BONE.tail2, mul(mul(qy(tailYaw * 0.3), qz((tailYaw + sw) * 0.5)), qx(lift * 0.5 + wob(1.2)))); set(BONE.tail3, mul(qz((tailYaw + sw) * 0.55 + Math.sin(t * 1.3) * 0.02), qx(lift * 0.35 + wob(2.4)))); set(BONE.tail4, mul(qz((tailYaw + sw) * 0.6), qx(lift * 0.3 + wob(3.4))));
    const sb = H.qb, str = inv(sb), hang = (sd) => { const v = turn(str, [0, -1, 0]); return mul(qx(clamp(-Math.atan2(v[2], -v[1]) * 0.8 + Math.sin(TAU * S.phase * 2 + sd) * 0.07 * w, -0.4, 0.4)), qz(clamp(-Math.atan2(v[0], -v[1]) * 0.5 * -1, -0.2, 0.2))); }; S.stirrup ||= {}; set(BONE.stirrupL, S.held?.[0] || hang(1)); set(BONE.stirrupR, S.held?.[1] || hang(-1));
  }

  S.lay = (st) => { st.quat.set(Q); st.move[0] = M[0]; st.move[1] = M[1]; st.move[2] = M[2]; st.stretch = S.stretch || 0; return st; };
  S.feet = () => legs.map((l) => ({ leg: l.leg, down: l.on && !l.air, slides: !!l.slides, x: l.toe[0], y: l.toe[1], z: l.toe[2], speed: l.speed, pitch: l.hoof, u: l.u, s: l.s, miss: l.miss || 0 }));
  S.turnRate = () => om;
  for (let i = 0; i < rig.bones.length; i++) Q[i * 4 + 3] = 1;
  return S;
}
// where every joint is, and how it is turned, in the animal's own frame (for whoever hangs something on it, and for the tests)
export function placeBones(rig, st) {
  const A = [], X = []; for (let i = 0; i < rig.bones.length; i++) { const b = rig.bones[i], q = [st.quat[i * 4], st.quat[i * 4 + 1], st.quat[i * 4 + 2], st.quat[i * 4 + 3]]; if (b.parent < 0) { A[i] = q; X[i] = [...b.pos]; continue; } const p = rig.bones[b.parent].pos, d = [b.pos[0] - p[0], b.pos[1] - p[1], b.pos[2] - p[2]]; if (b.name === 'hips') { d[0] += st.move[0]; d[1] += st.move[1]; d[2] += st.move[2]; } if (st.stretch && NECK.includes(i)) { d[0] *= 1 + st.stretch; d[1] *= 1 + st.stretch; d[2] *= 1 + st.stretch; } X[i] = add(X[b.parent], turn(A[b.parent], d)); A[i] = mul(A[b.parent], q); } return { A, X };
}

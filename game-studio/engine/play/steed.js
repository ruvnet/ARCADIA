// A four-legged animal as the physics has it, and how it answers to being asked for something: a pace, a way to go, a jump, a halt. It
// draws nothing, so it runs wherever the physics does. It is no car (car.js) and no upright walker (walker.js): it is as long as it is,
// so it stands on two walkers' capsules (physics.js), one under its fore end and one under its hind end, a fixed way apart. Each slides
// along walls, climbs steps, pushes what is loose and finds its own ground, and from the two come the way the animal faces, how it lies
// on a slope, and that it does not turn its hindquarters into a wall. In a leap each end has a flight of its own, the hind end a moment
// after the fore, as in life.
//
//   const H = createSteed(P, { pos, yaw, size, height, base, pace: { walk, trot, canter, gallop, back }, jump, water (how high it stands, if there is any), owner });
//   H.step(dt, { go (m/s, below 0 backwards), face (radians: turn that way) | turn (-1..1), jump (once), hard (pull up) })
//   H.x, H.y, H.z, H.yaw, H.speed, H.grounded; H.px .. H.pyaw as they were a step ago;   H.pose(a, out) -> what stride.js wants, blended a of the way
//   H.onJump, H.onLand;   H.ridden(true) somebody is up: it needs more room overhead;   H.place(x, y, z, yaw);   H.destroy()
import { clamp } from '../math.js';
import { angDiff } from './walker.js';
import { PACE } from '../animal/gaits.js';

const mix = (a, b, t) => a + (b - a) * t, ease = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const LEGS_UP = 0.6;      // a leaping horse folds its legs: its trunk rises by this much of what its hooves clear

export function createSteed(P, o = {}) {
  const k = o.size || 1, tall = (o.height || 1.62) * k, half = (o.base || 1.3) / 2 * k, R = 0.33 * k, vk = Math.sqrt(k), top = { ...PACE, ...(o.pace || {}) }, p0 = o.pos || [0, 0, 0], owner = o.owner || { steed: true, name: 'Horse' };
  const H = { steed: true, x: p0[0], y: p0[1], z: p0[2], yaw: o.yaw || 0, px: p0[0], py: p0[1], pz: p0[2], pyaw: o.yaw || 0, vx: 0, vz: 0, vy: 0, speed: 0, turn: 0, size: k, tall, half, pace: top, jump: o.jump ?? 1.1, grounded: true, slide: 0, lead: 0, asked: 0, ahead: null, onJump: null, onLand: null, up: false, blocked: 0, leapt: 0 };
  const end = (s, h) => ({ s, h, C: null, y: p0[1], py: p0[1], vy: 0, air: null, T: 0, t: 0, g: 0, y0: 0, wait: 0, fall: 0 }), F = end(1, tall * 1.16), B = end(-1, tall * 0.98), ends = [F, B]; H.fore = F; H.hind = B;
  const spot = (e, x = H.x, z = H.z, yaw = H.yaw) => [x + Math.sin(yaw) * half * e.s, z + Math.cos(yaw) * half * e.s];
  const make = (e, y = p0[1]) => { const [x, z] = spot(e); e.C?.destroy(); e.C = P.character({ pos: [x, y, z], radius: R, height: Math.max(e.h, R * 2.2), mass: 260 * k * k * k, step: 0.36 * k, owner }); e.y = e.py = e.C.y; }; make(F); make(B);
  H.bodies = () => [F.C.body, B.C.body];
  H.ridden = (on) => { if (H.up === on) return; H.up = on; F.h = on ? tall * 1.53 : tall * 1.16; const y = F.C.y; make(F, y - 0.03); };
  H.enable = (on) => { for (const e of ends) e.C.body.setEnabled(on); };
  H.place = (x, y, z, yaw) => { H.x = H.px = x; H.y = H.py = y; H.z = H.pz = z; if (yaw != null) H.yaw = H.pyaw = yaw; H.vx = H.vz = H.vy = H.speed = H.turn = H.slide = 0; for (const e of ends) { const [ex, ez] = spot(e); e.C.place(ex, y, ez); e.y = e.py = e.C.y; e.vy = 0; e.air = null; e.wait = 0; e.fall = 0; } H.asked = 0; now = [F.y, B.y]; was = now; };
  const mineIs = (h) => h && (h.collider.handle === F.C.collider.handle || h.collider.handle === B.C.collider.handle);
  // a ray that does not see the animal itself
  function see(o3, d3, max) { let from = o3, left = max, gone = 0; for (let i = 0; i < 3; i++) { const h = P.ray(from, d3, left, F.C.body, true); if (!h) return null; if (!mineIs(h)) { h.dist += gone; return h; } const s = h.dist + 0.02 + R * 2; gone += s; left -= s; if (left <= 0) return null; from = [from[0] + d3[0] * s, from[1] + d3[1] * s, from[2] + d3[2] * s]; } return null; }
  H.see = see;
  // what stands ahead within `reach` of its breast: how far off, how high its top is over the ground here, and whether it can be moved
  H.look = (reach) => {
    const f = [Math.sin(H.yaw), 0, Math.cos(H.yaw)], b = spot(F), y = F.y; let near = null;
    for (const h of [0.42, 0.62, 0.86, 1.08, 1.4]) { const r = see([b[0] + f[0] * R, y + h * k, b[1] + f[2] * R], f, reach); if (r && !r.walker && Math.abs(r.normal[1]) < 0.75 && (!near || r.dist < near.dist)) near = r; }
    if (!near) return null; const at = near.dist + R, crest = (dx) => { const r = see([b[0] + f[0] * (at + dx), y + 2.6 * k, b[1] + f[2] * (at + dx)], [0, -1, 0], 2.6 * k + 0.2); return r ? r.point[1] - y : 0; };
    return { dist: near.dist, top: Math.max(crest(0.06), crest(0.2), near.point[1] - y), loose: !!near.collider.parent?.()?.isDynamic?.(), owner: near.owner };
  };
  const flight = (high) => 2 * Math.sqrt(2 * Math.max(0.55 * k, high) * LEGS_UP / 9.81);      // how long an end is in the air over that much
  function leap(high) {      // high: what its hooves are to clear
    const h = Math.max(0.55 * k, high), T = flight(high); F.air = 0; F.t = 0; F.T = T; F.g = 8 * h / (T * T); F.vy = 4 * h / T; F.y0 = F.y; B.wait = clamp(half * 1.75 / Math.max(2.5, H.speed), 0.09, 0.34); B.next = { T, g: F.g, vy: F.vy }; H.leapt++; H.asked = 0; H.high = h; H.onJump?.(h);
  }

  H.step = (dt, want = {}) => {
    H.px = H.x; H.py = H.y; H.pz = H.z; H.pyaw = H.yaw; was = now; const air = F.air != null || B.air != null || B.wait > 0, v = H.speed, fast = v / vk; let go = want.go || 0;
    // ---- which way: it turns as tightly as its pace lets it, and slows for a turn it could not make
    const err = want.face != null ? angDiff(want.face, H.yaw) : 0, most = v < 0.4 * vk && v > -0.05 ? 1.7 : Math.min(1.75, 7.4 / Math.max(1, Math.abs(fast)), 0.55 + 6.8 / Math.max(1.2, Math.abs(fast))) , ask = want.face != null ? clamp(err * 3.4, -most, most) : clamp(want.turn || 0, -1, 1) * most;
    if (!air) H.turn += clamp(ask - H.turn, -dt * (fast < 3 ? 7 : 4.6), dt * (fast < 3 ? 7 : 4.6)); else H.turn *= Math.exp(-dt * 3);
    if (go > 0 && want.face != null) { const e = Math.abs(err); if (e > 1.9) go = Math.min(go, 1.6 * vk); else if (e > 1.1) go = Math.min(go, 3.6 * vk); else if (e > 0.6) go = Math.min(go, 6.5 * vk); }
    // ---- what is in the way: it will not run into it. Asked to jump, it measures its stride and goes from the right place
    if (want.jump) H.asked = 0.95; else H.asked = Math.max(0, H.asked - dt); H.ahead = null;
    if (!air && v > 0.8) {
      const s = H.look(1.1 + v * 0.55 + v * v / 15); H.ahead = s;
      if (s) { const can = H.jump > 0 && s.top <= H.jump * k + 0.03 && s.top > 0.3 * k, high = s.top + 0.17 + 0.25 / Math.max(1, v), off = Math.max(0.75 * k, 0.4 * flight(high) * v);      // (from where its fore hooves come over it a little before they are at their highest)
        if (H.asked > 0 && can) { H.asked = Math.max(H.asked, dt * 3); go = Math.max(go, 3.4 * vk); if (s.dist <= off + v * dt && v > 1.6 * vk) { if (v < 3.4 * vk) H.speed = 3.4 * vk; leap(high); } else if (v < 3.4 * vk) H.speed = Math.min(3.4 * vk, v + dt * 5); }
        else if (!s.loose || s.top > 0.7 * k) go = Math.min(go, Math.sqrt(Math.max(0, 2 * 6.5 * (s.dist - (s.top > 1.2 * k ? 0.75 : 0.18) * k)))); }
      else if (H.asked > 0 && H.asked < 0.86 && H.jump > 0) leap(0.72 * k);
    } else if (!air && H.asked > 0.9 && v > -0.2 && H.jump > 0) { const s = H.look(1.4); if (!s) { H.speed = Math.max(H.speed, 1.2); leap(0.5 * k); } }
    // ---- water: it wades, slower the deeper it is, and goes no deeper than its belly (by what is under it and before it, so that a bridge is a bridge)
    if (o.water != null && !air && H.y < o.water + 0.8 * k) {
      const wet = (o.water - H.y) / k; if (wet > 0.3) go = Math.min(go, mix(6.5, 1.7, clamp((wet - 0.3) / 0.5, 0, 1)) * vk);
      if (go > 0) { const far = half + 0.6 * k + v * v / 9, r = see([H.x + Math.sin(H.yaw) * far, H.y + 1.5 * k, H.z + Math.cos(H.yaw) * far], [0, -1, 0], 6); const deep = (o.water - (r ? r.point[1] : -1e9)) / k; if (deep > 0.95 && deep > wet) go = 0; }
    }
    // ---- how fast: up through the paces, and down again; pulled up hard from a gallop it slides
    if (!air) {
      const up = fast < 1.7 ? 2.3 : fast < 3.6 ? 2.9 : fast < 7 ? 3.6 : 3.4, d = go - H.speed, hard = want.hard && v > 5.5 * vk; if (hard) H.slide = 1; else if (v < 1.2 * vk || go > v) H.slide = 0; const down = H.slide ? 7.6 : go <= 0.05 ? 4.4 : 3.2;
      H.speed += clamp(d, -down * dt, up * dt); if (Math.abs(H.speed) < 0.02 && !go) H.speed = 0;
    }
    H.yaw += H.turn * dt; const f = [Math.sin(H.yaw), Math.cos(H.yaw)], cx = H.x + f[0] * H.speed * dt, cz = H.z + f[1] * H.speed * dt, order = H.speed >= 0 ? [F, B] : [B, F];
    // ---- each end goes where it should be, as far as what it meets lets it
    let worst = null, short = 1e-4;
    for (const e of order) {
      const [tx, tz] = spot(e, cx, cz), dx = tx - e.C.x, dz = tz - e.C.z; let dy = 0; if (e === B && B.wait > 0 && (B.wait -= dt) <= 0) { Object.assign(B, { air: 0, t: 0, T: B.next.T, g: B.next.g, vy: B.next.vy, y0: B.y, wait: 0 }); }
      if (e.air != null) { e.t += dt; dy = e.vy * dt - e.g * dt * dt / 2; e.vy -= e.g * dt; e.air = Math.min(0.985, e.t / e.T); } else if (!e.C.grounded) { e.vy = Math.max(-30, e.vy - 16 * dt); dy = e.vy * dt; e.fall += dt; } else { e.vy = 0; e.fall = 0; }
      const m = e.C.move(dx, dy, dz, e.carry); e.carry = null; e.y = e.C.y; const miss = Math.hypot(dx - m.x, dz - m.z); if (e.air != null && e.vy > 0 && m.y < dy * 0.2) e.vy = 0;
      if (e.C.grounded && e.air != null && e.vy <= 0 && e.t > 0.12) { e.air = null; e.vy = 0; if (e === F) { H.onLand?.(H.high); } }
      if (miss > short) { short = miss; worst = e; }
    }
    // ---- and the two are one animal: whichever was held back most is where it is, and the other a fixed way from it
    let dx = F.C.x - B.C.x, dz = F.C.z - B.C.z; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l; H.yaw = Math.atan2(dx, dz); const anchor = worst || F, ax = anchor.C.x - dx * half * anchor.s, az = anchor.C.z - dz * half * anchor.s; let nx = ax, nz = az; if (!worst) { nx = (F.C.x + B.C.x) / 2; nz = (F.C.z + B.C.z) / 2; }
    for (const e of ends) { const x = nx + dx * half * e.s, z = nz + dz * half * e.s; if (Math.hypot(x - e.C.x, z - e.C.z) > 1e-4) { e.C.x = x; e.C.z = z; e.C.body.setNextKinematicTranslation({ x, y: e.C.y + e.h / 2, z }); } }
    const went = (nx - H.x) * f[0] + (nz - H.z) * f[1]; H.vx = (nx - H.x) / dt; H.vz = (nz - H.z) / dt; H.x = nx; H.z = nz; if (!air && short > 0.004) { H.blocked += dt; const got = went / dt; if (Math.abs(got) < Math.abs(H.speed)) H.speed = mix(H.speed, got, 0.35); } else H.blocked = 0;
    H.grounded = F.air == null && B.air == null && (F.C.grounded || B.C.grounded); H.vy = (F.vy + B.vy) / 2; now = [low(F), low(B)]; H.y = (now[0] + now[1]) / 2;
  };
  // how high the ground is under an end as far as the drawing goes: in a leap the trunk rises less than the hooves clear
  const low = (e) => (e.air != null ? e.y - Math.max(0, e.y - e.y0) * (1 - mix(LEGS_UP, 1, ease(0.8, 1, e.air))) : e.y);
  let now = [low(F), low(B)], was = now;
  H.airborne = () => F.air != null || B.air != null;
  // where it is, a of the way from the last step to this one, as stride.js wants it
  H.pose = (a, out = {}) => { const d = angDiff(H.yaw, H.pyaw); out.x = mix(H.px, H.x, a); out.y = mix(H.py, H.y, a); out.z = mix(H.pz, H.z, a); out.yaw = H.pyaw + d * a; out.size = k; out.slide = H.slide; const f = mix(was[0], now[0], a), b = mix(was[1], now[1], a); out.fore = f; out.hind = b; out.air = F.air != null || B.air != null ? { fore: F.air, hind: B.air } : null; out.wait = Math.max(0, B.wait); out.riseF = f - out.y; out.riseH = b - out.y; return out; };
  H.destroy = () => { F.C.destroy(); B.C.destroy(); };
  return H;
}

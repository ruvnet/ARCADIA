// What the animals of field and wood do all day, as plain numbers. One herd keeps to one place. (After js/beasts.js of the Kawabe game, (c) 2026 rUv, github.com/ruvnet/kawabe)
//   const C = createMind('deer', ctx, { count, range, size, seed, aloft })      C.step(dt)      C.list: each { x, y, z, yaw, k, v, act, look, turn, up, flap, bank, wag }      C.visitors = [[x, z, still], ...]
import { rng } from '../math.js';
import { WILD } from './wilds.js';
const TAU = Math.PI * 2, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), turned = (a, b) => { let d = (a - b) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return d; };

// ---- what they do. Plain numbers, so it runs without a picture
export function createMind(kind, ctx, o = {}) {
  const K = WILD[kind]; if (!K) return null; const R = rng(((o.seed | 0) + 5) * 40503 >>> 0), any = (a, b) => a + R() * (b - a), x = { x: 0, y: 0, z: 0, ground: () => 0, surface: () => -1e9, ...ctx }, range = o.range ?? K.range, C = { kind, K, list: [], visitors: [], scared: 0, home: [x.x, x.z], size: o.size ?? 1, scare() {} }; for (let i = 0; i < 4; i++) R();
  const dry = (a, b) => x.ground(a, b) > x.surface(a, b) + 0.06, level = (a, b) => Math.abs(x.ground(a + 0.7, b) - x.ground(a - 0.7, b)) < 1 && Math.abs(x.ground(a, b + 0.7) - x.ground(a, b - 0.7)) < 1, many = clamp(Math.round(o.count ?? K.count), 1, 24), up = K.bird ? Math.round(many * (o.aloft ?? (K.aloft || 0) / 10)) : 0;
  for (let i = 0; i < many; i++) {
    const soar = i < up; let px = x.x, pz = x.z; for (let k = 0; k < 12; k++) { const a = R() * TAU, q = Math.sqrt(R()) * range * 0.7; px = x.x + Math.cos(a) * q; pz = x.z + Math.sin(a) * q; if (soar || (dry(px, pz) && level(px, pz) && !x.blocked?.(px, pz, 0.6))) break; }
    const c = { i, x: px, z: pz, y: 0, yaw: R() * TAU, st: soar ? 'soar' : 'rest', act: 'stand', t: any(0.3, 5), v: 0, look: 0, turn: 0, up: soar ? 1 : 0, flap: 0, bank: 0, wag: 0, lag: null, side: 0, k: K.k * any(0.92, 1.08) * C.size, a: R() * TAU, rad: any(0.35, 1) * Math.max(6, range), high: (K.high || any(7, 14)) * any(0.85, 1.15), way: i % 2 ? 1 : -1 }; c.y = Math.max(x.ground(c.x, c.z), x.surface(c.x, c.z)) + (soar ? c.high : 0); C.list.push(c);
  }
  const face = (c, to, dt, rate) => { const d = turned(to, c.yaw); c.turn = clamp(d, -1, 1); c.yaw += d * Math.min(1, dt * rate); };
  // along its heading; water, a drop or the end of its country turns it aside
  const go = (c, speed, dt) => { const s = speed * dt, ahead = s + 0.5, nx = c.x + Math.sin(c.yaw) * ahead, nz = c.z + Math.cos(c.yaw) * ahead, far = Math.hypot(nx - x.x, nz - x.z) > range * 4 + 14; if (!dry(nx, nz) || far || Math.abs(x.ground(nx, nz) - x.ground(c.x, c.z)) > 0.8 || x.blocked?.(nx, nz, 0.35)) { c.side ||= R() < 0.5 ? -1 : 1; c.yaw += c.side * dt * 4; c.turn = c.side; c.v = 0; return; } c.x += Math.sin(c.yaw) * s; c.z += Math.cos(c.yaw) * s; c.v = speed; c.side = 0; };
  const night = () => (x.night?.() ?? 0) > 0.75;
  function live(c, dt) {
    let d = 1e9, who = null; for (const v of C.visitors) { const q = Math.hypot(c.x - v[0], c.z - v[1]); if (q < d) { d = q; who = v; } } const away = who ? Math.atan2(c.x - who[0], c.z - who[1]) : 0, moving = who ? (who[2] ?? 1) < 0.5 : false; c.t -= dt; c.turn = 0; c.v = 0; c.look = 0; c.wag = 0;
    if (c.st === 'soar') { c.a += dt * c.way * 3.4 / c.rad; const ex = x.x + Math.cos(c.a) * c.rad - c.x, ez = x.z + Math.sin(c.a) * c.rad - c.z, l = Math.hypot(ex, ez) || 1, s = Math.min(l, 5.2 * dt); c.x += ex / l * s; c.z += ez / l * s; face(c, Math.atan2(ex, ez), dt, 4); c.v = 4; c.up = 1; c.bank = -c.way * 0.35; c.flap = Math.sin(c.a * 2.3 + c.rad) > 0.55 ? 0.7 : 0; c.y += (Math.max(x.ground(c.x, c.z), x.surface(c.x, c.z)) + c.high + Math.sin(c.a * 1.7) * 1.2 - c.y) * Math.min(1, dt * 1.5); return; }
    if (K.shy && !C.scared && d < K.shy * (moving ? 1 : 0.45)) C.scared = 0.001;
    if (C.scared && c.st !== 'flee' && c.st !== 'fly') { if (c.lag == null) c.lag = d < K.shy * 1.3 ? 0 : R() * 0.5; if (c.lag > 5 && d < K.shy * 0.8) c.lag = 0; if (K.tame && d > K.shy * 2.2) c.lag = 9; else if ((c.lag -= dt) <= 0) { c.st = K.bird ? 'fly' : 'flee'; c.t = K.tame ? any(0.8, 1.6) : any(3, 5); c.yaw0 = away + (R() - 0.5) * 0.8; c.lift = any(2.2, 3.4); c.act = 'stand'; } }
    if (c.st === 'fly') { const down = c.t <= -6 && d >= K.shy * 1.6, q = down ? range * 0.45 : range, ex = x.x + Math.cos(c.a) * q - c.x, ez = x.z + Math.sin(c.a) * q - c.z; face(c, c.t > -3 ? c.yaw0 : Math.atan2(ex, ez), dt, c.t > -3 ? 3 : down ? 2.6 : 1.2); const sp = down ? clamp(Math.hypot(ex, ez) * 0.7, 1.5, 7) : Math.min(8, 2 + (5 - c.t) * 2.4), g = Math.max(x.ground(c.x, c.z), x.surface(c.x, c.z)); c.x += Math.sin(c.yaw) * sp * dt; c.z += Math.cos(c.yaw) * sp * dt; c.v = sp; c.up = 1;
      // off and round in a wide turn; when nobody is about any more it comes down again where it was
      if (c.t > 0) { c.y += c.lift * dt; c.flap = 1; } else if (c.t > -6 || d < K.shy * 1.6) { c.flap = 0.35; c.y += (g + 11 - c.y) * Math.min(1, dt * 0.5); } else { c.flap = 0.6; c.y += (g + Math.max(0, Math.hypot(ex, ez) - 1.5) * 0.35 - c.y) * Math.min(1, dt * 1.1); if (c.y - g < 0.25 && dry(c.x, c.z)) { c.y = g; c.st = 'rest'; c.t = any(1, 3); c.lag = 9; c.up = 0; } } return; }
    if (c.st === 'flee') { c.act = 'stand'; face(c, c.side ? c.yaw : away + Math.sin(c.t * 2 + c.k * 9) * 0.3, dt, 6); go(c, K.run * Math.min(1, 0.45 + Math.max(0, 5 - c.t)), dt); if (c.t < 0) { if (d > (K.tame ? K.shy * 2 : K.shy * 2.4)) { c.st = 'rest'; c.t = any(2, 4); c.lag = 9; } else c.t = 1; } }
    else if (c.st === 'walk') { const ex = c.tx - c.x, ez = c.tz - c.z, l = Math.hypot(ex, ez); face(c, c.side ? c.yaw : Math.atan2(ex, ez), dt, 3); go(c, c.trot ? K.run * 0.5 : K.walk, dt); c.act = 'stand'; c.wag = K.friend ? 0.8 : 0; if (l < (c.trot ? 1.9 : 0.6) || c.t < 0) { c.st = 'rest'; c.trot = false; c.t = any(0.5, 2); } }
    else {
      if (K.friend && d < 9) { c.look = clamp(turned(Math.atan2(who[0] - c.x, who[1] - c.z), c.yaw), -1.2, 1.2); c.wag = d < 4 ? 1 : 0.3; if (d > 2.6 && c.t < 0 && Math.hypot(who[0] - x.x, who[1] - x.z) < range * 3) { c.st = 'walk'; c.trot = true; c.tx = who[0]; c.tz = who[1]; c.t = 4; return; } }
      else if (K.shy && d < K.shy * 1.9) { c.act = 'alert'; c.look = clamp(turned(Math.atan2(who[0] - c.x, who[1] - c.z), c.yaw), -1.2, 1.2); } else if (c.act === 'alert') { c.act = 'stand'; c.t = Math.min(c.t, 1); }
      if (c.t < 0) { const u = R(); if (u < 0.38 && !night()) { const a = R() * TAU, q = Math.sqrt(R()) * range, tx = x.x + Math.cos(a) * q, tz = x.z + Math.sin(a) * q; if (dry(tx, tz)) { c.st = 'walk'; c.tx = tx; c.tz = tz; c.t = 9; c.side = 0; } else c.t = 1; } else { c.act = night() && !K.bird && u < 0.75 ? 'lie' : K.sit && u < 0.38 + K.sit * 0.5 ? 'sit' : K.lie && u > 1 - K.lie ? 'lie' : u < 0.84 ? 'graze' : 'stand'; c.t = c.act === 'sit' || c.act === 'lie' ? any(6, 14) : any(2, 7); } }
    }
    const g = x.ground(c.x, c.z); c.y += (g - c.y) * Math.min(1, dt * 12); c.up = 0; c.flap = 0; c.bank = 0;
  }
  C.step = (dt) => { for (const c of C.list) live(c, dt); if (C.scared) { C.scared += dt; if (C.scared > 2 && C.list.every((c) => c.st !== 'flee' && (c.st !== 'fly' || c.t < -5))) { C.scared = 0; for (const c of C.list) if (c.st !== 'fly') c.lag = null; } } };
  return C;
}


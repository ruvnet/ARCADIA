// How a wing flies that somebody hangs beneath, as plain numbers: nothing here knows of a game or of a picture.
//   const W = createWing({ height(x, z), lift(x, y, z) -> how fast the air rises there, metres a second, hits(p, d, far), x, y, z, yaw, v, vy })
//   W.step(dt, { steer -1..1 (to the left of their way is +), pitch -1..1 (forward, down, is +) })
//   W.at, W.was      [x, y, z, the way they fly x y z, straight up off the wing x y z, bank]      W.v (through the air), W.vy, W.yaw, W.bank      W.events: take() -> [{ k: 'land' | 'crash' | 'lift' | 'swoop', ... }]
//
// Height and speed are one purse: what is dived away is there as speed, and pulled back becomes height again. What the air takes of it is a glider's own curve: least near 8 metres a second, much when it is
// slow and very much when it is fast. In a bank some more is lost. So nobody gets higher than they started, unless the air itself goes up: over warm ground, and where wind meets a slope.
import { clamp } from '../math.js';
const G = 9.81, wrap = (a) => a - Math.PI * 2 * Math.round(a / (Math.PI * 2)), SLOW = 7.2, EASY = 11, FAST = 27;
export const sinkAt = (v) => 3.265e-4 * v ** 3 + 6.77 / Math.max(4, v);      // metres a second, by how fast they fly: 1.0 at 8, 1.05 at 11, 6 at 26
export function createWing(o) {
  const W = { x: o.x, y: o.y, z: o.z, yaw: o.yaw || 0, v: Math.max(8.5, o.v || 9), vy: o.vy || 0, bank: 0, t: 0, far: 0, top: o.y, air: 0, state: 'air', events: [], at: new Float64Array(10), was: new Float64Array(10), vx: 0, vz: 0, gee: 1 }; let dived = 0, low = W.y, rising = 0;
  W.take = () => W.events.splice(0); const say = (k, d) => W.events.push({ k, ...d });
  const put = () => { const h = Math.hypot(W.v, W.vy) || 1, cp = W.v / h, f = [Math.sin(W.yaw) * cp, W.vy / h * 0.8, Math.cos(W.yaw) * cp], l = Math.hypot(...f), F = f.map((q) => q / l), r = [Math.cos(W.yaw), 0, -Math.sin(W.yaw)], u0 = [F[1] * r[2] - F[2] * r[1], F[2] * r[0] - F[0] * r[2], F[0] * r[1] - F[1] * r[0]], s = Math.sin(W.bank), c = Math.cos(W.bank); W.was.set(W.at); W.at.set([W.x, W.y, W.z, ...F, u0[0] * c + r[0] * s, u0[1] * c + r[1] * s, u0[2] * c + r[2] * s, W.bank]); };
  put(); put(); let hold = Math.max(0, W.vy);      // (what is left of the jump they opened it in)
  W.step = (dt, i) => {
    W.t += dt; const steer = clamp(i.steer || 0, -1, 1), p = clamp(i.pitch || 0, -1, 1); W.bank += (steer * 0.92 - W.bank) * Math.min(1, dt * 3.2); W.yaw = wrap(W.yaw + 1.3 * G * Math.tan(W.bank) / Math.max(8, W.v) * dt);
    const want = p > 0 ? EASY + (FAST - EASY) * p : EASY + (EASY - SLOW) * p, dv = clamp((want - W.v) * 0.9, -5.5, 6.5); W.v = Math.max(5.5, W.v + dv * dt); W.air = o.lift ? o.lift(W.x, W.y, W.z) : 0; hold *= Math.exp(-dt * 1.4);
    const vy = W.air - sinkAt(W.v) / Math.cos(W.bank) ** 1.5 - W.v * dv / G + hold; W.gee = 1 + (vy - W.vy) / Math.max(dt, 1e-3) / G; W.vy += (vy - W.vy) * Math.min(1, dt * 4.5);
    W.vx = Math.sin(W.yaw) * W.v; W.vz = Math.cos(W.yaw) * W.v; const l = Math.hypot(W.vx, W.vy, W.vz); if (o.hits?.([W.x, W.y + 0.6, W.z], [W.vx / l, W.vy / l, W.vz / l], l * dt + 0.9)) { W.state = 'crash'; say('crash', { speed: l }); put(); return; }
    W.x += W.vx * dt; W.y += W.vy * dt; W.z += W.vz * dt; W.far += W.v * dt; W.top = Math.max(W.top, W.y);
    // (a dive pulled out of, and made into height again; air that carries them up)
    if (W.vy < -4) { dived = Math.max(dived, low === null ? 0 : 1); low = W.y; } else if (dived && W.vy > 1.5) { const got = W.y - low; if (got > 4) { say('swoop', { high: got }); dived = 0; } } else if (dived && W.vy > -1 && W.v < 12) dived = 0;
    if (W.air > 0.8 && W.vy > 0) { rising += dt; if (rising > 2.5) { rising = -12; say('lift', {}); } } else if (rising > 0) rising = Math.max(0, rising - dt); else rising = Math.min(0, rising + dt);
    const g = o.height(W.x, W.z); W.over = W.y - g; if (W.over <= 0.02) { W.y = g; W.state = 'down'; say('land', { soft: W.vy > -3.2 && W.v < 13.5, vy: W.vy, v: W.v, far: W.far }); } put();
  };
  return W;
}
// The air that rises: from warm places (a column, strongest in its middle, that leans with the wind) and where wind meets a hill.
//   airOf([{ x, y, z, r, high, strong }], { height, wind: [x, z] }) -> (x, y, z) => metres a second upwards
export function airOf(list, o = {}) {
  const [wx, wz] = o.wind || [0, 0]; return (x, y, z) => {
    let up = 0; for (const c of list) { const h = y - c.y; if (h < -3 || h > c.high) continue; const lean = h * 0.05, dx = x - c.x - wx * lean, dz = z - c.z - wz * lean, d = Math.hypot(dx, dz) / (c.r * (0.8 + 0.5 * h / c.high)); if (d > 1.6) continue; const k = Math.exp(-1.1 * d ** 4), e = Math.min(1, (h + 3) / 8) * Math.min(1, (c.high - h) / (c.high * 0.2)); up += c.strong * e * (k - (d > 1.1 ? 0.08 : 0)); }
    if (o.height && (wx || wz)) { const h = y - o.height(x, z); if (h < 45 && h > 0) { const e = 6, a = (o.height(x + e, z) - o.height(x - e, z)) / (2 * e), b = (o.height(x, z + e) - o.height(x, z - e)) / (2 * e), k = wx * a + wz * b; if (k > 0) up += Math.min(2.6, k) * Math.max(0, 1 - h / 45); } }
    return up; };
}

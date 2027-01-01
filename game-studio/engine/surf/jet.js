// A ski that somebody rides: where it is, how it points and how fast it goes, when it leaves the water and how it comes down. It draws nothing and knows nothing of a game: play/surf.js gives it
// hands and counts what it does, as it does for a board (ride.js), and it answers to the same names where it can, so that the picture, the camera and the display need little of their own.
//
//   const J = createJet(W, { x, z, yaw, t, ease, depth, reach, heard })      W: the sea (its waves, and the breaking ones among them)      depth(x, z): how deep the water is      reach: how far from the
//                                                                             middle of the world it may go
//   J.step(dt, t, { steer, gas, pitch, a, b })      steer: -1 to the left .. 1 to the right      gas: 0..1 (it goes by itself at three quarters where nothing is said)      pitch: the stick forward or back
//   J.state: 'ride' (on the water) 'air' 'lost' (thrown off: they are in the water, the ski lies where it stopped) 'back' (climbing on again)
//   J.x, y, z, fx.., nx.., yaw, speed, lean (to the right is more), spin, flip, roll (in the air: how far round, over and about its own length it has turned, in radians), gk ('superman' or null),
//   charge (a hop being gathered)
//   J.heard(name, data): air { pop }, down { air, high, spins, flips, back, rolls, superman, clean, rough, surge, pop (it was a hop, not a wave's throw) }, fell { why }, back, out, splash { hard }, carve { pace }
//   J.surge: seconds left of the burst of pace that a trick brought down well is paid in      J.gas: how far its throttle is open
//
// What moves it. Its engine pushes it along the way it points, the less the faster it goes already; the water holds it back when the hand is taken off; it turns as fast as its pace lets it, and with
// the second button held it is thrown round harder and held back for it. It follows the water: up a face it rises as fast as the face does under it, and where the face falls away faster than a thing
// falls, at the top of a wave taken at speed, it leaves the water with part of the rise it had. The first button gathers for a hop: held and let go, it is thrown up, the more the longer it was held;
// and still held as a wave throws it, what was gathered goes into the flight. That is how a flight becomes long enough to do something in.
// In the air nothing pushes it. The stick to the side turns it round; with the first button held the stick forward or back takes it over; with the second, the stick to the side rolls it about its own
// length; both buttons, and whoever rides lets go with their feet. It comes down well when it has come round, over and about by whole turns, near enough; else whoever rode it is thrown off.
// Whatever the stick was doing as it left the water does not count up there until it has been let go: nobody who steers through a jump is turned round for it.
import { clamp } from '../math.js';

const G = 9.81, TAU = Math.PI * 2, sm = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }, turn = (a, b) => { let d = (a - b) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return d; }, off = (a) => { const r = ((a % TAU) + TAU) % TAU; return Math.min(r, TAU - r); };
export const JET = { top: 17, push: 9.5, hop: 2.6, pop: 3.2, gather: 0.6, least: 2.6, gap: 0.14, floats: 0.45, takes: 0.7, rise: 9.5, most: 11, tol: 0.5, half: 1.25, spins: 6.6, flips: 6.8, rolls: 7.4, surge: 5, surges: 1.8, seat: 0.98, draft: 0.2 };      // (its top pace, m/s; how hard its engine pushes, m/s2; what a hop is worth at the least, m/s; how far from a whole turn it may come down, radians)
const IDLE = { steer: 0, gas: 0, pitch: 0, a: false, b: false };

export function createJet(W, o = {}) {
  const B = W.breaks || null, S = {}, P = {}, Q = {}, depth = o.depth || (() => 9), reach = o.reach || 1e9, say = (n, d) => J.heard(n, d || {});
  const J = { jet: true, state: 'ride', x: o.x || 0, y: 0, z: o.z || 0, vx: 0, vy: 0, vz: 0, fx: 0, fy: 0, fz: 1, nx: 0, ny: 1, nz: 0, yaw: o.yaw || 0, pitch: 0, speed: 0, lean: 0, low: 0, prone: 0, sits: 1, stroke: 0, tube: 0, under: false, room: 9, inside: 0, wave: null, side: 1, s: 0, h: 0.5, tau: -9, atLip: false, t: 0, spin: 0, flip: 0, roll: 0, gk: null, charge: 0, armed: false, fire: false, air: 0, high: 0, white: 0, why: '', hull: null, surge: 0, gas: 0, popped: 0, tows: false, sling: 0, coming: false, ready: false, v: [0, 0, 0], heard: o.heard || (() => {}), ease: o.ease ?? 1,
    spot: { x: o.x || 0, z: o.z || 0, w: null, due: 9, b: (B && (B.list[o.b | 0] || B.list[0])) || { x: 0, z: 0, Fx: 0, Fz: -1, Sx: 1, Sz: 0, H: 1, V: 5, both: false } } };
  let turned = 0, hopped = false, ys = 0, yf = 0, vf = 0, from = 0, held = 0, wasA = false, slid = 0, gathered = 0, spinning = 0, flipping = 0, rolling = 0, latchX = 0, latchY = 0;
  // The water under it. A hull is longer than chop: it lies on the water under its bow, its middle and its stern together, and what is shorter than itself goes by underneath. (A point would
  // be thrown off the water by every ripple it crossed at speed.)
  const here = (t) => { const sx = Math.sin(J.yaw) * JET.half, sz = Math.cos(J.yaw) * JET.half; W.at(J.x, J.z, t, S); W.at(J.x + sx, J.z + sz, t, P); W.at(J.x - sx, J.z - sz, t, Q); S.y = (S.y + P.y + Q.y) / 3; for (let k = 0; k < 3; k++) S.n[k] = (S.n[k] + P.n[k] + Q.n[k]) / 3; return S; };
  // ---- which way it lies: on the water as the water lies under it, the way it points; in the air its nose follows where it is going
  function lie(dt, onWater) {
    const sy = Math.sin(J.yaw), cy = Math.cos(J.yaw), k = dt > 0 ? Math.min(1, dt * (onWater ? 9 : 5)) : 1; let nx = 0, ny = 1, nz = 0, want = 0;
    if (onWater) { nx = S.n[0] * 0.85; ny = S.n[1]; nz = S.n[2] * 0.85; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l; want = Math.atan2(-(nx * sy + nz * cy), ny) + 0.07 * Math.min(1, J.speed / 10); } else want = clamp(Math.atan2(J.vy, Math.max(4, J.speed)) * 0.75, -0.9, 0.9);
    J.pitch += (want - J.pitch) * k; const cp = Math.cos(J.pitch), fx = sy * cp, fy = Math.sin(J.pitch), fz = cy * cp;
    // (straight off its deck: as the water lies, where it is on it; straight off its own length in the air)
    let ux = onWater ? nx : 0, uy = onWater ? ny : 1, uz = onWater ? nz : 0; const d = ux * fx + uy * fy + uz * fz; ux -= fx * d; uy -= fy * d; uz -= fz * d; const l = Math.hypot(ux, uy, uz) || 1;
    J.fx = fx; J.fy = fy; J.fz = fz; J.nx += (ux / l - J.nx) * k; J.ny += (uy / l - J.ny) * k; J.nz += (uz / l - J.nz) * k; const m = Math.hypot(J.nx, J.ny, J.nz) || 1; J.nx /= m; J.ny /= m; J.nz /= m; J.v[0] = J.vx; J.v[1] = J.vz; J.v[2] = J.vy;
  }
  // ---- kept on water it can float in, and in the world. It looks along its way, near and further: where that runs aground, or out of what there is, it is turned towards the side that is deeper
  // and nearer the middle before it gets there. And whatever its hands do, it never goes where it could not float: there it stops short, and comes round.
  const floats = (x, z) => depth(x, z) > JET.floats && Math.hypot(x, z) < reach + 12, good = (x, z) => Math.min(depth(x, z), 4) - Math.max(0, Math.hypot(x, z) - reach) * 0.6;
  function keep(dt) {
    const sy = Math.sin(J.yaw), cy = Math.cos(J.yaw), ahead = 7 + J.speed * 1.1; let bad = false; for (const k of [0.35, 0.7, 1]) { const x = J.x + sy * ahead * k, z = J.z + cy * ahead * k; if (depth(x, z) < 1.0 || Math.hypot(x, z) > reach) { bad = true; break; } }
    if (!bad) { turned = 0; return 0; } if (turned) return turned;      // (once it has chosen a side it keeps to it until the way is clear: it does not dither before a shore)
    let best = 0, most = -1e9; for (const a of [-1.5, -1.0, -0.5, 0.5, 1.0, 1.5]) { let g = 0; for (const k of [0.5, 1]) g += good(J.x + Math.sin(J.yaw + a) * ahead * k, J.z + Math.cos(J.yaw + a) * ahead * k); g -= Math.abs(a) * 0.3; if (g > most) { most = g; best = a; } }
    return (turned = -Math.sign(best));
  }

  // ---- on the water
  function riding(dt, t, i) {
    const v = J.speed, hard = !!i.b, away = keep(dt), steer = away || clamp(i.steer || 0, -1, 1), gas = away ? Math.min(0.5, i.gas ?? 0.75) : clamp(i.gas ?? 0.75, 0, 1), surge = J.surge > 0, top = JET.top + (J.fire ? 3 : 0) + (surge ? JET.surge : 0); J.gas = gas; J.surge = Math.max(0, J.surge - dt);
    const rate = (hard ? 2.7 : 1.75) * Math.min(1, v / 4.5 + 0.25) * (1 - 0.4 * Math.min(1, v / top)); J.yaw -= steer * rate * dt; J.lean += (steer * Math.min(1, v / 6) * (hard ? 1 : 0.7) - J.lean) * Math.min(1, dt * 6);      // (the way it points is told as the land tells it, from +z round towards +x: to the right is the other way)
    const white = S.white || 0, push = JET.push * (surge ? 1.9 : 1) * gas * Math.max(0, 1 - v / top), drag = 0.32 * v * (1 - gas) + (hard ? 0.55 * v * Math.abs(steer) : 0) + 0.8 * v * white; J.speed = Math.max(0, v + (push - drag) * dt); J.white = white;
    // (thrown round hard at speed, it throws a wall of water: said once for each such turn)
    if (hard && Math.abs(steer) > 0.7 && v > 8) { slid += Math.abs(steer * rate) * dt; if (slid > 1.5) { slid = -9; say('carve', { pace: v }); } } else if (!hard || Math.abs(steer) < 0.3) slid = 0;
    const sy = Math.sin(J.yaw), cy = Math.cos(J.yaw), carry = S.v ? 0.45 : 0; J.vx = sy * J.speed + (S.v ? S.v[0] * carry : 0); J.vz = cy * J.speed + (S.v ? S.v[2] * carry : 0);
    { const x = J.x + J.vx * dt, z = J.z + J.vz * dt; if (floats(x, z) || !floats(J.x, J.z)) { J.x = x; J.z = z; } else { J.speed *= 1 - Math.min(1, dt * 9); J.vx = J.vz = 0; J.yaw -= (turned || 1) * 2.4 * dt; } }      // (aground: it stops short and comes round. Were it ever set down where it cannot float, it may leave)
    here(t); const up = dt > 0 ? (S.y - ys) / dt : 0; ys = S.y;      // (how fast the water under it rises or falls as it goes over it)
    // a hop is gathered while the first button is held, and thrown when it is let go
    // (gathered: it is full in little more than half a second, stays so for as long again, and then is gone: nobody crouches for ever)
    if (i.a) { J.armed = true; gathered += dt; J.charge = gathered < JET.gather ? gathered / JET.gather : Math.max(0, 1 - Math.max(0, gathered - JET.gather - 0.55) / 0.6); } const pops = J.armed && !i.a && wasA && J.charge > 0.15; wasA = !!i.a;      // (a touch, or a crouch held until it was gone, is no hop)
    // Does it leave the water? Beside the ski that follows the water goes one that is free: it falls as a thing falls, and the water only ever pushes it up. Where the water falls away from under
    // that one, at the top of a face taken at speed, there is soon room between them, and then it flies: with part of the rise the face gave it (a hull is not a point). A ripple opens no room,
    // and a rise too small to be a flight is not one: it stays down.
    vf -= G * dt; yf += vf * dt; if (yf <= S.y) { yf = S.y; vf = clamp(up, -16, 16); } const gap = yf - S.y, leaves = gap > JET.gap && vf > JET.least && v > 5.5; if (gap > JET.gap && !leaves) { yf = S.y + JET.gap; vf = Math.min(vf, up); }
    if (pops || leaves) { const more = pops ? JET.hop + JET.pop * J.charge : i.a ? (JET.hop + JET.pop) * J.charge : 0; J.state = 'air'; J.t = 0; J.air = 0; J.high = 0; from = J.y; gathered = 0; hopped = pops; J.popped = more > 0 ? J.charge : 0; J.vy = Math.min(JET.most, Math.min(JET.rise, JET.takes * Math.max(vf, pops ? up : 0, 0)) + more + (J.fire ? 0.8 : 0)); J.y = Math.max(S.y, yf);
      J.spin = J.flip = J.roll = 0; spinning = flipping = rolling = 0; latchX = Math.abs(i.steer || 0) > 0.25 ? Math.sign(i.steer) : 0; latchY = Math.abs(i.pitch || 0) > 0.25 ? Math.sign(i.pitch) : 0; J.gk = null; held = 0; J.armed = false; J.charge = 0; J.y += J.vy * dt; say('air', { pop: pops, rise: J.vy, gathered: J.popped }); lie(dt, false); return; }
    if (!i.a) { J.armed = false; J.charge = 0; gathered = 0; } J.vy = clamp(up, -16, 16); J.y = S.y; lie(dt, true);
  }
  // ---- in the air
  function flying(dt, t, i) {
    J.air += dt; J.vy -= G * dt; { const x = J.x + J.vx * dt, z = J.z + J.vz * dt; if (floats(x, z) || !floats(J.x, J.z)) { J.x = x; J.z = z; } else { J.vx = J.vz = 0; J.speed *= 0.5; } } J.y += J.vy * dt; J.speed *= 1 - 0.04 * dt; J.high = Math.max(J.high, J.y - from); let sx = clamp(i.steer || 0, -1, 1), sp = clamp(i.pitch || 0, -1, 1);
    // (A hand that was steering or pressing on as it left the water is not asking for a trick: the stick has to be let go first, or thrown the other way.)
    if (latchX) { if (Math.abs(sx) < 0.25 || sx * latchX < 0) latchX = 0; else sx = 0; } if (latchY) { if (Math.abs(sp) < 0.25 || sp * latchY < 0) latchY = 0; else sp = 0; }
    // The first button with the stick forward or back: over. The second with the stick to the side: about its own length. The stick to the side alone: round. Let go, it comes to rest on the nearest
    // whole turn, as far as there is help. (spin: as the way it points is told, so to the right is less; flip: nose up and over is more; roll: over to the right is more)
    { const over = i.a && !i.b && Math.abs(sp) > 0.35 && Math.abs(sp) >= Math.abs(sx) * 0.8, about = !over && i.b && !i.a && Math.abs(sx) > 0.3, round = !over && !about && !i.b && Math.abs(sx) > 0.3, k = Math.min(1, dt * 10), help = Math.min(1, J.ease) * Math.min(1, dt * 5), rest = (a) => (Math.round(a / TAU) * TAU - a) * help;
      spinning += ((round ? -sx : 0) * JET.spins - spinning) * k; flipping += ((over ? -sp : 0) * JET.flips - flipping) * k; rolling += ((about ? sx : 0) * JET.rolls - rolling) * k; J.spin += spinning * dt; J.flip += flipping * dt; J.roll += rolling * dt;
      if (!round && Math.abs(spinning) < 2.2) J.spin += rest(J.spin); if (!over && Math.abs(flipping) < 2.2) J.flip += rest(J.flip); if (!about && Math.abs(rolling) < 2.2) J.roll += rest(J.roll); }
    J.gk = i.a && i.b ? 'superman' : null; if (J.gk) held += dt; J.lean += (0 - J.lean) * Math.min(1, dt * 4);
    here(t); if (J.y > S.y || J.vy > 0) { lie(dt, false); return; }
    // ---- it comes down: round, over and about by whole turns, near enough, and the right way up
    const tol = JET.tol + 0.3 * J.ease, a = off(J.spin), b = off(J.flip), c = off(J.roll), hardly = J.air < 0.4 && !J.popped, rough = !hardly && a >= tol && a < 1.9 && b < tol && c < tol && !J.gk, good = hardly || rough || (a < tol && b < tol && c < tol && !J.gk), down = { air: +J.air.toFixed(2), high: +J.high.toFixed(2), spins: Math.round(Math.abs(J.spin) / TAU), flips: Math.round(Math.abs(J.flip) / TAU), back: J.flip > 0, rolls: Math.round(Math.abs(J.roll) / TAU), superman: held > 0.25, clean: Math.max(a, b, c) < 0.3, hop: hardly, pop: hopped, rough };
    J.y = S.y; ys = yf = S.y; vf = 0; J.vy = 0; say('splash', { hard: Math.min(1, J.air / 1.2) });
    // (come down askew but not backwards, it is kept: at half its pace, and nothing is counted for it)
    if (good) { const did = down.spins + down.flips + down.rolls + (down.superman ? 1 : 0); J.yaw += rough ? Math.round(J.spin / TAU) * TAU : J.spin; J.spin = J.flip = J.roll = 0; J.gk = null; J.state = 'ride'; J.t = 0; J.speed *= hardly ? 1 : rough ? 0.45 : down.clean ? 0.94 : 0.8; if (did && !rough) { J.surge = JET.surges; down.surge = true; } if (!hardly) say('down', down); lie(dt, true); return; }      // (a trick brought down well is paid in pace: for a moment it goes faster than it can)
    fall(J.gk ? 'you had not hold of it again' : b >= tol || c >= tol ? 'it came down the wrong way up' : 'it came down across the way it was going', t);
  }
  function fall(why, t) { J.hull = { x: J.x, z: J.z, yaw: J.yaw + J.spin, speed: J.speed * 0.5, vx: J.vx * 0.5, vz: J.vz * 0.5 }; J.spin = J.flip = J.roll = 0; J.gk = null; J.state = 'lost'; J.t = 0; J.why = why; J.speed = 0; J.armed = false; J.charge = 0; J.vy = 2.2; say('fell', { why }); }
  // ---- thrown off: they go on a little way and come up; the ski runs on, slows and lies there
  function losing(dt, t) {
    J.t += dt; const h = J.hull, k = Math.min(1, dt * 1.6); h.vx *= 1 - k; h.vz *= 1 - k; h.x += h.vx * dt; h.z += h.vz * dt; J.vx *= 1 - Math.min(1, dt * 2.4); J.vz *= 1 - Math.min(1, dt * 2.4); J.x += J.vx * dt; J.z += J.vz * dt; here(t); J.vy -= G * dt; const w = S.y - 0.55 * sm(0.1, 0.6, J.t) * (1 - sm(1.1, 1.7, J.t)); J.y = J.t < 0.45 ? Math.max(w, J.y + J.vy * dt) : w; ys = S.y; lie(dt, true);
    if (J.t > 1.9) { J.state = 'back'; J.t = 0; say('back'); }
  }
  // ---- on again: to where the ski lies, and up onto it
  function returning(dt, t) {
    J.t += dt; const h = J.hull, k = Math.min(1, dt * 3.2); J.x += (h.x - J.x) * k; J.z += (h.z - J.z) * k; J.yaw += turn(h.yaw, J.yaw) * k; here(t); J.y = S.y; ys = S.y; J.vx = J.vz = J.vy = 0; lie(dt, true);
    if (J.t > 1.0) { J.x = h.x; J.z = h.z; J.yaw = h.yaw; J.hull = null; J.state = 'ride'; J.t = 0; J.why = ''; J.speed = 0; here(t); J.y = ys = yf = S.y; vf = 0; say('out'); }
  }
  const DO = { ride: riding, air: flying, lost: losing, back: returning };
  J.step = (dt, t, i) => { DO[J.state](dt, t, i || IDLE); return J; };
  J.knock = (why, t) => { if (J.state === 'ride' || J.state === 'air') fall(why, t); }; J.kick = () => {}; J.toLineUp = () => {};
  // (how soon it would come down again, as it flies now: for whoever has to decide what there is time for)
  J.left = (t) => { if (J.state !== 'air') return 0; const h = J.y - (W.heightAt ? W.heightAt(J.x, J.z, t) : here(t).y), d = J.vy * J.vy + 2 * G * Math.max(0, h); return (J.vy + Math.sqrt(d)) / G; };
  here(o.t || 0); J.y = S.y; ys = yf = S.y; lie(0, true); return J;
}

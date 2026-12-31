// Where somebody who surfs is looked at from: the film of it. Low over the water on the shore's side of the wave, a little ahead of them, so that the wall and the lip stand over them and they come towards
// the picture; nearer and lower as the lip goes over, so that one looks into the tube; and once they are deep in it, from behind them, looking out. Out beyond the break it looks to sea, where the next wave comes from.
//
//   const V = createSurfView(E, W)      W: the sea with its breaking waves (breaks.js)
//   V.step(dt, R, cam, { dx, dy, turn, zoom, tall })      cam: the engine's camera, which is set; dx, dy: the view is dragged aside (it comes back by itself); tall: a screen that is higher than wide
//   V.eyes      the picture is what they see themselves: under the lip, from their own head, out to where the tube ends (unless hands.eyes is false; then it is from behind them)
//   V.veil      0..1: how far the picture is covered by white water, while they are washed about and brought back out (veil.js)
//
// It goes with the wave, not with the board: the wave's own pace and the rider's pace along it are put in as they are, and only what is left is followed softly. So the board moves in the picture and the
// picture does not rock. It never turns round when they do, stays over the water in front of it, and between outside and inside it cuts, as a film does, for the way between them leads through the lip.
// Somebody on a ski of their own (jet.js) is followed from behind instead, as a car is.
import { AT } from './table.js';
import { clamp } from '../math.js';

const lerp = (a, b, t) => a + (b - a) * t, sm = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }, RAD = Math.PI / 180;

export function createSurfView(E, W) {
  const B = W.breaks, V = { veil: 0, inside: false, eyes: false }, at = [0, 0, 0], o = { f: 7, a: 2, h: 2, tf: 0, ta: 0, th: 1, fov: 50 }, eye = [0, 0, 0], aim = [0, 0, 0], L = {}, C = {}, P = {}, p2 = [0, 0]; let known = false, pace = 0, over = 0, yaw = 0, pitch = 0, idle = 9, far = 1, out = 0, close = 0, back = 0, bump = 0, ins = { x: 0, y: 0 }, head = [0, 0, 0], look = [0, 0, 1], state = '', gone = [0, 0];
  const want = { f: 0, a: 0, h: 0, tf: 0, ta: 0, th: 0, fov: 50 };
  // the tube at a place along the crest: where its middle is, how high its floor and its roof
  const tube = (w, s, t) => { B.line(w, s, t, L); L.shoal = 1; if (L.tau < 0.4 || L.tau > w.table.shut - 0.5) return null; const tip = B.at(L, AT.tip, P).x, deep = B.at(L, AT.deep, P).x; let best = null; for (const k of [0.25, 0.4, 0.55, 0.7]) { const x = lerp(deep, tip, k); B.cross(L, x, C); if (C.roof < 0) continue; const floor = B.at(L, C.q, P).y, roof = B.at(L, C.roof, P).y; if (!best || roof - floor > best.room) best = { x, floor, room: roof - floor }; } return best; };

  // ---- behind a ski that is ridden. The picture follows the way the ski goes, not the way it points: in the air it turns round and over, and the picture does not. It hangs further back the
  // faster the ski goes, and goes up with it, so that a flight is seen whole and the water it will come down on with it.
  const ch = { yaw: 0, d: 6, hi: 2, lift: 0, fov: 58, was: '' }, round = (a, b) => { let d = (a - b) % 6.283185; if (d > 3.141593) d -= 6.283185; if (d < -3.141593) d += 6.283185; return d; };
  function chase(dt, R, cam, h) {
    const t = E.sea.now(), level = W.level, v = Math.hypot(R.vx, R.vz), air = R.state === 'air', off = R.state === 'lost' || R.state === 'back', going = air || off ? (v > 1.5 && !off ? Math.atan2(R.vx, R.vz) : ch.yaw) : R.yaw, fresh = !known || Math.hypot(R.x - at[0], R.z - at[2]) > 40;
    if (fresh) { ch.yaw = going; at[0] = R.x; at[1] = R.y; at[2] = R.z; ch.lift = 0; } else { const k = 1 - Math.exp(-dt * 9), ky = 1 - Math.exp(-dt * (air ? 5 : 7)); at[0] += (R.x - at[0]) * k; at[2] += (R.z - at[2]) * k; at[1] += (R.y - at[1]) * ky; ch.yaw += round(going, ch.yaw) * (1 - Math.exp(-dt * (off ? 0.6 : 2.6))); }
    const near = h.tall ? 1.3 : 1, fast = clamp(v / 17, 0, 1.25), high = Math.max(0, R.y - level - 0.6), e = 1 - Math.exp(-dt * 3); ch.d += ((off ? 6 : 3.8 + 1.8 * fast + 0.9 * Math.min(4, high)) * near - ch.d) * (fresh ? 1 : e); ch.hi += ((off ? 1.9 : 1.5 + 0.3 * fast + 0.32 * Math.min(4, high)) - ch.hi) * (fresh ? 1 : e); ch.fov += ((off ? 54 : 56 + 8 * fast + (R.surge > 0 ? 4 : 0)) - ch.fov) * (fresh ? 1 : e);
    if (h.dx || h.dy || h.turn) { yaw = clamp(yaw - h.dx * 0.005 - h.turn * dt * 1.6, -2.6, 2.6); pitch = clamp(pitch + h.dy * 0.004, -0.2, 0.8); idle = 0; } else if ((idle += dt) > 1.1) { const k = Math.exp(-dt * 2.2); yaw *= k; pitch *= k; } far = clamp(far * (h.zoom || 1), 0.7, 1.9);
    const w = ch.yaw + yaw, sn = Math.sin(w), cs = Math.cos(w), d = ch.d * far, ahead = air || off ? 0 : 3.2; aim[0] = at[0] + Math.sin(ch.yaw) * ahead; aim[2] = at[2] + Math.cos(ch.yaw) * ahead; aim[1] = at[1] + 1.15; eye[0] = at[0] - sn * d; eye[2] = at[2] - cs * d; let y = Math.max(at[1], level) + ch.hi + pitch * d;
    const wet = W.heightAt(eye[0], eye[2], t), land = E.heightAt(eye[0], eye[2]), least = Math.max(wet + 0.6, land + 0.5), lift = Math.max(0, least - y); over = lift > over ? lerp(over, lift, Math.min(1, dt * 14)) : lerp(over, lift, Math.min(1, dt * 1.8)); eye[1] = y + over;
    const dx = eye[0] - aim[0], dy = eye[1] - aim[1], dz = eye[2] - aim[2], l = Math.hypot(dx, dy, dz) || 1; cam.tx = aim[0]; cam.ty = aim[1]; cam.tz = aim[2]; cam.dist = l; cam.yaw = Math.atan2(dx, dz); cam.pitch = Math.asin(clamp(dy / l, -1, 1)); cam.fov = Math.min(88, ch.fov * (h.tall ? 1.3 : 1)) * RAD;
    V.veil = Math.max(0, V.veil - dt / 0.75); V.inside = V.eyes = false; known = true; state = R.state; return V;
  }

  V.step = (dt, R, cam, h) => {
    if (R.jet) return chase(dt, R, cam, h);
    const t = E.sea.now(), w = R.wave, on = !!w && (R.state === 'catch' || R.state === 'rise' || R.state === 'ride' || R.state === 'air'), b = w?.b || R.spot.b, F = [b.Fx, b.Fz], sd = R.side * 1, A = [b.Sx * sd, b.Sz * sd], H = w ? w.H : R.spot.w?.H || b.H, level = W.level, moved = state === 'back' && R.state === 'wait', landed = state === 'air' && R.state === 'ride'; if (moved || !known) V.inside = false; state = R.state; bump = landed ? 0.16 : bump * Math.exp(-dt * 7);
    // ---- the place the picture hangs on, and how fast it goes
    let x, z, vx, vz; if (on) { const q = B.place(w, t, R.s, 0.35 * R.xl, p2); x = q[0]; z = q[1]; pace += (R.v[0] - pace) * Math.min(1, dt * 3); vx = F[0] * w.c + b.Sx * pace; vz = F[1] * w.c + b.Sz * pace; gone[0] = vx; gone[1] = vz; } else { x = R.x; z = R.z; const k = Math.exp(-dt * (R.state === 'lost' ? 2.2 : 4)); gone[0] *= k; gone[1] *= k; if (R.state === 'lost') { x = at[0]; z = at[2]; } const free = R.state === 'wait' || R.state === 'tow'; vx = free ? R.vx : gone[0]; vz = free ? R.vz : gone[1]; pace = 0; }
    if (!known || moved || Math.hypot(x - at[0], z - at[2]) > 25) { at[0] = x; at[2] = z; } else { at[0] += vx * dt; at[2] += vz * dt; const k = Math.min(1, dt * 4.5); at[0] += (x - at[0]) * k; at[2] += (z - at[2]) * k; }
    // ---- how it stands to them
    const near = h.tall ? 1.22 : 1, up = clamp((R.y - level) / Math.max(0.5, H), 0, 1.4);
    if (R.state === 'back' && known) { want.h = o.h + 0.4; want.fov = o.fov; for (const k of ['f', 'a', 'tf', 'ta', 'th']) want[k] = o[k]; }      // (over the back of the wave: the picture stays with it and goes white)
    else if (R.state === 'wait' || R.state === 'back') { const ready = R.ready ? 1 : 0; Object.assign(want, h.tall ? { f: lerp(5.0, 5.4, ready), a: 0.35, h: lerp(2.0, 1.7, ready), tf: 9, ta: -0.2, th: 0.15, fov: 48 } : { f: lerp(6.6, 6.2, ready), a: 1.7, h: lerp(2.1, 1.5, ready), tf: 9, ta: 0.6, th: 0.75, fov: 50 }); }      // (held upright: nearer, or whoever waits is a speck in it, and in the middle, between the stick and the buttons)
    else if (R.state === 'lost') Object.assign(want, { f: o.f, a: o.a, h: 0.75, th: 0.5 });
    else if (R.state === 'tow') Object.assign(want, h.tall ? { f: 7 * near, a: -3, h: 2.2, tf: 2, ta: 1.5, th: 1.3, fov: 56 } : { f: 8.1, a: -5.4, h: 2.1, tf: 1, ta: 4.6, th: 1.2, fov: 60 });      // (towed: from behind them on the shore's side, as from a boat that follows, looking half along the rope and half out to sea: whoever is towed stands large to one hand, the ski is ahead of them at the other, and the wave comes up across the picture behind both. On an upright screen there is room for them and the wave only)
    else { const goes = R.tube > 0 ? sm(0.2, 0.9, R.inside) : 0; close += (goes - close) * (1 - Math.exp(-dt * (goes > close ? 5 : 1.5))); const k = close, low = sm(0.4, 1.0, up);      // (it comes near quickly and goes away slowly: whoever is out of the tube for a blink is not out of it)
      // (the picture leaves room ahead of them: what is coming along the wave, dolphins, birds, somebody else, is seen before it is there. Held upright there is no room to give. In a flight it goes up with them)
      const high = R.state === 'air' ? Math.max(0, R.y - level - 1.1 * H) : 0;
      Object.assign(want, { f: lerp(4.9 + 1.05 * H, 2.3 + 0.35 * H, k) * near, a: lerp(2.0 + 0.35 * H, 4.9, k), h: lerp(0.72 + 0.20 * H, 0.62 + 0.08 * H, k), tf: lerp(0.5, 0.1, k), ta: lerp(h.tall ? 0.4 : 2.0, 0.2, k), th: lerp(0.42 * H + 0.35 + 0.45 * low * H * 0.5 + 0.5 * high, 0.40 * H + 0.1, k), fov: 54 + Math.min(6, 3 * high) + 3 * sm(6.5, 11, R.speed || 0) }); }
    const ease = 1 - Math.exp(-dt * (R.state === 'wait' ? 2.6 : 3.2)); for (const k in want) o[k] = known && !moved ? lerp(o[k], want[k], ease) : want[k];
    // the view dragged aside: round them, and back again when the hand has gone
    if (h.dx || h.dy || h.turn) { yaw = clamp(yaw - h.dx * 0.005 - h.turn * dt * 1.6, -1.5, 1.5); pitch = clamp(pitch + h.dy * 0.004, -0.25, 0.8); idle = 0; } else if ((idle += dt) > 1.1) { const k = Math.exp(-dt * 2.2); yaw *= k; pitch *= k; } far = clamp(far * (h.zoom || 1), 0.7, 1.9);
    const base = on ? 0 : clamp(R.y - level, -0.6, H) * (R.state === 'wait' ? 0.7 : 0.25), ef = o.f * far, ea = o.a * far, cs = Math.cos(yaw), sn = Math.sin(yaw), rf = ef * cs - ea * sn, ra = ef * sn + ea * cs; at[1] = level + base;
    aim[0] = at[0] - F[0] * o.tf + A[0] * o.ta; aim[1] = at[1] + o.th + bump; aim[2] = at[2] - F[1] * o.tf + A[1] * o.ta; eye[0] = at[0] + F[0] * rf + A[0] * ra; eye[2] = at[2] + F[1] * rf + A[1] * ra; let y = at[1] + o.h + pitch * Math.hypot(ef, ea);
    // over the water that is there, and over the land; it is lifted at once and let down slowly. Whoever is thrown off takes the picture with them (not where a processor draws: it has no veil of water to lay over what is seen down there)
    const wet = W.heightAt(eye[0], eye[2], t), land = E.heightAt(eye[0], eye[2]), under = R.state === 'lost' && R.t > 0.3 && !E.SOFT, least = Math.max(under ? -1e9 : wet + 0.34, land + 0.35), lift = Math.max(0, least - y); over = lift > over ? lerp(over, lift, Math.min(1, dt * 14)) : lerp(over, lift, Math.min(1, dt * 1.8)); y = Math.max(y + (under ? 0 : over), Math.min(least, y + 3)); eye[1] = y;
    let fov = o.fov * (h.tall ? 1.32 : 1);
    // ---- through their own eyes: from when they have been under the lip for a moment until they are out again. The head goes with the board, and no higher than the room there is; it looks along the wave to where the tube is open
    out = R.tube > 0 ? 0 : out + dt; { const may = h.eyes !== false && on && R.state === 'ride', now = may && (V.eyes ? out < 0.45 : R.tube > 0.8 && R.inside > 0.35);
      if (now) { const first = !V.eyes, tall = Math.min(lerp(1.32, 0.86, R.low), Math.max(0.55, (R.under ? R.room : 9) - 0.22)), hx = R.x + R.nx * 0.25 - R.fx * 0.10, hz = R.z + R.nz * 0.25 - R.fz * 0.10, hy = R.y + tall, k = first ? 1 : Math.min(1, dt * 11); if (first) { head[0] = hx; head[1] = hy; head[2] = hz; } else { head[0] += R.vx * dt; head[1] += (R.vy || 0) * dt; head[2] += R.vz * dt; head[0] += (hx - head[0]) * k; head[1] += (hy - head[1]) * k; head[2] += (hz - head[2]) * k; }
        const g = B.place(w, t, R.s + sd * 8, R.xl + 0.35, [0, 0]); let ax = g[0] - head[0], ay = level + 0.36 * H + 0.22 - head[1], az = g[1] - head[2]; const m = Math.hypot(ax, ay, az) || 1; ax = ax / m + 0.35 * R.fx; ay = ay / m + 0.35 * R.fy; az = az / m + 0.35 * R.fz; const e = first ? 1 : Math.min(1, dt * 6); look[0] += (ax - look[0]) * e; look[1] += (ay - look[1]) * e; look[2] += (az - look[2]) * e;
        const l = Math.hypot(...look) || 1; for (let i = 0; i < 3; i++) { eye[i] = head[i]; aim[i] = head[i] + look[i] / l * 4; } fov = h.tall ? 88 : 80; }
      V.eyes = now; if (now) V.inside = false; }
    // ---- from inside, behind them
    if (V.inside && (R.state !== 'ride' || out > 0.3)) V.inside = false; if (!V.eyes && on && R.state === 'ride' && (V.inside || (R.inside > 1.0 && w.room > 0.95))) { let q = null, d = 0; const least = V.inside ? 0.62 : 0.80; for (d = 2.3; d > 0.75; d -= 0.15) { q = tube(w, R.s - sd * d, t); if (q && q.room > least) break; q = null; } if (q) { const soft = V.inside ? Math.min(1, dt * 3) : 1; back += (d - back) * soft; const s = R.s - sd * back; q = tube(w, s, t) || q; ins.x += (q.x - ins.x) * soft; ins.y += (q.floor + q.room * 0.56 - ins.y) * soft; V.inside = true;      // (as far behind them as the tube is still high enough to look through)
      const e = B.place(w, t, s, ins.x, [0, 0]), g = B.place(w, t, R.s + sd * 7, lerp(ins.x, R.xl, 0.4) + 0.5, [0, 0]); eye[0] = e[0]; eye[2] = e[1]; eye[1] = level + ins.y; aim[0] = g[0]; aim[2] = g[1]; aim[1] = level + 0.55 + 0.12 * H; fov = h.tall ? 84 : 68; } else V.inside = false; }
    const dx = eye[0] - aim[0], dy = eye[1] - aim[1], dz = eye[2] - aim[2], d = Math.hypot(dx, dy, dz) || 1; cam.tx = aim[0]; cam.ty = aim[1]; cam.tz = aim[2]; cam.dist = d; cam.yaw = Math.atan2(dx, dz); cam.pitch = Math.asin(clamp(dy / d, -1, 1)); cam.fov = Math.min(88, fov) * RAD;
    // ---- white water before the eye while they are washed about, and until they lie out beyond the break again
    const full = R.state === 'lost' ? sm(1.45, 2.05, R.t) : R.state === 'back' ? (R.why ? 1 : sm(0.45, 0.85, R.t)) : 0; V.veil = full > V.veil ? full : Math.max(full, V.veil - dt / 0.75); known = true; return V;
  };
  V.cut = () => { known = false; }; return V;
}

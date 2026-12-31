// The last ride, looked at again: from the beach, from the water before them, from behind the wave, from above, through their eyes, or cut together from all of these. The game stands still meanwhile.
// The sea is put back to the time of the ride, for the waves follow from the time alone; whoever surfed, and the animals, are put where they were (tape.js); and when it is over, everything stands again as
// it stood, to the last figure.
//
//   const F = createFilm(E, G, S)      S: the surfers as they are drawn (surfers.js)      F.can() -> { last, best }: the rides there are
//   F.open(reel)   F.close()   F.on   F.reel   F.angle ('cut' | 'ride' | 'beach' | 'front' | 'back' | 'above' | 'eyes')   F.rate   F.running   F.at: 0..1   F.seek(u)   F.set(angle)   F.play(on)   F.turn(dx, dy)
//   F.frame(dt, cam, { tall })      once a picture, by the scene
import { clamp } from '../math.js';

export const ANGLES = [['cut', 'Film'], ['ride', 'Ride'], ['beach', 'Beach'], ['front', 'Water'], ['back', 'Behind'], ['above', 'Above'], ['eyes', 'Eyes']];
const RAD = Math.PI / 180, lerp = (a, b, t) => a + (b - a) * t;

// Which angle when: a list of [from, to, angle, slow]. From the beach as they stand up; into the tube with them; each flight from another side, and slowed; between them, by turns.
export function cutOf(R, tube) {
  const C = [], put = (a, b, angle, slow = 1) => { if (b - a > 0.05) C.push([a, b, angle, slow]); }, big = []; let open = null; for (const m of R.marks) { if (m.name === 'air') open = m.t; else if (m.name === 'down' && open != null) { big.push([open - 0.55, m.t + 0.75, 'air', open, m.t]); open = null; } } if (open != null) big.push([open - 0.55, R.t1, 'air', open, R.t1]);
  let a = null; R.frames.forEach((f, i) => { const on = tube[i] > 0.3; if (on && a == null) a = f.t; if ((!on || i === R.frames.length - 1) && a != null) { if (f.t - a > 0.7) big.push([a - 0.15, f.t + 0.35, 'tube']); a = null; } });
  big.sort((p, q) => p[0] - q[0]); const AIR = ['front', 'back', 'above'], REST = ['beach', 'ride', 'front']; let t = R.t0, n = 0, m = 0; const rest = (to) => { while (to - t > 0.05) { const left = to - t, len = left < 6.5 ? left : 4.2; put(t, t + len, R.fell && t + len > R.t1 - 0.3 ? 'beach' : REST[m++ % 3]); t += len; } };      // (a fall is seen from the beach: whoever stands in the water before it sees white water)
  for (const q of big) { const from = Math.max(t, q[0]); if (q[1] - from < 0.5) continue; if (from - t < 1.1 && C.length) { C[C.length - 1][1] = from; t = from; } else rest(from); if (q[2] === 'tube') put(t, q[1], 'ride'); else { const angle = AIR[n++ % 3], s = Math.max(t, q[3] - 0.12), e = Math.min(q[1], q[4] + 0.15); put(t, s, angle); put(s, e, angle, 0.45); put(e, q[1], angle); } t = q[1]; }
  rest(R.t1); return C;
}

export function createFilm(E, G, S) {
  const X = G.surf.tape, W = E.sea.waves, F = { on: false, reel: null, angle: 'cut', rate: 1, running: false, at: 0, dt: 0, now: 'ride', done: false }; let t = 0, back = null, was = null, path = null, cuts = [], yaw = 0, up = 0, key = '', shown = '', jumped = true, R = null;
  F.can = () => ({ last: X.last, best: X.best && X.best !== X.last ? X.best : null });
  F.open = (reel) => {
    X.finish(); reel ||= X.last; if (!reel || !reel.frames.length) return false; if (!F.on) { was = { paused: E.paused, clock: E.sea.clock, veiled: E.sea.veiled }; back = X.save(); } R = G.player.surf; key = `r${G.surf.riders.indexOf(G.player)}`; F.reel = reel; F.on = true; F.done = false; E.paused = true;
    // (the way they went, without its quick turns: a camera that is held by somebody does not follow each of them)
    const soft = (name, wide) => { const a = X.track(reel, key, name), n = a.length, o = new Array(n); for (let i = 0; i < n; i++) { let s = 0, m = 0; for (let k = -wide; k <= wide; k++) { const j = i + k; if (j < 0 || j >= n || Math.abs(a[j] - a[i]) > 14) continue; const g = Math.exp(-3 * (k / wide) ** 2); s += a[j] * g; m += g; } o[i] = s / m; } return o; }; path = { x: soft('x', 14), y: soft('y', 8), z: soft('z', 14) };
    cuts = cutOf(reel, X.track(reel, key, 'inside')); t = reel.t0; F.at = 0; F.running = true; jumped = true; shown = ''; return true;
  };
  F.close = () => { if (!F.on) return; F.on = false; back?.(); back = null; E.sea.clock = was.clock; E.sea.veiled = was.veiled; E.paused = was.paused; F.reel = path = null; S.cam.cut(); };
  F.seek = (u) => { if (!F.on) return; const to = lerp(F.reel.t0, F.reel.t1, clamp(u, 0, 1)); if (Math.abs(to - t) > 0.12) jumped = true; t = to; F.at = clamp(u, 0, 1); F.done = false; };
  F.play = (on) => { if (!F.on) return; if (on && t >= F.reel.t1 - 0.02) F.seek(0); F.running = on; F.done = false; }; F.set = (angle) => { F.angle = angle; yaw = up = 0; jumped = true; };
  F.turn = (dx, dy) => { yaw -= dx * 0.006; up = clamp(up + dy * 0.03, -2, 9); };      // (dragged round them)
  const there = (name) => { const f = F.reel.frames, u = clamp((t - F.reel.t0) / Math.max(1e-6, F.reel.t1 - F.reel.t0), 0, 1) * (f.length - 1), i = Math.floor(u), a = path[name]; return lerp(a[i], a[Math.min(a.length - 1, i + 1)], u - i); };
  F.frame = (dt, cam, look) => {
    const L = F.reel, cut = cuts.find((c) => t < c[1]) || cuts[cuts.length - 1], angle = F.angle === 'cut' ? cut?.[2] || 'ride' : F.angle, slow = F.angle === 'cut' ? cut?.[3] || 1 : 1; F.dt = F.running ? Math.min(0.1, dt) * F.rate * slow : 0; F.slow = slow; F.now = angle;
    t += F.dt; if (t >= L.t1) { t = L.t1; F.running = false; F.done = true; } F.at = (t - L.t0) / Math.max(1e-6, L.t1 - L.t0); E.sea.clock = t; E.alpha = 1; X.put(L, t); E.stir(); E.mayDive = true;
    if (angle !== shown) { shown = angle; jumped = true; } const V = S.cam; if (jumped) V.cut();
    if (angle === 'ride') { V.step(F.dt, R, cam, { ...look, dx: 0, dy: 0, turn: 0, zoom: 1, eyes: true }); E.sea.veiled = Math.min(0.6, V.veil); jumped = false; return; }
    jumped = false; E.sea.veiled = 0; V.eyes = angle === 'eyes';
    const b = (R.wave || {}).b || R.spot.b, sd = R.side, Fw = [b.Fx, b.Fz], A = [b.Sx * sd, b.Sz * sd], H = R.wave?.H || b.H, level = W.level, p = [there('x'), there('y'), there('z')], tall = look.tall; let f = 24, a = 5, h = 3.0, aim = [p[0] + A[0] * 1.4, Math.max(level + 0.7, p[1] * 0.75 + (level + 0.6) * 0.25 + 0.7), p[2] + A[1] * 1.4], fov = tall ? 32 : 23, over = 0.6;
    if (angle === 'front') { f = 3.4 + 0.5 * H; a = 6.2; h = 0.6; fov = tall ? 66 : 52; aim = [p[0], p[1] + 0.8, p[2]]; over = 0.42; } else if (angle === 'back') { f = -(5.5 + 1.1 * H); a = 1.5; h = 1.25 * H + 1.5; fov = tall ? 66 : 54; aim = [p[0], Math.max(p[1], level + 0.6 * H) + 0.9, p[2]]; over = 0.8; } else if (angle === 'above') { f = 7; a = 1.5; h = 12 + H; fov = tall ? 48 : 38; aim = [p[0], level + 0.5 * H, p[2]]; }
    let eye; if (angle === 'eyes') { const y = Math.min(lerp(1.32, 0.86, R.low), Math.max(0.55, (R.under ? R.room : 9) - 0.22)), sp = Math.hypot(R.vx, R.vz) || 1, wx = R.vx / sp * 0.75 + R.fx * 0.35 + A[0] * 0.35, wz = R.vz / sp * 0.75 + R.fz * 0.35 + A[1] * 0.35, l = Math.hypot(wx, wz) || 1, c = Math.cos(yaw), s = Math.sin(yaw); eye = [R.x + R.nx * 0.25, R.y + y, R.z + R.nz * 0.25]; aim = [eye[0] + (wx * c + wz * s) / l * 5, eye[1] - 1.15 - up * 0.3, eye[2] + (wz * c - wx * s) / l * 5]; fov = tall ? 88 : 80; }
    else { const ox = Fw[0] * f + A[0] * a, oz = Fw[1] * f + A[1] * a, c = Math.cos(yaw), s = Math.sin(yaw); eye = [p[0] + ox * c + oz * s, level + h + up, p[2] + oz * c - ox * s]; eye[1] = Math.max(eye[1], W.heightAt(eye[0], eye[2], t) + over, E.heightAt(eye[0], eye[2]) + 0.9); }
    const dx = eye[0] - aim[0], dy = eye[1] - aim[1], dz = eye[2] - aim[2], d = Math.hypot(dx, dy, dz) || 1; cam.tx = aim[0]; cam.ty = aim[1]; cam.tz = aim[2]; cam.dist = d; cam.yaw = Math.atan2(dx, dz); cam.pitch = Math.asin(clamp(dy / d, -1, 1)); cam.fov = fov * RAD;
  };
  return F;
}

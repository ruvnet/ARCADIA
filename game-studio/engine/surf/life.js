// Who else is in the water where somebody surfs: dolphins, a whale, gulls. They draw nothing (lifeview.js) and count nothing (play/surf.js): this is where they are and what they are about, from
// step to step, the same on every run. A place where waves break says how many there are of each (its settings dolphins, whales, birds).
//
//   const L = createLife(W, { heard })      W: the sea with its breaking waves      heard(name, data): leap, splash, blow, breach, crash, flush      null where nothing lives
//   L.step(dt, t, riders)      riders: [{ R (ride.js), played }]      L.dolphins, L.whales, L.birds: each { x, y, z, yaw, pitch, roll, size, out (it is in the air), was: the same a step ago, ... }
//   L.near(kind, x, z, r) -> those of a kind within r metres over the ground
//
// Dolphins keep together out beyond the break and come up to breathe. When somebody is riding a wave, most of them come to it: they swim in its front a few lengths ahead of the board, and
// leap out of its face, one after another. A whale lies further out: it blows, rolls and sounds, and now and then it comes out of the water for most of its length and falls back on its side.
// Gulls sit on the water where the wave runs out and get up when it comes; others soar over the line-up, and glide along the crest of a wave that is being ridden, on the wind it pushes up.
import { rng, clamp } from '../math.js';
import { SEA } from '../creatures/sea.js';

const G = 9.81, TAU = Math.PI * 2, sm = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }, turn = (a, b) => { let d = (a - b) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return d; };
const KEPT = ['x', 'y', 'z', 'yaw', 'pitch', 'roll'];

export function createLife(W, o = {}) {
  const B = W.breaks, b = B?.list.find((q) => q.dolphins > 0 || q.whales > 0 || q.birds > 0); if (!b) return null;
  const R0 = rng(b.seed * 131 + 7), some = (a, c) => a + (c - a) * R0(), L = { b, dolphins: [], whales: [], birds: [], events: [], t: 0 }, C = {}, P2 = [0, 0];
  // (what happens is told to the game, and kept for whoever draws it: lifeview.js takes it from L.events)
  const heard = (name, d) => { L.events.push({ name, at: d.at, much: d.much || 0 }); if (L.events.length > 24) L.events.shift(); o.heard?.(name, d); };
  // a place told from the line of the break: s metres along it, x metres before it (towards the shore; behind it, out to sea, is less than nothing)
  const place = (s, x) => [b.x + b.Sx * s + b.Fx * x, b.z + b.Sz * s + b.Fz * x], high = (x, z, t) => W.heightAt(x, z, t), keep = (a) => { for (const k of KEPT) a.was[k] = a[k]; };
  const head = (a, yaw, rate, dt) => { a.yaw += clamp(turn(yaw, a.yaw), -rate * dt, rate * dt); }, make = (o2) => ({ x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0, out: false, was: {}, ...o2 });

  // ---------------------------------------------------------------------------------------------- dolphins
  for (let i = 0; i < Math.min(8, b.dolphins | 0); i++) { const [x, z] = place(b.L * 0.5 + some(-14, 14), -32 + some(-9, 9)); L.dolphins.push(make({ i, x, z, y: W.level - 0.5, yaw: some(0, TAU), size: SEA.dolphin.long * some(0.82, 1.05), mode: 'cruise', t: some(0, 5), breath: some(2, 7), beat: some(0, 6), amp: 0.5, bow: 0, speed: 3, leapIn: some(1, 3), leaps: 0, a: some(0, TAU), w: null, s: 0, xl: 0, vy: 0, spin: 0 })); keep(L.dolphins[i]); }
  function dolphins(dt, t, lead, me) {
    const R = lead?.R, w = R && (R.state === 'ride' || R.state === 'rise' || R.state === 'air') ? R.wave : null, n = L.dolphins.length, come = Math.max(1, Math.ceil(n * 0.7));
    // where the pod keeps when nothing is going on: it wanders up and down outside the break
    const cs = b.L * (0.55 + 0.30 * Math.sin(t / 37)), cx = -34 + 9 * Math.sin(t / 23 + 1), soon = me && me.R.state === 'wait' && (me.R.coming || me.R.ready) ? me.R : null, AHEAD = (i) => 6.2 + i * 3;
    for (const d of L.dolphins) {
      keep(d); d.t += dt; const fast = Math.hypot(d.vx || 0, d.vz || 0);
      if (w && d.i < come && d.mode === 'cruise' && R.t + (R.state === 'ride' ? 1 : 0) > 0.6) { B.local(w, d.x, d.z, t, C); d.mode = 'ride'; d.w = w; d.s = C.s; d.xl = C.x; d.leapIn = 1.2 + d.i * 0.8 + some(0, 0.8); d.t = 0; }
      if (d.mode !== 'cruise' && (!w || d.w !== w) && d.mode !== 'leap') { d.mode = 'cruise'; d.w = null; d.t = 0; d.breath = some(1.5, 4); }
      if (d.mode === 'cruise') {
        // round a place of its own in the pod, up for a breath every few seconds: the back and the fin show, and it is gone again
        d.a += dt * 0.21; let [tx, tz] = place(cs + Math.cos(d.a + d.i * 2.1) * (7 + d.i * 2.5), cx + Math.sin(d.a * 1.3 + d.i) * (5 + d.i * 1.5)); if (soon && d.i < come) { const dir = soon.side || 1; tx = soon.x + b.Sx * dir * (AHEAD(d.i) + 3) - b.Fx * 3; tz = soon.z + b.Sz * dir * (AHEAD(d.i) + 3) - b.Fz * 3; }      // (a wave is coming for somebody: they are beside them when it does)
        const far = Math.hypot(tx - d.x, tz - d.z); head(d, Math.atan2(tx - d.x, tz - d.z), 1.3, dt); d.speed += ((far > 25 ? 6.5 : 2.2 + Math.min(2.5, far * 0.2)) - d.speed) * Math.min(1, dt * 1.5);
        d.x += Math.sin(d.yaw) * d.speed * dt; d.z += Math.cos(d.yaw) * d.speed * dt; d.breath -= dt; const up = d.breath < 0 ? Math.sin(Math.PI * clamp(-d.breath / 1.3, 0, 1)) : 0; if (d.breath < -1.3) d.breath = some(4, 8);
        d.y = high(d.x, d.z, t) - 0.62 + 0.66 * up; d.pitch = up > 0 ? 0.42 * Math.cos(Math.PI * clamp(-d.breath / 1.3, 0, 1)) : 0; d.bow = 0.5 * up; d.roll *= 1 - Math.min(1, dt * 4); d.out = false; d.amp = 0.35 + 0.1 * d.speed; d.beat += dt * (2 + d.speed * 1.1);
      } else if (d.mode === 'ride') {
        // in the front of the wave, ahead of whoever rides it; once it is there it leaps, when its turn has come
        const dir = R.side || 1, ts = R.s + dir * AHEAD(d.i), tx = 0.9 + 0.35 * d.i + 0.5 * Math.sin(t * 0.7 + d.i * 2),      // (on the face itself, as far before the crest as whoever rides: they come out of the wall of the wave)
          ds = ts - d.s, dx = tx - d.xl, most = (w.V + (Math.abs(ds) > 8 ? 8 : 3)) * dt; d.s += clamp(ds, -most, most); d.xl += clamp(dx, -10 * dt, 10 * dt); B.place(w, t, d.s, d.xl, P2); const vx = (P2[0] - d.x) / dt, vz = (P2[1] - d.z) / dt; d.vx = vx; d.vz = vz; d.x = P2[0]; d.z = P2[1];
        if (Math.hypot(vx, vz) > 0.5) head(d, Math.atan2(vx, vz), 5, dt); d.y = high(d.x, d.z, t) - 0.42; d.pitch *= 1 - Math.min(1, dt * 5); d.bow *= 1 - Math.min(1, dt * 5); d.roll *= 1 - Math.min(1, dt * 5); d.out = false; d.amp = 0.75; d.beat += dt * 11; d.speed = Math.hypot(vx, vz);
        const there = Math.abs(ds) < 3.5 && Math.abs(dx) < 1.6 && B.tau(w, d.s, t) < -0.2; if (there && (d.leapIn -= dt) <= 0) { d.mode = 'leap'; d.t = 0; d.vy = some(4.0, 4.8); d.y0 = d.y + 0.3; d.T = 2 * d.vy / G; d.leaps++; d.spin = d.i === 0 && d.leaps % 3 === 0 ? 1 : 0; heard('leap', { d, at: [d.x, d.y + 0.4, d.z] }); }
      } else {
        // through the air: it keeps its place in the wave, which goes on under it
        if (d.w) d.s += (R?.side || 1) * d.w.V * dt;      // (on along the wave at the pace its break runs: whoever flies faster than that comes up with it, and over it)
        const q = B.place(d.w, t, d.s, d.xl, P2), vx = (q[0] - d.x) / dt, vz = (q[1] - d.z) / dt; d.x = q[0]; d.z = q[1]; const k = d.t, vy = d.vy - G * k; d.y = d.y0 + d.vy * k - G * k * k / 2;
        const u = clamp(k / d.T, 0, 1), sea = high(d.x, d.z, t); d.pitch = Math.atan2(vy, Math.max(4, Math.hypot(vx, vz))) * 0.9; d.bow = Math.sin(Math.PI * u) * 0.9; d.roll = d.spin ? TAU * sm(0.1, 0.9, u) : 0; d.out = d.y > sea + 0.1; d.amp = 0.25; d.beat += dt * 5; if (Math.hypot(vx, vz) > 0.5) head(d, Math.atan2(vx, vz), 6, dt);
        if (k > 0.25 && d.y < sea - 0.3) { d.mode = d.w && d.w === w ? 'ride' : 'cruise'; d.t = 0; d.out = false; d.roll = 0; d.leapIn = some(3.2, 5.5); heard('splash', { d, at: [d.x, sea, d.z], much: 0.6 }); }
      }
    }
  }

  // ---------------------------------------------------------------------------------------------- a whale
  for (let i = 0; i < Math.min(2, b.whales | 0); i++) { const [x, z] = place(b.L + 40 + i * 60, -58 - i * 20); L.whales.push(make({ i, x, z, y: W.level - 6, last: -30 + i * 20, yaw: Math.atan2(b.Sx, b.Sz), size: SEA.whale.long * (i ? 0.8 : 1), mode: 'deep', t: 0, next: 9 + i * 14, rolls: 0, beat: 0, amp: 0.3, bow: 0, fluke: 0, fins: 0, shown: false })); keep(L.whales[i]); }
  function whales(dt, t, me) {
    const R = me?.R;
    for (const h of L.whales) {
      keep(h); h.t += dt; const sea = high(h.x, h.z, t), long = h.size;
      if (h.mode === 'deep') { h.y = W.level - 7; h.out = false; h.shown = false; h.pitch = 0; h.roll = 0; h.bow = 0; h.fluke = 0;
        // it comes out of the water where whoever is on a wave will see it: out beyond the wave, and ahead of them
        // it comes out of the water where whoever waits for a wave looks: out to sea of them, across their view (a wave that is being ridden would stand before it)
        const waits = R && R.state === 'wait' && !R.ready ? R : null, by = waits || { x: b.x + b.Sx * 4, z: b.z + b.Sz * 4 };
        if (waits && t - h.last > 48 && h.t > 5 && !waits.coming) { const side = R0() < 0.5 ? -1 : 1, out = 33 + 12 * R0(), off = (R0() - 0.5) * 16; h.x = by.x - b.Fx * out + b.Sx * off; h.z = by.z - b.Fz * out + b.Sz * off; h.yaw = Math.atan2(b.Sx * side - b.Fx * 0.25, b.Sz * side - b.Fz * 0.25); h.mode = 'breach'; h.t = 0; h.last = t; h.said = 0; continue; }
        // (once it is time for the leap it stays down and waits for a quiet moment rather than coming up for air and missing it: but not for ever, where nobody ever waits)
        if (h.t > h.next && (!R || t - h.last <= 48 || h.t > h.next + 25)) { const x = by.x - b.Fx * some(48, 78) + b.Sx * some(-22, 30), z = by.z - b.Fz * some(48, 78) + b.Sz * some(-22, 30); h.x = x; h.z = z; h.yaw = Math.atan2(b.Sx, b.Sz) + some(-0.6, 0.6); h.mode = 'roll'; h.t = 0; h.rolls = 3; h.said = 0; } }
      else if (h.mode === 'roll') {
        // up for air: the head first, a breath that stands in the air, the long back going round, and under again; the last time the flukes come out after it
        const T = 4.6, u = h.t / T, arc = Math.sin(Math.PI * clamp(u, 0, 1)), last = h.rolls === 1; h.shown = true; h.x += Math.sin(h.yaw) * 1.6 * dt; h.z += Math.cos(h.yaw) * 1.6 * dt; h.y = sea - 0.115 * long * 1.9 + arc * 0.115 * long * 1.75; h.pitch = 0.20 * Math.cos(Math.PI * clamp(u, 0, 1)) - (last ? 0.55 * sm(0.55, 1, u) : 0); h.bow = 0.35 * arc + (last ? 0.5 * sm(0.5, 1, u) : 0); h.fluke = last ? 0.8 * sm(0.6, 1, u) : 0; h.out = false; h.beat += dt * 1.2; h.amp = 0.2;
        if (u > 0.22 && !h.said) { h.said = 1; heard('blow', { h, at: [h.x + Math.sin(h.yaw) * long * 0.30, sea + 0.3, h.z + Math.cos(h.yaw) * long * 0.30] }); }
        if (u >= 1) { h.t = 0; h.said = 0; if (--h.rolls <= 0) { h.mode = 'deep'; h.next = some(16, 32); } } }
      else if (h.mode === 'breach') {
        // out: head first and steeply, turning onto its back as it rises, and down on its side
        const T = 3.4, u = h.t / T, rise = sm(0, 0.42, u), fall = sm(0.5, 1, u); h.shown = true; h.pitch = 0.95 * rise - 1.25 * fall; h.roll = 1.9 * sm(0.2, 0.8, u); h.y = sea - 0.5 * long * (1 - rise) + 0.34 * long * Math.sin(Math.PI * clamp((u - 0.08) / 0.84, 0, 1)) - 0.25 * long * fall * fall; h.x += Math.sin(h.yaw) * 2.4 * dt; h.z += Math.cos(h.yaw) * 2.4 * dt; h.fins = 0.9 * sm(0.15, 0.5, u); h.bow = -0.25 * rise + 0.5 * fall; h.out = u > 0.16 && u < 0.78; h.beat += dt * 3; h.amp = 0.3;
        if (u > 0.14 && h.said < 1) { h.said = 1; heard('breach', { h, at: [h.x, sea, h.z] }); } if (u > 0.74 && h.said < 2) { h.said = 2; heard('crash', { h, at: [h.x + Math.sin(h.yaw) * long * 0.2, sea, h.z + Math.cos(h.yaw) * long * 0.2], much: 1 }); }
        if (u >= 1) { h.mode = 'deep'; h.t = 0; h.next = some(18, 30); h.fins = 0; h.out = false; } }
    }
  }

  // ---------------------------------------------------------------------------------------------- gulls
  { const n = Math.min(30, b.birds | 0), sit = Math.round(n * 0.45), [fx, fz] = place(b.L * 0.78, 22); for (let i = 0; i < n; i++) { const rest = i < sit, a = some(0, TAU), r = rest ? some(0.5, 4.5) : 0; L.birds.push(make({ i, kind: i % 5 === 4 ? 'tern' : 'gull', x: fx + Math.cos(a) * r, z: fz + Math.sin(a) * r, y: W.level, yaw: some(0, TAU), size: SEA.gull.long * some(0.9, 1.15), mode: rest ? 'rest' : 'soar', home: rest ? [fx + Math.cos(a) * r, fz + Math.sin(a) * r] : null, t: some(0, 9), a: some(0, TAU), r: some(16, 34), h: some(9, 19), flap: some(0, 6), amp: 0.1, fold: rest ? 1 : 0, speed: rest ? 0 : 8, vy: 0, row: rest ? -1 : i - sit })); keep(L.birds[i]); } }
  L.flock = { up: false, t: 0, by: null };
  function birds(dt, t, lead, riders) {
    const R = lead?.R, w = R && (R.state === 'ride' || R.state === 'air') && R.wave ? R.wave : null, F = L.flock; F.t += dt;
    // those that sit get up when the white water or a board comes near them; they go round once and come down again behind the wave
    if (!F.up) { let near = null; for (const q of L.birds) { if (q.mode !== 'rest') continue; if (!near) { for (const r of riders) if (r.R.state !== 'wait' && Math.hypot(r.R.x - q.x, r.R.z - q.z) < 9) near = r; if (!near) { W.at(q.x, q.z, t, C); if (C.white > 0.25 || C.y > W.level + 0.75) near = 'wave'; } } } if (near) { F.up = true; F.t = 0; F.by = near === 'wave' ? null : near; for (const q of L.birds) if (q.mode === 'rest') { q.mode = 'rise'; q.t = -some(0, 0.5); } heard('flush', { by: F.by, at: [L.birds[0].x, W.level, L.birds[0].z] }); } }
    for (const q of L.birds) {
      keep(q); q.t += dt; const sea = high(q.x, q.z, t);
      if (q.mode === 'rest') { q.y = sea + 0.02; q.fold += (1 - q.fold) * Math.min(1, dt * 4); q.amp = 0; q.pitch = 0; q.roll = 0; q.speed = 0; q.out = false; q.yaw += Math.sin(t * 0.3 + q.i) * 0.1 * dt; continue; }
      let ty, tyaw, sp = 9, amp = 0.12, rate = 1.6;
      if (q.mode === 'rise') { if (q.t < 0) { q.y = sea + 0.02; continue; } const a = Math.atan2(b.Sx, b.Sz) + 0.5 * Math.sin(q.i * 2.3); tyaw = a + 0.9 * sm(2, 9, q.t); ty = W.level + 1 + 7 * sm(0, 5, q.t) + q.i % 3; sp = 4 + 6 * sm(0, 1.5, q.t); amp = 0.9; if (q.t > 13) q.mode = 'land'; }
      else if (q.mode === 'land') { const hx = q.home[0] - q.x, hz = q.home[1] - q.z, d = Math.hypot(hx, hz); tyaw = Math.atan2(hx, hz); ty = W.level + 0.3 + Math.min(6, d * 0.25); sp = 3 + Math.min(6, d * 0.5); amp = d < 6 ? 0.8 : 0.3; rate = 2.5; W.at(q.home[0], q.home[1], t, C); if (d < 1.2 && C.white < 0.2) { q.mode = 'rest'; q.t = 0; if (L.birds.every((e) => !e.home || e.mode === 'rest')) F.up = false; } }
      else if (w && q.row >= 0 && q.row < 7) {
        // along the crest of the wave that is being ridden, a little ahead of whoever rides it (the first four metres on; five and a half until alpha 19.5, which no flight came near), each a length behind the next
        const dir = R.side || 1, p = B.place(w, t + 0.4, R.s + dir * (4.0 + q.row * 3.1), -0.7, P2), dx = p[0] - q.x, dz = p[1] - q.z, d = Math.hypot(dx, dz); tyaw = Math.atan2(dx, dz); ty = W.level + w.H * 1.0 + 0.9 + 0.3 * Math.sin(t * 1.3 + q.i); sp = clamp(d * 1.6, 5, 24); amp = d > 12 ? 0.7 : 0.08; rate = 3.2; q.glides = d < 6; }
      else { q.a += dt * 7.5 / q.r; const [cx, cz] = place(b.L * 0.25, -8), tx = cx + Math.cos(q.a) * q.r, tz = cz + Math.sin(q.a) * q.r; tyaw = Math.atan2(tx - q.x, tz - q.z); ty = W.level + q.h + 1.5 * Math.sin(t * 0.21 + q.i); sp = 8; amp = Math.sin(t * 0.5 + q.i * 1.7) > 0.55 ? 0.6 : 0.06; q.glides = false; }
      // (somebody in the air close by: out of the way, upwards)
      if (q.dodge > 0) { q.dodge -= dt; ty += 2.5; amp = 1; sp += 3; }
      const was = q.yaw; head(q, tyaw, rate, dt); q.speed += (sp - q.speed) * Math.min(1, dt * 2); q.x += Math.sin(q.yaw) * q.speed * dt; q.z += Math.cos(q.yaw) * q.speed * dt; q.vy += (clamp((ty - q.y) * 1.4, -4, 4) - q.vy) * Math.min(1, dt * 3); q.y = Math.max(sea + 0.15, q.y + q.vy * dt);
      q.roll += (clamp(-turn(q.yaw, was) / Math.max(dt, 1e-3) * 0.5, -0.9, 0.9) - q.roll) * Math.min(1, dt * 4); q.pitch += (clamp(q.vy * 0.07, -0.4, 0.4) - q.pitch) * Math.min(1, dt * 4); q.amp += (amp - q.amp) * Math.min(1, dt * 3); q.flap += dt * (5 + 9 * q.amp); q.fold += (0 - q.fold) * Math.min(1, dt * 5); q.out = true;
    }
  }

  L.step = (dt, t, riders = []) => { L.t = t; const lead = riders.find((r) => r.played && r.R.wave && r.R.state !== 'wait') || riders.find((r) => r.R.wave && (r.R.state === 'ride' || r.R.state === 'air')) || null; const me = riders.find((r) => r.played) || riders[0] || null; dolphins(dt, t, lead, me); whales(dt, t, me); birds(dt, t, lead, riders); };
  L.near = (kind, x, z, r) => L[kind].filter((a) => Math.hypot(a.x - x, a.z - z) < r);
  return L;
}

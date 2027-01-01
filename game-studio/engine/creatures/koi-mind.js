// What the koi in a pond do. Each has a mood and goes over from one to the next as it likes: it cruises, hangs still, noses about on
// the bottom. All of that gives way to food, to somebody standing by the water (they come to look, as fish that are fed do), and to a
// splash, from which they shoot away and calm down again by and by. They keep to their water and to their depth, and out of each
// other's way: one of two that meet goes a little higher, the other a little lower, and both turn aside.
//
//   const S = createSchool(home, { count: 12, seed, size: [0.35, 0.6] });      S.step(dt)      S.fish[i]  a koi (koi.js)
//   S.feed(x, z, n)     n morsels strewn on the water        S.scare(x, z, strength)     something has struck the water (strength 1: a stone the size of a fist)
//   S.visitors = [[x, z, quiet], ...]     who stands near, told afresh each step          S.stir(x, z, strength)     called where a fish breaks the surface
//
// The same seed gives the same ten minutes. No drawing, no page: it runs in a check as it runs in the picture.
import { rng, clamp } from '../math.js';
import { createKoi, SPINE, koiJoints } from './koi.js';
import { koiWide } from './koi-shape.js';

const TAU = Math.PI * 2, turnTo = (a, b) => { let d = (a - b) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return d; };
const BODY = [0, 1, 2, 3, 4, 5, 6, 7], WIDE = BODY.map((k) => koiWide(SPINE[k]) * 0.94), FLAT = 0.72;      // the balls a fish is taken for when two come close; how much taller than wide it is

export function createSchool(home, o = {}) {
  const rnd = rng(((o.seed | 0) + 1) * 48271 >>> 0), [lo, hi] = o.size || [0.34, 0.58], S = { home, fish: [], food: [], visitors: [], stir: null, time: 0, eaten: 0 }, tame = o.tame ?? 0.8;
  const mood = (F, name, secs) => { F.mood = name; F.left = secs; };
  for (let i = 0; i < (o.count ?? 8); i++) {
    const size = lo + (hi - lo) * Math.pow(rnd(), 0.8); let best = null, far = -1;
    for (let k = 0; k < 24; k++) { const p = home.pick(rnd, size * 0.35), d = Math.min(9, ...S.fish.map((f) => Math.hypot(f.x - p[0], f.z - p[1]))); if (d > far) { far = d; best = p; } if (d > size * 1.4) break; }      // (none is put down on top of another)
    const F = createKoi({ size, x: best[0], z: best[1], y: 0, yaw: rnd() * TAU, phase: rnd() * TAU, speed: 0.1 }); F.id = i; F.like = 0.24 + rnd() * 0.5; F.pace = 0.26 + rnd() * 0.24; F.bold = rnd(); F.way = F.yaw; F.sway = rnd() * 100; F.fear = 0; F.flee = 0; F.near = 9; F.up = 0; F.gulp = rnd() * 3; F.seen = 0; F.want = { yaw: F.yaw, speed: 0, pitch: 0, hurry: 0, gape: 0, rise: 0 };
    F.y = deep(F, F.like); mood(F, 'cruise', 2 + rnd() * 14); S.fish.push(F);
  }
  // the height at which a fish swims that likes to be k of the way down (0 just under the surface, 1 on the bottom)
  function deep(F, k) { const top = home.level - F.size * 0.17 - 0.03, low = home.bed(F.x, F.z) + F.size * 0.15; return low >= top ? (low + top) / 2 : top + (low - top) * k; }
  S.feed = (x, z, n = 6) => { for (let i = 0; i < n && S.food.length < 60; i++) { const a = rnd() * TAU, d = Math.sqrt(rnd()) * 0.35; let fx = x + Math.sin(a) * d, fz = z + Math.cos(a) * d; if (home.room(fx, fz) < 0.12) { const w = home.away(fx, fz), m = 0.15 - home.room(fx, fz); fx += w[0] * m; fz += w[1] * m; } S.food.push({ x: fx, z: fz, y: home.level, left: 1, age: 0 }); } };
  S.scare = (x, z, strength = 1) => { const reach = 0.7 + 1.5 * Math.sqrt(Math.max(0, strength)); for (const F of S.fish) { const d = Math.hypot(F.x - x, F.z - z); if (d < reach && rnd() < 1.25 - 0.6 * d / reach - 0.3 * F.bold) dart(F, F.x - x, F.z - z, 0.03 + 0.05 * d); } };
  function dart(F, dx, dz, wait) { if (F.flee > 0.3) return; F.flee = 0.55 + rnd() * 0.4; F.wait = wait; F.fear = 1; F.way = Math.atan2(dx, dz) + (rnd() - 0.5) * 1.3; F.seen = 0; }

  const w = [0, 0], a = [0, 0, 0];
  function think(F, dt) {
    const L = F.size, W = F.want; F.left -= dt; F.sway += dt; F.fear = Math.max(0, F.fear - dt / 9); W.hurry = 0; W.gape = 0; W.rise = 0; W.pitch = 0; let speed = F.pace * L, depth = F.like, way = F.way, eager = false;
    // ---- what it is about
    if (F.flee > 0) {
      if ((F.wait -= dt) <= 0) { F.flee -= dt; speed = 3.3 * L; W.hurry = F.near < 0.6 * L ? 0.5 : 1; depth = Math.min(0.92, F.like + 0.4); } else speed = F.speed;
    } else {
      let bite = null, near = 1e9; for (const m of S.food) { const d = Math.hypot(m.x - F.x, m.z - F.z) * (m.by && m.by !== F ? 1.5 : 1); if (d < near && d < 4.5) { near = d; bite = m; } }
      F.seen = bite ? F.seen + dt : 0; let caller = null, cd = 1e9; if (!bite && F.fear < 0.3) for (const v of S.visitors) { const d = Math.hypot(v[0] - F.x, v[1] - F.z); if (d < cd && d < 3.4 && (v[2] ?? 1) > 0.5) { cd = d; caller = v; } }
      if (bite && F.fear < 0.55 && F.seen > 0.25 + F.bold * 0.9) {
        // to the food: quickly while it is far off, and up under it with the mouth open at the last
        bite.by = F; F.nose(a); const dx = bite.x - a[0], dz = bite.z - a[2], d = Math.hypot(dx, dz); way = Math.atan2(bite.x - F.x, bite.z - F.z); speed = Math.min(1.25 * L, 0.1 * L + d * 1.3); eager = true; depth = 0; W.hurry = 0.12;
        if (d < L * 1.1) { W.pitch = 0.42 * (1 - d / (L * 1.1)); W.gape = clamp((L * 0.34 - d) / (L * 0.2), 0, 1); W.rise = clamp((home.level - 0.004 - a[1]) * 1.6, -0.12, 0.16) - Math.sin(F.pitch) * F.speed; if (d < L * 0.12 + 0.02 && a[1] > home.level - 0.07 * L - 0.02) { bite.left = 0; S.eaten++; F.gulp = 0; F.chew = 0.5; S.stir?.(bite.x, bite.z, 0.16 + 0.1 * L); } }
      } else if (caller && F.bold * 0.55 + tame > 0.62) {
        // to whoever stands there: a crowd at the edge, noses up, mouths going
        const px = caller[0], pz = caller[1], m = home.room(px, pz); home.away(px, pz, w); const in0 = 0.22 + L * (0.42 + 0.5 * ((F.id * 0.618) % 1)), side = ((F.id * 0.382) % 1 - 0.5) * 1.5, tx = px + w[0] * (in0 - m) - w[1] * side, tz = pz + w[1] * (in0 - m) + w[0] * side, dx = tx - F.x, dz = tz - F.z, d = Math.hypot(dx, dz);
        way = d > 0.3 ? Math.atan2(dx, dz) : Math.atan2(px - F.x, pz - F.z); speed = d > 0.3 ? Math.min(0.75 * L, d * 0.8) : 0; depth = 0.04 + 0.16 * ((F.id * 0.27) % 1); eager = d > 0.3;
        if (d < 0.5) { W.pitch = 0.3; F.gulp += dt; const q = (F.gulp * 0.9 + F.id * 0.37) % 1; W.gape = q < 0.42 ? Math.sin(q / 0.42 * Math.PI) : 0; if (depth < 0.12 && q < dt * 1.5) S.stir?.(F.x + Math.sin(F.yaw) * L * 0.4, F.z + Math.cos(F.yaw) * L * 0.4, 0.05); }
      } else {
        if (F.left <= 0) { const r = rnd(), c = F.mood === 'cruise' ? [0.44, 0.72] : [0.12, 0.2]; if (r < c[0]) mood(F, 'hang', 4 + rnd() * 9); else if (r < c[1]) mood(F, 'browse', 5 + rnd() * 7); else { mood(F, 'cruise', 9 + rnd() * 18); F.like = clamp(F.like + (rnd() - 0.5) * 0.5, 0.16, 0.82); F.follow = rnd() < 0.55 ? Math.floor(rnd() * S.fish.length) : -1; } }
        if (F.mood === 'hang') { speed = 0; way = F.way = F.yaw + 0.25 * Math.sin(F.sway * 0.31); depth = Math.min(0.9, F.like + 0.18); }
        else if (F.mood === 'browse') { speed = 0.12 * L * (0.6 + 0.4 * Math.sin(F.sway * 0.8)); depth = 0.97; W.pitch = -0.42; F.way += Math.sin(F.sway * 0.53 + F.id) * 0.5 * dt; way = F.way; W.gape = Math.max(0, Math.sin(F.sway * 5)) * 0.35; }
        else { F.way += (Math.sin(F.sway * 0.37 + F.id * 2.1) * 0.34 + Math.sin(F.sway * 0.83 + F.id) * 0.22) * dt; const G = F.follow >= 0 ? S.fish[F.follow] : null; if (G && G !== F && G.mood === 'cruise') { const d = Math.hypot(G.x - F.x, G.z - F.z); if (d < 2.5) F.way += turnTo(d > L * 1.7 ? Math.atan2(G.x - F.x, G.z - F.z) : G.yaw, F.way) * 0.5 * dt; } way = F.way; speed *= 1 + 0.9 * F.fear; }
      }
    }
    if (F.chew > 0) { F.chew -= dt; W.gape = Math.max(0, Math.sin(F.chew * 14)) * 0.6; }
    // ---- its water ends somewhere: well before that it turns along the edge, whichever way it is already going
    const look = Math.max(0.42 * L, F.speed * 0.9) + 0.4 * L, sx = Math.sin(way), sz = Math.cos(way), m = Math.min(home.room(F.x + sx * look, F.z + sz * look), home.room(F.x, F.z)), keep = eager ? 0.16 * L : 0.42 * L;
    if (m < keep) { home.away(F.x + sx * look * 0.6, F.z + sz * look * 0.6, w); const into = sx * w[0] + sz * w[1]; if (into < 0.35) { const g = Math.sin(F.yaw) * w[1] - Math.cos(F.yaw) * w[0] > 0 ? 1 : -1, k = clamp((keep - m) / (0.6 * L), 0.15, 1), tx = w[0] * (0.25 + k) + g * -w[1] * (1.1 - k * 0.6) * -1, tz = w[1] * (0.25 + k) + g * w[0] * (1.1 - k * 0.6) * -1; way = Math.atan2(tx, tz); F.way += turnTo(way, F.way) * Math.min(1, dt * 3); if (!eager) speed = Math.max(speed * 0.8, 0.12 * L); if (m < 0.1 * L && F.speed > 0.8 * L && F.flee <= 0) W.hurry = Math.max(W.hurry, 0.3); if (F.flee > 0) F.way = way; } }
    // ---- others in the way: turn a little to the side they are not on, and pass above or below
    let turn = 0, lift = 0; F.near = 9;
    for (const G of S.fish) { if (G === F) continue; const dx = G.x - F.x, dz = G.z - F.z, reach = (L + G.size) * 0.95, d2 = dx * dx + dz * dz; if (d2 > reach * reach) continue; const d = Math.sqrt(d2) || 1e-6, dy = G.y - F.y, tall = (L + G.size) * 0.16; F.near = Math.min(F.near, d); const level = Math.abs(dy) < tall ? 1 - Math.abs(dy) / tall : 0;
      const front = (dx * sx + dz * sz) / d, k = (1 - d / reach) * level; if (k <= 0) continue; if (front > -0.2 && speed > 0.05 * L) turn += (dx * sz - dz * sx > 0 ? -1 : 1) * k * (0.4 + front) * (eager ? 0.5 : 1); lift += (F.id < G.id ? -1 : 1) * k * (dy === 0 ? 1 : 1); if (G.flee > 0.2 && G.wait <= 0 && d < 0.8 && F.fear < 0.4 && rnd() < dt * 3 * (1 - F.bold)) dart(F, -dx, -dz, 0.05 + rnd() * 0.12); }
    way += clamp(turn, -1.1, 1.1); if (turn && F.flee <= 0 && !eager && F.mood === 'cruise') F.way += clamp(turn, -1, 1) * dt * 0.9;
    // ---- its depth
    const y = deep(F, depth) + clamp(lift, -1.2, 1.2) * L * 0.2, dy = y - F.y; if (!W.rise) W.rise = clamp(dy * 0.9, -0.09, 0.09) * (F.flee > 0 ? 2 : 1); if (!W.pitch) W.pitch = clamp(dy * 1.3, -0.4, 0.4) * clamp(F.speed / (0.2 * L), 0.2, 1);
    W.yaw = way; W.speed = speed;
  }
  // After everybody has moved: whoever still lies against another, or against the edge, is eased out of it. Each fish is a row of balls,
  // looked up once (J: x, y, z and the half width of each); a few rounds of it, for in a crowd one push makes the next.
  const B = BODY.length, J = new Float32Array(S.fish.length * B * 4);
  const place = () => S.fish.forEach((F, i) => { F.lay(); for (const p of BODY) { F.joint(p, a); const k = (i * B + p) * 4; J[k] = a[0]; J[k + 1] = a[1] * FLAT; J[k + 2] = a[2]; J[k + 3] = WIDE[p] * F.size; } });
  const shift = (i, x, y, z) => { const F = S.fish[i]; F.x += x; F.y += y; F.z += z; for (let k = i * B * 4, e = k + B * 4; k < e; k += 4) { J[k] += x; J[k + 1] += y * FLAT; J[k + 2] += z; } };
  // how deep the deepest ball of i lies in one of j, and which way out: into `hit` (depth, x, y, z)
  const hit = [0, 0, 0, 0]; let least = 0; const meet = (i, j) => { hit[0] = 0; for (let p = i * B * 4, pe = p + B * 4; p < pe; p += 4) for (let q = j * B * 4, qe = q + B * 4; q < qe; q += 4) { const dx = J[q] - J[p], dy = J[q + 1] - J[p + 1], dz = J[q + 2] - J[p + 2], r = J[p + 3] + J[q + 3], d2 = dx * dx + dy * dy + dz * dz; if (d2 >= r * r) continue; const d = Math.sqrt(d2), m = r - d; if (m > hit[0]) { hit[0] = m; least = Math.min(J[p + 3], J[q + 3]); if (d < 1e-5) { hit[1] = 1; hit[2] = 0; hit[3] = 0; } else { hit[1] = dx / d; hit[2] = dy / d; hit[3] = dz / d; } } } return hit[0]; };
  const close = (i, j) => { const F = S.fish[i], G = S.fish[j], r = (F.size + G.size) * 0.72, x = G.x - F.x, z = G.z - F.z; return x * x + z * z < r * r && Math.abs(G.y - F.y) < (F.size + G.size) * 0.3; };
  function apart() {
    place(); const n = S.fish.length;
    for (let round = 0; round < 24; round++) {
      let any = false;
      for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) { if (!close(i, j) || meet(i, j) < 0.003) continue; any = true; if (round > 2) { const g = (S.fish[i].y - S.fish[j].y || (i < j ? 1 : -1)) > 0 ? -1 : 1; hit[1] *= 0.7; hit[3] *= 0.7; if (round > 5) { const x = S.fish[j].x - S.fish[i].x, z = S.fish[j].z - S.fish[i].z, l = Math.hypot(x, z) || 1; hit[1] = x / l * 0.6; hit[3] = z / l * 0.6; } hit[2] = g * Math.sqrt(Math.max(0, 1 - hit[1] * hit[1] - hit[3] * hit[3])); }      // (hemmed in on every side, there is still above and below)
        const k = hit[0] * 0.52; shift(i, -hit[1] * k, -hit[2] * k / FLAT, -hit[3] * k); shift(j, hit[1] * k, hit[2] * k / FLAT, hit[3] * k); }
      for (let i = 0; i < n; i++) {
        const F = S.fish[i], L = F.size; if (round && !any) break; const mid = home.room(F.x, F.z); let out = 0, k = -1; if (mid < 0.8 * L) { for (const p of [0, 2, 4, 6, 7]) { const q = (i * B + p) * 4, m = home.room(J[q], J[q + 2]) - J[q + 3] - 0.02; if (m < out) { out = m; k = q; } } F.nose(a); const m = home.room(a[0], a[2]) - 0.02; if (m < out) { out = m; k = (i * B) * 4; } }
        if (k >= 0) { home.away(J[k], J[k + 2], w); const into = Math.sin(F.yaw) * w[0] + Math.cos(F.yaw) * w[1]; if (into < 0) F.speed *= 1 + into * 0.05; shift(i, -w[0] * out, 0, -w[1] * out); }
        const top = home.level - (F.want.gape > 0 || F.want.pitch > 0.2 ? 0.02 : 0.15 * L + 0.01), low = home.bed(F.x, F.z) + 0.13 * L, y = clamp(F.y, Math.min(low, top), top); if (y !== F.y) shift(i, 0, y - F.y, 0);
      }
      if (!any) break;
    }
  }
  S.step = (dt) => {
    S.time += dt; for (let i = S.food.length - 1; i >= 0; i--) { const m = S.food[i]; m.age += dt; m.by = m.by && m.by.flee <= 0 ? m.by : null; if (m.left <= 0 || m.age > 40) S.food.splice(i, 1); }
    for (const F of S.fish) { think(F, dt); F.muscle(dt, F.want); if (S.stir && F.y > home.level - 0.2 * F.size && F.speed > 0.9 * F.size && rnd() < dt * 6) S.stir(F.x - Math.sin(F.yaw) * F.size * 0.5, F.z - Math.cos(F.yaw) * F.size * 0.5, 0.06 + 0.1 * F.speed); }
    apart();
  };
  // how far the worst two lie in one another, as a share of the narrower one's width there: for whoever checks
  S.overlap = () => { let worst = 0; place(); for (let i = 0; i < S.fish.length; i++) for (let j = i + 1; j < S.fish.length; j++) if (close(i, j) && meet(i, j) > 0) worst = Math.max(worst, hit[0] / (2 * least)); return worst; };
  S.joints = koiJoints; return S;
}

// How specks move: the processor's side. render/particles-gpu.js says the same again for the graphics card, line for line, with the same dice; a
// test on a real page holds the two against each other. Nothing here draws or knows of a page.
//
//   const pool = createPool(compile(layer), { most, seed });
//   pool.step(dt, emitter, env)          emitter: { at, q (its turn, or null), vel, k (how large), amount, on }     pool.throw(n, emitter)   n more at once
//   pool.write(cards | meshes, from, emitter, env)  -> how many were written      pool.alive      pool.clear()
//   env: { gravity, wind [x, z] (m/s), heightAt(x, z), waterAt(x, z), sunlit(x, y, z), eye [x, y, z], time, ring(x, z, strength) }
//
// Everything about a speck that is chance (where it starts, how fast, how large, its colour) comes from its number: the first ever thrown is number 0. So
// the same seed gives the same picture, and nothing need be kept of a speck but where it is and how it goes.
//
// Between two steps the air's hold on a speck is worked out exactly (its speed goes over to that of the air by a power of e), not stepped: an arc is
// the same arc at thirty pictures a second as at a hundred and twenty.
import { N, MEETS, WATER, FROM, LOOKS } from './recipe.js';
import { CELLS } from './atlas.js';

const TAU = Math.PI * 2, F_GROUND = FROM.indexOf('ground'), F_AIR = FROM.indexOf('air'), F_SKIN = FROM.indexOf('skin'), M_ENDS = MEETS.indexOf('ends'), M_BOUNCE = MEETS.indexOf('bounces'), M_SETTLE = MEETS.indexOf('settles'), W_ENDS = WATER.indexOf('ends'), W_FLOATS = WATER.indexOf('floats');
// ---- dice: whole numbers stirred (after O'Neill's PCG, as Jarzynski and Olano found best for the graphics card), so that both sides throw the same
export const stir = (v) => { v = (Math.imul(v, 747796405) + 2891336453) >>> 0; const w = Math.imul((v >>> ((v >>> 28) + 4)) ^ v, 277803737) >>> 0; return ((w >>> 22) ^ w) >>> 0; };
export const dice = (n, k, seed) => stir((Math.imul(n, 1597334677) ^ Math.imul(k + 1, 3812015801) ^ seed) >>> 0) / 4294967296;
// which throw of a speck's dice is for what
export const D = { life: 0, a: 1, b: 2, c: 3, cone: 4, round: 5, speed: 6, big: 7, tone: 8, turn: 9, spin: 10, phase: 11, cell: 12, hue: 13 };

// ---- moving air: a wind that comes in gusts, and swirls. The swirls are a sum of a few waves, each pushing square to the way it runs (Kraichnan 1970;
// Fung and others 1992), so that nothing gathers or thins out in them; six numbers a wave, and the same six on both sides.
export const WAVES = (() => { const out = []; let s = 7; const r = () => (s = stir(s)) / 4294967296; for (let i = 0; i < 6; i++) { const u = r() * 2 - 1, a = r() * TAU, h = Math.sqrt(1 - u * u), k = [h * Math.cos(a), u, h * Math.sin(a)], q = r() * TAU, t = Math.abs(k[1]) < 0.9 ? [k[2], 0, -k[0]] : [0, k[2], -k[1]], l = Math.hypot(...t), e = t.map((v) => v / l), f = [k[1] * e[2] - k[2] * e[1], k[2] * e[0] - k[0] * e[2], k[0] * e[1] - k[1] * e[0]], g = 0.62 * 1.42 ** i, m = Math.sqrt(2 / 6) * (1.25 - 0.09 * i); out.push({ k: k.map((v) => v * g), a: e.map((v, j) => (v * Math.cos(q) + f[j] * Math.sin(q)) * m), w: 0.55 * Math.sqrt(g) * (i & 1 ? -1 : 1), p: r() * TAU }); } return out; })();
const FLAT = new Float32Array(WAVES.flatMap((W) => [...W.k, ...W.a, W.w, W.p])), COS = Float32Array.from({ length: 4096 }, (_, i) => Math.cos(i / 4096 * TAU)), TURN = 4096 / TAU;      // (the same numbers in one row, and a cosine looked up: this is asked for every speck at every step)
export function swirl(out, x, y, z, t, wave, much) { let a = 0, b = 0, c = 0; const q = t * Math.sqrt(wave) * 1.6; for (let i = 0; i < 48; i += 8) { const s = COS[(((FLAT[i] * x + FLAT[i + 1] * y + FLAT[i + 2] * z) * wave + FLAT[i + 6] * q + FLAT[i + 7]) * TURN) & 4095]; a += FLAT[i + 3] * s; b += FLAT[i + 4] * s; c += FLAT[i + 5] * s; } out[0] = a * much; out[1] = b * much; out[2] = c * much; return out; }
export const gust = (x, z, t) => 1 + 0.42 * Math.sin(t * 0.6 + x * 0.07 + z * 0.05) + 0.2 * Math.sin(t * 1.7 + x * 0.31 - z * 0.23);

export const CARD = 16, MESH = 12;      // numbers to a card and to a small mesh, as they are handed to the graphics card
const turned = (q, x, y, z, out) => { if (!q) { out[0] = x; out[1] = y; out[2] = z; return; } const ix = q[3] * x + q[1] * z - q[2] * y, iy = q[3] * y + q[2] * x - q[0] * z, iz = q[3] * z + q[0] * y - q[1] * x, iw = -q[0] * x - q[1] * y - q[2] * z; out[0] = ix * q[3] - iw * q[0] - iy * q[2] + iz * q[1]; out[1] = iy * q[3] - iw * q[1] - iz * q[0] + ix * q[2]; out[2] = iz * q[3] - iw * q[2] - ix * q[1] + iy * q[0]; };
const fadeAt = (P, a) => { const i = P[N.fadeIn], o = P[N.fadeOut]; let f = 1; if (i > 0 && a < i) { const t = a / i; f *= t * t * (3 - 2 * t); } if (o > 0 && a > 1 - o) { const t = Math.max(0, (1 - a) / o); f *= t * t * (3 - 2 * t); } return f; };
const three = (a, b, c, t) => (t < 0.5 ? a + (b - a) * t * 2 : b + (c - b) * (t * 2 - 1));

const NEW = 4194304;      // (marks a speck that has not yet asked for the swirl round it: a number that a short float holds exactly)
export function createPool(C, o = {}) {
  const P = C.P, most = Math.max(1, Math.min(C.most, o.most ?? C.most) | 0), seed = (o.seed ?? 1) >>> 0, pos = new Float32Array(most * 3), vel = new Float32Array(most * 3), age = new Float32Array(most), life = new Float32Array(most), lie = new Float32Array(most), sun = new Float32Array(most).fill(1), num = new Uint32Array(most), own = new Float32Array(most * 8), tight = P[N.soft] > 0.05 && !C.mesh ? new Float32Array(most).fill(9) : new Float32Array(0), stirs = new Float32Array(P[N.swirl] ? most * 3 : 0), look = P[N.look], air = P[N.from] === F_AIR;      // own: what is chance about a speck, thrown once when it is born: how big, its tone and warmth, its phase, how it turns, which picture, how fast and which way it glides
  const S = { C, P, most, pos, vel, age, life, lie, sun, num, next: 0, slot: 0, alive: 0, clock: 0, since: 0, owed: 0, cycles: 0, rays: 0, beat: 0, felt: 0, mesh: C.mesh, seed };
  const [cell0, cells] = cellOf(look), v3 = [0, 0, 0], w3 = [0, 0, 0], u3 = [0, 0, 0]; life.fill(-1);
  const d = (n, k) => dice(n, k, seed);

  // a speck is born into place i, with number n. low: for weather that has been falling a while: anywhere in the air, not only at the top of it
  function birth(i, n, E, env, low = false) {
    const k = E.k ?? 1, q = E.q || null, from = P[N.from], sx = P[N.sx] * k, sy = P[N.sy] * k, sz = P[N.sz] * k, a = d(n, D.a), b = d(n, D.b), c = d(n, D.c), root = Math.sqrt(k); let x = 0, y = 0, z = 0, nx = 0, ny = 0, nz = 0, skin = false;
    switch (from) {
      case 1: x = (a - 0.5) * sx; break;
      case 2: x = Math.sin(a * TAU) * sx / 2; z = Math.cos(a * TAU) * sz / 2; y = (b - 0.5) * sy; break;
      case 3: { const r = Math.sqrt(b); x = Math.sin(a * TAU) * r * sx / 2; z = Math.cos(a * TAU) * r * sz / 2; y = (c - 0.5) * sy; break; }
      case 4: case F_GROUND: x = (a - 0.5) * sx; y = from === 4 ? (b - 0.5) * sy : 0; z = (c - 0.5) * sz; break;
      case 5: { const u = b * 2 - 1, r = Math.cbrt(c), h = Math.sqrt(1 - u * u); x = Math.sin(a * TAU) * h * r * sx / 2; y = u * r * sy / 2; z = Math.cos(a * TAU) * h * r * sz / 2; break; }
      case F_SKIN: if (E.skin?.length) { const m = Math.min(E.skin.length / 6 - 1, Math.floor(a * E.skin.length / 6)) * 6; x = E.skin[m]; y = E.skin[m + 1]; z = E.skin[m + 2]; nx = E.skin[m + 3]; ny = E.skin[m + 4]; nz = E.skin[m + 5]; skin = true; } break;
    }
    // the way it is sent: within a cone round `way` (or round the way the skin faces there)
    let wx = P[N.wx], wy = P[N.wy], wz = P[N.wz]; if (skin) { wx = nx; wy = ny; wz = nz; } const cc = 1 - d(n, D.cone) * (1 - Math.cos(P[N.cone])), cs = Math.sqrt(Math.max(0, 1 - cc * cc)), f = d(n, D.round) * TAU, ty = Math.abs(wy) < 0.9; let ex = ty ? wz : 0, ey = ty ? 0 : wz, ez = ty ? -wx : -wy; { const l = Math.hypot(ex, ey, ez) || 1; ex /= l; ey /= l; ez /= l; } const gx = wy * ez - wz * ey, gy = wz * ex - wx * ez, gz = wx * ey - wy * ex, ca = Math.cos(f) * cs, sa = Math.sin(f) * cs, sp = (P[N.speed0] + (P[N.speed1] - P[N.speed0]) * d(n, D.speed)) * root;
    let vx = (wx * cc + ex * ca + gx * sa) * sp, vy = (wy * cc + ey * ca + gy * sa) * sp, vz = (wz * cc + ez * ca + gz * sa) * sp; const out = P[N.out] * root; if (out) { let r = Math.hypot(x, z), ox, oz; if (r > 1e-4) { ox = x / r; oz = z / r; } else { ox = Math.sin(f); oz = Math.cos(f); } vx += ox * out; vz += oz * out; }
    const j = i * 3; if (from === F_AIR) { const top = env.floor + sy; x = env.eye[0] + (a - 0.5) * sx; z = env.eye[2] + (c - 0.5) * sz; y = low ? env.floor + b * sy : top - b * sy * 0.08; pos[j] = x; pos[j + 1] = y; pos[j + 2] = z; }
    else { turned(q, x + P[N.ax] * k, y + P[N.ay] * k, z + P[N.az] * k, v3); pos[j] = E.at[0] + v3[0]; pos[j + 1] = E.at[1] + v3[1]; pos[j + 2] = E.at[2] + v3[2]; if (from === F_GROUND) pos[j + 1] = Math.max(env.heightAt(pos[j], pos[j + 2]), env.waterAt(pos[j], pos[j + 2])) + P[N.ay] * k; if (!skin || !E.skinWorld) { turned(q, vx, vy, vz, v3); vx = v3[0]; vy = v3[1]; vz = v3[2]; } }
    const V = E.vel; vel[j] = vx + (V ? V[0] : 0); vel[j + 1] = vy + (V ? V[1] : 0); vel[j + 2] = vz + (V ? V[2] : 0); age[i] = 0; life[i] = P[N.life0] + (P[N.life1] - P[N.life0]) * d(n, D.life); lie[i] = -1; num[i] = n; sun[i] = E.sun ?? 1;
    const o = i * 8, spin = d(n, D.spin); own[o] = P[N.big0] + (P[N.big1] - P[N.big0]) * d(n, D.big); own[o + 1] = 1 + (d(n, D.tone) - 0.5) * P[N.vary] * 1.6; own[o + 2] = (d(n, D.hue) - 0.5) * P[N.vary] * 0.5; own[o + 3] = d(n, D.phase); own[o + 4] = (d(n, D.turn) < 0.5 ? -1 : 1) * (P[N.turn0] + (P[N.turn1] - P[N.turn0]) * spin); own[o + 5] = d(n, D.cell); own[o + 6] = 3.4 + 2.6 * spin; own[o + 7] = f; if (stirs.length) stirs[i * 3] = NEW; if (tight.length) tight[i] = E.room ?? 9;
  }
  S.throw = (n, E, env) => { for (let i = 0; i < n; i++) { birth(S.slot, S.next++, E, env); S.slot = (S.slot + 1) % most; } };

  // one step of one speck
  function move(i, dt, E, env, t) {
    const j = i * 3, k = E.k ?? 1; let x = pos[j], y = pos[j + 1], z = pos[j + 2];
    if (lie[i] >= 0) {      // it has come down: it lies there a while (and on water it rides, and drifts a little)
      lie[i] += dt; if (lie[i] >= P[N.rest]) { life[i] = -1; return; } const L = env.waterAt(x, z); if (L > -1e8 && L >= y - 0.05) { const g = gust(x, z, t) * 0.05 * P[N.wind]; pos[j] = x + env.wind[0] * g * dt; pos[j + 2] = z + env.wind[1] * g * dt; pos[j + 1] = L + 0.004; } return;
    }
    age[i] += dt; if (!air && age[i] >= life[i]) { life[i] = -1; return; }
    let vx = vel[j], vy = vel[j + 1], vz = vel[j + 2]; const h = P[N.drag], g = -env.gravity * P[N.gravity]; let ax = 0, ay = g, az = 0;
    if (P[N.pull]) { ax += (E.at[0] + P[N.ax] * k - x) * P[N.pull]; ay += (E.at[1] + P[N.ay] * k - y) * P[N.pull]; az += (E.at[2] + P[N.az] * k - z) * P[N.pull]; }
    let bx = 0, by = 0, bz = 0; if (P[N.wind]) { const q = gust(x, z, t) * P[N.wind]; bx = env.wind[0] * q; bz = env.wind[1] * q; } if (P[N.swirl]) { const s = i * 3; if (((i + S.beat) & 1) === 0 || stirs[s] === NEW) { swirl(u3, x, y, z, t, P[N.wave] / k, P[N.swirl] * Math.sqrt(k)); stirs[s] = u3[0]; stirs[s + 1] = u3[1]; stirs[s + 2] = u3[2]; } bx += stirs[s]; by += stirs[s + 1]; bz += stirs[s + 2]; }      // (each speck asks for the swirl round it at every other step)
    if (P[N.flutter]) { const o = i * 8, a = own[o + 7], s = Math.sin(age[i] * own[o + 6] + own[o + 3] * TAU) * P[N.flutter]; bx += Math.sin(a) * s * 0.75; bz += Math.cos(a) * s * 0.75; by += (Math.abs(s) - 0.5 * P[N.flutter]) * 0.42; }
    if (h > 1e-3) { const e = Math.exp(-h * dt), m = (1 - e) / h, tx = bx + ax / h, ty = by + ay / h, tz = bz + az / h; x += tx * dt + (vx - tx) * m; y += ty * dt + (vy - ty) * m; z += tz * dt + (vz - tz) * m; vx = tx + (vx - tx) * e; vy = ty + (vy - ty) * e; vz = tz + (vz - tz) * e; }
    else { x += vx * dt + ax * dt * dt / 2; y += vy * dt + ay * dt * dt / 2; z += vz * dt + az * dt * dt / 2; vx += ax * dt; vy += ay * dt; vz += az * dt; }
    if (air) { const sx = P[N.sx] * k, sz = P[N.sz] * k; x -= Math.round((x - env.eye[0]) / sx) * sx; z -= Math.round((z - env.eye[2]) / sz) * sz; }      // (weather goes with the eye: what leaves the box on one side comes in on the other)
    if (P[N.water] || P[N.rings]) { const L = env.waterAt(x, z); if (L > -1e8 && y <= L && pos[j + 1] > L - 0.4) { if (P[N.rings]) env.ring?.(x, z, P[N.rings]); if (P[N.water] === W_ENDS) { life[i] = -1; return; } if (P[N.water] === W_FLOATS) { pos[j] = x; pos[j + 1] = L + 0.004; pos[j + 2] = z; vel[j] = vel[j + 1] = vel[j + 2] = 0; lie[i] = 0; return; } } }
    if (P[N.meets]) { const G = env.heightAt(x, z), r = P[N.meets] === M_BOUNCE ? P[N.big0] * 0.3 * k : 0.002; if (y < G + r) { if (P[N.meets] === M_ENDS || (P[N.meets] === M_SETTLE && env.edge?.(x, z))) { life[i] = -1; return; } y = G + r; if (P[N.meets] === M_SETTLE || (Math.abs(vy) < 0.35 && vx * vx + vz * vz < 0.05)) { pos[j] = x; pos[j + 1] = y; pos[j + 2] = z; vel[j] = vel[j + 1] = vel[j + 2] = 0; if (P[N.meets] === M_SETTLE) lie[i] = 0; return; } vy = Math.abs(vy) * P[N.bounce]; vx *= 0.55 + 0.45 * P[N.bounce]; vz *= 0.55 + 0.45 * P[N.bounce]; } }
    else if (air && y < env.floor - 2) { life[i] = -1; return; }
    pos[j] = x; pos[j + 1] = y; pos[j + 2] = z; vel[j] = vx; vel[j + 1] = vy; vel[j + 2] = vz;
  }

  S.step = (dt, E, env) => {
    S.clock += dt; S.beat++; const t = env.time ?? S.clock, amount = E.amount ?? 1;
    if (air) { const want = E.on === false ? 0 : Math.min(most, Math.round(C.most * amount * (o.share ?? 1))); if (!S.since) { S.since = 1; for (let i = 0; i < want; i++) birth(i, S.next++, E, env, true); } for (let i = 0; i < most; i++) { if (life[i] >= 0) move(i, dt, E, env, t); else if (i < want) birth(i, S.next++, E, env); } S.count(); return; }
    if (E.on !== false) {
      if (C.burst && (S.cycles === 0 || (C.every > 0 && S.clock >= S.cycles * C.every))) { if (!E.waits) { S.cycles++; S.throw(Math.round(C.burst * Math.min(1, (o.share ?? 1) * 1.5) * Math.min(4, amount)), E, env); } }
      S.owed += C.rate * amount * (o.share ?? 1) * dt; const n = Math.min(most, Math.floor(S.owed)); S.owed -= Math.floor(S.owed); if (n > 0) S.throw(n, E, env);
    }
    for (let i = 0; i < most; i++) if (life[i] >= 0) move(i, dt, E, env, t);
    S.count();
  };
  S.count = () => { let n = 0; for (let i = 0; i < most; i++) if (life[i] >= 0) n++; return (S.alive = n); };
  // as it is once it has been going for a while: so that a chimney is smoking when the world is opened
  S.warm = (E, env) => { if (air || !(C.rate > 0)) return; const secs = Math.min(12, C.lasts), step = 1 / 20, t0 = env.time || 0; for (let s = secs; s > 0; s -= step) S.step(step, E, { ...env, time: t0 - s }); };
  S.clear = () => { life.fill(-1); S.alive = 0; S.owed = 0; };
  // is the sun on them? A few specks are asked about at a time, and each keeps its answer for a while; it goes over from one to the other gently
  S.shine = (env, n) => { if (!env.sunlit) return; for (let q = 0, tries = 0; q < n && tries < most; tries++) { const i = S.rays = (S.rays + 1) % most; if (life[i] < 0) continue; q++; const j = i * 3; sun[i] += (env.sunlit(pos[j], pos[j + 1], pos[j + 2]) - sun[i]) * 0.6; } };

  // how much room is there? The distance to the nearest solid thing, asked for a few at a time (and between, taken from how they move): for a phone, which cannot
  // look at the depth of the picture. A card is then drawn no larger than the room it has, and so never cuts into a wall or a floor.
  S.feel = (e, n) => { for (let q = 0, tries = 0; q < n && tries < most; tries++) { const i = S.felt = (S.felt + 1) % most; if (life[i] < 0) continue; q++; const j = i * 3, r = e.room(pos[j], pos[j + 1], pos[j + 2]); tight[i] = tight[i] >= 9 ? r : tight[i] + (r - tight[i]) * 0.5; } };

  // ---- as they are drawn. A card: where, how big; the way it is drawn out and its turn; its colour and cover; which picture, its age, how much of it is light, how lit
  S.write = (out, at, E, env) => (S.mesh ? meshes(out, at, E) : cards(out, at, E, env));
  function cards(A, at, E, env) {
    let o = at * CARD; const k = E.k ?? 1, glow = P[N.glow], ghosts = P[N.trail] > 0 ? 5 : 0, h = P[N.drag], room = Math.floor(A.length / CARD), tint = E.tint;
    for (let i = 0; i < most; i++) {
      if (life[i] < 0) continue; const j = i * 3, w = i * 8, down = lie[i] >= 0, a = air ? Math.min(0.5, age[i] / Math.max(0.01, life[i])) : Math.min(1, age[i] / life[i]); let f = air ? Math.min(1, age[i] * 3) : fadeAt(P, a); if (down) f *= Math.min(1, (P[N.rest] - lie[i]) / Math.max(0.2, P[N.rest] * 0.35)); if (P[N.blink]) { const b = (age[i] * P[N.blink] + own[w + 3]) % 1; f *= b < 0.08 ? b / 0.08 : b < 0.45 ? ((0.45 - b) / 0.37) ** 1.6 : 0; } if (P[N.beam]) f *= sun[i]; if (f < 0.003) continue;
      const big = own[w] * three(P[N.grow0], P[N.grow1], P[N.grow2], a) * k, wide = tight.length && tight[i] < 9 ? Math.min(big, Math.max(big * 0.18, tight[i] * 2.1)) : big, tone = own[w + 1], warm = own[w + 2], r = three(P[N.r0], P[N.r1], P[N.r2], a) * tone * (1 + warm) * (tint ? tint[0] : 1), g = three(P[N.g0], P[N.g1], P[N.g2], a) * tone * (tint ? tint[1] : 1), b = three(P[N.b0], P[N.b1], P[N.b2], a) * tone * (1 - warm) * (tint ? tint[2] : 1);
      const vx = vel[j], vy = vel[j + 1], vz = vel[j + 2], turn = own[w + 4] * age[i] + (P[N.turn1] || look < 2 ? own[w + 3] * TAU : 0), pack = Math.floor(P[N.soft] * k * 64) + (P[N.lit] > 0 ? 0.5 + 0.49 * sun[i] * P[N.lit] : 0), add = glow > 0 ? Math.min(1, 0.55 + glow * 0.1) : 0, power = glow > 0 ? glow : 1;
      for (let q = 0; q <= ghosts; q++) {
        if (o / CARD >= room) return o / CARD - at; let x = pos[j], y = pos[j + 1], z = pos[j + 2], sx = vx, sy = vy, sz = vz, small = 1, pale = 1;
        if (q) {      // a trail is where it was a moment ago, worked out backwards from how it goes now
          const T = P[N.trail] * q / ghosts; if (T >= age[i]) break; const G = -env.gravity * P[N.gravity]; small = 1 - 0.14 * q; pale = 1 - q / (ghosts + 0.6); if (h > 1e-3) { const e = Math.exp(h * T), m = (e - 1) / h, ty = G / h; x -= vx * m; y -= ty * T + (vy - ty) * m; z -= vz * m; sx = vx * e; sy = ty + (vy - ty) * e; sz = vz * e; } else { x -= vx * T; y -= vy * T - G * T * T / 2; z -= vz * T; sy = vy - G * T; }
        }
        A[o] = x; A[o + 1] = y; A[o + 2] = z; A[o + 3] = wide * small; const s = down ? 0 : P[N.stretch]; A[o + 4] = sx * s; A[o + 5] = sy * s + (P[N.tall] > 1.001 || P[N.tall] < 0.999 ? wide * small * (P[N.tall] - 1) + 1e-3 : 0); A[o + 6] = sz * s; A[o + 7] = turn; A[o + 8] = r * power; A[o + 9] = g * power; A[o + 10] = b * power; A[o + 11] = Math.min(1, P[N.cover] * f * pale); A[o + 12] = cell0 + Math.floor(own[w + 5] * cells); A[o + 13] = a * P[N.wear]; A[o + 14] = add; A[o + 15] = pack; o += CARD;
      }
    }
    return o / CARD - at;
  }
  // a small mesh: where, how big; its turn as four numbers; its colour, and whether the sun is on it
  function meshes(A, at, E) {
    let o = at * MESH; const k = E.k ?? 1, room = Math.floor(A.length / MESH), tint = E.tint;
    for (let i = 0; i < most; i++) {
      if (life[i] < 0) continue; if (o / MESH >= room) break; const j = i * 3, w = i * 8, n = num[i], down = lie[i], a = air ? Math.min(0.5, age[i] / Math.max(0.01, life[i])) : Math.min(1, age[i] / life[i]); let f = air ? Math.min(1, age[i] * 2) : fadeAt(P, a); if (down >= 0) f = Math.min(1, (P[N.rest] - down) / Math.max(0.2, P[N.rest] * 0.2));
      if (f < 0.01) continue; const big = own[w] * three(P[N.grow0], P[N.grow1], P[N.grow2], a) * k * f, tone = own[w + 1], warm = own[w + 2];
      spun(w3, n, age[i], down); A[o] = pos[j]; A[o + 1] = pos[j + 1]; A[o + 2] = pos[j + 2]; A[o + 3] = big; A[o + 4] = Q[0]; A[o + 5] = Q[1]; A[o + 6] = Q[2]; A[o + 7] = Q[3]; A[o + 8] = three(P[N.r0], P[N.r1], P[N.r2], a) * tone * (1 + warm) * (tint ? tint[0] : 1); A[o + 9] = three(P[N.g0], P[N.g1], P[N.g2], a) * tone * (tint ? tint[1] : 1); A[o + 10] = three(P[N.b0], P[N.b1], P[N.b2], a) * tone * (1 - warm) * (tint ? tint[2] : 1); A[o + 11] = sun[i]; o += MESH;
    }
    return o / MESH - at;
  }
  // which way round it is: turning about an axis of its own, rocking as it glides; once down it lies as good as flat within a fifth of a second
  const Q = [0, 0, 0, 1]; function spun(_, n, t, down) {
    const yaw = d(n, D.phase) * TAU, rate = P[N.turn0] + (P[N.turn1] - P[N.turn0]) * d(n, D.spin), flat = down >= 0 ? Math.min(1, down * 5) : 0, w = 3.4 + 2.6 * d(n, D.spin), rock = Math.sin(t * w + d(n, D.phase) * TAU + 0.6) * Math.min(1.2, P[N.flutter] * 0.9), spin = (rate * t + d(n, D.turn) * TAU) * (1 - flat), tip = rock * (1 - flat) + flat * (d(n, D.cell) - 0.5) * 0.3, face = flat && d(n, D.cell) < 0.5 ? 1 : 0;
    const a = yaw / 2, b = (tip + spin) / 2, c = (0.4 * (d(n, D.hue) - 0.5) * (1 - flat)) / 2, sy = Math.sin(a), cy = Math.cos(a), sx = Math.sin(b), cx = Math.cos(b), sz = Math.sin(c), cz = Math.cos(c); void face;      // yaw, then about the glide's own cross axis, then a little lean
    Q[0] = cy * sx * cz + sy * cx * sz; Q[1] = sy * cx * cz - cy * sx * sz; Q[2] = cy * cx * sz - sy * sx * cz; Q[3] = cy * cx * cz + sy * sx * sz; return Q;
  }
  S.spun = spun; return S;
}
// the cells of the sheet (atlas.js) that a look is drawn from: [the first, how many]
export function cellOf(look) { return CELLS[LOOKS[look]] || [0, 1]; }

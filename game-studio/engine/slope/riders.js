// Whoever rides down a slope, as they are seen: on their board, throwing snow, leaving a track; the avalanche behind them; and the view of the one who is played. How the board goes is ride.js, what is
// counted play/slope.js; this only draws it. The scene makes one of these when play starts in a world with such riders (scene.js) and lets go of it when play ends.
//   const S = createSnowriders(E, G)      S.frame(dt)      S.view(dt, R, cam, hands)      S.dispose()
import { createStance } from '../surf/stance.js';
import { snowboardMesh, SNOW } from './board.js';
import { readRecipe } from './powder.js';
import { createBank } from './bank.js';
import { basis, cross, unit, dot, scale, sub, add } from '../animal/turns.js';
import { clamp, rng } from '../math.js';

const NOBODY = new Float32Array(24), lerp = (a, b, t) => a + (b - a) * t, off = (v, n) => unit(sub(v, scale(n, dot(v, n)))), RAD = Math.PI / 180, turnTo = (a, b) => { let d = (b - a) % 6.283185; if (d > 3.141593) d -= 6.283185; if (d < -3.141593) d += 6.283185; return d; };
const LOOKS = [{ color: [0.07, 0.30, 0.42], stripe: [0.96, 0.66, 0.16] }, { color: [0.55, 0.10, 0.09], stripe: [0.94, 0.90, 0.82] }, { color: [0.14, 0.15, 0.18], stripe: [0.42, 0.78, 0.70] }, { color: [0.90, 0.88, 0.82], stripe: [0.83, 0.28, 0.16] }];

export function createSnowriders(E, G) {
  const S = { list: [], calm: !!globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches }, rnd = rng(71), some = (a, b) => a + (b - a) * rnd(), recipes = readRecipe(), add1 = (r, o) => E.parts?.add?.(r, o) || null;
  // (S.add: also somebody from another page, a T with slope { at, was, state, speed, skid ... } and a walker to be drawn as: ../together/others.js)
  const put = (T, k) => {
    const c = T.c.snowboard || {}, look = LOOKS[k % LOOKS.length], H = T.walker, board = E.prop(snowboardMesh({ color: c.color || look.color, stripe: c.stripe || look.stripe })), D = { T, H, board, stance: null, snow: null, loose: null, owed: 0 }; board.castShadow = board.receiveShadow = true; S.list.push(D);
    H.drawSurf = (dt, body) => {
      const R = T.slope, a = E.alpha ?? 1, Z = R.at, Y = R.was; if (E.paused) dt = 0; body.carry?.(false); body.hidden = H.hidden || T.gone; board.visible = !body.hidden; if (body.hidden) { body.pose(null); return; } D.stance ||= createStance(body.rig);
      const v = Array.from(Z, (q, i) => (i === 11 || i === 12) && Math.abs(q - Y[i]) > 1.5 ? q : lerp(Y[i], q, a)); let pos = [v[0], v[1], v[2]], n0 = unit([v[6], v[7], v[8]]), f0 = off([v[3], v[4], v[5]], n0), own = null, yaw = null; const lean = v[9], low = v[10], spin = v[11], flip = v[12], hand = 1, air = R.state === 'air', thrown = R.state === 'lost' ? R.t : null;
      if (Math.abs(spin) > 1e-3 || Math.abs(flip) > 1e-3) { const side0 = cross(n0, f0), fs = unit(add(scale(f0, Math.cos(spin)), scale(side0, Math.sin(spin)))); f0 = fs; if (Math.abs(flip) > 1e-3) { const q = Math.cos(flip), s = Math.sin(flip), mid = add(pos, scale(n0, 0.85)), n2 = unit(add(scale(n0, q), scale(fs, -s))); f0 = unit(add(scale(fs, q), scale(n0, s))); n0 = n2; pos = add(mid, scale(n2, -0.85)); own = n2; yaw = Math.atan2(fs[0], fs[2]); } }
      // in a turn the board stands on its edge and they hang in over the snow
      const side = cross(n0, f0), n = unit(add(n0, scale(side, clamp(lean, -1, 1) * (air ? 0.15 : 0.62)))), f = off(f0, n), edge = Math.abs(lean) * (air ? 0 : 0.05); pos = add(pos, scale(n0, 0.02 + edge + (air || R.state === 'rail' || !E.softly?.on ? 0 : E.softly.deep * 0.8))); const g = unit(add(f, scale(side, lean * 0.6))), tall = T.e.p?.tall || 1;
      const at = D.stance.step(dt, { x: pos[0], y: pos[1], z: pos[2], f, n, hand, lean: lean * 0.8, low: clamp(0.25 + low * 0.75, 0, 1), prone: 0, sits: R.state === 'stand' ? 0 : 0, stroke: 0, still: R.speed < 0.3, thrown, tube: false, air, grab: air ? R.grab : 0, gk: R.gk, up: own, yaw, load: 1 + Math.abs(lean) * 0.6, weight: 0, look: g, tall, deck: SNOW.thick + 0.03, nose: 0, noseAt: 0.5, rope: 0 }); body.place(at.x, at.y, at.z, at.yaw); body.lit = null; body.pose(NOBODY, 0, D.stance);
      // the board: under them; or, when they have fallen, still on their feet, turned with them, for it is strapped on
      let q = basis(unit(cross(n, f)), n, f), p = pos; if (thrown != null) { const t = Math.min(1, thrown / 0.4), r = R.speed * 0.25 * Math.sin(thrown * 9) * Math.exp(-thrown), n3 = unit(add(scale(n, 1 - 0.55 * t), scale(side, 0.6 * t))), f3 = off(add(f, scale(side, r)), n3); q = basis(unit(cross(n3, f3)), n3, f3); p = add(pos, [0, 0.12 * t, 0]); }
      board.position.set(p[0], p[1], p[2]); board.quaternion.set(q[0], q[1], q[2], q[3]); if (dt > 0) snow(D, R, dt, pos, f, side);
    };
  };
  G.slope.riders.forEach(put); S.add = (T) => put(T, S.list.length); S.without = (T) => { const i = S.list.findIndex((D) => D.T === T); if (i < 0) return; const D = S.list[i]; S.list.splice(i, 1); E.unprop(D.board); T.walker.drawSurf = null; D.snow?.remove?.(); D.fine?.remove?.(); };
  // ---- the snow a board throws: off its edge in a turn or under the brake, in a sheet; a cloud when it lands; a little always
  function snow(D, R, dt, pos, f, side) {
    if (!D.snow && E.parts) { D.snow = add1(recipes.edge, { at: pos.slice(), amount: 1 }); D.fine = add1(recipes.cloud, { at: pos.slice(), amount: 1 }); } const on = R.state === 'ride' || R.state === 'lost', s = Math.sign(R.lean || 1), v = [R.vx, R.vy, R.vz]; if (!D.snow) return;
    const much = on ? clamp(R.skid * 1.1 + Math.abs(R.lean) * clamp((R.speed - 6) / 16, 0, 1) * 0.55 + clamp(R.speed / 30, 0, 1) * 0.12 + (R.state === 'lost' ? R.speed / 14 : 0), 0, 1.6) : 0; D.owed += dt * 150 * much * clamp(R.speed / 9, 0.15, 1.25); const landed = D.was === 'air' && R.state !== 'air'; D.was = R.state;
    const away = add(add(scale(v, 0.52), scale(side, -s * (2.2 + 2.6 * much))), [0, 1.3 + 2.1 * much, 0]), n = Math.floor(D.owed); if (n > 0) { D.owed -= n; D.snow.throw(n, { at: add(add(pos, scale(f, some(-0.5, 0.25))), scale(side, -s * 0.1)), vel: away }); if (rnd() < 0.5 * much) D.fine.throw(1 + Math.round(much), { at: pos.slice(), vel: scale(away, 0.55) }); }
    if (landed) { const k = clamp(R.low * 1.4, 0.3, 1.3); D.snow.throw(Math.round(34 * k), { at: pos.slice(), vel: add(scale(v, 0.45), [0, 2.2 * k, 0]) }); D.fine.throw(Math.round(10 * k), { at: pos.slice(), vel: add(scale(v, 0.4), [0, 1, 0]) }); S.bump = Math.max(S.bump || 0, 0.16 * k); }
  }
  // ---- the avalanche: for each part of its front a wall of cloud that boils up and is left behind, and lumps thrown before it
  const mark = { x: 0, y: 0, z: 0, nx: 0, ny: 1, nz: 0, skid: 0, contact: false, lift: 0.05, on: { groove: true, sun: [0, 0] } };
  S.frame = (dt) => {
    // the line each of them draws down the mountain (render/skids.js); close by, the snow itself gives way under it (render/softly.js)
    { const d = E.three?.U?.sunDir?.value; if (d) { const l = Math.hypot(d.x, d.z) || 1; mark.on.sun[0] = d.x / l; mark.on.sun[1] = d.z / l; } } for (const D of S.list) { const R = D.T.slope; mark.x = R.x; mark.y = R.y; mark.z = R.z; mark.nx = R.n[0]; mark.ny = R.n[1]; mark.nz = R.n[2]; mark.skid = R.skid; mark.contact = !D.T.gone && (R.state === 'ride' || R.state === 'lost') && R.speed > 0.3; mark.lift = 0.02 + 0.3 * (E.softly?.on ? E.softly.deep : 0); E.skids?.mark('board' + D.T.id, mark, 0.34 + 0.4 * Math.min(1, R.skid)); }
    for (const A of G.slope.slides) { if (A.state === 'waits') continue; A.bank ||= createBank(E, A); A.bank.step(E.heightAt); A.seen ||= A.lobes.map((l) => ({ cloud: add1(recipes.wall, { at: [l.x, l.y, l.z], amount: 1 }), plume: add1(recipes.plume, { at: [l.x, l.y, l.z], amount: 1 }), lumps: add1(recipes.lumps, { at: [l.x, l.y, l.z], amount: 1 }), owed3: rnd(), owed: rnd(), owed2: rnd() })); if (E.paused || dt <= 0) continue;
      A.lobes.forEach((l, i) => { const V = A.seen[i]; if (!V.cloud) return; const fx = Math.sin(A.yaw), fz = Math.cos(A.yaw), k = clamp(l.fast / 14, 0, 1.3); V.owed += dt * 12 * k; V.owed2 += dt * 16 * k; V.owed3 += dt * 5 * k; while (V.owed3 >= 1) { V.owed3--; const w = some(-7, 7), b = some(6, 22); V.plume.throw(1, { at: [l.x + fz * w - fx * b, l.y + some(5, 11) + b * 0.3, l.z - fx * w - fz * b], vel: [fx * l.fast * 0.45, some(1.5, 5), fz * l.fast * 0.45], k: 0.6 + 0.5 * l.big }); } while (V.owed >= 1) { V.owed--; const w = some(-6, 6), b = some(-5, 5); V.cloud.throw(1, { at: [l.x + fz * w - fx * b, l.y + some(1.5, 4.5) + b * 0.25, l.z - fx * w - fz * b], vel: [fx * l.fast * 0.8 + some(-1, 1), some(1, 4), fz * l.fast * 0.8 + some(-1, 1)], k: 0.7 + 0.6 * l.big }); } while (V.owed2 >= 1) { V.owed2--; const w = some(-5, 5); V.lumps.throw(2, { at: [l.x + fz * w, l.y + 0.6, l.z - fx * w], vel: [fx * l.fast * some(0.8, 1.25), some(2, 6), fz * l.fast * some(0.8, 1.25)] }); } }); }
  };
  // ---- the view: from behind and above, along the way they go and not the way they point; further off the faster, and looking further ahead. It goes up with them, and shakes when the snow is close
  const V = { yaw: 0, d: 6, h: 2, x: 0, y: 0, z: 0, known: false, turn: 0, pitch: 0, idle: 9, far: 1, over: 0, fov: 58, t: 0 };
  S.view = (dt, R, cam, h) => {
    if (E.paused) dt = 0; const a = E.alpha ?? 1, x = lerp(R.was[0], R.at[0], a), y = lerp(R.was[1], R.at[1], a), z = lerp(R.was[2], R.at[2], a), v = Math.hypot(R.vx, R.vz), air = R.state === 'air', going = v > 2 ? Math.atan2(R.vx, R.vz) : R.yaw; V.t += dt;
    if (!V.known || Math.hypot(x - V.x, z - V.z) > 30) { V.known = true; V.yaw = going; V.x = x; V.y = y; V.z = z; } V.x = x; V.z = z; V.y += (y - V.y) * (1 - Math.exp(-dt * (air ? 7 : 14))); V.yaw += turnTo(V.yaw, going) * (1 - Math.exp(-dt * (R.state === 'lost' ? 0.7 : 3.1))); const fast = clamp(v / 26, 0, 1.2), near = h.tall ? 1.22 : 1, high = clamp(R.top && air ? y - R.height(x, z) : 0, 0, 7), e = 1 - Math.exp(-dt * 3);
    V.d += ((4.3 + 1.9 * fast + 0.35 * high) * near - V.d) * e; V.h += ((1.75 + 0.35 * fast + 0.28 * high) - V.h) * e; V.fov += ((h.tall ? 66 : 56) + 13 * fast - V.fov) * e;
    if (h.dx || h.dy || h.turn) { V.turn = clamp(V.turn - h.dx * 0.005 - h.turn * dt * 1.7, -3, 3); V.pitch = clamp(V.pitch + h.dy * 0.004, -0.25, 0.9); V.idle = 0; } else if ((V.idle += dt) > 1.2) { const k = Math.exp(-dt * 2.4); V.turn *= k; V.pitch *= k; } V.far = clamp(V.far * (h.zoom || 1), 0.65, 2);
    // (as the mountain lets go the picture turns round to it for a moment, while time runs slow: after that it is only heard)
    { const s0 = G.slope.glance; V.look = (V.look || 0) + ((s0 != null && G.time - s0 < 0.78 && !S.calm ? 1 : 0) - (V.look || 0)) * (1 - Math.exp(-dt * 13)); if (V.look < 0.002) V.look = 0; }
    // (the slope falls away in front of them: the picture looks down along it)
    const round = V.turn + Math.PI * V.look, w = V.yaw + round, sn = Math.sin(w), cs = Math.cos(w), d = V.d * V.far, ahead = 5 + 5 * fast, drop = clamp(R.height(x + Math.sin(V.yaw) * ahead, z + Math.cos(V.yaw) * ahead) - R.height(x, z), -6, 2), tx = x + Math.sin(V.yaw) * ahead * Math.cos(round) * 0.55, tz = z + Math.cos(V.yaw) * ahead * Math.cos(round) * 0.55, ty = V.y + 1.0 + drop * 0.42 * Math.cos(round) + 2.2 * V.look; S.drop = lerp(S.drop ?? ty - V.y, ty - V.y, 1 - Math.exp(-dt * 4));
    const ex = x - sn * d, ez = z - cs * d; let ey = V.y + V.h + V.pitch * d; const least = Math.max(E.heightAt(ex, ez), R.height(ex, ez)) + 0.8, lift = Math.max(0, least - ey); V.over = lerp(V.over, lift, Math.min(1, dt * (lift > V.over ? 14 : 2))); ey = Math.max(ey + V.over, least);
    const near2 = G.slope.behind != null ? clamp(1 - G.slope.behind / 45, 0, 1) : 0; S.bump = (S.bump || 0) * Math.exp(-dt * 7); const shake = near2 * 0.055 + S.bump, q = (k) => Math.sin(V.t * k) * Math.sin(V.t * k * 0.37 + k), ax = tx + q(31) * shake, ay = V.y + S.drop + q(37) * shake - S.bump * 0.5, az = tz + q(29) * shake;
    const dx = ex - ax, dy = ey - ay, dz = ez - az, l = Math.hypot(dx, dy, dz) || 1; cam.tx = ax; cam.ty = ay; cam.tz = az; cam.dist = l; cam.yaw = Math.atan2(dx, dz); cam.pitch = Math.asin(clamp(dy / l, -1, 1)); cam.fov = V.fov * RAD;
  };
  S.dispose = () => { for (const D of S.list) { E.unprop(D.board); D.H.drawSurf = null; D.snow?.remove?.(); D.fine?.remove?.(); } for (const A of G.slope.slides) { A.seen?.forEach((v) => { v.cloud?.remove?.(); v.plume?.remove?.(); v.lumps?.remove?.(); }); A.seen = null; A.bank?.dispose(); A.bank = null; } S.list = []; };
  return S;
}

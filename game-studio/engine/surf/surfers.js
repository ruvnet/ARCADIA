// Whoever surfs, as they are seen: on their boards, throwing water, leaving a wake, thrown over and washed about; and the view of the one who is played. How the board goes is ride.js, what is counted
// play/surf.js; this only draws it. The scene makes one of these when play starts in a world with surfers (scene.js) and lets go of it when play ends.
//
//   const S = createSurfers(E, G)      G: the game      S.view(dt, R, cam, hands)      S.dispose()
import { createStance } from './stance.js';
import { createSurfView } from './view.js';
import { createFilm } from './film.js';
import { createLifeView } from './lifeview.js';
import { createSkiView } from './skiview.js';
import { createJetView, seatOnSki } from './jetview.js';
import { boardMesh, BOARDS, LOOKS } from './boards.js';
import { CELL } from './spray.js';
import { basis, cross, unit, dot, scale, sub, add, mul } from '../animal/turns.js';
import { clamp, rng } from '../math.js';

const NOBODY = new Float32Array(24), lerp = (a, b, t) => a + (b - a) * t, off = (v, n) => unit(sub(v, scale(n, dot(v, n))));

// While a world is being edited, whoever surfs and has been put into the water sits there on their board and rises and falls with it, as they will when play begins.     F: a figure (figure/figures.js), c: the behaviour
export function seat(E, F, c = {}) {
  const draw = F.draw, destroy = F.destroy, ski = c.rides === 'ski' ? {} : null; let board = null, stance = null, P = {}; F.draw = (dt) => {
    const T = E.terrain, wet = !!E.sea && !!T && T.water != null && T.water - T.heightAt(F.x, F.z) > 0.85; if (board) board.visible = wet && !F.hidden; if (ski?.hull) ski.hull.visible = wet && !F.hidden; if (!wet || F.hidden) { draw(dt); return; }
    if (ski) { P = E.sea.waves.at(F.x, F.z, E.sea.now(), P); seatOnSki(E, F, c, ski, P, E.paused ? 0 : dt); return; }
    const kind = BOARDS[c.board] ? c.board : 'short'; if (!board) { board = E.prop(boardMesh({ board: kind, color: c.color || LOOKS[0].color, stripe: c.stripe || LOOKS[0].stripe })); board.castShadow = board.receiveShadow = true; board.visible = true; stance = createStance(F.body3.rig); } P = E.sea.waves.at(F.x, F.z, E.sea.now(), P);
    const n = unit([P.n[0] * 0.75, P.n[1], P.n[2] * 0.75]), f = off([Math.sin(F.yaw), 0, Math.cos(F.yaw)], n), q = basis(unit(cross(n, f)), n, f), at = stance.step(E.paused ? 0 : dt, { x: F.x, y: P.y, z: F.z, f, n, hand: 1, lean: 0, low: 0, prone: 0, sits: 1, stroke: 0, still: true, thrown: null, load: 1, weight: 0, look: [f[0] + 0.25, 0.02, f[2]], tall: 1, deck: BOARDS[kind].thick });
    board.position.set(F.x, P.y, F.z); board.quaternion.set(q[0], q[1], q[2], q[3]); F.body3.hidden = false; F.body3.carry?.(false); F.body3.place(at.x, at.y, at.z, at.yaw); F.body3.pose(NOBODY, 0, stance); };
  F.destroy = () => { if (board) E.unprop(board); if (ski) { ski.gone = true; if (ski.hull) E.unprop(ski.hull); } destroy(); }; return F;
}

export function createSurfers(E, G) {
  const W = E.sea.waves, S = { list: [], cam: null }, R0 = rng(97), some = (a, b) => a + (b - a) * R0(); S.cam = createSurfView(E, W); S.life = G.surf.life ? createLifeView(E, G.surf.life) : null;
  // (whoever is towed has a ski, from when they are first in the water)
  const skis = new Set(), skiOf = (T) => { const c = T.c.surf || {}, look = LOOKS[G.surf.riders.indexOf(T) % LOOKS.length]; skis.add(T.surf.ski); return { K: T.surf.ski, R: T.surf, color: [0.94, 0.93, 0.89], stripe: c.stripe || look.stripe }; };
  S.frame = (dt) => { S.life?.frame(dt); for (const T of G.surf.riders) if (T.surf?.ski && !skis.has(T.surf.ski)) { const o = skiOf(T); if (S.ski) S.ski.add(o); else S.ski = createSkiView(E, [o]); } S.ski?.frame(S.film?.on ? S.film.dt : E.paused ? 0 : dt); };      // (once a picture, whoever is looked at: scene.js)
  G.surf.riders.forEach((T, k) => {
    if (T.c.surf?.rides === 'ski') { const J = createJetView(E, T, LOOKS[k % LOOKS.length]); T.walker.drawSurf = J.draw; S.list.push({ T, H: T.walker, jet: J }); return; }      // (on a ski of their own: jetview.js)
    const H = T.walker, c = T.c.surf || {}, look = LOOKS[k % LOOKS.length], own0 = T.surf?.board || (T === G.player && !T.auto && G.surf.mine?.board) || c.board, kind = BOARDS[own0] ? own0 : BOARDS[c.board] ? c.board : 'short', board = E.prop(boardMesh({ board: kind, color: c.color || look.color, stripe: c.stripe || look.stripe })), D = { T, H, board, stance: null, sprays: 0, strokes: 0, loose: null, q: [0, 0, 0, 1] }; board.castShadow = board.receiveShadow = true; board.name = 'surfboard'; S.list.push(D);
    H.drawSurf = (dt, body) => {
      const R = T.surf, a = E.alpha ?? 1, Z = R?.at, Y = R?.was; if (!R || !Z) { board.visible = false; return; } body.carry?.(false); body.hidden = H.hidden || T.gone; board.visible = !body.hidden; if (body.hidden) { body.pose(null); return; } D.stance ||= createStance(body.rig); if (S.film?.on) dt = S.film.dt; else if (E.paused) dt = 0;
      const v = Z.map((q, i) => lerp(Y[i], q, a)), lean = v[9]; let pos = [v[0], v[1], v[2]], n0 = unit([v[6], v[7], v[8]]), f0 = off([v[3], v[4], v[5]], n0); const tall = T.e.p?.tall || 1, thrown = R.state === 'lost' ? R.t : null;
      // seen along the board, on which side is the wave? That side is the inside of a turn up its face, and they stand with their toes to it
      const b = (R.wave || {}).b || R.spot.b, ax = b.Sx * R.side, az = b.Sz * R.side, hand = -(az * b.Fx - ax * b.Fz) >= 0 ? 1 : -1, deck = BOARDS[kind].thick;
      // in the air they turn round, and over: the board with them, about the middle of whoever is on it. (What is turned is what is drawn: the board's own way, by which it will ride on, stays as it was)
      const spin = Math.abs(Z[14] - Y[14]) > 3 ? Z[14] : v[14], flip = Math.abs(Z[15] - Y[15]) > 3 ? Z[15] : v[15]; let own = null, yaw = null;
      if (Math.abs(spin) > 1e-3 || Math.abs(flip) > 1e-3) { const side0 = scale(cross(n0, f0), hand), fs = unit(add(scale(f0, Math.cos(spin)), scale(side0, Math.sin(spin)))); f0 = fs; if (Math.abs(flip) > 1e-3) { const c = Math.cos(flip), s2 = Math.sin(flip), mid = add(pos, scale(n0, 0.62)), n2 = unit(add(scale(n0, c), scale(fs, -s2))); f0 = unit(add(scale(fs, c), scale(n0, s2))); n0 = n2; pos = add(mid, scale(n2, -0.62)); own = n2; yaw = Math.atan2(fs[0], fs[2]); } }
      const side = scale(cross(n0, f0), hand), n = R.prone > 0.5 || R.sits > 0.5 ? n0 : unit(add(n0, scale(side, clamp(lean, -1, 1) * 0.72))), f = off(f0, n);
      const g = R.state === 'wait' ? (R.coming || R.ready ? [-b.Fx, 0.1, -b.Fz] : f) : unit(add(add(scale(f, 0.9), [b.Sx * R.side * 0.7, 0, b.Sz * R.side * 0.7]), scale(side, lean * 0.6 + (R.tube > 0 ? 0 : 0.12))));      // (they look where they are going; waiting, out to sea)
      const eyes = T === G.player && S.cam.eyes;      // (seen through their own eyes, in the tube: only the board is drawn of them. view.js)
      const at = D.stance.step(dt, { x: pos[0], y: pos[1], z: pos[2], f, n, hand, lean, low: v[10], prone: v[11], sits: v[12], stroke: v[13], still: R.state === 'wait' && R.speed < 0.3 && !R.ready, thrown, tube: R.under, air: R.state === 'air', grab: R.state === 'air' && !!R.gk, gk: R.gk, up: own, yaw, load: R.load, weight: R.weight, look: g, tall, deck, nose: R.fore || 0, noseAt: BOARDS[kind].length / 2 - 0.3, rope: (D.rope = (D.rope || 0) + ((R.state === 'tow' ? 1 : 0) - (D.rope || 0)) * Math.min(1, dt * 8)) }); body.place(at.x, at.y, at.z, at.yaw); body.lit = null; body.pose(NOBODY, 0, D.stance); if (eyes) { body.hidden = true; body.pose(null); }
      // the board: under them, or, when they have been thrown off, its own way
      let q = basis(unit(cross(n, f)), n, f), p = pos; if (thrown != null) { if (!D.loose || D.loose.t > thrown) D.loose = { t: 0, p: pos.slice(), v: [R.vx * 0.7 + some(-1, 1), 2.6, R.vz * 0.7 + some(-1, 1)], q, w: [some(-3, 3), some(-2, 2), some(3, 6)] }; const l = D.loose; l.t = thrown; for (let i = 0; i < 3; i++) l.p[i] += l.v[i] * dt; l.v[1] -= 9.8 * dt; const y = W.heightAt(l.p[0], l.p[2], E.sea.now()) + 0.05; if (l.p[1] < y) { l.p[1] = lerp(l.p[1], y, Math.min(1, dt * 5)); l.v[1] *= 1 - Math.min(1, dt * 6); for (const i of [0, 2]) l.v[i] *= 1 - Math.min(1, dt * 1.2); l.w = l.w.map((x) => x * (1 - Math.min(1, dt * 1.6))); } { const h = dt / 2, s = [l.w[0] * h, l.w[1] * h, l.w[2] * h, 1], m = Math.hypot(...s); l.q = mul(s.map((x) => x / m), l.q); } q = l.q; p = l.p; } else D.loose = null;
      // (the board by itself, under their feet: over about its length, or round. It drops away from them a little meanwhile)
      { const roll = Z[17] || 0, yaw1 = Z[18] || 0; if ((roll || yaw1) && thrown == null) { const f1 = yaw1 ? unit(add(scale(f, Math.cos(yaw1)), scale(cross(n, f), Math.sin(yaw1)))) : f, s1 = unit(cross(n, f1)), n1 = roll ? unit(add(scale(n, Math.cos(roll)), scale(s1, Math.sin(roll)))) : n; q = basis(unit(cross(n1, f1)), n1, f1); p = add(p, scale(n, -0.16 * Math.sin(Math.max(roll, yaw1) / 2))); } }
      board.position.set(p[0], p[1], p[2]); board.quaternion.set(q[0], q[1], q[2], q[3]); if (dt > 0) water(D, R, dt, { pos, f, n, side, hand });
    };
  });

  // ---- the water a board throws: off its outer edge in a turn, in a fan when it is thrown round at the lip, a little always; the arms' when they paddle
  function water(D, R, dt, { pos, f, n, side }) {
    const wall = E.sea?.wall, F = wall?.spray, t = E.sea.now(); if (!wall) return; const riding = R.state === 'ride' || R.state === 'rise';
    if (riding && R.rest != null) wall.cut(R.wave, t, R.s, R.rest, 0.13 + 0.05 * clamp((R.carve || 0) / 10, 0, 2)); if (!F) return;
    if (riding) {
      // (the water goes where the board does not: away from the middle of its turn. At the lip that is up and out over the back of the wave, against the light; at the foot it is low and outwards. It keeps some of the board's speed, and most of the wave's)
      const v1 = [R.vx, R.vy || 0, R.vz], acc = D.v0 && dt < 0.1 ? scale(sub(v1, D.v0), 1 / dt) : [0, 0, 0]; D.v0 = v1; D.acc = D.acc ? add(scale(D.acc, 1 - Math.min(1, dt * 12)), scale(acc, Math.min(1, dt * 12))) : acc; const b = R.wave.b, c = R.wave.c, going = unit(v1), pull = sub(D.acc, scale(going, dot(D.acc, going))), hard = Math.hypot(...pull);
      const snap = R.snap > 0 ? 1 : 0, much = clamp((R.spray || 0) + clamp((R.fast - 5) / 14, 0, 0.35) + snap * 0.7, 0, 1.9), dir = R.sprayTo || -1, away = unit(add(add(scale(pull, -1 / Math.max(hard, 1)), scale(side, dir * 0.8)), snap ? [-b.Fx * 0.7, 2.0, -b.Fz * 0.7] : [0, 0.25, 0])); if (away[1] < 0.18) away[1] = 0.18 + 0.2 * R0();
      D.sprays += dt * (much > 0.06 ? 8 + (snap ? 130 : 78) * much * much : 0); let k = 0;
      while (D.sprays >= 1 && k++ < 12) { D.sprays--; const u = some(-0.75, 0.10), fast = (1.2 + (snap ? 5.2 : 3.6) * much) * (0.35 + 0.85 * R0()), wide = 0.16 + 0.22 * much, fan = add(scale(f, some(-wide, wide)), scale(n, some(-wide * 0.5, wide))), v = add(add([b.Fx * c * 0.74 + (R.vx - b.Fx * c) * 0.40, (R.vy || 0) * 0.25, b.Fz * c * 0.74 + (R.vz - b.Fz * c) * 0.40], scale(unit(add(away, fan)), fast)), [0, 0.5 + 0.9 * snap, 0]), at = add(add(pos, scale(f, u)), scale(side, dir * 0.16)), r = R0(), big = r > 0.72; F.throw(at, v, (big ? 0.24 : 0.15) * (0.7 + 0.6 * R0()) * (0.7 + 0.5 * much), big ? CELL.drops : r < 0.62 ? CELL.fine : much > 0.5 ? CELL.torn : CELL.drops, some(0.45, 0.8) + 0.3 * snap, t); }
    } else if (R.prone > 0.7 && (R.state === 'wait' || R.state === 'catch')) { const k = Math.floor(R.stroke * 2); if (k !== D.strokes) { D.strokes = k; const s = k % 2 ? 1 : -1, sd = unit(cross(n, f)); for (let i = 0; i < 4; i++) F.throw(add(add(pos, scale(f, 0.62)), scale(sd, s * 0.3)), [some(-0.6, 0.6) - f[0] * 0.5, some(0.7, 1.7), some(-0.6, 0.6) - f[2] * 0.5], some(0.07, 0.14), i % 2 ? CELL.fine : CELL.drops, some(0.35, 0.6), t); } }
    else if (R.state === 'lost' && R.t < 0.25 && !(D.burst > t - 1)) { D.burst = t; for (let i = 0; i < 26; i++) F.throw(add(pos, [some(-0.5, 0.5), some(0, 0.6), some(-0.5, 0.5)]), [R.vx * 0.5 + some(-2.6, 2.6), some(1.2, 4.6), R.vz * 0.5 + some(-2.6, 2.6)], some(0.14, 0.34), i % 9 === 0 ? CELL.torn : i % 2 ? CELL.fine : CELL.drops, some(0.6, 1.2), t); }
  }

  S.view = (dt, R, cam, hands) => { const V = S.cam.step(E.paused ? 0 : dt, R, cam, hands); E.mayDive = true; if (E.sea) E.sea.veiled = V.veil; };      // (it keeps itself over the water, and goes under with whoever falls: engine.js would hold it up)
  // the last ride, looked at again from elsewhere (film.js): where the game keeps one
  S.film = G.surf.tape ? createFilm(E, G, S) : null;
  S.dispose = () => { S.film?.close(); S.life?.dispose(); S.life = null; S.ski?.dispose(); S.ski = null; for (const D of S.list) { if (D.jet) D.jet.dispose(); else E.unprop(D.board); D.H.drawSurf = null; } S.list = []; E.mayDive = false; if (E.sea) E.sea.veiled = 0; }; return S;
}

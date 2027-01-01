// Riding: getting up, going, getting down; and what an animal does with nobody up. The game (game.js) makes one of these if its world has
// an animal in it, and asks it once a step. It wraps three things of the game's: what a press of a button does, what the two buttons say, and
// where the camera looks.
//
//   G.riding.step(dt, inp, was)     G.riding.mount(T, S, now)   G.riding.dismount(T)   G.riding.call()   G.riding.scare(x, z)   G.riding.back(T, { pos, yaw })
//   T.steed   on an animal: how it goes (steed.js), with T.mind (animal/mind.js) and T.rider        T.mount   on a person: the animal they are on, with T.up 0..1
import { clamp } from '../math.js';
import { angDiff } from './walker.js';
import { createMind } from '../animal/mind.js';
import { COMPONENTS } from './components.js';

const UP = 1.35, DOWN = 1.05, CALLS = 40, AFRAID = ['strike', 'hurt', 'shot', 'burst', 'defeat', 'crash', 'block'];

export function createRiding(G, o) {
  const { list, at, fx, rnd, doc, P, gateAt, racers } = o, steeds = list.filter((T) => T.steed), RAD = Math.PI / 180, R = { steeds };
  const named = (n) => list.find((T) => T.walker && String(T.e.name || '').trim().toLowerCase() === String(n).trim().toLowerCase()), standing = (S) => Math.abs(S.steed.speed) < 0.75 && S.steed.grounded, usual = Object.fromEntries(Object.entries(COMPONENTS.ride.params).map(([k, f]) => [k, f.d]));
  for (const S of steeds) { S.ride = S.c.ride ? { ...usual, ...S.c.ride } : null; S.rider = null; S.home = at(S).slice(); S.yaw0 = (S.e.rot[1] || 0) * RAD; S.mind = createMind(S.steed, { rnd, home: [S.home[0], S.home[2]], range: S.ride ? S.ride.wander : 8 }); S.steed.mood = S.mind.mood; S.steed.onJump = (h) => fx('jump', S, { high: +h.toFixed(2) }); S.steed.onLand = () => fx('hoofed', S); }
  G.keeper?.('riding', { busy: () => steeds.some((S) => !S.gone && S.steed.airborne()), keep: () => null, back() {} });      // (nothing is kept while a horse is over a fence: put down there, it would stand in it. play/progress.js)

  // where somebody getting down would stand: at the near side, else the far one, else behind
  const beside = (S) => { const H = S.steed, s = Math.sin(H.yaw), c = Math.cos(H.yaw), k = H.size; for (const [x, z] of [[0.85, 0.1], [-0.85, 0.1], [0, -1.7], [0.95, 0.9], [-0.95, 0.9]]) { const p = [H.x + (x * c + z * s) * k, H.y, H.z + (z * c - x * s) * k]; if (P.room(p[0], p[1], p[2], 0.3, 1.7)) return p; } return [H.x + c * 0.85 * k, H.y, H.z - s * 0.85 * k]; };
  const carry = (T) => { const H = T.mount.steed, W = T.walker; W.px = H.px; W.py = H.py; W.pz = H.pz; W.x = H.x; W.y = H.y; W.z = H.z; W.vx = H.vx; W.vz = H.vz; W.vy = 0; W.yaw = H.yaw; W.amp = 0; W.grounded = true; };
  R.mount = (T, S, now = false) => {
    if (!T?.walker || T.mount || S.rider || !S.steed) return false; T.mount = S; S.rider = T; T.up = now ? 1 : 0; T.rise = now ? 0 : 1; const W = T.walker; W.body.body.setEnabled(false); W.st = 'free'; W.emote = null; W.riding = { steed: S.steed, thing: S, up: T.up }; W.mover?.stop?.(); S.steed.ridden(true); S.steed.rider = W; S.mind.mood.graze = 0; Object.assign(S.mind.mood, { rest: null, low: 0, shake: 0, ears: 0.5, yaw: 0 }); carry(T); fx('mount', T, { on: S.id }); return true;
  };
  R.dismount = (T, now = false) => { if (!T?.mount) return false; if (!now) { if (T.rise || !standing(T.mount)) return false; T.rise = -1; fx('dismount', T, { on: T.mount.id }); return true; } off(T); return true; };
  function off(T) { const S = T.mount, p = beside(S), W = T.walker; T.mount = null; S.rider = null; T.up = 0; T.rise = 0; W.riding = null; S.steed.ridden(false); S.steed.rider = null; W.body.body.setEnabled(true); W.place(p[0], p[1] + 0.02, p[2], S.steed.yaw - Math.PI / 2 * 0.9); S.mind.stay(14 + rnd() * 10); }
  R.back = (T, c) => { const S = T.mount; S.steed.place(c.pos[0], c.pos[1] + 0.03, c.pos[2], c.yaw); carry(T); };      // put back where it last was right, still up

  const gap = (T, S) => { const p = at(T), H = S.steed, dx = p[0] - H.x, dz = p[2] - H.z, s = Math.sin(H.yaw), c = Math.cos(H.yaw), l = clamp(dx * s + dz * c, -H.half, H.half); return Math.abs(p[1] - H.y) > 1.6 ? 1e9 : Math.hypot(dx - s * l, dz - c * l); };
  const free = () => steeds.filter((S) => !S.gone && S.ride && !S.rider), nearest = (T, reach) => { let best = null, bd = reach; for (const S of free()) { const d = gap(T, S) - (reach < 9 ? S.ride.reach - reach : 0); if (d < bd) { bd = d; best = S; } } return best; };
  const mountable = () => { const T = G.player; if (!T || T.gone || T.mount || !T.walker || T.walker.down || T.walker.rides === false) return null; const S = free().filter((q) => gap(T, q) < q.ride.reach && Math.abs(q.steed.speed) < 2.2).sort((a, b) => gap(T, a) - gap(T, b))[0]; return S || null; };
  const callable = () => { const T = G.player; if (!T || T.gone || T.mount || !T.walker) return null; const p = at(T), S = nearest(T, CALLS); return S && gap(T, S) > S.ride.reach + 0.5 && !(S.mind.doing === 'come') ? S : null; };
  R.mountable = mountable; R.callable = callable;
  R.call = () => { const S = callable(); if (!S) return false; const p = at(G.player); S.mind.call([p[0], p[2]]); fx('call', G.player, { to: S.id }); return true; };
  const idle = () => { const T = G.player, W = T?.walker; return !!W && !T.mount && !(W.jump > 0) && !T.c.build && !W.mover && !G.calm?.near(T); };      // the second button has nothing else to do (a bell that is rung with nobody to calm calls the horse as well)
  // whatever is frightening and near sends an animal with nobody up off a little way; one that is ridden trusts whoever is on it
  R.scare = (x, z, reach = 10) => { for (const S of steeds) { if (S.rider || S.gone) continue; const d = Math.hypot(S.steed.x - x, S.steed.z - z); if (d < reach && S.mind.doing !== 'shy') { S.mind.scare(x, z, 1 - d / reach * 0.4); fx('shy', S); } } };
  R.heard = (name, T, data) => { if (!AFRAID.includes(name)) return; const p = data?.pos || (T ? at(T) : null); if (p) R.scare(p[0], p[2], name === 'strike' ? 6 : 10); };

  // what the hands on the stick ask of the animal: which way by where the stick points, which pace by how far it is pushed, a gallop while the main button is held
  function asked(H, i, first) {
    const [mx, my] = i.move, mag = Math.min(1, Math.hypot(mx, my)); if (mag < 0.1) return { go: 0 }; const cy = Math.cos(i.camYaw || 0), sy = Math.sin(i.camYaw || 0), way = Math.atan2(cy * mx - sy * my, -sy * mx - cy * my), rel = angDiff(way, H.yaw);
    if (Math.abs(rel) > 2.45 && !first.round) { if (H.speed > 0.5) return { go: 0, hard: mag > 0.8 }; return { go: -H.pace.back, turn: clamp(-Math.sin(rel) * 1.6, -1, 1) * 0.35 }; }      // drawn straight back: it stops, and then steps backwards
    const p = H.pace, go = i.a && H.speed > 1.2 ? p.gallop : mag > 0.8 ? p.canter : mag > 0.45 ? p.trot : p.walk; return { go, face: way };
  }
  // a way round a course for whoever rides without eyes: line up with the next gate or fence, go through its middle, and jump what has to be jumped
  R.pilot = (T) => {
    const S = T.mount, H = S?.steed; if (!H) return null; const g = T.done == null ? gateAt(T.gate) : null; if (!g) return { go: 0 }; const C = o.checks[T.gate], yaw = (C.e.rot[1] || 0) * RAD, n = [Math.sin(yaw), Math.cos(yaw)], dx = g[0] - H.x, dz = g[2] - H.z, d = dx * n[0] + dz * n[1];
    // it takes a fence the way the fence faces: first to a place beside the line it will ride, far enough back to turn onto it, then down the line
    if (T.line?.gate !== T.gate) T.line = { gate: T.gate, far: true }; const L = T.line, fence = C.e.kind === 'item:jump', k = H.size, run = (fence ? 13 : 6) * k, round = 5.5 * k, along = d, side = dx * n[1] - dz * n[0], turned = Math.abs(angDiff(yaw, H.yaw)); let to;
    if (!L.far && along < 2.5 && along > -1.5 && Math.abs(side) > (fence ? 1.5 : 2)) L.far = true; if (!L.far && along < -2) L.far = true;      // it went by outside: round again
    const aside = Math.abs(side) > round * 0.6 ? Math.sign(side) * -round : 0, A = [g[0] - n[0] * run + n[1] * aside, g[2] - n[1] * run - n[0] * aside];
    if (L.far && (Math.hypot(H.x - A[0], H.z - A[1]) < 2.8 || (Math.abs(side) < along * 0.3 && along > 4 && turned < 0.7))) L.far = false;
    if (L.far) to = A; else { const t = Math.max(along - 5 * k, -4); to = [g[0] - n[0] * t, g[2] - n[1] * t]; }
    const face = Math.atan2(to[0] - H.x, to[1] - H.z), off = Math.abs(angDiff(face, H.yaw)); return { go: off > 1 ? H.pace.trot : H.pace.canter, face, jump: fence && !L.far && along < 7 && along > 0.5 && H.grounded && H.asked < 0.3 };
  };

  R.step = (dt, inp, was) => {
    if (inp?.b && !was?.b && idle()) R.call();
    for (const S of steeds) {
      if (S.gone) continue; const H = S.steed, T = S.rider; let want;
      if (T) {
        if (T.gone) { T.mount = null; T.walker.riding = null; S.rider = null; H.rider = null; H.ridden(false); S.mind.stay(8); continue; }
        if (T.rise) { T.up = clamp(T.up + (T.rise > 0 ? dt / UP : -dt / DOWN), 0, 1); T.walker.riding.up = T.up; if (T.rise > 0 && T.up >= 1) { T.rise = 0; fx('mounted', T, { on: S.id }); } else if (T.rise < 0 && T.up <= 0) { off(T); H.step(dt, { go: 0 }); continue; } want = { go: 0 }; }
        else if (T === G.player && !T.auto) { want = inp ? asked(H, inp, {}) : { go: 0 }; if (inp?.b && !was?.b) want.jump = true; }
        else if (T.auto || (racers.includes(T) && T.c.bot?.mode === 'race')) want = R.pilot(T) || { go: 0 };
        else want = T.intent ? asked(H, { ...T.intent, move: T.intent.move.map((v) => v * 1.0) }, { round: true }) : { go: 0 };
        if (want.go > S.ride.top) want.go = S.ride.top;
      } else want = S.mind.step(dt, S.mind.doing === 'come' && G.player && !G.player.gone ? { called: [at(G.player)[0], at(G.player)[2]] } : {});
      const under = P.ray([H.x, H.y + 0.5, H.z], [0, -1, 0], 0.9, H.fore.C.body, true), on = under && o.thingOf(under.owner); if (on && on !== S && on.delta) H.fore.carry = H.hind.carry = { d: on.delta, top: under.point[1] };
      H.step(dt, want); if (T) carry(T);
      if (H.y < o.fallY) { H.place(S.home[0], S.home[1] + 0.05, S.home[2], S.yaw0); if (T) carry(T); }
    }
  };
  R.rest = (dt) => { for (const S of steeds) if (!S.gone) { S.steed.step(dt, { go: 0 }); if (S.rider) carry(S.rider); } };

  // ---- the game's buttons, camera and words, with an animal in them
  const press0 = G.press, hud0 = G.hud, focus0 = G.focus;
  G.press = (name) => {
    const T = G.player; if (G.status !== 'playing' || !T || G.turns?.on) return press0(name);
    if (T.mount) { if (name === 'a' && !T.rise && standing(T.mount)) R.dismount(T); return; }
    if (name === 'a') { const S = mountable(); if (S && !o.talking()) { R.mount(T, S); return; } }
    if (name === 'c') { R.call(); return; }
    return press0(name);
  };
  G.hud = () => {
    const h = hud0(), T = G.player; if (!T || G.turns?.on || h.status !== 'playing') return h; if (T.mount) { const S = T.mount; h.buttons = { a: T.rise ? null : standing(S) ? 'Dismount' : 'Gallop', b: S.steed.jump > 0 && !T.rise ? 'Jump' : null }; h.jump = S.steed.jump > 0; h.riding = { id: S.id, name: S.e.name, speed: S.steed.speed }; return h; }
    if (!o.talking() && mountable()) h.buttons = { ...h.buttons, a: 'Mount' }; else if (idle() && callable()) h.buttons = { ...h.buttons, b: 'Call' }; return h;
  };
  G.focus = () => { const T = G.player; if (T && !T.gone && T.mount && !G.turns?.focus?.()) return { walker: T.walker, mount: T.mount.steed }; return focus0(); };
  for (const S of steeds) { const n = String(S.ride?.rider || '').trim(); if (!n) continue; const T = named(n); if (T) R.mount(T, S, true); }
  return R;
}

// The shape of a fight (after docs/adr/0063 of the Kawabe game, (c) 2026 rUv): the game setting "Balance and finishing strokes" (game.balance), for every way of fighting here: with a staff, with
// a stick whose blows are seen coming (spar.js), with fists and feet (c.fight).
//   balance       hard blows, and blows turned aside, rob a foe of their balance. Left in peace they find it again. Out of it they stand helpless for a moment
//   the finish    the next blow on one who has lost it ends them, and gives a little strength back; one who is strong (eight or more) is badly hurt by it instead
//   turns         of several foes one comes at a time (two, where there are four or more), and the others stand round and wait
//   the moment    time runs slow for an instant when a blow is turned, when one is finished, when the last of them goes down (E.slow; not for whoever asks for less movement)
//
//   const B = createBalance(G, { bots, at, fx, radius, rules })      null where the world does not ask for it, or nobody fights
//   B.hurts(T, n) -> n      a blow of the player's lands on T: what it costs them      B.turned(T)   a blow of T's was turned aside      B.broken(T)      B.took(T)   T has had their turn
//   B.may(T) -> may T strike now?      B.place(T, F) -> [x, y, z] | null      where T waits      B.target() -> whom the player could finish      B.close()   the player steps up to them      B.step(dt)
import { angDiff } from './walker.js';

const NEAR = 10, REACH = 3.8, GRAND = 8, OUT = 3.2, FADE = 2.4;      // (metres in which a foe is in the fight, and from which one is finished; how strong one is who is not ended by it; seconds without balance; seconds until it begins to come back)
export function createBalance(G, o) {
  const { bots, at, fx, radius } = o; if (!o.rules.balance || !G.player?.walker || G.turns) return null; const foes = bots.filter((T) => T.walker && T !== G.player && T.hp != null && (T.c.bot.damage || 0) > 0 && !T.c.shoot && T.c.bot.foe !== 'anyone'); if (!foes.length) return null;
  for (const T of foes) T.poised = { sway: 0, still: 0, out: 0, way: T.home[0] + T.home[2] > 0 ? 1 : -1 };
  const B = { foes }, me = () => (G.player && !G.player.gone ? G.player : null), far = (T) => { const p = at(T), q = at(G.player); return Math.hypot(p[0] - q[0], p[2] - q[2]); }, grand = (T) => T.maxHp >= GRAND, up = (T) => !T.gone && !T.asleep && !(T.calm?.hears > 0), inIt = (T) => up(T) && T.saw1 && far(T) < NEAR;
  let turn = [], since = 9, last = null, glide = 0;
  B.broken = (T) => !!T?.poised && T.poised.out > 0 && !T.gone;
  const sway = (T, n) => { const s = T.poised; if (!s || s.out > 0 || T.gone || T.hp <= 0) return; s.sway += n * (grand(T) ? 0.62 : 1); s.still = FADE; if (s.sway < 1) return; s.sway = 1; s.out = OUT * (grand(T) ? 0.7 : 1); const W = T.walker; if (T.spar) { T.spar.wind = T.spar.wound = 0; T.spar.stagger = s.out; } if (W.mover) W.takes?.('reel', W.yaw); else { if (W.st === 'attack') W.st = 'free'; W.emote = 'hurt'; } T.cool = Math.max(T.cool, s.out + 0.5); fx('broken', T); };      // (nothing is said: the button and the bar tell it, and on a phone a line would stand before the two who fight)
  B.hurts = (T, n) => {
    const s = T.poised; if (!s) return n; s.by = true;
    if (s.out > 0) { const P = me(); s.out = s.sway = 0; if (T.spar) T.spar.stagger = 0; if (T.walker.emote === 'hurt') T.walker.emote = null; const big = grand(T), ends = !big || T.hp <= Math.max(3, Math.ceil(T.maxHp * 0.3)); fx('finisher', T, { by: P?.id }); if (ends && P && P.hp != null && P.hp < P.maxHp) P.hp = Math.min(P.maxHp, P.hp + 1); fx('slow', T, { k: 0.3, t: 0.45 }); return ends ? Math.max(n, T.hp) : Math.max(n, 3, Math.ceil(T.maxHp * 0.3)); }
    sway(T, 0.16 + 0.55 * Math.min(0.6, n / T.maxHp) + (n >= 2 ? 0.14 : 0)); return n;
  };
  B.turned = (T) => { if (!T.poised) return; sway(T, 0.42); fx('slow', T, { k: 0.5, t: 0.16 }); };
  B.downed = (T) => { if (T.poised?.by && !foes.some((F) => F !== T && inIt(F))) fx('slow', T, { k: 0.45, t: 0.5 }); };
  // whose turn it is
  B.may = (T) => !T.poised || !(T.poised.out > 0) && (turn.length === 0 && since > 9 || turn.includes(T));
  B.took = (T) => { if (!T.poised) return; turn = turn.filter((F) => F !== T); last = T; since = 0; };
  B.place = (T, F) => {      // round whoever they fight, and apart from one another
    if (!T.poised || F !== G.player || turn.includes(T) || !inIt(T)) return null; const q = at(F), p = at(T); let a = Math.atan2(p[0] - q[0], p[2] - q[2]), push = 0; for (const O of foes) if (O !== T && inIt(O)) { const r = at(O), d = angDiff(a, Math.atan2(r[0] - q[0], r[2] - q[2])); if (Math.abs(d) < 1.8) push += (d >= 0 ? 1 : -1) * (1.8 - Math.abs(d)); }
    a += Math.max(-0.9, Math.min(0.9, push * 0.6)) + T.poised.way * 0.25; const r = radius(T) + radius(F) + 2.3; return [q[0] + Math.sin(a) * r, q[1], q[2] + Math.cos(a) * r];
  };
  B.target = () => { const P = me(); if (!P || P.mount || P.inside) return null; let b = null, bd = REACH; for (const T of foes) if (B.broken(T)) { const d = far(T) - radius(T); if (d < bd) { bd = d; b = T; } } return b; };
  B.close = () => { const T = B.target(), P = me(); if (!T || P.walker.stun > 0) return; glide = 0.3; B.on = T; };
  B.step = (dt) => {
    const P = me(); since += dt; if (P && glide > 0 && (glide -= dt) > 0 && B.on && !B.on.gone) { const p = at(P), q = at(B.on), dx = q[0] - p[0], dz = q[2] - p[2], d = Math.hypot(dx, dz) || 1, room = Math.max(0, d - radius(P) - radius(B.on) - 0.35); P.walker.yaw = Math.atan2(dx, dz); const v = Math.min(9, room * 9); P.walker.vx = dx / d * v; P.walker.vz = dz / d * v; }
    const list = []; for (const T of foes) { const s = T.poised; if (s.out > 0) { s.out -= dt; if (!T.gone) { T.walker.stun = Math.max(T.walker.stun || 0, 0.1); } if (s.out <= 0) { s.out = 0; s.sway = 0.35; if (T.walker.emote === 'hurt') T.walker.emote = null; } } else if (s.sway > 0 && (s.still -= dt) <= 0) s.sway = Math.max(0, s.sway - dt * 0.2); if (P && up(T) && !T.saw1 && far(T) < Math.min(NEAR, T.c.bot.sight || NEAR)) T.saw1 = true; if (P && inIt(T)) list.push(T); }
    // one at a time, two in a crowd; a breath between, and not the same one twice running. Who cannot get there within some seconds gives their turn away
    const most = list.length >= 4 ? 2 : 1; turn = turn.filter((T) => list.includes(T) && !(T.poised.out > 0) && (T.poised.had = (T.poised.had || 0) + dt) < 6).slice(0, 2);
    if (turn.length < most && since > (list.length > 1 ? 0.35 : 0)) { const free = list.filter((T) => !turn.includes(T) && !(T.poised.out > 0)).sort((a, b) => far(a) + (a === last ? 6 : 0) - far(b) - (b === last ? 6 : 0)); if (free[0]) { free[0].poised.had = 0; turn.push(free[0]); } }
    B.waiting = list.length - turn.length;
  };
  B.show = (id) => { const T = foes.find((F) => F.id === id); return T ? { sway: Math.round(Math.min(1, T.poised.sway) * 100) / 100, out: T.poised.out > 0 } : null; };
  return B;
}

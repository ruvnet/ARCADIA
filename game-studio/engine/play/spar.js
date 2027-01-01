// A fight with sticks that can be read, also on a small screen: the behaviour "Fights with a stick" (c.spar), on whoever is played and on whoever they meet. A blow is seen coming: whoever
// strikes draws back first, for as long as Wind says, and only then does the blow land, on whoever is still within reach. So there are three answers to it, and none needs a new button:
//   stand still       the staff turns the blow (whoever stands and is not striking has their guard up, and turns to face it)
//   step aside        the second button, while a blow is coming: a quick step out of its way, or where the stick points
//   strike first      a blow that lands on somebody who is drawing back stops theirs, and they stagger; so does the third of three in quick succession
// They guard too, as often as Guard says, and answer at once. Never do two of them strike in the same moment. Without c.spar everything is as it was: bots hit whoever is near enough.
//
//   const S = createSpar(G, { list, at, fx, rnd, radius })      null where nobody fights like this
//   S.begin(T, F)   T draws back to strike F      S.step(dt, inp)      S.busy(T)   drawing back, or staggering      S.meets(T, from, k) -> 'block' | 'open'      a blow of the staff lands on T
//   S.aside(inp) -> has the player stepped out of the way?      S.danger() -> who is about to strike the player      T.spar.wound   0..1: how far back somebody has drawn, for whoever draws them
import { angDiff } from './walker.js';

const REACH = 1.3, BETWEEN = 0.85, STEP = 6.6, ASIDE = 0.42;      // (metres beyond the two bodies a stick reaches; seconds from one's blow to the next one's; how quick a step aside is, and how long nothing touches whoever takes it)
export function createSpar(G, o) {
  const { list, at, fx, rnd, radius } = o, folk = list.filter((T) => T.c.spar && T.walker && !T.walker.mover); if (!folk.length) return null; let last = -9, told = false, redTold = false, faced = null;
  for (const T of folk) T.spar = { wind: 0, of: 1, on: null, wound: 0, poise: 0, since: 9, stagger: 0, aside: 0, roll: 0, mine: false, moves: false };
  const S = { folk }, gap = (T, F) => { const p = at(T), q = at(F); return [q[0] - p[0], q[2] - p[2], Math.hypot(q[0] - p[0], q[2] - p[2]) || 1e-3, Math.abs(q[1] - p[1])]; }, me = () => (G.player && !G.player.gone && G.player.spar ? G.player : null);
  S.busy = (T) => !!T.spar && (T.spar.wind > 0 || T.spar.stagger > 0);
  S.reach = (T, F) => radius(T) + radius(F) + REACH - 0.2;
  S.begin = (T, F) => {
    const s = T.spar; if (!s || S.busy(T) || G.time - last < BETWEEN) return false; last = G.time; s.hard = (T.c.spar.hard || 0) > 0 && rnd() < T.c.spar.hard; s.wind = s.of = T.c.spar.wind * (s.hard ? 1.35 : 1); s.on = F; const W = T.walker; W.st = 'attack'; W.combo = (s.n = (s.n || 0) + 1) % 2; W.t = 0; W.dur = s.wind / 0.32; W.hitDone = true; W.emote = null; fx('wind', T, { by: F?.id, hard: s.hard }); if (s.hard && F === me() && !redTold) { redTold = true; G.say('A red glint cannot be turned. Step out of its way.', 5); } return true;
  };
  // the blow lands, or does not
  function land(T) {
    const s = T.spar, F = s.on, W = T.walker, b = T.c.bot || {}; s.wound = 0; W.dur = 0.85; W.t = 0.32 * W.dur; if (!F || F.gone) return; const [dx, dz, d, up] = gap(T, F); if (d > radius(T) + radius(F) + REACH || up > 1.8 || Math.abs(angDiff(Math.atan2(dx, dz), W.yaw)) > 0.95) { fx('miss', T); return; }
    if (F.spar?.aside > 0) { fx('miss', T); s.stagger = 0.4; return; } if (!s.hard && guards(F, T)) { fx('block', F, { by: T.id, stick: true }); F.walker.vx += dx / d * 3.4; F.walker.vz += dz / d * 3.4; s.stagger = 0.35; if (F === G.player) G.balance?.turned(T); return; }
    if (G.hurt(F, b.damage || 1, T) && F.walker && !F.gone) F.walker.knock(dx / d * 4.4, 2.2, dz / d * 4.4, 0.3);
  }
  const guards = (F, by) => { const W = F.walker, s = F.spar; if (!s || !W || s.stagger > 0 || W.st !== 'free' || W.stun > 0) return false; const [dx, dz] = gap(F, by); return !s.moves && W.amp < 0.3 && Math.abs(angDiff(Math.atan2(dx, dz), W.yaw)) < 1.25; };
  const stagger = (T, long) => { const s = T.spar, W = T.walker; s.stagger = long; s.wind = s.wound = s.poise = 0; if (W.st === 'attack') W.st = 'free'; W.stun = Math.max(W.stun, 0.3); W.emote = 'hurt'; s.roll = Math.min(long, 0.5); fx('stagger', T); };
  S.meets = (T, from, k = 0) => {
    const s = T.spar; if (!s) return 'open'; if (s.wind > 0) { stagger(T, 1); return 'open'; } const [dx, dz] = gap(T, from), sees = Math.abs(angDiff(Math.atan2(dx, dz), T.walker.yaw)) < 1.2;
    if (s.stagger <= 0 && T.walker.stun <= 0 && sees && !T.asleep && !(T.calm?.hears > 0) && rnd() < T.c.spar.guard) { fx('block', T, { by: from.id, stick: true }); from.walker.cdA = 0.4; from.walker.queued = false; if (T.cool > 0.3) T.cool = 0.3; return 'block'; }
    s.poise = s.since < 1.6 ? s.poise + (k === 2 ? 2 : 1) : 1; s.since = 0; if (s.poise >= 3) stagger(T, 1.15); return 'open';
  };
  S.danger = () => { const P1 = me(); if (!P1) return null; for (const T of folk) if (T !== P1 && !T.gone && T.spar.wind > 0 && T.spar.on === P1 && gap(T, P1)[2] < 3.8) return T; return null; };
  S.aside = (inp) => {
    const P1 = me(), T = S.danger(); if (!P1 || !T || P1.spar.aside > 0 || P1.walker.stun > 0 || P1.mount || P1.inside) return false; const W = P1.walker, [mx, my] = inp.move || [0, 0], [dx, dz, d] = gap(T, P1); let x = dz / d, z = -dx / d;
    if (Math.hypot(mx, my) > 0.3) { const c = Math.cos(inp.camYaw || 0), s = Math.sin(inp.camYaw || 0), a = Math.atan2(c * mx - s * my, -s * mx - c * my); x = Math.sin(a); z = Math.cos(a); } W.knock(x * STEP, 0, z * STEP, 0.26); W.air = 0; W.emote = 'roll'; P1.spar.aside = ASIDE; P1.spar.go = [x * STEP, z * STEP]; P1.spar.roll = 0.32; fx('aside', P1, { from: T.id }); return true;
  };
  S.step = (dt, inp) => {
    const P1 = me();
    for (const T of folk) { const s = T.spar, W = T.walker; s.since += dt; if (s.aside > 0 && (s.aside -= dt) > ASIDE - 0.26 && s.go) { W.vx = s.go[0]; W.vz = s.go[1]; } if (s.stagger > 0) s.stagger -= dt; if (s.roll > 0 && (s.roll -= dt) <= 0 && (W.emote === 'roll' || W.emote === 'hurt')) W.emote = null; if (T.gone || T.calm?.hears > 0) { s.wind = s.wound = 0; continue; }
      if (s.wind > 0) { if (W.st !== 'attack') { s.wind = s.wound = 0; continue; } if (s.on && !s.on.gone && s.wind > s.of * 0.25) { const [dx, dz] = gap(T, s.on); W.yaw += angDiff(Math.atan2(dx, dz), W.yaw) * Math.min(1, dt * 9); } s.wind -= dt; s.wound = Math.max(0, Math.min(1, 1 - s.wind / s.of)); if (s.wind <= 0) land(T); } }
    // whoever is played turns to face a blow that is coming, if they stand; and is told once how it is done
    if (!P1) return; const D = S.danger(), W = P1.walker, still = Math.hypot(...(inp?.move || [0, 0])) < 0.12; P1.spar.moves = !still; if (D && still && W.st === 'free') { const [dx, dz] = gap(P1, D); W.face = Math.atan2(dx, dz); P1.spar.mine = true; } else if (P1.spar.mine) { W.face = null; P1.spar.mine = false; }
    if (!told && P1.c.spar.text && folk.some((T) => T !== P1 && !T.gone && !T.asleep && T.c.bot && gap(P1, T)[2] < 7)) { told = true; G.say(P1.c.spar.text, 8); }
  };
  // whom the player is facing, for the bar that says how much is left of them
  S.foe = () => { const P1 = me(); if (!P1) return null; let best = null, bd = 6.5; for (const T of folk) if (T !== P1 && !T.gone && T.hp != null && T.c.bot && !(T.calm?.hears > 0)) { const d = gap(P1, T)[2]; if (d < bd) { bd = d; best = T; } } if (best) faced = { T: best, t: G.time }; return faced && (best || (faced.T.hp <= 0 && G.time - faced.t < 1.4)) ? { id: faced.T.id, name: faced.T.e.name || '', hp: Math.max(0, faced.T.hp), max: faced.T.maxHp } : null; };
  S.note = () => (told ? 1 : 0); S.again = (v) => { told = !!v; };
  return S;
}

// Hands for a game with nobody at the controls: each is a function (G, t) -> { move, a, b, camYaw, press } that plays one kind of
// game the way a person would have to, through the same stick and buttons. They are how a template is checked (a level its bot
// cannot finish is a level nobody should be handed), with no screen (tools/playtest.mjs) or in the page (the browser tests).
// Nothing here needs more than the game it is given, so this file loads anywhere.

import { skipperBot } from './skipper.mjs';
import { createBoard } from '../engine/play/board.js';
import { createPilot } from '../engine/surf/pilot.js';
import { createJetPilot } from '../engine/surf/jetpilot.js';

import { longroad } from '../games/longroad/land.js';
import { controls } from '../engine/play/controls.js';

// Someone who does what a quest says, a step at a time: walks to whoever is to be spoken to and speaks; goes where it is told to go;
// picks up what scores until the score is enough; takes what it is told to take; breaks whatever counts. It goes round what is in its way, takes the bridge when
// water lies between it and where it is going, and turns on anyone who comes at it.
export function questerBot() {
  let detour = null, mark = { t: 0, x: 0, z: 0 }, side = 1;
  return (G, t) => {
    const T = G.player, W = T && T.walker, out = { move: [0, 0], a: false, b: false, camYaw: 0 }; if (!W) return out;
    const s = (G.quest && G.quest[G.step]) || { collect: { need: 'collect' }, clear: { need: 'clear' }, reach: { need: 'end' } }[G.goal] || null, me = [W.x, W.y, W.z], P = G.P, body = W.body.body, land = G.terrain;      // (a game without a quest asks for its goal, and nothing more)
    const things = [...G.things.values()].filter((o) => !o.gone && o !== T), named = (name) => things.filter((o) => String(o.e.name || '').trim().toLowerCase() === name.trim().toLowerCase());
    const dist = (o) => { const q = G.at(o); return Math.hypot(q[0] - me[0], q[2] - me[2]); }, nearest = (list) => list.sort((a, b) => dist(a) - dist(b))[0] || null, girth = (o) => Math.max(o.size[0], o.size[2]) / 2;
    const foe = nearest(things.filter((o) => o.c.bot && o.hp != null && !o.asleep && dist(o) < 3.4));
    let goal = null, strike = false, talk = false, stop = 0;
    if (foe) { goal = foe; strike = true; stop = 1.7; }
    else if (!s) return out;
    else if (s.need === 'talk') { goal = nearest(named(s.name)); talk = true; stop = ((goal && goal.c.talk && goal.c.talk.reach) || 2.2) - 0.6; }
    else if (s.need === 'reach') goal = nearest(named(s.name));
    else if (s.need === 'end') goal = nearest(things.filter((o) => o.c.trigger && o.c.trigger.action === 'win'));
    else if (s.need === 'collect') goal = nearest(things.filter((o) => o.c.pickup && o.c.pickup.give === 'score'));
    else if (s.need === 'take') goal = nearest(named(s.name).filter((o) => o.c.pickup));
    else if (s.need === 'clear') { goal = nearest(things.filter((o) => o.c.health && o.c.health.counts && o.hp != null)); strike = true; stop = 1.5 + (goal ? girth(goal) : 0); }
    if (!goal) return out;
    const q = G.at(goal); let to = [q[0], q[2]]; const d = Math.hypot(to[0] - me[0], to[1] - me[2]);
    if (strike && d < stop) { out.a = true; const k = Math.max(d, 1e-3); out.move = d > stop - 0.5 ? [(to[0] - me[0]) / k * 0.25, -(to[1] - me[2]) / k * 0.25] : [0, 0]; return out; }      // (a nudge towards it keeps the staff pointed the right way)
    if (talk && d < stop) return { ...out, press: 'a' };
    // water in the way: over the nearest bridge, end to end
    const wet = (x, z) => land && land.water != null && land.heightAt(x, z) < land.water - 0.12;
    const crosses = (ax, az, bx, bz) => { const n = Math.ceil(Math.hypot(bx - ax, bz - az) / 1.2); for (let i = 1; i < n; i++) if (wet(ax + (bx - ax) * i / n, az + (bz - az) * i / n)) return true; return false; };
    if (crosses(me[0], me[2], to[0], to[1]) || wet(me[0], me[2])) {
      const B = nearest(things.filter((o) => /bridge/.test(o.e.kind)));
      if (B) { const c = G.at(B), ry = (B.e.rot[1] || 0) * Math.PI / 180, L = ((B.e.p && B.e.p.length) || B.size[0]) / 2 + 1.0, ax = Math.cos(ry), az = -Math.sin(ry), ends = [[c[0] - ax * L, c[2] - az * L], [c[0] + ax * L, c[2] + az * L]];
        const along = (me[0] - c[0]) * ax + (me[2] - c[2]) * az, off = Math.abs((me[0] - c[0]) * -az + (me[2] - c[2]) * ax), on = Math.abs(along) < L + 0.4 && off < 1.3;
        const far = ends.slice().sort((a, b) => Math.hypot(a[0] - to[0], a[1] - to[1]) - Math.hypot(b[0] - to[0], b[1] - to[1]))[0], near = ends.find((e) => e !== far);
        to = on ? far : near; if (!on && Math.hypot(near[0] - me[0], near[1] - me[2]) < 0.7) to = far; }
    }
    let dx = to[0] - me[0], dz = to[1] - me[2]; const k = Math.hypot(dx, dz) || 1; dx /= k; dz /= k;
    // round what stands in the way (but not round what we are going to)
    const blocked = (x, z, len) => { const h = P.ray([me[0], me[1] + 0.55, me[2]], [x, 0, z], len, body, true); if (!h) return false; const o = h.owner, id = o && ((o.data && o.data.id) || o.docId); return !(id && String(id) === goal.id); };
    if (detour && t < detour.until) { dx = detour.x; dz = detour.z; }
    else if (blocked(dx, dz, 1.5)) {
      let found = null; for (const a of [0.6, 1.1, 1.6, 2.2]) { for (const sg of [side, -side]) { const c = Math.cos(a * sg), sn = Math.sin(a * sg), x = dx * c - dz * sn, z = dx * sn + dz * c; if (!blocked(x, z, 2.2)) { found = { x, z, until: t + 0.55 }; side = sg; break; } } if (found) break; }
      if (found) { detour = found; dx = found.x; dz = found.z; }
    }
    // not getting anywhere: strike out sideways for a moment
    if (t - mark.t > 1.6) { if (Math.hypot(me[0] - mark.x, me[2] - mark.z) < 0.35) { side = -side; detour = { x: -dz * side, z: dx * side, until: t + 1.1 }; } mark = { t, x: me[0], z: me[2] }; }
    out.move = [dx, -dz]; return out;
  };
}

// Hands for a sling: picks what still stands, works out the turn and the draw that would land a ball on it through empty air,
// brings the sling round to that, and lets fly; then waits for the ball to lie still. If the same thing is still standing after a
// throw at it, the next is aimed a little lower (at what it stands on) and a little to one side.
export function slingerBot() {
  let last = null, tries = 0;
  return (G, t) => {
    const T = G.player, S = G.slingOf(T), out = { move: [0, 0], a: false, b: false, camYaw: 0 }; if (!S || S.flying || S.left <= 0) return out;
    const left = [...G.things.values()].filter((o) => !o.gone && o.c.health && o.c.health.counts && o.hp > 0); if (!left.length) return out;
    const d2 = (o) => { const q = G.at(o); return Math.hypot(q[0] - S.origin[0], q[2] - S.origin[2]); }, goal = left.sort((a, b) => d2(a) - d2(b))[0];
    if (goal !== last) { last = goal; tries = 0; }
    const q = G.at(goal), low = Math.min(tries, 3) * 0.28, side = tries ? (tries % 2 ? 0.12 : -0.12) : 0, aim = [q[0] + side, q[1] + goal.size[1] * 0.5 - low, q[2]];
    const dx = aim[0] - S.origin[0], dz = aim[2] - S.origin[2], d = Math.hypot(dx, dz), dh = aim[1] - S.origin[1], g = -G.P.world.gravity.y, c = Math.cos(S.lift), drop = d * Math.tan(S.lift) - dh;
    const v = drop > 0.05 ? Math.sqrt(g * d * d / (2 * c * c * drop)) : S.speed, draw = Math.max(0.2, Math.min(1, v / S.speed));
    let turn = Math.atan2(dx, dz) - S.yaw0; turn = Math.atan2(Math.sin(turn), Math.cos(turn));
    const et = turn - S.turn, ed = draw - S.draw;
    if (Math.abs(et) < 0.003 && Math.abs(ed) < 0.003) { tries++; return { ...out, press: 'a' }; }
    out.move = [Math.max(-1, Math.min(1, -et * 40)), Math.max(-1, Math.min(1, ed * 60))]; return out;
  };
}

// Someone for the ring: keeps inside it, goes for a heart when hurt, otherwise for whoever is nearest; fires when it has a clear
// line and sidesteps while it does; and puts a wall up when it has just been hit out in the open.
export function fighterBot() {
  let detour = null, side = 1, mark = { t: 0, x: 0, z: 0 }, lastHp = null, hitAt = -9, walled = -9;
  return (G, t) => {
    const T = G.player, W = T && T.walker, out = { move: [0, 0], a: false, b: false, camYaw: 0 }; if (!W || T.gone) return out;
    const me = [W.x, W.y, W.z], P = G.P, body = W.body.body, gun = T.c.shoot;
    if (lastHp != null && T.hp < lastHp) hitAt = t; lastHp = T.hp;
    const others = [...G.things.values()].filter((o) => !o.gone && o !== T), dist = (o) => { const q = G.at(o); return Math.hypot(q[0] - me[0], q[2] - me[2]); }, nearest = (l) => l.sort((a, b) => dist(a) - dist(b))[0] || null;
    const foe = nearest(others.filter((o) => o.hp != null && o.hp > 0 && o.walker)), heart = nearest(others.filter((o) => o.c.pickup && o.c.pickup.give === 'health')), ring = G.ring, off = ring ? Math.hypot(me[0] - ring.x, me[2] - ring.z) : 0;
    let to = null, idOf = (h) => { const o = h && h.owner, id = o && ((o.data && o.data.id) || o.docId); return id ? String(id) : null; }, goalId = null, d = foe ? dist(foe) : Infinity, clear = false;
    if (foe && gun) { const q = G.at(foe), ey = me[1] + T.size[1] * 0.62, v = [q[0] - me[0], q[1] + foe.size[1] * 0.55 - ey, q[2] - me[2]], l = Math.hypot(v[0], v[1], v[2]) || 1, hit = P.ray([me[0], ey, me[2]], [v[0] / l, v[1] / l, v[2] / l], l, body, true); clear = !hit || idOf(hit) === foe.id; out.a = d < gun.range * 0.92 && clear; }
    if (ring && off > ring.r - 6) to = [ring.x, ring.z];
    else if (heart && T.hp <= T.maxHp / 2 && dist(heart) < 34) { const q = G.at(heart); to = [q[0], q[2]]; goalId = heart.id; }
    else if (foe) { const q = G.at(foe); if (out.a && d < gun.range * 0.6) { const k = d || 1, sx = -(q[2] - me[2]) / k, sz = (q[0] - me[0]) / k, sg = Math.sin(t * 1.3) > 0 ? 1 : -1, back = d < 7 ? -0.6 : 0; to = [me[0] + sx * sg * 3 + (q[0] - me[0]) / k * back * 3, me[2] + sz * sg * 3 + (q[2] - me[2]) / k * back * 3]; } else { to = [q[0], q[2]]; goalId = foe.id; } }
    if (T.c.build && T.walls > 0 && t - hitAt < 0.25 && t - walled > 4 && foe && d > 5) { out.b = true; walled = t; }
    if (!to) return out;
    let dx = to[0] - me[0], dz = to[1] - me[2]; const k = Math.hypot(dx, dz) || 1; dx /= k; dz /= k;
    const blocked = (x, z, len) => { const h = P.ray([me[0], me[1] + 0.55, me[2]], [x, 0, z], len, body, true); return !!h && idOf(h) !== goalId; };
    if (detour && t < detour.until) { dx = detour.x; dz = detour.z; }
    else if (blocked(dx, dz, 1.5)) { let found = null; for (const a of [0.6, 1.1, 1.6, 2.2]) { for (const sg of [side, -side]) { const c = Math.cos(a * sg), sn = Math.sin(a * sg), x = dx * c - dz * sn, z = dx * sn + dz * c; if (!blocked(x, z, 2.2)) { found = { x, z, until: t + 0.55 }; side = sg; break; } } if (found) break; } if (found) { detour = found; dx = found.x; dz = found.z; } }
    if (t - mark.t > 1.6) { if (Math.hypot(me[0] - mark.x, me[2] - mark.z) < 0.35 && !out.a) { side = -side; detour = { x: -dz * side, z: dx * side, until: t + 1.1 }; } mark = { t, x: me[0], z: me[2] }; }
    out.move = [dx, -dz]; return out;
  };
}

// Hands for a settlement: builds what is most needed, in rings round where it started, as soon as it can be paid for. Houses when
// there are more people than rooms would hold soon, fields when food is falling, a woodshop early, a quarry and a mill and a
// shrine when the next stage asks for them.
export function settlerBot() {
  let n = 0, last = -9;
  return (G, t) => {
    const out = { move: [0, 0], a: false, b: false, camYaw: 0 }, town = G.town; if (!town || t - last < 1.5) return out; last = t;
    const s = town.state(), c = (k) => town.count('hamlet:' + k), want = [], can = (k) => town.canBuild('hamlet:' + k, null) === true;
    // what the next stage asks for comes first, and is saved up for: nothing else is built meanwhile unless people would go hungry or homeless
    const need = !c('workshop') ? 'workshop' : s.people >= 8 && !c('mine') ? 'mine' : s.stageIndex >= 1 && !c('mill') ? 'mill' : s.stageIndex >= 2 && !c('shrine') ? 'shrine' : null;
    if (s.rates.food < 0.1 || s.food < 16) want.push('field');
    if (need) { if (can(need)) want.push(need); else if (need === 'shrine' && s.cap < 100 && s.wood >= 20 && s.stone < 40) want.push('store'); }
    if (!need || can(need)) {
      if (s.people >= s.homes - 1) want.push('house');
      if (s.idle >= 2) want.push(s.rates.wood < 0.6 ? 'workshop' : 'field');
      if (s.stageIndex >= 2 && c('mine') < 2 && s.idle >= 3) want.push('mine');
    } else if (s.people >= s.homes && s.wood >= 44) want.push('house');
    for (const k of want) {
      if (town.canBuild('hamlet:' + k, null) !== true) continue;
      for (let tries = 0; tries < 60; tries++) { n++; const a = n * 2.399963, r = 12 + Math.sqrt(n) * 4.2, o = town.buildings[0].pos, x = o[0] + Math.sin(a) * r, z = o[2] + Math.cos(a) * r;
        if (town.canBuild('hamlet:' + k, [x, 0, z]) === true) { G.build('hamlet:' + k, x, z, a); return out; } }
    }
    return out;
  };
}

// A runner for side-on levels: goes right; jumps when the way ahead is blocked or there is no floor ahead; waits for a moving
// platform to come; swings at whatever has health and stands in the way.
export function runnerBot() {
  let hold = 0, wait = 0;
  return (G, t) => {
    const T = G.player, W = T.walker, P = G.P, me = W.body.body, out = { move: [1, 0], a: false, b: false, camYaw: 0 };
    if (hold > 0) { hold -= 1 / 60; out.b = true; return out; }
    const floorAt = (dx) => P.ray([W.x + dx, W.y + 0.5, W.z], [0, -1, 0], 3.2, me, true), wall = P.ray([W.x, W.y + 0.45, W.z], [1, 0, 0], 1.25, me, true), near = floorAt(0.75), far = floorAt(3.3), mid = floorAt(2.0);
    const owner = (h) => { const o = h?.owner, id = o?.data?.id ?? o?.docId; return id ? G.things.get(String(id)) : null; };
    const ahead = owner(wall);
    if (ahead && ahead.hp != null && !ahead.c.hazard) { out.a = true; if (wall.dist < 0.9) out.move = [0, 0]; return out; }       // something that can be beaten stands in the way
    if (!W.grounded) return out;
    const hole = !near || near.dist > 1.2, lands = (h) => h && h.dist < 2.6;
    if (hole) {
      const raft = [0.9, 1.6, 2.4, 3.2].map(floorAt).map(owner).find((o) => o && o.c.mover) || [...G.things.values()].find((o) => o.c.mover && Math.abs(G.at(o)[0] - W.x) < 9 && G.at(o)[0] > W.x - 1 && Math.abs(G.at(o)[1] + o.size[1] - W.y) < 4);
      if (lands(mid) || lands(far)) { out.b = true; hold = 0.12; return out; }
      if (raft && ++wait < 60 * 14) { out.move = [0, 0]; return out; }           // nothing to land on yet: wait for the platform
      out.b = true; hold = 0.12; return out;
    }
    wait = 0;
    if (wall && wall.dist < 1.05) { out.b = true; hold = 0.2; return out; }       // a step, a carton, a wall
    const spikes = [1.0, 1.5].map(floorAt).map(owner).find((o) => o && o.c.hazard); if (spikes) { out.b = true; hold = 0.16; }
    return out;
  };
}

// Someone who rides: walks up to the horse that is meant for them, gets up, and takes the fences of the course in order, asking for each jump
// as they come up to it. Off a horse it does what a quest says; on one with nowhere to go it stands.
export function riderBot() {
  const errand = questerBot(); let asked = -9;
  return (G, t) => {
    const T = G.player, W = T?.walker, out = { move: [0, 0], a: false, b: false, camYaw: 0 }, R = G.riding; if (!W || !R) return errand(G, t);
    if (!T.mount) { const S = R.steeds.filter((q) => !q.gone && q.ride && !q.rider).sort((a, b) => Math.hypot(a.steed.x - W.x, a.steed.z - W.z) - Math.hypot(b.steed.x - W.x, b.steed.z - W.z))[0]; if (!S) return errand(G, t); if (R.mountable()) return { ...out, press: 'a' }; const dx = S.steed.x - W.x, dz = S.steed.z - W.z, d = Math.hypot(dx, dz) || 1; return { ...out, move: [dx / d, -dz / d] }; }
    const w = R.pilot(T), H = T.mount.steed; if (T.rise || !w || !(w.go > 0)) return out; const k = w.go >= H.pace.canter - 0.1 ? 1 : w.go >= H.pace.trot - 0.1 ? 0.6 : 0.3; if (w.jump && t - asked > 0.4) { asked = t; out.b = true; } out.move = [Math.sin(w.face) * k, -Math.cos(w.face) * k]; return out;
  };
}

// Hands for a race: the game's own pilot (the same hands its rivals have) at the player's wheel or stick.
export function driverBot() { return (G) => G.pilot() || { move: [0, 0] }; }

// Hands and feet (the mat): closes in, strikes in combinations, ducks when a blow is about to land, and goes for what mends when it is
// badly hurt. sees: how many of the blows coming at it it notices, 0 to 1.
export function boxerBot(sees = 0.7) {
  let last = -9, seen = 0, duck = 0; const errand = questerBot();      // (with nobody left to fight, it does what the quest asks next)
  return (G, t) => {
    const T = G.player, W = T?.walker, out = { move: [0, 0], a: false, b: false, camYaw: 0 }; if (!W || T.gone || W.down) return out;
    const far = (o) => { const q = G.at(o); return Math.hypot(q[0] - W.x, q[2] - W.z); }, near = (l) => l.sort((a, b) => far(a) - far(b))[0] || null, all = [...G.things.values()].filter((o) => !o.gone && o !== T);
    const foe = near(all.filter((o) => o.hp > 0 && o.walker)), heart = near(all.filter((o) => o.c.pickup?.give === 'health')), hurt = T.hp <= T.maxHp * 0.5 && heart, go = hurt ? heart : foe; if (!go) return errand(G, t);
    const q = G.at(go), dx = q[0] - W.x, dz = q[2] - W.z, d = Math.hypot(dx, dz) || 1, M = foe?.walker.mover;
    if (hurt || d > 1.25) out.move = [dx / d, -dz / d];
    if (M && far(foe) < 2.4 && M.due() < 0.34 && M.count !== seen) { seen = M.count; if ((seen * 0.618) % 1 < sees) duck = t + 0.06; }
    if (t < duck) out.b = true; else if (!hurt && d < 1.6 && t - last > 0.24) { last = t; out.press = 'a'; }
    return out;
  };
}

// Someone who finds the way through rooms: what the quest says, by the board that fights in turns are played on (play/board.js)
// instead of by feeling along the walls. It speaks, takes and arrives as questerBot does once it is near.
export function housemateBot() {
  const near = questerBot(); let way = null, at = -9, board = null;
  return (G, t) => {
    const T = G.player, W = T && T.walker, s = G.quest && G.quest[G.step]; if (!W || !s) return near(G, t);
    const things = [...G.things.values()].filter((o) => !o.gone && o !== T), named = (name) => things.filter((o) => String(o.e.name || '').trim().toLowerCase() === name.trim().toLowerCase());
    const goal = s.need === 'clear' ? things.filter((o) => o.c.health && o.c.health.counts && o.hp != null && !o.asleep).sort((a, b) => Math.hypot(G.at(a)[0] - W.x, G.at(a)[2] - W.z) - Math.hypot(G.at(b)[0] - W.x, G.at(b)[2] - W.z))[0] : named(s.name)[0]; if (!goal) return near(G, t);
    const q = G.at(goal), stop = s.need === 'take' ? 0.3 : 1.2, d = Math.hypot(q[0] - W.x, q[2] - W.z); if (s.need === 'talk' && d < 1.7) return near(G, t);
    if (t - at > 0.7 || !way) { at = t; board ||= createBoard(G.P); board.forget(); const R = board.reach([W.x, W.y, W.z], 40, []), p = R.path(q[0], q[2], stop + 0.9); way = p ? p.points : null; }
    if (!way || way.length < 2) return near(G, t);
    let n = 1; while (n < way.length - 1 && Math.hypot(way[n][0] - W.x, way[n][2] - W.z) < 0.2) n++; if (n > 1) way = way.slice(n - 1);
    const p = way[Math.min(1, way.length - 1)], dx = p[0] - W.x, dz = p[2] - W.z, l = Math.hypot(dx, dz); if (l < 0.12 && way.length <= 2) return near(G, t); return { move: [dx / (l || 1), -dz / (l || 1)], a: false, b: false, camYaw: 0 };
  };
}

// Someone who fights in turns: does the likeliest thing that can be paid for, hides or comes closer with what is left, and ends the
// turn. Between fights it goes where it is told (to: [x, z]), or does what the quest says.
export function turnerBot(o = {}) {
  const quest = o.rooms ? housemateBot() : questerBot(); let held = 0;
  return (G, t) => {
    const F = G.turns, out = { move: [0, 0], a: false, b: false, camYaw: 0 }; if (!F || !F.on) { if (!o.to) return quest(G, t); const p = G.at(G.player), dx = o.to[0] - p[0], dz = o.to[1] - p[2], d = Math.hypot(dx, dz) || 1; return { ...out, move: d < 0.2 ? [0, 0] : [dx / d, -dz / d] }; }
    const s = F.state(); if (!s.ready || t < held) return out; held = t + 0.2;
    const can = s.acts.filter((a) => a.can).sort((a, b) => b.chance * b.damage / b.cost - a.chance * a.damage / a.cost)[0];
    const near = (k) => { const T = [...G.things.values()].find((x) => x.id === s.aim?.id), q = T && G.at(T), me = G.at(G.player); if (!q) return false; const d = Math.hypot(q[0] - me[0], q[2] - me[2]) || 1, go = Math.min(k, d - 1.2) / d; if (go * d < 0.6) return false; for (const turn of [0, 0.6, -0.6, 1.2, -1.2]) { const c = Math.cos(turn), n = Math.sin(turn), x = (q[0] - me[0]) * go, z = (q[2] - me[2]) * go; if ((F.look([me[0] + x * c - z * n, me[1], me[2] + x * n + z * c])?.walk || 0) > 0.4 && F.go()) return true; } return false; };
    if (o.rooms && can && can.kind === 'shoot' && can.chance < 45 && s.points >= can.cost + 1.5 && near(s.points - can.cost - 0.2)) return out;      // (a poor chance, and points to spare: closer first)
    if (can && can.chance >= 20) { F.choose(can.kind); F.act(); return out; }
    if (s.points > 2.5 && !can && s.aim) { const T = [...G.things.values()].find((x) => x.id === s.aim.id), q = T && G.at(T), me = G.at(G.player); if (q) { const d = Math.hypot(q[0] - me[0], q[2] - me[2]) || 1, k = Math.min(s.points - 0.2, Math.max(0.5, d - 1.2)) / d; for (const turn of [0, 0.7, -0.7, 1.4, -1.4]) { const c = Math.cos(turn), n = Math.sin(turn), x = (q[0] - me[0]) * k, z = (q[2] - me[2]) * k; if ((F.look([me[0] + x * c - z * n, me[1], me[2] + x * n + z * c])?.walk || 0) > 0.4 && F.go()) return out; } } }
    F.end(); return out;
  };
}
// the long road: along the middle of the road, slower into the bends, from one gate to the next (games/longroad/land.js knows the road)
export function carrierBot(road = longroad(1)) {
  let s = 30, stuck = 0, back = 0; return (G) => {
    const T = G.player, c = T?.car; if (!c) return { move: [0, 0] }; const p = G.at(T), q = road.where(p[0], p[2]); if (q.s >= 0) s = q.s; const v = Math.abs(c.speed), a = road.at(s + 7 + v * 0.75, 0), turn = (x) => Math.atan2(Math.sin(x), Math.cos(x)), err = turn(Math.atan2(a.x - p[0], a.z - p[2]) - c.yaw());
    let bend = 0; for (const d of [10, 20, 32, 46]) bend = Math.max(bend, Math.abs(turn(road.at(s + d).yaw - road.at(s + d - 9).yaw)) / 9); const top = Math.min(22, Math.sqrt(6.2 / Math.max(0.011, bend)));
    if (back > 0) { back--; return { move: [Math.max(-1, Math.min(1, err * 2)), -1] }; } stuck = v < 0.6 ? stuck + 1 : 0; if (stuck > 100) { stuck = 0; back = 70; }
    return { move: [Math.max(-1, Math.min(1, -err * 2.4)), v > top + 1.5 ? 0 : v > top ? 0.15 : 1], a: v > top + 4 };
  };
}

// Legs for a street that things come down (Tumbledown). It looks a second and a half ahead: where each loose, turning or crossing thing near it
// will be if it goes on as it goes, and which of a dozen ways of walking (or of standing) meets none of them and gets it nearest to where the quest
// sends it. When something is about to meet it all the same, it jumps.
export function climberBot(o = {}) {
  const street = o.wide ?? 2.3, AHEAD = [0.12, 0.25, 0.4, 0.55, 0.7, 0.85, 1, 1.2, 1.45, 1.7]; let hold = null, side = 0, was = [0, 0], since = 0, aside = -1;
  return (G, t) => {
    const T = G.player, W = T && T.walker, out = { move: [0, 0], a: false, b: false, camYaw: 0 }; if (!W || W.limp?.on) { since = t; return out; }
    const s = G.quest && G.quest[G.step]; if (!s) return out; const goal = [...G.things.values()].find((o) => !o.gone && String(o.e.name || '').trim().toLowerCase() === s.name.trim().toLowerCase()); if (!goal) return out;
    const q = G.at(goal), me = [W.x, W.y, W.z], beside = Math.abs(q[2] - me[2]) < 6 && Math.abs(q[0]) > street, wide = Math.max(street, Math.abs(me[0]), beside ? Math.abs(q[0]) + 0.3 : 0),      // (it keeps to the street, but for a goal beside it)
      pace = T.c.walk.pace, danger = []; let round = false;      // (round: a beam turns ahead, and is passed where it is thinnest on the ground: at the side)
    for (const O of G.things.values()) {
      if (O === T || O.gone || !O.body || O.body.isEnabled?.() === false) continue; const p = G.at(O); if (Math.abs(p[2] - me[2]) > 13) continue;
      if (O.c.spin && O.c.spin.axis === 'y') {      // (an arm may reach further on one side of what it turns about than on the other)
        const r = O.body.rotation(), g = O.body.worldCom(), off = Math.hypot(g.x - p[0], g.z - p[2]), a0 = 2 * Math.atan2(r.y, r.w), w = O.c.spin.speed * Math.PI / 180, l = O.size[0] / 2; if (me[2] > p[2] - 0.5 && me[2] - p[2] < 7) round = true;
        const flip = off > 0.05 && (g.x - p[0]) * Math.cos(a0) - (g.z - p[2]) * Math.sin(a0) < 0 ? -1 : 1, from = off > 0.05 ? -(l - off * 1.15) : -l, to = off > 0.05 ? l + off * 1.15 : l; danger.push((dt) => { const a = a0 + w * dt; return { beam: true, x: p[0], z: p[2], c: Math.cos(a) * flip, s: -Math.sin(a) * flip, from, to, r: 0.46 }; }); continue; }
      if (O.c.mover && O.delta) { const v = O.delta.map((n) => n * 60), r = O.size[0] / 2 + 0.42; danger.push((dt) => ({ x: p[0] + v[0] * dt, z: p[2] + v[2] * dt, r })); continue; }
      if (!O.body.isDynamic?.() || O.size[1] < 0.2) continue; const v = O.body.linvel(), r = Math.min(1.35, Math.max(O.size[0], O.size[1]) / 2) + 0.36, sp = Math.hypot(v.x, v.z), c = O.body.worldCom(); if (sp < 1.2 && O.body.mass() < 90) continue;      // (what lies still or hardly rolls is shouldered aside)
      danger.push((dt) => ({ x: c.x + v.x * dt, z: c.z + v.z * dt, r }));
    }
    if (!round) side = 0; else side ||= me[0] < -0.2 ? -1 : 1;
    const near = (x, z, dt) => { let worst = 9; for (const d of danger) { const k = d(dt); let g; if (k.beam) { const rx = x - k.x, rz = z - k.z, along = Math.max(k.from, Math.min(k.to, rx * k.c + rz * k.s)); g = Math.hypot(rx - k.c * along, rz - k.s * along) - k.r; } else g = Math.hypot(x - k.x, z - k.z) - k.r; if (g < worst) worst = g; } return worst; };
    // (it sees what moves, not the walls: where it has leaned on something for a second, as in a niche beside a stair, it first steps back to the street)
    if (Math.hypot(me[0] - was[0], me[2] - was[1]) > 0.25) { was = [me[0], me[2]]; since = t; } else if (t - since > 1) { since = t; aside = t + 1; }
    const aim = t < aside && !beside ? [Math.sign(me[0]) * 1.2, me[2]] : [q[0], q[2]], to = [aim[0] - me[0], aim[1] - me[2]], far = Math.hypot(q[0] - me[0], q[2] - me[2]) || 1, dir = Math.atan2(to[0], to[1]); let best = null;
    for (const [a, sp] of [[0, 1], [0.5, 1], [-0.5, 1], [1, 1], [-1, 1], [1.57, 1], [-1.57, 1], [0, 0.4], [1.57, 0.4], [-1.57, 0.4], [0, 0], [2.4, 0.8], [-2.4, 0.8], [3.14, 0.8]]) {
      const vx = Math.sin(dir + a) * pace * sp, vz = Math.cos(dir + a) * pace * sp; let cost = 0;
      AHEAD.forEach((dt, i) => { const x = Math.max(-wide - 0.1, Math.min(wide + 0.1, me[0] + vx * dt)), z = me[2] + vz * dt, g = near(x, z, dt); if (g < 0) cost += (9 - i) * (1 - g * 2); else if (g < 0.3) cost += (0.3 - g) * 2; });
      const x1 = me[0] + vx, z1 = me[2] + vz; cost += Math.hypot(aim[0] - x1, aim[1] - z1) * 0.16 + Math.max(0, Math.abs(me[0] + vx * 0.4) - wide) * 4 + (beside ? 0 : Math.max(0, Math.abs(me[0] + vx * 0.4) - street) * 1.6) + (hold === a ? -0.12 : 0) + (round ? 0.5 * Math.max(0, wide - (me[0] + vx * 0.4) * side) : 0); if (!best || cost < best.cost) best = { cost, a, sp, vx, vz };
    }
    hold = best.a; const k = best.sp; if (!k) since = t; out.move = [Math.sin(dir + best.a) * k, -Math.cos(dir + best.a) * k]; if (near(me[0] + best.vx * 0.2, me[2] + best.vz * 0.2, 0.2) < -0.05) out.b = true; if (far < 0.6) out.move = [0, 0]; return out;
  };
}

// Feet for a wide land with people in it (Kawabe): it finds the way as they do (play/ways.js), over the bridge once there is one, and when what the quest names
// still waits to be brought it goes to whatever brings it (play/lead.js). Whoever need not be fought it rings to; or it goes up to them while they listen, and
// speaks; or it uses the staff. how: (name) => 'ring' | 'talk' | 'strike'.
export function wayfarerBot(o = {}) {
  // hands that put up what the story asks for: the thing is chosen, then places round about are looked at, the nearest first, until one will do
  const plots = { i: 0, at: -9 }, hands = (G, t, out) => { const R = G.raising, W = G.player.walker, T = R.things.find((q) => !R.up.includes(q) && q.e.name.toLowerCase() === String(G.quest[G.step].name).toLowerCase()) || R.things.find((q) => !R.up.includes(q)); if (!T || t - plots.at < 0.15) return out; plots.at = t; if (R.ghost?.T !== T) { R.choose(T); plots.i = 0; return out; } if (R.ghost.ok && R.ghost.fixed) return { ...out, press: 'a' }; const k = plots.i++, r = 8 + Math.sqrt(k) * 3.4, a = k * 2.4; R.point(W.x + Math.sin(a) * r, W.z + Math.cos(a) * r); return out; };
  const near = questerBot(), how = o.how || (() => 'ring'), buf = [0, 0, 0]; let goal = null, to = null, chosen = -9, asked = -9, rang = -9, spoke = -9, side = 1, aside = -9, mark = { t: 0, x: 0, z: 0 }; const seen = { waited: 0 };
  const bot = (G, t) => {
    const T = G.player, W = T?.walker, ways = G.folk?.ways, out = { move: [0, 0], a: false, b: false, camYaw: 0 }; if (!W || !ways) return near(G, t); const s = G.quest?.[G.step]; if (!s || s.need === 'wait') return out;
    const far = (q) => { const p = G.at(q); return Math.hypot(p[0] - W.x, p[2] - W.z); }, foe = (q) => q.hp != null && q.hp > 0 && !!q.c.bot;
    if (t - chosen > 0.5 || !goal || goal.gone) { chosen = t; const all = G.lead().sort((a, b) => far(a) - far(b)), can = all.filter((q) => ways.same(W.x, W.z, G.at(q)[0], G.at(q)[2])), L = can.length ? can : all, n = L[0] || null; if (n !== goal && !(goal && L.includes(goal) && far(goal) < far(n) + 6)) { goal = n; to = null; } if (!L.length) goal = null; } if (!goal) return near(G, t);
    if (s.need === 'build' && far(goal) < 26 && G.raising?.open) return hands(G, t, out);
    const p = G.at(goal), dx = p[0] - W.x, dz = p[2] - W.z, d = Math.hypot(dx, dz) || 1, go = (x, z, k = 1) => { const l = Math.hypot(x, z) || 1; return { ...out, move: [x / l * k, -z / l * k] }; };
    if (foe(goal) && d < 14) { const way = goal.c.calm && G.calm.can(T) ? how(goal.e.name) : 'strike';
      if (way !== 'strike' && d < T.c.bell.reach - 1.5) { if (way === 'talk' && goal.calm.hears > 0) { if (d < goal.c.talk.reach - 0.5) { if (t - spoke > 1) { spoke = t; return { ...out, press: 'a' }; } return out; } return go(dx, dz); } if (t - rang > T.c.bell.every + 0.05) { rang = t; return { ...out, b: true }; } return out; }
      if (way === 'strike' && d < 1.9) return { ...go(dx, dz, 0.25), a: true }; }
    if (s.need === 'talk' && goal.c.talk && d < goal.c.talk.reach - 0.6) { if (t - spoke > 0.8) { spoke = t; return { ...out, press: 'a' }; } return out; }
    if (d < 1.6 && Math.abs(p[1] - W.y) < 2.5) return go(dx, dz);
    if (!to || (Math.hypot(to[0] - p[0], to[1] - p[2]) > 2.5 && t - asked > 1.5)) { to = [p[0], p[2]]; asked = t; ways.want('the bot', p[0], p[2], 1.2, true); }
    const w = ways.next('the bot', W.x, W.z, buf); if (!w) { seen.waited += 1 / 60; if (t - asked < 4 && ways.busy()) return out; return near(G, t); }
    let [x, z] = w; if (t < aside) [x, z] = [x * 0.3 - z * side, z * 0.3 + x * side]; if (t - mark.t > 1) { if (Math.hypot(W.x - mark.x, W.z - mark.z) < 0.5 && t > aside) { aside = t + 0.6; side = -side; } mark = { t, x: W.x, z: W.z }; }
    return go(x, z);
  }; bot.seen = seen; return bot;
}

// Somebody on a surfboard: paddles for each wave, stands up as soon as the board has it, rides up and down its face, off the lip and out of the tube. How they ride is engine/surf/pilot.js, which says
// where on the wave they want to go; here that is put on the stick, which points as whoever looks from the shore sees it (engine/play/surf.js).
export function surferBot(o = {}) {
  const hands = createPilot({ bold: o.bold ?? 0.9 }); let ski = null;
  // (on a ski of their own: the stick steers, and forward of its middle is faster; in the air it is what a trick is done with)
  return (G, t) => { const R = G.player?.surf, out = { move: [0, 0], a: false, b: false, camYaw: 0 }; if (!R) return out; if (R.jet) { ski ||= createJetPilot({ bold: o.bold ?? 0.9, sea: G.surf.sea.waves }); const j = ski(R, G.surf.sea.now()); return { move: [j.steer, R.state === 'air' ? j.pitch : Math.max(-1, Math.min(1, (j.gas - 0.75) * 2))], a: j.a, b: j.b, camYaw: 0 }; } const i = hands(R, t), b = R.wave?.b || R.spot.b, on = i.along * (b.both ? R.side : 1), dx = b.Sx * on - b.Fx * i.up, dz = b.Sz * on - b.Fz * i.up, y = Math.atan2(b.Fx, b.Fz), c = Math.cos(y), s = Math.sin(y); return { move: [dx * c - dz * s, -(dx * s + dz * c)], a: i.a, b: i.b, camYaw: 0 }; };
}

// Somebody who rides down snow on a board (engine/play/slope.js): where to go and what to do comes from the same head as the riders nobody plays; here it goes through the stick and the two buttons
export function snowboarderBot() { return (G) => { const T = G.player, out = { move: [0, 0], a: false, b: false, camYaw: 0 }; if (!T?.slope) return out; const i = G.slope.pilot(T); return { move: [-i.steer, i.brake ? -1 : i.pitch || 0], a: !!i.a, b: !!i.b, camYaw: 0 }; }; }

// Somebody who flies under a wing (engine/play/air.js): off the edge at a run, from one thing that hangs in the air to the nearest next, by way of warm air where that is too high, and down where the quest ends
export function gliderBot() {
  const walks = questerBot(); let jumped = 0, want = null; return (G, t) => {
    const T = G.player, out = { move: [0, 0], a: false, b: false, camYaw: 0 }; if (!T || !G.air) return out; const H = T.walker, W = T.wing, left = [...G.things.values()].filter((q) => q.c.pickup && !q.gone && q.e.pos[1] > (H.y - 400)), end = [...G.things.values()].find((q) => /field|landing/i.test(q.e.name || ''));
    G.air.aim = () => { if (!want || want.gone) want = left.sort((a, b) => Math.hypot(a.e.pos[0] - H.x, a.e.pos[2] - H.z) - Math.hypot(b.e.pos[0] - H.x, b.e.pos[2] - H.z))[0] || null; const c = want; return c ? c.e.pos : end ? end.e.pos : null; };
    if (W) { const i = G.air.pilot(T); return { ...out, move: [-i.steer, i.pitch] }; }
    if (!left.length || (G.air.flights > 12)) return walks(G, t); const go = G.air.aim(), a = G.air.flights ? Math.atan2(go[0] - H.x, go[2] - H.z) : (T.e.rot?.[1] || 0) * Math.PI / 180, up = !H.grounded;      // (the first time straight off the edge they stand before; after that down the hill as they come)
    jumped = jumped ? 0 : 1; return { move: [Math.sin(a), -Math.cos(a)], a: false, b: up || Math.floor(t * 3) % 2 === 0 ? !!jumped : false, camYaw: 0 }; };
}

// Somebody who swims (engine/play/swim.js): into the water, to the nearest thing that lies under it and can be taken without running out of breath, up for air in good time, and to the quest's last place
export function diverBot() {
  const walks = questerBot(); let want = null, wet = false; return (G, t) => {
    const T = G.player, D = G.deep; if (!T || !D) return walks(G, t); const H = T.walker, W = T.swim, left = [...G.things.values()].filter((q) => q.c.pickup && !q.gone && q.e.pos[1] < D.level - 1), end = [...G.things.values()].find((q) => /chest|wreck/i.test(q.e.name || '') && q.e.pos[1] < D.level - 1), far = (q) => Math.hypot(q.e.pos[0] - H.x, q.e.pos[2] - H.z) + Math.max(0, D.level - q.e.pos[1]) * 4; if (W) wet = true;
    D.aim = () => { if (!want || want.gone) want = left.sort((a, b) => far(a) - far(b))[0] || (end && { e: end.e, gone: false }) || null; return want ? [want.e.pos[0], want.e.pos[1] + 0.1, want.e.pos[2]] : null; };
    if (W) { const i = D.pilot(T); return { move: [Math.sin(i.way) * i.go, -Math.cos(i.way) * i.go], a: i.down, b: i.up, camYaw: 0 }; } const to = D.aim(); if (!to) return walks(G, t); const a = Math.atan2(to[0] - H.x, to[2] - H.z); return { move: [Math.sin(a), -Math.cos(a)], a: false, b: false, camYaw: 0 }; };
}

// Somebody with two hands and a sense of time, for a song to tap along with (engine/play/taps.js): the button of each note as it is due, a few hundredths of a second early or late (o.loose), and
// one note in so many let go by (o.miss). A button is down for one step and up the next, so that every press is a new one.
export function drummerBot(o = {}) {
  let seed = o.seed || 7; const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296), miss = o.miss ?? 0.04, loose = o.loose ?? 0.03, plan = new Map(), down = { a: false, b: false };
  return (G) => { const T = G.taps, out = { move: [0, 0], a: false, b: false, camYaw: 0 }; if (!T) return out;
    for (const lane of [0, 1]) { const key = lane ? 'b' : 'a'; if (down[key]) { down[key] = false; continue; } const n = T.next(lane); if (!n) continue; if (!plan.has(n.k)) plan.set(n.k, rnd() < miss ? null : (rnd() * 2 - 1) * loose); const at = plan.get(n.k); if (at != null && n.in <= at + 1 / 120) { out[key] = true; down[key] = true; } }
    return out; };
}

// The hands that suit a game: those named (a template says which bot plays it), else by what kind of game it is. -> { id, why, make() }; id 'none': no bot knows how to play it
// Someone who finds what lies about in a place nobody has drawn a map of: under roofs, over bridges, on islands in the air. The ground is felt out once from where they stand, a step at a time (each new step is tried with a ray
// down and one ahead, so a floor under a roof is found and an edge is not stepped over); then it is the shortest way to whatever is nearest.
export function finderBot(o = {}) {
  const S = o.step || 0.7, UP = o.up || 0.62; let N = null, way = null, at = 0, mark = { t: 0, x: 0, z: 0 }, shove = null, tried = new Set();
  const feel = (G, body, from) => { const P = G.P, D = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]], cells = [], by = new Map(), key = (i, k, y) => `${i},${k},${Math.round(y / 1.4)}`, find = (i, k, y) => { for (const d of [0, 1.4, -1.4]) { const c = by.get(key(i, k, y + d)); if (c !== undefined && Math.abs(cells[c].y - y) < 1.1) return c; } return -1; }, put = (i, k, y) => { cells.push({ i, k, y, to: [], x: from[0] + i * S, z: from[2] + k * S }); by.set(key(i, k, y), cells.length - 1); return cells.length - 1; };
    put(0, 0, from[1]); for (let q = 0; q < cells.length && cells.length < (o.most || 30000); q++) { const c = cells[q]; for (const [a, b] of D) { const i = c.i + a, k = c.k + b, L = S * Math.hypot(a, b), h = P.ray([c.x + a * S, c.y + 1.25, c.z + b * S], [0, -1, 0], 2.6, body, true); if (!h) continue; const y = h.point[1]; if (Math.abs(y - c.y) > UP * Math.hypot(a, b)) continue; if (P.ray([c.x, c.y + 0.75, c.z], [a * S / L, (y - c.y) / L, b * S / L], L + 0.35, body, true)) continue; let n = find(i, k, y); if (n < 0) n = put(i, k, y); c.to.push([n, L + Math.abs(y - c.y)]); } } return cells; };
  const nearest = (p, most = 3) => { let b = -1, d = most; N.forEach((c, i) => { const e = Math.hypot(c.x - p[0], (c.y - p[1]) * 1.5, c.z - p[2]); if (e < d) { d = e; b = i; } }); return b; };
  // out from here over all of it, nearest first, until one of the places wanted is reached
  const seek = (a, goals) => { const D = new Float32Array(N.length).fill(1e9), back = new Int32Array(N.length).fill(-1), Q = [[a]], at = (d) => Math.round(d * 5); D[a] = 0; for (let g = 0; g < Q.length; g++) for (const c of Q[g] || []) { const d = D[c]; if (at(d) < g) continue; if (goals.has(c)) { const p = []; for (let i = c; i >= 0; i = back[i]) p.push(i); return p.reverse(); } for (const [n, l] of N[c].to) { const e = d + l + (N[n].to.length < 8 ? 0.7 : 0); if (e < D[n]) { D[n] = e; back[n] = c; (Q[Math.max(g, at(e))] ||= []).push(n); } } } return null; };
  return (G, t) => {
    const T = G.player, W = T?.walker, out = { move: [0, 0], a: false, b: false, camYaw: 0 }; if (!W || t < 0.4) return out; const me = [W.x, W.y, W.z], body = W.body.body; N ||= feel(G, body, me);
    const left = [...G.things.values()].filter((q) => !q.gone && q.c.pickup && q.c.pickup.give === 'score'); if (!left.length) return out; if (way && !left.some((q) => q.id === way.id)) way = null;
    if (!way) { const goals = new Map(); for (const q of left) { if (tried.has(q.id)) continue; const p = G.at(q), c = nearest([p[0], p[1] - 0.9, p[2]], 2.4); if (c >= 0) goals.set(c, q.id); } const a = nearest(me), p = a >= 0 ? seek(a, goals) : null; if (!p) { if (!tried.size || o.once) { o.lost = left.map((q) => `${q.id} at ${G.at(q).map((v) => v.toFixed(1))}`); return out; } tried.clear(); return out; } way = { id: goals.get(p.at(-1)), p, since: t }; at = 0; }
    const q = G.at(left.find((x) => x.id === way.id)); while (at < way.p.length - 1 && Math.hypot(N[way.p[at]].x - me[0], N[way.p[at]].z - me[2]) < 0.55) at++; const c = N[way.p[at]], last = at >= way.p.length - 1, to = last ? q : [c.x, c.y, c.z]; let dx = to[0] - me[0], dz = to[2] - me[2]; const k = Math.hypot(dx, dz) || 1; dx /= k; dz /= k;
    if (shove && t < shove.until) { dx = shove.x; dz = shove.z; out.b = shove.jump; } if (t - mark.t > 1.2) { if (Math.hypot(me[0] - mark.x, me[2] - mark.z) < 0.3) { const s = Math.sin(t * 7) > 0 ? 1 : -1; shove = { x: -dz * s, z: dx * s, jump: true, until: t + 0.5 }; if (t - way.since > 60) { tried.add(way.id); way = null; } } mark = { t, x: me[0], z: me[2] }; } if (way && t - way.since > 90) way = null;
    const slow = last ? 0.7 : 1; out.move = [dx * slow, -dz * slow]; return out;
  };
}

export { skipperBot };
export const BOTS = { skipper: () => skipperBot(), diver: diverBot, finder: () => finderBot(), quester: questerBot, slinger: slingerBot, runner: runnerBot, fighter: fighterBot, settler: settlerBot, driver: driverBot, boxer: boxerBot, housemate: () => turnerBot({ rooms: true }), rider: riderBot, carrier: () => carrierBot(), climber: () => climberBot(), wayfarer: () => wayfarerBot(), surfer: () => surferBot(), snowboarder: () => snowboarderBot(), glider: () => gliderBot(), drummer: () => drummerBot() };
export function handsFor(doc, named = null) {
  const hands = (id, why) => ({ id, why, make: BOTS[id] || (() => () => ({})) }), k = controls(doc).kind, g = doc.settings.game, all = doc.order.map((id) => doc.entities[id]); if (named && BOTS[named]) return hands(named, 'the bot this game came with');
  if (all.some((e) => e.c?.player && e.c.swim) && all.some((e) => e.kind === 'item:pearl')) return hands('diver', 'the player swims, and pearls lie on the bed');
  if (all.some((e) => e.c?.player && e.c.wing)) return hands('glider', 'the player has a wing');
  if (all.some((e) => e.c?.player && e.c.snowboard)) return hands('snowboarder', 'the player rides a snowboard');
  if (g.goal === 'song') return hands('drummer', 'the goal is a song to tap along with');
  if (g.goal === 'grow') return hands('settler', 'the goal is to grow a settlement'); if (k === 'sling') return hands('slinger', 'the player throws'); if (k === 'drive' && g.goal === 'quest' && all.some((e) => e.c?.player && e.c.sail)) return hands('skipper', 'the player has a boat, and a quest'); if (k === 'drive' || k === 'fly') return hands(g.goal === 'quest' ? 'carrier' : 'driver', 'the player drives or flies');
  if (k === 'walk' && all.some((e) => e.c?.zone) && all.some((e) => e.c?.player && e.c.shoot)) return hands('fighter', 'there is a ring, and the player shoots'); if (k === 'walk' && doc.settings.camera.mode === 'side') return hands('runner', 'the game is seen from the side');
  if (k === 'walk' && all.some((e) => e.c?.player && e.c.fight)) return hands('boxer', 'the player fights with hands and feet'); if (k === 'walk' && g.goal === 'quest' && all.some((e) => e.c?.lives)) return hands('wayfarer', 'the goal is a quest in a place where people live, whose ways are known');
  if (k === 'walk' && g.goal !== 'none') return hands('quester', 'the player walks'); return hands('none', 'no bot knows how to play this kind of game');
}

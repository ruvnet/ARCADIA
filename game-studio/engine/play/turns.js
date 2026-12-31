// Fights that are played in turns. A world whose game settings ask for it (game.turns) is walked through as ever, until somebody
// who means harm sees the player. Then everything holds still, and those who are in it act one after another. Each has a number
// of points to spend: one for every metre walked, some for a blow or a shot. What a thing would cost and how likely it is are
// known before it is done. How likely falls with distance, and with whatever stands in between: that is cover.
//
//   const F = createTurns(G, kit)     F.step(dt, input) -> true while a fight is on (it then says what everybody in it means to do)
//   F.on    F.state() -> what a screen should show, or null    F.rev: goes up whenever what is drawn on the ground has changed
//   the player's part, by whatever they have to hand:
//     F.look(point, id)   what would it be to walk there, or to go for that one? (a finger put down once, a mouse passing over)
//     F.tap(point, id)    the same, and done if it was already being looked at
//     F.choose(kind)      with what: 'shoot' | 'strike' | 'kick' | 'swing'       F.act()  do it to whoever is chosen       F.end()  the turn is over
//     (or the stick: whoever is played walks where it points for as long as the points last)
//
// kit: what the game (game.js) lends it: { host, rnd, at, radius, thingOf, bodyOf, bots, bolts, fx, hurt }
import { createBoard } from './board.js';
import { angDiff } from './walker.js';
import { clamp } from '../math.js';

// What can be done, and what it costs. off: how much less (or more) likely than whoever does it aims; power: what a hit is worth
// before their own strength is counted. A blow is a filmed move for one who Fights, a swing of the staff for one who carries one.
export const ACTS = {
  shoot: { label: 'Shoot', cost: 4 },
  strike: { label: 'Strike', cost: 3, off: 12, power: 2, move: 'overhand' },
  kick: { label: 'Kick', cost: 5, off: -6, power: 4, move: 'spin' },
  swing: { label: 'Swing', cost: 3, off: 10, power: 2 },
  hit: { label: 'Hit', cost: 3, off: 6 },
};
export const NEAR = 0.42;      // the gap between two people at which a blow can be struck, in metres
const SEE = 0.25, JOIN = 13;      // how often it is looked whether anybody has seen the player, in seconds; how far off others still come in

export function createTurns(G, kit) {
  const { host, rnd, at, radius, thingOf, bodyOf, bots, bolts, fx, hurt } = kit, P = host.P, board = createBoard(P);
  const F = { on: false, rev: 0, round: 0, order: [], who: null, points: 0, max: 0, rest: 0 };
  let i = -1, look = 0, wait = 0, job = null, still = 0, here = null, plan = null, aim = null, kind = null, tries = 0, moved = false;
  const own = (T, k, d) => T.c.turn?.[k] ?? d, mine = (T) => T === G.player, flat = (a, b) => Math.hypot(a[0] - b[0], a[2] - b[2]);
  const alive = (T) => !!T && !T.gone && !T.asleep && (T.hp == null || T.hp > 0) && !T.walker?.down;
  const called = (T, k) => (k === 'shoot' ? own(T, 'shot', '') : k === 'strike' || k === 'swing' || k === 'hit' ? own(T, 'blow', '') : '') || ACTS[k].label;      // (a world may have its own words for them: Throw, Umbrella)
  const kinds = (T) => [...(T.c.shoot ? ['shoot'] : []), ...(T.walker?.mover ? ['strike', 'kick'] : T.walker?.armed && mine(T) ? ['swing'] : !T.c.shoot && (T.c.bot?.damage || 0) > 0 ? ['hit'] : [])];
  const foes = (T) => (mine(T) ? F.order.filter((O) => O !== T && alive(O)) : alive(G.player) ? [G.player] : []);
  const crowd = (T) => [...G.things.values()].filter((O) => O !== T && O.walker && !O.gone).map((O) => [O.walker.x, O.walker.z, radius(O)]);

  // How much of somebody can be seen from a place: six lines, from the eyes there to six points on them. open: 0 (nothing) to 1.
  function sight(T, O, from = at(T)) {
    const eye = [from[0], from[1] + T.size[1] * 0.88, from[2]], q = at(O), dx = q[0] - from[0], dz = q[2] - from[2], d = Math.hypot(dx, dz) || 1, sx = -dz / d * 0.19, sz = dx / d * 0.19, clear = [], shut = [];
    for (const h of [0.86, 0.6, 0.3]) for (const s of [-1, 1]) {
      const t = [q[0] + sx * s, q[1] + O.size[1] * h, q[2] + sz * s], v = [t[0] - eye[0], t[1] - eye[1], t[2] - eye[2]], l = Math.hypot(v[0], v[1], v[2]) || 1, hit = P.ray(eye, [v[0] / l, v[1] / l, v[2] / l], l, bodyOf(T), true);
      if (!hit || thingOf(hit.owner) === O) clear.push(t); else shut.push(t);
    }
    return { open: clear.length / 6, clear, shut };
  }
  F.sight = sight;
  // What it would be for T to do one thing to O: { kind, label, cost, walk (metres first), chance, cover, damage, can, why }
  function offer(T, O, k, from = at(T), reach = here) {
    const A = ACTS[k], q = at(O), d = flat(from, q), skill = own(T, 'aim', 75), points = T === F.who ? F.points : own(T, 'points', 8);
    if (k === 'shoot') {
      const s = sight(T, O, from), far = d > T.c.shoot.range, chance = clamp(Math.round(skill * (0.35 + 0.65 * s.open) - Math.max(0, d - 3) * 2), 5, 95), can = s.open > 0 && !far && points >= A.cost;
      return { kind: k, label: called(T, k), cost: A.cost, walk: 0, chance: s.open > 0 && !far ? chance : 0, cover: 1 - s.open, damage: T.c.shoot.damage, can, why: can ? '' : s.open <= 0 ? 'Out of sight' : far ? 'Too far' : 'Not enough points', s };
    }
    const gap = radius(T) + radius(O) + NEAR, damage = k === 'hit' ? T.c.bot.damage : A.power * (T.c.fight?.power ?? 1); let walk = 0, to = null;
    if (d > gap || Math.abs(q[1] - from[1]) > 0.7) {      // somebody to be walked up to first: the nearest place from which they can be reached
      let bd = 1e9; if (reach) for (const n of reach.squares) if (Math.hypot(n.x - q[0], n.z - q[2]) <= gap && Math.abs(n.y - q[1]) < 0.7 && n.d < bd) { bd = n.d; to = n; }
      walk = to ? to.d : 1e9;
    }
    const cost = A.cost + Math.min(99, walk), can = walk < 1e9 && points + 1e-6 >= cost;
    return { kind: k, label: called(T, k), cost, walk: Math.min(99, walk), to, chance: clamp(Math.round(skill + A.off), 5, 95), cover: 0, damage, can, why: can ? '' : walk >= 1e9 || walk > points ? 'Too far' : 'Not enough points' };
  }
  F.offer = offer;

  // ------------------------------------------------------------------------------------------------ the course of a fight
  const settle = () => { here = F.who && alive(F.who) && F.points > 0.05 ? board.reach(at(F.who), F.points, crowd(F.who)) : null; F.rev++; };      // where whoever is up can still get to
  const pick = () => {      // whom the player would go for, with nothing chosen: whoever is likeliest to be hit
    const T = F.who; if (!mine(T)) return; const list = foes(T); if (!aim || !alive(aim) || !list.includes(aim)) { aim = null; let b = -1; for (const O of list) for (const k of kinds(T)) { const o = offer(T, O, k), v = (o.can ? 1000 : 0) + o.chance - flat(at(T), at(O)); if (v > b) { b = v; aim = O; } } }
    const own = kinds(T); if (!own.includes(kind)) kind = null; if (aim) { const o = kind && offer(T, aim, kind); if (!kind || (!o.can && own.some((k) => offer(T, aim, k).can))) kind = own.map((k) => offer(T, aim, k)).sort((a, b) => (b.can - a.can) || b.chance * b.damage - a.chance * a.damage)[0]?.kind || null; }
  };
  function begin(by) {
    const all = bots.filter((T) => alive(T) && T.walker && (T.c.bot.damage || 0) > 0 && (T === by || (flat(at(T), at(G.player)) < JOIN && (sight(T, G.player).open > 0 || flat(at(T), at(by)) < (T.c.bot.mode === 'chase' ? 9 : 4)))));      // (whoever is near the one who saw comes in too; one set to chase hears it from further off)
    F.order = [G.player, ...all].map((T) => ({ T, n: own(T, 'first', 5) + rnd() * 0.9 + (mine(T) ? 0.05 : 0) })).sort((a, b) => b.n - a.n).map((v) => v.T);
    F.on = true; F.round = 1; F.count = all.length; i = -1; job = null; aim = null; kind = null; plan = null; board.forget(); for (const T of F.order) { T.intent = null; T.walker.emote = null; }
    fx('fight', by, { n: all.length }); next();
  }
  function next() {
    job = null; plan = null; moved = false; tries = 0; if (!F.on) return;
    if (!F.order.some((T) => !mine(T) && alive(T))) { stop(); return; }
    for (let n = 0; n <= F.order.length; n++) { i++; if (i >= F.order.length) { i = 0; F.round++; join(); } if (alive(F.order[i])) break; }
    F.who = F.order[i]; F.max = F.points = own(F.who, 'points', 8); wait = mine(F.who) ? 0.15 : 0.7; board.forget(); settle(); pick(); fx('turn', F.who, { round: F.round, mine: mine(F.who) });
  }
  function join() { for (const T of bots) if (!F.order.includes(T) && alive(T) && T.walker && (T.c.bot.damage || 0) > 0 && flat(at(T), at(G.player)) < Math.min(JOIN, T.c.bot.sight) && sight(T, G.player).open > 0) { F.order.push(T); F.count++; } }
  function stop(rest = 0.6) { if (!F.on) return; F.on = false; F.who = null; F.rest = rest; job = null; plan = null; here = null; aim = null; for (const T of F.order) { T.intent = null; if (T.walker) { T.walker.face = null; T.walker.wary = false; } } F.order = []; F.rev++; fx('fight-over', null, { rounds: F.round }); }
  F.stop = stop;
  F.end = () => { if (F.on && mine(F.who) && !job) next(); };

  // ------------------------------------------------------------------------------------------------ doing something
  const walkTo = (points) => ({ do: 'walk', points: points.slice(1), n: 0, stuck: 0 });
  function perform(T, O, k) {      // to T's list of things to do: walk up if need be, turn, and strike or shoot. Whether it lands is settled now.
    const o = offer(T, O, k); if (!o.can) return false; const list = [];
    if (o.to) { const p = here.path(o.to.x, o.to.z, 0.05); if (!p) return false; list.push(walkTo(p.points)); }
    const lands = rnd() * 100 < o.chance; list.push({ do: 'aim', O }, { do: k === 'shoot' ? 'shoot' : 'blow', k, O, lands, damage: o.damage, cost: ACTS[k].cost, s: o.s }); job = { list, at: 0, t: 0 }; plan = null; F.rev++; return true;
  }
  // where a shot is sent. One that lands goes to a part of them that can be seen; one that misses goes into what hides them, if something does, or past them
  function sendShot(T, w) {
    const p = at(T), q = at(w.O), s = sight(T, w.O), y = p[1] + T.size[1] * 0.62, d = flat(p, q) || 1, c = T.c.shoot; let to;
    if (w.lands) to = s.clear[Math.floor(rnd() * s.clear.length)] || [q[0], q[1] + w.O.size[1] * 0.6, q[2]];
    else if (s.shut.length && rnd() < 0.7) to = s.shut[Math.floor(rnd() * s.shut.length)];
    else { const side = (rnd() < 0.5 ? -1 : 1) * (0.55 + rnd() * 0.35); to = [q[0] - (q[2] - p[2]) / d * side, q[1] + w.O.size[1] * (0.7 + rnd() * 0.4), q[2] + (q[0] - p[0]) / d * side]; }
    const v = [to[0] - p[0], to[1] - y, to[2] - p[2]], l = Math.hypot(v[0], v[1], v[2]) || 1, r = radius(T) + 0.3, dir = v.map((n) => n / l), from = [p[0] + dir[0] * r, y + dir[1] * r, p[2] + dir[2] * r];
    bolts.push({ pos: from, vel: dir.map((n) => n * c.speed), left: w.lands ? 9 : (l + 6) / c.speed, by: T, damage: w.damage, looks: c.looks, fate: { O: w.O, lands: w.lands, gone: l - r } }); T.shotAt = G.time; fx('shot', T, { pos: from.slice() });
  }
  // a hit that was settled beforehand: what it does to whoever took it
  function lands(T, O, n, heavy) {
    O.safe = 0; const p = at(T), q = at(O), yaw = Math.atan2(p[0] - q[0], p[2] - q[2]); hurt(O, n, T); fx('odds', O, { hit: true, n }); const W = O.walker; if (!W || O.gone || W.down) return;
    if (W.mover) W.takes(heavy ? 'reel' : 'flinch', yaw); else { const d = flat(p, q) || 1; W.knock((q[0] - p[0]) / d * 1.5, 1.2, (q[2] - p[2]) / d * 1.5, 0.18); }
  }
  const misses = (T, O) => { fx('odds', O, { hit: false }); fx('miss', T, { by: O.e.name }); };
  // game.js tells of a blow at the moment it would land (a filmed move, a swing of the staff), and of a bolt in flight
  F.landed = (T, h) => { const w = job?.list[job.at]; if (!w || w.do !== 'blow' || w.told || T !== F.who) return; if (h?.power != null && T.walker.mover?.due?.() > 0 && isFinite(T.walker.mover.due())) return;      // (a move with two blows in it counts by its last)
    w.told = true; if (w.lands) { T.walker.mover?.hold(0.08); w.O.walker?.mover?.hold(0.06); lands(T, w.O, w.damage, w.k === 'kick'); fx('strike', T, { n: 1 }); } else misses(T, w.O); };
  // -> true when the bolt is spent
  F.flies = (b, dt) => { const f = b.fate; f.gone -= Math.hypot(b.vel[0], b.vel[1], b.vel[2]) * dt; if (f.gone > 0 || f.done) return false; f.done = true; if (f.lands) { lands(b.by, f.O, b.damage, false); fx('thud', null, { pos: b.pos.slice() }); return true; } misses(b.by, f.O); return false; };

  // one step of what is being done; true when all of it is
  function working(dt) {
    const T = F.who, W = T.walker, w = job.list[job.at]; if (!w) return true; job.t += dt; const on = () => { job.at++; job.t = 0; };
    if (w.do === 'walk') {
      const p = w.points[w.n]; if (!p) { on(); return false; } const dx = p[0] - W.x, dz = p[2] - W.z, d = Math.hypot(dx, dz), last = w.n === w.points.length - 1;
      if (d < (last ? 0.07 : 0.16)) { w.n++; return false; } w.stuck = Math.hypot(W.x - W.px, W.z - W.pz) < 0.004 ? w.stuck + dt : 0; if (w.stuck > 0.7 || job.t > 14) { on(); return false; }
      const k = Math.min(1, last ? Math.max(0.3, d * 2.4) : 1) / d; T.intent = { move: [dx * k, -dz * k], a: false, b: false, camYaw: 0 }; return false;
    }
    const q = at(w.O), p = at(T), yaw = Math.atan2(q[0] - p[0], q[2] - p[2]);
    if (w.do === 'aim') { W.face = yaw; if ((Math.abs(angDiff(yaw, W.yaw)) < 0.12 && job.t > 0.12) || job.t > 0.7) on(); return false; }
    if (!w.begun) {
      w.begun = true; F.points -= w.cost; F.rev++;
      if (w.do === 'shoot') sendShot(T, w); else if (W.mover) W.do(ACTS[w.k].move, { aim: yaw }); else if (w.k === 'swing') { W.st = 'free'; W.cdA = 0; W.strike(); } else { W.st = 'attack'; W.t = 0; W.dur = 0.4; W.combo = 0; W.hitDone = true; w.late = 0.16; }
      return false;
    }
    if (w.late != null && (w.late -= dt) <= 0) { w.late = null; F.landed(T, {}); }
    // somebody who is going to be missed gets out of the way in time
    if (w.do === 'blow' && !w.lands && !w.ducked && W.mover && w.O.walker?.mover && W.mover.due() < 0.3) { w.ducked = true; w.O.walker.do(rnd() < 0.6 ? 'duck' : 'block', { aim: Math.atan2(p[0] - q[0], p[2] - q[2]), rate: 1.4 }); }
    const busy = w.do === 'shoot' ? bolts.some((b) => b.fate && !b.fate.done) : W.st !== 'free' || !w.told, other = w.O.walker && !w.O.gone && !w.O.walker.down && w.O.walker.st === 'move';
    if ((!busy && !other && job.t > 0.45) || job.t > 4) { if (!w.told && w.do === 'blow') { w.told = true; if (w.lands) lands(T, w.O, w.damage, false); else misses(T, w.O); } W.face = null; on(); }
    return false;
  }

  // ------------------------------------------------------------------------------------------------ those who decide for themselves
  // What is a blow worth to them: how likely, times how much of what is left it takes. A shooter also looks whether there is a
  // better place to shoot from: one where more of the player is seen, and less of itself.
  function think(T) {
    const O = G.player; if (!alive(O) || tries++ > 5) { next(); return; }
    const worth = (o) => o.chance / 100 * Math.min(1, o.damage / Math.max(1, O.hp ?? 1)) * (o.damage >= (O.hp ?? 99) ? 1.6 : 1); let best = null;
    for (const k of kinds(T)) { const o = offer(T, O, k); if (o.can) { const v = worth(o) / Math.max(3, o.cost) * 8; if (!best || v > best.v) best = { v, k }; } }
    if (T.c.shoot && here && !moved) {
      const hidden = (n) => 1 - sight(O, T, at(O), n).open, c = ACTS.shoot.cost, list = here.squares.filter((n) => n.d + c <= F.points && Math.hypot(n.x - at(O)[0], n.z - at(O)[2]) > 2), every = Math.max(1, Math.ceil(list.length / 36)); let spot = null, sv = -1;
      const now = offer(T, O, 'shoot'), base = now.can ? worth(now) : 0;
      for (let q = Math.floor(rnd() * every); q < list.length; q += every) { const n = list[q], o = offer(T, O, 'shoot', [n.x, n.y, n.z]); if (!o.chance) continue; const v = worth({ ...o }) - n.d * 0.012 + coverAt(O, T, n) * 0.14; if (v > sv) { sv = v; spot = n; } }
      if (spot && sv > base + 0.05) { moved = true; const p = here.path(spot.x, spot.z, 0.05); if (p) { job = { list: [walkTo(p.points)], at: 0, t: 0 }; return; } }
    }
    if (best && perform(T, O, best.k)) return;
    // nothing to be done from here: closer, by the way that is walked and not the way the crow flies
    if (!moved && F.points > 0.8) { moved = true; const far = board.reach(at(T), 30, crowd(T).filter((c) => Math.hypot(c[0] - at(O)[0], c[1] - at(O)[2]) > 0.1)), p = far.path(at(O)[0], at(O)[2], 1.6); if (p && p.metres > 1.4) { const cut = clip(p.points, Math.min(F.points - 0.1, p.metres - 1.1)); if (cut.length > 1) { job = { list: [walkTo(cut)], at: 0, t: 0 }; return; } } }
    next();
  }
  // how well a place hides T from whoever stands where O is, 0..1
  function coverAt(O, T, n) { const eye = at(O), y = eye[1] + O.size[1] * 0.88; let shut = 0; for (const h of [0.86, 0.6, 0.3]) { const v = [n.x - eye[0], n.y + T.size[1] * h - y, n.z - eye[2]], l = Math.hypot(v[0], v[1], v[2]) || 1, hit = P.ray([eye[0], y, eye[2]], v.map((a) => a / l), l, bodyOf(O), true); if (hit && !hit.walker) shut++; } return shut / 3; }
  const clip = (pts, metres) => { const out = [pts[0]]; let left = metres; for (let n = 1; n < pts.length && left > 0.05; n++) { const a = pts[n - 1], b = pts[n], l = flat(a, b); if (l <= left) { out.push(b); left -= l; } else { const k = left / l; out.push([a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k]); left = 0; } } return out; };

  // ------------------------------------------------------------------------------------------------ the player's part
  const free = () => F.on && mine(F.who) && !job && wait <= 0;
  F.look = (point, id) => {
    if (!free()) return null; const T = id != null ? G.things.get(String(id)) : null;
    if (T && foes(F.who).includes(T)) { if (aim !== T) { aim = T; kind = null; pick(); F.rev++; } plan = null; return { foe: T.id }; }
    if (!point) { if (plan) { plan = null; F.rev++; } return null; }
    const p = here && here.path(point[0], point[2]); if (!p) { if (plan) { plan = null; F.rev++; } return null; } if (!plan || flat(plan.points[plan.points.length - 1], p.points[p.points.length - 1]) > 0.05) { plan = p; F.rev++; } return { walk: p.metres };
  };
  F.tap = (point, id) => {
    if (!free()) return false; const was = plan && plan.points[plan.points.length - 1], who = aim, r = F.look(point, id); if (!r) return false;
    if (r.foe) return who === aim && F.asked === aim.id ? F.act() : ((F.asked = aim.id), false); F.asked = null;
    if (was && flat(was, plan.points[plan.points.length - 1]) < 0.55) return F.go(); return false;
  };
  F.go = () => { if (!free() || !plan) return false; job = { list: [walkTo(plan.points)], at: 0, t: 0 }; plan = null; F.rev++; return true; };
  F.choose = (k) => { if (free() && kinds(F.who).includes(k)) { kind = k; F.rev++; return true; } return false; };
  F.act = () => { if (!free()) return false; pick(); F.asked = null; return !!(aim && kind) && perform(F.who, aim, kind); };

  // ------------------------------------------------------------------------------------------------ one step
  F.step = (dt, inp) => {
    if (!F.on) {
      if (F.rest > 0) { F.rest -= dt; return false; } if (!alive(G.player) || !G.player.walker || G.floored > 0) return false; if ((look -= dt) > 0) return false; look = SEE;
      for (const T of bots) if (alive(T) && T.walker && (T.c.bot.damage || 0) > 0 && T.c.bot.foe !== 'nobody' && flat(at(T), at(G.player)) < T.c.bot.sight && Math.abs(at(T)[1] - at(G.player)[1]) < 3 && sight(T, G.player).open > 0) { begin(T); return true; }
      return false;
    }
    if (!alive(G.player)) { stop(3); return false; }
    for (const T of F.order) { T.intent = { move: [0, 0], a: false, b: false, camYaw: 0 }; const W = T.walker; if (W && alive(T)) { const near = foesOf(T); W.wary = !!near && near.d < 2.6 && !(T === F.who && job?.list[job.at]?.do === 'walk'); if (T !== F.who || !job) W.face = near && near.d < 9 && T.intent.move[0] === 0 ? near.yaw : null; } }
    const T = F.who; if (!alive(T)) { next(); return true; } const W = T.walker, went = Math.hypot(W.x - W.px, W.z - W.pz);
    if (wait > 0) { wait -= dt; return true; }
    if (job) {
      const w = job.list[job.at]; if (w?.do === 'walk') { F.points = Math.max(0, F.points - went); W.face = null; }
      if (working(dt)) { job = null; if (!F.on) return true; settle(); pick(); wait = mine(T) ? 0.05 : 0.35; }
      return true;
    }
    if (mine(T)) {
      const go = Math.hypot(inp.move[0], inp.move[1]) > 0.08;
      if (go && F.points > 0.03) { T.intent = { move: inp.move.slice(), a: false, b: false, camYaw: inp.camYaw || 0 }; W.face = null; plan = null; F.points = Math.max(0, F.points - went); still = 0; moved = true; }
      else if (moved) { F.points = Math.max(0, F.points - went); if ((still += dt) > 0.18) { moved = false; settle(); pick(); } }
      if (F.points < 0.5 && !kinds(T).length && !moved) next();
      return true;
    }
    think(T); return true;
  };
  const foesOf = (T) => { const p = at(T); let b = null; for (const O of foes(T)) { const q = at(O), d = flat(p, q); if (!b || d < b.d) b = { d, yaw: Math.atan2(q[0] - p[0], q[2] - p[2]) }; } return b; };

  // ------------------------------------------------------------------------------------------------ what a screen should show
  F.focus = () => (F.on && F.who ? F.who : null);
  // the middle of whoever is in it and near enough to whoever is up, for a camera that should show both
  F.middle = () => { if (!F.on || !F.who) return null; const p = at(F.who); let x = 0, z = 0, n = 0; for (const T of F.order) { if (!alive(T)) continue; const q = at(T); if (flat(p, q) < 12) { x += q[0]; z += q[2]; n++; } } return n ? [x / n, z / n] : null; };
  F.ready = free; F.aimed = () => (F.on && mine(F.who) && aim && alive(aim) ? aim : null);
  F.ground = () => (F.on && mine(F.who) && !job && wait <= 0 ? { edge: here ? here.edge() : [], path: plan ? plan.points : null } : null);
  F.state = () => {
    if (!F.on) return null; const T = F.who, me = mine(T), up = me && !job && wait <= 0, acts = up && aim ? kinds(T).map((k) => { const o = offer(T, aim, k); return { kind: k, label: o.label, cost: Math.ceil(o.cost - 1e-6), chance: o.chance, damage: o.damage, cover: o.cover, walk: o.walk, can: o.can, why: o.why, on: k === kind }; }) : [];
    return { round: F.round, mine: me, ready: up, who: { id: T.id, name: T.e.name || '' }, points: F.points, max: F.max, plan: plan ? { metres: plan.metres, cost: Math.ceil(plan.metres - 1e-6) } : null,
      order: F.order.filter(alive).map((O) => ({ id: O.id, name: O.e.name || '', mine: mine(O), hp: O.hp ?? null, max: O.maxHp ?? null, now: O === T })), aim: up && aim ? { id: aim.id, name: aim.e.name || '' } : null, acts,
      odds: up ? foes(T).map((O) => { const l = kinds(T).map((k) => offer(T, O, k)).filter((o) => o.can), k = (O === aim && l.find((o) => o.kind === kind)) || l.sort((a, b) => b.chance - a.chance)[0]; return { id: O.id, chance: k ? k.chance : 0, cover: k ? k.cover : 0, on: O === aim }; }) : [] };
  };
  return F;
}

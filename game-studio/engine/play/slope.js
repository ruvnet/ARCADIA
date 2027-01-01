// Riding down a mountain on a board, as a part of a game: whoever has the behaviour Snowboards stands on one from the start (../slope/ride.js says how it goes), and what they do on it is named and counted as
// on a wave (../surf/tricks.js). The game (game.js) makes one of these if its world has such a rider, and asks it once a step. It wraps what the buttons say, what stands on the screen and where the camera looks.
//
//   G.slope.step(dt, inp)      T.slope: on a person, how they ride, with T.slope.card: what they have scored      G.slope.riders      G.slope.slides: the avalanches (../slope/avalanche.js)
//
// The hands. The stick steers; forward is a tuck, back is the brake. The action button, held, crouches, and let go, jumps. In the air the stick turns and tips them over, and the second button takes hold of
// the board. Things on the slope: kickers and rails are used by riding at them; a finish ends the run.
import { createRide } from '../slope/ride.js';
import { featuresOf } from '../slope/features.js';
import { createAvalanche } from '../slope/avalanche.js';
import { airOf, createTally } from '../surf/tricks.js';
import { clamp } from '../math.js';

const RAD = Math.PI / 180, wrap = (a) => a - Math.PI * 2 * Math.round(a / (Math.PI * 2)), num = (n) => Math.round(n).toLocaleString('en');
export function createSloping(G, o) {
  const { list, at, fx, P, terrain, rules } = o, land = (x, z) => (terrain ? (terrain.faceAt || terrain.heightAt)(x, z) : 0), things = list.filter((T) => /^slope:/.test(T.e.kind)).map((T) => T.e), features = featuresOf(things, land), ends = things.filter((e) => e.kind === 'slope:finish');
  const S = { riders: [], slides: [], features, done: false }, run = terrain?.places?.run || null, session = rules.goal === 'session';
  // what is solid on the way: trees, rocks, houses. (The ground is no wall, and neither is what is ridden on)
  const hits = (T) => (p, d, far) => { const h = P.ray(p, d, far, T.walker.body?.body, true, false); if (!h || (h.normal && h.normal[1] > 0.6)) return false; const id = h.owner?.docId || h.owner?.data?.id, e = id && o.things.get(id)?.e; return !!e && !/^slope:/.test(e.kind) && e.kind !== 'ground'; };
  const tell = (text, secs = 3) => { G.said = { text, until: G.time + secs, t: G.time }; };
  for (const T of list) { if (!T.c.snowboard || !T.walker) continue; const p = at(T), R = createRide({ height: land, x: p[0], z: p[2], yaw: (T.e.rot?.[1] || 0) * RAD, features, hits: hits(T) }); T.slope = R; R.card = { tally: createTally(), last: null, done: {}, falls: 0, t0: null, rail: null }; R.home = [p[0], p[2], R.yaw]; S.riders.push(T); carry(T, true); }
  if (!S.riders.length) return null;
  for (const e of things) if (e.kind === 'slope:snowpack') { const q = e.p || {}, A = createAvalanche({ x: e.pos[0], z: e.pos[2], yaw: (e.rot?.[1] || 0) * RAD, wide: q.wide ?? 90, pace: q.pace ?? 17, height: land, seed: S.slides.length }); A.e = e; A.near = q.near ?? 45; S.slides.push(A); }
  function carry(T, now) { const R = T.slope, H = T.walker; H.px = now ? R.x : H.x; H.py = now ? R.y : H.y; H.pz = now ? R.z : H.z; H.x = R.x; H.y = R.y; H.z = R.z; H.vx = R.vx; H.vy = 0; H.vz = R.vz; H.yaw = R.yaw + R.spin; H.amp = 0; H.grounded = true; H.surf = true; }

  // ---- what is done, named and counted
  function did(T, key, name, weight, opt = {}) {
    const C = T.slope.card, n = (C.done[key] || 0) + 1; C.done[key] = n; const v = weight * (n > 3 ? 0.6 : n > 1 ? 0.85 : 1); if (v < 0.04) return; const trick = opt.trick !== false, points = C.tally.did(name, v, G.time, { trick, hold: opt.hold });
    if (trick || points >= 200) C.last = { name: name + (opt.more || ''), t: G.time, v, points, k: key, trick, air: false, say: true }; fx('move', T, { move: name, k: key, v: +v.toFixed(2) });
  }
  const WHY = { hit: 'Into something solid', across: 'The board came down across the way', over: 'Not round in time', hard: 'Too flat and too hard', snow: 'The snow has them' };
  function heard(T, e) {
    const R = T.slope, C = R.card, me = T === G.player;
    if (e.k === 'go') { C.t0 ??= G.time; fx('ride-on', T); } else if (e.k === 'off') fx('jump', T, { pop: e.pop });
    else if (e.k === 'down' || e.k === 'on') { const A = airOf(e), real = !e.hop || e.spin || e.flip || e.grabs.length; if (A.weight > 0 && real) did(T, A.name, A.name, A.weight, { more: e.k === 'on' ? ', to rail' : e.clean ? '' : ', only just', trick: !!(e.spin || e.flip || e.grabs.length || e.high > 2) }); if (e.k === 'on') fx('rail', T); else fx('landed', T, { snow: true, clean: e.clean, hard: e.hard }); }
    else if (e.k === 'rail' && e.secs > 0.25) did(T, 'rail', R.slid ? 'Boardslide' : 'Fifty-fifty', 0.9 + e.secs * 0.8, { more: `, ${e.secs.toFixed(1)} s` });
    else if (e.k === 'lost') { C.falls++; const gone = C.tally.fell(G.time); fx('fell', T, { why: e.why }); if (gone) fx('combo-lost', T, { points: gone }); if (me) tell(`${WHY[e.why] || 'Down'}${gone ? `. ${num(gone)} lost` : ''}`, 2.4); }
  }
  // ---- whoever is not played: down the middle of the run, or the steepest way, jumping where there is something to jump
  function pilot(T, dt) {
    const R = T.slope, ahead = 12 + R.speed * 0.9, skill = T.c.snowboard?.bold ?? 0.7; let tx, tz; const M = R.mind ||= { t: 0, plan: null, off: (S.riders.indexOf(T) - 0.5) * 5 };
    if (run) { tz = R.z - ahead; const [cx, w] = run(tz); tx = cx + clamp(M.off, -w * 0.5, w * 0.5); const k = features.find((f) => f.z < R.z - 6 && f.z > R.z - 70 && Math.abs(f.x - R.x) < 14 + (R.z - f.z) * 0.25); if (k) { const on = R.z - k.z; if (on > 18) { tx = k.x + Math.sin(k.yaw + Math.PI) * 12; tz = k.z + Math.cos(k.yaw + Math.PI) * 12; } else { tx = k.x + Math.sin(k.yaw) * 6; tz = k.z + Math.cos(k.yaw) * 6; } M.use = k; } else M.use = null; }
    else { const n = R.n; tx = R.x + n[0] * 60; tz = R.z + n[2] * 60; }
    const turn = wrap(Math.atan2(tx - R.x, tz - R.z) - R.yaw), i = { steer: clamp(turn * 2.2, -1, 1), pitch: Math.abs(turn) < 0.15 && R.speed < 21 ? 0.8 : 0, a: R.state === 'stand', b: false }; if (R.speed > 24) i.brake = true;
    if (R.state === 'ride' && M.use?.kind === 'rail') { const d = R.z - M.use.z - M.use.long / 2; i.a = d < 9 && d > 3.2; }
    if (R.state === 'air') { if (!M.plan) { const r = (Math.sin(G.time * 91.7 + R.x) + 1) / 2, long = R.vy > 3.2 && !R.hop; M.plan = { spin: long && r < 0.75 * skill ? (r < 0.3 ? 6.2 : 3.1) : 0, hold: long && r > 0.2 }; } i.steer = Math.abs(R.spun) < M.plan.spin - 1.2 ? 1 : 0; i.pitch = 0; i.b = M.plan.hold && R.air > 0.15 && R.vy > -4; } else M.plan = null;
    void dt; return i;
  }

  S.pilot = (T) => pilot(T, 0);      // (for a test player, who does it with the stick and the buttons: tools/bots.mjs)
  S.step = (dt, inp) => {
    for (const T of S.riders) {
      if (T.gone) continue; const R = T.slope, C = R.card, me = T === G.player, hand = me && !T.auto && !T.c.bot; let i;
      if (S.done && R.state !== 'air') i = { steer: 0, pitch: -1, brake: true }; else if (hand) { const mx = inp?.move[0] || 0, my = (inp?.move[1] || 0) + (inp?.go || 0) - (inp?.stop || 0); i = { steer: -mx, pitch: clamp(my, -1, 1), a: !!inp?.a, b: !!inp?.b, tuck: !!inp?.b && R.state !== 'air' }; if (R.state === 'stand' && Math.hypot(mx, my) > 0.3) i.a = true; } else i = pilot(T, dt);
      if (R.state === 'rail') R.slid = Math.abs(Math.sin(R.spin)) > 0.6; R.step(dt, i); carry(T); for (const e of R.take()) heard(T, e);
      // an edge held hard at speed; trees gone by at a hand's breadth
      if (R.state === 'ride' && Math.abs(R.lean) > 0.75 && R.speed > 13) { C.carve = (C.carve || 0) + dt; } else { if (C.carve > 0.9) did(T, 'carve', 'Deep carve', 0.25 + Math.min(0.6, C.carve * 0.2), { trick: false }); C.carve = 0; }
      if (R.state !== 'lost' && R.speed > 11 && hand && !(G.time - (C.brush || -9) < 1.2)) { const sx = Math.cos(R.yaw), sz = -Math.sin(R.yaw); for (const s of [-1, 1]) if (hits(T)([R.x, R.y + 0.8, R.z], [sx * s, 0, sz * s], 1.5)) { C.brush = G.time; did(T, 'close', 'Close call', 0.7); break; } }
      const got = C.tally.step(G.time, dt, R.state === 'air' || R.state === 'rail', true); if (got) banked(T, got); if (me && session) G.score = C.tally.total;
      for (const f of ends) { const a = (f.rot?.[1] || 0) * RAD, dx = R.x - f.pos[0], dz = R.z - f.pos[2], u = dx * Math.sin(a) + dz * Math.cos(a), v = dx * Math.cos(a) - dz * Math.sin(a), w = (f.p?.wide ?? 16) / 2 + 6; if (C.u != null && C.u < 0 && u >= 0 && Math.abs(v) < w && C.end == null) { C.end = G.time; const b = C.tally.end(G.time); if (b) banked(T, b); fx('finish', T, { time: G.time }); if (me) { S.done = true; S.doneAt = G.time; } } C.u = u; }
    }
    const T0 = G.player, M = T0?.slope; for (const A of S.slides) {
      const p = M ? [M.x, M.z] : null; if (A.state === 'waits' && p) { const g = A.gap(p[0], p[1]); if (g > A.near && g < 400 && M.card.t0 != null) { A.go(); S.glance = G.time; fx('slow', T0, { k: 0.4, t: 1.7 }); fx('avalanche', o.things.get(A.e.id) || G.player); tell('Avalanche! Stay ahead of it', 3.5); } } else A.step(dt, p);
      if (A.state === 'runs') for (const T of S.riders) { const R = T.slope; if (T.gone) continue; const g = A.gap(R.x, R.z), deep = R.state === 'air' ? -9 : -2.5; if (T === G.player) S.behind = g < 900 ? g : null; if (g < deep && !R.buried) { R.buried = true; if (T === G.player && !S.done) { fx('fell', T, { why: 'snow' }); G.lose('The avalanche caught you'); } } } else if (A.state === 'rests') S.behind = null;
    }
    // (over the line and standing: the run is done)
    if (S.done && G.status === 'playing' && (G.time - S.doneAt > 2.2)) { const Y = M.card.tally, secs = S.doneAt - (M.card.t0 ?? 0), said = `${num(Y.total)} points in ${secs.toFixed(1)} s`; if (session && G.target > 0 && Y.total < G.target) G.lose(`${said}, of the ${num(G.target)} it takes`); else if (session || rules.goal === 'none' || rules.goal === 'reach') G.win(S.slides.length ? `You outran it: ${said}` : said); }
  };
  function banked(T, points) { const Y = T.slope.card.tally; fx('combo', T, { points, n: Y.last?.n || 0, text: Y.last?.text || '', total: Y.total }); if (Y.lit === G.time) { fx('stoked', T); if (T === G.player) tell('Stoked! Everything counts double', 3); } }
  S.settle = () => { const T = G.player; if (T?.slope) { const b = T.slope.card.tally.end(G.time); if (b) banked(T, b); if (session) G.score = T.slope.card.tally.total; } };
  S.back = (T) => { const R = T.slope; if (!R) return false; R.toStart(...R.home); carry(T, true); return true; };

  // ---- the buttons, the screen and the camera, with a rider in them
  G.keeper?.('run', { never: true, keep: () => null, back() {} });      // (a run is a few minutes long: it is not kept, and begins again. play/progress.js)
  const press0 = G.press, hud0 = G.hud, focus0 = G.focus, mine = () => { const T = G.player; return T && !T.gone && T.slope ? T.slope : null; };
  G.press = (name) => { if (mine() && G.status === 'playing') return; return press0(name); };
  G.hud = () => {
    const h = hud0(), R = mine(); if (!R) return h; const C = R.card, Y = C.tally, l = [{ label: 'Points', text: session && G.target > 0 ? `${num(Y.total)} of ${num(G.target)}` : num(Y.total) }]; if (C.t0 != null && rules.time > 0) l.push({ label: 'Run', text: `${((C.end ?? G.time) - C.t0).toFixed(1)} s` }); if (S.behind != null && h.status === 'playing') l.push({ label: 'Behind you', text: `${Math.max(0, Math.round(S.behind))} m` });
    h.rules = [...(h.rules || []), ...l]; h.score = 0; h.target = 0; h.speed = R.speed * 3.6; let rank = null; if (h.status !== 'playing') { const other = S.riders.filter((T) => T !== G.player && !T.gone); if (other.length) rank = [{ name: 'You', v: Y.total, you: true }, ...other.map((T) => ({ name: T.e.name || 'Somebody', v: T.slope.card.tally.total, you: false }))].sort((a, b) => b.v - a.v).map((r) => ({ name: r.name, text: num(r.v), you: r.you })); }
    h.surf = { rank, top: 0, state: R.state === 'air' ? 'air' : 'ride', wave: null, total: Y.total, waves: 0, tube: 0, last: C.last, coming: false, ahead: null, sea: null, points: Y.total, best: Y.best, combo: Y.show(G.time), done: Y.last && G.time - Y.last.t < 2.4 ? Y.last : null, stoke: Y.fire > 0 ? 1 : Y.stoke, fire: Y.fire, charge: R.charge, beat: null, slope: true };
    if (h.status === 'playing') h.buttons = R.state === 'stand' ? { a: 'Go', b: 'Tuck' } : R.state === 'air' ? { a: null, b: 'Grab' } : R.state === 'lost' ? { a: null, b: null } : { a: 'Jump', b: 'Tuck' }; h.jump = false; return h;
  };
  G.focus = () => { const T = G.player; if (T && !T.gone && T.slope && !G.turns?.focus?.()) return { walker: T.walker, slope: T.slope }; return focus0(); };
  return S;
}

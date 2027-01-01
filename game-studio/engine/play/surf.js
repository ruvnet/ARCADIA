// Surfing, as a part of a game: whoever has the behaviour Surfs lies on a board as soon as they are in the water, paddles, stands up on a wave and rides it (../surf/ride.js says how
// a board goes), and what they do on it is named and counted. The game (game.js) makes one of these if its world has a surfer and a place where waves break, and asks it once a step.
// As with a horse (ride.js) it wraps what a press of a button does, what the two buttons say, what stands on the screen, and where the camera looks.
//
//   G.surf.step(dt, inp)      T.surf: on a person, how they ride (R of ride.js) with T.surf.card: what they have scored      G.surf.riders      G.surf.total(T)
//
// The hands. Whoever plays sees the wave from the shore, and the stick points where they go on it: up is up the face, down is down it, to the side the wave is still whole is on along it and
// faster, back towards the break slower, or right round. That stays so whichever way the camera happens to look.
// The count. Every move is worth its difficulty, by how fast and how sharply it was made; the same move again on the same wave counts for a little more than half of the time before. A wave comes
// to 10 at the most, the closer the harder. In a heat (the goal "heat") the best two waves count.
// The points. The same moves are also worth points, as in a game on a skateboard or on snow (../surf/tricks.js): what follows closely on one another is one combination, worth its sum as many times
// over as there are tricks in it, and theirs once they ride on out of it; a fall loses what was not theirs yet. In a session (the goal "session") the points are what counts.
import { createRide } from '../surf/ride.js';
import { createPilot } from '../surf/pilot.js';
import { createBeat } from '../surf/beat.js';
import { MOVES, airOf, skiAirOf, createTally } from '../surf/tricks.js';
import { parseGoals } from './quest.js';
import { createLife } from '../surf/life.js';
import { createSki } from '../surf/ski.js';
import { createJet } from '../surf/jet.js';
import { createJetPilot } from '../surf/jetpilot.js';
import { dayOf, saysOf } from '../surf/day.js';
import { GOES } from '../surf/ride.js';
import { doneBy, nextTip } from '../surf/list.js';
import { createTape } from '../surf/tape.js';
import { clamp } from '../math.js';

export { MOVES };
const AGAIN = 0.55, FULL = 5.4;      // (how much of itself the same move is worth again; how much has to be done for a wave to come to 6.3 of 10)
export const waveScore = (sum) => Math.round(100 * (1 - Math.exp(-Math.max(0, sum) / FULL))) / 10;

export function createSurfing(G, o) {
  const { list, at, fx, sea, terrain, rules } = o, W = sea.waves, B = W.breaks, S = { riders: [], skis: [], jets: [], sea, deep: (x, z) => deep(x, z), total: (T) => { const l = (T?.surf?.card.waves || []).map((w) => w.score).sort((a, b) => b - a); return Math.round(((l[0] || 0) + (l[1] || 0)) * 10) / 10; } }; if (!B?.on) return null;
  // (what whoever plays has chosen for themselves before it begins: the sea as it was made, today's, or a big swell; and which board they take. Given by the page: studio/playset.js)
  const mine0 = S.mine = { sea: 'made', board: 'place', ...o.mine }; B.day?.(dayOf(mine0.sea, o.place || '', mine0.date)); S.sea1 = saysOf(B.today, B.made?.()[0]);
  const F0 = B.list[0], deep = (x, z) => (terrain ? terrain.water - terrain.heightAt(x, z) : 9);
  for (const T of list) if (T.c.surf && T.walker) S.riders.push(T);
  // (for a ski that is ridden, further down: nothing held, and the card of a run of tricks, begun afresh whenever one has been counted or lost)
  const JIDLE = { steer: 0, gas: 0, pitch: 0, a: false, b: false }, run = (R) => ({ t0: G.time, s0: 0, p0: R.card ? R.card.tally.total : 0, sum: 0.12, at: 0, score: 0, done: {}, moves: [], tube: 0, arc: null, low: 0, high: 0 });
  G.keeper?.('heat', { never: true, keep: () => null, back() {} });      // (a heat is a few minutes long: it is not kept, and begins again. play/progress.js)
  // onto the board: out beyond the break at once
  // (with somebody played among them, each bot takes the waves that are its own, and one in so many is left to the player alone)
  function begin(T) {
    // (where there are several breaks, each goes to the one they are nearest to, and it is with those who wait there that they share its waves; at one that runs both ways they sit by turns to either hand of its peak)
    if (T.surf) return; if (T.c.surf.rides === 'ski') { beginJet(T); return; } const c = T === G.player && !T.auto && GOES[mine0.board] ? { ...T.c.surf, board: mine0.board } : T.c.surf, home = (O) => { const p = at(O); let best = 0, d = 1e9; B.list.forEach((b, k) => { const e = Math.hypot(p[0] - b.x, p[2] - b.z); if (e < d) { d = e; best = k; } }); return best; }, mine = home(T), here = S.riders.filter((O) => !O.gone && home(O) === mine), bots = here.filter((O) => O !== G.player || O.auto), nth = bots.indexOf(T), played = here.includes(G.player) && !G.player.auto, both = B.list[mine]?.both;
    const lane = both ? (T === G.player ? 0 : (nth + (played ? 1 : 0)) >> 1) : T === G.player ? Math.min(1, bots.length) : !played ? nth : nth ? nth + 2 : 0, side = both && T !== G.player && (nth + (played ? 1 : 0)) % 2 ? -1 : 1, R = createRide(W, { t: sea.now(), ease: c.help ?? 1, board: c.board, lane, b: mine, side, tows: !!c.tow, deft: T === G.player, heard: (n, d) => heard(T, n, d) }); T.surf = R; R.board = c.board; if (c.tow) { R.ski = createSki(W, R, { t: sea.now() }); S.skis.push(R.ski); } R.card = { waves: [], now: null, said: 0, last: null, tally: createTally() }; R.pilot = T === G.player && !T.auto ? null : createPilot({ bold: c.bold ?? 0.8, turn: nth + (played ? 1 : 0), of: bots.length + (played ? 1 : 0) }); T.walker.body.body.setEnabled(false); T.walker.surf = R; T.walker.st = 'free'; T.walker.emote = null; carry(T, true); fx('surf', T);
  }
  const carry = (T, now) => { const R = T.surf, H = T.walker; H.px = now ? R.x : H.x; H.py = now ? R.y : H.y; H.pz = now ? R.z : H.z; H.x = R.x; H.y = R.y; H.z = R.z; H.vx = R.vx; H.vz = R.vz; H.vy = 0; H.yaw = Math.atan2(R.fx, R.fz); H.amp = 0; H.grounded = true; const is = [R.x, R.y, R.z, R.fx, R.fy, R.fz, R.nx, R.ny, R.nz, R.lean, R.low, R.prone, R.sits, R.stroke, R.spin || 0, R.flip || 0, R.roll || 0, R.tumble || 0, R.shove || 0]; R.was = now ? is : R.at; R.at = is; };      // (as it was and as it is: what is drawn lies between: ../surf/surfers.js)
  S.begin = begin; for (const T of S.riders) { const p = at(T); if (deep(p[0], p[2]) > 0.8) begin(T); }

  // ---- what is done on a wave, named and counted
  const card = (T) => T.surf.card.now, worth = (k, power) => MOVES[k][1] * clamp(power, 0.35, 1.7);
  // k: which move; power: how well; more: said after its name; o.name: a name of its own (a flight has one), o.weight: its own worth; o.hold: it goes on (they are still in the tube)
  function did(T, k, power, more = '', o = {}) {
    const C = card(T); if (!C) return; let name = o.name || MOVES[k][0]; const key = o.name || k, n = (C.done[key] || 0) + 1; let v = (o.weight ?? worth(k, power)) * AGAIN ** (n - 1) * (G.time - C.at < 2.6 && C.at > 0 ? 1.15 : 1); if (v < 0.04) return;      // (the same thing for the sixth time on one wave is nothing any more)
    // (on the beat: a trick that came of a press on a beat of the music counts half as much again, and more with each one before it; a flight goes by the moment it left the water)
    if (T === G.player && (k === 'snap' || k === 'lip' || k === 'air')) { const on = k === 'air' ? C.airBeat : beat.fresh(G.time); if (on) { v *= beat.hit(); name += beat.hits === 1 ? ' \u266a on the beat' : ' \u266a'; C.onBeat = (C.onBeat || 0) + 1; fx('onbeat', T, { groove: beat.groove, move: name }); if (beat.hits === 1) tell('On the beat: that counts for more', 2.5); else if (beat.groove === 3) tell('In the groove', 2.5); } else if (on === false) beat.miss(); if (k === 'air') C.airBeat = null; }
    C.done[key] = n; C.sum += v; C.at = G.time; C.score = waveScore(C.sum); C.moves.push({ k, v: +v.toFixed(2), t: +(G.time - C.t0).toFixed(1), ...(o.name ? { name } : {}) });
    if (T === G.player) for (const id of doneBy(k, o.down)) S.known.add(id);
    if (T === G.player) feat(k === 'withdolphin' || k === 'overdolphin' ? 'dolphin' : k, 1);
    const trick = o.trick !== false && MOVES[k][2] && v >= 0.3, points = T.surf.card.tally.did(name, v, G.time, { trick, hold: o.hold }); { const say = !!trick || (k !== 'bottom' && k !== 'top' && points >= 200), was = T.surf.card.last; if (say || !was || !was.say || G.time - was.t >= 1.25) T.surf.card.last = { name: name + more, t: G.time, v, points, k, trick, air: T.surf.state === 'air', say }; }      /* (what is said large stands for its second and a quarter: a turn that is not said does not take its place. Until alpha 19.5 it did, and a third of what was said, and half of the flights, were gone in less than a second) */ fx('move', T, { move: name + more, k, v: +v.toFixed(2), score: C.score, points });
  }
  function heard(T, n, d) {
    const R = T.surf; if (!R) return; const C = R.card.now;
    if (n === 'letby') { if (T === G.player) { const l = S.ahead(T, 2), q = l[0]; tell(q ? `You let it go. Behind it: ${q.H.toFixed(1)} m${q.kind ? `, ${q.kind}` : ''}` : 'You let it go', 2.4); } return; }
    if (n === 'tow') fx('tow', T); else if (n === 'missed') { fx('missed', T, { early: !!d.early }); if (T === G.player) tell(d.early ? 'Too soon: it went by' : 'It went by', 2.2); }
    else if (n === 'slung' && C) { did(T, 'tow', 1); if (d.sling > 0.12) did(T, 'sling', 0.3 + 0.7 * d.sling, d.sling > 0.85 ? ', just right' : ''); fx('slung', T, { sling: +d.sling.toFixed(2), pace: +d.pace.toFixed(1) }); }
    else if (n === 'caught') fx('caught', T); else if (n === 'up') { R.card.now = { t0: G.time, s0: R.s, p0: R.card.tally.total, sum: 0.12 + (d.clean ? 0.15 : 0), at: 0, score: 0, done: {}, moves: [], tube: 0, arc: null, low: 0, high: 0 }; if (d.late) did(T, 'late', 1 + R.late * 0.5); fx('standup', T, { clean: d.clean }); if (T === G.player) S.rode = (S.rode || 0) + 1; }
    else if (n === 'air' && C) { if (T === G.player) { C.airBeat = beat.fresh(G.time); if (!d.hop) S.tape?.mark('air'); } }
    else if (n === 'nose' && C) did(T, d.ten ? 'ten' : 'five', 1, '', { hold: true });      // (on the nose of a long board: five toes over it, then ten. They are still out there, so what is strung together does not run out)
    else if (n === 'slide' && C) { C.lip = null; did(T, 'slide', 0.5 + d.fast / 13); feat2(T, 'slide', 1); fx('carve', T, { hard: true }); }
    else if (n === 'layback' && C) { did(T, 'layback', 0.45 + d.secs * 0.6, `, ${d.secs.toFixed(1)} s`); feat2(T, 'layback', d.secs); }
    else if (n === 'stall' && C) C.stalled = G.time; else if (n === 'pump' && C) { did(T, 'pump', 1); fx('carve', T, { hard: false }); } else if (n === 'revert' && C) { did(T, 'revert', 1); feat2(T, 'revert', 1); }
    else if (n === 'spray') { R.spray = Math.max(R.spray || 0, d.much); R.sprayTo = d.side; } else if (n === 'lip') { if (C) C.lip = { theta: R.theta, fast: d.fast, climb: d.climb, t: G.time, least: R.theta }; fx('carve', T, { hard: true }); }
    else if (n === 'down' && C) { const A = airOf(d); if (T === G.player && !d.hop) S.tape?.mark('down', { say: A.name }); if (T === G.player) { if (!d.hop) feat('air', 1, true); feat('spin', Math.abs(d.spin || 0) * 180); feat('flip', Math.abs(d.flip || 0)); feat('grab', (d.grabs || []).length); } if (A.weight > 0) did(T, 'air', 1, d.planted ? ', stomped' : d.clean ? '' : ', only just', { ...A, down: d }); if (d.kicks) feat2(T, 'kick', d.kicks); if (d.shoves) feat2(T, 'shove', d.shoves); fx('landed', T, { clean: d.clean, back: d.back }); } else if (n === 'float' && C && d.secs > 0.3) did(T, 'floater', 0.6 + d.secs * 0.7); else if (n === 'fell' || n === 'left') { ends(T, n === 'fell', d.why); fx(n === 'fell' ? 'wipeout' : 'kickout', T, { why: d.why }); } else if (n === 'out') { fx('lineup', T); if (T === G.player) remind = G.time + 2.4; }
  }
  function ends(T, fell, why) {
    const R = T.surf, C = R.card.now, Y = R.card.tally; if (!C) return; if (C.tube > 0.35 && !fell) tubed(T, C); C.sum += Math.min(1.1, Math.abs(R.s - C.s0) * 0.011); const lost = fell ? Y.fell(G.time) : 0, got = fell ? 0 : Y.end(G.time);
    const w = { score: waveScore(C.sum), long: Math.round(Math.abs(R.s - C.s0)), secs: +(G.time - C.t0).toFixed(1), moves: C.moves, tube: +C.best?.toFixed?.(1) || 0, fell, why, points: Y.total - C.p0, lost }; R.card.now = null; R.card.waves.push(w); if (T === G.player) S.tape?.end({ score: w.score, points: w.points, long: w.long, tube: w.tube, fell, why, n: R.card.waves.length }); if (T === G.player) { if (!fell) feat('wave', 1); feat('score', w.score); feat('long', w.long); } if (got) banked(T, got); if (lost) fx('combo-lost', T, { points: lost });
    if (T === G.player) { const was = G.score; G.score = session ? Y.total : S.total(T); fx('wave', T, { ...w, total: G.score }); if (!teach.on || fell) tell(session ? `${fell ? sentence(why) + '. ' : ''}${lost ? `${lost.toLocaleString('en')} lost` : w.points ? `${w.points.toLocaleString('en')} for that wave` : ''}`.trim() || sentence(why) : `${fell ? sentence(why) + '. ' : ''}${w.score.toFixed(1)} for that wave${G.score > was && R.card.waves.length > 1 ? `; ${G.score.toFixed(1)} for your best two` : ''}`, 4, 1); }
  }
  const feat2 = (T, k, v) => { if (T === G.player) feat(k, v); };
  // a combination has become theirs
  function banked(T, points) { const Y = T.surf.card.tally; if (T === G.player) feat('combo', points); fx('combo', T, { points, n: Y.last?.n || 0, text: Y.last?.text || '', total: Y.total }); if (Y.lit === G.time) { fx('stoked', T); if (T === G.player) tell('Stoked! Everything counts double', 3); } if (T === G.player && session) G.score = Y.total; }
  const sentence = (s) => (s ? s[0].toUpperCase() + s.slice(1) : 'Thrown off');
  const tubed = (T, C) => { const secs = C.tube; if (T === G.player) feat('tube', secs); C.tube = 0; C.out = 0; C.best = Math.max(C.best || 0, secs); did(T, 'tube', 0.45 + secs * 0.55, `, ${secs.toFixed(1)} s`); };
  const session = rules.goal === 'session', listed = rules.goal === 'quest';
  // ---- what whoever is played has done, and when: for a quest whose steps are things to do on a wave (quest.js: surf <what> [n]). `air` is told here and not by its move, which a hop is too
  const feats = [], feat = (k, v, own) => { if (v > 0 && (own || k !== 'air')) { feats.push({ t: G.time, k, v }); if (feats.length > 400) feats.splice(0, 200); } };
  S.feat = (what, n, since) => (what === 'points' ? (G.player?.surf?.card.tally.total || 0) >= n : what === 'tube' ? feats.some((f) => f.t > since && f.k === 'tube' && f.v >= n) || ((G.player?.surf?.card.now?.tube || 0) >= n && G.time - n > since) : feats.some((f) => f.t > since && f.k === what && f.v >= (n || 1)));
  // the turns are read off the way the board points: from down to up at the foot, from up to down at the top, right round on the shoulder
  function watch(T, dt) {
    const R = T.surf, C = R.card.now; if (!C || (R.state !== 'ride' && R.state !== 'air')) return; const a = R.theta, inside = R.tube > 0.75 && R.state === 'ride';
    if (inside) { if (!C.tube && C.stalled && G.time - C.stalled < 2.6) { C.stalled = 0; did(T, 'stall', 1); feat2(T, 'stall', 1); } C.tube += dt; C.out = 0; if ((C.rush = (C.rush || 0) - dt) <= 0) { C.rush = 0.22; fx('rush', T); } } else if (C.tube > 0 && (C.out = (C.out || 0) + dt) > 0.35) { if (C.tube > 0.35) tubed(T, C); else C.tube = 0; }
    if (R.state !== 'ride') return; const up = R.climb, v = Math.max(3, R.fast);
    // at the foot: they came down, and go up again
    if (up < -0.9 || a < -0.6) { C.down = G.time; C.downV = v; C.least = Math.min(C.least ?? 0, a); } if (up > 1.3 && C.down && G.time - C.down < 1.5) { if (R.h < 0.75) did(T, 'bottom', C.downV / 8.5 * (0.6 + Math.min(0.8, a - (C.least ?? 0)) * 0.5)); C.down = 0; C.least = 0; }
    // at the top: they went up, and come down again; with the button, off the lip
    if (up > 1.1) { C.up = G.time; C.upV = v; C.upA = Math.max(C.upA ?? -9, a); C.upC = Math.max(C.upC || 0, up); }
    if (C.lip) { C.lip.least = Math.min(C.lip.least, a); if (!(R.snap > 0) || G.time - C.lip.t > 0.75) { const big = Math.max(C.lip.theta, C.upA ?? -9) - C.lip.least + 0.12 * C.lip.climb; if (big > 0.75) did(T, big > 1.55 && C.lip.fast > 6 ? 'lip' : 'snap', big / 1.5 * (0.5 + C.lip.fast / 14)); C.lip = null; C.up = 0; C.upA = -9; C.upC = 0; } }
    else if (up < -0.8 && C.up && G.time - C.up < 1.2) { if (R.h > 0.45) did(T, 'top', (C.upC || 1) / 3.2 * (0.5 + (C.upV || 5) / 14)); C.up = 0; C.upA = -9; C.upC = 0; }
    if (Math.abs(a) > 2.0) { C.back = G.time; C.backV = Math.max(C.backV || 0, R.fast); } else if (C.back && Math.abs(a) < 0.7) { if (G.time - C.back < 2.5) did(T, 'cutback', C.backV / 7); C.back = C.backV = 0; }
    C.score = waveScore(C.sum + Math.min(1.1, Math.abs(R.s - C.s0) * 0.011) + (C.tube > 0.35 ? worth('tube', 0.45 + C.tube * 0.55) : 0));
  }

  // ---- who else is in the water (../surf/life.js), and what playing off them is worth
  const all = [], life = S.life = createLife(W, { heard: (n, d) => { fx('sea-' + n, d.by?.T || null, { at: d.at }); if (n === 'flush' && d.by?.T?.surf?.card.now) did(d.by.T, 'flock', 1); } });
  function among(T, dt) {
    const R = T.surf, C = R.card.now; if (!C) return; const air = R.state === 'air', on = R.state === 'ride'; let near = 0;
    // dolphins: beside them for a while; over one of them
    for (const d of life.dolphins) { const far = Math.hypot(d.x - R.x, d.z - R.z); if (far < 9 && d.mode !== 'cruise') near++; if (!air || R.hop) continue; if (far < 2.6 && R.y > d.y + 0.2 && C.over !== R.airs) { C.over = R.airs; did(T, 'overdolphin', 1); } else if (d.out && far < 9 && C.with !== R.airs && C.over !== R.airs) { C.with = R.airs; did(T, 'withdolphin', 1); } } if (on && near) { if ((C.pod = (C.pod || 0) + dt) > 2.8) { C.pod = 0; did(T, 'escort', 0.8 + 0.2 * near); } }
    // gulls: among them in a flight (a hop is none), within 3.2 m of one; those get out of the way. Their line glides along the crest nearly three metres behind where a board leaves the lip,
    // so the 2.1 m it took until alpha 19.5 was reached twice in the robot's fifty times in the air at three places, by chance; now it is fifteen (docs/SURF.md)
    if (air && !R.hop) for (const q of life.birds) if (q.out && Math.hypot(q.x - R.x, q.y - R.y - 0.9, q.z - R.z) < 3.2) { q.dodge = 1.2; if (C.birds !== R.airs) { C.birds = R.airs; did(T, 'birds', 1); } }
  }

  // ---- others on the same wave: beside them for a while is a party wave, a snap close by sprays them, a board's length apart is a close call, and nearer than that both go down
  // (a wave that whoever is played is on already, and is coming along on, is not taken off on in front of them: whoever waits there paddles out of the way instead)
  const yours = (R) => { const P = G.player?.surf; if (!P || G.player.auto || P === R || !R.spot.w || P.wave !== R.spot.w || (P.state !== 'catch' && P.state !== 'rise' && P.state !== 'ride' && P.state !== 'air')) return false; return Math.hypot(P.x - R.x, P.z - R.z) < 18; };
  function others(T, dt, t) {
    const R = T.surf, C = R.card.now;
    // (a bot leaves the wave to whoever is played, and comes up again behind it: before it reaches them, the sooner the faster it comes, and also while they are still getting to their feet)
    if (T === G.player && !T.auto && R.wave && (R.state === 'catch' || R.state === 'rise' || R.state === 'ride' || R.state === 'air')) for (const O of S.riders) { const Q = O.surf; if (O === T || !Q || !Q.pilot || O.gone || Q.wave !== R.wave || (Q.state !== 'ride' && Q.state !== 'rise')) continue; const far = Math.hypot(Q.x - R.x, Q.z - R.z), behind = Math.sign(Q.s - R.s) !== Math.sign(R.v[0] || R.side || 1), closing = -Math.sign(Q.s - R.s) * (Q.v[0] - R.v[0]); if (far < 3.6 + (behind ? 1.3 * clamp(closing || 0, 0, 6) : 0)) Q.kick(t); }      // (one that comes up from behind is not seen: it leaves the sooner the faster it comes)
    if (!C || (R.state !== 'ride' && R.state !== 'air')) return;
    for (const O of S.riders) { const Q = O.surf; if (O === T || !Q || O.gone || Q.wave !== R.wave || (Q.state !== 'ride' && Q.state !== 'air')) continue; const far = Math.hypot(Q.x - R.x, Q.z - R.z), high = Math.abs(Q.y - R.y), name = O.e.name || 'somebody';
      if (far < 1.1 && high < 1.2 && R.state === 'ride' && Q.state === 'ride' && R.t > 0.5 && !(T === G.player && Q.pilot) && !(O === G.player && R.pilot)) { R.knock(`ran into ${name}`, t); Q.knock(`${T.e.name || 'somebody'} ran into you`, t); return; }      // (bots run into each other; a bot leaves the wave before whoever is played reaches it)
      if (far < 16) { if ((C.party = (C.party || 0) + dt) > 3 && !C.partied) { C.partied = true; did(T, 'party', 1, ` with ${name}`); } } if (far < 2.8 && !C.closed?.has(O.id) && R.t > 0.5) { (C.closed ||= new Set()).add(O.id); did(T, 'close', 1); }
      if (R.snap > 0 && far < 7 && C.wet !== C.lip?.t && C.lip) { C.wet = C.lip.t; did(T, 'sprayed', 1, ` ${name}`); }
    }
  }

  // ---- the first wave teaches: one short line at a time, each until it has been done, and never again
  // One bubble, and several who would speak into it. A goal that is reached is read to its end (2); how a wave went, or why they fell, is worth reading too and waits its turn if a goal is being read,
  // or comes back after one that cut it short (1); a tip that comes while either is up is let go (0). What others say (the lesson, a quest, the game) is as it was: anything may follow it.
  let waits = null; const upOver = (rank) => { const s = G.said; return !!s && (s.rank || 0) > rank && G.time < s.until; }, put = (text, secs, rank) => { G.say(text, secs); if (G.said) G.said.rank = rank; };
  const tell = (text, secs, rank = 0) => { if (!text) return; if (upOver(rank)) { if (rank > 0) waits = { text, secs, rank }; return; } const s = G.said; if (s && s.rank === 1 && rank > 1 && s.until - G.time > 1) waits = { text: s.text, secs: s.until - G.time, rank: 1 }; put(text, secs, rank); };
  const heard2 = () => { if (G.status !== 'playing') { waits = null; return; } if (upOver(waits.rank)) return; const w = waits; waits = null; put(w.text, w.secs, w.rank); };
  const LINES = [['wait', 'Waves come in sets. Stay here and wait for one.', (R) => R.coming || R.ready || R.state !== 'wait'], ['come', 'Here it comes. Hold Paddle.', (R) => R.state !== 'wait'], ['stand', 'It has you. Press Stand up.', (R) => R.state === 'ride' || R.state === 'lost'], ['up', 'Stick down to drop, up to climb. Let go and you go straight along.', (R, C, s) => s > 3.2 || (C && Object.keys(C.done).length > 0)], ['lip', 'Climb to the lip and press Snap.', (R, C) => !!C && (!!C.done.snap || !!C.done.lip)], ['tuck', 'Under the lip, hold Tuck.', (R, C, s) => s > 4 || R.tube > 0],
    ['fly', 'Hold the button as you climb. Let go at the lip to fly.', (R, C, s) => s > 7 || R.state === 'air'], ['spin', 'In the air: stick sideways spins. Hold Grab.', (R, C, s) => s > 6 || Math.abs(R.spin) > 2 || R.grab > 0.3],
    ['beat', 'The ring closes on the button with the music. A press on the beat counts for more.', (R, C, s) => s > 7 || (s > 4 && !!C && C.onBeat > 0)]];
  const TOWED = { come: 'Here it comes. Hold Tow: the ski pulls you in.', stand: 'Let go as the wave lifts you: the ring round the button closes when it is time.' };
  // (a long board is walked along where another is tucked on, and it does not leave the water: its first wave says so, and says nothing of flying)
  const LONG = { tuck: ['Riding along the open face, hold Nose. You walk to the front: stay there.', (R, C, s) => s > 7 || R.fore >= 1] };
  // (where a place does not teach, how a wave is caught is said all the same, until they have stood on one: somebody may well begin there)
  const teach = { on: !!o.teach || !!(G.player?.c?.surf && G.player.c.surf.rides !== 'ski'), some: !o.teach, n: 0, t: 0 }; function lesson(dt) { const T = G.player, R = T?.surf; if (!teach.on || !R) return; if (teach.some && teach.n > 2) { teach.on = false; return; } if (teach.n === 1 && R.state === 'wait' && !R.coming && !R.ready) { teach.n = 0; if (G.said && (G.said.text === LINES[1][1] || G.said.text === TOWED.come)) G.said = null; } if (R.jet) { jetLesson(dt, R); return; } while (R.wet && LINES[teach.n] && (LINES[teach.n][0] === 'fly' || LINES[teach.n][0] === 'spin')) teach.n++; let L = LINES[teach.n]; if (L && R.tows && TOWED[L[0]]) L = [L[0], TOWED[L[0]], L[2]]; if (L && R.nosey && LONG[L[0]]) L = [L[0], ...LONG[L[0]]]; if (!L || (L[0] === 'beat' && !G.beat?.())) { teach.on = false; return; } if (R.under && L[0] !== 'tuck') { if (G.said && G.said.text === L[1]) G.said = null; return; } if (teach.n > 2 && R.state !== 'ride' && R.state !== 'rise' && R.state !== 'air') { if (R.card.waves.length > (teach.n > 5 ? 2 : 1)) teach.on = false; if (G.said && G.said.text === L[1]) G.said = null; return; } teach.t += dt; if (L[2](R, R.card.now, teach.t)) { teach.n++; teach.t = 0; if (G.said && G.said.text === L[1]) G.said = null; return; } if (!G.said || (G.said.text !== L[1] && G.time >= G.said.until)) G.say(L[1], 60); }      // (it takes back only its own line, and waits for whatever else is being said to have had its time: a goal that is reached on the first wave is read, which until alpha 19.5 it was not. Under the lip, seen through their own eyes, nothing is explained that is done elsewhere)

  // ---- a ski that is ridden (surf/jet.js): its hands, what its flights are called and worth, what happens when whoever rides it is thrown off, and how its first minute explains itself
  function beginJet(T) {
    const c = T.c.surf, p = at(T), order = B.list.map((q, k) => k).sort((u, v) => B.list[v].H - B.list[u].H), home = order[S.jets.length % order.length] || 0;      // (each ski has waves of its own, the first the highest: a ski is not tied to where it was set down)
    const b = B.list[home] || F0, nth = S.jets.filter((O) => O.spot.b === b).length, yaw = T.walker.yaw ?? Math.atan2(-b.Fx, -b.Fz);
    const R = createJet(W, { x: p[0], z: p[2], yaw, b: home, t: sea.now(), ease: c.help ?? 1, depth: deep, reach: (terrain?.half || 300) - 14, heard: (n, d) => heardJet(T, n, d) }); T.surf = R; S.jets.push(R); R.card = { waves: [], now: null, said: 0, last: null, tally: createTally(), did: { airs: 0, spins: 0, flips: 0, hops: 0 } }; R.card.now = run(R);
    R.pilot = T === G.player && !T.auto ? null : createJetPilot({ bold: c.bold ?? 0.8, turn: nth, sea: W }); T.walker.body.body.setEnabled(false); T.walker.surf = R; T.walker.st = 'free'; T.walker.emote = null; carry(T, true); fx('surf', T);
  }
  function heardJet(T, n, d) {
    const R = T.surf; if (!R) return; const C = R.card.now, Y = R.card.tally, K = R.card.did, me = T === G.player;
    if (n === 'air') { if (C && me) C.airBeat = beat.fresh(G.time); if (d.pop) K.hops++; if (d.rise > 3.4) fx('carve', T, { hard: true }); }
    else if (n === 'down') {
      if (d.rough) { fx('landed', T, { clean: false, back: false }); if (me) tell('Askew: you kept it, at half the pace', 2); return; }
      if (d.air > 0.5) K.airs++; K.spins += d.spins; K.flips += d.flips + d.rolls; if (me) { feat('air', 1, true); feat('spin', d.spins * 360); feat('flip', d.flips + d.rolls); }
      did(T, 'air', 1, d.clean ? '' : ', only just', skiAirOf(d)); fx('landed', T, { clean: d.clean, back: false }); if (d.surge) fx('surge', T);
    }
    else if (n === 'carve') did(T, 'powerturn', 1);
    else if (n === 'fell') { const lost = Y.fell(G.time); R.card.now = run(R); if (lost) fx('combo-lost', T, { points: lost }); fx('wipeout', T, { why: d.why }); if (me) tell(`${sentence(d.why)}${lost ? `. ${num(lost)} lost` : ''}`, 3.2, 1); }
    else if (n === 'out') { fx('lineup', T); if (T === G.player && goals.length) remind = G.time + 2.4; }
  }
  function jetStep(T, R, dt, t, inp, live) {
    let i = JIDLE; if (live && R.pilot) i = R.pilot(R, t); else if (live && inp) { const go = inp.go || 0, stop = inp.stop || 0, my = inp.move[1]; i = { steer: inp.move[0], gas: clamp(0.75 + 0.5 * my + go - stop, 0, 1), pitch: my, a: !!inp.a, b: !!inp.b }; }
    const Y = R.card.tally, w = was.get(T); R.fire = Y.fire > 0; if (T === G.player && !R.pilot && live) { if (!!i.a !== !!w || !!i.b !== wasB) beat.act(G.beat?.(), G.time); wasB = !!i.b; }
    R.step(dt, t, i); was.set(T, i.a); carry(T);
    // (a combination is theirs once nothing has followed it for a while; nothing runs out in the air. With it, what has been done counts afresh: the same trick again is worth less only within one)
    const got = Y.step(G.time, dt, R.state === 'air', R.state === 'ride' || R.state === 'air'); if (got) { banked(T, got); R.card.now = run(R); } if (T === G.player && session) G.score = Y.total;
  }
  const JLINES = [['go', 'It goes by itself. The stick steers it: forward is faster, back is slower.', (R, K, s) => s > 7 || (s > 3.5 && R.speed > 11)], ['fly', 'Now out to sea, straight at a wave. Off its face you fly.', (R, K, s) => s > 3 && K.airs > 0],
    ['spin', 'In the air, push the stick to the side to spin. Come round whole before you land.', (R, K, s) => s > 4.5 && (K.spins > 0 || s > 45)], ['flip', 'Hold Flip with the stick forward or back to go over. Hold Roll with it to the side.', (R, K, s) => s > 4.5 && (K.flips > 0 || s > 45)],
    ['hop', 'No wave near? Hold Hop and let go.', (R, K, s) => s > 4.5 && (K.hops > 0 || s > 25)], ['on', 'Tricks close together are one combination. One landed clean is paid in speed.', (R, K, s) => s > 7]];
  function jetLesson(dt, R) { const L = JLINES[teach.n]; if (!L) { teach.on = false; return; } if (R.state === 'lost' || R.state === 'back') return; teach.t += dt; if (L[2](R, R.card.did, teach.t)) { teach.n++; teach.t = 0; if (G.said && G.said.text === L[1]) G.said = null; return; } if (!G.said || (G.said.text !== L[1] && G.time >= G.said.until)) G.say(L[1], 60); }

  // ---- one step
  const was = new Map(), HAND = { along: 0, up: 0, a: false, b: false }, beat = createBeat(); let wasB = false; S.beat = beat;
  // ---- goals: things to tick off at this place, in any order and each once for good (rules.goals, written as a quest's surf steps). The page keeps which are done from one visit to the
  // next (studio/goals.js) and says so with G.goals.take(keys) before the first wave.      G.goals.list: [{ key, text, done, old (done on an earlier visit), at }]
  const goals = parseGoals(rules.goals).steps.map((s) => ({ ...s, done: false, old: false, at: -1 })); let goalIn = 0.5;
  if (goals.length) G.goals = { list: goals, count: () => goals.filter((g) => g.done).length, keys: () => goals.filter((g) => g.done).map((g) => g.key), take(keys) { for (const g of goals) if (!g.done && keys.includes(g.key)) { g.done = true; g.old = true; } return G.goals.count(); } };
  S.known = new Set(); S.told = 0;      // (the tricks they have done in this game, and how often something was said on the way out: a goal and a trick by turns. ../surf/list.js)
  // what whoever plays rides is kept, to be looked at again from elsewhere (../surf/tape.js, film.js). Not on a ski of their own: there a ride has no beginning and no end
  const me0 = G.player, tape = S.tape = me0?.c?.surf && me0.c.surf.rides !== 'ski' ? createTape({ breaks: B, now: () => sea.now(), things: () => { const l = []; S.riders.forEach((T, i) => { const R = T.surf; if (!R || T.gone || R.jet) return; l.push({ key: `r${i}`, of: R }); if (R.ski) l.push({ key: `k${i}`, of: R.ski }); }); if (life) for (const [k, list] of [['d', life.dolphins], ['w', life.whales], ['b', life.birds]]) list.forEach((a, i) => l.push({ key: k + i, of: a })); return l; } }) : null;
  let remind = 0;      // (when to say which goal comes next: a little after they are out beyond the break again, once what the last wave came to has been read)
  function goalStep(dt) { if ((goalIn -= dt) > 0) return; goalIn = 0.2; if (remind && G.time >= remind && !upOver(0)) { remind = 0; const R = G.player?.surf, open = goals.find((g) => !g.done); if (R && R.state === 'wait' && !R.jet && !teach.on && G.status === 'playing') { const tip = !open || S.told % 2 ? nextTip(S.known, R, S.told >> (open ? 1 : 0)) : null; S.told++; if (tip) tell(tip.text, 5.5); else if (open) tell(`Next goal: ${open.text}`, 4.5); } else if (open && R && R.state === 'wait' && !teach.on && G.status === 'playing') tell(`Next goal: ${open.text}`, 4.5); } const fresh = []; for (const g of goals) if (!g.done && S.feat(g.what, g.n, 0)) { g.done = true; g.at = G.time; const n = G.goals.count(); fresh.push(g); fx('goal', G.player, { key: g.key, text: g.text, n, of: goals.length }); }
    // (several at once, as when a wave is ridden out that was long enough and worth enough: said together, and for longer. One after the other, only the last was read)
    if (fresh.length && G.status === 'playing') { const n = G.goals.count(); tell(fresh.length === 1 ? `Goal ${n} of ${goals.length}: ${fresh[0].text}` : `Goals ${n - fresh.length + 1} ${fresh.length === 2 ? 'and' : 'to'} ${n} of ${goals.length}: ${fresh.map((g) => g.text).join('; ')}`, 3.6 + 1.4 * (fresh.length - 1), 2); } }      // (asked after the last step of a game as well: what won it may be a goal)
  S.step = (dt, inp, live = true) => {
    if (goals.length) goalStep(dt); if (waits) heard2();
    const t = sea.now(); for (const T of S.riders) {
      if (T.gone) continue; if (!T.surf) { const p = at(T); if (live && deep(p[0], p[2]) > 0.85) begin(T); else continue; } const R = T.surf, b = R.wave?.b || R.spot.b || F0; let i = HAND; if (R.jet) { jetStep(T, R, dt, t, inp, live); continue; }
      if (!live) i = HAND; else if (R.pilot) { i = R.pilot(R, t); if (R.state === 'wait' && i.a && yours(R)) i = { ...i, a: false, up: 1 }; } else if (inp) { const y = Math.atan2(b.Fx, b.Fz), c = Math.cos(y), s = Math.sin(y), go = inp.go || 0, stop = inp.stop || 0, mx = inp.move[0], my = Math.max(-1, Math.min(1, inp.move[1] - go + stop)), dx = c * mx - s * my, dz = -s * mx - c * my, out = R.state === 'wait' || R.state === 'catch';
        // (a controller's triggers, squeezed as hard as one likes: the right one leans on the front foot, for speed along the wave, and paddles; the left one tucks low and holds back)
        i = { along: Math.max(-1, Math.min(1, (dx * b.Sx + dz * b.Sz) * (b.both ? R.side : 1) + go - stop * 0.8)), up: -(dx * b.Fx + dz * b.Fz), a: !!inp.a || (out && go > 0.5), b: !!inp.b || stop > 0.25 }; }
      const w = was.get(T), Y = R.card.tally; R.spray = 0; R.fire = Y.fire > 0;
      if (T === G.player && !R.pilot && live) { if (!!i.a !== !!w || !!i.b !== wasB) beat.act(G.beat?.(), G.time); wasB = !!i.b; }      // (a button down or let go: was it on a beat?)
      R.step(dt, t, { ...i, pa: i.a && !w }); R.ski?.step(dt, t); was.set(T, i.a); carry(T); watch(T, dt);
      // (what was strung together is theirs once nothing has followed for a while; in the air and under the lip nothing runs out)
      const got = Y.step(G.time, dt, R.state === 'air' || (R.state === 'ride' && R.tube > 0.75), R.state === 'ride' || R.state === 'air'); if (got) banked(T, got); }
    if (life) { all.length = 0; for (const T of S.riders) if (T.surf && !T.gone && !T.surf.jet) all.push({ R: T.surf, played: T === G.player, T }); life.step(dt, t, all); if (live) for (const r of all) among(r.T, dt); }
    if (live && S.riders.length > 1) for (const T of S.riders) if (T.surf && !T.gone && !T.surf.jet) others(T, dt, t);
    if (live) lesson(dt); if (tape) { const st = G.player?.surf?.state; tape.take(st === 'tow' || st === 'catch' || st === 'rise' || st === 'ride' || st === 'air'); }
  };
  // The waves that come next where somebody waits, the nearest first: how high, of what kind, in how many seconds, and which is the best of those that are shown. A wave is known as soon as its
  // set is; whoever sits out there sees it come. (A wave that was let go is not among them)
  S.ahead = (T, n = 3) => {
    const R = T?.surf, b = R?.spot?.b, t = sea.now(), out = []; if (!b || R.jet) return out; const k0 = (Math.floor((t - 10) / b.round) - 1) * b.n; let shown = null;
    for (let k = k0; k < k0 + 6 * b.n + 8 && out.length < n; k++) { const w = B.wave(b, k), due = w.t0 + B.when(w, 4) - 2 * w.T - t; if (due < -0.4 || (R.by && R.by.b === b && k <= R.by.k)) continue; if (shown != null && w.set !== shown && out.length > 1) break; shown = w.set; out.push({ k, H: w.H, due, kind: w.slot >= 3 ? 'hollow' : w.slot === 0 ? 'soft' : '', slot: w.slot }); }
    let top = -1, val = -1; out.forEach((q, i) => { const v = q.H * (1 + 0.12 * q.slot); if (v > val * 1.04) { val = v; top = i; } }); if (out.length > 1 && top >= 0) out[top].best = true; return out;
  };
  // a heat goes on for whoever is up when the time runs out, until that wave is over
  // what is said of a heat once it is over: its best wave
  S.tale = (T) => { const l = T?.surf?.card.waves || [], Y = T?.surf?.card.tally; if (T?.surf?.jet) return Y?.best ? `. Best combination ${num(Y.best)}` : ''; if (!l.length) return ''; if (session) return Y?.best ? `. Best combination ${num(Y.best)}` : ''; const w = l.reduce((a, b) => (b.score > a.score ? b : a)); return `. Best wave ${w.score.toFixed(1)}: ${w.long} m${w.tube > 0.35 ? `, ${w.tube.toFixed(1)} s in the tube` : ''}${Y?.total ? `. ${num(Y.total)} points` : ''}${(() => { const r = listed ? [] : rivals(T); if (!r.length) return ''; const mine = S.total(T); return r[0][1] > mine ? `. ${r[0][0]} had ${r[0][1].toFixed(1)}` : `. Ahead of ${r.map((q) => q[0]).join(' and ')}`; })()}`; };
  // (whoever else is in the heat, the best first)
  const rivals = (T) => S.riders.filter((O) => O !== T && O.surf && !O.gone).map((O) => [O.e.name || 'Somebody', S.total(O)]).sort((a, b) => b[1] - a[1]);
  S.points = (T) => T?.surf?.card.tally.total || 0;
  S.busy = () => { const R = G.player?.surf; return !!R && (R.jet ? R.state === 'air' : R.state === 'ride' || R.state === 'rise' || R.state === 'air' || R.state === 'catch'); };
  // (when the time is up: what somebody on a ski still has in hand is theirs; a wave is ridden out first, and ends that way)
  S.settle = () => { const T = G.player, R = T?.surf; if (!R?.jet) return; const got = R.card.tally.end(G.time); if (got) banked(T, got); if (session) G.score = R.card.tally.total; };
  S.back = (T) => { if (!T.surf) return false; if (T.surf.jet) return true; T.surf.card.now = null; T.surf.toLineUp(sea.now()); carry(T, true); return true; };

  // ---- the game's buttons, words and camera, with a surfer in them
  const press0 = G.press, hud0 = G.hud, focus0 = G.focus, mine = () => { const T = G.player; return T && !T.gone && T.surf ? T.surf : null; };
  G.press = (name) => { if (mine() && G.status === 'playing') return; return press0(name); };      // (the buttons are read as they are held: step)
  const num = (n) => Math.round(n).toLocaleString('en');
  // (the beat for the eye: how far through the beat it is, how many tricks running have been on it, and when the last one was; shown from standing up to the end of the wave, when a press can be on it)
  const clockNow = () => { const st = mine()?.state; if (st !== 'ride' && st !== 'air' && st !== 'rise') return null; const c = G.beat?.(); return c ? { at: c.beat - Math.floor(c.beat), bpm: c.bpm, groove: beat.groove, hits: beat.hits, on: beat.last?.on && G.time - beat.last.t < 0.35 ? true : false } : null; };
  G.hud = () => {
    const h = hud0(), R = mine(); if (!R) return h; const C = R.card.now, Y = R.card.tally, l = [], tot = S.total(G.player), n = R.card.waves.length;
    if (session || R.jet) l.push({ label: 'Points', text: session && G.target > 0 ? `${num(Y.total)} of ${num(G.target)}` : num(Y.total) }); else if (listed) { if (C) l.push({ label: 'This wave', text: C.score.toFixed(1) }); l.push({ label: 'Points', text: num(Y.total) }); } else { if (C) l.push({ label: 'This wave', text: C.score.toFixed(1) }); else if (n) l.push({ label: 'Last wave', text: R.card.waves[n - 1].score.toFixed(1) }); l.push({ label: 'Best two', text: rules.goal === 'heat' && G.target > 0 ? `${tot.toFixed(1)} of ${G.target}` : tot.toFixed(1) }); const r = rivals(G.player)[0]; if (r && r[1] > 0) l.push({ label: r[0], text: r[1].toFixed(1) }); }      // (and the best of the others)
    if (C?.tube > 0.35) l.push({ label: 'Tube', text: `${C.tube.toFixed(1)} s` }); h.rules = [...(h.rules || []), ...l]; h.score = 0; h.target = 0; if (goals.length) h.goals = { done: G.goals.count(), of: goals.length, list: goals.map((g) => ({ text: g.text, done: g.done, fresh: g.done && !g.old })) };
    // (at the end: who stood where. The best two waves in a heat, the points where points are what counts)
    let rank = null, top = 0; if (h.status !== 'playing') { for (const w of R.card.waves) if (w.score > top) top = w.score; const others = S.riders.filter((O) => O !== G.player && O.surf && !O.gone), pts = session || !!R.jet, val = (O) => (pts ? O.surf.card.tally.total : S.total(O)); if (others.length) rank = [{ name: 'You', v: val(G.player), you: true }, ...others.map((O) => ({ name: O.e.name || 'Somebody', v: val(O), you: false }))].sort((a, b) => b.v - a.v).map((r) => ({ name: r.name, text: pts ? num(r.v) : r.v.toFixed(1), you: r.you })); }
    // what is strung together just now, what has just become theirs or was lost, and how near they are to being stoked
    h.surf = { rank, top, state: R.state, wave: C ? C.score : null, total: tot, waves: n, tube: C?.tube || 0, last: R.card.last, coming: !!(R.coming || R.ready), ahead: R.state === 'wait' && h.status === 'playing' ? S.ahead(G.player) : null, sea: S.sea1, points: Y.total, best: Y.best, combo: Y.show(G.time), done: Y.last && G.time - Y.last.t < 2.4 ? Y.last : null, stoke: Y.fire > 0 ? 1 : Y.stoke, fire: Y.fire, charge: R.state === 'tow' ? R.sling : R.state === 'wait' ? (R.ready ? 1 : R.coming && R.spot ? clamp(1 - R.spot.due / 6, 0, 0.84) : 0) : R.state === 'catch' ? (R.now ? 1 : 0.5) : R.armed ? Math.min(1, R.charge / 1.2) : 0, beat: clockNow() }; h.speed = R.state === 'ride' || R.state === 'air' ? R.speed * 3.6 : null;
    if (h.status === 'playing') h.buttons = R.jet ? (R.state === 'ride' ? { a: 'Hop', b: 'Carve' } : R.state === 'air' ? { a: 'Flip', b: 'Roll' } : { a: null, b: null }) : R.state === 'wait' ? { a: R.tows ? 'Tow' : 'Paddle', b: (R.coming || R.ready) && !(teach.on && teach.n < 3 && !R.card.waves.length) ? 'Let it by' : null } : R.state === 'tow' ? { a: 'Let go', b: null } : R.state === 'catch' ? { a: 'Stand up', b: null } : R.state === 'ride' || R.state === 'rise' ? { a: R.atLip || R.h > 0.6 ? (R.armed && R.charge > 0.18 ? 'Air' : 'Snap') : 'Hop', b: R.nosey && !R.under ? 'Nose' : 'Tuck' } : R.state === 'air' ? { a: 'Flip', b: 'Grab' } : { a: null, b: null }; h.jump = false; return h;
  };
  G.focus = () => { const T = G.player; if (T && !T.gone && T.surf && !G.turns?.focus?.()) return { walker: T.walker, surf: T.surf }; return focus0(); };
  return S;
}

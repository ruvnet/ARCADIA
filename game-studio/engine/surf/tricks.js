// What is done on a wave, as a game counts it: every move has a name and a worth; moves that follow one another closely are one combination, which is worth their sum as many times over as there are
// tricks in it, and is theirs once they have ridden on out of it, or lost if they fall before that. Whoever lands enough of them is stoked for a while: everything counts double, and the board leaves
// the water higher. Nothing here knows of a game or of a board: play/surf.js tells it what was done, and asks what it came to.
//
//   MOVES[key] -> [name, weight, trick]      weight: how hard it is, against a snap at about one      trick: it adds to how many times over a combination counts (a turn at the foot of the wave does not)
//   airOf({ spin, flip, grabs, hop, high, secs, clean, kicks, shoves, tweaked, held, planted }) -> { name, weight }      spin: half turns, to either hand; flip: whole turns head over heels; grabs: the kinds of hold, in the order they were taken
//   const T = createTally();   T.did(name, weight, t, { trick, hold })   T.step(t, dt, busy, riding)   T.fell(t)   T.end(t)   T.now -> the combination in hand, or null   T.total, T.best, T.stoke (0..1), T.fire (seconds left)
//   pointsOf(weight) -> what a move is worth in points, before it is multiplied
import { clamp } from '../math.js';

export const MOVES = {
  bottom: ['Bottom turn', 0.35, false], top: ['Top turn', 0.30, false], late: ['Late drop', 0.5, false], snap: ['Snap', 0.95, true], lip: ['Off the lip', 1.45, true], cutback: ['Cutback', 1.35, true], floater: ['Floater', 1.15, true], air: ['Air', 2.1, true], tube: ['Tube', 1.25, true],
  slide: ['Tail slide', 1.25, true], powerturn: ['Power turn', 0.3, false], layback: ['Layback', 1.3, true], five: ['Hang five', 0.9, true], ten: ['Hang ten', 1.6, true], tow: ['Tow-in', 0.6, false], sling: ['Slingshot', 0.8, true],
  // what is done by how the buttons are pressed (touch.js)
  stall: ['Stalled for it', 0.5, true], pump: ['Pump', 0.22, false], revert: ['Revert', 0.55, true],
  // what the sea has in it besides water
  escort: ['Dolphin escort', 0.7, true], withdolphin: ['Air with a dolphin', 1.4, true], overdolphin: ['Over the dolphin', 2.2, true], birds: ['Through the birds', 1.1, true], flock: ['Scattered the flock', 0.45, false], sprayed: ['Sprayed', 0.8, true], party: ['Party wave', 0.9, true], close: ['Close call', 0.7, false],
};
export const GRABS = { indy: 'Indy', mute: 'Mute', nose: 'Nose grab', tail: 'Tail grab', stale: 'Stalefish', double: 'Double grab', superman: 'Superman' };
const TURNS = ['', '180', '360', '540', '720', '900', '1080'], FLIPS = ['', '', 'double ', 'triple '];
// A flight on a ski, named as those who ride them name theirs: what was let go of, over, about, round. It comes down by whole turns or not at all, so there are no halves.
//   skiAirOf({ air, high, spins, flips, back, rolls, superman, clean, pop }) -> { name, weight, trick }      air: seconds      high: metres      spins, flips, rolls: whole turns
export function skiAirOf(d) {
  const said = [], air = d.air || 0, high = d.high || 0; let w = 0;
  if (d.superman) { said.push('superman'); w += 0.8; } if (d.flips) { said.push(`${FLIPS[Math.min(3, d.flips)]}${d.back ? 'backflip' : 'front flip'}`); w += d.flips * (1.6 + 0.6 * d.flips); } if (d.rolls) { said.push(`${FLIPS[Math.min(3, d.rolls)]}barrel roll`); w += d.rolls * (1.4 + 0.5 * d.rolls); } if (d.spins) { said.push(TURNS[Math.min(6, d.spins * 2)]); w += d.spins * (1.0 + 0.4 * d.spins); }
  // (a flight with nothing done in it is worth a little, the more the longer and higher, and is no trick: it does not make a combination count more times over)
  w = said.length ? w + 0.5 + Math.min(1.0, air * 0.4) + Math.min(0.8, high * 0.15) + 0.6 * (said.length - 1) : 0.15 + Math.min(0.6, air * 0.3) + Math.min(0.4, high * 0.1);
  const name = said.length ? said.join(' ') : d.pop && high < 2.2 ? 'hop' : air > 1.1 || high > 2 ? 'big air' : 'air'; return { name: name[0].toUpperCase() + name.slice(1), weight: w * (d.clean === false ? 0.7 : 1), trick: said.length > 0 };      // (thrown up from flat water by a hop and nothing done: a Hop, however long it was)
}
export const WINDOW = 3.2, MOST = 12, POINT = 400, FIRE = 22, FILLS = 30000;      // (how long a combination waits for its next move; how many times over it counts at the most; points to a weight of one; how long somebody is stoked, and how many points it takes)
export const pointsOf = (weight) => Math.max(10, Math.round(weight * POINT / 10) * 10);

// A flight, named as surfers and those who ride boards on snow name theirs: the hold first, then head over heels, then how far round.
export function airOf(d) {
  const spin = Math.abs(d.spin || 0), flip = Math.abs(d.flip || 0), grabs = [...new Set((d.grabs || []).filter((g) => GRABS[g]))], back = (d.flip || 0) > 0, oop = (d.spin || 0) < 0;
  const g = grabs.slice(0, 2).map((k, i) => (i ? GRABS[k].toLowerCase() : GRABS[k])).join(' to '), f = flip ? (spin % 2 === 1 && flip === 1 ? 'rodeo' : `${FLIPS[Math.min(3, flip)]}${back ? 'backflip' : 'front flip'}`) : '', s = spin ? `${oop && !flip ? 'alley-oop ' : ''}${TURNS[Math.min(6, spin)]}` : '';
  // (the board turned over or round under their feet, by itself; a hold that was kept, and one that was pushed out of its line)
  const kicks = Math.min(3, d.kicks || 0), shoves = Math.min(3, d.shoves || 0), under = kicks && shoves ? 'varial flip' : kicks ? `${['', '', 'double ', 'triple '][kicks]}kickflip` : shoves ? `${['', '', 'double ', 'triple '][shoves]}shove-it` : '', long = g && (d.held || 0) > 0.7, g1 = g ? `${d.tweaked ? 'tweaked ' : ''}${d.tweaked ? g[0].toLowerCase() + g.slice(1) : g}` : '';
  let name = [g1, under, f, s].filter(Boolean).join(' '); if (!f && !s && !under) name = g ? `${g1} ${d.hop ? 'hop' : 'air'}` : d.hop ? 'hop' : 'air';
  // how hard: a flight by itself and how high it went, each half turn, each time over, each hold
  const high = clamp(d.high || 0, 0, 2.6), base = d.hop ? (spin || flip || grabs.length || under ? 0.35 : 0) : 0.85 + 0.62 * high, weight = (base + spin * (0.62 + 0.14 * spin) + flip * (1.5 + 0.5 * flip) + grabs.length * 0.42 + (flip && spin ? 0.6 : 0) + (grabs.includes('superman') ? 0.8 : 0) + kicks * (0.8 + 0.25 * kicks) + shoves * (0.7 + 0.25 * shoves) + (g && d.tweaked ? 0.4 : 0) + (long ? Math.min(0.6, (d.held - 0.5) * 0.7) : 0)) * (d.planted ? 1.15 : 1) * (d.clean === false ? 0.6 : 1);
  return { name: name[0].toUpperCase() + name.slice(1), weight };
}

export function createTally() {
  const T = { now: null, total: 0, best: 0, stoke: 0, fire: 0, combos: 0, last: null };
  T.did = (name, weight, t, o = {}) => {
    if (T.now && t - T.now.t > WINDOW && !T.now.held) bank(t); const C = T.now ||= { list: [], sum: 0, n: 0, t, t0: t, held: false };
    const p = pointsOf(weight) * (T.fire > 0 ? 2 : 1); C.sum += p; if (o.trick !== false) C.n++; C.t = t; C.held = !!o.hold; const was = C.list[C.list.length - 1]; if (was && was[0] === name) { was[1] += p; was[2]++; } else C.list.push([name, p, 1]); if (C.list.length > 9) C.list.splice(0, C.list.length - 9);
    return p;
  };
  const times = (C) => clamp(C.n, 1, MOST), worth = (C) => C.sum * times(C);
  function bank(t) { const C = T.now; if (!C) return 0; T.now = null; const p = worth(C); T.total += p; T.combos++; if (p > T.best) T.best = p; T.last = { points: p, n: C.n, t, lost: false, text: say(C) }; if (T.fire <= 0) { T.stoke = Math.min(1, T.stoke + p / FILLS); if (T.stoke >= 1) { T.stoke = 0; T.fire = FIRE; T.lit = t; } } return p; }
  const say = (C) => C.list.map(([n, , k]) => (k > 1 ? `${n} \u00d7${k}` : n)).join(' + ');
  // each step: a combination that has waited long enough for its next move is theirs. busy: they are in the air or under the lip, where nothing runs out
  T.step = (t, dt, busy, riding = true) => { if (T.fire > 0 && riding) T.fire = Math.max(0, T.fire - dt);      // (being stoked is not used up by waiting for a wave)
    const C = T.now; if (!C) return 0; if (busy) { C.t = t; return 0; } C.held = false; return t - C.t > WINDOW ? bank(t) : 0; };
  T.end = (t) => bank(t);
  T.fell = (t) => { const C = T.now; if (!C) return 0; T.now = null; const p = worth(C); T.last = { points: p, n: C.n, t, lost: true, text: say(C) }; T.stoke = Math.max(0, T.stoke - 0.15); return p; };
  T.show = (t) => { const C = T.now; return C ? { text: say(C), points: C.sum, times: times(C), worth: worth(C), left: C.held ? 1 : clamp(1 - (t - C.t) / WINDOW, 0, 1) } : null; };
  return T;
}

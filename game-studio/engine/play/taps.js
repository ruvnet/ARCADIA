// Tapping along. The world's score is played, and one part of it comes towards a line as notes to be struck with the two buttons: the main one for the low notes, the second for the high.
// A note struck within 55 thousandths of a second of its moment is right on, within 120 it is good; one not struck is missed. Each is worth points, and more with every ten in a row.
// A press that strikes nothing ends the row and leaves the hands dull for a moment, so that drumming on both buttons gets nowhere. When the music has been gone through as often as the
// chart says, whoever struck enough of the notes (the game's target, in parts of a hundred; seventy by itself) has won.
//   const T = createTaps(G, host, { part, ease, passes, delay }) -> null where the world has no score with notes to tap to
//   T.step(dt, hands, was)     T.press(lane) -> 'on' | 'good' | 'stray' | null (dull)     T.next(lane?) -> the next note not yet dealt with: { t, lane, in: seconds until it is due } | null
//   T.hud() -> { name, bpm, perBar, ahead, beat, total, done, hit, share, need, combo, best, last: { grade, lane, at, age, off }, dull, wait, notes: [[beats until due, lane, state, k] ...] }     state: 0 to come, 1 right on, 2 good, 3 missed
//   T.delay: seconds by which what is heard is late for whoever listens (a loudspeaker over Bluetooth): notes are due that much later      T.tale() -> how it went, in a sentence
//   T.backing(score) -> the score as the music plays it: with heard "yours" (the usual) the part that is tapped is left out of it, and each note struck is sounded as it is struck, so that
//     whoever plays is the drummer and a note let by is not heard. Where the sound comes late by more than six hundredths of a second that would be heard behind the music: there the part plays as written
// The clock is the game's (G.beat(): the loudspeaker's where music is heard, counted from the game's time where it is not). If it changes from the one to the other the chart begins again.
import { chartOf } from '../audio/chart.js';

export const WINDOW = { on: 0.055, good: 0.12 }, WORTH = { on: 300, good: 100 }, AHEAD = 4, DULL = 0.2, RUN = 10, MOST = 5;      // seconds either side; points; beats shown before they are due; seconds dull after a press that struck nothing; every so many in a row count a fifth more, up to twice
export function createTaps(G, host, o = {}) {
  const doc = host.doc, snd = doc.settings.sound || {}, score = snd.music === 'score' ? doc.score : null; if (!score?.parts?.length) return null;
  const chart = chartOf(score, { part: o.part, ease: o.ease, lanes: 2, passes: o.passes }); if (!chart || !chart.notes.length) return null;
  const N = chart.notes, spb = 60 / chart.bpm, state = new Uint8Array(N.length), wide = WINDOW.good / spb, fx = o.fx || (() => {});
  const T = { chart, delay: +o.delay || 0, combo: 0, best: 0, on: 0, good: 0, missed: 0, stray: 0, points: 0, last: null, over: false, kind: null, dull: 0 }; let first = 0;
  const voice = score.parts[chart.part].voice, yours = () => o.heard !== 'both' && T.delay <= 0.06;
  T.backing = (sc = score) => (yours() ? { ...sc, parts: sc.parts.map((p, i) => (i === chart.part ? { ...p, gain: 0 } : p)) } : sc); T.yours = yours;
  const late = () => (typeof host.late === 'function' ? T.delay = host.late() || 0 : T.delay), now = () => { const c = G.beat(); return c ? c.beat - late() / spb : null; };      // (whoever plays may change it in the middle of a game: it is asked for each time)
  const again = () => { first = 0; state.fill(0); Object.assign(T, { combo: 0, best: 0, on: 0, good: 0, missed: 0, stray: 0, points: 0, last: null, over: false, dull: 0 }); };
  const total = () => T.on + T.good + T.missed;

  T.press = (lane) => {
    const beat = now(); if (beat == null || T.over || G.status !== 'playing') return null; if (G.time < T.dull) return null;
    // (the earliest note of this lane that is still to be dealt with and near enough: so that none is skipped for the one after it)
    let k = -1; for (let i = first; i < N.length && N[i].t <= beat + wide; i++) if (!state[i] && N[i].lane === lane && N[i].t >= beat - wide) { k = i; break; }
    if (k < 0) { T.stray++; T.combo = 0; T.dull = G.time + DULL; T.last = { grade: 'stray', lane, t: G.time, off: 0 }; fx('tap', null, { lane, grade: 'stray' }); return 'stray'; }
    const off = (beat - N[k].t) * spb, grade = Math.abs(off) <= WINDOW.on ? 'on' : 'good'; state[k] = grade === 'on' ? 1 : 2; T[grade]++; T.combo++; T.best = Math.max(T.best, T.combo);
    T.points += Math.round(WORTH[grade] * (1 + Math.min(MOST, Math.floor(T.combo / RUN)) / MOST)); T.last = { grade, lane, t: G.time, off }; fx('tap', null, { lane, grade, run: T.combo, key: N[k].key, voice, v: N[k].v, mine: yours() }); if (T.combo > 0 && T.combo % 25 === 0) fx('run', null, { run: T.combo });
    return grade;
  };
  T.step = (dt, hands, was) => {
    const c = G.beat(); if (!c || G.status !== 'playing') return; const kind = c.counted ? 'counted' : 'heard'; if (T.kind && T.kind !== kind) again(); T.kind = kind; const beat = c.beat - late() / spb;
    if (hands?.a && !was?.a) T.press(0); if (hands?.b && !was?.b) T.press(1);
    while (first < N.length && (state[first] || N[first].t < beat - wide)) { if (!state[first]) { state[first] = 3; T.missed++; T.combo = 0; T.last = { grade: 'missed', lane: N[first].lane, t: G.time, off: 0 }; } first++; }
    G.score = T.points;
    if (!T.over && beat >= chart.beats + 0.5) { T.over = true; const share = T.share(), need = T.need(); (share * 100 >= need - 1e-9 ? G.win : G.lose)(T.tale()); }
  };
  T.share = () => (N.length ? (T.on + T.good) / N.length : 0);
  T.need = () => { const t = host.doc.settings.game?.target | 0; return t > 0 ? Math.min(100, t) : 70; };
  T.tale = () => `${T.on + T.good} of ${N.length} notes struck, ${T.on} of them right on${T.best > 1 ? `; the longest run ${T.best}` : ''}`;
  T.next = (lane) => { const beat = now(); if (beat == null) return null; for (let i = first; i < N.length; i++) if (!state[i] && (lane == null || N[i].lane === lane)) return { t: N[i].t, lane: N[i].lane, in: (N[i].t - beat) * spb, k: i }; return null; };
  T.hud = () => {
    const beat = now() ?? 0, notes = []; for (let i = Math.max(0, first - 6); i < N.length && N[i].t <= beat + AHEAD && notes.length < 40; i++) if (N[i].t >= beat - 0.75) notes.push([+(N[i].t - beat).toFixed(3), N[i].lane, state[i], i]);
    const wait = N.length && !total() && !T.stray ? Math.max(0, (N[0].t - beat) * spb) : 0;
    return { name: chart.name, bpm: chart.bpm, perBar: chart.perBar, ahead: AHEAD, beat, total: N.length, done: total(), hit: T.on + T.good, share: T.share(), need: T.need(), combo: T.combo, best: T.best, dull: G.time < T.dull, wait,
      last: T.last ? { grade: T.last.grade, lane: T.last.lane, at: +T.last.t.toFixed(3), age: +(G.time - T.last.t).toFixed(3), off: +T.last.off.toFixed(3) } : null, notes };
  };
  return T;
}

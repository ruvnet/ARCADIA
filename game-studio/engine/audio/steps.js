// A score as a grid to write in by hand: one bar of one part as rows of keys and columns of steps (four to the beat), and the score with one cell changed. Numbers in, numbers out:
// the sheet that shows it is studio/beats.js, and what is written is the world's score like any other (engine/audio/midi.js), so a game can be made of it (engine/play/taps.js).
//   STEP: a step in the score's own ticks      stepsIn(score) -> columns in a bar
//   rowsOf(part) -> [{ key, name }], the top row first: of drums the kit and whatever else the part strikes; of a tune the notes of the five-note scale that fits what is written, a little above and below it
//   cellsOf(score, part, bar) -> Map of "key:step" -> { len: steps it is held }      for the notes that begin in that bar (a note between two steps belongs to the one before)
//   toggled(score, part, bar, step, key, { v, len }) -> a score with the note that begins in that cell taken away, or, where there is none, put in
//   copied(score, part, from, to), cleared(score, part, bar), withBars(score, n), withPart(score, { name, voice }), blank(name) -> a score      (blank: four bars, a drum and a flute, one stroke)
import { Q, FORMAT, PROGRAM, MOST, drumOf, beatsInBar } from './midi.js';

export const STEP = Q / 4, KIT = [[42, 'Hat'], [76, 'Rim'], [38, 'Snare'], [45, 'Deep drum'], [36, 'Kick']], FIVE = [0, 2, 4, 7, 9];
const NOTE = ['C', 'C\u266f', 'D', 'D\u266f', 'E', 'F', 'F\u266f', 'G', 'G\u266f', 'A', 'A\u266f', 'B'], nameOf = (key) => `${NOTE[((key % 12) + 12) % 12]}${Math.floor(key / 12) - 1}`, DRUM = { kick: 'Kick', snare: 'Snare', wood: 'Rim', taiko: 'Deep drum', shaker: 'Shaker', hat: 'Hat' };
const quads = (part) => { const out = [], n = part?.notes || []; for (let i = 0; i + 3 < n.length; i += 4) out.push([n[i], n[i + 1], n[i + 2], n[i + 3]]); return out; }, flat = (l) => l.sort((a, b) => a[0] - b[0] || a[2] - b[2]).flat();
const put = (score, part, notes) => ({ ...score, parts: score.parts.map((p, i) => (i === part ? { ...p, notes } : p)) });
export const stepsIn = (score) => Math.round(beatsInBar(score) * 4);

export function rowsOf(part) {
  const keys = [...new Set(quads(part).map((q) => q[2]))];
  if (part?.drums) { const kit = KIT.map(([key, name]) => ({ key, name })), more = keys.filter((k) => !KIT.some(([key]) => key === k)).sort((a, b) => b - a).slice(0, 6).map((key) => ({ key, name: `${DRUM[drumOf(key)] || 'Drum'} ${key}` })); return [...more, ...kit]; }
  // (nothing written yet: a scale of five, D E G A B, which sits well under a flute. And while what is written lies on these rows they stay as they are: rows that moved under a hand
  //  as its first note went down would be no rows to write on)
  const USUAL = [76, 74, 71, 69, 67, 64, 62, 59, 57]; if (keys.every((k) => USUAL.includes(k))) return USUAL.map((key) => ({ key, name: nameOf(key) }));
  // the five-note scale most of what is written lies in; of two that fit as well, the one whose first note is written most
  const pcs = keys.map((k) => ((k % 12) + 12) % 12); let root = 0, most = -1; for (let r = 0; r < 12; r++) { const fit = pcs.filter((p) => FIVE.includes((p - r + 12) % 12)).length + pcs.filter((p) => p === r).length * 0.01; if (fit > most) { most = fit; root = r; } }
  const sorted = keys.slice().sort((a, b) => a - b), mid = sorted[sorted.length >> 1], lo = Math.max(sorted[0] - 5, mid - 14), hi = Math.min(sorted[sorted.length - 1] + 5, mid + 14), rows = new Set(keys.filter((k) => k >= lo && k <= hi));
  for (let k = lo; k <= hi; k++) if (FIVE.includes((((k - root) % 12) + 12) % 12)) rows.add(k);
  return [...rows].sort((a, b) => b - a).slice(0, 18).map((key) => ({ key, name: nameOf(key) }));
}

export function cellsOf(score, part, bar) {
  const per = stepsIn(score), t0 = bar * per * STEP, t1 = t0 + per * STEP, cells = new Map(); for (const [t, d, key] of quads(score.parts[part])) if (t >= t0 && t < t1) cells.set(`${key}:${Math.floor((t - t0) / STEP)}`, { len: Math.max(1, Math.round(d / STEP)) }); return cells;
}
export function toggled(score, part, bar, step, key, o = {}) {
  const p = score.parts[part], per = stepsIn(score), t0 = (bar * per + step) * STEP, notes = quads(p), here = notes.findIndex(([t, , k]) => k === key && t >= t0 && t < t0 + STEP);
  if (here >= 0) notes.splice(here, 1); else { if (notes.length >= MOST.notes) return score; notes.push([t0, Math.max(1, Math.round((o.len ?? (p.drums ? 1 : 2)) * STEP)), key, Math.max(1, Math.min(127, o.v ?? (step % 4 === 0 ? 104 : 86)))]); }
  return put(score, part, flat(notes));
}
export function cleared(score, part, bar) { const per = stepsIn(score) * STEP, t0 = bar * per; return put(score, part, flat(quads(score.parts[part]).filter(([t]) => t < t0 || t >= t0 + per))); }
export function copied(score, part, from, to) {
  const per = stepsIn(score) * STEP, a = from * per, b = to * per, notes = quads(score.parts[part]).filter(([t]) => t < b || t >= b + per); for (const [t, d, k, v] of quads(score.parts[part])) if (t >= a && t < a + per) notes.push([t - a + b, d, k, v]); return put(score, part, flat(notes));
}
export function withBars(score, n) { const bars = Math.max(1, Math.min(MOST.bars, n | 0)), end = bars * stepsIn(score) * STEP; return { ...score, bars, parts: score.parts.map((p) => ({ ...p, notes: flat(quads(p).filter(([t]) => t < end)) })) }; }
export function withPart(score, o = {}) { if (score.parts.length >= MOST.parts) return score; const voice = o.voice || 'flute', drums = voice === 'drums'; return { ...score, parts: [...score.parts, { name: String(o.name || (drums ? 'Drums' : 'Tune')).slice(0, 40), voice, gain: 1, program: PROGRAM[voice] ?? 0, drums, notes: [] }] }; }
// (a score with not a note in it is no score to a world, engine/audio/midi.js: so it begins with one deep stroke on the first beat, to start from or to take away once there is another.
//  A part may stand empty: the tune here does until it is written)
export const blank = (name = 'A tune of my own') => toggled(withPart(withPart({ format: FORMAT, name: String(name).slice(0, 60), bpm: 100, sig: [4, 4], bars: 4, parts: [] }, { name: 'Drums', voice: 'drums' }), { name: 'Tune', voice: 'flute' }), 0, 0, 0, 45);

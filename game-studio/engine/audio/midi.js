// Standard MIDI files, read and written, and the score a world keeps of one. A score is what Arcadia's own small voices (music.js: VOICES) play: parts of notes on a grid of 96 to the beat, with a
// tempo and a length in whole bars. Nothing here makes a sound or touches a page: bytes in, plain numbers out, and the other way.
//
//   readMidi(bytes) -> { format, ppq, bpm, sig: [n, d], tracks: [{ name, channel, program, drums, notes: [{ t, d, n, v }] }], problems }      t and d in beats (quarter notes), n the key, v 1..127
//   scoreOf(midi, { name }) -> score        writeMidi(score) -> Uint8Array (type 1, 960 to the quarter, a conductor track and one for each part: what Pulse Studio writes and reads)
//   checkScore(any) -> { score, problems }  a score as a world may keep it: every number within its limits, nothing else in it
//   barOf(score, bar) -> [{ beat, dur, midi, voice, gain }]      the notes that begin in that bar (it comes round again when the score is over)
//
// A score: { format: 'arcadia.score/1', name, bpm, sig: [4, 4], bars, parts: [{ name, voice, gain, program, drums, notes: [t, d, n, v, t, d, n, v ...] }] }: t and d in 96ths of a beat, whole numbers.
// Tempo: a file's first tempo is the score's; changes of tempo within it are not kept (the notes keep their places in the bar). Pitch bend, pedals and the like are left out.
export const Q = 96, FORMAT = 'arcadia.score/1', MOST = { bytes: 4 << 20, parts: 32, notes: 24000, bars: 512 };
export const SCORE_VOICES = ['pad', 'drone', 'pluck', 'koto', 'flute', 'bell', 'bass', 'sawbass', 'lead', 'drums'];
// when a part plays (part.when; left out: all the time). A part that plays only while something holds in the game is a layer that comes and goes: engine/play/layers.js says what each means
export const WHEN = ['always', 'danger', 'calm', 'streak', 'low', 'last'];
export const layered = (score) => !!score?.parts?.some((p) => p.when && p.when !== 'always');
// which of the voices an instrument of General MIDI is played by, and what each voice is called in a file that is written
export const voiceOf = (p) => (p < 8 ? 'pluck' : p < 16 ? 'bell' : p < 24 ? 'pad' : p < 32 ? 'koto' : p < 38 ? 'bass' : p < 40 ? 'sawbass' : p === 45 ? 'pluck' : p === 46 ? 'koto' : p < 48 ? 'flute' : p < 56 ? 'pad' : p < 64 ? 'lead' : p < 80 ? 'flute' : p < 88 ? 'lead' : p < 96 ? 'pad' : p < 104 ? 'drone' : p < 112 ? 'koto' : p < 120 ? 'bell' : 'pluck');
export const PROGRAM = { pluck: 0, bell: 9, pad: 89, drone: 99, koto: 107, flute: 73, bass: 33, sawbass: 38, lead: 80, drums: 0 };
export const LEVEL = { pad: 0.06, drone: 0.06, pluck: 0.09, koto: 0.09, flute: 0.08, bell: 0.045, bass: 0.15, sawbass: 0.12, lead: 0.07, drums: 1 };
// a key of the drum channel: which of the drum voices, and how loud that one is at full strength
export const drumOf = (n) => (n === 35 || n === 36 ? 'kick' : n === 38 || n === 39 || n === 40 ? 'snare' : n === 37 || n === 56 || (n >= 75 && n <= 77) ? 'wood' : n === 41 || n === 43 || n === 45 || n === 47 || n === 48 || n === 50 ? 'taiko' : n === 54 || n === 69 || n === 70 || n === 82 ? 'shaker' : 'hat');
export const DRUM_LEVEL = { kick: 0.26, snare: 0.12, wood: 0.07, taiko: 0.2, shaker: 0.04, hat: 0.045 }, DRUM_KEY = { kick: 36, snare: 38, wood: 76, taiko: 45, shaker: 70, hat: 42 };

// ------------------------------------------------------------------------------------------------ reading
export function readMidi(input) {
  const b = input instanceof Uint8Array ? input : new Uint8Array(input), problems = [], out = { format: 0, ppq: 480, bpm: 120, sig: [4, 4], tracks: [], problems };
  const tag = (i) => String.fromCharCode(b[i], b[i + 1], b[i + 2], b[i + 3]), u32 = (i) => ((b[i] << 24) | (b[i + 1] << 16) | (b[i + 2] << 8) | b[i + 3]) >>> 0, u16 = (i) => (b[i] << 8) | b[i + 1];
  if (b.length > MOST.bytes) { problems.push(`the file is ${(b.length / 1048576).toFixed(1)} MB: more than the ${MOST.bytes >> 20} MB a MIDI file may be here`); return out; }
  if (b.length < 14 || tag(0) !== 'MThd') { problems.push('this is not a Standard MIDI file: it does not begin with MThd'); return out; }
  const div = u16(12); out.format = u16(8); if (div & 0x8000) { problems.push('its time is counted in film frames, not in beats: that kind is not read'); return out; } out.ppq = div || 480;
  if (out.format > 1) { problems.push('it is a file of the third kind (several songs in one): only its first is read'); }
  let at = 8 + u32(4), nth = 0, tempo = 0, sig = null; const found = [];
  while (at + 8 <= b.length) {
    const kind = tag(at), len = u32(at + 4), end = Math.min(b.length, at + 8 + len); let i = at + 8; at = end; if (kind !== 'MTrk') continue; if (out.format > 1 && nth > 0) break;
    let tick = 0, status = 0, name = ''; const open = new Map(), byChannel = new Map(), part = (ch) => { let p = byChannel.get(ch); if (!p) byChannel.set(ch, (p = { channel: ch, program: 0, notes: [], first: Infinity })); return p; };
    const vlq = () => { let v = 0; for (let k = 0; k < 4 && i < end; k++) { const c = b[i++]; v = (v << 7) | (c & 0x7f); if (!(c & 0x80)) break; } return v; };
    while (i < end) {
      tick += vlq(); if (i >= end) break; let s = b[i];
      if (s === 0xff) { const type = b[i + 1]; i += 2; const n = vlq(); if (type === 0x51 && n >= 3 && !tempo) tempo = (b[i] << 16) | (b[i + 1] << 8) | b[i + 2]; else if (type === 0x58 && n >= 2 && !sig) sig = [b[i] || 4, 1 << Math.min(6, b[i + 1])]; else if (type === 0x03 && !name) name = new TextDecoder('utf-8', { fatal: false }).decode(b.subarray(i, Math.min(end, i + n))).replace(/[\u0000-\u001f\u007f]+/g, ' ').trim().slice(0, 60); i += n; if (type === 0x2f) break; continue; }
      if (s === 0xf0 || s === 0xf7) { i++; i += vlq(); continue; }
      if (s & 0x80) { status = s; i++; } else s = status; if (!(s & 0x80)) { i++; continue; }      // (a byte with nothing before it to say what it is: passed over)
      const hi = s & 0xf0, ch = s & 0x0f, d1 = b[i], d2 = hi === 0xc0 || hi === 0xd0 ? 0 : b[i + 1]; i += hi === 0xc0 || hi === 0xd0 ? 1 : 2;
      if (hi === 0xc0) { const p = part(ch); if (!p.notes.length) p.program = d1 & 0x7f; }
      else if (hi === 0x90 && d2 > 0) { const k = ch * 128 + d1; (open.get(k) || open.set(k, []).get(k)).push([tick, d2]); const p = part(ch); p.first = Math.min(p.first, tick); }
      else if (hi === 0x80 || hi === 0x90) { const l = open.get(ch * 128 + d1), on = l && l.shift(); if (on) part(ch).notes.push({ t: on[0] / out.ppq, d: Math.max(1 / Q, (tick - on[0]) / out.ppq), n: d1, v: on[1] }); }
    }
    for (const [k, l] of open) for (const on of l) part(k >> 7).notes.push({ t: on[0] / out.ppq, d: Math.max(1 / Q, (tick - on[0]) / out.ppq), n: k & 127, v: on[1] });      // (a key never let go: until the track ends)
    for (const p of [...byChannel.values()].sort((x, y) => x.channel - y.channel)) if (p.notes.length) { p.notes.sort((x, y) => x.t - y.t || x.n - y.n); found.push({ name: name || '', channel: p.channel, program: p.program, drums: p.channel === 9, notes: p.notes }); }
    nth++;
  }
  if (!nth) problems.push('there is no track in it'); else if (!found.length) problems.push('there is not a note in it');
  out.bpm = tempo ? Math.round(6e7 / tempo * 100) / 100 : 120; out.sig = sig || [4, 4]; out.tracks = found; return out;
}

// ------------------------------------------------------------------------------------------------ a score of it
const clampN = (v, a, b) => Math.max(a, Math.min(b, v)), NAMES = { pad: 'Pad', drone: 'Drone', pluck: 'Keys', koto: 'Strings', flute: 'Wind', bell: 'Bells', bass: 'Bass', sawbass: 'Synth bass', lead: 'Lead', drums: 'Drums' };
export function scoreOf(midi, o = {}) {
  const problems = [...(midi.problems || [])], sig = [clampN(midi.sig?.[0] | 0 || 4, 1, 16), [1, 2, 4, 8, 16].includes(midi.sig?.[1]) ? midi.sig[1] : 4], perBar = sig[0] * 4 / sig[1]; let tracks = midi.tracks || [];
  if (tracks.length > MOST.parts) { problems.push(`it has ${tracks.length} parts: the ${MOST.parts} with the most notes are kept`); tracks = tracks.slice().sort((a, b) => b.notes.length - a.notes.length).slice(0, MOST.parts).sort((a, b) => midi.tracks.indexOf(a) - midi.tracks.indexOf(b)); }
  let total = tracks.reduce((a, t) => a + t.notes.length, 0), keep = 1; if (total > MOST.notes) { keep = MOST.notes / total; problems.push(`it has ${total.toLocaleString('en')} notes: it is cut off after the first ${MOST.notes.toLocaleString('en')}`); }
  // (cut off in time, not part by part: every part ends at the same bar)
  let until = Infinity; if (keep < 1) { const all = tracks.flatMap((t) => t.notes.map((n) => n.t)).sort((a, b) => a - b); until = all[MOST.notes - 1]; }
  const first = Math.min(...tracks.map((t) => (t.notes[0] ? t.notes[0].t : Infinity))), lead = Number.isFinite(first) ? Math.floor(first / perBar) * perBar : 0;      // (bars of nothing before the first note are left out)
  until = Math.min(until, lead + MOST.bars * perBar); let end = 0; const seen = {};
  const parts = tracks.map((t) => { const voice = t.drums ? 'drums' : voiceOf(t.program | 0), notes = []; for (const n of t.notes) { if (n.t > until) break; const at = Math.round((n.t - lead) * Q), d = Math.max(1, Math.round(n.d * Q)); notes.push(at, d, clampN(n.n | 0, 0, 127), clampN(n.v | 0, 1, 127)); end = Math.max(end, n.t - lead + Math.min(n.d, perBar)); }
    seen[voice] = (seen[voice] || 0) + 1; return { name: (t.name || NAMES[voice]) + (!t.name && seen[voice] > 1 ? ` ${seen[voice]}` : ''), voice, gain: 1, program: t.program | 0, drums: !!t.drums, notes }; }).filter((p) => p.notes.length);
  const bars = clampN(Math.ceil((end - 1e-6) / perBar), 1, MOST.bars), score = { format: FORMAT, name: String(o.name || 'Score').replace(/\.(mid|midi|smf)$/i, '').replace(/[\u0000-\u001f\u007f]+/g, ' ').trim().slice(0, 60) || 'Score', bpm: clampN(Math.round((midi.bpm || 120) * 100) / 100, 20, 300), sig, bars, parts };
  if (until >= lead + MOST.bars * perBar && end > MOST.bars * perBar) problems.push(`it is longer than ${MOST.bars} bars: the rest is left off`);
  return { score, problems };
}
// what a world may keep: the same, with every number looked at. A part may stand empty (one that is being written, studio/beats.js);
// a score with not a note in any part is none. (A MIDI file's empty tracks are left out where it is read, above.)
export function checkScore(s) {
  const problems = [], bad = (m) => { problems.push(m); return { score: null, problems }; }; if (s == null) return { score: null, problems }; if (typeof s !== 'object' || s.format !== FORMAT) return bad(`a score is { format: "${FORMAT}", name, bpm, sig, bars, parts }`);
  const sig = Array.isArray(s.sig) && s.sig.length === 2 && s.sig[0] >= 1 && s.sig[0] <= 16 && [1, 2, 4, 8, 16].includes(s.sig[1]) ? [s.sig[0] | 0, s.sig[1]] : [4, 4], perBar = sig[0] * 4 / sig[1], bars = clampN(s.bars | 0, 1, MOST.bars), span = bars * perBar * Q;
  if (!Array.isArray(s.parts) || !s.parts.length) return bad('a score needs at least one part'); if (s.parts.length > MOST.parts) return bad(`a score has ${MOST.parts} parts at most`); let total = 0; const parts = [];
  for (const [i, p] of s.parts.entries()) { if (!p || !Array.isArray(p.notes) || p.notes.length % 4) return bad(`part ${i + 1}: its notes are numbers in fours (when, how long, which key, how hard)`); const voice = SCORE_VOICES.includes(p.voice) ? p.voice : p.drums ? 'drums' : 'pluck', notes = [];
    for (let k = 0; k < p.notes.length; k += 4) { const t = p.notes[k], d = p.notes[k + 1], n = p.notes[k + 2], v = p.notes[k + 3]; if (![t, d, n, v].every(Number.isFinite)) return bad(`part ${i + 1}: note ${k / 4 + 1} is not four numbers`); if (t < 0 || t >= span) continue; notes.push(Math.round(t), clampN(Math.round(d), 1, span), clampN(n | 0, 0, 127), clampN(v | 0, 1, 127)); }
    total += notes.length / 4; parts.push({ name: String(p.name || NAMES[voice]).slice(0, 60), voice, gain: clampN(Number.isFinite(p.gain) ? p.gain : 1, 0, 2), program: clampN(p.program | 0, 0, 127), drums: voice === 'drums', notes, ...(WHEN.includes(p.when) && p.when !== 'always' ? { when: p.when } : {}) }); }
  // (the General MIDI instrument a part is written out with is its own where that is the voice it plays here, else the voice's: so a part given another instrument, or written with none, is that instrument in other programs too)
  for (const p of parts) p.program = p.drums ? 0 : voiceOf(p.program) === p.voice ? p.program : PROGRAM[p.voice];
  if (total > MOST.notes) return bad(`a score has ${MOST.notes.toLocaleString('en')} notes at most; this has ${total.toLocaleString('en')}`); if (!total) return bad('there is not a note in it');
  return { score: { format: FORMAT, name: String(s.name || 'Score').slice(0, 60), bpm: clampN(Number(s.bpm) || 120, 20, 300), sig, bars, parts }, problems };
}

// ------------------------------------------------------------------------------------------------ playing: the notes of a bar
// (found once for each score and kept beside it: which notes begin in which bar)
const laid = new WeakMap();
const layOut = (score) => { const perBar = score.sig[0] * 4 / score.sig[1] * Q, bars = Array.from({ length: score.bars }, () => []), thick = new Float32Array(score.bars); score.parts.forEach((p, pi) => { for (let k = 0; k < p.notes.length; k += 4) { const b = Math.floor(p.notes[k] / perBar); if (b < score.bars) { bars[b].push(pi, k); thick[b]++; } } });
  // how loud the whole is: a score with many notes at once is turned down, so that it is of a loudness with the music that writes itself
  const most = [...thick].sort((a, b) => b - a)[Math.floor(score.bars * 0.1)] || 1, perBeat = most / (perBar / Q), level = clampN(1.9 / Math.sqrt(Math.max(1, perBeat)), 0.35, 1.6); return { bars, perBar, level }; };
export function barOf(score, bar) {
  let L = laid.get(score); if (!L) laid.set(score, (L = layOut(score))); const b = ((bar % score.bars) + score.bars) % score.bars, list = L.bars[b], out = [], from = b * L.perBar;
  for (let i = 0; i < list.length; i += 2) { const p = score.parts[list[i]], k = list[i + 1], n = p.notes[k + 2], v = p.notes[k + 3] / 127, drum = p.drums ? drumOf(n) : null; out.push({ part: list[i], beat: (p.notes[k] - from) / Q, dur: p.notes[k + 1] / Q, midi: n, voice: drum || p.voice, gain: (drum ? DRUM_LEVEL[drum] : LEVEL[p.voice] || 0.08) * p.gain * (0.35 + 0.65 * v * v) * L.level }); }
  return out;
}
export const beatsInBar = (score) => score.sig[0] * 4 / score.sig[1];

// ------------------------------------------------------------------------------------------------ writing
export function writeMidi(score) {
  const PPQ = 960, k = PPQ / Q, bytes = [], push = (...v) => { for (const x of v) bytes.push(x & 255); }, str = (s) => [...new TextEncoder().encode(s)], vlq = (v) => { const o = [v & 0x7f]; while ((v >>= 7) > 0) o.unshift((v & 0x7f) | 0x80); return o; };
  const chunk = (id, body) => { push(...str(id), body.length >>> 24, body.length >>> 16, body.length >>> 8, body.length); for (const x of body) bytes.push(x); }, meta = (type, data) => [0xff, type, ...vlq(data.length), ...data];
  chunk('MThd', [0, 1, (score.parts.length + 1) >> 8, (score.parts.length + 1) & 255, PPQ >> 8, PPQ & 255]);
  const mpq = Math.round(6e7 / score.bpm), span = score.bars * beatsInBar(score) * PPQ;
  chunk('MTrk', [0, ...meta(0x03, str(score.name || 'Score')), 0, ...meta(0x51, [mpq >> 16, mpq >> 8, mpq]), 0, ...meta(0x58, [score.sig[0], Math.round(Math.log2(score.sig[1])), 24, 8]), ...vlq(span), ...meta(0x2f, [])]);
  let free = 0; for (const p of score.parts) {
    const ch = p.drums ? 9 : (free === 9 ? ++free : free) % 16; if (!p.drums) free++; const ev = []; for (let i = 0; i < p.notes.length; i += 4) { const t = Math.round(p.notes[i] * k), d = Math.max(1, Math.round(p.notes[i + 1] * k)); ev.push([t, 1, p.notes[i + 2], p.notes[i + 3]], [Math.min(span, t + d), 0, p.notes[i + 2], 0]); }
    ev.sort((a, b) => a[0] - b[0] || a[1] - b[1]); const body = [0, ...meta(0x03, str(p.name || 'Part'))]; if (!p.drums) body.push(0, 0xc0 | ch, p.program ?? PROGRAM[p.voice] ?? 0); let at = 0;
    for (const [t, on, n, v] of ev) { body.push(...vlq(t - at), (on ? 0x90 : 0x80) | ch, n, on ? v : 0); at = t; } body.push(...vlq(Math.max(0, span - at)), ...meta(0x2f, [])); chunk('MTrk', body);
  }
  return new Uint8Array(bytes);
}

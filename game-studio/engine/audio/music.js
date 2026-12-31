// Music that writes itself: a style is a tempo, a scale, a round of chords and a few layers (a pad, a bass, a tune, drums), and
// each bar is worked out from the style, the bar's number and a seed. The same three always give the same bar, so a world's music
// is the same every time it is played, and a different seed gives a different tune in the same manner. Nothing is recorded and
// nothing is downloaded: the notes are played by the small voices at the foot of this file (synth.js).
//   barEvents(style, bar, seed, intensity) -> [{ beat, dur (beats), midi, voice, gain }]       (plain numbers: runs anywhere)
//   createMusic(ctx, dest) -> M: M.start(style, { seed, intensity }), M.stop(fade), M.playing, M.style, M.bar
//                              M.start('score', { score }): a score a world keeps (midi.js) instead of a style, played by the same voices and begun again when it is over
//                              M.clock() -> { bpm, perBar, beat, bar, at } or null: where in the music whoever listens is just now (beat: counted from its start; at: 0..1 through the bar)
//   renderMusic(style, bars, { seed, intensity, sampleRate }) -> AudioBuffer (in a browser: for tests, and for keeping a tune as a file)
// The styles are written from what is known to sit well together (five-note scales, chord notes on the strong beats, tunes that
// come round again); they are checked by measurement and have not been listened to here.
import { tone, noise, midiHz, rng, roomImpulse } from './synth.js';
import { barOf, beatsInBar, layered } from './midi.js';

export const SCALES = { major: [0, 2, 4, 5, 7, 9, 11], minor: [0, 2, 3, 5, 7, 8, 10], penta: [0, 2, 4, 7, 9], minpenta: [0, 3, 5, 7, 10], insen: [0, 1, 5, 7, 10], lydian: [0, 2, 4, 6, 7, 9, 11], mixo: [0, 2, 4, 5, 7, 9, 10] };
// the note of a scale at a degree, which may run past the top of the scale (the octave above) or below its foot
export const scaleNote = (root, scale, degree) => { const n = scale.length, o = Math.floor(degree / n); return root + 12 * o + scale[degree - o * n]; };
const mix = (a, b) => (Math.imul(a | 0, 73856093) ^ Math.imul(b | 0, 19349663) ^ 0x9e3779b9) >>> 0;

// Patterns are sixteen steps to the bar: x a note, X a loud one, o a soft one (for a bass: o the octave, f the fifth), . a rest.
// A layer plays when the music's intensity (0..1) is at or above its `from`; `every` and `on` make it play only some bars.
export const STYLES = {
  calm: { label: 'Calm', level: 2.0, bpm: 76, root: 60, scale: 'penta', prog: [0, 3, 1, 4], layers: [
    { kind: 'pad', voice: 'pad', oct: 0, gain: 0.07 },
    { kind: 'bass', voice: 'bass', oct: -2, gain: 0.16, pattern: 'x.......x.......', len: 6 },
    { kind: 'melody', voice: 'pluck', oct: 1, gain: 0.1, range: [0, 8], rhythms: ['x...x.....x.....', '..x...x...x.x...', 'x.....x.x.......', '....x...x...x...'], phrase: 4, from: 0.3 },
    { kind: 'arp', voice: 'bell', oct: 1, gain: 0.035, pattern: '....x.......x...', order: [4, 2], from: 0.7 }] },
  village: { label: 'Village', level: 1.7, bpm: 84, root: 62, scale: 'insen', prog: [0, 0, 3, 0], layers: [
    { kind: 'drone', voice: 'drone', oct: -2, gain: 0.06 },
    { kind: 'melody', voice: 'koto', oct: 0, gain: 0.12, range: [-2, 7], rhythms: ['x..x..x...x.....', 'x.....x..x..x...', 'x.x...x.....x...', '..x..x..x.......'], phrase: 4 },
    { kind: 'melody', voice: 'flute', oct: 1, gain: 0.07, range: [0, 6], rhythms: ['x.......x.......', '........x.......', 'x...........x...', '................'], phrase: 8, maxLen: 8, from: 0.45, salt: 7 },
    { kind: 'drum', voice: 'taiko', gain: 0.3, pattern: 'x.........x.....', every: 2, on: 1, from: 0.5 },
    { kind: 'drum', voice: 'wood', gain: 0.08, pattern: '....x.......x.x.', from: 0.75 }] },
  arcade: { label: 'Arcade', level: 2.1, bpm: 132, root: 57, scale: 'minor', prog: [0, 5, 2, 6], layers: [
    { kind: 'bass', voice: 'sawbass', oct: -1, gain: 0.13, pattern: 'x.x.x.x.x.x.x.o.', len: 2 },
    { kind: 'arp', voice: 'lead', oct: 1, gain: 0.06, pattern: 'x.xx.xx.x.xx.xx.', order: [0, 2, 4, 7, 4, 2] },
    { kind: 'melody', voice: 'pluck', oct: 2, gain: 0.07, range: [0, 9], rhythms: ['x...x...x.x.x...', 'x.x...x.....x...', '..x.x...x...x.x.', 'x.......x.x.....'], phrase: 4, from: 0.55 },
    { kind: 'drum', voice: 'kick', gain: 0.34, pattern: 'x.......x.x.....', fill: 'x...x...x.x.x.x.' },
    { kind: 'drum', voice: 'snare', gain: 0.16, pattern: '....x.......x...', fill: '....x.......xxxx' },
    { kind: 'drum', voice: 'hat', gain: 0.05, pattern: 'x.x.x.x.x.x.x.x.', from: 0.35 }] },
  race: { label: 'Race', level: 1.75, bpm: 140, root: 52, scale: 'minor', prog: [0, 0, 5, 6], layers: [
    { kind: 'bass', voice: 'sawbass', oct: -1, gain: 0.13, pattern: 'xxx.xxx.xxx.xxo.', len: 1 },
    { kind: 'pad', voice: 'pad', oct: 1, gain: 0.045 },
    { kind: 'arp', voice: 'lead', oct: 1, gain: 0.05, pattern: '..x...x...x...x.', order: [4, 2, 0, 2], from: 0.4 },
    { kind: 'melody', voice: 'lead', oct: 2, gain: 0.045, range: [0, 7], rhythms: ['x.....x...x.....', 'x...x.......x...', '..x...x...x.x...', 'x...............'], phrase: 4, from: 0.5 },
    { kind: 'drum', voice: 'kick', gain: 0.36, pattern: 'x...x...x...x...', fill: 'x...x...x.x.xxxx' },
    { kind: 'drum', voice: 'snare', gain: 0.15, pattern: '....x.......x...' },
    { kind: 'drum', voice: 'hat', gain: 0.05, pattern: '..x...x...x...x.' },
    { kind: 'drum', voice: 'shaker', gain: 0.03, pattern: 'x.xxx.xxx.xxx.xx', from: 0.6 }] },
  mist: { label: 'Mist', level: 1.5, bpm: 56, root: 50, scale: 'minpenta', prog: [0, 0, 3, 2], layers: [
    { kind: 'drone', voice: 'drone', oct: -1, gain: 0.07 },
    { kind: 'pad', voice: 'pad', oct: 1, gain: 0.04, every: 2, on: 0 },
    { kind: 'melody', voice: 'bell', oct: 2, gain: 0.05, range: [0, 6], rhythms: ['x...............', '........x.......', 'x.........x.....', '................'], phrase: 8, maxLen: 12 },
    { kind: 'melody', voice: 'koto', oct: 0, gain: 0.07, range: [-2, 4], rhythms: ['................', 'x.....x.........', '................', '........x..x....'], phrase: 8, from: 0.5, salt: 5 },
    { kind: 'drum', voice: 'taiko', gain: 0.22, pattern: 'x...............', every: 4, on: 3, from: 0.7 }] },
  flight: { label: 'Flight', level: 1.6, bpm: 100, root: 53, scale: 'lydian', prog: [0, 1, 0, 5], layers: [
    { kind: 'pad', voice: 'pad', oct: 1, gain: 0.06 },
    { kind: 'bass', voice: 'bass', oct: -1, gain: 0.15, pattern: 'x.....x...x.....', len: 4 },
    { kind: 'arp', voice: 'pluck', oct: 2, gain: 0.07, pattern: 'x..x..x..x..x.x.', order: [0, 2, 4, 7, 4, 2] },
    { kind: 'melody', voice: 'flute', oct: 2, gain: 0.06, range: [0, 7], rhythms: ['x.......x...x...', 'x...........x...', 'x...x.......x...', 'x...............'], phrase: 4, maxLen: 8, from: 0.5 },
    { kind: 'drum', voice: 'kick', gain: 0.26, pattern: 'x.........x.....', from: 0.4 },
    { kind: 'drum', voice: 'shaker', gain: 0.035, pattern: '..x...x...x...x.', from: 0.4 }] },
  yard: { label: 'Yard', level: 2.6, bpm: 104, root: 55, scale: 'mixo', prog: [0, 6, 3, 0], layers: [
    { kind: 'bass', voice: 'bass', oct: -1, gain: 0.17, pattern: 'x.....x.x...f...', len: 2 },
    { kind: 'arp', voice: 'pluck', oct: 1, gain: 0.09, pattern: '..x.x...x.x...x.', order: [0, 2, 4, 2] },
    { kind: 'melody', voice: 'pluck', oct: 2, gain: 0.07, range: [0, 8], rhythms: ['x..x..x.....x...', 'x.x.....x..x....', '....x.x...x...x.', 'x.......x.x.....'], phrase: 4, from: 0.5, salt: 3 },
    { kind: 'drum', voice: 'wood', gain: 0.1, pattern: 'x...x..x..x.x...' },
    { kind: 'drum', voice: 'kick', gain: 0.26, pattern: 'x.......x.......', from: 0.3 },
    { kind: 'drum', voice: 'shaker', gain: 0.035, pattern: '..x...x...x...x.', from: 0.45 }] },
};
export const MUSIC = Object.keys(STYLES);

const STEPS = [-2, -1, -1, 0, 1, 1, 2], LOUD = { x: 1, X: 1.3, o: 0.6 };
const GEN = {
  pad(out, L, x) { for (const k of [0, 2, 4]) { let m = x.N(x.chord + k, L.oct || 0); if (m > x.S.root + 12 * (L.oct || 0) + 14) m -= 12; out.push({ beat: 0, dur: 4, midi: m, voice: L.voice, gain: L.gain }); } },
  drone(out, L, x) { const m = x.N(0, L.oct || -1); out.push({ beat: 0, dur: 4, midi: m, voice: L.voice, gain: L.gain }, { beat: 0, dur: 4, midi: m + 7, voice: L.voice, gain: L.gain * 0.6 }); },
  bass(out, L, x) { let base = x.N(x.chord, L.oct || -1); if (base - (x.S.root + 12 * (L.oct || -1)) > 6) base -= 12;            // a chord high in the scale is played under the keynote, not a sixth above it
    for (let i = 0; i < 16; i++) { const ch = L.pattern[i]; if (ch === '.') continue; out.push({ beat: i / 4, dur: (L.len || 2) / 4, midi: ch === 'f' ? base + 7 : ch === 'o' ? base + 12 : base, voice: L.voice, gain: L.gain }); } },
  arp(out, L, x) { let k = 0; for (let i = 0; i < 16; i++) { if (L.pattern[i] === '.') continue; const d = L.order[k++ % L.order.length]; out.push({ beat: i / 4, dur: (L.len || 1.5) / 4, midi: x.N(x.chord + (d === 7 ? x.n : d), L.oct || 0), voice: L.voice, gain: L.gain * (LOUD[L.pattern[i]] || 1) }); } },
  // a tune: it starts each bar on a note of the chord and walks the scale from there. The walk is settled by the bar's place in its
  // phrase, so the phrase comes round again the same; every other time round, its last bar goes another way.
  melody(out, L, x) {
    const P = L.phrase || 4, pb = x.bar % P, cyc = Math.floor(x.bar / P), vary = cyc % 2 === 1 && pb === P - 1, R = rng(mix(mix(x.seed, (L.salt || 1) * 131), vary ? 977 + cyc : pb) || 1);
    const mask = L.rhythms[pb % L.rhythms.length], [lo, hi] = L.range; let deg = x.chord + [0, 2, 4][Math.floor(R() * 3)], first = true;
    while (deg > hi) deg -= x.n; while (deg < lo) deg += x.n;
    for (let i = 0; i < 16; i++) { if (mask[i] === '.') continue; if (!first) deg = Math.max(lo, Math.min(hi, deg + STEPS[Math.floor(R() * STEPS.length)])); first = false;
      let n = 1; while (i + n < 16 && mask[i + n] === '.') n++; n = Math.min(n, L.maxLen || 4);
      out.push({ beat: i / 4, dur: n / 4 * 0.95, midi: x.N(deg, L.oct || 0), voice: L.voice, gain: L.gain * (i % 4 === 0 ? 1 : 0.85) }); }
  },
  drum(out, L, x) { const p = L.fill && x.bar % 8 === 7 ? L.fill : L.pattern; for (let i = 0; i < 16; i++) if (p[i] !== '.') out.push({ beat: i / 4, dur: 0.25, midi: 0, voice: L.voice, gain: L.gain * (LOUD[p[i]] || 1) }); },
};

export function barEvents(style, bar, seed = 1, intensity = 0.6) {
  const S = STYLES[style]; if (!S) return []; const scale = SCALES[S.scale], out = [], x = { S, bar, seed, chord: S.prog[bar % S.prog.length], n: scale.length, N: (deg, oct = 0) => scaleNote(S.root + 12 * oct, scale, deg) };
  for (const L of S.layers) { if ((L.from || 0) > intensity) continue; if (L.every && bar % L.every !== (L.on || 0)) continue; GEN[L.kind](out, L, x); }
  return out.sort((a, b) => a.beat - b.beat || a.midi - b.midi);
}
export const barSeconds = (style) => 240 / STYLES[style].bpm;

// ---- the players. Each: (ctx, out, t, midi, seconds, gain). SEND: how much of each goes to the room (the rest is heard dry).
const hz = midiHz;
export const VOICES = {
  pad: (c, o, t, m, d, g) => { const f = hz(m); for (const det of [-7, 7]) tone(c, o, t, { type: 'triangle', f, detune: det, gain: g * 0.5, a: Math.min(0.6, d * 0.3), d: 0.3, s: 0.8, hold: Math.max(0, d - 0.9), r: 0.9, lp: 1500 }); tone(c, o, t, { f: f / 2, gain: g * 0.35, a: 0.4, d: 0.3, s: 0.8, hold: Math.max(0, d - 0.7), r: 0.8 }); },
  drone: (c, o, t, m, d, g) => { const f = hz(m); tone(c, o, t, { f, gain: g, a: 1.2, d: 0.4, s: 0.85, hold: Math.max(0, d - 1.4), r: 1.8 }); tone(c, o, t, { type: 'triangle', f: f * 2, detune: 4, gain: g * 0.3, a: 1.4, d: 0.4, s: 0.8, hold: Math.max(0, d - 1.6), r: 1.8, lp: 900 }); },
  pluck: (c, o, t, m, d, g) => { const f = hz(m); tone(c, o, t, { type: 'triangle', f, gain: g, a: 0.004, d: Math.min(0.9, 0.25 + d * 0.5) }); tone(c, o, t, { f: f * 2, gain: g * 0.3, a: 0.003, d: 0.12 }); },
  koto: (c, o, t, m, d, g) => { const f = hz(m); tone(c, o, t, { type: 'sawtooth', f: f * 1.012, to: f, glide: 0.05, gain: g, a: 0.003, d: 0.7, lp: 3400, lpTo: 500, lpTime: 0.3, q: 1.2 }); tone(c, o, t, { f: f * 2, gain: g * 0.2, a: 0.003, d: 0.2 }); },
  flute: (c, o, t, m, d, g) => { const f = hz(m), e = { a: 0.07, d: 0.1, s: 0.85, hold: Math.max(0, d - 0.25), r: 0.2, vib: { rate: 5.2, depth: 14, delay: 0.18 } }; tone(c, o, t, { f, gain: g, ...e }); tone(c, o, t, { type: 'triangle', f, gain: g * 0.25, ...e }); noise(c, o, t, { gain: g * 0.25, a: 0.02, d: 0.09, filter: 'bandpass', f: f * 2, q: 2 }); },
  bell: (c, o, t, m, d, g) => { const f = hz(m); tone(c, o, t, { f, gain: g, a: 0.004, d: 1.3 }); tone(c, o, t, { f: f * 2.76, gain: g * 0.3, a: 0.004, d: 0.7 }); tone(c, o, t, { f: f * 5.4, gain: g * 0.12, a: 0.003, d: 0.3 }); },
  bass: (c, o, t, m, d, g) => { const f = hz(m); tone(c, o, t, { type: 'triangle', f, gain: g, a: 0.005, d: Math.max(0.12, Math.min(0.6, d)), lp: 900 }); tone(c, o, t, { type: 'sawtooth', f, gain: g * 0.2, a: 0.005, d: 0.14, lp: 1200 }); },
  sawbass: (c, o, t, m, d, g) => tone(c, o, t, { type: 'sawtooth', f: hz(m), gain: g, a: 0.004, d: Math.max(0.08, Math.min(0.22, d)), lp: 1400, lpTo: 300, lpTime: 0.15, q: 2 }),
  lead: (c, o, t, m, d, g) => tone(c, o, t, { type: 'square', f: hz(m), gain: g * 0.6, a: 0.005, d: 0.08, s: 0.6, hold: Math.max(0, d - 0.16), r: 0.08, lp: 3200 }),
  kick: (c, o, t, m, d, g) => { tone(c, o, t, { f: 150, to: 44, glide: 0.1, gain: g, a: 0.002, d: 0.2 }); noise(c, o, t, { gain: g * 0.25, d: 0.012, filter: 'lowpass', f: 3000 }); },
  snare: (c, o, t, m, d, g) => { noise(c, o, t, { gain: g, d: 0.13, filter: 'bandpass', f: 1900, q: 0.7 }); tone(c, o, t, { type: 'triangle', f: 200, to: 140, glide: 0.06, gain: g * 0.6, d: 0.08 }); },
  hat: (c, o, t, m, d, g) => noise(c, o, t, { gain: g, d: 0.035, filter: 'highpass', f: 7000 }),
  shaker: (c, o, t, m, d, g) => noise(c, o, t, { gain: g, a: 0.01, d: 0.05, filter: 'bandpass', f: 5200, q: 1.5 }),
  wood: (c, o, t, m, d, g) => tone(c, o, t, { f: 900, to: 760, glide: 0.03, gain: g, a: 0.002, d: 0.06 }),
  taiko: (c, o, t, m, d, g) => { tone(c, o, t, { f: 98, to: 52, glide: 0.16, gain: g, a: 0.003, d: 0.34 }); noise(c, o, t, { kind: 'brown', gain: g * 0.7, d: 0.09, filter: 'lowpass', f: 600 }); },
};
const SEND = { pad: 0.5, drone: 0.5, pluck: 0.35, koto: 0.4, flute: 0.5, bell: 0.5, lead: 0.2, snare: 0.1, wood: 0.2, taiko: 0.25 };

// a place for one playing of a style: a gain that everything goes through (so it can be faded and cut), and a room
function openSession(ctx, dest, o = {}) {
  const g = ctx.createGain(), wet = ctx.createGain(), buses = {}, parts = {}, byPart = [], level = []; g.connect(dest);
  if (o.reverb !== false) { const rev = ctx.createConvolver(), back = ctx.createGain(); rev.buffer = roomImpulse(ctx, 1.6); back.gain.value = 0.55; wet.connect(rev); rev.connect(back); back.connect(g); }
  const S = { g, bus(voice) { if (buses[voice]) return buses[voice]; const b = ctx.createGain(); b.connect(g); const s = SEND[voice] || 0; if (s > 0 && o.reverb !== false) { const sg = ctx.createGain(); sg.gain.value = s; b.connect(sg); sg.connect(wet); } return (buses[voice] = b); },
    // (a score with parts that come and go, M.mix: each part has a gain of its own on the way to its voice's bus, made when its first note is. `wait`: the parts that begin silent,
    //  in a game that will open them; in the studio, where nothing does, every part is heard)
    wait: [], level: (i) => level[i] ?? (S.wait[i] ? 0 : 1),
    part(i, voice) { const key = i + ':' + voice; if (parts[key]) return parts[key]; const p = ctx.createGain(); p.gain.value = S.level(i); p.connect(S.bus(voice)); (byPart[i] ||= []).push(p); return (parts[key] = p); },
    mix(i, v, glide) { if (S.level(i) === v) return; level[i] = v; const t = ctx.currentTime; for (const p of byPart[i] || []) { try { p.gain.cancelScheduledValues(t); p.gain.setTargetAtTime(v, t, glide); } catch { p.gain.value = v; } } } };
  return S;
}
function scheduleBar(ctx, session, style, bar, seed, intensity, t0) {
  const beat = 60 / STYLES[style].bpm, ev = barEvents(style, bar, seed, intensity);
  const level = STYLES[style].level || 1;          // (each style's own, set by measurement so that they are of a loudness with one another)
  for (const e of ev) VOICES[e.voice](ctx, session.bus(e.voice), t0 + e.beat * beat, e.midi, e.dur * beat, e.gain * level); return ev.length;
}
// (a bar of a score: the same, from what is written down. A note is held no longer than eight seconds: a key that was never let go in the file would otherwise sound until the end)
function scheduleScoreBar(ctx, session, score, bar, t0) { const beat = 60 / score.bpm, ev = barOf(score, bar), lay = layered(score); for (const e of ev) (VOICES[e.voice] || VOICES.pluck)(ctx, lay ? session.part(e.part, e.voice) : session.bus(e.voice), t0 + e.beat * beat, e.midi, Math.min(8, e.dur * beat), e.gain); return ev.length; }
export const scoreBarSeconds = (score) => beatsInBar(score) * 60 / score.bpm;

export function createMusic(ctx, dest, o = {}) {
  const M = { style: null, score: null, seed: 1, intensity: 0.6, bar: 0, playing: false, notes: 0 }; let session = null, timer = null, next = 0;
  const lenOf = () => (M.score ? scoreBarSeconds(M.score) : barSeconds(M.style));
  const tick = () => { if (!M.playing || ctx.state !== 'running') return; const len = lenOf(); if (next < ctx.currentTime - 0.05) next = ctx.currentTime + 0.05;       // (after a pause the clock has run on: pick up from now)
    while (next < ctx.currentTime + 0.7) { M.notes += M.score ? scheduleScoreBar(ctx, session, M.score, M.bar, next) : scheduleBar(ctx, session, M.style, M.bar, M.seed, M.intensity, next); M.bar++; next += len; } };
  M.start = (style, p = {}) => {
    const score = style === 'score' && p.score?.parts?.length ? p.score : null; if (!STYLES[style] && !score) { M.stop(); return; } const seed = p.seed ?? 1; if (M.playing && M.style === style && M.seed === seed && M.score === score) { if (p.intensity != null) M.intensity = p.intensity; return; }
    M.stop(0.5); M.style = style; M.score = score; M.seed = seed; M.intensity = p.intensity ?? 0.6; M.bar = 0; M.playing = true; session = openSession(ctx, dest, o); if (score && p.layers) session.wait = score.parts.map((q) => !!q.when && q.when !== 'always');
    const t = ctx.currentTime; session.g.gain.setValueAtTime(0.0001, t); session.g.gain.linearRampToValueAtTime(1, t + 0.9); next = t + 0.12; tick(); timer = setInterval(tick, 120);
  };
  M.stop = (fade = 0.5) => { if (timer) clearInterval(timer); timer = null; M.playing = false; M.style = null; M.score = null; if (!session) return; const s = session, t = ctx.currentTime; session = null;
    try { s.g.gain.cancelScheduledValues(t); s.g.gain.setValueAtTime(Math.max(0.0001, s.g.gain.value), t); s.g.gain.linearRampToValueAtTime(0.0001, t + fade); } catch {} setTimeout(() => { try { s.g.disconnect(); } catch {} }, (fade + 0.2) * 1000); };
  M.tick = tick;
  // parts that come and go: one number for each part of the score that is playing, 0 to 1 (null: every part as written). It glides, about a second from silence to full
  M.mix = (levels, glide = 0.35) => { if (!session || !M.score) return; for (let i = 0; i < M.score.parts.length; i++) session.mix(i, levels ? Math.max(0, Math.min(1, levels[i] ?? 1)) : 1, glide); };
  M.levels = () => (session && M.score ? M.score.parts.map((q, i) => session.level(i)) : null);
  // where in the music whoever listens is just now. `next` is when bar M.bar begins on the context's clock; what comes out of the loudspeaker is later than that clock by the output's delay, where the browser says what it is
  M.clock = () => { if (!M.playing || !session) return null; const len = lenOf(), per = M.score ? beatsInBar(M.score) : 4, late = ctx.outputLatency || ctx.baseLatency || 0, bars = M.bar - (next - (ctx.currentTime - late)) / len; return { bpm: M.score ? M.score.bpm : STYLES[M.style].bpm, perBar: per, beat: bars * per, bar: Math.floor(bars), at: bars - Math.floor(bars) }; };
  return M;
}

// a style played into a buffer, faster than time (browsers only: it needs an OfflineAudioContext)
export async function renderMusic(style, bars = 4, o = {}) {
  const score = style === 'score' ? o.score : null, len = score ? scoreBarSeconds(score) : barSeconds(style), rate = o.sampleRate || 22050, ctx = new OfflineAudioContext(2, Math.ceil((bars * len + 1.6) * rate), rate), session = openSession(ctx, ctx.destination, o);
  for (let b = 0; b < bars; b++) { if (score) scheduleScoreBar(ctx, session, score, (o.from || 0) + b, 0.05 + b * len); else scheduleBar(ctx, session, style, (o.from || 0) + b, o.seed ?? 1, o.intensity ?? 0.6, 0.05 + b * len); }
  return ctx.startRendering();
}

// The air of a place: wind, water, rain, and the small things heard now and then (a bird, crickets, a chime). A bed is a few loops
// of filtered noise that swell and fall slowly, and a list of events that happen at uneven intervals. Made on the spot, like the
// rest (synth.js); checked by measurement, not by ear.
//   createAmbience(ctx, dest) -> Amb: Amb.set(name | 'none', fade seconds), Amb.name
//   renderAmbience(name, seconds) -> AudioBuffer (browsers only)
import { tone, noise, noiseBuffer, midiHz, rng } from './synth.js';

// a loop of noise through a filter, its loudness (and, if asked, its filter) slowly wandering. Returns what to stop.
function bed(ctx, dest, t, o) {
  const src = ctx.createBufferSource(), fl = ctx.createBiquadFilter(), g = ctx.createGain(), made = [src]; src.buffer = noiseBuffer(ctx, o.kind || 'pink'); src.loop = true;
  fl.type = o.filter || 'lowpass'; fl.frequency.value = o.f || 600; fl.Q.value = o.q ?? 0.7; g.gain.value = o.gain ?? 0.1; src.connect(fl); fl.connect(g); g.connect(dest);
  const lfo = (rate, depth, param) => { const l = ctx.createOscillator(), lg = ctx.createGain(); l.frequency.value = rate; lg.gain.value = depth; l.connect(lg); lg.connect(param); l.start(t); made.push(l); };
  if (o.swell) lfo(o.swell[0], (o.gain ?? 0.1) * o.swell[1], g.gain); if (o.wander) lfo(o.wander[0], o.wander[1], fl.frequency);
  src.start(t, (o.at ?? 0.3) * 2); return made;
}
// a bird: a few quick sweeps of a high pure tone
const chirp = (ctx, dest, t, R, gain = 0.04) => { const n = 2 + Math.floor(R() * 4), f0 = 2300 + 2600 * R(), pan = R() * 1.6 - 0.8, up = R() < 0.6; for (let i = 0; i < n; i++) { const f = f0 * (0.9 + 0.2 * R()); tone(ctx, dest, t + i * (0.09 + 0.05 * R()), { f, to: f * (up ? 1.22 : 0.8), glide: 0.07, gain: gain * (0.7 + 0.5 * R()), a: 0.008, d: 0.075, pan }); } };
// a cricket: three clicks of one high note, over and over for a few seconds
const cricket = (ctx, dest, t, R, gain = 0.014) => { const f = 4100 + 500 * R(), pan = R() * 1.6 - 0.8, n = 5 + Math.floor(R() * 9); for (let k = 0; k < n; k++) for (let i = 0; i < 3; i++) tone(ctx, dest, t + k * 0.36 + i * 0.034, { f, gain, a: 0.003, d: 0.016, pan }); };
const drip = (ctx, dest, t, R, gain = 0.02) => { const f = 1100 + 1500 * R(); tone(ctx, dest, t, { f, to: f * 1.5, glide: 0.03, gain, a: 0.002, d: 0.05, pan: R() * 1.6 - 0.8 }); };
const chime = (ctx, dest, t, R, gain = 0.02) => { const f = midiHz([86, 89, 91, 93, 96][Math.floor(R() * 5)]), pan = R() * 1.2 - 0.6; tone(ctx, dest, t, { f, gain, a: 0.004, d: 2.2, pan }); tone(ctx, dest, t, { f: f * 2.76, gain: gain * 0.25, a: 0.004, d: 1.0, pan }); };
const clank = (ctx, dest, t, R, gain = 0.02) => { const f = 500 + 500 * R(), pan = R() * 1.6 - 0.8; noise(ctx, dest, t, { gain: gain * 1.5, d: 0.03, filter: 'bandpass', f: 2400, q: 1, pan }); tone(ctx, dest, t, { f, gain, a: 0.003, d: 0.5, pan }); tone(ctx, dest, t, { f: f * 2.4, gain: gain * 0.5, a: 0.003, d: 0.3, pan }); };

// name -> { label, beds: [...], events: [[make, least seconds between, most, gain]] }
export const BEDS = {
  meadow: { label: 'Meadow', beds: [{ kind: 'pink', f: 700, gain: 0.16, swell: [0.07, 0.45] }, { kind: 'white', filter: 'bandpass', f: 3500, q: 0.6, gain: 0.02, swell: [0.11, 0.6], at: 0.6 }], events: [[chirp, 2.5, 8, 0.05]] },
  night: { label: 'Night', beds: [{ kind: 'brown', f: 320, gain: 0.13, swell: [0.05, 0.4] }], events: [[cricket, 1.2, 4.5, 0.018], [cricket, 2.5, 7, 0.011]] },
  water: { label: 'Water', beds: [{ kind: 'pink', filter: 'bandpass', f: 1100, q: 0.5, gain: 0.2, swell: [0.31, 0.3], wander: [0.13, 260] }, { kind: 'white', filter: 'bandpass', f: 2600, q: 0.8, gain: 0.07, swell: [0.47, 0.5], at: 0.7 }], events: [[drip, 0.6, 2.4, 0.016]] },
  rain: { label: 'Rain', beds: [{ kind: 'white', filter: 'highpass', f: 1800, gain: 0.05, swell: [0.09, 0.2] }, { kind: 'pink', f: 500, gain: 0.06, swell: [0.06, 0.3], at: 0.5 }], events: [[drip, 0.12, 0.5, 0.016]] },
  wind: { label: 'Wind', beds: [{ kind: 'brown', f: 420, gain: 0.2, swell: [0.05, 0.5] }, { kind: 'pink', filter: 'bandpass', f: 900, q: 1.5, gain: 0.05, swell: [0.08, 0.7], wander: [0.09, 350], at: 0.4 }], events: [] },
  yard: { label: 'Yard', beds: [{ kind: 'pink', f: 600, gain: 0.12, swell: [0.06, 0.45] }, { kind: 'brown', f: 180, gain: 0.09, at: 0.5 }], events: [[clank, 6, 15, 0.02], [chirp, 6, 16, 0.035]] },
  mist: { label: 'Mist', beds: [{ kind: 'brown', f: 350, gain: 0.16, swell: [0.045, 0.5] }, { kind: 'pink', filter: 'bandpass', f: 700, q: 1.2, gain: 0.025, swell: [0.07, 0.7], wander: [0.06, 200], at: 0.5 }], events: [[chime, 5, 12, 0.02], [drip, 2.5, 7, 0.01]] },
};
export const AMBIENCES = Object.keys(BEDS);

// everything a bed will play between two times, decided by R: the live player asks a second at a time, a render asks for it all
function open(ctx, dest, name, t, seed = 1) {
  const B = BEDS[name], g = ctx.createGain(), R = rng(seed), stops = []; g.connect(dest);
  for (const b of B.beds) stops.push(...bed(ctx, g, t, b));
  const next = B.events.map((e) => t + 0.5 + R() * e[2]);
  return { g, until(to) { B.events.forEach((e, i) => { while (next[i] < to) { e[0](ctx, g, next[i], R, e[3]); next[i] += e[1] + R() * (e[2] - e[1]); } }); }, close(at) { for (const s of stops) { try { s.stop(at); } catch {} } } };
}

export function createAmbience(ctx, dest) {
  const Amb = { name: 'none' }; let cur = null, timer = null;
  const tick = () => { if (cur && ctx.state === 'running') cur.until(ctx.currentTime + 1.2); };
  Amb.set = (name, fade = 1.5) => {
    if (!BEDS[name]) name = 'none'; if (name === Amb.name) return; const t = ctx.currentTime;
    if (cur) { const old = cur; cur = null; old.g.gain.cancelScheduledValues(t); old.g.gain.setValueAtTime(Math.max(0.0001, old.g.gain.value), t); old.g.gain.linearRampToValueAtTime(0.0001, t + fade); old.close(t + fade + 0.1); setTimeout(() => { try { old.g.disconnect(); } catch {} }, (fade + 0.4) * 1000); }
    Amb.name = name; if (timer) { clearInterval(timer); timer = null; } if (name === 'none') return;
    cur = open(ctx, dest, name, t + 0.02, 1 + Math.floor(Math.random() * 1e6)); cur.g.gain.setValueAtTime(0.0001, t); cur.g.gain.linearRampToValueAtTime(1, t + fade); tick(); timer = setInterval(tick, 400);
  };
  return Amb;
}

export async function renderAmbience(name, seconds = 8, o = {}) {
  const rate = o.sampleRate || 22050, ctx = new OfflineAudioContext(2, Math.ceil(seconds * rate), rate), b = open(ctx, ctx.destination, name, 0, o.seed ?? 1); b.until(seconds); return ctx.startRendering();
}

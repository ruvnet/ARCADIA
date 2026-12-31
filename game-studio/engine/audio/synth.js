// Small voices on the Web Audio graph: tones and noise with envelopes. Every function schedules its nodes on `ctx` to start at
// time `t` (seconds on the context's clock), lets them go when they end, and returns the time at which it will be silent.
// Nothing here knows about games or music: sfx.js and music.js are written with these. Works the same on an AudioContext and on
// an OfflineAudioContext, which is how the sounds are tested without anyone listening.
export const midiHz = (m) => 440 * Math.pow(2, (m - 69) / 12);
const FLOOR = 0.0001;                     // an exponential ramp cannot reach nothing

// a small repeatable random source: the same seed gives the same numbers
export function rng(seed = 1) { let s = (seed >>> 0) || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; }

// a gain that rises to `peak` in `a`, falls to `s` of it in `d`, holds, and dies away in `r`
export function envelope(param, t, peak, a = 0.005, d = 0.1, s = 0, hold = 0, r = 0.05) {
  const p = Math.max(FLOOR, peak), sus = Math.max(FLOOR, p * s);
  param.cancelScheduledValues(t); param.setValueAtTime(FLOOR, t); param.linearRampToValueAtTime(p, t + Math.max(0.001, a));
  if (s > 0) { param.exponentialRampToValueAtTime(sus, t + a + d); param.setValueAtTime(sus, t + a + d + hold); param.exponentialRampToValueAtTime(FLOOR, t + a + d + hold + r); return t + a + d + hold + r; }
  param.exponentialRampToValueAtTime(FLOOR, t + a + d); return t + a + d;
}

const letGo = (src, ...nodes) => { src.onended = () => { try { src.disconnect(); for (const n of nodes) n.disconnect(); } catch {} }; };

// One oscillator. o: { type, f, to (glide to this pitch), glide (s, how long the glide takes), detune (cents), gain, a, d, s, hold, r,
//   lp (lowpass, Hz), lpTo (it closes or opens to this), lpTime, q, hp (highpass), vib: { rate, depth (cents), delay }, pan }
export function tone(ctx, dest, t, o) {
  const osc = ctx.createOscillator(), g = ctx.createGain(); osc.type = o.type || 'sine';
  const f = Math.max(8, o.f); osc.frequency.setValueAtTime(f, t); if (o.to) osc.frequency.exponentialRampToValueAtTime(Math.max(8, o.to), t + (o.glide || o.d || 0.1));
  if (o.detune) osc.detune.setValueAtTime(o.detune, t);
  const end = envelope(g.gain, t, o.gain ?? 0.2, o.a, o.d, o.s, o.hold, o.r), made = [g]; let head = osc;
  if (o.vib) { const l = ctx.createOscillator(), lg = ctx.createGain(); l.frequency.value = o.vib.rate || 5; lg.gain.setValueAtTime(0, t); lg.gain.linearRampToValueAtTime(o.vib.depth || 10, t + (o.vib.delay || 0.1) + 0.12); l.connect(lg); lg.connect(osc.detune); l.start(t); l.stop(end + 0.03); made.push(lg); letGo(l); }
  if (o.lp) { const fl = ctx.createBiquadFilter(); fl.type = 'lowpass'; fl.Q.value = o.q ?? 0.7; fl.frequency.setValueAtTime(o.lp, t); if (o.lpTo) fl.frequency.exponentialRampToValueAtTime(Math.max(20, o.lpTo), t + (o.lpTime || o.d || 0.1)); head.connect(fl); head = fl; made.push(fl); }
  if (o.hp) { const fh = ctx.createBiquadFilter(); fh.type = 'highpass'; fh.frequency.value = o.hp; head.connect(fh); head = fh; made.push(fh); }
  head.connect(g); let tail = g;
  if (o.pan && ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, o.pan)); g.connect(p); tail = p; made.push(p); }
  tail.connect(dest); osc.start(t); osc.stop(end + 0.03); letGo(osc, ...made); return end;
}

// ---- noise: a few seconds of it are made once for each context and played from wherever
const BUFFERS = new WeakMap();
export function noiseBuffer(ctx, kind = 'white') {
  let set = BUFFERS.get(ctx); if (!set) BUFFERS.set(ctx, set = {}); if (set[kind]) return set[kind];
  const n = Math.floor(ctx.sampleRate * 2.5), buf = ctx.createBuffer(1, n, ctx.sampleRate), d = buf.getChannelData(0), r = rng(kind === 'white' ? 7 : kind === 'pink' ? 11 : 13);
  if (kind === 'white') for (let i = 0; i < n; i++) d[i] = r() * 2 - 1;
  else if (kind === 'pink') { let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;          // Paul Kellet's filter: equal energy in every octave
    for (let i = 0; i < n; i++) { const w = r() * 2 - 1; b0 = 0.99886 * b0 + w * 0.0555179; b1 = 0.99332 * b1 + w * 0.0750759; b2 = 0.969 * b2 + w * 0.153852; b3 = 0.8665 * b3 + w * 0.3104856; b4 = 0.55 * b4 + w * 0.5329522; b5 = -0.7616 * b5 - w * 0.016898; d[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11; b6 = w * 0.115926; } }
  else { let last = 0; for (let i = 0; i < n; i++) { const w = r() * 2 - 1; last = (last + 0.02 * w) / 1.02; d[i] = last * 3.5; } }      // brown: each sample a short step from the last
  // the ends are faded into one another so that it can be looped without a click
  const fade = Math.floor(ctx.sampleRate * 0.05); for (let i = 0; i < fade; i++) { const k = i / fade; d[i] = d[i] * k + d[n - fade + i] * (1 - k); }
  return (set[kind] = buf);
}

// A burst of noise. o: { kind, gain, a, d, s, hold, r, filter: 'lowpass' | 'highpass' | 'bandpass', f, to (the filter sweeps to this), sweep (s), q, rate, pan, at (where in the buffer to start, 0..1) }
export function noise(ctx, dest, t, o) {
  const src = ctx.createBufferSource(), g = ctx.createGain(); src.buffer = noiseBuffer(ctx, o.kind || 'white'); src.loop = true; if (o.rate) src.playbackRate.value = o.rate;
  const end = envelope(g.gain, t, o.gain ?? 0.2, o.a ?? 0.002, o.d ?? 0.1, o.s, o.hold, o.r), made = [g]; let head = src;
  if (o.filter) { const fl = ctx.createBiquadFilter(); fl.type = o.filter; fl.Q.value = o.q ?? 0.8; fl.frequency.setValueAtTime(o.f || 1000, t); if (o.to) fl.frequency.exponentialRampToValueAtTime(Math.max(20, o.to), t + (o.sweep || o.d || 0.1)); head.connect(fl); head = fl; made.push(fl); }
  head.connect(g); let tail = g;
  if (o.pan && ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, o.pan)); g.connect(p); tail = p; made.push(p); }
  tail.connect(dest); src.start(t, (o.at ?? 0) * 2.4); src.stop(end + 0.03); letGo(src, ...made); return end;
}

// a room for the music to sit in: a made impulse (noise dying away) for a ConvolverNode. seconds: how long it rings
export function roomImpulse(ctx, seconds = 1.6, seed = 3) {
  const n = Math.floor(ctx.sampleRate * seconds), buf = ctx.createBuffer(2, n, ctx.sampleRate), r = rng(seed);
  for (let c = 0; c < 2; c++) { const d = buf.getChannelData(c); let lp = 0; for (let i = 0; i < n; i++) { const k = i / n, w = (r() * 2 - 1) * Math.pow(1 - k, 2.6); lp += (w - lp) * (0.75 - 0.5 * k); d[i] = lp * (i < 40 ? i / 40 : 1); } }      // darker as it dies, and no click at the start
  return buf;
}

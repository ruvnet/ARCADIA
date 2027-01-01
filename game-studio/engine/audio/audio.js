// Sound for a world: one Web Audio context with three buses (music, effects, the air of the place) into a limiter. Everything
// heard is made on the spot (sfx.js, music.js, ambience.js) or is a file the author brought in (a tune exported from Pulse Studio,
// say). A browser gives a page sound only after someone has touched it: unlock() is called from the first press or click.
//   const A = createAudio();  A.unlock();  A.play('coin', { pos });  A.playMusic('calm', { seed });  A.setAmbience('meadow');
//   A.listen(eye, right)  where the listener is and which way is its right, for what is heard nearer and to one side
//   A.motor(key, { kind: 'car' | 'slow' | 'plane', speed, throttle, revs, skid, rough }) / A.motorStop(key)   a sound that goes on and changes
//   A.playTrack(arrayBuffer | AudioBuffer, { loop }) -> Promise          the author's own music, instead of a style
import { play as playSfx, SFX } from './sfx.js';
import { createMusic, STYLES, VOICES } from './music.js';
import { drumOf, LEVEL, DRUM_LEVEL } from './midi.js';
import { createAmbience } from './ambience.js';
import { noiseBuffer } from './synth.js';

export function createAudio(opts = {}) {
  const A = { ctx: null, muted: false, vol: { master: 0.85, music: 0.55, effects: 0.85, ambience: 0.6 }, stats: { played: 0, dropped: 0, motors: 0 }, music: null, ambience: null, failed: null, mine: { sound: 1, music: 1 } };      // (vol: as the world has it; mine: as whoever listens has set it, over that)
  let master = null, bus = {}, ear = [0, 0, 0], right = [1, 0, 0], recent = new Map(), track = null, wantTrack = 0; const muff = {}, MUFFLED = { music: 1900, effects: 900, ambience: 420 }; const motors = new Map();
  const Ctx = opts.Context || globalThis.AudioContext || globalThis.webkitAudioContext;
  A.supported = !!Ctx;
  // (an iPhone's silent switch mutes a page's sound, though not a film's, unless the page says that sound is what it is for)
  const build = () => {
    try { if (globalThis.navigator?.audioSession) navigator.audioSession.type = 'playback'; } catch {}
    const c = A.ctx = new Ctx({ latencyHint: 'interactive' }); master = c.createGain(); c.onstatechange = () => { if (c.state === 'running') A.onReady?.(); };      // (a context made before the page was touched wakes later: whoever was waiting is told)
    const lim = c.createDynamicsCompressor(); lim.threshold.value = -12; lim.knee.value = 10; lim.ratio.value = 6; lim.attack.value = 0.004; lim.release.value = 0.2; master.connect(lim); lim.connect(c.destination);
    for (const k of ['music', 'effects', 'ambience']) { bus[k] = c.createGain(); const f = muff[k] = c.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = 0.5; f.frequency.value = A.deep ? MUFFLED[k] : 20000; bus[k].connect(f); f.connect(master); }
    A.music = createMusic(c, bus.music, { reverb: opts.reverb }); A.ambience = createAmbience(c, bus.ambience); levels(0);
  };
  const levels = (ramp = 0.08) => { if (!A.ctx) return; const t = A.ctx.currentTime, set = (g, v) => { g.gain.cancelScheduledValues(t); g.gain.setTargetAtTime(Math.max(0, v), t, Math.max(0.005, ramp)); };
    set(master, A.muted ? 0 : A.vol.master); for (const k in bus) set(bus[k], A.vol[k] * (k === 'music' ? A.mine.music : A.mine.sound)); };
  // (a phone has a third state, 'interrupted': after a call, or some time in the background)
  const asleep = () => A.ctx.state !== 'running' && A.ctx.state !== 'closed';
  // true once sound can be heard. Safe to call often; it only does something the first time, or when the context was put to sleep.
  A.unlock = () => { if (!Ctx) return false; try { if (!A.ctx) build(); if (asleep()) A.ctx.resume().catch(() => {}); } catch (err) { A.failed = String(err?.message || err); return false; } return A.ctx.state === 'running'; };
  A.ready = () => !!A.ctx && A.ctx.state === 'running';
  A.setVolumes = (v) => { for (const k in v) if (k in A.vol && Number.isFinite(v[k])) A.vol[k] = Math.max(0, Math.min(1, v[k])); levels(); };
  A.setMine = (v) => { for (const k in v) if (k in A.mine && Number.isFinite(v[k])) A.mine[k] = Math.max(0, Math.min(1, v[k])); levels(); };
  A.mute = (on) => { A.muted = !!on; levels(); };
  // one note of one of the music's own voices, now: for whoever writes music by hand, to hear what they put down (studio/beats.js). voice 'drums': the drum that key is
  A.note = (voice, key, o = {}) => { if (!A.ready() || A.muted) return false; const name = voice === 'drums' ? drumOf(key) : voice, play = VOICES[name]; if (!play) return false; try { play(A.ctx, bus.music, A.ctx.currentTime + 0.01, key, o.dur ?? 0.3, (voice === 'drums' ? DRUM_LEVEL[name] : LEVEL[name]) || 0.1); } catch { return false; } return true; };
  A.listen = (pos, r) => { ear = pos; if (r) right = r; };
  // how loud and how far to one side a sound at a place is heard: full within a few metres, a quarter at about 25 m, nothing much past 80
  const heard = (pos) => { if (!pos) return [1, 0]; const dx = pos[0] - ear[0], dy = pos[1] - ear[1], dz = pos[2] - ear[2], d = Math.hypot(dx, dy, dz), g = 1 / (1 + (d / 14) * (d / 14)); return [d > 90 ? 0 : g, d < 0.5 ? 0 : Math.max(-0.85, Math.min(0.85, (dx * right[0] + dy * right[1] + dz * right[2]) / d))]; };

  // one of the named sounds (sfx.js). p: { pos, gain, pitch, strength, material }. The same sound is not started twice within 35 ms,
  // and no more than opts.voices (28) are let sound at once: the quietest are the ones dropped.
  A.play = (name, p = {}) => {
    if (!A.ready() || A.muted || !SFX[name]) return false; const c = A.ctx, t = c.currentTime, [g, pan] = heard(p.pos), gain = (p.gain ?? 1) * g;
    if (gain < 0.012) { A.stats.dropped++; return false; } const was = recent.get(name); if (was != null && t - was < 0.035) { A.stats.dropped++; return false; }
    let live = 0; for (const [k, v] of recent) { if (typeof k === 'number') { if (v < t) recent.delete(k); else live++; } } if (live >= (opts.voices || 28) && gain < 0.5) { A.stats.dropped++; return false; }
    recent.set(name, t); const end = playSfx(c, bus.effects, name, t + 0.004, { ...p, gain, pan }); recent.set(A.stats.played++, end); return true;
  };
  A.playMusic = (style, p = {}) => { if (!A.ctx) return false; A.stopTrack(); if (!STYLES[style] && !(style === 'score' && p.score?.parts?.length)) { A.music.stop(0.6); return false; } A.music.start(style, p); return true; };
  // where in the music whoever listens is just now: { bpm, perBar, beat, bar, at }; null while a file of the author's own plays (nobody has said where its beats are) or nothing does
  A.clock = () => (A.ctx && !track ? A.music.clock() : null);
  A.layers = (levels) => { if (A.ctx && A.music) A.music.mix(levels); };      // (parts of a score that come and go with a game: engine/play/layers.js says which, music.js glides them)
  A.stopMusic = (fade = 0.6) => { if (A.ctx) { A.music.stop(fade); A.stopTrack(fade); } };
  A.setAmbience = (name, fade) => { if (A.ctx) A.ambience.set(name || 'none', fade); };

  // ---- the author's own music: a whole file, decoded and looped
  A.stopTrack = (fade = 0.4) => { wantTrack++; if (!track) return; const tr = track, t = A.ctx.currentTime; track = null; tr.g.gain.setTargetAtTime(0, t, fade / 3); try { tr.src.stop(t + fade + 0.1); } catch {} };
  A.playTrack = async (data, p = {}) => {
    if (!A.ctx) return false; const mine = ++wantTrack; let buf = data; if (!(data && typeof data.getChannelData === 'function')) buf = await A.ctx.decodeAudioData(data.slice(0));       // (decoding empties the buffer it is given: it is handed a copy)
    if (mine !== wantTrack) return false; A.music.stop(0.5); const c = A.ctx, src = c.createBufferSource(), g = c.createGain(); src.buffer = buf; src.loop = p.loop !== false; g.gain.setValueAtTime(0.0001, c.currentTime); g.gain.linearRampToValueAtTime(p.gain ?? 0.9, c.currentTime + 0.6);
    src.connect(g); g.connect(bus.music); src.start(); track = { src, g, seconds: buf.duration }; return true;
  };
  A.track = () => (track ? { seconds: track.seconds } : null);

  // ---- motors: a car's engine, an aeroplane's propeller and the air past it. They go on until stopped, and follow speed and throttle.
  A.motor = (key, p) => {
    if (!A.ready()) return; const c = A.ctx, t = c.currentTime; let m = motors.get(key);
    if (!m) { const o1 = c.createOscillator(), o2 = c.createOscillator(), lp = c.createBiquadFilter(), g = c.createGain(), ws = c.createBufferSource(), wf = c.createBiquadFilter(), wg = c.createGain();
      o1.type = 'sawtooth'; o2.type = 'square'; lp.type = 'lowpass'; lp.Q.value = 1.2; g.gain.value = 0; o1.connect(lp); o2.connect(lp); lp.connect(g); g.connect(bus.effects);
      ws.buffer = noiseBuffer(c, 'pink'); ws.loop = true; wf.type = 'bandpass'; wf.Q.value = 0.6; wg.gain.value = 0; ws.connect(wf); wf.connect(wg); wg.connect(bus.effects); o1.start(t); o2.start(t); ws.start(t);
      // (tyres that slide: a narrow band of the same noise, twice over so that it sings; and the rumble of rough ground)
      const sf = c.createBiquadFilter(), sf2 = c.createBiquadFilter(), sg = c.createGain(), rf = c.createBiquadFilter(), rg = c.createGain(); sf.type = sf2.type = 'bandpass'; sf.Q.value = 7; sf2.Q.value = 9; sg.gain.value = rg.gain.value = 0; rf.type = 'lowpass'; rf.frequency.value = 170; ws.connect(sf); sf.connect(sf2); sf2.connect(sg); sg.connect(bus.effects); ws.connect(rf); rf.connect(rg); rg.connect(bus.effects);
      motors.set(key, m = { o1, o2, lp, g, ws, wf, wg, sf, sf2, sg, rg }); A.stats.motors = motors.size; }
    // a board on snow: no engine; it hisses the higher the faster it goes, tears when it skids, and in the air there is only the wind. rumble (0..1): what comes down the mountain behind
    if (p.kind === 'board') {
      const v = Math.abs(p.speed || 0), [by] = heard(p.pos), s = Math.max(0, Math.min(1, p.skid || 0)), z = by * (p.gain ?? 1); m.g.gain.value = 0; m.wf.Q.value = 0.5; m.sf.Q.value = m.sf2.Q.value = 0.6;
      m.wf.frequency.setTargetAtTime(p.air ? 420 + v * 14 : 1300 + v * 75, t, 0.12); m.wg.gain.setTargetAtTime((p.air ? Math.min(0.10, v * 0.0042) : Math.min(0.20, 0.006 + v * 0.0068)) * z, t, 0.07); m.sf.frequency.setTargetAtTime(2100 + 900 * s, t, 0.05); m.sf2.frequency.setTargetAtTime(3000 + 700 * s, t, 0.05);
      m.sg.gain.setTargetAtTime(p.air ? 0 : 0.75 * s * Math.min(1, v / 12) * z, t, 0.06); m.rg.gain.setTargetAtTime(1.5 * Math.max(0, Math.min(1, p.rumble || 0)) ** 1.4, t, 0.3); return;
    }
    const sp = Math.abs(p.speed || 0), th = Math.max(0, Math.min(1, p.throttle ?? 0.3)), plane = p.kind === 'plane', [near] = heard(p.pos), k = 0.08;
    // (voice: a car's own, [how low it idles, how far it goes up with its revs, how bright]; an electric one sings with its speed: race/cars.js)
    const own = p.voice, sings = p.kind === 'electric'; if (sings && m.o1.type !== 'sine') { m.o1.type = 'triangle'; m.o2.type = 'sine'; }
    const f = sings ? 150 + sp * 15 + th * 12 : own && p.revs != null ? own[0] + p.revs * own[1] + th * 7 : plane ? 62 + sp * 0.55 + th * 14 : p.revs != null ? (p.kind === 'slow' ? 22 + p.revs * 34 + th * 3 : 38 + p.revs * 118 + th * 6) : p.kind === 'slow' ? 27 + sp * 1.4 + th * 8 : 46 + sp * 2.4 + th * 10; m.o1.frequency.setTargetAtTime(f, t, k); m.o2.frequency.setTargetAtTime(sings ? f * 1.5 : f / 2, t, k);
    m.lp.frequency.setTargetAtTime((plane ? 500 : 380) + th * 1500 + (p.revs != null ? p.revs * 900 * (own?.[2] || 1) : sp * 14), t, k); { const s = Math.max(0, Math.min(1, p.skid || 0)); m.sf.frequency.setTargetAtTime(620 + 260 * s + sp * 6, t, 0.05); m.sf2.frequency.setTargetAtTime(640 + 280 * s + sp * 6, t, 0.05); m.sg.gain.setTargetAtTime(s * s * 1.1 * near * (p.gain ?? 1), t, 0.05); m.rg.gain.setTargetAtTime(Math.min(0.5, (p.rough || 0) * sp * 0.03) * near, t, 0.1); } m.g.gain.setTargetAtTime((plane ? 0.035 : 0.03) * (0.45 + 0.55 * th) * near * (p.gain ?? 1), t, k);
    m.wf.frequency.setTargetAtTime(500 + sp * (plane ? 22 : 16), t, 0.2); m.wg.gain.setTargetAtTime(Math.min(0.11, sp * (plane ? 0.0016 : 0.0011)) * near, t, 0.2);
  };
  A.motorStop = (key) => { const list = key == null ? [...motors.keys()] : [key]; for (const k of list) { const m = motors.get(k); if (!m) continue; motors.delete(k); const t = A.ctx.currentTime; m.g.gain.setTargetAtTime(0, t, 0.06); m.wg.gain.setTargetAtTime(0, t, 0.06); m.sg.gain.setTargetAtTime(0, t, 0.06); m.rg.gain.setTargetAtTime(0, t, 0.06); for (const n of [m.o1, m.o2, m.ws]) { try { n.stop(t + 0.5); } catch {} } } A.stats.motors = motors.size; };

  // how loud what is going out is just now (0..1, root mean square over the last few hundredths of a second): for a meter, and for tests
  let probe = null, grab = null;
  A.level = () => { if (!A.ctx) return 0; if (!probe) { probe = A.ctx.createAnalyser(); probe.fftSize = 2048; master.connect(probe); grab = new Float32Array(probe.fftSize); } probe.getFloatTimeDomainData(grab); let q = 0; for (let i = 0; i < grab.length; i++) q += grab[i] * grab[i]; return Math.sqrt(q / grab.length); };
  A.quiet = (fade = 0.5) => { if (!A.ctx) return; A.stopMusic(fade); A.setAmbience('none', fade); A.motorStop(); };
  // under water everything is dull (deep/divers.js says when)
  A.deep = false; A.dive = (on) => { if (A.deep === !!on) return; A.deep = !!on; for (const k in muff) muff[k].frequency.setTargetAtTime(on ? MUFFLED[k] : 20000, A.ctx.currentTime, on ? 0.05 : 0.09); };
  A.suspend = () => { if (A.ctx && A.ctx.state === 'running') A.ctx.suspend().catch(() => {}); };
  A.resume = () => { if (A.ctx && asleep()) A.ctx.resume().catch(() => {}); };
  // a page that is not being looked at makes no sound
  if (typeof document !== 'undefined' && opts.sleepWhenHidden !== false) document.addEventListener('visibilitychange', () => { if (document.hidden) A.suspend(); else if (A.ctx && !A.held) A.resume(); });
  return A;
}

// Festival night: a shrine court with lanterns lit, a drum in the middle of it, and a tune that is played while whoever stands at the drum strikes it in time. It is here to show
// a game made of music (engine/play/taps.js, docs/MUSIC.md): the world's score is the level.
//   the score    sixteen bars written for it, below: a drum (deep strokes and strokes on the rim), a flute, a small bell, a bass and a drone. It is the world's, so it can be changed
//                part by part in the Sound panel, written out as a MIDI file and opened in Pulse Studio, or replaced by one brought in from there
//   the Drum     a thing that Is tapped along to: it says which part is played by hand (the drum's own), and how hard that is
//   the goal     "song": seven notes in ten win it
//   what moves   the lanterns glow with the drum, the stone lanterns with the small bell, the drum itself jumps at each stroke and the dancers hop on the beat (Moves with the music)
//   what comes   the small bell is a layer (engine/play/layers.js): it plays only while a run of ten strokes lasts, and the stone lanterns glow with it only then
import { newWorld, createStore } from '../../engine/world.js';
import { FORMAT, Q, PROGRAM } from '../../engine/audio/midi.js';

// ---- the tune. Drums a bar at a time, sixteen sixteenths: D a deep stroke, d a soft one, K a stroke on the rim, k a soft one
const BARS = { A: 'D...K...D.D.K...', B: 'D.D.K...D...K.K.', C: 'D..kD...K.K.D...', F: 'D.D.K.K.D.DKD.K.', E: 'D...D...K.K.D...' }, ORDER = 'AABACABFACBACCBE';
const KEY = { D: [45, 112], d: [45, 74], K: [76, 100], k: [76, 62] };
// the flute: [beats it lasts, key] one after another, a phrase of two bars each (a scale of five: D E G A B)
const D4 = 62, E4 = 64, G4 = 67, A4 = 69, B4 = 71, D5 = 74, E5 = 76;
const PHRASE = [
  [[1, A4], [0.5, B4], [0.5, A4], [1, G4], [1, E4], [1, D4], [0.5, E4], [0.5, G4], [2, A4]],
  [[0.5, A4], [0.5, B4], [1, D5], [0.5, B4], [0.5, A4], [1, G4], [1, A4], [0.5, G4], [0.5, E4], [2, D4]],
  [[1, D5], [0.5, D5], [0.5, B4], [1, A4], [1, B4], [0.5, D5], [0.5, E5], [0.5, D5], [0.5, B4], [2, A4]],
  [[1, G4], [0.5, A4], [0.5, B4], [1, A4], [1, G4], [0.5, E4], [0.5, G4], [0.5, E4], [0.5, D4], [2, D4]]], SUNG = [0, 1, 2, 3, 0, 2, 1, 3];
export function festivalScore() {
  const t = (beats) => Math.round(beats * Q), drums = [], flute = [], bell = [], bass = [], drone = [];
  [...ORDER].forEach((name, bar) => { [...BARS[name]].forEach((c, i) => { const k = KEY[c]; if (k) drums.push(t(bar * 4 + i / 4), t(0.25), k[0], k[1]); });
    for (const at of [1.5, 2, 3.5]) bell.push(t(bar * 4 + at), t(0.25), 93, bar % 4 === 3 && at === 3.5 ? 84 : 58);      // the small bell, off the beat
    bass.push(t(bar * 4), t(1.5), 38, 92, t(bar * 4 + 2), t(1.5), bar % 2 ? 45 : 43, 80); drone.push(t(bar * 4), t(4), 50, 70); });
  SUNG.forEach((p, k) => { let at = k * 8; for (const [len, key] of PHRASE[p]) { flute.push(t(at), t(len * 0.92), key, k % 2 ? 84 : 96); at += len; } });
  const part = (name, voice, gain, notes, more = {}) => ({ name, voice, gain, program: PROGRAM[voice] ?? 0, drums: false, notes, ...more });
  return { format: FORMAT, name: 'Festival night', bpm: 108, sig: [4, 4], bars: ORDER.length,
    parts: [part('Drum', 'drums', 1, drums, { drums: true }), part('Flute', 'flute', 0.9, flute), part('Small bell', 'bell', 0.5, bell, { when: 'streak' }), part('Bass', 'bass', 0.8, bass), part('Drone', 'drone', 0.5, drone)] };
}

export function festivalWorld(cat) {
  const store = createStore(newWorld('Festival night'), cat), ops = [];
  const has = (kind) => !!cat.kinds[kind], add = (kind, x, z, o = {}) => { if (has(kind)) ops.push({ op: 'add', entity: { kind, pos: [x, o.y || 0, z], ...o, y: undefined } }); };
  for (const [k, v] of Object.entries({ 'ground.type': 'meadow', 'ground.size': 150, 'ground.grass': 2600, 'ground.grassTall': 0.4, hour: 19.5, 'look.fog': 0.005, 'look.bloom': 0.9, 'look.skyLight': 2.6, 'look.exposure': 1.5, 'look.mist': 0.05, 'look.mistTop': 1.8,
    'camera.mode': 'follow', 'camera.dist': 11.5, 'camera.pitch': 27, 'camera.fov': 50, 'camera.card': '4.5 2.4 6.5, -0.5 1.5 -3.5, 50', 'game.goal': 'song', 'game.target': 70, 'game.lives': 0, 'game.title': 'Festival night',
    'game.brief': 'The drum is yours tonight. Strike it in time with the flute: deep strokes and strokes on the rim, as they reach the line. Hold a run of ten and the small bell joins in.', 'sound.music': 'score', 'sound.air': 'meadow', 'sound.musicVolume': 0.75 })) ops.push({ op: 'set', id: 'world', path: 'settings.' + k, value: v });
  ops.push({ op: 'set', id: 'world', path: 'score', value: festivalScore() });

  // -- the court: the shrine at the back, lanterns in two rows up to it and round the drum, a fire each side, stalls by the way in
  add('hamlet:shrine', 0, -13, { name: 'Shrine', p: { season: 'summer', awake: true } });
  // (the lanterns up the court glow with the drum's strokes, the stone ones round the drum with the small bell: what is heard is seen)
  for (const z of [-8.5, -4, 0.5, 5]) for (const x of [-6.4, 6.4]) add('hamlet:lantern', x, z, { name: 'Lantern', c: { light: { color: [1, 0.72, 0.4], strength: 9, range: 9, flicker: 0.15 }, beat: { on: 'part', part: 'Drum', does: 'glow', much: 0.9 } } });
  for (const [x, z] of [[-2.6, -5.2], [2.6, -5.2], [-3.4, 1.4], [3.4, 1.4]]) add('hamlet:toro', x, z, { p: { lit: true }, c: { light: { color: [1, 0.86, 0.6], strength: 5, range: 6 }, beat: { on: 'part', part: 'Small bell', does: 'glow', much: 1.2 } } });
  add('hamlet:brazier', -9, -11, { p: { lit: true } }); add('hamlet:brazier', 9, -11, { p: { lit: true } });
  add('asset:gen_stall', -10.5, 4.5, { name: 'Stall', rot: [0, 70, 0] }); add('asset:gen_stall', 10.5, 4.5, { name: 'Stall', rot: [0, -70, 0] });
  add('prop:bench', -8.2, -2.5, { rot: [0, 90, 0] }); add('prop:bench', 8.2, -2.5, { rot: [0, -90, 0] });
  add('effect:fireflies', 0, -2, { name: 'Fireflies', y: 1.2 }); add('effect:moths', -6.4, -4, { y: 2.2 }); add('effect:moths', 6.4, 0.5, { y: 2.2 });
  add('nature:belt', 0, 0, { name: 'Dark wood', p: { inner: 26, outer: 54, far: 120, trees: 30, boulders: 6, shrubs: 60, flowers: 0, farTrees: 110, seed: 12 } });

  // -- the drum, and who has come: dancers in a ring round it, and people looking on
  add('prop:barrel', 0, -2.2, { name: 'Drum', scale: 1.7, c: { taps: { part: 'Drum', ease: 'easy', passes: 2 }, beat: { on: 'part', part: 'Drum', does: 'hop', much: 0.8 } } });
  const ring = 4.4; for (let i = 0; i < 6; i++) { const a = (i + 0.5) / 6 * Math.PI * 2, x = Math.sin(a) * ring, z = -2.2 + Math.cos(a) * ring; if (Math.abs(x) < 1.4 && z > 0) continue; add('figure:dancer', x, z, { name: 'Dancer', rot: [0, a * 180 / Math.PI + 90, 0], c: { walk: { pace: 2 }, beat: { on: 'beat', does: 'hop', much: 0.5 + (i % 2) * 0.3 } } }); }
  for (const [x, z, role, hue, turn] of [[-7.6, 2.6, 'weaver', 2, 110], [7.4, 2.2, 'farmer', 5, -110], [-8.4, -6, 'elder', 1, 80], [8.6, -5.4, 'child', 4, -85]]) add('figure:villager', x, z, { rot: [0, turn, 0], p: { role, hue } });

  // -- whoever plays stands at the drum, and does not walk away from it
  add('figure:wayfarer', 0, 0.6, { name: 'Drummer', rot: [0, 180, 0], p: { staff: false }, c: { player: {} } });
  store.apply(ops); return store.doc;
}

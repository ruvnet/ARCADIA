// The sounds a game makes, by name, each made on the spot from a few tones and bursts of noise (synth.js): nothing is recorded and
// nothing is downloaded. play(ctx, out, name, t, o) schedules one and returns when it will be over.
//   o: { gain (1), pitch (1: a ratio), strength (0..1, for knocks), material ('card' | 'wood' | 'metal' | 'rubber' | 'plastic' | 'stone'), pan (-1..1), rand () -> 0..1 }
// They are written from recipes and checked by measurement (length, level, where the energy is); nobody has listened to them here.
import { tone, noise, midiHz } from './synth.js';

const N = (m) => midiHz(m);
// what a thing sounds like when struck: [thump Hz, ring Hz or 0, ring seconds, noise lowpass Hz, noise seconds]
const STRUCK = { card: [150, 0, 0, 1700, 0.07], wood: [190, 420, 0.07, 2600, 0.05], metal: [240, 1180, 0.32, 5200, 0.03], rubber: [85, 0, 0, 500, 0.09], plastic: [230, 560, 0.06, 1500, 0.06], stone: [120, 0, 0, 3400, 0.05] };

export const SFX = {
  // -- things picked up
  coin: (x) => { x.T({ type: 'square', f: N(83), gain: 0.11, d: 0.07, lp: 5200 }); return x.T({ at: 0.07, type: 'square', f: N(88), gain: 0.12, d: 0.26, lp: 5200 }); },
  gem: (x) => { [88, 92, 95].forEach((m, i) => { x.T({ at: i * 0.055, type: 'triangle', f: N(m), gain: 0.14, d: 0.3 }); x.T({ at: i * 0.055, f: N(m + 12), gain: 0.05, d: 0.2 }); }); return x.t + 0.45; },
  heart: (x) => { [72, 76, 79].forEach((m, i) => x.T({ at: i * 0.08, f: N(m), gain: 0.2, a: 0.01, d: 0.34 })); return x.t + 0.55; },
  star: (x) => { [84, 88, 91, 96].forEach((m, i) => { x.T({ at: i * 0.07, type: 'triangle', f: N(m), gain: 0.14, d: 0.42 }); x.T({ at: i * 0.07, f: N(m + 12), gain: 0.05, d: 0.5 }); }); return x.t + 0.75; },
  pickup: (x) => SFX.coin(x),
  // -- the body
  jump: (x) => x.T({ type: 'triangle', f: 270, to: 640, glide: 0.13, gain: 0.2, a: 0.004, d: 0.17 }),
  land: (x) => { x.Z({ kind: 'brown', gain: 0.5, d: 0.07, filter: 'lowpass', f: 700 }); return x.T({ f: 115, to: 52, glide: 0.09, gain: 0.3, d: 0.11 }); },
  footstep: (x) => x.Z({ kind: x.o.material === 'grass' ? 'pink' : 'white', gain: (x.o.material === 'grass' ? 0.5 : 0.55) * (0.8 + 0.4 * x.R()), d: x.o.material === 'grass' ? 0.07 : 0.045, filter: x.o.material === 'grass' ? 'lowpass' : 'bandpass', f: (x.o.material === 'grass' ? 520 : x.o.material === 'wood' ? 650 : 1100) * (0.85 + 0.3 * x.R()), q: 0.9 }),
  // a hoof coming down: a dull beat on grass, a softer one on sand, a hard two-toned clop on stone, a hollow one on wood; strength: how hard
  hoof: (x) => { const m = x.o.material, s = Math.max(0.12, Math.min(1, x.o.strength ?? 0.5)), v = 0.92 + 0.16 * x.R();
    if (m === 'stone' || m === 'metal') { x.Z({ gain: 0.3 * s, d: 0.012, filter: 'bandpass', f: 2600, q: 0.8 }); x.T({ type: 'triangle', f: 690 * v, to: 560 * v, glide: 0.03, gain: 0.2 * s, d: m === 'metal' ? 0.14 : 0.045 }); x.T({ f: 1240 * v, gain: 0.09 * s, d: m === 'metal' ? 0.2 : 0.03 }); return x.T({ f: 170 * v, to: 95, glide: 0.05, gain: 0.26 * s, d: 0.07 }); }
    if (m === 'wood') { x.Z({ gain: 0.2 * s, d: 0.03, filter: 'lowpass', f: 1600 }); x.T({ type: 'triangle', f: 330 * v, to: 280 * v, glide: 0.05, gain: 0.13 * s, d: 0.07 }); return x.T({ f: 158 * v, to: 118, glide: 0.09, gain: 0.42 * s, d: 0.15 }); }
    if (m === 'water') { x.Z({ gain: 0.42 * s, a: 0.006, d: 0.2, filter: 'bandpass', f: 700, to: 2600, sweep: 0.18, q: 0.7 }); return x.Z({ kind: 'pink', gain: 0.4 * s, d: 0.1, filter: 'lowpass', f: 600 }); }
    if (m === 'sand' || m === 'snow') { x.Z({ kind: 'pink', gain: 0.42 * s, a: 0.004, d: 0.08, filter: 'bandpass', f: m === 'snow' ? 1500 : 850, q: 0.6 }); return x.T({ f: 88 * v, to: 52, glide: 0.06, gain: 0.3 * s, d: 0.08 }); }
    x.Z({ kind: 'pink', gain: 0.4 * s, d: 0.055, filter: 'lowpass', f: 480 }); return x.T({ f: 104 * v, to: 56, glide: 0.07, gain: 0.46 * s, d: 0.1 }); },
  // an animal's breath let out through the nose, and the click and whistle it is called with
  snort: (x) => { for (let i = 0; i < 5; i++) x.Z({ at: i * 0.055, kind: 'pink', gain: 1.25 * (1 - i * 0.14), a: 0.01, d: 0.05, filter: 'bandpass', f: 520 + 90 * x.R(), q: 1.1 }); return x.t + 0.36; },
  call: (x) => { x.T({ f: 1050, to: 1720, glide: 0.16, gain: 0.13, a: 0.02, d: 0.2 }); return x.T({ at: 0.27, f: 1700, to: 1180, glide: 0.24, gain: 0.13, a: 0.02, d: 0.3 }); },
  // water: a board that goes hard round or is thrown round at the lip, one that takes a wave, somebody falling in, the roar of the wave itself (gamesound.js asks for that over and over: it swells and sinks away)
  carve: (x) => { const s = 0.5 + 0.5 * (x.o.strength ?? 0.5); x.Z({ gain: 0.5 * s, a: 0.03, d: 0.34, filter: 'bandpass', f: 1500, to: 4200, sweep: 0.2, q: 0.6 }); return x.Z({ kind: 'pink', gain: 0.5 * s, a: 0.02, d: 0.4, filter: 'lowpass', f: 1400, to: 500, sweep: 0.4 }); },
  caught: (x) => x.Z({ kind: 'pink', gain: 0.5, a: 0.16, d: 0.6, filter: 'bandpass', f: 500, to: 1500, sweep: 0.5, q: 0.6 }),
  paddled: (x) => { x.Z({ kind: 'pink', gain: 0.30, a: 0.05, d: 0.26, filter: 'bandpass', f: 620, to: 1700, sweep: 0.25, q: 0.6 }); return x.Z({ at: 0.16, gain: 0.10, a: 0.03, d: 0.22, filter: 'bandpass', f: 2400, to: 1200, sweep: 0.2, q: 0.7 }); },
  bubbles: (x) => { let n; for (let i = 0; i < 5; i++) { const at = i * 0.07 + x.R() * 0.03, f = 320 + x.R() * 420; n = x.T({ type: 'sine', f, to: f * 2.1, at, a: 0.006, d: 0.06, gain: 0.10 }); } return n; },
  gasp: (x) => { x.Z({ gain: 0.34, a: 0.05, d: 0.34, filter: 'bandpass', f: 900, to: 2300, sweep: 0.3, q: 1.1 }); return x.Z({ at: 0.42, gain: 0.2, a: 0.04, d: 0.3, filter: 'bandpass', f: 1500, to: 700, sweep: 0.3, q: 1 }); },
  splashed: (x) => { x.Z({ kind: 'brown', gain: 0.8, a: 0.01, d: 0.55, filter: 'lowpass', f: 900, to: 220, sweep: 0.5 }); x.Z({ gain: 0.42, a: 0.012, d: 0.5, filter: 'bandpass', f: 2600, to: 900, sweep: 0.45, q: 0.5 }); return x.Z({ at: 0.25, kind: 'pink', gain: 0.34, a: 0.2, d: 1.1, filter: 'lowpass', f: 700, to: 260, sweep: 1 }); },
  roar: (x) => { x.Z({ kind: 'brown', gain: 0.55, a: 0.45, d: 0.9, filter: 'lowpass', f: 340 + 120 * x.R() }); return x.Z({ kind: 'pink', gain: 0.20, a: 0.4, d: 0.85, filter: 'bandpass', f: 1100 + 500 * x.R(), q: 0.5 }); },
  swing: (x) => x.Z({ gain: 0.7, a: 0.03, d: 0.13, filter: 'bandpass', f: 520, to: 2600, sweep: 0.13, q: 1.4 }),
  strike: (x) => SFX.swing(x),
  hit: (x) => { x.Z({ gain: 0.34, d: 0.07, filter: 'lowpass', f: 2000 }); return x.T({ type: 'square', f: 170, to: 78, glide: 0.09, gain: 0.2, d: 0.1, lp: 900 }); },
  hurt: (x) => { x.Z({ gain: 0.2, d: 0.05, filter: 'lowpass', f: 1400 }); return x.T({ type: 'sawtooth', f: 340, to: 150, glide: 0.2, gain: 0.2, a: 0.004, d: 0.24, lp: 1300 }); },
  miss: (x) => x.Z({ gain: 0.42, a: 0.03, d: 0.12, filter: 'bandpass', f: 700, to: 3000, sweep: 0.12, q: 1.2 }),
  // -- a fight with sticks: somebody draws back (a breath, before the blow), a stick turned by a stick, somebody knocked out of their stance
  draw: (x) => x.Z({ kind: 'pink', gain: 0.78, a: 0.16, d: 0.12, filter: 'bandpass', f: 260, to: 620, sweep: 0.26, q: 1.6 }),
  clack: (x) => { x.Z({ gain: 0.26, d: 0.018, filter: 'bandpass', f: 1900, q: 0.9 }); x.T({ type: 'triangle', f: 610, to: 520, glide: 0.03, gain: 0.2, d: 0.05 }); return x.T({ f: 1180, gain: 0.07, d: 0.035 }); },
  stagger: (x) => { SFX.clack(x); x.Z({ at: 0.05, kind: 'brown', gain: 0.4, d: 0.12, filter: 'lowpass', f: 520 }); return x.T({ at: 0.05, f: 170, to: 92, glide: 0.12, gain: 0.16, d: 0.16 }); },
  block: (x) => { x.Z({ kind: 'brown', gain: 0.4, d: 0.06, filter: 'lowpass', f: 1100 }); return x.T({ type: 'triangle', f: 210, to: 120, glide: 0.06, gain: 0.2, d: 0.08 }); },
  defeat: (x) => { x.Z({ kind: 'pink', gain: 0.3, a: 0.004, d: 0.22, filter: 'lowpass', f: 1800, to: 300, sweep: 0.22 }); return x.T({ type: 'triangle', f: 520, to: 120, glide: 0.3, gain: 0.22, d: 0.32 }); },
  down: (x) => { x.T({ type: 'triangle', f: 392, to: 196, glide: 0.35, gain: 0.2, d: 0.4 }); return x.T({ at: 0.18, type: 'triangle', f: 262, to: 110, glide: 0.4, gain: 0.2, d: 0.5 }); },
  crash: (x) => { x.Z({ gain: 0.5, d: 0.3, filter: 'lowpass', f: 3200, to: 300, sweep: 0.3 }); x.Z({ kind: 'brown', gain: 0.6, d: 0.4, filter: 'lowpass', f: 400 }); return x.T({ f: 90, to: 38, glide: 0.3, gain: 0.4, d: 0.36 }); },
  respawn: (x) => { x.Z({ gain: 0.4, a: 0.12, d: 0.26, filter: 'bandpass', f: 320, to: 1700, sweep: 0.36, q: 1.2 }); return x.T({ f: 210, to: 520, glide: 0.32, gain: 0.14, a: 0.05, d: 0.34 }); },
  reset: (x) => SFX.respawn(x),
  // -- bells: one for the hand, two quick strokes; and a great one of bronze struck with a beam: the blow, a hum that beats slowly under it, and what is above it dying first
  bell: (x) => { for (const [at, k] of [[0, 1], [0.15, 0.6]]) for (const [r, g, d] of [[1, 0.13, 1.1], [2.71, 0.055, 0.6], [5.2, 0.025, 0.28]]) x.T({ at, f: 1480 * r, gain: g * k, a: 0.003, d }); return x.t + 1.5; },
  toll: (x) => { x.Z({ kind: 'brown', gain: 0.5, d: 0.16, filter: 'lowpass', f: 420 }); for (const [f, g, d] of [[98, 0.2, 5.2], [98.9, 0.14, 5], [196, 0.13, 3.4], [283, 0.09, 2.3], [402, 0.06, 1.5], [548, 0.035, 0.9]]) x.T({ f, gain: g, a: 0.008, d }); return x.t + 5.6; },
  // -- the game
  score: (x) => x.T({ type: 'triangle', f: N(86), gain: 0.08, d: 0.09 }),
  trigger: (x) => { x.T({ f: 660, gain: 0.14, d: 0.09 }); return x.T({ at: 0.09, f: 880, gain: 0.14, d: 0.16 }); },
  gate: (x) => { x.T({ type: 'triangle', f: N(81), gain: 0.16, d: 0.1 }); return x.T({ at: 0.085, type: 'triangle', f: N(88), gain: 0.16, d: 0.22 }); },
  lap: (x) => { [76, 81, 88].forEach((m, i) => x.T({ at: i * 0.09, type: 'triangle', f: N(m), gain: 0.17, d: 0.24 })); return x.t + 0.5; },
  step: (x) => { [79, 84].forEach((m, i) => { x.T({ at: i * 0.11, f: N(m), gain: 0.16, a: 0.008, d: 0.5 }); x.T({ at: i * 0.11, f: N(m) * 2.76, gain: 0.035, d: 0.3 }); }); return x.t + 0.7; },      // a quest step taken: a small bell
  finish: (x) => SFX.win(x),
  win: (x) => { [72, 76, 79, 84].forEach((m, i) => { x.T({ at: i * 0.11, type: 'triangle', f: N(m), gain: 0.2, d: 0.2 }); x.T({ at: i * 0.11, f: N(m + 12), gain: 0.06, d: 0.16 }); });
    for (const m of [72, 76, 79, 84]) x.T({ at: 0.46, type: 'triangle', f: N(m), gain: 0.13, a: 0.01, d: 0.25, s: 0.6, hold: 0.35, r: 0.5 }); return x.t + 1.6; },
  lose: (x) => { [67, 63, 60].forEach((m, i) => x.T({ at: i * 0.24, type: 'sawtooth', f: N(m), gain: 0.14, a: 0.01, d: i === 2 ? 0.9 : 0.26, lp: 1100 })); return x.T({ at: 0.48, f: N(36), gain: 0.2, a: 0.02, d: 0.9 }); },
  talk: (x) => { for (let i = 0; i < 4; i++) x.T({ at: i * 0.062, type: 'triangle', f: 380 + 260 * x.R(), gain: 0.17, a: 0.004, d: 0.05 }); return x.t + 0.3; },
  say: (x) => { for (let i = 0; i < 3; i++) x.T({ at: i * 0.07, type: 'triangle', f: 460 + 200 * x.R(), gain: 0.14, a: 0.004, d: 0.05 }); return x.t + 0.26; },
  // -- a sling
  throw: (x) => { x.Z({ gain: 0.6, a: 0.02, d: 0.17, filter: 'bandpass', f: 380, to: 1900, sweep: 0.17, q: 1.1 }); return x.T({ type: 'triangle', f: 190, to: 88, glide: 0.14, gain: 0.26, d: 0.17 }); },
  burst: (x) => { x.Z({ gain: 0.55, d: 0.34, filter: 'lowpass', f: 3400, to: 180, sweep: 0.34 }); x.Z({ kind: 'brown', gain: 0.6, a: 0.004, d: 0.5, filter: 'lowpass', f: 300 }); return x.T({ f: 96, to: 36, glide: 0.3, gain: 0.5, d: 0.4 }); },
  // -- things striking things: louder and duller the harder; what it is made of gives it its voice
  knock: (x) => { const [thump, ring, ringFor, lp, nd] = STRUCK[x.o.material] || STRUCK.card, s = Math.max(0.05, Math.min(1, x.o.strength ?? 0.5)), v = 0.9 + 0.2 * x.R();
    x.Z({ gain: 0.34 * s, d: nd * (0.7 + 0.6 * s), filter: 'lowpass', f: lp * (0.6 + 0.6 * s) }); if (ring) { x.T({ f: ring * v, gain: 0.1 * s, d: ringFor }); x.T({ f: ring * v * 2.32, gain: 0.05 * s, d: ringFor * 0.7 }); }
    return x.T({ f: thump * v, to: thump * v * 0.6, glide: 0.07, gain: 0.3 * s, d: 0.05 + 0.08 * s }); },
  // -- the studio's own
  click: (x) => { x.Z({ gain: 0.06, d: 0.012, filter: 'highpass', f: 2500 }); return x.T({ f: 1250, gain: 0.05, d: 0.03 }); },
  tick: (x) => x.T({ f: 1000, gain: 0.1, d: 0.045 }),
  // -- a fight at a distance: a bolt let go, and a bolt spent on something
  shot: (x) => { x.Z({ gain: 0.3, d: 0.045, filter: 'highpass', f: 1700 }); return x.T({ type: 'square', f: 940, to: 230, glide: 0.1, gain: 0.13, d: 0.12, lp: 4200 }); },
  thud: (x) => { x.Z({ kind: 'brown', gain: 0.45, d: 0.05, filter: 'lowpass', f: 900 }); return x.T({ f: 150, to: 68, glide: 0.06, gain: 0.17, d: 0.08 }); },
  // -- a settlement: something built (two knocks of a mallet and a note), someone come, someone gone
  build: (x) => { for (const at of [0, 0.12]) { x.Z({ at, gain: 0.42, d: 0.04, filter: 'lowpass', f: 2400 }); x.T({ at, f: 215, to: 150, glide: 0.05, gain: 0.22, d: 0.07 }); } return x.T({ at: 0.25, type: 'triangle', f: N(76), gain: 0.15, a: 0.006, d: 0.26 }); },
  arrive: (x) => { x.T({ type: 'triangle', f: N(79), gain: 0.12, a: 0.006, d: 0.16 }); return x.T({ at: 0.11, type: 'triangle', f: N(84), gain: 0.13, a: 0.006, d: 0.3 }); },
  // -- a foe who has lost their balance, and one who is finished (play/balance.js)
  broken: (x) => { x.Z({ gain: 0.3, d: 0.12, filter: 'bandpass', f: 1500 }); x.T({ type: 'triangle', f: 420, to: 190, glide: 0.14, gain: 0.2, d: 0.2 }); return x.T({ at: 0.08, type: 'triangle', f: N(83), gain: 0.1, a: 0.004, d: 0.3 }); },
  finisher: (x) => { x.Z({ gain: 0.5, d: 0.16, filter: 'lowpass', f: 1400 }); x.T({ f: 150, to: 52, glide: 0.18, gain: 0.34, d: 0.3 }); return x.T({ at: 0.03, type: 'triangle', f: N(88), to: N(76), glide: 0.3, gain: 0.12, a: 0.003, d: 0.5 }); },
  leave: (x) => { x.T({ type: 'triangle', f: N(76), gain: 0.12, a: 0.006, d: 0.18 }); return x.T({ at: 0.13, type: 'triangle', f: N(71), gain: 0.12, a: 0.006, d: 0.36 }); },
};
export const SOUNDS = Object.keys(SFX);

// what the game says happened (play/game.js fx names) -> which sound, for those that are not simply the sound of that name
export const FOR_EVENT = { pickup: (d) => (d && d.give === 'health' ? 'heart' : d && d.give === 'time' ? 'star' : 'coin'), strike: () => 'swing', talk: () => 'talk', finish: () => 'win', stage: () => 'lap',
  getin: () => 'click', getout: () => 'land',      // a car, a boat (play/enter.js)
  mount: () => 'click', mounted: () => 'snort', shy: () => 'snort', dismount: () => 'land',      // riding (play/ride.js)
  away: () => 'thud', bring: () => 'build', go: () => 'click', stop: () => 'thud', locked: () => 'tick', used: () => 'gate',      // one thing setting off another (play/game.js: setOff)
  alter: (d) => (d && d.season ? 'toll' : 'go'), calm: () => 'heart', echo: () => 'bell',      // a year that turns, somebody who goes to their rest, a small bell heard further on (play/alter.js, calm.js, echo.js)
  wind: () => 'draw', aside: () => 'miss', block: (d) => (d && d.stick ? 'clack' : 'block'),      // a stick drawn back, a step out of its way, a stick that meets a stick (play/spar.js)
  yard: () => 'arrive', choose: () => 'click', cannot: () => 'tick', raised: () => 'build', grown: () => 'step', arrives: () => 'arrive',      // the player builds: the card is there, a thing in hand, no room for it, it stands, the village has grown, somebody moves in (play/raise.js)
  wipeout: () => 'splashed', kickout: () => 'carve', standup: () => 'land', landed: (d) => (d && d.snow ? 'land' : 'splashed'), move: (d) => (d.k === 'tube' || d.k === 'air' ? 'star' : (d.v || 0) > 0.4 ? 'gem' : 'step'), wave: () => 'lap', combo: (d) => ((d.points || 0) > 4000 ? 'win' : 'coin'), 'combo-lost': () => 'thud', stoked: () => 'star', goal: () => 'bell',      // surfing (play/surf.js)
  'sea-leap': () => 'carve', 'sea-splash': () => 'splashed', 'sea-blow': () => 'snort', 'sea-breach': () => 'burst', 'sea-crash': () => 'splashed', 'sea-flush': () => 'carve',      // who else is in the water (surf/life.js)
  'splash-in': () => 'splashed', 'splash-out': () => 'paddled', stroke: () => 'paddled', dive: () => 'splashed', surface: (d) => (d && d.gasp ? 'gasp' : 'paddled'), bubbles: () => 'bubbles', kick: (d) => (d && d.under ? 'bubbles' : 'paddled'), spent: () => 'hurt',      // swimming (play/swim.js)
  'ride-on': () => 'carve', rail: () => 'clack', fell: () => 'thud', avalanche: () => 'roar',      // on snow (play/slope.js)
  tap: (d) => (d && d.grade === 'stray' ? 'tick' : d && d.lane ? 'clack' : 'thud'), run: () => 'star',      // a note struck in time with the music, low or high, or nothing struck; a long row of them (play/taps.js)
  light: () => 'tick', sector: (d) => (d && d.off != null && d.off <= 0 ? 'coin' : 'tick'), off: () => 'miss', drifted: (d) => ((d.n || 0) > 200 ? 'star' : 'step'),      // a circuit: a lamp comes on, a third of the lap is driven, the road is left, a slide is over (race/race.js)
  timer: () => 'trigger', count: () => 'tick', counted: () => 'step' };      // a rule's moment: a timer going off, a counter counting one, a counter at its count

export function play(ctx, out, name, t, o = {}) {
  const make = SFX[name]; if (!make) return t;
  const G = o.gain ?? 1, P = o.pitch ?? 1, R = o.rand || Math.random;
  const x = { t, o, R, T: (p) => tone(ctx, out, t + (p.at || 0), { ...p, f: p.f * P, to: p.to ? p.to * P : 0, gain: (p.gain ?? 0.2) * G, pan: o.pan }), Z: (p) => noise(ctx, out, t + (p.at || 0), { ...p, gain: (p.gain ?? 0.2) * G, pan: o.pan, at: R() }) };
  return make(x);
}

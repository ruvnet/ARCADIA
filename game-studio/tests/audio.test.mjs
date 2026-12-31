// The music's notes, with no sound card: every style writes bars that are in its scale, in range, the same each time for the same
// seed and different for another; and the tables the rest of the engine reads are whole.    node tests/audio.test.mjs
import assert from 'node:assert/strict';
import { STYLES, MUSIC, SCALES, VOICES, barEvents, barSeconds, scaleNote } from '../engine/audio/music.js';
import { SFX, SOUNDS, FOR_EVENT } from '../engine/audio/sfx.js';
import { BEDS, AMBIENCES } from '../engine/audio/ambience.js';
import { rng, midiHz } from '../engine/audio/synth.js';

let passed = 0; const tests = []; const test = (name, fn) => tests.push([name, fn]);
const DRUMS = new Set(['kick', 'snare', 'hat', 'shaker', 'wood', 'taiko']);

test('a scale runs on past its top and below its foot, an octave at a time', () => {
  const p = SCALES.penta; assert.equal(scaleNote(60, p, 0), 60); assert.equal(scaleNote(60, p, 4), 69); assert.equal(scaleNote(60, p, 5), 72); assert.equal(scaleNote(60, p, -1), 57); assert.equal(scaleNote(60, p, -5), 48); assert.equal(scaleNote(60, p, 12), 60 + 24 + 4);
  assert.ok(Math.abs(midiHz(69) - 440) < 1e-9 && Math.abs(midiHz(57) - 220) < 1e-9);
});

test('every style writes bars: notes in its scale and in a range that can be heard, on the grid, by voices that exist', () => {
  for (const name of MUSIC) { const S = STYLES[name], sc = new Set(SCALES[S.scale]); let notes = 0, tuned = 0;
    for (let bar = 0; bar < 16; bar++) { const ev = barEvents(name, bar, 3, 1); assert.ok(ev.length > 0, `${name} bar ${bar} is not empty`);
      for (const e of ev) { notes++; assert.ok(VOICES[e.voice], `${name}: voice ${e.voice}`); assert.ok(e.beat >= 0 && e.beat < 4 && Math.abs(e.beat * 4 - Math.round(e.beat * 4)) < 1e-9, `${name}: beat ${e.beat} is on a sixteenth`); assert.ok(e.dur > 0 && e.dur <= 4 && e.gain > 0 && e.gain < 0.6);
        if (DRUMS.has(e.voice)) continue; tuned++; assert.ok(e.midi >= 26 && e.midi <= 101, `${name}: ${e.voice} plays note ${e.midi}`);
        const pc = (((e.midi - S.root) % 12) + 12) % 12; assert.ok(sc.has(pc) || (pc === 7 && (e.voice === 'drone' || e.voice === 'bass')), `${name}: ${e.voice} plays ${pc} semitones above the keynote, which is not in ${S.scale}`); } }
    assert.ok(tuned > 40, `${name} has a tune (${tuned} pitched notes in 16 bars)`); assert.ok(barSeconds(name) > 1.5 && barSeconds(name) < 4.5); assert.ok(S.label && S.prog.length >= 2); }
});

test('the same style, bar and seed give the same bar; another seed gives another tune; the phrase comes round again', () => {
  for (const name of MUSIC) { const key = (seed, bars) => JSON.stringify(bars.map((b) => barEvents(name, b, seed, 1)));
    assert.equal(key(5, [0, 1, 2, 3, 9]), key(5, [0, 1, 2, 3, 9]), name); const tune = (seed) => JSON.stringify([0, 1, 2, 3, 4, 5, 6, 7].map((b) => barEvents(name, b, seed, 1).filter((e) => !DRUMS.has(e.voice)).map((e) => e.midi)));
    assert.notEqual(tune(5), tune(6), `${name}: seed 6 is not seed 5 again`); }
  const pitched = (b) => JSON.stringify(barEvents('calm', b, 2, 1).filter((e) => e.voice === 'pluck')); assert.equal(pitched(0), pitched(8), 'calm: bar 8 is bar 0 again'); assert.equal(pitched(1), pitched(9));
  assert.notEqual(pitched(3), pitched(7), 'every other time round, the last bar of the phrase goes another way');
});

test('more is played as the intensity rises, and something is played even at nothing', () => {
  for (const name of MUSIC) { const n = (i) => [0, 1, 2, 3].reduce((a, b) => a + barEvents(name, b, 1, i).length, 0); assert.ok(n(0) > 0, `${name} at 0`); assert.ok(n(1) > n(0), `${name}: ${n(0)} notes at 0, ${n(1)} at 1`); assert.ok(n(0.6) >= n(0) && n(0.6) <= n(1)); }
});

test('every sound the game can ask for is there, and every place has its air', () => {
  for (const ev of ['win', 'trigger', 'throw', 'talk', 'strike', 'step', 'score', 'say', 'respawn', 'reset', 'pickup', 'lose', 'lap', 'jump', 'hurt', 'gate', 'finish', 'down', 'defeat', 'crash', 'burst']) { const name = FOR_EVENT[ev] ? FOR_EVENT[ev]({}) : ev; assert.ok(typeof SFX[name] === 'function', `the game says "${ev}" and there is a sound for it (${name})`); }
  assert.equal(FOR_EVENT.pickup({ give: 'health' }), 'heart'); assert.equal(FOR_EVENT.pickup({ give: 'score' }), 'coin'); assert.ok(SOUNDS.length >= 30);
  for (const a of AMBIENCES) { assert.ok(BEDS[a].label && BEDS[a].beds.length >= 1); for (const e of BEDS[a].events) assert.ok(typeof e[0] === 'function' && e[1] > 0 && e[2] >= e[1] && e[3] > 0 && e[3] < 0.1); }
  const r = rng(9), s = rng(9); for (let i = 0; i < 5; i++) { const v = r(); assert.equal(v, s()); assert.ok(v >= 0 && v < 1); }
});

for (const [name, fn] of tests) { try { await fn(); passed++; console.log('  ok', name); } catch (err) { console.log('  FAIL', name, '\n   ', String(err.message || err).split('\n').slice(0, 5).join('\n    ')); } }
console.log(`${passed} of ${tests.length} audio tests passed`); process.exit(passed === tests.length ? 0 : 1);

// Music written by hand: a bar as a grid of cells, and the score with one cell changed (engine/audio/steps.js). Nothing is drawn or heard.    node tests/steps.test.mjs
import assert from 'node:assert/strict';
import { STEP, stepsIn, rowsOf, cellsOf, toggled, cleared, copied, withBars, withPart, blank, KIT } from '../engine/audio/steps.js'; import { checkScore, writeMidi, readMidi, scoreOf, Q, MOST } from '../engine/audio/midi.js'; import { chartOf } from '../engine/audio/chart.js'; import { festivalScore } from '../games/festival/world.js';
let passed = 0; const tests = [], test = (n, f) => tests.push([n, f]), good = (s) => { const c = checkScore(s); assert.deepEqual(c.problems, [], JSON.stringify(c.problems).slice(0, 200)); assert.ok(c.score); return c.score; }, count = (s, p) => s.parts[p].notes.length / 4;

test('a score to begin with: four bars, a drum and a flute and one stroke, and it is a score; with not a note in it, it is none', () => { const s = good(blank('Mine')); assert.equal(s.bars, 4); assert.deepEqual(s.parts.map((p) => [p.name, p.voice, p.drums, p.notes.length]), [['Drums', 'drums', true, 4], ['Tune', 'flute', false, 0]]); assert.deepEqual(checkScore(toggled(s, 0, 0, 0, 45)).problems, ['there is not a note in it']); assert.equal(stepsIn(s), 16); assert.equal(STEP * 4, Q); assert.equal(stepsIn({ ...s, sig: [3, 4] }), 12); assert.equal(stepsIn({ ...s, sig: [6, 8] }), 12); });
test('the rows of a drum part are the kit, and whatever else it strikes; of a tune, the five-note scale it lies in, a little above and below', () => {
  const f = festivalScore(); assert.deepEqual(rowsOf(f.parts[0]).map((r) => r.key), KIT.map(([k]) => k)); assert.deepEqual(rowsOf({ drums: true, notes: [0, 24, 49, 90] }).map((r) => r.key), [49, ...KIT.map(([k]) => k)]);
  const rows = rowsOf(f.parts[1]), keys = rows.map((r) => r.key); for (const k of [62, 64, 67, 69, 71, 74, 76]) assert.ok(keys.includes(k), `the flute's ${k}`); assert.ok(keys.every((k, i) => !i || k < keys[i - 1]), 'the highest first'); assert.ok(keys.every((k) => [2, 4, 7, 9, 11].includes(k % 12)), 'nothing outside D E G A B: ' + keys.join(' ')); assert.equal(rows.find((r) => r.key === 69).name, 'A4');
  assert.equal(rowsOf({ notes: [] }).length, 9); const usual = rowsOf({ notes: [] }).map((r) => r.key); assert.deepEqual(rowsOf({ notes: [0, 48, 69, 90] }).map((r) => r.key), usual, 'the rows a first note is put on are the rows after it'); assert.deepEqual(rowsOf({ notes: [0, 48, 69, 90, 48, 48, 76, 90, 96, 48, 57, 90] }).map((r) => r.key), usual); assert.notDeepEqual(rowsOf({ notes: [0, 48, 69, 90, 48, 48, 73, 90] }).map((r) => r.key), usual, 'what was written elsewhere, in another scale, has that scale'); assert.ok(rowsOf({ notes: [0, 24, 61, 90, 24, 24, 62, 90] }).some((r) => r.key === 61), 'a note outside any scale that is written has its row all the same');
});
test('a cell that is tapped is a note; tapped again, it is gone; and the score stays a score, in order', () => {
  let s = blank(); s = toggled(s, 0, 1, 4, 36); s = toggled(s, 0, 1, 0, 45); s = toggled(s, 1, 1, 6, 69); s = toggled(s, 0, 0, 0, 45); good(s); assert.deepEqual(s.parts[0].notes, [16 * STEP, STEP, 45, 104, 20 * STEP, STEP, 36, 104]); assert.deepEqual(s.parts[1].notes, [22 * STEP, 2 * STEP, 69, 86], 'a note of a tune is an eighth long, off the beat it is softer');
  assert.deepEqual([...cellsOf(s, 0, 1).keys()].sort(), ['36:4', '45:0']); assert.equal(cellsOf(s, 0, 0).size, 0); assert.deepEqual(cellsOf(s, 1, 1).get('69:6'), { len: 2 });
  const back = toggled(s, 0, 1, 4, 36); assert.equal(count(back, 0), 1); assert.equal(count(s, 0), 2, 'the score that was is as it was'); assert.equal(count(toggled(back, 0, 1, 0, 45), 0), 0);
  const off = { ...s, parts: [{ ...s.parts[0], notes: [16 * STEP + 7, STEP, 45, 100] }, s.parts[1]] }; assert.equal(count(toggled(off, 0, 1, 0, 45), 0), 0, 'a note a little after its step is that step\u2019s');
});
test('a bar emptied, a bar made as the one before, bars added and taken away with what was in them, a part added', () => {
  let s = toggled(blank(), 0, 0, 0, 45); for (const st of [0, 4, 8, 12]) s = toggled(s, 0, 0, st, 36); s = toggled(s, 0, 0, 6, 76); s = copied(s, 0, 0, 1); good(s); assert.equal(count(s, 0), 10); assert.deepEqual([...cellsOf(s, 0, 1).keys()].sort(), [...cellsOf(s, 0, 0).keys()].sort());
  s = toggled(s, 0, 1, 15, 42); s = copied(s, 0, 0, 1); assert.equal(cellsOf(s, 0, 1).has('42:15'), false, 'what was there is replaced'); assert.equal(count(cleared(s, 0, 0), 0), 5); assert.equal(cellsOf(cleared(s, 0, 0), 0, 1).size, 5);
  const more = withBars(s, 6); assert.equal(more.bars, 6); assert.equal(count(more, 0), 10); const less = withBars(s, 1); assert.equal(less.bars, 1); assert.equal(count(less, 0), 5); assert.equal(withBars(s, 0).bars, 1); assert.equal(withBars(s, 9999).bars, MOST.bars);
  const three = good(withPart(s, { voice: 'bell', name: 'Small bell' })); assert.equal(three.parts.length, 3); assert.deepEqual([three.parts[2].voice, three.parts[2].drums, three.parts[2].name], ['bell', false, 'Small bell']);
});
test('what is written by hand goes out as a MIDI file and comes back the same, and is the level of a game: a stroke put in is a note to strike', () => {
  let s = toggled(blank('By hand'), 0, 0, 0, 45); for (let bar = 0; bar < 4; bar++) for (const [st, key] of [[0, 45], [4, 76], [8, 45], [12, 76]]) s = toggled(s, 0, bar, st, key); good(s);
  const again = scoreOf(readMidi(writeMidi(s)), { name: 'By hand' }).score; assert.deepEqual(again.parts[0].notes, s.parts[0].notes); assert.equal(again.bpm, 100);
  const c = chartOf(s, { passes: 1, ease: 'easy' }); assert.equal(c.notes.length, 12, 'three bars of four, the first being free'); assert.deepEqual(c.notes.slice(0, 4).map((n) => [n.t, n.lane]), [[4, 0], [5, 1], [6, 0], [7, 1]]);
  const more = chartOf(toggled(s, 0, 1, 2, 45), { passes: 1, ease: 'steady' }); assert.equal(more.notes.length, 13); assert.ok(more.notes.some((n) => n.t === 4.5 && n.lane === 0));
});

for (const [name, fn] of tests) { try { await fn(); passed++; console.log(`ok   ${name}`); } catch (err) { console.log(`FAIL ${name}\n     ${err.stack.split('\n').slice(0, 6).join('\n     ')}`); } }
console.log(`${passed} of ${tests.length} passed`); process.exit(passed === tests.length ? 0 : 1);

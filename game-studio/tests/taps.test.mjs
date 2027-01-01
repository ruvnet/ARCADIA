// A song to tap along with: the chart made of a score (engine/audio/chart.js) and the game of it (engine/play/taps.js), played with no page by hands that are good, sloppy, idle or mad.    node tests/taps.test.mjs
import assert from 'node:assert/strict'; import fs from 'node:fs';
import { chartOf, pick, EASE, laneOf } from '../engine/audio/chart.js'; import { WINDOW, WORTH } from '../engine/play/taps.js'; import { scoreOfStyle } from '../engine/audio/score.js'; import { checkScore, FORMAT, Q } from '../engine/audio/midi.js';
import { festivalWorld, festivalScore } from '../games/festival/world.js'; import { catalog, createStore } from '../engine/world.js'; import { playHeadless } from '../engine/play/headless.js'; import { drummerBot, handsFor } from '../tools/bots.mjs'; import { controlsText } from '../engine/play/controls.js';
const manifest = JSON.parse(fs.readFileSync(new URL('../assets/manifest.json', import.meta.url), 'utf8')), cat = catalog(manifest); let passed = 0; const tests = [], test = (n, f) => tests.push([n, f]);
const gaps = (c) => { let min = Infinity; for (let i = 1; i < c.notes.length; i++) min = Math.min(min, c.notes[i].t - c.notes[i - 1].t); return min * 60 / c.bpm; };
const play = async (doc, hands, o = {}) => { const run = await playHeadless(doc, manifest, { seconds: 0, past: false, ...o }); const G = run.G, h = hands; if (o.delay != null) G.taps.delay = o.delay; if (o.before) o.before(G); while (G.status === 'playing' && G.time < 200) run.step(h ? h(G, G.time) : { move: [0, 0], a: false, b: false, camYaw: 0 }); const out = { status: G.status, reason: G.reason, score: G.score, T: G.taps, hud: G.hud(), time: G.time }; run.free?.(); return out; };
const world = (set = {}, change = null) => { const doc = festivalWorld(cat), s = createStore(doc, cat); const ops = Object.entries(set).map(([k, value]) => ({ op: 'set', id: 'world', path: 'settings.' + k, value })); if (change) ops.push(...change(doc)); if (ops.length) s.apply(ops); return s.doc; };

test('the festival\u2019s score is a score, and its drum is charted: the first bar free, nothing closer than a thumb can follow, both hands with something to do', () => {
  const s = festivalScore(); assert.deepEqual(checkScore(s).problems, []); assert.equal(s.format, FORMAT); assert.equal(s.bars, 16);
  const c = chartOf(s, { part: 'Drum', ease: 'easy', passes: 2 }); assert.equal(c.name, 'Drum'); assert.equal(c.drums, true); assert.equal(c.beats, 128); assert.ok(c.notes.length >= 80 && c.notes.length < c.of, `${c.notes.length} of ${c.of}`);
  assert.ok(c.notes[0].t >= 4, 'the first bar is to listen to'); assert.ok(gaps(c) >= EASE.easy - 1e-3, `gap ${gaps(c)}`); const low = c.notes.filter((n) => n.lane === 0).length; assert.ok(low > c.notes.length * 0.3 && low < c.notes.length * 0.8, `${low} low of ${c.notes.length}`);
  assert.ok(c.notes.every((n, i) => !i || n.t >= c.notes[i - 1].t), 'in order'); assert.ok(c.notes.every((n) => n.lane === (n.key === 45 ? 0 : 1)), 'deep strokes low, the rim high');
});
test('easier is fewer notes, and each ease keeps its distance; the score is gone through as often as makes about a minute, or as often as asked', () => {
  const s = festivalScore(), n = ['easy', 'steady', 'quick', 'all'].map((ease) => chartOf(s, { ease })); assert.ok(n[0].notes.length < n[1].notes.length && n[1].notes.length <= n[2].notes.length && n[2].notes.length <= n[3].notes.length && n[3].notes.length > n[1].notes.length, n.map((c) => c.notes.length).join(' '));
  for (const [i, ease] of ['easy', 'steady', 'quick', 'all'].entries()) assert.ok(gaps(n[i]) >= EASE[ease] - 1e-3, `${ease}: ${gaps(n[i])}`);
  assert.equal(n[0].passes, 2, 'sixteen bars at 108 are 36 seconds: twice'); assert.equal(chartOf(s, { passes: 5 }).beats, 320); assert.equal(chartOf(scoreOfStyle('mist', 8), {}).passes, 2); assert.equal(chartOf({ ...s, bars: 64 }, {}).passes, 1);
});
test('which part: by name, by number, by itself the drums, or what carries the tune where there are none; lanes by how deep a drum or how high a note', () => {
  const s = festivalScore(); assert.equal(pick(s, 'flute'), 1); assert.equal(pick(s, '3'), 2); assert.equal(pick(s, 1), 1); assert.equal(pick(s, ''), 0); assert.equal(pick(s, 'nobody of that name'), 0);
  const tune = { ...s, parts: s.parts.filter((p) => !p.drums) }; assert.equal(tune.parts[pick(tune, '')].name, 'Flute'); const c = chartOf(tune, {}); assert.equal(c.drums, false); const keys = [0, 1].map((l) => c.notes.filter((n) => n.lane === l).map((n) => n.key));
  assert.ok(keys[0].length > 5 && keys[1].length > 5 && Math.max(...keys[0]) < Math.min(...keys[1]) + 1, 'low notes low, high notes high'); assert.equal(laneOf(36, true, 2), 0); assert.equal(laneOf(38, true, 2), 1); assert.equal(laneOf(42, true, 3), 2); assert.equal(laneOf(49, true, 4), 3);
  const one = { format: FORMAT, name: 'One key', bpm: 100, sig: [4, 4], bars: 4, parts: [{ name: 'Kick', voice: 'drums', gain: 1, program: 0, drums: true, notes: Array.from({ length: 16 }, (_, i) => [i * Q, 24, 36, 100]).flat() }] }, k = chartOf(one, {});
  assert.ok(k.notes.some((n) => n.lane === 0) && k.notes.some((n) => n.lane === 1), 'a part on one key goes to both hands in turn'); assert.equal(chartOf({ ...s, parts: [] }, {}), null); assert.equal(chartOf(null, {}), null);
});
test('played by hands with a sense of time, it is won: nearly every note right on, a long row, and the points to show for it', async () => {
  const doc = world(), bot = handsFor(doc, 'drummer'); assert.equal(bot.id, 'drummer'); assert.equal(handsFor(doc).id, 'drummer', 'a song is known for what it is');
  const r = await play(doc, bot.make()); assert.equal(r.status, 'won', r.reason); assert.match(r.reason, /^\d+ of \d+ notes struck, \d+ of them right on; the longest run \d+$/); const T = r.T, n = T.chart.notes.length;
  assert.ok(T.on + T.good >= n * 0.9 && T.good === 0 && T.stray === 0 && T.missed === n - T.on, JSON.stringify([n, T.on, T.good, T.missed, T.stray])); assert.ok(T.best >= 20); assert.equal(r.score, T.points); assert.ok(r.score > T.on * WORTH.on, 'a row counts for more');
  assert.ok(r.time > 70 && r.time < 74, `the music gone through twice: ${r.time}`); assert.equal(r.hud.taps.total, n); assert.equal(r.hud.taps.done, n); assert.deepEqual(r.hud.buttons, { a: 'Low', b: 'High' });
});
test('sloppy hands strike them all the same, but good and not right on, and for fewer points', async () => {
  const tidy = await play(world(), drummerBot({ miss: 0, loose: 0.02 })), loose = await play(world(), drummerBot({ miss: 0, loose: 0.1 }));
  assert.equal(loose.status, 'won'); assert.equal(tidy.T.good, 0); assert.ok(loose.T.good > loose.T.on * 0.3 && loose.T.missed <= 2, JSON.stringify([loose.T.on, loose.T.good, loose.T.missed])); assert.ok(loose.score < tidy.score);
  assert.ok(WINDOW.on < WINDOW.good);
});
test('idle hands lose it; and so do hands that drum on both buttons as fast as they can', async () => {
  const idle = await play(world(), null); assert.equal(idle.status, 'lost'); assert.match(idle.reason, /^0 of \d+ notes struck/); assert.equal(idle.T.missed, idle.T.chart.notes.length); assert.equal(idle.score, 0);
  let k = 0; const mad = await play(world(), () => { k++; return { move: [0, 0], a: k % 4 < 2, b: (k + 2) % 4 < 2, camYaw: 0 }; });
  assert.equal(mad.status, 'lost', `${mad.reason}`); assert.ok(mad.T.stray > 100 && mad.T.best < 6, JSON.stringify([mad.T.on, mad.T.good, mad.T.missed, mad.T.stray, mad.T.best]));
});
test('the target is in parts of a hundred: every note asked for, one let by loses it; a low target is easily met', async () => {
  const strict = await play(world({ 'game.target': 100 }), drummerBot({ miss: 0.04 })); assert.equal(strict.status, 'lost'); assert.equal(strict.hud.taps.need, 100);
  const easy = await play(world({ 'game.target': 30 }), drummerBot({ miss: 0.5, seed: 3 })); assert.equal(easy.status, 'won', easy.reason);
});
test('where the sound comes late, the notes are due that much later: hands that go by what they hear are right on, and hands that go by the clock are not', async () => {
  const late = 0.1, by = (shift) => { const b = drummerBot({ miss: 0, loose: 0.01 }); return (G) => { const T = G.taps, was = T.delay; T.delay = was + shift; const o = b(G); T.delay = was; return o; }; };
  const heard = await play(world(), by(0), { delay: late }); assert.equal(heard.T.good + heard.T.missed, 0, 'pressed when it is heard');
  const clock = await play(world(), by(-late), { delay: late }); assert.ok(clock.T.on < clock.T.chart.notes.length * 0.1, `pressed a tenth of a second before it is heard: ${clock.T.on} right on, ${clock.T.good} good`);
});
test('if the music is only heard after the game has begun, the chart begins again with it', async () => {
  let heard = null; const r = await play(world(), drummerBot({ miss: 0 }), { before: (G) => { const counted = G.beat; G.beat = () => { const c = counted(); if (G.time < 6) return c; heard ??= c.beat; return { ...c, beat: c.beat - heard, counted: false }; }; } });
  assert.equal(r.status, 'won', r.reason); assert.equal(r.T.missed, 0, 'nothing of the first six seconds is held against anybody'); assert.ok(r.time > 76, `six seconds more: ${r.time}`);
});
test('whoever plays is the drummer: the music is played without the part that is tapped, and each note struck is told with its key, to be sounded; where the sound comes late, or both are asked for, the part plays as written', async () => {
  const doc = world(), run = await playHeadless(doc, manifest, { seconds: 0 }), G = run.G, T = G.taps, hands = drummerBot({ miss: 0 }); const b = T.backing(doc.score); assert.equal(T.yours(), true); assert.equal(b.parts[T.chart.part].gain, 0); assert.equal(doc.score.parts[T.chart.part].gain, 1, 'the world\u2019s own score is as it was'); assert.deepEqual(b.parts.map((p) => p.notes.length), doc.score.parts.map((p) => p.notes.length));
  while (G.status === 'playing' && T.on < 6) run.step(hands(G, G.time)); const taps = G.events.filter((e) => e.type === 'tap'); assert.ok(taps.length >= 6 && taps.every((e) => e.mine === true && e.voice === 'drums' && (e.key === 45 || e.key === 76) && e.lane === (e.key === 45 ? 0 : 1)), JSON.stringify(taps.slice(0, 2)));
  T.delay = 0.12; assert.equal(T.yours(), false); assert.equal(T.backing(doc.score), doc.score); run.free?.();
  const both = world({}, (d) => [{ op: 'set', id: d.order.find((i) => d.entities[i].c?.taps), path: 'c.taps.heard', value: 'both' }]), r2 = await playHeadless(both, manifest, { seconds: 0 }); assert.equal(r2.G.taps.yours(), false); assert.equal(r2.G.taps.backing(both.score), both.score); r2.free?.();
});
test('the card says what the two buttons are, for keys, thumbs and a controller; and there is no stick to speak of', () => {
  const doc = world(); assert.equal(controlsText(doc, 'keys'), 'Space to strike the low notes as they reach the ring. Shift to strike the high ones.'); assert.equal(controlsText(doc, 'touch'), 'The pad on the right to strike the low notes as they reach the ring. The pad on the left to strike the high ones.');
  assert.equal(controlsText(doc, 'pad'), 'A to strike the low notes as they reach the ring. B to strike the high ones.');
});
test('a world whose goal is a song but which has no score is a place to stand in: nothing to strike, nothing lost', async () => {
  const doc = world({ 'sound.music': 'calm' }), run = await playHeadless(doc, manifest, { seconds: 3 }); assert.equal(run.G.taps, null); assert.equal(run.status, 'playing'); run.free?.();
});
test('a part may stand empty in a world, as one that is being written does; a song whose part to tap is empty is a place to stand in too, and the rest of the music is as it was', async () => {
  const doc = world({}, (d) => [{ op: 'set', id: 'world', path: 'score', value: { ...d.score, parts: d.score.parts.map((p) => (p.name === 'Drum' ? { ...p, notes: [] } : p)) } }]);
  assert.deepEqual(doc.score.parts.map((p) => p.name), festivalScore().parts.map((p) => p.name)); assert.equal(doc.score.parts.find((p) => p.name === 'Drum').notes.length, 0); assert.equal(chartOf(doc.score, { part: 'Drum' }), null, 'no chart of a part with no note');
  const run = await playHeadless(doc, manifest, { seconds: 3 }); assert.equal(run.G.taps, null); assert.equal(run.status, 'playing'); assert.ok(run.G.hud()); run.free?.();
  assert.deepEqual(checkScore({ ...doc.score, parts: doc.score.parts.map((p) => ({ ...p, notes: [] })) }).problems, ['there is not a note in it']);
});

for (const [name, fn] of tests) { try { await fn(); passed++; console.log(`ok   ${name}`); } catch (err) { console.log(`FAIL ${name}\n     ${err.stack.split('\n').slice(0, 8).join('\n     ')}`); } }
console.log(`${passed} of ${tests.length} passed`); process.exit(passed === tests.length ? 0 : 1);

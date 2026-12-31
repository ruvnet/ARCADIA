// Rules, played with no screen: a Timer that does something after a while (once, again and again, or only once it is set going)
// and a Counter that does something at its count. Both do what one thing can do to another (components.js: DOES), or say a
// word, or end the game.
//   node tests/rules.test.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { catalog, newWorld, createStore } from '../engine/world.js';
import { playHeadless } from '../engine/play/headless.js';
import { checkGame } from '../engine/play/check.js';
import { COMPONENTS, DOES, RULE_DOES, setsOff } from '../engine/play/components.js';

const manifest = JSON.parse(fs.readFileSync(new URL('../assets/manifest.json', import.meta.url), 'utf8')), cat = catalog(manifest);
let passed = 0; const tests = [];
const test = (name, fn) => tests.push([name, fn]);
const world = (things, settings = {}) => { const s = createStore(newWorld('test'), cat); s.apply([...Object.entries(settings).map(([k, v]) => ({ op: 'set', id: 'world', path: 'settings.' + k, value: v })), ...things.map((entity) => ({ op: 'add', entity }))]); return s.doc; };
const play = (doc, o) => playHeadless(doc, manifest, o);
const idOf = (doc, name) => doc.order.find((id) => doc.entities[id].name === name);
const hero = (o = {}) => ({ kind: 'figure:wayfarer', name: 'Hero', pos: [0, 0, 0], ...o });
const wall = (name, z, o = {}) => ({ kind: 'shape:box', name, pos: [0, 0, z], body: 'fixed', p: { size: [4, 2.5, 0.2] }, ...o });
const post = (name, c, o = {}) => ({ kind: 'shape:cylinder', name, pos: [6, 0, 6], body: 'none', p: { radius: 0.2, height: 1 }, c, ...o });      // something off to one side to hang a rule on
const plate = (name, z, trigger, o = {}) => ({ kind: 'shape:cylinder', name, pos: [0, 0, z], body: 'none', p: { radius: 0.5, height: 0.06 }, c: { trigger: { reach: 1, who: 'player', once: true, ...trigger } }, ...o });
const of = (run, type) => run.events.filter((e) => e.type === type);
const FWD = { move: [0, 1] };       // with the camera at yaw 0, forward on the stick is towards -z
const zOf = (run) => run.G.at(run.G.player)[2];
const near = (a, b, tol = 0.06) => Math.abs(a - b) <= tol;

test('a Timer and a Counter are behaviours, and each can say, take away, bring, set going, win or lose', () => {
  assert.deepEqual(RULE_DOES, ['says', ...DOES, 'wins the game', 'loses the game']);
  for (const name of ['timer', 'counter']) { assert.ok(COMPONENTS[name], name); assert.deepEqual(COMPONENTS[name].params.does.options, RULE_DOES); assert.equal(COMPONENTS[name].params.does.d, 'says'); assert.ok(COMPONENTS[name].note.length > 60); }
  assert.equal(COMPONENTS.timer.params.after.d, 10); assert.equal(COMPONENTS.timer.params.every.d, 0); assert.equal(COMPONENTS.timer.params.waits.d, false); assert.equal(COMPONENTS.counter.params.count.d, 3); assert.equal(COMPONENTS.counter.params.again.d, false);
  assert.deepEqual(setsOff({ timer: { does: 'brings', thing: 'Wave' }, counter: { does: 'says', thing: 'x' } }), [{ comp: 'timer', label: 'Timer', does: 'brings', thing: 'Wave' }]);
});

test('a timer says its word when its time comes, once', async () => {
  const doc = world([hero(), post('Bell', { timer: { after: 1.5, does: 'says', text: 'The bell rings.' } })]), run = await play(doc, { seconds: 5 });
  const rang = of(run, 'timer'), said = of(run, 'say');
  assert.equal(rang.length, 1); assert.ok(near(rang[0].t, 1.5), 'at ' + rang[0].t); assert.equal(rang[0].id, idOf(doc, 'Bell')); assert.equal(rang[0].n, 1);
  assert.equal(said.length, 1); assert.equal(said[0].text, 'The bell rings.'); assert.ok(run.events.indexOf(rang[0]) < run.events.indexOf(said[0]));
});

test('a timer set to go again does so every so often, and stops at its times', async () => {
  const forever = await play(world([hero(), post('Drum', { timer: { after: 1, every: 0.5, does: 'says', text: 'Boom.' } })]), { seconds: 3.3 });
  assert.deepEqual(of(forever, 'timer').map((e) => +e.t.toFixed(1)), [1, 1.5, 2, 2.5, 3]);
  const thrice = await play(world([hero(), post('Drum', { timer: { after: 1, every: 0.5, times: 3, does: 'says', text: 'Boom.' } })]), { seconds: 5 });
  assert.deepEqual(of(thrice, 'timer').map((e) => [+e.t.toFixed(1), e.n]), [[1, 1], [1.5, 2], [2, 3]]);
});

test('a timer takes a wall away, and the way is open from then on', async () => {
  const doc = world([hero(), wall('Wall', -4), post('Clock', { timer: { after: 2, does: 'takes away', thing: 'Wall', text: 'The wall is gone.' } })]);
  const early = await play(doc, { seconds: 1.8, input: () => FWD }); assert.ok(zOf(early) > -3.9, 'held at the wall until its time: ' + zOf(early));
  const run = await play(doc, { seconds: 4, input: () => FWD }); assert.ok(zOf(run) < -6, 'through, once the timer had taken it away: ' + zOf(run));
  assert.equal(of(run, 'away')[0].by, idOf(doc, 'Clock')); assert.ok(of(run, 'say').some((e) => e.text === 'The wall is gone.'));
});

test('a timer brings what was hidden: a wave, every one of that name', async () => {
  const foe = (x) => ({ kind: 'hamlet:knot', name: 'Wave', pos: [x, 0, -8], hidden: true, c: { health: { hp: 1, counts: true } } });
  const doc = world([hero(), foe(-2), foe(0), foe(2), post('Horn', { timer: { after: 1, does: 'brings', thing: 'Wave', text: 'They come.' } })], { 'game.goal': 'clear' });
  const run = await play(doc, { seconds: 2 }), waves = [...run.G.things.values()].filter((T) => T.e.name === 'Wave');
  assert.equal(waves.length, 3, 'what a timer brings is in the game'); assert.ok(waves.every((T) => !T.gone)); assert.equal(of(run, 'bring').length, 3); assert.ok(of(run, 'bring').every((e) => near(e.t, 1)));
  assert.equal(run.G.left, 3, 'and still to be cleared'); assert.equal(run.G.status, 'playing');
  const before = await play(doc, { seconds: 0.5 }); assert.ok([...before.G.things.values()].filter((T) => T.e.name === 'Wave').every((T) => T.gone && T.why === 'waits'));
});

test('a timer can end the game either way, with its text as the reason', async () => {
  const won = await play(world([hero(), post('Dawn', { timer: { after: 1, does: 'wins the game', text: 'Dawn came.' } })]), { seconds: 3 });
  assert.equal(won.G.status, 'won'); assert.equal(won.G.reason, 'Dawn came.'); assert.ok(near(of(won, 'win')[0].t, 1));
  const lost = await play(world([hero(), post('Tide', { timer: { after: 1, does: 'loses the game', text: 'The tide came in.' } })]), { seconds: 3 });
  assert.equal(lost.G.status, 'lost'); assert.equal(lost.G.reason, 'The tide came in.');
});

test('a timer that waits does not start its clock until something sets it going', async () => {
  const things = [hero(), plate('Plate', -3, { action: 'sets going', thing: 'Fuse' }), wall('Wall', -9), post('Fuse', { timer: { after: 1, waits: true, does: 'takes away', thing: 'Wall' } })];
  const still = await play(world(things), { seconds: 4 }); assert.equal(of(still, 'timer').length, 0, 'nobody stepped on the plate: it never went off');
  const doc = world(things), run = await play(doc, { seconds: 4, input: () => FWD }), go = of(run, 'go').find((e) => e.id === idOf(doc, 'Fuse')), rang = of(run, 'timer')[0];
  assert.ok(go, 'the plate set the fuse going'); assert.ok(rang && near(rang.t - go.t, 1, 0.08), `it went off one second after it was lit: lit ${go.t}, off ${rang && rang.t}`); assert.ok(of(run, 'away').length === 1);
});

test('a counter counts each time it is set going and does its thing at its count: three plates, one gate', async () => {
  const things = [hero(), plate('First plate', -2, { action: 'sets going', thing: 'Tally' }), plate('Second plate', -4.5, { action: 'sets going', thing: 'Tally' }), plate('Third plate', -7, { action: 'sets going', thing: 'Tally' }),
    wall('Gate', -10), post('Tally', { counter: { count: 3, does: 'takes away', thing: 'Gate', text: 'All three are down: the gate opens.' } })];
  const doc = world(things), run = await play(doc, { seconds: 6, input: () => FWD }), counts = of(run, 'count');
  assert.deepEqual(counts.map((e) => [e.n, e.of]), [[1, 3], [2, 3], [3, 3]]); assert.equal(of(run, 'counted').length, 1); assert.equal(of(run, 'away').length, 1); assert.equal(of(run, 'away')[0].id, idOf(doc, 'Gate'));
  assert.ok(zOf(run) < -11, 'and the way is open: ' + zOf(run)); assert.ok(of(run, 'say').some((e) => e.text === 'All three are down: the gate opens.'));
  const two = await play(world(things.filter((e) => e.name !== 'Third plate')), { seconds: 6, input: () => FWD }); assert.equal(of(two, 'away').length, 0); assert.ok(zOf(two) > -9.9, 'two plates are not three: ' + zOf(two));
});

test('defeats can be counted: a counter set going by each foe that falls brings the last one', async () => {
  const foe = (name, z) => ({ kind: 'hamlet:knot', name, pos: [0, 0, z], c: { health: { hp: 1, then: 'sets going', thing: 'Toll' } } });
  const doc = world([hero(), foe('Thorn', -2.2), foe('Briar', -2.4), { kind: 'hamlet:knot', name: 'Root', pos: [0, 0, -12], hidden: true, c: { health: { hp: 1 } } }, post('Toll', { counter: { count: 2, does: 'brings', thing: 'Root' } })]);
  const run = await play(doc, { seconds: 4, input: (G, t) => ({ move: [0, t < 0.6 ? 1 : 0], a: t > 0.7 && Math.floor(t * 4) % 2 === 0 }) });
  assert.equal(of(run, 'defeat').length, 2, 'both fell'); assert.equal(of(run, 'count').length, 2); assert.equal(of(run, 'bring').length, 1); assert.equal(of(run, 'bring')[0].id, idOf(doc, 'Root'));
  assert.ok(!run.G.things.get(idOf(doc, 'Root')).gone);
});

test('a counter set to count again starts over at nought; one that is not stops at its count', async () => {
  const things = (again) => [hero(), post('Ticker', { timer: { after: 0.2, every: 0.2, does: 'sets going', thing: 'Tally' } }), post('Tally', { counter: { count: 2, again, does: 'says', text: 'Two.' } }, { pos: [8, 0, 8] })];
  const once = await play(world(things(false)), { seconds: 2.1 }); assert.equal(of(once, 'counted').length, 1); assert.equal(of(once, 'count').length, 2, 'it stops counting once it has done its thing');
  const again = await play(world(things(true)), { seconds: 2.1 }); assert.equal(of(again, 'counted').length, 5); assert.equal(of(again, 'count').length, 10);
});

test('what a rule shows on the HUD: a labelled timer says how long is left, a labelled counter how far it has got', async () => {
  const doc = world([hero(), post('Horn', { timer: { after: 75, does: 'says', text: 'x', label: 'Next wave' } }), post('Tally', { counter: { count: 3, does: 'says', text: 'x', label: 'Plates' } }, { pos: [8, 0, 8] }),
    post('Quiet', { timer: { after: 5, does: 'says', text: 'x' } }, { pos: [9, 0, 9] }), plate('Plate', -2, { action: 'sets going', thing: 'Tally' })]);
  const a = await play(doc, { seconds: 0.5 }); assert.deepEqual(a.G.hud().rules, [{ label: 'Next wave', text: '1:15' }, { label: 'Plates', text: '0 of 3' }]);
  const b = await play(doc, { seconds: 3, input: () => FWD }); assert.deepEqual(b.G.hud().rules, [{ label: 'Next wave', text: '1:12' }, { label: 'Plates', text: '1 of 3' }]);
  const none = await play(world([hero()]), { seconds: 0.2 }); assert.equal(none.G.hud().rules, null);
  const done = await play(world([hero(), post('Horn', { timer: { after: 0.5, does: 'says', text: 'x', label: 'Horn' } })]), { seconds: 1 }); assert.equal(done.G.hud().rules, null, 'a timer that has gone off for the last time is no longer shown');
});

test('a rule that goes again can name a different thing each time: one horn, three waves', async () => {
  const foe = (name, x) => ({ kind: 'hamlet:knot', name, pos: [x, 0, -8], hidden: true, c: { health: { hp: 1, counts: true } } });
  const things = [hero(), foe('Wave 1', -3), foe('Wave 2', 0), foe('Wave 2', 1.5), foe('Wave 3', 3), post('Horn', { timer: { after: 1, every: 1, times: 3, does: 'brings', thing: 'Wave {n}', text: 'Wave {n} of 3.', label: 'Next wave' } })];
  const doc = world(things, { 'game.goal': 'clear' }), run = await play(doc, { seconds: 4 });
  assert.deepEqual(of(run, 'bring').map((e) => [+e.t.toFixed(1), run.G.things.get(e.id).e.name]), [[1, 'Wave 1'], [2, 'Wave 2'], [2, 'Wave 2'], [3, 'Wave 3']]);
  assert.deepEqual(of(run, 'say').map((e) => e.text), ['Wave 1 of 3.', 'Wave 2 of 3.', 'Wave 3 of 3.']); assert.equal(run.G.left, 4, 'every wave is in the game from the start, and counts');
  const mid = await play(doc, { seconds: 1.4 }); assert.deepEqual(mid.G.hud().rules, [{ label: 'Next wave', text: '0:01' }]); assert.equal(run.G.hud().rules, null);
  assert.deepEqual(checkGame(doc), []);
  const texts = (t) => checkGame(world(t)).map((p) => p.text);
  assert.match(texts(things.filter((e) => e.name !== 'Wave 3'))[0], /"Horn": its Timer brings "Wave \{n\}", but nothing in the world is named "Wave 3"/);
  assert.match(texts(things.map((e) => (e.name === 'Wave 1' ? { ...e, hidden: false } : e)))[0], /but "Wave 1" is already there: hide it so that it waits to be brought/);
  assert.match(texts([hero(), foe('Wave 1', 0), post('Horn', { timer: { after: 1, does: 'brings', thing: 'Wave {n}' } })])[0], /\{n\} only counts in a rule that does its thing more than once/);
});

test('two rules that set each other off do not go round for ever', async () => {
  const doc = world([hero(), post('A', { counter: { count: 1, again: true, does: 'sets going', thing: 'B' } }), post('B', { counter: { count: 1, again: true, does: 'sets going', thing: 'A' } }, { pos: [8, 0, 8] }),
    post('Spark', { timer: { after: 0.3, does: 'sets going', thing: 'A' } }, { pos: [9, 0, 9] })]);
  const run = await play(doc, { seconds: 1 }); assert.ok(of(run, 'count').length >= 2 && of(run, 'count').length <= 12, `${of(run, 'count').length} counts`); assert.equal(run.G.status, 'playing');
});

test('a rule on something that has been taken away does nothing more', async () => {
  const doc = world([hero(), post('Drum', { timer: { after: 0.5, every: 0.5, does: 'says', text: 'Boom.' } }), post('Hush', { timer: { after: 1.2, does: 'takes away', thing: 'Drum' } }, { pos: [8, 0, 8] })]);
  const run = await play(doc, { seconds: 4 }); assert.deepEqual(of(run, 'timer').filter((e) => e.id === idOf(doc, 'Drum')).map((e) => +e.t.toFixed(1)), [0.5, 1]);
});

test('the checker says what cannot work: a rule with nothing to say, a counter nothing counts, a timer that waits for nothing, a name that answers to nothing', () => {
  const texts = (things) => checkGame(world(things)).map((p) => p.text);
  assert.deepEqual(texts([hero(), post('Bell', { timer: { after: 1, does: 'says', text: 'Ding.' } })]), []);
  assert.match(texts([hero(), post('Bell', { timer: { after: 1, does: 'says' } })])[0], /"Bell": its Timer says nothing yet/);
  assert.match(texts([hero(), post('Tally', { counter: { count: 2, does: 'says', text: 'Two.' } })])[0], /"Tally": nothing sets this Counter going/);
  assert.match(texts([hero(), post('Fuse', { timer: { after: 1, waits: true, does: 'says', text: 'Bang.' } })])[0], /"Fuse": its Timer waits, and nothing sets it going/);
  assert.match(texts([hero(), post('Horn', { timer: { after: 1, does: 'brings', thing: 'Wave' } })])[0], /"Horn": its Timer brings "Wave", but nothing in the world has that name/);
  assert.deepEqual(texts([hero(), plate('Plate', -2, { action: 'sets going', thing: 'Tally' }), post('Tally', { counter: { count: 1, does: 'says', text: 'One.' } })]), [], 'a plate may set a counter going');
  assert.deepEqual(texts([hero(), plate('Plate', -2, { action: 'sets going', thing: 'Fuse' }), post('Fuse', { timer: { after: 1, waits: true, does: 'says', text: 'Bang.' } })]), [], 'and a timer that waits');
  assert.match(texts([hero(), plate('Plate', -2, { action: 'sets going', thing: 'Bell' }), post('Bell', { timer: { after: 1, does: 'says', text: 'Ding.' } })])[0], /"Bell", which does not wait to be set going/);
});

for (const [name, fn] of tests) { try { await fn(); passed++; console.log('  ok ' + name); } catch (err) { console.log('  FAIL ' + name + '\n    ' + String(err.stack || err).split('\n').slice(0, 6).join('\n    ')); } }
console.log(`${passed} of ${tests.length} rule tests passed`); if (passed !== tests.length) process.exit(1);

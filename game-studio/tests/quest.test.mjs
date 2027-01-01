// Quests: steps written as text, taken in order, played with no screen.    node tests/quest.test.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { catalog, newWorld, createStore } from '../engine/world.js';
import { playHeadless } from '../engine/play/headless.js';
import { parseQuest, checkQuest } from '../engine/play/quest.js';
import { questerBot } from '../tools/playtest.mjs';

const manifest = JSON.parse(fs.readFileSync(new URL('../assets/manifest.json', import.meta.url), 'utf8')), cat = catalog(manifest);
let passed = 0; const tests = [], test = (name, fn) => tests.push([name, fn]);
const world = (things, settings = {}) => { const s = createStore(newWorld('test'), cat); s.apply([...Object.entries(settings).map(([k, v]) => ({ op: 'set', id: 'world', path: 'settings.' + k, value: v })), ...things.map((entity) => ({ op: 'add', entity }))]); return s.doc; };
const hero = (o = {}) => ({ kind: 'figure:wayfarer', pos: [0, 0, 0], c: { player: {}, walk: { pace: 5.2 }, health: { hp: 5 } }, ...o });
const QUEST = 'talk Elder | Speak with the elder\ncollect 2 | Find two coins\nclear | Break the thorn\nwait 1\nreach Stone | Go to the stone';
const things = () => [hero(), { kind: 'figure:villager', pos: [0, 0, -5], name: 'Elder', p: { role: 'elder' }, c: { talk: { says: 'Go on, then.', reach: 2.6 } } },
  { kind: 'item:coin', pos: [4, 0, -8] }, { kind: 'item:coin', pos: [7, 0, -8] }, { kind: 'hamlet:thorn', pos: [10, 0, -14], name: 'Thorn' }, { kind: 'plant:boulder', pos: [-6, 0, -22], name: 'Stone' }];

test('a quest is read from text: what each step needs, what the player is told', () => {
  const q = parseQuest(QUEST); assert.deepEqual(q.problems, []);
  assert.deepEqual(q.steps.map((s) => s.need), ['talk', 'collect', 'clear', 'wait', 'reach']); assert.equal(q.steps[0].name, 'Elder'); assert.equal(q.steps[1].n, 2); assert.equal(q.steps[0].text, 'Speak with the elder');
  assert.equal(q.steps[3].text, 'Wait', 'a step with nothing after the bar is given words of its own'); assert.deepEqual(parseQuest('talk A | one; reach B | two').steps.map((s) => s.name), ['A', 'B'], 'a semicolon parts steps as a new line does');
});

test('what cannot be read is said in a sentence, and left out', () => {
  const q = parseQuest('fly Home | Fly home\ncollect many\ntalk\nreach Gate | ok');
  assert.equal(q.steps.length, 1); assert.equal(q.problems.length, 3); assert.match(q.problems[0], /"fly" is not something a step can need/); assert.match(q.problems[1], /needs a number above zero/); assert.match(q.problems[2], /needs the name of a thing/);
});

test('held against a world: a name nothing has, and someone who cannot be spoken with, are both found', () => {
  const doc = world(things()), ents = doc.order.map((id) => doc.entities[id]);
  assert.deepEqual(checkQuest(QUEST, ents).problems, []);
  const bad = checkQuest('talk Stone | hm\nreach Nowhere | hm', ents).problems; assert.equal(bad.length, 2); assert.match(bad[0], /cannot be spoken with/); assert.match(bad[1], /nothing in the world is named "Nowhere"/);
  assert.match(checkQuest('', ents).problems[0], /no steps/);
});

test('the steps are taken in order and the last one wins; the HUD says what to do and how far there is to go', async () => {
  const doc = world(things(), { 'game.goal': 'quest', 'game.quest': QUEST, 'game.title': 'Errand' }); const seen = []; let far = null, near = null;
  const bot = questerBot(), run = await playHeadless(doc, manifest, { seconds: 90, input: (G, t) => { const h = G.hud(); if (h.quest && seen[seen.length - 1] !== h.quest.n) seen.push(h.quest.n); if (h.quest?.n === 5 && h.way != null) { far = far ?? h.way; near = h.way; } return bot(G, t); } });
  assert.equal(run.status, 'won', `${run.status} at ${run.time} s: ${run.reason}`); assert.equal(run.reason, 'The quest is done'); assert.deepEqual(seen, [1, 2, 3, 4, 5]);
  assert.ok(run.score >= 2, 'the coins were taken'); assert.ok(far > 8 && near < 4, `the way to the stone is counted down: ${far} to ${near}`);
  assert.equal(run.events.filter((e) => e.type === 'step').length, 5);
});

test('a word had before its step does not count, and neither does standing where a later step will send you', async () => {
  const doc = world([hero({ pos: [0, 0, -3.2] }), ...things().slice(1)], { 'game.goal': 'quest', 'game.quest': 'collect 1 | A coin first\ntalk Elder | Now speak' });
  const run = await playHeadless(doc, manifest, { seconds: 4, input: (G, t) => (t < 0.5 ? { press: 'a' } : {}) });      // speaks at once, standing by the elder, with no coin
  assert.equal(run.status, 'playing'); assert.equal(run.hud.quest.n, 1);
});

for (const [name, fn] of tests) { try { await fn(); passed++; console.log('  ok', name); } catch (err) { console.log('  FAIL', name, '\n   ', String(err.message || err).split('\n').slice(0, 6).join('\n    ')); } }
console.log(`${passed} of ${tests.length} quest tests passed`); process.exit(passed === tests.length ? 0 : 1);

// Fighting at a distance, played with no screen: bolts, who a bot goes for, the ring that closes, and walls raised in play.
//   node tests/arena.test.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { catalog, newWorld, createStore } from '../engine/world.js';
import { playHeadless } from '../engine/play/headless.js';

const manifest = JSON.parse(fs.readFileSync(new URL('../assets/manifest.json', import.meta.url), 'utf8')), cat = catalog(manifest);
let passed = 0; const tests = []; const test = (name, fn) => tests.push([name, fn]);
const world = (things, settings = {}) => { const s = createStore(newWorld('test'), cat); s.apply([...Object.entries({ 'ground.type': 'concrete', ...settings }).map(([k, v]) => ({ op: 'set', id: 'world', path: 'settings.' + k, value: v })), ...things.map((entity) => ({ op: 'add', entity }))]); return s.doc; };
const play = (doc, o) => playHeadless(doc, manifest, o);
const GUN = { damage: 1, every: 0.3, speed: 30, range: 30, spread: 0, aim: 0.7 };
// the player faces -z (rot 180), as someone who has just walked up the screen
const me = (o = {}) => ({ kind: 'figure:wayfarer', pos: [0, 0, 0], rot: [0, 180, 0], name: 'Me', ...o, c: { player: {}, walk: {}, health: { hp: 5 }, shoot: GUN, ...(o.c || {}) } });
const dummy = (x, z, o = {}) => ({ kind: 'figure:villager', pos: [x, 0, z], name: 'Dummy', ...o, c: { health: { hp: 3, counts: true }, ...(o.c || {}) } });
const fighter = (x, z, o = {}) => ({ kind: 'figure:villager', pos: [x, 0, z], name: 'Fighter', ...o, c: { walk: { pace: 4 }, health: { hp: 3, counts: true }, shoot: { ...GUN, every: 0.5 }, bot: { mode: 'chase', sight: 40, damage: 0, ...(o.bot || {}) }, ...(o.c || {}) } });
const count = (run, type, id) => run.events.filter((e) => e.type === type && (id == null || e.id === id)).length;
const HOLD = () => ({ a: true });

test('a bolt flies straight, is spent on the first thing it meets, and hurts what has health', async () => {
  const run = await play(world([me(), dummy(0, -12)], { 'game.goal': 'clear' }), { seconds: 6, input: HOLD });
  assert.equal(run.status, 'won', run.reason); assert.equal(count(run, 'hurt', 'e2'), 3); assert.equal(count(run, 'defeat', 'e2'), 1);
  const shots = run.events.filter((e) => e.type === 'shot'), first = run.events.find((e) => e.type === 'hurt');
  assert.ok(shots.length >= 3 && shots.length <= 5, `three hits, and at most the bolts already in the air when the last one landed: ${shots.length} shots`); assert.ok(Math.abs(shots[1].t - shots[0].t - 0.3) < 0.02, 'one every 0.3 s');
  assert.ok(first.t - shots[0].t > 0.3 && first.t - shots[0].t < 0.5, `a bolt takes its time to arrive: ${(first.t - shots[0].t).toFixed(2)} s over 12 m at 30 m/s`);
});

test('a wall between stops every bolt, and nothing behind it is hurt', async () => {
  const run = await play(world([me(), dummy(0, -12), { kind: 'build:wall', pos: [0, 0, -6], p: { size: [4, 2.4, 0.3] } }], { 'game.goal': 'clear' }), { seconds: 3, input: HOLD });
  assert.equal(run.status, 'playing'); assert.equal(count(run, 'hurt'), 0); assert.ok(count(run, 'shot') >= 8); assert.ok(count(run, 'thud') >= 7, 'each one ends on the wall');
});

test('whoever shoots turns to the nearest ahead and keeps facing them, whichever way they walk', async () => {
  // the dummy is off to one side; the player holds the button and walks straight up the screen, past it
  const run = await play(world([me(), dummy(5, -9, { c: { health: { hp: 6, counts: true } } })], { 'game.goal': 'clear' }), { seconds: 5, input: () => ({ a: true, move: [0, 0.6] }) });
  assert.equal(run.status, 'won', `${count(run, 'hurt')} hits`); const W = run.G.player.walker;
  assert.ok(W.z < -4, `it kept walking while it shot (z ${W.z.toFixed(1)})`); assert.equal(run.G.mark(), null, 'and lets go of a mark that is gone');
});

test('nobody ahead: it fires the way it faces, and the bolt dies at the end of its range', async () => {
  const run = await play(world([me({ c: { shoot: { ...GUN, range: 12 } } }), dummy(0, -20)]), { seconds: 2, input: HOLD });
  assert.ok(count(run, 'shot') >= 5); assert.equal(count(run, 'hurt'), 0, 'twenty metres is out of reach of twelve'); assert.ok(run.G.bolts.every((b) => b.pos[2] > -13.5), 'no bolt outlives its range');
});

test('a bot with a gun comes within range, keeps its distance, and fires only with a clear line', async () => {
  const open = await play(world([me({ c: { shoot: undefined, health: { hp: 50 } } }), fighter(0, -34)]), { seconds: 8 });
  const p = open.at('e2'), d = Math.hypot(p[0], p[2]);
  assert.ok(count(open, 'shot', 'e2') >= 6 && count(open, 'hurt', 'e1') >= 4, `${count(open, 'shot', 'e2')} shots, ${count(open, 'hurt', 'e1')} hits`); assert.ok(d > 9 && d < 22, `it stands off at ${d.toFixed(1)} m, not on top of the player`);
  const walled = await play(world([me({ c: { shoot: undefined, health: { hp: 50 } } }), fighter(0, -16, { c: { walk: undefined } }), { kind: 'build:wall', pos: [0, 0, -8], p: { size: [8, 3, 0.3] } }]), { seconds: 4 });
  assert.equal(count(walled, 'shot', 'e2'), 0, 'it does not shoot at a wall'); assert.equal(count(walled, 'hurt'), 0);
});

test('with foe "anyone", bots fight each other; with foe "player", they leave each other alone', async () => {
  const far = me({ pos: [0, 0, 80], c: { shoot: undefined } });
  const any = await play(world([far, fighter(-8, 0, { bot: { foe: 'anyone' } }), fighter(8, 0, { bot: { foe: 'anyone' }, c: { health: { hp: 8, counts: true } } })]), { seconds: 20 });
  assert.equal(count(any, 'defeat'), 1, 'one of the two is left'); assert.equal(count(any, 'defeat', 'e2'), 1, 'the one with fewer hearts'); assert.ok(count(any, 'hurt', 'e3') >= 1, 'who got some hits in first'); assert.equal(count(any, 'hurt', 'e1'), 0, 'the player, eighty metres off, is not in it');
  const only = await play(world([far, fighter(-8, 0), fighter(8, 0)]), { seconds: 6 });
  assert.equal(count(only, 'shot'), 0); assert.equal(count(only, 'hurt'), 0);
});

test('the ring closes on its middle and bites whoever is outside, once a second, until they come in or go down', async () => {
  const ring = { kind: 'item:flag', pos: [0, 0, 0], c: { zone: { radius: 10, to: 3, wait: 1, over: 4, hurt: 1 } } };
  const run = await play(world([me({ pos: [0, 0, 8], c: { shoot: undefined, health: { hp: 3 } } }), ring], { 'game.lives': 1 }), { seconds: 12 });
  const hurts = run.events.filter((e) => e.type === 'hurt' && e.id === 'e1').map((e) => e.t);
  assert.equal(run.status, 'lost', run.reason); assert.equal(hurts.length, 3); assert.ok(hurts[0] > 2.1 && hurts[0] < 3.2, `the ring passes eight metres at about 2.1 s; the first bite is at ${hurts[0]}`); assert.ok(Math.abs(hurts[1] - hurts[0] - 1) < 0.05);
  const safe = await play(world([me({ pos: [0, 0, 2], c: { shoot: undefined, health: { hp: 3 } } }), ring], { 'game.lives': 1 }), { seconds: 12 });
  assert.equal(safe.status, 'playing'); assert.equal(count(safe, 'hurt'), 0); const h = safe.hud.ring; assert.ok(Math.abs(h.r - 3) < 1e-6 && h.in === 0 && !h.closing && !h.out, JSON.stringify(h));
  const early = await play(world([me({ pos: [0, 0, 8], c: { shoot: undefined } }), ring]), { seconds: 0.5 }); assert.ok(early.hud.ring.r === 10 && Math.abs(early.hud.ring.in - 0.5) < 0.02 && !early.hud.ring.closing, JSON.stringify(early.hud.ring));
});

test('a bot outside the ring walks in before it does anything else', async () => {
  const ring = { kind: 'item:flag', pos: [0, 0, 0], c: { zone: { radius: 12, to: 4, wait: 0, over: 3, hurt: 1 } } };
  const run = await play(world([me({ pos: [0, 0, 1], c: { shoot: undefined, health: { hp: 99 } } }), ring, fighter(0, -30, { c: { health: { hp: 30, counts: true }, shoot: undefined }, bot: { mode: 'wander', range: 2 } })]), { seconds: 12 });
  const p = run.at('e3'); assert.ok(Math.hypot(p[0], p[2]) < 4.5, `it ended ${Math.hypot(p[0], p[2]).toFixed(1)} m from the middle of a four-metre ring`); assert.ok(count(run, 'hurt', 'e3') <= 9, 'and was bitten only on the way in');
});

test('a wall is raised a step ahead at a press, uses one up, and takes the bolts meant for whoever raised it', async () => {
  const things = [me({ c: { shoot: undefined, build: { walls: 2, width: 3, height: 2.2 } } }), fighter(0, -14, { c: { walk: undefined } })];
  const bare = await play(world(things), { seconds: 4 }); assert.ok(count(bare, 'hurt', 'e1') >= 3, 'with no wall the player is hit');
  const run = await play(world(things), { seconds: 4, input: (G, t) => ({ b: t < 0.05 }) });
  assert.equal(run.raised.length, 1); assert.equal(run.hud.walls, 1); assert.equal(run.hud.buttons.b, 'Wall'); const w = run.raised[0];
  assert.ok(Math.abs(w.pos[0]) < 0.01 && Math.abs(w.pos[2] + 1.7) < 0.01, `it stands 1.7 m ahead: ${w.pos}`); assert.equal(count(run, 'hurt', 'e1'), 0, 'and nothing gets through it'); assert.ok(count(run, 'shot', 'e2') <= 1, 'the bot does not go on wasting bolts on it');
  const out = await play(world(things), { seconds: 3, input: (G, t) => ({ b: Math.floor(t * 4) % 2 === 0 }) }); assert.equal(out.raised.length, 2, 'two walls, and no more'); assert.equal(out.hud.walls, 0); assert.equal(out.hud.buttons.b, null);
});

test('a fight is the same fight every time', async () => {
  const things = [me({ pos: [0, 0, 20] }), fighter(-10, 0, { bot: { foe: 'anyone' } }), fighter(10, 0, { bot: { foe: 'anyone' } }), fighter(0, -14, { bot: { foe: 'anyone' } }), { kind: 'item:flag', pos: [0, 0, 0], c: { zone: { radius: 40, to: 5, wait: 2, over: 10, hurt: 1 } } }];
  const input = (G, t) => ({ a: true, move: [Math.sin(t), 0.5] }), a = await play(world(things, { 'game.goal': 'clear', 'game.lives': 1 }), { seconds: 15, input }), b = await play(world(things, { 'game.goal': 'clear', 'game.lives': 1 }), { seconds: 15, input });
  assert.equal(JSON.stringify(a.events), JSON.stringify(b.events)); assert.ok(a.events.length > 20);
});

for (const [name, fn] of tests) { try { await fn(); passed++; console.log('  ok', name); } catch (err) { console.log('  FAIL', name, '\n   ', String(err.message || err).split('\n').slice(0, 6).join('\n    ')); } }
console.log(`${passed} of ${tests.length} arena tests passed`); process.exit(passed === tests.length ? 0 : 1);

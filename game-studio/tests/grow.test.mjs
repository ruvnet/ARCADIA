// A settlement played with no screen: the goal "grow" runs the settlement's rules (play/settle.js) inside a game, and a building
// asked for in play is raised in the world.    node tests/grow.test.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { catalog, createStore, repair } from '../engine/world.js';
import { playHeadless } from '../engine/play/headless.js';
import { template } from '../games/index.js';
import { settlerBot } from '../tools/playtest.mjs';

const manifest = JSON.parse(fs.readFileSync(new URL('../assets/manifest.json', import.meta.url), 'utf8')), cat = catalog(manifest);
let passed = 0; const tests = []; const test = (name, fn) => tests.push([name, fn]);
const valley = (settings = {}) => { const s = createStore(template('settle').make(cat), cat); const ops = Object.entries(settings).map(([k, v]) => ({ op: 'set', id: 'world', path: 'settings.' + k, value: v })); if (ops.length) s.apply(ops); return s.doc; };
const play = (doc, o) => playHeadless(doc, manifest, o);
// do one thing at the first step, then nothing
const once = (fn) => { let done = false; return (G) => { if (!done) { done = true; fn(G); } return {}; }; };

test('the goal "grow" starts a settlement from the buildings that stand there and the settings of the game', async () => {
  const run = await play(valley(), { seconds: 0.1 }), t = run.hud.town;
  assert.equal(run.hud.goal, 'grow'); assert.equal(run.G.player, null, 'there is nobody to walk as'); assert.equal(t.stage, 'Hamlet'); assert.equal(t.people, 4); assert.equal(t.homes, 4); assert.equal(t.jobs, 2); assert.equal(t.buildings, 2, 'the first house and the first field count; the bell house and the tree do not');
  assert.ok(Math.abs(t.wood - 40) < 1e-9 && t.stone === 0 && Math.abs(t.food - 30) < 0.1, JSON.stringify(t)); assert.deepEqual(t.next.people, [4, 10]);
  const menu = run.hud.menu; assert.equal(menu.length, 10); assert.ok(menu.find((m) => m.kind === 'hamlet:house').can && menu.find((m) => m.kind === 'hamlet:house').cost === 'wood 12'); const mill = menu.find((m) => m.kind === 'hamlet:mill'); assert.ok(!mill.can && /stone/.test(mill.why), mill.why);
  const rich = await play(valley({ 'game.wood': 200, 'game.stone': 90, 'game.people': 9, 'game.food': 55 }), { seconds: 0.1 }); assert.ok(rich.hud.town.people === 9 && rich.hud.town.wood === 60 && rich.hud.town.stone === 60, 'what it starts with is the world\u2019s to set, up to what there is room to keep: ' + JSON.stringify([rich.hud.town.people, rich.hud.town.wood, rich.hud.town.stone]));
});

test('a building asked for is paid for, stands in the world as a solid thing, and counts', async () => {
  let said = null;
  const run = await play(valley(), { seconds: 1, input: once((G) => { said = [G.build('hamlet:house', -20, 6, 1.2), G.build('hamlet:workshop', 22, -4)]; }) });
  assert.deepEqual(said, [true, true]); assert.equal(run.built.length, 2); assert.equal(run.hud.town.buildings, 4); assert.equal(run.hud.town.homes, 8); assert.ok(Math.abs(run.hud.town.wood - 18) < 0.6, `40 less 12 and 10, and a second of cutting: ${run.hud.town.wood}`);
  const b = run.built[0]; assert.equal(b.kind, 'hamlet:house'); assert.ok(Math.abs(b.pos[1] - run.G.terrain.heightAt(-20, 6)) < 1e-6, 'it stands on the ground where it was asked for'); assert.equal(b.yaw, 1.2);
  const hit = run.P.ray([-20, b.pos[1] + 30, 6], [0, -1, 0], 60); assert.ok(hit && hit.owner && hit.owner.built && hit.dist < 29.5, 'a ray from above meets its roof');
  assert.equal(run.events.filter((e) => e.type === 'build').length, 2);
});

test('why not is said: no wood, too close, too far, in the water', async () => {
  const out = {};
  const run = await play(valley(), { seconds: 0.5, input: once((G) => { const T = G.terrain; let wet = null; for (let x = -170; x < 170 && !wet; x += 3) for (let z = -170; z < 170; z += 3) if (T.heightAt(x, z) < T.water - 0.4) { wet = [x, z]; break; }
    out.wet = wet; out.close = G.build('hamlet:house', -9, 4); out.far = G.build('hamlet:house', -9, 120); out.water = wet ? G.build('hamlet:house', wet[0], wet[1]) : 'no water found'; out.poor = G.build('hamlet:shrine', 30, 30); out.what = G.build('item:coin', 30, 30); out.said = G.said && G.said.text; }) });
  assert.match(out.close, /^Too close to the house/); assert.match(out.far, /^Too far/); assert.ok(out.wet, 'the valley has a river'); assert.match(out.water, /^(Nothing can be built there|Too far)/); assert.match(out.poor, /^Not enough wood: it costs 60 and there is 40/); assert.match(out.what, /not something a settlement builds/);
  assert.equal(out.said, out.what, 'and the last reason is on the screen'); assert.equal(run.built.length, 0); assert.equal(run.hud.town.buildings, 2); assert.ok(Math.abs(run.hud.town.wood - 40) < 1e-9, 'nothing was paid for');
});

test('housed and fed, people come; the first stage is passed and said', async () => {
  const run = await play(valley(), { seconds: 75, input: once((G) => { G.build('hamlet:house', -20, 6); G.build('hamlet:field', 24, 10); G.build('hamlet:house', -18, -8); }) });
  const arrive = run.events.filter((e) => e.type === 'arrive'), stage = run.events.find((e) => e.type === 'stage');
  assert.ok(arrive.length >= 6 && Math.abs(arrive[1].t - arrive[0].t - 7) < 0.1, `${arrive.length} came, one every seven seconds`); assert.ok(stage && stage.name === 'Village' && stage.t < 60, JSON.stringify(stage)); assert.equal(run.hud.town.stage, 'Village'); assert.match(run.events.filter((e) => e.type === 'say').pop().text, /^Village\. Reach eighteen people and build a mill\.$/);
  assert.equal(run.status, 'playing');
});

test('with nothing to eat, people leave, until there are as many as the fields feed', async () => {
  const run = await play(valley({ 'game.food': 0, 'game.people': 12 }), { seconds: 40 });
  assert.equal(run.events.filter((e) => e.type === 'leave').length, 2); assert.equal(run.hud.town.people, 10, 'two go, and ten stay: that is how many one field feeds');
});

test('built up in order, the valley has its town: the game is won, and the same way every time', async () => {
  const a = await play(valley(), { seconds: 480, input: settlerBot() }), b = await play(valley(), { seconds: 480, input: settlerBot() });
  assert.equal(a.status, 'won', `${a.hud.town.stage}, ${a.hud.town.people} people at ${a.time} s`); assert.equal(a.reason, 'The valley has its town'); assert.ok(a.time > 120 && a.time < 420, `in ${a.time} s`); assert.ok(a.hud.town.people >= 28 && a.built.length >= 10);
  assert.equal(a.time, b.time); assert.equal(JSON.stringify(a.built.map((x) => [x.kind, x.pos])), JSON.stringify(b.built.map((x) => [x.kind, x.pos])));
});

test('the template is a clean document, and a settlement is not confused by a world with no settlement in it', async () => {
  const doc = valley(), r = repair(JSON.parse(JSON.stringify(doc)), cat); assert.deepEqual(r.problems, []);
  const yard = await play(template('yard').make(cat), { seconds: 0.2, input: once((G) => { yard0 = G.build('hamlet:house', 0, 0); }) }); assert.equal(yard.hud.town, null); assert.equal(yard.hud.menu, null); assert.match(yard0, /Nothing is being built here/);
});
let yard0 = null;

for (const [name, fn] of tests) { try { await fn(); passed++; console.log('  ok', name); } catch (err) { console.log('  FAIL', name, '\n   ', String(err.message || err).split('\n').slice(0, 6).join('\n    ')); } }
console.log(`${passed} of ${tests.length} settlement-in-play tests passed`); process.exit(passed === tests.length ? 0 : 1);

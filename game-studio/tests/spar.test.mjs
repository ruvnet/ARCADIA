// Fights with sticks that can be read: a blow is seen coming, and is turned, stepped out of, or stopped.    node tests/spar.test.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { catalog, newWorld, createStore, repair } from '../engine/world.js';
import { playHeadless } from '../engine/play/headless.js';
import { checkGame } from '../engine/play/check.js';

const manifest = JSON.parse(fs.readFileSync(new URL('../assets/manifest.json', import.meta.url), 'utf8')), cat = catalog(manifest); let passed = 0; const tests = [], test = (name, fn) => tests.push([name, fn]);
const world = (change = () => {}) => { const s = createStore(newWorld('Yard'), cat), add = (kind, x, z, o = {}) => ({ op: 'add', entity: { kind, pos: [x, 0, z], ...o } }), foe = (name, x, z, o = {}) => add('figure:villager', x, z, { name, c: { walk: { pace: 3 }, health: { hp: 9 }, bot: { mode: 'guard', sight: 12, damage: 2, every: 1 }, spar: { wind: 0.6, guard: 0 }, ...o } });
  const ops = [{ op: 'set', id: 'world', path: 'settings.ground.size', value: 80 }, foe('One', 0, -3), add('figure:wayfarer', 0, 0, { name: 'You', rot: [0, 180, 0], c: { player: {}, walk: { pace: 5.2 }, health: { hp: 10 }, spar: { text: 'Stand, step, or strike.' }, bell: { reach: 6, every: 1 } } })]; change(ops, foe); s.apply(ops); return s.doc; };
const start = async (doc) => { const heard = [], run = await playHeadless(doc, manifest, { seconds: 0.02, past: true, host: { fx: (name, T, data) => heard.push({ name, T: T?.e?.name, data }) } }), G = run.G, T = (n) => [...G.things.values()].find((q) => q.e.name === n); return { run, G, T, heard, you: T('You'), one: T('One'), on: (n, f = () => ({ move: [0, 0] })) => { for (let i = 0; i < n * 60; i++) run.step(f(i)); }, till: (f, inp = () => ({ move: [0, 0] }), most = 8) => { let i = 0; while (i++ < most * 60) { if (f()) return i / 60; run.step(inp(i)); } return null; } }; };

test('a blow is seen coming, for as long as it says, and whoever stands turns it', async () => {
  const doc = world(); assert.deepEqual(checkGame(doc), []); assert.deepEqual(repair(JSON.parse(JSON.stringify(doc)), cat).problems, []); const w = await start(doc), { G, you, one } = w; assert.ok(w.till(() => one.spar.wind > 0) != null, 'they come and draw back'); assert.equal(G.said.text, 'Stand, step, or strike.', 'it is said once how it is done'); assert.equal(G.spar.danger(), one); assert.equal(G.hud().buttons.b, 'Step aside'); assert.equal(G.hud().foe.name, 'One');
  const t = w.till(() => !(one.spar.wind > 0)); assert.ok(Math.abs(t - 0.6) < 0.08, `it takes ${t} s`); w.on(0.1); assert.equal(you.hp, 10, 'the staff has turned it'); assert.ok(w.heard.some((e) => e.name === 'block' && e.T === 'You')); assert.ok(one.spar.stagger > 0, 'and it throws them back a little'); w.run.free();
});
test('whoever is busy with something else is hit', async () => { const w = await start(world()), { you, one } = w; w.till(() => one.spar.wind > 0); w.till(() => you.hp < 10, () => ({ move: [0, 0.6], camYaw: 0 }), 3); assert.equal(you.hp, 8, 'walking into it is no guard'); w.run.free(); });
test('the second button steps out of the way while a blow is coming, and rings the bell at all other times', async () => {
  const w = await start(world()), { G, you, one } = w; w.till(() => one.spar.wind > 0 && one.spar.wind < 0.3); const x = you.walker.x, z = you.walker.z; w.run.step({ move: [0, 0], b: true }); assert.ok(you.spar.aside > 0); assert.ok(!w.heard.some((e) => e.name === 'bell'), 'the bell is silent'); w.on(0.4); assert.ok(Math.hypot(you.walker.x - x, you.walker.z - z) > 1.2, 'a good step'); assert.equal(you.hp, 10); assert.ok(w.heard.some((e) => e.name === 'miss')); assert.ok(!w.heard.some((e) => e.name === 'block'));
  w.till(() => !G.spar.danger()); w.run.step({ move: [0, 0] }); w.run.step({ move: [0, 0], b: true }); assert.ok(w.heard.some((e) => e.name === 'bell'), 'with no blow coming it rings'); w.run.free();
});
test('a blow that lands on somebody who is drawing back stops theirs, and they stagger', async () => {
  const w = await start(world()), { G, you, one } = w; w.till(() => one.spar.wind > 0); G.press('a'); const t = w.till(() => one.spar.stagger > 0, undefined, 1); assert.ok(t != null, 'staggered'); assert.equal(one.spar.wind, 0); assert.equal(one.hp, 8); w.on(0.7); assert.equal(you.hp, 10, 'nothing came of it'); assert.ok(w.heard.some((e) => e.name === 'stagger' && e.T === 'One')); w.run.free();
});
test('some turn a blow of yours aside; three that land in a row stagger anybody', async () => {
  const g = await start(world((ops) => { ops[1].entity.c.spar.guard = 1; ops[1].entity.c.bot.damage = 1; })); g.till(() => Math.hypot(g.one.walker.x - g.you.walker.x, g.one.walker.z - g.you.walker.z) < 1.8 && !G0(g).spar.busy(g.one)); g.G.press('a'); g.on(0.3); assert.ok(g.heard.some((e) => e.name === 'block' && e.T === 'One') || g.one.hp < 9, 'met'); g.run.free();
  const w = await start(world((ops) => { ops[1].entity.c.bot.every = 30; ops[1].entity.c.bot.damage = 0; ops[1].entity.c.health.hp = 40; })); w.till(() => Math.hypot(w.one.walker.x - w.you.walker.x, w.one.walker.z - w.you.walker.z) < 1.7); let n = 0; w.till(() => w.one.spar.stagger > 0.9, () => { if (n++ % 6 === 0) w.G.press('a'); return { move: [0, 0.2] }; }, 4); assert.ok(w.heard.some((e) => e.name === 'stagger'), 'off their feet'); w.run.free();
});
const G0 = (w) => w.G;
test('two of them never strike in one moment', async () => { const w = await start(world((ops, foe) => { ops.splice(2, 0, foe('Two', 2, -2.4), foe('Three', -2, -2.4)); })); const at = []; w.on(9, () => { for (const e of w.heard.splice(0)) if (e.name === 'wind') at.push(w.G.time); return { move: [0, 0] }; }); assert.ok(at.length > 5, `${at.length} blows`); for (let i = 1; i < at.length; i++) assert.ok(at[i] - at[i - 1] > 0.8, `${(at[i] - at[i - 1]).toFixed(2)} s apart`); w.run.free(); });
test('where nobody fights like this a blow lands as it always did', async () => { const w = await start(world((ops) => { for (const o of ops) if (o.entity) delete o.entity.c.spar; })); assert.equal(w.G.spar, null); w.till(() => w.you.hp < 10); assert.equal(w.you.hp, 8); assert.ok(!w.heard.some((e) => e.name === 'wind')); w.run.free(); });

for (const [name, fn] of tests) { const t0 = performance.now(); try { await fn(); passed++; console.log('  ok', name, `(${Math.round(performance.now() - t0)} ms)`); } catch (err) { console.log('  FAIL', name, '\n   ', String(err.stack || err).split('\n').slice(0, 7).join('\n    ')); } }
console.log(`${passed} of ${tests.length} tests of fights with sticks passed`); process.exit(passed === tests.length ? 0 : 1);

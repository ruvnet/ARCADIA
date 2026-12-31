// One thing setting off another, played with no screen: a plate that opens a wall, a thing that waits to be brought, a door that
// slides when it is set going, a key and the gate that needs it, and what a defeat, a pickup or a word can set off.
//   node tests/setoff.test.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { catalog, newWorld, createStore } from '../engine/world.js';
import { playHeadless } from '../engine/play/headless.js';
import { parseQuest, checkQuest } from '../engine/play/quest.js';
import { checkGame } from '../engine/play/check.js';
import { COMPONENTS, DOES, setsOff } from '../engine/play/components.js';

const manifest = JSON.parse(fs.readFileSync(new URL('../assets/manifest.json', import.meta.url), 'utf8')), cat = catalog(manifest);
let passed = 0; const tests = [];
const test = (name, fn) => tests.push([name, fn]);
const world = (things, settings = {}) => { const s = createStore(newWorld('test'), cat); s.apply([...Object.entries(settings).map(([k, v]) => ({ op: 'set', id: 'world', path: 'settings.' + k, value: v })), ...things.map((entity) => ({ op: 'add', entity }))]); return s.doc; };
const play = (doc, o) => playHeadless(doc, manifest, o);
const idOf = (doc, name) => doc.order.find((id) => doc.entities[id].name === name);
const hero = (o = {}) => ({ kind: 'figure:wayfarer', name: 'Hero', pos: [0, 0, 0], ...o });
const wall = (name, z, o = {}) => ({ kind: 'shape:box', name, pos: [0, 0, z], body: 'fixed', p: { size: [4, 2.5, 0.2] }, ...o });      // across the way: nobody walks through it
const plate = (z, trigger, o = {}) => ({ kind: 'shape:cylinder', name: 'Plate', pos: [0, 0, z], body: 'none', p: { radius: 0.5, height: 0.06 }, c: { trigger: { reach: 1, ...trigger } }, ...o });
const key = (z, o = {}) => ({ kind: 'item:star', name: 'Key', pos: [0, 0, z], c: { pickup: { give: 'nothing' }, spin: {} }, ...o });
const types = (run) => run.events.map((e) => e.type);
const FWD = { move: [0, 1] };       // with the camera at yaw 0, forward on the stick is towards -z
const zOf = (run) => run.G.at(run.G.player)[2];

test('the three things that can be done are offered wherever one thing sets off another', () => {
  assert.deepEqual(DOES, ['takes away', 'brings', 'sets going']);
  for (const d of DOES) { assert.ok(COMPONENTS.trigger.params.action.options.includes(d)); assert.ok(COMPONENTS.pickup.params.then.options.includes(d)); assert.ok(COMPONENTS.health.params.then.options.includes(d)); assert.ok(COMPONENTS.talk.params.does.options.includes(d)); }
  assert.equal(COMPONENTS.pickup.params.then.d, 'nothing'); assert.equal(COMPONENTS.health.params.then.d, 'nothing'); assert.equal(COMPONENTS.mover.params.waits.d, false); assert.equal(COMPONENTS.mover.params.once.d, false);
  assert.deepEqual(setsOff({ trigger: { action: 'brings', thing: ' Bridge ' }, pickup: { then: 'nothing', thing: 'x' }, talk: { does: 'heals' } }), [{ comp: 'trigger', label: 'Trigger', does: 'brings', thing: 'Bridge' }]);
});

test('a wall stops the walker; a plate that takes the wall away lets them through', async () => {
  const shut = await play(world([hero(), plate(-3, { action: 'say', text: 'Nothing happens.' }), wall('Wall', -6)]), { seconds: 3, input: () => FWD });
  assert.ok(zOf(shut) > -5.9 && zOf(shut) < -5.2, 'held at the wall: ' + zOf(shut));
  const doc = world([hero(), plate(-3, { action: 'takes away', thing: 'wall', text: 'The wall is gone.' }), wall('Wall', -6)]), run = await play(doc, { seconds: 3, input: () => FWD });      // (names are matched whatever their case)
  assert.ok(zOf(run) < -10, 'walked on through where the wall was: ' + zOf(run));
  const W = run.G.things.get(idOf(doc, 'Wall')), away = run.events.find((e) => e.type === 'away');
  assert.ok(W.gone); assert.equal(W.why, 'away'); assert.equal(away.id, idOf(doc, 'Wall')); assert.equal(away.by, idOf(doc, 'Plate'));
  assert.ok(types(run).indexOf('trigger') < types(run).indexOf('away')); assert.ok(run.events.some((e) => e.type === 'say' && e.text === 'The wall is gone.'), 'what the trigger has to say is said');
});

test('a hidden thing that nothing brings is in no game: not counted, not solid, not there', async () => {
  const doc = world([hero(), wall('Ghost wall', -4, { hidden: true }), { kind: 'hamlet:knot', name: 'Knot', pos: [8, 0, 0], hidden: true }, { kind: 'item:coin', name: 'Coin', pos: [0, 0, -2], hidden: true }], { 'game.goal': 'collect' });
  const run = await play(doc, { seconds: 2.5, input: () => FWD });
  assert.ok(zOf(run) < -10, 'nothing was in the way: ' + zOf(run)); assert.equal(run.G.things.has(idOf(doc, 'Ghost wall')), false); assert.equal(run.G.things.has(idOf(doc, 'Knot')), false);
  assert.equal(run.score, 0); assert.equal(run.hud.target, 0, 'a hidden coin is not part of what there is to collect');
});

test('a hidden thing that something brings waits: it is not there, then it is', async () => {
  const doc = world([hero(), plate(-3, { action: 'brings', thing: 'Bars' }), wall('Bars', -7, { hidden: true })]);
  let before = null; const run = await play(doc, { seconds: 3, input: (G, t) => { if (before == null && t > 0.2) { const B = G.things.get(idOf(doc, 'Bars')); before = { gone: B.gone, why: B.why, on: B.body.isEnabled() }; } return FWD; } });
  assert.deepEqual(before, { gone: true, why: 'waits', on: false }, 'until it is brought it is gone, and its body is out of the world');
  const B = run.G.things.get(idOf(doc, 'Bars')); assert.equal(B.gone, false); assert.ok(B.body.isEnabled()); assert.equal(run.events.find((e) => e.type === 'bring').id, B.id);
  assert.ok(zOf(run) > -6.9 && zOf(run) < -6.2, 'and then it stops whoever walks into it: ' + zOf(run));
});

test('what was taken away can be brought back; what was picked up or defeated cannot', async () => {
  // three things share the name: a wall, a coin the walker takes before the first plate, and a knot that is defeated at the start
  const doc = world([hero(), { kind: 'item:coin', name: 'Gate', pos: [0, 0, -1] }, { ...plate(-3.5, { action: 'takes away', thing: 'Gate' }), name: 'Plate one' }, { ...plate(-6.5, { action: 'brings', thing: 'Gate' }), name: 'Plate two' }, wall('Gate', -10),
    { kind: 'hamlet:knot', name: 'Gate', pos: [6, 0, -3] }]);
  let hit = false; const run = await play(doc, { seconds: 3, input: (G, t) => { if (!hit && t > 0.1) { hit = true; G.hurt([...G.things.values()].find((T) => T.e.kind === 'hamlet:knot'), 99, null); } return FWD; } });
  const of = (kind) => [...run.G.things.values()].find((T) => T.e.kind === kind);
  assert.deepEqual(run.events.filter((e) => e.type === 'away').map((e) => e.id), [of('shape:box').id], 'only the wall was there to take away');
  assert.equal(of('shape:box').gone, false, 'the gate is back'); assert.ok(zOf(run) > -9.9, 'and shut: ' + zOf(run));
  assert.equal(of('item:coin').gone, true); assert.equal(of('item:coin').why, 'picked'); assert.equal(of('hamlet:knot').gone, true); assert.equal(of('hamlet:knot').why, 'defeated');
  assert.deepEqual(run.events.filter((e) => e.type === 'bring').map((e) => e.id), [of('shape:box').id]);
});

test('a mover that waits stands still until it is set going; one that goes once stays where it arrives', async () => {
  const door = (o) => ({ kind: 'shape:box', name: 'Door', pos: [6, 0, -3], body: 'fixed', p: { size: [3, 2.5, 0.2] }, c: { mover: { to: [3, 0, 0], seconds: 1, pause: 0.5, ...o } } });
  // -- nothing sets it going: it has not moved
  const still = await play(world([hero(), door({ waits: true, once: true })]), { seconds: 3, input: () => FWD }); assert.deepEqual(still.at('e2'), [6, 0, -3]); assert.ok(!types(still).includes('go'));
  // -- a plate sets it going: it slides 3 m in a second and stays
  const doc = world([hero(), plate(-3, { action: 'sets going', thing: 'Door' }), { ...plate(-9, { action: 'sets going', thing: 'Door' }), name: 'Second plate' }, door({ waits: true, once: true })]);
  const seen = []; const run = await play(doc, { seconds: 4, input: (G, t) => { seen.push([t, G.at(G.things.get(idOf(doc, 'Door')))[0]]); return FWD; } });
  const go = run.events.find((e) => e.type === 'go'), stop = run.events.find((e) => e.type === 'stop'); assert.ok(go && stop); assert.ok(Math.abs(stop.t - go.t - 1) < 0.05, `a second on the way: ${go.t} to ${stop.t}`);
  assert.ok(seen.filter(([t]) => t < go.t).every(([, x]) => x === 6), 'still until then'); assert.ok(Math.abs(run.at(idOf(doc, 'Door'))[0] - 9) < 1e-3, 'at the far end: ' + run.at(idOf(doc, 'Door')));
  assert.ok(seen.filter(([t]) => t > stop.t + 0.1).every(([, x]) => Math.abs(x - 9) < 1e-3), 'and it stays there'); assert.equal(run.events.filter((e) => e.type === 'go').length, 1, 'set going a second time, a door that has gone does nothing');
  // -- one that waits but goes to and fro: comes back after it has been set going
  const fro = world([hero(), plate(-3, { action: 'sets going', thing: 'Door' }), door({ waits: true })]), xs = [];
  await play(fro, { seconds: 4.2, input: (G, t) => { xs.push(G.at(G.things.get(idOf(fro, 'Door')))[0]); return FWD; } });
  const far = xs.indexOf(Math.max(...xs)), back = Math.min(...xs.slice(far)); assert.ok(xs[far] > 8.99 && back < 6.01, `out and back: furthest ${xs[far].toFixed(2)}, and after that as near as ${back.toFixed(2)}`);
  // -- and one that does not wait is as it always was: moving from the first step
  const always = await play(world([hero(), door({})]), { seconds: 0.5 }); assert.ok(always.at('e2')[0] > 6.5, 'a mover with nothing said about waiting starts at once: ' + always.at('e2'));
});

test('a pickup can give nothing but itself, and set something off when it is taken', async () => {
  const doc = world([hero(), { kind: 'item:star', name: 'Lever', pos: [0, 0, -3], c: { pickup: { give: 'nothing', amount: 5, then: 'takes away', thing: 'Wall' }, spin: {} } }, wall('Wall', -6)]);
  const run = await play(doc, { seconds: 3, input: () => FWD });
  assert.equal(run.score, 0); assert.ok(zOf(run) < -10); assert.ok(run.G.taken.has('lever')); assert.equal(run.hud.has, null, 'nothing needs it, so it is not shown as carried');
});

test('a defeat can set something off: what it brings is there before the game counts what is left', async () => {
  const things = [hero(), { kind: 'hamlet:knot', name: 'Guard', pos: [5, 0, 0], c: { health: { hp: 1, counts: true, then: 'brings', thing: 'Chief' } } }, { kind: 'hamlet:knot', name: 'Chief', pos: [9, 0, 0], hidden: true, c: { health: { hp: 1, counts: true } } }];
  const doc = world(things, { 'game.goal': 'clear' }); let step = 0; const log = [];
  const run = await play(doc, { seconds: 2, input: (G, t) => {
    if (step === 0 && t > 0.2) { step = 1; log.push(G.hud().remaining); G.hurt(G.things.get(idOf(doc, 'Guard')), 9, null); log.push(G.hud().remaining, G.status, G.things.get(idOf(doc, 'Chief')).gone); }
    else if (step === 1 && t > 0.6) { step = 2; G.hurt(G.things.get(idOf(doc, 'Chief')), 9, null); }
    return {}; } });
  assert.deepEqual(log, [2, 1, 'playing', false], 'two to defeat from the start; the first falls, the second appears, and the game goes on'); assert.equal(run.status, 'won'); assert.equal(run.reason, 'Everything is cleared');
});

test('taking away what was to be defeated counts it out: a game won by clearing can still be won', async () => {
  const things = [hero(), plate(-3, { action: 'takes away', thing: 'Thorn' }), { kind: 'hamlet:knot', name: 'Thorn', pos: [5, 0, 0] }, { kind: 'hamlet:knot', name: 'Other', pos: [-5, 0, 0] }];
  const one = await play(world(things, { 'game.goal': 'clear' }), { seconds: 2, input: () => FWD }); assert.equal(one.status, 'playing'); assert.equal(one.hud.remaining, 1);
  const all = await play(world(things.slice(0, 3), { 'game.goal': 'clear' }), { seconds: 2, input: () => FWD }); assert.equal(all.status, 'won');
});

test('a gate that needs a key: locked without it, opened with it, and the key is used up', async () => {
  const gate = (o = {}) => wall('Gate', -7, { c: { trigger: { reach: 2, action: 'takes away', thing: 'Gate', needs: 'Key', ...o } } });
  // -- without the key
  const doc = world([hero(), gate({ locked: 'It is locked.' }), key(-3, { pos: [30, 0, 0] })]), shut = await play(doc, { seconds: 2.2, input: () => FWD });
  assert.ok(zOf(shut) > -6.9, 'held at the gate: ' + zOf(shut)); assert.equal(shut.hud.say, 'It is locked.'); assert.ok(types(shut).includes('locked') && !types(shut).includes('trigger') && !types(shut).includes('away'));
  assert.equal(shut.G.things.get(idOf(doc, 'Gate')).fired, false, 'a trigger that was refused has not gone off');
  const plain = await play(world([hero(), gate(), key(-3, { pos: [30, 0, 0] })]), { seconds: 2.2, input: () => FWD }); assert.equal(plain.hud.say, 'You need the Key.', 'with nothing written, the game says what is needed');
  // -- with it
  const open = world([hero(), gate(), key(-3)]); let had = null;
  const run = await play(open, { seconds: 3.4, input: (G, t) => { if (had == null && G.at(G.player)[2] < -4) had = G.hud().has; return FWD; } });
  assert.deepEqual(had, ['Key'], 'carried, and shown as carried, once it is taken'); assert.ok(zOf(run) < -10, 'through the gate: ' + zOf(run)); assert.equal(run.hud.has, null, 'and used up');
  const order = types(run).filter((t) => ['pickup', 'locked', 'used', 'trigger', 'away'].includes(t)); assert.deepEqual(order, ['pickup', 'used', 'trigger', 'away']);
  assert.equal(run.score, 0, 'a key that gives nothing gives no score');
});

test('a refused player can come back with the key; each gate takes one key', async () => {
  // the key lies behind the start: forward to the gate (refused), back for the key, forward again
  const doc = world([hero(), wall('Gate', -5, { c: { trigger: { reach: 2, action: 'takes away', thing: 'Gate', needs: 'Key' } } }), key(4)]);
  const run = await play(doc, { seconds: 6, input: (G, t) => (t < 1.2 ? FWD : !G.taken.has('key') ? { move: [0, -1] } : FWD) });
  assert.deepEqual(types(run).filter((t) => ['pickup', 'locked', 'used', 'away'].includes(t)), ['locked', 'pickup', 'used', 'away']); assert.ok(zOf(run) < -6, 'through at the second try: ' + zOf(run));
  // two keys of one name, two gates: the count goes 2, 1, 0
  const two = world([hero(), key(-2), key(-4), wall('First gate', -8, { c: { trigger: { reach: 2, action: 'takes away', thing: 'First gate', needs: 'Key' } } }), wall('Second gate', -14, { c: { trigger: { reach: 2, action: 'takes away', thing: 'Second gate', needs: 'key' } } })]);
  const has = []; const both = await play(two, { seconds: 5, input: (G) => { const h = JSON.stringify(G.hud().has); if (has[has.length - 1] !== h) has.push(h); return FWD; } });
  assert.deepEqual(has, ['null', '["Key"]', '["Key \u00d72"]', '["Key"]', 'null']); assert.ok(zOf(both) < -16, 'through both: ' + zOf(both));
  // one key, two gates: the second stays shut
  const short = await play(world([hero(), key(-2), wall('First gate', -8, { c: { trigger: { reach: 2, action: 'takes away', thing: 'First gate', needs: 'Key' } } }), wall('Second gate', -14, { c: { trigger: { reach: 2, action: 'takes away', thing: 'Second gate', needs: 'Key' } } })]), { seconds: 5, input: () => FWD });
  assert.ok(zOf(short) > -13.9 && zOf(short) < -13, 'held at the second: ' + zOf(short));
});

test('someone who talks can bring a thing or set one going, when spoken to', async () => {
  const elder = (does, thing) => ({ kind: 'figure:villager', name: 'Elder', pos: [0, 0, -1.6], c: { talk: { says: 'Go on, then.', does, thing } } });
  const doc = world([hero({ rot: [0, 180, 0] }), elder('brings', 'Bridge'), { kind: 'shape:box', name: 'Bridge', pos: [8, 0, 0], body: 'fixed', hidden: true, p: { size: [2, 0.2, 6] } }]);
  const run = await play(doc, { seconds: 1.5, input: (G, t) => (Math.abs(t - 0.5) < 0.009 ? { press: 'a' } : {}) });
  assert.equal(run.G.things.get(idOf(doc, 'Bridge')).gone, false); assert.deepEqual(types(run).filter((t) => ['talk', 'bring', 'did'].includes(t)), ['talk', 'bring', 'did']);
  const lift = world([hero({ rot: [0, 180, 0] }), elder('sets going', 'Lift'), { kind: 'shape:box', name: 'Lift', pos: [8, 0, 0], body: 'fixed', p: { size: [2, 0.3, 2] }, c: { mover: { to: [0, 3, 0], seconds: 1, waits: true, once: true } } }]);
  const up = await play(lift, { seconds: 2.5, input: (G, t) => (Math.abs(t - 0.5) < 0.009 ? { press: 'a' } : {}) }); assert.ok(Math.abs(up.at(idOf(lift, 'Lift'))[1] - 3) < 1e-3, 'the lift went up: ' + up.at(idOf(lift, 'Lift')));
  // someone cannot take themselves away by talking (they would vanish in the middle of a word)
  const self = world([hero({ rot: [0, 180, 0] }), elder('takes away', 'Elder')]), stay = await play(self, { seconds: 1.5, input: (G, t) => (Math.abs(t - 0.5) < 0.009 ? { press: 'a' } : {}) });
  assert.equal(stay.G.things.get(idOf(self, 'Elder')).gone, false);
});

test('a quest can ask for a thing to be taken; a thing with a trigger is reached when its trigger goes off', async () => {
  const q = parseQuest('reach Plate | Step on the plate\ntake Key | Take the key\nreach Gate | Go through the gate'); assert.deepEqual(q.problems, []); assert.deepEqual(q.steps.map((s) => [s.need, s.name]), [['reach', 'Plate'], ['take', 'Key'], ['reach', 'Gate']]);
  assert.equal(parseQuest('take Key').steps[0].text, 'Take the Key'); assert.match(parseQuest('take').problems[0], /needs the name of a thing/);
  assert.match(checkQuest('take Rock | hm', [{ name: 'Rock', c: {} }]).problems[0], /cannot be taken/); assert.deepEqual(checkQuest('take Key | hm', [{ name: 'Key', c: { pickup: {} } }]).problems, []);
  // the plate's trigger reaches a metre; the old rule would have called it reached from two metres off
  const things = [hero(), plate(-6, { action: 'sets going', thing: 'Door' }), { kind: 'shape:box', name: 'Door', pos: [6, 0, -3], body: 'fixed', p: { size: [3, 2.5, 0.2] }, c: { mover: { to: [3, 0, 0], seconds: 1, waits: true, once: true } } },
    key(-9), wall('Gate', -13, { c: { trigger: { reach: 2, action: 'takes away', thing: 'Gate', needs: 'Key' } } })];
  const doc = world(things, { 'game.goal': 'quest', 'game.quest': 'reach Plate | Step on the plate\ntake Key | Take the key\nreach Gate | Go through the gate' });
  const near = await play(doc, { seconds: 4, input: (G) => (G.at(G.player)[2] > -4.2 ? FWD : {}) });      // stops 1.8 m short of the plate
  assert.equal(near.G.step, 0, 'standing near a plate is not stepping on it'); assert.equal(near.status, 'playing');
  const run = await play(doc, { seconds: 6, input: () => FWD }), steps = run.events.filter((e) => e.type === 'step').map((e) => e.n);
  assert.deepEqual(steps, [1, 2, 3]); assert.equal(run.status, 'won'); const go = run.events.find((e) => e.type === 'go'), s1 = run.events.find((e) => e.type === 'step'); assert.ok(s1.t >= go.t, 'the step is done when the plate has done its work');
  assert.ok(run.G.things.get(idOf(doc, 'Gate')).gone, 'a gate that took itself away still counts as reached');
});

test('names that nothing answers to are found by reading the world', () => {
  const ok = world([hero(), plate(-3, { action: 'sets going', thing: 'Door' }), { kind: 'shape:box', name: 'Door', pos: [6, 0, -3], body: 'fixed', c: { mover: { waits: true, once: true } } }, key(-5), wall('Gate', -9, { c: { trigger: { action: 'takes away', thing: 'Gate', needs: 'Key' } } }),
    { kind: 'hamlet:knot', name: 'Knot', pos: [4, 0, 0], c: { health: { hp: 1, then: 'brings', thing: 'Prize' } } }, { kind: 'item:gem', name: 'Prize', pos: [4, 0, 0], hidden: true }],
  { 'game.goal': 'quest', 'game.quest': 'reach Plate | a\ntake Prize | b\nreach Gate | c' });
  assert.deepEqual(checkGame(ok), [], 'a world wired rightly has nothing to report (a hidden thing that is brought counts as there)');
  const bad = world([hero(), { ...plate(-3, { action: 'takes away', thing: 'Wal' }), name: 'P1' }, { ...plate(-4, { action: 'brings', thing: 'Wall' }), name: 'P2' }, { ...plate(-5, { action: 'sets going', thing: 'Wall' }), name: 'P3' }, { ...plate(-6, { action: 'brings' }), name: 'P4' },
    wall('Wall', -9), wall('Gate', -12, { c: { trigger: { action: 'takes away', thing: 'Gate', needs: 'Kee' } } }), wall('Hatch', -14, { c: { trigger: { who: 'anything', action: 'takes away', thing: 'Hatch', needs: 'Key' } } }), key(-1),
    { kind: 'item:gem', name: 'Lost', pos: [9, 0, 0], hidden: true }, wall('Vault', -16, { c: { trigger: { action: 'takes away', thing: 'Vault', needs: 'Lost' } } })],
  { 'game.goal': 'quest', 'game.quest': 'take Lost | a\nreach Nowhere | b' });
  const r = checkGame(bad), about = (name) => r.filter((p) => p.id === idOf(bad, name)).map((p) => p.text).join(' | ');
  assert.match(about('P1'), /takes away "Wal", but nothing in the world has that name/); assert.match(about('P2'), /brings "Wall", which is already there: hide it/); assert.match(about('P3'), /sets going "Wall", which does not wait/); assert.match(about('P4'), /brings nothing yet/);
  assert.match(about('Gate'), /needs "Kee", but no Pickup has that name/); assert.match(about('Hatch'), /only the player can set it off/); assert.match(about('Vault'), /needs "Lost", which is hidden and never brought/);
  const quest = r.filter((p) => p.comp === 'quest').map((p) => p.text); assert.equal(quest.length, 2); assert.match(quest[0], /step 1: nothing in the world is named "Lost"/); assert.match(quest[1], /"Nowhere"/);
  assert.equal(r.length, 9, r.map((p) => p.text).join('\n'));
});

for (const [name, fn] of tests) { try { await fn(); passed++; console.log('  ok ' + name); } catch (err) { console.log('  FAIL ' + name + '\n    ' + String(err.stack || err).split('\n').slice(0, 6).join('\n    ')); } }
console.log(`${passed} of ${tests.length} set-off tests passed`); if (passed !== tests.length) process.exit(1);

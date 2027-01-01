// The game, played with no screen: each test builds a small world through the command layer and plays it with scripted hands.
//   node tests/game.test.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { catalog, newWorld, createStore } from '../engine/world.js';
import { playHeadless } from '../engine/play/headless.js';
import { slingerBot } from '../tools/playtest.mjs';

const manifest = JSON.parse(fs.readFileSync(new URL('../assets/manifest.json', import.meta.url), 'utf8')), cat = catalog(manifest);
let passed = 0; const tests = [];
const test = (name, fn) => tests.push([name, fn]);
// a world from a list of things and some settings
const world = (things, settings = {}) => { const s = createStore(newWorld('test'), cat); s.apply([...Object.entries(settings).map(([k, v]) => ({ op: 'set', id: 'world', path: 'settings.' + k, value: v })), ...things.map((entity) => ({ op: 'add', entity }))]); return s.doc; };
const play = (doc, o) => playHeadless(doc, manifest, o);
const hero = (o = {}) => ({ kind: 'figure:wayfarer', pos: [0, 0, 0], ...o });
const coin = (x, z) => ({ kind: 'item:coin', pos: [x, 0, z] });                         // a coin comes with its behaviours: a pickup that spins
const types = (run) => run.events.map((e) => e.type);
const FWD = { move: [0, 1] };       // with the camera at yaw 0, forward on the stick is towards -z

test('a wayfarer with no behaviours set is the player; walking over pickups scores and wins', async () => {
  const doc = world([hero(), coin(0, -3), coin(0, -6), coin(0, -9)], { 'game.goal': 'collect' });
  const run = await play(doc, { seconds: 10, input: () => FWD });
  assert.equal(run.status, 'won'); assert.equal(run.score, 3); assert.equal(run.hud.target, 3); assert.ok(run.time > 1.2 && run.time < 2.6, 'about 9 m at 5.2 m/s: ' + run.time);
  assert.deepEqual(types(run).filter((t) => t === 'pickup').length, 3);
});

test('a walker walks at its pace from the first step, on the ground and on a roof', async () => {
  for (const y of [0, 2.591]) {
    const things = [hero({ pos: [0, y, 0] })]; if (y) things.push({ kind: 'build:container', pos: [0, 0, -2.6], rot: [0, 90, 0] });      // a roof that runs 6 m ahead
    let after1 = 0; const run = await play(world(things), { seconds: 2, input: (G, t) => { if (Math.abs(t - 1) < 0.009) after1 = G.at(G.player)[2]; return FWD; } }), p = run.at('e1');
    assert.ok(after1 < -4.7 && after1 > -5.25, `after one second at 5.2 m/s (y ${y}): ${after1.toFixed(2)}`); assert.ok(run.G.at(run.G.player)[1] > -0.001, 'never sinks into the floor'); if (!y) assert.ok(p[1] > 0.005 && p[1] < 0.03, `stands a hair above the surface: ${p}`);
  }
});

test('a target lower than everything there is wins early; a time limit loses', async () => {
  const doc = world([hero(), coin(0, -3), coin(0, -6), coin(0, -40)], { 'game.goal': 'collect', 'game.target': 2 });
  assert.equal((await play(doc, { seconds: 10, input: () => FWD })).status, 'won');
  const late = world([hero(), coin(0, -30)], { 'game.goal': 'collect', 'game.time': 2 }), run = await play(late, { seconds: 10, input: () => FWD });
  assert.equal(run.status, 'lost'); assert.equal(run.reason, 'Out of time'); assert.ok(Math.abs(run.time - 2) < 0.03);
  const last = await play(world([hero()], { 'game.goal': 'survive', 'game.time': 3 }), { seconds: 10 }); assert.equal(last.status, 'won'); assert.ok(Math.abs(last.time - 3) < 0.03);
});

test('a jump clears its height and lands on a ledge', async () => {
  const doc = world([hero({ c: { player: {}, walk: { jump: 7.5 } } }), { kind: 'shape:box', name: 'Ledge', pos: [0, 0, -4], body: 'fixed', p: { size: [4, 0.9, 3] } }]);
  let top = 0; const run = await play(doc, { seconds: 4, input: (G, t) => { top = Math.max(top, G.at(G.player)[1]); return { move: t < 0.95 ? [0, 1] : [0, 0], b: t > 0.32 && t < 0.5 }; } });
  assert.ok(top > 1.0 && top < 1.6, 'apex ' + top.toFixed(2)); const p = run.at('e1'); assert.ok(Math.abs(p[1] - 0.9) < 0.06 && p[2] < -3, 'stands on the ledge: ' + p);
  const flat = await play(world([hero(), { kind: 'shape:box', pos: [0, 0, -4], body: 'fixed', p: { size: [4, 0.9, 3] } }]), { seconds: 4, input: (G, t) => ({ move: [0, 1], b: t > 0.32 && t < 0.5 }) });
  assert.ok(flat.at('e1')[1] < 0.05 && flat.at('e1')[2] > -2.6, 'without a jump the ledge stops it: ' + flat.at('e1'));
});

test('a moving platform carries whoever stands on it, and loose things too', async () => {
  const doc = world([{ kind: 'shape:box', name: 'Raft', pos: [0, 0, 0], body: 'fixed', p: { size: [3, 0.4, 3] }, c: { mover: { to: [6, 0, 0], seconds: 3, pause: 5 } } }, hero({ pos: [0, 0.4, 0.6] }), { kind: 'asset:crate', pos: [0.6, 0.402, -0.7] }]);
  const run = await play(doc, { seconds: 4 }); const h = run.at('e2'), c = run.at('e3'), raft = run.at('e1');
  assert.ok(Math.abs(raft[0] - 6) < 0.01, 'the raft arrived: ' + raft); assert.ok(Math.abs(h[0] - 6) < 0.25 && Math.abs(h[1] - 0.4) < 0.05, 'the wayfarer rode it: ' + h); assert.ok(Math.abs(c[0] - 6.6) < 0.5 && c[1] > 0.3, 'the crate rode it: ' + c);
});

test('a hazard hurts, knocks back, and costs lives until the game is lost', async () => {
  const doc = world([hero({ c: { player: {}, walk: {}, health: { hp: 2 } } }), { kind: 'shape:box', name: 'Spikes', pos: [0, 0, -3], body: 'fixed', p: { size: [3, 0.5, 1] }, c: { hazard: { damage: 1 } } }], { 'game.lives': 2 });
  const run = await play(doc, { seconds: 30, input: () => FWD }); const t = types(run);
  assert.equal(run.status, 'lost'); assert.equal(run.reason, 'No lives left'); assert.equal(t.filter((x) => x === 'hurt').length, 4); assert.equal(t.filter((x) => x === 'down').length, 2); assert.equal(t.filter((x) => x === 'respawn').length, 1);
  const gaps = run.events.filter((e) => e.type === 'hurt').map((e) => e.t); assert.ok(gaps[1] - gaps[0] > 0.85, 'a moment of safety after each hurt: ' + gaps);
});

test('a trigger wins the game, says things, and sets where the player comes back', async () => {
  const flag = { kind: 'asset:cone', name: 'Finish', pos: [0, 0, -8], body: 'fixed', c: { trigger: { action: 'win', text: 'Home' } } };
  const sign = { kind: 'asset:wetsign', name: 'Sign', pos: [1.2, 0, -3], body: 'fixed', c: { trigger: { action: 'say', text: 'Mind the gap', reach: 2 } } };
  const camp = { kind: 'asset:cone', name: 'Camp', pos: [-1.2, 0, -5], body: 'fixed', c: { trigger: { action: 'checkpoint', reach: 2 } } };
  const run = await play(world([hero(), flag, sign, camp], { 'game.goal': 'reach' }), { seconds: 10, input: () => FWD });
  assert.equal(run.status, 'won'); assert.equal(run.reason, 'Home'); assert.deepEqual(run.events.filter((e) => e.type === 'trigger').map((e) => e.action), ['say', 'checkpoint', 'win']);
  assert.deepEqual(run.G.checkpoint.pos.map((v) => +v.toFixed(3)), [-1.2, 0, -5]); assert.equal(run.events.find((e) => e.type === 'say').text, 'Mind the gap');
});

test('the staff defeats what has health; clearing everything that counts wins', async () => {
  const pot = (x, z) => ({ kind: 'asset:bucket', pos: [x, 0, z], c: { health: { hp: 1, points: 5, counts: true } } });
  const doc = world([hero({ rot: [0, 180, 0] }), pot(0, -1.3), pot(0.5, -1.5), { kind: 'asset:crate', pos: [-0.6, 0, -1.4] }], { 'game.goal': 'clear' });
  const run = await play(doc, { seconds: 2, past: true, input: (G, t) => ({ a: t > 0.1 && t < 0.2 }) });
  assert.equal(run.status, 'won'); assert.equal(run.score, 10); assert.equal(run.hud.remaining, 0); assert.ok(run.at('e4')[2] < -1.6, 'the crate was only knocked away: ' + run.at('e4'));
  const idle = await play(doc, { seconds: 3 }); assert.equal(idle.status, 'playing'); assert.equal(idle.hud.remaining, 2);
});

test('a hard knock breaks what is set to break, and resting does not', async () => {
  const box = (y, name) => ({ kind: 'shape:box', name, pos: [name === 'High' ? 3 : 0, y, -3], p: { size: [0.6, 0.6, 0.6] }, c: { health: { hp: 1, breakAt: 40, counts: true } } });
  const run = await play(world([hero(), box(0, 'Low'), box(6, 'High')], { 'game.goal': 'clear' }), { seconds: 4 });
  const fallen = run.events.filter((e) => e.type === 'defeat').map((e) => e.id); assert.deepEqual(fallen, ['e3']); assert.equal(run.status, 'playing'); assert.equal(run.hud.remaining, 1);
});

test('a bot that chases finds the player and hurts them; one that wanders stays near home', async () => {
  const foe = { kind: 'figure:villager', name: 'Foe', pos: [0, 0, -7], c: { walk: { pace: 3.5 }, bot: { mode: 'chase', sight: 12, damage: 1, every: 1 } } };
  const run = await play(world([hero({ c: { player: {}, walk: {}, health: { hp: 3 } } }), foe], { 'game.lives': 1 }), { seconds: 20 });
  assert.equal(run.status, 'lost'); const first = run.events.find((e) => e.type === 'hurt'); assert.ok(first.t > 1.2 && first.t < 3.2, 'it had 7 m to cover at 3.5 m/s: ' + first.t);
  const roam = { kind: 'figure:villager', pos: [10, 0, 10], c: { walk: {}, bot: { mode: 'wander', range: 4 } } }, r2 = await play(world([hero(), roam]), { seconds: 30 }), p = r2.at('e2');
  assert.ok(Math.hypot(p[0] - 10, p[2] - 10) <= 4.6, 'within its range: ' + p); assert.ok(r2.G.things.get('e2').walker.phase > 5, 'and it did walk');
});

test('a ball that rolls is pushed by the stick and can hop', async () => {
  const doc = world([{ kind: 'shape:ball', name: 'Marble', pos: [0, 0, 0], p: { radius: 0.3 }, c: { player: {}, roll: { jump: 5 } } }]);
  let top = 0; const run = await play(doc, { seconds: 3, input: (G, t) => { top = Math.max(top, G.at(G.player)[1]); return { move: [0, 1], b: t > 1 && t < 1.05 }; } });
  assert.ok(run.at('e1')[2] < -4, 'rolled away: ' + run.at('e1')); assert.ok(top > 0.5, 'hopped: ' + top.toFixed(2)); assert.ok(run.hud.jump);
});

test('falling out of the world brings the player back to where they started', async () => {
  const doc = world([{ kind: 'shape:box', name: 'Island', pos: [0, -0.5, 0], body: 'fixed', p: { size: [4, 0.5, 4] } }, hero()], { 'ground.type': 'none' });
  const run = await play(doc, { seconds: 6, input: (G, t) => (t < 1.2 ? FWD : {}) });
  assert.ok(types(run).includes('down') && types(run).includes('respawn')); const p = run.at('e2'); assert.ok(Math.hypot(p[0], p[2]) < 0.2 && Math.abs(p[1]) < 0.1, 'back on the island: ' + p); assert.equal(run.status, 'playing');
});

test('talking takes the place of a swing when someone with something to say is near', async () => {
  const elder = { kind: 'figure:villager', name: 'Elder', pos: [0, 0, -1.6], p: { role: 'elder' }, c: { talk: { says: 'The bridge is out.' } } };
  const run = await play(world([hero({ rot: [0, 180, 0] }), elder, { kind: 'asset:bucket', pos: [0.5, 0, -1.2] }]), { seconds: 2, input: (G, t) => (Math.abs(t - 0.5) < 0.009 ? { press: 'a' } : {}) });
  assert.equal(run.hud.say, 'The bridge is out.'); assert.ok(!types(run).includes('strike')); assert.ok(Math.abs(run.at('e3')[0] - 0.5) < 0.02, 'nothing was knocked');
});

test('on hills a walker follows the ground, and loose things come to rest on it', async () => {
  const { createTerrain } = await import('../engine/terrain.js');
  const land = { 'ground.land': 'hills', 'ground.relief': 7, 'ground.scale': 45, 'ground.level': 5, 'ground.seed': 3 };
  const doc = world([hero(), { kind: 'asset:crate', pos: [14, 9, -20] }, { kind: 'shape:ball', pos: [-12, 6, -16], p: { radius: 0.4 } }], land), T = createTerrain(doc.settings.ground);
  let worst = 0, climbed = 0; const run = await play(doc, { seconds: 9, input: (G) => { const p = G.at(G.player), d = p[1] - T.heightAt(p[0], p[2]); if (G.time > 0.3) worst = Math.max(worst, Math.abs(d - 0.02)); climbed = Math.max(climbed, Math.abs(p[1])); return FWD; } });
  const h = run.at('e1'); assert.ok(h[2] < -30, 'it kept walking: ' + h); assert.ok(climbed > 0.8, 'over real slopes: ' + climbed.toFixed(2)); assert.ok(worst < 0.16, 'never more than a hand above or below the ground: ' + worst.toFixed(3));
  for (const id of ['e2', 'e3']) { const p = run.at(id), g = T.heightAt(p[0], p[2]); assert.ok(p[1] > g - 0.06 && p[1] < g + 1.2, `${id} rests on the ground, not under it: y ${p[1]} over ground ${g.toFixed(2)}`); }
});

test('a car sits still, pulls away, turns the way the stick says, and stops', async () => {
  const car = (c = {}) => ({ kind: 'vehicle:car', pos: [0, 0, 0], c: { player: {}, drive: {}, ...c } }), big = { 'ground.size': 1500 };
  const rest = await play(world([car()], big), { seconds: 3 }); assert.ok(Math.hypot(...rest.at('e1')) < 0.02, 'it does not creep: ' + rest.at('e1'));
  let v4 = 0, up = 1; const go = await play(world([car()], big), { seconds: 7, input: (G, t) => { const c = G.player.car; if (Math.abs(t - 4) < 0.009) v4 = c.speed; up = Math.min(up, c.up ?? 1); return t < 4 ? { move: [0, 1] } : { a: true }; } });
  assert.ok(v4 > 15 && v4 < 22, 'some 65 km/h after four seconds on grass: ' + v4.toFixed(1)); assert.ok(Math.abs(go.G.player.car.speed) < 0.3, 'the brake stops it'); assert.ok(go.at('e1')[2] > 60 && go.at('e1')[2] < 85 && Math.abs(go.at('e1')[0]) < 0.3, 'in a straight line: ' + go.at('e1'));
  const right = await play(world([car()], big), { seconds: 3, input: () => ({ move: [1, 0.6] }) }), left = await play(world([car()], big), { seconds: 3, input: () => ({ move: [-1, 0.6] }) });
  assert.ok(right.at('e1')[0] < -3 && left.at('e1')[0] > 3, `stick right goes right (-x when facing +z): ${right.at('e1')} / ${left.at('e1')}`); assert.ok(up > 0.97, 'and it stays on its wheels');
  assert.equal(go.hud.buttons.a, 'Brake'); assert.equal(go.hud.buttons.b, 'Reset'); assert.ok(go.hud.speed < 2);
});

test('a race is run through the gates in order, by the player and by bots, and the first home wins', async () => {
  const gate = (x, z, yaw) => ({ kind: 'item:gate', pos: [x, 0, z], rot: [0, yaw, 0], p: { width: 12 }, c: { trigger: { action: 'checkpoint', reach: 8, once: false } } });
  const car = (x, z, c) => ({ kind: 'vehicle:car', pos: [x, 0, z], c });
  const things = [car(-3, 0, { player: {}, drive: {} }), car(3, -8, { drive: { top: 20 }, bot: { mode: 'race' } }), gate(0, 50, 0), gate(-40, 80, -90), gate(-80, 40, 180), gate(-40, -10, 90), gate(0, -14, 0)];
  const doc = world(things, { 'game.goal': 'race', 'game.target': 2, 'ground.size': 800 });
  const run = await play(doc, { seconds: 120, input: (G) => G.pilot() });
  assert.equal(run.status, 'won'); assert.match(run.reason, /^First of 2, in \d+\.\d s$/); const mine = run.events.filter((e) => e.type === 'gate' && e.id === 'e1').map((e) => e.n);
  assert.deepEqual(mine, [1, 2, 3, 4, 5, 1, 2, 3, 4, 5], 'ten gates, in order, twice round'); assert.deepEqual(run.events.filter((e) => e.type === 'lap' && e.id === 'e1').map((e) => e.lap), [1, 2]);
  assert.ok(run.events.some((e) => e.type === 'gate' && e.id === 'e2'), 'the rival raced too'); assert.deepEqual(run.hud.place, [1, 2]);
  // the same race with the player parked: the bot finishes, and being second is not winning
  const parked = await play(doc, { seconds: 200 }); assert.equal(parked.status, 'playing'); assert.ok(parked.events.some((e) => e.type === 'finish' && e.id === 'e2')); assert.deepEqual(parked.hud.place, [2, 2]);
  // going the wrong way round takes no gates
  const wrong = await play(doc, { seconds: 12, input: () => ({ move: [0, -1] }) }); assert.equal(wrong.events.filter((e) => e.type === 'gate' && e.id === 'e1').length, 0);
});

// -- things set down at rest
const TARGET = { health: { hp: 1, breakAt: 2.4, counts: true } };
const sz = (id) => cat.kinds['asset:' + id].size;
// two legs of cartons, a crate across them, a second crate on that, a flat carton as a lid and a cone on the lid. A crate is open
// at the top, so the upper crate and the lid have nothing under their middles: they are left awake, and everything that touches
// them must be left awake with them (or the legs, sent to sleep under a waking load, sink through the floor)
const bridge = (x, z) => { const leg = sz('box_b')[1] + 0.002, cr = sz('crate')[1] + 0.002, lid = sz('box_c')[1] + 0.002; return [
  { kind: 'asset:box_b', pos: [x - 0.32, 0, z] }, { kind: 'asset:box_b', pos: [x + 0.32, 0, z] }, { kind: 'asset:crate', pos: [x, leg, z] }, { kind: 'asset:crate', pos: [x, leg + cr, z], rot: [0, 4, 0] },
  { kind: 'asset:box_c', pos: [x, leg + 2 * cr, z] }, { kind: 'asset:cone', pos: [x, leg + 2 * cr + lid, z], name: 'Cone', c: TARGET }]; };

test('a stack set down at rest stays where it is put, also when something in it has nothing under its middle', async () => {
  const doc = world([hero({ pos: [8, 0, 8] }), ...bridge(0, -4), { kind: 'asset:pallet', pos: [3, 0, -4] }, { kind: 'asset:box_a', pos: [3, sz('pallet')[1] + 0.002, -4] }, { kind: 'asset:cone', pos: [3, sz('pallet')[1] + sz('box_a')[1] + 0.004, -4], name: 'Cone', c: TARGET }], { 'game.goal': 'clear' });
  const run = await play(doc, { seconds: 4 }), G = run.G;
  assert.equal(run.status, 'playing', 'nothing is knocked down by being set down'); assert.ok(!types(run).includes('defeat'));
  for (const T of G.things.values()) { if (!T.body || !T.body.isDynamic()) continue; const p = G.at(T), d = Math.hypot(p[0] - T.e.pos[0], p[1] - T.e.pos[1], p[2] - T.e.pos[2]);
    assert.ok(p[1] > -0.01, `${T.e.kind} has not sunk into the ground (y ${p[1].toFixed(3)})`); assert.ok(d < 0.03, `${T.e.kind} is where it was put (moved ${d.toFixed(3)} m)`); assert.ok(T.body.isSleeping(), `${T.e.kind} has come to rest`); }
});

// -- slings
const sling = (o = {}) => ({ kind: 'item:sling', pos: [0, 0, 8], rot: [0, 180, 0], name: 'Sling', ...o });          // turned to throw towards -z
test('a sling is turned and drawn with the stick, and shows where its throw would go', async () => {
  const doc = world([sling(), { kind: 'asset:cone', pos: [0, 0, -40], c: TARGET }], { 'game.goal': 'clear' }); const seen = [];
  const run = await play(doc, { seconds: 2.5, input: (G, t) => { if (Math.abs(t - 0.5) < 0.009 || Math.abs(t - 1.5) < 0.009 || Math.abs(t - 2.4) < 0.009) seen.push({ s: G.slingOf(G.player), aim: G.aim(), hud: G.hud() }); return t < 0.5 ? {} : t < 1.5 ? { move: [1, 0] } : { move: [0, -1] }; } });
  const [a, b, c] = seen; assert.equal(run.G.player.e.kind, 'item:sling', 'the sling is who is played');
  assert.equal(a.hud.throws, 6); assert.equal(a.hud.buttons.a, 'Throw');
  assert.ok(Math.abs(a.aim[0][0]) < 0.05 && a.aim[5][2] < a.aim[0][2] - 3, 'untouched, it throws straight ahead of itself (towards -z here)');
  const top = Math.max(...a.aim.map((p) => p[1])); assert.ok(top > a.s.origin[1] + 0.5 && a.aim[a.aim.length - 1][1] < top - 1, 'the path rises and comes down');
  assert.ok(b.s.turn < a.s.turn - 0.5 && b.aim[5][0] > 2, 'the stick to the right turns the throw to the right of whoever stands behind it');
  assert.ok(c.s.draw < b.s.draw - 0.2 && Math.hypot(c.aim[5][0], c.aim[5][2] - c.s.origin[2]) < Math.hypot(b.aim[5][0], b.aim[5][2] - b.s.origin[2]) - 1, 'the stick pulled back draws it less, and the throw falls shorter');
});

test('a thrown ball knocks a target off its stack and that wins; throws are counted, and the next waits for the ball to lie still', async () => {
  const doc = world([sling({ c: { player: {}, sling: { throws: 5, speed: 24, lift: 24, ball: 0.2, mass: 6 } } }), ...bridge(0, -8)], { 'game.goal': 'clear' });
  const run = await play(doc, { seconds: 30, input: slingerBot() }), ev = run.events, thrown = ev.filter((e) => e.type === 'throw'), down = ev.find((e) => e.type === 'defeat');
  assert.equal(run.status, 'won', `${run.status}: ${run.reason}`); assert.ok(thrown.length >= 1 && thrown.length <= 3, `it took ${thrown.length} throws`); assert.ok(down.t > thrown[0].t, 'the cone fell after a throw, not before');
  assert.equal(run.G.hud().throws, 5 - thrown.length); for (let i = 1; i < thrown.length; i++) assert.ok(thrown[i].t - thrown[i - 1].t > 1, 'one ball at a time');
  assert.equal(run.score, 0 + (5 - thrown.length) * 50, 'each throw not used is worth the bonus (the cone itself was given no points here)');
  // the same hands, the same game
  const again = await play(doc, { seconds: 30, input: slingerBot() }); assert.equal(again.time, run.time); assert.equal(again.events.length, run.events.length);
});

test('pressed again in flight the ball bursts, once: it all but stops, and what is near it is shoved; with no burst set nothing happens', async () => {
  const make = (burst) => world([sling({ c: { player: {}, sling: { throws: 3, speed: 24, lift: 26, burst, ball: 0.24, mass: 8 } } }), { kind: 'asset:box_b', pos: [0.5, 0, -17.4], name: 'Carton' }, { kind: 'asset:cone', pos: [30, 0, -60], c: TARGET }], { 'game.goal': 'clear' });
  const hands = () => { let thrown = null, burst = null; const seen = {}; return { seen, input: (G, t) => { const s = G.slingOf(G.player);
    if (thrown == null && t > 0.5) { thrown = t; return { press: 'a' }; }
    if (thrown != null && burst == null && t >= thrown + 1.6) { burst = t; seen.before = G.hud().buttons.a; seen.at = s.ball; seen.speed0 = Math.hypot(...Object.values(G.player.sling.ball.body.linvel())); return { press: 'a' }; }
    if (burst != null && t < burst + 0.2) { if (!seen.after) { seen.after = String(G.hud().buttons.a); seen.speed1 = G.player.sling.ball ? Math.hypot(...Object.values(G.player.sling.ball.body.linvel())) : 0; } return { press: 'a' }; }
    return {}; } }; };
  const h = hands(), run = await play(make(12), { seconds: 4, input: h.input }), carton = [...run.G.things.values()].find((T) => T.e.name === 'Carton'), p = run.G.at(carton);
  assert.equal(run.events.filter((e) => e.type === 'throw').length, 1); assert.equal(run.events.filter((e) => e.type === 'burst').length, 1, 'it bursts once, however often the button is pressed');
  assert.equal(h.seen.before, 'Burst'); assert.equal(h.seen.after, 'null', 'and the button says so, and then says nothing');
  assert.ok(h.seen.at[1] > 0.6 && h.seen.at[1] < 2.2 && Math.abs(h.seen.at[2] + 17.3) < 1.2, `the ball was over the carton when it burst (${h.seen.at.map((v) => v.toFixed(1))})`);
  assert.ok(h.seen.speed1 < h.seen.speed0 * 0.4, 'the ball all but stops'); assert.ok(Math.hypot(p[0] - 0.5, p[2] + 17.4) > 0.05, 'the carton beside it has been shoved');
  const h0 = hands(), still = await play(make(0), { seconds: 4, input: h0.input }), c0 = [...still.G.things.values()].find((T) => T.e.name === 'Carton'), p0 = still.G.at(c0);
  assert.equal(still.events.filter((e) => e.type === 'burst').length, 0); assert.equal(String(h0.seen.before), 'null'); assert.ok(Math.hypot(p0[0] - 0.5, p0[2] + 17.4) < 0.01, 'with no burst the carton is not touched');
});

test('out of throws with something still standing is a loss, once the last ball has come to rest', async () => {
  const doc = world([sling({ c: { player: {}, sling: { throws: 2, speed: 10, lift: 30, ball: 0.2, mass: 6 } } }), { kind: 'asset:cone', pos: [0, 0, -60], name: 'Cone', c: TARGET }], { 'game.goal': 'clear' });
  const run = await play(doc, { seconds: 40, input: (G, t) => (Math.round(t * 60) % 30 === 0 ? { press: 'a' } : {}) }), thrown = run.events.filter((e) => e.type === 'throw');
  assert.equal(thrown.length, 2, 'no more than it was given'); assert.equal(run.status, 'lost'); assert.equal(run.reason, 'Out of throws'); assert.ok(run.time > thrown[1].t + 3, 'not before the last ball is down and still');
});

test('a bot that chases goes round what stands in its way; one kept to a lane does not turn', async () => {
  const chaser = (o = {}) => ({ kind: 'figure:still', name: 'Chaser', pos: [0.3, 0, -12], c: { walk: { pace: 2.5 }, bot: { mode: 'chase', sight: 90, damage: 1, every: 1.5 }, health: { hp: 2 } }, ...o });
  const wall = (w) => ({ kind: 'shape:box', name: 'Wall', pos: [0, 0, -6], body: 'fixed', p: { size: [w, 2.5, 0.3] } });
  const whereAt = (run) => run.G.at([...run.G.things.values()].find((T) => T.e.name === 'Chaser'));
  const round = await play(world([hero({ c: { player: {}, walk: {}, health: { hp: 50 } } }), wall(4), chaser()]), { seconds: 8 });
  assert.ok(round.events.some((e) => e.type === 'hurt'), 'it came round the wall and landed a blow'); assert.ok(Math.hypot(whereAt(round)[0], whereAt(round)[2]) < 2.5, 'and is beside the player: ' + whereAt(round));
  const open = await play(world([hero({ c: { player: {}, walk: {}, health: { hp: 50 } } }), chaser()]), { seconds: 8 }), first = (run) => run.events.find((e) => e.type === 'hurt').t;
  assert.ok(first(round) > first(open) && first(round) < first(open) + 3, `the way round costs a little, not a lot: ${first(open)} s with nothing in the way, ${first(round)} s round a wall`);
  const lane = await play(world([hero({ c: { player: {}, walk: {}, health: { hp: 50 } } }), wall(4), chaser({ c: { walk: { pace: 2.5, lane: 'side' }, bot: { mode: 'chase', sight: 90, damage: 1, every: 1.5 }, health: { hp: 2 } } })]), { seconds: 8 });
  assert.ok(!lane.events.some((e) => e.type === 'hurt'), 'a walker kept to its lane has nowhere to turn, and is not turned');
  const again = await play(world([hero({ c: { player: {}, walk: {}, health: { hp: 50 } } }), wall(4), chaser()]), { seconds: 8 }); assert.deepEqual(whereAt(again), whereAt(round), 'and it goes the same way every time');
});

test('the same world played the same way gives the same game, to the step', async () => {
  const things = [hero({ c: { player: {}, walk: { jump: 7 }, health: { hp: 5 } } }), coin(0, -3), coin(1, -6), { kind: 'figure:villager', pos: [3, 0, -6], c: { walk: {}, bot: { mode: 'chase', sight: 9 } } }, { kind: 'asset:crate', pos: [0, 0, -4.5] }, { kind: 'asset:box_a', pos: [0, 0.6, -4.5] },
    { kind: 'shape:box', pos: [-2, 0, -5], body: 'fixed', p: { size: [1, 0.3, 1] }, c: { mover: { to: [0, 2, 0], seconds: 1.5 } } }];
  const input = (G, t) => ({ move: [Math.sin(t * 1.3) * 0.6, 1], a: t > 1 && t < 1.6, b: (t % 1) < 0.1 });
  const a = await play(world(things), { seconds: 8, input }), b = await play(world(things), { seconds: 8, input });
  assert.equal(JSON.stringify(a.events), JSON.stringify(b.events)); for (const id of ['e1', 'e4', 'e5', 'e6']) assert.deepEqual(a.at(id), b.at(id)); assert.ok(a.events.length > 4);
});

for (const [name, fn] of tests) { try { await fn(); passed++; console.log('  ok', name); } catch (err) { console.log('  FAIL', name, '\n   ', String(err.message || err).split('\n').slice(0, 6).join('\n    ')); } }
console.log(`${passed} of ${tests.length} game tests passed`); process.exit(passed === tests.length ? 0 : 1);

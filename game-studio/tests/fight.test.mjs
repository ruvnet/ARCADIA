// Fighting with hands and feet, played with no screen: blows land when the fist or foot arrives, ducking and blocking count, whoever
// is beaten goes down.      node tests/fight.test.mjs
import assert from 'node:assert/strict'; import fs from 'node:fs';
import { catalog, newWorld, createStore } from '../engine/world.js'; import { playHeadless } from '../engine/play/headless.js';
import { preset } from '../engine/character/character.js'; import { MOVES, FILMED, sample, secondsOf, createMover } from '../engine/figure/moves.js'; import { makeRig, createPose, BONE } from '../engine/figure/rig.js';
const manifest = JSON.parse(fs.readFileSync(new URL('../assets/manifest.json', import.meta.url), 'utf8')), cat = catalog(manifest), tests = []; let passed = 0; const test = (n, f) => tests.push([n, f]);
const world = (things, settings = {}) => { const s = createStore(newWorld('test'), cat); s.apply([{ op: 'set', id: 'world', path: 'characters.fighter', value: preset('fighter') }]); s.apply([...Object.entries(settings).map(([k, v]) => ({ op: 'set', id: 'world', path: 'settings.' + k, value: v })), ...things.map((entity) => ({ op: 'add', entity }))]); assert.equal(s.list().length, things.length, 'every thing was taken'); return s.doc; };
const me = (o = {}, c = {}) => ({ kind: 'figure:fighter', name: 'Me', pos: [0, 0, 0], rot: [0, 180, 0], ...o, c: { player: {}, walk: { pace: 4.6, jump: 0 }, fight: {}, health: { hp: 10 }, ...c } });
const foe = (o = {}, c = {}) => ({ kind: 'figure:fighter', name: 'Foe', pos: [0, 0, -1.3], rot: [0, 0, 0], ...o, c: { walk: { pace: 3 }, fight: { skill: 0 }, health: { hp: 8, counts: true }, ...c } });      // (no bot: it stands there)
const play = (doc, o) => playHeadless(doc, manifest, o), of = (run, t) => run.events.filter((e) => e.type === t), T = (run, name) => run.G.things ? [...run.G.things.values()].find((x) => x.e.name === name) : null;

test('the moves are whole: every bone a turn, no jump from one frame to the next, feet not through the floor', () => {
  for (const [k, M] of Object.entries(MOVES)) { let prev = null;
    for (let f = M.from; f <= M.to; f++) { const s = sample(M.clip, f); for (let i = 0; i < s.q.length; i += 4) { const l = Math.hypot(s.q[i], s.q[i + 1], s.q[i + 2], s.q[i + 3]); assert.ok(Math.abs(l - 1) < 1e-3, `${k} ${f}: a turn of length ${l}`); if (prev) { const d = Math.abs(s.q[i] * prev[i] + s.q[i + 1] * prev[i + 1] + s.q[i + 2] * prev[i + 2] + s.q[i + 3] * prev[i + 3]); assert.ok(2 * Math.acos(Math.min(1, d)) < 1.5, `${k}: bone ${i / 4} turns ${(2 * Math.acos(Math.min(1, d))).toFixed(2)} rad in one frame at ${f}`); } } prev = s.q.slice(); } }
  assert.equal(FILMED.length, 9); assert.ok(secondsOf('hook') < 0.7);
});
test('a move is let in over the clip, and let go of again', () => {
  const m = createMover(), pose = createPose(makeRig()); m.play('duck'); let low = 0; for (let i = 0; i < 70; i++) { m.step(1 / 60); for (let b = 0; b < pose.quat.length; b += 4) pose.quat.set([0, 0, 0, 1], b); pose.move.fill(0); m.lay(pose); low = Math.min(low, pose.move[1]); }
  assert.ok(low < -0.3, 'the hips go down: ' + low); assert.ok(!m.on); assert.ok(Math.abs(pose.move[1]) < 0.02 && pose.quat[BONE.hips * 4 + 3] > 0.99, 'and it is over');
});
test('one press is a hook, and it hurts when the fist arrives, not when the button is pressed', async () => {
  const run = await play(world([me(), foe()]), { seconds: 1.5, input: (G, t) => ({ press: Math.abs(t - 0.5) < 0.009 ? 'a' : null }) }), h = of(run, 'hurt'); assert.equal(h.length, 1); assert.equal(h[0].n, 1); const at = h[0].time ?? h[0].t; assert.ok(at > 0.66 && at < 0.85, 'landed at ' + at);
});
test('pressed in time, a combination: hook, overhand, crescent, turning kicks', async () => {
  const names = []; const run = await play(world([me(), foe({}, { health: { hp: 100, counts: true } })]), { seconds: 5, input: (G, t) => { const W = G.player.walker; if (W.mover.on && names.at(-1) !== W.mover.name) names.push(W.mover.name); return { press: Math.round(t * 60) % 12 === 0 && t < 2.6 ? 'a' : null }; } });
  assert.deepEqual(names.filter((n) => n !== 'guard').slice(0, 4), ['hook', 'overhand', 'crescent', 'spin']); assert.ok(of(run, 'hurt').length >= 4, 'blows that landed: ' + of(run, 'hurt').length);
});
test('at a run it is a flying kick, and it covers ground', async () => {
  let name = ''; const run = await play(world([me({ pos: [0, 0, 4] }), foe({ pos: [0, 0, -3] })]), { seconds: 3, input: (G, t) => { if (G.player.walker.mover.busy()) name = G.player.walker.mover.name; return { move: t < 1 ? [0, 1] : [0, 0], press: Math.abs(t - 0.95) < 0.009 ? 'a' : null }; } }); assert.equal(name, 'flying');
});
test('a high blow goes over somebody who ducks', async () => {
  const run = await play(world([me(), foe({}, { bot: { mode: 'chase', damage: 1, every: 0.8, sight: 9 }, fight: { skill: 0 } })]), { seconds: 12, input: (G) => { const F = [...G.walkers || []][0]; const O = G.things && [...G.things.values()].find((x) => x.e.name === 'Foe'); const due = O?.walker?.mover?.due() ?? Infinity; return { b: due < 0.36 && due > 0.1 }; } });
  const miss = of(run, 'miss').length, hurt = of(run, 'hurt').length; assert.ok(miss >= 2 && miss > hurt, `went over ${miss}, landed ${hurt}`);
});
test('one with skill blocks and ducks; one without does not', async () => {
  const go = async (skill) => { const run = await play(world([me({}, { health: { hp: 1000 } }), foe({}, { bot: { mode: 'chase', damage: 0, every: 1, sight: 9 }, fight: { skill }, health: { hp: 1000, counts: true } })]), { seconds: 20, input: (G, t) => ({ press: Math.round(t * 60) % 50 === 0 ? 'a' : null }) }); return [of(run, 'hurt').length, of(run, 'miss').length + of(run, 'block').length]; };
  const a = await go(0), b = await go(1); assert.equal(a[1], 0, 'no skill: ' + a); assert.ok(b[1] > 4, 'skill: ' + b);
});
test('whoever is beaten goes down, lies there, and is out of the game', async () => {
  const run = await play(world([me({}, { fight: { power: 4 } }), foe()], { 'game.goal': 'clear' }), { seconds: 9, past: true, input: (G, t) => ({ press: t < 1.6 && Math.round(t * 60) % 14 === 0 ? 'a' : null }) }); assert.equal(run.status, 'won'); assert.equal(of(run, 'defeat').length, 1);
});
test('caught in mid-stride, somebody goes down whole: the legs too', () => {
  const m = createMover(), pose = createPose(makeRig()); m.legs = 0.3; m.play('fall'); for (let i = 0; i < 90; i++) { m.step(1 / 60); for (let b = 0; b < pose.quat.length; b += 4) pose.quat.set([0, 0, 0, 1], b); pose.move.fill(0); m.lay(pose); }
  assert.equal(m.legs, 1); assert.ok(pose.move[1] < -0.7, 'the hips are on the floor: ' + pose.move[1]); assert.ok(Math.abs(pose.quat[BONE.hips * 4]) > 0.65, 'and the body lies: ' + pose.quat[BONE.hips * 4]);
});
test('the player goes down too: seen to fall, then a life is gone', async () => {
  const run = await play(world([me({}, { health: { hp: 3 } }), foe({}, { bot: { mode: 'chase', damage: 1, every: 0.6, sight: 9 }, fight: { power: 2, skill: 0 } })], { 'game.goal': 'clear', 'game.lives': 1 }), { seconds: 25 }); assert.equal(run.status, 'lost'); const d = of(run, 'down'), l = of(run, 'lose'); assert.ok(d.length === 1 && l.length === 1);
});
test('two bots fight it out by themselves, and neither goes through a wall or off the floor', async () => {
  const bot = (name, x) => foe({ name, pos: [x, 0, 0] }, { bot: { mode: 'chase', foe: 'anyone', damage: 1, every: 0.8, sight: 20 }, fight: { skill: 0.4 }, health: { hp: 8 } }); let worst = 0;
  const run = await play(world([me({ pos: [0, 0, 30] }), bot('A', -3), bot('B', 3)]), { seconds: 60, input: (G) => { for (const x of G.things.values()) if (x.walker && !x.gone) worst = Math.max(worst, Math.abs(x.walker.y)); return {}; } }); assert.ok(of(run, 'defeat').length >= 1, 'somebody won: ' + of(run, 'hurt').length + ' blows'); assert.ok(worst < 0.3, 'height ' + worst);
});
for (const [name, fn] of tests) { try { await fn(); passed++; console.log('  ok  ', name); } catch (e) { console.log('  FAIL', name, '\n      ', String(e.message).split('\n').slice(0, 4).join(' ')); } }
console.log(`${passed} of ${tests.length} fighting tests passed`); process.exit(passed === tests.length ? 0 : 1);

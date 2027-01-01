// Fights played in turns, with no screen: the board one walks on, what a thing costs and how likely it is, who goes when, and
// whether a fight comes to an end.      node tests/turns.test.mjs
import assert from 'node:assert/strict'; import fs from 'node:fs';
import { catalog, newWorld, createStore } from '../engine/world.js'; import { playHeadless } from '../engine/play/headless.js';
import { preset } from '../engine/character/character.js'; import { createBoard, CELL } from '../engine/play/board.js'; import { ACTS } from '../engine/play/turns.js'; import { turnerBot } from '../tools/bots.mjs';
const manifest = JSON.parse(fs.readFileSync(new URL('../assets/manifest.json', import.meta.url), 'utf8')), cat = catalog(manifest), tests = []; let passed = 0; const test = (n, f) => tests.push([n, f]);
const world = (things, settings = {}) => { const s = createStore(newWorld('test'), cat); s.apply([{ op: 'set', id: 'world', path: 'characters.fighter', value: preset('fighter') }]); s.apply([...Object.entries({ 'game.turns': true, ...settings }).map(([k, v]) => ({ op: 'set', id: 'world', path: 'settings.' + k, value: v })), ...things.map((entity) => ({ op: 'add', entity }))]); assert.equal(s.list().length, things.length, 'every thing was taken'); return s.doc; };
const box = (name, pos, size) => ({ kind: 'shape:box', name, pos, body: 'fixed', p: { size } });
const me = (o = {}, c = {}) => ({ kind: 'figure:fighter', name: 'Me', pos: [0, 0, 0], rot: [0, 180, 0], ...o, c: { player: {}, walk: { pace: 4, jump: 0 }, health: { hp: 10 }, shoot: { damage: 2, range: 20 }, ...c } });
const foe = (o = {}, c = {}) => ({ kind: 'figure:fighter', name: 'Foe', pos: [0, 0, -6], rot: [0, 0, 0], ...o, c: { walk: { pace: 3 }, health: { hp: 6, counts: true }, bot: { mode: 'guard', sight: 14, damage: 1 }, ...c } });
const play = (doc, o) => playHeadless(doc, manifest, o), of = (run, t) => run.events.filter((e) => e.type === t), who = (G, name) => [...G.things.values()].find((x) => x.e.name === name);
const until = (run, f, seconds = 30, input = {}) => { for (let n = 0; n < seconds * 60; n++) { if (f()) return n / 60; run.step(typeof input === 'function' ? input() : input); } assert.fail('waited ' + seconds + ' s for: ' + f); };
const ready = (F) => () => F.on && F.state().ready;

test('the board: round a wall, not through it; through a door 80 cm wide; not up onto a table', async () => {
  const run = await play(world([me({ pos: [0, 0, 3] }), box('Left', [-3.4, 0, 0], [6, 2.6, 0.15]), box('Right', [3.4, 0, 0], [6, 2.6, 0.15]), box('Table', [2, 0, 3], [1.2, 0.75, 1.2])], { 'game.turns': false }), { seconds: 0.1 }), B = createBoard(run.P), R = B.reach([0, 0.03, 3], 9, []);
  const p = R.path(0, -3); assert.ok(p && p.metres < 6.3, 'straight through the door: ' + p?.metres); const q = R.path(-3, -2); assert.ok(q && q.metres > 5.9 && q.metres < 8 && q.points.length >= 3, 'round to the other side: ' + JSON.stringify(q)); for (const [x, , z] of q.points) assert.ok(Math.abs(z) > 0.3 || Math.abs(x) < 0.2, 'not in the wall ' + [x, z]);
  assert.equal(R.near(2, 3, 0.3), null, 'the table is not stood on'); assert.equal(R.near(-3, 0, 0.1), null, 'nor the wall'); for (const n of R.squares) assert.ok(n.d <= 9);
  const far = Math.max(...R.squares.filter((n) => n.z > 2.9 && n.z < 3.1 && n.x < 0).map((n) => -n.x)); assert.ok(far > 8.5 && far <= 9, 'as far as asked: ' + far);
  const S = B.reach([0, 0.03, 3], 9, [[0, 0, 0.3]]); assert.equal(S.path(0, -3), null, 'somebody in the door stops the way'); assert.ok(R.edge().length > 40 && CELL === 0.25);
});
test('nothing happens until somebody sees the player; then everybody holds still and one goes at a time', async () => {
  const run = await play(world([me({ pos: [0, 0, 4] }), box('Wall', [0, 0, -2], [8, 2.6, 0.2]), foe()]), { seconds: 3 }), F = run.G.turns; assert.ok(F && !F.on, 'a wall between: no fight'); assert.equal(of(run, 'fight').length, 0);
  until(run, () => F.on, 12, { move: [1, 0.75] }); const s = F.state(); assert.equal(s.round, 1); assert.equal(s.order.length, 2); assert.ok(s.order.some((o) => o.mine) && s.order.filter((o) => o.now).length === 1);
  until(run, ready(F)); const f = who(run.G, 'Foe').walker, x = f.x, z = f.z; for (let i = 0; i < 180; i++) run.step(); assert.ok(Math.hypot(f.x - x, f.z - z) < 0.01, 'whoever is not up stands still'); assert.equal(F.points, 8, 'thinking costs nothing');
});
test('a metre is a point, by a tap or by the stick, and with none left one stands', async () => {
  const run = await play(world([me({ pos: [0, 0, 0] }, { turn: { first: 10 } }), foe({ pos: [0, 0, -12] })]), { seconds: 0.5 }), F = run.G.turns, W = run.G.player.walker; until(run, ready(F));
  const look = F.look([3, 0, 0]); assert.ok(Math.abs(look.walk - 3) < 0.2, 'three metres: ' + look.walk); assert.equal(F.tap([3, 0, 0]), true, 'a second tap goes'); until(run, ready(F), 10); assert.ok(Math.hypot(W.x - 3, W.z) < 0.2, 'there: ' + [W.x, W.z]); assert.ok(Math.abs(F.points - 5) < 0.3, 'five left: ' + F.points);
  for (let i = 0; i < 60 * 6; i++) run.step({ move: [1, 0] }); assert.ok(F.points < 0.05 && W.x > 7.4 && W.x < 8.6, 'the rest by the stick: ' + [F.points, W.x]); assert.equal(F.tap([W.x - 1, 0, 0]), false); assert.ok(F.on && F.state().mine, 'the turn is still theirs to end');
  F.end(); assert.ok(!F.state().mine); until(run, ready(F), 40); assert.equal(F.points, 8, 'full again'); assert.equal(F.state().round, 2);
});
test('cover: a wall as high as the chest hides most, a table some, a wall all; and the odds follow', async () => {
  const at = async (h) => { const run = await play(world([me({}, { turn: { first: 10, aim: 80 } }), foe(), ...(h ? [box('Cover', [0, 0, -5], [2, h, 0.2])] : [])], {}), { seconds: 0.5 }), G = run.G, F = G.turns, O = who(G, 'Foe'); return h > 2 ? F.offer(G.player, O, 'shoot') : (until(run, ready(F)), F.offer(G.player, O, 'shoot')); };
  const open = await at(0), low = await at(0.8), chest = await at(1.25), wall = await at(2.6); assert.equal(open.cover, 0); assert.equal(open.chance, 74); assert.ok(low.cover > 0.2 && low.cover < 0.5, 'a table: ' + low.cover); assert.ok(chest.cover > 0.6 && chest.cover < 0.8, 'chest high: ' + chest.cover); assert.equal(wall.can, false); assert.equal(wall.why, 'Out of sight');
  assert.ok(open.chance > low.chance && low.chance > chest.chance && chest.chance > 20, [open, low, chest].map((o) => o.chance).join());
});
test('as likely as it says: over many shots the hits come out as often as promised', async () => {
  const run = await play(world([me({}, { turn: { first: 10, points: 30, aim: 60 }, health: { hp: 1000 } }), foe({}, { health: { hp: 1000 }, turn: { points: 2 } })]), { seconds: 0.5 }), F = run.G.turns; let said = 0, n = 0;
  while (n < 140) { until(run, ready(F), 60); const a = F.state().acts.find((o) => o.kind === 'shoot'); if (!a.can) { F.end(); continue; } said += a.chance; assert.equal(F.act(), true); n++; }
  until(run, ready(F), 60); const odds = run.events.filter((e) => e.type === 'odds' && e.id === who(run.G, 'Foe').id), hits = odds.filter((e) => e.hit).length; assert.equal(odds.length, n); assert.ok(Math.abs(hits / n - said / n / 100) < 0.12, `${hits} of ${n} hit, at ${Math.round(said / n)} in a hundred`);
  assert.equal(who(run.G, 'Foe').hp, 1000 - hits * 2, 'each hit cost what a shot costs');
});
test('a blow walks up first, and costs the walk as well; what cannot be paid is not done', async () => {
  const run = await play(world([me({}, { turn: { first: 10, aim: 99 }, shoot: undefined, fight: {} }), foe({ pos: [0, 0, -3.5] }, { fight: {} })]), { seconds: 0.5 }), F = run.G.turns, W = run.G.player.walker; until(run, ready(F));
  const s = F.state(), a = s.acts.find((o) => o.kind === 'strike'), k = s.acts.find((o) => o.kind === 'kick'); assert.ok(a.can && a.cost > ACTS.strike.cost + 1.9 && a.cost <= 7, JSON.stringify(a)); assert.equal(k.can, a.cost + 2 <= 8, JSON.stringify(k)); const was = F.points; assert.equal(F.choose('strike'), true); assert.equal(F.act(), true);
  until(run, ready(F), 20); assert.ok(W.z < -2 && W.z > -3.2, 'walked up: ' + W.z); assert.ok(Math.abs(was - F.points - a.cost) < 1.2, `cost ${was - F.points}, said ${a.cost}`); assert.ok(of(run, 'odds').length === 1);
  if (F.points < ACTS.strike.cost) assert.equal(F.act(), false, 'no points, no blow');
});
test('they come closer, find a place to shoot from, and spend no more than they have', async () => {
  let worst = 0; const run = await play(world([me({ pos: [0, 0, 5] }, { health: { hp: 60 }, turn: { points: 2 } }), box('Wall', [-1.5, 0, 0], [7, 2.6, 0.2]), foe({ pos: [-3, 0, -5], name: 'Gun' }, { shoot: { damage: 1, range: 12 }, bot: { mode: 'chase', sight: 30, damage: 1 } }), foe({ pos: [5, 0, -6], name: 'Fists' }, { fight: {}, bot: { mode: 'chase', sight: 30, damage: 1 } })]),
    { seconds: 60, input: (G) => { const F = G.turns; worst = Math.min(worst, F.points); return { b: F.on && F.state().ready }; } });
  assert.ok(worst > -1e-6, 'never below nothing: ' + worst); const hurt = of(run, 'hurt').length, shots = of(run, 'shot').length; assert.ok(shots >= 3, 'the one with the gun shoots: ' + shots); assert.ok(of(run, 'odds').length > shots, 'and the other strikes'); assert.ok(hurt >= 2, 'some of it lands: ' + hurt);
});
test('a clock does not run in a turn', async () => {
  const run = await play(world([me({}, { turn: { first: 10 } }), foe(), { kind: 'shape:box', name: 'Clock', pos: [30, 0, 0], body: 'fixed', p: { size: [1, 1, 1] }, c: { timer: { after: 3, does: 'says', text: 'Now' } } }]), { seconds: 10 }); assert.ok(run.G.turns.on); assert.equal(of(run, 'timer').length, 0);
});
test('it ends when nobody is left to fight, and the walk goes on; the same run comes out the same', async () => {
  const doc = world([me({}, { health: { hp: 40 }, turn: { points: 10 } }), foe({ name: 'A', pos: [-2, 0, -6] }), foe({ name: 'B', pos: [2, 0, -6] }), { kind: 'shape:box', name: 'End', pos: [6, 0, 6], body: 'none', p: { size: [1, 1, 1] }, c: { trigger: { action: 'win', reach: 1.2 } } }], { 'game.goal': 'reach' }), go = () => { const bot = turnerBot({ to: [6, 6] }); return play(doc, { seconds: 240, input: (G, t) => bot(G, t) }); }, run = await go(), two = await go();
  assert.equal(run.status, 'won', JSON.stringify([run.time, run.G.turns.state(), of(run, 'defeat').length])); assert.equal(of(run, 'defeat').length, 2); assert.equal(of(run, 'fight').length, 1); assert.equal(of(run, 'fight-over').length, 1); assert.deepEqual([two.time, two.events.length], [run.time, run.events.length]);
});
test('the player can be beaten: down, a life gone, and the fight is over until they are seen again', async () => {
  const run = await play(world([me({ pos: [0, 0, 6] }, { health: { hp: 1 } }), foe({ pos: [0, 0, 0] }, { shoot: { damage: 5, range: 20 }, turn: { points: 12, aim: 99, first: 10 } })], { 'game.lives': 2 }), { seconds: 90, input: (G) => ({ b: G.turns.on && G.turns.state().ready }) }); assert.equal(run.status, 'lost'); assert.equal(of(run, 'down').length, 2); assert.ok(of(run, 'fight').length === 2, 'fights: ' + of(run, 'fight').length);
});
test('without the setting nothing is in turns', async () => { const run = await play(world([me(), foe()], { 'game.turns': false }), { seconds: 2 }); assert.equal(run.G.turns, null); assert.equal(run.hud.turns, null); });
for (const [name, fn] of tests) { try { await fn(); passed++; console.log('  ok  ', name); } catch (e) { console.log('  FAIL', name, '\n      ', String(e.stack || e.message).split('\n').slice(0, 5).join(' ').slice(0, 700)); } }
console.log(`${passed} of ${tests.length} checks of fights in turns passed`); process.exit(passed === tests.length ? 0 : 1);

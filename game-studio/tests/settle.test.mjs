// The settlement's rules, alone: people eat, work and arrive; buildings cost and do what they say; the stages are passed in
// order; and someone who builds sensibly gets a town in a few minutes.    node tests/settle.test.mjs
import assert from 'node:assert/strict';
import { createSettlement, buildMenu, WORKS, STAGES, GOODS } from '../engine/play/settle.js';

let passed = 0; const tests = []; const test = (name, fn) => tests.push([name, fn]);
const run = (T, seconds, dt = 0.25) => { const ev = []; for (let t = 0; t < seconds; t += dt) ev.push(...T.step(dt)); return ev; };
const start = (o = {}) => createSettlement({ stock: { food: 30, wood: 40, stone: 0 }, people: 4, buildings: [{ kind: 'hamlet:house', pos: [0, 0, 0] }, { kind: 'hamlet:field', pos: [10, 0, 0] }], ...o });

test('every building has a name, a cost in things that exist, and says what it does', () => {
  for (const [kind, w] of Object.entries(WORKS)) { assert.ok(kind.startsWith('hamlet:') && w.name && w.note, kind); for (const g in w.cost) assert.ok(GOODS.includes(g) && w.cost[g] > 0, `${kind} costs ${g}`); for (const g in w.makes || {}) assert.ok(GOODS.includes(g)); assert.ok((w.homes || 0) + (w.jobs || 0) + (w.holds || 0) > 0 || kind === 'hamlet:shrine', `${kind} does something`); }
  assert.ok(STAGES.length >= 3 && STAGES[STAGES.length - 1].ask === null); for (const s of STAGES) if (s.ask?.has) assert.ok(WORKS[s.ask.has], s.ask.has);
});

test('people work and eat: two in a field feed themselves and more; with no field the food runs down', () => {
  const T = start(), s0 = T.state(); assert.equal(s0.people, 4); assert.equal(s0.homes, 4); assert.equal(s0.jobs, 2); assert.equal(s0.idle, 2); run(T, 10); const s1 = T.state();
  assert.ok(Math.abs(s1.rates.food - (2 * 0.3 - 4 * 0.06)) < 1e-9, `food ${s1.rates.food} a second`); assert.ok(Math.abs(s1.food - (30 + 10 * 0.36)) < 0.2, `food ${s1.food}`); assert.equal(s1.wood, 40);
  const bare = createSettlement({ stock: { food: 6 }, people: 4, buildings: [{ kind: 'hamlet:house', pos: [0, 0, 0] }] }), ev = run(bare, 60); assert.equal(bare.state().food, 0); assert.ok(ev.filter((e) => e.type === 'leave').length >= 3 && bare.state().people === 1, 'with nothing to eat people leave, but the last one stays');
});

test('a building costs what it says, must be near the rest and not on top of it, and does what it says at once', () => {
  const T = start({ dry: (x, z) => x < 100 }); assert.match(T.canBuild('hamlet:mill', [5, 0, 5]), /Not enough stone/); assert.match(T.canBuild('hamlet:house', [1, 0, 1]), /Too close to the house/); assert.match(T.canBuild('hamlet:house', [80, 0, 0]), /Too far/); assert.match(T.canBuild('hamlet:house', [120, 0, 0]), /Nothing can be built there/); assert.match(T.canBuild('build:wall', [5, 0, 5]), /not something/);
  assert.equal(T.canBuild('hamlet:house', [0, 0, 8]), true); const b = T.build('hamlet:house', [0, 0, 8]); assert.equal(b.kind, 'hamlet:house'); const s = T.state(); assert.equal(s.wood, 28); assert.equal(s.homes, 8); assert.equal(s.buildings, 3);
  assert.equal(typeof T.build('hamlet:shrine', [0, 0, 16]), 'string'); assert.equal(T.state().wood, 28, 'what cannot be built costs nothing');
  const menu = buildMenu(T); assert.equal(menu.length, Object.keys(WORKS).length); assert.ok(menu.find((m) => m.kind === 'hamlet:house').can && !menu.find((m) => m.kind === 'hamlet:shrine').can && /wood 60, stone 50/.test(menu.find((m) => m.kind === 'hamlet:shrine').cost));
});

test('people arrive while there is room and food, a store makes room, and a mill makes the fields give more', () => {
  const T = start(); T.build('hamlet:house', [0, 0, 8]); const ev = run(T, 40); assert.ok(ev.filter((e) => e.type === 'arrive').length >= 2 && T.state().people > 4 && T.state().people <= 8, `people ${T.state().people}`);
  const full = start({ stock: { food: 59, wood: 59, stone: 59 } }); run(full, 60); assert.equal(full.state().cap, 60); assert.ok(full.state().food <= 60); full.has.wood = 60; full.build('hamlet:store', [0, 0, 8]); assert.equal(full.state().cap, 160);
  const a = start({ stock: { food: 30, wood: 100, stone: 100 } }), b = start({ stock: { food: 30, wood: 100, stone: 100 } }); b.build('hamlet:mill', [0, 0, 8]); a.step(1); b.step(1);
  assert.ok(Math.abs(b.state().rates.food - (2 * 0.3 * 1.5 - 4 * 0.06)) < 1e-9 && b.state().rates.food > a.state().rates.food, 'the mill lifts the fields (its own two jobs find nobody free yet)');
});

// someone who builds sensibly: whatever the settlement is short of, as soon as it can be paid for
function settler(T, spot) { const s = T.state(), want = (kind) => { const p = spot(); return T.canBuild(kind, p) === true ? T.build(kind, p) : null; };
  if (s.rates.food < 0.15 || s.food < 12 + s.people) return want('hamlet:field'); if (s.wood >= s.cap - 5 || s.food >= s.cap - 5) return want('hamlet:store');
  if (s.people >= s.homes) return want('hamlet:house'); if (T.count('hamlet:workshop') < 2 + Math.floor(s.people / 12)) return want('hamlet:workshop'); if (T.count('hamlet:mine') < 1 + Math.floor(s.people / 14)) return want('hamlet:mine');
  if (s.stageIndex >= 1 && !T.count('hamlet:mill')) return want('hamlet:mill'); if (s.stageIndex >= 1 && !T.count('hamlet:kiln')) return want('hamlet:kiln'); if (s.stageIndex >= 2 && !T.count('hamlet:shrine')) return want('hamlet:shrine');
  if (s.idle > 1) return want(s.rates.food < 0.5 ? 'hamlet:field' : 'hamlet:workshop'); return null; }
test('built sensibly, a hamlet becomes a village and then a town, in minutes and not hours; and the same game played twice is the same', () => {
  const play = () => { const T = start(); let k = 0; const spot = () => { const ring = Math.floor(Math.sqrt(k)) + 1, a = k * 2.399963; k++; return [Math.cos(a) * ring * 6.5 + 4, 0, Math.sin(a) * ring * 6.5 + 4]; }, log = [];
    for (let t = 0; t < 1500 && !T.won; t += 0.5) { for (const e of T.step(0.5)) if (e.type === 'stage' || e.type === 'won') log.push(`${e.name} at ${Math.round(T.time)} s`); if (Math.round(t * 2) % 4 === 0) settler(T, spot); } return { T, log }; };
  const { T, log } = play(), s = T.state(); assert.ok(T.won, `not won after ${Math.round(T.time)} s: ${JSON.stringify(s).slice(0, 300)}`); assert.deepEqual(log.map((l) => l.split(' ')[0]), ['Village', 'Town', 'Kawabe', 'Kawabe']);
  assert.ok(T.time > 150 && T.time < 900, `won in ${Math.round(T.time)} s`); assert.ok(s.people >= 28 && T.count('hamlet:shrine') === 1 && T.count('hamlet:mill') === 1); assert.equal(play().log.join(), log.join()); console.log('     ' + log.join(', ') + `; ${s.buildings} buildings, ${s.people} people`);
});

test('doing nothing gets nowhere, and a finished town stays finished', () => {
  const T = start(); run(T, 600); assert.equal(T.state().stage, 'Hamlet'); assert.ok(T.state().people <= 4);
  const W = createSettlement({ stock: { food: 500, wood: 500, stone: 500 }, people: 30, buildings: [{ kind: 'hamlet:mill', pos: [0, 0, 0] }, { kind: 'hamlet:shrine', pos: [9, 0, 0] }] }); const ev = W.step(0.5); assert.ok(W.won && ev.some((e) => e.type === 'won')); assert.deepEqual(W.step(5), []); assert.match(W.canBuild('hamlet:house', [0, 0, 9]), /finished/);
});

for (const [name, fn] of tests) { try { await fn(); passed++; console.log('  ok', name); } catch (err) { console.log('  FAIL', name, '\n   ', String(err.message || err).split('\n').slice(0, 5).join('\n    ')); } }
console.log(`${passed} of ${tests.length} settlement tests passed`); process.exit(passed === tests.length ? 0 : 1);

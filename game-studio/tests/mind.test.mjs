// Minds: the networks on ruv-FANN's WebAssembly and their plain twin give the same answers to the same network, both learn, and
// what one has learned the other can use.    node tests/mind.test.mjs
import assert from 'node:assert/strict';
import { createNets, denseJson, fits, SCHEMA } from '../engine/mind/net.js';

let passed = 0; const tests = []; const test = (name, fn) => tests.push([name, fn]);
const W = await createNets(), P = await createNets({ wasm: false });
const rnd = (seed) => { let s = seed >>> 0; return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; }; };

test('ruv-FANN loads as WebAssembly here, and the plain twin is there without it', () => {
  assert.ok(W.wasm, `the package loaded (${W.backend}) ${W.error}`); assert.match(W.backend, /^ruv-fann wasm/); assert.equal(P.backend, 'plain'); assert.equal(P.wasm, false);
  const j = denseJson([3, 5, 2], ['Tanh', 'Linear'], 7), p = JSON.parse(j); assert.equal(p.schema, SCHEMA); assert.equal(p.layers.length, 2); assert.equal(p.layers[0].weights.length, 15); assert.ok(fits(j, [3, 5, 2])); assert.ok(!fits(j, [3, 4, 2])); assert.equal(denseJson([3, 5, 2], ['Tanh', 'Linear'], 7), j, 'the same seed, the same network');
});

test('the same network gives the same answers on both, for every kind of layer', () => {
  for (const acts of [['Tanh', 'Tanh'], ['Tanh', 'Linear'], ['Sigmoid', 'Sigmoid'], ['Tanh', 'Sigmoid'], ['Linear', 'Tanh']]) { const sizes = [6, 9, 3], r = rnd(11), j0 = JSON.parse(denseJson(sizes, acts, 5)); for (const l of j0.layers) { l.bias = l.bias.map(() => r() - 0.5); l.steepness = 1; }
    const saved = { json: JSON.stringify(j0), steps: 0, loss: 0 }, a = W.make(sizes, acts, { saved }), b = P.make(sizes, acts, { saved });
    for (let k = 0; k < 20; k++) { const x = Float64Array.from({ length: 6 }, () => r() * 4 - 2), ya = Array.from(a.run(x)), yb = Array.from(b.run(x)); for (let i = 0; i < 3; i++) assert.ok(Math.abs(ya[i] - yb[i]) < 2e-5, `${acts.join('+')}: output ${i} is ${ya[i]} on wasm and ${yb[i]} plain`); }
    a.free(); b.free(); }
});

// something to learn: which way to steer, and how hard to pull, from where the next gate is and how fast one is going
const lesson = (r) => { const turn = r() * 2 - 1, speed = r(), far = r(); return { x: [turn, Math.sin(turn * 3), Math.cos(turn * 3), speed, far, 1], y: [Math.max(-1, Math.min(1, turn * 2)), Math.abs(turn) > 0.5 && speed > 0.5 ? -0.4 : 0.9] }; };
const teach = (m, seed, steps) => { const r = rnd(seed), rows = 32, x = new Float64Array(rows * 6), y = new Float64Array(rows * 2); let first = null, last = 0;
  for (let s = 0; s < steps; s++) { for (let i = 0; i < rows; i++) { const l = lesson(r); x.set(l.x, i * 6); y.set(l.y, i * 2); } last = m.train(x, y, rows); if (first == null) first = last; } m.refresh(); return { first, last }; };
const score = (m, seed) => { const r = rnd(seed); let e = 0; for (let i = 0; i < 400; i++) { const l = lesson(r), o = m.run(Float64Array.from(l.x)); e += (o[0] - l.y[0]) ** 2 + (o[1] - l.y[1]) ** 2; } return e / 800; };

test('both learn: the error falls by more than ten times, and what was learned holds on lessons not seen', () => {
  for (const [N, name] of [[W, 'wasm'], [P, 'plain']]) { const m = N.make([6, 12, 2], ['Tanh', 'Tanh'], { seed: 3, lr: 0.01 }), before = score(m, 99), t = teach(m, 21, 600), after = score(m, 99);
    assert.ok(t.last < t.first / 10, `${name}: loss ${t.first.toFixed(4)} -> ${t.last.toFixed(4)}`); assert.ok(after < before / 8 && after < 0.06, `${name}: error on unseen lessons ${before.toFixed(4)} -> ${after.toFixed(4)}`); assert.equal(m.steps, 600); m.free(); }
});

test('the two learn alike from the same lessons, and what one learned the other can use', () => {
  const a = W.make([6, 12, 2], ['Tanh', 'Tanh'], { seed: 3, lr: 0.01 }), b = P.make([6, 12, 2], ['Tanh', 'Tanh'], { seed: 3, lr: 0.01 }); teach(a, 21, 300); teach(b, 21, 300);
  const ea = score(a, 5), eb = score(b, 5); assert.ok(Math.abs(ea - eb) < 0.01, `after the same 300 steps: wasm ${ea.toFixed(4)}, plain ${eb.toFixed(4)}`);
  const kept = a.dump(); assert.ok(kept.json.length < 4000 && kept.steps === 300 && fits(kept.json, [6, 12, 2]), `kept in ${kept.json.length} characters`);
  const c = P.make([6, 12, 2], ['Tanh', 'Tanh'], { saved: kept }), d = W.make([6, 12, 2], ['Tanh', 'Tanh'], { saved: b.dump() });
  assert.ok(Math.abs(score(c, 5) - ea) < 2e-4, 'the plain twin drives as the wasm one learned'); assert.ok(Math.abs(score(d, 5) - eb) < 2e-4, 'and the other way round'); assert.equal(c.steps, 300);
  const wrong = P.make([6, 8, 2], ['Tanh', 'Tanh'], { saved: kept, seed: 2 }); assert.equal(wrong.steps, 0, 'a saved mind of another shape is not used: it starts afresh');
  for (const m of [a, b, c, d, wrong]) m.free();
});

// ---- a mind in a game: the circuit's white car, raced with no screen
const { default: fs } = await import('node:fs'); const { catalog, createStore } = await import('../engine/world.js'); const { playHeadless } = await import('../engine/play/headless.js'); const { template } = await import('../games/index.js'); const { createDriver, see, SHAPE } = await import('../engine/mind/driver.js');
const manifest = JSON.parse(fs.readFileSync(new URL('../assets/manifest.json', import.meta.url), 'utf8')), cat = catalog(manifest);
const circuit = (ops = []) => { const s = createStore(template('circuit').make(cat), cat), white = s.doc.order.find((id) => s.doc.entities[id].name === 'White car'); if (ops.length) s.apply(ops.map((o) => ({ op: 'set', id: white, ...o }))); return { doc: s.doc, white }; };
const drive = (G) => G.pilot() || {};

test('a driver is taught by being shown, forgets nothing of the last four laps, and is trusted only once it has earned it', () => {
  const D = createDriver(P, { seed: 3 }), r = rnd(5), eye = new Float64Array(6); assert.equal(D.trust, 0); assert.equal(SHAPE.keep * SHAPE.every / 60 > 90, true, 'its memory is longer than a lap and a half');
  const teacher = (turn, sp) => [Math.max(-1, Math.min(1, -turn * 2.2)), Math.abs(turn) > 0.5 && sp > 9 ? 0 : Math.abs(turn) > 0.5 ? 0.55 : 1];
  for (let i = 0; i < 200; i++) { const turn = r() * 2 - 1, sp = r() * 28; D.watch(see(eye, turn, sp, 28, 40), ...teacher(turn, sp)); } assert.equal(D.trust, 0, 'two hundred lessons are not enough to be given the wheel');
  for (let i = 0; i < 6000; i++) { const turn = r() * 2 - 1, sp = r() * 28; D.watch(see(eye, turn, sp, 28, 40), ...teacher(turn, sp)); }
  assert.ok(D.trust > 0.8 && D.right >= 0.9, `after six thousand: trust ${D.trust.toFixed(2)}, ${D.right * 10} of ten plain cases right, loss ${D.mind.loss.toFixed(4)}`); assert.equal(D.lessons, 6200);
  const left = D.drive(see(eye, 0.4, 10, 28, 40)), right = D.drive(see(eye, -0.4, 10, 28, 40)), ahead = D.drive(see(eye, 0, 10, 28, 40));
  assert.ok(left[0] < -0.5 && right[0] > 0.5 && Math.abs(ahead[0]) < 0.25 && ahead[1] > 0.7, `gate to the left: steer ${left[0].toFixed(2)}; to the right: ${right[0].toFixed(2)}; ahead: ${ahead.map((v) => v.toFixed(2))}`);
  const kept = D.dump(), again = createDriver(W, { saved: kept }); assert.ok(kept.length < 4000); assert.ok(Math.abs(again.trust - D.trust) < 0.02 && Math.abs(again.drive(see(eye, 0.4, 10, 28, 40))[0] - left[0]) < 1e-3, 'kept as text and read back on the other backend, it drives the same'); D.free(); again.free();
});

test('a teacher whose hands are all or nothing (a keyboard) is learned from just the same, and one who steers away from the gate is not trusted', () => {
  const eye = new Float64Array(6), keys = createDriver(P, { seed: 4 }), r = rnd(8);
  for (let i = 0; i < 9000; i++) { const turn = r() * 2 - 1, sp = r() * 28; keys.watch(see(eye, turn, sp, 28, 40), r() < Math.min(1, Math.abs(turn) * 2.5) ? -Math.sign(turn) : 0, r() < 0.85 ? 1 : 0); }      // (taps: the key is down more of the time the further off the gate is)
  assert.ok(keys.mind.loss > 0.06, `it never copies such hands closely (loss ${keys.mind.loss.toFixed(3)})`); assert.ok(keys.trust > 0.8, `and is trusted all the same: ${keys.right * 10} of ten right, trust ${keys.trust.toFixed(2)}`);
  const wrong = createDriver(P, { seed: 4 }), r2 = rnd(8); for (let i = 0; i < 9000; i++) { const turn = r2() * 2 - 1, sp = r2() * 28; wrong.watch(see(eye, turn, sp, 28, 40), turn > 0 ? 1 : -1, 1); }
  assert.ok(wrong.mind.loss < 0.05, 'the wrong way is learned as well as the right one'); assert.ok(wrong.trust < 0.1, `and earns nothing: trust ${wrong.trust.toFixed(2)}`); keys.free(); wrong.free();
});

for (const [N, name] of [[W, 'ruv-FANN WebAssembly'], [P, 'the plain twin']]) test(`on ${name}: the white car watches the player, learns, and is given the wheel as that earns trust`, async () => {
  const { doc, white } = circuit(); let seen = [], hands = 0;
  const run = await playHeadless(doc, manifest, { seconds: 60, minds: N, input: (G, t) => { const m = G.minds()[0]; if (Math.round(t * 60) % 600 === 0) seen.push(m.trust); hands = Math.max(hands, m.hands); return drive(G); } }), m = run.G.minds()[0];
  assert.equal(run.G.minds().length, 1); assert.equal(m.id, white); assert.equal(m.learns, 'player'); assert.equal(m.backend, N.backend);
  assert.ok(m.lessons > 3000, `${m.lessons} lessons in a minute of the player\u2019s driving`); assert.ok(m.steps > 600); assert.equal(seen[0], 0, 'it starts knowing nothing'); assert.ok(m.trust > 0.4 && hands > 0.4, `trust ${m.trust.toFixed(2)}; it has had the wheel as far as ${hands.toFixed(2)}`);
  assert.ok(m.saves <= 4, `the pilot had to take the wheel ${m.saves} times`); assert.ok(run.G.things.get(white).lap >= 1, 'and it is still racing: a lap or two behind it');
  assert.deepEqual(Object.keys(run.hud.mind).sort(), ['lessons', 'name', 'trust']); assert.equal(run.hud.mind.name, 'White car');
  const keep = run.G.keep(); assert.deepEqual(Object.keys(keep), [white]); assert.ok(keep[white].length < 4000 && JSON.parse(keep[white]).steps === m.steps);
  // kept in the world, it starts the next race already trusted, and can race without being taught any more
  const next = circuit([{ path: 'c.mind.keep', value: keep[white] }, { path: 'c.mind.learns', value: 'nothing' }]), run2 = await playHeadless(next.doc, manifest, { seconds: 45, minds: N, input: drive }), m2 = run2.G.minds()[0];
  assert.equal(m2.lessons, 0); assert.equal(m2.steps, m.steps, 'it is the same mind'); assert.ok(Math.abs(m2.trust - m.trust) < 0.02); assert.ok(run2.G.things.get(white).lap >= 1, `what it kept is enough to race by: ${run2.G.things.get(white).lap} laps after 45 s`);
  assert.deepEqual(run2.G.keep(), {}, 'and having learned nothing new, there is nothing new to keep');
});

test('a car set to learn from the pilot is taught by its own second driver; with no minds given, a Mind car is an ordinary rival', async () => {
  const p = circuit([{ path: 'c.mind.learns', value: 'pilot' }]), run = await playHeadless(p.doc, manifest, { seconds: 40, minds: P, input: () => ({}) }), m = run.G.minds()[0];      // (the player does not move at all)
  assert.ok(m.lessons > 2000 && m.trust > 0.4, `${m.lessons} lessons, trust ${m.trust.toFixed(2)}, with the player parked`);
  const none = circuit(), plain = await playHeadless(none.doc, manifest, { seconds: 40, input: drive }); assert.deepEqual(plain.G.minds(), []); assert.equal(plain.hud.mind, null); assert.ok(plain.G.things.get(none.white).lap >= 1);
});

for (const [name, fn] of tests) { try { await fn(); passed++; console.log('  ok', name); } catch (err) { console.log('  FAIL', name, '\n   ', String(err.message || err).split('\n').slice(0, 5).join('\n    ')); } }
console.log(`${passed} of ${tests.length} mind tests passed (${W.backend})`); process.exit(passed === tests.length ? 0 : 1);

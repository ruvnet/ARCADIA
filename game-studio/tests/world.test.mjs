// The world document and its commands. node tests/world.test.mjs
import fs from 'node:fs'; import assert from 'node:assert/strict';
import { catalog, newWorld, createStore, repair, summarize, normalize, FORMAT } from '../engine/world.js';
import { createTerrain, LANDS } from '../engine/terrain.js';
const man = JSON.parse(fs.readFileSync(new URL('../assets/manifest.json', import.meta.url), 'utf8')), cat = catalog(man);
let n = 0; const test = (name, fn) => { fn(); n++; console.log('  ok', name); };
const snap = (s) => JSON.stringify({ ...s.doc, entities: Object.fromEntries(Object.keys(s.doc.entities).sort().map((k) => [k, s.doc.entities[k]])) });      // what the document says, whatever order its keys were written in

test('catalog lists models, kit kinds and figures', () => { assert.ok(cat.kinds['asset:forklift'].size); assert.ok(cat.kinds['shape:box'].params.size); assert.ok(cat.kinds['figure:wayfarer']); assert.equal(cat.kinds['asset:cone'].body, 'dynamic'); });
test('add fills in every default and gives an id', () => {
  const s = createStore(newWorld('t'), cat); const [op] = s.apply([{ op: 'add', entity: { kind: 'shape:box', pos: [1, 0, 2] } }]);
  const e = s.get(op.id); assert.equal(e.id, 'e1'); assert.deepEqual(e.pos, [1, 0, 2]); assert.deepEqual(e.rot, [0, 0, 0]); assert.deepEqual(e.p.size, [1, 1, 1]); assert.equal(e.p.mat, 'plain'); assert.equal(e.body, 'dynamic'); assert.equal(e.name, 'Box'); assert.deepEqual(s.doc.order, ['e1']);
});
test('values are clamped to their limits and wrong types fall back', () => {
  const s = createStore(newWorld('t'), cat); const [op] = s.apply([{ op: 'add', entity: { kind: 'shape:box', pos: [1e9, 'x', 0], p: { size: [0, 5, -3], mat: 'cheese', color: 'red' } } }]);
  const e = s.get(op.id); assert.deepEqual(e.pos, [5000, 0, 0]); assert.deepEqual(e.p.size, [0.05, 5, 0.05]); assert.equal(e.p.mat, 'plain'); assert.equal(e.p.color.length, 3);
  s.apply([{ op: 'set', id: e.id, path: 'scale', value: 9 }]); assert.equal(s.get(e.id).scale, 1, 'kit shapes take their size from settings, not scale');
});
test('unknown kinds, ids and settings are refused with a plain message', () => {
  const s = createStore(newWorld('t'), cat);
  assert.throws(() => s.apply([{ op: 'add', entity: { kind: 'asset:unicorn' } }]), /unknown kind/); assert.throws(() => s.apply([{ op: 'remove', id: 'e99' }]), /nothing has the id/);
  s.apply([{ op: 'add', entity: { kind: 'shape:ball' } }]); assert.throws(() => s.apply([{ op: 'set', id: 'e1', path: 'p.wings', value: 2 }]), /no setting called/); assert.throws(() => s.apply([{ op: 'set', id: 'e1', path: 'kind', value: 'shape:box' }]), /cannot be set/);
  assert.throws(() => s.apply([{ op: 'set', id: 'world', path: 'settings.cheese', value: 1 }]), /no setting/);
});
test('a batch is all or nothing', () => {
  const s = createStore(newWorld('t'), cat); s.apply([{ op: 'add', entity: { kind: 'asset:cone' } }]); const before = snap(s), steps = s.undoStack.length;
  assert.throws(() => s.apply([{ op: 'set', id: 'e1', path: 'pos', value: [3, 0, 3] }, { op: 'add', entity: { kind: 'asset:pallet' } }, { op: 'remove', id: 'nope' }]));
  assert.equal(snap(s), before); assert.equal(s.undoStack.length, steps);
});
test('undo and redo walk the history exactly', () => {
  const s = createStore(newWorld('t'), cat), states = [snap(s)];
  s.apply([{ op: 'add', entity: { kind: 'asset:cone', pos: [1, 0, 1] } }, { op: 'add', entity: { kind: 'asset:tire' } }], { label: 'two' }); states.push(snap(s));
  s.apply([{ op: 'set', id: 'e1', path: 'pos.1', value: 2 }]); states.push(snap(s));
  s.apply([{ op: 'remove', id: 'e1' }]); states.push(snap(s));
  s.apply([{ op: 'set', id: 'world', path: 'settings.hour', value: 18 }, { op: 'order', id: 'e2', index: 0 }]); states.push(snap(s));
  for (let i = states.length - 2; i >= 0; i--) { assert.ok(s.undo()); assert.equal(snap(s), states[i], 'undo to state ' + i); }
  assert.equal(s.undo(), null);
  for (let i = 1; i < states.length; i++) { assert.ok(s.redo()); assert.equal(snap(s), states[i], 'redo to state ' + i); }
  assert.equal(s.redo(), null);
});
test('a removed thing comes back in its place with everything it had', () => {
  const s = createStore(newWorld('t'), cat); s.apply([{ op: 'add', entity: { kind: 'asset:cone' } }, { op: 'add', entity: { kind: 'shape:box', p: { size: [2, 3, 4] }, c: { pickup: { amount: 5 } } } }, { op: 'add', entity: { kind: 'asset:tire' } }]);
  const before = snap(s); s.apply([{ op: 'remove', id: 'e2' }]); assert.deepEqual(s.doc.order, ['e1', 'e3']); s.undo(); assert.equal(snap(s), before);
});
test('a drag folds into one undo step', () => {
  const s = createStore(newWorld('t'), cat); s.apply([{ op: 'add', entity: { kind: 'asset:cone' } }]); const start = snap(s);
  for (let i = 1; i <= 30; i++) s.apply([{ op: 'set', id: 'e1', path: 'pos', value: [i * 0.1, 0, i * 0.2] }], { merge: 'drag-1' });
  s.mark(); s.apply([{ op: 'set', id: 'e1', path: 'pos', value: [9, 0, 9] }], { merge: 'drag-1' });
  assert.equal(s.undoStack.length, 3); s.undo(); assert.deepEqual(s.get('e1').pos, [3, 0, 6]); s.undo(); assert.equal(snap(s), start); s.redo(); assert.deepEqual(s.get('e1').pos, [3, 0, 6]);
});
test('components and nested settings can be set and removed', () => {
  const s = createStore(newWorld('t'), cat); s.apply([{ op: 'add', entity: { kind: 'shape:box' } }]);
  s.apply([{ op: 'set', id: 'e1', path: 'c.pickup', value: { amount: 3 } }]); assert.deepEqual(s.get('e1').c.pickup, { give: 'score', amount: 3, keep: false, picture: '', reach: 0.9, respawn: 0, then: 'nothing', thing: '' });      // a behaviour is made whole from its defaults
  s.apply([{ op: 'set', id: 'e1', path: 'c.pickup.amount', value: 7 }]); assert.equal(s.get('e1').c.pickup.amount, 7);
  s.apply([{ op: 'set', id: 'e1', path: 'c.pickup', value: null }]); assert.equal(s.get('e1').c.pickup, undefined); s.undo(); assert.equal(s.get('e1').c.pickup.amount, 7);
  s.apply([{ op: 'set', id: 'e1', path: 'c.spin.speed', value: 99999 }]); assert.deepEqual(s.get('e1').c.spin, { speed: 1440, axis: 'y' }); s.undo(); assert.equal(s.get('e1').c.spin, undefined);      // one setting of a behaviour it does not have yet adds the behaviour; undo takes the whole of it away
  assert.throws(() => s.apply([{ op: 'set', id: 'e1', path: 'c.flies', value: {} }]), /no behaviour called "flies"/); assert.throws(() => s.apply([{ op: 'set', id: 'e1', path: 'c.pickup.score', value: 1 }]), /no setting called "score"/);
  assert.throws(() => s.apply([{ op: 'add', entity: { kind: 'shape:box', c: { health: { hitpoints: 3 } } } }]), /no setting called "hitpoints"/);
  s.apply([{ op: 'set', id: 'world', path: 'settings.game.goal', value: 'collect' }, { op: 'set', id: 'world', path: 'settings.game.target', value: 5 }]); assert.equal(s.doc.settings.game.goal, 'collect'); assert.equal(s.doc.settings.game.target, 5); s.undo(); assert.equal(s.doc.settings.game.goal, 'none');
  s.apply([{ op: 'set', id: 'e1', path: 'p.size.1', value: 2.5 }]); assert.deepEqual(s.get('e1').p.size, [1, 2.5, 1]); s.apply([{ op: 'set', id: 'e1', path: 'p.size.1', value: 9999 }]); assert.deepEqual(s.get('e1').p.size, [1, 200, 1]);
  s.apply([{ op: 'set', id: 'world', path: 'settings.look.snow', value: 0.4 }]); assert.equal(s.doc.settings.look.snow, 0.4); s.apply([{ op: 'set', id: 'world', path: 'meta.name', value: 'Winter yard' }]); assert.equal(s.doc.meta.name, 'Winter yard');
});
test('listeners hear what changed', () => {
  const s = createStore(newWorld('t'), cat), heard = []; s.on((c) => heard.push([...c.ids].join(','), c.source || 'hand'));
  s.apply([{ op: 'add', entity: { kind: 'asset:cone' } }], { source: 'claude' }); s.apply([{ op: 'set', id: 'e1', path: 'rot.1', value: 90 }]); s.undo();
  assert.deepEqual(heard, ['e1', 'claude', 'e1', 'hand', 'e1', 'undo']);
});
test('land by the sea: dead level where one builds, sheer at the quay, deep water beyond, hills inland, carved or not', () => {
  for (const erosion of [0, 1]) for (const seed of [1, 9, 23]) { const lvl = 26, T = createTerrain({ type: 'meadow', land: 'coast', size: 520, relief: 28, scale: 90, level: lvl, seed, water: true, erosion, gullies: 26 }); assert.equal(T.sea, true); assert.ok(T.water < -0.5);
    for (let x = -lvl * 4.8; x <= lvl - 3; x += 4) for (let z = -lvl * 3.3; z <= lvl * 3.3; z += 4) assert.ok(Math.abs(T.heightAt(x, z)) < 0.01, `level at ${x}, ${z}: ${T.heightAt(x, z)}`);
    for (let z = -lvl * 3; z <= lvl * 3; z += 7) { assert.ok(T.heightAt(lvl + 5.5, z) < T.water - 2.5, 'a ship can lie there'); assert.ok(T.heightAt(lvl + 60, z) < T.water - 6); }
    let hill = 0; for (let x = -250; x < -140; x += 6) for (let z = -250; z <= 250; z += 6) hill = Math.max(hill, T.heightAt(x, z)); assert.ok(hill > 6, 'hills behind it: ' + hill.toFixed(1)); }
});
test('repair mends a damaged document and says what it did', () => {
  const bad = { format: 'nope', settings: { hour: 99, look: { fog: -1 } }, entities: { a: { kind: 'asset:cone', pos: [0, 'up', 0] }, b: { kind: 'asset:ghost' }, c: { kind: 'shape:box', p: { size: [1, 1], wings: 2 } } }, order: ['c', 'zzz', 'a'] };
  const { doc, problems } = repair(bad, cat); assert.equal(doc.format, FORMAT); assert.equal(doc.settings.hour, 24); assert.equal(doc.settings.look.fog, 0); assert.deepEqual(doc.order, ['c', 'a']); assert.deepEqual(doc.entities.c.p.size, [1, 1, 1]);
  assert.ok(problems.length >= 5); assert.ok(problems.some((p) => /unknown kind/.test(p.message))); assert.equal(repair(doc, cat).problems.length, 0, 'a repaired document is clean');
});
test('the summary is one short line a thing', () => {
  const s = createStore(newWorld('t'), cat); s.apply([{ op: 'add', entity: { kind: 'asset:forklift', pos: [7.6, 0, -1.5], rot: [0, -126.05, 0] } }, { op: 'add', entity: { kind: 'shape:box', body: 'fixed' } }]);
  const text = summarize(s.doc, cat); assert.equal(text.split('\n').length, 2); assert.match(text, /e1 asset:forklift "Pallet stacker" pos 7.6,0,-1.5 rot 0,-126.05,0/); assert.match(text, /e2 shape:box "Box" pos 0,0,0 body fixed/);
});
test('when the land changes shape, things keep their height above it, and undo puts back exactly what was', () => {
  const s = createStore(newWorld('t'), cat); s.apply([{ op: 'add', entity: { kind: 'asset:cone', pos: [40, 0, 30] } }, { op: 'add', entity: { kind: 'asset:crate', pos: [40, 0.46, 30] } }, { op: 'add', entity: { kind: 'asset:tire', pos: [2, 0, 1] } }, { op: 'add', entity: { kind: 'asset:pallet', pos: [-55, 0.3333333, 70] } }]); s.mark();
  const before = snap(s), flat = createTerrain(s.doc.settings.ground); assert.equal(flat.flat, true); assert.equal(flat.heightAt(40, 30), 0);
  s.apply([{ op: 'set', id: 'world', path: 'settings.ground.land', value: 'hills' }]); const T = createTerrain(s.doc.settings.ground), h = T.heightAt(40, 30);
  assert.ok(Math.abs(h) > 0.2, 'there is a hill or a hollow there: ' + h); assert.ok(Math.abs(s.get('e1').pos[1] - h) < 2e-4, 'the cone went with the ground'); assert.ok(Math.abs(s.get('e2').pos[1] - h - 0.46) < 2e-4, 'and the crate on it by the same');
  assert.equal(s.get('e3').pos[1], 0, 'the middle stays level'); assert.equal(T.heightAt(2, 1), 0);
  // a slider dragged through several values folds into one step, and undo still restores every height it touched along the way
  for (const v of [0.5, 3, 9, 14]) s.apply([{ op: 'set', id: 'world', path: 'settings.ground.relief', value: v }], { merge: 'relief' }); s.mark();
  const T2 = createTerrain(s.doc.settings.ground); assert.ok(Math.abs(s.get('e1').pos[1] - T2.heightAt(40, 30)) < 1e-3); assert.ok(Math.abs(s.get('e4').pos[1] - 0.3333333 - T2.heightAt(-55, 70)) < 1e-3); assert.equal(s.undoStack.length, 3);
  const high = snap(s); s.undo(); assert.equal(s.doc.settings.ground.relief, 6); assert.ok(Math.abs(s.get('e1').pos[1] - h) < 2e-4); s.undo(); assert.equal(snap(s), before, 'back to the flat world, to the digit');
  s.redo(); s.redo(); assert.equal(snap(s), high, 'and forward again to the same hills');
});
test('every kind of land is level in the middle, finite everywhere, and the same each time it is asked', () => {
  for (const land of LANDS) {
    const g = { land, relief: 8, scale: 50, seed: 4, level: 12, size: 300, water: true }, T = createTerrain(g), U = createTerrain(g); let lo = 1e9, hi = -1e9;
    for (let i = 0; i < 2000; i++) { const x = (h2(i, 1) - 0.5) * 300, z = (h2(i, 2) - 0.5) * 300, y = T.heightAt(x, z); assert.ok(Number.isFinite(y), land); assert.equal(y, U.heightAt(x, z)); lo = Math.min(lo, y); hi = Math.max(hi, y); const n = T.normalAt(x, z); assert.ok(Math.abs(Math.hypot(...n) - 1) < 1e-9 && n[1] > 0); }
    if (land !== 'valley') for (const [x, z] of [[0, 0], [5, -6], [-8, 3]]) assert.equal(T.heightAt(x, z), 0, land + ' is level in the middle');
    if (land !== 'flat') { assert.ok(hi - lo > 2, `${land} has relief: ${lo.toFixed(1)}..${hi.toFixed(1)}`); assert.ok(T.water != null && lo < T.water, `${land} has somewhere for water to lie (lowest ${lo.toFixed(2)}, water ${T.water})`); } else assert.equal(T.water, null);
    const f = T.field(); assert.equal(f.heights.length, (f.n + 1) ** 2); assert.equal(f.heights[0], Math.fround(T.heightAt(-150, -150)));
  }
});
test('a name every object answers to is nobody\'s id, kind or setting: a command aimed at one finds nothing and changes nothing', () => {
  const s = createStore(newWorld('Guarded'), cat); s.apply([{ op: 'add', entity: { kind: 'shape:box' } }]); const before = JSON.stringify(s.doc), only = s.doc.order[0];
  assert.equal(s.get('__proto__'), undefined); assert.equal(s.get('constructor'), undefined); assert.equal(s.get('toString'), undefined);
  for (const op of [{ op: 'set', id: '__proto__', path: 'hidden', value: true }, { op: 'remove', id: 'constructor' }, { op: 'remove', id: '__proto__' }, { op: 'add', entity: { kind: 'toString' } }, { op: 'add', entity: { kind: '__proto__' } },
    { op: 'set', id: only, path: 'p.__proto__.polluted', value: 1 }, { op: 'set', id: only, path: 'p.constructor', value: 1 }, { op: 'set', id: only, path: 'c.constructor', value: {} }, { op: 'set', id: only, path: 'c.trigger.__proto__', value: 1 },
    { op: 'set', id: 'world', path: 'settings.constructor', value: 1 }, { op: 'set', id: 'world', path: 'settings.__proto__.polluted', value: 1 }, { op: 'set', id: 'world', path: 'models.constructor', value: { shapes: [] } }, { op: 'set', id: 'world', path: 'characters.constructor', value: { name: 'x' } }])
    assert.throws(() => s.apply([op]), (err) => err instanceof Error && typeof err.message === 'string' && err.message.length > 8 && !/is not a function|Cannot read|undefined/.test(err.message), JSON.stringify(op));
  assert.equal(JSON.stringify(s.doc), before, 'nothing was changed'); assert.equal(({}).hidden, undefined); assert.equal(({}).polluted, undefined); assert.equal(s.doc.order.length, 1);
  const added = s.apply([{ op: 'add', entity: { kind: 'shape:box', id: '__proto__' } }, { op: 'add', entity: { kind: 'shape:box', id: 'constructor' } }]); assert.ok(added.every((o) => /^e\d+$/.test(o.id)), 'such an id is not kept: the thing is given a number');
  const r = repair({ format: 'arcadia.world/1', meta: { name: 7, notes: { toString: 3 } }, entities: JSON.parse('{"__proto__":{"kind":"shape:box"},"constructor":{"kind":"shape:box"},"e1":{"kind":"shape:box"}}'), order: ['e1', 'e1', '__proto__', 'nobody'], models: { constructor: { shapes: [] } }, characters: { constructor: { name: 'x' } } }, catalog(man));
  assert.equal(r.doc.meta.name, 'Untitled world'); assert.equal(r.doc.meta.notes, ''); assert.deepEqual(r.doc.order, ['e1']); assert.deepEqual(Object.keys(r.doc.entities), ['e1']); assert.deepEqual(Object.keys(r.doc.models), []); assert.deepEqual(Object.keys(r.doc.characters), []);
  assert.ok(r.problems.length >= 5 && r.problems.every((q) => typeof q.message === 'string'));
});
await (async (name, fn) => { await fn(); n++; console.log('  ok', name); })('a world keeps its own models and characters: each is set whole, is a kind once set, and cannot be taken away while in use', async () => {
  const { sample } = await import('../engine/model/index.js'), { preset } = await import('../engine/character/character.js');
  const cat2 = catalog(man), S = createStore(newWorld('Made'), cat2), before = JSON.stringify(S.doc);
  S.apply([{ op: 'set', id: 'world', path: 'models.mug', value: sample('mug') }, { op: 'set', id: 'world', path: 'characters.wren', value: preset('wayfarer') }, { op: 'add', entity: { kind: 'model:mug', pos: [1, 0, 0] } }, { op: 'add', entity: { kind: 'figure:wren', pos: [0, 0, 0] } }], { label: 'Made here' });
  assert.equal(cat2.kinds['model:mug'].label, 'Mug'); assert.equal(cat2.kinds['figure:wren'].label, 'Wayfarer'); assert.equal(cat2.kinds['figure:wren'].figure, true);
  const who = S.list().find((e) => e.kind === 'figure:wren'); assert.deepEqual(Object.keys(who.c).sort(), ['health', 'player', 'walk']); assert.equal(who.c.walk.pace, 5.2);      // the abilities came with the figure
  assert.throws(() => S.apply([{ op: 'set', id: 'world', path: 'characters.wren', value: null }]), /remove it first/);
  assert.throws(() => S.apply([{ op: 'set', id: 'world', path: 'models.mug', value: null }]), /remove it first/);
  assert.throws(() => S.apply([{ op: 'set', id: 'world', path: 'characters.villager', value: preset('farmer') }]), /not wayfarer, villager or still/);
  assert.throws(() => S.apply([{ op: 'set', id: 'world', path: 'characters.wren.name', value: 'x' }]), /set whole/);
  assert.throws(() => S.apply([{ op: 'add', entity: { kind: 'figure:nobody', pos: [0, 0, 0] } }]), /kind/);
  S.apply([{ op: 'set', id: 'world', path: 'characters.wren', value: { ...preset('wayfarer'), name: 'Wren', build: { height: 99 } } }]); assert.equal(S.doc.characters.wren.build.height, 2.4); assert.equal(cat2.kinds['figure:wren'].label, 'Wren');
  // the document survives being saved and opened, and a damaged one is mended
  const again = repair(JSON.parse(JSON.stringify(S.doc)), catalog(man)); assert.equal(again.problems.length, 0, JSON.stringify(again.problems)); assert.deepEqual(again.doc.characters, S.doc.characters); assert.deepEqual(again.doc.models, S.doc.models);
  const hurt = JSON.parse(JSON.stringify(S.doc)); hurt.characters['Bad Id'] = preset('child'); hurt.characters.wren.hair.style = 'wig'; const mended = repair(hurt, catalog(man)); assert.ok(!mended.doc.characters['Bad Id']); assert.equal(mended.doc.characters.wren.hair.style, 'short'); assert.ok(mended.problems.length >= 2);
  while (S.undoStack.length) S.undo(); assert.equal(JSON.stringify(S.doc), before); assert.ok(!cat2.kinds['figure:wren'] && !cat2.kinds['model:mug']);
});
function h2(x, y) { const v = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return v - Math.floor(v); }
console.log(`${n} tests passed`);

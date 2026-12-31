// What changed between two worlds, as a patch a server can apply: the patch turns the first into the second, is small for a
// small change, and says so when it does not fit.    node tests/jsonpatch.test.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { diff, apply, same } from '../engine/jsonpatch.js';
import { catalog, createStore } from '../engine/world.js';
import { TEMPLATES } from '../games/index.js';

let passed = 0; const tests = []; const test = (name, fn) => tests.push([name, fn]);
const manifest = JSON.parse(fs.readFileSync(new URL('../assets/manifest.json', import.meta.url), 'utf8')), cat = catalog(manifest);
const round = (a, b) => { const ops = diff(a, b), got = apply(a, ops); assert.deepEqual(got, JSON.parse(JSON.stringify(b)), JSON.stringify(ops).slice(0, 300)); return ops; };
const copy = (v) => JSON.parse(JSON.stringify(v));

test('equal things need no patch; unequal ones get one that turns the first into the second', () => {
  assert.deepEqual(diff({ a: 1, b: [1, 2, { c: 3 }] }, { b: [1, 2, { c: 3 }], a: 1 }), []); assert.ok(same([1, [2, { x: null }]], [1, [2, { x: null }]])); assert.ok(!same({ a: 1 }, { a: 1, b: undefined, c: 2 })); assert.ok(!same([1, 2], { 0: 1, 1: 2 })); assert.ok(!same(null, {}));
  assert.deepEqual(round({ a: 1 }, { a: 2 }), [{ op: 'replace', path: '/a', value: 2 }]);
  assert.deepEqual(round({ a: 1 }, { a: 1, b: { c: [] } }), [{ op: 'add', path: '/b', value: { c: [] } }]);
  assert.deepEqual(round({ a: 1, b: 2 }, { b: 2 }), [{ op: 'remove', path: '/a' }]);
  assert.deepEqual(round({ 'a/b': 1, 'c~d': { e: 1 } }, { 'a/b': 2, 'c~d': { e: 2 } }), [{ op: 'replace', path: '/a~1b', value: 2 }, { op: 'replace', path: '/c~0d/e', value: 2 }]);
  assert.deepEqual(round(1, 'x'), [{ op: 'replace', path: '', value: 'x' }]); round({ a: [1, 2] }, { a: { 0: 1 } }); round([], {}); round({ a: null }, { a: 0 }); round({ a: { b: 1 } }, { a: null });
});

test('a list is patched where it changed: an item added at the end, in the middle, taken out, moved', () => {
  assert.deepEqual(round(['a', 'b'], ['a', 'b', 'c']), [{ op: 'add', path: '/-', value: 'c' }]);
  assert.deepEqual(round(['a', 'b', 'c'], ['a', 'x', 'b', 'c']), [{ op: 'add', path: '/1', value: 'x' }]);
  assert.deepEqual(round(['a', 'b', 'c', 'd'], ['a', 'd']), [{ op: 'remove', path: '/2' }, { op: 'remove', path: '/1' }]);
  assert.equal(round(['a', 'b', 'c', 'd', 'e'], ['a', 'd', 'b', 'c', 'e']).length <= 4, true); round([1, 2, 3], []); round([], [1, 2, 3]); round([{ a: 1 }, { a: 2 }], [{ a: 1 }, { a: 3 }, { a: 2 }]);
  assert.deepEqual(round({ pos: [1, 2, 3] }, { pos: [1, 5, 3] }), [{ op: 'replace', path: '/pos', value: [1, 5, 3] }], 'a position is replaced whole');
  assert.deepEqual(round({ rows: [{ a: 1, b: 1 }, { a: 2, b: 2 }] }, { rows: [{ a: 1, b: 1 }, { a: 2, b: 9 }] }), [{ op: 'replace', path: '/rows/1/b', value: 9 }], 'one field of one row of a long list is all that is sent');
});

test('every change the studio makes to a world is a small patch that turns the old world into the new', () => {
  const s = createStore(TEMPLATES.find((t) => t.id === 'yard').make(cat), cat), size = (ops) => JSON.stringify(ops).length; let before = copy(s.doc);
  const step = (ops, most) => { s.apply(ops); const p = round(before, s.doc); assert.ok(p.length >= 1 && size(p) <= most, `${JSON.stringify(ops).slice(0, 70)} took ${size(p)} bytes: ${JSON.stringify(p).slice(0, 200)}`); before = copy(s.doc); return p; };
  const id = s.doc.order[5];
  step([{ op: 'set', id, path: 'pos', value: [3, 0, 4] }], 90);
  step([{ op: 'set', id: 'world', path: 'settings.hour', value: 19.5 }], 80);
  const add = step([{ op: 'add', entity: { kind: 'item:coin', pos: [1, 0, 1] } }], 500); assert.ok(add.some((o) => o.op === 'add' && o.path === '/order/-'), 'the new thing goes on the end of the order, and the order is not sent again');
  step([{ op: 'remove', id: s.doc.order[9] }], 120);
  step([{ op: 'set', id, path: 'c.health', value: { hp: 4 } }], 220);
  s.undo(); round(before, s.doc); assert.ok(size(diff(before, s.doc)) < 120, 'undo is as small as what it undid');
});

test('one whole world into another, for every pair of templates', () => {
  const docs = TEMPLATES.map((t) => t.make(cat));
  for (let i = 0; i < docs.length; i++) { const a = docs[i], b = docs[(i + 1) % docs.length]; round(a, b); round({}, a); }
});

test('a patch that does not fit says which op and why, and changes nothing', () => {
  const doc = { a: { b: [1, 2] } }, keep = copy(doc);
  for (const [ops, why] of [[[{ op: 'replace', path: '/a/x', value: 1 }], /op 0 .*nothing there/], [[{ op: 'add', path: '/a/b/0', value: 0 }, { op: 'remove', path: '/a/b/7' }], /op 1 .*no such index/], [[{ op: 'remove', path: '/z/y' }], /no such place/], [[{ op: 'move', path: '/a', from: '/b' }], /unknown op/], [[{ op: 'add', path: 'a', value: 1 }], /not a path/], [[{ op: 'remove', path: '' }], /cannot be removed/], [[{ op: 'add', path: '/a/b/9', value: 1 }], /no such index/]])
    assert.throws(() => apply(doc, ops), (e) => why.test(e.message) && Number.isInteger(e.index), JSON.stringify(ops));
  assert.deepEqual(doc, keep); assert.deepEqual(apply(doc, [{ op: 'add', path: '/a/b/-', value: 3 }, { op: 'add', path: '/a/c', value: { d: 1 } }]), { a: { b: [1, 2, 3], c: { d: 1 } } }); assert.deepEqual(doc, keep, 'the document given is left as it was');
});

test('edits made against an older world still fit a newer one when they touch other things, and do not when they touch what is gone', () => {
  const s = createStore(TEMPLATES.find((t) => t.id === 'yard').make(cat), cat), base = copy(s.doc), [a, b] = [s.doc.order[3], s.doc.order[7]];
  s.apply([{ op: 'set', id: a, path: 'pos', value: [9, 0, 9] }]); const mine = diff(base, s.doc);
  const theirs = copy(base); theirs.entities[b].pos = [-9, 0, -9]; theirs.settings.hour = 6;                    // someone else moved another thing and changed the hour
  const merged = apply(theirs, mine); assert.deepEqual(merged.entities[a].pos, [9, 0, 9]); assert.deepEqual(merged.entities[b].pos, [-9, 0, -9]); assert.equal(merged.settings.hour, 6);
  const gone = copy(base); delete gone.entities[a]; gone.order = gone.order.filter((x) => x !== a); assert.throws(() => apply(gone, mine), /no such place|nothing there/);
});

for (const [name, fn] of tests) { try { await fn(); passed++; console.log('  ok', name); } catch (err) { console.log('  FAIL', name, '\n   ', String(err.message || err).split('\n').slice(0, 6).join('\n    ')); } }
console.log(`${passed} of ${tests.length} patch tests passed`); process.exit(passed === tests.length ? 0 : 1);

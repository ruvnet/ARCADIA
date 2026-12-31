// The depot, and the flat tops that let things be set on shelves and tables (tools/pipeline/decks.py).   node tests/depot.test.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { catalog, newWorld, createStore, repair, restAt } from '../engine/world.js';
import { settle, buildSim } from '../engine/sim.js';
import { TEMPLATES } from '../games/index.js';

const manifest = JSON.parse(fs.readFileSync(new URL('../assets/manifest.json', import.meta.url), 'utf8')), cat = catalog(manifest);
let n = 0, total = 0; const test = async (name, fn) => { total++; try { await fn(); n++; console.log('ok  ', name); } catch (e) { console.log('FAIL', name, '\n    ', e.message); process.exitCode = 1; } };
const depot = () => TEMPLATES.find((t) => t.id === 'depot').make(cat);
// where a small cube comes to rest when it is set down at (x, z) just above height y on a model that is bolted down
async function restOn(id, spots) {
  const store = createStore(newWorld('t'), cat); for (const e of store.list()) store.apply([{ op: 'remove', id: e.id }]);
  store.apply([{ op: 'add', entity: { kind: 'asset:' + id, pos: [0, 0, 0], body: 'fixed' } }, ...spots.map(([x, y, z]) => ({ op: 'add', entity: { kind: 'asset:rubiks', pos: [x, y + 0.003, z] } }))]);
  const { P, bodies } = await buildSim(store.doc, manifest, {}); for (let i = 0; i < 200; i++) P.step();
  return [...bodies.values()].filter((b) => b.e.kind === 'asset:rubiks').map((b) => { const t = b.body.translation(); return [t.x, t.y, t.z]; });
}

await test('the depot is made the same way twice, of things the catalogue knows, and needs no repair', () => {
  const a = depot(), b = depot(); assert.deepEqual(a, b); const r = repair(JSON.parse(JSON.stringify(a)), cat); assert.equal(r.problems.length, 0, r.problems.join('; '));
  assert.ok(a.order.length >= 90, `${a.order.length} things`); assert.equal(a.meta.name, 'The depot');
});
await test('everything loose in it is one of NVIDIA\u2019s models, and the racks are bolted down', () => {
  const d = depot(), es = d.order.map((id) => d.entities[id]), loose = es.filter((e) => e.body === 'dynamic');
  assert.ok(loose.length >= 75, `${loose.length} loose things`); for (const e of loose) assert.ok(e.kind.startsWith('asset:'), `${e.name} is a ${e.kind}`);
  const racks = es.filter((e) => e.kind === 'asset:rack'); assert.equal(racks.length, 3); for (const r of racks) assert.equal(r.body, 'fixed');
  const kinds = new Set(loose.map((e) => e.kind)); assert.ok(kinds.size >= 20, `${kinds.size} kinds of model`);
});
await test('it opens with nothing moving, and everything in it at rest within two seconds', async () => {
  const r = await settle(depot(), manifest, { seconds: 4, tolerance: 0.03 }); assert.ok(r.ok, `${r.moved.length} of ${r.bodies} moved: ` + r.moved.slice(0, 5).map((m) => `${m.name} ${m.moved} m`).join(', '));
  assert.ok(r.stillAt != null && r.stillAt < 2, `not everything had come to rest after ${r.seconds} s`);      // (a thing that only trembles is still awake, and costs the physics every frame)
});
await test('the cartons on the racks stand on the shelves themselves, at the height of the deck', () => {
  const d = depot(), es = d.order.map((id) => d.entities[id]), racks = es.filter((e) => e.kind === 'asset:rack'), decks = cat.kinds['asset:rack'].decks;
  assert.equal(decks.length, 2); let on = [0, 0];
  for (const e of es) { if (e.body !== 'dynamic') continue; const r = racks.find((k) => Math.abs(e.pos[0] - k.pos[0]) < 1.9 && Math.abs(e.pos[2] - k.pos[2]) < 1.0); if (!r || e.pos[1] < 0.3) continue;
    const level = decks.findIndex((k) => Math.abs(e.pos[1] - k.y) < 0.004); if (level >= 0) on[level]++; else assert.ok(e.pos[1] > decks[0].y + 0.15 && e.pos[1] < decks[1].y - 0.5, `${e.name} at ${e.pos[1]} is neither on a deck nor on a carton`); }
  assert.ok(on[0] >= 12 && on[1] >= 9, `${on[0]} on the lower shelves, ${on[1]} on the upper`);
});
await test('a rack\u2019s two shelves are flat and where the model shows them: a cube set anywhere on one rests at its height', async () => {
  const decks = cat.kinds['asset:rack'].decks, spots = []; for (const d of decks) for (const fx of [0.05, 0.5, 0.95]) for (const fz of [0.1, 0.5, 0.9]) spots.push([d.x[0] + (d.x[1] - d.x[0]) * fx, d.y, d.z[0] + (d.z[1] - d.z[0]) * fz]);
  const rest = await restOn('rack', spots); rest.forEach((p, i) => { assert.ok(Math.abs(p[1] - spots[i][1]) < 0.004, `set at ${spots[i].map((v) => v.toFixed(2))}, it came to rest at y ${p[1].toFixed(3)}`); assert.ok(Math.hypot(p[0] - spots[i][0], p[2] - spots[i][2]) < 0.02); });
});
await test('a table top holds what is set on it, right to its ends', async () => {
  for (const id of ['coffeetable', 'sidetable', 'table']) { const k = cat.kinds['asset:' + id]; if (!k) continue; assert.ok(k.decks && k.decks.length >= 1, id + ' has no deck'); const d = k.decks[k.decks.length - 1], spots = [];
    for (const fx of [0.08, 0.5, 0.92]) for (const fz of [0.15, 0.5, 0.85]) spots.push([d.x[0] + (d.x[1] - d.x[0]) * fx, d.y, d.z[0] + (d.z[1] - d.z[0]) * fz]);
    const rest = await restOn(id, spots); rest.forEach((p, i) => assert.ok(Math.abs(p[1] - d.y) < 0.004, `${id}: set at ${spots[i].map((v) => v.toFixed(2))}, it came to rest at y ${p[1].toFixed(3)}`)); }
});
await test('Set down finds the shelf or table beneath a thing, however the model is turned or sized, and physics agrees', async () => {
  const store = createStore(newWorld('t'), cat); for (const e of store.list()) store.apply([{ op: 'remove', id: e.id }]);
  store.apply([{ op: 'add', entity: { kind: 'asset:rack', pos: [10, 0, 5], rot: [0, 90, 0], body: 'fixed', name: 'Rack' } }, { op: 'add', entity: { kind: 'asset:coffeetable', pos: [-3, 0, 0], rot: [0, 30, 0], scale: 1.5, body: 'fixed', name: 'Table' } }]);
  const cases = [[10.5, 6.5, 9, 2.3816, 'Rack'], [10.5, 6.5, 1.2, 0.506, 'Rack'], [10.5, 6.5, 0.2, 0, null], [12.5, 5, 9, 0, null], [10, 6.8, 9, 2.3816, 'Rack'], [10, 7.2, 9, 0, null], [-3.4, 0.2, 5, 0.4812 * 1.5, 'Table'], [-3.9, 0.75, 5, 0, null]], drops = [];
  for (const [x, z, from, want, on] of cases) { const r = restAt(store, x, z, from); assert.ok(Math.abs(r.y - want) < 1e-6 && (r.on ? r.on.name : null) === on, `at ${x}, ${z} from ${from}: ${r.y} on ${r.on ? r.on.name : 'the ground'}`); if (r.on) drops.push([x, r.y, z]); }
  const rack = store.list()[0]; assert.equal(restAt(store, 10.5, 6.5, 9, rack.id).on, null, 'a thing is not set down on itself');
  store.apply([{ op: 'set', id: rack.id, path: 'rot', value: [90, 0, 0] }]); assert.equal(restAt(store, 10.5, 6.5, 9).on, null, 'a rack on its side has no shelves'); store.undo();
  store.apply(drops.map(([x, y, z]) => ({ op: 'add', entity: { kind: 'asset:rubiks', pos: [x, y + 0.002, z] } })));
  const { P, bodies } = await buildSim(store.doc, manifest, {}); for (let i = 0; i < 200; i++) P.step();
  for (const b of bodies.values()) { if (b.e.kind !== 'asset:rubiks') continue; const t = b.body.translation(); assert.ok(Math.hypot(t.x - b.e.pos[0], t.y - b.e.pos[1], t.z - b.e.pos[2]) < 0.01, `a cube set at ${b.e.pos} did not stay`); }
});
await test('every model stands where it is put, by itself on flat ground', async () => {
  for (const id of Object.keys(manifest.assets)) { const a = manifest.assets[id]; if (a.collider.type === 'ball') continue;
    const store = createStore(newWorld('t'), cat); for (const e of store.list()) store.apply([{ op: 'remove', id: e.id }]); store.apply([{ op: 'add', entity: { kind: 'asset:' + id, pos: [0, 0, 0] } }]);
    const r = await settle(store.doc, manifest, { seconds: 3, tolerance: 0.03 }); assert.ok(r.ok, `${id} ${JSON.stringify(r.moved[0])}`); }
});
console.log(`${n} of ${total} depot tests passed`);

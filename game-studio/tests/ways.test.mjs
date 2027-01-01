// The land shaped by hand, the way over it on foot, and what grows beside a way, with no screen.    node tests/ways.test.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { catalog, newWorld, createStore, repair } from '../engine/world.js';
import { buildSim, defOf } from '../engine/sim.js';
import { createTerrain, LANDS } from '../engine/terrain.js';
import { parseShape } from '../engine/land/shape.js';
import { createWays, feet } from '../engine/play/ways.js';
import { createWalker } from '../engine/play/walker.js';
import { standOf } from '../engine/grow/kinds.js';
import { spreadCtx, defaults, footprints } from '../engine/kit.js';
import { troddenOf } from '../engine/land/trodden.js';
import { strokeGroom, readGroom } from '../engine/grass/groom.js';
import { createField } from '../engine/grass/field.js';
import { createPlace, lieOf } from '../engine/grass/place.js';
import { tableOf } from '../engine/grass/mixtures.js';

const manifest = JSON.parse(fs.readFileSync(new URL('../assets/manifest.json', import.meta.url), 'utf8')), cat = catalog(manifest);
let passed = 0; const tests = [], test = (name, fn) => tests.push([name, fn]), near = (a, b, e = 1e-6) => Math.abs(a - b) <= e, RAD = Math.PI / 180;

// ---- the land
test('no land there was has moved: its heights are what they were before there was anything to shape it with', () => {
  const was = { flat: [0, 0, 0, 0], hills: [2.666801, 4.095784, -3.180478, 4.224985], valley: [0, 12.217872, 0, 12.294585], island: [4.685451, 5.515271, -0.302453, -3.684044], dunes: [4.22093, -0.513181, -1.783991, 0.33503], peaks: [9.91155, 15.458298, 2.128628, 30.085965], overlook: [-221.528557, -99.734147, 43.960005, -5.037732], strait: [5.849433, -14.069387, 6.630276, 6.913165] }, pts = [[37, -61], [-88, 14], [5, 90], [120, -33]];
  for (const land of LANDS.filter((l) => was[l])) for (const more of [{}, { shape: '', river: 1, snowLine: 0 }]) { const T = createTerrain({ land, size: 300, relief: 14, scale: 60, level: 16, seed: 5, water: true, ...more }); pts.forEach(([x, z], i) => assert.ok(near(T.heightAt(x, z), was[land][i], 2e-6), `${land} at ${x}, ${z}`)); assert.equal(T.flat, land === 'flat'); assert.equal(T.snowLine, undefined); }
});
test('a line of text is a hill, level ground, terraces or a way; what cannot be read is said', () => {
  const T = createTerrain({ land: 'flat', size: 200, shape: 'hill 0 0 20 8\nlevel 60 0 10 3; hill -60 0 15 -2\nway 6 4 0 5 : -40 60, 0 60, 40 60' }); assert.equal(T.flat, false, 'flat land with a hill on it is not flat'); assert.ok(near(T.heightAt(0, 0), 8)); assert.equal(T.heightAt(0, 21), 0); assert.ok(T.heightAt(0, 10) > 2 && T.heightAt(0, 10) < 6); assert.ok(near(T.heightAt(60, 6), 3)); assert.ok(near(T.heightAt(-60, 0), -2)); assert.ok(near(T.heightAt(0, 60), 2.5, 0.01), 'half-way along the way, half its rise'); assert.ok(near(T.heightAt(0, 62.9), 2.5, 0.01), 'level across'); assert.equal(T.heightAt(0, 68), 0);
  const S = createTerrain({ land: 'valley', size: 400, relief: 20, scale: 90, level: 20, seed: 3, shape: 'steps -80 0 30 1' }); const h = Array.from({ length: 120 }, (_, i) => S.heightAt(-95 + i * 0.25, 0)), level = h.slice(1).filter((v, i) => Math.abs(v - h[i]) < 0.02).length; assert.ok(level > 60, `most of a terrace is level: ${level} of 119`);
  const p = parseShape('hill 1 2 3\nmountain 1 2 3 4\nway 5 5 0 1 : 3 3\nlevel a b c d\nhill 0 0 9999 5'); assert.equal(p.features.length, 1); assert.equal(p.features[0].r, 600, 'kept within its limit'); assert.equal(p.problems.length, 4); assert.match(p.problems[0], /line 1 .*it is written hill x z r h/); assert.match(p.problems[1], /"mountain" is not something the land can be given/); assert.match(p.problems[2], /at least two points/);
});
test('a broader river is broader, and as deep as it is asked to be', () => { const wide = (river) => { const T = createTerrain({ land: 'valley', size: 300, relief: 14, scale: 60, level: 16, seed: 5, water: true, river }); let n = 0, low = 0; for (let x = 0; x < 90; x += 0.25) { const h = T.heightAt(x, 0); if (h < T.water) n++; low = Math.min(low, h); } return [n * 0.25, low]; }, a = wide(1), b = wide(2.2); assert.ok(b[0] > a[0] * 1.7 && b[1] < a[1] - 0.4, `${a} then ${b}`); });

// ---- the ways
const sim = async (things, settings = {}) => { const s = createStore(newWorld('test'), cat); s.apply([...Object.entries({ 'ground.size': 80, ...settings }).map(([k, v]) => ({ op: 'set', id: 'world', path: 'settings.' + k, value: v })), ...things.map((entity) => ({ op: 'add', entity }))]); const doc = s.doc, { P, bodies, terrain } = await buildSim(doc, manifest, { atRest: true }); P.refresh(); const stands = () => doc.order.map((id) => doc.entities[id]).filter((e) => e.body === 'fixed' && !e.hidden && bodies.get(e.id)?.body.isEnabled()).flatMap((e) => { const d = defOf(e, manifest, {}); return feet({ pos: e.pos, size: d.size, yaw: e.rot[1] * RAD, scale: e.scale, collider: d.collider }); }); return { doc, P, bodies, terrain, W: createWays({ P, terrain, size: settings['ground.size'] || 80, things: stands }) }; };
// somebody who goes where the way says, with the physics that everybody walks with
const walk = (P, W, key, from, y = 0, most = 60) => { const H = createWalker(P, { pos: [from[0], y, from[1]], pace: 4 }), out = [0, 0, 0]; let n = 0, len = 0; for (; n < most * 60; n++) { const w = W.next(key, H.x, H.z, out); if (!w || w[2] < 0.6) break; const x = H.x, z = H.z; H.step(1 / 60, [w[0], -w[1]], 0, false, false); P.step(); len += Math.hypot(H.x - x, H.z - z); } const at = [H.x, H.y, H.z]; H.destroy(); return { at, len, s: n / 60 }; };
test('round a house, not through it; and what is asked twice costs nothing the second time', async () => {
  const { P, W } = await sim([{ kind: 'hamlet:house', pos: [0, 0, 0] }]); W.want('far side', 0, -14, 1); assert.equal(W.next('far side', 0, 14), null, 'not worked out yet'); W.finish(); assert.equal(W.busy(), 0); const r = walk(P, W, 'far side', [0, 14]); assert.ok(Math.hypot(r.at[0], r.at[2] + 14) < 1.6, `arrived at ${r.at}`); assert.ok(r.len > 28.5 && r.len < 40, `walked ${r.len.toFixed(1)} m`); assert.ok(!W.open(0, 0), 'nobody stands inside a wall'); assert.ok(W.far('far side', 0, 14) >= 27); W.want('far side', 0, -14, 1); assert.equal(W.busy(), 0); P.free();
});
const RIVER = { 'ground.land': 'valley', 'ground.size': 160, 'ground.relief': 6, 'ground.scale': 60, 'ground.level': 16, 'ground.seed': 5, 'ground.water': true, 'ground.river': 2 };
test('water is not walked through; a bridge that comes is found, and one that goes is missed', async () => {
  const T = createTerrain({ land: 'valley', size: 160, relief: 6, scale: 60, level: 16, seed: 5, water: true, river: 2 }); let a = 0; while (T.heightAt(a, 0) > T.water) a += 0.25; let b = a + 1; while (T.heightAt(b, 0) < T.water) b += 0.25; const mid = (a + b) / 2; const { P, W, bodies, doc } = await sim([{ kind: 'hamlet:bridge', name: 'Bridge', pos: [mid, 0.03, 0], p: { length: Math.ceil(b - a + 5), drop: 2.4 } }], RIVER), B = bodies.get(doc.order.find((id) => doc.entities[id].name === 'Bridge')).body, size = [b - a + 8, 4, 3];
  W.want('over there', b + 9, 6, 1); B.setEnabled(false); P.step(); W.finish(); assert.ok(!W.same(a - 9, 4, b + 9, 6)); assert.equal(W.far('over there', a - 9, 4), Infinity); assert.equal(W.next('over there', a - 9, 4), null); B.setEnabled(true); P.step(); W.changed([mid, 0, 0], size); W.finish(); assert.ok(W.same(a - 9, 4, b + 9, 6)); const r = walk(P, W, 'over there', [a - 9, 4], T.heightAt(a - 9, 4)); assert.ok(Math.hypot(r.at[0] - b - 9, r.at[2] - 6) < 1.8, `over the bridge to ${r.at.map((v) => v.toFixed(1))}, from ${a} to ${b}`);
  B.setEnabled(false); P.step(); W.changed([mid, 0, 0], size); W.finish(); assert.equal(W.next('over there', a - 9, 4), null); P.free();
});
test('a rail too thin to be seen from either side is not walked through, nor a cliff up, nor a corner cut', async () => {
  { const { P, W } = await sim([{ kind: 'build:rails', pos: [0, 0, 0], p: { size: [24, 20], gap: 4 } }]); W.want('in the ring', 0, 0, 1); W.finish(); const r = walk(P, W, 'in the ring', [0, -16]); assert.ok(Math.hypot(r.at[0], r.at[2]) < 1.6, `arrived at ${r.at}`); assert.ok(r.len > 34, `round to the opening at the front: ${r.len.toFixed(0)} m`); P.free(); }
  { const { P, W } = await sim([], { 'ground.shape': 'level 0 0 14 8\nway 3 2 0 8 : 0 34, 0 12' }); W.want('the top', 0, 0, 2); W.finish(); assert.ok(W.far('the top', 30, 0) > 40, `up the one way there is: ${W.far('the top', 30, 0)}`); const r = walk(P, W, 'the top', [30, 0]); assert.ok(Math.hypot(r.at[0], r.at[2]) < 2.6 && r.at[1] > 7.5, `at the top: ${r.at}`); P.free(); }
});
test('the nearest place to stand, the top of a deck and not a roof, and a goal that moves', async () => {
  const { P, W } = await sim([{ kind: 'hamlet:house', pos: [0, 0, 0] }, { kind: 'build:wall', pos: [12, 0, 0], body: 'fixed', p: { size: [5, 0.3, 5], mat: 'wood' } }]); W.finish(); const s = W.spot(0, 0, 9); assert.ok(s && Math.max(Math.abs(s[0]), Math.abs(s[1])) > 2.5, `beside the house, not on it: ${s}`); assert.ok(near(W.high(s[0], s[1]), 0, 0.3)); assert.ok(near(W.high(12, 0), 0.3, 0.02)); assert.equal(W.spot(300, 300, 5), null);
  W.want('you', 20, 20, 1); W.finish(); W.want('you', 22, 20, 1); assert.ok(W.next('you', -20, -20), 'the old way does until the new one is worked out'); W.want('you', -20, 20, 1); assert.equal(W.next('you', -20, -20), null, 'but not when it is somewhere else altogether'); W.finish(); assert.ok(W.far('you', -20, -20) < 60); W.drop('you'); assert.equal(W.has('you'), false); P.free();
});

// ---- what grows beside a way
test('a wood keeps off a trodden way when it is told to, and stands where it stood when it is not', () => {
  const groom = strokeGroom(null, { do: 'tread', along: [[-30, 0], [0, 6], [30, 0]], wide: 2.4 }, { natural: 0.6, half: 60 }), e = { pos: [0, 0, 0], rot: [0, 0, 0] }, ctx = { ...spreadCtx(e, [], null), ...troddenOf(e, groom) }, p = { ...defaults('tree:wood'), ...cat.kinds['tree:wood'].params && Object.fromEntries(Object.entries(cat.kinds['tree:wood'].params).map(([k, f]) => [k, f.d])), species: 'birch', many: 120, area: [60, 60], gap: 3 }; const off = (x, z) => Math.min(...Array.from({ length: 121 }, (_, i) => { const t = i / 120, a = t < 0.5 ? [-30 + 60 * t, 12 * t] : [60 * t - 30, 12 * (1 - t)]; return Math.hypot(x - a[0], z - a[1]); }));
  const plain = standOf(p, ctx), kept = standOf({ ...p, ways: 3 }, ctx); assert.deepEqual(plain, standOf(p, spreadCtx(e, [], null)), 'nothing asked, nothing changed'); assert.ok(plain.some((t) => off(t.pos[0], t.pos[2]) < 2)); assert.ok(kept.length > 90); for (const t of kept) assert.ok(off(t.pos[0], t.pos[2]) > 3, `${off(t.pos[0], t.pos[2]).toFixed(1)} m from the way`);
});
test('many strokes at once are the same as one after another', () => {
  const S = [{ do: 'sow', at: [10, 4], wide: 22, mix: 'rice' }, { do: 'tread', along: [[0, 0], [20, 8], [31, -4]], wide: 2.4 }, { do: 'mow', along: [[-20, 3], [22, 9]], wide: 6 }, { do: 'grow', at: [-9, -9], wide: 14, much: 0.6 }], o = { natural: 0.6, half: 60 }; let g = null; for (const s of S) g = strokeGroom(g, s, o); assert.deepEqual(strokeGroom(null, S, o), g); const store = createStore(newWorld('t'), cat); store.apply([{ op: 'set', id: 'world', path: 'groom', value: S }]); assert.ok(readGroom(store.doc.groom).plots.size > 10); assert.throws(() => store.apply([{ op: 'set', id: 'world', path: 'groom', value: [{ do: 'plough' }] }])); assert.deepEqual(repair(JSON.parse(JSON.stringify(store.doc)), cat).problems, []);
});
test('a meadow taken into another season a row at a time is the meadow it would have been all at once', () => {
  const T = createTerrain({ land: 'valley', size: 120, relief: 9, scale: 50, level: 12, seed: 2 }), lie = lieOf(T), make = (season) => { const table = tableOf({ season, autumn: 0, drought: 0 }); return [createPlace({ lie, terrain: T, mix: 'meadow', tall: 1, much: 1, shapes: [], groom: null, shade: null, table, seed: 3, waves: 0 }), table]; }, field = ([place, table]) => createField({ place, table, near: 64, wide: 64 });
  const A = field(make('winter')); A.wide(); const spring = make('spring'), B = field(spring); B.wide(); assert.notDeepEqual(A.wideSeen, B.wideSeen); A.of(...spring); for (let j = 0; j < A.W; j++) A.row(j); A.tilesOf(-A.half, A.half); for (const k of ['widePlace', 'wideGroom', 'wideSeen']) assert.deepEqual(A[k], B[k], k); for (const k of ['thick', 'tall', 'lo', 'hi']) assert.deepEqual(A.tiles[k], B.tiles[k], k);
});

for (const [name, fn] of tests) { const t0 = performance.now(); try { await fn(); passed++; console.log('  ok', name, `(${Math.round(performance.now() - t0)} ms)`); } catch (err) { console.log('  FAIL', name, '\n   ', String(err.stack || err).split('\n').slice(0, 7).join('\n    ')); } }
console.log(`${passed} of ${tests.length} tests of the land and the ways over it passed`); process.exit(passed === tests.length ? 0 : 1);

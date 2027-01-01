// The modelling core: the document and its commands, the mesher, skinning, colliders, picking and export. node tests/model.test.mjs
import assert from 'node:assert/strict';
import * as M from '../engine/model/index.js';
import { STANDARD_JOINTS, humanoidFor } from '../engine/model/samples.js';
import { makeRig } from '../engine/figure/rig.js';

let passed = 0, total = 0, worstFlip = 0;
const test = (name, fn) => { total++; try { fn(); passed++; console.log('  ok', name); } catch (err) { console.log('  FAIL', name, '\n      ' + String(err.message).split('\n').slice(0, 6).join('\n      ')); } };
const testAsync = async (name, fn) => { total++; try { await fn(); passed++; console.log('  ok', name); } catch (err) { console.log('  FAIL', name, '\n      ' + String(err.message).split('\n').slice(0, 6).join('\n      ')); } };
let seq = 0;
const S = (kind, p = {}, rest = {}) => ({ id: rest.id || 't' + (++seq), kind, p, ...rest });
const doc = (shapes, settings = {}) => ({ schema: M.SCHEMA, name: 'Test', settings: { detail: 0.02, ...settings }, shapes });
const build = (shapes, settings, opts) => M.buildModel(doc(shapes, settings), opts);
const near = (a, b, tol, what) => assert.ok(Math.abs(a - b) <= tol, `${what}: ${a} is not within ${tol} of ${b}`);
const bytes = (a) => Buffer.from(a.buffer, a.byteOffset, a.byteLength);
const same = (a, b) => ['position', 'normal', 'color', 'surface', 'shape', 'index', 'skinIndex', 'skinWeight'].every((k) => (a.mesh[k] === undefined && b.mesh[k] === undefined) || (a.mesh[k] && b.mesh[k] && bytes(a.mesh[k]).equals(bytes(b.mesh[k]))));

// What a mesh is as a surface: vertices that sit at one place are one corner. Returns volume, area, how many edges are not shared by
// exactly two triangles the right way round, how many triangles have no area, and how many face against their own normals (a sliver
// folded over where a part is thinner than two cells: none may be of a size to see, so they are held to a ten-thousandth of the surface).
function survey(mesh) {
  const P = mesh.position, N = mesh.normal, I = mesh.index, ids = new Map(), at = new Int32Array(P.length / 3);
  for (let v = 0; v < at.length; v++) { const k = P[v * 3] + ',' + P[v * 3 + 1] + ',' + P[v * 3 + 2]; if (!ids.has(k)) ids.set(k, ids.size); at[v] = ids.get(k); }
  const edges = new Map(); let volume = 0, area = 0, flat = 0, flipped = 0, flippedArea = 0, unitless = 0;
  for (let t = 0; t < I.length; t += 3) {
    const a = I[t] * 3, b = I[t + 1] * 3, c = I[t + 2] * 3, ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, l = Math.hypot(nx, ny, nz); area += l / 2; if (!(l > 0)) flat++;
    volume += (P[a] * (P[b + 1] * P[c + 2] - P[b + 2] * P[c + 1]) + P[a + 1] * (P[b + 2] * P[c] - P[b] * P[c + 2]) + P[a + 2] * (P[b] * P[c + 1] - P[b + 1] * P[c])) / 6;
    if (l > 1e-12 && [a, b, c].every((q) => (nx * N[q] + ny * N[q + 1] + nz * N[q + 2]) / l < -0.2)) { flipped++; flippedArea += l / 2; }
    for (const [p, q] of [[I[t], I[t + 1]], [I[t + 1], I[t + 2]], [I[t + 2], I[t]]]) { const k = at[p] * 4294967296 + at[q]; edges.set(k, (edges.get(k) || 0) + 1); }
  }
  let open = 0; for (const [k, n] of edges) { const u = Math.floor(k / 4294967296), v = k % 4294967296; if (n !== 1 || edges.get(v * 4294967296 + u) !== 1) open++; }
  for (let v = 0; v < N.length; v += 3) if (Math.abs(Math.hypot(N[v], N[v + 1], N[v + 2]) - 1) > 1e-3) unitless++;
  return { volume, area, open, flat, flipped, flippedArea, unitless, corners: ids.size, vertices: at.length, triangles: I.length / 3 };
}
const sound = (r, what, slivers = 1e-4) => { const s = survey(r.mesh); assert.equal(s.open, 0, `${what}: ${s.open} edges are not shared by exactly two triangles`); assert.equal(s.flat, 0, `${what}: ${s.flat} triangles have no area`); assert.equal(s.unitless, 0, `${what}: ${s.unitless} normals are not unit length`); assert.ok(s.flippedArea <= s.area * slivers, `${what}: ${s.flipped} of ${s.triangles} triangles face against their normals, ${(s.flippedArea / s.area * 100).toFixed(4)}% of the surface`); worstFlip = Math.max(worstFlip, s.flippedArea / s.area); assert.ok(s.volume > 0, `${what}: volume ${s.volume}`); assert.ok(r.mesh.position.every(Number.isFinite), what + ': a position is not a number'); return s; };
const rig = makeRig(), boneAt = (name) => rig.bones.findIndex((b) => b.name === name);
const weights = (mesh, v) => { const w = {}; for (let k = 0; k < 4; k++) if (mesh.skinWeight[v * 4 + k] > 0) w[rig.bones[mesh.skinIndex[v * 4 + k]].name] = (w[rig.bones[mesh.skinIndex[v * 4 + k]].name] || 0) + mesh.skinWeight[v * 4 + k]; return w; };
const srgb = (hex) => M.hexToLinear(hex);

// ------------------------------------------------------------------------------------------------ the document
test('the catalog describes every kind, modifier, field and setting', () => {
  const cat = M.catalog(); assert.equal(cat.schema, 'arcadia.model/1');
  for (const k of ['box', 'ball', 'ellipsoid', 'capsule', 'cylinder', 'cone', 'torus', 'wedge', 'prism', 'pyramid', 'lathe', 'extrude', 'tube', 'group']) { assert.ok(cat.kinds[k].label && cat.kinds[k].about, k); for (const [n, f] of Object.entries(cat.kinds[k].params)) { assert.ok(f.t && f.d !== undefined && f.label, `${k}.${n} needs a type, a default and a label`); if (f.t === 'num' || f.t === 'int') assert.ok(f.min <= f.d && f.d <= f.max, `${k}.${n} default inside its limits`); if (f.t === 'num') assert.ok(f.step > 0, `${k}.${n} step`); } }
  for (const m of ['shell', 'inflate', 'taper', 'twist', 'bend', 'repeat.count', 'repeat.spacing', 'radial.count', 'radial.axis']) assert.ok(cat.mods[m].label, m);
  for (const f of ['pos', 'rot', 'scale', 'op', 'blend', 'mirror', 'color', 'finish', 'bone', 'hidden', 'locked', 'parent']) assert.ok(cat.fields[f].label, f);
  for (const s of ['detail', 'crease', 'collider', 'density', 'mass', 'friction', 'restitution']) assert.ok(cat.settings[s].label, s);
  assert.deepEqual(cat.fields.op.options, ['add', 'cut', 'keep', 'paint']); assert.equal(cat.finishes.length, 10); assert.ok(cat.bones.includes('forearmL'));
});
test('a shape is made whole from its defaults, and values are fitted to their limits', () => {
  const s = M.normalizeShape({ id: 'a', kind: 'box', p: { size: [0, 5, -3] }, pos: [1e9, 'x', 0], color: '#ABC', blend: -1, mods: { twist: 99999, repeat: { count: 3 } } });
  assert.deepEqual(s.p.size, [0.002, 5, 0.002]); assert.equal(s.p.round, 0); assert.deepEqual(s.pos, [1000, 0, 0]); assert.equal(s.color, '#aabbcc'); assert.equal(s.blend, 0); assert.equal(s.op, 'add'); assert.equal(s.mirror, null); assert.equal(s.name, 'Box'); assert.equal(s.finish, 'matte');
  assert.deepEqual(s.mods, { twist: 1440, repeat: { count: 3, axis: 'x', spacing: 1, center: false } }); assert.equal('bone' in s, false);
  assert.deepEqual(M.normalizeShape({ kind: 'ball', scale: [2, 2, 2] }).scale, 2); assert.deepEqual(M.normalizeShape({ kind: 'ball', scale: [2, 1, 1] }).scale, [2, 1, 1]);
});
test('problems are said in plain words, with what would be right', () => {
  const bad = { schema: 'nope', settings: { detail: -1, cheese: 2 }, shapes: [{ kind: 'box', p: { size: [1, 1], wings: 2 }, color: 'red', parent: 'zz' }, { kind: 'ghost' }, { id: 's1', kind: 'ball' }, { id: 's1', kind: 'ball', mods: { twist: 'a', spin: 2 } }, 7, { id: 'g', kind: 'group', parent: 'g' }, { kind: 'lathe', p: { points: [[-1, 0], [1, 1]] } }, { kind: 'tube', p: { points: [[0, 0, 0], [1, 0, 0]], radii: [1, 2, 3] } }, { kind: 'group', mods: { twist: 30 } }] };
  const { doc: mended, problems } = M.repairModel(bad), text = problems.map((p) => p.message).join('\n');
  for (const want of [/schema should be "arcadia.model\/1"/, /no setting called "cheese"; it has detail/, /no shape called "ghost"; the kinds are box, ball/, /a box has no setting called "wings"; it has size, round/, /two shapes have the id "s1"/, /no modifier called "spin"/, /is not a shape/, /group "zz" that is not there/, /inside itself/, /wrong side of its axis/, /one radius for each of the 2 points/, /a group cannot be given "twist"/]) assert.match(text, want);
  assert.ok(problems.every((p) => typeof p.id === 'string' && typeof p.path === 'string' && !/NaN|undefined|null|Lipschitz|SDF/.test(p.message)), 'no jargon');
  assert.equal(mended.schema, M.SCHEMA); assert.equal(mended.settings.detail, 0.001); assert.equal(new Set(mended.shapes.map((s) => s.id)).size, mended.shapes.length); assert.deepEqual(M.validateModel(mended), [], 'a mended document is sound');
  assert.match(M.validateModel(doc([S('box', {}, { op: 'cut' })]))[0].message, /nothing is added/); assert.match(M.validateModel(null)[0].message, /must be a document/);
  assert.match(M.validateModel(doc([S('ball', {}, { mods: { repeat: { count: 64 }, radial: { count: 64 } } })]))[0].message, /4096 copies in all; a model can have 1024/);
});
test('add fills in defaults and gives ids; bad commands are refused with a plain message', () => {
  const s = M.createModelStore(M.newModel('t')); const [op] = s.apply([{ op: 'add', shape: { kind: 'cylinder', p: { radius: 0.04 }, pos: [0, 0.05, 0] } }]);
  assert.equal(op.id, 's1'); assert.equal(s.get('s1').p.height, 1); assert.equal(s.get('s1').name, 'Cylinder'); assert.deepEqual(s.doc.shapes.map((x) => x.id), ['s1']);
  s.apply([{ op: 'add', entity: { kind: 'group', id: 'legs' } }, { op: 'add', shape: { kind: 'box', parent: 'legs' } }]); assert.equal(s.get('s2').parent, 'legs');
  for (const [ops, want] of [[[{ op: 'add', shape: { kind: 'unicorn' } }], /no shape called "unicorn"/], [[{ op: 'remove', id: 's99' }], /nothing has the id "s99"/], [[{ op: 'set', id: 's1', path: 'p.wings', value: 2 }], /a cylinder has no setting called "wings"; it has radius, height, round/], [[{ op: 'set', id: 's1', path: 'kind', value: 'box' }], /cannot be set/],
    [[{ op: 'set', id: 's1', path: 'parent', value: 's2' }], /is a box, not a group/], [[{ op: 'set', id: 'legs', path: 'parent', value: 'legs' }], /inside itself/], [[{ op: 'set', id: 's1', path: 'mods.wobble', value: 1 }], /no modifier called "wobble"/], [[{ op: 'set', id: 'model', path: 'settings.cheese', value: 1 }], /no setting "settings.cheese"/],
    [[{ op: 'add', shape: { kind: 'box', p: { wings: 1 } } }], /no setting called "wings"/], [[{ op: 'fly' }], /unknown command "fly"/], [[{ op: 'set', id: 'legs', path: 'mods.bend', value: 20 }], /a group cannot be given "bend"/]]) assert.throws(() => s.apply(ops), want);
  s.apply([{ op: 'set', id: 's1', path: 'p.radius', value: 1e9 }]); assert.equal(s.get('s1').p.radius, 100, 'out of range is brought in range'); s.apply([{ op: 'set', id: 's1', path: 'color', value: 'purple' }]); assert.equal(s.get('s1').color, '#b9b4a8');
});
test('a batch is all or nothing', () => {
  const s = M.createModelStore(M.newModel('t')); s.apply([{ op: 'add', shape: { kind: 'box' } }]); const before = JSON.stringify(s.doc), steps = s.undoStack.length;
  assert.throws(() => s.apply([{ op: 'set', id: 's1', path: 'pos', value: [3, 0, 3] }, { op: 'add', shape: { kind: 'ball' } }, { op: 'remove', id: 's1' }, { op: 'remove', id: 'nope' }]));
  assert.equal(JSON.stringify(s.doc), before); assert.equal(s.undoStack.length, steps);
});
test('undo and redo walk the history exactly, to the byte', () => {
  const s = M.createModelStore(M.newModel('Mug')), snap = () => JSON.stringify(s.doc), states = [snap()], step = (ops, info) => { s.apply(ops, info); states.push(snap()); };
  step([{ op: 'add', shape: { kind: 'cylinder', p: { radius: 0.04, height: 0.1 }, pos: [0, 0.05, 0], color: '#FFF' } }]);
  step([{ op: 'add', shape: { kind: 'group', name: 'Handle' } }, { op: 'add', shape: { kind: 'torus', parent: 's2', mods: { repeat: { count: 3, spacing: 0.1 } } } }, { op: 'add', shape: { kind: 'ball', parent: 's2', bone: 'handL', hidden: true } }]);
  step([{ op: 'set', id: 's1', path: 'p.radius', value: 0.045 }, { op: 'set', id: 's1', path: 'pos.1', value: 0.2 }, { op: 'set', id: 's3', path: 'mods.twist', value: 90 }, { op: 'set', id: 's3', path: 'mods.repeat.count', value: 1 }, { op: 'set', id: 's4', path: 'bone', value: null }, { op: 'set', id: 's4', path: 'hidden', value: false }]);
  step([{ op: 'set', id: 's1', path: 'bone', value: 'head' }, { op: 'set', id: 's1', path: 'scale', value: [1, 2, 1] }, { op: 'set', id: 's1', path: 'mods.radial.count', value: 5 }, { op: 'set', id: 's1', path: 'mods', value: { shell: 0.01 } }, { op: 'set', id: 's1', path: 'mirror', value: 'x' }]);
  step([{ op: 'remove', id: 's2' }]); assert.deepEqual(s.doc.shapes.map((x) => x.id), ['s1'], 'a group goes with what is in it');
  step([{ op: 'set', id: 'model', path: 'settings.detail', value: 0.01 }, { op: 'set', id: 'model', path: 'name', value: 'Cup' }, { op: 'add', shape: { kind: 'tube' } }, { op: 'order', id: 's5', index: 0 }]);
  step([{ op: 'set', id: 's5', path: 'p.radii', value: [0.1, 0.05, 0.02] }]); step([{ op: 'set', id: 's5', path: 'p.points', value: [[0, 0, 0], [1, 1, 1]] }]); assert.deepEqual(s.get('s5').p.radii, [], 'radii that no longer fit the path are dropped');
  step([{ op: 'set', id: 's5', path: 'p.points.1.0', value: 3 }, { op: 'set', id: 's1', path: 'p', value: { radius: 0.2 } }, { op: 'set', id: 's1', path: 'name', value: '' }]);
  for (let i = states.length - 2; i >= 0; i--) { assert.ok(s.undo()); assert.equal(snap(), states[i], 'undo to state ' + i); }
  assert.equal(s.undo(), null);
  for (let i = 1; i < states.length; i++) { assert.ok(s.redo()); assert.equal(snap(), states[i], 'redo to state ' + i); }
  assert.equal(s.redo(), null); assert.deepEqual(M.validateModel(s.doc), [], 'what the store holds is always a sound document');
});
test('a drag folds into one undo step, and listeners hear what changed', () => {
  const s = M.createModelStore(M.newModel('t')), heard = []; s.on((c) => heard.push([...c.ids].join(','), c.source || 'hand')); s.apply([{ op: 'add', shape: { kind: 'box' } }], { source: 'claude' }); const start = JSON.stringify(s.doc);
  for (let i = 1; i <= 30; i++) s.apply([{ op: 'set', id: 's1', path: 'pos', value: [i * 0.1, 0, i * 0.2] }], { merge: 'drag-1' });
  s.mark(); s.apply([{ op: 'set', id: 's1', path: 'pos', value: [9, 0, 9] }], { merge: 'drag-1' });
  assert.equal(s.undoStack.length, 3); s.undo(); assert.deepEqual(s.get('s1').pos, [3, 0, 6]); s.undo(); assert.equal(JSON.stringify(s.doc), start); s.redo(); assert.deepEqual(s.get('s1').pos, [3, 0, 6]);
  assert.deepEqual(heard.slice(0, 4), ['s1', 'claude', 's1', 'hand']); assert.equal(heard[heard.length - 1], 'redo'); assert.equal(s.undoStack[0].label, 'Add box');
});
test('the summary is one short line a shape, children under their group', () => {
  const text = M.summarize(M.SAMPLES.chest).split('\n'); assert.match(text[0], /^Treasure chest: 14 shapes, detail 0.0075 m, collider auto$/); assert.equal(text.length, 15);
  assert.match(text[2], /^lid group "Lid" add pos 0,0.27,0$/); assert.match(text[3], /^  s3 cylinder "Lid barrel" add pos 0,0,0 rot 0,0,90 #93622f wood \{"radius":0.2,"height":0.62,"round":0\}$/); assert.match(text[4], /^  s4 box "Lid half" keep/);
  const man = M.summarize(M.SAMPLES.humanoid); assert.match(man, /^arm group "Arm" add blend 0.022 pos 0,0,0 mirror x$/m); assert.match(man, /^  s\d+ capsule "Upper arm" add pos .* #3e7cb8 fabric .* bone upperArmR$/m);
});

// ------------------------------------------------------------------------------------------------ meshing
test('a 1 m cube: volume, eight sharp corners, flat faces', () => {
  for (const pos of [[0, 0.5, 0], [0.013, 0.507, -0.021]]) {
    const r = build([S('box', { size: [1, 1, 1] }, { pos })]), s = sound(r, 'cube'); near(s.volume, 1, 0.01, 'volume'); near(s.area, 6, 0.01, 'area');
    const P = r.mesh.position, N = r.mesh.normal; let axis = 0;
    for (let v = 0; v < N.length; v += 3) if (Math.max(Math.abs(N[v]), Math.abs(N[v + 1]), Math.abs(N[v + 2])) > 0.99999) axis++; assert.equal(axis, N.length / 3, 'every normal lies along an axis');
    for (let c = 0; c < 8; c++) { const want = [pos[0] + (c & 1 ? 0.5 : -0.5), pos[1] + (c & 2 ? 0.5 : -0.5), pos[2] + (c & 4 ? 0.5 : -0.5)]; let best = 1; for (let v = 0; v < P.length; v += 3) best = Math.min(best, Math.hypot(P[v] - want[0], P[v + 1] - want[1], P[v + 2] - want[2])); assert.ok(best < 0.002, `corner ${c} is ${best} m off`); }
    assert.deepEqual(r.bounds.size.map((v) => +v.toFixed(3)), [1, 1, 1]);     assert.ok(s.vertices > s.corners, 'vertices on the edges are copied, one a face');
  }
});
test('a ball: volume, radius, normals that point straight out', () => {
  const r = build([S('ball', { radius: 0.5 }, { pos: [0, 0.5, 0] })]), s = sound(r, 'ball'), P = r.mesh.position, N = r.mesh.normal; near(s.volume, 4 / 3 * Math.PI * 0.125, 0.01 * 0.5236, 'volume'); assert.equal(s.vertices, s.corners, 'a smooth surface shares every vertex');
  for (let v = 0; v < P.length; v += 3) { const x = P[v], y = P[v + 1] - 0.5, z = P[v + 2], l = Math.hypot(x, y, z); assert.ok(Math.abs(l - 0.5) < 0.005, 'radius ' + l); assert.ok((x * N[v] + y * N[v + 1] + z * N[v + 2]) / l > 0.9995, 'normal is radial'); }
});
test('a blended pair has no crease at the join; an unblended pair has one', () => {
  const pair = (blend) => build([S('ball', { radius: 0.4 }, { pos: [-0.25, 0.5, 0] }), S('ball', { radius: 0.3 }, { pos: [0.3, 0.5, 0], blend })]), smooth = pair(0.15), hard = pair(0), a = sound(smooth, 'blend'), b = sound(hard, 'hard');
  assert.equal(a.vertices, a.corners, 'blended: every vertex is shared'); assert.ok(b.vertices > b.corners + 20, 'unblended: the seam is split');
  // across every edge of the blended mesh the normals turn only a little
  const N = smooth.mesh.normal, I = smooth.mesh.index; let worst = 1; for (let t = 0; t < I.length; t += 3) for (let e = 0; e < 3; e++) { const p = I[t + e] * 3, q = I[t + (e + 1) % 3] * 3; worst = Math.min(worst, N[p] * N[q] + N[p + 1] * N[q + 1] + N[p + 2] * N[q + 2]); }
  assert.ok(worst > Math.cos(25 * Math.PI / 180), `normals turn at most ${(Math.acos(worst) * 180 / Math.PI).toFixed(1)} degrees along any edge`); assert.ok(a.volume > b.volume, 'a blend fills the join in');
});
test('booleans: cut takes away the right amount, keep leaves the lens', () => {
  const box = S('box', { size: [1, 1, 1] }, { pos: [0, 0.5, 0] }), cut = sound(build([box, S('cylinder', { radius: 0.25, height: 2 }, { pos: [0, 0.5, 0], op: 'cut' })]), 'cut'); near(cut.volume, 1 - Math.PI * 0.0625, 0.004, 'cube less a bore');
  const pocket = sound(build([box, S('box', { size: [0.5, 0.5, 0.5] }, { pos: [0, 1, 0], op: 'cut' })]), 'pocket'); near(pocket.volume, 1 - 0.0625, 0.002, 'cube less a pocket');
  const R = 0.5, d = 0.5, lens = Math.PI * (2 * R - d) ** 2 * (d * d + 4 * d * R) / (12 * d), keep = sound(build([S('ball', { radius: R }, { pos: [-d / 2, 0.5, 0] }), S('ball', { radius: R }, { pos: [d / 2, 0.5, 0], op: 'keep' })]), 'keep'); near(keep.volume, lens, lens * 0.015, 'lens');
  assert.equal(survey(build([box, S('ball', { radius: 0.2 }, { pos: [3, 0.5, 0], op: 'cut' })]).mesh).volume.toFixed(6), '1.000000', 'a cut that misses changes nothing');
});
test('every kind builds a sound closed mesh of about the right volume', () => {
  const tau = 2 * Math.PI, cases = { box: [{ size: [0.6, 0.4, 0.5] }, 0.12], ball: [{ radius: 0.3 }, 4 / 3 * Math.PI * 0.027], ellipsoid: [{ size: [0.8, 0.4, 0.5] }, 4 / 3 * Math.PI * 0.4 * 0.2 * 0.25], capsule: [{ radius: 0.15, height: 0.8 }, Math.PI * 0.0225 * 0.5 + 4 / 3 * Math.PI * 0.003375],
    cylinder: [{ radius: 0.25, height: 0.6 }, Math.PI * 0.0625 * 0.6], cone: [{ radius: 0.3, top: 0.1, height: 0.6 }, Math.PI * 0.6 / 3 * (0.09 + 0.03 + 0.01)], torus: [{ radius: 0.3, tube: 0.1 }, tau * 0.3 * Math.PI * 0.01], wedge: [{ size: [0.5, 0.4, 0.6] }, 0.06], prism: [{ sides: 6, radius: 0.3, height: 0.5 }, 1.5 * Math.sqrt(3) * 0.09 * 0.5],
    pyramid: [{ size: [0.6, 0.5, 0.6] }, 0.06], lathe: [{ points: [[0.3, 0], [0.3, 0.5]] }, Math.PI * 0.09 * 0.5], extrude: [{ points: [[-0.3, -0.2], [0.3, -0.2], [0, 0.3]], depth: 0.2 }, 0.03], tube: [{ points: [[0, 0, 0], [0, 0.6, 0]], radius: 0.1 }, Math.PI * 0.01 * 0.6 + 4 / 3 * Math.PI * 0.001] };
  for (const [kind, [p, want]] of Object.entries(cases)) { const r = build([S(kind, p, { pos: [0.011, 0.5, 0.007], rot: [10, 20, 30] })], { detail: 0.0125 }), s = sound(r, kind); near(s.volume, want, want * 0.02, kind + ' volume'); assert.equal(r.problems.length, 0, kind + ': ' + JSON.stringify(r.problems)); }
  for (const kind of Object.keys(M.KINDS)) if (kind !== 'group') sound(build([M.shapeDefaults(kind)], { detail: 0.03 }), kind + ' with its defaults');
  const g = build([S('group', {}, { id: 'g', pos: [0, 1, 0], rot: [0, 0, 90], scale: 2 }), S('box', { size: [0.2, 0.1, 0.1] }, { parent: 'g', pos: [0.1, 0, 0] })]); near(survey(g.mesh).volume, 0.016, 0.0002, 'a group carries, turns and scales its children'); near(g.bounds.max[1], 1.4, 0.002, 'turned upright');
});
test('modifiers change the shape as they say', () => {
  const V = (shape, d = 0.0125) => sound(build([shape], { detail: d }), JSON.stringify(shape.mods)).volume, ball = (mods) => S('ball', { radius: 0.3 }, { pos: [0, 0.4, 0], mods }), bar = (mods) => S('box', { size: [0.2, 1, 0.2] }, { pos: [0, 0.6, 0], mods });
  const shell = build([ball({ shell: 0.05 }), S('box', { size: [1, 1, 1] }, { pos: [0, 0.9, 0], op: 'cut' })], { detail: 0.0125 }); near(sound(shell, 'shell').volume, 2 / 3 * Math.PI * (0.027 - 0.015625), 0.0006, 'half a hollow ball');
  near(V(ball({ inflate: 0.05 })), 4 / 3 * Math.PI * 0.35 ** 3, 0.003, 'inflate'); near(V(bar({ taper: 0.5 })), 0.04 * (1 + 0.5 + 0.25) / 3, 0.0006, 'taper to half'); near(V(bar({ twist: 90 })), 0.04, 0.0008, 'twist keeps volume'); near(V(bar({ bend: 60 })), 0.04, 0.0012, 'bend keeps volume');
  near(V(S('ball', { radius: 0.1 }, { pos: [0, 0.2, 0], mods: { repeat: { count: 4, axis: 'x', spacing: 0.3 } } })), 4 * 4 / 3 * Math.PI * 0.001, 0.0002, 'a row of four');
  const ring = build([S('ball', { radius: 0.1 }, { pos: [0.4, 0.2, 0], mods: { radial: { count: 6, axis: 'y' } } })], { detail: 0.0125 }); near(survey(ring.mesh).volume, 6 * 4 / 3 * Math.PI * 0.001, 0.0003, 'a ring of six'); near(ring.bounds.size[0], 1, 0.004, 'ring width'); near(ring.bounds.size[2], 0.2 + 0.8 * Math.sin(Math.PI / 3), 0.004, 'ring depth');
  const bent = build([bar({ bend: 90 })], { detail: 0.0125 }); near(bent.bounds.max[0], 0.637 - 0.537 * Math.SQRT1_2, 0.006, 'a bar bent a right angle: how far its ends lean'); near(bent.bounds.min[0], -0.1, 0.004, 'its middle stays put'); near(bent.bounds.size[1], 2 * 0.737 * Math.SQRT1_2, 0.008, 'and how tall it stands');
  const bentZ = build([bar({ bend: -90, bendAxis: 'z' })], { detail: 0.0125 }); near(bentZ.bounds.min[2], -(0.637 - 0.537 * Math.SQRT1_2), 0.006, 'bent the other way, towards -z'); near(bentZ.bounds.size[0], 0.2, 0.004, 'x untouched');
  assert.match(build([S('box', { size: [0.5, 0.3, 0.5] }, { pos: [0, 0.2, 0], mods: { bend: 300 } })]).problems[0].message, /too thick to bend 300 degrees; it was bent \d+/);
});
test('a thin lip keeps its edge: the rim of a cone lies on its circle', () => {
  const r = build([S('cylinder', { radius: 0.15, height: 0.4 }, { pos: [0, 0.2, 0] }), S('cone', { radius: 0.35, top: 0, height: 0.4 }, { pos: [0, 0.6, 0] })]), P = r.mesh.position; sound(r, 'roof'); let rim = 0, worst = 0, far = 0;
  for (let v = 0; v < P.length; v += 3) { const rad = Math.hypot(P[v], P[v + 2]); far = Math.max(far, rad); if (rad > 0.346) { rim++; worst = Math.max(worst, Math.abs(P[v + 1] - 0.4)); } }
  near(far, 0.35, 0.002, 'the rim reaches its full radius'); assert.ok(rim > 80 && worst < 0.006, `${rim} rim vertices are within ${worst} m of the rim's height`);
  // and it is a clean circle: going round, the outermost vertices never fall short of it by more than a hair
  const ring = new Float64Array(72); for (let v = 0; v < P.length; v += 3) { const a = Math.floor((Math.atan2(P[v + 2], P[v]) + Math.PI) / (2 * Math.PI) * 72) % 72; ring[a] = Math.max(ring[a], Math.hypot(P[v], P[v + 2])); } assert.ok(Math.min(...ring) > 0.3465, `the rim is nowhere chipped (least ${Math.min(...ring)})`);
});
test('mirror gives the reflection, and a mirrored model a mirrored mesh', () => {
  const half = build([S('ball', { radius: 0.2 }, { pos: [0.5, 0.3, 0.1] })]), both = build([S('ball', { radius: 0.2 }, { pos: [0.5, 0.3, 0.1], mirror: 'x' })]); near(survey(both.mesh).volume, 2 * survey(half.mesh).volume, 1e-6, 'twice the volume'); near(both.bounds.min[0], -both.bounds.max[0], 1e-6, 'bounds');
  const mirrored = (r) => { const P = r.mesh.position, set = new Set(), key = (x, y, z) => `${Math.round(x * 1e5)},${Math.round(y * 1e5)},${Math.round(z * 1e5)}`; for (let v = 0; v < P.length; v += 3) set.add(key(P[v], P[v + 1], P[v + 2])); let lone = 0; for (let v = 0; v < P.length; v += 3) if (!set.has(key(-P[v], P[v + 1], P[v + 2]))) lone++; return lone / (P.length / 3); };
  const beast = build([S('ellipsoid', { size: [0.3, 0.3, 0.6] }, { pos: [0, 0.4, 0] }), S('capsule', { radius: 0.05, height: 0.4, top: 0.07 }, { pos: [0.1, 0.2, 0.2], rot: [10, 0, 8], blend: 0.04, mirror: 'x' }), S('cone', { radius: 0.05, top: 0, height: 0.15 }, { pos: [0.08, 0.6, 0.2], mirror: 'x' }), S('box', { size: [0.1, 0.1, 0.1] }, { pos: [0.2, 0.4, -0.1], rot: [20, 30, 40], mirror: 'x' })], { detail: 0.0125 });
  const lone = mirrored(beast); assert.ok(lone < 0.005, `a mirrored model without paint: all but ${(lone * 100).toFixed(2)}% of vertices have their mirror image to a hundredth of a millimetre`); const fox = mirrored(M.buildModel(M.SAMPLES.creature, { detail: 'draft' })); assert.ok(fox < 0.03, `the fox, paint and all: ${(fox * 100).toFixed(2)}% of vertices without a mirror image`);
});
test('the same document always gives the same bytes', () => {
  const a = M.buildModel(M.SAMPLES.robot), other = M.buildModel(M.SAMPLES.crate, { detail: 'draft' }), b = M.buildModel(M.clone(M.SAMPLES.robot)); assert.ok(other.stats.triangles > 0); assert.ok(same(a, b), 'two builds of the robot, with another model built between');
  assert.deepEqual(a.def, b.def); assert.deepEqual(a.bounds, b.bounds); const c = M.buildModel(M.SAMPLES.humanoid, { rig }), d = M.buildModel(M.SAMPLES.humanoid, { rig }); assert.ok(same(c, d), 'and of the character with its weights');
});
const builtSamples = {};
test('every sample is a sound document and builds watertight, at final and at draft detail, with matching volume', () => {
  assert.ok(Object.keys(M.SAMPLES).length >= 15); for (const k of ['mug', 'crate', 'sword', 'rocket', 'mushroomHouse', 'robot', 'chair', 'lowTable', 'tree', 'car', 'chest', 'potion', 'trafficCone', 'creature', 'humanoid']) assert.ok(M.SAMPLES[k], k);
  for (const [name, sample] of Object.entries(M.SAMPLES)) {
    assert.deepEqual(M.validateModel(sample), [], name + ' has problems'); const opts = name === 'humanoid' ? { rig } : {}, fin = M.buildModel(sample, opts), dra = M.buildModel(sample, { ...opts, detail: 'draft' }); builtSamples[name] = fin;
    const a = sound(fin, name), b = sound(dra, name + ' (draft)'); assert.equal(a.flipped + b.flipped, 0, `${name}: ${a.flipped} triangles (${b.flipped} in the draft) face against their normals`); assert.deepEqual(fin.problems, [], name); assert.ok(Math.abs(a.volume - b.volume) < 0.045 * a.volume, `${name}: draft volume ${b.volume} against ${a.volume}`); near(fin.def.volume, a.volume, 1e-4 * a.volume, name + ' def.volume');
    assert.ok(fin.bounds.min[1] > -0.02 * fin.bounds.size[1] && fin.bounds.min[1] < 0.02 * fin.bounds.size[1], `${name} stands on the ground (lowest point ${fin.bounds.min[1]})`); assert.ok(b.triangles < a.triangles * 0.4 && Math.abs(dra.stats.detail / fin.stats.detail - 2) < 0.01, name + ': a draft is half the detail');
    assert.ok(fin.mesh.shape.every((i) => i < sample.shapes.length) && fin.ids.length === sample.shapes.length); assert.ok(fin.stats.triangles === a.triangles && fin.stats.vertices === a.vertices && fin.stats.ms > 0 && fin.stats.cells > 0 && fin.stats.evals > 0);
  }
  assert.equal(M.sample('mug').name, 'Mug'); M.sample('mug').shapes.length = 0; assert.equal(M.SAMPLES.mug.shapes.length, 4, 'sample() hands out copies');
});
// Random documents: every kind, every command, blends, mirrors, modifiers, groups. The pairs named first are ones that once went wrong
// (an open edge where two sheets of surface shared a cell, a fold, a hull that ran out of room); the rest are simply the next thirty.
function randomModel(seed, n) {
  let s = (seed * 7919 + n * 104729) | 0; const rnd = () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const pick = (a) => a[Math.floor(rnd() * a.length)], r = (a, b) => +(a + (b - a) * rnd()).toFixed(3), kinds = ['box', 'ball', 'ellipsoid', 'capsule', 'cylinder', 'cone', 'torus', 'wedge', 'prism', 'pyramid', 'lathe', 'extrude', 'tube'];
  const shape = (i) => { const kind = pick(kinds), p = {};
    if (kind === 'box' || kind === 'wedge' || kind === 'pyramid' || kind === 'ellipsoid') p.size = [r(0.15, 0.6), r(0.15, 0.6), r(0.15, 0.6)];
    if (kind === 'ball') p.radius = r(0.1, 0.3); if (kind === 'capsule') { p.radius = r(0.06, 0.15); p.height = r(0.3, 0.7); if (rnd() < 0.5) p.top = r(0.03, 0.15); }
    if (kind === 'cylinder' || kind === 'prism') { p.radius = r(0.08, 0.3); p.height = r(0.1, 0.6); if (rnd() < 0.3) p.round = r(0, 0.04); } if (kind === 'prism') p.sides = 3 + Math.floor(rnd() * 6);
    if (kind === 'cone') { p.radius = r(0.1, 0.3); p.top = rnd() < 0.5 ? 0 : r(0.03, 0.2); p.height = r(0.2, 0.6); } if (kind === 'torus') { p.radius = r(0.15, 0.3); p.tube = r(0.04, 0.1); }
    if (kind === 'lathe') { p.points = [[r(0.05, 0.25), 0], [r(0.1, 0.3), r(0.1, 0.2)], [r(0.05, 0.2), r(0.25, 0.4)], [r(0.02, 0.15), r(0.45, 0.6)]]; p.smooth = rnd() < 0.5; }
    if (kind === 'extrude') { p.points = [[-0.2, -0.15], [0.2, -0.15], [r(0.05, 0.25), r(0.05, 0.2)], [0, r(0.1, 0.3)], [-0.2, 0.1]]; p.depth = r(0.06, 0.3); if (rnd() < 0.3) p.bevel = 0.02; }
    if (kind === 'tube') { p.points = [[0, 0, 0], [r(-0.2, 0.2), r(0.1, 0.3), r(-0.2, 0.2)], [r(-0.3, 0.3), r(0.3, 0.5), r(-0.3, 0.3)]]; p.radius = r(0.04, 0.09); if (rnd() < 0.5) p.end = r(0.02, 0.08); }
    const op = i === 0 ? 'add' : pick(['add', 'add', 'add', 'add', 'cut', 'cut', 'keep', 'paint', 'paint']), mods = {};
    if (rnd() < 0.12) mods.twist = r(-120, 120); if (rnd() < 0.12) mods.taper = r(-0.6, 0.6); if (rnd() < 0.1) mods.bend = r(-80, 80); if (rnd() < 0.08) mods.inflate = r(0, 0.03); if (rnd() < 0.08) mods.shell = r(0.03, 0.06);
    if (rnd() < 0.1) mods.repeat = { count: 2 + Math.floor(rnd() * 2), axis: pick(['x', 'y', 'z']), spacing: r(0.15, 0.4) }; if (rnd() < 0.08) mods.radial = { count: 2 + Math.floor(rnd() * 4), axis: 'y' };
    return { id: 'f' + i, kind, p, pos: op === 'keep' ? [r(-0.1, 0.1), r(0.3, 0.5), r(-0.1, 0.1)] : [r(-0.35, 0.35), r(0.15, 0.7), r(-0.35, 0.35)], rot: rnd() < 0.5 ? [0, 0, 0] : [r(-90, 90), r(-180, 180), r(-90, 90)], scale: rnd() < 0.15 ? [r(0.6, 1.4), r(0.6, 1.4), r(0.6, 1.4)] : 1,
      op, blend: rnd() < 0.45 ? r(0.01, 0.12) : 0, mirror: rnd() < 0.25 ? 'x' : null, color: '#' + Math.floor(rnd() * 0xffffff).toString(16).padStart(6, '0'), finish: pick(M.FINISH_NAMES), mods }; };
  const count = 2 + Math.floor(rnd() * 7), shapes = Array.from({ length: count }, (_, i) => shape(i));
  if (rnd() < 0.3 && count > 3) { shapes.splice(1, 0, { id: 'g', kind: 'group', op: pick(['add', 'cut']), blend: rnd() < 0.5 ? 0.03 : 0, pos: [r(-0.1, 0.1), 0, 0], rot: [0, r(-40, 40), 0], mirror: rnd() < 0.3 ? 'x' : null }); shapes[2].parent = 'g'; shapes[3].parent = 'g'; }
  return { schema: M.SCHEMA, name: `random ${seed}/${n}`, settings: { detail: pick([0.02, 0.025, 0.03, 0.016]) }, shapes };
}
test('random models, the awkward ones found so far among them, all build closed and right side out', () => {
  const which = [[8, 29], [4, 124], [6, 147], [4, 190], [7, 96], [8, 129], [9, 24], [1, 10]]; for (let n = 0; n < 30; n++) which.push([5, n]); let built = 0, folded = 0;
  for (const [seed, n] of which) {
    const d = randomModel(seed, n), what = d.name, res = M.buildModel(d, n % 3 === 0 ? { detail: 'draft' } : {}); assert.ok(res.def && res.stats, what);
    if (!res.mesh.index.length) continue; const s = sound(res, what, 2e-3); built++; folded += s.flipped;      // (all of a random model may be cut away; one that is left must be sound)
    if (res.def.collider && res.def.collider.type === 'hulls') for (const h of res.def.collider.hulls) assert.ok(h.length >= 12 && h.length <= 48 * 3 && h.every(Number.isFinite), what + ': a hull is 4 to 48 corners, all of them numbers');
  }
  assert.ok(built >= 34, `${built} of ${which.length} random models left something to build`); assert.ok(folded <= 3, `${folded} triangles in all face against their normals`);
});
test('a model too fine for the cell budget is coarsened, and says so', () => {
  const r = build([S('ball', { radius: 1 }, { pos: [0, 1, 0] })], { detail: 0.002 }, { maxCells: 2e5 }); sound(r, 'coarsened'); assert.ok(r.stats.coarsened && r.stats.detail > 0.02 && r.stats.cells <= 2e5);
  assert.match(r.problems[0].message, /too large to build at a detail of 0.002 m; it was built at 0.0\d+ m instead/); assert.equal(build([S('ball', { radius: 1 })], { detail: 0.05 }).stats.coarsened, false);
  const thin = build([S('box', {}, { pos: [0, 0.5, 0] }), S('box', { size: [0.01, 0.5, 0.5] }, { name: 'Fin', pos: [0, 1.2, 0] })]); assert.match(thin.problems[0].message, /"Fin" is only 0.01 m thick, hardly more than one cell at a detail of 0.02 m: it may come out ragged or not at all. Make the model's detail finer/); assert.equal(build([S('box', { size: [0.01, 0.5, 0.5] })], {}, { detail: 'draft' }).problems.length, 0, 'a draft does not nag');
});
test('nothing to build gives an empty mesh and says why; hidden shapes take no part', () => {
  const none = M.buildModel(M.newModel('Empty')); assert.equal(none.mesh.index.length, 0); assert.equal(none.def.collider, null); assert.match(none.problems[0].message, /no shapes yet/);
  const hid = build([S('box', {}, { hidden: true })]); assert.equal(hid.mesh.position.length, 0); assert.match(hid.problems[0].message, /nothing is added/);
  const a = build([S('box', {}, { id: 'a' }), S('ball', { radius: 0.4 }, { id: 'b', pos: [0.5, 0.5, 0], hidden: true })]); near(survey(a.mesh).volume, 1, 1e-6, 'the hidden ball is not there');
  const g = build([S('box', {}, { id: 'a' }), S('group', {}, { id: 'g', hidden: true }), S('ball', { radius: 0.4 }, { parent: 'g', pos: [0.5, 0.5, 0] })]); near(survey(g.mesh).volume, 1, 1e-6, 'nor is anything in a hidden group');
  const only = M.buildModel(doc([S('box', {}, { id: 'a' }), S('ball', { radius: 0.2 }, { id: 'b', op: 'cut', pos: [0, 0.5, 0] })]), { only: 'b' }); near(survey(only.mesh).volume, 4 / 3 * Math.PI * 0.008, 0.0005, 'only: the cutter built by itself');
});

// ------------------------------------------------------------------------------------------------ colour and surface
test('colours are linear; a blend shades from one colour to the other, an unblended join is a crisp line', () => {
  const pair = (blend) => build([S('ball', { radius: 0.4 }, { pos: [-0.25, 0.5, 0], color: '#ff0000', finish: 'matte' }), S('ball', { radius: 0.3 }, { pos: [0.3, 0.5, 0], blend, color: '#0000ff', finish: 'metal' })]);
  const mixed = (r) => { const C = r.mesh.color, Sf = r.mesh.surface; let n = 0, metalMixed = 0; for (let v = 0; v < C.length / 3; v++) { if (C[v * 3] > 0.05 && C[v * 3 + 2] > 0.05) n++; if (Sf[v * 4 + 1] > 0.05 && Sf[v * 4 + 1] < 0.95) metalMixed++; } return [n, metalMixed]; };
  const soft = pair(0.15), hard = pair(0), [n1, m1] = mixed(soft), [n0, m0] = mixed(hard); assert.ok(n1 > 100 && m1 > 100, `blended: ${n1} vertices between the colours`); assert.equal(n0, 0, 'unblended: none'); assert.equal(m0, 0);
  const one = build([S('box', {}, { color: '#808080', finish: 'gloss', rough: 0.3, glow: 0.5 })]); near(one.mesh.color[0], srgb('#808080')[0], 1e-6, 'sRGB grey is 0.216 linear'); near(one.mesh.color[0], 0.2158, 0.0005, 'linear'); assert.deepEqual([...one.mesh.surface.slice(0, 4)].map((v) => +v.toFixed(3)), [0.3, 0, 0.5, 1]);
  // the seam of the unblended pair carries both colours at the same place
  const at = new Map(), P = hard.mesh.position, C = hard.mesh.color; let both = 0; for (let v = 0; v < P.length / 3; v++) { const k = P[v * 3] + ',' + P[v * 3 + 1] + ',' + P[v * 3 + 2], red = C[v * 3] > 0.5 ? 1 : 2; at.set(k, (at.get(k) || 0) | red); } for (const m of at.values()) if (m === 3) both++; assert.ok(both > 40, `${both} seam points carry both colours`);
  assert.equal(hard.mesh.shape[0] <= 1, true); assert.deepEqual([...new Set(hard.mesh.shape)].sort(), [0, 1]);
});
test('a cut face takes the cutter\'s colour', () => {
  const r = build([S('box', { size: [1, 1, 1] }, { pos: [0, 0.5, 0], color: '#ff0000' }), S('cylinder', { radius: 0.25, height: 2 }, { pos: [0, 0.5, 0], op: 'cut', color: '#00ff00' })]), P = r.mesh.position, C = r.mesh.color;
  for (let v = 0; v < P.length / 3; v++) { const rad = Math.hypot(P[v * 3], P[v * 3 + 2]); if (rad < 0.249 && P[v * 3 + 1] > 0.05 && P[v * 3 + 1] < 0.95) assert.ok(C[v * 3 + 1] > 0.9 && r.mesh.shape[v] === 1, 'inside the bore is green'); if (rad > 0.3) assert.ok(C[v * 3] > 0.9 && r.mesh.shape[v] === 0, 'the rest is red'); }
});
test('paint recolours what lies inside it, moves nothing off the surface, and leaves later shapes alone', () => {
  const body = S('ball', { radius: 0.5 }, { pos: [0, 0.5, 0], color: '#ffffff' }), band = S('box', { size: [2, 0.2, 2] }, { pos: [0, 0.5, 0], op: 'paint', color: '#ff0000', finish: 'gloss' }), plain = build([body]), painted = build([body, band]), s = sound(painted, 'painted'), P = painted.mesh.position, C = painted.mesh.color;
  near(s.volume, survey(plain.mesh).volume, 0.0006, 'volume'); assert.deepEqual(painted.bounds, plain.bounds); let red = 0, white = 0, between = 0, off = 0;
  for (let v = 0; v < P.length / 3; v++) { const y = P[v * 3 + 1] - 0.5, isRed = C[v * 3 + 1] < 0.02, isWhite = C[v * 3 + 1] > 0.98; if (isRed) red++; else if (isWhite) white++; else between++; if (Math.abs(Math.hypot(P[v * 3], y, P[v * 3 + 2]) - 0.5) > 0.004) off++; if (isRed) { assert.ok(Math.abs(y) < 0.1 + 0.002, 'red only in the band: y ' + y); assert.equal(painted.mesh.surface[v * 4 + 3], 1); assert.equal(painted.mesh.shape[v], 1); } else if (isWhite) assert.ok(Math.abs(y) > 0.1 - 0.002, 'white only outside it: y ' + y); }
  assert.ok(red > 500 && white > 1000 && between === 0 && off === 0, `a crisp band: ${red} red, ${white} white, ${between} in between, ${off} off the ball`);
  const soft = build([body, { ...band, blend: 0.12 }]); let mid = 0; for (let v = 0; v < soft.mesh.color.length / 3; v++) if (soft.mesh.color[v * 3 + 1] > 0.1 && soft.mesh.color[v * 3 + 1] < 0.9) mid++; assert.ok(mid > 300, `a soft edge when asked for: ${mid} vertices shade between`);
  const later = build([body, band, S('ball', { radius: 0.2 }, { pos: [0.5, 0.5, 0], color: '#0000ff' })]), Q = later.mesh.position; for (let v = 0; v < Q.length / 3; v++) if (later.mesh.shape[v] === 2) assert.ok(later.mesh.color[v * 3 + 2] > 0.98 && later.mesh.color[v * 3] < 0.02, 'a shape added after the paint is not painted');
  const eye = build([body, S('group', {}, { id: 'stencil', op: 'paint', color: '#00ff00' }), S('ball', { radius: 0.15 }, { parent: 'stencil', pos: [0, 0.5, 0.5] }), S('ball', { radius: 0.08 }, { parent: 'stencil', pos: [0, 0.5, 0.5], op: 'cut' })]); let green = 0; for (let v = 0; v < eye.mesh.color.length / 3; v++) if (eye.mesh.color[v * 3] < 0.02) { green++; const d = Math.hypot(eye.mesh.position[v * 3], eye.mesh.position[v * 3 + 1] - 0.5, eye.mesh.position[v * 3 + 2] - 0.5); assert.ok(d < 0.152 && d > 0.078, 'a group as a stencil paints a ring: ' + d); } assert.ok(green > 30);
});

// ------------------------------------------------------------------------------------------------ characters
test('skin weights: four at most, summing to one; a limb follows its bones and shares at the joints', () => {
  const J = rig.joints, arm = { id: 'arm', kind: 'capsule', p: { radius: 0.045, height: +(J.upperArmR[1] - J.handR[1] + 0.29).toFixed(4) }, pos: [J.forearmR[0], (J.upperArmR[1] + J.handR[1]) / 2 - 0.1, 0], bone: 'upperArmR', mirror: 'x' };      // one capsule for the whole arm, hand and all
  const r = M.buildModel(doc([S('ellipsoid', { size: [0.34, 0.6, 0.22] }, { pos: [0, 1.15, 0], bone: 'chest' }), arm], { detail: 0.0125 }), { rig }), m = r.mesh, n = m.position.length / 3; assert.equal(m.skinIndex.length, n * 4); assert.equal(m.skinWeight.length, n * 4); assert.deepEqual(r.problems, []);
  let mid = 0, elbow = 0, upper = 0, left = 0, hand = 0;
  for (let v = 0; v < n; v++) {
    let sum = 0; for (let k = 0; k < 4; k++) { const w = m.skinWeight[v * 4 + k]; assert.ok(w >= 0 && w <= 1 && m.skinIndex[v * 4 + k] < rig.bones.length); sum += w; } near(sum, 1, 1e-5, 'weights sum to one');
    const x = m.position[v * 3], y = m.position[v * 3 + 1], w = weights(m, v); if (m.shape[v] !== 1) continue;
    if (x > 0 && Math.abs(y - (J.forearmR[1] + J.handR[1]) / 2) < 0.02) { mid++; near(w.forearmR || 0, 1, 1e-6, 'the middle of the forearm follows the forearm'); }
    if (x > 0 && Math.abs(y - J.forearmR[1]) < 0.004) { elbow++; assert.ok(w.upperArmR > 0.3 && w.forearmR > 0.3, 'the elbow is shared: ' + JSON.stringify(w)); }
    if (x > 0.15 && Math.abs(y - (J.upperArmR[1] + J.forearmR[1]) / 2) < 0.02) { upper++; near(w.upperArmR || 0, 1, 1e-6, 'the upper arm'); }
    if (x > 0 && y < J.handR[1] - 0.075) { hand++; near(w.handR || 0, 1, 1e-6, 'past the wrist'); }
    if (x < 0 && Math.abs(y - (J.forearmL[1] + J.handL[1]) / 2) < 0.02) { left++; near(w.forearmL || 0, 1, 1e-6, 'the mirrored arm follows the left bones'); }
  }
  assert.ok(mid > 20 && elbow > 5 && upper > 5 && left > 20 && hand > 5, `found ${mid} forearm, ${elbow} elbow, ${upper} upper arm, ${hand} hand, ${left} left forearm vertices`);
  const rigid = M.buildModel(doc([{ ...arm, rigid: true, mirror: null }]), { rig }); for (let v = 0; v < rigid.mesh.position.length / 3; v++) near(weights(rigid.mesh, v).upperArmR, 1, 1e-6, 'a rigid shape stays on its own bone');
  const lost = M.buildModel(doc([S('ball', { radius: 0.2 }, { pos: [0, 1, 0], bone: 'wing' }), S('ball', { radius: 0.2 }, { pos: [0, 0.3, 0] })]), { rig }); assert.match(lost.problems[0].message, /follows a bone called "wing", which this skeleton does not have; it follows hips instead/); for (let v = 0; v < lost.mesh.position.length / 3; v++) near(weights(lost.mesh, v).hips, 1, 1e-6, 'no bone, or an unknown one: the hips');
  assert.equal(build([S('ball')]).mesh.skinIndex, undefined, 'no rig, no weights');
});
test('the humanoid sample is on the standard skeleton, and bends without tearing', () => {
  for (const [name, at] of Object.entries(STANDARD_JOINTS)) for (let k = 0; k < 3; k++) near(rig.joints[name][k], at[k], 1e-4, `the baked joint ${name} matches figure/rig.js`);
  const r = builtSamples.humanoid || M.buildModel(M.SAMPLES.humanoid, { rig }), m = r.mesh, n = m.position.length / 3, used = new Set(); for (let v = 0; v < n; v++) for (const b of Object.keys(weights(m, v))) used.add(b);
  for (const b of ['hips', 'spine', 'chest', 'head', 'upperArmL', 'upperArmR', 'forearmL', 'forearmR', 'handL', 'handR', 'upperLegL', 'upperLegR', 'lowerLegL', 'lowerLegR', 'footL', 'footR']) assert.ok(used.has(b), 'some vertex follows ' + b);
  near(r.bounds.max[1], 1.75, 0.03, 'height'); near(r.def.mass, 70, 25, 'weighs about what a person does');
  // bend the right elbow a right angle: no edge of the forearm or upper arm may stretch far, which it would if neighbours followed different bones outright
  const J = rig.joints.forearmR, bent = (v) => { const p = [m.position[v * 3], m.position[v * 3 + 1], m.position[v * 3 + 2]], w = weights(m, v), f = (w.forearmR || 0) + (w.handR || 0), y = p[1] - J[1], z = p[2] - J[2]; return [p[0], p[1] + f * ((y * 0 + z * 1) + J[1] - p[1]), p[2] + f * ((-y) + J[2] - p[2])]; };
  let worst = 0; for (let t = 0; t < m.index.length; t += 3) for (let e = 0; e < 3; e++) { const a = m.index[t + e], b = m.index[t + (e + 1) % 3]; if (m.position[a * 3] < 0.15) continue; const before = Math.hypot(m.position[a * 3] - m.position[b * 3], m.position[a * 3 + 1] - m.position[b * 3 + 1], m.position[a * 3 + 2] - m.position[b * 3 + 2]), A = bent(a), B = bent(b), after = Math.hypot(A[0] - B[0], A[1] - B[1], A[2] - B[2]); worst = Math.max(worst, after - 2.2 * before); }
  assert.ok(worst < 0.003, `bending the elbow a right angle pulls no edge to more than 2.2 times its length and ${(worst * 1000).toFixed(1)} mm`);
  const taller = humanoidFor(makeRig({ height: 1.2 })); near(M.buildModel(taller, { detail: 'draft' }).bounds.max[1], 1.2, 0.03, 'humanoidFor lays the character out on another build of the skeleton');
});

// ------------------------------------------------------------------------------------------------ physics
test('the collider is the simplest honest one', () => {
  const C = (shapes, settings, opts) => build(shapes, settings, opts).def, box = C([S('box', { size: [1, 0.5, 2], round: 0.02 }, { pos: [0, 0.25, 0] })]); assert.equal(box.collider.type, 'box'); assert.deepEqual(box.collider.half.map((v) => +v.toFixed(2)), [0.5, 0.25, 1]); assert.deepEqual(box.collider.center.map((v) => +v.toFixed(2)), [0, 0.25, 0]); assert.deepEqual(box.size.map((v) => +v.toFixed(2)), [1, 0.5, 2]);
  near(box.mass, 600 * 1 * 0.5 * 2, 12, 'mass from volume and density'); assert.equal(C([S('box')], { mass: 12 }).mass, 12); assert.equal(C([S('box')], { friction: 0.9, restitution: 0.4 }).friction, 0.9);
  const ball = C([S('ball', { radius: 0.3 }, { pos: [0, 0.3, 0] })]); assert.equal(ball.collider.type, 'ball'); near(ball.collider.radius, 0.3, 0.003, 'radius');
  const cyl = C([S('cylinder', { radius: 0.2, height: 1 }, { pos: [0, 0.5, 0], rot: [0, 0, 90] })]); assert.equal(cyl.collider.type, 'cylinder'); assert.equal(cyl.collider.axis, 'x'); near(cyl.collider.halfHeight, 0.5, 0.003, 'half height'); near(cyl.collider.radius, 0.2, 0.003, 'radius');
  const table = [S('box', { size: [1, 0.1, 0.6] }, { pos: [0, 0.55, 0] }), S('cylinder', { radius: 0.04, height: 0.5 }, { pos: [0.4, 0.25, 0.2], mirror: 'x' }), S('cylinder', { radius: 0.04, height: 0.5 }, { pos: [0.4, 0.25, -0.2], mirror: 'x' })], multi = C(table).collider; assert.equal(multi.type, 'multi'); assert.equal(multi.parts.length, 5); assert.deepEqual(multi.parts.map((p) => p.type).sort(), ['box', 'cylinder', 'cylinder', 'cylinder', 'cylinder']);
  const blended = C(table.map((s, i) => i ? { ...s, blend: 0.03 } : s)).collider; assert.equal(blended.type, 'hulls'); assert.ok(blended.hulls.length >= 3 && blended.hulls.length <= 8, 'a blended table is cut into several hulls: ' + blended.hulls.length); assert.equal(blended.volumes.length, blended.hulls.length);
  const ell = C([S('box', { size: [1, 0.3, 0.3] }, { pos: [0, 0.15, 0], rot: [0, 30, 0] }), S('box', { size: [0.3, 1, 0.3] }, { pos: [-0.3, 0.5, 0.17], rot: [0, 30, 0], blend: 0.02 })]).collider; assert.equal(ell.type, 'hulls'); assert.ok(ell.hulls.length >= 2, 'an L is more than one hull'); for (const h of [...blended.hulls, ...ell.hulls]) assert.ok(h.length % 3 === 0 && h.length / 3 >= 4 && h.length / 3 <= 48 && h.every(Number.isFinite), 'a hull has 4 to 48 points');
  const hullSum = ell.volumes.reduce((a, b) => a + b, 0); assert.ok(hullSum < 1.45 * 0.18 && hullSum > 0.8 * 0.18, `the L's hulls hold ${hullSum.toFixed(3)} m3 for 0.18 of model`);
  const blob = C([S('ellipsoid', { size: [1, 0.5, 0.7] }, { pos: [0, 0.25, 0] }), S('ball', { radius: 0.3 }, { pos: [0.3, 0.3, 0], blend: 0.2 })]).collider; assert.equal(blob.type, 'hulls'); assert.equal(blob.hulls.length, 1, 'a rounded lump is one hull'); assert.ok(blob.hulls[0].length / 3 <= 48 && blob.hulls[0].length / 3 >= 24);
  const mug = (builtSamples.mug || M.buildModel(M.SAMPLES.mug)).def.collider; assert.ok(mug.type === 'hulls' && mug.hulls.length >= 4, 'a mug is hollow: several hulls');
  assert.equal(C(table, { collider: 'box' }).collider.type, 'box'); assert.equal(C(table, { collider: 'hull' }).collider.hulls.length, 1); assert.equal(C(table, { collider: 'none' }).collider, null); assert.equal(C(table, {}, { collider: false }).collider, null);
  const shapes = C([S('box', { size: [1, 0.1, 0.6] }, { pos: [0, 0.55, 0], rot: [0, 30, 0] }), S('ball', { radius: 0.2 }, { pos: [0, 0.2, 0], blend: 0.1 })], { collider: 'shapes' }).collider; assert.equal(shapes.type, 'multi'); assert.deepEqual(shapes.parts.map((p) => p.type), ['box', 'ball']);
});
test('quickhull holds every point, and keeps to its limit of corners', () => {
  const pts = []; for (let i = 0; i < 3000; i++) { const h = (a) => { const v = Math.sin(i * 127.1 + a * 311.7) * 43758.5453; return v - Math.floor(v); }; pts.push(h(1) * 2 - 1, (h(2) * 2 - 1) * 0.5, (h(3) * 2 - 1) * 0.3); }
  const P = Float64Array.from(pts), full = M.quickHull(P, 4000), few = M.quickHull(P, 20); assert.ok(few.points.length / 3 <= 20); assert.ok(full.volume > few.volume && few.volume > 0.8 * full.volume && full.volume < 2 * 1 * 0.6);
  const F = full.faces, H = full.points; let out = 0; for (let t = 0; t < F.length; t += 3) { const a = F[t] * 3, b = F[t + 1] * 3, c = F[t + 2] * 3, nx = (H[b + 1] - H[a + 1]) * (H[c + 2] - H[a + 2]) - (H[b + 2] - H[a + 2]) * (H[c + 1] - H[a + 1]), ny = (H[b + 2] - H[a + 2]) * (H[c] - H[a]) - (H[b] - H[a]) * (H[c + 2] - H[a + 2]), nz = (H[b] - H[a]) * (H[c + 1] - H[a + 1]) - (H[b + 1] - H[a + 1]) * (H[c] - H[a]), l = Math.hypot(nx, ny, nz);
    for (let i = 0; i < P.length; i += 30) if (((P[i] - H[a]) * nx + (P[i + 1] - H[a + 1]) * ny + (P[i + 2] - H[a + 2]) * nz) / l > 1e-4) out++; } assert.equal(out, 0, 'no point lies outside the full hull');
  assert.equal(M.quickHull(Float64Array.from([0, 0, 0, 1, 0, 0, 0, 1, 0, 1, 1, 0]), 8), null, 'flat points have no hull');
});

// ------------------------------------------------------------------------------------------------ picking and export
test('pickShape finds the shape a ray meets first', () => {
  const d = doc([S('box', { size: [1, 1, 1] }, { id: 'crate', pos: [0, 0.5, 0] }), S('cylinder', { radius: 0.25, height: 2 }, { id: 'bore', pos: [0, 0.5, 0], op: 'cut' }), S('ball', { radius: 0.2 }, { id: 'knob', pos: [0.5, 0.5, 0], mirror: 'x' }), S('ball', { radius: 0.15 }, { id: 'dot', pos: [0, 0.5, 0.5], op: 'paint' }), S('ball', { radius: 0.3 }, { id: 'ghost', pos: [0, 1.6, 0], hidden: true })]);
  const top = M.pickShape(d, [0.4, 3, 0.4], [0, -1, 0]); assert.equal(top.id, 'crate'); near(top.dist, 2, 1e-3, 'distance'); near(top.point[1], 1, 1e-3, 'point'); near(top.normal[1], 1, 1e-3, 'normal');
  assert.equal(M.pickShape(d, [0.1, 3, 0.1], [0, -1, 0]), null, 'straight down the bore, and out the bottom'); assert.equal(M.pickShape(d, [0.1, 3, 0.2], [0.02, -1, 0]).id, 'bore', 'the wall of the bore is the cutter\'s');
  assert.equal(M.pickShape(d, [3, 0.5, 0], [-1, 0, 0]).id, 'knob'); assert.equal(M.pickShape(d, [-3, 0.5, 0], [2, 0, 0]).id, 'knob', 'the mirror image is the same shape'); near(M.pickShape(d, [-3, 0.5, 0], [1, 0, 0]).dist, 2.3, 1e-3, 'distance to the mirrored knob');
  assert.equal(M.pickShape(d, [0.4, 0.5, 3], [0, 0, -1]).id, 'crate'); assert.equal(M.pickShape(d, [0.3, 0.9, 3], [0, 0, -1]).id, 'crate'); assert.equal(M.pickShape(d, [0.05, 0.55, 3], [0, 0, -1]).id, 'dot', 'a painted patch answers as the paint');
  assert.equal(M.pickShape(d, [0, 1.6, 3], [0, 0, -1]), null, 'a hidden shape is not hit'); assert.equal(M.pickShape(d, [5, 5, 5], [0, 1, 0]), null); assert.equal(M.pickShape(d, [0.4, 3, 0.4], [0, -1, 0], 1.5), null, 'too far');
});
test('OBJ export lists every vertex, normal and face', () => {
  const r = builtSamples.trafficCone || M.buildModel(M.SAMPLES.trafficCone), text = M.toOBJ(r), lines = text.split('\n'), count = (re) => lines.filter((l) => re.test(l)).length;
  assert.equal(count(/^v /), r.mesh.position.length / 3); assert.equal(count(/^vn /), r.mesh.normal.length / 3); assert.equal(count(/^f /), r.mesh.index.length / 3); assert.match(text, /^o Traffic_cone$/m);
  const v = lines.find((l) => l.startsWith('v ')).split(' ').map(Number); assert.equal(v.length, 7, 'position and colour'); assert.ok(v.slice(4).every((c) => c >= 0 && c <= 1)); const f = lines.find((l) => l.startsWith('f ')); assert.match(f, /^f \d+\/\/\d+ \d+\/\/\d+ \d+\/\/\d+$/);
  assert.ok(lines.filter((l) => l.startsWith('f ')).every((l) => l.match(/\d+/g).every((i) => +i >= 1 && +i <= r.mesh.position.length / 3)));
});
// the structure of a .glb, checked: header, chunks, and every accessor inside its view inside the buffer
function readGLB(u8) {
  const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength); assert.equal(dv.getUint32(0, true), 0x46546c67, 'magic'); assert.equal(dv.getUint32(4, true), 2, 'version'); assert.equal(dv.getUint32(8, true), u8.length, 'total length');
  const jl = dv.getUint32(12, true); assert.equal(dv.getUint32(16, true), 0x4e4f534a, 'first chunk is JSON'); assert.equal(jl % 4, 0); const json = JSON.parse(new TextDecoder().decode(u8.subarray(20, 20 + jl)));
  if (20 + jl === u8.length) { assert.equal(json.buffers, undefined, 'no buffer without a binary chunk'); return { json, read: null }; }
  const bl = dv.getUint32(20 + jl, true); assert.equal(dv.getUint32(24 + jl, true), 0x004e4942, 'second chunk is BIN'); assert.equal(bl % 4, 0); assert.equal(28 + jl + bl, u8.length, 'chunks fill the file'); assert.equal(json.buffers[0].byteLength, bl); assert.equal(json.asset.version, '2.0');
  const bin = u8.subarray(28 + jl), comps = { 5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4 }, widths = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 }, read = (i) => { const a = json.accessors[i], v = json.bufferViews[a.bufferView], size = comps[a.componentType] * widths[a.type];
    assert.ok(v.byteOffset % 4 === 0 && v.byteOffset + v.byteLength <= bl, 'view inside the buffer'); assert.ok((a.byteOffset || 0) + a.count * size <= v.byteLength, 'accessor inside its view');
    const T = { 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array }[a.componentType]; return new T(bin.buffer.slice(bin.byteOffset + v.byteOffset, bin.byteOffset + v.byteOffset + a.count * size)); };
  return { json, read };
}
test('GLB export is a well-formed binary glTF with the mesh in it', () => {
  const r = builtSamples.rocket || M.buildModel(M.SAMPLES.rocket), { json, read } = readGLB(M.toGLB(r, { name: 'Rocket' })), prims = json.meshes[0].primitives, nV = r.mesh.position.length / 3; assert.equal(json.scenes[json.scene].nodes[0], 0); assert.equal(json.nodes[0].mesh, 0); assert.equal(json.nodes[0].name, 'Rocket');
  for (const k of ['POSITION', 'NORMAL', 'COLOR_0']) { const a = json.accessors[prims[0].attributes[k]]; assert.equal(a.count, nV, k); assert.equal(a.type, 'VEC3'); assert.equal(a.componentType, 5126); }
  const pos = json.accessors[prims[0].attributes.POSITION]; for (let k = 0; k < 3; k++) { near(pos.min[k], r.bounds.min[k], 2e-5, 'POSITION min'); near(pos.max[k], r.bounds.max[k], 2e-5, 'POSITION max'); }
  assert.ok(bytes(read(prims[0].attributes.POSITION)).equals(bytes(r.mesh.position))); assert.ok(bytes(read(prims[0].attributes.COLOR_0)).equals(bytes(r.mesh.color)));
  let tris = 0; for (const p of prims) { assert.equal(p.mode, 4); const idx = read(p.indices), a = json.accessors[p.indices]; assert.equal(a.componentType, 5125); assert.equal(a.count % 3, 0); assert.ok(idx.every((i) => i < nV), 'indices in range'); tris += a.count / 3; const m = json.materials[p.material]; assert.ok(m.pbrMetallicRoughness.roughnessFactor >= 0 && m.pbrMetallicRoughness.metallicFactor <= 1); }
  assert.equal(tris, r.mesh.index.length / 3); assert.deepEqual(json.materials.map((m) => m.name).sort(), ['glass', 'gloss', 'glow', 'metal']); assert.equal(json.skins, undefined);
  assert.equal(readGLB(M.toGLB(M.buildModel(M.newModel('Empty')))).json.meshes, undefined, 'an empty model is still a sound file');
});
test('a GLB of a rigged model carries its joints, weights and skeleton', () => {
  const r = builtSamples.humanoid || M.buildModel(M.SAMPLES.humanoid, { rig }), { json, read } = readGLB(M.toGLB(r)), att = json.meshes[0].primitives[0].attributes, nV = r.mesh.position.length / 3, skin = json.skins[0];
  assert.equal(json.accessors[att.JOINTS_0].count, nV); assert.equal(json.accessors[att.JOINTS_0].type, 'VEC4'); assert.equal(json.accessors[att.JOINTS_0].componentType, 5123); assert.equal(json.accessors[att.WEIGHTS_0].componentType, 5126);
  assert.ok(read(att.JOINTS_0).every((j) => j < rig.bones.length)); assert.ok(bytes(read(att.WEIGHTS_0)).equals(bytes(r.mesh.skinWeight))); assert.equal(json.nodes[0].skin, 0); assert.equal(skin.joints.length, rig.bones.length);
  const ibm = read(skin.inverseBindMatrices); assert.equal(ibm.length, rig.bones.length * 16); assert.equal(json.accessors[skin.inverseBindMatrices].type, 'MAT4');
  // walking the node tree from the root gives each joint its rest position back, and the inverse bind matrix undoes it
  const world = new Map(), walk = (i, at) => { const n = json.nodes[i], t = n.translation || [0, 0, 0], p = [at[0] + t[0], at[1] + t[1], at[2] + t[2]]; world.set(i, p); for (const c of n.children || []) walk(c, p); }; walk(skin.skeleton, [0, 0, 0]);
  skin.joints.forEach((node, b) => { assert.equal(json.nodes[node].name, rig.bones[b].name); for (let k = 0; k < 3; k++) { near(world.get(node)[k], rig.bones[b].pos[k], 1e-5, rig.bones[b].name + ' rest position'); near(ibm[b * 16 + 12 + k], -rig.bones[b].pos[k], 1e-5, 'inverse bind'); } });
  assert.ok(json.scenes[0].nodes.includes(skin.skeleton));
});

// ------------------------------------------------------------------------------------------------ building in slices
await testAsync('the sliced build gives the same mesh as the whole one, and reports its progress', async () => {
  const whole = M.buildModel(M.SAMPLES.mushroomHouse), seen = [], sliced = await M.buildModelAsync(M.SAMPLES.mushroomHouse, { slice: 2, onProgress: (p) => seen.push(p) });
  assert.ok(same(whole, sliced), 'byte for byte'); assert.deepEqual(whole.def, sliced.def); assert.deepEqual(whole.bounds, sliced.bounds); assert.ok(seen.length >= 4, 'progress was reported ' + seen.length + ' times'); assert.equal(seen[seen.length - 1], 1);
  for (let i = 1; i < seen.length; i++) assert.ok(seen[i] >= seen[i - 1] && seen[i] <= 1, 'progress only goes up'); assert.ok(seen[0] > 0 && seen[0] < 1);
  const [a, b] = await Promise.all([M.buildModelAsync(M.SAMPLES.robot, { slice: 1 }), M.buildModelAsync(M.SAMPLES.chair, { slice: 1 })]); assert.ok(same(a, M.buildModel(M.SAMPLES.robot)) && same(b, M.buildModel(M.SAMPLES.chair)), 'two sliced builds at once do not disturb each other');
  const r = await M.buildModelAsync(M.SAMPLES.humanoid, { rig, slice: 3 }); assert.ok(same(r, M.buildModel(M.SAMPLES.humanoid, { rig })), 'weights too');
});
await testAsync('a build can be stopped', async () => {
  const ctl = new AbortController(); let ticks = 0; const p = M.buildModelAsync(M.SAMPLES.crate, { slice: 1, signal: ctl.signal, onProgress: () => { if (++ticks === 3) ctl.abort(); } });
  await assert.rejects(p, (err) => err.name === 'AbortError'); assert.equal(ticks, 3, 'nothing more is done after the stop');
  const before = new AbortController(); before.abort(); await assert.rejects(M.buildModelAsync(M.SAMPLES.mug, { signal: before.signal }), { name: 'AbortError' });
  const after = M.buildModel(M.SAMPLES.trafficCone); sound(after, 'a build after a stopped one'); assert.ok(same(after, M.buildModel(M.SAMPLES.trafficCone)), 'and what it borrowed was given back');
});

console.log(`${passed} of ${total} model tests passed`);
process.exit(passed === total ? 0 : 1);

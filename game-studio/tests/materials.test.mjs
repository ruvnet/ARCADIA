// Materials without a screen: the document, the world that keeps it, the library's table, how a surface is laid on a thing, and from a
// picture to a material.   node tests/materials.test.mjs
import fs from 'node:fs'; import assert from 'node:assert/strict'; import { createHash } from 'node:crypto';
import { SCHEMA, FIELDS, FEELS, GROUPS, LIMITS, repairMaterial, newMaterial, setMaterial, surfaceOf, worn, usersOf, materialText, readable } from '../engine/material/material.js';
import { layOver, layModel, parted, wayOf, wears } from '../engine/material/lay.js';
import { WHAT, fromPixels, madeOf, SIZE } from '../engine/material/frompicture.js';
import { GRADES, STEEP, sight, onFace, along, march, toLight, shade, nudge } from '../engine/material/parallax.js';
import { catalog, newWorld, createStore, repair } from '../engine/world.js';
import { KIT, MATERIALS, DRESSED } from '../engine/kit.js';
import { defOf } from '../engine/sim.js';
import { buildModel, repairModel, FINISH_NAMES } from '../engine/model/index.js';
const file = (p) => new URL('../' + p, import.meta.url), man = JSON.parse(fs.readFileSync(file('assets/manifest.json'), 'utf8')), LIB = man.materials, cat = catalog(man);
let n = 0; const test = (name, fn) => { fn(); n++; console.log('  ok', name); };
const world = () => createStore(newWorld('Made of things'), catalog(man)), set = (path, value) => ({ op: 'set', id: 'world', path, value });
// three pictures that are JPEG in name only: nothing here looks inside them
const PIC = { color: 'data:image/jpeg;base64,AAAA', normal: 'data:image/jpeg;base64,BBBB', orm: 'data:image/jpeg;base64,CCCC', size: 512, tile: 1.4, mean: '#887766', rough: 0.8, relief: 1.2, face: 0.9 };

// ---- the document
test('a broken document is mended, and says what was wrong with it', () => {
  const { doc, problems } = repairMaterial({ schema: 'x', name: 'A'.repeat(200), from: 'cheese', color: [2, 0.5, -1], tile: -3, turn: 'north', normal: 99, rough: '0.4', metal: null, glow: NaN, clear: 7, feel: 'soup', shiny: true, wear: { moss: 4, mud: 1 }, picture: { color: 'http://x/y.jpg' } }, LIB);
  assert.equal(doc.schema, SCHEMA); assert.equal(doc.name.length, 80); assert.equal(doc.from, ''); assert.equal(doc.color, '#ff8000'); assert.equal(doc.tile, 0.02); assert.equal(doc.turn, 0); assert.equal(doc.normal, 3); assert.equal(doc.rough, 0.4); assert.ok(!('metal' in doc)); assert.equal(doc.glow, 0); assert.equal(doc.clear, 1); assert.equal(doc.feel, 'plain'); assert.deepEqual(doc.wear, { moss: 1, wet: 0, dust: 0, snow: 0 }); assert.ok(!doc.picture);
  const at = new Set(problems.map((p) => p.path)); for (const k of ['schema', 'name', 'from', 'tile', 'turn', 'normal', 'clear', 'feel', 'shiny', 'wear.moss', 'wear.mud', 'picture']) assert.ok(at.has(k), k);
  for (const m of [null, 7, 'x', []]) assert.equal(repairMaterial(m).doc.name, 'Material'); assert.equal(repairMaterial(doc, LIB).problems.length, 0); assert.deepEqual(repairMaterial(doc, LIB).doc, doc);
});
test('its own pictures are kept whole, or not at all', () => {
  assert.equal(repairMaterial({ picture: PIC }).doc.picture.tile, 1.4); assert.equal(repairMaterial({ picture: { ...PIC, size: 9999 } }).doc.picture.size, 2048);
  for (const bad of [{ ...PIC, orm: undefined }, { ...PIC, normal: 'data:image/png;base64,AAAA' }, { ...PIC, color: 'data:image/jpeg;base64,' + 'A'.repeat(LIMITS.pictureText) }, 'x']) { const r = repairMaterial({ picture: bad }); assert.ok(!r.doc.picture); assert.equal(r.problems.length, 1); }
  const m = newMaterial('P', { picture: PIC }); assert.equal(readable(m).picture, true); assert.equal(m.picture.size, 512); assert.match(materialText(m, 'p'), /^mat:p "P": from a picture/);
});
test('one thing at a time: a field is set by its path, bounded, and given back to the surface when it is taken away', () => {
  const m = newMaterial('Rust', { from: 'rusty-iron' }); assert.equal(setMaterial(m, 'rough', 5), null); assert.equal(m.rough, 1); assert.equal(setMaterial(m, 'wear.moss', 0.3), 0); assert.equal(m.wear.moss, 0.3); assert.equal(setMaterial(m, 'rough', null), 1); assert.ok(!('rough' in m)); assert.equal(setMaterial(m, 'normal', null), 1); assert.equal(m.normal, 1);
  assert.throws(() => setMaterial(m, 'shiny', 1), /nothing called "shiny"/); assert.throws(() => setMaterial(m, 'constructor', 1), /nothing called/); assert.throws(() => setMaterial(m, 'from', 'cheese', LIB), /no surface called "cheese"; it has oak-boards/);
});

// ---- the library
test('the library: fifty surfaces, each with its six files, as large as the table says, and where it came from', () => {
  const want = 'oak-boards dark-panelling red-brick white-brick cobbles flagstones mossy-rock cliff-rock slate-roof clay-tiles straw-thatch lime-plaster concrete asphalt gravel forest-floor meadow sand snow mud rusty-iron brushed-steel brass painted-metal worn-leather wool-weave linen carpet marble terrazzo tatami cedar-bark pine-bark cherry-bark birch-bark moss autumn-leaves river-pebbles wet-sand cracked-earth plaster-over-brick shoji-paper pan-tiles cedar-boards charred-cedar copper-patina corrugated-iron deck-plate indigo-cloth parquet'.split(' ');
  assert.deepEqual(Object.keys(LIB), want); for (const id of want) assert.ok(!FEELS.includes(id) && !FINISH_NAMES.includes(id), `${id} is a plain name already: a thing that has it would never wear the surface`);
  for (const [id, m] of Object.entries(LIB)) {
    assert.ok(m.label && m.label.length < 24 && m.group in GROUPS && FEELS.includes(m.feel), id); assert.ok(m.tile > 0.05 && m.tile < 10 && m.tall > 0.5 && m.tall < 2 && m.rough > 0 && m.rough <= 1 && m.metal >= 0 && m.metal <= 1, id); assert.match(m.mean, /^#[0-9a-f]{6}$/); assert.match(m.credit, /Higgsfield/); assert.ok(['laid', 'strewn', 'drawn'].includes(m.lay) && ['', 'up', 'across'].includes(m.grain) && ['up', 'long'].includes(m.run), id);
    [m.files, m.small].forEach((names, i) => { let sum = 0; for (const f of names) { const b = fs.readFileSync(file(m.dir + f)); assert.ok(b[0] === 0xff && b[1] === 0xd8, m.dir + f); sum += b.length; const size = jpegSize(b); assert.deepEqual(size, i ? [512, 512] : [1024, 1024], m.dir + f); } assert.equal(sum, m.bytes[i], id); });
    { const t = fs.readFileSync(file(m.thumb)); assert.ok(t[0] === 0xff && t.length < 12000 && jpegSize(t)[0] === 160, m.thumb); }
    assert.ok(m.bytes[1] < 300e3, `${id} is ${m.bytes[1]} bytes for a phone`);
  }
});
function jpegSize(b) { for (let i = 2; i < b.length;) { const m = b[i + 1]; if (m >= 0xc0 && m <= 0xc3) return [b.readUInt16BE(i + 7), b.readUInt16BE(i + 5)]; i += 2 + b.readUInt16BE(i + 2); } return null; }

// ---- the world
test('a world with materials goes through text and back unchanged, and one made before them gains an empty table', () => {
  const s = world(); s.apply([set('materials.rust', { name: 'Rusty crates', from: 'rusty-iron', wear: { moss: 0.3 } }), set('materials.floor', { name: 'My floor', picture: PIC, tile: 0.8 }), set('materials.sky', { name: 'Blue', color: '#2040ff', rough: 0.2, coat: 1 }),
    { op: 'add', entity: { kind: 'shape:box', p: { mat: 'mat:rust' } } }, { op: 'add', entity: { kind: 'build:wall', p: { mat: 'red-brick' } } }, { op: 'add', entity: { kind: 'build:slab', p: { mat: 'mat:floor' } } }, set('settings.ground.surface', 'mat:floor'), set('models.stool', { name: 'Stool', shapes: [{ kind: 'box', finish: 'oak-boards' }, { kind: 'ball', finish: 'mat:sky' }] })]);
  const text = JSON.stringify(s.doc), r = repair(JSON.parse(text), catalog(man)); assert.equal(JSON.stringify(r.doc), text); assert.deepEqual(r.problems, []);
  const old = JSON.parse(text); delete old.materials; for (const id of old.order) old.entities[id].p.mat = 'wood'; old.models = {}; old.settings.ground.surface = ''; delete old.settings.ground.surface; const q = repair(old, catalog(man)); assert.deepEqual(q.doc.materials, {}); assert.equal(q.doc.settings.ground.surface, ''); assert.deepEqual(q.problems, []);
});
test('what names nothing falls back: a thing is plain, a shape is matt, the ground is as its type has it, a material is its colour', () => {
  const doc = JSON.parse(JSON.stringify(newWorld('t'))); doc.materials = { a: { name: 'A', from: 'cheese', color: '#ff0000' }, 'No Good': {} }; doc.settings.ground = { ...doc.settings.ground, surface: 'mat:gone' }; doc.entities = { e1: { id: 'e1', kind: 'shape:box', p: { mat: 'mat:gone' } }, e2: { id: 'e2', kind: 'shape:box', p: { mat: 'mat:a' } }, e3: { id: 'e3', kind: 'shape:box', p: { mat: 'red-brick' } } }; doc.order = ['e1', 'e2', 'e3']; doc.models = { m: { name: 'M', shapes: [{ id: 's', kind: 'box', finish: 'mat:gone' }, { id: 't', kind: 'box', finish: 'red-brick' }] } };
  const r = repair(doc, catalog(man)); assert.equal(r.doc.entities.e1.p.mat, 'plain'); assert.equal(r.doc.entities.e2.p.mat, 'mat:a'); assert.equal(r.doc.entities.e3.p.mat, 'red-brick'); assert.equal(r.doc.settings.ground.surface, ''); assert.deepEqual(Object.keys(r.doc.materials), ['a']); assert.equal(r.doc.materials.a.from, ''); assert.deepEqual(r.doc.models.m.shapes.map((s) => s.finish), ['matte', 'red-brick']);
  const said = r.problems.map((p) => p.path).sort(); assert.ok(said.includes('materials.a.from') && said.includes('materials.No Good') && said.includes('settings.ground.surface') && said.includes('models.m.s.finish'), said.join());
  assert.deepEqual(worn({ mat: 'cheese', color: [1, 0, 0] }, LIB, {}), { p: { mat: 'plain', color: [1, 0, 0] }, ref: null }); assert.equal(surfaceOf('constructor', LIB, {}), null); assert.equal(surfaceOf('mat:constructor', LIB, {}), null); assert.equal(surfaceOf('', LIB, {}), null);
  // a page that has no library (an old manifest) still opens the world: nothing is thrown away for want of a table to look in
  const bare = catalog({ assets: {} }), keep = repair({ ...doc, entities: {}, order: [], models: {} }, bare); assert.equal(keep.doc.materials.a.from, 'cheese');
});
test('a material is set whole, or a field at a time, and every step is undone', () => {
  const s = world(); s.apply([set('materials.rust', { name: 'Rust', from: 'rusty-iron' })]); s.apply([set('materials.rust.wear.moss', 0.6), set('materials.rust.tile', 2)]); assert.equal(s.doc.materials.rust.wear.moss, 0.6); assert.equal(s.doc.materials.rust.tile, 2); s.undo(); assert.equal(s.doc.materials.rust.wear.moss, 0); assert.ok(!('tile' in s.doc.materials.rust)); s.redo(); assert.equal(s.doc.materials.rust.tile, 2);
  s.apply([set('materials.rust.tile', null)]); assert.ok(!('tile' in s.doc.materials.rust)); s.undo(); assert.equal(s.doc.materials.rust.tile, 2); s.undo(); s.undo(); assert.deepEqual(s.doc.materials, {}); s.redo(); assert.equal(s.doc.materials.rust.name, 'Rust');
  for (const [path, value, why] of [['materials.Rust', {}, /lower-case/], ['materials.rust.shiny', 1, /nothing called "shiny"/], ['materials.gone.rough', 1, /no material "gone" in this world; it has rust/], ['materials.rust', 7, /a document/], ['materials.x', { from: 'cheese' }, /no surface called "cheese"/], ['materials.gone', null, /there is no material "gone"/], ['settings.ground.surface', 'cheese', /no material called "cheese"/]]) { const was = JSON.stringify(s.doc); assert.throws(() => s.apply([set(path, value)]), why); assert.equal(JSON.stringify(s.doc), was); }
});
test('one that is used cannot be taken away, and says by whom; its pictures are kept when it is written back without them', () => {
  const s = world(); s.apply([set('materials.floor', { name: 'My floor', picture: PIC }), { op: 'add', entity: { id: 'c', name: 'Crate', kind: 'shape:box', p: { mat: 'mat:floor' } } }, set('settings.ground.surface', 'mat:floor'), set('models.stool', { name: 'Stool', shapes: [{ kind: 'box', finish: 'mat:floor' }] })]);
  assert.deepEqual(usersOf(s.doc, 'floor').map((u) => u.name), ['Crate', 'Stool', 'the ground']); assert.throws(() => s.apply([set('materials.floor', null)]), /Crate, Stool, the ground are made of "My floor"/);
  s.apply([set('materials.floor', { ...readable(s.doc.materials.floor), rough: 0.3 })]); assert.equal(s.doc.materials.floor.picture.tile, 1.4); assert.equal(s.doc.materials.floor.rough, 0.3);
  s.apply([{ op: 'set', id: 'c', path: 'p.mat', value: 'wood' }, set('settings.ground.surface', ''), set('models.stool', null), set('materials.floor', null)]); assert.deepEqual(s.doc.materials, {}); s.undo(); assert.equal(s.get('c').p.mat, 'mat:floor');
  for (let i = 0; i < LIMITS.pictures - 1; i++) s.apply([set('materials.p' + i, { name: 'P', picture: PIC })]); assert.throws(() => s.apply([set('materials.p9', { name: 'P', picture: PIC })]), /6 materials with pictures/); s.apply([set('materials.p9', { name: 'P' })]); assert.throws(() => s.apply([set('materials.p9.picture', PIC)]), /6 materials with pictures/);
});
test('what may be named is offered: the plain names first, then the library, then the world\u2019s own', () => {
  const c = catalog(man), s = createStore(newWorld('t'), c), names = () => c.kinds['shape:box'].params.mat.options; assert.equal(names().length, Object.keys(LIB).length + 11); assert.equal(names()[0], 'plain'); assert.ok(names().includes('red-brick')); s.apply([set('materials.rust', { name: 'R' })]); assert.ok(names().includes('mat:rust')); s.undo(); assert.ok(!names().includes('mat:rust')); assert.equal(KIT['shape:box'].params.mat.options.length, 11);
  for (const k of ['shape:box', 'shape:ball', 'shape:cylinder', 'shape:ramp', 'build:wall', 'build:slab', 'item:pad']) assert.ok(c.kinds[k].params.mat.options.includes('marble'), k);
});

// ---- what it does to a thing
const EXPECTED = ['51d4dad928e6', '2f2880e66b87', '047fcfb7cd1e', '551c78cc940e'];
const flat = (mb) => { const n = mb.count, P = new Float32Array(n * 3), N = new Float32Array(n * 3), A = new Float32Array(n); for (let i = 0; i < n; i++) { for (let c = 0; c < 3; c++) { P[i * 3 + c] = mb.data[i * 10 + c]; N[i * 3 + c] = mb.data[i * 10 + 3 + c]; } A[i] = mb.data[i * 10 + 9]; } return { P, N, A, n }; };
const defaults = (k, over) => ({ ...Object.fromEntries(Object.entries(KIT[k].params).map(([name, f]) => [name, structuredClone(f.d)])), ...over });
test('a thing weighs and grips like what its surface is, and what was made of a plain name is made as it always was', () => {
  const box = (mat, own) => defOf({ kind: 'shape:box', p: defaults('shape:box', { mat }) }, man, { materials: own }); assert.equal(box('rusty-iron').mass, box('metal').mass); assert.equal(box('oak-boards').friction, box('wood').friction); assert.equal(box('mat:x', { x: { from: 'oak-boards', feel: 'rubber' } }).restitution, box('rubber').restitution); assert.equal(box('mat:gone', {}).mass, box('plain').mass);
  const bytes = (k, over) => createHash('sha1').update(new Uint8Array(new Float32Array(KIT[k].make(defaults(k, over)).mesh.data).buffer)).digest('hex').slice(0, 12);
  assert.deepEqual([bytes('shape:box', { mat: 'wood' }), bytes('build:slab', {}), bytes('build:wall', {}), bytes('shape:ball', {})], EXPECTED);      // (the meshes of the release before materials: measured there)
});
test('only what is made of the surface is dressed: a slab\u2019s painted border stays paint', () => {
  const m = KIT['build:slab'].make(worn(defaults('build:slab', { mat: 'flagstones' }), LIB, {}).p), f = flat(m.mesh), cut = parted(f.A, f.n, DRESSED); assert.equal(cut.worn.length, 24 * 18 * 2); assert.equal(cut.rest.length, 8); assert.equal(MATERIALS['stone*'].density, MATERIALS.stone.density);
});
// which way the picture's own "up" points on a face that looks along `n`
const upOn = (kind, over, id, face) => { const s = surfaceOf(id, LIB, {}), f = flat(KIT[kind].make(worn(defaults(kind, { ...over, mat: id }), LIB, {}).p).mesh), L = layOver(f.P, f.N, f.n, s); for (let i = 0; i < f.n; i++) if (face.every((v, c) => Math.abs(f.N[i * 3 + c] - v) < 0.01)) { const U = [0, 1, 2].map((c) => L.facing[i * 3 + c]), N = face; return [N[1] * U[2] - N[2] * U[1], N[2] * U[0] - N[0] * U[2], N[0] * U[1] - N[1] * U[0]].map((v) => Math.round(v) + 0); } return null; };
test('grain runs along a plank whichever way it lies, and courses of brick lie level on every side of a wall', () => {
  const along = (v) => v.map(Math.abs).join(); assert.equal(along(upOn('shape:box', { size: [2, 0.05, 0.2] }, 'oak-boards', [0, 1, 0])), '1,0,0'); assert.equal(along(upOn('shape:box', { size: [0.2, 0.05, 2] }, 'oak-boards', [0, 1, 0])), '0,0,1'); assert.equal(along(upOn('shape:box', { size: [0.2, 2.4, 0.2] }, 'oak-boards', [1, 0, 0])), '0,1,0');
  for (const face of [[0, 0, 1], [0, 0, -1], [1, 0, 0], [-1, 0, 0]]) { assert.deepEqual(upOn('build:wall', { size: [4, 2.4, 0.3] }, 'red-brick', face), [0, 1, 0]); assert.deepEqual(upOn('build:wall', { size: [4, 2.4, 0.3] }, 'dark-panelling', face), [0, 1, 0]); }
});
test('no picture is stretched or mirrored: a metre on the thing is a metre on the picture', () => {
  for (const [kind, over, id, form] of [['shape:box', { size: [1.3, 0.7, 2] }, 'red-brick', 'flat'], ['shape:ramp', { size: [2, 1, 3] }, 'oak-boards', 'flat'], ['build:slab', {}, 'cobbles', 'flat'], ['shape:cylinder', { radius: 0.35, height: 2 }, 'red-brick', 'cylinder']]) {
    const s = surfaceOf(id, LIB, {}), f = flat(KIT[kind].make(worn(defaults(kind, { ...over, mat: id }), LIB, {}).p).mesh), L = layOver(f.P, f.N, f.n, s, form), { worn: on } = parted(f.A, f.n, DRESSED); assert.equal(L.way, 'own');
    for (const t of on) { const e = [1, 2].map((k) => [0, 1, 2].map((c) => f.P[(t + k) * 3 + c] - f.P[t * 3 + c])), u = [1, 2].map((k) => [0, 1].map((c) => L.lay[(t + k) * 3 + c] - L.lay[t * 3 + c])), X = [e[0][1] * e[1][2] - e[0][2] * e[1][1], e[0][2] * e[1][0] - e[0][0] * e[1][2], e[0][0] * e[1][1] - e[0][1] * e[1][0]], N = [0, 1, 2].map((c) => f.N[t * 3 + c] + f.N[t * 3 + 3 + c] + f.N[t * 3 + 6 + c]), a = u[0][0] * u[1][1] - u[0][1] * u[1][0], A = Math.hypot(...X); assert.ok(Math.sign(a) === Math.sign(X[0] * N[0] + X[1] * N[1] + X[2] * N[2]), `${kind} mirrored`); assert.ok(Math.abs(a) / A > 0.75 && Math.abs(a) / A < 1.3, `${kind} stretched ${Math.abs(a) / A}`); }
  }
  // round a barrel it goes a whole number of times, so that it meets itself
  const s = surfaceOf('red-brick', LIB, {}), f = flat(KIT['shape:cylinder'].make(worn(defaults('shape:cylinder', { radius: 0.8, height: 1, mat: 'red-brick' }), LIB, {}).p).mesh), L = layOver(f.P, f.N, f.n, s, 'cylinder'); let lo = Infinity, hi = -Infinity; for (let i = 0; i < f.n; i++) if (Math.abs(f.N[i * 3 + 1]) < 0.5) { lo = Math.min(lo, L.lay[i * 3]); hi = Math.max(hi, L.lay[i * 3]); } const round = (hi - lo) / s.tile; assert.ok(Math.abs(round - Math.round(round)) < 0.12 && round > 3.8, 'round ' + round); assert.equal(wayOf(surfaceOf('concrete', LIB, {}), 'cylinder'), 'tri');
});
test('a shape in the modeler may be made of a surface: it is cut out as a part, laid along its own longest side', () => {
  const m = repairModel({ name: 'Bench', shapes: [{ id: 'seat', kind: 'box', name: 'Seat', pos: [0, 0.45, 0], rot: [0, 30, 0], p: { size: [0.9, 0.05, 0.3] }, finish: 'oak-boards' }, { id: 'foot', kind: 'cylinder', name: 'Foot', pos: [0.3, 0.2, 0], p: { radius: 0.03, height: 0.45 }, finish: 'metal', mirror: 'x' }] }).doc; assert.ok(wears(m)); assert.equal(m.shapes[0].finish, 'oak-boards');
  const b = buildModel({ ...m, settings: { ...m.settings, detail: 0.02 } }), L = layModel(m, b.mesh, LIB, {}); assert.equal(L.parts.length, 1); assert.equal(L.parts[0].ref, 'oak-boards'); assert.equal(L.parts[0].index.length + L.rest.length, b.mesh.index.length); assert.ok(L.rest.length > 0);
  let lo = [9, 9, 9], hi = [-9, -9, -9]; L.parts[0].lay.forEach((v, i) => { lo[i % 3] = Math.min(lo[i % 3], v); hi[i % 3] = Math.max(hi[i % 3], v); }); const size = lo.map((v, i) => hi[i] - v); assert.ok(size[1] > 0.88 && size[1] < 0.92 && size[0] < 0.32, 'laid ' + size.map((v) => v.toFixed(2))); assert.equal(layModel({ ...m, shapes: m.shapes.map((s) => ({ ...s, finish: 'gloss' })) }, b.mesh, LIB, {}), null); assert.equal(layModel(m, b.mesh, {}, {}), null);
});

// ---- from a picture
const rnd = (seed) => () => { seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
const paint = (N, f) => { const a = new Uint8ClampedArray(N * N * 4); for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const c = f(x / N, y / N, x, y), i = y * N + x; a[i * 4] = c[0] * 255; a[i * 4 + 1] = c[1] * 255; a[i * 4 + 2] = c[2] * 255; a[i * 4 + 3] = 255; } return a; };
// (stones: blobs scattered at random over a picture that does not repeat)
const stones = (N, light = () => 1) => { const R = rnd(7), at = Array.from({ length: 160 }, () => [R(), R(), 0.02 + 0.035 * R(), 0.4 + 0.4 * R()]), h = new Float32Array(N * N); for (const [u, v, r, k] of at) for (let y = Math.max(0, Math.floor((v - r) * N)); y < Math.min(N, (v + r) * N); y++) for (let x = Math.max(0, Math.floor((u - r) * N)); x < Math.min(N, (u + r) * N); x++) { const d = Math.hypot(x / N - u, y / N - v) / r; if (d < 1) h[y * N + x] = Math.max(h[y * N + x], k * Math.sqrt(1 - d * d)); } const G = rnd(3); return paint(N, (u, v, x, y) => { const c = (0.2 + 0.55 * h[y * N + x] + 0.05 * G()) * light(u, v); return [c, c * 0.95, c * 0.88]; }); };
// the step across a picture's border over the usual step between neighbours, both ways, for one of its four numbers
const border = (p, N, c) => { let e = 0, m = 0, k = 0; for (let y = 0; y < N; y++) for (let x = 0; x < N; x += 1) { const i = (y * N + x) * 4 + c, a = Math.abs(p[i] - p[(y * N + (x + 1) % N) * 4 + c]), b = Math.abs(p[i] - p[(((y + 1) % N) * N + x) * 4 + c]); if (x === N - 1) { e += a; k++; } else m += a; if (y === N - 1) { e += b; k++; } else m += b; } return (e / k) / (m / (2 * N * (N - 1))); };
test('a picture that does not repeat is made to: its edges meet in colour, in lean and in height', () => {
  const N = 384, src = stones(N), out = fromPixels(src, N, N, { what: 'stone', tile: 1.2, size: 256 }); assert.equal(out.color.length, 256 * 256 * 4); const was = border(src, N, 0), now = [border(out.color, 256, 0), border(out.normal, 256, 0), border(out.normal, 256, 1), border(out.normal, 256, 2), border(out.orm, 256, 0)];
  assert.ok(was > 2.5, 'it did not repeat before: ' + was); for (const v of now) assert.ok(v < 2 && v < was / 2, `steps across the border, over the usual step: ${now.map((x) => x.toFixed(2))}, from ${was.toFixed(2)}`); assert.ok(out.tile <= 1.2 && out.tile > 0.75 && out.tall > 0.7 && out.tall < 1.4);
});
test('flat grey gives a flat surface: nothing is found where there is nothing', () => {
  for (const what of Object.keys(WHAT)) { const G = rnd(5), out = fromPixels(paint(300, () => { const c = 0.5 + 0.002 * G(); return [c, c, c]; }), 300, 300, { what, size: 128 }); let lean = 0, deep = 1; for (let i = 0; i < out.normal.length; i += 4) { lean = Math.max(lean, Math.abs(out.normal[i] - 127.5), Math.abs(out.normal[i + 1] - 127.5)); deep = Math.min(deep, out.orm[i] / 255); } assert.ok(lean <= 3, `${what} leans ${lean} of 127`); assert.ok(deep > 0.97, `${what} is dark ${deep}`); }
});
test('light painted across a picture is mostly gone, and its shade is not left in the colour', () => {
  const N = 384, lamp = (u, v) => 0.55 + 0.75 * (1 - Math.hypot(u - 0.2, v - 0.3)), side = (p, W, f) => { let a = 0, b = 0; for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) if (f(x, y) < 0) a += p[(y * W + x) * 4]; else b += p[(y * W + x) * 4]; return Math.abs(a - b) / ((a + b) / 2); }, lit = stones(N, lamp), out = fromPixels(lit, N, N, { what: 'stone', size: 256 });
  const half = (W) => (x) => x - W / 2, other = (W) => (x, y) => y - W / 2, was = side(lit, N, half(N)) + side(lit, N, other(N)), now = side(out.color, 256, half(256)) + side(out.color, 256, other(256)); assert.ok(was > 0.35, 'lit from a corner: ' + was); assert.ok(now < was * 0.25, `one side over the other: ${was.toFixed(3)} before, ${now.toFixed(3)} after`);
});
test('what it makes is a picture a material can hold, and says how it is laid', () => {
  const N = 256, wood = fromPixels(paint(N, (u) => { const c = 0.45 + 0.12 * Math.sin(u * 150) + 0.05 * Math.sin(u * 413); return [c * 1.2, c, c * 0.7]; }), N, N, { what: 'wood', tile: 0.9, size: 128 }); assert.equal(wood.grain, 'up'); assert.equal(wood.lay, 'laid'); assert.equal(wood.run, 'long'); assert.match(wood.mean, /^#[0-9a-f]{6}$/); const { color, normal, orm, ...rest } = wood, r = repairMaterial({ name: 'Mine', ...madeOf('wood'), picture: { ...PIC, ...rest } }, LIB); assert.deepEqual(r.problems, []); assert.equal(r.doc.feel, 'wood');
  const s = surfaceOf('mat:m', LIB, { m: r.doc }); assert.equal(s.run, 'long'); assert.equal(s.tile, rest.tile); assert.equal(s.group, 'made'); assert.equal(SIZE, 512); assert.deepEqual(Object.keys(FIELDS).filter((k) => FIELDS[k].opt), ['tile', 'relief', 'rough', 'metal', 'coat', 'sheen', 'feel']);
});
// ---- how deep a flat face looks (parallax.js)
// A wall of bricks whose answer is known: bricks 225 mm from one to the next, joints 10 mm wide at the bottom and a centimetre deep, the
// bricks' edges sloping over 3 mm. Its height is five straight pieces, so where a line of sight meets it can be worked out exactly.
const PITCH = 0.225, JOINT = 0.010, SIDE = 0.003, DEEP = 0.010, BRICK = [[-PITCH / 2, 1], [-JOINT / 2 - SIDE, 1], [-JOINT / 2, 0], [JOINT / 2, 0], [JOINT / 2 + SIDE, 1], [PITCH / 2, 1]];
const brick = (x) => { x = ((x + PITCH / 2) % PITCH + PITCH) % PITCH - PITCH / 2; for (let i = 0; i < 5; i++) if (x <= BRICK[i + 1][0]) { const [a, h] = BRICK[i], [b, k] = BRICK[i + 1]; return h + (k - h) * (x - a) / (b - a); } return 1; };
// (the line of sight: height 1 - t over x0 + run t; the first of the pieces it crosses, on this brick and its neighbours)
const exactly = (x0, run) => { let best = 1; for (let r = -3; r <= 3; r++) for (let i = 0; i < 5; i++) { const [a, h] = BRICK[i], [b, k] = BRICK[i + 1], A = a + r * PITCH, B = b + r * PITCH, m = (k - h) / (B - A), t = (1 - h - m * (x0 - A)) / (1 + m * run), x = x0 + run * t; if (t >= -1e-9 && t <= best && x >= A - 1e-9 && x <= B + 1e-9) best = Math.max(0, t); } return best; };
test('the line of sight ends where it should: within half a millimetre on a brick wall, at 20, 45 and 75 degrees', () => {
  const said = [], wall = (x) => brick(x);
  for (const [name, bound] of [['mid', 0.5], ['high', 0.3], ['ultra', 0.12]]) for (const deg of [20, 45, 75]) {      // (bound: the furthest off any of them may be, in millimetres)
    const g = GRADES[name], a = deg * Math.PI / 180, eye = [Math.sin(a), 0, Math.cos(a)], s = sight({ relief: DEEP, nv: eye[2], px: 0.001 }, g), way = along(eye, s.relief); assert.ok(Math.abs(s.relief - DEEP) < 1e-9); assert.ok(s.steps >= g.least && s.steps <= g.most);
    let sum = 0, most = 0; const N = 3000; for (let i = 0; i < N; i++) { const x = PITCH * (i + 0.5) / N, hit = march(wall, [x, 0], way, 1, s.steps, g.halve, i % 5 / 5), off = Math.abs(hit.at[0] - (x + way[0] * exactly(x, way[0]))) * 1000; sum += off; if (off > most) most = off; }
    said.push(`${name} ${deg}\u00b0 in ${s.steps} steps: ${(sum / N).toFixed(4)} mm on average, ${most.toFixed(2)} at most`); assert.ok(most < bound, said.at(-1)); assert.ok(sum / N < 0.02, said.at(-1));
  } console.log('     ', said.join('\n       '));
});
test('a slope laid from above does not smear: the step goes along the face, and is then read in the picture\u2019s axes', () => {
  const s = Math.SQRT1_2, n = [0, s, s], relief = 0.06; let off = 0, wrong = 0, seen = 0;      // a roof of 45 degrees whose picture is laid from straight above: its axes are x and -z
  for (let i = 0; i < 400; i++) {
    const a = i * 2.399963, z = 1 - 2 * (i + 0.5) / 400, r = Math.sqrt(1 - z * z), v = [Math.cos(a) * r, Math.sin(a) * r, z], nv = v[0] * n[0] + v[1] * n[1] + v[2] * n[2]; if (nv < 0.2) continue; seen++;
    for (const h of [0, 0.35, 0.8]) {      // (a level surface this high: the line of sight meets it straight below that place of the face where the picture has to be read)
      const d = (1 - h) * relief, foot = [0, 1, 2].map((k) => -v[k] * d / nv + n[k] * d), e = onFace(v, n), hit = march(() => h, [0, 0], along([e[0], -e[2], nv], relief), 1, 9, 2).at, bad = march(() => h, [0, 0], along([v[0], -v[2], Math.abs(v[1])], relief), 1, 9, 2).at;
      off = Math.max(off, Math.hypot(hit[0] - foot[0], hit[1] + foot[2])); wrong = Math.max(wrong, Math.hypot(bad[0] - foot[0], bad[1] + foot[2]));
    }
  } assert.ok(seen > 100); assert.ok(off < 1e-9, `${off} m off`); assert.ok(wrong > 0.05); console.log(`      ${seen} ways of looking at it: at most ${(off * 1000).toFixed(6)} mm off; with the side it was laid from for its normal, up to ${(wrong * 1000).toFixed(0)} mm`);
});
test('nothing is moved where there is no relief, or too little to be seen; and what lies level with the face stays where it is', () => {
  const eye = [0.8, 0, 0.6], at = [0.3, 0.1]; for (const g of Object.values(GRADES)) { assert.equal(sight({ relief: 0, nv: 0.6, px: 0.001 }, g).relief, 0); assert.equal(sight({ relief: 0.01, nv: 0.6, px: 0.0101 }, g).relief, 0); assert.ok(sight({ relief: 0.01, nv: 0.6, px: 0.003 }, g).relief > 0.0099); }
  assert.deepEqual(march(brick, at, along(eye, 0).map((v) => v + 0), 0.9, 12, 2).at.map((v) => +v.toFixed(12)), at); assert.deepEqual(nudge(brick, at, eye, 0, 0.9), at);
  for (const h of [0, 0.4, 1]) { const hit = march(() => h, at, along(eye, 0.02), h, 17, 2); assert.ok(Math.hypot(hit.at[0] - at[0], hit.at[1] - at[1]) < 1e-9, `a level surface at ${h}`); assert.ok(Math.abs(hit.tall - h) < 1e-9); }
});
test('it takes more steps the flatter one looks and the nearer one is, and never more than its tier allows', () => {
  const steps = (deg, far, g = GRADES.high) => sight({ relief: 0.03, nv: Math.cos(deg * Math.PI / 180), px: far * 0.00107 }, g).steps; assert.ok(steps(20, 2) < steps(60, 2) && steps(60, 2) < steps(80, 2)); assert.ok(steps(60, 6) < steps(60, 1.5));
  for (const g of Object.values(GRADES)) for (const deg of [0, 30, 60, 89.9]) for (const far of [0.1, 1, 10]) { const n = steps(deg, far, g); assert.ok(Number.isInteger(n) && n >= g.least && n <= g.most, `${n}`); }
  assert.ok(Math.hypot(...along([1, 0, 0.0001], 0.03)) <= 0.03 / STEEP + 1e-9);
});
test('a brick throws its shadow on the mortar on the side the sun comes from, and none on its own face', () => {
  const low = [Math.sin(1.2), 0, Math.cos(1.2)], high = [0, 0, 1], in_ = (x, sun, g = GRADES.high) => shade((q) => brick(q), [x, 0], brick(x), toLight(sun, DEEP), g.shade);      // (the sun stands to the right, 21 degrees over the wall)
  assert.ok(in_(0.004, low) < 0.05, 'mortar right under the brick on the sun\u2019s side'); assert.ok(in_(0, low) < 0.5); assert.equal(in_(0.06, low), 1); assert.equal(in_(0, high), 1); assert.ok(in_(0.004, low, GRADES.ultra) < 0.05);
});
test('the relief of a surface is told in centimetres: it grows with the size it is laid at, unless a material says what it is', () => {
  for (const [id, m] of Object.entries(LIB)) { assert.ok(m.relief >= 0 && m.relief <= FIELDS.relief.max, id); assert.ok(m.face > 0.05 && m.face <= 1, id); /* (low where a few marks stand out of a wide plate: deck plate, stitches) */ assert.ok(!('depth' in m), id); } assert.ok(LIB['red-brick'].relief >= 0.8 && LIB.cobbles.relief === 3 && LIB['mossy-rock'].relief >= 5 && LIB['oak-boards'].relief <= 0.5);
  const own = { a: newMaterial('A', { from: 'cobbles' }), b: newMaterial('B', { from: 'cobbles', tile: LIB.cobbles.tile * 2 }), c: newMaterial('C', { from: 'cobbles', tile: 9, relief: 1.5 }), d: newMaterial('D', { from: 'cobbles', relief: 0 }), e: newMaterial('E', { picture: PIC }) }, r = (id) => surfaceOf('mat:' + id, LIB, own).relief;
  assert.equal(r('a'), 3); assert.equal(r('b'), 6); assert.equal(r('c'), 1.5); assert.equal(r('d'), 0); assert.equal(r('e'), 1.2); assert.equal(surfaceOf('mat:e', LIB, own).face, 0.9); assert.match(materialText(own.c, 'c'), /relief 1.5/); assert.equal(repairMaterial({ relief: 99 }).doc.relief, FIELDS.relief.max);
});
test('a flat face knows where it ends, so that it can be cut there; one that is no rectangle is not cut', () => {
  const P = Float32Array.from([-1, 0, 0, 1, 0, 0, 1, 0.5, 0, -1, 0, 0, 1, 0.5, 0, -1, 0.5, 0, 0, 0, 2, 1, 0, 2, 0, 1, 2]), N = Float32Array.from({ length: 27 }, (_, i) => (i % 3 === 2 ? 1 : 0)), L = layOver(P, N, 9, surfaceOf('red-brick', LIB), 'flat');
  assert.deepEqual([...L.edge.slice(0, 4)], [-1, 0, 1, 0.5]); assert.ok(L.edge[24] < -1e5 && L.edge[27] > 1e5); assert.equal(layOver(P, N, 9, surfaceOf('red-brick', LIB), 'land').edge, undefined);
});

console.log(`${n} material tests passed`);

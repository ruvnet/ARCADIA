// Files that travel in packs (engine/packs.js): the right bytes under the right name, one request a pack, and a page without packs that notices nothing.
//   node tests/packs.test.mjs [a folder made by tools/pack_page.mjs, to compare it with this tree byte for byte]
import assert from 'node:assert/strict'; import fs from 'node:fs'; import path from 'node:path'; import { packs } from '../engine/packs.js'; import { patient } from '../engine/net.js';
let passed = 0; const tests = [], test = (n, f) => tests.push([n, f]), bytes = async (b) => Buffer.from(await b.arrayBuffer()).toString(), enc = (s) => new TextEncoder().encode(s);
const INDEX = { dir: 'assets/packs/', of: { 'm-a.11.jpg': [0, 'assets/materials/a/', ['color.jpg', 5, 'orm.jpg', 3]], 'a-crate.22.jpg': [4, 'assets/', ['tex/1.jpg', 2, 'crate.json', 6]] } }, WHOLE = { 'm-a.11.jpg': 'COLORORM', 'a-crate.22.jpg': '....T1{"a":1}'.slice(0, 12) };
const server = () => { const asked = []; return { asked, ask: async (u) => { asked.push(u); const n = u.split('/').pop(); if (!WHOLE[n]) throw new Error('404'); return new Blob([enc(WHOLE[n])]); } }; };

test('without packs every file goes by its own name', () => { packs.know(null); assert.equal(packs.on, false); assert.equal(packs.find('assets/materials/a/color.jpg'), null); const img = {}; packs.show(img, 'x.jpg'); assert.equal(img.src, 'x.jpg'); });
test('a file is cut out of its pack, with its own kind, and a pack is asked for once', async () => {
  const s = server(); packs.know(INDEX, './base/', s.ask); const [a, b] = await Promise.all(['./base/assets/materials/a/color.jpg', './base/assets/materials/a/orm.jpg'].map((u) => packs.take(packs.find(u))));
  assert.equal(await bytes(a), 'COLOR'); assert.equal(a.type, 'image/jpeg'); assert.equal(await bytes(b), 'ORM'); assert.deepEqual(s.asked, ['./base/assets/packs/m-a.11.jpg']);
  const j = await packs.take(packs.find('./base/assets/crate.json')); assert.equal(await bytes(j), '{"a":1'); assert.equal(j.type, 'application/json'); assert.equal(await bytes(await packs.take(packs.find('./base/assets/tex/1.jpg'))), 'T1'); assert.equal(s.asked.length, 2);
});
test('whoever asks with patience never knows', async () => {
  const was = globalThis.fetch, asked = []; globalThis.fetch = async (u) => { asked.push(u); return new Response(WHOLE[u.split('/').pop()] || 'own file'); }; packs.know(INDEX, '');
  try { assert.equal(await (await patient('assets/materials/a/orm.jpg')).text(), 'ORM'); assert.equal(await (await patient('assets/other.json')).text(), 'own file'); assert.deepEqual(asked, ['assets/packs/m-a.11.jpg', 'assets/other.json']); } finally { globalThis.fetch = was; }
});
test('a pack that did not come is asked for again; one cut short is refused', async () => {
  let n = 0; packs.know(INDEX, '', async () => { if (!n++) throw new Error('lost'); return new Blob([enc(n < 3 ? 'COLO' : 'COLORORM')]); }); const f = packs.find('assets/materials/a/color.jpg');
  await assert.rejects(packs.take(f), /lost/); await assert.rejects(packs.take(f), /cut short/); assert.equal(await bytes(await packs.take(f)), 'COLOR');
});
test('the physics that travels in a pack is started from it, and asks for no file of its own', async () => {
  const own = fs.readFileSync(path.resolve(import.meta.dirname, '../vendor/jolt/jolt-physics.wasm.wasm')), was = globalThis.fetch, asked = []; packs.know({ dir: 'assets/packs/', of: { 'x-jolt.33.jpg': [4, 'vendor/jolt/', ['jolt-physics.wasm.wasm', own.length]] } }, '');
  globalThis.fetch = async (u) => { asked.push(String(u)); if (!/x-jolt\.33\.jpg$/.test(u)) throw new Error('not in the packed page: ' + u); return new Response(new Blob([enc('....'), own])); };
  try { const { loadJolt, joltPhysics } = await import('../engine/physics-jolt.js'); await loadJolt(); const P = joltPhysics({ gravity: 9.81 }); assert.equal(typeof P.step, 'function'); P.free(); assert.deepEqual(asked, ['assets/packs/x-jolt.33.jpg']); } finally { globalThis.fetch = was; packs.know(null); }
});
const made = process.argv[2]; if (made) test('every file of a packed page is, byte for byte, the file of this tree', async () => {
  const m = JSON.parse(fs.readFileSync(path.join(made, 'assets/manifest.json'))), ROOT = path.resolve(import.meta.dirname, '..'); packs.know(m.packs, '', async (u) => new Blob([fs.readFileSync(path.join(made, u))])); let n = 0;
  for (const [, from, l] of Object.values(m.packs.of)) for (let i = 0; i < l.length; i += 2) { const p = from + l[i]; if (p.startsWith('ship/')) continue; const b = Buffer.from(await (await packs.take(packs.find(p))).arrayBuffer()); assert.ok(b.equals(fs.readFileSync(path.join(ROOT, p))), p); n++; } console.log('      ', n, 'files compared');
});
if (made) test('what a game is published with is there: the page, its code, three.js, the shells (tools/pack_page.mjs)', async () => {
  const m = JSON.parse(fs.readFileSync(path.join(made, 'assets/manifest.json'))), S = m.ship; assert.ok(S && /^0\.\d+\.0$/.test(S.rev), 'manifest.ship'); packs.know(m.packs, '', async (u) => new Blob([fs.readFileSync(path.join(made, u))])); const held = (p) => !!packs.find(p) || fs.existsSync(path.join(made, p));
  assert.deepEqual([S.page, ...S.code, ...S.three, 'vendor/three/LICENSE', 'vendor/meshopt/LICENSE.md', 'vendor/rapier/LICENSE.txt', 'platform/web/sw.template.js', 'platform/electron/main.js', 'platform/tauri/src-tauri/tauri.conf.json', 'platform/capacitor/capacitor.config.json'].filter((p) => !held(p)), []); assert.match(await (await packs.take(packs.find(S.page))).text(), /<script type="module" src="code\//);
});
for (const [n, f] of tests) { try { await f(); passed++; console.log('  ok', n); } catch (e) { console.log('  FAIL', n, '\n', e.stack?.split('\n').slice(0, 4).join('\n')); } }
console.log(`${passed} of ${tests.length} pack tests passed`); process.exit(passed === tests.length ? 0 : 1);

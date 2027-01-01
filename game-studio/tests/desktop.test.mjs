// The studio as an app of its own (studio/desktop.js): what it shows where, with a stand-in for the page and for its host.   node tests/desktop.test.mjs
import assert from 'node:assert/strict'; import { createDesktop, menus } from '../studio/desktop.js';
let passed = 0; const tests = [], test = (n, f) => tests.push([n, f]);
const el = (tag, props = {}, ...kids) => ({ tag, ...props, kids: kids.filter(Boolean) }), section = () => ({ hidden: true, kids: [], replaceChildren(...k) { this.kids = k; } });
const act = Object.fromEntries(['undo', 'redo', 'play', 'player', 'world', 'save', 'open'].map((k) => [k, () => { act.did.push(k); }])); act.did = [];
globalThis.document = { documentElement: { dataset: {} }, createElement: () => ({ getContext: () => new Proxy({}, { get: (t, k) => (k === 'createLinearGradient' ? () => ({ addColorStop() {} }) : t[k] ?? (() => {})), set: () => true }), toDataURL: () => 'data:image/png;base64,AAAA' }) }; globalThis.Path2D = class {};
const host = (desktop) => { globalThis.claude = desktop === undefined ? undefined : { use: async (n) => { assert.equal(n, 'desktop'); return desktop; } }; };
const button = (m) => { const f = (n) => (n?.id === 'mInstall' ? n : (n?.kids || []).map(f).find(Boolean)); return m.kids.map(f).find(Boolean); };

test('on an ordinary page, and where the host has nothing to say, nothing shows', async () => {
  for (const d of [undefined, null, { install: { state: async () => 'unavailable' } }, { install: { state: async () => { throw new Error('ENOTSUP: no'); } } }]) { host(d); const m = section(), D = await createDesktop({ el, menu: m, act, toast() {} }).ready; assert.equal(m.hidden, true); assert.equal(D.inside, false); }
});
test('where it can be installed there is one button, and it asks straight from the press', async () => {
  let asked = 0; const said = []; host({ install: { state: async () => 'available', request: () => { asked++; return Promise.resolve('installed'); }, open: () => Promise.resolve('opened') } });
  const m = section(), D = await createDesktop({ el, menu: m, act, toast: (t) => said.push(t) }).ready; assert.equal(m.hidden, false); assert.match(button(m).text, /^Install/); button(m).onclick(); assert.equal(asked, 1, 'before anything is awaited'); await new Promise((r) => setTimeout(r, 5));
  assert.equal(D.state, 'installed'); assert.match(button(m).text, /^Open/); assert.equal(said.length, 1);
});
test('a no is a no: the button stays and nothing is said', async () => {
  const said = []; host({ install: { state: async () => 'available', request: () => Promise.resolve('cancelled') } }); const m = section(); await createDesktop({ el, menu: m, act, toast: (t) => said.push(t) }).ready; button(m).onclick(); await new Promise((r) => setTimeout(r, 5)); assert.match(button(m).text, /^Install/); assert.equal(said.length, 0);
});
test('in its own window it has an icon, a size and a menu bar, and what the system refuses is left out', async () => {
  const got = {}; host({ install: { state: async () => 'installed' }, window: { setOptions: async (o) => { got.window = o; throw new Error('ENOTSUP: later'); } }, app: { dock: { setIcon: async (u) => { got.icon = u; return { written: true }; } } }, Menu: { setApplicationMenu: async (t) => { got.menu = t; } } });
  const m = section(), D = await createDesktop({ el, menu: m, act, toast() {} }).ready; assert.equal(D.inside, true); assert.equal(m.hidden, true); assert.match(got.icon, /^data:image\/png/); assert.ok(got.window.width >= 1200 && got.window.minWidth < 500); assert.equal(got.menu.length, 4);
});
test('every item of the menu bar does something or is the system\u2019s own, and no two share keys', () => {
  const keys = new Set(); act.did = []; for (const top of menus(act)) for (const i of top.submenu) { if (i.type === 'separator' || i.role) continue; i.click(); if (i.accelerator) { assert.match(i.accelerator, /CmdOrCtrl/); assert.ok(!keys.has(i.accelerator)); keys.add(i.accelerator); } }
  assert.deepEqual([...new Set(act.did)].sort(), ['open', 'play', 'player', 'redo', 'save', 'undo', 'world']);
});
for (const [n, f] of tests) { try { await f(); passed++; console.log('  ok', n); } catch (e) { console.log('  FAIL', n, '\n', e.stack?.split('\n').slice(0, 4).join('\n')); } }
console.log(`${passed} of ${tests.length} checks of the app passed`); process.exit(passed === tests.length ? 0 : 1);

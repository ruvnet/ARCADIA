// The modeler in the studio: models of a world on the shelf, opened on the bench, changed shape by shape, undone, placed.
// Headless Chrome with software WebGPU, loop stopped (?still).   node model_test.mjs <outDir> [phone]
import puppeteer from 'puppeteer-core';
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
const ROOT = process.env.ROOT || decodeURIComponent(new URL('../..', import.meta.url).pathname).replace(/\/$/, ''), PORT = 9900 + Math.floor(Math.random() * 90), OUT = process.argv[2] || '/tmp/arcadia-model', PHONE = process.argv[3] === 'phone';
const TYPES = { '.html': 'text/html', '.css': 'text/css', '.svg': 'image/svg+xml', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.jpg': 'image/jpeg', '.png': 'image/png', '.wasm': 'application/wasm' };
const srv = http.createServer((req, res) => { const p = path.normalize(path.join(ROOT, decodeURIComponent(req.url.split('?')[0]))); if (!p.startsWith(ROOT) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(404); res.end('nf'); return; } res.writeHead(200, { 'Content-Type': TYPES[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); fs.createReadStream(p).pipe(res); }).listen(PORT, '127.0.0.1');
fs.mkdirSync(OUT, { recursive: true });
const [W, H, DPR] = PHONE ? [390, 844, 2] : [1280, 800, 1];
const browser = await puppeteer.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', headless: true, protocolTimeout: 900000, args: ['--no-sandbox', '--enable-unsafe-webgpu', '--use-webgpu-adapter=swiftshader', '--enable-features=Vulkan', '--ignore-gpu-blocklist', `--window-size=${W},${H}`] });
const page = await browser.newPage(); await page.setViewport({ width: W, height: H, deviceScaleFactor: DPR, hasTouch: PHONE, isMobile: PHONE });
const log = []; page.on('console', (m) => { if (m.type() === 'error' || /^warn/.test(m.type())) log.push(`[${m.type()}] ${m.text().slice(0, 500)}`); }); page.on('pageerror', (e) => log.push('[pageerror] ' + String(e?.stack || e).slice(0, 700)));
await page.evaluateOnNewDocument(() => { try { localStorage.clear(); } catch {} });
await page.goto(`http://127.0.0.1:${PORT}/studio.html?still${process.env.Q || ""}`);
await page.waitForFunction('document.body.classList.contains("live") || document.getElementById("boot")?.classList.contains("failed")', { timeout: 150000 }).catch(async () => { console.log('never went live:', log.join('\n') || '(nothing logged)'); await browser.close(); srv.close(); process.exit(2); });
let pass = 0, fail = 0; const ok = (name, cond, detail = '') => { if (cond) { pass++; console.log('  ok  ', name, detail); } else { fail++; console.log('  FAIL', name, detail); } };
const ev = (fn, ...a) => page.evaluate(fn, ...a);
const frame = () => ev(async () => { const E = window.__arcadia; E.simulate(0.05); await E.capture(); });
const shot = async (name) => { await ev(async () => { const E = window.__arcadia; await E.capture(); const url = await E.capture(); let im = document.getElementById('__frame'); if (!im) { im = document.createElement('img'); im.id = '__frame'; im.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;z-index:0'; E.canvas.after(im); } im.src = url; await im.decode(); E.canvas.style.visibility = 'hidden'; }); await page.screenshot({ path: path.join(OUT, name + '.png') }); await ev(() => { document.getElementById('__frame')?.remove(); window.__arcadia.canvas.style.visibility = ''; }); };
const sim = (seconds, input = {}) => ev((s, i) => { const E = window.__arcadia; E.input.auto = i.move || null; E.input.held.a = !!i.a; E.input.held.b = !!i.b; E.simulate(s); E.input.auto = null; E.input.held.a = E.input.held.b = false; }, seconds, input);
const hud = () => ev(() => { const g = window.__studio.scene.game; return g ? g.hud() : null; });
const chips = () => ev(() => [...document.querySelectorAll('#hudTop .chip')].map((c) => c.textContent));
let lastChips = []; const chipsHave = (w) => lastChips.some((c) => c.startsWith(w));
const open = async (panel) => { if (PHONE) { const isOpen = await ev((p) => document.getElementById(p).classList.contains('open'), panel); if (!isOpen) await page.tap(`#dock [data-panel="${panel}"]`); } };

const tap = async ([x, y]) => { if (PHONE) await page.touchscreen.tap(x, y); else await page.mouse.click(x, y); };
const drag = async ([x0, y0], [x1, y1]) => { if (PHONE) { await page.touchscreen.touchStart(x0, y0); for (let i = 1; i <= 8; i++) await page.touchscreen.touchMove(x0 + (x1 - x0) * i / 8, y0 + (y1 - y0) * i / 8); await page.touchscreen.touchEnd(); } else { await page.mouse.move(x0, y0); await page.mouse.down(); await page.mouse.move(x1, y1, { steps: 8 }); await page.mouse.up(); } };

const settle = () => new Promise((r) => setTimeout(r, 900));
const shut = async () => { if (!PHONE) return; const id = await ev(() => document.querySelector('.panel.open')?.id || null); if (id) await page.tap(`#dock [data-panel="${id}"]`); };      // a sheet covers the lower view on a phone: put it away before touching the model       // the fine build follows the rough one after a pause
const benchMesh = () => ev(() => { const o = window.__arcadia.three.stage.children.find((x) => x.isMesh && x.material.name === 'sculpt'); return o ? { pick: o.userData.pick, tris: o.geometry.index.count / 3 } : null; });

// ---- a world with models: they are kinds, they stand, they have pictures
await ev(() => window.__studio.startFrom('workshop')); await frame();
let r = await ev(() => { const S = window.__studio, E = window.__arcadia; return { models: Object.keys(S.store.doc.models).length, kinds: Object.keys(S.cat.kinds).filter((k) => k.startsWith('model:')).length, ents: E.entities.filter((e) => e.kind.startsWith('model:')).length, mug: S.cat.kinds['model:mug']?.label }; });
ok('the workshop holds fourteen models, each a kind of its own, each placed', r.models === 14 && r.kinds === 14 && r.ents === 14 && r.mug === 'Mug', JSON.stringify(r));
await open('pAdd'); await ev(() => { [...document.querySelectorAll('#shelfTabs button')].find((b) => b.textContent === 'Made here').click(); });
await page.waitForFunction(() => [...document.querySelectorAll('#shelf button[data-kind] img')].length === 14, { timeout: 180000 }).catch(() => {});
r = await ev(() => ({ tiles: document.querySelectorAll('#shelf button[data-kind]').length, pics: [...document.querySelectorAll('#shelf button[data-kind] img')].filter((i) => i.src.startsWith('data:image/jpeg')).length, fresh: !!document.getElementById('newModel'), samples: document.querySelectorAll('#fromSample option').length }));
ok('the shelf shows them under Made here, each with a picture taken here, and offers a new one or a sample', r.tiles === 14 && r.pics === 14 && r.fresh && r.samples === 16, JSON.stringify(r));
await shot('01_shelf');

// ---- open one on the bench
r = await ev(() => { const S = window.__studio, e = S.store.list().find((x) => x.kind === 'model:mug'); S.scene.select(e.id); return { button: !!document.getElementById('editModel') }; });
ok('a placed model offers to open its model', r.button);
await ev(() => document.getElementById('editModel').click()); await settle(); await frame();
r = await ev(() => { const S = window.__studio, E = window.__arcadia, m = S.modeler; return { open: m.open, id: m.id, benched: E.benched, world: E.three.world.visible, stage: E.three.stage.visible, rows: document.querySelectorAll('#tree li.shape').length, badges: document.querySelectorAll('#tree li.shape .op svg').length, shapes: m.doc().shapes.length, palette: document.querySelectorAll('#shelf button[data-shape] svg').length, bar: getComputedStyle(document.getElementById('bench')).display, play: getComputedStyle(document.getElementById('bPlay')).display, tris: m.stats?.triangles }; });
ok('the bench takes the place of the world: the model alone, its shapes listed, a palette of shapes, no Play', r.open && r.id === 'mug' && r.benched && !r.world && r.stage && r.rows === r.shapes && r.badges === r.shapes && r.shapes >= 3 && r.palette === 14 && r.bar !== 'none' && r.play === 'none' && r.tris > 1000, JSON.stringify(r));
await shot('02_bench');

// ---- pick a shape by tapping the model, change it, undo
await shut(); await frame();
const c = await ev(() => window.__arcadia.project(window.__studio.modeler.bounds.center));
await tap(c); await frame(); await open('pInspect');
r = await ev(() => { const m = window.__studio.modeler; return { sel: m.sel, kind: m.sel && m.doc().shapes.find((s) => s.id === m.sel).kind, fields: document.querySelectorAll('#insp .f').length, ops: document.querySelectorAll('#insp .ops button').length, acts: !document.getElementById('acts').hidden }; });
const bm = await benchMesh();
ok('a tap on the model picks the shape that made that surface; the inspector and the selection bar show it', !!r.sel && bm.pick >= 0 && r.fields > 8 && r.ops === 4 && r.acts, JSON.stringify({ ...r, ...bm }));
const before = await ev(() => JSON.stringify(window.__studio.store.doc.models.mug));
await open('pInspect');
r = await ev(() => { const S = window.__studio, m = S.modeler, s = m.doc().shapes.find((x) => x.id === m.sel), inp = [...document.querySelectorAll('#insp input[type=color]')][0]; inp.value = '#d2452f'; inp.dispatchEvent(new Event('input', { bubbles: true })); inp.dispatchEvent(new Event('change', { bubbles: true })); return { color: S.store.doc.models.mug.shapes.find((x) => x.id === s.id).color, label: S.store.undoStack.at(-1).label }; });
ok('changing its colour is one command on the world, named for the undo history', r.color === '#d2452f' && /colour/i.test(r.label), JSON.stringify(r));
await settle(); await shot('03_recoloured');
r = await ev(() => { const S = window.__studio; S.store.undo(); return { same: JSON.stringify(S.store.doc.models.mug), open: S.modeler.open }; });
ok('undo puts the model back exactly, with the bench still open', r.same === before && r.open);

// ---- the arrows move a shape along one axis; a drag is one step of undo
await shut(); await ev(() => { const m = window.__studio.modeler; m.select(m.doc().shapes[1].id); m.frame(); }); await frame();
let h = await ev(() => window.__studio.modeler.handles()), p0 = await ev(() => { const m = window.__studio.modeler; return m.doc().shapes.find((s) => s.id === m.sel).pos.slice(); }), u0 = await ev(() => window.__studio.store.undoStack.length);
ok('the selected shape has three arrows, a ball to turn it and a ball to size it', !!h && ['x', 'y', 'z', 'turn', 'size'].every((k) => Array.isArray(h[k])), JSON.stringify(h && Object.fromEntries(Object.entries(h).map(([k, v]) => [k, v && v.slice(0, 2).map(Math.round)]))));
await drag([h.y[0], h.y[1]], [h.y[0], h.y[1] - 70]); await frame();
r = await ev(() => { const S = window.__studio, m = S.modeler, s = m.doc().shapes.find((x) => x.id === m.sel); return { pos: s.pos.slice(), undo: S.store.undoStack.length, label: S.store.undoStack.at(-1).label, world: S.store.doc.models.mug.shapes.find((x) => x.id === s.id).pos.slice() }; });
ok('dragging the upright arrow lifts the shape and nothing else, as one step', r.pos[1] > p0[1] + 0.003 && r.pos[0] === p0[0] && r.pos[2] === p0[2] && r.undo === u0 + 1 && /^Move /.test(r.label) && r.world[1] === r.pos[1], JSON.stringify({ p0, ...r }));
await ev(() => window.__studio.store.undo());
r = await ev(() => { const m = window.__studio.modeler; return m.doc().shapes.find((s) => s.id === m.sel).pos.slice(); });
ok('and one undo sets it back', r.join() === p0.join(), JSON.stringify(r));
h = await ev(() => window.__studio.modeler.handles()); const s0 = await ev(() => { const m = window.__studio.modeler; return JSON.stringify(m.doc().shapes.find((s) => s.id === m.sel).scale); });
await drag([h.size[0], h.size[1]], [h.size[0] + 60, h.size[1] - 60]); await frame();
r = await ev(() => { const m = window.__studio.modeler; return JSON.stringify(m.doc().shapes.find((s) => s.id === m.sel).scale); });
ok('dragging the size ball outward makes the shape larger', r !== s0 && JSON.parse(r).toString().split(',').every((v, i) => +v > [].concat(JSON.parse(s0))[i % [].concat(JSON.parse(s0)).length]), `${s0} -> ${r}`);
await ev(() => window.__studio.store.undo());

// ---- add a shape, cut with it: it shows as a ghost; order it
await open('pAdd');
r = await ev(() => { const m = window.__studio.modeler, n0 = m.doc().shapes.length; document.querySelector('#shelf button[data-shape="ball"]').click(); const s = m.doc().shapes.find((x) => x.id === m.sel); return { n0, n1: m.doc().shapes.length, kind: s?.kind, radius: s?.p.radius, y: s?.pos[1] }; });
ok('the palette adds a shape at a size that suits the model, and selects it', r.n1 === r.n0 + 1 && r.kind === 'ball' && r.radius < 0.2 && r.radius > 0.005, JSON.stringify(r));
await open('pInspect');
r = await ev(() => { const S = window.__studio, m = S.modeler; document.querySelector('#insp .ops button[data-op="cut"]').click(); const s = m.doc().shapes.find((x) => x.id === m.sel); return { op: s.op, row: document.querySelector('#tree li.sel')?.className, badge: document.querySelector('#tree li.sel .op')?.dataset.op, ghost: window.__arcadia.three.overlay.children.filter((o) => o.material?.name === 'ghost').length, pressed: document.querySelector('#insp .ops button[data-op="cut"]').getAttribute('aria-pressed') }; });
ok('a shape set to cut says so in its row, and is drawn as a ghost while it is selected', r.op === 'cut' && /cut/.test(r.row) && r.badge === 'cut' && r.ghost === 1 && r.pressed === 'true', JSON.stringify(r));
await settle(); await shot('04_cut'); await shut(); await frame(); await shot('04b_cut_view'); await open('pInspect');
r = await ev(() => { const m = window.__studio.modeler, i0 = m.doc().shapes.findIndex((s) => s.id === m.sel); document.getElementById('shapeEarlier').click(); const i1 = m.doc().shapes.findIndex((s) => s.id === m.sel); document.getElementById('shapeLater').click(); return { i0, i1, i2: m.doc().shapes.findIndex((s) => s.id === m.sel) }; });
ok('a shape can be moved earlier and later in the order the shapes act', r.i1 === r.i0 - 1 && r.i2 === r.i0, JSON.stringify(r));
r = await ev(() => { const S = window.__studio, m = S.modeler; const refused = (() => { try { S.store.apply([{ op: 'set', id: 'world', path: 'models.mug', value: { ...m.doc(), shapes: [] } }]); return false; } catch (e) { return /at least one shape/.test(e.message); } })(); m.select(null); return { refused, shapes: S.store.doc.models.mug.shapes.length, ghost: window.__arcadia.three.overlay.children.filter((o) => o.material?.name === 'ghost').length, model: !!document.getElementById('modelDelete') }; });
ok('a model with no shapes is refused in plain words; with nothing selected the inspector is the model\u2019s own', r.refused && r.shapes >= 4 && r.ghost === 0 && r.model, JSON.stringify(r));

// ---- a new model from nothing, placed when the bench closes
r = await ev(async () => { const S = window.__studio, m = S.modeler; m.exit(); const n0 = S.store.list().length; const id = m.create(); await new Promise((res) => setTimeout(res, 500)); return { id, open: m.open, shapes: m.doc().shapes.length, n0 }; });
ok('a new model starts as one block on the bench', r.open && /^model-\d+$/.test(r.id) && r.shapes === 1, JSON.stringify(r));
const made = r.id;
r = await ev((n0) => { const S = window.__studio, m = S.modeler, id = m.id; m.add('cone'); m.add('torus'); const shapes = m.doc().shapes.length; document.getElementById('benchDone').click(); const e = S.store.list().filter((x) => x.kind === 'model:' + id); return { shapes, placed: e.length, world: window.__arcadia.three.world.visible, grew: S.store.list().length - n0, kind: S.cat.kinds['model:' + id]?.label, modeling: document.body.classList.contains('modeling') }; }, r.n0);
ok('Done sets the new model down in the world, as a kind like any other', r.shapes === 3 && r.placed === 1 && r.world && r.grew === 1 && !!r.kind && !r.modeling, JSON.stringify(r));
await frame(); await shot('05_placed');
r = await ev((id) => { const S = window.__studio, m = S.modeler, n0 = S.store.list().length; m.enter(id); document.getElementById('modelDelete').click(); const gone = !S.store.doc.models[id] && !S.cat.kinds['model:' + id], n1 = S.store.list().length; S.store.undo(); return { gone, removed: n0 - n1, back: !!S.store.doc.models[id] && S.store.list().length === n0 && !!S.cat.kinds['model:' + id], open: m.open }; }, made);
ok('deleting a model takes what was placed from it too, and one undo brings both back', r.gone && r.removed === 1 && r.back && !r.open, JSON.stringify(r));

// ---- from a sample; Claude's door; and the game still plays with models in it
await open('pAdd');
r = await ev(async () => { const S = window.__studio, m = S.modeler; if (!document.getElementById('fromSample')) [...document.querySelectorAll('#shelfTabs button')].find((b) => b.textContent === 'Made here')?.click(); const sel = document.getElementById('fromSample'); sel.value = 'robot'; sel.dispatchEvent(new Event('change', { bubbles: true })); await new Promise((res) => setTimeout(res, 700)); const out = { open: m.open, name: m.doc().name, shapes: m.doc().shapes.length }; m.exit(); return out; });
ok('a sample opens as a model of this world, ready to change', r.open && r.name === 'Robot' && r.shapes > 10, JSON.stringify(r));
r = await ev(async () => { const S = window.__studio, T = Object.fromEntries(S.chat.tools.map((t) => [t.name, t])), g = await T.models.execute({}), one = await T.models.execute({ id: 'mug' });
  const done = await T.apply.execute({ label: 'A lamp post', ops: [{ op: 'set', id: 'world', path: 'models.lamp-post', value: { schema: 'arcadia.model/1', name: 'Lamp post', settings: { detail: 0.03 }, shapes: [{ id: 's1', name: 'Post', kind: 'cylinder', p: { radius: 0.06, height: 2.4 }, pos: [0, 1.2, 0], color: '#2c3136', finish: 'metal' }, { id: 's2', name: 'Lamp', kind: 'ball', p: { radius: 0.18 }, pos: [0, 2.5, 0], color: '#ffe9a8', finish: 'glow', glow: 3 }] } }, { op: 'add', entity: { kind: 'model:lamp-post', pos: [3, 0, 3], body: 'fixed' } }] });
  let bad = ''; try { await T.apply.execute({ ops: [{ op: 'set', id: 'world', path: 'models.Bad Id', value: { shapes: [] } }] }); } catch (e) { bad = e.message; }
  const e = S.store.get(done.added[0]); return { kinds: Object.keys(g.kinds).length, lathe: /spun/.test(g.kinds.lathe.is), here: Object.keys(g.models_here).length, mugShapes: one.model.shapes.length, placed: one.placed, added: done.added.length, kind: e?.kind, label: S.cat.kinds['model:lamp-post']?.label, size: S.scene.sizeOf(e.id).map((v) => +v.toFixed(2)), bad: bad.slice(0, 90), tools: S.chat.tools.length }; });
ok('Claude has the same door: it reads how models are made, sets one, places it; a bad one is refused with a reason', r.kinds === 14 && r.lathe && r.here >= 14 && r.mugShapes >= 4 && r.placed === 1 && r.added === 1 && r.kind === 'model:lamp-post' && r.label === 'Lamp post' && r.size[1] > 2.4 && r.size[1] < 2.9 && r.bad.length > 10 && r.tools === 12, JSON.stringify(r));
await ev(() => window.__studio.setPlay(true)); await sim(1.2, { move: [0, 1] });
r = await ev(() => { const S = window.__studio, E = window.__arcadia; return { mode: S.scene.mode, hero: !!S.scene.hero, models: E.entities.filter((e) => e.kind.startsWith('model:') && !e.hidden).length, loose: E.entities.filter((e) => e.kind.startsWith('model:') && !e.fixed).length }; });
ok('pressing Play runs the world with its models as bodies', r.mode === 'play' && r.hero && r.models >= 16 && r.loose >= 8, JSON.stringify(r));
await shot('06_play'); await ev(() => window.__studio.setPlay(false));

console.log(`${pass} passed, ${fail} failed`); console.log(log.length ? log.join('\n') : 'no errors or warnings logged');
await browser.close(); srv.close(); process.exit(fail ? 1 : 0);

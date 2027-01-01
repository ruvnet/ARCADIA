// The Add shelf with a long list of models: every model has its picture, the shelf can be searched by name and by what NVIDIA's
// data says a thing is, and each model can be put into the world.   node shelf_test.mjs <outDir> [phone]
// Headless Chrome with software WebGPU, loop stopped (?still).
import puppeteer from 'puppeteer-core';
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
const ROOT = process.env.ROOT || decodeURIComponent(new URL('../..', import.meta.url).pathname).replace(/\/$/, ''), PAGE = process.env.PAGE || 'studio.html', PORT = 9100 + Math.floor(Math.random() * 90), OUT = process.argv[2] || '/tmp/arcadia-shelf', PHONE = process.argv[3] === 'phone';
const TYPES = { '.html': 'text/html', '.css': 'text/css', '.svg': 'image/svg+xml', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.jpg': 'image/jpeg', '.png': 'image/png', '.wasm': 'application/wasm', '.txt': 'text/plain' };
const srv = http.createServer((req, res) => { const p = path.normalize(path.join(ROOT, decodeURIComponent(req.url.split('?')[0]))); if (!p.startsWith(ROOT) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(404); res.end('nf'); return; } res.writeHead(200, { 'Content-Type': TYPES[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); fs.createReadStream(p).pipe(res); }).listen(PORT, '127.0.0.1');
fs.mkdirSync(OUT, { recursive: true });
const [W, H, DPR] = PHONE ? [390, 844, 2] : [1280, 800, 1];
const browser = await puppeteer.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', headless: true, protocolTimeout: 900000, args: ['--no-sandbox', '--enable-unsafe-webgpu', '--use-webgpu-adapter=swiftshader', '--enable-features=Vulkan', '--ignore-gpu-blocklist', `--window-size=${W},${H}`] });
const page = await browser.newPage(); await page.setViewport({ width: W, height: H, deviceScaleFactor: DPR, hasTouch: PHONE, isMobile: PHONE });
const log = []; page.on('console', (m) => { if (m.type() === 'error' || /^warn/.test(m.type())) log.push(`[${m.type()}] ${m.text().slice(0, 500)}`); }); page.on('pageerror', (e) => log.push('[pageerror] ' + String(e?.stack || e).slice(0, 700)));
page.on('response', (r) => { if (r.status() >= 400) log.push(`[${r.status()}] ${r.url().slice(0, 160)}`); });
let fresh = true; await page.evaluateOnNewDocument(() => { if (!sessionStorage.getItem('__kept')) { try { localStorage.clear(); } catch {} sessionStorage.setItem('__kept', '1'); } });      // cleared once: a reload keeps what the page kept
const Q = process.env.Q || '', live = () => page.waitForFunction('document.body.classList.contains("live") || document.getElementById("boot")?.classList.contains("failed")', { timeout: 200000 });
let pass = 0, fail = 0; const ok = (name, cond, detail = '') => { if (cond) { pass++; console.log('  ok  ', name, detail); } else { fail++; console.log('  FAIL', name, detail); } };
const ev = (fn, ...a) => page.evaluate(fn, ...a), wait = (ms) => new Promise((r) => setTimeout(r, ms));
const frame = () => ev(async () => { const E = window.__arcadia; E.simulate(0.05); await E.capture(); });

const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'assets/manifest.json'), 'utf8')), models = Object.keys(manifest.assets).filter((k) => !manifest.assets[k].group), others = {}; for (const [k, a] of Object.entries(manifest.assets)) if (a.group) (others[a.group] ||= []).push(k);      // (others: the generated ones, on the shelves of what they are)
await page.goto(`http://127.0.0.1:${PORT}/${PAGE}?still&q=low&welcome=0${Q}`); await live(); await wait(600);
if (PHONE) { await page.tap('#dock [data-panel="pAdd"]'); await wait(400); }
const tab = (name) => ev((n) => { [...document.querySelectorAll('#shelfTabs button')].find((b) => b.textContent === n).click(); }, name);
const shelf = () => ev(async () => { const im = [...document.querySelectorAll('#shelf img')]; await Promise.race([Promise.all(im.map((i) => i.decode().catch(() => {}))), new Promise((r) => setTimeout(r, 8000))]);
  const row = document.getElementById('shelfFindRow'), none = document.getElementById('shelfNone'); return { tiles: [...document.querySelectorAll('#shelf > button[data-kind]:not([data-else])')].map((b) => b.dataset.kind), names: [...document.querySelectorAll('#shelf > button[data-kind]:not([data-else]) span')].map((s) => s.textContent), pictures: im.filter((i) => i.complete && i.naturalWidth > 0).length, images: im.length,
    find: !row.hidden, placeholder: document.getElementById('shelfFind').placeholder, value: document.getElementById('shelfFind').value, none: none.hidden ? null : none.textContent }; });
const type = async (text) => { await ev((t) => { const i = document.getElementById('shelfFind'); i.focus(); i.value = t; i.dispatchEvent(new Event('input', { bubbles: true })); }, text); await wait(150); };
await tab('Models'); let s = await shelf(); for (let i = 0; i < 40 && s.pictures < models.length; i++) { await wait(250); s = await shelf(); }      // (pictures out of a pack take a moment longer)
ok(`the Models shelf has a tile and a picture for each of the ${models.length} models`, s.tiles.length === models.length && s.pictures === models.length && models.every((m) => s.tiles.includes('asset:' + m)), JSON.stringify([s.tiles.length, s.pictures, s.images]));
ok('a shelf this long has a search box that says what it searches', s.find && s.placeholder === 'Find anything' && s.value === '' && s.none === null, JSON.stringify([s.find, s.placeholder]));
await page.screenshot({ path: path.join(OUT, '01_models.png') });
await type('ladder'); s = await shelf(); const ladders = models.filter((m) => /ladder/i.test(manifest.assets[m].label) || /ladder/i.test(manifest.assets[m].wikidata_class || '') || /ladder/.test(m));
ok('typing a name leaves the models called that', ladders.length >= 2 && s.tiles.length === ladders.length && s.names.every((n) => /ladder/i.test(n)) && s.value === 'ladder' && await ev(() => document.activeElement === document.getElementById('shelfFind')), JSON.stringify(s.names));
await page.screenshot({ path: path.join(OUT, '02_ladder.png') });
await type('safety barrier'); s = await shelf(); const byClass = models.filter((m) => (manifest.assets[m].wikidata_class || '').toLowerCase().includes('safety barrier'));
ok('what NVIDIA\u2019s data says a thing is finds it too, whatever it is called here', byClass.length >= 1 && s.tiles.length === byClass.length && s.tiles.includes('asset:' + byClass[0]) && !/safety barrier/i.test(s.names[0]), JSON.stringify([s.names, byClass]));
await type('zeppelin'); s = await shelf();
ok('a word nothing answers to says so, and shows nothing', s.tiles.length === 0 && s.none === 'Nothing here is called \u201czeppelin\u201d.', String(s.none));
await type(''); s = await shelf(); ok('clearing the box brings them all back', s.tiles.length === models.length && s.none === null, String(s.tiles.length));
await type('ladder'); await tab('Shapes'); s = await shelf();
ok('another shelf starts unsearched, and has the same box', s.value === '' && s.tiles.length > 0 && s.find, JSON.stringify([s.value, s.tiles.length, s.find]));
await tab('Models'); s = await shelf(); { await tab('Vehicles'); const v = await shelf(); ok('what drives and flies is on a shelf of its own', (others.Vehicles || []).length >= 2 && others.Vehicles.every((m) => v.tiles.includes('asset:' + m)), JSON.stringify(v.tiles)); await tab('Models'); s = await shelf(); }
ok('coming back to Models shows all of them', s.tiles.length === models.length && s.value === '', String(s.tiles.length));
for (const [g, ids] of Object.entries(others)) { await tab(g); s = await shelf(); ok(`the ${g} shelf has a tile and a picture for each of its ${ids.length} models`, ids.every((m) => s.tiles.includes('asset:' + m)) && s.pictures === s.images, JSON.stringify([s.tiles.length, s.pictures, s.images])); }
if (others.Village) { await tab('Village'); await type('post box'); s = await shelf(); ok('a model is found by what else it may be called', s.tiles.length === 1 && s.tiles[0] === 'asset:gen_letterbox', JSON.stringify(s.tiles)); }
await tab('Models'); await type('lantern'); { const far = await ev(() => [...document.querySelectorAll('#shelf > button[data-else]')].map((b) => b.dataset.kind)); ok('what this shelf has not, the others are asked for', far.includes('asset:gen_lantern') && far.includes('hamlet:lantern'), JSON.stringify(far)); } await type('');
await tab('Models'); await shelf();
// every model can be put into the world: each is added by its tile, and the lot is left to settle
const before = await ev(() => window.__studio.store.list().length);
const added = await ev(async (ids) => { const st = window.__studio, out = []; let i = 0; for (const id of ids) { const b = document.querySelector(`#shelf > button[data-kind="asset:${id}"]`); if (!b) { out.push(id + ': no tile'); continue; } b.click(); const e = st.scene.selected && st.store.get(st.scene.selected); if (!e || e.kind !== 'asset:' + id) { out.push(id + ': not added'); continue; }
    const a = st.cat.kinds[e.kind], gap = 3.2; st.store.apply([{ op: 'set', id: e.id, path: 'pos', value: [-22 + (i % 8) * gap * 2, 0, 30 + Math.floor(i / 8) * 6] }]); i++; } return out; }, models);
await frame(); const after = await ev(() => window.__studio.store.list().length);
ok('every model\u2019s tile puts that model into the world', added.length === 0 && after === before + models.length, JSON.stringify([added, before, after]));
const rest = await ev(async () => { const E = window.__arcadia, st = window.__studio; E.blind = true; for (let n = 0; n < 240; n++) E.simulate(1 / 60); E.blind = false; const out = []; for (const e of st.store.list()) { if (!e.kind.startsWith('asset:') || e.pos[2] < 29) continue; const en = st.scene.nodes.get(e.id)?.ent; if (!en || !en.body) { out.push(e.kind + ': no body'); continue; } const t = en.body.translation(); const d = Math.hypot(t.x - e.pos[0], t.z - e.pos[2]); if (d > 0.25 || t.y < -0.5 || t.y > 0.6) out.push(`${e.kind}: ${d.toFixed(2)} m aside, y ${t.y.toFixed(2)}`); } return out; });
ok('and after four seconds of physics each still stands where it was put', rest.length === 0, JSON.stringify(rest).slice(0, 300));
await ev(() => { const E = window.__arcadia; Object.assign(E.cam, { tx: 0, ty: 1, tz: 36, yaw: 0, pitch: 0.42, dist: 34 }); }); await frame();
await ev(async () => { const E = window.__arcadia; await E.capture(); const url = await E.capture(); let im = document.getElementById('__frame'); if (!im) { im = document.createElement('img'); im.id = '__frame'; im.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;z-index:0'; E.canvas.after(im); } im.src = url; await im.decode(); E.canvas.style.visibility = 'hidden'; });
await page.screenshot({ path: path.join(OUT, '03_all_models.png') }); await ev(() => { document.getElementById('__frame')?.remove(); window.__arcadia.canvas.style.visibility = ''; });

// ---- the depot: a place of nothing but these models, and things set down on its shelves
const dep = await ev(async () => { const st = window.__studio; if (!(await import('./games/index.js')).TEMPLATES.some((t) => t.id === 'depot')) return null; st.startFrom('depot'); await new Promise((r) => setTimeout(r, 900)); const es = st.store.list(); return { n: es.length, racks: es.filter((e) => e.kind === 'asset:rack').map((e) => ({ id: e.id, pos: e.pos, body: e.body })), loose: es.filter((e) => e.body === 'dynamic').length, name: st.store.doc.meta.name }; });
if (dep) {
  await frame(); ok('the depot opens: three bolted racks and some eighty loose models', dep.name === 'The depot' && dep.racks.length === 3 && dep.racks.every((r) => r.body === 'fixed') && dep.loose >= 75, JSON.stringify([dep.n, dep.loose]));
  const still = await ev(async () => { const E = window.__arcadia, st = window.__studio; E.blind = true; for (let n = 0; n < 180; n++) E.simulate(1 / 60); E.blind = false; let worst = 0, who = ''; for (const e of st.store.list()) { const en = st.scene.nodes.get(e.id)?.ent; if (!en || !en.body || e.body !== 'dynamic') continue; const t = en.body.translation(), d = Math.hypot(t.x - e.pos[0], t.y - e.pos[1], t.z - e.pos[2]); if (d > worst) { worst = d; who = e.name; } } return { worst: +worst.toFixed(3), who }; });
  ok('three seconds on, nothing in it has moved: the cartons stand on the shelves', still.worst < 0.03, JSON.stringify(still));
  // Set down: a carton held above a rack lands on the shelf beneath it, from between the shelves on the lower one, and beyond the rack on the ground
  const rk = dep.racks[0], decks = await ev(() => window.__studio.cat.kinds['asset:rack'].decks);
  const setDown = async (x, y, z) => { await ev((x, y, z) => { const st = window.__studio; let e = st.store.list().find((k) => k.name === 'Test carton'); if (!e) { st.store.apply([{ op: 'add', entity: { kind: 'asset:box_c', name: 'Test carton', pos: [x, y, z] } }]); e = st.store.list().find((k) => k.name === 'Test carton'); } else st.store.apply([{ op: 'set', id: e.id, path: 'pos', value: [x, y, z] }]); st.scene.select(e.id); }, x, y, z); await frame();
    await ev(() => document.getElementById('aGround').click()); await frame(); return ev(() => { const st = window.__studio, e = st.store.list().find((k) => k.name === 'Test carton'); return { y: e.pos[1], toast: document.getElementById('toast').textContent, label: document.getElementById('aGround').textContent.trim(), undo: st.store.undoStack.at(-1)?.label }; }); };
  let d1 = await setDown(rk.pos[0] + 1.55, 4, rk.pos[2] + 0.6);
  ok('Set down, from above a rack, stands the thing on the top shelf', Math.abs(d1.y - (decks[1].y + 0.002)) < 0.002 && /^On Rack A\.$/.test(d1.toast) && d1.label === 'Set down' && /^Set Test carton down on Rack A$/.test(d1.undo || ''), JSON.stringify(d1));
  d1 = await setDown(rk.pos[0] + 1.55, 1.4, rk.pos[2] + 0.6); ok('from between the shelves, on the lower one', Math.abs(d1.y - (decks[0].y + 0.002)) < 0.002, JSON.stringify(d1));
  d1 = await setDown(rk.pos[0] + 1.55, 4, rk.pos[2] + 2.4); ok('and clear of the rack, on the ground', d1.y === 0 && /on the ground$/.test(d1.undo || ''), JSON.stringify(d1));
  const held = await ev(async (x, y, z) => { const E = window.__arcadia, st = window.__studio, e = st.store.list().find((k) => k.name === 'Test carton'); st.store.apply([{ op: 'set', id: e.id, path: 'pos', value: [x, y, z] }]); document.getElementById('aGround').click(); E.blind = true; for (let n = 0; n < 120; n++) E.simulate(1 / 60); E.blind = false; const t = st.scene.nodes.get(e.id).ent.body.translation(); return { y: +t.y.toFixed(3), dx: +(t.x - x).toFixed(3) }; }, rk.pos[0] - 1.2, 4, rk.pos[2] - 0.5);
  ok('a carton set down on a shelf this way stays there when physics runs', Math.abs(held.y - decks[1].y) < 0.01 && Math.abs(held.dx) < 0.02, JSON.stringify(held));
  await ev(() => { const E = window.__arcadia; window.__studio.scene.select(null); Object.assign(E.cam, { tx: -2.5, ty: 1.2, tz: -3.5, dist: 27, pitch: 0.4, yaw: 0.5 }); }); await frame();
  await ev(async () => { const E = window.__arcadia; await E.capture(); const url = await E.capture(); let im = document.getElementById('__frame'); if (!im) { im = document.createElement('img'); im.id = '__frame'; im.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;z-index:0'; E.canvas.after(im); } im.src = url; await im.decode(); E.canvas.style.visibility = 'hidden'; });
  await page.screenshot({ path: path.join(OUT, '04_depot.png') }); await ev(() => { document.getElementById('__frame')?.remove(); window.__arcadia.canvas.style.visibility = ''; });

  // ---- leaving a world lets go of the models only it was using; coming back brings every one of them again
  if (await ev(() => !!window.__arcadia.assets.trim)) {
    const go = (id) => ev(async (id) => { const st = window.__studio, E = window.__arcadia; st.scene.tidied = null; st.startFrom(id); for (let i = 0; i < 300 && !st.scene.tidied; i++) await new Promise((r) => setTimeout(r, 100));
      const models = E.entities.filter((e) => e.def && (e.def.mesh || e.def.glb)), files = new Set(models.map((e) => E.assets.file(e.def)));
      return { tidied: st.scene.tidied, held: E.assets.held, bare: models.filter((e) => !(e.parts && e.parts.length)).length, models: models.length, files: files.size, things: st.store.list().length }; }, id);
    const before = await ev(() => window.__arcadia.assets.held);
    const gone = await go('meadow'); await frame();
    ok('leaving the depot for the empty meadow lets go of every model and picture the depot held', before.models >= 30 && before.pictures >= 60 && !!gone.tidied && gone.tidied.models === before.models && gone.tidied.pictures === before.pictures && gone.held.models === 0 && gone.held.pictures === 0, JSON.stringify([before, gone]));
    const back = await go('depot'); await frame();
    ok('coming back fetches them again: every model in the depot is whole, and nothing is held twice', !!back.tidied && back.bare === 0 && back.models >= 90 && back.held.models === back.files && back.held.models === before.models && back.held.pictures === before.pictures && back.held.arriving === 0, JSON.stringify(back));
    const played = await ev(async () => { const E = window.__arcadia, st = window.__studio; st.setPlay(true); await new Promise((r) => setTimeout(r, 300)); E.blind = true; for (let n = 0; n < 60; n++) E.simulate(1 / 60); E.blind = false; E.simulate(0.02); await E.capture(); const mode = st.scene.mode; st.setPlay(false); await new Promise((r) => setTimeout(r, 200)); return { mode, after: st.scene.mode, held: E.assets.held }; }); await frame();
    ok('and it plays, and stopping lets nothing go that the world still wears', played.mode === 'play' && played.after === 'edit' && played.held.models === before.models, JSON.stringify(played));
  }
}

console.log(`${pass} passed, ${fail} failed`); console.log(log.length ? [...new Set(log)].join('\n') : 'no errors or warnings logged');
await browser.close(); srv.close(); process.exit(fail ? 1 : 0);

// Studio regression: drives the studio in headless Chrome (software WebGPU, loop stopped) with real mouse or touch input.
//   node studio_test.mjs <outDir> [phone]
import puppeteer from 'puppeteer-core';
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
const ROOT = process.env.ROOT || decodeURIComponent(new URL('../..', import.meta.url).pathname).replace(/\/$/, ''), PAGE = process.env.PAGE || 'studio.html', PORT = 9900 + Math.floor(Math.random() * 90), OUT = process.argv[2] || '/tmp/arcadia-studio', PHONE = process.argv[3] === 'phone';
const TYPES = { '.html': 'text/html', '.css': 'text/css', '.svg': 'image/svg+xml', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.jpg': 'image/jpeg', '.png': 'image/png', '.wasm': 'application/wasm' };
const srv = http.createServer((req, res) => { const p = path.normalize(path.join(ROOT, decodeURIComponent(req.url.split('?')[0]))); if (!p.startsWith(ROOT) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(404); res.end('nf'); return; } res.writeHead(200, { 'Content-Type': TYPES[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); fs.createReadStream(p).pipe(res); }).listen(PORT, '127.0.0.1');
fs.mkdirSync(OUT, { recursive: true });
const [W, H, DPR] = PHONE ? [390, 844, 2] : [1280, 800, 1];
const browser = await puppeteer.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', headless: true, protocolTimeout: 900000, args: ['--no-sandbox', '--enable-unsafe-webgpu', '--use-webgpu-adapter=swiftshader', '--enable-features=Vulkan', '--ignore-gpu-blocklist', `--window-size=${W},${H}`] });
const page = await browser.newPage(); await page.setViewport({ width: W, height: H, deviceScaleFactor: DPR, hasTouch: PHONE, isMobile: PHONE });
const log = []; page.on('console', (m) => { if (m.type() === 'error' || /^warn/.test(m.type())) log.push(`[${m.type()}] ${m.text().slice(0, 500)}`); }); page.on('pageerror', (e) => log.push('[pageerror] ' + String(e?.stack || e).slice(0, 700)));
await page.evaluateOnNewDocument(() => { try { localStorage.clear(); } catch {} });
await page.goto(`http://127.0.0.1:${PORT}/${PAGE}?still${process.env.Q || ""}`);
const bootRel = await page.evaluate(() => document.getElementById('bootRel')?.textContent || '');      // (the start card is gone once the studio is up: read it now)
await page.waitForFunction('document.body.classList.contains("live") || document.getElementById("boot")?.classList.contains("failed")', { timeout: 240000 });
let pass = 0, fail = 0; const ok = (name, cond, detail = '') => { if (cond) { pass++; console.log('  ok  ', name, detail); } else { fail++; console.log('  FAIL', name, detail); } };
const ev = (fn, ...a) => page.evaluate(fn, ...a);
const frame = () => ev(async () => { const E = window.__arcadia; E.simulate(0.05); await E.capture(); });       // one step and one drawn frame: physics queries and the camera matrix are current
const at = (id, dy = 0.2) => ev((id, dy) => { const e = window.__studio.store.get(id), p = window.__arcadia.project([e.pos[0], e.pos[1] + dy, e.pos[2]]); return p ? [p[0], p[1]] : null; }, id, dy);
const tap = async ([x, y]) => { if (PHONE) await page.touchscreen.tap(x, y); else await page.mouse.click(x, y); };
const drag = async ([x0, y0], [x1, y1]) => { if (PHONE) { await page.touchscreen.touchStart(x0, y0); for (let i = 1; i <= 8; i++) await page.touchscreen.touchMove(x0 + (x1 - x0) * i / 8, y0 + (y1 - y0) * i / 8); await page.touchscreen.touchEnd(); } else { await page.mouse.move(x0, y0); await page.mouse.down(); await page.mouse.move(x1, y1, { steps: 8 }); await page.mouse.up(); } };
const shot = async (name) => { await ev(async () => { const E = window.__arcadia; await E.capture(); const url = await E.capture(); let im = document.getElementById('__frame'); if (!im) { im = document.createElement('img'); im.id = '__frame'; im.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;z-index:0'; E.canvas.after(im); } im.src = url; await im.decode(); E.canvas.style.visibility = 'hidden'; }); await page.screenshot({ path: path.join(OUT, name + '.png') }); await ev(() => { document.getElementById('__frame')?.remove(); window.__arcadia.canvas.style.visibility = ''; }); };
const get = (id) => ev((id) => window.__studio.store.get(id), id), doc = () => ev(() => JSON.stringify(window.__studio.store.doc));
const st = () => ev(() => ({ sel: window.__studio.scene.selected, undo: window.__studio.store.undoStack.length, redo: window.__studio.store.redoStack.length, n: window.__studio.store.doc.order.length, mode: window.__studio.scene.mode }));

await frame(); const start = await doc(), s0 = await st();
ok('the yard opens in edit mode', s0.mode === 'edit' && s0.n > 60, JSON.stringify(s0));
await shot('01_open');
if (PHONE) { await page.tap('#dock [data-panel="pScene"]'); ok('scene sheet opens from the dock', await ev(() => document.getElementById('pScene').classList.contains('open'))); await shot('02_sheet_scene'); await page.tap('#dock [data-panel="pScene"]'); ok('and closes from its own tab', await ev(() => !document.getElementById('pScene').classList.contains('open'))); }

// --- select, move, lift, turn, undo
const cone = await ev(() => window.__studio.store.list().find((e) => e.kind === 'asset:cone').id), c0 = await get(cone);
await ev((id) => { window.__studio.scene.frame(id); window.__arcadia.cam.dist = 7; window.__arcadia.cam.pitch = 0.6; }, cone); await frame();
await tap(await at(cone)); ok('a tap selects what is under it', (await st()).sel === cone, 'selected ' + (await st()).sel);
ok('the inspector shows it', (await ev(() => document.querySelector('#insp input[type=text]')?.value)) === 'Traffic cone');
await frame(); const p0 = await at(cone, 0.15); await drag(p0, [p0[0] + 130, p0[1] + 30]); await frame();
const c1 = await get(cone); ok('dragging a selected thing moves it on the ground', Math.hypot(c1.pos[0] - c0.pos[0], c1.pos[2] - c0.pos[2]) > 0.4 && c1.pos[1] === c0.pos[1], `from ${c0.pos.map((v) => +v.toFixed(2))} to ${c1.pos.map((v) => +v.toFixed(2))}`);
ok('the whole drag is one undo step', (await st()).undo === 1);
await ev((id) => { window.__studio.scene.frame(id); window.__arcadia.cam.dist = 7; }, cone); await frame();      // keep it and its handles in view on a narrow screen
const hp = await ev(() => { const h = window.__studio.scene.handles(), E = window.__arcadia; return { lift: E.project(h.lift).slice(0, 2), turn: E.project(h.turn).slice(0, 2), size: h.size ? E.project(h.size).slice(0, 2) : null }; });
await drag(hp.lift, [hp.lift[0], hp.lift[1] - 90]); await frame(); const c2 = await get(cone); ok('the white handle lifts', c2.pos[1] > 0.3, 'y ' + c2.pos[1]);
const hp2 = await ev(() => { const h = window.__studio.scene.handles(), E = window.__arcadia; return { turn: E.project(h.turn).slice(0, 2), c: E.project(h.center).slice(0, 2), size: E.project(h.size).slice(0, 2) }; });
await drag(hp2.turn, [hp2.c[0] + 90, hp2.c[1] + 4]); await frame(); const c3 = await get(cone); ok('the yellow handle turns', Math.abs(c3.rot[1] - c2.rot[1]) > 20, `yaw ${c2.rot[1]} to ${c3.rot[1]}`);
const hp3 = await ev(() => { const h = window.__studio.scene.handles(), E = window.__arcadia; return { c: E.project(h.center).slice(0, 2), size: E.project(h.size).slice(0, 2) }; });
await drag(hp3.size, [hp3.size[0] + (hp3.size[0] - hp3.c[0]) * 1.2, hp3.size[1] + (hp3.size[1] - hp3.c[1]) * 1.2]); await frame(); const c4 = await get(cone); ok('the blue handle resizes a model', c4.scale > 1.3, 'scale ' + c4.scale);
await shot('03_selected');
for (let i = 0; i < 4; i++) await ev(() => document.getElementById('bUndo').click()); ok('four undos put it back exactly', (await doc()) === start, JSON.stringify((await get(cone)).pos));
await ev(() => document.getElementById('bRedo').click()); ok('redo brings the move back', Math.abs((await get(cone)).pos[0] - c1.pos[0]) < 1e-9); await ev(() => document.getElementById('bUndo').click());

// --- add from the shelf, edit in the inspector, duplicate, delete
if (PHONE) await page.tap('#dock [data-panel="pAdd"]');
await ev(() => { [...document.querySelectorAll('#shelfTabs button')].find((b) => b.textContent === 'Shapes').click(); }); await ev(() => { [...document.querySelectorAll('#shelf button')].find((b) => b.textContent.includes('Box')).click(); }); await frame();
const s1 = await st(), box = s1.sel, b0 = await get(box); ok('the shelf adds a box and selects it', s1.n === s0.n + 1 && b0?.kind === 'shape:box', JSON.stringify(b0?.pos));
if (PHONE) { await shot('04_sheet_add'); await page.tap('#dock [data-panel="pInspect"]'); }
await ev(() => { const row = [...document.querySelectorAll('#insp .f')].find((r) => r.firstChild.textContent.startsWith('Size')), ins = row.querySelectorAll('input'); ins[0].value = '3'; ins[0].dispatchEvent(new Event('input', { bubbles: true })); ins[1].value = '0.5'; ins[1].dispatchEvent(new Event('input', { bubbles: true })); ins[1].dispatchEvent(new Event('change', { bubbles: true })); });
const b1 = await get(box); ok('typing in the inspector resizes it', b1.p.size[0] === 3 && b1.p.size[1] === 0.5, JSON.stringify(b1.p.size));
await ev(() => { const s = [...document.querySelectorAll('#insp select')].find((x) => [...x.options].some((o) => o.value === 'wood')); s.value = 'wood'; s.dispatchEvent(new Event('change', { bubbles: true })); }); ok('and changes what it is made of', (await get(box)).p.mat === 'wood');
await ev(() => { [...document.querySelectorAll('#insp .seg button')].find((b) => b.textContent === 'Fixed').click(); }); ok('the body switch sets it fixed', (await get(box)).body === 'fixed');
await frame(); if (PHONE) await shot('05_sheet_inspect'); else await shot('04_box');
await ev(() => document.getElementById('aCopy').click()); const s2 = await st(); ok('duplicate makes another beside it', s2.n === s0.n + 2 && s2.sel !== box && (await get(s2.sel)).p.mat === 'wood');
await ev(() => document.getElementById('aDelete').click()); ok('delete removes the selection', (await st()).n === s0.n + 1 && (await st()).sel === null);
await ev(() => { [...document.querySelectorAll('#shelfTabs button')].find((b) => b.textContent === 'Plants').click(); [...document.querySelectorAll('#shelf button')].find((b) => b.textContent.includes('Pine')).click(); }); await frame();
ok('a pine can be planted', (await get((await st()).sel))?.kind === 'plant:pine');
await ev(() => { [...document.querySelectorAll('#shelfTabs button')].find((b) => b.textContent === 'People').click(); [...document.querySelectorAll('#shelf button')].find((b) => b.textContent.includes('Villager')).click(); }); await frame();
ok('a villager can be placed', (await get((await st()).sel))?.kind === 'figure:villager');
if (PHONE) await page.tap('#dock [data-panel="pInspect"]');
await ev(() => window.__studio.scene.select(null));

// --- world settings
await ev(() => { window.__studio.store.apply([{ op: 'set', id: 'world', path: 'settings.hour', value: 18 }]); }); await frame(); ok('the hour follows the document', Math.abs(await ev(() => window.__arcadia.hour) - 18) < 0.01);
await ev(() => document.getElementById('bUndo').click());

// --- play and stop
const before = await doc(); await ev(() => document.getElementById('bPlay').click()); await frame();
const pl = await ev(() => ({ mode: window.__studio.scene.mode, hero: !!window.__studio.scene.hero, playing: document.body.classList.contains('playing'), dyn: window.__arcadia.entities.filter((e) => !e.fixed).length, label: document.getElementById('bPlay').textContent }));
ok('Play sets the world running with the wayfarer', pl.mode === 'play' && pl.hero && pl.playing && pl.dyn >= 74 && pl.label === 'Stop', JSON.stringify(pl));
const h0 = await ev(() => [window.__studio.scene.hero.x, window.__studio.scene.hero.z]); await ev(() => { const E = window.__arcadia; E.input.auto = [0, 1]; E.simulate(1.2); E.input.auto = null; });
const h1 = await ev(() => [window.__studio.scene.hero.x, window.__studio.scene.hero.z]); ok('the wayfarer walks', Math.hypot(h1[0] - h0[0], h1[1] - h0[1]) > 3, `${h0.map((v) => +v.toFixed(1))} to ${h1.map((v) => +v.toFixed(1))}`);
await ev(() => { const S = window.__studio.scene, w = window.__studio.store.list().find((e) => e.kind === 'asset:box_b'); S.hero.place(w.pos[0] + 0.3, 0, w.pos[2] + 1.4, Math.PI); S.strike(); window.__arcadia.simulate(0.6); }); await frame();
ok('the staff knocks things about', (await ev(() => window.__studio.scene.hits())) > 0, 'hits ' + await ev(() => window.__studio.scene.hits())); await shot(PHONE ? '06_play' : '05_play');
await ev(() => document.getElementById('bPlay').click()); await frame();
ok('Stop brings the document back untouched', (await doc()) === before && (await st()).mode === 'edit' && !(await ev(() => document.body.classList.contains('playing'))));

// --- the menu: copy as text, load from text, start again
await ev(() => document.getElementById('bMenu').click()); await ev(() => document.getElementById('mCopy').click()); await new Promise((r) => setTimeout(r, 200));
const text = await ev(() => document.getElementById('mText').value); ok('the world can be taken as text', text.length > 5000 && JSON.parse(text).format === 'arcadia.world/1', (text.length / 1024).toFixed(1) + ' KB');
await ev(() => { [...document.querySelectorAll('[data-new]')].find((b) => b.dataset.new === 'meadow').click(); }); await frame(); ok('a new world starts from a template', (await st()).n >= 2 && (await st()).n < 20 && (await st()).undo === 0);
await ev((t) => { document.getElementById('bMenu').click(); document.getElementById('mText').value = t; document.getElementById('mLoad').click(); }, text); await frame(); ok('and the text loads back', (await doc()) === text);
await ev(() => { document.getElementById('bMenu').click(); document.getElementById('mText').value = '{"oops'; document.getElementById('mLoad').click(); }); ok('text that is not a world is refused with a reason', /could not be read/.test(await ev(() => document.getElementById('mNote').textContent + ' ' + document.getElementById('toast').textContent))); await ev(() => document.getElementById('mClose').click());
ok('work is kept in the browser', await ev(async () => { await new Promise((r) => setTimeout(r, 700)); try { return JSON.parse(localStorage.getItem('arcadia.studio.world.v1')).order.length === window.__studio.store.doc.order.length; } catch { return false; } }));

// --- what this page is (the World menu): for someone who is asked which release they have and what it draws with
if (await ev(() => !!document.getElementById('mAbout'))) {
  await ev(() => document.getElementById('bMenu').click());
  const about = await ev(() => document.getElementById('mAbout').textContent);
  ok('the menu says which release this is and what it draws with', /^Arcadia studio, alpha \d+(\.\d+)?\.\n/.test(about) && /Drawing with (WebGPU|WebGL 2), quality (low|medium|high|ultra)/.test(about) && /Screen \d+ by \d+ at [\d.]+x/.test(about) && /World: .+, \d+ things/.test(about) && about.trim().split('\n').length >= 5, about.split('\n').slice(0, 4).join(' / ').slice(0, 320));
  ok('it says so when the device is treated as a phone, and only then', /treated as a phone/.test(about) === PHONE);
  ok('and what the page is holding on the graphics card', /\nHolding \d+ pictures( \(\d+ MB\))? and \d+ meshes on the graphics card/.test(about), (about.split('\n').find((l) => l.startsWith('Holding')) || '').slice(0, 160));
  ok('the start card carries the same release', /^alpha \d+(\.\d+)?$/.test(bootRel) && about.includes(bootRel), bootRel);
  await ev(() => document.getElementById('mAboutCopy').click()); await new Promise((r) => setTimeout(r, 400));
  const said = await ev(() => document.getElementById('toast').textContent); ok('copying it says what happened', /^Copied\.|it is selected/.test(said), said);
  // (a fault has to come from the page's own script: one thrown from here reaches the page as a muted "Script error.", and a promise refused from here does not reach it at all)
  await ev(() => { const s = document.createElement('script'); s.textContent = "setTimeout(() => { throw new Error('a fault made for the test'); }, 0); Promise.reject(new Error('a promise refused for the test'));"; document.head.append(s); }); await new Promise((r) => setTimeout(r, 300));
  await ev(() => { document.getElementById('mClose').click(); document.getElementById('bMenu').click(); });
  const faults = await ev(() => document.getElementById('mAbout').textContent.split('\n').find((l) => l.startsWith('Last faults')) || '');
  ok('a fault on the page is in it afterwards, and so is a promise that was refused', /a fault made for the test/.test(faults) && /a promise refused for the test/.test(faults), faults.slice(0, 200));
  if (PHONE) ok('nothing in it is wider than the sheet', await ev(() => { const a = document.getElementById('mAbout'), b = a.closest('.dialog-body'); return a.scrollWidth <= a.clientWidth + 1 && b.scrollWidth <= b.clientWidth + 1; }));
  await ev(() => document.getElementById('mAbout').closest('section').scrollIntoView({ block: 'center' })); await shot('90_about'); await ev(() => document.getElementById('mClose').click());
  for (let i = log.length - 1; i >= 0; i--) if (/made for the test|refused for the test/.test(log[i])) log.splice(i, 1);      // (the test's own)
}

// --- the graphics card lets go of the page (what a phone short of memory does): the page says so, and offers the one thing that helps
if (await ev(() => !!document.getElementById('lost'))) {
  const before = await ev(() => ({ lost: window.__arcadia.lost, shown: !document.getElementById('lost').hidden, gl: window.__arcadia.backend === 'webgl2' }));
  await ev(async () => { const E = window.__arcadia, url = await E.capture(), im = document.createElement('img'); im.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;z-index:0'; E.canvas.after(im); im.src = url; await im.decode(); });      // (the last frame drawn, kept under the page for the picture: nothing can be read back once the card has let go)
  // WebGL 2: the context is really lost, through the browser's own extension for it. WebGPU: the renderer is told as the backend tells it (a device destroyed by hand is not counted as lost)
  await ev(() => { const r = window.__arcadia.three.renderer; if (window.__arcadia.backend === 'webgl2') r.backend.gl.getExtension('WEBGL_lose_context').loseContext(); else r.onDeviceLost({ api: 'WebGPU', message: 'made for the test', reason: 'unknown' }); });
  await new Promise((r) => setTimeout(r, 500));
  const said = await ev(() => { const b = document.getElementById('lost'), r = b.getBoundingClientRect(); return { lost: window.__arcadia.lost, shown: !b.hidden && r.width > 0, inView: r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight, what: b.querySelector('strong').textContent, why: document.getElementById('lostWhy').textContent, button: document.getElementById('lostReload').textContent, focus: document.activeElement?.id }; });
  ok('nothing says the picture has stopped while it has not', before.lost === null && !before.shown);
  ok('when the graphics card lets go, the page says the picture has stopped, why, and that the world is kept', said.lost && said.lost.api === (before.gl ? 'WebGL' : 'WebGPU') && said.shown && said.inView && said.what === 'The picture has stopped' && /graphics card let go/.test(said.why) && /Your world is kept: reload to carry on\./.test(said.why) && /memory ran short/.test(said.why) === PHONE, JSON.stringify(said));
  ok('it offers Reload, and that is where the keyboard is', /^Reload( with WebGL 2)?$/.test(said.button) && said.focus === 'lostReload');
  const snd = await ev(() => { const A = window.__studio.audio; return { held: A.held === true, state: A.ctx ? A.ctx.state : 'never started' }; });
  ok('and the sound is quietened: a game that has frozen does not go on humming', snd.held && snd.state !== 'running', JSON.stringify(snd));
  ok('drawing and stepping after that throw nothing', await ev(async () => { try { const E = window.__arcadia; E.simulate(0.1); return true; } catch (e) { return String(e); } }) === true);
  await ev(() => document.getElementById('bMenu').click());
  const faults = await ev(() => document.getElementById('mAbout').textContent.split('\n').find((l) => l.startsWith('Last faults')) || '');
  const gone = await ev(() => document.getElementById('mAbout').textContent.split('\n').find((l) => l.startsWith('The graphics card let go')) || '');
  ok('and the page report has it, in a line of its own and among the faults', /Device Lost/i.test(faults) && /^The graphics card let go of this page: (WebGL|WebGPU)/.test(gone), `${gone} / ${faults.slice(0, 160)}`); await ev(() => document.getElementById('mClose').click());
  await page.screenshot({ path: path.join(OUT, '91_lost.png') });
  await ev(() => { window.__before = 1; }); await Promise.all([page.waitForNavigation({ timeout: 60000 }), PHONE ? page.tap('#lostReload') : page.click('#lostReload')]);
  await page.waitForFunction('document.body.classList.contains("live") || document.getElementById("boot")?.classList.contains("failed")', { timeout: 240000 });
  ok('Reload starts the page afresh, and it comes up', await ev(() => window.__before === undefined && document.body.classList.contains('live') && window.__arcadia.lost === null && document.getElementById('lost').hidden));
  for (let i = log.length - 1; i >= 0; i--) if (/Device Lost|CONTEXT_LOST|context lost|WebGL: INVALID_OPERATION|made for the test/i.test(log[i])) log.splice(i, 1);      // (what the loss itself makes the renderer and the browser say)
}

console.log(`${pass} passed, ${fail} failed`); console.log(log.length ? 'LOG:\n' + [...new Set(log)].slice(0, 20).join('\n') : 'no errors or warnings logged');
await browser.close(); srv.close(); process.exit(fail ? 1 : 0);

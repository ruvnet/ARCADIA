// A place that arrives as files (The alley), on a connection that is slow, that loses a request, and that cannot give one file:
// the page must say how far along it is, ask again for what went missing, say plainly what failed and try again when asked.
// Also what a phone is given: the tiling pictures at half size, and the decoded copies let go once the graphics card has them.
//   node alley_test.mjs <outDir> [phone]        Headless Chrome with software WebGPU, loop stopped (?still).
import puppeteer from 'puppeteer-core';
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
const ROOT = process.env.ROOT || decodeURIComponent(new URL('../..', import.meta.url).pathname).replace(/\/$/, ''), PAGE = process.env.PAGE || 'studio.html', PORT = 9400 + Math.floor(Math.random() * 90), OUT = process.argv[2] || '/tmp/arcadia-alley', PHONE = process.argv[3] === 'phone';
const TYPES = { '.html': 'text/html', '.css': 'text/css', '.svg': 'image/svg+xml', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.jpg': 'image/jpeg', '.png': 'image/png', '.wasm': 'application/wasm', '.txt': 'text/plain' };
// what the server does with the alley's files: hold them until let go, never answer one (once), or refuse one
const rules = { hold: false, budget: 0, held: [], hang: new Map(), status: new Map(), asked: new Map() };      // (hold: only `budget` more files are answered; the rest wait at the server)
const send = (res, p) => { res.writeHead(200, { 'Content-Type': TYPES[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); fs.createReadStream(p).pipe(res); };
const srv = http.createServer((req, res) => { const rel = decodeURIComponent(req.url.split('?')[0]), p = path.normalize(path.join(ROOT, rel)); if (!p.startsWith(ROOT) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(404); res.end('nf'); return; }
  const set = /assets\/sets\/alley\//.test(rel), name = rel.replace(/^.*assets\/sets\/alley\//, ''); if (!set) return send(res, p);
  rules.asked.set(name, (rules.asked.get(name) || 0) + 1);
  if (rules.hang.get(name) > 0) { rules.hang.set(name, rules.hang.get(name) - 1); return; }      // never answered
  const st = rules.status.get(name); if (st && st.left > 0) { st.left--; res.writeHead(st.code); res.end('no'); return; }
  if (rules.hold && name !== 'set.json') { if (rules.budget > 0) rules.budget--; else { rules.held.push(() => send(res, p)); return; } }
  send(res, p); }).listen(PORT);
// let n more files through (a browser asks for only a few at a time, so the rest are let through as they are asked for)
const allow = (n) => { rules.budget += n; while (rules.held.length && rules.budget > 0) { rules.budget--; rules.held.shift()(); } };
const release = () => { rules.hold = false; rules.budget = 0; while (rules.held.length) rules.held.shift()(); };
const fresh = () => { release(); rules.hang.clear(); rules.status.clear(); rules.asked.clear(); };
fs.mkdirSync(OUT, { recursive: true });
const [W, H, DPR] = PHONE ? [390, 844, 2] : [1280, 800, 1];
const browser = await puppeteer.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', headless: true, protocolTimeout: 900000, args: ['--no-sandbox', '--enable-unsafe-webgpu', '--use-webgpu-adapter=swiftshader', '--enable-features=Vulkan', '--ignore-gpu-blocklist', `--window-size=${W},${H}`] });
const page = await browser.newPage(); await page.setViewport({ width: W, height: H, deviceScaleFactor: DPR, hasTouch: PHONE, isMobile: PHONE });
let log = []; page.on('console', (m) => { if (m.type() === 'error' || /^warn/.test(m.type())) log.push(`[${m.type()}] ${m.text().slice(0, 500)}`); }); page.on('pageerror', (e) => log.push('[pageerror] ' + String(e?.stack || e).slice(0, 700)));
page.on('response', (r) => { if (r.status() >= 400) log.push(`[${r.status()}] ${r.url().replace(/^.*\/assets\//, 'assets/').slice(0, 160)}`); });
await page.evaluateOnNewDocument(() => { try { if (!sessionStorage.getItem('__kept')) { localStorage.clear(); sessionStorage.setItem('__kept', '1'); } } catch { /* no storage */ } });
const Q = process.env.Q || '', live = () => page.waitForFunction('document.body.classList.contains("live") || document.getElementById("boot")?.classList.contains("failed")', { timeout: 200000 });
let pass = 0, fail = 0; const ok = (name, cond, detail = '') => { if (cond) { pass++; console.log('  ok  ', name, detail); } else { fail++; console.log('  FAIL', name, detail); } };
const ev = (fn, ...a) => page.evaluate(fn, ...a), wait = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (fn, ms = 20000, ...a) => { const t0 = Date.now(); for (;;) { const v = await ev(fn, ...a); if (v) return v; if (Date.now() - t0 > ms) return v; await wait(120); } };
const frame = (s = 0.05) => ev(async (s) => { const E = window.__arcadia; E.simulate(s); await E.capture(); }, s);
const shot = async (name, drawn = true) => { if (drawn) await ev(async () => { const E = window.__arcadia; const url = await E.capture(); let im = document.getElementById('__frame'); if (!im) { im = document.createElement('img'); im.id = '__frame'; im.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;z-index:0'; E.canvas.after(im); } im.src = url; await im.decode(); E.canvas.style.visibility = 'hidden'; }); await page.screenshot({ path: path.join(OUT, name) }); if (drawn) await ev(() => { document.getElementById('__frame')?.remove(); window.__arcadia.canvas.style.visibility = ''; }); };
// the plate that says a place is arriving, as the page shows it
const plate = () => ev(() => { const $ = (id) => document.getElementById(id), b = $('arriving'); if (!b) return null; const r = b.getBoundingClientRect(), st = window.__studio;
  return { shown: !b.hidden && r.width > 0, what: $('arrivingWhat').textContent, how: $('arrivingHow').textContent, bar: parseFloat($('arrivingBar').style.width) || 0, again: !$('arrivingAgain').hidden, failed: b.classList.contains('failed'), building: b.classList.contains('building'), inView: r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight, mid: [Math.round(r.left + r.width / 2), Math.round(r.top + r.height / 2)],
    waiting: st.scene.waiting(), mode: st.scene.mode, wantPlay: !!st.scene.wantPlay, toast: $('toast').classList.contains('on') ? $('toast').textContent : null }; });
const open = async (extra = '') => { log = []; await page.goto(`http://127.0.0.1:${PORT}/${PAGE}?still&welcome=0${extra}${Q}`); await live(); await wait(500); };
const pick = async () => { await ev(() => document.getElementById('bMenu').click()); await wait(350); const at = await ev(() => { const b = document.querySelector('#mNew [data-new="alley"]'); if (!b) return null; b.scrollIntoView({ block: 'center' }); const r = b.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }); if (!at) return false; if (PHONE) await page.touchscreen.tap(at[0], at[1]); else await page.mouse.click(at[0], at[1]); await wait(250); return true; };
const arrived = (ms = 90000) => until(() => { const st = window.__studio; return st.scene.waiting().length === 0 && window.__arcadia.sets.ready('alley'); }, ms);

const kept = () => ev(() => { try { return localStorage.getItem('arcadia.arrived') || ''; } catch { return null; } });
const isLive = () => ev(() => document.body.classList.contains('live') && !document.getElementById('boot')?.classList.contains('failed'));
// the visit ends: the page goes, and what it was still asking for with it (so that nothing of it is counted against the next page)
const die = async () => { await page.goto('about:blank'); await wait(400); fresh(); };
const names = () => [...rules.asked.keys()].filter((k) => !/^(set\.json|probes\.json|alley\.glb\.txt|sky\.jpg|lm_(sky|aux)\.jpg|tex\/[a-z_]+\.jpg)$/.test(k));
const tapAgain = async () => { if (PHONE) await page.tap('#arrivingAgain'); else await page.click('#arrivingAgain'); await wait(300); };

// ================================================================================================ 1. a slow arrival
rules.hold = true; rules.budget = 0; await open('&calm=1');
const low = await ev(() => ({ low: window.__arcadia.LOW, tier: window.__arcadia.tier, backend: window.__arcadia.backend }));
ok('before anything is picked, nothing is said to be arriving', (await plate()).shown === false);
ok('The alley is in the World menu, and picking it starts it', await pick());
let p = await until(() => !document.getElementById('arriving').hidden && /of 39 files/.test(document.getElementById('arrivingHow').textContent), 15000); p = await plate();
ok('at once the page says the place is arriving, and how much of it is here: its list, and nothing else yet', p.shown && p.what === 'Misty alley is arriving' && /^1 of 39 files, 0\.0 of 16\.4 MB$/.test(p.how) && !p.again && !p.failed && p.inView && p.waiting.join() === 'alley', JSON.stringify(p));
await shot('1_arriving.png', false);
allow(12); p = await until(() => /^13 of 39 files/.test(document.getElementById('arrivingHow').textContent), 20000); p = await plate();
ok('as files come, the count and the bar move', /^13 of 39 files, \d+\.\d of 16\.4 MB$/.test(p.how) && p.bar > 0 && p.bar < 100, JSON.stringify([p.how, p.bar]));
await shot('2_some_here.png', false);
// Play pressed before it is here: it waits, and says so
if (PHONE) await page.tap('#bPlay'); else await page.click('#bPlay'); await wait(500); p = await plate();
ok('Play pressed early is kept in mind, with a word, and the count stays up', p.mode === 'edit' && p.wantPlay && /still arriving/.test(p.toast || '') && p.shown, JSON.stringify([p.mode, p.wantPlay, p.toast]));
release(); const here = await arrived(); p = await plate();
ok('when the last file is here the place is built, the plate goes, and the game that was asked for starts', !!here && !p.shown && (await until(() => window.__studio.scene.mode === 'play', 20000)), JSON.stringify(p));
await frame(); await frame(0.3);
const g = await ev(() => { const G = window.__studio.scene.game, S = window.__arcadia.sets.get('alley'), all = Object.values(S.textures).flatMap((t) => [t.albedo, t.normal, t.orm]), w = all.map((t) => (t.image ? t.image.width : -1)); return { player: !!(G && G.player), status: G && G.status, half: S.half, pictures: all.length, let_go: w.filter((x) => x === 0).length, at_512: w.filter((x) => x === 512).length, at_1024: w.filter((x) => x === 1024).length, sky: S.lightmap.sky.image ? S.lightmap.sky.image.width : null, tris: S.tris }; });
ok('the game is on, with someone to play', g.player && g.status === 'playing', JSON.stringify(g));
ok(low.low ? 'on a phone the tiling pictures were made at half size, and their decoded copies have been let go' : 'on a desktop the pictures are whole, and kept', low.low ? g.half === true && g.at_1024 === 0 && g.let_go + g.at_512 === g.pictures && g.let_go >= g.pictures / 2 : g.half === false && g.at_1024 >= g.pictures - 1 && g.let_go === 0 && g.sky === 2048, JSON.stringify([low, g]));
await shot('3_playing.png');
// (the software OpenGL driver's own note about this harness reading pixels back is not the page's)
const own = (l) => l.filter((x) => !/GPU stall due to ReadPixels/.test(x));
const logged1 = own(log); ok('nothing was logged as an error or a warning on the way', logged1.length === 0, logged1.join(' | '));
await ev(() => window.__studio.setPlay(false)); await wait(1500);
ok('a place that arrived and was lived with is remembered as one this device can manage', (await kept()) === 'alley', JSON.stringify(await kept()));

// ================================================================================================ 2. the page opens on the alley: it does not wait for it, and a lost request is asked for again
await die(); rules.hang.set('tex/wood_orm.jpg', 1); const t0 = Date.now(); await open('&patience=8&calm=1'); p = await plate();      // (eight seconds of patience: long enough for everything else to have come in first)
ok('opened on a world that stands in the alley, the studio is there at once: the place is still on its way, and says so', (await isLive()) && p.waiting.join() === 'alley' && p.shown && /is arriving/.test(p.what) && !p.failed, JSON.stringify(p));
ok('and until it has proved itself this time, it is not counted as managed', (await kept()) === '', JSON.stringify(await kept()));
p = await until(() => /^38 of 39 files/.test(document.getElementById('arrivingHow').textContent), 30000); p = await plate();
ok('with one request lost, everything else arrives and the page shows what it is still waiting for', p.shown && /^38 of 39 files/.test(p.how) && !p.failed, JSON.stringify([p.how, p.failed]));
const here2 = await arrived(60000), took = (Date.now() - t0) / 1000; p = await plate();
ok('after its patience the page asks for the lost file again, and the place arrives', !!here2 && !p.shown && rules.asked.get('tex/wood_orm.jpg') === 2, `asked ${rules.asked.get('tex/wood_orm.jpg')} times; ${took.toFixed(1)} s from opening the page`);
ok('and nothing is logged for it: a lost request is not a fault of the page', own(log).length === 0, own(log).join(' | '));
await wait(1500); ok('having arrived and stayed, it is counted as managed again', (await kept()) === 'alley', JSON.stringify(await kept()));

// ================================================================================================ 3. a file that cannot be had, then can
await die(); rules.status.set('tex/wood_orm.jpg', { code: 404, left: 1e9 }); await open('&patience=2&calm=1');
p = await until(() => document.getElementById('arriving').classList.contains('failed'), 30000); p = await plate();
ok('a file that is not there does not stop the studio from opening', await isLive(), JSON.stringify(await ev(() => document.getElementById('boot')?.textContent?.slice(0, 120) || 'the start card is gone')));
ok('the page says the place could not be fetched, names the file, and offers to try again', p.shown && p.failed && p.again && p.what === 'Misty alley could not be fetched' && /^wood_orm\.jpg: 404\. Check the connection, then try again\.$/.test(p.how) && p.waiting.join() === 'alley' && rules.asked.get('tex/wood_orm.jpg') === 1, JSON.stringify(p));
await shot('4_failed.png', false);
ok('that failure is in the log, as it should be', log.some((l) => /404/.test(l)) && log.some((l) => /could not load the set/.test(l)), log.join(' | ').slice(0, 300));
rules.status.clear(); await tapAgain();
const here3 = await arrived(60000); p = await plate();
ok('Try again fetches it afresh, and the place arrives', !!here3 && !p.shown && !p.failed && rules.asked.get('tex/wood_orm.jpg') === 2, JSON.stringify([p.shown, rules.asked.get('tex/wood_orm.jpg')]));
await wait(1500);
// a server that stumbles twice and then answers: asked again without a word to the person
await die(); rules.status.set('tex/tile_albedo.jpg', { code: 503, left: 2 }); await open('&patience=2&calm=1'); const here4 = await arrived(60000); p = await plate();
ok('a server that fails twice and then answers is simply asked again', !!here4 && !p.shown && !p.failed && rules.asked.get('tex/tile_albedo.jpg') === 3, `asked ${rules.asked.get('tex/tile_albedo.jpg')} times`);
await wait(1500);

// ================================================================================================ 4. the page died while the place was arriving: next time it is held back
await die(); rules.hold = true; rules.budget = 6; await open('&calm=1'); p = await until(() => /^7 of 39 files/.test(document.getElementById('arrivingHow').textContent), 30000);
ok('(a visit that is cut short while the place is arriving)', !!p && (await kept()) === '', JSON.stringify([p, await kept()]));
await die(); await open('&calm=1'); await wait(800); p = await plate();
const asked = [...rules.asked.keys()];
ok('the next visit opens, and does not fetch the place unasked', (await isLive()) && asked.length === 0 && p.waiting.join() === 'alley', `${asked.length} of its files asked for`);
ok('it says what is held back and how big it is, and offers to fetch it', p.shown && !p.failed && p.again && p.what === 'Misty alley has not been fetched' && /^This world stands in it \(16\.4 MB\)\. Fetch it now, or open the World menu for another world\.$/.test(p.how) && (await ev(() => document.getElementById('arrivingAgain').textContent)) === 'Fetch it', JSON.stringify(p));
await shot('5_held.png', false);
if (PHONE) await page.tap('#bPlay'); else await page.click('#bPlay'); await wait(500); p = await plate();
ok('Play says the place has to be fetched first', p.mode === 'edit' && /has not been fetched yet/.test(p.toast || ''), JSON.stringify([p.mode, p.toast]));
// the World menu is in reach: another world can be had instead, and the alley picked by hand is fetched
await ev(() => window.__studio.startFrom('meadow')); await wait(600); p = await plate();
ok('another world can be started instead, and the plate goes', !p.shown && p.waiting.length === 0 && [...rules.asked.keys()].length === 0, JSON.stringify([p.shown, p.waiting]));
await pick(); const here5 = await arrived(60000); p = await plate();
ok('picked by hand from the menu, the alley is fetched without more asking', !!here5 && !p.shown && rules.asked.size === 39, `${rules.asked.size} files asked for${names().length ? ', among them ' + names().join(' ') : ''}`);
// held back again (another visit cut short), and this time fetched with the button
await wait(1500); await die(); rules.hold = true; rules.budget = 6; await open('&calm=1'); await until(() => /^7 of 39 files/.test(document.getElementById('arrivingHow').textContent), 30000);
await die(); await open('&calm=1'); await wait(600); await tapAgain(); const here6 = await arrived(60000); p = await plate();
ok('Fetch it fetches it', !!here6 && !p.shown && rules.asked.size === 39, `${rules.asked.size} files asked for${names().length ? ', among them ' + names().join(' ') : ''}`);
// leaving for another world while a place is arriving: the plate goes with it
await wait(1500); await die(); rules.hold = true; rules.budget = 0; await open('&calm=1'); await until(() => !document.getElementById('arriving').hidden, 15000);
await ev(() => window.__studio.startFrom('meadow')); await wait(500); p = await plate();
ok('start another world while it is arriving, and the plate goes', !p.shown && p.waiting.length === 0, JSON.stringify([p.shown, p.waiting]));
release(); await wait(1500); p = await plate(); ok('and stays gone when the files it had asked for come in', !p.shown, JSON.stringify(p.shown));

// ================================================================================================ 5. the graphics card lets go while the place is up (what a phone short of memory does)
if (await ev(() => !!document.getElementById('lost'))) {
  await die(); await open('&calm=1'); await pick(); const here7 = await arrived(60000); await wait(1600);
  ok('(the alley is up again, and counted as managed)', !!here7 && (await kept()) === 'alley', JSON.stringify(await kept()));
  await ev(() => document.getElementById('bMenu').click()); const world = await ev(() => document.getElementById('mAbout').textContent.split('\n').find((l) => l.startsWith('World:')) || ''); await ev(() => document.getElementById('mClose').click());
  ok('the page report says the place is here, and on a phone that its tiling pictures came at half size', /Misty alley: here/.test(world) && /its tiling pictures at half size/.test(world) === PHONE, world);
  // WebGL 2: the context is really lost, through the browser's own extension for it. WebGPU: the renderer is told as its backend tells it
  await ev(() => { const r = window.__arcadia.three.renderer; if (window.__arcadia.backend === 'webgl2') r.backend.gl.getExtension('WEBGL_lose_context').loseContext(); else r.onDeviceLost({ api: 'WebGPU', message: 'made for the test', reason: 'unknown' }); }); await wait(600);
  const lost = await ev(() => { const b = document.getElementById('lost'), r = b.getBoundingClientRect(); return { shown: !b.hidden && r.width > 0, why: document.getElementById('lostWhy').textContent, arriving: !document.getElementById('arriving').hidden }; });
  ok('the page says the picture has stopped, and that the place will wait to be asked for', lost.shown && !lost.arriving && /Your world is kept: reload to carry on\. Its place will wait to be asked for\.$/.test(lost.why), JSON.stringify(lost));
  ok('the place is no longer counted as one this device can manage', (await kept()) === '', JSON.stringify(await kept()));
  await page.screenshot({ path: path.join(OUT, '6_lost.png') });
  fresh(); log = []; await Promise.all([page.waitForNavigation({ timeout: 60000 }), PHONE ? page.tap('#lostReload') : page.click('#lostReload')]); await live(); await wait(800); p = await plate();
  ok('after Reload the studio opens on the kept world and does not fetch the place unasked', (await isLive()) && rules.asked.size === 0 && p.waiting.join() === 'alley' && p.shown && p.what === 'Misty alley has not been fetched' && p.again, `${rules.asked.size} of its files asked for; ${p.what}`);
  await tapAgain(); const here8 = await arrived(60000); p = await plate();
  ok('and Fetch it brings it back', !!here8 && !p.shown && rules.asked.size === 39, `${rules.asked.size} files asked for`);
}

console.log(`${pass} passed, ${fail} failed`); console.log(logged1.length ? [...new Set(logged1)].join('\n') : 'no errors or warnings logged where none were due');
await browser.close(); srv.close(); process.exit(fail ? 1 : 0);

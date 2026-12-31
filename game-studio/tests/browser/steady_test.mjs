// When a game stops dead: the plate that says so, the safer way of drawing taken next time, and the choice in the World menu.     node steady_test.mjs <outDir> [phone]
import puppeteer from 'puppeteer-core';
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
const ROOT = process.env.ROOT || decodeURIComponent(new URL('../..', import.meta.url).pathname).replace(/\/$/, ''), PAGE = process.env.PAGE || 'studio.html', PORT = 9500 + Math.floor(Math.random() * 90), OUT = process.argv[2] || '/tmp/arcadia-steady', PHONE = process.argv[3] === 'phone';
const TYPES = { '.html': 'text/html', '.css': 'text/css', '.svg': 'image/svg+xml', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.jpg': 'image/jpeg', '.png': 'image/png', '.wasm': 'application/wasm', '.txt': 'text/plain' };
const srv = http.createServer((req, res) => { const p = path.normalize(path.join(ROOT, decodeURIComponent(req.url.split('?')[0]))); if (!p.startsWith(ROOT) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(req.url.includes('favicon') ? 204 : 404); res.end(); return; } res.writeHead(200, { 'Content-Type': TYPES[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); fs.createReadStream(p).pipe(res); }).listen(PORT, '127.0.0.1');
fs.mkdirSync(OUT, { recursive: true });
const [W, H, DPR] = PHONE ? [390, 844, 2] : [1280, 800, 1];
const browser = await puppeteer.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', headless: true, protocolTimeout: 1200000, args: ['--no-sandbox', '--enable-unsafe-webgpu', '--use-webgpu-adapter=swiftshader', '--enable-features=Vulkan', '--ignore-gpu-blocklist', `--window-size=${W},${H}`] });

let pass = 0, fail = 0, page; const ok = (n, c, d = '') => { if (c) { pass++; console.log('  ok  ', n, d); } else { fail++; console.log('  FAIL', n, d); } }, log = [];
const ctx = await browser.createBrowserContext(), live = () => page.waitForFunction('document.body.classList.contains("live")', { timeout: 200000 });
const open = async (ua, before) => { if (page) await page.close(); page = await ctx.newPage(); if (ua) await page.setUserAgent(ua); await page.setViewport({ width: W, height: H, deviceScaleFactor: DPR, hasTouch: PHONE, isMobile: PHONE });
  page.on('pageerror', (e) => log.push('[pageerror] ' + String(e?.stack || e).slice(0, 500)));
  // (Here a processor plays the part of a graphics card, and nothing holds this browser to a screen's beat: a page would ask for a hundred pictures a second and the processor finish five, so that what the
  // card has finished falls a minute behind what was asked. A screen does not let that happen. So pictures are asked for a few times a second, and of a lighter world: OFF.)
  await page.evaluateOnNewDocument(() => { const raf = window.requestAnimationFrame.bind(window); window.requestAnimationFrame = (f) => setTimeout(() => raf(f), 230); }); await page.goto(`http://127.0.0.1:${PORT}/tests/browser/none.txt`).catch(() => {}); await page.evaluate((b) => { localStorage.clear(); for (const [k, v] of Object.entries(b || {})) localStorage.setItem(k, typeof v === 'string' ? v : JSON.stringify(v)); }, before);
  await page.goto(`http://127.0.0.1:${PORT}/${PAGE}?soft=0&q=minimal&welcome=0&stall=4&off=grass,shadows,ao,bloom,clouds`); await live(); };
const st = () => page.evaluate(() => ({ api: window.__arcadia.backend, why: window.__studio.drawing.why, plate: !document.getElementById('lost').hidden, text: document.getElementById('lostWhy').textContent, btn: document.getElementById('lostReload').textContent, toast: document.getElementById('toast').textContent, run: localStorage.getItem('arcadia.run'), mode: window.__studio.scene.mode }));
const wait = (f, t = 90000) => page.waitForFunction(f, { timeout: t, polling: 200 }).then(() => true, () => false);
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148';

await open(IPHONE); let s = await st(); ok('an iPhone is drawn with WebGL 2 from the first visit', s.api === 'webgl2' && s.why === 'apple' && !s.toast.includes('stopped'), JSON.stringify([s.api, s.why]));
await page.evaluate(() => document.getElementById('bMenu').click()); await page.waitForFunction("!document.getElementById('menu').hidden");
let m = await page.evaluate(() => { const d = document.getElementById('mDraw'); d.scrollIntoView({ block: 'center' }); const r = d.getBoundingClientRect(); return { v: d.value, h: r.height, in: r.left >= 0 && r.right <= innerWidth && r.width > 80, about: document.getElementById('mAbout').textContent }; });
ok('the World menu offers the choice, and says what is drawing', m.v === 'auto' && m.in && m.h >= 30 && /WebGL 2 first, as on every iPhone/.test(m.about), JSON.stringify([m.v, m.h]));
await new Promise((r) => setTimeout(r, 700)); await page.screenshot({ path: path.join(OUT, 'menu.png') });
await Promise.all([page.waitForNavigation({ timeout: 200000 }), page.select('#mDraw', 'webgpu')]); await live(); s = await st(); ok('chosen there, WebGPU is drawn with after the page opens again', s.api === 'webgpu' && s.why === 'chosen', JSON.stringify([s.api, s.why]));

await open(null); s = await st(); ok('elsewhere WebGPU comes first', s.api === 'webgpu' && s.why === 'first' && !s.plate, JSON.stringify([s.api, s.why]));
await page.evaluate(() => { window.__arcadia.onUpdate(() => { if (window.__boom) throw new Error('a made-up fault'); }); window.__studio.setPlay(true); });
ok('a game that is on leaves its line', await wait("window.__studio.scene.mode === 'play' && JSON.parse(localStorage.getItem('arcadia.run') || '{}').api === 'webgpu'")); s = await st(); ok('and no plate while it draws', !s.plate);
await page.evaluate(() => { window.__boom = true; }); const up = await wait("!document.getElementById('lost').hidden && /made-up/.test(document.getElementById('lostWhy').textContent)"); s = await st(); ok('a picture that has stopped is said so, with the fault and a way on', up && /Nothing has been drawn for \d+ seconds: a made-up fault/.test(s.text) && s.btn === 'Reload with WebGL 2', s.text);
await page.screenshot({ path: path.join(OUT, 'stopped.png') });
await page.evaluate(() => { window.__boom = false; }); ok('the plate goes when the picture comes back', await wait("document.getElementById('lost').hidden"));
// a card that no longer answers, while the page goes on asking it for pictures
await page.evaluate(() => { const q = window.__arcadia.three.renderer.backend.device.queue; window.__held = []; q.onSubmittedWorkDone = () => new Promise((r) => window.__held.push(r)); window.__asked = window.__arcadia.frames; });
{ const seen = await wait("!document.getElementById('lost').hidden && /Nothing has been drawn/.test(document.getElementById('lostWhy').textContent)"), more = await page.evaluate(() => window.__arcadia.frames - window.__asked); ok('a card that has stopped answering is noticed, though the page goes on asking', seen && more > 0, JSON.stringify({ seen, more })); }
await page.evaluate(() => { const q = window.__arcadia.three.renderer.backend.device.queue; delete q.onSubmittedWorkDone; for (const r of window.__held) r(); }); ok('and the plate goes when it answers again', await wait("document.getElementById('lost').hidden"));
await page.evaluate(() => { window.__boom = true; }); await wait("!document.getElementById('lost').hidden");
await Promise.all([page.waitForNavigation({ timeout: 200000 }), page.evaluate(() => document.getElementById('lostReload').click())]); await live(); await wait("/WebGL 2/.test(document.getElementById('toast').textContent)", 8000); s = await st();
ok('after the reload it is drawn with WebGL 2, and says why', s.api === 'webgl2' && s.why === 'fell' && /stopped while it was drawn with WebGPU/.test(s.toast), JSON.stringify([s.api, s.why, s.toast]));
await page.evaluate(() => { const gl = window.__arcadia.three.renderer.backend.gl; gl.getSyncParameter = () => gl.UNSIGNALED; window.__studio.setPlay(true); });
ok('the same with WebGL 2', await wait("!document.getElementById('lost').hidden && /Nothing has been drawn/.test(document.getElementById('lostWhy').textContent)"));
await page.evaluate(() => { delete window.__arcadia.three.renderer.backend.gl.getSyncParameter; }); ok('which goes when it answers', await wait("document.getElementById('lost').hidden")); await page.evaluate(() => window.__studio.setPlay(false)); await wait("!localStorage.getItem('arcadia.run')", 20000);
await page.evaluate(() => window.__studio.setPlay(true)); await wait("!!localStorage.getItem('arcadia.run')"); await page.evaluate(() => window.__studio.setPlay(false)); ok('a game that is stopped leaves no line', await wait("!localStorage.getItem('arcadia.run')", 20000));
await page.evaluate(() => window.__studio.setPlay(true)); await wait("!!localStorage.getItem('arcadia.run')"); await page.reload(); await live(); s = await st(); ok('nor does a page closed in the ordinary way', !(await page.evaluate(() => window.__studio.drawing.run)), JSON.stringify([s.why]));

await open(null, { 'arcadia.run': { api: 'webgpu', world: 'The alley', at: 1 } }); s = await st();
ok(PHONE ? 'a phone whose last game died moves to WebGL 2' : 'a desktop gives WebGPU one more chance', PHONE ? s.api === 'webgl2' && s.why === 'fell' : s.api === 'webgpu' && s.why === 'first', JSON.stringify([s.api, s.why]));
await open(null, { 'arcadia.run': { api: 'webgpu', world: 'The alley', at: 1 }, 'arcadia.fell': { gpu: 1, gl: 0 } }); s = await st(); ok('and the second time every device moves', s.api === 'webgl2' && s.why === 'fell', JSON.stringify([s.api, s.why]));
// a context that is gone, with nothing said
await page.evaluate(() => { window.__arcadia.three.renderer.backend.gl.isContextLost = () => true; window.__studio.setPlay(true); }); { const seen = await wait("!!window.__arcadia.lost && !document.getElementById('lost').hidden"), t = (await st()).text; ok('a context that is gone without a word is found out', seen && /let go of this page/.test(t), t); }
ok('no script error along the way', log.length === 0, log.join(' | ').slice(0, 400));
console.log(`${pass} passed, ${fail} failed`); await browser.close(); srv.close(); process.exit(fail ? 1 : 0);

// Every quality somebody can choose, opened the way it comes back to them: remembered by the browser, not asked for in the address.
// The picture must be drawn from the first frame, and a thing that moves must take its shadow with it.     node quality_test.mjs <outDir> [phone]
// (High and Ultra throw the sun's shadows in cascades, made only when the first surface is drawn: alpha 15 stopped there.)
import puppeteer from 'puppeteer-core';
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
const ROOT = process.env.ROOT || decodeURIComponent(new URL('../..', import.meta.url).pathname).replace(/\/$/, ''), PAGE = process.env.PAGE || 'studio.html', PORT = 9600 + Math.floor(Math.random() * 90), OUT = process.argv[2] || '/tmp/arcadia-arcadia-quality', PHONE = process.argv[3] === 'phone';
const TYPES = { '.html': 'text/html', '.css': 'text/css', '.svg': 'image/svg+xml', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.jpg': 'image/jpeg', '.png': 'image/png', '.wasm': 'application/wasm', '.txt': 'text/plain' };
const srv = http.createServer((req, res) => { const p = path.normalize(path.join(ROOT, decodeURIComponent(req.url.split('?')[0]))); if (!p.startsWith(ROOT) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(req.url.includes('favicon') ? 204 : 404); res.end(); return; } res.writeHead(200, { 'Content-Type': TYPES[path.extname(p)] || 'application/octet-stream' }); fs.createReadStream(p).pipe(res); }).listen(PORT);
fs.mkdirSync(OUT, { recursive: true });
const [W, H, DPR] = PHONE ? [390, 844, 1] : [900, 720, 1], EXTRA = process.env.Q || '';
const browser = await puppeteer.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', headless: true, protocolTimeout: 1200000, args: ['--no-sandbox', '--enable-unsafe-webgpu', '--use-webgpu-adapter=swiftshader', '--enable-features=Vulkan', '--ignore-gpu-blocklist', `--window-size=${W},${H}`] });
let pass = 0, fail = 0; const ok = (n, c, d = '') => { if (c) { pass++; console.log('  ok  ', n, d); } else { fail++; console.log('  FAIL', n, d); } };

if (!process.env.CAMERAS) for (const tier of (process.env.TIERS || 'low,medium,high,ultra').split(',')) {
  const ctx = await browser.createBrowserContext(), page = await ctx.newPage(), log = []; await page.setViewport({ width: W, height: H, deviceScaleFactor: DPR, hasTouch: PHONE, isMobile: PHONE });
  page.on('pageerror', (e) => log.push(String(e?.stack || e).slice(0, 300))); page.on('console', (m) => { if (m.type() === 'error') log.push(m.text().slice(0, 300)); });
  await page.goto(`http://127.0.0.1:${PORT}/tests/browser/none.txt`); await page.evaluate((t) => { localStorage.clear(); localStorage.setItem('arcadia.picture', t); }, tier);
  await page.goto(`http://127.0.0.1:${PORT}/${PAGE}?soft=0&welcome=0${EXTRA}`); await page.waitForFunction('document.body.classList.contains("live")', { timeout: 200000 });
  const drew = await page.waitForFunction('(window.__arcadia.frames || 0) >= 3 || window.__arcadia.failed', { timeout: 200000, polling: 300 }).then(() => true, () => false), s = await page.evaluate(() => ({ api: window.__arcadia.backend, tier: window.__arcadia.tier, frames: window.__arcadia.frames, failed: window.__arcadia.failed || null }));
  ok(`${tier}: the picture is drawn from the first frame`, drew && s.frames >= 3 && !s.failed, JSON.stringify(s)); if (s.api === 'webgpu') ok(`${tier}: and it is that quality`, s.tier === tier, s.tier);
  // a slab hung over an empty floor, seen from above, then moved: where its shadow lay the floor is lit again
  const r = await page.evaluate(async () => {
    const E = window.__arcadia, S = window.__studio, wait = (ms) => new Promise((go) => setTimeout(go, ms)), set = (path, value) => ({ op: 'set', id: 'world', path: 'settings.' + path, value });
    S.startFrom('blank'); for (const e of S.store.list()) S.store.apply([{ op: 'remove', id: e.id }], { label: 'clear' });
    S.store.apply([set('ground.type', 'concrete'), set('ground.grass', 0), set('look.fog', 0), set('look.mist', 0), set('hour', 12), { op: 'add', entity: { id: 'slab', kind: 'shape:box', pos: [3, 2.4, 0], body: 'fixed', p: { size: [1.6, 0.2, 1.6], color: [0.8, 0.3, 0.2] } } }], { label: 'slab' });
    E.fixedCam = { eye: [0, 15, 0.01], target: [0, 0, 0], fov: 50 }; await wait(900); await E.capture(2);
    const look = async () => { const im = new Image(); im.src = await E.capture(4); await im.decode(); const c = document.createElement('canvas'); c.width = 200; c.height = Math.round(200 * im.height / im.width); const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(im, 0, 0, c.width, c.height); return g.getImageData(0, 0, c.width, c.height); };
    const a = await look(); S.store.apply([{ op: 'set', id: 'slab', path: 'pos', value: [-3, 2.4, 0] }], { label: 'move' }); await wait(200); const b = await look(), L = (d, i) => d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11, half = a.width / 2; let lit = 0, dark = 0;
    const floor = (d, i) => d[i] - d[i + 1] < 40;      // (the slab itself is red)
    for (let i = 0; i < a.data.length; i += 4) { const x = (i / 4) % a.width, d = L(b.data, i) - L(a.data, i); if (!floor(a.data, i) || !floor(b.data, i)) continue; if (x > half && d > 40) lit++; if (x < half && d < -40) dark++; }
    E.fixedCam = null; return { lit, dark, of: a.width * a.height };
  });
  ok(`${tier}: a shadow goes with what throws it`, r.lit > 60 && r.lit < 1500 && r.dark > 60 && r.dark < 1500, JSON.stringify(r)); await page.screenshot({ path: path.join(OUT, tier + '.png') });
  ok(`${tier}: nothing complained`, !log.length, log.slice(0, 2).join(' | ')); await ctx.close();
}
// A device that manages few pictures a second: whoever is followed must stay in the picture. (Until alpha 15.1 the camera at the
// shoulder flew off below fourteen a second, by twice as far with every picture.)
if (!process.env.TIERS) {
  const ctx = await browser.createBrowserContext(), page = await ctx.newPage(); await page.setViewport({ width: W, height: H, deviceScaleFactor: DPR, hasTouch: PHONE, isMobile: PHONE }); await page.goto(`http://127.0.0.1:${PORT}/${PAGE}?still&q=low&welcome=0${EXTRA}`); await page.waitForFunction('document.body.classList.contains("live")', { timeout: 200000 });
  for (const mode of ['shoulder', 'follow', 'side', 'iso']) {
    const r = await page.evaluate(async (mode) => { const S = window.__studio, E = window.__arcadia, wait = (ms) => new Promise((go) => setTimeout(go, ms)); S.setPlay(false); S.startFrom('yard'); await wait(300); S.store.apply([{ op: 'set', id: 'world', path: 'settings.camera.mode', value: mode }], { label: 'camera' }); S.setPlay(true); for (let i = 0; i < 100 && S.scene.mode !== 'play'; i++) await wait(100);
      E.input.active = true; E.blind = true; let far = 0; for (const slow of [0.1, 0.09, 0.075, 0.05]) { E.input.move = () => [Math.sin(E.time), Math.cos(E.time * 0.7)]; for (let i = 0; i < 40; i++) { E.advance(slow, slow); const h = S.scene.hero, c = E.cam; far = Math.max(far, Math.hypot(c.tx - h.x, c.ty - h.y, c.tz - h.z)); } } E.blind = false; delete E.input.move; return +far.toFixed(2); }, mode);
    ok(`ten pictures a second, camera "${mode}": it stays with whoever it follows`, r < 4, r + ' m away at most');
  }
  await ctx.close();
}
console.log(`\n${pass} passed, ${fail} failed`); await browser.close(); srv.close(); process.exit(fail ? 1 : 0);

// A tour: one world after another in the same page, each opened, played for a moment and left. Does the page grow with every
// world it has ever shown, or does it let them go?   node mem_tour.mjs alley,yard,circuit,hamlet,meadow   (ROOT, Q pass through)
import puppeteer from 'puppeteer-core';
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { execSync } from 'node:child_process';
const ROOT = process.env.ROOT || decodeURIComponent(new URL('../..', import.meta.url).pathname).replace(/\/$/, ''), PORT = 9150 + Math.floor(Math.random() * 40), TOUR = (process.argv[2] || 'alley,yard,circuit,hamlet,meadow').split(','), PHONE = process.argv[3] === 'phone';
const TYPES = { '.html': 'text/html', '.css': 'text/css', '.svg': 'image/svg+xml', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.jpg': 'image/jpeg', '.png': 'image/png', '.wasm': 'application/wasm', '.txt': 'text/plain' };
const srv = http.createServer((req, res) => { const p = path.normalize(path.join(ROOT, decodeURIComponent(req.url.split('?')[0]))); if (!p.startsWith(ROOT) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(404); res.end('nf'); return; } res.writeHead(200, { 'Content-Type': TYPES[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); fs.createReadStream(p).pipe(res); }).listen(PORT, '127.0.0.1');
const [W, H, DPR] = PHONE ? [390, 844, 2] : [1280, 800, 1];
const browser = await puppeteer.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', headless: true, protocolTimeout: 600000, args: ['--no-sandbox', '--enable-unsafe-webgpu', '--use-webgpu-adapter=swiftshader', '--enable-features=Vulkan', '--ignore-gpu-blocklist', `--window-size=${W},${H}`] });
const profile = browser.process().spawnargs.find((a) => a.startsWith('--user-data-dir=')).split('=')[1];
const mem = () => { const out = execSync('ps -eo rss,args', { encoding: 'utf8', maxBuffer: 1 << 24 }).split('\n').filter((l) => l.includes(profile)); const by = { all: 0, renderer: 0, gpu: 0 }; for (const l of out) { const kb = +l.trim().split(/\s+/)[0]; by.all += kb; if (l.includes('--type=renderer')) by.renderer = Math.max(by.renderer, kb); if (l.includes('--type=gpu-process')) by.gpu += kb; } return { all: Math.round(by.all / 1024), renderer: Math.round(by.renderer / 1024), gpu: Math.round(by.gpu / 1024) }; };
const page = await browser.newPage(); await page.setViewport({ width: W, height: H, deviceScaleFactor: DPR, hasTouch: PHONE, isMobile: PHONE });
page.on('pageerror', (e) => console.log('[pageerror]', String(e).slice(0, 200)));
// (a reading is taken after the page has been made to collect its garbage: what WebGPU holds for a pipeline or a shader is only
// given up when the page's own handle on it is collected, so a reading without this says more about when Chrome last tidied)
let cdp = null; const gc = async () => { cdp ||= await page.createCDPSession(); for (let i = 0; i < 3; i++) { await cdp.send('HeapProfiler.collectGarbage'); await new Promise((r) => setTimeout(r, 400)); } };
const say = async (what) => { if (!process.env.NOGC) await gc(); const m = mem(); console.log(`${what.padEnd(34)} ${String(m.all).padStart(5)} MB in all   renderer ${String(m.renderer).padStart(5)}   gpu process ${String(m.gpu).padStart(5)}`); return m; };
await page.goto(`http://127.0.0.1:${PORT}/studio.html?still&welcome=0${process.env.Q || ''}`); await page.waitForFunction('document.body.classList.contains("live")', { timeout: 200000 }); await say('the studio, as it opens');
const frame = () => page.evaluate(async () => { const E = window.__arcadia; E.simulate(0.05); await E.capture(); });
const log = []; page.on('console', (m) => { if (m.type() === 'error' || /^warn/.test(m.type())) log.push(`[${m.type()}] ${m.text().slice(0, 300)}`); });
let peak = 0; const rows = [];
for (const id of TOUR) {
  const info = await page.evaluate(async (id) => { const S = window.__studio, E = window.__arcadia; S.scene.tidied = null; S.startFrom(id); await new Promise((r) => setTimeout(r, 900));
    for (let i = 0; i < 1500 && (S.scene.waiting().length || (E.assets.held && E.assets.held.arriving)); i++) await new Promise((r) => setTimeout(r, 100));
    for (let i = 0; i < 40 && S.scene.tidy && !S.scene.tidied; i++) await new Promise((r) => setTimeout(r, 100));
    return { things: S.store.list().length, tidied: S.scene.tidied || null, held: E.assets.held || null }; }, id);
  await frame();
  await page.evaluate(async () => { const S = window.__studio; S.setPlay(true); for (let i = 0; i < 900 && S.scene.mode !== 'play'; i++) await new Promise((r) => setTimeout(r, 100)); }); await frame(); await frame();
  await page.evaluate(async () => { const S = window.__studio; S.setPlay(false); await new Promise((r) => setTimeout(r, 300)); }); await frame();
  const m = await say(`${id}: opened, played, stopped`); peak = Math.max(peak, m.all); rows.push([id, m.all]);
  console.log('   ', JSON.stringify(info));
}
console.log(log.length ? [...new Set(log)].slice(0, 6).join('\n') : 'nothing logged as an error or a warning');
console.log(`tour of ${TOUR.length}: ${rows.map(([id, mb]) => `${id} ${mb}`).join(' -> ')} MB; the most at any reading ${peak} MB`);
await browser.close(); srv.close(); process.exit(0);

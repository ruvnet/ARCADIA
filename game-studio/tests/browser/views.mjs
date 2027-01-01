// Pictures of a template from given cameras.   WORLD=circuit VIEWS='[{...}]' PANELS=0 node views.mjs <outDir> [phone]
import puppeteer from 'puppeteer-core';
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
const ROOT = process.env.ROOT || decodeURIComponent(new URL('../..', import.meta.url).pathname).replace(/\/$/, ''), PAGE = process.env.PAGE || 'studio.html', PORT = 9400 + Math.floor(Math.random() * 90), OUT = process.argv[2] || '/tmp/arcadia-a11', PHONE = process.argv[3] === 'phone';
const TYPES = { '.html': 'text/html', '.css': 'text/css', '.svg': 'image/svg+xml', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.jpg': 'image/jpeg', '.png': 'image/png', '.wasm': 'application/wasm', '.txt': 'text/plain' };
const srv = http.createServer((req, res) => { const p = path.normalize(path.join(ROOT, decodeURIComponent(req.url.split('?')[0]))); if (!p.startsWith(ROOT) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(404); res.end('nf'); return; } res.writeHead(200, { 'Content-Type': TYPES[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); fs.createReadStream(p).pipe(res); }).listen(PORT);
fs.mkdirSync(OUT, { recursive: true });
const [W, H, DPR] = PHONE ? [390, 844, 2] : [1280, 800, 1];
const browser = await puppeteer.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', headless: true, protocolTimeout: 900000, args: ['--no-sandbox', '--enable-unsafe-webgpu', '--use-webgpu-adapter=swiftshader', '--enable-features=Vulkan', '--ignore-gpu-blocklist', `--window-size=${W},${H}`] });
const page = await browser.newPage(); await page.setViewport({ width: W, height: H, deviceScaleFactor: DPR, hasTouch: PHONE, isMobile: PHONE });
const log = []; page.on('console', (m) => { if (m.type() === 'error' || /^warn/.test(m.type())) log.push(`[${m.type()}] ${m.text().slice(0, 500)}`); }); page.on('pageerror', (e) => log.push('[pageerror] ' + String(e?.stack || e).slice(0, 700)));
page.on('response', (r) => { if (r.status() >= 400) log.push(`[${r.status()}] ${r.url().slice(0, 160)}`); });
await page.evaluateOnNewDocument(() => { try { if (!sessionStorage.getItem('__kept')) { localStorage.clear(); sessionStorage.setItem('__kept', '1'); } } catch { /* no storage */ } });
const live = () => page.waitForFunction('document.body.classList.contains("live") || document.getElementById("boot")?.classList.contains("failed")', { timeout: 200000 });
const ev = (fn, ...a) => page.evaluate(fn, ...a), wait = (ms) => new Promise((r) => setTimeout(r, ms));
const frame = (s = 0.05) => ev(async (s) => { const E = window.__arcadia; E.simulate(s); await E.capture(); }, s);
const shot = async (name) => { await ev(async () => { const E = window.__arcadia; await E.capture(); const url = await E.capture(); let im = document.getElementById('__frame'); if (!im) { im = document.createElement('img'); im.id = '__frame'; im.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;z-index:0'; E.canvas.after(im); } im.src = url; await im.decode(); if (window.__clear) im.style.zIndex = 99999; E.canvas.style.visibility = 'hidden'; }); await page.screenshot({ path: path.join(OUT, name) }); await ev(() => { document.getElementById('__frame')?.remove(); window.__arcadia.canvas.style.visibility = ''; }); };
await page.goto(`http://127.0.0.1:${PORT}/${PAGE}?still&welcome=0${process.env.Q || ''}`); await live(); await wait(600);
// WORLD: the template; VIEWS: a JSON list of { name, tx, ty, tz, dist, pitch, yaw }; PANELS=0 hides the studio's panels for a clear view
const WORLD = process.env.WORLD || 'depot', VIEWS = JSON.parse(process.env.VIEWS || '[]'), CLEAR = process.env.PANELS === '0';
await ev(async (w) => { const st = window.__studio, E = window.__arcadia; st.startFrom(w); await new Promise((r) => setTimeout(r, 900)); for (let i = 0; i < 900 && ((E.assets.held && E.assets.held.arriving) || st.scene.waiting().length); i++) await new Promise((r) => setTimeout(r, 100)); E.blind = true; for (let n = 0; n < 120; n++) E.simulate(1 / 60); E.blind = false; }, WORLD);
if (CLEAR) await ev(() => { window.__clear = true; const st = document.createElement('style'); st.textContent = '.panel, #dock, #bar, .bar, header, #toast, .handles, #actions { display: none !important; }'; document.head.append(st); });
for (const v of VIEWS) { await ev((v) => { const E = window.__arcadia; window.__studio.scene.select(null); Object.assign(E.cam, { tx: v.tx, ty: v.ty, tz: v.tz, dist: v.dist, pitch: v.pitch, yaw: v.yaw }); }, v); await frame(); await frame(); await shot(v.name); console.log('shot', v.name); }
console.log(log.length ? [...new Set(log)].join('\n') : 'no errors or warnings logged');
await browser.close(); srv.close(); process.exit(0);

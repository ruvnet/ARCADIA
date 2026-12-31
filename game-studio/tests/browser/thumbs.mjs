// Takes each model's picture with the engine itself (tools/thumbs.html) and saves 512 px PNGs for a script to shrink.
import puppeteer from 'puppeteer-core';
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
const ROOT = process.env.ROOT || decodeURIComponent(new URL('../..', import.meta.url).pathname).replace(/\/$/, ''), ONLY = (process.env.ONLY || '').split(',').filter(Boolean), PORT = 9400 + Math.floor(Math.random() * 200), OUT = process.argv[2];
const TYPES = { '.html': 'text/html', '.css': 'text/css', '.svg': 'image/svg+xml', '.js': 'text/javascript', '.mjs': 'text/javascript', '.glb': 'model/gltf-binary', '.json': 'application/json', '.jpg': 'image/jpeg', '.png': 'image/png' };
const srv = http.createServer((req, res) => { const p = path.normalize(path.join(ROOT, decodeURIComponent(req.url.split('?')[0]))); if (!p.startsWith(ROOT) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(404); res.end('nf'); return; } res.writeHead(200, { 'Content-Type': TYPES[path.extname(p)] || 'application/octet-stream' }); fs.createReadStream(p).pipe(res); }).listen(PORT, '127.0.0.1');
fs.mkdirSync(OUT, { recursive: true });
const browser = await puppeteer.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', headless: true, protocolTimeout: 600000, args: ['--no-sandbox', '--enable-unsafe-webgpu', '--use-webgpu-adapter=swiftshader', '--enable-features=Vulkan', '--ignore-gpu-blocklist', '--window-size=512,512'] });
const page = await browser.newPage(); await page.setViewport({ width: 512, height: 512, deviceScaleFactor: 1 });
page.on('pageerror', (e) => console.log('[pageerror]', String(e).slice(0, 300))); page.on('console', (m) => { if (m.type() === 'error') console.log('[error]', m.text().slice(0, 300)); });
await page.goto(`http://127.0.0.1:${PORT}/tools/thumbs.html`); await page.waitForFunction('document.body.classList.contains("live")', { timeout: 120000 });
let ids = await page.evaluate(() => window.__arcadia.assets.ids()); if (ONLY.length) ids = ids.filter((i) => ONLY.includes(i));      // ONLY=id,id: just those models, and no kinds
for (const id of ids) { const url = await page.evaluate((i) => window.shoot(i), id); fs.writeFileSync(path.join(OUT, id + '.png'), Buffer.from(url.split(',')[1], 'base64')); }
const kinds = process.env.KINDS ? process.env.KINDS.split(',') : ONLY.length ? [] : await page.evaluate(() => window.kinds());      // KINDS=kind,kind: just those made kinds (with ONLY=none)
for (const k of kinds) { const url = await page.evaluate((i) => window.shootKind(i), k); fs.writeFileSync(path.join(OUT, k.replace(':', '_') + '.png'), Buffer.from(url.split(',')[1], 'base64')); }
console.log('shot', ids.length, 'models and', kinds.length, 'made kinds'); await browser.close(); srv.close();

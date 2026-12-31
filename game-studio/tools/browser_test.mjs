// Headless check of an Arcadia page: serves the repo, opens it in Chrome with software WebGPU, runs a script of steps, saves frames.
//   node arcadia_test.mjs <outDir> <width> <height> <dpr> <touch 0|1> [page] [steps.json]
import puppeteer from 'puppeteer-core';
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
const ROOT = process.env.ROOT || path.resolve(import.meta.dirname, '..'), PORT = 8792 + Math.floor(Math.random() * 200);
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.glb': 'model/gltf-binary', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.wasm': 'application/wasm', '.css': 'text/css', '.svg': 'image/svg+xml' };
const srv = http.createServer((req, res) => {
  const p = path.normalize(path.join(ROOT, decodeURIComponent(req.url.split('?')[0])));
  if (!p.startsWith(ROOT) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(404); res.end('nf'); return; }
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); fs.createReadStream(p).pipe(res);
}).listen(PORT, '127.0.0.1');
const [, , outDir, W = '1280', H = '720', DPR = '1', TOUCH = '0', PAGE = 'index.html?still', STEPS] = process.argv;
fs.mkdirSync(outDir, { recursive: true });
const steps = STEPS ? JSON.parse(fs.readFileSync(STEPS, 'utf8')) : [{ shot: 'first' }];
const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: true, protocolTimeout: 900000,
  args: ['--no-sandbox', '--enable-unsafe-webgpu', '--use-webgpu-adapter=swiftshader', '--enable-features=Vulkan', '--ignore-gpu-blocklist', `--window-size=${W},${H}`] });
const page = await browser.newPage();
await page.setViewport({ width: +W, height: +H, deviceScaleFactor: +DPR, hasTouch: TOUCH === '1', isMobile: TOUCH === '1' });
const log = [];
page.on('console', (m) => { const t = m.text(); if (m.type() === 'error' || m.type() === 'warning' || /error|invalid|fail/i.test(t)) log.push(`[${m.type()}] ${t.slice(0, 600)}`); });
page.on('pageerror', (e) => log.push('[pageerror] ' + String(e?.stack || e).slice(0, 800)));
page.on('requestfailed', (r) => log.push('[requestfailed] ' + r.url() + ' ' + r.failure()?.errorText));
const t0 = Date.now();
await page.goto(`http://127.0.0.1:${PORT}/${PAGE}`);
try { await page.waitForFunction('document.body.classList.contains("live") || document.getElementById("boot")?.classList.contains("failed")', { timeout: 240000 }); }
catch (e) { console.log('TIMEOUT waiting for the page; boot line:', await page.evaluate('document.getElementById("bootLine")?.textContent')); }
console.log('ready in', ((Date.now() - t0) / 1000).toFixed(1), 's; boot:', await page.evaluate('document.getElementById("boot") ? document.getElementById("bootLine").textContent : "(gone)"'));
await new Promise(r => setTimeout(r, 800));
const save = (name, dataUrl) => fs.writeFileSync(path.join(outDir, name + '.png'), Buffer.from(dataUrl.split(',')[1], 'base64'));
for (const s of steps) {
  const t = Date.now();
  try {
    if (s.eval) { const r = await page.evaluate(s.eval); if (r !== undefined && r !== null) console.log('  eval ->', typeof r === 'string' ? r : JSON.stringify(r)); }
    if (s.sim) await page.evaluate((sec) => window.__arcadia.simulate(sec), s.sim);
    if (s.tap) { const p = await page.evaluate(s.tap); if (p) { if (TOUCH === '1') await page.touchscreen.tap(p[0], p[1]); else await page.mouse.click(p[0], p[1]); console.log('  tap at', Math.round(p[0]), Math.round(p[1]), s.then ? '-> ' + await page.evaluate(s.then) : ''); } else console.log('  tap: nothing to tap'); }
    if (s.shot) { const url = await page.evaluate(() => window.__arcadia.capture()); save(s.shot, url); console.log('  frame', s.shot, ((Date.now() - t) / 1000).toFixed(1) + 's'); }
    if (s.page) {      // the page as a person sees it: headless Chrome leaves a WebGPU canvas out of screenshots, so the frame is laid under the HUD as an image
      await page.evaluate(async () => { const E = window.__arcadia; await E.capture(); const url = await E.capture(); let im = document.getElementById('__frame'); if (!im) { im = document.createElement('img'); im.id = '__frame'; im.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;z-index:0'; E.canvas.after(im); } im.src = url; await im.decode(); E.canvas.style.visibility = 'hidden'; });
      await page.screenshot({ path: path.join(outDir, s.page + '.png') });
      await page.evaluate(() => { document.getElementById('__frame')?.remove(); window.__arcadia.canvas.style.visibility = ''; });
      console.log('  page', s.page, ((Date.now() - t) / 1000).toFixed(1) + 's');
    }
  } catch (e) { console.log('  STEP FAILED', JSON.stringify(s).slice(0, 120), String(e).slice(0, 400)); }
}
console.log(log.length ? 'LOG (' + log.length + '):\n' + [...new Set(log)].slice(0, 40).join('\n') : 'no errors or warnings logged');
await browser.close(); srv.close();

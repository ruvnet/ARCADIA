// How long a frame takes, with the real loop running: for each world, in play, at each quality tier and each resolution asked for.
// On this machine every renderer is a software one (SwiftShader), so these are the figures for a computer with no graphics card.
//   node bench.mjs <outDir> [phone]      env: ROOT, Q ('&gl' for WebGL 2), WORLDS=yard,alley  TIERS=low,medium  DPRS=1,0.5  SECONDS=4  EDIT=1 (measure the editor too)
import puppeteer from 'puppeteer-core';
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
const ROOT = process.env.ROOT || decodeURIComponent(new URL('../..', import.meta.url).pathname).replace(/\/$/, ''), PORT = 9600 + Math.floor(Math.random() * 90), OUT = process.argv[2] || '/tmp/arcadia-bench', PHONE = process.argv[3] === 'phone';
const WORLDS = (process.env.WORLDS || 'yard,alley').split(','), TIERS = (process.env.TIERS || 'low').split(','), DPRS = (process.env.DPRS || '1,0.5').split(',').map(Number), SECONDS = +(process.env.SECONDS || 14), Q = process.env.Q || '';
const TYPES = { '.html': 'text/html', '.css': 'text/css', '.svg': 'image/svg+xml', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.jpg': 'image/jpeg', '.png': 'image/png', '.wasm': 'application/wasm', '.txt': 'text/plain' };
const srv = http.createServer((req, res) => { const p = path.normalize(path.join(ROOT, decodeURIComponent(req.url.split('?')[0]))); if (!p.startsWith(ROOT) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(404); res.end('nf'); return; } res.writeHead(200, { 'Content-Type': TYPES[path.extname(p)] || 'application/octet-stream' }); fs.createReadStream(p).pipe(res); }).listen(PORT);
fs.mkdirSync(OUT, { recursive: true });
const [W, H, DPR] = PHONE ? [390, 844, 2] : [1280, 800, 1];
const browser = await puppeteer.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', headless: true, protocolTimeout: 900000, args: ['--no-sandbox', '--enable-unsafe-webgpu', '--use-webgpu-adapter=swiftshader', '--enable-features=Vulkan', '--ignore-gpu-blocklist', `--window-size=${W},${H}`] });
const page = await browser.newPage(); await page.setViewport({ width: W, height: H, deviceScaleFactor: DPR, hasTouch: PHONE, isMobile: PHONE });
const log = []; page.on('console', (m) => { if (m.type() === 'error') log.push(`[${m.type()}] ${m.text().slice(0, 300)}`); }); page.on('pageerror', (e) => log.push('[pageerror] ' + String(e?.stack || e).slice(0, 400)));
await page.evaluateOnNewDocument(() => { try { localStorage.clear(); } catch {} });
const ev = (fn, ...a) => page.evaluate(fn, ...a), wait = (ms) => new Promise((r) => setTimeout(r, ms));
const t0 = Date.now();
await page.goto(`http://127.0.0.1:${PORT}/studio.html?still&welcome=0&q=${TIERS[0]}${process.env.EXTRA || ''}${Q}`);
await page.waitForFunction('document.body.classList.contains("live") || document.getElementById("boot")?.classList.contains("failed")', { timeout: 300000 });
const what = await ev(() => { const E = window.__arcadia; return { backend: E.backend, tier: E.tier, low: E.LOW, cap: E.quality.cap }; });
console.log(`${PHONE ? 'phone 390x844 @2' : 'desktop 1280x800 @1'}; ${what.backend}; started at tier ${what.tier}, treated as a phone: ${what.low}; up in ${((Date.now() - t0) / 1000).toFixed(0)} s`);
// A frame's true cost: one step and one picture made by hand, then waited for until the renderer has really finished it (a software
// renderer falls behind without a word: the page's own clock goes on ticking while frames pile up). js: the page's share of it.
const measure = (frames, budget) => ev(async (frames, budget) => {
  const E = window.__arcadia, B = E.three.renderer.backend, done = async () => { if (B.device) return B.device.queue.onSubmittedWorkDone();
    // WebGL 2: a fence after everything asked for so far, looked at until it has been passed (gl.finish() comes back at once here)
    const gl = B.gl, s = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); gl.flush();
    for (;;) { const r = gl.clientWaitSync(s, 0, 0); if (r !== gl.TIMEOUT_EXPIRED) break; await new Promise((go) => setTimeout(go, 1)); } gl.deleteSync(s); };
  E.advance(1 / 60); await done(); const all = [], js = [], t00 = performance.now();
  for (let i = 0; i < frames && performance.now() - t00 < budget * 1000; i++) { const t0 = performance.now(); E.advance(1 / 60); const t1 = performance.now(); await done(); all.push(performance.now() - t0); js.push(t1 - t0); }
  const mean = (a) => a.reduce((x, y) => x + y, 0) / Math.max(1, a.length), R = E.three.renderer.info.render;
  return { n: all.length, mean: mean(all), js: mean(js), worst: Math.max(...all), calls: R.drawCalls, tris: R.triangles };
}, frames, budget);
const rows = [];
for (const id of WORLDS) {
  const ready = await ev(async (id) => { const st = window.__studio; st.setPlay(false); st.startFrom(id); await new Promise((r) => setTimeout(r, 800)); for (let i = 0; i < 1200 && st.scene.waiting().length; i++) await new Promise((r) => setTimeout(r, 100)); return st.scene.waiting().length === 0; }, id);
  if (!ready) { console.log(id, 'did not arrive'); continue; }
  for (const mode of (process.env.EDIT ? ['edit', 'play'] : ['play'])) {
    await ev(async (on) => { const st = window.__studio; st.setPlay(on); for (let i = 0; i < 300 && (st.scene.mode === 'play') !== on; i++) await new Promise((r) => setTimeout(r, 100)); }, mode === 'play'); await wait(400);
    for (const tier of TIERS) {
      const got = await ev((tier) => { const E = window.__arcadia; E.tier = tier; return E.tier; }, tier); await wait(200);
      for (const dpr of DPRS) {
        const px = await ev(async (dpr) => { const E = window.__arcadia, g = E.quality; g.cap = g.min = g.max = g.ceiling = g.hold = dpr; E.advance(1 / 60); return [E.canvas.width, E.canvas.height]; }, dpr);
        const m = await measure(+(process.env.FRAMES || 8), SECONDS);
        const row = { world: id, mode, tier: got, dpr, px: px.join('x'), ms: +m.mean.toFixed(1), js: +m.js.toFixed(1), worst: +m.worst.toFixed(0), fps: +(1000 / m.mean).toFixed(1), frames: m.n, calls: m.calls, ktris: Math.round(m.tris / 1000) };
        rows.push(row); console.log(JSON.stringify(row));
      }
    }
  }
}
await ev(() => window.__studio.setPlay(false));
fs.writeFileSync(path.join(OUT, `bench_${PHONE ? 'phone' : 'desktop'}_${what.backend}.json`), JSON.stringify({ what, rows }, null, 1));
console.log(log.length ? [...new Set(log)].slice(0, 6).join('\n') : 'no errors logged');
await browser.close(); srv.close();

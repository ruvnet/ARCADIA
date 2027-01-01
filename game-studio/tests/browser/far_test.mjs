// "Far and many" seen in a browser: worlds from the players' own views, with a technique on and off, and how much the two pictures differ.
//   ROOT=<a frozen copy> node far_test.mjs <outDir> <spec.json>
// The spec says what to look at, so that one waiting place in the queue can be given its work late:
//   { "pages": [{ "q": "high", "gl": false, "size": [640, 400], "phone": false, "off": "", "steps": [
//       { "world": "yard", "play": true, "run": 60, "sides": [0, 1, 2, 3], "cams": [{ "eye": [], "target": [], "fov": 50 }], "compare": "instances", "frames": 6, "name": "yard" },
//       { "eval": "source of an async function body; what it returns is printed", "name": "x" }] }] }
// Every compared view is drawn three times: off, on, off again. What the two pictures with it off differ by is the noise to measure against.
import { launch } from './warm.mjs';
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
const ROOT = process.env.ROOT, OUT = process.argv[2] || '/tmp/arcadia-far/out', SPEC = JSON.parse(fs.readFileSync(process.argv[3], 'utf8')), PORT = 9700 + Math.floor(Math.random() * 90), T0 = Date.now(), LIMIT = +(process.env.LIMIT || 225) * 1000;
const TYPES = { '.html': 'text/html', '.css': 'text/css', '.svg': 'image/svg+xml', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.jpg': 'image/jpeg', '.png': 'image/png', '.wasm': 'application/wasm', '.txt': 'text/plain' };
const srv = http.createServer((req, res) => { const p = path.normalize(path.join(ROOT, decodeURIComponent(req.url.split('?')[0]))); if (!p.startsWith(ROOT) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(req.url.includes('favicon') ? 204 : 404); res.end(); return; } res.writeHead(200, { 'Content-Type': TYPES[path.extname(p)] || 'application/octet-stream' }); fs.createReadStream(p).pipe(res); }).listen(PORT);
fs.mkdirSync(OUT, { recursive: true }); const left = () => LIMIT - (Date.now() - T0), sec = () => ((Date.now() - T0) / 1000).toFixed(0).padStart(3) + 's';
const browser = await launch({ protocolTimeout: 400000, args: ['--window-size=1300,900'] });
let bad = 0; const say = (...a) => console.log(sec(), ...a);
const put = (name, url) => fs.writeFileSync(path.join(OUT, name), Buffer.from(url.split(',')[1], 'base64'));
for (const [n, P] of SPEC.pages.entries()) {
  if (left() < 25000) { say('no time left for page', n); break; } const [w, h] = P.size || [640, 400], ctx = await browser.createBrowserContext(), page = await ctx.newPage(), log = [];
  await page.setViewport({ width: w, height: h, deviceScaleFactor: P.dpr || 1, hasTouch: !!P.phone, isMobile: !!P.phone }); page.on('pageerror', (e) => log.push('[page] ' + String(e?.stack || e).slice(0, 700))); page.on('console', (m) => { if (/^(error|warn)/.test(m.type())) log.push(`[${m.type()}] ${m.text().slice(0, 900)}`); });
  await page.evaluateOnNewDocument(() => { try { localStorage.clear(); } catch { /* a page without a store */ } });
  await page.goto(`http://127.0.0.1:${PORT}/studio.html?still&soft=0&welcome=0&q=${P.q || 'high'}${P.gl ? '&gl' : ''}${P.off ? '&off=' + P.off : ''}${P.extra || ''}`); await page.waitForFunction('document.body.classList.contains("live")', { timeout: 200000 });
  await page.evaluate(() => {
    const E = window.__arcadia, S = window.__studio, wait = (ms) => new Promise((go) => setTimeout(go, ms));
    const F = window.__far = { wait, was: null };
    F.load = async (id, play) => { S.setPlay?.(false); if (F.was !== id) S.startFrom(id); F.was = id; const here = async () => { const t = performance.now(); let calm = 0; while (performance.now() - t < 90000 && calm < 4) { await wait(60); calm = !E.assets.held.arriving && !E.people.coming() && !S.scene.waiting().length && E.entities.every((e) => e.parts || e.mesh || e.def?.collider == null) ? calm + 1 : 0; } }; await here(); if (play) { S.setPlay(true); for (let i = 0; i < 200 && S.scene.mode !== 'play'; i++) await wait(50); await here(); } if (E.lod) { await E.capture(2); const t = performance.now(); while (E.lod.stats.making && performance.now() - t < 60000) { await wait(200); await E.capture(1); } } };
    // the camera held where the game's own has got to, looking the way it does, or turned from there by so many quarters
    F.look = (q) => { const c = E.cam, cp = Math.cos(c.pitch), y = c.yaw + q * Math.PI / 2, t = [c.tx, c.ty, c.tz]; E.fixedCam = { eye: [t[0] + Math.sin(y) * cp * c.dist, t[1] + Math.sin(c.pitch) * c.dist, t[2] + Math.cos(y) * cp * c.dist], target: t, fov: c.fov * 180 / Math.PI }; };
    F.shot = async (frames) => { const p = E.three.pipe.parts?.traa; await E.capture(1); if (p) p._jitterIndex = 0; const t = performance.now(), url = await E.capture(frames); return { url, ms: (performance.now() - t) / frames }; };
    F.pix = async (url) => { const im = new Image(); im.src = url; await im.decode(); const c = document.createElement('canvas'); c.width = im.width; c.height = im.height; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(im, 0, 0); return g.getImageData(0, 0, c.width, c.height); };
    F.differ = async (a, b) => { const A = await F.pix(a), B = await F.pix(b), c = document.createElement('canvas'); c.width = A.width; c.height = A.height; const g = c.getContext('2d'), D = g.createImageData(A.width, A.height); let sum = 0, top = 0, many = 0; for (let i = 0; i < A.data.length; i += 4) { let m = 0; for (let k = 0; k < 3; k++) { const d = Math.abs(A.data[i + k] - B.data[i + k]); sum += d; if (d > m) m = d; D.data[i + k] = Math.min(255, d * 8); } D.data[i + 3] = 255; if (m > top) top = m; if (m > 12) many++; } g.putImageData(D, 0, 0); return { mean: +(sum / (A.data.length / 4 * 3)).toFixed(3), top, many: +(many / (A.data.length / 4) * 100).toFixed(2), url: c.toDataURL('image/png') }; };
  });
  const s = await page.evaluate(() => ({ api: window.__arcadia.backend, tier: window.__arcadia.tier, failed: window.__arcadia.failed || null })); say(`page ${n}: ${s.api} ${s.tier}`, s.failed || '');
  for (const st of P.steps) {
    if (left() < 12000) { say('no time left for', st.name || st.world); break; }
    try {
      if (st.eval) { say(st.name || 'eval', JSON.stringify(await page.evaluate(`(async () => { const E = window.__arcadia, S = window.__studio, F = window.__far; ${st.eval} })()`))); continue; }
      const name = st.name || st.world; if (st.world) await page.evaluate((id, play) => window.__far.load(id, play), st.world, st.play !== false);
      if (st.run) await page.evaluate((k) => { const E = window.__arcadia; E.blind = true; for (let i = 0; i < k; i++) E.advance(1 / 60); E.blind = false; }, st.run);
      const views = [...(st.sides || []).map((q) => ({ q })), ...(st.cams || []).map((cam) => ({ cam }))]; let i = 0;
      for (const v of views) {
        if (left() < 10000) { say('no time left for a view of', name); break; }
        await page.evaluate((v) => { if (v.cam === 'stay') return; if (v.cam === null) window.__arcadia.fixedCam = null; else if (v.cam) window.__arcadia.fixedCam = v.cam; else window.__far.look(v.q); }, v); const f = st.frames || 6, tag = `${name}_${i++}`;
        if (st.compare) {
          const r = await page.evaluate(async (ids, f) => { const E = window.__arcadia, F = window.__far, set = (on) => { for (const id of ids.split(',')) E.tech.set(id, on); }; const info = () => { const r = E.three.renderer.info; return { draws: r.render.drawCalls, tris: r.render.triangles }; };
            set(false); await E.capture(2); const a = await F.shot(f), ia = info(); set(true); await E.capture(3); const b = await F.shot(f), ib = info(); set(false); await E.capture(2); const c = await F.shot(f); set(true); const d = await F.differ(a.url, b.url), z = await F.differ(a.url, c.url); return { off: a.url, on: b.url, diff: d.url, mean: d.mean, top: d.top, many: d.many, noise: z.mean, noiseTop: z.top, ms: [Math.round(a.ms), Math.round(b.ms)], draws: [ia, ib], crowd: E.crowd?.stats, lod: E.lod?.stats }; }, st.compare, f);
          put(tag + '_off.png', r.off); put(tag + '_on.png', r.on); if (r.mean > 0.02) put(tag + '_diff.png', r.diff); const fine = r.mean <= (st.most ?? 0.6) + r.noise; if (!fine) bad++; const { off, on, diff, ...rest } = r; say(fine ? 'ok  ' : 'FAIL', tag, JSON.stringify(rest));
        } else { const r = await page.evaluate((f) => window.__far.shot(f), f); put(tag + '.png', r.url); say('drawn', tag, Math.round(r.ms) + ' ms a frame', JSON.stringify(await page.evaluate(() => ({ crowd: window.__arcadia.crowd?.stats, lod: window.__arcadia.lod?.stats, stream: window.__arcadia.stream?.stats })))); }
      }
      if (!(st.cams || []).includes('stay')) await page.evaluate(() => { window.__arcadia.fixedCam = null; });
    } catch (e) { bad++; say('FAIL', st.name || st.world, String(e?.stack || e).slice(0, 600)); }
  }
  if (log.length) { say(`page ${n} complained ${log.length} times`); const seen = new Set(); for (const l of log) { const k = l.slice(0, 160); if (seen.has(k)) continue; seen.add(k); console.log('     ', l); if (seen.size > 11) break; } if (log.some((l) => /^\[(page|error)/.test(l))) bad++; }
  await ctx.close();
}
say(bad ? `${bad} things are wrong` : 'nothing is wrong'); await browser.close(); srv.close(); process.exit(bad ? 1 : 0);

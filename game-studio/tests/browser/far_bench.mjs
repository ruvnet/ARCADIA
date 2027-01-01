// What "Far and many" buys, by the clock: each of its switches off and on, in play, from the player's own view and from three turned from it.
//   ROOT=<a frozen copy> [CARD=1] [WORLDS=circuit,depot,yard] [TIER=high] [SIZE=1920x1080] [GL=1] [SETS=none,instances,all] [DRIVE=60] node far_bench.mjs <outDir>
// Every row: draws and thousands of triangles a frame, the page's own work (ms: how long the frame's callback ran, the middle of many)
// and the card's (ms, by its own clock: only with WebGPU on a real card, viewer/probe.js). DRIVE: so many seconds down the long road,
// the loop running as it does for a player: the longest frame, how many took over 20 ms, and the memory at the start and at the end.
import { launch, CARD } from './warm.mjs';
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
const ROOT = process.env.ROOT, OUT = process.argv[2] || '/tmp/arcadia-far/bench', PORT = 9800 + Math.floor(Math.random() * 90), TIER = process.env.TIER || 'high', [W, H] = (process.env.SIZE || '1920x1080').split('x').map(Number), GL = !!process.env.GL, SETS = (process.env.SETS || 'none,all').split(','), IDS = (process.env.IDS || 'instances,lod,streaming').split(','), N = +(process.env.N || 40), T0 = Date.now(), LIMIT = +(process.env.LIMIT || 225) * 1000;
const TYPES = { '.html': 'text/html', '.css': 'text/css', '.svg': 'image/svg+xml', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.jpg': 'image/jpeg', '.png': 'image/png', '.wasm': 'application/wasm', '.txt': 'text/plain' };
const srv = http.createServer((req, res) => { const p = path.normalize(path.join(ROOT, decodeURIComponent(req.url.split('?')[0]))); if (!p.startsWith(ROOT) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(req.url.includes('favicon') ? 204 : 404); res.end(); return; } res.writeHead(200, { 'Content-Type': TYPES[path.extname(p)] || 'application/octet-stream' }); fs.createReadStream(p).pipe(res); }).listen(PORT);
fs.mkdirSync(OUT, { recursive: true }); const left = () => LIMIT - (Date.now() - T0);
const browser = await launch({ protocolTimeout: 400000, args: [`--window-size=${W},${H}`, '--enable-precise-memory-info'] }), page = await browser.newPage(), log = []; await page.setViewport({ width: W, height: H, deviceScaleFactor: 1 });
page.on('pageerror', (e) => log.push('[page] ' + String(e?.stack || e).slice(0, 500))); page.on('console', (m) => { if (m.type() === 'error') log.push('[error] ' + m.text().slice(0, 400)); });
await page.evaluateOnNewDocument(fs.readFileSync(new URL('./probe.js', import.meta.url), 'utf8')); await page.evaluateOnNewDocument(() => { try { localStorage.clear(); } catch { /* a page without a store */ } });
await page.goto(`http://127.0.0.1:${PORT}/studio.html?soft=0&welcome=0&q=${TIER}${GL ? '&gl' : ''}${process.env.EXTRA || ''}`); await page.waitForFunction('document.body.classList.contains("live")', { timeout: 200000 });
await page.evaluate(() => {
  const E = window.__arcadia, S = window.__studio, wait = (ms) => new Promise((go) => setTimeout(go, ms)), F = window.__far = { wait };
  // the same sharpness throughout: the governor may not trade pixels for time while we measure
  { const g = E.quality; g.cap = g.min = g.max = g.ceiling = g.hold = 1; }
  F.here = async () => { const t = performance.now(); let calm = 0; while (performance.now() - t < 90000 && calm < 5) { await wait(60); calm = !E.assets.held.arriving && !E.people.coming() && !S.scene.waiting().length && E.entities.every((e) => e.parts || e.mesh || e.def?.collider == null) ? calm + 1 : 0; } };
  F.load = async (id) => { S.setPlay(false); E.fixedCam = null; S.startFrom(id); await F.here(); S.setPlay(true); for (let i = 0; i < 200 && S.scene.mode !== 'play'; i++) await wait(50); await F.here(); await wait(700); for (let i = 0; i < 300 && E.lod?.stats.making; i++) await wait(200); F.yaw = E.cam.yaw; };
  F.look = (q) => { const c = E.cam, cp = Math.cos(c.pitch), y = F.yaw + q * Math.PI / 2, t = [c.tx, c.ty, c.tz]; E.fixedCam = { eye: [t[0] + Math.sin(y) * cp * c.dist, t[1] + Math.sin(c.pitch) * c.dist, t[2] + Math.cos(y) * cp * c.dist], target: t, fov: c.fov * 180 / Math.PI }; };
  // (without a probe: WebGL 2, or a card without a clock)
  F.old = async (n) => { const all = []; let draws = 0, tris = 0; for (let i = 0; i < n; i++) { await new Promise((go) => requestAnimationFrame(() => { const t = performance.now(); queueMicrotask(() => {}); setTimeout(() => { go(); }, 0); all.push(-t); })); } void draws; void tris; return all.length; };
});
const what = await page.evaluate(() => ({ api: window.__arcadia.backend, tier: window.__arcadia.tier, size: [window.__arcadia.canvas.width, window.__arcadia.canvas.height] })); console.log(JSON.stringify(what), CARD ? 'on the card' : 'in software');
const rows = [], per = (v, n = 1) => (v == null ? '-' : v.toFixed(n));
for (const id of (process.env.WORLDS || 'circuit,depot,yard').split(',').filter(Boolean)) {
  if (left() < 30000) { console.log('no time left for', id); break; } await page.evaluate((id) => window.__far.load(id), id);
  for (const side of (process.env.SIDES || '0,1,2,3').split(',').map(Number)) { await page.evaluate((q) => window.__far.look(q), side); const line = [];
    for (const set of SETS) {
      if (left() < 9000) break; const r = await page.evaluate(async (ids, set, n) => { const E = window.__arcadia, F = window.__far; for (const id of ids) if (E.tech.list?.()?.some?.((t) => t.id === id) ?? true) E.tech.set(id, set === 'all' || set.split('+').includes(id)); await F.wait(450); const P = window.__probe; let m = P?.dev ? await P.measure(n, 16) : null; if (!m && P) { const all = []; for (let i = 0; i < n; i++) all.push((await P.frame()).js); all.sort((a, b) => a - b); const R = E.three.renderer.info.render; m = { js: all[all.length >> 1], draws: R.drawCalls, ktris: Math.round(R.triangles / 1000) }; } return { m, crowd: E.crowd?.stats, lod: E.lod?.stats, stream: E.stream?.stats }; }, IDS, set, N);
      const row = { world: id, side, set, draws: r.m?.draws ?? r.m?.passes?.reduce((a, p) => a + p.draws, 0), ktris: r.m?.ktris ?? r.m?.passes?.reduce((a, p) => a + p.ktris, 0), js: r.m?.js, gpu: r.m?.gpu, passes: r.m?.passes, crowd: r.crowd, lod: r.lod, stream: r.stream }; rows.push(row); line.push(`${set}: ${row.draws} draws ${row.ktris}k tris page ${per(row.js, 2)} ms card ${per(row.gpu, 2)} ms`);
    }
    console.log(id.padEnd(8), 'side', side, ' ', line.join('  |  '));
  }
}
if (process.env.DRIVE && left() > 20000) {
  // down the long road with the bot's hands on the wheel (tools/bots.mjs), the page's own loop running as it does for a player
  for (const set of (process.env.DRIVES || 'all').split(',')) {
    const r = await page.evaluate(async (secs, ids, set, from) => {
      const E = window.__arcadia, S = window.__studio, F = window.__far, { carrierBot } = await import('./tools/bots.mjs'), { longroad } = await import('./games/longroad/land.js'), L = longroad(1); for (const id of ids) E.tech.set(id, set === 'all' || set.split('+').includes(id)); E.fixedCam = null; await F.load('longroad'); const C = S.scene.game.player.car, p = L.at(from, 0); C.place(p.x, p.y, p.z, p.yaw); E.cam.yaw = p.yaw + Math.PI; E.stream?.fill(); await F.wait(4000);
      const bot = carrierBot(L), im = E.input.move; let out = { move: [0, 0] }; E.input.active = true; E.input.move = () => { out = bot(S.scene.game, S.scene.game.time); return out.move; }; const mem = () => performance.memory?.usedJSHeapSize / 1048576, all = [], js = [], str = [], m0 = mem(), t0 = performance.now(), at = () => S.scene.game.at(S.scene.game.player), a0 = L.where(at()[0], at()[2]).s; let last = 0, made0 = E.stream?.stats.made; const P = window.__probe;
      await new Promise((done) => { const f = (t) => { if (last) all.push(t - last); last = t; str.push(E.stream?.stats.ms || 0); if (performance.now() - t0 > secs * 1000) done(); else requestAnimationFrame(f); }; requestAnimationFrame(f); }); void js; void P; E.input.move = im; const s = all.slice().sort((a, b) => a - b), q = (k) => +s[Math.min(s.length - 1, Math.floor(s.length * k))].toFixed(1); str.sort((a, b) => a - b);
      return { set, secs, frames: all.length, middle: q(0.5), p99: q(0.99), longest: +s.at(-1).toFixed(1), over20: all.filter((v) => v > 20).length, over34: all.filter((v) => v > 34).length, over50: all.filter((v) => v > 50).length, memory: [m0, mem()].map((v) => Math.round(v)), from: Math.round(a0), to: Math.round(L.where(at()[0], at()[2]).s), squares: (E.stream?.stats.made || 0) - made0, streamMsASecond: [+str[str.length >> 1].toFixed(1), +str.at(-1).toFixed(1)], stream: E.stream?.stats, grove: E.stream?.grove?.stats, crowd: E.crowd?.stats, lod: E.lod?.stats, score: S.scene.game.score };
    }, +process.env.DRIVE, IDS, set, +(process.env.FROM || 300)); console.log('drive', JSON.stringify(r)); rows.push({ drive: r }); }
}
if (log.length) console.log([...new Set(log)].slice(0, 8).join('\n')); fs.writeFileSync(path.join(OUT, `far_${TIER}${GL ? '_gl' : ''}.json`), JSON.stringify({ what, rows }, null, 1)); await browser.close(); srv.close(); process.exit(0);

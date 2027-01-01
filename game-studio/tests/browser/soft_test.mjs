// A computer with no graphics card: the page finds out for itself, draws with the processor at the plainest quality, with whole
// pixels while anything moves and every pixel once it is still, and the game keeps its own speed. This machine is such a computer
// (Chrome's software renderer), so nothing is asked for in the address: what is tested is what such a visitor gets.
//     node soft_test.mjs <outDir>      Headless Chrome, the real loop running (this suite is about the loop).
import puppeteer from 'puppeteer-core';
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
const ROOT = process.env.ROOT || decodeURIComponent(new URL('../..', import.meta.url).pathname).replace(/\/$/, ''), PAGE = process.env.PAGE || 'studio.html', PORT = 9500 + Math.floor(Math.random() * 90), OUT = process.argv[2] || '/tmp/arcadia-soft';
const TYPES = { '.html': 'text/html', '.css': 'text/css', '.svg': 'image/svg+xml', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.jpg': 'image/jpeg', '.png': 'image/png', '.wasm': 'application/wasm', '.txt': 'text/plain' };
const srv = http.createServer((req, res) => { const p = path.normalize(path.join(ROOT, decodeURIComponent(req.url.split('?')[0]))); if (!p.startsWith(ROOT) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(404); res.end('nf'); return; } res.writeHead(200, { 'Content-Type': TYPES[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); fs.createReadStream(p).pipe(res); }).listen(PORT);
fs.mkdirSync(OUT, { recursive: true });
const [W, H] = [1280, 800];
const browser = await puppeteer.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', headless: true, protocolTimeout: 900000, args: ['--no-sandbox', '--enable-unsafe-webgpu', '--use-webgpu-adapter=swiftshader', '--enable-features=Vulkan', '--ignore-gpu-blocklist', `--window-size=${W},${H}`] });
let pass = 0, fail = 0; const ok = (name, cond, detail = '') => { if (cond) { pass++; console.log('  ok  ', name, detail); } else { fail++; console.log('  FAIL', name, detail); } };
const wait = (ms) => new Promise((r) => setTimeout(r, ms)), log = [];
async function open(query, size = [W, H]) {
  const page = await browser.newPage(); await page.setViewport({ width: size[0], height: size[1], deviceScaleFactor: 1 });
  page.on('console', (m) => { if (m.type() === 'error' || /^warn/.test(m.type())) log.push(`[${m.type()}] ${m.text().slice(0, 500)}`); }); page.on('pageerror', (e) => log.push('[pageerror] ' + String(e?.stack || e).slice(0, 700)));
  page.on('response', (r) => { if (r.status() >= 400) log.push(`[${r.status()}] ${r.url().slice(0, 160)}`); });
  const asked = []; page.on('request', (r) => asked.push(r.url().replace(/^https?:\/\/[^/]+\//, '').split('?')[0]));
  await page.evaluateOnNewDocument(() => { try { localStorage.clear(); } catch { /* no storage */ } });
  await page.goto(`http://127.0.0.1:${PORT}/${PAGE}?welcome=0${query}`, { waitUntil: 'domcontentloaded' });
  // what the loading screen says it is drawing with (it is gone a second after the page is up)
  let foot = ''; for (let i = 0; i < 2400; i++) { const now = await page.evaluate(() => [document.getElementById('bootWith')?.textContent || '', document.body.classList.contains('live') || !!document.getElementById('boot')?.classList.contains('failed')]).catch(() => ['', false]); if (now[0]) foot = now[0]; if (now[1]) break; await wait(100); }
  await page.waitForFunction('document.body.classList.contains("live") || document.getElementById("boot")?.classList.contains("failed")', { timeout: 240000 });
  return { page, asked, foot, ev: (fn, ...a) => page.evaluate(fn, ...a) };
}
const sizeOf = (ev) => ev(() => { const E = window.__arcadia, g = E.quality, c = E.canvas; return { n: g.n, n0: g.n0, fine: g.fine, still: g.still, most: g.most, cost: Math.round(g.cost), css: [c.clientWidth, c.clientHeight], buf: [c.width, c.height], rendering: c.style.imageRendering }; });
const coarse = (s) => s.buf[0] === Math.floor(s.css[0] / s.n) && s.buf[1] === Math.floor(s.css[1] / s.n), sharp = (s) => s.buf[0] === Math.floor(s.css[0] / Math.min(s.fine, s.n)) && s.buf[1] === Math.floor(s.css[1] / Math.min(s.fine, s.n));
// the picture as numbers: how bright on average, and how much it varies (a blank or a flat picture fails)
const seen = (ev) => ev(async () => { const E = window.__arcadia, url = await E.capture(), im = new Image(); im.src = url; await im.decode(); const c = document.createElement('canvas'); c.width = 64; c.height = 40; const x = c.getContext('2d'); x.drawImage(im, 0, 0, 64, 40);
  const d = x.getImageData(0, 0, 64, 40).data; let s = 0, s2 = 0, n = 0; for (let i = 0; i < d.length; i += 4) { const l = 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]; s += l; s2 += l * l; n++; } const mean = s / n; return { mean: +mean.toFixed(1), sd: +Math.sqrt(Math.max(0, s2 / n - mean * mean)).toFixed(1), w: im.width, h: im.height }; });

// what is on the screen itself, as a visitor has it (not what the engine draws when asked): the middle of the view, as brightness
const onScreen = async (page) => { const b64 = await page.screenshot({ clip: { x: W / 2 - 120, y: H / 2 - 100, width: 240, height: 200 }, encoding: 'base64' });
  return page.evaluate(async (b64) => { const im = new Image(); im.src = 'data:image/png;base64,' + b64; await im.decode(); const c = document.createElement('canvas'); c.width = 48; c.height = 40; const x = c.getContext('2d'); x.drawImage(im, 0, 0, 48, 40); const d = x.getImageData(0, 0, 48, 40).data; let s = 0; for (let i = 0; i < d.length; i += 4) s += 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]; return +(s / (d.length / 4)).toFixed(1); }, b64); };
const watch = async (page, times, gap) => { const seen = []; for (let i = 0; i < times; i++) { seen.push(await onScreen(page)); await wait(gap); } return seen; };

// --- 1. nothing asked for: the page finds out for itself
const t0 = Date.now(), A = await open(''), { page, ev } = A, up = (Date.now() - t0) / 1000;
const s0 = await ev(() => { const E = window.__arcadia, r = E.three.renderer; return { soft: E.SOFT, backend: E.backend, tier: E.tier, by: E.drawnBy, shadows: r.shadowMap.enabled, low: E.LOW }; });
ok('with nothing asked for, the page finds that a processor is drawing', s0.soft === true && typeof s0.by === 'string', JSON.stringify(s0.by) + `; up in ${up.toFixed(1)} s`);
ok('so it draws with WebGL 2, at the plainest quality, with no shadows', s0.backend === 'webgl2' && s0.tier === 'minimal' && s0.shadows === false, `${s0.backend}, ${s0.tier}, shadows ${s0.shadows}`);
ok('the loading screen said what it was drawing with', /WebGL 2/i.test(A.foot) && /no graphics card/i.test(A.foot), JSON.stringify(A.foot));

// --- 2. a still picture sharpens; a moving one is drawn coarse, in whole pixels
await wait(2600); const still = await sizeOf(ev);
ok('with nothing happening the picture is drawn with every pixel', still.still === true && sharp(still) && still.buf[0] > still.css[0] * 0.45, JSON.stringify(still));
const picStill = await seen(ev); await page.screenshot({ path: path.join(OUT, '1_still.png') });
ok('and it is a picture: neither dark nor flat', picStill.mean > 25 && picStill.mean < 235 && picStill.sd > 10, JSON.stringify(picStill));
await page.mouse.move(W / 2, H / 2); await page.mouse.down(); for (let i = 1; i <= 6; i++) { await page.mouse.move(W / 2 + i * 14, H / 2 + i * 3); await wait(90); }
const moving = await sizeOf(ev); await page.screenshot({ path: path.join(OUT, '2_turning.png') });
const turning = []; for (let i = 7; i <= 12; i++) { await page.mouse.move(W / 2 + i * 14, H / 2 + i * 3); turning.push(await onScreen(page)); } await page.mouse.up();
const settling = await watch(page, 9, 120);
ok('while the view is turned it is drawn coarse: every pixel n by n of the screen, with hard edges', moving.still === false && moving.n >= 2 && coarse(moving) && moving.rendering === 'pixelated', JSON.stringify(moving));
ok('the coarse picture is within what a processor can fill', moving.buf[0] * moving.buf[1] <= 260000 && moving.buf[0] * moving.buf[1] >= 30000, `${moving.buf[0]} by ${moving.buf[1]} = ${moving.buf[0] * moving.buf[1]} pixels`);
ok('the screen is never blank while the picture changes size, coarse or sharp', [...turning, ...settling].every((l) => l > 25), `while turning ${turning.join(' ')}; while it sharpens ${settling.join(' ')}`);
await wait(1200); const again = await sizeOf(ev);
ok('let go, it sharpens again within a couple of seconds', again.still === true && sharp(again), JSON.stringify(again.buf));
// a press on a panel is one change, not something going on: the picture stays sharp
await ev(() => document.getElementById('bMenu').click()); await wait(700); const menu = await sizeOf(ev);
const about = await ev(() => document.getElementById('mAbout')?.textContent || '');
ok('opening a dialog leaves the picture sharp', menu.still === true && sharp(menu), JSON.stringify(menu.buf));
ok('This page says a processor is drawing, and how', /no graphics card: the processor draws it/.test(about) && /quality minimal/.test(about) && /A frame takes about \d+ ms\. Drawn \d+ by \d+ while anything moves, and with every pixel once it is still\./.test(about), about.split('\n').slice(1, 3).join(' | '));
await ev(() => document.getElementById('mClose').click()); await wait(400);

// --- 3. in play: coarse, quick enough, and the game keeps its own time
await ev(() => window.__studio.setPlay(true)); for (let i = 0; i < 100 && (await ev(() => window.__studio.scene.mode)) !== 'play'; i++) await wait(100);
await wait(2500);
const at = () => ev(() => { const st = window.__studio, G = st.scene.game, E = window.__arcadia; return { mode: st.scene.mode, pos: G ? G.at(G.player).map((v) => +v.toFixed(2)) : null, time: E.time, wall: performance.now() / 1000 }; });
const a = await at(); await page.keyboard.down('KeyW'); await wait(3000); const b = await at(); await page.keyboard.up('KeyW');
const play = await sizeOf(ev); await page.screenshot({ path: path.join(OUT, '3_play.png') });
ok('in play the picture is coarse, and the hero walks while W is held', a.mode === 'play' && play.still === false && coarse(play) && Math.hypot(b.pos[0] - a.pos[0], b.pos[2] - a.pos[2]) > 1.5, `moved ${Math.hypot(b.pos[0] - a.pos[0], b.pos[2] - a.pos[2]).toFixed(2)} m; pixel size ${play.n}`);
const pace = (b.time - a.time) / (b.wall - a.wall);
ok('the game keeps its own time however long a frame takes', pace > 0.85 && pace < 1.1, `${(pace * 100).toFixed(0)}% of the clock`);
ok('a frame in play takes under a fifth of a second here', play.cost > 0 && play.cost < 200, `${play.cost} ms at ${play.buf[0]} by ${play.buf[1]} (2 cores)`);
const picPlay = await seen(ev);
ok('the picture in play is a picture too', picPlay.mean > 25 && picPlay.mean < 235 && picPlay.sd > 10, JSON.stringify(picPlay));
await ev(() => window.__studio.setPlay(false)); await wait(600);

// --- 4. the alley: its place arrives with its colour pictures alone, and its lanterns cost no lights
await ev(async () => { const st = window.__studio, E = window.__arcadia; st.startFrom('alley'); for (let i = 0; i < 1200 && (st.scene.waiting().length || !E.sets.ready('alley')); i++) await new Promise((r) => setTimeout(r, 100)); });
await wait(2600); const alley = await ev(() => { const E = window.__arcadia; let lights = 0, meshes = 0; E.three.scene.traverse((o) => { if (o.isPointLight && o.visible && o.intensity > 0) lights++; if (o.isMesh) meshes++; }); return { lights, meshes, ready: E.sets.ready('alley') }; });
const pics = A.asked.filter((u) => /sets\/alley\/tex\//.test(u)), heavy = pics.filter((u) => /_(normal|orm)\./.test(u));      // (the baked light, lm_*.jpg, is fetched whole: it is the light)
ok('the alley arrives, with its colour pictures and none of the others', alley.ready && pics.length > 0 && heavy.length === 0, `${pics.length} pictures asked for; others: ${heavy.slice(0, 3).join(', ') || 'none'}`);
ok('its lanterns are worked out by hand: no point lights are lit', alley.lights === 0, `${alley.lights} lights, ${alley.meshes} meshes`);
const lit = await watch(page, 10, 250), picAlley = await seen(ev); await wait(1500); await page.screenshot({ path: path.join(OUT, '4_alley_still.png') });
ok('the alley is on the screen all the while, however long its sharp picture takes', lit.every((l) => l > 8), lit.join(' ') + '; ' + JSON.stringify(await sizeOf(ev)));
ok('and the alley is a picture', picAlley.mean > 12 && picAlley.mean < 235 && picAlley.sd > 8, JSON.stringify(picAlley));
await ev(() => window.__studio.setPlay(true)); for (let i = 0; i < 300 && (await ev(() => window.__studio.scene.mode)) !== 'play'; i++) await wait(100);
await wait(6000); const alleyPlay = await sizeOf(ev); await page.screenshot({ path: path.join(OUT, '5_alley_play.png') });
ok('played, the alley holds a pace too', alleyPlay.cost > 0 && alleyPlay.cost < 260, `${alleyPlay.cost} ms at ${alleyPlay.buf[0]} by ${alleyPlay.buf[1]}, pixel size ${alleyPlay.n} (it began at ${alleyPlay.n0}; coarsest allowed ${alleyPlay.most})`);
await page.close();

// --- 5. told otherwise in the address
const B = await open('&soft=0&still&q=low'); const s1 = await B.ev(() => { const E = window.__arcadia; return { soft: E.SOFT, backend: E.backend, tier: E.tier, shadows: E.three.renderer.shadowMap.enabled }; });
ok('soft=0 in the address gives the ordinary picture even here', s1.soft === false && s1.backend === 'webgpu' && s1.tier === 'low' && s1.shadows === true, JSON.stringify(s1)); await B.page.close();
const C = await open('&soft=1&still&softn=1', [390, 844]); const s2 = await C.ev(async () => { const E = window.__arcadia; E.simulate(0.05); await E.capture(); return { soft: E.SOFT, buf: [E.canvas.width, E.canvas.height], css: [E.canvas.clientWidth, E.canvas.clientHeight] }; });
ok('a pixel size can be asked for (softn=1: every pixel)', s2.soft === true && s2.buf[0] === s2.css[0] && s2.buf[1] === s2.css[1], JSON.stringify(s2)); await C.page.close();
const D = await open('&soft=1&still', [390, 844]); const s3 = await D.ev(async () => { const E = window.__arcadia; E.simulate(0.05); await E.capture(); return { n: E.quality.n, buf: [E.canvas.width, E.canvas.height], css: [E.canvas.clientWidth, E.canvas.clientHeight] }; });
ok('at a phone\u2019s size the pixels are whole there too', s3.n >= 2 && s3.buf[0] === Math.floor(s3.css[0] / s3.n) && s3.buf[0] * s3.buf[1] <= 160000, JSON.stringify(s3)); await D.page.close();

// --- 6. a phone with a card (stood in for by this machine told it has one): at rest it draws every other frame it is offered
const F = await open('&soft=0&gl&q=low', [390, 844]); await F.page.emulateMediaFeatures([{ name: 'pointer', value: 'coarse' }]).catch(() => {});
const phone = await F.ev(() => ({ low: window.__arcadia.LOW, soft: window.__arcadia.SOFT, backend: window.__arcadia.backend }));
const count = () => F.ev(() => ({ beats: window.__arcadia.quality.beats || 0, drawn: window.__arcadia.quality.drawn || 0, still: window.__arcadia.quality.still }));
await wait(1500); const r0 = await count(); await wait(5000); const r1 = await count();
const rest = (r1.drawn - r0.drawn) / Math.max(1, r1.beats - r0.beats);
ok('a phone at rest draws every other frame it is offered', phone.low && !phone.soft && r1.still === true && r1.beats - r0.beats >= 6 && rest > 0.4 && rest < 0.6, `${r1.drawn - r0.drawn} drawn of ${r1.beats - r0.beats} offered (${phone.backend})`);
await F.ev(() => window.__studio.setPlay(true)); for (let i = 0; i < 100 && (await F.ev(() => window.__studio.scene.mode)) !== 'play'; i++) await wait(100);
await wait(1500); const p0 = await count(); await wait(4000); const p1 = await count(); const busyShare = (p1.drawn - p0.drawn) / Math.max(1, p1.beats - p0.beats);
ok('and every one while a game is played', p1.still === false && p1.beats - p0.beats >= 4 && busyShare > 0.95, `${p1.drawn - p0.drawn} drawn of ${p1.beats - p0.beats} offered`); await F.page.close();

console.log(`${pass} passed, ${fail} failed`); console.log(log.length ? [...new Set(log)].slice(0, 12).join('\n') : 'no errors or warnings logged');
await browser.close(); srv.close(); process.exit(fail ? 1 : 0);

// A gamepad in play: the left stick and the d-pad move, the right stick turns the view, A is the main button, Start stops, the
// triggers drive a car; a stick at rest moves nothing, and in the editor a gamepad does nothing at all. The pad is a stand-in handed
// to the input layer (I.gamepads), in the shape browsers give.     node pad_test.mjs <outDir>      Headless Chrome, loop stopped (?still).
import puppeteer from 'puppeteer-core';
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
const ROOT = process.env.ROOT || decodeURIComponent(new URL('../..', import.meta.url).pathname).replace(/\/$/, ''), PAGE = process.env.PAGE || 'studio.html', PORT = 9300 + Math.floor(Math.random() * 90), OUT = process.argv[2] || '/tmp/arcadia-pad', PHONE = process.argv[3] === 'phone';
const TYPES = { '.html': 'text/html', '.css': 'text/css', '.svg': 'image/svg+xml', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.jpg': 'image/jpeg', '.png': 'image/png', '.wasm': 'application/wasm', '.txt': 'text/plain' };
const srv = http.createServer((req, res) => { const p = path.normalize(path.join(ROOT, decodeURIComponent(req.url.split('?')[0]))); if (!p.startsWith(ROOT) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(404); res.end('nf'); return; } res.writeHead(200, { 'Content-Type': TYPES[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); fs.createReadStream(p).pipe(res); }).listen(PORT);
fs.mkdirSync(OUT, { recursive: true });
const [W, H, DPR] = PHONE ? [390, 844, 2] : [1280, 800, 1];
const browser = await puppeteer.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', headless: true, protocolTimeout: 900000, args: ['--no-sandbox', '--enable-unsafe-webgpu', '--use-webgpu-adapter=swiftshader', '--enable-features=Vulkan', '--ignore-gpu-blocklist', `--window-size=${W},${H}`] });
const page = await browser.newPage(); await page.setViewport({ width: W, height: H, deviceScaleFactor: DPR, hasTouch: PHONE, isMobile: PHONE });
const log = []; page.on('console', (m) => { if (m.type() === 'error' || /^warn/.test(m.type())) log.push(`[${m.type()}] ${m.text().slice(0, 500)}`); }); page.on('pageerror', (e) => log.push('[pageerror] ' + String(e?.stack || e).slice(0, 700)));
page.on('response', (r) => { if (r.status() >= 400) log.push(`[${r.status()}] ${r.url().slice(0, 160)}`); });
await page.evaluateOnNewDocument(() => { try { if (!sessionStorage.getItem('__kept')) { localStorage.clear(); sessionStorage.setItem('__kept', '1'); } } catch { /* no storage */ } });
const Q = process.env.Q || '', live = () => page.waitForFunction('document.body.classList.contains("live") || document.getElementById("boot")?.classList.contains("failed")', { timeout: 200000 });
let pass = 0, fail = 0; const ok = (name, cond, detail = '') => { if (cond) { pass++; console.log('  ok  ', name, detail); } else { fail++; console.log('  FAIL', name, detail); } };
const ev = (fn, ...a) => page.evaluate(fn, ...a), wait = (ms) => new Promise((r) => setTimeout(r, ms));
const frame = (s = 0.05) => ev(async (s) => { const E = window.__arcadia; E.simulate(s); await E.capture(); }, s);
const shot = async (name) => { await ev(async () => { const E = window.__arcadia; const url = await E.capture(); let im = document.getElementById('__frame'); if (!im) { im = document.createElement('img'); im.id = '__frame'; im.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;z-index:0'; E.canvas.after(im); } im.src = url; await im.decode(); E.canvas.style.visibility = 'hidden'; }); await page.screenshot({ path: path.join(OUT, name) }); await ev(() => { document.getElementById('__frame')?.remove(); window.__arcadia.canvas.style.visibility = ''; }); };
const pad = (o = {}) => ev((o) => { const P = window.__pad ||= { connected: true, id: 'Test pad (STANDARD GAMEPAD Vendor: 0000 Product: 0000)', mapping: 'standard', axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) };
  if (o.rest) { P.axes = [0, 0, 0, 0]; P.buttons = P.buttons.map(() => ({ pressed: false, value: 0 })); }
  if (o.axes) P.axes = o.axes; for (const [n, v] of Object.entries(o.buttons || {})) P.buttons[n] = { pressed: v > 0.5, value: v };
  window.__arcadia.input.gamepads = o.none ? () => [] : () => [null, P]; }, o);
const state = () => ev(() => { const E = window.__arcadia, st = window.__studio, G = st.scene.game, I = E.input, say = document.getElementById('hudSay'), t = document.getElementById('toast');
  return { mode: st.scene.mode, pos: G ? G.at(G.player).map((v) => +v.toFixed(3)) : null, cam: { yaw: +E.cam.yaw.toFixed(4), pitch: +E.cam.pitch.toFixed(4), tx: +E.cam.tx.toFixed(3), tz: +E.cam.tz.toFixed(3) }, pad: { on: I.pad.on, x: +I.pad.x.toFixed(3), y: +I.pad.y.toFixed(3), down: [...I.pad.down] }, held: { ...I.held }, say: say.hidden ? null : say.textContent, toast: t.classList.contains('on') ? t.textContent : null, speed: G ? G.hud().speed : null, talks: G ? G.events.filter((e) => e.type === 'talk').length : 0 }; });
const far = (a, b) => Math.hypot(a[0] - b[0], a[2] - b[2]);
const build = () => ev(async () => { const st = window.__studio; st.startFrom('meadow'); await new Promise((r) => setTimeout(r, 700)); const me = st.store.list().find((e) => e.c?.player);
  const yaw = (me.rot[1] || 0) * Math.PI / 180, x = me.pos[0] + Math.sin(yaw) * 1.7, z = me.pos[2] + Math.cos(yaw) * 1.7;
  st.store.apply([{ op: 'add', entity: { kind: 'figure:villager', pos: [x, 0, z], rot: [0, me.rot[1] + 180, 0], name: 'Mira', p: { role: 'weaver', hue: 3 }, c: { talk: { says: 'Good day to you.', reach: 2.6 } } } }]); return { mira: [x, 1, z] }; });
const play = async (on) => { await ev(async (on) => { const st = window.__studio; st.setPlay(on); for (let i = 0; i < 600 && (st.scene.mode === 'play') !== on; i++) await new Promise((r) => setTimeout(r, 100)); }, on); await frame(); await frame(); };

await page.goto(`http://127.0.0.1:${PORT}/${PAGE}?still&q=low&welcome=0${Q}`); await live(); await wait(500);
const world = await build(); await frame();

// ---- in the editor a gamepad does nothing
await page.waitForFunction(() => !document.getElementById('toast').classList.contains('on'), { timeout: 20000 }).catch(() => {});      // (a fast computer gets here while "Started from ..." is still being said)
await pad({ axes: [1, -1, 1, 1], buttons: { 0: 1, 9: 1 } }); let a = await state(); await frame(0.5); let b = await state();
ok('in the editor a gamepad moves nothing and presses nothing', b.mode === 'edit' && JSON.stringify(a.cam) === JSON.stringify(b.cam) && b.pad.on === false && b.pad.down.length === 0 && b.held.a === false && b.toast === null, JSON.stringify([a.cam, b.cam, b.pad, b.toast]));
await pad({ rest: true }); await play(true);

// ---- a stick at rest is never quite at rest
a = await state(); await pad({ axes: [0.12, -0.1, 0.1, -0.12] }); await frame(1); b = await state();
ok('a stick resting a little off centre moves nobody and turns nothing', far(a.pos, b.pos) < 0.03 && a.cam.yaw === b.cam.yaw && a.cam.pitch === b.cam.pitch && b.pad.on === false, JSON.stringify([a.pos, b.pos, a.cam, b.cam]));

// ---- the left stick moves; how far it is pushed is how fast
await pad({ axes: [0, -1, 0, 0] }); await frame(1); let c = await state(); const full = far(b.pos, c.pos);
ok('the left stick pushed forward walks the player', full > 2.5 && c.pad.on === true && c.pad.y === 1, JSON.stringify([b.pos, c.pos, full, c.pad]));
ok('the first time, the player is told what the gamepad does', /^(Gamepad: the left stick moves|Controller: The left stick to walk)/.test(await ev(() => document.getElementById('toast').textContent) || ''), JSON.stringify(c.toast));      // (the words stay in the notice after it has faded, so a frame that takes longer to draw than the notice lasts does not fail this)
await pad({ axes: [0, 1, 0, 0] }); await frame(1); await pad({ rest: true }); await frame(0.3); a = await state();      // back again
await pad({ axes: [0, -0.55, 0, 0] }); await frame(1); b = await state(); const half = far(a.pos, b.pos);
ok('pushed half way, the player goes slower', half > 0.5 && half < full * 0.8, JSON.stringify([half, full]));
await pad({ axes: [0, 1, 0, 0] }); await frame(0.6); await pad({ rest: true }); await frame(0.3); a = await state();
await pad({ buttons: { 12: 1 } }); await frame(1); b = await state(); await pad({ rest: true }); await frame(0.2);
ok('the d-pad moves as well', far(a.pos, b.pos) > 2.5, JSON.stringify(far(a.pos, b.pos)));
await pad({ axes: [0, 1, 0, 0] }); await frame(1); await pad({ rest: true }); await frame(0.3);

// ---- the right stick turns the view: right is right, up is up
await frame(); a = await state(); const p0 = await ev((m) => window.__arcadia.project(m), world.mira);
await pad({ axes: [0, 0, 1, 0] }); await frame(0.25); await pad({ rest: true }); await frame(); b = await state(); const p1 = await ev((m) => window.__arcadia.project(m), world.mira);
ok('the right stick pushed right turns the view to the right: what was ahead slides to the left', a.cam.yaw !== b.cam.yaw && p0 && p1 && p1[0] < p0[0] - 20, JSON.stringify([a.cam.yaw, b.cam.yaw, p0 && Math.round(p0[0]), p1 && Math.round(p1[0])]));
await pad({ axes: [0, 0, -1, 0] }); await frame(0.25); await pad({ rest: true }); await frame(); c = await state();
ok('and pushed left turns it back', Math.abs(c.cam.yaw - a.cam.yaw) < 0.02, JSON.stringify([a.cam.yaw, c.cam.yaw]));
await pad({ axes: [0, 0, 0, -1] }); await frame(0.25); await pad({ rest: true }); await frame(); b = await state();
ok('pushed up, the view looks up (the camera comes down behind the player)', b.cam.pitch < c.cam.pitch - 0.05, JSON.stringify([c.cam.pitch, b.cam.pitch]));
await pad({ axes: [0, 0, 0, 1] }); await frame(0.25); await pad({ rest: true }); await frame();

// ---- A is the main button: a press, held while it is down
a = await state(); await pad({ buttons: { 0: 1 } }); await frame(); b = await state();
ok('A beside someone who talks is the main button: she says her line', b.say === 'Good day to you.' && b.talks === a.talks + 1 && b.held.a === true && b.pad.down.includes(0), JSON.stringify([b.say, b.talks, b.held, b.pad.down]));
await frame(0.3); c = await state(); ok('held, it is one press and not many', c.talks === b.talks, JSON.stringify(c.talks));
await pad({ buttons: { 0: 0 } }); await frame(); c = await state(); ok('let go, it is let go', c.held.a === false && c.pad.down.length === 0, JSON.stringify([c.held, c.pad.down]));
await shot('01_pad_talk.png');

// ---- unplugged in mid-stride, the player stops
await pad({ axes: [0, -1, 0, 0], buttons: { 1: 1 } }); await frame(0.3); a = await state(); await pad({ none: true }); await frame(0.1); b = await state(); await frame(0.6); c = await state();
ok('a gamepad pulled out in mid-stride stops the player and lets its buttons go', a.pad.y === 1 && a.held.b === true && b.pad.y === 0 && b.held.b === false && far(b.pos, c.pos) < 0.35, JSON.stringify([a.pad, a.held, b.pad, b.held, far(b.pos, c.pos)]));
await pad({ rest: true });

// ---- Start stops play
await pad({ buttons: { 9: 1 } }); await frame(); await wait(300); await frame(); b = await state(); await pad({ rest: true });
ok('Start stops the game', b.mode === 'edit', JSON.stringify(b.mode));

// ---- a car: the triggers are go and stop, the stick steers
const car = await ev(async () => { const st = window.__studio; if (!(await import('./games/index.js')).TEMPLATES.some((t) => t.id === 'circuit')) return false; st.startFrom('circuit'); await new Promise((r) => setTimeout(r, 900)); return true; });
if (car) {
  await play(true); await frame(0.5); a = await state();
  await pad({ buttons: { 7: 1 } }); await frame(3); b = await state();
  ok('in a car, the right trigger is the accelerator', b.speed > 15 && far(a.pos, b.pos) > 6, JSON.stringify([a.speed, b.speed, far(a.pos, b.pos)]));
  await pad({ buttons: { 7: 0.5 }, axes: [1, 0, 0, 0] }); const y0 = await ev(() => { const G = window.__studio.scene.game; return G.player.car.yaw(); }); await frame(1); const y1 = await ev(() => window.__studio.scene.game.player.car.yaw());
  ok('the left stick steers it', Math.abs(y1 - y0) > 0.08, JSON.stringify([y0, y1]));
  await pad({ rest: true }); await pad({ buttons: { 6: 1 } }); c = await state(); await frame(1.2); const d = await state();
  ok('and the left trigger slows it', d.speed < c.speed - 4, JSON.stringify([c.speed, d.speed]));
  await pad({ rest: true }); await shot('02_pad_car.png'); await play(false);
}

console.log(`${pass} passed, ${fail} failed`); console.log(log.length ? [...new Set(log)].join('\n') : 'no errors or warnings logged');
await browser.close(); srv.close(); process.exit(fail ? 1 : 0);

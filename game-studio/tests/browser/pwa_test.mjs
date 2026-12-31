// The standalone build (tools/build_web.mjs -> dist/web): that it needs nothing from anywhere else, that it installs (a manifest
// with icons, a service worker that takes control), and that once visited it opens and plays with the network gone.
//   node pwa_test.mjs [dist dir]
import puppeteer from 'puppeteer-core';
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
const ROOT = path.resolve(process.argv[2] || decodeURIComponent(new URL('../../dist/web', import.meta.url).pathname)), PORT = 9000 + Math.floor(Math.random() * 90);
const TYPES = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.jpg': 'image/jpeg', '.png': 'image/png', '.wasm': 'application/wasm', '.glb': 'model/gltf-binary', '.ktx2': 'image/ktx2', '.hdr': 'image/vnd.radiance', '.txt': 'text/plain' };
let served = 0, up = true;
const srv = http.createServer((req, res) => { if (!up) { req.socket.destroy(); return; } const p = path.normalize(path.join(ROOT, decodeURIComponent(req.url.split('?')[0]))); if (!p.startsWith(ROOT) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(404); res.end('nf'); return; } served++; res.writeHead(200, { 'Content-Type': TYPES[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-cache' }); fs.createReadStream(p).pipe(res); }).listen(PORT, '127.0.0.1');
const browser = await puppeteer.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', headless: true, protocolTimeout: 900000, args: ['--no-sandbox', '--enable-unsafe-webgpu', '--use-webgpu-adapter=swiftshader', '--enable-features=Vulkan', '--ignore-gpu-blocklist', '--window-size=1280,800'] });
const page = await browser.newPage(); await page.setViewport({ width: 1280, height: 800 });
const log = [], outside = new Map(); page.on('console', (m) => { if (m.type() === 'error' || /^warn/.test(m.type())) log.push(`[${m.type()}] ${m.text().slice(0, 300)}`); }); page.on('pageerror', (e) => log.push('[pageerror] ' + String(e?.stack || e).slice(0, 500)));
// nothing but this build's own place may be reached: whatever else is asked for is refused, and counted
await page.setRequestInterception(true); page.on('request', (r) => { const u = new URL(r.url()); if (u.hostname === '127.0.0.1' || u.protocol === 'data:' || u.protocol === 'blob:') r.continue(); else { outside.set(u.hostname, (outside.get(u.hostname) || 0) + 1); r.abort(); } });
let pass = 0, fail = 0; const ok = (name, cond, detail = '') => { if (cond) { pass++; console.log('  ok  ', name, detail); } else { fail++; console.log('  FAIL', name, detail); } };
const live = () => page.waitForFunction('document.body.classList.contains("live") || document.getElementById("boot")?.classList.contains("failed")', { timeout: 200000 }).then(() => page.evaluate(() => document.body.classList.contains('live')), () => false);
const url = `http://127.0.0.1:${PORT}/index.html?still&q=low`;

// ---- 1. it stands on its own
await page.goto(url); const first = await live(), build = JSON.parse(fs.readFileSync(path.join(ROOT, 'build.json'), 'utf8'));
ok('the build opens with every other place refused', first, `${served} files served; refused: ${[...outside].map(([h, n]) => `${h} x${n}`).join(', ') || 'nothing'}`);
ok('all it asked of elsewhere was its fonts, which it can do without', [...outside.keys()].every((h) => /fonts\.(googleapis|gstatic)\.com$/.test(h)), [...outside.keys()].join(', '));
const errs0 = log.filter((l) => !/fonts\.g|net::ERR_FAILED|ERR_BLOCKED_BY_CLIENT/.test(l)); ok('and it says nothing is wrong', errs0.length === 0, errs0.slice(0, 3).join(' | '));

// ---- 2. it installs
const man = await page.evaluate(async () => { const link = document.querySelector('link[rel="manifest"]'); if (!link) return null; const m = await (await fetch(link.href)).json(); const icons = []; for (const i of m.icons) { const b = await (await fetch(new URL(i.src, link.href))).blob(), bmp = await createImageBitmap(b); icons.push({ sizes: i.sizes, w: bmp.width, h: bmp.height, purpose: i.purpose || 'any', type: b.type }); } return { name: m.name, short: m.short_name, start: m.start_url, display: m.display, icons, theme: document.querySelector('meta[name="theme-color"]')?.content, forms: document.querySelector('meta[name="arcadia:forms"]')?.content }; });
ok('it has a manifest a browser can install from: a name, a start, standalone, icons of the sizes they claim, one maskable', !!man && man.name && man.display === 'standalone' && man.icons.length >= 3 && man.icons.every((i) => i.sizes === `${i.w}x${i.h}` && i.type === 'image/png') && man.icons.some((i) => i.sizes === '512x512' && i.purpose === 'maskable') && man.icons.some((i) => i.sizes === '192x192'), JSON.stringify(man).slice(0, 300));
const sw = await page.evaluate(async () => { const reg = await navigator.serviceWorker.ready; return { scope: reg.scope, active: !!reg.active, state: reg.active?.state }; });
await page.reload(); await live(); const kept = await page.evaluate(() => new Promise((res) => { if (!navigator.serviceWorker.controller) return res(null); navigator.serviceWorker.addEventListener('message', (ev) => { if (ev.data && ev.data.arcadia === 'kept') res(ev.data); }); navigator.serviceWorker.controller.postMessage('arcadia:kept'); setTimeout(() => res('no answer'), 4000); }));
ok('its service worker is installed and has taken the page', sw.active && !!kept && kept.build === build.build, JSON.stringify([sw.state, kept]));
ok('the page and its code were kept at the first visit', kept && kept.kept >= 120, kept ? `${kept.kept} of ${kept.all} files kept` : '');

// ---- 3. a baked set in its binary forms (GLB with Meshopt, KTX2, HDR), seen once with the network there
const alley = await page.evaluate(async () => { const S = window.__studio, E = window.__arcadia; S.startFrom('alley'); for (let i = 0; i < 900 && !(E.sets.ready('alley') && E.entities.some((e) => e.set)); i++) await new Promise((r) => setTimeout(r, 100)); const set = E.entities.find((e) => e.set)?.set; await E.capture(2); return { has: !!set, ready: E.sets.ready('alley'), forms: document.querySelector('meta[name="arcadia:forms"]')?.content, tris: E.stats?.triangles || null }; });
ok('the alley loads from its binary forms', alley.has && alley.ready && alley.forms === 'binary', JSON.stringify(alley));
const kept2 = await page.evaluate(() => new Promise((res) => { navigator.serviceWorker.addEventListener('message', (ev) => { if (ev.data && ev.data.arcadia === 'kept') res(ev.data); }); navigator.serviceWorker.controller.postMessage('arcadia:kept'); setTimeout(() => res(null), 4000); }));

// ---- 4. the network goes: the server is shut and the browser told it is offline
up = false; await new Promise((r) => srv.close(r)).catch(() => {}); srv.closeAllConnections?.(); await page.setOfflineMode(true); const before = served;
await page.reload().catch(() => {}); const off = await live();
ok('with the network gone it still opens', off && served === before, `went live: ${off}; files served since: ${served - before}`);
const play = await page.evaluate(async () => { const S = window.__studio, E = window.__arcadia; S.startFrom('alley'); for (let i = 0; i < 900 && !(E.sets.ready('alley') && E.entities.some((e) => e.set)); i++) await new Promise((r) => setTimeout(r, 100));
  S.setPlay(true); for (let i = 0; i < 300 && S.scene.mode !== 'play'; i++) await new Promise((r) => setTimeout(r, 100)); E.input.auto = [0, 1]; E.simulate(3); E.input.auto = null; await E.capture(2); const G = S.scene.game, h = G.hud(); return { ready: E.sets.ready('alley'), status: h.status, way: h.way, quest: h.quest?.text, moved: G.at(G.player) }; });
ok('and a world seen before can be opened and played', play.ready && play.status === 'playing' && play.way > 0 && play.way < 26, JSON.stringify(play).slice(0, 220));
const other = await page.evaluate(async () => { const S = window.__studio, E = window.__arcadia; S.setPlay(false); S.startFrom('sling'); await new Promise((r) => setTimeout(r, 1500)); await E.capture(2); return { things: S.store.list().length, ents: E.entities.length, models: E.entities.filter((e) => e.asset).length }; });
ok('a world never opened before opens as far as what was kept allows (its code is kept; models not yet fetched are missing until there is a network)', other.things > 40, JSON.stringify(other));
const errs = log.filter((l) => !/fonts\.g|net::ERR|Failed to load resource|ERR_INTERNET_DISCONNECTED/.test(l));
console.log(`${pass} passed, ${fail} failed; kept after the alley: ${kept2 ? kept2.kept : '?'} files`); console.log(errs.length ? [...new Set(errs)].slice(0, 10).join('\n') : 'no errors or warnings logged beyond requests that could not be made');
await browser.close(); process.exit(fail ? 1 : 0);

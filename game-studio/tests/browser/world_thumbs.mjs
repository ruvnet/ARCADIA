// A small picture of each template, for the welcome's cards: the template as it opens in the studio (or in play, where that says
// more), drawn by the engine.   node world_thumbs.mjs <outDir> [ids, comma separated]
import puppeteer from 'puppeteer-core'; import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
const ROOT = process.env.ROOT || decodeURIComponent(new URL('../..', import.meta.url).pathname).replace(/\/$/, ''), PORT = 9050 + Math.floor(Math.random() * 40), OUT = process.argv[2] || '/tmp/arcadia-world_thumbs', ONLY = process.argv[3] ? process.argv[3].split(',') : null;
const TYPES = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.jpg': 'image/jpeg', '.png': 'image/png', '.wasm': 'application/wasm', '.txt': 'text/plain', '.webp': 'image/webp' };
const srv = http.createServer((req, res) => { const p = path.normalize(path.join(ROOT, decodeURIComponent(req.url.split('?')[0]))); if (!p.startsWith(ROOT) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(404); res.end('nf'); return; } res.writeHead(200, { 'Content-Type': TYPES[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); fs.createReadStream(p).pipe(res); }).listen(PORT, '127.0.0.1');
fs.mkdirSync(OUT, { recursive: true });
// how each is looked at: a camera about a point (tx, ty, tz, dist, pitch, yaw in radians), or play: seconds into the game; fixed: from there, whatever the game's camera does
const VIEW = { overlook: { play: 1.0 }, yard: { cam: { tx: 0, ty: 1, tz: -3, dist: 26, pitch: 0.42, yaw: 0.6 } }, dash: { play: 1.2, fixed: { eye: [35.5, 6.9, 24.5], target: [39.5, 4.5, 6], fov: 42 } }, circuit: { play: 0.3, fixed: { eye: [-7.6, 1.7, 9.6], target: [2.6, 1.5, -6], fov: 40 } }, teahouse: { play: 0.4 }, strait: { play: 2.2 }, rings: { play: 2.5 }, workshop: { cam: { tx: 0, ty: 1.2, tz: 0, dist: 15, pitch: 0.32, yaw: 0.5 } },
  sling: { play: 1.6 }, alley: { play: 0.6, q: 'medium' }, meadow: { cam: { tx: 0, ty: 1.1, tz: 2.4, dist: 8.5, pitch: 0.13, yaw: 0.55 } }, slab: { cam: { tx: 0, ty: 1, tz: 0, dist: 24, pitch: 0.42, yaw: 0.6 } },
  arena: { play: 1.4 }, settle: { cam: { tx: 0, ty: 2.5, tz: 0, dist: 43, pitch: 0.4, yaw: 3.72 }, add: [['hamlet:house', -15, 12, 110], ['hamlet:house', -17, -7, 70], ['hamlet:teahouse', 9, -13, -20], ['hamlet:field', 20, 12, 0], ['hamlet:field', 21, -3, 0], ['hamlet:house', -4, -19, 10]] },
  depot: { cam: { tx: -2.5, ty: 1.2, tz: -3.5, dist: 27, pitch: 0.4, yaw: 0.5 } }, keeper: { cam: { tx: 0.4, ty: 1.4, tz: -2.6, dist: 24, pitch: 0.36, yaw: 0.42 } },
  koi: { play: 1.0, place: [0.4, 0.2, -3.35, 0], fixed: { eye: [3.3, 2.9, -6.4], target: [-0.5, 0.2, 0.5], fov: 42 } }, paddock: { play: 0.5, fixed: { eye: [4.9, 1.6, 22.8], target: [0.5, 1.25, 18.2], fov: 46 } },
  grove: { play: 0.5, place: ['stone', 23.4] }, hamlet: { play: 0.5, fixed: { eye: [1.7, 2.3, 31], target: [-0.7, 2.5, 6], fov: 50 } }, pasture: { play: 0.5, fixed: { eye: [0.1, 2.0, 25], target: [2.5, 1.3, 10], fov: 48 } },
  flat: { play: 0.6 }, lock: { cam: { tx: 0.5, ty: 1.2, tz: -4.5, dist: 40, pitch: 0.5, yaw: 0.5 } }, night: { play: 9.5 } };
const [VW, VH] = (process.env.SIZE || '640x400').split('x').map(Number);      // SIZE=1280x800 for a picture to show, not a card
const browser = await puppeteer.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', headless: true, protocolTimeout: 900000, args: ['--no-sandbox', '--enable-unsafe-webgpu', '--use-webgpu-adapter=swiftshader', '--enable-features=Vulkan', '--ignore-gpu-blocklist'] });
const page = await browser.newPage(); await page.setViewport({ width: VW, height: VH });
const said = []; page.on('console', (m) => { if (m.type() === 'error' || /^warn/.test(m.type())) said.push(`[${m.type()}] ${m.text().slice(0, 300)}`); }); page.on('pageerror', (e) => said.push('[pageerror] ' + String(e?.stack || e).slice(0, 500)));
await page.evaluateOnNewDocument(() => { try { localStorage.clear(); } catch {} });
// EXTRA: more for the address, e.g. '&soft=1&gl' for what a computer with no graphics card is given
await page.goto(`http://127.0.0.1:${PORT}/studio.html?still&q=${process.env.TIER || 'medium'}${process.env.EXTRA || ''}`); await page.waitForFunction('document.body.classList.contains("live")', { timeout: 300000 });
// only the 3D view is wanted: the panels and bars are taken off the page for the pictures
await page.addStyleTag({ content: '#bar, #dock, .panel, .split, #bPlay, #hud, #acts, #toast { display: none !important; }' });
const ids = (await page.evaluate(async () => (await import('./games/index.js')).TEMPLATES.map((t) => t.id))).filter((id) => !ONLY || ONLY.includes(id));
for (const id of ids) {
  const v = VIEW[id] || {}, t0 = Date.now();
  const url = await page.evaluate(async (id, v) => { const S = window.__studio, E = window.__arcadia; S.setPlay(false); S.startFrom(id); await new Promise((r) => setTimeout(r, 700));
    for (let i = 0; i < 900 && S.scene.waiting().length; i++) await new Promise((r) => setTimeout(r, 100));          // a baked set takes a while to arrive
    if (v.add) { S.store.apply(v.add.map(([kind, x, z, yaw]) => ({ op: 'add', entity: { kind, pos: [x, E.terrain.heightAt(x, z), z], rot: [0, yaw, 0] } })), { label: 'For the picture' }); S.scene.select?.(null); await new Promise((r) => setTimeout(r, 1500)); }
    if (v.play) { S.setPlay(true); for (let i = 0; i < 900 && S.scene.mode !== 'play'; i++) await new Promise((r) => setTimeout(r, 100)); E.blind = true; E.advance(v.play); if (v.place?.[0] === 'stone') { const z = v.place[1], t = S.store.list().filter((e) => e.kind === 'build:wall').sort((p, q) => Math.abs(p.pos[2] - z) - Math.abs(q.pos[2] - z))[0]; S.scene.game.player.walker.place(t.pos[0], E.heightAt(t.pos[0], z) + 0.1, z, Math.PI); E.simulate(1.2); } else if (v.place) { const [x, y, z, a] = v.place; S.scene.game.player.walker.place(x, y, z, a); E.advance(0.5); } E.blind = false; } else if (v.cam) Object.assign(E.cam, v.cam);
    if (v.hour != null) E.setHour(v.hour, true); E.fixedCam = v.fixed || null; { const t = performance.now(); while (performance.now() - t < 60000 && (E.assets.coming?.() || E.people.coming?.())) await new Promise((r) => setTimeout(r, 150)); } if (E.standing) await Promise.race([E.standing(), new Promise((r) => setTimeout(r, 40000))]); if (E.grove?.ready) for (let k = 0; k < 4; k++) { await E.capture(1); await Promise.race([E.grove.ready(), new Promise((r) => setTimeout(r, 40000))]); }      // (what stands near is asked for when it is first looked at)
    E.meadow?.settle?.(); E.grove?.settle?.(); await E.capture(3); if (v.cam && !v.play) Object.assign(E.cam, v.cam); const url = await E.capture(8); E.fixedCam = null; return url; }, id, v);
  fs.writeFileSync(path.join(OUT, id + '.png'), Buffer.from(url.split(',')[1], 'base64')); console.log(id, ((Date.now() - t0) / 1000).toFixed(0) + ' s');
}
console.log(said.length ? [...new Set(said)].slice(0, 8).join('\n') : 'nothing logged as an error or a warning');
await browser.close(); srv.close();

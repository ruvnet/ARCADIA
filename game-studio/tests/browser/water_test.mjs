// Water that mirrors what stands in it, wets it and breaks on it (ADR-027), in a real page, on "The strait".
//   plain (WebGL 2, low):  nothing is mirrored but sky and land, and no second picture is made; things are wet as high as the sea goes;
//                          rocks are struck by the swell, about once a wave, and spray is thrown; each can be switched off
//   gpu (WebGPU, high):    a second picture is drawn from below and the water looks things up in it; off by its switch and below High;
//                          pictures to look at: the pier, the boats, a calm, a rock being struck
//   ROOT=<frozen copy> ./gpu.sh node water_test.mjs <outDir> [parts: plain,gpu]
import puppeteer from 'puppeteer-core';
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
const ROOT = process.env.ROOT, OUT = process.argv[2] || '/tmp/arcadia-water/test', PARTS = (process.argv[3] || 'plain').split(',');
const TYPES = { '.html': 'text/html', '.css': 'text/css', '.svg': 'image/svg+xml', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.jpg': 'image/jpeg', '.png': 'image/png', '.wasm': 'application/wasm', '.txt': 'text/plain' };
const srv = http.createServer((req, res) => { const p = path.normalize(path.join(ROOT, decodeURIComponent(req.url.split('?')[0]))); if (!p.startsWith(ROOT) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(req.url.includes('favicon') ? 204 : 404); res.end(); return; } res.writeHead(200, { 'Content-Type': TYPES[path.extname(p)] || 'application/octet-stream' }); fs.createReadStream(p).pipe(res); }).listen(0, '127.0.0.1'); await new Promise((r) => srv.once('listening', r));
fs.mkdirSync(OUT, { recursive: true }); const t0 = Date.now(), at = () => ((Date.now() - t0) / 1000).toFixed(0) + ' s';
const browser = await puppeteer.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', headless: true, protocolTimeout: 900000, args: ['--no-sandbox', '--enable-unsafe-webgpu', '--use-webgpu-adapter=swiftshader', '--enable-features=Vulkan', '--ignore-gpu-blocklist'] });
let pass = 0, fail = 0; const ok = (n, c, d = '') => { if (c) pass++; else fail++; console.log(c ? '  ok  ' : '  FAIL', n, d, `(${at()})`); };
const save = (name, url) => fs.writeFileSync(path.join(OUT, name + '.png'), Buffer.from(url.split(',')[1], 'base64'));
const quiet = (log) => [...new Set(log)].slice(0, 4).join(' | ');

async function open(query, [w, h] = [960, 600]) {
  const ctx = await browser.createBrowserContext(), page = await ctx.newPage(), log = []; await page.setViewport({ width: w, height: h, deviceScaleFactor: 1 });
  page.on('pageerror', (e) => log.push(String(e?.stack || e).slice(0, 400))); page.on('console', (m) => { if ((m.type() === 'error' || /^warn/.test(m.type())) && !/GL Driver Message/.test(m.text())) log.push(m.text().slice(0, 400)); });
  await page.goto(`http://127.0.0.1:${srv.address().port}/studio.html?still&welcome=0&soft=0${query}`); await page.waitForFunction('document.body.classList.contains("live")', { timeout: 300000 });
  await page.evaluate(async () => { const S = window.__studio, E = window.__arcadia; S.setPlay(false); S.startFrom('strait'); await new Promise((r) => setTimeout(r, 700)); for (let i = 0; i < 1200 && S.scene.waiting().length; i++) await new Promise((r) => setTimeout(r, 100)); if (E.standing) await Promise.race([E.standing(), new Promise((r) => setTimeout(r, 60000))]); });
  // a picture from a place: a few frames first, so that what is made as it is first seen is there
  const shot = (eye, target, fov, frames = 6) => page.evaluate(async (eye, target, fov, frames) => { const E = window.__arcadia; E.fixedCam = { eye, target, fov }; for (let k = 0; k < frames; k++) { E.advance(1 / 30, 1 / 30); await E.capture(1); } return E.capture(1); }, eye, target, fov, frames);
  return { page, log, shot, done: () => ctx.close() };
}
// Time goes on, with nothing drawn, until a rock is struck; then the camera goes to where the waves come from, a few metres off, and a third of a second
// later a picture is taken. P.caught: { n: frames waited, at: where, specks, by: what the rocks' places were found by }
async function struck(P) {
  P.caught = await P.page.evaluate(async () => { const E = window.__arcadia, K = E.strikes, was = K.stats.thrown; E.blind = true; let n = 0; while (K.stats.thrown === was && n++ < 600) E.advance(1 / 30, 1 / 30);
    const e = [...E.parts.list].reverse().find((x) => x.recipe.name === 'Wave on rock'), at = e ? e.at.slice() : null, a = E.sea.waves.direction, d = [Math.sin(a), Math.cos(a)];
    if (at) E.fixedCam = { eye: [at[0] - d[0] * 7 + d[1] * 3.5, E.sea.level + 1.5, at[2] - d[1] * 7 - d[0] * 3.5], target: [at[0], E.sea.level + 0.7, at[2]], fov: 42 }; E.blind = false; E.advance(0.3, 1 / 30); return { n, at: at && at.map((v) => +v.toFixed(1)), specks: E.parts.stats.specks, by: K.where().map((w) => w.by).filter((b, i, all) => all.indexOf(b) === i).join(', ') }; });      // (the third of a second is drawn: where the graphics card moves the specks, they move as pictures are made)
  return P.page.evaluate(async () => { const E = window.__arcadia; await E.capture(1); return E.capture(1); });      // (a picture stands still: nothing moves between the two)
}
// where things are in "The strait" (games/strait/world.js; the sea's rest is at about -0.87)
const ROCKS = [[146, 1.3, 33], [154, -0.6, 46], 42], PIER = [[58, 1.3, 12], [42, -0.4, 0.5], 45], BOATS = [[163, 1.4, -47], [166, 0.6, -34], 50], RED = [[155.8, 0.6, -49.1], [154.6, -0.2, -41.4], 42];      // (RED: the boat with the rust-red sail, from where the waves come)

// ---------------------------------------------------------------------------------------------- a phone, and all of WebGL 2
if (PARTS.includes('plain')) {
  const P = await open('&gl'); await P.shot(...ROCKS, 2);
  const a = await P.page.evaluate(() => { const E = window.__arcadia, S = E.sea; return { api: E.backend, tier: E.tier, sea: !!S, mirrors: S?.mirrors, glass: S?.glass === null, used: E.tech.used('mirror'), reach: E.three.U.reach.value, crest: S?.waves.crest, wet: E.tech.used('wetband'), level: S?.level }; });
  ok('The strait opens on WebGL 2 at low, with its sea', a.api === 'webgl2' && a.tier === 'low' && a.sea, JSON.stringify(a));
  ok('there nothing is mirrored but the sky and the land: no second picture is made', a.mirrors === false && a.glass && a.used === false);
  ok('things are wet as high as the sea goes', a.wet && a.reach > 0.2 && a.reach < 0.9 && Math.abs(a.reach - (0.05 + a.crest * 0.7)) < 1e-6, `${a.reach?.toFixed(2)} m above a sea ${a.crest?.toFixed(2)} m high`);
  const dry = await P.page.evaluate(async () => { const E = window.__arcadia; E.tech.set('wetband', false); E.advance(1 / 30, 1 / 30); const off = E.three.U.reach.value; E.tech.set('wetband', true); E.advance(1 / 30, 1 / 30); return { off, on: E.three.U.reach.value }; });
  ok('and not at all when that is switched off', dry.off === 0 && dry.on > 0.2, JSON.stringify(dry));
  // a swell on rock: half a minute of sea with nothing drawn, then a look just after a burst
  const s = await P.page.evaluate(async () => { const E = window.__arcadia, K = E.strikes; E.blind = true; const t0 = performance.now(); let most = 0; for (let i = 0; i < 30; i++) { E.advance(1, 1 / 30); most = Math.max(most, E.parts.stats.specks || 0); } E.blind = false; return { ...K.stats, used: E.tech.used('strike'), specks: most, ms: Math.round(performance.now() - t0), crest: E.sea.waves.crest, length: E.sea.waves.length }; });
  const period = Math.sqrt(2 * Math.PI * s.length / 9.81);
  ok('rocks that stand in the sea are found; gates and the pier\'s posts are not taken for rocks', s.rocks >= 4 && s.rocks <= 22 && s.near >= 2, `${s.rocks} of them, ${s.near} near the camera`);
  ok('each is struck about once for each wave that passes, and spray is thrown', s.thrown >= s.near * 30 / period * 0.25 && s.thrown <= Math.min(150, s.near * 30 / 1.25) && s.specks > 20 && s.used, `${s.thrown} bursts in 30 s on ${s.near} rocks (a wave every ${period.toFixed(1)} s); ${s.specks} specks at most`);
  save('plain_struck', await struck(P)); const caught = P.caught; ok('a picture a moment after a burst, from the side the waves come from; each rock is met where it is seen to stand in the water', caught.n < 600 && caught.specks > 0 && caught.at && caught.by === 'what is drawn', JSON.stringify(caught));
  const off = await P.page.evaluate(async () => { const E = window.__arcadia, K = E.strikes; E.tech.set('strike', false); const was = K.stats.thrown; E.blind = true; E.advance(12, 1 / 30); E.blind = false; const during = K.stats.thrown - was, used = E.tech.used('strike'); E.tech.set('strike', true); return { during, used }; });
  ok('none when that is switched off', off.during === 0, JSON.stringify(off));
  // the same rock from close by, wet and dry: to look at
  const CLOSE = [[149.5, 0.5, 36.5], [153, -0.5, 45], 40]; save('plain_rock_wet', await P.shot(...CLOSE, 2)); await P.page.evaluate(() => window.__arcadia.tech.set('wetband', false)); save('plain_rock_dry', await P.shot(...CLOSE, 2)); await P.page.evaluate(() => window.__arcadia.tech.set('wetband', true));
  save('plain_pier', await P.shot(...PIER)); ok('and nothing complained', !P.log.length, quiet(P.log)); await P.done();
}

// ---------------------------------------------------------------------------------------------- a computer with a graphics card
if (PARTS.includes('gpu')) {
  const P = await open('&q=high');
  // (covered: how much of the mirrored picture holds something, read back from the card)
  const state = () => P.page.evaluate(async () => { const E = window.__arcadia, S = E.sea, G = S.glass; let covered = null; if (G?.stats.on) { const w = G.target.width, h = G.target.height, px = await E.three.renderer.readRenderTargetPixelsAsync(G.target, 0, 0, w, h); let n = 0; for (let i = 3; i < px.length; i += 4) if (px[i] !== 0) n++; covered = n / (w * h); }
    return { api: E.backend, tier: E.tier, mirrors: S.mirrors, glass: G ? { ...G.stats } : null, covered, used: E.tech.used('mirror'), shader: S.mesh.material.name }; });
  // how much of the water between two rows of the picture the mirror gives something for: by a look with nothing else in it (where it gives nothing, that look is purple)
  const given = (url, top, bottom) => P.page.evaluate(async (url, top, bottom) => { const im = new Image(); im.src = url; await im.decode(); const c = document.createElement('canvas'); c.width = im.width; c.height = im.height; const g = c.getContext('2d'); g.drawImage(im, 0, 0); const y0 = Math.round(im.height * top), d = g.getImageData(0, y0, im.width, Math.round(im.height * bottom) - y0).data; let some = 0, n = 0; for (let i = 0; i < d.length; i += 4) { n++; if (!(d[i] > d[i + 1] * 1.6 + 12 && d[i + 2] > d[i + 1] * 1.6 + 12)) some++; } return some / n; }, url, top, bottom);
  const pier = await P.shot(...PIER), a = await state(); save('gpu_pier', pier);
  ok('The strait opens on WebGPU at high', a.api === 'webgpu' && a.tier === 'high', JSON.stringify({ api: a.api, tier: a.tier }));
  ok('a second picture is drawn from below, with what stands at the water in it', a.mirrors === true && a.glass?.on && a.glass.things >= 5 && a.glass.width >= 200 && a.used, JSON.stringify(a.glass));
  ok('it holds the land and the pier, and nothing where the sky is', a.covered > 0.1 && a.covered < 0.9, `${(a.covered * 100).toFixed(0)}% of it`);
  await P.page.evaluate(() => { window.__arcadia.sea.glass.u.show.value = 1; }); const shown = await P.shot(...PIER, 2), share = await given(shown, 0.55, 0.98); save('gpu_pier_mirror_alone', shown); await P.page.evaluate(() => { window.__arcadia.sea.glass.u.show.value = 0; });
  ok('the water finds the hill and the pier in it', share > 0.15 && share < 0.97, `the mirror gives something for ${(share * 100).toFixed(0)}% of the water in front of the pier`);
  save('gpu_boats', await P.shot(...BOATS)); save('gpu_red_sail', await P.shot(...RED)); save('gpu_rock_wet', await P.shot([149.5, 0.5, 36.5], [153, -0.5, 45], 40, 3));
  await P.shot(...ROCKS, 1); save('gpu_struck', await struck(P)); const hit = P.caught; ok('a rock is struck by the swell there too, and spray is thrown', hit.n < 600 && hit.specks > 0 && hit.at, JSON.stringify(hit));
  const off = await P.page.evaluate(async () => { const E = window.__arcadia; E.tech.set('mirror', false); E.advance(1 / 30, 1 / 30); await E.capture(1); return { mirrors: E.sea.mirrors, used: E.tech.used('mirror'), gone: E.sea.glass === null }; }); save('gpu_pier_without', await P.shot(...PIER, 2));
  ok('switched off, the water mirrors as it did, and the second picture is let go of', off.mirrors === false && off.used === false && off.gone === true, JSON.stringify(off));
  const lower = await P.page.evaluate(async () => { const E = window.__arcadia; E.tech.set('mirror', true); E.advance(1 / 30, 1 / 30); await E.capture(1); const high = E.sea.mirrors; E.setQuality('medium'); E.advance(1 / 30, 1 / 30); await E.capture(1); const medium = E.sea.mirrors; E.setQuality('high'); E.advance(1 / 30, 1 / 30); await E.capture(1); return { high, medium, again: E.sea.mirrors }; });
  ok('on again it is drawn again; at Medium it is not', lower.high === true && lower.medium === false && lower.again === true, JSON.stringify(lower));
  // a calm, where a mirror shows most
  await P.page.evaluate(async () => { const S = window.__studio, E = window.__arcadia; S.store.apply([{ op: 'set', id: 'world', path: 'settings.water.height', value: 0.12 }, { op: 'set', id: 'world', path: 'settings.water.chop', value: 0.2 }], { label: 'a calm' }); await new Promise((r) => setTimeout(r, 1200)); for (let i = 0; i < 600 && S.scene.waiting().length; i++) await new Promise((r) => setTimeout(r, 100)); if (E.standing) await Promise.race([E.standing(), new Promise((r) => setTimeout(r, 60000))]); });
  save('gpu_calm_pier', await P.shot(...PIER)); const c = await state(); save('gpu_calm_boats', await P.shot(...BOATS)); save('gpu_calm_red_sail', await P.shot(...RED));
  ok('in a calm it is drawn as well', c.mirrors === true && c.glass?.on, JSON.stringify(c.glass));
  ok('and nothing complained', !P.log.length, quiet(P.log)); await P.done();
}
console.log(`\n${pass} passed, ${fail} failed`); await browser.close(); srv.close(); process.exit(fail ? 1 : 0);

// Carved land and water with waves, in a real page: they open without a complaint on WebGPU at high and on WebGL 2, the graphics card
// raises the waves the processor says it does, a world left behind leaves nothing behind, what stands in front of the water stays whole.
//   ROOT=<frozen copy> ./gpu.sh node land_test.mjs <outDir> [parts: gl,gpu,waves,leak,front,studio,phone,parts,partsgpu,leakgpu,soft,play,playgpu]
import puppeteer from 'puppeteer-core';
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
const ROOT = process.env.ROOT, OUT = process.argv[2] || '/tmp/arcadia-land/test', PARTS = (process.argv[3] || 'gl,gpu,waves,leak,front,studio,phone').split(',');
const TYPES = { '.html': 'text/html', '.css': 'text/css', '.svg': 'image/svg+xml', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.jpg': 'image/jpeg', '.png': 'image/png', '.wasm': 'application/wasm', '.txt': 'text/plain' };
const srv = http.createServer((req, res) => { const p = path.normalize(path.join(ROOT, decodeURIComponent(req.url.split('?')[0]))); if (!p.startsWith(ROOT) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(req.url.includes('favicon') ? 204 : 404); res.end(); return; } res.writeHead(200, { 'Content-Type': TYPES[path.extname(p)] || 'application/octet-stream' }); fs.createReadStream(p).pipe(res); }).listen(0, '127.0.0.1'); await new Promise((r) => srv.once('listening', r));
fs.mkdirSync(OUT, { recursive: true }); const t0 = Date.now(), at = () => ((Date.now() - t0) / 1000).toFixed(0) + ' s';
const browser = await puppeteer.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', headless: true, protocolTimeout: 900000, args: ['--no-sandbox', '--enable-unsafe-webgpu', '--use-webgpu-adapter=swiftshader', '--enable-features=Vulkan', '--ignore-gpu-blocklist'] });
let pass = 0, fail = 0; const ok = (n, c, d = '') => { if (c) pass++; else fail++; console.log(c ? '  ok  ' : '  FAIL', n, d, `(${at()})`); };
const save = (name, url) => fs.writeFileSync(path.join(OUT, name + '.png'), Buffer.from(url.split(',')[1], 'base64'));

async function open(query, [w, h, phone] = [640, 400, false]) {
  const ctx = await browser.createBrowserContext(), page = await ctx.newPage(), log = []; await page.setViewport({ width: w, height: h, deviceScaleFactor: 1, hasTouch: !!phone, isMobile: !!phone });
  page.on('pageerror', (e) => log.push(String(e?.stack || e).slice(0, 400))); page.on('console', (m) => { if ((m.type() === 'error' || /^warn/.test(m.type())) && !/GL Driver Message/.test(m.text())) log.push(m.text().slice(0, 400)); });      // (the driver's note that reading a picture back holds it up is about this test)
  await page.goto(`http://127.0.0.1:${srv.address().port}/studio.html?still&welcome=0${/soft=/.test(query) ? '' : '&soft=0'}${query}`); await page.waitForFunction('document.body.classList.contains("live")', { timeout: 300000 });
  const world = (id) => page.evaluate(async (id) => { const S = window.__studio; S.startFrom(id); await new Promise((r) => setTimeout(r, 300)); for (let i = 0; i < 300 && S.scene.waiting().length; i++) await new Promise((r) => setTimeout(r, 100)); }, id);
  return { page, log, world, done: () => ctx.close(), see: (frames = 1) => page.evaluate((n) => window.__arcadia.capture(n), frames) };
}
const quiet = (log) => [...new Set(log)].slice(0, 4).join(' | ');

// ---- it opens
for (const [part, q, api, tier] of [['gl', '&gl', 'webgl2', 'low'], ['gpu', '&q=high', 'webgpu', 'high']]) {
  if (!PARTS.includes(part)) continue; const P = await open(q); await P.world('strait');
  const r = await P.page.evaluate(async () => { const E = window.__arcadia; E.simulate(1.5); return { api: E.backend, tier: E.tier, land: !!E.land, sea: !!E.sea, far: E.far, failed: E.failed || null }; }); save(part + '_strait', await P.see(2));
  ok(`The strait opens on ${api} at ${tier}`, r.api === api && r.tier === tier && r.land && r.sea && !r.failed, JSON.stringify(r)); const m = await P.page.evaluate(() => ({ material: window.__arcadia.sea.mesh.material.name, patches: window.__arcadia.sea.patches, triangles: window.__arcadia.land.tris })); ok('with the water that is meant for it', m.material === (api === 'webgpu' ? 'sea' : 'sea, plain') && m.patches > 8, JSON.stringify(m));
  ok('and nothing complained', !P.log.length, quiet(P.log)); await P.done();
}

// ---- the graphics card raises the same waves as the processor
if (PARTS.includes('waves')) for (const q of ['&gl', '&q=medium']) {
  const P = await open(q); await P.world('strait'); await P.see(1);
  const r = await P.page.evaluate(async () => {
    const E = window.__arcadia, S = window.__studio, { THREE, renderer } = E.three, { TSL } = await import('./engine/render/lib.js'); S.store.apply([['height', 1.1], ['length', 30], ['chop', 0.6]].map(([k, value]) => ({ op: 'set', id: 'world', path: 'settings.water.' + k, value })), { label: 'sea' }); E.simulate(7.3); await E.capture(1);
    const sea = E.sea, n = 32, rt = new THREE.RenderTarget(n, n, { type: THREE.FloatType, depthBuffer: false }), m = new THREE.NodeMaterial(), p = TSL.uv().mul(200).sub(100); m.fragmentNode = TSL.vec4(sea.shape(5, p, null, TSL.float(1)), 1); const quad = new THREE.QuadMesh(m);
    renderer.setRenderTarget(rt); quad.render(renderer); renderer.setRenderTarget(null); const px = await renderer.readRenderTargetPixelsAsync(rt, 0, 0, n, n), t = sea.clock; let worst = 0, high = -9, low = 9; const row = px.length / n;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const u = (i + 0.5) / n, v = (j + 0.5) / n, x = u * 200 - 100, k = j * row + i * 4; let best = 9; for (const z of [v * 200 - 100, (1 - v) * 200 - 100]) { const o = sea.waves.speck(x, z, t, 5, 1); best = Math.min(best, Math.hypot(px[k] - o[0], px[k + 1] - o[1], px[k + 2] - o[2])); }      // (one of the two renderers hands its rows over upside down)
    worst = Math.max(worst, best); high = Math.max(high, px[k + 1]); low = Math.min(low, px[k + 1]); }
    rt.dispose(); m.dispose(); return { api: E.backend, worst, high, low, t }; });
  ok(`${r.api}: 1,024 places of the surface lie where the processor says`, r.worst < 0.06 && r.high - r.low > 0.8, JSON.stringify(r)); await P.done();
}

// ---- nothing is left behind
for (const [part, q] of [['leak', '&gl'], ['leakgpu', '&q=high']]) {
  if (!PARTS.includes(part)) continue; const P = await open(q, /gl/.test(q) ? [320, 200] : [960, 720]), count = () => P.page.evaluate(() => { const E = window.__arcadia, m = E.three.renderer.info.memory; return { textures: m.textures, geometries: m.geometries, programs: m.programs, attributes: m.attributes, targets: m.renderTargets, uniforms: m.uniformBuffers, megabytes: +(m.total / 1048576).toFixed(1), things: E.three.world.children.length }; }), look = () => P.see(1);
  const sea = async (id) => { await P.page.evaluate((id) => { window.__studio.scene.select(null); }, id); const pressed = await P.page.evaluate((id) => { const b = document.querySelector(`#seas [data-sea="${id}"]`); if (!b) return null; b.click(); return document.querySelector(`#seas [data-sea="${id}"]`)?.getAttribute('aria-pressed'); }, id); await P.page.evaluate(() => new Promise((r) => setTimeout(r, 60))); await look(); return pressed; };
  // (what the last world had is let go of a little after the new one stands: that is waited for, and eleven seconds of the page's own clock, in which trees and people nobody looks at any more are forgotten)
  const tidied = async (since) => { await P.page.waitForFunction((since) => (window.__studio.scene.tidied?.at ?? 0) > since && !window.__arcadia.preparing, { timeout: 240000, polling: 300 }, since); await P.page.evaluate(() => { const E = window.__arcadia; for (let i = 0; i < 44; i++) E.advance(0.25); }); await look(); await look(); }, now = () => P.page.evaluate(() => Date.now());
  const round = async () => { let t = await now(); await P.world('strait'); await tidied(t); for (const id of ['calm', 'storm', 'still', 'lake', 'breeze', 'sea']) await sea(id); await look(); const there = await count(); t = await now(); await P.world('slab'); await tidied(t); return [there, await count()]; };
  // (three.js itself keeps a few small uniform buffers of what has gone, some hundred bytes each: they are printed, and not held against the page. What is kept for a while, so that going back and forth costs little, is let go of a world later: so not the first round against the second, but until one adds nothing to the one before it)
  const same = (p, q) => ['textures', 'geometries', 'attributes', 'targets'].every((k) => q[k] <= p[k]) && q.megabytes <= p.megabytes + 0.2, seen = [await round()]; let calm = false; while (!calm && seen.length < 7) { seen.push(await round()); const [p, q] = seen.slice(-2); calm = same(p[0], q[0]) && same(p[1], q[1]); }
  for (const [n, k] of [['the strait', 0], ['a bare slab', 1]]) console.log('       ' + n, seen.map((r) => { const m = r[k]; return `${m.textures}/${m.geometries}/${m.attributes}/${m.uniforms} ${m.megabytes} MB`; }).join(' | ')); ok(`${q.slice(1)}: six seas and two worlds, round and round: before long nothing more is left behind`, calm, `${seen.length} rounds`);
  await P.world('strait'); const u = await P.page.evaluate(() => { const S = window.__studio, w = () => ({ ...S.store.doc.settings.water }), before = JSON.stringify(w()); S.scene.select(null); document.querySelector('#seas [data-sea="storm"]').click(); const after = w().height; S.store.undo(); return { after, back: JSON.stringify(w()) === before }; }); ok('a sea chosen by its button is one step of Undo', u.after === 3 && u.back, JSON.stringify(u)); ok('and nothing complained', !P.log.length, quiet(P.log)); await P.done();
}

// ---- what stands in front of the water stays whole: a red board held up between the eye and the sea. The picture with it and the picture without
// it may differ only where the board is (the water bends what lies behind it, and must not draw the board into itself). Looked for below the horizon: in the sky clouds drift
if (PARTS.includes('front')) {
  const P = await open('&q=high'); await P.world('strait');
  const r = await P.page.evaluate(async () => {
    const E = window.__arcadia, S = window.__studio, set = (path, value) => ({ op: 'set', id: 'world', path: 'settings.' + path, value }); for (const e of S.store.list()) S.store.apply([{ op: 'remove', id: e.id }], { label: 'clear' });
    S.store.apply([set('hour', 12), set('look.bloom', 0), set('look.dof', 0), set('look.fog', 0), set('look.clouds', 0), set('water.height', 1.1), set('water.length', 30)], { label: 'noon' }); const W = E.sea.level, [cx] = E.terrain.places.channel(30), eye = [cx, W + 6, 0], to = [cx, W, 34]; E.fixedCam = { eye, target: to, fov: 50 }; E.simulate(3); await E.capture(3); const dataOf = async (url) => { const im = new Image(); im.src = url; await im.decode(); const c = document.createElement('canvas'); c.width = im.width; c.height = im.height; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(im, 0, 0); return g.getImageData(0, 0, c.width, c.height); };
    const u0 = await E.capture(6), a = await dataOf(u0); S.store.apply([{ op: 'add', entity: { id: 'board', kind: 'shape:box', pos: [cx + 1.2, W + 3.1, 9], rot: [0, 0, 24], body: 'fixed', p: { size: [2.2, 1.1, 0.12], color: [0.9, 0.08, 0.05] } } }], { label: 'board' }); await new Promise((r) => setTimeout(r, 200)); const u1 = await E.capture(6), b = await dataOf(u1), w = a.width, h = a.height;
    const red = (d, i) => d[i] > 60 && d[i] > 2.0 * d[i + 1] && d[i] > 2.0 * d[i + 2], inside = new Uint8Array(w * h); for (let k = 0; k < w * h; k++) if (red(b.data, k * 4)) inside[k] = 1; const grown = new Uint8Array(w * h), R = 3; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (inside[y * w + x]) for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) { const p = x + i, q = y + j; if (p >= 0 && q >= 0 && p < w && q < h) grown[q * w + p] = 1; }
    let board = 0, stray = 0, worst = 0, changed = 0; const box = { x0: w, x1: 0, y0: h, y1: 0 }; for (let k = 0; k < w * h; k++) { if (inside[k]) { board++; box.x0 = Math.min(box.x0, k % w); box.x1 = Math.max(box.x1, k % w); box.y0 = Math.min(box.y0, Math.floor(k / w)); box.y1 = Math.max(box.y1, Math.floor(k / w)); } if (grown[k] || k < w * h * 0.33 || k % w < 160 || k % w > 390) continue;      // (round the board: far off, specks of foam are smoothed a little otherwise from one picture to the next)
      const i = k * 4, dr = (b.data[i] - a.data[i]) - (b.data[i + 1] - a.data[i + 1]); worst = Math.max(worst, dr); if (dr > 14) stray++; if (Math.abs(b.data[i + 1] - a.data[i + 1]) > 24) changed++; }
    return { u0, u1, api: E.backend, tier: E.tier, w, h, board, box, stray, worst, changed }; });
  save('front_without', r.u0); save('front_with', r.u1); delete r.u0; delete r.u1; ok('a red board in front of the water leaves no red in it', r.api === 'webgpu' && r.board > 400 && r.stray <= 2, JSON.stringify(r)); ok('and nothing complained', !P.log.length, quiet(P.log)); await P.done();
}

// ---- every part of the picture can be left out by itself and put back (S.show, or the engine's own switches where it has them)
for (const [part, q] of [['parts', '&gl'], ['partsgpu', '&q=medium']]) {
  if (!PARTS.includes(part)) continue; const P = await open(q, /gl/.test(q) ? [320, 200] : [960, 720]); await P.world('strait');      // (a window with a side under 700 is a phone's, and that has no relief)
  const r = await P.page.evaluate(async () => {
    const E = window.__arcadia, W = E.sea.level, dataOf = async (url) => { const im = new Image(); im.src = url; await im.decode(); const c = document.createElement('canvas'); c.width = im.width; c.height = im.height; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(im, 0, 0); return g.getImageData(0, 0, c.width, c.height).data; }, apart = (a, b) => { let s = 0; for (let i = 0; i < a.length; i++) s += Math.abs(a[i] - b[i]); return +(s / a.length).toFixed(3); };
    window.__studio.store.apply([{ op: 'set', id: 'world', path: 'settings.look.clouds', value: 0 }], { label: 'no clouds: they drift by the clock on the wall' }); E.fixedCam = { eye: [40, W + 5, -26], target: [62, W, 30], fov: 60 }; E.cam.dist = 15; E.simulate(4); await E.capture(3); const whole = await dataOf(await E.capture(4)), out = {};
    for (const [name, T] of [['water', E.sea], ['land', E.land]]) for (const id of Object.keys(T.show)) { T.show[id] = false; await E.capture(2); out[name + ' without ' + id] = apart(whole, await dataOf(await E.capture(4))); T.show[id] = true; }
    await E.capture(2); const back = apart(whole, await dataOf(await E.capture(4))); return { api: E.backend, tier: E.tier, back, out }; });
  const far = Object.entries(r.out), still = far.filter(([, d]) => d < 0.02).map(([k]) => k), may = r.api === 'webgl2' ? /refraction|caustics|relief/ : /hillshade/; ok(`${r.api} at ${r.tier}: each part can be left out, and is missed`, still.every((k) => may.test(k)) && r.back < 0.1, JSON.stringify(r)); ok('and nothing complained', !P.log.length, quiet(P.log)); await P.done();
}

// ---- a computer with no graphics card: the flat sheet, going up and down with the waves
if (PARTS.includes('soft')) {
  const P = await open('&soft=1', [480, 300]); await P.world('strait');
  const r = await P.page.evaluate(async () => { const E = window.__arcadia; E.simulate(2); const a = E.sea.heightAt(120, 0); E.simulate(1.2); return { soft: E.SOFT, tier: E.tier, sea: !!E.sea, land: !!E.land, moves: +(E.sea.heightAt(120, 0) - a).toFixed(3), material: E.sea.mesh.material.name }; }); save('soft', await P.see(1));
  ok('drawn by the processor: a sheet that goes up and down', r.soft && r.tier === 'minimal' && r.sea && r.land && Math.abs(r.moves) > 0.005 && r.material === 'sea, sheet', JSON.stringify(r)); ok('and nothing complained', !P.log.length, quiet(P.log)); await P.done();
}

// ---- in the studio: the sections, as they stand in the inspector
if (PARTS.includes('studio')) {
  const P = await open('&gl', [1180, 900]); await P.world('strait'); await P.see(1);
  const r = await P.page.evaluate(() => { window.__studio.scene.select(null); const f = document.getElementById('set-erosion'), g = document.getElementById('set-sea'), h = document.getElementById('set-waves'); f?.scrollIntoView({ block: 'start' }); return { erosion: f?.querySelectorAll('input, select').length, seas: g ? [...g.querySelectorAll('button')].map((b) => b.textContent) : null, waves: h?.querySelectorAll('input, select').length }; });
  ok('the inspector has erosion, a row of seas and their settings', r.erosion >= 4 && r.seas?.join() === 'Still,Calm,Lake,Breeze,Sea,Storm,Long swell,Open sea,Gale' && r.waves >= 9, JSON.stringify(r)); await P.page.evaluate(() => new Promise((r) => setTimeout(r, 300))); await P.page.screenshot({ path: path.join(OUT, 'studio.png') });
  await P.page.evaluate(() => { document.getElementById('set-waves')?.scrollIntoView({ block: 'end' }); }); await P.page.evaluate(() => new Promise((r) => setTimeout(r, 200))); await P.page.screenshot({ path: path.join(OUT, 'studio2.png') });
  const flat = await P.page.evaluate(() => { const S = window.__studio; S.store.apply([{ op: 'set', id: 'world', path: 'settings.ground.land', value: 'flat' }], { label: 'flat' }); S.scene.select(null); return { seas: !!document.getElementById('seas'), erosion: !!document.getElementById('set-erosion'), says: document.querySelector('#set-sea .hint')?.textContent }; }); ok('on flat ground it says why there is no water', !flat.seas && !flat.erosion && /Flat ground/.test(flat.says || ''), JSON.stringify(flat)); ok('and nothing complained', !P.log.length, quiet(P.log)); await P.done();
}

// ---- The strait played: on a desktop and on a phone, sailed by the robot that the check with no screen uses
for (const [part, q, size] of [['phone', '&gl', [390, 844, true]], ['play', '&gl', [960, 600, false]], ['playgpu', '&q=high', [960, 600, false]]]) {
  if (!PARTS.includes(part)) continue; const P = await open(q, size); await P.world('strait');
  const r = await P.page.evaluate(async (secs) => { const S = window.__studio, E = window.__arcadia; S.setPlay(true); for (let i = 0; i < 100 && S.scene.mode !== 'play'; i++) await new Promise((r) => setTimeout(r, 100)); const G = S.scene.game, seen = []; E.input.active = true; const was = E.input.move; E.input.move = () => { const m = S.scene.game.pilot?.() || {}; return m.move || [0, 0]; }; E.blind = true; const t = performance.now(); E.advance(secs); const ms = performance.now() - t; E.blind = false; const T = G.player || [...G.things.values()].find((t) => t.car); return { api: E.backend, tier: E.tier, time: +G.time.toFixed(1), speed: +(T.car?.speed || 0).toFixed(1), boat: !!T.car?.boat, lean: +((T.car?.heel || 0) * 57.3).toFixed(0), msEachStep: +(ms / (secs * 60)).toFixed(2), sails: [...S.scene.nodes.values()].filter((n) => n.rig?.sail).length }; }, 16);
  ok(`${part}: the boat is under way`, r.boat && r.speed > 3, JSON.stringify(r)); save('strait_' + part, await P.see(2)); await P.page.evaluate(() => window.__arcadia.capture(1)); await P.page.screenshot({ path: path.join(OUT, `strait_${part}_page.png`) }); ok('and nothing complained', !P.log.length, quiet(P.log)); await P.done();
}
console.log(`\n${pass} passed, ${fail} failed`); await browser.close(); srv.close(); process.exit(fail ? 1 : 0);

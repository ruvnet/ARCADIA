// What the sky costs on a real card: one village, one view, drawn with each part of the sky in turn, and a few harder views. Frames are
// drawn as fast as the card takes them; where the browser lets the card's own clock be read (WebGPU), it also says what each pass took.
//   node sky_speed.mjs <ROOT> <OUT> [1920x1080]
//     TIERS=medium,high,ultra,low   (low is WebGL 2, as on a phone)     FRAMES=240     ONLY=fair,storm (some of the views)
//     CHROME=/usr/bin/google-chrome     ARGS='--use-angle=vulkan ...'  (Chrome's switches, in place of the usual ones for a card)
//     SOFT=1   this machine's software renderer: only to see that the script itself runs
import puppeteer from 'puppeteer-core'; import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
const ROOT = path.resolve(process.argv[2] || '.'), OUT = process.argv[3] || '/tmp/sky_speed', [W, H] = (process.argv[4] || '1920x1080').split('x').map(Number), PORT = 9600 + Math.floor(Math.random() * 90), FRAMES = +(process.env.FRAMES || 240), SOFT = !!process.env.SOFT, ONLY = process.env.ONLY?.split(',');
const TYPES = { '.html': 'text/html', '.css': 'text/css', '.svg': 'image/svg+xml', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.jpg': 'image/jpeg', '.png': 'image/png', '.wasm': 'application/wasm', '.txt': 'text/plain' };
const srv = http.createServer((req, res) => { const p = path.normalize(path.join(ROOT, decodeURIComponent(req.url.split('?')[0]))); if (!p.startsWith(ROOT) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(404); res.end('nf'); return; } res.writeHead(200, { 'Content-Type': TYPES[path.extname(p)] || 'application/octet-stream' }); fs.createReadStream(p).pipe(res); }).listen(PORT);
fs.mkdirSync(OUT, { recursive: true });
const ARGS = process.env.ARGS ? process.env.ARGS.split(/\s+/) : SOFT ? ['--enable-unsafe-webgpu', '--use-webgpu-adapter=swiftshader', '--enable-features=Vulkan', '--ignore-gpu-blocklist'] : ['--enable-unsafe-webgpu', '--enable-features=Vulkan', '--use-angle=vulkan', '--ignore-gpu-blocklist', '--disable-gpu-vsync', '--disable-frame-rate-limit'];
const AIR = { 'look.sky': 'air', 'look.fog': 0 }, C = (kind, cover, base, thickness, more = {}) => ({ 'cloud.on': true, 'cloud.kind': kind, 'cloud.cover': cover, 'cloud.base': base, 'cloud.thickness': thickness, 'cloud.density': 1, 'cloud.detail': 0.6, 'cloud.high': 0.25, ...more }), LAND = { eye: [0, 4, 44], target: [10, 9, 0], fov: 60 };
const VIEWS = [
  ['painted', { set: { 'look.sky': 'clock', 'look.fog': 0.0052, 'cloud.on': false }, ...LAND }], ['air', { set: AIR }], ['fair', { set: C('fair', 0.36, 900, 650) }], ['fair, no shade on the land', { may: { cloudShade: false } }], ['broken', { may: { cloudShade: true }, set: C('deck', 0.64, 1100, 420) }],
  ['overcast', { set: C('deck', 1, 700, 700, { 'cloud.high': 0 }) }], ['towering', { set: C('towering', 0.3, 900, 3400) }], ['storm', { set: C('storm', 0.95, 600, 3200, { 'cloud.density': 1.2, 'cloud.high': 0 }) }], ['fair under the painted sky', { set: { 'look.sky': 'clock', 'look.fog': 0.0052, ...C('fair', 0.36, 900, 650) } }],
  ['looking straight up', { set: { ...AIR }, eye: [0, 4, 44], target: [0, 60, 43], fov: 60 }], ['above them', { eye: [0, 2600, 0], target: [300, 2150, -1000], fov: 60 }], ['inside one', { eye: [60, 1130, 0], target: [-300, 1120, -500], fov: 60 }],
];
const rows = [], T0 = Date.now();
for (const tier of (process.env.TIERS || 'medium,high,ultra,low').split(',')) {
  const gl = tier === 'low', browser = await puppeteer.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', headless: true, protocolTimeout: 1800000, args: ['--no-sandbox', ...ARGS, `--window-size=${W},${H}`] }), page = await browser.newPage(); await page.setViewport({ width: W, height: H, deviceScaleFactor: 1 });
  const log = []; page.on('console', (m) => { if (m.type() === 'error') log.push(m.text().slice(0, 400)); }); page.on('pageerror', (e) => log.push(String(e?.stack || e).slice(0, 400))); await page.evaluateOnNewDocument(() => { try { localStorage.clear(); } catch {} }); { const probe = new URL('./probe.js', import.meta.url); if (fs.existsSync(probe)) await page.evaluateOnNewDocument(fs.readFileSync(probe, 'utf8')); }      // (probe.js: a card with little to do drops to a fraction of its clock, so it is given sums that nobody reads between frames)
  await page.goto(`http://127.0.0.1:${PORT}/studio.html?still&welcome=0&soft=0&q=${tier}${gl ? '&gl' : ''}`); await page.waitForFunction('document.body.classList.contains("live")', { timeout: 300000 });
  const who = await page.evaluate(async () => { const E = window.__arcadia, g = E.three.renderer.backend.gl, x = g?.getExtension('WEBGL_debug_renderer_info'), a = g ? null : (await navigator.gpu.requestAdapter())?.info; return { backend: E.backend, tier: E.tier, card: g ? g.getParameter(x ? x.UNMASKED_RENDERER_WEBGL : g.RENDERER) : [a?.vendor, a?.architecture, a?.device, a?.description].filter(Boolean).join(' ') }; });
  console.log(`\n${who.backend} ${who.tier}, ${W}x${H}, ${who.card}`); if (!SOFT && /swiftshader|llvmpipe|software/i.test(who.card)) console.log('  (this is not a card: a processor is drawing)');
  await page.evaluate(async () => { window.__studio.startFrom('hamlet'); await new Promise((go) => setTimeout(go, 1500)); });
  for (const [name, v] of VIEWS) {      // (each goes on from the one before it, so what a skipped one sets is set all the same)
    const r = await page.evaluate(async (v, FRAMES, skip, SOFT) => {
      const E = window.__arcadia, S = window.__studio, R = E.three.renderer, B = R.backend, wait = (ms) => new Promise((go) => setTimeout(go, ms)), frame = () => { R._nodes.nodeFrame.update(); E.advance(1 / 60); };
      if (v.set) S.store.apply(Object.entries(v.set).map(([k, value]) => ({ op: 'set', id: 'world', path: 'settings.' + k, value })), { label: 'sky' }); for (const [part, on] of Object.entries(v.may || {})) { try { E.may[part] = on; } catch {} if (E.may[part] !== on) E.tech.set({ air: 'air', clouds: 'clouds', cloudShade: 'cloudshade' }[part], on); } if (v.eye) E.fixedCam = { eye: v.eye, target: v.target, fov: v.fov }; if (skip) return null; await wait(50); frame(); for (let i = 0; i < 1200 && E.clouds?.on && !E.clouds.ready(); i++) await wait(25);
      for (let i = 0; i < Math.min(40, FRAMES); i++) { frame(); await E.settled(); }      // (shaders are made, and what is kept from frame to frame has settled)
      const flying = []; let js = 0; const t0 = performance.now(); for (let i = 0; i < FRAMES; i++) { const a = performance.now(); frame(); js += performance.now() - a; flying.push(E.settled()); if (flying.length > 2) await flying.shift(); } await Promise.all(flying); const ms = (performance.now() - t0) / FRAMES;
      // the card's own clock, pass by pass
      const passes = {}; let whole = 0, n = 0; if (B.device?.features.has('timestamp-query')) {
        const names = new Map(), was = R.inspector.beginRender; R.inspector.beginRender = function (uid, scene, camera, target) { names.set(uid, target?.texture?.name || scene?.name || scene?.type || 'screen'); return was?.apply(this, arguments); }; B.trackTimestamp = true;
        const burn = window.__probe?.dev && !SOFT ? () => window.__probe.burn() : null; if (burn) for (let i = 0; i < 24; i++) await burn(); const each = {}, all = [];
        for (let i = 0; i < Math.min(36, FRAMES) + 2; i++) { if (burn) await burn(); names.clear(); frame(); await R.resolveTimestampsAsync('render'); const t = B.timestampQueryPool?.render?.timestamps; if (i < 2 || !t?.size) continue; n++; let sum = 0; const now = {}; for (const [uid, d] of t) { const k = names.get(uid) || 'other'; now[k] = (now[k] || 0) + d; sum += d; } all.push(sum); for (const k in now) (each[k] ||= []).push(now[k]); }
        const middle = (a) => a.sort((x, y) => x - y)[a.length >> 1]; for (const k in each) passes[k] = middle(each[k]); whole = n ? middle(all) : 0;
        B.trackTimestamp = false; R.inspector.beginRender = was; }
      for (const k in passes) passes[k] = +passes[k].toFixed(3);
      const im = new Image(); im.src = await E.capture(1); await im.decode(); const c = document.createElement('canvas'); c.width = 960; c.height = Math.round(960 * im.height / im.width); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); const m = R.info.memory;
      return { ms: +ms.toFixed(2), js: +(js / FRAMES).toFixed(2), card: n ? +whole.toFixed(2) : null, clouds: n ? +Object.entries(passes).filter(([k]) => /^clouds/i.test(k)).reduce((s, [, d]) => s + d, 0).toFixed(2) : null, passes, textures: m.textures, mb: +((m.texturesSize || 0) / 1048576).toFixed(1), failed: E.failed || undefined, jpg: c.toDataURL('image/jpeg', 0.86) };
    }, v, FRAMES, !!ONLY && !ONLY.includes(name), SOFT); if (!r) continue;
    fs.writeFileSync(path.join(OUT, `${tier}_${name.replace(/[^a-z]+/g, '_')}.jpg`), Buffer.from(r.jpg.split(',')[1], 'base64')); delete r.jpg; rows.push({ tier, name, ...who, size: `${W}x${H}`, ...r });
    console.log(`  ${name.padEnd(28)} ${String(r.ms).padStart(7)} ms a frame (page ${r.js})${r.card != null ? `   card ${r.card} ms, of it the clouds' own passes ${r.clouds}` : ''}   ${r.mb} MB${r.failed ? '   FAILED ' + r.failed : ''}`);
  }
  console.log(log.length ? '  ' + [...new Set(log)].slice(0, 5).join('\n  ') : '  no errors logged'); await browser.close(); fs.writeFileSync(path.join(OUT, 'sky_speed.json'), JSON.stringify(rows, null, 1));
}
console.log(`\n${rows.length} views timed in ${((Date.now() - T0) / 1000).toFixed(0)} s; numbers in ${path.join(OUT, 'sky_speed.json')}, a picture of each beside it`); srv.close(); process.exit(0);

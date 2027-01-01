// One game by itself (tools/build_web.mjs --game): the folder holds the world and only what it uses, opens as a game with nothing
// of the studio showing, needs nothing from anywhere else, installs, and plays with the network gone. Also a world given as a
// file (what "Copy world as text" gives), a game with a mind in it, and a game with a track of its own.
//   node export_test.mjs <outDir>          (ROOT: the tree to build from)
import puppeteer from 'puppeteer-core';
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { execFileSync } from 'node:child_process';
const TREE = process.env.ROOT || decodeURIComponent(new URL('../..', import.meta.url).pathname).replace(/\/$/, ''), OUT = process.argv[2] || '/tmp/arcadia-export', PORT = 9500 + Math.floor(Math.random() * 90);
fs.mkdirSync(OUT, { recursive: true });
const build = (dir, ...args) => { fs.rmSync(dir, { recursive: true, force: true }); return execFileSync('node', [path.join(TREE, 'tools/build_web.mjs'), dir, ...args], { encoding: 'utf8', cwd: TREE, maxBuffer: 1 << 24 }); };
const TYPES = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.jpg': 'image/jpeg', '.png': 'image/png', '.wasm': 'application/wasm', '.glb': 'model/gltf-binary', '.ktx2': 'image/ktx2', '.hdr': 'image/vnd.radiance', '.txt': 'text/plain', '.wav': 'audio/wav' };
let ROOT = '', served = [], up = true;
const srv = http.createServer((req, res) => { if (!up) { req.socket.destroy(); return; } const rel = decodeURIComponent(req.url.split('?')[0]), p = path.normalize(path.join(ROOT, rel)); if (!p.startsWith(ROOT) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { served.push('404 ' + rel); res.writeHead(404); res.end('nf'); return; } served.push(rel); res.writeHead(200, { 'Content-Type': TYPES[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); fs.createReadStream(p).pipe(res); }).listen(PORT);
const browser = await puppeteer.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', headless: true, protocolTimeout: 900000, args: ['--no-sandbox', '--enable-unsafe-webgpu', '--use-webgpu-adapter=swiftshader', '--enable-features=Vulkan', '--ignore-gpu-blocklist', '--window-size=1280,800'] });
let pass = 0, fail = 0; const ok = (name, cond, detail = '') => { if (cond) { pass++; console.log('  ok  ', name, detail); } else { fail++; console.log('  FAIL', name, detail); } };
const wait = (ms) => new Promise((r) => setTimeout(r, ms)), all = [];
// a fresh page (and a fresh browser's worth of storage) for each folder looked at
const open = async (dir, query = '?still&q=low') => { ROOT = dir; served = []; up = true; const ctx = await browser.createBrowserContext(), page = await ctx.newPage(); await page.setViewport({ width: 1280, height: 800 });
  const log = [], outside = new Map(); page.on('console', (m) => { if (m.type() === 'error' || /^warn/.test(m.type())) log.push(`[${m.type()}] ${m.text().slice(0, 300)}`); }); page.on('pageerror', (e) => log.push('[pageerror] ' + String(e?.stack || e).slice(0, 500)));
  await page.setRequestInterception(true); page.on('request', (r) => { const u = new URL(r.url()); if (u.hostname === '127.0.0.1' || u.protocol === 'data:' || u.protocol === 'blob:') r.continue(); else { outside.set(u.hostname, (outside.get(u.hostname) || 0) + 1); r.abort(); } });
  const live = () => page.waitForFunction('document.body.classList.contains("live") || document.getElementById("boot")?.classList.contains("failed")', { timeout: 200000 }).then(() => page.evaluate(() => document.body.classList.contains('live')), () => false);
  await page.goto(`http://127.0.0.1:${PORT}/index.html${query}`); const went = await live(); all.push(log);
  const quiet = () => log.filter((l) => !/fonts\.g|net::ERR_FAILED|ERR_BLOCKED_BY_CLIENT|ERR_INTERNET_DISCONNECTED/.test(l));
  return { page, ctx, live, went, log, outside, quiet, ev: (fn, ...a) => page.evaluate(fn, ...a), frame: () => page.evaluate(async () => { const E = window.__arcadia; E.simulate(0.05); await E.capture(); }) }; };
const card = (P) => P.ev(() => { const st = window.__studio, vis = (id) => { const n = document.getElementById(id); if (!n) return false; const s = getComputedStyle(n), r = n.getBoundingClientRect(); return !n.hidden && s.display !== 'none' && s.visibility !== 'hidden' && r.width > 0 && r.height > 0; };
  return { on: st.player.state().on, card: st.player.state().card, shown: document.getElementById('playerTitle').textContent, how: document.getElementById('playerHow')?.textContent || '', title: document.title, things: st.store.list().length, mode: st.scene.mode,
    studio: ['bar', 'dock', 'pAdd', 'pInspect', 'pScene', 'pChat', 'bPlay', 'bMenu'].filter(vis), kept: localStorage.getItem('arcadia.studio.world.v1'), boot: document.getElementById('boot')?.textContent || '' }; });
const ls = (dir, rel = '') => fs.readdirSync(path.join(dir, rel), { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? ls(dir, rel + e.name + '/') : [rel + e.name]));

// ================================================================================================ a template, by itself
const DASH = path.join(OUT, 'dash'), said = build(DASH, '--game', 'dash'), info = JSON.parse(fs.readFileSync(path.join(DASH, 'build.json'), 'utf8')), files = ls(DASH), man = JSON.parse(fs.readFileSync(path.join(TREE, 'assets/manifest.json'), 'utf8'));
const world = JSON.parse(fs.readFileSync(path.join(DASH, 'world.json'), 'utf8')), uses = [...new Set(world.order.map((id) => world.entities[id].kind).filter((k) => k.startsWith('asset:')).map((k) => k.slice(6)))].sort();
const packs = files.filter((f) => /^assets\/[^/]+\.json$/.test(f) && f !== 'assets/manifest.json').map((f) => f.slice(7, -5)).sort(), mb = info.bytes / 1048576;
ok('the builder makes a folder for one game and says what is in it', /^"Dockside dash" by itself, /m.test(said) && info.game && info.game.title === 'Dockside dash' && info.game.things === world.order.length && world.order.length > 50, said.trim().split('\n').pop().slice(0, 140));
ok('it holds the world\u2019s own models and no others', uses.length >= 4 && JSON.stringify(packs) === JSON.stringify(uses) && Object.keys(man.assets).length > packs.length * 3, `${packs.join(' ')} of ${Object.keys(man.assets).length}`);
const texNeeded = new Set(uses.flatMap((id) => (JSON.parse(fs.readFileSync(path.join(DASH, `assets/${id}.json`), 'utf8')).images || []).map((im) => (typeof im === 'string' ? im : im.url)))), texHeld = files.filter((f) => f.startsWith('assets/tex/'));
ok('and the pictures those models wear, and no others', texHeld.length === texNeeded.size && texHeld.every((f) => texNeeded.has(f)) && texHeld.length > 6, `${texHeld.length} textures`);
ok('no shelf pictures, no baked place, no hero, no learning network: nothing this game does not use', !files.some((f) => /^assets\/(thumb|sets|heroes)\//.test(f) || f.startsWith('vendor/ruv-fann/')) && files.includes('vendor/three/LICENSE') && files.some((f) => /^vendor\/rapier\/LICENSE/.test(f)), `${files.length} files`);
const G0 = JSON.parse(fs.readFileSync(path.join(DASH, 'game.json'), 'utf8')); ok('and little else: what a phone asks for of it is under 30 MB, half of that the code and its libraries', G0.sizes.phone < 30 * 1048576 && G0.sizes.code < 17 * 1048576 && G0.files.length > 50 && mb < 40, `${mb.toFixed(1)} MB, ${(G0.sizes.phone / 1048576).toFixed(1)} on a phone, ${(G0.sizes.code / 1048576).toFixed(1)} of code`);
let P = await open(DASH), c = await card(P);
ok('the folder opens as the game by itself: its name on the card and on the tab, nothing of the studio on the page', P.went && c.on === 'address' && c.card && c.shown === 'Dockside dash' && c.title === 'Dockside dash' && c.things === world.order.length && c.studio.length === 0 && c.mode === 'edit', JSON.stringify(c));
ok('it asked nothing of anywhere else but its fonts, found every file it asked for, and says nothing is wrong', [...P.outside.keys()].every((h) => /fonts\.(googleapis|gstatic)\.com$/.test(h)) && !served.some((s) => s.startsWith('404')) && P.quiet().length === 0, JSON.stringify([[...P.outside.keys()], served.filter((s) => s.startsWith('404')), P.quiet().slice(0, 3)]));
ok('the browser\u2019s own kept world is left alone', c.kept === null);
await P.page.click('#playerGo'); await wait(600); await P.frame(); await P.frame();
let g = await P.ev(() => { const st = window.__studio, G = st.scene.game, E = window.__arcadia; E.input.auto = [1, 0]; E.simulate(2); E.input.auto = null; const h = G.hud(); return { mode: st.scene.mode, status: h.status, x: +G.at(G.player)[0].toFixed(2), models: E.entities.filter((e) => e.def && e.def.mesh).length, bare: E.entities.filter((e) => e.def && e.def.mesh && !(e.parts && e.parts.length)).length, card: st.player.state().card }; });
ok('Play plays it: the runner runs, and every model in it has arrived', g.mode === 'play' && g.status === 'playing' && !g.card && g.models > 5 && g.bare === 0 && served.some((s) => /^\/assets\/[a-z_]+\.json$/.test(s)), JSON.stringify(g));
await P.page.screenshot({ path: path.join(OUT, '01_dash_playing.png') });
// ---- it installs, and plays with the network gone
const inst = await P.ev(async () => { const link = document.querySelector('link[rel="manifest"]'), m = await (await fetch(link.href)).json(), reg = await navigator.serviceWorker.ready; return { name: m.name, short: m.short_name, display: m.display, icons: m.icons.length, sw: !!reg.active }; });
ok('it can be installed under its own name', inst.name === 'Dockside dash' && inst.short.length <= 12 && inst.display === 'standalone' && inst.icons >= 3 && inst.sw, JSON.stringify(inst));
await P.page.reload(); await P.live(); await wait(800);
up = false; await new Promise((r) => srv.close(r)).catch(() => {}); srv.closeAllConnections?.(); await P.page.setOfflineMode(true); const before = served.length;
await P.page.reload().catch(() => {}); const off = await P.live(); c = off ? await card(P) : { boot: 'did not open' };
ok('with the network gone it still opens on its card', off && c.card && c.shown === 'Dockside dash' && served.length === before, JSON.stringify([off, c.shown, c.boot, served.length - before]));
if (off) { await P.page.click('#playerGo'); await wait(600); await P.frame(); g = await P.ev(() => { const st = window.__studio, G = st.scene.game, E = window.__arcadia; E.simulate(1); return { status: G.status, bare: E.entities.filter((e) => e.def && e.def.mesh && !(e.parts && e.parts.length)).length }; }); }
ok('and plays, with every model there', off && g.status === 'playing' && g.bare === 0, JSON.stringify(g));
await P.ctx.close(); srv.listen(PORT); await wait(200);

// ================================================================================================ a world given as a file
const MINE = path.join(OUT, 'mine'), text = path.join(OUT, 'my-world.json');
{ const { catalog } = await import(path.join(TREE, 'engine/world.js')), { template } = await import(path.join(TREE, 'games/index.js')), doc = template(template('keeper') ? 'keeper' : 'hamlet').make(catalog(man));
  doc.settings.game.title = 'Mine & "yours" <b>'; doc.settings.game.brief = 'A world that came as text.'; doc.entities[doc.order[0]].p = { ...doc.entities[doc.order[0]].p, nonsense: 12 }; fs.writeFileSync(text, JSON.stringify(doc)); }
const said2 = build(MINE, '--game', text), html2 = fs.readFileSync(path.join(MINE, 'index.html'), 'utf8');
ok('a world given as a file is built the same way, its name made safe for the page', /^"Mine & "yours" <b>" by itself/m.test(said2) && html2.includes('<title>Mine &amp; &quot;yours&quot; &lt;b&gt;</title>') && !/<title>[^<]*<b>/.test(html2), said2.trim().split('\n').pop().slice(0, 120));
P = await open(MINE); c = await card(P);
ok('and opens under the name it was given, shown as text', P.went && c.on === 'address' && c.shown === 'Mine & "yours" <b>' && c.title === 'Mine & "yours" <b>' && c.studio.length === 0 && P.quiet().length === 0 && !served.some((s) => s.startsWith('404')), JSON.stringify([c.shown, c.title, P.quiet().slice(0, 2), served.filter((s) => s.startsWith('404'))]));
await P.page.screenshot({ path: path.join(OUT, '02_given_as_text.png') }); await P.ctx.close();
let threw = ''; try { build(path.join(OUT, 'none'), '--game', 'no-such-thing'); } catch (e) { threw = String(e.stderr || e.message); }
ok('a name that is neither a file nor a template is refused in a sentence', /wants a world file or the id of a template; "no-such-thing" is neither/.test(threw) && !fs.existsSync(path.join(OUT, 'none', 'index.html')), threw.trim().split('\n').pop().slice(0, 140));

// ================================================================================================ a game with a mind, and one with its own track
const CIRCUIT = path.join(OUT, 'circuit'); build(CIRCUIT, '--game', 'circuit'); const cf = ls(CIRCUIT), ch = fs.readFileSync(path.join(CIRCUIT, 'index.html'), 'utf8');
ok('a game in which something learns takes the learning network with it, and its licence', cf.some((f) => /^vendor\/ruv-fann\/.*\.wasm$/.test(f)) && cf.some((f) => /^vendor\/ruv-fann\/LICEN/i.test(f)) && !ch.includes('arcadia:minds'), cf.filter((f) => f.startsWith('vendor/ruv-fann/')).join(' '));
const TRACKED = path.join(OUT, 'tracked'), wav = path.join(OUT, 'tune.wav'), text2 = path.join(OUT, 'tracked.json');
{ const n = 8000, buf = Buffer.alloc(44 + n * 2); buf.write('RIFF', 0); buf.writeUInt32LE(36 + n * 2, 4); buf.write('WAVEfmt ', 8); buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(1, 22); buf.writeUInt32LE(8000, 24); buf.writeUInt32LE(16000, 28); buf.writeUInt16LE(2, 32); buf.writeUInt16LE(16, 34); buf.write('data', 36); buf.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) buf.writeInt16LE(Math.round(Math.sin(i * 0.3) * 6000), 44 + i * 2); fs.writeFileSync(wav, buf);
  const { catalog } = await import(path.join(TREE, 'engine/world.js')), { template } = await import(path.join(TREE, 'games/index.js')), doc = template('dash').make(catalog(man)); doc.settings.sound.track = 'My tune'; fs.writeFileSync(text2, JSON.stringify(doc)); }
const note = build(path.join(OUT, 'untracked'), '--game', text2), said3 = build(TRACKED, '--game', text2, '--track', wav), th = fs.readFileSync(path.join(TRACKED, 'index.html'), 'utf8');
ok('a world that names a track of its own is exported with it when it is given, and says so when it is not', /asks for its own track, "My tune"/.test(note) && !/asks for its own track/.test(said3) && th.includes('<meta name="arcadia:track" content="track.wav">') && fs.existsSync(path.join(TRACKED, 'track.wav')) && JSON.parse(fs.readFileSync(path.join(TRACKED, 'build.json'), 'utf8')).game.track === 'track.wav', note.trim().split('\n')[0].slice(0, 140));
P = await open(TRACKED); await P.page.click('#playerGo'); await wait(1500); await P.frame();
const heard = await P.ev(async () => { for (let i = 0; i < 40 && !performance.getEntriesByType('resource').some((r) => /track\.wav$/.test(r.name)); i++) await new Promise((r) => setTimeout(r, 100)); return { asked: performance.getEntriesByType('resource').some((r) => /track\.wav$/.test(r.name)), toast: document.getElementById('toast').textContent, mode: window.__studio.scene.mode }; });
ok('and in play the page asks for that track and does not say it is missing', heard.mode === 'play' && (heard.asked || served.includes('/track.wav')) && !/does not have/.test(heard.toast), JSON.stringify([heard, served.includes('/track.wav')]));
await P.ctx.close();

const logs = all.flat().filter((l) => !/fonts\.g|net::ERR_FAILED|ERR_BLOCKED_BY_CLIENT|ERR_INTERNET_DISCONNECTED/.test(l));
console.log(`${pass} passed, ${fail} failed`); console.log(logs.length ? [...new Set(logs)].slice(0, 8).join('\n') : 'no errors or warnings logged');
await browser.close(); srv.close(); process.exit(fail ? 1 : 0);

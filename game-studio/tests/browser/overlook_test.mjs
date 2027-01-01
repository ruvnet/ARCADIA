// The overlook and creative styles, in the page: the template opens with its land beyond the edge and its three people in robes;
// the inspector's Style row changes how the whole picture is finished, in one step; the picture really is finished differently
// (measured from what is drawn); in play the figures move on twos and what hangs loose on them swings.
//   node overlook_test.mjs <outDir> [phone]        Headless Chrome with software WebGPU, loop stopped (?still).
import puppeteer from 'puppeteer-core';
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
const ROOT = process.env.ROOT || decodeURIComponent(new URL('../..', import.meta.url).pathname).replace(/\/$/, ''), PAGE = process.env.PAGE || 'studio.html', PORT = 9500 + Math.floor(Math.random() * 90), OUT = process.argv[2] || '/tmp/arcadia-overlook', PHONE = process.argv[3] === 'phone';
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
const play = async (on) => { await ev(async (on) => { const st = window.__studio; st.setPlay(on); for (let i = 0; i < 300 && (st.scene.mode === 'play') !== on; i++) await new Promise((r) => setTimeout(r, 100)); const body = await import('./engine/figure/body.js'); for (let i = 0; i < 2400 && body.stillBuilding() > 0; i++) await new Promise((r) => setTimeout(r, 100)); }, on); await frame(); await frame(); };
// what is drawn, measured: the picture brought down to 64 by 40 and summed up (how light, how coloured, how much of it is nearly black)
const seen = () => ev(async () => { const E = window.__arcadia; await E.capture(2); const url = await E.capture(), im = new Image(); im.src = url; await im.decode(); const c = document.createElement('canvas'); c.width = 64; c.height = 40; const g = c.getContext('2d'); g.drawImage(im, 0, 0, 64, 40);
  const d = g.getImageData(0, 0, 64, 40).data; let lum = 0, sat = 0, dark = 0; for (let i = 0; i < d.length; i += 4) { const l = 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]; lum += l; sat += Math.max(d[i], d[i + 1], d[i + 2]) - Math.min(d[i], d[i + 1], d[i + 2]); if (l < 40) dark++; }
  const n = d.length / 4; return { lum: +(lum / n).toFixed(1), sat: +(sat / n).toFixed(1), dark: +(dark / n).toFixed(3) }; });
const style = (id) => ev((id) => { document.querySelector(`#styles [data-style="${id}"]`).click(); }, id);
const look = () => ev(() => { const E = window.__arcadia, L = E.look, P = E.three.pipe; return { style: window.__studio.store.doc.settings.look.style, ink: +L.ink.toFixed(3), band: +L.band.toFixed(3), paint: +L.paint.toFixed(3), halftone: +L.halftone.toFixed(3), paper: +L.paper.toFixed(3), twos: !!L.twos, fade: +(L.grade?.fade ?? 0).toFixed(3), sat: +(L.grade?.saturation ?? 1).toFixed(3), traced: !!P.traced, inked: !!P.inked, built: !!P.parts.trace, tier: E.tier }; });

await page.goto(`http://127.0.0.1:${PORT}/${PAGE}?still&welcome=0${Q}`); await live();
await ev(async () => { const st = window.__studio; st.startFrom('overlook'); await new Promise((r) => setTimeout(r, 900)); const body = await import('./engine/figure/body.js'); for (let i = 0; i < 2400 && body.stillBuilding() > 0; i++) await new Promise((r) => setTimeout(r, 100)); });
await frame(); await frame();

// ---- the template
const t = await ev(() => { const st = window.__studio, E = window.__arcadia, d = st.store.doc, T = E.terrain, tower = st.store.list().find((e) => e.name === 'Town tower'), figs = st.store.list().filter((e) => e.kind.startsWith('figure:'));
  const tri = (m) => (m ? (m.geometry.index ? m.geometry.index.count : m.geometry.attributes.position.count) / 3 : 0), ground = E.statics.find((s) => s.vista);
  return { name: d.meta.name, style: d.settings.look.style, vista: d.settings.ground.vista, size: d.settings.ground.size, land: d.settings.ground.land, people: Object.keys(d.characters).sort(), figs: figs.map((e) => e.kind).sort(), player: figs.filter((e) => e.c.player).map((e) => e.kind),
    reach: T.reach, cells: T.cells, groundTris: ground ? tri(ground.mesh) : 0, vistaTris: ground ? tri(ground.vista) : 0, town: T.places.town.map((v) => Math.round(v)), towerY: tower ? tower.pos[1] : null, townY: +T.heightAt(...T.places.town).toFixed(2), far: Math.round(E.far), brink: +T.heightAt(0, -26).toFixed(1), middle: T.heightAt(0, 0),
    made: figs.every((e) => { const n = st.scene.nodes.get(e.id), f = n && (n.fig || n.hero); return !!f; }) }; });
ok('The overlook opens: its own style, a land with a vista, and three people who are characters of the world', t.name === 'The overlook' && t.style === 'traced' && t.land === 'overlook' && t.vista === 1100 && JSON.stringify(t.people) === '["pilgrim","roamer","scholar"]' && JSON.stringify(t.figs) === '["figure:pilgrim","figure:roamer","figure:scholar"]' && t.player.join() === 'figure:roamer' && t.made, JSON.stringify([t.name, t.style, t.people, t.player]));
ok('the land goes on beyond the ground that is stood on: drawn out to its reach, the ground itself kept fine', t.reach === t.size / 2 + t.vista && t.cells === 208 && t.groundTris > 80000 && t.vistaTris > 30000 && t.vistaTris < 90000 && t.far > t.reach * 1.4, JSON.stringify({ reach: t.reach, cells: t.cells, ground: t.groundTris, vista: t.vistaTris, far: t.far }));
ok('the middle is level, the brink falls sheer in front, and the town stands on its tableland far out on the vista', t.middle === 0 && t.brink < -12 && Math.hypot(...t.town) > 700 && Math.abs(t.towerY - t.townY) < 0.02 && t.townY > -70 && t.townY < -58, JSON.stringify({ brink: t.brink, town: t.town, towerY: t.towerY }));
await shot('01_editor.png');

// ---- the Style row
if (PHONE) { await ev(() => document.querySelector('#dock [data-panel="pInspect"]')?.click()); await wait(500); }      // (on a phone the inspector is a sheet)
await ev(() => document.querySelector('#worldTabs [data-tab="look"]')?.click()); await wait(150);
await frame();
const row = await ev(() => { const b = [...document.querySelectorAll('#styles button')], box = document.getElementById('styleSet'), r = box ? box.getBoundingClientRect() : null;
  return { n: b.length, ids: b.map((x) => x.dataset.style), pressed: b.filter((x) => x.getAttribute('aria-pressed') === 'true').map((x) => x.dataset.style), about: document.getElementById('styleAbout')?.textContent || '', amount: !!document.querySelector('#styleSet input'), within: r ? b.every((x) => { const q = x.getBoundingClientRect(); return q.left >= r.left - 1 && q.right <= r.right + 1; }) : false }; });
ok('the inspector has a Style row: eight styles by name, the world\u2019s own pressed, a line about it, and how much of it', row.n === 8 && row.ids.join() === 'plain,film,traced,painted,comic,inkwash,sketch,noir' && row.pressed.join() === 'traced' && /rotoscope/i.test(row.about) && row.amount && row.within, JSON.stringify(row));
const l0 = await look();
ok('the world\u2019s style is what the engine is told: ink, bands, a brush, figures on twos; and the tracing pass is built for it', l0.ink > 0.8 && l0.band > 0.8 && l0.paint > 0.6 && l0.twos && l0.halftone === 0 && l0.traced && l0.inked && l0.built, JSON.stringify(l0));
const sTraced = await seen();
await style('sketch'); await frame(); const l1 = await look(), sSketch = await seen(), undoN = await ev(() => window.__studio.store.undoStack.length);
ok('a tap changes the style: Sketch is a pale drawing on paper, and the picture really is paler and nearly without colour', l1.style === 'sketch' && l1.fade > 0.5 && l1.paper > 0.5 && l1.sat < 0.1 && sSketch.lum > sTraced.lum + 25 && sSketch.sat < sTraced.sat * 0.45, JSON.stringify({ traced: sTraced, sketch: sSketch }));
await shot('02_sketch.png');
await style('noir'); await frame(); const sNoir = await seen(), l2 = await look();
ok('Noir is black and white with more of the picture in the dark', l2.style === 'noir' && l2.sat === 0 && sNoir.sat < 3 && sNoir.dark > sTraced.dark, JSON.stringify(sNoir));
await style('comic'); await frame(); const l3 = await look(), sComic = await seen();
ok('Comic lays dots in the shade and brightens the colour', l3.halftone > 0.8 && l3.ink === 1 && sComic.sat > sTraced.sat, JSON.stringify([l3.halftone, sComic]));
await shot('03_comic.png');
await style('painted'); await frame(); const l4 = await look();
ok('Painted runs colours together and draws no lines: the picture is brushed but not measured for ink', l4.paint === 1 && l4.ink === 0 && l4.traced && !l4.inked && l4.built && !l4.twos, JSON.stringify(l4));
await style('plain'); await frame(); const l5 = await look(), sPlain = await seen(), noAmount = await ev(() => !document.querySelector('#styleSet input'));
ok('Plain lays nothing over the picture: no tracing pass at all, and nothing to say how much of', l5.style === 'plain' && !l5.traced && !l5.built && l5.ink === 0 && l5.fade === 0 && l5.sat === Math.round(l5.sat * 1000) / 1000 && noAmount, JSON.stringify(l5));
await shot('04_plain.png');
const steps = await ev(() => { const st = window.__studio, n = st.store.undoStack.length; st.store.undo(); return { n, now: st.store.doc.settings.look.style }; }); await frame();
const pressedNow = await ev(() => document.querySelector('#styles [aria-pressed="true"]')?.dataset.style);
ok('each change of style is one step: Undo takes Plain back to Painted, and the row follows', steps.n === undoN + 4 && steps.now === 'painted' && pressedNow === 'painted', JSON.stringify([undoN, steps, pressedNow]));
await style('comic'); await ev(() => window.__studio.store.apply([{ op: 'set', id: 'world', path: 'settings.look.styleAmount', value: 0.5 }], { label: 'half' })); await frame(); const l6 = await look();
ok('how much of it: at half, a style is laid on half as strongly, and figures no longer move on twos', Math.abs(l6.halftone - 0.425) < 0.002 && Math.abs(l6.ink - 0.5) < 0.002 && !l6.twos, JSON.stringify(l6));
await ev(() => window.__studio.store.apply([{ op: 'set', id: 'world', path: 'settings.look.styleAmount', value: 1 }, { op: 'set', id: 'world', path: 'settings.look.style', value: 'traced' }], { label: 'back' })); await frame();

// ---- in play: on twos, and what hangs loose
if (PHONE) { await ev(() => document.querySelector('#pInspect [data-close]')?.click()); await wait(400); }
await play(true);
const bonesOf = () => ev(() => { const st = window.__studio, E = window.__arcadia, B = st.scene.hero?.body3; if (!B) return null; const by = Object.fromEntries(B.bones.map((b) => [b.name, b])), out = [];
  for (let i = 0; i < 24; i++) { E.advance(1 / 60); const q = by.upperArmL.quaternion, c = by.cape3.rotation, c1 = by.cape1.rotation; out.push({ arm: [q.x, q.y, q.z, q.w].map((v) => +v.toFixed(5)).join(), cape3: +c.x.toFixed(4), cape1x: +c1.x.toFixed(4), cape1z: +c1.z.toFixed(4) }); }
  return { n: B.bones.length, loose: B.loose, poses: new Set(out.map((o) => o.arm)).size, capes: new Set(out.map((o) => o.cape3)).size, cape1x: out.reduce((s, o) => s + o.cape1x, 0) / out.length, cape1z: out.reduce((s, o) => s + o.cape1z, 0) / out.length, swing: Math.max(...out.map((o) => o.cape3)) - Math.min(...out.map((o) => o.cape3)), yaw: +B.root.rotation.y.toFixed(3) }; });
const g = await ev(() => { const G = window.__studio.scene.game; return G ? { status: G.status, quest: G.hud().quest?.text || '', player: G.player?.e.kind } : null; });
ok('it plays: the roamer is played, and the quest is to walk out to the cairn', !!g && g.status === 'playing' && /cairn/i.test(g.quest) && g.player === 'figure:roamer', JSON.stringify(g));
const b1 = await bonesOf();
ok('the roamer stands on the skeleton with its loose bones, and in this style is drawn afresh about twelve times a second', !!b1 && b1.n === 24 && b1.loose && b1.poses >= 4 && b1.poses <= 6 && b1.capes >= 4 && b1.capes <= 6, JSON.stringify(b1));
ok('the wind swings the cloak: it leans the way the wind blows across the wearer, and it moves', !!b1 && Math.abs(b1.cape1z) > 0.03 && b1.swing > 0.004 && b1.cape1x >= -0.031, JSON.stringify(b1));
await shot('05_play.png');
// walking: the cloak streams out behind (it turns about x by more than it did standing). Measured in still air, so that only the
// walking moves it: the wind's own push on the cloak changes with the way the walker faces and with the gust it is caught in,
// and a run that happened to stand in a gust and walk in a lull failed this check with nothing wrong.
await play(false);
await ev(() => window.__studio.store.apply([{ op: 'set', id: 'world', path: 'settings.look.wind', value: 0 }], { label: 'still air' })); await play(true);
const s1 = await bonesOf();
await page.mouse.click(W / 2, H / 2); await page.keyboard.down('KeyW'); await ev(() => window.__arcadia.advance(0.5)); const b2 = await bonesOf(); await page.keyboard.up('KeyW');
const walked = await ev(() => { const G = window.__studio.scene.game; return G.at(G.player).map((v) => +v.toFixed(2)); });
ok('walking, the cloak streams out behind its wearer', PHONE || (!!b2 && !!s1 && Math.abs(s1.cape1x) < 0.03 && b2.cape1x > s1.cape1x + 0.04 && walked[2] < -11.6), JSON.stringify({ standing: s1 && s1.cape1x, walking: b2 && b2.cape1x, at: walked }));
await play(false);
await ev(() => window.__studio.store.apply([{ op: 'set', id: 'world', path: 'settings.look.style', value: 'plain' }], { label: 'plain' })); await play(true);
const b3 = await bonesOf();
ok('in the plain style the same figure moves every frame', !!b3 && b3.poses >= 12, JSON.stringify(b3 && { poses: b3.poses, capes: b3.capes }));
await play(false);

console.log(`${pass} passed, ${fail} failed`); console.log(log.length ? [...new Set(log)].join('\n') : 'no errors or warnings logged');
await browser.close(); srv.close(); process.exit(fail ? 1 : 0);

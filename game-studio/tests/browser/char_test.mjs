// The character designer in the studio: design someone, see them on the bench, place them, play as them or against them.
// Headless Chrome with software WebGPU, loop stopped (?still).   node char_test.mjs <outDir> [phone]
import puppeteer from 'puppeteer-core';
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
const ROOT = process.env.ROOT || decodeURIComponent(new URL('../..', import.meta.url).pathname).replace(/\/$/, ''), PORT = 9900 + Math.floor(Math.random() * 90), OUT = process.argv[2] || '/tmp/arcadia-char', PHONE = process.argv[3] === 'phone';
const TYPES = { '.html': 'text/html', '.css': 'text/css', '.svg': 'image/svg+xml', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.jpg': 'image/jpeg', '.png': 'image/png', '.wasm': 'application/wasm' };
const srv = http.createServer((req, res) => { const p = path.normalize(path.join(ROOT, decodeURIComponent(req.url.split('?')[0]))); if (!p.startsWith(ROOT) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(404); res.end('nf'); return; } res.writeHead(200, { 'Content-Type': TYPES[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); fs.createReadStream(p).pipe(res); }).listen(PORT, '127.0.0.1');
fs.mkdirSync(OUT, { recursive: true });
const [W, H, DPR] = PHONE ? [390, 844, 2] : [1280, 800, 1];
const browser = await puppeteer.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', headless: true, protocolTimeout: 900000, args: ['--no-sandbox', '--enable-unsafe-webgpu', '--use-webgpu-adapter=swiftshader', '--enable-features=Vulkan', '--ignore-gpu-blocklist', `--window-size=${W},${H}`] });
const page = await browser.newPage(); await page.setViewport({ width: W, height: H, deviceScaleFactor: DPR, hasTouch: PHONE, isMobile: PHONE });
const log = []; page.on('console', (m) => { if (m.type() === 'error' || /^warn/.test(m.type())) log.push(`[${m.type()}] ${m.text().slice(0, 500)}`); }); page.on('pageerror', (e) => log.push('[pageerror] ' + String(e?.stack || e).slice(0, 700)));
await page.evaluateOnNewDocument(() => { try { localStorage.clear(); } catch {} });
await page.goto(`http://127.0.0.1:${PORT}/studio.html?still${process.env.Q || ""}`);
await page.waitForFunction('document.body.classList.contains("live") || document.getElementById("boot")?.classList.contains("failed")', { timeout: 150000 }).catch(async () => { console.log('never went live:', log.join('\n') || '(nothing logged)'); await browser.close(); srv.close(); process.exit(2); });
let pass = 0, fail = 0; const ok = (name, cond, detail = '') => { if (cond) { pass++; console.log('  ok  ', name, detail); } else { fail++; console.log('  FAIL', name, detail); } };
const ev = (fn, ...a) => page.evaluate(fn, ...a);
const frame = () => ev(async () => { const E = window.__arcadia; E.simulate(0.05); await E.capture(); });
const shot = async (name) => { await ev(async () => { const E = window.__arcadia; await E.capture(); const url = await E.capture(); let im = document.getElementById('__frame'); if (!im) { im = document.createElement('img'); im.id = '__frame'; im.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;z-index:0'; E.canvas.after(im); } im.src = url; await im.decode(); E.canvas.style.visibility = 'hidden'; }); await page.screenshot({ path: path.join(OUT, name + '.png') }); await ev(() => { document.getElementById('__frame')?.remove(); window.__arcadia.canvas.style.visibility = ''; }); };
const sim = (seconds, input = {}) => ev((s, i) => { const E = window.__arcadia; E.input.auto = i.move || null; E.input.held.a = !!i.a; E.input.held.b = !!i.b; E.simulate(s); E.input.auto = null; E.input.held.a = E.input.held.b = false; }, seconds, input);
const hud = () => ev(() => { const g = window.__studio.scene.game; return g ? g.hud() : null; });
const chips = () => ev(() => [...document.querySelectorAll('#hudTop .chip')].map((c) => c.textContent));
let lastChips = []; const chipsHave = (w) => lastChips.some((c) => c.startsWith(w));
const open = async (panel) => { if (PHONE) { const isOpen = await ev((p) => document.getElementById(p).classList.contains('open'), panel); if (!isOpen) await page.tap(`#dock [data-panel="${panel}"]`); } };

const tap = async ([x, y]) => { if (PHONE) await page.touchscreen.tap(x, y); else await page.mouse.click(x, y); };
const drag = async ([x0, y0], [x1, y1]) => { if (PHONE) { await page.touchscreen.touchStart(x0, y0); for (let i = 1; i <= 8; i++) await page.touchscreen.touchMove(x0 + (x1 - x0) * i / 8, y0 + (y1 - y0) * i / 8); await page.touchscreen.touchEnd(); } else { await page.mouse.move(x0, y0); await page.mouse.down(); await page.mouse.move(x1, y1, { steps: 8 }); await page.mouse.up(); } };

const settle = () => new Promise((r) => setTimeout(r, 900));
const shut = async () => { if (!PHONE) return; const id = await ev(() => document.querySelector('.panel.open')?.id || null); if (id) await page.tap(`#dock [data-panel="${id}"]`); };      // a sheet covers the lower view on a phone: put it away before touching the model       // the fine build follows the rough one after a pause

const D = (fn, ...a) => ev(fn, ...a);
const put = (path, value) => ev((path, value) => { const row = document.querySelector(`#insp [data-path="${path}"]`), inp = row.querySelector('input[type=number], input[type=color], input[type=text], select'); inp.value = String(value); inp.dispatchEvent(new Event('input', { bubbles: true })); inp.dispatchEvent(new Event('change', { bubbles: true })); return true; }, path, value);
const benchBody = () => ev(() => { const g = window.__arcadia.three.stage.children.find((o) => o.isGroup && o.children.some((c) => c.isSkinnedMesh)); return g ? { meshes: g.children.filter((c) => c.isSkinnedMesh).length, tris: g.children.filter((c) => c.isSkinnedMesh).reduce((s, m) => s + m.geometry.index.count / 3, 0), bones: g.children.find((c) => c.isSkinnedMesh).skeleton.bones.length } : null; });

// ---- the people shelf offers a new character
await ev(() => window.__studio.startFrom('meadow')); await frame();
await open('pAdd'); await ev(() => { [...document.querySelectorAll('#shelfTabs button')].find((b) => b.textContent === 'People').click(); });
let r = await ev(() => ({ fresh: !!document.getElementById('newCharacter'), from: document.querySelectorAll('#fromPerson option').length, tiles: document.querySelectorAll('#shelf button[data-kind]').length, files: window.__arcadia.people?.ids().length || 0 }));
ok('the People shelf offers a new character, or one to start from, beside Kawabe\u2019s people', r.fresh && r.from >= 13 && r.tiles === 4 + r.files, JSON.stringify(r));      // (wayfarer, villager, still one, the wanderer who arrives as a rigged file, and those who came as a surface: assets/people)

// ---- a new character on the bench
const rough = await ev(() => { document.getElementById('newCharacter').click(); const g = window.__arcadia.three.stage.children.find((o) => o.isGroup && o.children.some((c) => c.isSkinnedMesh)); return { tris: g.children.filter((c) => c.isSkinnedMesh).reduce((s, m) => s + m.geometry.index.count / 3, 0), fine: window.__studio.designer.body().made.fine }; }); await settle(); await frame();
r = await ev(() => { const S = window.__studio, d = S.designer, E = window.__arcadia; return { open: d.open, id: d.id, benched: E.benched, parts: [...document.querySelectorAll('#tree li.part')].map((li) => li.dataset.part).join(), presets: document.querySelectorAll('#shelf button[data-preset]').length, fields: document.querySelectorAll('#insp .f').length, bar: getComputedStyle(document.getElementById('cbench')).display, play: getComputedStyle(document.getElementById('bPlay')).display, inWorld: !!S.store.doc.characters['person-1'], kind: S.cat.kinds['figure:person-1']?.label, moves: [...document.querySelectorAll('#cbench [data-move]')].map((b) => b.dataset.move).join() }; });
const b0 = await benchBody();
ok('the designer takes the bench: the figure, six sections, people to start from, sliders', r.open && r.id === 'person-1' && r.benched && r.parts === 'body,face,hair,outfit,extras,abilities' && r.presets >= 13 && r.fields >= 12 && r.bar !== 'none' && r.play === 'none' && r.inWorld && r.kind === 'Person 1' && /idle,walk,run/.test(r.moves) && b0 && b0.meshes === 2 && b0.bones === 24 && b0.tris > 4000, JSON.stringify({ ...r, ...b0 }));
await page.waitForFunction(() => document.querySelectorAll('#shelf button[data-preset] img').length >= 9, { timeout: 240000 }).catch(() => {});
r = await ev(() => document.querySelectorAll('#shelf button[data-preset] img').length);
ok('each person to start from is pictured', r >= 9, String(r));
await new Promise((res) => setTimeout(res, 1500)); await frame(); const b1 = await benchBody(), fine = await ev(() => window.__studio.designer.body().made.fine);
ok('the figure is rough at once and fine when the hand rests', !rough.fine && fine && b1.tris > rough.tris * 2.5, `${rough.tris} -> ${b1.tris}`);
await shot('01_designer');

// ---- sliders change the document, one undo step each
await open('pInspect'); const before = await ev(() => JSON.stringify(window.__studio.store.doc.characters['person-1']));
await put('build.height', 1.9); await put('build.bulk', 0.8);
r = await ev(() => { const S = window.__studio, c = S.store.doc.characters['person-1']; return { h: c.build.height, bulk: c.build.bulk, undo: S.store.undoStack.length, label: S.store.undoStack.at(-1).label, rig: +S.designer.body().rig.height.toFixed(2) }; });
ok('height and build are sliders: the document, the skeleton and the undo history all follow', r.h === 1.9 && r.bulk === 0.8 && /Build of Person 1/.test(r.label) && r.rig === 1.9, JSON.stringify(r));
r = await ev(() => { const S = window.__studio; S.store.undo(); S.store.undo(); return JSON.stringify(S.store.doc.characters['person-1']); });
ok('two undos put the character back exactly', r === before);

// ---- hair, by picture
await ev(() => window.__studio.designer.show('hair')); await open('pAdd');
r = await ev(() => ({ tiles: [...document.querySelectorAll('#shelf button[data-option]')].map((b) => b.dataset.option).join(), on: document.querySelector('#shelf button[aria-pressed="true"]')?.dataset.option }));
ok('the hair section offers every style as a tile, the current one marked', r.tiles.split(',').length === 14 && r.on === 'short', JSON.stringify(r));
await page.waitForFunction(() => document.querySelectorAll('#shelf button[data-option] img').length >= 12, { timeout: 240000 }).catch(() => {});
r = await ev(() => document.querySelectorAll('#shelf button[data-option] img').length);
ok('and pictures each style on this very head', r === 12, String(r));
await ev(() => document.querySelector('#shelf button[data-option="afro"]').click()); await settle(); await frame();
r = await ev(() => ({ style: window.__studio.store.doc.characters['person-1'].hair.style, on: document.querySelector('#shelf button[aria-pressed="true"]')?.dataset.option, brief: document.querySelector('#tree li[data-part="hair"] small').textContent }));
ok('a tap on a tile changes the hair', r.style === 'afro' && r.on === 'afro' && r.brief === 'afro', JSON.stringify(r));
await shot('02_hair');

// ---- outfit and colours
await ev(() => { window.__studio.designer.show('outfit'); document.querySelector('#shelf button[data-option="jacket"]').click(); }); await open('pInspect'); await put('colors.top', '#3d6a8a'); await put('outfit.neck', 'scarf');
r = await ev(() => { const c = window.__studio.store.doc.characters['person-1']; return { top: c.outfit.top, col: c.colors.top, neck: c.outfit.neck }; });
ok('the outfit: a jacket, its colour, a scarf', r.top === 'jacket' && r.col === '#3d6a8a' && r.neck === 'scarf', JSON.stringify(r));

// ---- what they carry: a model of this world
r = await ev(async () => { const S = window.__studio, { sample } = await import('./engine/model/index.js'); S.store.apply([{ op: 'set', id: 'world', path: 'models.sword', value: sample('sword') }], { label: 'A sword' }); S.designer.show('extras'); const t = document.querySelector('#shelf button[data-wear="sword"]'); t.click(); const c = S.store.doc.characters['person-1']; return { tile: !!t, extras: c.extras.length, wear: c.extras[0]?.wear, card: document.querySelectorAll('#insp .extra').length }; });
ok('a model made in this world can be carried: it appears in the shelf, and a tap puts it in the hand', r.tile && r.extras === 1 && r.wear === 'hand' && r.card === 1, JSON.stringify(r));
await settle(); await new Promise((res) => setTimeout(res, 1500)); await ev(() => window.__studio.designer.frame(false)); await frame(); await shot('03_armed');

// ---- abilities, and Done: it stands in the world as what it was made to be
await ev(() => { window.__studio.designer.show('abilities'); document.querySelector('#shelf button[data-role="chases"]').click(); });
r = await ev(() => { const a = window.__studio.store.doc.characters['person-1'].abilities; return { role: a.role, bot: a.bot, on: document.querySelector('#shelf button[aria-pressed="true"]')?.dataset.role }; });
ok('abilities: one tap makes them a bot that chases', r.role === 'bot' && r.bot === 'chase' && r.on === 'chases', JSON.stringify(r));
r = await ev(() => { const S = window.__studio, n0 = S.store.list().length; document.getElementById('cbenchDone').click(); const e = S.store.list().find((x) => x.kind === 'figure:person-1'); return { placed: S.store.list().length - n0, c: e && Object.keys(e.c).sort().join(), mode: e?.c.bot?.mode, designing: document.body.classList.contains('designing'), world: window.__arcadia.three.world.visible, id: e?.id }; });
ok('Done stands them in the world as a figure with those behaviours', r.placed === 1 && r.c === 'bot,health,walk' && r.mode === 'chase' && !r.designing && r.world, JSON.stringify(r));
const placed = r.id; await new Promise((res) => setTimeout(res, 2500)); await frame(); await shot('04_placed');

// ---- open them again from the world; make them the player; those placed follow
r = await ev((id) => { const S = window.__studio; S.scene.select(id); const b = document.getElementById('editCharacter'); b?.click(); S.designer.show('abilities'); document.querySelector('#shelf button[data-role="player"]').click(); const e = S.store.get(id); return { button: !!b, open: S.designer.open, c: Object.keys(e.c).sort().join(), players: S.store.list().filter((x) => x.c?.player).map((x) => x.kind).join(), label: S.store.undoStack.at(-1).label }; }, placed);
ok('a placed character opens from the inspector, and those already placed take up a change of abilities', r.button && r.open && r.c === 'health,player,walk' && r.players === 'figure:person-1', JSON.stringify(r));
await ev(() => window.__studio.designer.exit());

// ---- play as them
await ev(() => window.__studio.setPlay(true)); await sim(0.3); const p0 = await ev(() => { const g = window.__studio.scene.game; return { id: g.player?.id, at: g.at(g.player), made: !!window.__studio.scene.hero?.body3?.made, armed: !!window.__studio.scene.hero?.armed }; });
await sim(1.4, { move: [0, 1] }); const p1 = await ev(() => { const g = window.__studio.scene.game; return g.at(g.player); });
ok('pressing Play, the person plays as the character they designed, and it walks', p0.id === placed && p0.made && Math.hypot(p1[0] - p0.at[0], p1[2] - p0.at[2]) > 2, JSON.stringify({ ...p0, moved: +Math.hypot(p1[0] - p0.at[0], p1[2] - p0.at[2]).toFixed(2) }));
await ev(() => { const E = window.__arcadia; Object.assign(E.cam, { dist: 4.2, pitch: 0.18 }); }); await sim(0.4, { move: [0, 1] }); await shot('05_play'); await ev(() => window.__studio.setPlay(false));

// ---- start from someone; surprise me; delete and undo
await open('pAdd');
r = await ev(async () => { const S = window.__studio, d = S.designer; if (!document.getElementById('fromPerson')) [...document.querySelectorAll('#shelfTabs button')].find((b) => b.textContent === 'People')?.click(); const sel = document.getElementById('fromPerson'); sel.value = 'knight'; sel.dispatchEvent(new Event('change', { bubbles: true })); await new Promise((res) => setTimeout(res, 600)); const a = JSON.stringify(d.doc()); document.getElementById('cbenchDice').click(); const b = JSON.stringify(d.doc()); return { id: d.id, hat: JSON.parse(a).hair.hat, name: d.doc().name, changed: a !== b, sameName: JSON.parse(b).name === JSON.parse(a).name }; });
ok('a character can start from one of nine people, and Surprise me makes someone new with the same name', r.id === 'person-2' && r.hat === 'helmet' && r.name === 'Knight' && r.changed && r.sameName, JSON.stringify(r));
await settle(); await frame(); await shot('06_surprise');
r = await ev(() => { const S = window.__studio, d = S.designer; d.exit(); const n0 = S.store.list().length, had = !!S.store.doc.characters['person-2']; d.enter('person-2'); document.getElementById('characterDelete').click(); const gone = !S.store.doc.characters['person-2'] && !S.cat.kinds['figure:person-2'], n1 = S.store.list().length; S.store.undo(); return { had, gone, removed: n0 - n1, back: !!S.store.doc.characters['person-2'] && S.store.list().length === n0 && !!S.cat.kinds['figure:person-2'] }; });
ok('deleting a character takes those placed with it, and one undo brings them back', r.had && r.gone && r.removed === 1 && r.back, JSON.stringify(r));

// ---- Claude's door
r = await ev(async () => { const S = window.__studio, T = Object.fromEntries(S.chat.tools.map((t) => [t.name, t])), g = await T.characters.execute({}), one = await T.characters.execute({ id: 'person-1' }), start = await T.characters.execute({ id: 'elder' });
  const done = await T.apply.execute({ label: 'A gate guard', ops: [{ op: 'set', id: 'world', path: 'characters.guard', value: { name: 'Gate guard', hair: { style: 'crop', hat: 'helmet' }, outfit: { top: 'armour' }, abilities: { role: 'bot', bot: 'guard', hp: 6 } } }, { op: 'add', entity: { kind: 'figure:guard', pos: [4, 0, 4] } }] });
  let bad = ''; try { await T.apply.execute({ ops: [{ op: 'set', id: 'world', path: 'characters.wayfarer', value: { name: 'x' } }] }); } catch (e) { bad = e.message; }
  const e = S.store.get(done.added[0]); return { sections: Object.keys(g.fields).join(), hair: /afro/.test(g.fields.hair['hair.style']), here: Object.keys(g.characters_here).join(), placed: one.placed, startFrom: start.character.name + ':' + start.here, kind: e.kind, c: Object.keys(e.c).sort().join(), mode: e.c.bot.mode, hp: e.c.health.hp, top: S.store.doc.characters.guard.outfit.top, height: S.store.doc.characters.guard.build.height, bad: bad.slice(0, 70) }; });
ok('Claude has the same door: it reads how people are designed, sets one, places it as a bot; a reserved name is refused', r.sections === 'body,face,hair,outfit,abilities' && r.hair && /person-1/.test(r.here) && r.placed === 1 && r.startFrom === 'Elder:false' && r.kind === 'figure:guard' && r.c === 'bot,health,walk' && r.mode === 'guard' && r.hp === 6 && r.top === 'armour' && r.height === 1.62 && r.bad.length > 10, JSON.stringify(r));

console.log(`${pass} passed, ${fail} failed`); console.log(log.length ? log.join('\n') : 'no errors or warnings logged');
await browser.close(); srv.close(); process.exit(fail ? 1 : 0);

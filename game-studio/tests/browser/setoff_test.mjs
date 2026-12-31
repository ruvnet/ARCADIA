// One thing setting off another, in the page: the Lock and key template in the editor (a hidden key, a door that waits, names
// that are checked as they are typed) and played through by a bot (the plate slides the door, the knot's defeat brings the key,
// the key is carried and opens the gate). Also what only the page can get wrong: a hidden thing must not be an unseen wall.
//   node setoff_test.mjs <outDir> [phone]        Headless Chrome with software WebGPU, loop stopped (?still).
import puppeteer from 'puppeteer-core';
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
const ROOT = process.env.ROOT || decodeURIComponent(new URL('../..', import.meta.url).pathname).replace(/\/$/, ''), PAGE = process.env.PAGE || 'studio.html', PORT = 9300 + Math.floor(Math.random() * 90), OUT = process.argv[2] || '/tmp/arcadia-setoff', PHONE = process.argv[3] === 'phone';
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
const play = async (on) => { await ev(async (on) => { const st = window.__studio; st.setPlay(on); for (let i = 0; i < 300 && (st.scene.mode === 'play') !== on; i++) await new Promise((r) => setTimeout(r, 100)); }, on); await frame(); await frame(); };
const chips = () => ev(() => [...document.querySelectorAll('#hudTop .chip')].map((c) => c.textContent));
// where things stand: by name -> { there (in the document), gone, why, hidden (not drawn), solid (its body is in the world), pos }
const state = (...names) => ev((names) => { const st = window.__studio, G = st.scene.game, out = {};
  for (const name of names) { const e = st.store.list().find((x) => x.name === name), n = e && st.scene.nodes.get(e.id), T = e && G ? G.things.get(e.id) : null, ent = n && (n.ent || n.fig), b = ent && ent.body, t = b ? b.translation() : null;
    out[name] = e ? { inGame: !!T, gone: T ? !!T.gone : null, why: T ? T.why || null : null, hidden: ent ? !!ent.hidden : null, solid: b ? b.isEnabled() : null, pos: t ? [t.x, t.y, t.z].map((v) => +v.toFixed(3)) : null } : null; }
  return out; }, names);
const game = () => ev(() => { const G = window.__studio.scene.game; if (!G) return null; const h = G.hud(); return { status: G.status, reason: G.reason, step: G.step, time: +G.time.toFixed(2), has: h.has, say: h.say, quest: h.quest, pos: G.at(G.player).map((v) => +v.toFixed(2)), types: G.events.map((e) => e.type) }; });
// the quest bot at the controls (tools/bots.mjs), until the quest has reached a step, the game has ended, or the seconds run out
const bot = (untilStep, seconds = 20) => ev(async (untilStep, seconds) => { const B = await import('/tools/bots.mjs'), E = window.__arcadia, G = window.__studio.scene.game, hands = (window.__hands = window.__hands && window.__hands.for === G ? window.__hands : { for: G, fn: B.questerBot() }).fn; E.blind = true;
  for (let n = 0; n < seconds * 60 && G.status === 'playing' && G.step < untilStep; n++) { E.cam.yaw = 0; const o = hands(G, G.time) || {}; E.input.auto = o.move || null; E.input.held.a = !!o.a; E.input.held.b = !!o.b; E.simulate(1 / 60); }
  E.blind = false; E.input.auto = null; E.input.held.a = E.input.held.b = false; E.simulate(1 / 60); await E.capture(); return { status: G.status, step: G.step, time: +G.time.toFixed(2) }; }, untilStep, seconds);
const hudSay = () => ev(() => { const s = document.getElementById('hudSay'); return s.hidden ? null : s.textContent; });

await page.goto(`http://127.0.0.1:${PORT}/${PAGE}?still&q=low&welcome=0${Q}`); await live(); await wait(500);
const has = await ev(async () => { const T = (await import('./games/index.js')).TEMPLATES, t = T.find((x) => x.id === 'lock'); if (!t) return null; const r = await fetch(t.thumb); return { name: t.name, kind: t.kind, bot: t.bot, thumb: r.ok, n: T.length }; });
ok('Lock and key is among the templates, a game with a picture', has && has.kind === 'game' && has.bot === 'quester' && has.thumb, JSON.stringify(has));
await ev(async () => { window.__studio.startFrom('lock'); await new Promise((r) => setTimeout(r, 900)); }); await frame();

// ================================================================================================ 1. in the editor
let s = await state('Key', 'Door', 'Gate', 'Plate', 'Knot');
ok('in the editor the key is hidden: it is in the document, and not drawn', s.Key && s.Key.hidden === true && s.Door.hidden === false && s.Gate.hidden === false, JSON.stringify(s.Key));
const tree = await ev(() => { const st = window.__studio, id = st.store.list().find((e) => e.name === 'Key').id, li = document.querySelector(`#tree li[data-id="${id}"]`); return li ? { off: li.classList.contains('off'), eye: li.querySelector('.eye')?.textContent } : null; });
ok('the Scene list shows it with its eye off', tree && tree.off && tree.eye === 'off', JSON.stringify(tree));
// what the inspector shows for a thing: its Place fields, and each behaviour's labels, values and warnings
const inspect = (name) => ev(async (name) => { const st = window.__studio, e = st.store.list().find((x) => x.name === name); st.scene.select(e.id); await new Promise((r) => setTimeout(r, 250)); const box = document.getElementById('insp');
  const field = (root, label) => { const f = [...root.querySelectorAll('.f')].find((x) => (x.querySelector('label')?.textContent || '').trim().toLowerCase().startsWith(label.toLowerCase())); const c = f && f.querySelector('input, select, textarea'); return c ? (c.type === 'checkbox' ? c.checked : c.value) : undefined; };
  const comps = Object.fromEntries([...box.querySelectorAll('.comp')].map((c) => [c.dataset.comp, { labels: [...c.querySelectorAll('.f > label')].map((l) => l.textContent.trim()), warns: [...c.querySelectorAll('.warns .hint')].map((p) => p.textContent), thing: field(c, 'Thing'), needs: field(c, 'Needs'), waits: field(c, 'Waits'), once: field(c, 'Once'), then: field(c, 'Then'), action: field(c, 'Action') }]));
  return { hidden: field(box, 'Hidden'), note: document.getElementById('hiddenNote')?.textContent || null, comps }; }, name);
let ins = await inspect('Key');
ok('the inspector says the key is hidden, and what that means', ins.hidden === true && /in no game unless something brings it/.test(ins.note || ''), JSON.stringify([ins.hidden, ins.note]));
ins = await inspect('Plate'); const trig = ins.comps.trigger;
ok('the plate\u2019s Trigger sets going the Door, with Thing, Needs and Locked to write in, and nothing to warn of', trig && trig.action === 'sets going' && trig.thing === 'Door' && ['Thing', 'Needs', 'Locked'].every((l) => trig.labels.includes(l)) && trig.warns.length === 0 && ins.hidden === false && ins.note === null, JSON.stringify(trig));
ins = await inspect('Door'); ok('the door Moves, waits, and goes once', ins.comps.mover && ins.comps.mover.waits === true && ins.comps.mover.once === true, JSON.stringify(ins.comps.mover));
ins = await inspect('Knot'); ok('the knot\u2019s defeat brings the Key', ins.comps.health && ins.comps.health.then === 'brings' && ins.comps.health.thing === 'Key', JSON.stringify(ins.comps.health));
ins = await inspect('Gate'); ok('the gate needs the Key', ins.comps.trigger && ins.comps.trigger.needs === 'Key' && ins.comps.trigger.action === 'takes away' && ins.comps.trigger.warns.length === 0, JSON.stringify(ins.comps.trigger));
// a wrong name, entered in the plate's Thing: the warning comes at once, without the inspector being drawn again (the field keeps the caret)
await inspect('Plate');
if (PHONE) { await ev(() => document.querySelector('#dock [data-panel="pInspect"]')?.click()); await wait(500); }      // (on a phone the inspector is a sheet: it has to be open for a field in it to hold the caret)
const typed = await ev(async () => { const card = document.querySelector('#insp .comp[data-comp="trigger"]'), f = [...card.querySelectorAll('.f')].find((x) => (x.querySelector('label')?.textContent || '').trim() === 'Thing'), inp = f.querySelector('input, textarea');
  inp.focus(); inp.value = 'Dor'; inp.dispatchEvent(new Event('change', { bubbles: true })); await new Promise((r) => setTimeout(r, 150));
  const same = document.activeElement === inp, warns = [...document.querySelectorAll('#insp .comp[data-comp="trigger"] .warns .hint')].map((p) => p.textContent), color = warns.length ? getComputedStyle(document.querySelector('#insp .comp[data-comp="trigger"] .warns .hint')).color : null, plain = getComputedStyle(document.querySelector('#insp .comp[data-comp="trigger"] > .hint')).color;
  inp.value = 'Door'; inp.dispatchEvent(new Event('change', { bubbles: true })); await new Promise((r) => setTimeout(r, 150));
  const after = [...document.querySelectorAll('#insp .comp[data-comp="trigger"] .warns .hint')].map((p) => p.textContent), doc = window.__studio.store.list().find((x) => x.name === 'Plate').c.trigger.thing; inp.blur(); return { same, warns, color, plain, after, doc }; });
ok('a name that nothing answers to is said under the behaviour as soon as it is entered, in the colour of a fault, and the caret stays', typed.same && typed.warns.length === 1 && /sets going "Dor", but nothing in the world has that name\.$/.test(typed.warns[0]) && typed.color !== typed.plain, JSON.stringify(typed));
ok('put right, the warning goes', typed.after.length === 0 && typed.doc === 'Door', JSON.stringify([typed.after, typed.doc]));
if (PHONE) { await page.screenshot({ path: path.join(OUT, '00_inspector.png') }); await ev(() => document.querySelector('#pInspect [data-close]')?.click()); await wait(400); }
await ev(() => window.__studio.scene.select(null)); await frame(); await shot('01_editor.png');

// ================================================================================================ 2. played through by the bot
await play(true); s = await state('Key', 'Door', 'Gate', 'Knot'); let g = await game(), c = await chips();
ok('play begins with the key waiting: gone, not drawn, its body out of the world', s.Key.inGame && s.Key.gone === true && s.Key.why === 'waits' && s.Key.hidden === true && s.Key.solid === false, JSON.stringify(s.Key));
ok('the door stands shut, and nothing is carried', Math.abs(s.Door.pos[0]) < 1e-3 && g.has === null && !c.some((t) => /^Carrying/.test(t)) && g.quest && g.quest.n === 1 && /stone plate/.test(g.quest.text), JSON.stringify([s.Door.pos, g.has, c, g.quest]));
let r = await bot(1, 12); g = await game(); const said = await hudSay();
ok('stepping on the plate sets the door going, and the quest moves on', r.step === 1 && g.types.includes('go') && g.types.indexOf('trigger') < g.types.indexOf('go') && /door is sliding open/.test(said || ''), JSON.stringify([r, said]));
await frame(0.6); s = await state('Door'); const mid = s.Door.pos[0]; await shot('02_door_sliding.png');
await frame(1.2); s = await state('Door'); g = await game();
ok('the door slides aside over a second and a half, and stays there', mid > 0.2 && mid < 3 && Math.abs(s.Door.pos[0] - 3.05) < 1e-2 && g.types.includes('stop'), JSON.stringify([mid, s.Door.pos]));
r = await bot(2, 14); s = await state('Key', 'Knot'); g = await game();
ok('breaking the knot brings the key: drawn now, and there to be taken', r.step === 2 && s.Knot.gone === true && s.Knot.why === 'defeated' && s.Key.gone === false && s.Key.hidden === false && s.Key.solid === true && g.types.indexOf('defeat') < g.types.indexOf('bring'), JSON.stringify([r, s]));
await frame(); await shot('03_key_brought.png');
r = await bot(3, 8); g = await game(); c = await chips(); s = await state('Key');
ok('the key is taken, and the HUD says it is carried', r.step === 3 && s.Key.gone === true && s.Key.why === 'picked' && JSON.stringify(g.has) === '["Key"]' && c.some((t) => /^Carrying\s*Key$/.test(t)), JSON.stringify([r, g.has, c]));
await frame(); await shot('04_carrying.png');
r = await bot(4, 14); g = await game(); c = await chips(); s = await state('Gate');
const end = await ev(() => ({ shown: !document.getElementById('hudEnd').hidden, head: document.querySelector('#hudEnd h3').textContent }));
ok('the gate takes the key and is gone; the shrine is reached and the game is won', g.status === 'won' && s.Gate.gone === true && s.Gate.why === 'away' && g.has === null && !c.some((t) => /^Carrying/.test(t)) && ['used', 'away', 'win'].every((t) => g.types.includes(t)) && g.types.indexOf('used') < g.types.indexOf('away') && end.shown, JSON.stringify([g.status, g.reason, s.Gate, c, end]));
await shot('05_won.png');
await play(false); s = await state('Key', 'Door', 'Gate', 'Knot');
ok('stopping puts everything back: the door shut, the gate and the knot standing, the key hidden', s.Key.hidden === true && Math.abs(s.Door.pos[0]) < 1e-3 && s.Gate.hidden === false && s.Knot.hidden === false && s.Gate.inGame === false, JSON.stringify(s));

// ================================================================================================ 3. locked, and what is hidden is not a wall
// a meadow, its wayfarer, and ahead of them: a hidden wall nothing brings (2.5 m), then a gate that needs a key they do not have (6 m)
const built = await ev(async () => { const st = window.__studio; st.startFrom('meadow'); await new Promise((r) => setTimeout(r, 700)); const me = st.store.list().find((e) => e.c?.player), yaw = (me.rot[1] || 0) * Math.PI / 180, at = (d) => [me.pos[0] + Math.sin(yaw) * d, 0, me.pos[2] + Math.cos(yaw) * d];
  const box = (name, d, o = {}) => ({ op: 'add', entity: { kind: 'shape:box', name, pos: at(d), rot: [0, me.rot[1], 0], body: 'fixed', p: { size: [5, 2.5, 0.2] }, ...o } });
  st.store.apply([box('Ghost wall', 2.5, { hidden: true }), box('Gate', 6, { c: { trigger: { reach: 2, action: 'takes away', thing: 'Gate', needs: 'Key', locked: 'It is locked.' } } }), { op: 'add', entity: { kind: 'item:star', name: 'Key', pos: [me.pos[0] + 30, 0, me.pos[2]], c: { pickup: { give: 'nothing' }, spin: {} } } }]);
  return { me: me.pos, yaw: me.rot[1] }; });
s = await state('Ghost wall'); const solidInEditor = s['Ghost wall'].solid;
await play(true); s = await state('Ghost wall', 'Gate');
ok('a hidden thing nothing brings is in no game, and its body is out of the world', s['Ghost wall'].inGame === false && s['Ghost wall'].solid === false && s['Ghost wall'].hidden === true, JSON.stringify([solidInEditor, s['Ghost wall']]));
const before = (await game()).pos;
await ev(async () => { const E = window.__arcadia; E.blind = true; E.input.auto = [0, 1]; for (let n = 0; n < 150; n++) { E.cam.yaw = 0; E.simulate(1 / 60); } E.input.auto = null; E.blind = false; E.simulate(1 / 60); await E.capture(); });
g = await game(); const went = Math.hypot(g.pos[0] - before[0], g.pos[2] - before[2]), say2 = await hudSay() || await ev(() => document.getElementById('toast').textContent); s = await state('Gate');
ok('the player walks through where the hidden wall is, and is held at the gate', went > 4.6 && went < 5.9, `went ${went.toFixed(2)} m of the 6 to the gate`);
ok('without its key the gate stays, and says it is locked', s.Gate.gone === false && say2 === 'It is locked.' && g.types.includes('locked') && !g.types.includes('away'), JSON.stringify([s.Gate, say2]));
await shot('06_locked.png');
await play(false);

console.log(`${pass} passed, ${fail} failed`); console.log(log.length ? [...new Set(log)].join('\n') : 'no errors or warnings logged');
await browser.close(); srv.close(); process.exit(fail ? 1 : 0);

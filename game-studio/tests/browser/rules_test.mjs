// Rules, in the page: The long night in the editor (waves that are hidden, a Timer and a Counter in the inspector, names checked
// as they are typed, a rule added by hand) and played (the bell brings each wave on its clock, the HUD says how long until
// the next and how many have fallen, the tally brings the rice cake, a bot holds the court to the end).
//   node rules_test.mjs <outDir> [phone]        Headless Chrome with software WebGPU, loop stopped (?still).
import puppeteer from 'puppeteer-core';
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
const ROOT = process.env.ROOT || decodeURIComponent(new URL('../..', import.meta.url).pathname).replace(/\/$/, ''), PAGE = process.env.PAGE || 'studio.html', PORT = 9400 + Math.floor(Math.random() * 90), OUT = process.argv[2] || '/tmp/arcadia-rules', PHONE = process.argv[3] === 'phone';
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
const has = await ev(async () => { const T = (await import('./games/index.js')).TEMPLATES, t = T.find((x) => x.id === 'night'); if (!t) return null; const r = await fetch(t.thumb); return { name: t.name, kind: t.kind, bot: t.bot, thumb: r.ok, n: T.length }; });
ok('The long night is among the templates, a game with a picture', has && has.kind === 'game' && has.bot === 'quester' && has.thumb, JSON.stringify(has));
await ev(async () => { window.__studio.startFrom('night'); await new Promise((r) => setTimeout(r, 900)); }); await frame();

// ================================================================================================ 1. in the editor
const waves = await ev(() => { const st = window.__studio, l = st.store.list().filter((e) => /^Wave \d$/.test(e.name || '')); return { n: l.length, hidden: l.filter((e) => e.hidden).length, drawn: l.filter((e) => { const n = st.scene.nodes.get(e.id), ent = n && (n.hero || n.ent || n.fig); return ent && !ent.hidden; }).length, off: l.filter((e) => document.querySelector(`#tree li[data-id="${e.id}"]`)?.classList.contains('off')).length }; });
ok('the twelve of the three waves are in the document, hidden: not drawn, their eyes off in the Scene list', waves.n === 12 && waves.hidden === 12 && waves.drawn === 0 && waves.off === 12, JSON.stringify(waves));
// what the inspector shows for a thing: each behaviour's labels, values and warnings
const inspect = (name) => ev(async (name) => { const st = window.__studio, e = st.store.list().find((x) => x.name === name); st.scene.select(e.id); await new Promise((r) => setTimeout(r, 250)); const box = document.getElementById('insp');
  const field = (root, label) => { const f = [...root.querySelectorAll('.f')].find((x) => (x.querySelector('label')?.textContent || '').trim().toLowerCase().startsWith(label.toLowerCase())); const c = f && f.querySelector('input, select, textarea'); return c ? (c.type === 'checkbox' ? c.checked : c.value) : undefined; };
  return Object.fromEntries([...box.querySelectorAll('.comp')].map((c) => [c.dataset.comp, { title: c.querySelector('h4, .comp-head, strong')?.textContent?.trim() || '', note: c.querySelector(':scope > .hint')?.textContent || '', labels: [...c.querySelectorAll('.f > label')].map((l) => l.textContent.trim()), warns: [...c.querySelectorAll('.warns .hint')].map((p) => p.textContent),
    after: field(c, 'After'), every: field(c, 'Every'), times: field(c, 'Times'), does: field(c, 'Does'), thing: field(c, 'Thing'), text: field(c, 'Text'), waits: field(c, 'Waits'), label: field(c, 'Label'), count: field(c, 'Count'), again: field(c, 'Again') }])); }, name);
let ins = await inspect('Bell'); const tm = ins.timer;
ok('the bell has a Timer: after 4 s, every 26, three times, it brings "Wave {n}"', tm && +tm.after === 4 && +tm.every === 26 && +tm.times === 3 && tm.does === 'brings' && tm.thing === 'Wave {n}' && tm.label === 'Next wave' && tm.waits === false && ['After', 'Every', 'Times', 'Does', 'Thing', 'Text', 'Waits', 'Label'].every((l) => tm.labels.some((x) => x.startsWith(l))) && tm.warns.length === 0, JSON.stringify(tm));
ok('and the inspector says what a Timer is', /after a while/.test(tm.note) && /\{n\}/.test(tm.note), tm.note.slice(0, 120));
ins = await inspect('Tally'); const ct = ins.counter;
ok('the tally has a Counter: at six it brings the rice cake', ct && +ct.count === 6 && ct.does === 'brings' && ct.thing === 'Rice cake' && ct.label === 'Fallen' && ct.again === false && ct.warns.length === 0, JSON.stringify(ct));
// a wave that is not there: the name with {n} is checked for every time the timer goes
await inspect('Bell');
if (PHONE) { await ev(() => document.querySelector('#dock [data-panel="pInspect"]')?.click()); await wait(500); }      // (on a phone the inspector is a sheet: it has to be open for a field in it to hold the caret)
const typed = await ev(async () => { const card = document.querySelector('#insp .comp[data-comp="timer"]'), fld = (label) => [...card.querySelectorAll('.f')].find((x) => (x.querySelector('label')?.textContent || '').trim().startsWith(label)).querySelector('input, textarea, select');
  const set = async (label, v) => { const inp = fld(label); inp.focus(); inp.value = v; inp.dispatchEvent(new Event('change', { bubbles: true })); await new Promise((r) => setTimeout(r, 180)); };
  const warns = () => [...document.querySelectorAll('#insp .comp[data-comp="timer"] .warns .hint')].map((p) => p.textContent);
  await set('Times', '4'); const four = warns(); await set('Times', '3'); const three = warns();
  await set('Thing', 'Wave'); const plain = warns(); await set('Thing', 'Wave {n}'); const back = warns();
  return { four, three, plain, back, doc: window.__studio.store.list().find((x) => x.name === 'Bell').c.timer }; });
ok('asked to go a fourth time, the timer is told there is no fourth wave; put back, the warning goes', typed.four.length === 1 && /brings "Wave \{n\}", but nothing in the world is named "Wave 4"/.test(typed.four[0]) && typed.three.length === 0, JSON.stringify([typed.four, typed.three]));
ok('a name that nothing answers to is said as well', typed.plain.length === 1 && /brings "Wave", but nothing in the world has that name/.test(typed.plain[0]) && typed.back.length === 0 && typed.doc.thing === 'Wave {n}' && typed.doc.times === 3, JSON.stringify([typed.plain, typed.back, typed.doc]));
// a rule added by hand: a Counter on a lantern, from the list of behaviours
const added = await ev(async () => { const st = window.__studio, e = st.store.list().find((x) => x.kind === 'hamlet:toro' && x.name !== 'Tally'); st.scene.select(e.id); await new Promise((r) => setTimeout(r, 250));
  const sel = document.getElementById('addComp'), opts = [...sel.options].map((o) => o.textContent); sel.value = 'counter'; sel.dispatchEvent(new Event('change', { bubbles: true })); await new Promise((r) => setTimeout(r, 300));
  const card = document.querySelector('#insp .comp[data-comp="counter"]'), now = st.store.get(e.id).c.counter;
  const out = { opts: opts.filter((t) => /Timer|Counter/.test(t)), card: !!card, now, warns: card ? [...card.querySelectorAll('.warns .hint')].map((p) => p.textContent) : [], undo: st.store.undoStack.length };
  st.store.undo(); await new Promise((r) => setTimeout(r, 200)); out.gone = !st.store.get(e.id).c.counter; return out; });
ok('Timer and Counter are in the list of behaviours, and one added by hand comes with its settings', added.opts.length === 2 && added.card && added.now && added.now.count === 3 && added.now.does === 'says', JSON.stringify([added.opts, added.now]));
ok('a counter that says nothing and that nothing counts is told so twice over; Undo takes it off again', added.warns.length === 2 && added.warns.some((w) => /says nothing yet/.test(w)) && added.warns.some((w) => /nothing sets this Counter going/i.test(w)) && added.gone, JSON.stringify(added.warns));
if (PHONE) { await page.screenshot({ path: path.join(OUT, '00_inspector.png') }); await ev(() => document.querySelector('#pInspect [data-close]')?.click()); await wait(400); }
await ev(() => window.__studio.scene.select(null)); await frame(); await shot('01_editor.png');

// ================================================================================================ 2. played
const count = (name) => ev((name) => { const st = window.__studio, G = st.scene.game, l = st.store.list().filter((e) => e.name === name); return { n: l.length, here: l.filter((e) => { const T = G.things.get(e.id); return T && !T.gone; }).length, drawn: l.filter((e) => { const n = st.scene.nodes.get(e.id), ent = n && (n.hero || n.ent || n.fig); return ent && !ent.hidden; }).length }; }, name);
await play(true); let c = await chips(), g = await game(), w1 = await count('Wave 1');
ok('play begins with nobody there, and the HUD says how long until the first wave and how many have fallen', w1.n === 3 && w1.here === 0 && w1.drawn === 0 && c.some((t) => /^Next wave\s*0:04$/.test(t)) && c.some((t) => /^Fallen\s*0 of 6$/.test(t)), JSON.stringify([w1, c]));
ok('the quest says what is to be done, and there are three lives', g.quest && g.quest.n === 1 && /three are coming/.test(g.quest.text) && c.some((t) => /^Lives\s*3$/.test(t)), JSON.stringify([g.quest, c]));
if (PHONE) ok('every chip is inside the screen', await ev(() => [...document.querySelectorAll('#hudTop .chip')].every((x) => { const r = x.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth + 0.5; })));
await ev(async () => { const E = window.__arcadia; E.blind = true; for (let n = 0; n < 4.3 * 60; n++) E.simulate(1 / 60); E.blind = false; await E.capture(); }); await frame();
w1 = await count('Wave 1'); const w2 = await count('Wave 2'); c = await chips(); g = await game(); const said = await hudSay();
ok('at four seconds the bell brings the first wave, and only the first: three still ones, drawn', w1.here === 3 && w1.drawn === 3 && w2.here === 0 && w2.drawn === 0 && g.types.filter((t) => t === 'bring').length === 3 && g.types.includes('timer'), JSON.stringify([w1, w2]));
ok('it says which wave, and the HUD counts down to the next', said === 'The bell tolls: wave 1 of 3.' && c.some((t) => /^Next wave\s*0:2[56]$/.test(t)), JSON.stringify([said, c]));
await shot('02_first_wave.png');
// the quest bot holds the court: until six have fallen (the tally), and then to the end
const fight = (until, seconds) => ev(async (until, seconds) => { const B = await import('/tools/bots.mjs'), E = window.__arcadia, G = window.__studio.scene.game, hands = (window.__hands = window.__hands && window.__hands.for === G ? window.__hands : { for: G, fn: B.questerBot() }).fn; E.blind = true;
  for (let n = 0; n < seconds * 60 && G.status === 'playing' && !(until === 'tally' ? G.events.some((e) => e.type === 'counted') : false); n++) { E.cam.yaw = 0; const o = hands(G, G.time) || {}; E.input.auto = o.move || null; E.input.held.a = !!o.a; E.input.held.b = !!o.b; E.simulate(1 / 60); }
  E.blind = false; E.input.auto = null; E.input.held.a = E.input.held.b = false; E.simulate(1 / 60); await E.capture(); return { status: G.status, reason: G.reason, step: G.step, time: +G.time.toFixed(2), defeated: G.defeated }; }, until, seconds);
let r = await fight('tally', 70); c = await chips(); g = await game(); const cake = await count('Rice cake'), said2 = await hudSay();
ok('when six have fallen the tally brings the rice cake and says so; its count leaves the HUD', r.defeated >= 6 && cake.here === 1 && cake.drawn === 1 && /rice cake at the shrine/.test(said2 || '') && !c.some((t) => /^Fallen/.test(t)) && g.types.includes('counted'), JSON.stringify([r, cake, said2, c]));
await frame(); await shot('03_rice_cake.png');
r = await fight('end', 120); c = await chips(); g = await game();
const end = await ev(() => ({ shown: !document.getElementById('hudEnd').hidden, head: document.querySelector('#hudEnd h3').textContent }));
ok('the bot holds the court through all three waves, and the game is won', r.status === 'won' && r.defeated === 12 && g.types.filter((t) => t === 'timer').length === 3 && g.types.filter((t) => t === 'bring').length === 13 && end.shown, JSON.stringify([r, end]));
ok('with the last wave brought, the HUD no longer counts down', !c.some((t) => /^Next wave/.test(t)), JSON.stringify(c));
await shot('04_won.png');
await play(false); const back = await ev(() => { const st = window.__studio, l = st.store.list().filter((e) => /^Wave \d$/.test(e.name || '') || e.name === 'Rice cake'); return { n: l.length, drawn: l.filter((e) => { const n = st.scene.nodes.get(e.id), ent = n && (n.hero || n.ent || n.fig); return ent && !ent.hidden; }).length }; });
ok('stopping puts everything back: the waves and the rice cake hidden again', back.n === 13 && back.drawn === 0, JSON.stringify(back));

console.log(`${pass} passed, ${fail} failed`); console.log(log.length ? [...new Set(log)].join('\n') : 'no errors or warnings logged');
await browser.close(); srv.close(); process.exit(fail ? 1 : 0);

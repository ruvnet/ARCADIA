// Learning the studio: the welcome on a first visit, the first lesson done from start to finish by pressing what it points at,
// the look round, and where lessons live afterwards.   node learn_test.mjs <outDir> [phone]
// Headless Chrome with software WebGPU, loop stopped (?still) except for the one check that needs a first visit as a person has it.
import puppeteer from 'puppeteer-core';
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
const ROOT = process.env.ROOT || decodeURIComponent(new URL('../..', import.meta.url).pathname).replace(/\/$/, ''), PAGE = process.env.PAGE || 'studio.html', PORT = 8850 + Math.floor(Math.random() * 90), OUT = process.argv[2] || '/tmp/arcadia-learn', PHONE = process.argv[3] === 'phone';
const TYPES = { '.html': 'text/html', '.css': 'text/css', '.svg': 'image/svg+xml', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.jpg': 'image/jpeg', '.png': 'image/png', '.wasm': 'application/wasm', '.txt': 'text/plain' };
const srv = http.createServer((req, res) => { const p = path.normalize(path.join(ROOT, decodeURIComponent(req.url.split('?')[0]))); if (!p.startsWith(ROOT) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(404); res.end('nf'); return; } res.writeHead(200, { 'Content-Type': TYPES[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); fs.createReadStream(p).pipe(res); }).listen(PORT, '127.0.0.1');
fs.mkdirSync(OUT, { recursive: true });
const [W, H, DPR] = PHONE ? [390, 844, 2] : [1280, 800, 1];
const browser = await puppeteer.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', headless: true, protocolTimeout: 900000, args: ['--no-sandbox', '--enable-unsafe-webgpu', '--use-webgpu-adapter=swiftshader', '--enable-features=Vulkan', '--ignore-gpu-blocklist', `--window-size=${W},${H}`] });
const page = await browser.newPage(); await page.setViewport({ width: W, height: H, deviceScaleFactor: DPR, hasTouch: PHONE, isMobile: PHONE });
const log = []; page.on('console', (m) => { if (m.type() === 'error' || /^warn/.test(m.type())) log.push(`[${m.type()}] ${m.text().slice(0, 500)}`); }); page.on('pageerror', (e) => log.push('[pageerror] ' + String(e?.stack || e).slice(0, 700)));
page.on('response', (r) => { if (r.status() >= 400) log.push(`[${r.status()}] ${r.url().slice(0, 160)}`); });
let fresh = true; await page.evaluateOnNewDocument(() => { if (!sessionStorage.getItem('__kept')) { try { localStorage.clear(); } catch {} sessionStorage.setItem('__kept', '1'); } });      // cleared once: a reload keeps what the page kept
const Q = process.env.Q || '', live = () => page.waitForFunction('document.body.classList.contains("live") || document.getElementById("boot")?.classList.contains("failed")', { timeout: 200000 });
let pass = 0, fail = 0; const ok = (name, cond, detail = '') => { if (cond) { pass++; console.log('  ok  ', name, detail); } else { fail++; console.log('  FAIL', name, detail); } };
const ev = (fn, ...a) => page.evaluate(fn, ...a), wait = (ms) => new Promise((r) => setTimeout(r, ms));
const frame = () => ev(async () => { const E = window.__arcadia; E.simulate(0.05); await E.capture(); });
const tapAt = async (x, y) => { if (PHONE) await page.touchscreen.tap(x, y); else await page.mouse.click(x, y); };
const press = async (sel) => { const r = await ev((s) => { const n = document.querySelector(s); if (!n) return null; n.scrollIntoView({ block: 'center' }); const b = n.getBoundingClientRect(); return [b.left + b.width / 2, b.top + b.height / 2]; }, sel); if (!r) throw new Error('nothing to press: ' + sel); await wait(120); const q = await ev((s) => { const b = document.querySelector(s).getBoundingClientRect(); return [b.left + b.width / 2, b.top + b.height / 2]; }, sel); await tapAt(q[0], q[1]); };
// the lesson as the page shows it: which step, its words, where the ring is, what is under the ring's middle, and whether the bubble is clear of it
const lesson = () => ev(() => { const L = window.__studio.learn, b = document.getElementById('learnBubble'), ring = document.querySelector('.learn-ring'); if (!L.open || !b) return { open: false };
  const r = ring && !ring.hidden ? ring.getBoundingClientRect() : null, br = b.getBoundingClientRect(), mid = r ? [r.left + r.width / 2, r.top + r.height / 2] : null, under = mid ? document.elementFromPoint(mid[0], mid[1]) : null;
  return { open: true, id: L.id, step: L.step, of: L.lesson.steps.length, title: b.querySelector('h3')?.textContent, say: b.querySelector('.learn-say')?.textContent, ring: r ? [r.left, r.top, r.width, r.height].map(Math.round) : null, mid, under: (() => { const n = under && (under.closest('[data-kind], [data-panel], [id]') || under); return n ? (n.dataset.kind || n.dataset.panel || n.id || n.className || n.tagName).toString().slice(0, 40) : null; })(),
    covered: !!(mid && mid[0] > br.left && mid[0] < br.right && mid[1] > br.top && mid[1] < br.bottom), inView: br.left >= 0 && br.top >= 0 && br.right <= innerWidth + 1 && br.bottom <= innerHeight + 1, buttons: [...b.querySelectorAll('[data-learn]')].map((x) => x.dataset.learn + ':' + x.textContent) }; });
const until = async (fn, ms = 6000, ...a) => { const t0 = Date.now(); for (;;) { const v = await ev(fn, ...a); if (v) return v; if (Date.now() - t0 > ms) return v; await wait(150); } };
const atStep = async (n, ms = 6000) => { const v = await until((n) => { const L = window.__studio.learn; return L.open && L.step === n; }, ms, n); await wait(340); return v; };      // (the ring slides to its new place: it is looked at once it has arrived)
const pressRing = async () => { const l = await lesson(); if (!l.mid) throw new Error('no ring at step ' + l.step); await tapAt(l.mid[0], l.mid[1]); return l; };
const pressBubble = (which) => press(`#learnBubble [data-learn="${which}"]`);
const seen = [];        // every step as it was shown, for the report
const note = async () => { const l = await lesson(); if (l.open) seen.push(`${l.step + 1}. ${l.title}${l.ring ? '' : ' (no ring)'}${l.covered ? ' COVERED' : ''}${l.inView ? '' : ' OFF-SCREEN'}`); return l; };

// ---- 1. the welcome
await page.goto(`http://127.0.0.1:${PORT}/${PAGE}?still&q=low&welcome=1${Q}`); await live(); await wait(600);
const w0 = await ev(async () => { const d = document.getElementById('learnWelcome'); if (!d) return null; const cards = [...d.querySelectorAll('.learn-card')]; await Promise.race([Promise.all(cards.map((c) => c.querySelector('img')?.decode().catch(() => {}))), new Promise((r) => setTimeout(r, 8000))]);
  const box = d.querySelector('.learn-dialog').getBoundingClientRect(); return { cards: cards.length, pictures: cards.filter((c) => c.querySelector('img')?.naturalWidth > 0).length, names: cards.map((c) => c.querySelector('b').textContent), go: document.getElementById('learnGo').disabled, title: d.querySelector('h2').textContent, fits: box.left >= 0 && box.right <= innerWidth && box.top >= 0 && box.bottom <= innerHeight, wide: box.left <= 1 && box.right >= innerWidth - 1, templates: (await import('./games/index.js')).TEMPLATES.length }; });
ok('a first visit is asked what it would like to make: a card with a picture for every template, and nothing chosen for it', !!w0 && w0.cards === w0.templates && w0.cards >= 10 && w0.pictures === w0.cards && w0.go === true && w0.fits && /make/.test(w0.title), JSON.stringify(w0).slice(0, 260));
if (PHONE) ok('on a phone it is a sheet as wide as the screen', w0.wide, '');
{ const sorts = await ev(() => [...document.querySelectorAll('#learnWelcome [data-sort]')].map((b) => [b.dataset.sort, +b.textContent.match(/\d+$/)[0]])), shown = () => ev(() => [...document.querySelectorAll('#learnWelcome .learn-card')].filter((c) => c.getClientRects().length).map((c) => [c.dataset.pick, !!c.querySelector('.learn-new')])); let right = sorts.length >= 6 && sorts[0][0] === 'all' && sorts[0][1] === w0.cards; const said = [];
  for (const [id, n] of sorts.slice(1)) { await press(`#learnWelcome [data-sort="${id}"]`); const s = await shown(); said.push(`${id} ${s.length}`); if (s.length !== n || (id === 'new' && s.some(([, isNew]) => !isNew))) right = false; if (id === 'new' || id === 'drive') await page.screenshot({ path: path.join(OUT, `01_welcome_${id}.png`) }); }
  await press('#learnWelcome [data-sort="all"]'); ok('its cards can be had by kind: what is new, what is driven, fought, built or calm', right && (await shown()).length === w0.cards, JSON.stringify([sorts, said])); }
await page.screenshot({ path: path.join(OUT, '01_welcome.png') });
await press('#learnWelcome [data-pick="meadow"]'); await wait(200); const picked = await ev(() => ({ pressed: document.querySelector('#learnWelcome [data-pick="meadow"]').getAttribute('aria-pressed'), go: document.getElementById('learnGo').disabled }));
await press('#learnGo'); await wait(900); await frame();
const w1 = await ev(() => ({ gone: !document.getElementById('learnWelcome'), things: window.__studio.store.list().map((e) => e.kind), offer: document.getElementById('learnOffer')?.textContent, kept: (() => { try { return JSON.parse(localStorage.getItem('arcadia.learn')); } catch { return null; } })() }));
ok('choosing the meadow starts from it, remembers that the welcome has been seen, and offers the first lesson', picked.pressed === 'true' && picked.go === false && w1.gone && w1.things.length === 2 && w1.things.some((k) => k.startsWith('figure:')) && /Your first game/.test(w1.offer || '') && w1.kept?.welcomed === true, JSON.stringify(w1).slice(0, 260));

// ---- 2. the first lesson, done by pressing what it points at
await press('#learnOffer :is(.btn--primary, .toast-do)'); await wait(500); let l = await note();
ok('the lesson opens on its first step, in view, with a way on and a way out', l.open && l.id === 'first' && l.step === 0 && l.of === 12 && l.inView && l.buttons.some((b) => b.startsWith('next:Next')) && l.buttons.some((b) => b.startsWith('end:')), JSON.stringify(l).slice(0, 240));
await pressBubble('next'); await atStep(1); l = await note();
if (PHONE) { ok('on a phone it points at Add in the dock, and its words are clear of it', l.under === 'pAdd' && !l.covered, JSON.stringify([l.under, l.ring, l.covered])); await pressRing(); }
else ok('on a wide screen Add is already open: it points at the panel and moves on by itself', !!l.ring && !l.covered, JSON.stringify([l.under, l.ring]));
ok('opening Add moves the lesson on', await atStep(2, 5000), ''); l = await note(); await page.screenshot({ path: path.join(OUT, '02_lesson_tab.png') });
ok('it points at the Game tab', !!l.ring && !l.covered && /Game/.test(l.say), JSON.stringify([l.under, l.say])); await pressRing(); ok('choosing the tab moves it on', await atStep(3, 5000), ''); l = await note();
ok('it points at the coin', l.under === 'item:coin' || /coin/i.test(l.under || ''), JSON.stringify([l.under, l.ring])); await pressRing(); ok('adding a coin moves it on', await atStep(4, 5000), ''); l = await note();
const c1 = await ev(() => { const S = window.__studio, e = S.scene.selected && S.store.get(S.scene.selected); return { coins: S.store.list().filter((x) => x.kind === 'item:coin').length, selected: e?.kind, addOpen: document.getElementById('pAdd').classList.contains('open') }; });
ok('the coin is in the world and selected' + (PHONE ? ', and the sheet has got out of the way' : ''), c1.coins === 1 && c1.selected === 'item:coin' && (!PHONE || !c1.addOpen), JSON.stringify(c1));
await ev(() => { const S = window.__studio; S.store.apply([{ op: 'set', id: S.scene.selected, path: 'pos', value: [0, 0, 0] }], { label: 'Move' }); }); ok('moving it moves the lesson on', await atStep(5, 5000), ''); l = await note();
for (let i = 0; i < 2; i++) { l = await lesson(); if (l.under === 'pAdd') { await pressRing(); await wait(700); l = await lesson(); } if (i === 0) ok('it rings the coin again' + (PHONE ? ', after Add in the dock' : ''), l.under === 'item:coin' && !l.covered, JSON.stringify([l.under, l.ring, l.covered])); await pressRing(); await wait(600); }
ok('two more coins move it on', await atStep(6, 6000), String(await ev(() => window.__studio.store.list().filter((x) => x.kind === 'item:coin').length))); l = await note();
await ev(() => { const S = window.__studio, coins = S.store.list().filter((x) => x.kind === 'item:coin'); S.store.apply(coins.map((c, i) => ({ op: 'set', id: c.id, path: 'pos', value: [0, 0, -2 * i] })), { label: 'Spread' }); S.scene.select(null); });
if (PHONE) { await wait(400); l = await lesson(); await pressRing(); }
ok('with nothing selected and Inspect open it moves on', await atStep(7, 6000), ''); l = await note(); await page.screenshot({ path: path.join(OUT, '03_lesson_goal.png') });
const goal = await ev(() => { const row = [...document.querySelectorAll('#insp .f')].find((r) => r.querySelector('label')?.textContent === 'Goal'), ring = document.querySelector('.learn-ring').getBoundingClientRect(), rr = row.getBoundingClientRect(); return { over: ring.left <= rr.left + 2 && ring.right >= rr.right - 2 && ring.top <= rr.top + 2 && ring.bottom >= rr.bottom - 2, sel: !!row.querySelector('select') }; });
ok('it rings the Goal row of the world', goal.over && goal.sel && !l.covered, JSON.stringify([goal, l.ring, l.covered]));
await ev(() => { const row = [...document.querySelectorAll('#insp .f')].find((r) => r.querySelector('label')?.textContent === 'Goal'), s = row.querySelector('select'); s.value = 'collect'; s.dispatchEvent(new Event('change', { bubbles: true })); });
ok('setting the goal to collect moves it on', await atStep(8, 5000), String(await ev(() => window.__studio.store.doc.settings.game.goal))); l = await note();
ok('it points at Play' + (PHONE ? ' and has closed the sheet over it' : ''), l.under === 'bPlay' && !l.covered, JSON.stringify([l.under, l.ring])); await pressRing(); ok('pressing Play moves it on', await atStep(9, 8000), ''); l = await note(); await frame();
ok('in play its words sit at the top, clear of the stick and the button', l.inView && l.ring === null && (await ev(() => { const b = document.getElementById('learnBubble').getBoundingClientRect(); return b.bottom < innerHeight * 0.5; })), JSON.stringify(l.say));
// walk to each coin: the stick is given in the camera's frame, as a thumb would give it
const won = await ev(() => { const S = window.__studio, E = window.__arcadia, G = S.scene.game; for (let i = 0; i < 400 && G.status === 'playing'; i++) { const p = G.at(G.player), left = [...G.things.values()].filter((T) => T.c.pickup && !T.gone); if (!left.length) break; const q = G.at(left.sort((a, b) => Math.hypot(G.at(a)[0] - p[0], G.at(a)[2] - p[2]) - Math.hypot(G.at(b)[0] - p[0], G.at(b)[2] - p[2]))[0]), dx = q[0] - p[0], dz = q[2] - p[2], d = Math.hypot(dx, dz) || 1, cy = Math.cos(E.cam.yaw), sy = Math.sin(E.cam.yaw);
    E.input.auto = [(cy * dx - sy * dz) / d, (-sy * dx - cy * dz) / d]; E.simulate(0.1); } E.input.auto = null; return { status: G.status, score: G.score, time: +G.time.toFixed(1) }; });
await frame(); ok('the game made in the lesson can be won', won.status === 'won', JSON.stringify(won)); ok('winning moves it on', await atStep(10, 6000), ''); l = await note(); await page.screenshot({ path: path.join(OUT, '04_lesson_won.png') });
ok('it points at the way back to building', (l.under === 'hudBack' || l.under === 'bPlay') && !l.covered, JSON.stringify([l.under, l.ring])); await pressRing(); ok('going back moves it on', await atStep(11, 8000), ''); l = await note();
ok('the last step says what next and can only be closed', l.buttons.some((b) => b === 'end:Close') && !l.buttons.some((b) => b.startsWith('next:')), JSON.stringify(l.buttons)); await pressBubble('end'); await wait(400);
const done = await ev(() => ({ open: window.__studio.learn.open, state: window.__studio.learn.state(), toast: document.getElementById('toast').textContent, ring: !!document.querySelector('.learn-ring'), mode: window.__studio.scene.mode }));
ok('the lesson is over, marked done and remembered', !done.open && !done.ring && done.state.done.includes('first') && /Lesson done/.test(done.toast) && done.mode === 'edit', JSON.stringify(done));
console.log('    steps shown: ' + seen.join(' | '));

// ---- 3. lessons live in the World menu; the welcome can be had again
await press('#bMenu'); await wait(400); const m = await ev(() => ({ lessons: [...document.querySelectorAll('#mLearn [data-lesson]')].map((b) => b.textContent), again: !!document.getElementById('mWelcome') }));
ok('the World menu lists the lessons, says which are done, and can show the welcome again', m.lessons.length >= 5 && m.lessons.length <= 10 && m.lessons[0] === 'Your first game (done)' && m.lessons[1] === 'A look round' && ['Design the screen', 'A fight you can change', 'Grow a town', 'Teach a car to drive', 'Someone to talk to', 'A key and a door', 'Waves on a clock', 'A game goes out'].slice(0, m.lessons.length - 2).join() === m.lessons.slice(2).join() && m.again, JSON.stringify(m));
await press('#mWelcome'); await wait(500); await press('#learnWelcome [data-pick="sling"]'); await press('#learnGo'); await wait(900); await frame();
const w2 = await ev(() => ({ things: window.__studio.store.list().length, offer: document.getElementById('learnOffer')?.textContent, menu: document.getElementById('menu').hidden }));
ok('choosing a finished game offers the look round instead', w2.things > 40 && /A look round/.test(w2.offer || '') && w2.menu, JSON.stringify(w2).slice(0, 200));
await press('#learnOffer :is(.btn--quiet, .toast-x)'); await wait(200); ok('"Not now" takes the offer away', await ev(() => !document.getElementById('learnOffer') && !window.__studio.learn.open), '');

// ---- 4. the look round
seen.length = 0; await ev(() => window.__studio.learn.start('tour')); await wait(400); l = await note(); ok('the look round starts at Play', l.id === 'tour' && l.under === 'bPlay' && l.of === 7, JSON.stringify([l.under, l.of])); await pressRing(); await atStep(1, 8000); l = await note(); await frame();
await ev(() => window.__studio.setPlay(false)); ok('stopping moves it on', await atStep(2, 8000), ''); l = await note(); await ev(() => { const S = window.__studio; S.scene.select(S.store.list().find((e) => e.kind === 'asset:cone').id); }); ok('picking a thing moves it on', await atStep(3, 5000), ''); l = await note();
if (PHONE) { ok('it points at Inspect in the dock', l.under === 'pInspect' && !l.covered, JSON.stringify([l.under])); await pressRing(); } ok('Inspect moves it on (by itself on a wide screen)', await atStep(4, 6000), ''); l = await note();
if (PHONE) await pressRing(); ok('Add moves it on', await atStep(5, 6000), ''); l = await note(); ok('Chat says how it is here: off outside Claude', /inside Claude|plain words/.test(l.say), l.say.slice(0, 90)); await pressBubble('next'); await atStep(6); l = await note();
ok('it ends at the World menu', l.under === 'bMenu' || /World/.test(l.title), JSON.stringify([l.under, l.title])); await pressBubble('end'); await wait(300);
ok('both lessons are now done', (await ev(() => window.__studio.learn.state().done.sort().join())) === 'first,tour', ''); console.log('    steps shown: ' + seen.join(' | '));

// ---- 5. small things
await ev(() => window.__studio.startFrom('sling')); await wait(500); const need = await ev(() => { const r = window.__studio.learn.start('first'); return { started: r, open: window.__studio.learn.open, toast: document.getElementById('toast').textContent }; });
ok('the first lesson will not start in a world with nobody to play as, and says why', need.started === false && !need.open && /someone to play as/.test(need.toast), JSON.stringify(need));
if (!PHONE) { await ev(() => window.__studio.learn.start('tour')); await wait(300); await page.keyboard.press('Escape'); await wait(300); ok('Escape leaves a lesson', await ev(() => !window.__studio.learn.open), ''); }
await page.goto(`http://127.0.0.1:${PORT}/${PAGE}?still&q=low${Q}`); await live(); await wait(500); ok('a later visit is not welcomed again (and a page under test never is unless it asks)', await ev(() => !document.getElementById('learnWelcome')), '');
// a first visit as a person has it: nothing kept, the loop running, no test switches
await ev(() => { try { localStorage.clear(); } catch {} }); await page.goto(`http://127.0.0.1:${PORT}/${PAGE}?q=low${Q}`, { waitUntil: 'domcontentloaded', timeout: 180000 }); await live(); await wait(1500);
const real = await ev(() => ({ welcome: !!document.getElementById('learnWelcome'), cards: document.querySelectorAll('#learnWelcome .learn-card').length })); ok('a real first visit is welcomed', real.welcome && real.cards === w0.templates, JSON.stringify(real));
await press('#learnSkip'); await wait(400); await page.goto(`http://127.0.0.1:${PORT}/${PAGE}?q=low&again=1${Q}`, { waitUntil: 'domcontentloaded', timeout: 180000 }); await live(); await wait(1200); ok('"Keep what is here" is remembered: the next visit goes straight to the world', await ev(() => !document.getElementById('learnWelcome') && window.__studio.store.list().length > 10), '');

console.log(`${pass} passed, ${fail} failed`); console.log(log.length ? [...new Set(log)].join('\n') : 'no errors or warnings logged');
await browser.close(); srv.close(); process.exit(fail ? 1 : 0);

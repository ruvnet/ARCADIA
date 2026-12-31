// Three lessons that play a finished game and then change it: the ring fight, the settlement, the car that learns. Each is
// walked from start to finish by doing what it points at, on a desktop and on a phone.   node lessons_test.mjs <outDir> [phone]
// Headless Chrome with software WebGPU, loop stopped (?still): the game is stepped by hand.
import puppeteer from 'puppeteer-core';
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
const ROOT = process.env.ROOT || decodeURIComponent(new URL('../..', import.meta.url).pathname).replace(/\/$/, ''), PAGE = process.env.PAGE || 'studio.html', PORT = 8950 + Math.floor(Math.random() * 90), OUT = process.argv[2] || '/tmp/arcadia-lessons', PHONE = process.argv[3] === 'phone';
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

const S = () => ev(() => { const s = window.__studio, L = s.learn; return { open: L.open, id: L.id, step: L.step, done: L.state().done, mode: s.scene.mode, sel: s.scene.selected, waits: L.waits }; });
const begin = async (template, id) => { await ev((t) => window.__studio.startFrom(t), template); await wait(900); await frame(); const started = await ev((i) => window.__studio.learn.start(i), id); await wait(450); return started; };
// set a number field of the inspector as a person would: type the value, then leave the field
const setRow = (sel, nth, by) => ev((sel, nth, by) => { const rows = document.querySelectorAll(sel), row = rows[nth]; if (!row) return null; const inp = row.querySelector('input[type="number"]'); if (!inp) return null; const was = +inp.value, now = Math.max(1, was + by); inp.focus(); inp.value = String(now); inp.dispatchEvent(new Event('input', { bubbles: true })); inp.dispatchEvent(new Event('change', { bubbles: true })); inp.blur(); return { label: row.querySelector('label')?.textContent, was, now }; }, sel, nth, by);
// is the ring round this element? (its middle is inside the element's box, or the element's middle inside the ring)
const ringOn = (sel, nth = 0) => ev((sel, nth) => { const ring = document.querySelector('.learn-ring'), n = document.querySelectorAll(sel)[nth]; if (!ring || ring.hidden || !n) return false; const r = ring.getBoundingClientRect(), b = n.getBoundingClientRect(), mx = b.left + b.width / 2, my = b.top + b.height / 2; return mx > r.left && mx < r.right && my > r.top && my < r.bottom; }, sel, nth);
const step = (seconds, held = {}) => ev((seconds, held) => { const E = window.__arcadia, G = window.__studio.scene.game; E.blind = true; Object.assign(E.input.held, held); for (let n = 0; n < seconds * 60 && G && G.status === 'playing'; n++) E.simulate(1 / 60); for (const k in held) E.input.held[k] = false; E.blind = false; return G ? G.hud() : null; }, seconds, held);
const drive = (seconds) => ev(async (seconds) => { const B = await import('/tools/bots.mjs'), E = window.__arcadia, G = window.__studio.scene.game, hands = (window.__hands = window.__hands && window.__hands.for === G ? window.__hands : { for: G, fn: B.driverBot() }).fn; E.blind = true;
  for (let n = 0; n < seconds * 60 && G.status === 'playing'; n++) { const o = hands(G, G.time); E.input.auto = o.move; E.input.held.a = !!o.a; E.simulate(1 / 60); } E.blind = false; E.input.auto = null; E.input.held.a = false; const m = G.minds()[0]; return { status: G.status, t: +G.time.toFixed(1), lessons: m.lessons, trust: +m.trust.toFixed(2) }; }, seconds);
const spotFor = (kind) => ev((kind) => { const E = window.__arcadia, G = window.__studio.scene.game, T = G.town, o = T.buildings[0].pos; for (let r = 9; r < 34; r += 1.5) for (let a = 0; a < 6.28; a += 0.4) { const x = o[0] + Math.sin(a) * r, z = o[2] + Math.cos(a) * r, y = G.terrain.heightAt(x, z); if (T.canBuild(kind, [x, y, z]) !== true) continue; const p = E.project([x, y, z]);
  if (p && p[0] > 60 && p[0] < innerWidth - 60 && p[1] > 250 && p[1] < innerHeight - 210) { const hit = E.pick(p[0], p[1]); if (hit && Math.hypot(hit.point[0] - x, hit.point[2] - z) < 1.5) return { x, z, px: p[0], py: p[1] }; } } return null; }, kind);
const openPanelIfAsked = async () => { const l = await lesson(); if (PHONE && l.under && /^p[A-Z]/.test(l.under)) { await pressRing(); await wait(500); } };      // on a phone the lesson first points at the dock: do as it says
const walked = [];
const finish = async (id, name) => { const l = await note(), last = l.step === l.of - 1; await pressBubble('end'); await wait(400); const s = await S(); ok(`${name}: the last step closes it, and it is marked done`, last && !s.open && s.done.includes(id) && l.buttons.includes('end:Close'), JSON.stringify([l.step + 1, l.of, s.done])); walked.push(`${id}: ` + seen.splice(0).join(' | ')); };
const clean = () => seen.every((x) => !/COVERED|OFF-SCREEN/.test(x));

await page.goto(`http://127.0.0.1:${PORT}/${PAGE}?still&q=low&welcome=0${Q}`); await live(); await wait(600);
const list = await ev(() => window.__studio.learn.list().map((l) => `${l.id}:${l.name}:${l.minutes}`));
const TALKS = list.some((x) => x.startsWith('talk:'));      // (from alpha 12 there is a sixth, about people who talk)
const LOCKS = list.some((x) => x.startsWith('lock:'));      // (and from alpha 13 a seventh, about one thing setting off another)
const WAVES = list.some((x) => x.startsWith('waves:'));    // (and from alpha 14 an eighth, about rules on a clock)
const SENT = list.some((x) => x.startsWith('out:'));       // (and from alpha 19.1 a ninth, which goes through Publish: tests/browser/out_test.mjs walks it)
ok(`there are ${['five', 'six', 'seven', 'eight', 'nine', 'ten'].slice(1)[+TALKS + +LOCKS + +WAVES + +SENT]} lessons now: the first two, one for each game that has one${SENT ? ', and one about sending a game out' : ''}`, list.length === 6 + TALKS + LOCKS + WAVES + SENT && ['ring:A fight you can change:3', 'town:Grow a town:3', 'mind:Teach a car to drive:3'].every((x) => list.includes(x)), list.join(' | '));
const fits = await ev((locks, waves) => { const L = window.__studio.learn; return ['arena', 'settle', 'circuit', 'dash', 'meadow', 'hamlet', ...(locks ? ['lock'] : []), ...(waves ? ['night'] : [])].map((t) => t + '>' + L.lessonFor(t)).join(' '); }, LOCKS, WAVES);
ok('each of those games is offered its own lesson after the welcome, and the others the look round', fits === `arena>ring settle>town circuit>mind dash>tour meadow>tour hamlet>${TALKS ? 'talk' : 'tour'}${LOCKS ? ' lock>lock' : ''}${WAVES ? ' night>waves' : ''}`, fits);
const refused = await ev(() => { const L = window.__studio.learn, out = []; for (const id of ['ring', 'town', 'mind']) { out.push(L.start(id)); } return { out, toast: document.getElementById('toast').textContent }; });
ok('in a world that is not that kind of game, a lesson says which template it needs and does not start', refused.out.every((x) => x === false) && /Start from Quayside circuit first/.test(refused.toast), JSON.stringify(refused));

// ================================================================================================ the screen
{ const go = async () => { await ev(() => window.__studio.learn.start('screen')); await wait(500); return note(); }, press = async (sel) => { await ev((s) => { const b = s.split(',').map((q) => document.querySelector(q)).find((q) => q && q.offsetWidth); b.click(); }, sel); };
  let q = await go(); ok('the lesson on the screen asks for the Screen button, with the ring round it', q.title === 'Open Screen' && await ringOn(PHONE ? '#dScreen' : '#bScreen'), JSON.stringify([q.title, q.under])); await press('#dScreen,#bScreen'); await page.waitForFunction('window.__studio.screen.isOpen', { timeout: 60000 }); await atStep(1); q = await note(); await wait(500); await page.screenshot({ path: path.join(OUT, 'screen_1.png') });
  ok('then asks for a part to be moved', q.title === 'Move a part', q.title); const p = await ev(() => { const m = document.querySelector('.scr-mark[data-part="stick"]') || document.querySelector('.scr-mark'), r = m.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }); await page.mouse.move(p[0], p[1]); await page.mouse.down(); await page.mouse.move(p[0] + 60, p[1] - 90, { steps: 5 }); await page.mouse.up(); await atStep(2); q = await note();
  ok('a part that is dragged moves it on', q.title === 'Change it', JSON.stringify([q.title, await ev(() => window.__studio.store.doc.settings.screen.layout)])); await ev(() => window.__studio.learn.next?.()); await press('#scrDone'); await wait(800); await ev(() => window.__studio.learn.stop?.()); await ev(() => { if (window.__studio.scene.mode === 'play') document.getElementById('bPlay').click(); }); await wait(300); }

// ================================================================================================ the ring
ok('the ring lesson starts in Meadow ring', await begin('arena', 'ring'), '');
let l = await note(); ok('it begins by asking for Play, with the ring round the button', l.title === 'Play it' && await ringOn('#bPlay'), JSON.stringify([l.title, l.under]));
await pressRing(); await atStep(1); await frame(); l = await note();
ok('then asks for a shot, in the words for this device', l.step === 1 && (PHONE ? /Hold Shoot/.test(l.say) : /Hold Space to shoot/.test(l.say)) && (await S()).mode === 'play', l.say);
let h = await step(0.6, { a: true }); await atStep(2, 5000); l = await note();
ok('a bolt from the player moves it on to walls', l.step === 2 && l.title === 'Take cover', JSON.stringify([l.step, l.title, h && h.walls]));
const walls0 = h.walls; h = await step(0.4, { b: true }); await atStep(3, 5000); l = await note();
ok('a wall raised moves it on to the ring, pointing at Stop', l.step === 3 && h.walls < walls0 && await ringOn('#bPlay'), JSON.stringify([l.step, walls0, h.walls, l.under]));
await page.screenshot({ path: path.join(OUT, 'ring_1_playing.png') });
await pressRing(); await atStep(4); l = await note(); let s = await S();
ok('Stop gives the world back and it asks for a fighter to be picked', l.step === 4 && s.mode === 'edit' && l.title === 'Pick a fighter', JSON.stringify([l.step, s.mode]));
const foe = await ev(() => { const st = window.__studio, e = st.store.list().find((x) => x.c && x.c.bot && x.c.health); st.scene.select(e.id); return { id: e.id, hp: e.c.health.hp }; });
await atStep(5); await openPanelIfAsked(); await wait(400); l = await note();
ok('with a fighter picked, the ring goes round its Health card\u2019s first row', l.step === 5 && await ringOn('#insp .comp[data-comp="health"] .f', 0), JSON.stringify([l.step, l.under, l.ring]));
let set = await setRow('#insp .comp[data-comp="health"] .f', 0, 3); await atStep(6, 5000); l = await note();
const hpNow = await ev((id) => window.__studio.store.get(id).c.health.hp, foe.id);
ok('raising Hp there is what it waited for', l.step === 6 && set && set.label === 'Hp' && hpNow === foe.hp + 3, JSON.stringify([set, hpNow]));
await page.screenshot({ path: path.join(OUT, 'ring_2_find_ring.png') });
await openPanelIfAsked(); await wait(300); l = await note();
const rowIsRing = await ev(() => { const st = window.__studio, ring = document.querySelector('.learn-ring').getBoundingClientRect(), li = [...document.querySelectorAll('#tree li[data-id]')].find((r) => st.store.get(r.dataset.id)?.c?.zone); if (!li) return null; const b = li.getBoundingClientRect(); return { name: li.querySelector('b').textContent, on: b.left + b.width / 2 > ring.left && b.left + b.width / 2 < ring.right && b.top + b.height / 2 > ring.top && b.top + b.height / 2 < ring.bottom, inView: b.top >= 0 && b.bottom <= innerHeight }; });
ok('it points at the ring\u2019s own row in Scene, brought into view', rowIsRing && rowIsRing.name === 'Ring centre' && rowIsRing.on && rowIsRing.inView, JSON.stringify(rowIsRing));
await pressRing(); await atStep(7); await openPanelIfAsked(); await wait(400); l = await note();
ok('choosing it moves on, and the ring goes round Over on the Ring card', l.step === 7 && await ringOn('#insp .comp[data-comp="zone"] .f', 3), JSON.stringify([l.step, l.under]));
const over0 = await ev(() => { const st = window.__studio; return st.store.get(st.scene.selected).c.zone.over; });
set = await setRow('#insp .comp[data-comp="zone"] .f', 3, -20); await atStep(8, 5000);
const over1 = await ev(() => { const st = window.__studio; return st.store.get(st.scene.selected).c.zone.over; });
ok('a shorter Over is what it waited for', set && /^Over/.test(set.label) && over1 === over0 - 20, JSON.stringify([set, over0, over1]));
ok('every step of the ring lesson was on screen and clear of what it pointed at', clean(), seen.join(' | '));
await finish('ring', 'the ring lesson');
const undo = await ev(() => { const st = window.__studio; st.store.undo(); st.store.undo(); return st.store.list().find((x) => x.c && x.c.zone).c.zone.over; });
ok('and Undo takes the two changes back', undo === over0, String(undo));

// ================================================================================================ the settlement
ok('the town lesson starts in Kawabe settlement', await begin('settle', 'town'), '');
await pressRing(); await atStep(1); await frame(); l = await note();
ok('after Play it shows the valley, with the ring round the plate that says what is asked, and waits for Next', l.step === 1 && l.title === 'The valley' && l.buttons.includes('next:Next') && !(await S()).waits && await ringOn('#hudGoal'), JSON.stringify([l.title, l.buttons, l.under]));
await pressBubble('next'); await atStep(2); await frame(); l = await note();
ok('then points at House in the bar', l.step === 2 && await ringOn('#hudBuild [data-kind="hamlet:house"]'), JSON.stringify([l.step, l.under]));
await pressRing(); await frame(); await wait(120); await frame(); await atStep(3); await frame(); l = await note();      // (the loop is stopped here: the bar marks the chosen building when a frame is drawn)
let spot = await spotFor('hamlet:house'); const houses0 = await ev(() => window.__studio.scene.game.town.buildings.filter((b) => b.kind === 'hamlet:house').length);
ok('House chosen, it asks for a tap on the ground, and keeps its words out of the way', l.step === 3 && !!spot && l.ring === null, JSON.stringify([l.step, spot && [Math.round(spot.px), Math.round(spot.py)]]));
await tapAt(spot.px, spot.py); await frame(); await wait(120); await frame(); await atStep(4, 5000); await frame(); l = await note();
const houses1 = await ev(() => window.__studio.scene.game.town.buildings.filter((b) => b.kind === 'hamlet:house').length);
ok('the tap builds a house and it moves on to fields', l.step === 4 && houses1 === houses0 + 1 && await ringOn('#hudBuild [data-kind="hamlet:field"]'), JSON.stringify([l.step, houses0, houses1]));
await pressRing(); await frame(); await wait(120); await frame(); spot = await spotFor('hamlet:field'); await tapAt(spot.px, spot.py); await frame(); await wait(120); await frame(); await atStep(5, 5000); await frame(); l = await note();
ok('a field built moves it on to Stop', l.step === 5 && await ringOn('#bPlay'), JSON.stringify([l.step, l.under]));
await page.screenshot({ path: path.join(OUT, 'town_1_built.png') });
await pressRing(); await atStep(6); await openPanelIfAsked(); await atStep(7, 8000); l = await note();
ok('back in the studio it shows the world\u2019s own panel, then points at Wood', l.step === 7 && (await S()).mode === 'edit' && await ringOn('#insp .f', await ev(() => [...document.querySelectorAll('#insp .f')].findIndex((r) => r.querySelector('label')?.textContent === 'Wood at the start'))), JSON.stringify([l.step, l.under]));
const wood0 = await ev(() => window.__studio.store.doc.settings.game.wood);
set = await ev(() => { const row = [...document.querySelectorAll('#insp .f')].find((r) => r.querySelector('label')?.textContent === 'Wood at the start'), inp = row.querySelector('input[type="number"]'); inp.focus(); inp.value = String(+inp.value + 40); inp.dispatchEvent(new Event('input', { bubbles: true })); inp.dispatchEvent(new Event('change', { bubbles: true })); inp.blur(); return +inp.value; });
await atStep(8, 5000);
ok('more Wood to start with is what it waited for', (await ev(() => window.__studio.store.doc.settings.game.wood)) === wood0 + 40, JSON.stringify([wood0, set]));
ok('every step of the town lesson was on screen and clear of what it pointed at', clean(), seen.join(' | '));
await finish('town', 'the town lesson');

// ================================================================================================ the car that learns
ok('the car lesson starts in Quayside circuit', await begin('circuit', 'mind'), '');
await pressRing(); await atStep(1); await frame(); l = await note();
ok('after Play it asks you to drive', l.step === 1 && l.title === 'Drive' && (PHONE ? /Push the stick forward to drive and lean it to steer/.test(l.say) : /W A S D/.test(l.say)), l.say);
let d = await drive(11); await atStep(2, 6000); l = await note();
ok('once the white car has watched a while it points out the chip', l.step === 2 && d.lessons > 400, JSON.stringify(d));
for (let i = 0; i < 9 && d.trust < 0.25 && d.status === 'playing'; i++) d = await drive(8);
await atStep(3, 6000); await frame(); l = await note();
ok('when it is trusted with the wheel the lesson says so, pointing at Stop', l.step === 3 && d.trust >= 0.25 && await ringOn('#bPlay'), JSON.stringify(d));
await page.screenshot({ path: path.join(OUT, 'mind_1_trusted.png') });
for (let i = 0; i < 12 && d.status === 'playing'; i++) d = await drive(20);
await frame(); await atStep(4, 6000); l = await note(); const kb = await ev(() => ({ end: !document.getElementById('hudEnd').hidden, keep: !document.getElementById('hudKeep').hidden, text: document.getElementById('hudKeep').textContent }));
ok('when the race ends it points at Keep on the card', l.step === 4 && d.status !== 'playing' && kb.end && kb.keep && /^The race is over/.test(l.say) && await ringOn('#hudKeep'), JSON.stringify([d, kb, l.under]));
await page.screenshot({ path: path.join(OUT, 'mind_2_keep.png') });
await pressRing(); await wait(500); l = await lesson();
ok('with it kept, it points at Back to building', await ringOn('#hudBack') && await ev(() => (window.__studio.store.list().find((x) => x.c && x.c.mind).c.mind.keep || '').length > 200), JSON.stringify(l.under));
await pressRing(); await atStep(5); l = await note();
ok('back in the studio it asks for the white car', l.step === 5 && (await S()).mode === 'edit', JSON.stringify([l.step, l.title]));
await ev(() => { const st = window.__studio; st.scene.select(st.store.list().find((x) => x.c && x.c.mind).id); }); await atStep(6); await openPanelIfAsked(); await atStep(7, 8000); l = await note();
ok('and shows its Mind card, with the words about Learns left up until Next', l.step === 7 && l.title === 'Who it learns from' && l.buttons.includes('next:Next') && !(await S()).waits && await ringOn('#insp .comp[data-comp="mind"] .f', 0), JSON.stringify([l.step, l.title, l.under]));
await page.screenshot({ path: path.join(OUT, 'mind_3_card.png') }); await pressBubble('next'); await atStep(8);
ok('every step of the car lesson was on screen and clear of what it pointed at', clean(), seen.join(' | '));
await finish('mind', 'the car lesson');
// stopping early: there is no card, so the step about keeping is one to read
await ev(() => window.__studio.learn.start('mind')); await wait(450); await pressRing(); await atStep(1); await pressBubble('next'); await atStep(2); await pressBubble('next'); await atStep(3); await frame(); await pressRing(); await atStep(4); l = await lesson(); s = await S();
ok('stopped before the end, the step about keeping explains instead of waiting', l.step === 4 && s.mode === 'edit' && /^Had the race run to its end/.test(l.say) && l.buttons.includes('next:Next') && !s.waits && l.ring === null, JSON.stringify([l.say.slice(0, 40), l.buttons, s.waits]));
await ev(() => window.__studio.learn.stop());
// ================================================================================================ someone to talk to (from alpha 12)
if (TALKS) {
  // walk the player to a thing by its id, steering as the stick would be pushed for where the camera looks
  const walkTo = (id, stop = 1.9, seconds = 14) => ev(async (id, stop, seconds) => { const E = window.__arcadia, G = window.__studio.scene.game, T = G.things.get(id); E.blind = true;
    for (let n = 0; n < seconds * 60; n++) { const p = G.at(G.player), q = G.at(T), wx = q[0] - p[0], wz = q[2] - p[2], d = Math.hypot(wx, wz); if (d < stop) break; const c = Math.cos(E.cam.yaw), s = Math.sin(E.cam.yaw); E.input.auto = [(wx * c - wz * s) / d, (-wx * s - wz * c) / d]; E.simulate(1 / 60); }
    E.input.auto = null; E.blind = false; E.simulate(0.05); const p = G.at(G.player), q = G.at(T); return +Math.hypot(q[0] - p[0], q[2] - p[2]).toFixed(2); }, id, stop, seconds);
  ok('the talk lesson starts in Kawabe hamlet', await begin('hamlet', 'talk'), '');
  const aiko = await ev(() => window.__studio.store.list().find((e) => e.name === 'Aiko').id);
  await pressRing(); await atStep(1, 20000); await frame(); l = await note();
  ok('after Play it asks you to speak to someone, with the button this device has', l.step === 1 && l.title === 'Speak to someone' && (PHONE ? /press the big button/ : /press Space/).test(l.say), l.say);
  const far = await walkTo(aiko); await frame();
  if (PHONE) await page.tap('#bStrike'); else await page.keyboard.press('Space'); await frame(); await atStep(2); l = await note(); s = await S();
  const hs = await ev(() => { const h = window.__studio.scene.game.hud(); return { say: h.say, talk: h.talk, a: h.buttons.a }; });
  ok('spoken to, she says her line; with no Claude on this page the next step explains instead of waiting', far < 2.4 && /^Coins turn up in odd corners/.test(hs.say || '') && hs.talk === null && l.step === 2 && l.title === 'Answer' && /On this page they say their line and no more\.$/.test(l.say) && l.buttons.includes('next:Next') && !s.waits && l.ring === null, JSON.stringify([far, hs, l.step, l.say.slice(-60), l.buttons]));
  await page.screenshot({ path: path.join(OUT, 'talk_1_line.png') });
  await pressBubble('next'); await atStep(3); await frame(); l = await note();
  ok('then it points at Stop', l.step === 3 && await ringOn('#bPlay'), JSON.stringify([l.step, l.under]));
  await pressRing(); await atStep(4); l = await note();
  ok('back in the studio it asks for one of the people who spoke', l.step === 4 && (await S()).mode === 'edit' && l.title === 'Choose someone', JSON.stringify([l.step, l.title]));
  await ev((id) => window.__studio.scene.select(id), aiko); await atStep(5); await openPanelIfAsked(); await atStep(6, 8000); l = await note();
  ok('and shows the Talks card, the ring round the persona', l.step === 6 && l.title === 'Make them yours' && await ringOn('#insp .comp[data-comp="talk"] .f', 2) && (await S()).waits, JSON.stringify([l.step, l.title, l.under]));
  await page.screenshot({ path: path.join(OUT, 'talk_2_card.png') });
  const wrote = await ev(() => { const t = document.querySelectorAll('#insp .comp[data-comp="talk"] .f')[2].querySelector('textarea'); if (!t) return null; t.focus(); t.value = 'A weaver who has never left the valley and wants to hear about the sea.'; t.dispatchEvent(new Event('input', { bubbles: true })); t.dispatchEvent(new Event('change', { bubbles: true })); t.blur(); return window.__studio.store.list().find((e) => e.name === 'Aiko').c.talk.persona; });
  await atStep(7); l = await note();
  ok('a persona written in the card is kept in the world, and the lesson moves to its last words', /wants to hear about the sea\.$/.test(wrote || '') && l.step === 7 && /Ask Chat for it too/.test(l.say), JSON.stringify([wrote, l.step]));
  ok('every step of the talk lesson was on screen and clear of what it pointed at', clean(), seen.join(' | '));
  await finish('talk', 'the talk lesson');
}

// ================================================================================================ a key and a door (from alpha 13)
if (LOCKS) {
  // the quest bot does what the lesson asks of the player, until the game says a thing of that kind has happened
  const botUntil = (type, seconds = 20) => ev(async (type, seconds) => { const B = await import('/tools/bots.mjs'), E = window.__arcadia, G = window.__studio.scene.game, hands = (window.__hands = window.__hands && window.__hands.for === G ? window.__hands : { for: G, fn: B.questerBot() }).fn, did = () => G.events.some((e) => e.type === type); E.blind = true;
    for (let n = 0; n < seconds * 60 && G.status === 'playing' && !did(); n++) { E.cam.yaw = 0; const o = hands(G, G.time) || {}; E.input.auto = o.move || null; E.input.held.a = !!o.a; E.input.held.b = !!o.b; E.simulate(1 / 60); }
    E.blind = false; E.input.auto = null; E.input.held.a = E.input.held.b = false; E.simulate(0.05); await E.capture(); return did(); }, type, seconds);
  ok('the lock lesson starts in Lock and key', await begin('lock', 'lock'), '');
  l = await note(); ok('it begins by asking for Play', l.title === 'Play it' && await ringOn('#bPlay'), JSON.stringify([l.title, l.under]));
  const plate = await ev(() => window.__studio.store.list().find((e) => e.name === 'Plate').id);
  await pressRing(); await atStep(1, 20000); await frame(); l = await note();
  ok('after Play it sends you to the plate', l.step === 1 && l.title === 'The plate' && /stone plate/.test(l.say), l.say);
  const went = await botUntil('go'); await atStep(2); await frame(); l = await note();
  ok('stepping on the plate moves it on to the knot, with the button this device has', went && l.step === 2 && l.title === 'The knot' && (PHONE ? /the big button swings the staff/ : /Space swings the staff/).test(l.say), l.say);
  const brought = await botUntil('bring'); await atStep(3); await frame(); l = await note();
  ok('breaking the knot moves it on to the key', brought && l.step === 3 && l.title === 'The key', JSON.stringify([brought, l.step, l.title]));
  await page.screenshot({ path: path.join(OUT, 'lock_1_key.png') });
  const used = await botUntil('used'); await atStep(4); await frame(); l = await note(); s = await S();
  const carried = await ev(() => window.__studio.scene.game.events.filter((e) => e.type === 'pickup').length);
  ok('the key opens the gate, and it points at Stop', used && carried === 1 && l.step === 4 && s.mode === 'play' && await ringOn('#bPlay'), JSON.stringify([used, carried, l.step, l.under]));
  await pressRing(); await atStep(5); l = await note();
  ok('back in the studio it asks for the plate', l.step === 5 && (await S()).mode === 'edit' && l.title === 'Choose the plate', JSON.stringify([l.step, l.title]));
  await ev((id) => window.__studio.scene.select(id), plate); await atStep(6); await openPanelIfAsked(); await atStep(7, 8000); l = await note();
  ok('and shows the Trigger card, the ring round its Action', l.step === 7 && l.title === 'Change what it does' && await ringOn('#insp .comp[data-comp="trigger"] .f', 3) && (await S()).waits, JSON.stringify([l.step, l.title, l.under]));
  await page.screenshot({ path: path.join(OUT, 'lock_2_card.png') });
  const set = await ev(() => { const sel = document.querySelectorAll('#insp .comp[data-comp="trigger"] .f')[3].querySelector('select'); if (!sel) return null; sel.value = 'takes away'; sel.dispatchEvent(new Event('change', { bubbles: true })); return window.__studio.store.list().find((e) => e.name === 'Plate').c.trigger.action; });
  await atStep(8); l = await note();
  ok('the action chosen in the card is kept in the world, and the lesson moves to its last words', set === 'takes away' && l.step === 8 && /Ask Chat for it too/.test(l.say), JSON.stringify([set, l.step]));
  ok('every step of the lock lesson was on screen and clear of what it pointed at', clean(), seen.join(' | '));
  await finish('lock', 'the lock lesson');
}
if (WAVES) {
  // the quest bot does what the lesson asks of the player, until the game says a thing of that kind has happened
  const botTill = (type, seconds = 20) => ev(async (type, seconds) => { const B = await import('/tools/bots.mjs'), E = window.__arcadia, G = window.__studio.scene.game, hands = (window.__hands = window.__hands && window.__hands.for === G ? window.__hands : { for: G, fn: B.questerBot() }).fn, did = () => G.events.some((e) => e.type === type); E.blind = true;
    for (let n = 0; n < seconds * 60 && G.status === 'playing' && !did(); n++) { E.cam.yaw = 0; const o = hands(G, G.time) || {}; E.input.auto = o.move || null; E.input.held.a = !!o.a; E.input.held.b = !!o.b; E.simulate(1 / 60); }
    E.blind = false; E.input.auto = null; E.input.held.a = E.input.held.b = false; E.simulate(0.05); await E.capture(); return did(); }, type, seconds);
  ok('the waves lesson starts in The long night', await begin('night', 'waves'), '');
  l = await note(); ok('it begins by asking for Play', l.title === 'Play it' && await ringOn('#bPlay'), JSON.stringify([l.title, l.under]));
  const bell = await ev(() => window.__studio.store.list().find((e) => e.name === 'Bell').id);
  await pressRing(); await atStep(1, 20000); await frame(); l = await note();
  const chipsNow = () => ev(() => [...document.querySelectorAll('#hudTop .chip')].map((c) => c.textContent));
  ok('after Play it points at the countdown, which is on the screen', l.step === 1 && l.title === 'The bell' && /Next wave/.test(l.say) && (await chipsNow()).some((t) => /^Next wave\s*0:0\d$/.test(t)), JSON.stringify([l.say, await chipsNow()]));
  await step(4.3); await atStep(2); await frame(); l = await note();
  ok('when the bell tolls it moves on to the first wave, with the button this device has', l.step === 2 && l.title === 'The first wave' && (PHONE ? /The big button swings the staff/ : /Space swings the staff/).test(l.say), l.say);
  await page.screenshot({ path: path.join(OUT, 'waves_1_wave.png') });
  const fell = await botTill('count', 45); await atStep(3); await frame(); l = await note(); s = await S();
  ok('bringing one down is counted on the screen, and it points at Stop', fell && l.step === 3 && s.mode === 'play' && await ringOn('#bPlay') && (await chipsNow()).some((t) => /^Fallen\s*[1-5] of 6$/.test(t)), JSON.stringify([fell, l.step, l.under, await chipsNow()]));
  await pressRing(); await atStep(4); l = await note();
  ok('back in the studio it asks for the bell house', l.step === 4 && (await S()).mode === 'edit' && l.title === 'Choose the bell', JSON.stringify([l.step, l.title]));
  await ev((id) => window.__studio.scene.select(id), bell); await atStep(5); await openPanelIfAsked(); await atStep(6, 8000); l = await note();
  ok('and shows the Timer card, the ring round Every', l.step === 6 && l.title === 'Change the clock' && await ringOn('#insp .comp[data-comp="timer"] .f', 1) && (await S()).waits, JSON.stringify([l.step, l.title, l.under]));
  await page.screenshot({ path: path.join(OUT, 'waves_2_card.png') });
  const set = await ev(() => { const inp = document.querySelectorAll('#insp .comp[data-comp="timer"] .f')[1].querySelector('input[type="number"]'); if (!inp) return null; inp.focus(); inp.value = '12'; inp.dispatchEvent(new Event('input', { bubbles: true })); inp.dispatchEvent(new Event('change', { bubbles: true })); inp.blur(); return window.__studio.store.list().find((e) => e.name === 'Bell').c.timer.every; });
  await atStep(7); l = await note();
  ok('the clock set in the card is kept in the world, and the lesson moves to its last words', set === 12 && l.step === 7 && /Ask Chat for one too/.test(l.say), JSON.stringify([set, l.step]));
  ok('every step of the waves lesson was on screen and clear of what it pointed at', clean(), seen.join(' | '));
  await finish('waves', 'the waves lesson');
}

const menu = await ev(() => { document.getElementById('bMenu').click(); return [...document.querySelectorAll('#menu button, #menu li')].map((b) => b.textContent).filter((t) => /fight you can change|Grow a town|Teach a car/.test(t)).length; });
ok('the three are in the World menu with the others', menu >= 3, String(menu));
const pics = await ev(async () => { const im = [...document.querySelectorAll('#menu img')]; await Promise.race([Promise.all(im.map((i) => i.decode().catch(() => {}))), new Promise((r) => setTimeout(r, 8000))]); return { n: im.length, shown: im.filter((i) => i.complete && i.naturalWidth > 0).length, missing: im.filter((i) => !(i.complete && i.naturalWidth > 0)).map((i) => i.getAttribute('src')) }; });
ok('every template in the World menu has its picture', pics.n >= 12 && pics.shown === pics.n, JSON.stringify(pics)); await page.screenshot({ path: path.join(OUT, 'menu_lessons.png') });

for (const w of walked) console.log('  walked', w);
console.log(`${pass} passed, ${fail} failed`); console.log(log.length ? [...new Set(log)].join('\n') : 'no errors or warnings logged');
await browser.close(); srv.close(); process.exit(fail ? 1 : 0);

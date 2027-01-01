// The ring, the settlement and the learning car, in the studio: what each shows while it is played, and that taps, buttons and
// the bots' hands do in the page what they do with no screen.     node cycleb_test.mjs <outDir> [phone]
import puppeteer from 'puppeteer-core';
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
const ROOT = process.env.ROOT || decodeURIComponent(new URL('../..', import.meta.url).pathname).replace(/\/$/, ''), PAGE = process.env.PAGE || 'studio.html', PORT = 9600 + Math.floor(Math.random() * 90), OUT = process.argv[2] || '/tmp/arcadia-cycleb', PHONE = process.argv[3] === 'phone';
const TYPES = { '.html': 'text/html', '.css': 'text/css', '.svg': 'image/svg+xml', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.jpg': 'image/jpeg', '.png': 'image/png', '.wasm': 'application/wasm' };
const srv = http.createServer((req, res) => { const p = path.normalize(path.join(ROOT, decodeURIComponent(req.url.split('?')[0]))); if (!p.startsWith(ROOT) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(req.url.includes('favicon') ? 204 : 404); res.end(); return; } res.writeHead(200, { 'Content-Type': TYPES[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); fs.createReadStream(p).pipe(res); }).listen(PORT, '127.0.0.1');
fs.mkdirSync(OUT, { recursive: true });
const [W, H, DPR] = PHONE ? [390, 844, 2] : [1280, 800, 1];
const browser = await puppeteer.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', headless: true, protocolTimeout: 1200000, args: ['--no-sandbox', '--enable-unsafe-webgpu', '--use-webgpu-adapter=swiftshader', '--enable-features=Vulkan', '--ignore-gpu-blocklist', `--window-size=${W},${H}`] });
const log = []; let page = null;
const load = async (extra = '') => {
  if (page) await page.close(); page = await browser.newPage(); await page.setViewport({ width: W, height: H, deviceScaleFactor: DPR, hasTouch: PHONE, isMobile: PHONE });
  page.on('console', (m) => { if (m.type() === 'error' || /^warn/.test(m.type())) log.push(`[${m.type()}] ${m.text().slice(0, 500)}`); }); page.on('pageerror', (e) => log.push('[pageerror] ' + String(e?.stack || e).slice(0, 700)));
  await page.evaluateOnNewDocument(() => { try { localStorage.clear(); } catch {} });
  await page.goto(`http://127.0.0.1:${PORT}/${PAGE}?still&welcome=0${process.env.Q || ''}${extra}`);
  await page.waitForFunction('document.body.classList.contains("live") || document.getElementById("boot")?.classList.contains("failed")', { timeout: 200000 }).catch(async () => { console.log('never went live:', log.join('\n') || '(nothing logged)'); await browser.close(); srv.close(); process.exit(2); });
};
await load();
let pass = 0, fail = 0; const ok = (name, cond, detail = '') => { if (cond) { pass++; console.log('  ok  ', name, detail); } else { fail++; console.log('  FAIL', name, detail); } };
const ev = (fn, ...a) => page.evaluate(fn, ...a);
const frame = () => ev(async () => { const E = window.__arcadia; E.simulate(0.05); await E.capture(); });
const shot = async (name) => { await ev(async () => { const E = window.__arcadia; await E.capture(); const url = await E.capture(); let im = document.getElementById('__frame'); if (!im) { im = document.createElement('img'); im.id = '__frame'; im.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;z-index:0'; E.canvas.after(im); } im.src = url; await im.decode(); E.canvas.style.visibility = 'hidden'; }); await page.screenshot({ path: path.join(OUT, name + '.png') }); await ev(() => { document.getElementById('__frame')?.remove(); window.__arcadia.canvas.style.visibility = ''; }); };
const hud = () => ev(() => { const g = window.__studio.scene.game; return g ? g.hud() : null; });
const chips = () => ev(() => [...document.querySelectorAll('#hudTop .chip')].map((c) => c.querySelector('small').textContent + ' ' + c.lastChild.textContent));
const chip = (list, w) => list.find((c) => c.startsWith(w)) || null;
const tapAt = async (x, y) => { if (PHONE) await page.touchscreen.tap(x, y); else await page.mouse.click(x, y); };
// a bot from tools/bots.mjs at the controls, for some seconds of game time or until the game ends
const bot = (which, seconds) => ev(async (which, seconds) => { const B = await import('/tools/bots.mjs'), E = window.__arcadia, G = window.__studio.scene.game, hands = (window.__hands = window.__hands && window.__hands.for === G ? window.__hands : { for: G, fn: B[which]() }).fn; E.blind = true;
  for (let n = 0; n < seconds * 60 && G.status === 'playing'; n++) { const o = hands(G, G.time) || {}; E.input.auto = o.move || null; E.input.held.a = !!o.a; E.input.held.b = !!o.b; E.simulate(1 / 60); } E.blind = false; E.input.auto = null; E.input.held.a = E.input.held.b = false; E.simulate(1 / 60); return { status: G.status, reason: G.reason, time: +G.time.toFixed(1) }; }, which, seconds);
const things = () => ev(() => window.__arcadia.entities.length);

// ================================================================================================ 1. the ring
await ev(() => window.__studio.startFrom('arena')); await frame();
const A = await ev(() => { const S = window.__studio, L = S.store.list(); return { n: L.length, goal: S.store.doc.settings.game.goal, ring: L.find((e) => e.c.zone)?.id, me: L.find((e) => e.c.player)?.id, foes: L.filter((e) => e.c.bot && e.c.shoot).length }; });
ok('the ring template opens: seven fighters, cover, and a ring on the flag', A.n >= 53 && A.goal === 'clear' && A.foes === 6 && !!A.ring && !!A.me, JSON.stringify(A));
await ev(() => Object.assign(window.__arcadia.cam, { tx: 0, ty: 0, tz: 4, yaw: 0.5, pitch: 0.62, dist: 128 })); await frame(); await shot('01_ring_edit');
await ev((id) => window.__studio.scene.select(id), A.me); await frame(); if (PHONE) { const isOpen = await ev(() => document.getElementById('pInspect').classList.contains('open')); if (!isOpen) await page.tap('#dock [data-panel="pInspect"]'); }
let cards = await ev(() => [...document.querySelectorAll('#insp .comp')].map((c) => c.dataset.comp));
ok('the player\u2019s card shows what makes a fighter: Health, Shoots, Builds', ['player', 'walk', 'health', 'shoot', 'build'].every((c) => cards.includes(c)), cards.join(' '));
await ev((id) => window.__studio.scene.select(id), A.ring); await frame();
const zoneFields = await ev(() => [...document.querySelectorAll('#insp .comp[data-comp="zone"] .f')].map((f) => f.textContent.trim().split(/\s+/)[0]));
ok('the flag\u2019s Ring card has its five settings', zoneFields.length === 5 && ['Radius', 'To', 'Wait', 'Over', 'Hurt'].every((w) => zoneFields.includes(w)), zoneFields.join(' '));
if (PHONE) await ev(() => document.querySelector('#pInspect.open .close, #pInspect.open [data-close]')?.click());
await ev(() => window.__studio.setPlay(true)); await frame();
let h = await hud(), c = await chips();
ok('play starts: six to beat, six walls, the ring waiting', h.status === 'playing' && h.remaining === 6 && h.walls === 6 && h.ring && Math.round(h.ring.r) === 62 && !h.ring.closing && !h.ring.out, JSON.stringify([h.remaining, h.walls, h.ring]));
ok('the chips say so', !!chip(c, 'Health') && chip(c, 'Left') === 'Left 6' && chip(c, 'Walls') === 'Walls 6' && /^Ring closes in \d+$/.test(chip(c, 'Ring') || ''), c.join(' | '));
const btn = await ev(() => ({ a: document.getElementById('bStrike').textContent, aHidden: document.getElementById('bStrike').hidden, b: document.getElementById('bJump').textContent, bHidden: document.getElementById('bJump').hidden, hold: window.__arcadia.overlayHold, mode: window.__arcadia.input.mode }));
ok('the buttons are Shoot and Wall', btn.a === 'Shoot' && btn.b === 'Wall' && !btn.aHidden && !btn.bHidden && btn.mode === 'play', JSON.stringify(btn));
await shot('02_ring_start');
// a wall, by the button itself
const n0 = await things();
await ev(() => { const b = document.getElementById('bJump'); b.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerId: 7 })); window.__arcadia.simulate(1 / 30); b.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerId: 7 })); window.__arcadia.simulate(1 / 30); }); await frame();
h = await hud(); const wall = await ev(() => { const E = window.__arcadia, w = E.entities.filter((e) => e.kind === 'shape:box' && e.name === 'Wall'), G = window.__studio.scene.game, p = G.at(G.player); return { n: w.length, d: w[0] ? Math.hypot(w[0].node.position.x - p[0], w[0].node.position.z - p[2]) : null, fixed: w[0] ? w[0].body.isFixed() : null }; });
ok('the Wall button raises a wall a step ahead, and one is used up', wall.n === 1 && Math.abs(wall.d - 1.7) < 0.25 && wall.fixed && h.walls === 5 && (await things()) === n0 + 1, JSON.stringify(wall) + ' walls ' + h.walls);
// the fight, with the bot's hands
let r = await bot('fighterBot', 9); await frame(); h = await hud(); c = await chips();
const seen = await ev(() => { const G = window.__studio.scene.game, m = window.__studio.scene.marks(), ev = G.events; return { marks: m, shots: ev.filter((e) => e.type === 'shot').length, mine: ev.filter((e) => e.type === 'shot' && e.id === G.player.id).length, hurts: ev.filter((e) => e.type === 'hurt').length, bolts: G.bolts.length }; });
ok('bolts fly: the bots fire, the player fires, and somebody is hit', seen.shots >= 6 && seen.mine >= 1 && seen.hurts >= 1, JSON.stringify(seen));
ok('what is in the air is drawn, and the ring with it', seen.marks.bolts === seen.bolts && seen.marks.ring === true, JSON.stringify(seen.marks));
await shot('03_ring_fight');
r = await bot('fighterBot', 14); await frame(); h = await hud(); c = await chips();
ok('the ring has begun to close, and its chip gives its size', h.ring.closing && h.ring.r < 60 && /^Ring \d+ m$/.test(chip(c, 'Ring') || ''), `${h.ring.r.toFixed(1)} m | ${chip(c, 'Ring')}`); await shot('04_ring_closing');
// outside the ring: the chip warns, and it bites
if (h.status === 'playing') { const bit = await ev(() => { const E = window.__arcadia, G = window.__studio.scene.game, W = G.player.walker, R = G.ring, hp = G.player.hp; W.place(R.x, 0, R.z + R.r + 6, Math.PI); G.player.safe = 0; E.simulate(1.3); return { out: G.hud().ring.out, hp0: hp, hp: G.player.hp, status: G.status }; }); await frame(); c = await chips();
  ok('outside it, the chip says so and a heart goes each second', bit.out && bit.hp < bit.hp0 && chip(c, 'Ring') === 'Ring Outside!' && (await ev(() => document.querySelector('#hudTop .chip[data-k="ring"]').classList.contains('low'))), JSON.stringify(bit) + ' | ' + chip(c, 'Ring')); await shot('05_ring_outside');
  await ev(() => { const G = window.__studio.scene.game, R = G.ring; G.player.walker.place(R.x + 3, 0, R.z + 3, 0); }); }
r = await bot('fighterBot', 150); await frame(); h = await hud();
const endCard = await ev(() => ({ shown: !document.getElementById('hudEnd').hidden, cls: document.getElementById('hudEnd').className, title: document.querySelector('#hudEnd h3').textContent, text: document.querySelector('#hudEnd p').textContent, keep: !document.getElementById('hudKeep').hidden }));
ok('the round ends, one way or the other, and says how', (r.status === 'won' || r.status === 'lost') && endCard.shown && endCard.cls === r.status && !endCard.keep, JSON.stringify([r, endCard])); await shot('06_ring_end');
await ev(() => document.getElementById('hudAgain').click()); await frame(); h = await hud();
ok('Play again is a fresh round: six to beat, six walls, nothing in the air, the walls of the last round gone', h.status === 'playing' && h.remaining === 6 && h.walls === 6 && h.time < 0.5 && (await ev(() => window.__studio.scene.game.bolts.length === 0 && window.__arcadia.entities.filter((e) => e.kind === 'shape:box' && e.name === 'Wall').length === 0)), JSON.stringify([h.remaining, h.walls, h.time]));
await ev(() => window.__studio.setPlay(false)); await frame();
ok('back in the editor nothing of the fight is left', (await things()) === n0 && (await ev(() => { const m = window.__studio.scene.marks(); return !window.__arcadia.overlayHold && m.bolts === 0 && !m.ring && !m.mark; })), String(await things()));

// ================================================================================================ 2. the settlement
await ev(() => window.__studio.startFrom('settle')); await frame();
const n1 = await things();
await ev(() => window.__studio.setPlay(true)); await frame(); h = await hud(); c = await chips();
const S0 = await ev(() => ({ mode: window.__arcadia.input.mode, joy: getComputedStyle(document.getElementById('joy')).display, pad: [document.getElementById('bStrike').hidden, document.getElementById('bJump').hidden], bar: !document.getElementById('hudBuild').hidden, buttons: [...document.querySelectorAll('#hudBuild button')].map((b) => b.firstChild.textContent + ' / ' + b.querySelector('small').textContent + (b.classList.contains('cannot') ? ' (no)' : '')), goal: document.getElementById('hudGoal').hidden ? null : document.getElementById('hudGoal').textContent }));
ok('the settlement plays as a map: no stick, no buttons, nobody to walk as', S0.mode === 'roam' && S0.joy === 'none' && S0.pad.every(Boolean) && h.town && h.town.people === 4, JSON.stringify([S0.mode, S0.joy, S0.pad]));
ok('the chips give the stage, the people and the stores', chip(c, 'Hamlet') === 'Hamlet 4 / 4' && chip(c, 'Food') === 'Food 30' && chip(c, 'Wood') === 'Wood 40' && chip(c, 'Stone') === 'Stone 0', c.join(' | '));
ok('what the next stage asks is told', S0.goal === 'Reach ten people: 4 of 10 people', String(S0.goal));
ok('ten things to build, each with its price; what cannot be paid for is dimmed', S0.bar && S0.buttons.length === 10 && S0.buttons[0] === 'House / wood 12' && S0.buttons.some((b) => /^Mill .* \(no\)$/.test(b)) && S0.buttons.filter((b) => / \(no\)$/.test(b)).length === 5, S0.buttons.join(' | '));
const barBox = await ev(() => { const b = document.getElementById('hudBuild'), r = b.getBoundingClientRect(), k = b.firstElementChild.getBoundingClientRect(); return { w: Math.round(r.width), sw: b.scrollWidth, cw: b.clientWidth, bottom: Math.round(innerHeight - r.bottom), kh: Math.round(k.height), kw: Math.round(k.width), left: Math.round(k.left) }; });
ok(PHONE ? 'on a phone the row is wider than the screen and scrolls; each button is big enough for a thumb' : 'the row sits along the bottom, each button big enough to press', barBox.kh >= 44 && barBox.bottom >= 8 && barBox.bottom < 40 && (PHONE ? barBox.sw > barBox.cw + 100 && barBox.left >= 0 : barBox.sw <= barBox.cw + 1), JSON.stringify(barBox));
await shot('07_settle_start');
// a tap with nothing chosen, then a building chosen and the ground tapped
const spot = await ev(() => { const E = window.__arcadia, G = window.__studio.scene.game, T = G.town, o = T.buildings[0].pos; for (let r = 9; r < 30; r += 1.5) for (let a = 0; a < 6.28; a += 0.4) { const x = o[0] + Math.sin(a) * r, z = o[2] + Math.cos(a) * r, y = G.terrain.heightAt(x, z); if (T.canBuild('hamlet:house', [x, y, z]) !== true) continue; const p = E.project([x, y, z]); if (p && p[0] > 60 && p[0] < innerWidth - 60 && p[1] > 190 && p[1] < innerHeight - 200) { const hit = E.pick(p[0], p[1]); if (hit && Math.hypot(hit.point[0] - x, hit.point[2] - z) < 1.5) return { x, z, px: p[0], py: p[1] }; } } return null; });
ok('there is open ground in view to build on', !!spot, JSON.stringify(spot));
await tapAt(spot.px, spot.py); await frame(); h = await hud();
ok('a tap with nothing chosen builds nothing, and says to choose', h.town.buildings === 2 && /^Choose something to build/.test(h.say || ''), String(h.say));
await ev(() => document.querySelector('#hudBuild [data-kind="hamlet:house"]').click()); await frame(); h = await hud();
ok('choosing a house rings its button and says what it is', (await ev(() => document.querySelector('#hudBuild [data-kind="hamlet:house"]').getAttribute('aria-pressed'))) === 'true' && /^House: Room for four people\. Tap the ground to build it\.$/.test(h.say || ''), String(h.say));
await tapAt(spot.px, spot.py); await frame(); h = await hud(); c = await chips();
const B1 = await ev((s) => { const E = window.__arcadia, G = window.__studio.scene.game, made = E.entities.filter((e) => e.kind === 'hamlet:house' && Math.hypot(e.node.position.x - s.x, e.node.position.z - s.z) < 2); return { made: made.length, fixed: made[0]?.body.isFixed(), events: G.events.filter((e) => e.type === 'build').length, last: G.town.buildings.at(-1).kind }; }, spot);
ok('a tap on the ground raises it there: a real house, paid for, with room for four more', B1.made === 1 && B1.fixed && B1.events === 1 && h.town.buildings === 3 && h.town.homes === 8 && Math.abs(h.town.wood - 28) < 1 && chip(c, 'Hamlet') === 'Hamlet 4 / 8' && (await things()) === n1 + 1, JSON.stringify(B1) + ' ' + c.join(' | '));
await tapAt(spot.px, spot.py); await frame(); h = await hud();
ok('a second tap on the same spot is refused, with the reason', h.town.buildings === 3 && /^Too close to the house/.test(h.say || ''), String(h.say)); await shot('08_settle_built');
// the view: a drag slides the map and builds nothing
const cam0 = await ev(() => { const c = window.__arcadia.cam; return [c.tx, c.tz, c.yaw]; });
if (PHONE) { const cdp = await page.createCDPSession(), pt = (x, y) => [{ x, y, id: 1 }]; await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: pt(200, 380) }); for (let i = 1; i <= 6; i++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: pt(200 - i * 18, 380 + i * 10) }); await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); }
else { await page.mouse.move(640, 380); await page.mouse.down(); for (let i = 1; i <= 6; i++) await page.mouse.move(640 - i * 30, 380 + i * 12); await page.mouse.up(); }
await frame(); const cam1 = await ev(() => { const c = window.__arcadia.cam; return [c.tx, c.tz, c.yaw]; }); h = await hud();
ok('a drag slides the map, turns nothing and builds nothing', Math.hypot(cam1[0] - cam0[0], cam1[1] - cam0[1]) > 3 && Math.abs(cam1[2] - cam0[2]) < 1e-6 && h.town.buildings === 3, `moved ${Math.hypot(cam1[0] - cam0[0], cam1[1] - cam0[1]).toFixed(1)} m`);
// the rest, by the bot
r = await bot('settlerBot', 80); await frame(); h = await hud(); c = await chips();
ok('fed and housed, people come and the hamlet becomes a village', h.town.stage === 'Village' && h.town.people >= 10 && /^Village \d+ \/ \d+$/.test(chip(c, 'Village') || '') && /eighteen people and build a mill: \d+ of 18 people, mill not built yet$/.test(await ev(() => document.getElementById('hudGoal').textContent)), c.join(' | ') + ' | ' + (await ev(() => document.getElementById('hudGoal').textContent)));
await ev(() => Object.assign(window.__arcadia.cam, { dist: 64 })); await frame(); await shot('09_settle_village');
r = await bot('settlerBot', 420); await ev(() => Object.assign(window.__arcadia.cam, { dist: 84 })); await frame(); h = await hud();
const end2 = await ev(() => ({ shown: !document.getElementById('hudEnd').hidden, title: document.querySelector('#hudEnd h3').textContent, text: document.querySelector('#hudEnd p').textContent, bar: document.getElementById('hudBuild').hidden, houses: window.__arcadia.entities.filter((e) => e.kind.startsWith('hamlet:')).length }));
ok('built up in order, the valley has its town', r.status === 'won' && r.reason === 'The valley has its town' && end2.shown && end2.title === 'You win' && end2.bar && h.town.people >= 28 && end2.houses > 14, JSON.stringify([r, end2.text, h.town.people, end2.houses])); await shot('10_settle_town');
await ev(() => window.__studio.setPlay(false)); await frame();
ok('back in the editor the valley is as it was: what was built in play is gone, the document untouched', (await things()) === n1 && (await ev(() => window.__studio.store.list().length)) === 13 && (await ev(() => window.__arcadia.input.mode)) === 'edit', String(await things()));

// ================================================================================================ 3. the car that learns
await ev(() => window.__studio.startFrom('circuit')); await frame();
const white = await ev(() => window.__studio.store.list().find((e) => e.name === 'White car').id);
await ev((id) => window.__studio.scene.select(id), white); await frame(); if (PHONE) { const isOpen = await ev(() => document.getElementById('pInspect').classList.contains('open')); if (!isOpen) await page.tap('#dock [data-panel="pInspect"]'); }
const mindCard = await ev(() => { const c = document.querySelector('#insp .comp[data-comp="mind"]'); return c ? { title: c.querySelector('strong').textContent, fields: [...c.querySelectorAll('.f')].map((f) => f.textContent.trim().split(/\s+/)[0]) } : null; });
ok('the white car has a Mind card, with what it learns from and nothing to type', mindCard && mindCard.title === 'Mind' && mindCard.fields.length === 1 && mindCard.fields[0].startsWith('Learns'), JSON.stringify(mindCard));
if (PHONE) await ev(() => document.querySelector('#pInspect.open .close, #pInspect.open [data-close]')?.click());
await page.waitForFunction('window.__studio.minds', { timeout: 30000 }).catch(() => {});
const nets = await ev(() => window.__studio.minds && { backend: window.__studio.minds.backend, wasm: window.__studio.minds.wasm, error: window.__studio.minds.error });
ok('ruv-FANN is loaded as WebAssembly for minds to learn on', nets && nets.wasm && /^ruv-fann wasm/.test(nets.backend), JSON.stringify(nets));
await ev(() => window.__studio.setPlay(true)); await frame(); c = await chips();
ok('at the start the white car is only watching', chip(c, 'White car') === 'White car watching', c.join(' | '));
r = await bot('driverBot', 14); await frame(); c = await chips(); let m = await ev(() => window.__studio.scene.game.minds()[0]);
ok('as the player drives it takes lessons', m.lessons > 500 && m.backend === nets.backend && /^White car (learning|drives \d+%)$/.test(chip(c, 'White car') || ''), `${m.lessons} lessons, trust ${m.trust.toFixed(2)} | ${chip(c, 'White car')}`); await shot('11_mind_learning');
r = await bot('driverBot', 30); await frame(); c = await chips(); m = await ev(() => window.__studio.scene.game.minds()[0]);
ok('and is given the wheel as what it learned earns trust', m.trust > 0.4 && m.hands > 0 && /^White car drives \d+%$/.test(chip(c, 'White car') || ''), `trust ${m.trust.toFixed(2)}, hands ${m.hands.toFixed(2)}, the pilot took over ${m.saves} times | ${chip(c, 'White car')}`); await shot('12_mind_driving');
r = await bot('driverBot', 150); await frame();
const keep = await ev(() => { const b = document.getElementById('hudKeep'); return { end: !document.getElementById('hudEnd').hidden, shown: !b.hidden, text: b.textContent }; });
ok('when the race is over, what it learned can be kept', (r.status === 'won' || r.status === 'lost') && keep.end && keep.shown && keep.text === 'Keep what white car learned', JSON.stringify([r, keep])); await shot('13_mind_keep');
if (PHONE) await page.tap('#hudKeep'); else await page.click('#hudKeep'); await frame();
const kept = await ev((id) => { const S = window.__studio, e = S.store.get(id), k = e.c.mind.keep; let p = null; try { p = JSON.parse(k); } catch { /* not kept */ } return { len: k.length, steps: p && p.steps, layers: p && JSON.parse(p.json).layers.length, hidden: document.getElementById('hudKeep').hidden, toast: document.getElementById('toast').textContent }; }, white);
ok('Keep writes it into the world: a small network, as text', kept.len > 800 && kept.len < 4000 && kept.steps > 300 && kept.layers === 2 && kept.hidden && /^Kept in the world/.test(kept.toast), JSON.stringify(kept));
await ev(() => document.getElementById('hudAgain').click()); await frame(); m = await ev(() => window.__studio.scene.game.minds()[0]); c = await chips();
ok('the next race it starts already knowing how', m.steps === kept.steps && m.trust > 0.4 && m.lessons === 0 && /^White car drives \d+%$/.test(chip(c, 'White car') || ''), `trust ${m.trust.toFixed(2)} from the first moment | ${chip(c, 'White car')}`);
await ev(() => window.__studio.setPlay(false)); await ev(() => window.__studio.store.undo()); await frame();
ok('and keeping it is one step that undo takes back', (await ev((id) => window.__studio.store.get(id).c.mind.keep, white)) === '');

// ---- the same on the plain network, as the artifact has it (no WebAssembly there)
await load('&minds=plain'); await ev(() => window.__studio.startFrom('circuit')); await frame(); await page.waitForFunction('window.__studio.minds', { timeout: 30000 }).catch(() => {});
await ev(() => window.__studio.setPlay(true)); await frame(); r = await bot('driverBot', 40); await frame(); c = await chips(); m = await ev(() => window.__studio.scene.game.minds()[0]);
ok('told to use the plain network, a mind learns just the same', (await ev(() => window.__studio.minds.backend)) === 'plain' && m.backend === 'plain' && m.lessons > 1500 && m.trust > 0.4 && /^White car drives \d+%$/.test(chip(c, 'White car') || ''), `${m.lessons} lessons, trust ${m.trust.toFixed(2)} | ${chip(c, 'White car')}`);

const noise = [...new Set(log)];
console.log(`${pass} passed, ${fail} failed`); console.log(noise.length ? noise.slice(0, 14).join('\n') : 'no errors or warnings logged');
await browser.close(); srv.close(); process.exit(fail ? 1 : 0);

// Game regression in the studio: behaviours in the inspector, a template with a goal, the HUD, winning and losing.
// Headless Chrome with software WebGPU, loop stopped (?still).   node game_test.mjs <outDir> [phone]
import puppeteer from 'puppeteer-core';
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
const ROOT = process.env.ROOT || decodeURIComponent(new URL('../..', import.meta.url).pathname).replace(/\/$/, ''), PAGE = process.env.PAGE || 'studio.html', PORT = 9900 + Math.floor(Math.random() * 90), OUT = process.argv[2] || '/tmp/arcadia-game', PHONE = process.argv[3] === 'phone';
const TYPES = { '.html': 'text/html', '.css': 'text/css', '.svg': 'image/svg+xml', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.jpg': 'image/jpeg', '.png': 'image/png', '.wasm': 'application/wasm' };
const srv = http.createServer((req, res) => { const p = path.normalize(path.join(ROOT, decodeURIComponent(req.url.split('?')[0]))); if (!p.startsWith(ROOT) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(404); res.end('nf'); return; } res.writeHead(200, { 'Content-Type': TYPES[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); fs.createReadStream(p).pipe(res); }).listen(PORT, '127.0.0.1');
fs.mkdirSync(OUT, { recursive: true });
const [W, H, DPR] = PHONE ? [390, 844, 2] : [1280, 800, 1];
const browser = await puppeteer.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', headless: true, protocolTimeout: 900000, args: ['--no-sandbox', '--enable-unsafe-webgpu', '--use-webgpu-adapter=swiftshader', '--enable-features=Vulkan', '--ignore-gpu-blocklist', `--window-size=${W},${H}`] });
const page = await browser.newPage(); await page.setViewport({ width: W, height: H, deviceScaleFactor: DPR, hasTouch: PHONE, isMobile: PHONE });
const log = []; page.on('console', (m) => { if (m.type() === 'error' || /^warn/.test(m.type())) log.push(`[${m.type()}] ${m.text().slice(0, 500)}`); }); page.on('pageerror', (e) => log.push('[pageerror] ' + String(e?.stack || e).slice(0, 700)));
await page.evaluateOnNewDocument(() => { try { localStorage.clear(); } catch {} });
await page.goto(`http://127.0.0.1:${PORT}/${PAGE}?still${process.env.Q || ""}`);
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

// ---- 1. behaviours in the inspector
const coin = await ev(() => window.__studio.addKind('item:coin')); await frame(); await open('pInspect');
let cards = await ev(() => [...document.querySelectorAll('#insp .comp')].map((c) => c.dataset.comp + ':' + c.querySelector('strong').textContent));
ok('a coin arrives with its behaviours, shown as cards', cards.join() === 'pickup:Pickup,spin:Spins', cards.join());
await ev(() => { const row = [...document.querySelectorAll('#insp .comp[data-comp="pickup"] .f')].find((f) => /Amount/.test(f.textContent)), inp = row.querySelector('input[type=number]'); inp.value = '7'; inp.dispatchEvent(new Event('input', { bubbles: true })); inp.dispatchEvent(new Event('change', { bubbles: true })); });
ok('a behaviour\u2019s setting is changed from its card', (await ev((id) => window.__studio.store.get(id).c.pickup.amount, coin)) === 7);
const opts = await ev(() => [...document.querySelectorAll('#addComp option')].map((o) => o.value).filter(Boolean));
ok('the list offers what the thing does not have yet, and not what only people can do', opts.includes('hazard') && opts.includes('trigger') && !opts.includes('pickup') && !opts.includes('walk'), opts.join(' '));
await ev(() => { const s = document.getElementById('addComp'); s.value = 'hazard'; s.dispatchEvent(new Event('change', { bubbles: true })); });
cards = await ev(() => [...document.querySelectorAll('#insp .comp')].map((c) => c.dataset.comp));
ok('adding a behaviour gives it a card with its defaults', cards.includes('hazard') && (await ev((id) => window.__studio.store.get(id).c.hazard.damage, coin)) === 1, cards.join());
await shot('01_behaviours');
await ev(() => document.querySelector('#insp .comp[data-comp="hazard"] .x').click());
ok('and removing it takes the card away', !(await ev((id) => 'hazard' in window.__studio.store.get(id).c, coin)) && (await ev(() => document.querySelectorAll('#insp .comp').length)) === 2);
await ev(() => window.__studio.store.undo()); ok('undo brings the behaviour back', await ev((id) => 'hazard' in window.__studio.store.get(id).c, coin));
await ev(() => window.__studio.scene.select(null));
const game = await ev(() => { const f = [...document.querySelectorAll('#insp fieldset')].find((x) => x.querySelector('legend')?.textContent === 'Game'); return f ? { hint: f.querySelector('.hint').textContent, fields: [...f.querySelectorAll('.f label')].map((l) => l.textContent) } : null; });
ok('with nothing selected the inspector holds the game\u2019s rules', game && /No goal/.test(game.hint) && game.fields.length === 11 && ['Balance and finishing strokes', 'Fights in turns', 'Goes on where it was left', 'Made by'].every((f) => game.fields.includes(f)), game && game.fields.join(', '));
if (PHONE) await page.tap('#dock [data-panel="pInspect"]');

// ---- 2. a template with a goal
await ev(() => window.__studio.startFrom('dash')); await frame();
const d0 = await ev(() => { const s = window.__studio.store; return { n: s.doc.order.length, name: s.doc.meta.name, goal: s.doc.settings.game.goal, text: JSON.stringify(s.doc) }; });
ok('the dash template opens', d0.n > 40 && d0.name === 'Dockside dash' && d0.goal === 'reach', `${d0.n} things`);
await ev(() => { const c = window.__arcadia.cam; Object.assign(c, { tx: 12, ty: 3, tz: 0, yaw: 0.35, pitch: 0.3, dist: 26 }); }); await frame(); await shot('02_dash_edit');
await ev(() => window.__studio.setPlay(true)); await frame();
const h0 = await hud(), intro = await ev(() => ({ shown: !document.getElementById('hudIntro').hidden, title: document.querySelector('#hudIntro h3').textContent }));
ok('playing starts the game: a player, three lives, three hit points', h0 && h0.status === 'playing' && h0.lives === 3 && h0.hp === 3 && h0.buttons.b === 'Jump' && h0.buttons.a === 'Strike', JSON.stringify(h0).slice(0, 160));
ok('the title and brief are shown', intro.shown && intro.title === 'Dockside dash'); ok('the HUD shows health, lives and the clock', (await chips()).join('|').replace(/\s+/g, ' ').includes('Health') && (await chips()).some((c) => /Lives3/.test(c)) && (await chips()).some((c) => /Time0:0/.test(c)), (await chips()).join(' | '));
ok('the jump button is offered', await ev(() => !document.getElementById('bJump').hidden && !document.getElementById('bStrike').hidden));
await shot('03_dash_start');
const p0 = await ev(() => { const w = window.__studio.scene.hero; return [w.x, w.y, w.z]; });
await sim(1.0, { move: [1, 0] }); const p1 = await ev(() => { const w = window.__studio.scene.hero; return [w.x, w.y, w.z]; }), h1 = await hud();
ok('the stick runs the runner along the lane and coins are taken', p1[0] - p0[0] > 4 && Math.abs(p1[2] - p0[2]) < 0.1 && h1.score >= 3, `x ${p0[0].toFixed(1)} -> ${p1[0].toFixed(1)}, score ${h1.score}`);
await sim(0.3, { move: [1, 0], b: true }); const p2 = await ev(() => window.__studio.scene.hero.y);
ok('the jump button lifts it', p2 - p1[1] > 0.7, `y ${p1[1].toFixed(2)} -> ${p2.toFixed(2)}`);
await ev(() => { window.__arcadia.simulate(0.6); }); await frame(); await shot('04_dash_run');
ok('the side camera looks square on at the lane', Math.abs(await ev(() => window.__arcadia.cam.yaw)) < 0.05);
ok('the score chip follows', (await chips()).some((c) => /^Score\s*\d/.test(c)), (await chips()).join(' | '));

// ---- 3. falling costs a life and brings the runner back; the last life ends the game
await ev(() => { const w = window.__studio.scene.hero; w.place(13.6, 2.2, 0); }); await sim(1.2);
let h = await hud(); const back = await ev(() => window.__studio.scene.hero.x);
ok('a fall costs a life and starts again from the start', h.lives === 2 && Math.abs(back - p0[0]) < 2, `lives ${h.lives}, x ${back.toFixed(1)}`);
await ev(() => { window.__studio.scene.hero.place(13.6, 2.2, 0); }); await sim(1.2); await ev(() => { window.__studio.scene.hero.place(13.6, 2.2, 0); }); await sim(1.2); await frame();
h = await hud(); const end = await ev(() => ({ shown: !document.getElementById('hudEnd').hidden, cls: document.getElementById('hudEnd').className, head: document.querySelector('#hudEnd h3').textContent, why: document.querySelector('#hudEnd p').textContent }));
ok('the last life ends the game, and the page says so', h.status === 'lost' && end.shown && end.cls === 'lost' && end.head === 'Game over' && /No lives left/.test(end.why), end.why);
await shot('05_dash_lost');
await ev(() => document.getElementById('hudAgain').click()); await frame(); h = await hud();
ok('"Play again" starts a fresh run', h.status === 'playing' && h.lives === 3 && h.score === 0 && await ev(() => document.getElementById('hudEnd').hidden));

// ---- 4. winning
await ev(() => { const s = window.__studio.store, flag = s.list().find((e) => e.name === 'Finish'); window.__studio.scene.hero.place(flag.pos[0] - 3, flag.pos[1] + 0.05, flag.pos[2]); }); await sim(1.0, { move: [1, 0] }); await frame();
h = await hud(); const won = await ev(() => ({ shown: !document.getElementById('hudEnd').hidden, cls: document.getElementById('hudEnd').className, head: document.querySelector('#hudEnd h3').textContent }));
ok('reaching the flag wins', h.status === 'won' && won.shown && won.cls === 'won' && won.head === 'You win', h.reason);
await shot('06_dash_won');
await ev(() => document.getElementById('hudBack').click()); await frame();
const after = await ev(() => ({ mode: window.__studio.scene.mode, same: JSON.stringify(window.__studio.store.doc), playing: document.body.classList.contains('playing') }));
ok('"Back to building" returns to the world exactly as it was', after.mode === 'edit' && !after.playing && after.same === d0.text);

// ---- 5. a race: a car, the chase camera, the gates
await ev(() => window.__studio.startFrom('circuit')); await frame();
await ev(() => { const c = window.__arcadia.cam; Object.assign(c, { tx: -55, ty: 0, tz: 5, yaw: 0.5, pitch: 0.75, dist: 190 }); }); await frame(); await shot('07_circuit_edit');
await ev(() => window.__studio.setPlay(true)); await frame();
let hr = await hud(); const cam0 = await ev(() => window.__arcadia.cam.yaw);
ok('the circuit starts as a race of four, the player last to be passed and first on the grid', hr.goal === 'race' && hr.lap.join() === '1,3,0,12' && hr.place.join() === '1,4' && hr.buttons.a === 'Brake' && hr.buttons.b === 'Reset', JSON.stringify([hr.lap, hr.place, hr.buttons]));
ok('the camera starts behind the car', Math.abs(((cam0 - Math.PI) % 6.2832 + 9.4248) % 6.2832 - 3.1416) < 0.2, cam0.toFixed(2));
await sim(4.0, { move: [0, 1] }); await frame(); hr = await hud(); const car = await ev(() => { const T = window.__studio.scene.game.player, p = window.__studio.scene.game.at(T); return { z: p[2], y: p[1], speed: T.car.speed, up: T.car.up }; });
ok('the throttle pulls it away down the straight', car.z > 35 && car.speed > 18 && car.up > 0.98 && Math.abs(car.y) < 0.1, JSON.stringify(car)); ok('the first gate is counted and the speed is shown', hr.lap[2] >= 1 && hr.speed > 60, `gate ${hr.lap[2]}, ${Math.round(hr.speed)} km/h`);
lastChips = await chips(); ok('the chips show lap, gate, place and speed', ['Lap', 'Gate', 'Place', 'km/h', 'Time'].every((w) => chipsHave(w)), lastChips.join(' | '));
await shot('08_circuit_drive');
// the rest of the lap on autopilot (the same hands the rivals have), to see gates and laps add up on screen
await ev(() => { const E = window.__arcadia, G = window.__studio.scene.game; for (let i = 0; i < 60 * 30 && G.player.lap < 1; i++) { const p = G.pilot(); E.input.auto = p.move; E.input.held.a = !!p.a; E.simulate(1 / 60); } E.input.auto = null; E.input.held.a = false; }); await frame(); hr = await hud();
ok('a lap is counted when the finish line is crossed', hr.lap[0] === 2 && hr.time > 15 && hr.time < 45, `lap ${hr.lap[0]} after ${hr.time.toFixed(1)} s`); await shot('09_circuit_lap');
await ev(() => window.__studio.setPlay(false)); await frame();

// ---- 6. flying: an island, rings, an aeroplane
await ev(() => window.__studio.startFrom('rings')); await new Promise((r) => setTimeout(r, 450)); await frame(); await frame();
const isl = await ev(() => { const E = window.__arcadia; return { terrain: !!E.terrain, water: E.waterY, mid: E.heightAt(0, 0), hill: Math.max(E.heightAt(60, 40), E.heightAt(-70, 60), E.heightAt(40, -80)), ...(() => { let lo = 1e9, hi = -1e9; for (let x = -400; x <= 400; x += 20) for (let z = -400; z <= 400; z += 20) { const y = E.heightAt(x, z); lo = Math.min(lo, y); hi = Math.max(hi, y); } return { sea: lo, top: hi }; })() }; });
ok('the strait is land with hills, and water between', isl.terrain && isl.top > 20 && isl.sea < isl.water - 0.5 && Math.abs(isl.water + 0.9) < 1e-6, JSON.stringify(isl));
await ev(() => { const c = window.__arcadia.cam; Object.assign(c, { tx: 0, ty: 4, tz: 0, yaw: 0.6, pitch: 0.5, dist: 330 }); }); await frame(); await shot('10_island_edit');
await ev(() => window.__studio.setPlay(true)); await frame(); let hf = await hud();
ok('the aeroplane is the player and is in the air', hf.buttons.a === 'Boost' && hf.buttons.b === 'Slow' && hf.alt > 20 && hf.speed > 80 && hf.lives === 3, JSON.stringify([hf.alt, hf.speed, hf.buttons]));
const f0 = await ev(() => window.__studio.scene.game.at(window.__studio.scene.game.player));
await sim(1.5, { move: [0, 1] }); const f1 = await ev(() => window.__studio.scene.game.at(window.__studio.scene.game.player)); await sim(1.5, { move: [1, 0] }); const f2 = await ev(() => { const G = window.__studio.scene.game; return { p: G.at(G.player), yaw: G.player.plane.yaw, roll: G.player.plane.roll }; });
ok('stick back climbs, stick right banks and turns right', f1[1] - f0[1] > 5 && f1[2] - f0[2] > 25 && f2.roll > 0.6 && f2.yaw < -0.5, `climbed ${(f1[1] - f0[1]).toFixed(1)} m, yaw ${f2.yaw.toFixed(2)}, roll ${f2.roll.toFixed(2)}`);
await frame(); await shot('11_island_fly');
await ev(() => { const E = window.__arcadia, G = window.__studio.scene.game; for (let i = 0; i < 60 * 14 && G.player.gate < 3; i++) { const p = G.pilot(); E.input.auto = p.move; E.input.held.a = !!p.a; E.input.held.b = !!p.b; E.simulate(1 / 60); } E.input.auto = null; E.input.held.a = E.input.held.b = false; }); await frame(); hf = await hud(); lastChips = await chips();
ok('rings are counted as it flies through them', hf.lap[2] >= 3 && hf.status === 'playing' && chipsHave('Alt') && chipsHave('Gate'), lastChips.join(' | ')); await shot('12_island_rings');
await ev(() => { const G = window.__studio.scene.game; G.player.plane.place(60, window.__arcadia.heightAt(60, 40) - 0.4, 40, 0); }); await sim(0.8); hf = await hud();      // set down inside a hillside
ok('flying into a hill is a crash: a life goes, and it starts again from the last ring', hf.lives === 2 && hf.alt > 8, `lives ${hf.lives}, alt ${Math.round(hf.alt)}`);
await ev(() => window.__studio.setPlay(false)); await frame();

// ---- 7. a sling: turning, drawing, throwing, bursting, and a target knocked down
await ev(() => window.__studio.startFrom('sling')); await new Promise((r) => setTimeout(r, 450)); await frame(); await frame(); const yardWas = await ev(() => window.__studio.store.list().length);
await ev(() => window.__studio.setPlay(true)); await frame(); let hs = await hud(); lastChips = await chips();
ok('the sling is who is played: the button throws, and throws and targets are counted', hs.buttons.a === 'Throw' && hs.throws === 8 && hs.remaining === 5 && chipsHave('Throws'), lastChips.join(' | '));
const aim0 = await ev(() => { const G = window.__studio.scene.game; return { pts: G.aim(), s: G.slingOf(G.player) }; });
await sim(0.8, { move: [1, 0] }); await sim(0.5, { move: [0, -1] }); const aim1 = await ev(() => { const G = window.__studio.scene.game; return { pts: G.aim(), s: G.slingOf(G.player) }; });
ok('the stick turns it (right is right, seen from behind) and draws it', aim0.pts.length > 5 && aim1.pts[5][0] > aim0.pts[5][0] + 1.5 && aim1.s.draw < aim0.s.draw - 0.1, `x at half a second ${aim0.pts[5][0].toFixed(1)} -> ${aim1.pts[5][0].toFixed(1)}, draw ${aim0.s.draw.toFixed(2)} -> ${aim1.s.draw.toFixed(2)}`);
await ev(() => window.__studio.scene.press('a')); await sim(0.3); hs = await hud(); const balls1 = await ev(() => window.__arcadia.entities.filter((e) => e.name === 'Shot').length);
ok('the button throws a ball: one throw fewer, and the button now bursts', hs.throws === 7 && hs.buttons.a === 'Burst' && balls1 === 1, JSON.stringify([hs.throws, hs.buttons.a, balls1]));
await ev(() => window.__studio.scene.press('a')); await sim(0.1); hs = await hud(); const bursts = await ev(() => window.__studio.scene.game.events.filter((e) => e.type === 'burst').length);
ok('pressed again in flight, the ball bursts once', bursts === 1 && hs.buttons.a == null, JSON.stringify([bursts, hs.buttons.a])); await sim(3.2); hs = await hud();
ok('when the ball is down the sling is free again', hs.buttons.a === 'Throw' && hs.throws === 7, JSON.stringify([hs.buttons.a, hs.throws]));
const aimed = await ev(() => { const G = window.__studio.scene.game, T = G.player; let said = '';
  for (let pass = 0; pass < 3; pass++) {        // (the mouth moves as the sling turns, so the aim is worked out again from where the mouth then is)
    const s = G.slingOf(T), goal = [...G.things.values()].filter((o) => !o.gone && o.c.health?.counts && o.hp > 0).sort((a, b) => Math.hypot(G.at(a)[0] - s.origin[0], G.at(a)[2] - s.origin[2]) - Math.hypot(G.at(b)[0] - s.origin[0], G.at(b)[2] - s.origin[2]))[0];
    const q = G.at(goal), dx = q[0] - s.origin[0], dz = q[2] - s.origin[2], d = Math.hypot(dx, dz), dh = q[1] + goal.size[1] * 0.5 - s.origin[1], g = -G.P.world.gravity.y, c = Math.cos(s.lift), drop = d * Math.tan(s.lift) - dh;
    let turn = Math.atan2(dx, dz) - s.yaw0; turn = Math.atan2(Math.sin(turn), Math.cos(turn)); T.sling.turn = turn; T.sling.draw = Math.max(0.2, Math.min(1, Math.sqrt(g * d * d / (2 * c * c * drop)) / s.speed)); said = goal.e.name + ' at ' + d.toFixed(1) + ' m'; }
  return said; });
await sim(0.2); await frame(); await shot('13_sling_aim'); await ev(() => window.__studio.scene.press('a')); await sim(0.45); await frame(); await shot('14_sling_flight'); await sim(1.6); hs = await hud();
ok('a ball thrown true knocks the nearest target down, for points', hs.remaining === 4 && hs.score >= 100 && hs.status === 'playing', `${aimed}: remaining ${hs.remaining}, score ${hs.score}`);
await ev(() => window.__studio.setPlay(false)); await frame(); const ballsLeft = await ev(() => ({ balls: window.__arcadia.entities.filter((e) => e.name === 'Shot').length, things: window.__studio.store.list().length }));
ok('stopping takes the balls away and puts the yard back as it was written', ballsLeft.balls === 0 && ballsLeft.things === yardWas, JSON.stringify(ballsLeft));

// ---- 8. things set down in stacks stand still when play starts (the yard: crates on crates, cartons on pallets, tins on cartons)
await ev(() => window.__studio.startFrom('yard')); await new Promise((r) => setTimeout(r, 450)); await frame(); await ev(() => window.__studio.setPlay(true)); await sim(2.5);
const rest = await ev(() => { const G = window.__studio.scene.game; let worst = 0, who = '', n = 0, low = 0; for (const T of G.things.values()) { if (!T.body || !T.body.isDynamic() || T.walker) continue; n++; const p = G.at(T), d = Math.hypot(p[0] - T.e.pos[0], p[1] - T.e.pos[1], p[2] - T.e.pos[2]); if (d > worst) { worst = d; who = T.e.name || T.e.kind; } if (p[1] < -0.02) low++; } return { n, worst: +worst.toFixed(3), who, low }; });
ok('the yard stands still when play starts: nothing sinks, nothing is thrown', rest.n > 60 && rest.worst < 0.05 && rest.low === 0, JSON.stringify(rest)); await frame(); await shot('15_yard_play');
await ev(() => window.__studio.setPlay(false)); await frame();

// ---- 9. a quest: the hamlet says what to do next and how far it is
await ev(() => window.__studio.startFrom('hamlet')); await new Promise((r) => setTimeout(r, 600)); await frame(); await frame(); await ev(() => window.__studio.setPlay(true)); await frame(); const hq = await hud();
ok('the hamlet is a quest in steps, with the way to the next one', hq.quest && hq.quest.of === 5 && hq.quest.n === 1 && hq.quest.text.length > 3 && hq.way > 1, JSON.stringify([hq.quest, hq.way && +hq.way.toFixed(1)])); await shot('16_hamlet_play');
await ev(() => window.__studio.setPlay(false)); await frame();

// ---- 10. a place built beforehand arrives as files: Play asked for before it is here waits for it (nobody falls through a floor that is not there yet)
await ev(() => window.__studio.startFrom('alley')); const early = await ev(() => { const S = window.__studio, E = window.__arcadia; const waiting = S.scene.waiting(); S.setPlay(true); return { waiting, mode: S.scene.mode, want: S.scene.wantPlay, toast: document.getElementById('toast').textContent }; });
ok('Play pressed before the alley has arrived does not start the game, and says why', early.waiting.length === 1 && early.mode === 'edit' && early.want === true && /arriving/.test(early.toast), JSON.stringify(early).slice(0, 200));
await page.waitForFunction(() => window.__studio.scene.mode === 'play', { timeout: 240000 }).catch(() => {}); await frame(); await sim(1.2); await frame();
const there = await ev(() => { const S = window.__studio, G = S.scene.game; return G ? { mode: S.scene.mode, y: +G.at(G.player)[1].toFixed(3), status: G.status, down: G.events.filter((e) => e.type === 'down' || e.type === 'respawn').length, set: window.__arcadia.sets.ready('alley') && window.__arcadia.entities.some((e) => e.set) } : { mode: S.scene.mode }; });
ok('it starts by itself when the place is here, and the wanderer stands on its floor', there.mode === 'play' && there.set && there.y > -0.05 && there.status === 'playing' && there.down === 0, JSON.stringify(there));
await ev(() => window.__studio.setPlay(false)); await frame();

console.log(`${pass} passed, ${fail} failed`); console.log(log.length ? log.join('\n') : 'no errors or warnings logged');
await browser.close(); srv.close(); process.exit(fail ? 1 : 0);

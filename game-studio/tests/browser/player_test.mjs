// A game by itself: the page opened as a game (?game=...) shows no studio, only a title card, the game, and the same card again when it is halted; and
// the studio can put itself away to show a game as a visitor would see it.     node player_test.mjs <outDir> [phone]
import puppeteer from 'puppeteer-core';
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
const ROOT = process.env.ROOT || decodeURIComponent(new URL('../..', import.meta.url).pathname).replace(/\/$/, ''), PAGE = process.env.PAGE || 'studio.html', PORT = 9500 + Math.floor(Math.random() * 90), OUT = process.argv[2] || '/tmp/arcadia-player', PHONE = process.argv[3] === 'phone';
const TYPES = { '.html': 'text/html', '.css': 'text/css', '.svg': 'image/svg+xml', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.jpg': 'image/jpeg', '.png': 'image/png', '.wasm': 'application/wasm', '.txt': 'text/plain' };
const srv = http.createServer((req, res) => { const p = path.normalize(path.join(ROOT, decodeURIComponent(req.url.split('?')[0]))); if (!p.startsWith(ROOT) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(req.url.includes('favicon') ? 204 : 404); res.end(); return; } res.writeHead(200, { 'Content-Type': TYPES[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); fs.createReadStream(p).pipe(res); }).listen(PORT, '127.0.0.1');
fs.mkdirSync(OUT, { recursive: true });
const [W, H, DPR] = PHONE ? [390, 844, 2] : [1280, 800, 1];
const browser = await puppeteer.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', headless: true, protocolTimeout: 1200000, args: ['--no-sandbox', '--enable-unsafe-webgpu', '--use-webgpu-adapter=swiftshader', '--enable-features=Vulkan', '--ignore-gpu-blocklist', `--window-size=${W},${H}`] });
const log = []; let page = null;
const load = async (query, keep) => {
  if (page) await page.close(); page = await browser.newPage(); await page.setViewport({ width: W, height: H, deviceScaleFactor: DPR, hasTouch: PHONE, isMobile: PHONE });
  page.on('console', (m) => { if (m.type() === 'error' || /^warn/.test(m.type())) log.push(`[${m.type()}] ${m.text().slice(0, 500)}`); }); page.on('pageerror', (e) => log.push('[pageerror] ' + String(e?.stack || e).slice(0, 700)));
  if (!keep) await page.evaluateOnNewDocument(() => { if (!sessionStorage.getItem('__cleared')) { try { localStorage.clear(); } catch {} sessionStorage.setItem('__cleared', '1'); } });
  await page.goto(`http://127.0.0.1:${PORT}/${PAGE}?still${process.env.Q || ''}${query}`);
  await page.waitForFunction('document.body.classList.contains("live") || document.getElementById("boot")?.classList.contains("failed")', { timeout: 200000 }).catch(async () => { console.log('never went live:', log.join('\n') || '(nothing logged)'); await browser.close(); srv.close(); process.exit(2); });
};
let pass = 0, fail = 0; const ok = (name, cond, detail = '') => { if (cond) { pass++; console.log('  ok  ', name, detail); } else { fail++; console.log('  FAIL', name, detail); } };
const ev = (fn, ...a) => page.evaluate(fn, ...a);
const frame = () => ev(async () => { const E = window.__arcadia; E.simulate(0.05); await E.capture(); });
const shot = async (name) => { await ev(async () => { const E = window.__arcadia; await E.capture(); const url = await E.capture(); let im = document.getElementById('__frame'); if (!im) { im = document.createElement('img'); im.id = '__frame'; im.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;z-index:0'; E.canvas.after(im); } im.src = url; await im.decode(); E.canvas.style.visibility = 'hidden'; }); await page.screenshot({ path: path.join(OUT, name + '.png') }); await ev(() => { document.getElementById('__frame')?.remove(); window.__arcadia.canvas.style.visibility = ''; }); };
const press = async (sel) => { if (PHONE) await page.tap(sel); else await page.click(sel); };
const shown = (ids) => ev((ids) => Object.fromEntries(ids.map((id) => { const n = id.startsWith('.') ? document.querySelector(id) : document.getElementById(id); if (!n) return [id, null]; const r = n.getBoundingClientRect(), cs = getComputedStyle(n); return [id, cs.display !== 'none' && cs.visibility !== 'hidden' && r.width > 0 && r.height > 0]; })), ids);
const STUDIO = ['bar', 'bPlay', 'dock', 'pScene', 'pAdd', 'pInspect', 'pChat'];

// ================================================================================================ 1. opened as a game
await load('&game=dash');
await page.waitForFunction(() => (document.getElementById('playerCredit')?.textContent || '').length > 20, { timeout: 20000 }).catch(() => {});      // (whom it thanks is written from what is in the game, a moment after the card is up)
let st = await ev(() => ({ ...window.__studio.player.state(), cls: document.body.classList.contains('player'), mode: window.__studio.scene.mode, name: window.__studio.store.doc.meta.name, things: window.__studio.store.list().length, brief: document.getElementById('playerBrief').textContent, credit: document.getElementById('playerCredit').textContent, focus: document.activeElement?.id, kept: localStorage.getItem('arcadia.studio.world.v1') }));
ok('the address ?game=dash opens that game by itself, on its title card', st.on === 'address' && st.cls && st.card && !st.menu && st.title === 'Dockside dash' && st.mode === 'edit' && st.things > 20, JSON.stringify([st.on, st.title, st.mode, st.things]));
ok('the card says what the game asks of you, and whose work it is built on', st.brief.length > 20 && /NVIDIA SimReady Assets.*CC BY 4\.0/.test(st.credit) && /three\.js/.test(st.credit) && st.focus === 'playerGo', st.brief.slice(0, 80));
let vis = await shown([...STUDIO, 'playerCard', 'playerMenuBtn', 'playerGo']);
ok('nothing of the studio is on the page: no bar, no dock, no panels, no Play of its own; the corner button waits until the card has gone', STUDIO.every((id) => vis[id] === false) && vis.playerCard && vis.playerMenuBtn === false && vis.playerGo, JSON.stringify(vis));
const cardBox = await ev(() => { const g = document.getElementById('playerGo').getBoundingClientRect(), t = document.getElementById('playerTitle').getBoundingClientRect(), c = document.getElementById('playerCredit').getBoundingClientRect(), b = document.getElementById('playerBrief').getBoundingClientRect(); return { go: [Math.round(g.width), Math.round(g.height)], inView: [t, b, g, c].every((r) => r.left >= 0 && r.right <= innerWidth + 0.5 && r.top >= 0 && r.bottom <= innerHeight + 0.5), order: t.bottom <= b.top + 1 && b.bottom <= g.top + 1 && g.bottom <= c.top + 1 }; });
ok('title, words, button and credit are all in view, in that order, and the button is big', cardBox.inView && cardBox.order && cardBox.go[0] >= 150 && cardBox.go[1] >= 56, JSON.stringify(cardBox));
// (from alpha 12) how the game is played, in the words of what this device has, between the button and the credit
const how = await ev(() => { const h = document.getElementById('playerHow'); if (!h) return null; const r = h.getBoundingClientRect(), g = document.getElementById('playerGo').getBoundingClientRect(), c = document.getElementById('playerCredit').getBoundingClientRect(); return { text: h.textContent, hidden: h.hidden, under: r.top >= g.bottom - 1, clear: r.bottom <= c.top + 1, inView: r.left >= 0 && r.right <= innerWidth + 0.5, touch: matchMedia('(pointer: coarse)').matches }; });
if (how) ok('the card says how the game is played, for the hands this device has', !how.hidden && how.under && how.clear && how.inView && (how.touch ? /^The stick at the bottom left to walk\. .*The small button to jump\.$/.test(how.text) : /^W A S D or the arrow keys to walk\. .*Shift to jump\.$/.test(how.text)), JSON.stringify(how));
await frame(); await shot('01_card');
await press('#playerGo'); await frame();
st = await ev(() => ({ ...window.__studio.player.state(), mode: window.__studio.scene.mode, hud: getComputedStyle(document.getElementById('hud')).display, status: window.__studio.scene.game?.status, chips: [...document.querySelectorAll('#hudTop .chip')].map((c) => c.textContent) }));
ok('Play starts the game: the card goes, the game\u2019s own HUD is there', !st.card && st.mode === 'play' && st.hud !== 'none' && st.status === 'playing' && st.chips.length >= 2, JSON.stringify(st.chips));
vis = await shown([...STUDIO, 'bStrike', 'playerMenuBtn']);
ok('and still nothing of the studio: no Stop, no bar', STUDIO.every((id) => vis[id] === false) && vis.playerMenuBtn, JSON.stringify(vis));
const clear = await ev(() => { const b = document.getElementById('playerMenuBtn').getBoundingClientRect(), chips = [...document.querySelectorAll('#hudTop .chip')].map((c) => c.getBoundingClientRect()); return { top: Math.round(chips[0].top), overlap: chips.some((r) => r.right > b.left - 2 && r.left < b.right + 2 && r.bottom > b.top && r.top < b.bottom) }; });
ok('the chips sit at the top of the screen and keep clear of the corner button', clear.top < 40 && !clear.overlap, JSON.stringify(clear)); await shot('02_playing');
// the corner button halts the game: the card is back, with what one can do from there
const halted = () => ev(() => ({ ...window.__studio.player.state(), expanded: document.getElementById('playerMenuBtn').getAttribute('aria-expanded'), go: document.getElementById('playerGo').textContent, items: [...document.querySelectorAll('#playerMenu button')].filter((b) => !b.hidden).map((b) => b.textContent), muted: window.__studio.audio.muted, paused: window.__arcadia.paused, time: window.__studio.scene.game?.time, focus: document.activeElement?.id, leafs: document.getElementById('playerLeaf').hidden ? '' : document.getElementById('playerLeaf').innerText }));
await press('#playerMenuBtn'); let m = await halted(); const stood = m.time; await ev(() => window.__arcadia.simulate(0)); await frame();
ok('the corner button halts the game: go on, start again, sound, settings, credits, full screen; no way back to a studio that is not there', m.menu && !m.card && m.expanded === 'true' && m.go === 'Go on' && m.paused && m.items.join('|') === 'Sound is on|Settings|Credits|Full screen' && m.muted === false, [m.go, ...m.items].join('|')); await shot('03_halted');
await press('#playerMenu [data-do="sound"]'); m = await ev(() => ({ text: document.querySelector('#playerMenu [data-do="sound"]').textContent, pressed: document.querySelector('#playerMenu [data-do="sound"]').getAttribute('aria-pressed'), muted: window.__studio.audio.muted, kept: localStorage.getItem('arcadia.sound') }));
ok('Sound turns it off, says so, and this device remembers', m.muted === true && m.text === 'Sound is off' && m.pressed === 'false' && /"muted":true/.test(m.kept || ''), JSON.stringify(m)); await press('#playerMenu [data-do="sound"]');
await press('#playerMenu [data-do="settings"]'); m = await halted(); await shot('03b_settings'); ok('the settings lie over the card: sound, music, picture, words', m.leaf === 'Settings' && /Sound/.test(m.leafs) && /Music/.test(m.leafs) && /Picture/.test(m.leafs) && /Words/.test(m.leafs), m.leafs.replace(/\s+/g, ' ').slice(0, 160));
const heard = await ev(() => { const i = document.getElementById('pset-music'); i.value = '0.4'; i.dispatchEvent(new Event('input')); document.querySelector('#pset-text [data-v="1.35"]').click(); return { mine: window.__studio.playset.now.music, kept: JSON.parse(localStorage.getItem('arcadia.play')).music, size: document.documentElement.style.fontSize }; }); ok('what is set there holds at once, and is remembered', heard.mine === 0.4 && heard.kept === 0.4 && heard.size === '135%', JSON.stringify(heard)); await ev(() => document.querySelector('#pset-text [data-v="1"]').click());
await page.keyboard.press('Escape'); await press('#playerMenu [data-do="credits"]'); await page.waitForFunction('!document.getElementById("playerLeaf").hidden', { timeout: 60000 }); m = await halted(); await shot('03c_credits'); ok('the credits name whoever has to be thanked', m.leaf === 'Credits' && /NVIDIA/.test(m.leafs) && /three\.js/.test(m.leafs) && /Rapier|Jolt/.test(m.leafs), m.leafs.replace(/\s+/g, ' ').slice(0, 200)); await press('#playerBack');
await press('#playerGo'); await ev(() => { const E = window.__arcadia; E.simulate(2); }); const t0 = await ev(() => window.__studio.scene.game.time); ok('Go on goes on where it was', t0 > stood + 1.9 && t0 < stood + 2.6 && !(await halted()).menu, `${stood.toFixed(1)} s -> ${t0.toFixed(1)} s`);
await press('#playerMenuBtn'); await press('#playerNew'); await frame(); m = await ev(() => ({ open: !document.getElementById('playerCard').hidden, time: window.__studio.scene.game.time, status: window.__studio.scene.game.status, muted: window.__studio.audio.muted }));
ok('Start again starts the game again and puts the card away', t0 > 1.9 && m.time < 0.2 && m.status === 'playing' && !m.open && m.muted === false, `${t0.toFixed(1)} s -> ${m.time.toFixed(2)} s`);
await page.keyboard.press('Escape'); let e1 = await ev(() => ({ open: window.__studio.player.state().menu, mode: window.__studio.scene.mode, on: window.__studio.player.on })); await page.keyboard.press('Escape'); const e2 = await ev(() => window.__studio.player.state().menu);
ok('Esc halts the game and goes on again; it does not end it', e1.open && e1.mode === 'play' && e1.on === 'address' && !e2, JSON.stringify(e1));
// to the end, with the runner's hands
const r = await ev(async () => { const B = await import('/tools/bots.mjs'), E = window.__arcadia, G = window.__studio.scene.game, hands = B.runnerBot(); E.blind = true; for (let n = 0; n < 60 * 60 && G.status === 'playing'; n++) { const o = hands(G, G.time) || {}; E.input.auto = o.move || null; E.input.held.a = !!o.a; E.input.held.b = !!o.b; E.simulate(1 / 60); } E.blind = false; E.input.auto = null; E.input.held.a = E.input.held.b = false; E.simulate(1 / 60); return { status: G.status, time: +G.time.toFixed(1) }; }); await frame();
const end = await ev(() => ({ shown: !document.getElementById('hudEnd').hidden, title: document.querySelector('#hudEnd h3').textContent, again: !document.getElementById('hudAgain').hidden, back: !document.getElementById('hudBack').hidden }));
ok('won, the game says so and offers another go, and nothing else', r.status === 'won' && end.shown && end.title === 'You win' && end.again && !end.back, JSON.stringify([r, end])); await shot('04_won');
await press('#hudAgain'); await frame(); ok('Play again plays again', (await ev(() => window.__studio.scene.game.status === 'playing' && window.__studio.scene.game.time < 0.2 && window.__studio.player.on === 'address')));
ok('a visit as a game leaves the world kept in this browser alone', st && (await ev(() => localStorage.getItem('arcadia.studio.world.v1'))) === null);

// ---- a place that arrives as files: Play before it is here waits for it
await load('&game=alley&q=low');
const before = await ev(() => ({ waiting: window.__studio.scene.waiting(), title: window.__studio.player.state().title }));
await press('#playerGo'); const asked = await ev(() => ({ mode: window.__studio.scene.mode, card: window.__studio.player.state().card, want: window.__studio.scene.wantPlay }));
await page.waitForFunction('window.__studio.scene.mode === "play"', { timeout: 240000 }).catch(() => {}); await frame();
const arrived = await ev(() => { const G = window.__studio.scene.game; return { mode: window.__studio.scene.mode, status: G?.status, y: G ? G.at(G.player)[1] : null }; });
ok('the alley as a game: Play pressed before the place has arrived starts it when it has, on its feet', before.title.length > 3 && (before.waiting.length ? asked.mode === 'edit' && asked.want === true : true) && !asked.card && arrived.mode === 'play' && arrived.status === 'playing' && Math.abs(arrived.y) < 0.3, JSON.stringify([before.waiting, asked, arrived])); await shot('05_alley');

// ================================================================================================ 2. from the studio
await load('&welcome=0');
await ev(() => window.__studio.startFrom('sling')); await frame();
await press('#bMenu'); const inMenu = await shown(['mPlayer']); ok('the World menu offers to show the game as a player would see it', inMenu.mPlayer === true);
await press('#mPlayer'); await frame();
st = await ev(() => ({ ...window.__studio.player.state(), menuGone: document.getElementById('menu').hidden, cls: document.body.classList.contains('player') })); vis = await shown(STUDIO);
ok('it puts the studio away and shows the card of the world being built', st.on === 'studio' && st.card && st.title === 'Yard sling' && st.menuGone && st.cls && STUDIO.every((id) => vis[id] === false), JSON.stringify([st.on, st.title]));
await press('#playerGo'); await frame(); await press('#playerMenuBtn');
m = await ev(() => [...document.querySelectorAll('#playerMenu button')].filter((b) => !b.hidden).map((b) => b.textContent));
ok('here the card has the way back', m.join('|') === 'Sound is on|Settings|Credits|Full screen|Back to the studio', m.join('|'));
await page.keyboard.press('Escape'); await frame();
st = await ev(() => ({ on: window.__studio.player.on, cls: document.body.classList.contains('player'), mode: window.__studio.scene.mode, back: document.getElementById('hudBack').textContent, things: window.__studio.store.list().length })); vis = await shown(['bar', 'bPlay', PHONE ? 'dock' : 'pScene']);
ok('Esc from there brings the studio back, in the editor, with the world as it was', st.on === false && !st.cls && st.mode === 'edit' && st.back === 'Back to building' && st.things > 40 && Object.values(vis).every(Boolean), JSON.stringify([st, vis]));
// and by the end card's own button
await ev(() => window.__studio.player.enter('studio')); await press('#playerGo'); await ev(() => { const G = window.__studio.scene.game; G.lose('Out of throws'); window.__arcadia.simulate(0.05); }); await frame();
const end2 = await ev(() => ({ shown: !document.getElementById('hudEnd').hidden, back: document.getElementById('hudBack').hidden ? null : document.getElementById('hudBack').textContent }));
await press('#hudBack'); await frame(); st = await ev(() => ({ on: window.__studio.player.on, mode: window.__studio.scene.mode }));
ok('when the game is over, its card has "Back to the studio", and that is where it goes', end2.shown && end2.back === 'Back to the studio' && st.on === false && st.mode === 'edit', JSON.stringify([end2, st]));

const noise = [...new Set(log)];
console.log(`${pass} passed, ${fail} failed`); console.log(noise.length ? noise.slice(0, 14).join('\n') : 'no errors or warnings logged');
await browser.close(); srv.close(); process.exit(fail ? 1 : 0);

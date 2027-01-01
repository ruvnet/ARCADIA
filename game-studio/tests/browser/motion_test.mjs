// How things come and go (studio/ui/boot.css and motion.css), with motion on: the loading screen counts up and opens, a dialog
// arrives and leaves by a transition and can be neither seen nor touched once it has left, a phone's dialog is a sheet from the
// bottom edge, a game's title card and end card animate, and none of it moves for someone whose device asks for less motion or
// on a page held still. The other suites run with the page held still (?still), where nothing moves: this one is the only one
// that sees the motion.     node motion_test.mjs <outDir> [phone]      Headless Chrome, the real loop running.
import puppeteer from 'puppeteer-core';
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
const ROOT = process.env.ROOT || decodeURIComponent(new URL('../..', import.meta.url).pathname).replace(/\/$/, ''), PAGE = process.env.PAGE || 'studio.html', PORT = 9600 + Math.floor(Math.random() * 90), OUT = process.argv[2] || '/tmp/arcadia-motion', PHONE = process.argv[3] === 'phone';
const TYPES = { '.html': 'text/html', '.css': 'text/css', '.svg': 'image/svg+xml', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.jpg': 'image/jpeg', '.png': 'image/png', '.wasm': 'application/wasm', '.txt': 'text/plain' };
const srv = http.createServer((req, res) => { const p = path.normalize(path.join(ROOT, decodeURIComponent(req.url.split('?')[0]))); if (!p.startsWith(ROOT) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(404); res.end('nf'); return; } res.writeHead(200, { 'Content-Type': TYPES[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); fs.createReadStream(p).pipe(res); }).listen(PORT);
fs.mkdirSync(OUT, { recursive: true });
const [W, H, DPR] = PHONE ? [390, 844, 2] : [1280, 800, 1];
const browser = await puppeteer.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', headless: true, protocolTimeout: 900000, args: ['--no-sandbox', '--enable-unsafe-webgpu', '--use-webgpu-adapter=swiftshader', '--enable-features=Vulkan', '--ignore-gpu-blocklist', `--window-size=${W},${H}`] });
let pass = 0, fail = 0; const ok = (name, cond, detail = '') => { if (cond) { pass++; console.log('  ok  ', name, detail); } else { fail++; console.log('  FAIL', name, detail); } };
const wait = (ms) => new Promise((r) => setTimeout(r, ms)), log = [];
const live = (page) => page.waitForFunction('document.body.classList.contains("live") || document.getElementById("boot")?.classList.contains("failed")', { timeout: 240000 });
async function open(query, o = {}) {
  const page = await browser.newPage(); await page.setViewport({ width: W, height: H, deviceScaleFactor: DPR, hasTouch: PHONE, isMobile: PHONE });
  if (o.calm) await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
  page.on('console', (m) => { if (m.type() === 'error' || /^warn/.test(m.type())) log.push(`[${m.type()}] ${m.text().slice(0, 500)}`); }); page.on('pageerror', (e) => log.push('[pageerror] ' + String(e?.stack || e).slice(0, 700)));
  page.on('response', (r) => { if (r.status() >= 400) log.push(`[${r.status()}] ${r.url().slice(0, 160)}`); });
  await page.evaluateOnNewDocument(() => { try { localStorage.clear(); } catch { /* no storage */ } });
  // the loading screen is watched from inside the page, from its first moment: what it said and showed, every 30 ms
  await page.evaluateOnNewDocument(() => { window.__seen = []; const look = () => { const b = document.getElementById('boot'); if (b) { const lamps = [...b.querySelectorAll('#bootSteps li')].map((li) => (li.classList.contains('ok') ? 'k' : li.classList.contains('on') ? 'o' : '-')).join('');
      const doors = [...b.querySelectorAll('.boot-door')].map((d) => Math.round(new DOMMatrixReadOnly(getComputedStyle(d).transform).m41));
      // (how the doors are being moved, as the browser has it: at the end the page is busy with its first picture and looks are far apart, so where a door is at a look says little)
      const sliding = b.getAnimations({ subtree: true }).filter((a) => a.effect?.target?.classList?.contains('boot-door') && /transform|translate/.test(a.transitionProperty || '')).map((a) => Math.round(a.effect.getComputedTiming().duration));
      window.__seen.push({ t: Math.round(performance.now()), pct: document.getElementById('bootPct')?.textContent || '', line: document.getElementById('bootLine')?.textContent || '', lamps, done: b.classList.contains('done'), doors, sliding, moving: b.getAnimations({ subtree: true }).filter((a) => a.playState === 'running').length }); }
    else if (window.__seen.length && !window.__seen.gone) { window.__seen.gone = Math.round(performance.now()); return; } setTimeout(look, 30); }; setTimeout(look, 0); });
  await page.goto(`http://127.0.0.1:${PORT}/${PAGE}?${query}`, { waitUntil: 'domcontentloaded' }); await live(page);
  return { page, ev: (fn, ...a) => page.evaluate(fn, ...a) };
}
// what is running on an element and what is under it, by kind: transitions by property, animations by name
const running = (ev, sel) => ev((sel) => { const el = document.querySelector(sel); if (!el) return null; getComputedStyle(el).opacity;
  return el.getAnimations({ subtree: true }).filter((a) => a.playState === 'running' || a.playState === 'pending').map((a) => a.transitionProperty || a.animationName || 'other'); }, sel);
const state = (ev, sel) => ev((sel) => { const el = document.querySelector(sel); if (!el) return null; const c = getComputedStyle(el), d = el.querySelector('.dialog'), r = d ? d.getBoundingClientRect() : null;
  return { hidden: el.hidden, visibility: c.visibility, opacity: +c.opacity, pointer: c.pointerEvents, display: c.display, top: r ? Math.round(r.top) : null, bottom: r ? Math.round(r.bottom) : null, focusInside: el.contains(document.activeElement) }; }, sel);

// --- 1. the loading screen, as a first visitor has it
const A = await open('welcome=0'), { page, ev } = A; await wait(1500); await page.waitForFunction(() => window.__seen.gone, { timeout: 8000 }).catch(() => {});      // (a fast computer is ready before the doors have finished opening)
const seen = await ev(() => ({ rows: window.__seen, gone: window.__seen.gone || 0 })), rows = seen.rows;
const pcts = rows.map((r) => parseInt(r.pct, 10)).filter((n) => !Number.isNaN(n)), lamps = [...new Set(rows.map((r) => r.lamps))], lines = [...new Set(rows.map((r) => r.line))];
ok('the loading screen counts up and never back', pcts.length > 3 && pcts.every((p, i) => i === 0 || p >= pcts[i - 1]) && pcts[pcts.length - 1] === 100, `${pcts[0]}% ... ${pcts[pcts.length - 1]}% over ${rows.length} looks`);
ok('its lamps light in order, each one staying lit', lamps.length >= 3 && /^k{4,}$/.test(lamps[lamps.length - 1]) && lamps.every((l) => /^k*o?-*$/.test(l)), lamps.join(' '));
ok('it says what it is doing in words', lines.some((l) => /renderer/i.test(l)) && lines.some((l) => /models/i.test(l)) && lines.some((l) => /doors/i.test(l)), lines.join(' | '));
const waited = rows.filter((r) => !r.done).slice(1), movingIn = waited.filter((r) => r.moving > 0).length;      // (the first look can come before the sheet that moves things has been read)
ok('something on it is moving while it waits', waited.length > 2 && movingIn >= waited.length * 0.9, `in ${movingIn} of ${waited.length} looks`);
const opening = rows.filter((r) => r.done), slid = opening.flatMap((r) => r.sliding), apart = opening.some((r) => (r.doors[0] || 0) < 0 && (r.doors[1] || 0) > 0);
ok('at the end its doors slide apart, and then it is gone', opening.length >= 1 && slid.length >= 2 && slid.every((d) => d >= 500 && d <= 1200) && seen.gone > 0 && (await ev(() => !document.getElementById('boot'))), `${opening.length} looks while it opened; both doors on a ${slid[0]} ms slide; seen apart: ${apart}; gone ${seen.gone - (opening[0]?.t || 0)} ms after the first of those looks`);

// --- 2. a dialog arrives and leaves by a transition
const before = await state(ev, '#menu');
ok('a dialog that is away is laid out but can be neither seen nor touched', before.hidden && before.visibility === 'hidden' && before.opacity === 0 && before.pointer === 'none' && before.display !== 'none', JSON.stringify(before));
ok('and nothing that is away takes a press meant for the world', await ev(() => { const c = document.getElementById('view'), r = c.getBoundingClientRect(); const at = document.elementFromPoint(r.left + r.width * (innerWidth < 600 ? 0.5 : 0.35), r.top + r.height * 0.4); return at === c; }), 'the middle of the view is the canvas');
await ev(() => document.getElementById('bMenu').click()); const arriving = await running(ev, '#menu');
ok('opened, it arrives: its cover fades in and its card moves', arriving.includes('opacity') && arriving.some((p) => /transform|translate|scale/.test(p)), [...new Set(arriving)].join(' '));
await wait(900); const open1 = await state(ev, '#menu'), left = await running(ev, '#menu'); await page.screenshot({ path: path.join(OUT, '1_menu.png') });
ok('and comes to rest: seen, touchable, nothing still moving', !open1.hidden && open1.visibility === 'visible' && open1.opacity === 1 && open1.pointer !== 'none' && left.length === 0 && open1.focusInside, JSON.stringify(open1) + ' ' + left.join(' '));
if (PHONE) ok('on a phone it is a sheet standing on the bottom edge', open1.bottom >= H - 2 && open1.top > 0, `top ${open1.top}, bottom ${open1.bottom} of ${H}`);
await ev(() => document.getElementById('mClose').click()); const leaving = await running(ev, '#menu'), mid = await state(ev, '#menu');
ok('closed, it leaves the same way, and cannot be touched while it goes', leaving.includes('opacity') && mid.hidden && mid.pointer === 'none', [...new Set(leaving)].join(' ') + ' ' + JSON.stringify(mid));
await wait(700); const gone = await state(ev, '#menu');
ok('and once gone it is out of sight and out of reach of the keyboard', gone.visibility === 'hidden' && gone.opacity === 0 && !gone.focusInside && (await running(ev, '#menu')).length === 0, JSON.stringify(gone));
ok('every dialog that is away is away in the same manner', await ev(() => [...document.querySelectorAll('.scrim[hidden]')].every((s) => { const c = getComputedStyle(s); return c.visibility === 'hidden' && c.pointerEvents === 'none'; })), `${await ev(() => document.querySelectorAll('.scrim[hidden]').length)} of them`);

// --- 3. a game: its title card arrives, and so does the card at its end
await ev(() => window.__studio.startFrom('dash')); await wait(900); await ev(() => window.__studio.setPlay(true)); for (let i = 0; i < 100 && (await ev(() => window.__studio.scene.mode)) !== 'play'; i++) await wait(100);
let intro = []; for (let i = 0; i < 30 && !intro.length; i++) { intro = (await running(ev, '#hud')) || []; if (!intro.length) await wait(60); }
ok('in play the title card arrives with a move of its own', intro.some((n) => /title-in|rise-in/.test(n)), [...new Set(intro)].join(' ') || 'nothing was moving in the HUD');
await ev(() => window.__studio.scene.game.lose('A test ended it')); let end = []; for (let i = 0; i < 40 && !end.some((n) => /pop-in|stamp-in|fade-in/.test(n)); i++) { end = (await running(ev, '#hud')) || []; await wait(60); }
ok('and the card at the end drops in', end.some((n) => /pop-in|stamp-in|fade-in/.test(n)), [...new Set(end)].join(' ') || 'nothing was moving in the HUD'); await page.screenshot({ path: path.join(OUT, '2_end.png') });
await ev(() => window.__studio.setPlay(false)); await page.close();

// --- 4. a first visit: the welcome is made on the spot and still arrives and leaves
const B = await open(''); await wait(300); const w0 = await B.ev(() => { const s = document.getElementById('learnWelcome'); return s ? { id: s.id, opacity: +getComputedStyle(s).opacity } : null; });
ok('a first visit is welcomed', !!w0, JSON.stringify(w0));
if (w0) { await wait(700); await B.page.screenshot({ path: path.join(OUT, '3_welcome.png') }); const sel = '#' + w0.id;
  const shown = await state(B.ev, sel); ok('the welcome comes to rest fully seen', shown.opacity === 1 && shown.visibility === 'visible', JSON.stringify(shown));
  const how = await B.ev((sel) => { const s = document.querySelector(sel), b = document.getElementById('learnSkip'); const label = b.textContent.trim(); b.click(); getComputedStyle(s).opacity; return { label, leaving: s.classList.contains('leaving'), there: document.contains(s) }; }, sel);
  await wait(500); const after = await B.ev((sel) => !!document.querySelector(sel), sel);
  ok('pressed away, it leaves by a move and is then taken off the page', how.there && how.leaving && !after, JSON.stringify(how) + ', there afterwards: ' + after); }
await B.page.close();

// --- 5. less motion asked for by the device: everything arrives at once
const C = await open('welcome=0', { calm: true }); await wait(1300); await C.page.waitForFunction(() => !document.getElementById('boot'), { timeout: 15000 }).catch(() => {}); const calm = await C.ev(() => ({ rows: window.__seen.length, moving: Math.max(0, ...window.__seen.map((r) => r.moving)), gone: !document.getElementById('boot') }));
ok('with less motion asked for, nothing on the loading screen moves, and it still goes', calm.moving === 0 && calm.gone, JSON.stringify(calm));
await C.ev(() => document.getElementById('bMenu').click()); const calmOpen = await running(C.ev, '#menu'), calmState = await state(C.ev, '#menu');
await wait(300); const calmRest = await state(C.ev, '#menu');
ok('and a dialog does not travel: its cover fades, briefly, and that is all', calmOpen.every((p) => p === 'opacity' || p === 'visibility') && calmRest.opacity === 1 && calmRest.visibility === 'visible' && (await running(C.ev, '#menu')).length === 0, (calmOpen.join(' ') || 'nothing running') + ' ' + JSON.stringify(calmRest)); await C.page.close();

// --- 6. a page held still (what every other suite runs on): nothing moves there either
const D = await open('still&welcome=0'); await D.ev(() => document.getElementById('bMenu').click()); const stillOpen = await running(D.ev, '#menu'), stillState = await state(D.ev, '#menu');
ok('a page held still has a dialog at once, with nothing running', stillOpen.length === 0 && stillState.opacity === 1 && stillState.visibility === 'visible' && !stillState.hidden, stillOpen.join(' ') + ' ' + JSON.stringify(stillState));
await D.ev(() => document.getElementById('mClose').click()); const stillGone = await state(D.ev, '#menu');
ok('and loses it at once', stillGone.hidden && stillGone.visibility === 'hidden' && stillGone.opacity === 0, JSON.stringify(stillGone)); await D.page.close();

console.log(`${pass} passed, ${fail} failed`); console.log(log.length ? [...new Set(log)].slice(0, 12).join('\n') : 'no errors or warnings logged');
await browser.close(); srv.close(); process.exit(fail ? 1 : 0);

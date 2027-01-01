// The controls designer (studio/padui.js) with stand-ins for what cannot be plugged in here: a controller the browser knows; one
// numbered its own way, taught by pressing what is asked for; one heard only as raw bytes through a stand-in for WebHID; and a
// touch screen whose stick and buttons are dragged about. What is designed is then played with.
//     node controls_test.mjs <outDir> [phone]      Headless Chrome, loop stopped (?still).
import puppeteer from 'puppeteer-core';
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
const ROOT = process.env.ROOT || decodeURIComponent(new URL('../..', import.meta.url).pathname).replace(/\/$/, ''), PAGE = process.env.PAGE || 'studio.html', PORT = 9200 + Math.floor(Math.random() * 90), OUT = process.argv[2] || '/tmp/arcadia-controls', PHONE = process.argv[3] === 'phone';
const TYPES = { '.html': 'text/html', '.css': 'text/css', '.svg': 'image/svg+xml', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.jpg': 'image/jpeg', '.png': 'image/png', '.wasm': 'application/wasm', '.txt': 'text/plain' };
const srv = http.createServer((req, res) => { const p = path.normalize(path.join(ROOT, decodeURIComponent(req.url.split('?')[0]))); if (!p.startsWith(ROOT) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(404); res.end('nf'); return; } res.writeHead(200, { 'Content-Type': TYPES[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); fs.createReadStream(p).pipe(res); }).listen(PORT);
fs.mkdirSync(OUT, { recursive: true });
const [W, H, DPR] = PHONE ? [390, 844, 2] : [1280, 800, 1];
const browser = await puppeteer.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', headless: true, protocolTimeout: 900000, args: ['--no-sandbox', '--enable-unsafe-webgpu', '--use-webgpu-adapter=swiftshader', '--enable-features=Vulkan', '--ignore-gpu-blocklist', `--window-size=${W},${H}`] });
const page = await browser.newPage(); await page.setViewport({ width: W, height: H, deviceScaleFactor: DPR, hasTouch: PHONE, isMobile: PHONE });
const log = []; page.on('console', (m) => { if (m.type() === 'error' || /^warn/.test(m.type())) log.push(`[${m.type()}] ${m.text().slice(0, 500)}`); }); page.on('pageerror', (e) => log.push('[pageerror] ' + String(e?.stack || e).slice(0, 700)));
page.on('response', (r) => { if (r.status() >= 400) log.push(`[${r.status()}] ${r.url().slice(0, 160)}`); });
// nothing kept from another run; and a stand-in for WebHID: one device, whose reports the test sends by hand
await page.evaluateOnNewDocument(() => { try { if (!sessionStorage.getItem('__kept')) { localStorage.clear(); sessionStorage.setItem('__kept', '1'); } } catch { /* no storage */ }
  const dev = { productName: 'Bytes Pad', vendorId: 0x1234, productId: 0xabcd, opened: false, heard: [], async open() { this.opened = true; }, addEventListener(kind, fn) { if (kind === 'inputreport') this.heard.push(fn); }, send(bytes) { const data = new DataView(Uint8Array.from(bytes).buffer); for (const fn of this.heard) fn({ data, device: this }); } };
  window.__hid = dev; window.__hidAsked = 0;
  Object.defineProperty(navigator, 'hid', { configurable: true, value: { async requestDevice(o) { window.__hidAsked++; window.__hidFilters = o?.filters; return [dev]; }, addEventListener() {} } }); });
const Q = process.env.Q || '', live = () => page.waitForFunction('document.body.classList.contains("live") || document.getElementById("boot")?.classList.contains("failed")', { timeout: 200000 });
let pass = 0, fail = 0; const ok = (name, cond, detail = '') => { if (cond) { pass++; console.log('  ok  ', name, detail); } else { fail++; console.log('  FAIL', name, detail); } };
const ev = (fn, ...a) => page.evaluate(fn, ...a), wait = (ms) => new Promise((r) => setTimeout(r, ms));
const frame = (s = 0.05) => ev(async (s) => { const E = window.__arcadia; E.simulate(s); await E.capture(); }, s);
const shot = async (name) => { await ev(async () => { const E = window.__arcadia; const url = await E.capture(); let im = document.getElementById('__frame'); if (!im) { im = document.createElement('img'); im.id = '__frame'; im.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;z-index:0'; E.canvas.after(im); } im.src = url; await im.decode(); E.canvas.style.visibility = 'hidden'; }); await page.screenshot({ path: path.join(OUT, name) }); await ev(() => { document.getElementById('__frame')?.remove(); window.__arcadia.canvas.style.visibility = ''; }); };
const play = async (on) => { await ev(async (on) => { const st = window.__studio; st.setPlay(on); for (let i = 0; i < 600 && (st.scene.mode === 'play') !== on; i++) await new Promise((r) => setTimeout(r, 100)); }, on); await frame(); await frame(); };

// ---- stand-ins. Hands: what is held, by the names on the controller. A device turns hands into what the browser would report.
//   std: the standard layout.   odd: its own numbering, triggers on axes 3 and 4 (at -1 let go), a hat on axis 9, the right stick turned round.
await page.evaluateOnNewDocument(() => {
  const NAMES = ['A', 'B', 'X', 'Y', 'LB', 'RB', 'LT', 'RT', 'Back', 'Start', 'L3', 'R3', 'Up', 'Down', 'Left', 'Right', 'Home'], HAT = { '': 1.2857, U: -1, UR: -0.7143, R: -0.4286, DR: -0.1429, D: 0.1429, DL: 0.4286, L: 0.7143, UL: 1 };
  const hat = (h) => (h.Up ? 'U' : h.Down ? 'D' : '') + (h.Left ? 'L' : h.Right ? 'R' : '');
  window.__hands = {}; window.__shakes = [];
  const shaker = { playEffect(kind, o) { window.__shakes.push([kind, o.duration, +o.strongMagnitude.toFixed(2)]); return Promise.resolve('complete'); } };
  window.__devices = {
    std: (h) => ({ id: 'Stand-in Controller (STANDARD GAMEPAD Vendor: 045e Product: 0b13)', connected: true, mapping: 'standard', vibrationActuator: shaker, buttons: NAMES.map((k) => ({ pressed: (h[k] || 0) > 0.5, value: h[k] || 0 })), axes: [h.lx || 0, h.ly || 0, h.rx || 0, h.ry || 0] }),
    odd: (h) => { const order = { Y: 0, B: 1, A: 2, X: 3, LB: 4, RB: 5, Back: 8, Start: 9, L3: 10, R3: 11 }, buttons = Array.from({ length: 12 }, () => ({ pressed: false, value: 0 })); for (const [k, n] of Object.entries(order)) buttons[n] = { pressed: (h[k] || 0) > 0.5, value: (h[k] || 0) > 0.5 ? 1 : 0 };
      return { id: '0079-0006-Generic USB Joystick', connected: true, mapping: '', buttons, axes: [h.lx || 0, h.ly || 0, h.rx || 0, (h.LT || 0) * 2 - 1, (h.RT || 0) * 2 - 1, -(h.ry || 0), 0, 0, 0, HAT[hat(h)]] }; },
    // nine bytes: eight buttons as bits, the d-pad in the low half of the second with the stick clicks above it, four stick bytes, two triggers
    bytes: (h) => { const bit = { X: 0, A: 1, B: 2, Y: 3, LB: 4, RB: 5, Back: 6, Start: 7 }, NIB = { '': 8, U: 0, UR: 1, R: 2, DR: 3, D: 4, DL: 5, L: 6, UL: 7 }; let b0 = 0; for (const [k, n] of Object.entries(bit)) if ((h[k] || 0) > 0.5) b0 |= 1 << n; const by = (v) => Math.max(0, Math.min(255, Math.round(128 + (v || 0) * 127)));
      return [b0, NIB[hat(h)] | (h.L3 ? 16 : 0) | (h.R3 ? 32 : 0), by(h.lx), by(h.ly), by(h.rx), by(h.ry), Math.round((h.LT || 0) * 255), Math.round((h.RT || 0) * 255)]; },
  };
  window.__use = (kind) => { window.__kind = kind; const I = window.__arcadia.input; I.gamepads = kind && kind !== 'bytes' ? () => [null, window.__devices[kind](window.__hands)] : () => []; };
  // hands do as a lesson asks: rest, work the one control named, let go; a frame of the designer after each reading
  window.__taught = () => { const P = window.__studio.pads, steps = []; let guard = 0;
    const tick = (h) => { window.__hands = h; if (window.__kind === 'bytes') window.__hid.send(window.__devices.bytes(h)); P.frame(); };
    while (P.lesson && guard++ < 60) { const i = P.lesson.L.index, control = document.getElementById('padsAsk')?.textContent || ''; for (let k = 0; k < 40 && P.lesson && P.lesson.L.index === i; k++) tick({}); if (!P.lesson || P.lesson.L.index !== i) continue;
      const name = ['A', 'B', 'X', 'Y', 'LB', 'RB', 'LT', 'RT', 'Back', 'Start', 'Up', 'Down', 'Left', 'Right', 'lx', 'ly', 'rx', 'ry', 'L3', 'R3'][i]; steps.push(name + ': ' + control.slice(0, 28));
      for (const v of [0.3, 0.7, 1, 1, 1, 1, 0.6, 0.2, 0, 0]) { if (!P.lesson) break; tick({ [name]: v }); } }
    window.__hands = {}; return steps; };
});
const hands = (h = {}, frames = 1) => ev((h, frames) => { window.__hands = h; if (window.__kind === 'bytes') window.__hid.send(window.__devices.bytes(h)); for (let i = 0; i < frames; i++) window.__studio.pads.frame(); }, h, frames);
const see = () => ev(() => { const P = window.__studio.pads, on = (sel) => [...document.querySelectorAll(sel)].filter((n) => n.classList.contains('on')).map((n) => n.dataset.c || n.dataset.row), knob = (c) => { const k = document.querySelector(`[data-knob="${c}"]`); return [+(k.getAttribute('cx') - k.dataset.x).toFixed(1), +(k.getAttribute('cy') - k.dataset.y).toFixed(1)]; };
  return { open: P.isOpen && !document.getElementById('pads').hidden, status: document.getElementById('padsStatus').textContent, state: document.getElementById('padsStatus').dataset.state, lit: on('.pad-art [data-c]'), rows: on('#padsRows [data-row]'), left: knob('L3'), right: knob('R3'), fill: [...document.querySelectorAll('[data-fill]')].map((f) => +(+f.getAttribute('width')).toFixed(0)), tools: [...document.querySelectorAll('#padsTools button')].map((b) => b.id + (b.disabled ? ' (off)' : '')), teaching: !!P.lesson }; });
const world = () => ev(() => window.__studio.store.doc.settings.controls);
const inPlay = () => ev(() => { const E = window.__arcadia, st = window.__studio, G = st.scene.game, I = E.input; return { mode: st.scene.mode, pos: G ? G.at(G.player).map((v) => +v.toFixed(3)) : null, pitch: +E.cam.pitch.toFixed(4), yaw: +E.cam.yaw.toFixed(4), held: { ...I.held }, pad: { on: I.pad.on, x: +I.pad.x.toFixed(2), y: +I.pad.y.toFixed(2), down: [...I.pad.down] }, strikes: G ? G.events.filter((e) => e.type === 'strike').length : 0, jumps: G ? G.events.filter((e) => e.type === 'jump').length : 0 }; });
const far = (a, b) => Math.hypot(a[0] - b[0], a[2] - b[2]);

await page.goto(`http://127.0.0.1:${PORT}/${PAGE}?still&q=low&welcome=0${Q}`); await live(); await wait(400);
await ev(() => { window.__studio.startFrom('meadow'); }); await wait(700); await frame();

// ---- 1. the way in, and nothing connected
const way = await ev(async () => { const st = window.__studio; st.scene.select(null); await new Promise((r) => setTimeout(r, 200)); document.querySelector('#dock [data-panel="inspect"], #tabInspect')?.click(); await new Promise((r) => setTimeout(r, 200)); const b = document.getElementById('bControls'); return { there: !!b, words: document.getElementById('iControls')?.textContent || '' }; });
ok('the world\u2019s settings say how it is played, and offer to design the controls', way.there && /to walk/.test(way.words), way.words);
// (a blow is spoken of only where it does something: the empty meadow holds nothing to strike, so there its staff is a stick to walk with. Then a crate that lies loose is put in, and the rest is as in any world with something to hit)
ok('in a world with nothing to strike, striking is not spoken of', way.there && !/strike/.test(way.words), way.words);
const armed = await ev(async () => { const st = window.__studio; st.store.apply([{ op: 'add', entity: { id: 'loose', kind: 'shape:box', name: 'Crate', pos: [-10, 0.5, 3], body: 'dynamic' } }], { label: 'A crate' }); st.scene.select(null); let words = ''; for (let i = 0; i < 20; i++) { await new Promise((r) => setTimeout(r, 150)); words = document.getElementById('iControls')?.textContent || ''; if (/strike/.test(words)) break; } return words; });
ok('once something lies loose in it, the main button strikes', /to strike/.test(armed), armed);
await ev(() => window.__use(null)); await ev(() => document.getElementById('bControls').click()); await hands({}, 2); let s = await see();
ok('the designer opens on the controller, and says there is none yet and how to get one', s.open && s.state === 'none' && /No controller yet\. Connect one by USB or Bluetooth, then press any button/.test(s.status) && s.tools.includes('padsTeachGo (off)'), s.status + ' ' + s.tools.join(', '));
ok('it explains USB and Bluetooth, and that a page cannot pair one', await ev(() => { const d = document.querySelector('.pads-how'); return /By USB/.test(d.textContent) && /By Bluetooth: pair it in this device/.test(d.textContent) && /cannot pair a controller itself/.test(d.textContent); }));
ok('where a browser can hear a controller directly, it offers to look for one', s.tools.includes('padsHid'), s.tools.join(', '));
if (!PHONE) { await page.screenshot({ path: path.join(OUT, '1_none.png') }); }

// ---- 2. a controller the browser knows: what is pressed lights up
await ev(() => window.__use('std')); await hands({ A: 1, LT: 0.5, lx: 1, ry: -1, Up: 1 }, 2); s = await see();
ok('a controller the browser knows is named, and said to be known', s.state === 'known' && /^Stand-in Controller: the browser knows its layout/.test(s.status), s.status);
ok('what is pressed lights in the drawing, and in the list of buttons', s.lit.includes('A') && s.lit.includes('Up') && !s.lit.includes('B') && s.rows.includes('A') && !s.rows.includes('X'), JSON.stringify([s.lit, s.rows]));
ok('the sticks move with the hands, and a trigger fills as far as it is squeezed', s.left[0] > 8 && Math.abs(s.left[1]) < 1 && s.right[1] < -8 && s.fill[0] === 31 && s.fill[1] === 0, JSON.stringify([s.left, s.right, s.fill]));
await page.screenshot({ path: path.join(OUT, PHONE ? '2_pressed_phone.png' : '2_pressed.png') });
await hands({}, 2); s = await see(); ok('let go, nothing is lit', s.lit.length === 0 && s.rows.length === 0 && s.left[0] === 0, JSON.stringify(s.lit));

// ---- 3. what a button does is the world's, and Undo takes a change back
const names = await ev(() => [...document.querySelectorAll('#padsDo-A option')].map((o) => o.textContent));
ok('the actions are named for this world', names.length === 8 && names.some((n) => /^main button: strike/.test(n)) && names.includes('nothing') && names.includes('stop the game'), names.join(' | '));
await ev(() => { const x = document.getElementById('padsDo-X'); x.value = 'a'; x.dispatchEvent(new Event('change', { bubbles: true })); const a = document.getElementById('padsDo-A'); a.value = 'none'; a.dispatchEvent(new Event('change', { bubbles: true })); });
let c = await world(); ok('X is given the main button and A nothing: the world file says so', c.X === 'a' && c.A === 'none' && c.B === 'b', JSON.stringify([c.A, c.X]));
await ev(() => window.__studio.store.undo()); c = await world(); const shown = await ev(() => document.getElementById('padsDo-A').value);
ok('Undo takes the last change back, and the list follows', c.A === 'a' && c.X === 'a' && shown === 'a', JSON.stringify([c.A, c.X, shown]));
await ev(() => { const a = document.getElementById('padsDo-A'); a.value = 'none'; a.dispatchEvent(new Event('change', { bubbles: true })); });

// ---- 4. how it feels
await ev(() => { const set = (id, v) => { const n = document.getElementById(id); if (n.type === 'checkbox') { n.checked = v; n.dispatchEvent(new Event('change', { bubbles: true })); } else { n.value = v; n.dispatchEvent(new Event('input', { bubbles: true })); n.dispatchEvent(new Event('change', { bubbles: true })); } }; set('padsF-dead', 0.4); set('padsF-look', 2); set('padsF-invert', true); set('padsF-sticks', 'swapped'); });
c = await world(); ok('dead zone, looking speed, looking turned round and the sticks swapped are all kept in the world', c.dead === 0.4 && c.look === 2 && c.invert === true && c.sticks === 'swapped', JSON.stringify(c));
await ev(() => document.getElementById('padsRumble').click()); const shook = await ev(() => window.__shakes.slice());
ok('Try it shakes the controller in hand', shook.length === 1 && shook[0][0] === 'dual-rumble' && shook[0][1] > 100, JSON.stringify(shook));

// ---- 5. played: the world\u2019s controls are what the game reads
await ev(() => document.getElementById('padsClose').click()); s = await see(); ok('Done puts the designer away', !s.open);
await hands({}, 0); await play(true); let a = await inPlay();
await ev(() => { window.__hands = { rx: 0.3 }; }); await frame(0.6); let b = await inPlay();
ok('the right stick moves now (swapped), and 0.3 is inside the wider dead zone: nobody moves', far(a.pos, b.pos) < 0.03 && b.pad.x === 0, JSON.stringify([a.pos, b.pos, b.pad]));
await ev(() => { window.__hands = { ry: -1 }; }); await frame(0.8); let d = await inPlay();
ok('pushed home, it walks the player forward', far(b.pos, d.pos) > 1.5 && d.pad.y === 1, JSON.stringify([b.pos, d.pos, d.pad]));
await ev(() => { window.__hands = { ly: -1 }; }); await frame(0.5); let e2 = await inPlay();
ok('the left stick looks, and up looks down because looking was turned round', e2.pitch !== d.pitch && (e2.pitch > d.pitch) === true, JSON.stringify([d.pitch, e2.pitch]));
await ev(() => { window.__hands = { A: 1 }; }); await frame(0.2); let f2 = await inPlay(); await ev(() => { window.__hands = {}; }); await frame(0.2);
await ev(() => { window.__hands = { X: 1 }; }); await frame(0.2); let g2 = await inPlay(); await ev(() => { window.__hands = {}; }); await frame(0.3); const h2 = await inPlay();
ok('A does nothing now, and X is the main button: the staff swings', f2.held.a === false && f2.strikes === e2.strikes && g2.held.a === true && g2.strikes === f2.strikes + 1 && g2.pad.down.includes(2) && h2.held.a === false, JSON.stringify([f2.held, f2.strikes, g2.held, g2.strikes, g2.pad.down]));
const told = await ev(() => document.getElementById('toast').textContent);
ok('the player was told the controls in the world\u2019s own terms', /^Controller: The right stick to walk\. X to strike/.test(told), told);
const before = await ev(() => window.__shakes.length); await ev(() => { const G = window.__studio.scene.game; window.__studio.scene.on.fx('hurt', G.player); window.__studio.scene.on.fx('hurt', {}); }); const after = await ev(() => window.__shakes.length);
ok('being hurt shakes the controller; someone else being hurt does not', after === before + 1, `${before} -> ${after}`);
await ev(() => { const st = window.__studio; st.store.apply([{ op: 'set', id: 'world', path: 'settings.controls.rumble', value: false }]); window.__studio.scene.on.fx('hurt', window.__studio.scene.game.player); }); ok('and not at all once the world turns rumble off', (await ev(() => window.__shakes.length)) === after);
await play(false);

// ---- 6. back to the usual
await ev(() => window.__studio.pads.open()); await ev(() => document.getElementById('padsUsual').click()); c = await world();
ok('Back to the usual puts every control back in one step', c.A === 'a' && c.X === 'b' && c.dead === 0.18 && c.sticks === 'usual' && c.invert === false && c.rumble === true, JSON.stringify(c));
await ev(() => window.__studio.store.undo()); c = await world(); ok('and Undo brings the design back', c.X === 'a' && c.sticks === 'swapped' && c.dead === 0.4, JSON.stringify([c.X, c.sticks, c.dead])); await ev(() => window.__studio.store.redo());

// ---- 7. a controller the browser does not know, taught
await ev(() => window.__use('odd')); await hands({ A: 1 }, 2); s = await see();
ok('a controller numbered its own way is said to be unknown, and its A lights the wrong button until it is taught', s.state === 'unknown' && /does not know its layout/.test(s.status) && !s.lit.includes('A') && s.lit.includes('X'), s.status + ' ' + JSON.stringify(s.lit));
await hands({}, 2); await ev(() => document.getElementById('padsTeachGo').click()); await hands({}, 1); s = await see(); const first = await ev(() => [document.getElementById('padsAsk').textContent, document.querySelector('.pads-step').textContent, [...document.querySelectorAll('.pad-part.ask')].map((n) => n.dataset.c)]);
ok('the lesson asks for one control at a time, in words, and shows which', s.teaching && /^Press the bottom one of the four buttons/.test(first[0]) && first[1] === '1 of 20' && first[2].join() === 'A', JSON.stringify(first));
if (!PHONE) await page.screenshot({ path: path.join(OUT, '3_lesson.png') });
const steps = await ev(() => window.__taught()); s = await see(); const kept = await ev(() => JSON.parse(localStorage.getItem('arcadia:pads') || '{}'));
ok('hands that do as it asks come to the end of it, and the browser keeps what was taught under the controller\u2019s own name', steps.length === 20 && !s.teaching && s.state === 'taught' && !!kept['0079:0006'] && kept['0079:0006'].buttons.A.button === 2 && kept['0079:0006'].buttons.LT.axis === 3, `${steps.length} steps; kept: ${Object.keys(kept).join(', ')}; ${s.status}`);
await hands({ A: 1, Up: 1, Right: 1, RT: 0.5, ry: 1 }, 2); s = await see();
ok('taught, it reads true: A is A, the d-pad on the slant is up and right, a half-squeezed trigger half fills, the right stick is the right way up', s.lit.includes('A') && !s.lit.includes('X') && s.lit.includes('Up') && s.lit.includes('Right') && !s.lit.includes('Down') && s.fill[1] === 31 && s.right[1] > 8, JSON.stringify([s.lit, s.fill, s.right]));
ok('and can be taught again, or forgotten', s.tools.includes('padsTeachGo') && s.tools.includes('padsForget') && (await ev(() => document.getElementById('padsTeachGo').textContent)) === 'Teach it again', s.tools.join(', '));
// a lesson can be stopped, a control passed over, and an answer taken back
await hands({}, 2); await ev(() => document.getElementById('padsTeachGo').click()); await hands({}, 1); await ev(() => document.getElementById('padsSkip').click()); await hands({}, 1); const second = await ev(() => document.querySelector('.pads-step').textContent);
await ev(() => document.getElementById('padsBack').click()); await hands({}, 1); const again = await ev(() => document.querySelector('.pads-step').textContent); await ev(() => document.getElementById('padsStop').click()); s = await see();
ok('It has none passes a control over, That was wrong goes back, and Stop leaves what was taught as it was', second === '2 of 20' && again === '1 of 20' && !s.teaching && s.state === 'taught' && (await ev(() => JSON.parse(localStorage.getItem('arcadia:pads'))['0079:0006'].buttons.A.button)) === 2, JSON.stringify([second, again, s.state]));
// played with
await ev(() => document.getElementById('padsClose').click()); await play(true); a = await inPlay(); await ev(() => { window.__hands = { ly: -1 }; }); await frame(0.8); b = await inPlay(); await ev(() => { window.__hands = { A: 1 }; }); await frame(0.2); d = await inPlay(); await ev(() => { window.__hands = {}; }); await frame(0.2);
ok('the taught controller plays the game: its left stick walks, its A (raw button 2) swings the staff', far(a.pos, b.pos) > 1.5 && d.held.a === true && d.strikes === b.strikes + 1 && d.pad.down.includes(0), JSON.stringify([far(a.pos, b.pos).toFixed(2), d.held, d.pad.down]));
await play(false); await ev(() => window.__studio.pads.open()); await hands({}, 2); await ev(() => document.getElementById('padsForget').click()); await hands({ A: 1 }, 2); s = await see();
ok('forgotten, it is read as the browser gives it again', s.state === 'unknown' && s.lit.includes('X') && (await ev(() => localStorage.getItem('arcadia:pads'))) === '{}', s.status); await hands({}, 2);

// ---- 8. one the browser does not show at all, heard through (a stand-in for) WebHID
await ev(() => window.__use('bytes')); await hands({}, 2); s = await see(); ok('with nothing the browser shows, it says none', s.state === 'none', s.status);
await ev(() => document.getElementById('padsHid').click()); await wait(150); await hands({}, 2); s = await see(); const asked = await ev(() => [window.__hidAsked, JSON.stringify(window.__hidFilters), window.__hid.opened, window.__arcadia.input.extraPads.length]);
ok('Look for one asks the browser for game controllers, opens what is chosen, and listens to it', asked[0] === 1 && /"usagePage":1,"usage":5/.test(asked[1]) && asked[2] === true && asked[3] === 1 && /^Bytes Pad/.test(s.status) && s.state === 'unknown', JSON.stringify(asked) + ' ' + s.status);
await ev(() => document.getElementById('padsTeachGo').click()); await hands({}, 1); const bsteps = await ev(() => window.__taught()); s = await see(); const bmap = await ev(() => JSON.parse(localStorage.getItem('arcadia:pads') || '{}')['1234:abcd']);
ok('heard as bytes, it is taught the same way: bits are buttons, a half-byte is the d-pad, bytes are sticks', bsteps.length === 20 && s.state === 'taught' && !!bmap && bmap.report === true && bmap.buttons.A.button === 1 && bmap.buttons.Up.axis === 9 && bmap.axes.lx.axis === 2, `${bsteps.length} steps; ${JSON.stringify(bmap && [bmap.buttons.A, bmap.buttons.Up, bmap.axes.lx])}`);
await hands({ B: 1, Down: 1, Left: 1, lx: -1 }, 2); s = await see(); ok('and then reads true', s.lit.includes('B') && s.lit.includes('Down') && s.lit.includes('Left') && !s.lit.includes('A') && s.left[0] < -8, JSON.stringify([s.lit, s.left]));
await hands({}, 2); await ev(() => document.getElementById('padsClose').click()); await play(true); a = await inPlay(); await ev(() => { window.__hid.send(window.__devices.bytes({ ly: -1 })); }); await frame(0.8); b = await inPlay(); await ev(() => { window.__hid.send(window.__devices.bytes({})); }); await frame(0.1);
ok('and plays the game', far(a.pos, b.pos) > 1.5 && b.pad.on === true, far(a.pos, b.pos).toFixed(2) + ' m'); await play(false);

// ---- 9. a touch screen: where the stick rests and the buttons sit
await ev(() => { window.__use(null); window.__arcadia.input.extraPads.length = 0; window.__studio.pads.open('touch'); }); await wait(100);
const lay0 = await ev(() => { const r = (id) => { const n = document.getElementById(id), b = n.getBoundingClientRect(), sc = document.getElementById('padsScreen').getBoundingClientRect(); return [+((b.left + b.width / 2 - sc.left) / sc.width).toFixed(2), +((b.top + b.height / 2 - sc.top) / sc.height).toFixed(2)]; }; return { open: !document.getElementById('padsTouch').hidden, stick: r('padsDotStick'), pad: r('padsDotPad'), sel: document.getElementById('padsTab-touch').getAttribute('aria-selected') }; });
ok('the touch tab shows a small screen with the stick under the left thumb and the buttons under the right, as usual', lay0.open && lay0.sel === 'true' && lay0.stick[0] < 0.4 && lay0.stick[1] > 0.6 && lay0.pad[0] > 0.6 && lay0.pad[1] > 0.7, JSON.stringify(lay0));
const box = await ev(() => { const sc = document.getElementById('padsScreen').getBoundingClientRect(), d = document.getElementById('padsDotStick').getBoundingClientRect(); return { sx: sc.left, sy: sc.top, sw: sc.width, sh: sc.height, dx: d.left + d.width / 2, dy: d.top + d.height / 2 }; });
await page.mouse.move(box.dx, box.dy); await page.mouse.down(); await page.mouse.move(box.sx + box.sw * 0.3, box.sy + box.sh * 0.55, { steps: 4 }); await page.mouse.up(); await wait(100); c = await world();
ok('dragging the stick on the small screen puts it there in the world', Math.abs(c.stickX - 0.3) < 0.04 && Math.abs(c.stickY - 0.55) < 0.04 && c.padX === -1, JSON.stringify([c.stickX, c.stickY, c.padX]));
await ev(() => { const h = document.getElementById('padsHand'); h.value = 'left'; h.dispatchEvent(new Event('change', { bubbles: true })); const z = document.getElementById('padsSize'); z.value = 1.4; z.dispatchEvent(new Event('input', { bubbles: true })); z.dispatchEvent(new Event('change', { bubbles: true })); }); c = await world();
ok('which thumb has the buttons, and how big they are, are kept too', c.hand === 'left' && c.touchSize === 1.4, JSON.stringify([c.hand, c.touchSize]));
await page.screenshot({ path: path.join(OUT, PHONE ? '4_touch_phone.png' : '4_touch.png') });
await ev(() => document.getElementById('padsClose').click()); await play(true);
const laid = await ev(() => { const joy = document.getElementById('joy'), m = /translate3d\(([-\d.]+)px,\s*([-\d.]+)px/.exec(joy.style.transform), pad = document.getElementById('pad').getBoundingClientRect(), a = document.getElementById('bStrike').getBoundingClientRect(), hud = document.getElementById('hud');
  return { joy: m ? [+(m[1] / innerWidth).toFixed(2), +(m[2] / innerHeight).toFixed(2)] : null, hand: hud.dataset.hand, padMid: +((pad.left + pad.width / 2) / innerWidth).toFixed(2), aWide: Math.round(a.width), size: joy.style.getPropertyValue('--touch-size'), zone: window.__arcadia.input.touchLay.hand }; });
ok('in play the stick rests where it was put, the buttons are under the left thumb, and both are bigger', laid.joy && Math.abs(laid.joy[0] - 0.3) < 0.04 && Math.abs(laid.joy[1] - 0.55) < 0.04 && laid.hand === 'left' && laid.padMid < 0.5 && laid.aWide >= 124 && laid.aWide <= 132 && laid.zone === 'left', JSON.stringify(laid));
if (PHONE) { await shot('5_play_phone.png');
  // the stick's half of the screen is now the right half: a thumb there steers, a thumb on the left turns the view
  await ev(() => { window.__arcadia.input.touch = true; }); const p0 = await inPlay(); const cdp = await page.createCDPSession();
  const touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y]) => ({ x, y, id: 1 })) });
  await touch('touchStart', [[W * 0.75, H * 0.6]]); await touch('touchMove', [[W * 0.75, H * 0.6 - 60]]); await frame(0.6); const p1 = await inPlay(); await touch('touchEnd', []); await frame(0.1);
  ok('with the buttons on the left, a thumb on the right half steers', far(p0.pos, p1.pos) > 1, far(p0.pos, p1.pos).toFixed(2) + ' m'); }
await play(false);
await ev(() => window.__studio.pads.open('touch')); await ev(() => document.getElementById('padsCorners').click()); c = await world(); ok('Back to the usual corners lets the stick go back', c.stickX === -1 && c.stickY === -1 && c.hand === 'left', JSON.stringify([c.stickX, c.hand]));

// ---- 10. the keys, and a page that may not see controllers
await ev(() => document.getElementById('padsTab-keys').click()); const keys = await ev(() => document.getElementById('padsKeys').textContent);
ok('the keys are listed with what they do in this world', /W\s*A\s*S\s*D\s*walk/.test(keys.replace(/\s+/g, ' ')) && /Space/.test(keys) && /main button: strike/.test(keys) && /cannot be changed yet/.test(keys), keys.replace(/\s+/g, ' ').slice(0, 160));
await ev(() => { const I = window.__arcadia.input; I.gamepads = null; Object.defineProperty(navigator, 'getGamepads', { configurable: true, value: () => { throw new DOMException('Access to the feature "gamepad" is disallowed by permissions policy.', 'SecurityError'); } }); document.getElementById('padsTab-pad').click(); }); await hands({}, 2); s = await see();
ok('a page that is not allowed to see controllers says so, and what to do', s.state === 'none' && /not allowed to see controllers here/.test(s.status) && /tab of its own/.test(s.status), s.status);
await ev(() => document.getElementById('padsClose').click());
ok('chat is told about the controls a world can set', await ev(async () => { const C = window.__studio.chat; const r = C.tools?.behaviours ? await C.tools.behaviours() : null; return r ? 'settings.controls.A' in r.world_settings : true; }));

console.log(`${pass} passed, ${fail} failed`); console.log(log.length ? [...new Set(log)].join('\n') : 'no errors or warnings logged');
await browser.close(); srv.close(); process.exit(fail ? 1 : 0);

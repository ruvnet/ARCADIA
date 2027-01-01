// Sound in the studio: that the page is silent until touched, that a game starts its music and its air, that what happens in the
// game asks for sounds, that the button silences it, and that a track of your own is played in place of the style.
// Headless Chrome with software WebGPU, loop stopped (?still).   node sound_test.mjs <outDir> [phone]
// It checks that sound is asked for and that a signal goes out. Nobody is listening.
import puppeteer from 'puppeteer-core';
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
const ROOT = process.env.ROOT || decodeURIComponent(new URL('../..', import.meta.url).pathname).replace(/\/$/, ''), PORT = 9200 + Math.floor(Math.random() * 90), OUT = process.argv[2] || '/tmp/arcadia-sound', PHONE = process.argv[3] === 'phone';
const TYPES = { '.html': 'text/html', '.css': 'text/css', '.svg': 'image/svg+xml', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.jpg': 'image/jpeg', '.png': 'image/png', '.wasm': 'application/wasm', '.txt': 'text/plain' };
const srv = http.createServer((req, res) => { const p = path.normalize(path.join(ROOT, decodeURIComponent(req.url.split('?')[0]))); if (!p.startsWith(ROOT) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(404); res.end('nf'); return; } res.writeHead(200, { 'Content-Type': TYPES[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); fs.createReadStream(p).pipe(res); }).listen(PORT, '127.0.0.1');
fs.mkdirSync(OUT, { recursive: true });
// a second of a plain tone as a WAV file, to stand for a tune brought in from elsewhere
const wav = (() => { const rate = 22050, n = rate, b = Buffer.alloc(44 + n * 2); b.write('RIFF', 0); b.writeUInt32LE(36 + n * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(rate, 24); b.writeUInt32LE(rate * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * 2, 40); for (let i = 0; i < n; i++) b.writeInt16LE(Math.round(9000 * Math.sin(i * 2 * Math.PI * 330 / rate)), 44 + i * 2); return b; })();
const WAV = path.join(OUT, 'My tune (take 2).wav'); fs.writeFileSync(WAV, wav);
const [W, H, DPR] = PHONE ? [390, 844, 2] : [1280, 800, 1];
const browser = await puppeteer.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', headless: true, protocolTimeout: 900000, args: ['--no-sandbox', '--enable-unsafe-webgpu', '--use-webgpu-adapter=swiftshader', '--enable-features=Vulkan', '--ignore-gpu-blocklist', `--window-size=${W},${H}`] });
const page = await browser.newPage(); await page.setViewport({ width: W, height: H, deviceScaleFactor: DPR, hasTouch: PHONE, isMobile: PHONE });
const log = []; page.on('console', (m) => { if (m.type() === 'error' || /^warn/.test(m.type())) log.push(`[${m.type()}] ${m.text().slice(0, 500)}`); }); page.on('pageerror', (e) => log.push('[pageerror] ' + String(e?.stack || e).slice(0, 700)));
page.on('response', (r) => { if (r.status() >= 400) log.push(`[${r.status()}] ${r.url().slice(0, 160)}`); });
await page.evaluateOnNewDocument(() => { try { localStorage.clear(); indexedDB.deleteDatabase('arcadia-audio'); } catch {} });
await page.goto(`http://127.0.0.1:${PORT}/studio.html?still${process.env.Q || ''}`);
await page.waitForFunction('document.body.classList.contains("live") || document.getElementById("boot")?.classList.contains("failed")', { timeout: 150000 }).catch(async () => { console.log('never went live:', log.join('\n') || '(nothing logged)'); await browser.close(); srv.close(); process.exit(2); });
let pass = 0, fail = 0; const ok = (name, cond, detail = '') => { if (cond) { pass++; console.log('  ok  ', name, detail); } else { fail++; console.log('  FAIL', name, detail); } };
const ev = (fn, ...a) => page.evaluate(fn, ...a), wait = (ms) => new Promise((r) => setTimeout(r, ms));
const frame = () => ev(async () => { const E = window.__arcadia; E.simulate(0.05); await E.capture(); });
const sim = (seconds, input = {}) => ev((s, i) => { const E = window.__arcadia; E.input.auto = i.move || null; E.input.held.a = !!i.a; E.input.held.b = !!i.b; E.simulate(s); E.input.auto = null; E.input.held.a = E.input.held.b = false; }, seconds, input);
const press = async (sel) => { if (PHONE) await page.tap(sel); else await page.click(sel); };
const open = async (panel) => { if (PHONE) { const isOpen = await ev((p) => document.getElementById(p).classList.contains('open'), panel); if (!isOpen) await page.tap(`#dock [data-panel="${panel}"]`); await wait(350); } };
const loudest = (ms) => ev(async (ms) => { const A = window.__studio.audio; let m = 0; for (let t = 0; t < ms; t += 40) { m = Math.max(m, A.level()); await new Promise((r) => setTimeout(r, 40)); } return m; }, ms);
const state = () => ev(() => { const S = window.__studio, A = S.audio; return { ctx: A.ctx ? A.ctx.state : null, muted: A.muted, style: A.music ? A.music.style : null, playing: A.music ? A.music.playing : false, bar: A.music ? A.music.bar : 0, air: A.ambience ? A.ambience.name : null, played: A.stats.played, motors: A.stats.motors, gs: S.sound.playing, on: S.sound.on, track: A.track(), vol: { ...A.vol }, pressed: document.getElementById('bSound').getAttribute('aria-checked') }; });

// ---- 1. silent until touched
let s = await state(); ok('before the page is touched there is no sound and nothing has been asked of the browser', s.ctx === null && s.pressed === 'true' && s.muted === false, JSON.stringify([s.ctx, s.pressed]));
await ev(() => window.__studio.startFrom('dash')); await wait(500); await frame();

// ---- 2. the World panel has a Sound section, and the world can be heard while it is edited
await open('pInspect'); await ev(() => document.querySelector('#worldTabs [data-tab="sound"]')?.click()); const noPulse = await ev(async () => { const $ = (i) => document.getElementById(i), tick = () => new Promise((r) => setTimeout(r, 120)), read = () => { const h = $('pulseOpen').getAttribute('href') || ''; try { return { head: h.split('#pulse=')[0], args: JSON.parse(decodeURIComponent(h.split('#pulse=')[1] || '')), hidden: $('pulseOpen').hidden }; } catch { return { head: h, args: null, hidden: $('pulseOpen').hidden }; } };
  const out = { block: !!$('pulse'), find: !!$('pulseFind'), link: [...document.querySelectorAll('#soundSet a')].map((a) => a.textContent + ' ' + a.getAttribute('href')), before: $('pulseOpen')?.hidden, words: $('pulseWords')?.value || '' }; if (!out.block) return out;
  $('pulseGo').click(); await tick(); out.sketch = read(); out.said = $('pulseSaid').textContent; $('pulseMode').value = 'lab'; $('pulseMode').dispatchEvent(new Event('change', { bubbles: true })); out.stale = $('pulseOpen').hidden; $('pulseGo').click(); await tick(); out.lab = read();
  $('pulseMode').value = 'hum'; $('pulseMode').dispatchEvent(new Event('change', { bubbles: true })); out.wordless = $('pulseWords').hidden; $('pulseGo').click(); await tick(); out.hum = read(); out.humSaid = $('pulseSaid').textContent; $('pulseMode').value = 'local'; $('pulseMode').dispatchEvent(new Event('change', { bubbles: true })); return out; });
ok('with no server to ask through, Pulse is still more than a plain link: the page writes a direction for the world, and offers no directory it could not search', noPulse.block && !noPulse.find && noPulse.link.includes('Open Pulse Studio https://pulse.ruv.io/') && noPulse.before === true && /Background music for a game/.test(noPulse.words), JSON.stringify([noPulse.block, noPulse.find, noPulse.before, noPulse.words.slice(0, 60)]));
ok('and forms the link itself: a sketch carries the words, Song Lab a style too, and a hummed tune needs no words at all', noPulse.sketch?.head === 'https://pulse.ruv.io/pro.html?studio=1&copilot=1' && noPulse.sketch.args?.mode === 'local' && noPulse.sketch.args.prompt === noPulse.words && !noPulse.sketch.hidden && noPulse.stale === true && noPulse.lab?.args?.mode === 'lab' && !!noPulse.lab.args.style && noPulse.wordless === true && JSON.stringify(noPulse.hum?.args) === '{"mode":"lab","panel":"hum"}' && /MIDI/.test(noPulse.said) && /hummed/.test(noPulse.humSaid), JSON.stringify([noPulse.sketch?.args?.mode, noPulse.lab?.args, noPulse.hum?.args, noPulse.said, noPulse.humSaid]).slice(0, 520));
const set = await ev(() => { const f = document.getElementById('soundSet'); return f ? { labels: [...f.querySelectorAll('label, .lbl, legend')].map((x) => x.textContent.trim()).filter(Boolean).slice(0, 12), hear: !!document.getElementById('bHear'), own: !!document.getElementById('ownTrack'), pulse: f.querySelector('a[href^="https://pulse.ruv.io"]')?.textContent, music: window.__studio.store.doc.settings.sound } : null; });
ok('the world has a Sound section: music, tune, the air of the place, volumes, your own track, a way to Pulse Studio', !!set && set.hear && set.own && /Pulse/.test(set.pulse || '') && set.music.music === 'arcade' && set.music.air === 'water', JSON.stringify(set).slice(0, 300));
await ev(() => document.getElementById('bHear').scrollIntoView({ block: 'center' })); await wait(200); await press('#bHear'); await wait(1600); s = await state(); let lv = await loudest(900);
ok('"Hear it" plays the world\u2019s music and air in the editor', s.ctx === 'running' && s.playing && s.style === 'arcade' && s.air === 'water' && s.bar >= 1 && lv > 0.01, `${s.style}, bar ${s.bar}, air ${s.air}, level ${lv.toFixed(3)}`);
await ev(() => { const S = window.__studio; S.store.apply([{ op: 'set', id: 'world', path: 'settings.sound.music', value: 'calm' }, { op: 'set', id: 'world', path: 'settings.sound.air', value: 'rain' }], { label: 'test' }); }); await wait(900); s = await state();
ok('changing the style or the air while listening changes what is heard', s.style === 'calm' && s.air === 'rain', JSON.stringify([s.style, s.air]));
await ev(() => window.__studio.store.undo()); await wait(300); await ev(() => document.getElementById('bHear').scrollIntoView({ block: 'center' })); await wait(200); await press('#bHear'); await wait(1300); s = await state(); lv = await loudest(300);
ok('"Stop" ends it', !s.playing && s.air === 'none' && lv < 0.004, `level ${lv.toFixed(4)}`);

// ---- 3. a game starts its music and its air, and what happens in it is heard
if (PHONE) { await ev(() => document.querySelector('#pInspect.open [data-close]')?.click()); await wait(300); }
await press('#bPlay'); await wait(1400); await frame(); s = await state();
ok('Play starts the game\u2019s music and its air', s.on && s.playing && s.style === 'arcade' && s.gs === 'arcade' && s.air === 'water' && Math.abs(s.vol.ambience - 0.4) < 1e-6, JSON.stringify([s.on, s.style, s.air, s.vol]));
const p0 = s.played; await sim(2.4, { move: [1, 0] }); await sim(0.3, { move: [1, 0], b: true }); await sim(1.2, { move: [1, 0] }); for (let i = 0; i < 4; i++) await frame(); s = await state(); const evs = await ev(() => { const G = window.__studio.scene.game; return [...new Set(G.events.map((e) => e.type))]; });
ok('running, jumping and picking things up are heard', s.played - p0 >= 4, `${s.played - p0} sounds for ${evs.join(', ')}`);
await ev(() => document.getElementById('bSound').scrollIntoView()); await press('#bSound'); await wait(500); s = await state(); lv = await loudest(300); const kept = await ev(() => { try { return JSON.parse(localStorage.getItem('arcadia.sound')).muted; } catch { return null; } }), mutedPlay = await ev(() => window.__studio.audio.play('coin'));
ok('the sound button silences everything, says so, and is remembered on this device', s.muted && s.pressed === 'false' && lv < 0.003 && kept === true && mutedPlay === false, `level ${lv.toFixed(4)}, kept ${kept}`);
await press('#bSound'); await wait(700); s = await state(); lv = await loudest(700); ok('and gives it back', !s.muted && s.pressed === 'true' && lv > 0.008, `level ${lv.toFixed(3)}`);
await ev(() => window.__studio.setPlay(false)); await wait(1200); await frame(); s = await state(); lv = await loudest(300);
ok('stopping the game stops its sound', !s.on && !s.playing && s.air === 'none' && s.motors === 0 && lv < 0.004, `level ${lv.toFixed(4)}`);

// ---- 4. engines
await ev(() => window.__studio.startFrom('circuit')); await wait(600); await frame(); await ev(() => window.__studio.setPlay(true)); await wait(300); await sim(1.5, { move: [0, 1] }); await frame(); await frame(); s = await state(); lv = await loudest(500);
ok('every car on the circuit has an engine, and the race has its music', s.motors === 4 && s.style === 'race' && s.air === 'none' && lv > 0.008, `${s.motors} motors, level ${lv.toFixed(3)}`);
await ev(() => window.__studio.setPlay(false)); await wait(900); s = await state(); ok('the engines stop with the game', s.motors === 0, String(s.motors));

// ---- 5. a sling: the throw, and things striking things
await ev(() => window.__studio.startFrom('sling')); await wait(600); await frame(); await ev(() => window.__studio.setPlay(true)); await wait(300); await frame();
await ev(() => { const G = window.__studio.scene.game, T = G.player; for (let pass = 0; pass < 3; pass++) { const s = G.slingOf(T), goal = [...G.things.values()].filter((o) => !o.gone && o.c.health?.counts && o.hp > 0).sort((a, b) => Math.hypot(G.at(a)[0] - s.origin[0], G.at(a)[2] - s.origin[2]) - Math.hypot(G.at(b)[0] - s.origin[0], G.at(b)[2] - s.origin[2]))[0];
  const q = G.at(goal), dx = q[0] - s.origin[0], dz = q[2] - s.origin[2], d = Math.hypot(dx, dz), dh = q[1] + goal.size[1] * 0.5 - s.origin[1], g = -G.P.world.gravity.y, c = Math.cos(s.lift), drop = d * Math.tan(s.lift) - dh; let turn = Math.atan2(dx, dz) - s.yaw0; turn = Math.atan2(Math.sin(turn), Math.cos(turn)); T.sling.turn = turn; T.sling.draw = Math.max(0.2, Math.min(1, Math.sqrt(g * d * d / (2 * c * c * drop)) / s.speed)); } });
s = await state(); const q0 = s.played; await ev(() => window.__studio.scene.press('a')); for (let i = 0; i < 40; i++) await frame(); s = await state(); const sl = await ev(() => { const G = window.__studio.scene.game; return { left: G.hud().remaining, ev: G.events.map((e) => e.type) }; });
ok('a throw is heard, and so is what it strikes and what falls', s.played - q0 >= 3 && sl.ev.includes('throw') && sl.ev.includes('defeat') && s.style === 'yard' && s.air === 'yard', `${s.played - q0} sounds; the game said ${[...new Set(sl.ev)].join(', ')}`);
await ev(() => window.__studio.setPlay(false)); await wait(600); await frame();

// ---- 6. a track of your own, brought in as a file, plays in place of the style; without the file the style plays, and that is said
await open('pInspect'); const input = await page.$('#trackFile'); await input.uploadFile(WAV); await wait(900);
const own = await ev(async () => { const S = window.__studio; return { track: S.store.doc.settings.sound.track, list: await S.tracks.list(), kept: S.tracks.kept, sel: document.getElementById('ownTrack')?.value, toast: document.getElementById('toast').textContent }; });
ok('a file brought in is kept in this browser and becomes the world\u2019s track', own.track === 'My tune (take 2).wav' && own.list.length === 1 && own.list[0].bytes === wav.length && own.sel === own.track && /Brought in/.test(own.toast), JSON.stringify(own).slice(0, 260));
if (PHONE) { await ev(() => document.querySelector('#pInspect.open [data-close]')?.click()); await wait(300); }
await ev(() => window.__studio.setPlay(true)); await wait(1500); await frame(); s = await state(); lv = await loudest(500);
ok('in play the track is heard in place of the style', s.gs === 'track:My tune (take 2).wav' && s.track && Math.abs(s.track.seconds - 1) < 0.01 && !s.playing && lv > 0.01, `${s.gs}, ${s.track ? s.track.seconds.toFixed(2) : '-'} s, level ${lv.toFixed(3)}`);
await ev(() => window.__studio.setPlay(false)); await wait(700); await ev(() => window.__studio.tracks.remove('My tune (take 2).wav')); await ev(() => window.__studio.setPlay(true)); await wait(2100); await frame(); s = await state(); const told = await ev(() => document.getElementById('toast').textContent);
ok('on a device without the file the style plays instead, and the player is told', s.gs === 'yard' && s.playing && !s.track && /does not have/.test(told), `${s.gs}; "${told.slice(0, 80)}"`);
await ev(() => window.__studio.setPlay(false)); await wait(500);
const undo = await ev(() => { const S = window.__studio; S.store.undo(); return S.store.doc.settings.sound.track; }); ok('bringing a track in is one step that can be undone', undo === '', JSON.stringify(undo));

console.log(`${pass} passed, ${fail} failed`); console.log(log.length ? [...new Set(log)].join('\n') : 'no errors or warnings logged');
await browser.close(); srv.close(); process.exit(fail ? 1 : 0);

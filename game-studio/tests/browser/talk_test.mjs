// People who answer, in the page: someone with a persona says their line, the player answers in a field on the HUD, and what the
// voice (a stand-in for Claude here) gives back is said. Also what happens with no Claude, and when play stops while they think.
//   node talk_test.mjs <outDir> [phone]        Headless Chrome with software WebGPU, loop stopped (?still).
import puppeteer from 'puppeteer-core';
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
const ROOT = process.env.ROOT || decodeURIComponent(new URL('../..', import.meta.url).pathname).replace(/\/$/, ''), PAGE = process.env.PAGE || 'studio.html', PORT = 9200 + Math.floor(Math.random() * 90), OUT = process.argv[2] || '/tmp/arcadia-talk', PHONE = process.argv[3] === 'phone';
const TYPES = { '.html': 'text/html', '.css': 'text/css', '.svg': 'image/svg+xml', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.jpg': 'image/jpeg', '.png': 'image/png', '.wasm': 'application/wasm', '.txt': 'text/plain' };
const srv = http.createServer((req, res) => { const p = path.normalize(path.join(ROOT, decodeURIComponent(req.url.split('?')[0]))); if (!p.startsWith(ROOT) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(404); res.end('nf'); return; } res.writeHead(200, { 'Content-Type': TYPES[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); fs.createReadStream(p).pipe(res); }).listen(PORT);
fs.mkdirSync(OUT, { recursive: true });
const [W, H, DPR] = PHONE ? [390, 844, 2] : [1280, 800, 1];
const browser = await puppeteer.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', headless: true, protocolTimeout: 900000, args: ['--no-sandbox', '--enable-unsafe-webgpu', '--use-webgpu-adapter=swiftshader', '--enable-features=Vulkan', '--ignore-gpu-blocklist', `--window-size=${W},${H}`] });
const page = await browser.newPage(); await page.setViewport({ width: W, height: H, deviceScaleFactor: DPR, hasTouch: PHONE, isMobile: PHONE });
const log = []; page.on('console', (m) => { if (m.type() === 'error' || /^warn/.test(m.type())) log.push(`[${m.type()}] ${m.text().slice(0, 500)}`); }); page.on('pageerror', (e) => log.push('[pageerror] ' + String(e?.stack || e).slice(0, 700)));
page.on('response', (r) => { if (r.status() >= 400) log.push(`[${r.status()}] ${r.url().slice(0, 160)}`); });
// a stand-in for Claude that keeps what it was asked, answers from a list, and can be made to wait
await page.evaluateOnNewDocument(() => {
  try { if (!sessionStorage.getItem('__kept')) { localStorage.clear(); sessionStorage.setItem('__kept', '1'); } } catch { /* no storage */ }
  if (new URLSearchParams(location.search).has('noclaude')) return;
  window.__asked = []; window.__replies = []; window.__gate = null; window.__open = () => {};
  window.__sample = Object.assign(async (messages, opts) => {
    const rec = { messages: JSON.parse(JSON.stringify(messages)), keys: Object.keys(opts || {}).sort(), aborted: false }; window.__asked.push(rec);
    if (opts && opts.signal) opts.signal.addEventListener('abort', () => { rec.aborted = true; });
    if (window.__gate) await window.__gate; if (rec.aborted) throw { code: 'cancelled' };
    const r = window.__replies.shift(); if (r && r.fail) throw r.fail; return { text: r == null ? '' : r, truncated: false };
  }, { limits: async () => ({ tools: false, images: false }), json: async () => ({ ops: [], say: 'ok' }) });
});
const Q = process.env.Q || '', live = () => page.waitForFunction('document.body.classList.contains("live") || document.getElementById("boot")?.classList.contains("failed")', { timeout: 200000 });
let pass = 0, fail = 0; const ok = (name, cond, detail = '') => { if (cond) { pass++; console.log('  ok  ', name, detail); } else { fail++; console.log('  FAIL', name, detail); } };
const ev = (fn, ...a) => page.evaluate(fn, ...a), wait = (ms) => new Promise((r) => setTimeout(r, ms));
const frame = (s = 0.05) => ev(async (s) => { const E = window.__arcadia; E.simulate(s); await E.capture(); }, s);
const shot = async (name) => { await ev(async () => { const E = window.__arcadia; const url = await E.capture(); let im = document.getElementById('__frame'); if (!im) { im = document.createElement('img'); im.id = '__frame'; im.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;z-index:0'; E.canvas.after(im); } im.src = url; await im.decode(); E.canvas.style.visibility = 'hidden'; }); await page.screenshot({ path: path.join(OUT, name) }); await ev(() => { document.getElementById('__frame')?.remove(); window.__arcadia.canvas.style.visibility = ''; }); };
const hud = () => ev(() => { const $ = (id) => document.getElementById(id), say = $('hudSay'), f = $('hudTalk'), i = $('hudTalkIn'), box = (el) => { const r = el.getBoundingClientRect(); return [Math.round(r.left), Math.round(r.top), Math.round(r.right), Math.round(r.bottom)]; };
  return { say: say.hidden ? null : say.textContent, talk: !f.hidden, placeholder: i.placeholder, note: $('hudTalkNote').textContent, readOnly: i.readOnly, off: $('hudTalkGo').disabled, active: document.activeElement?.id || null, value: i.value, sayBox: say.hidden ? null : box(say), talkBox: f.hidden ? null : box(f), mode: window.__studio.scene.mode, h: innerHeight }; });
const game = () => ev((mira) => { const G = window.__studio.scene.game; if (!G) return null; const p = G.at(G.player), T = G.things.get(mira), q = T ? G.at(T) : null; return { pos: p.map((v) => +v.toFixed(3)), far: q ? +Math.hypot(q[0] - p[0], q[2] - p[2]).toFixed(2) : null, talks: G.events.filter((e) => e.type === 'talk').length, wanted: G.events.filter((e) => e.type === 'answer-wanted').length, asking: !!G.asking, asks: G.asks, status: G.status }; }, MIRA.id);
const MIRA = { id: null };
const walk = async (dir, s = 1.6) => { await ev((d) => { window.__arcadia.input.auto = d; }, dir); await frame(s); await ev(() => { window.__arcadia.input.auto = null; }); await frame(); };
const PERSONA = 'A weaver who keeps the well. Cheerful. Knows the well is by the old tree, north of here.';
// a small world: the meadow, its wayfarer, and one person standing just ahead of them
const build = (persona) => ev(async (persona) => { const st = window.__studio; st.startFrom('meadow'); await new Promise((r) => setTimeout(r, 700)); const me = st.store.list().find((e) => e.c?.player);
  const yaw = (me.rot[1] || 0) * Math.PI / 180, x = me.pos[0] + Math.sin(yaw) * 1.7, z = me.pos[2] + Math.cos(yaw) * 1.7;
  st.store.apply([{ op: 'add', entity: { kind: 'figure:villager', pos: [x, 0, z], rot: [0, me.rot[1] + 180, 0], name: 'Mira', p: { role: 'weaver', hue: 3 }, c: { talk: { says: 'Good day to you.', reach: 2.6, ...(persona ? { persona } : {}) } } } },
    { op: 'set', id: 'world', path: 'settings.game.title', value: 'The well' }]);
  return { me: me.id, mira: st.store.list().find((e) => e.name === 'Mira').id }; }, persona);
const play = async (on) => { await ev(async (on) => { const st = window.__studio; st.setPlay(on); for (let i = 0; i < 300 && (st.scene.mode === 'play') !== on; i++) await new Promise((r) => setTimeout(r, 100)); }, on); await frame(); await frame(); };
const key = async (k) => { await page.keyboard.press(k); await frame(); };

await page.goto(`http://127.0.0.1:${PORT}/${PAGE}?still&q=low&welcome=0${Q}`); await live(); await wait(500);
await page.waitForFunction('window.__studio && window.__studio.chat && window.__studio.chat.ready === true', { timeout: 30000 }).catch(() => {});
ok('the page has reached its Claude (a stand-in here)', await ev(() => window.__studio.chat.ready === true && typeof window.__studio.chat.voice === 'function'));
const ids = await build(PERSONA); MIRA.id = ids.mira;

// ---- the inspector: Talks has a persona to write
const insp = await ev(async (id) => { const st = window.__studio; st.scene.select(id); await new Promise((r) => setTimeout(r, 200)); const box = document.getElementById('insp'), labels = [...box.querySelectorAll('label')].map((l) => l.textContent.trim()), areas = [...box.querySelectorAll('textarea')].map((a) => a.value); st.scene.select(null); return { has: labels.some((t) => /^Persona/i.test(t)), shown: areas.some((v) => v.startsWith('A weaver who keeps the well')), labels: labels.filter((t) => /persona|says|reach/i.test(t)) }; }, ids.mira);
ok('the inspector shows a Persona for someone who talks, with what was written', insp.has && insp.shown, JSON.stringify(insp));

// ---- play: their line first, then a field to answer in
await play(true); let h = await hud(), g = await game();
ok('in play, before anyone is spoken to, there is no field', h.mode === 'play' && h.talk === false && h.say === null, JSON.stringify(h));
if (PHONE) { await page.tap('#bStrike'); await frame(); } else await key('Space');
h = await hud(); g = await game();
ok('spoken to, Mira says her line and a field appears to answer her in', h.say === 'Good day to you.' && h.talk === true && h.placeholder === 'Answer Mira' && h.note === 'Claude writes the reply' && !h.readOnly && !h.off && g.talks === 1, JSON.stringify([h, g]));
ok('the field sits under the goal line and her words under the field, both in the upper part of the screen', h.talkBox && h.sayBox && h.sayBox[1] >= h.talkBox[3] - 2 && h.sayBox[3] < h.h * 0.62 && h.talkBox[0] >= 0 && h.talkBox[2] <= (PHONE ? 390 : 1280), JSON.stringify([h.talkBox, h.sayBox, h.h]));
await shot('01_line.png');
// the button again beside her: the cursor goes to the field, and she does not say it again
if (PHONE) { await page.tap('#bStrike'); await frame(); } else await key('Space');
h = await hud(); g = await game();
ok('the button pressed again puts the cursor in the field; she does not repeat herself', h.active === 'hudTalkIn' && g.talks === 1 && g.wanted === 1, JSON.stringify([h.active, g]));
// typing is typing: the letters go into the field and nowhere else
const before = g.pos; await page.keyboard.type('www jjj Where is the well?'); await frame(0.6); h = await hud(); g = await game();
ok('what is typed goes into the field and moves nobody', h.value === 'www jjj Where is the well?' && Math.hypot(g.pos[0] - before[0], g.pos[2] - before[2]) < 0.02 && g.talks === 1, JSON.stringify([h.value, before, g.pos]));
await ev(() => { document.getElementById('hudTalkIn').value = 'Where is the well?'; window.__gate = new Promise((r) => { window.__open = r; }); window.__replies.push('*smiles* Mira: "By the old tree, **north** of here."'); });
if (PHONE) await page.tap('#hudTalkGo'); else await page.keyboard.press('Enter'); await frame(); h = await hud(); g = await game();
ok('sent, the field empties and waits while she thinks', g.asking === true && h.say === '\u2026' && h.value === '' && h.readOnly === true && h.off === true && h.note === 'Mira is thinking\u2026', JSON.stringify([h, g]));
await shot('02_thinking.png');
await ev(() => window.__open()); await wait(150); await frame(); h = await hud(); g = await game();
ok('what comes back is said as speech, without the stage direction, the label or the marks', h.say === 'By the old tree, north of here.' && g.asking === false && g.asks === 1 && !h.readOnly && !h.off && h.note === 'Claude writes the reply', JSON.stringify([h, g]));
await shot('03_answer.png');
// the field in each of the HUD's looks (pictures to be looked at; nothing is asserted but that it stays on the page)
const looks = await ev(() => [...document.querySelectorAll('#hudLook option')].map((o) => o.value));
for (const look of looks) { await ev((l) => { const s = document.getElementById('hudLook'); s.value = l; s.dispatchEvent(new Event('change', { bubbles: true })); }, look); await frame(); await shot(`look_${look}.png`); }
const fits = await ev(() => { const r = document.getElementById('hudTalk').getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth + 0.5 && r.width > 200; });
ok(`the field keeps its place in every look of the HUD (${looks.length} of them)`, looks.length >= 4 && fits, JSON.stringify(looks));
await ev((l) => { const s = document.getElementById('hudLook'); s.value = l; s.dispatchEvent(new Event('change', { bubbles: true })); }, looks[0]); await frame();
const asked = await ev(() => window.__asked.map((a) => ({ roles: a.messages.map((m) => m.role), first: a.messages[0].content, last: a.messages[a.messages.length - 1].content, keys: a.keys })));
ok('Claude was asked once, with who she is, the game, and the player\u2019s words as words; no tools were offered', asked.length === 1 && asked[0].roles.join() === 'user' && asked[0].first.includes('The character: Mira, weaver.') && asked[0].first.includes('Who they are: ' + PERSONA) && asked[0].first.includes('The game: "The well".') && asked[0].last.endsWith('The player says: "Where is the well?"') && !asked[0].keys.includes('tools') && asked[0].keys.includes('signal'), JSON.stringify(asked[0] && [asked[0].roles, asked[0].keys, asked[0].first.slice(-260)]));
// a second question carries the first with it
await ev(() => { window.__gate = null; window.__replies.push('A short walk, no more.'); });
if (PHONE) { await page.tap('#hudTalkIn'); await wait(80); } else if ((await hud()).active !== 'hudTalkIn') await page.focus('#hudTalkIn');
await page.keyboard.type('How far?'); if (PHONE) await page.tap('#hudTalkGo'); else await page.keyboard.press('Enter'); await wait(150); await frame(); h = await hud();
const second = await ev(() => { const a = window.__asked[1]; return a ? { roles: a.messages.map((m) => m.role), mid: a.messages[1] && a.messages[1].content, last: a.messages[a.messages.length - 1].content } : null; });
ok('asked again, what the two have said goes with it, and she answers', h.say === 'A short walk, no more.' && second && second.roles.join() === 'user,assistant,user' && second.mid === 'By the old tree, north of here.' && second.last === 'The player says: "How far?"', JSON.stringify([h.say, second]));
// Escape leaves the field and not the game; walking off ends the talk
if (!PHONE) { await page.focus('#hudTalkIn'); await page.keyboard.press('Escape'); await frame(); h = await hud(); ok('Escape in the field leaves the field, and play goes on', h.active !== 'hudTalkIn' && h.mode === 'play' && h.talk === true, JSON.stringify([h.active, h.mode, h.talk])); }
else { await ev(() => document.getElementById('hudTalkIn').blur()); ok('the field can be left and play goes on', (await hud()).mode === 'play'); }
let away = null; for (const d of [[0, -1], [0, 1], [1, 0], [-1, 0]]) { await walk(d); g = await game(); if (g.far > 5.2) { away = d; break; } await walk([-d[0], -d[1]]); }
h = await hud(); g = await game();
ok('walking off ends the talk: the field goes', !!away && h.talk === false && g.far > 5.2, JSON.stringify([away, h.talk, g.far]));
if (away) await walk([-away[0], -away[1]]); h = await hud(); g = await game();
ok('coming back does not reopen it until she is spoken to again', g.far < 4.4 && h.talk === false, JSON.stringify([g.far, h.talk]));

// ---- stopping play while she thinks calls the asking off, and nothing is said afterwards
if (PHONE) { await page.tap('#bStrike'); await frame(); } else await key('Space');
h = await hud(); const near = h.talk === true;
await ev(() => { window.__gate = new Promise((r) => { window.__open = r; }); window.__replies.push('Too late to matter.'); window.__studio.scene.game.ask('Are you there?'); }); await frame(); g = await game();
await play(false); await ev(() => window.__open()); await wait(150); await frame(); h = await hud();
const called = await ev(() => window.__asked[window.__asked.length - 1].aborted);
ok('stopping play while she thinks calls it off: nothing is said, the field is gone', near && g.asking === true && called === true && h.mode === 'edit' && h.talk === false && h.say === null, JSON.stringify([near, g, called, h.mode, h.talk, h.say]));

// ---- when Claude fails, she says her own line; when it has nothing fit to say, the same
await ev(() => { window.__gate = null; window.__replies.length = 0; }); await play(true);
if (PHONE) { await page.tap('#bStrike'); await frame(); } else await key('Space');
await ev(() => { window.__replies.push({ fail: { code: 'refused' } }); window.__studio.scene.game.ask('Tell me a secret.'); }); await wait(150); await frame(); h = await hud(); g = await game();
ok('when Claude will not or cannot answer, she says her own line and the turn is not counted', h.say === 'Good day to you.' && g.asking === false && g.asks === 0 && h.talk === true, JSON.stringify([h.say, g]));
await ev(() => { window.__replies.push('```\n```'); window.__studio.scene.game.ask('Hm?'); }); await wait(150); await frame(); h = await hud();
ok('and the same when what comes back is nothing fit to say', h.say === 'Good day to you.', JSON.stringify(h.say));
await play(false);

// ---- the gatekeeper (if this build has it): speaking is not enough, the right answer takes the gate away, and the game can be won
if (await ev(async () => (await import('./games/index.js')).TEMPLATES.some((t) => t.id === 'keeper'))) {
  const walkTo = (name, stop = 2.0, seconds = 14) => ev(async (name, stop, seconds) => { const E = window.__arcadia, G = window.__studio.scene.game, T = [...G.things.values()].find((t) => t.e.name === name); E.blind = true;
    for (let n = 0; n < seconds * 60 && G.status === 'playing'; n++) { const p = G.at(G.player), q = G.at(T), wx = q[0] - p[0], wz = q[2] - p[2], d = Math.hypot(wx, wz); if (d < stop) break; const c = Math.cos(E.cam.yaw), sn = Math.sin(E.cam.yaw); E.input.auto = [(wx * c - wz * sn) / d, (-wx * sn - wz * c) / d]; E.simulate(1 / 60); }
    E.input.auto = null; E.blind = false; E.simulate(0.05); const p = G.at(G.player), q = G.at(T); return +Math.hypot(q[0] - p[0], q[2] - p[2]).toFixed(2); }, name, stop, seconds);
  const gate = () => ev(() => { const st = window.__studio, G = st.scene.game, T = [...G.things.values()].find((t) => t.e.name === 'Gate'), n = st.scene.nodes.get(T.id); return { gone: T.gone === true, hidden: !!(n.ent && n.ent.hidden), z: +G.at(G.player)[2].toFixed(2), status: G.status, quest: G.hud().quest, a: G.hud().buttons.a }; });
  await ev(async () => { window.__gate = null; window.__replies.length = 0; window.__asked.length = 0; window.__studio.startFrom('keeper'); await new Promise((r) => setTimeout(r, 900)); }); await play(true);
  let far = await walkTo('Keeper', 2.2); if (PHONE) { await page.tap('#bStrike'); await frame(); } else await key('Space'); h = await hud(); let gt = await gate();
  ok('the keeper asks his riddle; the gate stands, the quest moves on to answering him, and the button reads Answer', far < 2.6 && /What am I\?$/.test(h.say || '') && h.talk === true && h.placeholder === 'Answer Keeper' && !gt.gone && !gt.hidden && gt.quest && gt.quest.n === 2 && gt.a === 'Answer', JSON.stringify([far, h.say && h.say.slice(-30), h.talk, gt]));
  await shot('05_keeper_riddle.png');
  await ev(() => { window.__replies.push('The wind has no bed, traveller. Think again.'); window.__studio.scene.game.ask('Is it the wind?'); }); await wait(150); await frame(); h = await hud(); gt = await gate();
  ok('a wrong answer gets an answer, and the gate still stands', h.say === 'The wind has no bed, traveller. Think again.' && !gt.gone, JSON.stringify([h.say, gt.gone]));
  const sheet = await ev(() => window.__asked[0].messages[0].content);
  ok('Claude was told what the keeper can do and what earns it', sheet.includes('One thing they can do for the player, once only: take away, or open, the Gate.') && sheet.includes('a river') && sheet.includes('[[done]]'), sheet.slice(-420));
  await ev(() => { window.__replies.push('*nods slowly* A river. Pass, and mind the step. [[done]]'); });
  if (PHONE) { await page.tap('#hudTalkIn'); await wait(80); } else await page.focus('#hudTalkIn'); await page.keyboard.type('A river.'); if (PHONE) await page.tap('#hudTalkGo'); else await page.keyboard.press('Enter'); await wait(150); await frame(); h = await hud(); gt = await gate();
  ok('the right answer: he says so, the mark is not shown, and the gate is gone', h.say === 'A river. Pass, and mind the step.' && gt.gone && gt.hidden, JSON.stringify([h.say, gt]));
  await ev(() => document.getElementById('hudTalkIn').blur()); await frame(); await shot('06_keeper_open.png');
  await walkTo('Shrine', 1.2, 20); await frame(0.3); gt = await gate(); const end = await ev(() => ({ shown: !document.getElementById('hudEnd').hidden, title: document.querySelector('#hudEnd h3').textContent }));
  ok('and through the gate to the shrine the game is won', gt.status === 'won' && gt.z < -3 && end.shown && end.title === 'You win', JSON.stringify([gt, end]));
  await play(false); await ev(() => { window.__replies.length = 0; });
}

// ---- someone with no persona only says their line; and a page with no Claude offers no field at all
MIRA.id = (await build('')).mira; await play(true); if (PHONE) { await page.tap('#bStrike'); await frame(); } else await key('Space'); h = await hud();
ok('someone with no persona says their line and there is no field', h.say === 'Good day to you.' && h.talk === false, JSON.stringify([h.say, h.talk]));
if (PHONE) { await page.tap('#bStrike'); await frame(); } else await key('Space'); g = await game(); ok('pressed again, they say it again, as they always have', g.talks === 2, JSON.stringify(g));
await play(false);
await page.goto(`http://127.0.0.1:${PORT}/${PAGE}?still&q=low&welcome=0&noclaude${Q}`); await live(); await wait(1500);
MIRA.id = (await build(PERSONA)).mira; await play(true); if (PHONE) { await page.tap('#bStrike'); await frame(); } else await key('Space'); h = await hud();
ok('with no Claude on the page, a person with a persona still says their line, and no field is offered', await ev(() => window.__studio.chat.ready !== true) && h.say === 'Good day to you.' && h.talk === false, JSON.stringify([h.say, h.talk]));
await shot('04_no_claude.png');

console.log(`${pass} passed, ${fail} failed`); console.log(log.length ? [...new Set(log)].join('\n') : 'no errors or warnings logged');
await browser.close(); srv.close(); process.exit(fail ? 1 : 0);

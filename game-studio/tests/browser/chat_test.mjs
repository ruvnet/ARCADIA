// Chat regression: the studio's chat driven by a stand-in for Claude that behaves like the documented `sample` capability
// (input must start and end on a user turn, options must be a plain object, tools are page functions it calls, errors are {code}).
// The stand-in follows a script per request; what is tested is the page's side: prompts, tools, undo, checks and failures.
//   node chat_test.mjs <outDir> [phone]
import puppeteer from 'puppeteer-core';
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
const ROOT = process.env.ROOT || decodeURIComponent(new URL('../..', import.meta.url).pathname).replace(/\/$/, ''), PORT = 9900 + Math.floor(Math.random() * 90), OUT = process.argv[2] || '/tmp/arcadia-chat', PHONE = process.argv[3] === 'phone';
const TYPES = { '.html': 'text/html', '.css': 'text/css', '.svg': 'image/svg+xml', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.jpg': 'image/jpeg', '.png': 'image/png', '.wasm': 'application/wasm' };
const srv = http.createServer((req, res) => { const p = path.normalize(path.join(ROOT, decodeURIComponent(req.url.split('?')[0]))); if (!p.startsWith(ROOT) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(404); res.end('nf'); return; } res.writeHead(200, { 'Content-Type': TYPES[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); fs.createReadStream(p).pipe(res); }).listen(PORT, '127.0.0.1');
fs.mkdirSync(OUT, { recursive: true });
const [W, H, DPR] = PHONE ? [390, 844, 2] : [1280, 800, 1];
const browser = await puppeteer.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', headless: true, protocolTimeout: 900000, args: ['--no-sandbox', '--enable-unsafe-webgpu', '--use-webgpu-adapter=swiftshader', '--enable-features=Vulkan', '--ignore-gpu-blocklist', `--window-size=${W},${H}`] });
const page = await browser.newPage(); await page.setViewport({ width: W, height: H, deviceScaleFactor: DPR, hasTouch: PHONE, isMobile: PHONE });
const log = []; page.on('console', (m) => { if (m.type() === 'error' || /^warn/.test(m.type())) log.push(`[${m.type()}] ${m.text().slice(0, 500)}`); }); page.on('pageerror', (e) => log.push('[pageerror] ' + String(e?.stack || e).slice(0, 700)));
await page.evaluateOnNewDocument(() => {
  try { localStorage.clear(); } catch {}
  // the stand-in: strict about its arguments the way the real capability is, so a malformed call fails here as it would there
  const T = window.__t = { calls: [], script: [], limits: { maxPromptBytes: 262144, tools: { maxCount: 16 } }, bad: [] };
  const check = (input, opts, json) => {
    const bad = (m) => { T.bad.push(m); throw { code: 'invalid_request', message: m }; };
    if (typeof input === 'string') { if (!input) bad('empty input'); }
    else { if (!Array.isArray(input) || !input.length) bad('input is not turns'); if (input[0].role !== 'user' || input[input.length - 1].role !== 'user') bad('turns must start and end on user'); for (const m of input) if (!['user', 'assistant'].includes(m.role) || typeof m.content !== 'string' || !m.content) bad('bad turn'); }
    if (opts != null && Object.getPrototypeOf(opts) !== Object.prototype) bad('options not a plain object');
    if (opts?.signal && !(opts.signal instanceof AbortSignal)) bad('signal is not an AbortSignal');
    if (opts?.tools) { if (!T.limits.tools) throw { code: 'tools_unavailable', message: 'no tools here' }; if (opts.cache !== undefined && opts.cache !== false) bad('cache with tools'); for (const t of opts.tools) { if (!/^[A-Za-z0-9_-]{1,128}$/.test(t.name) || !t.description || t.description.length > 1024 || typeof t.execute !== 'function' || JSON.stringify(t.inputSchema || {}).length > 4096) bad('bad tool ' + t.name); } }
    if (opts?.images) { if (!T.limits.images) throw { code: 'images_unavailable', message: 'no images' }; for (const b of [].concat(opts.images)) if (!(b instanceof Blob)) bad('image is not a Blob'); }
    const bytes = new TextEncoder().encode(typeof input === 'string' ? input : input.map((m) => m.content).join('')).length; if (bytes > 262144) throw { code: 'prompt_too_large', message: 'too large' };
    T.calls.push({ json, turns: typeof input === 'string' ? 1 : input.length, bytes, first: (typeof input === 'string' ? input : input[0].content).slice(0, 60), last: typeof input === 'string' ? input : input[input.length - 1].content, opts: Object.keys(opts || {}).sort(), images: opts?.images ? [].concat(opts.images).map((b) => [b.type, b.size]) : null, tools: (opts?.tools || []).map((t) => t.name) });
  };
  // a tool call as the host makes it: the result is JSON-encoded (at most 32 KB) and a throw becomes "Error: ..."
  const call = async (opts, name, input) => { const t = opts.tools.find((x) => x.name === name), ctl = new AbortController(); try { const r = await t.execute(input, { signal: opts.signal || ctl.signal }); const s = JSON.stringify(r); if (s.length > 32768) { T.bad.push(`${name} returned ${s.length} bytes`); } return JSON.parse(s); } catch (e) { return 'Error: ' + (e?.message || e); } };
  const run = async (input, opts, json) => {
    await new Promise((r) => setTimeout(r, 0)); check(input, opts, json);
    const step = T.script.shift(); if (!step) throw { code: 'upstream_error', message: 'no script' };
    const say = (text) => { if (opts?.signal?.aborted) return; opts?.onText?.({ text, delta: text }); };
    const out = await step({ call: (n, i) => call(opts, n, i), say, opts, input, aborted: () => new Promise((res) => opts.signal.addEventListener('abort', res, { once: true })) });
    if (opts?.signal?.aborted) throw { code: 'cancelled', message: 'stopped' };
    return out;
  };
  window.__sample = Object.assign(async (input, opts) => { const text = await run(input, opts, false); return { text, truncated: false, modelTierApplied: 'default' }; },
    { json: async (input, opts) => run(input, opts, true), limits: async () => JSON.parse(JSON.stringify(T.limits)) });
});
await page.goto(`http://127.0.0.1:${PORT}/studio.html?still${process.env.Q || ""}`);
await page.waitForFunction('document.body.classList.contains("live") || document.getElementById("boot")?.classList.contains("failed")', { timeout: 150000 }).catch(async (e) => { console.log('never went live:', log.join('\n') || '(nothing logged)', '| boot says:', await page.evaluate(() => document.getElementById('boot')?.textContent?.slice(0, 300))); await browser.close(); srv.close(); process.exit(2); });
let pass = 0, fail = 0; const ok = (name, cond, detail = '') => { if (cond) { pass++; console.log('  ok  ', name, detail); } else { fail++; console.log('  FAIL', name, detail); } };
const ev = (fn, ...a) => page.evaluate(fn, ...a);
const shot = async (name) => { await ev(async () => { const E = window.__arcadia; await E.capture(); const url = await E.capture(); let im = document.getElementById('__frame'); if (!im) { im = document.createElement('img'); im.id = '__frame'; im.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;z-index:0'; E.canvas.after(im); } im.src = url; await im.decode(); E.canvas.style.visibility = 'hidden'; }); await page.screenshot({ path: path.join(OUT, name + '.png') }); await ev(() => { document.getElementById('__frame')?.remove(); window.__arcadia.canvas.style.visibility = ''; }); };
const st = () => ev(() => ({ undo: window.__studio.store.undoStack.length, n: window.__studio.store.doc.order.length, busy: window.__studio.chat.busy, ready: window.__studio.chat.ready, notes: [...document.querySelectorAll('#chatLog > div')].map((d) => d.className + ': ' + d.textContent) }));
const send = async (text) => { await ev((t) => { const i = document.getElementById('chatIn'); i.value = t; document.getElementById('chatForm').requestSubmit(); }, text); };
const idle = () => page.waitForFunction('!window.__studio.chat.busy', { timeout: 120000 });
const doc = () => ev(() => JSON.stringify(window.__studio.store.doc));

if (PHONE) await page.tap('#dock [data-panel="pChat"]');
await page.waitForFunction('window.__studio.chat.ready', { timeout: 20000 });
const s0 = await st(), start = await doc();
ok('chat is on when Claude answers', s0.ready && !(await ev(() => document.getElementById('chatIn').disabled)));
ok('the picture box stays hidden where pictures cannot be sent', await ev(() => document.querySelector('#chatForm .pic').hidden));

// ---- 1. a request Claude answers with tools: look, search, build a stack, check it, say so
await ev(() => { window.__t.script.push(async ({ call, say }) => {
  const R = window.__t.r1 = {};
  R.look = await call('look', {}); R.find = await call('look', { find: 'cone' }); R.cat = await call('catalog', { find: 'crate box' }); R.all = await call('catalog', {});
  R.badKind = await call('apply', { ops: [{ op: 'add', entity: { kind: 'asset:unicorn', pos: [0, 0, 0] } }] });
  R.badOp = await call('apply', { ops: [{ op: 'explode', id: 'e1' }] });
  say('Stacking three crates.');
  const crate = R.cat.find((k) => k.kind === 'asset:crate'), h = crate.size[1];
  R.add = await call('apply', { label: 'Stack three crates', ops: [0, 1, 2].map((i) => ({ op: 'add', entity: { kind: 'asset:crate', name: 'Stack crate ' + (i + 1), pos: [6, i * (h + 0.002), 4] } })) });
  R.check = await call('check', {}); R.beh = await call('behaviours', {}); R.behOf = await call('behaviours', { about: ['pickup', 'hazard'] }); R.behNone = await call('behaviours', { about: ['nothing of the kind'] });
  R.game = await call('apply', { label: 'Make it a game', ops: [{ op: 'add', entity: { kind: 'item:coin', pos: [5, 0, 5] } }, { op: 'set', id: 'world', path: 'settings.game.goal', value: 'collect' }, { op: 'set', id: 'e10', path: 'c.health', value: { hp: 2 } }, { op: 'set', id: 'e10', path: 'c.health.points', value: 3 }] });
  R.badBeh = await call('apply', { ops: [{ op: 'set', id: 'e10', path: 'c.flies', value: {} }] }); R.check2 = await call('check', {});
  return 'Stacking three crates.\n\nI stacked three crates beside the slab\u2019s edge and checked that they stand.';
}); });
await send('Stack three crates near the cones'); await idle();
const r1 = await ev(() => window.__t.r1), s1 = await st(), c1 = await ev(() => window.__t.calls[0]);
ok('the request goes out as turns that start with the rules and end on the request', c1.turns === 2 && c1.first.startsWith('You are the building assistant') && /Request: Stack three crates near the cones$/.test(c1.last), `${c1.turns} turns, ${c1.bytes} bytes`);
ok('with the twelve tools, uncached, stoppable, streamed', c1.tools.join() === 'look,catalog,apply,check,build,behaviours,models,picture,characters,maths,blocks,materials' && c1.opts.join() === 'cache,onText,signal,tools', c1.tools.join() + ' | ' + c1.opts.join());
ok('look returns the world a line a thing', r1.look.things > 60 && r1.look.shown === r1.look.things && r1.look.lines.split('\n').length === r1.look.things && r1.look.settings.hour != null);
ok('look can be narrowed', r1.find.matched > 0 && r1.find.matched < 20 && r1.find.lines.split('\n').every((l) => /cone/i.test(l)), r1.find.matched + ' cones');
ok('the catalog is searchable and gives sizes', Array.isArray(r1.cat) && r1.cat.some((k) => k.kind === 'asset:crate' && k.size.length === 3 && k.mass_kg > 0) && r1.cat.some((k) => k.kind === 'shape:box' && k.p), r1.cat.map((k) => k.kind).join(' '));
const KINDS = await ev(() => Object.keys(window.__studio.cat.kinds).length);
ok('the whole catalog lists briefly', r1.all.length > 200 && ['hamlet:house', 'set:alley', 'figure:wanderer'].every((want) => r1.all.some((k) => k.kind === want)) && r1.all.length >= 300 && r1.all.length <= KINDS && r1.all.length > KINDS - 20 && JSON.stringify(r1.all).length < 32000, `${r1.all.length} of ${KINDS} kinds, ${JSON.stringify(r1.all).length} bytes`);
ok('a kind that does not exist is refused with a reason Claude can act on', typeof r1.badKind === 'string' && /unknown kind|asset:unicorn/.test(r1.badKind), r1.badKind);
ok('so is a command that does not exist', typeof r1.badOp === 'string' && /explode/.test(r1.badOp), r1.badOp);
ok('apply adds the things and returns their ids', r1.add.ok && r1.add.added.length === 3 && s1.n > 80 && Math.abs(r1.add.things - s1.n) <= 1, JSON.stringify(r1.add));
ok('check simulates and reports', typeof r1.check.stands === 'boolean' && r1.check.loose_things > 60, JSON.stringify(r1.check).slice(0, 300));
ok('behaviours are listed a line each with the names of their settings, and the game settings with them: short enough to be read at a glance', Array.isArray(r1.beh.behaviours.pickup.settings) && r1.beh.behaviours.pickup.settings.includes('give') && /^Hurts/.test(r1.beh.behaviours.hazard.does) && r1.beh.behaviours.surf.does.length <= 200 && r1.beh.behaviours.walk.only_for === 'figure:*' && r1.beh.world_settings['settings.game.goal'].includes('collect') && r1.beh.goals.clear && /about/.test(r1.beh.more) && JSON.stringify(r1.beh).length < 17000, JSON.stringify(r1.beh).length + ' bytes');      // (in full it had passed 32,000 at alpha 19.1, with forty-four behaviours: since then the whole note of one is asked for by name)
ok('asked about by name, a behaviour is given in full: its whole note and what each setting accepts; and a name that is none is said to be none, with those there are', Object.keys(r1.behOf.behaviours).join() === 'pickup,hazard' && /^score\|health\|time(\|nothing)?$/.test(r1.behOf.behaviours.pickup.settings.give) && r1.behOf.behaviours.hazard.does.length >= r1.beh.behaviours.hazard.does.length && typeof r1.behNone === 'string' && /no behaviour called "nothing of the kind".*pickup/.test(r1.behNone), String(r1.behNone).slice(0, 90));
ok('a game is made through the same commands: a coin with its behaviours, a goal, health on a thing', r1.game.ok && r1.game.added.length === 1 && (await ev(() => { const d = window.__studio.store.doc; return d.settings.game.goal === 'collect' && d.entities.e10.c.health.hp === 2 && d.entities.e10.c.health.points === 3 && !!d.entities[d.order[d.order.length - 1]].c.pickup; })));
ok('a behaviour that does not exist is refused by name', typeof r1.badBeh === 'string' && /no behaviour called "flies"/.test(r1.badBeh), r1.badBeh);
ok('check also plays the first seconds and says who the player is', r1.check.play.player.startsWith('e9') && r1.check.play.after_4_s_untouched === 'playing' && r1.check2.play.goal === 'collect' && r1.check2.play.score_needed === 4, JSON.stringify(r1.check2.play));
ok('refused commands changed nothing: two undo steps for the two changes', s1.undo === s0.undo + 2);
ok('the answer is shown, with what was changed and the result of the page\u2019s own check', s1.notes.some((n) => n.startsWith('say: Stacking three crates.')) && s1.notes.some((n) => /2 changes made/.test(n)) && s1.notes.some((n) => /Checked by simulation/.test(n)), s1.notes.slice(-3).join(' | '));
await shot('01_chat_stack');
await ev(() => [...document.querySelectorAll('#chatLog button')].find((b) => b.textContent === 'Undo them').click());
ok('"Undo them" takes Claude\u2019s work back', (await doc()) === start && (await st()).notes.some((n) => /2 changes undone/.test(n)));

// ---- 2. a build that will not stand: the page's own check says so and offers a fix
await ev(() => { window.__t.script.push(async ({ call }) => { await call('apply', { label: 'Float a crate', ops: [{ op: 'add', entity: { kind: 'asset:crate', name: 'Floating crate', pos: [6, 3, 4] } }] }); return 'I put a crate there.'; }); });
await send('Put a crate in the air'); await idle();
const s2 = await st();
ok('a thing that falls is caught by the page\u2019s check, whatever Claude said', s2.notes.some((n) => /note bad: Checked by simulation: 1 thing would not stay put \(Floating crate\)/.test(n)), s2.notes.slice(-2).join(' | '));
await ev(() => { window.__t.script.push(async ({ call, input }) => { window.__t.fixAsk = input[input.length - 1].content; const w = await call('look', { find: 'Floating' }); const id = w.lines.split(' ')[0]; await call('apply', { label: 'Rest the crate', ops: [{ op: 'set', id, path: 'pos', value: [6, 0, 4] }] }); return 'It now rests on the ground.'; }); });
await ev(() => [...document.querySelectorAll('#chatLog button')].find((b) => b.textContent === 'Ask Claude to fix').click()); await idle();
const s3 = await st(), c3 = await ev(() => window.__t.calls[2]);
ok('"Ask Claude to fix" sends what moved, with the earlier talk', /moved [\d.]+ m/.test(await ev(() => window.__t.fixAsk)) && c3.turns === 6, c3.turns + ' turns');
ok('and the fix is checked again', /note: Checked by simulation: all 75 loose things stay/.test(s3.notes[s3.notes.length - 1]), s3.notes[s3.notes.length - 1]);

// ---- 3. locked things and the lock itself are the person's
await ev(() => { const S = window.__studio; S.store.apply([{ op: 'set', id: 'e4', path: 'locked', value: true }], { label: 'Lock' }); window.__t.script.push(async ({ call }) => { const R = window.__t.r3 = {}; R.move = await call('apply', { ops: [{ op: 'set', id: 'e4', path: 'pos', value: [0, 0, 0] }] }); R.del = await call('apply', { ops: [{ op: 'remove', id: 'e4' }] }); R.unlock = await call('apply', { ops: [{ op: 'set', id: 'e4', path: 'locked', value: false }] }); return 'That container is locked, so I left it.'; }); });
const u3 = (await st()).undo; await send('Move the red container to the middle'); await idle();
const r3 = await ev(() => window.__t.r3);
ok('Claude cannot move, remove or unlock a locked thing', [r3.move, r3.del, r3.unlock].every((r) => typeof r === 'string' && /lock/.test(r)) && (await st()).undo === u3, r3.move);

// ---- 4. stopping
await ev(() => { window.__t.script.push(async ({ call, say, aborted }) => { say('Working on it'); await call('apply', { label: 'First part', ops: [{ op: 'add', entity: { kind: 'shape:box', pos: [0, 0, 8] } }] }); await aborted(); return 'never shown'; }); });
await send('Build a long wall of boxes');
await page.waitForFunction('document.getElementById("chatSend").textContent === "Stop" && [...document.querySelectorAll("#chatLog .note")].some((n) => /Changed: First part/.test(n.textContent))', { timeout: 20000 });
await shot('02_chat_working');
await ev(() => document.getElementById('chatForm').requestSubmit()); await idle();
const s4 = await st();
ok('Stop ends the call; what was done stays, is counted, and can be undone', s4.notes.some((n) => n === 'note: Stopped.') && s4.notes.some((n) => /1 change made before it stopped/.test(n)) && await ev(() => document.getElementById('chatSend').textContent === 'Send'), s4.notes.slice(-3).join(' | '));

// ---- 5. failures, by code
const failWith = async (err, text) => { await ev((e) => { window.__t.script.push(async () => { throw e; }); }, err); await send(text); await idle(); return (await st()).notes; };
let n = await failWith({ code: 'rate_limited', message: 'x', reason: 'usage_limit' }, 'a');
ok('a usage limit is said plainly and chat stays on', /usage limit has been reached/.test(n[n.length - 1]) && (await st()).ready, n[n.length - 1]);
n = await failWith({ code: 'refused', message: 'x' }, 'b'); ok('a refusal clears the partial answer', /declined/.test(n[n.length - 1]) && !/say: Thinking/.test(n[n.length - 2]), n[n.length - 1]);
n = await failWith({ code: 'upstream_error', message: 'socket hang up', text: 'Half an answ' }, 'c'); ok('an interrupted answer keeps what had arrived', n[n.length - 2] === 'say: Half an answ' && /could not finish/.test(n[n.length - 1]), n.slice(-2).join(' | '));
ok('the page never retries by itself', (await ev(() => window.__t.script.length)) === 0 && (await ev(() => window.__t.calls.length)) === 8, String(await ev(() => window.__t.calls.length)));

// ---- 6. where the host cannot run page tools: one step, the answer is a plan
await ev(() => { delete window.__t.limits.tools; window.__t.limits.images = { maxCount: 4, maxInputBytes: 2e7, mediaTypes: ['image/jpeg'] }; window.__t.script.push(async ({ input }) => { window.__t.planPrompt = input[input.length - 1].content; return { say: 'I added a ball by the cones.', label: 'Add a ball', ops: [{ op: 'add', entity: { kind: 'shape:ball', name: 'Plan ball', pos: [2, 0, 2] } }] }; }); });
const u6 = (await st()).undo; await ev(() => { document.getElementById('chatPic').checked = true; }); await send('Add a ball by the cones'); await idle();
const s6 = await st(), c6 = await ev(() => window.__t.calls[window.__t.calls.length - 1]), pp = await ev(() => window.__t.planPrompt);
ok('without tools the world and catalog go in the prompt and the answer comes back as commands', c6.json && !c6.tools.length && /Catalog, one kind a line/.test(pp) && /asset:crate/.test(pp) && /figure:dockhand/.test(pp), `${c6.bytes} bytes`);
ok('the plan is applied as one undo step and said', s6.undo === u6 + 1 && s6.notes.some((x) => x === 'say: I added a ball by the cones.'), s6.notes.slice(-3).join(' | '));
ok('a ticked picture box sends one small JPEG of the view', c6.images && c6.images.length === 1 && c6.images[0][0] === 'image/jpeg' && c6.images[0][1] > 5000 && c6.images[0][1] < 600000, JSON.stringify(c6.images));
await ev(() => { window.__t.script.push(async () => ({ say: 'x', ops: [{ op: 'add', entity: { kind: 'asset:unicorn', pos: [0, 0, 0] } }] })); });
const u7 = (await st()).undo; await send('Add a unicorn'); await idle(); n = (await st()).notes;
ok('a plan that cannot be applied changes nothing and says why', (await st()).undo === u7 && /plan could not be applied, so nothing was changed/.test(n[n.length - 1]), n[n.length - 1]);

// ---- 7. not allowed: chat goes off for the view
n = await failWith({ code: 'not_granted', message: 'x' }, 'd');
ok('when Claude is not allowed, chat turns itself off', /not allowed for this page/.test(n[n.length - 1]) && !(await st()).ready && await ev(() => document.getElementById('chatIn').disabled && document.getElementById('chatSend').disabled), n[n.length - 1]);
ok('every call the page made was well formed', (await ev(() => window.__t.bad.length)) === 0, JSON.stringify(await ev(() => window.__t.bad)));
await shot('03_chat_end');

console.log(`${pass} passed, ${fail} failed`); console.log(log.length ? log.join('\n') : 'no errors or warnings logged');
await browser.close(); srv.close(); process.exit(fail ? 1 : 0);

// The studio and its server together, in a browser: sign in, keep a world on the server as it changes, open it on a second
// device, publish it, and have a visitor with no account play it at its address. The server is the real Worker, run locally
// (cd cloud && npm run dev); nothing here reaches Cloudflare.     node cloud_test.mjs <outDir> [phone]
import puppeteer from 'puppeteer-core';
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
const ROOT = process.env.ROOT || decodeURIComponent(new URL('../..', import.meta.url).pathname).replace(/\/$/, ''), PAGE = process.env.PAGE || 'studio.html', PORT = 9400 + Math.floor(Math.random() * 90), OUT = process.argv[2] || '/tmp/arcadia-cloud', PHONE = process.argv[3] === 'phone', API = process.env.API || 'http://127.0.0.1:8787';
const up = await fetch(API + '/api/health').then((r) => r.json()).catch(() => null);
if (!up || !up.ok) { console.log('0 passed, 1 failed'); console.log(`the server is not running at ${API}: start it with (cd cloud && npm run dev)`); process.exit(2); }
const TYPES = { '.html': 'text/html', '.css': 'text/css', '.svg': 'image/svg+xml', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.jpg': 'image/jpeg', '.png': 'image/png', '.wasm': 'application/wasm', '.txt': 'text/plain' };
const srv = http.createServer((req, res) => { const p = path.normalize(path.join(ROOT, decodeURIComponent(req.url.split('?')[0]))); if (!p.startsWith(ROOT) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(req.url.includes('favicon') ? 204 : 404); res.end(); return; } res.writeHead(200, { 'Content-Type': TYPES[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); fs.createReadStream(p).pipe(res); }).listen(PORT, '127.0.0.1');
fs.mkdirSync(OUT, { recursive: true });
const [W, H, DPR] = PHONE ? [390, 844, 2] : [1280, 800, 1], HERE = `http://127.0.0.1:${PORT}/${PAGE}`, Q = `?still&welcome=0${process.env.Q || ''}&cloud=${encodeURIComponent(API)}`;
const browser = await puppeteer.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', headless: true, protocolTimeout: 240000, args: ['--no-sandbox', '--enable-unsafe-webgpu', '--use-webgpu-adapter=swiftshader', '--enable-features=Vulkan', '--ignore-gpu-blocklist', `--window-size=${W},${H}`] });
const log = [];
// a device: its own browser profile (its own storage), on the same server
const device = async (name) => { const ctx = await browser.createBrowserContext(), D = { name, ctx, page: null };
  D.open = async (url = HERE + Q, wait = true) => { if (D.page) await D.page.close(); const page = D.page = await ctx.newPage(); await page.setViewport({ width: W, height: H, deviceScaleFactor: DPR, hasTouch: PHONE, isMobile: PHONE });
    page.on('console', (m) => { if (m.type() === 'error' || /^warn/.test(m.type())) log.push(`[${name}] [${m.type()}] ${m.text().slice(0, 400)}`); }); page.on('pageerror', (e) => log.push(`[${name}] [pageerror] ` + String(e?.stack || e).slice(0, 600)));
    await page.goto(url); if (wait) await page.waitForFunction('document.body.classList.contains("live") || document.getElementById("boot")?.classList.contains("failed")', { timeout: 240000 }); return page; };
  D.ev = (fn, ...a) => D.page.evaluate(fn, ...a);
  D.frame = () => D.ev(async () => { const E = window.__arcadia; E.simulate(0.05); await E.capture(); });
  D.press = async (sel) => { for (let go = 0; ; go++) { try { await D.page.waitForSelector(sel, { visible: true, timeout: 15000 }); await D.ev((s) => document.querySelector(s)?.scrollIntoView({ block: 'center' }), sel); if (PHONE) await D.page.tap(sel); else await D.page.click(sel); return; } catch (e) { if (go >= 2) throw new Error(`could not press ${sel}: ${e.message}`); await new Promise((r) => setTimeout(r, 300)); } } };
  D.cloud = () => D.ev(() => window.__studio.cloud.state());
  D.until = (status, ms = 20000) => D.page.waitForFunction((s) => window.__studio.cloud.state().status === s, { timeout: ms }, status).then(() => true, () => false);
  D.shot = async (file) => { await D.ev(async () => { const E = window.__arcadia; await E.capture(); const url = await E.capture(); let im = document.getElementById('__frame'); if (!im) { im = document.createElement('img'); im.id = '__frame'; im.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;z-index:0'; E.canvas.after(im); } im.src = url; await im.decode(); E.canvas.style.visibility = 'hidden'; }); await D.page.screenshot({ path: path.join(OUT, file + '.png') }); await D.ev(() => { document.getElementById('__frame')?.remove(); window.__arcadia.canvas.style.visibility = ''; }); };
  return D; };
// the world's own panel (nothing is selected): where the Sound section, and Pulse in it, are
const world = async (D) => { await D.ev(() => { const S = window.__studio; if (S.scene.selected) S.scene.select(null); }); if (PHONE) { const isOpen = await D.ev(() => document.getElementById('pInspect').classList.contains('open')); if (!isOpen) await D.page.tap('#dock [data-panel="pInspect"]'); await new Promise((r) => setTimeout(r, 400)); } await D.page.waitForSelector('#soundSet', { timeout: 10000 }); await D.ev(() => { const f = document.getElementById('soundSet'); if (f?.hidden) (f.querySelector('legend') || f).dispatchEvent(new CustomEvent('reveal', { bubbles: true })); }); await new Promise((r) => setTimeout(r, 200)); };      // (the world's settings are on pages now, studio/worldtabs.js: the one with Sound is turned to)
const shut = async (D) => { if (PHONE) { const isOpen = await D.ev(() => document.getElementById('pInspect').classList.contains('open')); if (isOpen) await D.page.tap('#dock [data-panel="pInspect"]'); await new Promise((r) => setTimeout(r, 400)); } };
const pulse = (D) => D.ev(() => { const $ = (i) => document.getElementById(i), o = $('pulseOpen'); return { there: !!$('pulse'), words: $('pulseWords')?.value, said: $('pulseSaid')?.textContent, bad: $('pulseSaid')?.classList.contains('bad'), open: o && !o.hidden ? o.getAttribute('href') : null, target: o?.target, rel: o?.rel, style: !$('pulseStyleRow')?.hidden, seconds: !$('pulseSecondsRow')?.hidden,
  found: $('pulseFound')?.textContent, foundBad: $('pulseFound')?.classList.contains('bad'), songs: [...document.querySelectorAll('#pulseSongs li')].map((li) => ({ title: li.querySelector('a')?.textContent, href: li.querySelector('a')?.getAttribute('href'), target: li.querySelector('a')?.target, rel: li.querySelector('a')?.rel, by: li.querySelector('.by')?.textContent, rights: li.querySelector('small')?.textContent })) }; });
const settled = (D, id) => D.page.waitForFunction((i) => document.getElementById(i).getAttribute('aria-busy') !== 'true', { timeout: 20000 }, id).then(() => true, () => false);
let pass = 0, fail = 0; const ok = (name, cond, detail = '') => { if (cond) { pass++; console.log('  ok  ', name, detail); } else { fail++; console.log('  FAIL', name, detail); } };
const who = 'ada-' + Math.random().toString(36).slice(2, 8), slug = 'yard-' + Math.random().toString(36).slice(2, 8);
const server = async (token, pathname) => (await fetch(API + pathname, { headers: { authorization: 'Bearer ' + token } })).json();

// ================================================================================================ 1. the first device: sign in, save
const A = await device('A'); await A.open();
await A.page.waitForFunction('window.__studio.cloud', { timeout: 20000 }); await A.ev(() => window.__studio.cloud.ready);
const say = async (D, text) => { await D.ev((t) => { const i = document.getElementById('chatIn'); i.value = t; document.getElementById('chatForm').requestSubmit(); }, text); await D.page.waitForFunction('document.getElementById("chatSend").textContent === "Send" && !window.__studio.chat.busy', { timeout: 30000 }).catch(() => {}); return D.ev(() => { const all = [...document.querySelectorAll('#chatLog > *')].map((n) => n.className + ': ' + n.textContent), at = all.map((l) => l.startsWith('say me: ')).lastIndexOf(true); return all.slice(Math.max(0, at)); }); };
await A.page.waitForFunction('window.__studio.chat && window.__studio.chat.ready', { timeout: 20000 }).catch(() => {});
let talk = await A.ev(() => ({ ready: window.__studio.chat.ready, via: window.__studio.chat.via, off: document.getElementById('chatIn').disabled }));
ok('with no Claude given to the page, chat is on all the same: it will ask through the server', talk.ready && talk.via === 'server' && !talk.off, JSON.stringify(talk));
let lines = await say(A, 'make it dusk'); ok('asked before signing in, it says what is needed and changes nothing', lines.some((l) => /^note bad: Sign in under World, Cloud/.test(l)), lines.join(' | '));
await A.press('#bMenu');
let sec = await A.ev(() => ({ shown: !document.getElementById('mCloudSec').hidden, name: !!document.getElementById('cName'), button: document.getElementById('cIn')?.textContent, hint: document.querySelector('#mCloud .hint')?.textContent }));
ok('told of a server, the World menu has a Cloud section that asks who you are', sec.shown && sec.name && sec.button === 'Sign in' && /development server/.test(sec.hint), JSON.stringify(sec).slice(0, 200));
await A.page.type('#cName', who); await A.press('#cIn'); await A.page.waitForFunction('document.getElementById("cWho")', { timeout: 15000 }).catch(() => {});
let st = await A.cloud(); sec = await A.ev(() => ({ who: document.getElementById('cWho')?.textContent, save: document.getElementById('cSave')?.textContent, kept: !!JSON.parse(localStorage.getItem('arcadia.cloud') || '{}').token }));
ok('signing in by name signs in, and this browser keeps the session', st.signedIn && st.account.name === who && sec.who === `Signed in as ${who}.` && sec.save === 'Save this world to the cloud' && sec.kept, JSON.stringify([st.account, sec]));
await A.page.screenshot({ path: path.join(OUT, '01_signed_in.png') });
await A.press('#cSave'); ok('Save puts the world on the server as a project', await A.until('saved'), JSON.stringify(await A.cloud()));
st = await A.cloud(); const token = await A.ev(() => JSON.parse(localStorage.getItem('arcadia.cloud')).token), pid = st.project.id;
let w = await server(token, `/api/projects/${pid}/world`), mine = await A.ev(() => JSON.stringify(window.__studio.store.doc));
ok('the server holds the very same world', w.version === 1 && JSON.stringify(w.world) === mine, `version ${w.version}, ${(mine.length / 1024).toFixed(0)} KB`);
sec = await A.ev(() => ({ now: document.getElementById('cNow')?.textContent, rows: [...document.querySelectorAll('#cList li')].map((li) => li.querySelector('.cloud-name').textContent + (li.classList.contains('is-open') ? ' (open)' : '')) }));
ok('the section says so, and lists the project', /is kept on the server\. Saved\./.test(sec.now) && sec.rows.length === 1 && / \(open\)$/.test(sec.rows[0]), JSON.stringify(sec));
await A.page.screenshot({ path: path.join(OUT, '02_saved.png') }); await A.ev(() => document.getElementById('mClose').click());
let mark = await A.ev(() => ({ cloud: document.getElementById('bMenu').dataset.cloud, label: document.getElementById('bMenu').getAttribute('aria-label'), dot: getComputedStyle(document.getElementById('bMenu'), '::after').backgroundColor }));
ok('the World button carries a mark that says it is saved', mark.cloud === 'saved' && mark.label === 'World. Saved to the cloud' && /rgb/.test(mark.dot), JSON.stringify(mark));
// chat through the server: the stand-in for Claude that the local server talks to answers with the request it was sent
lines = await say(A, 'make it dusk'); ok('with a project, a request goes to the model through the server and its answer is shown', lines.some((l) => /^say: Mock reply to: /.test(l)) && !lines.some((l) => /^note bad/.test(l)), lines.join(' | ').slice(0, 300));
const usage = await server(await A.ev(() => JSON.parse(localStorage.getItem('arcadia.cloud')).token), '/api/me'); ok('and the server counted it against the account’s day', usage.usage.chatRequests >= 1 && usage.usage.tokens > 0, JSON.stringify(usage.usage));
// a change in the studio is on the server a moment later, as a patch
const moved = await A.ev(() => { const S = window.__studio, id = S.store.doc.order[4]; S.store.apply([{ op: 'set', id, path: 'pos', value: [7, 0, 7] }]); return { id, status: S.cloud.state().status }; });
mark = await A.ev(() => document.getElementById('bMenu').dataset.cloud); ok('a change is noted as not yet saved, and then saved by itself', moved.status === 'waiting' && mark === 'waiting' && await A.until('saved') && (await A.ev(() => document.getElementById('bMenu').dataset.cloud)) === 'saved', moved.status + ' ' + mark); w = await server(token, `/api/projects/${pid}/world`);
ok('and the server has it, one version on', w.version === 2 && String(w.world.entities[moved.id].pos) === '7,0,7', `version ${w.version}`);
// the world's name is the project's name
await A.ev(() => { const n = document.getElementById('name'); n.value = 'Yard on two devices'; n.dispatchEvent(new Event('change', { bubbles: true })); }); await A.until('saved'); await new Promise((r) => setTimeout(r, 600));
ok('renaming the world renames the project', (await server(token, `/api/projects/${pid}`)).project.name === 'Yard on two devices');

// ------------------------------------------------------------------------------------------------ Pulse Studio, asked through the server
// (the local server asks a stand-in that answers in the shapes pulse.ruv.io really gave on 27 Dec 2026; Pulse itself is not reached)
await world(A); let pu = await pulse(A);
ok('where there is a server, the Sound section can give Pulse a direction, written from this world', pu.there && /^Background music for a game called “Yard on two devices”\./.test(pu.words) && /no singing/.test(pu.words) && pu.open === null && !pu.style && !pu.seconds, JSON.stringify(pu.words));
await A.press('#pulseGo'); await settled(A, 'pulseGo'); pu = await pulse(A);
let aim = null; try { aim = JSON.parse(decodeURIComponent(String(pu.open).split('#pulse=')[1])); } catch { aim = null; }
ok('Make the link asks Pulse and gets a link that opens Pulse with that direction', String(pu.open).startsWith('https://pulse.ruv.io/pro.html?studio=1&copilot=1#pulse=') && aim && aim.mode === 'local' && aim.prompt === pu.words && Object.keys(aim).length === 2 && pu.target === '_blank' && /noopener/.test(pu.rel), String(pu.open).slice(0, 90));
ok('and says, in Pulse’s own words, that nothing was made or charged', /^Review in Pulse\. Nothing generated or charged\. When it is made, save it there as a MIDI file \(a score Arcadia plays itself, with a beat a game can count\) or as audio \(a track\), and bring the file in here\.$/.test(pu.said) && !pu.bad, pu.said);      // (since alpha 18.4 it says which two kinds of file, and what each is good for)
await A.page.screenshot({ path: path.join(OUT, '02b_pulse_link.png') });
await A.page.select('#pulseMode', 'cloud'); pu = await pulse(A);
ok('choosing something else takes the old link away, and a finished track asks how long', pu.open === null && pu.said === '' && pu.seconds && !pu.style, JSON.stringify([pu.open, pu.said, pu.seconds, pu.style]));
await A.press('#pulseGo'); await settled(A, 'pulseGo'); pu = await pulse(A); try { aim = JSON.parse(decodeURIComponent(String(pu.open).split('#pulse=')[1])); } catch { aim = null; }
ok('a finished track says what it would cost in Pulse before anything is opened', aim && aim.mode === 'cloud' && aim.seconds === 60 && /it is about 19 of your Pulse credits/.test(pu.said), pu.said);
await A.page.select('#pulseMode', 'lab'); await A.press('#pulseGo'); await settled(A, 'pulseGo'); pu = await pulse(A); try { aim = JSON.parse(decodeURIComponent(String(pu.open).split('#pulse=')[1])); } catch { aim = null; }
ok('variations go to Song Lab with a style of Pulse’s', pu.style && aim && aim.mode === 'lab' && ['house', 'acoustic', 'cinematic', 'techno', 'garage', 'hiphop', 'breaks'].includes(aim.style), JSON.stringify(aim).slice(0, 120));
await A.ev(() => { const t = document.getElementById('pulseWords'); t.value = '   '; t.dispatchEvent(new Event('input', { bubbles: true })); }); await A.press('#pulseGo'); pu = await pulse(A);
ok('with nothing written, nothing is asked', pu.open === null && pu.bad && /Say what the music should be first/.test(pu.said), pu.said);
await A.ev(() => { document.getElementById('pulseFind').value = 'canon'; }); await A.press('#pulseFindGo'); await settled(A, 'pulseFindGo'); pu = await pulse(A);
ok('the directory can be searched: each song is a link to where it lives, with who and what it is', pu.songs.length === 3 && pu.songs[0].title === 'Mock song 1 for "canon"' && pu.songs[0].href === 'https://pulse.ruv.io/music.html?song=pulse%3Amock-1&profile=hybrid' && pu.songs[0].by === 'Mock · Classical · 100 bpm · Pulse' && pu.songs.every((x) => x.target === '_blank' && /noopener/.test(x.rel)), JSON.stringify(pu.songs[0]));
ok('and each carries its line about rights, with a reminder to read it', pu.songs.every((x) => x.rights === 'Classic arrangement from the credited Pulse Songbook scores.') && /^3 found\. .*read its line about rights/.test(pu.found) && !pu.foundBad, pu.found);
await A.ev(() => document.getElementById('pulseSongs').scrollIntoView({ block: 'center' })); await A.page.screenshot({ path: path.join(OUT, '02c_pulse_songs.png') });
const typed = await A.ev(() => { const S = window.__studio, t = document.getElementById('pulseWords'); t.value = 'Slow koto, rain on a roof.'; t.dispatchEvent(new Event('input', { bubbles: true })); t.blur(); document.activeElement?.blur?.(); S.store.apply([{ op: 'set', id: 'world', path: 'settings.sound.music', value: 'mist' }]); return document.getElementById('pulseWords').value; });
ok('what the person wrote stays when the panel is drawn again', typed === 'Slow koto, rain on a roof.', typed);
await A.until('saved'); await shut(A);

// ================================================================================================ 2. a second device
const B = await device('B'); await B.open(); await B.page.waitForFunction('window.__studio.cloud', { timeout: 20000 }); await B.ev(() => window.__studio.cloud.ready);
ok('another device starts signed out, with its own world', !(await B.cloud()).signedIn);
await world(B); await B.press('#pulseGo'); await settled(B, 'pulseGo'); pu = await pulse(B);
ok('signed out, asking Pulse says to sign in first and makes no link', pu.open === null && pu.bad && /^Sign in under World, Cloud, first/.test(pu.said), pu.said); await shut(B);
await B.ev(() => window.__studio.startFrom('dash')); await B.press('#bMenu'); await B.page.type('#cName', who); await B.press('#cIn'); await B.page.waitForFunction('document.querySelector("#cList li")', { timeout: 15000 }).catch(() => {});
const rows = await B.ev(() => [...document.querySelectorAll('#cList li')].map((li) => li.querySelector('.cloud-name').textContent));
ok('signed in as the same person, it is shown the project', rows.length === 1 && rows[0] === 'Yard on two devices', rows.join());
await B.press('#cList li [data-do="open"]'); await B.page.waitForFunction('window.__studio.cloud.state().project', { timeout: 20000 }).catch(() => {}); await B.frame();
const opened = await B.ev(() => ({ name: window.__studio.store.doc.meta.name, doc: JSON.stringify(window.__studio.store.doc), menu: document.getElementById('menu').hidden, status: window.__studio.cloud.state().status, toast: document.getElementById('toast').textContent, input: document.getElementById('name').value }));
ok('Open brings the world here: the same world, shown, and the menu out of the way', opened.doc === (await A.ev(() => JSON.stringify(window.__studio.store.doc))) && opened.menu && opened.status === 'saved' && /^Opened/.test(opened.toast) && opened.input === 'Yard on two devices', opened.toast);
await B.shot('03_second_device');
// both change different things; the one who saves second is a version behind
const ids = await A.ev(() => [window.__studio.store.doc.order[2], window.__studio.store.doc.order[8]]);
await B.ev((id) => window.__studio.store.apply([{ op: 'set', id, path: 'pos', value: [-6, 0, -6] }]), ids[1]); await B.until('saved');
await A.ev((id) => window.__studio.store.apply([{ op: 'set', id, path: 'pos', value: [6, 0, 6] }]), ids[0]); await A.until('saved'); await new Promise((r) => setTimeout(r, 400));
w = await server(token, `/api/projects/${pid}/world`); const aHas = await A.ev((id) => ({ pos: String(window.__studio.store.doc.entities[id].pos), toast: document.getElementById('toast').textContent }), ids[1]);
ok('two devices change different things: the server keeps both', String(w.world.entities[ids[0]].pos) === '6,0,6' && String(w.world.entities[ids[1]].pos) === '-6,0,-6', `version ${w.version}`);
ok('and the first is brought what the second did, and told', aHas.pos === '-6,0,-6' && /changes made elsewhere/.test(aHas.toast), JSON.stringify(aHas));
// a different world started on B is not written over the project
await B.ev(() => window.__studio.startFrom('sling')); await new Promise((r) => setTimeout(r, 1500)); const after = await server(token, `/api/projects/${pid}/world`), bst = await B.cloud();
ok('starting another world on the second device leaves the project alone, and its mark goes', bst.project === null && bst.status === 'off' && (await B.ev(() => document.getElementById('bMenu').dataset.cloud)) === undefined && after.version === w.version && JSON.stringify(after.world) === JSON.stringify(w.world), JSON.stringify(bst.status));

// ================================================================================================ 3. the page opened again: the session and the project are still there
await A.open(HERE + Q); await A.page.waitForFunction('window.__studio.cloud', { timeout: 20000 }); st = await A.ev(() => window.__studio.cloud.ready);
ok('opened again, the first device is still signed in and still on its project, with nothing to send, and the mark is there', st.signedIn && st.project && st.project.id === pid && st.status === 'saved' && (await A.ev(() => document.getElementById('bMenu').dataset.cloud)) === 'saved', JSON.stringify([st.status, st.project]));

// ================================================================================================ 4. a track, and publishing
const wavB64 = (() => { const n = 8000, b = Buffer.alloc(44 + n * 2); b.write('RIFF', 0); b.writeUInt32LE(36 + n * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(8000, 24); b.writeUInt32LE(16000, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * 2, 40); for (let i = 0; i < n; i++) b.writeInt16LE(Math.round(Math.sin(i / 8000 * 2 * Math.PI * 440) * 9000), 44 + i * 2); return b.toString('base64'); })();
const put = await A.ev(async (b64) => { const S = window.__studio, bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)), name = await S.tracks.put(new File([bytes], 'My tune.wav', { type: 'audio/wav' }), 'file'); S.store.apply([{ op: 'set', id: 'world', path: 'settings.sound.track', value: name }]); return name; }, wavB64);
await A.press('#bMenu'); await A.page.waitForSelector('#cSlug'); await A.page.type('#cSlug', 'Not An Address'); await A.press('#cPublish'); await new Promise((r) => setTimeout(r, 300));
let pub = await A.ev(() => ({ err: document.getElementById('cError')?.textContent || '', published: window.__studio.cloud.state().published, typed: document.getElementById('cSlug').value }));
ok('an address that is not one is refused before anything is sent, and what was typed is still there', /3 to 63/.test(pub.err) && pub.published === null && pub.typed === 'Not An Address', pub.err);
await A.ev(() => { document.getElementById('cSlug').value = ''; }); await A.page.type('#cSlug', slug); await A.press('#cPublish'); await A.page.waitForFunction('window.__studio.cloud.state().published', { timeout: 20000 }).catch(() => {});
pub = await A.ev(() => ({ p: window.__studio.cloud.state().published, link: document.querySelector('#cLink a')?.href, asset: window.__studio.store.doc.settings.sound.trackAsset, status: window.__studio.cloud.state().status, again: document.getElementById('cPublish').textContent, down: !!document.getElementById('cUnpublish') }));
ok('Publish gives it the address asked for, and a link to play it at', pub.p && pub.p.slug === slug && pub.link === `${HERE}?game=${slug}&cloud=${encodeURIComponent(API)}` && pub.again === 'Publish again' && pub.down, JSON.stringify(pub));
ok('the world\u2019s own track went up with it', put === 'My tune.wav' && /^[0-9a-f-]{36}$/.test(pub.asset) && pub.status === 'saved', pub.asset);
await A.page.screenshot({ path: path.join(OUT, '04_published.png') });

// ================================================================================================ 5. a visitor, with no account, at the address
const VISIT = pub.link + '&still';      // (held still, like every page under test: the address itself does not ask for that)
const V = await device('visitor'); await V.open(VISIT);
let vis = await V.ev(() => ({ ...window.__studio.player.state(), cls: document.body.classList.contains('player'), cloud: !!window.__studio.cloud, doc: JSON.stringify(window.__studio.store.doc), kept: Object.keys(localStorage), bar: getComputedStyle(document.getElementById('bar')).display }));
ok('the address opens the game by itself: its title card, no studio, no account asked for', vis.on === 'address' && vis.cls && vis.card && vis.title === 'Yard on two devices' && vis.bar === 'none' && !vis.cloud, JSON.stringify([vis.on, vis.title, vis.bar]));
ok('it is the world as published', vis.doc === (await A.ev(() => JSON.stringify(window.__studio.store.doc))) && !vis.kept.includes('arcadia.studio.world.v1'), vis.kept.join());
const heard = await V.ev(async (name) => { const d = await window.__studio.sound.trackOf(name); return d ? d.byteLength : 0; }, 'My tune.wav');
ok('and its track is served to the visitor', heard === 16044, heard + ' bytes');
await V.press('#playerGo'); await V.frame(); vis = await V.ev(() => ({ mode: window.__studio.scene.mode, status: window.__studio.scene.game?.status, card: window.__studio.player.state().card }));
ok('Play plays it', vis.mode === 'play' && vis.status === 'playing' && !vis.card, JSON.stringify(vis)); await V.shot('05_visitor_playing');
// the builder changes it: the published game stays as it was until published again
await A.ev(() => document.getElementById('mClose').click()); await A.ev((id) => window.__studio.store.apply([{ op: 'set', id, path: 'pos', value: [0, 0, 12] }]), ids[0]); await A.until('saved');
await V.open(VISIT); let seen = await V.ev((id) => String(window.__studio.store.doc.entities[id].pos), ids[0]); ok('a change in the studio does not reach the published game by itself', seen === '6,0,6', seen);
await A.press('#bMenu'); await A.page.waitForSelector('#cPublish'); await A.press('#cPublish'); await A.page.waitForFunction((v) => window.__studio.cloud.state().published.version > v, { timeout: 20000 }, pub.p.version).catch(() => {}); await new Promise((r) => setTimeout(r, 300));
console.log('     (a second visitor)'); const V2 = await device('visitor 2'); await V2.open(VISIT); seen = await V2.ev((id) => String(window.__studio.store.doc.entities[id].pos), ids[0]); ok('published again, it does, for whoever comes to the address afresh', seen === '0,0,12', seen); await V2.page.close();
// taken down
await A.press('#cUnpublish'); await A.page.waitForFunction('!window.__studio.cloud.state().published', { timeout: 15000 }).catch(() => {});
console.log('     (a third visitor)'); const V3 = await device('visitor 3'); await V3.open(VISIT, false); await V3.page.waitForFunction('document.getElementById("boot")?.classList.contains("failed") || document.body.classList.contains("live")', { timeout: 90000 }).catch(() => {});
const gone = await V3.ev(() => ({ failed: document.getElementById('boot').classList.contains('failed'), line: document.getElementById('bootLine').textContent }));
ok('taken down, the address says there is no game there', gone.failed && /no published game at this address/i.test(gone.line), gone.line);
console.log('     (a page with no server)'); await V3.open(`${HERE}?still&game=nothing-by-this-name`, false); await V3.page.waitForFunction('document.getElementById("boot")?.classList.contains("failed") || document.body.classList.contains("live")', { timeout: 90000 }).catch(() => {});
ok('and a page told of no server says so for a game it does not have', await V3.ev(() => document.getElementById('boot').classList.contains('failed') && /no game here called/i.test(document.getElementById('bootLine').textContent))); await V3.page.close();
console.log('     (deleting)');

// ================================================================================================ 6. deleting, and signing out
await A.press('#cList li [data-do="delete"]'); const sure = await A.ev(() => document.querySelector('#cList li [data-do="delete"]').textContent); await A.press('#cList li [data-do="delete"]'); await A.page.waitForFunction('!document.querySelector("#cList li")', { timeout: 15000 }).catch(() => {});
st = await A.cloud(); const things = await A.ev(() => window.__studio.store.list().length);
ok('Delete asks once more, then the project is gone from the server and this copy stays open here', sure === 'Delete for good?' && st.project === null && st.status === 'off' && things > 50 && (await server(token, '/api/projects')).projects.length === 0, JSON.stringify([sure, st.status, things]));
await A.press('#cOut'); st = await A.cloud(); ok('signing out forgets the session in this browser', !st.signedIn && (await A.ev(() => localStorage.getItem('arcadia.cloud'))) === null && (await A.ev(() => !!document.getElementById('cName'))));

// (a browser writes every answer that is not a yes to its console: the server's "someone else changed it" (409) and "no game here" (404) are answers this test asks for)
const noise = [...new Set(log)].filter((l) => !/Failed to load resource: the server responded with a status of (409|404)/.test(l));
console.log(`${pass} passed, ${fail} failed`); console.log(noise.length ? noise.slice(0, 14).join('\n') : 'no errors or warnings logged');
await browser.close(); srv.close(); process.exit(fail ? 1 : 0);

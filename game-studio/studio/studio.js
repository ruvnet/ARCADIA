// Arcadia studio: a world document, the scene that shows it, and the panels that change it.
// Everything a person does here ends as a command on the store (see engine/world.js), so every change can be undone, and so can
// every change Claude makes through the chat, which speaks the same commands.
import { createEngine, clamp } from '../engine/engine.js';
import { openDrawing, createWatch, drawKept, keepDraw } from './steady.js';
import { catalog, newWorld, createStore, repair, clone, SETTINGS, getPath } from '../engine/world.js';
import { GOALS } from '../engine/play/components.js';
import { checkGame } from '../engine/play/check.js';
import { RELEASE } from './release.js';
import { createScene } from '../engine/scene.js';
import { GROUPS } from '../engine/kit.js';
import { fileOf as thingFile, unpackThing } from '../engine/haven/thing.js';
import { seek } from '../engine/find.js';
import { STYLES, STYLE_IDS } from '../engine/render/styles.js';
import { TEMPLATES, SORTS } from '../games/index.js';
import { VIEWS } from '../engine/render/pipeline.js';
import { createChat } from './chat.js';
import { createModeler } from './modeler.js';
import { createDesigner } from './designer.js';
import { createMaterials } from './materials.js';
import { fromMB } from '../engine/render/geometry.js';
import { createParticleStudio } from './particles.js';
import { createBringer } from './bring.js';
import { createOwn } from '../engine/figure/own.js';
import { createGrower, eitherBench } from './grower.js';
import { createBuilder } from './builder.js';
import { PRESETS as PEOPLE, preset as person, newCharacter } from '../engine/character/character.js';
import { newLook } from '../engine/character/look.js';
import { mountIcons } from './ui/icons.js';
import { createThinHud } from './ui/thinhud.js';
import { createConsoleHud } from './ui/deskhud.js';
import { createTurnHud } from './ui/turnhud.js';
import { createRaceHud } from './ui/racehud.js';
import { createRaceMenu } from './race.js';
import { createTapsHud } from './ui/tapshud.js';
import { createScreen } from './ui/screen.js';
import { createScreenDesigner } from './screen.js';
import { createNav, rank } from './nav.js';
import { createWizard } from './ui/wizard.js';
import { createWizards } from './wizards.js';
import { createBeats } from './beats.js';
import { createToasts } from './ui/toasts.js';
import { createYardHud } from './ui/yardhud.js';
import { toastRoom } from './ui/toastroom.js';
import { createNotices } from './notices.js';
import { SECTIONS } from './sections.js';
import { createWorldTabs } from './worldtabs.js';
import { createTechniques } from './techniques.js';
import { createGroomer } from './groom.js';
import { createAudio } from '../engine/audio/audio.js';
import { createGameSound } from '../engine/audio/gamesound.js';
import { createTracks } from '../engine/audio/tracks.js';
import { createLearn } from './learn.js';
import { createDesktop } from './desktop.js';
import { packs } from '../engine/packs.js';
import { patient } from '../engine/net.js';
import { save as saveFile } from './files.js';
import { createNets } from '../engine/mind/net.js';
import { createPlayer } from './player.js';
import { createTogether } from './together.js';
import { cloudSample } from './cloudchat.js';
import { serverFor } from './server.js';
import { createPulse, localPlan } from './pulse.js';
import { createPlanner } from './planner.js';
import { createSaved } from './saved.js';
import { createGoalsKept, goalsName } from './goals.js';
import { parseGoals } from '../engine/play/quest.js';
import { createPlaySettings } from './playset.js';
import { deedsOf } from '../engine/play/deeds.js';
import { physicsOf } from '../engine/physics-choice.js';
import { createPadDesigner } from './padui.js';
import { controlsText } from '../engine/play/controls.js';
import { cardView } from '../engine/cardview.js';
import { STYLES as MUSIC_STYLES } from '../engine/audio/music.js';
import { createScoreUI } from './score.js';
import { createLoading, share, words } from './ui/loading.js';
import { SAMPLES, sample } from '../engine/model/index.js';

const $ = (id) => document.getElementById(id), KEY = 'arcadia.studio.world.v1', RAD = Math.PI / 180;
const el = (tag, props = {}, ...kids) => { const n = document.createElement(tag); for (const [k, v] of Object.entries(props)) { if (k === 'class') n.className = v; else if (k === 'text') n.textContent = v; else if (k.startsWith('on')) n.addEventListener(k.slice(2), v); else if (k === 'data') Object.assign(n.dataset, v); else if (k.startsWith('aria-')) n.setAttribute(k, String(v)); else if (k === 'src' && v) packs.show(n, v); else if (v !== false && v != null) n.setAttribute(k, v === true ? '' : v); } for (const kid of kids) if (kid != null) n.append(kid); return n; };
const num = (v, d = 3) => String(+(+v).toFixed(d));
// The loading screen (ui/boot.css): what it says, how full its gauge is, which of its lamps are lit. Each part of starting has a
// share of the gauge: the engine's own files (here by the time this runs), the renderer, the catalog, the models, which are most of
// the wait, and the world itself, which is put up in small pieces (ui/loading.js says what they are). step(name, text): that part has begun, and what came before it is done; part(f): how far through it (0 to 1).
const SHARE = { engine: [0, 0.1], renderer: [0.1, 0.3], catalog: [0.3, 0.35], models: [0.35, 0.72], world: [0.72, 1] };
const boot = { card: $('boot'), line: $('bootLine'), bar: $('bootBar'), pct: $('bootPct'), at: 'engine',
  step(name, text) { boot.at = name; let past = true; for (const li of $('bootSteps').children) { const me = li.dataset.step === name; if (me) past = false; li.className = me ? 'on' : past ? 'ok' : ''; } if (text) boot.line.textContent = text; boot.part(0); },
  part(f) { const [a, b] = SHARE[boot.at], v = a + (b - a) * Math.max(0, Math.min(1, f || 0)); boot.card.classList.add('counting'); boot.bar.style.transform = `scaleX(${v.toFixed(4)})`; boot.pct.textContent = Math.round(v * 100) + '%'; },
  all() { for (const li of $('bootSteps').children) li.className = 'ok'; boot.at = 'world'; boot.part(1); },
  fail(msg) { boot.card.classList.add('failed'); boot.line.textContent = msg; $('bootAgain').hidden = false; } };
$('bootRel').textContent = RELEASE; $('bootAgain').addEventListener('click', () => location.reload());      // (which release, even if it gets no further than this screen; and a way to try again if it does not)
if (new URLSearchParams(location.search).has('still')) document.documentElement.dataset.still = '';      // (a page held still for a test or a picture: nothing on it moves by itself, ui/motion.css)
window.__boot = boot; boot.step('renderer', 'Starting the renderer');      // (__boot: for the tests and the pictures of this screen)
// the last few things that went wrong on this page, for whoever is asked what happened (the World menu's "This page")
const FAULTS = [], fault = (m) => { const s = String(m || 'something went wrong').replace(/\s+/g, ' ').slice(0, 160); if (FAULTS[FAULTS.length - 1] === s) return; FAULTS.push(s); if (FAULTS.length > 5) FAULTS.shift(); };
addEventListener('error', (e) => fault(e.message || e.error)); addEventListener('unhandledrejection', (e) => fault(e.reason && e.reason.message ? e.reason.message : e.reason));
{ const said = console.error; console.error = (...a) => { try { fault(a.map((x) => x && x.message ? x.message : String(x)).join(' ')); } catch { /* the report does without it */ } said.apply(console, a); }; }      // (what the renderer and the page say went wrong is kept too)
// every notice of the page, the studio's and a game's (ui/toasts.js), and what it takes to know where one may stand (ui/toastroom.js; the rest of it is given once there is a scene)
const eyes = { hud: $('hud'), stick: $('joy'), mirror: $('toast') }, toast = createToasts($('toasts'), { mirror: $('toast'), place: toastRoom(eyes) });
const wide = () => matchMedia('(min-width: 900px)').matches;

async function main(saved) {
  // ?q=low|medium|high|ultra picks how the picture is finished (render/pipeline.js); ?gl draws with WebGL 2 even where there is WebGPU; a page held still for tests draws the cheapest way
  const QS = new URLSearchParams(location.search);
  // What the address asks for: ?world=alley&shot=1&view=clay&play&perf, or the same after # where only that gets through (#alley-shot1-clay-perf).
  // A world opened this way is a visit: the world kept in this browser is neither shown nor replaced.
  // ?game=dash is that world as a game by itself: the studio is put away (studio/player.js).
  const ASK = { world: QS.get('game') || QS.get('world'), game: QS.has('game'), shot: QS.get('shot'), view: QS.get('view'), play: QS.has('play'), perf: QS.has('perf'), together: QS.get('together') };
  for (const w of location.hash.slice(1).split(/[-+,.]/).filter(Boolean)) { if (TEMPLATES.some((t) => t.id === w)) ASK.world ||= w; else if (/^shot\d+$/.test(w)) ASK.shot ||= w.slice(4); else if (VIEWS.includes(w)) ASK.view ||= w; else if (w === 'play') ASK.play = true; else if (w === 'game') ASK.game = true; else if (w === 'perf') ASK.perf = true; }
  // A server to keep worlds on, where the page has been told of one (studio/cloud.js). The claude.ai artifact is told of none: it may not reach other servers.
  const SERVER = serverFor(QS.get('cloud'), document.querySelector('meta[name="arcadia:cloud"]')?.content, location), CLOUD = SERVER.base, SLUG = QS.get('game') && !TEMPLATES.some((t) => t.id === QS.get('game')) ? QS.get('game') : null;
  if (!TEMPLATES.some((t) => t.id === ASK.world)) ASK.world = null; if (ASK.shot) ASK.play = true; if (!ASK.world) ASK.game = false;
  const FORMS = QS.get('forms') || document.querySelector('meta[name="arcadia:forms"]')?.content || 'text';      // which form a set's files are fetched in (engine/render/set.js)
  const QKEY = 'arcadia.picture', remembered = (() => { try { return localStorage.getItem(QKEY); } catch { return null; } })();      // how fine a picture this device was last asked for
  // WebGPU or WebGL 2: what the address asks for, what was chosen here, or what this device has been able to live with (steady.js)
  const DRAW = openDrawing({ asked: QS.has('gl') ? 'webgl2' : QS.has('gpu') ? 'webgpu' : null, phone: matchMedia('(pointer: coarse)').matches || Math.min(innerWidth, innerHeight) < 700 });
  let E; try { E = await createEngine({ canvas: $('view'), room: +QS.get('room') || 0, off: (QS.get('off') || '').split(',').filter(Boolean), quality: QS.get('q') || (DRAW.light && (!remembered || remembered === 'auto') && !QS.has('still') ? 'minimal' : '') || (QS.has('still') ? 'low' : remembered && remembered !== 'auto' ? remembered : undefined), forceWebGL: DRAW.gl, soft: QS.has('soft') ? QS.get('soft') !== '0' : QS.has('still') ? false : undefined, softSize: +QS.get('softn') || 0, forms: FORMS, patience: +QS.get('patience') || undefined, input: { joy: $('joy'), mode: 'edit', keys: { delete: 'delete', backspace: 'delete', f: 'focus' } }, onError: (m) => toast(m, { kind: 'bad' }) }); }
  catch (e) { boot.fail('The renderer could not start: ' + (e?.message || e)); return; }
  $('bootWith').textContent = (E.backend === 'webgpu' ? 'WebGPU' : 'WebGL 2') + (E.SOFT ? ' \u00b7 no graphics card' : ''); boot.step('catalog', document.documentElement.dataset.game == null ? 'Reading the catalog' : 'Getting things ready');
  const manifest = await E.assets.loadManifest('assets/manifest.json'), cat = catalog(manifest); E.sets.know(manifest.sets); E.heroes.know(manifest.heroes); E.people.know(manifest.people); E.animals.know(manifest.animals); const own = createOwn(); await own.know(E.people).catch(() => 0);      // (and those the user brought themselves, who are kept in this browser)
  // a published game asked for by its address (?game=my-yard): fetched from the server before anything is built. Like any visit, it leaves this browser's own world alone.
  let visit = null;
  if (SLUG) { if (!CLOUD) { boot.fail('There is no game here called \u201c' + SLUG.slice(0, 60) + '\u201d.'); return; } boot.line.textContent = 'Fetching the game';
    try { visit = await (await import('./cloud.js')).openGame(CLOUD, SLUG, { repair, cat }); } catch (e) { boot.fail(e && e.status === 404 ? 'There is no published game at this address.' : 'The game could not be fetched: ' + (e && e.code && e.message ? e.message : 'the server could not be reached.')); return; }
    if (!visit.doc.order.length) { boot.fail('That game holds nothing this page can build.'); return; } ASK.game = true; }
  // a game that travels with the page (tools/build_web.mjs --game): the page names a world file beside it. It is fetched, mended like
  // any world and shown as a game by itself; like a visit, it leaves whatever this browser keeps alone.
  const WITH = document.querySelector('meta[name="arcadia:world"]')?.content || '';
  if (!visit && !ASK.world && /^[\w.-]+\.json$/.test(WITH)) { boot.line.textContent = 'Opening the game';
    try { const r = await fetch(WITH); if (!r.ok) throw new Error(String(r.status)); const rep = repair(await r.json(), cat), own = document.querySelector('meta[name="arcadia:track"]')?.content || '';
      visit = { slug: null, title: rep.doc.settings?.game?.title || rep.doc.meta?.name || '', doc: rep.doc, problems: rep.problems, version: 0,
        track: async (name) => { try { if (!/^[\w.-]+$/.test(own) || rep.doc.settings?.sound?.track !== name) return null; return await (await patient(own)).arrayBuffer(); } catch { return null; } } }; }
    catch { boot.fail('The game that belongs with this page could not be opened.'); return; }
    if (!visit.doc.order.length) { boot.fail('That game holds nothing this page can build.'); return; } ASK.game = true; }

  // ---- the world: what was open when the page was replaced, else what this browser kept, else the yard
  const templates = Object.fromEntries(TEMPLATES.map((t) => [t.id, () => t.make(cat)]));
  const VISIT = !!(ASK.world || visit);      // looking at something by its address: the world this browser keeps is neither shown nor replaced
  let first = saved?.doc; if (!first && !VISIT) { try { first = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch { first = null; } }
  const opened = first ? repair(first, cat) : null, store = createStore(visit ? visit.doc : opened && opened.doc.order.length ? opened.doc : templates[ASK.world || 'yard'](), cat), scene = createScene(E, store);
  window.__arcadia = E; window.__studio = { store, scene, cat, manifest, toast }; Object.assign(eyes, { touch: () => E.input.touch, playing: () => scene.mode === 'play' && (scene.game?.player ? 'play' : 'map') });
  // What can be taken back says so with a button (toast(text, { undo: true })), for as long as it is the last thing that was done. A world that takes the place
  // of another empties the list of steps, so what was here is held on to until the next change: swapped(text) says what came, and gives back what went, if it was anybody's own.
  let mine = !!(opened && opened.doc.order.length), went = null; toast.undo = () => undo(); store.on(() => { toast.close('undo'); went = null; });
  { const swap = store.replace; store.replace = (next) => { const was = { doc: store.doc, undo: store.undoStack.slice(), redo: store.redoStack.slice(), mine: mine || store.undoStack.length > 0 }; swap(next); went = was; }; }
  const giveBack = () => { const w = went; if (!w) return; store.replace(w.doc); store.undoStack.push(...w.undo); store.redoStack.push(...w.redo); mine = w.mine; scene.open(); refresh(); toast('Your world is back', { icon: 'undo' }); };
  const swapped = (text, o = {}, own = false) => { mine = own; return toast(text, went?.mine ? { undo: giveBack, ...o } : o); };      // (own: what came is somebody's own too, and not a template)
  // ---- sound: one mixer for the page (engine/audio). A browser lets a page be heard only once it has been touched, so every
  // press tries to wake it. Whether it is on or off is this device's own business, and is remembered here, not in the world.
  const SKEY = 'arcadia.sound', audio = createAudio({ reverb: E.tier !== 'low' }), gameSound = createGameSound(E, audio), tracks = createTracks();
  // (a world's own track: from this browser if it has it, else from the published game, else from the project on the server)
  let planner = null, player = null, racing = null; const slot = createSaved({ el, store, scene, always: () => ASK.game || !!player?.on }), goalsKept = createGoalsKept(); window.__studio.slot = slot; window.__studio.goals = goalsKept;      // (where one was in a game, kept on this device: saved.js; who plans the days of the people in it: planner.js; the game by itself: player.js)
  let cloud = null; const trackOf = async (name) => (await tracks.get(name)) || (visit ? await visit.track(name) : cloud ? await cloud.track(name) : null);
  scene.sound = gameSound; gameSound.trackOf = trackOf; audio.onReady = () => gameSound.unlocked();
  // what a car with a Mind learns on (engine/mind): ruv-FANN's WebAssembly where this page is allowed to load it, its plain twin in JavaScript where it is not
  const MINDS = QS.get('minds') || document.querySelector('meta[name="arcadia:minds"]')?.content || 'wasm';
  createNets({ wasm: MINDS !== 'plain' }).then((nets) => { scene.minds = nets; window.__studio.minds = nets; }).catch((err) => console.warn('minds are not available:', err?.message || err));
  try { audio.mute(JSON.parse(localStorage.getItem(SKEY) || '{}').muted === true); } catch { /* nothing is kept: sound is on */ }
  const wake = () => { audio.unlock(); }; for (const e of ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown']) addEventListener(e, wake, { capture: true, passive: true });      // (a phone lets sound begin when a finger is lifted, not when it is put down)
  Object.assign(window.__studio, { audio, sound: gameSound, tracks });
  // the world's music and air, heard while it is being edited (the World panel's "Hear it"): what a game would start with
  let hearing = false; const hearNow = () => { if (!hearing) return; const s = store.doc.settings.sound; audio.setVolumes({ music: s.musicVolume, ambience: s.airVolume, effects: s.effects }); audio.setAmbience(s.air);
    const plain = () => audio.playMusic(s.music === 'score' && !store.doc.score ? 'calm' : s.music, { seed: s.tune, score: store.doc.score || null }), own = s.track ? tracks.get(s.track) : null; if (own) own.then((data) => { if (!hearing) return; if (data) audio.playTrack(data, { loop: true }).catch(plain); else plain(); }); else plain(); };      // (a track of the author's own; else the world's score, where the music is "score"; else the style)
  const hear = (on) => { if (on === hearing) return; hearing = on; if (on) { audio.unlock(); hearNow(); } else if (scene.mode !== 'play') audio.quiet(0.3); };

  // models the world uses are fetched before it is shown; anything added later arrives when it is added
  const need = [...new Set(store.list().filter((e) => e.kind.startsWith('asset:')).map((e) => e.kind.slice(6)))], total = need.reduce((a, id) => a + (manifest.assets[id]?.bytes || 0), 0) || 1; let got = 0;
  // (a model that will not come, or is slow in coming, does not keep the page from opening: it is drawn when it is here)
  boot.step('models', need.length ? 'Loading models' : 'Building the world'); if (store.doc.settings.look.trees === 'grown' || store.list().some((e) => e.kind.startsWith('tree:'))) E.withGrove();      // (what draws trees comes while the models do)
  await Promise.race([new Promise((r) => setTimeout(r, 25000)), E.assets.preload(need, (done, n, id) => { got += manifest.assets[id].bytes || 0; boot.part(got / total); boot.line.textContent = `Loading models: ${done} of ${n}`; })
    .catch((err) => console.error('a model could not be fetched before the page opened:', err?.message || err))]);
  // A baked place the world stands in is NOT waited for, nor is anyone who arrives as a rigged file: the page opens, a plate says
  // how far along the place is, and it is built when it is here. (Waiting here meant that a place which could not be fetched, or
  // was more than a phone could hold, kept the whole studio from opening on every visit after: the world this browser keeps
  // was that place.) And a kept world's place is fetched unasked only if this device has managed it before; otherwise it waits
  // to be asked for, with the World menu in reach.
  const AKEY = 'arcadia.arrived', managed = (() => { try { return (localStorage.getItem(AKEY) || '').split(',').filter(Boolean); } catch { return []; } })();
  const keepManaged = () => { try { localStorage.setItem(AKEY, managed.join(',')); } catch { /* a browser that keeps nothing */ } };
  if (!VISIT) for (const e of store.list()) { if (!e.kind.startsWith('set:') || e.hidden) continue; const name = e.kind.slice(4), i = managed.indexOf(name);
    if (i < 0) scene.hold(name); else { managed.splice(i, 1); keepManaged(); } }      // (one it has managed is fetched, and has to prove itself again: if the page dies of it this time, the next visit holds it back)
  Object.assign(E.cam, { tx: 0, ty: 0.6, tz: 0, yaw: 0.55, pitch: 0.52, dist: 24, fov: 34 * RAD });
  // (a page held still for a test has its world at once. Anybody else sees how far along it is: here, and from then on before every world and every game)
  const STILL = QS.has('still'), look = () => { if (saved?.cam) Object.assign(E.cam, saved.cam); else if (first) scene.open(); };
  // A game by itself is put up as a game at once, from where it was left if it was, and stands halted behind its title card: Play then has nothing to wait for. (Not one whose place still has to arrive)
  const straight = !STILL && ASK.game && !scene.waiting().length, looked = slot.look(); if (straight) { await looked; await Promise.race([E.physics.fetch(physicsOf(store.doc)), new Promise((r) => setTimeout(r, 20000))]); scene.from = slot.here()?.data || null; E.paused = true; }
  if (STILL) { scene.load('edit'); look(); } else { boot.step('world', ASK.game ? 'Building the place' : 'Building the world'); await scene.begin(straight ? 'play' : 'edit', { wait: straight ? 12000 : 0, laid: () => { look(); if (straight) try { E.fixedCam = cardView(E, scene, store.doc); } catch { E.fixedCam = null; } }, tell: (what, n, of) => { boot.part(share(what, n, of)); boot.line.textContent = words(what, n, of); } }); }
  const loading = STILL ? null : createLoading({ scene, store, show: (img, src) => packs.show(img, src), picture: (d) => { const t = TEMPLATES.find((q) => q.name === d.meta?.name); return t?.thumb ? { src: t.thumb, wide: t.wide } : null; }, back: () => { if (scene.wantPlay) { scene.wantPlay = false; loading.waited(); } else scene.stop(); } });
  if (loading) { scene.loader = loading.load; loading.laid = (mode, why) => { if (why === 'world') scene.open(); }; window.__studio.loading = loading; }

  // ------------------------------------------------------------------------------------------------ panels
  const S = { panel: null, group: 'Models', filter: '', find: '', drag: null, n: 0, picture: ['low', 'medium', 'high', 'ultra'].includes(remembered) ? remembered : 'auto' };
  const showPanels = () => { for (const p of document.querySelectorAll('.panel')) p.classList.toggle('open', wide() || p.id === S.panel); for (const b of $('dock').children) if (b.dataset.panel) b.setAttribute('aria-pressed', b.dataset.panel === S.panel); document.body.classList.toggle('sheet', !!S.panel && !wide()); };
  const openPanel = (id) => { S.panel = S.panel === id ? null : id; showPanels(); if (designer?.open && !wide()) requestAnimationFrame(() => { if (designer.open) designer.frame?.(); }); };      // a sheet's own tab closes it again (and who is on the designer's bench is kept in the part that stays free)
  for (const b of $('dock').children) if (b.dataset.panel) b.addEventListener('click', () => openPanel(b.dataset.panel));
  for (const b of document.querySelectorAll('[data-close]')) b.addEventListener('click', () => openPanel(S.panel));
  addEventListener('resize', showPanels); showPanels();

  // ---- Add: everything the catalog holds, by group
  const groups = ['Models', 'Made here', 'Materials', ...GROUPS, 'Sets', 'People', 'Animals'];
  let modeler = null, designer = null, materials = null, recipes = null, bringer = null, grower = null, builder = null;      // (designer answers for the tree’s bench too while that is the one that is open: grower.js eitherBench)
  function renderShelf() {
    if (modeler?.open) return modeler.render();
    if (designer?.open) return designer.render();
    if (materials?.open) return materials.render();
    if (recipes?.open) return recipes.render();
    $('shelfTabs').replaceChildren(...groups.map((g) => el('button', { text: g, role: 'tab', 'aria-pressed': g === S.group, onclick: () => { S.group = g; S.find = ''; $('shelfFind').value = ''; renderShelf(); } })));
    { const row = $('shelfTabs'), on = row.querySelector('[aria-pressed="true"]'); if (on && row.scrollWidth > row.clientWidth) row.scrollLeft = on.offsetLeft - row.offsetLeft - (row.clientWidth - on.offsetWidth) / 2; }      // (the shelf that is open is in sight, however many there are)
    if (S.group === 'Materials') return materials.shelf(S.find);      // (what things are made of, not things: materials.js)
    // a long shelf can be searched: by what a thing is called, and for a model by what NVIDIA's data says it is (a "ladder", a "stool")
    const all = Object.entries(cat.kinds).filter(([, k]) => k.group === S.group), f = S.find.trim().toLowerCase(), found = f ? seek(Object.fromEntries(all), f) : null, shown = found ? found.filter((r) => r[2] === found[0][2]) : all;      // (what holds the most of the words)
    // ...and, when somebody types, what the other shelves have of it
    const more = f ? seek(Object.fromEntries(Object.entries(cat.kinds).filter(([, k]) => k.group && k.group !== S.group)), f) : [], elsewhere = more.filter((r) => r[2] === more[0][2] && (!found?.length || r[2] >= found[0][2])).slice(0, 16), nothing = f && !shown.length;
    $('shelfFindRow').hidden = false; $('shelfFind').placeholder = 'Find anything'; $('shelfNone').hidden = !nothing; $('shelfNone').textContent = nothing ? `Nothing ${elsewhere.length ? 'in ' + S.group : 'here'} is called \u201c${S.find.trim().slice(0, 30)}\u201d.` : '';
    const tile = ([kind, k], i, from) =>
      el('button', { title: 'Add ' + k.label, data: { kind, ...(from === elsewhere ? { else: k.group } : {}) }, onclick: () => addKind(kind) }, k.thumb ? el('img', { src: k.thumb, alt: '', loading: 'lazy' }) : el('div', { class: 'glyph', text: k.label.split(' ').map((w) => w[0]).join('').slice(0, 2).toUpperCase() }), el('span', { text: k.label }));
    $('shelf').replaceChildren(...shown.map(tile), ...(elsewhere.length ? [el('div', { class: 'wide cap', text: shown.length ? 'On other shelves' : 'On another shelf' }), ...elsewhere.map(tile)] : []));
    if (S.group === 'Effects' && recipes) recipes.shelf($('shelf'));      // (pictures that move, and this world's own recipes: particles.js)
    if (S.group === 'Houses' && builder) { $('shelf').prepend(builder.shelf()); return; }
    if (S.group === 'People') {
      // the people of this world: Kawabe's, and the characters designed here (a tile each, pictured as they are); a way to design another
      const fresh = el('button', { class: 'tb btn--primary', type: 'button', id: 'newCharacter', title: 'Design someone: body, face, hair, outfit, what they can do', onclick: () => designer.create() }, el('span', { data: { icon: 'add' } }), 'New character');
      const from = el('select', { class: 'select', id: 'fromPerson', 'aria-label': 'Start a character from one of these', title: 'Start from one of these and change them' }, el('option', { value: '', text: 'Start from\u2026' }), el('option', { value: ':lifelike', text: 'Somebody lifelike' }), ...Object.entries(PEOPLE).map(([id, d]) => el('option', { value: id, text: d.name })));
      from.addEventListener('change', () => { if (from.value === ':lifelike') designer.create({ ...newCharacter('Lifelike person'), lifelike: newLook() }); else if (from.value) designer.create(person(from.value)); });      // (somebody lifelike: a body of the open character kit, shaped by sliders. engine/figure/lifelike.js)
      const row = el('div', { class: 'wide', style: 'display: grid; grid-template-columns: max-content minmax(0, 1fr); gap: 8px' }, fresh, from); mountIcons(row); $('shelf').prepend(row, ...(bringer?.tiles() || []));
      const bare = Object.entries(cat.kinds).filter(([, k]) => k.character && !k.thumb).map(([kind]) => kind);
      if (bare.length && !S.picturing) { S.picturing = true; (async () => { for (const kind of bare) { try { await designer.picture(kind); } catch (err) { console.error(err); } } S.picturing = false; if (S.group === 'People' && !modeler.open && !designer.open && bare.some((kind) => cat.kinds[kind]?.thumb)) renderShelf(); })(); }
      return;
    }
    if (S.group === 'Trees') { grower.shelf($('shelf'), () => { if (S.group === 'Trees' && !modeler.open && !designer.open) renderShelf(); }); return; }
    if (S.group !== 'Made here') return;
    // what was modelled in this world: a tile each (tap to place one; select a placed one to open its model), a way to start a new one
    const fresh = el('button', { class: 'tb btn--primary', type: 'button', id: 'newModel', title: 'Model something new from simple shapes', onclick: () => modeler.create() }, el('span', { data: { icon: 'add' } }), 'New model');
    const from = el('select', { class: 'select', id: 'fromSample', 'aria-label': 'Start a model from a sample', title: 'Start from a sample and change it' }, el('option', { value: '', text: 'From a sample\u2026' }), ...Object.entries(SAMPLES).map(([id, d]) => el('option', { value: id, text: d.name })));
    from.addEventListener('change', () => { if (from.value) modeler.create(sample(from.value)); });
    const row = el('div', { class: 'wide', style: 'display: grid; grid-template-columns: max-content minmax(0, 1fr); gap: 8px' }, fresh, from); mountIcons(row); const out = el('div', { class: 'wide' }, el('button', { class: 'tb', type: 'button', id: 'thingHaven', title: 'A .glb of your own, or one of Poly Haven\u2019s', onclick: () => haven.open('models') }, el('span', { data: { icon: 'folder' } }), 'From a file, or Poly Haven')); mountIcons(out);
    const none = Object.keys(store.doc.models).length || Object.keys(store.doc.things || {}).length ? [] : [el('div', { class: 'wide empty empty--line' }, el('strong', { class: 'empty-title', text: 'Nothing made here yet' }), el('p', { text: 'Model a prop, a vehicle or a building from simple shapes. What you make appears here, ready to place.' }))];
    $('shelf').prepend(row, out, ...none);
    const bare = Object.entries(cat.kinds).filter(([, k]) => k.group === 'Made here' && !k.thumb).map(([kind]) => kind);
    if (bare.length && !S.picturing) { S.picturing = true; (async () => { for (const kind of bare) { try { if (kind.startsWith('thing:')) await thingPicture(kind); else await modeler.picture(kind); } catch (err) { console.error(err); cat.kinds[kind] && (cat.kinds[kind].thumb = cat.kinds[kind].thumb || ''); } } S.picturing = false; if (S.group === 'Made here' && !modeler.open) renderShelf(); })(); }
  }
  // where a new thing goes: on the ground at the middle of the view
  function addKind(kind, at) {
    const c = E.canvas, p = at || scene.onPlane(c.clientWidth / 2, c.clientHeight * (S.panel && !wide() ? 0.33 : 0.5), 0) || [E.cam.tx, 0, E.cam.tz], q = (v) => Math.round(v / 0.05) * 0.05;
    const ax = q(clamp(p[0], -400, 400)), az = q(clamp(p[2], -400, 400)), [op] = store.apply([{ op: 'add', entity: { kind, pos: [ax, +scene.layAt(ax, az, kind).toFixed(3), az] } }], { label: 'Add ' + cat.kinds[kind].label });
    scene.select(op.id); toast(cat.kinds[kind].label + ' added', { id: 'added' }); return op.id;
  }

  // ---- Scene: every thing in the world, in order
  function renderTree() {
    if (modeler?.open) return modeler.render();
    if (designer?.open) return designer.render();
    if (materials?.open) return materials.render();
    if (recipes?.open) return recipes.render();
    const f = S.filter.trim().toLowerCase(), list = store.list().filter((e) => !f || e.name.toLowerCase().includes(f) || e.kind.toLowerCase().includes(f));
    $('count').textContent = `${store.doc.order.length} things`;
    $('tree').replaceChildren(...list.map((e) => el('li', { class: (e.id === scene.selected ? 'sel ' : '') + (e.hidden ? 'off' : '') + (e.locked ? ' locked' : ''), data: { id: e.id } },
      el('button', { class: 'row', onclick: () => { scene.select(e.id); }, ondblclick: () => scene.frame(e.id) }, el('b', { text: e.name }), el('small', { text: cat.kinds[e.kind].label === e.name ? e.kind : cat.kinds[e.kind].label })),
      el('button', { class: 'eye', title: e.hidden ? 'Show' : 'Hide', text: e.hidden ? 'off' : 'on', onclick: () => store.apply([{ op: 'set', id: e.id, path: 'hidden', value: !e.hidden }], { label: (e.hidden ? 'Show ' : 'Hide ') + e.name }) }))));
    $('tree').querySelector('.sel')?.scrollIntoView({ block: 'nearest' });
  }
  $('find').addEventListener('input', (ev) => { S.filter = ev.target.value; renderTree(); });
  $('shelfFind').addEventListener('input', (ev) => { S.find = ev.target.value; renderShelf(); });

  // ---- Inspect: the selected thing, or the world when nothing is selected
  const hex = (c) => '#' + c.map((v) => Math.round(clamp(v, 0, 1) * 255).toString(16).padStart(2, '0')).join(''), unhex = (h) => [1, 3, 5].map((i) => +(parseInt(h.slice(i, i + 2), 16) / 255).toFixed(3));
  // one row of the inspector for a field of a given type. set(value, done): done is true when the person has finished changing it
  function field(label, fld, value, set) {
    const id = 'f' + (++S.n), row = el('div', { class: 'f' }, el('label', { for: id, text: label, title: label }));
    const n = (v, i) => { const inp = el('input', { type: 'number', id: i == null || i === 0 ? id : null, value: num(v), step: fld.step || (fld.t === 'int' ? 1 : 0.05), min: Number.isFinite(fld.min) ? fld.min : null, max: Number.isFinite(fld.max) ? fld.max : null, 'aria-label': i == null ? label : `${label} ${'xyz'[i]}`, inputmode: 'decimal' }); return inp; };
    if (fld.t === 'num' || fld.t === 'int') {
      const inp = n(value), ranged = Number.isFinite(fld.min) && Number.isFinite(fld.max) && (fld.max - fld.min) / (fld.step || 1) <= 4000;
      const push = (v, done) => { if (v === '' || !Number.isFinite(+v)) return; set(+v, done); };
      inp.addEventListener('input', () => { push(inp.value, false); if (rng) rng.value = inp.value; }); inp.addEventListener('change', () => push(inp.value, true));
      const rng = ranged ? el('input', { type: 'range', min: fld.min, max: fld.max, step: fld.step || 1, value: value, 'aria-label': label + ' slider' }) : null;
      if (rng) { rng.addEventListener('input', () => { inp.value = num(rng.value); push(rng.value, false); }); rng.addEventListener('change', () => push(rng.value, true)); row.append(el('div', { class: 'pair' }, rng, inp)); } else row.append(inp);
      if (fld.unit) row.firstChild.textContent = `${label} (${fld.unit})`;
    } else if (fld.t === 'vec3' || fld.t === 'vec2') {
      const ins = value.map((v, i) => n(v, i)), read = (done) => { const out = ins.map((x) => +x.value); if (out.every(Number.isFinite)) set(out, done); };
      for (const x of ins) { x.addEventListener('input', () => read(false)); x.addEventListener('change', () => read(true)); } row.append(el('div', { class: fld.t === 'vec3' ? 'v3' : 'v2' }, ...ins));
      if (fld.unit) row.firstChild.textContent = `${label} (${fld.unit})`;
    } else if (fld.t === 'color') { const c = el('input', { type: 'color', id, value: hex(value) }); c.addEventListener('input', () => set(unhex(c.value), false)); c.addEventListener('change', () => set(unhex(c.value), true)); row.append(c); }
    else if (fld.t === 'pick') { const s = el('select', { id }, ...fld.options.map((o) => el('option', { value: o, text: fld.labels?.[o] || o, selected: o === value }))); s.addEventListener('change', () => set(s.value, true)); row.append(s); }
    else if (fld.t === 'bool') { const c = el('input', { type: 'checkbox', id, checked: !!value }); c.addEventListener('change', () => set(c.checked, true)); row.append(c); }
    else if (fld.options) { const own = Object.entries(store.doc.particles || {}), names = [...own.map(([k, r]) => [k, r.name + ' (yours)']), ...fld.options.map((o) => [o, o])], s = el('select', { id }, ...(names.some(([o]) => o === value) ? [] : [[value, value + ' (not here)']]).concat(names).map(([o, t]) => el('option', { value: o, text: t, selected: o === value }))); s.addEventListener('change', () => set(s.value, true)); row.append(s, ...(store.doc.particles?.[value] ? [el('button', { class: 'tb btn--quiet', type: 'button', text: 'Open the recipe', onclick: () => recipes.enter(value) })] : [])); }      // one of a list that the world can add to: a recipe for what a thing gives off
    else if (fld.t === 'line') row.append(el('span', { class: 'hint', id, text: `${value.length} ${fld.per > 2 ? 'spots' : 'places'} on the ground` }));      // (moved in the view: builder.js)
    else if (fld.page) { row.classList.add('field--stack'); row.append(...window.__studio.maths.row(id, value, set, scene.selected)); }      // a page of maths (maths.js)
    else if (fld.lines) { const t = el('textarea', { id, class: 'textarea', rows: fld.lines, maxlength: fld.max || 2000, spellcheck: 'false' }); t.value = value ?? ''; t.addEventListener('change', () => set(t.value, true)); row.classList.add('field--stack'); row.append(t); }      // text of several lines
    else { const t = el('input', { type: 'text', id, value: value ?? '', maxlength: fld.max || 200 }); t.addEventListener('change', () => set(t.value, true)); row.append(t); }
    return row;
  }
  const setPicture = (v) => { S.picture = v; try { localStorage.setItem(QKEY, v); } catch { /* nothing is kept; the choice still holds for this visit */ } E.setQuality(v); renderInspect(); };      // how fine a picture, chosen by hand
  let fromInspector = false;
  const change = (id, path, label) => (value, done) => { fromInspector = true; try { store.apply([{ op: 'set', id, path, value }], { label, merge: `insp:${id}:${path}` }); if (done) store.mark(); } catch (err) { toast(err); } fromInspector = false; };
  // Music of your own, in place of a style: a whole audio file (made in Pulse Studio and exported, say), kept in this browser.
  const ownMusic = (s, set) => { const sel = el('select', { class: 'select', id: 'ownTrack', 'aria-label': 'Your own track' }), note = el('p', { class: 'hint', id: 'ownNote', text: '' });
    const fill = async () => { const list = await tracks.list(), here = list.some((t) => t.name === s.sound.track);
      sel.replaceChildren(el('option', { value: '', text: 'None: play the style' }), ...list.map((t) => el('option', { value: t.name, text: `${t.name} (${(t.bytes / 1048576).toFixed(1)} MB)` })), ...(s.sound.track && !here ? [el('option', { value: s.sound.track, text: s.sound.track + ' (not on this device)' })] : [])); sel.value = s.sound.track || '';
      note.textContent = s.sound.track && !here ? 'This world asks for a track this device does not have, so the style is played instead.' : ''; };
    sel.addEventListener('change', () => { set('sound.track')(sel.value, true); if (hearing) hearNow(); }); fill();
    return el('div', { class: 'own' }, el('p', { class: 'hint', text: 'Or play a track of your own in place of the style. Make one in Pulse Studio, export it as a file, and bring the file in. It is kept in this browser only: a device without the file plays the style.' }),
      el('div', { class: 'row' }, sel), el('div', { class: 'row' }, el('button', { class: 'tb', type: 'button', id: 'bTrack', text: 'Bring in a file', onclick: () => $('trackFile').click() }), el('a', { class: 'tb btn--quiet', href: 'https://pulse.ruv.io/', target: '_blank', rel: 'noopener noreferrer', text: 'Open Pulse Studio' })), note, scoreUI.block(), pulseBlock()); };
  // Music written down: the world's own score (studio/score.js)
  // music written by hand (beats.js): while it listens to the bar that is open, that bar is what plays; closed, the world sounds as it did (or not at all)
  // the page of maths is fetched when somebody first looks at a thing that has one
  // surfaces and skies from Poly Haven or from files: fetched when somebody first wants them (haven.js)
  let havenIs = null; const haven = window.__studio.haven = { load: () => (havenIs ||= import('./haven.js').then((m) => m.createHaven({ el, toast, store, materials, place: (kind) => { panel(null); addKind(kind); return scene.selected; }, low: () => E.LOW }))), open: (tab, t) => haven.load().then((H) => { H.open(tab, t); return H; }).catch(toast), take: (files, t, o) => haven.load().then((H) => H.take(files, t, o)).catch(toast) };
  // what a thing from a file looks like, for its tile
  const thingPicture = async (kind) => { const k = cat.kinds[kind], id = kind.slice(6), t = store.doc.things?.[id]; if (!k || !t || k.thumb) return k?.thumb || null; const f = thingFile(id, t); E.assets.give(f, () => unpackThing(t)); return (k.thumb = await E.modelPicture(f)); };
  const maths = window.__studio.maths = { on: false, load: () => (maths.coming ||= import('./maths.js').then((m) => { const M = createM(m); return M; })), row: (id, value, set, eid) => { const box = el('div', { class: 'maths-row' }); maths.load().then((M) => box.replaceChildren(...M.row(id, value, set, eid)), (e) => toast(e)); return [box]; }, open: (id, set) => maths.load().then((M) => M.open(id, set)) }, createM = (m) => { const M = m.createMathsEditor({ el, store, toast }); window.__studio.maths = M; return M; };
  const beats = createBeats({ el, store, audio, toast, change: (ops, opts) => store.apply(ops, opts), listening: (bar) => { if (bar) { audio.setVolumes({ music: store.doc.settings.sound.musicVolume }); audio.playMusic('score', { score: bar }); } else if (hearing && scene.mode !== 'play') hearNow(); else if (scene.mode !== 'play') audio.stopMusic(0.3); } }); store.on(() => beats.again()); window.__studio && (window.__studio.beats = beats);
  const scoreUI = createScoreUI({ el, field, store, toast, save: saveFile, byHand: (part) => beats.open(part), change: (ops, opts, quiet) => { fromInspector = !!quiet; try { store.apply(ops, opts); } finally { fromInspector = false; } }, heard: () => { if (hearing) hearNow(); } }); document.body.append(scoreUI.file);
  // Where there is a server to ask through, Pulse can be given a direction from here (studio/pulse.js). One block for a world:
  // it is put back as it is each time this panel is drawn, so what the person typed stays.
  let pulse = null; const pulseBlock = () => { if (!pulse) pulse = createPulse({ ask: cloud ? cloud.pulse : { local: true, plan: async (a) => localPlan(a) }, doc: () => store.doc, styles: MUSIC_STYLES }); else pulse.refresh(); return pulse.el; };
  $('trackFile').addEventListener('change', async (ev) => { const file = ev.target.files && ev.target.files[0]; ev.target.value = ''; if (!file) return; const name = await tracks.put(file, 'file');
    if (!name) { toast('It must be an audio file of 40 MB or less.', { kind: 'bad', title: 'That file could not be brought in' }); return; }
    if (cloud && cloud.state().project) cloud.putTrack(file, name).then((a) => { if (a) toast('The track is kept with the project, so it plays on other devices too.', { kind: 'good', icon: 'music', ms: 3200 }); });      // with the project, so that it plays elsewhere and in the published game
    store.apply([{ op: 'set', id: 'world', path: 'settings.sound.track', value: name }], { label: 'Use your own track' }); store.mark(); toast(tracks.kept ? `Brought in ${name}` : `Brought in ${name}. This browser would not keep it, so it will play until the page is closed.`, { kind: tracks.kept ? 'good' : 'warn', icon: 'music', ms: 3200 }); if (hearing) hearNow(); renderInspect(); });
  const worldTabs = createWorldTabs({ el }), techniques = createTechniques({ E, el, toast });
  const groomer = window.__studio.groomer = createGroomer({ E, store, scene, el, toast, refresh: () => renderInspect(), begun: () => { if (!wide()) { S.panel = null; showPanels(); } } });      // the grass brush
  const warnLine = (p) => el('p', { class: 'hint bad', text: p.text.replace(/^[^:]*: /, '').replace(/^./, (c) => c.toUpperCase()) + '.' });
  function refreshWarns() { const e = scene.selected && store.get(scene.selected); if (!e || modeler?.open || designer?.open || materials?.open) return; const wrong = checkGame(store.doc).filter((p) => p.id === e.id); for (const box of $('insp').querySelectorAll('.comp > .warns')) box.replaceChildren(...wrong.filter((p) => p.comp === box.parentElement.dataset.comp).map(warnLine)); }
  function renderInspect() {
    if (modeler?.open) return modeler.render();
    if (designer?.open) return designer.render();
    if (materials?.open) return materials.render();
    if (recipes?.open) return recipes.render();
    const e = scene.selected && store.get(scene.selected), box = $('insp'); S.n = 0;
    if (!e) {
      const s = store.doc.settings, set = (key) => change('world', 'settings.' + key, 'Change ' + SETTINGS[key].label.toLowerCase());
      box.replaceChildren(el('p', { class: 'none', text: 'Nothing is selected, so this is the world itself. Tap a thing to inspect it.' }),
        el('fieldset', {}, el('legend', { class: 'cap', text: 'Sky and ground' }), ...['hour', 'ground.type', 'ground.soft', ...(s.ground.soft && s.ground.soft !== 'none' ? ['ground.softDeep'] : []), 'ground.size', 'ground.grass', 'gravity'].map((k) => field(SETTINGS[k].label, SETTINGS[k], getPath(s, k.split('.')), set(k)))),
        el('fieldset', {}, el('legend', { class: 'cap', text: 'Land' }), el('p', { class: 'hint', text: 'Hills, a river valley, an island. The middle stays level, and things already placed keep their height above the ground.' }), ...['ground.land', 'ground.relief', 'ground.scale', 'ground.level', ...(s.ground.land === 'bay' ? ['ground.deep'] : []), 'ground.seed', 'ground.water'].map((k) => field(SETTINGS[k].label, SETTINGS[k], getPath(s, k.split('.')), set(k)))),
        // a creative style: one tap changes how the whole picture is finished, in one step of Undo (engine/render/styles.js)
        el('fieldset', { id: 'styleSet' }, el('legend', { class: 'cap', text: 'Style' }), el('p', { class: 'hint', id: 'styleAbout', text: (STYLES[s.look.style] || STYLES.plain).about + (E.tier === 'minimal' && s.look.style !== 'plain' ? ' This device is drawing without a graphics card, and styles are left off there.' : '') }),
          el('div', { class: 'cluster', id: 'styles', role: 'group', 'aria-label': 'Style' }, ...STYLE_IDS.map((id) => el('button', { class: 'tb', type: 'button', data: { style: id }, 'aria-pressed': String(s.look.style === id), title: STYLES[id].about, text: STYLES[id].label, onclick: () => { if (store.doc.settings.look.style !== id) change('world', 'settings.look.style', `Style: ${STYLES[id].label}`)(id, true); renderInspect(); } }))),
          s.look.style === 'plain' ? null : field(SETTINGS['look.styleAmount'].label, SETTINGS['look.styleAmount'], s.look.styleAmount, set('look.styleAmount'))),
        el('fieldset', {}, el('legend', { class: 'cap', text: 'Look' }), ...['look.fog', 'look.autumn', 'look.snow', 'look.living', 'look.blossom'].map((k) => field(SETTINGS[k].label, SETTINGS[k], getPath(s, k.split('.')), set(k)))),
        ...SECTIONS.filter((q) => !q.when || q.when(s)).map((q) => { const own = q.extra ? q.extra({ el, store, scene, set, settings: s, toast, refresh: renderInspect, E, materials, haven: haven.open }) : null, rows = (keys) => (typeof keys === 'function' ? keys(s, store.doc) : keys || []).map((k) => field(SETTINGS[k].label, SETTINGS[k], getPath(s, k.split('.')), set(k)));
          return el('fieldset', { id: 'set-' + q.id, data: { tab: q.tab || 'look' } }, el('legend', { class: 'cap', text: q.legend }), q.hint ? el('p', { class: 'hint', text: typeof q.hint === 'function' ? q.hint(s, store.doc) : q.hint }) : null, q.first ? own : null, ...rows(q.keys), ...rows(q.tail), q.first ? null : own); }),
        el('fieldset', {}, el('legend', { class: 'cap', text: 'Game' }), el('p', { class: 'hint', text: GOALS[s.game.goal] || '' }), ...['game.goal', 'game.target', 'game.time', ...(s.game.goal === 'race' ? ['game.clock'] : []), 'game.lives', 'game.turns', 'game.balance', 'game.saves', 'game.fall', 'game.title', 'game.brief', 'game.by', ...(s.game.goal === 'quest' ? ['game.quest'] : []), ...(Object.values(store.doc.entities).some((e) => e.c?.surf) ? ['game.goals', 'game.next'] : []), ...(s.game.goal === 'grow' ? ['game.people', 'game.food', 'game.wood', 'game.stone'] : [])].map((k) => field(SETTINGS[k].label, SETTINGS[k], getPath(s, k.split('.')), k === 'game.goal' ? (v, done) => { set(k)(v, done); renderInspect(); } : set(k)))),
        el('fieldset', { id: 'soundSet' }, el('legend', { class: 'cap', text: 'Sound' }), el('p', { class: 'hint', text: 'Music writes itself in the style you pick, and the tune number changes the notes. The air is what the place sounds like. Both are heard when the game is played.' }),
          ...['sound.music', 'sound.tune', 'sound.musicVolume', 'sound.air', 'sound.airVolume', 'sound.effects'].map((k) => field(SETTINGS[k].label, SETTINGS[k], getPath(s, k.split('.')), set(k))),
          el('div', { class: 'row' }, el('button', { class: 'tb', id: 'bHear', type: 'button', 'aria-pressed': String(hearing), text: hearing ? 'Stop' : 'Hear it', onclick: () => { hear(!hearing); renderInspect(); } }), ...['coin', 'jump', 'hit', 'win'].map((n) => el('button', { class: 'tb btn--quiet', type: 'button', text: n, title: 'Hear the sound of: ' + n, onclick: () => { audio.unlock(); audio.setVolumes({ effects: s.sound.effects }); setTimeout(() => audio.play(n), audio.ready() ? 0 : 250); } }))),
          ownMusic(s, set)),
        el('fieldset', {}, el('legend', { class: 'cap', text: 'Picture on this device' }), el('p', { class: 'hint', text: `How finely the picture is finished. Minimal is for a computer with no graphics card; low suits phones; high adds steadier edges, light through the mist and depth of field; ultra wants a strong graphics card. Drawing with ${E.backend === 'webgpu' ? 'WebGPU' : 'WebGL 2'}${E.SOFT ? ', on the processor: no graphics card was found, so the picture is kept to what a processor can draw' : ''}.${S.picture === 'auto' && !E.SOFT ? ` Auto has it at ${E.tier} now, and moves it when frames run long or there is room to spare.` : ''}` }),
          field('Quality', { t: 'pick', options: ['auto', 'minimal', 'low', 'medium', 'high', 'ultra'] }, S.picture, (v) => setPicture(v)),
          field('Motion blur, where a world has it', { t: 'bool' }, E.motion !== false, (v) => scene.setMotionBlur(v))),
        techniques.section(),
        el('fieldset', {}, el('legend', { class: 'cap', text: 'Camera in play' }), ...['camera.mode', 'camera.dist', 'camera.pitch', 'camera.yaw'].map((k) => field(SETTINGS[k].label, SETTINGS[k], getPath(s, k.split('.')), set(k)))),
        el('fieldset', {}, el('legend', { class: 'cap', text: 'Controls in play' }), el('p', { class: 'hint', id: 'iControls', text: controlsText(store.doc, E.input.pad.on ? 'pad' : E.input.touch ? 'touch' : 'keys') || 'Nobody is played in this world, so there is nothing to steer.' }),
          el('div', { class: 'cluster' }, el('button', { class: 'tb', id: 'bControls', type: 'button', text: 'Set up a controller', title: 'What a game controller\u2019s buttons do, how it feels, and where the touch controls sit', onclick: () => pads.open(E.input.touch && !E.input.pad.on ? 'touch' : 'pad') }), el('button', { class: 'tb', id: 'bScreenHere', type: 'button', text: 'Design the screen', title: 'What the game shows, where its buttons stand, and its keys', onclick: () => { S.panel = null; showPanels(); screenTool.open(); } }))));
      worldTabs.arrange(box); return;
    }
    const k = cat.kinds[e.kind], F = (path, label, fld, v) => field(label, fld, v, change(e.id, path, `Change ${label.toLowerCase()} of ${e.name}`));
    const place = el('fieldset', {}, el('legend', { class: 'cap', text: 'Place' }), F('name', 'Name', { t: 'text', max: 80 }, e.name), F('pos', 'Position', { t: 'vec3', step: 0.05, unit: 'm' }, e.pos), F('rot.1', 'Turn', { t: 'num', min: -180, max: 180, step: 1, unit: '\u00b0' }, e.rot[1]),
      F('rot.0', 'Tip', { t: 'num', min: -180, max: 180, step: 1, unit: '\u00b0' }, e.rot[0]), F('rot.2', 'Lean', { t: 'num', min: -180, max: 180, step: 1, unit: '\u00b0' }, e.rot[2]), k.scalable ? F('scale', 'Scale', { t: 'num', min: 0.05, max: 10, step: 0.05 }, e.scale) : null,
      field('Locked', { t: 'bool' }, e.locked, (v) => change(e.id, 'locked', (v ? 'Lock ' : 'Unlock ') + e.name)(v, true)),
      field('Hidden', { t: 'bool' }, e.hidden, (v) => { change(e.id, 'hidden', (v ? 'Hide ' : 'Show ') + e.name)(v, true); renderInspect(); }), e.hidden ? el('p', { class: 'hint', id: 'hiddenNote', text: 'Hidden: it is not drawn here, and it is in no game unless something brings it (a Trigger, a Pickup, a defeat or a word that “brings” a thing of this name).' }) : null);
    const seg = k.figure ? null : el('div', { class: 'f' }, el('span', { class: 'l', text: 'Body' }), el('div', { class: 'seg' }, ...[['dynamic', 'Loose'], ['fixed', 'Fixed'], ['none', 'Ghost']].map(([v, t]) => el('button', { text: t, 'aria-pressed': e.body === v, title: v === 'dynamic' ? 'Falls and can be pushed' : v === 'fixed' ? 'Solid and never moves' : 'Nothing collides with it', onclick: () => change(e.id, 'body', `Make ${e.name} ${t.toLowerCase()}`)(v, true) }))));
    const own = Object.keys(k.params).length ? el('fieldset', {}, el('legend', { class: 'cap', text: k.label }), ...Object.entries(k.params).filter(([, fld]) => !fld.hide).map(([name, fld]) => (fld.surfaces && materials ? materials.row(e, name, fld) : F('p.' + name, fld.label || name[0].toUpperCase() + name.slice(1), fld, e.p[name])))) : null;
    const d = k.asset && manifest.assets[k.asset], facts = d ? el('fieldset', {}, el('legend', { class: 'cap', text: 'As its maker gave it' }), el('dl', { class: 'facts' },
      ...[['Mass', d.mass >= 1 ? num(d.mass, 2) + ' kg' : num(d.mass * 1000, 0) + ' g'], ['Friction', num(d.friction, 2)], ['Bounce', num(d.restitution, 2)], ['Size', d.size.map((v) => num(v, 2)).join(' \u00d7 ') + ' m'], ['Mesh', d.triangles.toLocaleString('en-US') + ' triangles'], ['Class', (d.wikidata_class || '') + (d.wikidata_qcode ? ' ' + d.wikidata_qcode : '')]].flatMap(([a, b]) => [el('dt', { text: a }), el('dd', { text: b })])),
      el('p', { class: 'credit', text: d.credit ? d.credit + '.' : `NVIDIA SimReady asset ${d.source}. \u00a9 NVIDIA Corporation, CC BY 4.0. Converted and simplified for the web.` })) : null;
    // behaviours: what the thing does in play. Each is a card of its settings; the list below adds one.
    const wrong = checkGame(store.doc).filter((p) => p.id === e.id);      // names in its behaviours that nothing answers to (kept up to date as they are typed: refreshWarns)
    const cards = Object.entries(e.c).filter(([name]) => cat.components[name]).map(([name, vals]) => { const def = cat.components[name]; return el('div', { class: 'comp', data: { comp: name } },
      el('header', {}, el('strong', { text: def.label }), el('button', { class: 'x', title: 'Remove ' + def.label, 'aria-label': 'Remove ' + def.label, text: '\u00d7', onclick: () => store.apply([{ op: 'set', id: e.id, path: 'c.' + name, value: null }], { label: `Remove ${def.label.toLowerCase()} from ${e.name}` }) })),
      el('p', { class: 'hint', text: def.note }), ...Object.entries(def.params).filter(([, fld]) => !fld.hide).map(([key, fld]) => field(key[0].toUpperCase() + key.slice(1), fld, vals[key], change(e.id, `c.${name}.${key}`, `Change ${key} of ${e.name}`))),
      el('div', { class: 'warns', role: 'status' }, ...wrong.filter((p) => p.comp === name).map(warnLine))); });
    const free = Object.entries(cat.components).filter(([name, def]) => !(name in e.c) && (!def.for || e.kind.startsWith(def.for + ':')) && (!def.needs || def.needs.some((n) => n in e.c)));      // (needs: only beside one of these)
    const add = el('select', { id: 'addComp', 'aria-label': 'Add a behaviour' }, el('option', { value: '', text: 'Add a behaviour\u2026' }), ...free.map(([name, def]) => el('option', { value: name, text: def.label })));
    add.addEventListener('change', () => { const name = add.value; if (name) store.apply([{ op: 'set', id: e.id, path: 'c.' + name, value: {} }], { label: `Add ${cat.components[name].label.toLowerCase()} to ${e.name}` }); });
    const acts = el('fieldset', {}, el('legend', { class: 'cap', text: 'Behaviours' }), ...cards, add);
    const made = k.model ? el('fieldset', {}, el('legend', { class: 'cap', text: 'Model' }), el('p', { class: 'hint', text: 'Made in this world from simple shapes. Changing the model changes every one placed from it.' }), el('button', { class: 'tb', id: 'editModel', text: 'Open the model', onclick: () => modeler.enter(k.model) })) : null;
    const who = k.character ? bringer?.about(k.character) || el('fieldset', {}, el('legend', { class: 'cap', text: 'Character' }), el('p', { class: 'hint', text: 'Designed in this world. Changing the character changes everyone placed as them.' }), el('button', { class: 'tb', id: 'editCharacter', text: 'Open the character', onclick: () => designer.enter(k.character) })) : null;
    const ruled = builder?.inspect(e, k);
    const grown = /^tree:/.test(e.kind) && e.kind !== 'tree:wood' ? el('fieldset', {}, el('legend', { class: 'cap', text: 'Tree' }), el('p', { class: 'hint', text: k.tree ? 'Grown in this world. Changing the tree changes every one planted from it.' : 'Grown from its seed. Make it your own to change its crown and its habit.' }), el('button', { class: 'tb', id: 'editTree', text: k.tree ? 'Open the tree' : 'Make it your own', onclick: () => (k.tree ? grower.enter(k.tree) : grower.adopt(e.id)) })) : null;
    box.replaceChildren(place, ...(ruled ? [ruled] : []), ...(made ? [made] : []), ...(who ? [who] : []), ...(grown ? [grown] : []), ...(seg ? [el('fieldset', {}, el('legend', { class: 'cap', text: 'Physics' }), seg)] : []), ...(own ? [own] : []), acts, ...(facts ? [facts] : []));
  }

  // ---- the bar, the selection's actions, the menu
  const refresh = () => { $('bUndo').disabled = !store.undoStack.length; $('bRedo').disabled = !store.redoStack.length; $('bUndo').title = store.undoStack.length ? 'Undo: ' + store.undoStack[store.undoStack.length - 1].label : 'Nothing to undo'; if (document.activeElement !== $('name')) $('name').value = store.doc.meta.name; $('acts').hidden = designer?.open ? true : modeler?.open ? !modeler.sel : !scene.selected || scene.mode !== 'edit'; };
  const undo = () => { const s = store.undo(); if (s) toast('Undone: ' + s.label, { id: 'step', icon: 'undo' }); }, redo = () => { const s = store.redo(); if (s) toast('Redone: ' + s.label, { id: 'step', icon: 'redo' }); };
  $('bUndo').addEventListener('click', undo); $('bRedo').addEventListener('click', redo);
  $('name').addEventListener('change', () => store.apply([{ op: 'set', id: 'world', path: 'meta.name', value: $('name').value || 'Untitled world' }], { label: 'Rename the world' }));
  const remove = () => { const e = scene.selected && store.get(scene.selected); if (!e) return; store.apply([{ op: 'remove', id: e.id }], { label: 'Delete ' + e.name }); toast(e.name + ' deleted', { undo: true, icon: 'delete' }); };
  const copy = () => { const e = scene.selected && store.get(scene.selected); if (!e) return; const d = clone(e); delete d.id; d.pos = [e.pos[0] + 0.6, e.pos[1], e.pos[2] + 0.6]; const [op] = store.apply([{ op: 'add', entity: d }], { label: 'Duplicate ' + e.name }); scene.select(op.id); };
  $('aDelete').addEventListener('click', () => (modeler.open ? modeler.remove() : remove())); $('aCopy').addEventListener('click', () => (modeler.open ? modeler.duplicate() : copy())); $('aFocus').addEventListener('click', () => (modeler.open ? modeler.frame() : scene.frame(scene.selected)));
  // Set down: onto the shelf or table top beneath it, if it is above one, and else onto the ground. Lift a carton over a rack, press this, and it stands on the shelf.
  $('aGround').addEventListener('click', () => { const e = store.get(scene.selected); if (!e) return; const r = scene.restAt(e.pos[0], e.pos[2], e.pos[1], e.id);
    store.apply([{ op: 'set', id: e.id, path: 'pos.1', value: +(r.y + (r.on ? 0.002 : 0)).toFixed(3) }, { op: 'set', id: e.id, path: 'rot', value: [0, e.rot[1], 0] }], { label: r.on ? `Set ${e.name} down on ${r.on.name}` : `Set ${e.name} on the ground` }); if (r.on) toast(`On ${r.on.name}.`, { ms: 1600, icon: 'ground', id: 'down' }); });
  let renderLearn = () => {};
  let notices = { eased() {}, kept() {}, cloud() {} };      // (what is told of their own accord: made further down, once there is a chat and lessons to speak of)
  // (what the governor did to the quality, for the report below: the last few moves, in order)
  const eased = [], WHY = { slow: 'frames ran long', pace: 'that bought nothing, so it was given back', back: 'it ran long there', room: 'there was room to spare' };
  E.onEase = (d) => { notices.eased(d); eased.push(d); if (eased.length > 6) eased.shift(); if (!scene.selected && scene.mode === 'edit') renderInspect(); };
  // What this page is and what it is drawing with, in lines a person can copy and send when something will not load.
  const about = () => {
    const B = E.three.renderer.backend, lines = []; let gpu = '';
    try { const i = B.device && B.device.adapterInfo; if (i) gpu = [i.vendor, i.architecture, i.device, i.description].filter(Boolean).join(' '); else if (B.gl) { const x = B.gl.getExtension('WEBGL_debug_renderer_info'); gpu = x ? String(B.gl.getParameter(x.UNMASKED_RENDERER_WEBGL)) : ''; } } catch { gpu = ''; }
    lines.push(`Arcadia studio, ${RELEASE}.`);
    lines.push(`Drawing with ${E.backend === 'webgpu' ? 'WebGPU' : 'WebGL 2'}, quality ${E.tier}${E.LOW ? ' (this device is treated as a phone)' : ''}${gpu ? `, on ${gpu.slice(0, 90)}` : ''}${E.SOFT ? ' (no graphics card: the processor draws it)' : ''}.`);
    { const g = E.quality;      // (on a processor: the coarse picture's size and cost, which is what is waited for; the sharp one is drawn once nothing moves)
      if (E.SOFT && g.w) lines.push(`A frame takes about ${Math.round(g.cost || E.frameMs)} ms. Drawn ${Math.floor(g.w / g.n)} by ${Math.floor(g.h / g.n)} while anything moves, and with every pixel once it is still.`);
      else lines.push(`A frame takes about ${Math.round(E.frameMs)} ms, drawn at ${E.canvas.width} by ${E.canvas.height}.`); }
    if (E.shown) lines.push(`${E.shown} pictures finished${E.frames - E.shown > 200 ? `, and ${E.frames - E.shown} asked for since` : ''}.`);
    if (eased.length) lines.push(`The page moved the quality itself: ${eased.map((d) => `to ${d.tier} (${WHY[d.why] || d.why})`).join(', then ')}.`);
    lines.push(`Screen ${innerWidth} by ${innerHeight} at ${+(devicePixelRatio || 1).toFixed(2)}x${navigator.deviceMemory ? `; ${navigator.deviceMemory} GB of memory reported` : ''}.`);
    try { const m = E.three.renderer.info.memory, heap = performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1048576) : 0;      // (what the page is holding: the first thing to look at when a phone gives up)
      lines.push(`Holding ${m.textures} pictures${m.texturesSize ? ` (${Math.round(m.texturesSize / 1048576)} MB)` : ''} and ${m.geometries} meshes on the graphics card${heap ? `; ${heap} MB of script memory` : ''}.`); } catch { /* a renderer that does not say */ }
    if (DRAW.why === 'fell' || DRAW.why === 'apple' || DRAW.why === 'chosen') lines.push({ fell: 'WebGL 2, because a game stopped here while WebGPU was drawing it.', apple: 'WebGL 2 first, as on every iPhone and iPad.', chosen: 'Drawn that way because it was chosen here.' }[DRAW.why]);
    if (DRAW.run) lines.push(`The game before this one (${DRAW.run.world || 'unnamed'}, drawn with ${DRAW.run.api === 'webgpu' ? 'WebGPU' : 'WebGL 2'}) ${DRAW.run.stalled ? 'stopped drawing' : 'ended without being stopped'}.`);
    if (E.failed) lines.push(`Drawing is failing: ${E.failed}.`);
    if (E.lost) lines.push(`The graphics card let go of this page: ${E.lost.api}${E.lost.message ? `, ${E.lost.message}` : ''}${E.lost.reason ? ` (${E.lost.reason})` : ''}.`);
    const places = store.list().filter((e) => e.kind.startsWith('set:') && !e.hidden).map((e) => { const n = e.kind.slice(4), p = E.sets.progress(n);
      return `${manifest.sets?.[n]?.label || n}: ${E.sets.ready(n) ? `here${E.sets.get(n)?.half ? ', its tiling pictures at half size' : ''}` : scene.held().includes(n) ? 'held back, not fetched' : p && p.stage === 'failed' ? `could not be fetched (${String(p.error).replace(/^.*\//, '')})` : p ? `arriving, ${p.got} of ${p.of} files` : 'not asked for'}`; });
    lines.push(`World: ${store.doc.meta?.name || 'unnamed'}, ${store.list().length} things${places.length ? '. ' + places.join('; ') : ''}.`);
    if (FAULTS.length) lines.push(`Last faults: ${FAULTS.join(' | ')}`);
    lines.push(navigator.userAgent); return lines.join('\n');
  };
  $('mAboutCopy').addEventListener('click', async () => { const text = about(); try { await navigator.clipboard.writeText(text); toast('Copied. Paste it wherever you are asking for help.', { kind: 'good', icon: 'copy', ms: 3200 }); } catch { const r = document.createRange(); r.selectNodeContents($('mAbout')); const sel = getSelection(); sel.removeAllRanges(); sel.addRange(r); toast('Could not copy it for you: it is selected, so copy it by hand.', { kind: 'warn', icon: 'copy', ms: 4200 }); } });
  const menu = (on) => { $('menu').hidden = !on; E.input.active = !on; if (on) { for (const im of $('mNew').querySelectorAll('img[data-src]')) { packs.show(im, im.dataset.src); delete im.dataset.src; } $('mAbout').textContent = about(); E.input.release(); renderLearn(); if (cloud && cloud.state().signedIn) cloud.projects(); $('mNote').textContent = 'Your world is kept in this browser as you work. Copy it as text to move it elsewhere.'; $('mClose').focus(); } };
  $('bMenu').addEventListener('click', () => menu(true)); $('mClose').addEventListener('click', () => menu(false)); $('menu').addEventListener('pointerdown', (ev) => { if (ev.target === $('menu')) menu(false); });
  let together = null; const startFrom = (id, change = null) => { const t = TEMPLATES.find((x) => x.id === id); if (!t) return; scene.unhold(); menu(false);      // (a world picked by hand is fetched: nothing is held back from someone who asked for it)
    const make = () => { const d = t.make(cat); if (change) change(d); store.replace(d); together?.opened(change ? null : t.id); if (!loading) scene.open(); swapped('Started from ' + t.name); }; return loading?.open ? loading.open({ name: t.name, src: t.thumb || '', wide: t.wide }, make) : make(); };
  $('mNew').replaceChildren(...TEMPLATES.map((t) => el('button', { class: 'tb', data: { new: t.id }, title: t.blurb, onclick: () => startFrom(t.id) }, t.thumb ? el('img', { data: { src: t.thumb }, alt: '', loading: 'lazy' }) : el('span'), t.name)));      // (their pictures are asked for when the menu first opens: a closed dialog stays laid out, and a game exported by itself has no such pictures to give)
  $('mCopy').addEventListener('click', async () => { const text = JSON.stringify(store.doc); $('mText').value = text; try { await navigator.clipboard.writeText(text); toast(`Copied (${(text.length / 1024).toFixed(1)} KB)`, { kind: 'good', icon: 'copy' }); } catch { $('mText').select(); toast('The clipboard refused. The world is in the box, selected: copy it by hand.', { kind: 'warn', icon: 'copy' }); } });
  const loadText = (text, what = 'That text') => { const no = (why) => { toast(why, { kind: 'bad', title: `${what} is not a world`, id: 'load' }); return false; }; let d; try { d = JSON.parse(text); } catch { return no('It could not be read as JSON. Copy a world as text, or save one as a file, and load that.'); } const r = repair(d, cat); if (!r.doc.order.length) return no('It holds nothing this studio can build.'); toast.close('load'); store.replace(r.doc); scene.open(); menu(false); swapped(r.problems.length ? `Loaded, with ${r.problems.length} thing${r.problems.length > 1 ? 's' : ''} mended` : 'Loaded', { kind: 'good' }, true); return true; };
  $('mLoad').addEventListener('click', () => loadText($('mText').value));
  // the world as a file, out and in again
  const worldOut = async () => { const r = await saveFile(`${store.doc.meta?.name || 'World'}.arcadia.json`, JSON.stringify(store.doc)); if (!r.ok && r.why !== 'declined') toast(r.why, { kind: 'bad', title: 'The world was not saved' }); else if (r.ok) toast('Saved as a file', { kind: 'good', icon: 'download', ms: 2200 }); };
  $('mFileOut').addEventListener('click', worldOut); $('mFileIn').addEventListener('click', () => $('mFile').click());
  $('mFile').addEventListener('change', async () => { const f = $('mFile').files[0]; $('mFile').value = ''; if (!f) return; if (f.size > 20e6) { toast('It is over 20 MB, which is too large to be one.', { kind: 'bad', title: 'That file is not a world' }); return; } if (!loadText(await f.text(), 'That file')) menu(true); });

  // ---- play and stop
  const setPlay = (on, asked = 0) => { if (on === (scene.mode === 'play')) return; if (on && !player?.on && racing?.here() && !racing.going) { racing.open(); return; } if (on && !player?.on && asked < 1 && planner?.before(() => setPlay(true, 1))) return; if (on && !player?.on && asked < 2 && slot.before(() => setPlay(true, 2))) return; if (!on) slot.keep(); if (on) { modeler?.exit(); designer?.exit(); materials?.exit(); recipes?.exit(); scene.select(null); S.panel = null; showPanels(); scene.play(); } else scene.stop(); };
  scene.on.wait = () => (loading && !scene.held().length ? loading.wait() : toast(scene.held().length ? 'The place has not been fetched yet. Fetch it first: the button is in the middle of the view.' : 'The place is still arriving. Play starts as soon as it is here.', { id: 'place', ms: 6000, ...(scene.held().length ? { kind: 'warn' } : {}) })); scene.on.fail = (msg) => { loading?.waited(); toast(msg, { kind: 'warn', id: 'place' }); };
  // A place that arrives as files (a baked set): say how far along it is where the empty view is, say so if it could not be
  // fetched, and if it is being held back until asked for, say that and offer to fetch it.
  const arriving = (name, p) => {
    const box = $('arriving'), here = store.list().some((e) => e.kind === 'set:' + name && !e.hidden), label = manifest.sets?.[name]?.label || 'This place', held = scene.held().includes(name);
    if (E.lost || !here || (!held && (!p || p.stage === 'done'))) { box.hidden = true; return; }      // (once the graphics card has let go, its own plate is the one that speaks)
    if (scene.wantPlay && loading) { if (p?.stage === 'failed') { scene.wantPlay = false; loading.waited(); } else loading.wait(p); }
    const mb = (n) => (n / 1048576).toFixed(1), failed = !held && p.stage === 'failed', building = !held && p.stage === 'building', total = (p && p.total) || manifest.sets?.[name]?.bytes?.[E.sets.forms] || 0;
    box.hidden = false; box.classList.toggle('failed', failed); box.classList.toggle('building', building); box.classList.toggle('held', held);
    $('arrivingAgain').hidden = !(failed || held); $('arrivingAgain').textContent = held ? 'Fetch it' : 'Try again';
    $('arrivingWhat').textContent = held ? `${label} has not been fetched` : failed ? `${label} could not be fetched` : building ? `${label}: building it` : `${label} is arriving`;
    $('arrivingHow').textContent = held ? `This world stands in it${total ? ` (${mb(total)} MB)` : ''}. Fetch it now, or open the World menu for another world.`
      : failed ? `${String(p.error || 'no reason given').replace(/^.*\//, '').replace(/\.+$/, '')}. Check the connection, then try again.` : building ? 'Everything is here. A moment more.' : p.of > 1 ? `${p.got} of ${p.of} files${p.total ? `, ${mb(Math.min(p.bytes, p.total))} of ${mb(p.total)} MB` : ''}` : 'Asking for it';
    $('arrivingBar').style.width = (held ? 0 : building ? 100 : p.total && p.bytes ? Math.min(100, Math.round(100 * p.bytes / p.total)) : Math.round(100 * p.got / Math.max(1, p.of))) + '%';
  };
  const arrivingNow = () => { const e = store.list().find((x) => x.kind.startsWith('set:') && !x.hidden); if (e) arriving(e.kind.slice(4), E.sets.progress(e.kind.slice(4))); else $('arriving').hidden = true; };
  // a place that has arrived and been lived with for a little while is one this device can manage: next time it is fetched unasked
  const CALM = (+QS.get('calm') || 20) * 1000; let calm = 0;      // (?calm=1: a test does not wait twenty seconds)
  const manage = (name) => { clearTimeout(calm); calm = setTimeout(() => { if (E.lost || !E.sets.ready(name) || managed.includes(name)) return; managed.push(name); keepManaged(); }, CALM); };
  // The graphics card let go of the page (engine.js): on a phone that is nearly always memory. Nothing more can be drawn, so say so
  // and offer the one thing that helps. A baked place that was up when it happened is not fetched unasked next time.
  E.onLost = (info) => {
    watch.lost(); clearTimeout(calm); const sets = store.list().filter((e) => e.kind.startsWith('set:')).map((e) => e.kind.slice(4));
    for (const n of sets) { const i = managed.indexOf(n); if (i >= 0) managed.splice(i, 1); } keepManaged();
    try { audio.held = true; audio.suspend(); } catch { /* no sound to quieten */ }      // (a game that has frozen should not go on humming)
    $('arriving').hidden = true; $('lost').hidden = false;
    $('lostWhy').textContent = `The graphics card let go of this page${E.LOW ? ', which on a phone usually means memory ran short' : ''}. Your world is kept: reload to carry on.${sets.length ? ' Its place will wait to be asked for.' : ''}`;
    $('lostReload').textContent = E.backend === 'webgpu' ? 'Reload with WebGL 2' : 'Reload'; $('lostReload').focus();
  };
  // A picture that has stopped while the page itself is awake: no error need have been given (steady.js). Said on the same plate, which
  // goes away by itself if the picture comes back.
  const watch = createWatch({ api: E.backend === 'webgpu' ? 'webgpu' : 'webgl2', frames: E.pulse, playing: () => scene.mode === 'play' && !E.lost && !scene.loading, world: () => store.doc.meta?.name || '', limit: +QS.get('stall') || (E.SOFT ? 20 : 8),
    onStall: (s, first) => { if (E.lost) return; const gpu = E.backend === 'webgpu'; $('lost').hidden = false; $('lostWhy').textContent = `Nothing has been drawn for ${s} seconds${E.failed ? `: ${E.failed}` : ''}. It may still come back. If it does not, reload${gpu ? ' and it is drawn another way' : ''}. Your world is kept.`; $('lostReload').textContent = gpu ? 'Reload with WebGL 2' : 'Reload'; if (first) fault(E.failed || `no picture for ${s} s, drawing with ${E.backend}, ${E.frames - E.shown} asked for and not finished`); },
    onBack: () => { if (!E.lost) $('lost').hidden = true; } });
  if (!QS.has('still') || QS.has('stall')) setInterval(watch.look, 1000);
  addEventListener('pagehide', watch.away); document.addEventListener('visibilitychange', () => { if (document.hidden) watch.away(); }); window.__studio.watch = watch; window.__studio.drawing = DRAW;
  $('mDraw').value = drawKept(); $('mDraw').addEventListener('change', () => { keepDraw($('mDraw').value); watch.away(); location.reload(); });
  if (DRAW.say) setTimeout(() => toast(DRAW.say, { kind: 'warn', ms: 8000 }), 1200);
  $('lostReload').addEventListener('click', () => location.reload());
  E.sets.onProgress = (name, p) => { arriving(name, p); if (p && p.stage === 'done') manage(name); };
  $('arrivingAgain').addEventListener('click', () => { scene.retry(); arrivingNow(); }); arrivingNow();
  for (const e of store.list()) if (e.kind.startsWith('set:') && E.sets.ready(e.kind.slice(4))) manage(e.kind.slice(4));      // (one that was here before this was listening)
  // playing together (together.js): a button in the bar as soon as there is a line to others
  together = createTogether({ el, store, scene, E, templates: TEMPLATES, startFrom, setPlay: (on) => setPlay(on, 9), toast, tabs: ASK.together || false, page: !!visit, solo: () => !!player?.on, go: () => player.go(), again: () => player.again(), still: () => !!player?.halted, icons: mountIcons, button: $('bTogether') }); $('bTogether').addEventListener('click', () => together.show()); window.__studio.together = together; together.seen = () => player?.paint(); if (ASK.world) together.opened(ASK.world);
  scene.on.mode = (mode) => { queueMicrotask(() => together?.played()); if (mode !== 'play') window.__studio.screen?.gone(); hearing = false; if (mode === 'play') setTimeout(() => { const m = gameSound.missing(); if (m && scene.mode === 'play') toast(`This world asks for the track \u201c${m}\u201d, which this device does not have. Playing the style instead.`, 4200); }, 1600); if (mode !== 'play') thin.show(false); H.last = ''; H.turn = null; { const f = $('hudTalk'), i = $('hudTalkIn'); f.hidden = true; i.value = ''; if (document.activeElement === i) i.blur(); $('hudSay').hidden = true; $('hudSay').textContent = ''; }      // (nothing said in one play is left on show for the next)
    document.body.classList.toggle('playing', mode === 'play'); $('bPlay').textContent = mode === 'play' ? 'Stop' : 'Play'; $('bUndo').hidden = $('bRedo').hidden = $('bMenu').hidden = mode === 'play'; $('name').disabled = mode === 'play'; refresh(); H.last = ''; $('hudEnd').hidden = true; if (mode === 'play') { const g = store.doc.settings.game, has = !player?.on && !!(g.title || g.brief); $('hudIntro').hidden = !has; $('hudIntro').style.opacity = 1; $('hudIntro').querySelector('h3').textContent = g.title; $('hudIntro').querySelector('p').textContent = g.brief; { const gl = has ? parseGoals(g.goals).steps : [], done = gl.length ? goalsKept.of(goalsName(store.doc)) : [], open = gl.find((q) => !done.includes(q.key)), line = $('hudIntroGoals'); line.hidden = !gl.length; if (gl.length) { const b = goalsKept.bestOf(goalsName(store.doc)).points; line.textContent = (open ? `Goals: ${gl.filter((q) => done.includes(q.key)).length} of ${gl.length} done. Next: ${open.text}` : `All ${gl.length} goals done here`) + (b > 0 ? ` \u00b7 Best: ${thousands(b)}` : ''); } } H.intro = has ? performance.now() + (g.goals ? 5600 : 4200) : 0; $('hud').classList.toggle('introducing', has); if (!has && !player?.on && !window.__studio.screen?.waiting) toast(scene.game?.player ? 'Playing. Stop brings your world back as it was.' : 'Playing with nobody to play as: add a wayfarer, or give something the Player behaviour.', 2800); } else { H.intro = 0; $('hud').classList.remove('introducing'); } };
  $('bPlay').addEventListener('click', () => setPlay(scene.mode !== 'play'));
  const showSound = () => { const b = $('bSound'), ic = b.querySelector('[data-icon]'); b.setAttribute('aria-checked', String(!audio.muted)); b.title = audio.muted ? 'Sound is off' : 'Sound is on'; ic.dataset.icon = audio.muted ? 'mute' : 'sound'; mountIcons(ic); };
  const saveSound = () => { try { localStorage.setItem(SKEY, JSON.stringify({ muted: audio.muted })); } catch { /* not kept */ } showSound(); };
  $('bSound').addEventListener('click', () => { audio.mute(!audio.muted); saveSound(); if (!audio.muted) setTimeout(() => audio.play('click'), 60); }); showSound();
  // ---- a game by itself: the studio put away (studio/player.js). Asked for by the address, or from the World menu to see it as a visitor would
  const playset = window.__studio.playset = createPlaySettings({ E, scene, store, audio, picture: { get: () => S.picture, set: (v) => setPicture(v) }, onHand: () => applyControls() });      // (what whoever plays has set for themselves: playset.js)
  player = createPlayer({ el, store, scene, E, audio, setPlay: (on) => setPlay(on), saveSound, settings: playset, slot: () => slot, planner: () => planner, racing: () => racing, company: () => together, manifest, by: visit?.by || '', toast }); window.__studio.player = player;
  E.onUpdate(() => slot.step()); for (const what of ['visibilitychange', 'pagehide']) addEventListener(what, () => { if (what === 'pagehide' || document.hidden) slot.keep(); }, true);
  // a race on a circuit: what to drive for, in what, and how it went (studio/race.js). It begins from the studio's Play or a title card's, and is there again when the race is over
  racing = window.__studio.racing = createRaceMenu({ el, store, scene, E, toast, film: () => player.film, leave: () => { if (player.on) player.enter.again(); else if (scene.mode === 'play') setPlay(false); }, start: () => { if (player.on) player.race(); else if (scene.mode === 'play') scene.again(); else setPlay(true); } }); E.onUpdate((dt) => racing.watch(dt));
  { const shift = (way) => scene.mode === 'play' && !!scene.game?.shift?.(way); let was = 0; addEventListener('keydown', (ev) => { if (ev.repeat || !scene.game?.race || scene.mode !== 'play' || /^(INPUT|TEXTAREA|SELECT)$/.test(ev.target?.tagName || '')) return; const k = ev.key.toLowerCase(); if (k === 'e') shift(1); else if (k === 'q') shift(-1); });
    E.onUpdate(() => { if (!scene.game?.race?.view || !I.pad.on || !scene.game.player?.car?.hand) return; let now = 0; for (const p of navigator.getGamepads?.() || []) if (p?.connected) now |= (p.buttons[5]?.pressed ? 1 : 0) | (p.buttons[4]?.pressed ? 2 : 0); if (now & 1 && !(was & 1)) shift(1); if (now & 2 && !(was & 2)) shift(-1); was = now; }); }
  $('mPlayer').addEventListener('click', () => { menu(false); player.enter('studio'); });
  // ---- the whole game out of the studio (publish.js): fetched when it is first asked for. What is wrong with a game has a button there, and these are the places the buttons lead to
  let publisher = null; const publish = async (step = 0) => {
    menu(false); if (!publisher) { const b = $('bPublish'); b.setAttribute('aria-busy', 'true'); try { const { createPublish } = await import('./publish.js'); const show = () => { if (!wide()) { S.panel = 'pInspect'; showPanels(); } };
      publisher = window.__studio.publisher ||= createPublish({ el, E, store, scene, manifest, toast, tracks, own, forms: FORMS, setPlay: (on) => setPlay(on), cloud: () => cloud, go: { thing: (id) => { scene.select(id); show(); }, game: () => { scene.select(null); show(); const g = [...$('insp').querySelectorAll('legend, h3, summary')].find((n) => /^game$/i.test(n.textContent.trim())); g?.scrollIntoView({ block: 'start' }); }, player: () => addKind('figure:wayfarer'), cloud: () => { menu(true); $('mCloudSec').scrollIntoView({ block: 'start' }); } } }); }
      catch (err) { toast('It could not be opened. Check the connection and try again.', { kind: 'bad', title: 'Publish' }); console.warn('publish:', err); return; } finally { b.removeAttribute('aria-busy'); } }
    if (modeler?.open || designer?.open) toast('Close the workbench first, then publish.', { kind: 'warn' }); else publisher.open(step); };
  $('bPublish').addEventListener('click', () => publish()); $('mPublish').addEventListener('click', () => publish()); window.__studio.publish = publish;
  window.__studio.desktop = createDesktop({ el, menu: $('mApp'), toast, act: { undo, redo, play: () => setPlay(scene.mode !== 'play'), player: () => { menu(false); player.enter('studio'); }, world: () => menu(true), save: () => worldOut(), open: () => { menu(true); $('mFileIn').focus(); toast('Press \u201cOpen a file\u201d', { ms: 2600, icon: 'upload' }); } } });      // (a file is chosen only on a press in the page itself)
  E.input.button($('bStrike'), 'a'); E.input.button($('bJump'), 'b');
  // ---- what a game shows while it is played
  const thin = createThinHud($('hud'));      // the hairline look's own marks (the look is chosen in ui/shell.js)
  const desk = createConsoleHud($('hud'));      // the console look's board
  // a fight played in turns (engine/play/turns.js): what is shown of it, over whichever look the display has
  const tapsHud = createTapsHud($('hud'), { button: (n, which) => E.input.button(n, which), hands: () => (I.pad.on ? 'pad' : I.touch ? 'touch' : 'keys') });      // a song to tap along with: its track and its two pads (ui/tapshud.js)
  const raceHud = window.__studio.raceHud = createRaceHud($('hud'), { touch: () => I.touch && !I.pad.on, onShift: (w) => scene.game?.shift?.(w), onView: () => raceView(), height: (x, z) => scene.terrain?.heightAt(x, z) ?? 0 }), raceView = () => { const V = scene.racing; if (!V) return; const n = V.next(), k = racing?.kept; if (k) k.view = n; if (scene.mine) scene.mine.view = n; };
  const turnHud = createTurnHud($('hud'), { touch: () => I.touch && !I.pad.on, onChoose: (k) => { scene.game?.turns?.choose(k); }, onAim: (id) => { scene.game?.turns?.tap(null, id); } });
  const headOf = (id) => { const G = scene.game, T = G?.things.get(String(id)); if (!T || !T.walker) return null; const W = T.walker, a = E.alpha ?? 1, p = E.project([W.px + (W.x - W.px) * a, W.py + (W.y - W.py) * a + T.size[1] + 0.2, W.pz + (W.z - W.pz) * a]); if (!p) return null; const c = E.canvas.getBoundingClientRect(), h = $('hud').getBoundingClientRect(); return [p[0] + c.left - h.left, p[1] + c.top - h.top]; };
  // what a finger or the mouse is on, in a turn: one of those in the fight, or a place on the floor. (Where a place is looked into from
  // above, its walls are drawn lower than they are: there the floor itself is asked, not whatever unseen thing stands before it.)
  const turnAt = (x, y) => { const G = scene.game, me = G.player.walker; let who = null, bd = 44; for (const o of G.turns.order) { if (o === G.player || o.gone) continue; const W = o.walker, p = E.project([W.x, W.y + o.size[1] * 0.55, W.z]), q = E.project([W.x, W.y + o.size[1], W.z]); if (!p || !q) continue; const r = Math.max(26, Math.hypot(p[0] - q[0], p[1] - q[1]) * 1.15), d = Math.hypot(p[0] - x, p[1] - y); if (d < r && d < Math.max(bd, r)) { bd = d; who = o.id; } }
    if (who) return [null, who]; const hit = store.doc.settings.camera.mode === 'iso' ? { point: scene.onPlane(x, y, me.y) } : E.pick(x, y, me.body.body); return [hit?.point || null, null]; };
  let hover = 0; E.canvas.addEventListener('pointermove', (ev) => { if (ev.pointerType !== 'mouse' || ev.buttons || scene.mode !== 'play' || !scene.game?.turns?.on || hover) return; hover = requestAnimationFrame(() => { hover = 0; if (!scene.game?.turns?.on) return; const r = E.canvas.getBoundingClientRect(), [p, id] = turnAt(ev.clientX - r.left, ev.clientY - r.top); scene.game.turns.look(p, id); }); });
  const foeBar = el('div', { class: 'hud-foe', id: 'hudFoe', hidden: true }, el('span', {}), el('i', {}, el('b', {})), el('em', { hidden: true }, el('b', {}))); $('hudGoal').after(foeBar);      // whoever is being fought: a name, and how much is left of them
  // a car that lies on its side or is stuck: a button that puts it back (the second button does it too, on a keyboard)
  let pill = null; const secs = (t) => `${Math.floor(t / 60) ? Math.floor(t / 60) + ':' + String(Math.floor(t % 60)).padStart(2, '0') : Math.floor(t)}.${Math.floor(t * 10 % 10)}`, rescuePill = (on) => { if (!on && !pill) return; if (!pill) { pill = el('button', { type: 'button', id: 'hudRescue', class: 'btn primary hud-rescue', text: 'Back on the road', onclick: () => { scene.game?.rescue?.(); pill.hidden = true; } }); $('hud').append(pill); } if (pill.hidden === on) pill.hidden = !on; };
  const H = { last: '', intro: 0 }, chip = (label, value, low, share) => { const c = el('span', { class: 'chip' + (low ? ' low' : ''), data: { k: label.toLowerCase() } }, el('small', { text: label }), String(value)); if (share != null) c.style.setProperty('--share', Math.max(0, Math.min(1, share)).toFixed(3)); return c; };      // (share: how much there is of the most there can be, for a readout that its maker wants as a line that fills)
  // where each part stands, and what it is called, as the game's maker has it (ui/screen.js)
  const layout = window.__studio.layout = createScreen({ hud: $('hud'), E, store, el, scene, boards: [thin, desk], again: () => { H.last = ''; }, hold: (on) => { E.paused = on; E.input.active = !on; E.input.release?.(); }, restart: () => { scene.again(); } });
  const clock = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
  // What is strung together on a wave (play/surf.js): what it comes to and how many times over, its last few tricks, and a line that runs out; then, for a moment, what became theirs or was lost.
  // It changes with every picture, so it is not part of what the rest of the board waits for.
  const combo = { key: '' }, thousands = (n) => Math.round(n).toLocaleString('en'), tail = (text, n = 4) => { const l = text.split(' + '); return l.length > n ? '\u2026 + ' + l.slice(-n).join(' + ') : text; };
  function renderCombo(h) {
    { const bt = h.status === 'playing' ? h.surf?.beat : null, pad = $('pad'); if (pad.classList.contains('has-beat') !== !!bt) pad.classList.toggle('has-beat', !!bt); if (bt) { pad.style.setProperty('--beat', bt.at.toFixed(3)); if (pad.classList.contains('on-beat') !== !!bt.on) pad.classList.toggle('on-beat', !!bt.on); }
      // (what is gathering under the thumb: a flight on the way up the face, or the right moment to let go of a rope: the ring round the button fills with it)
      const fl = h.status === 'playing' ? h.surf?.charge || 0 : 0, on = fl > 0.02, full = fl > 0.85; if (pad.classList.contains('is-filling') !== on) pad.classList.toggle('is-filling', on); if (on) pad.style.setProperty('--fill', fl.toFixed(2)); if (pad.classList.contains('is-full') !== full) pad.classList.toggle('is-full', full); }
    { const lit = h.status === 'playing' && (h.surf?.fire || 0) > 0, hud = $('hud'); if (hud.classList.contains('is-stoked') !== lit) hud.classList.toggle('is-stoked', lit); }      // (stoked: the edge of the picture glows for as long as everything counts double)
    // (the waves that come next, for whoever sits out there: how high, of what kind, when; the best of them is marked. play/surf.js ahead)
    { const l = h.status === 'playing' ? h.surf?.ahead : null, box = $('hudAhead'), show = !!l?.length; if (box.hidden === show) box.hidden = !show; const key = show ? l.map((q) => `${q.k}:${Math.max(0, Math.ceil(q.due))}:${q.best ? 1 : 0}`).join() : ''; if (key !== combo.ahead) { combo.ahead = key; if (show) box.replaceChildren(...l.map((q, i) => { const li = el('li', { class: (q.best ? 'best' : '') + (i ? '' : ' next') }, el('b', { text: `${q.H.toFixed(1)} m` }), el('span', { text: [q.kind, q.due > 0.5 ? `${Math.ceil(q.due)} s` : 'now'].filter(Boolean).join(', ') })); li.style.setProperty('--h', Math.max(0.2, Math.min(1, q.H / 3.2)).toFixed(2)); return li; })); } }
    // (the wave that is just over can be watched at once, while they paddle out and wait: a game that is played from the studio has no menu to find it in)
    { const b = $('hudAgainRide'), show = h.status === 'playing' && h.surf?.state === 'wait' && !h.surf.coming && !h.surf.combo && !h.surf.done && !!player.film?.can(); if (b.hidden === show) b.hidden = !show; }
    const box = $('hudCombo'), s = h.status === 'playing' ? h.surf : null, c = s?.combo || null, d = c ? null : s?.done || null, show = !!(c || d); if (box.hidden === show) box.hidden = !show; if (!show) { combo.key = ''; return; }
    const key = c ? `${c.text}|${c.points}|${c.times}` : `${d.t}`; if (key !== combo.key) { combo.key = key; box.className = 'hud-combo' + (c ? '' : d.lost ? ' is-gone' : ' is-theirs'); $('hudComboSum').textContent = c ? (c.times > 1 ? `${thousands(c.points)} \u00d7 ${c.times}` : thousands(c.points)) : `${d.lost ? 'Lost ' : '+'}${thousands(d.points)}`; $('hudComboList').textContent = tail(c ? c.text : d.text); }
    box.style.setProperty('--v', c ? c.left.toFixed(2) : '0');
  }
  // The move just made, said large for a moment with what it is worth (play/surf.js keeps the last one): a trick, or anything else worth 200 points (a tow-in, a late drop). Turns at the foot and the
  // top of the wave are not said, however much they are worth while everything counts double: they stay in the list below.
  const flash = { key: '' };
  function renderFlash(h, now) {
    const box = $('hudFlash'), l = h.status === 'playing' ? h.surf?.last : null, on = !!l && (l.say ?? (l.trick || (l.k !== 'bottom' && l.k !== 'top' && l.points >= 200))) && now - l.t < 1.25; if (!on) { if (!box.hidden) box.hidden = true; return; }
    const key = `${l.t}|${l.name}`; if (key === flash.key) return; flash.key = key; box.hidden = false; box.firstChild.textContent = l.name.replace(' \u266a on the beat', ' \u266a'); box.lastChild.textContent = `+${thousands(l.points)}`; box.classList.toggle('is-big', l.points >= 900); box.classList.toggle('is-under', !!l.air); box.classList.remove('go'); void box.offsetWidth; box.classList.add('go');
  }
  // held upright, what is said to them hangs where the large words stand: they stand below it then
  const clearFlash = () => { const box = $('hudFlash'), say = $('hudSay'); if (box.hidden) return; const by = $('hud').offsetWidth < 640 && !say.hidden && !box.classList.contains('is-under') ? say.offsetTop + say.offsetHeight + 12 : 0, top = by && by > $('hud').offsetHeight * 0.3 - 4 ? `${by}px` : ''; if (box.style.top !== top) box.style.top = top; };
  // and the waves that come hang below whatever is being said, never on it
  const clearAhead = () => { const box = $('hudAhead'), again = $('hudAgainRide'), sum = $('hudCombo'); let top = ''; if ($('hud').offsetWidth <= 640 && $('hud').offsetHeight > 480) { let at = 0; for (const q of [$('hudGoal'), $('hudSay')]) if (!q.hidden) at = Math.max(at, q.offsetTop + q.offsetHeight); at = Math.max(at + 10, $('hudTop').offsetTop + $('hudTop').offsetHeight + 10); top = `${at}px`; } if (box.style.top !== top) box.style.top = top; const under = top ? `${parseFloat(top) + (box.hidden ? 0 : box.offsetHeight + 8)}px` : ''; if (again.style.top !== under) again.style.top = under; const low = top && !sum.hidden && scene.game?.player?.surf?.state === 'wait' ? `${parseFloat(under) + (again.hidden ? 0 : again.offsetHeight + 8)}px` : ''; if (sum.style.top !== low) { sum.style.top = low; sum.style.bottom = low ? 'auto' : ''; } };      // (what a ride came to as well: whoever waits is not to be covered by it)
  function renderHud() {
    const G = scene.game; if (scene.mode !== 'play' || !G) return; if (G.goals) { const name = goalsName(store.doc); if (H.goalsOf !== G) { H.goalsOf = G; H.goalsN = G.goals.take(goalsKept.of(name)); } else if (G.goals.count() !== H.goalsN) { H.goalsN = G.goals.count(); goalsKept.put(name, G.goals.keys()); } }      // (goals: what was done on earlier visits is told to the game once, and what is done now is kept: goals.js)
    if (H.laid !== G) { H.laid = G; layout.apply(); }
    const h = G.hud(); renderCombo(h); renderFlash(h, G.time); yardHud.update(h); layout.tick(h);
    I.wheel = h.wheel && h.status === 'playing' ? (I.touch && !I.pad.on && store.doc.settings.controls?.driving !== 'stick' ? 'pedals' : 'stick') : null; if (I.wheel === 'pedals') h.buttons = { a: 'Gas', b: 'Brake' };
    const key = [I.wheel, h.wheel ? `${h.wheel.gear}:${Math.round(h.wheel.revs * 12)}:${h.wheel.needs}` : '', h.laps ? Math.floor(h.laps.now * 2) : '', h.status, h.over, h.turns ? JSON.stringify(h.turns) : '', h.score, h.target, h.left == null ? Math.floor(h.time) : Math.ceil(h.left), h.lives, h.hp, h.remaining, h.lap && h.lap.join('/'), h.place && h.place.join('/'), h.speed == null ? '' : Math.round(h.speed / 2), h.alt == null ? '' : Math.round(h.alt), h.say, h.buttons.a, h.buttons.b, h.quest ? h.quest.n + h.quest.text : '', h.way == null ? '' : Math.round(h.way), h.throws, h.walls, h.ring ? `${Math.round(h.ring.r)}:${Math.ceil(h.ring.in)}:${h.ring.out}` : '', h.town ? [h.town.stage, h.town.people, h.town.homes, Math.floor(h.town.food), Math.floor(h.town.wood), Math.floor(h.town.stone), h.town.next ? h.town.next.text : '', h.menu.map((m) => (m.can ? 1 : 0)).join(''), build.kind].join(':') : '', h.mind ? Math.round(h.mind.trust * 20) : '', h.talk ? `${h.talk.id}:${h.talk.waiting}:${h.talk.turn}:${h.talk.left > 0}` : '', h.has ? h.has.join(',') : '', h.foe ? `${h.foe.id}:${h.foe.hp}:${h.foe.out ? 'x' : Math.round((h.foe.sway || 0) * 25)}` : '', h.rules ? h.rules.map((r) => r.label + r.text).join(',') : '', h.surf ? `${Math.round(h.surf.stoke * 25)}:${Math.ceil(h.surf.fire)}` : '', $('hud').dataset.hud].join('|'); if (key === H.last) return; H.last = key;
    const hair = $('hud').dataset.hud === 'hairline'; thin.show(hair);
    if (hair) thin.update({ hp: h.hp, maxHp: h.maxHp, way: h.status === 'playing' ? h.way : null, told: h.status === 'playing' && h.quest ? h.quest.text : '', carry: h.armed ? 'staff' : G.player?.e.kind === 'figure:wanderer' ? 'bedroll' : null });
    // the console look's board, and a fight in turns over whatever look it is
    const con = $('hud').dataset.hud === 'console'; desk.show(con);
    if (con) desk.update({ quest: h.quest ? { n: h.quest.n - 1, of: h.quest.of, text: h.status === 'playing' ? h.quest.text : '' } : null, has: h.has || [], hp: h.hp, maxHp: h.maxHp, playing: h.status === 'playing', minutes: G.alters?.live.size || store.doc.settings.world?.clock ? G.hour * 60 : (store.doc.settings.hour || 0) * 60 + h.time * 0.25,
      readouts: [...(h.score || h.goal === 'collect' ? [{ label: 'Score', value: h.target ? `${h.score} / ${h.target}` : h.score }] : []), ...(h.lives != null ? [{ label: 'Lives', value: h.lives, low: h.lives <= 1 }] : []), ...(h.left != null ? [{ label: 'Time', value: clock(h.left), low: h.left < 10 }] : []), ...(h.rules || []).map((r) => ({ label: r.label, value: r.text }))] });
    turnHud.update(h.over || h.status !== 'playing' ? null : h.turns);
    tapsHud.update(h.taps, h.status === 'playing' && !h.over);
    if (h.turns) { const st = $('hud').style, b = con ? desk.el.getBoundingClientRect() : null; st.setProperty('--tfight-up', b && b.top > innerHeight / 2 ? Math.round(innerHeight - b.top + 10) + 'px' : '14px'); st.setProperty('--h-foe', Math.round((b && b.top < innerHeight / 2 ? b : ($('hudGoal').hidden ? $('hudTop') : $('hudGoal')).getBoundingClientRect()).bottom + 10) + 'px'); }
    foeBar.hidden = !h.foe; if (h.foe) { foeBar.firstChild.textContent = h.foe.out ? `${h.foe.name}, off balance` : h.foe.name; foeBar.children[1].firstChild.style.width = `${Math.max(0, Math.min(100, h.foe.hp / Math.max(1, h.foe.max) * 100))}%`; const bal = foeBar.children[2]; bal.hidden = h.foe.sway == null; if (h.foe.sway != null) { bal.firstChild.style.width = `${Math.round(h.foe.sway * 100)}%`; bal.classList.toggle('is-out', !!h.foe.out); } foeBar.setAttribute('aria-label', `${h.foe.name}: ${Math.ceil(h.foe.hp)} of ${h.foe.max}${h.foe.out ? ', out of balance' : ''}`); }
    const L = [], R = [];
    // (in the surf what the game says lies top left on a wide page: the chip goes with the others)
    if (h.quest) (h.high ? R : L).push(chip('Quest', `${h.quest.n} / ${h.quest.of}`, false, (h.quest.n - 1) / Math.max(1, h.quest.of))); $('hudGoal').hidden = !(h.quest && h.quest.text && h.status === 'playing'); $('hudGoal').textContent = h.quest ? h.quest.text : '';
    if (h.goal === 'collect' || h.score) L.push(chip('Score', h.target ? `${h.score} / ${h.target}` : h.score, false, h.target ? h.score / h.target : 1));
    if (h.remaining != null) L.push(chip('Left', h.remaining)); if (h.lap) { L.push(chip('Lap', `${h.lap[0]} / ${h.lap[1]}`, false, h.lap[0] / Math.max(1, h.lap[1]))); L.push(chip('Gate', `${h.lap[2]} / ${h.lap[3]}`)); } if (h.place && h.place[1] > 1) L.push(chip('Place', `${h.place[0]} / ${h.place[1]}`));
    if (h.laps?.best != null) L.push(chip('Best lap', secs(h.laps.best)));
    if (h.speed != null) R.push(chip('km/h', Math.round(h.speed))); if (h.wheel) R.push(chip('Gear', h.wheel.gear < 0 ? 'R' : h.wheel.gear, false, h.wheel.revs)); rescuePill(!!h.wheel?.needs && h.status === 'playing'); if (h.alt != null) R.push(chip('Alt', Math.max(0, Math.round(h.alt)) + ' m'));
    // (more than six of health has no room as dots beside the other chips on a narrow screen: the chip says how many and of how many, and hud.css shows that there as a number over a line)
    if (h.hp != null) { const c = chip('Health', '\u25cf'.repeat(Math.max(0, Math.min(12, Math.ceil(h.hp)))) + '\u25cb'.repeat(Math.max(0, Math.min(12, Math.ceil(h.maxHp)) - Math.ceil(h.hp))), h.hp <= 1, h.hp / Math.max(1, h.maxHp)); if (Math.ceil(h.maxHp) > 6) { c.dataset.many = ''; c.dataset.v = String(Math.max(0, Math.ceil(h.hp))); c.style.setProperty('--v', String(Math.max(0, Math.min(1, h.hp / Math.max(1, h.maxHp))))); } c.dataset.n = String(Math.max(0, Math.ceil(h.hp))); c.dataset.of = String(Math.ceil(h.maxHp)); L.push(c); }
    if (h.lives != null) { const of = Math.max(h.lives, store.doc.settings.game.lives | 0), c = chip('Lives', h.lives, h.lives <= 1, h.lives / Math.max(1, of)); c.dataset.n = String(h.lives); c.dataset.of = String(of); L.push(c); }
    if (h.throws != null) L.push(chip('Throws', h.throws, h.throws <= 1));
    if (h.walls != null) L.push(chip('Walls', h.walls, h.walls < 1));
    if (h.has) L.push(chip('Carrying', h.has.join(', ')));      // what a trigger will want of the player: a key
    if (h.rules) for (const r of h.rules) R.push(chip(r.label, r.text));
    if (h.surf?.beat?.groove >= 2) R.unshift(chip('Groove', `\u266a \u00d7${h.surf.beat.groove}`));
    if (h.surf && (h.surf.stoke > 0.02 || h.surf.fire > 0)) { const lit = h.surf.fire > 0, b = el('span', { class: 'chip hud-stoke' + (lit ? ' lit' : ''), data: { k: 'stoke' } }, el('small', { text: lit ? 'Stoked \u00d72' : 'Stoke' }), el('i')); b.style.setProperty('--v', (lit ? h.surf.fire / 22 : h.surf.stoke).toFixed(2)); R.unshift(b); }      // (how near they are to being stoked, and then how long it lasts. With the other chips on the right: on the left it lay under whatever the game was saying)      // a timer's time left, a counter's count: the ones that were given a label
    if (h.ring) R.push(h.ring.out ? chip('Ring', 'Outside!', true) : chip('Ring', h.ring.in > 0 && !h.ring.closing ? `closes in ${Math.ceil(h.ring.in)}` : `${Math.round(h.ring.r)} m`, h.ring.closing && h.ring.r < 16));
    if (h.town) { const t = h.town; L.push(chip(t.stage, `${t.people} / ${t.homes}`, t.people >= t.homes && !t.won)); L.push(chip('Food', Math.floor(t.food), t.rates.food < 0 && t.food < 12)); L.push(chip('Wood', Math.floor(t.wood))); L.push(chip('Stone', Math.floor(t.stone)));
      $('hudGoal').hidden = !(t.next && h.status === 'playing'); if (t.next) $('hudGoal').textContent = `${t.next.text}: ${t.next.people[0]} of ${t.next.people[1]} people${t.next.has ? `, ${t.next.has[0].toLowerCase()} ${t.next.has[1] ? 'built' : 'not built yet'}` : ''}`; }
    if (h.mind) R.push(chip(h.mind.name, h.mind.trust >= 0.25 ? `drives ${Math.round(h.mind.trust * 100)}%` : h.mind.lessons ? 'learning' : 'watching'));
    renderBuild(h);
    if (h.left != null) R.push(chip('Time', clock(h.left), h.left < 10, h.left / Math.max(1, h.left + h.time))); else if (h.laps) R.push(chip('Time', secs(h.laps.now))); else if (h.goal !== 'none' && !h.town) R.push(chip('Time', clock(h.time)));      // (in a race of laps: the time of this lap)
         // (a settlement is not played against the clock)
    { const [l, r] = layout.sort(L, R); $('hudL').replaceChildren(...l); $('hudR').replaceChildren(...r); }
    $('hud').classList.toggle('hud--high', !!h.high); if (!$('hudGoal').hidden || h.high) $('hud').style.setProperty('--h-goal', Math.round(layout.foot($('hudTop')) + 8) + 'px');      // what is to be done next sits under the chips, however many rows they take on a narrow screen
    if (h.foe) $('hud').style.setProperty('--h-foe', Math.round(layout.foot($('hudGoal').hidden ? $('hudTop') : $('hudGoal')) + 12) + 'px');      // (on a touch screen the buttons have the bottom: the opponent's strength goes under what is to be done)
    { const said = h.aside ? '' : h.say; $('hudSay').hidden = !said; $('hudSay').textContent = said || ''; clearFlash(); clearAhead(); }      // (a checkpoint and a locked door are told as notices: notices.js)
    // someone who can be answered (play/voice.js): a field for the player's words. The button pressed again beside them puts the cursor in it.
    { const tk = h.status === 'playing' && h.talk && h.talk.left > 0 ? h.talk : null, form = $('hudTalk'), inp = $('hudTalkIn');
      if (form.hidden !== !tk) { form.hidden = !tk; if (!tk) { if (document.activeElement === inp) inp.blur(); inp.value = ''; H.turn = null; } }
      if (tk) { inp.placeholder = `Answer ${tk.name}`; inp.readOnly = tk.waiting; $('hudTalkGo').disabled = tk.waiting; $('hudTalkNote').textContent = tk.waiting ? `${tk.name} is thinking\u2026` : 'Claude writes the reply';
        if (H.turn == null) H.turn = tk.turn; else if (tk.turn !== H.turn) { H.turn = tk.turn; inp.focus({ preventScroll: true }); } } }
    $('bJump').hidden = !h.buttons.b || !!h.taps; $('bJump').textContent = (I.wheel === 'pedals' ? h.buttons.b : layout.named('b', h.buttons.b)) || ''; $('bJump').classList.toggle('long', (h.buttons.b || '').length > 6); $('bStrike').hidden = !h.buttons.a || !!h.taps; $('bStrike').textContent = (I.wheel === 'pedals' ? h.buttons.a : layout.named('a', h.buttons.a)) || '';      // (a song has two wide pads of its own for them: ui/tapshud.js)
    const end = h.over && !layout.ends(h.status) && !racing?.here(); $('hudEnd').hidden = !end; if (end) $('hudFilm').hidden = !player.film?.can(); if (end && !H.ended) { H.ended = true; { const list = deedsOf(G).filter((d) => !/^(played$|points$)/.test(d.text)), box = $('hudDeeds'); box.hidden = !list.length; box.replaceChildren(...list.map((d) => el('li', {}, el('b', { text: String(d.n) }), ' ' + d.text))); } const k = G.keep(), ids = Object.keys(k); H.keep = ids.length ? k : null; $('hudKeep').hidden = !ids.length; if (ids.length) $('hudKeep').textContent = `Keep what ${ids.length === 1 ? (store.get(ids[0])?.name || 'it').toLowerCase() : 'they'} learned`;
      // (a game with goals: stars, each goal with its tick, and those ticked in this game marked; who stood where; and the place that follows this one, where the page has it)
      { const gl = h.goals, box = $('hudGoals'); box.hidden = !gl; if (gl) box.replaceChildren(el('b', { title: `${gl.done} of ${gl.of} goals`, text: '\u2605'.repeat(gl.done) + '\u2606'.repeat(gl.of - gl.done) }), el('ul', {}, ...gl.list.map((q) => el('li', { class: (q.done ? 'done' : '') + (q.fresh ? ' fresh' : '') }, q.text)))); }
      { const rk = h.surf?.rank, box = $('hudRank'); box.hidden = !rk; if (rk) box.replaceChildren(...rk.map((r) => el('li', { class: r.you ? 'you' : '' }, `${r.name} ${r.text}`))); }
      // (one's best at this place, kept as the goals are: the most points in one game, and the best wave. Said as new when it beats what was kept)
      { const s = h.surf, box = $('hudBest'), said = []; if (s) { const name = goalsName(store.doc), was = goalsKept.bestOf(name), nw = goalsKept.beat(name, { points: s.points, wave: s.top }), b = goalsKept.bestOf(name); if (b.points > 0) said.push(nw.points ? `New best: ${thousands(b.points)} points (it was ${thousands(was.points)})` : `Best here: ${thousands(b.points)} points`); if (b.wave > 0) said.push(`${nw.wave ? 'new best wave' : 'best wave'} ${b.wave.toFixed(1)}`); box.classList.toggle('is-new', nw.points || nw.wave); } box.hidden = !said.length; box.textContent = said.join(' \u00b7 '); }
      { const nx = player?.on ? null : TEMPLATES.find((t) => t.id === store.doc.settings.game.next), b = $('hudNext'); b.hidden = !nx; if (nx) { b.textContent = `Next: ${nx.name}`; b.dataset.next = nx.id; } } }
    if (!end) { H.ended = false; H.keep = null; }
    if (end) { $('hudEnd').className = h.status; $('hudEnd').querySelector('h3').textContent = h.status === 'won' ? 'You win' : 'Game over'; $('hudEnd').querySelector('p').textContent = [h.reason, h.goal === 'collect' || h.score ? `Score ${h.score}` : '', `Time ${clock(h.time)}`].filter(Boolean).join(' \u00b7 '); E.input.release(); }
  }
  const yardHud = createYardHud($('hudYard'), () => scene.game);      // (what may be put up inside another game: play/raise.js)
  // a settlement's buildings along the bottom: one is chosen, and a tap on the ground raises it there (the tap is heard further down)
  const build = { kind: null };
  function renderBuild(h) {
    const box = $('hudBuild'); if (!h.menu || h.status !== 'playing') { if (!box.hidden) { box.hidden = true; box.replaceChildren(); } build.kind = null; return; }
    // (the buttons are made once and then only marked: one that was replaced while a thumb was on it would never hear the tap)
    if (box.childElementCount !== h.menu.length) box.replaceChildren(...h.menu.map((m) => el('button', { class: 'hud-action', type: 'button', 'aria-pressed': false, data: { kind: m.kind },
      onclick: () => { const now = scene.game?.hud().menu?.find((x) => x.kind === m.kind); if (!now) return; build.kind = build.kind === m.kind ? null : m.kind; H.last = ''; if (build.kind) scene.game.say(now.can ? `${now.name}: ${now.note} Tap the ground to build it.` : `${now.name}: ${now.why}.`, 3.2); } }, m.name, el('small', { text: m.cost }))));
    box.hidden = false; h.menu.forEach((m, i) => { const b = box.children[i]; b.classList.toggle('cannot', !m.can); b.setAttribute('aria-pressed', String(build.kind === m.kind)); b.title = m.can ? m.note : `${m.note} ${m.why}.`; });
  }
  $('hudKeep').addEventListener('click', () => { if (!H.keep) return; const ops = Object.entries(H.keep).filter(([id]) => store.get(id)).map(([id, value]) => ({ op: 'set', id, path: 'c.mind.keep', value })); if (ops.length) { store.apply(ops, { label: 'Keep what was learned' }); toast('Kept in the world. It starts the next race knowing this much.', { kind: 'good', ms: 3200 }); } H.keep = null; $('hudKeep').hidden = true; });
  E.onUpdate(() => { renderHud(); { const G = scene.mode === 'play' ? scene.game : null, on = !!G?.race && !scene.racing?.film.on; raceHud.update(on ? G.race.view() : null, G); } if (turnHud.on) turnHud.place(headOf, $('bar').getBoundingClientRect().bottom); if (H.intro && performance.now() > H.intro) { H.intro = 0; $('hudIntro').style.opacity = 0; $('hud').classList.remove('introducing'); } });
  // the place after this one (settings.game.next): the game is stopped, the other world is fetched as from the list of templates, and played as soon as it stands
  const goNext = async (id) => { if (!TEMPLATES.some((t) => t.id === id)) return; setPlay(false); await startFrom(id); const t0 = performance.now(), go = () => { if (loading?.on && performance.now() - t0 < 90000) setTimeout(go, 150); else setPlay(true); }; setTimeout(go, 200); };
  $('hudNext').addEventListener('click', () => goNext($('hudNext').dataset.next)); window.__studio.goNext = goNext;
  $('hudAgainRide').addEventListener('click', () => player.film.open('last')); $('hudFilm').addEventListener('click', () => player.film.open('best')); $('hudAgain').addEventListener('click', () => { scene.again(); }); $('hudBack').addEventListener('click', () => { if (player.on) player.leave(); else setPlay(false); });

  // ------------------------------------------------------------------------------------------------ hands on the world
  const I = E.input, snapTo = (v, s) => Math.round(v / s) * s;
  // ---- the controls of the game (studio/padui.js designs them; engine/pads.js reads a controller by them)
  // What the world says about its controls is handed to the input layer and to the touch controls whenever it changes.
  const pads = createPadDesigner({ E, store, toast }); window.__studio.pads = pads;
  // what the game shows and what plays it, laid out on the game itself (screen.js)
  const screenTool = window.__studio.screen = createScreenDesigner({ E, store, scene, toast, layout, pads, el, play: (on) => setPlay(on, 2), hush: (on) => { audio.held = on; if (on) audio.suspend(); else audio.resume(); }, redraw: () => { H.last = ''; if (scene.mode === 'play') renderHud(); }, apart: () => clearAhead(), names: () => [...new Set(store.list().map((e) => (e.name || '').trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b)), wizard: () => wizards.screen(() => screenTool.open('parts')) });
  for (const id of ['bScreen', 'dScreen']) $(id).addEventListener('click', () => { S.panel = null; showPanels(); screenTool.open(); });
  const applyControls = () => { const c = store.doc.settings.controls || {}, hud = $('hud'), cluster = $('pad'), hand = E.input.mine.hand || c.hand;
    I.setPad(c);
    hud.dataset.hand = hand === 'left' ? 'left' : 'right'; hud.style.setProperty('--touch-size', c.touchSize ?? 1);
    if (c.padX >= 0 && c.padY >= 0) { cluster.dataset.placed = ''; cluster.style.setProperty('--pad-x', c.padX * 100 + '%'); cluster.style.setProperty('--pad-y', c.padY * 100 + '%'); } else { delete cluster.dataset.placed; cluster.style.removeProperty('--pad-x'); cluster.style.removeProperty('--pad-y'); } layout.apply(); };
  applyControls(); store.on(applyControls);
  // a controller that can shake does so for what happens to the player, where the world lets it (settings.controls.rumble)
  const SHAKE = { hurt: [0.8, 160], down: [1, 360], crash: [0.9, 220], thud: [0.4, 80], strike: [0.25, 50], defeat: [0.5, 120], shot: [0.2, 40], throw: [0.3, 70], burst: [0.5, 120], locked: [0.3, 90], win: [0.6, 380], lose: [1, 460], caught: [0.25, 220], standup: [0.3, 70], carve: [0.4, 120], landed: [0.6, 130], wipeout: [1, 480], rush: [0.14, 240], goal: [0.5, 140], stoked: [0.6, 200] }, MINE = { hurt: 1, down: 1, crash: 1, thud: 1, caught: 1, standup: 1, carve: 1, landed: 1, wipeout: 1, rush: 1 };
  scene.on.fx = (name, T, data) => { if (scene.game?.race && (!T || T === scene.game.player || name === 'go')) raceHud.fx(name, name === 'lap' ? { ...data, you: true } : data); if (name === 'odds' && T) turnHud.float(headOf, T.id, data.hit ? `\u2212${+(+data.n).toFixed(1)}` : 'Missed', `${data.hit ? '' : 'miss'}${T === scene.game?.player && data.hit ? ' mine' : ''}`); const k = SHAKE[name]; if (!k || !(I.pad.on || I.touch)) return; if (MINE[name] && scene.game && T && T !== scene.game.player) return; I.rumble(k[0], k[1]); };
  I.on('down', (x, y) => {
    if (designer.open || materials?.open || recipes?.open) return false;
    if (modeler.open) return modeler.down(x, y);
    if (scene.mode !== 'edit') return false;
    if (groomer.on) return groomer.down(x, y);
    const e = scene.selected && store.get(scene.selected); if (!e || e.locked) return false;
    // a handle is easy to catch beside the thing; where one lies behind the thing itself, only a touch right on it counts, and the thing is moved instead
    const hit = scene.pick(x, y), onIt = !!hit && hit.id === e.id, h = scene.handleAt(x, y, onIt ? 13 : I.touch ? 34 : 22), key = 'drag' + (++S.n);
    if (h === 'lift') { const p = E.project(e.pos); S.drag = { kind: 'lift', id: e.id, key, y0: y, pos0: e.pos.slice(), perPx: (p ? p[2] : E.cam.dist) * 2 * Math.tan(E.cam.fov / 2) / Math.max(1, E.canvas.clientHeight) }; return true; }
    if (h === 'turn') { S.drag = { kind: 'turn', id: e.id, key }; return true; }
    if (h === 'size') { const p = scene.onPlane(x, y, e.pos[1]); S.drag = { kind: 'size', id: e.id, key, d0: p ? Math.hypot(p[0] - e.pos[0], p[2] - e.pos[2]) : 1, s0: e.scale }; return true; }
    if (!onIt) return false;
    const p = scene.onPlane(x, y, hit.point[1]); if (!p) return false;
    S.drag = { kind: 'move', id: e.id, key, plane: hit.point[1], off: [p[0] - e.pos[0], p[2] - e.pos[2]], above: e.pos[1] - scene.layAt(e.pos[0], e.pos[2], e.kind) }; return true;      // above: how far over the ground it sits; it keeps that as it is dragged across hills
  });
  I.on('grabmove', (x, y) => {
    if (modeler.open) return modeler.move(x, y);
    if (groomer.on) return groomer.move(x, y);
    const d = S.drag, e = d && store.get(d.id); if (!e) return;
    const set = (path, value, label) => store.apply([{ op: 'set', id: e.id, path, value }], { label, merge: d.key });
    if (d.kind === 'move') { const p = scene.onPlane(x, y, d.plane); if (p) { const nx = snapTo(clamp(p[0] - d.off[0], -1000, 1000), scene.snap), nz = snapTo(clamp(p[2] - d.off[1], -1000, 1000), scene.snap); set('pos', [nx, +(scene.layAt(nx, nz, e.kind) + d.above).toFixed(3), nz], 'Move ' + e.name); } }
    else if (d.kind === 'lift') set('pos.1', snapTo(clamp(d.pos0[1] - (y - d.y0) * d.perPx, -50, 500), 0.05), 'Lift ' + e.name);
    else if (d.kind === 'turn') { const p = scene.onPlane(x, y, e.pos[1]); if (p && Math.hypot(p[0] - e.pos[0], p[2] - e.pos[2]) > 0.05) set('rot.1', snapTo(Math.atan2(p[0] - e.pos[0], p[2] - e.pos[2]) / RAD, 5), 'Turn ' + e.name); }
    else if (d.kind === 'size') { const p = scene.onPlane(x, y, e.pos[1]); if (p) set('scale', snapTo(clamp(d.s0 * Math.hypot(p[0] - e.pos[0], p[2] - e.pos[2]) / Math.max(0.05, d.d0), 0.05, 10), 0.05), 'Resize ' + e.name); }
  });
  I.on('grabend', () => { if (modeler.open) return modeler.up(); if (groomer.on) return groomer.up(); S.drag = null; store.mark(); });
  I.on('tap', (x, y) => { if (recipes?.open) return; if (designer.open) return designer.tap(x, y); if (materials.open) return materials.tap(x, y); if (modeler.open) return modeler.tap(x, y); if (builder.tap(x, y)) return;
    if (scene.mode === 'play') { const G = scene.game; if (G?.turns?.on) { const [p, id] = turnAt(x, y); G.turns.tap(p, id); return; } if (G?.raising?.ghost) { const hit = E.pick(x, y); if (hit) { G.raising.point(hit.point[0], hit.point[2]); H.last = ''; } return; } if (!G || !G.town || G.status !== 'playing') return; if (!build.kind) { G.say('Choose something to build, below.', 2.4); return; } const hit = E.pick(x, y); if (hit) G.build(build.kind, hit.point[0], hit.point[2]); return; }      // a settlement: what was chosen goes up where the ground was tapped
    if (scene.mode !== 'edit' || groomer.on) return; const hit = scene.pick(x, y); scene.select(hit?.id || null); });
  // the player's answer to someone who talks: sent to the game, which asks the voice (the chat's Claude) and says what comes back
  $('hudTalk').addEventListener('submit', (ev) => { ev.preventDefault(); const inp = $('hudTalkIn'), G = scene.game; if (!G || scene.mode !== 'play') return; if (G.ask(inp.value)) { inp.value = ''; H.last = ''; } });
  $('hudTalkIn').addEventListener('keydown', (ev) => { ev.stopPropagation(); if (ev.key === 'Escape') { ev.preventDefault(); ev.target.blur(); E.canvas.focus?.(); } });      // typing is typing: no key here is a game key or a studio shortcut
  I.on('pad', () => toast('Controller: ' + (controlsText(store.doc, 'pad') || 'the left stick moves, the right stick looks.') + ' Start stops.', { id: 'pad', icon: 'gamepad', ms: 4200 }));
  I.on('press', (name) => { if (recipes?.open) return recipes.key(name); if (designer.open) return designer.key(name); if (materials.open) return materials.key(name); if (modeler.open) return modeler.key(name); if (groomer.on && groomer.key(name)) return; if (builder.key(name)) return; if (name === 'menu' && racing?.esc()) return; if (name === 'c' && scene.mode === 'play' && scene.racing) { raceView(); return; } if (name === 'menu' && player.esc()) return; if (scene.mode === 'play') { if (name === 'a' || name === 'c') scene.press(name); else if (name === 'menu') setPlay(false); return; } if (name === 'delete') remove(); else if (name === 'focus') scene.frame(scene.selected); else if (name === 'menu') scene.select(null); });
  addEventListener('keydown', (ev) => {
    if (ev.target.matches?.('textarea, input, select')) return; const k = ev.key.toLowerCase(), mod = ev.ctrlKey || ev.metaKey;
    if (mod && k === 'z') { ev.preventDefault(); if (scene.mode === 'edit') (ev.shiftKey ? redo : undo)(); } else if (mod && k === 'y') { ev.preventDefault(); if (scene.mode === 'edit') redo(); }
    else if (!mod && !ev.altKey && /^[1-6]$/.test(ev.key) && (scene.mode === 'play' || ASK.perf)) { E.view = VIEWS[+ev.key - 1]; toast('View: ' + E.view, { id: 'view' }); }      // 1 final, 2 clay, 3 wireframe, 4 normals, 5 occlusion, 6 overdraw
    else if (!mod && ev.key === '0') perf(!PERF.on)
    else if (mod && k === 'd') { ev.preventDefault(); if (modeler.open) modeler.duplicate(); else if (scene.mode === 'edit') copy(); } else if (mod && k === 'enter') { ev.preventDefault(); setPlay(scene.mode !== 'play'); }
  });

  // ---- what a frame costs, over the picture: time between frames, draw calls and triangles as the renderer counts them (key 0, or ?perf)
  const PERF = { on: false, node: null, t: 0, ms: 16, worst: 0 };
  const perf = (on) => { PERF.on = on; if (on && !PERF.node) { PERF.node = el('div', { class: 'perf', 'aria-live': 'off' }); document.body.append(PERF.node); } if (PERF.node) PERF.node.hidden = !on; };
  E.onDraw((dt) => {
    if (!PERF.on) return; const ms = dt * 1000; PERF.ms += (ms - PERF.ms) * 0.08; PERF.worst = Math.max(PERF.worst * 0.995, ms); if ((PERF.t += dt) < 0.25 && !E.paused) return; PERF.t = 0;
    const r = E.three.renderer.info.render, m = E.three.renderer.info.memory;
    PERF.node.textContent = `${PERF.ms.toFixed(1)} ms  (worst ${PERF.worst.toFixed(0)})   ${r.drawCalls} draws   ${(r.triangles / 1000).toFixed(0)}k triangles   ${m.textures} textures${m.texturesSize ? ' ' + (m.texturesSize / 1048576).toFixed(0) + ' MB' : ''}   ${E.three.renderer.getPixelRatio().toFixed(2)}x   ${E.backend} ${E.tier}${E.view !== 'final' ? '   ' + E.view : ''}`;
  });
  // ---- a set's own fixed cameras: the view is held, the clock is stopped where it always stops, and what is seen is the same every time
  const shot = (n) => {
    const set = scene.set, sh = set?.info.shots?.[n]; if (!sh) { E.fixedCam = null; return false; }
    const at = [...scene.nodes.values()].find((x) => x.set)?.ent.pos || { x: 0, y: 0, z: 0 }, add = (p) => [p[0] + at.x, p[1] + at.y, p[2] + at.z];
    E.simulate(0.6); E.fixedCam = { eye: add(sh.eye), target: add(sh.target), fov: sh.fov }; E.paused = true; E.time = 12; return true;
  };
  window.__studio.shot = shot; window.__studio.perf = perf; window.__studio.ask = ASK;

  // ------------------------------------------------------------------------------------------------ keeping everything in step
  let saveT = 0; const save = () => { if (VISIT) return; clearTimeout(saveT); saveT = setTimeout(() => { try { localStorage.setItem(KEY, JSON.stringify(store.doc)); notices.kept(true); } catch { notices.kept(!!cloud?.state().project); } }, 500); };      // (a browser that keeps nothing: the world still lives in this page, and that is said)
  scene.on.select = () => { renderTree(); renderInspect(); refresh(); };
  // (The inspector is drawn again for a change that did not come from one of its own fields, but never from under somebody who is typing in it or has a list open: a button or a tick box that
  // holds the focus is no such thing, and gets the focus back by its id where it is still there, so that undo by the keyboard shows what it undid.)
  const typing = () => { const a = document.activeElement; return !!a && $('insp').contains(a) && (a.isContentEditable || a.tagName === 'TEXTAREA' || a.tagName === 'SELECT' || (a.tagName === 'INPUT' && !/^(checkbox|radio|button|submit|file)$/.test(a.type))); };
  store.on((ch) => { if (ch.all) { pulse = null; arrivingNow(); slot.look(); } if (hearing && scene.mode !== 'play') hearNow(); renderTree(); if (!fromInspector || ch.source === 'undo' || ch.source === 'redo') { if (!typing() || ch.all) { const a = document.activeElement, id = a && $('insp').contains(a) ? a.id : ''; renderInspect(); if (id && document.activeElement?.id !== id) document.getElementById(id)?.focus({ preventScroll: true }); } } else refreshWarns(); refresh(); save(); });
  modeler = createModeler({ E, store, scene, cat, el, $, field, toast, addKind, refresh, madeOf: (value, plain) => materials.options(value, plain), onMode: () => { S.n = 0; renderShelf(); renderTree(); renderInspect(); refresh(); } });
  builder = createBuilder({ E, store, scene, cat, manifest, el, $, field, toast, refresh: () => { S.n = 0; renderShelf(); renderInspect(); refresh(); }, closePanel: () => { if (!wide()) { S.panel = null; showPanels(); } } });
  designer = createDesigner({ E, store, scene, cat, el, $, field, toast, addKind, refresh, modelPicture: (kind) => modeler.picture(kind), onMode: () => { S.n = 0; renderShelf(); renderTree(); renderInspect(); refresh(); } });
  // files let fall on the picture: a surface or a sky (haven.js)
  { const files = (ev) => scene.mode === 'edit' && !ev.defaultPrevented && [...(ev.dataTransfer?.types || [])].includes('Files'); addEventListener('dragover', (ev) => { if (files(ev)) ev.preventDefault(); }); addEventListener('drop', (ev) => { if (!files(ev)) return; ev.preventDefault(); const l = [...ev.dataTransfer.files].filter((f) => /\.(zip|glb|gltf|bin|hdr|exr|jpe?g|png|webp)$/i.test(f.name)); if (l.length) haven.take(l); else toast('A model (.glb), a surface (.zip or its pictures) or a sky (.hdr) can be let fall here. Worlds are opened from the World menu.', { kind: 'warn' }); }); }
  materials = createMaterials({ E, store, scene, cat, manifest, el, $, field, toast, refresh, fromMB, haven: haven.open, onMode: () => { S.n = 0; renderShelf(); renderTree(); renderInspect(); refresh(); } });
  recipes = createParticleStudio({ E, store, scene, cat, el, $, field, toast, addKind, refresh, onMode: () => { S.n = 0; renderShelf(); renderTree(); renderInspect(); refresh(); } }); if (S.group === 'Effects') renderShelf();
  bringer = createBringer({ E, store, scene, cat, el, $, field, toast, addKind, refresh, designer, own, onMode: () => { S.n = 0; renderShelf(); renderTree(); renderInspect(); refresh(); } });      // (people of the user's own, from a file)
  // what the person has in front of them, for Claude: the model on the bench and the shape picked there, or the character
  grower = createGrower({ E, store, scene, cat, el, $, field, toast, addKind, refresh, onMode: () => { S.n = 0; renderShelf(); renderTree(); renderInspect(); refresh(); } }); designer = eitherBench(designer, grower);
  const focus = () => { if (grower.open) return grower.about(); if (recipes.open) return ` The person has the recipe "${recipes.id}" ("${recipes.doc().name}") open in the particle designer, at the layer "${recipes.doc().layers[recipes.layer]?.name || ''}". A request is about that recipe unless it says otherwise: set particles.${recipes.id} whole again with your changes. As it is now: ${JSON.stringify(recipes.doc()).slice(0, 5000)}`; if (designer.open) { const d = designer.doc(); return ` The person has the character "${designer.id}" ("${d.name}") open in the character designer, looking at the ${designer.part} section. A request is about that character unless it says otherwise: read them with the characters tool and set them again with your changes.`; } if (materials.open) { const d = materials.doc(); return materials.id ? ` The person has the material "${materials.id}" ("${d.name}") open on the bench. A request is about that material unless it says otherwise: read it with the materials tool and set what should change at materials.${materials.id}.<field>.` : ` The person is looking at the library surface "${materials.ref}" on the bench.`; } if (!modeler.open) return ''; const d = modeler.doc(), s = d.shapes.find((x) => x.id === modeler.sel); return ` The person has the model "${modeler.id}" ("${d.name}", ${d.shapes.length} shapes) open on the modelling bench${s ? `, with the shape ${s.id} ("${s.name}", ${s.kind}) selected` : ''}. A request is about that model unless it says otherwise: read it with the models tool and set it again with your changes.`; };
  focus.model = () => (modeler.open ? { id: modeler.id, doc: modeler.doc() } : null); focus.tree = () => (grower.open ? { id: grower.id, doc: grower.doc() } : null); focus.character = () => (designer.open && !grower.open ? { id: designer.id, doc: designer.doc() } : null);
  // (outside claude.ai there is no Claude given to the page: where there is a server, chat asks through it instead)
  const chat = createChat({ techniques, focus, E, store, scene, cat, manifest, toast, log: $('chatLog'), form: $('chatForm'), input: $('chatIn'), send: $('chatSend'), picture: $('chatPic'), viaServer: CLOUD && !visit ? () => cloudSample((body, signal) => { if (!cloud) throw Object.assign(new Error('The server is not ready yet.'), { code: 'no_project' }); return cloud.chat(body, signal); }) : null });
  // the people in a game answer through the same Claude the chat reaches (engine/play/voice.js)
  let voiceTold = false;
  scene.canVoice = () => chat.ready === true;
  if (!QS.has('still')) scene.dice = () => (Math.random() * 2 ** 31) | 0;      // what falls by chance falls otherwise each time a person plays; a page held still has the same luck every time
  scene.voice = (req) => chat.voice(req).catch((err) => { if (!voiceTold && (err?.code === 'budget' || err?.code === 'signed_out' || err?.code === 'no_project')) { voiceTold = true; toast(err.code === 'budget' ? 'Today\u2019s allowance for Claude is used up, so people say only their own lines.' : 'People answer through your account here: sign in and save the world to hear them.'); } throw err; });

  // the days of the people who live in a world are planned by the game, or by Claude where whoever plays has said yes (planner.js)
  planner = createPlanner({ el, store, chat }); scene.canPlan = () => planner.may(); scene.plan = (req) => planner.plan(req); window.__studio.planner = planner;
  { const b = el('button', { class: 'tb', type: 'button', id: 'mPlans', text: 'Who plans their days', onclick: () => { menu(false); planner.show(); } }); $('mPlayer').after(b); const seen = () => { b.hidden = !planner.here(); }; seen(); $('bMenu').addEventListener('click', seen); }
  // ---- learning the studio (learn.js): a welcome on a first visit, and lessons from the World menu
  const learn = createLearn({ store, scene, templates: TEMPLATES, sorts: SORTS, release: RELEASE, startFrom, setPlay, toast, chatOn: () => !!chat.ready, stars: (t) => ({ done: Math.min(t.goals, goalsKept.of(t.name.trim().toLowerCase()).length), of: t.goals }) }); window.__studio.learn = learn;

  // ------------------------------------------------------------------------------------------------ getting about: the rail, Find, the wizards (nav.js, wizards.js)
  const W = createWizard({ el, toast }), leaveBench = () => { for (const b of [designer, modeler, materials, recipes, grower]) if (b?.open) b.exit(); if (screenTool.isOpen) screenTool.close(); if (scene.mode === 'play') setPlay(false); };
  const panel = (id) => { S.panel = id; showPanels(); }, shelf = (g) => { S.group = g; S.find = ''; $('shelfFind').value = ''; renderShelf(); panel('pAdd'); }, settingsAt = (tab, find = '') => { scene.select(null); renderInspect(); panel('pInspect'); worldTabs.show(tab); if (find) { const i = $('worldFind'); if (i) { i.value = find; i.dispatchEvent(new Event('input')); } } };
  // ---- rooms: pages of their own that open over the studio and hand back what was made there (rooms.js)
  const seaHere = () => store.doc.settings.ground.water !== false && scene.terrain?.water != null && !!E.sea, roomsOf = { el, E, toast, save: saveFile, take: (text, name) => loadText(text, 'What came from ' + name), before: () => leaveBench(), ask: (messages) => chat.plan({ messages }), rooms: {
    land: { src: 'land.html', name: 'Landscapes', words: 'Raising the land', here: () => ({ chat: !!chat.ready, name: store.doc.meta.name, land: store.doc.settings.world.source === 'landscape' ? JSON.parse(store.doc.settings.world.land || '{}') : null }), give: {
      async land(d) { const [{ settingsFor }, { repair: repairLand }, { landOf }] = await Promise.all([import('../engine/lands/world.js'), import('../engine/lands/recipe.js'), import('../engine/lands/source.js')]); if (store.doc.settings.world.source !== 'landscape') throw new Error('This world lies on ground of its own. Open the land as a new world.'); const { land } = repairLand(d?.land), L = landOf(land), ops = Object.entries(settingsFor(land)).filter(([k]) => !/^(hour|game\.)/.test(k)).map(([k, value]) => ({ op: 'set', id: 'world', path: 'settings.' + k, value })); for (const e of store.list()) if (e.c?.player) { const [x, , z] = e.pos, h = L.heightAt(x, z); ops.push({ op: 'set', id: e.id, path: 'pos', value: [x, Math.max(h, L.waterAt(x, z, h) ?? -1e9) + 0.05, z] }); } store.apply(ops, { label: 'The land' }); refresh(); toast('The land is in your world', { kind: 'good', icon: 'terrain', undo }); } } },
    water: { src: 'water.html', name: 'Water Lab', words: 'Filling the lab with water', here: () => ({ sea: seaHere(), name: store.doc.meta.name }), give: {
      sea(d) { if (!seaHere()) throw new Error('This world has no sea.'); const ops = Object.entries(d?.settings || {}).filter(([k]) => /^(water\.[a-zA-Z]{2,20}|look\.wind)$/.test(k) && SETTINGS[k]).map(([k, value]) => ({ op: 'set', id: 'world', path: 'settings.' + k, value })); if (Array.isArray(d?.colour)) ops.push({ op: 'set', id: 'world', path: 'settings.water.colour', value: d.colour }); if (d?.clear) ops.push({ op: 'set', id: 'world', path: 'settings.water.clear', value: d.clear }); store.apply(ops, { label: 'Water from the lab' }); refresh(); toast('The lab\u2019s water is in your world', { kind: 'good', icon: 'water', undo }); },
      wave(d) { const at = waveSpot(); if (!at) throw new Error('There is no open water near what you are looking at. Turn to the sea in the studio first.'); const was = new Set(store.list().map((e) => e.id)); store.apply([{ op: 'add', entity: { kind: String(d?.kind || 'water:break'), name: 'Breaking wave', pos: [at[0], at[1], at[2]], rot: [0, at[3], 0], p: d?.p || {} } }], { label: 'Wave from the lab' }); const made = store.list().find((e) => !was.has(e.id)); if (made) scene.select(made.id); refresh(); toast('The wave is in your world', { kind: 'good', icon: 'water', undo }); } } } } };
  let roomer = null; const rooms = window.__studio.rooms = { list: roomsOf.rooms, get isOpen() { return !!roomer?.isOpen; }, get id() { return roomer?.id || null; }, shut: () => roomer?.shut(), async open(id) { roomer ||= (await import('./rooms.js')).createRooms(roomsOf); return roomer.open(id); } };      // (a game by itself has none of them)
  // where a wave can break: the nearest place to what is looked at with two to seven metres of water, running towards where it gets shallower
  const waveSpot = () => { const T = scene.terrain; if (!seaHere()) return null; for (let n = 0; n < 900; n++) { const a = n * 2.39996, r = 5 * Math.sqrt(n), x = E.cam.tx + Math.cos(a) * r, z = E.cam.tz + Math.sin(a) * r, d = T.water - T.heightAt(x, z); if (d < 2 || d > 7) continue; const gx = T.heightAt(x + 8, z) - T.heightAt(x - 8, z), gz = T.heightAt(x, z + 8) - T.heightAt(x, z - 8); if (Math.hypot(gx, gz) < 0.1) continue; return [Math.round(x * 10) / 10, T.water, Math.round(z * 10) / 10, Math.round(Math.atan2(gx, gz) * 180 / Math.PI)]; } return null; };
  const wizards = window.__studio.wizards = createWizards({ el, store, scene, toast, W, TEMPLATES, start: startFrom, refresh: () => { renderTree(); renderInspect(); refresh(); } }), edit = () => scene.mode === 'edit';
  const TOOLS = [
    { id: 'build', name: 'Build', icon: 'box', group: 'Build', say: 'The world, and everything in it.', words: 'editor scene back', rail: true, go: () => { if (!wide()) panel('pScene'); } },
    { id: 'people', name: 'People', icon: 'character', group: 'Make', say: 'Design a character, or bring one in.', words: 'character designer hero avatar lifelike armour moves', rail: true, gap: true, go: () => shelf('People') },
    { id: 'models', name: 'Models', icon: 'extrude', group: 'Make', say: 'Build a thing from shapes.', words: 'modeler mesh 3d made here shapes', rail: true, go: () => shelf('Made here') },
    { id: 'surfaces', name: 'Surfaces', icon: 'material', group: 'Make', say: 'Wood, stone, metal, and your own.', words: 'materials texture paint pbr', rail: true, go: () => shelf('Materials') },
    { id: 'haven', name: 'Surfaces, things and skies from outside', icon: 'image', group: 'Make', say: 'From Poly Haven, or from files.', words: 'glb gltf model import '+'poly haven hdri hdr texture scan download import ambientcg zip file photograph sky', go: () => haven.open('textures') },
    { id: 'plants', name: 'Trees', icon: 'tree', group: 'Make', say: 'Grow a tree or a bush.', words: 'plants grower vegetation forest', rail: true, go: () => shelf('Trees') },
    { id: 'effects', name: 'Effects', icon: 'sparkle', group: 'Make', say: 'Smoke, sparks, rain, leaves.', words: 'particles fire water', rail: true, go: () => shelf('Effects') },
    { id: 'screen', name: 'Screen', icon: 'layout', group: 'The game', say: 'What players see: readouts, buttons, bag, menus.', words: 'ui hud interface inventory menu picture buttons layout style kit design', rail: true, gap: true, go: () => screenTool.open() },
    { id: 'rule', name: 'Make something happen', short: 'Rules', icon: 'trigger', group: 'The game', say: 'When this, then that. In four questions.', words: 'rules trigger event logic wizard script door key timer win lose', rail: true, go: () => wizards.rule() },
    { id: 'controls', name: 'Controls', icon: 'gamepad', group: 'The game', say: 'Keys, touch buttons and game controllers.', words: 'keyboard joystick pad usb bluetooth rebind', rail: true, go: () => screenTool.open('keys') },
    { id: 'sound', name: 'Sound', icon: 'music', group: 'The game', say: 'Music, weather and noises.', words: 'audio pulse song volume midi', rail: true, go: () => settingsAt('sound') },
    { id: 'goal', name: 'Goal and rules', icon: 'flag', group: 'The game', say: 'What wins, lives, time, quest steps.', words: 'game settings score quest lives title', go: () => settingsAt('game') },
    { id: 'look', name: 'Picture', icon: 'sun', group: 'The game', say: 'Light, colour, mist, weather, style.', words: 'graphics grading sky clouds weather look style', go: () => settingsAt('look') },
    { id: 'place', name: 'Land and water', icon: 'terrain', group: 'Build', say: 'Hills, river, sea, grass, the hour.', words: 'ground terrain waves island time of day', go: () => settingsAt('place') },
    { id: 'land', name: 'Landscapes', short: 'Land', icon: 'terrain', group: 'Make', say: 'Land without an end, from a sentence, a slider or a brush.', words: 'landscape world generator terrain mountain river lake pond sea coast island forest jungle bamboo trees grass infinite endless valley', rail: true, go: () => rooms.open('land') },
    { id: 'water', name: 'Water Lab', short: 'Water', icon: 'water', group: 'Make', say: 'Seas, breaking waves and a wave tank; films of them.', words: 'sea ocean waves surf storm swell tank simulator video film export mp4 blender foam', rail: true, go: () => rooms.open('water') },
    { id: 'add', name: 'Add a thing', icon: 'add', group: 'Build', say: 'Models, houses, vehicles, animals.', words: 'shelf library assets', go: () => shelf('Models') },
    { id: 'chat', name: 'Ask Claude', icon: 'chat', group: 'Build', say: 'Say what you want changed, in plain words.', words: 'chat ai help assistant', go: () => { panel('pChat'); $('chatIn').focus(); } },
    { id: 'new', name: 'New game', icon: 'wand', group: 'Start and share', say: 'Step by step, from a ready-made one.', words: 'wizard template start create begin', go: () => wizards.game() },
    { id: 'publish', name: 'Publish', icon: 'share', group: 'Start and share', say: 'The whole game as a page of its own.', words: 'export share ship release web app', rail: true, gap: true, go: () => $('bPublish').click() },
    { id: 'player', name: 'See it as a player', icon: 'play', group: 'Start and share', say: 'Title page, Play, and nothing of the studio.', words: 'preview full screen', go: () => $('mPlayer').click() },
    { id: 'world', name: 'World file', icon: 'folder', group: 'Start and share', say: 'Save, open, copy, and this page.', words: 'save load import export text about release', go: () => menu(true) },
    { id: 'mute', name: 'Sound on or off', icon: 'sound', group: 'Start and share', say: 'For you, not for your players.', words: 'mute volume', go: () => $('bSound').click() },
    { id: 'learn', name: 'Lessons', icon: 'tutorial', group: 'Start and share', say: 'A minute or two each, with your own hands.', words: 'tutorial help guide how', rail: true, go: () => { menu(true); $('mLearn').scrollIntoView({ block: 'center' }); } },
  ];
  const SETTING_TAB = (k) => (/^(game|camera|controls|screen)\./.test(k) ? 'game' : /^sound\./.test(k) ? 'sound' : /^(ground|water|hour|gravity)/.test(k) ? 'place' : 'look');
  const nav = window.__studio.nav = createNav({ el, tools: TOOLS, wide, before: (t) => { if (t?.id === 'mute') return; if (t && ['screen', 'controls'].includes(t.id) && scene.mode === 'play') return; if (screenTool.isOpen || scene.mode === 'play' || designer.open || modeler.open || materials.open || recipes.open || grower.open) leaveBench(); }, sources: [
    (w) => Object.entries(SETTINGS).map(([k, d]) => ({ name: d.label, words: k.replace('.', ' '), what: 'Setting', icon: 'sliders', k: rank(w, d.label, k.replace('.', ' ')) - 4, go: () => (k.startsWith('screen.') ? screenTool.open('look') : k === 'controls.keys' ? screenTool.open('keys') : settingsAt(SETTING_TAB(k), d.label)) })),
    (w) => store.list().map((e) => ({ name: e.name || cat.kinds[e.kind]?.label || e.kind, what: 'In the scene', icon: 'select', k: rank(w, e.name || cat.kinds[e.kind]?.label || ''), go: () => { scene.select(e.id); $('aFocus').click(); if (!wide()) panel('pInspect'); } })).filter((r) => r.k).slice(0, 8),
    (w) => Object.entries(cat.kinds).filter(([, k]) => !k.hidden).map(([kind, k]) => ({ name: k.label, words: k.group, what: `Add: ${k.group || 'thing'}`, icon: 'add', k: rank(w, k.label || '', k.group) - 8, go: () => addKind(kind) })).filter((r) => r.k > 0).slice(0, 40),
    (w) => TEMPLATES.map((t) => ({ name: t.name, words: (t.like || []).join(' '), what: 'Start from', icon: 'template', k: rank(w, t.name, (t.like || []).join(' ')) - 2, go: () => startFrom(t.id) })),
    (w) => learn.list().map((l) => ({ name: l.name, words: l.blurb, what: 'Lesson', icon: 'tutorial', k: rank(w, l.name, l.blurb), go: () => learn.start(l.id) })),
  ] });
  $('aRule').addEventListener('click', () => { if (!modeler.open) wizards.rule(scene.selected); });
  $('dMore').addEventListener('click', () => { S.panel = null; showPanels(); nav.find(); }); $('mWizard').addEventListener('click', () => { menu(false); wizards.game(); }); $('mLand').addEventListener('click', () => { menu(false); rooms.open('land'); }); $('mWater').addEventListener('click', () => { menu(false); rooms.open('water'); });
  { let was = ''; E.onUpdate(() => { const now = grower.open ? 'plants' : designer.open ? 'people' : modeler.open ? 'models' : materials.open ? 'surfaces' : recipes.open ? 'effects' : screenTool.isOpen ? 'screen' : 'build'; if (now !== was) nav.at(was = now); }); }
  addEventListener('keydown', (ev) => { if ((ev.ctrlKey || ev.metaKey) && !ev.shiftKey && !ev.altKey && ev.key.toLowerCase() === 'k' && !player.on && !(loading?.on)) { ev.preventDefault(); ev.stopPropagation(); if (nav.isOpen) nav.shut(); else if (!W.isOpen) nav.find(); } }, true);
  // ---- what the studio and its games tell of their own accord (notices.js)
  notices = window.__studio.notices = createNotices({ toast, E, scene, look: () => $('hud').dataset.hud, setQuality: setPicture, pads: () => pads.open('pad'), player: () => !!player.on, chatShown: () => wide() || S.panel === 'pChat', openChat: () => { if (S.panel !== 'pChat') openPanel('pChat'); }, openWorld: () => menu(true), save: worldOut, whatIsNew: TEMPLATES.some((t) => t.since === RELEASE) ? () => { learn.welcome(); document.querySelector('#learnWelcome [data-sort="new"]')?.click(); } : null });
  eyes.padKey = notices.padKey; chat.onDone = notices.chat; if (!VISIT) notices.release(RELEASE);
  renderLearn = () => $('mLearn').replaceChildren(...learn.list().map((l) => el('button', { class: 'tb', type: 'button', data: { lesson: l.id }, title: l.blurb, text: l.done ? `${l.name} (done)` : l.name, onclick: () => { menu(false); learn.start(l.id); } })),
    el('button', { class: 'tb btn--quiet', type: 'button', id: 'mWelcome', text: 'Show the welcome again', onclick: () => { menu(false); learn.welcome(); } }));
  // a first visit: nothing kept in this browser and no world asked for. (Pages run with the loop stopped are tests: they ask with ?welcome=1.)
  if (QS.get('welcome') === '1' || (learn.firstVisit() && !first && !VISIT && !QS.has('still') && QS.get('welcome') !== '0')) learn.welcome();
  window.__studio.chat = chat; window.__studio.modeler = modeler; window.__studio.designer = designer; window.__studio.materials = materials; window.__studio.recipes = recipes; window.__studio.bringer = bringer; window.__studio.grower = grower; window.__studio.builder = builder; window.__studio.addKind = addKind; window.__studio.setPlay = setPlay; window.__studio.startFrom = startFrom;
  renderShelf(); renderTree(); renderInspect(); refresh();
  try { window.claude?.hot?.snapshot?.(() => ({ doc: store.doc, cam: { tx: E.cam.tx, ty: E.cam.ty, tz: E.cam.tz, yaw: E.cam.yaw, pitch: E.cam.pitch, dist: E.cam.dist } })); } catch { /* no host: nothing to hand over */ }
  if (CLOUD && !visit) { const { createCloud } = await import('./cloud.js');
    cloud = createCloud({ base: CLOUD, store, cat, repair, toast, tracks, box: $('mCloud'), reserved: TEMPLATES.map((t) => t.id), link: (slug) => `${location.origin}${location.pathname}?game=${slug}${SERVER.fromLink ? '&cloud=' + encodeURIComponent(CLOUD) : ''}` });
    const MARK = { off: '', saved: 'Saved to the cloud', waiting: 'Changes not saved yet', saving: 'Saving to the cloud', error: 'Not saved: the server could not be reached', apart: 'Not being saved: changed elsewhere' };
    cloud.onStatus = (st) => { const b = $('bMenu'); if (st.project) b.dataset.cloud = st.status; else delete b.dataset.cloud; b.title = 'World: start again, copy it, load one' + (st.project && MARK[st.status] ? '. ' + MARK[st.status] : ''); b.setAttribute('aria-label', st.project && MARK[st.status] ? 'World. ' + MARK[st.status] : 'World'); notices.cloud(st); };
    cloud.onOpen = (p, problems) => { scene.open(); menu(false); swapped(problems.length ? `Opened \u201c${p.name}\u201d, with ${problems.length} thing${problems.length > 1 ? 's' : ''} mended` : `Opened \u201c${p.name}\u201d`, { kind: 'good' }, true); };
    $('mCloudSec').hidden = false; window.__studio.cloud = cloud; pulse = null; renderInspect(); }      // (drawn again: the Sound section has more to offer now that there is a server)
  if (ASK.view) E.view = ASK.view; if (ASK.perf) perf(true); if (ASK.game) player.enter('address'); else if (ASK.play) setPlay(true); if (ASK.shot) shot(ASK.shot);
  if (!new URLSearchParams(location.search).has('still')) E.start();
  await Promise.race([E.standing(), new Promise((r) => setTimeout(r, 2500))]);      // (a tree, or its picture, stands in the first picture there is)
  boot.all(); boot.line.textContent = 'Opening the doors'; boot.card.classList.add('done'); document.body.classList.add('live');
  if ('still' in document.documentElement.dataset) boot.card.remove(); else setTimeout(() => boot.card.remove(), 1100);      // (the doors take a second to part; a page held still has them off at once)
}

const hot = window.claude?.hot;
const go = (saved) => main(saved || {}).catch((e) => { console.error(e); boot.fail('Something went wrong while starting: ' + (e?.message || e)); });
if (hot?.ready) hot.ready(go); else go(hot?.data);

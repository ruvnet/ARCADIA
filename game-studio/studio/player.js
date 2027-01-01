// A game by itself: the page with the studio put away. This is what somebody who was sent a finished game sees: its title card (its name, a line, Continue or Play), then the game; and the same
// card again when it is halted, with what they can set for themselves, whom to thank, and a way to begin anew. The studio's own bar, panels and handles are not there to be found.
//   const P = createPlayer({ store, scene, E, audio, setPlay, saveSound, settings, slot, planner, manifest });
//   P.enter('address')     the page was opened as a game (?game=..., or a published one): there is no studio to go back to. If the game stands already, halted, Play has nothing to wait for
//   P.enter('studio')      the builder asked to see it as a player would: Esc, or the card, goes back
//   P.leave()              back to the studio          P.on -> false | 'address' | 'studio'          P.esc() -> what Esc does here          P.halt(on)     the game stands still behind the card, or goes on
// Where the player was is kept by itself (studio/saved.js); a phone that is put away and taken out again goes on where it was, sound too.
import { SEA, BOARD, BOARDSAY } from './playset.js';
import { dayOf, saysOf } from '../engine/surf/day.js';
import { controlsText, padNames, keyNames } from '../engine/play/controls.js';
import { createFilmUi } from './film.js';
import { GROUPS, tricksFor } from '../engine/surf/list.js';
import { GOES } from '../engine/surf/ride.js';
import { cardView } from '../engine/cardview.js';
import { createLateFinder } from '../engine/audio/latefind.js';
import { mountIcons } from './ui/icons.js';

const $ = (id) => document.getElementById(id), LONG = 60;      // (seconds of play after which beginning anew asks twice)

export function createPlayer({ el, store, scene, E, audio, setPlay, saveSound, settings, slot = () => null, planner = () => null, racing = () => null, company = () => null, manifest, by = '', toast = () => {} }) {
  const P = { on: false, page: 'title', halted: false }, root = $('player'), card = $('playerCard'), menu = $('playerMenu'), corner = $('playerMenuBtn'), go = $('playerGo'), anew = $('playerNew'), face = $('playerFace'), leaf = $('playerLeaf');
  const game = () => store.doc.settings.game, title = () => (game().title || store.doc.meta?.name || 'A game').trim(), G = () => (scene.mode === 'play' ? scene.game : null), button = (what) => menu.querySelector(`[data-do="${what}"]`); let view = null, sways = 0, sure = 0;

  // ---- before one paddles out: which sea, and which board (studio/playset.js). What is chosen is said in a line, and holds from the next time one begins
  const surfBox = $('playerSurf'); function quiver(off) {
    surfBox.hidden = !!off || !settings?.surfs?.(); if (surfBox.hidden) return; const first = store.list().find((e) => /^water:break/.test(e.kind)), D = dayOf(settings.now.sea, store.doc.meta?.name || game().title || ''), sea = first ? { height: 1.8, character: 0.5, ...first.p } : null;
    const pick = (id, label, list) => { const s = el('select', { id: 'psurf-' + id, class: 'select' }, ...list.map(([v, t]) => el('option', { value: v, text: t, selected: settings.now[id] === v }))); s.addEventListener('change', () => { settings.set(id, s.value); quiver(); $('psurf-' + id)?.focus({ preventScroll: true }); }); return el('div', { class: 'player-surf-f' }, el('label', { for: 'psurf-' + id, text: label }), s); };
    surfBox.replaceChildren(pick('sea', 'Sea', SEA), pick('board', 'Board', BOARD), el('p', { class: 'hint', text: `${D ? saysOf(D, sea) : `${sea.height.toFixed(1)} m, as this place is made`}. ${settings.now.board === 'place' ? '' : BOARDSAY[settings.now.board]}`.trim() }));
  }
  const other = (g) => !!g?.surf?.mine && !!settings?.surfs?.() && (g.surf.mine.sea !== settings.now.sea || g.surf.mine.board !== settings.now.board);      // (a game that stands already behind the card was put up for what was chosen before)

  // ---- the card. page: 'title' before the game, 'halted' in the middle of it. A leaf over it: the settings, the credits
  const paint = () => {
    const halted = P.page === 'halted', kept = halted ? null : slot()?.here(), who = String(game().by || by || '').trim(), line = (game().brief || '').trim(), how = controlsText(store.doc, E.input.pad?.on ? 'pad' : E.input.touch ? 'touch' : 'keys'), said = (id, text) => { $(id).textContent = text; $(id).hidden = !text; };
    card.dataset.page = P.page; said('playerOver', halted ? 'Halted' : who ? `by ${who}` : ''); $('playerTitle').textContent = title(); said('playerBrief', halted ? '' : line); said('playerWhere', kept ? slot().words(kept) : halted && G()?.quest?.length ? slot()?.words({ about: { of: G().quest.length, step: G().step, text: G().quest[G().step]?.text || '' } }) || '' : '');
    go.textContent = halted ? 'Go on' : kept ? 'Continue' : 'Play'; anew.hidden = !(halted || kept); anew.textContent = halted ? 'Start again' : 'New game'; sure = 0; said('playerHow', how); quiver(halted || kept);      // (how it is played, in the words of whatever this person has in their hands: engine/play/controls.js)
    button('tricks').hidden = !settings?.surfs?.(); button('film').hidden = !halted || !film.can();
    const b = button('sound'), q = planner(); b.textContent = audio.muted ? 'Sound is off' : 'Sound is on'; b.setAttribute('aria-pressed', String(!audio.muted)); const plans = button('plans'); plans.hidden = !q?.here(); plans.textContent = q?.saying() || '';      // (where people live and Claude can be asked: who plans their days, studio/planner.js)
    const co = company(); button('others').hidden = co?.wire.state !== 'on'; button('others').textContent = co?.on ? `You play with ${co.wire.here().length || 'nobody yet'}` : 'Play with others';      // (who else has this page open: studio/together.js)
    button('back').hidden = P.on !== 'studio'; button('full').hidden = !(document.fullscreenEnabled && document.documentElement.requestFullscreen);      // (an iPhone's Safari has none for a page, and a frame may be forbidden it)
    button('full').textContent = document.fullscreenElement ? 'Leave full screen' : 'Full screen';
  };
  // (behind the title the game is seen from its own view, a little way off: engine/cardview.js. Behind a halted game it is seen as it was)
  const stand = () => { try { view = cardView(E, scene, store.doc); E.fixedCam = { eye: view.eye, target: view.target, fov: view.fov }; } catch (err) { view = null; E.fixedCam = null; console.warn('no view for the title:', err?.message || err); } }, unstand = () => { if (view) E.fixedCam = null; view = null; };
  // (a page inside a frame that nobody has touched yet may not take the focus, and trying is written to the console as a violation: there the button has it from the first touch or key on)
  const mayFocus = () => { try { return window.parent === window || !navigator.userActivation || navigator.userActivation.hasBeenActive; } catch { return true; } };
  const show = (page) => { P.page = page; shut(); paint(); card.hidden = false; corner.setAttribute('aria-expanded', String(page === 'halted')); document.body.classList.add('carded'); if (page === 'title') { sways = 0; stand(); } else unstand(); if (mayFocus()) go.focus({ preventScroll: true }); };
  const hide = () => { card.hidden = true; shut(); corner.setAttribute('aria-expanded', 'false'); document.body.classList.remove('carded'); unstand(); };
  P.halt = (on) => { P.halted = on; E.paused = on; E.input.active = !on; E.input.release?.(); if (on) { slot()?.keep(); audio.held = true; audio.suspend(); } else { audio.held = false; audio.resume(); } };

  // ---- beginning. The game may stand already, halted behind the card (a game by itself is put up as one from the start: studio.js); in the studio it is put up now
  const begun = (fresh) => { const g = G(), said = !fresh && slot()?.changed(g); if (said) toast(said, { icon: 'info', ms: 9000 }); };
  const begin = (goOn, asked = false) => {
    if (!asked && planner()?.before(() => begin(goOn, true))) return; if (racing()?.here() && !racing().going) { hide(); racing().open(); return; } const kept = goOn ? slot()?.here() : null, g = G(); hide(); audio.held = false; audio.resume();
    if (g && P.halted && !(g.time > 0) && other(g)) { P.halt(false); scene.from = null; scene.again(); return; }
    if (g && P.halted && (goOn || !(g.time > 0))) { P.halt(false); scene.on.mode?.('play'); begun(!g.wentOn); return; } P.halt(false);
    scene.from = kept ? kept.data : null; if (scene.mode === 'play') scene.again(); else setPlay(true); if (kept) { let n = 0; const wait = setInterval(() => { if (G()?.wentOn) begun(false); if (G()?.wentOn || ++n > 240) clearInterval(wait); }, 250); }
  };
  P.race = () => { hide(); P.halt(false); scene.from = null; if (scene.mode === 'play') scene.again(); else setPlay(true); };      // (a race that was chosen on its own page begins: studio/race.js)
  P.go = () => { if (card.hidden) return; go.click(); }; P.paint = () => { if (P.on && !card.hidden) paint(); };
  P.again = () => { hide(); P.halt(false); scene.from = null; if (scene.mode === 'play') scene.again(); else setPlay(true); };
  go.addEventListener('click', () => { if (P.page === 'halted') { hide(); P.halt(false); } else begin(true); });
  anew.addEventListener('click', () => { const g = G(), long = P.page === 'halted' ? (g?.time || 0) > LONG : (slot()?.here()?.about.time || 0) > LONG; if (long && performance.now() - sure > 5000) { sure = performance.now(); anew.textContent = 'From the beginning?'; return; } if (P.page === 'halted') P.again(); else begin(false); });      // (what is kept is let go of once the new game has got going)

  // ---- a leaf over the card
  // (how late the sound comes here is found by tapping with a click, engine/audio/latefind.js. The click has a clock of its own: a song that is halted stays where it is)
  let found = null; const finder = createLateFinder({ tell: (F) => found?.(F) }); P.finder = finder;
  const shut = () => { found = null; finder.stop(); leaf.hidden = true; face.hidden = false; leaf.replaceChildren(); };
  const turn = (name, ...body) => { const back = el('button', { class: 'iconbtn', type: 'button', id: 'playerBack', 'aria-label': 'Back', onclick: () => { shut(); paint(); go.focus({ preventScroll: true }); } }, el('span', { data: { icon: 'back' } })); leaf.replaceChildren(el('header', { class: 'player-leaf-head' }, back, el('h2', { class: 'dialog-title', text: name })), el('div', { class: 'player-leaf-body' }, ...body)); mountIcons(leaf); face.hidden = true; leaf.hidden = false; back.focus({ preventScroll: true }); };
  // what whoever plays can set for themselves (studio/playset.js). It is heard, and seen, at once
  P.setting = () => {
    const rows = settings.rows().map((r) => {
      const id = 'pset-' + r.id, now = settings.now[r.id], row = el('div', { class: 'f' }, el('label', { for: id, text: r.label }));
      if (r.t === 'range') { const out = el('output', { class: 'player-out', for: id, text: r.show(now) }), inp = el('input', { type: 'range', id, min: r.min, max: r.max, step: r.step, value: now }); inp.addEventListener('input', () => { const v = settings.set(r.id, +inp.value)[r.id]; out.textContent = r.show(v); if (r.id === 'sound' || r.id === 'music') { if (v > 0 && audio.muted) { audio.mute(false); saveSound?.(); } if (P.halted) audio.resume(); } }); row.append(el('div', { class: 'pair' }, inp, out)); }
      else { const cur = now === 'usual' && r.usual ? r.usual() : now, seg = el('div', { class: 'seg', role: 'group', id, 'aria-label': r.label }, ...r.options.map(([v, t]) => el('button', { type: 'button', text: t, data: { v: String(v) }, 'aria-pressed': String(v === cur), onclick: () => { settings.set(r.id, v); for (const b of seg.children) b.setAttribute('aria-pressed', String(b.dataset.v === String(v))); } }))); row.append(seg); }
      return r.note ? el('div', {}, row, el('p', { class: 'hint', text: r.note }), r.find ? el('button', { class: 'tb btn--small', type: 'button', id: 'psetFind', text: 'Find it by tapping', onclick: () => P.finding() }) : null) : row; });
    turn('Settings', ...rows, el('p', { class: 'hint', text: 'These are yours, on this device. They change nothing in the game.' }));
  };
  // how late the sound comes: a click plays, and they tap with what they hear. What is found is set, and said
  P.finding = () => {
    const WHY = { uneven: 'Those taps lay too far apart from one another to tell by.', few: 'Too few taps came to tell by.', quiet: 'Too few taps came to tell by. If no click was heard, see that the sound is on and that the phone is not set to silent.', silent: 'No click can be played here just now. The slider can still be set by hand.' };
    const said = el('p', { class: 'player-tap-said', id: 'psetTapSaid', role: 'status' }), pad = el('button', { class: 'player-tap', type: 'button', id: 'psetTap', text: 'Tap' }), more = el('button', { class: 'tb btn--small', type: 'button', id: 'psetTapAgain', text: 'Once more', onclick: () => again() }), back = el('button', { class: 'tb btn--small', type: 'button', id: 'psetTapBack', text: 'Back to the settings', onclick: () => { found = null; finder.stop(); P.setting(); } });
    const tap = (ev) => { ev.preventDefault(); if (!finder.on) return; finder.tap(); pad.classList.remove('struck'); void pad.offsetWidth; pad.classList.add('struck'); };
    pad.addEventListener('pointerdown', tap); pad.addEventListener('keydown', (ev) => { if ((ev.key === ' ' || ev.key === 'Enter') && !ev.repeat) tap(ev); });
    const tell = (F) => { const r = F.result; pad.disabled = !F.on; more.hidden = F.on;
      if (F.on) said.textContent = F.taps ? `${F.taps} of ${F.of}` : 'Listen for the click, then tap with it.';
      else if (r?.ok) { const v = settings.set('late', r.late).late; said.textContent = v ? `What you hear comes ${Math.round(v * 1000)} thousandths of a second late. That is set now.` : 'What you hear comes when it should. Nothing needs setting.'; }
      else said.textContent = WHY[r?.why] || WHY.few; };
    const again = () => { found = tell; finder.start(); if (finder.on) pad.focus({ preventScroll: true }); };
    turn('Sound that comes late', el('p', { class: 'hint', text: `A click plays. Tap the pad each time you hear it, ${finder.of === 10 ? 'ten' : finder.of} times. Go by your ears and not by your eyes.` }), pad, said, el('div', { class: 'player-tap-foot' }, more, back)); again();
  };
  // the last ride, looked at again. The card, or the end of the game, waits behind it
  const film = P.film = createFilmUi({ el, scene, E });
  // every trick there is on a wave, and how it is pressed; what has been done in this game is ticked (engine/surf/list.js)
  P.tricks = () => {
    const g = G(), T = g?.player, R = T?.surf, me = store.list().find((e) => e.c?.player), long = R ? { wet: R.wet, nosey: R.nosey } : (() => { const b = settings.now.board === 'place' ? me?.c?.surf?.board : settings.now.board, K = GOES[b] || GOES.short; return { wet: !K.flies, nosey: !!K.nose }; })(), known = g?.surf?.known || new Set(), all = tricksFor(long);
    const dev = E.input.pad?.on ? 'pad' : E.input.touch ? 'touch' : 'keys', n = dev === 'pad' ? padNames(store.doc) : keyNames(store.doc), two = long.nosey ? ['Snap', 'Nose or Tuck'] : ['Snap', 'Tuck'], hands = dev === 'touch' ? '' : `${n.a} is ${two[0]} on the wave${long.wet ? '' : ' and Flip in the air'}. ${n.b} is ${two[1]} on the wave${long.wet ? '' : ' and Grab in the air'}.`;
    turn('Tricks', hands ? el('p', { class: 'hint', text: hands }) : null, ...GROUPS.filter(([id]) => all.some((q) => q.group === id)).map(([id, name]) => el('section', { class: 'player-tricks' }, el('h3', { text: name }), el('ul', {}, ...all.filter((q) => q.group === id).map((q) => el('li', { class: known.has(q.id) ? 'done' : '' }, el('b', { text: q.name }), known.has(q.id) ? el('span', { class: 'player-trick-done', text: 'Done' }) : null, el('span', { class: 'player-trick-how', text: q.how })))))));
  };
  // whom to thank: put together from what is in this game (engine/ship.js)
  P.credits = async () => { const { thanksOf } = await import('../engine/ship.js'), list = thanksOf(store.doc, manifest); turn('Credits', el('ul', { class: 'player-thanks' }, ...list.map((t) => el('li', {}, el('span', { text: t.line }), t.what && t.who && t.who !== 'Arcadia' ? el('small', { text: t.who === 'NVIDIA' ? `The models: ${t.what}.` : '' }) : null)))); };
  const thanks = async () => { try { const { thanksOf } = await import('../engine/ship.js'), list = thanksOf(store.doc, manifest), nv = list.find((t) => t.who === 'NVIDIA'); $('playerCredit').textContent = `${nv ? 'Models: NVIDIA SimReady Assets (nvidia/simready-assets on Hugging Face), \u00a9 NVIDIA Corporation, CC BY 4.0; converted and simplified. ' : ''}Made in Arcadia, with three.js (MIT) and ${list.some((t) => t.who === 'Jolt Physics') ? 'Jolt Physics (MIT)' : 'Rapier (Apache 2.0)'}.`; } catch { $('playerCredit').textContent = 'Made in Arcadia, with three.js.'; } };

  // a published game is kept on the device as soon as it stands, whole: from then on it plays with no network (platform/web/sw.template.js). What this device asks for is in game.json (engine/shipping.js)
  P.whole = null; const keepWhole = async () => {
    const W = navigator.serviceWorker; if (!W || document.documentElement.dataset.game == null || !document.querySelector('link[rel="manifest"]')) return;
    try { const g = await (await fetch('game.json')).json(), me = E.SOFT ? 's' : E.LOW ? 'p' : 'c', at = (await W.ready).active; if (!Array.isArray(g.files) || !at) return; W.addEventListener('message', (ev) => { if (ev.data?.arcadia === 'whole') P.whole = { had: ev.data.had, lost: ev.data.lost }; }); at.postMessage({ arcadia: 'keep', files: g.files.filter(([, on]) => String(on).includes(me)).map(([f]) => f) }); } catch { /* it plays all the same, as long as there is a network */ }
  };

  // ---- in and out
  P.enter = (from = 'address') => {
    if (P.on) return; P.on = from === 'studio' ? 'studio' : 'address'; const stands = P.on === 'address' && scene.mode === 'play'; if (!stands && scene.mode === 'play') setPlay(false);
    scene.select(null); document.body.classList.add('player'); root.hidden = false; $('hudBack').textContent = 'Back to the studio'; $('hudBack').hidden = P.on !== 'studio'; settings?.words(true); thanks(); if (stands) { P.halted = true; document.body.classList.add('playing'); } show('title'); if (P.on === 'address') setTimeout(keepWhole, 1200);
  };
  P.enter.again = () => { P.halted = scene.mode === 'play'; if (P.halted) { E.paused = true; E.input.active = false; } show('title'); };
  P.leave = () => { if (!P.on) return; if (scene.mode === 'play') slot()?.keep(); P.on = false; hide(); P.halt(false); document.body.classList.remove('player'); root.hidden = true; settings?.words(false); $('hudBack').textContent = 'Back to building'; $('hudBack').hidden = false; if (scene.mode === 'play') setPlay(false); if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {}); };
  P.pause = () => { if (!P.on || !card.hidden || scene.mode !== 'play' || scene.loading || (G() && G().status !== 'playing')) return false; P.halt(true); show('halted'); return true; };
  // Esc: a leaf is turned back; in the middle of a game it halts it; a halted game goes on, or, in the studio, is left for the studio, as its title card is
  P.esc = () => { if (!P.on) return false; if (!leaf.hidden) { shut(); paint(); go.focus({ preventScroll: true }); } else if (!card.hidden && P.page === 'halted' && P.on !== 'studio') { hide(); P.halt(false); } else if (!card.hidden) { if (P.on === 'studio') P.leave(); } else if (!P.pause() && P.on === 'studio') P.leave(); return true; };
  P.state = () => ({ on: P.on, card: !card.hidden && P.page === 'title', menu: !card.hidden && P.page === 'halted', title: title(), kept: !!slot()?.here(), whole: P.whole, leaf: leaf.hidden ? '' : leaf.querySelector('h2')?.textContent || '' });

  corner.addEventListener('click', () => { if (card.hidden) P.pause() || (P.on === 'studio' && P.leave()); else if (P.page === 'halted') { hide(); P.halt(false); } });
  menu.addEventListener('click', (ev) => { const what = ev.target.closest('button')?.dataset.do; if (!what) return;
    if (what === 'sound') { audio.mute(!audio.muted); saveSound?.(); paint(); return; }
    if (what === 'settings') { P.setting(); return; } if (what === 'film') { film.open('last'); return; } if (what === 'tricks') { P.tricks(); return; } if (what === 'credits') { P.credits(); return; }
    if (what === 'full') { (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(() => {}).finally(paint); return; }
    if (what === 'plans') { E.input.release?.(); planner()?.show(() => { paint(); button('plans').focus({ preventScroll: true }); }); return; }
    if (what === 'others') { E.input.release?.(); company()?.show(() => { if (!card.hidden) { paint(); button('others').focus({ preventScroll: true }); } }); return; }
    if (what === 'back') P.leave(); });
  addEventListener('keydown', (ev) => { if (ev.key !== 'Escape' || !P.on || card.hidden || (P.page === 'title' && leaf.hidden && !P.halted) || document.querySelector('.scrim:not([hidden])')) return; ev.preventDefault(); ev.stopPropagation(); P.esc(); }, true);      // (while the game stands still behind the card, no key is a key of the game: E.input.active)
  // behind the title the view sways a little about what it looks at, so that the place has depth
  E.onUpdate((dt) => { if (!view || E.SOFT || scene.loading || !E.fixedCam) return; sways += dt; const a = view.sway * Math.sin(sways * 0.16), [x, y, z] = view.target, dx = view.eye[0] - x, dz = view.eye[2] - z; E.fixedCam.eye = [x + dx * Math.cos(a) + dz * Math.sin(a), view.eye[1], z + dz * Math.cos(a) - dx * Math.sin(a)]; });      // (where a processor draws, it keeps still, so that it is drawn sharp)
  addEventListener('resize', () => { if (view) stand(); });
  return P;
}

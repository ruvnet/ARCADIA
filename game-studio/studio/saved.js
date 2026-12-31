// Where one was in a game, kept on this device by itself: every so often, at every step of the quest, and when the page is put away. One place for each game. The game says where it is
// (engine/play/progress.js), a little of it in each picture, so that keeping it never holds one up; this puts it away: in IndexedDB, or in localStorage where that cannot be had. Nothing
// here throws, whatever the browser will not do: then nothing is kept, and the game plays all the same. A game that is won or lost leaves nothing behind.
//
//   const V = createSaved({ el, store, scene, storage, idb, always })      storage, idb: the browser's own, or stand-ins;  always(): is this a game by itself? Then it is kept whatever its world says
//   await V.look()       what is kept of this world is fetched: asked when another world is opened      V.here() -> { at, about, data } | null      V.words(s) -> where they were, in a sentence
//   V.step(now)          once a picture      V.keep()   all at once, for a page that is going away      V.forget()      V.asks() -> is this world kept at all?
//   V.before(go) -> true when the card is shown first (go() is called once they have chosen): for Play in the studio; a game by itself has it on its title card (studio/player.js)
// The scene is given what to go on from in scene.from, which it uses for the next game it begins and then lets go of.
import { markOf, FORMAT } from '../engine/play/progress.js';
import { timeOf } from '../engine/play/lives.js';

const DB = 'arcadia-saves', HEAD = 'arcadia.saved.', EVERY = 12000, MOST = 600000, GAMES = 24, SLICE = 2;      // (milliseconds between one keeping and the next; characters; games; milliseconds of one picture)
const nameOf = (doc) => String(doc.settings?.game?.title || doc.meta?.name || 'a game').trim().toLowerCase().slice(0, 60);

export function createSaved({ el, store, scene, storage = null, idb, always = () => false }) {
  const V = { kept: null, wrote: 0, worst: 0 }, box = () => storage || localStorage, base = idb === undefined ? globalThis.indexedDB : idb; let next = 0, soon = 0, step = -1, then = null, under = null, opening = null, turn = 0, tries = 0;
  V.asks = () => always() || !!store.doc.settings.game?.saves;

  // -- the two places. Every answer is a value or null, and none takes longer than a breath
  const open = () => (opening ||= new Promise((res) => { const late = setTimeout(() => res(null), 1500), done = (v) => { clearTimeout(late); res(v); }; try { const r = base.open(DB, 1); r.onupgradeneeded = () => { r.result.createObjectStore('games', { keyPath: 'key' }); }; r.onsuccess = () => done(r.result); r.onerror = r.onblocked = () => done(null); } catch { done(null); } }));
  const run = async (mode, fn) => { const db = await open(); if (!db) return null; return new Promise((res) => { try { const tx = db.transaction('games', mode), rq = fn(tx.objectStore('games')); tx.oncomplete = () => res(rq?.result ?? true); tx.onerror = tx.onabort = () => res(null); } catch { res(null); } }); };
  const text = { read(k) { try { const s = JSON.parse(box().getItem(HEAD + k)); return s && s.data && typeof s.data === 'object' ? s : null; } catch { return null; } }, write(rec) { try { const t = JSON.stringify(rec); if (t.length > MOST) return false; box().setItem(HEAD + rec.key, t); return true; } catch { return false; } }, drop(k) { try { box().removeItem(HEAD + k); } catch { /* there was nothing to put it in either */ } } };
  // no more than so many games: the one that was left longest ago goes
  const tidy = () => run('readwrite', (s) => { const rq = s.getAll(); rq.onsuccess = () => { for (const r of (rq.result || []).sort((a, b) => b.at - a.at).slice(GAMES)) s.delete(r.key); }; });
  const put = (rec, now) => { V.kept = rec; V.wrote++; if (now) text.write(rec); run('readwrite', (s) => s.put(rec)).then((ok) => { if (ok == null) { if (!now) text.write(rec); } else if (!now) { text.drop(rec.key); if (V.wrote % 40 === 1) tidy(); } }); return true; };      // (now: the page is going away, and only what is written at once is sure to be there)

  V.look = async () => { const k = nameOf(store.doc), mine = ++turn; V.kept = null; const t = text.read(k), d = await run('readonly', (s) => s.get(k)); if (mine !== turn) return V.here(); const all = [t, d && d.data ? d : null].filter(Boolean).sort((a, b) => b.at - a.at); V.kept = all[0] || null; return V.here(); };
  V.here = () => { const s = V.kept; return s && V.asks() && s.key === nameOf(store.doc) && s.about?.time > 0 && s.data?.format === FORMAT ? s : null; };      // (what an older release wrote cannot be gone on from: it is not offered)
  V.forget = () => { const k = nameOf(store.doc); V.kept = null; text.drop(k); run('readwrite', (s) => s.delete(k)); };

  // -- keeping. What is said of it on a card is written beside it: nobody has to know how the rest is put together
  const about = (G) => ({ time: Math.round(G.time), step: G.step, of: G.quest?.length || 0, text: G.quest?.[G.step]?.text || '', score: G.score, hour: Math.round(G.hour * 100) / 100, day: G.day, season: G.alters.season, clock: (G.alters.now('world.clock') || 0) > 0 });
  const record = (G, data) => ({ key: nameOf(store.doc), at: Date.now(), of: markOf(store.doc), name: String(store.doc.settings.game.title || store.doc.meta?.name || '').slice(0, 60), about: about(G), data });
  const playing = () => (scene.mode === 'play' && scene.game?.noting ? scene.game : null), over = (G) => { if (G.status === 'playing') return false; if (V.kept?.key === nameOf(store.doc)) V.forget(); return true; };
  V.keep = () => { try { const G = playing(); if (!G || !V.asks() || over(G)) return false; const data = G.note(); if (!data || data.time < 5) return false; under = null; return put(record(G, data), true); } catch (err) { console.warn('the game could not be kept:', err?.message || err); return false; } };
  // once a picture: a few pieces of it, for no longer than SLICE. What the game does meanwhile may make two halves of it: a thing taken between them would be there twice. So it is begun again when anything has happened, and
  // where something happens all the time (a fight that does not end) it is done in one go
  V.step = (now = performance.now()) => {
    const G = playing(); if (!G || !V.asks()) { step = -1; under = null; return; }
    if (under) { if (under.G !== G || G.events.length !== under.n) { under = null; soon = now + 120; tries++; return; } const t = performance.now(), whole = tries > 8; try { for (;;) { const r = under.it.next(); if (r.done) { under = null; if (r.value && r.value.time >= 5) { put(record(G, r.value)); step = G.step; next = now + EVERY; } else soon = now + 1000; break; } if (!whole && performance.now() - t > SLICE) break; } if (!under) tries = 0; } catch (err) { under = null; next = now + EVERY * 5; console.warn('the game could not be kept:', err?.message || err); } V.worst = Math.max(V.worst, performance.now() - t); return; }
    if (G.status !== 'playing') { if (step !== 1e6) { over(G); step = 1e6; } return; } if (step < 0 || step === 1e6) { step = G.step; next = now + EVERY; return; }
    if ((G.step === step && now < next) || now < soon) return; soon = now + 1000; under = { G, it: G.noting(), n: G.events.length };      // (a step is kept as soon as it can be: while the year is still turning it is tried again a second later)
  };

  // -- where they were, in a sentence: the hour and the day only where the world has its own clock
  V.words = (s) => { const a = s.about; return `${a.of ? `Step ${Math.min(a.step + 1, a.of)} of ${a.of}${a.text ? `: ${a.text.replace(/\.?$/, '.')}` : '.'}` : (a.time < 45 ? 'Less than a minute in.' : `${Math.round(a.time / 60)} minute${Math.round(a.time / 60) > 1 ? 's' : ''} in.`)}${a.clock ? ` It was ${timeOf(a.hour)} of day ${a.day}, in ${a.season}.` : ''}`; };
  // what is said when not all of it fitted any more: the world was changed since
  V.changed = (G) => (G?.wentOn && !G.wentOn.whole ? `This game has been changed since you left it. What still fits is as you left it${G.wentOn.lost.length ? `; ${G.wentOn.lost.join(', and ')}` : ''}.` : '');

  // -- the card, for Play in the studio
  const said = el('p', {}), when = el('p', { class: 'hint' }), on = el('button', { class: 'tb btn--primary', type: 'button', id: 'savedOn', text: 'Continue', onclick: () => choose(true) }), anew = el('button', { class: 'tb', type: 'button', id: 'savedNew', text: 'Start again', onclick: () => choose(false) });
  const scrim = el('div', { class: 'scrim', id: 'saved', hidden: true }, el('article', { class: 'dialog', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'hSaved' }, el('header', { class: 'dialog-head' }, el('h2', { class: 'dialog-title', id: 'hSaved', text: 'Go on where you were?' })), el('div', { class: 'dialog-body' }, said, when), el('footer', { class: 'dialog-foot' }, anew, on)));
  function choose(goOn) { const s = goOn ? V.here() : null; scene.from = s ? s.data : null; scrim.hidden = true; const f = then; then = null; f?.(); }
  scrim.addEventListener('keydown', (ev) => { ev.stopPropagation(); if (ev.key === 'Escape') { ev.preventDefault(); scrim.hidden = true; then = null; } });      // (put away without an answer: nothing begins, and what is kept stays kept)
  V.open = () => !scrim.hidden;
  V.before = (go) => {
    if (V.open()) return true; scene.from = null; const s = V.here(); if (!s) return false; if (!scrim.isConnected) document.body.append(scrim);
    said.textContent = V.words(s); when.textContent = `Kept on this device only, ${ago(Date.now() - s.at)}. Starting again lets go of it once the new game has got going.`; then = go; scrim.hidden = false; on.focus({ preventScroll: true }); return true;
  };
  return V;
}
export const ago = (ms) => { const m = Math.round(ms / 60000); return m < 1 ? 'just now' : m < 60 ? `${m} minute${m === 1 ? '' : 's'} ago` : m < 60 * 36 ? `${Math.round(m / 60)} hour${Math.round(m / 60) === 1 ? '' : 's'} ago` : `${Math.round(m / 1440)} days ago`; };

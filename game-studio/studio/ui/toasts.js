// Notices. What just happened is said once, at the top of the view, and goes by itself: one place for all of them, in the studio, in
// a game seen by itself and in play. What asks a question is a dialog, and what stands for as long as it is true is a plate or a
// line where it belongs: neither is a notice.
//
//   const toast = createToasts(document.getElementById('toasts'), { place, mirror });
//   toast('Saved as a file');                        a note. It stays as long as it takes to read (or so many ms: toast(text, 1800))
//   toast(error);                                    an Error says what it says, as a fault. Its title is "Nothing was changed" unless another is given
//   toast('Crate deleted', { undo: true });          with an Undo button (toast.undo is what it does). One at a time: a newer one takes its place
//   const t = toast('Making a material', { kind: 'busy', progress: 0.2 });
//   t.update({ progress: 0.6 });   t.done('Made');   t.fail('That is not a picture');   t.close();
//
// o: { kind: 'note' | 'good' | 'warn' | 'bad' | 'busy', title, icon (icons.js), ms, progress (0 to 1), action: { label, run }, undo: true | what it
//      does, id, sticky, count: false, as, ...anything of the caller's own, for toast.clear }
//   id       the one that is there under the same id is changed, not joined by another
//   sticky   it stays until it is closed, and so does a busy one
//   as       the id its element has on the page
// The same text twice in a row is counted (x2), not repeated (count: false: nor counted). A bad one stays 8 seconds, one with a
// button at least 7. No more stand there than `place` says there is room for; the others wait their turn, faults first.
//
//   toast.close(id)    toast.clear(keep)    toast.lay()    toast.list()    toast.act() presses the newest button there is (a controller)
//
// place(height, width) -> { top, room, max, wide, x, skin, key, hold, through }: where they may stand (toastroom.js knows this page). mirror: an
// element that carries the newest words and the class "on" while any are there: what the page's tests read.
// They come and go with transform and opacity alone (toasts.css). A mouse over them, the focus in one or a finger on one stops
// their clocks; a flick up or sideways puts one away; so does Escape in it.
import { icon } from './icons.js';

const KINDS = { note: ['', 'status'], good: ['check', 'status'], warn: ['warning', 'alert'], bad: ['error', 'alert'], busy: ['', 'status'] };      // (its icon unless it brings one; how it is read out)
const GAP = 8, LEAST = 1800, BAD = 8000, BUTTON = 7000;
const sentence = (s) => { const t = String(s ?? '').replace(/\s+/g, ' ').trim(); return t && t[0].toUpperCase() + t.slice(1) + (/[.!?:\u2026]$/.test(t) ? '' : '.'); };
const isError = (v) => !!v && typeof v === 'object' && 'message' in v;

export function createToasts(root, { place = () => ({}), mirror = null, doc = globalThis.document, time = { now: () => performance.now(), set: (f, ms) => setTimeout(f, ms), clear: (t) => clearTimeout(t) } } = {}) {
  const shown = [], waiting = [], over = new Set(); let held = null, inside = false, stopped = false, beat = 0, back = null, newest = null, spot = {};
  const make = (tag, cls = '', props = {}) => { const n = doc.createElement(tag); if (cls) n.className = cls; for (const [k, v] of Object.entries(props)) n.setAttribute(k, v); return n; };
  root.classList.add('toasts');
  // Two unseen lines are what is read out: one waits for its turn, the other does not. They are there from the start (a reader may not
  // hear a line that arrives together with its words), and the notices themselves are no such lines: nothing is read twice.
  const lines = {}; for (const [role, live] of [['status', 'polite'], ['alert', 'assertive']]) root.append(lines[role] = make('div', 'sr-only', { role, 'aria-live': live }));
  const words = (R) => (R.title ? (R.text ? `${sentence(R.title)} ${R.text}` : R.title) : R.text);
  const read = (R) => { const p = make('p'); p.textContent = words(R) + (R.action ? ` (${R.action.label}: button)` : ''); lines[KINDS[R.kind][1]].append(p); time.set(() => p.remove(), 4000); };

  // ---- one notice: what it says, and the parts it is made of (made once: a button that was replaced while a finger is on it never hears the press)
  function fill(R, o) {
    if (KINDS[o.kind]) R.kind = o.kind;
    for (const k of ['title', 'text', 'icon', 'id']) if (k in o) R[k] = o[k] == null ? '' : String(o[k]).trim();
    for (const k of ['ms', 'progress', 'sticky', 'action']) if (k in o) R[k] = o[k];
    if (o.undo) { R.id = o.id || 'undo'; R.action = { label: 'Undo', run: typeof o.undo === 'function' ? o.undo : () => toast.undo?.() }; }
    R.o = { ...R.o, ...o }; return R;
  }
  function build(R) {
    const n = R.el = make('div', 'toast'), p = R.part = { icon: make('span'), words: make('div', 'toast-words'), title: make('b', 'toast-title'), text: make('span', 'toast-text'), n: make('span', 'toast-n'), go: make('button', 'toast-do', { type: 'button' }), x: make('button', 'toast-x', { type: 'button', 'aria-label': 'Close' }), bar: make('i', 'progress toast-bar', { 'aria-hidden': 'true' }) };
    p.icon.setAttribute('aria-hidden', 'true'); p.x.innerHTML = icon('close', 16); p.words.append(p.title, p.text); n.append(p.icon, p.words, p.n, p.go, p.x, p.bar);
    if (R.o.as) n.id = R.o.as; p.go.addEventListener('click', () => press(R)); p.x.addEventListener('click', () => leave(R)); flick(R);
  }
  function paint(R) {
    if (!R.el) return; const p = R.part, busy = R.kind === 'busy', name = R.icon || KINDS[R.kind][0], short = words(R).length <= 34 && !(R.title && R.text);
    R.el.className = `toast toast--${R.kind}${spot.skin ? ' hud-toast' : ''}${short ? ' is-short' : ''}${busy && R.progress != null ? ' has-bar' : ''}${R.seen ? '' : ' is-new'}`; R.el.dataset.kind = R.kind; if (R.id) R.el.dataset.toast = R.id;
    if (R.drawn !== (busy ? 'busy' : name)) { R.drawn = busy ? 'busy' : name; p.icon.className = busy ? 'spinner' : 'toast-icon'; p.icon.innerHTML = busy || !name ? '' : icon(name, 18); } p.icon.hidden = !busy && !name;
    p.title.textContent = R.title; p.title.hidden = !R.title; p.text.textContent = R.text; p.text.hidden = !R.text;
    p.n.textContent = R.n > 1 ? `\u00d7${R.n}` : ''; p.n.hidden = R.n < 2;
    p.go.textContent = R.action?.label || ''; p.go.hidden = !R.action; p.x.hidden = !(R.kind === 'bad' || R.sticky);
    p.bar.hidden = !busy || R.progress == null; p.bar.style.setProperty('--v', String(Math.max(0, Math.min(1, +R.progress || 0))));
  }
  const press = (R) => { const run = R.action?.run; leave(R); run?.(); };

  // ---- how long each stays: until it has been read. The clocks stand still while the page is out of sight or somebody has a hand on them
  const life = (R) => { if (R.sticky || R.kind === 'busy') return Infinity; const ms = +R.ms || Math.max(LEAST, 900 + 45 * words(R).length); return Math.max(ms, R.kind === 'bad' ? BAD : 0, R.action ? BUTTON : 0); };
  const run = (R) => { time.clear(R.timer); R.timer = 0; if (stopped || !Number.isFinite(R.left)) return; R.since = time.now(); R.timer = time.set(() => leave(R), R.left); };
  const wind = (R) => { R.left = life(R); if (R.seen) run(R); };
  const hands = () => { const now = over.size > 0 || !!held || inside || !!doc.hidden || !!spot.hold; if (now === stopped) return; stopped = now; for (const R of shown) { if (!stopped) run(R); else if (R.timer) { time.clear(R.timer); R.timer = 0; R.left = Math.max(1200, R.left - (time.now() - R.since)); } } };

  // ---- where they stand: one under another, each moved to its place. While any are there the place is looked at again a few times a second,
  // since what they must keep clear of (a game's chips, a card, a dialog) comes and goes without telling them
  const tall = () => shown.reduce((h, R) => h + (h ? GAP : 0) + R.h, 0), broad = () => Math.max(0, ...shown.map((R) => R.w));
  const size = (R) => { R.el.classList.toggle('is-tall', R.part.words.offsetHeight > 30); R.h = R.el.offsetHeight || 0; R.w = R.el.offsetWidth || 0; };      // (of more than one line: its mark stands beside the first)
  function dress(at) {
    spot = at || {}; const s = root.style; s.setProperty('--toasts-top', Math.round(spot.top ?? 12) + 'px'); s.setProperty('--toasts-x', Math.round(spot.x || 0) + 'px'); if (spot.wide) s.setProperty('--toasts-wide', Math.round(spot.wide) + 'px'); else s.removeProperty('--toasts-wide');
    root.classList.toggle('hud', !!spot.skin); if (spot.skin) root.dataset.hud = spot.skin; else delete root.dataset.hud; root.classList.toggle('through', !!spot.through);
    for (const R of shown) R.el.classList.toggle('hud-toast', !!spot.skin);      // (in play they wear the game's own look: hud.css has one for each)
    hands();
  }
  function lay() {
    if (!shown.length) { if (!waiting.length) place(0, 0); return; }      // (nothing is there: whoever made room for it is told)
    for (const R of shown) size(R); dress(place(tall(), broad())); let y = 0;
    for (const R of shown) { size(R); R.el.style.setProperty('--y', y + 'px'); y += R.h + GAP; if (R.action) { if (spot.key) R.part.go.dataset.key = spot.key; else delete R.part.go.dataset.key; } }
  }
  function pump() {
    while (waiting.length) {
      const R = waiting[0]; if (!shown.length) dress(place(1, 1)); if (!R.el) build(R); paint(R); R.el.classList.add('is-waiting'); root.append(R.el); size(R);
      const at = place(shown.length ? tall() + GAP + R.h : R.h, Math.max(broad(), R.w)) || {};
      const far = shown.some((q) => Number.isFinite(q.left)) && Math.abs((at.top ?? 0) - (spot.top ?? 0)) > 24;      // (there is room for all of them only somewhere else: those that are being read are not taken there, it waits)
      if (!at.hold && !far && shown.length < (at.max ?? 3) && (!shown.length || tall() + GAP + R.h <= (at.room ?? Infinity))) { waiting.shift(); show(R); continue; }
      R.el.remove(); if (at.hold || !['bad', 'warn'].includes(R.kind)) return;
      const least = shown.find((q) => !q.action && Number.isFinite(q.left) && q.kind !== 'bad' && q.kind !== 'warn'); if (!least) return; leave(least); return;      // (a fault does not wait behind a note: the oldest of those makes way. leave() comes back here)
    }
  }
  function show(R) {
    shown.push(R); R.el.classList.remove('is-waiting'); lay(); void R.el.offsetHeight; R.seen = true; R.el.classList.remove('is-new');      // (it is in its place before it is let come: only the last step of the way is seen)
    read(R); wind(R); tend();
  }
  const tend = () => { time.clear(beat); beat = shown.length || waiting.length ? time.set(() => { lay(); pump(); tend(); }, 200) : 0; flag(); };
  const flag = () => mirror?.classList.toggle('on', shown.length + waiting.length > 0);

  function leave(R, way = '') {
    if (R.gone) return; R.gone = true; time.clear(R.timer); over.delete(R); if (held === R) held = null; for (const l of [shown, waiting]) if (l.includes(R)) l.splice(l.indexOf(R), 1);
    if (R.el) {
      const had = inside && R.el.contains(doc.activeElement), n = R.el; n.classList.add('is-gone'); if (way) { n.style.setProperty('--dx', way === 'left' ? '-60%' : way === 'right' ? '60%' : '0px'); n.style.setProperty('--dy', way === 'up' ? '-120%' : '0px'); }
      if (had) { const next = shown.findLast((q) => q.action || !q.part.x.hidden); inside = false; if (next && !back) (next.action ? next.part.go : next.part.x).focus(); else if (back?.isConnected) back.focus({ preventScroll: true }); else doc.activeElement?.blur?.(); }      // (whoever came here by keyboard is taken back to where they were)
      if ('still' in (doc.documentElement?.dataset || {})) n.remove(); else time.set(() => n.remove(), 260);
    }
    hands(); lay(); pump(); tend();
  }

  // ---- saying something
  function toast(text, o = {}, more) {
    if (typeof o === 'number') o = { ms: o, ...more }; o = o || {};
    if (isError(text)) { o = { kind: 'bad', title: 'Nothing was changed', ...o }; text = sentence(text.message || 'no reason was given'); }
    const say = { kind: 'note', title: '', icon: '', ms: 0, progress: null, sticky: false, action: null, id: '', ...o, text: text == null ? '' : text };
    let R = fill({ n: 1, h: 0, w: 0, left: 0, timer: 0 }, say); if (!R.text && !R.title) return handle(null);
    if (mirror) mirror.textContent = words(R);
    const all = [...shown, ...waiting], there = R.id ? all.find((q) => q.id === R.id) : newest && !newest.gone && !newest.id ? newest : null, same = there && there.title === R.title && there.text === R.text && there.kind === R.kind;
    if (there && (R.id || same)) {
      if (same && R.kind !== 'busy' && o.count !== false) there.n++; else if (!same) there.n = 1; fill(there, say); newest = there; paint(there); if (there.seen && !same) read(there); wind(there); lay(); pump(); tend(); return handle(there);
    }
    newest = R; const first = R.kind === 'bad' ? waiting.findIndex((q) => q.kind !== 'bad') : -1; if (first >= 0) waiting.splice(first, 0, R); else waiting.push(R); pump(); tend(); return handle(R);
  }
  const handle = (R) => {
    const set = (o) => { if (!R || R.gone) return; const was = words(R) + R.kind; fill(R, o); paint(R); if (R.seen && was !== words(R) + R.kind) { if (mirror) mirror.textContent = words(R); read(R); } wind(R); lay(); pump(); };
    // (one that was put away while it was at work says nothing more until it is done: then how it ended is news)
    const end = (kind) => (text, o = {}) => { const e = isError(text), next = { title: '', icon: '', progress: null, sticky: false, action: null, ms: 0, kind, ...(e ? { title: 'It did not work' } : {}), ...o, text: e ? sentence(text.message) : text ?? R?.text }; if (!R || R.gone) return toast(next.text, { ...next, id: '' }); set(next); return H; };
    const H = { get el() { return R?.el || null; }, get open() { return !!R && !R.gone; }, update: (o) => { set(typeof o === 'string' ? { text: o } : o || {}); return H; }, done: end('good'), fail: end('bad'), close: () => { if (R) leave(R); } }; return H;
  };
  toast.undo = null;
  toast.lay = () => { lay(); pump(); };
  toast.close = (id) => { for (const R of [...shown, ...waiting]) if (R.id === id) leave(R); };
  toast.clear = (keep = () => false) => { for (const R of [...waiting, ...shown]) if (!keep({ ...R.o, id: R.id, kind: R.kind })) leave(R); };
  toast.act = () => { const R = shown.findLast((q) => q.action); if (R) press(R); return !!R; };
  toast.list = () => [...shown, ...waiting].map((R) => ({ id: R.id, kind: R.kind, title: R.title, text: R.text, n: R.n, shown: !!R.seen, button: R.action?.label || '' }));

  // ---- hands on them
  function flick(R) {
    const n = R.el, s = n.style;
    n.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') { over.add(R); hands(); } }); n.addEventListener('pointerleave', () => { over.delete(R); hands(); });
    n.addEventListener('pointerdown', (e) => {
      if (e.button || R.gone || e.target.closest?.('button')) return; const x0 = e.clientX, y0 = e.clientY, t0 = time.now(); let dx = 0, dy = 0; held = R; hands(); try { n.setPointerCapture(e.pointerId); } catch { /* a pointer that is already gone */ } n.classList.add('is-held');
      const move = (v) => { dx = v.clientX - x0; dy = Math.min(0, v.clientY - y0); if (Math.abs(dx) > -dy) dy = 0; else dx = 0; s.setProperty('--dx', dx + 'px'); s.setProperty('--dy', dy + 'px'); s.setProperty('--fade', String(Math.max(0.25, 1 - Math.hypot(dx, dy) / 200))); };
      const up = (v) => { for (const [k, f] of [['pointermove', move], ['pointerup', up], ['pointercancel', up]]) n.removeEventListener(k, f); n.classList.remove('is-held'); const d = Math.hypot(dx, dy), quick = d / Math.max(1, time.now() - t0); held = null;
        if (v.type === 'pointerup' && (d > 70 || (dy < 0 && d > 28) || (d > 14 && quick > 0.4))) leave(R, dy < 0 ? 'up' : dx < 0 ? 'left' : 'right'); else for (const k of ['--dx', '--dy', '--fade']) s.removeProperty(k); hands(); };
      n.addEventListener('pointermove', move); n.addEventListener('pointerup', up); n.addEventListener('pointercancel', up);
    });
  }
  root.addEventListener('focusin', (e) => { if (!inside) back = e.relatedTarget && !root.contains(e.relatedTarget) ? e.relatedTarget : null; inside = true; hands(); });
  root.addEventListener('focusout', (e) => { if (e.relatedTarget && root.contains(e.relatedTarget)) return; inside = false; hands(); });
  root.addEventListener('keydown', (e) => { const R = shown.find((q) => q.el.contains(e.target)); if (!R) return; if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); leave(R); } else if (e.key === 'Enter' || e.key === ' ') e.stopPropagation(); });      // (a key that presses a button here is not also a blow in the game)
  doc.addEventListener?.('visibilitychange', hands);
  return toast;
}

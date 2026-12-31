// Lays out what a game shows while it is played as its maker wants it (engine/play/screen.js: settings.screen.*): its design, where each readout and button stands, what it is called, what is not shown, and the
// maker's own words, pictures, buttons, bag and pages. The studio draws the readouts as it always did (studio.js renderHud) and hands them here on their way to the page.
//
//   const S = createScreen({ hud, E, store, el, scene, boards, hold, again, restart })      again(): what is shown has to be drawn anew.   hold(on): the game waits, or goes on.   restart(): play again
//     boards: [{ el, parts: { strength: node } }]      the looks that draw a board of their own: each part of it can be taken off the board and stood elsewhere
//   S.sort(left, right) -> [left, right]      readouts that are placed, or not shown, are taken out of the two groups they stand in by themselves
//   S.tick(h)      with every picture: numbers in the words, what is shown only while something is so, the bag, and pages that open by themselves
//   S.open(page), S.close(), S.page      the page that lies over the game
//   S.named('a', 'Strike') -> what the button says      S.tall      S.spec      S.box = 'tall' | 'wide' | null: a smaller screen drawn within this one, for the designer
//   S.nodes() -> Map(id -> element)      what is on the screen now, for the designer
//   S.area() -> DOMRect      the part of the screen that is shared out in hundredths: all of it but what the studio's bar, or the edge of a phone, covers
//   S.lay(spec)      lay it out by this, without a word to the world: what the designer does while a part is dragged
import { parseScreen, parseKeys, whereOf, holds, fillWords, TO } from '../../engine/play/screen.js';
import { pictureOf, guessPicture } from './pictos.js';

const FIXED = { goal: 'hudGoal', say: 'hudSay', waves: 'hudAhead', combo: 'hudCombo', a: 'bStrike', b: 'bJump', stick: 'joy' }, $ = (id) => document.getElementById(id), low = (s) => String(s ?? '').trim().toLowerCase(), HEX = /^#[0-9a-f]{6}$/i;
export const lightOf = (hex) => { const n = parseInt(hex.slice(1), 16), f = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(n >> 16) + 0.7152 * f((n >> 8) & 255) + 0.0722 * f(n & 255); };
const onto = (hex) => (lightOf(hex) > 0.36 ? '#0d1411' : '#ffffff'), word = (v) => (v && v !== 'as the look' ? v : '');
export function createScreen({ hud, E, store, el, scene, boards = [], hold = () => {}, again = () => {}, restart = () => {} }) {
  const S = { spec: { parts: new Map(), own: [] }, tall: false, box: null, designing: false, page: null }, free = el('div', { id: 'hudFree', class: 'hud-free' }), stand = el('div', { id: 'hudBoards', class: 'hud-free' }), mine = el('div', { id: 'hudOwn', class: 'hud-free' }), over = el('div', { id: 'hudPages', class: 'hud-free' }); $('hudYard').before(free, stand, mine); $('hudEnd').before(over); const field = el('i', { class: 'hud-area', 'aria-hidden': 'true' }); hud.prepend(field);
  let was = null, ownKey = '', keysWere = null, game = null, held = false, opened = '', bagKey = '', hNow = null; const own = new Map(), pages = new Map(), wraps = new Map(), AS = ['plain', 'bar', 'ring', 'pips'], WITH = ['fade', 'rise', 'pop', 'pulse', 'sway'];
  // one part where it is wanted: over whatever the look says, and whatever else sets it (hence the style sheet's !important)
  function put(node, spec) {
    const w = whereOf(spec, S.tall), st = node.style; node.classList.toggle('scr-off', !!spec?.hidden); for (const k of AS) node.classList.toggle('scr-' + k, spec?.as === k); for (const k of WITH) node.classList.toggle('scr-with-' + k, spec?.with === k); if (spec?.color) st.setProperty('--h-own', spec.color); else st.removeProperty('--h-own'); node.toggleAttribute('data-own', !!spec?.color); node._if = spec?.if || null;
    if (spec?.color) st.setProperty('--h-own-ink', onto(spec.color)); if (spec?.size && spec.size !== 1) { st.setProperty('--scr-size', spec.size); node.dataset.size = ''; } else { st.removeProperty('--scr-size'); delete node.dataset.size; }
    if (w) { node.dataset.at = ''; st.setProperty('--at-x', w.x / 100); st.setProperty('--at-y', w.y / 100); st.setProperty('--at-ax', -w.ax * 100 + '%'); st.setProperty('--at-ay', -w.ay * 100 + '%'); st.setProperty('--at-o', `${w.ax * 100}% ${w.ay * 100}%`); } else if ('at' in node.dataset) { delete node.dataset.at; for (const k of ['--at-x', '--at-y', '--at-ax', '--at-ay', '--at-o']) st.removeProperty(k); }
  }
  S.of = (id) => S.spec.parts.get(id) || null; S.named = (id, text) => (text ? S.of(id)?.called || text : text);
  // a readout with a picture in place of its name, or as so many pictures: three hearts of five
  function dress(c, s) {
    const head = c.firstElementChild; if (s.called && head) head.textContent = s.called; if (s.icon && head && s.as !== 'pips') { const label = head.textContent; head.replaceChildren(pictureOf(store.doc, s.icon)); head.classList.add('has-picto'); head.setAttribute('aria-label', label); }
    if (s.as === 'pips') { const m = /(\d+)\s*\/\s*(\d+)/.exec(c.textContent), n = +(c.dataset.n ?? m?.[1] ?? 0), of = Math.min(12, Math.max(1, Math.round(+(c.dataset.of ?? m?.[2] ?? n)))), row = el('span', { class: 'scr-pipline', role: 'img', 'aria-label': `${head?.textContent || ''}: ${n} of ${of}` }); for (let i = 0; i < of; i++) { const p = pictureOf(store.doc, s.icon || (c.dataset.k === 'score' ? 'star' : 'heart')); p.classList.toggle('is-gone', i >= Math.ceil(n)); row.append(p); } c.replaceChildren(row); }
    if (s.as === 'ring') { const v = el('b', { class: 'scr-ringval' }); while (head ? head.nextSibling : c.firstChild) v.append(head ? head.nextSibling : c.firstChild); if (c.dataset.n) v.textContent = c.dataset.n; c.append(v); }
  }
  S.sort = (L, R) => { const F = [], bag = !S.designing && S.spec.own.some((q) => q.kind === 'bag' && !q.on && !q.hidden), keep = (l) => l.filter((c) => { const s = S.of(c.dataset.k); if (!s) return !(bag && c.dataset.k === 'carrying'); if (s.hidden && !S.designing) return false; dress(c, s); put(c, s); c.classList.toggle('scr-not', !S.designing && !!s.if && !holds(s.if, hNow)); if (whereOf(s, S.tall)) { F.push(c); return false; } return true; }), out = [keep(L), keep(R)]; free.replaceChildren(...F); return out; };

  // ---- the looks that draw a board: a part that is given a place is taken off the board, and stands on a small one of its own; without a place it goes back between its neighbours
  function layBoards() {
    for (const B of boards) for (const [id, node] of Object.entries(B.parts)) {
      const s = S.of(id), key = `${B.el.className.split(' ')[0]} ${id}`, w = wraps.get(key), away = !!whereOf(s, S.tall);
      if (away && !w) { const mark = document.createComment(id), box = el('div', { class: `${B.el.className.split(' ')[0]} board` }); node.before(mark); box.append(node); stand.append(box); wraps.set(key, { box, mark, node, B }); }
      else if (!away && w) { w.mark.replaceWith(node); w.box.remove(); wraps.delete(key); }
      const now = wraps.get(key); if (now) { put(now.box, s); node.classList.remove('scr-off'); } else { node.classList.toggle('scr-off', !!s?.hidden); node._if = s?.if || null; }
      const head = node.querySelector('.chud-label'); if (head) { head.dataset.was ??= id === 'log' ? '' : head.textContent; if (id !== 'log') head.textContent = s?.called || head.dataset.was; }
    }
  }
  const seeBoards = () => { for (const { box, node, B } of wraps.values()) { const no = B.el.hidden || node.hidden; if (box.hidden !== no) box.hidden = no; } };

  // ---- the maker's own things
  const act = (s) => { const G = scene.game; if (S.designing) return; if (s.does === 'opens') S.open(s.to); else if (s.does === 'closes') S.close(); else if (s.does === 'again') { S.close(); restart(); } else if (s.does === 'uses') { G?.use(s.to); again(); } else if (TO.includes(s.does)) G?.order(s.does, s.to); };
  const presses = (n, s) => { if (['a', 'b', 'c', 'reset'].includes(s.does)) { E.input.button(n, s.does); return; } n.addEventListener('pointerdown', (ev) => { if (S.designing) return; ev.stopPropagation(); n.classList.add('down'); }); for (const e of ['pointerup', 'pointercancel', 'pointerleave']) n.addEventListener(e, () => n.classList.remove('down')); n.addEventListener('click', () => act(s)); };
  function bagOf(s, n) {
    const list = S.designing && !(hNow?.bag || []).length ? [{ name: 'Potion', n: 2, picture: 'potion', can: true }, { name: 'Key', n: 1, picture: 'key' }, { name: 'Coin', n: 12, picture: 'coin' }] : hNow?.bag || [], many = Math.max(s.slots || 6, s.as === 'list' ? 0 : list.length), kids = [];
    for (let i = 0; i < (s.as === 'list' ? Math.max(1, list.length) : many); i++) { const b = list[i], pic = b ? pictureOf(store.doc, b.picture || guessPicture(b.name)) : null; kids.push(b ? el('button', { type: 'button', class: 'bag-slot' + (b.can ? ' can' : ''), title: b.can ? `Use the ${b.name}` : b.name, 'aria-label': `${b.name}${b.n > 1 ? `, ${b.n} of them` : ''}${b.can ? ': use it' : ''}`, onclick: () => { if (!S.designing) { scene.game?.use(b.name); again(); } } }, pic, s.as === 'list' ? el('span', { text: b.name }) : null, b.n > 1 ? el('b', { text: String(b.n) }) : null) : el('span', { class: 'bag-slot', text: s.as === 'list' ? 'Nothing yet' : '' })); }
    n.replaceChildren(...(s.text ? [el('small', { class: 'bag-name', text: s.text })] : []), el('div', { class: 'bag-slots' }, ...kids));
  }
  function make(s, i) {
    const n = s.kind === 'button' ? el('button', { class: 'hud-action hud-own', type: 'button', 'aria-label': s.text }, s.icon ? pictureOf(store.doc, s.icon) : null, s.icon && !s.text ? null : el('span', { text: s.text })) : s.kind === 'picture' ? el('span', { class: 'hud-own hud-picture' }, pictureOf(store.doc, s.text)) : s.kind === 'bag' ? el('div', { class: `hud-own hud-bag bag-${s.as || 'row'}`, role: 'group', 'aria-label': s.text || 'Bag' }) : el('span', { class: 'chip hud-own', text: s.text });
    n.dataset.k = `own ${i}`; if (s.kind === 'button') presses(n, s); if (s.kind === 'bag') bagOf(s, n); return n;
  }
  function ownParts() {
    const key = JSON.stringify([S.spec.own.map((s) => [s.kind, s.text, s.does, s.to, s.on, s.icon, s.as, s.slots]), Object.entries(store.doc.pictures || {}).map(([k, p]) => k + p.src.length), S.designing]); if (key !== ownKey) {
      ownKey = key; own.clear(); pages.clear(); bagKey = ''; const main = [];
      for (const [i, s] of S.spec.own.entries()) if (s.kind === 'page') { const n = el('div', { class: `hud-page page-${s.as || 'card'}`, role: 'dialog', 'aria-label': s.text, data: { k: `own ${i}` } }, el('i', { class: 'page-back' })); pages.set(low(s.text), { n, s, i }); }
      for (const [i, s] of S.spec.own.entries()) if (s.kind !== 'page') { const n = make(s, i); own.set(`own ${i}`, n); const pg = s.on && pages.get(low(s.on)); if (pg) pg.n.append(n); else if (!s.on) main.push(n); }
      mine.replaceChildren(...main); over.replaceChildren(...[...pages.values()].map((p) => p.n));
    }
    S.spec.own.forEach((s, i) => { const n = own.get(`own ${i}`); if (n) put(n, whereOf(s, S.tall) ? { ...s, as: s.kind === 'bag' ? undefined : s.as } : { ...s, as: s.kind === 'bag' ? undefined : s.as, at: [50, 24] }); }); showPage();
  }
  // ---- pages
  const showPage = () => { for (const [k, p] of pages) { const on = k === low(S.page); if (p.n.hidden === on || p.n.hidden === undefined) p.n.hidden = !on; p.n.classList.toggle('scr-off', !on); } hud.classList.toggle('has-page', !!S.page && pages.has(low(S.page))); };
  const wait = (on) => { if (S.designing) { held = false; return; } if (on === held) return; held = on; hold(on); };
  S.open = (name) => { const p = pages.get(low(name)); if (!p) return false; S.page = p.s.text; showPage(); wait(!p.s.runs && scene.game?.status === 'playing'); if (!S.designing) p.n.querySelector('button')?.focus?.({ preventScroll: true }); return true; };
  S.close = () => { if (!S.page) return; S.page = null; showPage(); wait(false); again(); };
  const byItself = (when) => [...pages.values()].find((p) => p.s.when === when)?.s.text;
  S.ends = (status) => !!byItself(status);      // whether the maker has a page of their own for a game that is won, or lost
  // a key that presses a button of one's own, or opens and closes a page
  addEventListener('keydown', (ev) => {
    if (S.designing || scene.mode !== 'play' || !scene.game || ev.repeat || ev.ctrlKey || ev.metaKey || ev.altKey || ev.target?.matches?.('input, textarea, select, [contenteditable]') || (document.body.classList.contains('player') && !$('playerCard').hidden) || document.querySelector('.scrim:not([hidden])')) return; const k = ev.key.toLowerCase();
    if (S.page && k === 'escape' && !byItself(scene.game.status) && low(S.page) !== low(byItself('start'))) { ev.preventDefault(); ev.stopImmediatePropagation(); S.close(); return; }
    const s = S.spec.own.find((q) => q.key === k && (q.kind === 'page' || (q.kind === 'button' && (!q.on || low(q.on) === low(S.page))))); if (!s) return; ev.preventDefault(); ev.stopImmediatePropagation();
    if (s.kind === 'page') { if (low(S.page) === low(s.text)) S.close(); else S.open(s.text); } else if (s.does === 'opens' && low(S.page) === low(s.to)) S.close(); else if (['a', 'b', 'c', 'reset'].includes(s.does)) E.input.press?.(s.does); else act(s);
  }, true);
  // a game controller on a page: the stick or the cross goes from button to button, and its main button presses
  let padWas = '', padAt = 0; const padOnPage = () => { const g = [...(navigator.getGamepads?.() || [])].find((q) => q && q.connected); if (!g) return; const y = g.axes[1] || 0, x = g.axes[0] || 0, b = (i) => g.buttons[i]?.pressed, now = b(0) ? 'go' : b(12) || y < -0.6 || b(14) || x < -0.6 ? 'back' : b(13) || y > 0.6 || b(15) || x > 0.6 ? 'on' : ''; if (now === padWas && !(now && now !== 'go' && performance.now() - padAt > 260)) return; padWas = now; padAt = performance.now(); if (!now) return; const l = [...(pages.get(low(S.page))?.n.querySelectorAll('button') || [])].filter((q) => q.offsetWidth); if (!l.length) return; const i = l.indexOf(document.activeElement); if (now === 'go') (l[i] || l[0]).click(); else l[(i + (now === 'on' ? 1 : -1) + l.length) % l.length].focus(); };

  // ---- with every picture
  const swap = (n, s) => { const no = !S.designing && !!s.if && !holds(s.if, hNow); if (n.classList.contains('scr-not') !== no) n.classList.toggle('scr-not', no); };
  S.tick = (h) => {
    hNow = h; seeBoards(); const G = scene.game; if (!G) return; if (G !== game) { game = G; opened = ''; if (!S.designing) { S.page = null; held = false; showPage(); } }
    if (!S.designing) { const now = h.over ? h.status : h.time <= 0.05 && !G.wentOn ? 'start' : ''; if (now && now !== opened) { opened = now; const p = byItself(now); if (p) { hud.classList.remove('introducing'); S.open(p); } } if (held) { if (!E.paused) E.paused = true; if (E.input.active) E.input.active = false; } if (S.page) padOnPage(); }
    const live = [...S.spec.own.entries()]; for (const [i, s] of live) { const n = own.get(`own ${i}`); if (!n) continue; if (s.if) swap(n, s); if (s.text.includes('{') && (s.kind === 'text' || s.kind === 'button')) { const t = fillWords(s.text, h), box = s.kind === 'button' ? n.lastElementChild : n; if (box && box.textContent !== t) box.textContent = t; } }
    for (const c of [...free.children, ...$('hudL').children, ...$('hudR').children]) if (c._if) swap(c, { if: c._if }); for (const [id, dom] of Object.entries(FIXED)) { const s = S.of(id); if (s?.if) swap($(dom), s); else $(dom).classList.remove('scr-not'); } for (const B of boards) for (const [id, node] of Object.entries(B.parts)) { const s = S.of(id), q = wraps.get(`${B.el.className.split(' ')[0]} ${id}`)?.box || node; if (s?.if) swap(q, s); }
    const key = JSON.stringify(h.bag || []); if (key !== bagKey) { bagKey = key; for (const [i, s] of live) if (s.kind === 'bag') { const n = own.get(`own ${i}`); if (n) bagOf(s, n); } }
  };

  S.area = () => field.getBoundingClientRect(); S.scale = () => (hud.offsetWidth ? hud.getBoundingClientRect().width / hud.offsetWidth : 1);      // (while it is laid out the game's screen may be drawn smaller, beside the tool's panel)
  // how far down something on the game's screen reaches, in the screen's own measure
  S.foot = (n) => (n.getBoundingClientRect().bottom - (hud.offsetWidth ? hud.getBoundingClientRect().top : 0)) / S.scale();
  // the design: over whichever look the game has
  function design(s) {
    const st = hud.style, col = (name, v, attr, also) => { const on = HEX.test(v || ''); hud.toggleAttribute(attr, on); if (on) { st.setProperty(name, v); if (also) st.setProperty(also, onto(v)); } else { st.removeProperty(name); if (also) st.removeProperty(also); } };
    col('--scr-color', s.color, 'data-color', '--scr-ink'); col('--scr-words', s.ink, 'data-ink'); col('--scr-plate', s.plate, 'data-plate'); col('--scr-warn', s.warn, 'data-warn');
    const big = +s.text || 1; hud.toggleAttribute('data-text', big !== 1); st.setProperty('--scr-text', big); hud.dataset.plates = word(s.plates); for (const k of ['font', 'corner', 'edge', 'buttons']) { const v = word(s[k]); if (v) hud.dataset[k] = v; else delete hud.dataset[k]; }
  }
  S.apply = () => {
    const s = store.doc.settings.screen || {}, c = store.doc.settings.controls || {}, w = hud.offsetWidth || innerWidth, h = hud.offsetHeight || innerHeight, tall = h > w * 1.05, key = JSON.stringify([s, tall, S.box, S.designing, c.hand, E.input.mine.hand, c.touchSize, c.stickX, c.stickY, Math.round(w), Math.round(h), Object.keys(store.doc.pictures || {})]);
    if (c.keys !== keysWere) { keysWere = c.keys; E.input.setKeys(c.keys ? parseKeys(c.keys).map : null); } if (key === was) return; was = key; S.tall = tall; design(s); S.lay(parseScreen(s.layout));
  };
  S.lay = (spec) => {
    S.spec = spec; const c = store.doc.settings.controls || {}, tall = S.tall, w = field.offsetWidth || innerWidth, h = field.offsetHeight || innerHeight;
    const pad = $('pad'), two = ['a', 'b'].some((id) => { const q = S.of(id); return q && (whereOf(q, tall) || q.hidden || q.size); }); if (two) pad.dataset.free = ''; else delete pad.dataset.free;
    for (const [id, dom] of Object.entries(FIXED)) if (id !== 'stick') put($(dom), S.of(id));
    { const q = S.of('stick'), joy = $('joy'), p = whereOf(q, tall), hand = E.input.mine.hand || c.hand, size = (c.touchSize ?? 1) * (q?.size || 1), box = S.box; joy.classList.toggle('scr-off', !!q?.hidden); E.input.setTouch({ hand, size, box: S.box || p ? [field.offsetLeft, field.offsetTop, w, h] : null, stick: p ? [p.x / 100, p.y / 100] : c.stickX >= 0 && c.stickY >= 0 ? [c.stickX, c.stickY] : box ? [hand === 'left' ? 1 - 92 / w : 92 / w, 1 - 150 / h] : null }); }
    layBoards(); ownParts(); again();
  };
  S.nodes = () => {
    const M = new Map(); if (S.designing && S.page) { for (const [i, s] of S.spec.own.entries()) if (s.on && low(s.on) === low(S.page) && own.has(`own ${i}`)) M.set(`own ${i}`, own.get(`own ${i}`)); return M; }
    for (const c of hud.querySelectorAll('.hud-top .chip[data-k], #hudFree > .chip[data-k]')) M.set(c.dataset.k, c); for (const [id, dom] of Object.entries(FIXED)) M.set(id, $(dom)); for (const B of boards) if (!B.el.hidden) for (const [id, node] of Object.entries(B.parts)) if (!node.hidden) M.set(id, wraps.get(`${B.el.className.split(' ')[0]} ${id}`)?.box || node); for (const [i, s] of S.spec.own.entries()) if (!s.on && own.has(`own ${i}`)) M.set(`own ${i}`, own.get(`own ${i}`)); return M;
  };
  S.reset = () => { game = null; S.page = null; held = false; showPage(); };
  store.on(() => S.apply()); addEventListener('resize', () => S.apply()); return S;
}

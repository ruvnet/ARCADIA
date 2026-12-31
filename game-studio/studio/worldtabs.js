// The world's own settings. With nothing selected the inspector holds all of them, which on a phone was a page twelve screens long. So its
// groups stand behind five words, and a field finds a setting by its name in any of them. The groups are made where they always were
// (studio.js, sections.js); this only says which of them are to be seen, and it runs again each time they are drawn.
//
//   const tabs = createWorldTabs({ el });
//   tabs.arrange(box)      after the groups have been put into the box
//   tabs.show('look')      turn to a page          tabs.at -> 'look'
// A group says where it belongs with data-tab; one that says nothing is found by its heading below, else it is part of the look.
// Whoever needs a row to be seen (a lesson pointing at it) sends it a 'reveal' event, and the page it is on is turned to.
const KEY = 'arcadia.tab';
export const TABS = [['place', 'Place'], ['look', 'Look'], ['game', 'Game'], ['sound', 'Sound'], ['device', 'Device']];
const HOME = { 'Sky and ground': 'place', Land: 'place', Style: 'look', Look: 'look', Game: 'game', 'Camera in play': 'game', 'Controls in play': 'game', Sound: 'sound', 'Picture on this device': 'device' };

export function createWorldTabs({ el }) {
  let at = 'place', find = '', box = null; try { const k = localStorage.getItem(KEY); if (TABS.some(([id]) => id === k)) at = k; } catch { /* nothing is kept here; the first page then */ }
  const sets = () => (box ? [...box.querySelectorAll(':scope > fieldset')] : []), low = (s) => String(s || '').toLowerCase();
  function see() {
    if (!box) return; const words = low(find).split(/\s+/).filter(Boolean), hit = (text) => words.every((w) => low(text).includes(w)); let n = 0;
    for (const f of sets()) {
      const head = f.querySelector('legend')?.textContent || '', rows = [...f.querySelectorAll('.f')];
      if (!words.length) { f.hidden = f.dataset.tab !== at; for (const c of f.children) c.classList.remove('unfound'); for (const r of rows) r.classList.remove('unfound'); continue; }
      const whole = hit(head); let some = 0; for (const r of rows) { const yes = whole || hit(head + ' ' + (r.querySelector('label, .l')?.textContent || '')); r.classList.toggle('unfound', !yes); if (yes) some++; }
      for (const c of f.children) if (!c.matches('legend, .f')) c.classList.toggle('unfound', !whole);      // (words about the group, and anything that is not a plain row, only with the whole of it)
      f.hidden = !(whole || some); n += whole ? Math.max(1, rows.length) : some;
    }
    const nav = box.querySelector('#worldTabs'), none = box.querySelector('#worldNone'); if (nav) for (const b of nav.children) b.setAttribute('aria-pressed', String(!words.length && b.dataset.tab === at));
    if (none) { none.hidden = !words.length || n > 0; none.textContent = `No setting of the world is called \u201c${find.trim().slice(0, 40)}\u201d.`; }
  }
  const show = (id) => { if (!TABS.some(([k]) => k === id)) return; at = id; find = ''; const i = box?.querySelector('#worldFind'); if (i) i.value = ''; try { localStorage.setItem(KEY, id); } catch { /* it holds for this visit */ } see(); };
  function arrange(into) {
    if (box !== into) { box = into; box.addEventListener('reveal', (e) => { const f = e.target.closest?.('fieldset'); if (f && f.parentElement === box && f.hidden) show(f.dataset.tab); }); }
    for (const f of sets()) f.dataset.tab ||= HOME[f.querySelector('legend')?.textContent] || 'look';
    const old = document.activeElement?.id === 'worldFind' ? document.activeElement.selectionStart : null;
    const nav = el('div', { class: 'seg world-tabs', id: 'worldTabs', role: 'group', 'aria-label': 'Settings of the world' }, ...TABS.map(([id, name]) => el('button', { type: 'button', data: { tab: id }, text: name, onclick: () => { show(id); box.closest('.panel-body, .scroll')?.scrollTo?.({ top: 0 }); } })));
    const inp = el('input', { type: 'search', class: 'input', id: 'worldFind', placeholder: 'Find a setting', 'aria-label': 'Find a setting', value: find, autocomplete: 'off', spellcheck: 'false' }); inp.addEventListener('input', () => { find = inp.value; see(); });
    const first = sets()[0]; for (const n of [nav, inp, el('p', { class: 'hint', id: 'worldNone', role: 'status', hidden: true })]) box.insertBefore(n, first || null);
    see(); if (old != null) { inp.focus({ preventScroll: true }); try { inp.setSelectionRange(old, old); } catch { /* a search field of some browsers has no caret to set */ } }
  }
  return { arrange, show, get at() { return at; } };
}

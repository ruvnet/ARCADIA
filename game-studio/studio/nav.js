// Getting about the studio. One list of tools, shown in three ways: a rail of the ones used most beside the view on a wide screen, the tabs along the foot of a phone, and Find, which has all of them and finds anything
// else by its name: a setting, a thing in the scene, a model to add, a game to start from, a lesson.
//
//   const nav = createNav({ el, tools, sources, close, wide });      nav.find(text = '')      nav.shut()      nav.isOpen      nav.at(id)      which tool is open now, for the rail
//     tools: [{ id, name, icon, group, say, words, rail, go, when }]      sources: [(words) => [{ name, what, icon, go }]]      asked with what was typed
import { mountIcons } from './ui/icons.js';

const KEY = 'arcadia.lately', low = (s) => String(s || '').toLowerCase();
// how well a name answers what was typed: its beginning, the beginning of a word in it, somewhere in it, or in the words that go with it. 0: not at all
export function rank(want, name, words = '') { const w = low(want).trim(), n = low(name); if (!w) return 0; if (n === w) return 100; if (n.startsWith(w)) return 80; if (n.split(/[\s,./-]+/).some((q) => q.startsWith(w))) return 60; if (n.includes(w)) return 40; const all = `${n} ${low(words)}`, parts = w.split(/\s+/); return parts.every((p) => all.includes(p)) ? 20 : 0; }

export function createNav({ el, tools, sources = [], wide = () => innerWidth >= 900, before = () => {} }) {
  const N = { isOpen: false }, icon = (n) => el('span', { 'data-icon': n, 'aria-hidden': 'true' }), can = (t) => !t.when || t.when(); let lately = [], rows = [], on = 0, was = null; try { lately = JSON.parse(localStorage.getItem(KEY) || '[]').filter((q) => typeof q === 'string').slice(0, 4); } catch { /* nothing is kept here */ }
  const run = (t) => { N.shut(); lately = [t.id, ...lately.filter((q) => q !== t.id)].slice(0, 4); try { localStorage.setItem(KEY, JSON.stringify(lately)); } catch { /* for this visit only */ } before(t); t.go(); };

  // ---- the rail
  const railOf = tools.filter((t) => t.rail), rail = el('nav', { id: 'rail', class: 'rail', 'aria-label': 'Tools' }, el('div', { class: 'rail-list' }, ...railOf.map((t) => el('button', { type: 'button', data: { tool: t.id }, title: t.say, 'aria-pressed': 'false', class: t.gap ? 'rail-gap' : '', onclick: () => run(t) }, icon(t.icon), el('span', { text: t.short || t.name })))), el('button', { type: 'button', id: 'railFind', title: 'Find anything (Ctrl+K)', onclick: () => N.find() }, icon('search'), el('span', { text: 'Find' })));
  document.body.append(rail); mountIcons(rail);
  N.at = (id) => { for (const b of rail.querySelectorAll('[data-tool]')) { const yes = String(b.dataset.tool === id); if (b.getAttribute('aria-pressed') !== yes) b.setAttribute('aria-pressed', yes); } };

  // ---- Find
  const input = el('input', { type: 'search', id: 'findIn', class: 'input', placeholder: 'Find a tool, a setting, a thing', 'aria-label': 'Find anything in the studio', autocomplete: 'off', spellcheck: 'false', enterkeyhint: 'go', role: 'combobox', 'aria-expanded': 'true', 'aria-controls': 'findList' }), list = el('div', { id: 'findList', class: 'find-list', role: 'listbox', 'aria-label': 'What was found' });
  const box = el('div', { class: 'scrim find', id: 'finder', hidden: true }, el('section', { class: 'dialog find-box', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Find' }, el('div', { class: 'find-head' }, icon('search'), input, el('button', { type: 'button', class: 'iconbtn', id: 'findShut', title: 'Close', 'aria-label': 'Close', onclick: () => N.shut() }, icon('close'))), list)); document.body.append(box); mountIcons(box);
  const tile = (t) => el('button', { type: 'button', class: 'find-tile', role: 'option', data: { tool: t.id }, title: t.say, onclick: () => run(t) }, icon(t.icon), el('b', { text: t.name }), el('span', { text: t.say }));
  function render() {
    const w = input.value.trim(); rows = []; on = 0;
    if (!w) { const groups = [...new Set(tools.map((t) => t.group))], back = lately.map((id) => tools.find((t) => t.id === id)).filter((t) => t && can(t)); list.replaceChildren(...(back.length ? [el('h3', { class: 'cap', text: 'Used lately' }), el('div', { class: 'find-lately' }, ...back.map((t) => el('button', { type: 'button', class: 'find-chip', role: 'option', onclick: () => run(t) }, icon(t.icon), t.name)))] : []), ...groups.flatMap((g) => { const l = tools.filter((t) => t.group === g && can(t)); return l.length ? [el('h3', { class: 'cap', text: g }), el('div', { class: 'find-tiles' }, ...l.map(tile))] : []; })); }
    else {
      const all = [...tools.filter(can).map((t) => ({ name: t.name, what: t.group, icon: t.icon, k: rank(w, t.name, `${t.words || ''} ${t.say || ''}`) + 5, go: () => run(t) })).filter((r) => r.k > 5), ...sources.flatMap((f) => f(w).map((r) => ({ ...r, k: r.k ?? rank(w, r.name, r.words), go: () => { N.shut(); before(null); r.go(); } })).filter((r) => r.k > 0))].sort((a, b) => b.k - a.k || a.name.length - b.name.length).slice(0, 24);
      list.replaceChildren(...(all.length ? all.map((r, i) => el('button', { type: 'button', class: 'find-row', role: 'option', id: `findRow${i}`, 'aria-selected': String(!i), onclick: r.go }, icon(r.icon || 'box'), el('b', { text: r.name }), el('span', { text: r.what || '' }))) : [el('p', { class: 'find-none', text: `Nothing here is called \u201c${w.slice(0, 40)}\u201d. Try one word of it, or ask Chat.` })])); rows = [...list.querySelectorAll('.find-row')];
    }
    mountIcons(list); list.scrollTop = 0; aim(0);
  }
  const aim = (i) => { if (!rows.length) { input.removeAttribute('aria-activedescendant'); return; } on = (i + rows.length) % rows.length; rows.forEach((r, k) => r.setAttribute('aria-selected', String(k === on))); input.setAttribute('aria-activedescendant', rows[on].id); rows[on].scrollIntoView({ block: 'nearest' }); };
  input.addEventListener('input', render); input.addEventListener('keydown', (ev) => { if (ev.key === 'ArrowDown') { ev.preventDefault(); if (rows.length) aim(on + 1); else list.querySelector('button')?.focus(); } else if (ev.key === 'ArrowUp') { ev.preventDefault(); aim(on - 1); } else if (ev.key === 'Enter') { ev.preventDefault(); (rows[on] || (input.value.trim() ? null : list.querySelector('button')))?.click(); } });
  box.addEventListener('pointerdown', (ev) => { if (ev.target === box) N.shut(); }); box.addEventListener('keydown', (ev) => { ev.stopPropagation(); if (ev.key === 'Escape') { ev.preventDefault(); N.shut(); } else if (ev.key === 'Tab') { const l = [...box.querySelectorAll('button, input')].filter((n) => n.offsetWidth), i = l.indexOf(document.activeElement); if (ev.shiftKey ? i <= 0 : i === l.length - 1) { ev.preventDefault(); l[ev.shiftKey ? l.length - 1 : 0]?.focus(); } } });
  N.find = (text = '') => { if (!N.isOpen) was = document.activeElement; N.isOpen = true; input.value = text; box.hidden = false; render(); if (wide() || text) input.focus({ preventScroll: true }); else box.querySelector('.find-box').focus?.(); };      // (on a phone the list comes first: a keyboard over it would hide what there is)
  N.shut = () => { if (!N.isOpen) return; N.isOpen = false; box.hidden = true; if (was?.isConnected) was.focus?.({ preventScroll: true }); was = null; };
  N.tools = tools; N.run = (id) => { const t = tools.find((q) => q.id === id); if (t) run(t); return !!t; };
  return N;
}

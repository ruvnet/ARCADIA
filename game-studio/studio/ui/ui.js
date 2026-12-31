// Arcadia UI: the few behaviours the components need that a stylesheet cannot give. Plain functions, no framework.
// Each takes a root element, wires what it finds under it by listening on the root, and so keeps working for markup added later.
//
//   import { rangeFill, scrub, sheet, pick } from './ui.js';
//   rangeFill(document);                 sliders show how full they are
//   scrub(document);                     number fields can be dragged and stepped
//   sheet(element, { host: body });      a bottom sheet with three stops
//   pick(document);                      [data-pick] groups keep one button pressed

/** Keeps --v (0% to 100%) on every range input under root in step with its value, so its track can show a fill. */
export function rangeFill(root = document) {
  const isRange = (n) => n.matches?.('input[type="range"]');
  const set = (r) => { const min = r.min === '' ? 0 : +r.min, max = r.max === '' ? 100 : +r.max; r.style.setProperty('--v', (max > min ? Math.min(1, Math.max(0, (r.value - min) / (max - min))) * 100 : 0) + '%'); };
  const all = (n) => { if (n.nodeType !== 1) return; if (isRange(n)) set(n); n.querySelectorAll('input[type="range"]').forEach(set); };
  all(root.documentElement || root);
  // a slider may be moved by its own events, or by a number field beside it that sets its value without telling anyone
  const heard = (e) => { const t = e.target; if (isRange(t)) set(t); else t.closest?.('.slider, .pair')?.querySelectorAll('input[type="range"]').forEach(set); };
  root.addEventListener('input', heard); root.addEventListener('change', heard);
  new MutationObserver((list) => { for (const m of list) m.addedNodes.forEach(all); }).observe(root.documentElement || root, { childList: true, subtree: true });
}

/** Number fields. Drag a .num-tag (or anything matching `also`) sideways to change the number beside it: 4 px a step, ten
    times as fast with Shift. The two .num-step buttons step it. Sends the same input and change events as typing. */
export function scrub(root = document, { also = '' } = {}) {
  const grips = ['.num-tag', also].filter(Boolean).join(', ');
  const stepOf = (inp) => +inp.step || 1;
  const fit = (inp, v) => { const s = stepOf(inp), min = inp.min === '' ? -Infinity : +inp.min, max = inp.max === '' ? Infinity : +inp.max; return +Math.min(max, Math.max(min, Math.round(v / s) * s)).toFixed(6); };
  const put = (inp, v, done) => { const next = String(fit(inp, v)); if (next !== inp.value) { inp.value = next; inp.dispatchEvent(new Event('input', { bubbles: true })); } if (done) inp.dispatchEvent(new Event('change', { bubbles: true })); };
  const fieldOf = (grip) => { const box = grip.closest('.num') || grip.parentElement, list = box.querySelectorAll('input[type="number"]'); return list.length === 1 && !list[0].disabled ? [box, list[0]] : []; };
  root.addEventListener('pointerdown', (e) => {
    if (e.button) return; const grip = e.target.closest?.(grips); if (!grip) return;
    const [box, inp] = fieldOf(grip); if (!inp) return;
    const x0 = e.clientX, v0 = +inp.value || 0; let moved = false;
    try { grip.setPointerCapture(e.pointerId); } catch { /* a pointer that is already gone */ }
    const move = (ev) => {
      const dx = ev.clientX - x0; if (!moved && Math.abs(dx) < 4) return;
      if (!moved) { moved = true; box.classList.add('is-scrubbing'); }
      box.style.setProperty('--scrub-x', (dx % 6) + 'px'); put(inp, v0 + Math.round(dx / 4) * stepOf(inp) * (ev.shiftKey ? 10 : 1), false); ev.preventDefault();
    };
    const up = () => {
      grip.removeEventListener('pointermove', move); grip.removeEventListener('pointerup', up); grip.removeEventListener('pointercancel', up);
      box.classList.remove('is-scrubbing'); box.style.removeProperty('--scrub-x');
      if (moved) { inp.dispatchEvent(new Event('change', { bubbles: true })); grip.addEventListener('click', (ev) => ev.preventDefault(), { once: true, capture: true }); }
    };
    grip.addEventListener('pointermove', move); grip.addEventListener('pointerup', up); grip.addEventListener('pointercancel', up);
  });
  root.addEventListener('click', (e) => {
    const b = e.target.closest?.('.num-step > button'); if (!b) return; const inp = b.closest('.num')?.querySelector('input[type="number"]'); if (!inp || inp.disabled) return;
    put(inp, (+inp.value || 0) + (b === b.parentElement.firstElementChild ? 1 : -1) * stepOf(inp), true);
  });
}

/** A bottom sheet with three stops. `el` is the .sheet and holds a .sheet-handle. Drag the handle (or anything marked
    data-sheet-grip) and it follows the finger; let go and it settles on the nearest stop, or the next one in the direction of a
    flick. A tap on the handle steps to the next stop; Up and Down arrows move between stops. The stop lives in data-detent on
    `host` (default: the sheet), so several sheets that take turns can share one stop. Returns { get, set }. */
export function sheet(el, { host = el, stops = ['peek', 'half', 'full'], start = 'half', onChange } = {}) {
  const handle = el.querySelector('.sheet-handle'), NAMES = { peek: 'low', half: 'half way', full: 'full height' };
  const get = () => host.dataset.detent || start;
  const set = (d) => { if (!stops.includes(d)) return; host.dataset.detent = d; for (const h of host.querySelectorAll('.sheet-handle')) h.setAttribute('aria-label', `Panel height: ${NAMES[d] || d}. Press to change it, or drag.`); onChange?.(d); };
  if (!host.dataset.detent) set(start); else set(get());
  if (!handle) return { get, set };
  // how tall each stop is, read from the stylesheet by trying each one with movement switched off
  const measure = () => { const was = get(), out = {}; el.classList.add('is-dragging'); host.style.removeProperty('--sheet-h'); for (const s of stops) { host.dataset.detent = s; out[s] = el.offsetHeight; } host.dataset.detent = was; return out; };
  const begin = (e) => {
    if (e.button || (e.target.closest('button, a, input, select, textarea') && !e.target.closest('.sheet-handle'))) return;
    if (getComputedStyle(handle).display === 'none') return;      // not a sheet just now (a column on a wide screen)
    const grip = e.currentTarget, y0 = e.clientY, H = measure(), h0 = H[get()], lo = Math.min(...Object.values(H)), hi = Math.max(...Object.values(H)); let h = h0, last = y0, vy = 0, moved = false;
    try { grip.setPointerCapture(e.pointerId); } catch { /* a pointer that is already gone */ }
    const move = (ev) => { const dy = ev.clientY - y0; if (!moved && Math.abs(dy) < 5) return; moved = true; vy = ev.clientY - last; last = ev.clientY; h = Math.min(hi + 24, Math.max(lo - 40, h0 - dy)); host.style.setProperty('--sheet-h', h + 'px'); ev.preventDefault(); };
    const end = () => {
      grip.removeEventListener('pointermove', move); grip.removeEventListener('pointerup', end); grip.removeEventListener('pointercancel', end);
      el.classList.remove('is-dragging'); host.style.removeProperty('--sheet-h');
      if (!moved) { if (grip === handle) set(stops[(stops.indexOf(get()) + 1) % stops.length]); return; }
      const aim = h - vy * 12, near = stops.slice().sort((a, b) => Math.abs(H[a] - aim) - Math.abs(H[b] - aim))[0]; set(near);
    };
    grip.addEventListener('pointermove', move); grip.addEventListener('pointerup', end); grip.addEventListener('pointercancel', end);
  };
  for (const g of [handle, ...el.querySelectorAll('[data-sheet-grip]')]) g.addEventListener('pointerdown', begin);
  handle.addEventListener('keydown', (e) => { const i = stops.indexOf(get()); if (e.key === 'ArrowUp') { set(stops[Math.min(stops.length - 1, i + 1)]); e.preventDefault(); } else if (e.key === 'ArrowDown') { set(stops[Math.max(0, i - 1)]); e.preventDefault(); } else if (e.key === 'Enter' || e.key === ' ') { set(stops[(i + 1) % stops.length]); e.preventDefault(); } });
  return { get, set };
}

/** One of a group. Inside any [data-pick] element, pressing a button marks it and unmarks the others. The value of data-pick
    names the attribute to use: "pressed" (the default), "selected" or "checked". With data-pick-many, each button toggles alone. */
export function pick(root = document) {
  root.addEventListener('click', (e) => {
    const b = e.target.closest?.('[data-pick] button, [data-pick] [role="option"], [data-pick] [role="radio"]'); if (!b || b.disabled || b.getAttribute('aria-disabled') === 'true') return;
    const group = b.closest('[data-pick]'), attr = 'aria-' + (group.dataset.pick || 'pressed'); if (!b.hasAttribute(attr)) return;
    if (group.hasAttribute('data-pick-many')) { b.setAttribute(attr, b.getAttribute(attr) !== 'true'); return; }
    for (const x of group.querySelectorAll(`[${attr}]`)) if (x.closest('[data-pick]') === group) x.setAttribute(attr, x === b);
    group.dispatchEvent(new CustomEvent('pick', { bubbles: true, detail: { value: b.dataset.value ?? b.textContent.trim(), button: b } }));
  });
}

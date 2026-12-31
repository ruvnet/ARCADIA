// The controls under a ride that is looked at again (engine/surf/film.js): which angle, on and still, back and forth, how fast, the last ride or the best. The game stands still behind it.
//
//   const F = createFilmUi({ el, scene, E, onEnd })      F.can() -> is there a ride to look at?      F.open('last' | 'best')      F.close()      F.on      F.name: what the button that opens it says
import { ANGLES } from '../engine/surf/film.js';
import { mountIcons } from './ui/icons.js';

const RATES = [[1, '1\u00d7'], [0.5, '\u00bd\u00d7'], [0.25, '\u00bc\u00d7']];
export function createFilmUi({ el, scene, E, onEnd = () => {} }) {
  const film = () => scene.surfers?.film || scene.racing?.film || null, F = { on: false }, box = el('div', { id: 'film', class: 'film', role: 'dialog', 'aria-label': 'Your ride again', hidden: true }); let which = 'last', rate = 0, held = false, from = null, was = '';
  const icon = (name) => el('span', { data: { icon: name } }), title = el('b', { class: 'film-title' }), pick = el('div', { class: 'seg film-which', role: 'group', 'aria-label': 'Which ride' }, ...[['last', 'Last wave'], ['best', 'Best wave']].map(([v, t]) => el('button', { type: 'button', text: t, data: { v }, onclick: () => F.open(v) })));
  const close = el('button', { class: 'iconbtn film-close', type: 'button', id: 'filmClose', 'aria-label': 'Close', onclick: () => F.close() }, icon('close')), run = el('button', { class: 'iconbtn', type: 'button', id: 'filmRun', 'aria-label': 'Hold still', onclick: () => { const f = film(); f?.play(!f.running); paint(); } }), bar = el('input', { type: 'range', id: 'filmBar', min: 0, max: 1000, step: 1, value: 0, 'aria-label': 'Where in the ride' }), fast = el('button', { class: 'tb film-rate', type: 'button', id: 'filmRate', 'aria-label': 'Speed', onclick: () => { rate = (rate + 1) % RATES.length; const f = film(); if (f) f.rate = RATES[rate][0]; paint(); } });
  const angles = el('div', { class: 'film-angles', role: 'group', 'aria-label': 'Seen from' }, ...ANGLES.map(([v, t]) => el('button', { type: 'button', text: t, data: { v }, onclick: (ev) => { film()?.set(v); paint(); ev.currentTarget.scrollIntoView?.({ block: 'nearest', inline: 'nearest' }); } })));
  box.append(el('div', { class: 'film-top' }, title, pick, close), el('div', { class: 'film-foot' }, angles, el('div', { class: 'film-bar' }, run, bar, fast))); document.body.append(box); mountIcons(box);
  bar.addEventListener('input', () => { const f = film(); if (!f) return; if (!held) { held = f.running; f.play(false); } f.seek(bar.value / 1000); }); bar.addEventListener('change', () => { if (held) film()?.play(true); held = false; paint(); });
  function paint() {
    const f = film(); if (!f?.on) return; const key = `${f.running}|${f.done}|${f.angle}|${rate}|${which}|${f.now}`; if (key !== was) { was = key; run.replaceChildren(icon(f.running ? 'pause' : f.done ? 'redo' : 'play')); mountIcons(run); run.setAttribute('aria-label', f.running ? 'Hold still' : f.done ? 'Once more' : 'Go on'); fast.textContent = RATES[rate][1]; for (const b of angles.children) b.setAttribute('aria-pressed', String(b.dataset.v === f.angle)); for (const b of pick.children) b.setAttribute('aria-pressed', String(b.dataset.v === which)); }
    if (document.activeElement !== bar || f.running) bar.value = String(Math.round(f.at * 1000));
  }
  F.can = () => { const f = film(), c = f?.can(); return !!(c && (c.last || c.best)); };
  F.open = (v = 'last') => {
    const f = film(), c = f?.can(); if (!c || !(c.last || c.best)) return false; which = v === 'best' && c.best ? 'best' : 'last'; const reel = which === 'best' ? c.best : c.last || c.best; if (!f.open(reel)) return false; f.rate = RATES[rate][0]; pick.hidden = !c.best;
    if (reel.title) { const list = f.angles || ANGLES; if (angles.dataset.of !== 'race') { angles.dataset.of = 'race'; angles.replaceChildren(...list.map(([v, t]) => el('button', { type: 'button', text: t, data: { v }, onclick: () => { film()?.set(v); paint(); } }))); } box.setAttribute('aria-label', 'The race again'); }
    title.textContent = reel.title || `Worth ${reel.score.toFixed(1)}${reel.long ? `, ${reel.long} m` : ''}${reel.fell ? ', and a fall' : ''}`; if (!F.on) { F.on = true; from = document.activeElement; box.hidden = false; document.body.classList.add('filming'); E.input.release?.(); if (matchMedia('(pointer: fine)').matches) run.focus({ preventScroll: true }); } was = ''; paint(); return true;
  };
  F.close = () => { if (!F.on) return; F.on = false; film()?.close(); box.hidden = true; document.body.classList.remove('filming'); from?.isConnected && from.focus?.({ preventScroll: true }); onEnd(); };
  // the picture is dragged round them
  let drag = null; box.addEventListener('pointerdown', (ev) => { if (ev.target !== box) return; drag = [ev.clientX, ev.clientY]; box.setPointerCapture(ev.pointerId); }); box.addEventListener('pointermove', (ev) => { if (!drag) return; film()?.turn(ev.clientX - drag[0], ev.clientY - drag[1]); drag = [ev.clientX, ev.clientY]; }); for (const n of ['pointerup', 'pointercancel']) box.addEventListener(n, () => { drag = null; });
  addEventListener('keydown', (ev) => { if (!F.on) return; if (ev.key === 'Escape') { ev.preventDefault(); ev.stopImmediatePropagation(); F.close(); } else if (ev.key === ' ' && ev.target !== run && ev.target.tagName !== 'BUTTON') { ev.preventDefault(); ev.stopImmediatePropagation(); run.click(); } }, true);
  E.onUpdate(() => { if (!F.on) return; if (!film()?.on) { F.close(); return; } paint(); }); return F;
}

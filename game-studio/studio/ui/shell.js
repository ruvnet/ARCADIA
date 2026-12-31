// Arcadia studio shell: the part of the studio page that is only about how it looks and handles.
// It never touches the world. It draws the icons, makes the panels a three-stop bottom sheet on a phone and resizable
// columns on a wide screen, lets numbers be dragged, and chooses how the game's HUD looks. studio.js runs without it;
// the page is then plainer, with words where the icons would be.
import { mountIcons, cssIcons } from './icons.js';
import { rangeFill, scrub, sheet } from './ui.js';

const $ = (id) => document.getElementById(id), root = document.documentElement;

// ---- the system's switches can be tried from the address: ?density=compact|comfortable  ?contrast=more  ?motion=reduce
try { const q = new URLSearchParams(location.search); for (const k of ['density', 'contrast', 'motion']) { const v = q.get(k); if (v) root.dataset[k] = v; } } catch { /* no address to read */ }

// ---- icons: in the markup, and as variables for the places where studio.js and chat.js write the markup
mountIcons(document);
cssIcons(['show', 'hide', 'lock', 'close', 'sparkle', 'send', 'stop']);
root.classList.add('icons');

// ---- sliders show how full they are; a number in the inspector can be dragged sideways by its name
rangeFill($('insp') || document);      // the inspector is the only place the studio has sliders
scrub(document, { also: '#insp .f > label' });

// ---- narrow screens: the four panels take turns as one bottom sheet with three stops, kept on <body>
for (const p of document.querySelectorAll('.panel.bottomsheet')) sheet(p, { host: document.body, start: 'half' });

// ---- wide screens: each column is two panels with a bar between them. Drag the bar, or focus it and use the arrow keys.
for (const [id, name, lo, hi] of [['splitL', '--split-l', 0.2, 0.8], ['splitR', '--split-r', 0.25, 0.8]]) {
  const bar = $(id); if (!bar) continue;
  const get = () => parseFloat(getComputedStyle(root).getPropertyValue(name)) || 0.5;
  const set = (v) => { v = Math.min(hi, Math.max(lo, v)); root.style.setProperty(name, v.toFixed(3)); bar.setAttribute('aria-valuenow', Math.round(v * 100)); };
  bar.setAttribute('aria-valuemin', lo * 100); bar.setAttribute('aria-valuemax', hi * 100); bar.setAttribute('aria-valuenow', Math.round(get() * 100));
  bar.addEventListener('pointerdown', (e) => {
    if (e.button) return; e.preventDefault(); try { bar.setPointerCapture(e.pointerId); } catch { /* a pointer that is already gone */ } bar.classList.add('is-dragging');
    const move = (ev) => { const top = $('bar').getBoundingClientRect().bottom; set((ev.clientY - top) / Math.max(1, innerHeight - top)); };
    const up = () => { bar.classList.remove('is-dragging'); bar.removeEventListener('pointermove', move); bar.removeEventListener('pointerup', up); bar.removeEventListener('pointercancel', up); };
    bar.addEventListener('pointermove', move); bar.addEventListener('pointerup', up); bar.addEventListener('pointercancel', up);
  });
  bar.addEventListener('keydown', (e) => { if (e.key === 'ArrowUp') { set(get() - 0.04); e.preventDefault(); } else if (e.key === 'ArrowDown') { set(get() + 0.04); e.preventDefault(); } });
}

// ---- how the game looks while it is played (hud.css). "Match the game" picks by what the world is: a race looks like a
// race, a flight like a cockpit, a side-on run like an arcade machine, and anything else keeps the studio's own look.
// The choice is part of the world (settings.screen.look), so a published game keeps it. (?hud= in the address says otherwise, for a look at one.)
const LOOKS = ['yard', 'coinop', 'storybook', 'visor', 'pitlane', 'quiet', 'console', 'hairline'], hud = $('hud'), look = $('hudLook');
let asked = null; try { asked = new URLSearchParams(location.search).get('hud'); } catch { /* no address to read */ }
if (!LOOKS.includes(asked)) asked = null;
function match() {
  const d = window.__studio?.store?.doc; if (!d) return 'yard';
  const who = Object.values(d.entities || {}).filter((e) => e && e.c && e.c.player);
  if (who.some((e) => e.c.fly)) return 'visor';
  if (d.settings?.game?.goal === 'race' || who.some((e) => e.c.drive)) return 'pitlane';
  if (d.settings?.camera?.mode === 'side') return 'coinop';
  if (d.settings?.camera?.mode === 'iso') return 'console';      // a place looked into from one corner is played from a desk: an instrument board along the foot of the picture (deskhud.js)
  if (d.settings?.camera?.mode === 'shoulder') return 'hairline';      // a camera at the shoulder is a film: its HUD is a few hairlines (thinhud.js)
  return 'yard';
}
const chosen = () => asked || window.__studio?.store?.doc?.settings?.screen?.look || 'auto', apply = () => { const c = chosen(); if (hud) { const l = c === 'auto' ? match() : c; if (hud.dataset.hud !== l) hud.dataset.hud = l; } if (look && look.value !== c) look.value = c; };
look?.addEventListener('change', () => { asked = null; const S = window.__studio?.store; try { S?.apply([{ op: 'set', id: 'world', path: 'settings.screen.look', value: look.value }], { label: 'Change how the game looks' }); S?.mark(); } catch { /* the world would not have it: it stays as it was */ } apply(); look.blur(); });
{ let n = 0; const wait = () => { const S = window.__studio?.store; if (S) { S.on(apply); apply(); } else if (n++ < 600) setTimeout(wait, 100); }; wait(); }
new MutationObserver(() => { if (document.body.classList.contains('playing')) apply(); }).observe(document.body, { attributes: true, attributeFilter: ['class'] });
apply();

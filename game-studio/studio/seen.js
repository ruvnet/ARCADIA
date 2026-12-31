// "What is drawn": how much of the world the graphics card is handed just now, in numbers; the four things that keep it small, each with
// its switch; and a look at it from outside. For whoever builds a world and wonders what a frame of it is made of.
//
// Freeze the view and step back: what is drawn stays what it was from where the camera stood (its view is drawn as lines), and the camera is
// free to walk round it. One sees the world end where the view ends, and the gaps behind walls (engine/render/see.js).
//
//   seenPanel({ el, E, toast }) -> node      it looks after itself, and stops when it is taken out of the page
import { TECHNIQUES } from '../engine/techniques.js';

const IDS = ['culling', 'occlusion', 'distance', 'thrift'], whole = (v) => Math.round(v || 0).toLocaleString('en-US'), ms = (v) => (v == null ? '' : v.toFixed(v < 10 ? 1 : 0) + ' ms');
let current = null, before = null;

export function seenPanel({ el, E, toast }) {
  const V = E.see, S = V.stats, rows = {}, dl = el('dl', { class: 'facts', id: 'seenFacts' });
  const row = (key, label, title) => { const dt = el('dt', { text: label, title }), dd = el('dd', { text: '\u2013' }); rows[key] = { dt, dd }; dl.append(dt, dd); };
  row('known', 'Things in the world', 'Every separate thing with a surface: a crate, a wall, a person'); row('inView', 'In the view', 'At least a part of it is inside what the camera sees'); row('hidden', 'Behind something', 'In the view, but wholly behind a wall, a house or a hill'); row('small', 'Too small to see', 'So far off that it would cover a pixel or two');
  row('drawn', 'Drawn', 'What is left'); row('draws', 'Hand-overs', 'How many separate times a frame the page tells the graphics card to draw something, in all passes: the picture, its depth, its shadows'); row('tris', 'Triangles', 'In all passes together'); row('page', 'The page\u2019s work', 'How long this page is busy with a frame'); row('card', 'The card\u2019s work', 'How long the graphics card is busy with it, by its own clock');
  const say = el('p', { class: 'hint', role: 'status', id: 'seenSay' });
  function fill() {
    const put = (k, t) => { const d = rows[k].dd; if (d.textContent !== t) d.textContent = t; };
    for (const k of ['known', 'inView', 'hidden', 'small', 'drawn', 'draws']) put(k, whole(S[k])); put('tris', S.tris > 1e6 ? (S.tris / 1e6).toFixed(1) + ' million' : whole(S.tris / 1000) + ' thousand'); put('page', ms(S.page)); rows.card.dt.hidden = rows.card.dd.hidden = S.card == null; if (S.card != null) put('card', ms(S.card));
    const t = V.frozen ? 'The view is held: only what it saw is drawn. Turn and move the camera to look at it from outside.' : ''; if (say.textContent !== t) say.textContent = t;
  }
  const switches = el('div', { class: 'cluster', id: 'seenSwitches', style: 'margin: 10px 0 8px', role: 'group', 'aria-label': 'What is left out' }, ...IDS.map((id) => el('button', { class: 'tb', type: 'button', data: { tech: id }, 'aria-pressed': String(E.tech.on(id)), title: TECHNIQUES[id].about, text: TECHNIQUES[id].label, onclick: (e) => { E.tech.set(id, !E.tech.on(id)); e.currentTarget.setAttribute('aria-pressed', String(E.tech.on(id))); E.wake?.(); } })));
  const hold = el('button', { class: 'tb', type: 'button', id: 'seenFreeze', 'aria-pressed': String(!!V.frozen), text: V.frozen ? 'Let the view go' : 'Freeze the view and step back', onclick: () => freeze(!V.frozen) });
  function freeze(on) {
    const c = E.cam; if (on) { before = { tx: c.tx, ty: c.ty, tz: c.tz, yaw: c.yaw, pitch: c.pitch, dist: c.dist }; V.freeze(true); Object.assign(c, { dist: Math.min(140, c.dist * 1.9 + 6), pitch: Math.min(1.25, c.pitch + 0.3), yaw: c.yaw + 0.55 }); toast?.('The view is held. Look round it from outside.', 2600); }
    else { V.freeze(false); if (before) Object.assign(c, before); before = null; }
    hold.setAttribute('aria-pressed', String(!!V.frozen)); hold.textContent = V.frozen ? 'Let the view go' : 'Freeze the view and step back'; E.wake?.(); fill();
  }
  const node = el('div', { id: 'seen' }, dl, switches, el('div', { class: 'row' }, hold), say); let shown = false; current = node; fill();
  // (the inspector stays in the page when it is folded away or a game is played: the card's clock is only read, and the numbers only written, while they can be seen)
  const timer = setInterval(() => {
    if (!node.isConnected) { clearInterval(timer); if (current === node) { current = null; V.watch(false); } return; } if (current !== node) return; const see = node.getClientRects().length > 0; if (see !== shown) { shown = see; V.watch(see); } if (!see) return;
    if (hold.getAttribute('aria-pressed') !== String(!!V.frozen)) { hold.setAttribute('aria-pressed', String(!!V.frozen)); hold.textContent = V.frozen ? 'Let the view go' : 'Freeze the view and step back'; } fill(); }, 400);
  return node;
}

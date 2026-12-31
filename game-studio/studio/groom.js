// The grass brush. Under Place, Grass, one chooses what to do to it (grow, mow, comb, tread, sow, clear) and how broadly, and draws over the land
// with the mouse or one finger; the view is turned with the right button, or with two fingers, as always. What a stroke does is worked out by
// engine/grass/groom.js on the map as it was when the stroke began, by the same sums as a stroke that the chat or an agent asks for in words.
// One stroke is one step of Undo, however long it is.
//
//   const groomer = createGroomer({ E, store, scene, el, toast, refresh, begun });      // begun(): the brush was taken up (on a phone the sheet goes down, for the land is what is drawn on)
//   groomer.on; groomer.down(x, y) -> took hold of it; groomer.move(x, y); groomer.up(); groomer.key(name) -> it was for the brush      // what studio.js hands over while it is out
//   GRASS_SECTIONS                                                                      // what stands in the inspector (sections.js)
import { DO, strokeGroom, strokeName, naturalOf } from '../engine/grass/groom.js';
import { MIXTURES, MIXTURE_IDS } from '../engine/grass/mixtures.js';
import { BEAUTY_ONLY } from '../engine/render/blades.js';

const SIZES = [0.6, 1, 1.5, 2, 3, 4, 6, 9, 14, 20], ROUND = 64;
let brush = null;      // (there is one studio on a page)

export function createGroomer({ E, store, scene, el, toast, refresh, begun }) {
  const G = brush = { on: false, do: 'mow', wide: 2, mix: 'wheat', tall: 0.05 }, { THREE, world } = E.three; let ring = null, at = null, path = null, base = null, key = null, n = 0, due = 0, bar = null;
  const s = () => store.doc.settings, able = () => scene.mode === 'edit' && s().look.grass === 'blades';
  // where on the land this point of the picture lies: along the line of sight until it is under the ground, then closer and closer
  const under = (x, y) => {
    const r = E.rayAt(x, y), o = r.origin, d = r.dir, T = scene.terrain, half = s().ground.size / 2, over = (t) => o[1] + d[1] * t - scene.heightAt(o[0] + d[0] * t, o[2] + d[2] * t); let a = 0, b = -1;
    if (!T || T.flat) { if (d[1] > -1e-4) return null; b = a = -o[1] / d[1]; } else { for (let t = 0.5; t < 700; t += Math.max(0.5, t * 0.02)) { if (over(t) < 0) { b = t; break; } a = t; } if (b < 0) return null; for (let k = 0; k < 16; k++) { const m = (a + b) / 2; if (over(m) < 0) b = m; else a = m; } }
    const p = [o[0] + d[0] * b, o[2] + d[2] * b]; return Math.max(Math.abs(p[0]), Math.abs(p[1])) < half + G.wide ? p : null;
  };
  // the ring that shows how broad it is, lying on the land
  const show = (p) => {
    at = p; if (!ring) { if (!p) return; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array((ROUND + 1) * 3), 3)); ring = new THREE.Line(g, new THREE.LineBasicNodeMaterial({ color: 0xffffff, depthTest: false, transparent: true, opacity: 0.9, fog: false })); ring.frustumCulled = false; ring.renderOrder = 20; ring.layers.set(BEAUTY_ONLY); ring.name = 'brush'; world.add(ring); }
    ring.visible = !!p; if (p) { const a = ring.geometry.attributes.position; for (let i = 0; i <= ROUND; i++) { const q = i / ROUND * Math.PI * 2, x = p[0] + Math.sin(q) * G.wide / 2, z = p[1] + Math.cos(q) * G.wide / 2; a.setXYZ(i, x, scene.heightAt(x, z) + 0.12, z); } a.needsUpdate = true; } E.wake?.();
  };
  // the stroke as it is so far, laid on the map there was when it began
  const lay = () => {
    due = 0; if (!path) return; const g = s().ground, stroke = { do: G.do, along: path, wide: G.wide, ...(G.do === 'mow' ? { tall: G.tall } : G.do === 'sow' ? { mix: G.mix } : {}) }; if (path.length === 1) { stroke.at = path[0]; delete stroke.along; }
    try { const map = strokeGroom(base, stroke, { half: g.size / 2, natural: naturalOf(g) }); if (map || store.doc.groom) store.apply([{ op: 'set', id: 'world', path: 'groom', value: map }], { label: strokeName(stroke), merge: key }); } catch (err) { path = null; toast(err); }
  };
  G.down = (x, y) => { if (!able()) { G.stop(); return false; } const p = under(x, y); if (!p) return false; path = [p]; base = store.doc.groom || null; key = 'groom' + (++n); show(p); due ||= setTimeout(lay, E.input.touch ? 140 : 0); return true; };
  // a second finger soon after the first is two fingers on the view, not a stroke: what was begun is taken back, and the second finger turns the view
  E.canvas.addEventListener('pointerdown', (ev) => { if (!G.on || !path || ev.pointerType === 'mouse' || ev.isPrimary) return; clearTimeout(due); due = 0; path = null; show(null); const top = store.undoStack[store.undoStack.length - 1]; if (top?.merge === key) store.undo(); });
  G.move = (x, y) => {
    const p = under(x, y); if (!p) return; show(p); if (!path) return; const q = path[path.length - 1]; if (Math.hypot(p[0] - q[0], p[1] - q[1]) < Math.max(0.3, G.wide * 0.15)) return;
    if (path.length >= 390) { lay(); base = store.doc.groom || null; path = [q]; }      // (so long a stroke goes on from there, and is still one step)
    path.push(p); due ||= setTimeout(lay, 60);
  };
  G.up = () => { if (due) { clearTimeout(due); lay(); } path = null; store.mark(); if (E.input.touch) show(null); };
  G.key = (name) => { if (name !== 'menu') return name === 'delete'; G.stop(); return true; };
  G.start = (id) => { if (!DO[id]) return; const was = G.on; G.do = id; G.on = true; scene.select?.(null); tools(); if (!was) begun?.(); refresh(); };
  G.stop = () => { if (!G.on) return; G.on = false; path = null; show(null); tools(); refresh(); };
  E.canvas.addEventListener('pointermove', (ev) => { if (G.on && !path && ev.pointerType === 'mouse') { if (able()) show(ev.buttons ? null : under(ev.clientX, ev.clientY)); else G.stop(); } });
  E.canvas.addEventListener('pointerleave', () => { if (at && !path) show(null); });
  // over the view while it is out: what it does, how broad it is, and a way to put it away
  const size = (by) => { const i = SIZES.reduce((b, v, k) => (Math.abs(v - G.wide) < Math.abs(SIZES[b] - G.wide) ? k : b), 0); G.wide = SIZES[Math.max(0, Math.min(SIZES.length - 1, i + by))]; tools(); refresh(); if (at) show(at); };
  function tools() {
    if (!G.on) { bar?.remove(); bar = null; return; } const pick = el('select', { class: 'select', id: 'brushDo', 'aria-label': 'What the brush does' }, ...Object.entries(DO).map(([id, q]) => el('option', { value: id, text: q.label, selected: id === G.do }))); pick.addEventListener('change', () => G.start(pick.value));
    const now = el('div', { id: 'brushBar', class: 'toolbar glass', role: 'toolbar', 'aria-label': 'The grass brush' }, pick, el('button', { class: 'tool', type: 'button', id: 'brushLess', title: 'A narrower brush', text: '\u2212', onclick: () => size(-1) }), el('span', { class: 'brush-size', text: `${G.wide} m` }), el('button', { class: 'tool', type: 'button', id: 'brushMore', title: 'A broader brush', text: '+', onclick: () => size(1) }), el('button', { class: 'tool', type: 'button', id: 'brushDone', title: 'Put the brush away (Escape)', text: 'Done', onclick: () => G.stop() }));
    if (bar) bar.replaceWith(now); else document.body.append(now); bar = now;
  }
  // the panel: six things to do, and what goes with the one that was chosen
  G.panel = () => {
    const row = (label, node) => el('div', { class: 'f' }, el('label', { text: label, for: node.id }), node), q = [el('div', { class: 'cluster', id: 'groomDo', role: 'group', 'aria-label': 'What to do to the grass' }, ...Object.entries(DO).map(([id, d]) => el('button', { class: 'tb', type: 'button', data: { groom: id }, title: d.about, text: d.label, 'aria-pressed': String(G.on && G.do === id), onclick: () => (G.on && G.do === id ? G.stop() : G.start(id)) })))];
    if (G.on) {
      const wide = el('input', { type: 'range', id: 'groomWide', min: 0.5, max: 20, step: 0.5, value: G.wide }); wide.addEventListener('input', () => { G.wide = +wide.value; tools(); if (at) show(at); }); q.push(row('Width (m)', wide));
      if (G.do === 'mow') { const cut = el('input', { type: 'range', id: 'groomCut', min: 2, max: 40, step: 1, value: Math.round(G.tall * 100) }); cut.addEventListener('input', () => { G.tall = +cut.value / 100; }); q.push(row('Cut to (cm)', cut)); }
      if (G.do === 'sow') { const mix = el('select', { id: 'groomMix' }, ...MIXTURE_IDS.map((id) => el('option', { value: id, text: MIXTURES[id].label, selected: id === G.mix }))); mix.addEventListener('change', () => { G.mix = mix.value; }); q.push(row('Mixture', mix)); }
    }
    if (store.doc.groom) q.push(el('div', { class: 'row' }, el('button', { class: 'tb btn--quiet', type: 'button', id: 'groomNone', text: 'Let it all grow back', title: 'Forget everything that was done to the grass', onclick: () => { store.apply([{ op: 'set', id: 'world', path: 'groom', value: null }], { label: 'Let the grass grow back' }); refresh(); } })));
    return el('div', {}, ...q);
  };
  return G;
}

const grassy = (s) => s.ground.type === 'meadow' || s.ground.type === 'sand', bladed = (s) => s.look.grass === 'blades';
export const GRASS_SECTIONS = [
  { id: 'grass', legend: 'Grass', tab: 'place', first: true, when: grassy, keys: (s) => (bladed(s) ? ['ground.mix', 'ground.season', 'ground.drought', 'ground.grassTall'] : ['ground.grassTall']),
    hint: (s) => (!bladed(s) ? 'Tufts are light little models. Blades are grass: it moves in the wind, gives way to whoever walks through, and can be mown.' : s.ground.type === 'sand' && !/^(dune|steppe|bare)$/.test(s.ground.mix) ? 'On sand only dune grass and dry steppe grow. Choose one of them as the mixture.' : 'It stands taller in hollows and by water, and keeps off floors, rock and roads by itself.'),
    extra: ({ el, store, settings: s, refresh }) => el('div', { class: 'cluster', id: 'grassAs', role: 'group', 'aria-label': 'Grass is drawn as' }, ...[['tufts', 'Tufts'], ['blades', 'Blades']].map(([id, label]) => el('button', { class: 'tb', type: 'button', data: { grass: id }, 'aria-pressed': String(s.look.grass === id), text: label, onclick: () => { if (s.look.grass !== id) store.apply([{ op: 'set', id: 'world', path: 'settings.look.grass', value: id }], { label: 'Grass: ' + label.toLowerCase() }); refresh(); } }))) },
  { id: 'groom', legend: 'Grass brush', tab: 'place', keys: [], when: (s) => grassy(s) && bladed(s), hint: 'Choose one, then draw over the land with the mouse or one finger. The right button, or two fingers, turn the view.', extra: () => brush?.panel() ?? null },
];

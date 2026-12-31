// Build by rules: houses, streets and what lies about, put together by the rule sets of engine/build and changed here by hand. The shelf's
// Houses tab begins with it: draw a street, dress the place, clear it. A thing that was built by rules has a card of its own in Inspect: roll its
// seed, set storeys and manner and see it at once, take it apart. On the ground its corners (or the places of a street's line) are dots to drag.
//
// Nothing here changes a world by itself: engine/build/work.js answers with commands, and the world's own store carries them out, so Undo takes
// back a whole street or a whole dressing in one step, and the chat goes through the same door.
//
//   const builder = createBuilder({ E, store, scene, cat, manifest, el, $, field, toast, refresh });
//   builder.shelf()  builder.inspect(entity, kind)  builder.tap(x, y)  builder.key(name)  builder.drawing
import { lineOps } from '../engine/race/edit.js';
import { KIT } from '../engine/kit.js';
import { streetOps, streetName, takeApart, dress, undress, dressed, suits, DRESSINGS } from '../engine/build/work.js';
import { TOWN, TOWNS, smooth } from '../engine/build/town.js';
import { mountIcons } from './ui/icons.js';

const RAD = Math.PI / 180, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), r2 = (v) => Math.round(v * 100) / 100, r3 = (v) => Math.round(v * 1000) / 1000;
const CSS = `
#buildDots { position: fixed; inset: 0; pointer-events: none; z-index: 3; }
#buildDots > button { position: absolute; left: 0; top: 0; width: 30px; height: 30px; margin: -15px 0 0 -15px; padding: 0; border: 0; background: none; pointer-events: auto; touch-action: none; cursor: grab; }
#buildDots > button::before { content: ''; position: absolute; inset: 8px; border-radius: 50%; background: var(--accent); border: 2px solid var(--surface-0); box-shadow: 0 0 0 1px var(--accent); }
#buildDots > button.mid::before { inset: 11px; background: var(--surface-0); }
#buildDots > button:focus-visible { outline: 2px solid var(--accent); outline-offset: -4px; border-radius: 50%; }
#buildDots > svg { position: absolute; inset: 0; width: 100%; height: 100%; overflow: visible; } #buildDots path { fill: none; stroke: var(--accent); stroke-width: 2; stroke-dasharray: 5 4; }
#buildBar { position: fixed; z-index: var(--z-overlay); left: 8px; right: 8px; top: calc(var(--bar-h) + var(--space-8)); width: fit-content; max-width: calc(100vw - 16px); margin-inline: auto; display: flex; align-items: center; gap: var(--space-4); }
#buildBar[hidden] { display: none; } #buildBar > span { padding: 0 var(--space-6); color: var(--text-2); }
#shelf .rules { display: grid; gap: var(--space-6); padding-bottom: var(--space-6); } #shelf .rules .pairs { display: grid; grid-template-columns: minmax(0, 1fr) max-content; gap: var(--space-6); } #shelf .rules p { margin: 0; }
@media (min-width: 900px) { #buildBar { left: calc(var(--rail-w, 0px) + var(--size-side) + 8px); right: calc(var(--size-side) + 8px); } }`;

export function createBuilder(ctx) {
  const { E, store, scene, cat, manifest, el, $, field, toast } = ctx, B = { drawing: null, density: 0.5, seed: 1, set: '' }; document.head.append(el('style', { text: CSS }));
  const act = (fn, label) => { try { return fn(); } catch (err) { toast(err); return null; } };

  // ------------------------------------------------------------------------------------------------ the row over the shelf of houses
  const lies = () => dressed(store.doc).length, choice = () => B.set || suits(store.doc);
  B.shelf = () => {
    const kind = el('select', { class: 'select', id: 'streetRules', 'aria-label': 'Which street' }, ...[...Object.entries(TOWNS), ['road', { name: 'A road, no houses' }]].map(([id, T]) => el('option', { value: id, text: T.name, selected: id === (B.street || 'street') }))); kind.addEventListener('change', () => { B.street = kind.value; });
    const what = el('select', { class: 'select', id: 'dressRules', 'aria-label': 'How it is dressed' }, ...Object.entries(DRESSINGS).map(([id, D]) => el('option', { value: id, text: D.name, title: D.about, selected: id === choice() }))); what.addEventListener('change', () => { B.set = what.value; if (lies()) B.dress(); });
    const much = field('How much', { t: 'num', min: 0, max: 1, step: 0.05 }, B.density, (v, done) => { B.density = v; if (done && lies()) B.dress(); });
    const row = el('div', { class: 'wide rules' }, el('p', { class: 'hint', text: 'Built by rules: every house comes in as many ways as there are seeds. Tap one to place it, then drag its corners, or change it in Inspect.' }),
      el('div', { class: 'pairs' }, kind, el('button', { class: 'tb btn--primary', id: 'drawStreet', type: 'button', title: 'Tap the ground where the street should go, then press Done', onclick: () => B.draw(kind.value) }, el('span', { data: { icon: 'edit' } }), 'Draw a street')),
      el('div', { class: 'pairs' }, what, el('button', { class: 'tb', id: 'dressPlace', type: 'button', title: 'Put there what belongs to a place like this: barrels by the doors, leaves where the wind drops them', onclick: () => { B.seed = lies() ? B.seed + 1 : B.seed; B.dress(); } }, el('span', { data: { icon: 'sparkle' } }), lies() ? 'Dress it anew' : 'Dress this place')),
      much, lies() ? el('button', { class: 'tb', id: 'clearDressing', type: 'button', title: 'Take away everything the dressing put there, and nothing else', onclick: () => B.clear() }, el('span', { data: { icon: 'delete' } }), `Clear what lies about (${lies()})`) : null);
    mountIcons(row); return row;
  };
  // Dressing again takes back the last dressing first, so however often the slider is moved there is one step to undo
  B.dress = (o = {}) => act(() => {
    const top = store.undoStack[store.undoStack.length - 1]; if (top?.label?.startsWith('Dress ')) store.undo(); const r = dress(store.doc, { rules: o.rules || choice(), density: o.density ?? B.density, seed: o.seed ?? B.seed }, manifest, KIT), ops = [...undress(store.doc), ...r.ops];
    if (!r.facts.houses && !r.facts.trees && !r.facts.walls) throw new Error('There is nothing here yet to dress: put down a house or draw a street first'); if (!ops.length) { toast('Nothing lies about at that setting'); ctx.refresh(); return r; } store.apply(ops, { label: 'Dress ' + (DRESSINGS[r.rules]?.name || 'the place').toLowerCase() }); toast(r.things ? `${r.things} things put where they belong` : 'Nothing lies about at that setting', { undo: true }); ctx.refresh(); return r;
  });
  B.clear = () => act(() => { const ops = undress(store.doc); if (!ops.length) { toast('There is no dressing here'); return; } store.apply(ops, { label: 'Clear the dressing' }); toast('The dressing is cleared away', { undo: true, icon: 'delete' }); ctx.refresh(); });

  // ------------------------------------------------------------------------------------------------ drawing a street
  const words = el('span', {}), bar = el('div', { id: 'buildBar', class: 'toolbar glass', role: 'toolbar', 'aria-label': 'Drawing a street', hidden: true }, words, el('button', { class: 'tb btn--primary', id: 'streetDone', type: 'button', text: 'Done', onclick: () => finish() }), el('button', { class: 'tb', id: 'streetStop', type: 'button', text: 'Cancel', onclick: () => stop() }));
  const dots = el('div', { id: 'buildDots' }), ns = 'http://www.w3.org/2000/svg', svg = document.createElementNS(ns, 'svg'), path = document.createElementNS(ns, 'path'); svg.append(path); dots.append(svg); E.canvas.after(dots); E.canvas.after(bar);
  const say = () => { const n = B.drawing?.line.length || 0; words.textContent = n < 2 ? 'Tap the ground where the street begins, and on along it' : `${n} places. Tap on, or press Done`; $('streetDone').disabled = n < 2; };
  B.draw = (rules = 'street') => { if (scene.mode !== 'edit') return; scene.select(null); B.drawing = { rules, line: [] }; bar.hidden = false; say(); ctx.closePanel?.(); };      // (the bar says what to do; a note would lie over its Done)
  const stop = () => { B.drawing = null; bar.hidden = true; path.setAttribute('d', ''); place(); };
  const finish = () => { const d = B.drawing; if (!d || d.line.length < 2) return; stop(); act(() => { const s = streetOps(store.doc, { rules: d.rules, line: d.line }), [op] = store.apply(s.ops, { label: 'Draw a ' + streetName(d.rules).toLowerCase() }); scene.select(op.id); toast(`${streetName(d.rules)}: ${Math.round(s.long)} m`); }); };
  B.tap = (x, y) => { if (!B.drawing) return false; if (scene.mode !== 'edit') { stop(); return false; } const p = onGround(x, y); if (p) { B.drawing.line.push([r2(p[0]), r2(p[2])]); say(); place(); } return true; };
  B.key = (name) => { if (!B.drawing) return false; if (name === 'menu') stop(); else if (name === 'a') finish(); return true; };
  // where a finger meets the ground, hills and all
  const onGround = (x, y) => { let h = 0, p = null; for (let i = 0; i < 6; i++) { const q = scene.onPlane(x, y, h); if (!q) return p; p = q; h = scene.heightAt(q[0], q[2]); } return p && [p[0], h, p[2]]; };

  // ------------------------------------------------------------------------------------------------ the card in Inspect
  B.inspect = (e, k) => {
    const K = KIT[e.kind]; if (K?.lined) return el('fieldset', { id: 'builtSet' }, el('legend', { class: 'cap', text: 'Its line' }), el('p', { class: 'hint', text: 'Drag the places of its line on the ground; the small dots between them add another. Grass and trees keep off it.' }), e.kind === 'race:course' ? el('p', { class: 'hint', text: `${e.locked ? 'It is locked: unlock it first. ' : ''}Its gravel, its barriers and the land under it come with it when you let go; what stands beside it stays where it is.` }) : null); if (!K || !(K.rules || K.town || K.prop)) return null; const row = el('div', { class: 'cluster' });
    row.append(el('button', { class: 'tb', id: 'rollSeed', type: 'button', title: 'Another of the same kind: the rules draw again', onclick: () => { store.apply([{ op: 'set', id: e.id, path: 'p.seed', value: 1 + Math.floor(Math.random() * 9998) }], { label: `Roll ${e.name}`, merge: `roll:${e.id}` }); } }, el('span', { data: { icon: 'dice' } }), 'Roll'));
    row.append(el('button', { class: 'tb', id: 'takeApart', type: 'button', title: K.town ? 'Into its houses, each a thing of its own' : e.p.only || K.prop ? 'Into its posts and boards, each a thing of its own' : 'Into its pieces: the roof, the front, the floor', onclick: () => act(() => { const r = takeApart(store.doc, e.id, KIT); store.apply(r.ops, { label: 'Take apart ' + e.name }); toast(`${r.things} ${r.what}`, { undo: true, icon: 'collapse' }); }) }, el('span', { data: { icon: 'collapse' } }), 'Take apart'));
    mountIcons(row); return el('fieldset', { id: 'builtSet' }, el('legend', { class: 'cap', text: 'Built by rules' }), el('p', { class: 'hint', text: `${K.about} ${K.town ? 'Drag the places of its line on the ground; the small dots between them add another.' : K.prop ? '' : 'Drag its corners on the ground to make it wider or deeper.'}`.trim() }), row);
  };

  // ------------------------------------------------------------------------------------------------ dots on the ground
  let shown = '', list = [], held = null;
  const cornersOf = (e) => { const K = KIT[e.kind]; if (!K?.rules || !K.params.width || !K.params.depth || e.p.only || e.locked) return null; let foot; try { foot = K.foot(e.p); } catch { return null; } const w = (foot[0] - 0.6) / 2, d = (foot[1] - 0.6) / 2, a = e.rot[1] * RAD, c = Math.cos(a), s = Math.sin(a); return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => ({ i, j, at: [e.pos[0] + c * i * w + s * j * d, e.pos[1], e.pos[2] - s * i * w + c * j * d] })); };
  const lineOf = (e) => { const a = e.rot[1] * RAD, c = Math.cos(a), s = Math.sin(a), out = [], P = e.p.line, to = (x, z) => { const X = e.pos[0] + c * x + s * z, Z = e.pos[2] - s * x + c * z; return [X, scene.heightAt(X, Z), Z]; }; P.forEach((p, n) => { out.push({ n, at: to(...p) }); const round = e.kind === 'race:course', b = P[n + 1] || (round ? P[0] : null); if (b && P.length < (round ? 48 : 24)) out.push({ n, mid: true, at: to((p[0] + b[0]) / 2, (p[1] + b[1]) / 2) }); }); return out; };
  // which dots there are now: made anew only when their number changes, moved every frame
  function place() {
    const e = scene.mode === 'edit' && !B.drawing && scene.selected ? store.get(scene.selected) : null; let now = [], key = '';
    if (B.drawing) { now = B.drawing.line.map(([x, z]) => ({ at: [x, scene.heightAt(x, z), z] })); key = 'd' + now.length; } else if (e && !e.locked && (KIT[e.kind]?.town || KIT[e.kind]?.lined)) { now = lineOf(e); key = 't' + e.id + now.length; } else if (e) { now = cornersOf(e) || []; key = now.length ? 'h' + e.id : ''; }
    list = now; if (key === shown) return; shown = key; dots.replaceChildren(svg, ...now.map((q, i) => { const b = el('button', { type: 'button', class: q.mid ? 'mid' : '', 'aria-label': B.drawing ? `Place ${i + 1}` : q.n != null ? (q.mid ? 'Add a place here' : `Place ${q.n + 1} of the line`) : 'Corner', title: q.mid ? 'Drag to add a place' : 'Drag along the ground' }); b.addEventListener('pointerdown', (ev) => grab(ev, i)); b.addEventListener('pointermove', move); b.addEventListener('pointerup', drop); b.addEventListener('pointercancel', drop); return b; }));
  }
  let serial = 0;
  function grab(ev, i) { if (B.drawing) { held = { i, draw: true }; } else { const e = store.get(scene.selected), q = list[i]; if (!e || !q) return; held = { id: e.id, q, key: `corner:${e.id}:${++serial}`, of: JSON.stringify(e.p.line) }; if (q.mid) { const a = e.p.line, b = a[q.n + 1] || a[0], at = b.map((v, k) => r2((a[q.n][k] + v) / 2)), line = [...a.slice(0, q.n + 1), at, ...a.slice(q.n + 1)]; store.apply([{ op: 'set', id: e.id, path: 'p.line', value: line }], { label: 'Bend ' + e.name, merge: held.key }); held.n = q.n + 1; } else held.n = q.n; } ev.target.setPointerCapture(ev.pointerId); ev.preventDefault(); ev.stopPropagation(); }
  function move(ev) {
    if (!held) return; const box = E.canvas.getBoundingClientRect(), p = onGround(ev.clientX - box.left, ev.clientY - box.top); if (!p) return; if (held.draw) { B.drawing.line[held.i] = [r2(p[0]), r2(p[2])]; return; }
    const e = store.get(held.id); if (!e) return; const a = e.rot[1] * RAD, c = Math.cos(a), s = Math.sin(a), dx = p[0] - e.pos[0], dz = p[2] - e.pos[2];
    if (held.n != null) { const x = r2(c * dx - s * dz), z = r2(s * dx + c * dz), was = e.p.line[held.n]; if (Math.hypot(x - was[0], z - was[1]) < 0.25) return; const line = e.p.line.map((q, i) => (i === held.n ? [x, z, ...q.slice(2)] : q)); store.apply([{ op: 'set', id: e.id, path: 'p.line', value: line }], { label: 'Bend ' + e.name, merge: held.key }); return; }
    // a corner: the one across from it stays where it is
    const { i, j } = held.q, F = KIT[e.kind].params, foot = KIT[e.kind].foot(e.p), w0 = foot[0] - 0.6, d0 = foot[1] - 0.6; held.far ||= [e.pos[0] - (c * i * w0 + s * j * d0) / 2, e.pos[2] - (-s * i * w0 + c * j * d0) / 2]; const fx = p[0] - held.far[0], fz = p[2] - held.far[1], snap = (v, f) => clamp(f.min + Math.round((v - f.min) / f.step) * f.step, f.min, f.max), w = r3(snap(Math.max(0, (c * fx - s * fz) * i), F.width)), d = r3(snap(Math.max(0, (s * fx + c * fz) * j), F.depth)); if (w === held.w && d === held.d) return; held.w = w; held.d = d;
    const g = KIT[e.kind].foot({ ...e.p, width: w, depth: d }), w1 = g[0] - 0.6, d1 = g[1] - 0.6, x = held.far[0] + (c * i * w1 + s * j * d1) / 2, z = held.far[1] + (-s * i * w1 + c * j * d1) / 2, y = e.pos[1] + scene.heightAt(x, z) - scene.heightAt(e.pos[0], e.pos[2]); store.apply([{ op: 'set', id: e.id, path: 'p.width', value: w }, { op: 'set', id: e.id, path: 'p.depth', value: d }, { op: 'set', id: e.id, path: 'pos', value: [r3(x), r3(y), r3(z)] }], { label: 'Resize ' + e.name, merge: held.key });
  }
  function drop() { if (!held) return; { const e = store.get(held.id); if (e?.kind === 'race:course' && JSON.stringify(e.p.line) !== held.of) act(() => store.apply(lineOps(store.doc, e.id, e.p.line, { land: true, of: held.of }), { label: 'Bend ' + e.name, merge: held.key })); } held = null; store.mark(); ctx.refresh(); }
  E.onDraw(() => {
    place(); if (!list.length) { if (path.getAttribute('d')) path.setAttribute('d', ''); return; } const kids = dots.children; for (let i = 0; i < list.length; i++) { const b = kids[i + 1], p = E.project(list[i].at); if (!b) continue; b.style.display = p ? '' : 'none'; if (p) b.style.transform = `translate(${p[0].toFixed(1)}px, ${p[1].toFixed(1)}px)`; }
    // the line as the street will take it
    let d = ''; if (B.drawing?.line.length > 1) for (const q of smooth(B.drawing.line, 1.5)) { const p = E.project([q.x, scene.heightAt(q.x, q.z) + 0.05, q.z]); if (p) d += (d ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1); } if (path.getAttribute('d') !== d) path.setAttribute('d', d);
  });
  return B;
}

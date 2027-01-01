// The modeler: one model of the world, opened on the bench and changed shape by shape.
// A model is a document (engine/model/): simple shapes that add to it, cut from it, keep only the overlap, or paint it. Here the
// document is shown as a list, each shape has an inspector, a tap on the model picks the shape that made that surface, a drag moves
// it, and three arrows move it along one axis at a time. Every change is one command on the world's own store (the model is set
// whole, at models.<id>), so the studio's undo takes it back, and Claude changes models through the very same door.
//
//   const modeler = createModeler({ E, store, scene, cat, el, $, field, toast, addKind, refresh, onMode });
//   modeler.create(doc?)   modeler.enter(id)   modeler.exit()   modeler.open   modeler.sel
import { createModelStore, buildModel, buildModelAsync, pickShape, catalog as modelCatalog, newModel, clone } from '../engine/model/index.js';
import { fromBuilt } from '../engine/render/geometry.js';
import { TSL } from '../engine/render/lib.js';
import { MB } from '../engine/mesh.js';
import { built, MODEL } from '../engine/models.js';
import { mountIcons } from './ui/icons.js';

const RAD = Math.PI / 180;
const OPS = [['add', 'Add', 'Joins what is there', 'boolean-add'], ['cut', 'Cut', 'Carves it away', 'boolean-cut'], ['keep', 'Overlap', 'Keeps only what is inside it', 'boolean-overlap'], ['paint', 'Paint', 'Recolours the surface inside it', 'paint']];
const OP_ICON = { add: 'boolean-add', cut: 'boolean-cut', keep: 'boolean-overlap', paint: 'paint' };
// names short enough for the inspector's column; the longer one is the row's tooltip
const SHORT = { detail: 'Detail', crease: 'Crease angle', collider: 'Collider', density: 'Density', mass: 'Mass', friction: 'Friction', restitution: 'Bounce', shell: 'Hollow wall', inflate: 'Inflate', taper: 'Taper', twist: 'Twist', bend: 'Bend', bendAxis: 'Bend towards',
  'repeat.count': 'Row copies', 'repeat.axis': 'Row along', 'repeat.spacing': 'Row spacing', 'repeat.center': 'Row centred', 'radial.count': 'Ring copies', 'radial.axis': 'Ring about', 'radial.angle': 'Ring spans', bone: 'Follows bone', rigid: 'Rigid on bone' };
const GHOST = { cut: [1.0, 0.553, 0.478], keep: [0.435, 0.878, 0.961], paint: [0.79, 0.655, 1.0], add: [0.94, 0.91, 0.84] };
const CSS = `
#bench { position: fixed; z-index: var(--z-overlay); left: 8px; right: 8px; top: calc(var(--bar-h) + var(--space-8)); width: fit-content; margin-inline: auto; display: none; gap: var(--space-4); }
body.modeling #bench { display: flex; }
#bench > * { flex: none; }
@media (min-width: 900px) { #bench { left: calc(var(--rail-w, 0px) + var(--size-side) + 8px); right: calc(var(--size-side) + 8px); } }      /* on a wide screen the bar keeps to the view, between the two columns */
body.modeling :is(#bPlay, #aGround, #hudLookBox) { display: none !important; }
body.modeling #bMenu { visibility: hidden; }
#bench > #benchName { width: 10.5em; min-width: 3em; flex: 0 1 auto; height: var(--size-control); border-color: transparent; background: none; font: var(--type-body-strong); font-size: var(--fs-field, var(--fs-3)); }
#benchName:hover { border-color: var(--line-2); background: var(--well); }
#benchInfo { padding: 0 var(--space-6); color: var(--text-2); font: var(--type-data-small); white-space: nowrap; }
#benchDone { min-height: var(--size-control); }
body.modeling #shelf { --tile-min: 58px; }
#shelf > .wide { grid-column: 1 / -1; }
#insp .ops { display: grid; } #insp .ops > button { --icon: var(--size-icon-small); }
#insp textarea.pts { width: 100%; min-height: 4.6em; font: var(--type-data-small); line-height: 1.45; }
#insp .section > .section-body { padding-top: var(--space-4); }
.tree > li.shape > .row > .op { margin-right: calc(var(--space-2) * -1); }
@media (max-width: 1179.98px) { #benchInfo { display: none; } }
@media (max-width: 1039.98px) { #bench > #benchName { width: 7.5em; } #bench > .tool > .lbl { display: none; } }
`;

export function createModeler(ctx) {
  const { E, store, scene, cat, el, $, field, toast } = ctx, { THREE, stage, overlay, mats } = E.three, C = modelCatalog();
  const M = { open: false, id: null, sel: null, stats: null, problems: [], bounds: null };
  let ms = null, mesh = null, parts = [], ghost = null, ids = [], timer = 0, abort = null, was = null, mine = false, n = 0, drag = null;
  document.head.append(el('style', { text: CSS }));

  // ---------------------------------------------------------------------------------------------- the bar over the bench
  const nameIn = el('input', { id: 'benchName', class: 'input', 'aria-label': 'Model name', maxlength: 80, spellcheck: 'false' }), info = el('small', { id: 'benchInfo' });
  const bar = el('div', { id: 'bench', class: 'toolbar glass', role: 'toolbar', 'aria-label': 'The model on the bench' },
    el('button', { class: 'tool', id: 'benchBack', type: 'button', title: 'Back to the world', onclick: () => M.exit() }, el('span', { data: { icon: 'back' } }), el('span', { class: 'lbl', text: 'World' })),
    el('span', { class: 'toolbar-sep' }), nameIn, info, el('span', { class: 'toolbar-sep' }),
    el('button', { class: 'tool', id: 'benchFrame', type: 'button', title: 'See all of it (F)', 'aria-label': 'See all of it', onclick: () => frame() }, el('span', { data: { icon: 'focus' } })),
    el('button', { class: 'tb btn--primary', id: 'benchDone', type: 'button', text: 'Done', title: 'Back to the world with the model as it is', onclick: () => M.exit() }));
  mountIcons(bar); E.canvas.after(bar);
  nameIn.addEventListener('change', () => act(null, 'Rename the model', null, () => { ms.doc.name = nameIn.value.trim().slice(0, 80) || 'Untitled model'; nameIn.value = ms.doc.name; }));

  // ---------------------------------------------------------------------------------------------- the model on the bench
  const shapeOf = (id) => ms?.doc.shapes.find((s) => s.id === id);
  const scale3 = (s) => (Array.isArray(s) ? s : [s ?? 1, s ?? 1, s ?? 1]).map((v) => Math.max(1e-4, Math.abs(v)));
  const quatOf = (r) => new THREE.Quaternion().setFromEuler(new THREE.Euler((r?.[0] || 0) * RAD, (r?.[1] || 0) * RAD, (r?.[2] || 0) * RAD, 'YXZ'));      // the house order: roll, then pitch, then yaw
  const localM = (p) => new THREE.Matrix4().compose(new THREE.Vector3(p.pos[0], p.pos[1], p.pos[2]), quatOf(p.rot), new THREE.Vector3(...scale3(p.scale)));
  // the frame a shape's position is measured in (its groups', composed), where that puts it in the model, and its three axes there
  function parentM(s) { const m = new THREE.Matrix4(), chain = []; for (let p = shapeOf(s.parent), g = 0; p && p.kind === 'group' && g < 16; p = shapeOf(p.parent), g++) chain.unshift(p); for (const p of chain) m.multiply(localM(p)); return m; }
  function frameOf(s) { const m = parentM(s), o = new THREE.Vector3(s.pos[0], s.pos[1], s.pos[2]).applyMatrix4(m), ax = [0, 1, 2].map((i) => { const v = new THREE.Vector3().setFromMatrixColumn(m, i), len = v.length() || 1; return { dir: v.multiplyScalar(1 / len), len }; }); return { m, o, ax }; }

  // a shape that takes away, keeps or paints leaves nothing of itself to see: it is drawn as a ghost while it is selected
  const { uniform, float, pow, dot, clamp: tclamp, normalize, normalView, positionView } = TSL;
  const ghostMat = (() => {
    const m = new THREE.MeshBasicNodeMaterial(), t = uniform(new THREE.Vector4(1, 1, 1, 0.5)).onObjectUpdate(({ object }, self) => { if (object.userData.tint) self.value.copy(object.userData.tint); });
    const rim = pow(float(1).sub(tclamp(dot(normalView, normalize(positionView.negate())), 0, 1)), 1.5);
    m.colorNode = t.rgb; m.opacityNode = t.a.mul(rim.mul(0.8).add(0.2)); m.transparent = true; m.depthTest = false; m.depthWrite = false; m.toneMapped = false; m.fog = false; m.name = 'ghost'; return m;
  })();
  const lin = (c) => c.map((v) => Math.pow(v, 2.2));
  function showGhost() {
    if (ghost) { overlay.remove(ghost); ghost.geometry.dispose(); ghost = null; }
    const s = M.open && shapeOf(M.sel); if (!s || (s.op === 'add' && !s.hidden)) return;
    try {
      const d = clone(ms.doc), t = d.shapes.find((x) => x.id === s.id); t.hidden = false; for (const c of d.shapes) if (c.parent === s.id) c.hidden = false;
      const b = buildModel(d, { only: s.id, detail: 'draft', collider: false }); if (!b.mesh.index.length) return;
      ghost = new THREE.Mesh(fromBuilt(b.mesh), ghostMat); ghost.userData.tint = new THREE.Vector4(...lin(GHOST[s.op] || GHOST.add), 0.62); ghost.matrixAutoUpdate = false; ghost.matrix.copy(parentM(s)); ghost.frustumCulled = false; overlay.add(ghost);
    } catch { /* a shape that cannot be built alone has no ghost */ }
  }
  const mark = () => { if (mesh) mesh.userData.pick = M.sel && shapeOf(M.sel)?.kind !== 'group' ? ids.indexOf(M.sel) : -1; showGhost(); };
  // shapes made of a surface of the library, or of a material of the world, are drawn as parts of their own beside the rest (render/wear.js)
  const undress = () => { for (const m of parts) { stage.remove(m); E.surfaces.leave(m); m.geometry.dispose(); } parts = []; };
  function show(b) {
    const g = fromBuilt(b.mesh); undress();
    if (!mesh) { mesh = new THREE.Mesh(g, mats.sculpt); mesh.castShadow = mesh.receiveShadow = true; stage.add(mesh); } else { mesh.geometry.dispose(); mesh.geometry = g; }
    parts = E.surfaces.dressModel(b, ms.doc, mesh) || []; if (parts.length) { if (mesh.geometry !== g) g.dispose(); stage.add(...parts); } else mesh.visible = true;
    ids = b.ids; M.bounds = b.bounds; M.stats = b.stats; M.problems = b.problems; if (mesh) mesh.userData.pick = M.sel && shapeOf(M.sel)?.kind !== 'group' ? ids.indexOf(M.sel) : -1;
  }
  // a quick rough build at once, so the hand sees what it did; the fine one follows when the hand rests
  function rebuild() {
    abort?.abort(); clearTimeout(timer);
    try { show(buildModel(ms.doc, { detail: 'draft', collider: false })); } catch (err) { toast(err); }
    showGhost(); status();
    timer = setTimeout(async () => {
      abort = new AbortController();
      try { const b = await buildModelAsync(ms.doc, { collider: false, signal: abort.signal }); if (!M.open) return; show(b); status(); if (!M.sel && !$('insp').contains(document.activeElement)) renderShape(); } catch (err) { if (err?.name !== 'AbortError') console.error(err); }
    }, 320);
  }
  const status = () => { const s = M.stats; info.textContent = s && ms ? `${ms.doc.shapes.length} shape${ms.doc.shapes.length === 1 ? '' : 's'} \u00b7 ${s.triangles.toLocaleString('en-US')} triangles` : ''; };
  // how much of the view is hidden: from the top by the bar and this toolbar, from the bottom by an open sheet (a phone). The model
  // is framed in what is left between them.
  const hidden = () => { const H = Math.max(1, E.canvas.clientHeight), top = Math.min(0.3, (bar.getBoundingClientRect().bottom + 6) / H); if (matchMedia('(min-width: 900px)').matches) return [top, 0]; const p = document.querySelector('.panel.open'); return [top, p ? Math.max(0, Math.min(0.62, (H - p.getBoundingClientRect().top) / H)) : 0.09]; };
  function frame() {
    const b = M.bounds; if (!b) return; const r = Math.max(0.02, Math.hypot(...b.size) / 2), [top, bottom] = hidden(), th = Math.tan(E.cam.fov / 2), asp = E.canvas.clientWidth / Math.max(1, E.canvas.clientHeight);
    const dist = Math.max(0.06, r / (th * Math.min(1 - top - bottom, asp)) * 1.12);
    Object.assign(E.cam, { tx: b.center[0], ty: b.center[1] + (top - bottom) * dist * th / Math.max(0.35, Math.cos(E.cam.pitch)), tz: b.center[2], dist });
  }
  // moves snap to a step that suits the size of the model: a millimetre on a mug, ten centimetres on a house
  const snapStep = () => { const size = M.bounds ? Math.max(...M.bounds.size) : 1; return Math.min(0.1, Math.max(0.001, Math.pow(10, Math.floor(Math.log10(Math.max(1e-4, size) / 50))))); };
  const snapTo = (v, q) => +(Math.round(v / q) * q).toFixed(4);

  // one change: to the working document (checked there), then to the world as one command, then to the picture
  function act(ops, label, merge, direct) {
    try {
      if (direct) direct(); else ms.apply(ops, { label });
      mine = true; try { store.apply([{ op: 'set', id: 'world', path: 'models.' + M.id, value: clone(ms.doc) }], { label, merge: merge ? `model:${M.id}:${merge}` : undefined }); } finally { mine = false; }
      rebuild(); return true;
    } catch (err) { toast(err); ms = createModelStore(clone(store.doc.models[M.id])); if (M.sel && !shapeOf(M.sel)) M.sel = null; rebuild(); render(); return false; }      // whatever was refused is put back as the world has it
  }
  const setter = (id, path, label) => (value, done) => { if (act([{ op: 'set', id, path, value }], label, `${id}:${path}`) && done) store.mark(); };

  // ---------------------------------------------------------------------------------------------- in and out
  M.enter = (id) => {
    const doc = store.doc.models[id]; if (!doc) { toast('That model is no longer in this world', { kind: 'warn' }); return; }
    if (M.open) M.exit(true);
    was = { cam: { ...E.cam }, fog: E.look.fog, dof: E.look.dof, hour: E.hour, near: E.nearMin };
    scene.select(null); scene.holdModels(true); scene.orbit = { min: 0.05, max: 80, low: -1.45, floor: -2 }; E.nearMin = 0.004;
    ms = createModelStore(clone(doc)); M.id = id; M.sel = null; M.open = true; nameIn.value = doc.name;
    E.bench(true); E.look.fog = 0; E.look.dof = 0; E.setHour(10.6, true); document.body.classList.add('modeling');
    rebuild(); Object.assign(E.cam, { yaw: 0.6, pitch: 0.42 }); frame(); render(); ctx.onMode?.();
  };
  M.exit = (quiet) => {
    if (!M.open) return; abort?.abort(); clearTimeout(timer); const id = M.id, kind = MODEL + id; drag = null;
    undress(); if (mesh) { stage.remove(mesh); mesh.geometry.dispose(); mesh = null; }
    M.open = false; M.id = null; M.sel = null; ms = null; showGhost(); for (const k in GZ) GZ[k].visible = false;
    E.bench(false); document.body.classList.remove('modeling'); scene.orbit = null; E.nearMin = was.near;
    Object.assign(E.cam, was.cam); E.look.fog = was.fog; E.look.dof = was.dof; E.setHour(was.hour, true); scene.holdModels(false);
    if (cat.kinds[kind]) cat.kinds[kind].thumb = null;                              // its picture is taken again when the shelf next shows it
    if (!quiet) { if (store.doc.models[id] && !store.list().some((e) => e.kind === kind)) ctx.addKind?.(kind); ctx.onMode?.(); }      // a model nobody has placed yet is set down where the view is
  };
  M.create = (from) => {
    let i = 1; while (store.doc.models['model-' + i]) i++; const id = 'model-' + i, doc = from ? clone(from) : newModel('Model ' + i);
    if (!doc.shapes.length) doc.shapes.push({ id: 's1', kind: 'box', name: 'Block', p: { size: [0.5, 0.5, 0.5], round: 0.02 }, pos: [0, 0.25, 0], color: '#c9b79a', finish: 'matte' });
    try { store.apply([{ op: 'set', id: 'world', path: 'models.' + id, value: doc }], { label: from ? `New model from ${doc.name}` : 'New model' }); } catch (err) { toast(err); return null; }
    M.enter(id); return id;
  };
  // the model and everything placed from it leave the world together, as one step that undo brings back
  M.destroy = () => {
    if (!M.open) return; const id = M.id, kind = MODEL + id, name = ms.doc.name, used = store.list().filter((e) => e.kind === kind);
    M.exit(true);
    try { store.apply([...used.map((e) => ({ op: 'remove', id: e.id })), { op: 'set', id: 'world', path: 'models.' + id, value: null }], { label: `Delete the model ${name}` }); toast(used.length ? `${name} and the ${used.length} placed from it are gone` : `${name} is gone`, { undo: true, icon: 'delete' }); }
    catch (err) { toast(err); }
    ctx.onMode?.();
  };
  // the world changed under the bench (undo, redo, Claude): take the model as the world now has it
  store.on((ch) => {
    if (!M.open || mine) return;
    if (!store.doc.models[M.id]) { M.exit(true); ctx.onMode?.(); return; }
    if (ch.all || ch.ops.some((o) => o.id === 'world' && o.path === 'models.' + M.id)) { ms = createModelStore(clone(store.doc.models[M.id])); if (M.sel && !shapeOf(M.sel)) M.sel = null; nameIn.value = ms.doc.name; rebuild(); render(); }
  });

  // ---------------------------------------------------------------------------------------------- shapes: add, pick, order, remove
  M.select = (id) => { M.sel = id && shapeOf(id) ? id : null; mark(); render(); };
  M.add = (kind) => {
    const b = M.bounds, has = ms.doc.shapes.length > 0, top = b && has ? b.max[1] : 0, size = b && has ? Math.max(...b.size) : 1, k = Math.min(1, Math.max(0.02, size * 0.4)), grp = shapeOf(M.sel);      // a new shape arrives at a size that suits the model it joins
    const p = {}; for (const [name, fld] of Object.entries(C.kinds[kind].params)) { if (fld.t === 'vec3') p[name] = fld.d.map((v) => +(v * k).toPrecision(3)); else if (fld.t === 'num' && fld.unit === 'm' && fld.d > 0) p[name] = +(fld.d * k).toPrecision(3); else if (fld.t === 'points') p[name] = fld.d.map((pt) => pt.map((v) => +(v * k).toPrecision(3))); }
    const fresh = kind === 'group' ? { kind, p, pos: [0, 0, 0] } : { kind, p, pos: [0, snapTo(top + 0.3 * k, snapStep()), 0], color: shapeOf(M.sel)?.color || ms.doc.shapes.at(-1)?.color || '#c9b79a', finish: shapeOf(M.sel)?.finish || 'matte' };
    if (grp?.kind === 'group' && kind !== 'group') { fresh.parent = grp.id; fresh.pos = [0, 0, 0]; }
    const before = new Set(ms.doc.shapes.map((s) => s.id));
    if (act([{ op: 'add', shape: fresh }], 'Add ' + C.kinds[kind].label.toLowerCase())) { M.sel = ms.doc.shapes.find((x) => !before.has(x.id))?.id || null; mark(); render(); store.mark(); }
  };
  M.remove = () => { const s = shapeOf(M.sel); if (!s) return; if (ms.doc.shapes.length < 2) { toast('A model needs at least one shape. Change this one, or delete the model.', { kind: 'warn', id: 'bench' }); return; } if (act([{ op: 'remove', id: s.id }], 'Delete ' + s.name)) { M.sel = null; mark(); render(); } };
  M.duplicate = () => {
    const s = shapeOf(M.sel); if (!s) return; if (s.kind === 'group') { toast('Duplicate the shapes inside a group one at a time.', { id: 'bench' }); return; }
    const d = clone(s), q = snapStep() * 5; delete d.id; d.name = s.name + ' copy'; d.pos = [snapTo(s.pos[0] + q, q / 5), s.pos[1], snapTo(s.pos[2] + q, q / 5)]; const before = new Set(ms.doc.shapes.map((x) => x.id));
    if (act([{ op: 'add', shape: d, index: ms.doc.shapes.indexOf(s) + 1 }], 'Duplicate ' + s.name)) { M.sel = ms.doc.shapes.find((x) => !before.has(x.id))?.id || null; mark(); render(); }
  };
  // shapes act in order: each works on what the ones before it made
  M.nudge = (by) => { const s = shapeOf(M.sel); if (!s) return; const i = ms.doc.shapes.indexOf(s), j = Math.max(0, Math.min(ms.doc.shapes.length - 1, i + by)); if (j !== i && act([{ op: 'order', id: s.id, index: j }], `Move ${s.name} ${by < 0 ? 'earlier' : 'later'}`)) render(); };

  // ---------------------------------------------------------------------------------------------- hands on the model
  // three arrows to move the selected shape along one axis of its own frame, a ball to turn it about its upright, one to size it
  const arrowMB = new MB(); arrowMB.cyl(0, 0, 0, 0.02, 0.02, 0.76, 8, [1, 1, 1]); arrowMB.cyl(0, 0.76, 0, 0.075, 0, 0.24, 12, [1, 1, 1]);
  const ballMB = new MB(); ballMB.ball(0, 0, 0, 1, 1, 1, [1, 1, 1], 0, 8, 14);
  const GZ = { x: E.overlayMesh(arrowMB.finish(), [1.0, 0.553, 0.478, 0.96], 3), y: E.overlayMesh(arrowMB.finish(), [0.561, 0.859, 0.541, 0.96], 3), z: E.overlayMesh(arrowMB.finish(), [0.498, 0.698, 1.0, 0.96], 3),
    turn: E.overlayMesh(ballMB.finish(), [0.435, 0.878, 0.961, 0.96], 4), size: E.overlayMesh(ballMB.finish(), [0.79, 0.655, 1.0, 0.96], 4) };
  const UP = new THREE.Vector3(0, 1, 0);
  function handles() {
    const s = M.open && shapeOf(M.sel); if (!s || s.locked || s.hidden) return null;
    const f = frameOf(s), cam = E.cam, L = cam.dist * Math.tan(cam.fov / 2) * Math.min(1, E.canvas.clientWidth / Math.max(1, E.canvas.clientHeight)) * 0.44, cy = Math.cos(cam.yaw), sy = Math.sin(cam.yaw), cp = Math.cos(cam.pitch), sp = Math.sin(cam.pitch), r = new THREE.Vector3(cy, 0, -sy), u = new THREE.Vector3(-sy * sp, cp, -cy * sp);
    const at = (v, k) => f.o.clone().addScaledVector(v, k);
    return { f, L, ball: L * 0.085, tip: { x: at(f.ax[0].dir, L * 0.9), y: at(f.ax[1].dir, L * 0.9), z: at(f.ax[2].dir, L * 0.9), turn: at(r, -L * 0.62).addScaledVector(u, L * 0.62), size: at(r, L * 0.62).addScaledVector(u, L * 0.62) } };
  }
  const handleAt = (x, y) => { const h = handles(); if (!h) return null; let best = null, bd = matchMedia('(pointer: coarse)').matches ? 36 : 26; for (const name of ['size', 'turn', 'x', 'y', 'z']) { const p = E.project(h.tip[name].toArray()); if (!p) continue; const d = Math.hypot(p[0] - x, p[1] - y); if (d < bd) { bd = d; best = name; } } return best && { name: best, h }; };
  E.onDraw(() => {
    const h = handles(); for (const k in GZ) GZ[k].visible = false; if (!h) return;
    ['x', 'y', 'z'].forEach((name, i) => { const m = GZ[name]; m.visible = true; m.position.copy(h.f.o); m.quaternion.setFromUnitVectors(UP, h.f.ax[i].dir); m.scale.setScalar(h.L); });
    for (const name of ['turn', 'size']) { const m = GZ[name]; m.visible = true; m.position.copy(h.tip[name]); m.scale.setScalar(h.ball); }
  });
  // where along a line (through o, along the unit vector a) a point on screen lies nearest
  const alongAxis = (x, y, o, a) => { const r = E.rayAt(x, y), d = new THREE.Vector3(...r.dir), w = o.clone().sub(new THREE.Vector3(...r.origin)), b = a.dot(d), den = 1 - b * b; return den < 1e-5 ? null : (b * d.dot(w) - a.dot(w)) / den; };
  // a move made in the model's space, said in the frame the shape's position is kept in
  const intoParent = (m, v) => { const inv = m.clone().invert(), o = new THREE.Vector3(0, 0, 0).applyMatrix4(inv), p = new THREE.Vector3(v[0], v[1], v[2]).applyMatrix4(inv).sub(o); return [p.x, p.y, p.z]; };
  const onViewPlane = (x, y, through) => { const r = E.rayAt(x, y), c = E.rayAt(E.canvas.clientWidth / 2, E.canvas.clientHeight / 2).dir, k = r.dir[0] * c[0] + r.dir[1] * c[1] + r.dir[2] * c[2]; if (Math.abs(k) < 1e-5) return null; const t = ((through[0] - r.origin[0]) * c[0] + (through[1] - r.origin[1]) * c[1] + (through[2] - r.origin[2]) * c[2]) / k; return t > 0 ? [r.origin[0] + r.dir[0] * t, r.origin[1] + r.dir[1] * t, r.origin[2] + r.dir[2] * t] : null; };
  const under = (x, y) => { const r = E.rayAt(x, y); try { return pickShape(ms.doc, r.origin, r.dir, 400); } catch { return null; } };
  M.tap = (x, y) => { if (handleAt(x, y)) return; const hit = under(x, y); M.select(hit?.id || null); };
  M.down = (x, y) => {
    const s = shapeOf(M.sel); if (!s || s.locked) return false;
    const g = handleAt(x, y), key = 'drag' + (++n), q = snapStep();
    if (g && 'xyz'.includes(g.name)) { const i = 'xyz'.indexOf(g.name), a = g.h.f.ax[i], t0 = alongAxis(x, y, g.h.f.o, a.dir); if (t0 == null) return false; drag = { type: 'axis', id: s.id, i, o: g.h.f.o.clone(), a, t0, pos0: s.pos.slice(), key, q }; return true; }
    if (g && g.name === 'turn') { drag = { type: 'turn', id: s.id, x0: x, rot0: (s.rot || [0, 0, 0]).slice(), key }; return true; }
    if (g && g.name === 'size') { const c = E.project(g.h.f.o.toArray()); if (!c) return false; drag = { type: 'size', id: s.id, c, d0: Math.max(14, Math.hypot(x - c[0], y - c[1])), scale0: clone(s.scale ?? 1), key }; return true; }
    const hit = under(x, y); if (!hit || hit.id !== s.id) return false;
    const p0 = onViewPlane(x, y, hit.point); if (!p0) return false; drag = { type: 'free', id: s.id, p0, pos0: s.pos.slice(), through: hit.point, m: parentM(s), key, q }; return true;
  };
  M.move = (x, y) => {
    const d = drag, s = d && shapeOf(d.id); if (!s) return;
    if (d.type === 'axis') { const t = alongAxis(x, y, d.o, d.a.dir); if (t == null) return; const pos = d.pos0.slice(); pos[d.i] = snapTo(d.pos0[d.i] + (t - d.t0) / d.a.len, d.q); act([{ op: 'set', id: s.id, path: 'pos', value: pos }], 'Move ' + s.name, d.key); renderPlace(s); }
    else if (d.type === 'free') { const p = onViewPlane(x, y, d.through); if (!p) return; const v = intoParent(d.m, [p[0] - d.p0[0], p[1] - d.p0[1], p[2] - d.p0[2]]); act([{ op: 'set', id: s.id, path: 'pos', value: [0, 1, 2].map((i) => snapTo(d.pos0[i] + v[i], d.q)) }], 'Move ' + s.name, d.key); renderPlace(s); }
    else if (d.type === 'turn') { const rot = d.rot0.slice(); rot[1] = Math.round(d.rot0[1] + (x - d.x0) * 0.6); act([{ op: 'set', id: s.id, path: 'rot', value: rot }], 'Turn ' + s.name, d.key); }
    else if (d.type === 'size') { const k = Math.max(0.05, Math.hypot(x - d.c[0], y - d.c[1]) / d.d0), fit = (v) => Math.min(100, Math.max(0.01, +(v * k).toFixed(3))); act([{ op: 'set', id: s.id, path: 'scale', value: Array.isArray(d.scale0) ? d.scale0.map(fit) : fit(d.scale0) }], 'Size ' + s.name, d.key); }
  };
  M.up = () => { if (drag) { drag = null; store.mark(); render(); } };
  M.key = (name) => { if (name === 'delete') M.remove(); else if (name === 'focus') frame(); else if (name === 'menu') M.select(null); else if (name === 'copy') M.duplicate(); };

  // ---------------------------------------------------------------------------------------------- panels
  const depth = (s) => { let d = 0; for (let p = shapeOf(s.parent), g = 0; p && g < 16; p = shapeOf(p.parent), g++) d++; return d; };
  const opBadge = (s) => el('span', { class: 'op', data: { op: s.kind === 'group' ? 'group' : s.op === 'keep' ? 'overlap' : s.op }, title: s.kind === 'group' ? 'A group' : OPS.find((o) => o[0] === s.op)?.[2] }, el('span', { data: { icon: s.kind === 'group' ? 'group' : OP_ICON[s.op] || 'boolean-add' } }));
  function renderShapes() {
    const list = [], walk = (parent) => { for (const s of ms.doc.shapes) if ((s.parent || null) === parent) { list.push(s); if (s.kind === 'group') walk(s.id); } }; walk(null);
    for (const s of ms.doc.shapes) if (!list.includes(s)) list.push(s);
    const find = ($('find')?.value || '').trim().toLowerCase(), shown = find ? list.filter((s) => `${s.name} ${C.kinds[s.kind].label} ${s.op}`.toLowerCase().includes(find)) : list;
    $('count').textContent = `${ms.doc.shapes.length} shape${ms.doc.shapes.length === 1 ? '' : 's'}`;
    $('tree').replaceChildren(...shown.map((s) => el('li', { class: `shape ${s.kind === 'group' ? 'group' : s.op}${s.id === M.sel ? ' sel' : ''}${s.hidden ? ' off' : ''}${s.locked ? ' locked' : ''}`, data: { id: s.id }, style: `--depth:${depth(s)}` },
      el('button', { class: 'row', type: 'button', onclick: () => M.select(s.id), ondblclick: () => frame() }, opBadge(s), el('b', { text: s.name }), el('small', { text: C.kinds[s.kind].label })),
      el('button', { class: 'eye', type: 'button', title: s.hidden ? 'Show' : 'Hide', text: s.hidden ? 'off' : 'on', onclick: () => { if (act([{ op: 'set', id: s.id, path: 'hidden', value: !s.hidden }], (s.hidden ? 'Show ' : 'Hide ') + s.name)) render(); } }))));
    mountIcons($('tree')); $('tree').querySelector('.sel')?.scrollIntoView({ block: 'nearest' });
  }
  function renderPalette() {
    $('shelfTabs').replaceChildren(el('button', { type: 'button', text: 'Shapes', role: 'tab', 'aria-pressed': true }));
    $('shelf').replaceChildren(...Object.entries(C.kinds).map(([kind, k]) => el('button', { type: 'button', title: k.about || k.label, data: { shape: kind }, onclick: () => M.add(kind) }, el('div', { class: 'tile-pic tile-pic--dark' }, el('span', { data: { icon: kind } })), el('span', { text: k.label }))));
    mountIcons($('shelf'));
  }
  let placeRow = null;
  const renderPlace = (s) => { if (!placeRow || !placeRow.isConnected || placeRow.contains(document.activeElement)) return; placeRow.querySelectorAll('input').forEach((inp, i) => { inp.value = String(+s.pos[i].toFixed(4)); }); };
  const hexField = (label, value, set) => { const id = 'mh' + (++n), c = el('input', { type: 'color', id, value }); c.addEventListener('input', () => set(c.value, false)); c.addEventListener('change', () => set(c.value, true)); return el('div', { class: 'f' }, el('label', { for: id, text: label }), c); };
  const listField = (label, value, set) => { const t = el('textarea', { class: 'textarea pts', 'aria-label': label, spellcheck: 'false' }); t.value = JSON.stringify(value); t.addEventListener('change', () => { try { set(JSON.parse(t.value), true); } catch { toast('Write it like [[0.2, 0], [0.3, 0.25]]', { kind: 'bad', title: 'That is not a list of numbers', id: 'bench' }); } }); return el('div', { class: 'f field--stack', style: 'grid-template-columns: minmax(0, 1fr)' }, el('label', { text: label }), t); };
  function any(label, fld, value, set, long) {
    let row;
    if (fld.unit === 'm' && (fld.t === 'num' || fld.t === 'vec3')) fld = { ...fld, max: fld.t === 'num' ? undefined : fld.max, step: snapStep() };      // no slider for a length (a track twenty metres long is no use on a mug); it steps by what suits the model's size
    if (fld.t === 'hex') row = hexField(label, value || fld.d, set);
    else if (fld.t === 'points' || fld.t === 'nums') row = listField(label + (fld.unit ? ` (${fld.unit})` : ''), value ?? fld.d, set);
    else if (fld.t === 'scale') row = field(label, { t: 'vec3', step: fld.step, min: fld.min, max: fld.max }, Array.isArray(value) ? value : [value ?? 1, value ?? 1, value ?? 1], (v, done) => set(v[0] === v[1] && v[1] === v[2] ? v[0] : v, done));
    else if (fld.t === 'pick' && fld.options.includes(null)) row = field(label, { t: 'pick', options: fld.options.map((o) => o ?? 'none') }, value ?? 'none', (v, done) => set(v === 'none' ? null : v, done));
    else if (fld.t === 'text' && fld.options) row = field(label, { t: 'pick', options: ['none', ...fld.options] }, value || 'none', (v, done) => set(v === 'none' ? '' : v, done));
    else row = field(label, fld, value ?? fld.d, set);
    if (long && row.firstChild) row.firstChild.title = long;
    return row;
  }
  const section = (title, open, ...rows) => { const d = el('details', { class: 'section' }, el('summary', { text: title }), el('div', { class: 'section-body' }, ...rows)); d.open = !!open; return d; };
  function renderModel() {
    const st = ms.doc.settings, S = (k) => (value, done) => { if (act(null, `Change the model\u2019s ${SHORT[k].toLowerCase()}`, 'set:' + k, () => { ms.doc.settings[k] = value; }) && done) store.mark(); };
    const text = el('textarea', { class: 'textarea pts', 'aria-label': 'The model as text', spellcheck: 'false' }); text.value = JSON.stringify(ms.doc);
    const copyText = async () => { text.value = JSON.stringify(ms.doc); try { await navigator.clipboard.writeText(text.value); toast('The model is on the clipboard as text', { kind: 'good', icon: 'copy' }); } catch { text.select(); toast('The clipboard refused. Copy the selected text by hand.', { kind: 'warn', icon: 'copy' }); } };
    const loadText = () => { let d; try { d = JSON.parse(text.value); } catch { toast('It could not be read. Copy a model as text and load that.', { kind: 'bad', title: 'That text is not a model', id: 'load' }); return; } try { store.apply([{ op: 'set', id: 'world', path: 'models.' + M.id, value: d }], { label: 'Load the model from text' }); toast('Loaded', { kind: 'good', id: 'load' }); } catch (err) { toast(err); } };
    const used = store.list().filter((e) => e.kind === MODEL + M.id).length;
    $('insp').replaceChildren(
      el('p', { class: 'none', text: 'No shape is selected, so this is the model itself. Tap a shape on the model or in the list, or add one from the shapes below the list.' }),
      el('fieldset', {}, el('legend', { class: 'cap', text: 'Model' }), ...Object.entries(C.settings).map(([k, fld]) => any(SHORT[k] || k, fld, st[k], S(k), fld.label))),
      el('fieldset', {}, el('legend', { class: 'cap', text: 'As built' }), el('dl', { class: 'facts' }, ...[['Size', M.bounds ? M.bounds.size.map((v) => +v.toFixed(3)).join(' \u00d7 ') + ' m' : ''], ['Mesh', M.stats ? M.stats.triangles.toLocaleString('en-US') + ' triangles' : ''], ['Placed', used ? `${used} in this world` : 'not yet']].flatMap(([a, b]) => [el('dt', { text: a }), el('dd', { text: b })])),
        ...M.problems.slice(0, 4).map((p) => el('p', { class: 'hint', text: p.message }))),
      section('As text', false, el('p', { class: 'hint', text: 'A model is a short document. Copy it to keep it or to use it in another world; paste one here and load it.' }), text, el('div', { class: 'cluster' }, el('button', { class: 'tb', type: 'button', text: 'Copy', onclick: copyText }), el('button', { class: 'tb', type: 'button', text: 'Load this text', onclick: loadText }))),
      el('div', { class: 'cluster' }, el('button', { class: 'tb btn--danger', type: 'button', id: 'modelDelete', text: 'Delete this model', title: used ? `Also removes the ${used} placed from it` : 'Removes it from this world', onclick: () => M.destroy() })));
  }
  // a shape's finish: one of the plain ones, or what a surface of the library or a material of the world is
  const finishRow = (s, F) => { const row = F('finish', C.fields.finish, s.finish), sel = row.querySelector('select'); if (sel && ctx.madeOf) { sel.replaceChildren(...ctx.madeOf(s.finish, C.fields.finish.options)); sel.value = s.finish; } return row; };
  function renderShape() {
    const box = $('insp'), s = shapeOf(M.sel);
    if (!s) return renderModel();
    const k = C.kinds[s.kind], isGroup = s.kind === 'group';
    const F = (path, fld, value, label = fld.label || path, long) => any(label, fld, value, setter(s.id, path, `Change the ${String(label).toLowerCase()} of ${s.name}`), long);
    const pos = F('pos', C.fields.pos, s.pos); placeRow = pos;
    const place = el('fieldset', {}, el('legend', { class: 'cap', text: 'Place' }), F('name', C.fields.name, s.name), pos, F('rot', C.fields.rot, s.rot), F('scale', C.fields.scale, s.scale), F('locked', { t: 'bool', d: false }, !!s.locked, 'Locked'));
    const own = Object.keys(k.params).length ? el('fieldset', {}, el('legend', { class: 'cap', text: k.label }), el('p', { class: 'hint', text: k.about || '' }), ...Object.entries(k.params).map(([name, fld]) => F('p.' + name, fld, s.p[name]))) : el('fieldset', {}, el('legend', { class: 'cap', text: k.label }), el('p', { class: 'hint', text: k.about || '' }));
    const seg = el('div', { class: 'seg ops', role: 'group', 'aria-label': 'How it joins the model' }, ...OPS.map(([v, t, tip, ic]) => el('button', { type: 'button', title: tip, 'aria-pressed': s.op === v, data: { op: v }, onclick: () => { if (s.op !== v && act([{ op: 'set', id: s.id, path: 'op', value: v }], `Make ${s.name} ${t.toLowerCase()}`)) { mark(); render(); } } }, el('span', { data: { icon: ic } }), t)));
    const joins = el('fieldset', {}, el('legend', { class: 'cap', text: 'How it joins' }), seg, F('blend', C.fields.blend, s.blend, 'Blend', 'How far the join is rounded'), F('mirror', C.fields.mirror, s.mirror, 'Mirror', 'Also makes its mirror image across the middle of the model'));
    const surface = isGroup && s.op !== 'paint' ? null : el('fieldset', {}, el('legend', { class: 'cap', text: 'Surface' }), F('color', C.fields.color, s.color), finishRow(s, F), F('glow', { ...C.fields.glow, opt: false }, s.glow ?? 0));
    const groups = ms.doc.shapes.filter((g) => g.kind === 'group' && g.id !== s.id), pickGroup = groups.length ? el('select', { id: 'shapeGroup' }, el('option', { value: '', text: 'none' }), ...groups.map((g) => el('option', { value: g.id, text: g.name, selected: s.parent === g.id }))) : null;
    pickGroup?.addEventListener('change', () => { const g = shapeOf(pickGroup.value); if (act([{ op: 'set', id: s.id, path: 'parent', value: g ? g.id : '' }], `Move ${s.name} ${g ? 'into ' + g.name : 'out of its group'}`)) render(); });
    const inGroup = pickGroup ? el('fieldset', {}, el('legend', { class: 'cap', text: 'Group' }), el('div', { class: 'f' }, el('label', { for: 'shapeGroup', text: 'In group' }), pickGroup)) : null;
    const modRows = Object.entries(C.mods).filter(([name]) => !isGroup || C.groupMods.includes(name)).map(([name, fld]) => F('mods.' + name, fld, name.split('.').reduce((o, key) => o?.[key], s.mods), SHORT[name] || fld.label, fld.label));
    const mods = section('Bend, twist, hollow, copies', s.mods && Object.keys(s.mods).length, ...modRows);
    const rig = section('For a character', !!s.bone, el('p', { class: 'hint', text: 'A shape that follows a bone moves with that part of the body when the model is worn by a character.' }), F('bone', C.fields.bone, s.bone, SHORT.bone), F('rigid', { ...C.fields.rigid, opt: false }, !!s.rigid, SHORT.rigid, 'Moves with its bone as one stiff piece, without bending'));
    const i = ms.doc.shapes.indexOf(s);
    const acts = el('div', { class: 'cluster' }, el('button', { class: 'tb', type: 'button', id: 'shapeEarlier', title: 'Acts earlier: later shapes work on what it made', disabled: i === 0, onclick: () => M.nudge(-1) }, el('span', { data: { icon: 'earlier' } }), 'Earlier'), el('button', { class: 'tb', type: 'button', id: 'shapeLater', title: 'Acts later: it works on what the earlier shapes made', disabled: i === ms.doc.shapes.length - 1, onclick: () => M.nudge(1) }, el('span', { data: { icon: 'later' } }), 'Later'));
    box.replaceChildren(place, own, joins, ...(surface ? [surface] : []), ...(inGroup ? [inGroup] : []), mods, rig, acts); mountIcons(box);
  }
  function render() { if (!M.open) return; renderShapes(); renderPalette(); if (!$('insp').contains(document.activeElement)) renderShape(); status(); ctx.refresh?.(); }
  M.render = render; M.frame = frame; M.doc = () => ms?.doc; M.handles = () => { const h = handles(); return h && Object.fromEntries(Object.entries(h.tip).map(([k, v]) => [k, E.project(v.toArray())])); };
  // a picture of a model of this world for its shelf tile (a data URL), taken once and kept on the catalog
  M.picture = async (kind) => { const k = cat.kinds[kind], doc = store.doc.models[kind.slice(MODEL.length)]; if (!k || !doc) return null; if (!k.thumb) { const b = built(doc), g = new THREE.Group(), whole = fromBuilt(b.mesh), m = new THREE.Mesh(whole, mats.sculpt), worn = E.surfaces.dressModel(b, doc, m) || []; g.add(m, ...worn); try { await Promise.all(worn.map((x) => E.surfaces.ready(x.userData.wear.ref))); k.thumb = await E.snapshot(g); } finally { whole.dispose(); for (const x of worn) E.surfaces.leave(x); } } return k.thumb; };
  return M;
}

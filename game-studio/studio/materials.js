// Materials in the studio. Three places, one module:
//   the shelf    a round sample of every surface of the library and of this world's own materials: tap one to put it on the selected
//                thing, or, with nothing selected, to look at it on the bench
//   the row      in the inspector of whatever can be made of something: what it is made of, and Edit, New, From a picture
//   the bench    a ball, a slab and a draped cloth in the present light, with a slider for everything a material is
// A material is a short document of the world (engine/material/material.js). Every change is a command on the world's store
// (materials.<id>.<field>), so Undo takes it back and Claude works through the same door. A surface of the library is only looked at
// until something about it is changed: then it becomes a material of this world, and goes on the thing it was opened from.
//
//   const materials = createMaterials({ E, store, scene, cat, manifest, el, $, field, toast, refresh, onMode });
//   materials.shelf(find)   materials.row(e, name, fld)   materials.ground()   materials.open   materials.enter(ref, thing)   materials.exit()
//   materials.create(over, thing)   materials.fromFile(file, thing)   materials.options(...)   materials.sample(ref)
import { FIELDS, FEELS, GROUPS, LIMITS, MAT, newMaterial, surfaceOf, usersOf } from '../engine/material/material.js';
import { WHAT, fromPicture, madeOf } from '../engine/material/frompicture.js';
import { ball, block, drape, closer } from '../engine/material/samples.js';
import { MB } from '../engine/mesh.js';
import { clone } from '../engine/world.js';
import { mountIcons } from './ui/icons.js';

const nice = (v) => String(v).replace(/^./, (c) => c.toUpperCase());
const LIGHTS = [['now', 'As it is now', null], ['morning', 'Morning', 7.6], ['noon', 'Noon', 12.5], ['evening', 'Evening', 18.3], ['night', 'Night', 22.5]], SHOW = [['all', 'All'], ['ball', 'Ball'], ['slab', 'Slab'], ['cloth', 'Cloth']];
const FAINT = { low: 'Here it is only hinted at.', minimal: 'Here it is not drawn.' };
const RULES = [['How it lies', ['tile', 'turn', 'relief', 'normal', 'ao']], ['How it takes the light', ['rough', 'metal', 'coat', 'sheen', 'glow', 'clear']], ['What the weather did', ['wear.moss', 'wear.wet', 'wear.dust', 'wear.snow']]];
const CSS = `
#mbench { position: fixed; z-index: var(--z-overlay); left: 8px; right: 8px; top: calc(var(--bar-h) + var(--space-8)); width: fit-content; margin-inline: auto; display: none; flex-wrap: nowrap; justify-content: center; gap: var(--space-4); }
body.surfacing #mbench { display: flex; }
#mbench > * { flex: none; }
@media (min-width: 900px) { #mbench { left: calc(var(--rail-w, 0px) + var(--size-side) + 8px); right: calc(var(--size-side) + 8px); } }
body.surfacing :is(#bPlay, #acts, #hudLookBox) { display: none !important; }
body.surfacing #bMenu { visibility: hidden; }
#mbench > #mbenchName { width: 10em; min-width: 3em; flex: 0 1 auto; height: var(--size-control); border-color: transparent; background: none; font: var(--type-body-strong); font-size: var(--fs-field, var(--fs-3)); }
#mbenchName:hover { border-color: var(--line-2); background: var(--well); }
#mbenchDone { min-height: var(--size-control); }
#mbenchShow { display: none; width: auto; }
@media (max-width: 1379.98px) { #mbench > [data-show] { display: none; } #mbenchShow { display: block; } }
@media (max-width: 1099.98px) { #mbench > #mbenchName { width: 6em; } #mbench > .tool > .lbl, #mbench > .toolbar-sep, #mbenchFrame { display: none; } }
/* samples are round, so that a shelf of surfaces is not taken for a shelf of things */
#shelf > button.mat > :is(img, .tile-pic) { border-radius: 50%; }
#shelf:has(> button.mat) { --tile-min: 68px; }
.mat-row { display: grid; gap: var(--space-8); } .mat-now { display: grid; grid-template-columns: 40px minmax(0, 1fr); gap: var(--space-8); align-items: center; }
.mat-dot { width: 40px; height: 40px; border-radius: 50%; object-fit: cover; background: var(--surface-0); box-shadow: inset 0 0 0 1px var(--line-2); }
.mat-acts { display: flex; flex-wrap: wrap; gap: var(--space-4); }
.tree > li.part > .row > .mat-dot { width: 24px; height: 24px; }
`;

export function createMaterials(ctx) {
  const { E, store, scene, cat, manifest, el, $, field, toast } = ctx, { THREE, stage, mats } = E.three, library = manifest.materials || {};
  const M = { open: false, id: null, ref: '', show: 'all', light: 'now' };
  let doc = null, thing = null, was = null, mine = false, n = 0, bench = null, picking = null;
  document.head.append(el('style', { text: CSS }));

  // ---------------------------------------------------------------------------------------------- names, choices, samples
  const own = () => store.doc.materials || {}, isOwn = (ref) => String(ref).startsWith(MAT), short = (ref) => ref.slice(MAT.length);
  M.name = (ref) => (isOwn(ref) ? own()[short(ref)]?.name || 'A material that is gone' : library[ref]?.label || nice(ref));
  // what a thing can be made of, as groups of a list: the plain names it always had, this world's own, then the library by kind
  M.options = (value, plain = FEELS, none = null) => {
    const opt = (ref) => el('option', { value: ref, text: M.name(ref), selected: ref === value }), group = (label, refs) => (refs.length ? el('optgroup', { label }, ...refs.map(opt)) : null), mineNow = Object.keys(own()).map((id) => MAT + id);
    return [none ? el('option', { value: '', text: none, selected: !value }) : null, group('Plain', plain), group('In this world', mineNow), ...Object.entries(GROUPS).map(([g, label]) => group(label, Object.keys(library).filter((id) => library[id].group === g)))].filter(Boolean);
  };
  // a picture of a material on a ball: the library's came with it, this world's are drawn here when somebody first wants to see them
  const shots = new Map(), PLAIN = { plain: '#c9b9a0', wood: '#8a6a45', stone: '#8d8c88', plaster: '#d9d2c4', tile: '#6f7780', thatch: '#a8925f', metal: '#a9b1b8', rubber: '#3a3c40', ice: '#bfe0ee', glass: '#9fc4cf', paint: '#c04a3a' };
  const keyOf = (id) => { const { name, ...m } = own()[id] || {}; return JSON.stringify(m.picture ? { ...m, blocks: 0, picture: m.picture.color.slice(-240) + m.picture.normal.length } : m); };
  async function shoot(id) {
    const key = keyOf(id), have = shots.get(id); if (have?.key === key) return have.url; const ref = MAT + id, g = geometry(ball(0.5, 26, 44)), m = new THREE.Mesh(g);
    E.surfaces.cover(m, ref, 'ball', { scale: closer(E.surfaces.look(ref)) }); try { await E.surfaces.ready(ref); const url = await E.snapshot(m, M.camera); shots.set(id, { key, url }); return url; } finally { E.surfaces.leave(m); g.dispose(); }
  }
  M.camera = { size: 160, yaw: 0.5, pitch: 0.24, background: [0.045, 0.05, 0.055], focus: { center: [0, 0.5, 0], radius: 0.5 } };
  const dot = (ref) => { const url = isOwn(ref) ? shots.get(short(ref))?.url : library[ref]?.thumb; if (url) return el('img', { class: 'mat-dot', src: url, alt: '', loading: 'lazy', data: { dot: ref } }); const d = el('span', { class: 'mat-dot', data: { dot: ref } }); d.style.background = PLAIN[ref] || (isOwn(ref) ? own()[short(ref)]?.color : library[ref]?.mean) || 'var(--surface-0)'; return d; };
  M.sample = shoot;
  // samples of this world's own, one after another, wherever they are being shown
  let shooting = 0; const develop = (refs, done) => { const run = ++shooting; (async () => { for (const ref of refs) { if (!isOwn(ref) || !own()[short(ref)]) continue; const before = shots.get(short(ref)); if (before?.key === keyOf(short(ref))) continue; try { const url = await shoot(short(ref)); for (const x of document.querySelectorAll(`[data-dot="${ref}"]`)) x.replaceWith(el('img', { class: x.className, src: url, alt: '', data: { dot: ref } })); } catch (err) { console.error(err); } if (run !== shooting) return; } done?.(); })(); };
  const geometry = (a) => { const g = new THREE.BufferGeometry(); for (const k of Object.keys(a)) g.setAttribute(k, new THREE.BufferAttribute(a[k], 3)); g.computeBoundingSphere(); g.computeBoundingBox(); return g; };

  // ---------------------------------------------------------------------------------------------- the shelf
  const fileIn = el('input', { type: 'file', id: 'matFile', accept: 'image/*', hidden: true }); document.body.append(fileIn);
  fileIn.addEventListener('change', () => { const f = fileIn.files && fileIn.files[0]; fileIn.value = ''; const t = picking; picking = null; if (f) M.fromFile(f, t); });
  const ask = (t = null) => { picking = t; fileIn.click(); };
  // the desk of blocks is fetched when somebody first wants it
  let desk = null; M.desk = async () => (desk ||= (await import('./blocks.js')).createBlockDesk({ el, field, toast, base: ctx.base || '' }));
  // a material put together from blocks: a new one for t, or the one on the bench. Graph and pictures are one step of the world's.
  M.blocks = async (t = null) => {
    const d = await M.desk(), here = M.open && M.id ? M.id : null, now = here ? own()[here] : null; await d.open(now?.blocks ? { name: now.name, blocks: now.blocks, tile: now.tile || now.picture?.tile || 1 } : { name: here ? now.name : 'New material' }, (blocks, picture, tile) => {
      const full = !now?.picture && Object.values(own()).filter((m) => m.picture).length >= LIMITS.pictures, pic = full ? {} : { picture }; if (here) { const { picture: _p, from: _f, relief: _r, rough: _o, metal: _m, tile: _t, ...rest } = clone(own()[here]); mine = true; try { store.apply([{ op: 'set', id: 'world', path: 'materials.' + here, value: { ...rest, blocks, ...pic, tile } }], { label: `Put ${now.name} together from blocks` }); store.mark(); } catch (err) { toast(err); } finally { mine = false; } if (M.open) { load(MAT + here); wearing(); render(); } } else M.create({ name: 'My material', blocks, ...pic, tile }, t, 'Material from blocks');
    });
  };
  const start = () => { const row = el('div', { class: 'wide mat-acts' }, el('button', { class: 'tb btn--primary', type: 'button', id: 'newMaterial', title: 'A material of your own: start plain and choose', onclick: () => M.create({}, target()) }, el('span', { data: { icon: 'add' } }), 'New material'), el('button', { class: 'tb', type: 'button', id: 'matPicture', title: 'Photograph a floor, a wall, a cloth, and make a material of it', onclick: () => ask(target()) }, el('span', { data: { icon: 'camera' } }), 'From a picture'), el('button', { class: 'tb', type: 'button', id: 'matBlocks', title: 'Put one together from noise, bricks, blends and the rest', onclick: () => M.blocks(target()) }, el('span', { data: { icon: 'wire' } }), 'From blocks'), ctx.haven ? el('button', { class: 'tb', type: 'button', id: 'matHaven', title: 'Scanned brick, wood, stone, cloth: free ones from Poly Haven, or files of your own', onclick: () => ctx.haven('textures', target()) }, el('span', { data: { icon: 'image' } }), 'Poly Haven, or files') : null); mountIcons(row); return row; };
  const tile = (ref, pressed, onclick, title) => { const b = el('button', { class: 'mat', type: 'button', title, data: { mat: ref }, ...(pressed == null ? {} : { 'aria-pressed': !!pressed }), onclick }, dot(ref), el('span', { text: M.name(ref) })); b.firstChild.classList.remove('mat-dot'); if (b.firstChild.tagName !== 'IMG') b.firstChild.className = 'tile-pic tile-pic--dark'; return b; };
  // the thing that is selected, if it can be made of something: { id, key }
  const target = (id = scene.selected) => { const e = id && store.get(id), k = e && cat.kinds[e.kind], f = k && Object.entries(k.params).find(([, x]) => x.surfaces); return f ? { id: e.id, key: f[0], name: e.name } : null; };
  M.shelf = (find = '') => {
    const f = find.trim().toLowerCase(), refs = [...Object.keys(own()).map((id) => MAT + id), ...Object.keys(library)], shown = f ? refs.filter((r) => M.name(r).toLowerCase().includes(f) || r.includes(f) || (GROUPS[library[r]?.group] || '').toLowerCase().includes(f)) : refs;
    $('shelfFindRow').hidden = false; $('shelfFind').placeholder = 'Find in materials'; $('shelfNone').hidden = !(f && !shown.length); $('shelfNone').textContent = f && !shown.length ? `No material is called \u201c${find.trim().slice(0, 30)}\u201d.` : '';
    $('shelf').replaceChildren(start(), ...shown.map((ref) => tile(ref, null, () => pick(ref), `${M.name(ref)}: tap to put it on what is selected, or, with nothing selected, to look at it`))); develop(shown);
  };
  function pick(ref) {
    const e = scene.selected && store.get(scene.selected), t = target(); if (!e) return M.enter(ref);
    if (!t) { toast(cat.kinds[e.kind]?.model ? `${e.name} is a model: open it, and each of its shapes can be made of something.` : `${e.name} came with a surface of its own. Shapes, walls and slabs can be made of anything.`, 3600); return; }
    if (put(t, ref)) toast(`${e.name}: ${M.name(ref)}`, { id: 'made-of' });
  }
  const put = (t, ref, label = `Make ${t.name || 'it'} of ${M.name(ref).toLowerCase()}`) => { try { store.apply([{ op: 'set', id: t.id, path: 'p.' + t.key, value: ref }], { label }); store.mark(); return true; } catch (err) { toast(err); return false; } };

  // ---------------------------------------------------------------------------------------------- the row in the inspector
  function rowFor(ref, options, set, t, label) {
    const id = 'mat' + (++n), sel = el('select', { id }, ...options(ref)), now = el('div', { class: 'mat-now' }, dot(ref), sel), b = (text, hint, icon, onclick, name) => el('button', { class: 'tb btn--quiet', type: 'button', title: hint, data: { act: name }, onclick }, el('span', { data: { icon } }), text);
    const edit = b('Edit', 'Look at it closely and change it', 'sliders', () => M.enter(ref, t), 'edit'), acts = el('div', { class: 'mat-acts' }, edit, b('New', 'A material of your own for this', 'add', () => M.create(library[ref] ? { from: ref } : {}, t), 'new'), b('From a picture', 'Make one from a photograph', 'camera', () => ask(t), 'picture')), take = (v) => { ref = v; edit.hidden = !(library[ref] || isOwn(ref)); now.firstChild.replaceWith(dot(ref)); develop([ref]); };
    sel.addEventListener('change', () => { if (set(sel.value)) take(sel.value); else sel.value = ref; }); take(ref); const row = el('div', { class: 'f field--stack' }, el('label', { for: id, text: label }), el('div', { class: 'mat-row' }, now, acts)); mountIcons(row); return row;
  }
  M.row = (e, name, fld) => rowFor(e.p[name], (v) => M.options(v), (v) => put({ id: e.id, key: name, name: e.name }, v), { id: e.id, key: name, name: e.name }, fld.label || 'Made of');
  const GROUND = { id: 'world', key: 'settings.ground.surface', name: 'the ground' };
  M.ground = () => rowFor(store.doc.settings.ground.surface, (v) => M.options(v, [], 'As its type has it'), (v) => { try { store.apply([{ op: 'set', id: 'world', path: GROUND.key, value: v }], { label: v ? `Make the ground of ${M.name(v).toLowerCase()}` : 'Give the ground back its own look' }); store.mark(); return true; } catch (err) { toast(err); return false; } }, GROUND, 'Made of');

  // ---------------------------------------------------------------------------------------------- the bar over the bench
  const nameIn = el('input', { id: 'mbenchName', class: 'input', 'aria-label': 'Material name', maxlength: 80, spellcheck: 'false' });
  const setShow = (v) => { M.show = v; for (const b of shows) b.setAttribute('aria-pressed', b.dataset.show === v); showSel.value = v; if (M.open) frame(); }, shows = SHOW.map(([v, label]) => el('button', { class: 'tool', type: 'button', text: label, 'aria-pressed': v === 'all', data: { show: v }, onclick: () => setShow(v) }));
  const showSel = el('select', { id: 'mbenchShow', class: 'select', 'aria-label': 'What to look at' }, ...SHOW.map(([v, label]) => el('option', { value: v, text: label }))); showSel.addEventListener('change', () => setShow(showSel.value));
  const setLight = (v) => { M.light = v; const [, label, h] = LIGHTS.find((x) => x[0] === v); E.setHour(h ?? was.hour, true); E.wake(); lightB.title = `Light: ${label.toLowerCase()}. Tap for another`; };
  const lightB = el('button', { class: 'tool', id: 'mbenchLight', type: 'button', 'aria-label': 'Another light', onclick: () => { const i = LIGHTS.findIndex((x) => x[0] === M.light), next = LIGHTS[(i + 1) % LIGHTS.length]; setLight(next[0]); toast(next[1], { id: 'light', icon: 'sun', ms: 1200 }); } }, el('span', { data: { icon: 'sun' } }));
  const bar = el('div', { id: 'mbench', class: 'toolbar glass', role: 'toolbar', 'aria-label': 'The material on the bench' },
    el('button', { class: 'tool', id: 'mbenchBack', type: 'button', title: 'Back to the world', onclick: () => M.exit() }, el('span', { data: { icon: 'back' } }), el('span', { class: 'lbl', text: 'World' })), el('span', { class: 'toolbar-sep' }), nameIn, el('span', { class: 'toolbar-sep' }), ...shows, showSel, el('span', { class: 'toolbar-sep' }), lightB,
    el('button', { class: 'tool', id: 'mbenchFrame', type: 'button', title: 'See all of it (F)', 'aria-label': 'See all of it', onclick: () => frame() }, el('span', { data: { icon: 'focus' } })), el('button', { class: 'tb btn--primary', id: 'mbenchDone', type: 'button', text: 'Done', title: 'Back to the world with the material as it is', onclick: () => M.exit() }));
  mountIcons(bar); E.canvas.after(bar);
  nameIn.addEventListener('change', () => { const v = nameIn.value.trim().slice(0, 80) || 'Material'; nameIn.value = v; change({ name: v }, 'Rename the material'); render(); });

  // ---------------------------------------------------------------------------------------------- what stands on the bench
  const AT = { slab: [-0.66, 0, 0], ball: [-0.66, 0.14, 0], cloth: [0.68, 0, 0.02] }, VIEW = { all: [[0.02, 0.4, 0], 1.32], ball: [[-0.66, 0.5, 0], 0.62], slab: [[-0.66, 0.12, 0.2], 0.62], cloth: [[0.68, 0.32, 0], 0.62] };
  function stand() {
    if (!bench) {
      const lit = (g, at) => { const m = new THREE.Mesh(g); m.position.set(...at); m.castShadow = m.receiveShadow = true; return m; }, mb = new MB(); mb.cyl(0, 0, 0, 0.25, 0.25, 0.59, 28, [0.34, 0.35, 0.36]); const stool = new THREE.Mesh(ctx.fromMB(mb.finish()), mats.kit); stool.position.set(...AT.cloth); stool.castShadow = stool.receiveShadow = true;
      bench = { ball: lit(geometry(ball(0.42, E.LOW ? 30 : 44, E.LOW ? 52 : 76)), AT.ball), slab: lit(geometry(block(1.12, 0.14, 1.12)), AT.slab), cloth: lit(geometry(drape({ n: E.LOW ? 26 : 34 })), AT.cloth), stool };
    }
    for (const k of ['ball', 'slab', 'cloth', 'stool']) stage.add(bench[k]); wearing();
  }
  const wearing = () => { E.surfaces.cover(bench.ball, M.ref, 'ball'); E.surfaces.cover(bench.slab, M.ref, 'flat'); E.surfaces.cover(bench.cloth, M.ref, 'given'); E.wake(); };
  const clear = () => { if (bench) for (const k of ['ball', 'slab', 'cloth', 'stool']) { stage.remove(bench[k]); if (k !== 'stool') E.surfaces.leave(bench[k]); } };
  const hidden = () => { const H = Math.max(1, E.canvas.clientHeight), top = Math.min(0.3, (bar.getBoundingClientRect().bottom + 6) / H); if (matchMedia('(min-width: 900px)').matches) return [top, 0]; const p = document.querySelector('.panel.open'); return [top, p ? Math.max(0, Math.min(0.62, (H - p.getBoundingClientRect().top) / H)) : 0.09]; };
  // (on a wide screen the two columns stand over the sides of the picture: what is looked at has to fit between them)
  const between = () => { const W = Math.max(1, E.canvas.clientWidth); if (!matchMedia('(min-width: 900px)').matches) return W; const w = (id) => $(id)?.getBoundingClientRect().width || 0; return Math.max(W * 0.3, W - w('pAdd') - w('pInspect')); };
  function frame() {
    const [c, r] = VIEW[M.show], [top, bottom] = hidden(), th = Math.tan(E.cam.fov / 2), asp = between() / Math.max(1, E.canvas.clientHeight), dist = Math.max(0.4, r / (th * Math.min((1 - top - bottom) * 1.25, asp)) * 1.02);
    Object.assign(E.cam, { tx: c[0], ty: c[1] + (top - bottom) * dist * th / Math.max(0.35, Math.cos(E.cam.pitch)), tz: c[2], dist });
  }

  // ---------------------------------------------------------------------------------------------- changing it
  const freeId = (name) => { const base = String(name).toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^[^a-z]+|-+$/g, '').slice(0, 24) || 'material'; let id = base, i = 2; while (own()[id] || library[id]) id = `${base}-${i++}`; return id; };
  const goesOn = (t, ref) => (t ? [{ op: 'set', id: t.id, path: t.id === 'world' ? t.key : 'p.' + t.key, value: ref }] : []), there = (t) => (t && (t.id === 'world' || store.get(t.id)) ? t : null);
  // one change. patch: { field: value } (null gives a field back to the surface). What was only being looked at becomes the world's own first.
  function change(patch, label, merge) {
    let id = M.id, ops; if (!id) { const v = clone(doc); for (const [p, x] of Object.entries(patch)) { const at = p.split('.'), o = at.length > 1 ? v[at[0]] : v; if (x == null) delete o[at.at(-1)]; else o[at.at(-1)] = x; } id = freeId(v.name); ops = [{ op: 'set', id: 'world', path: 'materials.' + id, value: v }, ...goesOn(there(thing), MAT + id)]; } else ops = Object.entries(patch).map(([p, value]) => ({ op: 'set', id: 'world', path: `materials.${id}.${p}`, value }));
    try { mine = true; store.apply(ops, { label, merge: merge ? `material:${id}:${merge}` : undefined }); } catch (err) { toast(err); render(); return false; } finally { mine = false; }
    doc = clone(own()[id]); if (!M.id) { M.id = id; M.ref = MAT + id; wearing(); renderList(); } E.wake(); develop([M.ref]); return true;
  }

  // ---------------------------------------------------------------------------------------------- in and out
  const load = (ref) => { M.ref = ref; M.id = isOwn(ref) ? short(ref) : null; doc = M.id ? clone(own()[M.id]) : newMaterial(library[ref]?.label || 'Material', library[ref] ? { from: ref } : {}); nameIn.value = doc.name; };
  M.enter = (ref, t = null) => {
    if (isOwn(ref) ? !own()[short(ref)] : !library[ref]) { toast('That material is no longer in this world', { kind: 'warn' }); return; }
    if (M.open) { thing = t || thing; load(ref); wearing(); render(); return; }
    was = { cam: { ...E.cam }, fog: E.look.fog, dof: E.look.dof, hour: E.hour, near: E.nearMin, sel: scene.selected }; thing = t; scene.select(null); scene.orbit = { min: 0.3, max: 14, low: -0.1, floor: -0.5 }; E.nearMin = 0.02;
    M.open = true; load(ref); E.bench(true); E.look.fog = 0; E.look.dof = 0; document.body.classList.add('surfacing'); stand(); Object.assign(E.cam, { yaw: 0.32, pitch: 0.3 }); setLight('now'); setShow(matchMedia('(min-width: 900px)').matches ? 'all' : 'ball'); render(); ctx.onMode?.();
  };
  M.exit = (quiet) => {
    if (!M.open) return; M.open = false; clear(); E.bench(false); document.body.classList.remove('surfacing'); scene.orbit = null; E.nearMin = was.near; Object.assign(E.cam, was.cam); E.look.fog = was.fog; E.look.dof = was.dof; E.setHour(was.hour, true); thing = null; doc = null; M.id = null; M.ref = ''; store.mark();
    if (!quiet) { if (was.sel && store.get(was.sel)) scene.select(was.sel); ctx.onMode?.(); }
  };
  // a new one: put on the thing it was asked for, and opened. over: anything of the document (from, picture, color ...)
  M.create = (over = {}, t = null, label = 'New material') => {
    const e = t && t.id !== 'world' ? store.get(t.id) : null, name = over.name || (over.from ? library[over.from].label : 'New material'), id = freeId(name), v = { name, ...(!over.from && !over.picture && !over.blocks && e?.p?.color ? { color: e.p.color } : {}), ...over };
    try { store.apply([{ op: 'set', id: 'world', path: 'materials.' + id, value: v }, ...goesOn(there(t), MAT + id)], { label }); store.mark(); } catch (err) { toast(err); return null; } M.enter(MAT + id, t); return id;
  };
  // Taken out of the world: whatever was made of it is made of what it was made from
  M.remove = () => {
    if (!M.id) return; const id = M.id, name = doc.name, ref = MAT + id, back = doc.from && library[doc.from] ? doc.from : null, ops = [];
    for (const u of usersOf(store.doc, id)) { if (u.path) for (const p of u.path) ops.push({ op: 'set', id: u.id, path: p, value: back || 'plain' }); else if (u.model) { const m = clone(store.doc.models[u.model]); for (const s of m.shapes) if (s.finish === ref) s.finish = back || 'matte'; ops.push({ op: 'set', id: 'world', path: 'models.' + u.model, value: m }); } else ops.push({ op: 'set', id: 'world', path: GROUND.key, value: back || '' }); }
    M.exit(true); try { store.apply([...ops, { op: 'set', id: 'world', path: 'materials.' + id, value: null }], { label: `Delete the material ${name}` }); toast(ops.length ? `${name} is gone; what was made of it is ${back ? M.name(back).toLowerCase() : 'plain'} now` : `${name} is gone`, { undo: true, icon: 'delete' }); } catch (err) { toast(err); } ctx.onMode?.();
  };
  // the world changed under the bench (undo, redo, Claude): show the material as the world now has it
  store.on((ch) => { if (!M.open || mine) return; if (M.id && !own()[M.id]) { if (ch.all || !library[doc.from]) { M.exit(true); ctx.onMode?.(); return; } load(doc.from); wearing(); render(); return; }
    if (ch.all || ch.ops.some((o) => o.id === 'world' && String(o.path).startsWith('materials.'))) { if (M.id) { doc = clone(own()[M.id]); nameIn.value = doc.name; } E.wake(); render(); } });
  M.key = (name) => { if (name === 'focus') frame(); else if (name === 'menu') M.exit(); }; M.tap = () => {};

  // ---------------------------------------------------------------------------------------------- from a picture
  // What it was made from stays at hand while the page is open, so that it can be read another way: as wood and not stone, or wider.
  const from = new Map(); let turn = 0;
  const guess = (name) => { const s = String(name).toLowerCase(); return /brick|tile|pav|cobble/.test(s) ? 'brick' : /wood|oak|pine|plank|board|parquet/.test(s) ? 'wood' : /cloth|fabric|carpet|rug|wool|linen|leather|cotton|knit/.test(s) ? 'cloth' : /metal|steel|iron|brass|copper|rust/.test(s) ? 'metal' : /grass|soil|earth|sand|leaf|leaves|gravel|mud/.test(s) ? 'ground' : /plaster|paint|paper|wall/.test(s) ? 'plaster' : 'stone'; };
  const holding = (bm) => { const w = bm.width, h = bm.height, s = Math.min(w, h), k = Math.min(s, 1024), c = document.createElement('canvas'); c.width = c.height = k; const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(bm, (w - s) / 2, (h - s) / 2, s, s, 0, 0, k, k); return c; };
  M.fromFile = async (file, t = null) => {
    let bm; try { bm = await createImageBitmap(file, { imageOrientation: 'from-image' }); } catch { toast('This browser cannot open it. A photograph as JPEG or PNG will do.', { kind: 'bad', title: 'That file is not a picture' }); return null; } if (Math.min(bm.width, bm.height) < 64) { bm.close?.(); toast('It should be 64 pixels or more each way.', { kind: 'bad', title: 'That picture is too small' }); return null; }
    const src = holding(bm), o = { what: guess(file.name || ''), tile: 1, strength: 1 }; bm.close?.(); toast('Making a material of it', { kind: 'busy', id: 'picture', icon: 'material' }); let pic; try { pic = await fromPicture(src, o); } catch (err) { toast(err, { id: 'picture', title: 'No material was made' }); return null; }
    const name = nice(String(file.name || '').replace(/\.[a-z0-9]+$/i, '').replace(/[_-]+/g, ' ').trim().slice(0, 40)), id = M.create({ name: /[a-z]{3}/i.test(name) && !/^(img|dsc|image|photo|pxl)\b/i.test(name) ? name : 'My surface', ...madeOf(o.what), picture: pic }, t, 'Material from a picture'); if (id) { o.dark = pic.dark; from.set(id, { src, o }); while (from.size > 4) from.delete(from.keys().next().value); toast('Made. Say what it shows, and how wide it is.', { kind: 'good', id: 'picture', icon: 'material', ms: 2600 }); render(); } else toast.close?.('picture'); return id;
  };
  async function again(patch) {
    const id = M.id, f = from.get(id); if (!f) return; const run = ++turn; Object.assign(f.o, patch); if ('what' in patch) delete f.o.dark; const line = $('insp').querySelector('#matWork'); if (line) line.textContent = 'Reading it again\u2026';
    try { const pic = await fromPicture(f.src, f.o); if (run !== turn || M.id !== id) return; f.o.dark = pic.dark; change({ picture: pic, ...('what' in patch ? { feel: null, sheen: null, ...madeOf(f.o.what) } : {}) }, 'Read the picture again', 'picture'); } catch (err) { if (run === turn) toast(err); } if (run === turn && M.open) renderInspect();
  }

  // ---------------------------------------------------------------------------------------------- panels
  function renderList() {
    const ids = Object.keys(own()); $('count').textContent = 'materials';
    const row = (ref, name, small, on) => el('li', { class: `part${on ? ' sel' : ''}`, data: { material: ref } }, el('button', { class: 'row', type: 'button', onclick: () => { if (ref !== M.ref) M.enter(ref); } }, dot(ref), el('b', { text: name }), el('small', { text: small })));
    $('tree').replaceChildren(...(M.id ? [] : [row(M.ref, M.name(M.ref), 'library', true)]), ...ids.map((id) => { const u = usersOf(store.doc, id).length; return row(MAT + id, own()[id].name, u ? `used ${u === 1 ? 'once' : u + ' times'}` : 'not used', id === M.id); })); develop(ids.map((id) => MAT + id));
  }
  function renderShelf() {
    $('shelfTabs').replaceChildren(el('button', { type: 'button', text: 'Made from', role: 'tab', 'aria-pressed': true })); $('shelfFindRow').hidden = true; $('shelfNone').hidden = true;
    const now = doc.picture || doc.blocks ? null : doc.from, choose = (ref) => () => { if (!M.id) { load(ref); wearing(); render(); return; } if (change({ from: ref, ...(doc.blocks ? { blocks: null } : {}), ...(doc.picture ? { picture: null } : {}) }, ref ? `Make ${doc.name} from ${M.name(ref).toLowerCase()}` : `Make ${doc.name} a plain colour`)) { store.mark(); render(); } };
    const none = M.id ? [(() => { const b = el('button', { class: 'mat', type: 'button', 'aria-pressed': now === '', title: 'One colour all over', onclick: choose('') }, el('span', { class: 'tile-pic tile-pic--dark' }), el('span', { text: 'Plain colour' })); b.firstChild.style.background = doc.color; return b; })()] : [];
    $('shelf').replaceChildren(el('div', { class: 'wide mat-acts' }, el('button', { class: 'tb', type: 'button', onclick: () => ask(thing) }, 'From a picture')), ...none, ...Object.keys(library).map((ref) => tile(ref, ref === now, choose(ref), `Make it from ${M.name(ref).toLowerCase()}`)));
  }
  const hexField = (label, value, set) => { const id = 'mh' + (++n), c = el('input', { type: 'color', id, value }); c.addEventListener('input', () => set(c.value, false)); c.addEventListener('change', () => set(c.value, true)); return el('div', { class: 'f' }, el('label', { for: id, text: label }), c); };
  const pickField = (label, options, value, set) => { const id = 'mp' + (++n), s = el('select', { id }, ...options.map(([v, text]) => el('option', { value: v, text, selected: v === value }))); s.addEventListener('change', () => set(s.value)); return el('div', { class: 'f' }, el('label', { for: id, text: label }), s); };
  const get = (path) => path.split('.').reduce((o, k) => (o == null ? undefined : o[k]), doc), set = (path, label) => (value, done) => { if (change({ [path]: value }, `${label} of ${doc.name}`, path) && done) store.mark(); };
  function renderInspect() {
    const s = surfaceOf(M.ref, library, own()) || {}, rows = [], f = from.get(M.id);
    rows.push(el('p', { class: 'none', text: !M.id ? `${M.name(M.ref)}, from the library. Change anything and it becomes a material of this world${thing ? `, on ${thing.name || store.get(thing.id)?.name}` : ''}.` : doc.blocks ? `Put together from ${Object.keys(doc.blocks.nodes).length} blocks.${doc.picture ? '' : ' It is drawn where it is played, since this world keeps six materials with pictures already or it came without one.'}` : doc.picture ? 'Made from a picture of yours, which is kept in the world.' : doc.from ? `Made from the library\u2019s ${M.name(doc.from).toLowerCase()}.` : 'One plain colour. Choose what it is made from on the shelf, or use a picture.' }));
    if (M.id && (doc.blocks || !doc.picture)) { const o = el('button', { class: 'tb btn--primary', type: 'button', id: 'matDesk', title: 'The desk where it is put together', onclick: () => M.blocks() }, el('span', { data: { icon: 'wire' } }), doc.blocks ? 'Open the blocks' : 'Build it from blocks'); rows.push(o); }
    if (f && !doc.blocks) rows.push(el('fieldset', { id: 'matFrom' }, el('legend', { class: 'cap', text: 'Your picture' }), pickField('It shows', Object.entries(WHAT).map(([k, w]) => [k, w.label]), f.o.what, (v) => again({ what: v })), field('Width', { t: 'num', min: 0.05, max: 20, step: 0.05, unit: 'm' }, f.o.tile, (v, done) => { if (done) again({ tile: v }); }), field('Depth', { t: 'num', min: 0, max: 3, step: 0.1 }, f.o.strength, (v, done) => { if (done) again({ strength: v }); }), field('Dark is high', { t: 'bool' }, !!f.o.dark, (v) => again({ dark: v })), el('p', { class: 'hint', id: 'matWork', role: 'status', text: 'How wide the picture is, from edge to edge; and whether its dark parts stand up or lie back.' })));
    rows.push(el('fieldset', {}, el('legend', { class: 'cap', text: 'Colour' }), hexField(doc.from || doc.picture || doc.blocks ? 'Tint' : 'Colour', doc.color, set('color', 'Colour'))));
    for (const [legend, keys] of RULES) rows.push(el('fieldset', {}, el('legend', { class: 'cap', text: legend }), ...keys.map((k) => { const F = FIELDS[k], own1 = get(k), r = field(F.label, F, own1 ?? s[k] ?? F.d, set(k, F.label)); r.dataset.path = k; return r; }), keys.includes('relief') && FAINT[E.tier] ? el('p', { class: 'hint', text: `Relief is seen in full, close by, on a computer with a graphics card. ${FAINT[E.tier]}` }) : null));
    rows.push(el('fieldset', {}, el('legend', { class: 'cap', text: 'What it is like to touch' }), pickField('Weighs and grips like', FEELS.map((v) => [v, nice(v)]), s.feel, (v) => { set('feel', 'Weight')(v, true); })));
    const given = Object.keys(FIELDS).filter((k) => FIELDS[k].opt && doc[k] !== undefined && k !== 'feel'), used = M.id ? usersOf(store.doc, M.id) : [];
    if (M.id) rows.push(el('div', { class: 'cluster' }, given.length && (doc.from || doc.picture || doc.blocks) ? el('button', { class: 'tb btn--quiet', type: 'button', id: 'matReset', text: 'Back to its own numbers', title: 'Repeat, relief, roughness, metal, lacquer and sheen as the surface has them', onclick: () => { if (change(Object.fromEntries(given.map((k) => [k, null])), `Give ${doc.name} back its own numbers`)) { store.mark(); renderInspect(); } } }) : null, el('button', { class: 'tb', type: 'button', id: 'matCopy', text: 'Copy', title: 'Another like it, to change by itself', onclick: () => M.create({ ...clone(doc), name: doc.name + ' copy' }, null, `Copy ${doc.name}`) }), el('button', { class: 'tb btn--danger', type: 'button', id: 'matDelete', text: 'Delete this material', title: used.length ? 'What is made of it goes back to what it was made from' : 'Removes it from this world', onclick: () => M.remove() })), el('p', { class: 'hint', text: used.length ? `Used by ${used.slice(0, 4).map((u) => u.name).join(', ')}${used.length > 4 ? ` and ${used.length - 4} more` : ''}.` : 'Nothing is made of it yet. Select a thing and pick it from the Materials shelf.' }));
    $('insp').replaceChildren(...rows); mountIcons($('insp'));
  }
  function render() { if (!M.open) return; renderList(); renderShelf(); if (!$('insp').contains(document.activeElement)) renderInspect(); ctx.refresh?.(); }
  M.render = render; M.frame = frame; M.doc = () => doc; M.ask = ask; M.setShow = setShow; M.setLight = setLight; M.used = () => (M.id ? usersOf(store.doc, M.id) : []);
  return M;
}

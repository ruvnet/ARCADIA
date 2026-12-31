// Growing a tree: one tree of the world's own stood on the bench, and changed while it grows. A tree is a short document
// (arcadia.tree/1: engine/grow/kinds.js): a species, a seed, an age, a season, how full, the shape of its crown, and how far it departs from
// its kind. Each section has a row in the list, a shelf of choices with pictures, and sliders in the inspector. Every change is one
// command on the world's store (trees.<id>, set whole), so the studio's undo takes it back and Claude grows trees through the same
// door. What is grown is a kind like those on the shelf: "tree:<id>".
//
//   const grower = createGrower({ E, store, scene, cat, el, $, field, toast, addKind, refresh, onMode });
//   grower.create(doc?)   grower.enter(id)   grower.exit()   grower.open   grower.picture(kind)   grower.shelf(box)   grower.adopt(id of a thing)
//   eitherBench(designer, grower)            // one of the two benches is open at a time: this answers for whichever it is
import { TREE, TREE_FIELDS, repairTree, treeOf, SPECIES_IDS } from '../engine/grow/kinds.js';
import { SPECIES } from '../engine/grow/species.js';
import { CROWNS } from '../engine/grow/crown.js';
import { EZ_FIELDS, fullEz, LEAVES } from '../engine/grow/ez.js';
import { EZ_PRESETS } from '../engine/grow/ezpresets.js';
import { ezSize } from '../engine/grow/kinds.js';
import { save as saveFile } from './files.js';
import { mountIcons } from './ui/icons.js';

const clone = (v) => JSON.parse(JSON.stringify(v)), nice = (v) => String(v).replace(/^./, (c) => c.toUpperCase());
const SHAPED = new Set(['broad', 'weeping', 'bush']);      // (the habits whose crown is a shape the boughs fill)
const PARTS = {
  species: { label: 'Species', icon: 'tree', tab: 'Species', fields: [] },
  age: { label: 'Age and size', icon: 'clock', tab: 'Through its life', fields: [['Growth', ['age', 'size', 'full']], ['Proportions', ['height', 'spread']]] },
  season: { label: 'Season', icon: 'sun', tab: 'Season', fields: [['Season', ['season', 'shed']]] },
  crown: { label: 'Crown', icon: 'cloud', tab: 'Shape of the crown', fields: [['Crown', ['crown']]] },
  habit: { label: 'Habit', icon: 'sliders', tab: 'Habit', fields: [['Trunk', ['lean', 'gnarl', 'twist', 'taper']], ['Branches', ['angle', 'light', 'weight']], ['Foot', ['stone']]] },
  ez: { label: 'EZ-Tree limbs', icon: 'wire', tab: 'Limbs as EZ-Tree grows them', fields: [] },
  seed: { label: 'Seed', icon: 'dice', tab: 'Others of its kind', fields: [['Seed', ['seed']]] },
};
const HINT = {
  age: 'Drag the age and the tree grows: from a sapling to an old tree, along one line.', season: 'What it bears in each season. Falling is how many petals or leaves let go in a second.',
  crown: 'The boughs grow into this shape, each taking the light it can reach.', habit: 'How far this tree departs from its kind. One is as its species grows.', seed: 'Another seed is another tree of the same kind.',
};
const HABITS = [['As it grows', {}], ['Leaning', { lean: 2.6, gnarl: 1.2 }], ['Crooked', { gnarl: 2.1, twist: 0.4 }], ['Upright', { lean: 0.2, light: 0.35, angle: 0.8 }], ['Drooping', { weight: 0.4, angle: 1.15 }], ['Stout', { taper: 1.4, height: 0.82, spread: 1.12 }], ['Slender', { taper: 0.75, height: 1.2, spread: 0.85 }]];
const CSS = `
#gbench { position: fixed; z-index: var(--z-overlay); left: 8px; right: 8px; top: calc(var(--bar-h) + var(--space-8)); width: fit-content; margin-inline: auto; display: none; flex-wrap: nowrap; justify-content: center; gap: var(--space-4); }
body.growing #gbench { display: flex; }
#gbench > * { flex: none; }
@media (min-width: 900px) { #gbench { left: calc(var(--rail-w, 0px) + var(--size-side) + 8px); right: calc(var(--size-side) + 8px); } }
body.growing :is(#bPlay, #acts, #hudLookBox) { display: none !important; }
body.growing #bMenu { visibility: hidden; }
#gbench > #gbenchName { width: 9.5em; min-width: 3em; flex: 0 1 auto; height: var(--size-control); border-color: transparent; background: none; font: var(--type-body-strong); font-size: var(--fs-field, var(--fs-3)); }
#gbenchName:hover { border-color: var(--line-2); background: var(--well); }
#gbenchAge { width: 12em; }
#gbenchDone { min-height: var(--size-control); }
body.growing #shelf { --tile-min: 76px; }
@media (max-width: 1099.98px) { #gbench > #gbenchName { width: 5.2em; } #gbench > #gbenchAge { width: 7em; } #gbench > .tool > .lbl, #gbench > .toolbar-sep { display: none; } }
`;

export const eitherBench = (a, b) => new Proxy(a, { get: (t, k) => (b.open && k in b ? b[k] : t[k]) });

export function createGrower(ctx) {
  const { E, store, scene, cat, el, $, field, toast } = ctx, { THREE, stage } = E.three, D = { open: false, id: null, part: 'species' };
  let doc = null, V = null, T = null, todo = null, was = null, mine = false, pics = new Map(), picRun = 0, picT = 0, clouds = null, round = 0.9; document.head.append(el('style', { text: CSS }));

  // ---------------------------------------------------------------------------------------------- the bar over the bench
  const nameIn = el('input', { id: 'gbenchName', class: 'input', 'aria-label': 'Name of the tree', maxlength: 60, spellcheck: 'false' }), ageIn = el('input', { id: 'gbenchAge', type: 'range', min: 1, max: 100, step: 1, 'aria-label': 'Age', title: 'Age' });
  const bar = el('div', { id: 'gbench', class: 'toolbar glass', role: 'toolbar', 'aria-label': 'The tree on the bench' },
    el('button', { class: 'tool', id: 'gbenchBack', type: 'button', title: 'Back to the world', onclick: () => D.exit() }, el('span', { data: { icon: 'back' } }), el('span', { class: 'lbl', text: 'World' })), el('span', { class: 'toolbar-sep' }), nameIn, el('span', { class: 'toolbar-sep' }), ageIn, el('span', { class: 'toolbar-sep' }),
    el('button', { class: 'tool', id: 'gbenchDice', type: 'button', title: 'Another seed: another tree of this kind', 'aria-label': 'Another seed', onclick: () => D.reseed() }, el('span', { data: { icon: 'dice' } })),
    el('button', { class: 'tool', id: 'gbenchFrame', type: 'button', title: 'See all of it (F)', 'aria-label': 'See all of it', onclick: () => frame() }, el('span', { data: { icon: 'focus' } })),
    el('button', { class: 'tb btn--primary', id: 'gbenchDone', type: 'button', text: 'Done', title: 'Back to the world with the tree as it is', onclick: () => D.exit() }));
  mountIcons(bar); E.canvas.after(bar);
  nameIn.addEventListener('change', () => { const v = nameIn.value.trim().slice(0, 60) || 'Tree'; nameIn.value = v; change({ name: v }, 'Rename the tree'); });
  ageIn.addEventListener('input', () => { change({ age: +ageIn.value }, 'Age of the tree', 'age'); ageIn.title = `${ageIn.value} years`; }); ageIn.addEventListener('change', () => { store.mark(); render(); });

  // ---------------------------------------------------------------------------------------------- the tree on the bench
  // what is wanted is asked for one at a time: a hand on the slider moves quicker than a tree grows, and what was asked for meanwhile is skipped
  const stand = () => { todo = treeOf(TREE + 'it', {}, { it: doc }); showClouds(); };
  E.onDraw((dt) => {
    if (!D.open || !V) return; if (todo && !V.growing()) { const q = todo; todo = null; if (T) { T.regrow(q.doc, true); T.scale = q.scale; T.letGo(q.shed); } else T = V.add(q); }
    if (V.growing() || todo) E.stir(); const c = E.three.camera.position; V.update([c.x, c.y, c.z], E.paused ? 0 : dt);
  });
  const hidden = () => { const H = Math.max(1, E.canvas.clientHeight), top = Math.min(0.3, (bar.getBoundingClientRect().bottom + 6) / H); if (matchMedia('(min-width: 900px)').matches) return [top, 0]; const p = document.querySelector('.panel.open'); return [top, p ? Math.max(0, Math.min(0.62, (H - p.getBoundingClientRect().top) / H)) : 0.09]; };
  // see all of it, between the toolbar and whatever sheet is open. (as it will be when it is old, so that the view does not creep while it grows)
  function frame() {
    const S = doc.ez ? ezSize(doc, SPECIES[doc.species]) : SPECIES[doc.species], tall = Math.max(0.6, (S.tall * doc.height + doc.stone) * doc.size), r = Math.max(tall * 0.56, S.wide * doc.spread * doc.size * 0.95), [top, bottom] = hidden(), th = Math.tan(E.cam.fov / 2), asp = E.canvas.clientWidth / Math.max(1, E.canvas.clientHeight), dist = Math.max(0.6, r / (th * Math.min(1 - top - bottom, asp)) * 1.05);
    Object.assign(E.cam, { tx: 0, ty: tall * 0.5 + (top - bottom) * dist * th / Math.max(0.35, Math.cos(E.cam.pitch)), tz: 0, dist });
  }
  // the clouds a painted crown is made of, shown while its section is open
  const cloudGeo = new THREE.SphereGeometry(1, 20, 14), cloudMat = new THREE.MeshBasicMaterial({ color: 0x8fc7ff, transparent: true, opacity: 0.16, depthWrite: false });
  function showClouds() { if (clouds) { stage.remove(clouds); clouds = null; } if (!D.open || D.part !== 'crown' || doc.crown !== 'painted') return; clouds = new THREE.Group(); for (const [x, y, z, r] of doc.blobs || []) { const m = new THREE.Mesh(cloudGeo, cloudMat); m.position.set(x, y, z); m.scale.setScalar(r); clouds.add(m); } stage.add(clouds); }

  // one change: to the working document, then to the world as one command, then to the bench
  function change(patch, label, merge) {
    const next = { ...clone(doc), ...patch }, fixed = repairTree(next).doc; try { mine = true; store.apply([{ op: 'set', id: 'world', path: 'trees.' + D.id, value: fixed }], { label, merge: merge ? `tree:${D.id}:${merge}` : undefined }); } catch (err) { toast(err); render(); return false; } finally { mine = false; }
    doc = clone(store.doc.trees[D.id]); if (document.activeElement !== ageIn) ageIn.value = doc.age; stand(); status(); return true;
  }
  const setter = (key, label) => (value, done) => { if (change({ [key]: value }, label, key) && done) { store.mark(); if (key === 'season' || key === 'crown') render(); } };

  // ---------------------------------------------------------------------------------------------- in and out
  D.enter = async (id) => {
    const t = store.doc.trees?.[id]; if (!t) { toast('That tree is no longer in this world', { kind: 'warn' }); return; } if (D.open) D.exit(true);
    was = { cam: { ...E.cam }, fog: E.look.fog, dof: E.look.dof, hour: E.hour, near: E.nearMin }; scene.select(null); scene.holdModels(true); scene.orbit = { min: 0.5, max: 90, low: -0.4, floor: 0.05 }; E.nearMin = 0.05; doc = clone(t); D.id = id; D.open = true; D.part = 'species'; nameIn.value = doc.name; ageIn.value = doc.age;
    E.bench(true); E.look.fog = 0; E.look.dof = 0; E.setHour(10.2, true); document.body.classList.add('growing'); Object.assign(E.cam, { yaw: 0.5, pitch: 0.12 }); frame(); render(); ctx.onMode?.(); stand();
    const G = await E.withGrove(); if (!D.open || D.id !== id || V) return; V = G.another({ parent: stage, bench: true });
  };
  D.exit = (quiet) => {
    if (!D.open) return; clearTimeout(picT); picRun++; const id = D.id, kind = TREE + id; T = null; todo = null; V?.dispose(); V = null; D.open = false; showClouds(); D.id = null; doc = null;
    E.bench(false); document.body.classList.remove('growing'); scene.orbit = null; E.nearMin = was.near; Object.assign(E.cam, was.cam); E.look.fog = was.fog; E.look.dof = was.dof; E.setHour(was.hour, true); scene.holdModels(false); if (cat.kinds[kind]) cat.kinds[kind].thumb = null;
    if (!quiet) { if (store.doc.trees?.[id] && !store.list().some((e) => e.kind === kind)) ctx.addKind?.(kind); ctx.onMode?.(); }      // a tree nobody has planted yet is planted where the view is
  };
  D.create = (from) => {
    let i = 1; while (store.doc.trees?.['tree-' + i]) i++; const id = 'tree-' + i, t = repairTree({ species: 'cherry', seed: 1 + Math.floor(Math.random() * 900), ...(from || {}) }).doc;
    try { store.apply([{ op: 'set', id: 'world', path: 'trees.' + id, value: t }], { label: 'Grow a tree' }); } catch (err) { toast(err); return null; } D.enter(id); return id;
  };
  // a tree off the shelf that stands in the world becomes one of the world's own, and is opened
  D.adopt = (eid) => {
    const e = store.get(eid), t = e && treeOf(e.kind, e.p, store.doc.trees); if (!t) return null; let i = 1; while (store.doc.trees?.['tree-' + i]) i++; const id = 'tree-' + i, { crown, blobs, ...rest } = t.doc, d = clone(e); delete d.id; delete d.p; d.kind = TREE + id;
    try { const ops = store.apply([{ op: 'set', id: 'world', path: 'trees.' + id, value: { ...rest, name: e.name, size: t.scale, shed: t.shed, ...(crown ? { crown } : {}), ...(blobs?.length ? { blobs } : {}) } }, { op: 'remove', id: eid }, { op: 'add', entity: d }], { label: `Make ${e.name} your own` }); void ops; } catch (err) { toast(err); return null; } D.enter(id); return id;
  };
  D.destroy = () => {
    if (!D.open) return; const id = D.id, name = doc.name, used = store.list().filter((e) => e.kind === TREE + id); D.exit(true);
    try { store.apply([...used.map((e) => ({ op: 'remove', id: e.id })), { op: 'set', id: 'world', path: 'trees.' + id, value: null }], { label: `Delete the tree ${name}` }); toast(used.length ? `${name} is gone, with the ${used.length} planted` : `${name} is gone`, { undo: true, icon: 'delete' }); } catch (err) { toast(err); } ctx.onMode?.();
  };
  D.reseed = () => { if (change({ seed: 1 + Math.floor(Math.random() * 9998) }, 'Another seed')) { store.mark(); render(); } };
  // the world changed under the bench (undo, redo, Claude): take the tree as the world now has it
  store.on((ch) => {
    if (!D.open || mine) return; if (!store.doc.trees?.[D.id]) { D.exit(true); ctx.onMode?.(); return; }
    if (ch.all || ch.ops.some((o) => o.id === 'world' && o.path === 'trees.' + D.id)) { doc = clone(store.doc.trees[D.id]); nameIn.value = doc.name; ageIn.value = doc.age; stand(); render(); }
  });
  D.key = (name) => { if (name === 'focus') frame(); else if (name === 'menu') D.exit(); };
  // a tap while a crown is being painted puts a cloud there, on the plane through the trunk that faces the view; a tap on a cloud takes it away
  D.tap = (x, y) => {
    if (D.part !== 'crown' || doc.crown !== 'painted') return; const r = E.rayAt(x, y), k = doc.size, o = r.origin.map((v) => v / k), n = [Math.sin(E.cam.yaw), 0, Math.cos(E.cam.yaw)], d = r.dir[0] * n[0] + r.dir[2] * n[2], list = doc.blobs || [];
    const on = list.findIndex(([a, b, c, q]) => { const w = [a - o[0], b - o[1], c - o[2]], t = w[0] * r.dir[0] + w[1] * r.dir[1] + w[2] * r.dir[2]; return t > 0 && Math.hypot(w[0] - r.dir[0] * t, w[1] - r.dir[1] * t, w[2] - r.dir[2] * t) < q; });
    if (on >= 0) { if (list.length < 2) { toast('A painted crown keeps at least one cloud', { kind: 'warn', id: 'bench' }); return; } change({ blobs: list.filter((_, i) => i !== on) }, 'Take a cloud away'); store.mark(); render(); return; }
    if (Math.abs(d) < 1e-3) return; const t = -(o[0] * n[0] + o[2] * n[2]) / d, p = [o[0] + r.dir[0] * t, o[1] + r.dir[1] * t, o[2] + r.dir[2] * t]; if (t <= 0 || p[1] < 0.3 || list.length >= 24) return; change({ blobs: [...list, [...p, round]] }, 'Paint a cloud'); store.mark(); render();
  };
  D.show = (part) => { if (!PARTS[part]) return; D.part = part; showClouds(); render(); };
  D.about = () => ` The person has the tree "${D.id}" ("${doc.name}", ${SPECIES[doc.species].label.toLowerCase()}, ${doc.age} years) open on the bench, looking at ${PARTS[D.part].label.toLowerCase()}. A request is about that tree unless it says otherwise: set trees.${D.id} again with your changes.`;

  // ---------------------------------------------------------------------------------------------- pictures for the shelf
  // a tree by itself, grown for the picture and let go of afterwards
  async function shoot(tree, size, level) { const G = await E.withGrove(), P = await G.portrait(tree.doc, level); try { return await E.snapshot(P.group, { size, yaw: 0.5, pitch: 0.10, background: [0.80, 0.84, 0.86], focus: { center: [0, P.tall * 0.5, 0], radius: Math.max(P.r * 0.94, P.tall * 0.52) } }); } finally { P.dispose(); } }
  async function pictureOf(over) { const d = repairTree({ ...clone(doc), ...over }).doc, key = JSON.stringify(d); if (pics.has(key)) return pics.get(key); const url = await shoot(treeOf(TREE + 'it', {}, { it: d }), 144, 1); pics.set(key, url); if (pics.size > 160) pics.delete(pics.keys().next().value); return url; }
  function later() { clearTimeout(picT); picRun++; picT = setTimeout(async () => { const run = picRun; for (const t of [...$('shelf').querySelectorAll('button[data-pic]')]) { while (V?.growing() && run === picRun && D.open) await new Promise((r) => setTimeout(r, 120)); if (run !== picRun || !D.open) return; if (t.querySelector('img')) continue; try { const url = await pictureOf(JSON.parse(t.dataset.pic)); if (run !== picRun || !t.isConnected) return; t.querySelector('.tile-pic')?.replaceWith(el('img', { src: url, alt: '' })); } catch (err) { console.error(err); } await new Promise((r) => setTimeout(r, 0)); } }, 500); }
  D.picture = async (kind) => { const k = cat.kinds[kind], t = k?.tree && treeOf(kind, {}, store.doc.trees); if (!t) return null; if (!k.thumb) k.thumb = await shoot(t, 256, E.LOW ? 1 : 0); return k.thumb; };
  // the shelf's group "Trees" in the studio: a way to grow one, before the ones that are there; those of the world's own are pictured as they are
  D.shelf = (box, again) => {
    const fresh = el('button', { class: 'tb btn--primary', type: 'button', id: 'newTree', title: 'Grow a tree of your own: species, age, season, crown', onclick: () => D.create() }, el('span', { data: { icon: 'add' } }), 'Grow a tree'), from = el('select', { class: 'select', id: 'fromSpecies', 'aria-label': 'Grow one of these', title: 'Which species to begin with' }, el('option', { value: '', text: 'Which\u2026' }), ...SPECIES_IDS.map((id) => el('option', { value: id, text: SPECIES[id].label })), el('optgroup', { label: 'Limbs as EZ-Tree grows them' }, ...Object.entries(EZ_PRESETS).map(([k, P]) => el('option', { value: 'ez ' + k, text: P.name }))));
    from.addEventListener('change', () => { const v = from.value; if (v.startsWith('ez ')) D.create({ species: null, seed: null, ez: v.slice(3) }); else if (v) D.create({ species: v }); }); const row = el('div', { class: 'wide', style: 'display: grid; grid-template-columns: max-content minmax(0, 1fr); gap: 8px' }, fresh, from); mountIcons(row); box.prepend(row);
    const bare = Object.entries(cat.kinds).filter(([, k]) => k.tree && !k.thumb).map(([kind]) => kind); if (bare.length && !D.picturing) { D.picturing = true; (async () => { for (const kind of bare) { try { await D.picture(kind); } catch (err) { console.error(err); if (cat.kinds[kind]) cat.kinds[kind].thumb = ''; } } D.picturing = false; if (!D.open) again?.(); })(); }
  };

  // ---------------------------------------------------------------------------------------------- panels
  const brief = { species: () => SPECIES[doc.species].label, age: () => `${doc.age} years`, season: () => doc.season, crown: () => (SHAPED.has(SPECIES[doc.species].habit) ? (doc.crown === 'own' ? 'its own' : CROWNS[doc.crown].label.toLowerCase()) : 'its own'), habit: () => (['lean', 'gnarl', 'angle', 'taper'].every((k) => doc[k] === 1) && !doc.twist && !doc.light && !doc.weight ? 'as it grows' : 'your own'), seed: () => String(doc.seed), ez: () => (doc.ez ? Object.values(EZ_PRESETS).find((P) => JSON.stringify(P.ez) === JSON.stringify(doc.ez))?.name.toLowerCase() || 'your own' : 'not used') };
  function renderParts() { $('count').textContent = 'tree'; $('tree').replaceChildren(...Object.entries(PARTS).map(([id, p]) => el('li', { class: `part${id === D.part ? ' sel' : ''}`, data: { part: id } }, el('button', { class: 'row', type: 'button', onclick: () => D.show(id) }, el('span', { data: { icon: p.icon } }), el('b', { text: p.label }), el('small', { text: brief[id]() }))))); mountIcons($('tree')); }
  const status = () => { for (const li of $('tree').querySelectorAll('li.part')) { const s = li.querySelector('small'); if (s && brief[li.dataset.part]) s.textContent = brief[li.dataset.part](); } };
  const tile = (label, pressed, patch, why, src) => el('button', { type: 'button', title: why || label, 'aria-pressed': !!pressed, onclick: () => { if (change(patch, `${PARTS[D.part].label}: ${label}`)) { store.mark(); if (D.part === 'species' || D.part === 'ez') frame(); render(); } }, ...(src ? {} : { data: { pic: JSON.stringify(patch) } }) }, src ? el('img', { src, alt: '', loading: 'lazy' }) : el('div', { class: 'tile-pic tile-pic--dark' }, el('span', { data: { icon: PARTS[D.part].icon } })), el('span', { text: label }));
  function renderShelf() {
    const part = D.part, S = SPECIES[doc.species], box = $('shelf'), has = (o) => Object.entries(o).every(([k, v]) => doc[k] === v); let tiles = [];
    if (part === 'species') tiles = SPECIES_IDS.map((id) => { const b = tile(SPECIES[id].label, id === doc.species, { species: id, age: SPECIES[id].age, season: SPECIES[id].season, ...(id === 'cherry' ? { shed: 14 } : { shed: 0 }) }, SPECIES[id].about, cat.kinds[TREE + id]?.thumb); b.dataset.species = id; return b; });
    else if (part === 'age') tiles = [4, 10, 20, 35, 60, 100].map((age) => tile(`${age} years`, Math.abs(doc.age - age) < 2, { age }));
    else if (part === 'season') tiles = TREE_FIELDS.season.options.map((season) => tile(nice(season), season === doc.season, { season }));
    else if (part === 'crown') tiles = SHAPED.has(S.habit) ? [tile('Its own', doc.crown === 'own', { crown: 'own' }), ...Object.entries(CROWNS).filter(([k]) => k !== 'painted').map(([k, c]) => tile(c.label, doc.crown === k, { crown: k })), tile('Painted', doc.crown === 'painted', { crown: 'painted', blobs: doc.blobs?.length ? doc.blobs : [[0, S.tall * 0.72, 0, S.wide * 0.42], [S.wide * 0.5, S.tall * 0.55, 0, S.wide * 0.3], [-S.wide * 0.52, S.tall * 0.5, 0.2, S.wide * 0.28]] }, 'Put clouds where the crown is to grow')] : [el('div', { class: 'wide empty empty--line' }, el('strong', { class: 'empty-title', text: 'Grown by rule' }), el('p', { text: `A ${S.label.toLowerCase()} has no crown to fill: its branches follow one another by rule. Change its habit instead.` }))];
    else if (part === 'habit') tiles = HABITS.map(([label, o]) => { const all = { lean: 1, gnarl: 1, twist: 0, taper: 1, angle: 1, light: 0, weight: 0, height: 1, spread: 1, ...o }; return tile(label, has(all), all); });
    else if (part === 'ez') { const row = el('div', { class: 'wide', style: 'display: flex; flex-wrap: wrap; gap: 8px' }, el('button', { class: 'tb', type: 'button', id: 'ezOpen', title: 'A settings file saved at eztree.dev', onclick: () => ezFile.click() }, el('span', { data: { icon: 'folder' } }), 'Open a file'), ...(doc.ez ? [el('button', { class: 'tb btn--quiet', type: 'button', id: 'ezSave', title: 'The settings, as EZ-Tree reads them', onclick: () => ezSave() }, el('span', { data: { icon: 'download' } }), 'Save')] : [])); tiles = [row, tile('As its species grows', !doc.ez, { ez: null }), ...Object.entries(EZ_PRESETS).map(([k, P]) => { const b = tile(P.name, doc.ez && JSON.stringify(P.ez) === JSON.stringify(doc.ez), { ez: P.ez, seed: P.seed, species: P.species, season: SPECIES[P.species].season === 'spring' ? 'summer' : SPECIES[P.species].season, age: 100, shed: 0 }); b.dataset.ez = k; return b; })]; }
    else if (part === 'seed') tiles = Array.from({ length: 8 }, (_, i) => { const seed = 1 + ((doc.seed * 7 + i * 131) % 9998); return tile(i ? String(seed) : `${doc.seed}, this one`, !i, { seed: i ? seed : doc.seed }); });
    $('shelfTabs').replaceChildren(el('button', { type: 'button', text: PARTS[part].tab, role: 'tab', 'aria-pressed': true })); $('shelfFindRow').hidden = true; $('shelfNone').hidden = true; box.replaceChildren(...tiles); mountIcons(box); later();
  }
  const names = { crown: { own: 'Its own', ...Object.fromEntries(Object.entries(CROWNS).map(([k, c]) => [k, c.label])) } };
  const pick = (label, f, value, set, say) => { const id = 'gp' + label.replace(/\W/g, ''), s = el('select', { id }, ...f.options.map((o) => el('option', { value: o, text: say?.[o] || nice(o), selected: o === value }))); s.addEventListener('change', () => set(s.value, true)); return el('div', { class: 'f' }, el('label', { for: id, text: label }), s); };
  // ---- EZ-Tree's own numbers, a part of the tree at a time
  const EZ_PARTS = { whole: 'The whole tree', trunk: 'Trunk', boughs: 'Boughs', branches: 'Branches', twigs: 'Twigs', leaves: 'Leaves', trellis: 'Trellis' }; let ezPart = 'whole'; const ezGet = (o, p) => p.split('.').reduce((q, k) => q?.[k], o), ezPut = (p, v) => { const o = clone(doc.ez || {}), k = p.split('.'); let q = o; for (let i = 0; i < k.length - 1; i++) q = q[k[i]] ||= {}; q[k.at(-1)] = v; return o; };
  const ezFile = el('input', { type: 'file', id: 'ezFile', accept: '.json,application/json', hidden: true }); document.body.append(ezFile); ezFile.addEventListener('change', async () => { const f = ezFile.files?.[0]; ezFile.value = ''; if (f) D.readEz(f); });
  D.readEz = async (f) => { try { if (f.size > 4e5) throw new Error('It is larger than such settings are'); const j = JSON.parse(await f.text()), g = j.options || j; if (!g || typeof g !== 'object' || !g.branch) throw new Error('There are no branches in it: it should be a file saved at eztree.dev'); const leaf = String(g.leaves?.type || '').toLowerCase(), species = LEAVES[leaf] || doc.species, r = repairTree({ ...clone(doc), seed: undefined, ez: g, species, age: 100 }); if (change({ ez: r.doc.ez, seed: r.doc.seed, species, age: 100, shed: 0, name: f.name.replace(/\.json$/i, '').slice(0, 60) || doc.name }, 'Open an EZ-Tree')) { nameIn.value = doc.name; store.mark(); frame(); render(); toast(r.problems[0]?.message || 'Its leaves and bark are the nearest we have', { title: 'Opened', kind: r.problems.length ? 'warn' : 'good' }); } } catch (e) { toast(String(e.message).slice(0, 200), { kind: 'bad', title: 'That file could not be opened' }); } };
  const ezSave = async () => { const r = await saveFile(`${doc.name}.json`, JSON.stringify({ ...fullEz(doc.ez), seed: doc.seed }, null, 2)); if (!r.ok && r.why !== 'declined') toast(r.why, { kind: 'warn' }); };
  function ezRows() {
    const by = el('p', { class: 'hint' }, 'The way of growing is that of ', el('a', { href: 'https://www.eztree.dev/', target: '_blank', rel: 'noopener noreferrer', text: 'EZ-Tree' }), ' by Daniel Greenheck (MIT). Leaves, bark, wind and seasons are ours.'); if (!doc.ez) return [el('p', { class: 'none', text: 'Another way to grow limbs, with a number for everything. Choose one on the shelf to begin with.' }), by];
    const F = fullEz(doc.ez), sel = el('select', { id: 'ezPart' }, ...Object.entries(EZ_PARTS).map(([k, t]) => el('option', { value: k, text: t, selected: k === ezPart }))); sel.addEventListener('change', () => { ezPart = sel.value; renderInspect(); }); const rows = [el('div', { class: 'f' }, el('label', { for: 'ezPart', text: 'Part' }), sel)], L = F.branch.levels;
    if (ezPart === 'whole') rows.push(pick('Kind', { options: ['deciduous', 'evergreen'] }, F.type, (v) => { if (change({ ez: ezPut('type', v) }, 'Kind of limbs')) store.mark(); }, { deciduous: 'Broad: it goes on from every end', evergreen: 'Mast: shorter towards the top' })); if (ezPart === 'trellis') rows.push(field('A trellis it holds on to', { t: 'bool' }, !!F.trellis.enabled, (v) => { if (change({ ez: ezPut('trellis.enabled', v) }, 'Trellis')) { store.mark(); renderInspect(); } }));
    for (const [p, name, min, max, st, unit, part] of EZ_FIELDS) { if (part !== ezPart || (part === 'trellis' && !F.trellis.enabled) || (part === 'branches' && L < 2) || (part === 'twigs' && L < 3) || (part === 'boughs' && L < 1)) continue; const r = field(name, { t: 'num', min, max, step: st, unit }, ezGet(F, p), (v, done) => { if (change({ ez: ezPut(p, v) }, `${EZ_PARTS[part]}: ${name.toLowerCase()}`, 'ez.' + p) && done) store.mark(); }); r.dataset.path = 'ez.' + p; rows.push(r); } if (rows.length < 2) rows.push(el('p', { class: 'hint', text: 'It does not branch so often: see Times it branches, under The whole tree.' })); rows.push(by); return rows;
  }
  function renderInspect() {
    const S = SPECIES[doc.species], rows = []; if (D.part === 'species') rows.push(el('p', { class: 'none', id: 'treeAbout', text: S.about }), el('p', { class: 'hint', text: `Full-grown it is about ${Math.round(S.tall * 10) / 10} m tall and ${Math.round(S.wide * 20) / 10} m across.` })); else if (HINT[D.part]) rows.push(el('p', { class: 'none', text: HINT[D.part] }));
    for (const [legend, keys] of PARTS[D.part].fields) { const use = keys.filter((k) => (k !== 'stone' || S.habit === 'pads') && (k !== 'crown' || SHAPED.has(S.habit)) && (k !== 'shed' || S.leaf)); if (use.length) rows.push(el('fieldset', {}, el('legend', { class: 'cap', text: legend }), ...use.map((k) => { const f = TREE_FIELDS[k], set = setter(k, `${f.label} of ${doc.name}`), row = f.t === 'pick' ? pick(f.label, f, doc[k], set, names[k]) : field(f.label, f, doc[k], set); row.dataset.path = k; return row; }))); }
    if (D.part === 'ez') rows.push(...ezRows());
    if (D.part === 'crown' && doc.crown === 'painted') rows.push(el('fieldset', {}, el('legend', { class: 'cap', text: 'Painting' }), el('p', { class: 'hint', text: `Tap beside the tree to put a cloud there, or on a cloud to take it away. ${doc.blobs?.length || 0} of 24.` }), field('Size of the next', { t: 'num', min: 0.2, max: 4, step: 0.05, unit: 'm' }, round, (v) => { round = v; })));
    const used = store.list().filter((e) => e.kind === TREE + D.id).length; rows.push(el('div', { class: 'cluster' }, el('button', { class: 'tb btn--danger', type: 'button', id: 'treeDelete', text: 'Delete this tree', title: used ? `Also removes the ${used} planted` : 'Removes it from this world', onclick: () => D.destroy() }))); $('insp').replaceChildren(...rows); mountIcons($('insp'));
  }
  function render() { if (!D.open) return; renderParts(); renderShelf(); if (!$('insp').contains(document.activeElement) || document.activeElement.tagName === 'SELECT') renderInspect(); ctx.refresh?.(); }
  Object.assign(D, { render, frame, doc: () => doc, grove: () => V, tree: () => T }); return D;
}

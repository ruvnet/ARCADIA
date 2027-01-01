// The character designer: one character of the world, stood on the bench and changed section by section.
// A character is a short document (engine/character/): build, face, hair, outfit, what is worn, abilities. Each section has a row
// in the list, a shelf of choices with pictures, and sliders in the inspector. The figure on the bench is the real thing: the same
// body, skeleton and clips the game will use. Every change is one command on the world's store (characters.<id>, set whole), so
// the studio's undo takes it back and Claude designs through the same door. What is designed is a figure kind: place it and it is
// played, or plays itself, by the abilities it was given.
//
//   const designer = createDesigner({ E, store, scene, cat, el, $, field, toast, addKind, refresh, onMode, modelPicture });
//   designer.create(doc?)   designer.enter(id)   designer.exit()   designer.open   designer.picture(kind)
import { PARTS, EXTRA_FIELDS, WEAR, PRESETS, preset, randomCharacter, newCharacter, repairCharacter, setPath, characterModel, characterComps } from '../engine/character/character.js';
import { createBody } from '../engine/figure/body.js';
import { createPlayer, has as hasClip } from '../engine/figure/anim.js';
import { buildModel, clone } from '../engine/model/index.js';
import { fromBuilt } from '../engine/render/geometry.js';
import { FIGURE } from '../engine/world.js';
import { mountIcons } from './ui/icons.js';
import { createManeMaker } from './mane.js';
import { save as saveFile } from './files.js';
import { lifeRows, lifeBrief, lifeTiles, moveAsk, MOVES as LIFE_MOVES, TAB as LIFE, CSS as LIFE_CSS } from './lifelike.js';
import { newLook, anyLook } from '../engine/character/look.js';

const getPath = (o, path) => path.split('.').reduce((x, k) => (x == null ? undefined : x[k]), o);
const nice = (v) => String(v).replace(/^./, (c) => c.toUpperCase());
// what each section's shelf offers: the field its tiles choose, and which of the character's two models shows the choice
const SHELF = { face: { path: 'face.eyes', part: 'head' }, hair: { path: 'hair.style', part: 'head' }, outfit: { path: 'outfit.top', part: 'body' } };
const ROLES = [['Player', 'player', { 'abilities.role': 'player' }], ['Wanders', 'bot', { 'abilities.role': 'bot', 'abilities.bot': 'wander' }], ['Patrols', 'bot', { 'abilities.role': 'bot', 'abilities.bot': 'patrol' }], ['Chases', 'bot', { 'abilities.role': 'bot', 'abilities.bot': 'chase' }], ['Guards', 'bot', { 'abilities.role': 'bot', 'abilities.bot': 'guard' }], ['Stands', 'character', { 'abilities.role': 'stand' }]];
const MOVES = [['idle', 'Stand'], ['walk', 'Walk'], ['run', 'Run'], ['wave', 'Wave'], ['cheer', 'Cheer']];
const CSS = `
#cbench { position: fixed; z-index: var(--z-overlay); left: 8px; right: 8px; top: calc(var(--bar-h) + var(--space-8)); width: fit-content; margin-inline: auto; display: none; flex-wrap: nowrap; justify-content: center; gap: var(--space-4); }
body.designing #cbench { display: flex; }
#cbench > * { flex: none; }
@media (min-width: 900px) { #cbench { left: calc(var(--rail-w, 0px) + var(--size-side) + 8px); right: calc(var(--size-side) + 8px); } }      /* on a wide screen the bar keeps to the view, between the two columns */
body.designing :is(#bPlay, #acts, #hudLookBox) { display: none !important; }
body.designing #bMenu { visibility: hidden; }
#cbench > #cbenchName { width: 9.5em; min-width: 3em; flex: 0 1 auto; height: var(--size-control); border-color: transparent; background: none; font: var(--type-body-strong); font-size: var(--fs-field, var(--fs-3)); }
#cbenchName:hover { border-color: var(--line-2); background: var(--well); }
#cbenchDone { min-height: var(--size-control); }
body.designing #shelf { --tile-min: 68px; }
.tree > li.part > .row > [data-icon] { color: var(--text-2); }
#insp .extra > header > strong { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
#cbenchMove { display: none; width: auto; }
/* five buttons need a wide view: where it is narrower the same choice is one list, and narrower still the bar sheds its labels */
@media (max-width: 1379.98px) { #cbench > [data-move] { display: none; } #cbenchMove { display: block; } }
@media (max-width: 1099.98px) { #cbench > #cbenchName { width: 5.2em; } #cbench > .tool > .lbl, #cbench > .toolbar-sep, #cbenchFrame { display: none; } }
`;

export function createDesigner(ctx) {
  const { E, store, scene, cat, el, $, field, toast } = ctx, { THREE, stage, mats } = E.three;
  const D = { open: false, id: null, part: 'body', move: 'idle' };
  let doc = null, body = null, was = null, mine = false, n = 0, fineT = 0, phase = 0, moved = 0, pics = new Map(), picRun = 0, picT = 0, maker = null;
  const anim = createPlayer({ idle: 'hero_idle', walk: 'hero_walk', run: 'hero_run' });
  document.head.append(el('style', { text: CSS + LIFE_CSS }));

  // ---------------------------------------------------------------------------------------------- the bar over the bench
  const nameIn = el('input', { id: 'cbenchName', class: 'input', 'aria-label': 'Character name', maxlength: 80, spellcheck: 'false' });
  const can = MOVES.filter(([m]) => m === 'idle' || m === 'walk' || m === 'run' || hasClip(m)), setMove = (m) => { D.move = m; moved = E.time; for (const b of moves) b.setAttribute('aria-pressed', b.dataset.move === m);
    // (a movement of the Moves section that the bar has no button for is named in its list while it is shown; the shelf and the section mark it too)
    moveSel.querySelector('[data-more]')?.remove(); if (!can.some(([id]) => id === m)) moveSel.append(el('option', { value: m, text: LIFE_MOVES.flatMap(([, l]) => l).find(([id]) => id === m)?.[1] || m, data: { more: '1' } })); moveSel.value = m;
    if (D.part === 'moves') for (const b of document.querySelectorAll('#shelf button[data-option], #insp [data-play]')) b.setAttribute('aria-pressed', String((b.dataset.option || b.dataset.play) === m)); };
  const moves = can.map(([m, label]) => el('button', { class: 'tool', type: 'button', text: label, 'aria-pressed': m === 'idle', data: { move: m }, onclick: () => setMove(m) }));
  const moveSel = el('select', { id: 'cbenchMove', class: 'select', 'aria-label': 'What they are doing' }, ...can.map(([m, label]) => el('option', { value: m, text: label }))); moveSel.addEventListener('change', () => setMove(moveSel.value));      // the same choice as one list, where there is no room for five buttons
  const bar = el('div', { id: 'cbench', class: 'toolbar glass', role: 'toolbar', 'aria-label': 'The character on the bench' },
    el('button', { class: 'tool', id: 'cbenchBack', type: 'button', title: 'Back to the world', onclick: () => D.exit() }, el('span', { data: { icon: 'back' } }), el('span', { class: 'lbl', text: 'World' })),
    el('span', { class: 'toolbar-sep' }), nameIn, el('span', { class: 'toolbar-sep' }), ...moves, moveSel, el('span', { class: 'toolbar-sep' }),
    el('button', { class: 'tool', id: 'cbenchDice', type: 'button', title: 'Surprise me: someone new', 'aria-label': 'Surprise me', onclick: () => D.surprise() }, el('span', { data: { icon: 'dice' } })),
    el('button', { class: 'tool', id: 'cbenchFrame', type: 'button', title: 'See all of them (F)', 'aria-label': 'See all of them', onclick: () => frame() }, el('span', { data: { icon: 'focus' } })),
    el('button', { class: 'tb btn--primary', id: 'cbenchDone', type: 'button', text: 'Done', title: 'Back to the world with the character as they are', onclick: () => D.exit() }));
  mountIcons(bar); E.canvas.after(bar);
  nameIn.addEventListener('change', () => { const v = nameIn.value.trim().slice(0, 80) || 'Someone'; nameIn.value = v; change({ name: v }, 'Rename the character'); });

  // ---------------------------------------------------------------------------------------------- the figure on the bench
  // a rough build at once on every change; the fine one is asked for when the hand rests
  // (a lifelike character, engine/figure/lifelike.js: the body the open kit shapes from its look. The kit is fetched the first time; until it is here, and if it cannot be had, the sculpted body stands in)
  const lifelike = () => (doc?.lifelike?.on && !E.lifelike.failed ? doc.lifelike : null), headOf = () => (body.made ? body.made.head : E.people.about(who)?.face || { center: [0, body.rig.height * 0.93, 0], radius: 0.12 }); let who = null;
  // A face that is like a real one wants light on it: somebody lifelike stands turned towards the sun, and is looked at from a little to the side of it. (The view goes round with them.)
  let turn = 0; const sunward = () => +(Math.atan2(E.three.U.sunDir.value.x, E.three.U.sunDir.value.z) - 0.25).toFixed(3), faces = (t) => { if (t === turn) return; const side = (v) => (v ? -1 : 1); E.cam.yaw += t - turn + (side(t) - side(turn)) * 0.38; turn = t; };
  function stand(draft = true) {
    body?.destroy(); clearTimeout(fineT); const L = lifelike(); who = L ? E.lifelike.now(L) : null; faces(who ? sunward() : 0);
    if (who) { body = createBody(E, { person: who, parent: stage, draft: true }); return; }
    body = createBody(E, { made: { doc, models: store.doc.models }, parent: stage, draft }); if (draft) fineT = setTimeout(() => { if (D.open && body?.made) body.made.refine(); }, 380);
    if (L) E.lifelike.want(L).then(() => { if (D.open && lifelike() && !who) { stand(); frame(); render(); } }, () => { if (D.open) { toast('The lifelike body could not be fetched, so the sculpted one stands in.', { kind: 'warn', id: 'bench' }); render(); } });
  }
  E.onDraw((dt) => {
    if (!D.open || !body) return; if (who) faces(sunward());
    const amp = D.move === 'walk' ? 0.62 : D.move === 'run' ? 1.3 : 0; if (amp) phase += dt * (6 + (amp * 4) * 1.9);
    if (amp || D.move === 'wave' || D.move === 'cheer') E.stir();      // (someone shown moving is something happening: engine.js, 'a still picture sharpens')
    const J = anim.pose(dt, { amp, phase, act: D.move === 'wave' || D.move === 'cheer' ? D.move : null });
    if (who && E.lifelike.moving) { J.ask = moveAsk(D.move, E.time - moved); J.askDt = dt; if (D.move !== 'idle') E.stir(); }      // (somebody lifelike shows the movements of the Kawabe page: studio/lifelike.js MOVES)
    body.place(0, 0, 0, turn); body.pose(J, amp);
  });
  const hidden = () => { const H = Math.max(1, E.canvas.clientHeight), top = Math.min(0.3, (bar.getBoundingClientRect().bottom + 6) / H); if (matchMedia('(min-width: 900px)').matches) return [top, 0]; const p = document.querySelector('.panel.open'); return [top, p ? Math.max(0, Math.min(0.62, (H - p.getBoundingClientRect().top) / H)) : 0.09]; };
  // (a lifelike stance leans: the middle of the head as it is now, and not as it is at rest)
  const headNow = (at) => { const i = who && body.bones ? body.bones.findIndex((b) => b.name === 'head') : -1, inv = i >= 0 && E.people.inverses?.(who)?.[i]; if (!inv) return at; body.root.updateMatrixWorld(true); const v = new THREE.Vector3(...at).applyMatrix4(inv).applyMatrix4(body.bones[i].matrixWorld); return [v.x, v.y, v.z].every(Number.isFinite) ? [v.x, v.y, v.z] : at; };
  // see all of them, or (near: true) the head and shoulders, between the toolbar and whatever sheet is open
  function frame(near = D.part === 'face' || D.part === 'hair') {
    if (!body) return; const head = headOf(), tall = body.rig.height * (0.92 + 0.12 * body.rig.head), [top, bottom] = hidden(), th = Math.tan(E.cam.fov / 2), asp = E.canvas.clientWidth / Math.max(1, E.canvas.clientHeight);
    const c = near ? headNow(head.center) : [0, tall / 2, 0], r = near ? head.radius * 1.9 : Math.max(0.3, tall * 0.56), dist = Math.max(0.2, r / (th * Math.min(1 - top - bottom, asp)) * 1.08);
    Object.assign(E.cam, { tx: c[0], ty: c[1] + (top - bottom) * dist * th / Math.max(0.35, Math.cos(E.cam.pitch)), tz: c[2], dist });
  }

  // one change: to the working document, then to the world as one command (with the figures already placed, when it is what
  // they can do that changed), then to the bench. patch: { path: value } or { name }.
  function change(patch, label, merge) {
    const next = clone(doc), abilities = Object.keys(patch).some((p) => p.startsWith('abilities.'));
    for (const [p, v] of Object.entries(patch)) { if (p === 'name') next.name = v; else if (p === 'extras') next.extras = v; else setPath(next, p, v); }
    const fixed = repairCharacter(next).doc, ops = [{ op: 'set', id: 'world', path: 'characters.' + D.id, value: fixed }];
    const takes = patch['abilities.role'] === 'player' ? othersPlayed(D.id) : []; if (abilities) ops.push(...followOps(fixed, takes));
    const before = doc; doc = clone(fixed);      // (whoever redraws these panels while the world takes the change in sees the character as it now is)
    try { mine = true; store.apply(ops, { label, merge: merge ? `character:${D.id}:${merge}` : undefined }); if (takes.length && store.list().some((e) => e.kind === FIGURE + D.id)) said(fixed, takes); } catch (err) { doc = before; toast(err); render(); return false; } finally { mine = false; }
    doc = clone(store.doc.characters[D.id]); stand(); later(); status(); return true;
  }
  // figures of this character already in the world take up what it can now do; only one thing in a world is the player. Whoever is made the player by hand takes over from the one who was (takes)
  const othersPlayed = (id) => store.list().filter((e) => e.c?.player && e.kind !== FIGURE + id), said = (ch, was) => toast(`${was[0].name || 'The one before'} stands by.`, { title: `You play as ${ch.name} now`, icon: 'character', undo: true });
  function followOps(ch, takes = []) {
    const comps = characterComps(ch), out = [], here = store.list().some((x) => x.kind === FIGURE + D.id); let player = !takes.length && othersPlayed(D.id).length > 0; if (here) for (const e of takes) out.push({ op: 'set', id: e.id, path: 'c.player', value: null });
    for (const e of store.list().filter((x) => x.kind === FIGURE + D.id)) {
      for (const k of ['walk', 'health', 'bot', 'talk']) if (JSON.stringify(e.c?.[k] ?? null) !== JSON.stringify(comps[k] ?? null)) out.push({ op: 'set', id: e.id, path: 'c.' + k, value: comps[k] ?? null });
      const want = !!comps.player && !player; if (want) player = true; if (!!e.c?.player !== want) out.push({ op: 'set', id: e.id, path: 'c.player', value: want ? {} : null });
    }
    return out;
  }
  const setter = (path, label) => (value, done) => { if (change({ [path]: value }, label, path) && done) store.mark(); };

  // ---------------------------------------------------------------------------------------------- in and out
  D.enter = (id) => {
    const ch = store.doc.characters[id]; if (!ch) { toast('That character is no longer in this world', { kind: 'warn' }); return; }
    if (D.open) D.exit(true);
    was = { cam: { ...E.cam }, fog: E.look.fog, dof: E.look.dof, hour: E.hour, near: E.nearMin };
    scene.select(null); scene.holdModels(true); scene.orbit = { min: 0.25, max: 40, low: -0.6, floor: -1 }; E.nearMin = 0.02;
    doc = clone(ch); D.id = id; D.open = true; D.part = 'body'; setMove('idle'); nameIn.value = doc.name;
    E.bench(true); E.look.fog = 0; E.look.dof = 0; E.setHour(10.6, true); document.body.classList.add('designing');
    stand(); Object.assign(E.cam, { yaw: turn ? turn - 0.38 : 0.38, pitch: 0.1 }); frame(false); render(); ctx.onMode?.();
  };
  D.exit = (quiet) => {
    if (!D.open) return; clearTimeout(fineT); clearTimeout(picT); picRun++; const id = D.id, kind = FIGURE + id;
    body?.destroy(); body = null; who = null; turn = 0; D.open = false; D.id = null; doc = null;
    E.bench(false); document.body.classList.remove('designing'); scene.orbit = null; E.nearMin = was.near;
    Object.assign(E.cam, was.cam); E.look.fog = was.fog; E.look.dof = was.dof; E.setHour(was.hour, true); scene.holdModels(false);
    if (cat.kinds[kind]) cat.kinds[kind].thumb = null;
    if (!quiet) { if (store.doc.characters[id] && !store.list().some((e) => e.kind === kind)) stood(id, kind); ctx.onMode?.(); }      // someone nobody has placed yet is stood where the view is
  };
  function stood(id, kind) { ctx.addKind?.(kind); const ch = store.doc.characters[id], was = ch?.abilities.role === 'player' ? othersPlayed(id) : []; if (!was.length || !store.list().some((e) => e.kind === kind)) return; try { store.apply(was.map((e) => ({ op: 'set', id: e.id, path: 'c.player', value: null })), { label: 'Play as ' + ch.name }); said(ch, was); } catch (err) { toast(err); } }
  D.create = (from) => {
    let i = 1; while (store.doc.characters['person-' + i]) i++; const id = 'person-' + i, ch = from ? clone(from) : newCharacter('Person ' + i);
    if (store.list().some((e) => e.c?.player) && !from) ch.abilities.role = 'bot';      // a world that has its player gets company
    try { store.apply([{ op: 'set', id: 'world', path: 'characters.' + id, value: ch }], { label: from ? `New character from ${ch.name}` : 'New character' }); } catch (err) { toast(err); return null; }
    D.enter(id); return id;
  };
  D.destroy = () => {
    if (!D.open) return; const id = D.id, name = doc.name, used = store.list().filter((e) => e.kind === FIGURE + id);
    D.exit(true);
    try { store.apply([...used.map((e) => ({ op: 'remove', id: e.id })), { op: 'set', id: 'world', path: 'characters.' + id, value: null }], { label: `Delete the character ${name}` }); toast(used.length ? `${name} is gone, with the ${used.length} placed` : `${name} is gone`, { undo: true, icon: 'delete' }); }
    catch (err) { toast(err); }
    ctx.onMode?.();
  };
  D.surprise = () => { if (lifelike()) { if (change({ lifelike: anyLook(doc.lifelike) }, 'Surprise me')) { store.mark(); render(); } return; } const keep = { name: doc.name, abilities: doc.abilities, extras: doc.extras }, r = randomCharacter((Math.random() * 4294967295) >>> 0, doc.name); try { mine = true; store.apply([{ op: 'set', id: 'world', path: 'characters.' + D.id, value: { ...r, ...keep } }], { label: 'Surprise me' }); } finally { mine = false; } doc = clone(store.doc.characters[D.id]); stand(); render(); store.mark(); };
  // which body: lifelike (the look is kept when it is switched off, and found again when it is switched on) or sculpted
  D.kind = (on) => { if (!!doc.lifelike?.on === !!on) return; if (change({ lifelike: on ? { ...(doc.lifelike || newLook()), on: true } : { ...doc.lifelike, on: false } }, on ? `A lifelike body for ${doc.name}` : `A sculpted body for ${doc.name}`)) { store.mark(); frame(); render(); renderInspect(); } };
  D.usePreset = (name) => { const p = preset(name); try { mine = true; store.apply([{ op: 'set', id: 'world', path: 'characters.' + D.id, value: { ...p, name: doc.name, extras: doc.extras }, }, ...followOps(p)], { label: `Start from the ${PRESETS[name].name.toLowerCase()}` }); } finally { mine = false; } doc = clone(store.doc.characters[D.id]); stand(); render(); store.mark(); };
  // the world changed under the bench (undo, redo, Claude): take the character as the world now has them
  store.on((ch) => {
    if (!D.open || mine) return;
    if (!store.doc.characters[D.id]) { D.exit(true); ctx.onMode?.(); return; }
    if (ch.all || ch.ops.some((o) => o.id === 'world' && (o.path === 'characters.' + D.id || String(o.path).startsWith('models.')))) { doc = clone(store.doc.characters[D.id]); nameIn.value = doc.name; stand(); render(); }
  });
  D.key = (name) => { if (name === 'focus') frame(); else if (name === 'menu') D.exit(); };
  // a tap on the figure opens the section for what was tapped: the face, the hair, or what is worn
  D.tap = (x, y) => {
    if (!body) return; const r = E.rayAt(x, y), h = headOf(), w = [h.center[0] - r.origin[0], h.center[1] - r.origin[1], h.center[2] - r.origin[2]], t = w[0] * r.dir[0] + w[1] * r.dir[1] + w[2] * r.dir[2], miss = Math.hypot(w[0] - r.dir[0] * t, w[1] - r.dir[1] * t, w[2] - r.dir[2] * t);
    if (miss < h.radius * 1.05) { const hitY = r.origin[1] + r.dir[1] * (t - Math.sqrt(Math.max(0, h.radius * h.radius - miss * miss))); D.show(hitY > h.center[1] + h.radius * 0.45 ? 'hair' : 'face'); return; }
    const k = -(r.origin[0] * r.dir[0] + r.origin[2] * r.dir[2]) / Math.max(1e-6, r.dir[0] * r.dir[0] + r.dir[2] * r.dir[2]), py = r.origin[1] + r.dir[1] * k, off = Math.hypot(r.origin[0] + r.dir[0] * k, r.origin[2] + r.dir[2] * k);
    if (k > 0 && off < 0.42 * body.rig.height / 1.75 && py > -0.05 && py < h.center[1]) D.show('outfit');
  };
  // (somebody lifelike has a section more, Moves, and wears armour where the others wear what was modelled here)
  const partsNow = () => { if (!lifelike()) return PARTS; const { abilities, ...rest } = PARTS; return { ...rest, outfit: { ...PARTS.outfit, label: 'Clothes' }, extras: { ...PARTS.extras, label: 'Armour', icon: 'shield' }, moves: { label: 'Moves', icon: 'play', fields: {} }, abilities }; };
  D.show = (part) => { if (!partsNow()[part]) return; const near = part === 'face' || part === 'hair', wasNear = D.part === 'face' || D.part === 'hair'; D.part = part; if (near !== wasNear) frame(near); render(); };

  // ---------------------------------------------------------------------------------------------- pictures for the shelf
  // one of the character's two models, built roughly with one thing changed, and photographed: what a tile's choice would look like
  async function pictureOf(over, part, size = 144) {
    const d = clone(doc); for (const [p, v] of Object.entries(over)) setPath(d, p, v);
    const key = part + '|' + JSON.stringify(d); if (pics.has(key)) return pics.get(key);
    const made = characterModel(d, store.doc.models), g = new THREE.Group();
    for (const p of made.parts) if (part === 'all' || p.name === part) g.add(new THREE.Mesh(fromBuilt(buildModel(p.model, { rig: made.bind, collider: false, detail: p.model.settings.detail * (part === 'all' ? 2.6 : 2.2) }).mesh), mats.sculpt));
    try { const url = await E.snapshot(g, part === 'head' ? { size, yaw: 0.42, pitch: 0.06, focus: { center: made.head.center, radius: made.head.radius * 1.75 } } : { size, yaw: 0.42, pitch: 0.1 }); pics.set(key, url); if (pics.size > 240) pics.delete(pics.keys().next().value); return url; }
    finally { for (const m of g.children) m.geometry.dispose(); }
  }
  // fill the shelf's tiles with their pictures, one at a time, giving way to whatever the person does next
  function later() { clearTimeout(picT); picRun++; picT = setTimeout(async () => { const run = picRun; for (const t of [...$('shelf').querySelectorAll('button[data-pic]')]) { if (run !== picRun || !D.open) return; if (t.querySelector('img')) continue; try { const spec = JSON.parse(t.dataset.pic), url = await pictureOf(spec.over, spec.part); if (run !== picRun || !t.isConnected) return; const im = el('img', { src: url, alt: '' }); t.querySelector('.tile-pic')?.replaceWith(im); } catch (err) { console.error(err); } await new Promise((r) => setTimeout(r, 0)); } }, 420); }
  D.picture = async (kind) => {
    const k = cat.kinds[kind], ch = k && store.doc.characters[k.character]; if (!ch) return null;
    // (somebody lifelike is photographed as they stand at rest; if their body cannot be had, as they were sculpted)
    if (!k.thumb && ch.lifelike?.on && !E.lifelike.failed) { try { const id = await E.lifelike.want(ch.lifelike), g = new THREE.Group(), b = createBody(E, { person: id, parent: g, draft: true }), h = E.people.about(id).height; try { await E.people.wear(id); k.thumb = await E.snapshot(g, { size: 256, yaw: 0.42, pitch: 0.1, focus: { center: [0, h * 0.5, 0], radius: h * 0.58 } }); } finally { b.destroy(); } } catch (err) { console.warn('no picture of the lifelike body:', err?.message || err); } }
    if (!k.thumb) { const made = characterModel(ch, store.doc.models), g = new THREE.Group(); for (const p of made.parts) g.add(new THREE.Mesh(fromBuilt(buildModel(p.model, { rig: made.bind, collider: false, detail: p.model.settings.detail * 2 }).mesh), mats.sculpt)); try { k.thumb = await E.snapshot(g, { size: 256, yaw: 0.42, pitch: 0.1 }); } finally { for (const m of g.children) m.geometry.dispose(); } }
    return k.thumb;
  };

  // ---------------------------------------------------------------------------------------------- panels
  const brief = { body: () => `${doc.build.height} m`, face: () => `${doc.face.eyes} eyes`, hair: () => doc.hair.style + (doc.hair.hat !== 'none' ? ', ' + doc.hair.hat : ''), outfit: () => doc.outfit.top === 'none' ? 'bare' : doc.outfit.top, extras: () => (doc.extras.length ? `${doc.extras.length} worn` : 'none'), abilities: () => (doc.abilities.role === 'bot' ? doc.abilities.bot : doc.abilities.role) };
  const says = (id) => (lifelike() && lifeBrief[id] ? lifeBrief[id](doc.lifelike) : brief[id]());
  function renderParts() {
    $('count').textContent = 'character';
    $('tree').replaceChildren(...Object.entries(partsNow()).map(([id, p]) => el('li', { class: `part${id === D.part ? ' sel' : ''}`, data: { part: id } }, el('button', { class: 'row', type: 'button', onclick: () => D.show(id) }, el('span', { data: { icon: p.icon } }), el('b', { text: p.label }), el('small', { text: says(id) })))));
    mountIcons($('tree'));
  }
  const tile = (label, pressed, onclick, pic, icon, title) => el('button', { type: 'button', title: title || label, 'aria-pressed': !!pressed, onclick, ...(pic ? { data: { pic: JSON.stringify(pic) } } : {}) }, el('div', { class: 'tile-pic tile-pic--dark' }, icon ? el('span', { data: { icon } }) : null), el('span', { text: label }));
  function renderShelf() {
    const part = D.part, sh = SHELF[part], box = $('shelf'), L = lifelike(), life = L && LIFE[part] ? lifeTiles(L, part) : null; let tiles = [], tab = partsNow()[part].label;
    // which body: the one sculpted here, or the lifelike one (the first two tiles of the Body shelf, whichever it is)
    const kinds = () => [['Sculpted', false, 'character', 'A body shaped here from simple forms'], ['Lifelike', true, 'body', 'A lifelike body, shaped by sliders: the open character kit of Kawabe']].map(([label, on, icon, title]) => { const b = tile(label, !!doc.lifelike?.on === on, () => D.kind(on), null, icon, title); b.dataset.kind = on ? 'lifelike' : 'sculpted'; return b; });
    if (life) { tab = life.label; tiles = life.tiles.map((t) => { const b = tile(t.label, t.on, () => { if (change({ ['lifelike.' + life.key]: t.value, ...(life.key === 'hair' && L.mane ? { 'lifelike.mane': null } : {}) }, `${life.label} of ${doc.name}: ${t.label.toLowerCase()}`)) { store.mark(); render(); } }, null, t.ink || t.pic ? null : partsNow()[part].icon); if (t.pic) b.querySelector('.tile-pic').replaceWith(el('img', { src: t.pic, alt: '' })); if (t.ink) b.querySelector('.tile-pic').style.background = `rgb(${t.ink.join(',')})`; b.dataset.option = String(t.id ?? t.value); return b; }); if (part === 'body') tiles.unshift(...kinds()); }
    else if (part === 'body') { tab = 'Start from'; tiles = Object.entries(PRESETS).map(([id, p]) => { const b = tile(p.name, false, () => D.usePreset(id), null, 'character', `Start again from the ${p.name.toLowerCase()}; the name and what is worn are kept`); b.dataset.preset = id; return b; }); tiles.unshift(...kinds()); }
    else if (sh) { const f = PARTS[part].fields[sh.path], now = getPath(doc, sh.path); tab = f.label; tiles = f.options.map((o) => { const b = tile(nice(o), o === now, () => { if (change({ [sh.path]: o }, `${f.label}: ${o}`)) { store.mark(); render(); } }, { over: { [sh.path]: o }, part: sh.part }, PARTS[part].icon); b.dataset.option = o; return b; }); }
    else if (part === 'moves') tiles = LIFE_MOVES[0][1].map(([id, label]) => { const b = tile(label, D.move === id, () => setMove(id), null, 'play'); b.dataset.option = id; return b; });
    else if (part === 'extras') { tab = 'Made here'; const ids = Object.keys(store.doc.models); tiles = ids.map((id) => { const k = cat.kinds['model:' + id], b = el('button', { type: 'button', title: `Wear or carry ${k?.label || id}`, data: { wear: id }, onclick: () => D.wear(id) }, k?.thumb ? el('img', { src: k.thumb, alt: '' }) : el('div', { class: 'tile-pic tile-pic--dark' }, el('span', { data: { icon: 'accessory' } })), el('span', { text: k?.label || id })); return b; });
      if (!ids.length) tiles = [el('div', { class: 'wide empty empty--line' }, el('strong', { class: 'empty-title', text: 'Nothing to wear yet' }), el('p', { text: 'Anything modelled in this world can be worn or carried: a hat, a sword, a pack. Model it first (Add, Made here, New model), then come back.' }))];
      else if (ctx.modelPicture && ids.some((id) => cat.kinds['model:' + id] && !cat.kinds['model:' + id].thumb)) (async () => { await null; let got = false; for (const id of ids) { const k = cat.kinds['model:' + id]; if (k && !k.thumb) { try { got = !!(await ctx.modelPicture('model:' + id)) || got; } catch { /* it keeps its plain tile */ } } } if (got && D.open && D.part === 'extras') renderShelf(); })(); }
    else if (part === 'abilities') { tab = 'When placed'; const a = doc.abilities; tiles = ROLES.map(([label, icon, patch]) => { const on = Object.entries(patch).every(([p, v]) => getPath(doc, p) === v) && (a.role !== 'bot' || patch['abilities.bot'] === a.bot || patch['abilities.role'] !== 'bot'); const b = tile(label, on, () => { if (change(patch, `When placed: ${label.toLowerCase()}`)) { store.mark(); render(); } }, null, icon); b.dataset.role = label.toLowerCase(); return b; }); }
    $('shelfTabs').replaceChildren(el('button', { type: 'button', text: tab, role: 'tab', 'aria-pressed': true }));
    box.replaceChildren(...tiles); mountIcons(box);
    if (part === 'body') (async () => { const run = ++picRun; for (const b of [...box.querySelectorAll('button[data-preset]')]) { if (run !== picRun || !D.open) return; const p = PRESETS[b.dataset.preset], key = 'preset|' + b.dataset.preset; try { let url = pics.get(key); if (!url) { const made = characterModel(p), g = new THREE.Group(); for (const q of made.parts) g.add(new THREE.Mesh(fromBuilt(buildModel(q.model, { rig: made.rig, collider: false, detail: q.model.settings.detail * 2.6 }).mesh), mats.sculpt)); try { url = await E.snapshot(g, { size: 144, yaw: 0.42, pitch: 0.1 }); } finally { for (const m of g.children) m.geometry.dispose(); } pics.set(key, url); } if (!b.isConnected) return; b.querySelector('.tile-pic')?.replaceWith(el('img', { src: url, alt: '' })); } catch (err) { console.error(err); } await new Promise((r) => setTimeout(r, 0)); } })();
    else later();
  }
  D.wear = (model) => { if (doc.extras.length >= 8) { toast('A character wears at most 8 things. Take one off first.', { kind: 'warn', id: 'bench' }); return; } const k = cat.kinds['model:' + model], size = k?.size ? Math.max(...k.size) : 0.5, wear = size > 0.9 ? 'back' : 'hand'; if (change({ extras: [...doc.extras, { model, wear, pos: [0, 0, 0], rot: [0, 0, 0], scale: size > 1.4 ? +(1.2 / size).toFixed(2) : 1 }] }, `Carry ${k?.label || model}`)) { store.mark(); render(); } };
  const hexField = (label, value, set) => { const id = 'dh' + (++n), c = el('input', { type: 'color', id, value }); c.addEventListener('input', () => set(c.value, false)); c.addEventListener('change', () => set(c.value, true)); return el('div', { class: 'f' }, el('label', { for: id, text: label }), c); };
  const any = (label, f, value, set) => f.t === 'hex' ? hexField(label, value, set) : f.t === 'pick' ? pickField(label, f, value, set) : field(label, f, value, set);
  const pickField = (label, f, value, set, names) => { const id = 'dp' + (++n), s = el('select', { id }, ...f.options.map((o) => el('option', { value: o, text: names?.[o] || nice(o), selected: o === value }))); s.addEventListener('change', () => set(s.value, true)); return el('div', { class: 'f' }, el('label', { for: id, text: label }), s); };
  function renderInspect() {
    const part = D.part, P = partsNow()[part], sh = SHELF[part], rows = [];
    const groups = part === 'body' ? [['Size', ['build.height', 'build.head', 'build.legs', 'build.arms']], ['Shape', ['build.shoulders', 'build.chest', 'build.belly', 'build.hips', 'build.bulk', 'build.hands', 'build.feet']], ['Skin', ['colors.skin']]]
      : part === 'face' ? [['Head', ['face.width', 'face.chin', 'face.ears', 'face.pointed']], ['Eyes', ['face.eyes', 'face.eyeSize', 'face.eyeGap', 'face.eyeHeight', 'colors.eyes', 'face.brows']], ['Nose and mouth', ['face.nose', 'face.mouth', 'face.blush', 'face.beard']]]
      : part === 'hair' ? [['Hair', ['hair.style', 'colors.hair']], ['Headwear', ['hair.hat', 'colors.hat']]]
      : part === 'outfit' ? [['Top', ['outfit.top', 'outfit.sleeves', 'colors.top']], ['Bottom', ['outfit.bottom', 'colors.bottom', 'outfit.shoes', 'colors.shoes']], ['Details', ['outfit.belt', 'outfit.gloves', 'outfit.neck', 'colors.trim']]]
      : part === 'abilities' ? [['When placed', ['abilities.role', 'abilities.says']], ['Moves', ['abilities.pace', 'abilities.jump', 'abilities.strike']], ['Lasts', ['abilities.hp']], ['As a bot', ['abilities.bot', 'abilities.sight', 'abilities.damage']]] : [];
    const L = lifelike(), life = L && LIFE[part];
    if (life) rows.push(...lifeRows({ el, field, look: L, part, name: doc.name, mane: (maker ||= createManeMaker({ el, toast, save: saveFile })), move: D.move, play: (m) => setMove(m), again: () => renderInspect(), set: (patch, label, merge, done) => { if (change(patch, label, merge || undefined) && done) { store.mark(); if (!merge) { renderParts(); renderShelf(); } } } }));
    else for (const [legend, paths] of groups) rows.push(el('fieldset', {}, el('legend', { class: 'cap', text: legend }), ...paths.map((p) => { const f = P.fields[p], row = any(f.label, f, getPath(doc, p), setter(p, `${f.label} of ${doc.name}`)); row.dataset.path = p; return row; })));
    if (part === 'body') { const id = 'dk' + (++n), s = el('select', { id }, el('option', { value: '0', text: 'Sculpted here', selected: !doc.lifelike?.on }), el('option', { value: '1', text: 'Lifelike', selected: !!doc.lifelike?.on })); s.addEventListener('change', () => D.kind(s.value === '1'));
      rows.unshift(el('fieldset', { data: { body: doc.lifelike?.on ? 'lifelike' : 'sculpted' } }, el('legend', { class: 'cap', text: 'Body' }), el('div', { class: 'f' }, el('label', { for: id, text: 'Kind' }), s),
        doc.lifelike?.on ? el('p', { class: 'none life-note', text: E.lifelike.failed ? 'The lifelike body could not be fetched, so the sculpted one stands in.' : !who ? 'Fetching the body\u2026' : 'A lifelike body, shaped by the sliders below: the open character kit of Kawabe, on Meta\u2019s open body. One adult body; please make nobody real with it.' }) : null)); }
    if (part === 'abilities') rows.unshift(el('p', { class: 'none', text: 'What this character can do. When one is placed in the world it is played by the person, or plays itself as a bot, as chosen here; those already placed follow.' }));
    if (part === 'extras' && !L) {
      rows.push(el('p', { class: 'none', text: doc.extras.length ? 'What this character wears and carries. Each is a model of this world riding one part of the body; change the model and it changes here.' : 'Nothing is worn yet. Pick something made in this world from the shelf to wear or carry it.' }));
      doc.extras.forEach((x, i) => {
        const k = cat.kinds['model:' + x.model], put = (key, label) => (value, done) => { const list = clone(doc.extras); list[i][key] = value; if (change({ extras: list }, `${label} of ${k?.label || x.model}`, `x${i}:${key}`) && done) store.mark(); };
        rows.push(el('div', { class: 'comp extra', data: { extra: i } }, el('header', {}, el('strong', { text: k?.label || x.model + ' (gone)' }), el('button', { class: 'x', type: 'button', text: '\u00d7', title: 'Take it off', 'aria-label': `Take off ${k?.label || x.model}`, onclick: () => { if (change({ extras: doc.extras.filter((_, j) => j !== i) }, `Take off ${k?.label || x.model}`)) { store.mark(); render(); } } })),
          pickField('Worn', EXTRA_FIELDS.wear, x.wear, put('wear', 'Where'), WEAR), field('Offset', EXTRA_FIELDS.pos, x.pos, put('pos', 'Offset')), field('Turned', EXTRA_FIELDS.rot, x.rot, put('rot', 'Turn')), field('Size', EXTRA_FIELDS.scale, x.scale, put('scale', 'Size'))));
      });
    }
    const used = store.list().filter((e) => e.kind === FIGURE + D.id).length;
    rows.push(el('div', { class: 'cluster' }, el('button', { class: 'tb btn--danger', type: 'button', id: 'characterDelete', text: 'Delete this character', title: used ? `Also removes the ${used} placed` : 'Removes them from this world', onclick: () => D.destroy() })));
    $('insp').replaceChildren(...rows); mountIcons($('insp'));
  }
  const status = () => { for (const li of $('tree').querySelectorAll('li.part')) { const s = li.querySelector('small'); if (s && brief[li.dataset.part]) s.textContent = says(li.dataset.part); } };
  function render() { if (!D.open) return; if (!partsNow()[D.part]) D.part = 'body'; renderParts(); renderShelf(); if (!$('insp').contains(document.activeElement)) renderInspect(); ctx.refresh?.(); }
  D.render = render; D.frame = frame; D.doc = () => doc; D.body = () => body;
  return D;
}

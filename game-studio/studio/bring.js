// Bring somebody of your own: a .glb of one person standing with their arms held out is given Arcadia's bones here, in this browser, and can then walk, fight and talk like everybody else.
// The work is engine/figure/bring.js in a worker (bring-worker.js). They then stand on the bench the character designer uses: as they were made, with every joint a dot that can be dragged to where it
// belongs, or walking a round, or striking. Kept, they lie in this browser (engine/figure/own.js) under a name worked out from the file itself, and the world gets a character of that name who
// is as tall and in the same colours and stands in wherever the file is not: a world stays a few lines of plain data. Whoever brings the same file again gets the same name, and the world finds them.
//
//   const bringer = createBringer({ E, store, scene, cat, el, $, field, toast, addKind, refresh, onMode, designer, own });
//   bringer.ask()      the dialog;   bringer.enter(id)   the bench again;   bringer.tiles()   for the People shelf;   bringer.about(id)   for the inspector;   bringer.bring(bytes, o)   without the dialog
import { createBody } from '../engine/figure/body.js';
import { createPlayer } from '../engine/figure/anim.js';
import { createGait } from '../engine/figure/gait.js';
import { createMover } from '../engine/figure/moves.js';
import { isOwn } from '../engine/figure/own.js';
import { mountIcons } from './ui/icons.js';

const MOST = 40, SIDES = [['R', 'left'], ['L', 'right']], ONES = [['head', 'Head'], ['neck', 'Neck'], ['chest', 'Chest'], ['hips', 'Hips']], PAIRS = [['upperArm', 'shoulder'], ['forearm', 'elbow'], ['hand', 'wrist'], ['upperLeg', 'hip'], ['lowerLeg', 'knee'], ['foot', 'ankle']];      // (R is the side at +x: somebody's own left)
const NAMES = Object.fromEntries([...ONES, ...PAIRS.flatMap(([b, n]) => SIDES.map(([s, w]) => [b + s, `${w[0].toUpperCase()}${w.slice(1)} ${n}`]))]), LINES = [['hips', 'chest'], ['chest', 'neck'], ['neck', 'head'], ...['R', 'L'].flatMap((s) => [['upperArm' + s, 'forearm' + s], ['forearm' + s, 'hand' + s], ['upperLeg' + s, 'lowerLeg' + s], ['lowerLeg' + s, 'foot' + s]])];
const CSS = `
#bbench { position: fixed; z-index: var(--z-overlay); left: 8px; right: 8px; top: calc(var(--bar-h) + var(--space-8)); width: fit-content; margin-inline: auto; display: none; flex-wrap: nowrap; justify-content: center; gap: var(--space-4); }
body.bringing #bbench { display: flex; } body.bringing #cbench { display: none !important; }
#bbench > * { flex: none; } #bbenchName { max-width: 9em; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; align-self: center; padding-inline: var(--space-8); font: var(--type-body-strong); }
@media (min-width: 900px) { #bbench { left: calc(var(--rail-w, 0px) + var(--size-side) + 8px); right: calc(var(--size-side) + 8px); } }
@media (max-width: 639.98px) { #bbenchName, #bbench > .tool > .lbl { display: none; } }
#bdots { position: fixed; inset: 0; z-index: calc(var(--z-overlay) - 1); pointer-events: none; display: none; } body.bringing #bdots.on { display: block; }
#bdots svg { position: absolute; inset: 0; width: 100%; height: 100%; overflow: visible; } #bdots line { stroke: var(--action); stroke-width: 2; opacity: .75; }
#bdots button { position: absolute; left: -16px; top: -16px; width: 32px; height: 32px; padding: 0; border: 0; background: none; pointer-events: auto; cursor: grab; touch-action: none; }
#bdots button::before { content: ""; position: absolute; inset: 9px; border-radius: 50%; border: 2px solid var(--surface-1); background: var(--action); box-shadow: 0 0 0 1px var(--line-2); }
#bdots button:is(:hover, :focus-visible, .on)::before { inset: 6px; } #bdots button.on { cursor: grabbing; }
#bdots button > span { position: absolute; left: 30px; top: 7px; padding: 1px 6px; border-radius: 3px; background: var(--surface-1); color: var(--text-1); font: var(--type-body); font-size: 12px; white-space: nowrap; display: none; } #bdots button:is(:hover, :focus-visible, .on) > span { display: block; }
#bringBar { display: grid; gap: var(--space-8); }
`;

export function createBringer(ctx) {
  const { E, store, scene, cat, el, $, toast, designer, own } = ctx, { stage } = E.three, D = { open: false, id: null, mode: 'joints', alike: true, busy: false };
  let kept = [], who = null, body = null, worker = null, waiting = null, was = null, lent = null, run = 0, t = 0, gait = null, blow = 0, sent = null; const anim = createPlayer({ idle: 'hero_idle', walk: 'hero_walk', run: 'hero_run' }), mover = createMover();
  document.head.append(el('style', { text: CSS }));

  // ---------------------------------------------------------------------------------------------- the work, away from the page
  // one thing at a time: ask({ what, ... }, say) -> what the worker gives back. Where no worker can be had the page does it itself, and stands still meanwhile
  const work = async (msg, say, give = []) => {
    if (worker === null) { try { worker = new Worker(new URL('./bring-worker.js', import.meta.url), { type: 'module' }); const ready = await new Promise((res) => { worker.onerror = () => res(false); worker.onmessage = () => res(true); worker.postMessage({ what: 'joints', joints: {} }); setTimeout(() => res(false), 15000); }); if (!ready) throw new Error('no worker'); } catch { worker?.terminate?.(); worker = false; } }
    if (!worker) { const { serve } = await import('./bring-worker.js'); await new Promise((r) => setTimeout(r, 60)); return new Promise((res) => serve(msg, (m) => { if (m.say) say?.(...m.say); else res(m.done); })); }
    return new Promise((res) => { worker.onmessage = (ev) => { if (ev.data.say) say?.(...ev.data.say); else res(ev.data.done); }; worker.onerror = (ev) => { worker = null; res({ ok: false, why: 'This could not be worked out: ' + String(ev.message || 'the worker stopped').slice(0, 160) }); }; worker.postMessage(msg, give); });
  };

  // ---------------------------------------------------------------------------------------------- the dialog
  const nameIn = el('input', { id: 'bringName', class: 'input', maxlength: 60, placeholder: 'Somebody', spellcheck: 'false' }), tallIn = el('input', { id: 'bringTall', class: 'input', type: 'number', min: 0.8, max: 2.4, step: 0.01, value: 1.75, inputmode: 'decimal' }), fileIn = el('input', { id: 'bringFile', type: 'file', accept: '.glb,model/gltf-binary', hidden: true });
  const bar = el('div', { class: 'progress progress--large' }), line = el('p', { class: 'hint', id: 'bringSay', role: 'status' }), wrong = el('p', { class: 'hint', id: 'bringWrong', role: 'alert', style: 'color: var(--bad)', hidden: true }), pickB = el('button', { class: 'tb btn--primary', id: 'bringPick', type: 'button', text: 'Choose a file', onclick: () => fileIn.click() }), shut = el('button', { class: 'tb btn--quiet', id: 'bringShut', type: 'button', text: 'Not now', onclick: () => D.shut() }), prog = el('div', { id: 'bringBar', hidden: true }, bar, line);
  const scrim = el('div', { class: 'scrim', id: 'bring', hidden: true }, el('article', { class: 'dialog', role: 'dialog', 'aria-labelledby': 'hBring' }, el('header', { class: 'dialog-head' }, el('h2', { class: 'dialog-title', id: 'hBring', text: 'Bring somebody' })),
    el('div', { class: 'dialog-body' }, el('p', { text: `A .glb file of one person standing with their arms held out, up to ${MOST} MB. They are given bones here, in this browser: the file is sent nowhere.` }), el('p', { class: 'hint', id: 'bringRights', text: 'Bring only what you may use.' }),
      el('div', { class: 'f' }, el('label', { for: 'bringName', text: 'Name' }), nameIn), el('div', { class: 'f' }, el('label', { for: 'bringTall', text: 'Height (m)' }), tallIn), prog, wrong, fileIn),
    el('footer', { class: 'dialog-foot' }, shut, pickB)));
  document.body.append(scrim);
  D.ask = () => { wrong.hidden = true; prog.hidden = true; pickB.disabled = shut.disabled = false; scrim.hidden = false; pickB.focus(); };
  D.shut = () => { if (!D.busy) scrim.hidden = true; };
  scrim.addEventListener('keydown', (ev) => { if (ev.key === 'Escape') { ev.stopPropagation(); D.shut(); } });
  fileIn.addEventListener('change', async () => { const f = fileIn.files[0]; fileIn.value = ''; if (!f) return; wrong.hidden = true; if (f.size > MOST * 1048576) { fail(`${f.name} is ${(f.size / 1048576).toFixed(0)} MB. Up to ${MOST} MB can be brought in: ask its maker for a lighter one.`); return; } await D.bring(new Uint8Array(await f.arrayBuffer()), { from: f.name, name: nameIn.value.trim() || f.name.replace(/\.[^.]*$/, '').replace(/[_-]+/g, ' ').trim().replace(/^./, (c) => c.toUpperCase()).slice(0, 60), height: Math.min(2.4, Math.max(0.8, +tallIn.value || 1.75)) }); });
  const fail = (why) => { wrong.textContent = why; wrong.hidden = false; prog.hidden = true; pickB.disabled = shut.disabled = false; pickB.textContent = 'Choose another file'; };
  // from the bytes of a file to the bench. -> { ok, id, why }
  D.bring = async (bytes, o) => {
    if (D.busy) return { ok: false, why: 'Somebody is being brought in already.' }; D.busy = true; wrong.hidden = true; prog.hidden = false; scrim.hidden = false; pickB.disabled = shut.disabled = true; const size = bytes.length, again = bytes.slice(); let R;
    try { R = await work({ what: 'bring', bytes, o }, (k, text) => { bar.style.setProperty('--v', k); line.textContent = text; E.stir?.(); }, [bytes.buffer]); } finally { D.busy = false; }
    if (!R.ok) { fail(R.why); return R; }
    scrim.hidden = true; nameIn.value = ''; stand({ about: { id: R.id, label: o.name || 'Somebody', height: R.info.height, from: o.from || 'a file', bytes: size, info: R.info, standIn: R.standIn, unsure: R.unsure, notes: R.notes }, files: { lods: R.lods, pics: R.pics, small: R.small, recipe: R.recipe }, again: () => D.bring(again, { ...o, name: who?.about.label || o.name, about: !o.about }) }, true); return { ok: true, id: R.id };
  };

  // ---------------------------------------------------------------------------------------------- the bench
  const say = el('span', { id: 'bbenchName' }), modes = [['joints', 'Joints', 'As they were made, with every joint a dot to drag'], ['walk', 'Walk', 'Walking a round'], ['strike', 'Strike', 'A few blows']].map(([m, label, title]) => el('button', { class: 'tool', type: 'button', text: label, title, data: { mode: m }, 'aria-pressed': m === 'joints', onclick: () => D.show(m) }));
  const top = el('div', { id: 'bbench', class: 'toolbar glass', role: 'toolbar', 'aria-label': 'Somebody you brought, on the bench' }, el('button', { class: 'tool', id: 'bbenchBack', type: 'button', title: 'Back to the world without keeping them', onclick: () => leave() }, el('span', { data: { icon: 'back' } }), el('span', { class: 'lbl', text: 'World' })), say, el('span', { class: 'toolbar-sep' }), ...modes, el('span', { class: 'toolbar-sep' }), el('button', { class: 'tb btn--primary', id: 'bbenchKeep', type: 'button', text: 'Keep them', title: 'Keep them in this browser and stand them in the world', onclick: () => D.keep() }));
  mountIcons(top); E.canvas.after(top); const SVG = 'http://www.w3.org/2000/svg', svg = document.createElementNS(SVG, 'svg'), lines = LINES.map(() => svg.appendChild(document.createElementNS(SVG, 'line'))), dots = Object.fromEntries(Object.entries(NAMES).map(([n, label]) => [n, el('button', { type: 'button', 'aria-label': label, data: { joint: n } }, el('span', { text: label }))])), over = el('div', { id: 'bdots' }, ...Object.values(dots)); over.prepend(svg); E.canvas.after(over);
  // (on the bench the sun stands behind whoever looks along +z: they are turned to face it, and seen from there)
  const FRONT = Math.PI, round = (p) => [-p[0], p[1], -p[2]], joints = () => who.files.recipe.joints, mirrored = (n) => (/[RL]$/.test(n) && n !== 'neck' ? n.slice(0, -1) + (n.endsWith('R') ? 'L' : 'R') : null);

  function stand(p, fresh) {      // p: { about, files }. fresh: straight from a file, not kept yet
    if (D.open) drop(); if (!lent) { was = { cam: { ...E.cam }, fog: E.look.fog, dof: E.look.dof, hour: E.hour, near: E.nearMin }; scene.select(null); scene.holdModels(true); scene.orbit = { min: 0.25, max: 40, low: -0.6, floor: -1 }; E.nearMin = 0.02; E.bench(true); E.look.fog = 0; E.look.dof = 0; E.setHour(10.6, true); document.body.classList.add('designing', 'bringing');
      // (the studio asks the designer whose bench this is: while somebody is on it, it answers for them)
      lent = Object.fromEntries(['open', 'id', 'part', 'render', 'tap', 'key', 'exit', 'doc'].map((k) => [k, designer[k]])); Object.assign(designer, { open: true, id: null, part: 'joints', render, tap: () => {}, key: (n) => { if (n === 'focus') frame(); else if (n !== 'menu') return; else if (who?.fresh || who?.changed) toast('Keep them, or go back to the world without them.', 3200); else leave(); }, exit: (quiet) => { if (!quiet) leave(); }, doc: () => ({ name: who?.about.label || 'Somebody' }) }); }
    if (!matchMedia('(min-width: 900px)').matches) document.querySelector('.panel.open [data-close]')?.click();      // (on a phone the sheet would lie over them)
    who = p; who.fresh = fresh; D.open = true; D.id = p.about.id; say.textContent = p.about.label; top.querySelector('#bbenchKeep').textContent = fresh ? 'Keep them' : 'Done'; dress(); D.show('joints'); Object.assign(E.cam, { yaw: FRONT, pitch: 0.04 }); frame(); ctx.onMode?.();
    if (!fresh) sent = null;
  }
  // their body, from what is in hand. (Under a name of its own: the world's figures of them go on wearing what was kept)
  const going = new Set(), gone = (b) => { if (!going.delete(b)) return; b.destroy(); E.people.forget(b.person); };
  function dress() { const id = 'bench-' + (++run), before = body; if (before) going.add(before); E.people.know({ [id]: { ...who.about.info, label: who.about.label, own: async (fine, small) => ({ lod: who.files.lods[Math.min(fine, who.files.lods.length - 1)], pics: small ? who.files.small : who.files.pics }) } }); body = createBody(E, { person: id, parent: stage, onReady: () => { if (before) gone(before); E.stir?.(); } }); body.person = id; gait = createGait(body.rig); t = 0; }
  function drop() { for (const b of [...going]) gone(b); if (body) { const id = body.person; body.destroy(); E.people.forget(id); body = null; } }
  function leave() { if (!D.open) return; drop(); over.classList.remove('on'); D.open = false; D.id = null; who = null; Object.assign(designer, lent); lent = null; E.bench(false); document.body.classList.remove('designing', 'bringing'); scene.orbit = null; E.nearMin = was.near; Object.assign(E.cam, was.cam); E.look.fog = was.fog; E.look.dof = was.dof; E.setHour(was.hour, true); scene.holdModels(false); ctx.onMode?.(); }
  D.leave = leave;
  const frame = () => { const H = who.about.height, asp = E.canvas.clientWidth / Math.max(1, E.canvas.clientHeight), th = Math.tan(E.cam.fov / 2); Object.assign(E.cam, { tx: 0, ty: H * 0.52, tz: 0, dist: Math.max(H * 0.62, H * 0.56 / Math.max(0.2, asp)) / th * (D.mode === 'walk' ? 1.9 : 1.12) }); };
  D.show = (m) => { const wide = (D.mode === 'walk') !== (m === 'walk'); D.mode = m; if (wide) frame(); for (const b of modes) b.setAttribute('aria-pressed', b.dataset.mode === m); over.classList.toggle('on', m === 'joints'); blow = 0; mover.stop(); t = 0; gait?.reset(); E.stir?.(); render(); };

  // as the surface was made: every bone back where it stood then
  const back = (q) => [-q[0], -q[1], -q[2], q[3]], mul = (a, b) => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]], turn = (q, v) => { const [x, y, z, w] = q, tx = 2 * (y * v[2] - z * v[1]), ty = 2 * (z * v[0] - x * v[2]), tz = 2 * (x * v[1] - y * v[0]); return [v[0] + w * tx + y * tz - z * ty, v[1] + w * ty + z * tx - x * tz, v[2] + w * tz + x * ty - y * tx]; };
  function asMade() { const I = who.about.info, { pos, turn: q } = I.bind; I.bones.forEach((b, i) => { const p = b.parent, l = p < 0 ? q[i] : mul(back(q[p]), q[i]), d = p < 0 ? pos[i] : turn(back(q[p]), pos[i].map((v, k) => v - pos[p][k])); body.bones[i].quaternion.set(...l); body.bones[i].position.set(...d); }); }
  function atRest() { who.about.info.bones.forEach((b, i) => { const p = b.parent < 0 ? [0, 0, 0] : who.about.info.bones[b.parent].pos; body.bones[i].position.set(b.pos[0] - p[0], b.pos[1] - p[1], b.pos[2] - p[2]); }); }
  E.onDraw((dt) => {
    if (!D.open || !body) return; const H = who.about.height;
    if (D.mode === 'joints') { body.place(0, 0, 0, FRONT); body.pose(anim.pose(0, { amp: 0, phase: 0 }), 0); asMade(); put(); return; }
    E.stir?.(); atRest(); t += Math.min(dt, 0.1);
    if (D.mode === 'walk') { const v = 1.25 * H / 1.75, r = 0.85 * H / 1.75, a = t * v / r, x = Math.sin(a) * r, z = Math.cos(a) * r, yaw = a + Math.PI / 2; body.place(x, 0, z, yaw); gait.step(dt, { x, y: 0, z, yaw }); body.pose(anim.pose(dt, { amp: 0.35, phase: 0 }), 0.35, null, { g: gait, legs: 1, upper: 1 }); }
    else { if (!mover.on) { blow = (blow + 1) % 5; mover.play(['jab', 'hook', 'overhand', 'crescent', 'spin'][blow]) || mover.play('hook'); } mover.step(dt); body.place(0, 0, 0, FRONT + 0.5); gait.step(dt, { x: 0, y: 0, z: 0, yaw: FRONT + 0.5 }); body.pose(anim.pose(dt, { amp: 0, phase: 0 }), 0, mover, { g: gait, legs: 1, upper: 0 }); }
  });

  // ---- the dots
  const spot = (p) => { const s = E.project(round(p)); return s && [s[0], s[1]]; };
  function put() { const box = E.canvas.getBoundingClientRect(), J = joints(), at = {}; for (const [n, b] of Object.entries(dots)) { const s = J[n] && spot(J[n]); b.style.display = s ? '' : 'none'; if (s) { at[n] = [s[0] + box.left, s[1] + box.top]; b.style.transform = `translate(${at[n][0].toFixed(1)}px, ${at[n][1].toFixed(1)}px)`; } } LINES.forEach(([a, b], i) => { const p = at[a], q = at[b], l = lines[i]; l.style.display = p && q ? '' : 'none'; if (p && q) { l.setAttribute('x1', p[0]); l.setAttribute('y1', p[1]); l.setAttribute('x2', q[0]); l.setAttribute('y2', q[1]); } }); }
  // a joint moved to p, and (both sides alike) the other one with it; hips and the foot of the spine are one place
  D.move = (n, p) => { const J = joints(), m = mirrored(n), d = p.map((v, k) => v - J[n][k]); J[n] = p.map((v) => +v.toFixed(4)); if (n === 'hips') J.spine = J.hips.slice(); if (D.alike && m && J[m]) J[m] = [J[m][0] - d[0], J[m][1] + d[1], J[m][2] + d[2]].map((v) => +v.toFixed(4)); E.stir?.(); };
  for (const [n, b] of Object.entries(dots)) b.addEventListener('pointerdown', (ev) => { if (D.busy) return; ev.preventDefault(); b.setPointerCapture(ev.pointerId); b.classList.add('on'); const box = E.canvas.getBoundingClientRect(), from = round(joints()[n]), s0 = spot(joints()[n]), off = [ev.clientX - box.left - s0[0], ev.clientY - box.top - s0[1]], mid = E.rayAt(box.width / 2, box.height / 2).dir; let moved = false;
    const go = (e) => { const r = E.rayAt(e.clientX - box.left - off[0], e.clientY - box.top - off[1]), k = ((from[0] - r.origin[0]) * mid[0] + (from[1] - r.origin[1]) * mid[1] + (from[2] - r.origin[2]) * mid[2]) / (r.dir[0] * mid[0] + r.dir[1] * mid[1] + r.dir[2] * mid[2]); if (!(k > 0)) return; moved = true; D.move(n, round(r.origin.map((v, i) => v + r.dir[i] * k))); };      // (in the plane that faces the view, through where the joint was)
    const end = () => { b.removeEventListener('pointermove', go); b.classList.remove('on'); if (moved) D.refit(); }; b.addEventListener('pointermove', go); b.addEventListener('pointerup', end, { once: true }); b.addEventListener('pointercancel', end, { once: true }); });
  // the bones put in anew by the joints as they stand now
  D.refit = async () => {
    if (D.busy || !who) return { ok: false }; D.busy = true; const me = who; line.textContent = ''; render(); try {
      if (!me.fresh && sent !== me.about.id) { await work({ what: 'take', lods: me.files.lods, recipe: me.files.recipe }); sent = me.about.id; }
      const R = await work({ what: 'joints', joints: joints() }); if (who !== me) return { ok: false }; if (!R.ok) { toast(R.why, { kind: 'bad', title: 'The bones were not changed' }); return R; }
      me.about.info = R.info; me.files = { ...me.files, lods: R.lods, recipe: R.recipe }; me.changed = true; dress(); return { ok: true }; } finally { D.busy = false; if (who === me) render(); } };

  // ---------------------------------------------------------------------------------------------- keeping them
  D.keep = async () => {
    if (!D.open || D.busy) return null; const p = who, { about, files } = p, id = about.id, kind = 'figure:' + id; if (!p.fresh && !p.changed) { leave(); return id; }
    D.busy = true; try { if (!about.thumb || p.changed) about.thumb = await picture().catch(() => about.thumb || null); } finally { D.busy = false; } about.added = about.added || Date.now();
    const stays = await own.put(about, files); own.tell(E.people, about); kept = [about, ...kept.filter((a) => a.id !== id)]; leave();
    const here = store.doc.characters[id], ch = { ...(here || about.standIn), name: about.label, brought: { from: about.from, height: about.height } };
    if (!here || here.name !== ch.name || JSON.stringify(here.brought) !== JSON.stringify(ch.brought)) store.apply([{ op: 'set', id: 'world', path: 'characters.' + id, value: ch }], { label: `Bring ${about.label}` }); else for (const e of store.list().filter((x) => x.kind === kind)) scene.redraw?.(e.id);
    if (cat.kinds[kind]) cat.kinds[kind].thumb = about.thumb; if (!store.list().some((e) => e.kind === kind)) ctx.addKind(kind); ctx.onMode?.();
    toast(stays ? `${about.label} is kept in this browser. Whoever opens this world elsewhere sees somebody plain in their place.` : `${about.label} is here for this visit only: this browser does not keep files for the page.`, { kind: stays ? 'good' : 'warn', icon: 'character', ms: 5200 }); return id;
  };
  // their picture for the shelf: standing, as they will stand in the world
  async function picture() { const m = D.mode; D.mode = 'photo'; atRest(); body.place(0, 0, 0, 0); gait.reset(); gait.step(1 / 60, { x: 0, y: 0, z: 0, yaw: 0 }); body.pose(anim.pose(0, { amp: 0, phase: 0 }), 0, null, { g: gait, legs: 1, upper: 0 }); body.root.updateMatrixWorld(true); const H = who.about.height; try { return await E.snapshot(body.root, { size: 256, yaw: 0.42, pitch: 0.1, focus: { center: [0, H * 0.5, 0], radius: H * 0.56 } }); } finally { D.mode = m; } }

  // ---------------------------------------------------------------------------------------------- where the studio shows them
  const label = (a) => a.label || 'Somebody';
  D.tiles = () => [el('button', { type: 'button', id: 'bringSomebody', title: 'Bring a figure of your own: a .glb of one person standing with their arms held out', onclick: () => D.ask() }, el('div', { class: 'tile-pic' }, el('span', { data: { icon: 'add' } })), el('span', { text: 'Bring somebody' })),
    ...kept.filter((a) => !store.doc.characters[a.id]).map((a) => el('button', { type: 'button', title: `Add ${label(a)}, whom you brought before`, data: { own: a.id }, onclick: () => D.use(a.id) }, a.thumb ? el('img', { src: a.thumb, alt: '' }) : el('div', { class: 'glyph', text: label(a).slice(0, 2).toUpperCase() }), el('span', { text: label(a) })))].map((b) => { mountIcons(b); return b; });
  D.use = (id) => { const a = kept.find((x) => x.id === id); if (!a) return null; store.apply([{ op: 'set', id: 'world', path: 'characters.' + id, value: { ...a.standIn, name: label(a), brought: { from: a.from, height: a.height } } }], { label: `Bring ${label(a)}` }); if (cat.kinds['figure:' + id]) cat.kinds['figure:' + id].thumb = a.thumb; return ctx.addKind('figure:' + id); };
  D.enter = async (id) => { const about = kept.find((a) => a.id === id), files = about && await own.get(id); if (!files) { toast('Their file is not in this browser. Bring it again to change them.', { kind: 'warn', icon: 'character', ms: 4000 }); return false; } stand({ about: { ...about }, files: { ...files, recipe: JSON.parse(JSON.stringify(files.recipe)) } }, false); return true; };
  D.forget = async (id) => { const a = kept.find((x) => x.id === id); await own.remove(id); E.people.forget(id); kept = kept.filter((x) => x.id !== id); for (const e of store.list().filter((x) => x.kind === 'figure:' + id)) scene.redraw?.(e.id); if (cat.kinds['figure:' + id]) cat.kinds['figure:' + id].thumb = null; ctx.onMode?.(); if (a) toast(`${label(a)} is no longer kept in this browser. Somebody plain stands in.`, { icon: 'character', ms: 4000 }); };
  D.has = (id) => kept.some((a) => a.id === id);
  // what the inspector says of somebody who was brought (null for anybody else)
  D.about = (id) => { const ch = store.doc.characters[id]; if (!ch?.brought || !isOwn(id)) return null; const here = D.has(id); return el('fieldset', { id: 'broughtBy' }, el('legend', { class: 'cap', text: 'Brought by you' }), el('p', { class: 'hint', text: here ? `From the file ${ch.brought.from}, which is kept in this browser and not in the world. Whoever opens this world elsewhere sees somebody plain in their place, as tall and in the same colours.` : `They were brought from the file ${ch.brought.from}, which is not in this browser. Somebody plain stands in. Bring the same file here and they are themselves again.` }), el('div', { class: 'cluster' }, here ? el('button', { class: 'tb', type: 'button', id: 'broughtOpen', text: 'Open their joints', onclick: () => D.enter(id) }) : el('button', { class: 'tb', type: 'button', id: 'broughtAgain', text: 'Bring the file', onclick: () => D.ask() }), here ? el('button', { class: 'tb', type: 'button', id: 'broughtForget', text: 'Forget the file', onclick: () => D.forget(id) }) : null)); };
  function render() {
    if (!D.open || !who) return; $('count').textContent = 'joints'; const A = who.about, J = joints(), named = Object.keys(NAMES).filter((n) => J[n]);
    $('tree').replaceChildren(...named.map((n) => el('li', { class: 'part' }, el('button', { class: 'row', type: 'button', onclick: () => { D.show('joints'); dots[n].focus(); } }, el('b', { text: NAMES[n] }), el('small', { text: J[n][1].toFixed(2) + ' m' })))));
    $('shelfTabs').replaceChildren(el('button', { type: 'button', text: 'What was found', role: 'tab', 'aria-pressed': true })); $('shelfFindRow').hidden = true;
    const unsure = [...(A.unsure || []), ...(A.notes || [])]; $('shelf').replaceChildren(el('div', { class: 'wide', style: 'display: grid; gap: 8px' }, ...(unsure.length ? unsure : ['Every joint was found.']).map((s) => el('p', { class: 'hint', text: s }))));
    if ($('insp').contains(document.activeElement) && document.activeElement.tagName === 'INPUT' && document.activeElement.type === 'text') return;
    const nm = el('input', { id: 'broughtName', class: 'input', value: A.label, maxlength: 60 }), al = el('input', { type: 'checkbox', id: 'broughtAlike', checked: D.alike }); nm.addEventListener('change', () => { A.label = nm.value.trim().slice(0, 60) || 'Somebody'; who.changed = true; say.textContent = A.label; }); al.addEventListener('change', () => { D.alike = al.checked; });
    $('insp').replaceChildren(el('p', { class: 'none', id: 'broughtSay', text: D.busy ? 'Putting the bones in\u2026' : 'Drag a dot to where the joint is in the body, seen from the front and from the side. When it is let go the bones are put in again.' }), el('fieldset', {}, el('legend', { class: 'cap', text: 'Somebody you brought' }), el('div', { class: 'f' }, el('label', { for: 'broughtName', text: 'Name' }), nm), el('div', { class: 'f' }, el('label', { for: 'broughtAlike', text: 'Both sides alike' }), al), el('div', { class: 'cluster' }, el('button', { class: 'tb', type: 'button', text: 'From the front', onclick: () => { E.cam.yaw = FRONT; E.cam.pitch = 0.04; E.stir?.(); } }), el('button', { class: 'tb', type: 'button', text: 'From the side', onclick: () => { E.cam.yaw = FRONT + Math.PI / 2; E.cam.pitch = 0.04; E.stir?.(); } }), who.again ? el('button', { class: 'tb', type: 'button', id: 'broughtRound', text: 'Turn them round', title: 'They look the wrong way: back and front were mistaken', onclick: () => who.again() }) : null), el('dl', { class: 'facts' }, ...[['Height', A.height.toFixed(2) + ' m'], ['File', A.from], ['Surface', (A.info.lods[0]?.triangles || 0).toLocaleString('en-US') + ' triangles']].flatMap(([k, v]) => [el('dt', { text: k }), el('dd', { text: v })]))));
    ctx.refresh?.();
  }
  D.render = render; D.who = () => who; D.body = () => body; Object.defineProperty(D, 'away', { get: () => !!worker });      // (away: the work is done in a worker, not by the page)

  // a world that names somebody whose file is not here says so when it is opened; and everybody kept here is pictured by their own picture
  const missing = () => Object.entries(store.doc.characters || {}).filter(([id, c]) => c.brought && !D.has(id)).map(([, c]) => c.name); D.missing = missing;
  const tell = () => { const m = missing(); if (m.length) toast(`${m.slice(0, 3).join(', ')} ${m.length > 1 ? 'were' : 'was'} brought from a file that is not in this browser: somebody plain stands in.`, { kind: 'warn', icon: 'character', id: 'missing', ms: 5200 }); };
  store.on((ch) => { if (ch.all && kept) tell(); }); const plain = designer.picture; designer.picture = async (kind) => { const id = cat.kinds[kind]?.character, a = id && kept.find((x) => x.id === id); if (a?.thumb) { cat.kinds[kind].thumb = a.thumb; return a.thumb; } return plain(kind); };
  D.ready = own.list().then((l) => { kept = l; if (missing().length) tell(); if (l.length) ctx.onMode?.(); return l.length; }).catch(() => 0);
  return D;
}

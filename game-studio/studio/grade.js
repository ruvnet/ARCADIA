// The colour grade, as a colourist has it: finished looks to start from, each shown on the same small picture; three wheels for the
// shadows, the middle and the highlights; the plain controls; and a colour table (.cube) brought in or taken out. All of it is
// settings of the world (look.*), so the chat and the MCP server set the same things, and Undo takes any of it back.
//
//   gradeSection({ save })   an entry for SECTIONS (studio/sections.js)          save(name, text): studio/files.js
import { GRADES, GRADE_KEYS, amounts, gradeColor, bake, parseCube, packLut, unpackLut, writeCube } from '../engine/render/grade.js';
import { SETTINGS } from '../engine/world.js';

const RIM = 0.16, UP = Math.PI / 2, AXES = [UP, UP + (Math.PI * 2) / 3, UP + (Math.PI * 4) / 3].map((a) => [Math.cos(a), Math.sin(a)]);      // red at the top, green lower left, blue lower right
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), r3 = (v) => Math.round(v * 1000) / 1000;
// a wheel's place for a colour, and the colour for a place: x to the right and y up, both within the unit circle; l is how light, -1 to 1
export function toWheel(c) { const m = (c[0] + c[1] + c[2]) / 3; let x = 0, y = 0; for (let i = 0; i < 3; i++) { x += (c[i] - m) * AXES[i][0]; y += (c[i] - m) * AXES[i][1]; } const k = 2 / 3 / RIM; x *= k; y *= k; const d = Math.hypot(x, y); if (d > 1) { x /= d; y /= d; } return { x, y, l: clamp((m - 0.5) / RIM, -1, 1) }; }
export function fromWheel({ x, y, l }) { return AXES.map(([ax, ay]) => r3(clamp(0.5 + l * RIM + RIM * (x * ax + y * ay), 0, 1))); }

// The small picture every look is shown on: a low sun over hills, a face, a red coat, white cloth, deep shade. Painted once, by these few lines.
const W = 132, H = 88;
let sample = null; const shown = new Map();      // (painted once a visit: a look does not change)
function picture() {
  if (sample) return sample; const P = new Float32Array(W * H * 3), mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t), st = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const x = (i + 0.5) / W, y = (j + 0.5) / H; let c = mix([0.36, 0.54, 0.76], [0.93, 0.82, 0.66], st(0, 0.55, y)); const sun = Math.hypot((x - 0.72) * 1.5, y - 0.36); c = mix(c, [1, 0.94, 0.78], Math.exp(-sun * sun * 60));
    const far = 0.5 + 0.035 * Math.sin(x * 11) + 0.02 * Math.sin(x * 23 + 1), near = 0.66 + 0.05 * Math.sin(x * 7 + 2); if (y > far) c = mix([0.52, 0.6, 0.62], [0.42, 0.52, 0.46], st(far, near, y)); if (y > near) c = mix([0.36, 0.46, 0.2], [0.14, 0.19, 0.09], st(near, 1, y));
    const u = (x - 0.27) * 1.5, coat = Math.abs(u) < 0.075 + (y - 0.52) * 0.2 && y > 0.52 && y < 0.93, face = Math.hypot(u, y - 0.42) < 0.075, hair = Math.hypot(u, y - 0.395) < 0.085 && !(face && y > 0.4); if (coat) c = mix([0.72, 0.16, 0.12], [0.3, 0.05, 0.06], st(-0.09, 0.11, -u)); if (coat && Math.abs(u) < 0.018) c = [0.92, 0.9, 0.86]; if (face) c = mix([0.87, 0.65, 0.5], [0.58, 0.37, 0.28], st(-0.05, 0.07, -u)); if (hair) c = [0.09, 0.07, 0.07];
    if (Math.abs((x - 0.9) * 1.5) < 0.03 && y > 0.3) c = [0.1, 0.09, 0.08]; P.set(c, (j * W + i) * 3);
  }
  return (sample = P);
}
export function paint(canvas, A, lut = null) {
  const P = picture(), x = canvas.getContext('2d'), im = x.createImageData(W, H), c = [0, 0, 0], q = [0, 0, 0]; canvas.width = W; canvas.height = H;
  for (let i = 0; i < W * H; i++) { c[0] = P[i * 3]; c[1] = P[i * 3 + 1]; c[2] = P[i * 3 + 2]; gradeColor(c, A, lut, q); im.data[i * 4] = q[0] * 255; im.data[i * 4 + 1] = q[1] * 255; im.data[i * 4 + 2] = q[2] * 255; im.data[i * 4 + 3] = 255; } x.putImageData(im, 0, 0); return canvas;
}

const thumb = (el, id, g) => { if (!shown.has(id)) shown.set(id, paint(document.createElement('canvas'), amounts(g.look)).toDataURL('image/jpeg', 0.9)); return el('img', { src: shown.get(id), alt: '', width: W, height: H, draggable: 'false' }); };

// which finished look the world has just now, if it is one of them to the last number
const close = (a, b) => (Array.isArray(a) ? a.every((v, i) => Math.abs(v - b[i]) < 0.003) : Math.abs(a - b) < 0.003);
export const nowGrade = (look) => (look.lut && look.lutMix > 0 ? null : Object.keys(GRADES).find((id) => GRADE_KEYS.every((k) => close(look[k], GRADES[id].look[k]))) || null);
export const gradeOps = (id) => [{ op: 'set', id: 'world', path: 'settings.look.grade', value: id }];

const slug = (s, have) => { const b = String(s).toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 24) || 'table'; let n = b, i = 2; while (have[n]) n = b + '-' + i++; return n; };

export function gradeSection({ save = null } = {}) {
  function wheel(ctx, key) {
    const { el, store, set } = ctx, label = SETTINGS['look.' + key].label, put = set('look.' + key); let at = toWheel(store.doc.settings.look[key]);
    const puck = el('i', { class: 'puck' }), disc = el('div', { class: 'wheel', role: 'slider', tabindex: '0', 'aria-label': `${label}: colour. Arrow keys move it, Delete sets it back` }, puck), light = el('input', { type: 'range', min: -1, max: 1, step: 0.02, value: at.l, 'aria-label': `${label}: how light`, title: 'How light' });
    const show = () => { puck.style.left = 50 + at.x * 42 + '%'; puck.style.top = 50 - at.y * 42 + '%'; const c = fromWheel({ ...at, l: 0 }), d = Math.hypot(at.x, at.y); disc.setAttribute('aria-valuetext', d < 0.02 ? 'no colour' : `${Math.round(d * 100)}% towards ${['red', 'green', 'blue'][c.indexOf(Math.max(...c))]}`); disc.setAttribute('aria-valuenow', String(Math.round(d * 100))); };
    const send = (done) => { show(); put(fromWheel(at), done); };
    const move = (e, done) => { const r = disc.getBoundingClientRect(); let x = ((e.clientX - r.left) / r.width - 0.5) / 0.42, y = -((e.clientY - r.top) / r.height - 0.5) / 0.42; const d = Math.hypot(x, y); if (d > 1) { x /= d; y /= d; } if (d < 0.07) x = y = 0; at = { ...at, x, y }; send(done); };      // (the middle holds it a little: no colour is easy to find again)
    let down = false; disc.addEventListener('pointerdown', (e) => { if (e.button) return; down = true; try { disc.setPointerCapture(e.pointerId); } catch { /* gone already */ } move(e, false); e.preventDefault(); disc.focus({ preventScroll: true }); });
    disc.addEventListener('pointermove', (e) => { if (down) move(e, false); }); for (const k of ['pointerup', 'pointercancel']) disc.addEventListener(k, (e) => { if (down) { down = false; if (k === 'pointerup') move(e, true); else send(true); } });
    disc.addEventListener('dblclick', () => { at = { x: 0, y: 0, l: 0 }; light.value = 0; send(true); });
    disc.addEventListener('keydown', (e) => { const s = e.shiftKey ? 0.2 : 0.04, d = { ArrowLeft: [-s, 0], ArrowRight: [s, 0], ArrowUp: [0, s], ArrowDown: [0, -s] }[e.key]; if (d) { const x = at.x + d[0], y = at.y + d[1], q = Math.max(1, Math.hypot(x, y)); at = { ...at, x: x / q, y: y / q }; } else if (e.key === 'Delete' || e.key === 'Backspace') at = { x: 0, y: 0, l: at.l }; else return; e.preventDefault(); send(true); });
    light.addEventListener('input', () => { at = { ...at, l: +light.value }; send(false); }); light.addEventListener('change', () => { at = { ...at, l: +light.value }; send(true); });
    show(); return el('div', { class: 'wheel-box' }, el('span', { class: 'l', text: label }), disc, light);
  }
  function extra(ctx) {
    const { el, store, set, toast, refresh } = ctx, doc = store.doc, look = doc.settings.look, now = nowGrade(look), box = el('div', { class: 'grade' });
    const chips = el('div', { class: 'grade-looks', role: 'group', 'aria-label': 'Finished looks' }, ...Object.entries(GRADES).map(([id, g]) => { const b = el('button', { type: 'button', class: 'grade-look', data: { grade: id }, 'aria-pressed': String(now === id), title: g.note, onclick: () => { store.apply(gradeOps(id), { label: `Grade: ${g.label}` }); store.mark(); refresh(); } }, thumb(el, id, g), el('span', { text: g.label })); return b; }));
    const file = el('input', { type: 'file', accept: '.cube,.CUBE,text/plain', hidden: true, 'aria-label': 'A .cube file' }), tables = doc.luts || {}, ids = Object.keys(tables);
    file.addEventListener('change', async () => { const f = file.files && file.files[0]; file.value = ''; if (!f) return;
      try { if (f.size > 12e6) throw new Error('That table is too large: at most 12 MB.'); const T = parseCube(await f.text()), name = (T.title || f.name.replace(/\.cube$/i, '')).slice(0, 40), id = slug(name, store.doc.luts || {}); store.apply([{ op: 'set', id: 'world', path: 'luts.' + id, value: packLut(T, name) }, { op: 'set', id: 'world', path: 'settings.look.lut', value: id }, { op: 'set', id: 'world', path: 'settings.look.lutMix', value: 1 }], { label: `Colour table: ${name}` }); store.mark(); toast(`Brought in ${name}`, { kind: 'good', undo: true, icon: 'colour' }); refresh(); }
      catch (err) { toast(err); } });
    const pick = el('select', { class: 'select', 'aria-label': 'Colour table' }, el('option', { value: '', text: 'No colour table' }), ...ids.map((id) => el('option', { value: id, text: tables[id].name, selected: look.lut === id }))); pick.addEventListener('change', () => { set('look.lut')(pick.value, true); refresh(); });
    const row = el('div', { class: 'row' }, el('button', { type: 'button', class: 'tb', id: 'bCube', text: 'Bring in a .cube file', onclick: () => file.click() }));
    if (save) row.append(el('button', { type: 'button', class: 'tb btn--quiet', id: 'bCubeOut', text: 'Save this grade as one', title: 'A 33-point table that other programs read', onclick: async () => { const k = store.doc.settings.look, L = k.lut && store.doc.luts?.[k.lut], name = now ? GRADES[now].label : store.doc.meta.name; const r = await save((name.replace(/[^\w .-]+/g, '').trim() || 'Grade') + '.cube', writeCube(name, bake(amounts(k), L ? unpackLut(L) : null))); if (!r.ok && r.why !== 'declined') toast(r.why, { kind: 'bad', title: 'The grade was not saved' }); } }));
    if (look.lut && tables[look.lut]) row.append(el('button', { type: 'button', class: 'tb btn--quiet', text: 'Take it out', title: 'Remove this colour table from the world', onclick: () => { store.apply([{ op: 'set', id: 'world', path: 'settings.look.lut', value: '' }, { op: 'set', id: 'world', path: 'luts.' + look.lut, value: null }], { label: 'Remove a colour table' }); store.mark(); refresh(); } }));
    box.append(chips, el('div', { class: 'wheels' }, ...['lift', 'gamma', 'gain'].map((k) => wheel(ctx, k))), el('div', { class: 'own' }, el('div', { class: 'row' }, pick), row, file));
    return box;
  }
  return { id: 'grade', tab: 'look', legend: 'Colour grade', first: true, hint: (s) => { const n = nowGrade(s.look); return n && n !== 'clean' ? `${GRADES[n].label}. ${GRADES[n].note}. The controls below start from there.` : 'What is done to the colours once the picture is taken. Start from a finished look, or turn the wheels.'; },
    keys: ['look.exposure', 'look.tone', 'look.warmth', 'look.tint', 'look.contrast', 'look.saturation', 'look.vibrance', 'look.split', 'look.fade', 'look.vignette', 'look.grain', 'look.lens', 'look.halation', 'look.hand'], extra, tail: (s) => (s.look.lut ? ['look.lutMix'] : []) };
}
// what the lens and the shutter do: beside the grade, because they are chosen by the same eye
export const lensSection = { id: 'lens', tab: 'look', legend: 'Lens and shutter', keys: ['look.motion', 'look.bloom', 'look.dof'], hint: 'Motion blur is seen in play: 0.5 is a film camera. A person who has asked their device for less motion does not get it.' };

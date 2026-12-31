// Surfaces and skies from outside: looked up at Poly Haven where the page is allowed to reach it, or opened from files that were downloaded there or anywhere else. Fetched when somebody first wants it.
// Poly Haven's assets are CC0, free for everybody; its public API asks that whoever shows them through it says "Powered by Poly Haven", and that the caller can be told apart (the address of the page does that). None of its add-on's code is here.
//
//   const H = createHaven({ el, toast, store, materials, low });
//   H.open('textures' | 'hdris', thing)       the shelf      H.take(files, thing) -> what was made: [{ material: id } | { sky: name }]      H.picks(name) -> can this file be opened here?      H.on, H.state
import { setsOf, sheetsFrom, titleOf, mapOf } from '../engine/haven/maps.js';
import { readHdr, skyFrom, SKY } from '../engine/haven/hdr.js';
import { readModel } from '../engine/haven/gltf.js';
import { makeThing, checkThing, THING, ROOM } from '../engine/haven/thing.js';
import { LIMITS } from '../engine/material/material.js';
import { readZip } from '../engine/zip.js';
import { mountIcons } from './ui/icons.js';

export const API = 'https://api.polyhaven.com', SITE = 'https://polyhaven.com', PAGE = 48;
const PICTURE = /\.(jpe?g|png|webp|avif|exr)$/i, lin = (c) => (c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055), nap = () => new Promise((r) => setTimeout(r, 0));
const WHAT = { textures: ['Surfaces', 'image'], models: ['Things', 'box'], hdris: ['Skies', 'sun'] };
// of what the API says an asset's files are: the ones a surface is made from here (1K JPEG, one for each thing it is), or the one a sky is made from
export function filesOf(files, type, small = false) {
  if (type === 'hdris') { const f = files?.hdri || {}, res = (small ? ['1k', '2k'] : ['2k', '1k', '4k']).find((r) => f[r]?.hdr?.url); return res ? [{ url: f[res].hdr.url, size: f[res].hdr.size || 0 }] : []; }
  if (type === 'models') { const f = files?.gltf || {}, g = (f['1k'] || f['2k'])?.gltf; return g?.url ? [{ url: g.url, size: g.size || 0, as: String(g.url).split('/').pop().split('?')[0] }, ...Object.entries(g.include || {}).map(([p, q]) => ({ url: q.url, size: q.size || 0, as: p }))] : []; }
  const out = new Map(); for (const [k, by] of Object.entries(files || {})) { if (/^(blend|gltf|mtlx|fbx|usd)$/i.test(k)) continue; const f = by?.['1k']?.jpg || by?.['1k']?.png || by?.['2k']?.jpg; if (f?.url) out.set(String(f.url).split('/').pop().split('?')[0], f); }
  const S = setsOf([...out.keys()])[0]; if (S?.maps.arm) for (const k of ['ao', 'rough', 'metal']) delete S.maps[k];      // (all three are in the one picture)
  return S ? Object.values(S.maps).map((m) => ({ url: out.get(m.name).url, size: out.get(m.name).size || 0 })) : [];
}

export function createHaven({ el, toast = () => {}, store, materials, place = null, low = () => false }) {
  const H = { on: false, tab: 'textures', state: 'idle', list: [] }, lists = {}, icon = (n) => el('span', { data: { icon: n } }); let thing = null, shown = PAGE, back = null, run = 0;

  // ---------------------------------------------------------------------------------------------- pictures out of files
  const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d', { willReadFrequently: true })]; };
  const exr = async (blob) => { const [{ EXRLoader }, { FloatType }] = await Promise.all([import('three/addons/loaders/EXRLoader.js'), import('three')]), L = new EXRLoader(); L.setDataType(FloatType); const r = L.parse(await blob.arrayBuffer()), n = r.data.length / (r.width * r.height); return { w: r.width, h: r.height, n, at: (x, y, c) => r.data[((r.height - 1 - y) * r.width + x) * n + Math.min(c, n - 1)] }; };      // (its rows come from the bottom up)
  // one picture -> what a canvas can draw
  const drawable = async (blob, m) => {
    if (m.ext !== 'exr') { const b = await createImageBitmap(blob, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }).catch(() => createImageBitmap(blob)).catch(() => null); if (!b) throw new Error(`${m.name} could not be opened as a picture`); return b; }
    const P = await exr(blob), [c, g] = canvas(P.w, P.h), I = g.createImageData(P.w, P.h), D = I.data, code = m.is === 'color' ? (v) => lin(Math.min(1, Math.max(0, v))) * 255 : (v) => v * 255; for (let y = 0, i = 0; y < P.h; y++) for (let x = 0; x < P.w; x++, i += 4) { D[i] = code(P.at(x, y, 0)); D[i + 1] = code(P.at(x, y, 1)); D[i + 2] = code(P.at(x, y, 2)); D[i + 3] = 255; } g.putImageData(I, 0, 0); return c;
  };
  // the three pictures as text, no longer than a world may keep of one material
  const asText = (R) => {
    const [c, g] = canvas(R.w, R.h), MOST = LIMITS.pictureText, pic = (k, share, q0) => { g.putImageData(new ImageData(R[k], R.w, R.h), 0, 0); let u = ''; for (let q = q0; q >= 0.3; q -= 0.06) { u = c.toDataURL('image/jpeg', q); if (u.length <= MOST * share) break; } return u; }, p = { color: pic('color', 0.44, 0.9), normal: pic('normal', 0.4, 0.88), orm: pic('orm', 0.15, 0.82) }; return p.color.length + p.normal.length + p.orm.length <= MOST ? { ...p, ...R.about } : null;
  };
  async function surface(S, blobs, o = {}) {
    const got = {}, first = await drawable(blobs.get((S.maps.color || Object.values(S.maps)[0]).name), S.maps.color || Object.values(S.maps)[0]), tall = Math.min(4, Math.max(0.25, first.height / first.width)); let picture = null;
    const drawn = new Map([[(S.maps.color || Object.values(S.maps)[0]).is, first]]); for (const m of Object.values(S.maps)) if (!drawn.has(m.is)) { drawn.set(m.is, await drawable(blobs.get(m.name), m)); await nap(); }
    for (let w = tall > 1.5 ? 384 : 512; w >= 192 && !picture; w = Math.round(w * 0.75 / 8) * 8) { const h = Math.round(w * tall / 8) * 8; for (const [is, d] of drawn) { const [, g] = canvas(w, h); g.imageSmoothingQuality = 'high'; g.drawImage(d, 0, 0, w, h); got[is] = { w, h, data: g.getImageData(0, 0, w, h).data, gl: S.maps[is].gl }; } picture = asText(sheetsFrom(got, o)); await nap(); }
    for (const d of drawn.values()) d.close?.(); if (!picture) throw new Error('its pictures would not go into the room a world has for one material'); return picture;
  }
  async function sky(blob, name, ext) {
    let P; if (ext === 'exr') { const x = await exr(blob), data = new Float32Array(x.w * x.h * 3); for (let y = 0, i = 0; y < x.h; y++) for (let u = 0; u < x.w; u++, i += 3) for (let c = 0; c < 3; c++) data[i + c] = x.at(u, y, c); P = { w: x.w, h: x.h, data }; } else P = readHdr(new Uint8Array(await blob.arrayBuffer())); await nap();
    const S = skyFrom(P), [full, f] = canvas(S.w, S.h); f.putImageData(new ImageData(S.sheet, S.w, S.h), 0, 0); let image = ''; for (let w = S.w; w >= 384 && !image; w /= 2) { const h = w / 2, [c, g] = canvas(w, h); g.imageSmoothingQuality = 'high'; g.drawImage(full, 0, 0, w, h); for (let q = 0.9; q >= 0.5; q -= 0.08) { const u = c.toDataURL('image/jpeg', q); if (u.length <= SKY.text) { image = u; break; } } } if (!image) throw new Error('its picture would not go into the room a world has for a sky');
    return { name, image, sun: S.sun, fog: S.fog, night: S.night };
  }

  // a model: its triangles thinned, its pictures made small, a shape for the physics; and all of it kept in the world
  async function model(name, blobs, o = {}) {
    const bytes = async (n) => { const b = blobs.get(n) || [...blobs].find(([k]) => k.toLowerCase() === n.toLowerCase() || k.split('/').pop() === n.split('/').pop())?.[1]; return b ? new Uint8Array(await b.arrayBuffer()) : null; }, R = await readModel(name, bytes), { MeshoptSimplifier } = await import('../vendor/meshopt/simplifier.js'); await MeshoptSimplifier.ready; await nap();
    const T = makeThing(MeshoptSimplifier, R, { most: ROOM.tris * 0.75 }), open = new Map(), pic = (i) => { if (i == null || !R.images[i]) return null; if (!open.has(i)) open.set(i, createImageBitmap(new Blob([R.images[i].bytes], { type: R.images[i].mime }), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }).catch(() => null)); return open.get(i); };
    const geometry = T.parts.reduce((n, p) => n + p.data.length, 0), wear = T.materials.filter((m) => m.albedo != null || m.orm != null || m.normal != null).length || 1, share = Math.max(24000, (ROOM.text * 0.94 - geometry) / wear); let thing = null, why = '';
    for (const k of [1, 0.7, 0.45]) {
      const materials = []; for (const m of T.materials) { const out = { base: m.base, rough: m.rough, metal: m.metal, ...(m.blend ? { blend: true } : {}), ...(m.cut ? { cut: m.cut } : {}), ...(m.emissive ? { emissive: m.emissive } : {}) }, most = share * k, [c, n, r, a] = await Promise.all([pic(m.albedo), pic(m.normal), pic(m.orm), pic(m.occlusion)]), side = (b) => { const w = Math.min(512, b.width), h = Math.max(8, Math.round(w * b.height / b.width / 8) * 8); return [w, Math.min(1024, h)]; }, put = (b, part, kind = 'image/jpeg', paint = null) => { let [w, h] = side(b), u = ''; for (;;) { const [cv, g] = canvas(w, h); g.imageSmoothingQuality = 'high'; g.drawImage(b, 0, 0, w, h); if (paint) paint(g, w, h); for (let q = 0.88; q >= 0.4; q -= 0.08) { u = cv.toDataURL(kind, q); if (u.length <= most * part) return u; } if (w <= 128) return u; w = Math.round(w / 2); h = Math.round(h / 2); } };
        if (c) out.color = put(c, 0.46, m.cut ? 'image/webp' : 'image/jpeg'); if (n) out.normal = put(n, 0.36);
        // (how much of the sky a place sees may lie in a picture of its own: it goes into the red of the other)
        const first = r || a; if (first) out.orm = put(first, 0.16, 'image/jpeg', (g, w, h) => { const I = g.getImageData(0, 0, w, h), D = I.data, A = a && a !== r ? (() => { const [, x] = canvas(w, h); x.drawImage(a, 0, 0, w, h); return x.getImageData(0, 0, w, h).data; })() : null; for (let i = 0; i < D.length; i += 4) { if (A) D[i] = A[i]; else if (!a) D[i] = 255; if (!r) { D[i + 1] = 255; D[i + 2] = 255; } } g.putImageData(I, 0, 0); }); materials.push(out); await nap(); }
      const { was, scale, dropped, ...rest } = T; void was; void scale; void dropped; const g = checkThing({ ...rest, materials, name: o.name || titleOf(name.split('/').pop().replace(/\.(gltf|glb)$/i, '').replace(/_\d+k$/i, '')), ...(o.by ? { by: o.by } : {}) }); if (g.thing) { thing = g.thing; break; } why = g.why;
    }
    for (const p of open.values()) (await p)?.close?.(); if (!thing) throw new Error(why); return { thing, was: T.was, scale: T.scale, left: [...R.left, ...(T.dropped ? [`${T.dropped} of its materials`] : [])] };
  }

  // ---------------------------------------------------------------------------------------------- making something of them
  const keepThing = (r) => {
    const { thing } = r, all = store.doc.things || {}, base = (thing.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'thing'); let id = base, n = 2; while (Object.hasOwn(all, id) || id === 'constructor') id = `${base}-${n++}`; store.apply([{ op: 'set', id: 'world', path: 'things.' + id, value: thing }], { label: `Bring in ${thing.name}` }); store.mark?.(); const at = place?.(THING + id), say = [`${thing.size.map((v) => (v < 1 ? v.toFixed(2) : v.toFixed(1))).join(' by ')} metres, ${thing.tris.toLocaleString()} triangles${r.was > thing.tris ? ` of its ${r.was.toLocaleString()}` : ''}.`, r.scale !== 1 ? 'It was drawn in other units: look at its size.' : '', r.left.length ? `Left behind: ${r.left.join('; ')}.` : ''].filter(Boolean).join(' ');
    toast(say, { kind: 'good', id: 'haven', title: thing.name, icon: 'box', undo: true, ms: 6000 }); return { thing: id, ...(at ? { entity: at } : {}) };
  };
  const keepSky = (s) => { store.apply([{ op: 'set', id: 'world', path: 'sky', value: s }, { op: 'set', id: 'world', path: 'settings.look.sky', value: 'photo' }, { op: 'set', id: 'world', path: 'settings.look.skyTurn', value: 0 }], { label: `Sky: ${s.name}` }); store.mark?.(); toast(s.sun ? 'It lights the world now, and its sun throws the shadows. Turn it under Land and water.' : 'It lights the world now. There is no sun in it, so shadows are faint.', { kind: 'good', id: 'haven', title: s.name, icon: 'sun', undo: true, ms: 5000 }); return { sky: s.name }; };
  const keepSurface = (S, picture, o) => { const id = materials.create({ name: (o.name || S.title).slice(0, 40), picture }, o.thing ?? null, `Surface: ${S.title}`); if (id) toast(o.known ? `${o.name || S.title} is a material of this world now.` : 'Say how wide the picture is, under Repeat: its files do not tell.', { kind: 'good', id: 'haven', title: o.known ? 'Made' : 'Made, two metres wide', icon: 'material', ms: 4200 }); else toast.close?.('haven'); return id ? { material: id } : null; };
  H.picks = (name) => /\.(zip|hdr|glb|gltf|bin)$/i.test(name) || PICTURE.test(name);
  // files, however they come: an archive, pictures one by one, a sky
  H.take = async (list, t = null, o = {}) => {
    const blobs = new Map(), made = []; toast('Reading it', { kind: 'busy', id: 'haven', icon: 'folder' }); await nap();
    try {
      for (const f of list) if (/\.zip$/i.test(f.name)) { let z; try { z = await readZip(f); } catch { throw new Error(`${f.name} could not be opened as an archive`); } for (const [n, b] of z) blobs.set(n, b); } else blobs.set(f.name, f.blob || f);
      const names = [...blobs.keys()].filter((n) => !/__MACOSX/.test(n)), found = names.filter((n) => /\.(glb|gltf)$/i.test(n)), sets = found.length ? [] : setsOf(names), hdr = names.filter((n) => /\.hdr$/i.test(n) || (/\.exr$/i.test(n) && !mapOf(n)));
      // (a surface's archive brings a model of a ball or a plane to show it on: what it is about are its pictures)
      if (found.length === 1 && setsOf(names).length && /textures?\//i.test(names.join(' ')) && o.type !== 'models' && names.some((n) => /\.(blend|mtlx)$/i.test(n)) && names.some((n) => mapOf(n)?.is === 'height')) { sets.push(...setsOf(names)); found.length = 0; }
      if (!sets.length && !hdr.length && !found.length) throw new Error(names.some((n) => /\.(fbx|blend|usdc?|obj|stl|dae)$/i.test(n)) ? 'This model is in a form that is not read here. Save it as glTF: one .glb, or a .gltf with its files.' : names.length === 1 && PICTURE.test(names[0]) ? 'Its name does not say what it is. Poly Haven\u2019s end in _diff, _nor_gl, _rough and so on. For one plain photograph, use From a picture.' : 'There is no surface and no sky in it that can be read here. Look for JPG or PNG pictures at 1K, or an .hdr.');
      for (const S of sets.slice(0, 4)) { const tile = o.tile || 2; const r = keepSurface(S, await surface(S, blobs, { tile }), { ...o, thing: t, known: !!o.tile }); if (r) made.push(r); }
      for (const n of found.slice(0, 4)) made.push(keepThing(await model(n, blobs, o)));
      if (hdr.length && !found.length) { const n = hdr[0]; made.push(keepSky({ ...(await sky(blobs.get(n), (o.name || titleOf(n.split(/[\\/]/).pop().replace(/\.(hdr|exr)$/i, '').replace(/_\d+k$/i, ''))).slice(0, 60), n.split('.').pop().toLowerCase())), ...(o.by ? { by: o.by } : {}) })); }
    } catch (e) { toast(String(e?.message || e), { kind: 'bad', id: 'haven', title: 'Nothing was made of it' }); return []; }
    if (made.length && H.on) H.close(); return made;
  };

  // ---------------------------------------------------------------------------------------------- the shelf
  const fileIn = el('input', { type: 'file', id: 'havenFile', multiple: true, hidden: true, accept: '.zip,.glb,.gltf,.bin,.hdr,.exr,.jpg,.jpeg,.png,.webp' }), find = el('input', { type: 'search', class: 'input', id: 'havenFind', placeholder: 'Find: brick, moss, sunset', 'aria-label': 'Find', autocomplete: 'off' }), grid = el('div', { class: 'hv-grid', id: 'havenGrid' }), say = el('p', { class: 'hint', id: 'havenSay', role: 'status' }), more = el('button', { class: 'tb', type: 'button', id: 'havenMore', hidden: true, text: 'Show more', onclick: () => { shown += PAGE; draw(); } }), away = el('div', { class: 'hv-away', id: 'havenAway', hidden: true });
  const tabs = el('div', { class: 'cluster hv-tabs', role: 'group', 'aria-label': 'What to look for' }, ...Object.entries(WHAT).map(([k, [t, i]]) => el('button', { class: 'tb', type: 'button', data: { haven: k }, onclick: () => turn(k) }, icon(i), t)));
  const root = el('div', { class: 'scrim', id: 'haven', hidden: true }, el('article', { class: 'dialog dialog--wide hv', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'hHaven' }, el('header', { class: 'dialog-head' }, el('h2', { class: 'dialog-title', id: 'hHaven', text: 'Surfaces, things and skies' }), el('button', { class: 'iconbtn', type: 'button', 'aria-label': 'Close', id: 'havenNo', onclick: () => H.close() }, icon('close'))),
    el('div', { class: 'hv-top' }, tabs, el('button', { class: 'tb', type: 'button', id: 'havenOpen', title: 'A .zip, a .glb, pictures one by one, or an .hdr', onclick: () => fileIn.click() }, icon('folder'), 'Open files'), find), el('div', { class: 'dialog-body', id: 'havenBody' }, away, say, grid, more),
    el('footer', { class: 'hv-foot' }, el('a', { href: SITE, target: '_blank', rel: 'noopener', text: 'Powered by Poly Haven' }), el('span', { text: ' Everything there is CC0: free to use for anything, with no credit owed. Arcadia is not part of Poly Haven.' }))), fileIn);
  document.body.append(root); mountIcons(root);
  fileIn.addEventListener('change', () => { const l = [...fileIn.files]; fileIn.value = ''; if (l.length) H.take(l, thing); }); let wait = 0; find.addEventListener('input', () => { clearTimeout(wait); wait = setTimeout(() => { shown = PAGE; draw(); }, 140); });
  root.addEventListener('pointerdown', (ev) => { if (ev.target === root) H.close(); }); root.addEventListener('keydown', (ev) => { ev.stopPropagation(); if (ev.key === 'Escape') { ev.preventDefault(); H.close(); } });
  const ask = async (path) => { const r = await fetch(API + path, { credentials: 'omit' }); if (!r.ok) { const e = new Error(`Poly Haven answered ${r.status}`); e.told = true; throw e; } return r.json(); };
  const bring = async (url) => { if (!/(^|\.)polyhaven\.(org|com)$/.test(new URL(url).hostname)) throw new Error('that file does not lie with Poly Haven'); const r = await fetch(url, { credentials: 'omit' }); if (!r.ok) throw new Error(`the file could not be fetched (${r.status})`); return r.blob(); };
  function turn(tab) { H.tab = tab; shown = PAGE; for (const b of tabs.children) b.setAttribute('aria-pressed', String(b.dataset.haven === tab)); load(); }
  async function load() {
    const tab = H.tab, mine = ++run; if (lists[tab]) { H.state = 'here'; draw(); return; } H.state = 'asking'; away.hidden = true; grid.replaceChildren(); more.hidden = true; say.textContent = 'Asking Poly Haven\u2026';
    try { const all = await ask(`/assets?type=${tab}`); lists[tab] = Object.entries(all).map(([id, a]) => ({ id, name: String(a.name || titleOf(id)), words: [id, a.name, a.category, ...(a.categories || []), ...(a.tags || [])].join(' ').toLowerCase(), pic: /^https:\/\/cdn\.polyhaven\.(com|org)\//.test(a.thumbnail_url || '') ? a.thumbnail_url : `https://cdn.polyhaven.com/asset_img/thumbs/${id}.png?width=256&height=256`, wide: Array.isArray(a.dimensions) && a.dimensions[0] > 0 ? a.dimensions[0] / 1000 : 0, many: a.download_count || 0 })).sort((a, b) => b.many - a.many); if (mine === run) { H.state = 'here'; draw(); } } catch (e) { if (mine === run) { H.state = e?.told ? 'silent' : 'blocked'; far(e); } }
  }
  // the page may not ask, or nobody answers: how to come by the same thing by hand
  function far(e) {
    say.textContent = ''; grid.replaceChildren(); more.hidden = true; away.hidden = false; const sk = H.tab === 'hdris', th = H.tab === 'models';
    away.replaceChildren(el('h3', { text: e?.told ? 'Poly Haven does not answer just now' : 'From here, by way of a download' }), el('p', { text: e?.told ? `${e.message}. Try again in a while, or open files you have.` : 'This page may not fetch from other sites. (On claude.ai no page may; where you host the studio yourself, the whole shelf shows here.)' }),
      el('ol', {}, el('li', {}, 'Open ', el('a', { href: `${SITE}/${H.tab}`, target: '_blank', rel: 'noopener', text: `polyhaven.com/${H.tab}` }), ' and choose one.'), el('li', { text: sk ? 'Set it to 2K and HDR, and download.' : th ? 'Set it to 1K and glTF, and download the ZIP.' : 'Set it to 1K. Download the ZIP, or the JPG pictures one by one: colour, normal (GL), roughness, displacement.' }), el('li', { text: sk ? 'Open the .hdr file here.' : th ? 'Open the ZIP here.' : 'Open them here, all together.' })), el('button', { class: 'tb btn--primary', type: 'button', id: 'havenPick', onclick: () => fileIn.click() }, icon('folder'), 'Open files'), el('p', { class: 'hint', text: th ? 'Any .glb or .gltf of something that stands still opens too. For a person who is to walk: People, Bring somebody.' : 'Surfaces from elsewhere open too, if their names say what each picture is: ambientCG\u2019s do.' })); mountIcons(away);
  }
  function draw() {
    if (H.state !== 'here') return; away.hidden = true; const q = find.value.trim().toLowerCase().split(/\s+/).filter(Boolean), all = lists[H.tab], hit = q.length ? all.filter((a) => q.every((w) => a.words.includes(w))) : all; H.list = hit; say.textContent = hit.length ? `${hit.length.toLocaleString()} ${H.tab === 'hdris' ? 'skies' : H.tab === 'models' ? 'things' : 'surfaces'}${q.length ? '' : ', the most used first'}. Tap one to bring it in.` : 'Nothing by that name. Try a plain word: wood, rust, night.';
    grid.replaceChildren(...hit.slice(0, shown).map((a) => el('button', { class: `hv-card${H.tab === 'hdris' ? ' is-sky' : ''}`, type: 'button', data: { asset: a.id }, onclick: (ev) => choose(a, ev.currentTarget) }, el('img', { src: a.pic, alt: '', loading: 'lazy', decoding: 'async', referrerpolicy: 'origin' }), el('span', { text: a.name })))); more.hidden = hit.length <= shown;
  }
  async function choose(a, card) {
    if (H.busy) return; H.busy = true; card?.setAttribute('aria-busy', 'true'); const tab = H.tab; toast(`Fetching ${a.name}`, { kind: 'busy', id: 'haven', icon: 'folder' });
    try { const F = filesOf(await ask(`/files/${encodeURIComponent(a.id)}`), tab, low()); if (!F.length) throw new Error('it has no files that can be read here'); const got = await Promise.all(F.map(async (f) => { const b = await bring(f.url), n = f.as || f.url.split('/').pop().split('?')[0]; return { name: n, blob: b }; })); await H.take(got, thing, { type: tab, name: a.name, by: 'Poly Haven (CC0)', ...(a.wide ? { tile: Math.min(20, a.wide) } : {}) }); } catch (e) { toast(String(e?.message || e), { kind: 'bad', id: 'haven', title: `${a.name} did not come` }); }
    H.busy = false; card?.removeAttribute('aria-busy');
  }
  H.open = (tab = 'textures', t = null) => { thing = t; back = document.activeElement; H.on = true; root.hidden = false; turn(WHAT[tab] ? tab : 'textures'); (matchMedia('(pointer: fine)').matches ? find : root.querySelector('#havenNo')).focus(); };
  H.close = () => { if (!H.on) return; H.on = false; root.hidden = true; run++; back?.isConnected && back.focus?.(); };
  return H;
}

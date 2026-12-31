// A material is a document: plain JSON that says what a surface is. A world keeps its own (doc.materials: id -> document) and the
// library that comes with the engine is a table in the manifest (manifest.materials; tools/pbr makes it from pictures). Anything built
// from shapes may be made of either. This file is the document, what may be set on it, and how a name is looked up. It draws nothing
// and fetches nothing (render/wear.js does), so the studio, the checks with no screen and the MCP server all read materials by it.
//
//   const { doc, problems } = repairMaterial({ name: 'Rusty crates', from: 'rusty-iron', wear: { moss: 0.3 } });
//   surfaceOf('mat:rust', library, own)  -> everything that is known of a surface, numbers settled, or null when the name says nothing
//
// The document (format "arcadia.material/1"):
//   { schema: 'arcadia.material/1', name: 'Rusty crates',
//     from: 'rusty-iron' | ''      a surface of the library, or none (then it is one plain colour, unless it has a picture)
//     picture: null | { color, normal, orm: 'data:image/jpeg;base64,...', size, tile, tall, grain, lay, mean, rough, metal, relief, face }     its own pictures (frompicture.js makes them)
//     blocks: null | { nodes, links }     what its pictures are made from, where they were put together from blocks (engine/blocks/graph.js). Without a picture beside it, it is drawn when it is first worn
//     color: '#ffffff'             tints the surface; the colour itself where there is none
//     tile?: 1.1                   metres across one repeat of the picture      } left out: as the surface has it
//     relief?: 1.1                 centimetres from its lowest to its highest, as they truly are: mortar lies 1 back, cobbles stand 3 out; 0: none. (parallax.js; close by, and not on every device)
//     rough?: 0.8  metal?: 0       how rough on the whole, how much of it is metal      } its own variation is kept round that
//     coat?: 0  sheen?: 0          clear lacquer over it; the soft light at the edge of cloth
//     feel?: 'metal'               what it weighs, grips and bounces like: one of the plain names (engine/kit.js MATERIALS)
//     turn: 0 degrees   normal: 1 how strongly its relief is shaded   ao: 1 how dark its hollows are   glow: 0   clear: 0 how far one sees through it
//     wear: { moss, wet, dust, snow } 0..1 }
//
// Where a material is named: by its id for a surface of the library ("red-brick"), and as "mat:<id>" for one of the world's own.
export const SCHEMA = 'arcadia.material/1';
export const MAT = 'mat:';
const clone = (v) => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));
const num = (d, min, max, step, label, unit) => ({ t: 'num', d, min, max, step, label, ...(unit ? { unit } : {}) });
// what each plain name is, for a surface that is to weigh and grip like it (the numbers are kit.js MATERIALS'; the names are kept here
// too so that this file needs nothing of the kit)
export const FEELS = ['plain', 'wood', 'stone', 'plaster', 'tile', 'thatch', 'metal', 'rubber', 'ice', 'glass', 'paint'];
export const GROUPS = { wood: 'Wood', stone: 'Stone', brick: 'Brick', metal: 'Metal', cloth: 'Cloth', ground: 'Ground', made: 'Made' };
// opt: may be left out, and then the surface's own value holds
export const FIELDS = {
  name: { t: 'text', d: 'Material', max: 80, label: 'Name' }, from: { t: 'text', d: '', max: 40, label: 'Surface' }, color: { t: 'hex', d: '#ffffff', label: 'Colour' },
  tile: { ...num(1, 0.02, 20, 0.01, 'Repeat', 'm'), opt: true }, turn: num(0, -180, 180, 5, 'Turned', '\u00b0'), relief: { ...num(0, 0, 12, 0.1, 'Relief', 'cm'), opt: true }, normal: num(1, 0, 3, 0.05, 'Shading'),
  rough: { ...num(0.7, 0, 1, 0.01, 'Roughness'), opt: true }, metal: { ...num(0, 0, 1, 0.01, 'Metal'), opt: true }, ao: num(1, 0, 2, 0.05, 'Shade in hollows'),
  coat: { ...num(0, 0, 1, 0.01, 'Clear lacquer'), opt: true }, sheen: { ...num(0, 0, 1, 0.01, 'Sheen of cloth'), opt: true }, glow: num(0, 0, 8, 0.1, 'Glow'), clear: num(0, 0, 1, 0.01, 'See-through'),
  'wear.moss': num(0, 0, 1, 0.01, 'Moss'), 'wear.wet': num(0, 0, 1, 0.01, 'Wet'), 'wear.dust': num(0, 0, 1, 0.01, 'Dust'), 'wear.snow': num(0, 0, 1, 0.01, 'Snow'),
  feel: { t: 'pick', d: 'plain', options: FEELS, label: 'Weighs and grips like', opt: true },
};
// how many a world may keep, how many of them with pictures of their own, and how large one's pictures may be, as text
export const LIMITS = { materials: 64, pictures: 6, pictureText: 262144 };
const PICS = ['color', 'normal', 'orm'], JPEG = /^data:image\/jpeg;base64,[A-Za-z0-9+/]+=*$/;

export const isId = (id) => typeof id === 'string' && /^[a-z][a-z0-9_-]{0,31}$/.test(id) && id !== 'constructor' && id !== 'prototype';
export const isRef = (v) => typeof v === 'string' && isId(v.startsWith(MAT) ? v.slice(MAT.length) : v);
const getPath = (o, parts) => { for (const k of parts) { if (o == null || typeof o !== 'object') return undefined; o = o[k]; } return o; };
const setPath = (o, parts, v) => { for (let i = 0; i < parts.length - 1; i++) o = o[parts[i]] ||= {}; if (v === undefined) delete o[parts[parts.length - 1]]; else o[parts[parts.length - 1]] = v; };

// make a value fit its field: the right type, inside its limits. Returns [value, changed]
export function fit(f, v) {
  if (f.t === 'num') { const n = typeof v === 'number' || (typeof v === 'string' && v.trim() !== '') ? Number(v) : NaN, w = Number.isFinite(n) ? Math.min(f.max, Math.max(f.min, n)) : f.d; return [w, w !== v]; }
  if (f.t === 'bool') return typeof v === 'boolean' ? [v, false] : [f.d, true];
  if (f.t === 'pick') return f.options.includes(v) ? [v, false] : [f.d, true];
  if (f.t === 'hex') { let s = typeof v === 'string' ? v.trim().toLowerCase() : ''; if (Array.isArray(v) && v.length >= 3 && v.every((x) => Number.isFinite(+x))) s = '#' + [0, 1, 2].map((i) => Math.round(Math.min(1, Math.max(0, +v[i])) * 255).toString(16).padStart(2, '0')).join(''); if (/^#[0-9a-f]{3}$/.test(s)) s = '#' + s[1] + s[1] + s[2] + s[2] + s[3] + s[3]; return /^#[0-9a-f]{6}$/.test(s) ? [s, s !== v] : [f.d, true]; }
  const s = String(v ?? f.d).replace(/[\u0000-\u001f]/g, ' ').slice(0, f.max); return [s, s !== v];
}

// A picture of a material's own, whole and within bounds, or null. What it says of itself is mended like the rest. (relief: cm; face: the height, 0..1, that lies level with the face of what wears it; dark: what is dark in it lies high)
const OF_PICTURE = { size: num(512, 16, 2048, 1, ''), tile: num(1, 0.02, 20, 0.01, ''), tall: num(1, 0.2, 5, 0.001, ''), rough: num(0.8, 0, 1, 0.01, ''), metal: num(0, 0, 1, 0.01, ''), relief: num(0.4, 0, 12, 0.001, ''), face: num(0.7, 0, 1, 0.001, ''), mean: { t: 'hex', d: '#808080' }, grain: { t: 'pick', d: '', options: ['', 'up', 'across'] }, run: { t: 'pick', d: 'up', options: ['up', 'long'] }, lay: { t: 'pick', d: 'strewn', options: ['strewn', 'laid', 'drawn'] }, dark: { t: 'bool', d: false } };
export const pictureText = (p) => (p ? PICS.reduce((n, k) => n + (typeof p[k] === 'string' ? p[k].length : 0), 0) : 0);
function repairPicture(p, say) {
  if (p == null || p === false) return null;
  if (typeof p !== 'object' || PICS.some((k) => typeof p[k] !== 'string' || !JPEG.test(p[k]))) { say('picture', 'its pictures are not three JPEG pictures kept as text; left out'); return null; }
  if (pictureText(p) > LIMITS.pictureText) { say('picture', `its pictures are ${Math.round(pictureText(p) / 1024)} KB of text; a material may have ${LIMITS.pictureText / 1024}. Left out`); return null; }
  const out = {}; for (const k of PICS) out[k] = p[k]; for (const [k, f] of Object.entries(OF_PICTURE)) { const [v, changed] = fit(f, p[k] === undefined ? f.d : p[k]); if (changed && p[k] !== undefined) say('picture.' + k, `out of range; set to ${JSON.stringify(v)}`); out[k] = v; } return out;
}

// The blocks a material is made of, looked at from outside: that they are blocks and lines, and not too many. (What they are and whether they fit is graph.js's to say, which has their library.)
export const BLOCK_LIMITS = { nodes: 160, text: 98304 };
export function fitBlocks(b) {
  if (!b || typeof b !== 'object' || Array.isArray(b) || !b.nodes || typeof b.nodes !== 'object' || Array.isArray(b.nodes)) return [null, 'blocks are { nodes: { wall: { is: "bricks3" }, out: { is: "material" } }, links: [["wall", 0, "out", "colour"]] }']; const ids = Object.keys(b.nodes); if (!ids.length) return [null, 'there are no blocks in it']; if (ids.length > BLOCK_LIMITS.nodes) return [null, `it has ${ids.length} blocks; a material can have ${BLOCK_LIMITS.nodes}`];
  if (ids.some((id) => !/^[A-Za-z_][A-Za-z0-9_]{0,39}$/.test(id) || id === '__proto__' || id === 'constructor' || typeof b.nodes[id]?.is !== 'string')) return [null, 'every block has a name of letters, digits and _, and says what it is'];
  const out = { nodes: clone(b.nodes), links: (Array.isArray(b.links) ? b.links : []).filter((l) => Array.isArray(l) && l.length >= 3 && l.length <= 4).map((l) => clone(l)) }, n = JSON.stringify(out).length; return n > BLOCK_LIMITS.text ? [null, `it is ${Math.round(n / 1024)} KB of text; ${BLOCK_LIMITS.text / 1024} is the most`] : [out, null];
}
// Check a whole document and mend what can be mended. Returns { doc, problems }. known: the library's ids (a table or a set), where they
// are known: a surface that is not among them is taken out, and the material is its plain colour.
export function repairMaterial(m, known = null) {
  const problems = [], say = (path, message) => problems.push({ id: 'material', path, message }), out = { schema: SCHEMA };
  if (!m || typeof m !== 'object' || Array.isArray(m)) { say('', 'a material must be a document like { "name": "Rusty crates", "from": "rusty-iron" }'); m = {}; }
  if (m.schema !== undefined && m.schema !== SCHEMA) say('schema', `the schema should be "${SCHEMA}"`);
  for (const [path, f] of Object.entries(FIELDS)) {
    const parts = path.split('.'), given = getPath(m, parts); if (given == null || given === '') { if (!f.opt) setPath(out, parts, path === 'name' && given === '' ? 'Material' : clone(f.d)); continue; }
    const [v, changed] = fit(f, given); if (changed) say(path, `"${path}" was out of range or the wrong type; set to ${JSON.stringify(v)}`); setPath(out, parts, v);
  }
  if (out.from) { const has = !known ? isId(out.from) : known instanceof Set ? known.has(out.from) : Object.hasOwn(known, out.from); if (!has) { say('from', `the library has no surface called "${out.from.slice(0, 40)}"; the material is its plain colour`); out.from = ''; } }
  const pic = repairPicture(m.picture, say); if (pic) out.picture = pic; if (m.blocks != null) { const [b, why] = fitBlocks(m.blocks); if (b) out.blocks = b; else say('blocks', `${why}; left out`); }
  for (const k of Object.keys(m)) if (k !== 'schema' && k !== 'picture' && k !== 'blocks' && k !== 'wear' && !(k in FIELDS)) say(k, `a material has nothing called "${k.slice(0, 40)}"; it has ${Object.keys(FIELDS).join(', ')}`);
  for (const k of Object.keys(m.wear && typeof m.wear === 'object' ? m.wear : {})) if (!('wear.' + k in FIELDS)) say('wear.' + k, `wear has nothing called "${k.slice(0, 40)}"; it has moss, wet, dust, snow`);
  return { doc: out, problems };
}
export const newMaterial = (name = 'Material', over = {}) => repairMaterial({ name, ...over }).doc;

// One field of a material set by its path ("rough", "wear.moss"); null or undefined on one that may be left out gives it back to the
// surface. Changes the document and returns the value it had (null where it had none). Throws, with what there is, for a field there is not.
export function setMaterial(m, path, value, known = null) {
  const f = Object.hasOwn(FIELDS, path) ? FIELDS[path] : null, parts = String(path).split('.');
  if (path === 'picture') { const old = m.picture ? clone(m.picture) : null, said = []; if (value == null) delete m.picture; else { const p = repairPicture(value, (at, message) => said.push(message)); if (!p) throw new Error(said[0]); m.picture = p; } return old; }
  // (other blocks make another picture: the one that was there goes, and it is drawn afresh)
  if (path === 'blocks') { const old = m.blocks ? clone(m.blocks) : null; if (value == null) delete m.blocks; else { const [b, why] = fitBlocks(value); if (!b) throw new Error(why); m.blocks = b; } delete m.picture; return old; }
  if (!f) throw new Error(`a material has nothing called "${String(path).slice(0, 40)}" to set; it has ${Object.keys(FIELDS).join(', ')}, picture and blocks`);
  const old = getPath(m, parts);
  if (path === 'from' && value && known && !Object.hasOwn(known, value)) throw new Error(`the library has no surface called "${String(value).slice(0, 40)}"; it has ${Object.keys(known).join(', ')}`);
  setPath(m, parts, value == null ? (f.opt ? undefined : clone(f.d)) : fit(f, value)[0]); return old === undefined ? null : old;
}

// ---- what a name stands for
// library: manifest.materials; own: doc.materials. Both forms end as one: everything the drawing and the physics need, settled.
//   { ref, label, group, id (in the library) | null, picture | null, color [r, g, b] as shown, tile, tall, grain, run, lay, mean, rough, metal, ownRough, ownMetal,
//     normal, ao, coat, sheen, glow, clear, turn, wear, relief (cm, as it lies here: a picture laid larger is deeper too), face, grows (grass comes up through it), feel }
const rgbOf = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
export function surfaceOf(ref, library = {}, own = {}) {
  if (typeof ref !== 'string' || !ref) return null; library ||= {}; own ||= {};
  const mine = ref.startsWith(MAT) ? (Object.hasOwn(own, ref.slice(MAT.length)) ? own[ref.slice(MAT.length)] : null) : null, id = mine ? mine.from : ref; if (ref.startsWith(MAT) && !mine) return null;
  const L = id && Object.hasOwn(library, id) ? library[id] : null; if (!L && !mine) return null;
  const p = mine?.picture || null, s = p || L, m = mine || {}, w = m.wear || {};
  return { ref, label: mine ? m.name : L.label, group: L?.group || 'made', id: L && !p ? id : null, picture: p, color: mine ? rgbOf(m.color || '#ffffff') : [1, 1, 1], tile: m.tile ?? s?.tile ?? 1, own: s?.tile ?? 1, tall: s?.tall ?? 1, grain: s?.grain || '', run: runOf(s), lay: s?.lay || 'strewn', mean: s ? rgbOf(s.mean || '#808080') : [1, 1, 1],
    rough: m.rough ?? s?.rough ?? 0.7, metal: m.metal ?? s?.metal ?? 0, ownRough: s?.rough ?? 0.7, ownMetal: s?.metal ?? 0, normal: m.normal ?? 1, ao: m.ao ?? 1, coat: m.coat ?? s?.coat ?? 0, sheen: m.sheen ?? s?.sheen ?? 0, glow: m.glow ?? 0, clear: m.clear ?? 0, turn: m.turn ?? 0,
    wear: { moss: w.moss ?? 0, wet: w.wet ?? 0, dust: w.dust ?? 0, snow: w.snow ?? 0 }, relief: m.relief ?? (s?.relief ?? 0) * (m.tile ?? s?.tile ?? 1) / (s?.tile ?? 1), face: s?.face ?? 0.7, grows: !p && !!L?.grows, feel: m.feel || L?.feel || 'plain' };
}
// which way a surface lies on a thing: along its longest side ('long': floorboards, brushed metal), or the right way up ('up': bricks, slates, panelling)
const runOf = (s) => s?.run || 'up';

// How a thing's own settings are read when what it is made of is a surface and not a plain name: the plain name that it weighs and grips
// like, starred (kit.js: "wood*" is wood to the physics and marks what is to be dressed), and the surface's mean colour until its
// pictures are here. -> { p, ref }: ref is null, and p as it was, for a thing made of something plain or of nothing that is known.
export function worn(p, library, own, key = 'mat') {
  const ref = p ? p[key] : null; if (typeof ref !== 'string' || FEELS.includes(ref)) return { p, ref: null };
  const s = surfaceOf(ref, library, own); if (!s) return { p: { ...p, [key]: 'plain' }, ref: null };
  return { p: { ...p, [key]: s.feel + '*', ...('color' in p ? { color: s.color.map((c, i) => c * s.mean[i]) } : {}) }, ref };
}

// who in a world is made of one of its materials: the things that name it, the models whose shapes do, the ground
export function usersOf(doc, id) {
  const ref = MAT + id, out = []; for (const e of Object.values(doc.entities || {})) if (Object.values(e.p || {}).includes(ref)) out.push({ id: e.id, name: e.name, path: Object.keys(e.p).filter((k) => e.p[k] === ref).map((k) => 'p.' + k) });
  for (const [mid, m] of Object.entries(doc.models || {})) if (m.shapes?.some((s) => s.finish === ref)) out.push({ model: mid, name: m.name }); if (doc.settings?.ground?.surface === ref) out.push({ ground: true, name: 'the ground' }); return out;
}

// which surfaces of the library a world wears: what has to travel with it (tools/build_web.mjs)
export function surfacesIn(doc, library = {}) {
  const refs = [doc.settings?.ground?.surface]; for (const e of Object.values(doc.entities || {})) refs.push(...Object.values(e.p || {}).filter((v) => typeof v === 'string')); for (const m of Object.values(doc.models || {})) for (const s of m.shapes || []) refs.push(s.finish);
  return [...new Set(refs.map((r) => (typeof r === 'string' && r.startsWith(MAT) ? doc.materials?.[r.slice(MAT.length)] : r)).map((r) => (r && typeof r === 'object' ? (r.picture || r.blocks ? null : r.from) : r)).filter((id) => typeof id === 'string' && Object.hasOwn(library, id)))];
}

// a material in a line, for a model to read; its pictures are said, not shown
export function materialText(m, id = '') {
  const n = (v) => +(+v).toFixed(2), w = Object.entries(m.wear || {}).filter(([, v]) => v > 0).map(([k, v]) => `${k} ${n(v)}`), said = ['tile', 'relief', 'rough', 'metal', 'coat', 'sheen', 'feel'].filter((k) => m[k] !== undefined).map((k) => `${k} ${typeof m[k] === 'number' ? n(m[k]) : m[k]}`), off = [['turn', 0], ['normal', 1], ['ao', 1], ['glow', 0], ['clear', 0]].filter(([k, d]) => m[k] !== d).map(([k]) => `${k} ${n(m[k])}`);
  return `${id ? MAT + id + ' ' : ''}"${m.name}": ${m.blocks ? `made of ${Object.keys(m.blocks.nodes).length} blocks` : m.picture ? 'from a picture' : m.from ? `the library's ${m.from}` : 'a plain colour'}, ${m.color}${[...said, ...off, ...w].map((s) => ', ' + s).join('')}`;
}
// the same without its pictures' bytes, for whoever reads it to change it: picture is then true, and set back as true it is kept
// does this world have a material that has to be drawn from its blocks where it is played?
export const drawnLive = (doc) => Object.values(doc?.materials || {}).some((m) => m.blocks && !m.picture);
export const readable = (m) => { const d = clone(m); if (d.picture) d.picture = true; return d; };

// Everything somebody needs to know to make things of something, in words small enough to send: what the library has, by kind; what may be set
// on a material; what this world has. (The page's chat and the MCP server both hand this over.)
export function materialGuide(library = {}, own = {}) {
  const say = (f) => (f.t === 'hex' ? `colour "#rrggbb", usually ${f.d}` : f.t === 'text' ? `text up to ${f.max} characters` : f.t === 'pick' ? f.options.join('|') : `number ${f.min} to ${f.max}${f.opt ? '' : `, usually ${f.d}`}${f.unit ? ' ' + f.unit : ''}`), left = '; left out, as the surface has it';
  const surfaces = {}; for (const [g, label] of Object.entries(GROUPS)) { const has = Object.entries(library).filter(([, m]) => m.group === g).map(([id, m]) => [id, `${m.label}, ${+(+m.tile).toFixed(2)} m to a repeat, relief ${+(+m.relief || 0).toFixed(1)} cm, roughness ${+(+m.rough).toFixed(2)}${m.metal > 0.5 ? ', metal' : ''}`]); if (has.length) surfaces[label.toLowerCase()] = Object.fromEntries(has); }
  return { library: surfaces, fields: Object.fromEntries(Object.entries(FIELDS).map(([k, f]) => [k, `${f.label}: ${k === 'from' ? 'a surface of the library, or empty for a plain colour' : say(f)}${f.opt ? left : ''}`])),
    how: 'A surface of the library is named by its id ("red-brick"), a material of this world as "mat:<id>". Either goes in p.mat of a thing that has it (shapes, walls, slabs), in the finish of a shape in a model, or in settings.ground.surface for level ground. A material can also be put together from blocks (noise, bricks, blends and the rest): it is then written in its "blocks", and the guide to blocks says how. Set a whole material at "materials.<id>" on "world", or one field at "materials.<id>.rough", "materials.<id>.wear.moss"; null at "materials.<id>" removes one that nothing is made of.',
    example: { op: 'set', id: 'world', path: 'materials.old-wall', value: { name: 'Old wall', from: 'red-brick', color: '#e8d2c4', wear: { moss: 0.4 } } }, materials_here: Object.fromEntries(Object.entries(own || {}).map(([id, m]) => [id, materialText(m)])) };
}

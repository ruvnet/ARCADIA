// A model is a document: plain JSON that says which simple shapes there are and how they are put together. Nothing in it is
// code and nothing in it is a mesh; build.js turns it into triangles whenever it changes. Everyone who edits a model (touch
// handles, the inspector, Claude in chat) does it through the same few commands, each checked against the catalog and each
// undoable, exactly as worlds are edited (world.js). This file is the document, the catalog's rules for it, and the commands.
//
//   const store = createModelStore(newModel('Mug'));
//   store.apply([{ op: 'add', shape: { kind: 'cylinder', p: { radius: 0.04, height: 0.1 }, pos: [0, 0.05, 0] } }], { label: 'Add the body' });
//   store.apply([{ op: 'set', id: 's1', path: 'p.radius', value: 0.045 }]);   store.undo();   store.redo();
//
// The document (format "arcadia.model/1"). Metres, +y up; the model stands on y = 0 and faces +z.
//   { schema: 'arcadia.model/1', name: 'Mug',
//     settings: { detail: 0.02     metres per cell at final quality (smaller is finer),
//                 crease: 40       degrees; edges sharper than this are shaded as edges, gentler ones as curves,
//                 collider: 'auto' | 'hull' | 'box' | 'shapes' | 'none',
//                 density: 600     kg/m3, used unless mass (kg) is above 0,   mass: 0, friction: 0.6, restitution: 0.2 },
//     shapes: [ { id, name, kind, p: { the kind's own sizes }, pos: [x, y, z], rot: [pitch, yaw, roll] degrees (yaw last, as worlds do),
//                 scale: 1 | [x, y, z],
//                 op: 'add' | 'cut' | 'keep' | 'paint',  blend: 0 (metres of smoothing where it joins),  mirror: null | 'x',
//                 color: '#rrggbb', finish: 'matte' | 'gloss' | 'metal' | 'wood' | 'stone' | 'fabric' | 'skin' | 'rubber' | 'glass' | 'glow' | a material's name ('oak-boards', 'mat:rust'),
//                 rough?, metal?, glow? (0..1, to override the finish),
//                 mods: { shell?, inflate?, taper?, twist?, bend?, bendAxis?, repeat?: { count, axis, spacing, center }, radial?: { count, axis, angle } },
//                 bone?: 'head' (which bone of a character it follows), rigid?: true (follows that bone only, never its neighbours),
//                 hidden?, locked?, parent?: id of a group } ] }
//
// Shapes are combined in list order. `add` joins a shape to what is there, `cut` carves it away (the carved face takes the cutter's
// colour), `keep` leaves only what lies inside it, `paint` recolours the surface inside it and changes no geometry. A `group` is
// combined on its own first, from the shapes that name it as parent, and then joins the rest as one shape with the group's own
// op and blend; its pos, rot and scale carry its children. `mirror: 'x'` adds the reflection across the parent's x = 0.
import { FINISH_NAMES, OPS } from './sdf.js';

export const SCHEMA = 'arcadia.model/1';
export const clone = (v) => v === undefined ? undefined : JSON.parse(JSON.stringify(v));
// the standard character's bones (figure/rig.js); a model may name others if it is built with another rig
export const BONES = ['root', 'hips', 'spine', 'chest', 'neck', 'head', 'upperArmL', 'upperArmR', 'forearmL', 'forearmR', 'handL', 'handR', 'upperLegL', 'upperLegR', 'lowerLegL', 'lowerLegR', 'footL', 'footR', 'trail'];
// field types: num, int, bool, pick, text, vec3, hex (a colour "#rrggbb"), scale (a number or [x, y, z]), points (a list of [x, y] or
// [x, y, z]), nums (a list of numbers). opt: may be absent.
const num = (d, min, max, step, unit, label) => ({ t: 'num', d, min, max, step, ...(unit ? { unit } : {}), ...(label ? { label } : {}) });
const int = (d, min, max, label) => ({ t: 'int', d, min, max, ...(label ? { label } : {}) });
const size3 = (d, label = 'Size') => ({ t: 'vec3', d, min: 0.002, max: 200, step: 0.01, unit: 'm', label });
const points = (dim, d, min, max, label, lo = -200) => ({ t: 'points', dim, d, min: lo, max: 200, minCount: min, maxCount: max, step: 0.01, unit: 'm', label });
const round = num(0, 0, 50, 0.005, 'm', 'Edge rounding');

export const KINDS = {
  box: { label: 'Box', params: { size: size3([1, 1, 1]), round }, about: 'A block. Rounding softens every edge.' },
  ball: { label: 'Ball', params: { radius: num(0.5, 0.001, 100, 0.01, 'm', 'Radius') }, about: 'A sphere.' },
  ellipsoid: { label: 'Ellipsoid', params: { size: size3([1, 0.6, 0.6]) }, about: 'A stretched or squashed ball: bodies, heads, pebbles.' },
  capsule: { label: 'Capsule', params: { radius: num(0.25, 0.001, 100, 0.01, 'm', 'Radius'), height: num(1, 0.002, 200, 0.01, 'm', 'Height'), top: num(0, 0, 100, 0.01, 'm', 'Top radius (0: same)') }, about: 'A rod with round ends, upright. A different top radius makes it taper: limbs, fingers, horns.' },
  cylinder: { label: 'Cylinder', params: { radius: num(0.5, 0.001, 100, 0.01, 'm', 'Radius'), height: num(1, 0.002, 200, 0.01, 'm', 'Height'), round }, about: 'An upright drum.' },
  cone: { label: 'Cone', params: { radius: num(0.5, 0, 100, 0.01, 'm', 'Bottom radius'), top: num(0, 0, 100, 0.01, 'm', 'Top radius'), height: num(1, 0.002, 200, 0.01, 'm', 'Height'), round }, about: 'A cone, or with a top radius a cone with its point cut off.' },
  torus: { label: 'Ring', params: { radius: num(0.5, 0.001, 100, 0.01, 'm', 'Ring radius'), tube: num(0.15, 0.001, 50, 0.005, 'm', 'Thickness radius') }, about: 'A ring lying flat.' },
  wedge: { label: 'Wedge', params: { size: size3([1, 1, 1]), round }, about: 'A ramp: full height at the back (-z), down to nothing at the front (+z).' },
  prism: { label: 'Prism', params: { sides: int(6, 3, 16, 'Sides'), radius: num(0.5, 0.001, 100, 0.01, 'm', 'Radius'), height: num(1, 0.002, 200, 0.01, 'm', 'Height'), round }, about: 'An upright column with flat sides: 3 is a triangle, 6 a hexagon.' },
  pyramid: { label: 'Pyramid', params: { size: size3([1, 1, 1]), sides: int(4, 3, 16, 'Sides') }, about: 'A base rising to a point.' },
  lathe: { label: 'Lathe', params: { points: points(2, [[0.2, 0], [0.3, 0.25], [0.12, 0.5], [0.16, 0.6]], 2, 32, 'Outline [radius, height]'), smooth: { t: 'bool', d: false, label: 'Smooth curve' } }, about: 'An outline spun round the upright axis: vases, bottles, wheels, bowls. Whatever lies between the outline and the axis is solid.' },
  extrude: { label: 'Extrude', params: { points: points(2, [[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]], 3, 48, 'Outline [x, y]'), depth: num(0.2, 0.002, 200, 0.01, 'm', 'Depth'), bevel: num(0, 0, 50, 0.005, 'm', 'Bevel'), round, smooth: { t: 'bool', d: false, label: 'Smooth curve' } }, about: 'A flat outline, drawn facing the front, given depth: blades, signs, gears, letters.' },
  tube: { label: 'Tube', params: { points: points(3, [[0, 0, 0], [0, 0.3, 0], [0.2, 0.5, 0]], 1, 24, 'Path [x, y, z]'), radius: num(0.08, 0.001, 50, 0.005, 'm', 'Radius at the start'), end: num(0, 0, 50, 0.005, 'm', 'Radius at the end (0: same)'), radii: { t: 'nums', d: [], min: 0.001, max: 50, maxCount: 24, label: 'Radius at each point (optional)' }, smooth: { t: 'bool', d: true, label: 'Smooth curve' } }, about: 'A round rod swept along a path, thicker or thinner as it goes: handles, tails, horns, hair, pipes.' },
  group: { label: 'Group', params: {}, about: 'Holds other shapes. They are combined together first, then join the model as one.' },
};
export const MODS = {
  shell: num(0, 0, 50, 0.005, 'm', 'Hollow, wall thickness'), inflate: num(0, -50, 50, 0.005, 'm', 'Inflate (rounds as it grows)'),
  taper: num(0, -0.95, 0.95, 0.05, '', 'Taper (+ narrows the top, - the bottom)'), twist: num(0, -1440, 1440, 5, '\u00b0', 'Twist'), bend: num(0, -360, 360, 5, '\u00b0', 'Bend'), bendAxis: { t: 'pick', d: 'x', options: ['x', 'z'], label: 'Bend towards' },
  'repeat.count': int(1, 1, 64, 'Copies in a row'), 'repeat.axis': { t: 'pick', d: 'x', options: ['x', 'y', 'z'], label: 'Row along' }, 'repeat.spacing': num(1, -200, 200, 0.01, 'm', 'Row spacing'), 'repeat.center': { t: 'bool', d: false, label: 'Row centred on the shape' },
  'radial.count': int(1, 1, 64, 'Copies in a ring'), 'radial.axis': { t: 'pick', d: 'y', options: ['x', 'y', 'z'], label: 'Ring about' }, 'radial.angle': num(360, -360, 360, 5, '\u00b0', 'Ring spans'),
};
const GROUP_MODS = new Set(['shell', 'inflate', 'repeat.count', 'repeat.axis', 'repeat.spacing', 'repeat.center', 'radial.count', 'radial.axis', 'radial.angle']);      // a group cannot be bent, twisted or tapered as a whole
export const FIELDS = {
  name: { t: 'text', d: '', max: 80, label: 'Name' }, pos: { t: 'vec3', d: [0, 0, 0], min: -1000, max: 1000, step: 0.01, unit: 'm', label: 'Position' }, rot: { t: 'vec3', d: [0, 0, 0], min: -3600, max: 3600, step: 1, unit: '\u00b0', label: 'Rotation' },
  scale: { t: 'scale', d: 1, min: 0.01, max: 100, step: 0.01, label: 'Scale' }, op: { t: 'pick', d: 'add', options: OPS, label: 'Combine' }, blend: num(0, 0, 20, 0.005, 'm', 'Blend'),
  mirror: { t: 'pick', d: null, options: [null, 'x'], label: 'Mirror' }, color: { t: 'hex', d: '#b9b4a8', label: 'Colour' }, finish: { t: 'pick', d: 'matte', options: FINISH_NAMES, also: /^(mat:)?[a-z][a-z0-9_-]{0,31}$/, label: 'Finish' },      // (also: a surface of the library by its id, or "mat:<id>": material/material.js. The world the model is in says whether there is one)
  rough: { ...num(0.5, 0, 1, 0.05, '', 'Roughness'), opt: true }, metal: { ...num(0, 0, 1, 0.05, '', 'Metalness'), opt: true }, glow: { ...num(0, 0, 8, 0.1, '', 'Glow'), opt: true },
  bone: { t: 'text', d: '', max: 40, opt: true, options: BONES, label: 'Follows bone' }, rigid: { t: 'bool', d: false, opt: true, label: 'Rigid on its bone' },
  hidden: { t: 'bool', d: false, opt: true, label: 'Hidden' }, locked: { t: 'bool', d: false, opt: true, label: 'Locked' }, parent: { t: 'text', d: '', max: 40, opt: true, label: 'In group' },
};
export const SETTINGS = {
  detail: num(0.02, 0.001, 2, 0.001, 'm', 'Detail (metres per cell; smaller is finer)'), crease: num(40, 1, 180, 1, '\u00b0', 'Crease angle'), collider: { t: 'pick', d: 'auto', options: ['auto', 'hull', 'box', 'shapes', 'none'], label: 'Collider' },
  density: num(600, 1, 30000, 10, 'kg/m\u00b3', 'Density'), mass: num(0, 0, 1e6, 0.1, 'kg', 'Mass (0: from density)'), friction: num(0.6, 0, 2, 0.05, '', 'Friction'), restitution: num(0.2, 0, 1, 0.05, '', 'Bounce'),
  spin: num(-1, -1, 20, 0.05, '', 'Rolling held back (-1: as its form is)'),      // (how much of its spin a second takes away: a ball is given 2.2, so that it does not roll for ever; a great one rolls on at 0.1)
};
export const LIMITS = { shapes: 400, copies: 1024 };

// Everything an inspector or Claude needs to know to edit a model: every kind, modifier, shape field and setting, with labels, limits, steps and defaults.
export function catalog() {
  return { schema: SCHEMA, kinds: KINDS, mods: MODS, groupMods: [...GROUP_MODS], fields: FIELDS, settings: SETTINGS, ops: { add: 'Add: join it to what is there', cut: 'Cut: carve it away', keep: 'Keep: leave only what is inside it', paint: 'Paint: recolour the surface inside it' }, finishes: FINISH_NAMES, bones: BONES, limits: LIMITS };
}

// make a value fit its field: the right type, inside its limits. Returns [value, changed]
export function fit(fld, v) {
  const n1 = (x, d) => { const n = typeof x === 'number' || (typeof x === 'string' && x.trim() !== '') ? Number(x) : NaN; return Number.isFinite(n) ? Math.min(fld.max ?? Infinity, Math.max(fld.min ?? -Infinity, n)) : d; };
  switch (fld.t) {
    case 'num': { const n = n1(v, fld.d); return [n, n !== v]; }
    case 'int': { const n = Math.round(n1(v, fld.d)); return [n, n !== v]; }
    case 'bool': return [!!v, v !== !!v];
    case 'pick': return fld.options.includes(v) || (fld.also && typeof v === 'string' && fld.also.test(v)) ? [v, false] : [fld.d, true];
    case 'text': { const s = String(v ?? fld.d ?? '').slice(0, fld.max || 400); return [s, s !== v]; }
    case 'hex': { let s = typeof v === 'string' ? v.trim().toLowerCase() : ''; if (/^#[0-9a-f]{3}$/.test(s)) s = '#' + s[1] + s[1] + s[2] + s[2] + s[3] + s[3]; return /^#[0-9a-f]{6}$/.test(s) ? [s, s !== v] : [fld.d, true]; }
    case 'vec3': { const ok = Array.isArray(v) && v.length === 3, c = [0, 1, 2].map((i) => n1(ok ? v[i] : NaN, fld.d[i])); return [c, !ok || c.some((x, i) => x !== v[i])]; }
    case 'scale': { if (Array.isArray(v) && v.length === 3) { const c = v.map((x) => n1(x, 1)); return c[0] === c[1] && c[1] === c[2] ? [c[0], c[0] !== v[0]] : [c, c.some((x, i) => x !== v[i])]; } const n = n1(v, fld.d); return [n, n !== v]; }
    case 'points': { const ok = Array.isArray(v) && v.length >= fld.minCount && v.every((p) => Array.isArray(p) && p.length >= fld.dim); if (!ok) return [clone(fld.d), true];
      let changed = v.length > fld.maxCount; const c = v.slice(0, fld.maxCount).map((p) => { const q = []; for (let i = 0; i < fld.dim; i++) { q.push(n1(p[i], 0)); if (q[i] !== p[i]) changed = true; } if (p.length !== fld.dim) changed = true; return q; }); return [c, changed]; }
    case 'nums': { if (v == null) return [[], v !== undefined]; if (!Array.isArray(v)) return [[], true]; const c = v.slice(0, fld.maxCount).map((x) => n1(x, fld.min)); return [c, c.length !== v.length || c.some((x, i) => x !== v[i])]; }
  }
  return [v, false];
}
function getPath(o, parts) { for (const k of parts) { if (o == null) return undefined; o = o[k]; } return o; }
function setPath(o, parts, value) {
  for (let i = 0; i < parts.length - 1; i++) { const k = parts[i]; if (o[k] == null || typeof o[k] !== 'object') o[k] = /^\d+$/.test(parts[i + 1]) ? [] : {}; o = o[k]; }
  const last = parts[parts.length - 1]; if (value === undefined) { if (Array.isArray(o)) o.splice(+last, 1); else delete o[last]; } else o[last] = value;
}
const kindList = () => Object.keys(KINDS).join(', ');

// A shape's modifiers made whole: only those that do something are kept. Throws (or notes a problem) for one that does not exist.
function fitMods(given, kind, problems, id) {
  const out = {}, g = given && typeof given === 'object' ? given : {}, note = (path, message) => { if (problems) problems.push({ id, path, message }); else throw new Error(message); };
  for (const key of Object.keys(g)) {
    if (key === 'repeat' || key === 'radial') { if (g[key] != null && typeof g[key] !== 'object') note('mods.' + key, `"${key}" needs its settings, like { count: 3${key === 'repeat' ? ', axis: "x", spacing: 0.5' : ', axis: "y"'} }; dropped`); else for (const sub of Object.keys(g[key] || {})) if (!MODS[key + '.' + sub]) note(`mods.${key}.${sub}`, `"${key}" has no setting called "${sub}"; it has ${Object.keys(MODS).filter((k) => k.startsWith(key + '.')).map((k) => k.split('.')[1]).join(', ')}`); }
    else if (!MODS[key]) note('mods.' + key, `there is no modifier called "${key}"; the modifiers are shell, inflate, taper, twist, bend, repeat, radial`);
    else if (kind === 'group' && !GROUP_MODS.has(key) && g[key] && key !== 'bendAxis') note('mods.' + key, `a group cannot be given "${key}"; put it on the shapes inside (a group can take shell, inflate, repeat and radial)`);
  }
  for (const [key, fld] of Object.entries(MODS)) {
    const parts = key.split('.'), sub = parts.length === 2 && g[parts[0]] && typeof g[parts[0]] === 'object', v = getPath(g, parts) ?? (sub ? fld.d : undefined); if (v == null || (kind === 'group' && !GROUP_MODS.has(key))) continue;      // a row or ring is always written out whole, in the same order
    const [val, changed] = fit(fld, v); if (changed && problems) problems.push({ id, path: 'mods.' + key, message: `"mods.${key}" was out of range or the wrong type; set to ${JSON.stringify(val)}` });
    if (parts.length === 1) { if (val !== fld.d || key === 'bendAxis') out[key] = val; } else { if (!out[parts[0]]) out[parts[0]] = {}; out[parts[0]][parts[1]] = val; }
  }
  // a row or ring of one is no row at all; the direction of a bend means nothing without a bend
  for (const key of ['repeat', 'radial']) if (out[key] && !(out[key].count > 1)) delete out[key];
  if (!out.bend || out.bendAxis === 'x') delete out.bendAxis;
  return out;
}

// A shape made whole: every field present, every value of the right type and inside its limits. Throws if the kind is unknown
// (or, with no problems list to write to, if it is given a setting it does not have).
export function normalizeShape(s, problems) {
  const k = KINDS[s?.kind]; if (!k) throw new Error(`there is no shape called "${s?.kind}"; the kinds are ${kindList()}`);
  const id = String(s.id ?? '?'), note = (path, v) => problems?.push({ id, path, message: `"${path}" was out of range or the wrong type; set to ${JSON.stringify(v)}` });
  const out = { id, name: '', kind: s.kind, p: {} };
  for (const [name, fld] of Object.entries(FIELDS)) {
    const given = s[name]; if (fld.opt && (given == null || given === false || given === '')) continue;
    const [v, changed] = fit(name === 'name' ? { ...fld, d: k.label } : fld, given === undefined ? clone(name === 'name' ? k.label : fld.d) : given); if (changed && given !== undefined) note(name, v); out[name] = v;
  }
  if (!out.name) out.name = k.label;
  for (const [name, fld] of Object.entries(k.params)) { const given = s.p?.[name], [v, changed] = fit(fld, given === undefined ? clone(fld.d) : given); if (changed && given !== undefined) note('p.' + name, v); out.p[name] = v; }
  for (const name of Object.keys(s.p && typeof s.p === 'object' ? s.p : {})) if (!(name in k.params)) { const message = `a ${k.label.toLowerCase()} has no setting called "${name}"; it has ${Object.keys(k.params).join(', ') || 'none'}`; if (problems) problems.push({ id, path: 'p.' + name, message: message + '; dropped' }); else throw new Error(message); }
  if (s.kind === 'tube' && out.p.radii.length && out.p.radii.length !== out.p.points.length) { const message = `"radii" needs one radius for each of the ${out.p.points.length} points (it has ${out.p.radii.length})`; if (problems) { problems.push({ id, path: 'p.radii', message: message + '; dropped' }); out.p.radii = []; } else throw new Error(message); }
  out.mods = fitMods(s.mods, s.kind, problems, id);
  return out;
}
export const shapeDefaults = (kind) => normalizeShape({ kind, id: '?' });
export function newModel(name = 'Untitled model') { const settings = {}; for (const [k, fld] of Object.entries(SETTINGS)) settings[k] = clone(fld.d); return { schema: SCHEMA, name: String(name).slice(0, 80), settings, shapes: [] }; }

// how many placed shapes a list comes to once rows, rings and mirrors are counted
function copies(shapes) {
  const by = new Map(shapes.map((s) => [s.id, s])), own = (s) => (s.mirror ? 2 : 1) * (s.mods?.repeat?.count || 1) * (s.mods?.radial?.count || 1); let n = 0;
  for (const s of shapes) { if (s.kind === 'group') continue; let c = own(s), p = by.get(s.parent), guard = 0; while (p && guard++ < 16) { c *= own(p); p = by.get(p.parent); } n += c; }
  return n;
}
// Check a whole document and mend what can be mended. Returns { doc, problems }: problems are plain sentences with the id and path they are about.
export function repairModel(doc) {
  const problems = [], out = newModel(typeof doc?.name === 'string' && doc.name ? doc.name : 'Untitled model'), say = (id, path, message) => problems.push({ id, path, message });
  if (!doc || typeof doc !== 'object') { say('model', '', 'a model must be a document like { schema: "arcadia.model/1", name, settings, shapes: [...] }'); return { doc: out, problems }; }
  if (doc.schema !== SCHEMA) say('model', 'schema', `the schema should be "${SCHEMA}"${doc.schema ? ` (it says "${doc.schema}")` : ''}`);
  for (const [k, fld] of Object.entries(SETTINGS)) { const given = doc.settings?.[k]; if (given === undefined) continue; const [v, changed] = fit(fld, given); if (changed) say('model', 'settings.' + k, `"${k}" was out of range or the wrong type; set to ${JSON.stringify(v)}`); out.settings[k] = v; }
  for (const k of Object.keys(doc.settings && typeof doc.settings === 'object' ? doc.settings : {})) if (!SETTINGS[k]) say('model', 'settings.' + k, `a model has no setting called "${k}"; it has ${Object.keys(SETTINGS).join(', ')}`);
  if (doc.shapes !== undefined && !Array.isArray(doc.shapes)) say('model', 'shapes', '"shapes" must be a list');
  const seen = new Set(), list = Array.isArray(doc.shapes) ? doc.shapes : []; let seq = 0, full = false;
  for (const s of list) { const m = /^s(\d+)$/.exec(s?.id); if (m) seq = Math.max(seq, +m[1]); }
  list.forEach((s, i) => {
    if (out.shapes.length >= LIMITS.shapes) { if (!full) say('model', 'shapes', `a model can hold ${LIMITS.shapes} shapes; the rest were left out`); full = true; return; }
    if (!s || typeof s !== 'object') { say('model', 'shapes.' + i, `shape number ${i + 1} is not a shape; left out`); return; }
    let id = s.id == null || s.id === '' ? null : String(s.id);
    if (id === 'model') { say(id, 'id', 'a shape cannot be called "model"; given a new id'); id = null; }
    if (id && seen.has(id)) { say(id, 'id', `two shapes have the id "${id}"; the second was given a new one`); id = null; }
    if (!id) { do { seq++; } while (seen.has('s' + seq) || list.some((o) => o?.id === 's' + seq)); id = 's' + seq; }
    try { out.shapes.push(normalizeShape({ ...s, id }, problems)); seen.add(id); } catch (err) { say(id, 'kind', err.message + '; left out'); }
  });
  // groups: a parent must be there, must be a group, and no shape may sit inside itself
  const by = new Map(out.shapes.map((s) => [s.id, s]));
  for (const s of out.shapes) {
    if (s.parent === undefined) continue; const p = by.get(s.parent);
    if (!p) { say(s.id, 'parent', `"${s.name}" is in a group "${s.parent}" that is not there; moved out of it`); delete s.parent; continue; }
    if (p.kind !== 'group') { say(s.id, 'parent', `"${s.name}" is inside "${p.name}", which is a ${KINDS[p.kind].label.toLowerCase()}, not a group; moved out of it`); delete s.parent; continue; }
    let q = p, n = 0; while (q && n++ < 64) { if (q.id === s.id) break; q = by.get(q.parent); }
    if (q) { say(s.id, 'parent', `"${s.name}" is inside itself; moved out`); delete s.parent; }
  }
  for (const s of out.shapes) {
    if (s.kind === 'lathe' && s.p.points.some((p) => p[0] < 0)) { say(s.id, 'p.points', `the outline of "${s.name}" goes to the wrong side of its axis (a radius below zero); those points were put on the axis`); for (const p of s.p.points) if (p[0] < 0) p[0] = 0; }
    if (s.kind === 'cone' && s.p.radius === 0 && s.p.top === 0) { say(s.id, 'p.radius', `"${s.name}" has no width at either end; its bottom radius was set to 0.5`); s.p.radius = 0.5; }
  }
  const total = copies(out.shapes);
  if (total > LIMITS.copies) say('model', 'shapes', `rows, rings and mirrors make ${total} copies in all; a model can have ${LIMITS.copies}. Lower a count`);
  if (!out.shapes.some((s) => s.op === 'add' && !s.hidden && s.kind !== 'group') && list.length) say('model', 'shapes', 'nothing is added: a model needs at least one shape that is shown and set to "add"');
  return { doc: out, problems };
}
// What is wrong with a document, in plain words; an empty list means it is sound. (repairModel also hands back the mended copy.)
export const validateModel = (doc) => repairModel(doc).problems;

const ROOTS = new Set([...Object.keys(FIELDS), 'p', 'mods']), KEY_ORDER = ['id', 'name', 'kind', 'p', ...Object.keys(FIELDS).filter((k) => k !== 'name'), 'mods'];
// a shape's keys back in their usual order, in place, so a document reads the same however it was arrived at
function tidy(s) { const copy = { ...s }; for (const k of Object.keys(s)) delete s[k]; for (const k of KEY_ORDER) if (k in copy) s[k] = copy[k]; }
export function createModelStore(doc = newModel()) {
  const S = { doc, undoStack: [], redoStack: [], rev: 0 }, listeners = [];
  let seq = 0; const reseq = () => { seq = 0; for (const s of doc.shapes) { const m = /^s(\d+)$/.exec(s.id); if (m) seq = Math.max(seq, +m[1]); } }; reseq();
  const at = (id) => doc.shapes.findIndex((s) => s.id === id), need = (id) => { const i = at(id); if (i < 0) throw new Error(`nothing has the id "${id}"`); return i; };
  S.newId = () => { do { seq++; } while (at('s' + seq) >= 0); return 's' + seq; };
  S.get = (id) => doc.shapes[at(id)];
  S.list = () => doc.shapes.slice();
  S.children = (id) => doc.shapes.filter((s) => s.parent === id);
  S.on = (fn) => { listeners.push(fn); return () => listeners.splice(listeners.indexOf(fn), 1); };
  const checkParent = (id, parent) => {
    const p = doc.shapes[at(parent)]; if (!p) throw new Error(`there is no group with the id "${parent}"`); if (p.kind !== 'group') throw new Error(`"${p.name}" is a ${KINDS[p.kind].label.toLowerCase()}, not a group; only a group can hold other shapes`);
    for (let q = p, n = 0; q && n < 64; q = doc.shapes[at(q.parent)], n++) if (q.id === id) throw new Error('a group cannot be put inside itself');
  };
  const family = (id) => { const out = [id]; for (let i = 0; i < out.length; i++) for (const s of doc.shapes) if (s.parent === out[i] && !out.includes(s.id)) out.push(s.id); return out; };

  // one command, applied to the document; returns the command that undoes it
  function one(op) {
    if (op.op === 'add') {
      const given = op.shape || op.entity; if (!given || typeof given !== 'object') throw new Error('add needs a shape, like { op: "add", shape: { kind: "box" } }');
      if (doc.shapes.length >= LIMITS.shapes) throw new Error(`a model can hold ${LIMITS.shapes} shapes`);
      const s = normalizeShape({ ...given, id: '?' }); if (s.parent !== undefined) checkParent(null, s.parent);                  // checked before it is given an id
      s.id = given.id != null && given.id !== 'model' && at(String(given.id)) < 0 ? String(given.id) : S.newId();
      const index = Number.isInteger(op.index) ? Math.max(0, Math.min(doc.shapes.length, op.index)) : doc.shapes.length; doc.shapes.splice(index, 0, s);
      op.id = s.id; op.shape = clone(s); delete op.entity; return { op: 'remove', id: s.id };      // the command now carries what was really added, so doing it again gives the same thing with the same id
    }
    if (op.op === 'remove') {                                              // a group goes with everything in it
      need(op.id); const ids = new Set(family(op.id)), items = []; doc.shapes.forEach((s, index) => { if (ids.has(s.id)) items.push({ shape: s, index }); });
      for (let i = doc.shapes.length - 1; i >= 0; i--) if (ids.has(doc.shapes[i].id)) doc.shapes.splice(i, 1);
      op.removed = items.map((i) => i.shape.id); return { op: 'restore', id: op.id, items };
    }
    if (op.op === 'restore') { for (const it of op.items) doc.shapes.splice(Math.min(doc.shapes.length, it.index), 0, clone(it.shape)); return { op: 'remove', id: op.id }; }      // put back just where they were
    if (op.op === 'order') { const from = need(op.id), [s] = doc.shapes.splice(from, 1); doc.shapes.splice(Math.max(0, Math.min(doc.shapes.length, op.index | 0)), 0, s); return { op: 'order', id: op.id, index: from }; }
    if (op.op === 'set') {
      const parts = String(op.path).split('.'); let value = clone(op.value); if (value === null) value = undefined;
      if (op.id === 'model') {
        if (op.path === 'name') { const old = doc.name; doc.name = String(value ?? '').slice(0, 80); return { op: 'set', id: 'model', path: 'name', value: old }; }
        const fld = SETTINGS[parts[1]]; if (parts[0] !== 'settings' || parts.length !== 2 || !fld) throw new Error(`a model has no setting "${op.path}"; it has name and settings.${Object.keys(SETTINGS).join(', settings.')}`);
        const old = doc.settings[parts[1]]; doc.settings[parts[1]] = fit(fld, value === undefined ? fld.d : value)[0]; return { op: 'set', id: 'model', path: op.path, value: old };
      }
      const s = doc.shapes[need(op.id)], k = KINDS[s.kind], old = clone(getPath(s, parts)), back = { op: 'set', id: op.id, path: op.path, value: old === undefined ? null : old };
      if (parts[0] === 'kind' || parts[0] === 'id') throw new Error(`"${parts[0]}" cannot be set on a shape; remove it and add another`);
      if (!ROOTS.has(parts[0])) throw new Error(`a shape has nothing called "${parts[0]}" to set; it has ${[...ROOTS].join(', ')}`);
      if (parts[0] === 'p') {
        if (parts.length === 1) { const whole = normalizeShape({ kind: s.kind, id: s.id, p: value || {} }).p; s.p = whole; return back; }
        const fld = k.params[parts[1]]; if (!fld) throw new Error(`a ${k.label.toLowerCase()} has no setting called "${parts[1]}"; it has ${Object.keys(k.params).join(', ') || 'none'}`);
        const prev = s.p[parts[1]], whole = parts.length === 2 ? value : clone(prev); if (parts.length > 2) { if (whole == null || typeof whole !== 'object') throw new Error(`"${parts[1]}" has no parts to set; set "p.${parts[1]}" itself`); setPath(whole, parts.slice(2), value); }
        s.p[parts[1]] = fit(fld, whole === undefined ? clone(fld.d) : whole)[0];
        if (s.kind === 'tube' && s.p.radii.length && s.p.radii.length !== s.p.points.length) {
          if (parts[1] === 'radii') { s.p.radii = prev; throw new Error(`"radii" needs one radius for each of the ${s.p.points.length} points (or none at all)`); }
          const was = s.p.radii; s.p.radii = []; return { op: 'batch', ops: [back, { op: 'set', id: op.id, path: 'p.radii', value: was }] };      // the path changed length: the radii given point by point no longer fit, and go; undo brings both back
        }
        return back;
      }
      if (parts[0] === 'mods') {
        // what undoes any change to the modifiers is the whole of them as they were: setting one can bring or drop its neighbours (a row of one is no row)
        const before = { op: 'set', id: op.id, path: 'mods', value: clone(s.mods) };
        if (parts.length === 1) { s.mods = fitMods(value || {}, s.kind, null, s.id); return before; }
        const key = parts.slice(1).join('.'); if (!MODS[key] && !(parts.length === 2 && (parts[1] === 'repeat' || parts[1] === 'radial'))) throw new Error(`there is no modifier called "${key}"; the modifiers are ${Object.keys(MODS).join(', ')}`);
        const whole = clone(s.mods); setPath(whole, parts.slice(1), value);
        if (parts.length === 3 && value !== undefined && whole[parts[1]].count === undefined) whole[parts[1]].count = 2;      // a row's spacing set on a shape with no row starts a row of two
        s.mods = fitMods(whole, s.kind, null, s.id); return before;
      }
      const fld = FIELDS[parts[0]];
      if (parts[0] === 'parent') { if (value === undefined || value === '') delete s.parent; else { checkParent(s.id, String(value)); s.parent = String(value); tidy(s); } return back; }
      if (value === undefined || (fld.opt && (value === false || value === ''))) { if (!fld.opt && parts.length === 1) s[parts[0]] = clone(parts[0] === 'name' ? k.label : fld.d); else if (parts.length === 1) delete s[parts[0]]; else throw new Error(`"${op.path}" needs a value`); return back; }
      const whole = parts.length === 1 ? value : clone(s[parts[0]]); if (parts.length > 1) { if (whole == null || typeof whole !== 'object') throw new Error(`"${parts[0]}" has no parts to set; set "${parts[0]}" itself`); setPath(whole, parts.slice(1), value); }
      const fresh = !(parts[0] in s); s[parts[0]] = fit(fld, whole)[0]; if (parts[0] === 'name' && !s.name) s.name = k.label; if (fresh) tidy(s);
      return back;
    }
    if (op.op === 'batch') { const inv = []; for (const o of op.ops) inv.unshift(one(o)); return { op: 'batch', ops: inv }; }
    throw new Error(`unknown command "${op.op}"; the commands are add, set, remove, order`);
  }
  function run(ops) {
    const inverse = [];
    try { for (const op of ops) inverse.unshift(one(op)); }
    catch (err) { for (const inv of inverse) { try { one(inv); } catch { /* the document was sound before; undoing cannot fail */ } } throw err; }      // all or nothing
    return inverse;
  }
  const tell = (ops, info) => { S.rev++; const ids = new Set(); for (const o of ops) { if (o.id) ids.add(o.id); for (const r of o.removed || []) ids.add(r); } for (const fn of listeners.slice()) fn({ ops, ids, ...info }); };

  // Apply commands as one step. info: { label, source: 'hand' | 'claude' | ..., merge: key }. Steps with the same merge key in a row
  // fold into one undo step (a drag is many small moves; undo should take the whole drag back).
  S.apply = (ops, info = {}) => {
    ops = ops.map((o) => ({ ...o })); const inverse = run(ops), top = S.undoStack[S.undoStack.length - 1];
    if (info.merge && top && top.merge === info.merge) {
      for (const inv of inverse.slice().reverse()) { const kept = inv.op === 'set' ? top.inverse.find((t) => t.op === 'set' && t.id === inv.id && t.path === inv.path) : null; if (!kept) top.inverse.unshift(inv); }      // the oldest value of each path is the one undo must restore
      for (const o of ops) { const i = o.op === 'set' ? top.ops.findIndex((t) => t.op === 'set' && t.id === o.id && t.path === o.path) : -1; if (i >= 0) top.ops[i] = o; else top.ops.push(o); }
    } else S.undoStack.push({ ops, inverse, label: info.label || describe(ops, doc), source: info.source || 'hand', merge: info.merge || null });
    if (S.undoStack.length > 200) S.undoStack.shift();
    S.redoStack.length = 0; tell(ops, info); return ops;
  };
  S.undo = () => { const step = S.undoStack.pop(); if (!step) return null; const ops = step.inverse.map((o) => clone(o)); run(ops); S.redoStack.push(step); tell(ops, { label: 'Undo: ' + step.label, source: 'undo' }); return step; };
  S.redo = () => { const step = S.redoStack.pop(); if (!step) return null; const ops = step.ops.map((o) => clone(o)); step.inverse = run(ops); S.undoStack.push(step); tell(ops, { label: 'Redo: ' + step.label, source: 'redo' }); return step; };
  S.mark = () => { const top = S.undoStack[S.undoStack.length - 1]; if (top) top.merge = null; };       // end a run of merged steps (the drag is over)
  // swap in another document (open a model): history starts again
  S.replace = (next) => { S.doc = doc = next; S.undoStack.length = 0; S.redoStack.length = 0; reseq(); tell([], { label: 'Open', source: 'open', all: true }); };
  return S;
}

// a few words for the history list
function describe(ops, doc) {
  if (ops.length !== 1) { const adds = ops.filter((o) => o.op === 'add').length, rem = ops.filter((o) => o.op === 'remove').length; return adds && !rem ? `Add ${adds} shapes` : rem && !adds ? `Remove ${rem} shapes` : `${ops.length} changes`; }
  const o = ops[0], name = (id) => id === 'model' ? 'the model' : doc.shapes.find((s) => s.id === id)?.name || id;
  return o.op === 'add' ? `Add ${KINDS[o.shape.kind]?.label.toLowerCase() || o.shape.kind}` : o.op === 'remove' ? `Remove ${o.id}` : o.op === 'set' ? `Change ${String(o.path).split('.').pop()} of ${name(o.id)}` : 'Reorder';
}

// The model in a few lines, for a model to read: one line a shape, children under their group, numbers short.
export function summarize(doc, max = 400) {
  const n = (v) => +(+v).toFixed(4), js = (o) => JSON.stringify(o, (k, v) => typeof v === 'number' ? n(v) : v), shapes = doc.shapes || [], lines = [`${doc.name || 'Model'}: ${shapes.length} shape${shapes.length === 1 ? '' : 's'}, detail ${n(doc.settings?.detail ?? 0.02)} m, collider ${doc.settings?.collider || 'auto'}`];
  const ids = new Set(shapes.map((s) => s.id)), kidsOf = (id) => shapes.filter((s) => (ids.has(s.parent) && s.parent !== s.id ? s.parent : undefined) === id); let count = 0;
  (function walk(id, depth) {
    for (const s of kidsOf(id)) {
      if (count++ >= max) return;
      const z = Array.isArray(s.scale) ? s.scale.map(n).join(',') : n(s.scale ?? 1), extra = Object.keys(s.p || {}).length ? ' ' + js(s.p) : '';
      lines.push(`${'  '.repeat(depth)}${s.id} ${s.kind} "${s.name}" ${s.op}${s.blend ? ' blend ' + n(s.blend) : ''} pos ${(s.pos || [0, 0, 0]).map(n).join(',')}${(s.rot || []).some(Boolean) ? ' rot ' + s.rot.map(n).join(',') : ''}${z !== 1 ? ' scale ' + z : ''}${s.kind === 'group' && s.op !== 'paint' ? '' : ` ${s.color} ${s.finish}`}${s.mirror ? ' mirror ' + s.mirror : ''}${extra}${Object.keys(s.mods || {}).length ? ' mods ' + js(s.mods) : ''}${s.bone ? ' bone ' + s.bone + (s.rigid ? ' rigid' : '') : ''}${s.hidden ? ' hidden' : ''}${s.locked ? ' locked' : ''}`);
      if (s.kind === 'group' && depth < 12) walk(s.id, depth + 1);
    }
  })(undefined, 0);
  if (shapes.length > max) lines.push(`... and ${shapes.length - max} more`);
  return lines.join('\n');
}
export { getPath };

// Grown trees as the rest of the engine meets them: which kinds a world may use and what each can be set to, the document of a tree
// somebody designed (arcadia.tree/1, kept in doc.trees), what physics is told of one, and where the trees of a wood stand. Numbers
// only: nothing is grown here, so the catalogue, a test and a server can ask.
//
//   treeKinds()  ownKind(id, doc)              entries for the catalogue: "tree:cherry", "tree:wood", "tree:<one of the world's own>"
//   treeOf(kind, p, trees) -> { doc, scale, shed }      which tree a thing of this kind is: the document it is grown from, how large it stands
//   treeDef(doc, scale) -> what physics is told        standOf(p, ctx, trees) -> [{ doc, pos, yaw, scale, tint }] the trees of a wood
//   repairTree(doc) -> { doc, problems }
import { SPECIES, SPECIES_IDS, FORMAT, whole } from './species.js';
import { CROWNS } from './crown.js';
import { clock } from './shape.js';
import { ezPlan, repairEz, EZ_BASE } from './ez.js';
import { EZ_PRESETS } from './ezpresets.js';
import { clamp, stream, hash } from './sums.js';

export { FORMAT, SPECIES_IDS };
export const TREE = 'tree:', WOOD = 'wood';
export const TREE_RESERVED = [...SPECIES_IDS, WOOD];      // (a tree of the world's own cannot take these for its id)
const SEASONS = ['spring', 'summer', 'autumn', 'winter'];

// What can be said of a tree. The first few are what most people want; the rest is how far it departs from its kind.
export const TREE_FIELDS = {
  species: { t: 'pick', d: 'cherry', options: SPECIES_IDS, label: 'Species' }, seed: { t: 'int', d: 1, min: 0, max: 99999, label: 'Seed' },
  age: { t: 'num', d: 60, min: 1, max: 100, step: 1, unit: 'yr', label: 'Age' }, size: { t: 'num', d: 1, min: 0.3, max: 2.5, step: 0.05, label: 'Size' },
  season: { t: 'pick', d: 'summer', options: SEASONS, label: 'Season' }, full: { t: 'num', d: 1, min: 0.1, max: 1.6, step: 0.05, label: 'How full' }, shed: { t: 'num', d: 0, min: 0, max: 150, step: 1, unit: '/s', label: 'Falling' },
  crown: { t: 'pick', d: 'own', options: ['own', ...Object.keys(CROWNS)], label: 'Crown' }, height: { t: 'num', d: 1, min: 0.5, max: 1.6, step: 0.02, label: 'Tall' }, spread: { t: 'num', d: 1, min: 0.5, max: 1.6, step: 0.02, label: 'Wide' },
  lean: { t: 'num', d: 1, min: 0, max: 4, step: 0.1, label: 'Lean' }, gnarl: { t: 'num', d: 1, min: 0, max: 3, step: 0.05, label: 'Gnarled' }, twist: { t: 'num', d: 0, min: -1, max: 1, step: 0.05, label: 'Twist' }, angle: { t: 'num', d: 1, min: 0.5, max: 1.6, step: 0.02, label: 'Branch angle' },
  light: { t: 'num', d: 0, min: -0.5, max: 0.8, step: 0.02, label: 'Reaches for light' }, weight: { t: 'num', d: 0, min: -0.5, max: 0.8, step: 0.02, label: 'Weighed down' }, taper: { t: 'num', d: 1, min: 0.5, max: 1.8, step: 0.02, label: 'Taper' }, stone: { t: 'num', d: 0, min: 0, max: 1.6, step: 0.05, unit: 'm', label: 'Stone beneath' },
};
const fit = (f, v) => {
  if (f.t === 'pick') return f.options.includes(v) ? [v, false] : [f.d, true]; if (f.t === 'bool') return [!!v, v !== !!v];
  let n = Number(v); if (!Number.isFinite(n)) return [f.d, true]; n = clamp(n, f.min, f.max); if (f.t === 'int') n = Math.round(n); return [n, n !== v];
};
const round = (v) => Math.round(v * 1000) / 1000;

// A tree's document made whole: every field there and inside its limits. What a painted crown is made of: up to 24 round clouds, each [x, y, z, radius], metres from the foot
export function repairTree(given) {
  // ("oak-medium": one of EZ-Tree's own, whole, but for what else is said)
  if (given && typeof given.ez === 'string') { const P = Object.hasOwn(EZ_PRESETS, given.ez) ? EZ_PRESETS[given.ez] : null; given = P ? { name: P.name, species: P.species, seed: P.seed, age: 100, ...Object.fromEntries(Object.entries(given).filter(([, v]) => v != null)), ez: P.ez } : { ...given, ez: {} }; }
  const problems = [], g = given && typeof given === 'object' && !Array.isArray(given) ? given : {}, S = SPECIES[g.species], out = { format: FORMAT, name: String(typeof g.name === 'string' && g.name.trim() ? g.name.trim() : SPECIES[g.species]?.label || 'Tree').slice(0, 60) };
  for (const [k, f] of Object.entries(TREE_FIELDS)) { const d = k === 'age' && S ? S.age : k === 'season' && S ? S.season : f.d; if (g[k] == null) { out[k] = d; continue; } const [v, changed] = fit({ ...f, d }, g[k]); out[k] = v; if (changed) problems.push({ path: k, message: `"${k}" was out of range or the wrong type; set to ${JSON.stringify(v)}` }); }
  const B = Array.isArray(g.blobs) ? g.blobs.filter((b) => Array.isArray(b) && b.length >= 4 && b.slice(0, 4).every((v) => Number.isFinite(+v))).slice(0, 24).map((b) => [clamp(+b[0], -20, 20), clamp(+b[1], 0, 30), clamp(+b[2], -20, 20), clamp(+b[3], 0.1, 8)].map(round)) : [];
  if (g.blobs != null && (!Array.isArray(g.blobs) || B.length !== g.blobs.length)) problems.push({ path: 'blobs', message: 'a painted crown is up to 24 clouds, each [x, y, z, radius]; what was not one was left out' });
  if (B.length) out.blobs = B; if (out.crown === 'painted' && !B.length) { out.crown = 'own'; problems.push({ path: 'crown', message: 'a painted crown needs its clouds (blobs); the species keeps its own' }); }
  // (limbs as EZ-Tree grows them, from its settings: ez.js. The species then says whose leaves and bark it wears)
  if (g.ez != null) { const r = repairEz(g.ez); if (r.ez) { if (r.ez.seed !== undefined && g.seed == null) out.seed = Math.min(TREE_FIELDS.seed.max, r.ez.seed); delete r.ez.seed; out.ez = r.ez; } for (const m of r.problems) problems.push({ path: 'ez', message: m }); }
  for (const k of Object.keys(g)) if (!(k in TREE_FIELDS) && !['format', 'name', 'blobs', 'ez'].includes(k)) problems.push({ path: k, message: `a tree has no setting called "${k}"; dropped` });
  return { doc: out, problems };
}

// ---- the catalogue
const LOW = new Set(['fern', 'reed', 'azalea']), SHED = { cherry: 14, wisteria: 6 };      // (what one steps through; what lets go of its petals unasked)
const field = (k, d) => ({ ...TREE_FIELDS[k], ...(d !== undefined ? { d } : {}) });
export function treeKinds() {
  const out = {}; for (const id of SPECIES_IDS) { const S = SPECIES[id]; out[TREE + id] = { label: S.label, about: S.about, body: LOW.has(id) ? 'none' : 'fixed', params: { seed: field('seed'), age: field('age', S.age), size: field('size'), season: field('season', S.season), full: field('full'), shed: field('shed', SHED[id] || 0), ...(id === 'blackpine' ? { stone: field('stone') } : {}) } }; }
  out[TREE + WOOD] = { label: 'Wood', about: 'Many trees over a stretch of ground, a few kinds of each species between them.', body: 'fixed', spreads: true, params: {
    species: { t: 'pick', d: 'mixed', options: ['mixed', ...SPECIES_IDS], label: 'Species' }, many: { t: 'int', d: 40, min: 1, max: 500, label: 'Trees' }, area: { t: 'vec2', d: [60, 60], min: 4, max: 600, step: 1, unit: 'm', label: 'Over' }, gap: { t: 'num', d: 5, min: 0.5, max: 40, step: 0.5, unit: 'm', label: 'Apart' }, clear: { t: 'num', d: 0, min: 0, max: 280, step: 1, unit: 'm', label: 'Clearing in the middle' },
    kinds: { t: 'int', d: 3, min: 1, max: 6, label: 'Different trees' }, age: { t: 'num', d: 60, min: 1, max: 100, step: 1, unit: 'yr', label: 'Age' }, ages: { t: 'num', d: 0.3, min: 0, max: 1, step: 0.05, label: 'Ages vary' }, season: { t: 'pick', d: 'own', options: ['own', ...SEASONS], label: 'Season' }, full: field('full'), shed: field('shed'), seed: field('seed'), ways: { t: 'num', d: 0, min: 0, max: 20, step: 0.5, unit: 'm', label: 'Keeps off trodden ways by' } } };
  return out;
}
// one of the world's own: it is grown as its document says; a thing made from it can take another seed (0: the one it was drawn with) and size
export const ownKind = (id, doc) => ({ label: doc.name || 'Tree', group: 'Trees', body: LOW.has(doc.species) ? 'none' : 'fixed', tree: id, grown: doc, scalable: false, thumb: null, params: { seed: { t: 'int', d: 0, min: 0, max: 99999, label: 'Seed (0: its own)' }, size: { t: 'num', d: 1, min: 0.3, max: 2.5, step: 0.05, label: 'Size' } } });

export function treeOf(kind, p = {}, trees = {}) {
  const id = kind.slice(TREE.length); if (SPECIES[id]) { const { size = 1, shed = 0, ...rest } = p; return { doc: whole({ species: id, ...rest, size: 1 }), scale: size, shed }; }
  const own = trees && Object.hasOwn(trees, id) ? trees[id] : null; if (!own) return null; const { size = 1, shed = 0, name, format, ...rest } = own; return { doc: whole({ ...rest, crown: own.crown === 'own' ? null : own.crown, size: 1, ...(p.seed ? { seed: p.seed } : {}) }), scale: size * (p.size ?? 1), shed };
}

// What stands in the way: the trunk and what is thick at its foot; the posts of a frame; the stone under a pine. A bush or a fern gives way.
// (whole: with the crown, for the editor, where a tree is picked by its leaves as often as by its trunk)
export function treeDef(doc, scale = 1, whole_ = false) {
  const S0 = SPECIES[doc.species] || SPECIES.oak, S = doc.ez ? ezSize(doc, S0) : S0, C = clock(doc.age), s = scale, y0 = doc.stone > 0.05 && S.habit === 'pads' ? doc.stone * 0.9 : 0, tall = (y0 + S.tall * doc.height * C.high) * s, wide = Math.max(0.3, S.wide * doc.spread * C.wide) * s, r = Math.max(0.03, S.base * Math.pow(C.high, 1.15) * Math.pow(doc.height, 0.5)) * s, size = [round(wide * 2), round(tall), round(wide * 2)];
  const foot = Math.max(0.5 * s, Math.min(tall * 0.7, (S.trunk ?? S.tall * 0.3) * doc.height * C.high * s)), cyl = (x, z, rad, h, y = 0) => ({ type: 'cylinder', axis: 'y', halfHeight: round(h / 2), radius: round(rad), center: [round(x), round(y + h / 2), round(z)] }), parts = [];
  if (S.habit === 'vine') { const w = S.frame[0] * doc.spread * s, d = S.frame[1] * doc.spread * s, h = S.frame[2] * doc.height * s; for (const x of [-1, 0, 1]) for (const z of [-1, 1]) parts.push({ type: 'box', half: [0.07 * s, h / 2, 0.07 * s], center: [x * w / 2, h / 2, z * d / 2] }); parts.push({ type: 'box', half: [w / 2 + 0.25 * s, 0.09 * s, d / 2 + 0.25 * s], center: [0, h + 0.06 * s, 0] }); }
  else if (S.habit === 'canes') parts.push(cyl(0, 0, S.gap * Math.sqrt(S.canes) * 0.5 * doc.spread * s, Math.min(tall, 3 * s)));
  else if (LOW.has(S.id)) parts.push(cyl(0, 0, wide * 0.7, Math.max(0.2, tall * 0.8)));
  else { parts.push(cyl(0, 0, r * 1.15, y0 * s + foot, 0)); if (y0) parts.push(cyl(0, 0, (0.62 * doc.stone + 0.5) * s, doc.stone * s * 0.85)); }
  if (whole_ && !LOW.has(S.id) && S.habit !== 'vine') parts.push({ type: 'ball', radius: round(Math.min(wide * 0.8, tall * 0.42)), center: [0, round(tall * 0.62), 0] });
  return { label: S.label, size, mass: 900, friction: 0.8, restitution: 0.05, collider: parts.length === 1 ? parts[0] : { type: 'multi', parts } };
}

// how large a tree of EZ-Tree's limbs gets: they have to be grown to know (once for the same settings)
const sizes = new Map(); export function ezSize(doc, S) { const key = JSON.stringify([doc.ez, doc.seed]); let v = sizes.get(key); if (!v) { const P = ezPlan(doc.ez, S, { seed: doc.seed }); v = { tall: P.tall, wide: P.wide, trunk: Math.max(0.4, P.foot * 0.9), base: P.thick }; sizes.set(key, v); if (sizes.size > 40) sizes.delete(sizes.keys().next().value); } return { ...S, id: S.id, habit: 'broad', ...v, base: v.base / Math.max(0.05, Math.pow(clock(100).high, 1.15)) }; }
// Where the trees of a wood stand: strewn, none nearer another than the gap, none on what is built or in the water, nor (ways) on a path that was trodden or mown there (ctx: kit.js spreadCtx, and land/trodden.js). The same
// places every time for the same numbers. A few different trees are grown and stand many times over, each turned and sized its own way.
const MIX = ['oak', 'birch', 'maple', 'birch', 'oak', 'spruce'];
export function standOf(p, ctx = {}) {
  const R = stream(p.seed ?? 1, 611), [w, d] = p.area, out = [], keep = ctx.keep || (() => true), at = ctx.heightAt || (() => 0), cell = Math.max(0.5, p.gap), near = new Map(), key = (i, j) => i * 4096 + j, docs = [];
  for (let k = 0; k < p.kinds; k++) { const species = p.species === 'mixed' ? MIX[k % MIX.length] : p.species, S = SPECIES[species], age = clamp(p.age * (S.age / 65) * (1 + p.ages * 1.1 * (k / Math.max(1, p.kinds - 1) - 0.5)), 2, 100); docs.push(whole({ species, seed: 1 + (hash(p.seed ?? 1, k, 3) % 997), age: Math.round(age), season: p.season === 'own' ? S.season : p.season, full: p.full, size: 1 })); }
  for (let n = 0; n < p.many * 30 && out.length < p.many; n++) {
    const x = (R() - 0.5) * w, z = (R() - 0.5) * d, turn = R() * 360, big = 0.82 + 0.36 * R(), kind = Math.min(p.kinds - 1, Math.floor(R() * p.kinds)), a = R(), b = R(); if (p.clear > 0 && Math.hypot(x, z) < p.clear) continue; const i = Math.floor(x / cell) + 2048, j = Math.floor(z / cell) + 2048; let ok = true;
    for (let u = -1; u <= 1 && ok; u++) for (let v = -1; v <= 1 && ok; v++) for (const q of near.get(key(i + u, j + v)) || []) if ((q[0] - x) ** 2 + (q[1] - z) ** 2 < p.gap * p.gap) { ok = false; break; } if (!ok || !keep(x, z, 0.6) || (p.ways > 0 && ctx.trodden?.(x, z, p.ways))) continue;
    if (!near.has(key(i, j))) near.set(key(i, j), []); near.get(key(i, j)).push([x, z]); out.push({ doc: docs[kind], pos: [round(x), round(at(x, z)), round(z)], yaw: round(turn), scale: round(big), tint: [0.92 + 0.16 * a, 0.95 + 0.10 * b, 0.90 + 0.16 * a] });
  }
  return out;
}
export function woodDef(p, trees) {
  const parts = trees.slice(0, 260).map((t) => { const c = treeDef(t.doc, t.scale).collider, one = c.type === 'multi' ? c.parts[0] : c; return { ...one, center: [round(one.center[0] + t.pos[0]), round(one.center[1] + t.pos[1]), round(one.center[2] + t.pos[2])] }; }), tall = Math.max(2, ...trees.slice(0, 40).map((t) => SPECIES[t.doc.species].tall * clock(t.doc.age).high));
  return { label: 'Wood', size: [p.area[0], round(tall), p.area[1]], mass: 9000, friction: 0.8, restitution: 0.05, collider: parts.length ? { type: 'multi', parts } : { type: 'box', half: [0.2, 0.2, 0.2], center: [0, 0.2, 0] } };
}

// for whoever writes a world in words (the chat, an agent): the species, and what a tree of one's own can be told
export const treeText = () => `Species: ${SPECIES_IDS.map((id) => `${id} (${SPECIES[id].about.replace(/\.$/, '')}; full-grown about ${SPECIES[id].tall} m tall and ${Math.round(SPECIES[id].wide * 20) / 10} m across)`).join('; ')}. A tree of the world's own is { ${Object.entries(TREE_FIELDS).map(([k, f]) => (f.t === 'pick' ? `${k}: ${f.options.join('|')}` : `${k}: ${f.min}..${f.max}`)).join(', ')}, name, blobs: [[x, y, z, radius], ...] for crown "painted", ez: { ... } }. With "ez" its limbs grow as EZ-Tree grows them, from that program's settings (what is left out is as usual there): ${JSON.stringify(EZ_BASE.branch).replace(/"/g, '')}, leaves { count, size, sizeVariance, angle, start }, type deciduous or evergreen, trellis { enabled, position, width, height, spacing, force }; the species then only says whose leaves and bark it wears. Ready ones: ${Object.keys(EZ_PRESETS).join(', ')} (ez: "oak-medium" takes one whole).`;

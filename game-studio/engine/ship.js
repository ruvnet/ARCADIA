// What a game is made of, said once: from a world and the catalogue to every file it asks for while it is played, on any device; whom it has to thank; and how all of
// it travels as a few files. The builders (tools/build_web.mjs, tools/pack_page.mjs), the studio's Publish sheet (studio/publish.js) and the MCP server all ask here, so
// a game that is published from a phone holds what the same game holds when it is built from the source. No page, no disk: whoever calls says how a file is read.
//
//   usesOf(doc, manifest) -> { models, people, animals, bare, heroes, sets, surfaces, trees, jolt, mind, track }      by name
//   await filesOf(doc, manifest, read, { forms: 'text' | 'binary' }) -> [{ path, on, pack }]
//        on: who asks for it: p a phone, c a computer with a graphics card, s one without (its processor draws)        read(path) -> its text
//   catalogueOf(manifest, uses) -> the catalogue with only what this game uses in it
//   thanksOf(doc, manifest) -> [{ who, what, licence, line }]      every line that has to go with the game: docs/ASSETS.md says why
//   packing(files, sizeOf, { most }) -> [[name, [paths]]]        the same files as a few packs (engine/packs.js), by who asks for them
//
// To ship what a new behaviour or a new kind needs: one row in PARTS, below. tests/ship.test.mjs plays every template with each file it asks for written down, and fails
// when one of them is on no list; it also reads the engine's source for the names of files that no row knows.
import { hasWaves } from './land/waves.js';
import { WILD } from './creatures/wilds.js'; import { isFile as lightOnFile, lightFile } from './light/learn.js';
import { drawnLive, surfacesIn } from './material/material.js';
import { physicsOf } from './physics-choice.js';
import { KIT } from './kit.js';
import { sitsAt } from './figure/driver.js';
import { SEASONS, parseChanges } from './play/alter.js';
import { treeOf, TREE } from './grow/kinds.js';
import { SPECIES } from './grow/species.js';
import { PLANTED, AS, seasonOf } from './grow/instead.js';
import { pickOf } from './grow/afar.js';

const things = (doc) => doc.order.map((id) => doc.entities[id]).filter(Boolean), after = (s, head) => (s.startsWith(head) ? s.slice(head.length) : null), uniq = (l) => [...new Set(l)];
const seatOf = (e, man) => (e.kind.startsWith('asset:') ? man.assets?.[e.kind.slice(6)]?.seat : KIT[e.kind]?.seats ? KIT[e.kind].make({ ...e.p }).def.seat : null);      // (where somebody sits in it, if anybody can)

// Which of the pictures of trees from afar a world can come to ask for (grow/afar.js): by what stands in it and by the seasons it can come to
export const LAND_TREES = [0, 1, 2, 5];      // (those a landscape can ask for: engine/lands/grow.js KINDS, held to it by tests/lands.test.mjs)
function treePictures(doc) {
  const look = doc.settings?.look || {}, out = new Map([[0, 'pcs']]), put = (i, on) => { if (i != null) out.set(i, on === 'c' && out.get(i) !== 'pcs' ? 'c' : 'pcs'); }, all = things(doc); let any = false;
  const looks = [look]; for (const e of all) if (e.c?.alter) { const { changes } = parseChanges(e.c.alter.changes, e.c.alter.season), l = { ...look }; for (const c of changes) if (c.path.startsWith('look.')) l[c.path.slice(5)] = c.value; looks.push(l); }      // (what the world can look like by and by)
  const turns = uniq([...looks.flatMap((l) => Object.entries(SEASONS).filter(([, s]) => s['look.autumn'] === (l.autumn || 0) && s['look.snow'] === (l.snow || 0) && (s['look.blossom'] ?? 0) === (l.blossom || 0)).map(([k]) => k))]), seasons = looks.length > 1 ? (turns.length ? turns : Object.keys(SEASONS)) : [];
  const ask = (d, on = 'pcs') => { any = true; put(pickOf(d)?.file, on); for (const season of seasons) put(pickOf({ ...d, season })?.file, on); };
  for (const e of all) {
    if (e.kind === TREE + 'wood') { const p = e.p || {}, list = !p.species || p.species === 'mixed' ? ['oak', 'birch', 'maple', 'spruce'] : [p.species]; for (const s of list) for (const age of [p.age * 0.8, p.age, p.age * 1.2]) ask({ species: s, seed: p.seed, age, season: p.season === 'own' || !p.season ? SPECIES[s].season : p.season }); }
    else if (e.kind.startsWith(TREE)) { const t = treeOf(e.kind, e.p, doc.trees); if (t) ask(t.doc); }
    else if (look.trees === 'grown' && PLANTED.test(e.kind)) for (const name of e.kind === 'nature:belt' ? ['cherry', 'pine', 'oak', 'birch', 'maple'] : e.kind === 'hamlet:greattree' ? ['great'] : [e.kind.slice(6)]) { const [species, age] = AS[name] || AS.oak; for (const l of looks) for (const own of [0.1, 0.45, 0.9]) { const season = seasonOf(species, l, own); ask({ species, seed: 3, age: Math.round(age * 0.8), season }); ask({ species, seed: 11, age, season }, 'c'); } }
  }
  if (doc.settings?.world?.source && doc.settings.world.source !== 'none') { any = true; for (const i of [0, 1, 2]) put(i, i === 2 ? 'c' : 'pcs'); if (doc.settings.world.source === 'landscape') for (const i of LAND_TREES) put(i, 'pcs'); }      // (a country made by rules has trees of every kind along its ways)
  return any ? [...out].map(([i, on]) => [i, on]) : [];
}

export function usesOf(doc, man) {
  const all = things(doc), named = (head, list) => uniq(all.map((e) => after(e.kind, head)).filter((id) => id && Object.hasOwn(list || {}, id))), own = doc.characters || {};
  const seated = all.map((e) => sitsAt(e, seatOf(e, man))).filter((id) => id && man.people?.[id]), figures = named('figure:', { ...man.people, ...man.heroes }).filter((id) => !Object.hasOwn(own, id));      // (a character of the world's own stands before one of the catalogue)
  return { models: named('asset:', man.assets), people: uniq([...figures.filter((id) => man.people?.[id]), ...seated]), heroes: figures.filter((id) => man.heroes?.[id] && !man.people?.[id]), animals: named('animal:', man.animals), wild: uniq(named('creature:', WILD).map((id) => WILD[id].body || id)), bare: uniq(all.filter((e) => e.p?.saddle === false).map((e) => after(e.kind, 'animal:')).filter((id) => id && man.animals?.[id]?.bare)),
    sets: named('set:', man.sets), surfaces: surfacesIn(doc, man.materials), blocks: Object.values(doc.materials || {}).some((m) => m.blocks), live: drawnLive(doc), light: lightOnFile(doc.learned) ? [doc.learned.file] : [], ez: Object.values(doc.trees || {}).some((t) => t.ez), trees: treePictures(doc), jolt: physicsOf(doc) === 'jolt', mind: all.some((e) => e.c?.mind), track: String(doc.settings?.sound?.track || ''), brought: uniq(all.map((e) => after(e.kind, 'figure:')).filter((id) => /^own-[0-9a-f]{12}$/.test(id || ''))),
    lifelike: uniq(all.map((e) => after(e.kind, 'figure:')).filter((id) => id && own[id]?.lifelike?.on)) };      // (lifelike: characters placed in it whose body is the open character kit's: figure/lifelike.js)
}

// ---- the files, a row for each kind of thing that comes as files. of(U, add, { doc, man, read, binary }): U is what usesOf gave; add(path, on, pack) puts one on the list.
// says: the names of files this row answers for, for the check that no name in the engine's source is without a row.
const PHONE = 'ps', CARD = 'c', ALL = 'pcs', LIFE_DIR = 'assets/lifelike/cast/', LIFE_FILES = ['kit.js', 'kitshapes.js', 'kitwear.js', 'kitface2.js', 'moves.js'], LIFE_ALSO = ['assets/lifelike/cast/kit-LICENSE.txt', 'assets/lifelike/cast/kit-NOTICE.txt', 'assets/lifelike/LICENSE-kit.txt', 'assets/lifelike/docs/kit.md'];      // (as figure/lifelike.js names them: a check holds the two together)
export const PARTS = [
  { id: 'models', says: /^assets\/(tex\/)?[\w-]+\.(json|jpg)$/, async of(U, add, { man, read }) {
    // (where a processor draws, a model wears its colour picture only, and the other two are not fetched: engine/assets.js)
    const worn = new Map(), of = []; for (const id of U.models) { const file = man.assets[id].mesh || `assets/${id}.json`, j = JSON.parse(await read(file)), colour = new Set((j.parts || []).map((p) => p.material?.albedo).filter((i) => i != null)), pics = (j.images || []).map((p, i) => [typeof p === 'string' ? p : p?.url, colour.has(i) ? ALL : 'pc']).filter(([p]) => p); of.push([id, file, pics]); for (const p of new Set(pics.map(([p]) => p))) worn.set(p, (worn.get(p) || 0) + 1); }
    for (const [id, file, pics] of of) { add(file, ALL, 'a-' + id); for (const [p, on] of pics) add(p, on, worn.get(p) > 1 ? 'a-shared' : 'a-' + id); } } },
  // (people and animals: a phone begins with the second fineness and the small pictures, a processor with the third; whoever stands far off is drawn simpler still, from the files after those)
  { id: 'people', says: /^assets\/people\//, of(U, add, { man }) { for (const id of U.people) { const d = man.people[id], n = d.lods.length; d.lods.forEach((l, i) => add(d.dir + l.file, (i >= Math.min(n - 1, 0) ? 'c' : '') + (i >= Math.min(n - 1, 1) ? 'p' : '') + (i >= Math.min(n - 1, 2) ? 's' : ''), `p-${id}${i ? '-s' : ''}`)); pictures(d, add, 'p-' + id); } } },
  { id: 'animals', says: /^assets\/animals\//, of(U, add, { man }) { for (const id of U.animals) { const d = man.animals[id], n = d.lods.length; for (const [i, on] of [[0, 'c'], [1, 'p'], [2, 's']]) add(d.dir + d.lods[Math.min(n - 1, i)].file, on, `n-${id}${i ? '-s' : ''}`); pictures(d, add, 'n-' + id); if (U.bare.includes(id)) { add(d.dir + d.bare.file, ALL, `n-${id}-bare`); add(d.dir + d.bare.picture, ALL, `n-${id}-bare`); } } } },
  { id: 'wild', says: /^assets\/critters\//, of(U, add) { for (const id of U.wild) { add(`assets/critters/${id}.bin`, ALL, 'w-' + id); add(`assets/critters/${id}.webp`, ALL, 'w-' + id); } } },
  { id: 'light', says: /^assets\/light\//, of(U, add) { for (const id of U.light) add(lightFile(id), ALL, 'l-' + id); } },
  { id: 'heroes', says: /^assets\/heroes\//, async of(U, add, { man, read, binary }) { for (const id of U.heroes) await baked(man.heroes[id].file, 'h-' + id, add, read, binary); } },
  { id: 'sets', says: /^assets\/sets\//, async of(U, add, { man, read, binary }) { for (const id of U.sets) await baked(man.sets[id].file, 's-' + id, add, read, binary); if (binary && U.sets.length) for (const f of ['basis_transcoder.js', 'basis_transcoder.wasm']) add('vendor/three/addons/libs/basis/' + f, ALL, null); } },
  { id: 'surfaces', says: /^assets\/materials\//, of(U, add, { man }) { for (const id of U.surfaces) { const d = man.materials[id]; d.files.forEach((f) => add(d.dir + f, d.small ? CARD : ALL, 'm-' + id)); (d.small || []).forEach((f, i) => add(d.dir + f, i ? 'p' : PHONE, `m-${id}-s`)); } } },
  // (the library of blocks goes along only where a material has to be drawn from them; who made them is said either way)
  { id: 'blocks', says: /^assets\/blocks\//, of(U, add) { if (U.live) add('assets/blocks/nodes.json', ALL, 'x-blocks'); if (U.blocks) add('assets/blocks/LICENSE.txt', '', null); } },
  { id: 'trees', says: /^assets\/trees\/afar\d\.webp$/, of(U, add) { for (const [i, on] of U.trees) add(`assets/trees/afar${i}.webp`, on, 't-trees-' + i); } },
  // (its way of growing and its sixteen trees are in the code of every game, so its licence goes with every game)
  { id: 'ez', says: /^(\.\.\/)*vendor\/ez-tree\//, of(U, add) { add('vendor/ez-tree/LICENSE.txt', '', null); } },
  // (what grows hair through a model is the studio's: a game carries only what was grown, in its world. The licence of the eyes goes with whoever has such eyes)
  { id: 'mane', says: /^(\.\.\/)*vendor\/mesh2hair\//, of() {} },
  { id: 'sea', says: /^(\.\.\/)*vendor\/waveworks\//, of(U, add) { add('vendor/waveworks/LICENSE.txt', '', null); } },      // (land/ocean.js and wakes.js go with every game, so this does too)
  { id: 'eyes', says: /^(\.\.\/)*vendor\/charbaby\//, of(U, add) { if (U.lifelike.length) add('vendor/charbaby/LICENSE.txt', '', null); } },
  { id: 'jolt', says: /^(\.\.\/)*vendor\/jolt\//, of(U, add) { if (U.jolt) { add('vendor/jolt/jolt-physics.wasm.js', ALL, null); add('vendor/jolt/jolt-physics.wasm.wasm', ALL, 'x-jolt'); add('vendor/jolt/LICENSE.txt', '', null); } } },
  // (the open character kit of the Kawabe page: its three files as they were published, and what must go wherever they go: both licences, Meta's notice, and the page that says how the files are laid out)
  { id: 'lifelike', says: /^assets\/lifelike\//, of(U, add) { if (U.lifelike.length) { for (const f of LIFE_FILES) add(LIFE_DIR + f, ALL, 'k-lifelike'); for (const f of LIFE_ALSO) add(f, '', null); } } },
  { id: 'mind', says: /^(\.\.\/)*vendor\/ruv-fann\//, of(U, add) { if (U.mind) for (const f of ['src/index.js', 'dist/core.js', 'dist/simd.js', 'dist/ruv_swarm_simd.wasm', 'dist/ruv_swarm_wasm_bg.wasm', 'LICENSE.txt']) add('vendor/ruv-fann/' + f, f.endsWith('.txt') ? '' : ALL, null); } },
];
function pictures(d, add, pack) { for (const f of Object.values(d.textures)) add(d.dir + f, d.small ? CARD : ALL, pack); for (const [k, f] of Object.entries(d.small || {})) add(d.dir + f, k === 'albedo' ? PHONE : 'p', pack + '-s'); }
// a place or a hero built beforehand: everything its own file names, in the form this build takes
async function baked(file, pack, add, read, binary) {
  const dir = file.replace(/[^/]*$/, ''), info = JSON.parse(await read(file)), other = binary ? /^(text|jpg)$/ : /^(glb|hdr|ktx2)$/; add(file, ALL, pack);
  (function walk(v, k) { if (typeof v === 'string') { if (/^[\w./-]+\.(glb|ktx2|hdr|jpg|txt|json|webp)$/i.test(v) && !other.test(k)) add(dir + v, ALL, pack); } else if (v && typeof v === 'object') for (const q in v) if (!(q === 'jpg' && binary && !v.ktx2 && !v.hdr)) walk(v[q], q); else add(dir + v[q], ALL, pack); })(info, '');
}

export async function filesOf(doc, man, read, o = {}) {
  const U = usesOf(doc, man), out = new Map(), binary = o.forms === 'binary', add = (path, on = ALL, pack = null) => { const was = out.get(path); if (was) { was.on = [...new Set(was.on + on)].join(''); return; } out.set(path, { path, on, pack }); };
  for (const part of PARTS) await part.of(U, add, { doc, man, read, binary }); return [...out.values()];
}

// The catalogue is four hundred kilobytes, most of it about things a game has not got: what goes with a game is what it uses. (Kept whole: who is to be thanked)
export function catalogueOf(man, U) {
  const only = (list, ids) => Object.fromEntries(ids.filter((id) => list?.[id]).map((id) => { const { thumb, ...d } = list[id]; return [id, d]; })), { packs, ship, ...rest } = man;
  return { ...rest, assets: only(man.assets, U.models), people: only(man.people, U.people), animals: only(man.animals, U.animals), heroes: only(man.heroes, U.heroes), sets: only(man.sets, U.sets), materials: only(man.materials, U.surfaces) };
}

// ------------------------------------------------------------------------------------------------ whom to thank
// what the page itself stands on, in every game
export const LIBRARIES = {
  three: { who: 'three.js', what: 'draws it', licence: 'MIT', line: 'three.js, \u00a9 three.js authors, MIT licence.' }, rapier: { who: 'Rapier', what: 'moves it', licence: 'Apache-2.0', line: 'Rapier by Dimforge, Apache License 2.0.' },
  wild: { who: 'Kawabe', what: 'its animals of field and wood', licence: '\u00a9 2026 rUv', line: 'Animals of field and wood: from the Kawabe game (github.com/ruvnet/kawabe), \u00a9 2026 rUv.' },
  meshopt: { who: 'meshoptimizer', what: 'unpacks its people', licence: 'MIT', line: 'meshoptimizer, \u00a9 Arseny Kapoulkine, MIT licence.' },
  blocks: { who: 'Material Maker', what: 'the blocks its materials are made of', licence: 'MIT', line: 'Materials put together from the blocks of Material Maker, \u00a9 2018-present Rodolphe Suescun and contributors, MIT licence.' },
  ez: { who: 'EZ-Tree', what: 'how some of its trees grow their limbs', licence: 'MIT', line: 'Trees grown by the method and settings of EZ-Tree, \u00a9 2024 Daniel Greenheck, MIT licence.' },
  sea: { who: 'NVIDIA WaveWorks', what: 'how its sea is worked out', licence: 'MIT', line: 'The sea and its wakes: after the methods of NVIDIA WaveWorks, \u00a9 2026 NVIDIA Corporation, MIT licence.' },
  mane: { who: 'mesh-2-hair', what: 'hair grown through a model', licence: 'MIT', line: 'Hair from a model: strands grown by mesh-2-hair, \u00a9 2026 VibeGameEngine, MIT licence.' }, eyes: { who: 'charbaby', what: 'ideas for eyes and skin', licence: 'MIT', line: 'Eyes and skin of lifelike people: after ideas of charbaby, \u00a9 2026 charbaby contributors, MIT licence.' },
  kit: { who: 'Kawabe open character kit', what: 'its lifelike people', licence: 'MIT', line: 'Lifelike people: the open character kit of Kawabe, \u00a9 2026 rUv, MIT licence (assets/lifelike/LICENSE-kit.txt).' }, mhr: { who: 'Momentum Human Rig', what: 'the body under them', licence: 'Apache-2.0', line: 'Their body is derived from the Momentum Human Rig (MHR), \u00a9 Meta Platforms, Inc. and affiliates, Apache License 2.0; changed as assets/lifelike/cast/kit-NOTICE.txt says.' }, jolt: { who: 'Jolt Physics', what: 'moves it', licence: 'MIT', line: 'Jolt Physics, \u00a9 Jorrit Rouwe, and JoltPhysics.js, MIT licence.' }, fann: { who: 'ruv-FANN', what: 'what learns in it', licence: 'MIT', line: 'ruv-FANN by rUv, MIT licence.' },
};
const several = (l) => (l.length > 1 ? l.slice(0, -1).join(', ') + ' and ' + l.at(-1) : l[0] || ''), low = (s) => s[0].toLowerCase() + s.slice(1);
export function thanksOf(doc, man) {
  const U = usesOf(doc, man), out = [], by = new Map(), said = (list, ids) => { for (const id of ids) { const d = list?.[id]; if (d?.credit) { const k = d.credit.replace(/\.$/, ''); if (!by.has(k)) by.set(k, []); by.get(k).push(d.label || id); } } };
  const g = doc.settings?.game || {}, own = [doc.settings?.sound?.track ? `The music \u201c${doc.settings.sound.track}\u201d is the maker\u2019s own.` : '', U.brought.length ? `${several(U.brought.map((id) => doc.characters?.[id]?.name || 'Somebody'))} ${U.brought.length > 1 ? 'were' : 'was'} brought by the maker.` : ''].filter(Boolean);
  if (String(g.by || '').trim()) out.push({ who: String(g.by).trim(), what: 'made this game', licence: '', line: `Made by ${String(g.by).trim()}.` }); out.push({ who: 'Arcadia', what: 'the studio it was made in', licence: '', line: 'Made in Arcadia, a game studio by rUv.' }); for (const line of own) out.push({ who: '', what: '', licence: '', line });
  const nvidia = U.models.filter((id) => !man.assets[id].credit); if (nvidia.length) out.push({ who: 'NVIDIA', what: several(uniq(nvidia.map((id) => low(man.assets[id].label || id)))), licence: 'CC BY 4.0', line: man.attribution || 'NVIDIA SimReady Assets, (c) NVIDIA Corporation, CC BY 4.0. Converted and simplified.' });
  said(man.assets, U.models); said(man.people, U.people); said(man.animals, U.animals); said(man.materials, U.surfaces); said(man.sets, U.sets); said(man.heroes, U.heroes); for (const [credit, what] of by) out.push({ who: '', what: several(uniq(what.map(low))), licence: '', line: `${uniq(what).join(', ')}: ${low(credit)}.` });
  const people = things(doc).some((e) => e.kind.startsWith('figure:')); if (people || things(doc).some((e) => /^(hamlet|plant|nature):/.test(e.kind))) out.push({ who: 'Kawabe', what: 'how people move, plants and the hamlet', licence: '', line: 'People\u2019s motion, plants and the hamlet\u2019s buildings: from Kawabe, by rUv.' });
  if (U.wild?.length) out.push(LIBRARIES.wild); out.push(LIBRARIES.three, U.jolt ? LIBRARIES.jolt : LIBRARIES.rapier); if (U.jolt) out.push(LIBRARIES.rapier); if (U.people.length || U.animals.length) out.push(LIBRARIES.meshopt); if (U.lifelike.length) { out.push(LIBRARIES.kit, LIBRARIES.mhr, LIBRARIES.eyes); if (Object.values(doc.characters || {}).some((c) => c?.lifelike?.on && c.lifelike.mane)) out.push(LIBRARIES.mane); } if (U.blocks) out.push(LIBRARIES.blocks); if (U.ez) out.push(LIBRARIES.ez); if (hasWaves(doc.settings?.ground?.water ? doc.settings.water : null)) out.push(LIBRARIES.sea); if (U.mind) out.push(LIBRARIES.fann); return out;
}
// the licences of the libraries, as files that go with the game
export const licencesOf = (U) => ['vendor/three/LICENSE', 'vendor/rapier/LICENSE.txt', 'vendor/meshopt/LICENSE.md', ...(U.jolt ? ['vendor/jolt/LICENSE.txt'] : []), ...(U.blocks ? ['assets/blocks/LICENSE.txt'] : []), 'vendor/ez-tree/LICENSE.txt', 'vendor/waveworks/LICENSE.txt', ...(U.lifelike.length ? ['vendor/charbaby/LICENSE.txt'] : []), ...(U.mind ? ['vendor/ruv-fann/LICENSE.txt'] : [])];

// ------------------------------------------------------------------------------------------------ a few packs
// Everything of a game is wanted together, so it lies by who asks for it and not by thing: what everybody asks for, what only a phone does, what only a computer does.
export function packing(files, sizeOf, o = {}) {
  const most = o.most || 4e6, sorts = [['all', (f) => /[ps]/.test(f.on) && f.on.includes('c')], ['phone', (f) => /[ps]/.test(f.on) && !f.on.includes('c')], ['card', (f) => f.on === 'c']], out = [];
  for (const [name, is] of sorts) { let n = 0, size = 0, list = null; for (const f of files.filter((f) => f.pack && is(f)).sort((a, b) => (a.pack < b.pack ? -1 : a.pack > b.pack ? 1 : a.path < b.path ? -1 : 1))) { const k = sizeOf(f.path); if (!list || (size && size + k > most)) { out.push([`${name}-${n++}`, list = []]); size = 0; } list.push(f.path); size += k; } }
  return out;
}

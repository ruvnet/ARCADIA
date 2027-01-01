// A material's blocks as the world keeps them, and what can be done to them. The document (material.blocks) is short, so that a person can read it and Claude can write it:
//
//   { nodes: { wall:  { is: 'bricks3', at: [0, 0], set: { rows: 8, columns: 4 }, seed: 12 },       at: where it stands on the desk; set: only what differs from the block's own numbers
//              paint: { is: 'colorize', at: [260, 0], set: { gradient: ['#3a2a22', '#a5543a'] } },
//              out:   { is: 'material', at: [560, 0] } },
//     links: [['wall', 0, 'paint', 0], ['paint', 0, 'out', 'colour']] }                                  from, which of its outputs, to, which of its inputs (by number or by name)
//
//   repairBlocks(b, lib)     { blocks, problems }: mended; with lib (assets/blocks/nodes.json) the names of blocks, settings, choices and inputs are looked up as well, and written as numbers
//   toGraph(b)  fromGraph(d)     to and from the way Material Maker writes a graph (.ptex)
//   edit(b, lib)     { add, take, link, cut, set, copy, tidy }: each gives back new blocks and leaves the old as they were
import { openGraph, inputsOf, outputsOf, settingsOf } from './compile.js';
export const BLOCKS = { nodes: 160, text: 98304 }, ENDS = { colour: 'albedo_tex', color: 'albedo_tex', metal: 'metallic_tex', rough: 'roughness_tex', glow: 'emission_tex', normal: 'normal_tex', lean: 'normal_tex', hollows: 'ao_tex', depth: 'depth_tex' };
const ID = /^[A-Za-z_][A-Za-z0-9_]{0,39}$/, copyOf = (v) => (v === undefined ? v : JSON.parse(JSON.stringify(v))), whole = (v, d = 0) => (Number.isFinite(+v) ? Math.round(+v) : d);
const hexOf = (s) => { let h = String(s).trim().replace(/^#/, ''); if (/^[0-9a-f]{3}$/i.test(h)) h = [...h].map((c) => c + c).join(''); return /^[0-9a-f]{6}([0-9a-f]{2})?$/i.test(h) ? [0, 2, 4, 6].map((i) => (i < h.length ? +(parseInt(h.slice(i, i + 2), 16) / 255).toFixed(4) : 1)) : null; };
const colourOf = (v) => { if (typeof v === 'string') { const c = hexOf(v); return c ? { r: c[0], g: c[1], b: c[2], a: c[3], type: 'Color' } : null; } if (Array.isArray(v) && v.length >= 3 && v.every((x) => Number.isFinite(+x))) return { r: +v[0], g: +v[1], b: +v[2], a: +(v[3] ?? 1), type: 'Color' }; return v && typeof v === 'object' && Number.isFinite(+v.r) ? { r: +v.r, g: +v.g || 0, b: +v.b || 0, a: +(v.a ?? 1), type: 'Color' } : null; };
// a gradient may be written as colours alone (spread evenly), as [place, colour] pairs, or in full
const gradientFrom = (v) => { if (v?.points && Array.isArray(v.points)) return { type: 'Gradient', interpolation: whole(v.interpolation, 1), points: v.points.slice(0, 32).map((p) => ({ pos: +p.pos || 0, r: +p.r || 0, g: +p.g || 0, b: +p.b || 0, a: +(p.a ?? 1) })) }; if (!Array.isArray(v) || !v.length) return null; if (v[0] && typeof v[0] === 'object' && !Array.isArray(v[0]) && 'pos' in v[0]) return gradientFrom({ points: v }); const pts = v.slice(0, 32).map((p, i) => { const pair = Array.isArray(p) && p.length === 2, c = colourOf(pair ? p[1] : p); return c ? { pos: pair ? +p[0] || 0 : v.length > 1 ? +(i / (v.length - 1)).toFixed(4) : 0, r: c.r, g: c.g, b: c.b, a: c.a } : null; }); return pts.includes(null) ? null : { type: 'Gradient', interpolation: 1, points: pts }; };
const plain = (s) => String(s ?? '').toLowerCase().replace(/[^a-z0-9]+/g, '');
export const inputName = (q, i) => { const k = Object.keys(ENDS).find((n) => ENDS[n] === q.name); return k || String(q.label || '').replace(/^\d+:/, '').trim() || q.shortdesc || q.name || String(i + 1); };

// what one block is, asked of the library once
const kinds = new WeakMap();
export function kindOf(lib, type) { let m = kinds.get(lib); if (!m) kinds.set(lib, m = new Map()); if (!m.has(type)) { let k = null; if (lib.nodes[type]) { const N = openGraph(lib, { nodes: [{ name: 'a', type }], connections: [] }).root.kids.get('a'); if (N) k = shape(N, lib.nodes[type]); } m.set(type, k); } return m.get(type); }
const shape = (N, d) => ({ name: N.label || N.kind, about: d?.shader_model?.longdesc || d?.shader_model?.shortdesc || d?.longdesc || d?.shortdesc || '', inputs: inputsOf(N).map((q, i) => ({ name: q.name, label: inputName(q, i), type: q.type, about: q.longdesc || '' })), outputs: outputsOf(N).map((q, i) => ({ type: q.type, label: q.shortdesc || (i ? `Output ${i + 1}` : 'Output'), about: q.longdesc || '' })), settings: settingsOf(N).map((p) => ({ ...p, label: String(p.label || p.name).replace(/^\d+:/, '').trim() || p.name, value: copyOf(N.params[p.name] ?? p.default) })) });
// (kinds the reader knows without a definition)
const BUILT = new Set(['buffer', 'iterate_buffer', 'switch', 'reroute']);
// a block of a given graph: as its library has it, or, where it carries a definition of its own, as that says
export function blockOf(lib, n) { if (!n.own && !n.many && !BUILT.has(n.is)) return kindOf(lib, n.is); const N = openGraph(lib, { nodes: [raw('a', n)], connections: [] }).root.kids.get('a'); return N ? shape(N, n.own) : null; }

const raw = (name, n) => ({ ...(n.own || {}), name, type: n.is, parameters: n.set || {}, node_position: { x: n.at?.[0] || 0, y: n.at?.[1] || 0 }, ...(n.seed ? { seed_int: n.seed } : {}), ...(n.many ? { generic_size: n.many } : {}) });
export const toGraph = (b) => ({ name: '1', type: 'graph', label: 'Graph', node_position: { x: 0, y: 0 }, parameters: {}, nodes: Object.entries(b?.nodes || {}).map(([id, n]) => raw(id, n)), connections: (b?.links || []).map(([from, from_port, to, to_port]) => ({ from, from_port, to, to_port })) });
export function fromGraph(d) {
  if (!d || typeof d !== 'object' || !Array.isArray(d.nodes)) throw new Error('that is not a graph of blocks: a Material Maker file has a list of nodes in it'); const nodes = {}, names = new Map();
  for (const n of d.nodes) {
    if (!n || typeof n !== 'object' || /^(comment|debug|remote|text)/.test(String(n.type))) continue; let id = String(n.name ?? n.type).replace(/[^A-Za-z0-9_]+/g, '_').replace(/^(\d|$)/, '_$1').slice(0, 36); if (n.type === 'material' && !nodes.out) id = 'out'; let k = 2, free = id; while (nodes[free]) free = `${id}_${k++}`; names.set(String(n.name), free);
    const own = {}; for (const f of ['shader_model', 'nodes', 'connections', 'label', 'widgets', 'ports']) if (n[f] !== undefined) own[f] = n[f]; const N = nodes[free] = { is: String(n.type), at: [whole(n.node_position?.x), whole(n.node_position?.y)] }; if (n.parameters && Object.keys(n.parameters).length) N.set = copyOf(n.parameters); if (n.seed_int) N.seed = whole(n.seed_int); if (n.generic_size > 1) N.many = whole(n.generic_size); if (own.shader_model || own.nodes) N.own = copyOf(own);
  }
  return { nodes, links: (d.connections || []).filter((c) => names.has(String(c.from)) && names.has(String(c.to))).map((c) => [names.get(String(c.from)), whole(c.from_port), names.get(String(c.to)), whole(c.to_port)]) };
}

// Can what comes out of one go into the other? (numbers, colours and colours with an alpha turn into one another; shapes do not)
export function fits(lib, from, to) { if (from === 'any' || to === 'any' || from === to) return true; const t = lib.types.find((q) => q.name === from), into = lib.types.find((q) => q.name === to); return !!t && !!into && (t.convert || []).some((c) => c.type === to); }
const upstream = (links, id, seen = new Set()) => { if (seen.has(id)) return seen; seen.add(id); for (const l of links) if (l[2] === id) upstream(links, l[0], seen); return seen; };

export function repairBlocks(b, lib = null) {
  // file: a graph from elsewhere, which may speak of settings long gone
  const problems = [], file = Array.isArray(b?.nodes), say = (m) => { if (problems.length < 40) problems.push(m); }; if (!b || typeof b !== 'object' || Array.isArray(b)) return { blocks: null, problems: ['blocks are a document: { nodes: { wall: { is: "bricks3" }, out: { is: "material" } }, links: [["wall", 0, "out", "colour"]] }'] };
  if (Array.isArray(b.nodes)) { try { b = fromGraph(b); } catch (e) { return { blocks: null, problems: [e.message] }; } } const nodes = {}, links = [], K = {};
  for (const [id, n] of Object.entries(b.nodes && typeof b.nodes === 'object' ? b.nodes : {})) {
    if (!ID.test(id) || id === '__proto__' || id === 'constructor') { say(`"${id.slice(0, 40)}" cannot be a block's name: letters, digits and _`); continue; } if (!n || typeof n.is !== 'string') { say(`"${id}" does not say what it is`); continue; } if (Object.keys(nodes).length >= BLOCKS.nodes) { say(`a material can have ${BLOCKS.nodes} blocks; "${id}" was left out`); continue; }
    const k = lib ? blockOf(lib, n) : null; if (lib && !k) { const near = Object.keys(lib.nodes).filter((t) => plain(t).includes(plain(n.is)) || plain(n.is).includes(plain(t))).slice(0, 4); say(`there is no block "${n.is.slice(0, 40)}"${near.length ? `; there is ${near.join(', ')}` : ''}: "${id}" was left out`); continue; } K[id] = k;
    const N = nodes[id] = { is: n.is, at: Array.isArray(n.at) ? [whole(n.at[0]), whole(n.at[1])] : [NaN, 0] }, set = {}; if (n.own && typeof n.own === 'object') N.own = copyOf(n.own); if (n.many > 1) N.many = Math.min(32, whole(n.many)); if (n.seed) N.seed = Math.abs(whole(n.seed)) % 4294967296;
    for (const [q, v] of Object.entries(n.set && typeof n.set === 'object' ? n.set : {})) {
      if (!k) { set[q] = copyOf(v); continue; } const p = k.settings.find((s) => s.name === q) || k.settings.find((s) => plain(s.name) === plain(q) || plain(s.label) === plain(q)); if (!p) { if (!file && !n.own && !Object.hasOwn(lib.nodes[n.is]?.parameters || {}, q)) say(`"${id}" (${n.is}) has no setting "${q}"${k.settings.length ? `; it has ${k.settings.map((s) => s.name).join(', ')}` : ''}`); continue; } let w = v;
      if (p.type === 'float' || p.type === 'size') { if (typeof v !== 'string' || Number.isFinite(+v)) { w = +v; if (!Number.isFinite(w)) { say(`"${id}.${p.name}" should be a number`); continue; } } else if (p.type === 'size' || v.length > 200 || !/^[\w$?.()+\-*/, ]+$/.test(v)) { say(`"${id}.${p.name}" should be a number`); continue; } if (p.type === 'size' && w > 12) w = Math.round(Math.log2(w)); }
      else if (p.type === 'enum') { if (typeof v === 'string' && !Number.isFinite(+v)) { w = p.values.findIndex((c) => c.name === v); if (w < 0 && plain(v)) w = p.values.findIndex((c) => plain(c.name) === plain(v)); if (w < 0) { say(`"${id}.${p.name}" is one of ${p.values.map((c) => c.name).join(', ')}`); continue; } } else w = Math.min(p.values.length - 1, Math.max(0, whole(v))); }
      else if (p.type === 'boolean') w = v === true || v === 1 || v === 'true'; else if (p.type === 'color') { w = colourOf(v); if (!w) { say(`"${id}.${p.name}" should be a colour like "#a5543a"`); continue; } } else if (p.type === 'gradient') { w = gradientFrom(v); if (!w) { say(`"${id}.${p.name}" should be colours: ["#3a2a22", "#a5543a"], or [[0, "#3a2a22"], [0.7, "#a5543a"]]`); continue; } } set[p.name] = copyOf(w);
    }
    if (Object.keys(set).length) N.set = set;
  }
  for (const l of Array.isArray(b.links) ? b.links : []) {
    let [from, fp, to, tp] = Array.isArray(l) ? (l.length === 3 ? [l[0], 0, l[1], l[2]] : l) : [l?.from, l?.from_port, l?.to, l?.to_port]; if (!nodes[from] || !nodes[to]) { say(`a line goes from "${String(from).slice(0, 40)}" to "${String(to).slice(0, 40)}", and one of them is not here`); continue; }
    if (lib) { const A = K[from], B = K[to]; if (typeof tp === 'string' && !/^\d+$/.test(tp)) { const w = plain(ENDS[tp] && B.inputs.some((q) => q.name === ENDS[tp]) ? ENDS[tp] : tp), i = B.inputs.findIndex((q) => plain(q.name) === w || plain(q.label) === w); if (i < 0) { say(`"${to}" (${nodes[to].is}) takes nothing called "${tp}"; it takes ${B.inputs.map((q) => q.label).join(', ') || 'nothing'}`); continue; } tp = i; } fp = whole(fp); tp = whole(tp); if (!A.outputs[fp]) { say(`"${from}" (${nodes[from].is}) has ${A.outputs.length} output${A.outputs.length === 1 ? '' : 's'}, counted from 0`); continue; } if (!B.inputs[tp]) { say(`"${to}" (${nodes[to].is}) has ${B.inputs.length} input${B.inputs.length === 1 ? '' : 's'}, counted from 0`); continue; } if (!fits(lib, A.outputs[fp].type, B.inputs[tp].type)) { say(`what comes out of "${from}" is ${WHATIS[A.outputs[fp].type] || 'something'}, and "${to}" wants ${WHATIS[B.inputs[tp].type] || 'something else'} there`); continue; } }
    if (upstream(links, from).has(to)) { say(`a line from "${from}" to "${to}" would go round in a circle`); continue; } const at = links.findIndex((q) => q[2] === to && q[3] === tp); if (at >= 0) links.splice(at, 1); links.push([from, typeof fp === 'number' ? fp : whole(fp), to, tp]);
  }
  // (left to itself the material is metal through and through, which hardly anybody means who does not say so)
  if (!file) for (const [id, n] of Object.entries(nodes)) if (n.is === 'material' && n.set?.metallic === undefined && !links.some((l) => l[2] === id && l[3] === 1)) n.set = { metallic: 0, ...(n.set || {}) };
  const ends = Object.values(nodes).filter((n) => n.is === 'material').length; if (!ends && Object.keys(nodes).length) say('nothing here is the material: add a block { is: "material" } and lead the colour to it'); if (ends > 1) say('there are two materials here; the first is used');
  let out = { nodes, links }; const text = JSON.stringify(out).length; if (text > BLOCKS.text) return { blocks: null, problems: [`these blocks are ${Math.round(text / 1024)} KB of text; a material can keep ${BLOCKS.text / 1024}`] };
  if (Object.values(nodes).some((n) => Number.isNaN(n.at[0]))) out = tidy(out, { lib }); return { blocks: out, problems };
}
export const WHATIS = { f: 'a grey picture', rgb: 'a colour picture', rgba: 'a colour picture', sdf2d: 'a flat shape', sdf3d: 'a solid shape', sdf3dc: 'a solid shape', tex3d: 'a solid colour', tex3d_gs: 'a solid grey', fill: 'a map of its pieces', v4v4: 'a way of bending', any: 'anything' };

// Where each stands, from left to right by how far it is from what everything ends in
// (lib: so that a card with many places gets the room it needs)
export function tidy(b, o = {}) {
  const W = o.w || 220, tall = (id) => { const k = o.lib ? blockOf(o.lib, b.nodes[id]) : null; return 160 + 30 * Math.max(1, k?.inputs.length || 0, k?.outputs.length || 0); }, ids = Object.keys(b.nodes), col = {}, deep = (id, d, path) => { if (path.has(id)) return; if (col[id] === undefined || col[id] < d) { col[id] = d; const p = new Set(path).add(id); for (const l of b.links) if (l[2] === id) deep(l[0], d + 1, p); } }; const ends = ids.filter((id) => !b.links.some((l) => l[0] === id)); for (const id of ends) deep(id, 0, new Set()); const most = Math.max(0, ...Object.values(col)), cols = Array.from({ length: most + 1 }, () => []); for (const id of ids) cols[most - (col[id] ?? 0)].push(id);
  // each column from the end back: a block stands as near as it can to the places its lines lead to, and nothing stands on anything
  const y = {}; for (let c = most; c >= 0; c--) { const want = (id) => { const t = b.links.filter((l) => l[0] === id && y[l[2]] !== undefined); return t.length ? t.reduce((a, l) => a + y[l[2]] + l[3] * 34 - 20, 0) / t.length : 1e5; }; const C = cols[c].map((id) => [id, want(id), tall(id)]).sort((p, q) => p[1] - q[1]), all = C.reduce((a, q) => a + q[2], 0), known = C.filter((q) => q[1] < 1e5), mid = known.length ? known.reduce((a, q) => a + q[1] + q[2] / 2, 0) / known.length : 0; let at = mid - all / 2; for (const [id, , h] of C) { y[id] = at; at += h; } }
  const top = Math.min(...Object.values(y), 0); return { nodes: Object.fromEntries(ids.map((id) => [id, { ...b.nodes[id], at: [(most - (col[id] ?? 0)) * W, Math.round(y[id] - top)] }])), links: b.links.map((l) => [...l]) };
}

export function edit(b, lib) {
  const nodes = () => ({ ...b.nodes }), free = (base) => { const s = String(base).replace(/[^A-Za-z0-9_]+/g, '_').replace(/\d+$/, '').replace(/_+$/, '') || 'block'; let i = 1, id = s; while (b.nodes[id]) id = s + ++i; return id; };
  return {
    add(is, at = [0, 0], set) { const id = free(is === 'material' ? 'out' : is); const own = set || (is === 'material' ? { metallic: 0 } : null); return { id, blocks: { nodes: { ...nodes(), [id]: { is, at: at.map((v) => Math.round(v)), ...(own ? { set: copyOf(own) } : {}) } }, links: b.links } }; },
    // taken away: what came into its first input goes on to where it led, if that fits
    take(id) { const n = nodes(); delete n[id]; const into = b.links.find((l) => l[2] === id && l[3] === 0), rest = b.links.filter((l) => l[0] !== id && l[2] !== id); if (into) { const S = blockOf(lib, b.nodes[into[0]]), t = S?.outputs[into[1]]?.type; for (const l of b.links) if (l[0] === id) { const w = blockOf(lib, b.nodes[l[2]])?.inputs[l[3]]?.type; if (t && w && fits(lib, t, w)) rest.push([into[0], into[1], l[2], l[3]]); } } return { nodes: n, links: rest }; },
    link(from, fp, to, tp) { const A = blockOf(lib, b.nodes[from]), B = blockOf(lib, b.nodes[to]); if (from === to || upstream(b.links, from).has(to)) throw new Error('That would go round in a circle'); if (!fits(lib, A.outputs[fp]?.type, B.inputs[tp]?.type)) throw new Error(`That is ${WHATIS[A.outputs[fp]?.type]}; it wants ${WHATIS[B.inputs[tp]?.type]}`); return { nodes: b.nodes, links: [...b.links.filter((l) => !(l[2] === to && l[3] === tp)), [from, fp, to, tp]] }; },
    cut(to, tp) { return { nodes: b.nodes, links: b.links.filter((l) => !(l[2] === to && l[3] === tp)) }; },
    set(id, name, v) { const n = b.nodes[id], set = { ...(n.set || {}) }; if (v === undefined) delete set[name]; else set[name] = copyOf(v); const m = { ...n, set }; if (!Object.keys(set).length) delete m.set; return { nodes: { ...b.nodes, [id]: m }, links: b.links }; },
    seed(id, v) { const m = { ...b.nodes[id], seed: v >>> 0 }; if (!m.seed) delete m.seed; return { nodes: { ...b.nodes, [id]: m }, links: b.links }; },
    move(id, at) { return { nodes: { ...b.nodes, [id]: { ...b.nodes[id], at: [Math.round(at[0]), Math.round(at[1])] } }, links: b.links }; },
    copy(id) { const n = copyOf(b.nodes[id]), at = [n.at[0] + 30, n.at[1] + 60], to = free(id); return { id: to, blocks: { nodes: { ...b.nodes, [to]: { ...n, at } }, links: [...b.links, ...b.links.filter((l) => l[2] === id).map((l) => [l[0], l[1], to, l[3]])] } }; },
    tidy: () => tidy(b, { lib }),
  };
}

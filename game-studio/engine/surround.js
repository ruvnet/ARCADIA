// A country round a world, in one go: soft air, ranges on the horizon, woods in layers, bushes and ferns where the woods begin, flowers in the grass, and ways worn through it.
// Nothing here is new to a world: what comes back are ordinary commands (settings, strokes on the grass, a few things that can be moved or deleted), to be applied as one step.
//
//   country({ season, middle: [x, z], open, wide, ways: [[[x, z], ...], ...], flowers, seed, hour }) -> [op, ...]
//   open: how far from the middle the woods begin (metres)      wide: how far they go      ways: lines somebody walks: earth in the middle, trodden grass beside it
//   TIMES of the year: what stands there, and in which colours the air and the picture are kept
export const SEASONS_OF = {
  spring: { label: 'Spring', about: 'Cherries in flower at the edge of a spruce wood, soft haze.', edge: [['cherry', 26, 45], ['azalea', 90, 40]], low: 'fern', deep: 'spruce', season: 'spring', set: { 'look.airHaze': 3, 'look.airTint': [0.4, 0.7, 1], 'look.warmth': 0.14, 'look.vibrance': 0.3, 'look.autumn': 0, 'look.snow': 0 } },
  summer: { label: 'Summer', about: 'Oaks and birches, deep green, clear air with a glow in it.', edge: [['oak', 22, 70], ['birch', 26, 45], ['azalea', 60, 30]], low: 'fern', deep: 'spruce', season: 'summer', set: { 'look.airHaze': 2.5, 'look.airTint': [0.42, 0.68, 1], 'look.warmth': 0.1, 'look.vibrance': 0.25, 'look.autumn': 0, 'look.snow': 0 } },
  autumn: { label: 'Autumn', about: 'Maples and birches turning, gold in the haze.', edge: [['maple', 40, 45], ['birch', 30, 45]], low: 'fern', deep: 'spruce', season: 'autumn', set: { 'look.airHaze': 5, 'look.airTint': [0.5, 0.7, 1], 'look.warmth': 0.26, 'look.vibrance': 0.3, 'look.autumn': 0.7, 'look.snow': 0 } },
  winter: { label: 'Winter', about: 'Snow on the spruces, bare crowns, pale light.', edge: [['winter', 34, 60]], low: null, deep: 'spruce', season: 'winter', set: { 'look.airHaze': 6, 'look.airTint': [0.5, 0.72, 1], 'look.warmth': 0.02, 'look.vibrance': 0.12, 'look.autumn': 0, 'look.snow': 0.85 } },
};
// what is the same all year. Each of these is a slider somewhere in the studio
export const AIR = { 'look.sky': 'air', 'look.fog': 0.0036, 'look.hazeHigh': 0.5, 'look.mist': 0.007, 'look.mistTop': 7, 'look.sunHaze': 0.5, 'look.ranges': 1.1, 'look.skyLight': 1.4, 'look.keyLight': 2, 'look.saturation': 1.08, 'look.contrast': 1.08, 'look.exposure': 1.1, 'look.nights': 1, 'look.lampLight': 1.7, 'look.clouds': 0.45 };
// who lives there: [kind, how many, how far out (as a part of how far the woods are), more]. Shy ones where the woods begin, small ones nearer, the eagle over all of it
export const LIVING = {
  spring: [['deer', 4, 0.74], ['hare', 3, 0.5], ['butterfly', 9, 0.3], ['crow', 4, 0.66, { aloft: 0.5 }]], summer: [['deer', 3, 0.74], ['fox', 1, 0.66], ['butterfly', 10, 0.3], ['eagle', 1, 0.5]],
  autumn: [['stag', 1, 0.72], ['deer', 3, 0.78], ['boar', 3, 0.7], ['crow', 6, 0.55, { aloft: 0.4 }]], winter: [['snowhare', 3, 0.5], ['fox', 1, 0.66], ['deer', 2, 0.76], ['crow', 4, 0.6, { aloft: 0.5 }]],
};
const r1 = (v) => Math.round(v * 10) / 10, NAME = 'Country: ';
const chance = (seed) => { let s = (Math.imul(seed | 0, 1103515245) + 12345) >>> 0; return () => { s = (Math.imul(s ^ (s >>> 15), 2246822519) + 3266489917) >>> 0; return s / 4294967296; }; };

const living = (kind, count, x, z, p = {}, seed = 1) => ({ op: 'add', entity: { kind: 'creature:' + kind, name: NAME + (kind === 'snowhare' ? 'snow hares' : kind), pos: [r1(x), 0, r1(z)], p: { count, seed, ...p } } });
// animals by where somebody stands: [[kind, how many, how far off, to which side (degrees; 0 is straight ahead, + to the right), more], ...], from: [x, z, turn in degrees]
export const animalsFrom = (list, from, seed = 1) => (list || []).map(([kind, count, far, side = 0, p], i) => { const a = (from[2] - side) * Math.PI / 180; return living(kind, count, from[0] + Math.sin(a) * far, from[1] + Math.cos(a) * far, p, (seed + i * 7) % 9999); });
const off = (ways, x, z) => Math.min(99, ...ways.flatMap((w) => w.slice(1).map((b, i) => { const a = w[i], dx = b[0] - a[0], dz = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1))); return Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t); })));

export function country(o = {}) {
  const Y = SEASONS_OF[o.season] || SEASONS_OF.spring, [mx, mz] = o.middle || [0, 0], open = Math.max(12, o.open ?? 44), wide = Math.max(open + 30, o.wide ?? 165), seed = o.seed ?? 3, R = chance(seed), ops = [];
  for (const [k, v] of Object.entries({ ...AIR, ...Y.set, 'ground.season': Y.season, 'look.trees': 'grown', 'look.grass': 'blades', ...(o.hour != null ? { hour: o.hour } : {}), ...(o.set || {}) })) ops.push({ op: 'set', id: 'world', path: 'settings.' + k, value: v });
  // (trodden after it is sown: what is strewn over a land knows a way by its trodden grass)
  // the grass first, so that what is strewn after it keeps off the ways: earth where feet fall, trodden beside it; drifts of other grass and of flowers elsewhere
  const strokes = []; for (const way of o.ways || []) { strokes.push({ do: 'sow', along: way, wide: o.broad ?? 2.2, mix: 'bare' }, { do: 'tread', along: way, wide: (o.broad ?? 2.2) + 1.6, tall: 0.05 }); }
  if (o.flowers !== 0) for (let n = 0; n < Math.round(9 * (o.flowers ?? 1)); n++) { const a = R() * 6.283, d = open * (0.35 + 0.75 * R()), at = [r1(mx + Math.cos(a) * d), r1(mz + Math.sin(a) * d)]; strokes.unshift(n % 3 ? { do: 'sow', at, wide: r1(5 + 7 * R()), mix: 'alpine' } : { do: 'grow', at, wide: r1(4 + 6 * R()), much: 0.7 }); }
  if (strokes.length) ops.push({ op: 'set', id: 'world', path: 'groom', value: strokes });
  const wood = (name, species, many, size, clear, more) => ops.push({ op: 'add', entity: { kind: 'tree:wood', name: NAME + name, pos: [r1(mx), 0, r1(mz)], locked: true, p: { species, many, area: [r1(size * 2), r1(size * 2)], clear: r1(clear), seed: seed + ops.length % 97, ways: 3, ...more } } });
  Y.edge.forEach(([species, many, age], i) => wood(species === 'azalea' ? 'bushes' : 'edge of the wood' + (i ? ', ' + species : ''), species, many, open * 1.5, open * (species === 'azalea' ? 0.72 : 0.86), { gap: species === 'azalea' ? 2.5 : 8, kinds: 3, age }));
  if (Y.low) wood('ferns', Y.low, 150, open * 1.45, open * 0.8, { gap: 1.5, kinds: 3, age: 60 });
  wood('the wood', Y.deep, Math.min(500, Math.round(o.trees ?? 420)), wide, open * 1.12, { gap: 5, kinds: 4, age: 70, season: Y.season === 'winter' ? 'winter' : 'own' });
  if (o.life !== 0 && o.life !== false) { let a = R() * 6.283; LIVING[Y.season].forEach(([kind, many, far, p], i) => { let x = 0, z = 0; for (let k = 0; k < 9; k++) { a += 2.4; x = mx + Math.cos(a) * open * far; z = mz + Math.sin(a) * open * far; if (off(o.ways || [], x, z) > 5) break; } ops.push(living(kind, Math.max(1, Math.round(many * (o.life ?? 1))), x, z, p, (seed + i * 7) % 9999)); }); }
  return ops;
}
// what an earlier go has put there, to be taken away before another one
export const clearing = (doc) => Object.values(doc.entities || {}).filter((e) => (e.kind === 'tree:wood' || e.kind.startsWith('creature:')) && String(e.name || '').startsWith(NAME)).map((e) => ({ op: 'remove', id: e.id }));
export const laidIn = (doc) => { const y = doc.settings?.ground?.season; return Object.values(doc.entities || {}).some((e) => e.kind === 'tree:wood' && String(e.name || '').startsWith(NAME)) ? (SEASONS_OF[y] ? y : 'spring') : null; };
// how far from the middle a world is lived in: past nine in ten of its things, and some room beside
export function roomOf(doc) {
  const far = Object.values(doc.entities || {}).filter((e) => !/^(tree|nature|water|mark|effect|creature):/.test(e.kind) && !e.hidden).map((e) => Math.hypot(e.pos[0], e.pos[2])).sort((a, b) => a - b); if (!far.length) return 34;
  return Math.round(Math.max(30, Math.min(120, far[Math.floor((far.length - 1) * 0.9)] + 16)));
}
// one step, from the studio, the chat or a program: { season, woods, open, ways, ... }. What was laid before goes first
export function lay(doc, o = {}) {
  if (o.season && !SEASONS_OF[o.season]) throw new Error(`the seasons are ${Object.keys(SEASONS_OF).join(', ')}`);
  const ways = (o.ways || []).filter((w) => Array.isArray(w) && w.length > 1).map((w) => w.map((p) => [Number(p[0]), Number(p[1])])); if (ways.some((w) => w.some((p) => !p.every(Number.isFinite)))) throw new Error('a way is a line of places on the ground, [[x, z], [x, z], ...]'); if (ways.length > 24) throw new Error('at most 24 ways');
  const size = (doc.settings?.ground?.size || 240) / 2, open = Math.min(o.open ?? roomOf(doc), size * 0.8), ops = country({ ...o, ways, open, wide: Math.max(open + 30, Math.min(o.wide ?? open + 115, size)) });
  if (o.woods === false) return ops.filter((q) => q.op === 'set' && (q.path !== 'groom' || ways.length)); return [...clearing(doc), ...ops];
}

// the same for a world that is already made: only its air (woods: false), or all of it. Whatever `keep` names stays as the world has it
export function around(doc, cat, make, o = {}) {
  const st = make(doc, cat), keep = new Set(o.keep || []), ops = country({ ...o, life: 0 }).filter((q) => (q.op === 'set' && q.path !== 'groom' ? !keep.has(q.path.slice(9)) : o.woods !== false));
  st.apply(ops, { label: 'A country round it' }); return st.doc;
}
// animals for a world that is already made, by where its player begins (from the middle where it has none)
export function inhabit(doc, cat, make, list, seed = 3) {
  const st = make(doc, cat), who = Object.values(st.doc.entities).find((e) => e.c?.player); st.apply(animalsFrom(list, who ? [who.pos[0], who.pos[2], who.rot?.[1] || 0] : [0, 0, 180], seed), { label: 'Animals' }); return st.doc;
}

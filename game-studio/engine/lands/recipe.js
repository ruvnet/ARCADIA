// A land is a short list of numbers, and what has been done to it by hand since (strokes.js). The same list is the same land, on every machine and for ever.
//
//   { format: 'arcadia.land/1', name, seed, sea: 0.3, relief: 0.5, ..., season: 'summer', favour: { bamboo: 2 }, strokes: [...] }
//
//   FIELDS[key]     what may be said of a land: { label, about, d, min, max, step, in: which group it is shown in }        COUNTRIES[id]     what grows together, and where it likes to
//   repair(value) -> { land, notes }        whatever somebody sends (Claude, a file, a hand) made into a land that can be stood on; notes: what was left out or mended, in words
//   LANDS[id] -> { label, about, land }     lands to begin from
//   said(land) -> a sentence or two about it
import { checkStrokes } from './strokes.js';
export const FORMAT = 'arcadia.land/1';
const f = (label, d, min, max, step, group, about) => ({ label, d, min, max, step, in: group, about });
export const FIELDS = {
  sea: f('Sea', 0.3, 0, 1, 0.01, 'Water', 'How much of the land is sea: 0 none, 1 islands'),
  rivers: f('Rivers', 0.5, 0, 1, 0.01, 'Water', 'How many streams and how broad they grow'),
  lakes: f('Lakes', 0.35, 0, 1, 0.01, 'Water', 'How often a river widens into a lake'),
  ponds: f('Ponds', 0.3, 0, 1, 0.01, 'Water', 'Small still water in the hollows'),
  scale: f('Size of things', 1, 0.5, 2.5, 0.05, 'Land', 'How far it is from one valley to the next'),
  relief: f('Hills', 0.5, 0, 1, 0.01, 'Land', 'How far the country rolls'),
  mountains: f('Mountains', 0.45, 0, 1, 0.01, 'Land', 'How much of it is mountain'),
  peak: f('Height of mountains', 320, 60, 900, 10, 'Land', 'Metres from the foot to the highest tops'),
  rugged: f('Ruggedness', 0.55, 0, 1, 0.01, 'Land', 'Gullies, ribs and bare rock'),
  cliffs: f('Cliffs', 0.3, 0, 1, 0.01, 'Land', 'Coasts that drop into the sea, and steps in the hills'),
  pillars: f('Stone pillars', 0, 0, 1, 0.01, 'Land', 'Rocks that stand alone, with trees on their heads'),
  terraces: f('Terraces', 0, 0, 1, 0.01, 'Land', 'Slopes cut into steps, as rice is grown'),
  warmth: f('Warmth', 0.1, -1.3, 1.3, 0.05, 'Climate', 'From snow all year to the tropics'),
  wet: f('Rain', 0.2, -1.3, 1.3, 0.05, 'Climate', 'From desert to rain forest'),
  variety: f('Variety', 0.5, 0, 1, 0.01, 'Climate', 'How much the climate changes from one place to the next'),
  growth: f('How much grows', 1, 0, 1.8, 0.05, 'Life', 'Trees, bushes and grass together'),
  flowers: f('Flowers', 1, 0, 3, 0.1, 'Life', 'How much of the grass is in flower'),
};
export const SEASONS = ['spring', 'summer', 'autumn', 'winter'];
// t, w: the warmth and the rain it likes best; a, b: how far from that it still does; often: how likely it is beside others that like the same; patch: metres across, where it comes in patches, and keen: how sharply
// trees: how near they stand (1: crowns touch); of: [which tree, what share, how large, at least and at most]; under: the same for what stands beneath, bush: how thick that is; grass: a mixture of engine/grass/mixtures.js, tall and thick as shares of it
export const COUNTRIES = {
  meadow:   { label: 'Meadow', about: 'Flowers and tall grass, with a tree here and there.', t: 0.15, w: -0.05, a: 0.62, b: 0.42, often: 1, trees: 0.05, of: [['oak', 0.5, 0.9, 1.3], ['birch', 0.25, 0.8, 1.1], ['cherry', 0.25, 0.8, 1.2]], under: [['azalea', 0.5, 0.8, 1.3], ['stone', 0.5, 0.3, 0.9]], bush: 0.05, grass: 'meadow', soil: [0.40, 0.46, 0.20] },
  forest:   { label: 'Broad-leaved forest', about: 'Oaks, birches and maples, ferns beneath.', t: 0.1, w: 0.35, a: 0.5, b: 0.45, often: 1.05, trees: 0.85, of: [['oak', 0.5, 0.8, 1.35], ['birch', 0.24, 0.8, 1.2], ['maple', 0.26, 0.9, 1.4]], under: [['fern', 0.72, 0.7, 1.3], ['azalea', 0.18, 0.8, 1.3], ['stone', 0.10, 0.3, 1.0]], bush: 0.45, grass: 'wood', soil: [0.33, 0.33, 0.17] },
  pines:    { label: 'Pine wood', about: 'Spruces close together, and needles underfoot.', t: -0.45, w: 0.2, a: 0.36, b: 0.6, often: 1.05, trees: 0.95, of: [['spruce', 0.9, 0.75, 1.45], ['birch', 0.10, 0.7, 1.0]], under: [['fern', 0.6, 0.6, 1.0], ['stone', 0.4, 0.3, 1.3]], bush: 0.26, grass: 'wood', thick: 0.7, soil: [0.31, 0.29, 0.17] },
  jungle:   { label: 'Jungle', about: 'Great trees, palms, and green on top of green.', t: 0.85, w: 0.75, a: 0.46, b: 0.5, often: 1.15, trees: 1.25, of: [['camphor', 0.34, 0.8, 1.5], ['palm', 0.34, 0.8, 1.5], ['oak', 0.20, 1.0, 1.6], ['bamboo', 0.12, 0.9, 1.3]], under: [['fern', 0.55, 1.1, 2.2], ['broadleaf', 0.45, 0.8, 1.6]], bush: 1.1, grass: 'wood', thick: 1.3, soil: [0.27, 0.30, 0.14] },
  bamboo:   { label: 'Bamboo grove', about: 'Canes to the sky, and light coming down between them.', t: 0.4, w: 0.45, a: 0.42, b: 0.45, often: 1.1, patch: 340, keen: 1.5, trees: 1.5, of: [['bamboo', 1, 0.85, 1.35]], under: [['fern', 0.8, 0.6, 1.1], ['stone', 0.2, 0.3, 0.8]], bush: 0.16, grass: 'wood', thick: 0.5, soil: [0.36, 0.32, 0.17] },
  blossom:  { label: 'Blossom hills', about: 'Cherries by the hundred over mown grass.', t: 0.05, w: 0.15, a: 0.34, b: 0.32, often: 0.86, patch: 420, keen: 2.1, trees: 0.42, of: [['cherry', 0.9, 0.8, 1.35], ['maple', 0.10, 0.9, 1.2]], under: [['azalea', 0.85, 0.8, 1.4], ['stone', 0.15, 0.3, 0.7]], bush: 0.14, grass: 'pasture', soil: [0.40, 0.45, 0.20] },
  marsh:    { label: 'Marsh', about: 'Reeds, willows, and ground that gives.', t: 0.1, w: 0.9, a: 0.8, b: 0.42, often: 0.55, trees: 0.07, of: [['willow', 0.8, 0.8, 1.3], ['birch', 0.2, 0.6, 0.9]], under: [['reed', 1, 0.7, 1.2]], bush: 0.42, grass: 'marsh', soil: [0.30, 0.31, 0.16] },
  moor:     { label: 'Moor', about: 'Silver grass to the shoulder, and open sky.', t: -0.2, w: -0.2, a: 0.42, b: 0.42, often: 0.9, patch: 620, keen: 0.8, trees: 0.02, of: [['blackpine', 0.7, 0.7, 1.1], ['birch', 0.3, 0.6, 0.9]], under: [['stone', 1, 0.3, 1.5]], bush: 0.05, grass: 'steppe', tall: 1.35, soil: [0.50, 0.46, 0.28] },
  savanna:  { label: 'Savanna', about: 'Dry grass, and single trees with flat heads.', t: 0.8, w: -0.35, a: 0.46, b: 0.36, often: 1, trees: 0.06, of: [['acacia', 0.85, 0.9, 1.5], ['palm', 0.15, 0.8, 1.2]], under: [['stone', 0.6, 0.3, 1.2], ['azalea', 0.4, 0.8, 1.2]], bush: 0.04, grass: 'steppe', tall: 1.1, soil: [0.62, 0.51, 0.28] },
  dunes:    { label: 'Dunes', about: 'Sand that walks a little every night.', t: 0.65, w: -1.05, a: 0.8, b: 0.45, often: 1.1, trees: 0.004, of: [['palm', 1, 0.8, 1.2]], under: [['stone', 1, 0.3, 1.1]], bush: 0.008, grass: 'dune', thick: 0.25, soil: [0.80, 0.68, 0.46] },
  alpine:   { label: 'Alpine pasture', about: 'Short turf and gentians, above the last trees.', t: -0.85, w: 0.1, a: 0.24, b: 1.1, often: 1, trees: 0.03, of: [['blackpine', 0.5, 0.5, 0.8], ['spruce', 0.5, 0.4, 0.7]], under: [['stone', 1, 0.3, 1.6]], bush: 0.10, grass: 'alpine', soil: [0.42, 0.43, 0.24] },
  snow:     { label: 'Snow', about: 'White, and very quiet.', t: -1.45, w: 0.1, a: 0.42, b: 2, often: 1.1, trees: 0.05, of: [['spruce', 1, 0.5, 1.0]], under: [['stone', 1, 0.3, 1.5]], bush: 0.05, grass: 'bare', thick: 0, soil: [0.90, 0.92, 0.96] },
};
export const COUNTRY_IDS = Object.keys(COUNTRIES);
const num = (v, g) => Math.max(g.min, Math.min(g.max, v));
export function repair(value) {
  const notes = [], v = value && typeof value === 'object' && !Array.isArray(value) ? value : {}, land = { format: FORMAT, name: typeof v.name === 'string' && v.name.trim() ? v.name.replace(/[\u0000-\u001f<>]/g, ' ').trim().slice(0, 60) : 'A new land' };
  const s = Number(v.seed); land.seed = Number.isFinite(s) ? Math.abs(Math.trunc(s)) % 1000000 : 1; if (v.seed != null && !Number.isFinite(s)) notes.push('the seed has to be a number');
  for (const [k, g] of Object.entries(FIELDS)) { const n = v[k] == null ? g.d : Number(v[k]); if (!Number.isFinite(n)) { notes.push(`${g.label} has to be a number; left at ${g.d}`); land[k] = g.d; continue; } land[k] = num(n, g); if (land[k] !== n) notes.push(`${g.label} goes from ${g.min} to ${g.max}`); }
  land.season = SEASONS.includes(v.season) ? v.season : 'summer'; if (v.season != null && land.season !== v.season) notes.push('the season is spring, summer, autumn or winter'); land.favour = {};
  if (v.favour && typeof v.favour === 'object') for (const [k, n] of Object.entries(v.favour)) { if (!COUNTRIES[k]) notes.push(`no such country: ${String(k).slice(0, 30)}`); else if (Number.isFinite(Number(n))) { const q = Math.max(0, Math.min(5, Number(n))); if (q !== 1) land.favour[k] = q; } }
  const c = checkStrokes(v.strokes); land.strokes = c.strokes; notes.push(...c.notes); for (const k of Object.keys(v)) if (!FIELDS[k] && !['format', 'name', 'seed', 'season', 'favour', 'strokes', 'about', 'start'].includes(k)) notes.push(`nothing is called ${String(k).slice(0, 30)}`);
  if (Array.isArray(v.start) && v.start.length >= 2 && v.start.slice(0, 2).every(Number.isFinite)) land.start = v.start.slice(0, 2).map((q) => Math.max(-2e6, Math.min(2e6, q))); return { land, notes };
}
export const LANDS = {
  kawabe: { label: 'River valleys', about: 'Wooded hills, rice terraces, cherries and bamboo, and a river in every valley.', land: { name: 'River valleys', seed: 12, sea: 0.16, rivers: 0.66, lakes: 0.35, ponds: 0.45, relief: 0.55, mountains: 0.5, peak: 260, rugged: 0.45, terraces: 0.35, warmth: 0.18, wet: 0.35, variety: 0.45, season: 'spring', favour: { bamboo: 1.5, blossom: 1.2 } } },
  islands: { label: 'Green islands', about: 'Jungle down to white sand, and sea between.', land: { name: 'Green islands', seed: 41, sea: 0.72, rivers: 0.5, lakes: 0.2, ponds: 0.2, relief: 0.6, mountains: 0.62, peak: 320, rugged: 0.6, cliffs: 0.35, warmth: 0.85, wet: 0.65, variety: 0.3 } },
  alps: { label: 'High mountains', about: 'Snow on the tops, pine woods below, lakes in the valleys.', land: { name: 'High mountains', seed: 7, sea: 0, rivers: 0.55, lakes: 0.6, ponds: 0.2, scale: 1.35, relief: 0.5, mountains: 0.85, peak: 640, rugged: 0.8, warmth: 0.3, wet: 0.3, variety: 0.35 } },
  bamboo: { label: 'Bamboo mists', about: 'Groves on steep green hills, stone pillars, a river to the sea.', land: { name: 'Bamboo mists', seed: 23, sea: 0.24, rivers: 0.7, lakes: 0.25, ponds: 0.35, relief: 0.7, mountains: 0.45, peak: 240, rugged: 0.4, pillars: 0.55, warmth: 0.42, wet: 0.55, variety: 0.3, favour: { bamboo: 4, forest: 0.8 } } },
  coast: { label: 'Wild coast', about: 'Cliffs, coves and moor, with the wind off the sea.', land: { name: 'Wild coast', seed: 5, sea: 0.48, rivers: 0.45, lakes: 0.3, ponds: 0.4, relief: 0.6, mountains: 0.25, peak: 180, rugged: 0.6, cliffs: 0.9, warmth: -0.1, wet: -0.05, variety: 0.4, favour: { moor: 2 } } },
  savanna: { label: 'Dry country', about: 'Yellow grass, flat-headed trees, and dunes beyond.', land: { name: 'Dry country', seed: 88, sea: 0.08, rivers: 0.25, lakes: 0.25, ponds: 0.3, relief: 0.35, mountains: 0.3, peak: 280, rugged: 0.7, cliffs: 0.5, warmth: 0.85, wet: -0.5, variety: 0.5 } },
  autumn: { label: 'Autumn lakes', about: 'Maples and birches turning round still water.', land: { name: 'Autumn lakes', seed: 64, sea: 0.06, rivers: 0.6, lakes: 0.9, ponds: 0.6, relief: 0.5, mountains: 0.4, peak: 300, rugged: 0.45, warmth: 0.05, wet: 0.4, variety: 0.3, season: 'autumn', favour: { forest: 1.8 } } },
  north: { label: 'Snow country', about: 'White valleys, dark spruces, and ice-blue light.', land: { name: 'Snow country', seed: 31, sea: 0.2, rivers: 0.5, lakes: 0.5, ponds: 0.2, relief: 0.5, mountains: 0.6, peak: 420, rugged: 0.6, warmth: -0.95, wet: 0.2, variety: 0.35, season: 'winter' } },
};
const much = (v, a, b, c, d) => (v < 0.05 ? a : v < 0.35 ? b : v < 0.7 ? c : d);
export function said(L) { const top = Object.entries(L.favour).filter(([, v]) => v > 1).sort((a, b) => b[1] - a[1]).slice(0, 2).map(([k]) => COUNTRIES[k].label.toLowerCase()); return `${L.name}: ${much(L.sea, 'no sea', 'a little sea', 'land and sea', 'islands')}, ${much(L.mountains, 'no mountains', 'a few mountains', 'mountains', 'mountains everywhere')}${L.mountains >= 0.05 ? ' up to about ' + Math.round(L.peak) + ' m' : ''}, ${much(L.rivers, 'no rivers', 'few rivers', 'rivers', 'many rivers')}; ${L.warmth < -0.6 ? 'cold' : L.warmth < 0.35 ? 'temperate' : 'hot'} and ${L.wet < -0.4 ? 'dry' : L.wet < 0.45 ? 'mild' : 'wet'}, ${L.season}${top.length ? ', with much ' + top.join(' and ') : ''}${L.strokes.length ? `; ${L.strokes.length} change${L.strokes.length > 1 ? 's' : ''} by hand` : ''}.`; }

// What hands do to a land. Each stroke is a line or a spot and what happens there, kept as it was made, so that any of them can be taken back.
//
//   { do: 'mountain', at: [[x, z]], r, by }        a mountain `by` metres high. Also 'valley', 'sea', 'land': these four come before the water does, and rivers find their way round them
//   { do: 'raise' | 'lower' | 'level' | 'soften', at: [[x, z], ...], r, by, y }      the ground itself, metres (level: to the height y)
//   { do: 'river', at: [[x, z], ...], r }          a river from the first point to the last, always downhill, r: half its width
//   { do: 'pond' | 'lake', at: [[x, z]], r }       still water        { do: 'path', at, r }      a way worn through whatever grows
//   { do: 'grow', is: 'bamboo', at, r, by }        what grows there from now on (COUNTRIES), by: how thick, 1 as usual        { do: 'clear', at, r }      nothing but short grass
//   { do: 'plant', is: 'cherry', at: [[x, z], ...], by: 1 }      single trees, one at each point, by: how large
//
//   checkStrokes(list) -> { strokes, notes }        laid(list) -> what land.js asks: { first(x, z) , at(x, z), ... }
import { clamp, sm, lerp } from './sums.js';
export const FIRST = { mountain: 1, valley: 1, sea: 1, land: 1 }, MOST = 1200, POINTS = 200;
export const DEEDS = {
  mountain: { label: 'Mountain', about: 'A mountain rises; rivers find their way round it.', r: 420, by: 220, spot: true, in: 'Land' }, valley: { label: 'Valley', about: 'The land sinks, and water runs to it.', r: 320, by: 60, in: 'Land' }, land: { label: 'Land from the sea', about: 'New ground where there was water.', r: 360, by: 24, in: 'Land' }, sea: { label: 'Sea', about: 'The sea comes in.', r: 360, by: 24, in: 'Water' },
  raise: { label: 'Raise', about: 'Draw the ground up.', r: 26, by: 5, in: 'Land' }, lower: { label: 'Lower', about: 'Press the ground down.', r: 26, by: 5, in: 'Land' }, level: { label: 'Level', about: 'Make it flat at the height you began at.', r: 26, in: 'Land' }, soften: { label: 'Soften', about: 'Take the edges off.', r: 30, in: 'Land' },
  river: { label: 'River', about: 'Draw it from its spring to where it ends.', r: 7, in: 'Water' }, lake: { label: 'Lake', about: 'A lake where you tap.', r: 90, spot: true, in: 'Water' }, pond: { label: 'Pond', about: 'A pond where you tap.', r: 14, spot: true, in: 'Water' },
  grow: { label: 'Grow', about: 'Brush in a forest, a jungle, a grove.', r: 60, by: 1, in: 'Life' }, clear: { label: 'Clear', about: 'A clearing of short grass.', r: 24, in: 'Life' }, plant: { label: 'One tree', about: 'A tree where you tap.', r: 1, by: 1, spot: true, in: 'Life' }, path: { label: 'Path', about: 'A way worn through the land.', r: 1.6, in: 'Life' },
};
export const GROWS = ['meadow', 'forest', 'pines', 'jungle', 'bamboo', 'blossom', 'marsh', 'moor', 'savanna', 'dunes', 'alpine', 'snow'], TREES_OF = ['oak', 'birch', 'maple', 'cherry', 'willow', 'spruce', 'blackpine', 'bamboo', 'camphor', 'palm', 'acacia', 'broadleaf', 'azalea', 'fern', 'reed', 'stone'];
const r2 = (v) => Math.round(v * 100) / 100;
export function checkStrokes(list) {
  const strokes = [], notes = []; if (list == null) return { strokes, notes }; if (!Array.isArray(list)) { notes.push('strokes has to be a list'); return { strokes, notes }; }
  for (const s of list) {
    if (strokes.length >= MOST) { notes.push(`a land keeps at most ${MOST} strokes`); break; } const D = s && typeof s === 'object' && Object.hasOwn(DEEDS, s.do) ? DEEDS[s.do] : null; if (!D) { notes.push(`no stroke is called ${String(s?.do).slice(0, 30)}`); continue; }
    let at = Array.isArray(s.at) ? s.at : []; if (at.length === 2 && at.every(Number.isFinite)) at = [at]; at = at.filter((p) => Array.isArray(p) && p.length >= 2 && Number.isFinite(p[0]) && Number.isFinite(p[1]) && Math.abs(p[0]) < 2e6 && Math.abs(p[1]) < 2e6).slice(0, POINTS).map((p) => [r2(p[0]), r2(p[1])]); if (!at.length) { notes.push(`${D.label}: it has to say where (at: [[x, z], ...])`); continue; } if (s.do === 'river' && at.length < 2) { notes.push('a river needs two points at least'); continue; }
    const o = { do: s.do, at }, big = FIRST[s.do]; if (s.do !== 'plant') o.r = r2(clamp(Number.isFinite(+s.r) && s.r != null ? +s.r : D.r, big ? 60 : s.do === 'path' ? 0.5 : s.do === 'river' ? 1 : 2, big ? 1600 : s.do === 'river' ? 40 : s.do === 'path' ? 8 : 500)); if (D.by != null) o.by = r2(clamp(Number.isFinite(+s.by) && s.by != null ? +s.by : D.by, s.do === 'grow' ? 0 : 0.1, s.do === 'grow' || s.do === 'plant' ? 3 : big ? 900 : 80));
    if (s.do === 'level') { if (!Number.isFinite(s.y)) { notes.push('Level: it has to say which height (y)'); continue; } o.y = r2(clamp(s.y, -60, 2000)); } if (s.do === 'grow') { if (!GROWS.includes(s.is)) { notes.push(`nothing that grows is called ${String(s.is).slice(0, 30)}`); continue; } o.is = s.is; } if (s.do === 'plant') { if (!TREES_OF.includes(s.is)) { notes.push(`no tree is called ${String(s.is).slice(0, 30)}`); continue; } o.is = s.is; if (Number.isFinite(s.turn)) o.turn = r2(s.turn); }
    strokes.push(o);
  } return { strokes, notes };
}
// how far from a line of points: [metres, how far along it, metres]
export function off(at, x, z) { let best = 1e9, where = 0, run = 0; if (at.length === 1) return [Math.hypot(x - at[0][0], z - at[0][1]), 0]; for (let i = 0; i + 1 < at.length; i++) { const [ax, az] = at[i], bx = at[i + 1][0] - ax, bz = at[i + 1][1] - az, l2 = bx * bx + bz * bz, l = Math.sqrt(l2), t = clamp(((x - ax) * bx + (z - az) * bz) / (l2 || 1), 0, 1), d = Math.hypot(x - ax - bx * t, z - az - bz * t); if (d < best) { best = d; where = run + l * t; } run += l; } return [best, where]; }
// a smooth line through the points, a point every `step` metres
export function smoothed(at, step = 8) { if (at.length < 3) { const [a, b] = at, n = b ? Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / step)) : 0; return b ? Array.from({ length: n + 1 }, (_, i) => [lerp(a[0], b[0], i / n), lerp(a[1], b[1], i / n)]) : [a]; } const out = [at[0]]; for (let i = 0; i + 1 < at.length; i++) { const p0 = at[Math.max(0, i - 1)], p1 = at[i], p2 = at[i + 1], p3 = at[Math.min(at.length - 1, i + 2)], n = Math.max(1, Math.ceil(Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) / step)); for (let k = 1; k <= n; k++) { const t = k / n, q = [0, 1].map((c) => 0.5 * (2 * p1[c] + (p2[c] - p0[c]) * t + (2 * p0[c] - 5 * p1[c] + 4 * p2[c] - p3[c]) * t * t + (3 * p1[c] - p0[c] - 3 * p2[c] + p3[c]) * t * t * t)); out.push(q); } } return out; }
// strokes by the square of 128 metres they reach into, each with the box it lies in
const SQ = 128;
export function laid(list, reachOf = (s) => s.r) {
  const M = new Map(); list.forEach((s, n) => { const R = reachOf(s), P = s.at, line = P.length > 1 && s.do !== 'plant' ? P : P, put = (i, j) => { const k = i + ',' + j; let l = M.get(k); if (!l) M.set(k, l = []); if (l[l.length - 1] !== n) l.push(n); }; let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (const [x, z] of line) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); } for (let j = Math.floor((z0 - R) / SQ); j <= Math.floor((z1 + R) / SQ); j++) for (let i = Math.floor((x0 - R) / SQ); i <= Math.floor((x1 + R) / SQ); i++) if (s.do === 'plant' || off(P, (i + 0.5) * SQ, (j + 0.5) * SQ)[0] < R + SQ * 0.72) put(i, j); });
  const NONE = []; return (x, z) => M.size ? M.get(Math.floor(x / SQ) + ',' + Math.floor(z / SQ)) || NONE : NONE;
}
export const soft = (d, r) => 1 - sm(0.25, 1, d / r);

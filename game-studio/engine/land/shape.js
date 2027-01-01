// The land worked by hand: what a world's `ground.shape` says, one feature a line, laid over the land it has in the order they are written. The picture,
// the physics and whoever asks how high the ground is all get it from createTerrain (terrain.js), so a hill made here is walked on as it is seen.
//
//   hill x z r h                               a hill h metres high and r metres from its top to its foot (h below nothing: a hollow)
//   level x z r y [bank]                       level ground at the height y, r metres round, joined to the land about it over `bank` metres (half of r, if it is left out)
//   steps x z r rise                           the slope there goes up in level steps of that height, as rice terraces do
//   way wide bank y0 y1 : x z, x z, x z ...    a way through the land, level across: a gorge where the land is higher, a causeway where it is lower. It goes from the
//                                              height y0 at its first point to y1 at its last; bank is over how many metres its sides reach the land beside it
//   track wide bank : x z y, x z y, ...       the bed of a circuit, round and back to where it began: level beside the road, over `bank` metres back to the land about it, at the height y at each place (race/course.js); a third number says how far it leans in its bends, in degrees, as the road on it does, a fourth how far off its rails stand (0: as a circuit has them)
//
//   parseShape(text) -> { features, problems: [sentence, ...] }      shaped(features) -> (x, z, height) => height, or null when there is nothing to do
import { courseOf } from '../race/course.js';
import { vnoise } from '../math.js';
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), sm = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const FEATURES = {
  hill: { takes: ['x', 'z', 'r', 'h'], about: 'hill x z r h: a hill h metres high, r metres from its top to its foot; h below nothing makes a hollow' },
  crag: { takes: ['x', 'z', 'r', 'h'], about: 'crag x z r h: a mountain h metres high, r metres from its top to its foot, with ridges, gullies and steep faces of rock' },
  level: { takes: ['x', 'z', 'r', 'y'], may: ['bank'], about: 'level x z r y: level ground at the height y, r metres round; a fifth number says over how many metres it meets the land about it' },
  steps: { takes: ['x', 'z', 'r', 'rise'], about: 'steps x z r rise: the slope there goes up in level steps of that height, as rice terraces do' },
  way: { takes: ['wide', 'bank', 'y0', 'y1'], line: true, about: 'way wide bank y0 y1 : x z, x z, ...: a way through the land, level across, from the height y0 at its first point to y1 at its last' },
  track: { takes: ['wide', 'bank'], may: ['lean', 'verge'], line: true, round: 3, about: 'track wide bank : x z y, x z y, ...: the bed of a circuit, round and closed, at the height y at each place' },
};
const LIMIT = { lean: 12, verge: 12, x: 3000, z: 3000, y: 400, y0: 400, y1: 400, h: 200 }, LEAST = { r: 1, rise: 0.2, wide: 1, bank: 0.5 }, MOST = { r: 600, rise: 10, wide: 200, bank: 200 }, COUNT = 40, POINTS = 24;

export function parseShape(text) {
  const features = [], problems = []; let n = 0;
  for (const raw of String(text || '').split(/[\n;]+/)) {
    const line = raw.trim(); if (!line) continue; n++; const at = `line ${n} of the land's shape`;
    const [head, rest] = line.split(':'), words = head.trim().split(/\s+/), F = FEATURES[words[0].toLowerCase()];
    if (!F) { problems.push(`${at}: "${words[0]}" is not something the land can be given. A line starts with one of: ${Object.keys(FEATURES).join(', ')}`); continue; }
    const v = words.slice(1).map(Number), more = F.may || []; if (v.length < F.takes.length || v.length > F.takes.length + more.length || v.some((q) => !Number.isFinite(q))) { problems.push(`${at}: it is written ${F.about.split(':')[0]}${F.line ? (F.round ? ' : x z y, x z y, ...' : ' : x z, x z, ...') : ''}`); continue; }
    const f = { do: words[0].toLowerCase() }; [...F.takes, ...more].slice(0, v.length).forEach((k, i) => { f[k] = LEAST[k] != null ? clamp(v[i], LEAST[k], MOST[k]) : clamp(v[i], -(LIMIT[k] ?? 3000), LIMIT[k] ?? 3000); });
    if (F.round) { const pts = String(rest || '').split(',').map((p) => p.trim().split(/\s+/).map(Number)).filter((p) => p.length === 3 && p.every(Number.isFinite)).slice(0, 48); if (pts.length < 4) { problems.push(`${at}: a circuit needs at least four places after a colon, each across, along and high, as in "track 11 26 : 0 0 0, 60 40 2, 20 90 3, -40 50 1"`); continue; } f.along = pts; f.at = [0]; f.far = 1; } else if (F.line) { const pts = String(rest || '').split(',').map((p) => p.trim().split(/\s+/).map(Number)).filter((p) => p.length === 2 && p.every(Number.isFinite)).slice(0, POINTS); if (pts.length < 2) { problems.push(`${at}: a way needs at least two points after a colon, as in "way 8 5 0 6 : 40 10, 70 30"`); continue; } f.along = pts; let far = 0; f.at = pts.map((p, i) => (far += i ? Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]) : 0)); f.far = far || 1; }
    if (features.length >= COUNT) { problems.push(`${at}: the land takes ${COUNT} features at most; left out`); continue; } features.push(f);
  }
  return { features, problems };
}

// how far from a line of points a place is, and how far along it the nearest point lies (0 at its first point, 1 at its last)
function alongside(f, x, z) {
  let best = Infinity, u = 0; const P = f.along; for (let i = 0; i + 1 < P.length; i++) { const ax = P[i][0], az = P[i][1], bx = P[i + 1][0] - ax, bz = P[i + 1][1] - az, l2 = bx * bx + bz * bz || 1, t = clamp(((x - ax) * bx + (z - az) * bz) / l2, 0, 1), d = Math.hypot(x - ax - bx * t, z - az - bz * t); if (d < best) { best = d; u = (f.at[i] + Math.sqrt(l2) * t) / f.far; } }
  return [best, u];
}
const DO = {
  hill: (f) => (x, z, h) => { const d = Math.hypot(x - f.x, z - f.z); return d >= f.r ? h : h + f.h * (1 - sm(0, 1, d / f.r)); },
  crag: (f) => {      // what is near its top is drawn a little aside by noise, so that its outline is no circle; ridges (noise folded over at its middle) are cut in the deeper the higher it stands
    const S = f.r, seed = (f.x * 0.37 + f.z * 0.61) % 97, fold = (x, z, k) => 1 - Math.abs(2 * vnoise(x / k + seed, z / k - seed) - 1);
    return (x, z, h) => { const far = Math.hypot(x - f.x, z - f.z); if (far >= f.r * 1.25) return h; const wx = x + (vnoise(x / (S * 0.42) + seed, z / (S * 0.42)) - 0.5) * S * 0.62, wz = z + (vnoise(x / (S * 0.42), z / (S * 0.42) + seed + 9) - 0.5) * S * 0.62, d = Math.hypot(wx - f.x, wz - f.z) / f.r; if (d >= 1) return h;
      const up = (1 - d) ** 1.25 * (1 + 0.35 * d), r = fold(x, z, S * 0.36) * 0.55 + fold(x, z, S * 0.15) * 0.28 + fold(x, z, S * 0.06) * 0.17, cut = sm(0, 0.45, up); return h + f.h * up * (1 - cut * 0.62 * (1 - r)) * 1.12; };
  },
  level: (f) => { const b = f.bank ?? Math.max(5, f.r * 0.5); return (x, z, h) => { const d = Math.hypot(x - f.x, z - f.z); return d >= f.r + b ? h : h + (f.y - h) * (1 - sm(f.r, f.r + b, d)); }; },
  // (level for the most part of each step, then up over the last quarter of it: a bank one can walk up, not a wall)
  steps: (f) => (x, z, h) => { const d = Math.hypot(x - f.x, z - f.z); if (d >= f.r) return h; const t = h / f.rise, n = Math.floor(t), up = (n + sm(0.7, 1, t - n)) * f.rise; return h + (up - h) * (1 - sm(f.r * 0.82, f.r, d)); },
  track: (f) => { const C = courseOf({ line: f.along, width: f.wide, ...(f.lean != null ? { bank: f.lean } : {}), ...(f.verge ? { verge: f.verge } : {}) }); return (x, z, h) => C.land(x, z, h, f.bank); },
  way: (f) => { const w = f.wide / 2, far = w + f.bank; return (x, z, h) => { const [d, u] = alongside(f, x, z); return d >= far ? h : h + (f.y0 + (f.y1 - f.y0) * u - h) * (1 - sm(w, far, d)); }; },
};
// (each is asked only inside the square it can reach: most of a land is far from most of them)
const reachOf = (f) => { if (f.do === 'track') { const b = courseOf({ line: f.along, width: f.wide }).box, m = 40 + f.bank; return [b[0] - m, b[1] + m, b[2] - m, b[3] + m]; } if (f.along) { const m = f.wide / 2 + f.bank, xs = f.along.map((p) => p[0]), zs = f.along.map((p) => p[1]); return [Math.min(...xs) - m, Math.max(...xs) + m, Math.min(...zs) - m, Math.max(...zs) + m]; } const r = f.r * (f.do === 'crag' ? 1.25 : 1) + (f.do === 'level' ? f.bank ?? Math.max(5, f.r * 0.5) : 0); return [f.x - r, f.x + r, f.z - r, f.z + r]; };
export function shaped(features) { if (!features || !features.length) return null; const all = features.map((f) => ({ g: DO[f.do](f), b: reachOf(f) })); return (x, z, h) => { for (const { g, b } of all) if (x > b[0] && x < b[1] && z > b[2] && z < b[3]) h = g(x, z, h); return h; }; }

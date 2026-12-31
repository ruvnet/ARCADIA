// A tree from its document: the plan of its old age, the tree at its age, its wood as one skin, its leaves as cards, at a level of
// detail. The same document gives the same tree, number for number, wherever it is grown: in a worker, in the page, in a test.
//
//   const T = plant({ species: 'cherry', seed: 3, age: 60, season: 'spring' }, { level: 0 });
//   T.wood, T.leaves (geometry: skin.js, foliage.js), T.tall, T.wide, T.def (what physics is told), T.stats
import { SPECIES, whole } from './species.js';
import { HABITS, rootsOf } from './stands.js';
import { ezPlan } from './ez.js';
import { ezLeaves } from './ezleaves.js';
import { none, timber, boulder, join } from './props.js';
import { settle, grown } from './shape.js';
import { skin, costOf, looseOf } from './skin.js';
import { sway, leaves, places, skyOf, ribbons, both } from './foliage.js';
import { leafage } from './pictures.js';
import { clamp } from './sums.js';

// What each level may have, in triangles: a hero's, one across a clearing, one in a wood; past that a tree is a picture of itself.
// (thin: how thin, in metres, a shoot may be and still be wood; part: how much of the wood may go to light tubes, and how loose those are; twigs: triangles for
// the finest shoots of a hero, which are ribbons)
export const LEVELS = [
  { most: 60000, wood: 28000, fine: 1, slack: 1, thin: 0.0055, part: 0.6, loose: 3.6, twigs: 7000, fit: true }, { most: 12000, wood: 3600, fine: 0.55, slack: 2.4, thin: 0.010, part: 0.5, loose: 6, flat: true }, { most: 2000, wood: 560, fine: 0.4, slack: 6, thin: 0.02, part: 0.6, loose: 12, flat: true },
];
const memo = new Map();
const keep = (map, key, make, most) => { let v = map.get(key); if (v === undefined) { map.set(key, v = make()); if (map.size > most) map.delete(map.keys().next().value); } else { map.delete(key); map.set(key, v); } return v; };

// the old tree: worked out once for whatever of the document decides it (its age, its size and its season do not)
function planOf(d, S) { const { age, size, season, full, shed, leaf, bark, name, ...rest } = d; return keep(memo, JSON.stringify([rest, full > 0.05 ? Math.round(full * 20) : 0]), () => { const P = d.ez ? ezPlan(d.ez, S, d) : HABITS[S.habit](S, d); if (d.ez && S.roots && P.thick > 0.12) rootsOf(P.axes, S, { ...d, seed: d.seed }); settle(P.axes, d.seed); return P; }, 6); }
// what it bears in its season (null: nothing)
export function leafOf(S, season) { const L = S.leaf; if (!L) return null; const o = L.seasons && season in L.seasons ? L.seasons[season] : undefined; return o === null ? null : o ? { ...L, ...o } : L; }

// Which shoots of a tree are sewn into its one skin (down to thin), and which are light tubes (down to least), if the wood is to have `most` triangles: as many
// light ones as fit into their part, then the thickest of them as skin
function divide(T, most, [heavy, light], V) {
  const L = T.axes.map((A, i) => (A && A.tag !== 6 ? [A.up < 0 ? 9 : A.r[0], heavy(A, i), light(A, i)] : null)).filter(Boolean).sort((a, b) => b[0] - a[0]); const share = V.fit && most < V.wood * 0.7 ? 0.88 : V.part; let left = most * share, m = 0, k = 0; while (m < L.length && L[m][0] >= V.thin && left >= L[m][2]) left -= L[m++][2];
  left = most - (most * share - left); while (k < m && left >= L[k][1] - L[k][2]) { left -= L[k][1] - L[k][2]; k++; } return { thin: k ? L[k - 1][0] : 9, least: m ? L[m - 1][0] : 9 };
}

export function growTree(doc) { const d = whole(doc), S = SPECIES[d.species], plan = planOf(d, S), T = grown(plan, S, d); T.seed = d.seed; T.full = d.full; T.doc = d; T.S = S; T.L = leafOf(S, d.season); T.plan = plan; sway(T, S); if (T.L) { T.places = plan.leaves ? ezLeaves(T, S, T.L) : T.L.card ? places(T, S, T.L, {}) : []; } return T; }

// The tree as meshes, at a level. The wood first, as many shoots as there is room for, thickest first; then what it bears.
export function dress(T, o = {}) {
  const V = LEVELS[o.level ?? 0], S = T.S, L = T.L, bare = !!o.bare || !L, most = o.most ?? V.most, k = most / V.most, woodMost = bare ? most * 0.95 : V.wood * k;
  if (!bare) { skyOf(T, S, L, T.places); for (const A of T.axes) if (A && !A.sky) { const n = A.s.length; A.sky = new Float32Array(n); for (let i = 0; i < n; i++) A.sky[i] = 0.25 + 0.75 * T.canopy.look(A.q[i * 3], A.q[i * 3 + 1] + 0.05, A.q[i * 3 + 2])[3]; } } else for (const A of T.axes) if (A) A.sky = null;
  // What the wood will cost is guessed, and where the guess was out it is made again by what each shoot has cost. The thickest shoots are one skin; the next are
  // light tubes; a hero that has more limbs than room has its rings further apart first
  let fine = V.fine, slack = V.slack, wood = null, dear = [1, 1]; const heavy = (A) => costOf(A, fine, slack) * dear[0], light = (A) => costOf(A, fine * 0.6, looseOf(A, V.loose)) * dear[1], sum = (f) => T.axes.reduce((s, A, i) => (A && A.tag !== 6 ? s + f(A, i) : s), 0);
  if (V.fit) { const over = sum((A) => (A.up < 0 || A.r[0] > 0.02 ? heavy(A) : 0)) * 0.8 / woodMost; if (over > 1) { slack = Math.min(V.slack * 1.6, slack * Math.pow(over, 0.8)); fine = Math.max(V.fine * 0.8, fine * Math.pow(over, -0.3)); } }
  for (let turn = 0, cost = [heavy, light]; turn < 4; turn++) {
    const { thin, least } = divide(T, woodMost * (turn ? 0.985 - 0.02 * turn : 1), cost, V), w = skin(T, S, { fine, slack, thin, light: least, loose: V.loose, seed: T.seed }), over = w.triangles / woodMost;
    if (!wood || (over <= 1 && (wood.triangles > woodMost || w.triangles > wood.triangles)) || (over > 1 && w.triangles < wood.triangles)) wood = w; if (over <= 1 && (over > 0.85 || turn > 1 || !w.kept.some((k, i) => !k && T.axes[i] && T.axes[i].r[0] >= V.thin && T.axes[i].tag !== 6))) break;
    const got = [0, 0], thought = [0, 0]; T.axes.forEach((A, i) => { if (A && w.kept[i]) { const q = w.light[i]; got[q] += w.spent[i]; thought[q] += q ? light(A) : heavy(A); } }); dear = dear.map((d, q) => (thought[q] ? d * got[q] / thought[q] : d)); cost = [heavy, light].map((f, q) => (A, i) => (w.kept[i] && w.light[i] === q ? w.spent[i] + 2 : f(A)));
  }
  let G = null; if (!bare) {
    const n = T.places.length, strips = T.axes.filter((A) => A && A.tag === 6), per = V.flat ? 2 : 4, stripTris = strips.length * (L.stripTris ?? 24) / (V.flat ? 3 : 1), cells = leafage.cells(S.id, T.doc.season), room = Math.max(200, most - Math.min(wood.triangles, woodMost)); let share = 1, twigs = null, on = null;
    // the shoots that bear something and are not wood, down to the first that is
    if (V.twigs && n && L.on !== 'along') { const need = new Set(), axes = T.axes, way = []; for (const q of T.places) { let a = q.a; way.length = 0; while (a >= 0 && axes[a] && !wood.kept[a] && !need.has(a)) { way.push(a); a = axes[a].up; } for (let i = way.length - 1; i >= 0; i--) need.add(way[i]); } if (need.size) { twigs = ribbons(T, S, [...need], leafage.twig(S.id, T.doc.season), Math.min(V.twigs * k, room * 0.3)); on = (a) => wood.kept[a] || twigs.held.has(a); } }
    const have = Math.max(room * 0.3, room - (twigs ? twigs.triangles : 0)); let stripShare = Math.min(1, room / Math.max(1, stripTris)); share = n ? Math.min(1, Math.max(room * 0.3, have - stripTris) / per / n) : 1;
    // the coarser levels show the mass cell: as much of the picture is covered as by the cards they stand for, so they are as much larger as they are fewer
    const C = leafage.cover(S.id, T.doc.season), near = L.only ? C[L.only] ?? C.a : (C.a + C.b) / 2; for (let turn = 0; turn < 2; turn++) {
      const mass = V.flat || Math.pow(1 / share, 0.46) > 1.5, big = Math.sqrt(near / (share * (mass ? C.mass : near))) * (o.level === 2 ? L.far ?? 1 : 1);      // (far: long feathers, made larger, reach out past the crown)
      G = leaves(T, S, L, { places: T.places, on, share, big, fade: share < 1 ? share * 0.04 : 0, flat: V.flat, mass, cells, strips: stripShare, stripBig: Math.pow(1 / stripShare, o.level === 2 ? 0.86 : 0.62), coarse: V.flat ? (o.level === 2 ? 4 : 2) : 1 });
      const over = G.triangles / have; if (over < 1.04) break; share /= over; stripShare /= over;      // (more than was reckoned: fewer of them, each larger)
    }
    G = both(G, twigs);
  }
  const M = none(); for (const b of T.plan.boxes || T.plan.bars || []) timber(M, { ...b, at: b.at.map((v) => v * T.size), size: b.size.map((v) => v * T.size) }); if (T.plan.stone) boulder(M, T.plan.stone, V.fine, T.size);
  return { wood: join(wood, M), leaves: G };
}
export function plant(doc, o = {}) { const T = growTree(doc), G = dress(T, o); return { ...T, ...G }; }

// for the software viewer (tools/tree_look.mjs): the parts, with their pictures
export function partsOf(T, o = {}) {
  const n = T.wood.count, tint = new Float32Array(n * 3), sky = new Float32Array(n); for (let i = 0; i < n; i++) { const m = T.wood.look[i * 4 + 2], f = 1 - 0.25 * T.wood.look[i * 4], c = [[0.115, 0.092, 0.075], [0.17, 0.135, 0.10], [0.20, 0.195, 0.18], [0.115, 0.185, 0.045]][T.wood.look[i * 4 + 3]]; for (let k = 0; k < 3; k++) tint[i * 3 + k] = (c[k] + ([0.05, 0.075, 0.02][k] - c[k]) * m) * f; sky[i] = T.wood.look[i * 4 + 1]; }
  const out = [{ ...T.wood, tint, sky }]; if (T.leaves && T.leaves.count) { const L = T.leaves, P = leafage(T.S.id, T.doc.season, o.size || 1024), s2 = new Float32Array(L.count), t2 = new Float32Array(L.count * 3); for (let i = 0; i < L.count; i++) { s2[i] = L.look[i * 4]; const t = 0.90 + 0.20 * L.look[i * 4 + 1]; t2[i * 3] = t; t2[i * 3 + 1] = t * (0.98 + 0.04 * L.look[i * 4 + 1]); t2[i * 3 + 2] = t; } out.push({ ...L, tex: P, mean: P.mean, sky: s2, tint: t2, through: T.L.through }); } return out;
}

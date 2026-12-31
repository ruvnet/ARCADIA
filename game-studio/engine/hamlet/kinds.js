// The hamlet: Kawabe's buildings, landmarks, props and wildlife as kinds a world can hold. The meshes are Kawabe's own (kit.js,
// sitekit.js and props.js beside this file, lifted unchanged); this file says what can be set on each one and what the physics
// should make of it, in the same form as the rest of the kit (../kit.js).
//
// A building stands on a stone plinth: its floor is the plinth's top, and steps come down to the ground at the front (+z). It is
// built in stages, as Kawabe builds it, so `built` (0..1) can show it part finished: foundation, posts, beams, walls, roof.
import { VERT } from '../mesh.js';
import { KIT as PLAN, buildStructure, buildMarker, bridgeArc } from './kit.js';
import * as S from './sitekit.js';
import * as P from './props.js';

const num = (d, min, max, step = 0.1, unit = '') => ({ t: 'num', d, min, max, step, unit }), int = (d, min, max) => ({ t: 'int', d, min, max }), bool = (d) => ({ t: 'bool', d }), pick = (d, options) => ({ t: 'pick', d, options });
const r3 = (v) => +v.toFixed(3);
// colliders, in the house form (see ../physics.js): a box by its size and the height of its underside, a hull by its corners
const box = (w, h, d, y = 0, x = 0, z = 0) => ({ type: 'box', half: [r3(w / 2), r3(h / 2), r3(d / 2)], center: [r3(x), r3(y + h / 2), r3(z)] });
const post = (r, h, x = 0, z = 0, y = 0) => ({ type: 'cylinder', axis: 'y', halfHeight: r3(h / 2), radius: r3(r), center: [r3(x), r3(y + h / 2), r3(z)] });
const multi = (...parts) => (parts.length === 1 ? parts[0] : { type: 'multi', parts });
const def = (label, size, mass, collider) => ({ label, size: size.map(r3), mass, friction: 0.7, restitution: 0.05, collider });

// ---- a finished mesh, changed after the fact (Kawabe's builders take no placement of their own)
// moved, turned about y and scaled: positions and normals both
function placed(m, { x = 0, y = 0, z = 0, yaw = 0, s = 1 } = {}) {
  const d = m.data, c = Math.cos(yaw), sn = Math.sin(yaw);
  for (let k = 0; k < d.length; k += VERT) {
    const px = d[k] * s, pz = d[k + 2] * s, nx = d[k + 3], nz = d[k + 5];
    d[k] = px * c + pz * sn + x; d[k + 1] = d[k + 1] * s + y; d[k + 2] = pz * c - px * sn + z; d[k + 3] = nx * c + nz * sn; d[k + 5] = nz * c - nx * sn;
  }
  return m;
}
// several meshes as one
function joined(...ms) {
  const n = ms.reduce((t, m) => t + m.data.length, 0), data = new Float32Array(n); let o = 0;
  for (const m of ms) { data.set(m.data, o); o += m.data.length; }
  return { data, count: n / VERT, cum: [n / VERT], stages: [0] };
}
// only the first part of a building: its parts come sorted by stage, so a prefix of the triangles is a building part built
function partBuilt(m, built) {
  if (!(built < 1)) return m;
  const last = m.stages[m.stages.length - 1] + 1, keep = Math.max(1, Math.ceil(built * last)); let end = 0;
  for (let i = 0; i < m.stages.length; i++) if (m.stages[i] < keep) end = m.cum[i];
  return { data: m.data.subarray(0, end * VERT), count: end, cum: [end], stages: [0] };
}

// ---- buildings
const BUILT = num(1, 0, 1, 0.05), PLINTH = num(0.45, 0.15, 2.5, 0.05, 'm');
// the stone plinth, the steps down from it at the front, and (for a house or a school) the plank verandas either side of the steps
function footing(w, d, pd, porch) {
  const parts = [box(w + 0.5, pd, d + 0.5)], n = Math.max(1, Math.ceil(pd / 0.2)), rise = pd / n;
  for (let i = 0; i < n; i++) parts.push(box(1.5, pd - (i + 1) * rise + 0.001, 0.34, 0, 0, d / 2 + 0.25 + 0.17 + i * 0.34));
  if (porch) for (const sx of [-1, 1]) parts.push(box(2.1, pd - 0.03, 0.95, 0, sx * 1.85, d / 2 + 0.62));
  return parts.filter((p) => p.half[1] > 0.004);
}
// name: Kawabe's own key for the building. walls: the height of its walls, or 0 if it has none. roof: the height of the mass under its roof.
function building(name, label, { walls, roof, porch = false, extra = () => [] }) {
  const k = PLAN[name], tiers = k.tiers;
  return {
    label, group: 'Hamlet', body: 'fixed', foot: () => [k.w + 0.5, k.d + 0.5],
    params: { ...(tiers > 1 ? { tier: int(1, 1, tiers) } : {}), plinth: PLINTH, built: BUILT },
    make(p) {
      const pd = p.plinth, tier = Math.min(tiers, Math.max(1, p.tier | 0 || 1)), mesh = placed(partBuilt(buildStructure(name, tier, { pd, drop: pd }), p.built), { y: pd });
      const parts = footing(k.w, k.d, pd, porch), up = p.built >= 0.5;                       // the walls and what stands under the roof count once they are there
      if (up && walls) parts.push(box(k.w, walls, k.d, pd)); if (up && roof && p.built >= 0.8) parts.push(box(k.w + 0.6, roof, k.d + 0.6, pd + (walls || 2.4)));
      if (up) parts.push(...extra(pd, tier));
      return { mesh, def: def(tiers > 1 ? k.tierName[tier - 1] : label, [k.w + 1.9, pd + k.h, k.d + 2.1], 9000, multi(...parts)) };
    },
  };
}
// a hull from two ends of a strip: [x, yLow, yHigh] at each end, between z0 and z1
const strip = (a, b, z0, z1) => [a[0], a[1], z0, a[0], a[1], z1, a[0], a[2], z0, a[0], a[2], z1, b[0], b[1], z0, b[0], b[1], z1, b[0], b[2], z0, b[0], b[2], z1].map(r3);

export const HAMLET = {
  'hamlet:house': building('house', 'House', { walls: 2.4, roof: 1.6, porch: true }),
  'hamlet:store': building('store', 'Storehouse', { walls: 3.0, roof: 1.2 }),
  'hamlet:tower': building('tower', 'Watchtower', { walls: 0, roof: 0, extra: (pd) => [...[-1, 1].flatMap((sx) => [-1, 1].map((sz) => box(0.24, 5.2, 0.24, pd, sx * 1.2, sz * 1.2))), box(3.5, 0.16, 3.5, pd + 3.63), box(3.4, 1.5, 3.4, pd + 5.15)] }),
  'hamlet:workshop': building('workshop', 'Workshop', { walls: 2.5, roof: 1.0, extra: (pd, tier) => (tier >= 2 ? [box(1.3, 1.0, 1.5, pd, 3.25, -0.6), box(0.8, 3.9, 0.8, pd, 3.25, -0.9)] : []) }),
  'hamlet:market': building('market', 'Market', { walls: 0, roof: 0, extra: (pd) => [...[[-2.2, -1.2], [0, -1.2], [2.2, -1.2], [-2.2, 1.1], [2.2, 1.1]].map(([x, z]) => box(1.5, 1.1, 0.8, pd, x, z)), ...[-3.35, -1.15, 1.15, 3.35].flatMap((x) => [-2.35, 2.35].map((z) => box(0.2, 2.7, 0.2, pd, x, z))), box(7.6, 1.0, 5.6, pd + 2.8)] }),
  'hamlet:school': building('school', 'School', { walls: 2.6, roof: 1.3, porch: true }),
  'hamlet:mill': building('mill', 'Water mill', { walls: 2.8, roof: 1.2, extra: (pd) => [box(0.7, 3.1, 3.1, pd - 0.3, -3.1, 0)] }),
  // a rice field lies in the ground: banks, standing water, rows of shoots and a scarecrow. Nothing stops a walker crossing it.
  'hamlet:field': { label: 'Rice field', group: 'Hamlet', body: 'none', foot: () => [7, 6], params: { built: BUILT },
    make(p) { return { mesh: partBuilt(buildStructure('field', 1, { pd: 0.3, drop: 0.3 }), p.built), def: def('Rice field', [7, 1.9, 6], 400, box(7, 0.2, 6)) }; } },
  // a timber bridge: it runs along x, its two ends at the height it is placed at, and the deck rises 0.55 m between them
  'hamlet:bridge': { label: 'Timber bridge', group: 'Hamlet', body: 'fixed', params: { length: num(10, 5, 40, 0.5, 'm'), drop: num(1.6, 0.4, 8, 0.1, 'm'), built: BUILT },
    make(p) {
      const L = p.length, mesh = partBuilt(buildStructure('bridge', 1, { L, dA: p.drop * 0.8, dB: p.drop * 0.8, deckH: p.drop }), p.built), hulls = [], n = Math.max(6, Math.round(L / 1.5));
      const at = (i) => { const s = i / n - 0.5; return [s * L, bridgeArc(s)]; };
      for (const sx of [-1, 1]) hulls.push(strip([sx * (L / 2 + 1.3), -p.drop * 0.8, 0.02], [sx * (L / 2 - 0.3), -p.drop * 0.8, 0.02], -1.5, 1.5));      // the abutments
      if (p.built >= 0.6) for (let i = 0; i < n; i++) { const a = at(i), b = at(i + 1); hulls.push(strip([a[0], a[1] - 0.3, a[1]], [b[0], b[1] - 0.3, b[1]], -1.2, 1.2)); }      // the deck, in short straight pieces
      if (p.built >= 1) for (let i = 0; i < n; i++) { const a = at(i), b = at(i + 1); for (const sz of [-1, 1]) hulls.push(strip([a[0], a[1], a[1] + 0.95], [b[0], b[1], b[1] + 0.95], sz * 1.12 - 0.06, sz * 1.12 + 0.06)); }      // the rails
      return { mesh, def: def('Timber bridge', [L + 2.6, p.drop + 1.7, 3.0], 4000, { type: 'hulls', hulls, volumes: hulls.map(() => 1) }) };
    } },
  'hamlet:lantern': { label: 'Road lantern', group: 'Hamlet', body: 'fixed', params: {}, make() { return { mesh: buildMarker(), def: def('Road lantern', [0.95, 2.05, 0.95], 600, box(0.9, 2.05, 0.9)) }; } },

  // ---- landmarks (Kawabe's sites). Each stands on its own footing, which goes below the ground so that a slope does not show under it.
  'hamlet:teahouse': { label: 'Tea house', group: 'Hamlet', body: 'fixed', foot: () => [4.7, 3.5], params: {},
    make() { return { mesh: S.buildTeaHouse(), def: def('Tea house', [5.7, 3.8, 5.6], 5000, multi(box(4.7, 0.22, 3.5, 0, 0, -0.2), box(4.1, 2.3, 0.12, 0.2, 0, -1.66), box(0.12, 1.6, 2.8, 0.2, -2.07, -0.2), box(0.12, 1.6, 2.8, 0.2, 2.07, -0.2), box(2.5, 0.9, 0.56, 0, -0.75, 1.1), box(5.5, 1.2, 4.5, 2.5, 0, -0.2), box(1.7, 0.5, 0.55, 0, 1.35, 2.15), post(0.05, 2.6, 2.45, 2.5))) }; } },
  'hamlet:spring': { label: 'Hot spring', group: 'Hamlet', body: 'fixed', params: {},
    make() { return { mesh: S.buildSpring(), def: def('Hot spring', [6.6, 3.3, 6.6], 9000, multi(post(3.0, 0.45), box(3.2, 3.0, 0.14, 0, 0, -3.02))) }; } },
  'hamlet:kiln': { label: 'Climbing kiln', group: 'Hamlet', body: 'fixed', params: {},
    make() { return { mesh: S.buildKiln(), def: def('Climbing kiln', [6.2, 3.8, 5.6], 12000, multi(box(2.3, 1.5, 1.5, 0, 0, 0.5), box(2.3, 1.9, 1.5, 0, 0, -1.0), box(2.3, 2.3, 1.5, 0, 0, -2.5), box(1.5, 0.7, 0.7, 0, 0, 1.55), box(0.66, 3.6, 0.66, 0, 0, -3.25), box(1.05, 1.0, 1.5, 0, -2.25, 0.8), box(1.5, 1.6, 0.5, 0, 2.6, -0.6), post(0.34, 0.36, 2.3, 1.7))) }; } },
  'hamlet:stones': { label: 'Standing stones', group: 'Hamlet', body: 'fixed', params: { marks: bool(false) },
    make(p) { return { mesh: p.marks ? joined(S.buildStones(), S.buildStonesGlow()) : S.buildStones(), def: def('Standing stones', [6.6, 2.9, 6.6], 14000, multi(...S.STONE_RING.map((s) => post(0.42, s.h * 0.95, s.x, s.z)), box(1.9, 0.42, 1.3))) }; } },
  'hamlet:greattree': { label: 'Great tree', group: 'Hamlet', body: 'fixed', leaf: true, params: {},
    make(p, ctx) { const g = ctx?.grown; return { mesh: S.buildGreatTree(!!g), trees: g ? [g('great', 0, 0, 1)] : null, leaf: true, sway: true, def: def('Great tree', [9, 9, 9], 30000, multi(post(1.0, 4.4), box(0.95, 0.56, 0.62, 0, 0.1, 1.95))) }; } },
  'hamlet:jizo': { label: 'Wayside statues', group: 'Hamlet', body: 'fixed', params: {},
    make() { return { mesh: S.buildJizo(), def: def('Wayside statues', [4.8, 1.9, 1.0], 3000, multi(box(3.6, 1.2, 0.95, 0, -0.3, 0), box(1.2, 1.8, 0.6, 0, 2.25, -0.05))) }; } },
  // a fishing stage out over water: it runs out along +z from where it is placed, the planks 0.1 m above that point
  'hamlet:pier': { label: 'Fishing stage', group: 'Hamlet', body: 'fixed', params: { length: num(7, 3, 20, 0.5, 'm'), drop: num(3, 0.4, 10, 0.1, 'm') },
    make(p) { const len = p.length; return { mesh: S.buildPier(p.drop, len), def: def('Fishing stage', [1.9, p.drop + 2.3, len + 0.6], 900, multi(box(1.7, 0.14, len + 0.6, -0.04, 0, (len - 0.6) / 2), box(0.1, 0.95, len - 0.4, 0.1, -0.8, len / 2 + 0.2), box(0.1, 0.95, len - 0.4, 0.1, 0.8, len / 2 + 0.2))) }; } },
  'hamlet:mine': { label: 'Old mine', group: 'Hamlet', body: 'fixed', params: {},
    make() { return { mesh: S.buildMine(), def: def('Old mine', [5.2, 3.2, 7.4], 20000, multi(box(3.6, 2.8, 3.4, 0, 0, -1.95), box(0.9, 0.9, 1.25, 0, 0, 2.7), box(1.6, 0.5, 1.6, 0, 2.6, 2.3))) }; } },
  'hamlet:graves': { label: 'Old stones', group: 'Hamlet', body: 'fixed', params: {},
    make() { const stones = []; for (let k = 0; k < 9; k++) stones.push(box(0.5, 1.0, 0.5, 0, -2.0 + (k % 5) * 1.0 + (k > 4 ? 0.5 : 0), k > 4 ? 0.45 : -1.0));
      return { mesh: S.buildGraves(), def: def('Old stones', [6.3, 2.2, 4.2], 8000, multi(box(5.94, 0.4, 0.34, 0, 0, -2.0), box(0.34, 0.4, 2.9, 0, -2.8, -0.4), box(0.34, 0.4, 2.9, 0, 2.8, -0.4), ...stones, box(0.5, 1.5, 0.5, 0, -2.2, 1.5))) }; } },
  'hamlet:beacon': { label: 'Beacon', group: 'Hamlet', body: 'fixed', params: {},
    make() { return { mesh: S.buildBeacon(), def: def('Beacon', [3.6, 4.1, 3.6], 9000, multi(box(2.6, 0.7, 2.6), box(1.9, 2.8, 1.9, 0.7))) }; } },

  // ---- shrines and what stands about them
  'hamlet:shrine': { label: 'Wayside shrine', group: 'Hamlet', body: 'fixed', params: { season: pick('spring', Object.keys(P.ACCENT)), awake: bool(false) },
    make(p) { const c = P.ACCENT[p.season] || P.ACCENT.spring; return { mesh: p.awake ? joined(P.buildShrine(c), P.buildShrineGlow(c)) : P.buildShrine(c), sway: true,
      def: def('Wayside shrine', [3.7, 3.1, 6.4], 6000, multi(box(3.0, 0.24, 3.0), box(1.4, 0.5, 0.56, 0, 0, 1.78), box(1.34, 2.5, 1.34, 0.24, 0, -0.2), post(0.14, 2.9, -1.15, 3.0), post(0.14, 2.9, 1.15, 3.0))) }; } },
  'hamlet:toro': { label: 'Stone lantern', group: 'Hamlet', body: 'fixed', params: { lit: bool(true) },
    make(p) { return { mesh: p.lit ? joined(P.buildToro(), placed(P.buildFlame(), { y: 1.4 })) : P.buildToro(), def: def('Stone lantern', [0.98, 2.1, 0.98], 500, box(0.8, 2.1, 0.8)) }; } },
  'hamlet:brazier': { label: 'Brazier', group: 'Hamlet', body: 'fixed', params: { lit: bool(true) },
    make(p) { return { mesh: p.lit ? joined(P.buildBrazier(), placed(P.buildFlame(), { y: 1.1, s: 1.6 })) : P.buildBrazier(), def: def('Brazier', [0.9, 1.05, 0.9], 60, post(0.42, 1.02)) }; } },
  'hamlet:bellhouse': { label: 'Bell house', group: 'Hamlet', body: 'fixed', foot: () => [4.2, 4.2], params: { bell: pick('bronze', ['none', 'stone', 'bronze']) },
    make(p) { const house = P.buildBellHouse(); return { mesh: p.bell === 'none' ? house : joined(house, placed(P.buildBell(p.bell === 'bronze'), { y: 1.78, s: 0.52 })),
      def: def('Bell house', [5.0, 5.2, 5.0], 12000, multi(box(4.2, 0.55, 4.2), ...[-1, 1].flatMap((sx) => [-1, 1].map((sz) => box(0.2, 3.1, 0.2, 0.55, sx * 1.45, sz * 1.45))), box(4.6, 1.2, 4.6, 3.66), ...(p.bell === 'none' ? [] : [post(0.75, 1.6, 0, 0, 1.8)]))) }; } },
  'hamlet:waymark': { label: 'Waymark', group: 'Hamlet', body: 'fixed', params: {}, make() { return { mesh: P.buildWaymark(), def: def('Waymark', [1.3, 2.96, 0.9], 120, box(0.62, 2.95, 0.56)) }; } },
  'hamlet:sign': { label: 'Signboard', group: 'Hamlet', body: 'fixed', params: {}, make() { return { mesh: P.buildSign(), def: def('Signboard', [0.95, 1.6, 0.14], 25, box(0.95, 1.6, 0.14)) }; } },
  'hamlet:target': { label: 'Straw target', group: 'Hamlet', body: 'fixed', params: {}, comps: { health: { hp: 1, points: 1 } }, make() { return { mesh: P.buildTarget(), def: def('Straw target', [0.92, 1.72, 0.24], 20, box(0.92, 1.72, 0.24)) }; } },

  // ---- small things to find
  'hamlet:coin': { label: 'Mon coin', group: 'Hamlet', body: 'none', params: {}, comps: { pickup: { give: 'score', amount: 1 }, spin: { speed: 120 } }, make() { return { mesh: placed(P.buildCoin(), { y: 0.62, s: 1.5 }), def: def('Mon coin', [0.45, 0.9, 0.12], 0.2, box(0.45, 0.9, 0.12)) }; } },
  'hamlet:blossom': { label: 'Blossom', group: 'Hamlet', body: 'none', params: {}, comps: { pickup: { give: 'health', amount: 1 }, spin: { speed: 50 } }, make() { return { mesh: placed(P.buildBlossom(), { y: 0.55, s: 1.6 }), def: def('Blossom', [0.6, 0.8, 0.6], 0.1, box(0.6, 0.8, 0.6)) }; } },
  'hamlet:pearl': { label: 'Pearl', group: 'Hamlet', body: 'none', params: {}, comps: { pickup: { give: 'score', amount: 5 }, spin: { speed: 40 } }, make() { return { mesh: placed(P.buildPearl(), { y: 0.65, s: 1.3 }), def: def('Pearl', [0.7, 0.9, 0.7], 0.2, box(0.7, 0.9, 0.7)) }; } },

  // ---- the still things: what the quiet leaves behind. Thorn hurts whoever walks into it; all three can be struck apart.
  'hamlet:thorn': { label: 'Hush thorn', group: 'Hamlet', body: 'fixed', params: {}, comps: { hazard: { damage: 1, knock: 5 }, health: { hp: 3, points: 2, counts: true } },
    make() { return { mesh: P.buildThorn(), def: def('Hush thorn', [2.8, 2.1, 1.0], 80, box(2.6, 1.3, 0.9)) }; } },
  'hamlet:knot': { label: 'Hush knot', group: 'Hamlet', body: 'fixed', params: {}, comps: { health: { hp: 2, points: 1, counts: true } },
    make() { return { mesh: P.buildKnot(), def: def('Hush knot', [1.7, 1.2, 1.7], 60, post(0.5, 0.95)) }; } },
  'hamlet:glass': { label: 'Hush glass', group: 'Hamlet', body: 'fixed', leaf: true, params: { crystals: int(9, 3, 24), spread: num(1.5, 0.5, 5, 0.1, 'm') },
    make(p) { return { mesh: P.buildGlass(p.crystals, p.spread), leaf: true, def: def('Hush glass', [p.spread * 2 + 0.6, 3.6, p.spread * 2 + 0.6], 900, post(p.spread * 0.8, 1.6)) }; } },
};

// ---- wildlife: still for now, each on its feet at the ground and facing +z
const BEAST = { heron: ['Heron', S.buildHeron, [0.4, 1.6, 0.9], 'white'], deer: ['Deer', S.buildDeer, [0.5, 1.8, 1.5], 'stag'], fox: ['Fox', S.buildFox, [0.3, 0.8, 1.6]], hare: ['Hare', S.buildHare, [0.25, 0.6, 0.5], 'white'], tanuki: ['Tanuki', S.buildTanuki, [0.45, 0.6, 1.2]], owl: ['Owl', S.buildOwl, [0.35, 0.68, 0.3]] };
for (const [k, [label, make, size, flag]] of Object.entries(BEAST)) {
  HAMLET['hamlet:' + k] = { label, group: 'Hamlet', body: 'none', params: flag ? { [flag]: bool(false) } : {}, make(p) { return { mesh: make(flag ? !!p[flag] : undefined), def: def(label, size, 8, box(size[0], size[1], size[2])) }; } };
}

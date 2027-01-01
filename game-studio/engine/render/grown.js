// Many trees in a few draws. Trees grown from the same document (species, seed, age, season, how full) are one kind here: their wood is one
// draw and their leaves another, at each level of detail, however many stand there. Which level each tree is drawn at is decided afresh
// every picture by how large it stands in it; far off a tree is a picture of itself. Between two levels there is a stretch of the way where a tree is
// drawn in both, the clusters of the one going as those of the other come (leafage.js): how far along it is depends on where the eye is and on nothing
// else, so that nothing changes while nobody moves; only where the eye jumps is it given a moment.
//
//   const V = createGrove(E, { parent });                      // parent: where it is drawn (the world; the bench of the studio)
//   const t = V.add({ doc, pos, quat, scale, tint, shed });    t.move(pos, quat, scale)   t.remove()   t.hidden = true
//   V.shadeAt(x, z)      // how much of the sky a crown takes from a place on the ground, 0 to 1 (from the numbers of the species: the same before a tree has grown)
//   V.relay()            // the ground has changed: how it falls under each tree is asked again
//   V.turn(season, at, far) -> done      // the year turns: every tree within `far` metres of `at` goes over into how it is in another season. Called again and again as the turn comes further
//   V.update(eye, dt);   await V.ready();   V.stats { trees, drawn, triangles, by level, shadows }   V.portrait(doc)   V.dispose()
//
// Trees are grown elsewhere (grow/nursery.js) and arrive when they are grown: the coarse one first, then the one that is wanted. Until then a picture of such a
// tree, taken beforehand, stands in its place (grow/afar.js), and gives way to it cluster by cluster, as one level does to the next: nobody sees a bare spot or a bare crown.
//
// The general crowd, its levels and its pictures of far things are arcadia_far's (render/crowd.js, lod.js). What is here does the same in
// little, behind the same few words (add, move, remove, update), so that it can be handed over.
//
// Shadows are thrown by twins that only the key light sees (layer 4), a level coarser than what is in the picture: a shadow's edge is
// soft, and nobody counts its leaves.
import { THREE } from './lib.js';
import { createLeafage, leanOf, PER_TREE } from './leafage.js';
import { createPetals } from './petals.js';
import { KEY_SHADOW_ONLY } from './sky.js';
import { createNursery } from '../grow/nursery.js';
import { leafOf, LEVELS } from '../grow/tree.js';
import { leafage } from '../grow/pictures.js';
import { SPECIES, whole, liesOf } from '../grow/species.js';
import { ezSize } from '../grow/kinds.js';
import { clock } from '../grow/shape.js';
import { afar } from '../grow/afar.js';
import { forTrees } from './purse.js';
import { crownIn } from '../grow/picture.js';

// How much may be drawn on each kind of device: triangles of everything that grows, a shadow's counted half; hero trees kept in memory at once; and how many
// triangles a hero is there
const ROOF = { minimal: 40000, low: 130000, medium: 900000, high: 2200000, ultra: 5000000 }, HEROES = { minimal: 0, low: 1, medium: 5, high: 10, ultra: 16 }, HERO = { low: 26000 };
// a tree is drawn at level 0 where it is taller than this share of the picture, then 1, then 2; smaller than the last, it is a picture of itself
// (BAND: from this much larger than that to this much smaller it is in between; EASE: seconds for a whole level, where the eye jumps)
const EDGE = [0.62, 0.20, 0.075], BAND = 1.13, EASE = 0.45, FLAT = leanOf(0, 0);
const PETAL = { cherry: ['spring', 0.042, 0.85], wisteria: ['spring', 0.030, 0.9], azalea: ['spring', 0.035, 0.9] };      // (whose petals fall, and when; how large, how quick)

let nursery = null, users = 0;      // one for the page, whoever draws

export function createGrove(E, o = {}) {
  const { world } = E.three, group = new THREE.Group(); group.name = 'grove'; (o.parent || world).add(group); nursery ||= createNursery({ page: o.page, hands: E.LOW ? 2 : 3 }); users++;
  const mats = createLeafage(E), petals = createPetals(E, mats, group), kinds = new Map(), trees = new Set(), sheets = new Map(), frustum = new THREE.Frustum(), M4 = new THREE.Matrix4(), ball = new THREE.Sphere(), waiting = new Set(), lending = new Set(); afar.ahead();
  const V = { group, mats, petals, trees, stats: { trees: 0, drawn: 0, triangles: 0, by: [0, 0, 0, 0], shadows: 0, strain: 1 } }, size = () => (E.LOW ? 512 : 1024), low = () => E.LOW || E.tier === 'low' || E.tier === 'minimal'; let strain = 1, goal = 1, turn = 0, fresh = true, dead = false, clockT = 0, sweepT = 0;
  const ask = (m, then) => { const p = nursery.ask(m).then((r) => { if (!dead) then(r); }).catch((e) => { if (!dead) console.error('could not grow', e); }).finally(() => { waiting.delete(p); }); waiting.add(p); return p; };
  // what may be left out of the growing, to see what it does (techniques.js): the boughs that reach for the light, the twigs that branch by rule
  const without = () => ((E.tech?.on('colonize') === false ? 'reach ' : '') + (E.tech?.on('fractal') === false ? 'rule' : '')).trim();

  // ---- one draw: a shape, and a buffer with the numbers of every tree that is to be drawn with it
  const shapeOf = (M) => { const at = { position: new THREE.BufferAttribute(M.position, 3), normal: new THREE.BufferAttribute(M.normal, 4, true), uv: new THREE.BufferAttribute(M.uv, 2, M.uv instanceof Uint16Array), flex: new THREE.BufferAttribute(M.flex, 4, true), look: new THREE.BufferAttribute(M.look, 4, true) }; return { at, index: new THREE.BufferAttribute(M.index, 1), triangles: M.triangles }; };
  const drawOf = (shape, mat, twin) => {
    const g = new THREE.InstancedBufferGeometry(); for (const k in shape.at) g.setAttribute(k, shape.at[k]); g.setIndex(shape.index); const d = { g, room: 0, n: 0, buf: null, shape };
    d.grow = (n) => { if (n <= d.room) return; const was = d.buf?.array; d.room = Math.max(4, Math.ceil(n * 1.6)); const a = new Float32Array(d.room * PER_TREE); if (was) a.set(was); const b = d.buf = new THREE.InstancedInterleavedBuffer(a, PER_TREE, 1); b.setUsage(THREE.DynamicDrawUsage); ['at', 'turn', 'tone', 'more'].forEach((k, i) => g.setAttribute(k, new THREE.InterleavedBufferAttribute(b, 4, i * 4))); };
    d.grow(4); g.instanceCount = 0; const m = d.mesh = new THREE.Mesh(g, mat); m.frustumCulled = false; m.matrixAutoUpdate = false; m.visible = false; m.receiveShadow = !twin; m.castShadow = !!twin; if (twin) m.layers.set(KEY_SHADOW_ONLY); group.add(m); return d;
  };
  const drop = (d) => { group.remove(d.mesh); d.g.dispose(); };

  // ---- the pictures of leaves and bark: asked for once each, and the material made when they are here
  const paint = (K) => {
    const S = K.S, L = K.L, key = S.id + '|' + K.doc.season; if (!sheets.has(key)) { const Q = { leaf: null, bark: null, sheet: null }; sheets.set(key, Q);
      ask({ do: 'bark', kind: S.bark.is, size: E.LOW ? 256 : 512 }, (r) => { Q.bark = mats.wood(S, E.SOFT ? null : r); }); if (L) ask({ do: 'sheet', species: S.id, season: K.doc.season, size: size() }, (r) => { Q.sheet = r; Q.leaf = mats.leaves(S, { key, sheet: r, through: L.through, gloss: L.gloss, veil: !!L.bare, evergreen: !L.seasons, bloom: PETAL[S.id]?.[0] === K.doc.season }); }); }
    return sheets.get(key);
  };
  const keyOf = (d) => JSON.stringify([d.species, d.seed, d.age, d.season, d.full, d.crown, d.spread, d.height, d.lean, d.gnarl, d.twist, d.angle, d.light, d.weight, d.taper, d.stone, d.blobs, d.without, d.ez]);
  const kindOf = (doc) => {
    const d = whole({ ...doc, size: 1 }), no = without(); if (no) d.without = no; const key = keyOf(d); let K = kinds.get(key); if (K) return K; const S0 = SPECIES[d.species] || SPECIES.oak, S = d.ez ? ezSize(d, S0) : S0, C = clock(d.age);
    K = { key, doc: d, S, L: leafOf(S, d.season), tall: S.tall * d.height * C.high, r: Math.max(S.tall * d.height * C.high * 0.6, S.wide * d.spread * C.wide), users: new Set(), levels: [], asked: [], far: null, from: null, used: 0 }; kinds.set(key, K); lend(K); return K;
  };
  // a level of a kind, if it is here; if not it is asked for
  const levelOf = (K, l) => {
    const X = K.levels[l]; if (X || K.asked[l]) return X || null; const Q = paint(K); K.asked[l] = true;
    ask({ do: 'tree', doc: K.doc, level: l, most: l ? null : HERO[E.tier] }, (r) => {
      K.asked[l] = false; if (!kinds.has(K.key)) return; K.tall = r.tall; K.r = r.r + 0.3; K.from = r.from; const Y = { wood: shapeOf(r.wood), leaves: r.leaves ? shapeOf(r.leaves) : null, draws: null, at: clockT }; K.levels[l] = Y;
      Y.make = () => { if (Y.draws || !Q.bark || (Y.leaves && !Q.leaf)) return Y.draws; const D = Y.draws = {}; D.wood = drawOf(Y.wood, Q.bark, false); D.woodS = drawOf(Y.wood, Q.bark, true); if (Y.leaves) { D.leaf = drawOf(Y.leaves, Q.leaf, false); if (K.L?.bare) D.leaf.mesh.receiveShadow = false; D.leafS = drawOf(Y.leaves, Q.leaf, true); } return D; };
    }); return null;
  };
  // how a tree of this kind looks from afar: its picture, on two small cards. Until that has been taken one like it, taken beforehand, is lent
  const pictured = (K, P, lent) => {
    // (the trunk below on a card of its own, the crown above on another: leafage.js far)
    P.crown ||= crownIn(P); K.crown = P.crown; const f = P.crown.foot, quad = (a, b, z) => [-0.5, a, z, 0.5, a, z, 0.5, b, z, -0.5, b, z], at = { position: new THREE.BufferAttribute(new Float32Array([...quad(f, 1, 1), ...quad(0, f, 0)]), 3), normal: new THREE.BufferAttribute(new Float32Array(24).map((_, i) => (i % 3 === 2 ? 1 : 0)), 3) }, was = K.far;
    const d = drawOf({ at, index: new THREE.BufferAttribute(new Uint16Array(f > 0 ? [0, 1, 2, 0, 2, 3, 4, 5, 6, 4, 6, 7] : [0, 1, 2, 0, 2, 3]), 1), triangles: f > 0 ? 4 : 2 }, mats.far(K.S, K.key + (lent ? '|lent' : ''), P, K.L ? K.L.through : [0, 0, 0]), false); d.mesh.receiveShadow = false; K.far = { wood: d, lent }; if (was) { drop(was.wood); mats.drop('far:' + K.key + '|lent'); }
  };
  const lend = (K) => { if (o.parent) return; const p = afar(K.doc).then((P) => { if (P && !dead && kinds.get(K.key) === K && !K.far) pictured(K, P, !(P.exact && E.LOW)); }).catch(() => {}).finally(() => { lending.delete(p); }); lending.add(p); };      // (a phone's own picture is no larger than the one taken beforehand: where that is of this very tree it need not be taken again)
  const farOf = (K) => {
    if ((K.far && !K.far.lent) || K.asked[3]) return K.far; K.asked[3] = true;
    ask({ do: 'far', doc: K.doc, size: E.LOW ? 64 : 128, pic: 512 }, (P) => { K.asked[3] = false; if (kinds.get(K.key) === K) pictured(K, P, false); }); return K.far;
  };
  const drawsOf = (K, l) => { if (l === 3) return farOf(K); const X = levelOf(K, l); if (!X) return null; X.at = clockT; return X.draws || X.make(); };
  // the best there is just now in place of the one that is wanted: coarser first, then finer, then its picture
  const forNow = (K, l) => {
    const D = drawsOf(K, l); if (D) return [l, D]; for (const k of l === 3 ? [2, 1, 0] : [l + 1, l + 2, l - 1, l - 2]) if (k >= 0 && k < 3 && K.levels[k]) { const Y = K.levels[k].draws || K.levels[k].make(); if (Y) return [k, Y]; }
    if (K.far) return [3, K.far]; if (l < 2) levelOf(K, 2); return null;
  };

  // ---- trees
  V.add = (t) => {
    const T = { kind: null, doc: t.doc, pos: [...(t.pos || [0, 0, 0])], quat: t.quat || { x: 0, y: 0, z: 0, w: 1 }, scale: t.scale ?? 1, tint: t.tint || [1, 1, 1], own: 0, x: -1, pass: 0, goal: 0, spot: null, lean: null, sunk: 0, hidden: false, shed: 0, flow: null, of: null, next: null, was: null };      // (of: the thing in the world it stands for: hidden when that is, marked when that is selected)
    T.own = Math.abs((Math.sin(T.pos[0] * 12.9898 + T.pos[2] * 78.233) * 43758.5453) % 6.2832); T.move = (pos, quat, scale) => { T.lean = T.spot = null; shades = null; if (pos) T.pos = [...pos]; if (quat) T.quat = { x: quat.x, y: quat.y, z: quat.z, w: quat.w }; if (scale) T.scale = scale; };
    const still = () => { T.flow?.stop(); T.flow = null; };
    // (hold: what stands there now stays until the other has grown: a tree that changes under somebody's hand does not blink)
    // (soft: ...and for a moment the two are drawn together, the leaves of the one going as those of the other come; at the level it is seen at, not the finest)
    T.regrow = (doc, hold, soft_ = false) => { const K = kindOf(T.doc = doc || T.doc); if (hold && T.kind && K !== T.kind) { T.next = K; T.softly = soft_; K.used = clockT; drawsOf(K, soft_ ? levelNow(T) : bench()); return; } T.kind?.users.delete(T); T.next = null; gone(T); if (T.kind !== K) { still(); T.x = -1; T.pass = 0; } T.kind = K; T.lean = T.spot = null; shades = null; K.users.add(T); }; T.letGo = (rate) => { T.shed = rate; if (T.flow) { if (rate > 0) T.flow.rate = rate; else still(); } };
    T.remove = () => { shades = null; trees.delete(T); gone(T); T.kind.users.delete(T); still(); }; T.regrow(); T.letGo(t.shed || 0); trees.add(T); fresh = true; return T;
  };
  // (a tree that goes over into another season is drawn as both for a moment: was: { K: what it was, k: how far along it is })
  const gone = (T) => { if (T.was) { T.was.K.going?.delete(T); T.was = null; } };
  const bench = () => (E.tier === 'minimal' ? 1 : 0), levelNow = (T) => (T.x >= 0 ? Math.max(bench(), Math.min(3, Math.round(T.x))) : 2), GOES = 0.9;      // (GOES: seconds in which one season's leaves give way to the next one's)
  // ...is it still going over? then what it becomes is drawn, as far as it has come
  const crossing = (K, T, dt, put) => { const l = levelNow(T), W = T.was; W.K.used = clockT; if ((W.k += dt / GOES) >= 1) { gone(T); return false; } const come = drawsOf(K, l); if (!come || !W.K.levels[l]?.draws) { gone(T); return false; } put(come, T, Math.max(0.01, W.k)); V.stats.drawn++; V.stats.by[l]++; return true; };
  // The year turns, from a place outwards (turning.js). What the trees become is grown while the turn is still on its way to them, so that none is bare of both. A tree that looks no other
  // in the new season (a pine, bamboo) stays as it is.
  let year = null; const differs = (S, a, b) => a !== b && (leafOf(S, a) !== leafOf(S, b) || (!!PETAL[S.id] && (PETAL[S.id][0] === a || PETAL[S.id][0] === b)));
  V.turn = (season, at, far) => {
    if (!year || year.season !== season) { const left = []; for (const T of trees) if (differs(T.kind.S, T.kind.doc.season, season)) left.push([Math.hypot(T.pos[0] - at[0], T.pos[2] - at[2]), T]); left.sort((a, b) => a[0] - b[0]); year = { season, left, i: 0, next: new Set(left.map(([, T]) => kindOf({ ...T.doc, season }))) }; }
    for (const K of year.next) { K.used = clockT; drawsOf(K, 3); drawsOf(K, 2); }
    while (year.i < year.left.length && year.left[year.i][0] <= far) { const T = year.left[year.i++][1]; if (trees.has(T)) T.regrow({ ...T.doc, season }, true, true); }
    if (year.i < year.left.length) return false; year = null; return true;
  };
  V.regrow = () => { for (const T of trees) T.regrow(); }; V.relay = () => { for (const T of trees) T.lean = T.spot = null; };
  // how the ground falls away about a tree's foot, as far out as its roots go: its foot follows. (Only a tree that stands on the land, and upright)
  const leanUnder = (T) => {
    T.sunk = 0; const p = T.pos, q = T.quat, S = T.kind.S, h = E.heightAt; if (o.parent || !h || Math.abs(q.x) + Math.abs(q.z) > 0.12) return FLAT; const y0 = h(p[0], p[2]), R = Math.max(0.4, (liesOf(S).whole ? S.wide * T.kind.doc.spread : S.roots?.wide ?? 1.6) * 0.62 * T.scale); if (!Number.isFinite(y0) || Math.abs(p[1] - y0) > 0.4 * T.scale + 0.1) return FLAT;
    let gx = 0, gz = 0, n = 0; for (const r of [R * 0.45, R]) for (let k = 0; k < 8; k++) { const c = Math.cos(k * Math.PI / 4) * r, s = Math.sin(k * Math.PI / 4) * r, d = h(p[0] + c, p[2] + s) - y0; gx += d * c; gz += d * s; n += r * r / 2; } gx /= n; gz /= n;
    // where the ground curves down from that the ends of its roots would hang: it stands so much deeper
    let hang = 0; if (!liesOf(S).whole) for (let k = 0; k < 8; k++) { const c = Math.cos(k * Math.PI / 4) * R * 1.25, s = Math.sin(k * Math.PI / 4) * R * 1.25; hang = Math.max(hang, gx * c + gz * s - (h(p[0] + c, p[2] + s) - y0)); } T.sunk = Math.min(0.16 * T.scale, hang * 0.75); return leanOf(gx, gz);
  };
  // the crowns seen from above, in squares of eight metres, and how much sky each takes
  let shades = null; const CELL = 8;
  const crowns = () => { shades = new Map(); for (const T of trees) { const S = T.kind.S, L = T.kind.L, d = T.kind.doc, r = Math.max(0.4, (S.wide ?? S.tall * 0.24) * d.spread * clock(d.age).wide * T.scale), most = !L ? 0.10 : L.bare ? 0.22 : Math.min(0.92, (0.50 + 0.45 * (L.dense ?? 0.5)) * Math.min(1, 0.4 + 0.6 * d.full)), q = [T.pos[0], T.pos[2], r, most, T]; for (let i = Math.floor((q[0] - r) / CELL); i <= Math.floor((q[0] + r) / CELL); i++) for (let j = Math.floor((q[1] - r) / CELL); j <= Math.floor((q[1] + r) / CELL); j++) { const k = i * 65536 + j; let c = shades.get(k); if (!c) shades.set(k, c = []); c.push(q); } } return shades; };
  V.shadeAt = (x, z) => { const c = (shades || crowns()).get(Math.floor(x / CELL) * 65536 + Math.floor(z / CELL)); if (!c) return 0; let open = 1; for (const [a, b, r, most, T] of c) { if (T.hidden) continue; const d = Math.hypot(x - a, z - b) / r; if (d < 1.05) { const e = Math.min(1, (1.05 - d) / 0.45); open *= 1 - most * e * e * (3 - 2 * e); } } return 1 - open; };
  // petals or leaves let go of a tree, as many a second as it was told
  const flowOf = (T) => {
    const K = T.kind, L = K.L, Q = sheets.get(K.S.id + '|' + K.doc.season); if (T.flow || !L || L.bare || !K.from?.length || !Q?.sheet) return; const cell = leafage.petal(K.S.id, K.doc.season), at = K.from, p = PETAL[K.S.id], bloom = p && p[0] === K.doc.season;
    T.flow = petals.fall({ key: K.S.id + '|' + K.doc.season, sheet: Q.sheet, cell, through: L.through, size: (bloom ? p[1] : L.one ?? 0.07) * Math.sqrt(T.scale), speed: bloom ? p[2] : 1.15,
      from: (R) => { const i = Math.min(at.length / 3 - 1, (R() * at.length / 3) | 0) * 3, q = T.quat, s = T.scale, x = at[i] * s, y = at[i + 1] * s, z = at[i + 2] * s, tx = 2 * (q.y * z - q.z * y), ty = 2 * (q.z * x - q.x * z), tz = 2 * (q.x * y - q.y * x); return [T.pos[0] + x + q.w * tx + q.y * tz - q.z * ty, T.pos[1] + y + q.w * ty + q.z * tx - q.x * tz, T.pos[2] + z + q.w * tz + q.x * ty - q.y * tx]; } }, T.shed * (E.look.petals ?? 1));
  };

  // where among the levels a tree stands: 0 the finest, 3 its picture, 1.3 three tenths of the way from the second to the third. By how many of the picture's
  // heights it is tall, and by how much there is to draw altogether: past what the device may have, everything steps back a little sooner
  const placeOf = (T, tall, by = strain) => {
    const first = bench(), near = (T.kind.S.near ?? 1) * (E.tier === 'high' || E.tier === 'ultra' ? 0.68 : low() ? 1.45 : 1), edge = (i) => (i ? EDGE[i] * (E.tier === 'high' || E.tier === 'ultra' ? 0.68 : 1) : EDGE[0] * near) * by;
    let l = 3; while (l > first && tall > edge(l - 1) / BAND) l--; if (l === 3) return 3; const k = Math.log(tall / edge(l)) / (2 * Math.log(BAND)) + 0.5; return l + Math.max(0, 1 - k);
  };
  // Which of the levels it is bound for: one, not two. It leaves the one it has where the band to the next ends, and comes back only where the band begins, so
  // whoever stands still sees whole trees: two levels are drawn through each other only for the moment in which one gives way to the other.
  const boundFor = (T, x) => { const g = T.bound; if (g == null || Math.abs(x - g) > 1) return (T.bound = Math.round(x)); if (x >= g + 0.999) T.bound = g + 1; else if (x <= g - 0.999) T.bound = g - 1; return T.bound; };
  // What a tree costs at a place among the levels, its shadow counted half; and how far back everything has to step for all of it to be within what the device
  // may have. (Worked out from where the trees stand, not from what was drawn last: it is right at once, and stays put while nobody moves)
  const heft = (K, l) => (l > 2 ? 4 : K.levels[l] ? K.levels[l].wood.triangles + (K.levels[l].leaves?.triangles || 0) : LEVELS[l].most * (l || !HERO[E.tier] ? 0.9 : 0.4)), pay = (K, x) => { const l = Math.min(3, Math.floor(x + 1e-5)); return heft(K, l) + (x - l > 0.004 && l < 3 ? heft(K, l + 1) : 0); };
  const strainFor = (list, roof) => { const all = (by) => { let s = 0; const wide = reachOf(by); for (const [T, tall, far, seen] of list) { const x = T.only ?? o.level ?? placeOf(T, tall, by); if (seen) s += pay(T.kind, x); if (far < wide && x < 3) s += 0.5 * pay(T.kind, Math.max(1, Math.min(2, x + 1))); } return s; }; const least = (most, a, b) => { for (let i = 0; i < 9; i++) { const m = Math.sqrt(a * b); if (all(m) <= most) b = m; else a = m; } return b; }, easy = roof * 0.55; if (all(1) > roof) return least(roof, 1, 8); if (!low() || all(1) > easy) return 1; return all(0.7) <= easy ? 0.7 : least(easy, 0.7, 1); }, reachOf = (by) => (low() ? 45 : 130) / Math.sqrt(Math.max(1, by));      // (a phone with little to draw draws it finer, up to about half of what it may)
  const write = (d, T, fade) => { d.grow(d.n + 1); const a = d.buf.array, i = d.n++ * PER_TREE; T.lean ??= leanUnder(T); a[i] = T.pos[0]; a[i + 1] = T.pos[1] - T.sunk; a[i + 2] = T.pos[2]; a[i + 3] = T.scale; a[i + 4] = T.quat.x; a[i + 5] = T.quat.y; a[i + 6] = T.quat.z; a[i + 7] = T.quat.w; a[i + 8] = T.tint[0]; a[i + 9] = T.tint[1]; a[i + 10] = T.tint[2]; a[i + 11] = T.own; a[i + 12] = fade; a[i + 13] = 1 / Math.max(0.2, T.kind.tall * T.scale); a[i + 14] = T.of?.tint ? 1 : 0; a[i + 15] = T.lean; };

  // Where a tree throws no shadow of its own, a soft dark patch lies on the ground in its place: far off, past where shadows are drawn, and under one that is still its picture. As large
  // and as long as its crown's shadow would be, and as strong as the real one is missing. One draw for all of them
  // (how large the crown is, its picture says; before there is one, the numbers of its species)
  const crownOf = (K) => K.crown || (K.guess ||= { mid: K.tall * 0.58, half: K.tall * 0.42, wide: Math.max(0.4, (K.S.wide ?? K.S.tall * 0.24) * K.doc.spread * clock(K.doc.age).wide) });
  // (a middle and four rings of sixteen points, each on the ground where it lies: one flat sheet would go under wherever the land rises beside it, and end there in a hard line)
  const RINGS = 4, ROUND = 16, SPOT = 1 + RINGS * ROUND, UNIT = Array.from({ length: SPOT }, (_, k) => { const r = Math.ceil(k / ROUND) / RINGS, w = k / ROUND * Math.PI * 2; return [Math.sin(w) * r, Math.cos(w) * r]; }), SHEET = [];
  for (let k = 0; k < ROUND; k++) { const n = (k + 1) % ROUND; SHEET.push(0, 1 + k, 1 + n); for (let a = 1; a + ROUND < SPOT; a += ROUND) SHEET.push(a + k, a + ROUND + k, a + ROUND + n, a + k, a + ROUND + n, a + n); }
  let patches = null; const patch = (T, real, much) => {
    // (islands in the air: there is no ground for it to lie on)
    if (E.soil === 'none') return;
    const C = crownOf(T.kind), sky = E.three.sky, d = sky.dir, L = sky.sun, S = L?.shadow?.camera, s = T.scale, day = Math.min(1, (L?.intensity ?? 3) / 1.2); if (!(d[1] > 0.05) || E.tech?.on('shadows') === false) return; if (real > 0.01 && S && low()) {      // (on a phone the shadows' own picture reaches only so far about whoever is looked at: past its edge there is none)
      const q = L.target.position, a = T.pos[0] - q.x, b = T.pos[1] - q.y, c = T.pos[2] - q.z, h = Math.hypot(d[0], d[2]) || 1, u = (a * d[2] - c * d[0]) / h, v = b * h - (a * d[0] + c * d[2]) * d[1] / h; real *= 1 - Math.min(1, Math.max(0, (Math.max(Math.abs(u), Math.abs(v)) / S.right - 0.85) / 0.12)); }
    const dark = 0.62 * day * much * (1 - real) * (T.kind.L?.bare ? 0.5 : 1); if (dark < 0.02) return; const key = d[0] * 91 + d[1] * 57 + d[2] * 23; if (!T.spot || T.spot.of !== C || Math.abs(T.spot.key - key) > 0.6) {
      const h = Math.hypot(d[0], d[2]) || 1e-6, cot = Math.min(3, h / d[1]), c = d[0] / h, q = d[2] / h, x = T.pos[0] - c * cot * C.mid * s, z = T.pos[2] - q * cot * C.mid * s, a = C.wide * s, b = Math.hypot(C.wide, C.half * cot) * s, H = E.heightAt, P = new Float32Array(SPOT * 3), M = new Float32Array(SPOT * 2), gap = Math.max(0, cot * C.mid * s - b), out = Math.min(1, gap / b);
      // (where the sun is low the crown's shade lies well away from the tree: towards its foot the patch is drawn out and grows narrow, as the shade of a trunk would join the two)
      UNIT.forEach(([u, v], k) => { const e = v > 0 ? v * v * v : 0, l = v * b + gap * e, w = u * a * (1 - 0.72 * e * out), X = x + c * l - q * w, Z = z + q * l + c * w, y = H ? H(X, Z) : NaN; M[k * 2] = u; M[k * 2 + 1] = v * (1 - 0.34 * e * out); P[k * 3] = X; P[k * 3 + 1] = Number.isFinite(y) ? y : T.pos[1]; P[k * 3 + 2] = Z; }); T.spot = { of: C, key, P, M }; }
    if (!patches || patches.n >= patches.room) {
      const room = Math.max(64, (patches?.room || 0) * 2), was = patches, g = new THREE.BufferGeometry(), buf = new THREE.InterleavedBuffer(new Float32Array(room * SPOT * 6), 6), I = new (room * SPOT > 65535 ? Uint32Array : Uint16Array)(room * SHEET.length); if (was) buf.array.set(was.buf.array); for (let i = 0; i < I.length; i++) I[i] = SHEET[i % SHEET.length] + Math.floor(i / SHEET.length) * SPOT;
      buf.setUsage(THREE.DynamicDrawUsage); g.setAttribute('position', new THREE.InterleavedBufferAttribute(buf, 3, 0)); g.setAttribute('mark', new THREE.InterleavedBufferAttribute(buf, 3, 3)); g.setIndex(new THREE.BufferAttribute(I, 1));
      const m = new THREE.Mesh(g, mats.patch()); m.name = 'shade of far trees'; m.frustumCulled = false; m.matrixAutoUpdate = false; m.castShadow = m.receiveShadow = false; m.renderOrder = -6; if (was) { group.remove(was.mesh); was.g.dispose(); } group.add(m); patches = { room, n: was?.n || 0, g, buf, mesh: m, other: true }; }
    // (written only where it is another than it was: while nobody moves nothing is sent to the card)
    const A = patches.buf.array, P = T.spot.P, D = Math.round(dark * 128) / 128; let i = patches.n++ * SPOT * 6; if (A[i] === P[0] && A[i + 1] === P[1] && A[i + 2] === P[2] && A[i + 5] === D && A[i + 6] === P[3] && A[i + 8] === P[5]) return;
    for (let k = 0; k < SPOT; k++) { A[i++] = P[k * 3]; A[i++] = P[k * 3 + 1]; A[i++] = P[k * 3 + 2]; A[i++] = T.spot.M[k * 2]; A[i++] = T.spot.M[k * 2 + 1]; A[i++] = D; } patches.other = true;
  };

  V.update = (eye, dt = 0, cam = E.three.camera) => {
    mats.update(); clockT += dt; const st = V.stats, leafy = E.tech?.on('blossoms') !== false, falls = E.tech?.on('petals') !== false, more = E.look.petals ?? 1; frustum.setFromProjectionMatrix(M4.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
    const f = 1 / Math.tan(cam.fov * Math.PI / 360) / 2, sun = E.three.sky.dir, shade = E.tier !== 'minimal' && !E.SOFT; st.trees = trees.size; st.drawn = st.triangles = st.shadows = 0; st.by = [0, 0, 0, 0];
    const put = (Q, T, fade) => { write(Q.wood, T, fade); st.triangles += Q.wood.shape.triangles; if (Q.leaf && leafy) { write(Q.leaf, T, fade); st.triangles += Q.leaf.shape.triangles; } };
    const dark = (Q, T, fade) => { write(Q.woodS, T, fade); st.shadows += Q.woodS.shape.triangles; if (Q.leafS && leafy) { write(Q.leafS, T, fade); st.shadows += Q.leafS.shape.triangles; } };
    for (const T of trees) if (T.next) { T.next.used = clockT; const l = T.softly ? levelNow(T) : bench(); if (drawsOf(T.next, l)) { const K = T.next; T.next = null; gone(T); if (T.softly && l < 3 && T.seen) { T.was = { K: T.kind, k: 0 }; (T.kind.going ||= new Set()).add(T); } T.kind.users.delete(T); T.flow?.stop(); T.flow = null; T.kind = K; K.users.add(T); T.x = l; T.pass = 0; T.late = false; T.lean = T.spot = null; shades = null; } }
    // where each tree stands in the picture: how many of its heights it is tall, how far off, whether it is in it
    const list = []; for (const T of trees) { const K = T.kind; T.at = null; if (T.hidden || T.of?.hidden) continue; const s = T.scale, r = K.r * s, cx = T.pos[0], cy = T.pos[1] + K.tall / 2 * s, cz = T.pos[2], far = Math.hypot(cx - eye[0], cy - eye[1], cz - eye[2]); ball.center.set(cx, cy, cz); ball.radius = r; list.push(T.at = [T, K.tall * s / Math.max(0.5, far - r * 0.4) * f, far, frustum.intersectsSphere(ball)]); }
    // (asked afresh every sixth picture, and at once when trees come or something they are drawn with has arrived)
    if (fresh || waiting.size || !(turn++ % 6)) goal = strainFor(list, o.roof || forTrees(E, ROOF[E.tier] || ROOF.medium)); strain = Math.abs(goal - strain) < 0.004 || !dt || fresh ? goal : strain + (goal - strain) * Math.min(1, dt * 5); fresh = false; st.strain = +strain.toFixed(2); const wide = reachOf(strain);
    const stirs = dt > 0 && E.tech?.on('wind') !== false && (E.look.sway ?? 1) > 0.02, next = waiting.size || o.parent ? null : []; let heroes = 0; if (next) for (const K of kinds.values()) if (K.levels[0]) heroes++; if (patches) patches.n = 0;
    for (const K of kinds.values()) {
      for (const X of K.levels) if (X?.draws) for (const k in X.draws) X.draws[k].n = 0; if (K.far) K.far.wood.n = 0;
      for (const T of K.users) {
        if (!T.at) { if (T.flow) { T.flow.stop(); T.flow = null; } continue; }
        const [, tall, far, seen] = T.at, to = T.only ?? o.level ?? boundFor(T, placeOf(T, tall)), s = T.scale, r = K.r * s, cx = T.pos[0], cy = T.pos[1] + K.tall / 2 * s, cz = T.pos[2];
        // (one that has been stood in for goes to its place by degrees when it has come: from its picture straight to the level that is wanted, not through all of them. Where the eye jumps, and
        // where nobody has looked, it is there at once. The picture goes by patches and the tree comes by pixels, so for a moment both are there, all but whole: one does not see through them)
        const want = Math.min(3, Math.floor(to + 1e-5)), step = (dt || 1 / 60) / EASE;      // (a world that is paused is still looked at)
        if (T.x < 0 || !T.seen || (Math.abs(to - T.x) > 1.6 && !T.late)) { T.x = to; T.late = false; T.pass = 0; }
        else if (T.late && (T.pass > 0 || (T.x - to > 1.01 && drawsOf(K, want)))) { if (!T.pass) T.goal = want; T.pass += step; if (T.pass >= 1) { T.pass = 0; T.x = T.goal; T.late = Math.abs(to - T.goal) > 0.01; } }
        else { T.x += Math.max(-step, Math.min(step, to - T.x)); if (T.late && Math.abs(to - T.x) < 0.01) T.late = false; } T.seen = seen;
        // what it will want next is grown while nothing else is waited for, whether anybody looks at it now or not: it is there then when somebody turns round or comes nearer
        if (next && far < 70) for (const k of [want, to - want > 0.5 ? want + 1 : want - 1, want + 1]) if (k >= bench() && k < 3 && !K.levels[k] && !K.asked[k] && (k || heroes < (HEROES[E.tier] ?? 6))) next.push([far + (k === want ? 0 : 40), K, k]);
        if (seen) {
          one: { if (T.was && crossing(K, T, dt, put)) break one;      // (one season gives way to the next: both are drawn, and what it was is drawn below)
          let l = Math.min(3, Math.floor(T.x + 1e-5)), part = l < 3 ? Math.max(0, T.x - l) : 0; if (T.pass > 0) { const A = drawsOf(K, T.goal), B = drawsOf(K, l); const all = l === 3 ? 1.8 : 1; if (A) put(A, T, B ? Math.min(1, T.pass * all) : 1); if (B) put(B, T, A ? -Math.min(1, (1 - T.pass) * all) : 1); if (!A) T.pass = 0; } else { const A = drawsOf(K, l), B = l < 3 && (part > 0.004 || !A) ? drawsOf(K, l + 1) : null;
          if (A && B) { put(A, T, part - 1); put(B, T, part); } else if (A) put(A, T, 1); else if (B) { put(B, T, 1); T.x = l + 1; T.late = true; } else { const H = forNow(K, l); if (H) { put(H[1], T, 1); if (H[0] > T.x) T.late = true; T.x = H[0]; } else { l = -1; T.late = false; } } }      // (what has not arrived yet: the next coarser one stands in for it, and gives way when it has)
          if (l >= 0) { st.drawn++; st.by[Math.min(3, Math.round(T.x))]++; }
          }
        }
        if (T.shed * more > 0 && falls && far < 60) { flowOf(T); if (T.flow) T.flow.rate = T.shed * more; } else if (T.flow && (!falls || far > 80 || !more)) { T.flow.stop(); T.flow = null; }
        // its shadow may fall into the picture though it stands outside it. Far off, and as the tree turns into its picture, it goes cluster by cluster
        const left = Math.min(1, (wide - far) / (wide * 0.25), T.pass > 0 ? T.pass : 3 - T.x); if (!shade) continue; const reach = K.tall * s / Math.max(0.2, sun[1]); ball.center.set(cx - sun[0] * reach / 2, cy, cz - sun[2] * reach / 2); ball.radius = r + reach / 2; if (!seen && !frustum.intersectsSphere(ball)) continue; if (tall > 0.012 && far < 260) patch(T, Math.max(0, left), Math.min(1, tall / 0.012 - 1));
        if (left <= 0.01) continue; const at = left < 1 ? 2 : Math.max(1, Math.min(2, T.x + 1)), ls = Math.floor(at + 1e-5), ps = at - ls, A = drawsOf(K, ls), B = ps > 0.004 ? drawsOf(K, ls + 1) : null; if (A && B) { dark(A, T, ps - 1); dark(B, T, ps); } else { const H = A ? [ls, A] : forNow(K, ls); if (H && H[0] < 3) dark(H[1], T, left); }
      }
      if (K.going) for (const T of K.going) { if (!T.at || !T.at[3]) { gone(T); continue; } const Q = T.was && K.levels[levelNow(T)]?.draws; if (Q) put(Q, T, T.was.k - 1); }
      // (shadows are kept from picture to picture where nothing has moved: render/see.js. A twin says when it is another: when a tree has come, gone or changed its level, and all the time in a wind)
      const show = (d) => { d.mesh.visible = d.n > 0; d.g.instanceCount = d.n; if (d.mesh.castShadow) { let h = d.n; const a = d.buf.array; for (let i = 0; i < d.n * PER_TREE; i++) h = (h * 33 + a[i] * 1000) % 1e9; if (h !== d.sum || stirs) { d.sum = h; d.mesh.userData.turn = (d.mesh.userData.turn || 0) + 1; } } if (d.n) { d.buf.clearUpdateRanges(); d.buf.addUpdateRange(0, d.n * PER_TREE); d.buf.needsUpdate = true; } }; for (const X of K.levels) if (X?.draws) for (const k in X.draws) show(X.draws[k]); if (K.far) show(K.far.wood);
    }
    if (next?.length) for (const [, K, k] of next.sort((a, b) => a[0] - b[0]).slice(0, 2)) levelOf(K, k); if (patches) { patches.mesh.visible = patches.n > 0; patches.g.setDrawRange(0, patches.n * SHEET.length); if (patches.other) { patches.other = false; patches.buf.clearUpdateRanges(); patches.buf.addUpdateRange(0, patches.n * SPOT * 6); patches.buf.needsUpdate = true; } }
    petals.group.visible = falls; if (falls) petals.update(dt);
    if (clockT - sweepT > (o.bench ? 0.7 : 2)) { sweepT = clockT; sweep(); }
  };
  // what nobody has looked at for a while is let go: kinds with no tree left, and the finest shapes past as many as the device may keep
  const forget = (K, l) => { const X = K.levels[l]; if (X?.draws) for (const k in X.draws) drop(X.draws[k]); K.levels[l] = undefined; };
  const sweep = () => {
    for (const K of [...kinds.values()]) { if (K.users.size) { K.used = clockT; continue; } if (clockT - K.used < (o.bench ? 1.2 : 6)) continue; for (let l = 0; l < 3; l++) if (K.levels[l]) forget(K, l); if (K.far) drop(K.far.wood); mats.drop('far:' + K.key); mats.drop('far:' + K.key + '|lent'); kinds.delete(K.key); }
    const all = [...kinds.values()].filter((K) => K.levels[0]), old = all.filter((K) => clockT - K.levels[0].at > 8).sort((a, b) => a.levels[0].at - b.levels[0].at), over = all.length - (HEROES[E.tier] ?? 6); for (let i = 0; i < Math.min(old.length, over); i++) forget(old[i], 0);
  };
  // every tree is as it should be seen: resolved when nothing is growing any more
  V.ready = async () => { for (let i = 0; i < 400; i++) { await Promise.all([...waiting, ...lending]); await new Promise((go) => setTimeout(go, 0)); if (!waiting.size && !lending.size) return true; } return false; };
  // ...at once, for whoever holds the clock still and looks: no tree is on its way from one level to another
  V.settle = () => { for (const T of trees) { T.x = -1; T.late = false; T.pass = 0; T.bound = null; } fresh = true; };
  // ...and before that: something stands wherever there is a tree
  V.standing = async () => { for (let i = 0; i < 20 && lending.size; i++) await Promise.all([...lending]); };
  V.growing = () => waiting.size;
  // One tree by itself at the origin, whole and still, for a picture of it (engine.js E.snapshot): a group, and what is to be done with it afterwards. (Its
  // materials are kept for the next picture: they are the ones for several samples a pixel)
  let soft = null;
  V.portrait = async (doc, level = 0) => {
    const d = whole({ ...doc, size: 1 }), S = d.ez ? ezSize(d, SPECIES[d.species]) : SPECIES[d.species], L = leafOf(S, d.season), [r, b, sh] = await Promise.all([nursery.ask({ do: 'tree', doc: d, level }), nursery.ask({ do: 'bark', kind: S.bark.is, size: E.LOW ? 256 : 512 }), L ? nursery.ask({ do: 'sheet', species: S.id, season: d.season, size: size() }) : null]);
    const G = new THREE.Group(), own = (soft ||= createLeafage(E, { soft: true })), one = (M, mat) => { const X = shapeOf(M), g = new THREE.InstancedBufferGeometry(); for (const k in X.at) g.setAttribute(k, X.at[k]); g.setIndex(X.index); const a = new THREE.InstancedInterleavedBuffer(new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 1, 1, 1, 0, 1, 1 / Math.max(0.2, r.tall), 0, FLAT]), PER_TREE, 1); ['at', 'turn', 'tone', 'more'].forEach((k, i) => g.setAttribute(k, new THREE.InterleavedBufferAttribute(a, 4, i * 4))); g.instanceCount = 1; const m = new THREE.Mesh(g, mat); m.frustumCulled = false; G.add(m); };
    one(r.wood, own.wood(S, b)); if (r.leaves && sh) one(r.leaves, own.leaves(S, { key: S.id + '|' + d.season, sheet: sh, through: L.through, gloss: L.gloss, evergreen: !L.seasons })); own.update(); return { group: G, tall: r.tall, r: r.r, dispose() { for (const m of G.children) m.geometry.dispose(); } };
  };
  V.another = (q) => createGrove(E, q);      // (a second one, for the bench)
  V.dispose = () => { dead = true; soft?.dispose(); soft = null; for (const K of kinds.values()) { for (let l = 0; l < 3; l++) if (K.levels[l]) forget(K, l); if (K.far) drop(K.far.wood); } kinds.clear(); trees.clear(); petals.dispose(); mats.dispose(); sheets.clear(); group.removeFromParent(); if (!--users) { nursery?.dispose(); nursery = null; } };
  return V;
}

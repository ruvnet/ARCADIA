// What is drawn, and what is not. The world holds everything; the graphics card is handed only what can be seen.
//
// three.js leaves out a thing whose sphere is outside the camera, and asks that of every thing, by walking the whole scene, in every
// pass (which pass: the one that measures the picture, the picture itself, one for each map of shadows). Here the scene is walked
// once a frame, and what comes of it serves every pass:
//   view culling            a thing is asked by its box as well as its sphere; big merged things are cut into pieces that are asked one by
//                           one (render/pieces.js), and grass is asked by squares
//   hidden-object culling   what is left is asked whether a wall, a house or a hill stands wholly in front of it (render/hide.js)
//   distance culling        what would cover next to nothing is left out, shrinking to nothing over the last of the way so that it does not
//                           pop. (Not by dithering: that takes a way out of every pixel's shader, which costs every surface in the world,
//                           all the time, for the sake of a few specks.) A world may also say how far things are drawn (look.reach).
//                           What a game points at, whoever is played, and anybody at all is always drawn
//   thrifty shadows         render/shade.js
//   many things as one      render/crowd.js draws what there is many of in lists. Each thing in a list is asked here as if it stood by itself, and every pass gets a
//                           list of whoever is wanted in it; what is laid together in pages is one thing
// Each has a switch (techniques.js). With all of them off three.js does what it always did.
//
// It hooks into three.js where three.js offers it: the renderer's drawing pipeline (three 0.187), which is asked for a pass's list.
//
//   const V = createSeeing(E);  V.begin(dt)      every frame, when everything stands where it will be drawn
//   V.stats                      { known, inView, hidden, small, drawn, draws, tris, page, card, shadows, solids, kept, ours }: a short running middle of each
//   V.watch(true | false)        somebody is looking at them: the card's own clock is read as well (WebGPU, where the card has one)
//   V.freeze(true | false)       go on drawing what is seen from here while the camera goes elsewhere: to look at what is left out
//   V.meadow(mesh, inst, buffer) grass, for whoever makes it;   V.forget()  another world
//   V.touch(x, y, z, r)          something that stood still and throws a shadow came or went there: the maps that hold the place are drawn afresh
//   A mesh may say of itself: userData.keep (draw it always), .whole (do not cut it into pieces), .turn (a number: it moves, and is another whenever this is)
import { THREE } from './lib.js';
import { SIGHT, boxOf, planesOf, inPlanes, invert, throwsInto } from './sight.js';
import { createHider, fastHider, camera as eyeOf } from './hide.js';
import { cut, sow, LEAST } from './pieces.js';
import { createShade } from './shade.js';
import { coarse } from './coarse.js';
import { createSolids } from './solids.js';

const SMALL = { minimal: 8, low: 6, medium: 4, high: 2.5, ultra: 1.5 };      // pixels across: what is smaller than this is not drawn
const THIN = { minimal: [30, 75, 0.4], low: [30, 75, 0.4], medium: [32, 75, 0.45], high: [36, 80, 0.45], ultra: [50, 110, 0.35] };      // grass: from how far off it is thinned, by where most, and by how much then
const REST = 15;                    // a thing is standing still when it has not moved for this many frames
const ALWAYS = 1, IN = 2, HIDDEN = 4, TINY = 8;
const m4 = new THREE.Matrix4(), v3 = new THREE.Vector3();

// a pass's list, made here in place of three's own walk through the scene
class Order extends THREE.StandardDrawingPipeline {
  constructor(see) { super(); this.see = see; }
  project(object, camera, order, list, clip) { if (object !== this.see.scene || !this.see.hand(camera, list, clip, this._projScreenMatrix.elements)) super.project(object, camera, order, list, clip); }
}

export function createSeeing(E, o = {}) {
  const { renderer, scene, camera, casters, sky, mats } = E.three, tech = E.tech;
  const V = { scene, camera, renderer, tech, on: false, slots: [], now: [], B: new Float64Array(SIGHT * 256), inv: new Float64Array(16), zero: renderer.coordinateSystem === THREE.WebGPUCoordinateSystem, epoch: 0, pass: null, frozen: null, freed: 0, get csm() { return sky.csm?.camera ? sky.csm : null; }, tick: 0,
    stats: { known: 0, inView: 0, hidden: 0, small: 0, drawn: 0, draws: 0, tris: 0, page: 0, card: null, shadows: 0, kept: 0, solids: 0 }, count: { known: 0, inView: 0, hidden: 0, small: 0 } };
  const slots = V.slots, spare = [], lights = [], changes = [], shrunk = [], cuts = [], queue = [];
  let flag = new Uint8Array(256), before = new Float64Array(256 * 16), planes = new Float64Array(24), wider = new Float64Array(24), vp = new Float64Array(16), grass = null, dt = 0, eye = [0, 0, 0], ahead = [0, 0, -1], perPixel = 1000, was = false;
  const shade = V.shade = createShade(V), solids = V.solids = createSolids(E); renderer.drawingPipeline = new Order(V);

  // ------------------------------------------------------------------ the things that are drawn, each with a number
  const grow = (n) => { const b = new Float64Array(SIGHT * n), f = new Uint8Array(n), m = new Float64Array(n * 16); b.set(V.B); f.set(flag); m.set(before); V.B = b; flag = f; before = m; };
  // how far the wind carries the leaves of this geometry, in the measure of render/materials.js: 0 for what does not sway
  const swayOf = (g) => { if (g.userData.sway === undefined) { const a = g.attributes.aux?.array; let m = 0; if (a) for (let i = 0; i < a.length; i++) if (a[i] > m) m = a[i]; g.userData.sway = m; } return g.userData.sway; };
  const trisOf = (g) => Math.min(g.drawRange.count, g.index ? g.index.count : g.attributes.position?.count || 0) / 3 * (g.isInstancedBufferGeometry ? (g.instanceCount === Infinity ? 1 : g.instanceCount) : 1);
  function meet(q) {
    const i = spare.length ? spare.pop() : slots.length; if (i >= flag.length) grow(flag.length * 2);
    slots[i] = { i, o: q, geo: null, moves: !!q.isSkinnedMesh, odo: 0, rest: REST, busy: 0, less: null, seen: 0, casts: false, sways: 0, keep: false, order: 0, cut: null, whole: false, again: 0, mask: 0, kin: null, page: null, turn: 0, mid: [0, 0, 0], at: null, lo: null, hi: null, tris: 0, always: false, stale: false, new: true }; q.sight = i; return slots[i];
  }
  // something that throws a shadow and stood still has come, gone or moved: whoever keeps a map of still things is told where
  const changed = (t) => { const p = t.i * SIGHT, B = V.B; V.touch(B[p], B[p + 1], B[p + 2], B[p + 6]); };
  const since = (K, near) => { if (!changes.length || changes[0].at > K.epoch + 1) return true; for (const c of changes) if (c.at > K.epoch && near(c)) return true; return false; };
  V.changedIn = (K) => since(K, (c) => shade.inBox(K, c.x, c.y, c.z, c.r)); V.changedNear = (K, p, far) => since(K, (c) => Math.hypot(c.x - p[0], c.y - p[1], c.z - p[2]) < far + c.r);

  V.touch = (x, y, z, r) => { V.epoch++; changes.push({ at: V.epoch, x, y, z, r }); if (changes.length > 64) changes.shift(); };      // (the same, said by whoever lays things together: render/crowd.js)

  // What a thing's box is made from. Its geometry's own, as a rule; for a geometry that is drawn in many places at once, the ball its maker
  // gave it (its corners say nothing about where it stands); for somebody who bends, their joints (below). What gives no hint is everywhere
  const EVERY = 1e5, stamp = (g) => { const p = g.attributes.position, d = g.drawRange; return (p ? (p.isInterleavedBufferAttribute ? p.data.version : p.version) : 0) + (g.index ? g.index.version * 7919 + g.index.count * 13 : 0) + d.start * 3 + (d.count === Infinity ? 0 : d.count * 5); };      // (stamp: another number when its corners, its list or the part of it that is drawn were changed where they are)
  function measure(t) {
    const q = t.o, g = q.geometry, corners = g.attributes.position?.count || 0; let more = 0; t.geo = g; t.ver = stamp(g); t.always = q.frustumCulled === false; t.tris = trisOf(g); t.room = q.isSkinnedMesh && q.bindMode === 'attached' && g.attributes.skinIndex ? roomOf(q) : null;
    let b = null, s = null; if (t.room) t.always = false; else if (q.isInstancedMesh) { if (!t.always) { q.computeBoundingBox(); q.computeBoundingSphere(); b = q.boundingBox; s = q.boundingSphere; } } else if (g.isInstancedBufferGeometry) { s = t.always && !(g.boundingSphere?.radius < EVERY) ? null : g.boundingSphere; if (s && g.boundingBox) { b = g.boundingBox; more = Math.max(0, s.radius - Math.hypot(b.max.x - b.min.x, b.max.y - b.min.y, b.max.z - b.min.z) / 2); } } else { const again = t.new === false; if (!g.boundingBox || (again && corners < 4000)) g.computeBoundingBox(); if (!g.boundingSphere) g.computeBoundingSphere(); b = again && corners >= 4000 ? null : g.boundingBox; s = g.boundingSphere; }      // (a large one that is written anew: the ball its maker keeps, for its box may be old)
   
    if (b && !b.isEmpty()) { t.lo = [b.min.x - more, b.min.y - more, b.min.z - more]; t.hi = [b.max.x + more, b.max.y + more, b.max.z + more]; } else if (s) { const c = s.center, r = s.radius; t.lo = [c.x - r, c.y - r, c.z - r]; t.hi = [c.x + r, c.y + r, c.z + r]; } else { t.lo = [-EVERY, -EVERY, -EVERY]; t.hi = [EVERY, EVERY, EVERY]; if (!t.room) t.always = true; }
    const c = (g.boundingSphere || s)?.center; t.at = c ? [c.x, c.y, c.z] : [0, 0, 0]; t.ball = s && Math.abs(s.center.x * 2 - t.lo[0] - t.hi[0]) + Math.abs(s.center.y * 2 - t.lo[1] - t.hi[1]) + Math.abs(s.center.z * 2 - t.lo[2] - t.hi[2]) < 1e-3 * s.radius ? s.radius : 0;      // (a ball about the same middle is often less than the one round the box)
    t.sways = q.material === mats.kit || q.material === mats.leaf ? swayOf(g) : q.material?.name === 'leaves' ? 0.35 : 0;
  }
  // Somebody's room: for each joint, how far from it, in its own measure, the furthest corner lies that it pulls at. A corner goes to where its
  // joints would take it, weighed one against another: so it is always inside the box round those balls, however they stand
  const rooms = new WeakMap();
  function roomOf(q) {
    const g = q.geometry; let R = rooms.get(g); if (R) return R; const { boneInverses: I, bones } = q.skeleton, p = g.attributes.position, j = g.attributes.skinIndex, w = g.attributes.skinWeight; R = new Float32Array(bones.length);
    for (let i = 0; i < p.count; i++) { v3.fromBufferAttribute(p, i).applyMatrix4(q.bindMatrix); for (let k = 0; k < 4; k++) { if (!(w.getComponent(i, k) > 0)) continue; const b = j.getComponent(i, k), e = I[b]?.elements; if (!e) continue; const x = e[0] * v3.x + e[4] * v3.y + e[8] * v3.z + e[12], y = e[1] * v3.x + e[5] * v3.y + e[9] * v3.z + e[13], z = e[2] * v3.x + e[6] * v3.y + e[10] * v3.z + e[14], d = x * x + y * y + z * z; if (d > R[b]) R[b] = d; } }
    for (let k = 0; k < R.length; k++) R[k] = R[k] ? Math.sqrt(R[k]) + 0.02 : 0; rooms.set(g, R); return R;      // (and two centimetres for a face that moves)
  }
  function stand(t, i) {      // the box round somebody as they stand now
    const b = t.o.skeleton.bones, R = t.room, B = V.B, p = i * SIGHT; let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity;
    for (let k = 0; k < R.length; k++) { if (!R[k]) continue; const e = b[k].matrixWorld.elements, r = R[k] * wide(e), x = e[12], y = e[13], z = e[14]; if (x - r < x0) x0 = x - r; if (x + r > x1) x1 = x + r; if (y - r < y0) y0 = y - r; if (y + r > y1) y1 = y + r; if (z - r < z0) z0 = z - r; if (z + r > z1) z1 = z + r; }
    if (x1 < x0) return; B[p] = (x0 + x1) / 2; B[p + 1] = (y0 + y1) / 2; B[p + 2] = (z0 + z1) / 2; B[p + 3] = (x1 - x0) / 2; B[p + 4] = (y1 - y0) / 2; B[p + 5] = (z1 - z0) / 2; B[p + 6] = Math.hypot(B[p + 3], B[p + 4], B[p + 5]);
  }
  // does somebody reach into the side of a lantern's map that looks along axis a, with sign s? Joint by joint: the box round them reaches much further
  V.reaches = (t, p, a, s) => { const b = t.o.skeleton.bones, R = t.room, u = (a + 1) % 3, w = (a + 2) % 3; for (let k = 0; k < R.length; k++) { if (!R[k]) continue; const e = b[k].matrixWorld.elements, r = R[k] * wide(e), d = s * (e[12 + a] - p[a]) + r * Math.SQRT2; if (d > 0 && Math.abs(e[12 + u] - p[u]) < d && Math.abs(e[12 + w] - p[w]) < d) return true; } return false; };
  // how far the furthest of somebody's joints went since the last frame (a skeleton shared by several meshes is asked once)
  function stride(sk) {
    if (sk.seenAt === V.tick) return sk.went; sk.seenAt = V.tick; const n = sk.bones.length, P = sk.was || (sk.was = new Float32Array(n * 3)); let far = 0;
    for (let k = 0; k < n; k++) { const e = sk.bones[k].matrixWorld.elements, a = e[12] - P[k * 3], b = e[13] - P[k * 3 + 1], c = e[14] - P[k * 3 + 2], d = a * a + b * b + c * c; if (d > far) far = d; P[k * 3] = e[12]; P[k * 3 + 1] = e[13]; P[k * 3 + 2] = e[14]; }
    return (sk.went = Math.sqrt(far) * 1.5);      // (a hand or a head turns about its joint: a little more than the joint itself went)
  }
  const wide = (e) => Math.sqrt(Math.max(e[0] * e[0] + e[1] * e[1] + e[2] * e[2], e[4] * e[4] + e[5] * e[5] + e[6] * e[6], e[8] * e[8] + e[9] * e[9] + e[10] * e[10]));
  // Many things as one (render/crowd.js). A page of what stands still knows its own box, and where in it something came or went is said by whoever lays it
  // (V.touch): so no map of shadows is drawn again for the rest of it. If the wind stirs what lies in it, it is one that moves
  const leaves = (t, by) => { if (by && blow && !E.paused) t.odo += by * 0.2 * blow * dt; return by > 0 && blow > 0; };
  function takePage(q, order) {
    let t = q.sight === undefined ? null : slots[q.sight]; if (!t || t.o !== q) { t = meet(q); t.page = q.userData.page; } const P = t.page, moves = leaves(t, P.stirs); t.mask = q.layers.mask; t.casts = q.castShadow; t.order = order; t.seen = V.tick; V.now.push(t.i);
    if (t.new || t.turn !== P.turn) { const g = t.geo = q.geometry, b = g.boundingBox, s = g.boundingSphere, B = V.B, o = t.i * SIGHT; t.turn = P.turn; B[o] = t.mid[0] = s.center.x; B[o + 1] = t.mid[1] = s.center.y; B[o + 2] = t.mid[2] = s.center.z; B[o + 3] = (b.max.x - b.min.x) / 2; B[o + 4] = (b.max.y - b.min.y) / 2; B[o + 5] = (b.max.z - b.min.z) / 2; B[o + 6] = s.radius; t.tris = g.drawRange.count / 3; if (moves) t.odo += 1e3; }
    if (moves !== t.moves && !t.new && t.casts) changed(t); t.moves = moves; t.new = false;
  }
  // A thing that is drawn in lists with its kin is asked as if it stood by itself: is it in view, hidden, too small, and into which maps does it throw its
  // shadow. (Its shadow is in a list only while it moves, or because it never lies in a page: so it is always one that is drawn over the kept map)
  function takeKin(k) {
    let t = k.slot; if (!t || slots[t.i] !== t) { t = k.slot = meet(k); t.kin = k; t.moves = true; } const B = V.B, o = t.i * SIGHT, b = k.box, out = k.stirs * 0.2 * blow; for (let c = 0; c < 7; c++) B[o + c] = c > 2 ? b[c] + out : b[c];
    t.odo += k.went; k.went = 0; leaves(t, k.stirs); t.mid[0] = b[0]; t.mid[1] = b[1]; t.mid[2] = b[2]; t.mask = k.loose ? 1 : 0; t.casts = k.casts; t.keep = !!k.e.node.userData?.keep; t.tris = k.tris; t.seen = V.tick; t.new = false; k.gWas = k.g; k.g = 1; V.now.push(t.i);
  }
  function take(q, order, keep) {
    if (q.userData.page) return takePage(q, order); let t = q.sight === undefined ? null : slots[q.sight]; if (!t || t.o !== q) t = meet(q); const i = t.i, e = q.matrixWorld.elements, m = i * 16; let went = 0; t.mask = q.layers.mask;
    if (t.cut && t.cut.stamp !== stamp(t.cut.from)) { unCut(t, false); t.whole = true; t.again = V.tick + 900; } else if (t.whole && t.again && V.tick > t.again) { t.whole = false; t.again = 0; }      // (whoever made it is still at work on it: pieces cut from an old list would show what is no longer there)
    if (t.geo !== q.geometry) { if (t.cut && q.geometry !== t.cut.view.geometry) unCut(t, false); if (!t.cut || q.geometry !== t.cut.view.geometry) { if (!t.new && t.casts && !t.moves) changed(t); measure(t); t.stale = true; } }
    else if (!t.cut && t.ver !== stamp(t.geo)) { if (t.casts && !t.moves) changed(t); measure(t); t.stale = true; t.rest = 0; went += V.B[i * SIGHT + 6]; }      // (its corners were written anew where they are: a cloak in the wind)
    if (q.isInstancedMesh && (t.many !== q.count || t.list !== q.instanceMatrix.version)) { const first = t.list === undefined; t.many = q.count; t.list = q.instanceMatrix.version; if (!first) { if (t.casts && !t.moves) changed(t); measure(t); t.stale = true; t.rest = 0; went += 1e3; } }      // (a list of many: another list is another thing)
    if (t.stale || e[12] !== before[m + 12] || e[13] !== before[m + 13] || e[14] !== before[m + 14] || e[0] !== before[m] || e[1] !== before[m + 1] || e[2] !== before[m + 2] || e[4] !== before[m + 4] || e[5] !== before[m + 5] || e[6] !== before[m + 6] || e[8] !== before[m + 8] || e[9] !== before[m + 9] || e[10] !== before[m + 10]) {
      const r = V.B[i * SIGHT + 6]; if (!t.new) { went += Math.hypot(e[12] - before[m + 12], e[13] - before[m + 13], e[14] - before[m + 14]) + r * Math.hypot(e[0] - before[m], e[1] - before[m + 1], e[2] - before[m + 2], e[4] - before[m + 4], e[5] - before[m + 5], e[6] - before[m + 6], e[8] - before[m + 8], e[9] - before[m + 9], e[10] - before[m + 10]); if (!t.moves && t.casts) changed(t); }
      for (let k = 0; k < 16; k++) before[m + k] = e[k]; boxOf(e, t.lo, t.hi, V.B, i, t.sways * 0.2 * blow); if (t.ball) { const p = i * SIGHT + 6; V.B[p] = Math.min(V.B[p], t.ball * wide(e) + t.sways * 0.2 * blow); } const a = t.at; t.mid[0] = e[0] * a[0] + e[4] * a[1] + e[8] * a[2] + e[12]; t.mid[1] = e[1] * a[0] + e[5] * a[1] + e[9] * a[2] + e[13]; t.mid[2] = e[2] * a[0] + e[6] * a[1] + e[10] * a[2] + e[14];
      if (t.cut) boxes(t); if (!t.new && !t.stale) t.rest = 0; t.stale = false;
    }
    if (q.userData.turn !== undefined) { t.rest = 0; if (q.userData.turn !== t.turn) { t.turn = q.userData.turn; went += 1e3; } }      // (one that is never still, and says itself when it is another: the pictures of far trees, render/grove.js)
    if (q.isSkinnedMesh) { went += stride(q.skeleton); t.rest = 0; if (t.room) stand(t, i); }
    if (t.sways && blow && !E.paused) { went += t.sways * 0.2 * blow * dt; t.rest = 0; }      // (what the wind stirs moves by no more than this in a frame)
    t.odo += went; const casts = q.castShadow === true, moves = t.rest < REST; if (!t.new && (casts !== t.casts || (moves !== t.moves && casts))) changed(t); else if (t.new && casts && !moves) changed(t);
    t.casts = casts; t.moves = moves; t.busy = moves ? t.busy + 1 : 0; if (t.rest < REST) t.rest++; t.keep = keep; t.order = order; t.seen = V.tick; t.new = false; V.now.push(i);
  }
  function walk(q, order, keep) {
    if (q.visible === false) return; if (q.isMesh || q.isLine || q.isPoints || q.isSprite) take(q, order, keep); else if (q.isLight) lights.push(q); else if (q.isGroup) { order = q.renderOrder; if (q.userData.keep) keep = true; }
    const c = q.children; for (let k = 0, n = c.length; k < n; k++) walk(c[k], order, keep);
  }
  // What is no longer drawn gives its number back, and with it everything the number held on to: the mesh, its corners, its pictures.
  // A thing that has been taken out of the scene does so in the same frame: a whole world goes at once when another comes, and on a phone
  // the two together are more than there is room for. A thing that is still in the scene but hidden keeps its number for ninety frames,
  // in case it comes back (sweep).
  const release = (t) => { if (t.cut) unCut(t, false); dropLess(t); if (t.o.sight === t.i) t.o.sight = undefined; slots[t.i] = null; spare.push(t.i); V.freed++; };
  const inScene = (o) => { while (o.parent) o = o.parent; return o === scene; };      // (somebody drawn in lists with its kin has no parent: it is in the scene while its kin are asked, takeKin)
  function sweep() { for (const t of slots) if (t && V.tick - t.seen > 90) release(t); }
  // (one that was there in the last frame and is not in this: its shadow must go at once, whatever becomes of its number)
  function gone() { for (const t of slots) { if (!t || t.seen === V.tick) continue; if (t.seen === V.tick - 1 && t.casts && !t.moves && !t.page) { changed(t); t.new = true; } if (!inScene(t.o)) release(t); } }

  // ------------------------------------------------------------------ big things in pieces
  function boxes(t) { const { C, W } = t.cut, e = t.o.matrixWorld.elements, lo = [0, 0, 0], hi = [0, 0, 0]; for (let p = 0; p < C.n; p++) { for (let c = 0; c < 3; c++) { lo[c] = C.B[p * 6 + c] - C.B[p * 6 + 3 + c]; hi[c] = C.B[p * 6 + c] + C.B[p * 6 + 3 + c]; } boxOf(e, lo, hi, W, p, t.sways * 0.2 * Math.max(1, blow)); } }
  const worth = (t) => t.o.isMesh && !t.page && !t.o.userData.whole && !t.o.isSkinnedMesh && !t.o.isInstancedMesh && !t.o.isBatchedMesh && !t.cut && !t.whole && t.tris >= LEAST && V.B[t.i * SIGHT + 6] > (t.tris > 12000 ? 6 : 14) && !(t.moves && !t.sways) && !Array.isArray(t.o.material) && !t.o.material.wireframe;
  function doCut(t) {
    const C = cut(t.o.geometry, { most: t.casts || t.sways ? 100 : 140, finest: (V.B[t.i * SIGHT + 6] > 14 ? 6 : 2.5) / wide(t.o.matrixWorld.elements) }); if (!C) { t.whole = true; return; }
    const view = C.list(); t.cut = { C, view, W: new Float64Array(C.n * SIGHT), mask: new Uint8Array(C.n), near: new Uint8Array(C.n), shades: new Map(), from: t.o.geometry, stamp: stamp(t.o.geometry) }; cuts.push(t); boxes(t); t.o.geometry = view.geometry; t.geo = view.geometry; view.want(t.cut.mask.fill(1));
    view.geometry.addEventListener('dispose', t.cut.end = () => { if (t.cut) unCut(t, true); });      // (its owner has let it go)
  }
  function unCut(t, ended) {
    const K = t.cut; t.cut = null; K.view.geometry.removeEventListener('dispose', K.end); cuts.splice(cuts.indexOf(t), 1); if (!ended && t.o.geometry === K.view.geometry) { t.o.geometry = K.from; t.geo = K.from; }
    for (const s of K.shades.values()) s.mesh.dispatchEvent({ type: 'dispose' }); K.C.dispose(); if (ended) K.from.dispose();
  }
  // the pieces of a thing that go into one map of shadows (or one side of a lantern's), as a mesh of their own (three keeps one list for each mesh and target)
  const lightPlanes = new Float64Array(24);
  const twin = (t, geometry) => { const q = t.o, m = q.isSkinnedMesh ? new THREE.SkinnedMesh(geometry, q.material) : new THREE.Mesh(geometry, q.material); m.castShadow = true; m.receiveShadow = q.receiveShadow; m.matrixAutoUpdate = false; m.matrixWorld = q.matrixWorld; m.layers = q.layers; m.name = q.name; m.userData = q.userData; if (q.morphTargetInfluences) { m.morphTargetInfluences = q.morphTargetInfluences; m.morphTargetDictionary = q.morphTargetDictionary; } if (q.isSkinnedMesh) { m.skeleton = q.skeleton; m.bindMode = q.bindMode; m.bindMatrix = q.bindMatrix; m.bindMatrixInverse = q.bindMatrixInverse; } return m; };
  function shadeOf(t, K, still, side) {
    const plain = !K.cube && K.todo === 'plain', Q = t.cut, key = K.cube ? K.sides[side] : K; let s = Q.shades.get(key); if (!s) { const L = Q.C.list(); Q.shades.set(key, s = { list: L, mesh: twin(t, L.geometry), mask: new Uint8Array(Q.C.n) }); }
    const W = Q.W, m = s.mask; for (let p = 0; p < Q.C.n; p++) { const o = p * SIGHT; m[p] = plain ? (inPlanes(lightPlanes, W, p) ? 1 : 0) : K.cube ? Math.hypot(W[o] - K.at[0], W[o + 1] - K.at[1], W[o + 2] - K.at[2]) < K.far + W[o + 6] && shade.into(K, side, W, o) : shade.inBox(K, W[o], W[o + 1], W[o + 2], W[o + 6]) && (still || throwsInto(K.R, K.L, W, p)); }
    s.mesh.material = t.o.material; return s.list.want(m) > 0 ? s.mesh : null;
  }
  // Somebody, or a thing on the move, is drawn into its maps again and again: from no more triangles than a map with pixels `texel` metres wide
  // could show (render/coarse.js). Made once for all that share a geometry, one in a frame; until then the thing itself is drawn
  const FEW = 2500, lesser = new WeakMap(); let making = -1;
  function lessOf(t, texel) {
    const q = t.o; if (t.tris < FEW || !(t.room || t.busy > 90) || q.isInstancedMesh || q.geometry.isInstancedBufferGeometry || Array.isArray(q.material)) return q; const level = Math.floor(Math.log2(texel * 0.7)); if (level < -8) return q;
    const g = q.geometry; if (!t.less || t.less.from !== g) { dropLess(t); let e = q.matrixWorld.elements; if (t.room) { const b = q.skeleton; m4.multiplyMatrices(b.bones[0].matrixWorld, b.boneInverses[0]).multiply(q.bindMatrix); e = m4.elements; } t.less = { from: g, size: wide(e) || 1, at: new Map() }; }
    const L = t.less, at = Math.min(level, -3); let m = L.at.get(at); if (m === undefined) {
      const k = Math.round(Math.log2(2 ** at / L.size) * 4) / 4; let all = lesser.get(g); if (!all) lesser.set(g, all = new Map()); let c = all.get(k); if (c === undefined) { if (making === V.tick) return q; making = V.tick; c = coarse(g, 2 ** k, !!t.room); all.set(k, c); }
      if (c) { m = twin(t, c.geometry); c.used = (c.used || 0) + 1; m.less = c; } else m = null; L.at.set(at, m); }
    if (!m) return q; m.material = q.material; return m;
  }
  function dropLess(t) { const L = t.less; t.less = null; if (L) for (const m of L.at.values()) if (m) { m.dispatchEvent({ type: 'dispose' }); if (--m.less.used <= 0) { const all = lesser.get(L.from); if (all) for (const [k, c] of all) if (c === m.less) all.delete(k); m.less.geometry.dispose(); } } }
  V.meadow = (mesh, inst, buffer) => { grass = mesh ? { mesh, buffer, into: inst, G: sow(inst.slice(), 9, mesh.count, { cell: 12 }), share: null, near: null, whole: true } : null; if (grass) { grass.share = new Float32Array(grass.G.n); grass.near = new Float32Array(grass.G.n); } };

  // ------------------------------------------------------------------ hidden behind something
  let hider = o.plain ? createHider() : null, asked = null, answer = new Uint8Array(1024), ask = new Float64Array(6 * 1024), who = [], solid = new Float64Array(12 * 256), eyes = new Float64Array(16), idle = 0, saves = 0, paid = 0; V.hide = { rests: false, solids: 0, asked: 0, ms: 0, fast: false, get picture() { return hider; } };
  const shape = () => { const a = camera.aspect || 1.78, w = Math.max(64, Math.min(256, Math.round(Math.sqrt(20736 * a) / 8) * 8)); return [w, Math.max(48, Math.min(256, Math.round(w / a / 4) * 4))]; };
  function ready() {
    const [w, h] = shape(); if (hider && hider.width === w && hider.height === h) return hider; if (asked === w + 'x' + h) return null; asked = w + 'x' + h;
    fastHider(w, h).then((H) => { hider = o.plain || !H ? createHider({ width: w, height: h }) : H; V.hide.fast = hider.fast; }); return null;
  }
  const question = (B, k, t, p) => { const n = who.length / 2; if (n >= answer.length) { const a = new Uint8Array(answer.length * 2), q = new Float64Array(ask.length * 2); q.set(ask); answer = a; ask = q; } for (let c = 0; c < 6; c++) ask[n * 6 + c] = B[k + c]; who.push(t, p); };

  // ------------------------------------------------------------------ every frame
  let blow = 1, view = camera, calm = 0; const CALM = 10;      // (once the camera has stood still for ten frames, the lists of pieces are made once more with nothing in them but what is seen)
  const sameView = (c) => { if (c === camera) return true; if (!c.isPerspectiveCamera) return false; const a = c.matrixWorld.elements, b = camera.matrixWorld.elements; for (let k = 0; k < 16; k++) if (Math.abs(a[k] - b[k]) > 1e-6) return false; return Math.abs(c.fov - camera.fov) < 1e-3; };
  V.begin = (step = 0) => {
    const began = performance.now(); note(); dt = step; V.tick++; blow = tech.on('wind') ? E.look.sway ?? 1 : 0; const culls = tech.on('culling'), hides = tech.on('occlusion') && !(E.view === 'wireframe'), far = tech.on('distance'); const crowd = E.crowd, kin = crowd?.stats.on ? crowd.members : null; V.on = culls || hides || far || tech.on('thrift') || !!crowd?.stats.on;
    for (const t of shrunk) { const e = t.o.matrixWorld.elements, m = t.i * 16; if (slots[t.i] === t) for (let k = 0; k < 16; k++) e[k] = before[m + k]; } shrunk.length = 0;
    if (!V.on) { if (was) { while (cuts.length) unCut(cuts[0], false); if (grass) { meadow(false); sowNow(); } was = false; shade.forget(); } scene.matrixWorldAutoUpdate = true; for (const l of casters) l.updateMatrixWorld?.(); look(); shade.plan(casters); return; } was = true;
    scene.matrixWorldAutoUpdate = false; scene.updateMatrixWorld(); V.now.length = lights.length = 0; walk(scene, 0, false); if (kin) for (const k of kin) takeKin(k); gone(); if (V.tick % 60 === 0) sweep();
    look(); if (!culls && cuts.length) while (cuts.length) unCut(cuts[0], false);
    // in view?
    const B = V.B, N = V.count; N.known = N.inView = N.hidden = N.small = 0; const small = (SMALL[E.tier] ?? 2.5), reach = far ? E.look.reach || 0 : 0, px = perPixel;
    for (const i of V.now) {
      const t = slots[i]; let f = 0; if (t.mask & 9) { N.known++;      // (layers 0 and 3: what the picture's cameras look at. The rest is there for shadows alone)
        if (t.always || (!culls && !t.kin && t.o.frustumCulled === false)) f = ALWAYS | IN; else if (culls ? inPlanes(planes, B, i) : bySphere(t, i)) f = IN;
        if (f === IN && far && !t.keep && !t.cut && !t.o.isSkinnedMesh) f = t.page ? beyond(i, reach, f) : size(t, i, small, reach, px, f); if (f & IN) N.inView++; }
      flag[i] = f; if (culls && worth(t) && !queue.includes(t)) queue.push(t);
    }
    if (culls) for (const t of cuts) { const { C, W, mask, near } = t.cut, on = flag[t.i] & IN; for (let p = 0; p < C.n; p++) { near[p] = on && inPlanes(wider, W, p) ? 1 : 0; mask[p] = near[p] && inPlanes(planes, W, p) ? 1 : 0; } }
    if (grass) meadow(culls);
    if (hides) behind(); else V.hide.solids = 0;
    for (const t of cuts) if (t.cut.view.want(t.cut.mask, calm === CALM ? null : t.cut.near) === 0) flag[t.i] &= ~IN;
    if (grass) sowNow();
    if (kin) { who.length = 0; for (const k of kin) if (flag[k.slot.i] & IN) who.push(k); crowd.fill(null, who); who.length = 0; }
    shade.plan(casters);
    if (queue.length) { queue.sort((a, b) => a.tris - b.tris); const t = queue.pop(); if (slots[t.i] === t && worth(t)) doCut(t); }      // (one a frame, the biggest first: cutting takes a few milliseconds)
    V.ms = performance.now() - began;
  };
  const bySphere = (t, i) => { const p = i * SIGHT, B = V.B; for (let k = 0; k < 24; k += 4) if (planes[k] * B[p] + planes[k + 1] * B[p + 1] + planes[k + 2] * B[p + 2] + planes[k + 3] < -B[p + 6]) return false; return true; };

  // from where it is seen: the camera, or where it was when the view was frozen
  function look() {
    const c = V.frozen || camera; view = c; const e = c.matrixWorld.elements, p = c.projectionMatrix.elements; m4.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse); calm++; for (let k = 0; k < 16; k++) { if (Math.abs(vp[k] - m4.elements[k]) > 1e-5) calm = 0; vp[k] = m4.elements[k]; } invert(vp, V.inv);
    // (a hair wider than it is: the picture is shaken by less than a pixel from frame to frame where it is smoothed over time)
    const w = [...vp]; for (let k = 0; k < 4; k++) { w[k * 4] *= 0.997; w[k * 4 + 1] *= 0.997; } planesOf(w, V.zero, planes); for (let k = 0; k < 4; k++) { w[k * 4] *= 0.87; w[k * 4 + 1] *= 0.87; } planesOf(w, V.zero, wider); eye = [e[12], e[13], e[14]]; ahead = [-e[8], -e[9], -e[10]]; perPixel = p[5] * renderer.domElement.height / 2;
  }
  const beyond = (i, reach, f) => { const B = V.B, q = i * SIGHT; if (!reach || Math.hypot(B[q] - eye[0], B[q + 1] - eye[1], B[q + 2] - eye[2]) - B[q + 6] < reach) return f; V.count.small++; return TINY; };      // (a page goes when all of it is further off than things are drawn)
  // how many pixels it is across; and what is nearly too small is drawn smaller still, about its foot, until it is gone
  function size(t, i, small, reach, px, f) {
    const B = V.B, q = i * SIGHT, r = B[q + 6], d = Math.max(0.01, Math.hypot(B[q] - eye[0], B[q + 1] - eye[1], B[q + 2] - eye[2])); let k = 2 * r * px / d / small; if (reach) k = Math.min(k, 1 + (reach - (d - r)) / (reach * 0.08)); if (k >= 1.3) return f; if (k <= 1) { V.count.small++; return TINY; }
    const s = (k - 1) / 0.3, g = s * s * (3 - 2 * s); if (t.kin) { t.kin.g = g; return f; } const e = t.o.matrixWorld.elements, m = i * 16, x = B[q], y = B[q + 1] - B[q + 4], z = B[q + 2]; for (let c = 0; c < 12; c++) if ((c & 3) !== 3) e[c] = before[m + c] * g; e[12] = x + (before[m + 12] - x) * g; e[13] = y + (before[m + 13] - y) * g; e[14] = z + (before[m + 14] - z) * g; shrunk.push(t); return f;
  }
  function behind() {
    const H = ready(), h = V.hide; h.asked = 0; if (!H) return; if (idle > 0 && --idle > 0) { h.rests = true; solids.tend(); return; } const t0 = performance.now(); h.rests = false; const c = view, B = V.B;
    if (solid.length < 12) return; solids.tend(); const n = h.solids = solids.look(planes, eye, perPixel, (k) => { if (solid.length < k * 12) { const s = new Float64Array(solid.length * 2); s.set(solid); solid = s; } return solid; }, ahead, Math.min(3, 2 * Math.atan(1 / c.projectionMatrix.elements[0]) + 0.5 + Math.abs(ahead[1]))); if (!n) { idle = 30; return; }
    H.look(eyeOf(c.matrixWorld.elements, c.projectionMatrix.elements, H.width, H.height, c.near, eyes)); H.put(solid, n); who.length = 0; let tris = 0;
    for (const i of V.now) { const t = slots[i]; if (flag[i] !== IN) continue; if (t.cut) { const { C, W, mask } = t.cut; for (let p = 0; p < C.n; p++) if (mask[p]) question(W, p * SIGHT, t, p); } else question(B, i * SIGHT, t, -1); }
    if (grass) for (let p = 0; p < grass.G.n; p++) if (grass.share[p] > 0) question(grass.G.B, p * 6, null, p);
    const m = h.asked = who.length / 2; if (H.ask(ask, m, 6, answer)) for (let k = 0; k < m; k++) { if (!answer[k]) continue; const t = who[k * 2], p = who[k * 2 + 1]; if (!t) { tris += (grass.G.start[p + 1] - grass.G.start[p]) * grass.share[p] * 18; grass.share[p] = grass.near[p] = 0; } else if (p >= 0) { t.cut.mask[p] = t.cut.near[p] = 0; tris += t.cut.C.count[p]; } else { flag[t.i] = HIDDEN; V.count.hidden++; tris += t.tris + 400; } }      // (a thing handed over costs the page about what 400 triangles cost)
    who.length = 0; h.ms += (performance.now() - t0 - h.ms) * 0.1;
    // Under a high camera there is little to hide. What it finds is counted; when a second of asking has not been worth it, it rests a while
    saves += (tris - saves) * 0.05; if (++paid > 60 && saves < 2500) { idle = 45; paid = 40; }
  }
  // grass by squares: those in view, thinned a little far off, where blades are a pixel wide
  function meadow(on) {
    const g = grass, { G, share, near } = g; g.whole = !on; if (!on) { share.fill(1); near.fill(1); return; } const far = tech.on('distance'), [d0, d1, less] = THIN[E.tier] || THIN.high;
    for (let p = 0; p < G.n; p++) { for (let k = 0; k < 6; k++) row[k] = G.B[p * 6 + k]; row[6] = Math.hypot(row[3], row[4], row[5]); if (!inPlanes(wider, row, 0)) { share[p] = near[p] = 0; continue; } const d = Math.hypot(row[0] - eye[0], row[1] - eye[1], row[2] - eye[2]) - row[6], k = far && d > d0 ? Math.round((1 - less * Math.min(1, (d - d0) / (d1 - d0))) * 16) / 16 : 1; near[p] = k; share[p] = inPlanes(planes, row, 0) ? k : 0; }
  }
  const row = new Float64Array(SIGHT);
  function sowNow() { const g = grass, n = g.G.pack(g.share, g.into, g.whole || calm === CALM ? null : g.near); if (n < 0) return; g.mesh.geometry.instanceCount = n; g.buffer.clearUpdateRanges(); if (n) { g.buffer.addUpdateRange(0, n * 9); g.buffer.needsUpdate = true; } }

  // ------------------------------------------------------------------ handing over: called for every pass, by three
  function push(list, t, q, clip, m) {
    const mat = q.material, a = t.mid, z = m[2] * a[0] + m[6] * a[1] + m[10] * a[2] + m[14];
    if (Array.isArray(mat)) { for (const g of q.geometry.groups) { const k = mat[g.materialIndex]; if (k?.visible) list.push(q, q.geometry, k, t.order, z, g, clip); } } else if (mat.visible) list.push(q, q.geometry, mat, t.order, z, null, clip);
  }
  const OTHER = { eye: true }, hold = (key, list, clip, m) => E.crowd.hand(key, (q, x, y, z) => list.push(q, q.geometry, q.material, 0, m[2] * x + m[6] * y + m[10] * z + m[14], null, clip));      // (the lists of one pass)
  // The eye below the water (render/mirror.js) is handed what stands above the water within its own six planes, whether the camera sees it
  // or not: each thing by its box, what is in pieces by its pieces, and what is drawn in lists in lists of its own. Not what is too small
  // for the picture itself, not grass, and nothing that a mirror is not for (the water, the sky, what is seen through).
  const MIRRORED = { eye: true }, glassPlanes = new Float64Array(24); V.mirror = null;
  function glassOf(t) {
    const Q = t.cut; let s = Q.shades.get(MIRRORED); if (!s) { const L = Q.C.list(); Q.shades.set(MIRRORED, s = { list: L, mesh: twin(t, L.geometry), mask: new Uint8Array(Q.C.n) }); s.mesh.castShadow = false; }
    const W = Q.W, k = s.mask; for (let p = 0; p < Q.C.n; p++) k[p] = inPlanes(glassPlanes, W, p) ? 1 : 0; s.mesh.material = t.o.material; return s.list.want(k) > 0 ? s.mesh : null;
  }
  function mirrored(G, list, clip, m, mask) {
    for (const l of lights) if (l.layers.mask & mask) list.pushLight(l); planesOf(m, V.zero, glassPlanes); who.length = 0; const B = V.B; let n = 0;
    for (const i of V.now) { const t = slots[i]; if (!(t.mask & mask) || flag[i] & TINY || (!t.always && !inPlanes(glassPlanes, B, i))) continue; if (t.kin) { who.push(t.kin); continue; } if (G.skips(t.o) || (grass && t.o === grass.mesh)) continue; const q = t.cut ? glassOf(t) : t.o; if (q) { push(list, t, q, clip, m); n++; G.names?.push(q.name || q.material?.name || '?'); } }
    if (E.crowd?.stats.on) { E.crowd.fill(MIRRORED, who); n += hold(MIRRORED, list, clip, m); } who.length = 0; G.stats.things = n;
  }
  V.hand = (cam, list, clip, m) => {
    if (!V.on) return false; const P = V.pass, mask = cam.layers.mask;
    if (V.mirror && cam === V.mirror.eye) { mirrored(V.mirror, list, clip, m, mask); return true; }
    if (P && P.K.camera === cam) {
      if (!P.list) return false; for (const l of lights) if (l.layers.mask & mask) list.pushLight(l);
      const still = P.list === P.K.list, thrifty = tech.on('thrift'), key = P.K.cube ? P.K.sides[P.side] : P.K; who.length = 0; for (const i of P.list) { const t = slots[i]; if (!t) continue; if (t.kin) { who.push(t.kin); continue; } if (t.page) { push(list, t, t.o, clip, m); continue; } const q = t.cut ? shadeOf(t, P.K, still, P.side) : t.moves && thrifty ? lessOf(t, shade.grain(P.K, t)) : t.o; if (q) push(list, t, q, clip, m); }
      if (who.length) { E.crowd.fill(key, who, (k) => shade.grain(P.K, k.slot)); who.length = 0; hold(key, list, clip, m); } return true;
    }
    if (!V.frozen && !sameView(cam)) { for (const t of cuts) t.cut.view.want(t.cut.mask.fill(1)); if (grass) { grass.share.fill(1); grass.whole = true; sowNow(); } const C = E.crowd; if (C?.stats.on && mask & 1) { C.fill(OTHER, C.members.filter((k) => k.loose)); hold(OTHER, list, clip, m); } return false; }      // (some other eye: three walks the scene for it, everything that is in pieces is whole, and every list full)
    for (const l of lights) if (l.layers.mask & mask) list.pushLight(l);
    for (const i of V.now) { if (!(flag[i] & IN)) continue; const t = slots[i]; if (!t.kin && t.mask & mask) push(list, t, t.o, clip, m); }
    if (mask & 1 && E.crowd?.stats.on) hold(null, list, clip, m); return true;
  };
  // everything that throws a shadow within a light's camera (a map drawn whole)
  V.lit = (c) => { m4.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse); planesOf(m4.elements, V.zero, lightPlanes); const out = []; for (const i of V.now) { const t = slots[i]; if (t.casts && ((t.kin ? 1 : t.mask) & c.layers.mask) && inPlanes(lightPlanes, V.B, i)) out.push(i); } return out; };

  // ------------------------------------------------------------------ the numbers, and a look from outside
  // Each a short running middle: of what the last frame was made of, of the page's work on it (engine.js says), and, while somebody is
  // looking (watch), of the card's by its own clock. That clock costs a little, so it stands still otherwise
  const S = V.stats, info = renderer.info; let had = 0, hadTris = 0, asking = false, watched = false, seenDraws = 0, seenTris = 0;
  const near = (k, v, calm = false) => { const w = S[k]; S[k] = !w || (!calm && Math.abs(v - w) > 0.5 * Math.max(v, w)) ? v : w + (v - w) * 0.08; };      // (calm: a time, of which one frame in twenty is twice as long)
  // (three.js counts what it hands over, and wipes its count once in each beat of the screen, before a frame or after it: so it is read at both ends of one)
  function tally() { const R = info.render, d = R.drawCalls >= had ? R.drawCalls - had : R.drawCalls, t = R.triangles >= hadTris ? R.triangles - hadTris : R.triangles; had = R.drawCalls; hadTris = R.triangles; if (d) { seenDraws = d; seenTris = t; } }
  function note() {
    tally(); near('draws', seenDraws); near('tris', seenTris); for (const k of ['known', 'inView', 'hidden', 'small']) near(k, V.count[k]); near('drawn', V.count.inView - V.count.hidden); near('shadows', shade.drawn); S.solids = V.hide.solids; S.rests = V.hide.rests; S.kept = shade.bytes(); near('ours', V.ms || 0, true);
  }
  V.spent = (ms) => { tally(); near('page', ms, true); if (watched && !asking) { asking = true; renderer.resolveTimestampsAsync('render').then((v) => { asking = false; if (watched && v > 0) near('card', v, true); }, () => { asking = false; S.card = null; }); } };
  V.watch = (on) => { const B = renderer.backend, can = !!B.isWebGPUBackend && !!B.device?.features?.has('timestamp-query'); watched = !!on && can; if (can) B.trackTimestamp = watched; if (!watched) S.card = null; return can; };
  V.uses = { culling: () => S.known > 0, occlusion: () => S.known > 0, distance: () => S.known > 0, thrift: () => shade.maps.size > 0 };
  V.flags = () => flag;      // (what became of each: tests, and the view from outside)
  V.forget = () => { if (V.frozen) V.freeze(false); queue.length = 0; shade.forget(); saves = 0; paid = 0; idle = 0; };
  // The view is held where it is, and drawn as lines in the world: what is left out stays left out while the camera walks round it
  let lines = null;
  V.freeze = (on) => {
    if (lines) { E.three.overlay.remove(lines); lines.geometry.dispose(); lines = null; } if (!on) { V.frozen = null; return null; }
    const c = V.frozen = camera.clone(); c.updateMatrixWorld(); const C = new THREE.Matrix4().multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse).invert(), eyeAt = new THREE.Vector3().setFromMatrixPosition(c.matrixWorld), z0 = V.zero ? 0 : -1, long = Math.min(c.far, 90), mb = new E.MB(), white = [1, 1, 1];
    const at = [-1, 1, 1, -1].map((x, i) => { const p = new THREE.Vector3(x, i > 1 ? 1 : -1, z0).applyMatrix4(C), d = p.clone().sub(eyeAt), k = 1 / c.near; return [eyeAt.clone().addScaledVector(d, k * 0.4), eyeAt.clone().addScaledVector(d, k * long)]; });
    // a line: two thin blades at right angles, wider the further it is from where the view was held
    const line = (a, b) => { const w = b.clone().sub(a).normalize(), u = new THREE.Vector3(0.31, 0.86, 0.4).cross(w).normalize(), v = w.clone().cross(u); for (const q of [u, v]) { const p = (o, s) => o.clone().addScaledVector(q, s * 0.0022 * Math.max(1.2, o.distanceTo(eyeAt))).toArray(), [i, j, k, l] = [p(a, 1), p(b, 1), p(b, -1), p(a, -1)]; for (const t of [[i, j, k], [i, k, l], [k, j, i], [l, k, i]]) mb.tri(t[0], t[1], t[2], white); } };
    for (let i = 0; i < 4; i++) { line(at[i][0], at[i][1]); line(at[i][0], at[(i + 1) % 4][0]); line(at[i][1], at[(i + 1) % 4][1]); } lines = E.overlayMesh(mb.finish(), [1, 0.82, 0.35, 0.9], 5); lines.visible = true; return c;
  };
  V.dispose = () => { while (cuts.length) unCut(cuts[0], false); shade.dispose(); renderer.drawingPipeline = new THREE.StandardDrawingPipeline(); };
  return V;
}

// Buildings as they are drawn. Each stands at one of three levels by how far off it is: close by every tile and peg (level 0), across the street
// its form without its joints (1), further off a few faces in its colours (2). What stands still in one building is one mesh; the shapes that
// repeat (tiles, bricks, shingles) are drawn once for all the near buildings of a street together. A close building throws the shadow of a plainer
// one, made for that and seen by nobody else, so its tiles are not drawn again for every shadow.
//
//   const B = createBuildings(E);                       // engine.js makes one; nothing is compiled or kept until something is built
//   B.make(entity, build);                              // build: { houses: [{ b: raise(...), m: frame }], dressing, still }      (kinds.js, town.js)
//   B.update(eye, fov);                                 // every frame: which level each is drawn at; a few milliseconds of new work, the nearest first
//   B.stats -> { houses, levels: [n, n, n], draws, triangles, instances, waiting }
//
// Two small functions here are the general engine's business when it has them, and are kept apart to be handed over: `levelFor` (how far is far)
// and `crowd` (one shape drawn in many places).
import { forHouses } from '../render/purse.js';
import { THREE } from '../render/lib.js';
import { toLinear } from '../render/geometry.js';
import { KEY_SHADOW_ONLY } from '../render/sky.js';
import { shape } from './shapes.js';
import { spread } from './solid.js';
import { createSkin, pack } from './skin.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// how far off (metres, for a view of 40 degrees) a building is drawn close, and how far in between; and how many triangles all of them may have together
const REACH = { minimal: [0, 14, 60000], low: [7, 24, 150000], medium: [12, 40, 380000], high: [17, 55, 560000], ultra: [30, 100, 2400000] };
const SHARE = { minimal: 4, low: 2, medium: 1, high: 1, ultra: 1 };      // of what is strewn, every how many-th is drawn
// The level for something d metres away, now drawn at `was`: a step nearer is taken a little later than a step back, so nothing flickers between two.
export function levelFor(d, was, reach) { const stay = 1.12, a = reach[0] * (was === 0 ? stay : 1), b = reach[1] * (was != null && was <= 1 ? stay : 1); return d < a ? 0 : d < b ? 1 : 2; }

export function createBuildings(E) {
  let skin = null; const blocks = new Set(), kept = new Map(), shapes = new Map(), light = E.LOW || E.SOFT, fine = light ? 0.5 : 1;
  const material = () => (skin ||= createSkin(E.three.U, { cheap: E.SOFT, fine: !E.LOW && E.backend === 'webgpu' })), shapeOf = (name) => { let g = shapes.get(name); if (!g) shapes.set(name, g = pack(shape(name, fine))); return g; };
  const on = (id) => !E.tech || E.tech.on(id);
  // a building's mesh at a level, shared by every house of the same design; let go of when nobody has it
  const LEVELS = { 0: (b) => b.level(0, fine), 1: (b) => b.level(1, fine), 2: (b) => b.level(2, fine), whole: (b) => { const m = b.level(0, fine), all = spread(m, (n) => shape(n, fine)), s = new Float32Array(all.n); s.set(m.shade); let at = m.n; for (const [n, M] of m.many) { const k = shape(n, fine).n; for (let i = 0; i < M.sd.length; i++) { s.fill(M.shade[i], at, at + k); at += k; } } all.shade = s; return all; }, shadow: (b) => b.level(3, 0.5) };
  function take(b, id) {
    const k = b.key + '|' + id; let r = kept.get(k); if (!r) { const m = LEVELS[id](b); kept.set(k, r = { k, n: 0, geometry: pack(m), many: id === 0 ? m.many : null, tris: m.k / 3, all: m.k / 3 + (id === 0 ? [...m.many].reduce((a, [n, M]) => a + M.sd.length * shape(n, fine).k / 3, 0) : 0) }); known.set((b.doc?.id || b.key) + '|' + id, r.all); if (known.size > 200) known.clear(); if (r.many) for (const M of r.many.values()) paleOf(M); if (id !== 'whole') b.release(id === 'shadow' ? 3 : id, id === 'shadow' ? 0.5 : fine); } r.n++; return r;
  }
  // the colours of a crowd as the card wants them, shade in them: worked out once for a design, not each time somebody comes near
  const paleOf = (M) => { if (M.pale) return M.pale; const n = M.sd.length, o = M.pale = new Float32Array(n * 3); for (let i = 0; i < n; i++) { const s = 0.42 + 0.58 * M.shade[i]; for (let e = i * 3; e < i * 3 + 3; e++) o[e] = toLinear(M.c[e]) * s; } return o; };
  // what a house weighs at a level: known once it has been cut; before that, what the last one by the same rules did
  const known = new Map(), weight = (K, h, x) => h.have[x]?.all ?? kept.get(h.b.key + '|' + x)?.all ?? known.get((h.b.doc?.id || h.b.key) + '|' + x) ?? (K.small ? [1600, 350, 120][x] : [70000, 9000, 1800][x]);
  // (while a world is being put up, B.hold(true) to B.hold(false), nothing that has been cut is thrown away: the next world is mostly the same one, about to be played. scene.js)
  let holding = false; const resting = new Set(), gone = (r) => { if (r.n <= 0 && kept.get(r.k) === r) { kept.delete(r.k); r.geometry.dispose(); } };
  function drop(r) { if (!r || --r.n > 0) return; if (holding) resting.add(r); else gone(r); }
  const hold = (on) => { holding = !!on; if (on) return; for (const r of resting) gone(r); resting.clear(); };
  const still = (o, m) => { o.matrixAutoUpdate = false; if (m) o.matrix.set(m[0], m[3], m[6], m[9], m[1], m[4], m[7], m[10], m[2], m[5], m[8], m[11], 0, 0, 0, 1); return o; };

  function make(e, build) {
    const node = new THREE.Group(); node.matrixAutoUpdate = false; e.node.add(node); e.parts = []; e.shared = true; e.tris = 0;
    const K = { e, node, houses: build.houses.map((h) => { const s = h.b.size, r = Math.hypot(s[0], s[1], s[2]) / 2, c = h.m; return { b: h.b, m: h.m, r, at: [c[9] + c[3] * s[1] / 2, c[10] + c[4] * s[1] / 2, c[11] + c[5] * s[1] / 2], level: null, want: 2, have: {}, mesh: {}, own: !!build.small && !h.b.parts.some((p) => p.part === 'roof' && p.a.cover !== 'boards') }; }), still: [], pools: new Map(), poolKey: '', small: !!build.small, dressing: !!build.dressing || !!e.c?.dressing };
    for (const m of build.still || []) { if (!m.k && !m.many.size) continue; const r = { k: '', n: 1, geometry: pack(m), many: m.many, tris: m.k / 3 }, mesh = still(new THREE.Mesh(r.geometry, material())); mesh.castShadow = !e.noShadow && m.shadow !== false; mesh.receiveShadow = true; if (m.lies) { mesh.renderOrder = 1; } if (m.k) node.add(mesh); K.still.push({ r, mesh }); }
    blocks.add(K); e.onRemove = () => { blocks.delete(K); for (const h of K.houses) for (const id in h.have) drop(h.have[id]); for (const s of K.still) s.r.geometry.dispose(); for (const p of K.pools.values()) { p.dispose(); } if (!blocks.size) { for (const g of shapes.values()) g.dispose(); shapes.clear(); } }; e.rebuildTint = () => {}; return e;
  }
  const like = (K) => K.node.children.find((c) => c.userData.tint)?.userData.tint || null;
  function meshOf(K, h, id) {
    if (h.mesh[id]) return h.mesh[id]; const r = h.have[id] = take(h.b, id), m = still(new THREE.Mesh(r.geometry, material()), h.m); m.userData.tint = like(K); m.receiveShadow = true; m.visible = false; m.castShadow = !K.e.noShadow && (h.own || id !== 0 && id !== 'whole'); if (id === 'shadow') m.layers.set(KEY_SHADOW_ONLY); K.node.add(m); m.updateMatrixWorld(true); return h.mesh[id] = m;
  }
  // One shape in many places: all the tiles of the close buildings in one draw. list: [{ M: { m, c, sd, shade }, at: frame }]
  function crowd(K, name, list) {
    let n = 0; for (const q of list) n += Math.ceil(q.M.sd.length / (q.every || 1)); let p = K.pools.get(name); if (!n) { if (p) p.visible = false; return 0; }
    if (!p || p.userData.room < n) { if (p) { K.node.remove(p); p.dispose(); } const room = Math.ceil(n * 1.25) + 8; p = new THREE.InstancedMesh(shapeOf(name), material(), room); p.userData.room = room; p.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(room * 3), 3); p.matrixAutoUpdate = false; p.castShadow = false; p.receiveShadow = true; p.boundingSphere = new THREE.Sphere(); p.boundingBox = new THREE.Box3(); K.pools.set(name, p); K.node.add(p); p.updateMatrixWorld(true); }
    const M = p.instanceMatrix.array, C = p.instanceColor.array, lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; let i = 0;
    for (const { M: L, at: a, every = 1 } of list) { const m = L.m, pale = paleOf(L); for (let k = 0; k < L.sd.length; k += every, i++) {
      const q = k * 12, o = i * 16; for (let r = 0; r < 4; r++) { const x = m[q + r * 3], y = m[q + r * 3 + 1], z = m[q + r * 3 + 2], e = o + r * 4, t = r === 3 ? 1 : 0; M[e] = a[0] * x + a[3] * y + a[6] * z + a[9] * t; M[e + 1] = a[1] * x + a[4] * y + a[7] * z + a[10] * t; M[e + 2] = a[2] * x + a[5] * y + a[8] * z + a[11] * t; M[e + 3] = t; }
      C[i * 3] = pale[k * 3]; C[i * 3 + 1] = pale[k * 3 + 1]; C[i * 3 + 2] = pale[k * 3 + 2]; for (let e = 0; e < 3; e++) { const v = M[o + 12 + e]; if (v < lo[e]) lo[e] = v; if (v > hi[e]) hi[e] = v; } } }
    p.boundingBox.min.set(...lo); p.boundingBox.max.set(...hi); p.boundingBox.expandByScalar(0.6); p.boundingBox.getBoundingSphere(p.boundingSphere); p.count = n; p.instanceMatrix.needsUpdate = true; p.instanceColor.needsUpdate = true; p.visible = true; p.userData.tint = like(K); return n;
  }
  const B = { stats: { houses: 0, levels: [0, 0, 0], draws: 0, triangles: 0, instances: 0, waiting: 0 }, make, hold, get any() { return blocks.size > 0; },
    // which of its techniques the world in front of us uses (../techniques.js)
    uses: { grammar: () => [...blocks].some((K) => K.houses.length > 0), fine: () => !E.SOFT && [...blocks].some((K) => K.houses.length > 0), pieces: () => !E.SOFT && blocks.size > 0, dressing: () => [...blocks].some((K) => K.dressing) },
    // Which level each stands at. patient: nothing is waited for (a picture being taken); otherwise new meshes are cut a few milliseconds a frame (most), nearest first.
    // unseen: nothing is being drawn yet, so not even the plainest form of a house has to be there at once (engine.js ahead)
    update(eye, fov, patient = false, most = 4, unseen = false) {
      if (!blocks.size) return; const own = REACH[E.tier] || REACH.medium, reach = [own[0], own[1], forHouses(E, own[2])], k = Math.tan(fov / 2) / Math.tan(20 * Math.PI / 180), rules = on('grammar'), detail = on('fine') && !E.SOFT, one = on('pieces'), all = [], S = B.stats; S.houses = 0; S.levels = [0, 0, 0]; S.draws = 0; S.triangles = 0; S.instances = 0; S.waiting = 0; const t0 = performance.now(), v = new THREE.Vector3();
      for (const K of blocks) { const p = K.e.pos, show = !K.e.hidden && !(K.dressing && !on('dressing')); K.node.visible = show; if (!show) continue; const q = K.e.node.matrix; for (const h of K.houses) { v.set(h.at[0], h.at[1], h.at[2]).applyMatrix4(q); const d = Math.max(0, Math.hypot(v.x - eye[0], v.y - eye[1], v.z - eye[2]) - h.r * 0.55) * k; h.gone = K.small && d > reach[1] * (0.5 + 0.55 * h.r); if (h.gone) { for (const id in h.mesh) h.mesh[id].visible = false; h.level = null; continue; } h.d = K.small ? d * clamp(2.6 / h.r, 1, 3.2) : d; all.push([K, h]); } }
      all.sort((a, b) => a[1].d - b[1].d); const least = (K) => (K.small ? 120 : 1700), need = (h) => (h.want === 0 ? (h.own ? [0] : one ? [0, 'shadow'] : ['whole', 'shadow']) : [h.want]);
      // As fine as its distance allows, while there is room. The form of all that is near comes first and the tiles and pegs of the nearest with what
      // is left (three tenths at the least), or a street would lose its eaves and windows thirty metres on for the sake of the fifth house's tiles.
      const choose = () => { const T = reach[2], g = (K, h, x) => weight(K, h, x) - least(K); let sum = 0, form = 0, near = 0; for (const [K, h] of all) { sum += least(K); if (rules && levelFor(h.d, h.level, reach) < 2) form += g(K, h, 1); } const tiles = Math.max(T - sum - form, T * 0.3);
        for (const [K, h] of all) { let l = rules ? levelFor(h.d, h.level, reach) : 2; if (!detail && l === 0) l = 1; if (l === 0) { const c = g(K, h, 0); if (near + c > tiles * (h.level === 0 ? 1.08 : 1) || sum + c > T) l = 1; else near += c; } if (l === 1 && sum + g(K, h, 1) > T) l = 2; h.want = l; sum += g(K, h, l); } };
      let packed = false; const ready = (b, id) => { if (kept.has(b.key + '|' + id) || id === 'whole') return true; const n = id === 'shadow' ? 3 : id, f = n === 3 ? 0.5 : fine; if (b.has(n, f)) { if (packed) return false; packed = true; return true; } while (performance.now() - t0 < most) if (b.work(n, f)) break; return false; };
      // (for a picture the choice is made again until it holds: only what has been cut has a known weight)
      for (let round = 0; round < (patient ? 6 : 1); round++) { choose(); let made = 0; S.waiting = 0;
        for (const [K, h] of all) { for (const id of need(h)) if (!h.mesh[id]) { if (patient || !unseen && h.level == null && id === 2 || ready(h.b, id)) { meshOf(K, h, id); made++; } else S.waiting++; } if (need(h).every((id) => h.mesh[id])) { if (h.level !== h.want || h.one !== one) { h.level = h.want; h.one = one; } } else if (h.level == null && !unseen) { if (!h.mesh[2]) meshOf(K, h, 2); h.level = 2; h.one = one; } }
        if (!made) break; }
      if (unseen && S.waiting) return;
      for (const K of blocks) {
        if (!K.node.visible) continue; let tris = 0; const near = [];
        for (const h of K.houses) { if (h.gone) continue; const show = need({ want: h.level, own: h.own }); for (const id in h.mesh) { const see = show.some((s) => String(s) === id); h.mesh[id].visible = see && h.have[id].tris > 0; if (h.mesh[id].visible && id !== 'shadow') { tris += h.have[id].tris; S.draws++; } } S.houses++; S.levels[h.level]++; if (h.level === 0 && one) near.push(h); }
        const key = near.map((h) => K.houses.indexOf(h)).join() + '|' + K.still.length + one + detail + (K.still.length ? E.tier : ''); if (key !== K.poolKey) { K.poolKey = key; const lists = new Map(), put = (many, at, every = 1) => { for (const [n, M] of many) { if (!lists.has(n)) lists.set(n, []); lists.get(n).push({ M, at, every }); } }; for (const h of near) put(h.have[0].many, h.m); for (const s of K.still) if (s.r.many) put(s.r.many, [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0], SHARE[E.tier] ?? 1); for (const n of K.pools.keys()) if (!lists.has(n)) K.pools.get(n).visible = false; K.count = 0; K.itris = 0; for (const [n, l] of lists) { const c = crowd(K, n, l); K.count += c; K.itris += c * shapeOf(n).index.count / 3; } }
        for (const p of K.pools.values()) if (p.visible) S.draws++; for (const s of K.still) if (s.r.tris) { tris += s.r.tris; S.draws++; } tris += K.itris || 0; S.instances += K.count || 0; K.e.tris = Math.round(tris); S.triangles += K.e.tris;
        // (designs nobody near uses are let go of a while after they were last seen close)
        for (const h of K.houses) for (const id of ['0', 'whole', 'shadow']) if (h.mesh[id] && !h.mesh[id].visible && h.level > 0) { if ((h.idle = (h.idle || 0) + 1) > 1800) { K.node.remove(h.mesh[id]); drop(h.have[id]); delete h.mesh[id]; delete h.have[id]; h.idle = 0; } } else if (h.level === 0) h.idle = 0;
      }
    },
  };
  return B;
}

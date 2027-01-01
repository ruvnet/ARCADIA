// Many of the same, handed over in one go. What a frame costs the page goes by how many separate things it hands to the graphics card,
// not by how large they are; and in a yard the same crate stands there thirty times. So a thing of the world stays what it is for the
// physics, for picking, for scripts and for saving, and only its picture moves in here, where it is drawn in one of two ways:
//
//   in a list     everything made from one model (one mesh and one material) is drawn once, with a list of where each stands. Anything
//                 can be in a list, also what moves: its place in it is written anew each frame it does. What is out of view is left
//                 out of the list; each shadow map has a list of its own, for it looks from somewhere else.
//   in a page     what stands still and is made of corners in plain colours (the kit's shapes, walls, painted lines) is laid together
//                 with its neighbours into one mesh in the world's own space. The shadow of everything that stands still, whatever it
//                 is made of, is such a page too: a shadow map only asks where the corners are. What begins to move is lifted out, and
//                 laid back when it has come to rest; and what has simpler versions of itself changes its triangles there, in its place.
//
// What makes a thing different from its kin (the editor's selection, a lamp that is dimming, wheels that turn) gives it a list of its
// own, with its own settings. So there is one way of drawing everything in here, and no surface is compiled twice.
//
// Who is seen, and who throws a shadow into which map, is not decided here but where it is decided for everything else (render/see.js):
// a thing that is drawn in a list is asked there as if it stood by itself, and each pass gets lists of whoever is wanted in it. A page is
// one thing to it. What comes into a page of shadows or leaves it is said there with its place, so that only the maps near it are drawn afresh.
//
//   const C = createCrowd(E);      (after E.see = createSeeing(E))
//   C.add(e)  C.drop(e)      when a thing has got its picture, and before it goes      C.holds(e): is it drawn here (and not by itself)?
//                            (e.loose: always in lists, never laid into a page: the trees of a wood, render/grove.js)
//   C.update(camera)         once a frame, when everything is where it will be drawn and the camera is set; then E.see.begin()
//   C.members                [k, ...]: the things that some pass draws from a list. k: { loose, casts: is its picture in a list, its shadow? box: middle, half
//                            sizes, radius; went: how far it moved since that was last asked; stirs: how far the wind moves it; g: how large it is drawn }
//   C.fill(key, who, fine)   the lists of one pass (key: null the picture, { eye } another eye, else whatever names a map) hold these members now. fine(k): how wide a pixel of the map is there
//   C.hand(key, give)        give(mesh, x, y, z) for each list of that pass
//   C.cut                    how large the squares are that pages are cut into (metres); null: by how much there is      C.shadeCut: those of the pages of shadows; null: the same
//   C.shape(data)  C.unshape(geometry)      a made mesh, kept once however many are made alike      C.renew(geometry): it has other versions now
//   C.stats                  { on, things, lists, pages, instances, draws, saved, tris, ms }
// Simpler versions from afar come from render/lod.js, which gives C.levels, C.pick, C.dark and C.thrift.
// Switch: `instances` (../techniques.js). Off, every thing is drawn by itself, as it was before there was this.
import { THREE } from './lib.js';
import { fromMB } from './geometry.js';
import { attribute } from 'three/tsl';
import { MOVING_SHADOW } from './sky.js';
import { SIGHT, boxOf } from './sight.js';
import { LEAST } from './pieces.js';

const REST = 24;                             // for how many frames a thing has to have stood still before it is laid into a page
const WHOLE = 40000, WORTH = 60000, CUTS = [0, 384, 192, 96, 48];      // corners a thing may have to go into a page; triangles a page may have before it is cut, so that some of it can be out of view; and how it is cut (squares, in metres; 0: not at all)
const ONE = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);

// Where each of a list stands, as three.js wants it. Three keeps a copy from the frame before, to see what has moved. The copy is kept
// in reach here: when a list's members change places, theirs in the copy must change with them, or they would seem to have flown.
class Places extends THREE.InstancedBufferAttribute {
  constructor(n) { super(new Float32Array(n * 16), 16); this.was = null; }
  clone() { const c = new THREE.InstancedBufferAttribute(new Float32Array(this.array), 16); this.was = c; return c; }
}
const told = (a, from, n) => { if (a.updateRanges.length > 7) { a.clearUpdateRanges(); a.addUpdateRange(0, a.array.length); } else a.addUpdateRange(from, n); };
const listMesh = (geometry, material, n) => { const m = new THREE.InstancedMesh(geometry, material, 0); m.instanceMatrix = new Places(n); m.matrixAutoUpdate = false; m.frustumCulled = false; m.visible = false; return m; };
// one version of a mesh as a list wears it: the model's own corners, and its part of the model's list of triangles
const wear = (L) => { const g = new THREE.BufferGeometry(), b = L.geometry; for (const [k, a] of Object.entries(b.attributes)) g.setAttribute(k, a); g.setIndex(L.index ?? b.index); g.setDrawRange(L.start ?? b.drawRange.start, L.count ?? b.drawRange.count); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1); g.boundingBox = b.boundingBox; return g; };
const emptied = (g) => { for (const k of Object.keys(g.attributes)) g.deleteAttribute(k); g.setIndex(null); g.dispose(); };      // (the corners are the model's, and stay)
const shed = (mesh) => { mesh.parent?.remove(mesh); mesh.dispose(); return mesh.geometry; };

// ---- pages
// One kind of page: what a corner carries (names: [name, how many numbers]), what it is drawn with, and the pages of that kind. A part
// that is in one has a place there: { page, v0, vn, i0, in, on } (which corners and which of the triangles are its own; on: they are drawn).
class Book {
  constructor(group, o) { Object.assign(this, { group, pages: [], coming: [], cut: null, fixed: null, grown: 0 }, o); }
  square(p) { const c = this.cut; return c ? Math.floor(p.k.x / c) + ',' + Math.floor(p.k.z / c) : 'all'; }
  parts() { return this.pages.flatMap((P) => P.parts); }
  // laid where it stands now: in its own place if it has one, else it waits for one
  lay(p) { const s = p[this.slot]; if (!s) { p[this.slot] = { page: null, v0: 0, vn: 0, i0: 0, in: 0, on: false, level: 0 }; this.coming.push(p); } else if (s.page) { s.on = true; s.page.write(s, p); s.page.settle(); } }
  lift(p) { const s = p[this.slot]; if (!s) return; if (!s.page) return this.free(p); if (s.on) { s.on = false; s.page.fold(s); s.page.settle(); } }
  free(p) {
    const s = p[this.slot]; if (!s) return; p[this.slot] = null; if (!s.page) { this.coming.splice(this.coming.indexOf(p), 1); return; }
    const P = s.page; if (s.on) P.fold(s); P.parts.splice(P.parts.indexOf(p), 1); P.gone += s.vn; if (P.parts.length) P.settle(); else { P.dispose(); this.pages.splice(this.pages.indexOf(P), 1); }
  }
  // Everything that waits is given a place; most: how many ms may go on it (something is always laid). A page is made as large as what
  // waits for it. How finely to cut is settled by how many triangles there are, and again when there are twice as many things.
  flush(most) {
    if (!this.coming.length) return; const t = performance.now(), here = this.parts().length;
    if (this.fixed != null) this.cut = this.fixed; else if (this.cut == null || (this.coming.length > 8 && here + this.coming.length > this.grown * 2)) {
      const every = this.parts().concat(this.coming), was = this.cut; this.grown = every.length;
      for (const c of CUTS) { this.cut = c; const n = new Map(); let top = 0; for (const p of every) { const k = this.square(p), v = (n.get(k) || 0) + p[this.src].tris; n.set(k, v); if (v > top) top = v; } if (top <= WORTH) break; }
      if (was != null && was !== this.cut) this.anew();
    }
    const by = new Map(), left = []; for (const p of this.coming) { const k = this.square(p), l = by.get(k); if (l) l.push(p); else by.set(k, [p]); } let laid = 0;
    for (const [k, list] of by) {
      if (laid && performance.now() - t > most) { left.push(...list); continue; }
      for (let i = 0; i < list.length; i++) {
        const src = list[i][this.src]; let P = this.pages.find((q) => q.square === k && q.v + src.verts <= q.V && q.i + src.count <= q.I);
        if (!P) { let v = 0, n = 0; for (let j = i; j < list.length; j++) { v += list[j][this.src].verts; n += list[j][this.src].count; } this.pages.push(P = new Page(this, k, Math.max(256, v), Math.max(512, n))); }
        P.take(list[i]); laid++;
      }
    }
    this.coming = left; for (const P of this.pages) P.settle();
  }
  // pages taken apart; what was in them waits for a new place
  open(list) { for (const P of list) { for (const p of P.parts) { const on = p[this.slot].on; p[this.slot] = null; if (on) this.lay(p); } P.dispose(); } }
  anew() { const l = this.pages; this.pages = []; this.open(l); }
  // One square that came bit by bit, and so lies in several pages (most: how many it may), or whose one page is mostly holes, is laid again as one. -> was there any?
  join(most) {
    if (this.pages.length < 2 && !this.pages[0]?.gone) return false; const by = new Map(), busy = new Set(this.coming.map((p) => this.square(p))); for (const P of this.pages) { const l = by.get(P.square); if (l) l.push(P); else by.set(P.square, [P]); }
    for (const [k, l] of by) { if (busy.has(k) || (l.length <= most && l.every((P) => P.gone <= P.V * 0.5))) continue; this.pages = this.pages.filter((P) => !l.includes(P)); this.open(l); return true; } return false;
  }
  clear() { for (const p of this.parts().concat(this.coming)) p[this.slot] = null; for (const P of this.pages) P.dispose(); this.pages.length = 0; this.coming.length = 0; this.cut = null; this.grown = 0; }
}
class Page {
  constructor(book, square, verts, count) {
    Object.assign(this, { book, square, V: verts, I: count, v: 0, i: 0, gone: 0, parts: [], fresh: true, dirty: false, turn: 0, stirs: 0, lo: [1e9, 1e9, 1e9], hi: [-1e9, -1e9, -1e9], A: {} }); const g = this.g = new THREE.BufferGeometry();
    for (const [name, n] of book.names) g.setAttribute(name, this.A[name] = new THREE.BufferAttribute(new Float32Array(verts * n), n));
    g.setIndex(this.ix = new THREE.BufferAttribute(new (verts > 65535 ? Uint32Array : Uint16Array)(count), 1)); g.setDrawRange(0, 0); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 0); g.boundingBox = new THREE.Box3();
    const m = this.mesh = listMesh(g, book.material, 1); m.instanceMatrix.array.set(ONE); m.count = 1; m.frustumCulled = true; m.boundingSphere = g.boundingSphere; m.castShadow = book.cast; m.receiveShadow = book.receive; if (book.layer) m.layers.set(book.layer); m.name = 'page'; m.userData.page = this; book.group.add(m);
  }
  take(p) { const s = p[this.book.slot], src = p[this.book.src]; Object.assign(s, { page: this, v0: this.v, vn: src.verts, i0: this.i, in: src.count, on: true }); this.v += s.vn; this.i += s.in; this.parts.push(p); this.write(s, p); }
  write(s, p) {
    const src = p[this.book.src], m = p.now, sc = Math.hypot(m[0], m[1], m[2]) || 1, pick = src.pick, n = s.vn, k = p.k, r = k.r;
    for (const [name, size] of this.book.names) {
      const a = this.A[name], to = a.array, from = src.of[name]; let o = s.v0 * size;
      if (!from) { const flat = p.flat?.[name]; if (flat) for (let i = 0; i < n; i++) for (let c = 0; c < size; c++) to[o++] = flat[c]; else to.fill(0, o, o + n * size); }
      else if (name === 'position') for (let i = 0; i < n; i++, o += 3) { const j = (pick ? pick[i] : i) * 3, x = from[j], y = from[j + 1], z = from[j + 2]; to[o] = m[0] * x + m[4] * y + m[8] * z + m[12]; to[o + 1] = m[1] * x + m[5] * y + m[9] * z + m[13]; to[o + 2] = m[2] * x + m[6] * y + m[10] * z + m[14]; }
      else if (name === 'normal') for (let i = 0; i < n; i++, o += 3) { const j = (pick ? pick[i] : i) * 3, x = from[j] / sc, y = from[j + 1] / sc, z = from[j + 2] / sc; to[o] = m[0] * x + m[4] * y + m[8] * z; to[o + 1] = m[1] * x + m[5] * y + m[9] * z; to[o + 2] = m[2] * x + m[6] * y + m[10] * z; }
      else if (pick) for (let i = 0; i < n; i++) for (let c = 0; c < size; c++) to[o++] = from[pick[i] * size + c];
      else to.set(from.subarray(0, n * size), o);
      if (!this.fresh) { told(a, s.v0 * size, n * size); a.needsUpdate = true; }
    }
    const I = this.ix.array, f = src.index, i0 = s.i0, v0 = s.v0; if (f) for (let i = 0; i < s.in; i++) I[i0 + i] = f[i] + v0; else for (let i = 0; i < s.in; i++) I[i0 + i] = v0 + i; s.level = 0; this.said(s);
    this.stirs = Math.max(this.stirs, k.stirs); if (k.x - r < this.lo[0]) this.lo[0] = k.x - r; if (k.y - r < this.lo[1]) this.lo[1] = k.y - r; if (k.z - r < this.lo[2]) this.lo[2] = k.z - r; if (k.x + r > this.hi[0]) this.hi[0] = k.x + r; if (k.y + r > this.hi[1]) this.hi[1] = k.y + r; if (k.z + r > this.hi[2]) this.hi[2] = k.z + r;
  }
  // the same thing by a shorter list of triangles (lv: one of its versions, over the same corners); what is left of its place is folded up
  relevel(s, lv, l) { const I = this.ix.array, f = lv.index.array, a = lv.start, n = lv.count; for (let i = 0; i < n; i++) I[s.i0 + i] = f[a + i] + s.v0; I.fill(0, s.i0 + n, s.i0 + s.in); s.level = l; this.said(s); }
  full(s, p) { const I = this.ix.array, f = p[this.book.src].index; for (let i = 0; i < s.in; i++) I[s.i0 + i] = (f ? f[i] : i) + s.v0; s.level = 0; this.said(s); }      // all of it again
  fold(s) { this.ix.array.fill(0, s.i0, s.i0 + s.in); this.said(s); }      // its triangles are folded up to nothing; the place stays its own
  said(s) { if (!this.fresh) { told(this.ix, s.i0, s.in); this.ix.needsUpdate = true; } this.dirty = true; this.turn++; }
  settle() { if (!this.dirty) return; this.dirty = this.fresh = false; const { lo, hi } = this, b = this.g.boundingSphere, slot = this.book.slot; b.center.set((lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2); b.radius = Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) / 2; this.g.boundingBox.min.fromArray(lo); this.g.boundingBox.max.fromArray(hi); this.g.setDrawRange(0, this.i); this.mesh.visible = this.parts.some((p) => p[slot].on); }
  dispose() { this.mesh.parent?.remove(this.mesh); this.mesh.dispose(); this.g.dispose(); }
}

export function createCrowd(E) {
  const { world, mats, renderer } = E.three, tech = E.tech, group = new THREE.Group(); group.name = 'crowd'; group.matrixAutoUpdate = false; world.add(group);
  // (joins: a surface that asks only where a corner is in the world and what it carries, so that it does not matter whose corner it is)
  const JOINS = (m) => m === mats.kit || m === mats.decal || m === mats.leaf || m.userData?.joins === true, SHADOWED = renderer.shadowMap.enabled;
  // Of the shelf's models many a part wears no picture, only a colour: all of those are drawn with one surface, which reads from the corners what each is of
  const PLAIN = (m) => m.name === 'model' && m.isMeshStandardNodeMaterial === true && !m.map && !m.normalMap && !m.roughnessMap && !m.transparent && !(m.emissive.r + m.emissive.g + m.emissive.b > 0); let one = null;
  const plainly = () => { if (!one) { one = new THREE.MeshStandardNodeMaterial(); one.name = 'plain'; const g = attribute('gloss', 'vec2'); one.colorNode = attribute('color', 'vec3'); one.roughnessNode = g.x; one.metalnessNode = g.y; } return one; };
  const known = new Set(), kins = new Set(), byGeo = new Map(), books = new Map(), V = E.see, going = []; let live = false, frame = 0, epoch = 0, shades = null, statAt = -99, cut = null, shadeCut = null, stamp = 0; const cutOf = (B) => (B.cast && C.shadeCut) || C.cut;
  const C = { group, books, kins, known, members: [], epoch: 0, budget: Infinity, cut: null, shadeCut: null, levels: null, pick: null, dark: null, thrift: null, stats: { on: false, things: 0, lists: 0, pages: 0, instances: 0, draws: 0, saved: 0, tris: 0, ms: 0 } };

  // ------------------------------------------------------------------ shapes that turn out to be the same
  // Two walls of one size are two meshes made by the same rule. Seen to be the same, number for number, they are kept once.
  const shapes = new Map();
  C.shape = (data) => {
    if (data.data.length > 400000) return fromMB(data); const a = new Uint32Array(data.data.buffer, data.data.byteOffset, data.data.length); let h = 2166136261, q = 5381; for (let i = 0; i < a.length; i++) { h = Math.imul(h ^ a[i], 16777619); q = Math.imul(q, 33) + (a[i] ^ (a[i] >>> 15)) | 0; }
    const key = `${data.count}:${h >>> 0}:${q >>> 0}`; let s = shapes.get(key); if (!s) { shapes.set(key, s = { g: fromMB(data), n: 0 }); s.g.userData.shape = key; } s.n++; return s.g;
  };
  C.unshape = (g) => { if (!g) return; const s = shapes.get(g.userData.shape); if (s && --s.n > 0) return; shapes.delete(g.userData.shape); g.dispose(); };

  // ------------------------------------------------------------------ who is here
  // the corners and triangles of a mesh, or of one of its versions, as plain arrays (pick: which of the mesh's corners a simpler version uses)
  const read = new WeakMap();
  C.source = (g, L = null) => {
    const kept = L || read.get(g); if (kept?.of || kept?.src) return kept.src || kept; const at = g.attributes, six = L?.index || g.index, ix = six ? six.array : null, start = L ? L.start : g.drawRange.start, count = Math.min(L ? L.count : g.drawRange.count, ix ? ix.length : at.position.count);
    const s = { of: Object.fromEntries(Object.entries(at).filter(([, a]) => !a.isInterleavedBufferAttribute && a.array instanceof Float32Array).map(([k, a]) => [k, a.array])), verts: at.position.count, count, tris: count / 3, index: ix ? ix.subarray(start, start + count) : null, pick: null };
    if (ix && (count < ix.length || L?.index && L.index !== g.index)) { const seat = new Int32Array(s.verts).fill(-1), pick = [], own = new Uint32Array(count); for (let i = 0; i < count; i++) { const v = s.index[i]; if (seat[v] < 0) { seat[v] = pick.length; pick.push(v); } own[i] = seat[v]; } s.index = own; s.pick = Uint32Array.from(pick); s.verts = pick.length; }
    if (L) L.src = s; else read.set(g, s); return s;
  };
  // Is it drawn as its kin are? Not while the editor has hold of it (tint), while it is a lamp that is not at its full light (glow), or if parts of it move by themselves (turns)
  const special = (k) => { if (k.e.tint || k.e.turns || k.e.painted) return true; if (k.glows) for (const p of k.parts) { const g = p.mesh.userData.glow; if (g != null && g < 0.999) return true; } return false; };
  const sways = (g) => (g.userData.sways ??= !!g.attributes.aux && g.attributes.aux.array.some((q) => q > 0.01));

  C.holds = (e) => live && !!e.kin;
  C.add = (e) => {
    if (e.kin || e.set || e.parked) return; const k = { e, parts: [], rev: -1, moved: 0, went: 0, fresh: true, laid: false, shaded: false, own: false, out: false, loose: false, casts: false, calm: 0, x: 0, y: 0, z: 0, r: 1, d: 0, g: 1, gWas: 1, box: new Float64Array(7), stirs: 0, tris: 0, slot: null, ball: null, at: null, glows: false };
    for (const m of e.node.children) {
      if (!m.isMesh || m === e.xnode) continue; const g = m.geometry, mat = m.material; if (m.isSkinnedMesh || m.isInstancedMesh || !m.frustumCulled || m.layers.mask !== 1 || g.isInstancedBufferGeometry || Array.isArray(mat) || Object.keys(g.morphAttributes).length) return;      // (something out of the ordinary is drawn as it was made)
      if (m.matrixAutoUpdate) m.updateMatrix(); k.parts.push({ k, mesh: m, geo: g, mat, turned: m.matrix.elements.some((q, i) => q !== ONE[i]), now: new Float32Array(16), was: new Float32Array(16), cast: m.castShadow, take: m.receiveShadow, kin: null, page: null, shade: null, src: null, dark: null, flat: null, lv: null, may: null });
      if (mat.emissive && mat.emissive.r + mat.emissive.g + mat.emissive.b > 0) k.glows = true;
    }
    if (!k.parts.length) return; const box = new THREE.Box3(), b = new THREE.Box3(), v = new THREE.Vector3(); let more = 0; for (const p of k.parts) { if (!p.geo.boundingBox) p.geo.computeBoundingBox(); b.copy(p.geo.boundingBox); p.lo = b.min.toArray(); p.hi = b.max.toArray(); if (p.turned) b.applyMatrix4(p.mesh.matrix); box.union(b); if (sways(p.geo)) more = 0.4; if (p.mat === mats.kit || p.mat === mats.leaf) k.stirs = Math.max(k.stirs, stirs(p.geo)); k.tris += C.source(p.geo).tris; }      // (what sways reaches a little further)
    k.ball = [...box.getCenter(v).toArray(), box.getSize(v).length() / 2 + 0.02 + more]; 
    // (a belt of trees, the floor of a race track: too wide for all of it to be in view, and nothing simpler would do. It is drawn by itself, and render/see.js cuts it up)
    const wide = k.ball[3] * (e.scale || 1); if (k.parts.some((p) => C.source(p.geo).tris >= LEAST && wide > (p.mat === mats.leaf ? 6 : 14))) return; e.kin = k; known.add(k); if (live) enter(k);
  };
  // how far the wind carries what this mesh is made of, in the measure of render/materials.js: 0 for what stands stiff
  const stirs = (g) => { if (g.userData.sway === undefined) { const a = g.attributes.aux?.array; let m = 0; if (a) for (let i = 0; i < a.length; i++) if (a[i] > m) m = a[i]; g.userData.sway = m; } return g.userData.sway; };
  C.drop = (e) => { const k = e.kin; if (!k) return; if (live) leave(k); known.delete(k); e.kin = null; };
  const enter = (k) => { k.own = special(k); k.rev = -1; k.fresh = true; k.laid = k.shaded = false; for (const p of k.parts) { p.mesh.visible = false; join(p); } };
  const leave = (k) => { if (k.shaded) tell(k); k.laid = k.shaded = k.loose = k.casts = false; if (!k.e.hidden) k.e.node.visible = true; for (const p of k.parts) { p.mesh.visible = true; if (p.page) bookOf(p, false).free(p); if (p.shade) bookOf(p, true).free(p); part(p); } };
  const tell = (k) => V.touch(k.x, k.y, k.z, k.r);      // something in a page of shadows came or went, here

  // ------------------------------------------------------------------ lists
  // The kin of one mesh in one material. at[pass][version] = { mesh, have: who is in it now, n }. Someone different from the rest is a kin of one.
  const join = (p) => { let K; if (p.k.own) K = kinOf(p, null, ''); else { let m = byGeo.get(p.geo); if (!m) byGeo.set(p.geo, m = new Map()); const key = p.mat.id + (p.take ? 'r' : ''); K = m.get(key); if (!K) m.set(key, K = kinOf(p, m, key)); } K.parts.push(p); p.kin = K; };
  const kinOf = (p, home, key) => {
    const g = p.geo, K = { geo: g, mat: p.mat, take: p.take, parts: [], at: [], next: [], home, key, like: home ? null : p.mesh, levels: C.levels?.(g, p.mat, p) || [{ geometry: g, error: 0, tris: C.source(g).tris }] }; kins.add(K);
    if (!g.userData.lent) { g.userData.lent = true; g.addEventListener('dispose', () => { for (const a of [...Object.values(g.attributes), g.index, ...K.levels.map((l) => l.index)]) a?.dispose?.(); }); } return K;      // (lists wear the model's corners in geometries of their own, so three has to be told that they go when the model goes)
  };
  const part = (p) => { const K = p.kin; if (!K) return; p.kin = null; K.parts.splice(K.parts.indexOf(p), 1); if (K.parts.length) return; for (const at of K.at) for (const L of at || []) if (L) going.push(shed(L.mesh)); if (!E.preparing) while (going.length) emptied(going.pop()); kins.delete(K); if (K.home) { K.home.delete(K.key); if (!K.home.size) byGeo.delete(K.geo); } };
  // The passes: the picture, and each map of shadows that is drawn. Each has lists of its own, for each sees others; and what was handed over for one is
  // still in the card's hands while the next is made up.
  const PICTURE = { id: 0, lists: [], pic: true, view: null }, passes = new WeakMap(); let ids = 1; const passOf = (key) => { if (!key) return PICTURE; let P = passes.get(key); if (!P) passes.set(key, P = { id: ids++, lists: [], pic: !!key.eye, view: key.eye ? PICTURE.view : { texel: 0.01 } }); return P; };
  const listAt = (K, P, l) => {
    const at = K.at[P.id] ||= []; if (at[l]) return at[l]; const lv = K.levels[l], m = listMesh(wear(lv), lv.material || K.mat, 1); if (K.like) { m.userData = K.like.userData; m.renderOrder = K.like.renderOrder; }      // (its own settings, whoever changes them)
    m.castShadow = !P.pic; m.receiveShadow = K.take; m.name = 'list'; return at[l] = { mesh: m, have: [], n: 0, lv, wrote: -1, stamp: 0 };
  };
  // a thing that is nearly too small to be drawn, drawn smaller still, about its foot (render/see.js: size)
  const small = (k, m, A, o) => { const g = k.g, b = k.box, x = b[0], y = b[1] - b[4], z = b[2]; for (let c = 0; c < 12; c++) A[o + c] = (c & 3) === 3 ? m[c] : m[c] * g; A[o + 12] = x + (m[12] - x) * g; A[o + 13] = y + (m[13] - y) * g; A[o + 14] = z + (m[14] - z) * g; A[o + 15] = m[15]; };
  // Whoever is in a list now, in order. Only what is new in its place, or has moved since the list was last written, is written.
  function write(L, next, near, pic) {
    const n = next.length, m = L.mesh, have = L.have; let M = m.instanceMatrix; if (M.count < n) { let c = M.count; while (c < n) c *= 2; M.dispose(); M = m.instanceMatrix = new Places(c); L.n = 0; }
    const A = M.array, W = pic && M.was && M.was.array.length === A.length ? M.was.array : null; let lo = 1e9, hi = -1, other = false;
    for (let i = 0; i < n; i++) {
      const p = next[i], k = p.k, same = i < L.n && have[i] === p, moved = k.moved > L.wrote;
      if (!same || moved || (pic && k.g !== k.gWas)) { if (pic && k.g < 1) small(k, p.now, A, i * 16); else A.set(p.now, i * 16); if (i < lo) lo = i; hi = i; if (!same) { have[i] = p; if (W) { W.set(moved && k.moved === frame ? p.was : p.now, i * 16); other = true; } } }
    }
    if (hi >= 0) { const v = Math.max(M.version, M.was ? M.was.version : 0) + 1; if (other) M.was.version = v; M.version = v + 1; told(M, lo * 16, (hi - lo + 1) * 16); }      // (three takes the copy's version from the list's after each draw, so the list's stays ahead)
    have.length = L.n = m.count = n; m.visible = true; L.wrote = frame; m.geometry.boundingSphere.center.set(near.x, near.y, near.z);      // (three draws what is near first, and asks this ball where a list is)
  }
  const shown = (s) => s !== null && s.on, none = (L) => { L.have.length = L.n = L.mesh.count = 0; L.mesh.visible = false; };
  C.fill = (key, who, fine = null) => {
    const P = passOf(key), { pic, view } = P, busy = []; stamp++;
    for (const k of who) for (const p of k.parts) {
      if (pic ? shown(p.page) : !p.cast || shown(p.shade)) continue; const K = p.kin, N = K.levels.length, next = K.next; if (K.stamp !== stamp) { K.stamp = stamp; K.near = k; busy.push(K); for (let l = 0; l < N; l++) if (next[l]) next[l].length = 0; else next[l] = []; } else if (pic && k.d < K.near.d) K.near = k;
      if (fine) view.texel = fine(k); next[N > 1 && C.pick ? C.pick(p, pic ? 0 : 1, view) : 0].push(p);
    }
    const now = []; for (const K of busy) { const N = K.levels.length, next = K.next; if (N > 1) C.thrift?.(K, next); for (let l = 0; l < N; l++) if (next[l].length) { const L = listAt(K, P, l); write(L, next[l], K.near, pic); L.stamp = stamp; now.push(L); } }
    for (const L of P.lists) if (L.stamp !== stamp) none(L); P.lists = now;
  };
  C.hand = (key, give) => { const L = passOf(key).lists; for (const l of L) { const c = l.mesh.geometry.boundingSphere.center; give(l.mesh, c.x, c.y, c.z); } return L.length; };

  // ------------------------------------------------------------------ pages
  const FULL = [['position', 3], ['normal', 3], ['color', 3], ['aux', 1]], FLAT = [['position', 3], ['normal', 3], ['color', 3], ['gloss', 2]], DARK = [['position', 3], ['aux', 1]];
  // (what a page of shadows is made of is never seen: only a shadow map looks at it. Kept to one side or both, as the thing itself is; and what sways, sways here too)
  const twoSided = (m) => (m.shadowSide ?? m.side) === THREE.DoubleSide;
  const shadeOf = (two) => { shades ||= [THREE.FrontSide, THREE.DoubleSide].map((side) => { const s = new THREE.MeshBasicNodeMaterial(); s.name = 'shade'; s.side = side; s.positionNode = mats.kit.positionNode || null; return s; }); return shades[two ? 1 : 0]; };
  const bookOf = (p, dark) => {
    const key = dark ? (twoSided(p.mat) ? 'shade both' : 'shade') + (sways(p.geo) ? ' sways' : '') : (p.flat ? 'plain' : p.mat.id) + (p.take ? 'r' : ''); let B = books.get(key);      // (what the wind stirs has pages of shadows to itself: a map of what stands still can be kept)
    if (!B) books.set(key, B = new Book(group, dark ? { names: DARK, material: shadeOf(twoSided(p.mat)), cast: true, receive: false, layer: MOVING_SHADOW, slot: 'shade', src: 'dark' } : { names: p.flat ? FLAT : FULL, material: p.flat ? plainly() : p.mat, cast: false, receive: p.take, layer: 0, slot: 'page', src: 'src' })); B.fixed = cutOf(B); return B;
  };
  // may its picture go into a page? (What is there many times over is better off in a list: a page holds every corner of every one.)
  const joins = (p) => {
    if (p.may === null) { const s = C.source(p.kin.levels[0].geometry), of = s.of; p.may = s.verts <= WHOLE && !!of.normal && (JOINS(p.mat) ? !!of.color && !!of.aux : PLAIN(p.mat)); if (p.may && !JOINS(p.mat)) { const m = p.mat; p.flat = { color: [m.color.r, m.color.g, m.color.b], gloss: [m.roughness, m.metalness] }; } }
    return p.may && !(p.kin.parts.length > 7 && p.kin.parts.length * C.source(p.geo).tris > WORTH); };
  const lay = (k) => { k.laid = true; for (const p of k.parts) if (joins(p)) { p.src = C.source(p.kin.levels[0].geometry); p.lv = null; bookOf(p, false).lay(p); } };
  const lift = (k) => { k.laid = false; for (const p of k.parts) if (p.page) bookOf(p, false).lift(p); };
  // the same for its shadow
  const shadeIt = (k) => { k.shaded = true; if (!SHADOWED) return; let more = false; for (const p of k.parts) { if (!p.cast) continue; const d = C.dark?.(p) || C.source(p.geo); if (d.verts > WHOLE) continue; if (p.shade && p.dark !== d) bookOf(p, true).free(p); if (!shown(p.shade)) more = true; p.dark = d; bookOf(p, true).lay(p); } if (more) tell(k); };
  const clearIt = (k) => { if (k.parts.some((p) => shown(p.shade))) tell(k); k.shaded = false; for (const p of k.parts) if (p.shade) bookOf(p, true).lift(p); };

  // ------------------------------------------------------------------ from where it is looked at (E.see decides who is seen; here it is asked which version of a thing will do)
  const picture = PICTURE.view = { kind: 'picture', eye: new THREE.Vector3(), px: 1000, P: new Float64Array(24) }, mat = new THREE.Matrix4(), fr = new THREE.Frustum(); C.views = [picture];      // px: how many pixels a metre is, a metre away
  function look(cam) { mat.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); fr.setFromProjectionMatrix(mat, renderer.coordinateSystem, cam.reversedDepth === true); fr.planes.forEach((q, i) => { picture.P[i * 4] = q.normal.x; picture.P[i * 4 + 1] = q.normal.y; picture.P[i * 4 + 2] = q.normal.z; picture.P[i * 4 + 3] = q.constant; }); picture.eye.setFromMatrixPosition(cam.matrixWorld); picture.px = E.canvas.height / (2 * Math.tan(cam.fov * Math.PI / 360)); }
  const near = (k) => { const P = picture.P, r = -k.r; for (let i = 0; i < 24; i += 4) if (P[i] * k.x + P[i + 1] * k.y + P[i + 2] * k.z + P[i + 3] < r) return false; return true; };

  // ------------------------------------------------------------------ once a frame
  const T = new THREE.Matrix4();
  // Has it really gone anywhere? A body that is let go of stirs for a step and is said to have moved: less than the hundredth of a millimetre is no movement.
  const stands = (k) => { if (k.fresh || k.e.turns) return false; const e = k.e.node.matrix.elements, p = k.parts[0], m = p.turned ? k.at : p.now; for (let i = 0; i < 16; i++) if (Math.abs(e[i] - m[i]) > (i > 11 ? 1e-5 : 2e-6)) return false; return true; };
  const part10 = new Float64Array(SIGHT);
  function put(k) {      // where it stands now, the box round it, and how far it went
    const M = k.e.node.matrix, e = M.elements, b = k.ball, turns = k.e.turns, B = k.box; let went = 0, x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity; if (k.parts[0].turned) (k.at ||= new Float32Array(16)).set(e);
    k.x = e[0] * b[0] + e[4] * b[1] + e[8] * b[2] + e[12]; k.y = e[1] * b[0] + e[5] * b[1] + e[9] * b[2] + e[13]; k.z = e[2] * b[0] + e[6] * b[1] + e[10] * b[2] + e[14]; k.r = b[3] * Math.max(Math.hypot(e[0], e[1], e[2]), Math.hypot(e[4], e[5], e[6]), Math.hypot(e[8], e[9], e[10])); k.moved = k.calm = frame;
    for (const p of k.parts) {
      if (!k.fresh) p.was.set(p.now); if (p.turned || turns) { if (turns) p.mesh.updateMatrix(); p.now.set(T.multiplyMatrices(M, p.mesh.matrix).elements); } else p.now.set(e); const n = p.now, w = p.was; if (k.fresh) w.set(n); else went = Math.max(went, Math.hypot(n[12] - w[12], n[13] - w[13], n[14] - w[14]) + k.r * Math.hypot(n[0] - w[0], n[1] - w[1], n[2] - w[2], n[4] - w[4], n[5] - w[5], n[6] - w[6], n[8] - w[8], n[9] - w[9], n[10] - w[10]));
      const q = part10; boxOf(n, p.lo, p.hi, q, 0); x0 = Math.min(x0, q[0] - q[3]); x1 = Math.max(x1, q[0] + q[3]); y0 = Math.min(y0, q[1] - q[4]); y1 = Math.max(y1, q[1] + q[4]); z0 = Math.min(z0, q[2] - q[5]); z1 = Math.max(z1, q[2] + q[5]);
    }
    B[0] = (x0 + x1) / 2; B[1] = (y0 + y1) / 2; B[2] = (z0 + z1) / 2; B[3] = (x1 - x0) / 2; B[4] = (y1 - y0) / 2; B[5] = (z1 - z0) / 2; B[6] = Math.min(Math.hypot(B[3], B[4], B[5]), k.r + Math.hypot(B[0] - k.x, B[1] - k.y, B[2] - k.z)); k.went += went;
  }
  C.update = (camera) => {
    if (going.length && !E.preparing) while (going.length) emptied(going.pop());      // (what went while shaders were being written: those that wait their turn there still ask for its corners)
    const on = !!tech.on('instances'); if (on !== live) { live = on; for (const k of known) if (on) enter(k); else leave(k); C.stats.on = on; }
    C.members.length = 0; if (!live || !world.visible) return; const t0 = performance.now(), eye = picture.eye; frame++; look(V.frozen || camera); if (C.epoch !== epoch) { epoch = C.epoch; again(); }
    for (const k of known) {
      const e = k.e, out = e.hidden === true, own = special(k); let turned = e.turns === true; if (e.rev !== k.rev) { k.rev = e.rev; turned ||= !stands(k); }
      if (k.shaded && (turned || out)) clearIt(k); if (k.laid && (turned || own || out)) lift(k); if (turned) put(k);
      if (own !== k.own) { k.own = own; for (const p of k.parts) { part(p); join(p); } }
      k.out = out; if (!(k.laid && k.shaded) && !out && !e.loose && (k.fresh || frame - k.calm >= REST)) { if (!k.laid && !own) lay(k); if (!k.shaded && !e.turns) shadeIt(k); } k.fresh = false; if (!out) k.d = Math.hypot(k.x - eye.x, k.y - eye.y, k.z - eye.z);
    }
    if (C.cut !== cut || C.shadeCut !== shadeCut) { cut = C.cut; shadeCut = C.shadeCut; for (const B of books.values()) { B.fixed = cutOf(B); B.cut = null; B.anew(); } } else if (frame % 8 === 0) for (const B of books.values()) if (B.join(B.fixed != null ? 1 : 5)) break;
    let left = C.budget; for (const B of books.values()) if (B.coming.length) { const t = performance.now(); B.flush(B.cast ? Infinity : Math.max(0, left)); left -= performance.now() - t; }
    // What lies in a page keeps its place there and changes its list of triangles, when it has to (what is out of view is left as it is). The rest is drawn from lists
    for (const k of known) {
      if (k.out) { k.loose = k.casts = false; continue; } let loose = false, casts = false; const sees = k.laid && C.pick && near(k);
      for (const p of k.parts) { const s = p.page; if (!shown(s)) loose = true; else if (sees && (s.level || p.kin.levels.length > 1)) { const l = p.kin.levels.length > 1 ? C.pick(p, 0, picture, true) : 0; if (l !== s.level) { if (l) s.page.relevel(s, p.kin.levels[l], l); else s.page.full(s, p); s.page.settle(); } } if (p.cast && !shown(p.shade)) casts = true; }
      k.loose = loose; k.casts = casts && SHADOWED; if (loose || k.casts) C.members.push(k);
    }
    if (frame - statAt > 20 || frame < 4) { statAt = frame; count(); } C.stats.ms += (performance.now() - t0 - C.stats.ms) * (frame < 5 ? 1 : 0.1);
  };
  // the versions a mesh has are others now (more were made, or their switch was turned): the lists are made again, and what is in the shadows' pages laid again
  const darker = (p) => p.shade && (C.dark?.(p) || C.source(p.geo)) !== p.dark, soon = (k) => { k.calm = Math.min(k.calm, frame - REST); };
  function again() { for (const k of known) for (const p of k.parts) part(p); for (const k of known) { let other = false; for (const p of k.parts) { p.lv = null; join(p); if (darker(p)) { bookOf(p, true).free(p); other = true; } if (p.page && p.src !== C.source(p.kin.levels[0].geometry)) { p.may = null; bookOf(p, false).free(p); k.laid = false; soon(k); } }      // (a page laid from other corners than its versions are made of would show a heap of splinters)
      if (other) { tell(k); k.shaded = false; soon(k); } } tidy(); }
  // the same for one mesh alone, whose simpler versions have just been made
  C.renew = (g) => {
    if (!live) return; const mine = [...kins].filter((K) => K.geo === g).flatMap((K) => K.parts); for (const p of mine) part(p);      // (all of them first: one that stayed behind would keep the old list, and call the others back to it)
    for (const p of mine) { p.lv = p.may = null; join(p); const k = p.k; if (p.page) { bookOf(p, false).free(p); k.laid = false; soon(k); } if (darker(p)) { bookOf(p, true).free(p); tell(k); k.shaded = false; soon(k); } } };
  // pages that are mostly holes, or that have become many small ones, are laid anew
  function tidy() { for (const B of books.values()) { if (B.fixed != null || !B.pages.length) continue; let held = 0, gone = 0; for (const P of B.pages) { held += P.V; gone += P.gone; } if (gone > held * 0.5 || B.pages.length > new Set(B.pages.map((P) => P.square)).size + 4) { B.cut = null; B.anew(); } } }
  // (what the picture of the last frame was made of here, and how many hand-overs it would have been one by one; the maps of shadows come and go, and are counted by render/see.js)
  function count() {
    const S = C.stats, twice = E.tier === 'minimal' || E.tier === 'low' ? 1 : 2; let lists = 0, inst = 0, tris = 0, pages = 0, one = 0;      // (twice: the picture is measured before it is drawn)
    for (const L of PICTURE.lists) { lists++; inst += L.n; tris += L.n * L.lv.tris; } for (const B of books.values()) if (!B.cast) for (const P of B.pages) if (P.mesh.visible) { const s = P.g.boundingSphere; if (near({ x: s.center.x, y: s.center.y, z: s.center.z, r: s.radius })) { pages++; tris += P.i / 3; } }
    for (const k of known) if (!k.out && near(k)) one += k.parts.length; Object.assign(S, { things: known.size, lists, pages, instances: inst, draws: (lists + pages) * twice, saved: Math.max(0, one - lists - pages) * twice, tris: Math.round(tris * twice) });
  }
  return C;
}

// The ground in tiles, drawn (engine/tiles.js says which tiles there are, and why they do not come apart). All of them are one mesh, handed over
// in one go: a row of places, each with room for one tile. A tile that comes is written into a free place; one that goes is folded up to a
// point. Which triangles there are never changes, so all that is sent to the graphics card is the corners of what is new.
//
//   const Q = createQuilt(E, T, { grain, far });      T: { heightAt(x, z), colour(x, z, h, ny) }
//   Q.update(x, z, most)      where the viewer is, and how many ms may be spent -> ms spent. A new layout is laid when all of it is made
//   Q.fill(x, z)              all of it now, however long it takes            Q.dispose()
//   Q.stats { tiles, coming, made }      Q.middle: round where the layout that is drawn was made     Q.grain: metres between corners of the finest tiles
//   Q.paint(colour)           its colours come from here from now on (the meadow's: grass/roam.js); what is laid already is made again, a little in each frame
//   Q.onMesh = (mesh) => ...  told of the mesh that is drawn, now and whenever there is another (a tile more than there was room for)
import { THREE } from './lib.js';
import { Fn, attribute, uniform, positionLocal, positionPrevious, smoothstep, length, mix, vec3 } from 'three/tsl';
import { N, CORNERS, cells, layout, tileOf, rings } from '../tiles.js';
import { toLinear } from './geometry.js';

export function createQuilt(E, T, o = {}) {
  const { world, mats } = E.three, opt = { grain: o.grain || 2, far: o.far || 2000 }, R = opt.rings = rings(opt), step = 8 * opt.grain / 2, middle = uniform(new THREE.Vector2(1e9, 1e9)), one = cells(), TRIS = one.length; let told = null, land = T, mesh = null, room = 0, free = [], next = null;
  const here = new Map(), S = { tiles: 0, coming: 0, made: 0 }, box = new THREE.Box3();
  // the land's own surface, whose corners slide towards the coarser tile's (low: that height, and from where to where)
  const mat = mats.ground.clone(); mat.name = 'tiles'; mat.positionNode = Fn((b) => { const p = positionLocal, low = attribute('low', 'vec3'), t = smoothstep(low.y, low.y.add(low.z), length(p.xz.sub(middle))), q = vec3(p.x, mix(p.y, low.x, t), p.z).toVar(); if (b.needsPreviousData?.()) positionPrevious.assign(q); return q; })();
  function make(n) {
    if (mesh) { world.remove(mesh); mesh.geometry.dispose(); } room = n; const g = new THREE.BufferGeometry(), at = (name, s, normal) => g.setAttribute(name, new THREE.BufferAttribute(new Float32Array(n * CORNERS * s), s, normal)); at('position', 3); at('normal', 3); at('color', 3); at('aux', 1); at('low', 3);
    const I = new Uint32Array(n * TRIS); for (let s = 0; s < n; s++) for (let i = 0; i < TRIS; i++) I[s * TRIS + i] = one[i] + s * CORNERS; g.setIndex(new THREE.BufferAttribute(I, 1)); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6); g.boundingBox = box;
    mesh = new THREE.Mesh(g, mat); mesh.name = 'tiles'; mesh.userData.whole = true; mesh.frustumCulled = false; mesh.castShadow = false; mesh.receiveShadow = true; mesh.matrixAutoUpdate = false; mesh.visible = !!o.visible || S.tiles > 0; world.add(mesh); free = []; for (let s = n - 1; s >= 0; s--) free.push(s); here.clear(); told?.(mesh);
  }
  const put = (name, s, data, size) => { const a = mesh.geometry.attributes[name]; a.array.set(data, s * CORNERS * size); a.addUpdateRange(s * CORNERS * size, CORNERS * size); a.needsUpdate = true; };
  const NONE = new Float32Array(CORNERS * 3);
  function lay(t) { const d = t.data, s = t.place = free.pop(), low = new Float32Array(CORNERS * 3), r = R[Math.min(t.l, R.length - 1)], last = t.l >= R.length - 1; for (let i = 0; i < CORNERS; i++) { low[i * 3] = d.low[i]; low[i * 3 + 1] = last ? 1e8 : r.from; low[i * 3 + 2] = last ? 1 : r.to - r.from; } put('position', s, d.position, 3); put('normal', s, d.normal, 3); put('color', s, d.color, 3); put('aux', s, d.cover, 1); put('low', s, low, 3); t.data = null; t.lo = d.lo; t.hi = d.hi; here.set(t.key, t); }
  const work = (t) => { t.by = land; t.data = tileOf(land, t, { last: t.l >= R.length - 1 }); finish(t); };
  // (worked out beside the page it has the land's own colours: where a meadow lies on it, it takes the meadow's)
  const recolour = (t) => { const { position: p, normal: n, color: c, cover } = t.data; for (let k = 0; k < CORNERS; k++) { const q = land.colour(p[k * 3], p[k * 3 + 2], p[k * 3 + 1], n[k * 3 + 1]); c[k * 3] = q[0]; c[k * 3 + 1] = q[1]; c[k * 3 + 2] = q[2]; cover[k] = q[3] || 0; } };
  const finish = (t) => { t.by = land; const c = t.data.color; for (let i = 0; i < c.length; i++) c[i] = toLinear(c[i]); S.made++; };
  // what a layout wants that is not there yet, the finest first
  const plan = (x, z) => { const L = layout(x, z, opt), want = new Set(L.map((t) => t.key)); return { x, z, want, need: L.filter((t) => !here.has(t.key)).sort((a, b) => a.l - b.l), i: 0 }; };
  // the new layout takes the old one's place, all at once, together with the middle that the corners slide by
  function commit(p) {
    for (const [k, t] of here) if (!p.want.has(k)) { here.delete(k); put('position', t.place, NONE, 3); free.push(t.place); } const more = p.need.reduce((a, t) => a + (here.has(t.key) ? 0 : 1), 0); if (free.length < more) { const keep = [...here.values()]; grow(keep, here.size + more); }
    for (const t of p.need) { const was = here.get(t.key); if (was) free.push(was.place); lay(t); } middle.value.set(p.x, p.z); S.tiles = here.size; S.coming = 0; mesh.visible = true;
  }
  // (room for more: a mesh of its own, larger, into which what is there is carried over)
  function grow(keep, n) { const old = mesh, from = old.geometry.attributes; const was = keep.map((t) => [t, t.place]); mesh = null; make(Math.ceil(n * 1.2)); for (const [t, s] of was) { t.place = free.pop(); for (const [name, size] of [['position', 3], ['normal', 3], ['color', 3], ['aux', 1], ['low', 3]]) put(name, t.place, from[name].array.subarray(s * CORNERS * size, (s + 1) * CORNERS * size), size); here.set(t.key, t); } world.remove(old); old.geometry.dispose(); }
  const meets = (t, b) => !b || (t.ix * t.size < b[2] && (t.ix + 1) * t.size > b[0] && t.iz * t.size < b[3] && (t.iz + 1) * t.size > b[1]);
  const Q = {
    // the land is another now, in a box [x0, z0, x1, z1] or (null) everywhere: what lies there is made again, a little in each frame, and takes the old one's place when all of it is there
    again(box) { if (!mesh) return; const p = plan(next ? next.x : middle.value.x, next ? next.z : middle.value.y), old = next?.box !== undefined ? next.box : false; p.box = !box || old === null ? null : old ? [Math.min(old[0], box[0]), Math.min(old[1], box[1]), Math.max(old[2], box[2]), Math.max(old[3], box[3])] : box; p.need = layout(p.x, p.z, opt).filter((t) => !here.has(t.key) || meets(t, p.box)).sort((a, b) => a.l - b.l); p.now = Array.isArray(p.box); next = p; },
    stats: S, middle: middle.value, grain: opt.grain, get mesh() { return mesh; }, here, set onMesh(f) { told = f; if (mesh) f?.(mesh); },
    paint(colour) { land = { ...T, heightAt: T.heightAt, colour }; if (!mesh) { next = null; return; } const p = plan(middle.value.x, middle.value.y); p.need = [...here.values()].map((t) => ({ l: t.l, ix: t.ix, iz: t.iz, size: t.size, key: t.key })).sort((a, b) => a.l - b.l); next = p; },
    update(x, z, most = 3) {
      const t0 = performance.now(); if (!mesh) { Q.fill(x, z); return performance.now() - t0; }
      if (!next && Math.hypot(x - middle.value.x, z - middle.value.y) > step) next = plan(x, z); if (!next) return 0;
      const A = next.now ? null : o.ahead?.(); if (A && !A.dead && !next.told) { next.told = true; for (const t of next.need) t.data = A.tile(t, t.l >= R.length - 1); } while (next.i < next.need.length) { const t = next.need[next.i]; if (next.told && !A?.dead) { t.data ||= A?.tile(t, t.l >= R.length - 1); if (!t.data) break; if (land !== T) recolour(t); finish(t); next.i++; } else { work(t); next.i++; } if (performance.now() - t0 > most) break; } S.coming = next.need.length - next.i; if (next.i >= next.need.length) { commit(next); next = null; } return performance.now() - t0;
    },
    fill(x, z) { for (const _ of Q.filling(x, z)); },
    *filling(x, z) { const p = plan(x, z); if (!mesh) make(Math.ceil(p.need.length * 1.25) + 8); let n = p.need.length; for (const t of p.need) { work(t); yield --n; } for (const t of p.need) if (t.by !== land) { work(t); yield 0; } commit(p); next = null; },      // (another colour may have been asked for meanwhile: paint)
    dispose() { if (mesh) { world.remove(mesh); mesh.geometry.dispose(); mesh = null; } mat.dispose(); here.clear(); },
  };
  return Q;
}

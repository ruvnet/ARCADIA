// Choosing on the graphics card (WebGPU): each blade of every listed square is worked out once a frame by compute (blade.js grow, move), what is there
// and in view is written down, and the drawing is told by the card itself how many there are (one indirect draw to each count of joints). On WebGL 2,
// which has no compute, each corner of each blade works its own blade out again in the vertex shader; the sums are the same ones.
//
//   const K = createPicker(E, S, { room, block, most, index });      // S: blade.js; room: blocks the list can hold, block: blades in each; most: blades that are kept at most; index: corners to a blade of each draw
//   K.run(L)          // once a frame, after the list is made: L.starts, L.blocks (list.js)
//   K.args            // for geometry.setIndirect(K.args, draw * 20)       K.open(n)  // inside the vertex shader: the n-th blade of this draw
//   await K.read()    // what is there now, for tests: { counts: [near, further, far], kept, at(k) -> { x, y, z, long, bend, ... } }
import { THREE, TSL } from '../render/lib.js';
import { LISTED } from './blade.js';
const { Fn, If, float, int, uint, vec2, vec3, vec4, uvec4, ivec2, uniform, textureLoad, storage, atomicAdd, instanceIndex, select, max, abs, clamp, length, dot, cos, normalize, packHalf2x16, unpackHalf2x16, packSnorm2x16, unpackSnorm2x16, floatBitsToUint, uintBitsToFloat } = TSL;

const WORDS = 3;      // of four whole numbers each: what is kept of a blade
const eight = (v) => { const q = clamp(v, 0, 1).mul(255).add(0.5); return uint(q.x).bitOr(uint(q.y).shiftLeft(uint(8))).bitOr(uint(q.z).shiftLeft(uint(16))).bitOr(uint(q.w).shiftLeft(uint(24))); };
const four = (u) => vec4(float(u.bitAnd(uint(255))), float(u.shiftRight(uint(8)).bitAnd(uint(255))), float(u.shiftRight(uint(16)).bitAnd(uint(255))), float(u.shiftRight(uint(24)))).div(255);

export function createPicker(E, S, o) {
  const { renderer } = E.three, { G, T, tab } = S, BLOCK = o.block, most = o.most, room = o.room * BLOCK, kept = new THREE.StorageBufferAttribute(new Uint32Array(most * WORDS * 4), 4), order = new THREE.StorageBufferAttribute(new Uint32Array(room), 1), args = new THREE.IndirectStorageBufferAttribute(new Uint32Array(16), 1), starts = uniform(new THREE.Vector3(0, 0, 0)), way = uniform(new THREE.Vector3(0, 0, -1)), wide = uniform(0.5);
  o.index.forEach((n, l) => { args.array[l * 5] = n; });
  const K = { args, bytes: kept.array.byteLength + order.array.byteLength + 64 }, W = storage(kept, 'uvec4', most * WORDS), O = storage(order, 'uint', room), N = storage(args, 'uint', 16).toAtomic();
  const run = Fn(() => {
    const n = instanceIndex.toInt().toVar(), block = n.div(int(BLOCK)).toVar(), k = n.mod(int(BLOCK)), e = textureLoad(T.list, ivec2(block.mod(int(LISTED)), block.div(int(LISTED)))).toVar(), b = S.move(S.grow(e.x, e.y, uint(e.z.add(float(k).mul(e.w)).add(0.5))));
    // (in view: within the cone round the way the eye looks, let out by a blade's length. The list has left out whole squares already)
    const to = b.root.sub(G.eye).toVar(), dist = max(length(to), 0.01), seen = dot(to, way).div(dist).greaterThan(wide.sub(float(1.2).div(dist))).or(dist.lessThan(2.5)).or(wide.lessThan(-1));
    If(b.keep.and(seen), () => {
      const i = atomicAdd(N.element(uint(15)), uint(1)).toVar();
      If(i.lessThan(uint(most)), () => {
        const at = i.mul(uint(WORDS)).toVar(), l = select(float(block).greaterThanEqual(starts.z), 2, select(float(block).greaterThanEqual(starts.y), 1, 0)).toInt().toVar(), from = select(l.equal(int(2)), starts.z, select(l.equal(int(1)), starts.y, starts.x)).toVar();
        W.element(at).assign(uvec4(floatBitsToUint(b.root.x), floatBitsToUint(b.root.y), floatBitsToUint(b.root.z), packHalf2x16(vec2(b.long, b.wide.mul(64)))));
        W.element(at.add(uint(1))).assign(uvec4(packHalf2x16(b.bend), packHalf2x16(b.curl), packSnorm2x16(b.face), eight(vec4(float(b.kind).add(b.head.mul(32)).add(b.bloom.mul(64)).div(255), b.laid, b.gust, b.thick.div(1.6)))));
        W.element(at.add(uint(2))).assign(uvec4(eight(vec4(b.tone.add(0.5), b.warm.add(0.5), b.dry, b.shade)), eight(vec4(b.comb.mul(0.5).add(0.5), clamp(b.off, -2, 2).mul(0.25).add(0.5))), packHalf2x16(b.slope), packHalf2x16(vec2(b.tall, b.more))));
        const slot = atomicAdd(N.element(uint(l.mul(int(5)).add(int(1)))), uint(1)).toVar(); O.element(uint(from).mul(uint(BLOCK)).add(slot)).assign(i);
      });
    });
  })().computeKernel([BLOCK]);
  const Wr = storage(kept, 'uvec4', most * WORDS).toReadOnly(), Or = storage(order, 'uint', room).toReadOnly(), first = S.first();
  K.open = () => (n) => {
    const at = Or.element(uint(first).mul(uint(BLOCK)).add(n)).mul(uint(WORDS)).toVar(), a = Wr.element(at).toVar(), b = Wr.element(at.add(uint(1))).toVar(), c = Wr.element(at.add(uint(2))).toVar(), lw = unpackHalf2x16(a.w).toVar(), f = four(b.w).toVar(), code = int(f.x.mul(255).add(0.5)).toVar(), kind = code.bitAnd(int(31)).toVar(), t = four(c.x).toVar(), g = four(c.y).toVar(), tm = unpackHalf2x16(c.w).toVar(), root = vec3(uintBitsToFloat(a.x), uintBitsToFloat(a.y), uintBitsToFloat(a.z)).toVar();
    const k0 = tab(kind, 0), k5 = tab(kind, 4).toVar(), dist = length(root.sub(G.eye)).toVar(), d = dist.mul(G.zoom).toVar();
    return { root, long: lw.x, wide: lw.y.div(64), taper: k0.w, bend: unpackHalf2x16(b.x).toVar(), curl: unpackHalf2x16(b.y).toVar(), face: normalize(unpackSnorm2x16(b.z)).toVar(), head: float(code.shiftRight(int(5)).bitAnd(int(1))), bloom: float(code.shiftRight(int(6)).bitAnd(int(1))), laid: f.y, gust: f.z, thick: f.w.mul(1.6), tone: t.x.sub(0.5).toVar(), warm: t.y.sub(0.5), dry: t.z.toVar(), shade: t.w, own: t.x, comb: g.xy.sub(0.5).mul(2), off: g.zw.sub(0.5).mul(4), slope: unpackHalf2x16(c.z).toVar(), tall: tm.x, more: tm.y,
      from: k5.y, headWide: k5.z, nod: k5.w, ...S.coat(tab(kind, 2).toVar(), tab(kind, 3).toVar()), px: dist.mul(G.px).toVar(), d };
  };
  K.run = (L, camera) => { for (let l = 0; l < 3; l++) args.array[l * 5 + 1] = 0; args.array[15] = 0; args.needsUpdate = true; if (!L.blocks) return; starts.value.set(L.starts[0], L.starts[1], L.starts[2]); const m = camera.matrixWorld.elements, h = Math.tan(camera.fov * Math.PI / 360), diag = Math.atan(h * Math.hypot(1, camera.aspect)); way.value.set(-m[8], -m[9], -m[10]).normalize(); wide.value = diag > 1.4 ? -2 : Math.cos(diag); renderer.compute(run, [L.blocks, 1, 1]); };
  K.read = async () => {
    const a = new Uint32Array(await renderer.getArrayBufferAsync(args)), w = new Uint32Array(await renderer.getArrayBufferAsync(kept)), f = new Float32Array(w.buffer), h = THREE.DataUtils.fromHalfFloat, n = Math.min(a[15], most), sn = (v) => Math.max(-1, (v << 16 >> 16) / 32767);
    return { counts: [a[1], a[6], a[11]], kept: n, at: (k) => { const p = k * WORDS * 4; return { x: f[p], y: f[p + 1], z: f[p + 2], long: h(w[p + 3] & 65535), wide: h(w[p + 3] >>> 16) / 64, bx: h(w[p + 4] & 65535), bz: h(w[p + 4] >>> 16), kx: h(w[p + 5] & 65535), kz: h(w[p + 5] >>> 16), fx: sn(w[p + 6]), fz: sn(w[p + 6] >>> 16), kind: w[p + 7] & 31, head: w[p + 7] >> 5 & 1, tall: h(w[p + 11] & 65535) }; } };
  };
  K.dispose = () => { run.dispose?.(); for (const a of [kept, order, args]) a.dispose(); };      // (the three lists are 15 MB on the card, and belong to no mesh: nobody else gives them back)
  void abs; void cos; return K;
}

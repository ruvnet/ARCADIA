// Big merged things (a belt of trees, the ground, a baked place, a meadow of grass) cut into pieces that lie together, so that what is
// out of view, or behind something, need not be drawn with the rest. The thing stays one thing, drawn in one go: its triangles are
// put in order piece by piece, once, and a list of those wanted just now is packed for the graphics card whenever the wanting
// changes. So a cut costs the page no more hand-overs than it had.
//
//   const C = cut(geometry, { cell, most });       // null where it is not worth it
//   C.n, C.B (the pieces' boxes in the thing's own space, as render/sight.js keeps them: middle, half sizes)
//   const L = C.list();  L.geometry;  L.want(mask, near)      // mask[i] truthy: piece i. -> triangles wanted; L.geometry then draws those (and maybe some of near)
//   C.dispose()                                    // the lists; the geometry it was cut from is its owner's
//
//   const G = sow(inst, stride, count, { cell });  // grass: instances put in order by square. G.pack(share, into) -> how many were packed
import { THREE } from './lib.js';

export const LEAST = 6000;      // triangles: what is smaller than this is drawn whole

// the pieces: a grid over the ground of squares `cell` metres across (as many as would make about `most` of them, if it is not said)
export function cut(g, o = {}) {
  const P = g.attributes?.position, ix = g.index, T = P ? (ix ? ix.count : P.count) / 3 | 0 : 0; if (T < (o.least ?? LEAST) || g.isInstancedBufferGeometry || g.drawRange.start !== 0 || g.drawRange.count !== Infinity || g.groups.length) return null;
  const I = ix ? ix.array : null, plain = !P.isInterleavedBufferAttribute && P.itemSize === 3 && P.array instanceof Float32Array && !P.normalized, A = plain ? P.array : new Float32Array(P.count * 3);
  if (!plain) for (let i = 0; i < P.count; i++) { A[i * 3] = P.getX(i); A[i * 3 + 1] = P.getY(i); A[i * 3 + 2] = P.getZ(i); }
  const at = I ? (k) => I[k] * 3 : (k) => k * 3; let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  const mid = new Float32Array(T * 2); for (let t = 0; t < T; t++) { const a = at(t * 3), b = at(t * 3 + 1), c = at(t * 3 + 2), x = (A[a] + A[b] + A[c]) / 3, z = (A[a + 2] + A[b + 2] + A[c + 2]) / 3; mid[t * 2] = x; mid[t * 2 + 1] = z; if (x < x0) x0 = x; if (x > x1) x1 = x; if (z < z0) z0 = z; if (z > z1) z1 = z; }
  // (a few triangles far out, the land beyond a floor, must not make the squares under everything else huge: the size is taken from where nine tenths of them lie)
  const inner = (c) => { const s = new Float32Array(Math.min(T, 2048)), step = T / s.length; for (let k = 0; k < s.length; k++) s[k] = mid[Math.floor(k * step) * 2 + c]; s.sort(); return s[Math.floor(s.length * 0.95)] - s[Math.floor(s.length * 0.05)]; };
  const cell = o.cell || Math.max(o.finest ?? 6, Math.sqrt(Math.max(1, inner(0)) * Math.max(1, inner(1)) / ((o.most ?? 96) * 0.8))), nx = Math.min(256, Math.floor((x1 - x0) / cell) + 1), nz = Math.min(256, Math.floor((z1 - z0) / cell) + 1); if (nx * nz < 2) return null;
  const cellOf = (t) => Math.max(0, Math.min(nx - 1, Math.floor((mid[t * 2] - x0) / cell))) + nx * Math.max(0, Math.min(nz - 1, Math.floor((mid[t * 2 + 1] - z0) / cell)));      // (never below the first: the middles are kept in 32 bits, and the least of them may have been rounded down)
  // counted, then put in order; squares walked to and fro, so that neighbours in the list lie together
  const size = new Uint32Array(nx * nz); for (let t = 0; t < T; t++) size[cellOf(t)]++; const name = new Int32Array(nx * nz).fill(-1), start = [], count = []; let sum = 0;
  for (let j = 0; j < nz; j++) for (let k = 0; k < nx; k++) { const q = (j & 1 ? nx - 1 - k : k) + j * nx; if (!size[q]) continue; name[q] = start.length; start.push(sum); count.push(size[q]); sum += size[q]; }
  const n = start.length; if (n < 2) return null; const wide = P.count > 65535 ? Uint32Array : Uint16Array, order = new wide(T * 3), next = start.slice(), B = new Float64Array(n * 6), lo = new Float32Array(n * 3).fill(Infinity), hi = new Float32Array(n * 3).fill(-Infinity);
  for (let t = 0; t < T; t++) { const p = name[cellOf(t)], w = next[p]++ * 3; for (let v = 0; v < 3; v++) { const k = I ? I[t * 3 + v] : t * 3 + v, a = k * 3; order[w + v] = k; for (let c = 0; c < 3; c++) { const s = A[a + c]; if (s < lo[p * 3 + c]) lo[p * 3 + c] = s; if (s > hi[p * 3 + c]) hi[p * 3 + c] = s; } } }
  for (let p = 0; p < n; p++) for (let c = 0; c < 3; c++) { B[p * 6 + c] = (lo[p * 3 + c] + hi[p * 3 + c]) / 2; B[p * 6 + 3 + c] = (hi[p * 3 + c] - lo[p * 3 + c]) / 2; }
  if (!g.boundingSphere) g.computeBoundingSphere(); const lists = [];
  const C = { n, B, T, cell, from: g, start, count,
    // one list of pieces for the card, with the vertices everybody shares. Its order is the whole's where the whole is wanted
    list() {
      const to = new THREE.BufferGeometry(); for (const [k, a] of Object.entries(g.attributes)) to.setAttribute(k, a); for (const [k, a] of Object.entries(g.morphAttributes)) to.morphAttributes[k] = a; to.morphTargetsRelative = g.morphTargetsRelative;
      const ia = new THREE.BufferAttribute(new wide(T * 3), 1); to.setIndex(ia);      // (not marked as one that changes: three would send all of it again in every pass)
      to.boundingSphere = g.boundingSphere; to.boundingBox = g.boundingBox; to.setDrawRange(0, 0); to.name = g.name;
      const had = new Uint8Array(n); let tris = -1;
      const L = { geometry: to, get tris() { return tris; },
        // near: pieces that are nearly wanted. The list is made with them in it and then left alone for as long as it holds all that is wanted and not much more:
        // a camera that turns brings another piece into view in almost every frame, and each new list is sent to the card whole
        want(mask, near = null) {
          let t = 0, holds = tris >= 0; for (let p = 0; p < n; p++) if (mask[p]) { t += count[p]; if (!had[p]) holds = false; } if (holds && (near ? tris <= t * 1.3 + 2500 : tris === t)) return t;
          let w = 0; tris = 0; for (let p = 0; p < n; p++) { const on = mask[p] || (near && near[p]) ? 1 : 0; had[p] = on; if (on) tris += count[p]; }
          for (let p = 0; p < n;) { if (!had[p]) { p++; continue; } let q = p, m = 0; while (q < n && had[q]) m += count[q++]; ia.array.set(order.subarray(start[p] * 3, (start[p] + m) * 3), w); w += m * 3; p = q; }
          to.setDrawRange(0, w); if (w) { ia.clearUpdateRanges(); ia.addUpdateRange(0, w); ia.needsUpdate = true; } L.changes++; return t;
        }, changes: 0 };
      lists.push(L); return L;
    },
    dispose() { for (const L of lists) L.geometry.dispose(); lists.length = 0; } };
  return C;
}

// Grass: instances of one tuft (stride numbers each, x y z first, height fourth), put in order by square. Inside a square they are in no
// order, so any first part of them is a fair sample of it: that is how a far square is thinned.
export function sow(inst, stride, count, o = {}) {
  const cell = o.cell || 12, squares = new Map(); for (let i = 0; i < count; i++) { const k = i * stride, key = Math.floor(inst[k] / cell) + ',' + Math.floor(inst[k + 2] / cell); let s = squares.get(key); if (!s) squares.set(key, s = []); s.push(i); }
  const n = squares.size, all = new Float32Array(count * stride), start = new Uint32Array(n + 1), B = new Float64Array(n * 6); let p = 0, w = 0;
  for (const s of squares.values()) { const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity]; start[p] = w;
    for (const i of s) { const k = i * stride; all.set(inst.subarray(k, k + stride), w * stride); w++; for (let c = 0; c < 3; c++) { const v = inst[k + c]; if (v < lo[c]) lo[c] = v; if (v > hi[c]) hi[c] = v; } hi[1] = Math.max(hi[1], inst[k + 1] + inst[k + 3]); }
    const out = o.out ?? 0.9; for (let c = 0; c < 3; c++) { B[p * 6 + c] = (lo[c] + hi[c]) / 2; B[p * 6 + 3 + c] = (hi[c] - lo[c]) / 2 + (c === 1 ? 0.15 : out); } p++; }      // (a tuft leans, and is blown about: its square is that much wider)
  start[n] = w; const had = new Float32Array(n).fill(-1); let packed = -1;
  return { n, B, count, start,
    // share[i]: how much of square i is wanted, 0 to 1. into: the numbers the card is given. -> how many, or -1 where nothing has changed
    // near: as share, for the squares just out of view as well: packed with the rest, so that the next frames find them there (as for pieces above)
    pack(share, into, near = null) {
      let holds = packed >= 0, need = 0; for (let i = 0; i < n; i++) { need += (start[i + 1] - start[i]) * share[i]; if (near ? share[i] > had[i] + 0.04 : had[i] !== share[i]) holds = false; } if (holds && (!near || packed <= need * 1.3 + 400)) return -1; packed = 0;
      for (let i = 0; i < n; i++) { const k = had[i] = near ? Math.max(share[i], near[i]) : share[i]; if (!(k > 0)) continue; const m = Math.ceil((start[i + 1] - start[i]) * Math.min(1, k)); into.set(all.subarray(start[i] * stride, (start[i] + m) * stride), packed * stride); packed += m; } return packed;
    }, get packed() { return packed; }, forget() { had.fill(-1); packed = -1; } };
}

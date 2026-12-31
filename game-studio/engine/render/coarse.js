// A thing as a map of shadows can show it. Somebody modelled in seventy-eight thousand triangles throws a shadow that covers a few
// thousand pixels of a lantern's map: most of the triangles fall between the pixels, and all of them are handled again for every map.
// So for a map the corners that lie within one of its pixels of each other are taken as one, and the triangles that shrink to nothing
// are left out. The corners themselves stay where they are, shared with the thing: a simpler version is only a shorter list of them,
// so it bends, sways and turns exactly as the thing does. (Corners gathered by the squares of a grid: J. Rossignac and P. Borrel, 1993.)
//
//   coarse(geometry, cell, limbs) -> { geometry, tris } or null where it would save too little
//     cell: how far apart corners may lie and still be taken as one, in the thing's own measure. limbs: keep the corners of different
//     joints apart (somebody's legs must not be sewn together because they stood close when they were modelled)
import { THREE } from './lib.js';

export function coarse(g, cell, limbs = false) {
  const P = g.attributes?.position, ix = g.index, T = P ? Math.floor((ix ? ix.count : P.count) / 3) : 0; if (!T || g.isInstancedBufferGeometry || g.groups.length || g.drawRange.start !== 0 || g.drawRange.count !== Infinity) return null;
  const n = P.count, J = limbs ? g.attributes.skinIndex : null, W = limbs ? g.attributes.skinWeight : null, cap = 1 << Math.ceil(Math.log2(n * 2 + 2)), slot = new Int32Array(cap).fill(-1), of = new Int32Array(n), k1 = 1 / cell, S = new Float64Array(n * 4), C = new Int32Array(n * 4);      // S: sums of the corners in a square (3) and how many; C: the square (3) and the joint
  const X = new Float32Array(n * 3); for (let i = 0; i < n; i++) { X[i * 3] = P.getX(i); X[i * 3 + 1] = P.getY(i); X[i * 3 + 2] = P.getZ(i); }
  let m = 0; for (let i = 0; i < n; i++) {
    const x = Math.floor(X[i * 3] * k1), y = Math.floor(X[i * 3 + 1] * k1), z = Math.floor(X[i * 3 + 2] * k1); let j = 0; if (J) { let w = -1; for (let q = 0; q < 4; q++) { const v = W.getComponent(i, q); if (v > w) { w = v; j = J.getComponent(i, q); } } }
    let h = (Math.imul(x, 73856093) ^ Math.imul(y, 19349663) ^ Math.imul(z, 83492791) ^ Math.imul(j, 2654435761 | 0)) & (cap - 1); for (;;) { const c = slot[h]; if (c < 0) { slot[h] = m; C[m * 4] = x; C[m * 4 + 1] = y; C[m * 4 + 2] = z; C[m * 4 + 3] = j; S[m * 4] = X[i * 3]; S[m * 4 + 1] = X[i * 3 + 1]; S[m * 4 + 2] = X[i * 3 + 2]; S[m * 4 + 3] = 1; of[i] = m++; break; } if (C[c * 4] === x && C[c * 4 + 1] === y && C[c * 4 + 2] === z && C[c * 4 + 3] === j) { of[i] = c; S[c * 4] += X[i * 3]; S[c * 4 + 1] += X[i * 3 + 1]; S[c * 4 + 2] += X[i * 3 + 2]; S[c * 4 + 3]++; break; } h = (h + 1) & (cap - 1); }
  }
  // each square is stood for by the corner nearest to the middle of its corners
  const best = new Int32Array(m).fill(-1), far = new Float32Array(m).fill(Infinity); for (let i = 0; i < n; i++) { const c = of[i], q = S[c * 4 + 3], x = X[i * 3] - S[c * 4] / q, y = X[i * 3 + 1] - S[c * 4 + 1] / q, z = X[i * 3 + 2] - S[c * 4 + 2] / q, d = x * x + y * y + z * z; if (d < far[c]) { far[c] = d; best[c] = i; } }
  const I = ix ? ix.array : null, out = new (n > 65535 ? Uint32Array : Uint16Array)(T * 3), room = 1 << Math.ceil(Math.log2(T * 2 + 2)), had = new Int32Array(room).fill(-1), tri = new Int32Array(T * 3); let w = 0;
  for (let t = 0; t < T; t++) {
    let a = of[I ? I[t * 3] : t * 3], b = of[I ? I[t * 3 + 1] : t * 3 + 1], c = of[I ? I[t * 3 + 2] : t * 3 + 2]; if (a === b || b === c || a === c) continue;
    if (b < a && b < c) { const s = a; a = b; b = c; c = s; } else if (c < a && c < b) { const s = c; c = b; b = a; a = s; }      // (turned so that the least comes first: the same triangle twice is found, one that faces the other way is another)
    let h = (Math.imul(a, 73856093) ^ Math.imul(b, 19349663) ^ Math.imul(c, 83492791)) & (room - 1), k = 0; for (; (k = had[h]) >= 0; h = (h + 1) & (room - 1)) if (tri[k] === a && tri[k + 1] === b && tri[k + 2] === c) break; if (k >= 0) continue;
    had[h] = w; tri[w] = a; tri[w + 1] = b; tri[w + 2] = c; out[w++] = best[a]; out[w++] = best[b]; out[w++] = best[c];
  }
  if (w > T * 3 * 0.7) return null; const to = new THREE.BufferGeometry(); for (const [k, a] of Object.entries(g.attributes)) to.setAttribute(k, a); for (const [k, a] of Object.entries(g.morphAttributes)) to.morphAttributes[k] = a; to.morphTargetsRelative = g.morphTargetsRelative;
  to.setIndex(new THREE.BufferAttribute(out.slice(0, w), 1)); to.boundingSphere = g.boundingSphere; to.boundingBox = g.boundingBox; to.name = g.name; to.userData = g.userData; return { geometry: to, tris: w / 3 };
}

// The work of growing, as messages: the same in a worker (worker.js) and in the page itself. What is asked for is a plain object, what comes
// back is numbers in typed arrays, ready for the graphics card and light to hand over.
//
//   work({ do: 'tree', doc, level, most })   -> { wood, leaves, tall, wide, r, from }     from: up to 300 places a petal can let go from
//   work({ do: 'far', doc, size, pic })  -> the tree's picture of itself (picture.js)
//   work({ do: 'sheet', species, season, size })   work({ do: 'bark', kind, size })
import { growTree, dress } from './tree.js';
import { leafage } from './pictures.js';
import { bark } from './bark.js';
import { picture } from './picture.js';

// A mesh in as few bytes as it takes: 28 to a corner of a leaf, 32 to one of the wood
export function packed(M, leafy) {
  const n = M.count, normal = new Int8Array(n * 4), flex = new Uint8Array(n * 4), look = new Uint8Array(n * 4), uv = leafy ? new Uint16Array(n * 2) : Float32Array.from(M.uv), unit = (v) => (v <= 0 ? 0 : v >= 1 ? 255 : Math.round(v * 255));
  for (let i = 0; i < n; i++) { for (let k = 0; k < 3; k++) normal[i * 4 + k] = Math.round(Math.max(-1, Math.min(1, M.normal[i * 3 + k])) * 127); for (let k = 0; k < 4; k++) { flex[i * 4 + k] = unit(M.flex[i * 4 + k]); look[i * 4 + k] = k === 3 ? Math.round(M.look[i * 4 + 3] * 60) : unit(M.look[i * 4 + k]); } if (leafy) { uv[i * 2] = Math.round(Math.max(0, Math.min(1, M.uv[i * 2])) * 65535); uv[i * 2 + 1] = Math.round(Math.max(0, Math.min(1, M.uv[i * 2 + 1])) * 65535); } }
  return { position: Float32Array.from(M.position), normal, uv, flex, look, index: n > 65535 ? Uint32Array.from(M.index) : Uint16Array.from(M.index), count: n, triangles: M.triangles };
}
const held = new Map(), grownOf = (doc) => { const key = JSON.stringify(doc); let T = held.get(key); if (!T) { T = growTree(doc); held.set(key, T); if (held.size > 3) held.delete(held.keys().next().value); } return T; };

export function work(m) {
  if (m.do === 'sheet') return leafage(m.species, m.season, m.size);
  if (m.do === 'bark') return bark(m.kind, m.size);
  const T = grownOf(m.doc);
  if (m.do === 'far') { const G = dress(T, { level: 1 }), leafy = G.leaves && G.leaves.count; return picture(T, G, { size: m.size, veil: !!T.L?.bare, leaf: leafy ? leafage(T.S.id, T.doc.season, m.pic || 512) : null, bark: bark(T.S.bark.is, 256) }); }
  const G = dress(T, { level: m.level, most: m.most ?? undefined }), P = T.places || [], n = Math.min(300, P.length), from = new Float32Array(n * 3); for (let i = 0; i < n; i++) { const p = P[Math.floor((i + 0.5) * P.length / n)].p; from.set(p, i * 3); }
  if (!n && G.leaves) { const q = G.leaves.position, all = q.length / 3, k = Math.min(300, all), f = new Float32Array(k * 3); for (let i = 0; i < k; i++) { const j = Math.floor((i + 0.5) * all / k) * 3; f.set([q[j], q[j + 1], q[j + 2]], i * 3); } return done(T, G, f); }
  return done(T, G, from);
}
function done(T, G, from) {
  let r = 0; const mid = T.tall / 2; for (const M of [G.wood, G.leaves]) if (M) for (let i = 0; i < M.position.length; i += 3) r = Math.max(r, Math.hypot(M.position[i], M.position[i + 1] - mid, M.position[i + 2])); return { wood: packed(G.wood, false), leaves: G.leaves && G.leaves.count ? packed(G.leaves, true) : null, tall: T.tall, wide: T.wide, r, from };
}
// what can be handed over without a copy (a picture is kept where it was made, so it is copied)
export const handed = (m, r) => (m.do !== 'tree' ? [] : [r.wood, r.leaves].filter(Boolean).flatMap((M) => [M.position.buffer, M.normal.buffer, M.uv.buffer, M.flex.buffer, M.look.buffer, M.index.buffer]).concat(r.from.buffer));

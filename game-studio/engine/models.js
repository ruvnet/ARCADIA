// Models made in the studio, as the rest of the engine meets them. A world keeps each as a document (model/: shapes, booleans,
// colours); building one into a mesh and a collider takes a tenth of a second or so, so what was built is kept and handed out
// again while the document stays the same. Nothing here draws: the same code serves the browser, the tests and the bot.
//
//   built(doc)        -> { mesh, def, bounds, stats, problems, ids }     (model/build.js), from the cache when it can
//   kindOf(id, doc)   -> the catalog entry for the kind "model:<id>"
import { buildSteps } from './model/index.js';
import { atOnce } from './steps.js';

const kept = new Map();                                              // the document as text (and how it was asked for) -> what was built
// What was built is made ready to stand in a world.
// 1. A model stands on y = 0, but a rounded base often dips a millimetre or two under it (or stops short of it). A thing set down so
//    would start a little inside the ground and be thrown out. So the whole thing, mesh and collider, is moved to stand exactly on 0
//    when it is off by only a little (more than that was meant: a lamp that hangs, a sign on a post set into the ground).
// 2. A hull is made of a few dozen corners taken greedily, and a round base may get only two or three of them, on one side, so the
//    thing rocks or falls over. The base is made flat and whole: corners within a little of the lowest are brought down to it, and
//    the outline of the model's own underside (its furthest point in each of eight directions) is added. Tops are made flat too.
function seat(b) {
  const c = b.def?.collider, P = b.mesh.position, tall = b.bounds.size[1], off = -b.bounds.min[1];
  if (off !== 0 && Math.abs(off) <= Math.max(0.01, tall * 0.04)) {
    for (let i = 1; i < P.length; i += 3) P[i] += off;
    b.bounds = { ...b.bounds, min: [b.bounds.min[0], 0, b.bounds.min[2]], max: [b.bounds.max[0], b.bounds.max[1] + off, b.bounds.max[2]], center: [b.bounds.center[0], b.bounds.center[1] + off, b.bounds.center[2]] };
    if (b.def?.center) b.def.center = [b.def.center[0], b.def.center[1] + off, b.def.center[2]];
    const lift = (q) => { if (q.center) q.center = [q.center[0], q.center[1] + off, q.center[2]]; if (q.parts) q.parts.forEach(lift); if (q.hulls) q.hulls = q.hulls.map((pts) => { const o = Float32Array.from(pts); for (let i = 1; i < o.length; i += 3) o[i] += off; return o; }); };
    if (c) lift(c);
  }
  if (!c || c.type !== 'hulls') return;
  const low = b.bounds.min[1], eps = Math.max(0.003, Math.min(0.02, tall * 0.035)), N = 8, far = new Float64Array(N).fill(-Infinity), at = new Float64Array(N * 2);
  for (let i = 0; i < P.length; i += 3) if (P[i + 1] < low + eps) for (let d = 0; d < N; d++) { const a = d / N * Math.PI * 2, v = P[i] * Math.cos(a) + P[i + 2] * Math.sin(a); if (v > far[d]) { far[d] = v; at[d * 2] = P[i]; at[d * 2 + 1] = P[i + 2]; } }
  c.hulls = c.hulls.map((pts) => {
    let lo = Infinity, x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity; for (let i = 0; i < pts.length; i += 3) { lo = Math.min(lo, pts[i + 1]); x0 = Math.min(x0, pts[i]); x1 = Math.max(x1, pts[i]); z0 = Math.min(z0, pts[i + 2]); z1 = Math.max(z1, pts[i + 2]); }
    // a top is made flat the same way: what is set down on a table must find a table top, not the facets of one
    let hi = -Infinity; for (let i = 1; i < pts.length; i += 3) hi = Math.max(hi, pts[i]);
    const out = Array.from(pts), cap = Math.max(0.003, Math.min(0.012, tall * 0.02)); let flat = 0; for (let i = 1; i < out.length; i += 3) if (out[i] > hi - cap) flat++;
    if (flat >= 4) for (let i = 1; i < out.length; i += 3) if (out[i] > hi - cap) out[i] = hi;      // four or more corners up there: it is a face, not a point or a ridge
    if (lo > low + eps) return Float32Array.from(out);                                       // this piece does not reach the ground
    for (let i = 1; i < out.length; i += 3) if (out[i] < lo + eps) out[i] = low;
    // the underside's outline is added only where the base falls short of it (a box's base is already whole, and more corners along
    // its edges would only give the physics a worse shape), and only where this piece already stands
    for (let d = 0; d < N; d++) {
      const x = at[d * 2], z = at[d * 2 + 1], a = d / N * Math.PI * 2; if (far[d] === -Infinity || x < x0 - 1e-4 || x > x1 + 1e-4 || z < z0 - 1e-4 || z > z1 + 1e-4) continue;
      let have = -Infinity; for (let i = 0; i < out.length; i += 3) if (out[i + 1] === low) have = Math.max(have, out[i] * Math.cos(a) + out[i + 2] * Math.sin(a));
      if (have < far[d] - Math.max(0.004, Math.abs(far[d]) * 0.2)) out.push(x, low, z);
    }
    return Float32Array.from(out);
  });
}
export const built = (doc, opts) => atOnce(building(doc, opts));
// (the same in small pieces, steps.js: what it hands back is how far along it is, 0 to 1)
export function* building(doc, opts = {}) {
  const key = `${opts.detail || 'final'}|${opts.rig ? 'rig' : ''}|${JSON.stringify(doc)}`; let b = kept.get(key);
  if (!b) { b = yield* buildSteps(doc, opts); seat(b); kept.set(key, b); if (kept.size > 96) kept.delete(kept.keys().next().value); }
  return b;
}
export const MODEL = 'model:';
export const kindOf = (id, doc) => ({ label: doc.name || 'Model', group: 'Made here', body: 'dynamic', params: {}, scalable: true, model: id, thumb: null });

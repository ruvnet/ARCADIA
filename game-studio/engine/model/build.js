// Document in, mesh out. This is the one door the rest of the studio uses:
//
//   buildModel(doc, opts) -> { mesh, def, bounds, stats, problems, ids, rig }
//     mesh    { position, normal, color (linear rgb), surface (roughness, metalness, glow, finish number): Float32Array;
//               shape: Uint16Array (index into ids of the shape that owns each vertex most); index: Uint32Array;
//               skinIndex: Uint16Array and skinWeight: Float32Array (4 a vertex), when opts.rig was given }
//     def     what the physics needs, in the house form: { label, size, mass, friction, restitution, collider, volume, center }
//     bounds  { min, max, size, center }
//     stats   { triangles, vertices, ms, cells, evals, detail (the cell size really used), grid, ... }
//     problems  plain sentences about anything mended or coarsened: [{ id, path, message }]
//   opts: detail 'final' (the model's own setting) | 'draft' (cells twice as large, quick) | a cell size in metres;
//         rig, rootBone, spans (skin.js);  collider: false to skip it;  maxCells;  only: a shape's id, to build that shape alone
//   buildModelAsync(doc, { ...opts, signal, onProgress, slice }) -> a promise of the same, the work done in slices
//   pickShape(doc, origin, dir, maxDist) -> { id, point, normal, dist } | null
//
// The same document always gives the same bytes: nothing here is random, and nothing depends on the order work was sliced in.
import { repairModel } from './model.js';
import { compileModel, evalDist, evalAttr } from './sdf.js';
import { meshSteps } from './mesher.js';
import { gradient } from './grid.js';
import { skin } from './skin.js';
import { makeCollider } from './collider.js';

const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());
const r5 = (v) => +v.toFixed(5);

// the work as a generator: yields how far along it is (0..1) and returns the result. Both builds below run it; only the pauses differ.
export function* buildSteps(doc, opts = {}) {
  const t0 = now(), { doc: D, problems } = repairModel(doc), C = compileModel(D, { only: opts.only }), S = D.settings;
  for (const p of C.problems) problems.push(p);
  const draft = opts.detail === 'draft', cell = typeof opts.detail === 'number' && opts.detail > 0 ? opts.detail : S.detail * (draft ? 2 : 1);
  if (C.empty && !problems.some((p) => /nothing is added/.test(p.message))) problems.push({ id: 'model', path: 'shapes', message: D.shapes.length ? 'nothing is added: a model needs at least one shape that is shown and set to "add"' : 'the model has no shapes yet' });
  const built = yield* meshSteps(C, { cell, crease: S.crease, maxCells: opts.maxCells, exact: opts.exact ?? !draft });
  try {
    for (const p of built.problems) problems.push(p);
    // a part hardly thicker than one cell cannot be meshed well: say so once a shape (not for a draft, which is coarse on purpose)
    if (!draft) { const told = new Set(), h = built.stats.detail; for (let i = 0; i < C.n; i++) { const s = D.shapes[C.iShape[i]]; if (C.paints[i] || C.iOp[i] === 3 || !(C.thin[i] > 0) || C.thin[i] >= 1.2 * h || told.has(s.id)) continue; told.add(s.id);
      problems.push({ id: s.id, path: 'p', message: `"${s.name}" is only ${+C.thin[i].toPrecision(2)} m thick, hardly more than one cell at a detail of ${+h.toPrecision(2)} m: it may come out ragged or not at all. Make the model's detail finer (a smaller number) or the shape thicker` }); } }
    const P = built.position, nV = P.length / 3, min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < nV * 3; i += 3) { const x = P[i], y = P[i + 1], z = P[i + 2]; if (x < min[0]) min[0] = x; if (x > max[0]) max[0] = x; if (y < min[1]) min[1] = y; if (y > max[1]) max[1] = y; if (z < min[2]) min[2] = z; if (z > max[2]) max[2] = z; }
    if (!nV) { min.fill(0); max.fill(0); }
    const bounds = { min: min.map(r5), max: max.map(r5), size: [0, 1, 2].map((k) => r5(max[k] - min[k])), center: [0, 1, 2].map((k) => r5((min[k] + max[k]) / 2)) };
    const mesh = { position: built.position, normal: built.normal, color: built.color, surface: built.surface, shape: built.shape, index: built.index };
    if (opts.rig && Array.isArray(opts.rig.bones)) { const sk = skin(opts.rig, C, built, { rootBone: opts.rootBone, spans: opts.spans }); mesh.skinIndex = sk.skinIndex; mesh.skinWeight = sk.skinWeight; for (const p of sk.problems) problems.push(p); }
    yield 0.98;
    const t1 = now(), col = makeCollider(C, built, opts.collider === false ? 'none' : S.collider, bounds, draft);      // (a draft is not worth cutting into several hulls)
    const def = { label: D.name, size: bounds.size, mass: +(S.mass > 0 ? S.mass : Math.max(0.001, col.volume * S.density)).toPrecision(5), friction: S.friction, restitution: S.restitution, ...(S.spin >= 0 ? { spinDamping: S.spin } : {}), collider: col.collider, volume: +col.volume.toPrecision(6), center: col.center.map(r5) };
    const stats = { ...built.stats, ms: +(now() - t0).toFixed(2), colliderMs: +(now() - t1).toFixed(2), shapes: D.shapes.length, placed: C.n };
    return { mesh, def, bounds, stats, problems, ids: D.shapes.map((s) => s.id), rig: mesh.skinIndex ? opts.rig : null };
  } finally { built.release(); }
}

export function buildModel(doc, opts = {}) { const it = buildSteps(doc, opts); for (;;) { const s = it.next(); if (s.done) return s.value; } }

const stopped = () => { const e = new Error('The build was stopped'); e.name = 'AbortError'; return e; };
// hand the page back its turn: a message to ourselves comes round sooner than a timer does
const breathe = () => new Promise((done) => { if (typeof MessageChannel === 'undefined') { setTimeout(done, 0); return; } const ch = new MessageChannel(); ch.port1.onmessage = () => { ch.port1.close(); done(); }; ch.port2.postMessage(0); });
export async function buildModelAsync(doc, opts = {}) {
  if (opts.signal?.aborted) throw stopped();
  const it = buildSteps(doc, opts), slice = opts.slice ?? 8; let last = now();
  for (;;) {
    const s = it.next(); if (s.done) { opts.onProgress?.(1); return s.value; }
    if (now() - last >= slice) { opts.onProgress?.(s.value); await breathe(); last = now(); if (opts.signal?.aborted) { it.return(); throw stopped(); } }      // (return: so the build hands back what it borrowed)
  }
}

// Which shape's surface a ray meets first. The ray is walked forward by the field's own value, which is never more than the
// distance to the nearest surface, so it cannot step through anything. A carved face answers with the shape that carved it and a
// painted patch with the paint, since those are what a tap there means. Hidden shapes are not there to be hit.
export function pickShape(doc, origin, dir, maxDist = 1000) {
  const { doc: D } = repairModel(doc), C = compileModel(D); if (C.empty) return null;
  const l = Math.hypot(dir[0], dir[1], dir[2]); if (!(l > 0)) return null; const dx = dir[0] / l, dy = dir[1] / l, dz = dir[2] / l, o = origin, d = [dx, dy, dz];
  // only the stretch of the ray inside the model's box matters
  let t = 0, tEnd = maxDist; for (let k = 0; k < 3; k++) { if (Math.abs(d[k]) < 1e-12) { if (o[k] < C.lo[k] || o[k] > C.hi[k]) return null; continue; } const a = (C.lo[k] - o[k]) / d[k], b = (C.hi[k] - o[k]) / d[k]; t = Math.max(t, Math.min(a, b)); tEnd = Math.min(tEnd, Math.max(a, b)); }
  if (t > tEnd) return null;
  const size = Math.max(C.hi[0] - C.lo[0], C.hi[1] - C.lo[1], C.hi[2] - C.lo[2]), eps = size * 2e-5, f = (s) => evalDist(C, C.prog, 0, C.progLen, o[0] + dx * s, o[1] + dy * s, o[2] + dz * s); let v = f(t), hit = v <= eps;
  for (let i = 0; i < 512 && !hit; i++) { const step = Math.max(v, eps); let tn = t + step; if (tn > tEnd) break; const vn = f(tn); if (vn <= eps) { if (vn < 0) for (let j = 0; j < 24; j++) { const tm = (t + tn) / 2; if (f(tm) > 0) t = tm; else tn = tm; } t = tn; hit = true; } else { t = tn; v = vn; } }      // overshot into the solid: close in on the surface
  if (!hit) return null;
  const x = o[0] + dx * t, y = o[1] + dy * t, z = o[2] + dz * t, g = gradient(C, C.prog, 0, C.progLen, x, y, z, size * 1e-5, new Float64Array(4)), gl = Math.hypot(g[0], g[1], g[2]) || 1;
  C.band = 0; C.hardK = size * 1e-4; C.wantI = -1; evalAttr(C, C.prog, 0, C.progLen, x, y, z);
  let best = -1, bw = 0; for (let j = 0; j < C.aN; j++) if (C.aWc[j] > bw) { bw = C.aWc[j]; best = C.aSlot[j]; }
  if (best < 0) return null; const si = best < C.n ? C.iShape[best] : C.gShape[best - C.n];
  return { id: D.shapes[si].id, point: [x, y, z], normal: [g[0] / gl, g[1] / gl, g[2] / gl], dist: t };
}

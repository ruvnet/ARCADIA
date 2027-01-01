// The big solid things that others can stand behind: what the depth picture (render/hide.js) is drawn from. Only what is shut on every
// side counts, and a little less than all of it, so that nothing is ever hidden that should be seen:
//   a box of the kit, a container, a wall     they are what their settings say
//   any other big thing that stands still     a house, a tower, a rock: its own triangles are looked at, once for each kind of thing, a little in every
//                                             frame, for the boxes that lie wholly behind its surface (render/solid.js) and for sides without a gap (render/curtain.js)
//   a baked place                             the same, for each large box its physics knows: its walls and houses
//   shaped ground                             pillars under its surface, as high as the lowest ground on them (render/hills.js)
//
//   const K = createSolids(E);
//   K.look(planes, eye, perPixel, room, way, wide) -> n      the n biggest as seen from here, written into room(n): 12 numbers each (hide.js). way, wide: which
//                                             way the eye looks and how widely, in radians (for the ridges of the land)
//   K.tend()   K.work(ms)                         go on looking into things: between frames, or for so long at most
//   K.of(entity) -> [[middle, half sizes, turned about y], ...]      in the thing's own space; [] until it is known
import { SIGHT, boxOf, inPlanes } from './sight.js';
import { solidly } from './solid.js';
import { curtain, drawIn } from './curtain.js';
import { createHills } from './hills.js';

const SHRINK = 0.015, MOST = 96, LEAST = 26;      // metres off every side; how many are drawn at most; how many pixels across one must be to be worth drawing
const WIDE = 1.2, HIGH = 1.1;                     // a thing smaller than this hides nothing worth asking about
const KNOWN = { 'shape:box': 1, 'build:wall': 1, 'build:container': 1, 'item:pad': 1 }, NEVER = /^(mark|nature|land|terrain|item|light|zone|figure|person|water)\b/;

export function createSolids(E) {
  const found = new WeakMap(), queue = [], live = [], size = [], S = new Float64Array(SIGHT), NONE = [], EMPTY = { solid: NONE, panes: NONE }, eyeIn = [0, 0, 0], rect = [0, 0, 0, 0], ONE = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]; let at = -1, count = -1, job = null, land = null, hills = null, asked = false;
  const trust = (e) => { const c = e.def.collider; if (c?.type !== 'box' || e.tint?.[3]) return EMPTY; const m = c.center || [0, c.half[1], 0], h = c.half.map((v) => v - SHRINK); return h[0] > 0.02 && h[1] > 0.15 && h[2] > 0.02 && Math.max(h[0], h[2]) > 0.3 ? { solid: [[...m, ...h, 0]], panes: NONE } : EMPTY; };
  const opaque = (m) => !!m && !Array.isArray(m) && !m.transparent && !m.alphaTest && m.visible !== false;
  // the triangles of a thing in its own space, nine numbers each
  function soup(e) {
    const parts = e.mesh ? [e.mesh] : (e.node.children || []).filter((q) => q.isMesh && !(e.moving && Object.values(e.moving).includes(q))), T = []; for (const q of parts) { const g = q.geometry, P = g?.attributes.position, I = g?.index; if (!P || !opaque(q.material)) continue; const n = I ? I.count : P.count, m = q.matrix.elements; q.updateMatrix(); const put = (i) => { const k = I ? I.getX(i) : i, x = P.getX(k), y = P.getY(k), z = P.getZ(k); T.push(m[0] * x + m[4] * y + m[8] * z + m[12], m[1] * x + m[5] * y + m[9] * z + m[13], m[2] * x + m[6] * y + m[10] * z + m[14]); }; for (let i = 0; i + 2 < n; i += 3) { put(i); put(i + 1); put(i + 2); if (q.material.side) { put(i); put(i + 2); put(i + 1); } } } return new Float32Array(T);      // (what is seen from both sides is there twice, once each way round)
  }
  function* lookInto(e) {
    const s = e.def.size || [0, 0, 0], T = soup(e); yield; const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity]; for (let i = 0; i < T.length; i++) { const v = T[i], k = i % 3; if (v < lo[k]) lo[k] = v; if (v > hi[k]) hi[k] = v; } if (!(hi[0] - lo[0] < s[0] * 3 + 4)) return EMPTY; yield;
    return { solid: (yield* solidly(T, { lo, hi, most: 3 })).map((b) => [...b, 0]), panes: yield* sides(T, lo, hi, null) };
  }
  // its four sides, each as a curtain hung behind it. frame: [middle, cos, sin] of the box they were looked for in, or null
  function* sides(T, lo, hi, frame, only) { const out = []; for (const [axis, sign] of [[0, 1], [0, -1], [2, 1], [2, -1]]) { if (only != null && only !== axis) continue; const c = yield* curtain(T, axis, sign, lo, hi); if (c) out.push({ c, axis, sign, frame }); } return out; }
  // A baked place: each large box of its physics, in that box's own frame. (Its triangles: the ones that throw its shadows, laid together by render/set.js)
  function* lookIntoSet(S) {
    const all = [], panes = []; let T = null; S.object.traverse((q) => { if (q.isMesh && q.castShadow && q.name === 'shadow' && !(T && T.length >= q.geometry.attributes.position.array.length)) T = q.geometry.attributes.position.array; }); if (!T) return EMPTY;
    for (const c of S.info.colliders || []) {
      if (c.type !== 'box' || c.half[1] < HIGH / 2 || Math.max(c.half[0], c.half[2]) < WIDE / 2) continue; const a = (c.yaw || 0) * Math.PI / 180, co = Math.cos(a), si = Math.sin(a), h = c.half.map((v, k) => v + (k === 1 ? 0.05 : 0.12)), near = Math.hypot(h[0], h[2]), P = [];
      for (let t = 0; t < T.length; t += 9) { let on = false; for (let k = 0; k < 3; k++) { let lo = Infinity, hi = -Infinity; for (let v = k; v < 9; v += 3) { const q = T[t + v] - c.center[k]; if (q < lo) lo = q; if (q > hi) hi = q; } const r = k === 1 ? h[1] : near; if (lo > r || hi < -r) { on = false; break; } on = true; } if (!on) continue; for (let v = 0; v < 9; v += 3) { const x = T[t + v] - c.center[0], z = T[t + v + 2] - c.center[2]; P.push(x * co - z * si, T[t + v + 1] - c.center[1], x * si + z * co); } if (t % 90000 === 0) yield; }
      yield; const N = new Float32Array(P), lo = h.map((v) => -v); panes.push(...yield* sides(N, lo, h, [...c.center, co, si], Math.min(h[0], h[2]) < 0.6 ? (h[0] < h[2] ? 0 : 2) : null)); for (const b of yield* solidly(N, { lo, hi: h, most: 3 })) all.push([c.center[0] + b[0] * co + b[2] * si, c.center[1] + b[1], c.center[2] - b[0] * si + b[2] * co, b[3], b[4], b[5], a]); }
    return { solid: all, panes };
  }
  const worth = (e) => { const s = (e.def?.size || []).slice().sort((a, b) => b - a); return e.fixed && e.solid && !e.tint?.[3] && s[1] * (e.scale || 1) >= WIDE && s[2] > 0.1 && e.def.size[1] * (e.scale || 1) >= HIGH && (e.mesh || e.parts) && e.mode !== 3 && !NEVER.test(e.kind); };
  function of(e) {
    if (KNOWN[e.kind]) return trust(e); const key = e.set || e.def; if (!key) return EMPTY; let f = found.get(key); if (f) return f; if (e.set ? !e.set.object : !worth(e)) return EMPTY; f = { solid: [], panes: [] }; found.set(key, f); queue.push({ into: f, go: e.set ? lookIntoSet(e.set) : lookInto(e) }); return f;      // (filled in later, when it has been looked into)
  }
  // the curtains of a thing, as this eye may use them: only from the side they face, and drawn in by as much as it sees past the surface at their edges
  function hang(panes, m, planes, eye, perPixel) {
    const k2 = m[0] * m[0] + m[1] * m[1] + m[2] * m[2], x = eye[0] - m[12], y = eye[1] - m[13], z = eye[2] - m[14], ex = (m[0] * x + m[1] * y + m[2] * z) / k2, ey = (m[4] * x + m[5] * y + m[6] * z) / k2, ez = (m[8] * x + m[9] * y + m[10] * z) / k2;
    for (const { c, axis, sign, frame: F } of panes) {
      if (F) { const a = ex - F[0], b = ez - F[2]; eyeIn[0] = a * F[3] - b * F[4]; eyeIn[1] = ey - F[1]; eyeIn[2] = a * F[4] + b * F[3]; } else { eyeIn[0] = ex; eyeIn[1] = ey; eyeIn[2] = ez; }
      const out = (eyeIn[axis] - c[4]) * sign; if (out < c[5] + 0.05 || !drawIn(c, eyeIn[axis === 0 ? 2 : 0], eyeIn[1], out, rect)) continue;
      const u = (rect[0] + rect[1]) / 2, v = (rect[2] + rect[3]) / 2, hu = (rect[1] - rect[0]) / 2, hv = (rect[3] - rect[2]) / 2, w = c[4] - sign * 0.005, lx = axis === 0 ? w : u, lz = axis === 0 ? u : w, hx = axis === 0 ? 0.005 : hu, hz = axis === 0 ? hu : 0.005;
      const b = F ? [F[0] + lx * F[3] + lz * F[4], F[1] + v, F[2] - lx * F[4] + lz * F[3], hx, hv, hz, Math.atan2(F[4], F[3])] : [lx, v, lz, hx, hv, hz, 0], r = Math.hypot(hx, hz); boxOf(m, [b[0] - r, b[1] - hv, b[2] - r], [b[0] + r, b[1] + hv, b[2] + r], S, 0);
      const px = 2 * Math.sqrt(hu * hv) * Math.sqrt(k2) * perPixel / Math.max(0.5, Math.hypot(S[0] - eye[0], S[1] - eye[1], S[2] - eye[2]) - S[6]); if (px < LEAST || !inPlanes(planes, S, 0)) continue; size.push({ px, m, b }); }
  }
  const K = { of, get busy() { return queue.length + (job ? 1 : 0); }, spent: 0,
    // called every frame: goes on with it in the time that is left over after a frame, where the browser says there is some; else a little inside one
    tend() { if (!K.busy || asked) return; if (typeof requestIdleCallback === 'function') { asked = true; requestIdleCallback((d) => { asked = false; K.work(Math.min(5, d.timeRemaining() - 1)); }, { timeout: 1500 }); } else K.work(0.6); },
    work(ms) { const end = performance.now() + ms; while (job || queue.length) { job ||= queue.shift(); const r = job.go.next(); if (r.done) { job.into.solid.push(...r.value.solid); job.into.panes.push(...r.value.panes); job = null; at = -1; } if (performance.now() > end) break; } },
    look(planes, eye, perPixel, room, way = null, wide = 1.4) {
      // (which things have any is found out twice a second, or when something has come or gone)
      if (at < 0 || ++at > 30 || count !== E.entities.length) { at = 0; count = E.entities.length; live.length = 0; for (const e of E.entities) { const f = of(e); if (f.solid.length || f.panes.length) live.push({ e, f }); } }
      size.length = 0;
      for (const { e, f } of live) {
        if (e.hidden || e.gone || e.parked || !(e.node.visible || E.crowd?.holds(e))) continue; const m = e.node.matrixWorld.elements;
        for (const b of f.solid) {
          const w = b[6] ? Math.hypot(b[3], b[5]) : 0, hx = w || b[3], hz = w || b[5]; boxOf(m, [b[0] - hx, b[1] - b[4], b[2] - hz], [b[0] + hx, b[1] + b[4], b[2] + hz], S, 0); if (eye[1] < S[1] - S[4] - 0.3) continue;      // (from beneath one may look into what stands open below)
          const d = Math.hypot(S[0] - eye[0], S[1] - eye[1], S[2] - eye[2]), least = Math.min(b[3], b[4], b[5]), px = 2 * Math.sqrt(b[3] * b[4] * b[5] / Math.max(1e-3, least)) * perPixel / Math.max(0.5, d - S[6]); if (px < LEAST || !inPlanes(planes, S, 0)) continue; size.push({ px, m, b }); }
        if (f.panes.length) hang(f.panes, m, planes, eye, perPixel);
      }
      // the land itself, where it is not flat
      const T = E.terrain; if (T !== land) { land = T; hills = T && !T.flat && T.field ? createHills(T) : null; }
      if (hills && way) hills.ridges(eye, Math.atan2(way[0], way[2]), wide, (x, y, z, half, tall) => { const px = 2 * half * perPixel / Math.max(8, Math.hypot(x - eye[0], z - eye[2])); if (px > LEAST) size.push({ px, m: ONE, b: [x, y, z, half, tall, half, 0] }); });
      if (size.length > MOST) { size.sort((a, b) => b.px - a.px); size.length = MOST; } const n = size.length, out = room(n);
      for (let i = 0; i < n; i++) { const { m, b } = size[i], o = i * 12, co = b[6] ? Math.cos(b[6]) : 1, si = b[6] ? Math.sin(b[6]) : 0; for (let c = 0; c < 3; c++) { out[o + c] = m[c] * b[0] + m[4 + c] * b[1] + m[8 + c] * b[2] + m[12 + c]; out[o + 3 + c] = (m[c] * co - m[8 + c] * si) * b[3]; out[o + 6 + c] = m[4 + c] * b[4]; out[o + 9 + c] = (m[c] * si + m[8 + c] * co) * b[5]; } }
      return n;
    } };
  return K;
}

// How a surface lies on a thing. A picture of oak boards says nothing of which way the boards run on a crate: this works that out for
// every corner of a mesh, in metres, so that grain runs along a plank, courses of brick lie level and meet from one wall to the next,
// and staves go round a barrel. Nothing here draws (render/wear.js does): numbers in, numbers out, so it is checked without a screen.
//
// Two ways, by what the thing is and by how its surface may be laid (material.js: lay, run, grain):
//   'own'   every corner gets a place on the picture's own plane: lay = (across, up, 0) in metres, facing = which way "across" points.
//           Flat faces always; round things when the surface must repeat as it is (bricks, boards), a whole number of times round.
//   'tri'   from three sides: lay = the corner's place in the shape's own frame, facing = which way it faces there. Round and free
//           forms, for what has no joints to keep: stone, sand, cloth.
// On a frame: across, up and out of the face make a right-handed set, so no picture is ever seen mirrored.
import { compileModel, repairModel, FINISH_NAMES } from '../model/index.js';
import { surfaceOf } from './material.js';

const LEVEL = 0.9;      // a face that leans less than this from the level (its normal's height) is a floor, not a wall
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (v) => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };

// which of the two ways a surface lies on a thing of a given form: 'flat' (boxes, walls, ramps, slabs), 'land', 'ball', 'cylinder', 'free' (it brings how it is laid with it), 'cloth' (from three sides, whatever it is)
export const wayOf = (s, form) => (form === 'flat' || form === 'land' ? 'own' : form === 'free' || form === 'cloth' ? 'tri' : s.lay === 'laid' ? 'own' : 'tri');
// everything about a surface that what follows depends on: while this stays the same, a thing need not be laid again
export const layKey = (s, form) => `${wayOf(s, form)} ${s.run} ${s.grain} ${s.lay} ${(form === 'ball' || form === 'cylinder') && s.lay === 'laid' ? s.tile : ''}`;

// The frame of a flat face: { U: across, V: up }. n: which way it faces; reach(a): how far the face goes along a direction.
// What runs the right way up ('up') does so on a wall, and on a floor its courses go along the longer side; what runs along the piece
// ('long': boards, brushed metal) goes along the longer side of whichever face it is on.
export function frame(n, s, reach) {
  const level = Math.abs(n[1]) > LEVEL, up = level ? [0, 0, -1] : [0, 1, 0], d = up[0] * n[0] + up[1] * n[1] + up[2] * n[2], V0 = unit([up[0] - n[0] * d, up[1] - n[1] * d, up[2] - n[2] * d]), U0 = cross(V0, n);
  const turned = { U: cross(U0, n), V: U0 }, plain = { U: U0, V: V0 };
  if (s.run === 'long') return reach(U0) >= reach(V0) * 0.98 ? turned : plain;
  if (!level || s.lay === 'strewn') return plain;
  if (s.grain) return s.grain === 'up' && reach(U0) > reach(V0) * 1.02 ? turned : plain;
  return s.lay === 'laid' && reach(V0) > reach(U0) * 1.02 ? turned : plain;      // (courses: along the longer side, so their "up" is along the shorter)
}

// Lay a surface over triangles. P, N: positions and normals, three corners a triangle, nine numbers; n: how many corners.
//   -> { way, lay: Float32Array(3 n), facing: Float32Array(3 n), edge?: Float32Array(4 n) }
// edge, for flat faces: where the face ends on the picture's plane, lowest across, lowest up, highest across, highest up (metres, before anything
// is shifted). A face that is not a whole rectangle has none to speak of: FAR all round.
const FAR = 1e6;
export function layOver(P, N, n, s, form = 'flat') {
  const way = wayOf(s, form), lay = new Float32Array(n * 3), facing = new Float32Array(n * 3), out = { way, lay, facing };
  if (form === 'land') { for (let i = 0; i < n * 3; i += 3) { lay[i] = P[i]; lay[i + 1] = -P[i + 2]; facing[i] = 1; } return out; }
  let lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity]; if (form !== 'flat') for (let i = 0; i < n * 3; i++) { const c = i % 3, v = P[i]; if (v < lo[c]) lo[c] = v; if (v > hi[c]) hi[c] = v; }
  if (way === 'tri') {      // what runs along a piece runs along a rod's length, and across a disc
    const wide = Math.max(hi[0] - lo[0], hi[2] - lo[2]), axis = s.run === 'long' && wide > (hi[1] - lo[1]) * 1.02 ? 0 : 1;
    for (let i = 0; i < n * 3; i += 3) { turnTo(axis, P[i], P[i + 1], P[i + 2], lay, i); turnTo(axis, N[i], N[i + 1], N[i + 2], facing, i); } return out;
  }
  const flats = [];      // the faces, each one plane: { n, d, from: [corner numbers] }
  if (form === 'flat') { let last = null; const known = new Map(); for (let t = 0; t < n; t += 3) last = flat(t, last, known); }
  else {
    const cx = (lo[0] + hi[0]) / 2, cy = (lo[1] + hi[1]) / 2, cz = (lo[2] + hi[2]) / 2, r = (hi[0] - lo[0]) / 2, round = 2 * Math.PI, about = Math.max(1, Math.round(round * r / s.tile)) * s.tile, known = new Map(); let last = null;
    for (let t = 0; t < n; t += 3) {
      if (form === 'cylinder' && Math.abs(N[t * 3 + 1]) > LEVEL) { last = flat(t, last, known); continue; }
      const a = [0, 1, 2].map((k) => { const i = (t + k) * 3, x = P[i] - cx, z = P[i + 2] - cz; return Math.hypot(x, z) < r * 1e-3 ? null : Math.atan2(x, z); }), at = a.find((v) => v !== null) ?? 0;
      for (let k = 0; k < 3; k++) if (a[k] !== null) a[k] = at + ((a[k] - at + 3 * Math.PI) % round) - Math.PI;      // (a triangle that spans the join is not stretched back across the whole picture)
      const some = a.filter((v) => v !== null), mid = some.reduce((x, y) => x + y, 0) / Math.max(1, some.length);
      for (let k = 0; k < 3; k++) { const i = (t + k) * 3, w = a[k] ?? mid; lay[i] = w / round * about; lay[i + 1] = form === 'ball' ? Math.asin(Math.max(-1, Math.min(1, (P[i + 1] - cy) / r))) * r : P[i + 1]; facing[i] = Math.cos(w); facing[i + 2] = -Math.sin(w); }
    }
  }
  if (form === 'flat') out.edge = new Float32Array(n * 4);
  for (const f of flats) {
    const reach = (a) => { let l = Infinity, h = -Infinity; for (const c of f.from) { const v = P[c * 3] * a[0] + P[c * 3 + 1] * a[1] + P[c * 3 + 2] * a[2]; if (v < l) l = v; if (v > h) h = v; } return h - l; }, { U, V } = frame(f.n, s, reach);
    for (const c of f.from) { const i = c * 3; lay[i] = P[i] * U[0] + P[i + 1] * U[1] + P[i + 2] * U[2]; lay[i + 1] = P[i] * V[0] + P[i + 1] * V[1] + P[i + 2] * V[2]; facing[i] = U[0]; facing[i + 1] = U[1]; facing[i + 2] = U[2]; }
    if (out.edge) {
      const e = [FAR, FAR, -FAR, -FAR]; let area = 0; for (let k = 0; k < f.from.length; k += 3) { const [a, b, c] = [0, 1, 2].map((j) => f.from[k + j] * 3); area += Math.abs((lay[b] - lay[a]) * (lay[c + 1] - lay[a + 1]) - (lay[c] - lay[a]) * (lay[b + 1] - lay[a + 1])) / 2; for (const v of [a, b, c]) { e[0] = Math.min(e[0], lay[v]); e[1] = Math.min(e[1], lay[v + 1]); e[2] = Math.max(e[2], lay[v]); e[3] = Math.max(e[3], lay[v + 1]); } }
      const whole = area > (e[2] - e[0]) * (e[3] - e[1]) * 0.99; for (const c of f.from) for (let k = 0; k < 4; k++) out.edge[c * 4 + k] = whole ? e[k] : k < 2 ? -FAR : FAR;
    }
  }
  return out;
  // the face a triangle belongs to: the last one's, one met before, or a new one
  function flat(t, last, known) {
    const i = t * 3, x = N[i], y = N[i + 1], z = N[i + 2], d = P[i] * x + P[i + 1] * y + P[i + 2] * z, same = (f) => f && Math.abs(f.n[0] - x) + Math.abs(f.n[1] - y) + Math.abs(f.n[2] - z) < 0.01 && Math.abs(f.d - d) < 0.002;
    let f = same(last) ? last : null; if (!f) { const key = `${Math.round(x * 100)},${Math.round(y * 100)},${Math.round(z * 100)},${Math.round(d * 250)}`; f = known.get(key); if (!f) { f = { n: [x, y, z], d, from: [] }; known.set(key, f); flats.push(f); } }
    f.from.push(t, t + 1, t + 2); return f;
  }
}
// a place or a direction with the given axis (0 x, 1 y, 2 z) turned to point up; the other two go round with it
function turnTo(axis, x, y, z, out, i) { if (axis === 1) { out[i] = x; out[i + 1] = y; out[i + 2] = z; } else if (axis === 0) { out[i] = z; out[i + 1] = x; out[i + 2] = y; } else { out[i] = y; out[i + 1] = z; out[i + 2] = x; } }

// Which corners of a mesh wear the surface: the numbers of the triangles whose corners are all marked with `mark`, and of the rest.
export function parted(aux, n, mark) { const worn = [], rest = []; for (let t = 0; t < n; t += 3) (Math.abs(aux[t] + mark) < 0.5 && Math.abs(aux[t + 1] + mark) < 0.5 && Math.abs(aux[t + 2] + mark) < 0.5 ? worn : rest).push(t); return { worn, rest }; }

// ---- models made in the studio
// A model is one mesh of many shapes; each corner knows the shape that owns it. A shape whose finish names a surface is cut out as a
// part of its own, laid in that shape's own frame: turn the shape and its grain turns with it.
export const wears = (doc) => !!doc?.shapes?.some((s) => s.finish && !FINISH_NAMES.includes(s.finish));
// doc: the model; mesh: what it was built into (model/build.js) -> null, or { parts: [{ ref, position, normal, lay, facing, index }], rest: index of what stays plain }
export function layModel(doc, mesh, library, own) {
  if (!wears(doc)) return null; const D = repairModel(doc).doc, looks = D.shapes.map((s) => (FINISH_NAMES.includes(s.finish) ? null : surfaceOf(s.finish, library, own))); if (!looks.some(Boolean)) return null;
  const C = compileModel(D), S = C.n ? C.F.length / C.n : 0, { position: P, normal: N, index: I, shape: O } = mesh, nV = P.length / 3, rest = [], parts = new Map(), placed = D.shapes.map(() => []); for (let i = 0; i < C.n; i++) placed[C.iShape[i]].push(i);
  const local = (i, x, y, z, w) => { const o = i * S, F = C.F; return [F[o] * x + F[o + 1] * y + F[o + 2] * z + F[o + 3] * w, F[o + 4] * x + F[o + 5] * y + F[o + 6] * z + F[o + 7] * w, F[o + 8] * x + F[o + 9] * y + F[o + 10] * z + F[o + 11] * w]; };
  const beyond = (i, q) => { const o = i * S + 28, F = C.F; let d = 0; for (let k = 0; k < 3; k++) d += Math.max(0, F[o + k] - q[k], q[k] - F[o + 3 + k]) ** 2; return d; };      // how far outside a placed shape's own box
  const seen = new Map();      // placed shape -> which corner of the mesh became which of its part's
  for (let t = 0; t < I.length; t += 3) {
    const a = I[t], b = I[t + 1], c = I[t + 2], who = O[a] === O[b] || O[a] === O[c] ? O[a] : O[b], s = looks[who], where = placed[who]; if (!s || !where?.length) { rest.push(a, b, c); continue; }
    let at = where[0]; if (where.length > 1) { const x = (P[a * 3] + P[b * 3] + P[c * 3]) / 3, y = (P[a * 3 + 1] + P[b * 3 + 1] + P[c * 3 + 1]) / 3, z = (P[a * 3 + 2] + P[b * 3 + 2] + P[c * 3 + 2]) / 3; let best = Infinity; for (const i of where) { const d = beyond(i, local(i, x, y, z, 1)); if (d < best) { best = d; at = i; if (d === 0) break; } } }      // (a shape put down many times: the copy these corners belong to)
    let p = parts.get(s.ref); if (!p) parts.set(s.ref, p = { ref: s.ref, position: [], normal: [], lay: [], facing: [], index: [] });
    let m = seen.get(at); if (!m) { const o = at * S + 28, e = [0, 1, 2].map((k) => C.F[o + 3 + k] - C.F[o + k]); seen.set(at, m = { corner: new Int32Array(nV).fill(-1), axis: s.run !== 'long' || e[1] >= Math.max(e[0], e[2]) * 0.98 ? 1 : e[0] >= e[2] ? 0 : 2, stretch: 1 }); const q = local(at, 1, 0, 0, 0); m.stretch = 1 / (Math.hypot(q[0], q[1], q[2]) || 1); }
    for (const v of [a, b, c]) {
      let k = m.corner[v]; if (k < 0) {
        k = m.corner[v] = p.position.length / 3; const i = v * 3, q = local(at, P[i], P[i + 1], P[i + 2], 1), g = unit(local(at, N[i], N[i + 1], N[i + 2], 0)), e = [0, 0, 0], f = [0, 0, 0]; p.position.push(P[i], P[i + 1], P[i + 2]); p.normal.push(N[i], N[i + 1], N[i + 2]);
        turnTo(m.axis, q[0] * m.stretch, q[1] * m.stretch, q[2] * m.stretch, e, 0); turnTo(m.axis, g[0], g[1], g[2], f, 0); p.lay.push(...e); p.facing.push(...f);
      } p.index.push(k);
    }
  }
  if (!parts.size) return null;
  return { rest: Uint32Array.from(rest), parts: [...parts.values()].map((p) => ({ ref: p.ref, position: Float32Array.from(p.position), normal: Float32Array.from(p.normal), lay: Float32Array.from(p.lay), facing: Float32Array.from(p.facing), index: Uint32Array.from(p.index) })) };
}

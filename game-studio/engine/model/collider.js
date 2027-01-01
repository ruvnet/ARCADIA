// What a built model tells the physics: its size, its mass, and a collider in the house form (see kit.js and physics.js):
//   { type: 'box', half, center } | { type: 'ball', radius, center } | { type: 'cylinder', axis, halfHeight, radius, center }
//   | { type: 'multi', parts: [...] } | { type: 'hulls', hulls: [[x, y, z, ...], ...], volumes: [...] }
// 'auto' picks the simplest that is honest: one box, ball or cylinder when the model fills one to within a few percent; the model's
// own boxes, balls and cylinders when it is a few plain unblended ones; otherwise convex hulls: one, or, when one would claim far
// more room than the model takes (a mug, a table, an L), a handful made by cutting the model where its cross-section changes most.
// The hull maker is a quickhull that always takes the furthest point next, so stopping at 48 points keeps the 48 that matter most.
import { K_BOX, K_BALL, K_CAPSULE, K_CYLINDER, STRIDE } from './prims.js';

// volume and centre of mass of a closed mesh: P positions (3 a point), index into them (through `via`, if given)
export function meshVolume(P, index, via) {
  let vol = 0, cx = 0, cy = 0, cz = 0;
  for (let t = 0; t < index.length; t += 3) {
    const a = (via ? via[index[t]] : index[t]) * 3, b = (via ? via[index[t + 1]] : index[t + 1]) * 3, c = (via ? via[index[t + 2]] : index[t + 2]) * 3;
    const v = P[a] * (P[b + 1] * P[c + 2] - P[b + 2] * P[c + 1]) + P[a + 1] * (P[b + 2] * P[c] - P[b] * P[c + 2]) + P[a + 2] * (P[b] * P[c + 1] - P[b + 1] * P[c]);
    vol += v; cx += v * (P[a] + P[b] + P[c]); cy += v * (P[a + 1] + P[b + 1] + P[c + 1]); cz += v * (P[a + 2] + P[b + 2] + P[c + 2]);
  }
  return { volume: vol / 6, center: vol ? [cx / (4 * vol), cy / (4 * vol), cz / (4 * vol)] : [0, 0, 0] };
}

// The convex hull of points (3 numbers each), kept to at most maxPoints corners. Returns { points: [x, y, z, ...], volume, faces: [a, b, c, ...] } or null if the points are flat.
// Faces live in flat arrays and each face's "points still outside it" is a chain through `next`, so nothing is made while it runs.
let NEXT = new Int32Array(0), ORPH = new Int32Array(0), EA = new Int32Array(2048), EB = new Int32Array(2048);
let FV = new Int32Array(0), FP = new Float64Array(0), HEAD = new Int32Array(0), FAR = new Int32Array(0), FD = new Float64Array(0), DEAD = new Uint8Array(0);      // the faces of the hull being grown (one hull at a time)
export function quickHull(P, maxPoints = 48, count = P.length / 3) {
  if (count < 4) return null;
  let lo = 0, hi = 0; const ext = [0, 0, 0, 0, 0, 0];
  for (let i = 1; i < count; i++) for (let k = 0; k < 3; k++) { if (P[i * 3 + k] < P[ext[k] * 3 + k]) ext[k] = i; if (P[i * 3 + k] > P[ext[3 + k] * 3 + k]) ext[3 + k] = i; }
  let best = -1; for (let k = 0; k < 3; k++) { const d = P[ext[3 + k] * 3 + k] - P[ext[k] * 3 + k]; if (d > best) { best = d; lo = ext[k]; hi = ext[3 + k]; } }
  const size = best, eps = 1e-7 * size; if (!(size > 0)) return null;
  // a first tetrahedron: the two furthest apart on an axis, the one furthest from their line, the one furthest from that plane
  const ax = P[lo * 3], ay = P[lo * 3 + 1], az = P[lo * 3 + 2], ux = P[hi * 3] - ax, uy = P[hi * 3 + 1] - ay, uz = P[hi * 3 + 2] - az; let third = -1; best = eps * size;
  for (let i = 0; i < count; i++) { const wx = P[i * 3] - ax, wy = P[i * 3 + 1] - ay, wz = P[i * 3 + 2] - az, cx = uy * wz - uz * wy, cy = uz * wx - ux * wz, cz = ux * wy - uy * wx, d = cx * cx + cy * cy + cz * cz; if (d > best * best) { best = Math.sqrt(d); third = i; } }
  if (third < 0) return null;
  // room for the faces: a hull of n corners has 2n - 4, each new corner retires those it can see and adds about as many again, and retired ones keep their place
  const most = Math.min(maxPoints, count), maxF = most * 14 + 64; let nF = 0;
  if (FV.length < maxF * 3) { FV = new Int32Array(maxF * 3); FP = new Float64Array(maxF * 4); HEAD = new Int32Array(maxF); FAR = new Int32Array(maxF); FD = new Float64Array(maxF); DEAD = new Uint8Array(maxF); }
  const fv = FV, fp = FP, head = HEAD, far = FAR, fd = FD, dead = DEAD;
  if (NEXT.length < count) { NEXT = new Int32Array(count + (count >> 2)); ORPH = new Int32Array(count + (count >> 2)); } const next = NEXT, orph = ORPH;
  const face = (a, b, c) => { const x = P[a * 3], y = P[a * 3 + 1], z = P[a * 3 + 2], e1x = P[b * 3] - x, e1y = P[b * 3 + 1] - y, e1z = P[b * 3 + 2] - z, e2x = P[c * 3] - x, e2y = P[c * 3 + 1] - y, e2z = P[c * 3 + 2] - z;
    let nx = e1y * e2z - e1z * e2y, ny = e1z * e2x - e1x * e2z, nz = e1x * e2y - e1y * e2x; const l = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1; nx /= l; ny /= l; nz /= l;
    fv[nF * 3] = a; fv[nF * 3 + 1] = b; fv[nF * 3 + 2] = c; fp[nF * 4] = nx; fp[nF * 4 + 1] = ny; fp[nF * 4 + 2] = nz; fp[nF * 4 + 3] = nx * x + ny * y + nz * z; head[nF] = -1; far[nF] = -1; fd[nF] = 0; dead[nF] = 0; return nF++; };
  face(lo, hi, third); let fourth = -1; best = eps;
  for (let i = 0; i < count; i++) { const d = Math.abs(fp[0] * P[i * 3] + fp[1] * P[i * 3 + 1] + fp[2] * P[i * 3 + 2] - fp[3]); if (d > best) { best = d; fourth = i; } }
  if (fourth < 0) return null;
  const above = fp[0] * P[fourth * 3] + fp[1] * P[fourth * 3 + 1] + fp[2] * P[fourth * 3 + 2] - fp[3] > 0, A = lo, B = above ? third : hi, Cc = above ? hi : third, D = fourth;      // (A, B, C) faces away from D
  nF = 0; face(A, B, Cc); face(A, D, B); face(B, D, Cc); face(Cc, D, A);
  // a point goes to the first face (of f0..f1) it lies beyond
  const give = (i, f0, f1) => { const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2]; for (let f = f0; f < f1; f++) { const d = fp[f * 4] * x + fp[f * 4 + 1] * y + fp[f * 4 + 2] * z - fp[f * 4 + 3]; if (d > eps) { next[i] = head[f]; head[f] = i; if (d > fd[f]) { fd[f] = d; far[f] = i; } return; } } };
  for (let i = 0; i < count; i++) if (i !== A && i !== B && i !== Cc && i !== D) give(i, 0, 4);
  let corners = 4;
  while (corners < maxPoints && nF + 64 < maxF) {
    if (EA.length < 3 * nF + 3) { EA = new Int32Array(6 * nF + 64); EB = new Int32Array(6 * nF + 64); }
    let pick = -1; for (let f = 0; f < nF; f++) if (!dead[f] && far[f] >= 0 && (pick < 0 || fd[f] > fd[pick] || (fd[f] === fd[pick] && far[f] < far[pick]))) pick = f;      // the furthest point of all goes in next
    if (pick < 0) break;
    const p = far[pick], px = P[p * 3], py = P[p * 3 + 1], pz = P[p * 3 + 2]; let nE = 0, nO = 0;
    let nSee = 0; for (let f = 0; f < nF; f++) if (!dead[f] && fp[f * 4] * px + fp[f * 4 + 1] * py + fp[f * 4 + 2] * pz - fp[f * 4 + 3] > eps) nSee++;
    if (nF + 3 * nSee > maxF) break;                                                          // (each face it sees can add three: never start what there is no room to finish)
    for (let f = 0; f < nF; f++) if (!dead[f] && fp[f * 4] * px + fp[f * 4 + 1] * py + fp[f * 4 + 2] * pz - fp[f * 4 + 3] > eps) {
      dead[f] = 1; EA[nE] = fv[f * 3]; EB[nE++] = fv[f * 3 + 1]; EA[nE] = fv[f * 3 + 1]; EB[nE++] = fv[f * 3 + 2]; EA[nE] = fv[f * 3 + 2]; EB[nE++] = fv[f * 3];
      for (let i = head[f]; i >= 0; i = next[i]) if (i !== p) orph[nO++] = i;
    }
    const f0 = nF; for (let i = 0; i < nE; i++) { let twin = false; for (let j = 0; j < nE && !twin; j++) if (EA[j] === EB[i] && EB[j] === EA[i]) twin = true; if (!twin) face(EA[i], EB[i], p); }      // the rim of what the point can see, joined to the point
    for (let i = 0; i < nO; i++) give(orph[i], f0, nF); corners++;
  }
  const map = new Map(), points = [], tris = []; let vol = 0;
  for (let f = 0; f < nF; f++) { if (dead[f]) continue; for (let k = 0; k < 3; k++) { const v = fv[f * 3 + k]; if (!map.has(v)) { map.set(v, points.length / 3); points.push(P[v * 3], P[v * 3 + 1], P[v * 3 + 2]); } tris.push(map.get(v)); }
    const a = fv[f * 3] * 3, b = fv[f * 3 + 1] * 3, c = fv[f * 3 + 2] * 3; vol += P[a] * (P[b + 1] * P[c + 2] - P[b + 2] * P[c + 1]) + P[a + 1] * (P[b + 2] * P[c] - P[b] * P[c + 2]) + P[a + 2] * (P[b] * P[c + 1] - P[b + 1] * P[c]); }
  return { points: points.map((v) => +v.toFixed(5)), volume: vol / 6, faces: tris };
}

const boxOf = (lo, hi) => ({ type: 'box', half: [0, 1, 2].map((k) => +((hi[k] - lo[k]) / 2).toFixed(5)), center: [0, 1, 2].map((k) => +((lo[k] + hi[k]) / 2).toFixed(5)) });
const r5 = (v) => +v.toFixed(5);

// the model's own plain shapes as colliders, where they can be said exactly; else each shape's box. simpleOnly: null unless every one is exact.
function partsFromShapes(C, simpleOnly) {
  if (simpleOnly && !C.plain) return null;                              // something is cut, blended, hollowed or bent: its shapes are not the model
  const parts = [];
  for (let i = 0; i < C.n; i++) {
    if (!C.pure[i]) continue;
    const o = i * STRIDE, F = C.F, kind = C.kind[i], b = C.iBox[i]; let part = null;
    // an upright frame: each of the shape's axes lies along one of the model's
    const ax = [0, 1, 2].map((r) => { const v = [Math.abs(F[o + r * 4]), Math.abs(F[o + r * 4 + 1]), Math.abs(F[o + r * 4 + 2])], m = Math.max(...v); return v[0] + v[1] + v[2] - m < 1e-6 * m ? v.indexOf(m) : -1; });      // which of the model's axes feeds the shape's axis r
    const upright = ax[0] >= 0 && ax[1] >= 0 && ax[2] >= 0 && !C.warp[i] && F[o + 13] === 0 && F[o + 14] === 0, even = C.ratio[i] < 1.0001, s = F[o + 12], center = [(b[0] + b[3]) / 2, (b[1] + b[4]) / 2, (b[2] + b[5]) / 2].map(r5);
    if (upright && kind === K_BOX && F[o + 37] * s <= 0.05 * Math.min(b[3] - b[0], b[4] - b[1], b[5] - b[2])) part = boxOf(b, b.slice(3));
    else if (upright && even && kind === K_BALL) part = { type: 'ball', radius: r5(F[o + 34] * s), center };
    else if (upright && even && (kind === K_CAPSULE || (kind === K_CYLINDER && F[o + 36] <= 0.05 * (F[o + 34] + F[o + 36])))) part = { type: 'cylinder', axis: 'xyz'[ax[1]], halfHeight: r5((b[3 + ax[1]] - b[ax[1]]) / 2), radius: r5((kind === K_CYLINDER ? F[o + 34] + F[o + 36] : F[o + 35]) * s), center };
    if (!part) { if (simpleOnly) return null; part = boxOf(b, b.slice(3)); }
    parts.push(part);
  }
  return parts;
}
// is this point of space inside the model? Read off the mesher's grid: whole blocks are known inside or outside, and near the surface the nearest corner says
function insideAt(G, x, y, z) {
  const cell = G.cell, i = Math.round(x / cell) - G.gx, j = Math.round((y - G.oy) / cell) - G.gy, k = Math.round((z - G.oz) / cell) - G.gz; if (i < 0 || j < 0 || k < 0 || i > G.nx || j > G.ny || k > G.nz) return false;
  const v = G.val[i + j * G.sx + k * G.sxy]; if (v === v) return v <= 0;
  const bi = Math.min(G.bx - 1, i >> 1), bj = Math.min((G.ny >> 1) - 1, j >> 1), bk = Math.min((G.nz >> 1) - 1, k >> 1); return G.block[bi + bj * G.bx + bk * G.bxy] === -2;
}

// Several hulls for a model one hull fits badly. The model is sampled into coarse cubes; the piece whose hull wastes most room is
// cut in two by an upright or level plane, tried where its cross-section changes most and through its middle, and the cut that
// wastes least is kept; and so on to at most `most` pieces. Each piece's hull is then made from the mesh's own points inside it.
function decompose(G, P, nP, lo, hi, solid, most) {
  const span = [hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]], s = Math.max(...span) / 12, n = span.map((v) => Math.max(1, Math.ceil(v / s))), vox = new Uint8Array(n[0] * n[1] * n[2]), at = (i, j, k) => i + j * n[0] + k * n[0] * n[1];
  for (let k = 0; k < n[2]; k++) for (let j = 0; j < n[1]; j++) for (let i = 0; i < n[0]; i++) vox[at(i, j, k)] = (G.fills ? G.fills(i, j, k) : insideAt(G, lo[0] + (i + 0.5) * s, lo[1] + (j + 0.5) * s, lo[2] + (k + 0.5) * s)) ? 1 : 0;
  const buf = new Float64Array((n[0] + 1) * (n[1] + 1) * (n[2] + 1) * 3), mark = new Int32Array((n[0] + 1) * (n[1] + 1) * (n[2] + 1)); let stamp = 0;
  // a piece: a box of cubes [a, b). Its hull (roughly) from the corners of its filled cubes, and how much of that hull is empty
  const measure = (a, b) => {
    let cnt = 0, m = 0; stamp++;
    for (let k = a[2]; k < b[2]; k++) for (let j = a[1]; j < b[1]; j++) for (let i = a[0]; i < b[0]; i++) if (vox[at(i, j, k)]) { cnt++;
      if (i > a[0] && i < b[0] - 1 && j > a[1] && j < b[1] - 1 && k > a[2] && k < b[2] - 1 && vox[at(i - 1, j, k)] && vox[at(i + 1, j, k)] && vox[at(i, j - 1, k)] && vox[at(i, j + 1, k)] && vox[at(i, j, k - 1)] && vox[at(i, j, k + 1)]) continue;      // buried: cannot be a corner of the hull
      for (let c = 0; c < 8; c++) { const x = i + (c & 1), y = j + (c >> 1 & 1), z = k + (c >> 2), id = x + y * (n[0] + 1) + z * (n[0] + 1) * (n[1] + 1); if (mark[id] !== stamp) { mark[id] = stamp; buf[m++] = x; buf[m++] = y; buf[m++] = z; } } }
    if (!cnt) return { a, b, cnt: 0, waste: 0 };
    const h = quickHull(buf, 16, m / 3); return { a, b, cnt, waste: Math.max(0, (h ? h.volume : cnt) - cnt) };
  };
  let parts = [measure([0, 0, 0], n)];
  while (parts.length < most) {
    parts.sort((p, q) => q.waste - p.waste); const w = parts[0]; if (w.waste < 0.06 * solid / (s * s * s)) break;
    let bestCut = null;
    for (let axis = 0; axis < 3; axis++) {
      const len = w.b[axis] - w.a[axis]; if (len < 2) continue; const area = new Float64Array(len);
      for (let k = w.a[2]; k < w.b[2]; k++) for (let j = w.a[1]; j < w.b[1]; j++) for (let i = w.a[0]; i < w.b[0]; i++) if (vox[at(i, j, k)]) area[(axis === 0 ? i : axis === 1 ? j : k) - w.a[axis]]++;
      const cuts = []; for (let c = 1; c < len; c++) cuts.push([Math.abs(area[c] - area[c - 1]), c]); cuts.sort((p, q) => q[0] - p[0] || p[1] - q[1]);
      const tries = new Set(cuts.slice(0, 2).map((c) => c[1])); tries.add(len >> 1);
      for (const c of tries) { const mid = w.a.slice(), mid2 = w.b.slice(); mid2[axis] = w.a[axis] + c; mid[axis] = w.a[axis] + c; const L = measure(w.a, mid2), R = measure(mid, w.b), cost = L.waste + R.waste + 1e-3 * Math.abs(L.cnt - R.cnt);
        if (L.cnt && R.cnt && (!bestCut || cost < bestCut.cost)) bestCut = { cost, L, R }; }
    }
    if (!bestCut) break;
    parts.splice(0, 1, bestCut.L, bestCut.R);
  }
  // the real hulls, from the mesh's own points: each piece takes the points in its box and a little beyond its cut faces, so
  // neighbouring hulls overlap by a hair rather than leave a slit between them
  const hulls = [], volumes = [], over = (G.fills ? 1 : 1.5) * G.cell; let pts = new Float64Array(3 * 4096), m = 0;
  for (const p of parts) {
    if (!p.cnt) continue; m = 0;
    const a0 = p.a[0] === 0 ? -Infinity : lo[0] + p.a[0] * s - over, a1 = p.a[1] === 0 ? -Infinity : lo[1] + p.a[1] * s - over, a2 = p.a[2] === 0 ? -Infinity : lo[2] + p.a[2] * s - over, b0 = p.b[0] === n[0] ? Infinity : lo[0] + p.b[0] * s + over, b1 = p.b[1] === n[1] ? Infinity : lo[1] + p.b[1] * s + over, b2 = p.b[2] === n[2] ? Infinity : lo[2] + p.b[2] * s + over;
    for (let v = 0; v < nP * 3; v += 3) { const x = P[v], y = P[v + 1], z = P[v + 2]; if (x >= a0 && x <= b0 && y >= a1 && y <= b1 && z >= a2 && z <= b2) { if (m + 3 > pts.length) { const q = new Float64Array(pts.length * 2); q.set(pts); pts = q; } pts[m++] = x; pts[m++] = y; pts[m++] = z; } }
    const h = m >= 12 ? quickHull(pts, 48, m / 3) : null; if (h && h.volume > 1e-12) { hulls.push(h.points); volumes.push(+h.volume.toPrecision(6)); }
  }
  return hulls.length ? { type: 'hulls', hulls, volumes } : null;
}

// the same for a mesh that came from elsewhere. G: { cell, fills(i, j, k) -> is there anything of it in that cube of a grid of twelve }
export const hullsBy = (G, P, nP, lo, hi, solid, most) => decompose(G, P, nP, lo, hi, solid, most);

// built: what the mesher returned (basePos, base, index, grid). Returns { collider, volume, center, hull? }
export function makeCollider(C, built, mode, bounds, quick = false) {
  const P = built.basePos, nP = P.length / 3, { volume, center } = meshVolume(P, built.index, built.base), lo = bounds.min, hi = bounds.max, out = { volume, center, collider: null };
  if (mode === 'none' || !nP) return out;
  const box = boxOf(lo, hi), single = () => { const h = quickHull(P, 48); return h ? { type: 'hulls', hulls: [h.points], volumes: [+h.volume.toPrecision(6)] } : box; };
  if (mode === 'box') { out.collider = box; return out; }
  if (mode === 'hull') { out.collider = single(); return out; }
  if (mode === 'shapes') { const parts = partsFromShapes(C, false); out.collider = !parts.length ? box : parts.length === 1 ? parts[0] : { type: 'multi', parts }; return out; }
  // auto. First: is it, near enough, one box, ball or cylinder?
  const c = box.center, span = [hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]]; let r2 = 0; const rad2 = [0, 0, 0];
  for (let v = 0; v < nP; v++) { const x = P[v * 3] - c[0], y = P[v * 3 + 1] - c[1], z = P[v * 3 + 2] - c[2]; r2 = Math.max(r2, x * x + y * y + z * z); rad2[0] = Math.max(rad2[0], y * y + z * z); rad2[1] = Math.max(rad2[1], x * x + z * z); rad2[2] = Math.max(rad2[2], x * x + y * y); }
  const fits = [[volume / (span[0] * span[1] * span[2]), box], [volume / (4 / 3 * Math.PI * r2 ** 1.5), { type: 'ball', radius: r5(Math.sqrt(r2)), center: c }]];
  for (let k = 0; k < 3; k++) fits.push([volume / (Math.PI * rad2[k] * span[k]), { type: 'cylinder', axis: 'xyz'[k], halfHeight: r5(span[k] / 2), radius: r5(Math.sqrt(rad2[k])), center: c }]);
  fits.sort((p, q) => q[0] - p[0]); if (fits[0][0] >= 0.94) { out.collider = fits[0][1]; return out; }
  // second: a few plain shapes, each said exactly
  const parts = partsFromShapes(C, true); if (parts && parts.length && parts.length <= 8) { out.collider = parts.length === 1 ? parts[0] : { type: 'multi', parts }; return out; }
  // third: hulls
  const h = quickHull(P, 48); if (!h) { out.collider = box; return out; }
  out.collider = { type: 'hulls', hulls: [h.points], volumes: [+h.volume.toPrecision(6)] };
  if (h.volume > 1.3 * volume && built.grid && !quick) { const many = decompose(built.grid, P, nP, lo, hi, volume, 8); if (many && many.hulls.length > 1) out.collider = many; }
  return out;
}

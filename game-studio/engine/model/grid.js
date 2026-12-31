// From a field to a net of points: the first half of meshing. Space is cut into cubes ("cells") of the size asked for. Only cells
// near the surface are ever looked at: blocks of cells are tested from their middles and thrown out whole when the field proves
// they are all inside or all outside (sdf.js: prune), and each block that is kept carries a short programme naming just the shapes
// that matter there. Where the field changes sign along a cell edge the surface crosses it: the crossing point and the direction
// the surface faces there are found, and each cell is given the one point that best fits all the crossings round it (a small least
// squares problem, the "QEF"), which lands on edges and corners where there are any. That is dual contouring. A cell the surface
// passes through twice gets two points, so thin and touching parts stay proper closed skins.
//
// The lattice is a hair finer than asked and sits a little off the origin in y and z, so that faces placed at round numbers never
// fall exactly on it (two boxes that just touch would otherwise leave a paper-thin sheet between them); in x it is left centred, so
// a mirrored model gives a mirrored mesh.
import { evalDist, prune, eigSym3 } from './sdf.js';

const TOP = 16, R3 = Math.sqrt(3), FINE = 1 - 1 / 4099, OFF_Y = 0.3719, OFF_Z = 0.2917;
const grow = (a, need) => { if (need <= a.length) return a; const b = new a.constructor(Math.max(need, a.length * 2)); b.set(a); return b; };
// Working arrays are kept from one build to the next: a model being edited is rebuilt over and over at much the same size, and
// asking for tens of megabytes afresh each time costs more than the meshing. One build borrows them at a time; a second build begun
// while another is still under way (two sliced builds at once) simply gets arrays of its own.
const POOL = { busy: false, a: {} };
export const take = (S, name, Type, n) => { let x = S.a[name]; if (!x || x.length < n || x.constructor !== Type) x = S.a[name] = new Type(n + (n >> 2) + 16); return x; };
export const releaseScratch = () => { if (!POOL.busy) POOL.a = {}; };

// ---- which crossings of a cell belong to one sheet of surface ----
// corners are numbered x + 2y + 4z; edges 0-3 run along x, 4-7 along y, 8-11 along z. Each face lists its corners in a ring and
// the edges between them. Crossings on a face are joined in pairs; a face with four is settled by its own corner values, which both
// cells that share it see alike.
const FACE_C = [[0, 2, 6, 4], [1, 3, 7, 5], [0, 1, 5, 4], [2, 3, 7, 6], [0, 1, 3, 2], [4, 5, 7, 6]], FACE_E = [[4, 10, 6, 8], [5, 11, 7, 9], [0, 9, 2, 8], [1, 11, 3, 10], [0, 5, 1, 4], [2, 7, 3, 6]];
const par = new Int8Array(12);
const find = (i) => { while (par[i] !== i) i = par[i] = par[par[i]]; return i; };
// mask: bit c set when corner c is inside. v: the eight corner values, or null (then a face with four crossings answers -1).
// Fills comp[edge] with the sheet each crossing edge belongs to (-1: no crossing) and returns how many sheets there are.
// flip: a bit a face, to join that face's four crossings the other way round (see cellPoints).
function sheets(mask, v, comp, flip = 0) {
  for (let i = 0; i < 12; i++) par[i] = i;
  for (let f = 0; f < 6; f++) {
    const c = FACE_C[f], e = FACE_E[f], s0 = mask >> c[0] & 1, s1 = mask >> c[1] & 1, s2 = mask >> c[2] & 1, s3 = mask >> c[3] & 1, x0 = s0 !== s1, x1 = s1 !== s2, x2 = s2 !== s3, x3 = s3 !== s0, n = x0 + x1 + x2 + x3;
    if (n === 2) { const a = x0 ? e[0] : x1 ? e[1] : e[2], b = x3 ? e[3] : x2 ? e[2] : e[1]; par[find(a)] = find(b); }
    else if (n === 4) { if (!v) return -1; if ((v[c[0]] * v[c[2]] >= v[c[1]] * v[c[3]]) !== ((flip >> f & 1) === 1)) { par[find(e[0])] = find(e[1]); par[find(e[2])] = find(e[3]); } else { par[find(e[3])] = find(e[0]); par[find(e[1])] = find(e[2]); } }
  }
  let n = 0;
  for (let e = 0; e < 12; e++) {
    const a = e < 4 ? (e & 1) * 2 + (e & 2) * 2 : e < 8 ? (e & 1) + (e & 2) * 2 : (e & 1) + (e & 2), b = a + (e < 4 ? 1 : e < 8 ? 2 : 4);
    if ((mask >> a & 1) === (mask >> b & 1)) { comp[e] = -1; continue; }
    const r = find(e); let id = -1; for (let k = 0; k < e; k++) if (comp[k] >= 0 && find(k) === r) { id = comp[k]; break; }
    comp[e] = id < 0 ? n++ : id;
  }
  return n;
}
const SIMPLE = new Uint8Array(256); { const c = new Int8Array(12); for (let m = 1; m < 255; m++) SIMPLE[m] = sheets(m, null, c) === 1 ? 1 : 0; }
// the four cells round an edge, in the order that winds anticlockwise seen from the edge's far end, as [di, dj, dk, edge number in that cell]
const ROUND = [
  [[0, -1, -1, 3], [0, 0, -1, 2], [0, 0, 0, 0], [0, -1, 0, 1]],
  [[-1, 0, -1, 7], [-1, 0, 0, 5], [0, 0, 0, 4], [0, 0, -1, 6]],
  [[-1, -1, 0, 11], [0, -1, 0, 10], [0, 0, 0, 8], [-1, 0, 0, 9]],
];

// Where the model really is, to within a thirty-second of its outer box: [lo, hi] or null if there is nothing.
export function coarseBounds(C) {
  if (C.empty) return null;
  const size = Math.max(C.hi[0] - C.lo[0], C.hi[1] - C.lo[1], C.hi[2] - C.lo[2], 1e-6) * 1.001, Q = new Int32Array((C.progLen + 4) * 8), lo = [1e300, 1e300, 1e300], hi = [-1e300, -1e300, -1e300];
  Q.set(C.prog.subarray(0, C.progLen));
  (function walk(ps, pe, cx, cy, cz, half, depth) {
    const r = half * R3 * 1.02, qe = prune(C, Q, ps, pe, cx, cy, cz, r, Q, pe);
    if (!(Math.abs(C.val) <= r)) return;
    if (depth === 0) { if (cx - half < lo[0]) lo[0] = cx - half; if (cy - half < lo[1]) lo[1] = cy - half; if (cz - half < lo[2]) lo[2] = cz - half; if (cx + half > hi[0]) hi[0] = cx + half; if (cy + half > hi[1]) hi[1] = cy + half; if (cz + half > hi[2]) hi[2] = cz + half; return; }
    const q = half / 2; for (let c = 0; c < 8; c++) walk(pe, qe, cx + (c & 1 ? q : -q), cy + (c & 2 ? q : -q), cz + (c & 4 ? q : -q), q, depth - 1);
  })(0, C.progLen, (C.lo[0] + C.hi[0]) / 2, (C.lo[1] + C.hi[1]) / 2, (C.lo[2] + C.hi[2]) / 2, size / 2, 5);
  return lo[0] > hi[0] ? null : [lo, hi];
}

// A grid over [lo, hi] with cells of about `h`. Everything the later steps share lives on the object returned.
export function makeGrid(C, lo, hi, h) {
  const cell = h * FINE, G = { C, h, cell, oy: OFF_Y * cell, oz: OFF_Z * cell };
  const g0 = [Math.floor(lo[0] / cell) - 1, Math.floor((lo[1] - G.oy) / cell) - 1, Math.floor((lo[2] - G.oz) / cell) - 1], g1 = [Math.ceil(hi[0] / cell) + 1, Math.ceil((hi[1] - G.oy) / cell) + 1, Math.ceil((hi[2] - G.oz) / cell) + 1];
  // in x the blocks are laid out evenly about zero when the model is, so both halves are cut up alike
  if (g0[0] + g1[0] === 0 || Math.abs(g0[0] + g1[0]) <= 1) { const m = Math.ceil(Math.max(-g0[0], g1[0]) / (TOP / 2)) * (TOP / 2); g0[0] = -m; g1[0] = m; }
  const n = [0, 1, 2].map((a) => Math.ceil((g1[a] - g0[a]) / TOP) * TOP);
  Object.assign(G, { gx: g0[0], gy: g0[1], gz: g0[2], nx: n[0], ny: n[1], nz: n[2], sx: n[0] + 1, sxy: (n[0] + 1) * (n[1] + 1), bx: n[0] >> 1, bxy: (n[0] >> 1) * (n[1] >> 1) });
  G.cells = n[0] * n[1] * n[2]; return G;
}
export function allocGrid(G) {
  const C = G.C, S = G.S = POOL.busy ? { a: {}, mine: false } : { a: POOL.a, mine: true }; if (S.mine) POOL.busy = true;
  const nVal = G.sx * (G.ny + 1) * (G.nz + 1), nB = G.bxy * (G.nz >> 1);
  G.val = take(S, 'val', Float32Array, nVal).fill(NaN, 0, nVal); G.cv = take(S, 'cv', Int32Array, G.cells).fill(-1, 0, G.cells);
  G.block = take(S, 'block', Int32Array, nB).fill(-1, 0, nB);                                 // per block of 2 cells: its leaf number, or -1 outside, -2 inside
  G.Q = take(S, 'Q', Int32Array, (C.progLen + 4) * 8); G.Q.set(C.prog.subarray(0, C.progLen));
  G.arena = take(S, 'arena', Int32Array, 4096); G.arenaLen = 0; G.leaf = take(S, 'leaf', Int32Array, 1024 * 5); G.nLeaf = 0;      // per leaf: i, j, k, programme start, end
  G.nV = 0; G.vcell = take(S, 'vcell', Int32Array, 1024); G.vleaf = take(S, 'vleaf', Int32Array, 1024); G.qef = take(S, 'qef', Float64Array, 1024 * 16); G.pos = null;
  G.nQ = 0; G.quad = take(S, 'quad', Int32Array, 4096); G.qn = take(S, 'qn', Float32Array, 3072); G.cxBase = []; G.cxMap = take(S, 'cxMap', Int8Array, 12 * 64); G.nCx = 0;
  G.evals = 0; G.clipped = false; G.work = []; G.claims = []; G.cornerV = new Float64Array(8); G.comp = new Int8Array(12); G.grad = new Float64Array(4);
}
// hand the working arrays back (the grown ones are kept at their new size)
export function freeGrid(G) {
  const S = G.S; if (!S || S.done) return; S.done = true;
  if (S.mine) { for (const k of ['arena', 'leaf', 'vcell', 'vleaf', 'qef', 'quad', 'qn', 'cxMap']) S.a[k] = G[k]; POOL.busy = false; }
}

// ---- finding the blocks that hold surface ----
function addLeaf(G, bi, bj, bk, src, ps, pe) {
  const n = pe - ps; G.arena = grow(G.arena, G.arenaLen + n); for (let i = 0; i < n; i++) G.arena[G.arenaLen + i] = src[ps + i];
  G.leaf = grow(G.leaf, (G.nLeaf + 1) * 5); const o = G.nLeaf * 5; G.leaf[o] = bi; G.leaf[o + 1] = bj; G.leaf[o + 2] = bk; G.leaf[o + 3] = G.arenaLen; G.leaf[o + 4] = G.arenaLen + n; G.arenaLen += n;
  G.block[(bi >> 1) + (bj >> 1) * G.bx + (bk >> 1) * G.bxy] = G.nLeaf; return G.nLeaf++;
}
function descend(G, ps, pe, bi, bj, bk, size) {
  const C = G.C, cell = G.cell, half = size * cell * 0.5, r = half * R3 * 1.03, Q = G.Q;
  const qe = prune(C, Q, ps, pe, (G.gx + bi) * cell + half, (G.gy + bj) * cell + G.oy + half, (G.gz + bk) * cell + G.oz + half, r, Q, pe); G.evals++;
  if (!(Math.abs(C.val) <= r)) {                                                             // no surface in here: remember which side it is on
    const s = C.val <= 0 ? -2 : -1, b = size >> 1, B = G.block; if (s === -2) for (let k = 0; k < b; k++) for (let j = 0; j < b; j++) B.fill(-2, (bi >> 1) + ((bj >> 1) + j) * G.bx + ((bk >> 1) + k) * G.bxy, (bi >> 1) + b + ((bj >> 1) + j) * G.bx + ((bk >> 1) + k) * G.bxy);
    return;
  }
  if (size === 2) { addLeaf(G, bi, bj, bk, Q, pe, qe); return; }
  const s = size >> 1; for (let c = 0; c < 8; c++) descend(G, pe, qe, bi + (c & 1 ? s : 0), bj + (c & 2 ? s : 0), bk + (c & 4 ? s : 0), s);
}
// top blocks from..to (of G.tops in all)
export function findLeaves(G, from, to) {
  const tx = G.nx / TOP, ty = G.ny / TOP;
  for (let t = from; t < to; t++) descend(G, 0, G.C.progLen, (t % tx) * TOP, (Math.floor(t / tx) % ty) * TOP, Math.floor(t / (tx * ty)) * TOP, TOP);
}
export const topCount = (G) => (G.nx / TOP) * (G.ny / TOP) * (G.nz / TOP);

// ---- the field at the corners of every kept block ----
function corners(G, L) {
  const o = L * 5, bi = G.leaf[o], bj = G.leaf[o + 1], bk = G.leaf[o + 2], ps = G.leaf[o + 3], pe = G.leaf[o + 4], C = G.C, cell = G.cell, val = G.val, A = G.arena;
  for (let dk = 0; dk <= 2; dk++) for (let dj = 0; dj <= 2; dj++) for (let di = 0; di <= 2; di++) {
    const i = bi + di, j = bj + dj, k = bk + dk, c = i + j * G.sx + k * G.sxy; if (val[c] === val[c]) continue;
    let v = evalDist(C, A, ps, pe, (G.gx + i) * cell, (G.gy + j) * cell + G.oy, (G.gz + k) * cell + G.oz); G.evals++;
    if (v <= 0 && (i === 0 || j === 0 || k === 0 || i === G.nx || j === G.ny || k === G.nz)) { v = 1e-6 * cell; G.clipped = true; }      // the model runs off the grid: close it there rather than leave it open
    val[c] = v;
  }
}
// A block thrown out as all inside or all outside must agree with its kept neighbours about the corners they share. If the field
// was steeper somewhere than it promised, it may not; then the block is kept after all, so no crossing is ever left without cells.
function agree(G, L) {
  const o = L * 5, bi = G.leaf[o], bj = G.leaf[o + 1], bk = G.leaf[o + 2], val = G.val, B = G.block, nbx = G.bx, nby = G.ny >> 1, nbz = G.nz >> 1;
  for (let c = 0; c < 27; c++) {
    const di = c % 3 - 1, dj = Math.floor(c / 3) % 3 - 1, dk = Math.floor(c / 9) - 1; if (c === 13) continue;
    const ni = (bi >> 1) + di, nj = (bj >> 1) + dj, nk = (bk >> 1) + dk; if (ni < 0 || nj < 0 || nk < 0 || ni >= nbx || nj >= nby || nk >= nbz) continue;
    const s = B[ni + nj * nbx + nk * G.bxy]; if (s >= 0) continue;
    // the corners this block shares with that neighbour
    const i0 = di < 0 ? 0 : di > 0 ? 2 : 0, i1 = di < 0 ? 0 : 2, j0 = dj < 0 ? 0 : dj > 0 ? 2 : 0, j1 = dj < 0 ? 0 : 2, k0 = dk < 0 ? 0 : dk > 0 ? 2 : 0, k1 = dk < 0 ? 0 : 2; let bad = false;
    for (let k = k0; k <= k1 && !bad; k++) for (let j = j0; j <= j1 && !bad; j++) for (let i = i0; i <= i1; i++) if ((val[bi + i + (bj + j) * G.sx + (bk + k) * G.sxy] <= 0) !== (s === -2)) { bad = true; break; }
    if (bad) {
      const half = G.cell, x = (G.gx + ni * 2) * G.cell + half, y = (G.gy + nj * 2) * G.cell + G.oy + half, z = (G.gz + nk * 2) * G.cell + G.oz + half, qe = prune(G.C, G.Q, 0, G.C.progLen, x, y, z, half * R3 * 1.5, G.Q, G.C.progLen);
      G.work.push(addLeaf(G, ni * 2, nj * 2, nk * 2, G.Q, G.C.progLen, qe));
    }
  }
}
export function evalCorners(G, from, to) { for (let L = from; L < to; L++) corners(G, L); }
export function checkLeaves(G, from, to) {
  for (let L = from; L < to; L++) agree(G, L);
  while (G.work.length) { const L = G.work.pop(); corners(G, L); agree(G, L); }
}

// ---- crossings, and the cells round them ----
// A cell's points are made the first time one is asked for: one for each sheet of surface in the cell.
// One case needs care. Where a face has four crossings and, in both of the cells that share it, all four belong to one sheet, the
// two cells' points would be joined by four patches along one edge, which is no proper skin. Then the lower of the two cells joins
// that face's crossings the other way round, which parts its sheet in two there, each with its own point; the upper cell is left
// as it is. So a cell must know its upper neighbours' sheets before settling its own: they are made first.
function cellPoints(G, i, j, k, L) {
  const cell = i + j * G.nx + k * G.nx * G.ny; if (G.cv[cell] !== -1) return;
  const val = G.val, c = i + j * G.sx + k * G.sxy, cv = new Float64Array(8), sx = G.sx, sxy = G.sxy, comp = new Int8Array(12);
  cv[0] = val[c]; cv[1] = val[c + 1]; cv[2] = val[c + sx]; cv[3] = val[c + sx + 1]; cv[4] = val[c + sxy]; cv[5] = val[c + sxy + 1]; cv[6] = val[c + sxy + sx]; cv[7] = val[c + sxy + sx + 1];
  let mask = 0; for (let q = 0; q < 8; q++) if (cv[q] <= 0) mask |= 1 << q;
  let many = 1;
  if (!SIMPLE[mask]) {
    let flip = 0; many = sheets(mask, cv, comp, 0);
    for (let f = 1; f < 6; f += 2) {
      const e = FACE_E[f]; if (comp[e[0]] < 0 || comp[e[1]] < 0 || comp[e[2]] < 0 || comp[e[3]] < 0 || comp[e[0]] !== comp[e[2]]) continue;      // not four crossings in one sheet
      const ni = i + (f === 1 ? 1 : 0), nj = j + (f === 3 ? 1 : 0), nk = k + (f === 5 ? 1 : 0); if (ni >= G.nx || nj >= G.ny || nk >= G.nz) continue;
      cellPoints(G, ni, nj, nk, L); const nv = G.cv[ni + nj * G.nx + nk * G.nx * G.ny], o = FACE_E[f - 1];
      if (nv >= 0 || (nv <= -2 && G.cxMap[(-2 - nv) * 12 + o[0]] === G.cxMap[(-2 - nv) * 12 + o[2]])) { flip |= 1 << f; many = sheets(mask, cv, comp, flip); f = -1; }      // one sheet over there too: part ours, and look at the faces again
    }
  }
  const first = G.nV, leaf = G.block[(i >> 1) + (j >> 1) * G.bx + (k >> 1) * G.bxy];
  G.vcell = grow(G.vcell, first + many); G.vleaf = grow(G.vleaf, first + many); G.qef = grow(G.qef, (first + many) * 16);
  for (let q = 0; q < many; q++) { G.vcell[first + q] = cell; G.vleaf[first + q] = leaf >= 0 ? leaf : L; G.qef.fill(0, (first + q) * 16, (first + q + 1) * 16); }
  G.nV += many;
  if (SIMPLE[mask]) { G.cv[cell] = first; return; }
  G.cxMap = grow(G.cxMap, (G.nCx + 1) * 12); G.cxMap.set(comp, G.nCx * 12); G.cxBase.push(first); G.cv[cell] = -2 - G.nCx++;
}
// the point of a cell that the crossing on its edge `e` belongs to
function vertexOf(G, i, j, k, e, L) {
  let v = G.cv[i + j * G.nx + k * G.nx * G.ny]; if (v === -1) { cellPoints(G, i, j, k, L); v = G.cv[i + j * G.nx + k * G.nx * G.ny]; }
  if (v >= 0) return v; const x = -2 - v; return G.cxBase[x] + G.cxMap[x * 12 + e];
}
// the gradient of the field at a point, by small steps (both ways in x so a mirrored model gets mirrored answers); out: [gx, gy, gz, f] per step
export function gradient(C, P, ps, pe, x, y, z, e, out) {
  const f = evalDist(C, P, ps, pe, x, y, z);
  out[0] = (evalDist(C, P, ps, pe, x + e, y, z) - evalDist(C, P, ps, pe, x - e, y, z)) * 0.5; out[1] = evalDist(C, P, ps, pe, x, y + e, z) - f; out[2] = evalDist(C, P, ps, pe, x, y, z + e) - f; out[3] = f; return out;
}
// the same over a long step, both ways along every axis: one-sided steps that long would lean the answer
export function gradientWide(C, P, ps, pe, x, y, z, e, out) {
  out[0] = evalDist(C, P, ps, pe, x + e, y, z) - evalDist(C, P, ps, pe, x - e, y, z); out[1] = evalDist(C, P, ps, pe, x, y + e, z) - evalDist(C, P, ps, pe, x, y - e, z); out[2] = evalDist(C, P, ps, pe, x, y, z + e) - evalDist(C, P, ps, pe, x, y, z - e); return out;
}
// A crossing is first guessed by a straight line between the two corners, then bettered by one step along the edge using the slope
// found there. That is right for one smooth surface. It is wrong where another surface lies close beside the edge (an edge that
// runs a hair inside a wall and comes out through its end): the guess then sits nearer that other surface and reports it, with a
// slope that cannot account for the change of sign between the corners. Such a guess gives itself away. The crossing is then
// hunted down by halving, which nothing fools, and the slope is taken beside it: a twentieth of a cell further from the surface
// the guess fell for, where only the surface the edge really goes through is near.
function crossing(G, L, i, j, k, axis, v0, v1) {
  const C = G.C, cell = G.cell, o = L * 5, ps = G.leaf[o + 3], pe = G.leaf[o + 4], A = G.arena, g = G.grad, e = cell * 0.01;
  const bx = (G.gx + i) * cell, by = (G.gy + j) * cell + G.oy, bz = (G.gz + k) * cell + G.oz, ax = axis === 0 ? cell : 0, ay = axis === 1 ? cell : 0, az = axis === 2 ? cell : 0;
  let t = v0 / (v0 - v1), lo = 0, hi = 1, x = bx + ax * t, y = by + ay * t, z = bz + az * t;       // (x, y, z): where the slope is taken
  gradient(C, A, ps, pe, x, y, z, e, g); G.evals += 5;
  const rise = g[axis] / e * cell;                                                            // what the slope there makes of each corner, against what the corners are
  if (Math.max(Math.abs(g[3] - rise * t - v0), Math.abs(g[3] + rise * (1 - t) - v1)) > 0.3 * Math.abs(v0 - v1)) {
    const in0 = v0 <= 0, gl = Math.sqrt(g[0] * g[0] + g[1] * g[1] + g[2] * g[2]), clear = gl > 0 ? (g[3] > 0 ? 0.05 : -0.05) * cell / gl : 0, cx = g[0] * clear, cy = g[1] * clear, cz = g[2] * clear; let fm = g[3];
    for (let it = 0; ; it++) { if ((fm <= 0) === in0) lo = t; else hi = t; if (it === 6) break; t = (lo + hi) / 2; fm = evalDist(C, A, ps, pe, bx + ax * t, by + ay * t, bz + az * t); G.evals++; }
    t = (lo + hi) / 2; x = bx + ax * t + cx; y = by + ay * t + cy; z = bz + az * t + cz;
    gradient(C, A, ps, pe, x, y, z, e, g); G.evals += 5;
  }
  let nx = g[0], ny = g[1], nz = g[2], l = Math.sqrt(nx * nx + ny * ny + nz * nz), f = 0;
  if (!(l > 1e-12 * e)) { const out = v0 > v1 ? -1 : 1; nx = axis === 0 ? out : 0; ny = axis === 1 ? out : 0; nz = axis === 2 ? out : 0; l = 1; x = bx + ax * t; y = by + ay * t; z = bz + az * t; }      // flat spot in the field: face along the edge, outwards
  else f = g[3] / l * e;                                                                      // how far that spot is from the surface
  nx /= l; ny /= l; nz /= l;
  // the surface there is the plane n . p = d. The crossing is where the edge meets that plane (straight interpolation misses it where the field bends), if it meets it squarely enough to say
  const d = nx * x + ny * y + nz * z - f, along = axis === 0 ? nx : axis === 1 ? ny : nz, R = ROUND[axis], q4 = G.nQ * 4;
  x = bx + ax * t; y = by + ay * t; z = bz + az * t;
  let s = Math.abs(along) > 0.2 ? (d - (nx * x + ny * y + nz * z)) / along : 0; const fore = cell * (hi - t), back = cell * (t - lo); if (s > fore) s = fore; else if (s < -back) s = -back;
  if (axis === 0) x += s; else if (axis === 1) y += s; else z += s;
  G.quad = grow(G.quad, q4 + 4); G.qn = grow(G.qn, G.nQ * 3 + 3);
  for (let c = 0; c < 4; c++) {
    const r = R[c], ci = i + r[0], cj = j + r[1], ck = k + r[2];
    if (ci < 0 || cj < 0 || ck < 0 || ci >= G.nx || cj >= G.ny || ck >= G.nz) { G.clipped = true; return; }
    const v = vertexOf(G, ci, cj, ck, r[3], L), q = v * 16, Qf = G.qef;
    Qf[q] += nx * nx; Qf[q + 1] += nx * ny; Qf[q + 2] += nx * nz; Qf[q + 3] += ny * ny; Qf[q + 4] += ny * nz; Qf[q + 5] += nz * nz; Qf[q + 6] += nx * d; Qf[q + 7] += ny * d; Qf[q + 8] += nz * d; Qf[q + 9] += x; Qf[q + 10] += y; Qf[q + 11] += z; Qf[q + 12] += 1; Qf[q + 13] += nx; Qf[q + 14] += ny; Qf[q + 15] += nz;
    G.quad[q4 + (v0 <= 0 ? c : 3 - c)] = v;
  }
  G.qn[G.nQ * 3] = nx; G.qn[G.nQ * 3 + 1] = ny; G.qn[G.nQ * 3 + 2] = nz; G.nQ++;
}
export function findCrossings(G, from, to) {
  const val = G.val, sx = G.sx, sxy = G.sxy;
  for (let L = from; L < to; L++) {
    const o = L * 5, bi = G.leaf[o], bj = G.leaf[o + 1], bk = G.leaf[o + 2];
    for (let dk = 0; dk < 2; dk++) for (let dj = 0; dj < 2; dj++) for (let di = 0; di < 2; di++) {
      const i = bi + di, j = bj + dj, k = bk + dk, c = i + j * sx + k * sxy, v0 = val[c], in0 = v0 <= 0; let v1 = val[c + 1];
      if (in0 !== (v1 <= 0)) crossing(G, L, i, j, k, 0, v0, v1);
      v1 = val[c + sx]; if (in0 !== (v1 <= 0)) crossing(G, L, i, j, k, 1, v0, v1);
      v1 = val[c + sxy]; if (in0 !== (v1 <= 0)) crossing(G, L, i, j, k, 2, v0, v1);
    }
  }
}

// ---- each cell's point ----
// the leaf whose block holds a point, or -1
export function leafAt(G, x, y, z) {
  const cell = G.cell, i = Math.floor(x / cell) - G.gx >> 1, j = Math.floor((y - G.oy) / cell) - G.gy >> 1, k = Math.floor((z - G.oz) / cell) - G.gz >> 1;
  return i < 0 || j < 0 || k < 0 || i >= G.bx || j >= (G.ny >> 1) || k >= (G.nz >> 1) ? -1 : G.block[i + j * G.bx + k * G.bxy];
}
function fieldAt(G, v, x, y, z) { let L = leafAt(G, x, y, z); if (L < 0) L = G.vleaf[v]; G.evals++; return evalDist(G.C, G.arena, G.leaf[L * 5 + 3], G.leaf[L * 5 + 4], x, y, z); }
const E = { l: [0, 0, 0], v: new Float64Array(9) }, M6 = [0, 0, 0, 0, 0, 0], REACH = 1.5;
// A flat or gently curved patch pins the point in one direction only, and it stays at the middle of its crossings, on their plane.
// An edge pins it in two and a corner in three: then the point that fits is the edge or corner itself. That point may lie a little
// outside the cell (a thin lip or a blade's edge passes between the grid's corners unseen), and it is still the right one, so it is
// taken up to REACH cells away, but only if the field agrees the surface really is there. Where it does not agree (a tight curve
// looks like an edge to a few samples) the point is slid back along the line to where the surface is.
export function solvePoints(G, from, to) {
  if (!G.pos) { G.pos = take(G.S, 'pos', Float64Array, G.nV * 3); G.far = take(G.S, 'far', Uint8Array, G.nV).fill(0, 0, G.nV); }
  const Q = G.qef, P = G.pos, cell = G.cell, nxy = G.nx * G.ny, inset = cell * 0.002, reach = cell * REACH, tol = cell * 0.06;
  for (let v = from; v < to; v++) {
    const q = v * 16, n = Q[q + 12], c = G.vcell[v], ci = c % G.nx, cj = Math.floor(c / G.nx) % G.ny, ck = Math.floor(c / nxy);
    const x0 = (G.gx + ci) * cell, y0 = (G.gy + cj) * cell + G.oy, z0 = (G.gz + ck) * cell + G.oz, x1 = x0 + cell, y1 = y0 + cell, z1 = z0 + cell;
    if (!(n > 0)) { P[v * 3] = x0 + cell / 2; P[v * 3 + 1] = y0 + cell / 2; P[v * 3 + 2] = z0 + cell / 2; continue; }
    const mx = Q[q + 9] / n, my = Q[q + 10] / n, mz = Q[q + 11] / n;                          // the middle of the crossings
    M6[0] = Q[q]; M6[1] = Q[q + 1]; M6[2] = Q[q + 2]; M6[3] = Q[q + 3]; M6[4] = Q[q + 4]; M6[5] = Q[q + 5]; eigSym3(M6, E);
    // what is left to explain once the point sits at the middle
    const bx = Q[q + 6] - (M6[0] * mx + M6[1] * my + M6[2] * mz), by = Q[q + 7] - (M6[1] * mx + M6[3] * my + M6[4] * mz), bz = Q[q + 8] - (M6[2] * mx + M6[4] * my + M6[5] * mz);
    const l = E.l, V = E.v, a = l[0] >= l[1] ? (l[0] >= l[2] ? 0 : 2) : (l[1] >= l[2] ? 1 : 2), b0 = (a + 1) % 3, c0 = (a + 2) % 3, b = l[b0] >= l[c0] ? b0 : c0, cc = l[b0] >= l[c0] ? c0 : b0, lim = l[a] * 0.03;
    let s = l[a] > 0 ? (V[a] * bx + V[3 + a] * by + V[6 + a] * bz) / l[a] : 0, x = mx + V[a] * s, y = my + V[3 + a] * s, z = mz + V[6 + a] * s, far = 0;
    if (l[b] > lim) {
      s = (V[b] * bx + V[3 + b] * by + V[6 + b] * bz) / l[b]; const X = x + V[b] * s, Y = y + V[3 + b] * s, Z = z + V[6 + b] * s; let fs = 0, ok = false, X3 = 0, Y3 = 0, Z3 = 0, corner = false;
      // a corner: taken if the field agrees. Every cell round a corner would land on the same spot, so each stakes a claim and the nearest keeps it (settleCorners)
      if (l[cc] > lim) { const s3 = (V[cc] * bx + V[3 + cc] * by + V[6 + cc] * bz) / l[cc]; X3 = X + V[cc] * s3; Y3 = Y + V[3 + cc] * s3; Z3 = Z + V[6 + cc] * s3; corner = X3 > x0 - reach && Y3 > y0 - reach && Z3 > z0 - reach && X3 < x1 + reach && Y3 < y1 + reach && Z3 < z1 + reach && Math.abs(fieldAt(G, v, X3, Y3, Z3)) <= tol; }
      const mine = corner && X3 >= x0 && Y3 >= y0 && Z3 >= z0 && X3 <= x1 && Y3 <= y1 && Z3 <= z1;
      if (!mine) {                                                                            // what the point does if it is not to be the corner: the edge, or failing that the surface nearby
        if (X > x0 - reach && Y > y0 - reach && Z > z0 - reach && X < x1 + reach && Y < y1 + reach && Z < z1 + reach) { fs = fieldAt(G, v, X, Y, Z); ok = Math.abs(fs) <= tol; }
        if (ok) { x = X; y = Y; z = Z; }
        else {
          // not an edge after all: find the surface between the middle's point and the would-be edge, or straight out along the normal
          const f1 = fieldAt(G, v, x, y, z);
          if (fs !== 0 && f1 * fs < 0) { const t = f1 / (f1 - fs); x += (X - x) * t; y += (Y - y) * t; z += (Z - z) * t; }
          else { const nx = Q[q + 13], ny = Q[q + 14], nz = Q[q + 15], nl = Math.hypot(nx, ny, nz); if (nl > 0.3 * n && Math.abs(f1) < cell) { x -= f1 * nx / nl; y -= f1 * ny / nl; z -= f1 * nz / nl; } }
        }
      }
      if (corner) { const hx = x0 + cell / 2 - X3, hy = y0 + cell / 2 - Y3, hz = z0 + cell / 2 - Z3; G.claims.push(v, X3, Y3, Z3, mine ? -1 : hx * hx + hy * hy + hz * hz, x, y, z); x = X3; y = Y3; z = Z3; }
      if (x < x0 || y < y0 || z < z0 || x > x1 || y > y1 || z > z1) far = 1;
    }
    if (far) { G.far[v] = 1; x = x < x0 - reach ? x0 - reach : x > x1 + reach ? x1 + reach : x; y = y < y0 - reach ? y0 - reach : y > y1 + reach ? y1 + reach : y; z = z < z0 - reach ? z0 - reach : z > z1 + reach ? z1 + reach : z; }
    else { x = x < x0 + inset ? x0 + inset : x > x1 - inset ? x1 - inset : x; y = y < y0 + inset ? y0 + inset : y > y1 - inset ? y1 - inset : y; z = z < z0 + inset ? z0 + inset : z > z1 - inset ? z1 - inset : z; }
    P[v * 3] = x; P[v * 3 + 1] = y; P[v * 3 + 2] = z;
  }
}
// Several cells may have claimed one corner. The nearest keeps it; the others go back to what they would have been without it.
export function settleCorners(G) {
  const Cl = G.claims, P = G.pos, cell = G.cell, q = cell * 0.1, near2 = (cell * 0.05) ** 2, groups = new Map(), inset = cell * 0.002, nxy = G.nx * G.ny, reach = cell * REACH;
  for (let i = 0; i < Cl.length; i += 8) {
    const x = Cl[i + 1], y = Cl[i + 2], z = Cl[i + 3], kx = Math.round(x / q), ky = Math.round(y / q), kz = Math.round(z / q); let g = null;
    for (let a = -1; a <= 1 && !g; a++) for (let b = -1; b <= 1 && !g; b++) for (let c = -1; c <= 1 && !g; c++) { const h = groups.get((kx + a) + ',' + (ky + b) + ',' + (kz + c)); if (h && (Cl[h.at + 1] - x) ** 2 + (Cl[h.at + 2] - y) ** 2 + (Cl[h.at + 3] - z) ** 2 < near2) g = h; }
    if (!g) { groups.set(kx + ',' + ky + ',' + kz, { at: i }); continue; }
    const lose = Cl[i + 4] < Cl[g.at + 4] || (Cl[i + 4] === Cl[g.at + 4] && Cl[i] < Cl[g.at]) ? g.at : i; if (lose === g.at) g.at = i;      // (nearer wins; a tie goes to the earlier point)
    const v = Cl[lose], c = G.vcell[v], x0 = (G.gx + c % G.nx) * cell, y0 = (G.gy + Math.floor(c / G.nx) % G.ny) * cell + G.oy, z0 = (G.gz + Math.floor(c / nxy)) * cell + G.oz, x1 = x0 + cell, y1 = y0 + cell, z1 = z0 + cell; let fx = Cl[lose + 5], fy = Cl[lose + 6], fz = Cl[lose + 7];
    if (fx < x0 || fy < y0 || fz < z0 || fx > x1 || fy > y1 || fz > z1) { G.far[v] = 1; fx = Math.max(x0 - reach, Math.min(x1 + reach, fx)); fy = Math.max(y0 - reach, Math.min(y1 + reach, fy)); fz = Math.max(z0 - reach, Math.min(z1 + reach, fz)); }
    else { G.far[v] = 0; fx = Math.max(x0 + inset, Math.min(x1 - inset, fx)); fy = Math.max(y0 + inset, Math.min(y1 - inset, fy)); fz = Math.max(z0 + inset, Math.min(z1 - inset, fz)); }
    P[v * 3] = fx; P[v * 3 + 1] = fy; P[v * 3 + 2] = fz;
  }
}
// Two sheets of surface in one cell have a point each. If both were pressed to the same spot (the two sheets all but touch there),
// each goes back to the middle of its own crossings, which are never the same.
export function partSheets(G) {
  const P = G.pos, Q = G.qef, cell = G.cell, near2 = 1e-4 * cell * cell;
  for (let x = 0; x < G.nCx; x++) {
    let many = 0; for (let e = 0; e < 12; e++) many = Math.max(many, G.cxMap[x * 12 + e] + 1); const first = G.cxBase[x];
    for (let a = first; a < first + many; a++) for (let b = a + 1; b < first + many; b++) {
      if ((P[a * 3] - P[b * 3]) ** 2 + (P[a * 3 + 1] - P[b * 3 + 1]) ** 2 + (P[a * 3 + 2] - P[b * 3 + 2]) ** 2 >= near2) continue;
      for (const v of [a, b]) { const n = Q[v * 16 + 12]; if (n > 0) { P[v * 3] = Q[v * 16 + 9] / n; P[v * 3 + 1] = Q[v * 16 + 10] / n; P[v * 3 + 2] = Q[v * 16 + 11] / n; G.far[v] = 0; } }
    }
  }
}
// A point let out of its cell can fold a patch over. Any patch that no longer faces the way its surface does has such points put
// back inside their cells.
export function mendFolds(G) {
  const P = G.pos, quad = G.quad, qn = G.qn, cell = G.cell, nxy = G.nx * G.ny, inset = cell * 0.002; let mended = 0;
  const facing = (a, b, c, q) => { const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2], nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, l = Math.sqrt(nx * nx + ny * ny + nz * nz); return l > 1e-4 * cell * cell ? (nx * qn[q] + ny * qn[q + 1] + nz * qn[q + 2]) / l : -2; };      // (a triangle with no area to speak of faces nowhere: the patch must be cut the other way, or mended)
  for (let pass = 0; pass < 2; pass++) for (let q = 0; q < G.nQ; q++) {
    const q4 = q * 4; if (!(G.far[quad[q4]] | G.far[quad[q4 + 1]] | G.far[quad[q4 + 2]] | G.far[quad[q4 + 3]])) continue;
    const a = quad[q4] * 3, b = quad[q4 + 1] * 3, c = quad[q4 + 2] * 3, d = quad[q4 + 3] * 3, q3 = q * 3;
    // (two points of a patch on the same spot count as folded too: a point let out of its cell must not land on its neighbour)
    const close = (u, w) => (P[u] - P[w]) ** 2 + (P[u + 1] - P[w + 1]) ** 2 + (P[u + 2] - P[w + 2]) ** 2 < 1e-4 * cell * cell, together = close(a, b) || close(b, c) || close(c, d) || close(d, a) || close(a, c) || close(b, d);
    const s1 = Math.min(facing(a, b, c, q3), facing(a, c, d, q3)), s2 = Math.min(facing(a, b, d, q3), facing(b, c, d, q3));
    if (!together && Math.max(s1, s2) > 0.15) continue;
    for (let k = 0; k < 4; k++) { const v = quad[q4 + k]; if (!G.far[v]) continue; G.far[v] = 0; mended++;
      const cI = G.vcell[v], x0 = (G.gx + cI % G.nx) * cell, y0 = (G.gy + Math.floor(cI / G.nx) % G.ny) * cell + G.oy, z0 = (G.gz + Math.floor(cI / nxy)) * cell + G.oz;
      P[v * 3] = Math.max(x0 + inset, Math.min(x0 + cell - inset, P[v * 3])); P[v * 3 + 1] = Math.max(y0 + inset, Math.min(y0 + cell - inset, P[v * 3 + 1])); P[v * 3 + 2] = Math.max(z0 + inset, Math.min(z0 + cell - inset, P[v * 3 + 2])); }
  }
  return mended;
}

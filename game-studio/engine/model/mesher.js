// From a net of points to a mesh a renderer can draw: the second half of meshing (grid.js is the first). Every crossing found on
// the grid becomes a four-sided patch between the points of the cells round it. Here the patches are cut into triangles, and each
// point is given what a vertex needs: a normal, a colour, a surface, and which shape owns it.
//
// A point is shared by all the triangles that meet there when the surface is smooth across it, and is copied, once a side, where
// it is not: across an edge sharper than the crease angle (so a box shades flat and a blend shades smooth), and across a crisp
// border between two colours (so a hard join or a painted mark gives a clean line, not a smear one cell wide). Where such a border
// does not already run along an edge of the shape, points beside it are slid onto it first, so the line follows the border
// itself and not the grid.
//
//   for (const progress of meshSteps(C, { cell, crease, maxCells, exact })) ...      // a generator: the work comes in slices
//   its return value: { position, normal, color, surface, shape, index, base, own, ownW, basePos, grid, release, stats, problems }
//   (base, own, ownW, basePos and grid are borrowed working arrays: call release() when done with them)
import { evalAttr, hexToLinear, FINISHES, FINISH_NAMES } from './sdf.js';
import { coarseBounds, makeGrid, allocGrid, freeGrid, findLeaves, topCount, evalCorners, checkLeaves, findCrossings, solvePoints, settleCorners, partSheets, mendFolds, gradient, gradientWide, take } from './grid.js';

const EMPTY = () => ({ position: new Float32Array(0), normal: new Float32Array(0), color: new Float32Array(0), surface: new Float32Array(0), shape: new Uint16Array(0), index: new Uint32Array(0), base: new Int32Array(0), own: new Int32Array(0), ownW: new Float32Array(0), basePos: new Float64Array(0), grid: null, release() {} });
// what each shape looks like: linear colour, and [roughness, metalness, glow, finish number] (100 and more: made of a surface, material/lay.js; matte until it is laid over it)
function looks(C) {
  const n = C.shapes.length, col = new Float32Array(n * 3), surf = new Float32Array(n * 4);
  C.shapes.forEach((s, i) => { const c = hexToLinear(s.color), at = FINISH_NAMES.indexOf(s.finish), fi = at >= 0 ? at : s.finish ? 100 + C.shapes.findIndex((o) => o.finish === s.finish) : 0, f = FINISHES[FINISH_NAMES[at]] || FINISHES.matte, pick = (v, d) => Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : d;
    col.set(c, i * 3); surf[i * 4] = pick(s.rough, f[0]); surf[i * 4 + 1] = pick(s.metal, f[1]); surf[i * 4 + 2] = Number.isFinite(s.glow) ? Math.max(0, Math.min(8, s.glow)) : f[2]; surf[i * 4 + 3] = fi; });
  return { col, surf };
}
// the look at a point, from the shares evalAttr left on C: out[0..2] colour, [3..5] roughness, metalness, glow, [6] finish, [7] owner
function mixLook(C, K, out) {
  const n = C.aN, S = C.aSlot, W = C.aWc; let r = 0, g = 0, b = 0, ro = 0, me = 0, gl = 0, sum = 0, best = -1, bw = 0;
  for (let j = 0; j < n; j++) { const w = W[j]; if (!(w > 0)) continue; const si = S[j] < C.n ? C.iShape[S[j]] : C.gShape[S[j] - C.n], c = si * 3, f = si * 4; r += K.col[c] * w; g += K.col[c + 1] * w; b += K.col[c + 2] * w; ro += K.surf[f] * w; me += K.surf[f + 1] * w; gl += K.surf[f + 2] * w; sum += w; if (w > bw) { bw = w; best = si; } }
  if (!(sum > 0)) { out[0] = out[1] = out[2] = 0.5; out[3] = 0.9; out[4] = 0; out[5] = 0; out[6] = 0; out[7] = 0; return; }
  const k = 1 / sum; out[0] = r * k; out[1] = g * k; out[2] = b * k; out[3] = ro * k; out[4] = me * k; out[5] = gl * k; out[6] = K.surf[best * 4 + 3]; out[7] = best;
}

const L8 = new Float64Array(8), g4 = new Float64Array(4);
const facing = (P, qn, a, b, c, q, tiny) => { const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2], nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, l = Math.sqrt(nx * nx + ny * ny + nz * nz); return l > tiny ? (nx * qn[q] + ny * qn[q + 1] + nz * qn[q + 2]) / l : -2; };

// ---- which patches meet at each point
function begin(G, C, o) {
  const nV = G.nV, nQ = G.nQ, S = G.S, quad = G.quad, start = take(S, 'start', Int32Array, nV + 1).fill(0, 0, nV + 1), vc = take(S, 'vc', Int32Array, nQ * 4), fill = take(S, 'fill', Int32Array, nV + 1);
  for (let i = 0; i < nQ * 4; i++) start[quad[i] + 1]++; for (let v = 0; v < nV; v++) start[v + 1] += start[v];
  for (let v = 0; v < nV; v++) fill[v] = start[v]; for (let i = 0; i < nQ * 4; i++) vc[fill[quad[i]]++] = i;
  return { G, C, o, S, nV, nQ, cell: G.cell, P: G.pos, quad, qn: G.qn, A: G.arena, leaf: G.leaf, K: looks(C), start, vc, cosC: Math.cos(Math.max(1, Math.min(180, o.crease ?? 40)) * Math.PI / 180),
    look: take(S, 'look', Float32Array, nV * 8), own: take(S, 'own', Int32Array, nV * 4).fill(-1, 0, nV * 4), ownW: take(S, 'ownW', Float32Array, nV * 4).fill(0, 0, nV * 4),
    // for points near a crisp border: which border, which step of the point's own programme it is, and how far past it in the field's terms
    bord: take(S, 'bord', Int32Array, nV).fill(-1, 0, nV), bstep: take(S, 'bstep', Int32Array, nV), raw: take(S, 'raw', Float32Array, nV), side: take(S, 'side', Int8Array, nV).fill(0, 0, nV), on: take(S, 'on', Uint8Array, nV).fill(0, 0, nV), borders: 0, thin: 0, nO: 0 };
}
const alike = (K, a, b) => { for (let q = 0; q < 3; q++) if (K.col[a * 3 + q] !== K.col[b * 3 + q]) return false; for (let q = 0; q < 4; q++) if (K.surf[a * 4 + q] !== K.surf[b * 4 + q]) return false; return true; };
// ---- each point's own look, and who owns it
function lookPass(M, from, to) {
  const G = M.G, C = M.C, K = M.K, P = M.P, A = M.A, leaf = M.leaf, look = M.look, own = M.own, ownW = M.ownW, bord = M.bord, bstep = M.bstep, raw = M.raw, side = M.side, on = M.on, tiny = M.cell * 2e-3;
  for (let v = from; v < to; v++) {
    const lo = G.vleaf[v] * 5; evalAttr(C, A, leaf[lo + 3], leaf[lo + 4], P[v * 3], P[v * 3 + 1], P[v * 3 + 2]); mixLook(C, K, L8); for (let q = 0; q < 8; q++) look[v * 8 + q] = L8[q];
    // the four placed shapes with most of the substance here (skin.js turns these into bones)
    const Wg = C.aWg, S = C.aSlot; for (let j = 0; j < C.aN; j++) { const w = Wg[j]; if (!(w > 0) || S[j] >= C.n) continue; let m = 0; for (let q = 1; q < 4; q++) if (ownW[v * 4 + q] < ownW[v * 4 + m]) m = q; if (w > ownW[v * 4 + m]) { ownW[v * 4 + m] = w; own[v * 4 + m] = S[j]; } }
    if (C.bI >= 0 && !(C.bA >= 0 && C.bB >= 0 && alike(K, C.bA, C.bB))) { bord[v] = C.bId; bstep[v] = C.bI; raw[v] = C.bDf; if (Math.abs(C.bDf) <= tiny) on[v] = 1; else side[v] = C.bDf > 0 ? 1 : -1; M.borders++; }      // (a border between two shapes that look the same is no border)
  }
  G.evals += to - from;
}
// No edge of the mesh may run from one side of a crisp border to the other, or the two colours would smear along it. Where one does,
// whichever end is nearer the border is moved onto it, and back onto the surface. How near is measured along the surface: the
// "how far past" divided by how fast that changes along the surface, which two short steps sideways give.
function borderPass(M) {
  const G = M.G, C = M.C, P = M.P, A = M.A, leaf = M.leaf, quad = M.quad, qn = M.qn, start = M.start, vc = M.vc, bord = M.bord, bstep = M.bstep, raw = M.raw, side = M.side, on = M.on, nV = M.nV, nQ = M.nQ, cell = M.cell, S = M.S, e = cell * 0.01, tiny = 1e-9 * cell * cell;
  const along = take(S, 'along', Float32Array, nV), move = take(S, 'move', Float32Array, nV * 3), known = take(S, 'known', Uint8Array, nV).fill(0, 0, nV), step = cell * 0.05, was = [];
  const measure = (v) => {
    known[v] = 1; const lo = G.vleaf[v] * 5, ps = leaf[lo + 3], pe = leaf[lo + 4], px = P[v * 3], py = P[v * 3 + 1], pz = P[v * 3 + 2], df = raw[v]; let nx = 0, ny = 0, nz = 0;
    for (let a = start[v]; a < start[v + 1]; a++) { const ia = (vc[a] >> 2) * 3; nx += qn[ia]; ny += qn[ia + 1]; nz += qn[ia + 2]; }
    const nl = Math.hypot(nx, ny, nz) || 1; nx /= nl; ny /= nl; nz /= nl;
    let tx = Math.abs(nx) < 0.7 ? 0 : -ny, ty = Math.abs(nx) < 0.7 ? -nz : nx, tz = Math.abs(nx) < 0.7 ? ny : 0; const tl = Math.hypot(tx, ty, tz) || 1; tx /= tl; ty /= tl; tz /= tl;      // any direction lying in the surface
    const ux = ny * tz - nz * ty, uy = nz * tx - nx * tz, uz = nx * ty - ny * tx;
    C.wantI = bstep[v]; evalAttr(C, A, ps, pe, px + tx * step, py + ty * step, pz + tz * step); const d1 = (C.wantDf - df) / step; evalAttr(C, A, ps, pe, px + ux * step, py + uy * step, pz + uz * step); const d2 = (C.wantDf - df) / step; C.wantI = -1; G.evals += 2;
    const r2 = d1 * d1 + d2 * d2; if (!(r2 > 0.0025)) { along[v] = 1e9; return; }
    const k = -df / r2; along[v] = Math.abs(df) / Math.sqrt(r2); move[v * 3] = k * (d1 * tx + d2 * ux); move[v * 3 + 1] = k * (d1 * ty + d2 * uy); move[v * 3 + 2] = k * (d1 * tz + d2 * uz);
  };
  // a point all but on the border (one the mesher set on an edge of the shape, to within its own tolerance) counts as on it
  for (let v = 0; v < nV; v++) if (bord[v] >= 0 && !on[v] && Math.abs(raw[v]) < 0.2 * cell) { measure(v); if (along[v] <= 0.08 * cell) { on[v] = 1; side[v] = 0; } }
  // (decided from the distances alone, never from what was decided before: so the answer does not depend on the order the patches come in)
  for (let q = 0; q < nQ; q++) for (let c = 0; c < 4; c++) {
    const u = quad[q * 4 + c], w = quad[q * 4 + ((c + 1) & 3)]; if (bord[u] < 0 || bord[u] !== bord[w] || raw[u] * raw[w] >= 0 || on[u] === 1 || on[w] === 1) continue;
    if (!known[u]) measure(u); if (!known[w]) measure(w); const m = along[u] < along[w] || (along[u] === along[w] && raw[u] > 0) ? u : w; if (along[m] <= cell) on[m] = 2;
  }
  for (let v = 0; v < nV; v++) if (on[v] === 2) side[v] = 0;
  for (let v = 0; v < nV; v++) if (on[v] === 2) {
    let x = P[v * 3] + move[v * 3], y = P[v * 3 + 1] + move[v * 3 + 1], z = P[v * 3 + 2] + move[v * 3 + 2]; const lo = G.vleaf[v] * 5; was.push(v, P[v * 3], P[v * 3 + 1], P[v * 3 + 2]);
    for (let it = 0; it < 2; it++) { gradient(C, A, leaf[lo + 3], leaf[lo + 4], x, y, z, e, g4); G.evals += 5; const l2 = g4[0] * g4[0] + g4[1] * g4[1] + g4[2] * g4[2]; if (!(l2 > 0)) break; const k = g4[3] * e / l2; if (Math.abs(k) * Math.sqrt(l2) > cell) break; x -= g4[0] * k; y -= g4[1] * k; z -= g4[2] * k; }      // back onto the surface
    P[v * 3] = x; P[v * 3 + 1] = y; P[v * 3 + 2] = z;
  }
  // a move that folds a patch over is taken back
  for (let i = was.length - 4; i >= 0; i -= 4) { const v = was[i]; let ok = true;
    for (let a = start[v]; a < start[v + 1] && ok; a++) { const q4 = vc[a] & ~3, q3 = (q4 >> 2) * 3, A3 = quad[q4] * 3, B3 = quad[q4 + 1] * 3, C3 = quad[q4 + 2] * 3, D3 = quad[q4 + 3] * 3;
      for (let k = 0; k < 4; k++) { const w = quad[q4 + k]; if (w !== v && (P[w * 3] - P[v * 3]) ** 2 + (P[w * 3 + 1] - P[v * 3 + 1]) ** 2 + (P[w * 3 + 2] - P[v * 3 + 2]) ** 2 < 1e-4 * cell * cell) ok = false; }      // (nor may it land on a neighbour)
      if (Math.max(Math.min(facing(P, qn, A3, B3, C3, q3, tiny), facing(P, qn, A3, C3, D3, q3, tiny)), Math.min(facing(P, qn, A3, B3, D3, q3, tiny), facing(P, qn, B3, C3, D3, q3, tiny))) < 0.25) ok = false; }
    if (!ok) { P[v * 3] = was[i + 1]; P[v * 3 + 1] = was[i + 2]; P[v * 3 + 2] = was[i + 3]; on[v] = 0; side[v] = raw[v] > 0 ? 1 : -1; } }
}
// ---- folds. A patch may be left so that, whichever way it is cut in two, one half faces into the model: its points were drawn to
// an edge, or pressed against the walls of their cells, in an order that crosses over. The middle of a cell's own crossings never
// does that. So the points of such a patch are eased towards theirs: one point if one will do (the furthest from its middle first,
// halfway before all the way), else all four; and an eased point is put back on the surface if that folds nothing.
const order4 = [0, 1, 2, 3], far4 = [0, 0, 0, 0];
function unfoldPass(M) {
  const G = M.G, C = M.C, P = M.P, A = M.A, leaf = M.leaf, quad = M.quad, qn = M.qn, start = M.start, vc = M.vc, nQ = M.nQ, cell = M.cell, Q = G.qef, tiny = 1e-4 * cell * cell, e = cell * 0.01, inset = cell * 0.002, nxy = G.nx * G.ny; let eased = 0;
  const fold = (q) => { const q4 = q * 4, a = quad[q4] * 3, b = quad[q4 + 1] * 3, c = quad[q4 + 2] * 3, d = quad[q4 + 3] * 3, q3 = q * 3, s1 = Math.min(facing(P, qn, a, b, c, q3, tiny), facing(P, qn, a, c, d, q3, tiny)), s2 = Math.min(facing(P, qn, a, b, d, q3, tiny), facing(P, qn, b, c, d, q3, tiny));
    return Math.max(s1, s2) < 0.02 && !(s1 < -1 && s2 < -1); };                               // (four points in one line are no fold: triangulate opens those)
  const folds = (v) => { let n = 0; for (let a = start[v]; a < start[v + 1]; a++) if (fold(vc[a] >> 2)) n++; return n; };
  const away = (v) => { const o = v * 16, n = Q[o + 12], v3 = v * 3; return n > 0 ? (P[v3] - Q[o + 9] / n) ** 2 + (P[v3 + 1] - Q[o + 10] / n) ** 2 + (P[v3 + 2] - Q[o + 11] / n) ** 2 : 0; };
  const ease = (v, k) => { const o = v * 16, n = Q[o + 12], v3 = v * 3; if (!(n > 0)) return; const mx = Q[o + 9] / n, my = Q[o + 10] / n, mz = Q[o + 11] / n; P[v3] = mx + (P[v3] - mx) * k; P[v3 + 1] = my + (P[v3 + 1] - my) * k; P[v3 + 2] = mz + (P[v3 + 2] - mz) * k; };
  const settle = (v) => {
    const lo = G.vleaf[v] * 5, v3 = v * 3, ox = P[v3], oy = P[v3 + 1], oz = P[v3 + 2], before = folds(v), cI = G.vcell[v], x0 = (G.gx + cI % G.nx) * cell, y0 = (G.gy + Math.floor(cI / G.nx) % G.ny) * cell + G.oy, z0 = (G.gz + Math.floor(cI / nxy)) * cell + G.oz; let x = ox, y = oy, z = oz;
    for (let it = 0; it < 2; it++) { gradient(C, A, leaf[lo + 3], leaf[lo + 4], x, y, z, e, g4); G.evals += 5; const l2 = g4[0] * g4[0] + g4[1] * g4[1] + g4[2] * g4[2]; if (!(l2 > 0)) break; const k = g4[3] * e / l2; if (Math.abs(k) * Math.sqrt(l2) > cell) break; x -= g4[0] * k; y -= g4[1] * k; z -= g4[2] * k; }
    P[v3] = Math.max(x0 + inset, Math.min(x0 + cell - inset, x)); P[v3 + 1] = Math.max(y0 + inset, Math.min(y0 + cell - inset, y)); P[v3 + 2] = Math.max(z0 + inset, Math.min(z0 + cell - inset, z));
    if (folds(v) > before) { P[v3] = ox; P[v3 + 1] = oy; P[v3 + 2] = oz; }
  };
  for (let pass = 0; pass < 3; pass++) {
    let found = 0;
    for (let q = 0; q < nQ; q++) {
      if (!fold(q)) continue; found++; const q4 = q * 4; let done = false;
      for (let c = 0; c < 4; c++) { order4[c] = c; far4[c] = away(quad[q4 + c]); } order4.sort((a, b) => far4[b] - far4[a] || a - b);
      for (let step = 0; step < 2 && !done; step++) for (let c = 0; c < 4 && !done; c++) {
        const v = quad[q4 + order4[c]], v3 = v * 3, ox = P[v3], oy = P[v3 + 1], oz = P[v3 + 2], before = folds(v); if (!(far4[order4[c]] > 0)) continue;
        ease(v, step ? 0 : 0.5); if (!fold(q) && folds(v) < before) { done = true; settle(v); eased++; } else { P[v3] = ox; P[v3 + 1] = oy; P[v3 + 2] = oz; }
      }
      if (!done) for (let c = 0; c < 4; c++) { const v = quad[q4 + c]; if (far4[c] > 0) { ease(v, 0); settle(v); eased++; } }
    }
    if (!found) break;
  }
  return eased;
}
// ---- triangles: each patch is cut along the diagonal that keeps both halves facing the way the surface does, and never across a border
function triangulate(M) {
  const G = M.G, P = M.P, quad = M.quad, qn = M.qn, side = M.side, bord = M.bord, nV = M.nV, nQ = M.nQ, cell = M.cell, S = M.S, tri = M.tri = take(S, 'tri', Int32Array, nQ * 6), tstart = M.tstart = take(S, 'tstart', Int32Array, nV + 1).fill(0, 0, nV + 1), tc = M.tc = take(S, 'tc', Int32Array, nQ * 6), fill = take(S, 'fill', Int32Array, nV + 1), tiny = 1e-4 * cell * cell, borders = M.borders;      // (a sliver thinner than this would have no area at all once its corners are rounded to 32-bit numbers)
  for (let q = 0; q < nQ; q++) {
    const q4 = q * 4, va = quad[q4], vb = quad[q4 + 1], vcc = quad[q4 + 2], vd = quad[q4 + 3], a = va * 3, b = vb * 3, c = vcc * 3, d = vd * 3, q3 = q * 3;
    let s1 = Math.min(facing(P, qn, a, b, c, q3, tiny), facing(P, qn, a, c, d, q3, tiny)), s2 = Math.min(facing(P, qn, a, b, d, q3, tiny), facing(P, qn, b, c, d, q3, tiny));
    if (s1 < -1 && s2 < -1) {
      // all four points in one line (an edge of the shape running straight through four cells): however the patch is cut, a triangle
      // has no area. Two opposite points are eased a hair towards the middles of their cells, which opens it.
      for (const v of [va, vcc]) { const cI = G.vcell[v], x0 = (G.gx + cI % G.nx + 0.5) * cell, y0 = (G.gy + Math.floor(cI / G.nx) % G.ny + 0.5) * cell + G.oy, z0 = (G.gz + Math.floor(cI / (G.nx * G.ny)) + 0.5) * cell + G.oz; P[v * 3] += (x0 - P[v * 3]) * 0.02; P[v * 3 + 1] += (y0 - P[v * 3 + 1]) * 0.02; P[v * 3 + 2] += (z0 - P[v * 3 + 2]) * 0.02; }
      s1 = Math.min(facing(P, qn, a, b, c, q3, tiny), facing(P, qn, a, c, d, q3, tiny)); s2 = Math.min(facing(P, qn, a, b, d, q3, tiny), facing(P, qn, b, c, d, q3, tiny)); M.thin++;
    }
    let first = s1 > s2 + 1e-7; if (!first && !(s2 > s1 + 1e-7)) first = (P[a] - P[c]) ** 2 + (P[a + 1] - P[c + 1]) ** 2 + (P[a + 2] - P[c + 2]) ** 2 <= (P[b] - P[d]) ** 2 + (P[b + 1] - P[d + 1]) ** 2 + (P[b + 2] - P[d + 2]) ** 2;
    if (borders) { if (side[vb] * side[vd] < 0 && bord[vb] === bord[vd] && s1 > 0.2) first = true; else if (side[va] * side[vcc] < 0 && bord[va] === bord[vcc] && s2 > 0.2) first = false; }
    const t = q * 6; if (first) { tri[t] = va; tri[t + 1] = vb; tri[t + 2] = vcc; tri[t + 3] = va; tri[t + 4] = vcc; tri[t + 5] = vd; } else { tri[t] = va; tri[t + 1] = vb; tri[t + 2] = vd; tri[t + 3] = vb; tri[t + 4] = vcc; tri[t + 5] = vd; }
  }
  for (let i = 0; i < nQ * 6; i++) tstart[tri[i] + 1]++; for (let v = 0; v < nV; v++) tstart[v + 1] += tstart[v];
  for (let v = 0; v < nV; v++) fill[v] = tstart[v]; for (let i = 0; i < nQ * 6; i++) tc[fill[tri[i]]++] = i;
  const cap = M.cap = nV + (nV >> 2) + 64; M.position = take(S, 'oP', Float32Array, cap * 3); M.normal = take(S, 'oN', Float32Array, cap * 3); M.color = take(S, 'oC', Float32Array, cap * 3); M.surface = take(S, 'oS', Float32Array, cap * 4); M.shape = take(S, 'oH', Uint16Array, cap); M.base = take(S, 'oB', Int32Array, cap); M.index = new Uint32Array(nQ * 6);
}
// ---- copies of each point: one for every smooth side and every colour that meets there
const grp = new Int32Array(48), key = new Int32Array(48), cl = new Float64Array(48 * 8), clN = new Int32Array(48), clOf = new Int32Array(48), outOf = new Int32Array(48 * 48);
function more(M) { const cap = M.cap * 2, S = M.S, re = (name, old, n) => { if (old.length >= n) return old; const x = new old.constructor(n); x.set(old); S.a[name] = x; return x; }; M.position = re('oP', M.position, cap * 3); M.normal = re('oN', M.normal, cap * 3); M.color = re('oC', M.color, cap * 3); M.surface = re('oS', M.surface, cap * 4); M.shape = re('oH', M.shape, cap); M.base = re('oB', M.base, cap); M.cap = cap; }
function splitPass(M, from, to) {
  const G = M.G, C = M.C, K = M.K, P = M.P, A = M.A, leaf = M.leaf, qn = M.qn, look = M.look, on = M.on, tri = M.tri, tstart = M.tstart, tc = M.tc, cosC = M.cosC, cell = M.cell, cornerOut = M.index, e = cell * 0.01, wide = cell * 0.6, exact = M.o.exact !== false;
  for (let v = from; v < to; v++) {
    const s0 = tstart[v], m = Math.min(48, tstart[v + 1] - s0), px = P[v * 3], py = P[v * 3 + 1], pz = P[v * 3 + 2]; if (m === 0) continue;
    // sides: triangles next to each other round the point belong together unless the surface turns sharply between them
    for (let a = 0; a < m; a++) grp[a] = a;
    let spread = 1;                                                                           // how far apart the patches round the point face, at worst
    for (let a = 0; a < m; a++) { const ca = tc[s0 + a], ta = ca - ca % 3, na = tri[ta + (ca + 1) % 3], pa = tri[ta + (ca + 2) % 3], ia = Math.floor(ca / 6) * 3;
      for (let b = a + 1; b < m; b++) { const cb = tc[s0 + b], tb = cb - cb % 3, ib = Math.floor(cb / 6) * 3, dt = ia === ib ? 1 : qn[ia] * qn[ib] + qn[ia + 1] * qn[ib + 1] + qn[ia + 2] * qn[ib + 2]; if (dt < spread) spread = dt;
        if (dt < cosC || (na !== tri[tb + (cb + 2) % 3] && pa !== tri[tb + (cb + 1) % 3])) continue; let ra = a, rb = b; while (grp[ra] !== ra) ra = grp[ra]; while (grp[rb] !== rb) rb = grp[rb]; if (ra !== rb) grp[Math.max(ra, rb)] = Math.min(ra, rb); } }
    let nG = 0; for (let a = 0; a < m; a++) { let r = a; while (grp[r] !== r) r = grp[r]; grp[a] = r; } for (let a = 0; a < m; a++) key[a] = grp[a] === a ? nG++ : -1; for (let a = 0; a < m; a++) key[a] = key[grp[a]];
    // colours: a point on a crisp border takes, for each triangle, the colour of that triangle's corners that are off the border (they
    // are wholly on its side of it); a triangle with none is looked at a little way in. Triangles that come out alike share.
    let nC = 1; for (let a = 0; a < m; a++) clOf[a] = 0;
    if (on[v]) {
      nC = 0; const lo = G.vleaf[v] * 5;
      for (let a = 0; a < m; a++) {
        const ca = tc[s0 + a], t0 = ca - ca % 3, w1 = tri[t0 + (ca + 1) % 3], w2 = tri[t0 + (ca + 2) % 3], f1 = on[w1] ? 0 : 1, f2 = on[w2] ? 0 : 1;
        const o1 = w1 * 8, o2 = w2 * 8, split = f1 + f2 === 2 && (look[o1 + 6] !== look[o2 + 6] || Math.abs(look[o1] - look[o2]) + Math.abs(look[o1 + 1] - look[o2 + 1]) + Math.abs(look[o1 + 2] - look[o2 + 2]) > 0.06);      // the two disagree: a second border is near; ask instead
        if (f1 + f2 && !split) { const k = 1 / (f1 + f2); for (let q = 0; q < 6; q++) L8[q] = (f1 * look[o1 + q] + f2 * look[o2 + q]) * k; const src = f1 ? o1 : o2; L8[6] = look[src + 6]; L8[7] = look[src + 7]; }
        else { const a3 = tri[t0] * 3, b3 = tri[t0 + 1] * 3, c3 = tri[t0 + 2] * 3, x = px + 0.4 * ((P[a3] + P[b3] + P[c3]) / 3 - px), y = py + 0.4 * ((P[a3 + 1] + P[b3 + 1] + P[c3 + 1]) / 3 - py), z = pz + 0.4 * ((P[a3 + 2] + P[b3 + 2] + P[c3 + 2]) / 3 - pz); evalAttr(C, A, leaf[lo + 3], leaf[lo + 4], x, y, z); mixLook(C, K, L8); G.evals++; }
        let found = -1; for (let c = 0; c < nC && found < 0; c++) { const o8 = c * 8, k = 1 / clN[c]; if (cl[o8 + 6] === L8[6] && Math.abs(cl[o8] * k - L8[0]) < 0.02 && Math.abs(cl[o8 + 1] * k - L8[1]) < 0.02 && Math.abs(cl[o8 + 2] * k - L8[2]) < 0.02 && Math.abs(cl[o8 + 3] * k - L8[3]) < 0.05 && Math.abs(cl[o8 + 4] * k - L8[4]) < 0.05 && Math.abs(cl[o8 + 5] * k - L8[5]) < 0.05) found = c; }
        if (found < 0) { found = nC++; for (let q = 0; q < 6; q++) cl[found * 8 + q] = 0; clN[found] = 0; cl[found * 8 + 6] = L8[6]; cl[found * 8 + 7] = L8[7]; }
        for (let q = 0; q < 6; q++) cl[found * 8 + q] += L8[q]; clN[found]++; clOf[a] = found;
      }
    }
    for (let q = 0; q < nG * nC; q++) outOf[q] = -1;
    for (let a = 0; a < m; a++) {
      const slot = key[a] * nC + clOf[a]; let ov = outOf[slot];
      if (ov < 0) {
        ov = outOf[slot] = M.nO++; if (M.nO > M.cap) more(M);
        const position = M.position, normal = M.normal, color = M.color, surface = M.surface;
        position[ov * 3] = px; position[ov * 3 + 1] = py; position[ov * 3 + 2] = pz; M.base[ov] = v;
        // The normal is the field's own slope, checked against the way this side's triangles really face (rx, ry, rz) so that a slope taken
        // on the wrong side of an edge is never used. With one smooth side the slope is taken at the point, over most of a cell, which
        // irons out the faint facets of a curve drawn as short straight pieces; on an edge it is taken a little way into the side. Where
        // the patches round the point all face one way (a flat face) their own normal is already exact and nothing is asked.
        let rx = 0, ry = 0, rz = 0, hx = 0, hy = 0, hz = 0, cx = 0, cy = 0, cz = 0, cn = 0;
        for (let b = 0; b < m; b++) if (key[b] === key[a]) { const cb = tc[s0 + b], t0 = cb - cb % 3, A3 = tri[t0] * 3, B3 = tri[t0 + 1] * 3, C3 = tri[t0 + 2] * 3, ib = Math.floor(cb / 6) * 3;
          const ux = P[B3] - P[A3], uy = P[B3 + 1] - P[A3 + 1], uz = P[B3 + 2] - P[A3 + 2], vx = P[C3] - P[A3], vy = P[C3 + 1] - P[A3 + 1], vz = P[C3 + 2] - P[A3 + 2];
          rx += uy * vz - uz * vy; ry += uz * vx - ux * vz; rz += ux * vy - uy * vx; hx += qn[ib]; hy += qn[ib + 1]; hz += qn[ib + 2]; cx += P[A3] + P[B3] + P[C3]; cy += P[A3 + 1] + P[B3 + 1] + P[C3 + 1]; cz += P[A3 + 2] + P[B3 + 2] + P[C3 + 2]; cn += 3; }
        const rl = Math.hypot(rx, ry, rz), hl = Math.hypot(hx, hy, hz) || 1; hx /= hl; hy /= hl; hz /= hl; if (rl > 0) { rx /= rl; ry /= rl; rz /= rl; } else { rx = hx; ry = hy; rz = hz; }
        const agree = hx * rx + hy * ry + hz * rz; let nx = agree > 0.7 ? hx : rx, ny = agree > 0.7 ? hy : ry, nz = agree > 0.7 ? hz : rz;
        if (exact && !(nG === 1 ? spread > 0.99999 && agree > 0.9999 : agree >= 0.94)) {
          const lo = G.vleaf[v] * 5; let gl = 0;
          if (nG === 1) { gradientWide(C, A, leaf[lo + 3], leaf[lo + 4], px, py, pz, wide, g4); G.evals += 6; gl = Math.hypot(g4[0], g4[1], g4[2]); if (!(gl > 0 && (g4[0] * rx + g4[1] * ry + g4[2] * rz) / gl > 0.94)) { gradient(C, A, leaf[lo + 3], leaf[lo + 4], px, py, pz, e, g4); G.evals += 5; gl = Math.hypot(g4[0], g4[1], g4[2]); } }
          else { gradient(C, A, leaf[lo + 3], leaf[lo + 4], px + 0.3 * (cx / cn - px), py + 0.3 * (cy / cn - py), pz + 0.3 * (cz / cn - pz), e, g4); G.evals += 5; gl = Math.hypot(g4[0], g4[1], g4[2]); }
          if (gl > 0 && (g4[0] * rx + g4[1] * ry + g4[2] * rz) / gl > 0.7) { nx = g4[0] / gl; ny = g4[1] / gl; nz = g4[2] / gl; }
        }
        normal[ov * 3] = nx; normal[ov * 3 + 1] = ny; normal[ov * 3 + 2] = nz;
        if (on[v]) { const o8 = clOf[a] * 8, k = 1 / clN[clOf[a]]; color[ov * 3] = cl[o8] * k; color[ov * 3 + 1] = cl[o8 + 1] * k; color[ov * 3 + 2] = cl[o8 + 2] * k; surface[ov * 4] = cl[o8 + 3] * k; surface[ov * 4 + 1] = cl[o8 + 4] * k; surface[ov * 4 + 2] = cl[o8 + 5] * k; surface[ov * 4 + 3] = cl[o8 + 6]; M.shape[ov] = cl[o8 + 7]; }
        else { const o8 = v * 8; color[ov * 3] = look[o8]; color[ov * 3 + 1] = look[o8 + 1]; color[ov * 3 + 2] = look[o8 + 2]; surface[ov * 4] = look[o8 + 3]; surface[ov * 4 + 1] = look[o8 + 4]; surface[ov * 4 + 2] = look[o8 + 5]; surface[ov * 4 + 3] = look[o8 + 6]; M.shape[ov] = look[o8 + 7]; }
      }
      cornerOut[tc[s0 + a]] = ov;
    }
  }
}

export function* meshSteps(C, o = {}) {
  const t0 = Date.now(), problems = [], maxCells = o.maxCells || 3e6, B = coarseBounds(C);
  if (!B) return { ...EMPTY(), stats: { triangles: 0, vertices: 0, points: 0, ms: 0, cells: 0, evals: 0, blocks: 0, detail: o.cell, grid: [0, 0, 0], coarsened: false, thin: 0, mended: 0 }, problems };
  let h = o.cell, G = makeGrid(C, B[0], B[1], h), coarsened = false, kept = false;
  while (G.cells > maxCells || Math.max(G.nx, G.ny, G.nz) > 768) { h *= Math.max(1.04, Math.cbrt(G.cells / maxCells) * 1.01); G = makeGrid(C, B[0], B[1], h); coarsened = true; }
  if (coarsened) problems.push({ id: 'model', path: 'settings.detail', message: `the model is too large to build at a detail of ${+o.cell.toPrecision(3)} m; it was built at ${+h.toPrecision(3)} m instead (a larger number is coarser)` });
  const cell = G.cell; C.band = 3.2 * cell; C.hardK = 1.25 * cell; C.wantI = -1;      // a blend or a paint edge narrower than a cell or so is a crisp border: see evalAttr
  allocGrid(G);
  try {
    yield 0.02;
    const tops = topCount(G); for (let t = 0; t < tops; t += 16) { findLeaves(G, t, Math.min(tops, t + 16)); yield 0.02 + 0.10 * Math.min(1, (t + 16) / tops); }
    const nL0 = G.nLeaf; for (let L = 0; L < nL0; L += 512) { evalCorners(G, L, Math.min(nL0, L + 512)); yield 0.12 + 0.2 * Math.min(1, (L + 512) / nL0); }
    for (let L = 0; L < nL0; L += 2048) checkLeaves(G, L, Math.min(nL0, L + 2048));
    const nL = G.nLeaf; for (let L = 0; L < nL; L += 256) { findCrossings(G, L, Math.min(nL, L + 256)); yield 0.32 + 0.3 * Math.min(1, (L + 256) / nL); }
    const nV = G.nV, nQ = G.nQ; for (let v = 0; v < nV; v += 4096) solvePoints(G, v, Math.min(nV, v + 4096));
    if (nV) { settleCorners(G); partSheets(G); } const mended = nV ? mendFolds(G) : 0; if (mended) partSheets(G);      // (two points put back into one cell can land on the same corner of it)
    yield 0.66;
    if (G.clipped) problems.push({ id: 'model', path: 'shapes', message: 'part of the model reaches beyond the space set aside for it and was closed off flat there' });
    if (!nV) return { ...EMPTY(), stats: { triangles: 0, vertices: 0, points: 0, ms: Date.now() - t0, cells: G.cells, evals: G.evals, blocks: G.nLeaf, detail: +h.toPrecision(6), grid: [G.nx, G.ny, G.nz], coarsened, thin: 0, mended: 0 }, problems };
    const M = begin(G, C, o), eased = unfoldPass(M);
    for (let v = 0; v < nV; v += 2048) { lookPass(M, v, Math.min(nV, v + 2048)); yield 0.66 + 0.1 * Math.min(1, (v + 2048) / nV); }
    if (M.borders) borderPass(M);
    triangulate(M); yield 0.8;
    for (let v = 0; v < nV; v += 2048) { splitPass(M, v, Math.min(nV, v + 2048)); yield 0.8 + 0.17 * Math.min(1, (v + 2048) / nV); }
    const nO = M.nO; kept = true;
    return { position: M.position.slice(0, nO * 3), normal: M.normal.slice(0, nO * 3), color: M.color.slice(0, nO * 3), surface: M.surface.slice(0, nO * 4), shape: M.shape.slice(0, nO), index: M.index, base: M.base.subarray(0, nO), own: M.own, ownW: M.ownW, basePos: M.P.subarray(0, nV * 3), grid: G, release: () => freeGrid(G),
      stats: { triangles: nQ * 2, vertices: nO, points: nV, ms: Date.now() - t0, cells: G.cells, evals: G.evals, blocks: G.nLeaf, detail: +h.toPrecision(6), grid: [G.nx, G.ny, G.nz], coarsened, thin: M.thin, mended: mended + eased }, problems };
  } finally { if (!kept) freeGrid(G); }      // (when the mesh is handed over its user gives the working arrays back)
}

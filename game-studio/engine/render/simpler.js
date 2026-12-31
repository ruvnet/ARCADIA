// Making a mesh simpler, and knowing from where it can be told from the mesh itself. The same steps wherever it is done: beforehand for the
// shelf's models (tools/lod/levels.mjs) and in the page for what is made there (render/lod.js, in the worker render/simpler_work.js).
// Nothing here knows of a screen or of three.js.
//
// A mesh here is { V, stride, uv?, colour?, I }: numbers by the corner (position first, then the normal; uv, colour: where in a corner
// they are) and the list of triangles. A simpler version is another, shorter list over the same corners.
//
//   simpler(M, mesh, { size, steps }) -> { levels: [{ I, error }], shade: { I, error } | null }      M: meshoptimizer's simplifier
//   unlike(mesh, I, J, pixel) -> [over all, at the worst place]     how different two lists look where a pixel is so many metres wide
//   stray(mesh, I, J) -> metres      how far apart their surfaces lie: of either, 99 hundredths are no further than this from the other
//   weld(mesh) -> mesh               corners that are one and the same corner made one (a mesh made in code has three to every triangle)
//
// The error of a level is a length: where that is no more than a pixel, nobody can tell it from the model. It is not taken from the
// simplifier's own estimate, nor from distances alone: a sign that has lost its lettering lies nowhere far from the sign, and a chair
// without a leg is a chair but for a hundredth. So both are drawn, small, from six sides, lit from three, with a pattern where the picture on the
// surface would be, and the two drawings are compared as a whole and in their worst corner (the idea of judging by pictures: Lindstrom
// and Turk, Image-driven Simplification, 2000). Of several ways to simplify, the one with the fewest triangles that passes is kept.
export const STEPS = [1 / 400, 1 / 120, 1 / 34];      // a thing 400, 120 and 34 pixels large
const ALL = [0.04, 0.065, 0.1], WORST = 0.12, SHADE = 0.012, WORTH = 0.72;      // how unlike it may be: over all (the smaller the drawing, the more of it is outline), and in its worst corner
// (SHADE: a shadow map's finest grain is about two centimetres, and half of that is not seen. WORTH: a level must be this much shorter than the one before)
// how a corner is held to what it was: [normals, picture, may seams in the picture be crossed], the freest first
const WAYS = [[0.12, 0.4, true], [0.3, 1, true], [0.25, 0.8, false], [0.6, 2, false], [1.2, 4, false]];

export function sizeOf(meshes) { const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (const { V, stride } of meshes) for (let i = 0; i < V.length; i += stride) for (let c = 0; c < 3; c++) { const q = V[i + c]; if (q < lo[c]) lo[c] = q; if (q > hi[c]) hi[c] = q; } return Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]); }

export function simpler(M, mesh, o = {}) {
  const { V, stride, I } = mesh, n = V.length / stride, size = o.size || sizeOf([mesh]), pos = new Float32Array(n * 3), uv = mesh.uv ?? -1, col = mesh.colour ?? -1, k = 3 + (uv >= 0 ? 2 : 0) + (col >= 0 ? 3 : 0), at = new Float32Array(n * k), per = uv >= 0 ? perPicture(V, stride, uv, I) / size : 0;
  for (let i = 0; i < n; i++) { const a = i * stride; let b = i * k; for (let c = 0; c < 3; c++) { pos[i * 3 + c] = V[a + c]; at[b++] = V[a + 3 + c]; } if (uv >= 0) { at[b++] = V[a + uv]; at[b++] = V[a + uv + 1]; } if (col >= 0) for (let c = 0; c < 3; c++) at[b++] = V[a + col + c]; }
  const make = ([wn, wu, over], e) => M.simplifyWithAttributes(I, pos, 3, at, k, [wn, wn, wn, ...(uv >= 0 ? [wu * per, wu * per] : []), ...(col >= 0 ? [wn * 4, wn * 4, wn * 4] : [])], null, 0, e, ['ErrorAbsolute', 'Prune', ...(over ? ['Permissive'] : [])])[0];
  const levels = [], ways = o.ways || WAYS; let last = I.length;
  for (const [step, s] of (o.steps || STEPS).entries()) {
    const px = s * size, tries = []; for (const way of ways) for (const f of [2, 1, 0.5]) { const list = make(way, px * f); if (list.length >= 3 && list.length <= last * WORTH) tries.push(list); } tries.sort((a, b) => a.length - b.length);
    for (let i = 0, seen = 0, was = 0; i < tries.length && seen < 12; i++) { const list = tries[i]; if (list.length < was * 1.08) continue; seen++; was = list.length; const d = unlike(mesh, I, list, px); if (d[0] > ALL[Math.min(step, 2)] || d[1] > WORST) continue; levels.push({ I: list, error: px, unlike: d }); last = list.length; break; }      // (tries that hardly differ in length are not all looked at)
  }
  // for shadows: looked at with the grain of a shadow map, and only for its outline
  let shade = null; if (o.shade !== false && I.length > 600) { const goal = Math.min(SHADE, size * 0.01); for (const f of [2, 1, 0.5]) { const list = M.simplify(I, pos, 3, 0, goal * f, ['ErrorAbsolute', 'Prune', 'Permissive'])[0]; if (list.length < 3 || list.length > I.length * WORTH) continue; const d = unlike(mesh, I, list, 0.024, true); if (d[1] <= WORST * 1.6) { shade = { I: list, error: goal * f }; break; } } }
  return { levels, shade };
}
// how many metres of surface one whole picture spans
function perPicture(V, stride, uv, I) { let a = 0, b = 0; for (let t = 0; t < I.length; t += 3) { const p = I[t] * stride, q = I[t + 1] * stride, r = I[t + 2] * stride, ux = V[q] - V[p], uy = V[q + 1] - V[p + 1], uz = V[q + 2] - V[p + 2], vx = V[r] - V[p], vy = V[r + 1] - V[p + 1], vz = V[r + 2] - V[p + 2]; a += Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx); b += Math.abs((V[q + uv] - V[p + uv]) * (V[r + uv + 1] - V[p + uv + 1]) - (V[q + uv + 1] - V[p + uv + 1]) * (V[r + uv] - V[p + uv])); } return b > 1e-12 ? Math.sqrt(a / b) : 0; }

// ---- how different two look
const SIDES = [[30, 22], [150, 22], [270, 22], [90, -8], [210, 55], [330, 8]].map(([yaw, up]) => { const y = yaw * Math.PI / 180, p = up * Math.PI / 180, f = [Math.sin(y) * Math.cos(p), Math.sin(p), Math.cos(y) * Math.cos(p)], r = [Math.cos(y), 0, -Math.sin(y)], u = [f[1] * r[2] - f[2] * r[1], f[2] * r[0] - f[0] * r[2], f[0] * r[1] - f[1] * r[0]]; return { f, r, u }; }), LAMPS = [[0.5, 0.75, 0.43], [-0.72, 0.42, 0.55], [0.1, 0.35, -0.93]], BLOCK = 4, MOST = 420;
function draw({ V, stride, uv, colour }, I, side, box, step, w, h, Z, P, bare) {      // P: four numbers a point: how much of it is covered, and three lit colours
  Z.fill(-1e9); P.fill(0); const { f, r, u } = side, X = new Float32Array(3), Y = new Float32Array(3), D = new Float32Array(3), C = new Float32Array(9);
  for (let t = 0; t < I.length; t += 3) {
    for (let k = 0; k < 3; k++) { const a = I[t + k] * stride, x = V[a], y = V[a + 1], z = V[a + 2]; X[k] = (x * r[0] + y * r[1] + z * r[2] - box[0]) / step; Y[k] = (x * u[0] + y * u[1] + z * u[2] - box[1]) / step; D[k] = x * f[0] + y * f[1] + z * f[2]; }
    const area = (X[1] - X[0]) * (Y[2] - Y[0]) - (Y[1] - Y[0]) * (X[2] - X[0]); if (!(area > 1e-9)) continue;      // (what is turned away is not seen; a sheet with two sides has triangles for both)
    const xa = Math.max(0, Math.ceil(Math.min(X[0], X[1], X[2]) - 0.5)), xb = Math.min(w - 1, Math.floor(Math.max(X[0], X[1], X[2]) - 0.5)), ya = Math.max(0, Math.ceil(Math.min(Y[0], Y[1], Y[2]) - 0.5)), yb = Math.min(h - 1, Math.floor(Math.max(Y[0], Y[1], Y[2]) - 0.5)); if (xa > xb || ya > yb) continue;
    if (!bare) for (let k = 0; k < 3; k++) { const a = I[t + k] * stride, nx = V[a + 3], ny = V[a + 4], nz = V[a + 5], q = uv >= 0 ? 0.72 + 0.28 * Math.sin(V[a + uv] * 19 + 1) * Math.cos(V[a + uv + 1] * 17) : 1; for (let c = 0; c < 3; c++) { const l = LAMPS[c]; C[k * 3 + c] = (0.3 + 0.7 * Math.max(0, nx * l[0] + ny * l[1] + nz * l[2])) * q * (colour >= 0 ? Math.min(1, 0.25 + V[a + colour + c]) : 1); } }
    const s = 1 / area; for (let y = ya; y <= yb; y++) for (let x = xa; x <= xb; x++) { const px = x + 0.5 - X[0], py = y + 0.5 - Y[0], b = (px * (Y[2] - Y[0]) - py * (X[2] - X[0])) * s, c = ((X[1] - X[0]) * py - (Y[1] - Y[0]) * px) * s; if (b < 0 || c < 0 || b + c > 1) continue; const a = 1 - b - c, z = D[0] * a + D[1] * b + D[2] * c, i = y * w + x; if (z <= Z[i]) continue; Z[i] = z; P[i * 4] = 1; if (!bare) for (let k = 0; k < 3; k++) P[i * 4 + 1 + k] = C[k] * a + C[3 + k] * b + C[6 + k] * c; }
  }
}
const kept = new WeakMap();      // (the mesh itself is compared with one version after another: its own drawings are kept)
export function unlike(mesh, I, J, pixel, bare = false, most = MOST) {
  const { V, stride } = mesh; let sum = 0, seen = 0, worst = 0; let K = kept.get(I); if (!K || K.pixel !== pixel || K.bare !== bare) kept.set(I, K = { pixel, bare, sides: [], fine: Math.max(2, Math.min(8, Math.round(800 * pixel / sizeOf([mesh])))) });
  const FINE = K.fine, step = pixel / FINE;      // (so many points to a pixel's side: the smaller the drawing, the more, or chance would decide what a thin bar looks like)
  SIDES.forEach((side, n) => {
    if (bare && n > 3) return; let own = K.sides[n]; const { r, u } = side;
    if (!own) { const lo = [1e9, 1e9], hi = [-1e9, -1e9]; for (const i of I) { const a = i * stride, x = V[a] * r[0] + V[a + 1] * r[1] + V[a + 2] * r[2], y = V[a] * u[0] + V[a + 1] * u[1] + V[a + 2] * u[2]; if (x < lo[0]) lo[0] = x; if (x > hi[0]) hi[0] = x; if (y < lo[1]) lo[1] = y; if (y > hi[1]) hi[1] = y; }
      const cells = (d) => FINE * BLOCK * Math.min(Math.ceil(most / BLOCK), Math.ceil(d / pixel / BLOCK) + 1), w = cells(hi[0] - lo[0]), h = cells(hi[1] - lo[1]), P = new Float32Array(w * h * 4); draw(mesh, I, side, lo, step, w, h, new Float32Array(w * h), P, bare); own = K.sides[n] = { box: lo, w, h, P }; }
    const { w, h, P } = own, Q = new Float32Array(w * h * 4); draw(mesh, J, side, own.box, step, w, h, new Float32Array(w * h), Q, bare);
    // pixel by pixel, each the middle of its points; and block by block, for a leg that is gone is little of a chair, and all there was where it stood
    const pw = w / FINE, ph = h / FINE, B = new Float32Array((pw / BLOCK) * (ph / BLOCK)); for (let y = 0; y < ph; y++) for (let x = 0; x < pw; x++) { let cover = 0, d = 0; const m = [0, 0, 0, 0]; for (let j = 0; j < FINE; j++) for (let i = 0; i < FINE; i++) { const a = ((y * FINE + j) * w + x * FINE + i) * 4; cover += Math.max(P[a], Q[a]); for (let c = 0; c < 4; c++) m[c] += P[a + c] - Q[a + c]; } if (!cover) continue; d = bare ? Math.abs(m[0]) : Math.max(Math.abs(m[0]) * 0.6, (Math.abs(m[1]) + Math.abs(m[2]) + Math.abs(m[3])) / 3 * 0.9); sum += d; seen += cover; B[Math.floor(y / BLOCK) * (pw / BLOCK) + Math.floor(x / BLOCK)] += d / (FINE * FINE * BLOCK * BLOCK); }
    B.sort(); let some = 0; while (some < B.length && B[some] <= 0) some++; const top = B[B.length - 1 - Math.floor((B.length - some) * 0.01)]; if (top > worst) worst = top; });
  return [seen ? sum / seen : 0, worst];
}

// ---- how far apart two surfaces lie
// the squared distance from a point to a triangle (Ericson, Real-Time Collision Detection, 5.1.5: by the region the point lies in)
function apart(V, p, q, r, x, y, z) {
  const ax = V[p], ay = V[p + 1], az = V[p + 2], abx = V[q] - ax, aby = V[q + 1] - ay, abz = V[q + 2] - az, acx = V[r] - ax, acy = V[r + 1] - ay, acz = V[r + 2] - az, apx = x - ax, apy = y - ay, apz = z - az, d1 = abx * apx + aby * apy + abz * apz, d2 = acx * apx + acy * apy + acz * apz;
  const far = (u, v) => { const X = apx - abx * u - acx * v, Y = apy - aby * u - acy * v, Z = apz - abz * u - acz * v; return X * X + Y * Y + Z * Z; };
  if (d1 <= 0 && d2 <= 0) return far(0, 0); const bpx = apx - abx, bpy = apy - aby, bpz = apz - abz, d3 = abx * bpx + aby * bpy + abz * bpz, d4 = acx * bpx + acy * bpy + acz * bpz; if (d3 >= 0 && d4 <= d3) return far(1, 0);
  const vc = d1 * d4 - d3 * d2; if (vc <= 0 && d1 >= 0 && d3 <= 0) return far(d1 / (d1 - d3), 0); const cpx = apx - acx, cpy = apy - acy, cpz = apz - acz, d5 = abx * cpx + aby * cpy + abz * cpz, d6 = acx * cpx + acy * cpy + acz * cpz; if (d6 >= 0 && d5 <= d6) return far(0, 1);
  const vb = d5 * d2 - d1 * d6; if (vb <= 0 && d2 >= 0 && d6 <= 0) return far(0, d2 / (d2 - d6)); const va = d3 * d6 - d5 * d4; if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) { const w = (d4 - d3) / (d4 - d3 + d5 - d6); return far(1 - w, w); }
  const s = 1 / (va + vb + vc); return Number.isFinite(s) ? far(vb * s, vc * s) : Math.min(far(0, 0), far(1, 0), far(0, 1));
}
const SAMPLES = 5000;
function oneWay(V, stride, from, to) {
  const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (const i of to) for (let c = 0; c < 3; c++) { const q = V[i * stride + c]; if (q < lo[c]) lo[c] = q; if (q > hi[c]) hi[c] = q; }
  const span = Math.max(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2], 1e-6), cell = span / Math.max(4, Math.min(40, Math.cbrt(to.length / 3) * 2)), N = [0, 1, 2].map((c) => Math.floor((hi[c] - lo[c]) / cell) + 1), heads = new Int32Array(N[0] * N[1] * N[2] + 1), at = (c, v) => Math.max(0, Math.min(N[c] - 1, Math.floor((v - lo[c]) / cell)));
  const T = to.length / 3, reach = (t, f) => { const p = to[t * 3] * stride, q = to[t * 3 + 1] * stride, r = to[t * 3 + 2] * stride, b = [0, 1, 2].map((c) => [at(c, Math.min(V[p + c], V[q + c], V[r + c])), at(c, Math.max(V[p + c], V[q + c], V[r + c]))]); for (let z = b[2][0]; z <= b[2][1]; z++) for (let y = b[1][0]; y <= b[1][1]; y++) for (let x = b[0][0]; x <= b[0][1]; x++) f((z * N[1] + y) * N[0] + x); };
  for (let t = 0; t < T; t++) reach(t, (c) => { heads[c + 1]++; }); for (let i = 1; i < heads.length; i++) heads[i] += heads[i - 1]; const fill = heads.slice(), list = new Int32Array(heads[heads.length - 1]); for (let t = 0; t < T; t++) reach(t, (c) => { list[fill[c]++] = t; });
  const seen = new Int32Array(T).fill(-1); let id = 0;
  // the squares are looked through in shells, from the one the point is in outwards, until nothing nearer can come
  const ask = (x, y, z) => { id++; let best = Infinity; const cx = at(0, x), cy = at(1, y), cz = at(2, z), most = Math.max(...N);
    for (let ring = 0; ring <= most; ring++) { if (ring > 0 && best <= (Math.max(0, ring - 1) * cell) ** 2) break; for (let k = Math.max(0, cz - ring); k <= Math.min(N[2] - 1, cz + ring); k++) for (let j = Math.max(0, cy - ring); j <= Math.min(N[1] - 1, cy + ring); j++) { const shell = Math.abs(k - cz) === ring || Math.abs(j - cy) === ring; for (let i = cx - ring; i <= cx + ring; i += shell || ring === 0 ? 1 : 2 * ring) { if (i < 0 || i >= N[0]) continue; const c = (k * N[1] + j) * N[0] + i; for (let h = heads[c]; h < heads[c + 1]; h++) { const t = list[h]; if (seen[t] === id) continue; seen[t] = id; const d = apart(V, to[t * 3] * stride, to[t * 3 + 1] * stride, to[t * 3 + 2] * stride, x, y, z); if (d < best) best = d; } } } }
    return best; };
  // points spread evenly over the surface: one to every so much of it, wherever the triangles' borders are
  let all = 0; const area = (t) => { const p = from[t] * stride, q = from[t + 1] * stride, r = from[t + 2] * stride, ux = V[q] - V[p], uy = V[q + 1] - V[p + 1], uz = V[q + 2] - V[p + 2], vx = V[r] - V[p], vy = V[r + 1] - V[p + 1], vz = V[r + 2] - V[p + 2]; return Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx); }; for (let t = 0; t < from.length; t += 3) all += area(t); if (!(all > 0)) return 0;
  const step = all / SAMPLES, D = new Float64Array(SAMPLES + 2); let due = step / 2, n = 0; for (let t = 0; t < from.length; t += 3) { due -= area(t); while (due < 0 && n < D.length) { let u = (n * 0.7548776662466927) % 1, v = (n * 0.5698402909980532) % 1; if (u + v > 1) { u = 1 - u; v = 1 - v; } const p = from[t] * stride, q = from[t + 1] * stride, r = from[t + 2] * stride, w = 1 - u - v; D[n++] = ask(V[p] * w + V[q] * u + V[r] * v, V[p + 1] * w + V[q + 1] * u + V[r + 1] * v, V[p + 2] * w + V[q + 2] * u + V[r + 2] * v); due += step; } }
  const S = D.subarray(0, n).sort(); return Math.sqrt(S[Math.min(n - 1, Math.floor(n * 0.99))]);
}
export const stray = (mesh, I, J) => Math.max(oneWay(mesh.V, mesh.stride, I, J), oneWay(mesh.V, mesh.stride, J, I));

// ---- a mesh made in code has three corners to every triangle; those that are the same in every number are one. of: which old corner each new one was
export function weld({ V, stride, uv, colour, I }) {
  const n = V.length / stride, seat = new Map(), to = new Uint32Array(n), of = [], bits = new Int32Array(1), num = new Float32Array(bits.buffer);
  for (let i = 0; i < n; i++) { let key = ''; for (let c = 0; c < stride; c++) { num[0] = Math.round(V[i * stride + c] * 1e4) / 1e4 + 0; key += bits[0].toString(36) + '.'; } let k = seat.get(key); if (k === undefined) { seat.set(key, k = of.length); of.push(i); } to[i] = k; }
  const W = new Float32Array(of.length * stride); of.forEach((i, k) => W.set(V.subarray(i * stride, (i + 1) * stride), k * stride)); const J = new Uint32Array(I ? I.length : n); for (let i = 0; i < J.length; i++) J[i] = to[I ? I[i] : i];
  const T = []; for (let t = 0; t < J.length; t += 3) if (J[t] !== J[t + 1] && J[t + 1] !== J[t + 2] && J[t] !== J[t + 2]) T.push(J[t], J[t + 1], J[t + 2]); return { V: W, stride, uv, colour, I: Uint32Array.from(T), of: Uint32Array.from(of) };
}

// The solid inside a thing: boxes that lie wholly behind its surface, so that whoever looks at the thing from outside, from any side,
// sees its surface and never one of them. They stand for the thing where the question is what it hides (render/solids.js). A house is
// a shell of walls and roof with a room inside; a wall is two skins with nothing between; a rack or a fence with gaps has none at all.
//
// The space round the thing is cut into small cubes. Those a triangle passes through are skin. Then the open air is let in from all
// round (not from below: nobody looks from under the ground) and flows from cube to cube wherever there is no skin. What it does not
// reach is shut in, and the largest boxes that fit into that are the answer. Any way in, a door that stands open or a slit wider than
// a cube, lets the air through, and then the room is no longer solid.
// (Boxes of shut-in cubes as things to hide behind: B. Darnell, "Automated Occluders for GPU Culling", 2011. The plan of a triangle's cubes, column by
// column, is Schwarz and Seidel's, 2010.)
//
//   solidIn(tris, { lo, hi, cube, most }) -> [[middle x, y, z, half x, y, z], ...]     tris: nine numbers a triangle; lo, hi: where to look
//   solidly(tris, o)                         the same in many small steps, for a page that has frames to draw: a generator
export function solidIn(tris, o) { const it = solidly(tris, o); for (;;) { const r = it.next(); if (r.done) return r.value; } }
export function* solidly(tris, o) {
  const { lo, hi } = o, ext = [hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]], thin = Math.min(...ext); if (!(thin > 0.08) || !tris.length) return [];
  let c = o.cube || Math.min(0.14, Math.max(0.045, thin / 9)); const LIMIT = 420000; for (;;) { const n = (Math.ceil(ext[0] / c) + 4) * (Math.ceil(ext[1] / c) + 3) * (Math.ceil(ext[2] / c) + 4); if (n <= LIMIT) break; c *= Math.max(1.02, Math.cbrt(n / LIMIT)); }
  // (two cubes more on every side but below, for the air to stand in: the outermost is always air)
  const nx = Math.ceil(ext[0] / c) + 4, ny = Math.ceil(ext[1] / c) + 3, nz = Math.ceil(ext[2] / c) + 4, x0 = lo[0] - 2 * c - (((nx - 4) * c - ext[0]) / 2), y0 = lo[1] - c * 0.5, z0 = lo[2] - 2 * c - (((nz - 4) * c - ext[2]) / 2), N = nx * ny * nz, V = new Uint8Array(N), Y = nx, Z = nx * ny, org = [x0, y0, z0], dim = [nx, ny, nz], step = [1, Y, Z], G = { head: new Int32Array(N).fill(-1), next: new Int32Array(65536), tri: new Int32Array(65536), n: 0 };      // (G: which triangles pass through each cube, as chains)
  for (let t = 0; t < tris.length; t += 9000) { skin(tris, V, G, org, dim, step, c, t, Math.min(tris.length, t + 9000)); yield; }
  // the air: from the outermost layer of all sides but the lowest
  const queue = new Int32Array(N); let q0 = 0, q1 = 0; const seed = (i) => { if (!V[i]) { V[i] = 2; queue[q1++] = i; } };
  for (let z = 0; z < nz; z++) for (let y = 0; y < ny; y++) { seed(y * Y + z * Z); seed(nx - 1 + y * Y + z * Z); } for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) { seed(x + y * Y); seed(x + y * Y + (nz - 1) * Z); } for (let z = 0; z < nz; z++) for (let x = 0; x < nx; x++) seed(x + (ny - 1) * Y + z * Z);
  while (q0 < q1) { if ((q0 & 16383) === 16383) yield; const i = queue[q0++], x = i % nx, y = ((i / Y) | 0) % ny, z = (i / Z) | 0; if (x > 0 && !V[i - 1]) { V[i - 1] = 2; queue[q1++] = i - 1; } if (x < nx - 1 && !V[i + 1]) { V[i + 1] = 2; queue[q1++] = i + 1; } if (y > 0 && !V[i - Y]) { V[i - Y] = 2; queue[q1++] = i - Y; } if (y < ny - 1 && !V[i + Y]) { V[i + Y] = 2; queue[q1++] = i + Y; } if (z > 0 && !V[i - Z]) { V[i - Z] = 2; queue[q1++] = i - Z; } if (z < nz - 1 && !V[i + Z]) { V[i + Z] = 2; queue[q1++] = i + Z; } }
  // Shut in: neither air nor touching it. (Skin inside a house, a floor or a beam, is as good as room; skin that the air touches is the surface itself)
  const S = new Uint8Array(N); let shut = 0; for (let z = 1; z < nz - 1; z++) for (let y = 0; y < ny - 1; y++) for (let x = 1; x < nx - 1; x++) { const i = x + y * Y + z * Z; if (V[i] === 2) continue; if (V[i] === 1 && (V[i - 1] === 2 || V[i + 1] === 2 || (y > 0 && V[i - Y] === 2) || V[i + Y] === 2 || V[i - Z] === 2 || V[i + Z] === 2)) continue; S[i] = 1; shut++; }
  if (!shut) return []; yield;
  // how many shut-in cubes lie in any block of them, in eight look-ups
  const W = nx + 1, WH = W * (ny + 1), A = new Int32Array(WH * (nz + 1)), sum = () => { for (let z = 0; z < nz; z++) for (let y = 0; y < ny; y++) { let row = 0; for (let x = 0; x < nx; x++) { row += S[x + y * Y + z * Z]; const k = x + 1 + (y + 1) * W + (z + 1) * WH; A[k] = row + A[k - W] + A[k - WH] - A[k - W - WH]; } } };
  const count = (a, b) => A[b[0] + b[1] * W + b[2] * WH] - A[a[0] + b[1] * W + b[2] * WH] - A[b[0] + a[1] * W + b[2] * WH] - A[b[0] + b[1] * W + a[2] * WH] + A[a[0] + a[1] * W + b[2] * WH] + A[a[0] + b[1] * W + a[2] * WH] + A[b[0] + a[1] * W + a[2] * WH] - A[a[0] + a[1] * W + a[2] * WH];
  const full = (a, b) => { for (let k = 0; k < 3; k++) if (a[k] < 0 || b[k] > dim[k]) return false; return count(a, b) === (b[0] - a[0]) * (b[1] - a[1]) * (b[2] - a[2]); }, show = (a, b) => { const x = b[0] - a[0], y = b[1] - a[1], z = b[2] - a[2]; return x * y + y * z + x * z; };
  const out = [], least = 0.8 / (c * c); sum(); yield;
  for (let turn = 0; turn < (o.most || 3); turn++) {
    // from the middles of the thickest places: a cube that grows on every side as long as all of it is shut in, then side by side as far as it goes
    let best = null, area = 0; const jump = Math.max(1, Math.round(Math.cbrt(shut / 500)));
    let tried = 0; for (let z = 1; z < nz; z += jump) for (let y = 0; y < ny; y += jump) for (let x = 1; x < nx; x += jump) {
      if (!S[x + y * Y + z * Z]) continue; if (++tried % 24 === 0) yield; const a0 = [x, y, z], b0 = [x + 1, y + 1, z + 1]; if (best && a0[0] >= best.a[0] && a0[1] >= best.a[1] && a0[2] >= best.a[2] && b0[0] <= best.b[0] && b0[1] <= best.b[1] && b0[2] <= best.b[2]) continue;
      for (const first of ORDERS) { const a = a0.slice(), b = b0.slice(); let grew = true, wide = 8; while (grew || wide > 1) { if (!grew) wide = wide >> 1; grew = false; for (const s of first) { const k = s >> 1; if (s & 1) { b[k] += wide; if (full(a, b)) grew = true; else b[k] -= wide; } else { a[k] -= wide; if (full(a, b)) grew = true; else a[k] += wide; } } } const f = show(a, b); if (f > area) { area = f; best = { a, b }; } }
    }
    if (!best || area < least) break; const { a, b } = best, at = [], half = []; for (let k = 0; k < 3; k++) { at.push(org[k] + (a[k] + b[k]) / 2 * c); half.push((b[k] - a[k]) / 2 * c); } { const low = at[1] - half[1], up = at[1] + half[1], base = Math.max(low, lo[1] + 0.004); at[1] = (up + base) / 2; half[1] = (up - base) / 2; } out.push([...at, ...half]);      // (not below the thing's own foot, where the cubes begin half a cube lower)
   
    for (let z = a[2]; z < b[2]; z++) for (let y = a[1]; y < b[1]; y++) for (let x = a[0]; x < b[0]; x++) S[x + y * Y + z * Z] = 0; shut = 0; for (let i = 0; i < N; i++) shut += S[i]; if (shut < 40) break; sum();
  }
  // A slit narrower than a cube is skin to the cubes, and air to whoever looks through it. So from each box rays are sent through every cube of its surface: one
  // that gets away without passing a triangle that faces outward from behind has found a way in, and that box is not one to hide behind
  const sound = []; let dice = 7; const R = () => (dice = Math.imul(dice ^ dice >>> 15, 1 | dice) + 0x6D2B79F5 | 0, ((dice ^ dice >>> 14) >>> 0) / 4294967296), from = [0, 0, 0], way = [0, 0, 0];
  for (const b of out) {
    let ok = true, sent = 0; for (let z = 0; z < nz && ok; z++) for (let y = 0; y < ny && ok; y++) for (let x = 0; x < nx && ok; x++) { const i = x + y * Y + z * Z; if (V[i] !== 1 || !((x > 0 && V[i - 1] === 2) || (x < nx - 1 && V[i + 1] === 2) || (y < ny - 1 && V[i + Y] === 2) || (z > 0 && V[i - Z] === 2) || (z < nz - 1 && V[i + Z] === 2))) continue;
      for (let k = 0; k < 3 && ok; k++) { const at = [x, y, z]; for (let a = 0; a < 3; a++) { from[a] = b[a] + (R() * 2 - 1) * b[3 + a]; way[a] = org[a] + (at[a] + R()) * c - from[a]; } if (way[1] < -0.02 || from[1] + way[1] < lo[1] + 0.01) continue; ok = held(tris, G, org, dim, step, c, from, way); if (++sent % 40 === 0) yield; } }
    if (ok) sound.push(b); }
  return sound;
}
// Is a ray that goes outward held by the surface: does it pass through some triangle from behind, on its way through the cubes?
function held(T, G, org, dim, step, c, o, d) {
  const at = [0, 0, 0], go = [0, 0, 0], next = [0, 0, 0], each = [0, 0, 0]; let i = 0; for (let k = 0; k < 3; k++) { const p = (o[k] - org[k]) / c; at[k] = Math.floor(p); if (at[k] < 0 || at[k] >= dim[k]) return false; i += at[k] * step[k]; go[k] = d[k] > 0 ? 1 : -1; each[k] = d[k] ? Math.abs(c / d[k]) : Infinity; next[k] = d[k] ? ((d[k] > 0 ? at[k] + 1 - p : p - at[k]) * c) / Math.abs(d[k]) : Infinity; }
  for (;;) {
    for (let q = G.head[i]; q >= 0; q = G.next[q]) if (behind(T, G.tri[q], o, d)) return true;
    const k = next[0] < next[1] ? (next[0] < next[2] ? 0 : 2) : next[1] < next[2] ? 1 : 2; at[k] += go[k]; if (at[k] < 0 || at[k] >= dim[k]) return false; i += go[k] * step[k]; next[k] += each[k]; }
}
function behind(T, t, o, d) {
  const ax = T[t], ay = T[t + 1], az = T[t + 2], ex = T[t + 3] - ax, ey = T[t + 4] - ay, ez = T[t + 5] - az, fx = T[t + 6] - ax, fy = T[t + 7] - ay, fz = T[t + 8] - az, nx = ey * fz - ez * fy, ny = ez * fx - ex * fz, nz = ex * fy - ey * fx, k = nx * d[0] + ny * d[1] + nz * d[2]; if (!(k > 1e-14)) return false;
  const s = nx * (ax - o[0]) + ny * (ay - o[1]) + nz * (az - o[2]); if (s < 0) return false; const t1 = s / k, px = o[0] + d[0] * t1 - ax, py = o[1] + d[1] * t1 - ay, pz = o[2] + d[2] * t1 - az, l = nx * nx + ny * ny + nz * nz;
  const u = ((py * fz - pz * fy) * nx + (pz * fx - px * fz) * ny + (px * fy - py * fx) * nz) / l, v = ((ey * pz - ez * py) * nx + (ez * px - ex * pz) * ny + (ex * py - ey * px) * nz) / l; return u >= -1e-6 && v >= -1e-6 && u + v <= 1 + 1e-6;
}
const ORDERS = [[0, 1, 2, 3, 4, 5], [2, 3, 4, 5, 0, 1], [4, 5, 0, 1, 2, 3]];

// Every cube a triangle touches, and none it does not come near: seen along the axis it faces most, the squares its shape touches; in each, the span
// of depths its plane has over that square
function skin(T, V, G, org, dim, step, c, from, to) {
  const p = new Float64Array(9), k1 = 1 / c, mark = (i, t) => { V[i] = 1; if (G.n === G.next.length) { const a = new Int32Array(G.n * 2), b = new Int32Array(G.n * 2); a.set(G.next); b.set(G.tri); G.next = a; G.tri = b; } G.tri[G.n] = t; G.next[G.n] = G.head[i]; G.head[i] = G.n++; };
  for (let t = from; t < to; t += 9) {
    let out = false; for (let k = 0; k < 3; k++) { let a = Infinity, b = -Infinity; for (let v = 0; v < 3; v++) { const q = (T[t + v * 3 + k] - org[k]) * k1; p[v * 3 + k] = q; if (q < a) a = q; if (q > b) b = q; } if (b < 0 || a > dim[k]) { out = true; break; } } if (out) continue;
    const ax = p[3] - p[0], ay = p[4] - p[1], az = p[5] - p[2], bx = p[6] - p[0], by = p[7] - p[1], bz = p[8] - p[2], n = [ay * bz - az * by, az * bx - ax * bz, ax * by - ay * bx], m = [Math.abs(n[0]), Math.abs(n[1]), Math.abs(n[2])], w = m[0] >= m[1] && m[0] >= m[2] ? 0 : m[1] >= m[2] ? 1 : 2, u = (w + 1) % 3, v = (w + 2) % 3;
    const u0 = Math.max(0, Math.floor(Math.min(p[u], p[3 + u], p[6 + u]) - 1e-6)), u1 = Math.min(dim[u] - 1, Math.floor(Math.max(p[u], p[3 + u], p[6 + u]) + 1e-6)), v0 = Math.max(0, Math.floor(Math.min(p[v], p[3 + v], p[6 + v]) - 1e-6)), v1 = Math.min(dim[v] - 1, Math.floor(Math.max(p[v], p[3 + v], p[6 + v]) + 1e-6)), lo = Math.min(p[w], p[3 + w], p[6 + w]), hi = Math.max(p[w], p[3 + w], p[6 + w]);
    if (m[w] < 1e-12) { const a = Math.max(0, Math.floor(lo)), b = Math.min(dim[w] - 1, Math.floor(hi)); if (u1 - u0 > 1 && v1 - v0 > 1) continue; for (let i = u0; i <= u1; i++) for (let j = v0; j <= v1; j++) for (let k = a; k <= b; k++) mark(i * step[u] + j * step[v] + k * step[w], t); continue; }      // (a needle: no wider than a line)
    const s = n[w] > 0 ? 1 : -1, du = -n[u] / n[w], dv = -n[v] / n[w], d0 = p[w] - du * p[u] - dv * p[v], ru = (Math.abs(du) + Math.abs(dv)) / 2; const E = [];
    for (let e = 0; e < 3; e++) { const i = e * 3, j = ((e + 1) % 3) * 3, eu = p[j + u] - p[i + u], ev = p[j + v] - p[i + v], a = -ev * s, b = eu * s; E.push(a, b, -(a * p[i + u] + b * p[i + v]) + (Math.abs(a) + Math.abs(b)) / 2 + 1e-9); }
    for (let i = u0; i <= u1; i++) for (let j = v0; j <= v1; j++) { const x = i + 0.5, y = j + 0.5; if (E[0] * x + E[1] * y + E[2] < 0 || E[3] * x + E[4] * y + E[5] < 0 || E[6] * x + E[7] * y + E[8] < 0) continue; const d = d0 + du * x + dv * y, a = Math.max(0, Math.floor(Math.max(lo, d - ru) - 1e-6)), b = Math.min(dim[w] - 1, Math.floor(Math.min(hi, d + ru) + 1e-6)); for (let k = a; k <= b; k++) mark(i * step[u] + j * step[v] + k * step[w], t); }
  }
}

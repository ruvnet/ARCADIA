// Where the joints of a figure are that somebody else made: points and triangles in, a recipe out (what tools/people/<id>.json holds and
// fit.js puts a skeleton in by). No page, no picture, no hand: it runs in Node, in a page and in a worker, in about a second.
//
//   const at = stance(points, triangles, { height: 1.75 })      how it stands in its file: { ok, turn, scale, move, up } or { ok: false, why }
//   const P = stood(points, at)                                   the points standing on y = 0, facing +z, at that height
//   const F = findJoints(P, triangles, { height })                { ok, recipe, unsure: [sentences], seen: {...} } or { ok: false, why: a sentence }
//   const G = findFigure(points, triangles, { height })           both: { ...F, stance: at }
//
// It wants somebody standing with their arms held out from the body, straight out or at a slant. What it goes by:
//   the way they face    a person is much the same on the left as on the right: the plane that mirrors them says which way across is; toes say which way is forward
//   the arms             each is followed from its fingertips inwards, slice by slice along its own middle line, whatever its slant. The wrist is the narrowest
//                        place behind the hand. A sleeve hangs below the arm that is in it, so the arm runs above the sleeve's own middle
//   the legs             the same from the ground up, for as long as there are two of them; above that is a crotch, or the hem of a skirt or a coat
//   the rest             what cloth hides is put where a body of that shoulder height has it (Drillis and Contini's lengths of body segments, 1966), and it is said
// The side at +x is called R, as in rig.js. Lengths in metres.

const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k], add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], len = (a) => Math.hypot(a[0], a[1], a[2]), unit = (a) => mul(a, 1 / (len(a) || 1));
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), mix = (a, b, t) => a + (b - a) * t, mix3 = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)], ss = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }, middle = (l) => { const s = [...l].sort((a, b) => a - b); return s.length ? s[s.length >> 1] : 0; };
const middling = (l) => { const s = [...l].sort((a, b) => a[0] - b[0]), all = s.reduce((v, q) => v + q[1], 0); let n = 0; for (const [v, w] of s) { n += w; if (n >= all / 2) return v; } return 0; };      // (the middle one of [value, weight] pairs)
const cm = (v) => +v.toFixed(4), at3 = (p) => p.map(cm);

// ---- the surface: corners that lie in one place are one point; triangles with no area are left out
export function weld(P, I, eps = 1e-5) {
  let lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity]; for (let i = 0; i < P.length; i++) { const k = i % 3; if (P[i] < lo[k]) lo[k] = P[i]; if (P[i] > hi[k]) hi[k] = P[i]; }
  const size = Math.max(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) || 1, q = 1 / (size * eps), ids = new Map(), to = new Int32Array(P.length / 3), Q = [];
  for (let i = 0; i < to.length; i++) { const x = Math.round((P[i * 3] - lo[0]) * q), y = Math.round((P[i * 3 + 1] - lo[1]) * q), z = Math.round((P[i * 3 + 2] - lo[2]) * q), key = x + y * 262144.0 + z * 68719476736.0; let at = ids.get(key); if (at === undefined) { at = Q.length / 3; ids.set(key, at); Q.push(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]); } to[i] = at; }
  const T = []; for (let t = 0; t < I.length; t += 3) { const a = to[I[t]], b = to[I[t + 1]], c = to[I[t + 2]]; if (a !== b && b !== c && a !== c) T.push(a, b, c); }
  return { P: Float64Array.from(Q), I: Uint32Array.from(T), to, lo, hi, size };
}
// n places spread evenly over the surface, always the same ones for the same surface
function spread(P, I, n) {
  const A = new Float64Array(I.length / 3 + 1); for (let t = 0; t < I.length; t += 3) { const a = I[t] * 3, b = I[t + 1] * 3, c = I[t + 2] * 3, u = [P[b] - P[a], P[b + 1] - P[a + 1], P[b + 2] - P[a + 2]], v = [P[c] - P[a], P[c + 1] - P[a + 1], P[c + 2] - P[a + 2]]; A[t / 3 + 1] = A[t / 3] + len(cross(u, v)) / 2; }
  const all = A[A.length - 1], out = new Float64Array(n * 3); let t = 0; for (let i = 0; i < n; i++) { const at = (i + 0.5) / n * all; while (A[t + 1] < at) t++; let u = (i * 0.754877666) % 1, v = (i * 0.569840291) % 1; if (u + v > 1) { u = 1 - u; v = 1 - v; } const a = I[t * 3] * 3, b = I[t * 3 + 1] * 3, c = I[t * 3 + 2] * 3; for (let k = 0; k < 3; k++) out[i * 3 + k] = P[a + k] + (P[b + k] - P[a + k]) * u + (P[c + k] - P[a + k]) * v; }
  return { at: out, area: all };
}

// ---- where a plane cuts the surface: its loops, the largest first. n: the plane's direction (n . p = d); U, V: two directions in it that everything is measured by.
// area is below zero for a hole (the inside of a sleeve). tris: only these triangles (the numbers of their first corners)
export function cut(P, I, n, d, U, V, tris) {
  const ids = new Map(), par = [], at = [], N = P.length / 3, find = (a) => { while (par[a] !== a) a = par[a] = par[par[a]]; return a; }, off = (i) => P[i * 3] * n[0] + P[i * 3 + 1] * n[1] + P[i * 3 + 2] * n[2] - d;
  const cross_ = (i, j, a, b) => { const key = i < j ? i * N + j : j * N + i; let q = ids.get(key); if (q === undefined) { const t = a / (a - b), x = P[i * 3] + (P[j * 3] - P[i * 3]) * t, y = P[i * 3 + 1] + (P[j * 3 + 1] - P[i * 3 + 1]) * t, z = P[i * 3 + 2] + (P[j * 3 + 2] - P[i * 3 + 2]) * t; q = par.length; ids.set(key, q); par.push(q); at.push(x * U[0] + y * U[1] + z * U[2], x * V[0] + y * V[1] + z * V[2]); } return q; };
  const L = [], count = tris ? tris.length : I.length / 3;
  for (let m = 0; m < count; m++) {
    const t = tris ? tris[m] : m * 3, a = I[t], b = I[t + 1], c = I[t + 2], sa = off(a), sb = off(b), sc = off(c), A = sa >= 0, B = sb >= 0, C = sc >= 0; if (A === B && B === C) continue; let p, q;
    if (A !== B && A !== C) { p = cross_(a, b, sa, sb); q = cross_(a, c, sa, sc); if (!A) [p, q] = [q, p]; } else if (B !== A && B !== C) { p = cross_(b, c, sb, sc); q = cross_(b, a, sb, sa); if (!B) [p, q] = [q, p]; } else { p = cross_(c, a, sc, sa); q = cross_(c, b, sc, sb); if (!C) [p, q] = [q, p]; }
    L.push(p, q); const x = find(p), y = find(q); if (x !== y) par[x] = y;
  }
  const G = new Map(), turn = dot(cross(U, V), n) > 0 ? 1 : -1; for (let k = 0; k < L.length; k += 2) {
    const r = find(L[k]), p0 = at[L[k] * 2], p1 = at[L[k] * 2 + 1], q0 = at[L[k + 1] * 2], q1 = at[L[k + 1] * 2 + 1], w = (p0 * q1 - p1 * q0) * turn, l = Math.hypot(p0 - q0, p1 - q1); let g = G.get(r); if (!g) G.set(r, g = { area: 0, len: 0, cu: 0, cv: 0, mu: 0, mv: 0, lo: [Infinity, Infinity], hi: [-Infinity, -Infinity], seg: [] });
    g.area += w / 2; g.cu += (p0 + q0) * w / 6; g.cv += (p1 + q1) * w / 6; g.len += l; g.mu += (p0 + q0) / 2 * l; g.mv += (p1 + q1) / 2 * l; g.lo[0] = Math.min(g.lo[0], p0, q0); g.hi[0] = Math.max(g.hi[0], p0, q0); g.lo[1] = Math.min(g.lo[1], p1, q1); g.hi[1] = Math.max(g.hi[1], p1, q1); g.seg.push(p0, p1, q0, q1); }
  return [...G.values()].map((g) => { const m = [g.mu / (g.len || 1), g.mv / (g.len || 1)], c = Math.abs(g.area) > 1e-9 ? [g.cu / g.area, g.cv / g.area] : m; return { area: g.area, len: g.len, c: c[0] >= g.lo[0] && c[0] <= g.hi[0] && c[1] >= g.lo[1] && c[1] <= g.hi[1] ? c : m, lo: g.lo, hi: g.hi, seg: g.seg }; }).sort((a, b) => Math.abs(b.area) - Math.abs(a.area));
}

// ---------------------------------------------------------------------------------------------- how it stands in its file
const AXES = { y: [[1, 0, 0], [0, 1, 0], [0, 0, 1]], z: [[1, 0, 0], [0, 0, 1], [0, -1, 0]], '-y': [[1, 0, 0], [0, -1, 0], [0, 0, -1]], '-z': [[1, 0, 0], [0, 0, -1], [0, 1, 0]], x: [[0, -1, 0], [1, 0, 0], [0, 0, 1]], '-x': [[0, 1, 0], [-1, 0, 0], [0, 0, 1]] };      // rows: where x, y and z of somebody standing come from
const byRows = (P, R) => { const out = new Float64Array(P.length); for (let i = 0; i < P.length; i += 3) for (let k = 0; k < 3; k++) out[i + k] = R[k][0] * P[i] + R[k][1] * P[i + 1] + R[k][2] * P[i + 2]; return out; };

// The plane that mirrors somebody left to right, upright: found by laying the mirrored surface on the surface itself again and again (after Besl
// and McKay's iterated closest points), leaving out what has nothing opposite to it (a bag, a basket). -> { a: angle of "across" in the x, z plane, d: how far along it the plane lies, miss }
function mirror(Q, H, low) {
  const n = Q.length / 3; let mx = 0, mz = 0, k = 0, xx = 0, xz = 0, zz = 0; for (let i = 0; i < n; i++) if (Q[i * 3 + 1] > low + H * 0.45) { mx += Q[i * 3]; mz += Q[i * 3 + 2]; k++; } mx /= k || 1; mz /= k || 1;
  for (let i = 0; i < n; i++) if (Q[i * 3 + 1] > low + H * 0.45) { const x = Q[i * 3] - mx, z = Q[i * 3 + 2] - mz; xx += x * x; xz += x * z; zz += z * z; }
  let a = 0.5 * Math.atan2(2 * xz, xx - zz), d = mx * Math.cos(a) + mz * Math.sin(a), miss = 0; const cell = H * 0.035, grid = new Map(), key = (x, y, z) => x * 73856093 ^ y * 19349663 ^ z * 83492791;
  for (let i = 0; i < n; i++) { const h = key(Math.floor(Q[i * 3] / cell), Math.floor(Q[i * 3 + 1] / cell), Math.floor(Q[i * 3 + 2] / cell)); let l = grid.get(h); if (!l) grid.set(h, l = []); l.push(i); }
  for (let it = 0; it < 24; it++) {
    const c = Math.cos(a), s = Math.sin(a), reach = it < 8 ? cell : cell * 0.6; let px = 0, pz = 0, qx = 0, qz = 0, m = 0; const pairs = []; miss = 0;
    for (let i = 0; i < n; i++) {
      const x = Q[i * 3], y = Q[i * 3 + 1], z = Q[i * 3 + 2], t = 2 * (x * c + z * s - d), rx = x - t * c, rz = z - t * s, X = Math.floor(rx / cell), Y = Math.floor(y / cell), Z = Math.floor(rz / cell); let best = -1, bd = reach * reach;
      for (let u = -1; u <= 1; u++) for (let v = -1; v <= 1; v++) for (let w = -1; w <= 1; w++) { const l = grid.get(key(X + u, Y + v, Z + w)); if (l) for (const j of l) { const e = (Q[j * 3] - rx) ** 2 + (Q[j * 3 + 1] - y) ** 2 + (Q[j * 3 + 2] - rz) ** 2; if (e < bd) { bd = e; best = j; } } }
      if (best < 0) { miss++; continue; } pairs.push(x, z, Q[best * 3], Q[best * 3 + 2]); px += x; pz += z; qx += Q[best * 3]; qz += Q[best * 3 + 2]; m++;
    }
    if (m < n * 0.2) break; px /= m; pz /= m; qx /= m; qz /= m; let A = 0, B = 0; for (let i = 0; i < pairs.length; i += 4) { const x = pairs[i] - px, z = pairs[i + 1] - pz, u = pairs[i + 2] - qx, v = pairs[i + 3] - qz; A += u * x - v * z; B += u * z + v * x; }
    let next = Math.atan2(-B, -A) / 2; while (next - a > Math.PI / 2) next -= Math.PI; while (a - next > Math.PI / 2) next += Math.PI; const e = ((px + qx) * Math.cos(next) + (pz + qz) * Math.sin(next)) / 2, still = Math.abs(next - a) < 1e-5 && Math.abs(e - d) < 1e-6 * H; a = next; d = e; if (still && it > 9) break;
  }
  return { a, d, miss: miss / n };
}

// o: { height, up: 'y' (only that way up; left out, y is asked first and the others when nobody stands that way), faces: 'z' (known to face +z: only stood and scaled), about: true (the other way round than the toes say) }
export function stance(points, triangles, o = {}) {
  const W = weld(points, triangles), tall = o.height || 1.75; if (W.I.length < 300 * 3) return { ok: false, why: 'There is too little of a surface here to be a figure: it has fewer than 300 triangles.' };
  let last = null; for (const up of o.up && o.up !== 'auto' ? [o.up] : Object.keys(AXES)) {
    const Q = byRows(W.P, AXES[up]); let lo = Infinity, hi = -Infinity; for (let i = 1; i < Q.length; i += 3) { lo = Math.min(lo, Q[i]); hi = Math.max(hi, Q[i]); } const H = hi - lo, S = spread(Q, W.I, 5000).at; let turn = 0, m = null, x0 = 0, z0 = 0, sure = 1;
    if (o.faces !== 'z') {
      m = mirror(S, H, lo); const c = Math.cos(m.a), s = Math.sin(m.a), T = [[c, 0, s], [0, 1, 0], [-s, 0, c]];      // (across becomes x)
      // which of the two ways is forward: a foot reaches further to the front of its ankle than behind it
      const R = byRows(Q, T), zAt = (y) => { let a = 0, z = 0; for (const g of cut(R, W.I, [0, 1, 0], lo + y * H, [0, 0, 1], [1, 0, 0])) if (g.area > 0) { a += g.area; z += g.area * g.c[0]; } return a ? z / a : 0; };
      const f = [0.012, 0.02, 0.03].map(zAt).reduce((a, b) => a + b) / 3 - [0.075, 0.09, 0.105].map(zAt).reduce((a, b) => a + b) / 3; sure = f / H; const fore = o.about ? f < 0 : f >= 0; turn = fore ? m.a : m.a + Math.PI; x0 = fore ? m.d : -m.d;
      // (a file whose figure stands square to its axes to within two degrees and a half was meant to: it is not turned by a hair)
      const q = Math.round(turn / (Math.PI / 2)) * (Math.PI / 2); if (o.snap !== false && Math.abs(turn - q) < 0.044) { turn = q; const cq = Math.cos(q), sq = Math.sin(q); x0 = middleAcross(S, cq, sq, H, lo); }
      { const c = Math.cos(turn), s = Math.sin(turn); let n = 0; for (let i = 0; i < S.length; i += 3) { const x = S[i] * c + S[i + 2] * s - x0, y = (S[i + 1] - lo) / H; if (y > 0.45 && y < 0.7 && Math.abs(x) < 0.09 * H) { z0 += S[i + 2] * c - S[i] * s; n++; } } z0 /= n || 1; }      // (and it is stood with its trunk over the middle, front to back)
    } else x0 = middleAcross(S, 1, 0, H, lo);
    const k = tall / H, c = Math.cos(turn), s = Math.sin(turn), A = AXES[up], rows = [0, 1, 2].map((r) => [[c, 0, s], [0, 1, 0], [-s, 0, c]][r]).map((t) => [0, 1, 2].map((j) => (t[0] * A[0][j] + t[1] * A[1][j] + t[2] * A[2][j]) * k));
    const at = { ok: true, up, turn: cm((((turn * 180 / Math.PI) % 360) + 540) % 360 - 180), scale: k, rows, move: [-x0 * k, -lo * k, -z0 * k], mirrored: m ? cm(1 - m.miss) : null, sure: cm(sure) };
    const why = person(stood(W.P, at), W.I, tall) || (m && 1 - m.miss < 0.6 ? 'This does not look like somebody standing with their arms held out: its left side and its right side are not alike.' : ''); if (!why) return at; last ||= { ok: false, why }; if (o.up && o.up !== 'auto') break;
  }
  return last;
}
// where the middle of somebody is, who is known to stand square: halfway between the two sides, over many heights, whatever hangs on one of them
function middleAcross(S, c, s, H, lo) { const l = []; for (let k = 0; k < 44; k++) { let a = Infinity, b = -Infinity; const y0 = lo + H * k / 44, y1 = lo + H * (k + 1) / 44; for (let i = 0; i < S.length; i += 3) if (S[i + 1] >= y0 && S[i + 1] < y1) { const x = S[i] * c + S[i + 2] * s; a = Math.min(a, x); b = Math.max(b, x); } if (b > a) l.push((a + b) / 2); } return middle(l); }
export function stood(points, at) { const out = new Float32Array(points.length), R = at.rows, m = at.move; for (let i = 0; i < points.length; i += 3) for (let k = 0; k < 3; k++) out[i + k] = R[k][0] * points[i] + R[k][1] * points[i + 1] + R[k][2] * points[i + 2] + m[k]; return out; }

// Is this somebody standing with their arms out? '' if so, else a sentence. (H: how tall it stands)
function person(P, I, H) {
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity; for (let i = 0; i < P.length; i += 3) { x0 = Math.min(x0, P[i]); x1 = Math.max(x1, P[i]); z0 = Math.min(z0, P[i + 2]); z1 = Math.max(z1, P[i + 2]); }
  const wide = (x1 - x0) / H, deep = (z1 - z0) / H, NO = 'This does not look like somebody standing with their arms held out: ';
  if (wide < 0.38) return NO + 'nothing reaches out to the sides as arms do. Ask the maker for the figure with its arms out (a T or an A pose).';
  if (deep > 0.75 || wide > 2.2) return NO + `it is ${(wide > 2.2 ? wide : deep).toFixed(1)} times as ${wide > 2.2 ? 'wide' : 'deep'} as it is tall.`;
  // a hand is small: a slice just inside either end is a small part of what a slice through the middle is
  for (const [g, end] of [[1, x1], [-1, -x0]]) { const a = cut(P, I, [g, 0, 0], end - 0.035 * H, [0, 1, 0], [0, 0, 1]).reduce((s, l) => s + Math.max(0, l.area), 0) / H / H; if (a > 0.02) return NO + 'its sides end in something far too broad for a hand.'; if (a <= 0) return NO + 'its sides end in nothing that has an inside.'; }
  // ...and an arm is thin from front to back, whatever hangs from it (the eaves of a roof are not)
  for (const [g, end] of [[1, x1], [-1, -x0]]) { const l = cut(P, I, [g, 0, 0], end * 0.62, [0, 1, 0], [0, 0, 1]).filter((q) => Math.abs(q.area) > 1e-5 * H * H); if (l.length && Math.max(...l.map((q) => q.hi[1])) - Math.min(...l.map((q) => q.lo[1])) > 0.2 * H) return NO + 'what reaches out at its sides is too deep to be an arm.'; }
  const neck = [0.8, 0.84, 0.88, 0.92].map((f) => { const l = cut(P, I, [0, 1, 0], f * H, [0, 0, 1], [1, 0, 0]).filter((g) => g.area > 0); return l.length ? Math.max(...l.map((g) => g.hi[1])) - Math.min(...l.map((g) => g.lo[1])) : 0; }), narrow = Math.min(...neck); if (narrow > 0.62 * H) return NO + 'there is no head above the shoulders.';
  return '';
}

// ---------------------------------------------------------------------------------------------- the joints
export function findJoints(points, triangles, o = {}) {
  const W = weld(points, triangles), { P, I } = W, H = o.height || W.hi[1] - W.lo[1], unsure = [], seen = {}; { const why = person(P, I, H); if (why) return { ok: false, why }; }
  const X = [1, 0, 0], Y = [0, 1, 0], Z = [0, 0, 1], big = (H / 1.75) ** 2, level = (y) => cut(P, I, Y, y, Z, X).filter((g) => g.area > 0.0002 * big);      // (loops of a height: c, lo and hi are [z, x])
  const slices = []; for (let k = 1; k < 125; k++) slices.push({ y: H * k / 125, loops: level(H * k / 125) }); const at = (y) => slices[clamp(Math.round(y / H * 125) - 1, 0, 123)];
  const trunk = (y) => { const l = at(y).loops.filter((g) => g.lo[1] < 0.05 * H && g.hi[1] > -0.05 * H); return l.length ? l.reduce((a, b) => (b.area > a.area ? b : a)) : null; };

  // ---- the arms, each from its fingertips inwards
  const mid = (t) => (P[I[t] * 3] + P[I[t + 1] * 3] + P[I[t + 2] * 3]) / 3, sideOf = {}; for (const g of [1, -1]) { const l = []; for (let t = 0; t < I.length; t += 3) if (mid(t) * g > 0.035 * H) l.push(t); sideOf[g] = l; }
  const follow = (g) => {
    let tip = -1; for (let i = 0; i < P.length / 3; i++) if (tip < 0 || P[i * 3] * g > P[tip * 3] * g) tip = i; const T = [P[tip * 3], P[tip * 3 + 1], P[tip * 3 + 2]];
    // the way it points: the middle of what is near the tip, then of what is a little further
    let a = [-g, 0, 0], c = T; for (const r of [0.05, 0.09]) { const m = [0, 0, 0]; let n = 0; for (let i = 0; i < P.length / 3; i++) { const p = [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]]; if (len(sub(p, T)) < r * H) { for (let k = 0; k < 3; k++) m[k] += p[k]; n++; } } a = unit(sub(mul(m, 1 / n), T)); }
    const steps = [], ds = 0.005 * H; let was = null, into = null, pred = add(T, a, ds * 0.6);
    for (let s = ds * 0.6; s < 0.62 * H; s += ds) {
      const up = unit(sub(Y, mul(a, dot(Y, a)))), out = cross(a, up), all = cut(P, I, a, dot(a, pred), up, out, sideOf[g]).filter((l) => Math.abs(l.area) > 0.00004 * big), pu = dot(pred, up), pv = dot(pred, out), away = (l) => Math.hypot(Math.max(l.lo[0] - pu, 0, pu - l.hi[0]), Math.max(l.lo[1] - pv, 0, pv - l.hi[1])), near = all.filter((l) => l.area > 0 && away(l) < (s < 0.13 * H ? 0.045 : 0.02) * H); if (!near.length) break;
      let use; if (s < 0.1 * H) use = near;      // (a hand: every finger of it)
      else { const goal = Math.sqrt(was), cost = (l) => Math.hypot(l.c[0] - pu, l.c[1] - pv) + 0.6 * Math.abs(Math.sqrt(l.area) - goal), best = near.reduce((p, q) => (cost(q) < cost(p) ? q : p)); if (into == null && Math.sqrt(best.area) > goal * 1.28 + 0.012 * H) into = s; use = into == null ? [best] : [near.reduce((p, q) => (q.area > p.area ? q : p))]; }
      const A = use.reduce((v, l) => v + l.area, 0), lo = [0, 1].map((k) => Math.min(...use.map((l) => l.lo[k]))), hi = [0, 1].map((k) => Math.max(...use.map((l) => l.hi[k]))), cu = use.reduce((v, l) => v + l.area * l.c[0], 0) / A, cv = use.reduce((v, l) => v + l.area * l.c[1], 0) / A;
      const high = hi[0] - lo[0], lift = into == null && s < 0.2 * H ? 0 : 0.37 * Math.max(0, high - 0.05 * H), here = add(add(mul(up, cu), mul(out, cv)), a, dot(a, pred)), arm = add(here, up, lift);      // (a sleeve hangs below the arm in it)
      steps.push({ s, area: A, c: here, arm, high, wide: hi[1] - lo[1], up, out, a, loops: use, all }); was = into == null ? A : was;
      if (here[0] * g < 0.05 * H) break;
      // the way on: from the middles already passed, over a hand's length; a sleeve's own middle is not trusted to say
      if (s > 0.05 * H && into == null) { const back = steps[Math.max(0, steps.length - 1 - Math.round(0.07 * H / ds))], v = sub(here, back.c); if (len(v) > 0.02 * H) a = unit(mix3(a, unit(v), 0.25)); }
      pred = add(into == null ? here : pred, a, ds);
    }
    return { T, steps, into };
  };
  const arms = { R: follow(1), L: follow(-1) };
  for (const s of 'RL') { const f = arms[s]; if (f.steps.length < 30) return { ok: false, why: `The ${s === 'R' ? 'left' : 'right'} arm could not be followed from the fingertips to the body.` };
    // the wrist: the narrowest place behind the hand, about a hand's length from the tip
    const w = f.steps.filter((q) => q.s > 0.07 * H && q.s < 0.155 * H && (f.into == null || q.s < f.into)), cost = (q, i, l) => { const a = (l[Math.max(0, i - 1)].area + q.area + l[Math.min(l.length - 1, i + 1)].area) / 3; return a * (1 + ((q.s / H - 0.108) / 0.05) ** 2 * 0.6); };
    let best = -1, bc = Infinity; w.forEach((q, i) => { const c = cost(q, i, w); if (c < bc) { bc = c; best = i; } }); const sleeved = best < 0 || (f.into != null && f.into < 0.095 * H);
    if (sleeved) { const k = f.steps.findIndex((q) => q.s > 0.108 * H); f.wrist = f.steps[k].arm; f.at = k; unsure.push(`The ${s === 'R' ? 'left' : 'right'} wrist is inside a sleeve: it was put a hand's length from the fingertips.`); } else { f.wrist = add(w[best].c, w[best].a, -0.004 * H); f.at = f.steps.indexOf(w[best]); }
  }

  // ---- how wide the trunk is below the arms, and from that where the shoulders are
  const topOf = (s) => { const f = arms[s], l = f.steps.slice(f.at).map((q) => q.arm); return l; };
  const guessY = (Math.max(...['R', 'L'].map((s) => middle(topOf(s).slice(-30).map((p) => p[1]))))), widths = []; for (let f = 0.085; f <= 0.15; f += 0.008) { const g = trunk(guessY - f * H); if (g) widths.push([Math.max(0, g.hi[1]), Math.max(0, -g.lo[1]), g.hi[1] - g.lo[1]]); }
  seen.widths = widths; const slim = widths.filter((w) => w[2] < 0.42 * H), use = slim.length ? slim : widths, waist = []; for (let f = 0.13; f <= 0.3; f += 0.01) { const g = trunk(guessY - f * H); if (g) waist.push(Math.min(g.hi[1], -g.lo[1])); } const half = Math.min(middle(use.map((w) => Math.min(w[0], w[1]))) || 0.09 * H, Math.max(0.05 * H, Math.min(...waist)) * 1.3), sx = clamp(0.049 * H + 0.486 * half, 0.075 * H, 0.14 * H); seen.half = half;
  const J = {}; for (const [s, g] of [['R', 1], ['L', -1]]) {
    const f = arms[s], Wr = f.wrist, reach = f.steps.slice(f.at).filter((q) => q.arm[0] * g > sx + 0.02 * H && q.arm[0] * g < Wr[0] * g - 0.03 * H), thick = (q) => 1 - ss(0.062 * H, 0.105 * H, q.high);
    // the arm's own line from the wrist inwards, carried on to the shoulder: the middle one of all the slopes between two of its middles (Theil and Sen's line). Where the arm shows, or its
    // sleeve is close, it counts for much; in a wide sleeve, under a pad, a fur or a roll on the shoulder for little
    const upper = reach.filter((q) => q.arm[0] * g < mix(sx, Wr[0] * g, 0.62)), firm = middle(upper.map(thick)), l = firm > 0.8 && upper.length > 12 ? upper : reach, wt = l.map((q) => 0.04 + (1 - ss(0.066 * H, 0.1 * H, q.high)));
    const line = (k) => { const m = [], r = []; for (let i = 0; i < l.length; i++) for (let j = i + 4; j < l.length; j++) { const d = l[j].arm[0] - l[i].arm[0]; if (Math.abs(d) > 1e-6) m.push([(l[j].arm[k] - l[i].arm[k]) / d, wt[i] * wt[j] * Math.min(Math.abs(d), 0.12 * H)]); } const a = middling(m); for (let i = 0; i < l.length; i++) r.push([l[i].arm[k] - a * l[i].arm[0], wt[i]]); return middling(r) + a * g * sx; };
    // (inside a thick sleeve the rise towards the shoulder is half cloth: an arm held level is taken to be level above the elbow)
    const zs = line(2), ys = line(1), my = middling(l.map((q, i) => [q.arm[1], wt[i]])), slant = ss(0.15, 0.5, Math.abs((ys - Wr[1]) / (g * sx - Wr[0]))), S = [g * sx, mix(mix((ys + my) / 2, ys, slant), ys, firm), mix(mix(middle(upper.map((q) => q.arm[2])), Wr[2], 0.5), zs, firm)];
    // the elbow: 51 parts of a hundred of the way to the wrist, where the arm's middle really is as far as its sleeve lets that be seen
    const E = mix3(S, Wr, 0.51), near = reach.filter((q) => Math.abs(dot(sub(q.arm, E), unit(sub(Wr, S)))) < 0.02 * H); if (near.length) { const m = [0, 1, 2].map((k) => middle(near.map((q) => q.arm[k]))), t = middle(near.map(thick)), v = unit(sub(Wr, S)), d = sub(m, E), side = sub(d, mul(v, dot(d, v))); for (let k = 0; k < 3; k++) E[k] += side[k] * (0.3 + 0.7 * t); }
    J['upperArm' + s] = S; J['forearm' + s] = E; J['hand' + s] = Wr; f.firm = firm;
  }
  const shoulder = (J.upperArmR[1] + J.upperArmL[1]) / 2; seen.sx = sx; if (Math.abs(J.upperArmR[1] - J.upperArmL[1]) < 0.06 * H) for (const s of 'RL') J['upperArm' + s][1] = shoulder;      // (the two are taken to be level: a trunk is, when its arms are held out)

  // ---- the legs: two of them from the ground up, for as long as there are two
  const B = shoulder / 0.818, legs = { R: [], L: [] }; let hem = null, crossed = false, hipY = 0.64 * shoulder;      // (B: how tall this body is without its hat)
  for (const { y, loops } of slices) { if (y < 0.012 * H) continue; if (y > 0.56 * B) break; const l = loops.filter((g) => g.area > 0.0012 * big && Math.abs(g.c[1]) < 0.3 * H).slice(0, 4); if (l.length < 2) { if (y > 0.05 * H) { hem = y; break; } continue; }
    let [a, b] = l; const wideApart = Math.min(a.area, b.area) > 0.3 * Math.max(a.area, b.area); if (!wideApart) { if (y > 0.05 * H) { hem = y; break; } continue; } legs.R.push({ y, g: a.c[1] >= b.c[1] ? a : b }); legs.L.push({ y, g: a.c[1] >= b.c[1] ? b : a }); }
  if (hem == null) hem = 0.47 * B; seen.hem = hem; seen.body = B;
  // somebody made in a stride: seen from above the legs lie one before the other, so which is which is told where they part, not at the ground
  if (legs.R.length > 6) { const n = legs.R.length, apart = legs.R.map((q, i) => q.g.c[1] - legs.L[i].g.c[1]), deep = legs.R.map((q, i) => q.g.c[0] - legs.L[i].g.c[0]); if (Math.min(...apart) < 0.03 * H && Math.max(...deep.map(Math.abs)) > 0.08 * H) { crossed = true;
      // follow each up from the ground by where it was, and call left the one that is further left where they meet
      const A = [legs.R[0]], C = [legs.L[0]]; for (let i = 1; i < n; i++) { const p = legs.R[i], q = legs.L[i], d = (u, v) => Math.hypot(u.g.c[0] - v.g.c[0], u.g.c[1] - v.g.c[1]), ap = d(A[i - 1], p) + d(C[i - 1], q), aq = d(A[i - 1], q) + d(C[i - 1], p); A.push(ap <= aq ? p : q); C.push(ap <= aq ? q : p); }
      const high = A.slice(-Math.max(3, n >> 3)).reduce((v, q, i, l) => v + (q.g.c[1] - C[n - l.length + i].g.c[1]), 0); legs.R = high >= 0 ? A : C; legs.L = high >= 0 ? C : A; unsure.push('The legs were made in a stride. Which is which was told by where they part.'); } }
  const crotch = 0.43 * B, skirted = hem < crotch, hidden = legs.R.length < 6 || hem < 0.13 * H; if (!skirted && hem < 0.52 * B) hipY = mix(hipY, hem + 0.052 * B, 0.7);      // (trousers show where the legs part, and the joint is a hand's breadth above that)
  for (const [s, g] of [['R', 1], ['L', -1]]) {
    const l = legs[s], hx = clamp(0.055 * B, 0.07, 0.16);
    if (hidden) { const f = toes(g), x = f ? clamp(Math.abs(f[0]), 0.05 * B, 0.14 * B) : 0.075 * B; J['upperLeg' + s] = [g * hx, hipY, 0]; J['foot' + s] = [g * x, 0.12 * hipY, 0]; J['lowerLeg' + s] = mix3(J['upperLeg' + s], J['foot' + s], 0.52); continue; }
    const c = (y) => { const q = l.reduce((a, b) => (Math.abs(b.y - y) < Math.abs(a.y - y) ? b : a)); return [q.g.c[1], y, q.g.c[0]]; }, fit = (y0, y1) => { const q = l.filter((v) => v.y >= y0 && v.y <= y1); if (q.length < 3) return null; const n = q.length, my = q.reduce((v, r) => v + r.y, 0) / n, m = [0, 1].map((k) => q.reduce((v, r) => v + r.g.c[k], 0) / n), yy = q.reduce((v, r) => v + (r.y - my) ** 2, 0), b = [0, 1].map((k) => q.reduce((v, r) => v + (r.y - my) * (r.g.c[k] - m[k]), 0) / yy); return (y) => [m[1] + b[1] * (y - my), y, m[0] + b[0] * (y - my)]; };
    const ankleY = 0.12 * hipY, kneeY = 0.538 * hipY, a0 = fit(ankleY * 0.95, ankleY * 1.7) || fit(0, hem), foot = a0(ankleY), top = l[l.length - 1].y, visible = top > kneeY * 1.12;
    let knee, hipJ; if (visible) { const shin = fit(kneeY - 0.05 * B, Math.min(top, kneeY + 0.05 * B)), thigh = fit(kneeY + 0.02 * B, top); knee = (shin || a0)(kneeY); const up = (thigh && top > kneeY + 0.09 * B ? thigh : (y) => mix3(knee, [g * hx, hipY, knee[2]], (y - kneeY) / (hipY - kneeY)))(hipY); hipJ = [crossed ? g * hx : g * clamp(up[0] * g, 0.045 * B, 0.066 * B), hipY, up[2]]; }
    else { hipJ = [g * hx, hipY, 0]; const line = fit(ankleY, top) || a0, t = (kneeY - ankleY) / (hipY - ankleY), straight = mix3(foot, hipJ, t), own = line(kneeY); knee = mix3(straight, [clamp(own[0] * g, 0.02 * B, 0.16 * B) * g, kneeY, own[2]], 0.35); }
    J['upperLeg' + s] = hipJ; J['lowerLeg' + s] = knee; J['foot' + s] = foot;
  }
  // a foot on its toes: near the ground there is only the front of it, and its back edge runs up and back to a heel that stands high. The ankle is as far from the sole as ever
  const tilt = {}; if (!hidden) for (const s of 'RL') { const low = legs[s].filter((q) => q.y < 0.19 * B); if (low.length < 6) continue; let heel = low[0]; for (const q of low) { if (q.g.lo[0] < heel.g.lo[0]) heel = q; else if (q.g.lo[0] > heel.g.lo[0] + 0.012 * B) break; } const up = heel.y - 0.012 * B, toe = low[0].g.hi[0], back = heel.g.lo[0], on = low[0].g.hi[0] - low[0].g.lo[0]; if (up < 0.04 * B || on > 0.085 * B) continue;
    const p = Math.atan2(up, toe - back - 0.012 * B), c = Math.cos(p), n = Math.sin(p); tilt[s] = Math.round(p * 180 / Math.PI); J['foot' + s] = [heel.g.c[1], heel.y - n * 0.042 * B + c * 0.05 * B, back + c * 0.042 * B + n * 0.05 * B]; }
  // the toes: what sticks out furthest to the front near the ground on either side
  function toes(g) { let best = null; for (let i = 0; i < P.length; i += 3) if (P[i + 1] < 0.06 * H && P[i] * g > 0.01 * H && (!best || P[i + 2] > best[2])) best = [P[i], P[i + 1], P[i + 2]]; return best; }

  // ---- the hips and the trunk: its own middle, front to back, at the height of the hips and of the chest
  const zAt = (y) => { const g = trunk(y); return g ? g.c[0] : 0; }, hz = middle([0.96, 1, 1.04, 1.08, 1.12].map((f) => zAt(hipY * f))), chestY = hipY + (shoulder - hipY) * 0.5; seen.hipZ = hz;
  for (const s of 'RL') if (crossed || hidden || skirted) J['upperLeg' + s][2] = mix(J['upperLeg' + s][2], hz, crossed || hidden ? 1 : 0.6); if (hidden) for (const s of 'RL') { J['lowerLeg' + s][2] = hz; const t = toes(s === 'R' ? 1 : -1); J['foot' + s][2] = t ? t[2] - 0.115 * B : hz - 0.03; }

  // ---- the neck: the narrowest place between shoulders and head; under a hood, a scarf, a beard or hair it is put where a neck of that height is
  const sz = (J.upperArmR[2] + J.upperArmL[2]) / 2, up = slices.filter((q) => q.y > shoulder + 0.022 * B && q.y < shoulder + 0.095 * B).map((q) => ({ y: q.y, g: q.loops.filter((l) => Math.abs(l.c[1]) < 0.06 * H).reduce((a, b) => (!a || b.area > a.area ? b : a), null) })).filter((q) => q.g); let head = [0, shoulder + 0.0625 * B, mix(hz, sz, 0.5) + 0.01 * B], neck = [0, shoulder + 0.034 * B, mix(hz, sz, 0.5)], bare = false;
  if (up.length > 3) { const n = up.reduce((a, b) => (b.g.area < a.g.area ? b : a)), above = Math.max(...slices.filter((q) => q.y > n.y && q.y < n.y + 0.13 * B).map((q) => Math.max(0, ...q.loops.map((l) => l.area)))); seen.neck = [n.y, n.g.area, above]; const how = n === up[0] ? 0 : (1 - ss(0.56, 0.645, n.g.area / above)) * (1 - ss(0.0087, 0.0096, n.g.area / B / B)) * (1 - ss(0.0765, 0.0792, (n.y - shoulder) / B)); bare = how > 0.5; if (how > 0) { const back = (y) => { const l = at(y).loops.filter((g) => Math.abs(g.c[1]) < 0.06 * H); return l.length ? Math.min(...l.map((g) => g.lo[0])) : n.g.lo[0]; }; head = mix3(head, [0, n.y + 0.006 * B, back(n.y + 0.006 * B) + 0.032 * B], how); neck = mix3(neck, [0, n.y - 0.022 * B, back(n.y - 0.022 * B) + 0.034 * B], how); } }      // (how: how surely it is a neck that is seen, so that a hair's difference in the surface makes no more than that in the joint)
  if (!bare) unsure.push('The neck is covered: it was put where a neck of that height is.');
  J.hips = [0, hipY, hz]; J.spine = [0, hipY, hz]; J.chest = [0, chestY, mix(hz, sz, 0.35)]; J.neck = neck; J.head = head;
  if (skirted && !hidden) unsure.push(`Cloth hangs to ${hem.toFixed(2)} m, over the ${hem < 0.538 * hipY ? 'knees' : 'thighs'}: the legs above it were worked out from what shows below.`); if (hidden) unsure.push('The legs are under cloth to the ground: they were put where a body of that height has them.');

  // ---- where the sleeves are set in: over the shoulder, and in the armpit, which is the highest place where arm and trunk are still apart
  const armhole = {}; for (const [s, g] of [['R', 1], ['L', -1]]) { const side = (y) => { const t = trunk(y); return t ? (g > 0 ? t.hi[1] : -t.lo[1]) : 0; }, S = J['upperArm' + s], low = []; for (let f = 0.1; f < 0.26; f += 0.008) low.push(side(S[1] - f * H)); const own = Math.min(...low.filter((v) => v > 0), 0.3 * H); let y = S[1] - 0.02 * H; while (y > hipY && side(y) > own + 0.045 * H) y -= 0.004 * H; armhole[s] = [[g * sx, S[1] + 0.05 * H], [g * clamp(side(y), sx - 0.02 * H, sx + 0.06 * H), y + 0.004 * H]]; }

  // ---- something carried on one hip (a bag, a basket, a holster): the figure stands out further on that side than on the other. It is stiff, and goes with the hips
  let carried = null; { const l = slices.filter((q) => q.y > 0.3 * B && q.y < shoulder - 0.16 * B).map((q) => { const g = q.loops.filter((v) => Math.abs(v.c[1]) < 0.26 * H); return { y: q.y, a: Math.max(0, ...g.map((v) => v.hi[1])), b: Math.max(0, ...g.map((v) => -v.lo[1])) }; }).filter((q) => Math.min(q.a, q.b) > 0.04 * H), g = l.reduce((v, q) => v + (Math.abs(q.a - q.b) > 0.028 * H ? Math.sign(q.a - q.b) : 0), 0) >= 0 ? 1 : -1, out = (q) => (q.a - q.b) * g > 0.022 * H; let best = [], run = []; for (const q of l) { if (out(q)) run.push(q); else { if (run.length > best.length) best = run; run = []; } } if (run.length > best.length) best = run;
    if (best.length > 5) { const near = middle(best.map((q) => (g > 0 ? q.b : q.a))) + 0.012 * H, far = Math.max(...best.map((q) => (g > 0 ? q.a : q.b))) + 0.02 * H; carried = { name: 'carried at the hip', box: { '+x': g > 0 ? [near, far] : [-far, -near], y: [best[0].y - 0.012 * H, best[best.length - 1].y + 0.012 * H] }, bones: { hips: 1 } }; unsure.push(`Something hangs on the ${g > 0 ? 'left' : 'right'} hip, from ${best[0].y.toFixed(2)} to ${best[best.length - 1].y.toFixed(2)} m: it was made stiff and goes with the hips.`); } }

  // ---- an apron: a sheet before both legs that is part of neither. It goes as what is under it goes
  let apron = null; { const l = slices.filter((q) => q.y > 0.2 * B && q.y < hipY * 1.1).map((q) => ({ y: q.y, g: q.loops.find((v) => v.lo[1] < -0.03 * H && v.hi[1] > 0.03 * H && v.hi[0] - v.lo[0] < 0.075 * H && v.c[0] > hz + 0.025 * H) })).filter((q) => q.g); if (l.length > 4 && !hidden && l[0].y < hipY * 0.95) { const q = l[l.length >> 1]; apron = { name: 'apron', at: [q.g.c[1], q.y, q.g.hi[0]], y: [l[0].y - 0.02 * H, l[l.length - 1].y - 0.002 * H], front: Math.min(...l.map((v) => v.g.lo[0])) - 0.008 * H, over: true, stiff: false }; unsure.push(`A sheet hangs before both legs to ${l[0].y.toFixed(2)} m, like an apron: it goes as the legs under it go.`); } }

  // ---- the hands
  const hands = {}; for (const [s, g] of [['R', 1], ['L', -1]]) { const h = hand(P, I, J['hand' + s], arms[s].T, unit(sub(J['hand' + s], J['forearm' + s])), g, H); if (!h) { unsure.push(`The ${g > 0 ? 'left' : 'right'} hand has no fingers that could be told apart: it stays as it was made.`); continue; }
    // a cuff hides the wrist: the hand is then longer than what shows of it, and the root of the thumb tells by how much
    if (h.root < 0.03 * H) { const k = Math.min(0.03 * H, 0.036 * H - h.root); J['hand' + s] = add(J['hand' + s], unit(sub(J['forearm' + s], J['hand' + s])), k); J['forearm' + s] = add(J['forearm' + s], unit(sub(J['upperArm' + s], J['forearm' + s])), k * 0.51); }
    hands[s] = h; if (!h.thumbSeen) unsure.push(`The ${g > 0 ? 'left' : 'right'} thumb lies against the hand: where it is was guessed.`); }
  const round = (o) => (Array.isArray(o) ? o.map(round) : o && typeof o === 'object' ? Object.fromEntries(Object.entries(o).map(([k, v]) => [k, round(v)])) : typeof o === 'number' ? +o.toFixed(3) : o);

  // ---- the feet: which way each points, and whether it stands on its toes
  const splay = {}, pitch = {}; for (const [s, g] of [['R', 1], ['L', -1]]) {
    const A = J['foot' + s], own = []; for (let i = 0; i < P.length; i += 3) if (P[i + 1] < A[1] * 0.75 && Math.hypot(P[i] - A[0], P[i + 2] - A[2] - 0.05 * B) < 0.125 * B && (crossed ? Math.abs(P[i + 2] - A[2]) < 0.1 * B : P[i] * g > 0)) own.push([P[i], P[i + 1], P[i + 2]]);
    let deg = 14; if (own.length > 20 && !hidden) { const n = own.length, m = [0, 1, 2].map((k) => own.reduce((v, p) => v + p[k], 0) / n); let xx = 0, xz = 0, zz = 0; for (const p of own) { xx += (p[0] - m[0]) ** 2; xz += (p[0] - m[0]) * (p[2] - m[2]); zz += (p[2] - m[2]) ** 2; } deg = clamp(0.5 * Math.atan2(2 * xz, zz - xx) * g * 180 / Math.PI, -10, 45); } if (tilt[s]) pitch['foot' + s] = tilt[s];
    splay[s] = deg; }
  const turnOut = Math.round((splay.R + splay.L) / 2), even = Math.abs(splay.R - splay.L) < 14; if (!even) unsure.push(`The feet point different ways (${splay.R.toFixed(0)} and ${splay.L.toFixed(0)} degrees outwards).`);

  // ---- where the trunk hands over from bone to bone, all of it measured from the joints
  const rise = shoulder - hipY, bands = { waist: [hipY + 0.09 * rise, hipY + 0.42 * rise], ribs: [hipY + 0.42 * rise, hipY + 0.86 * rise], collar: [neck[1] + 0.002 * B, head[1] + 0.012 * B], hip: [hipY - 0.075 * B, hipY + 0.045 * B], armpit: [-0.018 * B, 0.047 * B] };
  if (shoulder < 0.5 * H || shoulder > 0.92 * H) return { ok: false, why: `This does not look like somebody standing with their arms held out: the arms come out ${shoulder < 0.5 * H ? 'below the middle' : 'at the very top'}.` };
  const recipe = round({ height: H, joints: J, depth: 1, splay: { upperLeg: turnOut * 0.27, lowerLeg: turnOut * 0.55, ...(even ? { foot: turnOut } : { footR: splay.R, footL: splay.L }) }, ...(Object.keys(pitch).length ? { pitch } : {}), bands, armhole, lean: 0.3,
    ...(skirted || hidden ? { skirt: { hem: hidden ? 0 : hem, mid: mix(0.05, 0.12, 1 - ss(0.33 * B, 0.43 * B, hidden ? 0 : hem)) } } : {}), fingers: Object.fromEntries(Object.entries(hands).map(([s, h]) => [s, h.fingers])), ...(crossed ? { stride: hem - 0.012 * H } : {}), smooth: 8, tear: 5.5, ...(carried || apron ? { parts: [carried, apron].filter(Boolean) } : {}) });
  if (unsure.length) recipe.unsure = unsure;
  return { ok: true, recipe, unsure, seen: { ...seen, hem, skirted, hidden, crossed, body: B, height: H, hands }, J, arms, legs, hem, B, H };
}

// ---- a hand: which way its fingers point, which side its thumb is on, where its knuckles are.
// W: the wrist, T: the furthest fingertip, a: the way the forearm runs, g: 1 for the hand at +x. The surface of the hand is walked outwards from the wrist: a fingertip is a place further
// than everything round it, and a finger ends where its walk meets the next one's (the web). The thumb is the one whose web is nearest to the wrist.
export function hand(P, I, W, T, a, g, H) {
  const n = P.length / 3, at = (i) => [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]], d0 = unit(sub(T, W)), L0 = len(sub(T, W)), near = new Map(), inside = new Uint8Array(n); for (let i = 0; i < n; i++) { const p = sub(at(i), W); if (dot(p, d0) > -0.012 * H && len(p) < 0.17 * H) inside[i] = 1; }
  const link = (x, y) => { let l = near.get(x); if (!l) near.set(x, l = new Set()); l.add(y); }; for (let t = 0; t < I.length; t += 3) for (let k = 0; k < 3; k++) { const x = I[t + k], y = I[t + (k + 1) % 3]; if (inside[x] && inside[y]) { link(x, y); link(y, x); } }
  const D = new Map(), Q = []; for (const v of near.keys()) if (dot(sub(at(v), W), d0) < 0.004 * H) { D.set(v, 0); Q.push([0, v]); } if (!Q.length) return null;
  const up = (i) => { while (i > 0) { const p = (i - 1) >> 1; if (Q[p][0] <= Q[i][0]) break; [Q[p], Q[i]] = [Q[i], Q[p]]; i = p; } }, down = (i) => { for (;;) { let c = i * 2 + 1; if (c >= Q.length) break; if (c + 1 < Q.length && Q[c + 1][0] < Q[c][0]) c++; if (Q[i][0] <= Q[c][0]) break; [Q[c], Q[i]] = [Q[i], Q[c]]; i = c; } };
  while (Q.length) { const [e, v] = Q[0], l = Q.pop(); if (Q.length) { Q[0] = l; down(0); } if (e > D.get(v)) continue; for (const w of near.get(v)) { const q = e + len(sub(at(v), at(w))); if (q < (D.get(w) ?? Infinity)) { D.set(w, q); Q.push([q, w]); up(Q.length - 1); } } }
  // from the furthest place inwards: every top that starts anew is a tip; where two meet, the lower of them ends
  const order = [...D.keys()].sort((x, y) => D.get(y) - D.get(x)), par = new Map(), top = new Map(), kin = new Map(), find = (x) => { while (par.get(x) !== x) { par.set(x, par.get(par.get(x))); x = par.get(x); } return x; }, tips = [];
  for (const v of order) { par.set(v, v); top.set(v, v); kin.set(v, [v]); for (const w of near.get(v)) { if (!par.has(w)) continue; const x = find(v), y = find(w); if (x === y) continue; const lo = D.get(top.get(x)) < D.get(top.get(y)) ? x : y, hi = lo === x ? y : x, high = D.get(top.get(lo)) - D.get(v); if (high > 0.012 * H) tips.push({ tip: top.get(lo), web: v, high, own: [...kin.get(lo)] }); par.set(lo, hi); const A = kin.get(hi), B = kin.get(lo); if (A.length < B.length) { for (const q of A) B.push(q); kin.set(hi, B); } else for (const q of B) A.push(q); } }
  const along = (v) => dot(sub(at(v), W), d0) / L0, thumb = tips.filter((q) => along(q.web) < 0.5).sort((x, y) => along(x.web) - along(y.web) || y.high - x.high)[0] || null, isThumb = new Set(thumb ? thumb.own : []), rest = order.filter((v) => !isThumb.has(v)), mean = (l) => { const m = [0, 0, 0]; for (const v of l) for (let k = 0; k < 3; k++) m[k] += P[v * 3 + k]; return mul(m, 1 / Math.max(1, l.length)); };
  const root = thumb ? along(thumb.web) * L0 : 0.036 * H, base = add(W, a, -Math.max(0, 0.036 * H - root)), L = len(sub(T, base)), u0 = (v) => dot(sub(at(v), base), d0) / L, band = (lo, hi) => rest.filter((v) => u0(v) > lo && u0(v) < hi); if (band(0.7, 0.95).length < 6 || band(0.3, 0.5).length < 6) return null;
  const palmMid = mean(band(0.32, 0.52)), far = mean(band(0.72, 0.95)), d = unit(sub(far, palmMid));
  // across the hand: the way the row of fingers runs, towards the thumb
  const row = band(0.62, 0.92), rm = mean(row), e1 = unit(cross(Math.abs(d[1]) < 0.8 ? [0, 1, 0] : [0, 0, 1], d)), e2 = cross(d, e1); let xx = 0, xy = 0, yy = 0; for (const v of row) { const p = sub(at(v), rm), x = dot(p, e1), y = dot(p, e2); xx += x * x; xy += x * y; yy += y * y; } const q = 0.5 * Math.atan2(2 * xy, xx - yy); let t = add(mul(e1, Math.cos(q)), e2, Math.sin(q));
  if ((thumb ? dot(sub(mean(thumb.own), palmMid), t) : t[2]) < 0) t = mul(t, -1); const palm = mul(cross(d, t), g), slab = (u) => { const l = rest.filter((v) => Math.abs(dot(sub(at(v), base), d) / L - u) < 0.055); return l.length ? mean(l) : add(base, d, u * L); };
  const knuckle = slab(0.5), mid = slab(0.735), tip = slab(0.95), tt = thumb ? at(thumb.tip) : add(add(add(base, d, 0.58 * L), t, 0.3 * L), palm, 0.12 * L), v = thumb ? unit(sub(tt, mean(thumb.own))) : unit(add(add(mul(d, 0.7), t, 0.6), palm, 0.2)), ta = add(tt, v, -0.37 * L), web = thumb ? at(thumb.web) : add(add(base, d, 0.36 * L), t, 0.17 * L);
  // what lies on the thumb's side of a plane through the web is thumb: the plane runs halfway between the way the thumb points and the way the fingers do
  const half = unit(add(v, d)), w = sub(thumb ? mean(thumb.own) : tt, palmMid), by = unit(sub(w, mul(half, dot(w, half))));
  // how far the fingers are bent already, which is so much less that is left to close
  const bent = (p, q_, r) => { const x = unit(sub(q_, p)), y = unit(sub(r, q_)); return Math.atan2(dot(cross(x, y), unit(cross(d, palm))), dot(x, y)) * 180 / Math.PI; }, b1 = clamp(bent(palmMid, knuckle, mid), 0, 40), b2 = clamp(bent(knuckle, mid, tip), 0, 50);
  return { root, thumbSeen: !!thumb, tips: tips.map((q) => ({ tip: at(q.tip), web: at(q.web), high: q.high })), d, t, palm, base, L, web, fingers: { knuckle, middle: mid, tip, palm, thumb: ta, thumbTip: tt, thumbTo: unit(add(add(mul(d, 0.25), palm, 0.85), t, -0.45)), by, split: [dot(by, web), 0, 0], close: [Math.round(64 - Math.max(0, b1 - 22) * 0.8), Math.round(86 - Math.max(0, b2 - 8) * 0.8), 44] } };
}
// (a figure that lies in its file on its back or its face is looked for the other ways up; what is said of it is what was said of it the way it stands in the file)
export function findFigure(points, triangles, o = {}) { let first = null; for (const up of o.up ? [o.up] : Object.keys(AXES)) { const at = stance(points, triangles, { ...o, up }), F = at.ok ? findJoints(stood(points, at), triangles, { ...o, height: o.height || 1.75 }) : at; if (F.ok) return { ...F, stance: at }; first ||= { ok: false, why: F.why }; } return first; }

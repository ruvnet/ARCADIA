// The body of a creature as a mesh that bends. Every corner follows one bone, or lies between two and says how much of the second.
// The mesh is built once, at rest and at its own size (a koi one long from nose to tail root, a duck one long, and so on: units), and
// is drawn as often as there are animals of that kind, each bent by its own bones (render/herd.js). Plain numbers: nothing here draws.
//
//   const h = new Hide();   const a = h.at([x, y, z], [u, v], [bone, bone2, share]);   h.tri(a, b, c);   h.quad(a, b, c, d);
//   h.loft(rings, { close })      a skin over rings of points     h.fan(rays)      a fin or a wing, seen from both sides
//   const mesh = h.done();        { position, normal, color, uv, bone, index, tris }
//
// A bone is where it lies at rest and, each frame, a matrix that takes the rest shape to the world: twelve numbers, three rows of four.
export class Hide {
  constructor() { this.p = []; this.c = []; this.u = []; this.b = []; this.i = []; this.col = [1, 1, 1]; }
  // a corner. bone: [a, b, share of b, kind]; kind says what it is made of to whoever draws it (0 body, 1 fin or wing: thin, lets light through)
  at(p, uv = [0, 0], bone = [0, 0, 0], kind = 0, col = this.col) { this.p.push(p[0], p[1], p[2]); this.u.push(uv[0], uv[1]); this.b.push(bone[0], bone[1], bone[2], kind); this.c.push(col[0], col[1], col[2]); return this.p.length / 3 - 1; }
  tri(a, b, c) { this.i.push(a, b, c); return this; }
  quad(a, b, c, d) { this.i.push(a, b, c, a, c, d); return this; }
  // rings: [[index...], ...], each ring with as many points; joined one to the next. turn: which way round is outside
  loft(rings, turn = 1) { for (let r = 1; r < rings.length; r++) { const A = rings[r - 1], B = rings[r]; for (let k = 1; k < A.length; k++) if (turn > 0) this.quad(A[k - 1], A[k], B[k], B[k - 1]); else this.quad(A[k - 1], B[k - 1], B[k], A[k]); } return this; }
  // a ball or an egg stood on a bone: for eyes, heads, bodies of insects
  egg(c, r, bone, uv, col, LA = 4, LO = 7, kind = 0) { const rows = []; for (let a = 0; a <= LA; a++) { const th = a / LA * Math.PI, row = []; for (let o = 0; o <= LO; o++) { const ph = o / LO * Math.PI * 2; row.push(this.at([c[0] + Math.sin(th) * Math.sin(ph) * r[0], c[1] + Math.cos(th) * r[1], c[2] + Math.sin(th) * Math.cos(ph) * r[2]], typeof uv === 'function' ? uv(a / LA, o / LO) : uv, bone, kind, typeof col === 'function' ? col(a / LA, o / LO) : col)); } rows.push(row); } return this.loft(rows); }
  // Corners that lie on the same spot share one normal, so that a skin closed upon itself shows no seam. creases: corners kept apart
  // (a set of indices whose normals are their own). thin things keep the normal of the side they were wound to; whoever draws them turns it.
  done() {
    const n = this.p.length / 3, P = new Float32Array(this.p), N = new Float32Array(n * 3), key = new Map(), same = new Uint32Array(n);
    for (let k = 0; k < n; k++) { const q = Math.round(P[k * 3] * 1e5) + ',' + Math.round(P[k * 3 + 1] * 1e5) + ',' + Math.round(P[k * 3 + 2] * 1e5) + ',' + this.b[k * 4 + 3], f = key.get(q); if (f == null) { key.set(q, k); same[k] = k; } else same[k] = f; }
    const I = this.i.filter((_, k) => { const t = k - k % 3, a = same[this.i[t]], b = same[this.i[t + 1]], c = same[this.i[t + 2]]; return a !== b && b !== c && c !== a; });      // (a triangle that has shrunk to a line is left out)
    for (let t = 0; t < I.length; t += 3) { const a = I[t] * 3, b = I[t + 1] * 3, c = I[t + 2] * 3, ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2], nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      for (const v of [I[t], I[t + 1], I[t + 2]]) { const q = same[v] * 3; N[q] += nx; N[q + 1] += ny; N[q + 2] += nz; } }
    for (let k = 0; k < n; k++) { const q = same[k] * 3, x = N[q], y = N[q + 1], z = N[q + 2], l = Math.hypot(x, y, z) || 1; if (same[k] !== k) { N[k * 3] = N[q]; N[k * 3 + 1] = N[q + 1]; N[k * 3 + 2] = N[q + 2]; } else { N[q] = x / l; N[q + 1] = y / l; N[q + 2] = z / l; } }
    return { position: P, normal: N, color: new Float32Array(this.c), uv: new Float32Array(this.u), bone: new Float32Array(this.b), index: new Uint32Array(I), tris: I.length / 3 };
  }
}

// ---- matrices of twelve numbers (three rows of four), written straight into a longer list: what a frame's bones are kept in
export const B12 = {
  // a frame: right, up and forward (unit, square to each other), and where it stands; the bone's place at rest is taken off first
  set(m, o, r, u, f, at, rest = [0, 0, 0], k = 1) {
    for (let i = 0; i < 3; i++) { const q = o + i * 4; m[q] = r[i] * k; m[q + 1] = u[i] * k; m[q + 2] = f[i] * k; m[q + 3] = at[i] - (r[i] * rest[0] + u[i] * rest[1] + f[i] * rest[2]) * k; }
  },
  // out = a * b
  mul(m, o, A, a, B, b) { for (let i = 0; i < 3; i++) { const x = A[a + i * 4], y = A[a + i * 4 + 1], z = A[a + i * 4 + 2], w = A[a + i * 4 + 3], q = o + i * 4; for (let j = 0; j < 4; j++) m[q + j] = x * B[b + j] + y * B[b + 4 + j] + z * B[b + 8 + j] + (j === 3 ? w : 0); } },
  // a turn about a point: angles about x, then y, then z (radians), all in the bone's own rest frame
  hinge(m, o, at, rx, ry, rz, k = 1) {
    const cx = Math.cos(rx), sx = Math.sin(rx), cy = Math.cos(ry), sy = Math.sin(ry), cz = Math.cos(rz), sz = Math.sin(rz);      // R = Rz Ry Rx
    const R = [cz * cy, cz * sy * sx - sz * cx, cz * sy * cx + sz * sx, sz * cy, sz * sy * sx + cz * cx, sz * sy * cx - cz * sx, -sy, cy * sx, cy * cx];
    for (let i = 0; i < 3; i++) { const q = o + i * 4; m[q] = R[i * 3] * k; m[q + 1] = R[i * 3 + 1] * k; m[q + 2] = R[i * 3 + 2] * k; m[q + 3] = at[i] - (R[i * 3] * at[0] + R[i * 3 + 1] * at[1] + R[i * 3 + 2] * at[2]) * k; }
  },
  point(m, o, p) { return [m[o] * p[0] + m[o + 1] * p[1] + m[o + 2] * p[2] + m[o + 3], m[o + 4] * p[0] + m[o + 5] * p[1] + m[o + 6] * p[2] + m[o + 7], m[o + 8] * p[0] + m[o + 9] * p[1] + m[o + 10] * p[2] + m[o + 11]]; },
};
// a mesh bent by a list of bones, as the graphics card bends it: for tests, and for pictures without a card. M: the bones, o: where they start
export function bend(mesh, M, o = 0) {
  const n = mesh.position.length / 3, P = mesh.position, N = mesh.normal, W = mesh.bone, position = new Float32Array(n * 3), normal = new Float32Array(n * 3);
  for (let v = 0; v < n; v++) {
    const a = o + W[v * 4] * 12, b = o + W[v * 4 + 1] * 12, s = W[v * 4 + 2], x = P[v * 3], y = P[v * 3 + 1], z = P[v * 3 + 2], p = N[v * 3], q = N[v * 3 + 1], r = N[v * 3 + 2]; let l = 0; const nn = [0, 0, 0];
    for (let i = 0; i < 3; i++) { const m = [0, 1, 2, 3].map((j) => M[a + i * 4 + j] * (1 - s) + M[b + i * 4 + j] * s); position[v * 3 + i] = m[0] * x + m[1] * y + m[2] * z + m[3]; nn[i] = m[0] * p + m[1] * q + m[2] * r; l += nn[i] * nn[i]; }
    l = Math.sqrt(l) || 1; for (let i = 0; i < 3; i++) normal[v * 3 + i] = nn[i] / l;
  }
  return { ...mesh, position, normal };
}
// a curve through points [x, y...] that does not overshoot between them (Fritsch and Carlson's): how a body's outline is written down
export function curve(K) {
  const n = K.length, x = K.map((k) => k[0]), y = K.map((k) => k[1]), d = [], m = new Array(n).fill(0); for (let i = 0; i < n - 1; i++) d.push((y[i + 1] - y[i]) / (x[i + 1] - x[i]));
  m[0] = d[0]; m[n - 1] = d[n - 2]; for (let i = 1; i < n - 1; i++) m[i] = d[i - 1] * d[i] <= 0 ? 0 : (d[i - 1] + d[i]) / 2;
  for (let i = 0; i < n - 1; i++) { if (d[i] === 0) { m[i] = m[i + 1] = 0; continue; } const a = m[i] / d[i], b = m[i + 1] / d[i], s = a * a + b * b; if (s > 9) { const t = 3 / Math.sqrt(s); m[i] = t * a * d[i]; m[i + 1] = t * b * d[i]; } }
  return (v) => { if (v <= x[0]) return y[0]; if (v >= x[n - 1]) return y[n - 1]; let i = 0; while (v > x[i + 1]) i++; const h = x[i + 1] - x[i], t = (v - x[i]) / h, t2 = t * t, t3 = t2 * t; return y[i] * (2 * t3 - 3 * t2 + 1) + h * m[i] * (t3 - 2 * t2 + t) + y[i + 1] * (3 * t2 - 2 * t3) + h * m[i + 1] * (t3 - t2); };
}

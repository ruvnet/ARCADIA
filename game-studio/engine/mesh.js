// The mesh builder: flat, vertex-coloured triangle lists built in code. Lifted from Kawabe (js/geo.js).
import { M, rng, clamp } from './math.js';

export const VERT = 10;         // floats per vertex: pos3 normal3 color3 sway1
let LEAF = 1;                                              // leaf density; lowered on phones
export function setDetail(f) { LEAF = f; }

// ---------- mesh builder ----------
// A mesh is a flat triangle list. Structures are built from "parts"; each part
// belongs to a construction stage and carries a key that orders it within the
// stage, so the build animation can advance a draw range part by part.
// growable float buffer: the scenery runs to millions of floats, too many for a plain array
class FBuf {
  constructor() { this.a = new Float32Array(1024); this.length = 0; }
  push(...v) { if (this.length + v.length > this.a.length) { const b = new Float32Array(Math.max(this.a.length * 2, this.length + v.length)); b.set(this.a.subarray(0, this.length)); this.a = b; } this.a.set(v, this.length); this.length += v.length; }
  // where the next n numbers go, with room for them: whoever makes thousands of triangles writes them there itself (a list for each would cost more than the triangle)
  room(n) { const at = this.length, to = at + n; if (to > this.a.length) { const b = new Float32Array(Math.max(this.a.length * 2, to)); b.set(this.a.subarray(0, at)); this.a = b; } this.length = to; return at; }
  view() { return this.a.subarray(0, this.length); }
}
export class MB {
  constructor() { this.parts = []; this.cur = null; this.stack = [M.ident()]; this.sw = 0; this.ao = 0; this.mats = null; this.part(0, 0); }
  // run fn with the material that belongs to this colour (if any) written into the attribute slot
  _m(col, fn) { const m = this.sw === 0 && this.mats ? this.mats.get(col) : 0; if (m) { this.sw = -m; fn(); this.sw = 0; } else fn(); }
  get T() { return this.stack[this.stack.length - 1]; }
  push(m) { this.stack.push(M.mul(this.T, m)); return this; }
  pop() { this.stack.pop(); return this; }
  part(stage, key) { this.cur = { stage, key, v: new FBuf() }; this.parts.push(this.cur); return this; }
  tri(a, b, c, col, sa = this.sw, sb = this.sw, sc = this.sw) {
    if (this.mats && sa === 0 && sb === 0 && sc === 0) { const m = this.mats.get(col); if (m) sa = sb = sc = -m; }
    const T = this.T, t0 = T[0], t1 = T[1], t2 = T[2], t4 = T[4], t5 = T[5], t6 = T[6], t8 = T[8], t9 = T[9], t10 = T[10], t12 = T[12], t13 = T[13], t14 = T[14];
    const ax = t0 * a[0] + t4 * a[1] + t8 * a[2] + t12, ay = t1 * a[0] + t5 * a[1] + t9 * a[2] + t13, az = t2 * a[0] + t6 * a[1] + t10 * a[2] + t14, bx = t0 * b[0] + t4 * b[1] + t8 * b[2] + t12, by = t1 * b[0] + t5 * b[1] + t9 * b[2] + t13, bz = t2 * b[0] + t6 * b[1] + t10 * b[2] + t14, cx = t0 * c[0] + t4 * c[1] + t8 * c[2] + t12, cy = t1 * c[0] + t5 * c[1] + t9 * c[2] + t13, cz = t2 * c[0] + t6 * c[1] + t10 * c[2] + t14;
    const ux = bx - ax, uy = by - ay, uz = bz - az, vx = cx - ax, vy = cy - ay, vz = cz - az;
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz) || 1;
    nx /= l; ny /= l; nz /= l;
    const g = Array.isArray(col[0]), ca = g ? col[0] : col, cb = g ? col[1] : col, cc = g ? col[2] : col;   // one colour, or one per vertex
    const v = this.cur.v, k = v.room(30), o = v.a; o[k] = ax; o[k + 1] = ay; o[k + 2] = az; o[k + 3] = nx; o[k + 4] = ny; o[k + 5] = nz; o[k + 6] = ca[0]; o[k + 7] = ca[1]; o[k + 8] = ca[2]; o[k + 9] = sa;
    o[k + 10] = bx; o[k + 11] = by; o[k + 12] = bz; o[k + 13] = nx; o[k + 14] = ny; o[k + 15] = nz; o[k + 16] = cb[0]; o[k + 17] = cb[1]; o[k + 18] = cb[2]; o[k + 19] = sb; o[k + 20] = cx; o[k + 21] = cy; o[k + 22] = cz; o[k + 23] = nx; o[k + 24] = ny; o[k + 25] = nz; o[k + 26] = cc[0]; o[k + 27] = cc[1]; o[k + 28] = cc[2]; o[k + 29] = sc;
  }
  quad(a, b, c, d, col) { this.tri(a, b, c, col); this.tri(a, c, d, col); }
  // a, b are the lower edge, c, d the upper edge: shades from lo to hi
  quadG(a, b, c, d, lo, hi) { this.tri(a, b, c, [lo, lo, hi]); this.tri(a, c, d, [lo, hi, hi]); }
  raw(p, n, c, sw = 0) { const v = this.cur.v, k = v.room(10), o = v.a; o[k] = p[0]; o[k + 1] = p[1]; o[k + 2] = p[2]; o[k + 3] = n[0]; o[k + 4] = n[1]; o[k + 5] = n[2]; o[k + 6] = c[0]; o[k + 7] = c[1]; o[k + 8] = c[2]; o[k + 9] = sw; }
  // axis-aligned box in the current frame. top face may take a different colour.
  box(cx, cy, cz, sx, sy, sz, col, top) { this._m(col, () => this._box(cx, cy, cz, sx, sy, sz, col, top)); }
  _box(cx, cy, cz, sx, sy, sz, col, top) {
    const x0 = cx - sx / 2, x1 = cx + sx / 2, y0 = cy - sy / 2, y1 = cy + sy / 2, z0 = cz - sz / 2, z1 = cz + sz / 2;
    const side = [col[0] * 0.9, col[1] * 0.9, col[2] * 0.9];
    this.quad([x0, y1, z0], [x0, y1, z1], [x1, y1, z1], [x1, y1, z0], top || col);
    this.quad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], side);
    const k = 1 - this.ao * Math.min(1, sy / 1.2), lo = [col[0] * k, col[1] * k, col[2] * k], slo = [side[0] * k, side[1] * k, side[2] * k];   // baked contact shade towards the base
    this.quadG([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], lo, col);
    this.quadG([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], lo, col);
    this.quadG([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], slo, side);
    this.quadG([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], slo, side);
  }
  // tapered box: bottom w0 x d0 at y, top w1 x d1 at y+h
  frustum(cx, y, cz, w0, d0, w1, d1, h, col, top) { this._m(col, () => this._frustum(cx, y, cz, w0, d0, w1, d1, h, col, top)); }
  _frustum(cx, y, cz, w0, d0, w1, d1, h, col, top) {
    const a = [[cx - w0 / 2, y, cz - d0 / 2], [cx + w0 / 2, y, cz - d0 / 2], [cx + w0 / 2, y, cz + d0 / 2], [cx - w0 / 2, y, cz + d0 / 2]];
    const b = [[cx - w1 / 2, y + h, cz - d1 / 2], [cx + w1 / 2, y + h, cz - d1 / 2], [cx + w1 / 2, y + h, cz + d1 / 2], [cx - w1 / 2, y + h, cz + d1 / 2]];
    for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; this.quad(a[j], a[i], b[i], b[j], i % 2 ? [col[0] * 0.88, col[1] * 0.88, col[2] * 0.88] : col); }
    this.quad(b[0], b[3], b[2], b[1], top || col);
    this.quad(a[0], a[1], a[2], a[3], [col[0] * 0.6, col[1] * 0.6, col[2] * 0.6]);
  }
  cyl(cx, y, cz, r0, r1, h, n, col) { this._m(col, () => this._cyl(cx, y, cz, r0, r1, h, n, col)); }
  _cyl(cx, y, cz, r0, r1, h, n, col) {
    for (let i = 0; i < n; i++) {
      const a0 = i / n * 6.2832, a1 = (i + 1) / n * 6.2832, s = 0.86 + 0.14 * Math.cos(a0 * 2);
      const c = [col[0] * s * 1.1, col[1] * s * 1.1, col[2] * s * 1.06], lo = [col[0] * s * 0.7, col[1] * s * 0.74, col[2] * s * 0.82];
      const p0 = [cx + Math.cos(a0) * r0, y, cz + Math.sin(a0) * r0], p1 = [cx + Math.cos(a1) * r0, y, cz + Math.sin(a1) * r0];
      const q0 = [cx + Math.cos(a0) * r1, y + h, cz + Math.sin(a0) * r1], q1 = [cx + Math.cos(a1) * r1, y + h, cz + Math.sin(a1) * r1];
      this.quadG(p1, p0, q0, q1, lo, c);
      if (r1 > 0.01) this.tri([cx, y + h, cz], q1, q0, col);
    }
  }
  blob(cx, cy, cz, rx, ry, rz, col, R, jit = 0.18, cj = 0.1) {
    const LA = 4, LO = 6, pts = [];
    for (let a = 0; a <= LA; a++) {
      const row = [];
      for (let o = 0; o < LO; o++) {
        const th = a / LA * Math.PI, ph = o / LO * 6.2832 + a * 0.5, k = (a === 0 || a === LA) ? 1 : 1 + (R() - 0.5) * 2 * jit;
        row.push([cx + Math.sin(th) * Math.cos(ph) * rx * k, cy + Math.cos(th) * ry * k, cz + Math.sin(th) * Math.sin(ph) * rz * k]);
      }
      pts.push(row);
    }
    for (let a = 0; a < LA; a++) for (let o = 0; o < LO; o++) {
      const o1 = (o + 1) % LO, s = 1 + (R() - 0.5) * 2 * cj;
      const C = (q) => { const f = s * (0.7 + 0.42 * clamp((q[1] - cy) / ry * 0.5 + 0.5, 0, 1)), b = f < 0.9 ? 1.08 : 1; return [col[0] * f, col[1] * f, Math.min(1, col[2] * f * b)]; };   // sunlit crown, cooler underside
      if (a > 0) this.tri(pts[a][o], pts[a][o1], pts[a + 1][o1], [C(pts[a][o]), C(pts[a][o1]), C(pts[a + 1][o1])]);
      if (a < LA - 1) this.tri(pts[a][o], pts[a + 1][o1], pts[a + 1][o], [C(pts[a][o]), C(pts[a + 1][o1]), C(pts[a + 1][o])]);
      else if (a === 0) { /* covered above */ }
    }
  }
  // one slice of a gabled roof. ridge runs along X at height y+h; eaves at z = +-d/2.
  gable(x0, x1, y, d, h, th, col, under) { this._m(col, () => this._gable(x0, x1, y, d, h, th, col, under)); }
  _gable(x0, x1, y, d, h, th, col, under) {
    const zr = 0, e = d / 2;
    for (const s of [1, -1]) {
      const a = [x0, y, s * e], b = [x1, y, s * e], c = [x1, y + h, zr], dd = [x0, y + h, zr];
      const a2 = [x0, y - th, s * e], b2 = [x1, y - th, s * e], c2 = [x1, y + h - th, zr], d2 = [x0, y + h - th, zr];
      if (s > 0) { this.quad(a, b, c, dd, col); this.quad(b2, a2, d2, c2, under); this.quad(a2, b2, b, a, under); }
      else { this.quad(b, a, dd, c, col); this.quad(a2, b2, c2, d2, under); this.quad(b2, a2, a, b, under); }
      // slice end caps
      if (s > 0) { this.quad(a2, a, dd, d2, under); this.quad(b, b2, c2, c, under); }
      else { this.quad(a, a2, d2, dd, under); this.quad(b2, b, c, c2, under); }
    }
  }
  // tapered limb between two points, smooth-shaded
  limb(a, b, r0, r1, col, n = 5, s0 = 0, s1 = 0) {
    let dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2]; const L = Math.hypot(dx, dy, dz) || 1; dx /= L; dy /= L; dz /= L;
    let ux = Math.abs(dy) < 0.9 ? -dz : 0, uy = Math.abs(dy) < 0.9 ? 0 : dz, uz = Math.abs(dy) < 0.9 ? dx : -dy; const ul = Math.hypot(ux, uy, uz) || 1; ux /= ul; uy /= ul; uz /= ul;
    const vx = dy * uz - dz * uy, vy = dz * ux - dx * uz, vz = dx * uy - dy * ux, ring = [];
    for (let i = 0; i <= n; i++) { const t = i / n * 6.2832, c = Math.cos(t), s = Math.sin(t); ring.push([ux * c + vx * s, uy * c + vy * s, uz * c + vz * s]); }
    const lo = [col[0] * 0.8, col[1] * 0.8, col[2] * 0.85];
    for (let i = 0; i < n; i++) {
      const d0 = ring[i], d1 = ring[i + 1];
      const p0 = [a[0] + d0[0] * r0, a[1] + d0[1] * r0, a[2] + d0[2] * r0], p1 = [a[0] + d1[0] * r0, a[1] + d1[1] * r0, a[2] + d1[2] * r0];
      const q0 = [b[0] + d0[0] * r1, b[1] + d0[1] * r1, b[2] + d0[2] * r1], q1 = [b[0] + d1[0] * r1, b[1] + d1[1] * r1, b[2] + d1[2] * r1];
      this.raw(p0, d0, lo, s0); this.raw(p1, d1, lo, s0); this.raw(q1, d1, col, s1);
      this.raw(p0, d0, lo, s0); this.raw(q1, d1, col, s1); this.raw(q0, d0, col, s1);
    }
  }
  // a cloud of small leaves around a point. Normals point outward so the mass shades as one soft volume.
  leaves(c, rad, count, cols, R, sw, o = {}) {
    const len = (o.len || 0.26) * (LEAF < 1 ? 1.25 : 1), wid = (o.wid || 0.09) * (LEAF < 1 ? 1.25 : 1), sq = o.squash || 1, droop = o.droop || 0; count = Math.max(3, Math.round(count * LEAF));
    for (let i = 0; i < count; i++) {
      const u = R() * 2 - 1, th = R() * 6.2832, k = Math.sqrt(1 - u * u), dx = k * Math.cos(th), dy = u, dz = k * Math.sin(th), rr = rad * (0.45 + 0.55 * Math.sqrt(R()));
      const p = [c[0] + dx * rr, c[1] + dy * rr * sq, c[2] + dz * rr];
      let nx = dx * 0.75, ny = dy * 0.75 + 0.65, nz = dz * 0.75; const nl = Math.hypot(nx, ny, nz); nx /= nl; ny /= nl; nz /= nl;
      const a1 = R() * 6.2832, t1 = [Math.cos(a1) * wid, (R() - 0.5) * wid, Math.sin(a1) * wid];
      const a2 = a1 + 1.57 + (R() - 0.5), l = len * (0.7 + R() * 0.6), t2 = [Math.cos(a2) * l + dx * l * 0.4, (R() - 0.5) * l * 0.6 - droop * l, Math.sin(a2) * l + dz * l * 0.4];
      const base = cols[(R() * cols.length) | 0], sh = (0.66 + 0.4 * clamp(dy * 0.5 + 0.5 + (rr / rad - 0.7), 0, 1)) * (0.94 + R() * 0.12), col = [base[0] * sh, base[1] * sh, base[2] * sh];
      const n = [nx, ny, nz];
      this.raw([p[0] + t1[0], p[1] + t1[1], p[2] + t1[2]], n, col, sw); this.raw([p[0] - t1[0], p[1] - t1[1], p[2] - t1[2]], n, col, sw); this.raw([p[0] + t2[0], p[1] + t2[1], p[2] + t2[2]], n, col, sw);
    }
  }
  // smooth ellipsoid with a chosen attribute value (figures use it to tag which limb a vertex belongs to)
  ball(cx, cy, cz, rx, ry, rz, col, attr = 0, LA = 5, LO = 8) {
    const P = [];
    for (let a = 0; a <= LA; a++) { const row = []; for (let o = 0; o < LO; o++) {
      const th = a / LA * Math.PI, ph = o / LO * 6.2832, d = [Math.sin(th) * Math.cos(ph), Math.cos(th), Math.sin(th) * Math.sin(ph)], f = 0.82 + 0.22 * (d[1] * 0.5 + 0.5);
      let n = [d[0] / rx, d[1] / ry, d[2] / rz]; const l = Math.hypot(...n); n = n.map(v => v / l);
      row.push({ p: [cx + d[0] * rx, cy + d[1] * ry, cz + d[2] * rz], n, c: [col[0] * f, col[1] * f, col[2] * f] });
    } P.push(row); }
    const t = (a, b, c) => { for (const v of [a, b, c]) this.raw(v.p, v.n, v.c, attr); };
    for (let a = 0; a < LA; a++) for (let o = 0; o < LO; o++) { const o1 = (o + 1) % LO; if (a > 0) t(P[a][o], P[a][o1], P[a + 1][o1]); if (a < LA - 1) t(P[a][o], P[a + 1][o1], P[a + 1][o]); }
  }
  // a rock (attribute -4 = stone material): a lump that has split along a few flat faces and been worn round at its edges, with moss where it faces the sky.
  // It draws exactly the lots the old round stone drew (32, in the same order), so nothing that is placed after a stone has moved. Small ones are made of fewer points. (The Kawabe page's: its js/geo.js.)
  stone(cx, cy, cz, rx, ry, rz, col, R, jit = 0.18, rounder = false) {
    const K = []; for (let i = 0; i < 32; i++) K.push((R() - 0.5) * 2);                    // -1..1; once the bulges of four rings of eight
    const top = Math.max(rx, ry, rz), big = top > 0.42, great = rounder && top > 1.15, LA = great ? 15 : big ? 6 : 5, LO = great ? 24 : big ? 9 : 8, u = (i) => K[i & 31], cut = [];
    const face = (x, y, z, d) => { const l = Math.hypot(x, y, z); cut.push([x / l, y / l, z / l, d]); };
    face(0.34 * u(0), 1, 0.34 * u(1), 0.80 + 0.10 * u(2));                                // the top, a little tilted
    for (let i = 0; i < 4; i++) { const a = (i + 0.42 * u(3 + i)) * 1.5708 + u(7) * 0.7; face(Math.cos(a), 0.30 * u(8 + i), Math.sin(a), 0.83 + 0.12 * u(12 + i)); }      // four sides
    face(Math.cos(u(16) * 3.1416), 0.75, Math.sin(u(16) * 3.1416), 0.85 + 0.10 * u(17)); face(Math.cos(u(18) * 3.1416), 0.55 + 0.3 * u(19), Math.sin(u(18) * 3.1416), 0.88 + 0.08 * u(20));      // two shoulders
    const bulge = (th, ph) => { const fa = th / Math.PI * 5, fo = ((ph / 6.2832) % 1 + 1) % 1 * 8, a0 = Math.min(4, Math.floor(fa)), o0 = Math.floor(fo) % 8, ta = fa - a0, to = fo - Math.floor(fo), at = (a, o) => (a <= 0 || a >= 5) ? 0 : K[(a - 1) * 8 + (o % 8)]; return 1.03 + jit * ((at(a0, o0) * (1 - to) + at(a0, o0 + 1) * to) * (1 - ta) + (at(a0 + 1, o0) * (1 - to) + at(a0 + 1, o0 + 1) * to) * ta); };
    const sd = u(21) * 40, fine = (d) => { const v = Math.sin(d[0] * 9.1 + sd) * Math.sin(d[1] * 8.3 + sd * 1.7) * Math.sin(d[2] * 9.7 - sd) + 0.5 * Math.sin(d[0] * 21 - sd) * Math.sin(d[2] * 19 + d[1] * 17 + sd); const w = great ? Math.abs(Math.sin(d[0] * 4 + d[1] * 7 + sd)) * 0.5 + Math.sin(d[0] * 9 + d[1] * 6 - sd) * Math.sin(d[2] * 8 + d[1] * 7 + sd) * 0.4 - 0.25 : 0; return 1 + (0.03 * v - 0.035 * w) * (jit / 0.18); };
    const P = [];
    for (let a = 0; a <= LA; a++) { const row = []; for (let o = 0; o < LO; o++) {
      const th = a / LA * Math.PI, ph = (o + (a % 2) * 0.5) / LO * 6.2832, d = [Math.sin(th) * Math.cos(ph), Math.cos(th), Math.sin(th) * Math.sin(ph)];
      let r = bulge(th, ph); for (const c of cut) { const t = c[3] / Math.max(d[0] * c[0] + d[1] * c[1] + d[2] * c[2], 0.18), h = Math.max(0, Math.min(1, 0.5 + 0.5 * (t - r) / 0.07)); r = t + (r - t) * h - 0.07 * h * (1 - h); }      // each face takes off what stands beyond it; the edge between is worn
      r *= fine(d); row.push({ p: [cx + d[0] * rx * r, cy + d[1] * ry * r, cz + d[2] * rz * r], d });
    } P.push(row); }
    const T = []; for (let a = 0; a < LA; a++) for (let o = 0; o < LO; o++) { const o1 = (o + 1) % LO, A = P[a][o], B = P[a][o1], C = P[a + 1][o1], D = P[a + 1][o]; if (a % 2) { if (a > 0) T.push([A, B, D]); if (a < LA - 1) T.push([B, C, D]); else if (a === 0) T.push([A, C, D]); } else { if (a > 0) T.push([A, B, C]); if (a < LA - 1) T.push([A, C, D]); } }
    for (const t of T) { const [A, B, C] = t, e1 = [B.p[0] - A.p[0], B.p[1] - A.p[1], B.p[2] - A.p[2]], e2 = [C.p[0] - A.p[0], C.p[1] - A.p[1], C.p[2] - A.p[2]]; let n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]]; const l = Math.hypot(...n) || 1; n = n.map(v => v / l); const out = n[0] * (A.d[0] + B.d[0] + C.d[0]) + n[1] * (A.d[1] + B.d[1] + C.d[1]) + n[2] * (A.d[2] + B.d[2] + C.d[2]); t.flip = out < 0; t.n = t.flip ? n.map(v => -v) : n; for (const v of t) (v.f = v.f || []).push(t); }
    const moss = [0.30 * 0.9 + col[0] * 0.25, 0.37 * 0.9 + col[1] * 0.25, 0.17 * 0.9 + col[2] * 0.2];
    for (const t of T) { const vs = t.flip ? [t[0], t[2], t[1]] : [t[0], t[1], t[2]]; for (const v of vs) {
      let n = [0, 0, 0]; for (const f of v.f) if (f.n[0] * t.n[0] + f.n[1] * t.n[1] + f.n[2] * t.n[2] > 0.68) { n[0] += f.n[0]; n[1] += f.n[1]; n[2] += f.n[2]; }      // faces that nearly agree share a normal: the rest keep their edge
      const l = Math.hypot(...n) || 1; n = n.map(x => x / l);
      const up = v.d[1] * 0.5 + 0.5, f = 0.70 + 0.36 * up, patch = Math.sin(v.p[0] * 5.1 + sd) * Math.sin(v.p[2] * 4.7 - sd) + 0.6 * Math.sin(v.p[0] * 11 + v.p[2] * 13), m = big ? Math.max(0, Math.min(1, (n[1] - 0.62) * 3.2)) * Math.max(0, Math.min(1, 0.5 + patch * 0.9)) * 0.62 : 0, damp = 1 - 0.16 * Math.max(0, 1 - up * 2.2);
      this.raw(v.p, n, [(col[0] * f * (1 - m) + moss[0] * m) * damp, (col[1] * f * (1 - m) + moss[1] * m) * damp, (col[2] * f * (1 - m) + moss[2] * m) * damp], -4); } }
  }
  finish() {
    const parts = this.parts.filter(p => p.v.length);
    parts.sort((a, b) => a.stage - b.stage || a.key - b.key);
    let n = 0; for (const p of parts) n += p.v.length;
    const data = new Float32Array(n), cum = [], stages = [];
    let o = 0;
    for (const p of parts) { data.set(p.v.view(), o); o += p.v.length; cum.push(o / VERT); stages.push(p.stage); }
    return { data, count: n / VERT, cum, stages };
  }
}

// --- instanced grass -------------------------------------------------------
// one tuft: four tapered blades. Vertex = x, y (height fraction), z, t, lean x, lean z
export function buildTuft() {
  const R = rng(5), v = [];
  for (let b = 0; b < 6; b++) {
    const a = b * 1.1 + R(), sp = b ? 0.07 + R() * 0.13 : 0, ox = Math.cos(a) * sp, oz = Math.sin(a) * sp, ya = R() * 6.28, px = Math.cos(ya), pz = Math.sin(ya);
    const w = 0.04 + R() * 0.022, hf = 0.55 + R() * 0.45, lm = 0.4 + R() * 1.0, lx = Math.cos(a) * lm, lz = Math.sin(a) * lm, m = 0.55;   // blades splay outward from the clump
    const P = (side, t, k) => v.push(ox + px * w * side * k, hf * t, oz + pz * w * side * k, t, lx, lz);
    P(-1, 0, 1); P(1, 0, 1); P(1, m, 0.8); P(-1, 0, 1); P(1, m, 0.8); P(-1, m, 0.8); P(-1, m, 0.8); P(1, m, 0.8); P(0, 1, 0);
  }
  return new Float32Array(v);
}

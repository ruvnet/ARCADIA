// What a builder cuts: pieces of wood, stone, plaster and paper as triangles. Every piece has true thickness and, looked at closely, edges
// taken off with a plane: a sharp edge catches no light, and nothing gives a made thing away sooner. A bevelled box shares its corners
// between a face and the bevel beside it, so it has no more corners than a plain one, and the light turns over the edge.
//
//   const S = new Solid({ level: 0 });            // 0 close by (bevels, pegs), 1 across the street, 2 far off (parts.js decides what that means)
//   S.of(finish);                                 // what the next pieces are made of: { s: number of the stuff (stuff.js), c: [r, g, b], vary }
//   S.in(frame, () => { S.box(0, 0, 0, 1, 0.1, 0.1, 0.004); });       // frame: X, Y, Z axes and an origin, twelve numbers
//   S.inst('pan', frame);                         // one more of a shape that is drawn many times (shapes.js)
//   const m = S.done();                           // -> { n, k, position, normal, color, lay, aux, index, many }
//
// Beside place, direction and colour every corner knows how it lies on its piece (lay: metres along the grain, metres across it) and three
// numbers (aux: which stuff, a number between 0 and 1 of the piece's own, and one more whose meaning is the stuff's: how brightly a paper
// is lit from behind, how freely a cloth hangs). Colours are chosen by eye, as on a screen; skin.js turns them into light.
import { STUFF } from './stuff.js';

export const IDENT = [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0];
export const hash3 = (x, y, z) => { const s = Math.sin(x * 12.9898 + y * 78.233 + z * 37.719) * 43758.5453; return s - Math.floor(s); };

// one frame inside another: a b
export function mul(a, b) {
  const o = new Array(12);
  for (let k = 0; k < 9; k += 3) { const x = b[k], y = b[k + 1], z = b[k + 2]; o[k] = a[0] * x + a[3] * y + a[6] * z; o[k + 1] = a[1] * x + a[4] * y + a[7] * z; o[k + 2] = a[2] * x + a[5] * y + a[8] * z; }
  const x = b[9], y = b[10], z = b[11]; o[9] = a[0] * x + a[3] * y + a[6] * z + a[9]; o[10] = a[1] * x + a[4] * y + a[7] * z + a[10]; o[11] = a[2] * x + a[5] * y + a[8] * z + a[11]; return o;
}
export const at = (x, y, z) => [1, 0, 0, 0, 1, 0, 0, 0, 1, x, y, z];
export const point = (m, x, y, z) => [m[0] * x + m[3] * y + m[6] * z + m[9], m[1] * x + m[4] * y + m[7] * z + m[10], m[2] * x + m[5] * y + m[8] * z + m[11]];
// a frame turned about one axis (0 x, 1 y, 2 z) by an angle, at a place
export function turned(axis, a, x = 0, y = 0, z = 0) { const c = Math.cos(a), s = Math.sin(a); return axis === 0 ? [1, 0, 0, 0, c, s, 0, -s, c, x, y, z] : axis === 1 ? [c, 0, -s, 0, 1, 0, s, 0, c, x, y, z] : [c, s, 0, -s, c, 0, 0, 0, 1, x, y, z]; }
const unit = (v) => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
// a frame from where it is, which way its X runs and roughly where its Y points
export function facing(o, x, y) { const X = unit(x), Z = unit(cross(X, y)), Y = cross(Z, X); return [...X, ...Y, ...Z, o[0], o[1], o[2]]; }
export const scaled = (m, x, y, z) => [m[0] * x, m[1] * x, m[2] * x, m[3] * y, m[4] * y, m[5] * y, m[6] * z, m[7] * z, m[8] * z, m[9], m[10], m[11]];

// The box: eight corners, each in three (one for every face that meets there). FACES, EDGES and TIPS list triangles by corner * 3 + axis;
// each comes with the faces it touches, so that a piece whose end is inside another can leave that end out.
const FACES = [], EDGES = [], TIPS = [];
{
  const pos = (v) => { const c = Math.floor(v / 3), a = v % 3; return [0, 1, 2].map((k) => ((c >> k) & 1 ? 1 : -1) * (k === a ? 1 : 0.8)); };
  const out = (t) => { const [a, b, c] = t.map(pos), n = cross([b[0] - a[0], b[1] - a[1], b[2] - a[2]], [c[0] - a[0], c[1] - a[1], c[2] - a[2]]); return n[0] * (a[0] + b[0] + c[0]) + n[1] * (a[1] + b[1] + c[1]) + n[2] * (a[2] + b[2] + c[2]) > 0 ? t : [t[0], t[2], t[1]]; };
  const corner = (a, sa, b, sb, c, sc) => (sa << a) | (sb << b) | (sc << c), bit = (a, s) => 1 << (a * 2 + s);
  for (let a = 0; a < 3; a++) { const p = (a + 1) % 3, q = (a + 2) % 3; for (const s of [0, 1]) { const v = [[0, 0], [1, 0], [1, 1], [0, 1]].map(([i, j]) => corner(a, s, p, i, q, j) * 3 + a); FACES.push([bit(a, s), ...out([v[0], v[1], v[2]]), ...out([v[0], v[2], v[3]])]); } }
  for (let e = 0; e < 3; e++) { const p = (e + 1) % 3, q = (e + 2) % 3; for (const i of [0, 1]) for (const j of [0, 1]) { const c0 = corner(e, 0, p, i, q, j) * 3, c1 = corner(e, 1, p, i, q, j) * 3; EDGES.push([bit(p, i) | bit(q, j), ...out([c0 + p, c1 + p, c1 + q]), ...out([c0 + p, c1 + q, c0 + q])]); } }
  for (let c = 0; c < 8; c++) TIPS.push([bit(0, c & 1) | bit(1, (c >> 1) & 1) | bit(2, (c >> 2) & 1), ...out([c * 3, c * 3 + 1, c * 3 + 2])]);
}
// the faces of a box by name, to be left out: S.box(..., HIDE.bottom | HIDE.back)
export const HIDE = { left: 1, right: 2, bottom: 4, top: 8, back: 16, front: 32 };

const bigger = (a, n) => { const b = new a.constructor(Math.max(n, a.length * 2)); b.set(a); return b; };

const LEVEL = new Set(['plaster', 'tile', 'stone', 'brick', 'earth', 'slate'].map((k) => STUFF[k].n));
export class Solid {
  constructor(o = {}) {
    this.level = o.level | 0; this.fine = o.fine ?? 1; this.n = 0; this.k = 0; this.many = new Map(); this.m = IDENT; this.salt = o.salt || 0;
    this.P = new Float32Array(6144); this.N = new Float32Array(6144); this.C = new Float32Array(6144); this.L = new Float32Array(4096); this.A = new Float32Array(6144); this.I = new Uint32Array(8192);
    this.s = 0; this.c = [1, 1, 1]; this.vary = 0; this.e = 0; this.sd = 0; this.r = 1; this.g = 1; this.b = 1;
  }
  of(f, e = 0) { this.s = f.s; this.c = f.c; this.vary = f.vary ?? 0.1; this.e = e; this.piece(0, 0, 0); return this; }
  in(m, fn) { const was = this.m; this.m = mul(was, m); fn(this); this.m = was; return this; }
  // each piece has a tone of its own, by where it stands: the same at every level, and every time
  piece(x, y, z) { const p = point(this.m, x, y, z), h = hash3(Math.round(p[0] * 200) / 200 + this.salt, Math.round(p[1] * 200) / 200, Math.round(p[2] * 200) / 200), k = 1 + (h - 0.5) * 2 * this.vary, w = (h * 7.13 % 1 - 0.5) * this.vary * 0.35; this.sd = h; this.r = this.c[0] * k * (1 + w); this.g = this.c[1] * k; this.b = this.c[2] * k * (1 - w); return h; }
  room(n, k) { if ((this.n + n) * 3 > this.P.length) { const w = (this.n + n) * 3; for (const a of ['P', 'N', 'C', 'A']) this[a] = bigger(this[a], w); this.L = bigger(this.L, (this.n + n) * 2); } if (this.k + k > this.I.length) this.I = bigger(this.I, this.k + k); }
  // one corner, in the frame that is set: place, direction, and where it lies on its piece. -> its number. shade: lighter or darker than the piece
  v(x, y, z, nx, ny, nz, u, w, shade = 1) {
    this.room(1, 0); const m = this.m, i = this.n * 3, j = this.n * 2, P = this.P, N = this.N, C = this.C, A = this.A;
    P[i] = m[0] * x + m[3] * y + m[6] * z + m[9]; P[i + 1] = m[1] * x + m[4] * y + m[7] * z + m[10]; P[i + 2] = m[2] * x + m[5] * y + m[8] * z + m[11];
    N[i] = m[0] * nx + m[3] * ny + m[6] * nz; N[i + 1] = m[1] * nx + m[4] * ny + m[7] * nz; N[i + 2] = m[2] * nx + m[5] * ny + m[8] * nz;
    C[i] = this.r * shade; C[i + 1] = this.g * shade; C[i + 2] = this.b * shade; A[i] = this.s; A[i + 1] = this.sd; A[i + 2] = this.e; this.L[j] = u; this.L[j + 1] = w; return this.n++;
  }
  t(a, b, c) { this.room(0, 3); this.I[this.k++] = a; this.I[this.k++] = b; this.I[this.k++] = c; }
  // A box from one corner to the other. b: how much is planed off its edges (nothing from across the street). g: which way its grain runs
  // (0, 1, 2; its longest side if not said). hide: faces nobody sees (HIDE).
  box(x0, y0, z0, x1, y1, z1, b = 0, g = -1, hide = 0) {
    const lo = [x0, y0, z0], hi = [x1, y1, z1], sx = x1 - x0, sy = y1 - y0, sz = z1 - z0; if (!(sx > 1e-5 && sy > 1e-5 && sz > 1e-5)) return;
    if (this.level > 0) b = 0; b = Math.min(b, sx * 0.45, sy * 0.45, sz * 0.45); if (g < 0) g = sx >= sy ? (sx >= sz ? 0 : 2) : sy >= sz ? 1 : 2;
    this.piece((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2); this.room(24, 132); const base = this.n, p = [0, 0, 0], n = [0, 0, 0], c = g === 0 ? 1 : 0, d = g === 2 ? 1 : 2, level = LEVEL.has(this.s);      // (c, d: the two ways across the grain. Timber shows its rings at its ends, close together; stone and brick lie in level courses on every side)
    for (let q = 0; q < 8; q++) for (let a = 0; a < 3; a++) {
      for (let k = 0; k < 3; k++) { const s = (q >> k) & 1; p[k] = s ? hi[k] : lo[k]; if (k !== a && b > 0 && !(hide & (1 << (k * 2 + s)))) p[k] += s ? -b : b; n[k] = k === a ? (s ? 1 : -1) : 0; }
      const end = a === g && !level; this.v(p[0], p[1], p[2], n[0], n[1], n[2], level ? p[a === 0 ? 2 : 0] : end ? p[c] * 0.04 : p[g], level ? p[a === 1 ? 2 : 1] : end ? p[d] : a === c ? p[d] + 0.31 : p[c], end ? 0.86 : 1);
    }
    const I = this.I; let k = this.k; const put = (T) => { for (const t of T) { if (t[0] & hide) continue; for (let i = 1; i < t.length; i++) I[k++] = base + t[i]; } };
    put(FACES); if (b > 0) { put(EDGES); put(TIPS); } this.k = k;
  }
  // a box by its middle and its sizes
  block(cx, cy, cz, sx, sy, sz, b = 0, g = -1, hide = 0) { this.box(cx - sx / 2, cy - sy / 2, cz - sz / 2, cx + sx / 2, cy + sy / 2, cz + sz / 2, b, g, hide); }
  // a straight piece of timber from a to b, w wide and d deep, its width lying across `up`
  bar(a, b, w, d, up = [0, 1, 0], bev = 0, hide = 0) { const X = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(...X); if (l < 1e-4) return; this.in(facing(a, X, Math.abs(X[1] / l) > 0.98 && Math.abs(up[1]) > 0.9 ? [0, 0, 1] : up), () => this.box(0, -d / 2, -w / 2, l, d / 2, w / 2, bev, 0, hide)); }
  // a round piece from a to b, n-sided and smoothly lit; caps: 1 at a, 2 at b, 3 both
  rod(a, b, r0, r1 = r0, n = 8, caps = 3) {
    const X = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(...X); if (l < 1e-5) return; if (this.level > 0) n = Math.max(4, Math.min(n, this.level > 1 ? 4 : 6)); this.piece((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2);
    this.in(facing(a, X, Math.abs(X[1] / l) > 0.9 ? [0, 0, 1] : [0, 1, 0]), () => {
      const base = this.n, k = (r0 - r1) / l; for (let i = 0; i <= n; i++) { const t = i / n * Math.PI * 2, c = Math.cos(t), s = Math.sin(t), q = 1 / Math.hypot(1, k); this.v(0, c * r0, s * r0, k * q, c * q, s * q, 0, t * r0); this.v(l, c * r1, s * r1, k * q, c * q, s * q, l, t * r0); }
      for (let i = 0; i < n; i++) { const p = base + i * 2; this.t(p, p + 2, p + 3); this.t(p, p + 3, p + 1); }
      for (const [on, x, r, s] of [[caps & 1, 0, r0, -1], [caps & 2, l, r1, 1]]) { if (!on || r < 1e-4) continue; const m = this.v(x, 0, 0, s, 0, 0, 0, 0, 0.88), f = this.n; for (let i = 0; i <= n; i++) { const t = i / n * Math.PI * 2; this.v(x, Math.cos(t) * r, Math.sin(t) * r, s, 0, 0, Math.cos(t) * r * 0.1, Math.sin(t) * r, 0.88); } for (let i = 0; i < n; i++) { if (s > 0) this.t(m, f + i, f + i + 1); else this.t(m, f + i + 1, f + i); } }
    });
  }
  // Turned on a lathe about the upright through (cx, cz). prof: [[radius, height], ...] from the foot up; a corner whose third entry is true stays sharp.
  lathe(cx, cz, prof, n = 14, o = {}) {
    if (this.level > 0) n = Math.max(5, Math.min(n, this.level > 1 ? 5 : 8)); this.piece(cx, prof[0][1], cz); let len = 0; const m = prof.length;
    for (let k = 0; k < m - 1; k++) {
      const [r0, y0] = prof[k], [r1, y1] = prof[k + 1], dl = Math.hypot(r1 - r0, y1 - y0); if (dl < 1e-6) continue; const slope = (i) => { const a = prof[i], b = prof[i + 1]; const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[1] - a[1]) / l, -(b[0] - a[0]) / l]; }, here = slope(k);
      const mix = (i, s) => { if (prof[i][2] || i === 0 || i === m - 1 || o.sharp) return s; const a = slope(i - 1), b = slope(i), x = a[0] + b[0], y = a[1] + b[1], l = Math.hypot(x, y) || 1; return [x / l, y / l]; }, na = mix(k, here), nb = mix(k + 1, here), base = this.n;
      for (let i = 0; i <= n; i++) { const t = i / n * Math.PI * 2, c = Math.cos(t), s = Math.sin(t); this.v(cx + c * r0, y0, cz + s * r0, c * na[0], na[1], s * na[0], len, t * Math.max(r0, r1)); this.v(cx + c * r1, y1, cz + s * r1, c * nb[0], nb[1], s * nb[0], len + dl, t * Math.max(r0, r1)); }
      for (let i = 0; i < n; i++) { const p = base + i * 2; if (r0 > 1e-5) this.t(p, p + 3, p + 2); if (r1 > 1e-5) this.t(p, p + 1, p + 3); } len += dl;
    }
  }
  // A surface through a net of places: f(i, j) -> [x, y, z] for i in 0..nu, j in 0..nv, seen from the side where i goes right and j goes up.
  // o: { round: i comes back to where it began, two: seen from both sides, grain: 'u' | 'v', lay(i, j) in its place, shade(i, j), extra(i, j), flat: every facet by itself, keep(i, j): is this facet there? }
  net(nu, nv, f, o = {}) {
    const W = nu + 1, H = nv + 1, G = new Array(W * H), Q = new Array(W * H), U = new Float32Array(W * H), V = new Float32Array(W * H);
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) G[j * W + i] = f(i, j);
    { const c = G[(nv >> 1) * W + (nu >> 1)]; this.piece(c[0], c[1], c[2]); }
    for (let k = 0; k < W * H; k++) Q[k] = [0, 0, 0]; const e = this.e, dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { if (i) U[j * W + i] = U[j * W + i - 1] + dist(G[j * W + i], G[j * W + i - 1]); if (j) V[j * W + i] = V[(j - 1) * W + i] + dist(G[j * W + i], G[(j - 1) * W + i]); }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * W + i, q = [a, a + 1, a + W + 1, a + W], [p0, p1, p2, p3] = q.map((k) => G[k]), n = cross([p2[0] - p0[0], p2[1] - p0[1], p2[2] - p0[2]], [p3[0] - p1[0], p3[1] - p1[1], p3[2] - p1[2]]); for (const k of q) { Q[k][0] += n[0]; Q[k][1] += n[1]; Q[k][2] += n[2]; } }
    if (o.round) for (let j = 0; j < H; j++) { const a = Q[j * W], b = Q[j * W + nu]; for (let k = 0; k < 3; k++) a[k] = b[k] = a[k] + b[k]; }
    // (grain runs along a line of the net, so how far across the piece a line lies is taken where the net is widest, and is the same all along it)
    let wide = 0, tall = 0; for (let j = 1; j < H; j++) if (U[j * W + nu] > U[wide * W + nu]) wide = j; for (let i = 1; i < W; i++) if (V[nv * W + i] > V[nv * W + tall]) tall = i;
    const lay = (k) => (o.lay ? o.lay(k % W, (k / W) | 0) : o.grain === 'u' ? [U[k], V[k - k % W + tall]] : [V[k], U[wide * W + k % W]]), sides = o.two ? [1, -1] : [1];
    for (const s of sides) {
      if (o.flat) { for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { if (o.keep && !o.keep(i, j)) continue; const a = j * W + i, q = [a, a + 1, a + W + 1, a + W], [p0, p1, p2, p3] = q.map((k) => G[k]), n = unit(cross([p2[0] - p0[0], p2[1] - p0[1], p2[2] - p0[2]], [p3[0] - p1[0], p3[1] - p1[1], p3[2] - p1[2]])), id = q.map((k, c) => { const l = lay(k); if (o.extra) this.e = o.extra(i + (c === 1 || c === 2 ? 1 : 0), j + (c > 1 ? 1 : 0)); return this.v(...G[k], n[0] * s, n[1] * s, n[2] * s, l[0], l[1], o.shade ? o.shade(i, j) : 1); }); if (s > 0) { this.t(id[0], id[1], id[2]); this.t(id[0], id[2], id[3]); } else { this.t(id[0], id[2], id[1]); this.t(id[0], id[3], id[2]); } } continue; }
      const base = this.n; for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const k = j * W + i, n = unit(Q[k]), l = lay(k); if (o.extra) this.e = o.extra(i, j); this.v(...G[k], n[0] * s, n[1] * s, n[2] * s, l[0], l[1], o.shade ? o.shade(i, j) : 1); }
      for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { if (o.keep && !o.keep(i, j)) continue; const a = base + j * W + i, b = a + 1, c = a + W + 1, d = a + W; if (s > 0) { this.t(a, b, c); this.t(a, c, d); } else { this.t(a, c, b); this.t(a, d, c); } }
    }
    this.e = e;
  }
  // A section drawn along a way. prof: [[y, z], ...] once round, either way; way: frames (X ahead, Y up). smooth: the section is round.
  sweep(prof, way, o = {}) {
    { let ar = 0; for (let i = 0; i < prof.length; i++) { const p = prof[i], q = prof[(i + 1) % prof.length]; ar += p[1] * q[0] - q[1] * p[0]; } if (ar < 0) prof = prof.slice().reverse(); }
    const n = prof.length, m = way.length - 1, pt = (i, j) => { const p = prof[i % n], w = way[j]; return point(w, 0, p[0] * (o.size ? o.size(j) : 1), p[1] * (o.size ? o.size(j) : 1)); };
    if (o.smooth) this.net(n, m, (i, j) => pt(n - i, j), { round: true, grain: 'v', shade: o.shade });
    else for (let i = 0; i < n; i++) this.net(1, m, (a, j) => pt(i + 1 - a, j), { grain: 'v' });
    if (o.ends !== false) { const T = cut(prof.map(([y, z]) => [z, y])); for (const [j, s] of [[0, -1], [m, 1]]) { const w = way[j], X = [w[0] * s, w[1] * s, w[2] * s], ids = prof.map((p, i) => this.v(...pt(i, j), ...X, p[0] * 0.1, p[1], 0.88)); for (const [a, b, c] of T) if (s < 0) this.t(ids[a], ids[b], ids[c]); else this.t(ids[a], ids[c], ids[b]); } }
  }
  // A flat board cut to an outline (convex, or cut into triangles by `cut`), its face at z1 and its back at z0. pts: anticlockwise seen from the front.
  board(pts, z0, z1, b = 0, o = {}) {
    if (this.level > 0) b = 0; let cx = 0, cy = 0; for (const p of pts) { cx += p[0] / pts.length; cy += p[1] / pts.length; } this.piece(cx, cy, (z0 + z1) / 2);
    const n = pts.length, inner = b > 0 ? inset(pts, b) : pts, T = cut(pts), lay = (p) => (o.grain === 'x' ? [p[0], p[1]] : [p[1], p[0]]);
    const f = inner.map((p) => this.v(p[0], p[1], z1, 0, 0, 1, ...lay(p))); for (const [i, j, k] of T) this.t(f[i], f[j], f[k]);
    if (!o.open) { const r = pts.map((p) => this.v(p[0], p[1], z0, 0, 0, -1, ...lay(p))); for (const [i, j, k] of T) this.t(r[i], r[k], r[j]); }
    for (let i = 0; i < n; i++) { if (o.skip?.(i)) continue; const p = pts[i], q = pts[(i + 1) % n], dx = q[0] - p[0], dy = q[1] - p[1], l = Math.hypot(dx, dy) || 1, nx = dy / l, ny = -dx / l, a = this.v(p[0], p[1], z0, nx, ny, 0, 0, 0), c = this.v(q[0], q[1], z0, nx, ny, 0, l, 0), d = this.v(q[0], q[1], z1 - b, nx, ny, 0, l, z1 - z0), e = this.v(p[0], p[1], z1 - b, nx, ny, 0, 0, z1 - z0); this.t(a, c, d); this.t(a, d, e); if (b > 0) { const j = (i + 1) % n; this.t(e, d, f[j]); this.t(e, f[j], f[i]); } }
  }
  // one more of a shape drawn many times (shapes.js), in this frame (which may be stretched). tone: lighter or darker; the piece's own colour goes with it
  inst(shape, m, o = {}) {
    let M = this.many.get(shape); if (!M) this.many.set(shape, M = { m: [], c: [], sd: [] }); const w = mul(this.m, m); this.piece(m[9], m[10], m[11]); const k = o.tone ?? 1; M.m.push(w[0], w[1], w[2], w[3], w[4], w[5], w[6], w[7], w[8], w[9], w[10], w[11]); M.c.push(this.r * k, this.g * k, this.b * k); M.sd.push(this.sd);
  }
  done() { const n = this.n; return { n, k: this.k, position: this.P.slice(0, n * 3), normal: this.N.slice(0, n * 3), color: this.C.slice(0, n * 3), lay: this.L.slice(0, n * 2), aux: this.A.slice(0, n * 3), index: this.I.slice(0, this.k), many: this.many }; }
}

// an outline drawn in by b all round (corners sharper than a right angle are cut a little)
export function inset(pts, b) {
  const n = pts.length; return pts.map((p, i) => { const a = pts[(i + n - 1) % n], c = pts[(i + 1) % n], u = [p[0] - a[0], p[1] - a[1]], v = [c[0] - p[0], c[1] - p[1]], lu = Math.hypot(...u) || 1, lv = Math.hypot(...v) || 1, n0 = [-u[1] / lu, u[0] / lu], n1 = [-v[1] / lv, v[0] / lv], x = n0[0] + n1[0], y = n0[1] + n1[1], k = Math.min(2.5, 2 / Math.max(0.3, x * x + y * y)); return [p[0] + x * b * k, p[1] + y * b * k]; });
}
// an outline cut into triangles by its ears (small outlines only: a gable, a sign)
export function cut(pts) {
  const n = pts.length, left = [...pts.keys()], out = [], area = (a, b, c) => (pts[b][0] - pts[a][0]) * (pts[c][1] - pts[a][1]) - (pts[b][1] - pts[a][1]) * (pts[c][0] - pts[a][0]); let guard = n * n;
  while (left.length > 3 && guard-- > 0) { let done = false; for (let i = 0; i < left.length; i++) { const a = left[(i + left.length - 1) % left.length], b = left[i], c = left[(i + 1) % left.length]; if (area(a, b, c) <= 1e-12) continue; if (left.some((p) => p !== a && p !== b && p !== c && area(a, b, p) >= -1e-12 && area(b, c, p) >= -1e-12 && area(c, a, p) >= -1e-12)) continue; out.push([a, b, c]); left.splice(i, 1); done = true; break; } if (!done) { left.splice(0, 1); } }
  if (left.length === 3) out.push(left); return out;
}

// two made meshes as one (the shapes that are drawn many times are not touched)
export function join(list) {
  const n = list.reduce((a, m) => a + m.n, 0), k = list.reduce((a, m) => a + m.k, 0), o = { n, k, position: new Float32Array(n * 3), normal: new Float32Array(n * 3), color: new Float32Array(n * 3), lay: new Float32Array(n * 2), aux: new Float32Array(n * 3), index: new Uint32Array(k), many: new Map() }; let a = 0, b = 0;
  for (const m of list) { o.position.set(m.position, a * 3); o.normal.set(m.normal, a * 3); o.color.set(m.color, a * 3); o.lay.set(m.lay, a * 2); o.aux.set(m.aux, a * 3); for (let i = 0; i < m.k; i++) o.index[b + i] = m.index[i] + a; a += m.n; b += m.k; } return o;
}
// the shapes drawn many times, put into the mesh one by one: what is drawn is the same, at the price of the memory. shapes: name -> mesh
export function spread(m, shapes) {
  const list = [{ ...m }];
  for (const [name, M] of m.many) {
    const s = shapes(name), c = M.c.length / 3, o = { n: s.n * c, k: s.k * c, position: new Float32Array(s.n * c * 3), normal: new Float32Array(s.n * c * 3), color: new Float32Array(s.n * c * 3), lay: new Float32Array(s.n * c * 2), aux: new Float32Array(s.n * c * 3), index: new Uint32Array(s.k * c) };
    for (let i = 0; i < c; i++) {
      const w = M.m.slice(i * 12, i * 12 + 12), lx = 1 / (w[0] ** 2 + w[1] ** 2 + w[2] ** 2), ly = 1 / (w[3] ** 2 + w[4] ** 2 + w[5] ** 2), lz = 1 / (w[6] ** 2 + w[7] ** 2 + w[8] ** 2);
      for (let v = 0; v < s.n; v++) {
        const p = v * 3, q = (i * s.n + v) * 3, x = s.position[p], y = s.position[p + 1], z = s.position[p + 2], a = s.normal[p] * lx, b = s.normal[p + 1] * ly, d = s.normal[p + 2] * lz, nx = w[0] * a + w[3] * b + w[6] * d, ny = w[1] * a + w[4] * b + w[7] * d, nz = w[2] * a + w[5] * b + w[8] * d, l = 1 / (Math.hypot(nx, ny, nz) || 1);
        o.position[q] = w[0] * x + w[3] * y + w[6] * z + w[9]; o.position[q + 1] = w[1] * x + w[4] * y + w[7] * z + w[10]; o.position[q + 2] = w[2] * x + w[5] * y + w[8] * z + w[11]; o.normal[q] = nx * l; o.normal[q + 1] = ny * l; o.normal[q + 2] = nz * l;
        for (let e = 0; e < 3; e++) o.color[q + e] = s.color[p + e] * M.c[i * 3 + e]; o.aux[q] = s.aux[p]; o.aux[q + 1] = M.sd[i]; o.aux[q + 2] = s.aux[p + 2]; o.lay[(i * s.n + v) * 2] = s.lay[v * 2]; o.lay[(i * s.n + v) * 2 + 1] = s.lay[v * 2 + 1];
      }
      for (let t = 0; t < s.k; t++) o.index[i * s.k + t] = s.index[t] + i * s.n;
    }
    list.push(o);
  }
  return join(list);
}

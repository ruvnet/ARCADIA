// The wood as one skin. Each shoot is a tube of rings about its own line; where one shoot sits on another, a window is cut in the
// bearer's skin, the foot of the shoot is laid on that skin as a ring (where the two round forms would meet), and the edge of the
// window is sewn to it. So there is no tube pushed into a tube: every edge has a face on both sides, forks are smooth, and light
// runs across them. (Where two feet stand so close that there is no room for two windows, and where a foot is as thick as its bearer is
// long, the lesser shoot is a closed tube of its own that starts inside: stuck says how many.) A ring has as many corners as it is thick, and fewer further up; where the number changes two rings are sewn
// together the same way.
//
// Bark runs along each shoot by two numbers on every corner: round (a whole number of repeats, so it closes; a shoot thinner than an arm has less than one) and along (as fast as
// the shoot is thin, so it is never stretched). At a fork the bearer's bark meets the shoot's: `fork` says how near that is, and the
// material lets the grain fade there.
//
//   skin(tree, S, { fine, slack, thin, light, loose, seed }) -> { position, normal, uv, flex, look, index, count, triangles, forks, stuck, short, same }
//     fine: corners to a ring (1 is a hero's), slack: how far a tube may stray from its line, thin: the thinnest foot that is still sewn in;
//     light: thinner shoots, down to this, are closed tubes of three to five sides that start inside their bearer, straying as far as loose
//     flex: how the wind may move it (bough's own beat, how far out on the bough, twig's own beat, how far out on the twig)
//     look: near a fork, how much sky it sees, moss, what it is (0 bark, 1 frame, 2 stone, 3 green shoot)
//     kept: for each shoot, whether it is there; light: whether as a light tube; spent: the triangles it took
//     same: for each corner the first corner in that place (a seam or a fork has several: one place, two bits of bark)
//   costOf(shoot, fine, slack) -> about how many triangles it will take
import { clamp, lerp, smooth, norm, cross, dot, sub, frames, hash, lumps } from './sums.js';

const TAU = Math.PI * 2;
const sides = (r, fine) => Math.max(3, Math.round((r > 0.30 ? 22 : r > 0.2 ? 18 : r > 0.13 ? 14 : r > 0.08 ? 11 : r > 0.045 ? 9 : r > 0.022 ? 7 : r > 0.011 ? 5 : r > 0.006 ? 4 : 3) * fine));
const reachOf = (r, slack) => (r > 0.07 ? 0.13 + 1.2 * r : 0.42) * slack;      // how far apart rings may stand on wood this thick
export const looseOf = (A, loose) => loose * (A.r[0] > 0.04 ? 0.5 : 1);      // (a light tube as thick as an arm keeps closer to its line than a finger)
export const costOf = (A, fine, slack) => { const n = A.s.length, m = Math.min(6, n - 1); let c = 8; for (let i = 0; i < m; i++) { const a = Math.floor(i / m * (n - 1)), b = Math.floor((i + 1) / m * (n - 1)), r = A.r[a]; c += 2 * sides(r, fine) * Math.max(i ? 0 : 0.7, (A.s[b] - A.s[a]) / (reachOf(r, slack) * 0.8)); } return c; };
// a shoot's line as a smooth curve through its corners (Catmull and Rom), asked by the distance along it
class Curve {
  constructor(A, across) { this.A = A; this.q = A.q; this.s = A.s; this.n = A.s.length; this.F = frames(A.q, across); this.i = 0; this.u = 0; this.long = A.s[this.n - 1]; }
  find(d) { const s = this.s, n = this.n; if (d <= 0) { this.i = 0; this.u = 0; return; } if (d >= s[n - 1]) { this.i = n - 2; this.u = 1; return; } let a = 0, b = n - 1; while (b - a > 1) { const m = (a + b) >> 1; if (s[m] <= d) a = m; else b = m; } this.i = a; this.u = (d - s[a]) / (s[b] - s[a] || 1e-9); }
  of(L, d) { this.find(d); return L[this.i] + (L[this.i + 1] - L[this.i]) * this.u; }
  r(d) { return this.of(this.A.r, d); }
  at(d) { this.find(d); const q = this.q, i = this.i, u = this.u, n = this.n, b = i * 3, c = b + 3; if (n < 3) return [lerp(q[b], q[c], u), lerp(q[b + 1], q[c + 1], u), lerp(q[b + 2], q[c + 2], u)];
    const a = i > 0 ? b - 3 : b, e = i < n - 2 ? c + 3 : c, u2 = u * u, u3 = u2 * u, ka = 0.5 * (-u + 2 * u2 - u3), kb = 0.5 * (2 - 5 * u2 + 3 * u3), kc = 0.5 * (u + 4 * u2 - 3 * u3), ke = 0.5 * (u3 - u2); return [q[a] * ka + q[b] * kb + q[c] * kc + q[e] * ke, q[a + 1] * ka + q[b + 1] * kb + q[c + 1] * kc + q[e + 1] * ke, q[a + 2] * ka + q[b + 2] * kb + q[c + 2] * kc + q[e + 2] * ke]; }
  frame(d) { this.find(d); const { t, u } = this.F, k = this.u, b = this.i * 3, c = b + 3, T = norm([lerp(t[b], t[c], k), lerp(t[b + 1], t[c + 1], k), lerp(t[b + 2], t[c + 2], k)]), X = [lerp(u[b], u[c], k), lerp(u[b + 1], u[c + 1], k), lerp(u[b + 2], u[c + 2], k)], m = dot(X, T), U = norm([X[0] - T[0] * m, X[1] - T[1] * m, X[2] - T[2] * m]); return { t: T, u: U, v: cross(T, U) }; }
}

export function skin(tree, S, o = {}) {
  const fine = o.fine ?? 1, slack = o.slack ?? 1, thin = o.thin ?? 0, axes = tree.axes, N = axes.length, keep = new Uint8Array(N), B = S.bark || {}, tile = B.tile ?? 0.32, aspect = B.aspect ?? 1, sink = S.sink ?? 0.12;
  const pos = [], uvs = [], flex = [], look = [], idx = [], same = [], spent = new Uint32Array(N); let forks = 0, stuck = 0, short = 0;
  const vert = (p, u, v, fx, fork, sky, moss, kind, twin = -1) => { const i = same.length; pos.push(p[0], p[1], p[2]); uvs.push(u, v); flex.push(fx[0], fx[1], fx[2], fx[3]); look.push(fork, sky, moss, kind); same.push(twin < 0 ? i : same[twin]); return i; };
  const face = (a, b, c) => { const x = same[a], y = same[b], z = same[c]; if (x !== y && y !== z && z !== x) idx.push(a, b, c); };
  // (light: the shoots too thin for a skin of their own, down to o.light, are closed tubes of three to five sides that start inside what bears them)
  const light = new Uint8Array(N); for (let i = 0; i < N; i++) { const A = axes[i]; if (!A || A.tag === 6 || A.s[A.s.length - 1] <= 1e-3 || (A.up >= 0 && !keep[A.up])) continue; if (A.up < 0 || (A.r[0] >= thin && !light[A.up])) keep[i] = 1; else if (A.r[0] >= (o.light ?? 1e9)) keep[i] = light[i] = 1; }
  const drop = (i) => { keep[i] = 0; for (let j = i + 1; j < N; j++) if (keep[j] && axes[j].up >= 0 && !keep[axes[j].up]) keep[j] = 0; };

  // ---- how the surface of a shoot stands about its line: round, but a trunk is ribbed towards its roots and a little uneven all the
  // way up. a: the angle about the line; w: the same as the world's directions tell it (roots are told by those)
  const rib = (A, r, d, a, w) => {
    let m = 1; if (A.lobes && S.flare) { const h = d / Math.max(0.04, A.r[0]), f = Math.exp(-h / (S.flareTall ?? 1)); if (f > 0.004) { let l = 0; for (const b of A.lobes) { let e = Math.abs(w - b) % TAU; if (e > Math.PI) e = TAU - e; if (e < 1.2) l = Math.max(l, Math.exp(-(e * e) / 0.10)); } m += f * S.flare * (0.30 + 1.1 * l); } }
    const fl = (S.flute ?? 0.05) * smooth(0.02, 0.12, r); if (fl > 0) { const x = Math.cos(a), y = Math.sin(a), s = A.id * 7 + (o.seed | 0); m += fl * (0.6 * lumps(x * 1.3, d * 0.9, y * 1.3, s) + 0.55 * lumps(x * 2.6, d * 1.7, y * 2.6, s + 9)); }
    return m;
  };
  // how much further it is round a ring for its ribs: where a trunk spreads into its roots bark is as wide as it is long there too
  const round = (A, r, d) => { if (!A.lobes || !S.flare || d > A.r[0] * 6) return 1; let s = 0; for (let k = 0; k < 24; k++) s += rib(A, r, d, k / 24 * TAU, k / 24 * TAU); return s / 24; };
  const curves = new Array(N).fill(null); for (let i = 0; i < N; i++) if (keep[i]) curves[i] = new Curve(axes[i], axes[i].up < 0 ? [1, 0, 0] : null);
  // a ring's worth of what its corners share: middle, across, thickness, how the wind takes it, how much sky it sees
  const stop = (A, W, d) => { const F = W.frame(d), c = W.at(d), r = W.r(d); W.find(d); const i = W.i, u = W.u, f = A.fx; return { d, F, c, r, fx: f ? [f.p0, lerp(f.w0[i], f.w0[i + 1], u), f.p1, lerp(f.w1[i], f.w1[i + 1], u)] : [0, 0, 0, 0], sky: A.sky ? lerp(A.sky[i], A.sky[i + 1], u) : 1 }; };
  const onSkin = (A, P, a) => { const x = Math.cos(a), y = Math.sin(a), { u, v } = P.F, e0 = u[0] * x + v[0] * y, e1 = u[1] * x + v[1] * y, e2 = u[2] * x + v[2] * y, m = P.r * rib(A, P.r, P.d, a, A.lobes ? Math.atan2(e2, e0) : a); return [P.c[0] + e0 * m, P.c[1] + e1 * m, P.c[2] + e2 * m]; };

  // ---- where each shoot comes out of the one that bears it, and the ring its foot makes on that skin
  const feet = new Array(N).fill(null), borne = Array.from({ length: N }, () => []);
  // the ring a shoot's foot makes on its bearer (k0: drawn in by so much, where two feet stand too close)
  const lay = (i, hit, k0) => {
    const A = axes[i], W = curves[A.up], C = curves[i], r = C.r(hit.d), foot = Math.min(r * (A.tag === 2 ? 1 : 1.22), hit.R * 0.97) * k0, m = sides(r, fine), D = C.frame(hit.d), X = C.at(hit.d), up = dot(D.t, hit.F.t), e = [D.t[0] - hit.F.t[0] * up, D.t[1] - hit.F.t[1] * up, D.t[2] - hit.F.t[2] * up], aa = dot(e, e), ring = []; let s0 = 1e9, s1 = -1e9, a0 = 1e9, a1 = -1e9, sc = 0, ac = 0;
    for (let j = 0; j < m; j++) {
      const g = j / m * TAU, x = foot * Math.cos(g), y = foot * Math.sin(g), w = [X[0] + x * D.u[0] + y * D.v[0] - hit.c[0], X[1] + x * D.u[1] + y * D.v[1] - hit.c[1], X[2] + x * D.u[2] + y * D.v[2] - hit.c[2]], h = dot(w, hit.F.t); w[0] -= hit.F.t[0] * h; w[1] -= hit.F.t[1] * h; w[2] -= hit.F.t[2] * h;
      // slid along the shoot's own way until it lies on the bearer's round
      const bb = dot(w, e), cc = dot(w, w) - hit.R * hit.R, q = bb * bb - aa * cc, k = clamp(aa < 1e-5 ? 0 : q > 0 ? (Math.sqrt(q) - bb) / aa : -bb / aa, -hit.R * 1.6, hit.R * 1.6), z = [w[0] + e[0] * k, w[1] + e[1] * k, w[2] + e[2] * k], ss = hit.s + h + up * k;
      let a = Math.atan2(dot(z, hit.F.v), dot(z, hit.F.u)) - hit.a; a -= Math.round(a / TAU) * TAU; ring.push([ss, a]); s0 = Math.min(s0, ss); s1 = Math.max(s1, ss); a0 = Math.min(a0, a); a1 = Math.max(a1, a); sc += ss / m; ac += a / m;
    }
    const lo = 0.0005, hi = W.long * 0.995; if (s0 < lo || s1 > hi) { if (hi - lo < (s1 - s0) * 0.5) return null; const by = s0 < lo ? lo - s0 : hi - s1; for (const q of ring) q[0] = clamp(q[0] + by, lo, hi); s0 = clamp(s0 + by, lo, hi); s1 = clamp(s1 + by, lo, hi); sc = clamp(sc + by, lo, hi); }      // (a foot that would hang over the end of its bearer is drawn in)
    return { ring, s0, s1, a0: a0 + hit.a, a1: a1 + hit.a, a: hit.a, sc, ac: ac + hit.a, m, out: hit.d, R: hit.R, foot, off: false, own: null, hit, turns: 0 };
  };
  for (let i = 0; i < N; i++) {
    const A = axes[i]; if (!keep[i] || A.up < 0) continue; if (light[i]) { feet[i] = { stuck: true, out: 0, R: 0 }; continue; } const P = axes[A.up], W = curves[A.up], C = curves[i], long = C.long, dd = Math.max(0.002, Math.min(long / 16, W.r(P.s[A.at]) * 0.16)); let sx = P.s[A.at], hit = null, was = 0;
    const out = (d) => { const q = C.at(d); for (let k = 0; k < 2; k++) { W.find(sx); const b = W.i * 3, t = W.F.t, c = W.at(sx); sx = clamp(sx + (q[0] - c[0]) * t[b] + (q[1] - c[1]) * t[b + 1] + (q[2] - c[2]) * t[b + 2], 0, W.long); } const F = W.frame(sx), c = W.at(sx), w = sub(q, c), x = dot(w, F.u), y = dot(w, F.v), a = Math.atan2(y, x), r = W.r(sx), R = r * rib(P, r, sx, a, P.lobes ? Math.atan2(w[2], w[0]) : a); return { d, s: sx, a, R, F, c, gap: Math.hypot(x, y) - R, h: Math.abs(dot(w, F.t)) }; };
    for (let d = dd; d <= long; d += dd) { const H = out(d); if (H.gap >= 0 && H.h < H.R * 2) { let lo = was, hi = d; hit = H; for (let k = 0; k < 4; k++) { const m = (lo + hi) / 2, G = out(m); if (G.gap >= 0) { hi = m; hit = G; } else lo = m; } break; } was = d; }
    if (!hit || hit.d > long * 0.85) { short++; drop(i); continue; }      // (it ends before it is out of its bearer's skin)
    feet[i] = lay(i, hit, 1) || { stuck: true, out: hit.d, R: hit.R }; if (feet[i].stuck) stuck++; else borne[A.up].push(i);
  }

  // ---- each shoot: its rings, its windows, what is sewn into them
  for (let i = 0; i < N; i++) {
    if (!keep[i]) continue; const had = idx.length, A = axes[i], W = curves[i], long = W.long, SL = light[i] ? looseOf(A, o.loose ?? slack * 3) : slack, FN = light[i] ? fine * 0.6 : fine, my = feet[i] && !feet[i].stuck ? feet[i] : null, from = feet[i]?.out ?? -1, down = A.up < 0 ? sink : 0, kids = borne[i].filter((k) => keep[k]).sort((a, b) => feet[b].foot - feet[a].foot || a - b), r0 = W.r(my ? my.out : 0), wraps = Math.max(1, Math.round(TAU * r0 / tile)), kind = A.tag === 4 ? 3 : 0;
    // How many repeats go round it where it is so thick. Down to an arm's thickness the bark closes round; from there on it keeps its size instead, and no longer meets itself behind
    // the shoot: a whole repeat round a twig would be a thirtieth of the bark's size. (rw: a limb that thins to half has fewer repeats from there on. It thins where it forks, and there the grain is let go)
    const least = 0.55 * tile / TAU, whole = A.cane || kind, span = (r, w = wraps) => (whole ? w : w * Math.min(1, r / least)), scale = (r, w) => TAU * Math.max(0.002, r) / Math.max(1e-6, span(Math.max(0.002, r), w));
    // where the rings are: where the line bends, never further apart than its thickness allows, and at the edges of any big window
    let st = []; const tol = SL * 0.007;
    if (my) { let d = my.out; const PW = curves[A.up], c = PW.at(my.sc), F = PW.frame(my.sc); for (let g = 0; g < 12 && d < long * 0.9; g++) { d += W.r(d) * 0.4 + 0.0008; const w = sub(W.at(d), c), h = dot(w, F.t); if (Math.sqrt(Math.max(0, dot(w, w) - h * h)) - my.R > W.r(d) * 0.55) break; } st.push(Math.min(d, long * 0.92)); }
    else if (A.cane) { const n = A.s.length - 1, each = fine > 0.6 ? 1 : fine > 0.4 ? 2 : 4; for (let k = 0; k < n; k += each) st.push(A.s[k]); st.push(long); }      // (a cane has a ring at every joint)
    else { st.push(0); if (A.lobes && S.flare) for (const h of fine > 0.5 ? [0.25, 0.6, 1.1, 1.8, 2.8, 4.2] : [0.5, 1.4, 3.4]) { const d = h * A.r[0]; if (d < long * 0.5) st.push(d); } }
    for (let guard = 0; guard < 400; guard++) {
      const s = st[st.length - 1]; if (s >= long - 1e-6) break; const r = W.r(s), q0 = W.at(s), may = r > 0.06 ? (tol * 0.3 + r * 0.014) * SL : tol + r * 0.16 * SL; let e = Math.min(long, s + reachOf(r, SL));
      for (let t = 0; t < 6; t++) { const q1 = W.at(e), m = W.at((s + e) / 2), x = m[0] - (q0[0] + q1[0]) / 2, y = m[1] - (q0[1] + q1[1]) / 2, z = m[2] - (q0[2] + q1[2]) / 2; if (x * x + y * y + z * z < may * may) break; e = s + (e - s) * 0.62; }
      if (long - e < (e - s) * 0.4) e = long; st.push(e);
    }
    const slot = (d) => { let a = 0, b = st.length; while (a < b) { const m = (a + b) >> 1; if (st[m] < d) a = m + 1; else b = m; } return a; }, cut = (d, gap) => { if (d <= st[0] + 1e-6 || d >= long - 1e-6) return false; const q = slot(d); if (Math.min(Math.abs((st[q] ?? 1e9) - d), Math.abs(st[q - 1] - d)) <= gap) return false; st.splice(q, 0, d); return true; };
    for (const k of kids) { const f = feet[k], pad = f.foot * 0.3 + 0.0008, q = slot(f.sc), room = (st[q] ?? long) - (st[q - 1] ?? 0); if (f.foot < 0.30 * Math.min(f.R, room)) continue; cut(Math.min(f.s1 + pad, long * 0.997), f.foot * 0.55); cut(Math.max(f.s0 - pad, st[0]), f.foot * 0.55); }      // (a small foot is laid in whatever pane is there: rings of its own would go all the way round for its sake)
    // windows: which rows and columns each takes. Two that would share a pane are parted by another ring; failing that the lesser is left off
    let win = [], counts = [];
    for (let guard = 0; guard < 40; guard++) {
      const m = st.length - 1, taken = new Int32Array(m * 32).fill(-1), held = new Uint8Array(m + 1), rows = kids.map((k) => { const f = feet[k]; let a = Math.max(0, slot(f.s0) - 1), b = Math.min(m, slot(f.s1)); if (a > m - 1) a = m - 1; if (b <= a) b = a + 1; if (!f.off) for (let r = a; r < b; r++) held[r] = 1; return [a, b]; });
      counts = [sides(W.r(st[0]), FN)]; for (let r = 1; r <= m; r++) { const want = sides(W.r(st[r]), FN); counts.push(!held[r - 1] && want < counts[r - 1] ? want : counts[r - 1]); }
      win = []; let again = false;
      for (const [q, k] of kids.entries()) {
        const f = feet[k]; if (f.off) { win.push(null); continue; } const [a, b] = rows[q], n = counts[a], da = TAU / n; let c0 = Math.floor((f.a0 - 0.02) / da), c1 = Math.max(c0 + 1, Math.ceil((f.a1 + 0.02) / da)), foe = -1; if (c1 - c0 > n - 1) { c0 = Math.round((c0 + c1 - n + 1) / 2); c1 = c0 + n - 1; }
        for (let r = a; r < b && foe < 0; r++) for (let c = c0; c < c1; c++) { const t = taken[r * 32 + ((c % n) + n) % n]; if (t >= 0) { foe = t; break; } }
        if (foe >= 0) { const G = feet[kids[foe]], [lo, hi] = f.sc < G.sc ? [f, G] : [G, f]; if (hi.s0 - lo.s1 > 1e-4 && guard < 30 && cut((hi.s0 + lo.s1) / 2, 2e-5)) again = true; else if (f.turns < 4 && guard < 38) { f.turns++; Object.assign(f, lay(k, f.hit, 0.80 ** f.turns) || { off: true }, { turns: f.turns }); again = true; } else f.off = true; win.push(null); continue; }
        for (let r = a; r < b; r++) for (let c = c0; c < c1; c++) taken[r * 32 + ((c % n) + n) % n] = q; win.push([a, b, c0, c1, n]);
      }
      if (!again) break;
    }
    const m = st.length - 1, P = st.map((d) => stop(A, W, d)), vs = [my ? hash(A.id, 9) % 7 / 7 : 0], rw = new Array(m).fill(wraps); if (!whole && wraps > 1) for (let r = 0, w = wraps; r < m; r++) { const c = TAU * (P[r].r + P[r + 1].r) / 2 / tile; if (c < w * 0.6) w = Math.max(1, Math.round(c)); rw[r] = w; } if (A.cane) for (let k = 1; k <= m; k++) { W.find(st[k]); vs.push(W.i + W.u); } else { let was = P[0].r * round(A, P[0].r, st[0]); for (let k = 1; k <= m; k++) { const now = P[k].r * round(A, P[k].r, st[k]); vs.push(vs[k - 1] + (st[k] - st[k - 1]) / (scale((now + was) / 2, rw[k - 1]) * aspect)); was = now; } }
    const vAt = (d) => { const k = clamp(slot(d) - 1, 0, m - 1); return lerp(vs[k], vs[k + 1], clamp((d - st[k]) / (st[k + 1] - st[k] || 1e-9), -0.5, 1.5)); };
    const forkAt = (d, a) => { let f = from >= 0 ? 1 - smooth(0, 3.2, (d - from) / Math.max(0.004, r0)) : 0; for (const k of kids) { const g = feet[k], ds = d - g.sc; if (g.off || Math.abs(ds) > g.foot * 2.4) continue; let e = Math.abs(a - g.a) % TAU; if (e > Math.PI) e = TAU - e; f = Math.max(f, 1 - smooth(1, 2.2, Math.hypot(ds, e * g.R) / g.foot)); } return f; };
    const mossAt = (p) => (S.moss ? S.moss * (1 - smooth(0.15, 1.7, p[1])) * (0.55 + 0.45 * lumps(p[0] * 2, p[1] * 2, p[2] * 2, 5)) : 0);
    const cache = new Map(), base = new Map(), corner = (r, c, w) => {
      const key = (w * 1024 + r) * 4096 + c + 2048; let q = cache.get(key); if (q != null) return q; const n = counts[r], home = ((c % n) + n) % n, R = P[r], u = c / n * span(R.r, w), was = base.get(r * 4096 + home);
      if (r === m) { const t = cache.get(-1); q = vert(R.c, u, vs[m], R.fx, 0, R.sky, 0, kind, t ?? -1); if (t == null) cache.set(-1, q); }
      else if (was != null || home !== c) { const t = was ?? corner(r, home, w); q = same.length; pos.push(pos[t * 3], pos[t * 3 + 1], pos[t * 3 + 2]); uvs.push(u, vs[r]); for (let k = 0; k < 4; k++) { flex.push(flex[t * 4 + k]); look.push(look[t * 4 + k]); } same.push(same[t]); }
      else { const a = c / n * TAU, p = onSkin(A, R, a); if (!my && r === 0) p[1] -= down; q = vert(p, u, vs[r], R.fx, Math.max(forkAt(R.d, a), r && rw[r] !== rw[r - 1] ? 0.95 : 0), R.sky, mossAt(p), kind); base.set(r * 4096 + home, q); }
      cache.set(key, q); return q;
    };
    // ---- the foot, sewn to the bearer already; from its ring to the first of this shoot's own
    if (my) { const F0 = P[0].F.t, c0 = P[0].c, run = 1 / (scale((r0 + my.foot) / 2, rw[0]) * aspect), low = []; for (let j = 0; j <= my.m; j++) { const O = my.own[j % my.m]; low.push(vert(O.p, j / my.m * span(r0, rw[0]), vs[0] + Math.min(0, dot(sub(O.p, c0), F0)) * run, O.fx, 1, O.sky, O.moss, kind, O.v)); } const n = counts[0], up = []; for (let c = 0; c <= n; c++) up.push(corner(0, c, rw[0])); zip(low, up, my.m, n); }
    const open = new Uint8Array(m * 32); for (const w of win) if (w) for (let r = w[0]; r < w[1]; r++) for (let c = w[2]; c < w[3]; c++) open[r * 32 + ((c % w[4]) + w[4]) % w[4]] = 1;
    for (let r = 0; r < m; r++) {
      const n = counts[r], n2 = counts[r + 1], w = rw[r];
      if (n === n2 || r === m - 1) { for (let c = 0; c < n; c++) { if (open[r * 32 + c]) continue; const a = corner(r, c, w), b = corner(r, c + 1, w); if (r === m - 1) { face(a, b, corner(m, c, w)); continue; } const d = corner(r + 1, c + 1, w), e = corner(r + 1, c, w); if (apart(a, d) <= apart(b, e)) { face(a, b, d); face(a, d, e); } else { face(a, b, e); face(b, d, e); } } }
      else { const a = [], b = []; for (let c = 0; c <= n; c++) a.push(corner(r, c, w)); for (let c = 0; c <= n2; c++) b.push(corner(r + 1, c, w)); zip(a, b, n, n2); }
    }
    if (!my) { const c = P[0].c, t = vert([c[0], c[1] - (down ? down + 0.02 : 0), c[2]], span(P[0].r, rw[0]) / 2, vs[0] - P[0].r / (scale(P[0].r, rw[0]) * aspect), [0, 0, 0, 0], 1, 0.1, 0, kind); for (let k = 0; k < counts[0]; k++) face(corner(0, k + 1, rw[0]), corner(0, k, rw[0]), t); }
    // ---- windows: the edge of each, and the foot laid inside it
    for (const [q, k] of kids.entries()) {
      const w = win[q], f = feet[k]; if (!w) { f.stuck = true; stuck++; continue; } const [ra, rb, c0, c1, n] = w, edge = [];
      for (let c = c0; c < c1; c++) edge.push([ra, c]); for (let r = ra; r < rb; r++) edge.push([r, c1]); for (let c = c1; c > c0; c--) edge.push([rb, c]); for (let r = rb; r > ra; r--) edge.push([r, c0]);
      f.own = f.ring.map(([ss, a]) => { const d = clamp(ss, 0, long), g = a + f.a, R = stop(A, W, d), p = onSkin(A, R, g), moss = mossAt(p); if (down && d < st[1]) p[1] -= down * (1 - d / st[1]); return { p, fx: R.fx, sky: R.sky, moss, x: (g - f.ac) * f.R, y: d - f.sc, v: vert(p, g / TAU * span(R.r, rw[ra]), vAt(d), R.fx, 1, R.sky, moss, kind) }; });
      sew(edge.map(([r, c]) => ({ v: corner(r, c, rw[ra]), x: (c / n * TAU - f.ac) * f.R, y: st[r] - f.sc })), f.own); forks++;
    }
    spent[i] = (idx.length - had) / 3;
  }
  function apart(a, b) { const x = pos[a * 3] - pos[b * 3], y = pos[a * 3 + 1] - pos[b * 3 + 1], z = pos[a * 3 + 2] - pos[b * 3 + 2]; return x * x + y * y + z * z; }
  // two rings of different counts, corner 0 beside corner 0, sewn by going round both at once
  function zip(a, b, n, m) { let i = 0, j = 0; while (i < n || j < m) { if (j >= m || (i < n && (i + 1) / n <= (j + 1) / m)) { face(a[i], a[i + 1], b[j]); i++; } else { face(a[i], b[j + 1], b[j]); j++; } } }
  // the edge of a window and the foot inside it, both told by their angle about the foot's middle
  function sew(E, F) {
    const order = (L) => { let k = 0; for (const q of L) { const a = Math.atan2(q.y, q.x); q.a = a < 0 ? a + TAU : a; } for (let i = 1; i < L.length; i++) if (L[i].a < L[k].a) k = i; const out = []; let last = -1; for (let i = 0; i < L.length; i++) { const q = L[(k + i) % L.length], a = Math.max(q.a, last + 1e-6); out.push({ v: q.v, a }); last = a; } return out; };
    const P = order(E), Q = order(F), n = P.length, m = Q.length, pa = (i) => P[i % n].a + (i >= n ? TAU : 0), qa = (j) => Q[j % m].a + (j >= m ? TAU : 0); let i = 0, j = 0;
    while (i < n || j < m) { if (j >= m || (i < n && pa(i + 1) <= qa(j + 1))) { face(P[i % n].v, P[(i + 1) % n].v, Q[j % m].v); i++; } else { face(P[i % n].v, Q[(j + 1) % m].v, Q[j % m].v); j++; } }
  }

  // ---- normals from the faces, shared by corners in the same place, so that light crosses every seam and fork unbroken
  const count = same.length, position = new Float32Array(pos), normal = new Float32Array(count * 3);
  for (let t = 0; t < idx.length; t += 3) { const a = idx[t] * 3, b = idx[t + 1] * 3, c = idx[t + 2] * 3, ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2], vx = pos[c] - pos[a], vy = pos[c + 1] - pos[a + 1], vz = pos[c + 2] - pos[a + 2], x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx; for (let q = 0; q < 3; q++) { const k = same[idx[t + q]] * 3; normal[k] += x; normal[k + 1] += y; normal[k + 2] += z; } }
  for (let i = 0; i < count; i++) { const k = same[i] * 3; if (k === i * 3) { const l = Math.hypot(normal[k], normal[k + 1], normal[k + 2]) || 1; normal[k] /= l; normal[k + 1] /= l; normal[k + 2] /= l; } else { normal[i * 3] = normal[k]; normal[i * 3 + 1] = normal[k + 1]; normal[i * 3 + 2] = normal[k + 2]; } }
  return { position, normal, uv: new Float32Array(uvs), flex: new Float32Array(flex), look: new Float32Array(look), index: new Uint32Array(idx), same: new Uint32Array(same), count, triangles: idx.length / 3, forks, stuck, short, kept: keep, light, spent };
}

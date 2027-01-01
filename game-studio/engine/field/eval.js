// The maths of a page (text.js), worked out by a processor: how far any place is from the nearest surface, and what that surface is made of. march.js writes the same for a graphics card, step for step; tests/field.test.mjs holds the two together.
//   const S = solidOf(F);      S.at(x, y, z) -> metres      S.look(x, y, z) -> { a, b, w }: made of look a, w of the way over to look b      S.normal(x, y, z) -> [x, y, z]      S.box: [x0, y0, z0, x1, y1, z1] | null where it has no end
import { RAD } from './text.js';
import { fbm, cellHash } from './noise.js';
const { abs, min, max, hypot, cos, sin, round, floor, atan2, sqrt, PI } = Math, clamp = (v, a, b) => (v < a ? a : v > b ? b : v), FAR = 1e9;
export const rotOf = (t) => { const [x, y, z] = t.map((v) => v * RAD), cx = cos(x), sx = sin(x), cy = cos(y), sy = sin(y), cz = cos(z), sz = sin(z); return [cy * cz + sy * sx * sz, -cy * sz + sy * sx * cz, sy * cx, cx * sz, cx * cz, -sx, -sy * cz + cy * sx * sz, sy * sz + cy * sx * cz, cy * cx]; };      // (about z, then x, then y, as everything in a world is turned)
const len = (a, b) => sqrt(a * a + b * b), len3 = (a, b, c) => sqrt(a * a + b * b + c * c), box2 = (a, b) => len(max(a, 0), max(b, 0)) + min(max(a, b), 0);
// the shapes themselves, about their own middle. r: how far the edges are rounded, for those that can give that much of themselves
const DIST = {
  ball: ([r]) => (x, y, z) => len3(x, y, z) - r,
  box: ([w, h, d], r) => { const a = max(0, w / 2 - r), b = max(0, h / 2 - r), c = max(0, d / 2 - r); return (x, y, z) => { const i = abs(x) - a, j = abs(y) - b, k = abs(z) - c; return len3(max(i, 0), max(j, 0), max(k, 0)) + min(max(i, j, k), 0) - r; }; },
  torus: ([R, t]) => (x, y, z) => len(len(x, z) - R, y) - t,
  cylinder: ([R, h], r) => (x, y, z) => box2(len(x, z) - max(0, R - r), abs(y) - max(0, h / 2 - r)) - r,
  capsule: ([R, h]) => { const k = max(0, h / 2 - R); return (x, y, z) => len3(x, y - clamp(y, -k, k), z) - R; },
  cone: ([r1, h2, r2]) => { const h = h2 / 2, k1x = r2, k1y = h, k2x = r2 - r1, k2y = 2 * h, kk = k2x * k2x + k2y * k2y; return (x, y, z) => { const q = len(x, z), ca = q - min(q, y < 0 ? r1 : r2), cb = abs(y) - h, t = clamp(((k1x - q) * k2x + (k1y - y) * k2y) / kk, 0, 1), dx = q - k1x + k2x * t, dy = y - k1y + k2y * t; return (dx < 0 && cb < 0 ? -1 : 1) * sqrt(min(ca * ca + cb * cb, dx * dx + dy * dy)); }; },
  egg: ([a, b, c]) => (x, y, z) => { const k0 = len3(x / a, y / b, z / c), k1 = len3(x / (a * a), y / (b * b), z / (c * c)); return k1 < 1e-9 ? -min(a, b, c) : k0 * (k0 - 1) / k1; },
  prism: ([n0, R, h], r) => { const n = round(n0), s = PI / n, ap = R * cos(s); return (x, y, z) => { const q = len(x, z), a = atan2(x, z), t = a - 2 * s * round(a / (2 * s)), u = q * cos(t) - (ap - r), v = abs(q * sin(t)) - R * sin(s), side = u > 0 && v > 0 ? len(u, v) : u; return box2(side, abs(y) - (h / 2 - r)) - r; }; },
  octa: ([s]) => (x, y, z) => (abs(x) + abs(y) + abs(z) - s) * 0.57735,
  link: ([le, R, t]) => (x, y, z) => len(len(x, max(abs(y) - le / 2, 0)) - R, z) - t,
  arch: ([w, h, d, t]) => { const R = w / 2 - t / 2, leg = max(0, h - w / 2), y0 = -h / 2 + leg; return (x, y, z) => { const v = y - y0, u = v > 0 ? abs(len(x, v) - R) - t / 2 : box2(abs(abs(x) - R) - t / 2, -v - leg); return box2(u, abs(z) - d / 2); }; },
  ground: () => (x, y) => y,
  hills: ([h, s]) => { const k = 1 / sqrt(1 + (h / s * 3.2) ** 2); return (x, y, z) => (y - h * fbm(x / s, 0.5, z / s) * 1.25) * k; },
};
export const ROUNDS = new Set(['box', 'cylinder', 'prism']);      // (the others are swollen by it)

// half the size of a shape about its middle, or null where it has no end
const HALF = { ball: ([r]) => [r, r, r], box: ([w, h, d]) => [w / 2, h / 2, d / 2], torus: ([R, t]) => [R + t, t, R + t], cylinder: ([r, h]) => [r, h / 2, r], capsule: ([r, h]) => [r, max(r, h / 2), r], cone: ([a, h, b]) => [max(a, b), h / 2, max(a, b)], egg: (v) => [...v], prism: ([, r, h]) => [r, h / 2, r], octa: ([s]) => [s, s, s], link: ([l, r, t]) => [r + t, l / 2 + r + t, t], arch: ([w, h, d]) => [w / 2, h / 2, d / 2], ground: () => null, hills: () => null };

export function solidOf(F) {
  let A = 0, B = 0, W = 0; const R3 = [0, 0, 0];
  const place = (e, inner) => {      // what is done to a shape or a group: from the outside in to where it is, from the inside out to how far
    const m = e.m, at = m.at || [0, 0, 0], M = m.turn ? rotOf(m.turn) : null, sc = m.scale?.[0] ?? 1, st = m.stretch, ev = m.every, tm = m.times, vr = m.vary?.[0] || 0, rg = m.ring, tw = (m.twist?.[0] || 0) * RAD, tp = m.taper?.[0] || 0, mi = m.mirror || '', sh = m.shell?.[0], ro = m.rough, rd = m.round && !ROUNDS.has(e.kind) ? m.round[0] : 0;
    const least = st ? min(...st) : 1, mx = mi.includes('x'), my = mi.includes('y'), mz = mi.includes('z'), roK = ro ? 1 / (1 + ro[0] / ro[1] * 1.6) : 1, lone = !!(ev && (vr > 0 || e.kids)), half = ev ? ev.map((s) => s / 2) : null; let twK = 1; if (tw) { const b = reachOf(e); twK = 1 / sqrt(1 + (tw * min(60, b)) ** 2); }
    return (X, Y, Z) => {
      let x = (mx ? abs(X) : X) - at[0], y = (my ? abs(Y) : Y) - at[1], z = (mz ? abs(Z) : Z) - at[2]; if (M) { const a = M[0] * x + M[3] * y + M[6] * z, b = M[1] * x + M[4] * y + M[7] * z, c = M[2] * x + M[5] * y + M[8] * z; x = a; y = b; z = c; } x /= sc; y /= sc; z /= sc; let edge = FAR, k2 = 1, ci = 0, cj = 0, ck = 0;
      if (ev) { const f = (v, s, n) => { if (!(s > 0)) return 0; let i = floor(v / s + 0.5 + (tm ? (n - 1) / 2 : 0)); if (tm) i = clamp(i, 0, n - 1) - (n - 1) / 2; return i; }; ci = f(x, ev[0], tm?.[0]); cj = f(y, ev[1], tm?.[1]); ck = f(z, ev[2], tm?.[2]); x -= ci * ev[0]; y -= cj * ev[1]; z -= ck * ev[2]; if (lone) { const g = (v, h, s) => (s > 0 ? (abs(v) > h ? FAR : h - abs(v) + s * 0.12) : FAR), o = (v, h, s) => (s > 0 ? max(abs(v) - h, 0) : 0); edge = min(g(x, half[0], ev[0]), g(y, half[1], ev[1]), g(z, half[2], ev[2])); if (tm && edge < FAR) edge += len3(o(x, half[0], ev[0]), o(y, half[1], ev[1]), o(z, half[2], ev[2])); } }
      if (rg) { const s = PI * 2 / rg[0], i = floor(atan2(x, z) / s + 0.5), a = -i * s, c = cos(a), q = sin(a), u = c * x + q * z, v = -q * x + c * z; x = u; z = v - rg[1]; ck += i; if (e.kids || vr > 0) edge = min(edge, max(sin(s / 2) * len(x, z + rg[1]) - abs(x), 0) + rg[1] * s * 0.12); }
      if (vr > 0) { cellHash(ci, cj, ck, R3); const a = (R3[0] - 0.5) * 2 * PI * vr, c = cos(a), q = sin(a), jx = ev && ev[0] > 0 ? (R3[1] - 0.5) * 0.5 * vr * ev[0] : 0, jz = ev && ev[2] > 0 ? (R3[2] - 0.5) * 0.5 * vr * ev[2] : 0; x -= jx; z -= jz; const u = c * x - q * z, v = q * x + c * z; k2 = 1 + (R3[1] * 0.6 + R3[2] * 0.4 - 0.5) * 0.9 * vr; x = u / k2; z = v / k2; y /= k2; }
      if (st) { x /= st[0]; y /= st[1]; z /= st[2]; } let tk = 1; if (tp) { tk = clamp(1 - tp * y, 0.05, 20); x /= tk; z /= tk; } if (tw) { const a = tw * y, c = cos(a), q = sin(a), u = c * x - q * z; z = q * x + c * z; x = u; }
      let d = inner(x, y, z); if (tp) d *= min(tk, 1) * 0.9; if (tw) d *= twK; if (rd) d -= rd; if (sh) d = abs(d) - sh / 2; if (ro) { const q = clamp((d - ro[0]) / (ro[0] * 2.5 + 1e-9), 0, 1), s = q * q * (3 - 2 * q); d -= ro[0] * s; if (s < 1) d += ro[0] * (1 - s) * fbm(x / ro[1], y / ro[1], z / ro[1]); d *= roK; } return min(d * least * k2, edge) * sc;
    };
  };
  const build = (e) => {
    if (!e.kids) { const q = DIST[e.kind](e.v, e.m.round && ROUNDS.has(e.kind) ? min(e.m.round[0], ...(e.kind === 'box' ? e.v.map((v) => v / 2) : e.kind === 'cylinder' ? [e.v[0], e.v[1] / 2] : [e.v[1] * 0.5, e.v[2] / 2])) : 0), f = place(e, q), l = e.look; return (x, y, z) => { const d = f(x, y, z); A = B = l; W = 0; return d; }; }
    const kids = e.kids.map((k) => ({ f: build(k), op: k.op, k: k.m.blend?.[0] || 0, own: !!k.m.as }));
    return place(e, (x, y, z) => { let d = FAR, a = 0, b = 0, w = 0, any = false; for (const K of kids) { const q = K.f(x, y, z), k = K.k; if (K.op === 'add') { if (!any) { d = q; a = A; b = B; w = W; any = true; } else if (k > 0) { const h = clamp(0.5 + 0.5 * (q - d) / k, 0, 1); if (h < 0.999) { if (h < 0.001) { a = A; b = B; w = W; } else { const p = w > 0.5 ? b : a, r = W > 0.5 ? B : A; if (p === r) { a = b = p; w = 0; } else if (h > 0.5) { a = p; b = r; w = 1 - h; } else { a = r; b = p; w = h; } } } d = q * (1 - h) + d * h - k * h * (1 - h); } else if (q < d) { d = q; a = A; b = B; w = W; } } else if (any) { const g = K.op === 'cut' ? -q : q; if (k > 0) { const h = clamp(0.5 - 0.5 * (d - g) / k, 0, 1); if (K.own && h > 0.5) { a = A; b = B; w = W; } d = d * (1 - h) + g * h + k * h * (1 - h); } else if (g > d) { if (K.own) { a = A; b = B; w = W; } d = g; } } } A = a; B = b; W = w; return d; });
  };
  // ---- how far it reaches
  function reachOf(e) { const b = boxOf(e, true); return b ? max(...b.map(abs)) : 60; }
  function boxOf(e, bare) {
    let b; if (e.kids) { b = null; for (const k of e.kids) { if (k.op !== 'add') continue; const q = boxOf(k); if (!q) return null; const g = (k.m.blend?.[0] || 0) * 0.25; b = b ? [min(b[0], q[0]) - g, min(b[1], q[1]) - g, min(b[2], q[2]) - g, max(b[3], q[3]) + g, max(b[4], q[4]) + g, max(b[5], q[5]) + g] : q; } b ||= [0, 0, 0, 0, 0, 0]; }
    else { const h = HALF[e.kind](e.v); if (!h) return null; b = [-h[0], -h[1], -h[2], h[0], h[1], h[2]]; }
    if (bare) return b; const m = e.m, grow = (g) => { for (let i = 0; i < 3; i++) { b[i] -= g; b[i + 3] += g; } }; if (m.rough) grow(m.rough[0]); if (m.shell) grow(m.shell[0] / 2); if (m.round && !ROUNDS.has(e.kind)) grow(m.round[0]); const wide = () => max(hypot(b[0], b[2]), hypot(b[3], b[5]), hypot(b[0], b[5]), hypot(b[3], b[2]));
    if (m.twist) { const r = wide(); b = [-r, b[1], -r, r, b[4], r]; } if (m.taper) { const k = max(clamp(1 - m.taper[0] * b[1], 0.05, 20), clamp(1 - m.taper[0] * b[4], 0.05, 20)); b = [b[0] * k, b[1], b[2] * k, b[3] * k, b[4], b[5] * k]; } if (m.stretch) b = b.map((v, i) => v * m.stretch[i % 3]);
    if (m.vary) { const v = m.vary[0], r = wide() * (1 + 0.45 * v), j = m.every ? [m.every[0] * 0.25 * v, m.every[2] * 0.25 * v] : [0, 0]; b = [-r - j[0], b[1] * (b[1] < 0 ? 1 + 0.45 * v : 1), -r - j[1], r + j[0], b[4] * (b[4] > 0 ? 1 + 0.45 * v : 1), r + j[1]]; }
    if (m.ring) { const r = m.ring[1] + wide(); b = [-r, b[1], -r, r, b[4], r]; } if (m.every) { if (!m.times && m.every.some((s) => s > 0)) return null; const n = m.times || [1, 1, 1]; for (let i = 0; i < 3; i++) if (m.every[i] > 0) { const r = (n[i] - 1) / 2 * m.every[i]; b[i] -= r; b[i + 3] += r; } }
    const s = m.scale?.[0] ?? 1; b = b.map((v) => v * s);
    if (m.turn) { const M = rotOf(m.turn), o = [FAR, FAR, FAR, -FAR, -FAR, -FAR]; for (let i = 0; i < 8; i++) { const p = [b[i & 1 ? 3 : 0], b[i & 2 ? 4 : 1], b[i & 4 ? 5 : 2]]; for (let r = 0; r < 3; r++) { const v = M[r * 3] * p[0] + M[r * 3 + 1] * p[1] + M[r * 3 + 2] * p[2]; o[r] = min(o[r], v); o[r + 3] = max(o[r + 3], v); } } b = o; } const at = m.at; if (at) b = b.map((v, i) => v + at[i % 3]); if (m.mirror) for (const c of m.mirror) { const i = 'xyz'.indexOf(c), r = max(abs(b[i]), abs(b[i + 3])); b[i] = -r; b[i + 3] = r; } return b;
  }
  const f = build(F.root), S = { at: (x, y, z) => f(x, y, z), look: (x, y, z, out = {}) => { out.d = f(x, y, z); out.a = A; out.b = B; out.w = W; return out; }, normal(x, y, z, e = 0.01) { const a = f(x + e, y - e, z - e), b = f(x - e, y - e, z + e), c = f(x - e, y + e, z - e), d = f(x + e, y + e, z + e), i = a - b - c + d, j = -a - b + c + d, k = -a + b - c + d, l = hypot(i, j, k) || 1; return [i / l, j / l, k / l]; }, box: boxOf(F.root) };
  // how high the surface is under a place, going down from `from`: null where there is nothing
  S.under = (x, z, from = 200, to = -200) => { let y = from; for (let i = 0; i < 400 && y > to; i++) { const d = f(x, y, z); if (d < 0.004) return y; y -= max(d, 0.004); } return null; };
  return S;
}

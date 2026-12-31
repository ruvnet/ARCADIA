// Roofs. A roof is drawn over a rectangle of walls (its scope: x along the ridge, z across, y = 0 at the wall plate) as a handful of slopes.
// Each slope knows its eave, how it rises (straight, or hollow, as an old tiled roof is) and what ends it at either side: a hip it shares
// with its neighbour, a gable, or a wall. Where two slopes meet they are cut along the same upright plane, from the same places, so the
// roof is closed at every ridge and hip; where two roofs run into each other the higher one is seen, which is what a valley is.
//
// On the slopes lies what covers them, course by course from the eave up, each tile a tile (shapes.js). A tile that a hip cuts is cut.
// Under them stand rafters at 45 cm, boards, a fascia; along the top a ridge is built of layers with an end piece of our own drawing.
import { Solid, HIDE, mul, point, at, facing, cross, hash3 } from './solid.js';
import { shape, PAN, ROLL, SLATE, FLAT, SHINGLE } from './shapes.js';
import { STUFF, finish, shade } from './stuff.js';

const unit = (v) => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; }, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), RAD = Math.PI / 180;
export const FORMS = ['gable', 'hip', 'hipgable', 'shed', 'skirt'];
export const COVERS = ['pan', 'roll', 'slate', 'flat', 'shingle', 'thatch', 'boards', 'iron', 'bare'];
const COVER = { pan: { ...PAN, stand: 0.045 }, roll: { ...ROLL, stand: 0.09 }, slate: { ...SLATE, stand: 0.02 }, flat: { ...FLAT, stand: 0.03 }, shingle: { ...SHINGLE, stand: 0.03 }, boards: { across: 0.24, up: 9, stand: 0.03 }, iron: { across: 0.8, up: 1.9, stand: 0.03 }, bare: { across: 1, up: 1, stand: 0 }, thatch: { across: 1, up: 1, stand: 0 } };

// The slopes of a roof over w by d. a: { form, pitch (degrees), over, verge, curve 0..0.5, lift (m, at the corners), gi (how much of the half depth is hip before the gable begins), sides (for a skirt) }
//   -> { slopes, run, rise, y0, prof(v), top } ; a slope: { o, u, v (on the ground, [x, z]), len, run, lo(v), hi(v), ends: ['hip' | 'verge' | 'wall', ...], at(u, v) -> [x, y, z] }
// field stones laid in rows as far as the slopes let them, in a gable whose height at u is H(u)
function stonesIn(S, H, lo, hi, y, top, of, z, size = 0.25) { S.of(of); for (let j = 0; y < top - 0.1 && j < 60; j++) { const ch = size * 0.72 * (0.75 + hash3(j, 5, 1) * 0.55); let a = lo, b = hi; while (a < b && H(a) < y + ch) a += 0.01; while (b > a && H(b) < y + ch) b -= 0.01; let x = a; for (let i = 0; x < b - 0.05 && i < 120; i++) { let w = size * (0.65 + hash3(i * 3.1, j * 5.3, 7) * 1.1); if (b - x - w < size * 0.5) w = b - x; const v = hash3(i, j, 9); S.inst(['rubble', 'rubble2', 'rubble3'][Math.floor(v * 3)], [w - 0.012, 0, 0, 0, ch - 0.012, 0, 0, 0, 1, x + 0.006, y + 0.006, z + 0.004 + (v - 0.5) * 0.01], { tone: 0.86 + v * 0.3 }); x += w; } y += ch; } }
export function planRoof(w, d, a) {
  const over = a.over, verge = a.verge ?? 0.4, form = a.form, tan = Math.tan(a.pitch * RAD), body = a.body ?? 0.17, skirt = form === 'skirt', shed = form === 'shed';
  const run = skirt ? a.reach + over : shed ? d + over : d / 2 + over, c = a.curve || 0, prof = (v) => { const t = clamp(v / run, 0, 1.2); return tan * v * (1 - c + c * t); }, y0 = body - prof(over), reach = Math.min(2.6, run), L = a.lift || 0, gi = form === 'hipgable' ? (a.gi ?? 0.5) * run : 0;
  const rise = (cu, v) => { if (!L) return 0; const s = clamp(1 - cu / reach, 0, 1), f = clamp(1 - v / (run * 0.9), 0, 1); return L * s * s * f * f; };
  const slope = (o, u, v, len, e0, e1, own) => {
    const s = { o, u, v, len, run: own ?? run, ends: [e0, e1], prof, y0 }; s.lo = (q) => (e0 === 'hip' ? (gi ? Math.min(q, gi) : q) : 0); s.hi = (q) => len - (e1 === 'hip' ? (gi ? Math.min(q, gi) : q) : 0);
    s.y = (p, q) => y0 + prof(q) + rise(Math.min(e0 === 'wall' ? 99 : p, e1 === 'wall' ? 99 : len - p), q);
    s.at = (p, q, up = 0) => [o[0] + u[0] * p + v[0] * q, s.y(p, q) + up, o[1] + u[1] * p + v[1] * q];
    // the frame of what lies on it there: x along the eave, y off the roof, z down it
    s.frame = (p, q, up = 0) => { const e = 0.02, a2 = s.at(p, q), b = s.at(p + e, q), t = s.at(p, q + e), X = unit([b[0] - a2[0], b[1] - a2[1], b[2] - a2[2]]), T = unit([t[0] - a2[0], t[1] - a2[1], t[2] - a2[2]]), Y = unit(cross(X, [-T[0], -T[1], -T[2]]).map((k) => -k)), Z = cross(X, Y); return [...X, ...Y, ...Z, a2[0] + Y[0] * up, a2[1] + Y[1] * up, a2[2] + Y[2] * up]; };
    return s;
  };
  const slopes = [], hip = form === 'hip' || form === 'hipgable', vx = hip ? over : verge;
  if (skirt) {      // a low roof round the foot of a wall, on the sides that are named
    const on = String(a.sides || 'front').split(/[ ,]+/), F = on.includes('front'), B = on.includes('back'), Le = on.includes('left'), Ri = on.includes('right'), out = a.reach + over, xl = Le ? out : verge, xr = Ri ? out : verge, zf = F ? out : verge, zb = B ? out : verge, e = (k) => (k ? 'hip' : 'verge');
    if (F) slopes.push(slope([-xl, d + out], [1, 0], [0, -1], w + xl + xr, e(Le), e(Ri))); if (B) slopes.push(slope([w + xr, -out], [-1, 0], [0, 1], w + xl + xr, e(Ri), e(Le)));
    if (Ri) slopes.push(slope([w + out, d + zf], [0, -1], [-1, 0], d + zf + zb, e(F), e(B))); if (Le) slopes.push(slope([-out, -zb], [0, 1], [1, 0], d + zf + zb, e(B), e(F)));
  } else if (shed) slopes.push(slope([-verge, d + over], [1, 0], [0, -1], w + 2 * verge, 'verge', 'verge'));
  else {
    const e = hip ? 'hip' : 'verge'; slopes.push(slope([-vx, d + over], [1, 0], [0, -1], w + 2 * vx, e, e), slope([w + vx, -over], [-1, 0], [0, 1], w + 2 * vx, e, e));
    if (hip) { const own = form === 'hip' ? run : Math.min(run, gi + (a.set ?? 0.35)), len = d + 2 * over; for (const s of [slope([w + over, d + over], [0, -1], [-1, 0], len, 'hip', 'hip', own), slope([-over, -over], [0, 1], [1, 0], len, 'hip', 'hip', own)]) { s.side = true; s.lo = (q) => q; s.hi = (q) => len - q; slopes.push(s); } }
  }
  return { slopes, run, rise: prof(run), y0, prof, gi, over, verge: vx, top: y0 + prof(run), form, body, w, d };
}
// how high the roof stands over a point of its plan, or null beside it: the highest of its slopes there
export function roofOver(R, x, z, up = 0) { let best = null; for (const s of R.slopes) { const dx = x - s.o[0], dz = z - s.o[1], p = dx * s.u[0] + dz * s.u[1], q = dx * s.v[0] + dz * s.v[1]; if (q < -1e-6 || q > s.run + 1e-6 || p < s.lo(q) - 1e-6 || p > s.hi(q) + 1e-6) continue; const y = s.y(p, q) + up; if (best == null || y > best) best = y; } return best; }

// where the rows of a slope's net lie: close together where it bends
const rows = (s, n, lift) => { const m = s.prof(s.run / 2) - s.prof(s.run) / 2 < -1e-4 || lift ? n : 1, out = Array.from({ length: m + 1 }, (_, i) => s.run * i / m); return out; };
const cols = (S, lift, len) => { if (!lift || S.level > 1) return [0, 1]; const k = Math.min(0.42, 2.6 / len), n = S.level ? 3 : 6, a = Array.from({ length: n + 1 }, (_, i) => k * (i / n)); return [...a, ...a.map((v) => 1 - v).reverse()]; };

// Everything of a roof, into S. a: planRoof's, and { cover, of, wood, wall, ridge, rafters, thick }
export function roof(S, w, h, d, a) {
  const R = planRoof(w, d, a), L = S.level; if (a.cover === 'thatch') return thatch(S, R, a); if (S.bare) a = { ...a, cover: 'bare' };
  const lift = a.lift || 0, wood = a.wood, dark = shade(a.of, 0.55), C = COVER[a.cover] || COVER.pan, thick = 0.024, gi = R.gi;
  // cuts that break the net at the gable of a hipped gable, so that its edge is where it should be
  const V = (s) => { const r = rows(s, L ? 4 : 10, lift || a.curve); if (gi && gi < s.run) { if (!r.some((v) => Math.abs(v - gi) < 0.05)) r.push(gi); r.sort((p, q) => p - q); } return r; };
  for (const s of R.slopes) {
    const v = V(s), c = cols(S, lift, s.len), P = (i, j, up) => { const lo = s.lo(v[j]), hi = s.hi(v[j]); return s.at(lo + (hi - lo) * c[i], v[j], up); };
    // the boards that carry it: seen from above between the tiles, from below between the rafters
    S.of(L > 1 || a.cover === 'bare' || a.cover === 'boards' ? a.of : dark, 1); S.net(c.length - 1, v.length - 1, (i, j) => P(i, j, 0), { grain: 'v' });
    if (L < 2) { S.of(shade(wood, 0.9)); S.net(c.length - 1, v.length - 1, (i, j) => P(c.length - 1 - i, j, -thick), { grain: 'u' }); }
    else { S.of(shade(wood, 0.8)); S.net(c.length - 1, v.length - 1, (i, j) => P(c.length - 1 - i, j, -R.body * 0.6), { grain: 'u' }); S.of(dark); S.net(c.length - 1, 1, (i, j) => P(i, 0, j ? 0 : -R.body * 0.6), {}); }
    if (L < 2) { rafters(S, R, s, a); cover(S, R, s, a, C); fascia(S, R, s, a, C); } else if (a.cover !== 'bare') { S.of(a.of, 1); S.net(c.length - 1, v.length - 1, (i, j) => P(i, j, C.stand), { grain: 'v' }); S.net(c.length - 1, 1, (i, j) => P(i, 0, j ? C.stand : 0), {}); }
  }
  gables(S, R, a); if (!S.bare) ridges(S, R, a, C);
}

function rafters(S, R, s, a) {
  if (a.rafters === 0) return; const n = Math.max(1, Math.round(s.len / 0.455)), rw = a.rw ?? 0.055, rd = a.rd ?? 0.075, inside = R.form === 'skirt' ? s.run : Math.min(s.run, R.over + 0.35); S.of(a.wood);
  const one = (p, q0, q1) => { const m = S.level ? 1 : a.curve ? 2 : 1; for (let k = 0; k < m; k++) { const x = q0 + (q1 - q0) * k / m, y = q0 + (q1 - q0) * (k + 1) / m, A = s.at(p, x, -0.024 - rd / 2), B = s.at(p, y, -0.024 - rd / 2); S.bar(A, B, rw, rd, [0, 1, 0], 0.004); } };
  for (let i = 0; i <= n; i++) { const p = 0.05 + (s.len - 0.1) * i / n, room = Math.min(s.ends[0] === 'hip' ? p : 99, s.ends[1] === 'hip' ? s.len - p : 99); if (S.level && i % 2) continue; const q1 = Math.min(inside, room - 0.02); if (q1 > 0.2) one(p, 0.1, q1); }
  if (s.ends[1] === 'hip' && !S.level) { const A = s.at(s.len - 0.1, 0.1, -0.05 - rd / 2), B = s.at(s.len - inside, inside, -0.05 - rd / 2); S.bar(A, B, rw * 1.7, rd * 1.5, [0, 1, 0], 0.006); }
}
function fascia(S, R, s, a, C) {
  if (a.cover === 'iron' && S.level) return; const c = cols(S, a.lift, s.len), way = (q, up) => c.map((k) => { const p = s.len * k, A = s.at(p, q, up), B = s.at(Math.min(s.len, p + 0.05), q, up), D = s.at(Math.max(0, p - 0.05), q, up); return facing(A, [B[0] - D[0], B[1] - D[1], B[2] - D[2]], [0, 1, 0]); });
  // x runs along the eave and z out of the roof, so a section is [up, out]
  S.of(a.wood); S.sweep([[-0.105, 0.0], [-0.105, 0.032], [-0.022, 0.032], [-0.022, 0.0]].map(([y, z]) => [y, z]), way(0.075, 0)); const fall = (s.at(s.len / 2, 0.1)[1] - s.at(s.len / 2, 0)[1]) / 0.1;      // (the board the lowest tiles sit on lies as the slope does, or its edge would come up through them)
  S.of(shade(a.wood, 1.08)); S.sweep([[-0.026, -0.02], [-0.026, 0.055], [0.012, 0.055], [0.012, -0.02]].map(([y, z]) => [y - z * fall, z]), way(0.05, 0));
  if (a.gutter && S.level < 1) { S.of(finish(a.gutter === 2 ? 'bamboo #7a7057' : 'metal #6d5a48')); const g = way(-0.05, -0.09), n = 7; for (const s2 of [1, -1]) S.net(n, g.length - 1, (i, j) => { const t = Math.PI * (s2 > 0 ? i / n : 1 - i / n), r = 0.055 - (s2 > 0 ? 0 : 0.006); return point(g[j], 0, -Math.sin(t) * r - j * 0.004, -Math.cos(t) * r); }, { grain: 'v' }); }
}

// a shape of shapes.js laid at M, but cut where it passes an upright plane through (x, z) whose far side is n
export function cutShape(S, name, M, planes) {
  const s = shape(name, S.fine), pos = [], nor = [], n = s.n; for (let i = 0; i < n; i++) { const p = i * 3, w = M; pos.push(point(w, s.position[p], s.position[p + 1], s.position[p + 2])); nor.push(unit([w[0] * s.normal[p] + w[3] * s.normal[p + 1] + w[6] * s.normal[p + 2], w[1] * s.normal[p] + w[4] * s.normal[p + 1] + w[7] * s.normal[p + 2], w[2] * s.normal[p] + w[5] * s.normal[p + 1] + w[8] * s.normal[p + 2]])); }
  S.piece(M[9], M[10], M[11]); const seen = new Int32Array(n).fill(-1), was = S.s; S.s = s.stuff; const corner = (i) => { if (seen[i] < 0) seen[i] = S.v(...pos[i], ...nor[i], s.lay[i * 2], s.lay[i * 2 + 1], s.color[i * 3]); return seen[i]; };
  for (let t = 0; t < s.k; t += 3) {
    const ids = [s.index[t], s.index[t + 1], s.index[t + 2]]; let poly = ids.map((i) => ({ i, p: pos[i], n: nor[i], l: [s.lay[i * 2], s.lay[i * 2 + 1]] })), whole = true;
    for (const [x, z, nx, nz] of planes) { const dist = poly.map((q) => (q.p[0] - x) * nx + (q.p[2] - z) * nz); if (dist.every((v) => v <= 1e-6)) continue; whole = false; const next = []; for (let k = 0; k < poly.length; k++) { const A = poly[k], B = poly[(k + 1) % poly.length], da = dist[k], db = dist[(k + 1) % poly.length]; if (da <= 0) next.push(A); if ((da <= 0) !== (db <= 0)) { const u = da / (da - db); next.push({ i: -1, p: A.p.map((v, j) => v + (B.p[j] - v) * u), n: unit(A.n.map((v, j) => v + (B.n[j] - v) * u)), l: A.l.map((v, j) => v + (B.l[j] - v) * u) }); } } poly = next; if (poly.length < 3) break; }
    if (whole) S.t(corner(ids[0]), corner(ids[1]), corner(ids[2])); else if (poly.length > 2) { const v = poly.map((q) => S.v(...q.p, ...q.n, ...q.l, 1)); for (let k = 1; k < v.length - 1; k++) S.t(v[0], v[k], v[k + 1]); }
  }
  S.s = was;
}
// what covers a slope, a course at a time
function cover(S, R, s, a, C) {
  const kind = a.cover, L = S.level; if (kind === 'bare') return; const nU = Math.max(1, Math.round(s.len / C.across)), across = s.len / nU, nV = Math.max(1, Math.round((s.run + 0.02) / C.up)), up = s.run / nV, kx = across / C.across, kz = up / C.up;
  if (L > 0) return ribs(S, R, s, a, C, nU, across, nV, up);
  S.of(a.of); const hips = []; const corner = (e, p) => { const A = s.at(p, 0), dir = e ? [-1, 1] : [1, 1], g = [s.u[0] * dir[0] + s.v[0], s.u[1] * dir[0] + s.v[1]], n = e ? [g[1], -g[0]] : [-g[1], g[0]], l = Math.hypot(...n), t = [s.u[0] * (e ? 1 : -1), s.u[1] * (e ? 1 : -1)], k = n[0] * t[0] + n[1] * t[1] > 0 ? 1 / l : -1 / l; return [A[0], A[2], n[0] * k, n[1] * k]; };
  if (s.ends[0] === 'hip') hips[0] = corner(0, 0); if (s.ends[1] === 'hip') hips[1] = corner(1, s.len);
  if (kind === 'boards') { S.of(a.of); const n = Math.max(1, Math.round(s.len / 0.24)), bw = s.len / n; for (const [k0, dy] of [[0, 0.012], [1, 0.034]]) for (let i = k0; i < n; i += 2) { const p = (i + 0.5) * bw, A = s.at(p, -0.04, dy), B = s.at(p, s.run, dy); S.bar(A, B, bw * (k0 ? 1.16 : 1.02), 0.02, [0, 1, 0], 0.003); } return; }
  if (kind === 'iron') { const f = Math.max(3, Math.round(across / 0.076)) * 3; for (let j = 0; j < nV; j++) for (let i = 0; i < nU; i++) { S.piece(...s.at((i + 0.5) * across, j * up)); const q0 = j * up - (j ? 0.1 : 0.06), q1 = (j + 1) * up; S.net(f, 1, (x, y) => { const t = x / f, wave = 0.018 + 0.009 * Math.cos(t * Math.round(across / 0.076) * Math.PI * 2) + (j ? 0 : 0) + (y ? 0 : 0.006); return s.at((i + t) * across, y ? q1 : q0, wave); }, { grain: 'v', two: true }); } return; }
  const step = kind === 'roll' ? 2 : 1, off = { slate: 0.5, flat: 0.5, shingle: 0.37 }[kind] || 0, start = kind === 'pan' || kind === 'roll' ? 0 : -0.04;
  // slates and shingles are longer than a course: the topmost are cut off where the slope ends, or they would stand out through the ridge
  const long = off ? -shape(kind, S.fine).position.reduce((m, v, i) => (i % 3 === 2 ? Math.min(m, v) : m), 0) * kz : 0, brow = s.at(0, s.run), crown = [brow[0], brow[2], s.v[0], s.v[1]];
  for (let j = 0; j < nV; j++) for (let i = -1; i <= nU; i++) for (let k = 0; k < step; k++) {
    let p = (i + (k ? 0 : 0) + ((off * j) % 1)) * across; const q = j * up + start, mid = kind === 'roll' ? (k ? p : p + across / 2) : p + across / 2; if (mid < 0.001 && !(kind === 'roll' && k && mid > -0.01)) continue; if (mid > s.len + (kind === 'roll' && k ? 0.01 : -0.001)) continue;
    let name = kind === 'pan' ? (j ? 'pan' : 'paneave') : kind === 'roll' ? (k ? (j ? 'over' : 'overeave') : j ? 'under' : 'undereave') : kind; const h = hash3(i * 3.1 + k, j * 7.7, s.o[0] + s.o[1]);
    if (kind === 'pan' && i === nU - 1 && s.ends[1] === 'verge') name = j ? 'panverge' : 'pancorner';
    const lo = s.lo(q), hi = s.hi(q), half = across * 0.6; if (mid < lo - half || mid > hi + half || q > s.run - 0.05) continue;
    const top = s.lo(Math.min(s.run, q + up * 1.2)), end = s.hi(Math.min(s.run, q + up * 1.2)), F = s.frame(clamp(mid, 0, s.len), q + up * 0.5), o = s.at(clamp(kind === 'roll' ? mid : p, -0.2, s.len + 0.2), q), wob = (h - 0.5) * (a.wear || 0) * 0.02, sx = kx * (kind === 'slate' || kind === 'flat' ? 1 : 1);
    const M = [F[0] * sx, F[1] * sx, F[2] * sx, F[3], F[4], F[5], F[6] * kz, F[7] * kz, F[8] * kz, o[0] + F[3] * wob, o[1] + F[4] * wob, o[2] + F[5] * wob];
    const cutBy = [], hipped = !(R.gi && !s.side) || q < R.gi - 0.12; if (hips[0] && hipped && p - 0.02 < Math.max(top, lo)) cutBy.push(hips[0]); if (hips[1] && hipped && p + across * 1.15 > Math.min(end, hi)) cutBy.push(hips[1]);
    if (R.gi && !s.side && !hipped) { if (p < R.gi) cutBy.push([...edge(s, 0, R.gi)]); if (p + across * 1.15 > s.len - R.gi) cutBy.push([...edge(s, 1, s.len - R.gi)]); }
    if (long && q + long * Math.hypot(F[6], F[8]) > s.run) cutBy.push(crown);
    if (off && i < 0) cutBy.push([...edge(s, 0)]); if (off && p + across > s.len) cutBy.push([...edge(s, 1)]);
    if (cutBy.length) cutShape(S, name, M, cutBy); else S.inst(name, M);
  }
}
const edge = (s, e, p = e ? s.len : 0) => { const A = s.at(p, 0), k = e ? 1 : -1; return [A[0], A[2], s.u[0] * k, s.u[1] * k]; };
// from across the street a tiled slope is its rolls, and its courses are lines drawn on it (extra 1)
function ribs(S, R, s, a, C, nU, across, nV, up) {
  S.of(a.of, 1); const kind = a.cover, bumpy = kind === 'pan' || kind === 'roll' || kind === 'iron', v = [0, ...(a.curve || a.lift ? [0.25, 0.5, 0.75].map((k) => k * s.run) : R.gi && R.gi < s.run ? [R.gi] : []), s.run].sort((x, y) => x - y);
  if (!bumpy) { const c = cols(S, a.lift, s.len); S.net(c.length - 1, v.length - 1, (i, j) => { const lo = s.lo(v[j]), hi = s.hi(v[j]); return s.at(lo + (hi - lo) * c[i], v[j], C.stand); }, { grain: 'v' }); S.net(c.length - 1, 1, (i, j) => s.at(s.len * c[i], -0.03, j ? C.stand : 0), {}); return; }
  const prof = kind === 'roll' ? [[0, 0.09], [0.16, 0.035], [0.5, 0.012], [0.84, 0.035]] : kind === 'iron' ? [[0, 0.03], [0.5, 0.012]] : [[0, 0.022], [0.3, 0.008], [0.72, 0.03], [0.93, 0.05]], n = nU * prof.length, x = (i) => (Math.floor(i / prof.length) + prof[i % prof.length][0]) * across;
  S.net(n, v.length - 1, (i, j) => s.at(clamp(x(i), s.lo(v[j]), s.hi(v[j])), v[j], prof[i % prof.length][1]), { grain: 'v' }); S.net(n, 1, (i, j) => s.at(x(i), -0.02, j ? prof[i % prof.length][1] : -0.02), {});
}

// the wall under each gable, its barge boards, and a pendant where they meet
function gables(S, R, a) {
  const { w, d } = R, hipg = R.form === 'hipgable', L = S.level; if (R.form === 'hip' || R.form === 'skirt') return; const set = a.set ?? 0.35, front = R.slopes[0], back = R.slopes[1], shed = R.form === 'shed';
  for (const e of [0, 1]) {
    const x = hipg ? (e ? w + R.over - R.gi - set : -R.over + R.gi + set) : e ? w : 0, X = e ? 1 : -1, z0 = hipg ? -R.over + R.gi + 0.02 : 0, z1 = hipg ? d + R.over - R.gi - 0.02 : d, base = hipg ? R.y0 + R.prof(R.gi) - 0.02 : 0;
    // the outline of the wall, seen from outside: up under the slopes
    const n = a.curve && L < 2 ? 5 : 1, P = [], under = (z) => { const q = shed ? d + R.over - z : z > d / 2 ? d + R.over - z : z + R.over; return R.y0 + R.prof(q) - 0.05 - (L > 1 ? 0.04 : 0); };
    if (a.gable !== 'none') {
      if (shed) { P.push([0, 0]); P.push([0, under(0)]); for (let i = 1; i <= n; i++) P.push([d * i / n, Math.max(0.001, under(d * i / n))]); if (P[P.length - 1][1] > 0.02) P.push([d, 0]); } else { P.push([z0, base]); for (let i = hipg ? 1 : 0; i <= n; i++) P.push([z0 + (d / 2 - z0) * i / n, Math.max(base, under(z0 + (d / 2 - z0) * i / n))]); for (let i = 1; i <= n; i++) P.push([d / 2 + (z1 - d / 2) * i / n, Math.max(base, under(d / 2 + (z1 - d / 2) * i / n))]); P.push([z1, base]); }
      const M = e ? [0, 0, -1, 0, 1, 0, 1, 0, 0, x, 0, d] : [0, 0, 1, 0, 1, 0, -1, 0, 0, x, 0, 0], q = P.map(([z, y]) => [e ? d - z : z, y]), pts = (e ? q : q.reverse()).filter((p, i, l) => { const o = l[(i + 1) % l.length]; return Math.hypot(p[0] - o[0], p[1] - o[1]) > 1e-3; }); let ar = 0; for (let i = 0; i < pts.length; i++) { const p = pts[i], o = pts[(i + 1) % pts.length]; ar += p[0] * o[1] - o[0] * p[1]; } if (ar < 0) pts.reverse();
      S.in(M, () => {
        S.of(a.gable === 'stone' && !L ? a.mortar : a.wall, a.wall.s === STUFF.brick.n || a.gable === 'stone' && L === 1 ? 1 : 0); const lath = a.gable === 'boards' && L < 1; if (pts.length > 2) S.board(pts, -0.09, lath ? -0.03 : -0.012, 0, { open: L > 0, grain: 'x' }); const top = Math.max(...pts.map((p) => p[1])), H = (u) => { let y = 0; for (let i = 0; i < pts.length; i++) { const p = pts[i], o = pts[(i + 1) % pts.length]; if ((p[0] - u) * (o[0] - u) <= 0 && Math.abs(p[0] - o[0]) > 1e-6) y = Math.max(y, p[1] + (o[1] - p[1]) * (u - p[0]) / (o[0] - p[0])); } return y; };
        if (a.gable === 'stone' && !L) stonesIn(S, H, Math.min(...pts.map((p) => p[0])), Math.max(...pts.map((p) => p[0])), base, top, a.wall, -0.012);
        if (L < 2 && a.gable !== 'plaster' && a.gable !== 'stone') {
          if (lath) { S.of(a.wall); const lo = Math.min(...pts.map((p) => p[0])), hi = Math.max(...pts.map((p) => p[0])), k = Math.max(1, Math.round((hi - lo) / 0.17)), bw = (hi - lo) / k; for (let i = 0; i < k; i++) { const u0 = lo + i * bw, y = Math.min(H(u0 + 0.004), H(u0 + bw - 0.004)), y2 = Math.max(H(u0 + 0.004), H(u0 + bw - 0.004)); if (y2 - base > 0.03) S.board([[u0 + 0.003, base], [u0 + bw - 0.003, base], [u0 + bw - 0.003, Math.max(base + 0.005, H(u0 + bw - 0.004) - 0.004)], [u0 + 0.003, Math.max(base + 0.005, H(u0 + 0.004) - 0.004)]], -0.03, -0.006, 0.002, { grain: 'y' }); } }
          if (a.gable === 'timber' || a.gable === 'lattice') {
            S.of(a.wood); const D = d, mid = D / 2, ty = top - 0.02; S.box(mid - 0.07, base, -0.05, mid + 0.07, ty, 0.03, 0.006, 1); const y1 = base + (top - base) * 0.42, half = (y) => { let u = mid; while (u > 0 && H(u) > y + 0.02) u -= 0.02; return mid - u; };
            if (top - base > 0.7) { const u = half(y1); S.box(mid - u, y1 - 0.08, -0.05, mid + u, y1 + 0.06, 0.045, 0.006, 0); for (const s of [-1, 1]) { const q2 = mid + s * u * 0.52, yy = H(q2); if (!L) { S.box(q2 - 0.05, base, -0.05, q2 + 0.05, yy - 0.01, 0.02, 0.005, 1); } } }
            const u0 = hipg ? half(base) : mid; S.box(mid - u0, base - 0.02, -0.05, mid + u0, base + 0.12, 0.05, 0.006, 0);
            if (a.gable === 'lattice' && !L) { S.of(shade(a.wood, 0.9)); const y2 = y1 + 0.06, y3 = y2 + (top - y2) * 0.62; for (let u = mid - 0.6; u <= mid + 0.6; u += 0.06) if (Math.abs(u - mid) > 0.08 && H(u) > y2 + 0.05) S.box(u - 0.012, y2, -0.03, u + 0.012, Math.min(y3, H(u) - 0.02), 0.01, 0.002, 1); }
          }
        }
      });
    }
    if (L > 1) continue;
    // the barge boards follow the edge of the roof, a hand inside it
    const edgeAt = (s, v) => s.at(s === front ? (e ? s.hi(v) : s.lo(v)) : e ? s.lo(v) : s.hi(v), v, 0), from = hipg ? R.gi + 0.02 : -0.02, run = shed ? R.run : R.run - 0.01, m = a.curve ? 7 : 2, bh = a.barge ?? 0.2;
    for (const s of shed ? [front] : [front, back]) { S.of(a.wood); const way = Array.from({ length: m + 1 }, (_, i) => { const v = from + (run - from) * i / m, p = edgeAt(s, v), q = edgeAt(s, v + 0.05), o = edgeAt(s, v - 0.05), out = [X, 0, 0], dir = unit([q[0] - o[0], q[1] - o[1], q[2] - o[2]]); return facing([p[0] - X * 0.075, p[1] - 0.012, p[2]], dir, cross(cross(dir, [0, 1, 0]), dir)); });
      const flip = (s === front) === (e === 1) ? 1 : -1; S.sweep([[-bh, -0.02], [-bh, 0.02], [0, 0.02], [0, -0.02]], way, { size: (j) => 1 }); if (!L && a.cover === 'pan') { /* the last tile turns down over it */ } }
    if (!shed && a.pendant && !L) { const p = edgeAt(front, R.run); S.of(a.wood); S.in(facing([p[0] - X * 0.04, p[1] - bh * 0.7, p[2]], [0, 0, -X], [0, 1, 0]), () => { const q = [[0, 0.06], [-0.11, 0.0], [-0.17, -0.12], [-0.11, -0.2], [-0.06, -0.17], [-0.05, -0.26], [0, -0.36], [0.05, -0.26], [0.06, -0.17], [0.11, -0.2], [0.17, -0.12], [0.11, 0.0]].map(([x2, y2]) => [x2 * 1.1, y2 * 0.9]); S.board(q, -0.02, 0.025, 0.006); S.rod([0, -0.1, 0.02], [0, -0.1, 0.05], 0.032, 0.026, 8, 2); }); }
  }
}

// Ridges and hips. Japanese roofs build theirs of flat tiles in layers under a round one, with a plaque at the end; slate and clay roofs lay one bent tile; shingles a pair of boards.
function ridges(S, R, a, C) {
  const L = S.level, { w, d } = R; if (R.form === 'shed') { if (L < 2) { S.of(shade(a.of, 0.8)); const s = R.slopes[0]; S.bar(s.at(0, s.run - 0.05, C.stand + 0.018), s.at(s.len, s.run - 0.05, C.stand + 0.018), 0.16, 0.03, [0, 1, 0], 0.004); } return; }
  const style = a.crest || (a.cover === 'pan' || a.cover === 'roll' ? 'layers' : a.cover === 'shingle' || a.cover === 'boards' ? 'boards' : 'cap'), of = a.ridge || a.of;
  const small = clamp((Math.min(w, d) + 2 * R.over) / 2, 0.22, 1);      // (what ends the ridge of a small roof is small)
  if (R.form !== 'skirt') { const s = R.slopes[0], lo = s.lo(s.run), hi = s.hi(s.run), n = a.lift && L < 2 ? 8 : 1; if (hi - lo > 0.05) { const way = Array.from({ length: n + 1 }, (_, i) => { const p = lo + (hi - lo) * i / n, q = s.at(p, s.run, 0); return [q[0], q[1] + C.stand * 0.6 + (style === 'cap' && a.cover === 'pan' ? 0.014 : 0) + (a.sag ? -a.sag * Math.sin(Math.PI * i / n) : 0), q[2]]; }); line(S, way, of, a.wood, style, (a.big ?? 1) * small, true, true, a); } else if (R.form === 'hip') { const p = s.at(lo, s.run, 0); S.of(of); S.lathe(p[0], p[2], [[0.2, p[1]], [0.22, p[1] + 0.1], [0.12, p[1] + 0.2], [0.14, p[1] + 0.26], [0.1, p[1] + 0.36], [0.001, p[1] + 0.46]], 12); } }
  const hips = R.slopes.filter((s) => s.ends[1] === 'hip'); for (const s of hips) { const end = R.gi ? R.gi + 0.06 : s.run, m = L > 1 ? 1 : a.curve || a.lift ? 7 : 2, way = Array.from({ length: m + 1 }, (_, i) => { const v = 0.03 + (end - 0.03) * i / m, p = s.at(s.len - v, v, 0); return [p[0], p[1] + C.stand * 0.5, p[2]]; }); line(S, way, of, a.wood, style, (a.big ?? 1) * small * 0.66, true, false, a); }
  // on a hipped gable a ridge also runs down beside the gable's edge to meet the hip
  if (R.gi && style === 'layers' && L < 2) for (const s of R.slopes.slice(0, 2)) for (const e of [0, 1]) { const m = a.curve ? 5 : 1, p = e ? s.len - R.gi - 0.2 : R.gi + 0.2, way = Array.from({ length: m + 1 }, (_, i) => { const v = R.gi - 0.05 + (s.run - 0.12 - R.gi) * i / m, q = s.at(p, v, 0); return [q[0], q[1] + C.stand * 0.5, q[2]]; }); line(S, way, of, a.wood, style, (a.big ?? 1) * small * 0.6, true, false, a); }
}
function line(S, way, of, wood, style, k, end0, end1, a) {
  const F = way.map((p, i) => { const q = way[Math.min(way.length - 1, i + 1)], o = way[Math.max(0, i - 1)]; return facing(p, [q[0] - o[0], q[1] - o[1], q[2] - o[2]], [0, 1, 0]); }), L = S.level, box = (y0, y1, z) => [[y0, -z], [y0, z], [y1, z], [y1, -z]];
  if (L > 1) { S.of(of); S.sweep(box(-0.05, style === 'layers' ? 0.26 * k : 0.06, 0.13 * k), F); return; }
  if (style === 'layers') {
    const n = Math.max(1, Math.round((a.layers ?? 3) * (k > 0.9 ? 1 : 0.67))); let y = -0.06; S.of(shade(of, 0.9)); S.sweep(box(y, 0.05, 0.15 * k), F); y = 0.05; for (let i = 0; i < n; i++) { S.of(of); const t = 0.03; S.sweep(box(y + 0.004, y + t, (0.155 - i * 0.012) * k), F); y += t + 0.004; } const len = way.reduce((s, p, i) => s + (i ? Math.hypot(p[0] - way[i - 1][0], p[1] - way[i - 1][1], p[2] - way[i - 1][2]) : 0), 0);
    if (L) { S.of(of); S.sweep([[y - 0.01, -0.08 * k], [y - 0.01, 0.08 * k], [y + 0.055 * k, 0.055 * k], [y + 0.08 * k, 0], [y + 0.055 * k, -0.055 * k]], F); }
    else { const c = Math.max(1, Math.round(len / 0.27)), step = len / c; S.of(of); walk(way, step, (p, dir) => { const m = facing(p, dir, [0, 1, 0]); const z = k * 1.05; S.inst('cap', [m[0] * step / 0.27, m[1] * step / 0.27, m[2] * step / 0.27, m[3] * z, m[4] * z, m[5] * z, m[6] * z, m[7] * z, m[8] * z, p[0] + m[3] * (y - 0.01), p[1] + m[4] * (y - 0.01), p[2] + m[5] * (y - 0.01)]); }); }
    for (const [on, i, s] of [[end0, 0, -1], [end1, F.length - 1, 1]]) if (on) plaque(S, F[i], s, y, k, of);
  } else if (style === 'boards') { const t = 0.022, z = 0.16 * k + 0.02, y0 = 0.075 * k + 0.02, fall = 0.42 * z; S.of(wood); for (const q of [-1, 1]) S.sweep([[y0 - t, 0], [y0, 0], [y0 - fall, q * z], [y0 - fall - t, q * z]], F); S.of(shade(wood, 0.94)); S.sweep(box(y0 - 0.02, y0 + 0.05 * k, 0.045 * k), F); }
  else { S.of(of); const r = 0.12 * k, n = L ? 3 : 6, P = []; for (let i = 0; i <= n; i++) { const t = Math.PI * i / n; P.push([Math.sin(t) * r * 0.7 - 0.005, -Math.cos(t) * r]); } P.push([-0.03, r * 0.9], [-0.03, -r * 0.9]); const prof = P.map(([y, z]) => [y, -z]); S.sweep(prof.reverse(), F, {}); if (!L) { S.of(shade(of, 0.92)); const len = way.reduce((s, p, i) => s + (i ? Math.hypot(p[0] - way[i - 1][0], p[1] - way[i - 1][1], p[2] - way[i - 1][2]) : 0), 0), c = Math.max(1, Math.round(len / 0.33)); walk(way, len / c, (p, dir, i) => { if (!i) return; const m = facing(p, dir, [0, 1, 0]); S.in(m, () => S.sweep(prof.map(([y, z]) => [y * 1.12 + 0.002, z * 1.06]), [at(-0.012, 0, 0), at(0.012, 0, 0)])); }); } }
}
// along a way in steps of a given length: fn(place, direction, which)
export function walk(way, step, fn) { let left = 0, i = 0, n = 0; for (let k = 1; k < way.length; k++) { const a = way[k - 1], b = way[k], l = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]); if (l < 1e-6) continue; const D = [(b[0] - a[0]) / l, (b[1] - a[1]) / l, (b[2] - a[2]) / l]; for (; left < l - step * 0.5 || (k === way.length - 1 && left < l - step * 0.3); left += step) { fn([a[0] + D[0] * left, a[1] + D[1] * left, a[2] + D[2] * left], D, n++); if (n > 600) return; } left -= l; } }
// the end of a ridge: a shouldered plaque with a curl at either side and a boss: a drawing of our own, no face
function plaque(S, F, s, y, k, of) {
  S.of(shade(of, 1.05)); const M = facing([F[9], F[10], F[11]], s > 0 ? [F[6] * -1, F[7] * -1, F[8] * -1] : [F[6], F[7], F[8]], [0, 1, 0]), h = (y + 0.17) * (0.7 + 0.3 * k), wd = 0.2 * k + 0.03;
  S.in(mul(M, at(0, -0.05, 0.0)), () => { const q = [[-wd * 1.1, 0], [wd * 1.1, 0], [wd * 1.32, h * 0.2], [wd * 1.18, h * 0.38], [wd * 0.9, h * 0.44], [wd * 0.8, h * 0.72], [wd * 0.42, h * 0.95], [0, h * 1.12], [-wd * 0.42, h * 0.95], [-wd * 0.8, h * 0.72], [-wd * 0.9, h * 0.44], [-wd * 1.18, h * 0.38], [-wd * 1.32, h * 0.2]]; S.board(q, -0.02, 0.05, 0.012); if (S.level) return; S.rod([0, h * 0.52, 0.04], [0, h * 0.52, 0.085], wd * 0.36, wd * 0.3, 14, 2); S.rod([0, h * 0.52, 0.08], [0, h * 0.52, 0.1], wd * 0.14, wd * 0.1, 10, 2); for (const e of [-1, 1]) S.rod([e * wd * 1.02, h * 0.21, 0.04], [e * wd * 1.02, h * 0.21, 0.072], wd * 0.2, wd * 0.15, 10, 2); });
}

// ------------------------------------------------------------------------------------------------ thatch
// Reeds laid half a metre thick, their ends cut straight at the eave and combed down the slope. It is one soft body: its hips are round, its
// eave a cut face as deep as the thatch. On a hipped gable the upper half runs on to a gable of its own; along the ridge lies a roll of bark
// bound down by bamboo, ridden by pairs of crossed timbers.
function thatch(S, R, a) {
  const { w, d, over } = R, L = S.level, T = a.thick ?? 0.5, slope = Math.tan(a.pitch * RAD), cosA = Math.cos(a.pitch * RAD), up = T / cosA, hipg = R.form === 'hipgable', gable = R.form === 'gable', X = w / 2 + over, Z = d / 2 + over, cx = w / 2, cz = d / 2, gi = hipg ? R.gi : 0;
  const base = -over * slope + 0.12, soft = 0.03 * T;      // the underside meets the plate; what the reeds do beyond it is one curve
  // the outline of the thatch cut across: [in from the outermost edge, height], from the underside out round the eave and up
  const sec = [[over + 0.3, base + (over + 0.3) * slope], [0.34, base + 0.34 * slope], [0.13, base + 0.1 * slope], [0.03, base + 0.02], [0.0, base + 0.16 * T / 0.5], [0.0, base + 0.52 * up], [0.05, base + 0.8 * up], [0.17, base + 0.17 * slope + up * 0.95], [0.42, base + 0.42 * slope + up]], endV = hipg ? gi + 0.45 : Z; const nU = L > 1 ? 1 : L ? 3 : 7;
  for (let i = 1; i <= nU; i++) { const v = 0.42 + (endV - 0.42) * i / nU, t = (v - 0.42) / Math.max(0.1, Z - 0.42); sec.push([v, base + v * slope + up + soft * 4 * t * (1 - t)]); }
  const use = L > 1 ? sec.filter((_, i) => [0, 3, 5, 7].includes(i) || i === sec.length - 1) : L ? sec.filter((_, i) => i !== 1 && i !== 4) : sec, R0 = 0.75;
  const m = L > 1 ? 1 : L ? 3 : 7, e = L > 1 ? 1 : L ? 2 : 10, wob = (x, y, z) => (L ? 0 : (Math.sin(x * 3.1 + z * 1.7) * 0.5 + Math.sin(x * 7.3 - z * 5.1 + y * 3) * 0.3 + Math.sin(z * 11.0 + y * 7) * 0.2) * 0.022);
  if (!gable) {
    // round the roof: four straight sides and four round corners, the same count at every height
    const ring = (v) => { const hx = X - v, hz = Math.max(0.02, Z - v), r = Math.max(0.01, Math.min(R0, hz * 0.8, hx * 0.8)), q = []; const side = (x0, z0, x1, z1) => { for (let i = 0; i < e; i++) q.push([x0 + (x1 - x0) * i / e, z0 + (z1 - z0) * i / e]); }, turn = (x, z, a0) => { for (let i = 0; i < m; i++) { const t = a0 + Math.PI / 2 * i / m; q.push([x + Math.cos(t) * r, z - Math.sin(t) * r]); } };
      side(-hx + r, hz, hx - r, hz); turn(hx - r, hz - r, -Math.PI / 2); side(hx, hz - r, hx, -hz + r); turn(hx - r, -hz + r, 0); side(hx - r, -hz, -hx + r, -hz); turn(-hx + r, -hz + r, Math.PI / 2); side(-hx, -hz + r, -hx, hz - r); turn(-hx + r, hz - r, Math.PI); q.push(q[0].slice()); return q; };
    const G = use.map(([v, y]) => ring(v).map(([x, z]) => { const k = wob(x, y, z); return [cx + x + k * 0.6, y + k, cz + z + k * 0.6]; })); S.of(a.of); S.net(G[0].length - 1, G.length - 1, (i, j) => G[j][i], { round: true, grain: 'v', shade: (i, j) => (use[j][1] < base + 0.75 * up && use[j][0] < 0.3 ? 0.78 : 1) });
  }
  // the part with gables: a body drawn along the ridge, thick at its ends, a little proud of what lies beneath it
  if (hipg || gable) {
    const x1 = gable ? w / 2 + a.verge : X - gi - 0.04, from = gable ? 0 : gi - 0.12, lift = gable ? 0 : 0.03, pts = [], nn = L > 1 ? 1 : L ? 3 : 7, inner = [];
    if (gable) for (const [v, y] of use.filter((q) => q[0] <= 0.43)) pts.push([v, y]); for (let i = 0; i <= nn; i++) { const v = Math.max(gable ? 0.5 : from, from + (Z - from) * i / nn), t = (v - 0.42) / Math.max(0.1, Z - 0.42); pts.push([v, base + v * slope + up + lift + soft * 4 * t * (1 - t)]); }
    const half = pts.map(([v, y]) => [Z - v, y]), top = half[half.length - 1]; half[half.length - 1] = [0.0, top[1] - 0.02]; const outer = [...half.map(([z, y]) => [z, y]), ...half.slice(0, -1).reverse().map(([z, y]) => [-z, y])];
    const xs = L > 1 ? [-x1, x1] : [-x1, -x1 + 0.05, -x1 + 0.14, ...Array.from({ length: L ? 2 : 9 }, (_, i, l) => -x1 + 0.14 + (2 * x1 - 0.28) * (i + 1) / ((L ? 2 : 9) + 1)), x1 - 0.14, x1 - 0.05, x1], drop = (x) => { const q = x1 - Math.abs(x); return q < 0.001 ? 0.1 : q < 0.06 ? 0.035 : 0; };
    S.of(a.of); S.net(outer.length - 1, xs.length - 1, (i, j) => { const [z, y] = outer[outer.length - 1 - i], k = wob(xs[j], y, z), dn = drop(xs[j]); return [cx + xs[j], y + k - dn, cz + z * (1 - dn * 0.2) + k * 0.5]; }, { grain: 'u', shade: (i) => (gable && (i < 5 || i > outer.length - 6) ? 0.8 : 1) });
    // its cut ends, as deep as the reeds, and the shaded underside behind them
    const under = outer.map(([z, y]) => [z * (1 - 0.0), y - up * 0.86]), low = gable ? base : base + from * slope + up * 0.2;
    for (const s of [-1, 1]) { const x = cx + s * x1; S.of(a.of); S.net(outer.length - 1, 1, (i, j) => { const k = s < 0 ? outer.length - 1 - i : i, [z, y] = j ? outer[k] : under[k]; return [j ? x : x - s * 0.05, j ? y - 0.1 : Math.max(y, low - 0.2), cz + z * (j ? 0.98 : 0.93)]; }, { grain: 'v', shade: (i, j) => (j ? 0.86 : 0.62) });
      // the small wall under it, of boards with a slatted vent for the smoke
      const wx = gable ? (s > 0 ? w : 0) : x - s * 0.5, M = s > 0 ? [0, 0, -1, 0, 1, 0, 1, 0, 0, wx, 0, cz] : [0, 0, 1, 0, 1, 0, -1, 0, 0, wx, 0, cz], y0 = gable ? 0 : base + (gi + 0.3) * slope + up * 0.75, ridgeY = base + Z * slope + up * 0.2, hw = (y) => Math.max(0, (ridgeY - y) / slope), b0 = Math.min(d / 2, hw(y0));
      if (a.gable !== 'none' && b0 > 0.1) S.in(M, () => { S.of(a.gable === 'stone' && !L ? a.mortar : a.wall, a.gable === 'stone' && L === 1 ? 1 : 0); S.board(gable && hw(y0) > d / 2 ? [[-d / 2, 0], [d / 2, 0], [d / 2, ridgeY - d / 2 * slope], [0, ridgeY], [-d / 2, ridgeY - d / 2 * slope]] : [[-b0, y0], [b0, y0], [0, ridgeY]], -0.08, -0.02, 0, { open: L > 0, grain: 'x' }); if (a.gable === 'stone') { if (!L) { const e = gable && hw(y0) > d / 2 ? d / 2 : b0; stonesIn(S, (u) => ridgeY - Math.max(Math.abs(u), 0) * slope, -e, e, gable && hw(y0) > d / 2 ? 0 : y0, ridgeY, a.wall, -0.02); } return; } if (L > 1) return; S.of(a.wood); const yb = y0 + (ridgeY - y0) * 0.3, u = hw(yb) * 0.86; S.box(-u, yb - 0.06, -0.03, u, yb + 0.06, 0.05, 0.008, 0); if (!L) for (let z = -u * 0.6; z <= u * 0.6 + 1e-6; z += 0.075) S.box(z - 0.016, yb + 0.05, -0.02, z + 0.016, Math.min(yb + 0.75, ridgeY - Math.abs(z) * slope - 0.03), 0.02, 0.003, 1); }); }
  }
  // the inner side, as one sees it from the room and from under the eave: reeds on poles, from the wall plate to the ridge
  if (L < 2) {
    const g1 = hipg ? gi + 0.3 : Z, yAt = (v) => base + v * slope - 0.015, hx = (v) => (gable ? w / 2 + a.verge - 0.06 : Math.max(0.02, X - Math.min(v, g1))), v0 = gable ? 0.34 : over + 0.28, vs = [...new Set([v0, (v0 + Math.min(g1, Z)) / 2, Math.min(g1, Z), Z])].sort((q, r) => q - r), rows = vs.length - 1, reed = shade(a.of, 0.62);
    S.of(reed); for (const s of [1, -1]) S.net(L ? 1 : 4, rows, (i, j) => { const v = vs[j], u = 1 - 2 * i / (L ? 1 : 4); return [cx + s * u * hx(v), yAt(v), cz + s * (Z - v)]; }, { grain: 'v' });
    if (!gable) for (const s of [1, -1]) S.net(1, hipg ? 1 : rows, (i, j) => { const v = hipg ? (j ? g1 : v0) : vs[j], q = Math.max(0.02, Z - v); return [cx + s * (X - v), yAt(v), cz + s * (i ? q : -q)]; }, { grain: 'v' });
    if (hipg) for (const s of [1, -1]) { const x = cx + s * (X - g1), q = Z - g1, y0 = yAt(g1), y1 = yAt(Z) + 0.04, i = S.v(x, y0, cz - s * q, -s, 0, 0, 0, 0); S.v(x, y0, cz + s * q, -s, 0, 0, 2 * q, 0); S.v(x, y1, cz, -s, 0, 0, q, y1 - y0); S.t(i, i + 1, i + 2); }      // (the inner side of the small gables)
    // the timbers on top of the walls, that the reeds lie on
    S.of(a.wood); S.box(0, -0.02, d - 0.17, w, 0.15, d - 0.01, 0.008, 0); S.box(0, -0.02, 0.01, w, 0.15, 0.17, 0.008, 0); if (!gable) { S.box(0.01, -0.02, 0.17, 0.17, 0.148, d - 0.17, 0.008, 2); S.box(w - 0.17, -0.02, 0.17, w - 0.01, 0.148, d - 0.17, 0.008, 2); }
    if (!L) { const m2 = Math.max(2, Math.round(w / 0.9)), pole = finish('bamboo #8a7a4e'); for (let i = 0; i <= m2; i++) { const x = 0.12 + (w - 0.24) * i / m2, far = Math.abs(x - cx), v = gable || far < hx(Z) ? Z : X - far; S.of(pole); if (v > over + 0.4) for (const s of [1, -1]) S.rod([x, yAt(over) - 0.05, cz + s * d / 2], [x, yAt(v) - 0.05, cz + s * Math.max(0.02, Z - v)], 0.045, 0.038, 7, 0); } for (const t of [0.35, 0.7]) { const v = over + (Z - over) * t, q = gable ? w / 2 : Math.max(0.1, hx(v)); S.of(pole); for (const s of [1, -1]) S.rod([cx - q, yAt(v) - 0.12, cz + s * (Z - v)], [cx + q, yAt(v) - 0.12, cz + s * (Z - v)], 0.036, 0.036, 7, 0); } }
  }
  // the ridge
  const long = gable ? w / 2 + a.verge : hipg ? X - gi - 0.02 : Math.max(0.35, X - Z), top = base + Z * slope + up + 0.02; S.of(shade(a.ridge || a.of, 0.82)); const r = 0.27, n = L > 1 ? 3 : L ? 5 : 10;
  S.net(n, L ? 1 : 9, (i, j) => { const t = Math.PI * 1.16 * i / n - 0.08 * Math.PI, x = -long + 2 * long * j / (L ? 1 : 9), k = L ? 0 : Math.sin(j * 5.1) * 0.012; return [cx + x, top - 0.2 + Math.sin(t) * (r + k) * 0.92, cz - Math.cos(t) * r * 1.35]; }, { grain: 'v' });
  for (const s of [-1, 1]) { S.piece(cx + s * long, top, cz); const c = S.v(cx + s * long, top - 0.12, cz, s, 0, 0, 0, 0, 0.7), ids = Array.from({ length: n + 1 }, (_, i) => { const t = Math.PI * 1.16 * i / n - 0.08 * Math.PI; return S.v(cx + s * long, top - 0.2 + Math.sin(t) * r * 0.92, cz - Math.cos(t) * r * 1.35, s, 0, 0, 0, Math.cos(t) * r, 0.8); }); for (let i = 0; i < n; i++) if (s > 0) S.t(c, ids[i], ids[i + 1]); else S.t(c, ids[i + 1], ids[i]); }
  if (L > 1) return; const bam = finish('bamboo #8f8154'), wood = shade(a.wood, 0.9); for (const [z, y] of [[-0.3, -0.13], [0.3, -0.13], [0, 0.07]]) { S.of(bam); S.rod([cx - long - 0.12, top + y, cz + z], [cx + long + 0.12, top + y, cz + z], 0.04, 0.036, 8, 3); }
  const pairs = Math.max(3, Math.round(long * 2 / 1.05)); for (let i = 0; i < pairs; i++) { const x = cx - long + 0.25 + (2 * long - 0.5) * i / (pairs - 1); S.of(wood); for (const s of [-1, 1]) S.bar([x + s * 0.035, top - 0.42, cz + s * 0.68], [x + s * 0.035, top + 0.42, cz - s * 0.2], 0.065, 0.09, [1, 0, 0], 0.008); if (!L) { S.of(finish('straw #8a7748')); S.rod([x - 0.09, top + 0.17, cz], [x + 0.09, top + 0.17, cz], 0.075, 0.075, 8, 0); } }
}

// what a roof is to bump into: its body as one hull, from its eave up (nobody walks up there, but a finger finds it and a camera stops at it)
export function roofHull(w, d, a) {
  const R = planRoof(w, d, a), low = R.y0 - 0.02, T = a.cover === 'thatch' ? (a.thick ?? 0.5) : 0.05, P = []; if (R.form === 'skirt') return R.slopes.map((s) => { const q = [], lo = low, r = s.run; for (const [p, v, up] of [[0, 0, 0], [s.len, 0, 0], [0, 0, 0.08], [s.len, 0, 0.08], [s.lo(r), r, 0], [s.hi(r), r, 0], [s.lo(r), r, 0.08], [s.hi(r), r, 0.08]]) q.push(...s.at(p, v, up)); return q; });
  for (const s of R.slopes.slice(0, 2)) for (const [p, v] of [[0, 0], [s.len, 0], [s.lo(s.run), s.run], [s.hi(s.run), s.run]]) { const q = s.at(p, v); P.push(q[0], q[1] + T, q[2]); if (!v) P.push(q[0], q[1], q[2]); } return [P];
}

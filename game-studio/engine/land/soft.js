// Ground that gives way: snow, sand, clay, mud. A small map of how far it lies above or below where it was, that goes with whoever is looked at. A foot, a wheel or a crate presses it down; what is pressed
// away rises as a rim beside it; sand slides back to the slope it can hold, clay keeps the mark, falling snow fills it again. Pure numbers: no drawing (render/softly.js draws it), no page.
//
//   const S = createSoft({ n: 1024, span: 28 });      S.be('snow', 0.16)      what it is, and how deep it lies loose (metres)      S.be(null) puts it away
//   S.print(x, z, yaw, long, wide, load)             a foot set down: a heel and a ball      load 0..1: how much of the depth it goes down
//   S.roll(x0, z0, x1, z1, wide, load)               a wheel that has gone from one place to the other      S.lay(x, z, yaw, w, d, load)      something flat that lies there
//   S.tick(dt, x, z, fall)                           once a frame: the eye is at x, z; fall 0..1: how hard it snows
//   S.at(x, z) -> metres above (+) or below (-) the level it had      S.high(i, j), S.pack(i, j)      the same by whole cells of the land
//   S.rows      [from, to]: between which rows of the land something has changed since whoever draws it set it back to null
//
// A point of the land lies always at the same place of the map (it wraps round), so nothing slides as one walks on; what leaves on one side is forgotten.
const PATCH = 16, clamp = (v, a, b) => (v < a ? a : v > b ? b : v), ease = (t) => t * t * (3 - 2 * t);
// rim: how much of what is pressed away rises beside it (the rest is packed); hold: the steepest it stands, as a slope; slides: how fast it goes there, a share a tick; heals: seconds until it is level by itself (0: never); firm: how much of its depth a full load takes
export const KINDS = {
  snow: { deep: 0.16, rim: 0.14, hold: 2.4, slides: 0.12, heals: 0, firm: 0.9 }, sand: { deep: 0.06, rim: 0.6, hold: 0.62, slides: 0.3, heals: 150, firm: 0.85 },
  clay: { deep: 0.045, rim: 0.4, hold: 5, slides: 0, heals: 0, firm: 0.9 }, mud: { deep: 0.08, rim: 0.45, hold: 0.95, slides: 0.05, heals: 60, firm: 0.95 },
};
export function createSoft(o = {}) {
  const n = o.n || 1024, span = o.span || 28, c = span / n, m = n / PATCH, H = new Float32Array(n * n), K = new Float32Array(n * n), live = new Uint8Array(m * m), loose = new Float32Array(m * m), S = { n, span, cell: c, kind: null, deep: 0, rows: null, lively: 0, x: 0, z: 0 }; let i0 = -n / 2, j0 = -n / 2, Q = null, slow = 0;
  const wrap = (v) => ((v % n) + n) % n, all = () => { S.rows = [-1e9, 1e9]; }, mark = (a, b = a) => { const r = S.rows; if (!r) S.rows = [a, b]; else { if (a < r[0]) r[0] = a; if (b > r[1]) r[1] = b; } }, row = (jj) => { const q = wrap(j0); return j0 + (jj >= q ? jj - q : jj + n - q); }, touch = (i, j, t = 1.2) => { const p = (j / PATCH | 0) * m + (i / PATCH | 0); live[p] = 1; if (Q.slides) loose[p] = Math.max(loose[p], t); };
  S.clear = () => { H.fill(0); K.fill(0); live.fill(0); loose.fill(0); all(); S.lively = 0; };
  S.be = (kind, deep = 0) => { const q = KINDS[kind] || null, d = q ? clamp(deep || q.deep, 0.005, 0.6) : 0; if (q === Q && Math.abs(d - S.deep) < 1e-4) return S; Q = q; S.kind = q ? kind : null; S.deep = d; S.clear(); return S; };
  // press a shape in. far(ox, oz) -> metres from its edge, less than nothing within; R: how far from (x, z) it can reach
  const press = (x, z, R, load, far, brim = 0.09) => {
    if (!Q || load <= 0.02) return; const reach = R + brim, a0 = Math.max(i0, Math.floor((x - reach) / c)), a1 = Math.min(i0 + n - 1, Math.ceil((x + reach) / c)), b0 = Math.max(j0, Math.floor((z - reach) / c)), b1 = Math.min(j0 + n - 1, Math.ceil((z + reach) / c)); if (a0 > a1 || b0 > b1) return; const down = -S.deep * Q.firm * Math.min(1, load), soft = Math.max(c * 1.1, 0.024); let gone = 0, room = 0;
    for (let j = b0; j <= b1; j++) for (let i = a0; i <= a1; i++) { const d = far((i + 0.5) * c - x, (j + 0.5) * c - z); if (d < 0) { const ii = wrap(i), jj = wrap(j), k = jj * n + ii, want = down * ease(Math.min(1, -d / soft)); if (want < H[k] - 1e-5) { gone += H[k] - want; H[k] = want; K[k] = Math.max(K[k], Math.min(1, load) * Math.min(1, -d / soft)); touch(ii, jj); mark(j); } } else if (d < brim) room += (1 - d / brim) ** 2; }
    if (gone < 1e-4 || !room) return; const up = Math.min(S.deep * 0.16, gone * Q.rim / room); for (let j = b0; j <= b1; j++) for (let i = a0; i <= a1; i++) { const d = far((i + 0.5) * c - x, (j + 0.5) * c - z); if (d < 0 || d >= brim) continue; const ii = wrap(i), jj = wrap(j), k = jj * n + ii, w = (1 - d / brim) ** 2; if (K[k] > 0.4) continue; H[k] = Math.min(S.deep * 0.6, H[k] + up * w); touch(ii, jj); mark(j); }
  };
  S.print = (x, z, yaw, long = 0.3, wide = 0.125, load = 1) => { const s = Math.sin(yaw), q = Math.cos(yaw), r = wide / 2, a = long / 2 - r * 0.92, b = -long / 2 + r; press(x, z, long / 2 + 0.01, load, (ox, oz) => { const v = ox * s + oz * q, u = ox * q - oz * s, ball = Math.hypot(u, v - a) - r, heel = Math.hypot(u, v - b) - r * 0.82, t = clamp((v - b) / (a - b), 0, 1), arch = Math.abs(u) - r * (0.5 + 0.35 * Math.abs(t - 0.45) * 2), mid = v > b && v < a ? arch : 1; return Math.min(ball, heel, mid); }, Math.min(0.09, 0.05 + S.deep * 0.3)); };
  S.roll = (x0, z0, x1, z1, wide = 0.22, load = 1) => { const dx = x1 - x0, dz = z1 - z0, l = Math.hypot(dx, dz), ux = l > 1e-4 ? dx / l : 0, uz = l > 1e-4 ? dz / l : 1, r = wide / 2, mx = (x0 + x1) / 2, mz = (z0 + z1) / 2, half = l / 2 + 0.05; if (l > 4) return; press(mx, mz, half + r, load, (ox, oz) => (Math.abs(ox * ux + oz * uz) > half ? 9 : Math.abs(ox * uz - oz * ux) - r), 0.12); };      // (it has no ends: a rim is thrown up beside it, not before it)
  S.lay = (x, z, yaw, w, d, load = 1) => { const s = Math.sin(yaw), q = Math.cos(yaw); press(x, z, Math.hypot(w, d) / 2, load, (ox, oz) => Math.max(Math.abs(ox * q - oz * s) - w / 2, Math.abs(ox * s + oz * q) - d / 2), 0.1); };
  const wipe = (i, j) => { const k = wrap(j) * n + wrap(i); if (H[k] || K[k]) H[k] = K[k] = 0; };
  S.tick = (dt, x = S.x, z = S.z, fall = 0) => {
    if (!Q) return; S.x = x; S.z = z; const i1 = Math.floor(x / c) - n / 2, j1 = Math.floor(z / c) - n / 2;
    if (i1 !== i0 || j1 !== j0) { if (Math.abs(i1 - i0) >= n || Math.abs(j1 - j0) >= n) S.clear(); else { for (let i = Math.min(i0, i1); i < Math.max(i0, i1); i++) { const gone = i1 > i0 ? i : i + n; for (let j = j0; j < j0 + n; j++) wipe(gone, j); } for (let j = Math.min(j0, j1); j < Math.max(j0, j1); j++) { const gone = j1 > j0 ? j : j + n; for (let i = i1; i < i1 + n; i++) wipe(i, gone); } } i0 = i1; j0 = j1; }
    if (dt <= 0) return; const lim = Q.hold * c; let n1 = 0;
    // sliding: what is steeper than it can stand goes down to its neighbour. Only where something was pressed a moment ago
    for (let p = 0; p < m * m; p++) { if (!live[p]) continue; n1++; if (loose[p] <= 0) continue; loose[p] -= dt; const ox = p % m * PATCH, oz = (p / m | 0) * PATCH; mark(row(oz), row(oz)); mark(row(oz + PATCH - 1) + 1); for (let j = oz; j < oz + PATCH; j++) for (let i = ox; i < ox + PATCH; i++) { const k = j * n + i, r = j * n + (i + 1) % n, d = ((j + 1) % n) * n + i; for (const q of [r, d]) { const e = H[k] - H[q]; if (e > lim) { const g = (e - lim) * Q.slides; H[k] -= g; H[q] += g; } else if (e < -lim) { const g = (-e - lim) * Q.slides; H[k] += g; H[q] -= g; } } } }
    // growing level again, now and then: by itself, or as snow falls into it
    slow += dt; if (slow > 0.4) { const by = Q.heals ? Math.exp(-slow / Q.heals) : 1, snow = S.kind === 'snow' && fall > 0 ? fall * 0.0022 * slow : 0; slow = 0; if (by < 1 || snow) for (let p = 0; p < m * m; p++) { if (!live[p]) continue; const ox = p % m * PATCH, oz = (p / m | 0) * PATCH; let any = 0; for (let j = oz; j < oz + PATCH; j++) for (let k = j * n + ox, e = k + PATCH; k < e; k++) { if (!H[k] && !K[k]) continue; let h = H[k] * by; h = h < 0 ? Math.min(0, h + snow) : Math.max(0, h - snow * 0.5); if (Math.abs(h) < 4e-4) h = 0; H[k] = h; K[k] = h === 0 ? 0 : Math.min(K[k], -h / S.deep * 1.5 + 0.02 > 0 ? 1 : 0) * (snow ? 0.97 : by); if (K[k] < 0.01) K[k] = 0; any |= h !== 0 || K[k] !== 0; } mark(row(oz)); mark(row(oz + PATCH - 1)); if (!any) live[p] = 0; } }
    S.lively = n1;
  };
  S.at = (x, z) => { const i = Math.floor(x / c), j = Math.floor(z / c); return !Q || i < i0 || j < j0 || i >= i0 + n || j >= j0 + n ? 0 : H[wrap(j) * n + wrap(i)]; };
  S.high = (i, j) => (Q && i >= i0 && j >= j0 && i < i0 + n && j < j0 + n ? H[wrap(j) * n + wrap(i)] : 0); S.pack = (i, j) => (Q && i >= i0 && j >= j0 && i < i0 + n && j < j0 + n ? K[wrap(j) * n + wrap(i)] : 0);
  S.packed = (x, z) => { const i = Math.floor(x / c), j = Math.floor(z / c); return !Q || i < i0 || j < j0 || i >= i0 + n || j >= j0 + n ? 0 : K[wrap(j) * n + wrap(i)]; };
  S.clear(); return S;
}

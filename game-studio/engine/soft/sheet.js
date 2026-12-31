// What is soft, before anybody moves it or draws it: a sheet of cloth as rows and columns of points, a ball as a net of triangles, and the
// wind that blows on both. Nothing here knows of a physics or of a renderer: jolt/soft.js moves these points, render/soft.js draws them.
//
// A sheet hangs in its own x-y plane, looking along +z, its lower edge at y = 0, `size` [wide, tall] metres. It is held along an edge (PINS).
// `slits` cuts it from below into strips that hang from one band, as the short curtain over a shop's door is cut.
import { clamp } from '../math.js';

export const PINS = ['top', 'top corners', 'side', 'top and bottom', 'nothing'];
export const CLOTHS = {      // kilograms a square metre; how readily it bends (more: it falls in finer folds); how much air it stops
  silk: { weight: 0.09, bend: 6e-4, air: 1.25 }, cotton: { weight: 0.22, bend: 2e-4, air: 1 }, canvas: { weight: 0.5, bend: 4e-5, air: 0.9 },
};

// -> { cols, rows, count, rest (three numbers a point), held (0 or 1 a point), faces, strips: [{ from, to }], at(row, col, strip) -> the number of a point, cut }
// Points along a cut are there twice below the band, once for each strip, so that the strips part.
// gather: how much more cloth there is than the edge it hangs from is long (1: it hangs flat; 1.6: a curtain in folds)
export function sheetOf(o = {}) {
  const [w, h] = o.size || [2, 1.4], cell = clamp(Math.sqrt(w * h * (o.gather > 1.05 ? 0.7 : 1) / 300), 0.075, 0.4), slits = Math.max(0, Math.min(12, o.slits | 0)), n = slits + 1, per = Math.max(2, Math.round(clamp(w / cell, 5, 30) / n)), cols = per * n, rows = Math.round(clamp(h / cell, 5, 26)), cut = slits ? Math.max(1, Math.round(rows * 0.2)) : rows + 1;
  // (gathered: the cloth goes in waves, deep enough that its length along them is `gather` times the rail's)
  const gather = clamp(o.gather ?? 1, 1, 2), waves = Math.max(2, Math.round(cols / 4)), fold = w / waves * Math.sqrt(gather - 1) * 0.42;
  const own = new Int32Array((rows + 1) * n * (per + 1)).fill(-1), rest = [], at = (r, c, s) => own[(r * n + s) * (per + 1) + c - s * per];
  for (let r = 0; r <= rows; r++) for (let s = 0; s < n; s++) for (let k = 0; k <= per; k++) {
    const i = (r * n + s) * (per + 1) + k; if (k === 0 && s > 0 && r <= cut) { own[i] = own[(r * n + s - 1) * (per + 1) + per]; continue; }      // (the band is one piece)
    const c = s * per + k, u = c / cols; own[i] = rest.length / 3; rest.push((u - 0.5) * w, h * (1 - r / rows), gather > 1 ? fold * Math.sin(u * Math.PI * 2 * waves) : (o.folds ?? 0.02) * Math.sin(u * Math.PI * 2 * Math.max(1, Math.round(w / 0.42)) + r * 0.21) * Math.min(1, r / 3));      // (no cloth hangs quite flat)
  }
  const count = rest.length / 3, held = new Uint8Array(count), hold = (r, c, s) => { held[at(r, c, s)] = 1; }, pin = PINS.includes(o.pin) ? o.pin : 'top', faces = [];
  for (let s = 0; s < n; s++) for (let k = 0; k <= per; k++) { const c = s * per + k; if (pin === 'top' || pin === 'top and bottom') hold(0, c, s); if (pin === 'top and bottom') hold(rows, c, s); }
  if (pin === 'top corners') { hold(0, 0, 0); hold(0, cols, n - 1); if (w > 1.6) for (let k = 1; k < Math.round(w / 1.1); k++) { const c = Math.round(k / Math.round(w / 1.1) * cols), s = Math.min(n - 1, Math.floor(c / per)); hold(0, c, s); } } if (pin === 'side') for (let r = 0; r <= rows; r++) hold(r, 0, 0);
  for (let r = 0; r < rows; r++) for (let s = 0; s < n; s++) for (let k = 0; k < per; k++) { const c = s * per + k, a = at(r, c, s), b = at(r + 1, c, s), d = at(r + 1, c + 1, s), e = at(r, c + 1, s); if ((r + c) & 1) faces.push(a, b, d, a, d, e); else faces.push(a, b, e, b, d, e); }
  return { kind: 'sheet', size: [w, h], cols, rows, per, n, cut, count, rest: Float32Array.from(rest), held, faces: Uint32Array.from(faces), at, cloth: CLOTHS[o.cloth] ? o.cloth : 'cotton' };
}

// a round net: an icosahedron, each face cut into four `fine` times over
export function netOf(radius, fine = 2) {
  const t = (1 + Math.sqrt(5)) / 2, l = Math.hypot(1, t), V = [[-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0], [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t], [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]].map((p) => p.map((v) => v / l));
  let F = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]];
  for (let i = 0; i < fine; i++) { const mid = new Map(), between = (a, b) => { const k = a < b ? a * 65536 + b : b * 65536 + a; let m = mid.get(k); if (m == null) { const p = V[a].map((v, j) => v + V[b][j]), q = Math.hypot(...p); m = V.length; V.push(p.map((v) => v / q)); mid.set(k, m); } return m; }; F = F.flatMap(([a, b, c]) => { const x = between(a, b), y = between(b, c), z = between(c, a); return [[a, x, z], [b, y, x], [c, z, y], [x, y, z]]; }); }
  return { kind: 'net', radius, count: V.length, rest: Float32Array.from(V.flat(), (v) => v * radius), held: new Uint8Array(V.length), faces: Uint32Array.from(F.flat()) };
}

// The wind at a place and a time, in metres a second: it blows one way (the engine's own: engine.js E.wind), in slow gusts that travel with it
// and a quicker flutter. force: 1 is a fresh breeze.
export const WAY = [0.84, 0.54];
export function windAt(t, x, z, force = 1, way = WAY, out = [0, 0, 0]) {
  const along = x * way[0] + z * way[1], gust = 0.62 + 0.30 * Math.sin(t * 0.83 - along * 0.23) + 0.22 * Math.sin(t * 2.1 - along * 0.61 + 1.3), side = 0.24 * Math.sin(t * 1.37 + along * 0.4), U = 3.3 * force * Math.max(0, gust);
  out[0] = U * (way[0] - way[1] * side); out[1] = U * 0.10 * Math.sin(t * 3.1 - along * 0.9); out[2] = U * (way[1] + way[0] * side); return out;
}

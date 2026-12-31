// The flowers and small plants among the grass: their shapes, built once from a few triangles each, and where they stand. Plain numbers; meadow.js draws them.
//
//   const F = shapes();      // { corners, kinds, data } three rows of a picture for each kind (FLOWER_IDS): place and height share; colour, and half a stem's breadth; the way it faces and how much light comes through
//   const S = createFlorist({ field, lie, table, seed });
//   S.square(tx, tz) -> Float32Array, EACH numbers a plant: x, y, z, size, yaw, kind, shade of its own, the chance it was drawn with (0..1: thinned by leaving out the high ones)
import { TILE, cell, mix, part, half, lump, even } from './numbers.js';
import { FLOWER_IDS, KIND_ROWS, WIDE, lin } from './mixtures.js';
import { MARGIN } from './field.js';

export const CORNERS = 168, EACH = 8, TALL = { daisy: 0.09, oxeye: 0.58, dandelion: 0.16, buttercup: 0.42, clover: 0.13, sorrel: 0.66, thistle: 0.85, cornflower: 0.56, poppy: 0.52, mace: 1.9, gentian: 0.075 };      // (metres, grown out in the grass they like best)
// how each keeps up with the grass round it: [the height of grass it is at home in, how small and how large it may be of its own size]
const FITS = { daisy: [0.08, 0.7, 1.8], oxeye: [0.5, 0.35, 1.25], dandelion: [0.18, 0.6, 1.6], buttercup: [0.4, 0.4, 1.3], clover: [0.16, 0.45, 1.7], sorrel: [0.5, 0.4, 1.3], thistle: [0.3, 0.6, 1.2], cornflower: [0.6, 0.6, 1.35], poppy: [0.6, 0.6, 1.4], mace: [1.4, 0.55, 1.2], gentian: [0.14, 0.7, 1.4] };

const norm = (v) => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; }, sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], TAU = Math.PI * 2;
const GREEN = [0.36, 0.50, 0.22], LEAF = [0.30, 0.46, 0.19], WHITE = [0.95, 0.95, 0.92], YOLK = [0.95, 0.76, 0.12];

// a maker of triangles: tri(a, b, c, colour of each or of all, how much light comes through, which way it faces, and for a stem half its breadth, to this side or that); every kind is made with the first of its triangles saying the most, for a phone draws only those
function maker() {
  const t = []; const M = { t };
  M.tri = (a, b, c, col, thr = 0.6, up = null, w = [0, 0, 0]) => { const n = up || norm(cross(sub(b, a), sub(c, a))), k = Array.isArray(col[0]) ? col : [col, col, col]; t.push([a, k[0], n, thr, w[0]], [b, k[1], n, thr, w[1]], [c, k[2], n, thr, w[2]]); };
  M.quad = (a, b, c, d, col, thr, up) => { M.tri(a, b, c, col, thr, up); M.tri(a, c, d, Array.isArray(col[0]) ? [col[0], col[2], col[3] || col[2]] : col, thr, up); };
  M.stem = (a, b, w, col = GREEN) => { const d = norm(sub(b, a)), s = norm(cross(d, [0.3, 0.1, 0.95])), p = (q, k) => [q[0] + s[0] * k, q[1] + s[1] * k, q[2] + s[2] * k]; const A = p(a, -w / 2), B = p(a, w / 2), C = p(b, w * 0.4), D = p(b, -w * 0.4), up = [0.4, 0.75, 0.5]; M.tri(A, B, C, col, 0.3, up, [-w / 2, w / 2, w * 0.4]); M.tri(A, C, D, col, 0.3, up, [-w / 2, w * 0.4, -w * 0.4]); };
  // petals round a middle: n of them, r long from r0, w wide, tipped by `up` metres at their ends
  M.ring = (c, n, r0, r, w, up, col, thr = 0.9, turn = 0, lean = [0, 0]) => { for (let i = 0; i < n; i++) { const a = turn + i / n * TAU, dx = Math.sin(a), dz = Math.cos(a), at = (q, s, h) => { const x = dx * q + dz * s, z = dz * q - dx * s; return [c[0] + x, c[1] + h + x * lean[0] + z * lean[1], c[2] + z]; }; M.tri(at(r0, 0, 0), at(r, w / 2, up), at(r, -w / 2, up), col, thr, norm([dx * -up * 4 - lean[0], 1, dz * -up * 4 - lean[1]])); } };
  M.disc = (c, n, r, dome, col, lean = [0, 0]) => { for (let i = 0; i < n; i++) { const a = i / n * TAU, b = (i + 1) / n * TAU, p = (q) => [c[0] + Math.sin(q) * r, c[1] + (Math.sin(q) * lean[0] + Math.cos(q) * lean[1]) * r, c[2] + Math.cos(q) * r]; M.tri([c[0], c[1] + dome, c[2]], p(a), p(b), col, 0.1); } };
  M.leaf = (a, yaw, l, w, rise, col = LEAF, droop = 0) => { const dx = Math.sin(yaw), dz = Math.cos(yaw), m = [a[0] + dx * l * 0.55, a[1] + rise, a[2] + dz * l * 0.55], e = [a[0] + dx * l, a[1] + rise * (1 - droop), a[2] + dz * l], s = [dz * w / 2, 0, -dx * w / 2]; M.tri(a, [m[0] + s[0], m[1], m[2] + s[2]], [m[0] - s[0], m[1], m[2] - s[2]], col, 0.8, norm([-dx * 0.4, 1, -dz * 0.4])); M.tri([m[0] - s[0], m[1], m[2] - s[2]], [m[0] + s[0], m[1], m[2] + s[2]], e, col, 0.8, norm([dx * 0.3, 1, dz * 0.3])); };
  M.ball = (c, r, h, col, n = 6) => { for (let i = 0; i < n; i++) { const a = i / n * TAU, b = (i + 1) / n * TAU, p = (q) => [c[0] + Math.sin(q) * r, c[1], c[2] + Math.cos(q) * r]; M.tri([c[0], c[1] + h, c[2]], p(a), p(b), col, 0.4, norm([Math.sin((a + b) / 2), 0.7, Math.cos((a + b) / 2)])); M.tri([c[0], c[1] - h * 0.8, c[2]], p(b), p(a), col.map ? col.map((v) => (Array.isArray(v) ? v.map((x) => x * 0.75) : v * 0.75)) : col, 0.4, norm([Math.sin((a + b) / 2), -0.2, Math.cos((a + b) / 2)])); } };
  return M;
}
const BUILD = {
  daisy(M) { for (const [x, y, z, l] of [[0.012, 0.085, 0.004, [0.3, 0.1]], [-0.022, 0.06, 0.016, [-0.2, 0.25]]]) { M.ring([x, y, z], 11, 0.003, 0.0125, 0.0055, 0.002, [WHITE, WHITE, [0.97, 0.88, 0.90]], 0.9, x * 90, l); M.disc([x, y + 0.001, z], 5, 0.0042, 0.003, YOLK, l); M.stem([x * 0.2, 0, z * 0.2], [x, y, z], 0.0016); } for (let i = 0; i < 6; i++) M.leaf([0, 0.002, 0], i * 1.05, 0.035, 0.012, 0.009); },
  oxeye(M) { for (const [x, y, z, l] of [[0.05, 0.58, 0.02, [0.35, 0.1]], [-0.06, 0.49, 0.05, [-0.25, 0.35]]]) { M.ring([x, y, z], 13, 0.006, 0.026, 0.0095, 0.001, WHITE, 0.9, x * 40, l); M.disc([x, y + 0.001, z], 6, 0.0085, 0.005, YOLK, l); M.stem([x * 0.15, 0, z * 0.15], [x, y, z], 0.0032); } for (let i = 0; i < 4; i++) M.leaf([0.004 * i, 0.06 + i * 0.05, 0], i * 1.9, 0.06, 0.013, 0.025); },
  dandelion(M) { for (const [x, y, z] of [[0.02, 0.15, 0.01], [-0.035, 0.11, 0.03]]) { M.ring([x, y, z], 9, 0.001, 0.0185, 0.011, 0.002, [[0.93, 0.66, 0.06], YOLK, YOLK], 0.8); M.disc([x, y + 0.002, z], 6, 0.0125, 0.0065, [0.96, 0.70, 0.08]); M.stem([x * 0.2, 0, z * 0.2], [x, y, z], 0.003, [0.52, 0.52, 0.30]); } for (let i = 0; i < 7; i++) M.leaf([0, 0.003, 0], i * 0.9, 0.10, 0.024, 0.028, LEAF, 0.7); },
  buttercup(M) { const G = [0.97, 0.80, 0.10]; for (const [x, y, z] of [[0.05, 0.42, 0.01], [-0.05, 0.36, 0.045], [0.01, 0.32, -0.06]]) { M.ring([x, y, z], 5, 0.0005, 0.0115, 0.0145, 0.0045, [[0.86, 0.66, 0.05], G, G], 0.9, y * 9); M.disc([x, y + 0.002, z], 4, 0.004, 0.003, [0.80, 0.72, 0.16]); M.stem([x * 0.1, 0.05, z * 0.1], [x, y, z], 0.0022); } for (let i = 0; i < 6; i++) M.leaf([0, 0.04 + 0.03 * i, 0], i * 2.2, 0.055, 0.03, 0.02); },
  clover(M) { for (const [x, y, z] of [[0.03, 0.125, 0.02], [-0.04, 0.10, -0.01]]) M.ball([x, y, z], 0.0105, 0.010, [0.86, 0.74, 0.80], 4); for (let i = 0; i < 5; i++) { const a = i * 2.4, r = 0.028 + 0.013 * i, c = [Math.sin(a) * r, 0.055 + 0.011 * (i % 3), Math.cos(a) * r]; for (let k = 0; k < 3; k++) M.leaf(c, a + k * 2.094, 0.0235, 0.021, 0.003, [0.33, 0.52, 0.24]); } M.stem([0, 0, 0], [0.03, 0.12, 0.02], 0.0018); },
  sorrel(M) { const R = [0.45, 0.30, 0.21], Q = [0.53, 0.40, 0.27], st = [0.42, 0.34, 0.20], x = (y) => 0.012 * Math.sin(y * 5), seed = (c, i, w) => M.leaf(c, i * 2.4, w * 1.6, w, w * 0.8, i % 2 ? R : Q); for (let i = 0; i < 9; i++) { const y = 0.37 + i * 0.031; seed([x(y), y, 0], i, 0.0125 * (1 - i * 0.06)); } M.stem([0, 0, 0], [x(0.5), 0.5, 0], 0.0034, st); M.stem([x(0.5), 0.5, 0], [x(0.66), 0.66, 0], 0.0022, st);
    for (let i = 0; i < 3; i++) { const a = 0.8 + i * 2.2, y = 0.36 + i * 0.045, e = [Math.sin(a) * 0.032, y + 0.13 - i * 0.02, Math.cos(a) * 0.032], f = [x(y), y, 0], at = (k) => f.map((v, q) => v + (e[q] - v) * k); M.stem(f, e, 0.0016, st); for (let k = 0; k < 3; k++) seed(at(0.45 + k * 0.27), i * 3 + k, 0.0105); } for (let i = 0; i < 3; i++) M.leaf([0, 0.02, 0], i * 2.1, 0.12, 0.028, 0.06); },
  thistle(M) { const P = [0.63, 0.27, 0.58], S = [0.42, 0.52, 0.36]; for (const [x, y, z] of [[0.0, 0.84, 0.0], [0.09, 0.70, 0.03], [-0.08, 0.64, -0.05]]) { M.ring([x, y, z], 6, 0.002, 0.019, 0.014, 0.022, [[0.52, 0.20, 0.48], P, P], 0.7); M.ball([x, y - 0.011, z], 0.0135, 0.014, S, 3); M.stem([x * 0.2, y * 0.55, z * 0.2], [x, y - 0.012, z], 0.0045, S); } M.stem([0, 0, 0], [0, 0.83, 0], 0.007, S); for (let i = 0; i < 6; i++) M.leaf([0, 0.04 + i * 0.10, 0], i * 2.4, 0.19 - i * 0.018, 0.036, 0.05, S, 0.5); },
  cornflower(M) { const B = [0.25, 0.33, 0.80]; for (const [x, y, z] of [[0.03, 0.56, 0.0], [-0.05, 0.47, 0.03]]) { M.ring([x, y, z], 8, 0.003, 0.021, 0.0125, 0.008, [[0.24, 0.20, 0.62], B, B], 0.8); M.disc([x, y + 0.003, z], 4, 0.007, 0.007, [0.40, 0.18, 0.55]); M.ball([x, y - 0.008, z], 0.006, 0.009, [0.34, 0.42, 0.25], 3); M.stem([x * 0.1, 0, z * 0.1], [x, y - 0.008, z], 0.0026, [0.45, 0.53, 0.40]); } for (let i = 0; i < 5; i++) M.leaf([0, 0.1 + i * 0.06, 0], i * 2.3, 0.10, 0.007, 0.05, [0.45, 0.53, 0.40]); },
  poppy(M) { const R = [0.74, 0.16, 0.09], D = [0.13, 0.05, 0.07]; for (const [x, y, z, k] of [[0.03, 0.52, 0.01, 1], [-0.07, 0.43, 0.04, 0.85]]) { M.ring([x, y, z], 5, 0.001, 0.024 * k, 0.034 * k, 0.019 * k, [D, R, [0.79, 0.22, 0.11]], 1, x * 30); M.disc([x, y + 0.004, z], 5, 0.0055, 0.006, D); M.stem([x * 0.1, 0, z * 0.1], [x, y, z], 0.0026, [0.42, 0.50, 0.30]); } for (let i = 0; i < 5; i++) M.leaf([0, 0.06 + i * 0.03, 0], i * 2.3, 0.11, 0.03, 0.05, [0.38, 0.49, 0.28]); },
  mace(M) { const B = [0.36, 0.22, 0.13], n = 6, y0 = 1.52, y1 = 1.71, r = 0.0135; for (let i = 0; i < n; i++) { const a = i / n * TAU, b = (i + 1) / n * TAU, p = (q, y) => [Math.sin(q) * r, y, Math.cos(q) * r]; M.quad(p(a, y0), p(b, y0), p(b, y1), p(a, y1), B, 0, norm([Math.sin((a + b) / 2), 0.25, Math.cos((a + b) / 2)])); } M.stem([0, 0, 0], [0, 1.52, 0], 0.009, [0.48, 0.52, 0.28]); M.stem([0, 1.71, 0], [0, 1.88, 0], 0.005, [0.66, 0.56, 0.38]); for (let i = 0; i < 5; i++) { const a = i * 1.26, m = [Math.sin(a) * 0.10, 0.95, Math.cos(a) * 0.10], e = [Math.sin(a) * 0.30, 1.55 + 0.05 * (i % 3), Math.cos(a) * 0.30]; M.stem([Math.sin(a) * 0.02, 0, Math.cos(a) * 0.02], m, 0.018, [0.40, 0.50, 0.24]); M.stem(m, e, 0.012, [0.46, 0.56, 0.28]); } },
  gentian(M) { const B = [0.14, 0.24, 0.78]; for (const [x, y, z] of [[0.0, 0.055, 0.0], [0.03, 0.045, 0.012], [-0.02, 0.04, 0.026]]) { M.ring([x, y, z], 5, 0.0005, 0.0135, 0.0125, 0.002, [[0.78, 0.84, 0.95], B, B], 0.8, x * 70); M.stem([x * 0.6, 0, z * 0.6], [x, y, z], 0.006, [0.20, 0.26, 0.50]); } for (let i = 0; i < 9; i++) M.leaf([0, 0.002, 0], i * 0.75, 0.028, 0.012, 0.008); },
};

let made = null;
export function shapes() {
  if (made) return made; const n = FLOWER_IDS.length, data = new Float32Array(CORNERS * n * 3 * 4), used = [];
  FLOWER_IDS.forEach((id, k) => { const M = maker(); BUILD[id](M); if (M.t.length > CORNERS) throw new Error(`${id} has ${M.t.length / 3} triangles, more than ${CORNERS / 3}`); used.push(M.t.length / 3); M.t.forEach(([p, c, nrm, thr, w], i) => { const q = (row) => ((k * 3 + row) * CORNERS + i) * 4; data.set([p[0], p[1], p[2], Math.min(1, Math.max(0, p[1] / TALL[id]))], q(0)); data.set([...lin(c), w], q(1)); data.set([...nrm, thr], q(2)); }); });
  return (made = { corners: CORNERS, kinds: n, rows: n * 3, data, used });      // (what a kind does not use is corners at nothing, which cover nothing)
}

const sm = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
export function createFlorist({ field, lie, table, seed = 1 }) {
  const D = table.data, T = (row, c, k) => D[(row * WIDE + c) * 4 + k], q = { tall: 0, thick: 0, room: 0, shade: 0, wx: 0, wz: 0, moist: 0 }, S = {}, out = new Float32Array(TILE * TILE * 4 * EACH);
  // Four places a square metre are looked at, one to each half metre, and what is found there is thinned by how many the mixture there has; flowers of a kind keep company
  S.square = (tx, tz) => {
    let n = 0; const m = TILE * 2; for (let j = 0; j < m; j++) for (let i = 0; i < m; i++) {
      const h = cell(tx * m + i, tz * m + j, seed + 91), x = tx * TILE + (i + half(h, 0)) / 2, z = tz * TILE + (j + half(h, 1)) / 2, row = KIND_ROWS + field.mixAt(x, z), each = T(row, 5, 3); if (each <= 0) continue; const h2 = mix(h + 1 | 0), crowd = even(lump(x, z, 3.7, seed + 92)), luck = half(h2, 0); if (luck * 4 > each * 3 * crowd * crowd) continue;
      field.sample(x, z, q); if (q.room - MARGIN < 0.05 || q.thick < 0.2 || q.tall < 0.025 || q.shade > 0.75) continue; if (part(h2, 3) > sm(0.15, 0.7, q.thick)) continue;
      const pick = even(lump(x, z, 9, seed + 93)) * 0.75 + part(h2, 2) * 0.25, w = pick < T(row, 4, 0) ? 0 : pick < T(row, 4, 1) ? 1 : pick < T(row, 4, 2) ? 2 : 3, kind = T(row, 3, w), F = FITS[FLOWER_IDS[kind]], h3 = mix(h2 + 1 | 0), k = n * EACH;
      if (q.tall < F[0] * 0.28 && F[0] > 0.3) continue;      // (what is tall does not stand in mown grass)
      out[k] = x; out[k + 1] = lie.at(x, z) - 0.01; out[k + 2] = z; out[k + 3] = Math.max(F[1], Math.min(F[2], q.tall / F[0])) * (0.82 + 0.36 * part(h3, 0)); out[k + 4] = part(h3, 1) * TAU; out[k + 5] = kind; out[k + 6] = part(h3, 2); out[k + 7] = part(h3, 3); n++;
    }
    return out.slice(0, n * EACH);
  };
  return S;
}

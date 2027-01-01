// Turns and vectors for whoever poses bones: quaternions as [x, y, z, w], places as [x, y, z].
export const DEG = Math.PI / 180, TAU = Math.PI * 2;
export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), mix = (a, b, t) => a + (b - a) * t, ease = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const wrap = (d) => { d = (d + Math.PI) % TAU; if (d < 0) d += TAU; return d - Math.PI; };
export const mul = (a, b) => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
export const inv = (q) => [-q[0], -q[1], -q[2], q[3]], qx = (a) => [Math.sin(a / 2), 0, 0, Math.cos(a / 2)], qy = (a) => [0, Math.sin(a / 2), 0, Math.cos(a / 2)], qz = (a) => [0, 0, Math.sin(a / 2), Math.cos(a / 2)], ONE = [0, 0, 0, 1];
export const turn = (q, v) => { const [x, y, z, w] = q, tx = 2 * (y * v[2] - z * v[1]), ty = 2 * (z * v[0] - x * v[2]), tz = 2 * (x * v[1] - y * v[0]); return [v[0] + w * tx + y * tz - z * ty, v[1] + w * ty + z * tx - x * tz, v[2] + w * tz + x * ty - y * tx]; };
export const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], scale = (a, k) => [a[0] * k, a[1] * k, a[2] * k], lerp3 = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], len = (a) => Math.hypot(a[0], a[1], a[2]), unit = (v) => { const l = len(v) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
export const slerp = (a, b, t) => { let d = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3], s = 1; if (d < 0) { d = -d; s = -1; } let p = 1 - t, q = t; if (d < 0.9995) { const th = Math.acos(d), sn = Math.sin(th); p = Math.sin((1 - t) * th) / sn; q = Math.sin(t * th) / sn; } q *= s;
  const o = [a[0] * p + b[0] * q, a[1] * p + b[1] * q, a[2] * p + b[2] * q, a[3] * p + b[3] * q], l = 1 / Math.hypot(o[0], o[1], o[2], o[3]); return [o[0] * l, o[1] * l, o[2] * l, o[3] * l]; };
// the least turn that takes the way a to the way b
export const least = (a, b) => { const u = unit(a), v = unit(b), d = dot(u, v); if (d < -0.99999) return Math.abs(u[0]) < 0.9 ? [...unit(cross(u, [1, 0, 0])), 0] : [...unit(cross(u, [0, 1, 0])), 0]; const c = cross(u, v), w = 1 + d, l = 1 / Math.hypot(c[0], c[1], c[2], w); return [c[0] * l, c[1] * l, c[2] * l, w * l]; };
// the turn whose axes are X, Y, Z
export const basis = (X, Y, Z) => {
  const t = X[0] + Y[1] + Z[2]; let s;
  if (t > 0) { s = Math.sqrt(t + 1) * 2; return [(Y[2] - Z[1]) / s, (Z[0] - X[2]) / s, (X[1] - Y[0]) / s, s / 4]; }
  if (X[0] > Y[1] && X[0] > Z[2]) { s = Math.sqrt(1 + X[0] - Y[1] - Z[2]) * 2; return [s / 4, (Y[0] + X[1]) / s, (Z[0] + X[2]) / s, (Y[2] - Z[1]) / s]; }
  if (Y[1] > Z[2]) { s = Math.sqrt(1 + Y[1] - X[0] - Z[2]) * 2; return [(Y[0] + X[1]) / s, s / 4, (Z[1] + Y[2]) / s, (Z[0] - X[2]) / s]; }
  s = Math.sqrt(1 + Z[2] - X[0] - Y[1]) * 2; return [(Z[0] + X[2]) / s, (Z[1] + Y[2]) / s, s / 4, (X[1] - Y[0]) / s];
};

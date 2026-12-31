// The arithmetic of what can be seen: a camera as six planes, things as spheres and boxes, a shadow as a box drawn out along the
// light. Plain numbers in typed arrays; nothing here knows of three.js or of a screen, so all of it is tested in Node.
//
//   A sight is ten numbers in B, from i * 10 on: the middle of a thing's box (3), its half sizes along the world's axes (3), the
//   radius of the sphere round it (1), and three spare. boxOf(e, lo, hi, B, i, grow) writes one from a matrix and a box of the thing's own.
//
//   planesOf(m, zero, P)          P: 24 numbers, six planes (inside is positive) of a view and projection matrix m
//   inPlanes(P, B, i)             0 outside, 1 cut by a plane, 2 wholly inside
//   cornersOf(inv, zero, C)       the eight corners of what a camera sees
//   slab(C, a, b, D)              the part of that between two depths, a share each: a cascade's slice
//   reachOf(C, L, R)              R: what a thing must overlap, seen from the light L, to throw its shadow into the body with corners C
//   throwsInto(R, B, i)           does this box, drawn out along the light, touch it?
export const SIGHT = 10;

// the box round a box of the thing's own (lo, hi) carried by a matrix e, let out by grow metres
export function boxOf(e, lo, hi, B, i, grow = 0) {
  const o = i * SIGHT, cx = (lo[0] + hi[0]) / 2, cy = (lo[1] + hi[1]) / 2, cz = (lo[2] + hi[2]) / 2, hx = (hi[0] - lo[0]) / 2, hy = (hi[1] - lo[1]) / 2, hz = (hi[2] - lo[2]) / 2;
  B[o] = e[0] * cx + e[4] * cy + e[8] * cz + e[12]; B[o + 1] = e[1] * cx + e[5] * cy + e[9] * cz + e[13]; B[o + 2] = e[2] * cx + e[6] * cy + e[10] * cz + e[14];
  B[o + 3] = Math.abs(e[0]) * hx + Math.abs(e[4]) * hy + Math.abs(e[8]) * hz + grow; B[o + 4] = Math.abs(e[1]) * hx + Math.abs(e[5]) * hy + Math.abs(e[9]) * hz + grow; B[o + 5] = Math.abs(e[2]) * hx + Math.abs(e[6]) * hy + Math.abs(e[10]) * hz + grow;
  // (the sphere is round the thing's own box as it is turned, which is no larger than the one round the box above)
  const sx = Math.hypot(e[0], e[1], e[2]) * hx, sy = Math.hypot(e[4], e[5], e[6]) * hy, sz = Math.hypot(e[8], e[9], e[10]) * hz; B[o + 6] = Math.hypot(sx, sy, sz) + grow;
}

// zero: whether the near plane is at depth 0 (WebGPU) or -1 (WebGL)
export function planesOf(m, zero, P) {
  const put = (k, a, b, c, d) => { const l = Math.hypot(a, b, c) || 1; P[k * 4] = a / l; P[k * 4 + 1] = b / l; P[k * 4 + 2] = c / l; P[k * 4 + 3] = d / l; };
  put(0, m[3] + m[0], m[7] + m[4], m[11] + m[8], m[15] + m[12]); put(1, m[3] - m[0], m[7] - m[4], m[11] - m[8], m[15] - m[12]);      // left, right
  put(2, m[3] + m[1], m[7] + m[5], m[11] + m[9], m[15] + m[13]); put(3, m[3] - m[1], m[7] - m[5], m[11] - m[9], m[15] - m[13]);      // bottom, top
  if (zero) put(4, m[2], m[6], m[10], m[14]); else put(4, m[3] + m[2], m[7] + m[6], m[11] + m[10], m[15] + m[14]);                    // near
  put(5, m[3] - m[2], m[7] - m[6], m[11] - m[10], m[15] - m[14]);                                                                    // far
  return P;
}

export function inPlanes(P, B, i) {
  const o = i * SIGHT, x = B[o], y = B[o + 1], z = B[o + 2], hx = B[o + 3], hy = B[o + 4], hz = B[o + 5], r = B[o + 6]; let all = 2;
  for (let k = 0; k < 24; k += 4) {
    const a = P[k], b = P[k + 1], c = P[k + 2], d = a * x + b * y + c * z + P[k + 3]; if (d >= r) continue; if (d < -r) return 0;
    const q = Math.abs(a) * hx + Math.abs(b) * hy + Math.abs(c) * hz; if (d < -q) return 0; if (d < q) all = 1;
  }
  return all;
}

const inverse = new Float64Array(16);
export function invert(a, o = inverse) {
  const b00 = a[0] * a[5] - a[1] * a[4], b01 = a[0] * a[6] - a[2] * a[4], b02 = a[0] * a[7] - a[3] * a[4], b03 = a[1] * a[6] - a[2] * a[5], b04 = a[1] * a[7] - a[3] * a[5], b05 = a[2] * a[7] - a[3] * a[6];
  const b06 = a[8] * a[13] - a[9] * a[12], b07 = a[8] * a[14] - a[10] * a[12], b08 = a[8] * a[15] - a[11] * a[12], b09 = a[9] * a[14] - a[10] * a[13], b10 = a[9] * a[15] - a[11] * a[13], b11 = a[10] * a[15] - a[11] * a[14];
  const d = 1 / (b00 * b11 - b01 * b10 + b02 * b09 + b03 * b08 - b04 * b07 + b05 * b06);
  o[0] = (a[5] * b11 - a[6] * b10 + a[7] * b09) * d; o[1] = (a[2] * b10 - a[1] * b11 - a[3] * b09) * d; o[2] = (a[13] * b05 - a[14] * b04 + a[15] * b03) * d; o[3] = (a[10] * b04 - a[9] * b05 - a[11] * b03) * d;
  o[4] = (a[6] * b08 - a[4] * b11 - a[7] * b07) * d; o[5] = (a[0] * b11 - a[2] * b08 + a[3] * b07) * d; o[6] = (a[14] * b02 - a[12] * b05 - a[15] * b01) * d; o[7] = (a[8] * b05 - a[10] * b02 + a[11] * b01) * d;
  o[8] = (a[4] * b10 - a[5] * b08 + a[7] * b06) * d; o[9] = (a[1] * b08 - a[0] * b10 - a[3] * b06) * d; o[10] = (a[12] * b04 - a[13] * b02 + a[15] * b00) * d; o[11] = (a[9] * b02 - a[8] * b04 - a[11] * b00) * d;
  o[12] = (a[5] * b07 - a[4] * b09 - a[6] * b06) * d; o[13] = (a[0] * b09 - a[1] * b07 + a[2] * b06) * d; o[14] = (a[13] * b01 - a[12] * b03 - a[14] * b00) * d; o[15] = (a[8] * b03 - a[9] * b01 + a[10] * b00) * d; return o;
}
// the corners, near four then far four, each four in the order (-,-) (+,-) (+,+) (-,+). inv: the inverse of the view and projection matrix
const XS = [-1, 1, 1, -1], YS = [-1, -1, 1, 1];
export function cornersOf(inv, zero, C) {
  for (let k = 0; k < 8; k++) { const x = XS[k & 3], y = YS[k & 3], z = k < 4 ? (zero ? 0 : -1) : 1, w = inv[3] * x + inv[7] * y + inv[11] * z + inv[15];
    C[k * 3] = (inv[0] * x + inv[4] * y + inv[8] * z + inv[12]) / w; C[k * 3 + 1] = (inv[1] * x + inv[5] * y + inv[9] * z + inv[13]) / w; C[k * 3 + 2] = (inv[2] * x + inv[6] * y + inv[10] * z + inv[14]) / w; }
  return C;
}
// between two shares of the way from the near corners to the far ones
export function slab(C, a, b, D) { for (let k = 0; k < 4; k++) for (let c = 0; c < 3; c++) { const n = C[k * 3 + c], f = C[k * 3 + 12 + c]; D[k * 3 + c] = n + (f - n) * a; D[k * 3 + 12 + c] = n + (f - n) * b; } return D; }

// ---- what throws its shadow into a body. Seen from the light, a thing's shadow lies straight behind it: so it falls into the body
// if the two overlap in that view and the thing is not wholly beyond the body. L: three unit vectors, the light's across, up and
// the way its light goes (nine numbers). R: the body's outline in that view as up to eight lines (a, b, c: inside is a * x + b * y <= c),
// its box (four numbers) and its far end. pad: metres let out all round (what a soft edge or a bias may reach)
export const REACH = 34;
export function reachOf(C, L, R, pad = 0, n = 8) {
  const X = [], Y = []; let far = -Infinity, x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (let k = 0; k < n; k++) { const x = C[k * 3], y = C[k * 3 + 1], z = C[k * 3 + 2], u = L[0] * x + L[1] * y + L[2] * z, v = L[3] * x + L[4] * y + L[5] * z, w = L[6] * x + L[7] * y + L[8] * z; X.push(u); Y.push(v); if (w > far) far = w; if (u < x0) x0 = u; if (u > x1) x1 = u; if (v < y0) y0 = v; if (v > y1) y1 = v; }
  R[24] = 0; R[25] = x0 - pad; R[26] = x1 + pad; R[27] = y0 - pad; R[28] = y1 + pad; R[29] = far + pad; let m = 0;
  // the outline, walked round from its leftmost point (a gift wrapped: at most eight points, so this is as good as any way)
  let s = 0; for (let k = 1; k < n; k++) if (X[k] < X[s] || (X[k] === X[s] && Y[k] < Y[s])) s = k;
  for (let p = s, guard = 0; guard < n; guard++) {
    let q = -1; for (let k = 0; k < n; k++) { if (k === p || (X[k] === X[p] && Y[k] === Y[p])) continue; if (q < 0) { q = k; continue; } const t = (X[q] - X[p]) * (Y[k] - Y[p]) - (Y[q] - Y[p]) * (X[k] - X[p]); if (t < 0 || (t === 0 && Math.hypot(X[k] - X[p], Y[k] - Y[p]) > Math.hypot(X[q] - X[p], Y[q] - Y[p]))) q = k; }
    if (q < 0) break; const ex = X[q] - X[p], ey = Y[q] - Y[p], l = Math.hypot(ex, ey), a = ey / l, b = -ex / l; R[m * 3] = a; R[m * 3 + 1] = b; R[m * 3 + 2] = a * X[p] + b * Y[p] + pad; m++; p = q; if (p === s || m === 8) break;
  }
  R[24] = m; return R;
}
export function throwsInto(R, L, B, i) {
  const o = i * SIGHT, x = B[o], y = B[o + 1], z = B[o + 2], hx = B[o + 3], hy = B[o + 4], hz = B[o + 5], r = B[o + 6];
  const u = L[0] * x + L[1] * y + L[2] * z, v = L[3] * x + L[4] * y + L[5] * z, w = L[6] * x + L[7] * y + L[8] * z;
  if (u + r < R[25] || u - r > R[26] || v + r < R[27] || v - r > R[28] || w - r > R[29]) return false;
  const ax = Math.abs(L[0]) * hx + Math.abs(L[1]) * hy + Math.abs(L[2]) * hz, ay = Math.abs(L[3]) * hx + Math.abs(L[4]) * hy + Math.abs(L[5]) * hz, az = Math.abs(L[6]) * hx + Math.abs(L[7]) * hy + Math.abs(L[8]) * hz;
  if (u + ax < R[25] || u - ax > R[26] || v + ay < R[27] || v - ay > R[28] || w - az > R[29]) return false;
  for (let k = 0, m = R[24] * 3; k < m; k += 3) { const a = R[k], b = R[k + 1], d = a * u + b * v - R[k + 2]; if (d > r) return false;
    // (how far the box itself reaches towards this line: its half sizes along the line's normal, carried back into the world)
    const nx = a * L[0] + b * L[3], ny = a * L[1] + b * L[4], nz = a * L[2] + b * L[5]; if (d > Math.abs(nx) * hx + Math.abs(ny) * hy + Math.abs(nz) * hz) return false; }
  return true;
}
// Three unit vectors of a light that shines along d: across, up, along. They are the ones three.js gives a camera that looks that way
// with the sky above it (a light straight overhead has no "above": it is leant a hair, as three does), so a map's pixels lie along them.
export function lightAxes(dx, dy, dz, L) {
  let l = Math.hypot(dx, dy, dz) || 1; dx /= l; dy /= l; dz /= l; if (dx * dx + dz * dz < 1e-14) { dz -= 1e-4; l = Math.hypot(dx, dy, dz); dx /= l; dy /= l; dz /= l; }
  let ax = dz, az = -dx; l = Math.hypot(ax, az); ax /= l; az /= l;
  L[0] = ax; L[1] = 0; L[2] = az; L[3] = dy * az; L[4] = dz * ax - dx * az; L[5] = -dy * ax; L[6] = dx; L[7] = dy; L[8] = dz; return L;
}

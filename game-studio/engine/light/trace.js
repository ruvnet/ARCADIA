// Light followed by hand, on the processor: what reaches a point of a world from the sky, and from everything the sun shines on. It is the teacher of the small network in net.js, and nothing
// of it runs while a game is played. Plain numbers only, so that it works in a worker and in Node.
//
//   const S = scene(tris, colours)     tris: 9 numbers a triangle, colours: 3 numbers a triangle (what part of the light comes back)
//   S.hit(o, d, far) -> t | -1, S.face   the nearest      S.blocked(o, d, far)   is anything there at all
//   S.gather(p, n, suns, rays, rnd, out, lamps)   out: [open, then r g b for each sun, then r g b of all the lamps together]      lamps: [{ at: [x, y, z], color: [r, g, b] times how strong, range }, ...]
//        open   how much of an open sky's light a surface at p facing n gets, 0..1, with what the ground and walls pass on of it      r g b   the sun's light that comes back from what stands around, for a sun of strength 1 and no sky
const LEAF = 4;
export function scene(tris, colours) {
  const n = tris.length / 9, order = new Uint32Array(n), cen = new Float32Array(n * 3), lo = new Float32Array(n * 3), hi = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { order[i] = i; for (let k = 0; k < 3; k++) { const a = tris[i * 9 + k], b = tris[i * 9 + 3 + k], c = tris[i * 9 + 6 + k]; lo[i * 3 + k] = Math.min(a, b, c); hi[i * 3 + k] = Math.max(a, b, c); cen[i * 3 + k] = (lo[i * 3 + k] + hi[i * 3 + k]) / 2; } }
  // a tree of boxes: each node six numbers, and either its first child (children lie side by side) or its triangles
  const box = [], kid = [], first = [], many = [];
  const make = (at, count) => { const me = box.length / 6, b = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9]; for (let i = at; i < at + count; i++) for (let k = 0; k < 3; k++) { const t = order[i] * 3 + k; if (lo[t] < b[k]) b[k] = lo[t]; if (hi[t] > b[k + 3]) b[k + 3] = hi[t]; } box.push(...b); kid.push(0); first.push(at); many.push(count); return me; };
  const split = (me) => {
    const todo = [me]; while (todo.length) { const q = todo.pop(), at = first[q], count = many[q]; if (count <= LEAF) continue; const mn = [1e9, 1e9, 1e9], mx = [-1e9, -1e9, -1e9]; for (let i = at; i < at + count; i++) for (let k = 0; k < 3; k++) { const v = cen[order[i] * 3 + k]; if (v < mn[k]) mn[k] = v; if (v > mx[k]) mx[k] = v; }
      let best = 1e30, ax = -1, cut = 0; const B = 12;      // (where a cut costs least, tried at a dozen places on each axis)
      for (let k = 0; k < 3; k++) { const w = mx[k] - mn[k]; if (w < 1e-6) continue; const c = new Int32Array(B), L = Array.from({ length: B }, () => [1e9, 1e9, 1e9, -1e9, -1e9, -1e9]); for (let i = at; i < at + count; i++) { const t = order[i], j = Math.min(B - 1, Math.floor((cen[t * 3 + k] - mn[k]) / w * B)); c[j]++; const b = L[j]; for (let m = 0; m < 3; m++) { if (lo[t * 3 + m] < b[m]) b[m] = lo[t * 3 + m]; if (hi[t * 3 + m] > b[m + 3]) b[m + 3] = hi[t * 3 + m]; } }
        const area = (b) => { const x = b[3] - b[0], y = b[4] - b[1], z = b[5] - b[2]; return x < 0 ? 0 : x * y + y * z + z * x; }, join = (a, b) => { for (let m = 0; m < 3; m++) { if (b[m] < a[m]) a[m] = b[m]; if (b[m + 3] > a[m + 3]) a[m + 3] = b[m + 3]; } }, right = new Float64Array(B); let r = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9], rc = 0; for (let j = B - 1; j > 0; j--) { join(r, L[j]); rc += c[j]; right[j] = area(r) * rc; } let l = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9], lc = 0; for (let j = 0; j < B - 1; j++) { join(l, L[j]); lc += c[j]; const cost = area(l) * lc + right[j + 1]; if (lc && lc < count && cost < best) { best = cost; ax = k; cut = mn[k] + w * (j + 1) / B; } } }
      let i = at, j = at + count - 1; if (ax >= 0) { while (i <= j) { if (cen[order[i] * 3 + ax] < cut) i++; else { const t = order[i]; order[i] = order[j]; order[j] = t; j--; } } } if (ax < 0 || i === at || i === at + count) i = at + (count >> 1);
      const a = make(at, i - at), b = make(i, at + count - i); kid[q] = a; many[q] = 0; todo.push(a, b); } };
  if (n) split(make(0, n));
  // the triangles in the order of the tree, as a corner and two edges
  const T = new Float32Array(n * 9), N = new Float32Array(n * 3), C = new Float32Array(n * 3); for (let i = 0; i < n; i++) { const t = order[i] * 9; for (let k = 0; k < 3; k++) { T[i * 9 + k] = tris[t + k]; T[i * 9 + 3 + k] = tris[t + 3 + k] - tris[t + k]; T[i * 9 + 6 + k] = tris[t + 6 + k] - tris[t + k]; C[i * 3 + k] = colours[order[i] * 3 + k]; } const a = i * 9, x = T[a + 4] * T[a + 8] - T[a + 5] * T[a + 7], y = T[a + 5] * T[a + 6] - T[a + 3] * T[a + 8], z = T[a + 3] * T[a + 7] - T[a + 4] * T[a + 6], l = Math.hypot(x, y, z) || 1; N[i * 3] = x / l; N[i * 3 + 1] = y / l; N[i * 3 + 2] = z / l; }
  const X = Float32Array.from(box), K = Int32Array.from(kid), F = Int32Array.from(first), M = Int32Array.from(many), stack = new Int32Array(96), S = { n, face: -1, normals: N, colours: C };
  function walk(ox, oy, oz, dx, dy, dz, far, any) {
    if (!n) return -1; const ix = 1 / (dx || 1e-12), iy = 1 / (dy || 1e-12), iz = 1 / (dz || 1e-12); let top = 1, best = far, face = -1; stack[0] = 0;
    while (top) { const q = stack[--top], b = q * 6; let a = (X[b] - ox) * ix, c = (X[b + 3] - ox) * ix, t0 = a < c ? a : c, t1 = a < c ? c : a; a = (X[b + 1] - oy) * iy; c = (X[b + 4] - oy) * iy; let u = a < c ? a : c, v = a < c ? c : a; if (u > t0) t0 = u; if (v < t1) t1 = v; a = (X[b + 2] - oz) * iz; c = (X[b + 5] - oz) * iz; u = a < c ? a : c; v = a < c ? c : a; if (u > t0) t0 = u; if (v < t1) t1 = v; if (t1 < 0 || t0 > t1 || t0 > best) continue;
      const m = M[q]; if (!m) { const k = K[q]; if ((X[k * 6] + X[k * 6 + 3] - 2 * ox) * dx + (X[k * 6 + 1] + X[k * 6 + 4] - 2 * oy) * dy + (X[k * 6 + 2] + X[k * 6 + 5] - 2 * oz) * dz > (X[k * 6 + 6] + X[k * 6 + 9] - 2 * ox) * dx + (X[k * 6 + 7] + X[k * 6 + 10] - 2 * oy) * dy + (X[k * 6 + 8] + X[k * 6 + 11] - 2 * oz) * dz) { stack[top++] = k; stack[top++] = k + 1; } else { stack[top++] = k + 1; stack[top++] = k; } continue; }
      for (let i = F[q], e = i + m; i < e; i++) { const t = i * 9, ax = T[t + 3], ay = T[t + 4], az = T[t + 5], bx = T[t + 6], by = T[t + 7], bz = T[t + 8], px = dy * bz - dz * by, py = dz * bx - dx * bz, pz = dx * by - dy * bx, det = ax * px + ay * py + az * pz; if (det > -1e-9 && det < 1e-9) continue; const f = 1 / det, sx = ox - T[t], sy = oy - T[t + 1], sz = oz - T[t + 2], w = (sx * px + sy * py + sz * pz) * f; if (w < 0 || w > 1) continue; const qx = sy * az - sz * ay, qy = sz * ax - sx * az, qz = sx * ay - sy * ax, y = (dx * qx + dy * qy + dz * qz) * f; if (y < 0 || w + y > 1) continue; const d = (bx * qx + by * qy + bz * qz) * f; if (d > 1e-4 && d < best) { best = d; face = i; if (any) return d; } } }
    S.face = face; return face < 0 ? -1 : best;
  }
  S.hit = (o, d, far = 1e6) => walk(o[0], o[1], o[2], d[0], d[1], d[2], far, false); S.blocked = (o, d, far = 1e6) => walk(o[0], o[1], o[2], d[0], d[1], d[2], far, true) > 0;
  const OFF = 0.02;
  // one bounce followed exactly; what comes after it is added as part of what it lit already (`more`: how much of it is thrown on)
  // a lamp as the card reckons one: weaker with the square of the distance, and nothing beyond its range. Its own housing does not stand in its way
  const lampAt = (l, x, y, z, nx, ny, nz, dark) => { const dx = l.at[0] - x, dy = l.at[1] - y, dz = l.at[2] - z, d2 = dx * dx + dy * dy + dz * dz; if (d2 > l.range * l.range) return 0; const d = Math.sqrt(d2) || 1e-3, c = (nx * dx + ny * dy + nz * dz) / d; if (c <= 0) return 0; const q = d / l.range, w = 1 - q * q * q * q; if (dark && d > 0.55 && walk(x, y, z, dx / d, dy / d, dz / d, d - 0.5, true) > 0) return 0; return c * w * w / Math.max(0.06, d2); };
  S.gather = (p, nn, suns, rays, rnd, out, lamps = null, far = 400) => {
    const k = suns.length, L = 1 + k * 3; for (let i = 0; i < L + 3; i++) out[i] = 0; const [nx, ny, nz] = nn, s = nz < 0 ? -1 : 1, a = -1 / (s + nz), b = nx * ny * a, tx = 1 + s * nx * nx * a, ty = s * b, tz = -s * nx, bx = b, by = s + ny * ny * a, bz = -ny, ox = p[0] + nx * OFF, oy = p[1] + ny * OFF, oz = p[2] + nz * OFF, side = Math.max(1, Math.floor(Math.sqrt(rays))), all = side * side;
    // (of many lamps only those count that could light something near: asked one at a time, by lot)
    const close = lamps?.length ? lamps.filter((l) => Math.hypot(l.at[0] - ox, l.at[1] - oy, l.at[2] - oz) < l.range + 7) : null;
    for (let i = 0; i < side; i++) for (let j = 0; j < side; j++) { const u = (i + rnd()) / side, v = (j + rnd()) / side * 6.2831853, r = Math.sqrt(u), x = r * Math.cos(v), y = r * Math.sin(v), z = Math.sqrt(1 - u), dx = tx * x + bx * y + nx * z, dy = ty * x + by * y + ny * z, dz = tz * x + bz * y + nz * z, t = walk(ox, oy, oz, dx, dy, dz, far, false);
      if (t < 0) { out[0] += dy > 0 ? 1 : 0.3 * (1 + dy); continue; }      // (the sky; below the horizon, far land)
      const f = S.face * 3; let fx = N[f], fy = N[f + 1], fz = N[f + 2]; if (fx * dx + fy * dy + fz * dz > 0) { fx = -fx; fy = -fy; fz = -fz; } out[0] += (0.3 * C[f] + 0.6 * C[f + 1] + 0.1 * C[f + 2]) * (0.5 + 0.4 * fy); const hx = ox + dx * t + fx * OFF, hy = oy + dy * t + fy * OFF, hz = oz + dz * t + fz * OFF;
      if (close?.length) { const l = close[Math.floor(rnd() * close.length)], e = Math.min(1.5, lampAt(l, hx, hy, hz, fx, fy, fz, true)) * close.length; if (e > 0) for (let q = 0; q < 3; q++) out[L + q] += e * l.color[q] * C[f + q]; }
      for (let q = 0; q < k; q++) { const d = suns[q], c = fx * d[0] + fy * d[1] + fz * d[2]; if (c <= 0 || d[1] <= 0) continue; if (walk(hx, hy, hz, d[0], d[1], d[2], far, true) > 0) continue; out[1 + q * 3] += C[f] * c; out[2 + q * 3] += C[f + 1] * c; out[3 + q * 3] += C[f + 2] * c; } }
    for (let i = 0; i < L + 3; i++) out[i] /= all; for (const l of lamps || []) { const e = lampAt(l, ox, oy, oz, nx, ny, nz, true); if (e > 0) for (let q = 0; q < 3; q++) out[L + q] += e * l.color[q]; } return out;
  };
  return S;
}

// The simple shapes, as distance functions. Each answers one question: how far is this point from my surface (negative inside)?
// The answers are exact where that is cheap and never too large where it is not, which is what lets the mesher skip the space a
// shape cannot reach. Every shape lives in its own frame, centred on the origin with y up; sdf.js moves the point into that frame.
// Nothing here allocates while a model is being meshed: a shape's numbers sit in one row of a Float64Array (STRIDE wide) and its
// outline or path, if it has one, in a shared pool.
export const STRIDE = 48;
// where things sit in a row
export const O_M = 0, O_DSCALE = 12, O_INFLATE = 13, O_SHELL = 14, O_BOXSCALE = 15, O_BEND = 16, O_TWIST = 21, O_TAPER = 24, O_BOX = 28, O_P = 34;
export const K_BOX = 1, K_BALL = 2, K_ELLIPSOID = 3, K_CAPSULE = 4, K_ROUNDCONE = 5, K_CYLINDER = 6, K_CONE = 7, K_TORUS = 8, K_POLY = 9, K_LATHE = 10, K_PLANES = 11, K_TUBE = 12;
export const W_BEND = 1, W_TWIST = 2, W_TAPER = 4;
const POLY_W = 6, TUBE_W = 16;                 // pool doubles per outline corner, per tube piece

// ---- outlines (flat polygons): the distance is exact; an edge marked skip (a lathe's axis) is not a surface, only an inside/outside border
function polyDist(pool, ptr, n, px, py) {
  let d = 1e300, inside = false;
  for (let i = 0, o = ptr; i < n; i++, o += POLY_W) {
    const vx = pool[o], vy = pool[o + 1], ex = pool[o + 2], ey = pool[o + 3], wx = px - vx, wy = py - vy;
    if (pool[o + 5] === 0) { let t = (wx * ex + wy * ey) * pool[o + 4]; t = t < 0 ? 0 : t > 1 ? 1 : t; const bx = wx - ex * t, by = wy - ey * t, b = bx * bx + by * by; if (b < d) d = b; }
    const c0 = py >= vy, c1 = py < vy + ey, c2 = ex * wy > ey * wx;
    if ((c0 && c1 && c2) || (!c0 && !c1 && !c2)) inside = !inside;
  }
  d = Math.sqrt(d); return inside ? -d : d;
}
// the closest point of an ellipsoid, by Newton's method on the one unknown that fixes it; started from below the root it never overshoots
function ellipsoidDist(ax, ay, az, px, py, pz) {
  px = Math.abs(px); py = Math.abs(py); pz = Math.abs(pz);
  const ex = 1e-9 * ax, ey = 1e-9 * ay, ez = 1e-9 * az; if (px < ex) px = ex; if (py < ey) py = ey; if (pz < ez) pz = ez;      // on a plane of symmetry the answer is the limit from beside it
  const a2 = ax * ax, b2 = ay * ay, c2 = az * az, u = ax * px, v = ay * py, w = az * pz;
  let t = Math.max(u - a2, v - b2, w - c2);
  for (let it = 0; it < 12; it++) {
    const qa = 1 / (t + a2), qb = 1 / (t + b2), qc = 1 / (t + c2), ra = u * qa, rb = v * qb, rc = w * qc;
    const g = ra * ra + rb * rb + rc * rc - 1, dg = -2 * (ra * ra * qa + rb * rb * qb + rc * rc * qc), step = g / dg;
    t -= step; if (Math.abs(step) < 1e-12 * (Math.abs(t) + a2 + b2 + c2)) break;
  }
  const sa = t / (t + a2), sb = t / (t + b2), sc = t / (t + c2), d = Math.sqrt(px * px * sa * sa + py * py * sb * sb + pz * pz * sc * sc);
  return t < 0 ? -d : d;
}
// a run of round-ended pieces whose radius may change along each: the nearest piece wins
function tubeDist(pool, ptr, n, px, py, pz) {
  let best = 1e300;
  for (let i = 0, o = ptr; i < n; i++, o += TUBE_W) {
    const cx = px - pool[o + 12], cy = py - pool[o + 13], cz = pz - pool[o + 14], lim = best + pool[o + 15];
    if (lim > 0 && cx * cx + cy * cy + cz * cz >= lim * lim) continue;                       // its bounding ball is already further than the best so far
    const r1 = pool[o + 3], r2 = pool[o + 7], l2 = pool[o + 8], a2 = pool[o + 10], pax = px - pool[o], pay = py - pool[o + 1], paz = pz - pool[o + 2];
    let d;
    if (a2 <= 0) { d = r1 >= r2 ? Math.sqrt(pax * pax + pay * pay + paz * paz) - r1 : Math.sqrt((pax - pool[o + 4]) ** 2 + (pay - pool[o + 5]) ** 2 + (paz - pool[o + 6]) ** 2) - r2; }      // one end swallows the other: a ball
    else {
      const bx = pool[o + 4], by = pool[o + 5], bz = pool[o + 6], rr = pool[o + 9], il2 = pool[o + 11], y = pax * bx + pay * by + paz * bz, z = y - l2;
      const qx = pax * l2 - bx * y, qy = pay * l2 - by * y, qz = paz * l2 - bz * y, x2 = qx * qx + qy * qy + qz * qz, y2 = y * y * l2, z2 = z * z * l2, k = (rr < 0 ? -1 : 1) * rr * rr * x2;
      if ((z < 0 ? -1 : 1) * a2 * z2 > k) d = Math.sqrt(x2 + z2) * il2 - r2;
      else if ((y < 0 ? -1 : 1) * a2 * y2 < k) d = Math.sqrt(x2 + y2) * il2 - r1;
      else d = (Math.sqrt(x2 * a2 * il2) + y * rr) * il2 - r1;
    }
    if (d < best) best = d;
  }
  return best;
}

// The distance from a point of the model's space to shape i. K: { F, kind, warp, ptr, cnt, pool }.
export function primDist(K, i, x, y, z) {
  const F = K.F, o = i * STRIDE;
  let px = F[o] * x + F[o + 1] * y + F[o + 2] * z + F[o + 3], py = F[o + 4] * x + F[o + 5] * y + F[o + 6] * z + F[o + 7], pz = F[o + 8] * x + F[o + 9] * y + F[o + 10] * z + F[o + 11];
  let out2 = 0, fac = 1; const wf = K.warp[i];
  if (wf !== 0) {
    // A bent, twisted or tapered shape is measured by undoing the deformation. That is only trustworthy near the shape, so the
    // point is first brought to the shape's box; how far outside the box it was is itself a safe answer.
    let c = F[o + 28]; if (px < c) { out2 += (c - px) * (c - px); px = c; } else if (px > (c = F[o + 31])) { out2 += (px - c) * (px - c); px = c; }
    c = F[o + 29]; if (py < c) { out2 += (c - py) * (c - py); py = c; } else if (py > (c = F[o + 32])) { out2 += (py - c) * (py - c); py = c; }
    c = F[o + 30]; if (pz < c) { out2 += (c - pz) * (c - pz); pz = c; } else if (pz > (c = F[o + 33])) { out2 += (pz - c) * (pz - c); pz = c; }
    if (wf & W_BEND) {
      const rho = F[o + 16], A2 = F[o + 17], yc = F[o + 18], sg = F[o + 19], zAxis = F[o + 20] !== 0;
      if (zAxis) { const t = px; px = pz; pz = t; }
      const u = rho - px * sg, v = py - yc, r = Math.sqrt(u * u + v * v); let phi = Math.atan2(v, u); phi = phi < -A2 ? -A2 : phi > A2 ? A2 : phi;
      const cs = Math.cos(phi), sn = Math.sin(phi); px = (rho - (u * cs + v * sn)) * sg; py = yc + rho * phi + (v * cs - u * sn);
      if (r < rho) fac *= r / rho;                                                           // the inside of the curve was squeezed: distances there read long
      if (zAxis) { const t = px; px = pz; pz = t; }
    }
    if (wf & W_TWIST) {
      const w = F[o + 21], y0 = F[o + 22], y1 = F[o + 23], a = -w * ((py < y0 ? y0 : py > y1 ? y1 : py) - (y0 + y1) * 0.5), cs = Math.cos(a), sn = Math.sin(a), tx = px;
      fac /= Math.sqrt(1 + w * w * (px * px + pz * pz)); px = cs * tx - sn * pz; pz = sn * tx + cs * pz;
    }
    if (wf & W_TAPER) {
      const a = F[o + 24]; let t = (py - F[o + 25]) * F[o + 26]; t = t < 0 ? 0 : t > 1 ? 1 : t;
      const g = a > 0 ? 1 - a * t : 1 + a * (1 - t); px /= g; pz /= g; fac *= g * F[o + 27];
    }
  }
  const p0 = F[o + 34], p1 = F[o + 35], p2 = F[o + 36]; let d;
  switch (K.kind[i]) {
    case K_BOX: { const qx = Math.abs(px) - p0, qy = Math.abs(py) - p1, qz = Math.abs(pz) - p2, m = Math.max(qx, qy, qz);
      if (m <= 0) d = m - F[o + 37]; else { const ax = qx > 0 ? qx : 0, ay = qy > 0 ? qy : 0, az = qz > 0 ? qz : 0; d = Math.sqrt(ax * ax + ay * ay + az * az) - F[o + 37]; } break; }
    case K_BALL: d = Math.sqrt(px * px + py * py + pz * pz) - p0; break;
    case K_ELLIPSOID: d = ellipsoidDist(p0, p1, p2, px, py, pz); break;
    case K_CAPSULE: { const t = py < -p0 ? -p0 : py > p0 ? p0 : py, dy = py - t; d = Math.sqrt(px * px + dy * dy + pz * pz) - p1; break; }
    case K_ROUNDCONE: { const qx = Math.sqrt(px * px + pz * pz), qy = py + p0, b = F[o + 37], a = F[o + 38], h = F[o + 39], k = qy * a - qx * b;
      d = k < 0 ? Math.sqrt(qx * qx + qy * qy) - p1 : k > a * h ? Math.sqrt(qx * qx + (qy - h) * (qy - h)) - p2 : qx * a + qy * b - p1; break; }
    case K_CYLINDER: { const dx = Math.sqrt(px * px + pz * pz) - p0, dy = Math.abs(py) - p1, m = dx > dy ? dx : dy;
      if (m <= 0) d = m - p2; else { const ax = dx > 0 ? dx : 0, ay = dy > 0 ? dy : 0; d = Math.sqrt(ax * ax + ay * ay) - p2; } break; }
    case K_CONE: { const r1 = p0, r2 = p1, h = p2, qx = Math.sqrt(px * px + pz * pz), k2x = r2 - r1, k2y = 2 * h;
      const cax = qx - Math.min(qx, py < 0 ? r1 : r2), cay = Math.abs(py) - h; let t = ((r2 - qx) * k2x + (h - py) * k2y) / (k2x * k2x + k2y * k2y); t = t < 0 ? 0 : t > 1 ? 1 : t;
      const cbx = qx - r2 + k2x * t, cby = py - h + k2y * t, m = Math.sqrt(Math.min(cax * cax + cay * cay, cbx * cbx + cby * cby)); d = (cbx < 0 && cay < 0 ? -m : m) - F[o + 37]; break; }
    case K_TORUS: { const q = Math.sqrt(px * px + pz * pz) - p0; d = Math.sqrt(q * q + py * py) - p1; break; }
    case K_POLY: {                                     // an outline pushed through a depth; p3 says which way the outline faces
      const ax = F[o + 37], rd = F[o + 38]; let u, v, t;
      if (ax === 0) { u = px; v = py; t = pz; } else if (ax === 1) { u = px; v = pz; t = py; } else { u = pz; v = py; t = px; }
      const d2 = polyDist(K.pool, K.ptr[i], K.cnt[i], u, v) + rd, w = Math.abs(t) - p0 + rd, m = d2 > w ? d2 : w;
      if (m <= 0) d = m - rd; else { const a = d2 > 0 ? d2 : 0, b = w > 0 ? w : 0; d = Math.sqrt(a * a + b * b) - rd; }
      if (p1 > 0) { const ch = (d2 + w - 2 * rd + p1) * 0.7071067811865476; if (ch > d) d = ch; }      // a bevel: the rim cut at 45 degrees
      break; }
    case K_LATHE: d = polyDist(K.pool, K.ptr[i], K.cnt[i], Math.sqrt(px * px + pz * pz), py); break;
    case K_PLANES: { const pool = K.pool; d = -1e300; for (let j = 0, q = K.ptr[i], n = K.cnt[i]; j < n; j++, q += 4) { const v = pool[q] * px + pool[q + 1] * py + pool[q + 2] * pz - pool[q + 3]; if (v > d) d = v; } break; }
    case K_TUBE: d = tubeDist(K.pool, K.ptr[i], K.cnt[i], px, py, pz); break;
    default: d = 1e300;
  }
  d = d * fac * F[o + 12] - F[o + 13];
  const sh = F[o + 14]; if (sh > 0 && -d - sh > d) d = -d - sh;                                // hollow: only a wall of this thickness is kept
  if (out2 > 0) { const b = Math.sqrt(out2) * F[o + 15]; if (b > d) d = b; }
  return d;
}

// ---- what compile puts in the pool ----
const dedupe = (pts, eps = 1e-7) => pts.filter((p, i) => { const q = pts[(i + pts.length - 1) % pts.length]; return i === 0 && pts.length === 1 || Math.hypot(...p.map((v, k) => v - q[k])) > eps; });
// a smooth curve through the points (centripetal Catmull-Rom), as a finer run of points; extra values per point (a radius) ride along
export function smoothPath(pts, closed, maxOut = 64) {
  const n = pts.length; if (n < 3) return pts.map((p) => p.slice());
  const spans = closed ? n : n - 1, sub = Math.max(2, Math.min(8, Math.floor(maxOut / spans))), dim = pts[0].length, geo = Math.min(dim, 3), out = [];
  const at = (i) => closed ? pts[((i % n) + n) % n] : pts[Math.max(0, Math.min(n - 1, i))];
  const gap = (a, b) => { let s = 0; for (let k = 0; k < geo; k++) s += (a[k] - b[k]) ** 2; return Math.max(1e-6, Math.pow(s, 0.25)); };
  for (let i = 0; i < spans; i++) {
    const p0 = at(i - 1), p1 = at(i), p2 = at(i + 1), p3 = at(i + 2), t0 = 0, t1 = t0 + gap(p0, p1), t2 = t1 + gap(p1, p2), t3 = t2 + gap(p2, p3);
    for (let s = 0; s < sub; s++) {
      const t = t1 + (t2 - t1) * s / sub, q = new Array(dim);
      for (let k = 0; k < dim; k++) {
        const a1 = (t1 - t) / (t1 - t0) * p0[k] + (t - t0) / (t1 - t0) * p1[k], a2 = (t2 - t) / (t2 - t1) * p1[k] + (t - t1) / (t2 - t1) * p2[k], a3 = (t3 - t) / (t3 - t2) * p2[k] + (t - t2) / (t3 - t2) * p3[k];
        const b1 = (t2 - t) / (t2 - t0) * a1 + (t - t0) / (t2 - t0) * a2, b2 = (t3 - t) / (t3 - t1) * a2 + (t - t1) / (t3 - t1) * a3;
        q[k] = (t2 - t) / (t2 - t1) * b1 + (t - t1) / (t2 - t1) * b2;
      }
      out.push(q);
    }
  }
  if (!closed) out.push(pts[n - 1].slice());
  return out;
}
// an outline into the pool: per corner x, y, the edge back to the corner before it, 1 / that edge's length squared, and whether to skip it
export function pushPoly(pool, pts, skipAxis = false) {
  pts = dedupe(pts); const n = pts.length, ptr = pool.length;
  for (let i = 0; i < n; i++) { const v = pts[i], w = pts[(i + n - 1) % n], ex = w[0] - v[0], ey = w[1] - v[1]; pool.push(v[0], v[1], ex, ey, 1 / Math.max(1e-18, ex * ex + ey * ey), skipAxis && v[0] <= 1e-9 && w[0] <= 1e-9 ? 1 : 0); }
  return { ptr, cnt: n };
}
// a lathe's profile [radius, height] made into a closed outline: whatever lies between the line and the axis is solid
export function latheOutline(points, smooth) {
  let pts = points.map((p) => [Math.max(0, +p[0] || 0), +p[1] || 0]);
  if (smooth) pts = smoothPath(pts, false, 48).map((p) => [Math.max(0, p[0]), p[1]]);
  if (pts[0][0] > 1e-9) pts.unshift([0, pts[0][1]]); if (pts[pts.length - 1][0] > 1e-9) pts.push([0, pts[pts.length - 1][1]]);
  return dedupe(pts);
}
// a tube's joints [x, y, z, r] into the pool as pieces
export function pushTube(pool, joints) {
  const ptr = pool.length; let cnt = 0;
  for (let i = 0; i + 1 < joints.length || (joints.length === 1 && i === 0); i++) {
    const a = joints[i], b = joints[Math.min(i + 1, joints.length - 1)], bx = b[0] - a[0], by = b[1] - a[1], bz = b[2] - a[2], l2 = bx * bx + by * by + bz * bz, rr = a[3] - b[3], a2 = l2 - rr * rr, R = Math.sqrt(l2) / 2 + Math.max(a[3], b[3]);
    pool.push(a[0], a[1], a[2], a[3], bx, by, bz, b[3], l2, rr, l2 > 1e-14 ? a2 : -1, l2 > 1e-14 ? 1 / l2 : 0, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2, R); cnt++;
  }
  return { ptr, cnt };
}
// the planes of a pyramid: a base outline in x-z at y = -h/2 and an apex at y = +h/2
export function pushPyramid(pool, base, h) {
  const ptr = pool.length, n = base.length; pool.push(0, -1, 0, h / 2);
  let area = 0; for (let i = 0; i < n; i++) { const a = base[i], b = base[(i + 1) % n]; area += a[0] * b[1] - a[1] * b[0]; }
  for (let i = 0; i < n; i++) {
    const a = base[i], b = base[(i + 1) % n], ux = b[0] - a[0], uz = b[1] - a[1], vx = -a[0], vy = h, vz = -a[1];            // along the base edge, and up to the apex
    let nx = -uz * vy, ny = uz * vx - ux * vz, nz = ux * vy; if (area > 0) { nx = -nx; ny = -ny; nz = -nz; }                // u x v, turned to face outwards
    const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l; pool.push(nx, ny, nz, nx * a[0] + ny * (-h / 2) + nz * a[1]);
  }
  return { ptr, cnt: n + 1 };
}

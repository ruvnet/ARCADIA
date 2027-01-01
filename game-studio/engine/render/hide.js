// What stands behind something else, found out before anything is drawn. A few big solid boxes (walls, houses, containers) are drawn
// by the processor into a small picture that holds only how far away they are; then the box round each thing is asked: at every
// pixel it might touch, is something solid nearer than the nearest it can be? If so, nobody can see it, and it is not drawn.
//
// The idea is Greene and Kass's and, for a processor drawing it in the same frame, Intel's (Hasselgren, Andersson and
// Akenine-Moller, "Masked Software Occlusion Culling", 2016). This one is smaller and stricter: it knows boxes only, and it errs one
// way only. A pixel counts as covered when the whole of it lies inside a box's outline, and holds the farthest the box's face is
// anywhere in that pixel; a thing is asked about at every pixel its outline could touch, at the nearest it could be. So nothing
// is ever hidden that a ray from the eye would reach (tests/see.test.mjs casts them).
//
//   const H = createHider({ width: 192, height: 108 });      // plain JavaScript
//   const H = await fastHider(192, 108) || createHider(...)  // the same sums in WebAssembly, the same answer to the last bit
//   H.look(cam)                  cam: 16 numbers, see `camera` below: a new, empty picture
//   H.put(boxes, n)              n solid boxes, 12 numbers each: the middle, then three half-axes at right angles
//   H.ask(B, n, stride, out)     n boxes along the world's axes (middle, half sizes): out[i] = 1 where it is hidden. -> how many
//   H.depth                      the picture, one over the distance (0: nothing there), for looking at
//
// The sums on corners, edges and planes are done in 64 bits and the filling in 32, in the same order here and in tools/hide/src/lib.rs.
import { WASM } from '../../vendor/hide/hide.js';

const f = Math.fround, EPS = 2e-5, TINY = 1e-7, TILE = 8;

// What a camera is to this: where the eye is (3), the ray through the picture's corner (3) and how it changes from one pixel to the
// next across (3) and down (3), all of depth one; how near it sees (1), the least cosine between a ray and the way it looks (1), and
// two spare. e: the camera's matrix in the world, p: its projection matrix, both as three.js keeps them (by columns)
export function camera(e, p, W, H, near, out = new Float64Array(16)) {
  const kx = 2 / (W * p[0]), ky = -2 / (H * p[5]), x0 = (p[8] - 1) / p[0], y0 = (p[9] + 1) / p[5];
  for (let c = 0; c < 3; c++) { out[c] = e[12 + c]; out[3 + c] = e[c] * x0 + e[4 + c] * y0 - e[8 + c]; out[6 + c] = e[c] * kx; out[9 + c] = e[4 + c] * ky; }
  let far = 0; for (const x of [0, W]) for (const y of [0, H]) { let l = 0; for (let c = 0; c < 3; c++) { const r = out[3 + c] + out[6 + c] * x + out[9 + c] * y; l += r * r; } far = Math.max(far, l); }
  out[12] = near; out[13] = 1 / Math.sqrt(far); out[14] = out[15] = 0; return out;
}

export function createHider({ width: W = 192, height: H = 108 } = {}) {
  const depth = new Float32Array(W * H), TW = Math.ceil(W / TILE), TH = Math.ceil(H / TILE), least = new Float32Array(TW * TH), cam = new Float64Array(16), ea = new Float64Array(12), eb = new Float64Array(12), ec = new Float64Array(12), pa = new Float64Array(3), pb = new Float64Array(3), pc = new Float64Array(3); let settled = true;
  // the way the camera looks, and across and down as they are measured in pixels, for finding where a corner falls
  const fw = new Float64Array(3), ax = new Float64Array(3), ay = new Float64Array(3); let cx = 0, cy = 0;

  function look(c) {
    cam.set(c); depth.fill(0); least.fill(0); settled = true;
    // from the ray's changes back to the camera's axes: rx = right * kx, ry = up * ky, and r0 = right * x0 + up * y0 + forward
    const xx = cam[6] * cam[6] + cam[7] * cam[7] + cam[8] * cam[8], yy = cam[9] * cam[9] + cam[10] * cam[10] + cam[11] * cam[11];
    for (let k = 0; k < 3; k++) { ax[k] = cam[6 + k] / xx; ay[k] = cam[9 + k] / yy; }
    cx = -(cam[3] * ax[0] + cam[4] * ax[1] + cam[5] * ax[2]); cy = -(cam[3] * ay[0] + cam[4] * ay[1] + cam[5] * ay[2]);
    for (let k = 0; k < 3; k++) fw[k] = cam[3 + k] + cam[6 + k] * cx + cam[9 + k] * cy;
  }

  // one solid box
  function box(q, o) {
    const mx = q[o] - cam[0], my = q[o + 1] - cam[1], mz = q[o + 2] - cam[2]; let front = 0, gap = 0, planes = 0;
    for (let k = 0; k < 3; k++) {
      const x = q[o + 3 + k * 3], y = q[o + 4 + k * 3], z = q[o + 5 + k * 3], l2 = x * x + y * y + z * z, l = Math.sqrt(l2), at = -(mx * x + my * y + mz * z) / l2; if (!(l > 1e-6)) return 0;      // (at: where the eye is along this axis, in half-lengths)
      const s = at > 1 ? 1 : at < -1 ? -1 : 0; if (!s) continue; const d = (Math.abs(at) - 1) * l; gap += d * d; front |= s > 0 ? 2 << (k * 2) : 1 << (k * 2);
      const nx = -s * x / (l * d), ny = -s * y / (l * d), nz = -s * z / (l * d), a = nx * cam[6] + ny * cam[7] + nz * cam[8], b = nx * cam[9] + ny * cam[10] + nz * cam[11];
      pa[planes] = a; pb[planes] = b; pc[planes] = nx * cam[3] + ny * cam[4] + nz * cam[5] + Math.min(a, 0) + Math.min(b, 0); planes++;
    }
    if (!planes || Math.sqrt(gap) * cam[13] <= cam[12] * 1.01) return 0;      // (the eye is in it, or so close that the camera cuts it open)
    // the outline: the edges between a side that is seen and one that is not, each as a line across the picture
    let edges = 0;
    for (let k = 0; k < 3; k++) { const i = (k + 1) % 3, j = (k + 2) % 3, kx = q[o + 3 + k * 3], ky = q[o + 4 + k * 3], kz = q[o + 5 + k * 3];
      for (let n = 0; n < 4; n++) {
        const si = n & 1 ? 1 : -1, sj = n & 2 ? 1 : -1, fi = front >> (i * 2 + (n & 1)) & 1, fj = front >> (j * 2 + (n >> 1)) & 1; if (fi === fj) continue;
        const dx = q[o + 3 + i * 3] * si + q[o + 3 + j * 3] * sj, dy = q[o + 4 + i * 3] * si + q[o + 4 + j * 3] * sj, dz = q[o + 5 + i * 3] * si + q[o + 5 + j * 3] * sj, vx = mx + dx, vy = my + dy, vz = mz + dz;
        let nx = vy * kz - vz * ky, ny = vz * kx - vx * kz, nz = vx * ky - vy * kx; if (nx * mx + ny * my + nz * mz < 0) { nx = -nx; ny = -ny; nz = -nz; }
        const a = nx * cam[6] + ny * cam[7] + nz * cam[8], b = nx * cam[9] + ny * cam[10] + nz * cam[11], c = nx * cam[3] + ny * cam[4] + nz * cam[5], g = Math.sqrt(a * a + b * b); if (!(g > 0)) { if (c < 0) return 0; continue; }
        ea[edges] = a / g; eb[edges] = b / g; ec[edges] = c / g + Math.min(a / g, 0) + Math.min(b / g, 0) - 0.02; edges++;
      } }
    // the rows it may cover
    let y0 = 0, y1 = H - 1, lo = Infinity, hi = -Infinity;
    for (let n = 0; n < 8; n++) { let x = mx, y = my, z = mz; for (let k = 0; k < 3; k++) { const s = n >> k & 1 ? 1 : -1; x += q[o + 3 + k * 3] * s; y += q[o + 4 + k * 3] * s; z += q[o + 5 + k * 3] * s; }
      const w = x * fw[0] + y * fw[1] + z * fw[2]; if (!(w > 1e-4)) { lo = -Infinity; hi = Infinity; break; } const v = (x * ay[0] + y * ay[1] + z * ay[2]) / w + cy; if (v < lo) lo = v; if (v > hi) hi = v; }
    if (lo > y0) y0 = Math.floor(lo); if (hi < y1) y1 = Math.floor(hi); if (y0 > y1) return 0; settled = false;
    // (each side's plane in 32 bits, set back by more than the rounding can bring it forward)
    const A0 = f(pa[0]), A1 = f(pa[1]), A2 = f(pa[2]), s0 = 4e-7 * W * Math.abs(pa[0]), s1 = 4e-7 * W * Math.abs(pa[1]), s2 = 4e-7 * W * Math.abs(pa[2]), rowOf = (k, slack, y) => { const r = pb[k] * y + pc[k]; return f(r - Math.abs(r) * EPS - slack - TINY); };
    for (let y = y0; y <= y1; y++) {
      let l = 0, h = W - 1;
      for (let n = 0; n < edges; n++) { const a = ea[n], k = eb[n] * y + ec[n]; if (a > 0) { const t = Math.ceil(-k / a); if (t > l) l = t; } else if (a < 0) { const t = Math.floor(-k / a); if (t < h) h = t; } else if (k < 0) h = -1; }
      if (l > h) continue; const row = y * W, R0 = rowOf(0, s0, y);
      if (planes === 1) for (let x = l; x <= h; x++) { const v = f(f(A0 * x) + R0); if (v > depth[row + x]) depth[row + x] = v; }
      else { const R1 = rowOf(1, s1, y);
        if (planes === 2) for (let x = l; x <= h; x++) { let v = f(f(A0 * x) + R0); const u = f(f(A1 * x) + R1); if (u < v) v = u; if (v > depth[row + x]) depth[row + x] = v; }
        else { const R2 = rowOf(2, s2, y); for (let x = l; x <= h; x++) { let v = f(f(A0 * x) + R0); const u = f(f(A1 * x) + R1), t = f(f(A2 * x) + R2); if (u < v) v = u; if (t < v) v = t; if (v > depth[row + x]) depth[row + x] = v; } } }
    }
    return 1;
  }
  function put(q, n) { let k = 0; for (let i = 0; i < n; i++) k += box(q, i * 12); return k; }

  // the least of each tile of eight by eight, so that most questions are answered a tile at a time
  function settle() {
    settled = true;
    for (let j = 0; j < TH; j++) for (let i = 0; i < TW; i++) { let m = Infinity; const y1 = Math.min(H, j * TILE + TILE), x1 = Math.min(W, i * TILE + TILE); for (let y = j * TILE; y < y1; y++) for (let x = i * TILE; x < x1; x++) { const v = depth[y * W + x]; if (v < m) m = v; } least[j * TW + i] = m; }
  }
  function hidden(B, o) {
    const mx = B[o] - cam[0], my = B[o + 1] - cam[1], mz = B[o + 2] - cam[2], hx = B[o + 3], hy = B[o + 4], hz = B[o + 5];
    const w = mx * fw[0] + my * fw[1] + mz * fw[2], near = w - (Math.abs(fw[0]) * hx + Math.abs(fw[1]) * hy + Math.abs(fw[2]) * hz); if (!(near > cam[12])) return 0;
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (let n = 0; n < 8; n++) { const x = n & 1 ? mx + hx : mx - hx, y = n & 2 ? my + hy : my - hy, z = n & 4 ? mz + hz : mz - hz, d = x * fw[0] + y * fw[1] + z * fw[2], u = (x * ax[0] + y * ax[1] + z * ax[2]) / d + cx, v = (x * ay[0] + y * ay[1] + z * ay[2]) / d + cy; if (u < x0) x0 = u; if (u > x1) x1 = u; if (v < y0) y0 = v; if (v > y1) y1 = v; }
    x0 = Math.floor(x0 - 0.1); x1 = Math.floor(x1 + 0.1); y0 = Math.floor(y0 - 0.1); y1 = Math.floor(y1 + 0.1); if (x0 < 0) x0 = 0; if (y0 < 0) y0 = 0; if (x1 > W - 1) x1 = W - 1; if (y1 > H - 1) y1 = H - 1; if (x0 > x1 || y0 > y1) return 0;
    const at = f((1 / near) * (1 + EPS) + TINY), i0 = x0 >> 3, i1 = x1 >> 3, j1 = y1 >> 3;
    for (let j = y0 >> 3; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      if (least[j * TW + i] > at) continue; const ya = Math.max(y0, j * TILE), yb = Math.min(y1, j * TILE + 7), xa = Math.max(x0, i * TILE), xb = Math.min(x1, i * TILE + 7);
      for (let y = ya; y <= yb; y++) for (let x = xa; x <= xb; x++) if (!(depth[y * W + x] > at)) return 0;
    }
    return 1;
  }
  function ask(B, n, stride, out) { if (!settled) settle(); let k = 0; for (let i = 0; i < n; i++) k += out[i] = hidden(B, i * stride); return k; }
  return { width: W, height: H, depth, look, put, ask, fast: false };
}

// The same in WebAssembly, four pixels at a time. null where the browser will not have it (then the plain one above does the work)
export async function fastHider(W = 192, H = 108, room = 4096) {
  try {
    const raw = atob(WASM), bytes = new Uint8Array(raw.length); for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
    const { instance: { exports: X } } = await WebAssembly.instantiate(bytes, {});
    if (X.begin(W, H, room) !== 1) return null; const mem = X.memory.buffer, cam = new Float64Array(mem, X.cam_at(), 16), boxes = new Float64Array(mem, X.box_at(), room * 12), ask = new Float64Array(mem, X.ask_at(), room * 6), out = new Uint8Array(mem, X.out_at(), room), depth = new Float32Array(mem, X.depth_at(), W * H);
    return { width: W, height: H, depth, fast: true,
      look(c) { cam.set(c); X.look(); },
      put(q, n) { let k = 0; for (let i = 0; i < n; i += room) { const m = Math.min(room, n - i); for (let j = 0; j < m * 12; j++) boxes[j] = q[i * 12 + j]; k += X.put(m); } return k; },
      ask(B, n, stride, into) { let k = 0; for (let i = 0; i < n; i += room) { const m = Math.min(room, n - i); for (let j = 0, o = i * stride, p = 0; j < m; j++, o += stride) { ask[p++] = B[o]; ask[p++] = B[o + 1]; ask[p++] = B[o + 2]; ask[p++] = B[o + 3]; ask[p++] = B[o + 4]; ask[p++] = B[o + 5]; } k += X.ask(m); for (let j = 0; j < m; j++) into[i + j] = out[j]; } return k; } };
  } catch { return null; }
}

// A tree's picture of itself, for when it stands far off: the tree seen from eight sides, each as a small cut-out with the colour of
// what is seen there, which way it faces and how much sky it sees, so that it is lit where it stands like the tree it stands for.
// Drawn with plain arithmetic (raster.js) wherever the tree is grown: no graphics card is asked, so a worker or a test can do it.
//
//   const P = picture(T, G, { size: 128, leaf, bark }) -> { levels: [{ w, h, data }], views: 8, wide, low, tall, size, cut }
//     T: a grown tree (tree.js), G: { wood, leaves } of a middling level; leaf, bark: the pictures its cards and its wood are drawn with
//     one sheet, eight cells across and two rows down: above, colour as the eye sees it and cover; below, facing (x, y as seen), sky, and what it is (leaf or wood)
//     wide, low, tall: what a cell shows, in metres (the tree stands in the middle of its foot)
import { clamp } from './sums.js';
import { page, fill, pick } from './raster.js';
import { toL, toS, covered } from './paint.js';

export const VIEWS = 8, TIP = 0.14;      // seen from so many sides, and from a little above (radians)

// The crown in a tree's picture, for whoever draws it from above (render/leafage.js far): foot: where it begins, as a share of the picture's height; mid, half: the height of
// its middle and half of what it is high, metres; wide: half of what it is across; point: how pointed it is, 0 round to 1 a spire; stem: half of what the trunk is across
// where the crown begins (0 where there is none to be seen), and bark: its colour there, 0 to 1 as the picture has it
export function crownIn(P) {
  // (by how much leaf there is in each row of the picture: a few sprays that hang down beside the trunk are not the crown)
  const L = P.levels[0], n = P.size, cut = Math.min(P.cut, 110), W = new Float32Array(n), M = new Float32Array(n); for (let v = 0; v < P.views; v++) for (let y = 0; y < n; y++) { let a = n, b = -1; for (let x = 0; x < n; x++) { const q = (y * L.w + v * n + x) * 4; if (L.data[q + 3] >= cut && L.data[q + n * L.w * 4 + 3] > 100) { if (x < a) a = x; b = x; M[y] += 1 / P.views; } } W[y] += Math.max(0, b - a + 1) / P.views; }
  const most = Math.max(...M); let top = -1, end = -1, wide = 0; if (!(most > 0.6)) return { foot: 0, mid: P.low + P.tall / 2, half: P.tall / 2, wide: P.wide / 2, point: 0, stem: 0, bark: [0, 0, 0] };
  for (let y = 0; y < n; y++) if (M[y] > 0.4) { if (top < 0) top = y; if (M[y] >= most * 0.36) { end = y; wide = Math.max(wide, W[y]); } } const near = W[Math.min(n - 1, Math.round(top + (end + 1 - top) * 0.15))], f = 1 - (end + 1) / n, foot = P.low + f * P.tall < P.tall * 0.08 ? 0 : f, h1 = P.low + P.tall, h0 = P.low + foot * P.tall;
  let px = 0, rows = 0; const bark = [0, 0, 0]; if (foot) for (let v = 0; v < P.views; v++) for (let y = end + 1; y <= end + Math.ceil((n - 1 - end) * 0.5); y++, rows++) for (let x = Math.floor(n * 0.36); x < n * 0.64; x++) { const q = (y * L.w + v * n + x) * 4; if (L.data[q + 3] >= cut && L.data[q + n * L.w * 4 + 3] < 90) { px++; for (let k = 0; k < 3; k++) bark[k] += L.data[q + k] / 255; } }
  return { foot, mid: (h1 + h0) / 2, half: (h1 - h0) / 2, wide: wide / n * P.wide / 2, point: Math.max(0, Math.min(1, 1 - near / (0.71 * wide))), stem: px ? px / rows / n * P.wide / 2 : 0, bark: bark.map((c) => c / (px || 1)) };
}
export function picture(T, G, o = {}) {
  const size = o.size || 128, ss = o.veil ? 4 : 3, N = size * ss, parts = [{ ...G.wood, tex: null, wood: true }]; if (G.leaves && G.leaves.count && o.leaf) parts.push({ ...G.leaves, tex: o.leaf });
  let r = 0.2, hi = 0.2, lo = 0; for (const p of parts) for (let i = 0; i < p.position.length; i += 3) { r = Math.max(r, Math.hypot(p.position[i], p.position[i + 2])); hi = Math.max(hi, p.position[i + 1]); lo = Math.min(lo, p.position[i + 1]); } lo = Math.max(lo, -0.12 * hi);
  const wide = r * 2.04, tall = (hi - lo) * 1.03, W = size * VIEWS, H = size * 2, C = new Float32Array(W * size * 4), F = new Float32Array(W * size * 4), ct = Math.cos(TIP), st = Math.sin(TIP), tex = [0, 0, 0, 0], bk = o.bark && o.bark.colour.levels.at(-1).data, wood = bk ? [toL(bk[0] / 255), toL(bk[1] / 255), toL(bk[2] / 255)] : [0.115, 0.092, 0.075];
  for (let v = 0; v < VIEWS; v++) {
    // the eye stands at this bearing: right is across it, up is up, and the picture is flat (no nearer thing looks larger)
    const a = v / VIEWS * Math.PI * 2, rx = Math.cos(a), rz = -Math.sin(a), fx = Math.sin(a), fz = Math.cos(a), P = page(N, N), view = (x, y, z, out) => { const d = x * fx + z * fz, u = x * rx + z * rz; out[0] = (u / wide + 0.5) * N; out[1] = (1 - (y - lo) / tall) * N; out[2] = 1000 - d * ct - y * st; };
    parts.forEach((p, i) => fill(P, p, i, view, { flat: true, bias: 0.6, per: ss }));
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      let n = 0, c0 = 0, c1 = 0, c2 = 0, n0 = 0, n1 = 0, sky = 0, leaf = 0;
      for (let j = 0; j < ss; j++) for (let i = 0; i < ss; i++) {
        const q = (y * ss + j) * N + x * ss + i, id = P.id[q]; if (id < 0) continue; const pi = (id / 16777216) | 0, t = (id - pi * 16777216) * 3, p = parts[pi], A = p.index[t], B = p.index[t + 1], D = p.index[t + 2], u = P.u[q], w = P.v[q], k = 1 - u - w, I = (L, m, e) => u * L[A * m + e] + w * L[B * m + e] + k * L[D * m + e]; let r0, g0, b0;
        if (p.tex) { pick(p.tex, I(p.uv, 2, 0), I(p.uv, 2, 1), 1.5, tex); const s = 0.90 + 0.20 * I(p.look, 4, 1); r0 = toL(tex[0] / 255) * s; g0 = toL(tex[1] / 255) * s; b0 = toL(tex[2] / 255) * s; leaf++; } else { const kind = Math.round(p.look[A * 4 + 3]), m = I(p.look, 4, 2), c = kind === 1 ? [0.17, 0.135, 0.10] : kind === 2 ? [0.20, 0.195, 0.18] : wood; r0 = c[0] + (0.05 - c[0]) * m; g0 = c[1] + (0.075 - c[1]) * m; b0 = c[2] + (0.02 - c[2]) * m; }
        const nx = I(p.normal, 3, 0), ny = I(p.normal, 3, 1), nz = I(p.normal, 3, 2); c0 += r0; c1 += g0; c2 += b0; n0 += nx * rx + nz * rz; n1 += ny; sky += I(p.look, 4, p.wood ? 1 : 0); n++;
      }
      const q = (y * W + v * size + x) * 4; if (n) { C[q] = c0 / n; C[q + 1] = c1 / n; C[q + 2] = c2 / n; const l = Math.max(1, Math.hypot(n0 / n, n1 / n)); F[q] = n0 / n / l; F[q + 1] = n1 / n / l; F[q + 2] = sky / n; F[q + 3] = leaf / n; } C[q + 3] = n / (ss * ss);
    }
  }
  // a leader or a twig that is thinner than a texel comes and goes along its length: bits that hang by themselves over the top of a crown are left out
  if (T.S?.habit === 'stem') for (let v = 0; v < VIEWS; v++) { const of = new Int32Array(size * size).fill(-1), sums = [], at = (x, y) => (y * W + v * size + x) * 4 + 3; for (let i = 0; i < size * size; i++) { if (of[i] >= 0 || C[at(i % size, (i / size) | 0)] < 0.2) continue; const n = sums.length, open = [i]; let s = 0; of[i] = n; while (open.length) { const p = open.pop(), x = p % size, y = (p / size) | 0; s++; for (let b = -1; b < 2; b++) for (let a = -1; a < 2; a++) { const X = x + a, Y = y + b, q = Y * size + X; if (X < 0 || Y < 0 || X >= size || Y >= size || of[q] >= 0 || C[at(X, Y)] < 0.2) continue; of[q] = n; open.push(q); } } sums.push(s); } const most = Math.max(0, ...sums); for (let i = 0; i < size * size; i++) if (of[i] >= 0 && sums[of[i]] < most * 0.03) C[at(i % size, (i / size) | 0)] = 0; }
  // Cover is kept, at its own size and at the smaller ones (paint.js says why): as many texels are leaf as there is leaf in all of them together, so that a thin
  // crown stays thin. What lies outside takes on the colour next to it
  const levels = [], cut = 0.42; let c = C, f = F, w = W, h = size; const share = new Array(VIEWS).fill(0); for (let y = 0; y < size; y++) for (let x = 0; x < W; x++) share[(x / size) | 0] += C[(y * W + x) * 4 + 3]; for (let v = 0; v < VIEWS; v++) share[v] /= size * size;
  while (true) {
    const s = h, d = new Uint8Array(w * h * 2 * 4), C2 = c.slice(), F2 = f.slice(), lift = share.map((want, v) => { if (o.veil) return 1; let a = 0.4, b = 12; for (let i = 0; i < 12; i++) { const m = Math.sqrt(a * b); if (covered(c, w, v * s, 0, v * s + s, s, m, cut, (p) => c[p * 4 + 3]) < want) a = m; else b = m; } return b; });
    for (let turn = 0; turn < Math.min(6, s >> 2); turn++) { const was = C2.slice(), wf = F2.slice(), full = (p) => was[p * 4] + was[p * 4 + 1] + was[p * 4 + 2] > 0; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const p = y * w + x; if (full(p)) continue; const cell = (x / s) | 0; let n = 0, a = [0, 0, 0, 0, 0, 0, 0]; for (const [i, j] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const X = x + i, Y = y + j; if (Y < 0 || Y >= h || X < cell * s || X >= (cell + 1) * s) continue; const q = Y * w + X; if (!full(q)) continue; n++; for (let k = 0; k < 3; k++) a[k] += was[q * 4 + k]; for (let k = 0; k < 4; k++) a[3 + k] += wf[q * 4 + k]; } if (n) { for (let k = 0; k < 3; k++) C2[p * 4 + k] = a[k] / n; for (let k = 0; k < 4; k++) F2[p * 4 + k] = a[3 + k] / n; } } }
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const p = (y * w + x) * 4, q = ((y + h) * w + x) * 4; for (let k = 0; k < 3; k++) d[p + k] = clamp(toS(clamp(C2[p + k], 0, 1)) * 255 + 0.5, 0, 255); d[p + 3] = clamp(c[p + 3] * lift[(x / s) | 0] * 255 + 0.5, 0, 255); d[q] = clamp((F2[p] * 0.5 + 0.5) * 255 + 0.5, 0, 255); d[q + 1] = clamp((F2[p + 1] * 0.5 + 0.5) * 255 + 0.5, 0, 255); d[q + 2] = clamp(F2[p + 2] * 255 + 0.5, 0, 255); d[q + 3] = clamp(F2[p + 3] * 255 + 0.5, 0, 255); }
    levels.push({ w, h: h * 2, data: d }); if (h <= 8) break;
    const X2 = w >> 1, H2 = h >> 1, c2 = new Float32Array(X2 * H2 * 4), f2 = new Float32Array(X2 * H2 * 4); for (let y = 0; y < H2; y++) for (let x = 0; x < X2; x++) { let n = 0; const q = (y * X2 + x) * 4; for (const [i, j] of [[0, 0], [1, 0], [0, 1], [1, 1]]) { const p = ((y * 2 + j) * w + x * 2 + i) * 4, k = c[p + 3]; n += k; for (let e = 0; e < 3; e++) c2[q + e] += c[p + e] * k; for (let e = 0; e < 4; e++) f2[q + e] += f[p + e] * k; } if (n > 0) { for (let e = 0; e < 3; e++) c2[q + e] /= n; for (let e = 0; e < 4; e++) f2[q + e] /= n; } c2[q + 3] = n / 4; } c = c2; f = f2; w = X2; h = H2;
  }
  return { levels, views: VIEWS, wide, low: lo, tall, size, cut: cut * 255, veil: !!o.veil, wrap: false, mean: o.leaf?.mean };
}

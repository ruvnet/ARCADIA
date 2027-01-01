// A small painter: leaves, petals, needles and bark drawn into numbers, with no canvas, so that it runs in a worker, in a page and in
// Node alike and gives the same picture in all three. Shapes are laid one over another, each with a soft edge one texel wide.
//
//   const C = canvas(512, 512);   C.blade({ x, y, x1, y1, wide, bend, shape, paint });   C.dot(...);   C.stroke(...)
//   cutout(C, cells) -> { levels: [{ w, h, data }] }      every size of the picture down to a few texels, ready for the graphics card
//
// What is cut out of a card is told by its cover: a texel is leaf or it is not (half cover is the line). Averaged down, a picture of
// thin things falls below that line everywhere and a wood goes bald with distance. So in each smaller size the cover is lifted until
// as great a share of the cell is leaf as in the full picture (Castano, "Computing Alpha Mipmaps", 2010). And what lies outside a
// leaf is given the colour of the leaf next to it, so that no pale or black line runs round an edge when it is seen small.
import { clamp, hash } from './sums.js';

const LIN = Float32Array.from({ length: 256 }, (_, i) => { const c = i / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }), toL = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4), toS = (l) => (l <= 0.0031308 ? l * 12.92 : 1.055 * Math.pow(l, 1 / 2.4) - 0.055);

export function canvas(w, h) {
  const rgb = new Float32Array(w * h * 3), a = new Float32Array(w * h), ink = [0, 0, 0, 1], own = new Uint16Array(w * h), stalks = [null]; let now = 0, X0 = 0, Y0 = 0, X1 = w, Y1 = h;
  const lay = (p, c, k) => { if (k <= 0) return; if (k > 1) k = 1; const q = p * 3, b = a[p], n = k + b * (1 - k); rgb[q] = (c[0] * k + rgb[q] * b * (1 - k)) / n; rgb[q + 1] = (c[1] * k + rgb[q + 1] * b * (1 - k)) / n; rgb[q + 2] = (c[2] * k + rgb[q + 2] * b * (1 - k)) / n; a[p] = n; if (k > 0.5) own[p] = now; };
  const C = {
    w, h, rgb, a, own, stalks,
    // what is drawn from now on is one leaf, held at (x, y) and free to turn about it by so much (radians); without a word it is wood, and still
    leaf(x, y, free) { if (x == null) now = 0; else { now = stalks.length; stalks.push([x, y, free]); } return C; },
    // draw only inside this part from now on: [x, y, w, h] in texels
    within(r) { X0 = r[0]; Y0 = r[1]; X1 = r[0] + r[2]; Y1 = r[1] + r[3]; return C; },
    // every texel of a box: f(x, y, ink) says what cover it has there (0 to 1) and leaves its colour in ink
    each(x0, y0, x1, y1, f) { x0 = Math.max(X0, Math.floor(x0)); y0 = Math.max(Y0, Math.floor(y0)); x1 = Math.min(X1 - 1, Math.ceil(x1)); y1 = Math.min(Y1 - 1, Math.ceil(y1)); for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const k = f(x + 0.5, y + 0.5, ink); if (k > 0.002) lay(y * w + x, ink, k); } },
    // what is there already is darkened (a shadow one petal throws on the next); nothing is added to the cover
    shade(x, y, r, k, o = {}) { const sx = o.sx ?? 1, sy = o.sy ?? 1; const x0 = Math.max(X0, Math.floor(x - r * sx)), x1 = Math.min(X1 - 1, Math.ceil(x + r * sx)), y0 = Math.max(Y0, Math.floor(y - r * sy)), y1 = Math.min(Y1 - 1, Math.ceil(y + r * sy)); for (let j = y0; j <= y1; j++) for (let i = x0; i <= x1; i++) { const p = j * w + i; if (a[p] <= 0) continue; const d = Math.hypot((i + 0.5 - x) / sx, (j + 0.5 - y) / sy) / r; if (d >= 1) continue; const m = 1 - k * (1 - d) * (1 - d) * (1 + 2 * d); rgb[p * 3] *= m; rgb[p * 3 + 1] *= m * (o.warm ? 0.985 : 1); rgb[p * 3 + 2] *= m; } },
    // A leaf, a petal, a needle: from its foot (x, y) to its tip (x1, y1), half as wide at its widest as `wide`, its middle line
    // bent sideways by `bend` of its length. shape(t) -> 0 to 1, how wide it is at t along it. paint(t, s, ink, x, y): its colour
    // at t along and s across (-1 to 1); it may give back a cover of its own (a bitten edge, a hole)
    blade(o) {
      const dx = o.x1 - o.x, dy = o.y1 - o.y, L = Math.hypot(dx, dy) || 1, ux = dx / L, uy = dy / L, W = o.wide, B = (o.bend || 0) * L, m = W + Math.abs(B) + 1.5, cx = [o.x, o.x1], cy = [o.y, o.y1], shape = o.shape || oval;
      C.each(Math.min(...cx) - m, Math.min(...cy) - m, Math.max(...cx) + m, Math.max(...cy) + m, (x, y, c) => {
        const px = x - o.x, py = y - o.y, along = px * ux + py * uy, t = along / L; if (t < -0.02 || t > 1.02) return 0; const tt = t < 0 ? 0 : t > 1 ? 1 : t, side = px * -uy + py * ux - B * 4 * tt * (1 - tt), hw = W * shape(tt, side), slope = 1 / Math.sqrt(1 + (B * 4 * (1 - 2 * tt) / L) ** 2);
        let k = (hw - Math.abs(side)) * slope + 0.5; k = Math.min(k, along + 0.7, L - along + 0.7); if (k <= 0) return 0; if (k > 1) k = 1; const own = o.paint(tt, hw > 0.01 ? clamp(side / hw, -1, 1) : 0, c, x, y); return own == null ? k : k * own;
      });
    },
    dot(x, y, r, col, k = 1) { C.each(x - r - 1, y - r - 1, x + r + 1, y + r + 1, (i, j, c) => { c[0] = col[0]; c[1] = col[1]; c[2] = col[2]; return clamp(r - Math.hypot(i - x, j - y) + 0.5, 0, 1) * k; }); },
    // a stem: r0 thick at its foot, r1 at its end
    stroke(x, y, x1, y1, r0, r1, col, bend = 0) { C.blade({ x, y, x1, y1, wide: 1, bend, shape: (t) => r0 + (r1 - r0) * t, paint: (t, s, c) => { const k = 1.12 - 0.30 * Math.max(0, s) + 0.12 * Math.min(0, -s); c[0] = col[0] * k; c[1] = col[1] * k; c[2] = col[2] * k; } }); },
  };
  return C;
}
export const oval = (t) => Math.sqrt(Math.max(0, 1 - (2 * t - 1) ** 2));

// chance that repeats: smooth lumps on a sheet nx by ny cells wide whose right edge joins its left and its foot its head (0 to 1)
export function tiled(x, y, nx, ny, seed) {
  const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v), X = (k) => ((k % nx) + nx) % nx, Y = (k) => ((k % ny) + ny) % ny, at = (p, q) => hash(X(p), Y(q), seed) / 4294967296;
  const p = at(i, j), q = at(i + 1, j), r = at(i, j + 1), s = at(i + 1, j + 1); return (p + (q - p) * a) * (1 - b) + (r + (s - r) * a) * b;
}

// How much of a stretch of a picture lies above the line, read as a card reads it: between texels too (at nine places to a texel; a large stretch by its texels alone).
// Counting texels is not enough where leaves are islands a texel or two wide: read between, they are smaller than they were counted, and a thin crown goes bald as it draws away
export function covered(A, w, x0, y0, x1, y1, mul, line, at = (p) => A[p]) {
  const cw = x1 - x0, ch = y1 - y0; let n = 0; if (cw > 64) { for (let j = y0; j < y1; j++) for (let i = x0; i < x1; i++) if (at(j * w + i) * mul >= line) n++; return n / (cw * ch); }
  const v = (i, j) => Math.min(1, at(Math.min(y1 - 1, Math.max(y0, j)) * w + Math.min(x1 - 1, Math.max(x0, i))) * mul); for (let j = y0 - 1; j < y1; j++) for (let i = x0 - 1; i < x1; i++) {
    const a = v(i, j), b = v(i + 1, j), c = v(i, j + 1), d = v(i + 1, j + 1), up = (a >= line) + (b >= line) + (c >= line) + (d >= line), ex = i < x0 || i === x1 - 1 ? 0.5 : 1, ey = j < y0 || j === y1 - 1 ? 0.5 : 1; if (!up) continue; if (up === 4) { n += ex * ey; continue; }
    let k = 0; for (let q = 0; q < 3; q++) for (let p = 0; p < 3; p++) { const fu = (p + 0.5) / 3, fv = (q + 0.5) / 3; if ((a * (1 - fu) + b * fu) * (1 - fv) + (c * (1 - fu) + d * fu) * fv >= line) k++; } n += k / 9 * ex * ey; }
  return n / (cw * ch);
}

// Every size of a cut-out picture. cells: [[x, y, w, h], ...] in texels of the full size, each a picture by itself: what is leaf in one
// says nothing about its neighbour. Kept until a cell would be smaller than two texels. (o.veil: bare twigs, which are blended and not cut: their cover is left
// as it is averaged)
export function cutout(C, cells, o = {}) {
  const levels = [], cut = o.cut ?? 128; let w = C.w, h = C.h, rgb = new Float32Array(w * h * 3), a = new Float32Array(C.a); for (let i = 0; i < w * h * 3; i++) rgb[i] = toL(clamp(C.rgb[i], 0, 1)) * a[(i / 3) | 0];
  const least = Math.min(...cells.map((c) => Math.min(c[2], c[3]))), depth = Math.max(1, Math.floor(Math.log2(least / (o.end ?? 4))) + 1), flat = [];
  for (let l = 0; l < depth; l++) {
    flat.push({ w, h, rgb, a }); if (l === depth - 1) break; const W = w >> 1, H = h >> 1, r2 = new Float32Array(W * H * 3), a2 = new Float32Array(W * H);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const p = y * 2 * w + x * 2, q = y * W + x; a2[q] = (a[p] + a[p + 1] + a[p + w] + a[p + w + 1]) / 4; for (let k = 0; k < 3; k++) r2[q * 3 + k] = (rgb[p * 3 + k] + rgb[p * 3 + 3 + k] + rgb[(p + w) * 3 + k] + rgb[(p + w) * 3 + 3 + k]) / 4; } rgb = r2; a = a2; w = W; h = H;
  }
  // colours outside a leaf come from the size below, down to the plain average of the whole cell
  const col = new Array(depth); for (let l = depth - 1; l >= 0; l--) { const F = flat[l], c = col[l] = new Float32Array(F.w * F.h * 3), D = flat[l + 1], d = col[l + 1]; let mean = [0.2, 0.2, 0.2], s = 0, m = [0, 0, 0]; if (!D) { for (let p = 0; p < F.w * F.h; p++) { s += F.a[p]; for (let k = 0; k < 3; k++) m[k] += F.rgb[p * 3 + k]; } if (s > 0) mean = m.map((v) => v / s); }
    for (let y = 0; y < F.h; y++) for (let x = 0; x < F.w; x++) { const p = y * F.w + x, A = F.a[p], q = D ? ((y >> 1) * D.w + (x >> 1)) * 3 : 0, k = Math.min(1, A * 4); for (let i = 0; i < 3; i++) { const out = D ? d[q + i] : mean[i]; c[p * 3 + i] = A > 0.001 ? F.rgb[p * 3 + i] / A * k + out * (1 - k) : out; } } }
  const line = cut / 255, share = cells.map(([x, y, cw, ch]) => { let n = 0; for (let j = y; j < y + ch; j++) for (let i = x; i < x + cw; i++) if (C.a[j * C.w + i] >= line) n++; return n / (cw * ch); }), lifts = [];
  for (let l = 0; l < depth; l++) {
    const F = flat[l], data = new Uint8Array(F.w * F.h * 4), lift = new Float32Array(F.w * F.h).fill(1); lifts.push([]);
    for (const [ci, [x, y, cw, ch]] of cells.entries()) { const x0 = x >> l, y0 = y >> l, x1 = (x + cw) >> l, y1 = (y + ch) >> l; let lo = 0.5, hi = 24, s = 1; if (l && !o.veil) { for (let it = 0; it < 13; it++) { s = Math.sqrt(lo * hi); if (covered(F.a, F.w, x0, y0, x1, y1, s, line) < share[ci]) lo = s; else hi = s; } s = hi; } lifts[l].push(s); for (let j = y0; j < y1; j++) for (let i = x0; i < x1; i++) lift[j * F.w + i] = s; }
    for (let p = 0; p < F.w * F.h; p++) { for (let k = 0; k < 3; k++) data[p * 4 + k] = clamp(toS(col[l][p * 3 + k]) * 255 + 0.5, 0, 255); data[p * 4 + 3] = clamp(F.a[p] * lift[p] * 255 + 0.5, 0, 255); } levels.push({ w: F.w, h: F.h, data });
  }
  // the picture's own colour, in light: what one leaf hands on to the next
  const mean = [0, 0, 0]; { let n = 0; for (let p = 0; p < C.w * C.h; p++) if (C.a[p] >= line) { n++; for (let k = 0; k < 3; k++) mean[k] += toL(clamp(C.rgb[p * 3 + k], 0, 1)); } for (let k = 0; k < 3; k++) mean[k] /= Math.max(1, n); }
  return { levels, cut, share, lifts, mean };
}

// How each leaf of a picture quivers: a small picture beside it that says, for every place, which way that place goes when its leaf turns about its stalk.
// A leaf is pushed to and fro by two beats, more by the one or the other, no two alike: red and green are the way it goes with the first, blue and alpha
// with the second, as shares of STIR, half being none. What lies between two leaves goes with the nearer; a leaf with others lying against it turns less
// than one that hangs free; and nothing is moved past the edge of its cell. Averaged down it comes to nothing: a leaf too small to be seen does not
// stir.
export const STIR = 0.03;
export function quiver(C, cells, side = 256) {
  const n = C.w / side, id = new Int32Array(side * side).fill(-1), M = new Float32Array(side * side * 4), S = C.stalks, near = [[1, 0], [-1, 0], [0, 1], [0, -1]], tally = new Map(); if (S.length < 2) return null;
  // (whose place it is: whoever has the most of it, so that a stalk that runs across a leaf does not cut it)
  const most = () => { let k = -1, c = 0; for (const [i, v] of tally) if (v > c) { c = v; k = i; } tally.clear(); return k; }, vote = (k) => tally.set(k, (tally.get(k) || 0) + 1), whole = Math.max(1, Math.round(n));
  for (let y = 0; y < side; y++) for (let x = 0; x < side; x++) { let c = 0; for (let j = 0; j < whole; j++) for (let i = 0; i < whole; i++) { const p = Math.floor(y * n + j) * C.w + Math.floor(x * n + i); if (C.a[p] > 0.3) { vote(C.own[p]); c++; } } const k = most(); if (c * 2 >= whole * whole) id[y * side + x] = k; }
  for (const [cx, cy, cw, ch] of cells) {
    const x0 = Math.round(cx / n), y0 = Math.round(cy / n), x1 = Math.round((cx + cw) / n), y1 = Math.round((cy + ch) / n), inside = (x, y) => x >= x0 && y >= y0 && x < x1 && y < y1, rim = new Map(), touch = new Map();
    { const was = id.slice(); for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { if (was[y * side + x] < 0) continue; for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) if (inside(x + i, y + j) && was[(y + j) * side + x + i] >= 0) vote(was[(y + j) * side + x + i]); id[y * side + x] = most(); } }
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { const k = id[y * side + x]; if (k > 0) for (const [i, j] of near) { const q = inside(x + i, y + j) ? id[(y + j) * side + x + i] : -1; if (q === k) continue; rim.set(k, (rim.get(k) || 0) + 1); if (q > 0) touch.set(k, (touch.get(k) || 0) + 1); } }
    for (let turn = 0; turn < 6; turn++) { const was = id.slice(); for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { if (was[y * side + x] >= 0) continue; for (const [i, j] of near) { const q = inside(x + i, y + j) ? was[(y + j) * side + x + i] : -1; if (q > 0) { id[y * side + x] = q; break; } } } }
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
      const k = id[y * side + x], s = k > 0 && S[k]; if (!s) continue; const dx = ((x + 0.5) * n - s[0]) / C.w, dy = ((y + 0.5) * n - s[1]) / C.w, free = s[2] * (1 - 0.80 * Math.min(1, 1.5 * (touch.get(k) || 0) / (rim.get(k) || 1))), a = hash(k, 17) / 4294967296 * Math.PI * 2, u = Math.cos(a) * free, v = Math.sin(a) * free, room = Math.min(x - x0, x1 - 1 - x, y - y0, y1 - 1 - y) / side, long = Math.hypot(dx, dy) * free, keep = (long > room ? room / (long + 1e-9) : 1) / STIR, q = (y * side + x) * 4;
      M[q] = -dy * u * keep; M[q + 1] = dx * u * keep; M[q + 2] = -dy * v * keep; M[q + 3] = dx * v * keep;
    }
    // where two leaves meet the one's way runs over into the other's
    for (let turn = 0; turn < 3; turn++) { const was = M.slice(); for (let y = y0 + 1; y < y1 - 1; y++) for (let x = x0 + 1; x < x1 - 1; x++) { const p = y * side + x, k = id[p]; if (k <= 0) continue; let c = 0; for (const [i, j] of near) { const q = id[(y + j) * side + x + i]; if (q > 0 && q !== k) c++; } if (!c && turn === 0) continue; for (let e = 0; e < 4; e++) { let m = was[p * 4 + e] * 2, w = 2; for (const [i, j] of near) { const q = (y + j) * side + x + i; if (id[q] > 0) { m += was[q * 4 + e]; w++; } } M[p * 4 + e] = m / w; } } }
  }
  const levels = []; let w = side, m = M; while (true) { const data = new Uint8Array(w * w * 4); const calm = Math.min(1, w * 4 / side); for (let i = 0; i < w * w * 4; i++) data[i] = Math.round(128 + clamp(m[i] * calm, -1, 1) * 127); levels.push({ w, h: w, data }); if (w <= 4) break; const W = w >> 1, d = new Float32Array(W * W * 4); for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) for (let k = 0; k < 4; k++) d[(y * W + x) * 4 + k] = (m[(y * 2 * w + x * 2) * 4 + k] + m[(y * 2 * w + x * 2 + 1) * 4 + k] + m[((y * 2 + 1) * w + x * 2) * 4 + k] + m[((y * 2 + 1) * w + x * 2 + 1) * 4 + k]) / 4; m = d; w = W; }
  return { levels, wrap: false };
}
export { LIN, toL, toS };

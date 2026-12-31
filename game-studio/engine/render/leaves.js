// The arithmetic of trees seen from afar, in plain numbers (nothing here knows of three.js or of a screen). A tree is a trunk and some hundreds of
// small leaves that touch nowhere: there is no edge to fold away, so it is made simpler in two other ways.
//
//   thinner(mesh, share, seed) -> mesh      fewer leaves, each larger, so that the crown covers as much as before (Cook, Halstead, Planck and Ryu,
//                                           Stochastic Simplification of Aggregate Detail, 2007); the twigs that would cover less than a pixel go too
//   portraits(meshes, o) -> { colour, normal, w, h, cols, rows, boxes }     far off, a tree is a picture of itself: each drawn from `cols` sides
//                                           into one sheet, its colours in one and which way its surface faces in the other, so that it is lit where it stands
//                                           as the tree would be (impostors: Maciel and Shirley, 1995). o: { cols, tile: [w, h], fine }
//   shrink(sheet) -> [levels]               the sheet at half its size, and half again, each as thick with leaves as the first (Castano, Computing Alpha
//                                           Mipmaps, 2010): made the ordinary way, trees would grow thin with distance
// A mesh here is { position, normal, color, aux } of plain triangles, three corners each (aux above 0: it sways, a leaf).

const hash = (i, s) => { const v = Math.sin(i * 12.9898 + s * 78.233) * 43758.5453; return v - Math.floor(v); };
export function thinner(m, share, seed = 1) {
  const n = m.aux.length / 3, out = { position: [], normal: [], color: [], aux: [] }, grow = Math.sqrt(1 / share), P = m.position;
  const put = (t, k, c) => { for (let i = 0; i < 3; i++) { const v = t * 3 + i; for (let q = 0; q < 3; q++) { out.position.push(c ? c[q] + (P[v * 3 + q] - c[q]) * k : P[v * 3 + q]); out.normal.push(m.normal[v * 3 + q]); out.color.push(m.color[v * 3 + q]); } out.aux.push(m.aux[v]); } };
  // (a leaf is one triangle lit as a whole, its three normals the same; a limb is round)
  const N = m.normal; for (let t = 0; t < n; t++) {
    const leaf = m.aux[t * 3] > 0.05 && [0, 1, 2].every((q) => Math.abs(N[t * 9 + q] - N[t * 9 + 3 + q]) + Math.abs(N[t * 9 + q] - N[t * 9 + 6 + q]) < 1e-5); if (!leaf) { const thick = Math.min(...[[0, 3], [3, 6], [6, 0]].map(([a, b]) => Math.hypot(P[t * 9 + a] - P[t * 9 + b], P[t * 9 + a + 1] - P[t * 9 + b + 1], P[t * 9 + a + 2] - P[t * 9 + b + 2]))); if (share > 0.3 || thick > 0.055) put(t, 1, null); continue; }
    if (hash(t, seed) > share) continue; put(t, grow, [0, 1, 2].map((q) => (P[t * 9 + q] + P[t * 9 + 3 + q] + P[t * 9 + 6 + q]) / 3)); }
  return Object.fromEntries(Object.entries(out).map(([k, v]) => [k, Float32Array.from(v)]));
}

export function portraits(meshes, o = {}) {
  const cols = o.cols || 8, [tw, th] = o.tile || [128, 160], fine = o.fine || 3, rows = meshes.length, w = cols * tw, h = rows * th, colour = new Float32Array(w * h * 4), normal = new Float32Array(w * h * 4), boxes = [], up = (o.up ?? 9) * Math.PI / 180;
  const W = tw * fine, H = th * fine, Z = new Float32Array(W * H), F = new Float32Array(W * H * 7);
  meshes.forEach((m, row) => {
    const P = m.position, n = P.length / 3; let r = 0, top = 0; for (let i = 0; i < n; i++) { r = Math.max(r, Math.hypot(P[i * 3], P[i * 3 + 2])); top = Math.max(top, P[i * 3 + 1]); } const pad = 1.03, bw = r * 2 * pad, bh = (top + 0.15) * pad; boxes.push([bw, bh]);
    for (let col = 0; col < cols; col++) {
      // seen from a side, from a little above. (x to the right, y up, d towards whoever looks)
      const a = col / cols * Math.PI * 2, s = Math.sin(a), c = Math.cos(a), su = Math.sin(up), cu = Math.cos(up); Z.fill(-1e9); F.fill(0); const X = [0, 0, 0], Y = [0, 0, 0], D = [0, 0, 0];
      for (let t = 0; t < n; t += 3) {
        for (let k = 0; k < 3; k++) { const x = P[(t + k) * 3], y = P[(t + k) * 3 + 1], z = P[(t + k) * 3 + 2], f = x * s + z * c; X[k] = ((x * c - z * s) / bw + 0.5) * W; Y[k] = (y / bh) * H; D[k] = f * cu + y * su; }
        const area = (X[1] - X[0]) * (Y[2] - Y[0]) - (Y[1] - Y[0]) * (X[2] - X[0]); if (Math.abs(area) < 1e-9) continue; const q = 1 / area, xa = Math.max(0, Math.ceil(Math.min(X[0], X[1], X[2]) - 0.5)), xb = Math.min(W - 1, Math.floor(Math.max(X[0], X[1], X[2]) - 0.5)), ya = Math.max(0, Math.ceil(Math.min(Y[0], Y[1], Y[2]) - 0.5)), yb = Math.min(H - 1, Math.floor(Math.max(Y[0], Y[1], Y[2]) - 0.5));
        for (let y = ya; y <= yb; y++) for (let x = xa; x <= xb; x++) { const px = x + 0.5 - X[0], py = y + 0.5 - Y[0], b = (px * (Y[2] - Y[0]) - py * (X[2] - X[0])) * q, g = ((X[1] - X[0]) * py - (Y[1] - Y[0]) * px) * q; if (b < 0 || g < 0 || b + g > 1) continue; const e = 1 - b - g, d = D[0] * e + D[1] * b + D[2] * g, i = y * W + x; if (d <= Z[i]) continue; Z[i] = d; const j = i * 7; F[j] = 1; for (let k = 0; k < 3; k++) { F[j + 1 + k] = m.color[t * 3 + k] * e + m.color[t * 3 + 3 + k] * b + m.color[t * 3 + 6 + k] * g; F[j + 4 + k] = m.normal[t * 3 + k] * e + m.normal[t * 3 + 3 + k] * b + m.normal[t * 3 + 6 + k] * g; } }
      }
      // (deep in a crown and low under it less light comes in: how far behind the crown's own front a leaf lies says how much)
      for (let y = 0; y < th; y++) for (let x = 0; x < tw; x++) { let cover = 0; const q = [0, 0, 0, 0, 0, 0]; for (let j = 0; j < fine; j++) for (let i = 0; i < fine; i++) { const at = (y * fine + j) * W + x * fine + i, f = at * 7; if (!F[f]) continue; cover++; const deep = Math.max(0.42, Math.min(1, 0.72 + 0.34 * Z[at] / (bw / 2) + 0.1 * (y / th))); for (let k = 0; k < 3; k++) { q[k] += F[f + 1 + k] * deep; q[3 + k] += F[f + 4 + k]; } } const to = ((row * th + y) * w + col * tw + x) * 4; if (cover) { const l = Math.hypot(q[3], q[4], q[5]) || 1; for (let k = 0; k < 3; k++) { colour[to + k] = q[k] / cover; normal[to + k] = q[3 + k] / l; } } colour[to + 3] = normal[to + 3] = cover / (fine * fine); }
    }
  });
  // round each leaf its colour goes on for some way where there is nothing, or the rims would be drawn half black (each time from what was coloured last)
  const by = [[1, 0], [-1, 0], [0, 1], [0, -1]], within = (x, y, dx, dy) => { const X = x + dx, Y = y + dy; return X >= 0 && Y >= 0 && X < w && Y < h && Math.floor(X / tw) === Math.floor(x / tw) && Math.floor(Y / th) === Math.floor(y / th); };
  for (const M of [colour, normal]) {
    let rim = []; for (let i = 0; i < w * h; i++) if (M[i * 4 + 3] !== 0) rim.push(i); const asked = new Uint8Array(w * h);
    for (let pass = 0; pass < 6; pass++) {
      const next = [], C = []; for (const i of rim) { const x = i % w, y = (i - x) / w; for (const [dx, dy] of by) { const j = i + dx + dy * w; if (asked[j] || !within(x, y, dx, dy) || M[j * 4 + 3] !== 0) continue; asked[j] = 1; const X = x + dx, Y = y + dy, s = [0, 0, 0]; let n = 0; for (const [ex, ey] of by) { const k = (j + ex + ey * w) * 4; if (!within(X, Y, ex, ey) || M[k + 3] === 0) continue; n++; for (let q = 0; q < 3; q++) s[q] += M[k + q]; } next.push(j); C.push(s[0] / n, s[1] / n, s[2] / n); } }
      next.forEach((j, k) => { for (let q = 0; q < 3; q++) M[j * 4 + q] = C[k * 3 + q]; M[j * 4 + 3] = -1e-6; }); rim = next;
    }
    for (let i = 3; i < M.length; i += 4) if (M[i] < 0) M[i] = 0;
  }
  return { colour, normal, w, h, cols, rows, tile: [tw, th], boxes };
}

// how much of a level is there by the test the picture is drawn with (cut), and what its cover has to be raised by for that to stay as it was
export function shrink(data, w, h, tile, cut = 0.5, coverage = true) {
  const levels = [{ data, width: w, height: h }], [tw, th] = tile, cols = w / tw, rows = h / th, share = (d, W, H, c, r, k) => { const x0 = c * W / cols, x1 = (c + 1) * W / cols, y0 = r * H / rows, y1 = (r + 1) * H / rows; let n = 0, all = 0; for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { all++; if (d[(y * W + x) * 4 + 3] * k > cut) n++; } return n / all; };
  const want = coverage ? Array.from({ length: cols * rows }, (_, i) => share(data, w, h, i % cols, Math.floor(i / cols), 1)) : null; let W = w, H = h, last = data;
  while (W / cols > 4 && H / rows > 4 && W % 2 === 0 && H % 2 === 0) {
    const nw = W / 2, nh = H / 2, d = new Float32Array(nw * nh * 4); for (let y = 0; y < nh; y++) for (let x = 0; x < nw; x++) { let a = 0; const s = [0, 0, 0], u = [0, 0, 0]; for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) { const p = ((y * 2 + j) * W + x * 2 + i) * 4, c = last[p + 3]; a += c; for (let k = 0; k < 3; k++) { s[k] += last[p + k] * c; u[k] += last[p + k]; } } const p = (y * nw + x) * 4; for (let k = 0; k < 3; k++) d[p + k] = a > 1e-4 ? s[k] / a : u[k] / 4; d[p + 3] = a / 4; }
    if (coverage) for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) { let lo = 1, hi = 6; for (let i = 0; i < 12; i++) { const m = (lo + hi) / 2; if (share(d, nw, nh, c, r, m) < want[r * cols + c]) lo = m; else hi = m; } const k = (lo + hi) / 2; for (let y = r * nh / rows; y < (r + 1) * nh / rows; y++) for (let x = c * nw / cols; x < (c + 1) * nw / cols; x++) { const p = (y * nw + x) * 4 + 3; d[p] = Math.min(1, d[p] * k); } }
    levels.push({ data: d, width: nw, height: nh }); last = d; W = nw; H = nh;
  }
  return levels;
}

// Ground as large as the travel. A world of a few kilometres cannot be one mesh: where one stands it wants a corner every two metres, at
// the horizon one every thirty will do. So it is laid out in square tiles, all of sixteen cells a side, and a tile's cells are the larger the
// further off it lies: 32 m tiles underfoot, then 64, 128, 256 and 512. (Chunked levels of detail: Ulrich, 2002. Here the corners
// also slide from one size to the next as one comes nearer, as in Strugar's CDLOD, 2010, so that nothing pops and nothing cracks.)
//
// Why there are no cracks. Every corner knows, besides its own height, the height of the next coarser tile's surface where it stands (low).
// With the distance from the middle of the layout a tile's corners go over from the one to the other, and are all the way there before
// the next size may begin. So where a tile meets a coarser one, its edge lies exactly on that one's edge. The layout and the sliding ask
// for the same middle, which moves only when a new layout is laid: so it holds however late a tile is made.
//
//   layout(x, z, o) -> [{ l, ix, iz, size, key }]     which tiles there are round a place. o: { grain, far, rings }
//   tileOf(T, t, o) -> { position, normal, color, low, cover, lo, hi }     one tile's corners. T: { heightAt(x, z), colour(x, z, h, ny) -> [r, g, b, and how much of it grass hides, if it says so] }
//   slide(l, d, o) -> 0..1                          how far a corner of size l, d metres from the middle, has gone over to the coarser surface
//   surface(T, x, z, tiles, o)                      the height that is drawn at a place: for the tests, and for looking
//   cells() -> the triangles of one tile, the same for all
// Nothing here knows of three.js or of a screen; render/quilt.js draws it.
export const N = 16, CORNERS = (N + 1) * (N + 1);
const smooth = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));

// How far each size reaches, in cells of the finest: a size ends where all its corners have gone over, and the next has not begun to while any
// tile of this one can still touch it (a tile may stand a tile's breadth and a half further out than its size reaches, beside a sister that is needed)
export function rings(o = {}) {
  const g = o.grain || 2, first = (o.first || 28) * g, out = []; let from = first; for (let l = 0; l < 5; l++) { const size = N * g * (1 << l), band = size * 0.75; out.push({ from, to: from + band }); from = from + band + size * 2 * 1.5; } return out;
}
export const slide = (l, d, o) => { const R = (o.rings ||= rings(o)); return l >= R.length - 1 ? 0 : smooth((d - R[l].from) / (R[l].to - R[l].from)); };

export function layout(x, z, o = {}) {
  const R = (o.rings ||= rings(o)), g = o.grain || 2, far = o.far || 2000, top = R.length - 1, out = [], S = (l) => N * g * (1 << l), away = (l, ix, iz) => { const s = S(l), dx = Math.max(ix * s - x, 0, x - (ix + 1) * s), dz = Math.max(iz * s - z, 0, z - (iz + 1) * s); return Math.hypot(dx, dz); };
  const visit = (l, ix, iz) => { if (away(l, ix, iz) > far) return; if (l > 0 && away(l, ix, iz) < R[l - 1].to) { for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) visit(l - 1, ix * 2 + i, iz * 2 + j); return; } out.push({ l, ix, iz, size: S(l), key: `${l}:${ix}:${iz}` }); };
  const s = S(top); for (let iz = Math.floor((z - far) / s); iz <= Math.floor((z + far) / s); iz++) for (let ix = Math.floor((x - far) / s); ix <= Math.floor((x + far) / s); ix++) visit(top, ix, iz); return out;
}

// the triangles of a tile. Every other cell is cut the other way, so that two cells and the coarser cell they lie in are cut alike along their edges
export function cells() { const I = new Uint16Array(N * N * 6); let k = 0; for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const a = j * (N + 1) + i, b = a + N + 1, c = b + 1, d = a + 1; if ((i + j) & 1) { I[k++] = a; I[k++] = b; I[k++] = d; I[k++] = b; I[k++] = c; I[k++] = d; } else { I[k++] = a; I[k++] = b; I[k++] = c; I[k++] = a; I[k++] = c; I[k++] = d; } } return I; }

// The coarser surface at corner (i, j) of a finer tile: on a corner of the coarse grid it is the height itself; between two of them, or in the middle of a
// cell, it lies on the coarse cell's edge or on the line that cuts it (which way that runs: cells(), for the coarse cell's own place in its tile)
const between = (H, i, j, ox, oz) => {
  const io = i & 1, jo = j & 1; if (!io && !jo) return H(i, j); if (io && !jo) return (H(i - 1, j) + H(i + 1, j)) / 2; if (!io && jo) return (H(i, j - 1) + H(i, j + 1)) / 2;
  const ci = ((i - 1) >> 1) + ox, cj = ((j - 1) >> 1) + oz; return (ci + cj) & 1 ? (H(i - 1, j + 1) + H(i + 1, j - 1)) / 2 : (H(i - 1, j - 1) + H(i + 1, j + 1)) / 2;
};
export function tileOf(T, t, o = {}) {
  const c = t.size / N, x0 = t.ix * t.size, z0 = t.iz * t.size, m = N + 3, H = new Float64Array(m * m), h = (i, j) => H[(j + 1) * m + i + 1]; for (let j = -1; j < N + 2; j++) for (let i = -1; i < N + 2; i++) H[(j + 1) * m + i + 1] = T.heightAt(x0 + i * c, z0 + j * c);
  const position = new Float32Array(CORNERS * 3), normal = new Float32Array(CORNERS * 3), color = new Float32Array(CORNERS * 3), low = new Float32Array(CORNERS), cover = new Float32Array(CORNERS); let lo = 1e9, hi = -1e9, top = !o.last; const ox = (t.ix & 1) * (N / 2), oz = (t.iz & 1) * (N / 2);
  for (let j = 0, k = 0; j <= N; j++) for (let i = 0; i <= N; i++, k++) {
    const x = x0 + i * c, z = z0 + j * c, y = h(i, j), nx = h(i - 1, j) - h(i + 1, j), nz = h(i, j - 1) - h(i, j + 1), l = Math.hypot(nx, 2 * c, nz); position[k * 3] = x; position[k * 3 + 1] = y; position[k * 3 + 2] = z; normal[k * 3] = nx / l; normal[k * 3 + 1] = 2 * c / l; normal[k * 3 + 2] = nz / l;
    const q = T.colour(x, z, y, 2 * c / l); color[k * 3] = q[0]; color[k * 3 + 1] = q[1]; color[k * 3 + 2] = q[2]; cover[k] = q[3] || 0; const b = top ? between(h, i, j, ox, oz) : y; low[k] = b; if (y < lo) lo = y; if (y > hi) hi = y; if (b < lo) lo = b; if (b > hi) hi = b;
  }
  return { position, normal, color, low, cover, lo, hi };
}

// the height that is drawn at (x, z): of the tile that lies there, on its triangle, slid as far as it is
export function surface(T, x, z, middle, tiles, o = {}) {
  const t = tiles.find((q) => x >= q.ix * q.size && x <= (q.ix + 1) * q.size && z >= q.iz * q.size && z <= (q.iz + 1) * q.size); if (!t) return null; const c = t.size / N, D = (t.data ||= tileOf(T, t)), u = Math.min(N - 1e-9, (x - t.ix * t.size) / c), v = Math.min(N - 1e-9, (z - t.iz * t.size) / c), i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j;
  const y = (p, q) => { const k = q * (N + 1) + p, m = slide(t.l, Math.hypot(D.position[k * 3] - middle[0], D.position[k * 3 + 2] - middle[1]), o); return D.position[k * 3 + 1] * (1 - m) + D.low[k] * m; };
  if ((i + j) & 1) return a + b <= 1 ? y(i, j) * (1 - a - b) + y(i + 1, j) * a + y(i, j + 1) * b : y(i + 1, j + 1) * (a + b - 1) + y(i + 1, j) * (1 - b) + y(i, j + 1) * (1 - a);
  return b >= a ? y(i, j) * (1 - b) + y(i, j + 1) * (b - a) + y(i + 1, j + 1) * a : y(i, j) * (1 - a) + y(i + 1, j) * (a - b) + y(i + 1, j + 1) * b;
}

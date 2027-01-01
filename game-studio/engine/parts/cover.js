// What lies overhead: how high the highest solid thing stands over each half metre of ground round whoever looks. Rain ends there, snow settles there, and it
// is dry under a roof. It is felt out with rays from the physics, a few score a frame, so it needs no picture of its own, and it follows the eye: the
// map is a square that is wrapped round on itself, and only the strip that has come into it is asked for anew.
//
//   const M = createCover(E, { n: 64, cell: 0.4 });      M.update(eye, 160)  each frame      M.at(x, z) -> metres      M.data, M.key  for the graphics card
export function createCover(E, o = {}) {
  const n = o.n ?? 64, cell = o.cell ?? 0.4, data = new Float32Array(n * n), kx = new Int32Array(n * n).fill(1 << 30), kz = new Int32Array(n * n).fill(1 << 30), wrap = (i) => ((i % n) + n) % n;
  const ground = (x, z) => (E.place?.heightAt ? E.groundAt(x, 0, z) : E.heightAt(x, z)), M = { n, cell, data, scan: 0, dirty: true, known: 0, version: 0 };
  const probe = (i, j, eyeY) => { const x = (i + 0.5) * cell, z = (j + 0.5) * cell, g = ground(x, z), top = Math.max(eyeY, g) + 24, q = wrap(j) * n + wrap(i), hit = E.P.ray([x, top, z], [0, -1, 0], top - g + 1, null, true, false), h = hit ? Math.max(g, hit.point[1]) : g; if (kx[q] !== i || kz[q] !== j) M.known++; if (data[q] !== h || kx[q] !== i || kz[q] !== j) M.dirty = true; data[q] = h; kx[q] = i; kz[q] = j; };
  // each frame: first the cells that hold another place's answer, then a few of the rest over again, for what moves
  M.update = (eye, much = 128) => {
    const ci = Math.floor(eye[0] / cell), cj = Math.floor(eye[2] / cell), h = n >> 1; let left = much; const all = n * n;
    for (let s = 0; s < all && left > 0; s++) { M.scan = (M.scan + 1) % all; const a = M.scan % n, b = (M.scan / n) | 0, i = ci - h + wrap(a - (ci - h)), j = cj - h + wrap(b - (cj - h)), q = b * n + a; if (kx[q] === i && kz[q] === j) { if (s & 15) continue; } probe(i, j, eye[1]); left--; }
    if (M.dirty) { M.version++; M.dirty = false; } return M;
  };
  M.at = (x, z) => { const i = Math.floor(x / cell), j = Math.floor(z / cell), q = wrap(j) * n + wrap(i); return kx[q] === i && kz[q] === j ? data[q] : ground(x, z); };
  // does the ground fall away right beside (x, z)? What comes down there is over an edge the map is too coarse to draw: it goes on falling, out of sight
  M.edge = (x, z) => { const h = M.at(x, z) - 0.3; return M.at(x + cell, z) < h || M.at(x - cell, z) < h || M.at(x, z + cell) < h || M.at(x, z - cell) < h; };
  M.forget = () => { kx.fill(1 << 30); kz.fill(1 << 30); M.known = 0; M.version++; };
  return M;
}

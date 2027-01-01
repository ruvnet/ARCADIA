// The ground as a board of small squares, for whoever has to know beforehand where somebody can get to, and how far it is round
// whatever stands in the way: fights in turns (turns.js). A square is looked at when it is first asked for, and remembered. One
// can be stood on if there is a floor at it, not too steep, no higher or lower than a step from where one comes, and room above.
//
//   const B = createBoard(P)                          P: the physics (engine/physics.js)
//   const R = B.reach([x, y, z], metres, taken)       everywhere that can be walked to from there within so many metres
//                                                     taken: [[x, z, radius], ...]  people who stand in the way
//   R.squares -> [{ x, y, z, d }]  d: metres to it    R.near(x, z, within) -> the nearest of them to a place, or null
//   R.path(x, z) -> { points: [[x, y, z], ...], metres }, straightened where nothing is in the way, or null
//   R.edge() -> [[x0, z0, x1, z1, y], ...]            the line round all of it, for whoever draws it
//   B.forget()                                        something has moved: look at every square afresh
export const CELL = 0.25;
const STEP = 0.36, RAD = 0.3, TALL = 1.6, key = (i, j) => (i + 8192) * 16384 + (j + 8192);
// (as wide as whoever walks. A square whose middle is a little too close to something may still be stood on a hand's breadth beside it: a narrow door seldom lies on the grid)
const BESIDE = [[0, 0], [0.08, 0], [-0.08, 0], [0, 0.08], [0, -0.08]];
const ROUND = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];

export function createBoard(P) {
  const seen = new Map(), B = { forget: () => seen.clear(), get size() { return seen.size; } };
  // the square at (i, j) for somebody who comes to it from a floor at height y; null if one cannot stand there
  const look = (i, j, y) => {
    const k = key(i, j); let s = seen.get(k);
    if (s === undefined) {
      const x = i * CELL, z = j * CELL, hit = P.ray([x, y + 0.9, z], [0, -1, 0], 2.4, null, true, false);
      const fits = hit && hit.dist > 0.001 && hit.normal[1] > 0.6 && BESIDE.find(([a, b]) => P.room(x + a, hit.point[1], z + b, RAD, TALL)); s = fits ? { i, j, k, x: x + fits[0], y: hit.point[1], z: z + fits[1] } : null; seen.set(k, s);
    }
    return s && Math.abs(s.y - y) <= STEP ? s : null;
  };

  B.reach = (from, metres, taken = []) => {
    const best = new Map(), heap = [], free = (x, z) => { for (const t of taken) if (Math.hypot(x - t[0], z - t[1]) < RAD + t[2]) return false; return true; };
    // a heap by distance: what is nearest is settled first
    const push = (n) => { let c = heap.push(n) - 1; while (c > 0) { const p = (c - 1) >> 1; if (heap[p].d <= heap[c].d) break; [heap[p], heap[c]] = [heap[c], heap[p]]; c = p; } };
    const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let p = 0; for (;;) { let c = 2 * p + 1; if (c >= heap.length) break; if (c + 1 < heap.length && heap[c + 1].d < heap[c].d) c++; if (heap[p].d <= heap[c].d) break; [heap[p], heap[c]] = [heap[c], heap[p]]; p = c; } } return top; };
    const relax = (s, d, prev) => { if (d > metres) return; const was = best.get(s.k); if (was && was.d <= d + 1e-9) return; const n = { s, x: s.x, y: s.y, z: s.z, d, prev }; best.set(s.k, n); push(n); };
    const i0 = Math.round(from[0] / CELL), j0 = Math.round(from[2] / CELL);
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const s = look(i0 + a, j0 + b, from[1]); if (s && free(s.x, s.z)) relax(s, Math.hypot(s.x - from[0], s.z - from[2]), null); }
    while (heap.length) {
      const n = pop(); if (best.get(n.s.k) !== n) continue; const { i, j, y } = n.s;
      for (const [a, b] of ROUND) {
        const s = look(i + a, j + b, y); if (!s || !free(s.x, s.z)) continue;
        if (a && b && !(look(i + a, j, y) && look(i, j + b, y))) continue;      // no cutting of corners
        relax(s, n.d + (a && b ? CELL * Math.SQRT2 : CELL), n);
      }
    }
    // can one walk straight from a to b? every square under the line has to be one that can be stood on
    const straight = (a, b) => { const l = Math.hypot(b[0] - a[0], b[2] - a[2]), n = Math.max(1, Math.ceil(l / 0.12)); let y = a[1];
      for (let q = 1; q < n; q++) { const x = a[0] + (b[0] - a[0]) * q / n, z = a[2] + (b[2] - a[2]) * q / n, s = look(Math.round(x / CELL), Math.round(z / CELL), y); if (!s || !free(x, z)) return false; y = s.y; } return true; };
    const R = {
      squares: [...best.values()],
      near(x, z, within = 0.45) { const i = Math.round(x / CELL), j = Math.round(z / CELL), n = Math.ceil(within / CELL); let got = null, gd = within;
        for (let a = -n; a <= n; a++) for (let b = -n; b <= n; b++) { const q = best.get(key(i + a, j + b)); if (!q) continue; const d = Math.hypot(q.x - x, q.z - z); if (d <= gd) { gd = d; got = q; } } return got; },
      path(x, z, within) { const end = R.near(x, z, within); if (!end) return null; const pts = []; for (let n = end; n; n = n.prev) pts.push([n.x, n.y, n.z]); pts.push(from.slice()); pts.reverse();
        const out = [pts[0]]; for (let a = 0; a < pts.length - 1;) { let b = pts.length - 1; while (b > a + 1 && !straight(pts[a], pts[b])) b--; out.push(pts[b]); a = b; }
        let m = 0; for (let q = 1; q < out.length; q++) m += Math.hypot(out[q][0] - out[q - 1][0], out[q][2] - out[q - 1][2]); return { points: out, metres: m }; },
      edge() { const out = [], h = CELL / 2; for (const n of best.values()) for (const [a, b] of ROUND.slice(0, 4)) { if (best.has(key(n.s.i + a, n.s.j + b))) continue; const x = n.s.i * CELL, z = n.s.j * CELL; out.push(a ? [x + a * h, z - h, x + a * h, z + h, n.y] : [x - h, z + b * h, x + h, z + b * h, n.y]); } return out; },
    };
    return R;
  };
  return B;
}

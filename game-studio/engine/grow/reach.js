// Growing by reaching: space colonization (Runions, Lane and Prusinkiewicz, "Modeling Trees with a Space Colonization Algorithm",
// 2007). A crown is a cloud of points, each a place where there is light to be had. Each point pulls at the nearest bit of wood
// within sight; wood that is pulled grows one step towards the middle of its pulls; a point that wood has come close to is used up.
// Branches so arrived at keep out of each other's way, as real ones do, and stop where the light stops. Roots go the same way over
// the ground, kept to its surface by `keep`.
//
//   const N = nodes(); put(N, -1, [0, 0, 0], 0); ...                          // the wood there is to begin with
//   reach(N, points, { step, see, kill, pull: [0, 0.2, 0], rounds, from, to, keep, seed });
//   axesOf(N, { ... }) -> the same wood as shoots: each a line of points, sitting on another at one of its points
import { clamp, norm, stream } from './sums.js';

export const nodes = () => ({ x: [], y: [], z: [], up: [], born: [], tag: [] });
export const put = (N, up, p, born, tag = 0) => { N.x.push(p[0]); N.y.push(p[1]); N.z.push(p[2]); N.up.push(up); N.born.push(born); N.tag.push(tag); return N.x.length - 1; };

export function reach(N, points, o) {
  const step = o.step, see = o.see ?? step * 10, kill = o.kill ?? step * 2.5, pull = o.pull || [0, 0, 0], n = points.length / 3, R = stream(o.seed ?? 1, 77), live = new Uint8Array(n).fill(1), near = new Int32Array(n).fill(-1), far = new Float64Array(n).fill(see * see);
  // points by the box they lie in: new wood asks only the boxes round it
  const cell = see, boxes = new Map(), key = (i, j, k) => (i + 512) * 1048576 + (j + 512) * 1024 + (k + 512);
  for (let i = 0; i < n; i++) { const k = key(Math.floor(points[i * 3] / cell), Math.floor(points[i * 3 + 1] / cell), Math.floor(points[i * 3 + 2] / cell)); let b = boxes.get(k); if (!b) boxes.set(k, b = []); b.push(i); }
  const kill2 = kill * kill; let left = n;
  const feel = (id) => {
    const x = N.x[id], y = N.y[id], z = N.z[id], a = Math.floor(x / cell), b = Math.floor(y / cell), c = Math.floor(z / cell);
    for (let i = a - 1; i <= a + 1; i++) for (let j = b - 1; j <= b + 1; j++) for (let k = c - 1; k <= c + 1; k++) { const box = boxes.get(key(i, j, k)); if (!box) continue;
      for (const q of box) { if (!live[q]) continue; const dx = points[q * 3] - x, dy = points[q * 3 + 1] - y, dz = points[q * 3 + 2] - z, d = dx * dx + dy * dy + dz * dz; if (d < kill2) { live[q] = 0; left--; } else if (d < far[q]) { far[q] = d; near[q] = id; } } }
  };
  for (let i = o.first ?? 0, last = o.last ?? N.x.length - 1; i <= last; i++) feel(i);      // (first, last: only this stretch of the wood there is takes part)
  const kids = new Map(), rounds = o.rounds ?? 120, from = o.from ?? 0, to = o.to ?? 1, most = o.most ?? 40000; let r = 0;
  for (; r < rounds && left > 0 && N.x.length < most; r++) {
    const sum = new Map();
    for (let q = 0; q < n; q++) { if (!live[q] || near[q] < 0) continue; const id = near[q], dx = points[q * 3] - N.x[id], dy = points[q * 3 + 1] - N.y[id], dz = points[q * 3 + 2] - N.z[id], l = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1; let s = sum.get(id); if (!s) sum.set(id, s = [0, 0, 0, 0]); s[0] += dx / l; s[1] += dy / l; s[2] += dz / l; s[3]++; }
    if (!sum.size) break; let grown = 0; const born = from + (to - from) * (r + 1) / rounds;
    for (const [id, s] of sum) {
      const had = kids.get(id) || []; if (had.length >= (o.forks ?? 3)) { for (const q of had.stale || []) live[q] = 0; continue; }
      const w = o.wander ?? 0.12, pu = N.up[id], keepOn = o.straight ?? 0.25; let dx = s[0] / s[3] + pull[0] + (R() - 0.5) * w, dy = s[1] / s[3] + pull[1] + (R() - 0.5) * w, dz = s[2] / s[3] + pull[2] + (R() - 0.5) * w;
      if (pu >= 0 && !had.length) { const t = norm([N.x[id] - N.x[pu], N.y[id] - N.y[pu], N.z[id] - N.z[pu]]); dx += t[0] * keepOn; dy += t[1] * keepOn; dz += t[2] * keepOn; }      // (a shoot goes on much as it was going)
      const d = norm([dx, dy, dz]); if (had.some((h) => h[0] * d[0] + h[1] * d[1] + h[2] * d[2] > 0.92)) { kids.set(id, had.concat([d])); continue; }      // (pulled the same way again: two points out of reach either side, tugging at one spot for ever)
      had.push(d); kids.set(id, had); let p = [N.x[id] + d[0] * step, N.y[id] + d[1] * step, N.z[id] + d[2] * step]; if (o.keep) p = o.keep(p, id); const nid = put(N, id, p, born, o.tag ?? N.tag[id]); grown++; feel(nid);
    }
    if (!grown) break;
  }
  return { rounds: r, left, nodes: N.x.length };
}

// The same wood as shoots. At each fork the line that feeds the most goes on, unless it turns too sharply; the rest begin shoots of
// their own there. ease: how often each point is moved towards the middle of its neighbours (corners become bends).
export function axesOf(N, o = {}) {
  const n = N.x.length, load = new Float64Array(n), kids = Array.from({ length: n }, () => []), roots = [];
  for (let i = 0; i < n; i++) if (N.up[i] >= 0) kids[N.up[i]].push(i); else roots.push(i);
  for (let i = n - 1; i >= 0; i--) { if (!kids[i].length) load[i] += 1; load[i] += 0.02; if (N.up[i] >= 0) load[N.up[i]] += load[i]; }
  for (let e = 0; e < (o.ease ?? 2); e++) { const X = N.x.slice(), Y = N.y.slice(), Z = N.z.slice(); for (let i = 0; i < n; i++) { const u = N.up[i]; if (u < 0 || !kids[i].length) continue; let k = kids[i][0]; for (const q of kids[i]) if (load[q] > load[k]) k = q; const w = 0.5; N.x[i] += ((X[u] + X[k]) / 2 - X[i]) * w; N.y[i] += ((Y[u] + Y[k]) / 2 - Y[i]) * w; N.z[i] += ((Z[u] + Z[k]) / 2 - Z[i]) * w; } }
  const axes = [], away = (a, b, c) => { const u = norm([N.x[b] - N.x[a], N.y[b] - N.y[a], N.z[b] - N.z[a]]), v = norm([N.x[c] - N.x[b], N.y[c] - N.y[b], N.z[c] - N.z[b]]); return u[0] * v[0] + u[1] * v[1] + u[2] * v[2]; };
  const todo = roots.map((r) => ({ start: r, up: -1, at: 0, order: 0 }));
  while (todo.length) {
    const t = todo.shift(), A = { up: t.up, at: t.at, order: t.order, p: [], born: 0, takes: 0, tag: 0 }, id = axes.length; axes.push(A); let i = t.start, before = -1; const b0 = N.born[t.start]; let b1 = b0;
    if (t.up >= 0) { const u = N.up[t.start]; A.p.push(N.x[u], N.y[u], N.z[u]); before = u; }
    for (;;) {
      A.p.push(N.x[i], N.y[i], N.z[i]); b1 = Math.max(b1, N.born[i]); A.tag = N.tag[i]; const k = A.p.length / 3 - 1, ks = kids[i]; if (!ks.length) break;
      let best = ks[0], bv = -1; for (const q of ks) { const v = load[q] * (0.35 + 0.65 * clamp(before >= 0 ? away(before, i, q) : 1, 0, 1)); if (v > bv) { bv = v; best = q; } }
      for (const q of ks) if (q !== best) todo.push({ start: q, up: id, at: k, order: t.order + 1 });
      before = i; i = best;
    }
    A.born = b0; A.takes = b1 - b0;
  }
  return axes;
}

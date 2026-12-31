// A side of a thing that hides what is behind it, though the thing is not shut: the wall of a house whose door stands open at the front, a
// wall made of boards on one side and plaster on the other. render/solid.js finds the rooms that are shut in; this finds the walls.
//
// Looked at straight on, from far off, a side is a picture of how far out its surface reaches (one sample a centimetre or so). A flat
// curtain is hung behind the surface, as large as it can be with a surface before the whole of it. A window, a doorway or a slit
// between two boards is a hole in the picture, and the curtain ends there. Somebody who looks at it aslant sees past the surface at
// the curtain's edge; so before it is used it is drawn in at every edge by as much as they could (drawIn).
//
//   curtain(tris, axis, sign, lo, hi) -> [u0, u1, v0, v1, at, deep] or null     a generator, in small steps, like solid.js
//     tris: nine numbers a triangle. The side that looks along axis (0 or 2) with that sign, within lo and hi; v is up, u is across.
//     at: where the curtain hangs on the axis; deep: how far before it the surface reaches
//   drawIn(c, eu, ev, out, into) -> into: [u0, u1, v0, v1] as it may be used by an eye at eu, ev, that stands `out` metres before it; null: not at all
const LEAST = 1.0;      // square metres: a smaller one hides nothing worth the asking

export function* curtain(T, axis, sign, lo, hi) {
  const u = axis === 0 ? 2 : 0, w = hi[u] - lo[u], h = hi[1] - lo[1]; if (!(w * h > LEAST) || !(w > 0.6) || !(h > 0.6)) return null; const s = Math.max(0.014, Math.sqrt(w * h / 300000)), nu = Math.floor(w / s), nv = Math.floor(h / s), D = new Float32Array(nu * nv).fill(-1e9); let some = 0;
  // Every triangle that faces this way, sample by sample. from: only what reaches at least so far out; pick: which of several wins at a sample
  const lay = function* (B, least, pick) {
    for (let t = 0; t < T.length; t += 9) {
      if (t % 13500 === 0) yield; const xa = T[t + u], ya = T[t + 1], za = T[t + axis] * sign, xb = T[t + 3 + u], yb = T[t + 4], zb = T[t + 3 + axis] * sign, xc = T[t + 6 + u], yc = T[t + 7], zc = T[t + 6 + axis] * sign, area = (xb - xa) * (yc - ya) - (xc - xa) * (yb - ya);
      // (its way round, seen from outside: only a triangle that faces who looks is drawn. Across and up are a right-handed pair for one of the four sides and a left-handed one for the next)
      if ((axis === 0 ? -area : area) * sign <= 1e-9 || (za < least && zb < least && zc < least)) continue;
      const x0 = Math.max(0, Math.ceil((Math.min(xa, xb, xc) - lo[u]) / s - 0.5)), x1 = Math.min(nu - 1, Math.floor((Math.max(xa, xb, xc) - lo[u]) / s - 0.5)), y0 = Math.max(0, Math.ceil((Math.min(ya, yb, yc) - lo[1]) / s - 0.5)), y1 = Math.min(nv - 1, Math.floor((Math.max(ya, yb, yc) - lo[1]) / s - 0.5)); if (x0 > x1 || y0 > y1) continue;
      const k = 1 / area; for (let j = y0; j <= y1; j++) { const y = lo[1] + (j + 0.5) * s; for (let i = x0; i <= x1; i++) { const x = lo[u] + (i + 0.5) * s, b = ((x - xa) * (yc - ya) - (xc - xa) * (y - ya)) * k, c = ((xb - xa) * (y - ya) - (x - xa) * (yb - ya)) * k; if (b < -1e-6 || c < -1e-6 || b + c > 1 + 1e-6) continue; const d = za + (zb - za) * b + (zc - za) * c, q = j * nu + i; if (d < least) continue; if (B[q] < -1e8) { some++; B[q] = d; } else if (pick > 0 ? d > B[q] : d < B[q]) B[q] = d; } }
    } };
  yield* lay(D, -1e8, 1);      // how far out is the outermost?
  if (some * s * s < LEAST) return null; yield;
  // where to hang it: tried at a few depths, just behind what a tenth, a quarter, half of the surface reaches; the largest wins
  const few = []; for (let q = 0, step = Math.max(1, (nu * nv / 4000) | 0); q < D.length; q += step) if (D[q] > -1e8) few.push(D[q]); few.sort((a, b) => b - a); if (few.length < 8) return null; const tries = [...new Set([0.35, 0.6, 0.8, 0.93].map((k) => Math.round((few[Math.floor(k * (few.length - 1))] - 0.02) * 50) / 50))]; let best = null, big = LEAST;
  const high = new Int32Array(nu + 1), stack = new Int32Array(nu + 2);
  for (const at of tries) {
    high.fill(0); for (let j = 0; j < nv; j++) { if (j % 24 === 23) yield; for (let i = 0; i < nu; i++) high[i] = D[j * nu + i] >= at ? high[i] + 1 : 0; high[nu] = 0;
      let n = 0; for (let i = 0; i <= nu; i++) { while (n && high[stack[n - 1]] >= high[i]) { const y = high[stack[--n]], x0 = n ? stack[n - 1] + 1 : 0, a = y * (i - x0) * s * s; if (a > big) { big = a; best = [x0, i, j + 1 - y, j + 1, at]; } } stack[n++] = i; } } }
  if (!best) return null; D.fill(-1e9); yield* lay(D, best[4], -1); let deep = 0; for (let j = best[2]; j < best[3]; j++) for (let i = best[0]; i < best[1]; i++) { const d = D[j * nu + i] - best[4]; if (d > deep) deep = d; }      // (the surface that closes it is the one next before the curtain: a roof's edge further out is of no account)
  // (a sample's width off every edge: between two samples nobody has looked)
  const e = s * 1.5, r = [lo[u] + best[0] * s + e, lo[u] + best[1] * s - e, lo[1] + best[2] * s + (best[2] ? e : 0), lo[1] + best[3] * s - e, best[4] * sign, deep + 0.01]; return r[1] - r[0] > 0.4 && r[3] - r[2] > 0.4 ? r : null;
}

export function drawIn(c, eu, ev, out, into) {
  const k = c[5] / out; if (!(k < 0.5)) return null; const m = 1 / (1 - k); let a = c[0], b = c[1], d = c[2], e = c[3]; if (eu < a) a = (a - eu * k) * m; if (eu > b) b = (b - eu * k) * m; if (ev < d) d = (d - ev * k) * m; if (ev > e) e = (e - ev * k) * m; if (!(b - a > 0.2) || !(e - d > 0.2)) return null; into[0] = a; into[1] = b; into[2] = d; into[3] = e; return into;
}

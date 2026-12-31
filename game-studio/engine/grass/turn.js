// The time of year turns under a meadow while it stands and somebody plays (engine/turning.js). The colours go over together, blade for blade, as far as they are told; how tall and how thick it
// stands is laid down anew a row of the land at a time, from where the turn began outwards, so that no picture has to wait for all of it.
//
//   const Y = createYear({ tableOf, now, become, tell, whole })
//     now() -> { field, table, last } of the meadow that stands, or null       become(next): it is another meadow from here on, and what is laid down from now on is laid down so
//     tell(): the table has changed, the card is to have it       whole(): all of the land has been laid down again
//   Y.turn({ season, autumn, drought, mix, tall }, u, at)      u goes from 0 to 1; what is left out stays as it is       Y.step()      once a picture      Y.busy(): is there land still to be laid down?
const YEAR = ['season', 'autumn', 'drought', 'mix', 'tall'], SLICE = 0.8, SEND = 40;      // (SLICE: milliseconds a picture for the rows; SEND: rows between one telling of the card and the next)

export function createYear({ tableOf, now, become, tell, whole }) {
  let turning = null; const other = (Q, last) => YEAR.some((k) => Q.next[k] !== last[k]);      // (somebody else has said what the meadow is, as when play is over and the ground stays: then this turn is over too)
  return {
    busy: () => !!turning && !turning.done,
    turn(to, u, at = null) {
      const M = now(); if (!M) return; const { field: F, table, last } = M, key = YEAR.map((k) => to[k] ?? last[k]).join(); if (turning && (turning.field !== F || other(turning, last))) turning = null;
      if (turning?.key !== key) {
        if (YEAR.every((k) => (to[k] ?? last[k]) === last[k])) return; const next = { ...last }, from = table.data.slice(); for (const k of YEAR) if (to[k] != null) next[k] = to[k]; const t = tableOf(next); for (const k in t) if (k !== 'data' && typeof t[k] === 'object') table[k] = t[k]; become(next);
        const mid = Math.max(0, Math.min(F.W - 1, Math.round(((at?.[2] ?? 0) + F.half) / F.cell))); turning = { field: F, key, next, from, to: t.data, u: 0, mid, n: 0, sent: 0, done: false, lo: mid, hi: mid, was: [mid, mid] };
      }
      const k = turning.u = Math.max(turning.u, Math.min(1, u)), a = turning.from, b = turning.to, d = table.data; for (let i = 0; i < d.length; i++) d[i] = a[i] === b[i] ? b[i] : a[i] + (b[i] - a[i]) * k; tell();
    },
    step() {
      const Q = turning, M = Q && now(), F = M?.field; if (!Q) return; if (F !== Q.field || other(Q, M.last)) { turning = null; return; } if (Q.done) { if (Q.u >= 1) turning = null; return; } const t0 = performance.now();
      while (!Q.done && performance.now() - t0 < SLICE) { const j = Q.mid + (Q.n & 1 ? -1 : 1) * ((Q.n + 1) >> 1); Q.n++; if (j >= 0 && j < F.W) { F.row(j); Q.lo = Math.min(Q.lo, j); Q.hi = Math.max(Q.hi, j); } if (Q.n > 2 * F.W) Q.done = true; }
      // (what has been laid down goes to the card now and then, and the near ground there is asked again; at the end the whole is taken stock of)
      if (Q.done || Q.n - Q.sent > SEND) { const z = (j) => -F.half + j * F.cell, was = Q.was; Q.sent = Q.n; Q.was = [Q.lo, Q.hi]; F.dirty.wide = true; for (const [a, b] of [[Q.lo, was[0] + 1], [was[1], Q.hi + 1]]) if (b > a) { F.tilesOf(z(a), z(b)); F.stale(-1e9, z(a), 1e9, z(b)); } } if (Q.done) whole();
    },
  };
}

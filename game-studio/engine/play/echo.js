// The bell answers. Rung where nobody is near who would listen, a small bell's echo runs along the ground for a few steps: the way somebody on foot would go to whatever the quest names next
// (lead.js), over the bridge and not through the river where the ways of the world are known (ways.js), and straight at it where they are not. For whoever has lost the thread in a wide land.
//
//   const C = createEcho(G, { at, fx, high })      null where the player has no bell or no quest      high(x, z): how high somebody stands there      C.heard(name, T, data)      C.step(dt)
//   what it says: fx('echo', the player, { way: [[x, y, z], ...], pos: where it dies away, to: whose way it is })      life.js draws it, gamesound.js lets it be heard
const LONG = 17, PACE = 1.4, AFTER = 0.5, PATIENCE = 3;      // metres it runs, metres from one light to the next; seconds after the ring; seconds the way is waited for

export function createEcho(G, { at, fx, high }) {
  const P1 = G.player; if (!P1?.c.bell || !P1.walker || !G.quest?.length) return null; let due = null; const buf = [0, 0, 0], r2 = (v) => Math.round(v * 100) / 100;
  // of what can be gone to next, the nearest that there is a way to
  const goal = () => { const W = G.folk?.ways, p = at(P1), all = G.lead().map((T) => [Math.hypot(at(T)[0] - p[0], at(T)[2] - p[2]), T]).sort((a, b) => a[0] - b[0]), can = W?.ready ? all.filter(([, T]) => W.same(p[0], p[2], at(T)[0], at(T)[2])) : []; return (can[0] || all[0])?.[1] || null; };
  return {
    heard(name, T, data) { if (name !== 'bell' || T !== P1 || data?.n > 0 || due) return; const O = goal(); if (!O) return; due = { O, t: 0 }; const q = at(O); G.folk?.ways?.want('the echo', q[0], q[2], 1.3, true); },
    step(dt) {
      if (!due || (due.t += dt) < AFTER) return; const W = G.folk?.ways, p = at(P1), q = at(due.O), known = W ? W.next('the echo', p[0], p[2], buf) : null; if (W && !known && W.busy() && due.t < PATIENCE) return;
      const way = []; let x = p[0], z = p[2]; for (let d = 0; d < LONG; d += PACE) { const left = Math.hypot(q[0] - x, q[2] - z); if (left < PACE) break; const w = known ? W.next('the echo', x, z, buf) : null, dx = w ? w[0] : (q[0] - x) / left, dz = w ? w[1] : (q[2] - z) / left; x += dx * PACE; z += dz * PACE; way.push([r2(x), r2(high(x, z)), r2(z)]); }
      const O = due.O; due = null; if (way.length) fx('echo', P1, { way, pos: way.at(-1), to: O.e.name || '' });
    },
  };
}

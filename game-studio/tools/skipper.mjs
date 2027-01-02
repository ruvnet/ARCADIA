// A skipper for the test player: it finds its way by water. The sea is laid out in squares, those too shallow or too near a rock are shut, and the way to the nearest thing that is
// wanted is looked for over the rest (A*: Hart, Nilsson and Raphael, 1968). It steers for a place a little way along it, eases off for a sharp turn, and backs off when it has run on something.
const turn = (x) => Math.atan2(Math.sin(x), Math.cos(x));
export function skipperBot(o = {}) {
  const CELL = o.cell || 10, DEEP = o.deep || 1.6; let chart = null, way = null, aim = null, at = 0, stuck = 0, back = 0, looked = -9;
  const draw = (G) => { const T = G.terrain, half = T.half + 150, n = Math.ceil(half * 2 / CELL), shut = new Uint8Array(n * n), to = (i) => -half + (i + 0.5) * CELL, of = (v) => Math.max(0, Math.min(n - 1, Math.floor((v + half) / CELL)));
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { let least = 99; for (const [a, b] of [[0, 0], [6, 0], [-6, 0], [0, 6], [0, -6]]) least = Math.min(least, T.water - T.heightAt(to(i) + a, to(j) + b)); if (least < DEEP) shut[j * n + i] = 1; }
    for (const O of G.things.values()) { if (O.gone || !O.body || O.body.isDynamic?.() || !O.size || O.e.kind.startsWith('nature:')) continue; const p = G.at(O), r = Math.hypot(O.size[0], O.size[2]) / 2 + 4; if (r > 60 || p[1] > T.water + 3 || p[1] + O.size[1] < T.water - 3) continue; for (let j = of(p[2] - r); j <= of(p[2] + r); j++) for (let i = of(p[0] - r); i <= of(p[0] + r); i++) if (Math.hypot(to(i) - p[0], to(j) - p[2]) < r + CELL * 0.4) shut[j * n + i] = 1; }
    return { n, shut, to, of }; };
  const find = (p, q) => { const { n, shut, to, of } = chart, s = of(p[2]) * n + of(p[0]), e = of(q[2]) * n + of(q[0]), g = new Float64Array(n * n).fill(Infinity), from = new Int32Array(n * n).fill(-1), open = [[0, s]]; g[s] = 0; const far = (a) => Math.hypot(a % n - e % n, (a / n | 0) - (e / n | 0));
    for (let k = 0; open.length && k < 60000; k++) { let b = 0; for (let i = 1; i < open.length; i++) if (open[i][0] < open[b][0]) b = i; const a = open[b][1]; open[b] = open[open.length - 1]; open.pop(); if (a === e || far(a) < 1.6) { const out = [[q[0], q[2]]]; for (let c = a; c !== s && c >= 0; c = from[c]) out.push([to(c % n), to(c / n | 0)]); return { way: out.reverse(), long: g[a] }; }
      const x = a % n, z = a / n | 0; for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) { const X = x + dx, Z = z + dz; if ((!dx && !dz) || X < 0 || Z < 0 || X >= n || Z >= n) continue; const c = Z * n + X; if (shut[c] && c !== e) continue; if (dx && dz && (shut[z * n + X] || shut[Z * n + x])) continue; const w = g[a] + Math.hypot(dx, dz); if (w < g[c] - 1e-9) { g[c] = w; from[c] = a; open.push([w + far(c), c]); } } }
    return null; };
  return (G, t = G.time) => {
    const T = G.player, c = T?.car; if (!c) return { move: [0, 0] }; chart ||= draw(G); const p = G.at(T), s = G.quest?.[G.step];
    if (!aim || aim.gone || aim.step !== G.step || t - looked > 20) { looked = t; const all = [...G.things.values()].filter((O) => !O.gone && (s && s.need !== 'collect' ? String(O.e.name || '').trim().toLowerCase() === String(s.name || '').trim().toLowerCase() : O.c.pickup?.give === 'score')); let best = null; for (const O of all) { const w = find(p, G.at(O)); if (w && (!best || w.long < best.long)) best = { ...w, O }; } if (!best) return { move: [0, 0] }; aim = best.O; aim.step = G.step; way = best.way; at = 0; }
    const q = G.at(aim); way[way.length - 1] = [q[0], q[2]]; while (at < way.length - 1 && Math.hypot(way[at][0] - p[0], way[at][1] - p[2]) < CELL * 1.5) at++; const to = way[at], err = turn(Math.atan2(to[0] - p[0], to[1] - p[2]) - c.yaw()), last = Math.hypot(q[0] - p[0], q[2] - p[2]);
    if (back > 0) { back--; return { move: [Math.max(-1, Math.min(1, err * 2)), -1] }; } stuck = Math.abs(c.speed) < 0.5 ? stuck + 1 : 0; if (stuck > 150) { stuck = 0; back = 120; looked = -99; }
    return { move: [Math.max(-1, Math.min(1, -err * 2)), Math.abs(err) > 1 ? 0.35 : last < 12 ? 0.55 : 1] };
  };
}

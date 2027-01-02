// Land worked out before it is needed, beside the page, so that no frame waits for it: which plants stand on a square, and the tiles of the ground. Whoever needs something at once still gets it at once
// from the land itself; this only makes that rare. Without workers (a test, a page that may not have them) there is none of it, and nothing else changes.
//
//   const A = createAhead(land, { workers })      A.plants(ix, iz) -> numbers, or undefined: not there yet, and asked for      A.got(ix, iz) -> the same, asking for nothing
//   A.tile(t, last) -> a tile's corners (engine/tiles.js), once, or undefined      A.swap(land)      A.dispose()      A.stats { asked, came, waiting }
export const canAhead = () => typeof Worker !== 'undefined' && typeof document !== 'undefined';
export function createAhead(land, o = {}) {
  const S = { asked: 0, came: 0, waiting: 0, dead: false }, woods = new Map(), tiles = new Map(), asks = new Map(), many = Math.max(1, Math.min(2, o.workers || 1)); let team = [], v = 1, n = 0, turn = 0;
  const fail = () => { S.dead = true; for (const w of team) w.terminate(); team = []; asks.clear(); S.waiting = 0; };
  try { for (let i = 0; i < many; i++) { const w = new Worker(new URL('./ahead-worker.js', import.meta.url), { type: 'module' }); w.onerror = fail; w.onmessage = (ev) => { const m = ev.data, key = asks.get(m.n); asks.delete(m.n); S.waiting = asks.size; if (key == null || m.v !== v) return; if (m.error) { console.warn('land ahead: ' + m.error); fail(); return; } S.came++; if (m.plants) { woods.set(key, m.plants); if (woods.size > 1400) woods.delete(woods.keys().next().value); } else tiles.set(key, m.tile); }; w.postMessage({ land: JSON.stringify(land), v }); team.push(w); } } catch { fail(); }
  const ask = (key, m) => { if (S.dead) return; for (const k of asks.values()) if (k === key) return; n++; S.asked++; asks.set(n, key); S.waiting = asks.size; team[turn++ % team.length].postMessage({ ...m, v, n }); };
  const A = { stats: S, get dead() { return S.dead; },
    got: (ix, iz) => woods.get(ix + ',' + iz),
    plants(ix, iz) { const k = ix + ',' + iz, p = woods.get(k); if (!p) ask(k, { plants: [ix, iz] }); return p; },
    tile(t, last) { const k = t.key, d = tiles.get(k); if (d) { tiles.delete(k); return d; } ask(k, { tile: { l: t.l, ix: t.ix, iz: t.iz, size: t.size, last } }); return undefined; },
    swap(land2, box) { v++; asks.clear(); tiles.clear(); S.waiting = 0; if (!box) woods.clear(); else for (const k of [...woods.keys()]) { const [x, z] = k.split(',').map(Number); if (x * 64 < box[2] && (x + 1) * 64 > box[0] && z * 64 < box[3] && (z + 1) * 64 > box[1]) woods.delete(k); } for (const w of team) w.postMessage({ land: JSON.stringify(land2), v }); },
    dispose() { fail(); woods.clear(); tiles.clear(); } };
  return A;
}

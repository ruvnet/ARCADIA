// Which goals of a world have been ticked off, kept on this device from one visit to the next: the keys of those that are done, under the world's name. The game says what its goals are and
// which were reached (engine/play/surf.js: G.goals); this only remembers. Nothing here throws: where the browser will keep nothing, goals last for the visit.
//
//   const K = createGoalsKept({ storage })      storage: the browser's own, or a stand-in
//   K.of(name) -> [key]      K.put(name, keys) -> true when one of them was new      K.forget(name)      goalsName(doc) -> the name a world's goals are kept under
//   K.bestOf(name) -> { points, wave }      the most points made in one game there and the best wave ridden, 0 where there is none yet
//   K.beat(name, { points, wave }) -> { points, wave }: which of the two is better than it was (and is kept); the first game at a place beats nothing
const HEAD = 'arcadia.goals.', BEST = 'arcadia.best.', MOST = 32;
export const goalsName = (doc) => String(doc?.settings?.game?.title || doc?.meta?.name || 'a game').trim().toLowerCase().slice(0, 60);
export function createGoalsKept({ storage = null } = {}) {
  const box = () => storage || globalThis.localStorage, known = new Map();
  const read = (name) => { if (known.has(name)) return known.get(name); let l = []; try { const s = box().getItem(HEAD + name), d = s ? JSON.parse(s) : null; if (Array.isArray(d)) l = d.filter((k) => typeof k === 'string' && k.length < 40).slice(0, MOST); } catch { /* nothing is kept here */ } known.set(name, l); return l; };
  const bests = new Map(), num = (v) => (Number.isFinite(+v) && +v > 0 ? +v : 0), best = (name) => { if (bests.has(name)) return bests.get(name); let b = { points: 0, wave: 0 }; try { const s = box().getItem(BEST + name), d = s ? JSON.parse(s) : null; if (d && typeof d === 'object') b = { points: Math.round(num(d.points)), wave: Math.min(10, num(d.wave)) }; } catch { /* nothing is kept here */ } bests.set(name, b); return b; };
  return {
    bestOf: (name) => ({ ...best(name) }),
    beat(name, got) { const was = best(name), now = { points: Math.max(was.points, Math.round(num(got?.points))), wave: Math.max(was.wave, Math.min(10, num(got?.wave))) }, out = { points: was.points > 0 && now.points > was.points, wave: was.wave > 0 && now.wave > was.wave }; if (now.points !== was.points || now.wave !== was.wave) { bests.set(name, now); try { box().setItem(BEST + name, JSON.stringify(now)); } catch { /* kept for this visit only */ } } return out; },
    of: (name) => [...read(name)],
    put(name, keys) { const had = read(name), all = [...new Set([...had, ...keys])].slice(0, MOST); if (all.length === had.length) return false; known.set(name, all); try { box().setItem(HEAD + name, JSON.stringify(all)); } catch { /* kept for this visit only */ } return true; },
    forget(name) { known.set(name, []); bests.set(name, { points: 0, wave: 0 }); try { box().removeItem(HEAD + name); box().removeItem(BEST + name); } catch { /* there was nothing */ } },
  };
}

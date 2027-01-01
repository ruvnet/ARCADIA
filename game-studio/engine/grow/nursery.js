// Who grows the trees a page asks for: workers, where the page may have them; else the page itself, one piece of work at a time between
// two pictures. Whoever asks need not know which. All that is asked of one tree goes to the same worker, which has it grown already.
//
//   const N = createNursery({ hands });   const r = await N.ask({ do: 'tree', doc, level }, urgent);      N.waiting   N.dispose()
import { work } from './work.js';

export function createNursery(o = {}) {
  const hands = Math.max(1, Math.min(o.hands ?? 3, Math.floor((globalThis.navigator?.hardwareConcurrency || 4) / 2))), open = new Map(), queue = [], N = { waiting: 0, by: 'page', ms: 0, hands: 0 };
  let crew = [], up = 0, last = 0, timer = 0, dead = false;
  const settle = (id, r, err) => { const q = open.get(id); if (!q) return; open.delete(id); N.waiting = open.size; if (err) q.no(new Error(err)); else q.yes(r); };
  // (in the page: one piece, then a breath, so that a picture can be drawn between two)
  const turn = () => { timer = 0; const q = queue.shift(); if (!q || dead) return; const t = performance.now(); let r, err = null; try { r = work(q.m); } catch (e) { err = String(e?.stack || e); } N.ms = performance.now() - t; settle(q.id, r, err); if (queue.length) timer = setTimeout(turn, Math.min(60, 8 + N.ms * 0.25)); };
  const here = () => { for (const W of crew) W.terminate?.(); crew = []; N.by = 'page'; N.hands = 0; queue.length = 0; for (const [id, q] of open) queue.push({ id, m: q.m }); if (queue.length && !timer) timer = setTimeout(turn, 0); };
  // who does it: told by the tree, or by whose leaves or bark it is
  const whose = (m) => { const s = m.doc ? JSON.stringify(m.doc) : String(m.species || m.kind || ''); let h = 7; for (let i = 0; i < s.length; i++) h = (Math.imul(h, 31) + s.charCodeAt(i)) | 0; return (h >>> 0) % crew.length; };
  if (!o.page && typeof Worker !== 'undefined' && typeof document !== 'undefined') try {
    for (let i = 0; i < hands; i++) { const W = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' }); W.onmessage = (e) => { const d = e.data; if (d.up) { up++; return; } settle(d.id, d.r, d.err); }; W.onerror = (e) => { e.preventDefault?.(); if (crew.length) here(); }; crew.push(W); }
    N.by = 'worker'; N.hands = crew.length; setTimeout(() => { if (!up && crew.length) here(); }, o.patience ?? 6000);      // (workers that never say they are up are ones the page's rules forbid: some say so with silence)
  } catch { here(); }
  N.ask = (m, first = false) => new Promise((yes, no) => { const id = ++last; open.set(id, { yes, no, m }); N.waiting = open.size; if (crew.length) crew[whose(m)].postMessage({ id, m }); else { queue[first ? 'unshift' : 'push']({ id, m }); if (!timer) timer = setTimeout(turn, 0); } });
  N.dispose = () => { dead = true; for (const W of crew) W.terminate(); crew = []; clearTimeout(timer); open.clear(); queue.length = 0; };
  return N;
}

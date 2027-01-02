// Maps beside the page (chart.js), so that nothing waits for them.      in: { n, land, x, z, wide, w, h, woods }      out: { n, w, h, data } once it is done. A newer one with the same `lane` takes an older one's place
import { createLand } from './land.js';
import { repair } from './recipe.js';
import { charting } from './chart.js';
const newest = new Map(), queue = []; let busy = false; const held = [];
const landOf = (text) => { let q = held.find((h) => h.text === text); if (!q) { q = { text, land: createLand(repair(JSON.parse(text)).land) }; held.unshift(q); held.length = Math.min(held.length, 9); } return q.land; };
async function run() { if (busy) return; busy = true; while (queue.length) { const m = queue.shift(); if (m.lane && newest.get(m.lane) !== m.n) continue; try { const g = charting(landOf(m.land), m); let r, t = performance.now(); for (;;) { r = g.next(); if (r.done) break; if (performance.now() - t > 30) { await new Promise((go) => setTimeout(go)); t = performance.now(); if (m.lane && newest.get(m.lane) !== m.n) break; } } if (r.done) postMessage({ n: m.n, w: r.value.w, h: r.value.h, data: r.value.data }, [r.value.data.buffer]); } catch (e) { postMessage({ n: m.n, error: String(e?.message || e) }); } } busy = false; }
onmessage = (ev) => { const m = ev.data; if (m.lane) newest.set(m.lane, m.n); queue.push(m); run(); };

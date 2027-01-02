// What a land is asked for ahead of the eye, worked out beside the page (ahead.js): the plants of a square, and tiles of its ground.
//   in: { land: text, v }   { v, n, plants: [ix, iz] }   { v, n, tile: { l, ix, iz, size, last } }      out: { v, n, plants: Float64Array }   { v, n, tile }      What was asked of a land that has become another is let go
import { createLand } from './land.js';
import { createGrowth } from './grow.js';
import { repair } from './recipe.js';
import { tileOf } from '../tiles.js';
let L = null, G = null, v = 0; const queue = []; let busy = false;
const one = (m) => { if (m.plants) { const p = Float64Array.from(G.plants(...m.plants)); postMessage({ v: m.v, n: m.n, plants: p }, [p.buffer]); } else { const d = tileOf(L, m.tile, { last: m.tile.last }); postMessage({ v: m.v, n: m.n, tile: d }, [d.position.buffer, d.normal.buffer, d.color.buffer, d.low.buffer, d.cover.buffer]); } };
async function run() { if (busy) return; busy = true; let t = performance.now(); while (queue.length) { const m = queue.shift(); if (m.v !== v) continue; try { one(m); } catch (e) { postMessage({ v: m.v, n: m.n, error: String(e?.message || e) }); } if (performance.now() - t > 25) { await new Promise((go) => setTimeout(go)); t = performance.now(); } } busy = false; }
onmessage = (ev) => { const m = ev.data; if (m.land) { v = m.v; L = createLand(repair(JSON.parse(m.land)).land); G = createGrowth(L); queue.length = 0; return; } if (m.first) queue.unshift(m); else queue.push(m); run(); };

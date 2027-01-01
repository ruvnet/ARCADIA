// What breaking waves are drawn from, made once for as long as the page is open: the tables of the five kinds of wave as pictures a shader can read, white water, drops and mist (froth.js).
//
//   await readied(E)              in pieces shorter than a frame, so that a page that is loading goes on moving (../land/water.js does it, and says so meanwhile: E.sea.arriving)
//   prepared(E) -> { pos, aux, rows, froth, spatter, all }      what has been made; all at once if nobody has
//   for (const done of surfAhead(E)) ...      the steps themselves, of a few milliseconds each (done: 0 to 1)
import { THREE } from '../render/lib.js';
import { picture } from '../land/maps.js';
import { frothSteps, spatterSteps, atOnce } from './froth.js';
import { TABLES } from './breaks.js';
import { COLS, tableSteps } from './table.js';

export function* surfAhead(E) {
  if (E.three.surf) return E.three.surf; const all = []; for (let i = 0; i < TABLES; i++) for (const it = tableSteps(i / (TABLES - 1)); ;) { const r = it.next(); yield 0.3 * (i + (r.done ? 1 : 0)) / TABLES; if (r.done) { all.push(r.value); break; } }
  const rows = all[0].rows, half = THREE.DataUtils.toHalfFloat, made = {}, low = E.LOW || E.SOFT;
  for (const key of ['pos', 'aux']) { const d = new Uint16Array(COLS * rows * TABLES * 4); for (let k = 0; k < TABLES; k++) { const a = all[k][key], n = a.length >> 1; for (let i = 0; i < n; i++) d[k * rows * COLS * 4 + i] = half(a[i]); yield 0.3 + 0.1 * ((key === 'aux' ? TABLES : 0) + k + 0.5) / (TABLES * 2); for (let i = n; i < a.length; i++) d[k * rows * COLS * 4 + i] = half(a[i]); yield 0.3 + 0.1 * ((key === 'aux' ? TABLES : 0) + k + 1) / (TABLES * 2); } const t = made[key] = new THREE.DataTexture(d, COLS, rows * TABLES, THREE.RGBAFormat, THREE.HalfFloatType); t.magFilter = t.minFilter = THREE.LinearFilter; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.generateMipmaps = false; t.needsUpdate = true; }
  let F, P; for (const it = frothSteps(low ? 128 : 256); ;) { const r = it.next(); if (r.done) { F = r.value; break; } yield 0.4 + 0.35 * r.value; } for (const it = spatterSteps(low ? 256 : 512); ;) { const r = it.next(); if (r.done) { P = r.value; break; } yield 0.75 + 0.25 * r.value; }
  if (E.three.surf) return E.three.surf; const froth = picture(F.data, F.n, { sharp: low ? 2 : 8 }); froth.of = F;      // (somebody may have wanted it at once meanwhile)
  const spatter = new THREE.DataTexture(P.data, P.n, P.n, THREE.RGBAFormat, THREE.UnsignedByteType); spatter.generateMipmaps = true; spatter.minFilter = THREE.LinearMipmapLinearFilter; spatter.magFilter = THREE.LinearFilter; spatter.anisotropy = 2; spatter.needsUpdate = true;
  return (E.three.surf = { ...made, rows, froth, spatter, all });
}
export const prepared = (E) => E.three.surf || atOnce(surfAhead(E));
const breathe = () => (globalThis.scheduler?.yield ? scheduler.yield() : new Promise((go) => { const c = new MessageChannel(); c.port1.onmessage = () => { c.port1.close(); go(); }; c.port2.postMessage(0); }));
export const readied = (E, slice = 8) => (E.three.surf ? Promise.resolve(E.three.surf) : (E.three.surfing ||= (async () => { let t = performance.now(); for (const _ of surfAhead(E)) if (performance.now() - t > slice) { await breathe(); t = performance.now(); } E.three.surfing = null; return E.three.surf; })()));

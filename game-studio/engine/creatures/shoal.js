// Koi as they are put in a world: the school (what they do: koi-mind.js), the bodies (koi.js), the coats (coat.js) and their drawing (render/herd.js), as one.
//
//   const S = createShoal(E, home, { count, size: [0.35, 0.6], variety: 'mixed', seed, tame, water })      water: render/underwater.js
//   S.step(dt)  S.draw()  S.dispose()      S.mind.scare(x, z, 1)  S.mind.feed(x, z, 6)  S.mind.visitors = [...]
import { createSchool } from './koi-mind.js';
import { koiMesh, BONES } from './koi.js';
import { paintKoi, coatOf, KOI, KOI_KINDS } from './coat.js';
import { createHerd } from '../render/herd.js';
import { plainWater } from '../render/underwater.js';

export const VARIETIES = ['mixed', ...KOI_KINDS];
const meshes = {}; const meshOf = (d) => (meshes[d] ||= koiMesh(d));

export function createShoal(E, home, o = {}) {
  const low = plainWater(E), count = Math.max(1, Math.min(40, o.count ?? 8)), mind = createSchool(home, { count, seed: o.seed ?? 1, size: o.size, tame: o.tame }), H = createHerd(E, { name: 'koi', mesh: meshOf(low ? 'plain' : 'fine'), bones: BONES, most: count, water: o.water, relief: 0.0012 });
  const kinds = mind.fish.map((F, i) => (o.variety && o.variety !== 'mixed' && KOI[o.variety] ? o.variety : coatOf((o.seed ?? 1) * 97 + i * 31))), w = low ? 256 : E.tier === 'medium' ? 384 : 512, h = w / 2; H.coats(w, h);
  kinds.forEach((k, i) => H.own(i, { metal: KOI[k].metal || 0 })); let next = 0;
  const S = { mind, herd: H, kinds, painted: 0, still: 0,
    step(dt) { mind.step(dt); },
    // a coat takes a few hundredths of a second to paint: one a frame, and a fish is not shown before it has its own
    draw(all = false) { do { if (next < count) { H.coat(next, paintKoi(kinds[next], (o.seed ?? 1) * 97 + next * 31, { w, h })); next++; } } while (all && next < count); S.painted = next; H.next(); for (let i = 0; i < next; i++) mind.fish[i].pose(H.M, i * BONES * 12); H.show(next); },
    hide() { H.hide(); }, dispose() { H.dispose(); } };
  return S;
}

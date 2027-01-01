// The smaller company as it is put in a world: what they do (others.js), their bodies (bodies.js) and the drawing (render/herd.js), as one.
//   const S = createFlock(E, 'duck', ctx, { count, size, seed, range, water })      S.step(dt)  S.draw()  S.hide()  S.dispose()      S.mind: the company (others.js)
import { createCompany } from './others.js';
import { BODIES } from './bodies.js';
import { createHerd } from '../render/herd.js';

const LOOK = { fry: { rough: 0.35, swims: true }, butterfly: { wings: 'solid', rough: 0.7 }, dragonfly: { sheer: 0.34, clear: true, rough: 0.3 }, duck: { rough: 0.62, kinds: ['drake', 'hen'] }, frog: { rough: 0.3 }, heron: { rough: 0.75 } }, meshes = {};

export function createFlock(E, kind, ctx, o = {}) {
  const mind = createCompany(kind, ctx, o); if (!mind) return null; const B = BODIES[kind], K = LOOK[kind], herds = (K.kinds || ['']).map((v, i) => { const mine = mind.list.filter((a) => (K.kinds ? (a.hen ? 1 : 0) === i : true)); if (!mine.length) return null; const H = createHerd(E, { name: kind + (v ? ', ' + v : ''), mesh: (meshes[kind + v] ||= B.mesh(v)), bones: B.bones, most: mine.length, water: K.swims ? o.water : null, rough: K.rough, wings: K.wings, sheer: K.sheer, clear: K.clear }); mine.forEach((a, j) => { if (a.tint) H.own(j, { tint: a.tint }); }); return { H, mine }; }).filter(Boolean);
  return { mind, herds, step(dt) { mind.step(dt); }, draw() { for (const { H, mine } of herds) { H.next(); mine.forEach((a, i) => B.pose(H.M, i * B.bones * 12, a)); H.show(mine.length); } }, hide() { for (const { H } of herds) H.hide(); }, dispose() { for (const { H } of herds) H.dispose(); } };
}

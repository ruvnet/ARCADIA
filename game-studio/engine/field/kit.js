// A page of maths as a thing for the shelf (kit.js): the page itself, how it is drawn, and how much of a page without end one can walk on.
import { parseField } from './text.js';
import { solidOf } from './eval.js';
import { netOf, cellFor } from './mesh.js';
import { MB } from '../mesh.js';
export const FIRST = `# a shape a line; what comes later is joined to what is there
look moss color #7c9440 #3f5a23 size 0.4 over rock 0.62
egg 2.6 1.1 2.2 rough 0.35 1.4 as rock
ball 1 at 1.2 0.9 0.3 blend 0.6 as rock
cut torus 1.5 0.35 at -0.4 0.9 0 turn 20 0 10 blend 0.25`;
const kept = new Map();
export function fieldOf(p) { const key = JSON.stringify([p.page, p.draw, p.reach, p.walk]); let f = kept.get(key); if (f) return f; const F = parseField(p.page), S = solidOf(F), w = p.walk / 2; f = { key, F, S, draw: p.draw || 'auto', reach: p.reach, walk: S.box ? null : [-w, -Math.min(w, 30), -w, w, Math.min(w, 30), w] }; kept.set(key, f); if (kept.size > 24) kept.delete(kept.keys().next().value); return f; }
const NOTHING = () => { const m = new MB(); return m.finish(); };
export const MATHS = {
  'math:shape': { label: 'Shape of maths', group: 'Maths', body: 'fixed', about: 'A shape, or a whole world, written as a page of distances: balls, boxes, rings and hills joined, cut, melted together and repeated, a line each. It has no mesh of its own.', params: { page: { t: 'text', d: FIRST, max: 12000, lines: 12, label: 'The page', page: 'maths' }, draw: { t: 'pick', d: 'auto', options: ['auto', 'live', 'mesh', 'splats'], label: 'Drawn as' }, reach: { t: 'num', d: 160, min: 10, max: 600, step: 10, unit: 'm', label: 'Without end: seen as far as' }, walk: { t: 'num', d: 80, min: 4, max: 400, step: 4, unit: 'm', label: 'Without end: walked on across' }, grip: { t: 'num', d: 0.8, min: 0, max: 1.5, step: 0.05, label: 'Grip' } },
    make(p) {
      const field = fieldOf(p), b = field.walk || field.S.box, wide = [b[3] - b[0], b[4] - b[1], b[5] - b[2]].map((v) => Math.max(0.02, v)); if (!field.solid) { const n = netOf(field.S, { box: b, cell: field.walk ? Math.max(0.5, cellFor(b, 150)) : cellFor(b, 58), fine: false, most: 160000 }); field.solid = n.index.length ? { type: 'mesh', vertices: n.position, indices: n.index } : { type: 'box', half: [0.05, 0.05, 0.05], center: [0, 0, 0] }; field.problems = [...field.F.problems, ...n.problems]; }
      return { mesh: NOTHING(), field, def: { label: 'Shape of maths', size: [wide[0], b[4], wide[2]], mass: 1, friction: p.grip, restitution: 0.02, collider: field.solid } };
    } },
};

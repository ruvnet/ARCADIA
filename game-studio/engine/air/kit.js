// The air's own things for the shelf (kit.js): a place where warm air rises.
import { MB } from '../mesh.js';
const num = (d, min, max, step, unit) => ({ t: 'num', d, min, max, step, unit }), label = (f, l) => ({ ...f, label: l });
export const AIRS = {
  'air:warm': { label: 'Warm air', group: 'Air', body: 'none', about: 'A column of air that rises: whoever flies through it under a wing is carried up. Leaves turn in it, so that it is seen.', params: { wide: label(num(18, 5, 60, 1, 'm'), 'How wide'), high: num(90, 10, 300, 5, 'm'), strong: label(num(4, 0.5, 9, 0.5, 'm/s'), 'How fast it rises') },
    // (while the world is made, a ring on the ground says where it is; in the game only the leaves do)
    make(p) { const mb = new MB(), n = 48, r = p.wide, y = 0.12; for (let i = 0; i < n; i += 2) { const a = i / n * 6.2832, b = (i + 1) / n * 6.2832, P = (q, k) => [Math.cos(q) * k, y, Math.sin(q) * k]; mb.quad(P(b, r), P(b, r - 0.35), P(a, r - 0.35), P(a, r), [0.96, 0.72, 0.28]); } return { mesh: mb.finish(), def: { label: 'Warm air', size: [p.wide * 2, 0.4, p.wide * 2], mass: 1, collider: { type: 'box', half: [0.5, 0.1, 0.5], center: [0, 0.1, 0] } } }; } },
};

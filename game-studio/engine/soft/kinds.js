// The soft kinds of the kit: a cloth that hangs, and a soft ball. On Jolt they move (jolt/soft.js); on Rapier, or with the technique
// switched off, a cloth hangs still and the ball is a firm one. What is drawn is laid over them by render/soft.js.
import { MB } from '../mesh.js';
import { PINS, CLOTHS, sheetOf, netOf } from './sheet.js';

const num = (d, min, max, step, unit) => ({ t: 'num', d, min, max, step, ...(unit ? { unit } : {}) }), pick = (d, options, label) => ({ t: 'pick', d, options, ...(label ? { label } : {}) }), color = (d) => ({ t: 'color', d });
const PATTERNS = ['plain', 'stripes', 'border', 'disc', 'checks', 'waves'];
const flat = (M, col) => { const mb = new MB(), P = (i) => [M.rest[i * 3], M.rest[i * 3 + 1], M.rest[i * 3 + 2]]; for (let i = 0; i < M.faces.length; i += 3) { const a = P(M.faces[i]), b = P(M.faces[i + 1]), c = P(M.faces[i + 2]); mb.tri(a, b, c, col); if (M.kind === 'sheet') mb.tri(a, c, b, col); } return mb.finish(); };

export const SOFT = {
  'shape:cloth': { label: 'Cloth', group: 'Shapes', body: 'none', params: { size: { t: 'vec2', d: [1.8, 1.2], min: 0.3, max: 12, step: 0.05, unit: 'm' }, pin: pick('top', PINS), slits: { t: 'int', d: 0, min: 0, max: 8 }, gather: num(1, 1, 2, 0.05), cloth: pick('cotton', Object.keys(CLOTHS)), color: color([0.17, 0.24, 0.40]), trim: color([0.92, 0.89, 0.80]), pattern: pick('plain', PATTERNS) }, comps: { soft: {} },
    make(p) { const M = sheetOf(p), [w, h] = p.size; return { mesh: flat(M, p.color), soft: { ...p }, def: { label: 'Cloth', size: [w, h, 0.06], mass: Math.max(0.01, w * h * CLOTHS[p.cloth].weight), friction: 0.5, restitution: 0, collider: { type: 'box', half: [w / 2, h / 2, 0.03], center: [0, h / 2, 0] } } }; } },
  'shape:softball': { label: 'Soft ball', group: 'Shapes', body: 'dynamic', params: { radius: num(0.35, 0.1, 2, 0.05, 'm'), mass: num(0.8, 0.05, 60, 0.05, 'kg'), color: color([0.93, 0.42, 0.24]), trim: color([0.97, 0.90, 0.76]) }, comps: { soft: { firm: 0.4 } },
    make(p) { const r = p.radius, M = netOf(r); for (let i = 1; i < M.rest.length; i += 3) M.rest[i] += r; return { mesh: flat(M, p.color), soft: { ...p }, def: { label: 'Soft ball', size: [2 * r, 2 * r, 2 * r], mass: p.mass, friction: 0.7, restitution: 0.6, collider: { type: 'ball', radius: r, center: [0, r, 0] } } }; } },
};

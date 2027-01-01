// What a place with horses in it is made of: a railed ring, a fence to jump, a trough, a bale. Kinds of the kit (kit.js), and given in its form.
import { MB } from '../mesh.js';

const num = (d, min, max, step = 0.1, unit = 'm') => ({ t: 'num', d, min, max, step, unit }), color = (d) => ({ t: 'color', d }), shade = (c, k) => [c[0] * k, c[1] * k, c[2] * k], WOOD = -3, PAINT = -11;
const def = (label, size, parts, mass = 200) => ({ label, size, mass, friction: 0.6, restitution: 0.1, collider: parts.length === 1 ? parts[0] : { type: 'multi', parts } }), slab = (x, y, z, w, h, d) => ({ type: 'box', half: [w / 2, h / 2, d / 2], center: [x, y, z] });

export const YARD = {
  // rails all the way round, with a way in at the middle of the front (+z) side
  'build:rails': { label: 'Riding ring', group: 'Built', body: 'fixed', params: { size: { t: 'vec2', d: [60, 40], min: 6, max: 200, step: 1, unit: 'm' }, height: num(1.3, 0.6, 2.4, 0.05), gap: num(4, 0, 20, 0.5), color: color([0.90, 0.89, 0.85]) },
    make(p) { const [w, d] = p.size, h = p.height, mb = new MB(), parts = [], c = p.color, lo = shade(c, 0.86); mb.sw = PAINT; mb.ao = 0.1;
      const run = (x0, z0, x1, z1) => { const l = Math.hypot(x1 - x0, z1 - z0); if (l < 0.3) return; const n = Math.max(1, Math.round(l / 2.6)), along = Math.abs(x1 - x0) > Math.abs(z1 - z0); for (let i = 0; i <= n; i++) { const x = x0 + (x1 - x0) * i / n, z = z0 + (z1 - z0) * i / n; mb.box(x, h / 2, z, 0.11, h, 0.11, lo, c); } const mx = (x0 + x1) / 2, mz = (z0 + z1) / 2; for (const y of [0.97, 0.64, 0.3]) mb.box(mx, h * y, mz, along ? l : 0.05, 0.12, along ? 0.05 : l, c); parts.push(slab(mx, h / 2, mz, along ? l : 0.12, h, along ? 0.12 : l)); };
      const X = w / 2, Z = d / 2, g = Math.min(p.gap, w - 2) / 2; run(-X, -Z, X, -Z); run(-X, -Z, -X, Z); run(X, -Z, X, Z); if (g > 0) { run(-X, Z, -g, Z); run(g, Z, X, Z); } else run(-X, Z, X, Z);
      return { mesh: mb.finish(), def: def('Riding ring', [w, h, d], parts) }; } },
  // two stands and the poles between them: something for a horse to go over. Ridden through in the middle it is a gate of a race
  'item:jump': { label: 'Fence to jump', group: 'Game', body: 'fixed', params: { width: num(3.4, 1.5, 8, 0.1), height: num(0.8, 0.3, 1.3, 0.05), color: color([0.80, 0.18, 0.14]), stand: color([0.92, 0.91, 0.87]) }, comps: { trigger: { action: 'checkpoint', reach: 1.5, once: false } },
    make(p) { const w = p.width, h = p.height, mb = new MB(), white = [0.93, 0.92, 0.88], parts = [], tall = h + 0.55; mb.sw = PAINT; mb.ao = 0.08;
      for (const s of [-1, 1]) { const x = s * (w / 2 + 0.24); for (const e of [-0.2, 0.2]) mb.box(x + e, tall / 2 + 0.03, 0, 0.09, tall, 0.09, p.stand); for (let y = 0.22; y < tall - 0.05; y += 0.24) mb.box(x, y, 0, 0.4, 0.055, 0.045, p.stand); mb.box(x - 0.2, 0.045, 0, 0.1, 0.09, 0.62, shade(p.stand, 0.8)); mb.box(x + 0.2, 0.045, 0, 0.1, 0.09, 0.62, shade(p.stand, 0.8)); parts.push(slab(x, tall / 2, 0, 0.5, tall, 0.16)); }
      const poles = Math.max(2, Math.round(h / 0.27)), n = 7; for (let k = 0; k < poles; k++) { const y = h - 0.05 - k * (h - 0.05) / poles, z = 0; for (let i = 0; i < n; i++) { const x0 = -w / 2 - 0.02 + i * (w + 0.04) / n, l = (w + 0.04) / n, c = (i + k) % 2 ? white : p.color; for (let q = 0; q < 6; q++) { const a = q / 6 * 6.2832, b = (q + 1) / 6 * 6.2832, r = 0.048, A = [y + Math.sin(a) * r, z + Math.cos(a) * r], B = [y + Math.sin(b) * r, z + Math.cos(b) * r]; mb.quad([x0, A[0], A[1]], [x0 + l, A[0], A[1]], [x0 + l, B[0], B[1]], [x0, B[0], B[1]], c); } } }
      parts.push(slab(0, h / 2, 0, w, h, 0.1)); mb.box(0, 0.05, 0.42, w, 0.1, 0.1, white); mb.box(0, 0.05, -0.42, w, 0.1, 0.1, white);      // (a pole on the ground on either side: it shows a horse where to take off)
      return { mesh: mb.finish(), def: def('Fence to jump', [w + 0.95, tall, 0.62], parts) }; } },
  'build:trough': { label: 'Water trough', group: 'Built', body: 'fixed', params: { length: num(1.8, 0.6, 6, 0.1), color: color([0.52, 0.50, 0.46]) },
    make(p) { const l = p.length, mb = new MB(), c = p.color; mb.sw = -4; mb.ao = 0.15; mb.box(0, 0.06, 0, l, 0.12, 0.62, shade(c, 0.8)); for (const s of [-1, 1]) { mb.box(0, 0.32, s * 0.27, l, 0.44, 0.08, c); mb.box(s * (l / 2 - 0.04), 0.32, 0, 0.08, 0.44, 0.62, c); } mb.sw = -10; mb.box(0, 0.44, 0, l - 0.16, 0.02, 0.46, [0.10, 0.17, 0.19]);
      return { mesh: mb.finish(), def: def('Water trough', [l, 0.54, 0.62], [slab(0, 0.27, 0, l, 0.54, 0.62)], 600) }; } },
  'item:bale': { label: 'Bale of straw', group: 'Built', body: 'dynamic', params: { color: color([0.80, 0.68, 0.36]) },
    make(p) { const mb = new MB(), c = p.color; mb.sw = -2; mb.ao = 0.12; mb.box(0, 0.22, 0, 1.0, 0.44, 0.5, c, shade(c, 1.08)); mb.sw = 0; for (const x of [-0.24, 0.24]) mb.box(x, 0.22, 0, 0.018, 0.452, 0.512, [0.62, 0.32, 0.16]);
      return { mesh: mb.finish(), def: def('Bale of straw', [1, 0.44, 0.5], [slab(0, 0.22, 0, 1, 0.44, 0.5)], 18) }; } },
};

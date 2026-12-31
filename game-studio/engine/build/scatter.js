// Small things by the hundred: fallen leaves, moss, pebbles, stones at the water, trodden earth. One thing in the world holds a list of spots
// ([x, z, how wide, how many] in its own frame), and each spot is filled here, on the ground as it lies, always in the same way for the same seed.
// They are drawn as one shape put down many times (draw.js), so a village's leaves are one draw.
import { rng, clamp } from '../math.js';
import { Solid } from './solid.js';
import { finish } from './stuff.js';
import { NOWHERE } from './grammar.js';

const mixed = (a, b) => (Math.imul((a | 0) + 1, 0x9E3779B1) ^ Math.imul((b | 0) + 7, 0x85EBCA6B)) >>> 0;
// what: shape(s), how big [least, most] in metres, colours, how deep it sits, how it lies: flat, or grown on the ground
export const LYING = {
  leaves: { label: 'Fallen leaves', about: 'Leaves that lie where they fell.', shapes: ['fallen'], size: [0.05, 0.095], colors: ['leaf #a8672f', 'leaf #b98a3a', 'leaf #8c4a2a', 'leaf #7d6a35', 'leaf #a03f28'], sink: -0.004, spin: true, tilt: 0.35, far: 1 },
  moss: { label: 'Moss', about: 'Cushions of moss.', shapes: ['tuft'], size: [0.09, 0.24], colors: ['leaf #5c6b34', 'leaf #6d7a3c', 'leaf #4e5f33'], sink: 0.01, squash: 0.5, far: 1 },
  pebbles: { label: 'Pebbles', about: 'Small stones, half in the ground.', shapes: ['pebble'], size: [0.04, 0.17], colors: ['stone #8f8b80', 'stone #7d7a72', 'stone #a09a8a', 'stone #6f6c66'], sink: 0.004, spin: true, far: 1 },
  stones: { label: 'Stones', about: 'Stones as the water leaves them.', shapes: ['cobble', 'cobble2'], size: [0.26, 0.78], colors: ['stone #86827a', 'stone #77746c', 'stone #979184'], sink: 0.32, spin: true, solid: 0.42, far: 1 },
  tread: { label: 'Trodden earth', about: 'Ground worn bare by feet: no grass grows on it.', shapes: [], size: [0, 0], colors: [], sink: 0, far: 0 },
};

export function strew(what, p, site = NOWHERE) {
  const D = LYING[what], S = new Solid({ level: 0 }), solids = []; let count = 0; (p.spots || []).forEach(([x, z, r, n], i) => {
    if (!D.shapes.length) return; const R = rng(mixed((p.seed | 0) + 5, Math.round(x * 50) * 7919 + Math.round(z * 50) + i)); for (let k = 0; k < n; k++) {
      const a = R() * Math.PI * 2, q = r * Math.sqrt(R()), px = x + Math.cos(a) * q, pz = z + Math.sin(a) * q, s = D.size[0] + (D.size[1] - D.size[0]) * R() ** 2.2 * (p.size ?? 1), y = site.heightAt(px, pz), e = 0.12, gx = (site.heightAt(px + e, pz) - site.heightAt(px - e, pz)) / (2 * e), gz = (site.heightAt(px, pz + e) - site.heightAt(px, pz - e)) / (2 * e), t = D.tilt ? (R() - 0.5) * D.tilt : 0, u = D.tilt ? (R() - 0.5) * D.tilt : 0, l = Math.hypot(gx - t, 1, gz - u), N = [-(gx - t) / l, 1 / l, -(gz - u) / l], w = R() * Math.PI * 2; if (what !== 'stones' && site.water != null && y < site.water) continue;
      let X = [Math.cos(w), 0, Math.sin(w)]; const d = X[0] * N[0] + X[2] * N[2]; X = [X[0] - N[0] * d, -N[1] * d, X[2] - N[2] * d]; const m = Math.hypot(...X); X = X.map((v) => v / m); const Z = [X[1] * N[2] - X[2] * N[1], X[2] * N[0] - X[0] * N[2], X[0] * N[1] - X[1] * N[0]], sy = s * (D.squash ?? 1) * (0.8 + 0.4 * R()), sz = s * (0.8 + 0.35 * R()); S.of(finish(D.colors[Math.floor(R() * D.colors.length)]));
      S.inst(D.shapes[Math.floor(R() * D.shapes.length)], [X[0] * s, X[1] * s, X[2] * s, N[0] * sy, N[1] * sy, N[2] * sy, Z[0] * sz, Z[1] * sz, Z[2] * sz, px, y - D.sink * s, pz], { tone: 0.8 + R() * 0.35 }); count++; if (D.solid && s > D.solid && solids.length < 60) solids.push({ type: 'cylinder', axis: 'y', halfHeight: +(sy * 0.2).toFixed(3), radius: +(s * 0.4).toFixed(3), center: [px, y, pz].map((v) => +v.toFixed(3)) });
    } });
  const M = S.done(); M.shade = new Float32Array(M.n).fill(1); for (const Q of M.many.values()) Q.shade = new Float32Array(Q.sd.length).fill(1); return { mesh: Object.assign(M, { shadow: false }), solids, count };
}
export function scatterKind(what) {
  const D = LYING[what]; return { label: D.label, group: 'Lying about', body: 'fixed', follows: true, about: D.about, params: { spots: { t: 'line', per: 4, least: 1, max: 400, d: [[0, 0, 0.9, what === 'stones' ? 5 : what === 'tread' ? 0 : 24]], label: 'Spots' }, seed: { t: 'int', d: 1, min: 0, max: 9999, label: 'Seed' }, ...(D.shapes.length ? { size: { t: 'num', d: 1, min: 0.3, max: 3, step: 0.05, label: 'Size' } } : {}) },
    ...(what === 'tread' ? { rects: (p) => p.spots.map(([x, z, r]) => [x, z, r, r, 1, 0]) } : {}),
    make(p, ctx) { const site = ctx?.heightAt ? { ...NOWHERE, heightAt: ctx.heightAt, water: ctx.water ?? null } : NOWHERE, B = strew(what, p, site); let x = 0.5, z = 0.5; for (const [a, b, r] of p.spots) { x = Math.max(x, Math.abs(a) + r); z = Math.max(z, Math.abs(b) + r); } return { build: { houses: [], still: [B.mesh], dressing: true }, def: { label: D.label, size: [2 * x, 0.2, 2 * z], mass: 50, friction: 0.9, restitution: 0, collider: B.solids.length ? { type: 'multi', parts: B.solids } : { type: 'box', half: [0.02, 0.02, 0.02], center: [0, -0.4, 0] } } }; } };
}
export const scatterKinds = () => Object.fromEntries(Object.keys(LYING).map((k) => ['dress:' + k, scatterKind(k)]));

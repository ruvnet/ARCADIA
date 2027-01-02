// The kit: everything a world can hold that is made rather than modelled. Shapes, built things, painted markings, plants.
// Each kind says what can be set on it (params, with a type and limits the editor, the validator and Claude all read) and how to
// make it: a mesh, and a description the physics understands (size, mass, friction, bounce, collider), the same form the
// manifest gives for a modelled asset. Models from the manifest are kinds too ("asset:<id>") but need no entry here.
//
//   const made = KIT['shape:box'].make({ size: [2, 1, 1], color: [0.7, 0.5, 0.3], mat: 'wood' });
//   made.mesh (for E.make), made.def { label, size, mass, friction, restitution, collider }, made.mode (0 lit, 3 ground)
import { MB } from './mesh.js';
import { M, rng, lerp, vnoise } from './math.js';
import { createScenery } from './scenery.js';
import { wildKinds } from './wildplants.js';
import { HAMLET } from './hamlet/kinds.js';
import { EFFECTS, WATERS, FLOWS } from './parts/kinds.js';
import { CREATURES } from './creatures/kinds.js';
import { ROAD } from './roadkit.js';
import { YARD } from './animal/yard.js';
import { SOFT } from './soft/kinds.js';
import { piecesOf, settle, sheet } from './drape.js';
import { BUILDINGS } from './build/kinds.js';
import { BREAKS } from './surf/kinds.js';
import { SLOPES } from './slope/kit.js';
import { AIRS } from './air/kit.js';
import { DEEPS } from './deep/kit.js';
import { MATHS } from './field/kit.js';
import { RACING } from './race/kit.js';
import { drawnAt } from './build/town.js';

// what a made thing is made of: the surface the shader draws (see render/materials.js), and how it weighs, grips and bounces
export const MATERIALS = {
  plain: { id: 0, density: 700, friction: 0.6, bounce: 0.2 }, wood: { id: 3, density: 600, friction: 0.5, bounce: 0.25 }, stone: { id: 4, density: 2400, friction: 0.7, bounce: 0.1 },
  plaster: { id: 5, density: 1200, friction: 0.6, bounce: 0.1 }, tile: { id: 6, density: 1900, friction: 0.5, bounce: 0.15 }, thatch: { id: 2, density: 150, friction: 0.8, bounce: 0.05 },
  metal: { id: 7, density: 7800, friction: 0.4, bounce: 0.3 }, rubber: { id: 8, density: 1100, friction: 0.95, bounce: 0.8 }, ice: { id: 9, density: 920, friction: 0.03, bounce: 0.1 },
  glass: { id: 10, density: 2500, friction: 0.3, bounce: 0.2 }, paint: { id: 11, density: 900, friction: 0.5, bounce: 0.25 },
};
const MAT = Object.keys(MATERIALS);
// Something made of a surface (material/material.js: a surface of the library, or a material of the world) weighs, grips and bounces like
// one of these, and is handed to its maker as that name starred ("wood*"): the corners made of it are then marked 20, which is what tells
// the drawing which part of a thing to dress (render/wear.js).
export const DRESSED = 20;
for (const k of MAT) MATERIALS[k + '*'] = { ...MATERIALS[k], id: DRESSED };
// field types: num, int, vec2, vec3 (metres unless a unit says otherwise), color [r, g, b] 0..1, pick (one of options), bool, text
const f = { size3: (d, min = 0.05, max = 200) => ({ t: 'vec3', d, min, max, step: 0.05, unit: 'm' }), color: (d) => ({ t: 'color', d }), mat: (d = 'plain') => ({ t: 'pick', d, options: MAT, surfaces: true, label: 'Made of' }),
  num: (d, min, max, step = 0.1, unit = '') => ({ t: 'num', d, min, max, step, unit }), int: (d, min, max) => ({ t: 'int', d, min, max }), bool: (d) => ({ t: 'bool', d }) };
const phys = (label, size, volume, mat, collider) => { const m = MATERIALS[mat] || MATERIALS.plain; return { label, size, mass: Math.max(0.01, volume * m.density), friction: m.friction, restitution: m.bounce, collider }; };
const begin = (mat) => { const mb = new MB(); mb.sw = -(MATERIALS[mat]?.id || 0); return mb; };
// a wall round a court: a foot of stone, plaster between timber posts, and a little roof of tiles along the top
function tiledWall(mb, w, h, d, p) {
  const own = mb.sw, wood = [0.20, 0.14, 0.10], foot = Math.min(0.4, h * 0.2), n = Math.max(1, Math.round(w / 1.9)), gap = w / n; mb.box(0, h / 2 + foot / 2, 0, w, h - foot, d * 0.8, p.color);
  mb.sw = -MATERIALS.stone.id; const stones = Math.max(2, Math.round(w / 0.8)); for (let i = 0; i < stones; i++) { const k = 0.8 + 0.35 * ((i * 7919 % 11) / 11), q = w / stones; mb.box(-w / 2 + q * (i + 0.5), foot / 2, 0, q - 0.015, foot, d + 0.1, [0.42 * k, 0.41 * k, 0.39 * k]); }
  mb.sw = -MATERIALS.wood.id; for (let i = 0; i <= n; i++) mb.box(Math.max(-w / 2 + 0.06, Math.min(w / 2 - 0.06, -w / 2 + gap * i)), (h + foot) / 2, 0, 0.13, h - foot, d, wood); for (const y of [foot + 0.05, h - 0.06]) mb.box(0, y, 0, w, 0.11, d * 0.96, wood);
  mb.sw = -MATERIALS.tile.id; const tile = [0.20, 0.22, 0.25]; mb.gable(-w / 2 - 0.02, w / 2 + 0.02, h, d + 0.62, 0.26, 0.06, tile, wood); mb.box(0, h + 0.3, 0, w + 0.04, 0.1, 0.16, tile); const ribs = Math.round(w / 0.3), a = Math.atan2(0.26, (d + 0.62) / 2);
  for (let i = 0; i <= ribs; i++) for (const s of [-1, 1]) for (const t of [0.25, 0.75]) mb.box(-w / 2 + w * i / ribs, h + 0.075 + 0.26 * (1 - t), s * (d + 0.62) / 2 * t, 0.05, 0.05, (d + 0.62) / 4 + 0.03, tile); void a; mb.sw = own;
}
const shade = (c, k) => [c[0] * k, c[1] * k, c[2] * k];

export const KIT = {
  // ------------------------------------------------------------------------------------------------ shapes
  'shape:box': { label: 'Box', group: 'Shapes', body: 'dynamic', params: { size: f.size3([1, 1, 1]), color: f.color([0.74, 0.70, 0.62]), mat: f.mat() },
    make(p) { const [w, h, d] = p.size, mb = begin(p.mat); mb.ao = 0.12; mb.box(0, h / 2, 0, w, h, d, p.color);
      return { mesh: mb.finish(), def: phys('Box', [w, h, d], w * h * d, p.mat, { type: 'box', half: [w / 2, h / 2, d / 2], center: [0, h / 2, 0] }) }; } },
  // a cloth let fall over whatever stands under it (drape.js). ctx.under: the pieces there are, where it hangs over them and which way it is turned; without that it lies over a stool of its own
  'shape:throw': { label: 'Cloth laid over', group: 'Shapes', body: 'none', params: { size: { t: 'vec2', d: [1.8, 1.8], min: 0.3, max: 8, step: 0.05, unit: 'm' }, stiff: f.num(0.16, 0.02, 0.9, 0.02), color: f.color([0.72, 0.66, 0.54]), mat: f.mat('plain') },
    make(p, ctx) { const U = ctx?.under?.() || { at: [0, 0, 0], yaw: 0, pieces: piecesOf([{ def: { collider: { type: 'cylinder', axis: 'y', halfHeight: 0.31, radius: 0.27, center: [0, 0.31, 0] } }, pos: [0, 0, 0], quat: { x: 0, y: 0, z: 0, w: 1 } }]) }, S = settle({ size: p.size, stiff: p.stiff, ...U }), mb = begin(p.mat); sheet(mb, S, p.color); const h = Math.max(0.05, S.high - S.low);
      return { mesh: mb.finish(), leaf: false, def: phys('Cloth laid over', [p.size[0], Math.max(0.05, S.high), p.size[1]], p.size[0] * p.size[1] * 0.002, p.mat, { type: 'box', half: [p.size[0] * 0.3, h / 2, p.size[1] * 0.3], center: [0, S.low + h / 2, 0] }) }; } },
  'shape:ball': { label: 'Ball', group: 'Shapes', body: 'dynamic', params: { radius: f.num(0.5, 0.03, 50, 0.05, 'm'), color: f.color([0.85, 0.36, 0.26]), mat: f.mat('rubber') },
    make(p) { const r = p.radius, mb = begin(p.mat); const fine = MATERIALS[p.mat]?.id === DRESSED; mb.ball(0, r, 0, r, r, r, p.color, mb.sw, fine ? 24 : 10, fine ? 44 : 18);      // (one that wears a surface is looked at closely: rounder)
      return { mesh: mb.finish(), def: phys('Ball', [2 * r, 2 * r, 2 * r], 4.18879 * r * r * r, p.mat, { type: 'ball', radius: r, center: [0, r, 0] }) }; } },
  'shape:cylinder': { label: 'Cylinder', group: 'Shapes', body: 'dynamic', params: { radius: f.num(0.5, 0.03, 50, 0.05, 'm'), height: f.num(1, 0.03, 200, 0.05, 'm'), color: f.color([0.56, 0.60, 0.64]), mat: f.mat('metal') },
    make(p) { const r = p.radius, h = p.height, n = MATERIALS[p.mat]?.id === DRESSED ? 48 : 24, mb = begin(p.mat), lo = shade(p.color, 0.84);
      for (let i = 0; i < n; i++) {
        const a0 = i / n * 6.2832, a1 = (i + 1) / n * 6.2832, x0 = Math.cos(a0) * r, z0 = Math.sin(a0) * r, x1 = Math.cos(a1) * r, z1 = Math.sin(a1) * r;
        mb.raw([x1, 0, z1], [x1 / r, 0, z1 / r], lo, mb.sw); mb.raw([x0, 0, z0], [x0 / r, 0, z0 / r], lo, mb.sw); mb.raw([x0, h, z0], [x0 / r, 0, z0 / r], p.color, mb.sw);
        mb.raw([x1, 0, z1], [x1 / r, 0, z1 / r], lo, mb.sw); mb.raw([x0, h, z0], [x0 / r, 0, z0 / r], p.color, mb.sw); mb.raw([x1, h, z1], [x1 / r, 0, z1 / r], p.color, mb.sw);
        mb.tri([0, h, 0], [x1, h, z1], [x0, h, z0], p.color); mb.tri([0, 0, 0], [x0, 0, z0], [x1, 0, z1], lo);
      }
      return { mesh: mb.finish(), def: phys('Cylinder', [2 * r, h, 2 * r], 3.14159 * r * r * h, p.mat, { type: 'cylinder', axis: 'y', halfHeight: h / 2, radius: r, center: [0, h / 2, 0] }) }; } },
  'shape:ramp': { label: 'Ramp', group: 'Shapes', body: 'fixed', params: { size: f.size3([2, 1, 3]), color: f.color([0.66, 0.60, 0.50]), mat: f.mat('wood') },
    make(p) { const [w, h, d] = p.size, x = w / 2, z = d / 2, mb = begin(p.mat), c = p.color, s = shade(c, 0.86);     // rises from the front edge (+z) to the back (-z)
      mb.quad([-x, 0, z], [x, 0, z], [x, h, -z], [-x, h, -z], c); mb.quad([x, 0, -z], [-x, 0, -z], [-x, h, -z], [x, h, -z], s); mb.quad([-x, 0, -z], [x, 0, -z], [x, 0, z], [-x, 0, z], shade(c, 0.7));
      mb.tri([x, 0, z], [x, 0, -z], [x, h, -z], s); mb.tri([-x, 0, -z], [-x, 0, z], [-x, h, -z], s);
      return { mesh: mb.finish(), def: phys('Ramp', [w, h, d], w * h * d / 2, p.mat, { type: 'hulls', hulls: [[-x, 0, z, x, 0, z, x, 0, -z, -x, 0, -z, x, h, -z, -x, h, -z]], volumes: [1] }) }; } },

  // ------------------------------------------------------------------------------------------------ built things
  // a poured slab: lies on the ground a few millimetres proud of it, in bays, with an optional painted border
  'build:slab': { label: 'Concrete slab', group: 'Built', body: 'none', mode: 3, foot: (p) => p.size, params: { size: { t: 'vec2', d: [24, 18], min: 1, max: 400, step: 1, unit: 'm' }, bay: f.num(4, 0, 50, 0.5, 'm'), border: f.bool(true), color: f.color([0.60, 0.59, 0.57]), paint: f.color([0.86, 0.66, 0.13]), mat: f.mat() },
    make(p) { const [w, d] = p.size, x0 = -w / 2, z0 = -d / 2, Y = 0.006, mb = new MB(), worn = MATERIALS[p.mat]?.id === DRESSED, top = worn ? -DRESSED : 0, n = (x, z) => { const v = 0.93 + 0.17 * vnoise(x * 0.35 + 3, z * 0.35 + 8) + 0.07 * vnoise(x * 1.9, z * 1.9 + 40) - 0.12; return shade(p.color, v); };
      const nx = Math.max(1, Math.round(w)), nz = Math.max(1, Math.round(d)), sx = w / nx, sz = d / nz;
      for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const xa = x0 + i * sx, xb = xa + sx, za = z0 + j * sz, zb = za + sz; mb.tri([xa, Y, za], [xa, Y, zb], [xb, Y, zb], [n(xa, za), n(xa, zb), n(xb, zb)], top, top, top); mb.tri([xa, Y, za], [xb, Y, zb], [xb, Y, za], [n(xa, za), n(xb, zb), n(xb, za)], top, top, top); }
      const strip = (ax, az, bx, bz, wd, col, y) => { const dx = bx - ax, dz = bz - az, l = Math.hypot(dx, dz) || 1, ox = -dz / l * wd / 2, oz = dx / l * wd / 2; mb.quad([ax - ox, y, az - oz], [ax + ox, y, az + oz], [bx + ox, y, bz + oz], [bx - ox, y, bz - oz], col); };
      if (p.bay > 0 && !worn) { const J = shade(p.color, 0.5); for (let x = x0 + p.bay; x < w / 2 - 0.01; x += p.bay) strip(x, z0, x, -z0, 0.035, J, Y + 0.002); for (let z = z0 + p.bay * 0.75; z < d / 2 - 0.01; z += p.bay * 0.75) strip(x0, z, -x0, z, 0.035, J, Y + 0.002); }
      if (p.border && w > 2 && d > 2) { const m = 0.55, a = x0 + m, b = -x0 - m, c = z0 + m, e = -z0 - m; strip(a, c, b, c, 0.12, p.paint, Y + 0.003); strip(b, c, b, e, 0.12, p.paint, Y + 0.003); strip(b, e, a, e, 0.12, p.paint, Y + 0.003); strip(a, e, a, c, 0.12, p.paint, Y + 0.003); }
      return { mesh: mb.finish(), def: { label: 'Concrete slab', size: [w, 0.012, d], mass: 1, friction: 0.9, restitution: 0.2, collider: { type: 'box', half: [w / 2, 0.006, d / 2], center: [0, 0.006, 0] } }, footprint: [w, d] }; } },
  // a 20 ft shipping container: 6.058 x 2.591 x 2.438 m
  'build:container': { label: 'Shipping container', group: 'Built', body: 'fixed', foot: () => [6.058, 2.438], params: { color: f.color([0.56, 0.23, 0.17]) },
    make(p) { const L = 6.058, W = 2.438, H = 2.591, col = p.color, dark = shade(col, 0.72), mb = new MB();
      mb.box(0, H / 2, 0, L, H, W, col, shade(col, 0.9));
      for (let i = 0; i < 30; i++) { const x = -L / 2 + 0.2 + i * (L - 0.4) / 29; for (const s of [-1, 1]) mb.box(x, H / 2, s * (W / 2 + 0.012), 0.09, H - 0.34, 0.03, dark); }      // corrugation
      for (const sx of [-1, 1]) { mb.box(sx * (L / 2 + 0.012), H / 2, 0, 0.03, H - 0.3, W - 0.3, dark); for (const sz of [-1, 1]) mb.box(sx * (L / 2 - 0.08), H / 2, sz * (W / 2 - 0.08), 0.18, H + 0.02, 0.18, dark); }
      return { mesh: mb.finish(), def: { label: 'Shipping container', size: [L, H, W], mass: 2200, friction: 0.6, restitution: 0.1, collider: { type: 'box', half: [L / 2, H / 2, W / 2], center: [0, H / 2, 0] } } }; } },
  'build:wall': { label: 'Wall', group: 'Built', body: 'fixed', foot: (p) => [p.size[0], p.size[2]], params: { size: f.size3([4, 2.4, 0.25]), color: f.color([0.86, 0.83, 0.76]), mat: f.mat('plaster'), style: { t: 'pick', d: 'plain', options: ['plain', 'tiled roof'] } },
    make(p) { const [w, h, d] = p.size, mb = begin(p.mat); mb.ao = 0.2; if (p.style === 'tiled roof') tiledWall(mb, w, h, d, p); else mb.box(0, h / 2, 0, w, h, d, p.color);
      return { mesh: mb.finish(), def: phys('Wall', [w, h, d], w * h * d, p.mat, { type: 'box', half: [w / 2, h / 2, d / 2], center: [0, h / 2, 0] }) }; } },

  'build:doors': { label: 'Gate doors', group: 'Built', body: 'fixed', foot: (p) => [p.size[0], p.size[2]], params: { size: f.size3([3, 2.5, 0.18]), color: f.color([0.34, 0.22, 0.13]) },
    make(p) { const [w, h, d] = p.size, mb = begin('wood'), dark = p.color.map((c) => c * 0.62), iron = [0.09, 0.09, 0.10]; mb.ao = 0.2; const n = Math.max(4, Math.round(w / 0.24)), b = w / n, tone = (i) => { const k = 0.88 + 0.24 * ((i * 7919 % 13) / 13); return p.color.map((c) => c * k); };
      for (let i = 0; i < n; i++) mb.box(-w / 2 + b * (i + 0.5), h / 2, 0, b - 0.012, h, d * 0.55, tone(i)); mb.box(0, h / 2, 0, w - 0.02, h - 0.02, d * 0.4, dark);
      for (const y of [0.14, 0.5, 0.86]) for (const s of [-1, 1]) for (const e of [-1, 1]) mb.box(e * w / 4, h * y, s * d * 0.34, w / 2 - 0.05, 0.15, d * 0.24, dark);
      mb.sw = -MATERIALS.metal.id; for (const s of [-1, 1]) { for (const y of [0.14, 0.5, 0.86]) for (const e of [-1, 1]) for (const x of [0.07, 0.17, 0.27, 0.37]) mb.ball(e * w * (0.03 + x), h * y, s * d * 0.47, 0.026, 0.026, 0.014, iron, 0, 4, 8); for (const e of [-1, 1]) mb.box(e * 0.1, h * 0.5, s * d * 0.48, 0.05, 0.3, 0.02, iron); }
      return { mesh: mb.finish(), def: phys('Gate doors', [w, h, d], w * h * d, 'wood', { type: 'box', half: [w / 2, h / 2, d / 2], center: [0, h / 2, 0] }) }; } },

  // ------------------------------------------------------------------------------------------------ paint on the ground
  'mark:line': { label: 'Painted line', group: 'Markings', body: 'none', mode: 3, foot: (p) => [p.width, p.length], params: { length: f.num(4, 0.2, 400, 0.1, 'm'), width: f.num(0.1, 0.02, 5, 0.01, 'm'), color: f.color([0.84, 0.84, 0.80]) },
    make(p) { const l = p.length / 2, w = p.width / 2, y = 0.0095, mb = new MB(); mb.quad([-w, y, -l], [-w, y, l], [w, y, l], [w, y, -l], p.color);
      return { mesh: mb.finish(), def: { label: 'Painted line', size: [p.width, 0.012, p.length], mass: 1, friction: 0.9, restitution: 0.2, collider: { type: 'box', half: [Math.max(w, 0.12), 0.006, l], center: [0, 0.006, 0] } } }; } },
  'mark:hatch': { label: 'Hatched zone', group: 'Markings', body: 'none', mode: 3, foot: (p) => p.size, params: { size: { t: 'vec2', d: [5, 2.6], min: 0.5, max: 100, step: 0.1, unit: 'm' }, stripe: f.num(0.16, 0.04, 1, 0.01, 'm'), gap: f.num(0.5, 0.1, 5, 0.05, 'm'), color: f.color([0.86, 0.66, 0.13]) },
    make(p) { const [w, d] = p.size, y = 0.0095, mb = new MB(), lean = d * 0.5, s = p.stripe / 2;
      for (let x = -w / 2; x + lean < w / 2 + 0.001; x += p.gap) mb.quad([x - s, y, d / 2], [x + s, y, d / 2], [x + lean + s, y, -d / 2], [x + lean - s, y, -d / 2], p.color);
      return { mesh: mb.finish(), def: { label: 'Hatched zone', size: [w, 0.012, d], mass: 1, friction: 0.9, restitution: 0.2, collider: { type: 'box', half: [w / 2, 0.006, d / 2], center: [0, 0.006, 0] } } }; } },
  'mark:bays': { label: 'Parking bays', group: 'Markings', body: 'none', mode: 3, foot: (p) => [p.count * p.width, p.depth], params: { count: f.int(3, 1, 40), width: f.num(1.75, 0.5, 20, 0.05, 'm'), depth: f.num(2.5, 0.5, 40, 0.1, 'm'), color: f.color([0.84, 0.84, 0.80]) },
    make(p) { const w = p.count * p.width, d = p.depth, y = 0.0095, t = 0.045, mb = new MB();
      for (let i = 0; i <= p.count; i++) { const x = -w / 2 + i * p.width; mb.quad([x - t, y, -d / 2], [x - t, y, d / 2], [x + t, y, d / 2], [x + t, y, -d / 2], p.color); }
      mb.quad([-w / 2, y, d / 2 - t], [-w / 2, y, d / 2 + t], [w / 2, y, d / 2 + t], [w / 2, y, d / 2 - t], p.color);
      return { mesh: mb.finish(), def: { label: 'Parking bays', size: [w, 0.012, d], mass: 1, friction: 0.9, restitution: 0.2, collider: { type: 'box', half: [w / 2, 0.006, d / 2], center: [0, 0.006, 0] } } }; } },
};

// ------------------------------------------------------------------------------------------------ plants and stones (Kawabe's, one at a time)
const PLANT = { pine: ['Pine', 0.24, 5.5], oak: ['Oak', 0.28, 4.5], cherry: ['Cherry tree', 0.22, 3.5], willow: ['Willow', 0.28, 4.5], bamboo: ['Bamboo', 0.07, 5], shrub: ['Shrub', 0, 0.8], boulder: ['Boulder', 0, 0] };
for (const [k, [label, trunk, tall]] of Object.entries(PLANT)) {
  KIT['plant:' + k] = { label, group: 'Plants', body: 'fixed', params: k === 'boulder' ? { radius: f.num(0.8, 0.2, 6, 0.1, 'm'), seed: f.int(1, 0, 9999) } : { scale: f.num(1, 0.3, 3, 0.05), seed: f.int(1, 0, 9999) },
    make(p, ctx = {}) { const S = createScenery({ seed: 1000 + (p.seed | 0) * 7 + k.length }), grown = ctx.grown && k !== 'boulder';      // (ctx.grown: this world's trees are grown, grow/instead.js)
      if (k === 'boulder') { S.boulder(0, 0, p.radius, true); const r = p.radius; return { mesh: S.finish(), def: { label, size: [r * 2.2, r * 1.3, r * 2.2], mass: 2400 * r * r * r * 3, friction: 0.7, restitution: 0.1, collider: { type: 'ball', radius: r * 0.82, center: [0, r * 0.3, 0] } } }; }
      if (grown) { /* seen otherwise */ } else if (k === 'shrub') S.shrub(0, 0, false); else S[k](0, 0, p.scale);
      const s = k === 'shrub' ? 1 : p.scale, h = Math.max(0.6, tall * s), r = Math.max(0.12, trunk * s) || 0.3;
      return { mesh: S.finish(), sway: true, trees: grown ? [ctx.grown(k, 0, 0, s, (p.seed | 0) * 13 + 1)] : null, def: { label, size: [r * 2, h, r * 2], mass: 300, friction: 0.7, restitution: 0.1, collider: { type: 'cylinder', axis: 'y', halfHeight: h / 2, radius: k === 'shrub' ? 0.3 : r, center: [0, h / 2, 0] } } }; } };
}
// flowers, grain, what stands in a marsh, and the trees of the heights (wildplants.js, after the Kawabe page)
wildKinds(KIT, f, MB, rng);
// a belt of growing things round a clearing: grown trees near, simple ones far, boulders, shrubs and flowers, as one mesh
KIT['nature:belt'] = { label: 'Meadow belt', group: 'Plants', body: 'fixed', params: { inner: f.num(21, 2, 300, 1, 'm'), outer: f.num(46, 4, 400, 1, 'm'), far: f.num(150, 10, 600, 5, 'm'), trees: f.int(20, 0, 80), boulders: f.int(14, 0, 80), shrubs: f.int(90, 0, 400), flowers: f.int(320, 0, 2000), farTrees: f.int(130, 0, 600), seed: f.int(1, 0, 9999) },
  make(p, ctx = {}) { const hAt = ctx.heightAt || (() => 0), S = createScenery({ seed: 4000 + (p.seed | 0) * 107, heightAt: hAt }), R = rng(70 + (p.seed | 0) * 7), keep = ctx.keep || (() => true), level = ctx.level || (() => 1), parts = [], grown = ctx.grown, trees = [], up = (name, x, z, size = 1) => trees.push({ ...grown(name, x, z, size), pos: [x, hAt(x, z), z] });      // ctx.heightAt: the ground under the belt, in the belt's own frame
    const ring = (n, r0, r1, fn) => { for (let i = 0; i < n; i++) { const a = R() * 6.2832, r = lerp(r0, r1, Math.sqrt(R())), x = Math.cos(a) * r * 1.15, z = Math.sin(a) * r; if (keep(x, z, 4)) fn(x, z, i, level(x, z)); } };      // (level: 1 on level ground, 0 on a wall. Nothing takes root on a cliff, and no stone lies on one)
    ring(p.trees, p.inner, p.outer, (x, z, i, up_) => { if (up_ < 0.78) return; const k = i % 5, name = k === 0 ? 'cherry' : k < 3 ? 'pine' : 'oak'; if (grown) up('near', x, z); else S[name](x, z); parts.push({ type: 'cylinder', axis: 'y', halfHeight: 2, radius: 0.26, center: [x, hAt(x, z) + 2, z] }); });
    ring(p.farTrees, p.outer, p.far, (x, z, i, up_) => { if (up_ < 0.74) return; const name = i % 6 === 0 ? 'cherry' : 'pine'; if (grown) up('far', x, z, 1.12); else S.farTree(x, z, name); });
    ring(p.boulders, p.inner * 0.7, p.outer, (x, z, i, up_) => { const r = 0.5 + R() * 0.9; if (up_ < 0.8) return; S.boulder(x, z, r); parts.push({ type: 'ball', radius: r * 0.82, center: [x, hAt(x, z) + r * 0.3, z] }); });
    ring(p.shrubs, p.inner * 0.6, p.outer, (x, z, i, up_) => { if (up_ < 0.7) return; if (!grown) S.shrub(x, z); else if (i % 3 === 0) up(i % 2 ? 'fern' : 'shrub', x, z); }); if (!ctx.blades) ring(p.flowers, p.inner * 0.55, p.outer * 0.8, (x, z) => S.flower(x, z));      // (among blades the meadow has flowers of its own)
    return { mesh: S.finish(), sway: true, trees: grown ? trees : null, def: { label: 'Meadow belt', size: [p.far * 2, 8, p.far * 2], mass: 1, friction: 0.7, restitution: 0.1, collider: { type: 'multi', parts } } }; } };

// ------------------------------------------------------------------------------------------------ game pieces
// Things a game is made of: what is collected, what marks the way, what hurts. They are ghosts by default (nothing collides with
// them); what they do in play is given by behaviours (play/components.js), which the templates and the Add shelf put on them.
const GLOW = -1.25;                                              // self-lit, in its own colour (see render/materials.js)
const item = (label, size, collider) => ({ label, size, mass: 0.2, friction: 0.5, restitution: 0.2, collider: collider || { type: 'box', half: [size[0] / 2, size[1] / 2, size[2] / 2], center: [0, size[1] / 2, 0] } });
// a flat outline in the x-y plane given thickness along z: front, back and rim
function slab(mb, pts, cy, t, face, rim, attr = 0) {
  const n = pts.length, P = (i, z) => [pts[i % n][0], cy + pts[i % n][1], z];
  for (let i = 0; i < n; i++) { mb.tri([0, cy, t], P(i, t), P(i + 1, t), face, attr, attr, attr); mb.tri([0, cy, -t], P(i + 1, -t), P(i, -t), face, attr, attr, attr); mb.quad(P(i, t), P(i, -t), P(i + 1, -t), P(i + 1, t), rim); }
}
Object.assign(KIT, {
  'item:coin': { label: 'Coin', group: 'Game', body: 'none', params: { size: f.num(0.5, 0.1, 5, 0.05, 'm'), color: f.color([1.0, 0.76, 0.22]) }, comps: { pickup: {}, spin: { speed: 140 } },
    make(p) { const r = p.size / 2, mb = new MB(), n = 20, cy = r + 0.35, pts = Array.from({ length: n }, (_, i) => [Math.cos(i / n * 6.2832) * r, Math.sin(i / n * 6.2832) * r]);
      slab(mb, pts, cy, r * 0.13, p.color, shade(p.color, 0.72)); slab(mb, pts.map((q) => [q[0] * 0.62, q[1] * 0.62]), cy, r * 0.17, shade(p.color, 1.25), shade(p.color, 0.9));
      return { mesh: mb.finish(), def: item('Coin', [p.size, p.size + 0.7, p.size]) }; } },
  'item:gem': { label: 'Gem', group: 'Game', body: 'none', params: { size: f.num(0.45, 0.1, 5, 0.05, 'm'), color: f.color([0.30, 0.85, 1.0]) }, comps: { pickup: { amount: 5 }, spin: { speed: 90 } },
    make(p) { const r = p.size / 2, h = p.size * 0.72, cy = h + 0.35, mb = new MB(), n = 6, hi = shade(p.color, 1.5), lo = shade(p.color, 0.8);
      for (let i = 0; i < n; i++) { const a0 = i / n * 6.2832, a1 = (i + 1) / n * 6.2832, A = [Math.cos(a0) * r, cy, Math.sin(a0) * r], B = [Math.cos(a1) * r, cy, Math.sin(a1) * r], c = i % 2 ? hi : p.color; mb.tri([0, cy + h, 0], B, A, c, GLOW, GLOW, GLOW); mb.tri([0, cy - h, 0], A, B, i % 2 ? p.color : lo, GLOW, GLOW, GLOW); }
      return { mesh: mb.finish(), def: item('Gem', [p.size, h * 2 + 0.35, p.size]) }; } },
  'item:heart': { label: 'Heart', group: 'Game', body: 'none', params: { size: f.num(0.5, 0.1, 5, 0.05, 'm'), color: f.color([0.95, 0.25, 0.32]) }, comps: { pickup: { give: 'health', amount: 1 }, spin: { speed: 70 } },
    make(p) { const r = p.size / 2, cy = r + 0.4, mb = new MB(), n = 28, pts = Array.from({ length: n }, (_, i) => { const t = i / n * 6.2832, x = 16 * Math.sin(t) ** 3, y = 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t); return [-x * r / 17, y * r / 17]; });
      slab(mb, pts, cy, r * 0.3, p.color, shade(p.color, 0.7));
      return { mesh: mb.finish(), def: item('Heart', [p.size, p.size + 0.8, p.size * 0.4]) }; } },
  'item:star': { label: 'Star', group: 'Game', body: 'none', params: { size: f.num(0.6, 0.1, 5, 0.05, 'm'), color: f.color([1.0, 0.86, 0.30]) }, comps: { pickup: { amount: 10 }, spin: { speed: 110 } },
    make(p) { const r = p.size / 2, cy = r + 0.4, mb = new MB(), pts = Array.from({ length: 10 }, (_, i) => { const a = -i / 10 * 6.2832 + Math.PI / 2, k = i % 2 ? r * 0.42 : r; return [Math.cos(a) * k, Math.sin(a) * k]; });
      slab(mb, pts, cy, r * 0.2, shade(p.color, 1.3), shade(p.color, 0.8), GLOW);
      return { mesh: mb.finish(), def: item('Star', [p.size, p.size + 0.8, p.size * 0.3]) }; } },
  'item:sling': { label: 'Sling', group: 'Game', body: 'fixed', params: { color: f.color([0.46, 0.30, 0.17]) }, comps: { player: {}, sling: {} },
    make(p) { const mb = new MB(), wood = p.color, dark = shade(wood, 0.7), band = [0.12, 0.10, 0.09];
      mb.box(0, 0.07, 0, 0.7, 0.14, 0.5, dark); mb.cyl(0, 0.14, 0, 0.075, 0.065, 0.78, 10, wood);
      for (const sx of [-1, 1]) { mb.cyl(sx * 0.17, 0.9, 0, 0.05, 0.04, 0.62, 8, wood); mb.box(sx * 0.085, 0.9, 0, 0.21, 0.09, 0.09, wood); mb.ball(sx * 0.17, 1.52, 0, 0.055, 0.055, 0.055, dark, 0, 4, 8); mb.box(sx * 0.1, 1.42, -0.2, 0.03, 0.05, 0.44, band); }      // (the bands and the pouch, drawn back: it throws towards its own +z)
      mb.box(0, 1.4, -0.42, 0.2, 0.12, 0.05, band);
      return { mesh: mb.finish(), def: item('Sling', [0.7, 1.55, 0.5], { type: 'box', half: [0.3, 0.74, 0.2], center: [0, 0.74, 0] }) }; } },
  'item:flag': { label: 'Finish flag', group: 'Game', body: 'fixed', params: { height: f.num(2.6, 0.8, 20, 0.1, 'm'), color: f.color([0.86, 0.20, 0.18]) }, comps: { trigger: { action: 'win', reach: 1.6 } },
    make(p) { const h = p.height, mb = new MB(), pole = [0.86, 0.84, 0.78]; mb.cyl(0, 0, 0, 0.16, 0.2, 0.1, 10, [0.34, 0.33, 0.32]); mb.cyl(0, 0.1, 0, 0.035, 0.03, h - 0.1, 8, pole); mb.ball(0, h + 0.03, 0, 0.06, 0.06, 0.06, [1.0, 0.76, 0.22], 0, 4, 8);
      const y1 = h - 0.08, y0 = h - 0.78, lo = shade(p.color, 0.8); mb.tri([0.03, y1, 0], [0.03, y0, 0], [1.0, (y0 + y1) / 2, 0], [p.color, lo, p.color], 0.5, 0.5, 2.2); mb.tri([0.03, y0, 0], [0.03, y1, 0], [1.0, (y0 + y1) / 2, 0], [lo, p.color, p.color], 0.5, 0.5, 2.2);
      return { mesh: mb.finish(), def: item('Finish flag', [0.4, h + 0.1, 0.4], { type: 'cylinder', axis: 'y', halfHeight: h / 2, radius: 0.06, center: [0, h / 2, 0] }) }; } },
  'item:gate': { label: 'Gate', group: 'Game', body: 'fixed', params: { width: f.num(4, 1, 60, 0.25, 'm'), height: f.num(3, 1, 30, 0.25, 'm'), color: f.color([0.95, 0.62, 0.16]) }, comps: { trigger: { action: 'checkpoint', reach: 2.4, once: false } },
    make(p) { const w = p.width, h = p.height, mb = new MB(), post = [0.30, 0.31, 0.33], t = 0.16;
      for (const sx of [-1, 1]) { mb.box(sx * w / 2, h / 2, 0, t, h, t, post); mb.box(sx * w / 2, 0.06, 0, 0.5, 0.12, 0.5, shade(post, 0.8)); }
      mb.box(0, h - 0.3, 0, w + t, 0.6, 0.07, p.color); for (let i = 0; i < 8; i++) if (i % 2 === 0) mb.box(-w / 2 + (i + 0.5) * w / 8, h - 0.3, 0.001, w / 8, 0.6, 0.075, shade(p.color, 0.55));
      return { mesh: mb.finish(), def: item('Gate', [w + 0.5, h, 0.5], { type: 'multi', parts: [-1, 1].map((sx) => ({ type: 'box', half: [t / 2, h / 2, t / 2], center: [sx * w / 2, h / 2, 0] })) }) }; } },
  'item:ring': { label: 'Ring', group: 'Game', body: 'none', params: { radius: f.num(3, 0.5, 40, 0.25, 'm'), color: f.color([1.0, 0.78, 0.25]) }, comps: { trigger: { action: 'score', amount: 1, reach: 3, once: true } },
    make(p) { const R = p.radius, r = Math.max(0.08, R * 0.07), mb = new MB(), n = 28, m = 8, cy = R + r, hi = shade(p.color, 1.3);
      const pt = (i, j) => { const a = i / n * 6.2832, b = j / m * 6.2832, k = R + Math.cos(b) * r; return [Math.cos(a) * k, cy + Math.sin(a) * k, Math.sin(b) * r]; };
      for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const c = (i >> 1) % 2 ? hi : p.color; mb.tri(pt(i, j), pt(i + 1, j), pt(i + 1, j + 1), c, GLOW, GLOW, GLOW); mb.tri(pt(i, j), pt(i + 1, j + 1), pt(i, j + 1), c, GLOW, GLOW, GLOW); }
      return { mesh: mb.finish(), def: item('Ring', [2 * (R + r), 2 * (R + r), 2 * r]) }; } },
  'item:spikes': { label: 'Spikes', group: 'Game', body: 'fixed', params: { size: { t: 'vec2', d: [2, 1], min: 0.4, max: 60, step: 0.2, unit: 'm' }, color: f.color([0.78, 0.20, 0.16]) }, comps: { hazard: { damage: 1 } },
    make(p) { const [w, d] = p.size, mb = new MB(), steel = [0.34, 0.35, 0.38], nx = Math.max(1, Math.round(w / 0.34)), nz = Math.max(1, Math.round(d / 0.34)); mb.box(0, 0.04, 0, w, 0.08, d, steel);
      for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) { const x = -w / 2 + (i + 0.5) * w / nx, z = -d / 2 + (j + 0.5) * d / nz; mb.cyl(x, 0.08, z, 0.1, 0.012, 0.3, 5, [0.62, 0.63, 0.66]); mb.cyl(x, 0.3, z, 0.035, 0.004, 0.09, 5, p.color); }
      return { mesh: mb.finish(), def: item('Spikes', [w, 0.4, d], { type: 'box', half: [w / 2, 0.12, d / 2], center: [0, 0.12, 0] }) }; } },
  'item:pad': { label: 'Platform', group: 'Game', body: 'fixed', params: { size: f.size3([3, 0.4, 3], 0.2, 200), color: f.color([0.55, 0.50, 0.42]), mat: f.mat('stone'), trim: f.color([0.95, 0.72, 0.20]) },
    make(p) { const [w, h, d] = p.size, mb = begin(p.mat); mb.ao = 0.1; mb.box(0, h / 2, 0, w, h, d, p.color, shade(p.color, 1.08)); const e = Math.min(0.14, w / 6, d / 6); mb.sw = 0;
      for (const [x, z, sx, sz] of [[0, d / 2 - e / 2, w, e], [0, -d / 2 + e / 2, w, e], [w / 2 - e / 2, 0, e, d - 2 * e], [-w / 2 + e / 2, 0, e, d - 2 * e]]) mb.box(x, h + 0.004, z, sx, 0.008, sz, p.trim);
      return { mesh: mb.finish(), def: phys('Platform', [w, h, d], w * h * d, p.mat, { type: 'box', half: [w / 2, h / 2, d / 2], center: [0, h / 2, 0] }) }; } },
});

// ------------------------------------------------------------------------------------------------ vehicles
// a small car: the body is what the physics holds up on four springs (play/car.js); the wheels drawn here are where they rest
const rotZ = (x, y, z) => { const m = M.ident(); m[0] = 0; m[1] = 1; m[4] = -1; m[5] = 0; m[12] = x; m[13] = y; m[14] = z; return m; };      // lays an upright cylinder along x
Object.assign(KIT, {
  'vehicle:car': { label: 'Car', group: 'Vehicles', body: 'dynamic', params: { color: f.color([0.80, 0.22, 0.16]), trim: f.color([0.93, 0.91, 0.86]) }, comps: { drive: {}, enter: {} },
    make(p) { const w = 1.8, d = 4.0, R = 0.34, mb = new MB(), dark = [0.10, 0.10, 0.11], glass = [0.16, 0.22, 0.28], lo = shade(p.color, 0.78); mb.ao = 0.1;
      const PAINT = -11, GLASS = -10, RUBBER = -8, METAL = -7;                                                                                            // what each part is made of (render/materials.js)
      mb.sw = PAINT; mb.box(0, 0.30 + 0.27, 0, w, 0.54, d, p.color, shade(p.color, 1.06)); mb.box(0, 0.30 + 0.06, 0, w + 0.06, 0.12, d + 0.1, lo);         // body and sill
      mb.sw = GLASS; mb.frustum(0, 0.84, -0.28, w * 0.94, d * 0.56, w * 0.76, d * 0.34, 0.50, glass, p.trim);                                              // cabin: glass sides, a roof in the trim colour
      mb.sw = RUBBER; mb.box(0, 0.50, d / 2 + 0.04, w * 0.96, 0.16, 0.10, dark); mb.box(0, 0.50, -d / 2 - 0.04, w * 0.96, 0.16, 0.10, dark); mb.sw = 0;    // bumpers
      for (const sx of [-1, 1]) { mb.box(sx * 0.6, 0.66, d / 2 + 0.012, 0.34, 0.14, 0.03, [1.6, 1.5, 1.1]); mb.sw = GLOW; mb.box(sx * 0.6, 0.66, d / 2 + 0.014, 0.30, 0.10, 0.03, [1.7, 1.6, 1.2]); mb.box(sx * 0.62, 0.68, -d / 2 - 0.014, 0.36, 0.10, 0.03, [1.5, 0.16, 0.12]); mb.sw = 0; }      // lamps
      mb.sw = PAINT; mb.box(0, 0.88, 0.02, w * 0.5, 0.02, d * 0.9, p.trim);                                                                                   // a stripe over the bonnet and boot
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) { mb.push(rotZ(sx * (w / 2 - 0.16) + 0.13, R, sz * d / 2 * 0.63)); mb.sw = RUBBER; mb.cyl(0, 0, 0, R, R, 0.26, 14, dark); mb.sw = METAL; mb.cyl(0, sx > 0 ? -0.012 : 0.262, 0, R * 0.55, R * 0.55, 0.01, 10, [0.72, 0.73, 0.76]); mb.pop(); }
      mb.sw = 0;
      return { mesh: mb.finish(), def: { label: 'Car', size: [w, 1.35, d], mass: 820, friction: 0.35, restitution: 0.05, spinDamping: 1.6, collider: { type: 'box', half: [w / 2, 0.27, d / 2], center: [0, 0.57, 0] } } }; } },
});

Object.assign(KIT, {
  // a light aeroplane, nose towards +z: about 7 m across the wings
  'vehicle:plane': { label: 'Aeroplane', group: 'Vehicles', body: 'dynamic', params: { color: f.color([0.90, 0.72, 0.16]), trim: f.color([0.16, 0.24, 0.42]) }, comps: { fly: {} },
    make(p) { const mb = new MB(), c = p.color, t = p.trim, lo = shade(c, 0.8), glass = [0.16, 0.22, 0.28], Y = 0.95; mb.ao = 0.08;
      mb.box(0, Y, 0.3, 0.92, 0.95, 3.2, c, shade(c, 1.06));                                                             // the body
      const nose = (z0, z1, w0, h0, w1, h1, col) => { const a = [[-w0 / 2, Y - h0 / 2], [w0 / 2, Y - h0 / 2], [w0 / 2, Y + h0 / 2], [-w0 / 2, Y + h0 / 2]], b = [[-w1 / 2, Y - h1 / 2], [w1 / 2, Y - h1 / 2], [w1 / 2, Y + h1 / 2], [-w1 / 2, Y + h1 / 2]];
        for (let i = 0; i < 4; i++) { const j = (i + 1) % 4, A = [a[i][0], a[i][1], z0], B = [a[j][0], a[j][1], z0], Cc = [b[j][0], b[j][1], z1], D = [b[i][0], b[i][1], z1]; if (z1 > z0) mb.quad(B, A, D, Cc, i % 2 ? col : shade(col, 0.9)); else mb.quad(A, B, Cc, D, i % 2 ? col : shade(col, 0.9)); }
        const e = [[b[0][0], b[0][1], z1], [b[1][0], b[1][1], z1], [b[2][0], b[2][1], z1], [b[3][0], b[3][1], z1]]; if (z1 > z0) mb.quad(e[0], e[1], e[2], e[3], shade(col, 0.8)); else mb.quad(e[1], e[0], e[3], e[2], shade(col, 0.8)); };
      nose(1.9, 2.75, 0.92, 0.95, 0.5, 0.5, t); nose(-1.3, -3.0, 0.92, 0.95, 0.22, 0.3, c);                              // cowling, and the tail tapering back
      mb.box(0, Y + 0.6, 0.35, 0.78, 0.36, 1.25, glass, shade(c, 1.04));                                                  // canopy
      mb.box(0, Y - 0.12, 0.55, 7.2, 0.13, 1.25, c, shade(c, 1.08)); for (const sx of [-1, 1]) mb.box(sx * 3.2, Y - 0.115, 0.55, 0.8, 0.14, 1.26, t);      // wings with coloured tips
      mb.box(0, Y + 0.1, -2.7, 2.5, 0.09, 0.7, c); mb.box(0, Y + 0.62, -2.72, 0.09, 1.0, 0.75, t);                         // tailplane and fin
      mb.box(0, Y, 2.8, 0.2, 0.2, 0.14, [0.2, 0.2, 0.22]); mb.box(0, Y, 2.88, 1.9, 0.16, 0.03, [0.13, 0.13, 0.14]); mb.box(0, Y, 2.88, 0.16, 1.9, 0.03, [0.13, 0.13, 0.14]);      // propeller
      for (const sx of [-1, 1]) { mb.box(sx * 0.7, 0.42, 0.75, 0.07, 0.55, 0.07, [0.3, 0.3, 0.32]); mb.push(rotZ(sx * 0.7 + 0.09, 0.2, 0.75)); mb.cyl(0, 0, 0, 0.2, 0.2, 0.18, 10, [0.1, 0.1, 0.11]); mb.pop(); }      // wheels
      return { mesh: mb.finish(), def: { label: 'Aeroplane', size: [7.2, 2.1, 6.0], mass: 600, friction: 0.4, restitution: 0.05, collider: { type: 'multi', parts: [{ type: 'box', half: [0.46, 0.55, 2.8], center: [0, Y, -0.1] }, { type: 'box', half: [3.6, 0.09, 0.62], center: [0, Y - 0.12, 0.55] }] } } }; } },
});

Object.assign(KIT, {
  // a small open boat, bow towards +z: planked, with thwarts, a mast and a rudder. Its sail is the Sails behaviour's own (land/rigging.js)
  'vehicle:boat': { label: 'Sailing dinghy', group: 'Vehicles', body: 'dynamic', seats: true, params: { color: f.color([0.55, 0.37, 0.22]), trim: f.color([0.86, 0.84, 0.78]) }, comps: { sail: {}, enter: {} },
    make(p) { const L = 4.2, B = 1.4, mb = new MB(), NS = 12, NP = 7, WOOD = -3, PAINT = -11;
      // the lines of the hull: at t from the stern (0) to the bow (1), how wide, how high the rim, how high the keel; s: 0 at the keel, 1 at the rim
      const wide = (t) => B / 2 * (t > 0.42 ? 1 - ((t - 0.42) / 0.58) ** 2.5 : 1 - 0.26 * ((0.42 - t) / 0.42) ** 2), rim = (t) => 0.54 + 0.20 * t ** 3 + 0.05 * (1 - t) ** 2, keel = (t) => (t > 0.72 ? 0.5 * ((t - 0.72) / 0.28) ** 2.6 : 0) + 0.05 * (1 - t) ** 3;
      const at = (t, s, k = 0) => { const a = s * Math.PI / 2, y0 = keel(t) + k, y1 = rim(t) - k * 0.2; return [Math.max(0, wide(t) - k * (1 - t * t)) * Math.sin(a) ** 0.72, y0 + (y1 - y0) * (1 - Math.cos(a) ** 0.9), (t - 0.5) * L + (k ? (t > 0.9 ? -k * 1.6 : t < 0.05 ? k : 0) : 0)]; };
      const skin = (k, col, turn) => { for (let i = 0; i < NS; i++) for (let j = 0; j < NP; j++) for (const sx of [1, -1]) { const t0 = i / NS, t1 = (i + 1) / NS, s0 = j / NP, s1 = (j + 1) / NP, q = [at(t0, s0, k), at(t1, s0, k), at(t1, s1, k), at(t0, s1, k)].map((v) => [v[0] * sx, v[1], v[2]]), c = col(j), out = (sx > 0) !== turn; if (out) mb.quad(q[3], q[2], q[1], q[0], c); else mb.quad(q[0], q[1], q[2], q[3], c); } };
      mb.sw = PAINT; skin(0, (j) => (j === NP - 1 ? p.trim : shade(p.color, j % 2 ? 0.92 : 1.04)), false); mb.sw = WOOD; skin(0.035, (j) => shade(p.color, j % 2 ? 0.80 : 0.88), true);
      for (let i = 0; i < NS; i++) for (const sx of [1, -1]) { const a = at(i / NS, 1), b = at((i + 1) / NS, 1), c = at((i + 1) / NS, 1, 0.035), d = at(i / NS, 1, 0.035), w = (v) => [v[0] * sx, v[1], v[2]]; if (sx > 0) mb.quad(w(a), w(d), w(c), w(b), shade(p.color, 1.12)); else mb.quad(w(a), w(b), w(c), w(d), shade(p.color, 1.12)); }      // the rim
      for (let j = 0; j < NP; j++) { const a = at(0, j / NP), b = at(0, (j + 1) / NP); mb.sw = PAINT; mb.quad([-a[0], a[1], a[2]], [-b[0], b[1], b[2]], [b[0], b[1], b[2]], [a[0], a[1], a[2]], j === NP - 1 ? p.trim : shade(p.color, 0.95)); mb.sw = WOOD; mb.quad([a[0], a[1], a[2] + 0.035], [b[0], b[1], b[2] + 0.035], [-b[0], b[1], b[2] + 0.035], [-a[0], a[1], a[2] + 0.035], shade(p.color, 0.82)); }      // the transom
      mb.box(0, 0.15, -0.15, 0.62, 0.025, 2.9, shade(p.color, 0.72)); for (const [z, w] of [[-1.45, 1.05], [-0.25, 1.26], [0.75, 1.16]]) mb.box(0, 0.40, z, w, 0.035, 0.26, shade(p.color, 1.05)); mb.box(0, 0.30, -0.25, 0.05, 0.36, 0.95, shade(p.color, 0.95));      // floorboards, thwarts, and the case of its centreboard
      mb.cyl(0, 0.12, 0.7, 0.045, 0.032, 2.2, 9, shade(p.color, 1.2)); mb.box(0, 0.34, -2.15, 0.035, 0.72, 0.24, shade(p.color, 0.9)); mb.limb([0, 0.72, -2.1], [0.04, 0.78, -1.25], 0.02, 0.014, shade(p.color, 1.2), 5, -3, -3); mb.sw = 0;      // mast, rudder, tiller
      const hull = []; for (const t of [0, 0.2, 0.42, 0.65, 0.85, 1]) for (const sx of [1, -1]) for (const s of [0, 0.45, 1]) { const v = at(t, s); hull.push(v[0] * sx, v[1], v[2]); }
      return { mesh: mb.finish(), def: { label: 'Sailing dinghy', seat: { at: [0.27, 0.545, -1.53], lean: 6, hands: { L: [0.06, 0.80, -1.22], R: [0.36, 0.88, -0.98] }, feet: [0.13, 0.2, -0.84], toes: 4, who: 'fisherman' }, size: [B, 2.35, L], mass: 190, friction: 0.35, restitution: 0.05, spinDamping: 0.4, collider: { type: 'hulls', hulls: [hull], volumes: [1.9] } } }; } },
});

// ------------------------------------------------------------------------------------------------ Kawabe's hamlet (hamlet/kinds.js)
Object.assign(KIT, HAMLET);
Object.assign(KIT, EFFECTS, FLOWS, WATERS, CREATURES);      // what gives something off, ponds, animals (parts/kinds.js, creatures/kinds.js)
Object.assign(KIT, ROAD); KIT['road:way'].params.mat = f.mat('asphalt');
// ------------------------------------------------------------------------------------------------ a place with horses in it (animal/yard.js)
Object.assign(KIT, YARD);
// ------------------------------------------------------------------------------------------------ cloth and soft balls (soft/kinds.js)
Object.assign(KIT, SOFT);
Object.assign(KIT, MATHS);      // shapes written as maths (field/kit.js)
Object.assign(KIT, RACING); KIT['race:course'].params.mat = f.mat('asphalt'); KIT['race:gravel'].params.mat = f.mat('gravel');      // circuits, what stands beside them, and the cars of the garage (race/kit.js)
Object.assign(KIT, SLOPES, AIRS, DEEPS);      // kickers, rails, a finish, loose snow (slope/kit.js)
Object.assign(KIT, BREAKS);      // lines in the sea along which waves break (surf/kinds.js)
// ------------------------------------------------------------------------------------------------ buildings by rules, and their parts (build/kinds.js)
Object.assign(KIT, BUILDINGS);

export const GROUPS = ['Shapes', 'Built', 'Houses', 'Lying about', 'Building parts', 'Hamlet', 'Markings', 'Trees', 'Plants', 'Effects', 'Animals', 'Game', 'Vehicles', 'Village', 'Home'];
// what a kind covers on the ground, [width, depth] in metres, if it is something grass should keep off
export const footOf = (kind, p) => KIT[kind]?.foot?.(p) || null;
// where flat built things lie, as rectangles turned about y: [cx, cz, halfW, halfD, cos, sin, isSlab]. list: the document's entities
export function footprints(list) {
  const out = [], RAD = Math.PI / 180;
  // (a fixed box that lies on the ground and is wide enough to stand on is a floor like any other: a deck, a mat. Nothing grows through it)
  const floor = (e) => (e.kind === 'shape:box' && e.body === 'fixed' && e.pos[1] < 0.3 && !e.rot[0] && !e.rot[2] && e.p?.size && Math.min(e.p.size[0], e.p.size[2]) * (e.scale || 1) >= 1.8 ? [e.p.size[0] * (e.scale || 1), e.p.size[2] * (e.scale || 1)] : null);
  for (const e of list) { if (e.hidden) continue; if (KIT[e.kind]?.rects) { const c = Math.cos(e.rot[1] * RAD), s = Math.sin(e.rot[1] * RAD), k = e.scale || 1; for (const r of KIT[e.kind].rects(e.p)) out.push([e.pos[0] + (c * r[0] + s * r[1]) * k, e.pos[2] + (c * r[1] - s * r[0]) * k, r[2] * k, r[3] * k, r[4] * c - r[5] * s, r[5] * c + r[4] * s, false]); continue; } const ft = footOf(e.kind, e.p) || floor(e); if (ft) out.push([e.pos[0], e.pos[2], ft[0] / 2, ft[1] / 2, Math.cos(e.rot[1] * RAD), Math.sin(e.rot[1] * RAD), e.kind === 'build:slab']); }
  return out;
}
// how far (x, z) is outside the nearest rectangle; negative inside
export const outside = (rects, x, z, slabsOnly) => { let best = 1e9; for (const r of rects) { if (slabsOnly && !r[6]) continue; const dx = x - r[0], dz = z - r[1], lx = dx * r[4] - dz * r[5], lz = dx * r[5] + dz * r[4]; best = Math.min(best, Math.max(Math.abs(lx) - r[2], Math.abs(lz) - r[3])); } return best; };
// What a thing that spreads over the ground (a belt of trees) is told when it is made: the ground's height in its own frame, and
// where to keep off (built things, water). The scene and the screenless sim both make it this way, so both get the same trees.
export function spreadCtx(e, rects, T) {
  const yaw = e.rot[1] * Math.PI / 180, cy = Math.cos(yaw), sy = Math.sin(yaw), wx = (x, z) => e.pos[0] + cy * x + sy * z, wz = (x, z) => e.pos[2] - sy * x + cy * z, h = (x, z) => (T ? T.heightAt(x, z) : 0);
  return { keep: (x, z, m = 0) => outside(rects, wx(x, z), wz(x, z)) > m && (!T || T.water == null || h(wx(x, z), wz(x, z)) > T.water + 0.3), heightAt: (x, z) => h(wx(x, z), wz(x, z)) - e.pos[1], level: (x, z) => (T?.normalAt && !T.flat ? T.normalAt(wx(x, z), wz(x, z), 1.5)[1] : 1), water: T && T.water != null ? T.water - e.pos[1] : null, standAt: T ? (x, z) => drawnAt(T, wx(x, z), wz(x, z)) - e.pos[1] : undefined };
}
// a kind's params with every default filled in
export function defaults(kind) { const k = KIT[kind]; if (!k) return {}; const o = {}; for (const [name, fld] of Object.entries(k.params)) o[name] = Array.isArray(fld.d) ? fld.d.slice() : fld.d; return o; }
// make a value fit its field: the right type, inside its limits. Returns [value, changed]
export function fit(fld, v) {
  const num = (x, d) => { const n = Number(x); return Number.isFinite(n) ? Math.min(fld.max ?? Infinity, Math.max(fld.min ?? -Infinity, n)) : d; };
  switch (fld.t) {
    case 'num': { const n = num(v, fld.d); return [n, n !== v]; }
    case 'int': { const n = Math.round(num(v, fld.d)); return [n, n !== v]; }
    case 'bool': return [!!v, v !== !!v];
    case 'pick': return fld.options.includes(v) ? [v, false] : [fld.d, true];
    case 'text': { const s = String(v ?? fld.d ?? '').slice(0, fld.max || 400); return [s, s !== v]; }
    case 'color': { const ok = Array.isArray(v) && v.length >= 3, c = [0, 1, 2].map(i => ok && Number.isFinite(+v[i]) ? Math.min(1.5, Math.max(0, +v[i])) : fld.d[i]); return [c, !ok || c.some((x, i) => x !== v[i]) || v.length !== 3]; }
    case 'line': { const per = fld.per || 2, c = Array.isArray(v) ? v.filter((q) => Array.isArray(q) && q.length >= per && q.slice(0, per).every((n) => Number.isFinite(+n))).slice(0, fld.max || 40).map((q) => q.slice(0, per).map((n, i) => Math.round(Math.min(i < 2 ? 400 : 200, Math.max(i < 2 ? -400 : 0, +n)) * 100) / 100)) : [], w = c.length >= (fld.least || 2) ? c : fld.d.map((q) => [...q]); return [w, JSON.stringify(w) !== JSON.stringify(v)]; }      // places on the ground, one after another, in the thing's own frame: [x, z], or with `per` more numbers to each
    case 'vec2': case 'vec3': { const n = fld.t === 'vec2' ? 2 : 3, ok = Array.isArray(v) && v.length === n, c = Array.from({ length: n }, (_, i) => num(ok ? v[i] : NaN, fld.d[i])); return [c, !ok || c.some((x, i) => x !== v[i])]; }
  }
  return [v, false];
}

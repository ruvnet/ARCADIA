// What floats. A loose thing in the water is held up by the water it pushes aside (Archimedes), carried along by how the water moves,
// and slowed by it: a crate rides the waves, a barrel rolls, a pallet lies half under, a stone goes to the bottom. Nobody has to say
// how anything floats: it follows from the thing's own size, shape and weight. It draws nothing and runs with no screen.
//
//   const F = createFloat(P, { waves, terrain });          // waves: engine/land/waves.js; still water is a sea without waves
//   F.add(body, def, { scale, ballast, moored, hull });     // def: size and collider, as the physics was told them
//   F.step(dt, t);                                          // before each step of the physics; t: the water's time
//
// Each thing is taken as a handful of blocks. A block that is under water pushes up by the weight of the water it displaces, along the
// slope of the wave it lies in (on the face of a wave everything is drawn downhill, the water too), and is pulled towards the speed of
// the water round it. The sums act on the body as one push and one turn.
//   ballast  0..1: how low the thing's weight sits: at 1 at the bottom of it. A buoy stands because of it.
//   moored   metres of chain to where the thing stood when it was added; 0: none      holds 0..1: how much of it keeps water out
//   hull     { length, beam, draught }: a boat (boat.js, which sees to how it is driven and slowed). It lies draught metres deep whatever it weighs, on a waterline of that length and beam.
import { clamp } from '../math.js';
import { createWaves, hasWaves } from '../land/waves.js';
import { landWater, levelAt } from '../lands/afloat.js';
import { surf, hasBreaks, breaksFor } from '../surf/bring.js';

const WATER = 1000, G = 9.81;
const rot = (q, x, y, z, o) => { const ix = q.w * x + q.y * z - q.z * y, iy = q.w * y + q.z * x - q.x * z, iz = q.w * z + q.x * y - q.y * x, iw = -q.x * x - q.y * y - q.z * z; o[0] = ix * q.w - iw * q.x - iy * q.z + iz * q.y; o[1] = iy * q.w - iw * q.y - iz * q.x + ix * q.z; o[2] = iz * q.w - iw * q.z - ix * q.y + iy * q.x; return o; };

// A thing as blocks: [{ x, y, z (its middle, from the middle of the thing's base), v (cubic metres), h (how tall), r (how wide, about) }]
export function blocksOf(def, scale = 1) {
  const out = [], size = def.size || [1, 1, 1], add = (cx, cy, cz, w, h, d, vol) => {      // a box of that size, cut into blocks no longer than about half of its longest side; vol: how much of it is solid
    const big = Math.max(w, h, d), nx = clamp(Math.round(w / big * 2 + 0.3), 1, 2) + (w > 2.2 * Math.max(h, 0.2) && w > 0.9 ? 1 : 0), nz = clamp(Math.round(d / big * 2 + 0.3), 1, 2) + (d > 2.2 * Math.max(h, 0.2) && d > 0.9 ? 1 : 0), ny = h / big > 0.4 ? 2 : 1, n = nx * ny * nz;
    for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) for (let k = 0; k < nz; k++) out.push({ x: cx + ((i + 0.5) / nx - 0.5) * w, y: cy + ((j + 0.5) / ny - 0.5) * h, z: cz + ((k + 0.5) / nz - 0.5) * d, v: vol / n, h: h / ny, r: Math.sqrt(w * d / nx / nz) / 2 }); };
  const one = (c, share = 1) => {
    if (c.type === 'multi') { for (const p of c.parts) one(p, share); return; }
    const g = c.center || [0, c.half ? c.half[1] : size[1] / 2, 0];
    if (c.type === 'ball') out.push({ x: g[0], y: g[1], z: g[2], v: 4.18879 * c.radius ** 3, h: 2 * c.radius, r: c.radius, ball: true });
    else if (c.type === 'cylinder') { const k = Math.sqrt(Math.PI) * c.radius, l = 2 * c.halfHeight, v = Math.PI * c.radius ** 2 * l; add(g[0], g[1], g[2], c.axis === 'x' ? l : k, c.axis === 'x' || c.axis === 'z' ? k : l, c.axis === 'z' ? l : k, v); }
    else if (c.type === 'box') add(g[0], g[1], g[2], 2 * c.half[0], 2 * c.half[1], 2 * c.half[2], 8 * c.half[0] * c.half[1] * c.half[2]);
    else (c.hulls || []).forEach((h, i) => { const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (let q = 0; q < h.length; q += 3) for (let a = 0; a < 3; a++) { lo[a] = Math.min(lo[a], h[q + a]); hi[a] = Math.max(hi[a], h[q + a]); } add((lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2, hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2], c.volumes?.[i] ?? 0); });
  };
  one(def.collider || { type: 'box', half: size.map((v) => v / 2) });
  // (a model of many small hulls is as many blocks: those that lie together are put into one, so that a rack costs no more than a crate)
  if (out.length > 16) { const box = [size[0] / 3, size[1] / 2, size[2] / 3], m = new Map(); for (const b of out) { const k = [Math.floor(b.x / box[0] + 1.5), Math.floor(b.y / box[1]), Math.floor(b.z / box[2] + 1.5)].join(), e = m.get(k); if (!e) m.set(k, { ...b, x: b.x * b.v, y: b.y * b.v, z: b.z * b.v }); else { e.x += b.x * b.v; e.y += b.y * b.v; e.z += b.z * b.v; e.v += b.v; e.h = Math.max(e.h, b.h); e.r = Math.max(e.r, b.r); } } out.length = 0; for (const e of m.values()) if (e.v > 0) out.push({ ...e, x: e.x / e.v, y: e.y / e.v, z: e.z / e.v, h: Math.min(box[1], Math.max(e.h, box[1] * 0.6)) }); }
  if (scale !== 1) for (const b of out) { b.x *= scale; b.y *= scale; b.z *= scale; b.h *= scale; b.r *= scale; b.v *= scale ** 3; }
  return out;
}
// a boat's hull as blocks: five along, three across, narrow at the bow, less so at the stern, the middle ones deepest
function hullBlocks({ length: L, beam: B, draught: D }, mass) {
  const out = []; let area = 0; for (let k = 0; k < 5; k++) for (let i = -1; i <= 1; i++) { const u = (k - 2) / 2, wide = u > 0 ? 1 - 0.72 * u * u * u : 1 - 0.3 * u * u, a = wide * (i ? 0.85 : 1.3); out.push({ x: i * B * 0.36 * wide, y: Math.abs(i) * D * 0.22 + (u > 0.6 ? D * 0.2 : 0), z: u * L * 0.4, a, r: B / 5 }); area += a * (1 - (Math.abs(i) * 0.22 + (u > 0.6 ? 0.2 : 0))); }
  for (const b of out) { b.lift = mass * G / area * b.a / D; b.v = b.lift * D / G / WATER; b.h = 0; }      // (lift: newtons for each metre it is under)
  return out;
}

export function createFloat(P, o = {}) {
  const W = o.waves, F = { list: [], waves: W, time: 0 }, s = {}, r = [0, 0, 0], up = [0, 0, 0], rest = W.level;
  F.add = (body, def, k = {}) => { const mass = body.mass() || k.mass || 0, blocks = k.hull ? hullBlocks(k.hull, mass) : blocksOf(def, k.scale || 1).map((b) => ({ ...b, v: b.v * (k.holds ?? 1) })), size = (def.size || [1, 1, 1]).map((v) => v * (k.scale || 1)), t = body.translation();
    const T = { body, blocks, mass, tall: size[1], big: Math.hypot(...size), volume: blocks.reduce((a, b) => a + b.v, 0), ballast: clamp(k.ballast || 0, 0, 1), moored: k.moored || 0, anchor: [t.x, t.z], hull: k.hull || null, under: 0, wet: false, owner: k.owner || null };
    T.floats = k.hull ? true : mass < T.volume * WATER; F.list.push(T); return T; };
  F.remove = (body) => { const i = F.list.findIndex((T) => T.body === body); if (i >= 0) F.list.splice(i, 1); };
  // how high the water stands at a place now
  F.heightAt = (x, z) => W.heightAt(x, z, F.time);
  // What moves in the water makes waves of its own (land/wakes.js), where there is somebody to see them: a hull presses on it as it goes, a thing that bobs pushes it aside, and one that has just fallen in makes a dent
  const wakened = (T, p, v, dt) => {
    const R = F.wakes, going = Math.hypot(v.x, v.z); if (T.hull) { if (T.under > 0.05 && going > 0.4) { const q = T.body.rotation(), yaw = Math.atan2(2 * (q.x * q.z + q.w * q.y), 1 - 2 * (q.x * q.x + q.y * q.y)), go = clamp((going - 0.4) / 2, 0, 1), { length: L, beam: B, draught: D } = T.hull; R.press(p.x, p.z, yaw, L, B, D * 1.25 * go, dt); if (o.stir && going > 1.5) o.stir(p.x - Math.sin(yaw) * L * 0.5, p.z - Math.cos(yaw) * L * 0.5, B * 0.55, clamp((going - 1.5) / 4, 0, 1) * 0.5); } return; }
    const r = Math.min(Math.hypot(T.big) * 0.35, 1.6), down = clamp(-(v.y - s.v[1]), -2.5, 2.5); if (!T.was && down > 1.2) { R.drop(p.x, p.z, r, Math.min(0.5, 0.09 * down * Math.sqrt(T.big))); o.stir?.(p.x, p.z, r * 1.2, 0.5); } else if (Math.abs(down) > 0.12 && Math.abs(R.at(p.x, p.z)) < 0.22 * Math.min(1, T.tall)) R.drop(p.x, p.z, r, clamp(down, -1, 1) * dt * 0.3);      // (not where its own waves stand high already: they would lift it, it would press them down again, and in a rough sea the two would drive each other up and up)
    T.was = true;
  };
  F.step = (dt, t) => {
    F.time = t; const top = W.local ? 1e9 : rest + W.crest * 1.4 + 0.1;
    for (const T of F.list) {
      const b = T.body; if (!b.isEnabled() || !b.isDynamic()) continue; const p = b.translation(); if (p.y - T.big > top) { T.wet = false; T.under = 0; continue; }
      if (T.moored <= 0 && b.isSleeping() && (W.local || p.y + T.big < rest - 1)) continue;      // (what has gone to the bottom may sleep there)
      // (what lies on land that no wave reaches need not ask the water for anything: looked up once for each place it comes to)
      if (W.depthAt && !T.hull && (T.seen ||= [1e9, 0, false], Math.abs(p.x - T.seen[0]) + Math.abs(p.z - T.seen[1]) > 0.5)) T.seen = [p.x, p.z, W.depthAt(p.x, p.z) < -(W.crest * 1.4 + 0.25) - (T.big > 3 ? T.big * 0.5 : 0)]; if (T.seen?.[2]) { T.wet = false; T.under = 0; continue; }
      const q = b.rotation(), v = b.linvel(), w = b.angvel(), c = b.worldCom(), m = T.mass; let fx = 0, fy = 0, fz = 0, tx = 0, ty = 0, tz = 0, under = 0, all = 0;
      // the water is asked once for a small thing, and once for each block of one that is long against the waves
      const each = T.big > W.length * 0.08 && !W.still; if (!each) W.at(p.x, p.z, t, s, undefined, T.near ||= []); if (!each && F.wakes && !T.hull) s.y += F.wakes.at(p.x, p.z);
      rot(q, 0, 1, 0, up); const flat = Math.abs(up[1]);
      for (const k of T.blocks) {
        rot(q, k.x, k.y, k.z, r); const x = p.x + r[0], y = p.y + r[1], z = p.z + r[2], rx = x - c.x, ry = y - c.y, rz = z - c.z; if (each) W.at(x, z, t, s, undefined, k.near ||= []); if (F.wakes && !T.hull && each) s.y += F.wakes.at(x, z);
        const n = s.n, sea = each ? s.y : s.y - (n[0] * r[0] + n[2] * r[2]) / n[1], tall = k.ball ? k.h : k.h * flat + 2 * k.r * (1 - flat); all += k.v;
        let share, lift, deep = sea - y;
        if (T.hull) { const d = clamp(deep, 0, T.hull.draught * 2.4); share = Math.min(1, d / T.hull.draught); lift = k.lift * d; }
        else { share = clamp(deep / Math.max(tall, 1e-4) + 0.5, 0, 1); if (k.ball) share = share * share * (3 - 2 * share); lift = WATER * G * k.v * share; }
        if (share <= 0) continue; under += k.v * share;
        // up, along the slope of the water
        const die = Math.exp(-Math.max(0, deep) * 6.28 / Math.max(1, W.length)), lx = n[0] / n[1] * lift * die, lz = n[2] / n[1] * lift * die;
        // the water's own speed there, and how fast this block goes against it. Bobbing at the surface makes waves of its own and dies away; deep down only the water it has to push aside holds it. (What the water can do to it in one step is never more than to bring it to the water's speed.)
        const ux = v.x + w.y * rz - w.z * ry - s.v[0] * die, uy = v.y + w.z * rx - w.x * rz - s.v[1] * die, uz = v.z + w.x * ry - w.y * rx - s.v[2] * die, sp = Math.hypot(ux, uy, uz), part = T.hull ? m / T.blocks.length : Math.max(m * k.v / T.volume, WATER * k.v * 0.5);
        const quick = sp / Math.max(0.15, k.r * 4), drag = T.hull ? [0.05, 3.2] : [0.9 + 1.1 * quick, 0.7 + 4.8 * Math.exp(-3 * Math.max(0, deep)) + 1.1 * quick], jx = part * (1 - Math.exp(-drag[0] * share * dt)) / dt, jy = part * (1 - Math.exp(-drag[1] * share * dt)) / dt;
        const ax = lx - ux * jx, ay = lift - uy * jy, az = lz - uz * jx; fx += ax; fy += ay; fz += az; tx += ry * az - rz * ay; ty += rz * ax - rx * az; tz += rx * ay - ry * ax;
      }
      T.wet = under > 0; T.under = all > 0 ? under / all : 0; if (!T.wet) { T.was = false; continue; } if (F.wakes) wakened(T, p, v, dt);
      if (s.white > 0.12 && s.wave) { const F = s.wave.b, spin = w.x * F.Fz - w.z * F.Fx, much = m * T.big * T.big * 0.3 * s.white * (T.hull ? 0.3 : 1) * (5 - spin); tx += F.Fz * much; tz -= F.Fx * much; }      // (the white water of a wave that has broken rolls it over and over, the way it goes: ../surf)
      if (T.ballast > 0) { const d = -T.ballast * T.tall * 0.5, gx = up[0] * d, gz = up[2] * d; tx += gz * m * G; tz += -gx * m * G; }      // (its weight hangs lower than its middle: that turns it upright)
      if (T.moored > 0) { const ax = T.anchor[0] - p.x, az = T.anchor[1] - p.z, d = Math.hypot(ax, az), slack = T.moored * 0.5; if (d > slack) { const k = Math.min(4, (d - slack) / Math.max(0.3, T.moored * 0.5)) * m * 2.2; fx += ax / d * k - v.x * m * 0.5; fz += az / d * k - v.z * m * 0.5; } }
      b.applyImpulse({ x: fx * dt, y: fy * dt, z: fz * dt }, true); b.applyTorqueImpulse({ x: tx * dt, y: ty * dt, z: tz * dt }, true);
    }
  };
  return F;
}

// Is this thing carried by the water where it stands (T: the terrain, with its water)? Loose, or a boat, over water, and at about its height. Such a thing goes by the water, not by
// the bed under it. And clear(e, T): is it over water and off the bed, whatever it is (a race's gate, a rock that breaks the surface)?
const wet = (e, T) => { const h = T.heightAt(e.pos[0], e.pos[2]), y = levelAt(T, e.pos[0], e.pos[2], h); return y != null && h < y - 0.3; };
export const carried = (e, T) => (e.body === 'dynamic' || !!e.c?.sail) && wet(e, T) && Math.abs(e.pos[1] - levelAt(T, e.pos[0], e.pos[2])) < 2.5;
export const clear = (e, T) => carried(e, T) || (wet(e, T) && e.pos[1] > T.heightAt(e.pos[0], e.pos[2]) + 0.5);
// Does this world's water hold things up? (with waves, or where it says so)      And the water itself, as the world's settings have it, for a world played with no screen
export const floats = (doc) => doc.settings?.world?.source === 'landscape' || !!doc.settings?.ground?.water && !!(doc.settings.water?.float || hasWaves(doc.settings.water) || hasBreaks(doc));
export const waterOf = (doc, terrain, still = false) => { if (terrain.land === 'landscape') return landWater(terrain); const depthAt = (x, z) => terrain.water - terrain.heightAt(x, z), W = createWaves({ ...doc.settings.water, ...(still ? { height: 0, swell: 0 } : {}) }, { level: terrain.water, depthAt, current: still ? null : terrain.current }), list = still ? null : breaksFor(doc); return list?.length ? surf.is.withBreaks(W, surf.is.createBreaks(list, { level: terrain.water, depthAt })) : W; };      // (waves that break: ../surf. Whoever plays such a world sees to it that what works them out has been fetched)

// Water as the animals in it know it: where it ends, how deep it is, where its surface lies. A pond that was put in the world has a rim
// drawn as one round line (how far out it lies in each direction from the middle); a lake or a river is wherever the land dips below the water.
//
//   const H = pondHome({ x, z, yaw, size: [4, 3], shape: 'bean', seed, level, depth });      const H = landHome(terrain, { x, z, range: 12, need: 0.5 });
//   H.room(x, z)      metres to the nearest edge: above nothing inside, below it outside        H.away(x, z, out)  the way in from that edge (a unit)
//   H.level           the height of the surface        H.bed(x, z)      the height of the bottom       H.pick(rnd)  somewhere inside
//   rimAt(o, angle)   how far out the rim is that way (metres), for whoever builds the pond
import { rng, clamp } from '../math.js';

export const POND_SHAPES = ['round', 'bean', 'wild', 'square'];
export function rimOf(o) {
  const a = Math.max(0.2, (o.size?.[0] ?? 4) / 2), b = Math.max(0.2, (o.size?.[1] ?? 3) / 2), R = rng(((o.seed | 0) + 5) * 2654435761 >>> 0), shape = POND_SHAPES.includes(o.shape) ? o.shape : 'round', n = shape === 'square' ? 7 : 2;
  const waves = shape === 'wild' ? [2, 3, 4, 5].map((k) => [k, (0.13 / Math.sqrt(k)) * (0.5 + R()), R() * 6.2832]) : [];
  return (th) => { const c = Math.sin(th), s = Math.cos(th); let r = Math.pow(Math.pow(Math.abs(c / a), n) + Math.pow(Math.abs(s / b), n), -1 / n);      // (angle 0 faces +z, as everything does)
    if (shape === 'bean') { const d = th; r *= 1 - 0.3 * Math.exp(-((Math.atan2(Math.sin(d), Math.cos(d)) / 0.62) ** 2)) + 0.04 * Math.cos(2 * d); } for (const [k, m, p] of waves) r *= 1 + m * Math.cos(k * th + p); return r; };
}
// the bed: a steep side, then a nearly level floor, a little deeper in the middle. k: how far out, 0 the middle to 1 the rim
export const bedAt = (k, depth) => { const t = clamp((1 - k) / 0.24, 0, 1); return -depth * (0.16 + 0.72 * t * t * (3 - 2 * t) + 0.12 * (1 - k * k)); };

export function pondHome(o) {
  const rim = rimOf(o), yaw = o.yaw || 0, cy = Math.cos(yaw), sy = Math.sin(yaw), ox = o.x || 0, oz = o.z || 0, M = 256, r = new Float32Array(M + 1), k = new Float32Array(M + 1), TAU = Math.PI * 2;
  for (let i = 0; i <= M; i++) { const a = i / M * TAU, h = 0.01; r[i] = rim(a); const d = (rim(a + h) - rim(a - h)) / (2 * h); k[i] = 1 / Math.sqrt(1 + (d / r[i]) ** 2); }      // (k: a rim that runs slantwise is nearer than it is straight out)
  const H = { kind: 'pond', level: o.level ?? 0, depth: o.depth ?? 0.6, x: ox, z: oz, reach: Math.max(...r), rim };
  let D = 0, R = 1, q = 1; const polar = (x, z) => { const dx = x - ox, dz = z - oz, lx = cy * dx - sy * dz, lz = sy * dx + cy * dz; D = Math.sqrt(lx * lx + lz * lz); let a = Math.atan2(lx, lz) / TAU; if (a < 0) a += 1; a *= M; const i = Math.min(M - 1, a | 0), u = a - i; R = r[i] + (r[i + 1] - r[i]) * u; q = k[i] + (k[i + 1] - k[i]) * u; };
  H.room = (x, z) => { polar(x, z); return (R - D) * (D > 0.4 * R ? q : 1 - (1 - q) * D / (0.4 * R)); };
  H.out = (x, z) => { polar(x, z); return D / R; };
  H.bed = (x, z) => H.level + bedAt(Math.min(1, H.out(x, z)), H.depth);
  return finish(H);
}
// The water that lies in the land (terrain.js), as far as `range` from where the animals were put, and only where it is deep enough for them
export function landHome(T, o) {
  const need = o.need ?? 0.35, range = o.range ?? 12, level = T.water ?? 0, H = { kind: 'land', level, depth: 2, x: o.x, z: o.z, reach: range };
  H.bed = (x, z) => T.heightAt(x, z);
  H.room = (x, z) => { const e = 0.35, d = level - T.heightAt(x, z) - need, gx = (T.heightAt(x + e, z) - T.heightAt(x - e, z)) / (2 * e), gz = (T.heightAt(x, z + e) - T.heightAt(x, z - e)) / (2 * e); return Math.min(d / Math.max(0.12, Math.hypot(gx, gz)), range - Math.hypot(x - o.x, z - o.z), 6); };
  return finish(H);
}
function finish(H) {
  H.away = (x, z, out = [0, 0]) => { const e = 0.06, gx = H.room(x + e, z) - H.room(x - e, z), gz = H.room(x, z + e) - H.room(x, z - e), l = Math.hypot(gx, gz); if (l < 1e-6) { const dx = H.x - x, dz = H.z - z, m = Math.hypot(dx, dz) || 1; out[0] = dx / m; out[1] = dz / m; } else { out[0] = gx / l; out[1] = gz / l; } return out; };
  H.pick = (rnd, margin = 0.3) => { let best = [H.x, H.z], far = -1e9; for (let i = 0; i < 60; i++) { const a = rnd() * 6.2832, d = Math.sqrt(rnd()) * H.reach, x = H.x + Math.sin(a) * d, z = H.z + Math.cos(a) * d, m = H.room(x, z); if (m > margin) return [x, z]; if (m > far) { far = m; best = [x, z]; } } return best; };
  return H;
}

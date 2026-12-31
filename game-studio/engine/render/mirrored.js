// The arithmetic of water as a mirror (ADR-027). Still water at a height shows whatever stands above it as an eye would see it that
// lies as far below the surface as the camera is above, looking up. This says where that eye is, how it is turned and what it
// takes in. Plain numbers in typed arrays (matrices as three.js keeps them, a column after a column); nothing here knows of three.js
// or of a screen, so all of it is tested in Node (tests/mirror.test.mjs).
//
//   eyeBelow(cam, level, o, out) -> out
//     cam    { world: the camera's place and turn (16), fov: degrees, upright, aspect, near, far }
//     level  how high the water lies at rest
//     o      { sink: how far under that the picture still begins (so that no gap opens between a thing and its image where a wave
//              lowers the water), wide: how much more it takes in than the camera does, to each side (waves look past the edges),
//              zero: whether depth runs from 0 (WebGPU) or from -1 (WebGL) }
//     out    { ok, world (16), view (16: its inverse), proj (16), vp (16: proj * view), inv (16: back from the picture to the world) }
//            ok is false where there is nothing to mirror: the camera is at the water or under it, or looks away from it
//
// The eye is the camera's own image in the water, but for its right hand: it is turned as a camera can be turned (a mirror's image
// cannot), so its picture is the mirror's with left and right changed over. Whoever looks things up in the picture asks vp where
// a place in the world lies in it, and need not know.
//
// Its picture begins at the water, not in front of the eye: the first of the six planes is laid on the surface, the way Eric Lengyel
// showed ("Oblique View Frustum Depth Projection and Clipping", 2005). What lies under the water is then never drawn into it.
import { invert } from './sight.js';

export const blank = () => ({ ok: false, world: new Float64Array(16), view: new Float64Array(16), proj: new Float64Array(16), vp: new Float64Array(16), inv: new Float64Array(16) });

// a times b (as three.js has it: what b does comes first)
export function times(a, b, out) {
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) out[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
  return out;
}
// where a place in the world lies for a matrix: [x, y, z] after the division, and w
export function carried(m, x, y, z, out = [0, 0, 0, 0]) {
  const w = m[3] * x + m[7] * y + m[11] * z + m[15]; out[0] = (m[0] * x + m[4] * y + m[8] * z + m[12]) / w; out[1] = (m[1] * x + m[5] * y + m[9] * z + m[13]) / w; out[2] = (m[2] * x + m[6] * y + m[10] * z + m[14]) / w; out[3] = w; return out;
}

export function eyeBelow(cam, level, o = {}, out = blank()) {
  const e = cam.world, sink = o.sink ?? 0.03, wide = o.wide ?? 1, zero = o.zero !== false, W = out.world, V = out.view, P = out.proj;
  out.ok = false; if (!(e[13] > level + 0.02)) return out;
  // up and back, each mirrored in the water; its right hand is whatever makes a camera of those two
  const ux = e[4], uy = -e[5], uz = e[6], bx = e[8], by = -e[9], bz = e[10], rx = uy * bz - uz * by, ry = uz * bx - ux * bz, rz = ux * by - uy * bx, px = e[12], py = 2 * level - e[13], pz = e[14];
  W[0] = rx; W[1] = ry; W[2] = rz; W[3] = 0; W[4] = ux; W[5] = uy; W[6] = uz; W[7] = 0; W[8] = bx; W[9] = by; W[10] = bz; W[11] = 0; W[12] = px; W[13] = py; W[14] = pz; W[15] = 1;
  V[0] = rx; V[4] = ry; V[8] = rz; V[12] = -(rx * px + ry * py + rz * pz); V[1] = ux; V[5] = uy; V[9] = uz; V[13] = -(ux * px + uy * py + uz * pz); V[2] = bx; V[6] = by; V[10] = bz; V[14] = -(bx * px + by * py + bz * pz); V[3] = V[7] = V[11] = 0; V[15] = 1;
  // what it takes in: the camera's own view, a little wider
  const t = Math.tan((cam.fov * Math.PI) / 360) * wide, n = cam.near, f = cam.far; P.fill(0); P[0] = 1 / (t * cam.aspect); P[5] = 1 / t; P[11] = -1; P[10] = zero ? -f / (f - n) : -(f + n) / (f - n); P[14] = zero ? (-f * n) / (f - n) : (-2 * f * n) / (f - n);
  // the water's plane as that eye has it (above is positive), and the far corner of its view on that side
  const cx = ry, cy = uy, cz = by, cw = py - (level - sink), qx = Math.sign(cx) / P[0], qy = Math.sign(cy) / P[5], qw = (1 + P[10]) / P[14], d = cx * qx + cy * qy - cz + cw * qw;
  if (!(d > 1e-9)) return out;      // (the eye looks away from the water: nothing of it is in the picture)
  const a = (zero ? 1 : 2) / d; P[2] = a * cx; P[6] = a * cy; P[10] = a * cz + (zero ? 0 : 1); P[14] = a * cw;
  times(P, V, out.vp); invert(out.vp, out.inv); out.ok = true; return out;
}

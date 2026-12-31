// What somebody who came as a file can have in their hand: a pilgrim's staff. Kawabe's own wayfarer was modelled with theirs; anybody else is given this one,
// turned and bent from a few outlines, built once and tied to the bone of the right hand.
//
//   const m = staffMesh(plain)           (plain: with fewer sides and rings, for a phone that has much else to draw) as model/build.js gives a mesh: { position, normal, color, surface, shape, index }, for an adult of 1.75 m, standing on
//                                        y = 0; the great ring faces the way its bearer does
//   const l = lanternMesh()              a paper lantern on a short stick, for the left hand after dark: the hand is at the origin, the lantern hangs LIT away from it
//   const p = gripOf(rig)                { bone, at: [x, y, z], k }     where it goes: how far its foot is from that bone's joint while the arm hangs, and how large it is
import { BONE } from './rig.js';
import { toLinear } from '../render/geometry.js';

export const HELD = 0.97;      // how high above its foot it is gripped, in metres
const WOOD = ['#5a3d2b', 0.62, 0], CLOTH = ['#2b3950', 0.92, 0], IRON = ['#77756f', 0.42, 0.9], BRASS = ['#c39a47', 0.30, 0.95];
const made = [null, null];
export function staffMesh(plain = false) {
  const few = plain ? 1 : 0, less = (n) => (few ? Math.ceil(n * 0.55) : n); if (made[few]) return made[few]; const P = [], N = [], C = [], S = [], I = []; let v = 0;
  const paint = ([hex, rough, metal], n) => { const c = [1, 3, 5].map((k) => toLinear(parseInt(hex.slice(k, k + 2), 16) / 255)); for (let i = 0; i < n; i++) { C.push(...c); S.push(rough, metal, 0, 0); } };
  // an outline [radius, height] turned about the upright axis; each stretch has its own normals, so that an edge stays an edge
  const turned = (line, all, stuff) => { const sides = less(all); for (let k = 0; k + 1 < line.length; k++) { const [r0, y0] = line[k], [r1, y1] = line[k + 1], l = Math.hypot(r1 - r0, y1 - y0) || 1, nr = (y1 - y0) / l, ny = (r0 - r1) / l; for (let i = 0; i <= sides; i++) { const a = i / sides * Math.PI * 2, c = Math.cos(a), s = Math.sin(a); P.push(r0 * c, y0, r0 * s, r1 * c, y1, r1 * s); N.push(nr * c, ny, nr * s, nr * c, ny, nr * s); if (i < sides) { const q = v + i * 2; I.push(q, q + 1, q + 2, q + 1, q + 3, q + 2); } } paint(stuff, (sides + 1) * 2); v += (sides + 1) * 2; } };
  // a ring of thickness t: about [x, y, z], turned about the upright axis by `yaw`, hanging `tip` out of the straight
  const ring = (R, t, [x, y, z], yaw, tip, about, across, stuff) => { const round = less(about), sides = less(across), cy = Math.cos(yaw), sy = Math.sin(yaw), ct = Math.cos(tip), st = Math.sin(tip), at = (a, b, c) => { const p = b * ct - c * st, q = b * st + c * ct; return [a * cy + q * sy, p, q * cy - a * sy]; }; for (let i = 0; i <= round; i++) { const a = i / round * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a); for (let j = 0; j <= sides; j++) { const b = j / sides * Math.PI * 2, nx = ca * Math.cos(b), nh = sa * Math.cos(b), nz = Math.sin(b), p = at((R + t * Math.cos(b)) * ca, (R + t * Math.cos(b)) * sa, t * nz), n = at(nx, nh, nz); P.push(x + p[0], y + p[1], z + p[2]); N.push(...n); if (i < round && j < sides) { const q = v + i * (sides + 1) + j; I.push(q, q + sides + 1, q + 1, q + 1, q + sides + 1, q + sides + 2); } } } paint(stuff, (round + 1) * (sides + 1)); v += (round + 1) * (sides + 1); };
  turned([[0.004, 0], [0.012, 0.004], [0.0205, 0.07], [0.0205, 0.082], [0.0168, 0.088]], 12, IRON); turned([[0.0168, 0.08], [0.0172, 0.5], [0.0163, 1.1], [0.0155, 1.62]], 12, WOOD); turned([[0.0168, HELD - 0.11], [0.0198, HELD - 0.107], [0.0202, HELD + 0.107], [0.0168, HELD + 0.11]], 12, CLOTH);
  turned([[0.0155, 1.60], [0.024, 1.606], [0.027, 1.614], [0.0205, 1.628], [0.0195, 1.662], [0.0285, 1.676], [0.0285, 1.684], [0.015, 1.70], [0.009, 1.712]], 14, BRASS); turned([[0.008, 1.705], [0.0075, 1.745], [0.0165, 1.765], [0.0175, 1.782], [0.0075, 1.81], [0.002, 1.826]], 12, BRASS); turned([[0.0125, 1.876], [0.0145, 1.884], [0.0045, 1.916], [0.0005, 1.932]], 10, BRASS);
  ring(0.083, 0.0068, [0, 1.792, 0], 0, 0, 36, 8, BRASS); for (const s of [-1, 1]) for (const k of few ? [1] : [0, 1, 2]) ring(0.030, 0.0033, [s * (0.0775 - k * 0.011), 1.733 - k * 0.0095, (k - 1) * 0.009], Math.PI / 2 - s * 0.5 + k * 0.55, 0.12 * (k - 1), 18, 6, BRASS);
  return made[few] = { position: Float32Array.from(P), normal: Float32Array.from(N), color: Float32Array.from(C), surface: Float32Array.from(S), shape: new Float32Array(v), index: Uint32Array.from(I) };
}
export const LIT = [0, -0.17, 0.33];      // the middle of the lantern, from the hand
let lamp = null;
export function lanternMesh() {
  if (lamp) return lamp; const P = [], N = [], C = [], S = [], I = []; let v = 0;
  const put = (p, n, [hex, rough, metal, glow = 0], k = 1) => { P.push(...p); N.push(...n); C.push(...[1, 3, 5].map((i) => toLinear(parseInt(hex.slice(i, i + 2), 16) / 255) * k)); S.push(rough, metal, glow, 0); return v++; };
  // an outline [radius, height] turned about the upright axis through [x, z]; ribs: paper is a little darker over each hoop
  const turned = (line, [x, z], sides, stuff, ribs = 0) => { for (let k = 0; k + 1 < line.length; k++) { const [r0, y0] = line[k], [r1, y1] = line[k + 1], l = Math.hypot(r1 - r0, y1 - y0) || 1, nr = (y1 - y0) / l, ny = (r0 - r1) / l; for (let i = 0; i <= sides; i++) { const a = i / sides * Math.PI * 2, c = Math.cos(a), s = Math.sin(a); put([x + r0 * c, y0, z + r0 * s], [nr * c, ny, nr * s], stuff, ribs && k % 2 === 0 ? 0.62 : 1); put([x + r1 * c, y1, z + r1 * s], [nr * c, ny, nr * s], stuff, ribs && k % 2 ? 0.62 : 1); if (i) { const q = v - 4; I.push(q, q + 1, q + 2, q + 1, q + 3, q + 2); } } } };
  // a rod from a to b
  const rod = (a, b, r, sides, stuff) => { const d = b.map((q, i) => q - a[i]), l = Math.hypot(...d), u = d.map((q) => q / l), h = Math.abs(u[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], s = [h[1] * u[2] - h[2] * u[1], h[2] * u[0] - h[0] * u[2], h[0] * u[1] - h[1] * u[0]], m = Math.hypot(...s), e = s.map((q) => q / m), f = [u[1] * e[2] - u[2] * e[1], u[2] * e[0] - u[0] * e[2], u[0] * e[1] - u[1] * e[0]]; for (let i = 0; i <= sides; i++) { const t = i / sides * Math.PI * 2, n = e.map((q, k) => q * Math.cos(t) + f[k] * Math.sin(t)); put(a.map((q, k) => q + n[k] * r), n, stuff); put(b.map((q, k) => q + n[k] * r), n, stuff); if (i) { const q = v - 4; I.push(q, q + 2, q + 1, q + 1, q + 2, q + 3); } } };
  const [, y, z] = LIT, PAPER = ['#ffa94a', 0.8, 0, 0.42], DARK = ['#2a211c', 0.55, 0], n = 12, H = 0.105, R = (t) => 0.052 + 0.040 * Math.sqrt(Math.max(0, 1 - (2 * t - 1) ** 2 * 0.92));
  rod([0, -0.012, -0.09], [0, 0.03, z + 0.01], 0.0085, 8, ['#5a3d2b', 0.6, 0]); rod([0, 0.03, z], [0, y + H + 0.02, z], 0.002, 5, DARK);
  turned(Array.from({ length: n + 1 }, (_, i) => [R(i / n), y - H + 2 * H * i / n]), [0, z], 20, PAPER, 1);
  for (const s of [-1, 1]) turned(s < 0 ? [[0.0005, y - H - 0.02], [0.058, y - H - 0.018], [0.058, y - H + 0.004]] : [[0.058, y + H - 0.004], [0.058, y + H + 0.018], [0.0005, y + H + 0.02]], [0, z], 18, DARK);
  return lamp = { position: Float32Array.from(P), normal: Float32Array.from(N), color: Float32Array.from(C), surface: Float32Array.from(S), shape: new Float32Array(v), index: Uint32Array.from(I) };
}
export function gripOf(rig) {
  const J = rig.joints, hand = J.handR, f = J.fingersR, t = J.thumbR, k = (rig.height || 1.75) / 1.75, palm = f ? [(hand[0] + f[0]) / 2, hand[1] * 0.42 + f[1] * 0.58, (hand[2] + f[2]) / 2] : [hand[0], hand[1] - 0.07 * k, hand[2]];
  const ahead = t && f ? Math.max(0.022, Math.min(0.045, (t[2] - palm[2]) * 0.9)) : 0.03; return { bone: BONE.handR, at: [palm[0] - hand[0], palm[1] - hand[1] - HELD * k, palm[2] - hand[2] + ahead * k], k };
}

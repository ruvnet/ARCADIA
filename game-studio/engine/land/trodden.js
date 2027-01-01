// Is a trodden or mown way near? For what is strewn over a land and keeps off the paths (a wood: grow/kinds.js, "ways"). A way is where the grass has been brought down (grass/groom.js).
//   troddenOf(e, groom) -> { trodden(x, z, m) }: is one within m metres of (x, z), a point as the thing e counts it; or {} where nothing has been done to the grass
import { readGroom } from '../grass/groom.js';

export function troddenOf(e, groom) {
  if (!groom) return {}; const G = readGroom(groom), o = {}, yaw = ((e.rot && e.rot[1]) || 0) * Math.PI / 180, c = Math.cos(yaw), s = Math.sin(yaw), low = (a, b) => { G.at(a, b, 1, o); return o.tall < 0.22; };
  return { trodden: (x, z, m) => { const X = e.pos[0] + x * c + z * s, Z = e.pos[2] + z * c - x * s; if (low(X, Z)) return true; for (let r = 1; r <= m + 0.01; r += Math.max(0.5, m / 3)) for (let q = 0; q < 8; q++) if (low(X + Math.sin(q * 0.7854) * r, Z + Math.cos(q * 0.7854) * r)) return true; return false; } };
}

// A snowboard, built: a long flat plate with both ends turned up, steel along its edges, two bindings across it. Nose towards +z, deck up, the middle of its base at the origin. The paint is ours.
//   snowboardMesh({ color, stripe, length, width }) -> what mesh.js MB.finish() gives
import { MB } from '../mesh.js';
export const SNOW = { length: 1.56, width: 0.27, thick: 0.022 };
const EDGE = [0.55, 0.57, 0.60], BASE = [0.05, 0.05, 0.06], STRAP = [0.05, 0.05, 0.055];
export function snowboardMesh(p = {}) {
  const L = p.length || SNOW.length, W = p.width || SNOW.width, T = SNOW.thick, A = p.color || [0.10, 0.36, 0.46], B = p.stripe || [0.95, 0.70, 0.22], mb = new MB(), N = 26, M = 6;
  const half = (u) => { const a = Math.abs(u); return W / 2 * (a > 0.80 ? Math.sqrt(Math.max(0, 1 - ((a - 0.80) / 0.20) ** 2)) * 1.03 : 1.03 - 0.10 * (1 - (a / 0.80) ** 2)); }, up = (u) => { const a = Math.max(0, Math.abs(u) - 0.74) / 0.26; return 0.105 * a * a; };
  const P = (i, j, top) => { const u = -1 + 2 * i / N, v = -1 + 2 * j / M; return [half(u) * v, up(u) + (top ? T * (1 - 0.35 * Math.abs(v) ** 4) : 0), u * L / 2]; };
  const paint = (i, j) => { const u = -1 + 2 * (i + 0.5) / N, v = -1 + 2 * (j + 0.5) / M, ray = Math.abs(Math.sin((u * 5 + v * 0.9) * 1.7)); return u > 0.42 && u < 0.50 || u > 0.55 && u < 0.58 ? [0.93, 0.92, 0.88] : u > 0.1 - v * 0.25 ? B : ray > 0.93 ? B.map((c, k) => c * 0.5 + A[k] * 0.5) : A; };
  mb.sw = -11; for (let i = 0; i < N; i++) for (let j = 0; j < M; j++) mb.quad(P(i, j, 1), P(i + 1, j, 1), P(i + 1, j + 1, 1), P(i, j + 1, 1), paint(i, j)); mb.sw = -8; for (let i = 0; i < N; i++) for (let j = 0; j < M; j++) mb.quad(P(i, j + 1, 0), P(i + 1, j + 1, 0), P(i + 1, j, 0), P(i, j, 0), BASE);
  for (let i = 0; i < N; i++) { mb.quad(P(i, 0, 0), P(i + 1, 0, 0), P(i + 1, 0, 1), P(i, 0, 1), EDGE); mb.quad(P(i, M, 1), P(i + 1, M, 1), P(i + 1, M, 0), P(i, M, 0), EDGE); }
  // the bindings: a plate, a high back behind the heel, two straps over the boot
  for (const z of [-0.25, 0.25]) { mb.box(0, T + 0.014, z, 0.25, 0.028, 0.13, STRAP); mb.box(-0.135, T + 0.10, z, 0.022, 0.19, 0.12, STRAP); }
  mb.sw = 0; return mb.finish();
}

// Every window and lantern that is painted as glowing, found by itself: a surface whose number says "paper that glows at dusk" or "lit from within" (materials.js) gives light too, as one of the many
// (pools.js). What a thing's glowing surfaces are is looked up once for each shape: they are gathered into patches, and a patch shines from a little before where it faces.
//
//   glowsOf(node) -> [{ at: [x, y, z] in the thing's own space, color: [r, g, b] linear, area, dusk }, ...]      the largest first, FEW at most
import { THREE } from './lib.js';
const known = new WeakMap(), FEW = 4, CELL = 1.7;
function ofShape(g) {
  let out = known.get(g); if (out) return out; out = []; known.set(g, out);
  const P = g.attributes.position, A = g.attributes.aux, C = g.attributes.color, I = g.index; if (!P || !A || A.itemSize !== 1) return out;
  let any = false; for (let i = 0; i < A.count && !any; i++) if (A.getX(i) < -0.2) any = true; if (!any) return out;
  const n = I ? I.count : P.count, a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), m = new Map();
  for (let i = 0; i < n; i += 3) {
    const x = I ? I.getX(i) : i, y = I ? I.getX(i + 1) : i + 1, z = I ? I.getX(i + 2) : i + 2; if (!(A.getX(x) < -0.2 && A.getX(y) < -0.2)) continue;
    a.fromBufferAttribute(P, x); b.fromBufferAttribute(P, y); c.fromBufferAttribute(P, z); const mx = (a.x + b.x + c.x) / 3, my = (a.y + b.y + c.y) / 3, mz = (a.z + b.z + c.z) / 3; b.sub(a); c.sub(a); b.cross(c); const area = b.length() / 2; if (!(area > 1e-6)) continue;
    const key = `${Math.round(mx / CELL)},${Math.round(my / CELL)},${Math.round(mz / CELL)}`; let q = m.get(key); if (!q) m.set(key, q = { at: [0, 0, 0], n: [0, 0, 0], color: [0, 0, 0], area: 0, dusk: A.getX(x) > -1.1 });
    q.at[0] += mx * area; q.at[1] += my * area; q.at[2] += mz * area; q.n[0] += b.x / 2; q.n[1] += b.y / 2; q.n[2] += b.z / 2; q.area += area; q.color[0] += (C ? C.getX(x) : 1) * area; q.color[1] += (C ? C.getY(x) : 0.7) * area; q.color[2] += (C ? C.getZ(x) : 0.4) * area;
  }
  for (const q of m.values()) { const l = Math.hypot(...q.n), k = q.area; if (k < 0.012) continue; const face = l > k * 0.35 ? 0.45 / l : 0, top = Math.max(q.color[0], q.color[1], q.color[2], 1e-6); out.push({ at: q.at.map((v, i) => v / k + q.n[i] * face), color: q.color.map((v, i) => Math.min(1, v / top) * 0.4 + [1, 0.52, 0.20][i] * 0.6), area: k, dusk: q.dusk }); }
  out.sort((p, q) => q.area - p.area); return out;
}
const M = new THREE.Matrix4(), W = new THREE.Matrix4(), V = new THREE.Vector3();
export function glowsOf(node) {
  const out = []; if (!node) return out; node.updateWorldMatrix(true, true); W.copy(node.matrixWorld).invert();
  node.traverse((o) => { if (!o.isMesh || o.isInstancedMesh || !o.geometry) return; const L = ofShape(o.geometry); if (!L.length) return; M.multiplyMatrices(W, o.matrixWorld); for (const q of L.slice(0, FEW)) { V.set(q.at[0], q.at[1], q.at[2]).applyMatrix4(M); out.push({ ...q, at: [V.x, V.y, V.z] }); } });
  return out.sort((p, q) => q.area - p.area).slice(0, FEW);
}

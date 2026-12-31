// The reins: two straps from the bit to whoever holds them, or lying over the neck when nobody does. They are drawn where they hang from
// moment to moment: a sagging line, held off the neck, with a little thickness.
//   const R = createReins(E, parent);   R.lay([bitL, bitR], [endL, endR], out ([x, y, z], the animal's own left), sag);   R.show(bool);   R.dispose()
import { THREE } from '../render/lib.js';
const N = 12, W = 0.0105, T = 0.004;

export function createReins(E, parent) {
  const verts = 2 * (N + 1) * 4, P = new Float32Array(verts * 3), Q = new Float32Array(verts * 3), C = new Float32Array(verts * 3), A = new Float32Array(verts), I = []; for (let i = 0; i < verts; i++) { C[i * 3] = 0.030; C[i * 3 + 1] = 0.016; C[i * 3 + 2] = 0.011; A[i] = -8; }
  for (let s = 0; s < 2; s++) for (let i = 0; i < N; i++) for (let k = 0; k < 4; k++) { const a = (s * (N + 1) + i) * 4 + k, b = (s * (N + 1) + i) * 4 + (k + 1) % 4; I.push(a, b, a + 4, b, b + 4, a + 4); }
  const g = new THREE.BufferGeometry(), pa = new THREE.BufferAttribute(P, 3).setUsage(THREE.DynamicDrawUsage), na = new THREE.BufferAttribute(Q, 3).setUsage(THREE.DynamicDrawUsage); g.setAttribute('position', pa); g.setAttribute('normal', na); g.setAttribute('color', new THREE.BufferAttribute(C, 3)); g.setAttribute('aux', new THREE.BufferAttribute(A, 1)); g.setIndex(I); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e5);
  const m = new THREE.Mesh(g, E.three.mats.kit); m.name = 'reins'; m.frustumCulled = false; m.castShadow = true; m.receiveShadow = true; parent.add(m); const at = (a, b, t, bow, out, sag, s, o) => { const q = 4 * t * (1 - t); for (let k = 0; k < 3; k++) o[k] = a[k] + (b[k] - a[k]) * t + out[k] * bow * q * s; o[1] -= sag * q; return o; };
  const p0 = [0, 0, 0], p1 = [0, 0, 0];
  return {
    mesh: m, show(on) { m.visible = on; },
    lay(bits, ends, out, sag = 0.1, bow = 0.09) {
      for (let s = 0; s < 2; s++) { const sd = s ? -1 : 1; for (let i = 0; i <= N; i++) {
        const t = i / N; at(bits[s], ends[s], t, bow, out, sag, sd, p0); at(bits[s], ends[s], Math.min(1, t + 0.02), bow, out, sag, sd, p1); if (i === N) { at(bits[s], ends[s], t - 0.02, bow, out, sag, sd, p1); for (let k = 0; k < 3; k++) p1[k] = 2 * p0[k] - p1[k]; } let dx = p1[0] - p0[0], dy = p1[1] - p0[1], dz = p1[2] - p0[2]; const l = Math.hypot(dx, dy, dz) || 1; dx /= l; dy /= l; dz /= l;
        const nx = out[0] * sd, ny = out[1] * sd, nz = out[2] * sd, d = nx * dx + ny * dy + nz * dz; let ox = nx - dx * d, oy = ny - dy * d, oz = nz - dz * d; const ol = Math.hypot(ox, oy, oz) || 1; ox /= ol; oy /= ol; oz /= ol; const ux = dy * oz - dz * oy, uy = dz * ox - dx * oz, uz = dx * oy - dy * ox;
        for (let k = 0; k < 4; k++) { const a = k === 0 || k === 3 ? -1 : 1, b = k < 2 ? -1 : 1, j = ((s * (N + 1) + i) * 4 + k) * 3; P[j] = p0[0] + ux * W * a + ox * T * b; P[j + 1] = p0[1] + uy * W * a + oy * T * b; P[j + 2] = p0[2] + uz * W * a + oz * T * b; const w = Math.hypot(a * 0.5, b) || 1; Q[j] = (ux * a * 0.5 + ox * b) / w; Q[j + 1] = (uy * a * 0.5 + oy * b) / w; Q[j + 2] = (uz * a * 0.5 + oz * b) / w; } } }
      pa.needsUpdate = na.needsUpdate = true;
    },
    dispose() { parent.remove(m); g.dispose(); },
  };
}

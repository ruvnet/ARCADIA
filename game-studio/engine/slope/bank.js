// An avalanche's body, as it is seen: billows of snow that roll up out of its foot, swell, turn over and sink behind, one after another along the whole front. They are solid, lit by the sun and shaded in
// their folds, and ragged at the rim; the specks (powder.js) boil off them. Where each of them is comes from the front (avalanche.js) and the time alone: nothing is kept.
//   const B = createBank(E, A)      B.step()      once a picture      B.dispose()
import { THREE, TSL } from '../render/lib.js';
import { clamp, rng } from '../math.js';
const { attribute, vec3, mix, smoothstep, abs, dot, fract, sin, normalWorld, normalView, positionViewDirection, positionWorld, screenCoordinate, If, Discard, Fn, normalize, cameraViewMatrix, vec4 } = TSL;
const TALL = 1, TAU = Math.PI * 2;

// a ball of cauliflower: lumps on lumps. Its own colour is how deep in a fold a point lies
function billow(detail, seed) {
  const g = new THREE.IcosahedronGeometry(1, detail), R = rng(seed), C = Array.from({ length: 230 }, (_, i) => { const u = R() * 2 - 1, a = R() * TAU, h = Math.sqrt(1 - u * u); return [h * Math.cos(a), u, h * Math.sin(a), i < 12 ? 0.60 + 0.2 * R() : i < 56 ? 0.30 + 0.14 * R() : 0.13 + 0.09 * R(), i < 12 ? 1 : i < 56 ? 0.8 : 0.9]; });
  const far = (x, y, z) => { const m = [0, 0, 0]; C.forEach(([a, b, c, w, q], i) => { const d = Math.hypot(x - a, y - b, z - c) / w, k = i < 12 ? 0 : i < 56 ? 1 : 2; if (d < 1) m[k] = Math.max(m[k], Math.sqrt(1 - d * d) * w * q); }); return 0.66 + 0.42 * m[0] + 0.50 * m[1] + 0.42 * m[2]; };
  const P = g.attributes.position, n = P.count, N = new Float32Array(n * 3), F = new Float32Array(n), a = new THREE.Vector3(), t = new THREE.Vector3(), b = new THREE.Vector3(), at = (v) => { const r = far(v.x, v.y, v.z); return v.clone().multiplyScalar(r); };
  for (let i = 0; i < n; i++) { a.fromBufferAttribute(P, i).normalize(); t.set(Math.abs(a.y) < 0.9 ? 0 : 1, Math.abs(a.y) < 0.9 ? 1 : 0, 0).cross(a).normalize(); b.crossVectors(a, t); const e = 0.03, r = far(a.x, a.y, a.z), p = at(a), q1 = at(a.clone().addScaledVector(t, e).normalize()).sub(p), q2 = at(a.clone().addScaledVector(b, e).normalize()).sub(p), m = q1.cross(q2).normalize(); if (m.dot(a) < 0) m.negate(); m.multiplyScalar(0.42).addScaledVector(a, 0.58).normalize(); N.set([m.x, m.y, m.z], i * 3); F[i] = clamp((r - 0.80) / 0.30, 0, 1); P.setXYZ(i, p.x, p.y, p.z); }
  g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setAttribute('fold', new THREE.BufferAttribute(F, 1)); g.deleteAttribute('uv'); return g;
}
let shared = null; const material = () => {
  if (shared) return shared; const m = new THREE.MeshStandardNodeMaterial(); m.name = 'avalanche'; m.roughness = 1; m.metalness = 0; const fold = attribute('fold', 'float');
  m.colorNode = Fn(() => {
    const face = abs(dot(normalView, positionViewDirection)), grain = fract(sin(dot(screenCoordinate.xy.floor(), vec3(12.9898, 78.233, 0).xy)).mul(43758.5453)); If(face.lessThan(grain.mul(0.52)), () => { Discard(); });      // (the rim comes apart: no edge of a ball is seen)
    return mix(vec3(0.46, 0.55, 0.73), vec3(0.96, 0.975, 1), smoothstep(0, 0.7, fold).mul(0.75).add(normalWorld.y.mul(0.25)).add(sin(positionWorld.y.mul(2.1)).mul(0.02)));
  })(); m.normalNode = normalize(normalView.add(cameraViewMatrix.mul(vec4(0, 1, 0, 0)).xyz.mul(0.85))); return shared = m;
};
export function createBank(E, A) {
  const low = E.LOW || E.tier === 'low' || E.tier === 'minimal' || E.SOFT, each = low ? 9 : 13, n = A.lobes.length * each, g = billow(low ? 7 : 11, 7), mesh = new THREE.InstancedMesh(g, material(), n), R = rng(23), W = Array.from({ length: n }, (_, i) => ({ l: A.lobes[Math.floor(i / each)], u: (i % each) / each + R() * 0.12, s: (R() - 0.5) * 15, big: 0.75 + 0.5 * R(), q: new THREE.Quaternion().setFromEuler(new THREE.Euler(R() * 6, R() * 6, R() * 6)), v: 0.36 + 0.14 * R() }));
  mesh.name = 'avalanche'; mesh.frustumCulled = false; mesh.castShadow = !low; mesh.receiveShadow = !low; mesh.userData.keep = mesh.userData.whole = true; E.three.scene.add(mesh); const M = new THREE.Matrix4(), p = new THREE.Vector3(), k = new THREE.Vector3(), q = new THREE.Quaternion(), ax = new THREE.Vector3(Math.cos(A.yaw), 0, -Math.sin(A.yaw)), fx = Math.sin(A.yaw), fz = Math.cos(A.yaw);
  const eye = new THREE.Vector3(), way = new THREE.Vector3();
  const B = { mesh, step(height) {
    // (it is behind whoever runs before it nearly all the time, and then not drawn)
    { const cam = E.three.camera, c = A.lobes[A.lobes.length >> 1]; eye.setFromMatrixPosition(cam.matrixWorld); cam.getWorldDirection(way); mesh.visible = (c.x - fx * 12 - eye.x) * way.x + (c.y - eye.y) * way.y + (c.z - fz * 12 - eye.z) * way.z > -45; if (!mesh.visible) return; }
    W.forEach((w, i) => { const l = w.l, u = (w.u + A.t * w.v) % 1, grown = Math.min(1, A.t / 2.2), up = Math.sin(Math.PI * Math.min(1, u * 1.02) ** 0.85), much = l.big * grown, r = (1.1 + 5.6 * up) * w.big * (0.35 + 0.75 * much) * TALL, back = -3 + 25 * u, x = l.x - fx * back + fz * w.s, z = l.z - fz * back - fx * w.s;
      p.set(x, height(x, z) + (0.2 * r + 8.5 * up * much) * TALL - (u > 0.86 ? (u - 0.86) * 22 : 0), z); q.setFromAxisAngle(ax, A.t * 1.5 + w.u * 9).multiply(w.q); k.setScalar(Math.max(0.001, r)); mesh.setMatrixAt(i, M.compose(p, q, k)); }); mesh.instanceMatrix.needsUpdate = true; },
  dispose() { mesh.removeFromParent(); mesh.dispose(); g.dispose(); } };
  return B;
}

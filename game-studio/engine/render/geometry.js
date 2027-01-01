// Meshes as three.js wants them, from the forms the engine already makes:
//   fromMB(data)        a mesh built in code (mesh.js: flat triangles, 10 numbers a vertex: position, normal, colour, one attribute)
//   fromPack(V, I)      a modelled asset (assets.js: 8 numbers a vertex: position, normal, uv; indexed)
//   skinnedFromMB(data, rig)   one of Kawabe's people, bound to the skeleton (figure/rig.js)
// Colours built in code were chosen by eye on a screen; the renderer works in linear light, so they are converted here, once.
import { THREE } from './lib.js';
import { VERT } from '../mesh.js';
import { kawabeSkin, KAWABE } from '../figure/rig.js';

const LIN = new Float32Array(4096); for (let i = 0; i < 4096; i++) { const c = i / 1023.75; LIN[i] = c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); }      // 0..4, in steps fine enough for the eye
export const toLinear = (c) => (c <= 0 ? 0 : c >= 4 ? Math.pow(c, 2.2) : LIN[Math.min(4095, Math.round(c * 1023.75))]);

// Triangles built in code carry the normal their maker wanted, in whatever order the corners came. The renderer draws only the
// side a triangle is wound towards and lights by its normal, so the two must agree: the order of the corners (a list of vertex
// numbers) in which every triangle is wound the way its normals point.
export function windByNormal(d, n) {
  const order = new Uint32Array(n);
  for (let t = 0; t < n; t += 3) {
    const a = t * VERT, b = a + VERT, c = b + VERT, ux = d[b] - d[a], uy = d[b + 1] - d[a + 1], uz = d[b + 2] - d[a + 2], vx = d[c] - d[a], vy = d[c + 1] - d[a + 1], vz = d[c + 2] - d[a + 2];
    const gx = uy * vz - uz * vy, gy = uz * vx - ux * vz, gz = ux * vy - uy * vx, flip = gx * (d[a + 3] + d[b + 3] + d[c + 3]) + gy * (d[a + 4] + d[b + 4] + d[c + 4]) + gz * (d[a + 5] + d[b + 5] + d[c + 5]) < 0;
    order[t] = t; order[t + 1] = flip ? t + 2 : t + 1; order[t + 2] = flip ? t + 1 : t + 2;
  }
  return order;
}

export function fromMB(data, o = {}) {
  const d = data.data, n = data.count, order = windByNormal(d, n), pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = new Float32Array(n * 3), aux = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const k = order[i] * VERT;
    pos[i * 3] = d[k]; pos[i * 3 + 1] = d[k + 1]; pos[i * 3 + 2] = d[k + 2]; nor[i * 3] = d[k + 3]; nor[i * 3 + 1] = d[k + 4]; nor[i * 3 + 2] = d[k + 5];
    col[i * 3] = toLinear(d[k + 6]); col[i * 3 + 1] = toLinear(d[k + 7]); col[i * 3 + 2] = toLinear(d[k + 8]); aux[i] = d[k + 9];
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setAttribute('aux', new THREE.BufferAttribute(aux, 1));
  if (o.bounds !== false) { g.computeBoundingSphere(); g.computeBoundingBox(); }
  return g;
}

export function fromPack(V, I) {
  const n = V.length / 8, pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), uv = new Float32Array(n * 2);
  for (let i = 0, k = 0; i < n; i++, k += 8) { pos[i * 3] = V[k]; pos[i * 3 + 1] = V[k + 1]; pos[i * 3 + 2] = V[k + 2]; nor[i * 3] = V[k + 3]; nor[i * 3 + 1] = V[k + 4]; nor[i * 3 + 2] = V[k + 5]; uv[i * 2] = V[k + 6]; uv[i * 2 + 1] = V[k + 7]; }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(new THREE.BufferAttribute(I, 1));
  g.computeBoundingSphere(); g.computeBoundingBox();
  return g;
}

// A model made in the studio (model/build.js): position, normal, colour (linear already), surface (roughness, metalness, glow,
// finish number), which shape owns each vertex, and, for a character, the bones each vertex follows.
export function fromBuilt(mesh) {
  const g = new THREE.BufferGeometry(), n = mesh.position.length / 3, shape = new Float32Array(n); shape.set(mesh.shape);
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(mesh.position), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(mesh.normal), 3));
  g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(mesh.color), 3)); g.setAttribute('surface', new THREE.BufferAttribute(new Float32Array(mesh.surface), 4)); g.setAttribute('shape', new THREE.BufferAttribute(shape, 1));
  g.setIndex(new THREE.BufferAttribute(new Uint32Array(mesh.index), 1));
  if (mesh.skinIndex) { g.setAttribute('skinIndex', new THREE.BufferAttribute(new Uint16Array(mesh.skinIndex), 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(new Float32Array(mesh.skinWeight), 4)); }
  g.computeBoundingSphere(); g.computeBoundingBox();
  return g;
}

// One of Kawabe's people as skinned geometry. Their meshes tag each vertex with the part of the body it belongs to; the tag picks
// the bones (rig.js), and its fraction says a little more: .1 an eye (it blinks), .4 or .7 lit from within.
// What is held comes out as geometry of its own, so each thing can be shown or put away:
//   { body, held: { tool (part 9), lantern (10), lanternL (the wayfarer's, 13), bell (15) } }   (a held thing may be missing)
export const HELD = { 9: 'tool', 10: 'lantern', 13: 'lanternL', 15: 'bell' };
export function skinnedFromMB(data, rig) {
  const d = data.data, n = data.count, k = rig.scale, sets = { body: [] }, order = windByNormal(d, n);
  for (let t = 0; t < n; t += 3) { const name = HELD[Math.floor(d[t * VERT + 9] + 0.2)] || 'body'; (sets[name] ||= []).push(t); }
  const make = (tris, withBlink) => {
    const m = tris.length * 3, pos = new Float32Array(m * 3), nor = new Float32Array(m * 3), col = new Float32Array(m * 3), aux = new Float32Array(m), si = new Uint16Array(m * 4), sw = new Float32Array(m * 4), blink = withBlink ? new Float32Array(m * 3) : null;
    let v = 0;
    for (const t of tris) for (let c = 0; c < 3; c++, v++) {
      const s = order[t + c] * VERT, part = d[s + 9], limb = Math.floor(part + 0.2), frac = part - limb, p = [d[s], d[s + 1], d[s + 2]];
      pos[v * 3] = p[0] * k; pos[v * 3 + 1] = p[1] * k; pos[v * 3 + 2] = p[2] * k; nor[v * 3] = d[s + 3]; nor[v * 3 + 1] = d[s + 4]; nor[v * 3 + 2] = d[s + 5];
      col[v * 3] = toLinear(d[s + 6]); col[v * 3 + 1] = toLinear(d[s + 7]); col[v * 3 + 2] = toLinear(d[s + 8]); aux[v] = frac > 0.3 ? -1.25 : 0;
      if (blink) { const eye = limb === 11 && frac > 0.05 && frac < 0.25; blink[v * 3] = pos[v * 3]; blink[v * 3 + 1] = eye ? (p[1] + (KAWABE.eyeY - p[1]) * 0.88) * k : pos[v * 3 + 1]; blink[v * 3 + 2] = pos[v * 3 + 2]; }
      const w = kawabeSkin(p, part).filter((x) => x[1] > 0.001).sort((a, b) => b[1] - a[1]).slice(0, 4), sum = w.reduce((a, x) => a + x[1], 0) || 1;
      w.forEach((x, i) => { si[v * 4 + i] = x[0]; sw[v * 4 + i] = x[1] / sum; });
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setAttribute('aux', new THREE.BufferAttribute(aux, 1));
    g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
    if (blink) { g.morphAttributes.position = [new THREE.BufferAttribute(blink, 3)]; g.morphTargetsRelative = false; }
    // a body that bends is never where its rest shape says: give it room, so it is not culled while in view
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, rig.height * 0.5, 0), rig.height * 1.2); g.boundingBox = new THREE.Box3(new THREE.Vector3(-1.2, -0.3, -1.2), new THREE.Vector3(1.2, rig.height + 0.8, 1.2));
    return g;
  };
  const held = {}; for (const [name, tris] of Object.entries(sets)) if (name !== 'body' && tris.length) held[name] = make(tris, false);
  return { body: make(sets.body, true), held };
}

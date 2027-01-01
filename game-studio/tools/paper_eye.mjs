// Eyes for the paper card (tools/paper.mjs): a small depth renderer in plain JavaScript that takes the very draws three.js hands to
// the card, in their order, with their cameras, ranges and targets, and keeps for each target how far away each pixel is and whose
// triangle it is. So two ways of drawing a world can be compared pixel by pixel in Node: is anything that could be seen left out? do
// the shadow maps hold what they should? It knows no colours, no wind and no grass.
//
//   const eye = await watch(P, { shrink: 4, maps: 4 });      // P: a paper card. Pictures are drawn at a fourth of their size, shadow maps too
//   eye.start(); P.frame();      // (start(true): the shadow maps only. A map that is kept is seen only if it was drawn while the eye was open)
//   const pic = eye.picture();       // { w, h, depth, who } of the lit scene: who[i] is the number of a mesh, eye.names[who] the mesh
//   eye.shade(pic) -> for every pixel of it, 1 where the sun reaches it by the maps as they were left, 0 where it does not
import { pathToFileURL } from 'node:url'; import path from 'node:path';

export async function watch(P, o = {}) {
  const { E } = P, { THREE, renderer, scene, camera } = E.three, B = renderer.backend, shrink = o.shrink || 4, maps = o.maps || 4, targets = new Map(), names = [null], ids = new Map(); let on = false, blind = false, lit = null;
  const cache = new WeakMap(), v = new THREE.Vector3(), m = new THREE.Matrix4(); void path; void pathToFileURL;
  // a mesh's corners where they stand in the world
  function points(q, g) {
    const A = g.attributes.position; let c = cache.get(A); if (!c) cache.set(A, c = new Map()); const key = q.isSkinnedMesh ? null : q.matrixWorld.elements.join(); if (key && c.has(key)) return c.get(key); const n = A.count, out = new Float64Array(n * 3);
    for (let i = 0; i < n; i++) { if (q.isSkinnedMesh) q.getVertexPosition(i, v); else v.fromBufferAttribute(A, i); v.applyMatrix4(q.matrixWorld); out[i * 3] = v.x; out[i * 3 + 1] = v.y; out[i * 3 + 2] = v.z; }
    if (key) { if (c.size > 3) c.clear(); c.set(key, out); } return out;
  }
  const target = (ctx) => { const map = ctx.camera.isOrthographicCamera || ctx.renderTarget?.isCubeRenderTarget, t = ctx.depthTexture || ctx.renderTarget || 'screen', k = map ? maps : shrink; let T = targets.get(t); if (!T) targets.set(t, T = new Map()); const f = ctx.activeCubeFace || 0, w = Math.max(1, Math.round(ctx.width / k)), h = Math.max(1, Math.round(ctx.height / k)); let Q = T.get(f); if (!Q || Q.w !== w || Q.h !== h) T.set(f, Q = { w, h, depth: new Float64Array(w * h).fill(1), who: new Int32Array(w * h) }); return Q; };
  const begin = B.beginRender; B.beginRender = function (ctx) { if (on && ctx.camera && !ctx.fullscreenPass) { const Q = target(ctx); if (ctx.clearDepth) { Q.depth.fill(1); Q.who.fill(0); } ctx.__eye = Q; } return begin.call(this, ctx); };
  const wipe = B.clear; B.clear = function (c, d, s, ctx) { if (on) { const x = ctx || renderer._currentRenderContext, rt = renderer.getRenderTarget(); if (d && rt) { const t = rt.depthTexture || rt, T = targets.get(t), Q = T?.get(renderer.getActiveCubeFace()); if (Q) { Q.depth.fill(1); Q.who.fill(0); } } void x; } return wipe.call(this, c, d, s, ctx); };
  const copy = B.copyTextureToTexture; B.copyTextureToTexture = function (a, b, ...r) { if (on && a.isDepthTexture) { const s = targets.get(a)?.get(0); if (s) targets.set(b, new Map([[0, { w: s.w, h: s.h, depth: s.depth.slice(), who: s.who.slice() }]])); } return copy.call(this, a, b, ...r); };
  const draw = B.draw; B.draw = function (ro, info) {
    if (on && ro.context.__eye && ro.scene === scene && !ro.object.isQuadMesh) { const Q = ro.context.__eye, shadow = ro.material.isShadowPassMaterial === true; if (!shadow && ro.camera === camera) lit = Q; if (shadow || (ro.camera === camera && !blind)) fill(Q, ro, shadow); }
    return draw.call(this, ro, info); };
  function fill(Q, ro, shadow) {
    const q = ro.object, g = ro.geometry; if (g.isInstancedBufferGeometry || !q.isMesh || (!shadow && ro.material.transparent) || q.frustumCulled === false && q.renderOrder < 0) return;
    const W = points(q, g), I = g.index?.array, r = g.drawRange, n = Math.min(I ? I.length : g.attributes.position.count, r.start + r.count), cam = ro.camera, zero = renderer.coordinateSystem === THREE.WebGPUCoordinateSystem, side = ro.material.side, flip = q.matrixWorld.determinant() < 0 ? -1 : 1; m.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); const e = m.elements;
    const src = q.userData.eyeAs || q; let id = ids.get(src); if (!id) { id = names.length; names.push(src); ids.set(src, id); }
    const X = [0, 0, 0, 0], Y = [0, 0, 0, 0], Z = [0, 0, 0, 0], C = new Float64Array(12), { w, h, depth, who } = Q;
    for (let t = r.start; t + 2 < n; t += 3) {
      for (let k = 0; k < 3; k++) { const a = (I ? I[t + k] : t + k) * 3, x = W[a], y = W[a + 1], z = W[a + 2]; C[k * 4] = e[0] * x + e[4] * y + e[8] * z + e[12]; C[k * 4 + 1] = e[1] * x + e[5] * y + e[9] * z + e[13]; C[k * 4 + 2] = e[2] * x + e[6] * y + e[10] * z + e[14]; C[k * 4 + 3] = e[3] * x + e[7] * y + e[11] * z + e[15]; }
      // cut at the near plane: up to four corners are left
      let c = 0; const dist = (k) => (zero ? C[k * 4 + 2] : C[k * 4 + 2] + C[k * 4 + 3]);
      for (let k = 0; k < 3; k++) { const j = (k + 1) % 3, a = dist(k), b = dist(j); const put = (x, y, z, ww) => { X[c] = (x / ww * 0.5 + 0.5) * w; Y[c] = (0.5 - y / ww * 0.5) * h; Z[c] = zero ? z / ww : z / ww * 0.5 + 0.5; c++; }; if (a >= 0) put(C[k * 4], C[k * 4 + 1], C[k * 4 + 2], C[k * 4 + 3]); if (a >= 0 !== b >= 0) { const s = a / (a - b); put(C[k * 4] + (C[j * 4] - C[k * 4]) * s, C[k * 4 + 1] + (C[j * 4 + 1] - C[k * 4 + 1]) * s, C[k * 4 + 2] + (C[j * 4 + 2] - C[k * 4 + 2]) * s, C[k * 4 + 3] + (C[j * 4 + 3] - C[k * 4 + 3]) * s); } }
      for (let f = 1; f + 1 < c; f++) {
        const x0 = X[0], y0 = Y[0], x1 = X[f], y1 = Y[f], x2 = X[f + 1], y2 = Y[f + 1], area = (x1 - x0) * (y2 - y0) - (y1 - y0) * (x2 - x0); if (!(Math.abs(area) > 1e-12)) continue; const front = area * flip < 0; if ((side === THREE.FrontSide && !front) || (side === THREE.BackSide && front)) continue;
        const xa = Math.max(0, Math.ceil(Math.min(x0, x1, x2) - 0.5)), xb = Math.min(w - 1, Math.floor(Math.max(x0, x1, x2) - 0.5)), ya = Math.max(0, Math.ceil(Math.min(y0, y1, y2) - 0.5)), yb = Math.min(h - 1, Math.floor(Math.max(y0, y1, y2) - 0.5)); if (xa > xb || ya > yb) continue; const s = 1 / area, z0 = Z[0], dz1 = Z[f] - z0, dz2 = Z[f + 1] - z0;
        for (let y = ya; y <= yb; y++) for (let x = xa; x <= xb; x++) { const px = x + 0.5 - x0, py = y + 0.5 - y0, a = (px * (y2 - y0) - py * (x2 - x0)) * s, b = ((x1 - x0) * py - (y1 - y0) * px) * s; if (a < 0 || b < 0 || a + b > 1) continue; const z = z0 + dz1 * a + dz2 * b, p = y * w + x; if (z >= 0 && z <= 1 && z <= depth[p]) { depth[p] = z; who[p] = id; } }
      }
    }
  }
  const eye = { names, start(mapsOnly) { on = true; blind = !!mapsOnly; lit = null; }, stop() { on = false; }, picture() { return lit && { w: lit.w, h: lit.h, depth: lit.depth.slice(), who: lit.who.slice() }; }, map: (t, f = 0) => targets.get(t)?.get(f),
    // is each point of the picture in the sun, by the maps as they lie? (the cascades weighed as three's CSMShadowNode weighs them; one sample a pixel)
    shade(pic) {
      const inv = new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).invert(), out = new Float32Array(pic.w * pic.h).fill(-1), sky = E.three.sky, csm = sky.csm?.camera && sky.sun === (sky.csm.light) ? sky.csm : null, zero = renderer.coordinateSystem === THREE.WebGPUCoordinateSystem, L = csm ? csm.lights : [sky.sun], near = camera.near, far = csm ? Math.min(csm.maxFar, camera.far) : 0, q = new THREE.Vector4();
      for (let y = 0, p = 0; y < pic.h; y++) for (let x = 0; x < pic.w; x++, p++) { if (!pic.who[p]) continue; const z = zero ? pic.depth[p] : pic.depth[p] * 2 - 1; q.set((x + 0.5) / pic.w * 2 - 1, 1 - (y + 0.5) / pic.h * 2, z, 1).applyMatrix4(inv); const X = q.x / q.w, Y = q.y / q.w, Z = q.z / q.w, e = camera.matrixWorld.elements, d = -((X - e[12]) * e[8] + (Y - e[13]) * e[9] + (Z - e[14]) * e[10]), lin = (d - near) / (far - near); let r = 1;
        L.forEach((l, i) => { let ratio = 1; if (csm) { const c = csm._cascades[i], mid = (c.x + c.y) / 2, edge = lin < mid ? c.x : c.y, mg = 0.25 * edge * edge, a = c.x - mg / 2, b = i === L.length - 1 ? c.y : c.y + mg / 2; if (lin < a || lin > b) return; ratio = Math.max(0, Math.min(1, Math.min(lin - a, b - lin) / mg)); if (i === 0) ratio = lin > mid ? ratio : 1; }
          const D = l.shadow.map?.depthTexture, M = D && targets.get(D)?.get(0); if (!M) return; q.set(X, Y, Z, 1).applyMatrix4(l.shadow.matrix); const u = q.x / q.w, w = 1 - q.y / q.w, s = q.z / q.w + l.shadow.bias * 3; if (u < 0 || u > 1 || w < 0 || w > 1 || s > 1) return; const at = Math.min(M.h - 1, w * M.h | 0) * M.w + Math.min(M.w - 1, u * M.w | 0); if (M.depth[at] < s) r -= ratio; }); out[p] = Math.max(0, r); }
      return out; } };
  return eye;
}
// how many pixels of two pictures differ in whose they are (or, given numbers, by more than e)
export const differ = (a, b, e = 0) => { let n = 0; for (let i = 0; i < a.length; i++) if (Math.abs(a[i] - b[i]) > e) n++; return n; };

// Eyes for the card that draws nothing (nocard.mjs): the very draws three.js hands over, filled in by the processor, small and plainly
// lit. Whether a list of a hundred crates draws what a hundred crates drew, how far a simpler version strays from the thing itself, and
// how a place lies in its light, can then be seen in Node in a second or two. It knows the colours a corner carries and the sun; it
// does not know pictures on surfaces, wind, grass or mist.
//
//   const eye = watch(T, { size: [640, 360] });      T: what start() of nocard.mjs gave      kept: true, and it looks at every frame's shadows, not only at
//                                                    the last one's (which are all drawn afresh for it): slower, but it sees what a kept map holds
//   const pic = eye.look();                          one more frame of T, seen: { w, h, rgb, depth (1 / metres), lit, tris }
//   eye.png(file, pic)      differ(a, b) -> { mean (of 255, over every pixel and colour), top, far (pixels whose depth is another) }
import fs from 'node:fs'; import zlib from 'node:zlib';

export function watch(T, o = {}) {
  const { E } = T, { THREE, renderer, scene, camera } = E.three, B = renderer.backend, [W, H] = o.size || [640, 360], M = new THREE.Matrix4(), N = new THREE.Matrix4(), shadows = o.shadows !== false; let on = false, pic = null; const maps = new Map(), hue = new WeakMap();      // (maps: what lies in each map of shadows, by its texture of depths: a map may be kept for many frames, and copied: render/shade.js)
  const sheet = (w, h, colours) => ({ w, h, depth: new Float32Array(w * h), rgb: colours ? new Float32Array(w * h * 3).fill(-1) : null, nrm: colours ? new Float32Array(w * h * 3) : null, alive: colours ? new Uint8Array(w * h) : null, tris: 0, draws: 0 });
  const begin = B.beginRender; B.beginRender = function (ctx) {
    if ((on || o.kept) && ctx.camera && !ctx.fullscreenPass) { const cam = ctx.camera; if (cam === camera) { if (on) pic = ctx.eye = sheet(W, H, true); else ctx.eye = null; } else if (shadows && cam.isOrthographicCamera && ctx.renderTarget?.depthTexture) { const s = o.map || 1024, key = ctx.renderTarget.depthTexture; if (!maps.has(key) || ctx.clearDepth !== false) maps.set(key, Object.assign(sheet(s, s, false), { depth: new Float32Array(s * s).fill(1) })); ctx.eye = maps.get(key); M.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); ctx.eye.m = M.elements.slice(); ctx.eye.px = (cam.right - cam.left) / s; } else ctx.eye = null; }
    return begin.call(this, ctx); };
  const copy = B.copyTextureToTexture; B.copyTextureToTexture = function (from, to, ...more) { const s = maps.get(from); if (s) maps.set(to, { ...s, depth: s.depth.slice() }); return copy.call(this, from, to, ...more); };
  const draw = B.draw; B.draw = function (ro, info) { const Q = (on || o.kept) && ro.context.eye; if (Q && !ro.object.isQuadMesh && ro.object.isMesh && ro.scene === scene) fill(Q, ro); return draw.call(this, ro, info); };
  // the colour of a surface that carries a picture instead of colours: one grey, the same for the same surface
  const flat = (m) => { let c = hue.get(m); if (!c) { const k = m.map ? 0.62 : 1; hue.set(m, c = m.color && !m.isShadowPassMaterial ? [m.color.r * k, m.color.g * k, m.color.b * k] : [0.5, 0.5, 0.5]); } return c; };
  const P = new Float32Array(9 * 4), X = new Float64Array(5), Y = new Float64Array(5), Z = new Float64Array(5), A = new Float64Array(5 * 9);
  function fill(Q, ro) {
    const q = ro.object, g = ro.geometry, m = ro.material, at = g.attributes; if (q.name === 'cards') return cards(Q, ro); if (g.isInstancedBufferGeometry || !at.position || m.isMeshBasicNodeMaterial && q.renderOrder < 0) return; if (Q.rgb && (q.renderOrder < 0 || q.material.side === THREE.BackSide && !q.castShadow && q.frustumCulled === false)) return;
    const I = g.index?.array, r = g.drawRange, all = I ? I.length : at.position.count, from = r.start, to = Math.min(all, r.start + r.count), cam = ro.camera, pers = cam.isPerspectiveCamera, pos = at.position, nrm = Q.rgb ? at.normal : null, col = Q.rgb ? at.color : null, base = Q.rgb ? flat(m) : null, n = q.isInstancedMesh ? q.count : 1, side = m.side, bias = m.polygonOffset ? 1.0005 : 1;
    M.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); const V = new Float64Array(pos.count * 3), VN = nrm ? new Float32Array(pos.count * 3) : null, seen = new Uint8Array(pos.count), v = new THREE.Vector3(); Q.draws++;
    for (let i = 0; i < n; i++) {
      if (q.isInstancedMesh) { q.getMatrixAt(i, N); N.premultiply(q.matrixWorld); } else N.copy(q.matrixWorld); const e = N.elements, f = M.elements, flip = N.determinant() < 0 ? -1 : 1; seen.fill(0);
      const put = (a) => { if (seen[a]) return; seen[a] = 1; let x, y, z; if (q.isSkinnedMesh) { q.getVertexPosition(a, v); x = v.x; y = v.y; z = v.z; } else { x = pos.getX(a); y = pos.getY(a); z = pos.getZ(a); } V[a * 3] = e[0] * x + e[4] * y + e[8] * z + e[12]; V[a * 3 + 1] = e[1] * x + e[5] * y + e[9] * z + e[13]; V[a * 3 + 2] = e[2] * x + e[6] * y + e[10] * z + e[14]; if (VN) { x = nrm.getX(a); y = nrm.getY(a); z = nrm.getZ(a); const X0 = e[0] * x + e[4] * y + e[8] * z, Y0 = e[1] * x + e[5] * y + e[9] * z, Z0 = e[2] * x + e[6] * y + e[10] * z, l = Math.hypot(X0, Y0, Z0) || 1; VN[a * 3] = X0 / l; VN[a * 3 + 1] = Y0 / l; VN[a * 3 + 2] = Z0 / l; } };
      for (let t = from; t + 2 < to; t += 3) {
        const ia = I ? I[t] : t, ib = I ? I[t + 1] : t + 1, ic = I ? I[t + 2] : t + 2; if (ia === ib || ib === ic || ia === ic) continue; put(ia); put(ib); put(ic); let c = 0; const id = [ia, ib, ic]; Q.tris++;
        for (let k = 0; k < 3; k++) { const a = id[k] * 3, x = V[a], y = V[a + 1], z = V[a + 2], p = k * 9; P[p] = f[0] * x + f[4] * y + f[8] * z + f[12]; P[p + 1] = f[1] * x + f[5] * y + f[9] * z + f[13]; P[p + 2] = f[2] * x + f[6] * y + f[10] * z + f[14]; P[p + 3] = f[3] * x + f[7] * y + f[11] * z + f[15]; }
        // cut at the near plane
        const zero = renderer.coordinateSystem === THREE.WebGPUCoordinateSystem, d = (k) => (zero ? P[k * 9 + 2] : P[k * 9 + 2] + P[k * 9 + 3]);
        const out = (k, j, s) => { const a = k * 9, b = j * 9, w = P[a + 3] + (P[b + 3] - P[a + 3]) * s, x = P[a] + (P[b] - P[a]) * s, y = P[a + 1] + (P[b + 1] - P[a + 1]) * s, z = P[a + 2] + (P[b + 2] - P[a + 2]) * s; X[c] = (x / w * 0.5 + 0.5) * Q.w; Y[c] = (0.5 - y / w * 0.5) * Q.h; Z[c] = pers ? 1 / w : zero ? z / w : z / w * 0.5 + 0.5; const u = c * 9; for (let h = 0; h < 3; h++) { const va = VN ? VN[id[k] * 3 + h] + (VN[id[j] * 3 + h] - VN[id[k] * 3 + h]) * s : 0; A[u + h] = va; const ca = col ? col.array[id[k] * col.itemSize + h] : 0, cb = col ? col.array[id[j] * col.itemSize + h] : 0; A[u + 3 + h] = col ? ca + (cb - ca) * s : base ? base[h] : 0; } c++; };
        for (let k = 0; k < 3; k++) { const j = (k + 1) % 3, a = d(k), b = d(j); if (a >= 0) out(k, k, 0); if ((a >= 0) !== (b >= 0)) out(k, j, a / (a - b)); }
        for (let h = 1; h + 1 < c; h++) {
          const x0 = X[0], y0 = Y[0], x1 = X[h], y1 = Y[h], x2 = X[h + 1], y2 = Y[h + 1], area = (x1 - x0) * (y2 - y0) - (y1 - y0) * (x2 - x0); if (!(Math.abs(area) > 1e-9)) continue; const front = area * flip < 0, turn = front ? 1 : -1; if ((side === THREE.FrontSide && !front) || (side === THREE.BackSide && front)) continue;
          const xa = Math.max(0, Math.ceil(Math.min(x0, x1, x2) - 0.5)), xb = Math.min(Q.w - 1, Math.floor(Math.max(x0, x1, x2) - 0.5)), ya = Math.max(0, Math.ceil(Math.min(y0, y1, y2) - 0.5)), yb = Math.min(Q.h - 1, Math.floor(Math.max(y0, y1, y2) - 0.5)); if (xa > xb || ya > yb) continue; const s = 1 / area, u1 = h * 9, u2 = u1 + 9;
          for (let y = ya; y <= yb; y++) for (let x = xa; x <= xb; x++) {
            const px = x + 0.5 - x0, py = y + 0.5 - y0, a = (px * (y2 - y0) - py * (x2 - x0)) * s, b = ((x1 - x0) * py - (y1 - y0) * px) * s; if (a < 0 || b < 0 || a + b > 1) continue; const w = 1 - a - b, z = Z[0] * w + Z[h] * a + Z[h + 1] * b, p = y * Q.w + x;
            if (!Q.rgb) { if (z >= 0 && z < Q.depth[p]) Q.depth[p] = z; continue; } if (z * bias <= Q.depth[p]) continue; Q.depth[p] = z * bias; Q.alive[p] = q.isSkinnedMesh ? 1 : 0; const wa = Z[0] * w / z, wb = Z[h] * a / z, wc = Z[h + 1] * b / z; for (let k = 0; k < 3; k++) { Q.nrm[p * 3 + k] = (A[k] * wa + A[u1 + k] * wb + A[u2 + k] * wc) * turn; Q.rgb[p * 3 + k] = A[3 + k] * wa + A[u1 + 3 + k] * wb + A[u2 + 3 + k] * wc; }
          }
        }
      }
    }
  }
  // the trees' cards (render/grove.js): each turned to whoever looks, with the nearest of its eight pictures
  function cards(Q, ro) {
    const g = ro.geometry, cam = ro.camera, S = ro.object.userData.sheet, [d0, d1] = ro.object.userData.from, A = g.attributes.at.array, H = g.attributes.how.array, C = S.colour.mipmaps[0], N0 = S.normal.mipmaps[0], cols = 8, rows = S.boxes.length, tw = C.width / cols, th = C.height / rows, pers = cam.isPerspectiveCamera, E0 = new THREE.Vector3().setFromMatrixPosition(cam.matrixWorld), F0 = new THREE.Vector3().setFromMatrixPosition(camera.matrixWorld), f = M.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse).elements, n = g.instanceCount; Q.draws++;
    const lin = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
    for (let i = 0; i < n; i++) {
      const o = i * 4, size = A[o + 3]; if (!size) continue; const x = A[o], y = A[o + 1], z = A[o + 2], far = Math.hypot(x - F0.x, z - F0.z); if (far < (d0 + d1) / 2) continue; const dx = E0.x - x, dz = E0.z - z, l = Math.hypot(dx, dz) || 1, dir = [dx / l, dz / l], w = H[o + 1], [bw, bh] = S.boxes[w], yaw = H[o], view = Math.round((((Math.atan2(dir[0], dir[1]) - yaw) / 6.28318) % 1 + 1) * 8) % 8, P2 = [];
      for (const [u, v] of [[-0.5, 0], [0.5, 1]]) { const X0 = x + dir[1] * u * bw * size, Y0 = y + v * bh * size, Z0 = z - dir[0] * u * bw * size, W0 = f[3] * X0 + f[7] * Y0 + f[11] * Z0 + f[15]; P2.push([(f[0] * X0 + f[4] * Y0 + f[8] * Z0 + f[12]) / W0, (f[1] * X0 + f[5] * Y0 + f[9] * Z0 + f[13]) / W0, W0, (f[2] * X0 + f[6] * Y0 + f[10] * Z0 + f[14]) / W0]); } if (pers && (P2[0][2] < 1 || P2[1][2] < 1)) continue;
      const xa = (P2[0][0] * 0.5 + 0.5) * Q.w, xb = (P2[1][0] * 0.5 + 0.5) * Q.w, yb = (0.5 - P2[0][1] * 0.5) * Q.h, ya = (0.5 - P2[1][1] * 0.5) * Q.h, dep = pers ? 1 / P2[0][2] : P2[0][3]; if (Math.max(xa, xb) < 0 || Math.min(xa, xb) > Q.w || yb < 0 || ya > Q.h || Math.abs(xb - xa) < 0.05) continue; Q.tris += 2; const c = Math.cos(yaw), s = Math.sin(yaw);
      for (let py = Math.max(0, Math.ceil(ya - 0.5)); py <= Math.min(Q.h - 1, Math.floor(yb - 0.5)); py++) for (let px = Math.max(0, Math.ceil(Math.min(xa, xb) - 0.5)); px <= Math.min(Q.w - 1, Math.floor(Math.max(xa, xb) - 0.5)); px++) {
        const u = (px + 0.5 - xa) / (xb - xa), v = (yb - py - 0.5) / (yb - ya), level = Math.max(0, Math.min(S.colour.mipmaps.length - 1, Math.floor(Math.log2(th / Math.max(1, yb - ya)))), 0), L = S.colour.mipmaps[level], q = L.width / C.width, tx = Math.min(L.width - 1, Math.floor((view + u) * tw * q)), ty = Math.min(L.height - 1, Math.floor((w + v) * th * q)), k = (ty * L.width + tx) * 4; if (L.data[k + 3] < 128) continue; const p = py * Q.w + px;
        if (!Q.rgb) { const zz = renderer.coordinateSystem === THREE.WebGPUCoordinateSystem ? dep : dep * 0.5 + 0.5; if (zz >= 0 && zz < Q.depth[p]) Q.depth[p] = zz; continue; } if (dep <= Q.depth[p]) continue; Q.depth[p] = dep; Q.alive[p] = 0; const K = (Math.min(N0.height - 1, Math.floor((w + v) * th)) * N0.width + Math.min(N0.width - 1, Math.floor((view + u) * tw))) * 4, a = N0.data[K] / 127.5 - 1, b = N0.data[K + 1] / 127.5 - 1, e = N0.data[K + 2] / 127.5 - 1; Q.nrm[p * 3] = a * c + e * s; Q.nrm[p * 3 + 1] = b; Q.nrm[p * 3 + 2] = e * c - a * s; for (let h = 0; h < 3; h++) Q.rgb[p * 3 + h] = lin(L.data[k + h]) * H[o + 2]; }
    }
  }
  // the light of the sun and of the sky on what was drawn; where one of the sun's maps says that something stands before it, the sky's alone
  function shine(Q) {
    const sky = E.three.sky, sun = sky.sun, dir = new THREE.Vector3().subVectors(sun.getWorldPosition(new THREE.Vector3()), sun.target.getWorldPosition(new THREE.Vector3())).normalize(), inv = new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).invert(), e = inv.elements, eye = new THREE.Vector3().setFromMatrixPosition(camera.matrixWorld), out = new Uint8Array(Q.w * Q.h * 3), lit = new Uint8Array(Q.w * Q.h), csm = !E.rig && sky.csm?.lights?.length ? sky.csm : null, S = (csm ? csm.lights : [sun]).map((l, i) => { const s = maps.get(l.shadow.map?.depthTexture); return s && { s, m: s.m, px: s.px, from: csm ? csm._cascades[i].x : 0, to: csm ? csm._cascades[i].y : 1 }; }).filter(Boolean), reach = csm ? Math.min(csm.maxFar, camera.far) : camera.far;      // (each map answers for its own part of the way from the eye)
    const ray = (x, y) => { const h = (z) => { const w = e[3] * x + e[7] * y + e[11] * z + e[15]; return [(e[0] * x + e[4] * y + e[8] * z + e[12]) / w, (e[1] * x + e[5] * y + e[9] * z + e[13]) / w, (e[2] * x + e[6] * y + e[10] * z + e[14]) / w]; }; const b = h(0.5), d = [b[0] - eye.x, b[1] - eye.y, b[2] - eye.z]; return d; }, fwd = new THREE.Vector3(0, 0, -1).transformDirection(camera.matrixWorld), haze = E.look?.fog ?? 0;
    for (let y = 0, p = 0; y < Q.h; y++) for (let x = 0; x < Q.w; x++, p++) {
      const d = ray((x + 0.5) / Q.w * 2 - 1, 1 - (y + 0.5) / Q.h * 2), l = Math.hypot(...d), up = d[1] / l; let c; const low = Math.max(0, 1 - Math.max(0, dir.y) * 2.4); const air = [0.60 + 0.12 * Math.max(0, 1 - up * 4), 0.70 + 0.06 * Math.max(0, 1 - up * 4), 0.82];
      if (Q.rgb[p * 3] < 0 || !Q.depth[p]) c = air; else {
        const w = 1 / Q.depth[p], k = w / (d[0] * fwd.x + d[1] * fwd.y + d[2] * fwd.z), X0 = eye.x + d[0] * k, Y0 = eye.y + d[1] * k, Z0 = eye.z + d[2] * k, nx = Q.nrm[p * 3], ny = Q.nrm[p * 3 + 1], nz = Q.nrm[p * 3 + 2], nl = nx * dir.x + ny * dir.y + nz * dir.z; let s = nl > 0 ? 1 : 0;
        const deep = w / reach; if (s) for (const { s: map, m, px, from, to } of S) { if (deep < from || deep >= to) continue; const u = (m[0] * X0 + m[4] * Y0 + m[8] * Z0 + m[12]) * 0.5 + 0.5, v = 0.5 - (m[1] * X0 + m[5] * Y0 + m[9] * Z0 + m[13]) * 0.5; if (u < 0.01 || u > 0.99 || v < 0.01 || v > 0.99) continue; const off = px * 2.5 + 0.02, X1 = X0 + nx * off, Y1 = Y0 + ny * off, Z1 = Z0 + nz * off, z = m[2] * X1 + m[6] * Y1 + m[10] * Z1 + m[14]; if (z > 0 && z < 1 && map.depth[Math.floor(v * map.h) * map.w + Math.floor(u * map.w)] < z - 0.0004) s = 0; break; }
        lit[p] = s; const a = 0.42 + 0.16 * ny, k2 = s * Math.max(0, nl) * 1.15, fog = 1 - Math.exp(-w * (0.0006 + haze * 0.02)); c = [0, 1, 2].map((h) => { const v = Q.rgb[p * 3 + h] * (a * [0.86, 0.95, 1.12][h] + k2 * [1.10, 1.0, 0.82][h]); return v * (1 - fog) + air[h] * fog; });
      }
      for (let h = 0; h < 3; h++) out[p * 3 + h] = Math.max(0, Math.min(255, Math.pow(Math.max(0, c[h]), 1 / 2.2) * 255));
    }
    return Object.assign(Q, { rgb8: out, lit });
  }
  return { look(frames = 1) { let f; for (let i = 0; i < frames; i++) { T.now = (T.now || 0) + 1; on = i === frames - 1; if (on && !o.kept) E.see?.shade.forget(); if (on && E.three.pipe.parts?.traa) E.three.pipe.parts.traa._jitterIndex = 0; f = T.frame(o.dt ?? 0); }      // (the picture is shaken by less than a pixel from frame to frame: here always alike)
    on = false; const Q = shine(pic); Q.frame = f; return Q; }, png };
}
export function png(file, Q) {
  const raw = Buffer.alloc((Q.w * 3 + 1) * Q.h); for (let y = 0; y < Q.h; y++) raw.set(Q.rgb8.subarray(y * Q.w * 3, (y + 1) * Q.w * 3), y * (Q.w * 3 + 1) + 1);
  const chunk = (t, d) => { const b = Buffer.alloc(12 + d.length); b.writeUInt32BE(d.length, 0); b.write(t, 4); d.copy(b, 8); b.writeUInt32BE(zlib.crc32(b.subarray(4, 8 + d.length)) >>> 0, 8 + d.length); return b; }, head = Buffer.alloc(13); head.writeUInt32BE(Q.w, 0); head.writeUInt32BE(Q.h, 4); head[8] = 8; head[9] = 2;
  fs.writeFileSync(file, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]));
}
// still: leave out every pixel that somebody covers in either (they breathe)
export function differ(a, b, still = false) {
  let sum = 0, top = 0, far = 0; const n = a.w * a.h; for (let i = 0; i < n; i++) { if (still && (a.alive[i] || b.alive[i])) continue; for (let k = i * 3; k < i * 3 + 3; k++) { const d = Math.abs(a.rgb8[k] - b.rgb8[k]); sum += d; if (d > top) top = d; } if (Math.abs(a.depth[i] - b.depth[i]) > 1e-4 * Math.max(a.depth[i], b.depth[i]) + 1e-7) far++; }
  return { mean: +(sum / n / 3).toFixed(4), top, far };
}

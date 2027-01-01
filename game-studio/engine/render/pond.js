// A pond as it is seen: its bed of pebbles and silt, the water with the sky in it, water lilies, and the hole in the ground it lies in.
// How it is shaped comes from creatures/home.js (the fish know it by the same lines), its rings from parts/ripples.js, the light under it from underwater.js.
//
//   const P = createPond(E, { x, y, z, yaw, size, shape, depth, seed, clarity, lilies, land })      y: the ground it lies in
//   P.home  P.water  P.rings      P.stir(x, z, strength)      P.update(dt)      P.dispose()      P.pads [[x, z, radius]]: the lily leaves (frogs sit on them)
//   cutGround(E, ponds)      the land is left out where a pond lies (every pond in the world at once; none: the land is whole again)
//
// Where the picture can be looked at again (a strong computer) the water bends what is under it and takes its colour by how deep it is. On a phone the water
// only adds what it mirrors, and what is under it is drawn in the water's colour from the start (underwater.js seen): no second look, and next to no cost.
import { THREE, TSL } from './lib.js';
import { pondHome, bedAt } from '../creatures/home.js';
import { createRipples } from '../parts/ripples.js';
import { createUnderwater, plainWater } from './underwater.js';
import { living } from './alive.js';
import { paintGravel } from '../parts/gravel.js';
import { Hide } from '../creatures/hide.js';
import { rng, vnoise } from '../math.js';
const { Fn, attribute, bufferAttribute, texture, float, vec2, vec3, vec4, mix, dot, cross, normalize, varying, uniform, uniformArray, positionWorld, positionView, normalWorld, transformNormalToView, normalView, output, screenUV, viewportSafeUV, viewportSharedTexture, viewportDepthTexture, perspectiveDepthToViewZ, cameraNear, cameraFar, cameraPosition, dFdx, dFdy, sign, abs, max, min, clamp, smoothstep, pow, length, atan, fract, Loop, If, int, bool, select, faceDirection, step, sin, cos } = TSL;
const TAU = Math.PI * 2, LEVEL = 0.06;      // how far under the ground's edge the water stands

let gravel = null;      // (painted once for the page)
const gravelOf = () => { if (!gravel) { gravel = new THREE.DataTexture(paintGravel(256, 3), 256, 256, THREE.RGBAFormat, THREE.UnsignedByteType); gravel.colorSpace = THREE.SRGBColorSpace; gravel.wrapS = gravel.wrapT = THREE.RepeatWrapping; gravel.generateMipmaps = true; gravel.minFilter = THREE.LinearMipmapLinearFilter; gravel.magFilter = THREE.LinearFilter; gravel.anisotropy = 4; gravel.needsUpdate = true; } return gravel; };

// one leaf of a water lily, a metre across: a round leaf with a slit, its rim turned up a little; or a leaf with a flower beside it
function lilyMesh(flower) {
  const h = new Hide(), n = 22, slit = 0.2, dark = [0.045, 0.115, 0.035], light = [0.1, 0.2, 0.06], red = [0.16, 0.07, 0.04]; const rows = [0, 0.35, 0.75, 1].map((k) => { const row = []; for (let i = 0; i <= n; i++) { const a = slit / 2 + (TAU - slit) * i / n, wob = 1 + 0.025 * Math.sin(a * 5) + 0.02 * Math.sin(a * 9 + 1), r = 0.5 * k * wob, vein = Math.pow(Math.abs(Math.cos(a * 8)), 6), c = k === 1 ? red : dark.map((v, q) => v + (light[q] - v) * (0.25 + 0.6 * vein * (1 - k * 0.5) + (i % 2) * 0.12)); row.push(h.at([Math.sin(a) * r, 0.006 + 0.012 * k * k * k + 0.003 * vein * k, Math.cos(a) * r], [k, i / n], [0, 0, 0, 1], 0, c)); } return row; }); for (let r = 1; r < rows.length; r++) for (let k = 1; k <= n; k++) h.quad(rows[r - 1][k - 1], rows[r][k - 1], rows[r][k], rows[r - 1][k]);
  if (flower) for (const [count, long, tip, low, col] of [[9, 0.24, 0.35, 0.02, [0.86, 0.5, 0.6]], [8, 0.2, 0.75, 0.035, [0.92, 0.66, 0.72]], [6, 0.14, 1.15, 0.045, [0.95, 0.8, 0.82]]]) for (let i = 0; i < count; i++) { const a = i / count * TAU + tip, s = Math.sin(a), c = Math.cos(a), ox = 0.34, oz = -0.4, w = long * 0.24, up = Math.sin(tip) * long, out = Math.cos(tip) * long, P = (u, v, q) => h.at([ox + s * out * u + c * v * w, low + up * u + 0.012 * (1 - v * v) * -1 + 0.016, oz + c * out * u - s * v * w], [0, 0], [0, 0, 0], 0, col.map((z) => z * q)); const root = P(0.06, 0, 0.8), l = P(0.55, -1, 1), r = P(0.55, 1, 1), t = P(1, 0, 1.05), m = P(0.55, 0, 0.92); h.tri(root, m, l).tri(root, r, m).tri(l, m, t).tri(m, r, t); }
  if (flower) h.egg([0.34, 0.05, -0.4], [0.022, 0.026, 0.022], [0, 0, 0], [0, 0], [0.95, 0.72, 0.16], 3, 7);
  return h.done();
}

// The surface of still or gently moving water, as a material: its slope from W (underwater.js), what it mirrors, and what is seen through it, bent and coloured by
// how deep it lies. deep: metres of water under each point, or none
export function waterSkin(E, W, deep = null) {
  const low = plainWater(E), m = new (E.SOFT ? THREE.MeshLambertNodeMaterial : THREE.MeshStandardNodeMaterial)(), N1 = W.normal(positionWorld.xz); m.name = 'pond water'; m.transparent = true; m.depthWrite = false; if (!E.SOFT) m.emissiveNode = living(E.three.U, { p: positionWorld.xz, y: positionWorld.y, deep: deep || float(0.6), stirred: float(0), away: positionView.length() }); if (E.SOFT) { m.colorNode = vec3(0.05, 0.12, 0.12); m.opacity = 0.35; return m; }
  m.normalNode = transformNormalToView(N1); m.roughnessNode = float(0.045); m.metalnessNode = float(0); const see = normalize(cameraPosition.sub(positionWorld)), face = max(dot(see, N1), 0), mirror = float(0.02).add(pow(float(1).sub(face), 5).mul(0.98));
  if (low) { m.colorNode = vec3(0); m.opacityNode = mirror; m.blending = THREE.CustomBlending; m.blendEquation = THREE.AddEquation; m.blendSrc = THREE.OneFactor; m.blendDst = THREE.OneMinusSrcAlphaFactor; return m; }      // (only what it mirrors, laid over what is there)
  const slope = W.slope(positionWorld.xz), z = positionView.z.negate(), off = slope.xy.mul(vec2(1, -1)).mul(0.13).div(max(z, 0.6)).mul(deep ? clamp(deep.mul(3), 0.15, 1) : 1), uvR = viewportSafeUV(screenUV.add(off)), behind = perspectiveDepthToViewZ(viewportDepthTexture(uvR), cameraNear, cameraFar), thick = positionView.z.sub(behind).max(0), T = W.through(thick.mul(1.7));      // (light comes down to what is there as well as back up from it)
  m.colorNode = vec3(0.02); m.backdropNode = viewportSharedTexture(uvR).rgb.mul(T).add(W.glow().mul(float(1).sub(T.y))).mul(float(1).sub(mirror)); m.backdropAlphaNode = float(1); return m;
}

export function createPond(E, o) {
  const { U, scene } = E.three, low = plainWater(E), level = o.y - LEVEL, home = pondHome({ ...o, level }), rings = createRipples(home, { most: low ? 64 : 104 }), W = createUnderwater(E, { level, clarity: o.clarity, color: o.color, rings }), R = rng(((o.seed | 0) + 9) * 40503 >>> 0), group = new THREE.Group(), cy = Math.cos(o.yaw || 0), sy = Math.sin(o.yaw || 0), gone = []; group.name = 'pond';
  const spot = (a, k) => { const r = home.rim(a) * k, lx = Math.sin(a) * r, lz = Math.cos(a) * r; return [o.x + cy * lx + sy * lz, o.z - sy * lx + cy * lz]; }, put = (geo, mat, name) => { const m = new THREE.Mesh(geo, mat); m.name = name; m.matrixAutoUpdate = false; m.receiveShadow = true; group.add(m); gone.push(geo, mat); return m; };

  // ---- the bed: rings of points from the edge of the ground inwards and down (the first ring lies under the ground, so that there is no gap to see through where the ground is cut)
  const N = low ? 64 : 112, K = [1.03, 1, 0.985, 0.95, 0.9, 0.84, 0.78, 0.7, 0.58, 0.44, 0.3, 0.15], P = [], I = [], uv = [];
  K.forEach((k, r) => { for (let i = 0; i <= N; i++) { const a = i / N * TAU, [x, z] = spot(a, k), y = r === 0 ? o.y - 0.003 : r === 1 ? o.y - 0.001 : level + bedAt(k, home.depth) + (k < 0.97 ? (vnoise(x * 1.7 + 40, z * 1.7 + 40) - 0.5) * 0.16 * home.depth * Math.min(1, (1 - k) * 4) : 0); P.push(x, y, z); { const dx = x - o.x, dz = z - o.z, l = Math.hypot(dx, dz) || 1, down = (o.y - y) * 0.85; uv.push((x - dx / l * down) * 0.92, (z - dz / l * down) * 0.92); } if (r && i) { const q = r * (N + 1) + i; I.push(q - N - 2, q - N - 1, q, q - N - 2, q, q - 1); } } });
  { const c = P.length / 3; P.push(o.x, level + bedAt(0, home.depth), o.z); uv.push(o.x * 0.92, o.z * 0.92); for (let i = 1; i <= N; i++) { const q = (K.length - 1) * (N + 1) + i; I.push(q - 1, q, c); } }
  const flip = () => { for (let t = 0; t < I.length; t += 3) { const s = I[t + 1]; I[t + 1] = I[t + 2]; I[t + 2] = s; } }; { const [a, b, c] = [I[0], I[1], I[2]].map((q) => [P[q * 3], P[q * 3 + 1], P[q * 3 + 2]]), n = (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]); void n; }
  const bedGeo = new THREE.BufferGeometry(); bedGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(P), 3)); bedGeo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(uv), 2)); bedGeo.setIndex(I); bedGeo.computeVertexNormals(); { const n = bedGeo.attributes.normal; let up = 0; for (let i = 0; i < n.count; i++) up += n.getY(i); if (up < 0) { flip(); bedGeo.setIndex(I); bedGeo.computeVertexNormals(); } } home.mesh = { position: new Float32Array(P), index: new Uint32Array(I) };
  const bed = new (E.SOFT ? THREE.MeshLambertNodeMaterial : THREE.MeshStandardNodeMaterial)(); bed.name = 'pond bed';
  { const p = positionWorld, d = max(W.level.sub(p.y), 0), g = mix(texture(gravelOf(), p.xz.mul(0.92)), texture(gravelOf(), attribute('uv', 'vec2')), smoothstep(0.955, 0.87, normalWorld.y)), silt = smoothstep(0.25, 0.75, vnoiseNode(p.xz.mul(1.3)).mul(0.6).add(d.div(Math.max(0.2, home.depth)).mul(0.55))), mud = vec3(0.052, 0.05, 0.03), weed = vec3(0.035, 0.06, 0.02), c = mix(g.rgb.mul(0.8), mix(mud, weed, smoothstep(0.4, 0.7, vnoiseNode(p.xz.mul(2.6).add(7)))), silt.mul(0.72)), bank = smoothstep(0.03, -0.03, d.sub(0.02));
    bed.colorNode = mix(mix(c, vec3(0.07, 0.055, 0.035).mul(g.a.mul(0.6).add(0.5)), bank).mul(W.light(p)), vec3(0.45, 0.445, 0.435), U.clay); if (!E.SOFT) { bed.roughnessNode = float(0.72); bed.metalnessNode = float(0); }
    if (!low) { const h = g.a.mul(0.02).mul(float(1).sub(silt.mul(0.7))).mul(smoothstep(9, 2, positionView.z.negate())), px = dFdx(positionView), py = dFdy(positionView), n = normalView, r1 = cross(py, n), r2 = cross(n, px), det = dot(px, r1); bed.normalNode = normalize(abs(det).mul(n).sub(sign(det).mul(dFdx(h).mul(r1).add(dFdy(h).mul(r2))))); }
    if (low) bed.outputNode = vec4(W.seen(output.rgb, p), output.a); }
  put(bedGeo, bed, 'pond bed');

  // ---- the water
  { const Q = [o.x, level, o.z], J = [], dp = [level - (level + bedAt(0, home.depth))]; for (const [r, k] of [[0, 0.6], [1, 0.86], [2, 1.006]]) for (let i = 0; i <= N; i++) { const [x, z] = spot(i / N * TAU, k); Q.push(x, level, z); dp.push(-bedAt(Math.min(1, k), home.depth)); if (!i) continue; const q = 1 + r * (N + 1) + i; if (!r) J.push(0, q - 1, q); else J.push(q - N - 2, q - 1, q, q - N - 2, q, q - N - 1); }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(Q), 3)); geo.setAttribute('deep', new THREE.BufferAttribute(new Float32Array(dp), 1)); geo.setIndex(J); geo.computeVertexNormals(); if (geo.attributes.normal.getY(0) < 0) { for (let t = 0; t < J.length; t += 3) { const s = J[t + 1]; J[t + 1] = J[t + 2]; J[t + 2] = s; } geo.setIndex(J); geo.computeVertexNormals(); }
    const m = waterSkin(E, W, float(attribute('deep', 'float')));
    const w = put(geo, m, 'pond water'); w.renderOrder = 5; W.mesh = w; }

  // ---- lilies: leaves lie on the water and ride its rings
  const pads = []; for (let t = 0; t < 900 && pads.length < (o.lilies | 0); t++) { const near = pads.length && R() < 0.72 ? pads[Math.floor(R() * pads.length)] : null, a = R() * TAU, [x, z] = near ? [near[0] + Math.sin(a) * (near[2] + 0.14 + R() * 0.14), near[1] + Math.cos(a) * (near[2] + 0.14 + R() * 0.14)] : spot(a, 0.55 + 0.38 * R()), r = 0.085 + 0.09 * R(); if (home.room(x, z) < r + 0.03 || pads.some((p) => Math.hypot(p[0] - x, p[1] - z) < (p[2] + r) * 0.93)) continue; pads.push([x, z, r, R() * TAU, R()]); }
  if (pads.length) for (const flower of [false, true]) {
    const L = pads.filter((p) => (p[4] > 0.8) === flower); if (!L.length) continue; const src = lilyMesh(flower), g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(src.position, 3)); g.setAttribute('normal', new THREE.BufferAttribute(src.normal, 3)); g.setAttribute('color', new THREE.BufferAttribute(src.color, 3)); g.setIndex(new THREE.BufferAttribute(src.index, 1)); g.instanceCount = L.length; const at = new Float32Array(L.length * 4); L.forEach((p, i) => at.set([p[0], p[1], p[2] * 2, p[3]], i * 4));
    const A = bufferAttribute(new THREE.InstancedInterleavedBuffer(at, 4), 'vec4', 4, 0).setInstanced(true), p = attribute('position', 'vec3'), n = attribute('normal', 'vec3'), c = cos(A.w), s = sin(A.w), spin = (v) => vec3(v.x.mul(c).add(v.z.mul(s)), v.y, v.z.mul(c).sub(v.x.mul(s))), m = new (E.SOFT ? THREE.MeshLambertNodeMaterial : THREE.MeshStandardNodeMaterial)(); m.name = 'lilies'; m.side = THREE.DoubleSide;
    const ride = W.ring(A.xy), arm = spin(p.mul(A.z)); m.positionNode = vec3(A.x, W.level, A.y).add(arm).add(vec3(0, ride.x.add(ride.y.mul(arm.x)).add(ride.z.mul(arm.z)), 0));
    const own = varying(attribute('color', 'vec3')), nn = varying(spin(n)); m.colorNode = mix(own, vec3(0.45, 0.445, 0.435), U.clay); m.normalNode = transformNormalToView(normalize(nn)).mul(faceDirection); if (!E.SOFT) { m.roughnessNode = float(0.42); m.metalnessNode = float(0); } const M = put(g, m, 'lilies'); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(o.x, level, o.z), Math.hypot(o.size[0], o.size[1]) / 2 + 1); M.castShadow = true; M.renderOrder = 6; }

  scene.add(group); const V = { home, water: W, rings, pads, group, level, yaw: o.yaw || 0, ground: o.y, depth: home.depth, kind: 'pond', holds: (x, z) => home.room(x, z) > 0, surface: (x, z) => level + rings.at(x, z), stir: (x, z, s = 0.2, wide) => rings.stir(x, z, s, wide), update(dt) { if (dt > 0) rings.step(dt); W.update(); }, dispose() { group.removeFromParent(); for (const x of gone) x.dispose(); W.dispose(); } };
  void normalWorld; void min; void bool; void select; void step; void length; void Fn; return V;
}
// a soft noise from two sums of sines: enough to say where silt lies and where weed grows
const vnoiseNode = (q) => sin(q.x.mul(1.7).add(sin(q.y.mul(1.3)).mul(1.4))).mul(sin(q.y.mul(1.9).add(sin(q.x.mul(1.1).add(2)).mul(1.6)))).mul(0.32).add(sin(q.x.mul(4.3).add(q.y.mul(3.1)).add(sin(q.x.mul(2.7).sub(q.y.mul(3.7))).mul(1.2))).mul(0.18)).add(0.5);

// ---- the land left out where ponds lie: the ground's own material asks, for each point, whether it is inside one of up to eight outlines
const MOST = 8, TURN = 256; let cut = null;
export function cutGround(E, ponds) {
  // (where the grass is drawn as blades the ground wears a material of the meadow's, made from its own: that one is cut as well)
  const mat = E.three.mats?.ground, worn = mat && E.meadow?.wears?.(mat); if (!mat) return; const all = worn ? [mat, worn] : [mat], put = (node) => { for (const m of all) if ((m.maskNode || null) !== node) { m.maskNode = node; m.needsUpdate = true; } }; if (!ponds.length) { if (cut) { cut.many.value = 0; if (cut.mat === mat) put(null); } return; }      // (no pond, no hole: also in a ground that was dressed while there was one)
  if (!cut || cut.mat !== mat) { const data = new Float32Array(TURN * MOST), tex = new THREE.DataTexture(data, TURN, MOST, THREE.RedFormat, THREE.FloatType); tex.minFilter = tex.magFilter = THREE.NearestFilter; const at = Array.from({ length: MOST }, () => new THREE.Vector4(0, 0, 1, 0)), who = uniformArray(at, 'vec4'), many = uniform(0, 'int');
    const inside = Fn(() => { const hit = float(0).toVar(), p = positionWorld.xz; Loop({ start: int(0), end: many, type: 'int' }, ({ i }) => { const w = who.element(i), d = p.sub(w.xy), l = vec2(w.z.mul(d.x).sub(w.w.mul(d.y)), w.w.mul(d.x).add(w.z.mul(d.y))), a = fract(atan(l.x, l.y).div(TAU).add(1)).mul(TURN), k = a.floor(), row = float(i).add(0.5).div(MOST), r = mix(texture(tex, vec2(k.add(0.5).div(TURN), row)).level(0).r, texture(tex, vec2(k.add(1.5).div(TURN).fract(), row)).level(0).r, a.sub(k)); If(length(d).lessThan(r), () => { hit.assign(1); }); }); return hit; });
    cut = { mat, data, tex, at, many, node: inside().lessThan(0.5) }; }
  ponds.slice(0, MOST).forEach((P, j) => { const h = P.home, yaw = P.yaw || 0; for (let i = 0; i < TURN; i++) cut.data[j * TURN + i] = h.rim(i / TURN * TAU); cut.at[j].set(h.x, h.z, Math.cos(yaw), Math.sin(yaw)); }); cut.many.value = Math.min(MOST, ponds.length); cut.tex.needsUpdate = true;
  put(cut.node);
}

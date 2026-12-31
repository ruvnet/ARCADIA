// Grass as blades, and leaves: many small things drawn in a few calls.
//
// A blade is a narrow strip that tapers to a point; each stands where it was sown, as tall as it grew, leaning its own way. The GPU
// does the rest every frame: the curve of the blade, the wind passing over, the bend away from whoever walks through, and the
// light (taken from the baked light of the ground at its root, so a tuft under an eave is as dim as the earth it stands in).
// Blades are kept in squares four metres across so that whole squares out of view are never sent to be drawn, and a square far
// away is drawn with fewer, simpler blades.
//
//   const G = createBlades(E, { areas, heightAt, lightAt, avoid, surf, seed });     // sown here, once, the same every time
//   G.update(eye)        // each frame: which squares are near
//   G.count, G.squares, G.dispose()
import { THREE, TSL } from './lib.js';
const { Fn, float, vec3, uniform, attribute, mix, smoothstep, clamp, max, dot, sin, cos, pow, normalize, length, positionWorld, cameraPosition,
  transformNormalToView, varying, pmremTexture, roughness, positionViewDirection, normalView, cameraWorldMatrix, pow4, faceDirection, modelWorldMatrix, vec4 } = TSL;

// a blade's own shape: rows of two vertices from the root up, then the tip. position.x is the side (-1 | 1, 0 at the tip), position.y how far up (0..1)
function bladeGeometry(rows) {
  const pos = [], idx = [];
  for (let r = 0; r < rows; r++) pos.push(-1, r / rows, 0, 1, r / rows, 0);
  pos.push(0, 1, 0);
  for (let r = 0; r < rows - 1; r++) { const a = r * 2; idx.push(a, a + 1, a + 3, a, a + 3, a + 2); }
  idx.push((rows - 1) * 2, (rows - 1) * 2 + 1, rows * 2);
  return { position: new THREE.BufferAttribute(new Float32Array(pos), 3), index: new THREE.BufferAttribute(new Uint16Array(idx), 1), triangles: idx.length / 3 };
}
// Layer 3: drawn in the picture, left out of the pass that only measures it (render/pipeline.js): grass too far off for that to matter.
export const BEAUTY_ONLY = 3;
const mulberry = (a) => () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
// smooth lumps, for sowing in patches (the same on every machine)
const lump = (x, z, s) => { const h = (i, j) => { const n = Math.sin(i * 127.1 + j * 311.7 + s * 74.7) * 43758.5453; return n - Math.floor(n); }, i = Math.floor(x), j = Math.floor(z), u = x - i, v = z - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v); return (h(i, j) * (1 - a) + h(i + 1, j) * a) * (1 - b) + (h(i, j + 1) * (1 - a) + h(i + 1, j + 1) * a) * b; };

export function createBlades(E, o) {
  const { U } = E.three, SQUARE = 4, rand = mulberry(o.seed ?? 7), low = E.tier === 'low', thin = o.thin ?? (low ? 0.4 : 1);
  const lod = [bladeGeometry(low ? 2 : 4), bladeGeometry(2), bladeGeometry(1)], squares = new Map();
  // ---- sowing: area by area, in patches; nothing grows inside a thing, in standing water, or where it is told not to
  for (const a of o.areas || []) {
    const w = Math.abs(a.x1 - a.x0), d = Math.abs(a.z1 - a.z0), n = Math.round(w * d * a.density * thin), x0 = Math.min(a.x0, a.x1), z0 = Math.min(a.z0, a.z1), [h0, h1] = a.height || [0.2, 0.6];
    for (let i = 0; i < n; i++) {
      const x = x0 + rand() * w, z = z0 + rand() * d, patch = lump(x * 0.9, z * 0.9, 1) * 0.65 + lump(x * 3.1, z * 3.1, 2) * 0.35, keep = rand(), r1 = rand(), r2 = rand(), r3 = rand(), r4 = rand();
      if (keep > smoothstepJS(0.22, 0.62, patch) * 0.9 + 0.1) continue;
      if (o.avoid && o.avoid(x, z)) continue;
      const y = o.heightAt ? o.heightAt(x, z) : 0, uv = o.lightAt ? o.lightAt(x, z) : [0, 0], tall = (h0 + (h1 - h0) * r1 * r1) * (0.55 + 0.75 * patch);
      const key = Math.floor(x / SQUARE) + ',' + Math.floor(z / SQUARE); let s = squares.get(key); if (!s) squares.set(key, s = { a: [], b: [], c: [], lo: [1e9, 1e9, 1e9], hi: [-1e9, -1e9, -1e9] });
      s.a.push(x, y, z, tall); s.b.push(r2 * 6.2832, 0.25 + 0.6 * r3, r4, (a.width ?? 1) * (0.7 + 0.6 * r1)); s.c.push(uv[0], uv[1]);
      s.lo[0] = Math.min(s.lo[0], x); s.lo[1] = Math.min(s.lo[1], y); s.lo[2] = Math.min(s.lo[2], z); s.hi[0] = Math.max(s.hi[0], x); s.hi[1] = Math.max(s.hi[1], y + tall); s.hi[2] = Math.max(s.hi[2], z);
    }
  }

  // ---- the material: one for every blade there is
  const A = attribute('root', 'vec4'), B = attribute('grow', 'vec4'), C = attribute('lit', 'vec2'), P = attribute('position', 'vec3');
  const sway = uniform(1), push = uniform(1), tint = uniform(new THREE.Vector3(1, 1, 1));
  const shape = Fn(() => {
    const t = P.y, side = P.x, tall = A.w, yaw = B.x, bend = B.y, seed = B.z, wide = B.w;
    const face = vec3(cos(yaw), 0, sin(yaw)), across = vec3(face.z.negate(), 0, face.x);
    // wind: a slow swell that crosses the ground, a quicker shiver of the blade's own; more of both the higher up the blade
    const root = A.xyz, swell = sin(U.time.mul(0.9).add(root.x.mul(0.45)).add(root.z.mul(0.33))).mul(0.5).add(sin(U.time.mul(0.37).add(root.z.mul(0.11))).mul(0.5)), shiver = sin(U.time.mul(3.1).add(seed.mul(40)));
    const wind = vec3(0.8, 0, 0.45).mul(swell.mul(0.16).add(shiver.mul(0.035))).mul(U.wind).mul(sway);
    // whoever walks through parts it
    const away = root.xz.sub(U.hero.xz), far = length(away), shove = vec3(away.x, 0, away.y).div(max(far, 0.05)).mul(float(1).sub(smoothstep(0.25, 0.95, far))).mul(U.hero.w).mul(push).mul(0.55);
    const lean = face.mul(bend).add(wind).add(shove), reach = length(lean), k = t.mul(t);
    // the blade's spine: up, curving over the way it leans, never longer than it grew
    const up = max(float(1).sub(reach.mul(reach).mul(k).mul(0.5)), 0.2), spine = root.add(vec3(0, tall.mul(t).mul(up), 0)).add(lean.mul(tall).mul(k));
    const width = wide.mul(0.011).mul(float(1).sub(t.mul(0.85))).mul(tall.mul(0.9).add(0.55));
    return spine.add(across.mul(side).mul(width));
  });
  const facing = Fn(() => {      // which way a blade's surface faces: its own flat, tipped back as it curves over, and softened towards the sky so a tuft shades as a mass
    const yaw = B.x, face = vec3(cos(yaw), 0, sin(yaw)), t = P.y;
    return normalize(mix(vec3(face.x, 0.35, face.z).add(vec3(0, t.mul(B.y).mul(1.4), 0)), vec3(0, 1, 0), 0.55));
  });
  const mat = new THREE.MeshStandardNodeMaterial(); mat.name = 'blades'; mat.side = THREE.DoubleSide;
  mat.positionNode = shape();
  const t = varying(P.y), seed = varying(B.z), nrm = varying(facing());
  const young = vec3(0.145, 0.235, 0.040), old = vec3(0.048, 0.092, 0.024), dry = vec3(0.300, 0.260, 0.095);
  const hue = mix(mix(old, young, smoothstep(0.1, 0.95, t)), dry, smoothstep(0.82, 1.0, seed).mul(0.55).add(smoothstep(0.7, 1.0, t).mul(0.18)));
  mat.colorNode = mix(hue.mul(seed.mul(0.5).add(0.75)).mul(tint).mul(smoothstep(-0.25, 0.55, t).mul(0.75).add(0.25)), vec3(0.45, 0.445, 0.435), U.clay);      // dark down in the tuft, where blades hide one another
  mat.roughnessNode = mix(float(0.62), float(0.85), U.clay); mat.metalnessNode = float(0);
  mat.normalNode = transformNormalToView(nrm).mul(faceDirection);
  // light through a blade: seen against the key, it glows in its own colour
  const toEye = normalize(cameraPosition.sub(positionWorld));
  mat.emissiveNode = hue.mul(U.sunColor).mul(pow(max(dot(toEye.negate(), U.sunDir), 0), 3)).mul(0.16).mul(smoothstep(0.15, 0.9, t)).mul(float(1).sub(U.clay));
  if (o.surf) {      // lit by the ground it stands in (render/surfaces.js: the stored light at the root's place in the lightmap)
    const stored = varying(o.surf.storedAt(C));
    let r = positionViewDirection.negate().reflect(normalView); r = pow4(roughness).mix(r, normalView).normalize().transformDirection(cameraWorldMatrix);
    const light = o.surf.baked(stored.rgb.mul(Math.PI).mul(smoothstep(-0.4, 0.8, t).mul(0.6).add(0.4)), o.surf.env ? pmremTexture(o.surf.env, r, roughness).mul(o.surf.rig.sky).mul(clamp(stored.a.div(o.surf.rig.open), 0.04, 1)).mul(0.6) : vec3(0));
    mat.setupEnvironment = () => light;
  }

  // ---- squares: each drawn at one of three levels of detail
  const meshes = [], group = new THREE.Group(); group.name = 'blades'; let count = 0;
  for (const s of squares.values()) {
    const n = s.a.length / 4; count += n;
    const ia = new THREE.InstancedBufferAttribute(new Float32Array(s.a), 4), ib = new THREE.InstancedBufferAttribute(new Float32Array(s.b), 4), ic = new THREE.InstancedBufferAttribute(new Float32Array(s.c), 2);
    const centre = new THREE.Vector3((s.lo[0] + s.hi[0]) / 2, (s.lo[1] + s.hi[1]) / 2, (s.lo[2] + s.hi[2]) / 2), radius = Math.hypot(s.hi[0] - s.lo[0], s.hi[1] - s.lo[1], s.hi[2] - s.lo[2]) / 2 + 0.6, levels = [];
    for (const L of lod) {
      const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', L.position); g.setIndex(L.index); g.setAttribute('root', ia); g.setAttribute('grow', ib); g.setAttribute('lit', ic); g.instanceCount = n;
      g.boundingSphere = new THREE.Sphere(centre, radius); g.boundingBox = new THREE.Box3(new THREE.Vector3(...s.lo), new THREE.Vector3(...s.hi));
      const m = new THREE.Mesh(g, mat); m.castShadow = false; m.receiveShadow = true; m.matrixAutoUpdate = false; m.visible = false; m.userData.unmirrored = true; if (L === lod[2]) m.layers.set(BEAUTY_ONLY); group.add(m); levels.push(m);
    }
    meshes.push({ centre, n, levels, now: -1 });
  }
  const G = { group, count, squares: meshes.length, material: mat, sway, push, tint, drawn: 0, triangles: 0 };
  // which level each square is drawn at: whole near by, simpler and fewer further off (the blades of a square are in no order, so any first part of them is a fair sample)
  const NEAR = o.near ?? 8, MID = o.mid ?? 17, FAR = o.far ?? 38;
  G.update = (eye) => {
    let drawn = 0, tris = 0;
    for (const s of meshes) {
      const d = Math.hypot(s.centre.x - eye[0], s.centre.y - eye[1], s.centre.z - eye[2]), level = d < NEAR ? 0 : d < MID ? 1 : d < FAR ? 2 : -1;
      if (level !== s.now) { for (let i = 0; i < 3; i++) s.levels[i].visible = i === level; s.now = level; if (level >= 0) s.levels[level].geometry.instanceCount = Math.max(1, Math.round(s.n * (level === 0 ? 1 : level === 1 ? 0.7 : 0.4))); }
      if (level >= 0) { const c = s.levels[level].geometry.instanceCount; drawn += c; tris += c * lod[level].triangles; }
    }
    G.drawn = drawn; G.triangles = tris;
  };
  G.dispose = () => { for (const s of meshes) for (const m of s.levels) m.geometry.dispose(); mat.dispose(); group.removeFromParent(); };
  return G;
}
function smoothstepJS(a, b, x) { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); }

// Leaves: the crowns of trees as many small flat leaves hung in a few rounded masses (blobs: [{ center, radii, seed }]), thickest
// towards the outside where the light is. Each mass is one draw, and is not sent at all when it is out of view.
//   const L = createLeaves(E, { blobs, each: 1300, surf });   L.group, L.count
export function createLeaves(E, o) {
  const { U } = E.three, low = E.tier === 'low', each = Math.round((o.each ?? 1300) * (low ? 0.45 : 1));
  // a leaf: a long diamond (4 vertices, 2 triangles)
  const P = new Float32Array([0, 0, 0, -0.42, 0.45, 0, 0.42, 0.45, 0, 0, 1, 0]), I = new Uint16Array([0, 2, 1, 1, 2, 3]);
  // (and a climber's leaf, seen from an arm's length: three lobes about a middle that is a little sunk, six triangles)
  const PL = new Float32Array([0, 0, 0, 0.5, 0.4, 0, 0.19, 0.56, 0, 0, 1, 0, -0.19, 0.56, 0, -0.5, 0.4, 0, 0, 0.42, -0.07]), IL = new Uint16Array([6, 0, 1, 6, 1, 2, 6, 2, 3, 6, 3, 4, 6, 4, 5, 6, 5, 0]);
  const A = attribute('root', 'vec4'), B = attribute('grow', 'vec4'), V = attribute('position', 'vec3');
  const mat = new THREE.MeshStandardNodeMaterial(); mat.name = 'leaves'; mat.side = THREE.DoubleSide;
  // each leaf turned its own way (two angles and a spin, from its numbers), stirred by the wind
  const frame = () => {
    const yaw = B.x, tilt = B.y.add(sin(U.time.mul(1.3).add(B.z.mul(50))).mul(0.12).mul(U.wind)), fwd = vec3(cos(yaw).mul(cos(tilt)), sin(tilt), sin(yaw).mul(cos(tilt))), side = normalize(vec3(fwd.z.negate(), 0, fwd.x)), up = normalize(side.cross(fwd).negate());
    return { fwd, side, up };
  };
  // (a leaf right before the camera would hide everything: it is drawn smaller the nearer it hangs, and not at all at arm's length)
  mat.positionNode = Fn(() => { const f = frame(), s = A.w.mul(smoothstep(0.9, 2.1, length(cameraPosition.sub(modelWorldMatrix.mul(vec4(A.xyz, 1)).xyz)))), drift = vec3(sin(U.time.mul(0.7).add(A.x.mul(0.3))), 0, cos(U.time.mul(0.55).add(A.z.mul(0.27)))).mul(0.035).mul(U.wind); return A.xyz.add(drift).add(f.side.mul(V.x).add(f.fwd.mul(V.y)).add(f.up.mul(V.z)).mul(s)); })();
  const seed = varying(B.z), nrm = varying(frame().up);
  const green = mix(vec3(0.022, 0.048, 0.016), vec3(0.060, 0.105, 0.026), seed);
  mat.colorNode = mix(green.mul(B.w), vec3(0.45, 0.445, 0.435), U.clay); mat.roughnessNode = float(0.6); mat.metalnessNode = float(0);
  mat.normalNode = transformNormalToView(nrm).mul(faceDirection);
  // seen from underneath a leaf is lit through: by the sky above it, and brightly where the key comes through
  const toEye = normalize(cameraPosition.sub(positionWorld)), under = clamp(nrm.y.mul(faceDirection).negate(), 0, 1);
  mat.emissiveNode = green.mul(2.2).mul(vec3(0.75, 0.95, 0.5)).mul(under.mul(0.10).mul(o.surf ? o.surf.rig.sky : 0.45).add(U.sunColor.mul(pow(max(dot(toEye.negate(), U.sunDir), 0), 2)).mul(0.05))).mul(float(1).sub(U.clay));
  // Leaves are on no lightmap. Each mass is lit by the light in mid-air where it hangs (o.ambientAt: the sky's share there, as
  // radiance off a white surface for a sky of strength one), in place of the open sky's: ivy in a lane is in the lane's shade.
  if (o.surf && o.ambientAt) {
    const lit = varying(attribute('lit', 'vec3')), open = dot(lit, vec3(0.2126, 0.7152, 0.0722)).div(o.surf.rig.open).clamp(0.04, 1);
    let r = positionViewDirection.negate().reflect(normalView); r = pow4(roughness).mix(r, normalView).normalize().transformDirection(cameraWorldMatrix);
    const light = o.surf.baked(lit.mul(o.surf.rig.sky).mul(Math.PI), o.surf.env ? pmremTexture(o.surf.env, r, roughness).mul(o.surf.rig.sky).mul(open).mul(0.5) : vec3(0));
    mat.setupEnvironment = () => light;
  }
  const group = new THREE.Group(); group.name = 'leaves'; let count = 0;
  for (const b of o.blobs || []) {
    const n = Math.round((b.each ?? o.each ?? 1300) * (low ? 0.45 : 1)), size = b.size ?? 1;      // (a mass can ask for its own number of leaves and their size: ivy is many small ones)
    const rand = mulberry(b.seed ?? 1), a = new Float32Array(n * 4), g2 = new Float32Array(n * 4), c = b.center, r = b.radii;
    for (let i = 0; i < n; i++) {
      // a point in the mass, pushed towards its skin; fewer on the underside, where no light comes
      let x, y, z, d; do { x = rand() * 2 - 1; y = rand() * 2 - 1; z = rand() * 2 - 1; d = Math.hypot(x, y, z); } while (d > 1 || d < 0.05 || (y < -0.3 && rand() < 0.5)); const k = Math.pow(d, 0.35) / d;
      a[i * 4] = c[0] + x * k * r[0]; a[i * 4 + 1] = c[1] + y * k * r[1]; a[i * 4 + 2] = c[2] + z * k * r[2]; a[i * 4 + 3] = (0.16 + 0.2 * rand()) * size;
      // a crown's leaves turn every way; a climber's hang tip down, their faces turned out from what they climb
      if (b.hang) { g2[i * 4] = Math.atan2(z / (r[2] * r[2]), x / (r[0] * r[0])) + (rand() - 0.5) * 1.3; g2[i * 4 + 1] = -1.15 + (rand() - 0.5) * 0.9; }
      else { g2[i * 4] = rand() * 6.2832; g2[i * 4 + 1] = (rand() - 0.5) * 1.5; }
      g2[i * 4 + 2] = rand(); g2[i * 4 + 3] = (0.55 + 0.7 * Math.pow(d, 2)) * (b.tone ?? 1);      // (darker inside the mass)
    }
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(b.hang && !low ? PL : P, 3)); g.setIndex(new THREE.BufferAttribute(b.hang && !low ? IL : I, 1)); g.setAttribute('root', new THREE.InstancedBufferAttribute(a, 4)); g.setAttribute('grow', new THREE.InstancedBufferAttribute(g2, 4)); g.instanceCount = n;
    if (o.surf && o.ambientAt) { const am = o.ambientAt(c) || [0.25, 0.27, 0.3], l3 = new Float32Array(n * 3); for (let i = 0; i < n; i++) { l3[i * 3] = am[0]; l3[i * 3 + 1] = am[1]; l3[i * 3 + 2] = am[2]; } g.setAttribute('lit', new THREE.InstancedBufferAttribute(l3, 3)); }
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(c[0], c[1], c[2]), Math.max(r[0], r[1], r[2]) + 0.4);
    const m = new THREE.Mesh(g, mat); m.castShadow = false; m.receiveShadow = true; m.matrixAutoUpdate = false; m.userData.unmirrored = true; group.add(m); count += n;
    // its shadow is thrown by a twin that only the key light sees
    if (!low && b.shadow !== false) { const twin = new THREE.Mesh(g, mat); twin.castShadow = true; twin.receiveShadow = false; twin.matrixAutoUpdate = false; twin.layers.set(o.shadowLayer ?? 4); group.add(twin); }
  }
  return { group, count, material: mat, dispose() { for (const m of group.children) m.geometry.dispose(); mat.dispose(); group.removeFromParent(); } };      // (a twin shares its mass's geometry: disposing twice is harmless)
}

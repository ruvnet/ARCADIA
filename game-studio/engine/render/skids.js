// The marks that tyres leave: dark rubber where one slides on a hard road, a paler track where one runs through grass or gravel. One long strip of pieces for every
// wheel of every car, in one sheet that is written round and round: the oldest go as new ones come. Drawn in one go.
//   const K = createSkids(E, world);     K.mark(key, W, width, dt)      once a frame for each wheel (W: play/car.js wheels[i]: where it touches, how the ground lies there, how it slides, what it stands on)
//   K.step()     what was written is sent to the card      K.clear()      K.count: pieces drawn
import { THREE, TSL } from './lib.js';
const { attribute, vec3, float, uniform, varying, positionView, smoothstep, exp, abs, clamp, mix } = TSL;
const PIECES = 1400, STEP = 0.28, SEEN = 95;      // how many are kept; how long each is, in metres; how far off they have faded

export function createSkids(E, world) {
  const K = { count: 0 }, last = new Map(), fog = uniform(0); let mesh = null, P = null, F = null, at = 0, dirty = false;
  const build = () => {
    const g = new THREE.BufferGeometry(); P = new Float32Array(PIECES * 12); F = new Float32Array(PIECES * 16); const I = new Uint16Array(PIECES * 6); for (let i = 0; i < PIECES; i++) { const v = i * 4; I.set([v, v + 2, v + 1, v + 1, v + 2, v + 3], i * 6); }
    const pos = new THREE.BufferAttribute(P, 3), how = new THREE.BufferAttribute(F, 4); pos.setUsage(THREE.DynamicDrawUsage); how.setUsage(THREE.DynamicDrawUsage); g.setAttribute('position', pos); g.setAttribute('skid', how); g.setIndex(new THREE.BufferAttribute(I, 1));      // skid: how strong, which side of the strip (-1..1), rubber (0) or earth (1), spare
    const m = new THREE.MeshBasicNodeMaterial(); m.name = 'skids'; m.transparent = true; m.depthWrite = false; m.fog = false; m.toneMapped = false; m.side = THREE.DoubleSide; m.polygonOffset = true; m.polygonOffsetFactor = -2; m.polygonOffsetUnits = -4;
    const a = varying(attribute('skid', 'vec4'), 'vSkid'), z = positionView.length(); const snow = smoothstep(1.4, 1.6, a.z), earth = a.z.mul(snow.oneMinus()); m.colorNode = mix(vec3(0.012, 0.011, 0.010).add(vec3(0.05, 0.038, 0.024).mul(earth)), vec3(0.085, 0.125, 0.21), snow);      // (2: a groove in snow: the blue shade of its own wall)
    m.opacityNode = clamp(a.x, 0, 1).mul(smoothstep(1, 0.72, abs(a.y))).mul(mix(float(0.72).sub(earth.mul(0.3)), float(0.26).add(a.y.mul(a.w).mul(0.20)), snow)).mul(smoothstep(SEEN, SEEN * 0.55, z.mul(snow.mul(0.6).oneMinus()))).mul(exp(z.mul(fog).mul(z.mul(fog)).negate()));
    mesh = new THREE.Mesh(g, m); mesh.name = 'skids'; mesh.frustumCulled = false; mesh.castShadow = mesh.receiveShadow = false; mesh.renderOrder = -6; mesh.matrixAutoUpdate = false; mesh.userData.keep = true; mesh.visible = false; world.add(mesh);
  };
  K.mark = (key, W, wide) => {
    const white = !!W.on?.groove, loose = !!W.on?.loose, how = !W.contact ? 0 : white ? clampN(0.65 + W.skid * 0.35, 0, 1) : loose ? clampN(W.skid * 0.8 + 0.22, 0, 0.8) : W.skid > 0.12 ? clampN(W.skid * 1.25, 0, 1) : 0, L = last.get(key);
    if (how <= 0) { if (L) last.delete(key); return; }
    if (!L) { last.set(key, { x: W.x, y: W.y, z: W.z, a: 0, lx: null }); return; } const dx = W.x - L.x, dz = W.z - L.z, d = Math.hypot(dx, dz); if (d < (white ? STEP * 2.2 : STEP)) return; if (d > 4) { last.delete(key); return; }
    if (!mesh) build(); const h = wide / 2, sx = -dz / d * h, sz = dx / d * h, up = (x, z) => -(W.nx * x + W.nz * z) / Math.max(0.3, W.ny), rise = W.lift || 0.014, y = W.y + rise, dark = white ? clampN((-dz * (W.on.sun?.[0] || 0) + dx * (W.on.sun?.[1] || 0)) / d, -1, 1) : 0, bl = [W.x - sx, y + up(-sx, -sz), W.z - sz], br = [W.x + sx, y + up(sx, sz), W.z + sz];
    const al = L.l || [L.x - sx, L.y + rise, L.z - sz], ar = L.r || [L.x + sx, L.y + rise, L.z + sz], o = at * 12, q = at * 16, e = white ? 2 : loose ? 1 : 0;
    P.set(al, o); P.set(ar, o + 3); P.set(bl, o + 6); P.set(br, o + 9); F.set([L.a, -1, e, dark, L.a, 1, e, dark, how, -1, e, dark, how, 1, e, dark], q); at = (at + 1) % PIECES; K.count = Math.min(PIECES, K.count + 1); dirty = true; L.x = W.x; L.y = W.y; L.z = W.z; L.l = bl; L.r = br; L.a = how;
  };
  K.step = () => { if (!mesh) return; fog.value = E.tech.on('fog') ? E.look.fog || 0 : 0; mesh.visible = K.count > 0; if (!dirty) return; dirty = false; const g = mesh.geometry; g.getAttribute('position').needsUpdate = true; g.getAttribute('skid').needsUpdate = true; g.setDrawRange(0, K.count * 6); };
  K.clear = () => { last.clear(); at = 0; K.count = 0; if (mesh) mesh.visible = false; };
  return K;
}
const clampN = (v, a, b) => (v < a ? a : v > b ? b : v);

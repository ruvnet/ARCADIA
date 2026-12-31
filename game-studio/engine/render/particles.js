// Specks in the picture: smoke, sparks, rain, petals (recipes: ../parts/recipe.js; how they move: ../parts/sim.js, and particles-gpu.js on the graphics card).
//
//   E.parts = createParticles(E)
//   const e = E.parts.add(recipe, { at: [x, y, z], q, k: 1, amount: 1, seed });      it goes on until e.remove()      e.on = false lets what is out finish
//     e.at, e.q, e.vel, e.k, e.amount, e.tint may be changed at any time      e.throw(n)  as many more at once      e.stop()  ends, and is gone when the last speck is
//   E.parts.burst(recipe, at, { k, tint, vel, q, amount })      once: sparks, a splash      E.parts.air(layers | null)  the weather
//   E.parts.step(dt)  E.parts.draw()  each frame      E.parts.stats -> { specks, cards, emitters, card (specks moved by the graphics card) }
//
// Cards (see atlas.js) lie in one list, sorted from the far ones to the near and drawn in one go: smoke hides what is behind it, a flame only adds its light,
// and both can be in one draw because colour is laid on already weighed by its cover. They are lit where their corners are: the sun, by which side of the
// little cloud it stands on; the sky, from the same picture everything else is lit by; the four nearest lamps. Small meshes (petals, leaves) are lit alike.
//
// Where a card meets a wall or a floor it fades out before it gets there. With a graphics card to spare the depth of the picture is asked (after Lorach's
// soft particles, 2007); a phone does without: there no speck grows larger than the room it stands in.
//
// On High the picture is smoothed over time, and gives what has just appeared a twentieth of its weight: rain would vanish. So there the specks are a
// picture of their own, laid on after that step (pipeline.js, 4c). Below High they stand in the scene like everything else.
import { THREE, TSL } from './lib.js';
import { compile, LOOKS, isMesh, N as NUM } from '../parts/recipe.js';
import { RECIPES } from '../parts/recipes.js';
import { createPool, CARD, MESH } from '../parts/sim.js';
import { paintBySteps, COLS, ROWS, CELLS } from '../parts/atlas.js';
import { BITS } from '../parts/bits.js';
import { createCover } from '../parts/cover.js';
import { createCardPool } from './particles-gpu.js';
const { float, vec2, vec3, vec4, uniform, uniformArray, attribute, bufferAttribute, varying, texture, mix, smoothstep, clamp, floor, fract, max, min, abs, dot, cross, normalize, length, sin, cos, pow, step, select, mod,
  cameraPosition, cameraWorldMatrix, cameraViewMatrix, cameraProjectionMatrix, cameraNear, cameraFar, screenUV, viewportDepthTexture, perspectiveDepthToViewZ, pmremTexture, frontFacing } = TSL;

const SHARE = { minimal: 0.18, low: 0.36, medium: 0.7, high: 1, ultra: 1 }, MOST = { minimal: 900, low: 4000, medium: 9000, high: 12000, ultra: 16000 }, MANY = { medium: 1, high: 2, ultra: 3 };      // how much of a recipe's numbers a device is given; how many specks the processor moves at most; and by how much the weather is thicker where the graphics card moves it
const LAMPS = 4;

export function createParticles(E) {
  const { U, sky, renderer } = E.three, V = { list: [], weather: [], spare: 0, early: new Map(), stats: { specks: 0, cards: 0, meshes: 0, card: 0, emitters: 0, ms: 0 }, group: new THREE.Group(), scene: new THREE.Scene(), cover: null, ready: false, apart: false };
  V.group.name = 'specks'; V.scene.name = 'specks'; E.three.scene.add(V.group); let serial = 1, acc = 0, sheets = null, painting = null, wet = [];
  const tier = () => E.tier, share = () => SHARE[tier()] ?? 0.5, may = (id) => !E.tech || E.tech.on(id), compute = () => E.backend === 'webgpu' && !E.SOFT && MANY[tier()] > 0 && V.compute !== false;

  // ------------------------------------------------------------------------------------------------ the light they are in
  const L = { air: uniform(new THREE.Vector3(1, 1, 1)), up: uniform(new THREE.Vector3()), low: uniform(new THREE.Vector3()), env: uniform(1), pos: Array.from({ length: LAMPS }, () => new THREE.Vector4(0, -1e4, 0, 1)), col: Array.from({ length: LAMPS }, () => new THREE.Vector4()) };
  const lampPos = uniformArray(L.pos, 'vec4'), lampCol = uniformArray(L.col, 'vec4'), skies = [];
  // light coming from the way n, off something white: what the sky's picture says for the roughest of surfaces; on a processor the plain light from above and below
  const skyFrom = (n) => { if (E.SOFT) return mix(L.low, L.up, n.y.mul(0.5).add(0.5)); const p = pmremTexture(E.three.scene.environment, n, float(1)); skies.push(p); return p.mul(L.env); };
  const lampsAt = (p, n) => { let sum = vec3(0); for (let i = 0; i < LAMPS; i++) { const q = lampPos.element(i), v = q.xyz.sub(p), d2 = max(dot(v, v), 0.02), r = d2.div(q.w.mul(q.w)), w = clamp(float(1).sub(r.mul(r)), 0, 1), face = n ? max(dot(n, v.div(d2.sqrt())).mul(0.7).add(0.3), 0) : float(0.62); sum = sum.add(lampCol.element(i).xyz.mul(face).mul(w.mul(w)).div(d2)); } return sum.div(Math.PI); };
  // (the few lights that are lit just now: whatever render/lamps.js, a baked place or the lantern somebody carries has put into the scene)
  const near = []; function lights(eye) {
    near.length = 0; const look = (o) => { if (o.isPointLight && o.visible && o.intensity > 0.01) near.push(o); }; for (const o of E.three.scene.children) { look(o); if (o.name === 'lamps') o.children.forEach(look); } for (const e of E.entities) if (e.live?.group) e.live.group.children.forEach(look);
    const p = new THREE.Vector3(), far = new Map(near.map((l) => { l.getWorldPosition(p); return [l, [p.x, p.y, p.z, Math.hypot(p.x - eye[0], p.y - eye[1], p.z - eye[2]) - (l.distance || 20)]]; })); near.sort((a, b) => far.get(a)[3] - far.get(b)[3]);
    for (let i = 0; i < LAMPS; i++) { const l = near[i], c = L.col[i], q = L.pos[i]; if (!l) { c.set(0, 0, 0, 0); continue; } const w = far.get(l); q.set(w[0], w[1], w[2], l.distance || 20); c.set(l.color.r * l.intensity, l.color.g * l.intensity, l.color.b * l.intensity, 0); }
  }
  const hides = (p) => (sky.air ? sky.air.hides(p) : float(0)), haze = (d) => (sky.air ? sky.air.colour(d) : vec3(0));      // the air between (render/sky.js), worked out once a corner

  // ------------------------------------------------------------------------------------------------ what they are drawn with
  // the depth of what stands behind: in the scene, a copy of it as drawn so far; in the picture of their own, the lit scene's (then it also says what hides them)
  const solidAt = (o) => (o.depth ? perspectiveDepthToViewZ(o.depth.sample(screenUV).r, cameraNear, cameraFar) : o.soft ? perspectiveDepthToViewZ(viewportDepthTexture(screenUV), cameraNear, cameraFar) : null);
  const laid = (m) => { m.transparent = true; m.depthWrite = false; m.blending = THREE.CustomBlending; m.blendEquation = THREE.AddEquation; m.blendSrc = THREE.OneFactor; m.blendDst = THREE.OneMinusSrcAlphaFactor; m.fog = false; m.side = THREE.DoubleSide; m.forceSinglePass = true; return m; };      // (colour comes weighed by its cover: a card that only adds light has none)
  function cardMaterial(src, o) {
    const m = laid(new THREE.NodeMaterial()), [a, b, c, d] = src, p = attribute('position', 'vec3').xy; m.name = 'specks, cards'; m.depthTest = !o.depth;
    const at = a.xyz, size = a.w, toEye = cameraPosition.sub(at), far = length(toEye), to = toEye.div(max(far, 1e-4)), right = cameraWorldMatrix.mul(vec4(1, 0, 0, 0)).xyz, up = cameraWorldMatrix.mul(vec4(0, 1, 0, 0)).xyz, cell = floor(d.x.add(0.5));
    // three ways to stand: facing the eye, turned by its own turn; drawn out along its way; lying on the water
    const long = length(b.xyz), way = b.xyz.div(max(long, 1e-5)), across = normalize(cross(way, to).add(right.mul(1e-3))), cs = cos(b.w), sn = sin(b.w), q = vec2(p.x.mul(cs).sub(p.y.mul(sn)), p.x.mul(sn).add(p.y.mul(cs))), flat = float(1).sub(step(0.5, abs(cell.sub(CELLS.ring[0])))), drawn = step(1e-4, long);
    const facing = right.mul(q.x).add(up.mul(q.y)).mul(size.mul(0.5)), run = across.mul(p.x.mul(size).mul(0.5)).add(way.mul(p.y.mul(size.add(long)).mul(0.5))), level = vec3(p.x, 0, p.y.negate()).mul(size.mul(0.5)).add(vec3(0, 0.008, 0)), off = mix(mix(facing, run, drawn), level, flat), world = at.add(off), view = cameraViewMatrix.mul(vec4(world, 1));
    m.vertexNode = cameraProjectionMatrix.mul(view);
    const uv = varying(vec2(mod(cell, COLS).add(p.x.mul(0.5).add(0.5)), floor(cell.div(COLS)).add(float(0.5).sub(p.y.mul(0.5)))).div(vec2(COLS, ROWS))), ink = varying(c), nature = varying(vec4(d.x, d.y, d.z, far.div(smoothstep(4, 12, long.div(max(size, 1e-4))).mul(2.2).add(1)))), pack = fract(d.w), soft = varying(floor(d.w).div(64)), z = varying(view.z);
    // the light, a corner: how the sun lies on the card (its share from each of six sides), the sky from above, round about and below, the lamps
    const lit = step(0.25, pack), sun = clamp(pack.sub(0.5).mul(2), 0, 1), ax = mix(right.mul(cs).add(up.mul(sn)), across, drawn), ay = mix(up.mul(cs).sub(right.mul(sn)), way, drawn), s = vec3(dot(U.sunDir, ax), dot(U.sunDir, ay), dot(U.sunDir, to)), six = varying(s), glare = pow(max(dot(to.negate(), U.sunDir), 0), 8).mul(1.7).add(1), sunny = varying(U.sunColor.mul(sun.mul(glare).div(Math.PI)));
    const overhead = varying(skyFrom(vec3(0, 1, 0))), round = varying(skyFrom(normalize(vec3(to.x, 0.12, to.z)))), under = varying(skyFrom(vec3(0, -1, 0))), lamps = varying(lampsAt(at)), isLit = varying(lit), gone = varying(hides(at)), air = varying(haze(to.negate()));
    const A = texture(sheets.a, uv), B = texture(sheets.b, uv), w = six.mul(six), side = (v, pos, neg) => mix(neg, pos, smoothstep(-0.12, 0.12, v)), sunShare = side(six.x, A.r, A.g).mul(w.x).add(side(six.y, A.b, B.r).mul(w.y)).add(side(six.z, B.g, B.b).mul(w.z));
    const ambient = overhead.mul(A.b).mul(0.42).add(under.mul(B.r).mul(0.2)).add(round.mul(A.r.add(A.g).add(B.g)).mul(0.127)).mul(1.15), light = mix(vec3(1), sunny.mul(sunShare).mul(1.25).add(ambient).add(lamps), isLit);
    // coming apart with age: what is thin goes first, along its own grain
    const wear = nature.y, whole = smoothstep(wear.mul(1.2).sub(0.62), wear.mul(1.2).add(0.26), B.a.mul(0.7).add(A.a.mul(0.5))), flame = step(CELLS.flame[0] - 0.5, nature.x).mul(step(nature.x, CELLS.flame[0] + CELLS.flame[1] - 0.5)).add(step(abs(nature.x.sub(CELLS.taper[0])), 0.5));
    let cover = A.a.mul(ink.a).mul(mix(float(1), whole, step(0.001, wear))); const solid = solidAt(o), gap = solid ? z.sub(solid) : null;      // (gap: metres of air between the speck and what is behind it)
    if (gap) cover = cover.mul(select(soft.greaterThan(0.004), smoothstep(0, max(soft, 0.004), gap), o.depth ? step(0, gap) : float(1)));
    cover = cover.mul(smoothstep(0.12, 0.7, nature.w));      // and none right before the eye
    const heat = A.r, fire = mix(ink.rgb.mul(vec3(0.8, 0.46, 0.2)), mix(ink.rgb, ink.rgb.mul(vec3(1.15, 1.5, 1.3)), smoothstep(0.45, 1, heat)), smoothstep(0.02, 0.5, heat)).mul(heat.mul(1.15).add(0.12)), col = mix(ink.rgb.mul(light), fire, flame);
    const thin = nature.z.oneMinus(), out = mix(col, air.mul(thin), gone).mul(cover);      // (through haze a light is dimmed and a thing goes over to the haze's colour)
    m.fragmentNode = vec4(mix(out, vec3(0.45, 0.445, 0.435).mul(cover), U.clay), cover.mul(thin)); return m;
  }
  // small meshes: turned by their own four numbers; lit on both sides, and through, as a petal is
  function bitMaterial(src, o) {
    const m = new THREE.NodeMaterial(), [a, b, c] = src, p = attribute('position', 'vec3'), n0 = attribute('normal', 'vec3'), own = attribute('color', 'vec3'), flap = attribute('flap', 'float'); m.name = 'specks, meshes'; m.side = THREE.DoubleSide; m.fog = false; m.depthTest = true; m.depthWrite = true;
    const spun = (v) => { const t = cross(b.xyz, v).mul(2); return v.add(t.mul(b.w)).add(cross(b.xyz, t)); }, beat = sin(U.time.mul(38).add(a.x.mul(9)).add(a.z.mul(7))).mul(0.95).add(0.35), wing = vec3(p.x.mul(mix(float(1), cos(beat), step(0.01, abs(flap)))), p.y.add(abs(p.x).mul(sin(beat)).mul(step(0.01, abs(flap)))), p.z);
    const world = a.xyz.add(spun(wing.mul(a.w))), view = cameraViewMatrix.mul(vec4(world, 1)); m.vertexNode = cameraProjectionMatrix.mul(view);
    const n = varying(spun(n0)), look = normalize(cameraPosition.sub(a.xyz)), tint = varying(c.rgb.mul(own)), above = varying(skyFrom(vec3(0, 1, 0))), below = varying(skyFrom(vec3(0, -1, 0))), lamps = varying(lampsAt(a.xyz, null)), gone = varying(hides(a.xyz)), air = varying(haze(look.negate())), z = varying(view.z), sun = varying(c.w);
    const N = normalize(n).mul(select(frontFacing, 1, -1)), facing = dot(N, U.sunDir), light = U.sunColor.div(Math.PI).mul(sun).mul(max(facing, 0).add(max(facing.negate(), 0).mul(0.55))).add(mix(below, above, N.y.mul(0.5).add(0.5))).add(lamps), solid = o.depth ? solidAt(o) : null;
    let out = mix(mix(tint, vec3(0.45, 0.445, 0.435), U.clay).mul(light), air, gone); if (solid) m.maskNode = z.sub(solid).greaterThan(-0.002); m.fragmentNode = vec4(out, 1); return m;
  }

  // ------------------------------------------------------------------------------------------------ the lists that are handed to the graphics card
  const quad = () => { const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.instanceCount = 0; return g; };
  const bit = (look) => { const b = BITS[look](), g = new THREE.InstancedBufferGeometry(); for (const [k, n] of [['position', 3], ['normal', 3], ['color', 3], ['flap', 1]]) g.setAttribute(k, new THREE.BufferAttribute(b[k], n)); g.setIndex(new THREE.BufferAttribute(b.index, 1)); g.instanceCount = 0; return g; };
  const per = (buf, n, i) => bufferAttribute(buf, 'vec4', n, i * 4).setInstanced(true);
  const sorts = { list: null, order: new Uint32Array(0), other: new Uint32Array(0), key: new Uint16Array(0) }, draws = new Map();      // draws: 'cards' and each kind of small mesh -> { mesh, buf, array, n }
  let how = '';      // which of the ways to be drawn the materials were made for
  function drawOf(name, room) {
    let D = draws.get(name); const n = name === 'cards' ? CARD : MESH; if (D && D.array.length >= room * n) return D; if (D) dropDraw(name);
    const array = new Float32Array(room * n), buf = new THREE.InstancedInterleavedBuffer(array, n); buf.setUsage(THREE.DynamicDrawUsage); const src = [0, 1, 2, 3].slice(0, n / 4).map((i) => per(buf, n, i)), mesh = new THREE.Mesh(name === 'cards' ? quad() : bit(name), name === 'cards' ? cardMaterial(src, V.how) : bitMaterial(src, V.how)); mesh.frustumCulled = false; mesh.renderOrder = name === 'cards' ? 7 : 4; mesh.name = 'specks: ' + name; mesh.matrixAutoUpdate = false; (V.apart ? V.scene : V.group).add(mesh); D = { mesh, buf, array, n }; draws.set(name, D); return D;
  }
  function dropDraw(name) { const D = draws.get(name); if (!D) return; D.mesh.removeFromParent(); D.mesh.geometry.dispose(); D.mesh.material.dispose(); draws.delete(name); }
  // the cards of one frame from the far to the near: by their distance along the view in sixty-five thousand steps, two passes of counting
  function sorted(from, to, n, eye, fwd) {
    if (sorts.order.length < n) { sorts.order = new Uint32Array(n * 2); sorts.other = new Uint32Array(n * 2); sorts.key = new Uint16Array(n * 2); } let lo = 1e9, hi = -1e9; const dist = sorts.dist && sorts.dist.length >= n ? sorts.dist : (sorts.dist = new Float32Array(n * 2));
    for (let i = 0; i < n; i++) { const o = i * CARD, d = (from[o] - eye[0]) * fwd[0] + (from[o + 1] - eye[1]) * fwd[1] + (from[o + 2] - eye[2]) * fwd[2]; dist[i] = d; if (d < lo) lo = d; if (d > hi) hi = d; }
    const k = 65535 / Math.max(1e-4, hi - lo); for (let i = 0; i < n; i++) sorts.key[i] = 65535 - (dist[i] - lo) * k; let A = sorts.order, B = sorts.other; for (let i = 0; i < n; i++) A[i] = i;
    for (const s of [0, 8]) { const c = new Uint32Array(257); for (let i = 0; i < n; i++) c[((sorts.key[i] >> s) & 255) + 1]++; for (let i = 0; i < 256; i++) c[i + 1] += c[i]; for (let i = 0; i < n; i++) { const v = A[i]; B[c[(sorts.key[v] >> s) & 255]++] = v; } [A, B] = [B, A]; }
    for (let i = 0; i < n; i++) { const s = A[i] * CARD, t = i * CARD; for (let q = 0; q < CARD; q++) to[t + q] = from[s + q]; }
  }

  // ------------------------------------------------------------------------------------------------ the sheets: painted once, a cell at a time between frames
  function sheetsReady() {
    if (sheets) return true; painting ||= paintBySteps(E.LOW || E.SOFT ? 64 : 128); const t0 = performance.now(); let s; do s = painting.next(); while (!s.done && performance.now() - t0 < (V.hurry ? 1e9 : 6)); if (!s.done) return false;
    const tex = (data) => { const t = new THREE.DataTexture(data, s.value.w, s.value.h, THREE.RGBAFormat, THREE.UnsignedByteType); t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 2; t.needsUpdate = true; return t; }; sheets = { a: tex(s.value.a), b: tex(s.value.b) }; painting = null; return true;
  }

  // ------------------------------------------------------------------------------------------------ the world, as specks feel it
  const env = { gravity: 9.81, wind: [0, 0], eye: [0, 1, 0], floor: 0, time: 0, heightAt: (x, z) => (V.cover ? V.cover.at(x, z) : E.heightAt(x, z)), waterAt: (x, z) => V.waterAt(x, z), edge: (x, z) => !!V.cover && V.cover.edge(x, z), ring: (x, z, s) => V.ring?.(x, z, s), sunlit: null, room: null };
  // the height of the water at a point, or far below everything where there is none. V.ponds: what others have put in the world ({ level, holds(x, z) }: ../life.js)
  V.ponds = []; V.waterAt = (x, z) => { for (const p of V.ponds) if (p.holds(x, z)) return p.surface ? p.surface(x, z) : p.level; const T = E.terrain; if (!T || T.water == null || T.heightAt(x, z) >= T.water) return -1e9; return E.sea?.heightAt ? E.sea.heightAt(x, z) : T.water; };
  const sunRay = (x, y, z) => { const d = U.sunDir.value, h = E.P.ray([x + d.x * 0.06, y + d.y * 0.06, z + d.z * 0.06], [d.x, d.y, d.z], 60, null, true, false); return h ? 0 : 1; };
  const roomAt = (x, y, z) => E.P.gap(x, y, z);

  // ------------------------------------------------------------------------------------------------ emitters
  // where specks come from when they come from all over a thing: points of its skin, by how much of the skin each stands for
  V.skinOf = (object, n = 400) => { const tri = [], v = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()], out = []; object.updateWorldMatrix(true, true); const inv = new THREE.Matrix4().copy(object.matrixWorld).invert(), m4 = new THREE.Matrix4(); let all = 0;
    object.traverse((m) => { const g = m.isMesh && m.geometry; if (!g?.attributes?.position || m.material?.name === 'xray') return; const P = g.attributes.position, I = g.index; m4.multiplyMatrices(inv, m.matrixWorld); for (let k = 0, c = I ? I.count : P.count; k < c; k += 3) { for (let q = 0; q < 3; q++) v[q].fromBufferAttribute(P, I ? I.getX(k + q) : k + q).applyMatrix4(m4); const e = v[1].clone().sub(v[0]), f = v[2].clone().sub(v[0]), nn = e.cross(f), a = nn.length() / 2; if (a < 1e-8) continue; all += a; tri.push([all, v[0].clone(), v[1].clone(), v[2].clone(), nn.normalize()]); } });
    if (!tri.length) return null; let s = 5; const r = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; }; for (let i = 0; i < n; i++) { const w = r() * all; let lo = 0, hi = tri.length - 1; while (lo < hi) { const mid = (lo + hi) >> 1; if (tri[mid][0] < w) lo = mid + 1; else hi = mid; } const [, a, b, c, nn] = tri[lo]; let p = r(), q = r(); if (p + q > 1) { p = 1 - p; q = 1 - q; } out.push(a.x + (b.x - a.x) * p + (c.x - a.x) * q, a.y + (b.y - a.y) * p + (c.y - a.y) * q, a.z + (b.z - a.z) * p + (c.z - a.z) * q, nn.x, nn.y, nn.z); } return new Float32Array(out); };
  // Which side moves a layer. What is many is small, and solid or only light: the order it is drawn in does not matter, and the graphics card can have it.
  // What hides and is large must be drawn in order: it is few, and the processor sorts it.
  const loose = (C) => C.most * share() > 700 && (C.mesh || C.P[NUM.glow] > 0 || C.P[NUM.big1] < 0.06) && C.layer.from !== 'skin' && !C.P[NUM.beam];
  function poolFor(layer, e, i) { const C = compile(layer), many = e.sky ? (MANY[tier()] || 1) : 1, seed = ((e.seed ?? 1) * 7919 + i * 104729) >>> 0; if (compute() && loose(C)) { const P = createCardPool(E, V, { ...C, most: Math.min(400000, Math.round(C.most * many)) }, { seed, cards: cardMaterial, bits: bitMaterial, quad, bit, how: V.how, sheets }); if (P) return P; } return createPool(C, { seed, most: Math.max(4, Math.round(Math.min(MOST[tier()] ?? 4000, C.most * Math.max(share(), C.most < 60 ? 0.7 : 0)))), share: C.most < 60 ? Math.max(0.7, share()) : share() }); }
  const answers = (tag) => tag === 'none' || !tag || may(tag === 'mist' ? 'fallmist' : tag);
  function make(recipe, o = {}) {
    const r = typeof recipe === 'string' ? RECIPES[recipe] : recipe; if (!r) return null;
    const e = { recipe: r, at: o.at ? o.at.slice() : [0, 0, 0], q: o.q || null, vel: o.vel || null, k: o.k ?? 1, amount: o.amount ?? 1, tint: o.tint || null, seed: o.seed ?? serial++, on: true, once: !!o.once, bench: !!o.bench, sky: !!o.sky, skin: o.skin || null, skinWorld: false, waits: !!o.waits, sun: 1, pools: null, age: 0,
      throw(n, more) { Object.assign(e, more || {}); for (const p of e.pools || []) if (n == null ? p.C.burst : true) p.throw(n ?? Math.max(1, Math.round(p.C.burst * Math.min(1, share() * 1.6) * Math.min(4, e.amount))), e, env); }, stop() { e.on = false; e.once = true; }, remove() { const i = V.list.indexOf(e); if (i >= 0) V.list.splice(i, 1); for (const p of e.pools || []) p.dispose?.(); e.pools = null; } };
    return e;
  }
  const arm = (e) => { if (e.pools) return true; if (!V.how) return false; e.pools = e.recipe.layers.map((l, i) => { const p = poolFor(l, e, i); p.tag = l.tag || 'none'; return p; }); if (!e.once && !e.sky) for (const p of e.pools) p.warm?.(e, env); return true; };
  V.add = (recipe, o) => { const e = make(recipe, o); if (e) V.list.push(e); return e; };
  // (a recipe that goes on and on, thrown once, is half a second of it: so it has an end)
  const thrown = new WeakMap(), onceOf = (recipe) => { const r = typeof recipe === 'string' ? RECIPES[recipe] : recipe; if (!r || r.layers.every((l) => (l.burst || 0) > 0)) return r; let b = thrown.get(r); if (!b) { b = { ...r, layers: r.layers.map((l) => (l.burst ? l : { ...l, burst: Math.max(3, Math.round((l.rate || 4) * 0.5)), rate: 0, every: 0 })) }; thrown.set(r, b); } return b; };
  V.burst = (recipe, at, o = {}) => { if (!may('particles') || V.list.length > 160) return null; return V.add(onceOf(recipe), { ...o, at, once: true }); };
  // What falls from the sky. o: { over, much, room }: it comes over so many seconds, and what fell before comes down and no more of it (else it is there at once, and the other gone). It has
  // room for more than there is just now: V.airs(much) -> is there room for so much? Then so much it will be.
  const lose = (e) => { for (const p of e.pools || []) p.dispose?.(); const i = V.list.indexOf(e); if (i >= 0) V.list.splice(i, 1); V.weather = V.weather.filter((q) => q !== e); };
  V.air = (layers, o) => {
    for (const e of V.weather.slice()) { if (!o) lose(e); else if (e.on) { e.on = false; e.gone = 0; } } if (!layers?.length) return; const e = make({ name: 'Weather', layers }, { sky: true, seed: 77, amount: o ? 0 : 1 }); if (o) { e.room = o.room; e.to = o.much / o.room; e.over = o.over; } V.weather.push(e); V.list.push(e);
  };
  // What may fall later on, as layers: what draws it is made now, with room for all of it, and draws one of no size, once. So nothing has to be compiled when it comes
  V.expect = (layers) => { V.spare = 0; V.early.clear(); for (const l of layers || []) { const C = compile(l); if (compute() && loose(C)) continue; const n = Math.max(4, Math.round(Math.min(MOST[tier()] ?? 4000, C.most * share()))); if (C.mesh) { const k = LOOKS[C.P[NUM.look]]; V.early.set(k, Math.max(n, V.early.get(k) || 0)); } else V.spare = Math.max(V.spare, n); } };
  V.airs = (much) => { const e = V.weather.find((q) => q.on); if (!e?.room || much > e.room) return false; e.to = much / e.room; return true; };
  const LAST = 24;      // seconds after which the last of what fell has long lain where it fell
  const airing = (e, dt) => { if (e.on) { if (e.to != null && e.amount !== e.to) { const d = dt / e.over; e.amount += Math.max(-d, Math.min(d, e.to - e.amount)); } } else if ((e.gone += dt) > LAST || (e.gone > 1 && e.pools?.every((p) => !p.compute && !p.alive))) { lose(e); return false; } return true; };
  V.clear = () => { for (const e of V.list.slice()) e.remove(); V.weather = []; V.expect(null); V.cover?.forget(); acc = 0; };
  // a change of tier, or of the way the picture is put together: everything is made anew, and goes on from where it would be by now
  V.renew = () => { for (const name of [...draws.keys()]) dropDraw(name); for (const e of V.list) { for (const p of e.pools || []) p.dispose?.(); e.pools = null; } skies.length = 0; how = ''; };

  // ------------------------------------------------------------------------------------------------ each frame
  const eye = [0, 0, 0], v = new THREE.Vector3();
  // (guests: what flies and is moved by somebody else, but has to be drawn where these are: { tag, on, draw(depth) } (../surf/spray.js))
  V.guests = new Set(); const visiting = () => [...V.guests].filter((g) => g.on);
  V.used = () => V.list.length > 0 || visiting().length > 0; V.usedTag = (tag) => V.list.some((e) => e.recipe.layers.some((l) => l.tag === tag)) || visiting().some((g) => g.tag === tag); V.usedSoft = () => V.list.some((e) => e.recipe.layers.some((l) => (l.soft ?? 0.3) > 0.01));
  V.step = (dt) => {
    if (!V.list.length || !V.how || !may('particles')) return; const t0 = performance.now(), cam = E.three.camera; v.setFromMatrixPosition(cam.matrixWorld); eye[0] = v.x; eye[1] = v.y; eye[2] = v.z; env.eye = eye; env.gravity = Math.abs(E.P.world.gravity.y) || 9.81;
    { const s = may('wind') ? E.look.sway ?? 1 : 0, w = (0.55 + 2.3 * (E.wind.power ?? 0.35)) * s; env.wind[0] = E.wind.x * w; env.wind[1] = E.wind.z * w; }
    const sky0 = V.weather.length > 0, falls = V.list.some((e) => e.recipe.layers.some((l) => l.meets && l.meets !== 'nothing' && l.from !== 'point')); if (falls || sky0) { V.cover ||= createCover(E, { n: 64, cell: E.LOW ? 0.5 : 0.4 }); if (!E.benched) V.cover.update(eye, V.cover.known < 2000 ? 700 : 110); }
    { const g = E.place ? E.groundAt(eye[0], 0, eye[2]) : E.heightAt(eye[0], eye[2]), w = V.waterAt(eye[0], eye[2]); env.floor += (Math.max(g, w) - env.floor) * (Math.abs(g - env.floor) > 4 ? 1 : Math.min(1, dt * 2)); }
    const lit = may('shadows') && sky.night < 0.9 && !E.benched, tight = !V.how.soft && !V.how.depth && !E.benched && may('softparticles'), h = E.LOW || E.SOFT ? 1 / 30 : 1 / 60; acc = Math.min(acc + dt, h * 6); let steps = Math.floor(acc / h + 1e-6); acc -= steps * h; if (dt > 0 && dt < h && steps === 0 && !E.LOW) { steps = 0; }
    for (const e of V.list.slice()) {
      if (E.benched ? !e.bench : e.bench) continue; if (e.sky && !airing(e, dt)) continue; if (!arm(e)) continue; const shown = (p) => answers(p.tag); let left = 0; e.age += dt;
      for (const p of e.pools) {
        if (!shown(p)) { if (p.alive) p.clear(); continue; } if (p.compute) { p.step(dt, e, env); left += p.lives ? 1 : 0; continue; }
        for (let i = 0; i < steps; i++) { env.time = E.time - acc - (steps - 1 - i) * h; if (e.once && !e.on && !p.alive) break; p.step(h, e.once && p.cycles ? { ...e, on: false } : e, env); }
        if (lit && p.P[NUM.lit] > 0) { env.sunlit = sunRay; p.shine(env, p.P[NUM.beam] ? 14 : 4); } if (tight && !p.mesh && p.P[NUM.soft] > 0.05) { env.room = roomAt; p.feel(env, 8); }
        left += p.alive;
      }
      if (e.once && e.age > 0.05 && (steps > 0 || !e.on) && left === 0) e.remove();
    }
    V.stats.ms = V.stats.ms * 0.95 + (performance.now() - t0) * 0.05;
  };
  // the way they are to be drawn, told by the pipeline whenever it puts the picture together (depth: the lit scene's, when they are a picture of their own)
  V.bind = (depth) => { V.wantDepth = depth || null; };
  V.draw = () => {
    const soon = (V.spare > 0 && !draws.has('cards')) || (V.early.size > 0 && [...V.early.keys()].some((k) => !draws.has(k))), any = (V.list.length > 0 || soon) && may('particles'), more = visiting(); for (const g of more) g.draw(V.wantDepth || null); V.group.visible = any; V.scene.visible = any || more.length > 0; if (!any) { V.stats.specks = V.stats.cards = V.stats.meshes = V.stats.card = 0; V.stats.emitters = V.list.length; return; }
    if (!sheetsReady() || (!E.SOFT && !E.three.scene.environment)) return; const t0 = performance.now();
    const soft = may('softparticles') && !E.LOW && E.backend === 'webgpu' && tier() !== 'low' && tier() !== 'minimal', key = `${tier()}|${soft}|${V.wantDepth ? V.wantDepth.uuid || V.wantDepth.id : ''}`; if (key !== how) { V.renew(); how = key; V.apart = !!V.wantDepth; V.how = { soft, depth: V.wantDepth }; }
    { const e = E.three.scene.environment; for (const n of skies) if (e && n.value !== e) n.value = e; L.env.value = E.three.scene.environmentIntensity; if (E.SOFT) { const f = sky.fill; L.up.value.set(f.color.r, f.color.g, f.color.b).multiplyScalar(f.intensity / Math.PI); L.low.value.set(f.groundColor.r, f.groundColor.g, f.groundColor.b).multiplyScalar(f.intensity / Math.PI); } }
    const cam = E.three.camera; v.setFromMatrixPosition(cam.matrixWorld); eye[0] = v.x; eye[1] = v.y; eye[2] = v.z; lights(eye); const m = cam.matrixWorld.elements, fwd = [-m[8], -m[9], -m[10]]; env.eye = eye;
    let cards = 0, specks = 0, onCard = 0, spare = V.spare; const early = spare > 0 && !draws.has('cards'), room = MOST[tier()] ?? 4000, bits = {}; for (const e of V.list) { if (E.benched ? !e.bench : e.bench) continue; for (const p of e.pools || []) { if (!answers(p.tag)) { if (p.compute) p.show(false); continue; } if (p.compute) { p.show(true, E.benched); onCard += p.most; continue; } specks += p.alive; if (p.mesh) (bits[LOOKS[p.P[NUM.look]]] ||= []).push([p, e]); else { cards += p.alive * (p.P[NUM.trail] > 0 ? 6 : 1); if (e.room) spare = Math.max(spare, p.most); } } }
    if (cards > 0 || early) {
      cards = Math.min(cards, room); if (!sorts.list || sorts.list.length < Math.min(room, cards + spare) * CARD) sorts.list = new Float32Array(Math.min(room, Math.max(256, cards * 2, cards + spare)) * CARD);      // (spare: weather that is coming has room for all of it from the start; a longer list is a new shader)
      const D = drawOf('cards', sorts.list.length / CARD); let n = 0; for (const e of V.list) { if (E.benched ? !e.bench : e.bench) continue; for (const p of e.pools || []) if (!p.mesh && !p.compute && answers(p.tag)) n += p.write(sorts.list, n, e, env); }
      if (!n && early) sorts.list.fill(0, 0, CARD * (n = 1)); sorted(sorts.list, D.array, n, eye, fwd); D.buf.clearUpdateRanges(); D.buf.addUpdateRange(0, n * CARD); D.buf.needsUpdate = true; D.mesh.geometry.instanceCount = n; D.mesh.visible = n > 0; V.stats.cards = n;
    } else { const D = draws.get('cards'); if (D) D.mesh.visible = false; V.stats.cards = 0; }
    V.stats.meshes = 0; for (const [look, D] of draws) if (look !== 'cards' && !bits[look]) D.mesh.visible = false;
    for (const [look, list] of Object.entries(bits)) { const want = Math.max(V.early.get(look) || 0, list.reduce((a, [p]) => a + p.most, 0)), D = drawOf(look, Math.min(room, want)); let n = 0; for (const [p, e] of list) n += p.write(D.array, n, e, env); D.buf.clearUpdateRanges(); D.buf.addUpdateRange(0, n * MESH); D.buf.needsUpdate = true; D.mesh.geometry.instanceCount = n; D.mesh.visible = n > 0; V.stats.meshes += n; }
    for (const [look, n] of V.early) if (!draws.has(look)) { const D = drawOf(look, Math.min(room, n)); D.buf.needsUpdate = true; D.mesh.geometry.instanceCount = 1; D.mesh.visible = true; }
    Object.assign(V.stats, { specks, card: onCard, emitters: V.list.length }); V.stats.ms += (performance.now() - t0) * 0.05;
  };
  V.dispose = () => { V.clear(); V.renew(); sheets?.a.dispose(); sheets?.b.dispose(); sheets = null; };
  V.env = env; V.sheets = () => sheets; V.light = { skyFrom, lampsAt, lampPos, lampCol, hides, haze, L }; return V;
}
export { isMesh };

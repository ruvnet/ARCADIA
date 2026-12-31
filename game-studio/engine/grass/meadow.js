// The meadow of a world: what sows it (place.js, field.js), what is listed each frame (list.js), and what draws it (blade.js, pick.js, flora.js).
//
//   const M = createMeadow(E);                     // E.meadow; made when a world first asks for blades (scene.js, look.grass)
//   M.build({ key, terrain, mix, tall, much, season, drought, autumn, seed, waves, shapes, groom, shade })      // another land; key: a text that is the same for the same land, which then stays
//   M.dress(mesh)                                  // the ground wears the meadow's colour where grass grows and no blade is drawn
//   M.update(eye, dt, camera)                      // every frame, when the camera and the sky are set and before anything is drawn
//   M.groom(map)   M.stand(shapes)   M.change({ mix, tall, much, season, drought, autumn })      // what can change without all of it being made again
//   M.build({ ..., roam: { source, quilt } })       // a country without an end (engine/sources.js): the land's maps go along with the eye (roam.js); M.roam is told what comes to stand there     M.undress(mesh)
//   M.settle()                                     // everything filled now, whatever it takes (pictures, tests)       M.clear()   M.dispose()
//   M.stats  { blocks, squares, hidden, roots, blades, triangles, draws, flowers, ms }      // (roots: how many are asked after, of which about two in three are drawn; blades: that times how many stand on one, three on Low)   M.roots(fn)  each blade that is drawn, as sow.js has it (the tour)
//
// Draws: three counts of joints and the flowers for the picture, two of them again for the pass that measures it (medium and up), and one for
// the shadow of what is near (high and ultra). Memory: the near maps, the wide ones and the press map; no blade is kept (WebGPU: as many as are drawn).
import { THREE, TSL } from '../render/lib.js';
import { lying } from '../render/snow.js';
import { BEAUTY_ONLY } from '../render/blades.js';
import { KEY_SHADOW_ONLY } from '../render/sky.js';
import { createYear } from './turn.js';
import { lieOf, createPlace } from './place.js';
import { createField } from './field.js';
import { tableOf, packed, PACKED, ROWS, FLOWER_IDS } from './mixtures.js';
import { readGroom, PLOT_M } from './groom.js';
import { createSower, BLADE, TIERS, density, grown, sides, keeps, SHOULDER, SOFTER } from './sow.js';
import { paintTurf } from './turf.js';
import { createLister, zoomOf, sidesOf, squareOf } from './list.js';
import { createRoam } from './roam.js';
import { createBladeShader, LISTED, THROUGH } from './blade.js';
import { createPicker } from './pick.js';
import { shapes as floraShapes, createFlorist, EACH, CORNERS } from './flora.js';
import { TILE } from './numbers.js';
const { float, int, vec2, vec3, vec4, ivec2, attribute, textureLoad, vertexIndex, mix, smoothstep, sin, cos, length, normalize, select, clamp, min, max, abs, dot, cross } = TSL;

const BUDGET = { low: 0.6, medium: 0.8, high: 1, ultra: 1 }, FIRST = 500;      // milliseconds a frame for filling the near maps
const FLOWERS = { low: [26, 420, 72], medium: [34, 1100, CORNERS], high: [42, 2000, CORNERS], ultra: [52, 3200, CORNERS] };      // metres to the last, most of them, corners of each

const painted = {}; const turfOf = (low) => painted[low ? 1 : 0] ||= low ? paintTurf(256, 1.6) : paintTurf(512, 2.4);      // (the same in every world: painted once)
// the heights of the four corners of each cell, side by side, so that a blade asks once for the ground it stands on
const cornersOf = (lie) => { const n = lie.n, N = n + 1, h = lie.high, out = new Float32Array(n * n * 4); for (let j = 0, k = 0; j < n; j++) for (let i = 0; i < n; i++, k += 4) { const q = j * N + i; out[k] = h[q]; out[k + 1] = h[q + 1]; out[k + 2] = h[q + N]; out[k + 3] = h[q + N + 1]; } return out; };

export function createMeadow(E) {
  const { U, world, renderer, sky, scene } = E.three, M = { on: false, stats: { blocks: 0, squares: 0, hidden: 0, roots: 0, blades: 0, triangles: 0, draws: 0, flowers: 0, ms: 0 }, field: null, lie: null, place: null, sower: null, lister: null, tier: '', bytes: 0 }, group = new THREE.Group(); group.name = 'meadow'; group.visible = false; world.add(group);
  let T = null, S = null, K = null, last = null, table = null, meshes = [], flora = null, caster = null, dressed = [], frame = 0, sent = 0, shownSky = null, V2 = new THREE.Vector2();
  const tech = (id) => E.tech?.on(id) !== false, planes = new Float64Array(24), PV = new THREE.Matrix4(), eyeOf = [0, 0, 0], how = { eye: eyeOf, planes, zoom: 1, high: 1.6 };
  const pic = (data, w, h, o = {}) => { const t = new THREE.DataTexture(data, w, h, o.one ? THREE.RedFormat : THREE.RGBAFormat, o.float ? THREE.FloatType : THREE.UnsignedByteType); t.magFilter = o.float ? THREE.NearestFilter : THREE.LinearFilter; t.minFilter = o.mips ? THREE.LinearMipmapLinearFilter : t.magFilter; t.generateMipmaps = !!o.mips; t.wrapS = t.wrapT = o.round ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping; t.unpackAlignment = 1; t.anisotropy = o.fine || (o.mips ? (E.LOW ? 2 : 4) : 1); t.needsUpdate = true; return t; };
  const release = () => { for (const m of [...meshes, flora?.mesh, caster]) if (m) { group.remove(m); m.geometry.dispose(); } const mats = new Set([...meshes, flora?.mesh, caster].filter(Boolean).map((m) => m.material)); for (const m of mats) m.dispose(); meshes = []; flora = caster = null; for (const m of wardrobe.values()) m.dispose(); wardrobe.clear(); K?.dispose(); K = M.picker = null; if (T) for (const t of Object.values(T)) t.dispose(); T = S = null; };
  const wardrobe = new Map(), clothe = (was) => { let now = wardrobe.get(was); if (!now) { wardrobe.set(was, now = S.dress(was, { plain: !M.numbers })); if (was.maskNode) now.maskNode = was.maskNode; } return now; }; M.wears = (was) => wardrobe.get(was) || null;      // (a ground's material and the one it wears here: made once, however often the ground is)
  const reachOf = (tier, fov) => tier.reach / zoomOf(fov * Math.PI / 180, renderer.getDrawingBufferSize(V2).y);      // (metres to the last blade through such a lens, in the picture there is)
  const placeBy = (q) => (M.roam ? M.roam.place(q) : createPlace(q));
  M.undress = (mesh) => { const i = dressed.findIndex((d) => d.mesh === mesh); if (i < 0) return; const [d] = dressed.splice(i, 1); if (mesh.material === d.now) mesh.material = d.was; };
  const undress = () => { for (const d of dressed) if (d.mesh.material === d.now) d.mesh.material = d.was; dressed.length = 0; };

  // the meadow taken as a whole, for the land past its edge (from its rim, a point in eight), and the earth of its mixture
  const overall = () => { if (M.roam) { S.G.mean.value.set(...(table.mean[last.mix] || table.mean.meadow), 1); S.G.earth.value.set(...(table.ground[last.mix] || table.ground.meadow)); return; } const F = M.field, W = F.W, a = F.wideSeen, s = [0, 0, 0, 0]; let n = 0; for (let i = 4; i < W - 4; i += 8) for (const k of [4 * W + i, (W - 5) * W + i, i * W + 4, i * W + W - 5]) { const c = a[k * 4 + 3] / 255; for (let q = 0; q < 3; q++) s[q] += (a[k * 4 + q] / 255) ** 2 * c; s[3] += c; n++; } const G = S.G, w = Math.max(s[3], 1e-6); G.mean.value.set(s[0] / w, s[1] / w, s[2] / w, s[3] / n); G.earth.value.set(...(table.ground[last.mix] || table.ground.meadow)); };

  // ---- a strip of so many joints: x the side, y how far up, z how far up once the simpler shape (`next` joints) has taken over. tips: how many stand on one root (sow.js beside); three come out of
  // one point and are broadest half way up, where they are seen, and `leaf` says which of them it is. With one joint each is a triangle: root, shoulder, tip; before a blade of two joints goes over
  // into that, the one side of its middle slides to the tip and the other to the shoulder
  const stripOf = (joints, next, tips = 1) => {
    const pos = [], idx = [], leaf = [], at = (r, right) => { const t = r / joints; if (tips > 1 && joints === 1) return [SHOULDER, SHOULDER]; if (tips > 1 && next === 1) return [t, right ? SHOULDER : 1]; return [t, next ? Math.round(t * next) / next : t]; }; if (tips > 1) { pos.push(0, 0, 0); leaf.push(0); }
    for (let k = 0; k < tips; k++) { const own = tips > 1 ? k - (tips - 1) / 2 : 0, from = tips > 1 ? 1 : 0, o = pos.length / 3; if (from && joints === 1) { const [t, c] = at(1, true); pos.push(1, t, c, 0, 1, 1); leaf.push(own, own); idx.push(0, o, o + 1); continue; } for (let r = from; r < joints; r++) { const [t, c] = at(r), [t2, c2] = at(r, true); pos.push(-1, t, c, 1, t2, c2); leaf.push(own, own); } pos.push(0, 1, 1); leaf.push(own); if (from) idx.push(0, o + 1, o); for (let r = 0; r < joints - 1 - from; r++) { const a = o + r * 2; idx.push(a, a + 1, a + 3, a, a + 3, a + 2); } const e = o + (joints - 1 - from) * 2; idx.push(e, e + 1, e + 2); }
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3)); if (tips > 1) g.setAttribute('leaf', new THREE.BufferAttribute(new Float32Array(leaf), 1)); g.setIndex(new THREE.BufferAttribute(new Uint16Array(idx), 1)); g.instanceCount = 1; g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6); return g;
  };
  const addMesh = (g, mat) => { const m = new THREE.Mesh(g, mat); m.frustumCulled = false; m.matrixAutoUpdate = false; m.castShadow = false; m.receiveShadow = true; m.visible = false; m.userData.unmirrored = true; group.add(m); return m; };      // (unmirrored: water does not mirror grass, render/mirror.js)

  // ---- another land
  M.build = (o) => {
    undress(); if (M.on && o.key && o.key === last?.key && M.tier === E.tier) { if (o.roam) M.roam.over(o.roam.quilt); if (o.shapes) M.stand(o.shapes); M.groom(o.groom); return M; }      // (the same land, played and edited by turns, stays)
    const was = M.on && M.tier === E.tier ? T : null, stood = o.roam && M.roam?.source === o.roam.source ? M.roam.held : null; M.on = true; last = o = { ...o, shapes: o.shapes || [] }; group.visible = true; M.tier = E.tier; const own = TIERS[E.SOFT ? 'minimal' : E.tier], R = M.roam = o.roam ? createRoam({ ...o.roam, reach: own ? reachOf(own, o.roam.fov || E.three.camera.fov) : 40 }) : null, tier = M.numbers = own && R ? { ...own } : own, lie = M.lie = R ? R.drawn : lieOf(o.terrain), seed = (o.seed | 0) + 1; table = tableOf(o); M.table = table;
    const map = tech('grooming') ? readGroom(o.groom) : null; M.place = placeBy({ lie, terrain: o.terrain, mix: o.mix, tall: o.tall, much: o.much, shapes: o.shapes, groom: map, shade: o.shade, table, seed, waves: o.waves }); M.map = map;
    const F = M.field = (R ? R.field : createField)({ place: M.place, table, near: tier ? tier.window : 64, wide: tier ? tier.wide : 256, seed }); E.press.wake(); unlaid = true; const n = lie.n, fits = was && was.lie.image.width === lie.n && !was.roams === !R && was.seen.image.width === F.W, high = R ? R.corners : cornersOf(lie);
    // (land of another shape of the same size, or another mixture: the same pictures with other things in them, so that no shader is made anew)
    if (fits) for (const [k, d] of [['lie', high], ['place', F.place], ['groom', F.groom], ['widePlace', F.widePlace], ['wideGroom', F.wideGroom], ['seen', F.wideSeen], ['table', packed(table)]]) { T[k].image.data = d; T[k].needsUpdate = true; }
    else { release(); const turf = turfOf(E.LOW || E.tier === 'low' || !tier); T = { lie: pic(high, n, n, { float: true }), turf: pic(turf.data, turf.n, turf.n, { round: true, mips: true, fine: E.LOW ? 4 : 8 }), place: pic(F.place, F.N, F.N, { round: true }), groom: pic(F.groom, F.N, F.N, { round: true }), widePlace: pic(F.widePlace, F.W, F.W, { round: !!R }), wideGroom: pic(F.wideGroom, F.W, F.W, { round: !!R }), seen: pic(F.wideSeen, F.W, F.W, { mips: true, round: !!R }), table: pic(packed(table), PACKED, ROWS, { float: true }), press: pic(E.press.bytes, E.press.n, E.press.n, { round: true }) }; }
    if (tier) { M.sower = createSower({ field: F, lie, table, seed, under: tier.under }); M.florist = createFlorist({ field: F, lie, table, seed }); M.lister = createLister({ field: F, lie, tier, seed }); T.list ||= pic(new Float32Array(LISTED * Math.ceil(M.lister.room / LISTED) * 4), LISTED, Math.ceil(M.lister.room / LISTED), { float: true }); squares.clear(); } else M.lister = M.sower = null; if (stood) for (const [k, l] of stood) R.put(k, l);
    if (R && !T.roams) Object.defineProperty(T, 'roams', { value: true });      // (not a picture: which of its two forms the shader takes)
    S ||= createBladeShader(E, T); const G = S.G; G.seed.value = seed; G.lie.value.set(lie.half, lie.size / lie.n, lie.n); G.size.value = F.N; G.turf.value = turfOf(E.LOW || E.tier === 'low' || !tier).metres; G.near.value.w = F.span; G.wide.value.set(F.half, F.cell, F.W); if (tier) { G.full.value = tier.full; G.thin.value = tier.thin; G.under.value = tier.under; G.fill.value = tier.fill; G.deep.value = tier.deep; G.tier.value.set(tier.near, tier.from, tier.reach, tier.bulk); G.at.value.set(tier.at[0], tier.at[1]); }
    G.press.value.z = E.press.span; F.dirty.wide = F.dirty.near = false; M.bytes = Object.values(T).reduce((s, t) => s + t.image.data.byteLength * (t.generateMipmaps ? 4 / 3 : 1), 0); return M;
  };
  // what draws the blades: made with the first frame, when there is a sky to be lit by
  function arm() {
    const tier = M.numbers, J = tier.joints, picks = E.backend === 'webgpu' && globalThis.__meadowPlain !== true, geos = J.map((n, l) => stripOf(n, J[l + 1], tier.tips)); let mat; if (picks) { K = M.picker = createPicker(E, S, { room: M.lister.room, block: tier.block, most: keeps(tier), index: geos.map((g) => g.index.count) }); geos.forEach((g, l) => g.setIndirect(K.args, l * 20)); mat = S.material({ kept: K.open(), tips: tier.tips }); M.bytes += K.bytes; } else mat = S.material({ tips: tier.tips, block: tier.block });
    meshes = geos.map((g, l) => { const m = addMesh(g, mat); m.name = 'blades, ' + J[l] + ' joints'; m.userData.over = J[l + 1] ? [tier.at[l] * (tier.tips > 1 && J[l + 1] === 1 ? 0.45 : 0.70), tier.at[l] * 0.98] : tier.tips > 1 && J[l] === 1 ? [-2, -1] : [1e6, 2e6]; m.userData.half = tier.tips > 1 && (J[l] === 1 || J[l + 1] === 1) ? 1 : 0; if (l === 2) m.layers.set(BEAUTY_ONLY); return m; }); M.meshes = meshes;
    // the shadow of what stands close by, on the ground and on whoever stands in it
    if ((M.tier === 'high' || M.tier === 'ultra') && !E.LOW) { const g = stripOf(J[0], J[1], tier.tips); if (K) g.setIndirect(K.args, 0); caster = addMesh(g, mat); caster.name = 'blades, shadow only'; caster.castShadow = true; caster.receiveShadow = false; caster.layers.set(KEY_SHADOW_ONLY); caster.userData.over = [-2, -1]; }      // (over: it has the simpler shape already)
    armFlowers();
  }

  // ---- flowers: few, so where they stand is worked out here, a square at a time, and kept while it is near
  const squares = new Map(); let lastAt = [1e9, 0, 0], flowerTurn = 0;
  function armFlowers() {
    const Q = FLOWERS[M.tier] || FLOWERS.low, shp = floraShapes(), G = S.G, tex = T.flora = pic(shp.data, shp.corners, shp.rows, { float: true }), g = new THREE.InstancedBufferGeometry(), buf = new THREE.InstancedInterleavedBuffer(new Float32Array(Q[1] * EACH), EACH, 1); buf.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(Q[2] * 3), 3)); g.setAttribute('at', new THREE.InterleavedBufferAttribute(buf, 4, 0)); g.setAttribute('more', new THREE.InterleavedBufferAttribute(buf, 4, 4)); g.instanceCount = 0; g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6);
    const m = new S.MeadowMaterial('flowers'), at = attribute('at', 'vec4'), more = attribute('more', 'vec4');
    m.positionNode = S.stands(() => {
      const row = int(more.y.add(0.5)).mul(int(3)).toVar(), i = vertexIndex.toInt(), a = textureLoad(tex, ivec2(i, row)).toVar(), c4 = textureLoad(tex, ivec2(i, row.add(int(1)))).toVar(), c = c4.rgb, f = textureLoad(tex, ivec2(i, row.add(int(2)))).toVar(), root = at.xyz.toVar(), dist = length(root.sub(G.eye)).toVar(), fade = smoothstep(Q[0] * 0.7, Q[0], dist.mul(G.zoom)).oneMinus();
      const co = cos(more.x).toVar(), si = sin(more.x).toVar(), turn = (v) => vec3(v.x.mul(co).add(v.z.mul(si)), v.y, v.z.mul(co).sub(v.x.mul(si))), p = turn(a.xyz.mul(vec3(1, G.under.mul(-0.3).add(1), 1))).mul(at.w.mul(fade)).toVar(), h = a.w, t = U.time, g2 = S.gust(root.xz).toVar(), tall = max(p.y, 0).toVar();
      // they go with the wind as the grass does, and down with it under a foot
      const q = root.xz.sub(G.press.xy).div(G.press.z), here = smoothstep(0.42, 0.49, max(abs(q.x), abs(q.y))).oneMinus().mul(G.press.w), pr = TSL.texture(T.press, root.xz.div(G.press.z)).level(0).toVar(), v = S.signed(pr.xy).toVar(), laid = pr.z.mul(pr.z).mul(here).toVar(), off = v.mul(abs(v)).mul(here), sway = G.blow.xy.mul(U.wind.mul(g2.mul(0.34).add(0.04).add(sin(t.mul(2.1).add(more.z.mul(40))).mul(0.05)))).mul(laid.oneMinus()).mul(h).add(off.mul(1.2)).toVar(), lean = length(sway).toVar(), e = min(lean, 1.45), dir = select(lean.greaterThan(0.0001), sway.div(max(lean, 0.0001)), vec2(0, 1));
      const bent = root.add(vec3(p.x.mul(mix(float(1), cos(e), 0.5)).add(dir.x.mul(sin(e)).mul(tall)), tall.mul(cos(e)), p.z.mul(mix(float(1), cos(e), 0.5)).add(dir.y.mul(sin(e)).mul(tall)))).toVar(), see = normalize(G.eye.sub(bent)).toVar(), n0 = turn(f.xyz).toVar(), stem = c4.w.abs().greaterThan(0), n = normalize(select(stem, see.mul(0.5).add(vec3(0, 1, 0)), n0.mul(select(dot(n0, see).lessThan(0), -1, 1)).add(vec3(0, 0.6, 0)))), seen = S.seenAt(root.xz), px = dist.mul(G.px).toVar(), snow = lying(U, root.xz).mul(1.5).mul(h.mul(0.6).add(0.4)).min(1);
      // a stem thinner than a point of the picture is drawn a point wide and fainter, as a blade is; a flower no larger than one goes over into the meadow before it could blink
      const half = c4.w.abs().mul(at.w), across = normalize(cross(vec3(0, 1, 0), see).add(vec3(0.0001, 0, 0))).toVar(), lies = dot(turn(vec3(0.954, 0, -0.301)), across).toVar(), shows = lies.abs().mul(half).toVar(), least = px.mul(0.5), spot = bent.add(across.mul(select(c4.w.mul(lies).lessThan(0), -1, 1)).mul(select(stem, max(least.sub(shows), 0), 0))).toVar(), thin = select(stem, clamp(shows.div(max(least, 0.00001)), 0.15, 1), smoothstep(0.7, 3, at.w.mul(0.04).div(max(px, 0.00001))));
      // (a stem is round, so it is lit from above and from where one looks, whichever way its two triangles face; and it goes with the grass it stands in, in colour and in how light it is: pale and by itself it would be a matchstick with a dot on it; and the meadow's mean colour is that of blades in the open, twice as light as what one sees down among them. Where few blades are drawn they stand a little lower)
      const among = seen.rgb.mul(select(stem, 0.62, 1)).toVar(), own = mix(c.mul(more.z.mul(0.26).add(0.87)), among, select(stem, 0.9, 0)), col = mix(mix(mix(among, own, thin), vec3(0.80, 0.84, 0.91), snow).mul(mix(float(1), float(0.78), G.wet)), vec3(0.45, 0.445, 0.435), U.clay), deep = smoothstep(0, 0.45, h), lit = select(stem, deep.mul(0.6).add(0.15), deep);
      S.handOn({ col, n, ao: lit.mul(0.55).add(0.45), vis: lit.mul(G.dark.oneMinus()).add(G.dark), gloss: float(0.04), through: f.w, far: select(stem, float(1), float(0)) }); return spot;      // (a stem is lit as the meadow it stands in: by itself, with a low sun behind it, it would be a dark peg)
    });
    S.finish(m); const mesh = addMesh(g, m); mesh.name = 'flowers'; g.setDrawRange(0, Q[2]); flora = { mesh, buf, Q }; void THROUGH; void vec4; void cross; void FLOWER_IDS;
  }
  function pickFlowers(eye, moved) {
    const [reach, most] = flora.Q, R = reach / (S.G.zoom.value || 1), a = flora.buf.array, t0 = performance.now(), ci = Math.floor(eye[0] / TILE), cj = Math.floor(eye[2] / TILE), r = Math.ceil(R / TILE), T1 = M.field.tiles; let n = 0, wait = false;
    for (let j = cj - r; j <= cj + r; j++) for (let i = ci - r; i <= ci + r; i++) { const k1 = squareOf(T1, i, j); if (k1 < 0 || T1.thick[k1] < 0.1) continue; const dx = Math.max(i * TILE - eye[0], 0, eye[0] - (i + 1) * TILE), dz = Math.max(j * TILE - eye[2], 0, eye[2] - (j + 1) * TILE); if (dx * dx + dz * dz > R * R) continue;
      const key = i + ',' + j; let q = squares.get(key); if (!q) { if (performance.now() - t0 > 1.2 && !moved) { wait = true; continue; } squares.set(key, q = M.florist.square(i, j)); }
      if (!boxIn(i * TILE - 1, T1.lo[k1], j * TILE - 1, (i + 1) * TILE + 1, T1.hi[k1] + 2.4, (j + 1) * TILE + 1)) continue;
      for (let k = 0; k < q.length && n < most; k += EACH) { const x = q[k] - eye[0], z = q[k + 2] - eye[2]; if (x * x + z * z > R * R) continue; for (let c = 0; c < EACH; c++) a[n * EACH + c] = q[k + c]; n++; } }
    if (squares.size > 160) for (const key of squares.keys()) { const [i, j] = key.split(',').map(Number); if (Math.max(Math.abs(i - ci), Math.abs(j - cj)) > r + 1) squares.delete(key); }
    flora.buf.clearUpdateRanges(); if (n) { flora.buf.addUpdateRange(0, n * EACH); flora.buf.needsUpdate = true; } flora.mesh.geometry.instanceCount = n; flora.mesh.visible = n > 0; M.stats.flowers = n; return wait;
  }
  const boxIn = (x0, y0, z0, x1, y1, z1) => { for (let k = 0; k < 24; k += 4) { const a = planes[k], b = planes[k + 1], c = planes[k + 2]; if (a * (a > 0 ? x1 : x0) + b * (b > 0 ? y1 : y0) + c * (c > 0 ? z1 : z0) + planes[k + 3] < 0) return false; } return true; };

  // ---- the ground in the meadow's colours
  M.dress = (mesh) => { if (!S || !mesh?.material) return; const was = mesh.material, now = clothe(was); mesh.material = now; dressed.push({ mesh, was, now }); };
  const redress = () => { for (const d of dressed) if (d.mesh.material !== d.now) { wardrobe.delete(d.was); d.now.dispose(); d.was = d.mesh.material; d.now = clothe(d.was); d.mesh.material = d.now; } };      // (the land made its own material anew: a switch was thrown)

  // The wide maps are laid when they are first drawn, not when the land is made: by then whatever stands on it has been set down, and nothing is worked out twice
  let unlaid = false; const lay = () => { if (!unlaid) return; unlaid = false; if (!M.roam) M.field.wide(); overall(); squares.clear(); lastAt[0] = 1e9; };
  // ---- what can change while it stands. rects: [x0, z0, x1, z1], what is to be looked at again: all that touch are taken together, by blocks of eight metres
  const again = (rects) => {
    if (unlaid) return; if (M.roam) { for (const r of rects) M.roam.stale(...r); squares.clear(); lastAt[0] = 1e9; return; } const F = M.field, B = 8, h = M.lie.half, n = Math.ceil(2 * h / B), on = new Uint8Array(n * n), at = (v) => Math.max(0, Math.min(n - 1, Math.floor((v + h) / B))); let some = 0; for (const [x0, z0, x1, z1] of rects) for (let j = at(z0); j <= at(z1); j++) for (let i = at(x0); i <= at(x1); i++) if (!on[j * n + i]) { on[j * n + i] = 1; some++; } if (!some) return;
    if (some > n * n * 0.6) { F.wide(); F.stale(); } else for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) if (on[j * n + i]) { const from = i; while (i + 1 < n && on[j * n + i + 1]) i++; const q = [from * B - h, j * B - h, (i + 1) * B - h, (j + 1) * B - h]; F.wide(...q); F.stale(...q); } overall(); squares.clear(); lastAt[0] = 1e9;
  };
  const place = (o) => { last = { ...last, ...o }; const map = tech('grooming') ? readGroom(last.groom) : null; M.map = map; M.place = placeBy({ lie: M.lie, terrain: last.terrain, mix: last.mix, tall: last.tall, much: last.much, shapes: last.shapes, groom: map, shade: last.shade, table, seed: (last.seed | 0) + 1, waves: last.waves }); M.field.of(M.place, table); };
  M.groom = (map) => {
    if (!M.on) return; const a = tech('grooming') ? readGroom(last.groom) : null, b = tech('grooming') ? readGroom(map) : null; let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9; if (a && b) for (const [p, q] of [[a.plots, b.plots], [b.plots, a.plots]]) for (const [k, v] of p) { const w = q.get(k); if (w && (w === v || same(w, v))) continue; const [i, j] = k.split(',').map(Number); x0 = Math.min(x0, i * PLOT_M); x1 = Math.max(x1, (i + 1) * PLOT_M); z0 = Math.min(z0, j * PLOT_M); z1 = Math.max(z1, (j + 1) * PLOT_M); }
    place({ groom: map }); if (x1 > x0) { again([[x0 - 1, z0 - 1, x1 + 1, z1 + 1]]); if (!unlaid) M.field.work(12); }
  };
  const same = (a, b) => { for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false; return true; };
  M.stand = (shapes) => { if (!M.on) return; const key = (l) => JSON.stringify(l || []); if (key(shapes) === key(last.shapes)) return; const was = last.shapes || []; place({ shapes }); const old = new Set(was.map(key)), now = new Set(shapes.map(key)); again([...was.filter((s) => !now.has(key(s))), ...shapes.filter((s) => !old.has(key(s)))].map((q) => { const R = Math.hypot(q.hx, q.hz) + q.r + 2; return [q.x - R, q.z - R, q.x + R, q.z + R]; })); };
  // (later: a world is being put up, and what stands on the land is not there yet: laid when it is first drawn)
  M.change = (o, later) => { if (!M.on) return; const next = { ...last, ...o }; if (['mix', 'tall', 'much', 'season', 'drought', 'autumn'].every((k) => next[k] === last[k])) return false; last = next; const t = tableOf(last); table.data.set(t.data); for (const k of ['mean', 'each', 'tall', 'thick', 'flowers', 'ground', 'sere']) table[k] = t[k]; T.table.image.data = packed(table); T.table.needsUpdate = true; place({}); if (later && !M.roam) { unlaid = true; M.field.stale(); } else again([[-1e9, -1e9, 1e9, 1e9]]); return true; };
  let calm = false; M.settle = () => { if (!M.on || !M.numbers) return; if (M.roam) along(eyeOf, 1e9); lay(); M.field.work(1e9); send(true); calm = true; lastAt[0] = 1e9; };
  M.clear = () => { if (!M.on) return; undress(); release(); last = null; E.press.sleep(); M.on = false; group.visible = false; M.field = M.lister = M.sower = M.lie = M.roam = null; M.stats = { blocks: 0, squares: 0, hidden: 0, roots: 0, blades: 0, triangles: 0, draws: 0, flowers: 0, ms: 0 }; };
  M.dispose = () => { M.clear(); world.remove(group); };
  // M.turn({ season, autumn, drought, mix, tall }, u, at): another time of year, little by little: u goes from 0 to 1 while a world is played (../turning.js)
  const yearly = createYear({ tableOf, now: () => (M.on ? { field: M.field, table, last } : null), become: (next) => { last = next; place({}); }, tell: () => { T.table.image.data = packed(table); T.table.needsUpdate = true; }, whole: () => { overall(); squares.clear(); lastAt[0] = 1e9; } }); M.turn = yearly.turn; M.turning = yearly.busy;

  // a country that goes along: what comes in ahead, for so many ms; and the ground's own corners, where it has slid or the eye has gone on. (The wide maps are sent when a row of squares is there, not with each of them, and not in a frame in which the near ones go)
  let sentWide = 0; const along = (eye, ms) => { const R = M.roam, G = S.G, more = R.step(eye[0], eye[2], ms); if (R.ground(eye[0], eye[2])) T.lie.needsUpdate = true; const to = Math.min(R.clear, (R.W / 2 - TILE) * 0.95), was = G.rim.value.y; G.rim.value.y = to < was || ms > 1e8 ? to : Math.min(to, was + 0.5); G.rim.value.x = G.rim.value.y * 0.72; return more; };
  const send = (now) => { const F = M.field, near = F.dirty.near && (now || !F.waiting() || frame - sent > 5); if (F.dirty.wide && !(M.roam && !now && (near || frame - sentWide < 10))) { sentWide = frame; for (const k of ['widePlace', 'wideGroom', 'seen']) T[k].needsUpdate = true; F.dirty.wide = false; } if (near) { T.place.needsUpdate = T.groom.needsUpdate = true; F.dirty.near = false; sent = frame; S.G.near.value.set(F.x, F.z, F.ready, F.span); } };

  // The maps that the first picture seen from here needs, in small pieces, for a page that somebody is looking at (engine.js ahead). What it hands back is how far along it is, 0 to 1
  M.laying = function* (eye) {
    if (!M.on) return; const F = M.field, t0 = performance.now(); if (M.roam) { for (let i = 0; i < 400 && along(eye, 10); i++) yield 0.4; if (unlaid) lay(); }
    else if (unlaid) { for (const f of F.whole()) { if (M.field !== F || !unlaid) return; yield 0.7 * f; } unlaid = false; overall(); squares.clear(); lastAt[0] = 1e9; }
    if (!M.numbers || !tech('grass')) return; F.move(eye[0], eye[2]); while (F.waiting() && performance.now() - t0 < 6000) { F.work(10); yield 0.8; }
  };
  // ---- every frame
  M.update = (eye, dt, camera) => {
    if (!M.on) return; const t0 = performance.now(), G = S.G, F = M.field; frame++; if (E.tier !== M.tier) { const wore = dressed.map((d) => d.mesh); M.build(last); for (const m of wore) M.dress(m); return M.update(eye, dt, camera); }      // (another quality was chosen)
    if (M.roam) { along(eye, unlaid ? 1e9 : (BUDGET[M.tier] || 1) * 0.6); if (M.numbers) { const far = Math.min(TIERS[M.tier].reach, M.roam.room * zoomOf(camera.fov * Math.PI / 180, renderer.getDrawingBufferSize(V2).y)); if (far !== M.numbers.reach) { M.numbers.reach = M.lister.tier.reach = far; G.tier.value.z = far; } } }      // (no blade beyond where there is a map: a longer lens would see further)
    lay(); const drawn = !!M.numbers && tech('grass'), ink = (E.look.ink || 0) > 0.01; if (M.groomed !== tech('grooming')) { const was = M.groomed; M.groomed = tech('grooming'); if (was !== undefined) { place({}); again([[-1e9, -1e9, 1e9, 1e9]]); } } redress();
    G.afar.value = tech('farGrass') ? 1 : 0; G.sky.value = scene.environmentIntensity ?? 1; if (shownSky !== scene.environment) { shownSky = scene.environment; for (const n of G.envs) if (shownSky) n.value = shownSky; }
    yearly.step();      // (a year that turns lays the land's grass down anew, some rows in each picture: turn.js)
    const w = E.wind || {}, L = E.look; G.blow.value.set(w.x ?? 0.84, w.z ?? 0.54, w.power ?? 0.35); const air = E.weather, rain = L.rain ?? (air?.kind === 'rain' ? air.amount : 0); M.wet = rain > 0 ? Math.min(1, (M.wet || 0) + dt * rain / 14) : Math.max(0, (M.wet || 0) - dt / 90); G.wet.value = L.wet ?? air?.wet ?? M.wet; G.rain.value = rain;      // (E.weather: { kind, amount, white, wet }, where rain and snow are drawn. How white it is comes by look.snow)
    G.frost.value = L.frost || 0; G.dark.value = Math.max(0.12, Math.exp(-0.75 / Math.max(0.3, sky.dir[1]))); G.eye.value.set(eye[0], eye[1], eye[2]);
    renderer.getDrawingBufferSize(V2); const fov = camera.fov * Math.PI / 180, zoom = zoomOf(fov, V2.y); G.zoom.value = zoom; G.px.value = 2 * Math.tan(fov / 2) / Math.max(1, V2.y) * (M.tier === 'low' ? SOFTER : 1);
    G.bare.value = drawn ? 0 : 1; if (!drawn) { for (const m of [...meshes, flora?.mesh, caster]) if (m) m.visible = false; M.stats.blocks = M.stats.blades = M.stats.draws = M.stats.triangles = M.stats.flowers = 0; if (F.dirty.wide) send(!M.roam || frame < 3); M.stats.ms = performance.now() - t0; return; }
    const tier = M.numbers; if (!meshes.length) arm();
    // the maps round the eye: at once where there are none yet, then as time allows
    // (the first time all of them, whatever it takes up to FIRST: it is one frame of those a world begins with, when shaders are made and nobody has seen it yet)
    F.move(eye[0], eye[2]); const none = F.ready < 6; if (F.waiting()) F.work(!F.made ? FIRST : none ? 60 : BUDGET[M.tier] || 1); send(none); if (!F.dirty.near) G.near.value.set(F.x, F.z, F.ready, F.span);
    PV.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); sidesOf(PV.elements, planes, E.backend === 'webgpu');
    eyeOf[0] = eye[0]; eyeOf[1] = eye[1]; eyeOf[2] = eye[2]; how.zoom = zoom; how.high = tier.high; how.calm = calm; calm = false; const Q = M.lister.look(how); G.tier.value.y = Q.tier.from; T.list.image.data.set(Q.rows.subarray(0, Q.blocks * 4)); T.list.needsUpdate = true;
    const press = E.press, trod = tech('trodden'); if (trod) press.tick(dt, eye[0], eye[2]); G.press.value.set(press.x, press.z, press.span, trod ? 1 : 0); if (press.changed) { T.press.needsUpdate = true; press.changed = false; }
    let tris = 0, draws = 0; meshes.forEach((m, l) => { const n = Q.counts[l]; m.visible = n > 0; m.userData.first = Q.starts[l]; if (!K) m.geometry.instanceCount = Math.max(1, n * tier.block); m.layers.set(ink || l === 2 ? BEAUTY_ONLY : 0); if (n) { tris += n * tier.block * sides(tier, l); draws += l === 2 || M.tier === 'low' || ink ? 1 : 2; } }); if (caster) { caster.visible = Q.counts[0] > 0 && tech('shadows'); caster.userData.first = 0; if (!K) caster.geometry.instanceCount = Math.max(1, Q.counts[0] * tier.block); if (caster.visible) draws++; }
    if (K) K.run(Q, camera);
    const jump = Math.hypot(eye[0] - lastAt[0], eye[2] - lastAt[2]), turned = planes[0] + planes[4] * 3 + planes[9] * 7; if (jump > 0.6 || Math.abs(turned - flowerTurn) > 0.02 || flora.wait) { flora.wait = pickFlowers(eye, jump > 40); if (jump > 0.6) lastAt = [eye[0], eye[1], eye[2]]; flowerTurn = turned; } if (flora.mesh.visible) draws += M.tier === 'low' ? 1 : 2; flora.mesh.layers.set(ink ? BEAUTY_ONLY : 0);
    const st = M.stats; st.blocks = Q.blocks; st.squares = Q.squares; st.hidden = Q.hidden; st.roots = Q.blocks * tier.block; st.blades = st.roots * tier.tips; st.triangles = tris; st.draws = draws; st.ms = st.ms * 0.9 + (performance.now() - t0) * 0.1;
  };

  // each blade that is drawn just now, as sow.js works it out: fn(blade, how far it is grown 0..1, metres from the eye)
  M.roots = (fn, skip = 1) => { const Q = M.lister, r = BLADE(), z = S.G.zoom.value; let n = 0; for (let b = 0; b < Q.blocks; b++) for (let k = 0; k < Q.block; k += skip) { const e = b * 4; M.sower.blade(Q.rows[e], Q.rows[e + 1], Q.rows[e + 2] + k * Q.rows[e + 3], r); if (!r.ok) continue; const d = Math.hypot(r.x - eyeOf[0], r.y - eyeOf[1], r.z - eyeOf[2]), up = grown(density(Q.tier, d * z) * r.thick, r.rank); if (up > 0) { n++; fn(r, up, d); } } return n; };
  M.flowers = (fn) => { const a = flora.buf.array; for (let k = 0; k < M.stats.flowers; k++) fn(a.subarray(k * EACH, (k + 1) * EACH)); };
  M.shader = () => S; M.picture = (name) => T[name];      // (for the tour, and whoever wants to look)
  void clamp; return M;
}

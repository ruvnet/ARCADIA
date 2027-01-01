// Thrifty shadows. A shadow map is the scene drawn again from the light, and a frame used to draw it whole every time: three
// cascades of the sun were two thirds of all a page handed to the graphics card. But most of what throws a shadow never moves.
// So for each of the sun's maps there may be two: one of the things that stand still, drawn once and kept, and the one the picture
// is lit by, which is that one copied and whatever moves drawn over it. Then
//   - the kept map is drawn afresh only when something in it changed, the sun moved, or the camera is about to look past its edge
//     (it is laid a little wider than the camera needs, with that many more pixels, so its grain is what it was);
//   - the copying and the moving things are done only when one of them has moved by half a pixel of the map since the last time, or
//     has come or gone. Leaves in the wind take a dozen frames over that; somebody walking takes one;
//   - a moving thing is drawn only into a map in which its shadow can fall on something the camera sees by that map;
//   - nothing smaller than two of a map's pixels is drawn into it.
// Where the camera turns so fast that a kept map would not last, everything is drawn straight into the one map, as it always was.
// (Kept shadows are an old idea in engines: Unreal's cached shadow maps, Unity's "still things on demand, moving ones always".)
// A lantern's map has six sides; each is drawn again only when something in its reach has moved there.
//
//   const H = createShade(see);  H.plan(casters)  every frame, before the picture is drawn: who needs what
//   H.of(camera)                 the map this camera belongs to while it is being drawn, with the list of what goes into it
import { THREE } from './lib.js';
import { SIGHT, cornersOf, slab, reachOf, throwsInto, lightAxes, REACH } from './sight.js';

const SPARE = 1 / 16, SOFT = 4;      // how much wider than needed a kept map is laid, as a share of it; how many of its pixels a soft edge reaches
const LASTS = 0.45, REST = 24;       // more than this share of frames spent laying it afresh and it is not worth keeping; how long before that is tried again
const v = new THREE.Vector3(), was = new THREE.Vector3(), then = new THREE.Vector3(), m4 = new THREE.Matrix4(), way = new THREE.Vector3(), clear = new THREE.Color();
// which way each side of a lantern's map looks and what is up there, as three.js has them: the two kinds of card number a cube's sides differently
const WAY = { gpu: [[-1, 0, 0], [1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]], gl: [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]] };
const UP = { gpu: [[0, 1, 0], [0, 1, 0], [0, 0, -1], [0, 0, 1], [0, 1, 0], [0, 1, 0]], gl: [[0, -1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1], [0, -1, 0], [0, -1, 0]] };

export function createShade(see) {
  const { renderer, scene } = see, all = new Map(), byCamera = new WeakMap(), C = new Float64Array(24), D = new Float64Array(24), thrift = () => see.tech.on('thrift'), size = (l) => l.shadow.mapSize.x, side = () => (renderer.coordinateSystem === THREE.WebGPUCoordinateSystem ? 'gpu' : 'gl');
  const S = { maps: all, drawn: 0, kept: 0, faces: 0, fresh: 0 };      // (this frame: maps drawn into, kept maps made afresh, lantern sides drawn)
  const along = (L, k, p) => L[k] * p[0] + L[k + 1] * p[1] + L[k + 2] * p[2];
  S.again = () => { for (const K of all.values()) if (K) K.keep = false; };      // (what throws the shadows is drawn in another way from now on: a technique was switched)

  // ---- one of the sun's maps, or a set's key light: a box laid along the light
  function board(light, node, cascade) {
    const shadow = light.shadow, K = { light, node, shadow, camera: shadow.camera, cascade, base: size(light), first: true, still: null, stillIs: false, keep: false, L: new Float64Array(9), R: new Float64Array(REACH), at: [0, 0, 0], dir: [0, 0, 0], half: 0, texel: 1, epoch: -1, todo: null, list: [], movers: [], laid: new Map(), rate: 0, rest: 0, want: { at: [0, 0, 0], dir: [0, 0, 0], half: 0 } };
    node.renderShadow = (frame) => draw(K, frame); byCamera.set(shadow.camera, K); return K;
  }
  const letGo = (K) => { if (K.still) { K.still.depthTexture?.dispose(); K.still.dispose(); K.still = null; } K.stillIs = K.keep = false; K.laid.clear(); };

  // Where the map would be laid if it were laid now (as sky.js and three have it): where its light stands, half its width, the way the light goes
  function wanted(K, csm) {
    const sun = K.cascade != null ? csm.light : K.light, cam = K.camera, L = K.L, w = K.want; v.subVectors(sun.target.position, sun.position).normalize(); w.dir[0] = v.x; w.dir[1] = v.y; w.dir[2] = v.z; lightAxes(v.x, v.y, v.z, L); w.half = cam.right;      // (sky.js, and three for the cascades, set the camera's width afresh every frame: what it says now is what is asked for)
    if (K.cascade == null) { const p = K.light.position; w.at[0] = p.x; w.at[1] = p.y; w.at[2] = p.z; return w; }
    const f = csm.frustums[K.cascade].vertices, e = see.camera.matrixWorld.elements, p = [0, 0, 0]; let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity, near = Infinity;
    for (const four of [f.near, f.far]) for (const q of four) { p[0] = e[0] * q.x + e[4] * q.y + e[8] * q.z + e[12]; p[1] = e[1] * q.x + e[5] * q.y + e[9] * q.z + e[13]; p[2] = e[2] * q.x + e[6] * q.y + e[10] * q.z + e[14]; const a = along(L, 0, p), b = along(L, 3, p), c = along(L, 6, p); if (a < u0) u0 = a; if (a > u1) u1 = a; if (b < v0) v0 = b; if (b > v1) v1 = b; if (c < near) near = c; }
    const a = (u0 + u1) / 2, b = (v0 + v1) / 2, c = near - csm.lightMargin; for (let k = 0; k < 3; k++) w.at[k] = L[k] * a + L[3 + k] * b + L[6 + k] * c; return w;
  }
  // Which part of what the camera sees is lit by this map: its corners, in D. For a cascade, the depths it answers for and the span over
  // which it is blended with its neighbour (three's CSMShadowNode); for a single map, everything as far off as its box goes
  function slice(K, csm) {
    const cam = see.camera, near = cam.near, far = cam.far, share = (d) => Math.max(0, Math.min(1, (d - near) / (far - near)));
    if (K.cascade != null) { const b = csm._cascades[K.cascade], span = Math.min(csm.maxFar, far) - near; slab(C, share(near + span * (b.x - 0.13 * b.x * b.x)), share(near + span * (K.cascade === csm.cascades - 1 ? b.y : b.y + 0.13 * b.y * b.y)), D); return; }
    const e = cam.matrixWorld.elements, w = K.want, L = K.L; let deep = near;
    for (let k = 0; k < 8; k++) { const a = k & 1 ? w.half : -w.half, b = k & 2 ? w.half : -w.half, c = k & 4 ? K.camera.far : 0; let d = 0; for (let q = 0; q < 3; q++) d -= (w.at[q] + L[q] * a + L[3 + q] * b + L[6 + q] * c - e[12 + q]) * e[8 + q]; if (d > deep) deep = d; }
    slab(C, 0, Math.max(1e-4, share(deep)), D);
  }
  // Does the map as it lies hold what it must? How much room is left at its edge, as a share of its half width; less than nothing: no.
  function room(K) {
    const L = K.L, u = along(L, 0, K.at), h = along(L, 3, K.at), z = along(L, 6, K.at);
    if (K.cascade == null) { const w = K.want.at; if (Math.abs(along(L, 6, w) - z) > 12) return -1; return (K.half - K.want.half - Math.max(Math.abs(along(L, 0, w) - u), Math.abs(along(L, 3, w) - h))) / K.half; }      // (a single map holds its whole box: it must hold the box asked for)
    let worst = 0, top = Infinity, end = -Infinity; const p = [0, 0, 0];
    for (let k = 0; k < 8; k++) { p[0] = D[k * 3]; p[1] = D[k * 3 + 1]; p[2] = D[k * 3 + 2]; const a = Math.abs(along(L, 0, p) - u), b = Math.abs(along(L, 3, p) - h), c = along(L, 6, p) - z; if (a > worst) worst = a; if (b > worst) worst = b; if (c < top) top = c; if (c > end) end = c; }
    if (top < 60 || end > K.camera.far - 2) return -1;      // (the light must stand well back from the slice, or what throws a shadow into it from above is cut off)
    return (K.half - SOFT * K.texel - worst) / K.half;
  }
  // lay the map: where, how wide; on a grid of its own pixels, so that what stands still falls on the same ones every time
  function lay(K, px) {
    const L = K.L, w = K.want, h = w.half * px / K.base, t = K.texel = 2 * h / px, a = Math.floor(along(L, 0, w.at) / t) * t, b = Math.floor(along(L, 3, w.at) / t) * t, c = along(L, 6, w.at); K.half = h; K.keep = false;
    for (let k = 0; k < 3; k++) { K.at[k] = L[k] * a + L[3 + k] * b + L[6 + k] * c; K.dir[k] = w.dir[k]; }
  }
  // put the light and its camera where the map lies while three takes the map's matrix from them; the light itself stays where the sky has it
  function stand(K) {
    const { light: l, camera: c } = K, p = l.position, t = l.target.position; if (c.right !== K.half || c.left !== -K.half) { c.left = c.bottom = -K.half; c.right = c.top = K.half; c.updateProjectionMatrix(); }
    was.copy(p); then.copy(t); p.set(K.at[0], K.at[1], K.at[2]); t.set(K.at[0] + K.dir[0] * 60, K.at[1] + K.dir[1] * 60, K.at[2] + K.dir[2] * 60); l.updateMatrixWorld(); l.target.updateMatrixWorld(); K.shadow.updateMatrices(l); p.copy(was); t.copy(then); l.updateMatrixWorld(); l.target.updateMatrixWorld();
  }
  S.inBox = (K, x, y, z, r) => { const L = K.L; x -= K.at[0]; y -= K.at[1]; z -= K.at[2]; if (Math.abs(L[0] * x + L[1] * y + L[2] * z) > K.half + r || Math.abs(L[3] * x + L[4] * y + L[5] * z) > K.half + r) return false; const d = L[6] * x + L[7] * y + L[8] * z; return d > -r && d < K.camera.far + r; };
  // how large a pixel of a map is where a thing stands
  S.grain = (K, t) => { if (!K.cube) return K.texel; const o = t.i * SIGHT, B = see.B; return 3 * Math.max(0.4, Math.hypot(B[o] - K.at[0], B[o + 1] - K.at[1], B[o + 2] - K.at[2])) / size(K.light); };      // (a lantern's: two metres to the picture at a metre's distance; its soft edge is allowed for)
  const sees = (t, mask) => ((t.kin ? 1 : t.mask) & mask) !== 0;      // (does this map look at it? What is drawn in lists with its kin is like any other thing)
  const holds = (K, i) => { const B = see.B, o = i * SIGHT; return S.inBox(K, B[o], B[o + 1], B[o + 2], B[o + 6]); };

  function planBoard(K, csm) {
    K.todo = null; if (K.first || !thrift()) { if (!thrift()) { letGo(K); if (size(K.light) !== K.base) { K.shadow.mapSize.set(K.base, K.base); K.first = true; } } K.todo = 'plain'; return; }
    const w = wanted(K, csm), px = K.base + 2 * Math.round(K.base * SPARE / 16) * 8; slice(K, csm);
    const turned = Math.abs(w.dir[0] - K.dir[0]) + Math.abs(w.dir[1] - K.dir[1]) + Math.abs(w.dir[2] - K.dir[2]) > 2e-5, left = !K.half || turned ? -1 : room(K), wide = K.half ? w.half * px / K.base / K.half : 0, lasts = left >= 0 && wide > 0.86;
    let fresh = !lasts || !K.keep || (K.epoch !== see.epoch && see.changedIn(K)); if (!fresh && left < SPARE * 0.35 && S.fresh === 0) fresh = true;      // (its edge is near, and nobody else is being drawn afresh just now: better this frame than the next)
    K.epoch = see.epoch; K.rate += ((lasts ? 0 : 1) - K.rate) * 0.08; if (K.rest > 0) K.rest--; else if (K.rate > LASTS) K.rest = REST;
    if (size(K.light) !== px) { K.shadow.mapSize.set(px, px); fresh = true; }
    if (fresh || K.rest) lay(K, px); reachOf(D, K.L, K.R, SOFT * K.texel + 0.05);
    if (K.rest) { gather(K, true); K.todo = 'whole'; S.fresh++; return; }      // (not worth keeping while it does not last: all of it, but only what throws its shadow where the camera looks)
    const move = gather(K, false); if (fresh) { S.fresh++; K.todo = 'fresh'; } else if (move) K.todo = 'moved';
  }
  // everything that stands still inside the box, and is not too small for it
  function stills(K) {
    const s = see.slots, mask = K.camera.layers.mask, L = K.list; L.length = 0;
    for (const i of see.now) { const t = s[i]; if (t.casts && !t.moves && sees(t, mask) && see.B[i * SIGHT + 6] >= K.texel && holds(K, i)) L.push(i); } return L;
  }
  // what moves and throws its shadow where the camera looks; and whether any of it has moved by more than half a pixel since it was last drawn
  function gather(K, whole) {
    const s = see.slots, mask = K.camera.layers.mask, L = K.movers, half = K.texel * 0.5; L.length = 0; let moved = false, same = 0;
    for (const i of see.now) { const t = s[i]; if (!t.casts || !(whole || t.moves) || !sees(t, mask) || see.B[i * SIGHT + 6] < K.texel || !throwsInto(K.R, K.L, see.B, i) || !holds(K, i)) continue; L.push(i);
      if (!whole) { const was = K.laid.get(t); if (was === undefined || Math.abs(t.odo - was) > half) moved = true; else same++; } }
    return moved || same !== K.laid.size;
  }

  // Called by three in the middle of the picture, with the map as the target. What was planned is taken as done only here: a frame in which
  // nothing lit is drawn asks for no shadows, and the plan is made again for the next.
  function draw(K, frame) {
    const { node, shadow, light } = K, map = node.shadowMap, r = frame.renderer, go = (list) => { see.pass = { K, list }; try { r.render(scene, K.camera); } finally { see.pass = null; } }; map.setSize(shadow.mapSize.width, shadow.mapSize.height, map.depth); S.drawn++;
    if (!K.todo || K.todo === 'plain') { shadow.updateMatrices(light); K.first = K.keep = false; go(see.on ? see.lit(K.camera) : null); K.made = map; K.wide = map.width; return; }
    stand(K); K.laid.clear(); if (K.todo === 'whole') { K.stillIs = K.keep = false; go(K.movers); K.made = map; K.wide = map.width; return; }
    for (const i of K.movers) K.laid.set(see.slots[i], see.slots[i].odo);
    if (K.todo === 'fresh') { K.keep = true; K.stillIs = false; stills(K); S.kept++; if (!K.movers.length) { go(K.list); K.made = map; K.wide = map.width; return; } }      // (nothing moves here just now: no second map is needed)
    if (!K.stillIs) {
      if (K.still && K.still.width !== shadow.mapSize.width) { K.still.depthTexture?.dispose(); K.still.dispose(); K.still = null; }
      if (!K.still) { const d = new THREE.DepthTexture(shadow.mapSize.width, shadow.mapSize.height); d.name = 'StillShadowDepth'; K.still = new THREE.RenderTarget(shadow.mapSize.width, shadow.mapSize.height, { format: map.texture.format, type: map.texture.type, depthTexture: d }); K.still.texture.name = 'StillShadowMap'; }
      if (K.todo !== 'fresh') stills(K); r.setRenderTarget(K.still); go(K.list); K.stillIs = true; }
    if (K.made !== map || K.wide !== map.width) { K.made = map; K.wide = map.width; r.setRenderTarget(map); r.clear(); }      // (a map that is new, or has another size, is made by the first drawing into it, and wiped by it: that must come before the copy)
    r.copyTextureToTexture(K.still.depthTexture, map.depthTexture); r.setRenderTarget(map); if (!K.movers.length) return;
    const auto = r.autoClear; r.autoClear = false; try { go(K.movers); } finally { r.autoClear = auto; }
  }

  // ---- a lantern: a map with six sides
  function cube(light, node) {
    const K = { light, node, shadow: light.shadow, camera: light.shadow.camera, cube: true, first: true, at: [NaN, 0, 0], far: 0, mask: 0, epoch: -1, sides: Array.from({ length: 6 }, () => ({ due: true, list: [], laid: new Map() })), todo: null };
    node.renderShadow = (frame) => drawCube(K, frame); byCamera.set(K.camera, K); return K;
  }
  // does a box reach into the side of the cube that looks along axis a, with sign s? (a pyramid with a right angle at its tip)
  const reaches = (B, o, p, a, s, far) => { const c = s * (B[o + a] - p[a]), e = c + B[o + 3 + a]; if (e <= 0 || c - B[o + 3 + a] > far) return false; for (let k = 0; k < 3; k++) if (k !== a && Math.abs(B[o + k] - p[k]) - B[o + 3 + k] > e) return false; return true; };
  S.into = (K, f, W, o) => { const w = WAY[side()][f], a = w[0] ? 0 : w[1] ? 1 : 2; return reaches(W, o, K.at, a, w[a], K.far); };      // (a box into one side)
  function planCube(K) {
    const l = K.light, at = [0, 0, 0], far = l.distance || K.camera.far, B = see.B, s = see.slots, mask = K.camera.layers.mask, ways = WAY[side()], half = far / size(l) * 0.8;      // (a pixel of the map at two metres: its edges are two and a half pixels soft)
    v.setFromMatrixPosition(l.matrixWorld).toArray(at);
    K.plain = K.first || !thrift() || K.px !== size(l); K.px = size(l); const again = K.plain || !(Math.abs(at[0] - K.at[0]) + Math.abs(at[1] - K.at[1]) + Math.abs(at[2] - K.at[2]) < 1e-4) || far !== K.far || mask !== K.mask || (K.epoch !== see.epoch && see.changedNear(K, at, far)); K.epoch = see.epoch; K.at = at; K.far = far; K.mask = mask; K.todo = K.plain ? 'sides' : null; if (K.plain && !see.on) return;
    for (let f = 0; f < 6; f++) {
      const q = K.sides[f], a = ways[f][0] ? 0 : ways[f][1] ? 1 : 2; q.list.length = 0; let same = 0; if (again) q.due = true;
      for (const i of see.now) { const t = s[i], o = i * SIGHT; if (!t.casts || !sees(t, mask) || Math.hypot(B[o] - at[0], B[o + 1] - at[1], B[o + 2] - at[2]) > far + B[o + 6] || !reaches(B, o, at, a, ways[f][a], far) || (t.room && !see.reaches(t, at, a, ways[f][a]))) continue; q.list.push(i);
        if (t.moves) { const was = q.laid.get(t); if (was === undefined || Math.abs(t.odo - was) > half) q.due = true; else same++; } }
      if (same !== q.laid.size) q.due = true; if (q.due) K.todo = 'sides';
    }
  }
  function drawCube(K, frame) {
    const { node, shadow, light } = K, map = node.shadowMap, r = frame.renderer, cam = K.camera, at = side(); map.setSize(shadow.mapSize.width, shadow.mapSize.width); S.drawn++;
    const auto = r.autoClear, back = r.getClearColor(clear), alpha = r.getClearAlpha(), far = light.distance || cam.far; r.autoClear = false; r.setClearColor(shadow.clearColor, shadow.clearAlpha); if (far !== cam.far) { cam.far = far; cam.updateProjectionMatrix(); }
    v.setFromMatrixPosition(light.matrixWorld); shadow.matrix.makeTranslation(-v.x, -v.y, -v.z);
    for (let f = 0; f < 6; f++) { const q = K.sides[f]; if (!K.plain && !q.due) continue; q.due = false; q.laid.clear(); if (see.on) for (const i of q.list) { const t = see.slots[i]; if (t.moves) q.laid.set(t, t.odo); } S.faces++; r.setRenderTarget(map, f); r.clear(); if (see.on && !q.list.length) continue;
      cam.position.copy(v); way.fromArray(WAY[at][f]).add(v); cam.up.fromArray(UP[at][f]); cam.lookAt(way); cam.updateMatrixWorld(); m4.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); shadow._frustum?.setFromProjectionMatrix(m4, cam.coordinateSystem, cam.reversedDepth);
      see.pass = { K, list: see.on ? q.list : null, side: f }; try { r.render(scene, cam); } finally { see.pass = null; } }
    r.autoClear = auto; r.setClearColor(back, alpha); K.first = false;
  }

  // ---- every frame
  S.plan = (casters) => {
    S.fresh = S.drawn = S.kept = S.faces = 0; const csm = see.csm; cornersOf(see.inv, see.zero, C);
    for (const l of casters) {
      const by = l.follows || l, lit = by.visible && by.intensity > 0 && !(thrift() && l.shadow.intensity === 0); l.shadow.autoUpdate = false; let K = all.get(l);
      if (K === undefined) { let node = null, n = null;
        if (l.follows) { n = csm ? csm.lights.indexOf(l) : -1; node = n < 0 ? null : csm._shadowNodes[n]; }
        else if (l.shadow.shadowNode === undefined) node = l.shadow.shadowNode = l.isPointLight ? new THREE.PointShadowNode(l) : new THREE.ShadowNode(l);      // (three makes one of these itself when none is given: this one is ours to steer)
        K = !node?.isShadowNode ? null : l.isPointLight ? cube(l, node) : board(l, node, l.follows ? n : null); all.set(l, K); l.addEventListener?.('dispose', () => { const Q = all.get(l); if (Q && !Q.cube) letGo(Q); all.delete(l); }); }
      if (!K) { l.shadow.needsUpdate = lit; continue; }      // (the sun itself, where cascades stand in for it: it has no map of its own)
      if (!lit) { l.shadow.needsUpdate = false; if (!K.dark) { K.dark = true; if (!K.cube) letGo(K); } continue; } if (K.dark) { K.dark = false; if (K.cube) for (const q of K.sides) q.due = true; }
      if (K.cube) planCube(K); else planBoard(K, csm); l.shadow.needsUpdate = !!K.todo;
    }
  };
  S.of = (camera) => byCamera.get(camera) || null;
  S.forget = () => { for (const K of all.values()) if (K && !K.cube) letGo(K); };      // (another world: what was kept of the last is let go)
  S.bytes = () => { let n = 0; for (const K of all.values()) if (K?.still) n += K.still.width * K.still.height * 8; return n; };
  S.dispose = () => { S.forget(); all.clear(); };
  return S;
}

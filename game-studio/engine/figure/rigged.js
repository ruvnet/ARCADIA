// A figure that arrives as a file: a rigged glTF with its own clips (docs/ADR-001.txt: the hero is a GLB an artist made or cleaned
// up, not something generated in the page; docs/HERO.md says what the file must hold). Until an artist's file is there, the one in
// assets/heroes/wanderer is a stand-in built by tools/alley/hero.py, and the manifest says so.
//
//   E.heroes.know(manifest.heroes)                  what there is: { id: { label, file (its hero.json), height, standin } }
//   const B = createRigged(E, 'wanderer')           a body to be seen in, at once; it is empty until its file has come
//   B.place(x, y, z, yaw); B.move(dt); B.hidden = true; B.destroy();
//
// What move() does each frame, in this order: plays idle and walk blended by how fast the figure is really going (0.2 s from one to
// the other, the walk's rate matched to the ground covered so that feet do not slide); sets each foot on the ground under it and
// lowers the hips to let the lower one reach (two-bone IK); steps the cloak (verlet at a fixed 60 Hz, pinned at the shoulders,
// kept off the body by capsules that ride on the bones); and reads the light in mid-air where the figure stands.
import { THREE } from '../render/lib.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import { SURFACES } from '../render/surfaces.js';
import { MOVING_SHADOW } from '../render/sky.js';
import { patient } from '../net.js';

const FADE = 0.2, STEP = 1 / 60, clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export function createHeroes(E, o = {}) {
  const base = o.base || '', binary = o.forms === 'binary', known = new Map(), loaded = new Map(), loading = new Map(), wait = o.patience;
  const bytesOf = async (url) => {
    const r = await patient(base + url, { wait, name: url });      // (asked for with patience: net.js)
    if (!/\.txt$/i.test(url)) return r.arrayBuffer();
    const bin = atob((await r.text()).trim()), out = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);      // the same bytes, sent as text
    return out.buffer;
  };
  async function read(id) {
    const d = known.get(id); if (!d) throw new Error(`no hero called "${id}"`);
    const dir = d.file.replace(/[^/]*$/, ''), info = JSON.parse(await (await patient(base + d.file, { wait, name: d.file })).text()); if (info.format !== 'arcadia.hero/1') throw new Error(`${d.file} is not an Arcadia hero`);
    const gltf = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(await bytesOf(dir + (binary ? info.files.glb : info.files.text)), '');
    gltf.scene.traverse((m) => { if (m.isMesh) { m.userData.surface = m.material?.name || 'plain'; m.material?.dispose?.(); } });
    return { id, info, scene: gltf.scene, clips: gltf.animations };
  }
  return {
    know(list) { for (const [id, d] of Object.entries(list || {})) known.set(id, d); },
    has: (id) => known.has(id), about: (id) => known.get(id) || null, ready: (id) => loaded.has(id), get: (id) => loaded.get(id) || null, ids: () => [...known.keys()],
    load(id) { if (loaded.has(id)) return Promise.resolve(loaded.get(id)); if (!loading.has(id)) loading.set(id, read(id).then((A) => { loaded.set(id, A); loading.delete(id); return A; }, (err) => { loading.delete(id); throw err; })); return loading.get(id); },
  };
}

// ---- one mesh to throw the whole body's shadow ----
// A figure made of ten materials is ten draws, and a shadow map draws everything again: once for the key light and six times for
// each lantern that throws shadows. So the parts themselves throw none; one mesh of all of them, on the same skeleton and on a
// layer only shadow cameras look at, throws it for them.
function shadowTwin(parts) {
  let nv = 0, ni = 0; for (const m of parts) { nv += m.geometry.attributes.position.count; ni += m.geometry.index.count; }
  const P = new Float32Array(nv * 3), J = new Uint16Array(nv * 4), W = new Float32Array(nv * 4), I = new Uint32Array(ni); let v0 = 0, i0 = 0;
  for (const m of parts) {
    const g = m.geometry, p = g.attributes.position, j = g.attributes.skinIndex, w = g.attributes.skinWeight;
    for (let i = 0; i < p.count; i++) { P[(v0 + i) * 3] = p.getX(i); P[(v0 + i) * 3 + 1] = p.getY(i); P[(v0 + i) * 3 + 2] = p.getZ(i); for (let k = 0; k < 4; k++) { J[(v0 + i) * 4 + k] = j.getComponent(i, k); W[(v0 + i) * 4 + k] = w.getComponent(i, k); } }
    for (let i = 0; i < g.index.count; i++) I[i0 + i] = g.index.getX(i) + v0;
    v0 += p.count; i0 += g.index.count;
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('skinIndex', new THREE.BufferAttribute(J, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(W, 4)); g.setIndex(new THREE.BufferAttribute(I, 1));
  const mat = new THREE.MeshBasicNodeMaterial(); mat.name = 'figure:shadow'; mat.side = THREE.DoubleSide;
  const twin = new THREE.SkinnedMesh(g, mat); twin.name = 'shadow'; twin.bind(parts[0].skeleton, parts[0].bindMatrix); twin.castShadow = true; twin.receiveShadow = false; twin.frustumCulled = false; twin.layers.set(MOVING_SHADOW);
  parts[0].parent.add(twin); return twin;
}

// ---- the cloak: a sheet of points, each remembering where it was ----
// skinned: the cloak as the file has it (skinned, hanging still); where its skin would put each point is where the cloth is drawn
// back to, wholly at the shoulders (pinned) and hardly at all at the hem. sheet: { cols, rows }. capsules(): [{ a, b, r }] in the world.
function createCloth(E, skinned, sheet, capsules) {
  const g = skinned.geometry, pos = g.attributes.position, at = g.attributes.uv1 || g.attributes.uv2, col = g.attributes.color, nc = sheet.cols, nr = sheet.rows, N = nc * nr;
  if (!at || pos.count < N) return null;
  // which point of the sheet each vertex is (a vertex may have been doubled on the way here), and one vertex to ask the skin about
  const cell = new Int32Array(pos.count), ask = new Int32Array(N).fill(-1), pin = new Float32Array(N), v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) { const c = Math.round(at.getX(i) * (nc - 1)), r = Math.round((1 - at.getY(i)) * (nr - 1)), k = clamp(r, 0, nr - 1) * nc + clamp(c, 0, nc - 1); cell[i] = k; if (ask[k] < 0) { ask[k] = i; pin[k] = col ? col.getY(i) : (r <= 1 ? 1 : 0); } }
  for (let k = 0; k < N; k++) if (ask[k] < 0) return null;
  const P = new Float32Array(N * 3), Q = new Float32Array(N * 3), T = new Float32Array(N * 3), rest = new Float32Array(N * 3), nrm = new Float32Array(N * 3);
  for (let k = 0; k < N; k++) { rest[k * 3] = pos.getX(ask[k]); rest[k * 3 + 1] = pos.getY(ask[k]); rest[k * 3 + 2] = pos.getZ(ask[k]); }
  // what holds the sheet together: neighbours along and down, the diagonals of each square, and every second point (so it does not fold flat)
  const links = [], link = (a, b, k) => { const dx = rest[a * 3] - rest[b * 3], dy = rest[a * 3 + 1] - rest[b * 3 + 1], dz = rest[a * 3 + 2] - rest[b * 3 + 2]; links.push(a, b, Math.hypot(dx, dy, dz), k); };
  for (let r = 0; r < nr; r++) for (let c = 0; c < nc; c++) {
    const k = r * nc + c;
    if (c + 1 < nc) link(k, k + 1, 1); if (r + 1 < nr) link(k, k + nc, 1);
    if (c + 1 < nc && r + 1 < nr) { link(k, k + nc + 1, 0.6); link(k + 1, k + nc, 0.6); }
    if (c + 2 < nc) link(k, k + 2, 0.25); if (r + 2 < nr) link(k, k + 2 * nc, 0.25);
  }
  const L = new Float32Array(links), free = new Float32Array(N), reach = new Float32Array(N);
  for (let k = 0; k < N; k++) { const down = Math.floor(k / nc) / (nr - 1); free[k] = 1 - pin[k]; reach[k] = 0.015 + 0.42 * down * down; }      // (how far a point may stray from where the skin would put it)
  // what is drawn: the same sheet, its points where the cloth has gone
  const out = new THREE.BufferGeometry(), op = new THREE.BufferAttribute(new Float32Array(pos.count * 3), 3), on = new THREE.BufferAttribute(new Float32Array(pos.count * 3), 3);
  op.setUsage(THREE.DynamicDrawUsage); on.setUsage(THREE.DynamicDrawUsage); out.setAttribute('position', op); out.setAttribute('normal', on);
  for (const name of ['uv', 'color']) if (g.attributes[name]) out.setAttribute(name, g.attributes[name]);
  out.setIndex(g.index); out.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6);
  const mesh = new THREE.Mesh(out, skinned.material); mesh.name = 'cloak'; mesh.frustumCulled = false; mesh.castShadow = true; mesh.receiveShadow = true; mesh.matrixAutoUpdate = false;
  let fresh = true, owed = 0, gust = 0;
  const target = () => { for (let k = 0; k < N; k++) { v.fromBufferAttribute(pos, ask[k]); skinned.applyBoneTransform(ask[k], v); v.applyMatrix4(skinned.matrixWorld); T[k * 3] = v.x; T[k * 3 + 1] = v.y; T[k * 3 + 2] = v.z; } };
  function step(floor, wind) {
    const g2 = -9.8 * STEP * STEP;
    for (let k = 0; k < N; k++) {
      const i = k * 3; if (free[k] <= 0) { Q[i] = P[i] = T[i]; Q[i + 1] = P[i + 1] = T[i + 1]; Q[i + 2] = P[i + 2] = T[i + 2]; continue; }
      const vx = (P[i] - Q[i]) * 0.985, vy = (P[i + 1] - Q[i + 1]) * 0.985, vz = (P[i + 2] - Q[i + 2]) * 0.985; Q[i] = P[i]; Q[i + 1] = P[i + 1]; Q[i + 2] = P[i + 2];
      P[i] += vx + wind[0] * free[k]; P[i + 1] += vy + g2 * 0.55; P[i + 2] += vz + wind[2] * free[k];          // (cloth falls slower than a stone: the air holds it)
      const pull = 0.012 + pin[k]; P[i] += (T[i] - P[i]) * pull; P[i + 1] += (T[i + 1] - P[i + 1]) * pull; P[i + 2] += (T[i + 2] - P[i + 2]) * pull;
    }
    const caps = capsules();
    for (let pass = 0; pass < 4; pass++) {
      for (let l = 0; l < L.length; l += 4) {
        const a = L[l], b = L[l + 1], ia = a * 3, ib = b * 3, wa = free[a], wb = free[b]; if (wa + wb <= 0) continue;
        const dx = P[ib] - P[ia], dy = P[ib + 1] - P[ia + 1], dz = P[ib + 2] - P[ia + 2], d = Math.hypot(dx, dy, dz) || 1e-6, e = (d - L[l + 2]) / d * L[l + 3] / (wa + wb);
        P[ia] += dx * e * wa; P[ia + 1] += dy * e * wa; P[ia + 2] += dz * e * wa; P[ib] -= dx * e * wb; P[ib + 1] -= dy * e * wb; P[ib + 2] -= dz * e * wb;
      }
      for (let k = 0; k < N; k++) {
        if (free[k] <= 0) continue; const i = k * 3;
        for (const c of caps) {          // out of the body: to the nearest point of each capsule's axis, then out to its skin
          const ax = c.a.x, ay = c.a.y, az = c.a.z, bx = c.b.x - ax, by = c.b.y - ay, bz = c.b.z - az, ll = bx * bx + by * by + bz * bz || 1e-9, t = clamp(((P[i] - ax) * bx + (P[i + 1] - ay) * by + (P[i + 2] - az) * bz) / ll, 0, 1);
          const dx = P[i] - (ax + bx * t), dy = P[i + 1] - (ay + by * t), dz = P[i + 2] - (az + bz * t), d2 = dx * dx + dy * dy + dz * dz, rr = c.r + 0.012;
          if (d2 < rr * rr) { const d = Math.sqrt(d2) || 1e-6, s = (rr - d) / d * free[k]; P[i] += dx * s; P[i + 1] += dy * s; P[i + 2] += dz * s; }
        }
        // never further from where the skin would have it than this far down the cloak allows; never through the ground
        const dx = P[i] - T[i], dy = P[i + 1] - T[i + 1], dz = P[i + 2] - T[i + 2], d = Math.hypot(dx, dy, dz); if (d > reach[k]) { const s = reach[k] / d; P[i] = T[i] + dx * s; P[i + 1] = T[i + 1] + dy * s; P[i + 2] = T[i + 2] + dz * s; }
        if (P[i + 1] < floor + 0.025) P[i + 1] = floor + 0.025;
      }
    }
  }
  function draw() {
    // each point's normal from its neighbours in the sheet
    for (let r = 0; r < nr; r++) for (let c = 0; c < nc; c++) {
      const k = r * nc + c, a = (r * nc + Math.max(0, c - 1)) * 3, b = (r * nc + Math.min(nc - 1, c + 1)) * 3, u = (Math.max(0, r - 1) * nc + c) * 3, d = (Math.min(nr - 1, r + 1) * nc + c) * 3;
      const ax = P[b] - P[a], ay = P[b + 1] - P[a + 1], az = P[b + 2] - P[a + 2], bx = P[d] - P[u], by = P[d + 1] - P[u + 1], bz = P[d + 2] - P[u + 2];
      let nx = by * az - bz * ay, ny = bz * ax - bx * az, nz = bx * ay - by * ax; const l = Math.hypot(nx, ny, nz) || 1; nrm[k * 3] = nx / l; nrm[k * 3 + 1] = ny / l; nrm[k * 3 + 2] = nz / l;
    }
    const pa = op.array, na = on.array;
    for (let i = 0; i < pos.count; i++) { const k = cell[i] * 3; pa[i * 3] = P[k]; pa[i * 3 + 1] = P[k + 1]; pa[i * 3 + 2] = P[k + 2]; na[i * 3] = nrm[k] * flip; na[i * 3 + 1] = nrm[k + 1] * flip; na[i * 3 + 2] = nrm[k + 2] * flip; }
    op.needsUpdate = true; on.needsUpdate = true;
  }
  let flip = 1;
  const settle = () => { target(); P.set(T); Q.set(T); fresh = false; owed = 0; };
  return {
    mesh,
    // dt: the frame's time; floor: the ground's height under the figure; moved: how far the figure went this frame (a jump from one place to another is not a gust of wind)
    update(dt, floor, moved, time, windy = 1) {
      if (fresh || moved > 1.2) { settle(); const n0 = new THREE.Vector3().fromBufferAttribute(g.attributes.normal, ask[Math.floor(nr / 2) * nc + Math.floor(nc / 2)]).transformDirection(skinned.matrixWorld); draw(); const k = (Math.floor(nr / 2) * nc + Math.floor(nc / 2)) * 3; if (nrm[k] * n0.x + nrm[k + 1] * n0.y + nrm[k + 2] * n0.z < 0) flip = -flip; }
      owed = Math.min(owed + dt, STEP * 4);
      while (owed >= STEP) { owed -= STEP; target(); gust = time; const w = (0.35 + 0.65 * (0.5 + 0.5 * Math.sin(gust * 0.7)) + 0.25 * Math.sin(gust * 2.9 + 1.3)) * windy * STEP * STEP; step(floor, [0.8 * 2.2 * w, 0, 0.45 * 2.2 * w]); }
      draw();
    },
    reset() { fresh = true; },
    dispose() { out.dispose(); mesh.removeFromParent(); },
  };
}

// ---- two-bone IK: turn the upper bone and bend the joint so that the end of the lower one reaches a point ----
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _t = new THREE.Vector3(), _ab = new THREE.Vector3(), _ac = new THREE.Vector3(), _at = new THREE.Vector3(), _cb = new THREE.Vector3(), _x0 = new THREE.Vector3(), _x1 = new THREE.Vector3(),
  _qa = new THREE.Quaternion(), _qb = new THREE.Quaternion(), _q = new THREE.Quaternion(), _v = new THREE.Vector3();
function reach(upper, lower, end, target, bendAxis) {
  upper.getWorldPosition(_a); lower.getWorldPosition(_b); end.getWorldPosition(_c); _t.copy(target);
  const lab = _a.distanceTo(_b), lcb = _b.distanceTo(_c), lat = clamp(_a.distanceTo(_t), 0.02, lab + lcb - 0.004);
  _ab.subVectors(_b, _a).normalize(); _ac.subVectors(_c, _a).normalize(); _at.subVectors(_t, _a).normalize(); _cb.subVectors(_c, _b).normalize();
  const ac_ab_0 = Math.acos(clamp(_ac.dot(_ab), -1, 1)), ba_bc_0 = Math.acos(clamp(-_ab.dot(_cb), -1, 1)), ac_at_0 = Math.acos(clamp(_ac.dot(_at), -1, 1));
  const ac_ab_1 = Math.acos(clamp((lcb * lcb - lab * lab - lat * lat) / (-2 * lab * lat), -1, 1)), ba_bc_1 = Math.acos(clamp((lat * lat - lab * lab - lcb * lcb) / (-2 * lab * lcb), -1, 1));
  _x0.crossVectors(_ac, _ab); if (_x0.lengthSq() < 1e-8) _x0.copy(bendAxis); _x0.normalize(); _x1.crossVectors(_ac, _at); if (_x1.lengthSq() < 1e-10) _x1.copy(_x0); _x1.normalize();
  upper.getWorldQuaternion(_qa); lower.getWorldQuaternion(_qb);
  // (each turn is about an axis given in the world, brought into the bone's own frame)
  upper.quaternion.multiply(_q.setFromAxisAngle(_v.copy(_x0).applyQuaternion(_qa.clone().invert()), ac_ab_1 - ac_ab_0));
  lower.quaternion.multiply(_q.setFromAxisAngle(_v.copy(_x0).applyQuaternion(_qb.clone().invert()), ba_bc_1 - ba_bc_0));
  upper.quaternion.multiply(_q.setFromAxisAngle(_v.copy(_x1).applyQuaternion(_qa.clone().invert()), ac_at_0));
}

export function createRigged(E, id, o = {}) {
  const { world, U } = E.three, about = E.heroes.about(id) || {}, root = new THREE.Group(); root.name = 'figure:' + id; (o.parent || world).add(root);
  const B = { root, rigged: true, id, hidden: false, ready: false, standin: !!about.standin, height: about.height ?? 1.8, info: null, tint: null, speed: 0, cloth: null };
  let dead = false, inst = null, mixer = null, idle = null, walk = null, walkW = 0, stride = 1.3, legs = [], hips = null, caps = [], skins = [], place = undefined, amb = null, six = null, mats = [];
  const last = new THREE.Vector3(), now = new THREE.Vector3(), lift = [0, 0], pelvis = { y: 0 }, lateral = new THREE.Vector3(), tgt = new THREE.Vector3(); let placed = false, kept = null;

  // the surfaces: the set's own, lit by the light in mid-air, where the world has a set; plain colours otherwise
  function dress() {
    place = E.place || null; for (const m of mats) m.dispose(); mats = []; const surf = place?.surf, made = new Map(); amb = surf?.ambient ? surf.ambient() : null; six = null;
    const plain = (name) => { const S = SURFACES[name], m = new THREE.MeshStandardNodeMaterial(); const c = S ? (S.tex && S.tint ? S.tint.map((v) => v * 0.3) : S.flat) : [0.3, 0.3, 0.3]; m.color.setRGB(c[0], c[1], c[2]); m.roughness = 0.85; m.metalness = 0; if (S?.two) m.side = THREE.DoubleSide; m.name = 'figure:' + name; return m; };
    const of = (name) => { if (!made.has(name)) { const m = surf?.dynamic ? surf.dynamic(name, amb) : plain(name); made.set(name, m); mats.push(m); } return made.get(name); };
    for (const m of skins) m.material = of(m.userData.surface);
    if (B.cloth) B.cloth.mesh.material = cloakSkin.material;
  }
  let cloakSkin = null, twin = null;

  E.heroes.load(id).then((A) => {
    if (dead) return; const info = A.info; B.info = info; inst = cloneSkinned(A.scene); root.add(inst);
    inst.traverse((m) => { if (m.isSkinnedMesh) { skins.push(m); m.castShadow = false; m.receiveShadow = true; m.frustumCulled = false; } });
    const bone = (name) => inst.getObjectByName(name) || null;
    mixer = new THREE.AnimationMixer(inst); const clip = (want, like) => A.clips.find((c) => c.name === want) || A.clips.find((c) => like.test(c.name)) || null;
    const ci = clip(info.clips?.idle, /idle|stand|rest/i), cw = clip(info.clips?.walk, /walk/i);
    if (ci) { idle = mixer.clipAction(ci); idle.play(); } if (cw) { walk = mixer.clipAction(cw); walk.play(); walk.setEffectiveWeight(0); walk.time = Math.random() * cw.duration; }
    stride = info.stride || 1.3; hips = bone(info.hips || 'hips');
    legs = (info.legs || []).map((l) => ({ thigh: bone(l.thigh), shin: bone(l.shin), foot: bone(l.foot) })).filter((l) => l.thigh && l.shin && l.foot);
    caps = (info.colliders || []).map((c) => ({ A: bone(c.a), B: bone(c.b), r: c.r, pa: c.pad_a || null, pb: c.pad_b || null, a: new THREE.Vector3(), b: new THREE.Vector3() })).filter((c) => c.A && c.B);
    cloakSkin = skins.find((m) => m.userData.cloak || m.name === (info.cloak?.mesh || 'Cloak')) || null;
    dress();
    const solid = skins.filter((m) => m !== cloakSkin && !/loose/.test(m.userData.surface));      // (stray straws are too thin to matter in a shadow)
    if (solid.length) twin = shadowTwin(solid); if (cloakSkin) cloakSkin.castShadow = true;
    if (cloakSkin && info.cloak && E.tier !== 'low') {
      root.updateMatrixWorld(true);
      B.cloth = createCloth(E, cloakSkin, info.cloak, () => { for (const c of caps) { c.A.getWorldPosition(c.a); c.B.getWorldPosition(c.b); if (c.pa) c.a.add(_v.set(c.pa[0], c.pa[1], c.pa[2])); if (c.pb) c.b.add(_v.set(c.pb[0], c.pb[1], c.pb[2])); } return caps; });
      if (B.cloth) { cloakSkin.visible = false; world.add(B.cloth.mesh); }      // (drawn where the cloth is, in the world's own space: it does not turn with the figure)
    }
    B.ready = true; o.onReady?.(B);
  }).catch((err) => { console.error('could not load the hero', id, err); });

  B.place = (x, y, z, yaw) => { root.position.set(x, y, z); if (yaw != null) root.rotation.y = yaw; };
  B.pose = () => {};          // (the wayfarer's channels mean nothing to a figure that brings its own clips)
  B.move = (dt = 0) => {
    root.visible = !B.hidden; if (B.cloth) B.cloth.mesh.visible = !B.hidden; if (B.hidden || !inst) return;
    if ((E.place || null) !== place) dress();
    // how fast it is really going, from where it has been put
    now.copy(root.position); const moved = placed ? Math.hypot(now.x - last.x, now.z - last.z) : 0; last.copy(now); placed = true;
    if (dt > 1e-4 && moved < 1.2) B.speed += (moved / dt - B.speed) * Math.min(1, dt * 9);
    walkW = clamp(walkW + (B.speed > 0.14 ? 1 : -1) * dt / FADE, 0, 1);
    if (walk) { walk.setEffectiveWeight(idle ? walkW : 1); walk.timeScale = clamp(B.speed / stride * (walk.getClip().duration || 1), 0.5, 2.2); }      // (cycles a second: the ground covered over the stride) if (idle) idle.setEffectiveWeight(walk ? 1 - walkW : 1);
    // (the mixer writes a bone only when its clip's value has changed since the last frame, so what the feet did to a bone last
    //  frame is taken back first: otherwise it would be done again on top of itself whenever the clip stands still)
    if (kept) { hips.position.copy(kept.hips); legs.forEach((l, i) => { l.thigh.quaternion.copy(kept.q[i * 2]); l.shin.quaternion.copy(kept.q[i * 2 + 1]); }); kept = null; }
    mixer.update(dt); root.updateMatrixWorld(true);
    // feet on the ground that is really under them
    const base = root.position.y, ground = E.groundAt;
    if (ground && legs.length && hips) {
      let low = 0; const want = legs.map((l, i) => { l.foot.getWorldPosition(_v); const off = clamp(ground(_v.x, base, _v.z) - base, -0.4, 0.4); lift[i] += (off - lift[i]) * Math.min(1, dt * 16 || 1); low = Math.min(low, lift[i]); return lift[i]; });
      pelvis.y += (low - pelvis.y) * Math.min(1, dt * 10 || 1);
      if (Math.abs(pelvis.y) > 1e-4 || want.some((w) => Math.abs(w) > 1e-4)) {
        kept = { hips: hips.position.clone(), q: legs.flatMap((l) => [l.thigh.quaternion.clone(), l.shin.quaternion.clone()]) };
        hips.position.y += pelvis.y; hips.updateMatrixWorld(true); lateral.set(-1, 0, 0).applyQuaternion(root.quaternion);      // (a straight leg bends knee forwards: about the figure's right-to-left axis)
        legs.forEach((l, i) => { l.foot.getWorldPosition(tgt); tgt.y += want[i] - pelvis.y; reach(l.thigh, l.shin, l.foot, tgt, lateral); l.thigh.updateMatrixWorld(true); });
      }
    }
    if (B.cloth) B.cloth.update(dt, base, moved, E.time ?? 0, U.wind?.value ?? 1);
    // the light where it stands
    if (amb && place?.probeAt) { const sp = place.object?.parent?.position; six = place.probeAt(now.x - (sp?.x || 0), 1.0, now.z - (sp?.z || 0), six); if (six) amb.set(six); B.light = { amb, six }; }
  };
  B.destroy = () => { dead = true; mixer?.stopAllAction(); B.cloth?.dispose(); if (twin) { twin.geometry.dispose(); twin.material.dispose(); } for (const m of mats) m.dispose(); for (const m of skins) m.skeleton?.dispose?.(); root.removeFromParent(); };
  return B;
}

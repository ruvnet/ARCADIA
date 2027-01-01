// A body to be seen in: one of Kawabe's people on the skeleton (rig.js), skinned, posed each frame from the 24 numbers a clip
// gives (anim.js). Figures that look the same share their geometry; each has bones of its own.
//
//   const B = createBody(E, { who: 'wayfarer' | 'villager' | 'still', role, hue, tone });
//   const B = createBody(E, { made: { doc, models }, coarse, parent, draft });      a character designed in the studio (character/character.js)
//   const B = createBody(E, { person: 'traveller', cloth: [r, g, b], tall: 1 });      somebody who came as a file, on the same skeleton (persons.js): empty until it has arrived (rim: against the sun its light stands round their edge)
//   (draft: only the rough build, until B.made.refine() is called: for a figure that is being changed under the hand)
//   B.place(x, y, z, yaw); B.pose(j, speed); B.tint = [r, g, b, amount] | null; B.hidden = true; B.destroy();
import { THREE } from '../render/lib.js';
import { skinnedFromMB, fromBuilt } from '../render/geometry.js';
import { toLinear } from '../render/geometry.js';
import { makeRig, createPose, poseFromChannels, BONE } from './rig.js';
import { buildHero, buildFigure, buildStillOne } from './people.js';
import { TOOL, LAN_R, LAN_L, BELL } from './anim.js';
import { keepOut } from './keep.js';
import { staffMesh, gripOf, lanternMesh, LIT, HELD } from './carried.js';
import { most } from '../render/purse.js';
import { characterModel } from '../character/character.js';
import { buildModel, buildModelAsync } from '../model/index.js';
import { layOn, skeletonFor } from './kawabe/bones.js';
import { createLook } from '../render/eyes.js';

const SM = new THREE.Matrix4(), SN = new THREE.Matrix4(), SV = new THREE.Vector3(), staffShape = [null, null]; let lampShape = null;      // (one for everybody who carries one)
const WIND = { x: 0.84, z: 0.54, power: 0.35 };      // where the wind blows to when the engine names none, and how hard
const RIG = makeRig(), shapes = new Map(), FLAG = { tool: TOOL, lantern: LAN_R, lanternL: LAN_L, bell: BELL };
const shapeOf = (look) => {
  const key = look.who === 'wayfarer' ? 'wayfarer' : look.who === 'still' ? 'still' : `villager:${look.role || 'plain'}:${look.hue | 0}:${look.tone | 0}`;
  if (!shapes.has(key)) shapes.set(key, skinnedFromMB(look.who === 'wayfarer' ? buildHero(false) : look.who === 'still' ? buildStillOne() : buildFigure(look.role || 'plain', look.hue | 0, look.tone | 0), RIG));
  return shapes.get(key);
};

// A character designed in the studio: its models (a body, and a head built finer) on a skeleton of its own proportions. A rough
// build is made at once and the fine one follows in slices; all who look alike share the geometry and are told when it is ready.
const mades = new Map(); let building = 0;
export const stillBuilding = () => building;      // how many fine builds are under way (a picture of the people waits for none)
function madeShape(made, coarse, lazy) {
  const key = (coarse ? 'c|' : 'f|') + JSON.stringify(made.doc) + '|' + (made.doc.extras || []).map((x) => JSON.stringify(made.models?.[x.model] || null)).join('|');
  let M = mades.get(key); if (M) { if (!lazy) M.refine(); return M; }
  const { parts, rig, bind, spread, head } = characterModel(made.doc, made.models || {}), k = coarse ? 1.5 : 1, drop = (geos) => { for (const g of geos) g.dispose(); };
  M = { rig, spread, head, geos: parts.map((p) => fromBuilt(buildModel(p.model, { rig: bind, collider: false, detail: p.model.settings.detail * 2 * k }).mesh)), users: new Set(), fine: false, refs: 0, orphan: false, whenFine: null };
  // the fine build, asked for once: by the first body that is not a passing sketch (lazy), or by whoever calls refine()
  M.refine = () => M.whenFine || (M.whenFine = (async () => {
    building++;
    try { const fine = []; for (const p of parts) fine.push(fromBuilt((await buildModelAsync(p.model, { rig: bind, collider: false, detail: p.model.settings.detail * k })).mesh)); const old = M.geos; M.geos = fine; M.fine = true; for (const fn of M.users) fn(fine); M.users.clear(); drop(old); if (M.orphan && !M.refs) drop(fine); }
    catch (err) { console.error(err); } finally { building--; }
    return M;
  })());
  M.release = () => { if (--M.refs <= 0 && M.orphan) drop(M.geos); };
  mades.set(key, M);
  if (mades.size > 16) { const first = mades.keys().next().value, old = mades.get(first); mades.delete(first); if (old.refs <= 0) drop(old.geos); else old.orphan = true; }      // what nobody wears any more gives its memory back
  if (!lazy) M.refine();
  return M;
}
export const madeFor = madeShape;

let looking = 0;      // (each body has a way of looking about of its own)
export function createBody(E, look = {}) {
  const { world, mats } = E.three, scene = look.parent || world, made = look.made ? madeShape(look.made, look.coarse, look.draft) : null, person = !made && look.person ? look.person : null, R = made ? made.rig : person ? E.people.rig(person) : RIG, shape = made || person ? null : shapeOf(look), root = new THREE.Group();
  // bones: each sits where its joint is, relative to its parent
  const bones = R.bones.map((b) => { const bone = new THREE.Bone(); bone.name = b.name; return bone; });
  R.bones.forEach((b, i) => { const p = b.parent < 0 ? [0, 0, 0] : R.bones[b.parent].pos; bones[i].position.set(b.pos[0] - p[0], b.pos[1] - p[1], b.pos[2] - p[2]); if (b.parent >= 0) bones[b.parent].add(bones[i]); });
  root.add(bones[0]); if (made) { const a = made.spread * Math.PI / 180; bones[BONE.upperArmL].rotation.z = -a; bones[BONE.upperArmR].rotation.z = a; }      // (a designed character was built with its arms held out: character.js. The surface is tied to the bones as they are now)
  root.updateMatrixWorld(true);
  const skeleton = person ? new THREE.Skeleton(bones, E.people.inverses(person)) : new THREE.Skeleton(bones), rest = bones.map((b) => b.position.clone()), pose = createPose(R);
  const fit = (m, geometry) => { m.boundingSphere = geometry.boundingSphere.clone(); m.boundingBox = geometry.boundingBox.clone(); };
  // somebody whose surface turns about centres of its own (figure/lifelike.js; render/materials.js centred): each bone's turn and where it puts the origin, in the surface's frame, after every pose
  const cor = person && E.people.about(person).cor ? { q: bones.map(() => new THREE.Vector4(0, 0, 0, 1)), t: bones.map(() => new THREE.Vector4()), back: new THREE.Matrix4(), m: new THREE.Matrix4(), turn: new THREE.Quaternion(), at: new THREE.Vector3(), size: new THREE.Vector3() } : null;
  // Somebody lifelike has the Kawabe page's own movements as well (kawabe/puppet.js, taken as it is; figure/lifelike.js): its puppet is asked what Arcadia's clip player was asked (the request goes
  // with the numbers: anim.js), reads how fast the body truly goes over the ground, and gives each of the kit's 26 joints a turn and a place. Those are laid on the bones that stand for the joints;
  // every other bone rides its parent as at rest. What the puppet has no movement for (a filmed blow, going limp, a board, a saddle) stays with Arcadia's clips.
  const K = person ? E.people.about(person).kit : null, pup = K && E.lifelike ? { P: null, on: false, body: { joints: Float32Array.from(K.joints), grip: K.grip, tall: K.tall }, m: new Float32Array(16), req: {}, o: { ground: null, detail: 0, style: { ...look.style }, items: null }, shaft: { main: { side: 'R', axis: 'y', shaft: [-0.62, 0.55] } },
    S: skeletonFor(E.people.about(person), R.bones), lq: new Float32Array(bones.length * 4), lx: new Float32Array(bones.length * 3) } : null;
  function kawabe(ask, dt, gait) {
    const P = pup.P ||= E.lifelike.puppet(); if (!P) return false; root.updateMatrixWorld(true); const e = root.matrixWorld.elements, m = pup.m, g = K.grown, req = pup.req; for (let i = 0; i < 16; i++) m[i] = i < 12 && i % 4 !== 3 ? e[i] * g : e[i];      // (the puppet works in the kit's own measure: how much larger this body stands is in the matrix it is given)
    req.act = ask.act || null; req.u = ask.u; req.dt = dt; req.amp = ask.amp || 0; req.fade = ask.fade; req.rate = ask.rate; req.props = ask.props | 0; req.look = ask.look; req.stoop = ask.stoop || 0; if (!req.act && gait?.air != null) { req.act = 'leap'; req.u = gait.air; }
    const y0 = root.position.y; pup.o.ground = gait?.ground ? (x, z) => gait.ground(x, z, y0) : null; const has = !!staff?.visible; pup.o.items = has ? pup.shaft : null; pup.o.style.carry = has ? 'up' : null; if (has) req.props |= TOOL; pup.o.detail = gait?.ground || has ? 1 : 0; if (!P.solve(req, pup.body, m, pup.o)) return false;
    const lq = pup.lq, lx = pup.lx; layOn(P.pal, g, pup.S, lq, lx); for (let i = 0, a = 0, c = 0; i < bones.length; i++, a += 4, c += 3) { bones[i].quaternion.set(lq[a], lq[a + 1], lq[a + 2], lq[a + 3]); bones[i].position.set(lx[c], lx[c + 1], lx[c + 2]); } pose.quat.set(lq);
    if (has) { const g = gripOf(R), b = bones[g.bone]; b.updateWorldMatrix(true, false); SM.fromArray(P.item(pup.shaft.main, m)); SN.copy(b.matrixWorld).invert().multiply(SM); SN.decompose(staff.position, staff.quaternion, staff.scale); SV.set(0, -HELD, 0).applyMatrix4(SN); staff.position.copy(SV); }      // (the staff goes where the puppet has the hand's grip, and stands as it holds it)
    const h = BONE.hips; pose.move[0] = bones[h].position.x - rest[h].x; pose.move[1] = bones[h].position.y - rest[h].y; pose.move[2] = bones[h].position.z - rest[h].z; pose.flags = 0; pup.on = true; return true;      // (the pose is kept as numbers too: whoever goes limp falls out of it. play/limp.js)
  }
  // collar bones that follow their arm (figure/lifelike.js): each turns by a share of how far its arm is from level, and the arm hangs from where that puts the shoulder. p: a pose, before it is laid on the bones
  const collars = (p) => { if (!R.collar) return; for (const c of R.collar) {
    const i = c.arm * 4, qx = p.quat[i], qy = p.quat[i + 1], qz = p.quat[i + 2], qw = p.quat[i + 3], [vx, vy, vz] = c.dir, tx = 2 * (qy * vz - qz * vy), ty = 2 * (qz * vx - qx * vz), tz = 2 * (qx * vy - qy * vx), dy = vy + qw * ty + qz * tx - qx * tz;
    const th = -c.side * c.share * Math.asin(Math.max(-1, Math.min(1, -dy))), o = c.bone * 4, cs = Math.cos(th), sn = Math.sin(th); p.quat[o] = 0; p.quat[o + 1] = 0; p.quat[o + 2] = Math.sin(th / 2); p.quat[o + 3] = Math.cos(th / 2);
    bones[c.arm].position.set(rest[c.arm].x + c.off[0] * cs - c.off[1] * sn - c.off[0], rest[c.arm].y + c.off[0] * sn + c.off[1] * cs - c.off[1], rest[c.arm].z); } };
  const centre = () => { if (!cor) return; root.updateMatrixWorld(true); cor.back.copy(root.matrixWorld).invert(); const inv = skeleton.boneInverses; for (let i = 0; i < bones.length; i++) { cor.m.multiplyMatrices(cor.back, bones[i].matrixWorld).multiply(inv[i]).decompose(cor.at, cor.turn, cor.size); cor.q[i].set(cor.turn.x, cor.turn.y, cor.turn.z, cor.turn.w); cor.t[i].set(cor.at.x, cor.at.y, cor.at.z, 0); } sway(); };
  // loose hair lags behind the head: its ends hang on a soft spring from a place that moves with it. What is kept is how far they are behind, in the body's own frame (render/hair.js swayed)
  const lag = cor ? { was: null, v: new THREE.Vector3(), at: new THREE.Vector3(), now: new THREE.Vector3(), out: new THREE.Vector3(), t: 0, age: 0 } : null;
  // eyes that hold, glance and blink (render/eyes.js): they come back to whoever looks at them, if that is from near and from before
  const gaze = cor && E.people.about(person).eyes?.length === 2 ? { L: createLook(++looking * 0.618034 % 1), a: new THREE.Vector4(...E.people.about(person).eyes[0]), b: new THREE.Vector4(...E.people.about(person).eyes[1]), v: new THREE.Vector3(), m: new THREE.Matrix4() } : null; if (gaze) gaze.eyes = { a: gaze.a, b: gaze.b };
  function looks() {
    if (!gaze) return; const cam = E.three.camera, e = cam?.matrixWorld.elements; let toward = null; if (e) { const i = BONE.head; gaze.m.multiplyMatrices(bones[i].matrixWorld, inv0(i)).invert(); gaze.v.set(e[12], e[13], e[14]).applyMatrix4(gaze.m); const x = gaze.v.x, y = gaze.v.y - gaze.a.y, z = gaze.v.z - gaze.a.z, far = Math.hypot(x, y, z); if (z > 0 && far < 7) { const h = Math.atan2(x, z), u = Math.atan2(y, Math.hypot(x, z)); if (Math.abs(h) < 0.62 && Math.abs(u) < 0.42) toward = [h, u]; } }
    gaze.L.step(E.time, toward, E.night || 0); for (const m of meshes) { m.userData.life = gaze.L.now; m.userData.eyes = gaze.eyes; }
  }
  const inv0 = (i) => skeleton.boneInverses[i];
  function sway() {
    looks();
    if (!lag || !E.people.about(person).whole) return; const dt = Math.min(0.05, E.time - lag.t); lag.t = E.time; bones[BONE.head].getWorldPosition(lag.now); if (!lag.was || lag.was.distanceTo(lag.now) > Math.max(0.35, dt * 16)) { lag.was = (lag.was || new THREE.Vector3()).copy(lag.now); lag.at.set(0, 0, 0); lag.v.set(0, 0, 0); } if (dt <= 0) return; if ((lag.age += dt) < 0.25) { lag.was.copy(lag.now); return; }      // (while it is only taking its place)
    const d = lag.was.sub(lag.now); lag.at.add(d); lag.was.copy(lag.now); const steps = dt > 0.02 ? 3 : 1, h = dt / steps; for (let i = 0; i < steps; i++) { lag.v.addScaledVector(lag.at, -130 * h).multiplyScalar(Math.exp(-9 * h)); lag.at.addScaledVector(lag.v, h); }
    if (lag.at.length() > 0.11) lag.at.setLength(0.11); lag.out.copy(lag.at).transformDirection(cor.back).multiplyScalar(lag.at.length()); for (const m of meshes) m.userData.sway = lag.out;
  }
  const skin = (geometry, material) => { const m = new THREE.SkinnedMesh(geometry, material); m.castShadow = true; m.receiveShadow = true; m.bind(skeleton, person ? new THREE.Matrix4() : root.matrixWorld); fit(m, geometry); root.add(m); return m; };
  const meshes = made ? made.geos.map((g) => skin(g, mats.sculpt)) : person ? [] : [skin(shape.body, mats.figure)], body = meshes[0], held = made || person ? {} : Object.fromEntries(Object.entries(shape.held).map(([name, g]) => [name, skin(g, mats.figure)]));
  let staff = null; if (person && look.staff) { const g = gripOf(R); const few = most(E) > 0 ? 1 : 0; staff = new THREE.Mesh(staffShape[few] ||= fromBuilt(staffMesh(!!few)), mats.sculpt); staff.name = 'staff'; staff.castShadow = staff.receiveShadow = true; staff.position.set(...g.at); staff.scale.setScalar(g.k); bones[g.bone].add(staff); }      // (carried.js)
  const swap = (geos) => meshes.forEach((m, i) => { m.geometry = geos[i]; fit(m, geos[i]); });      // the fine build has arrived
  if (made) { made.refs++; if (!made.fine) made.users.add(swap); }
  if (person && look.tall) root.scale.setScalar(look.tall);
  scene.add(root);
  // What they are dressed in. In a place that was lit beforehand (render/set.js) nobody has a lightmap of their own: they are lit by
  // the light stored in mid-air where they stand, or they would shine in a dark room as if they stood under the open sky.
  let place, amb = null, six = null, own = [], tex = null, gone = false;
  const clothe = () => {
    place = E.place || null; for (const m of own) m.dispose(); own = []; const surf = place?.surf; amb = surf?.ambient ? surf.ambient() : null;
    if (person) { if (!tex) return; const who = E.people.about(person), m = amb && surf.worn ? surf.worn(tex, amb, who.cloth, who.glow, !!who.whole) : mats.person(tex, who.cloth, who.glow, look.rim, !!who.whole); if (cor) mats.centred(m, cor.q, cor.t, !!who.whole); own.push(m); for (const x of meshes) x.material = m; }
    if (staff) { const m = amb && surf.sculpted ? surf.sculpted(amb) : null; if (m) own.push(m); staff.material = m || mats.sculpt; }
    if (made) { const m = amb && surf.sculpted ? surf.sculpted(amb) : null; if (m) own.push(m); for (const x of meshes) x.material = m || mats.sculpt; }
  };
  const lit = () => { if ((E.place || null) !== place) clothe(); if (amb && place?.probeAt) { const sp = place.object?.parent?.position, p = root.position; six = place.probeAt(p.x - (sp?.x || 0), p.y - (sp?.y || 0) + 1.0, p.z - (sp?.z || 0), six); if (six) amb.set(six); } };
  if (person) E.people.worn?.(person, 1);
  if (person) E.people.wear(person).then((w) => { if (gone) return; tex = w.tex; const m = skin(w.geometry, mats.sculpt); m.userData.cloth = E.people.dye(person, look.cloth); m.userData.glow = glow; meshes.push(m); clothe(); centre(); if (tint) B.tint = tint; B.ready = true; E.wake?.(); look.onReady?.(B); }).catch((err) => console.error('could not bring', person, err));
  const B = { ready: !person, person: person || null, grip: !!staff, posed: pose, fist: 0.4, root, bones, rig: R, made, hidden: false, seed: Math.random() * 10, loose: !!made || !!person, beat: -1 }; let tint = null;      // (loose: a designed character may wear what hangs loose; Kawabe's people do not)
  Object.defineProperty(B, 'tint', { get: () => tint, set: (rgba) => { tint = rgba; const t = rgba ? new THREE.Vector4(toLinear(rgba[0]), toLinear(rgba[1]), toLinear(rgba[2]), rgba[3] ?? 1) : null; for (const m of meshes) m.userData.tint = t; for (const m of Object.values(held)) m.userData.tint = t; if (staff) staff.userData.tint = t; } });
  // where the head is, in the world, as the figure was last drawn; and how much of its light it gives, if any part of it does (persons.js)
  const crown = new THREE.Vector3(); B.head = () => { bones[BONE.head].getWorldPosition(crown); return [crown.x, crown.y, crown.z]; };
  let glow = 1; Object.defineProperty(B, 'glow', { get: () => glow, set: (v) => { if (v === glow) return; glow = v; for (const m of meshes) m.userData.glow = v; } });
  B.centre = centre; B.collars = collars;      // (for a page that turns the bones by hand, to show people in set poses: B.collars with the pose before the pose is laid on the bones, B.centre after)
  B.puppet = () => !!pup?.on;      // (is this body moved by the Kawabe page's puppet just now?)
  B.carry = (on) => { if (staff && staff.visible !== on) { staff.visible = on; B.grip = on; } };      // (put away while its bearer rides, sits or works)
  // a paper lantern in the left hand (somebody who came as a file; Kawabe's people have their own). It hangs upright however the hand is held. B.lit: where it is, in the world, or null
  let lamp = null; const hand = new THREE.Vector3(); B.lit = null;
  B.light = (on) => { if (!person || !R.curl) return; if (on && !lamp) { lamp = new THREE.Mesh(lampShape ||= fromBuilt(lanternMesh()), mats.sculpt); lamp.name = 'lantern'; lamp.castShadow = false; lamp.receiveShadow = true; root.add(lamp); } if (lamp) lamp.visible = !!on; if (!on) B.lit = null; };
  const hangLamp = () => { if (!lamp?.visible) return; bones[BONE.handL].getWorldPosition(hand); const at = hand.toArray(), s = Math.sin(E.time * 2.1 + B.seed) * 0.05; root.worldToLocal(hand); lamp.position.set(hand.x, hand.y - 0.055, hand.z + 0.02); lamp.rotation.set(s * 0.6, 0.12, s); const yw = root.rotation.y + 0.12, c = Math.cos(yw), q = Math.sin(yw), k = root.scale.x; B.lit = [at[0] + (LIT[0] * c + LIT[2] * q) * k, at[1] + (LIT[1] - 0.055) * k, at[2] + (LIT[2] * c - LIT[0] * q) * k]; };
  B.place = (x, y, z, yaw) => { root.position.set(x, y, z); root.rotation.y = yaw; };
  // mover: a move laid over the clip (moves.js), if somebody is in the middle of one
  // j: the frame's 24 numbers; speed: how fast the figure is moving, 0..1 and a little over (what trails behind streams out)
  // gait: legs, hips and arms that walk by where the feet are set down (gait.js), and how much of each
  B.pose = (j, speed = 0, mover = null, gait = null) => {
    root.visible = !B.hidden; if (B.hidden) return;
    // on twos: a figure is drawn afresh twelve times a second and held between, as traced animation is (look.twos); where it
    // stands and which way it faces go on moving every frame
    // (a world's style says so: render/styles.js)
    if (E.look?.twos) { const beat = Math.floor(E.time * 12); if (beat === B.beat) return; B.beat = beat; }
    if (E.afar && !E.afar.due(B)) return;      // (far off, a pose is held for a while: afar.js)
    if (pup) { const ask = j?.ask; if (ask && E.lifelike.moving && !(mover && (mover.on || mover.w > 0.001)) && (!ask.act || ask.act in E.lifelike.acts) && kawabe(ask, j.askDt || 0, gait)) { lit(); hangLamp(); centre(); return; } if (pup.on) { pup.on = false; for (let i = 0; i < bones.length; i++) bones[i].position.copy(rest[i]); if (staff) { const g = gripOf(R); staff.position.set(...g.at); staff.quaternion.identity(); staff.scale.setScalar(g.k); } } }      // (back on Arcadia's clips, every bone is where it rests again)
    poseFromChannels(R, j, pose); if (gait) gait.g.lay(pose, gait.legs, gait.upper); if (mover) mover.lay(pose, R.joints.hips[1] / RIG.joints.hips[1]); if (made || person) lit();
    if (R.curl) {      // hands that can close: a little as they hang, all the way in a blow
      const want = mover?.on ? mover.fist : 0.4, dt = Math.max(0, Math.min(0.1, E.time - (B.at ?? E.time))); B.at = E.time; B.fist += (want - B.fist) * (1 - Math.exp(-dt * 16));
      for (const c of R.curl) { const h = c.angle * (B.grip && /R$/.test(R.bones[c.bone].name) ? Math.max(0.9, B.fist) : B.fist) / 2, s = Math.sin(h), i = c.bone * 4; pose.quat[i] = c.axis[0] * s; pose.quat[i + 1] = c.axis[1] * s; pose.quat[i + 2] = c.axis[2] * s; pose.quat[i + 3] = Math.cos(h); }
    }
    if (R.keep) keepOut(R, pose);      // (a wardrobe's arms go round its door, not through it)
    // collar bones that follow their arm (figure/lifelike.js): each turns by a share of how far its arm is from level, and the arm hangs from where that puts the shoulder
    collars(pose);
    if (R.swing) for (const w of R.swing) { const h = Math.sin(E.time * Math.PI * 2 / w.seconds) * w.angle / 2, s = Math.sin(h); pose.quat.set([w.axis[0] * s, w.axis[1] * s, w.axis[2] * s, Math.cos(h)], w.bone * 4); }      // (a pendulum)
    for (let i = 0; i < bones.length; i++) bones[i].quaternion.set(pose.quat[i * 4], pose.quat[i * 4 + 1], pose.quat[i * 4 + 2], pose.quat[i * 4 + 3]);
    const h = BONE.hips; bones[h].position.set(rest[h].x + pose.move[0], rest[h].y + pose.move[1], rest[h].z + pose.move[2]);
    for (const [name, m] of Object.entries(held)) m.visible = (pose.flags & FLAG[name]) !== 0;
    hangLamp();
    // a scarf or tied hair flutters, and lifts when its owner runs; eyes close for a moment, now and then
    const t = E.time, tr = bones[BONE.trail]; tr.rotation.set(-(Math.sin(t * 7 + B.seed) * 0.10 * (0.5 + speed) + speed * 0.55), Math.sin(t * 5.3 + B.seed) * 0.12, 0);
    // What hangs loose (long hair, a cloak, a sash's tails) is pushed by the wind and by its owner's going, and flutters. The push
    // is taken in the figure's own frame (x to its right, z the way it faces); a hanging bone turned about x swings back, about z
    // swings to the side. A cloak swings a little more at each of its three lengths, and never forward through its wearer.
    if (B.loose) {
      const w = E.wind || WIND, power = (w.power ?? 0.35) * (E.look?.sway ?? 1), yaw = root.rotation.y, cy = Math.cos(yaw), sy = Math.sin(yaw), px = (w.x * cy - w.z * sy) * power, pz = (w.x * sy + w.z * cy) * power - speed * 0.6, push = Math.hypot(px, pz);
      const swing = (name, gain, rate, phase, held) => { const b = bones[BONE[name]], f = Math.sin(t * rate + B.seed + phase) * (0.025 + 0.11 * push), g = Math.sin(t * rate * 0.63 + B.seed * 1.7 + phase) * (0.02 + 0.08 * push), x = -pz * gain + f; b.rotation.set(held ? Math.max(-0.03, x) : x, 0, px * gain * 0.85 + g); };
      swing('cape1', 0.34, 2.1, 0, true); swing('cape2', 0.36, 2.6, 1.1, true); swing('cape3', 0.5, 3.1, 2.3, true); swing('trail2', 0.55, 3.4, 0.7, false); swing('sash', 0.7, 3.9, 1.9, false);
    }
    const k = (t * 0.26 + B.seed * 0.37) % 1, s = (a, b, x) => { const u = Math.max(0, Math.min(1, (x - a) / (b - a))); return u * u * (3 - 2 * u); };
    if (body?.morphTargetInfluences) body.morphTargetInfluences[0] = s(0.95, 0.965, k) * (1 - s(0.985, 1, k));
    centre();
  };
  if (!look.draft) E.afar?.add(B, meshes, person);
  B.destroy = () => { if (person && !gone) E.people.worn?.(person, -1); gone = true; E.afar?.drop(B); for (const m of own) m.dispose(); scene.remove(root); skeleton.dispose(); if (made) { made.users.delete(swap); made.release(); } };
  return B;
}
export { RIG };

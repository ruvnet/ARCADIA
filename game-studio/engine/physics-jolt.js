// Rigid bodies, on Jolt (JoltPhysics.js by Jorrit Rouwe, MIT, compiled to WebAssembly; vendor/jolt). The same interface as the one on
// Rapier (physics.js), method for method, so that whatever plays a world plays it on either; docs/adr/ADR-008-physics.md lists it.
// A world asks for it with physics.engine: 'jolt'. It is fetched only then (3.0 MB). What Rapier's web build has not is beside it, in
// jolt/: people who go limp (ragdoll.js), cloth and soft balls (soft.js).
//
// How it differs inside, and what is done about it:
//   Jolt keeps a body by its centre of mass, the world knows it by its own origin (the middle of a model's base): see translation().
//   Jolt combines friction by its root and bounce by the larger; the assets were written for the average: see met().
//   A stack of ten falls over on Jolt as it comes: of 96 tried, 36 did. Each step is therefore taken as two halves (HALVES), and of the same 96
//   two fall, both with ten times the weight of the others lying on top. Rapier takes four quarters by itself.
//   Nothing in either has any resistance to rolling, and on Jolt a ball on a table goes on rolling for ever: see rest().
//   Nothing in it is collected by itself: a world is given back with P.free(), and tests/physics.test.mjs counts what is left (nothing).
import { heldUp } from './physics.js';
import { sunken } from './sunken.js';
import { packs } from './packs.js';
import { patient } from './net.js';
import { createRagdoll } from './jolt/ragdoll.js';
import { createSoft } from './jolt/soft.js';

const WASM = new URL('../vendor/jolt/jolt-physics.wasm.wasm', import.meta.url).href;
let J = null, started = null, skin = null;
// The library is started once, and everyone waits for that one start. joltHere() says whether it has arrived.
// (In a page whose files travel in packs the greater half of it does too: packs.js.)
const INNER = 'vendor/jolt/jolt-physics.wasm.wasm', packed = () => (packs.find(INNER) ? patient(INNER, { what: 'physics' }).then((b) => b.arrayBuffer()) : null);
// The library asks for that half by its address and knows no other way to be handed it than to have the whole starting done for it (instantiateWasm): so that is done where it came out of a pack.
const begin = (lib, bytes) => new Promise((yes, no) => { lib({ locateFile: () => WASM, ...(bytes ? { instantiateWasm: (wants, done) => { WebAssembly.instantiate(bytes, wants).then((r) => done(r.instance, r.module), no); return {}; } } : {}) }).then(yes, no); });
export const loadJolt = () => (started ||= Promise.all([import('../vendor/jolt/jolt-physics.wasm.js'), packed()]).then(([m, bytes]) => begin(m.default, bytes)).then((lib) => { J = lib; skin = feels(); return lib; }).catch((err) => { started = null; throw err; }));
export const joltHere = () => !!J;

// Where this build keeps what is read many times a step, in bytes from the start of a body and of its motion. Read straight from its
// memory they cost no call into it. (tests/physics.test.mjs checks each: a newer build may keep them elsewhere.)
export const AT = { position: 0, rotation: 16, bounds: 32, shape: 64, motion: 68, friction: 92, bounce: 96, id: 100 }, MOTION = { linear: 0, angular: 16, index: 112 };
const RESTS = 0xffffffff, HALVES = 2, SOLVES = 12, SLOP = 0.002, STILL = 0.05, S = Math.SQRT1_2;      // (SLOP: how far things may sink into each other before they are eased apart, in metres; STILL: slower than this for half a second, in m/s, and a thing goes to sleep)
const TYPE = { Dynamic: 0, Fixed: 1, KinematicPositionBased: 2, KinematicVelocityBased: 3 };      // (the numbers Rapier gives them)

// Who meets whom. The layers from ALL on hold no bodies: each stands for a question, and says what an answer may be.
export const LAYER = { STILL: 0, LOOSE: 1, GHOST: 2, WALKER: 3, LIMB: 4, SOFT: 5, ALL: 6, SOLID: 7, ALL_THINGS: 8, SOLID_THINGS: 9, FEET: 10, WALLS: 11 }, LAYERS = 12;
const MEETS = [[0, 1], [0, 4], [0, 5], [1, 1], [1, 3], [1, 4], [1, 5], [3, 5], [4, 4], [4, 5],
  [0, 6], [1, 6], [2, 6], [3, 6], [0, 7], [1, 7], [3, 7], [0, 8], [1, 8], [2, 8], [0, 9], [1, 9], [0, 10], [1, 10], [3, 10], [0, 11]];
const TREE = [0, 1, 2, 1, 1, 1, 1, 1, 1, 1, 1, 1];      // what stands still, what moves, and ghosts (which nothing meets) are looked through apart

// What is told of every pair that touches: the friction and bounce of the two, averaged, as the assets were written for.
const met = (a, b, m, s) => { const F = J.HEAPF32; F[s >> 2] = (F[(a + AT.friction) >> 2] + F[(b + AT.friction) >> 2]) * 0.5; F[(s >> 2) + 1] = (F[(a + AT.bounce) >> 2] + F[(b + AT.bounce) >> 2]) * 0.5; }, all = () => J.ValidateResult_AcceptAllContactsForThisBodyPair, nobody = () => {};

// What somebody who walks touches while they are being moved, noted down here and read as soon as they have been: { index of the body, where
// [x, y, z], which way it lies [x, y, z] (a unit, from them to it) }. They push by their own rule, not the library's: see character().
const felt = [], note = (who, id, sub, p, n, set) => { const F = J.HEAPF32, a = p >> 2, b = n >> 2; J.HEAPU8[set + 1] = 0; felt.push({ i: J.HEAPU32[id >> 2] & 0x7fffff, p: [F[a], F[a + 1], F[a + 2]], n: [F[b], F[b + 1], F[b + 2]] }); };
const feels = () => { const L = new J.CharacterContactListenerJS(), no = () => {}, yes = () => true; Object.assign(L, { OnAdjustBodyVelocity: no, OnContactValidate: yes, OnCharacterContactValidate: yes, OnContactAdded: note, OnContactPersisted: note, OnContactRemoved: no, OnCharacterContactAdded: no, OnCharacterContactPersisted: no, OnCharacterContactRemoved: no, OnContactSolve: no, OnCharacterContactSolve: no }); return L; };

// What a world took from the library, kept apart from the world itself, so that it can still be given back when the world has been
// dropped without a word (as Rapier's worlds are, by the collector). P.free() does it at once, which is better.
//   own: objects of any kind   shapes: addresses of shapes held   men: those who walk, each a list of objects   jolt: the world
const giveBack = (bag) => { if (bag.given) return; bag.given = true; for (const m of bag.men) for (const o of m) J.destroy(o); J.destroy(bag.jolt); for (const p of bag.shapes) J.wrapPointer(p, J.Shape).Release(); for (const o of bag.own.reverse()) J.destroy(o); bag.own.length = bag.shapes.length = 0; bag.men.clear(); };
const dropped = typeof FinalizationRegistry === 'function' ? new FinalizationRegistry(giveBack) : null;

// how much a corner is rounded for the solver's sake: a little, and less on small things
const round = (half) => Math.max(0.0005, Math.min(0.02, half * 0.08));

class Collider {
  constructor(body, handle, shape, hull) { this.body = body; this.handle = handle; this.shape = shape; this.hull = hull; }
  parent() { return this.body; }
  setFriction(f) { this.body.W.call.SetFriction(this.body.W.bi, this.body.id, f); return this; } friction() { return J.HEAPF32[(this.body.ptr + AT.friction) >> 2]; }
  setRestitution(r) { this.body.W.call.SetRestitution(this.body.W.bi, this.body.id, r); return this; } restitution() { return J.HEAPF32[(this.body.ptr + AT.bounce) >> 2]; }
  // the faces of a hull as the solver has them, for whoever draws them (engine.js: what physics sees)
  vertices() { if (!this.hull) return null; if (this.V) return this.V; const shape = J.wrapPointer(this.shape, J.Shape), box = J.AABox.prototype.sBiggest(), o = new J.Vec3(0, 0, 0), q = new J.Quat(0, 0, 0, 1), one = new J.Vec3(1, 1, 1), c = shape.GetCenterOfMass(); o.Set(c.GetX(), c.GetY(), c.GetZ());
    const t = new J.ShapeGetTriangles(shape, box, o, q, one), n = t.GetNumTriangles() * 9, at = J.getPointer(t.GetVerticesData()) >> 2; this.V = J.HEAPF32.slice(at, at + n); for (const x of [t, o, q, one]) J.destroy(x); return this.V; }
  indices() { const V = this.vertices(); return V ? Uint32Array.from({ length: V.length / 3 }, (_, i) => i) : null; }
}

// A body, with the methods of Rapier's that this engine uses. Positions are of its own origin, in metres; velocities of its centre of mass.
class Body {
  constructor(W, ptr, o) {
    this.W = W; this.ptr = ptr; this.id = ptr + AT.id; this.handle = W.handle++; this.kind = o.kind; this.layer = o.layer; this.m = o.mass || 0; this.owner = o.owner || null; this.walker = !!o.walker; this.on = true; this.nextP = this.nextQ = null; this.driven = false;
    this.motion = J.HEAPU32[(ptr + AT.motion) >> 2]; const c = W.call.GetCenterOfMass(J.HEAPU32[(ptr + AT.shape) >> 2]) >> 2, F = J.HEAPF32; this.com = [F[c], F[c + 1], F[c + 2]]; this.colliders_ = [];
  }
  translation() {
    const F = J.HEAPF32, p = (this.ptr + AT.position) >> 2, r = (this.ptr + AT.rotation) >> 2, x = F[r], y = F[r + 1], z = F[r + 2], w = F[r + 3], [cx, cy, cz] = this.com, tx = 2 * (y * cz - z * cy), ty = 2 * (z * cx - x * cz), tz = 2 * (x * cy - y * cx);
    return { x: F[p] - (cx + w * tx + y * tz - z * ty), y: F[p + 1] - (cy + w * ty + z * tx - x * tz), z: F[p + 2] - (cz + w * tz + x * ty - y * tx) };
  }
  rotation() { const F = J.HEAPF32, r = (this.ptr + AT.rotation) >> 2; return { x: F[r], y: F[r + 1], z: F[r + 2], w: F[r + 3] }; }
  worldCom() { const F = J.HEAPF32, p = (this.ptr + AT.position) >> 2; return { x: F[p], y: F[p + 1], z: F[p + 2] }; }
  localCom() { return { x: this.com[0], y: this.com[1], z: this.com[2] }; }
  linvel() { if (!this.motion) return { x: 0, y: 0, z: 0 }; const F = J.HEAPF32, v = (this.motion + MOTION.linear) >> 2; return { x: F[v], y: F[v + 1], z: F[v + 2] }; }
  angvel() { if (!this.motion) return { x: 0, y: 0, z: 0 }; const F = J.HEAPF32, v = (this.motion + MOTION.angular) >> 2; return { x: F[v], y: F[v + 1], z: F[v + 2] }; }
  velocityAtPoint(p) { const v = this.linvel(), w = this.angvel(), c = this.worldCom(), x = p.x - c.x, y = p.y - c.y, z = p.z - c.z; return { x: v.x + w.y * z - w.z * y, y: v.y + w.z * x - w.x * z, z: v.z + w.x * y - w.y * x }; }
  mass() { return this.m; } invMass() { return this.kind === 0 && this.m > 0 ? 1 / this.m : 0; }
  // how readily it turns about each axis of the world, as Rapier says it
  effectiveWorldInvInertia() {
    if (!this.motion || this.kind !== 0) return { m11: 0, m12: 0, m13: 0, m22: 0, m23: 0, m33: 0 }; const M = this.lean ||= (() => { const mp = J.wrapPointer(this.motion, J.MotionProperties), d = mp.GetInverseInertiaDiagonal(), I = [d.GetX(), d.GetY(), d.GetZ()], r = mp.GetInertiaRotation(); return { I, q: [r.GetX(), r.GetY(), r.GetZ(), r.GetW()] }; })();
    const a = this.rotation(), [bx, by, bz, bw] = M.q, x = a.w * bx + a.x * bw + a.y * bz - a.z * by, y = a.w * by - a.x * bz + a.y * bw + a.z * bx, z = a.w * bz + a.x * by - a.y * bx + a.z * bw, w = a.w * bw - a.x * bx - a.y * by - a.z * bz;
    const X = [1 - 2 * (y * y + z * z), 2 * (x * y + w * z), 2 * (x * z - w * y)], Y = [2 * (x * y - w * z), 1 - 2 * (x * x + z * z), 2 * (y * z + w * x)], Z = [2 * (x * z + w * y), 2 * (y * z - w * x), 1 - 2 * (x * x + y * y)], e = (i, j) => M.I[0] * X[i] * X[j] + M.I[1] * Y[i] * Y[j] + M.I[2] * Z[i] * Z[j];
    return { m11: e(0, 0), m12: e(0, 1), m13: e(0, 2), m22: e(1, 1), m23: e(1, 2), m33: e(2, 2) };
  }
  bodyType() { return this.kind; } isDynamic() { return this.kind === 0; } isFixed() { return this.kind === 1; } isKinematic() { return this.kind > 1; } isEnabled() { return this.on; } isValid() { return !!this.ptr; }
  isSleeping() { return !this.motion || J.HEAPU32[(this.motion + MOTION.index) >> 2] === RESTS; }
  numColliders() { return this.colliders_.length; } collider(i) { return this.colliders_[i]; }

  sleep() { if (this.on && this.motion) this.W.call.DeactivateBody(this.W.bi, this.id); }
  wakeUp() { if (this.on && this.kind !== 1) this.W.call.ActivateBody(this.W.bi, this.id); }
  setTranslation(v, wake = true) { this.nextP = null; this.W.call.SetPosition(this.W.bi, this.id, this.W.R(v.x, v.y, v.z), this.wakes(wake)); }
  setRotation(q, wake = true) { this.nextQ = null; this.W.call.SetRotation(this.W.bi, this.id, this.W.Q(q.x, q.y, q.z, q.w), this.wakes(wake)); }
  setLinvel(v, wake = true) { if (this.kind === 1) return; this.W.call.SetLinearVelocity(this.W.bi, this.id, this.W.V(v.x, v.y, v.z)); if (wake) this.wakeUp(); }
  setAngvel(v, wake = true) { if (this.kind === 1) return; this.W.call.SetAngularVelocity(this.W.bi, this.id, this.W.V(v.x, v.y, v.z)); if (wake) this.wakeUp(); }
  applyImpulse(v) { if (this.kind === 0 && this.on) this.W.call.AddImpulse(this.W.bi, this.id, this.W.V(v.x, v.y, v.z)); }
  applyImpulseAtPoint(v, p) { if (this.kind === 0 && this.on) this.W.call.AddImpulseAt(this.W.bi, this.id, this.W.V(v.x, v.y, v.z), this.W.R(p.x, p.y, p.z)); }
  applyTorqueImpulse(v) { if (this.kind === 0 && this.on) this.W.call.AddAngularImpulse(this.W.bi, this.id, this.W.V(v.x, v.y, v.z)); }
  setLinearDamping(d) { if (this.motion) this.W.call.SetLinearDamping(this.motion, this.W.damp(d)); }
  setAngularDamping(d) { if (this.motion) this.W.call.SetAngularDamping(this.motion, this.W.damp(d)); }
  setGravityScale(s, wake = true) { if (this.motion) { this.W.call.SetGravityFactor(this.W.bi, this.id, s); if (wake) this.wakeUp(); } }
  enableCcd(on) { if (this.motion) this.W.call.SetMotionQuality(this.W.bi, this.id, on ? J.EMotionQuality_LinearCast : J.EMotionQuality_Discrete); } setCcdEnabled(on) { this.enableCcd(on); }
  // where a body that is moved by hand is to be at the end of the next step: what it carries and pushes feels the speed of that
  setNextKinematicTranslation(v) { (this.nextP ||= [0, 0, 0])[0] = v.x; this.nextP[1] = v.y; this.nextP[2] = v.z; this.drive(); }
  setNextKinematicRotation(q) { (this.nextQ ||= [0, 0, 0, 1])[0] = q.x; this.nextQ[1] = q.y; this.nextQ[2] = q.z; this.nextQ[3] = q.w; this.drive(); }
  drive() { if (!this.driven) { this.driven = true; this.W.driven.push(this); } }
  setBodyType(t, wake = true) {
    if (t === this.kind) return; if (!this.motion) throw new Error('this body was made to stand still for good'); const W = this.W;
    if (this.layer !== LAYER.GHOST) W.call.SetObjectLayer(W.bi, this.id, this.layer = t === 1 ? LAYER.STILL : LAYER.LOOSE);
    this.kind = t; W.call.SetMotionType(W.bi, this.id, t === 0 ? J.EMotionType_Dynamic : t === 1 ? J.EMotionType_Static : J.EMotionType_Kinematic, this.on && wake && t !== 1 ? W.ON : W.OFF);
  }
  // out of the world for now (nothing meets it, no ray finds it), and back in
  setEnabled(on) { on = !!on; if (on === this.on) return; const W = this.W; if (on) { this.on = true; W.call.AddBody(W.bi, this.id, this.kind === 1 ? W.OFF : W.ON); } else { W.stirs(this); this.on = false; W.call.RemoveBody(W.bi, this.id); } }
  wakes(wake) { return wake && this.on && this.kind !== 1 ? this.W.ON : this.W.OFF; }
}

export async function createPhysics(opts = {}) { await loadJolt(); return joltPhysics(opts); }

// The same at once, for whoever knows that the library is here (joltHere()).
export function joltPhysics(opts = {}) {
  if (!J) throw new Error('Jolt has not been loaded: await loadJolt() first');
  const STEP = opts.step || 1 / 60, bag = { own: [], shapes: [], men: new Set(), jolt: null, given: false }, keep = (o) => { bag.own.push(o); return o; }, at = J.getPointer, raw = (n) => J['_emscripten_bind_' + n];
  const set = new J.JoltSettings(); set.mMaxBodies = opts.bodies || 4096; set.mMaxBodyPairs = opts.pairs || 32768; set.mMaxContactConstraints = 10240; set.mMaxWorkerThreads = 0;
  const pairs = new J.ObjectLayerPairFilterTable(LAYERS), trees = new J.BroadPhaseLayerInterfaceTable(LAYERS, 3), tree = [0, 1, 2].map((n) => new J.BroadPhaseLayer(n));
  for (const [a, b] of MEETS) pairs.EnableCollision(a, b); TREE.forEach((t, layer) => trees.MapObjectToBroadPhaseLayer(layer, tree[t]));
  set.mObjectLayerPairFilter = pairs; set.mBroadPhaseLayerInterface = trees; const lookup = set.mObjectVsBroadPhaseLayerFilter = new J.ObjectVsBroadPhaseLayerFilterTable(trees, 3, pairs, LAYERS);
  const jolt = bag.jolt = new J.JoltInterface(set); J.destroy(set);      // (the three tables are the interface's from here on: it gives them back itself)
  const sys = jolt.GetPhysicsSystem(), BI = sys.GetBodyInterface(), ps = sys.GetPhysicsSettings(); ps.mPenetrationSlop = SLOP; ps.mNumVelocitySteps = SOLVES; ps.mPointVelocitySleepThreshold = STILL; sys.SetPhysicsSettings(ps);

  // three small pieces of its memory that vectors are handed over in, and its functions by their plain names (called with addresses: no wrapper is made)
  const v1 = keep(new J.Vec3(0, 0, 0)), r1 = keep(new J.RVec3(0, 0, 0)), q1 = keep(new J.Quat(0, 0, 0, 1)), v1p = at(v1), r1p = at(r1), q1p = at(q1);
  const W = {
    J, sys, jolt, bi: at(BI), STEP, handle: 1, driven: [], ON: J.EActivation_Activate, OFF: J.EActivation_DontActivate, layer: LAYER, keep, at, byIndex: [], parts: new Set(), Body,
    V(x, y, z) { const F = J.HEAPF32, p = v1p >> 2; F[p] = x; F[p + 1] = y; F[p + 2] = z; F[p + 3] = z; return v1p; }, R(x, y, z) { const F = J.HEAPF32, p = r1p >> 2; F[p] = x; F[p + 1] = y; F[p + 2] = z; F[p + 3] = z; return r1p; },
    Q(x, y, z, w) { const F = J.HEAPF32, p = q1p >> 2; F[p] = x; F[p + 1] = y; F[p + 2] = z; F[p + 3] = w; return q1p; },
    damp: (d) => (1 - Math.pow(1 + d * STEP, -1 / HALVES)) * HALVES / STEP,      // Rapier divides a speed by 1 + d dt once a step, Jolt multiplies it by 1 - d dt in each half: the same loss, written the other way
    call: Object.fromEntries([['GetCenterOfMass', 'Shape_GetCenterOfMass_0'], ['SetLinearDamping', 'MotionProperties_SetLinearDamping_1'], ['SetAngularDamping', 'MotionProperties_SetAngularDamping_1'], ['AddImpulseAt', 'BodyInterface_AddImpulse_3'],
      ...[['SetFriction', 2], ['SetRestitution', 2], ['DeactivateBody', 1], ['ActivateBody', 1], ['SetPosition', 3], ['SetRotation', 3], ['SetLinearVelocity', 2], ['SetAngularVelocity', 2], ['AddImpulse', 2], ['AddAngularImpulse', 2], ['SetGravityFactor', 2], ['SetMotionQuality', 2],
        ['SetObjectLayer', 2], ['SetMotionType', 3], ['AddBody', 2], ['RemoveBody', 1], ['DestroyBody', 1], ['MoveKinematic', 4], ['SetLinearAndAngularVelocity', 3], ['CreateBody', 1], ['ActivateBodiesInAABox', 3]].map(([n, k]) => [n, `BodyInterface_${n}_${k}`])].map(([n, f]) => [n, raw(f)])),
    stirs, wrap, body, still: null,
  };
  const ear = keep(new J.ContactListenerJS()); ear.OnContactValidate = all; ear.OnContactAdded = ear.OnContactPersisted = met; ear.OnContactRemoved = nobody; sys.SetContactListener(ear);      // (functions of no world's: the library holds on to them)

  const G = { x: 0, y: opts.gravity ?? -9.81, z: 0 }, world = { get gravity() { return G; }, set gravity(g) { P.setGravity(g.y); }, free() { P.free(); } }, resting = [];
  sys.SetGravity(J.wrapPointer(W.V(0, G.y, 0), J.Vec3));

  // ---- questions: a filter pair for each of the layers that stand for one
  const ask = {}; const filterFor = (layer) => (ask[layer] ||= [keep(new J.DefaultBroadPhaseLayerFilter(lookup, layer)), keep(new J.DefaultObjectLayerFilter(pairs, layer))]);
  const everybody = keep(new J.BodyFilter()), butOne = keep(new J.IgnoreMultipleBodiesFilter()), anyShape = keep(new J.ShapeFilter()), npq = at(sys.GetNarrowPhaseQueryNoLock());
  const line = keep(new J.RRayCast()), lineO = at(line.mOrigin) >> 2, lineD = at(line.mDirection) >> 2, rays = keep(new J.RayCastSettings()), first = keep(new J.CastRayClosestHitCollisionCollector()), hitAt = at(first.mHit), linep = at(line), raysp = at(rays), firstp = at(first), everyp = at(everybody), butp = at(butOne), anyp = at(anyShape);
  rays.SetBackFaceMode?.(J.EBackFaceMode_CollideWithBackFaces); rays.mBackFaceModeTriangles = J.EBackFaceMode_CollideWithBackFaces;      // (a sheet of triangles is met from behind too, as on Rapier)
  const castRay = raw('NarrowPhaseQuery_CastRay_7'), fresh = raw('CastRayClosestHitCollisionCollector_Reset_0'), had = raw('CastRayClosestHitCollisionCollector_HadHit_0'), slope = raw('Body_GetWorldSpaceSurfaceNormal_2'), clear = raw('IgnoreMultipleBodiesFilter_Clear_0'), ignore = raw('IgnoreMultipleBodiesFilter_IgnoreBody_1');
  // -> the body a ray meets first, with how far along it is (0..1), or null
  function shine(x, y, z, dx, dy, dz, layer, but) {
    const F = J.HEAPF32, f = filterFor(layer); F[lineO] = x; F[lineO + 1] = y; F[lineO + 2] = z; F[lineO + 3] = z; F[lineD] = dx; F[lineD + 1] = dy; F[lineD + 2] = dz; F[lineD + 3] = dz;
    fresh(firstp); if (but && but.ptr) { clear(butp); ignore(butp, but.id); } castRay(npq, linep, raysp, firstp, at(f[0]), at(f[1]), but && but.ptr ? butp : everyp, anyp); if (!had(firstp)) return null;
    return { b: W.byIndex[J.HEAPU32[hitAt >> 2] & 0x7fffff], u: J.HEAPF32[(hitAt >> 2) + 1], sub: hitAt + 8 };
  }

  // ---- shapes, from the manifest's words. Each part keeps the share of the mass that it was given; scale is uniform.
  const shapes = new Map(), v = (x, y, z) => J.wrapPointer(W.V(x, y, z), J.Vec3), qw = (x, y, z, w) => J.wrapPointer(W.Q(x, y, z, w), J.Quat);
  function hull(points, scale) { const s = new J.ConvexHullShapeSettings(), list = s.mPoints; let lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; list.reserve(points.length / 3);
    for (let i = 0; i < points.length; i += 3) { const p = [points[i] * scale, points[i + 1] * scale, points[i + 2] * scale]; for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], p[k]); hi[k] = Math.max(hi[k], p[k]); } list.push_back(v(p[0], p[1], p[2])); }
    s.mMaxConvexRadius = round(Math.min(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) / 2); s.mMaxErrorConvexRadius = 0.0005; s.mHullTolerance = Math.min(0.0005, s.mMaxConvexRadius * 0.2); return made(s); }      // (a sharp corner may be blunted by half a millimetre; five centimetres is usual, and a pallet truck then stands on air)
  // (what a settings object makes is held by it, and by the one answer the library keeps: both let go here, and only the shape is left)
  function made(s) { const r = s.Create(), bad = r.HasError(), shape = bad ? 0 : at(r.Get()); if (shape) J.wrapPointer(shape, J.Shape).AddRef(); r.Clear(); J.destroy(s); return shape; }
  const held = (shape) => { shape.AddRef(); return at(shape); };
  function partsOf(def, scale) {      // -> [{ shape (held), pos, quat, mass, hull }]
    const out = [], mass = Math.max(0.001, (def.mass ?? 1) * scale * scale * scale), add = (shape, m, pos = null, quat = null, isHull = false) => { if (shape) out.push({ shape, mass: m, pos, quat, hull: isHull }); }, UP = { x: [0, 0, S, S], z: [S, 0, 0, S] };
    const one = (c, m) => {
      const g = (c.center || [0, 0, 0]).map((n) => n * scale), turn = UP[c.axis] || null;
      if (c.type === 'cylinder') add(held(new J.CylinderShape(c.halfHeight * scale, c.radius * scale, round(Math.min(c.halfHeight, c.radius) * scale))), m, g, turn);
      else if (c.type === 'ball') add(held(new J.SphereShape(c.radius * scale)), m, g);
      else if (c.type === 'box') add(held(new J.BoxShape(v(c.half[0] * scale, c.half[1] * scale, c.half[2] * scale), round(Math.min(...c.half) * scale))), m, c.center ? g : [0, c.half[1] * scale, 0]);
      else if (c.type === 'capsule') add(held(new J.CapsuleShape(c.halfHeight * scale, c.radius * scale)), m, g, turn);
      else if (c.type === 'cone') { const s = new J.TaperedCylinderShapeSettings(c.halfHeight * scale, 0, c.radius * scale, round(Math.min(c.halfHeight, c.radius) * scale) * 0.5); add(made(s), m, g, turn); }
      else if (c.type === 'mesh') { const T = new J.TriangleList(), I = c.indices, V = c.vertices; T.resize(I.length / 3); for (let t = 0; t < I.length / 3; t++) { const p = at(T.at(t)) >> 2; for (let k = 0; k < 3; k++) for (let a = 0; a < 3; a++) J.HEAPF32[p + k * 3 + a] = V[I[t * 3 + k] * 3 + a] * scale; } const M = new J.PhysicsMaterialList(), s = new J.MeshShapeSettings(T, M); J.destroy(T); J.destroy(M); add(made(s), m, g); }      // (stands still: a mesh has no inside)
      else if (c.type === 'multi') { const n = Math.max(1, c.parts.length); for (const p of c.parts) one(p, m / n); }
      else { const tot = c.volumes.reduce((a, b) => a + b, 0) || 1; c.hulls.forEach((h, i) => add(hull(h, scale), m * c.volumes[i] / tot, null, null, true)); }
    };
    one(def.collider || { type: 'box', half: (def.size || [1, 1, 1]).map((n) => n / 2) }, mass); return { parts: out, mass };
  }
  // -> { shape (held), parts, mass }. A model's hulls are worked out once for a world, however many of it there are.
  function shapeOf(def, scale) {
    const c = def.collider, costly = c && (c.type === 'hulls' || c.type === 'multi'), key = scale + '/' + def.mass; let m = costly && shapes.get(c); if (m && m[key]) return m[key];
    const { parts, mass } = partsOf(def, scale), density = raw('ConvexShape_SetDensity_1'), volume = raw('Shape_GetVolume_0'), sub = raw('Shape_GetType_0'); let shape = 0;
    for (const p of parts) if (sub(p.shape) === J.EShapeType_Convex) density(p.shape, p.mass / Math.max(1e-9, volume(p.shape)));
    if (parts.length === 1 && !parts[0].quat && (!parts[0].pos || !parts[0].pos.some(Boolean))) { shape = parts[0].shape; J.wrapPointer(shape, J.Shape).AddRef(); }
    else if (parts.length) { const s = new J.StaticCompoundShapeSettings(); for (const p of parts) { const [x, y, z] = p.pos || [0, 0, 0], q = p.quat || [0, 0, 0, 1]; s.AddShapeShape(v(x, y, z), qw(q[0], q[1], q[2], q[3]), J.wrapPointer(p.shape, J.Shape), 0); } shape = made(s); }
    else shape = held(new J.EmptyShape());
    for (const p of parts) J.wrapPointer(p.shape, J.Shape).Release();      // (the whole holds its parts)
    const out = { shape, parts, mass, shared: !!costly }; if (costly) { if (!m) shapes.set(c, m = {}); m[key] = out; bag.shapes.push(shape); } return out;
  }

  // ---- bodies
  // o: { shape (an address), pos, quat, kind (Rapier's number), layer, mass, friction, bounce, owner, walker, damping [along, turning], fast, asleep, forever: it will never move,
  //      apart: each of its parts keeps its own points of contact. (Taken together, four are chosen for the whole, and a pallet truck stands on the wrong four and tips.) }
  const make = keep(new J.BodyCreationSettings()), massOnly = J.EOverrideMassProperties_CalculateInertia;
  function body(o) {
    const [x, y, z] = o.pos || [0, 0, 0], q = o.quat || { x: 0, y: 0, z: 0, w: 1 }, fixed = o.kind === 1; make.SetShape(J.wrapPointer(o.shape, J.Shape)); make.mPosition = J.wrapPointer(W.R(x, y, z), J.RVec3); make.mRotation = qw(q.x, q.y, q.z, q.w);
    make.mMotionType = fixed ? J.EMotionType_Static : o.kind === 0 ? J.EMotionType_Dynamic : J.EMotionType_Kinematic; make.mObjectLayer = o.layer; make.mFriction = o.friction ?? 0.5; make.mRestitution = o.bounce ?? 0; make.mAllowDynamicOrKinematic = fixed && !o.forever;
    make.mLinearDamping = W.damp(o.damping?.[0] ?? 0); make.mAngularDamping = W.damp(o.damping?.[1] ?? 0); make.mMaxAngularVelocity = o.spin ?? 400; make.mMotionQuality = o.fast ? J.EMotionQuality_LinearCast : J.EMotionQuality_Discrete;      // (a marble at a walk turns a hundred times as fast as Jolt lets things turn by itself)
    make.mOverrideMassProperties = massOnly; make.mMassPropertiesOverride.mMass = Math.max(0.001, o.mass || 1); make.mInertiaMultiplier = o.inertia ?? 1; make.mCollisionGroup = o.group || none; make.mUseManifoldReduction = !o.apart;
    const ptr = W.call.CreateBody(W.bi, at(make)); make.SetShape(nothing); if (!ptr) throw new Error(`more than ${sys.GetMaxBodies()} bodies in one world`);
    const b = wrap(ptr, o); W.call.AddBody(W.bi, b.id, fixed || o.asleep ? W.OFF : W.ON); return b;
  }
  const nothing = new J.EmptyShape(), none = keep(new J.CollisionGroup()); bag.shapes.push(held(nothing));
  function wrap(ptr, o) { const b = new Body(W, ptr, o); W.byIndex[J.HEAPU32[b.id >> 2] & 0x7fffff] = b; return b; }
  // whatever leans on a thing that goes away is woken, to fall if it must
  const box = keep(new J.AABox()), boxp = at(box), looseTree = keep(new J.SpecifiedBroadPhaseLayerFilter(tree[1])), looseOnly = keep(new J.SpecifiedObjectLayerFilter(LAYER.LOOSE));
  function stirs(b) { if (!b.on || b.layer === LAYER.GHOST) return; const F = J.HEAPF32, s = (b.ptr + AT.bounds) >> 2, d = boxp >> 2, m = 0.03; for (let k = 0; k < 4; k++) { F[d + k] = F[s + k] - m; F[d + 4 + k] = F[s + 4 + k] + m; } W.call.ActivateBodiesInAABox(W.bi, boxp, at(looseTree), at(looseOnly)); }
  for (const t of tree) J.destroy(t);
  const collide = (b, S) => { S.parts.forEach((p) => b.colliders_.push(new Collider(b, W.handle++, p.shape, p.hull))); if (!S.shared) J.wrapPointer(S.shape, J.Shape).Release(); return b; };      // (the body holds its shape now)

  // A round thing that rolls slower than a snail's gallop (12 cm/s) is held back as a real one is by the give of what it lies on: by 0.12 m/s in
  // a second, spin and way together. So it comes to rest on what is all but level, and rolls off what is not.
  const rounds = [], rest = () => {
    const F = J.HEAPF32, U = J.HEAPU32; let n = 0;
    for (const b of rounds) {
      if (!b.ptr) continue; rounds[n++] = b; const m = b.motion, v = m >> 2; if (U[(m + MOTION.index) >> 2] === RESTS || b.kind !== 0) continue;
      const s = Math.hypot(F[v], F[v + 1], F[v + 2]), w = Math.hypot(F[v + 4], F[v + 5], F[v + 6]) * b.round; if (s > 0.12 || s < 1e-6 || w < s * 0.5 || w > s * 2) continue;
      const k = Math.max(0, 1 - 0.12 * STEP / s); for (const i of [0, 1, 2, 3, 4, 5, 6, 7]) F[v + i] *= k;
    }
    rounds.length = n;
  };

  const P = {
    engine: 'jolt', RAPIER: { RigidBodyType: TYPE }, world, STEP, sys, can: { ragdoll: true, soft: true },
    // o: { pos [x,y,z], quat, fixed, sleeping, owner, scale, sensor }
    body(def, o = {}) {
      const scale = o.scale || 1, S = shapeOf(def, scale), size = def.size || [1, 1, 1], t = def.collider?.type, small = Math.max(...size) * scale < 0.13;
      // (round things would roll for ever on a hard floor, so spin is damped instead: the same numbers as on Rapier)
      const b = collide(body({ shape: S.shape, pos: o.pos, quat: o.quat, kind: o.fixed ? 1 : 0, layer: o.sensor ? LAYER.GHOST : o.fixed ? LAYER.STILL : LAYER.LOOSE, mass: S.mass, friction: def.friction ?? 0.5, bounce: def.restitution ?? 0.1, owner: o.owner, forever: t === 'mesh',
        damping: [0.04, def.spinDamping ?? (t === 'ball' ? 2.2 : t === 'cylinder' ? 0.7 : small ? 1.1 : 0.22)], fast: !o.fixed && Math.min(...size) * scale < 0.16, asleep: !!o.sleeping, apart: !o.fixed && S.parts.length > 1 }), S);
      if (!o.fixed && (t === 'ball' || t === 'cylinder')) { b.round = def.collider.radius * scale; rounds.push(b); }
      if (o.sleeping && !o.fixed) resting.push({ b, def, scale }); return b;
    },
    // a flat floor: a slab whose top is at y
    // (its far edges are well rounded: the more so, the truer the upright that a marble lying on it is told of)
    ground: (half = 200, y = 0, friction = 0.9, owner = null) => slab([half, 0.5, half], [0, y - 0.5, 0], 0, friction, 0.2, owner, 0.3),
    // the level ground `b` (its top at y = 0) made anew with ponds sunk into it (sunken.js). No ponds: whole again.
    sink(b, half, ponds, friction = 0.9) {
      const t = b.translation(), { slabs, basins } = sunken([t.x, t.y, t.z], half, ponds), { parts } = partsOf({ collider: { type: 'multi', parts: [...slabs.map((s) => ({ type: 'box', half: s.half, center: s.center })), ...basins.map((m) => ({ type: 'mesh', ...m }))] } }, 1);
      const s = new J.StaticCompoundShapeSettings(); for (const p of parts) s.AddShapeShape(v(...(p.pos || [0, 0, 0])), qw(0, 0, 0, 1), J.wrapPointer(p.shape, J.Shape), 0); const shape = made(s); for (const p of parts) J.wrapPointer(p.shape, J.Shape).Release(); if (!shape) throw new Error('the ground could not be made');
      stirs(b); J.wrapPointer(W.bi, J.BodyInterface).SetShape(J.wrapPointer(b.id, J.BodyID), J.wrapPointer(shape, J.Shape), false, J.EActivation_DontActivate); const c = W.call.GetCenterOfMass(shape) >> 2; b.com = [J.HEAPF32[c], J.HEAPF32[c + 1], J.HEAPF32[c + 2]]; b.colliders_.length = 0; collide(b, { shape, parts }); W.call.SetFriction(W.bi, b.id, friction); return b;
    },
    // ground that is not flat: f = { n, heights, size } from terrain.js. Each cell is split along the diagonal that the drawn ground is split along;
    // Jolt splits along the other one, so its field lies turned a quarter round
    heightfield(f, friction = 0.9, owner = null) {
      const n = f.n, m = n + 1, s = new J.HeightFieldShapeSettings(), cell = f.size / n; s.mSampleCount = m; s.mBlockSize = 2; s.mBitsPerSample = 8; s.mScale.Set(cell, 1, cell); s.mOffset.Set(-f.size / 2, 0, -f.size / 2); s.mHeightSamples.resize(m * m);
      const F = J.HEAPF32, p = at(s.mHeightSamples.data()) >> 2; for (let i = 0; i < m; i++) for (let u = 0; u < m; u++) F[p + i * m + u] = f.heights[(n - u) + i * m];
      const shape = made(s); if (!shape) throw new Error('the ground could not be made'); return collide(body({ shape, quat: { x: 0, y: S, z: 0, w: S }, kind: 1, layer: LAYER.STILL, friction, bounce: 0.2, owner, forever: true }), { shape, parts: [{ shape }] });
    },
    // a fixed box, for walls and kerbs: centre and half-extents
    block: (cx, cy, cz, hx, hy, hz, yaw = 0, owner = null, friction = 0.8) => slab([hx, hy, hz], [cx, cy, cz], yaw, friction, 0, owner),
    // a fixed upright post: tree trunks, poles
    pillar(cx, cz, radius, height, y = 0, owner = null) { const shape = held(new J.CylinderShape(height / 2, radius, round(Math.min(height / 2, radius)))); return collide(body({ shape, pos: [cx, y + height / 2, cz], kind: 1, layer: LAYER.STILL, friction: 0.7, owner }), { shape, parts: [{ shape }] }); },
    remove(b) { if (!b || !b.ptr) return; b.part?.destroy(); if (b.on) { stirs(b); W.call.RemoveBody(W.bi, b.id); } W.byIndex[J.HEAPU32[b.id >> 2] & 0x7fffff] = undefined; W.call.DestroyBody(W.bi, b.id); b.on = false; b.ptr = 0; b.motion = 0; },
    // from now on it goes where it is put (setNextKinematicTranslation), and carries and pushes what it meets
    kinematic(b) { b.setBodyType(TYPE.KinematicPositionBased, true); },
    // A thing set down at rest is asleep from the start, and stays so until something touches it; but only if something holds it up: a thing left in
    // the air is not at rest, and falls. (Whatever a waking thing touches Jolt wakes itself.)
    step() {
      if (resting.length) {
        const live = resting.filter((r) => r.b.ptr), loose = []; resting.length = 0;
        for (const r of live) if (!heldUp(r, (x, y, z) => !!shine(x, y + 0.06, z, 0, -0.14, 0, LAYER.SOLID, r.b))) loose.push(r.b);
        for (const b of loose) b.wakeUp(); P.rested = { set: live.length, asleep: live.length - loose.length, loose };
      }
      const D = W.driven; for (const b of D) { if (!b.on || !b.ptr) continue; const t = b.nextP || (({ x, y, z }) => [x, y, z])(b.translation()), q = b.nextQ || (({ x, y, z, w }) => [x, y, z, w])(b.rotation()); W.call.MoveKinematic(W.bi, b.id, W.R(t[0], t[1], t[2]), W.Q(q[0], q[1], q[2], q[3]), STEP); }
      for (const p of W.parts) p.before?.(STEP);
      stepJolt(joltp, STEP, HALVES);
      for (const b of D) { b.driven = false; b.nextP = b.nextQ = null; if (b.ptr && b.motion && b.kind !== 0) J.HEAPF32.fill(0, b.motion >> 2, (b.motion >> 2) + 8); } D.length = 0;      // (it has arrived: it does not go on by itself)
      for (const p of W.parts) p.after?.(STEP); rest();
    },
    // Its rays find a thing as soon as it is there. After a world is built, this puts what they look through in good order.
    refresh() { sys.OptimizeBroadPhase(); },
    ownerOf: (collider) => collider?.body?.owner,
    // the first thing a ray meets: { owner, collider, dist, point, normal } or null. solid: pass ghosts by; people false: pass by those who walk as well
    ray(o, d, max = 500, exclude = null, solid = false, people = true) {
      const h = shine(o[0], o[1], o[2], d[0] * max, d[1] * max, d[2] * max, people ? (solid ? LAYER.SOLID : LAYER.ALL) : (solid ? LAYER.SOLID_THINGS : LAYER.ALL_THINGS), exclude); if (!h) return null;
      const t = h.u * max, point = [o[0] + d[0] * t, o[1] + d[1] * t, o[2] + d[2] * t]; let normal = [0, 0, 0]; if (h.u > 0) { const n = slope(h.b.ptr, h.sub, W.R(point[0], point[1], point[2])) >> 2, F = J.HEAPF32; const back = F[n] * d[0] + F[n + 1] * d[1] + F[n + 2] * d[2] > 0 ? -1 : 1; normal = [F[n] * back, F[n + 1] * back, F[n + 2] * back]; }      // (a sheet met from behind faces whoever looks)
     
      return { owner: h.b.owner, walker: h.b.walker, collider: h.b.colliders_[0], dist: t, point, normal };
    },
    // how far off the first thing is that stands where it is for good (a wall, a house, a hillside), or null: what can be pushed, who walks and ghosts are looked past
    wall(o, d, max = 500) { const h = shine(o[0], o[1], o[2], d[0] * max, d[1] * max, d[2] * max, LAYER.WALLS, null); return h ? h.u * max : null; },
    // how much open air there is round a point: how far off the nearest solid surface is, as six looks find it (0: inside something), 9 at most
    gap(x, y, z) { let best = 1; for (let k = 0; k < 6 && best > 0; k++) { const s = k % 2 ? 9 : -9, h = shine(x, y, z, k < 2 ? s : 0, k > 3 ? s : 0, k > 1 && k < 4 ? s : 0, LAYER.SOLID, null); if (h && h.u < best) best = h.u; } return best * 9; },
    // could somebody of this girth and height stand with their feet at x, y, z? What is no higher than a step is stepped over; people are not counted
    room(x, y, z, r = 0.3, tall = 1.7) { const low = y + 0.34, half = Math.max(0.05, (tall - 0.34) / 2 - r), f = filterFor(LAYER.SOLID_THINGS); any.Reset(); narrow.CollideShape(capsule(half, r), ONE, J.RMat44.prototype.sTranslation(J.wrapPointer(W.R(x, low + half + r, z), J.RVec3)), feel, zero, any, f[0], f[1], everybody, anyShape); return !any.HadHit(); },
    // someone who walks: a capsule moved by intent, that slides along what it meets, climbs small steps, shoves what is loose, and is shoved
    character(o = {}) {
      const r = o.radius ?? 0.3, h = o.height ?? 1.7, half = Math.max(0.01, h / 2 - r), p = o.pos || [0, 0, 0], GAP = 0.02, shape = held(new J.CapsuleShape(half, r)), mass = o.mass ?? 70;
      // what others meet of them stops short of the floor: small things lying there would be pinched under a round foot and shoot away. (They are shoved instead, below.)
      const RAISE = 0.15, trunk = held(new J.CapsuleShape(Math.max(0.01, half - RAISE / 2), r));
      const b = collide(body({ shape: trunk, pos: [p[0], p[1] + GAP + (h + RAISE) / 2, p[2]], kind: 2, layer: LAYER.WALKER, friction: 0.2, owner: o.owner, walker: true }), { shape: trunk, parts: [{ shape: trunk }] });
      const s = new J.CharacterVirtualSettings(), foot = new J.Plane(v(0, 1, 0), half); s.mShape = J.wrapPointer(shape, J.Shape); s.mMass = mass; s.mMaxSlopeAngle = 50 * Math.PI / 180; s.mSupportingVolume = foot; s.mCharacterPadding = GAP; s.mEnhancedInternalEdgeRemoval = true;
      const man = new J.CharacterVirtual(s, J.wrapPointer(W.R(p[0], p[1] + h / 2, p[2]), J.RVec3), qw(0, 0, 0, 1), sys), me = new J.IgnoreSingleBodyFilter(J.wrapPointer(b.id, J.BodyID)), ext = new J.ExtendedUpdateSettings(), f = filterFor(LAYER.FEET);
      ext.mStickToFloorStepDown = v(0, -0.25, 0); ext.mWalkStairsStepUp = v(0, (o.step ?? 0.32) - 0.06, 0); ext.mWalkStairsStepForwardTest = 0.15;      // (its round foot gets it up the last six centimetres: the same steps are climbed as on Rapier, 36 cm and not 38)
      J.destroy(s); J.destroy(foot); J.wrapPointer(shape, J.Shape).Release();
      const mid = (h + RAISE) / 2, here = () => { const q = at(man.GetPosition()) >> 2, F = J.HEAPF32; return [F[q], F[q + 1], F[q + 2]]; }, follow = () => { const t = b.translation(), y = C.y + mid; if (b.on && Math.hypot(t.x - C.x, t.y - y, t.z - C.z) > 1e-5) b.setNextKinematicTranslation({ x: C.x, y, z: C.z }); };      // (somebody who stands still lets what leans on them sleep)
      const mine = [man, me, ext]; bag.men.add(mine); man.SetListener(skin);
      // Whatever loose thing they walk into is pushed along at its own middle, so that a crate slides ahead of them and does not trip over its edge:
      // a light one as fast as they go, a heavy one slower, and none harder than their strength (nine newtons for each kilo of theirs).
      const strong = mass * 9 * STEP;
      function shove(vx, vz) {
        C.struck = null;
        for (const c of felt) {
          const o = W.byIndex[c.i], l = Math.hypot(c.n[0], c.n[2]); if (!o || o === b || l < 0.6) continue; const dx = c.n[0] / l, dz = c.n[2] / l, u = o.linvel(), going = u.x * dx + u.z * dz;
          if (going < -0.5 && o.kind !== 1 && !o.walker && (!C.struck || -going * o.m > C.struck.push)) C.struck = { push: -going * o.m, speed: -going, mass: o.m, dir: [-dx, 0, -dz], owner: o.owner };      // (something came at them: how hard, for whoever wants to know)
          if (o.kind !== 0) continue; const want = (vx * dx + vz * dz) * (1 - 0.4 * Math.min(1, o.m / 60)), more = want - going; if (more <= 0.01) continue; const J = Math.min(strong, more * o.m), y = o.worldCom().y; o.applyImpulseAtPoint({ x: dx * J, y: 0, z: dz * J }, { x: c.p[0], y, z: c.p[2] });
        }
        felt.length = 0;
      }
      let set = true;
      const C = {
        body: b, collider: b.colliders_[0], grounded: true, x: p[0], y: p[1], z: p[2], struck: null,
        // ask to move by (dx, dy, dz); what was possible is applied and returned.
        // ride: { d [x, y, z], top } when the floor underfoot is itself moving: how far it moves this step, and how high it stands (as on Rapier:
        // the walker is carried with the floor, kept at its top, and moves across it)
        move(dx, dy, dz, ride) {
          const on = ride && dy <= 0, cx = ride && !on ? ride.d[0] : 0, cz = ride && !on ? ride.d[2] : 0, [x, y, z] = [C.x, C.y, C.z];
          if (set) { set = false; man.RefreshContacts(f[0], f[1], me, anyShape, temp); }      // (put down somewhere: it is told what it stands on, or it would begin by falling)
          man.SetLinearVelocity(v((dx + cx) / STEP, on ? 0 : dy / STEP, (dz + cz) / STEP)); const g = J.wrapPointer(gv, J.Vec3);
          felt.length = 0; if (on) man.Update(STEP, g, f[0], f[1], me, anyShape, temp); else man.ExtendedUpdate(STEP, g, ext, f[0], f[1], me, anyShape, temp); shove(dx / STEP, dz / STEP);
          const [nx, ny, nz] = here(), mx = nx - x, mz = nz - z;
          if (on) { C.grounded = true; C.x = nx + ride.d[0]; C.z = nz + ride.d[2]; C.y = ride.top + ride.d[1]; man.SetPosition(J.wrapPointer(W.R(C.x, C.y + h / 2, C.z), J.RVec3)); follow(); return { x: mx, y: 0, z: mz }; }
          C.grounded = man.GetGroundState() === J.EGroundState_OnGround; C.x = nx; C.y = ny - h / 2; C.z = nz; follow(); return { x: mx - cx, y: C.y - y, z: mz - cz };
        },
        place(x, y, z) { C.x = x; C.y = y; C.z = z; man.SetPosition(J.wrapPointer(W.R(x, C.y + h / 2, z), J.RVec3)); b.setTranslation({ x, y: C.y + mid, z }, true); set = true; },
        destroy() { if (!bag.men.delete(mine)) return; for (const o of mine) J.destroy(o); P.remove(b); },
      };
      return C;
    },
    setGravity(g) { G.y = g; sys.SetGravity(v(0, g, 0)); J.HEAPF32[(gv >> 2) + 1] = g; },
    count: () => sys.GetNumBodies(),

    // ---- what only Jolt does (each in a file of its own)
    ragdoll: (o) => createRagdoll(W, P, o),
    soft: (o) => createSoft(W, P, o),

    // Everything this world took from the library is given back. After this it is not to be used.
    free() {
      if (P.freed) return; P.freed = true; dropped?.unregister(bag); for (const p of [...W.parts]) p.destroy(); giveBack(bag); shapes.clear(); capsules.clear();
      for (const b of W.byIndex) if (b) { b.ptr = 0; b.motion = 0; b.on = false; } W.byIndex.length = 0;
    },
  };
  const temp = jolt.GetTempAllocator(), joltp = at(jolt), stepJolt = raw('JoltInterface_Step_2'), gv = at(keep(new J.Vec3(0, G.y, 0)));
  const narrow = sys.GetNarrowPhaseQueryNoLock(), any = keep(new J.CollideShapeAnyHitCollisionCollector()), feel = keep(new J.CollideShapeSettings()), ONE = keep(new J.Vec3(1, 1, 1)), zero = keep(new J.RVec3(0, 0, 0)), capsules = new Map();
  const capsule = (half, r) => { const k = half + '/' + r; let c = capsules.get(k); if (!c) { capsules.set(k, c = held(new J.CapsuleShape(half, r))); bag.shapes.push(c); } return J.wrapPointer(c, J.Shape); };
  function slab(half, pos, yaw, friction, bounce, owner, edge = round(Math.min(...half))) { const shape = held(new J.BoxShape(v(...half), edge)); return collide(body({ shape, pos, quat: { x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) }, kind: 1, layer: LAYER.STILL, friction, bounce, owner }), { shape, parts: [{ shape }] }); }
  dropped?.register(P, bag, bag); return P;
}

// how much of the library's memory is in use just now, in bytes: for whoever counts
export const joltInUse = () => (J ? J.JoltInterface.prototype.sGetTotalMemory() - J.JoltInterface.prototype.sGetFreeMemory() : 0);

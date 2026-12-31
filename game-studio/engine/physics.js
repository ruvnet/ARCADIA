// Rigid bodies, on Rapier (compiled to WebAssembly; vendor/rapier). The world is in metres and kilograms, y up.
// A body is made from a manifest entry: its colliders are the convex hulls (or the cylinder or ball) computed for the model,
// its mass, friction and restitution are the ones the SimReady source gave. Friction and restitution combine by averaging,
// as they do in the simulators the assets were written for.
import RAPIER from '../vendor/rapier/rapier.mjs';
import { sunken } from './sunken.js';

const ID = { x: 0, y: 0, z: 0, w: 1 }, S = Math.SQRT1_2;

// The physics is started once, and everyone waits for that one start. Started afresh by each caller, two first calls at once
// (two plays arriving together at a server just begun) each made their own copy of it, and a world made in one copy was then
// stepped in the other.
let started = null;
const start = () => (started ||= RAPIER.init().catch((err) => { started = null; throw err; }));

// Is something right under this thing? Under where it stands; or under the middle of the box round it; or under both ends of
// that box (a plank across two posts rests, though nothing is under its middle). r: { b, def, scale }; under(x, y, z): is there
// something solid, not itself, from 6 cm above that point to 8 below it?
export function heldUp({ b, def, scale }, under) {
  const t = b.translation();
  if (under(t.x, t.y, t.z)) return true; const sz = def.size; if (!sz) return false;
  const q = b.rotation(), xx = q.x * q.x, yy = q.y * q.y, zz = q.z * q.z, xy = q.x * q.y, xz = q.x * q.z, yz = q.y * q.z, wx = q.w * q.x, wy = q.w * q.y, wz = q.w * q.z;
  const m = [1 - 2 * (yy + zz), 2 * (xy - wz), 2 * (xz + wy), 2 * (xy + wz), 1 - 2 * (xx + zz), 2 * (yz - wx), 2 * (xz - wy), 2 * (yz + wx), 1 - 2 * (xx + yy)];      // its turn, as rows
  const c = def.collider, g = c && c.center && c.type !== 'multi' ? c.center : [0, sz[1] / 2, 0], h = [sz[0] / 2 * scale, sz[1] / 2 * scale, sz[2] / 2 * scale];
  const cx = t.x + (m[0] * g[0] + m[1] * g[1] + m[2] * g[2]) * scale, cy = t.y + (m[3] * g[0] + m[4] * g[1] + m[5] * g[2]) * scale, cz = t.z + (m[6] * g[0] + m[7] * g[1] + m[8] * g[2]) * scale;
  const ex = Math.abs(m[0]) * h[0] + Math.abs(m[1]) * h[1] + Math.abs(m[2]) * h[2], ey = Math.abs(m[3]) * h[0] + Math.abs(m[4]) * h[1] + Math.abs(m[5]) * h[2], ez = Math.abs(m[6]) * h[0] + Math.abs(m[7]) * h[1] + Math.abs(m[8]) * h[2], y0 = cy - ey;
  if (under(cx, y0, cz)) return true;
  return (under(cx - 0.7 * ex, y0, cz) && under(cx + 0.7 * ex, y0, cz)) || (under(cx, y0, cz - 0.7 * ez) && under(cx, y0, cz + 0.7 * ez));
}

// opts: { gravity, step, engine: 'rapier' (what is not said otherwise) | 'jolt' (physics-jolt.js, fetched when a world asks for it) }
export async function createPhysics(opts = {}) {
  if (opts.engine === 'jolt') return (await import('./physics-jolt.js')).createPhysics(opts);
  await start();
  const world = new RAPIER.World({ x: 0, y: opts.gravity ?? -9.81, z: 0 });
  const STEP = opts.step || 1 / 60; world.timestep = STEP;
  const owners = new Map();                  // collider handle -> whatever owns it (an entity)
  const resting = [];                        // bodies spawned at rest, waiting for their first step
  const walkers = new Set();      // the capsules of those who walk: a floor to nobody
  const own = (col, owner) => { if (owner) owners.set(col.handle, owner); return col; };

  // the colliders of a manifest entry, attached to body; scale is uniform. A sensor is felt by rays and overlaps but pushes nothing.
  function shape(def, body, owner, scale = 1, sensor = false) {
    const made = [], fr = def.friction ?? 0.5, re = def.restitution ?? 0.1, mass = Math.max(0.001, (def.mass ?? 1) * scale * scale * scale);
    const add = (d, m) => { d.setFriction(fr).setRestitution(re).setMass(m); if (sensor) d.setSensor(true); made.push(own(world.createCollider(d, body), owner)); };
    const one = (c, mass) => {
      const g = (c.center || [0, 0, 0]).map(v => v * scale);
      if (c.type === 'cylinder') {
        const d = RAPIER.ColliderDesc.cylinder(c.halfHeight * scale, c.radius * scale).setTranslation(g[0], g[1], g[2]);
        if (c.axis === 'x') d.setRotation({ x: 0, y: 0, z: S, w: S }); else if (c.axis === 'z') d.setRotation({ x: S, y: 0, z: 0, w: S });
        add(d, mass);
      } else if (c.type === 'ball') add(RAPIER.ColliderDesc.ball(c.radius * scale).setTranslation(g[0], g[1], g[2]), mass);
      else if (c.type === 'box') { const q = c.center ? g : [0, c.half[1] * scale, 0]; add(RAPIER.ColliderDesc.cuboid(c.half[0] * scale, c.half[1] * scale, c.half[2] * scale).setTranslation(q[0], q[1], q[2]), mass); }
      else if (c.type === 'capsule' || c.type === 'cone') { const d = RAPIER.ColliderDesc[c.type](c.halfHeight * scale, c.radius * scale).setTranslation(g[0], g[1], g[2]); if (c.axis === 'x') d.setRotation({ x: 0, y: 0, z: S, w: S }); else if (c.axis === 'z') d.setRotation({ x: S, y: 0, z: 0, w: S }); add(d, mass); }
      else if (c.type === 'mesh') add(RAPIER.ColliderDesc.trimesh(Float32Array.from(c.vertices, v => v * scale), Uint32Array.from(c.indices)).setTranslation(g[0], g[1], g[2]), mass);
      else if (c.type === 'multi') { const n = Math.max(1, c.parts.length); for (const part of c.parts) one(part, mass / n); }
      else {
        const tot = c.volumes.reduce((a, b) => a + b, 0) || 1;
        c.hulls.forEach((h, i) => { const d = RAPIER.ColliderDesc.convexHull(scale === 1 ? new Float32Array(h) : Float32Array.from(h, v => v * scale)); if (d) add(d, mass * c.volumes[i] / tot); });
      }
    };
    one(def.collider || { type: 'box', half: (def.size || [1, 1, 1]).map(v => v / 2) }, mass);
    return made;
  }

  const P = {
    RAPIER, world, STEP, engine: 'rapier', can: { ragdoll: false, soft: false },      // (what only Jolt does)
    // o: { pos [x,y,z], quat, fixed, sleeping, owner, scale, sensor }
    body(def, o = {}) {
      const d = o.fixed ? RAPIER.RigidBodyDesc.fixed() : RAPIER.RigidBodyDesc.dynamic();
      const p = o.pos || [0, 0, 0]; d.setTranslation(p[0], p[1], p[2]).setRotation(o.quat || ID);
      if (!o.fixed) {
        // round things would roll for ever on a hard floor: there is no rolling resistance in the solver, so spin is damped instead
        const t = def.collider?.type, small = Math.max(...(def.size || [1, 1, 1])) * (o.scale || 1) < 0.13;
        d.setCanSleep(true).setLinearDamping(0.04).setAngularDamping(def.spinDamping ?? (t === 'ball' ? 2.2 : t === 'cylinder' ? 0.7 : small ? 1.1 : 0.22));
        if (o.sleeping) d.setGravityScale(0);          // see step(): it is put to sleep after its first step, and weighs nothing until then
        if (Math.min(...(def.size || [1, 1, 1])) * (o.scale || 1) < 0.16) d.setCcdEnabled(true);      // small things struck hard must not pass through the floor
      }
      const b = world.createRigidBody(d); b.colliders_ = shape(def, b, o.owner, o.scale || 1, !!o.sensor);
      if (o.sleeping && !o.fixed) resting.push({ b, def, scale: o.scale || 1 });
      return b;
    },
    // a flat floor: a slab whose top is at y
    ground(half = 200, y = 0, friction = 0.9, owner = null) {
      const b = world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(0, y - 0.5, 0));
      own(world.createCollider(RAPIER.ColliderDesc.cuboid(half, 0.5, half).setFriction(friction).setRestitution(0.2), b), owner); return b;
    },
    // the level ground `b` (its top at y = 0) made anew with ponds sunk into it (sunken.js). No ponds: whole again.
    sink(b, half, ponds, friction = 0.9) {
      const owner = owners.get(b.collider(0)?.handle) || null; while (b.numColliders()) { const c = b.collider(0); owners.delete(c.handle); world.removeCollider(c, false); }
      const t = b.translation(), { slabs, basins } = sunken([t.x, t.y, t.z], half, ponds), put = (d) => own(world.createCollider(d.setFriction(friction).setRestitution(0.2), b), owner);
      for (const { vertices, indices } of basins) put(RAPIER.ColliderDesc.trimesh(vertices, indices)); for (const { center: c, half: h } of slabs) put(RAPIER.ColliderDesc.cuboid(...h).setTranslation(...c)); return b;
    },
    // ground that is not flat: f = { n, heights, size } from terrain.js (n cells a side over size metres, centred on the origin, or on f.at: [x, z])
    heightfield(f, friction = 0.9, owner = null) {
      const b = world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(f.at ? f.at[0] : 0, 0, f.at ? f.at[1] : 0));
      own(world.createCollider(RAPIER.ColliderDesc.heightfield(f.n, f.n, f.heights, { x: f.size, y: 1, z: f.size }).setFriction(friction).setRestitution(0.2), b), owner); return b;
    },
    // a fixed box, for walls and kerbs: centre and half-extents
    block(cx, cy, cz, hx, hy, hz, yaw = 0, owner = null, friction = 0.8) {
      const b = world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(cx, cy, cz).setRotation({ x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) }));
      own(world.createCollider(RAPIER.ColliderDesc.cuboid(hx, hy, hz).setFriction(friction), b), owner); return b;
    },
    // a fixed upright post: tree trunks, poles
    pillar(cx, cz, radius, height, y = 0, owner = null) {
      const b = world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(cx, y + height / 2, cz));
      own(world.createCollider(RAPIER.ColliderDesc.cylinder(height / 2, radius).setFriction(0.7), b), owner); return b;
    },
    remove(body) { if (!body) return; const i = resting.findIndex((r) => r.b === body); if (i >= 0) resting.splice(i, 1); for (const c of body.colliders_ || []) owners.delete(c.handle); world.removeRigidBody(body); },      // (one that was taken away before its first step is waited for no longer: a world stopped and begun again at once)
    // from now on it goes where it is put (setNextKinematicTranslation), and carries and pushes what it meets
    kinematic(body) { body.setBodyType(RAPIER.RigidBodyType.KinematicPositionBased, true); },
    // Rapier wakes every new body for its first step, so a thing set down at rest is put to sleep right after that step
    // ...but only if something holds it up: a thing left in the air is not at rest, and falls. And nothing that touches a thing
    // left awake is put to sleep either: a body sent to sleep while a waking one already leans on it is carried along with the
    // waking one's island while its own contacts are passed over, and it sinks through the floor. So waking spreads to whatever
    // it touches, and that whole heap settles by itself.
    step() {
      world.step();
      if (resting.length) {
        const live = resting.filter((r) => world.bodies.contains(r.b.handle)), held = new Map(); resting.length = 0;
        for (const r of live) held.set(r.b.handle, heldUp(r, (x, y, z) => !!world.castRay(new RAPIER.Ray({ x, y: y + 0.06, z }, { x: 0, y: -1, z: 0 }), 0.14, true, RAPIER.QueryFilterFlags.EXCLUDE_SENSORS, undefined, undefined, r.b)));
        const loose = live.filter((r) => !held.get(r.b.handle)).map((r) => r.b);          // (kept for whoever checks a world: what was found with nothing under it)
        const awake = (o) => (held.has(o.handle) ? !held.get(o.handle) : o.isDynamic() && !o.isSleeping());
        for (let again = true; again;) { again = false;
          for (const r of live) { if (!held.get(r.b.handle)) continue; let near = false;
            for (const c of r.b.colliders_ || []) world.contactPairsWith(c, (other) => { const o = other.parent(); if (o && o.handle !== r.b.handle && awake(o)) near = true; });
            if (near) { held.set(r.b.handle, false); again = true; } } }
        for (const r of live) { const h = held.get(r.b.handle); r.b.setGravityScale(1, !h); if (h) r.b.sleep(); }
        P.rested = { set: live.length, asleep: live.filter((r) => held.get(r.b.handle)).length, loose };
      }
    },
    // Rays and walkers find things through an index that is only brought up to date by a step. After a world is built or rebuilt,
    // and before anything asks where the floor is, this takes a step of no length: nothing moves, and the index is current.
    refresh() { const t = world.timestep; world.timestep = 1e-7; world.step(); world.timestep = t; },
    ownerOf: (collider) => owners.get(collider.handle),
    // the first thing a ray meets: { owner, collider, dist, point, normal } or null. solid: pass ghosts by (a ray for picking sees them; a foot does not)
    // people false: those who walk are passed by as well (a camera that stopped short of somebody would end up against their back)
    ray(o, d, max = 500, exclude = null, solid = false, people = true) {
      const hit = world.castRayAndGetNormal(new RAPIER.Ray({ x: o[0], y: o[1], z: o[2] }, { x: d[0], y: d[1], z: d[2] }), max, true, solid ? RAPIER.QueryFilterFlags.EXCLUDE_SENSORS : undefined, undefined, undefined, exclude || undefined, people ? undefined : (c) => !walkers.has(c.handle));
      if (!hit) return null;
      const t = hit.timeOfImpact;
      return { owner: owners.get(hit.collider.handle), walker: walkers.has(hit.collider.handle), collider: hit.collider, dist: t, point: [o[0] + d[0] * t, o[1] + d[1] * t, o[2] + d[2] * t], normal: [hit.normal.x, hit.normal.y, hit.normal.z] };
    },
    // how far off the first thing is that stands where it is for good (a wall, a house, a hillside), or null: what can be pushed, who walks and ghosts are looked past
    wall(o, d, max = 500) { const h = world.castRay(new RAPIER.Ray({ x: o[0], y: o[1], z: o[2] }, { x: d[0], y: d[1], z: d[2] }), max, true, RAPIER.QueryFilterFlags.ONLY_FIXED | RAPIER.QueryFilterFlags.EXCLUDE_SENSORS); return h ? h.timeOfImpact : null; },
    // how much open air there is round a point: how far off the nearest solid surface is (0: inside something), 9 at most
    gap(x, y, z) { const h = world.projectPoint({ x, y, z }, true, RAPIER.QueryFilterFlags.EXCLUDE_SENSORS); return h ? (h.isInside ? 0 : Math.min(9, Math.hypot(h.point.x - x, h.point.y - y, h.point.z - z))) : 9; },
    // could somebody of this girth and height stand with their feet at x, y, z? What is no higher than a step is stepped over, and
    // people are not counted: they move
    room(x, y, z, r = 0.3, tall = 1.7) {
      const low = y + 0.34, half = Math.max(0.05, (tall - 0.34) / 2 - r); let free = true;
      world.intersectionsWithShape({ x, y: low + half + r, z }, ID, new RAPIER.Capsule(half, r), (c) => { if (walkers.has(c.handle)) return true; free = false; return false; }, RAPIER.QueryFilterFlags.EXCLUDE_SENSORS);
      return free;
    },
    // someone who walks: a capsule moved by intent, that slides along what it meets, climbs small steps and shoves what is loose
    character(o = {}) {
      // A walker keeps a hair's breadth from what it stands on. Set down with less, it is counted as already inside the floor, and
      // sinks and stutters; so wherever it is put, it is put that hair above.
      const r = o.radius ?? 0.3, h = o.height ?? 1.7, half = Math.max(0.01, h / 2 - r), p = o.pos || [0, 0, 0], GAP = 0.03;
      const body = world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(p[0], p[1] + GAP + h / 2, p[2]));
      const col = own(world.createCollider(RAPIER.ColliderDesc.capsule(half, r).setFriction(0.2), body), o.owner);
      walkers.add(col.handle);
      const cc = world.createCharacterController(0.02);
      cc.setUp({ x: 0, y: 1, z: 0 }); cc.setSlideEnabled(true); cc.enableAutostep(o.step ?? 0.32, 0.15, true); cc.enableSnapToGround(0.25);
      cc.setMaxSlopeClimbAngle(50 * Math.PI / 180); cc.setMinSlopeSlideAngle(40 * Math.PI / 180);
      cc.setApplyImpulsesToDynamicBodies(true); cc.setCharacterMass(o.mass ?? 70);
      const C = {
        body, collider: col, grounded: true, x: p[0], y: p[1] + GAP, z: p[2],
        // ask to move by (dx, dy, dz); what was possible is applied and returned.
        // ride: { d [x, y, z], top } when the floor underfoot is itself moving: how far it moves this step, and how high it stands.
        // Rapier's walker gives uneven answers when it feels for a floor that moves (measured: it both drags and stalls), so on a
        // moving floor the walker is not asked to feel for it: it is carried with the floor, kept at its top, and moves across it.
        move(dx, dy, dz, ride) {
          if (ride && dy <= 0) {
            cc.computeColliderMovement(col, { x: dx, y: 0, z: dz }, RAPIER.QueryFilterFlags.EXCLUDE_SENSORS);
            const m = cc.computedMovement(), out = { x: m.x, y: 0, z: m.z }; C.grounded = true;
            C.x += m.x + ride.d[0]; C.z += m.z + ride.d[2]; C.y = ride.top + ride.d[1] + 0.02;
            body.setNextKinematicTranslation({ x: C.x, y: C.y + h / 2, z: C.z });
            return out;
          }
          const cx = ride ? ride.d[0] : 0, cz = ride ? ride.d[2] : 0;                                              // leaving a moving floor by jumping: its motion goes along
          cc.computeColliderMovement(col, { x: dx + cx, y: dy, z: dz + cz }, RAPIER.QueryFilterFlags.EXCLUDE_SENSORS);      // ghosts are walked through, not stood on
          const m = cc.computedMovement(); C.grounded = cc.computedGrounded();
          C.x += m.x; C.y += m.y; C.z += m.z;
          body.setNextKinematicTranslation({ x: C.x, y: C.y + h / 2, z: C.z });
          return { x: m.x - cx, y: m.y, z: m.z - cz };
        },
        place(x, y, z) { C.x = x; C.y = y + GAP; C.z = z; body.setTranslation({ x, y: C.y + h / 2, z }, true); },
        destroy() { owners.delete(col.handle); walkers.delete(col.handle); world.removeCharacterController(cc); world.removeRigidBody(body); },
      };
      return C;
    },
    setGravity(g) { world.gravity = { x: 0, y: g, z: 0 }; },
    count() { return world.bodies.len(); },
    // done with it: its memory is given back at once (it would be sometime after nobody held it any more; on Jolt it is this or nothing)
    free() { if (!P.freed) { P.freed = true; world.free(); } },
  };
  return P;
}

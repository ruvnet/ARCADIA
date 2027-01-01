# ADR-008: two physics engines behind one interface

Status: built. December 2026.

## What `engine/physics.js` really is

Everything that moves in Arcadia moves through one object, `P`, made by `await createPhysics({ gravity, step, engine })`. Lengths are metres,
masses kilograms, times seconds, speeds metres a second, impulses newton seconds; y is up; a turn is `{ x, y, z, w }`. A body's place is that of
its own origin (the middle of its foot), not of its centre of mass.

| Call | What it does and returns | Who calls it |
|---|---|---|
| `P.body(def, { pos, quat, fixed, sleeping, owner, scale, sensor })` | A body from a manifest entry (`size, mass, friction, restitution, collider`). `sleeping`: at rest from the start if something holds it up. `sensor`: rays find it, nothing meets it. | sim.js, engine.js, figure/figures.js, play/headless.js |
| `P.ground(half, y, friction, owner)`, `P.heightfield({ n, heights, size }, friction, owner)` | The floor: a slab, or land with a shape (terrain.js). A body. | sim.js, engine.js |
| `P.block(cx, cy, cz, hx, hy, hz, yaw, owner, friction)`, `P.pillar(cx, cz, radius, height, y, owner)` | A fixed box, a fixed post. A body. | play/headless.js, tests |
| `P.remove(body)` | Takes it out; what leaned on it wakes. | engine.js, figures.js, headless.js |
| `P.kinematic(body)` | From now on it goes where it is put, carries and pushes. (New: scene.js used to reach into Rapier for this.) | scene.js, headless.js |
| `P.step()` | One step of 1/60 s (`P.STEP`). | engine.js, sim.js, headless.js |
| `P.refresh()` | After building, before anybody asks where the floor is. | play/game.js |
| `P.ray(from, way, max, but, solid, people)` | The first thing met: `{ owner, walker, collider, dist, point, normal }` or null. `solid`: ghosts are passed by. `people` false: those who walk are too. | scene.js (picking, camera), engine.js, wayfarer.js (feet), game.js (bolts, bots), board.js, turns.js, car.js, limp.js, bots.mjs |
| `P.room(x, y, z, r, tall)` | Could somebody stand there? | play/board.js, play/limp.js |
| `P.character({ pos, radius, height, mass, step, owner })` | Somebody who walks: `{ body, grounded, x, y, z, move(dx, dy, dz, ride) -> what was possible, place, destroy }`. On Jolt also `struck`: what has just come at them, and how hard. | play/walker.js |
| `P.setGravity(g)`, `P.world.gravity.y`, `P.count()`, `P.ownerOf(collider)` | | scene.js, game.js, tests |
| `P.free()` | Done with it: its memory is given back now. (New.) | sim.js, headless.js, tests |
| `P.engine`, `P.can.ragdoll / vehicle / soft` | Which engine this is, and what only it can do. (New.) | car.js, limp.js, play/soft.js |
| `P.ragdoll(o)`, `P.vehicle(body, o)`, `P.soft(o)` | Only on Jolt: jolt/ragdoll.js, jolt/vehicle.js, jolt/soft.js say what each returns. | limp.js, car.js, play/soft.js |

A body answers to Rapier's own names, on both engines: `translation, rotation, linvel, angvel, worldCom, mass, bodyType, isDynamic, isSleeping,
isEnabled, setTranslation, setRotation, setLinvel, setAngvel, applyImpulse, applyImpulseAtPoint, applyTorqueImpulse, setNextKinematicTranslation,
setNextKinematicRotation, setEnabled, setLinearDamping, setAngularDamping, setGravityScale, enableCcd, sleep, wakeUp, numColliders, collider(i)`.

There are no joints in the engine, and nobody listens to contacts: a hard knock is read from a sudden change of speed (play/game.js), and stays so.

## Context

Rapier is easy to use and quick with loose things. It has no ragdolls ready made, its vehicle here is four rays under a box, and it has no cloth. Jolt has all three, and a character that is told what hits it. It is not better at everything, so a
world chooses.

## What was looked at

- Jolt's own architecture pages (<https://jrouwe.github.io/JoltPhysics/>): the solver (sequential impulses, after Erin Catto's 2009 talk
  "Modeling and Solving Constraints"), soft bodies by extended position-based dynamics (Macklin, Müller and Chentanez, "XPBD", 2016), when a
  simulation repeats exactly, what a convex radius is, and the two kinds of character.
- The JavaScript build's notes (<https://unpkg.com/jolt-physics@1.1.0/README.md>): its seven flavours, and that nothing is freed by itself.
- What Rapier promises about repeating exactly (<https://rapier.rs/docs/user_guides/javascript/determinism>).
- How heavy the parts of a body are: de Leva's 1996 table
  (<https://wiki.has-motion.com/Adjusted_Zatsiorsky-Seluyanov%27s_segment_inertia_parameters>).
- The rest was measured here: the scripts are the tests named below.

## What was chosen, and why

**The build.** `jolt-physics` 1.1.2 (MIT), the single-threaded one with its WebAssembly in a file of its own: 970,094 + 2,027,832 bytes, 0.88 MB
as gzip sends it. A page fetches it when a world asks for it and never otherwise; a built game carries it only if its world is on Jolt. The
threaded build needs memory shared between threads, which browsers give only to a page served with cross-origin isolation; the artifact host does
not serve one so. Its SIMD comes with the threaded builds; a single-threaded build with SIMD would have to be compiled, which was not done.

**Exactness against speed.** On Jolt's defaults a stack of ten boxes fell in 36 of 96 trials (Rapier: none). Two collision steps to a step and
twelve velocity steps bring that to 2 of 96, both with ten times the weight on top. This is why Jolt is the slower of the two for falling crates
here (below). Things may sink 2 mm into each other, not 20, or tables tilt and balls roll off them. Hulls keep their corners (they are blunted by
up to 5 cm otherwise, and a pallet truck then stands on air). Friction and bounce are averaged, as on Rapier. Spin is damped by the same numbers.

**Memory.** Jolt's objects are not collected. A world keeps a list of what it took and gives it all back in `P.free()`; if a world is dropped
without a word, a finalizer does it. (Two Jolt worlds alive at the same moment cost 2,912 bytes that are not given back, a table of the library's
own, so a page frees one before it makes the next; a check by simulation that runs beside a world in the page leaves that much.) Contact listeners are functions that know no world, because the library holds on to them.

**The walker** is Jolt's virtual character with a rigid capsule following it, raised 15 cm so that small things are not pinched under a round
foot and shot away. It pushes by a rule of its own: at a thing's middle, no harder than nine newtons for each kilo of the walker.

**People who go limp** (`c.ragdoll`, figure/limp.js, jolt/ragdoll.js, play/limp.js). Sixteen of the twenty-four bones become parts, joined by
fifteen swing-twist joints whose middle is turned to where a real joint's is, so that a knee is a cone that opens backwards only. Muscles
(motors) start in the pose that is drawn, bring the arms out against the fall, and are let go within a second; in the air, and in a dive, they
hold. What falls slowly is damped more and more, and sleeps. Getting up is a move keyed by hand from the back and from the front
(figure/rise.js), blended from the pose they lay in; whatever hand or foot would pass through the floor on the way is set down on it, and knee
or elbow bends to suit. The walker's own body is out of the world meanwhile and comes back where there is room to stand. On Rapier, or with
the technique off, `fall` says no and the game plays the fall it always did.

**The car** has an engine, a clutch, four gears, two differentials, brakes shared out by the weight on each wheel, a tyre whose grip peaks and
falls off with slip, and a driver who catches a slide. It answers to the calls of the old car, so bots, gates and camera know no difference.

**Cloth and soft balls.** A net of at most a few hundred points is simulated; a finer skin is laid through it by splines, with normals worked out
for every picture. One material draws every cloth: colour and pattern belong to the piece. The wind pushes each face by the square of the speed of
the air through it, written straight into the library's memory. Cloth further than 20 m from the player (10 on a phone) is let rest and drawn
swaying. A cloth between the player and the camera is thinned to a veil. The shader works out how much cloth a pixel covers, and lets whatever
repeats (the rings of the wave pattern, checks, threads) run into its mean before it is finer than that, or a curtain down the street would crawl.

## What it costs, and what was measured

In Chrome on the machine with the card (tests/browser/jolt_bench.mjs), milliseconds a step, crates of 60 cm let fall in a heap:

| Crates | Rapier falling | Jolt falling | Rapier at rest | Jolt at rest |
|---|---|---|---|---|
| 200 | 0.61 | 1.32 | 0.030 | 0.001 |
| 500 | 1.32 | 3.18 | 0.066 | 0.001 |
| 1,000 | 2.25 | 8.50 | 0.127 | 0.001 |

So: a world of many loose things belongs on Rapier. Jolt costs nothing for what rests. Tumbledown (330 things then, 383 now, the others fixed
blocks; sixteen of them soft) took 3.0 ms a step there, nearly all of it cloth, and 0.5 ms to lay the skins; on Rapier 0.1 ms and none. Played
from start to finish by its bot, with other jobs on the same machine, everything but the drawing took 5.0 ms a step. A person who falls takes
0.1 to 0.3 ms a step until they lie still, a cloth about 0.25. A world takes 11 to 19 MB of Jolt's memory (10 of it scratch space for a step),
all given back; the library asks for 128 MB of address space when it starts, whatever is used of it.

Drawing takes no pass and no texture of its own: a soft thing is one more mesh in the passes there are. The sixteen of Tumbledown have 29,000
corners and 55,000 triangles on high (1.3 MB of buffers, filled anew for each picture for those that move), 15,000 and 28,000 on low (0.7 MB),
6,500 and 12,000 where there is no graphics card. In Node on a 2.3 GHz server processor shared with other work, counting the processor's own time,
a step of Tumbledown played by its bot took 5.4 ms with cloth awake within 20 m, 3.6 ms within the 10 m of a phone, and 1.3 ms on Rapier. No phone
was at hand to measure on.

The two agree within the bounds that tests/physics.test.mjs states: a stack of ten stands; a crate slides as far within 5%; a throw lands within
2%; a ray meets every form of collider within a millimetre (a cylinder within two: Rapier stops up to 1.3 mm short of one, Jolt does not); uneven
ground within 3 cm on hills of 12 m (measured: 4 mm). The same input twice gives the same bytes. Fifty worlds in turn leave nothing behind. Every
template's bot wins on both (`ENGINE=jolt node tests/templates.test.mjs`), but for "flat", which is not finished.

Known differences: on Rapier a walker is held up about 20 cm by a step of 30, on Jolt hardly; a soft ball does not collide with cloth, nor two
cloths with each other; a cone's tip is 2 cm blunt on Jolt; a very firm soft ball bounces a little askew.

## What was left out

- Threads and SIMD (above). - Tracked vehicles, motorcycles and boats: the library has the first two, no world asks for them yet.
- Tearing cloth, and cloth worn by people: what hangs from a figure is still moved by its bones. - Limbs that are hit one by one while somebody
stands (a flinch by physics): the filmed flinches are better. - Making Jolt the usual engine: the numbers above say no.

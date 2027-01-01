# Arcadia models

A model is a small JSON document: an ordered list of simple shapes, combined with booleans and blends, coloured and given a
finish. This library turns that document into a triangle mesh with a physics collider, quickly enough to edit by touch. People
edit the document with handles; Claude edits the same document in chat with the same commands.

No dependencies, no build step. The same files run in a browser and in Node 22.

```js
import { createModelStore, newModel, buildModel, buildModelAsync, pickShape, toGLB, SAMPLES } from './engine/model/index.js';

const store = createModelStore(newModel('Mug'));
store.apply([{ op: 'add', shape: { kind: 'cylinder', p: { radius: 0.042, height: 0.095, round: 0.007 }, pos: [0, 0.0475, 0], color: '#2f6f8f', finish: 'gloss' } }]);
store.apply([{ op: 'add', shape: { kind: 'cylinder', name: 'Inside', p: { radius: 0.0365, height: 0.095 }, pos: [0, 0.0555, 0], op: 'cut', color: '#f4efe4' } }]);
const { mesh, def, bounds, stats, problems } = buildModel(store.doc);          // or { detail: 'draft' } while a handle is being dragged
```

| file | what it is |
| --- | --- |
| `model.js` | the document: schema, catalog, checks and repairs, the store of undoable commands, the chat summary |
| `build.js` | `buildModel`, `buildModelAsync`, `pickShape`: the one door the studio uses |
| `prims.js`, `sdf.js` | each shape as a distance function; the document compiled into one field, and the pruning that makes it fast |
| `grid.js`, `mesher.js` | the field made into a mesh that keeps its sharp edges (dual contouring), then normals, colours, crisp borders |
| `skin.js` | which bones each vertex follows |
| `collider.js` | volume, mass and the collider; a quickhull and a convex decomposition |
| `export.js` | OBJ and binary glTF |
| `samples.js` | fifteen models to start from |
| `index.js` | re-exports the public API |

## The document: `arcadia.model/1`

Metres, +y up. The model stands on y = 0 and faces +z. Angles are degrees.

```
{ schema: 'arcadia.model/1', name: 'Mug',
  settings: { detail: 0.02, crease: 40, collider: 'auto', density: 600, mass: 0, friction: 0.6, restitution: 0.2 },
  shapes: [ { id, name, kind, p: { ...the kind's own sizes },
              pos: [x, y, z], rot: [pitch, yaw, roll], scale: 1 | [x, y, z],
              op: 'add' | 'cut' | 'keep' | 'paint', blend: 0, mirror: null | 'x',
              color: '#rrggbb', finish: 'matte', rough?, metal?, glow?,
              mods: { shell?, inflate?, taper?, twist?, bend?, bendAxis?, repeat?: { count, axis, spacing, center }, radial?: { count, axis, angle } },
              bone?, rigid?, hidden?, locked?, parent? } ] }
```

**Settings.** `detail` is the size of a cell in metres at final quality: smaller is finer, and a model is about (its longest
side / detail) cells long. `crease` is the angle in degrees beyond which an edge is shaded as an edge. `collider` is `auto`,
`hull`, `box`, `shapes` or `none`. `mass` (kg) is used if above 0, otherwise volume x `density`.

**Order matters.** Shapes are combined in list order, each against everything before it:

- `add` joins the shape to what is there. `blend` (metres) rounds the join; colours, finishes and bone weights blend with it.
- `cut` carves the shape away. The carved face takes the cutter's colour and finish (so the inside of a mug can be glazed white).
- `keep` leaves only what lies inside the shape.
- `paint` recolours the surface that lies inside the shape and changes no geometry. With `blend: 0` the edge is crisp; a `blend`
  wider than about 1.25 cells gives a soft edge of that width. Paint covers only what came before it: a hat added after the eyes
  are painted is not painted.

A blend works against everything already there, not just the neighbour that was meant. Keep it local with groups and order: the
humanoid sample puts each limb in a group (its pieces blend with each other, the limb joins the body with its own smaller
blend) and adds the legs before the arms, or a thigh joined with a wide blend would grow a web across to the forearm hanging
beside it.

**Groups.** A shape with `kind: 'group'` holds the shapes that name it as `parent`. They are combined among themselves first, in
list order, and the result then joins the model as one shape with the group's own `op` and `blend`. The group's `pos`, `rot` and
`scale` carry its children. A group with `op: 'paint'` is a stencil: the region its children make is painted the group's colour.

**Rotation** follows the worlds' convention (`engine/math.js: eulerQuat`): roll about z, then pitch about x, then yaw about y.

**Mirror.** `mirror: 'x'` adds the reflection across x = 0 of the shape's parent (the model, or its group). A mirrored shape
bound to a bone whose name ends in L or R has its reflection on the opposite bone.

**Kinds.** Every kind is centred on its own box, y up. `catalog()` has labels, limits, steps and defaults for all of this.

| kind | `p` | notes |
| --- | --- | --- |
| `box` | `size [w, h, d]`, `round` | |
| `ball` | `radius` | a lopsided `scale` makes it an exact ellipsoid |
| `ellipsoid` | `size [w, h, d]` | exact distance, so blends are even all round |
| `capsule` | `radius`, `height` (tip to tip), `top` (top radius; 0: same) | with `top` it tapers: limbs, fingers, horns |
| `cylinder` | `radius`, `height`, `round` | |
| `cone` | `radius` (bottom), `top`, `height`, `round` | `top: 0` is a cone, else a frustum |
| `torus` | `radius` (ring), `tube` | lies flat |
| `wedge` | `size [w, h, d]`, `round` | a ramp: full height at -z, nothing at +z |
| `prism` | `sides` 3..16, `radius`, `height`, `round` | upright |
| `pyramid` | `size [w, h, d]`, `sides` | |
| `lathe` | `points [[radius, height], ...]`, `smooth` | the outline spun round y; what lies between it and the axis is solid |
| `extrude` | `points [[x, y], ...]`, `depth`, `bevel`, `round`, `smooth` | an outline drawn facing the front, given depth along z |
| `tube` | `points [[x, y, z], ...]`, `radius`, `end`, `radii [...]`, `smooth` | a round rod along a path; the radius runs from `radius` to `end`, or is given point by point |
| `group` | (none) | see above |

**Modifiers** (`mods`) change the shape, not the tree:

| modifier | meaning |
| --- | --- |
| `shell: t` | hollow, leaving a wall `t` metres thick inside the surface (cut it open to see in) |
| `inflate: r` | grow by `r` metres all round, which rounds edges (negative shrinks) |
| `taper: a` | -0.95..0.95: narrows the top (positive) or the bottom (negative) to `1 - |a|` of its width |
| `twist: deg` | turns the top against the bottom about y |
| `bend: deg`, `bendAxis: 'x' \| 'z'` | bends the upright axis into an arc towards +x (or +z); the middle stays put |
| `repeat: { count, axis, spacing, center }` | copies in a row along the shape's own axis |
| `radial: { count, axis, angle }` | copies in a ring about the parent's axis (the model's, or the group's): put the shape off the axis and it goes round |

A group takes `shell`, `inflate`, `repeat` and `radial`. Copies of a shape blend with each other by the shape's own `blend`.
A model may hold 400 shapes and 1024 placed copies.

**Finishes**: `matte gloss metal wood stone fabric skin rubber glass glow`. Each has a default roughness, metalness and glow
(`sdf.js: FINISHES`); `rough`, `metal`, `glow` on a shape override them.

## The store

`createModelStore(doc)` has the shape of the world store (`engine/world.js`), so one UI drives both.

```
store.apply(ops, { label, source, merge })   -> the ops as applied (ids filled in); all or nothing; throws Error with a plain message
store.undo()  store.redo()                    -> the step, or null
store.on(fn)                                  -> fn({ ops, ids: Set, label, source }); returns a function that stops listening
store.get(id)  store.list()  store.children(groupId)  store.newId()  store.mark()  store.replace(doc)
store.doc  store.undoStack  store.redoStack  store.rev
```

| op | form |
| --- | --- |
| add | `{ op: 'add', shape: { kind, ... }, index? }` (`entity` is accepted for `shape`). New shapes get ids `s1`, `s2`, ... |
| set | `{ op: 'set', id, path, value }`. Paths: `pos`, `pos.1`, `p.radius`, `p.size.0`, `p.points.2.0`, `color`, `mods.twist`, `mods.repeat.count`, `parent`, ... `value: null` clears an optional field. The model itself is `id: 'model'` with paths `name` and `settings.detail` etc. |
| remove | `{ op: 'remove', id }`. A group goes with everything in it. |
| order | `{ op: 'order', id, index }` |

Values are fitted to their limits rather than refused; unknown kinds, settings and ids are refused. Every step records its
inverse, so undo is exact to the byte (`JSON.stringify(store.doc)` is the same before and after an undo and redo).

```
catalog()                 -> { schema, kinds, mods, groupMods, fields, settings, ops, finishes, bones, limits }
newModel(name)            -> an empty document          shapeDefaults(kind) -> a whole default shape
validateModel(doc)        -> [{ id, path, message }]    plain sentences; empty when sound
repairModel(doc)          -> { doc, problems }          the mended copy (what buildModel builds)
summarize(doc)            -> text, one line a shape, children indented under their group
```

## Building

```
buildModel(doc, opts) -> { mesh, def, bounds, stats, problems, ids, rig }
buildModelAsync(doc, { ...opts, signal, onProgress, slice }) -> Promise of the same
```

`opts`: `detail` `'final'` (default: the model's own setting) | `'draft'` (cells twice the size) | a cell size in metres;
`rig`, `rootBone` (default `'hips'`), `spans` (see skinning); `collider: false` to skip the collider; `maxCells` (default 3
million grid cells); `only: id` to build one shape (or group) alone, as if added: use it to draw a ghost of a cutter.

- `mesh.position`, `mesh.normal`: `Float32Array`, 3 a vertex. Triangles wind anticlockwise seen from outside.
- `mesh.color`: `Float32Array`, 3 a vertex, **linear** rgb (converted from the sRGB hex).
- `mesh.surface`: `Float32Array`, 4 a vertex: roughness, metalness, glow, finish number (index into `FINISH_NAMES`).
- `mesh.shape`: `Uint16Array`, 1 a vertex: index into `ids` (and into `doc.shapes`, if nothing was left out in repair) of the
  shape that colours the vertex most. A cut face answers with the cutter, a painted patch with the paint.
- `mesh.index`: `Uint32Array`.
- `mesh.skinIndex` (`Uint16Array`, 4 a vertex), `mesh.skinWeight` (`Float32Array`, 4 a vertex): only when `opts.rig` is given.
- `def`: `{ label, size, mass, friction, restitution, collider, volume, center }`, the form `kit.js` and `physics.js` use.
- `bounds`: `{ min, max, size, center }`.
- `stats`: `{ triangles, vertices, points, ms, colliderMs, cells, evals, blocks, detail, grid, coarsened, shapes, placed, ... }`.
  `detail` is the cell size really used, `cells` the grid's size, `evals` how many times the field was asked.
- `problems`: plain sentences: what was mended in the document, a detail that had to be coarsened to fit the cell budget, a
  shape too thin for the detail, a bend too tight, a bone the skeleton does not have.

The same document always gives byte-identical buffers. `buildModelAsync` does the same work in slices of `slice` ms (default
8), calls `onProgress(0..1)`, and rejects with an `AbortError` when `signal` aborts. Its result equals the synchronous one.

Working arrays are kept between builds (a model being edited is rebuilt over and over at the same size);
`releaseScratch()` drops them.

### How a mesh is made

Every shape is a signed distance function, exact or never over-stated. `add` is a minimum, `cut` and `keep` are maximums, a
blend is the polynomial smooth minimum; the fold also carries, at any point, the shares in which the shapes made the surface
there (for colour, finish and bones).

Space is cut into cells of the size asked for. Blocks of cells are tested from their middles, coarse to fine: since the field
changes by no more than the distance moved, a block whose middle is further from the surface than its own half-diagonal holds
no surface and is skipped whole, and every block that is kept gets a short programme naming only the shapes that can matter
inside it (one that gives exactly the same numbers as the full one there). Only corners of the last, two-cell blocks are
evaluated.

Where the field changes sign along a cell edge, the crossing point and the surface normal there are found, and each cell gets
the point that best fits all its crossings (a small least squares problem). On a flat or gently curved patch that is the middle
of the crossings; on an edge or corner it is the edge or corner itself, and it is taken even a cell and a half outside the cell
(a thin lip passes between the grid's corners unseen) provided the field confirms the surface is really there. That is dual
contouring. A cell the surface passes through twice gets two points, and two cells that would share four patches along one edge
part a sheet in two, so the result is a closed two-sided skin.

The lattice is a hair finer than asked and sits a little off the origin in y and z, so faces at round numbers never fall
exactly on it (two boxes that just touch would otherwise leave a paper-thin sheet between them). In x it is centred, so a
mirrored model gives a mirrored mesh.

Normals are the field's own gradient. A vertex is shared where the surface is smooth and copied, once a side, across an edge
sharper than `crease`; so a box shades flat and a blend shades smooth.

Colour borders are crisp where they should be. A join with no blend, or paint with no blend, is a border: each side is wholly
its own colour. Where such a border runs along an edge of the shape the vertices are already on it; where it does not (paint
across a smooth surface, two flush boxes) the vertices beside it are slid along the surface onto it, patches are cut along it,
and the vertices on it are copied, once a colour. The line follows the border, not the grid.

## Picking

```
pickShape(doc, origin, dir, maxDist = 1000) -> { id, point, normal, dist } | null
```

The ray is walked forward by the field's own value, which is never more than the distance to the nearest surface, so it cannot
step through anything. At the hit, the shape with the largest share of colour answers: the cutter for a carved face, the paint
for a painted patch, the same id for a shape and its mirror image. Hidden shapes are not there to be hit. It reads the
document, not a mesh, so it is right for a document that has not been built yet. About a millisecond a ray for 30 shapes.

## Skinning

```
buildModel(doc, { rig })      rig: figure/rig.js makeRig(), or { bones: [{ name, parent (index or -1), pos: [x, y, z] }] }
```

A shape names its bone (`bone: 'forearmL'`). A vertex follows the bones of the shapes that made it, in the shares they made it,
so where an arm blends into a chest the weights blend too. Cuts, keeps and paint colour a surface but never move it to their
own bone.

Each share is then spread along its limb. A limb is a chain of bones: upper arm, forearm, hand; upper leg, lower leg, foot;
hips, spine, chest, neck, head. Where a vertex lies along the chain decides which bone of it it follows, whatever bone its shape
named, and across each joint the change is eased over a short span (0.2 of the shorter neighbouring bone for limbs, 0.38 for the
trunk; `opts.spans = { limb, trunk, <boneName> }` overrides). That is what lets one capsule be a whole arm that bends at the
elbow. A shape with `rigid: true` stays on its own bone alone (a sword in a hand must not bend at the wrist). A shape with no
bone rides `rootBone` whole. A bone the rig does not have is reported in `problems` and falls back to `rootBone`. At most four
bones a vertex, weights summing to one.

`humanoidFor(rig)` lays the humanoid sample out on another build of the skeleton; `SAMPLES.humanoid` is laid out on the standard
adult (`STANDARD_JOINTS`, checked against `makeRig()` in the tests).

## Colliders

`settings.collider`:

- `auto`: a `box`, `ball` or `cylinder` when the model fills one to 94% or better; else, when the model is nothing but a few
  (at most 8) plain unblended boxes, balls, cylinders and capsules standing square to the axes, a `multi` of exactly those; else
  convex hulls: one, or, when one hull would claim more than 1.3 times the model's volume (a mug, a table, an L), up to 8 made
  by cutting the model where its cross-section changes most.
- `hull`: one hull. `box`: the bounding box. `shapes`: a `multi` with a part for each added shape (exact where it can be, its
  box where not). `none`: `def.collider` is `null`.

Hulls have at most 48 points. The quickhull takes the furthest point first, so stopping at 48 keeps the points that matter
most; the hull lies just inside the true one. A draft build does not cut into several hulls.

## Export

```
toOBJ(built, { name }) -> string        v x y z r g b (sRGB), vn, f a//a b//b c//c
toGLB(built, { name }) -> Uint8Array    binary glTF 2.0
```

The GLB has `POSITION`, `NORMAL`, `COLOR_0` (linear), `_SURFACE` (the four surface numbers) and `UNSIGNED_INT` indices, one
primitive and material for each finish in use, and, when the model was built with a rig, `JOINTS_0`, `WEIGHTS_0`, the bones as
nodes and a skin with inverse bind matrices.

## Tools

```
node tests/model.test.mjs          34 tests, about 15 s
node tools/model_bench.mjs         timings (below)
node tools/model_shots.mjs         contact sheets into shots/model/ (a software renderer, tools/model_render.mjs; no browser, no GPU)
node tools/model_shots.mjs --one creature --size 900 --zoom 3 --target 0,0.66,0.46 [--wire] [--draft] [--pose 1]
```

## Measured timings

`node tools/model_bench.mjs --runs 8` on the build machine: Node 22.24, 2 cores (Xeon 2.3 GHz), no GPU, one thread. The
machine was shared while this ran (load average about 3 on 2 cores), so these are on the slow side. Milliseconds.

| model | min | median | max | first build of the process | triangles | grid |
| --- | ---: | ---: | ---: | ---: | ---: | --- |
| 30 shapes, final (96 cells long) | 159 | 218 | 452 | 997 | 28 704 | 64x80x112 |
| 30 shapes, draft | 45 | 51 | 142 | 88 | 7 108 | 32x48x64 |
| 3-shape prop (a lamp), final | 28 | 29 | 37 | 46 | 15 888 | 64x80x48 |
| 30 shapes, final, no collider | 113 | 120 | 139 | | 28 704 | |
| 30 shapes at 144 cells long | 223 | 246 | 278 | | 65 504 | 80x128x160 |

Targets, by the median: 30 shapes final under 400 ms (met: 218; one build of the eight took 452 while the machine was busy),
draft under 80 ms (met: 51), 3-shape prop under 60 ms (met: 29). The collider is about 30 ms of the 30-shape build. The first
build in a fresh process is much slower (997 ms here) while the JavaScript engine is still compiling the code; a page can pay
that early by building a small model as it loads.

Samples, final then draft, median ms: mug 54 / 12, crate 171 / 56, sword 46 / 16, rocket 112 / 28, mushroom house 214 / 50,
robot 66 / 20, chair 48 / 16, low table 48 / 15, tree 112 / 28, car 106 / 31, chest 116 / 42, potion 60 / 16, traffic cone 38 / 12,
fox 194 / 47, humanoid 172 / 44. Sliced build of the 30-shape model in 8 ms slices: 146 ms. `pickShape`: 1.5 ms a ray.

## Known limits

- **Where a model sits.** Nothing is moved: the lowest point is wherever the shapes put it, and `bounds.min` says where that
  is. Seat a model by `-bounds.min[1]`, not by assuming 0 (the potion sample's smoothed base dips 1.45 mm below).
- **Hull colliders and standing.** A hull is the 48 furthest corners, greedily; a rounded base may get only two or three of
  them, and then the thing rocks. For a prop that must stand, set `settings.collider` to `'box'`.

- **Thin parts.** A part thinner than about two cells is not meshed reliably: at one cell it may come out ragged or vanish
  (a `problems` entry says so at final detail), and where two sheets of surface lie within a cell of each other a few sliver
  triangles can fold over (held to a ten-thousandth of the surface at final detail in the tests, a thousandth at draft).
  Make `detail` finer or the part thicker.
- **Small steps.** A step of less than a cell between two nearly flush surfaces (a band standing 8 mm proud at 8 mm detail)
  cannot be drawn and comes out ragged. Stand it two cells proud, make it exactly flush (a border across a flat face is
  followed cleanly), or paint it.
- **Small marks.** A painted or carved mark is drawn by the mesh, so it is only as fine as the cells: an eye three cells across
  is a crisp polygon, not a circle. The humanoid is built at 1 cm for that reason.
- **Blends reach everything before them** (see Order matters). There is no per-pair blend.
- **Where three colours meet**, only the nearest crisp border is followed at each vertex; the other may be a cell off there.
- **Deformed shapes** (`taper`, `twist`, `bend`) and lopsided scale on kinds that cannot take it into their own numbers are
  measured short rather than exactly, so a `blend` or `inflate` on them is wider than its number where the shape is squeezed.
  A bend is limited so the inside of the curve cannot fold through itself (the limit is reported).
- **`pyramid`** is measured exactly inside and at its faces and short outside its edges; `inflate` moves its faces out without
  rounding them.
- **A smooth `lathe` or `extrude`** is a curve of up to 48 or 64 short straight pieces; normals are smoothed over most of a
  cell to hide the facets, which works when the pieces are not much longer than a cell.
- **Mirror symmetry** of the mesh is exact for geometry in almost all cells (the tests allow 0.5% of vertices to differ) and
  looser where paint borders were followed.
- **Convex decomposition** is a quick one (axis-aligned cuts on a 12-cell sampling): good for mugs, tables and L shapes, crude
  for a creature. Hulls of neighbouring pieces overlap by a cell and a half.
- **Skin weights** are linear-blend weights along straight chains: a 90 degree elbow thins a little, as it does with any such
  skin. Shoulders and hips get only what the blend between torso and limb gives them.
- **One thread.** A build blocks for its whole length unless `buildModelAsync` is used; nothing here uses workers or WASM.
- **GLB** carries roughness and metalness per finish (averaged), not per vertex; the exact values are in `_SURFACE`.

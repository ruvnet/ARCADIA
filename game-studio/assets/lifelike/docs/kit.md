# The Kawabe open character kit

A lifelike adult body with a skeleton of 26 joints, shaped by sliders, with paint, eyes, hair and clothes. Made for this game and free for others to take.

Licences: the body's surface, its skeleton and the shapes named `m0` to `m40` derive from Meta's Momentum Human Rig and are under the Apache License 2.0 (`cast/kit-LICENSE.txt`, `cast/kit-NOTICE.txt`). Everything else is under the MIT licence (`LICENSE-kit.txt`). Nothing in it comes from Epic Games. Please do not use it to make a likeness of a real person.

## The files

| File | What is in it |
|---|---|
| `cast/kit.js` | `BODY`: the body (see below), its paint (`skin`, WebP), and `kit`: marks on the face, the mean skin colour, how armour is carried over. `MASK`: WebP, red = cloth, green = eyebrows, blue = lips, nails and socks. `MORE`: gzip; for each drawn point the body point it is a copy of, then the points of the soles. `SCALP`: WebP, red = where hair grows (the skin there is tinted when hair is worn), green = the cords of the sandals. |
| `cast/kitshapes.js` | `SHAPES.list`: for each shape its `id`, how many points `n` it moves and a scale `s`. `SHAPES.data`: gzip; for each shape `n` 16-bit point numbers, then `n` times three signed bytes (multiply by `s` for metres). |
| `cast/kitwear.js` | `WEAR.pieces` and `WEAR.data` (gzip): eyes, hair, a straw hat, jacket, trousers, sandals. All of them share one sheet of paint, 1024 pixels square, painted when the game runs; a piece's `box` is its place on it (x, y, width, height, as parts of the sheet). `SHEETS.jacket`: the jacket's paint map on the body's own sheet. |
| `js/hair.js` | The hair: `sow()` roots on a scalp shell and `groom()` grows cards from them (plain arithmetic, the same numbers in give the same hair out). `GROOMS` says how each style is combed; `HAIR_SLIDERS` are its six sliders. Hair's paint keeps, in its alpha, the share of each place that strands cover: draw it that way (alpha to coverage or a sample mask) |
| `cast/kitface2.js` | A second face, fetched only when it is chosen: `FACE`, the paint of head and neck, laid over the first sheet from its top left corner; `FMASK`, its eyebrows and lips; `BOX`, how much of the sheet they cover. |
| `js/kit.js` | Reads the three, shapes, paints. |

`BODY.mesh` is gzip of `v` points of 32 bytes each, then the lists of 16-bit corners whose lengths are in `i`, finest first. A point: position (3 x int16, metres times 16383.5, then a fourth that is -32767 on every point of the kit: the game's shader knows them by it, leaves out what their paint leaves empty, such as the ends of strands of hair, and warms their skin where light turns to shade), normal (3 x int8, one unused), place on the paint (2 x uint16), four joints (uint8), four weights (uint8, sum 255), centre of rotation (3 x int16, one unused). The rest pose is a T: arms along x (the left arm towards +x), feet at y = 0, facing +z, 1.66 m tall. `BODY.joints` holds the 26 joints in this order, each with its parent:

`Hips, Spine02, Spine01, Spine, neck, Head, LeftShoulder, LeftArm, LeftForeArm, LeftHand, RightShoulder, RightArm, RightForeArm, RightHand, LeftUpLeg, LeftLeg, LeftFoot, LeftToeBase, RightUpLeg, RightLeg, RightFoot, RightToeBase, LeftFingers, LeftTips, RightFingers, RightTips` (parents in `BODY.kit.parent`).

A piece of wear has the same 32-byte points, then 14 bytes a point that tie it to the body: two drawn points of the body (uint16 each), the share between them (uint8), whether the point keeps its own normal (uint8), how far it stands off the skin along the body's normal (int16, 1/20 mm) and a set step in x, y, z (3 x int16, 1/20 mm); then its corners; then the body points it hides.

## Using it

```js
import { createKit, freshLook } from './js/kit.js';
const kit = createKit(renderer);            // renderer: { device, skinned(points, corners, count, 32, canvas) } as in js/gfx.js
await kit.load();                           // fetches and unpacks the three files
const look = freshLook();                   // { s: sliders, x: hidden components, tone, eye, hair, ... }
look.s.weight = -0.4; look.s.jaw = 0.5; look.hair = 3;
kit.apply(look);                            // shapes, paints and dresses; only what changed is done again
draw(kit.body, kit.layers());               // the body, and one more mesh on the same bones: all that is worn
```

`SLIDERS` in `js/kit.js` lists every slider: its key, its label, its tab, and what it moves (shapes, or the measures of bones). `kit.any(look)` draws a random person. `kit.fit(point, joint)` carries a point made for another body's measure over to this one.

To use it with another renderer, give `createKit` an object with `device` (a GPUDevice) and a `skinned` function that returns `{ buf, ib, repaint(canvas) }`; or read the files yourself: the formats above are all there is.

## Making it again

`tools/kit` holds the tools (Python, numpy, OpenCV; run each with `python3 -I`; on this page they are served with `.txt` after their names): `mhr.py` reads Meta's arrays, `shape.py` turns the body into the T-pose and the 26 joints and `eyes.py` opens the eyes. Then, in this order: `sheet.py` chooses the neutral shape and draws the grey picture of the head to paint over (given a name and some shape numbers, it draws another head, for another face: `sheet.py soft m21=-2.0 ...`, then `bake.py picture size soft` and `skin.py soft`); `build1.py` lays out the body's points; `shapes.py` writes the slider shapes; `bake.py` carries the painted picture onto the paint sheet; `skin.py` completes the paint; `wear.py` cuts hair, hat, clothes and sandals; `build.py` writes `cast/kit.js` and `cast/kitwear.js`. Run again, they give the same three files but for the time stamps inside the gzip. They expect Meta's `rig.npz` and `lod*.npz` (from the MHR releases page) in a folder named in `mhr.py`, and they name the folders they were written in: change those to yours. `raster.py` is the small z-buffer they draw and bake with, `pack.py` writes the game's form, `eyepaint.py` and `look2.py` draw pictures to judge by.

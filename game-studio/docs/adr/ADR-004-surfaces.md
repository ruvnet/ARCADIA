# ADR-004: how surfaces are drawn, and how deep they look

27 December 2026. Accepted for the material library (`docs/MATERIALS.md`).

## The question

A wall in Arcadia is a box with six flat faces. Its bricks are three pictures. What makes it look like bricks and not like a photograph of
bricks is that the mortar lies a centimetre back: near bricks hide the joints behind them, all of it shifts as one walks past, and the
joints lie in shade. The user asked for that by name: parallax occlusion mapping, for bricks, rock, wood and the rest.

It has to work for whatever a surface may be put on: flat faces laid in the shape's own metres, level ground, round and free forms laid
from three sides, and surfaces that are broken up into turned tiles so that no repeat shows. It has to cost nothing where it cannot be
seen. And the user's own phone, which draws through WebGL 2, has to stay light.

## What was weighed

| Way | What it does | Why it was or was not taken |
|---|---|---|
| Leaning normals alone | Light falls as if there were relief; nothing shifts and nothing is hidden | It is the base under everything here, and all there is far away |
| One shift by one look at the height: [Kaneko and others 2001](https://en.wikipedia.org/wiki/Parallax_mapping), limited by [Welsh 2004](https://page.mi.fu-berlin.de/block/htw-lehre/wise2012_2013/bel_und_rend/skripte/welsh2004.pdf) | The picture slides by the height, by the relief at most. Nothing is hidden, and steep steps smear | **Taken for phones**: it is one more look at a picture |
| Even steps down: [steep parallax, McGuire and McGuire 2005](https://page.mi.fu-berlin.de/block/htw-lehre/wise2015_2016/bel_und_rend/skripte/mcguire2005.pdf) | Follows the line of sight down through the height; the first step that is under the surface is the answer | Right to a step and no better: bricks come out in layers |
| Even steps, then halving: [relief mapping, Policarpo, Oliveira and Comba 2005](https://www.cs.purdue.edu/cgvlab/courses/434/434_Spring_2013/lectures/References/DepthImagesForRenderingSurfaceDetail.pdf) | The steps find the first crossing, halving finds it exactly. Halving alone may find a later one | **Taken in part**: the last step is halved two or three times |
| Even steps, then a straight line between the last two: [parallax occlusion mapping, Tatarchuk 2006](https://faculty.digipen.edu/~gherron/references/References/SurfaceDetail/Tatarchuk-POM-SI3D06.pdf) ([course notes](https://advances.realtimerendering.com/s2006/Chapter5-Parallax_Occlusion_Mapping_for_detailed_surface_rendering.pdf)) | More steps the flatter one looks; soft shade from the height between a point and the light; fades to leaning normals with distance | **The body of what was taken** |
| Marching the last step again: [contact refinement, Riccardi](https://andreariccardi.artstation.com/projects/rRB2ym) | One step back, then the same number of steps over that one step | As good as halving on our heights, for twice the looks |
| Cones: [relaxed cone stepping, Policarpo and Oliveira, GPU Gems 3](https://developer.nvidia.com/gpugems/gpugems3/part-iii-rendering/chapter-18-relaxed-cone-stepping-relief-mapping) | Each point knows how wide a cone above it is empty, so few and long steps do | The cones are worked out beforehand, over every pair of points: [minutes for a picture of 256 pixels, hours for 1024](https://pure.mpg.de/pubman/item/item_1325622_5/component/file_3590464/i3d08.pdf). A person's own photograph has a second. Smaller copies of the picture need cones of their own |
| Pyramids of the highest point: [Oh, Ki and Lee 2006](https://faculty.digipen.edu/~gherron/references/References/SurfaceDetail/Pyramidal-Displacement-Mapping.pdf), [Tevs, Ihrke and Seidel 2008](https://pure.mpg.de/pubman/item/item_1325622_5/component/file_3590464/i3d08.pdf), [quadtree displacement, Drobot 2010](https://gameenginegems.com/gemsdb/article.php?id=1065) | Skips empty space level by level and never misses a crossing | Tevs measured plain steps with halving ahead of it on pictures of 256, level at 512, and behind from 1024 on. Ours are 1024 and mostly read at half that or less. It would also be a fourth picture to every surface |
| Really moving the surface | Everything is right, outlines too | WebGPU has no stage that splits triangles. A wall of 2.35 by 1.27 metres in steps of 2.2 mm is 1.2 million triangles. Kept as the measure to judge by (below) |

[Szirmay-Kalos and Umenhoffer's survey](https://page.mi.fu-berlin.de/block/htw-lehre/wise2012_2013/bel_und_rend/skripte/szirmay2006.pdf) says what each of these can miss, and was the guide through them.
three.js 0.187 brings the first of them only, `parallaxUV`: one shift, for a face with ordinary texture coordinates. It does bring what the
rest is made of: loops, looks at a given fineness (`.level`), the depth a pixel is written with, and a hook for where on a surface a shadow is asked for.

## What was chosen

One function, `sink` in `engine/render/parallax.js`, for every way a surface can be laid. Its twin in plain numbers,
`engine/material/parallax.js`, has the same steps under the same names and holds the constants for both, so what is proved of one is true
of the other.

1. **Relief is a length.** Every surface says how deep it truly is, in centimetres, from its lowest to its highest: mortar 1.1, cobbles 3,
   mossy rock 6, clay tiles 5.5, boards 0.4. The leaning normals and the shade in hollows are worked out from the same number, so
   they agree with what is seen. A material may set its own (`relief`, 0 to 12). It also says which height lies level with the thing's own
   face (three quarters of the surface lie no higher): bricks stay in the wall's plane, and a crate stands on the crowns of cobbles.
2. **As many steps as there are pixels to fill.** Tatarchuk's count goes by the angle alone. Here it is how many pixels the line of sight
   runs along the surface on its way down, which holds the angle, the depth, the distance and the size of the window at once. A pixel's size on
   the surface comes from how the place on it changes from one pixel to the next, so nothing of the camera is needed. A brick wall two metres
   off, seen at up to 60 degrees, takes 6 steps on high, not 28.
3. **Then halve twice and draw a straight line.** On a brick profile that can be solved exactly (joints 10 mm wide and deep), seen
   from a metre at 20, 45 and 75 degrees:

   | | steps (20, 45, 75 degrees) | furthest off, mm | off on average, mm |
   |---|---|---|---|
   | medium | 4, 5, 12 | 0.02, 0.13, 0.41 | under 0.003 |
   | high | 6, 6, 23 | 0.01, 0.11, 0.19 | under 0.001 |
   | ultra | 8, 9, 34 | 0.01, 0.03, 0.04 | under 0.001 |

   (`tests/materials.test.mjs`. At 75 degrees, for the same number of looks, drawing the straight line again and again ended twice as far off: the side of a
   brick is nearly upright. On six heights of the library, two metres off at 30, 60 and 78 degrees, nineteen lines of sight in twenty end within a tenth of a
   pixel of where 1,500 steps end, on high. The deepest and narrowest came later. Pine bark
   (3.2 cm) from a metre off: at 60 degrees the same holds on high, and on medium one line in twenty is nearly three pixels off; at 78 degrees one in twenty is
   fifteen pixels off on high and twenty on medium. River pebbles and, on medium, cobbles are about three pixels off at 78. Seen that flat, a narrow crack can be
   stepped over.)
4. **Read plainly.** Inside the loop the height is read at one fineness, chosen once from the surface as it was before anything was
   shifted, and half as fine as the picture at most (looked at side by side on moss, finer showed nothing more). Slopes of what is shifted jump at every edge, and would draw a seam there. Colour, lean and gloss are then read once, with the undisturbed slopes.
5. **It lies in its own shade.** From where the line of sight ends, 8 looks (high) or 16 (ultra) go towards the sun; what stands above that line darkens
   the point, more the nearer it is, which gives a soft edge (Tatarchuk's idea). What light comes from the sky was already weakened in hollows by a picture made from the
   same height. A shadow thrown by something else is asked for at the point that is seen and not on the face, so it bends over bricks and into gaps.
6. **Broken-up tiling** is followed in one tile, the one that counts most at that point, and its relief is let down to the picture's mean height where
   another takes over, so that both agree on where they meet. The other tiles are read as if they lay at that height: a picture read through another's
   relief is bent out of shape. Followed in the blend, every step would cost three looks.
7. **Round and free forms** are followed on the one of the three sides they face most; where that ends is then looked at from all three. The step goes along
   the face, and only then is it read in the picture's axes, which are not square to a slope: with the side it was laid from taken for the way it faces, a roof
   seen from above smears down its slope (a test holds this).
8. **Water** stands level in the hollows, and it is its surface that is met; snow fills them.
9. **It goes away.** Where all of the relief covers less than a pixel nothing is read, from there to 2.6 pixels it grows. For brick on a screen
   1080 high, with a field of view of 60 degrees, that is from about ten metres to four; for mossy rock from fifty-six to twenty-two. No relief is deeper than a third of the thing it is on (less where it is round).

The looks at a picture that this adds for one pixel, at most: low 1, medium 15, high 31 and 8, ultra 52 and 16. No picture was added: the height
lies in the third channel of the leaning normals. A surface still uses three texture units; with shadow, sky and the
rest low uses six of the sixteen WebGL 2 allows.

## Depth, and edges

The big engines offer two more things. Unity's and Unreal's parallax can write the depth a pixel really has ([Unity](https://docs.unity3d.com/Packages/com.unity.shadergraph@13.0/manual/Parallax-Occlusion-Mapping-Node.html), [Unreal, and what goes wrong with shadows](https://forums.unrealengine.com/t/pdo-pom/52782)),
and CryEngine and Unreal can cut the outline ([CryEngine](https://cryengine.com/docs/static/engines/cryengine-3/categories/1114113/pages/1048726), [Epic](https://docs.unrealengine.com/udk/Three/DevelopmentKitGemsParallaxOccludedMapping.html)).

Both were built and looked at, on ultra only, for things that stand on their own feet:

- **The depth is written** in the lit picture and in the pass that measures it, so the line of sight is followed twice. What stands in a surface is
  hidden by it, and the screen's own occlusion sees joints and hollows. It is left out for ground, and for slabs that lie on it: whatever is a
  finger's breadth below shows through the gaps, and stones stand up through painted lines. Writing depth makes the card give up its early test
  against what is nearer; [Chrome has a remedy on the way](https://developer.chrome.com/blog/new-in-webgpu-155-156), which is switched off for the present.
- **Edges are cut** only on what can be carried about: a crate, a boulder. Where the line of sight leaves a face past its far edge there is nothing, and
  the straight outline of a block of rock turns rugged. A wall is left whole, because walls are built of pieces, and at every join one would look
  through the notch at the end of the next piece. The shadow a thing throws is still that of the plain box.

`E.surfaces.carve = false` leaves both out.

## Measured against the real thing

The same wall was drawn three ways from the same eye, 1.6 m off: flat with its shading only, with its relief followed, and as a fine grid truly moved by the
same height (up to 1.2 million triangles), which throws real shadows into its own joints from a low sun. How far each is from the moved wall, as the mean
difference in steps of 255 and as the correlation of brightness (1 is the same picture):

| | flat | medium | high | ultra |
|---|---|---|---|---|
| brick, 30 degrees | 6.5, 0.85 | 0.6, 0.998 | 0.6, 0.998 | 0.5, 0.998 |
| brick, 70 degrees | 12.7, 0.72 | 2.3, 0.979 | 1.7, 0.988 | 1.7, 0.987 |
| cobbles, 30 degrees | 19.7, 0.77 | 1.2, 0.998 | 1.0, 0.999 | |
| cobbles, 70 degrees | 37.0, 0.59 | 3.2, 0.991 | 2.5, 0.995 | |
| clay tiles, 30 degrees | 21.3, 0.78 | 1.2, 0.998 | 1.1, 0.998 | |
| clay tiles, 70 degrees | 42.7, 0.50 | 2.9, 0.989 | 2.2, 0.995 | |

Each of these is one frame, without the smoothing over time that high and ultra add in play. With it, after ninety frames on high, the tiles at 70 degrees were
36.3 off flat (0.49), 2.5 off on high's steps (0.988) and 2.3 off on ultra's (0.989).

What it costs, on an NVIDIA L40S at 1920 by 1080: a whole frame by the card's own clock, in milliseconds, with the view filled by the surface
(`mat_time.mjs`, a script beside the browser suites on the machine this was written on; it is not in the repository):

| | medium: flat, relief | high: flat, relief | ultra: flat, relief, depth written too |
|---|---|---|---|
| brick wall, about 1.5 m off | 0.73, 0.74 | 0.85, 0.88 | 1.32, 1.32, 1.35 |
| cobbled ground | 0.74, 0.75 | 0.83, 0.89 | 1.30, 1.32, 1.32 |
| wall of rock, about 1.5 m off | 0.73, 1.01 (*) | 0.86, 0.93 | 1.27, 1.33, 1.42 |
| six boulders | 0.82, 0.84 | 0.95, 1.01 | 1.48, 1.45, 1.60 |
| a courtyard of six surfaces | 0.75, 0.78 | 0.89, 0.92 | 1.18, 1.21, 1.25 |
| brick wall, 29 m off | 0.66, 0.67 | 0.76, 0.77 | 0.94, 0.92, 0.94 |

The card was doing other work at the same time (up to eight jobs shared it), so the differences say more than the figures themselves.
(*) Something else held the card up during that reading: passes that have nothing to do with surfaces took up to a fifth longer as well. The same view on high, by its lit pass alone: 0.20 and 0.27.
Differences of 0.03 and less are within what one view varies by from one reading to the next. On low, through WebGL 2, only whole frames could be timed (1.3 to 2.0 ms), and the
one look more is lost in them. No phone, no laptop's own graphics and no card of another maker was measured.

Four things the pictures on a real card showed, and no software renderer had:

- A driver may reorder `x - floor(x) + place`, and then a random number of up to 43,758 costs the place on the picture its last bits: broken-up surfaces fell
  into blocks four texels high.
- Nor need two cells of a net agree on the corner they share: one asks for the number of `cell + 1`, the next for that of its own `cell`, and with
  `fract(sin(p . k) * 43758)` a last bit's difference is a different number. In the patches of light and dark that gave a step of 9 in 255 along one line
  on a wall of pale paper; the corner it began at lay where the net has one, to the pixel. Chance is now worked out in whole numbers, which come out alike in whatever
  order they are taken, so that neither can happen (a test holds the shaders to it). This was written when the card had just gone, and has not been seen on one.
  `vnoise` and `hash21` in `engine/render/materials.js` are made the old way and were left so, because every world drawn before this must look as it did.
- The steps fall at the same depths in every pixel, and cut steep edges into stairs. Where the picture is smoothed over time each pixel now begins a part of a step
  sooner than its neighbour, by another part each frame, and the stairs are gone.
- Down a steep side the picture is drawn out, and its grain into streaks: the flanks of cobbles looked combed. The march knows how many times longer it is
  there than on the face, and it is read softer by that.

## What follows from it

- Heights must be good now, not only pretty. `tools/pbr/look.py --slant` shows a surface at a slant with and without its relief.
  Thatch stays at 1.1 cm: the picture is of straw combed flat, and at 4 cm it was scales and no longer straw.
- A height is a height: it has no overhangs, and the sides of deep joints are the picture stretched. Cobbles show it if one looks for it.
- The outline of a wall, and the shadow anything throws, stay straight.
- `E.three.U.relief`, 0 to 1, takes all of it away and gives it back: for a switch (`?off=parallax`), and for comparing. On low and medium that is done at the
  next frame; on high and ultra the picture is smoothed over time and takes about sixty frames, after which it is what it was (0.25 of 255, as much as it varies untouched).

# ADR-012: Drawing only what is seen

Status: accepted, 27 December 2026. Code: `engine/render/see.js` and the files it names. What it means for somebody who builds a world is in [SEEING.md](../SEEING.md).

## Why

On a strong graphics card Arcadia was slow, and not because of the card. In the Quayside circuit the card was busy for 0.9 ms of a frame and the page for 6. Every separate thing is handed to the card again in every pass: once to measure the picture, once to draw it, once for each map of shadows. In the yard and the depot three hand-overs in five were shadows, most of them of things that had not moved, and much of the rest was out of sight.

The user asked for view culling, hidden-object culling and distance culling by name, on phones as well as on desktops, and for the picture to stay what it is.

## What others do

- **By the view.** A box is outside a camera if it is wholly behind one of its six planes; the cheap tests for that are in [Assarsson and Möller, 2000](https://dblp.org/rec/journals/jgtools/AssarssonM00.html). Engines cut what is merged into clusters so that the test bites: [Haar and Aaltonen, 2015](https://advances.realtimerendering.com/s2015/aaltonenhaar_siggraph2015_combined_final_footer_220dpi.pdf) do it on the card, for meshes cut into short strips.
- **Behind something.** Three families. (1) Ask the card whether a thing's box left any pixel, and use the answer a frame or more later: hardware queries, as in [Unreal](https://dev.epicgames.com/documentation/en-us/unreal-engine/visibility-and-occlusion-culling-in-unreal-engine). (2) A pyramid of depths, after [Greene, Kass and Miller, 1993](https://www.cs.princeton.edu/courses/archive/spring01/cs598b/papers/greene93.pdf), tested on the card, which then draws by its own list (Haar and Aaltonen; [Unity's GPU culling](https://docs.unity3d.com/Packages/com.unity.render-pipelines.high-definition@17.0/manual/gpu-culling.html)). (3) A small depth picture drawn by the processor in the same frame: [Hasselgren, Andersson and Akenine-Möller, 2016](https://diglib.eg.org/handle/10.2312/hpg20161189). And, for places that never change, a list made beforehand of what can be seen from where: [Teller and Séquin, 1991](https://www.cs.princeton.edu/courses/archive/spr01/cs598b/papers/teller91.pdf).
- **What to hide behind.** Simple shapes that lie inside the real ones, made by a machine: by voxels and boxes (Darnell, 2011) or by flat cuts ([Silvennoinen and others, 2014](https://users.aalto.fi/~laines9/publications/silvennoinen2014cgf_paper.pdf)).
- **Shadows.** Draw only casters whose shadow falls on something in the picture ([Bittner and others, 2011](https://www.cg.tuwien.ac.at/research/publications/2011/bittner-2011-scc/): 1.5 to 2 times faster in a real game, up to 10 in a city). Keep the map of what stands still: [Unreal](https://dev.epicgames.com/documentation/en-us/unreal-engine/movable-light-mobility-in-unreal-engine) reports 14 ms falling to about 1 in a scene with three lamps, and [Unity](https://docs.unity3d.com/Packages/com.unity.render-pipelines.high-definition@16.0/manual/shadow-update-mode.html) lets a light's map be drawn on demand. Lay the map on its own grid of pixels, so that it can be kept and does not shimmer ([Microsoft's notes](https://learn.microsoft.com/en-us/windows/win32/dxtecharts/common-techniques-to-improve-shadow-depth-maps)).

## What three.js 0.187 offers

- Culling of whole objects by their sphere, asked again in every pass. Merged geometry is all or nothing.
- `object.occlusionTest`: the card's queries. The answer comes a frame or more later and only for things that were drawn, so something that comes round a corner is missing at first, and a thing that is hidden must still be handed over to be asked about. Handing over is the very cost we have.
- Compute shaders and indirect draws, on WebGPU only. They save the card's work on triangles; the page still walks, sorts and binds every object. WebGL 2, which is what iPhones get here, has neither.
- `BundleGroup`: recorded draws. All our materials are node materials that three refreshes for every draw, bundle or not. **Tried on the card**, with everything that stands still in one bundle: the circuit's frame went from 8.9 to 13.4 ms of page time and the depot's from 9.2 to 10.8, and the picture was wrong (up to 199 of 255 off). Safari 27.2 loses the device with render bundles besides. Not used.
- `renderer.drawingPipeline`: whoever sets it may hand three the list for a pass. This is what we hook into.

## What was decided

**One walk, one list.** Once a frame, after everything has been put where it will be drawn, the scene is walked and each thing gets a number, a box, a sphere, and whether it moves and throws a shadow. Every pass takes its list from that. With all four switches off, three does what it always did.

**View culling** (`culling`) asks boxes, not only spheres. Large merged meshes (belts of trees, shaped ground, a baked place) are cut into pieces of 6 m or more; their triangles are put in order piece by piece, and a packed list of those wanted is sent to the card, so that one draw stays one draw. Grass is packed the same way, by squares of 12 m. The list is made with a margin round the view and kept while it holds all that is needed, because sending it anew in every frame of a turn cost more page time than it saved.

**Hidden-object culling** (`occlusion`) is the third family: a depth picture of 192 by 108, drawn by the processor in the same frame, in WebAssembly (Rust, SIMD) or in plain JavaScript that gives the same bits. It errs one way only: solids are drawn a little smaller than they are, questions asked a little larger. So nothing pops and nothing depends on the card. The solids are found, not made by hand: boxes the kit knows to be boxes; the shut-in insides and unbroken sides of anything else that is large and stands still (`solid.js`, `curtain.js`), each proved by rays before it is used, found once for each kind of thing in the time left over between frames; pillars under the ridges of shaped ground (`hills.js`).

**Distance culling** (`distance`): what covers less than 6 pixels (low), 4 (medium), 2.5 (high) or 1.5 (ultra) is not drawn. It shrinks to nothing about its foot over the last third of the way. Dithering it out would have put a discard into every shader in the world. Far grass is thinned. A world may set `look.reach`. People, whatever has a behaviour and whatever a game calls by name are always drawn.

**Thrifty shadows** (`thrift`): each of the sun's maps is kept as a map of what stands still, laid on a fixed grid of its own pixels and a sixteenth wider than needed. It is drawn afresh when something in it changed, the sun moved, or the camera comes near its edge. What moves is drawn over a copy, and only when it has moved by half a pixel of the map. A caster behind the camera stays if its shadow falls into the picture. A lantern's six sides are drawn one by one, when something in their reach has moved there. Somebody made of many triangles throws a shadow from only as many as the map can show (`coarse.js`, after Rossignac and Borrel, 1993).

## What it costs and what it brings

NVIDIA L40S, WebGPU, High, 1920 by 1080, each world in play, camera standing, mean of four sides. Before is the tree this work started from; after is all four on (measured 22:52 on 27 December):

| World | Page, ms | Card, ms | Hand-overs | Thousand triangles |
| --- | --- | --- | --- | --- |
| Quayside circuit | 6.2 to 3.8 | 0.86 to 0.76 | 687 to 198 | 2,244 to 456 |
| Depot | 6.1 to 3.1 | 1.36 to 0.80 | 583 to 144 | 3,338 to 701 |
| Yard | 5.0 to 2.3 | 1.36 to 0.76 | 373 to 101 | 2,418 to 558 |
| Kawabe hamlet | 3.9 to 3.9 | 1.33 to 0.98 | 223 to 88 | 1,945 to 783 |
| Alley | 6.3 to 4.8 | 1.91 to 1.47 | 172 to 137 | 2,012 to 1,063 |
| Overlook | 2.8 to 3.3 | 1.58 to 1.10 | 109 to 79 | 2,815 to 1,012 |

In the hamlet and the overlook the page gained nothing in that run. The timer said why: 1.2 ms of every frame went into looking for solids, inside the frame. That is now done between frames. Swaying trees are cut again since then, and lists are kept while the camera turns; counted on paper with the code as it stands, the hamlet hands over 362 thousand triangles and the alley 998. The times have not been measured again.

On a phone (Low, 585 by 1266), counted on paper: circuit 648 to 112 thousand triangles, depot 1,015 to 172, yard 689 to 129, hamlet 461 to 86, alley 903 to 224, overlook 669 to 192; hand-overs 178 to 66, 220 to 58, 146 to 44, 64 to 37, 83 to 63, 70 to 60.

The part itself takes about 0.3 ms of the page's time in a frame (0.1 to 0.7 of processor time, by the number of things and joints). Kept maps take memory: a second map for each of the sun's maps in which something moves, 36 MB at Medium and above (2176 squared, depth and colour), 9 MB on Low (1088 squared).

**Hidden-object culling brings little in these worlds**, and says so: it rests for three quarters of a second whenever a second of asking has saved less than about 2,500 triangles a frame. Players look down from behind somebody, and a hamlet's houses stand open at the front. It earns its place in worlds built like a town or a maze, or with hills.

**A list made beforehand for the baked alley** was weighed and left out. From the lane's own views about 290 of 2,000 thousand triangles have no pixel. The view test already takes out more than that, and a list would have to be made again, by a tool, for every change to the place.

## Is it the same picture?

Off against on, pixel by pixel, in Chrome on the card, six worlds from four sides, 1280 by 720. Where the picture itself is repeatable (difference of off against off: 0), view culling and hidden-object culling differ by 0.000 on average and at most 1 of 255 on WebGPU. Elsewhere they stay below the picture's own noise. Distance culling differs by at most 0.46 of 255 on average (the overlook, far grass), usually by less than 0.05. On Low it was 1.4 there; grass is thinned less on Low since, and that has not been measured again. Thrifty shadows differ at the edges of moving shadows, by less than half a pixel of the map: 0.03 to 0.4 of 255 on average, the noise included.

`tests/see.test.mjs` casts exact rays: 500 random scenes, 118,000 rays at 40 houses with holes, 72 hillsides. Nothing in sight was hidden.

## Left out

- A depth pyramid on the card with indirect draws: worth another look when the page no longer binds object by object (ADR-013 goes that way).
- Skipping three's refresh of objects that have settled. It would save more page time than anything left here, and it means changing three itself.
- Culling lights: at most six are ever on.

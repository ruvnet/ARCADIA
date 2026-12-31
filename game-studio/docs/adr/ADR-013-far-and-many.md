# ADR-013: Far and many

Status: built, December 2026. Switches: `instances`, `lod`, `streaming`. Code: `engine/render/crowd.js`, `lod.js`, `simpler.js`, `grove.js`,
`leaves.js`, `quilt.js`, `lawn.js` (tufts; blades: `engine/grass/roam.js`), `engine/tiles.js`, `stream.js`, `country.js`, `sources.js`, `engine/figure/afar.js`, `tools/lod/`.

## Context

On a strong graphics card the page's own work was the lag. The Quayside circuit handed over some 420 things as up to 890 draws a frame: 6 to 8 ms of
page time against 0.9 ms on the card (NVIDIA L40S, 1920 by 1080, High). The same crate stood there dozens of times and was
handed over dozens of times, in every pass and for every map of shadows. What stood far off was drawn with as many triangles as what stood near: a bicycle
of 38,000 for a dozen pixels. And a world was all there or not at all, so none was larger than a few hundred metres.

Three questions, then: how to hand over many things in one go, how to draw less of what is far, and how to have a world that is
larger than what fits in memory at once. A phone (WebGL 2, no compute) has to get as much of it as a computer.

## What was looked at

- **three.js 0.187.** `InstancedMesh` draws one geometry many times in one draw, on WebGPU and WebGL 2 alike. `BatchedMesh` draws many geometries of
  one material ([docs](https://threejs.org/docs/pages/BatchedMesh.html), [a discussion of when to use which](https://discourse.threejs.org/t/how-to-choose-between-instancedmesh-and-batchedmesh/81221)).
  Read in its source: on WebGL 2 a batch is one call where the browser has [WEBGL_multi_draw](https://registry.khronos.org/webgl/extensions/WEBGL_multi_draw). On WebGPU it is one draw for every
  thing in it, for the web has no multi-draw yet except as [an experiment in Chrome](https://developer.chrome.com/blog/new-in-webgpu-131), and each batch compiles
  a shader of its own. All instanced meshes of one material share one.
- **Big engines.** Unreal's Nanite keeps a tree of clusters of triangles and chooses among them on the card, by an error of less than a pixel
  ([Karis, 2021](https://advances.realtimerendering.com/s2021/Karis_Nanite_SIGGRAPH_Advances_2021_final.pdf)). It needs compute and 64-bit atomics, which the web has not. Its rule is what we took: the error on the screen decides, not the distance.
  [World Partition](https://dev.epicgames.com/documentation/en-us/unreal-engine/world-partition-in-unreal-engine) cuts a world into cells that are loaded by distance from the player, with merged stand-ins for what is not.
- **Simplifying.** [meshoptimizer](https://github.com/zeux/meshoptimizer) (Kapoulkine, MIT) folds edges and keeps the corners where they were, so that a simpler
  version is only another list of triangles. Lindstrom and Turk judge a version by pictures of it, not by distances
  ([Image-Driven Simplification, 2000](https://faculty.cc.gatech.edu/~turk/my_papers/image_simp_tog2000.pdf)).
- **Leaves.** No edge joins them, so none can be folded. Cook and others leave out a share and make the rest larger
  ([Stochastic Simplification of Aggregate Detail, 2007](https://graphics.pixar.com/library/StochasticSimplification/paper.pdf)). Far trees have been cards since
  [Maciel and Shirley, 1995](https://www.cs.princeton.edu/courses/archive/spr01/cs598b/papers/maciel95.pdf); how their pictures keep their thickness at a distance is
  [Castaño's](https://www.ludicon.com/castano/blog/articles/computing-alpha-mipmaps/).
- **Ground.** Ulrich's chunked levels (2002), Losasso and Hoppe's [clipmaps](https://www.hhoppe.com/geomclipmap.docx), and Strugar's
  [CDLOD](https://github.com/fstrugar/CDLOD) (2010), where the corners slide from one level to the next.

## What was chosen

**Many of the same.** A thing of the world stays what it is for physics, picking, scripts and saving; only its picture moves into the crowd, where it is
drawn in one of two ways. *Lists:* what is made from one model is one `InstancedMesh` a level and a pass, with only those in it that this pass can see. *Pages:* what stands still and
is coloured by its corners (the kit's pieces, painted lines, and parts of models that wear no picture) is laid together in the world's own space; what
begins to move is lifted out, and laid back when it rests. The shadows of everything that stands still are pages too, for a shadow map asks only
where a surface is. Whatever is different for the moment (selected, dimmed, with wheels that turn) gets a list of its own.
`BatchedMesh` was not taken: on WebGPU it saves no draws. Everything in the crowd is an `InstancedMesh`, pages as well, so each surface is compiled once.

**Simpler from afar.** The shelf's models have three simpler versions, made beforehand over the same corners (packs 16.6 to 21.2 MB of text, all
55 models), and one for shadows. What is made in the page (sculptures, houses) gets them from a worker with the same simplifier. Each has an
error in metres: the width of a pixel from which on it cannot be told from the model. It is measured, not estimated: both are drawn small from six sides, and
compared as a whole and in their worst corner. The first attempt took the simplifier's estimate, and passed on the numbers with a chair that had lost
two legs. The simplest version whose error is under a pixel is drawn (2 pixels on Low, 1.4, 1, and 0.7 on Ultra), and it takes
18 hundredths more than that to change. A change is dithered in time: for a quarter of a second now the one is drawn, now the other. So no surface needs a
second shader with holes in it. People change by the same rule, throw their shadow with a simpler surface, and beyond 15, 30 and 60 m are posed 30, 15 and 8 times a second.

**Trees.** Near ones are lists; their crowns grow thinner, with larger leaves. Beyond 56 m on High (36 on Low) a tree is a card with a picture drawn in the page from
eight sides, and beside its colours the way its leaves face, so it is lit where it stands. All cards are one draw, however many.

**Big worlds.** The world is cut into squares of 64 m. With a reach (`world.reach`, 0 by default) plain scenery beyond it is put away and fetched back; what has a behaviour, or is named by one, always stays.
A country made by rules (`world.source`) is asked, square by square, what stands there. Squares are made 40 m before they are needed, nearest and ahead first, in slices of 3 ms, and let
go a whole square beyond reach. Its ground is tiles of 16 by 16 cells from 32 to 512 m wide; every corner knows the next coarser surface and slides to it, so
there are no cracks (measured: 2 thousandths of a millimetre, the grain of the numbers). All of the ground is one draw.

## What it costs

| | before | after |
|---|---|---|
| circuit, High, draws a frame | 409 to 892 | 70 to 117 |
| depot | 363 to 723 | 82 to 167 |
| yard | 241 to 487 | 49 to 95 |
| circuit, page time (L40S) | 4.1 to 8.3 ms | 2.2 to 3.0 ms |
| depot, triangles | 2.4 to 4.0 million | 1.6 to 1.7 million |
| the long road in the woods, High | 110 draws, 2.1 million triangles with tufts and simple trees | 164 draws, 1.9 million with blades and grown trees |
| the same on Low (WebGL 2) | 41 draws, 0.28 million | 77 draws, 0.50 million |

The first five lines are from the card (28 December 2026); the last two are counted without one (`tests/nocard.mjs`), so there is no time beside them.

Shader variants: one for plain parts, and in a country made by rules one each for tiles and cards. Texture memory: the sheet of tree pictures, 12 MB, 7 on Low.
No pass is added. On Low the same lists and pages are drawn in one pass and one map of shadows.

## Together with drawing only what is seen

Lists and pages, and what of all this is in view, hidden, too small or throws a shadow into view ([ADR-012](ADR-012-seeing.md)), were built apart. Joined, there is one place that decides, `render/see.js`:

- A thing that is drawn in a list is asked there as if it stood by itself, with its own box, in the same batch as everything else. The crowd then fills one list for each pass with whoever is wanted in it.
  A list for a map of shadows is filled when that map is drawn, by where the map lies and not by where the light's camera stands just then.
- A page is one thing. What lies still throws its shadow from a page of shadows, and those go into the maps that are kept. When something gets up or lies down, the crowd says where, and only the maps
  that hold the place are drawn afresh. What the wind stirs has pages of shadows to itself, or one bush would make every map new.
- What moves is drawn over the kept map when it has moved half a pixel of it, by its own reckoning. That a list holds others than a moment ago is no movement.
- What is wider than any view (a belt of trees, the floor of a race track) is in neither list nor page: cut into pieces it saves more.

`tests/joined.test.mjs` asks a judge (`tests/judge.mjs`), who knows nothing of all this and looks at the corners of every thing in every frame. On a path of 230 frames through each world, with things knocked over,
carried, taken away and hidden, and the camera turning at twelve degrees a frame, nobody who could be seen, or whose shadow fell into view, was missing from any pass. Fifteen mixtures of the seven switches draw the same picture.

## What was left out, and why

- **Pictures in arrays**, so that parts with different pictures could share a page. It would bring the depot from 167 draws to about 50. The largest step still open.
- **The far part of a world merged into one mesh** (hierarchical levels). The tiles and cards do it for ground and trees; houses at the horizon are not drawn at all.
- **A choice made on the card.** Compute could cull lists without the page, but not on a phone, and the page's share is 0.1 to 0.2 ms.
- **Levels for the belts of trees** in the older worlds: one mesh of up to 148,000 triangles, each tree in it unlike the others. They are drawn as they were.
- **The slab of a circuit** (92,000 triangles, one a square metre): one stands on it, so no simpler version of the whole will do.

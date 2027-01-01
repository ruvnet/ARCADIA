# The alley: how it is built, and where it stands against ADR-001

The alley is a baked set (`assets/sets/alley`) that any Arcadia world can stand in; the template "The alley" puts the wanderer in it.
`docs/ALLEY_PROMPT.md` is the brief, word for word; `docs/ADR-001.txt` is the decision record it implements.

## Building it

    tools/alley/build.sh [lightmap size = 2048] [samples = 96] [bounce samples = 192]

Needs: a Python with `bpy` (Blender as a module), numpy, xatlas, opencv, scipy; node with `@gltf-transform/*`, `meshoptimizer`,
`ktx2-encoder`. Paths come from `ARCADIA_PYTHON`, `ARCADIA_MODULES`, `ARCADIA_BUILD`.

| Step | File | What it does |
|---|---|---|
| Geometry | `alley.py`, `geo.py` | The lane, walls, roofs, steps, gate, props, cedars as plain arrays: 137,770 triangles, 22 materials, colliders, lamps, where grass and ivy grow, the fixed cameras. |
| Sky | `sky.py` | An overcast dawn panorama, generated (nothing downloaded). |
| Light | `bake.py` | Blender Cycles. Unwraps a second UV set (ground laid flat in its own strip, the rest packed by xatlas), bakes four layers, and the same light on a grid of probes for whoever walks through. |
| Textures | `textures.py` | Eleven tiling PBR sets (albedo, normal, ORM), generated. |
| Packing | `pack.mjs`, `ktx.mjs` | glTF-Transform with Meshopt; KTX2 (ETC1S for colour and ORM, UASTC for normals and lightmaps). |
| Packaging | `package.py` | Writes `set.json` and both forms of every file, and tells the manifest. |
| Hero | `hero.py`, `pack_hero.mjs`, `package_hero.py` | The stand-in wanderer, or an artist's `assets/hero.glb` if there is one (`docs/HERO.md`). |

A full bake takes about 20 minutes on two CPU cores. `bake.py --size 1024 --samples 8 --aux-samples 12` is a one-minute look.

### What is baked, and what stays live

Baked (per unit of its light, so each can be turned up or down in the page without baking again): sky and window light, direct and
bounced; the key light's bounce; the lanterns' bounce; the far lanterns' direct light. Live: the key light's direct light and shadow
(one 2048 map), up to six lantern point lights (the nearest two throw shadows), fog, and everything that moves.

### Two forms of every file

Binary (`.glb` with Meshopt, `.ktx2`, `.hdr`): the forms the ADR names, for a site of one's own. Text (the GLB as base64, JPEG):
for hosts that serve only web-page files, which is what a claude.ai artifact is. The page takes either (`?forms=binary`).

### How it arrives, and what a phone is given

A set is 39 files (16.4 MB in the text forms). The page does not wait for them: it opens, a plate in the middle of the view counts
them in (files and megabytes) and then says the place is being built. A request from which nothing has come for 40 seconds is
given up and made again, three times in all; a file that cannot be had is named, with a Try again button. When the page opens
on a kept world whose place this device has never managed to fetch, the place is held back and offered (Fetch it) rather than
fetched unasked: until alpha 12 the studio waited for it before showing anything, so a place that could not arrive, or was
more than a phone could hold, kept the studio from opening on every later visit.

On a phone (`E.LOW`) the eleven tiling texture sets are decoded at half size (512 px: a quarter of the memory, about 53 MB on
the graphics card in place of 212), two at a time, and each decoded copy is closed once the card has it. The baked light is
left whole.

If the graphics card lets go of the page all the same (a phone short of memory takes the WebGL context or the WebGPU device
away, and three.js then stops drawing without a word), the page says so: *The picture has stopped*, why, that the world is
kept, and a Reload button. A place that was up when it happened is held back at the next start instead of being fetched
unasked, so the studio cannot be caught in a loop of fetching it and falling over.

The World menu ends with **This page**: which release this is, WebGPU or WebGL 2, the quality, the graphics card's name, the
screen, what the page holds on the card (pictures, megabytes, meshes), the world and where its place stands, and the last
things that went wrong, with a button that copies it. When someone says a place will not load, that is what to ask for.

`tests/browser/alley_test.mjs` walks all of it: a slow arrival, an early Play, a lost request, a missing file, a visit cut
short, and the graphics card letting go (on WebGL 2 the context is really lost, through the browser's own extension for
testing that). None of it has been tried on a real phone.

## Looking at it

    studio.html?world=alley&shot=1            the fixed camera, time frozen, randomness seeded
    ...&view=clay | wireframe | normals | ao | overdraw      (keys 1 to 6 while playing)
    ...&perf                                   frame ms, draws, triangles, textures (key 0)
    ...&q=low | medium | high                  the tier (WebGL 2 always runs low)

## Against ADR-001

| ADR says | Status |
|---|---|
| three pinned to 0.187, WebGPURenderer, WebGL 2 fallback on the Low preset | Done. The engine moved from 0.188 to 0.187; the fallback forces Low. |
| TSL only | Done: no GLSL or WGSL strings anywhere in the engine. |
| Static light: lightmaps baked in Blender on a second UV set | Done (2048 x 2560, two pictures). Density is 18 texels a metre; it was 28 before the detail pass, and small far things should be given less room to win it back. |
| Dynamic light: one shadowed directional, at most six lantern point lights | Done. |
| Fog: exponential height fog, soft cards near lanterns, raymarched volumetrics optional on High | Height fog with drifting noise: done. Cards: one additive, depth-faded disc a lantern, in one draw. Raymarched volumetrics: done on High as light shafts, marched through the key light's shadow map (18 steps, half resolution, blurred; `look.shafts`). What they cost on a real graphics card is not measured. |
| Instanced grass animated on the GPU | Done: 65 thousand blades in the fixed view, three levels of detail, wind, bent by the player. |
| glTF with Meshopt geometry and KTX2 textures | Done. Both forms are checked in the browser: the binary forms with `?forms=binary` (one shared KTX2 loader), the text forms in every test run and in the claude.ai artifact. |
| Hero: a rigged GLB made or cleaned up by an artist | NOT met. A stand-in built in Blender by script walks in its place. The loader, clips, cloak and foot IK are those a real hero will use. |
| HUD: DOM and SVG overlay | Done: the Hairline look. |
| Asset path 1: props from TRELLIS.2 or CC0 | Not followed. No GPU here for TRELLIS.2 (and its licence terms make it a poor choice: see the research report); every prop is modelled in `alley.py`. |
| Asset path 2 to 5: Blender, bake, glTF-Transform, fixed-camera comparison | Done, with unwrap by xatlas inside the Blender script and levels of detail only for grass. |
| Frame order 1 to 7 | Done as written: pre-pass, GTAO at half resolution, lit scene with AO on indirect light and fog, TRAA, depth of field, bloom, AgX and grade. |
| Budget: under 300 draws, 2M triangles | 242 draws and 1.50M triangles at High from the fixed camera, hero and light shafts included. |
| Budget: under 60 MB download | 22.3 MB binary, 17.1 MB text, hero 0.3 MB. |
| Budget: under 512 MB of textures | Met as the renderer counts it at High, 1280 x 720: 156 MB with the KTX2 forms; with the JPEG text forms 357 MB, and 384 MB once the light shafts' targets are added. The overlay (key 0) shows the figure on any machine. |
| Budget: 16.6 ms a frame | Cannot be measured here: this machine has no GPU. The overlay shows it on a real one. |
| [ ] Run the starter on a WebGPU desktop and record frame time | Needs a real machine. |
| [ ] Bake one wall section and compare it with dynamic lighting | See `shots/alley`. |
| [ ] Load a rigged hero and check it against the reference | Done with the stand-in; to be done again with the real one. |
| Open: is mobile a launch target? | Unanswered. Desktop is the budget target; phones get Low. |

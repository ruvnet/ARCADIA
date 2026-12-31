# ADR-006: Buildings, streets and dressing by rules

Status: built. Code: `engine/build/`, `studio/builder.js`, `tools/mcp/build.mjs`. How to use it: `docs/BUILDINGS.md`.

## Context

Arcadia had two ways to have a building: the kit's boxes (`build:*`, `shape:box`) and the houses of Kawabe (`hamlet:*`), each written by hand in
code. A world wants more of them than anybody writes by hand, and each a little different; and it wants what lies about them. Five things were asked
for by name: shape grammar, procedural architecture, world dressing, geometry instancing and high-poly geometry, all of it used in a world one can walk.

What had to hold: a page with no build step, WebGPU and WebGL 2, a phone at the light end; rules that a person, the chat or an agent can write,
and which are therefore never run as code; a house that can be entered; a street of forty houses under 150 draws and 600,000 triangles, 200,000 on a phone.

## What others did

**Shape grammars.** George Stiny and James Gips described grammars that rewrite shapes, as grammars of language rewrite words, in 1972
([overview](https://en.wikipedia.org/wiki/Shape_grammar), [a short introduction by Terry Knight](https://www.mit.edu/~tknight/IJDC/page_introduction.htm)).
Müller, Wonka, Haegler, Ulmer and Van Gool made them practical for buildings in 2006 with CGA shape
([paper](https://www.doi.org/10.1145/1141911.1141931)): a rule works on a scope (a box with axes of its own), splits it, repeats along it, takes its
faces one by one, and may ask whether another shape stands in the way. Their Pompeii had 190 rules and 1.4 billion polygons, made off-line at about a
second for 50,000 polygons, and levels of detail were written by hand as rules of their own. Schwarz and Müller's CGA++
([2015](https://history.siggraph.org/?p=112748)) lets rules treat shapes as values and look at what other rules have made.

**Placing what lies about.** Guerrilla placed the vegetation and rocks of Horizon Zero Dawn from density maps, on the graphics card, as the player
moves ([van Muijden, GDC 2017](https://www.guerrilla-games.com/read/gpu-based-procedural-placement-in-horizon-zero-dawn)). Ubisoft Montreal
grew the world of Far Cry 5 from chains of Houdini tools run over night, each reading what the one before had left
([Carrier, GDC 2018](https://gdcvault.com/play/1025557/Procedural-World-Generation-of-Far)). Both answer "how much of what grows here"; neither is
about why a broom stands beside a door.

**three.js** draws one shape many times with `InstancedMesh`, and many shapes of one material in one call with
[`BatchedMesh`](https://threejs.org/docs/pages/BatchedMesh.html). It has nothing that makes buildings.

## What was chosen, and why

**Rules are data, in our own small form of CGA's idea** (`arcadia.rules/1`). A rule set is a JSON document: settings, manners (finishes by what they are
for), names, and rules made of steps with one verb each. Where a number is wanted there may be a sum in words, `round(w / 0.91)`, read by a parser of
sixty lines that knows numbers, names and twenty functions. There is no `eval`, no property access and no loop; a rule set is looked over before a world takes
it in, and its depth (28), parts (5,000) and steps (60,000) are bounded. We gave up a text syntax like CGA's: JSON is longer to read, but the store, undo,
repair, the chat and the MCP tools already speak it.

**A wall may ask** what the paper's occlusion query answers and a little more: how near a neighbour is, whether it looks onto the street, how far the
ground falls before it, whether there is water, how much the ground rises under it. A townhouse's side is blind where a house stands against it; a garden wall halves
itself until each stretch is level enough; the tea house's posts go down to the bed of the pond.

**Terminals are parts, not meshes.** The rules end in a post, a paper screen, a course of tiles: 56 parts, made in code at three levels, each with
settings in the kit's own field language. So a level of detail is a property of a part and not a rule set of its own, a house can be taken apart into things
that can be changed by hand, and one checker knows every setting there is.

**Joints close up, form from afar.** Level 0 has bevels, pegs, tiles, bricks and shingles as instances; level 1 has the form with the joints drawn in the
shader; level 2 a few faces in the right colours. Bricks are real as high as one can reach and drawn above. A close house throws the shadow of
level 1 without its tiles, made for that and seen by nobody, so 50,000 tiles are not drawn again for every shadow.

**One material.** Wood, plaster, tile, paper and the rest are told apart by a number at each corner; grain, bond and weave are worked out in the shader from where a
point lies on its own piece, and fade before they are finer than a pixel. A house is one draw, a street has one program. The number is
also what the library of surfaces will be asked by (`surfaceOf` in `skin.js`), and the lay of each corner is already in metres.

**Light under the eaves is baked per corner:** the house is put into a coarse net of cells and five cones ask it how much sky each corner sees, after Crassin and others'
[voxel cone tracing (2011)](https://research.nvidia.com/publication/2011-09_interactive-indirect-illumination-using-voxel-cone-tracing). It costs nothing in the frame, and is the same on a phone.

**Dressing says why.** A rule of dressing puts one thing, where a sum in words holds: a barrel at a corner under an eave, a broom within 0.8 m of a door. Each
place has a density of its own from which on it is used, drawn from where it is, so the slider adds and takes away and never moves what is there. What
was put down is ordinary things with one mark; clearing removes the mark's bearers and leaves the document as it was, byte for byte.

**What is near keeps its form before the nearest gets its tiles.** All buildings share one allowance of triangles. A close house costs eight times what it costs at the middle
level, one of brick seventeen; given out nearest first, five houses took it all and the street lost its eaves and windows thirty metres on. So the form of everything within reach is
paid for first, and what is left (three tenths at the least) goes to tiles, bricks and pegs.

**A street is one thing** with a line, a pool of designs and one paving, because forty entities would be forty things to move, and because houses that share a design share
their meshes: 38 houses are 12 designs. On a slope each house stands level on a plinth that carries all that is before and behind it (a veranda, a door stone, a
railing), and steps lead down from it: straight out, or along the front where they would stand in the way, as in old streets on a hill. The paving lies on the ground as it is drawn and stood on, which on
round land is a few centimetres off the true height.

## Cost

Counted on 28 December 2026 by the engine's own count (`E.buildings.stats`), which `tests/build.test.mjs` repeats without a page for all five streets on high and on
low. The eye stands in the middle of a street 181 m long, 1.7 m up. Processor time is that of one core in Node.

| | draws | triangles | close / middle / far | on the card |
|---|---|---|---|---|
| street of 40 townhouses and shops, high | 47 | 560,000 | 4 / 19 / 17 | 12.6 MB |
| the same, ultra | 51 | 1,414,000 | 15 / 19 / 6 | 19.2 MB |
| the same, medium | 46 | 373,000 | 2 / 16 / 22 | 10.8 MB |
| the same, low (a phone) | 41 | 166,000 | 0 / 10 / 30 | 5.9 MB |
| the same, minimal (no graphics card) | 41 | 88,000 | 0 / 0 / 40 | 2.7 MB |
| brick terrace of 40, high | 44 | 543,000 | 4 / 20 / 16 | 10.9 MB, 27,400 bricks |
| hamlet of 30, high | 40 | 222,000 | 4 / 11 / 15 | 8.1 MB |
| tea house alone, high | 2 | 91,000 | close | 2.6 MB, 900 strips of shingles |

| one house | derive | cut, shade and weather: close / middle / far | memory: close / middle / far |
|---|---|---|---|
| tea house | 3.6 ms | 173 / 24 / 6 ms | 2.0 MB / 597 kB / 123 kB |
| townhouse | 2.8 ms | 110 / 22 / 7 ms | 1.2 MB / 688 kB / 148 kB |
| brick town house | 2.0 ms | 57 / 8 / 3 ms | 1.3 MB / 376 kB / 116 kB |

A street of 38 is planned in 165 ms and seen from afar 450 ms later; closer levels are then cut a few milliseconds a frame. No pass, no texture and no
sampler is added; the shader reads no texture at all. How long a frame takes on a card is not stated here: the one measurement that was made contradicts itself
(one tea house came out dearer than the whole street), and it has to be made again on a quiet machine.

## Left out, and what it would take

- **Rules that see each other's shapes** (CGA++). Two wings cannot agree where to meet; valleys come of two roofs running into each other.
- **Snap lines** between floors. Windows line up because their sizes are chosen so.
- **Roofs over any outline** (the straight skeleton). Plans are rectangles; a house of two wings is two roofs.
- **Making the ground fit.** A street does not cut a terrace into a hill; ground too steep for a plinth is left open.
- **Dressing on the graphics card.** Hundreds of things are placed, not millions; grass has a system of its own.
- **Windows with rooms behind them** at a distance, and a street's far houses merged into one mesh: 22 draws could be one, but moving one house would cut them all again.

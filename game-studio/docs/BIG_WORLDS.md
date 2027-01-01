# Big worlds, many things, and what is far

Three switches in the panel "Speed" (or `?off=instances`, `?off=lod`, `?off=streaming` in the address). With one off, everything is drawn or kept
as it was before there was such a thing. Why it is built as it is: [ADR-013](adr/ADR-013-far-and-many.md).

## A world larger than the eye

| setting | default | |
|---|---|---|
| `world.reach` | 0 | how far round the player things are there, in metres. 0: everything, always. A device takes its share: 0.35 of it on Minimal, 0.5 Low, 0.75 Medium, 1 High, 1.25 Ultra |
| `world.source` | none | a country made by rules. `long road` is the one there is |
| `world.seed` | 1 | the number its rules begin from: another number, another country |
| `world.clock` | 0 | minutes of the day that go by in a minute of play |

A world of your own with a reach keeps everything in its file as it is. Beyond the reach plain scenery is put away, picture and body, and comes back where it
was; whatever moves, acts, is a goal, or is named by something that acts is never put away. A game ends the same with the switch on or off, and
in a run without a screen.

## A country made by rules

The world's file holds only what the game needs. For every square of 64 metres the rules say what stands there. To add one:

1. A file with a function `(seed) -> land`. `games/longroad/land.js` is the example; the top of `engine/sources.js` says what a land has to answer:
   `terrain.heightAt`, `terrain.colour`, `things(ix, iz)`, `plants(ix, iz)`, and how far one sees.
   For grass as blades (`look.grass`) also `survey` and `sward`: a few numbers about a place, and what grows there by them. For grown trees
   (`look.trees`) `front(x, z)`: whether a tree there stands at the side of the road, where one drives past it.
2. Its name in `SOURCES` in `engine/sources.js`, and in the choices of `world.source` in `engine/world.js`.
3. Ask for the same square twice and get the same answer: no `Math.random()`, no memory. `tests/far.test.mjs` asks.

Pieces that belong to such a country are in the kit's group "Road" (`engine/roadkit.js`): a gate, a fence and a wall that follow the ground, a pole with its
wires, a milestone, a sign, sheaves, a bridge. They can be set down in any world.

## Simpler from afar

Nothing has to be set. Every model of the shelf has three simpler versions and one for its shadow. After adding a model or changing one:

    node tools/lod/levels.mjs                 makes them for what has none
    node tools/lod/levels.mjs --check         measures them again: none may be told from its model where it is used

What is built in the page (a sculpture, a house) gets its versions while one works, in a worker. Trees of a country are lists of seven shapes (`engine/trees.js`); beyond 18, 36, 44, 56 or
70 metres, by device, each is a card with its own picture. Those at the side of the road, up to 18 m from its middle, are grown trees (`docs/TREES.md`) where the world has them.

## What to look at when it is slow

`__arcadia.crowd.stats`, `.lod.stats`, `.afar.stats`, `.stream.stats` and `.stream.grove.stats` in the browser's console:

- `crowd`: `things`; of the picture `lists`, `pages`, `draws` and how many were `saved`, `tris`; `ms`, its own work a frame. (What is seen, hidden and drawn over all: `.see.stats`.)
- `lod`: how many things are drawn `at` each version, triangles `saved` by each, those saved in `shadows`, how many versions are `making`.
- `stream`: `squares` that are there, `coming`, `things`, `plants`, how much is `away`, `ms` spent in the last second and the `worst` frame of it.

A thing is drawn by itself, at a price of its own, while it is selected, while its lamp dims, and while its wheels turn. Thirty things with thirty different pictures
are thirty lists: things that share a model cost next to nothing more.

    cd tests/browser; ROOT=<a frozen copy> WORLDS=longroad SETS=none,instances,instances+lod,all SIDES=0 DRIVE=45 node far_bench.mjs <folder>

times each switch off and on, and a drive down the road (longest frame, frames over 20 ms, memory).

## Limits

- Hills of `ground.land` are not made in tiles: only a country made by rules has ground without an end.
- Houses beyond the reach are not drawn; ground and trees are, as far as one sees.
- The first house of a kind takes longer than a slice of 3 ms to make.
- Belts of trees and the slab of a circuit have no simpler versions.
- Grass follows the eye, trees and houses the player: an eye more than 300 m from the player would see blades beside the ground they stand on.

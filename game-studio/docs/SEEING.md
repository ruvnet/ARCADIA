# What is drawn, and what is not

A world holds more than a picture shows. Arcadia hands the graphics card only what can be seen, so that a frame costs what is in the picture and not what is in the world. You do not have to do anything for this; it is on from the start.

## Four ways of leaving things out

| | What it does | Its name in code |
| --- | --- | --- |
| View culling | What is outside the camera's view is not drawn. Large things are taken in pieces: a belt of trees, the ground, a meadow, a baked place. | `culling` |
| Hidden-object culling | What stands wholly behind a wall, a container, a house or a hill is not drawn. | `occlusion` |
| Distance culling | What would cover only a pixel or two is not drawn. It shrinks away instead of blinking out. Grass far off is thinner. | `distance` |
| Thrifty shadows | The shadows of things that stand still are drawn once and kept. Only what moves is drawn again. | `thrift` |

A thing that is left out is still there. It falls, moves, can be walked into and is saved with the world, and its shadow stays when the shadow can be seen.

## Looking at it

Tap an empty place, so that the inspector shows the world itself, and go to **What is drawn**. You see how many things the world has, how many are in the view, how many of those stand behind something or are too small to make out, how often the page has to hand something to the card in a frame, and how long the page and the card are busy with it. (The card's time is shown with WebGPU, where the card has a clock.) Each of the four has a switch. Off is off: the picture is then drawn as if that way did not exist.

**Freeze the view and step back** holds the view where it is and lets you walk round it. Its edges are drawn as yellow lines. What you see is what was drawn: the world ends where the view ended. **Let the view go** puts the camera back. It works with a finger, too: on a phone close the panel after freezing.

## How far things are drawn

`settings.look.reach` ("Drawn up to", in metres) says how far off things are still drawn. 0, the usual, means as far as they can be made out. A small number helps a very full world on a phone; mist at about the same distance hides the edge.

`settings.look.phone` ("At most on a phone", in thousands of triangles) says how much one picture may hold on a phone, all together. Trees, houses and people each have an allowance of their own there, and none of them asks what the others take, so a world that has all of them can come to twice what a phone should be given. With a sum named here, whatever can step back without being missed does so until it holds: trees a little way off are pictures of themselves sooner, people far off are drawn plainer and throw no shadow of their own, and what stands still is laid together in squares, so that what is behind one's back costs nothing. 0, the usual, changes nothing. On a computer it does nothing at all (`engine/render/purse.js`).

These are always drawn, however far off: people; whatever has a behaviour (a pickup, a goal, a trigger, a mover); and whatever a behaviour or the game's settings call by name.

## If you make a world

- One large merged thing is as good as many small ones: it is cut into pieces by itself.
- Walls hide what is behind them if they have no gaps. A fence hides nothing. A house hides what is behind its closed sides, also when its door is open.
- A thing that never moves is cheap, its shadow too. A thing that trembles all the time is not: its shadow is drawn again and again.

## For whoever works on the code

`E.see` is made in `engine/engine.js` and asked once a frame, just before the picture is drawn.

| | |
| --- | --- |
| `E.see.stats` | the numbers of the panel, each a short running middle: `known, inView, hidden, small, drawn, draws, tris, page, card, shadows, solids, kept, ours` |
| `E.see.watch(true)` | read the card's own clock as well, while somebody is looking |
| `E.see.freeze(true)` | hold the view; `false` lets it go |
| `E.see.freed` | how many things have given their number back so far. One that is taken out of the scene does so in that frame, and with the number goes everything it held: the mesh, its corners, its pictures. One that is still in the scene but hidden keeps its number for ninety frames |
| `E.see.forget()` | another world has come: kept shadows are let go |
| `node.userData.keep = true` | never leave this group out for its size or distance |
| `E.tech.set('culling', false)` | a switch |

What each file does stands in its first lines: `render/sight.js` (the arithmetic), `see.js` (the frame), `pieces.js` (cutting), `hide.js` (the depth picture; its WebAssembly is built by `tools/hide/build.mjs`), `solids.js`, `solid.js`, `curtain.js` and `hills.js` (what to hide behind), `shade.js` and `coarse.js` (shadows). Why it is made this way: [ADR-012](adr/ADR-012-seeing.md).

`node tests/see.test.mjs` proves it with exact rays. `node tools/paper.mjs yard,alley high` counts what a frame hands over, without a browser: the engine runs against a card made of paper. On a real card, `viewer/see_bench.mjs` measures each switch, and `viewer/see_shots.mjs` compares the pictures.

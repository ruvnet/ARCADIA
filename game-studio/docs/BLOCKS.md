# Materials put together from blocks

A material can be a graph: blocks that make a picture (bricks, noise, a star), blocks that change one (a colour ramp, a warp, a blur), and lines from one to the next, until something arrives at the material. The blocks are [Material Maker](https://www.materialmaker.org/)'s, by Rodolphe Suescun and contributors (MIT, `assets/blocks/LICENSE.txt`), and so is the form of its files: a `.ptex` made there opens here, and one saved here opens there.

**The sample room** is a world with twelve of them, all our own graphs (`engine/blocks/starters.js`). It holds no picture: each graph is about two kilobytes.

## In the studio

Surfaces, then **From blocks**. Or open a material on the bench and press **Build it from blocks**.

- Tap the dot on the right side of a card, then a dot on the left side of another. Or draw the line in one go.
- Tap a place that has a line to take the line off and lead it elsewhere.
- With a line in hand, tap the empty desk: the shelf shows only what can take it.
- Tap a card for its settings. Drag it to move it. Two fingers, or the wheel, come closer.
- **Begin from** has the twelve graphs, and opens and saves Material Maker files.
- Nothing in the world changes until **Done**. Graph and pictures are then one step, which Undo takes back.

## As a document

```json
{ "name": "Tiled wall", "tile": 1.2, "blocks": {
  "nodes": {
    "wall":  { "is": "bricks3", "set": { "rows": 4, "columns": 4, "row_offset": 0 } },
    "each":  { "is": "fill_to_random_grey2" },
    "paint": { "is": "colorize", "set": { "gradient": ["#14505c", "#2b8a96"] } },
    "lean":  { "is": "normal_map2" },
    "out":   { "is": "material", "set": { "roughness": 0.4, "depth_scale": 0.2 } } },
  "links": [["wall", 1, "each", 0], ["each", "paint", "input"], ["paint", "out", "colour"], ["wall", "lean", "Bump"], ["lean", "out", "normal"]] } }
```

A link is `[from, which output, to, which input]`; the output may be left out when it is the first, and an input may be named. The material takes `colour`, `metal`, `rough`, `glow`, `normal`, `hollows` and `depth` (white lies deep, as Material Maker has it; without it, what the lean was made from is the height). A choice may be named (`"pattern": "Herringbone"`), a gradient may be plain colours. `repairBlocks()` turns names into numbers and says in words what it left out.

Limits: 160 blocks, 96 KB of text.

## What Claude and MCP clients use

The page's `blocks` tool and the server's `arcadia_blocks`: the list of blocks by what they do, any block in full, a search, a ready graph, and a check of a graph before it is used. The graph then goes into `materials.<id>` as `blocks`.

## How it is drawn

`engine/blocks/compile.js` writes one small program for a graphics card (GLSL ES 3.00) per picture wanted, and another for each picture that must exist first, since a blur looks at its input in many places. `bake.js` runs them on a WebGL 2 context of its own, whichever way the page itself is drawn, and makes the three pictures every material wears.

- From the desk, the pictures are kept beside the graph (up to six materials in a world have pictures of their own).
- A material that comes without pictures is drawn once where it is worn (`live.js`), at 512 pixels, on a phone at 256. The loading screen waits for it. Such a game takes the library of blocks along: 144 KB packed.

## What is left out

- Blocks that need a picture from a file, a mesh, or points drawn by hand. A graph that has one opens without it, and that is said.
- See-through and light under the skin arrive at the material and are not used.
- Animated graphs stand still at their first moment.
- 376 of Material Maker's blocks are here; 421 outputs of them are compiled one by one by `blocks_try.mjs`, a tool that stays outside the repository because it needs a browser.

## Where the code is

| File | What it holds |
|---|---|
| `engine/blocks/graph.js` | The document, what is mended, edits, order on the desk, `.ptex` in and out |
| `engine/blocks/compile.js`, `bake.js`, `live.js` | From a graph to programs, to pictures, and where they are missing |
| `engine/blocks/shelf.js`, `starters.js`, `guide.js` | Plain names, the twelve graphs, what a model is told |
| `studio/blocks.js`, `studio/ui/desks.css` | The desk |
| `tools/blocks/pack.py` | Makes `assets/blocks/nodes.json` from a checkout of Material Maker |
| `tests/blocks.test.mjs`, `tests/browser/blocks_test.mjs` | The checks |

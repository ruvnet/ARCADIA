# Materials

What things are made of. A box can be oak, a wall can be brick, a floor can be the one in your own kitchen. This page says what a
material is, how one is made and used, what is in the library, what it costs to draw, and how to add to it.

## Using one

- **On the shelf** (Add, Materials) there is a round sample of every surface and of every material this world has of its own. Tap one
  with a thing selected and the thing is made of it. Tap one with nothing selected and it is looked at on the bench.
- **On a thing**: its panel says what it is made of, with everything it could be in one list, and Edit, New and From a picture.
- **On the bench** a ball, a slab and a cloth thrown over a stool wear it, in the light the world has now (the sun button tries
  others). Every number is a slider. A surface of the library is only looked at until something about it is changed: then it becomes a
  material of this world, on the thing it was opened from. Undo takes back a slide, a choice or a whole material.
- **From a picture**: photograph a floor, a wall or a cloth from straight above, in even light. Say what it shows and how wide it is.
- **By asking**: "make the crates rusty", "moss on the garden wall". Claude in the chat has a `materials` tool; an agent has
  `arcadia_material_put`, `arcadia_material_get` and `arcadia_material_remove` (`docs/MCP.md`).

What can wear one: boxes, balls, cylinders, ramps, walls, concrete slabs and jump pads (`p.mat`); any shape of a model made in the
modeler (`finish`); level ground (`settings.ground.surface`). Scanned models, people and the hamlet's buildings keep what they came with.

## What it is

A short document in the world file, at `materials.<id>`:

```json
{ "schema": "arcadia.material/1", "name": "Old wall", "from": "red-brick", "color": "#e8d2c4",
  "turn": 0, "normal": 1, "ao": 1, "glow": 0, "clear": 0, "wear": { "moss": 0.4, "wet": 0, "dust": 0.1, "snow": 0 } }
```

| Field | What it does |
|---|---|
| `from` | The library surface it is made from; empty for one plain colour |
| `picture` | Its own three pictures, kept as text, in place of `from` |
| `color` | Tints the surface. White leaves it as it is |
| `tile`, `turn` | How wide one repeat of the picture is, in metres; how far it is turned |
| `relief` | How deep it truly is, in centimetres from its lowest to its highest (0 to 12; 0 for none). It is seen as depth, close by |
| `normal`, `ao` | How strongly its relief is shaded; how dark its hollows are |
| `rough`, `metal` | How rough on the whole, how much of it is metal. Its own variation is kept round that |
| `coat`, `sheen` | Clear lacquer over it; the soft light at the edge of cloth |
| `glow`, `clear` | Light it gives off; how far one sees through it |
| `wear` | `moss`, `wet`, `dust`, `snow`, each from 0 to 1 |
| `feel` | Which plain name it weighs, grips and bounces like |

`tile`, `relief`, `rough`, `metal`, `coat`, `sheen` and `feel` may be left out: then the surface's own value holds (a picture laid larger is
deeper in proportion).

A thing names a library surface by its id (`"mat": "red-brick"`) and one of the world's own as `"mat:<id>"`. The old plain names
(`wood`, `stone`, `metal` ...) still mean what they did, and a world that uses only those is drawn as it always was. A name that nothing
answers to is the plain look. A thing's own `color` is left aside while it wears a surface.

A world holds up to 64 materials, 6 of them with pictures of their own, each of those up to 256 KB of text. A document that is out of
bounds is mended when it is opened, and what was wrong is said. A material that something is made of cannot be taken away until that
is made of something else (Delete in the studio does both at once).

## Which way it lies

`engine/material/lay.js` works this out for every face, in metres: grain runs along a plank whichever way the plank lies; courses of
brick lie level, start whole at the foot of a wall and go on into the next wall along; boards run round a barrel as staves, a whole number
of repeats. Stone, sand and cloth on round things are laid from three sides, so there is no seam. Things that can be carried begin
anywhere on the picture, so two crates are not alike.

## How deep it looks

A wall is one flat face, and its mortar lies a centimetre back. So the line of sight is followed past the face, down through the height
of the surface until it meets it, and what lies there is what is seen: near bricks hide the joints behind them, and it all shifts as one
walks past. From tier high on, what stands in its own light also throws its shade into the hollows beside it, and a shadow that falls on
the surface bends over it. How this is done, what else was weighed and how near it comes to a wall that is really moved:
`docs/adr/ADR-004-surfaces.md`.

- Every surface has a true depth, in centimetres, and the light, the shade and the shift all go by that one number.
- It is drawn where it covers more than a pixel: bricks within about ten metres, cobbles within thirty. Farther off nothing is spent on it.
- What stands level with the thing's own face is the front of a brick, the crown of a cobble: a crate does not sink in, and does not float.
- No relief is deeper than a third of the thing that wears it; on round things less. The outline of a wall stays straight; that of a crate or a
  boulder, which can be carried about, is cut on tier ultra.
- Water stands level in the hollows of what is wet and lies flat, and snow fills them.
- On a phone the picture is only shifted, by one look at its height.
- `E.three.U.relief`, from 0 to 1, takes it away and gives it back, for comparing: at the next frame on low and medium; on high and ultra, where
  the picture is smoothed over time, within about sixty frames.

## What is drawn, and what it costs

One program draws every surface: its pictures and numbers are read from the thing being drawn. There is one program for flat faces and
one for round and free forms, and further ones only for a world that has lacquer, see-through things or a slab. They are made when first needed.

| Tier | What is drawn | Samples of the three pictures, per pixel | More for its depth, at most, where that is seen |
|---|---|---|---|
| minimal, on a processor | The colour picture, plainly lit | 1 | none |
| low (phones, all of WebGL 2) | Colour, relief, occlusion, roughness, metal, weather | 3 on flat faces, 9 on round and free forms | 1 on flat faces, none on others |
| medium | The same; what has no joints is broken up and turned so that no repeat shows | 3 to 9, about 4 as a rule | 15 |
| high | As medium | the same | 31, and 8 towards the sun |
| ultra | As medium | the same | 52, and 16 towards the sun |

How many it is goes by how many pixels the depth covers, and it ends where the surface is met: a brick wall two metres off takes nine at
most on high, and about four on the bricks' fronts. There is no pass of its own on any tier. Weather costs arithmetic only, and nothing where there is none.

Each surface is three pictures: 1024 pixels a side on a computer (16 MB of the graphics card's memory with its smaller copies), 512 on a
phone (4 MB). They are fetched when a thing first wears them (0.2 to 1 MB, or 56 to 277 KB on a phone), stand in their mean colour until they
arrive, and are let go of a few seconds after nothing wears them, all but the last three tried on a computer. On WebGL 2 the program
uses 6 of the 16 pictures a program may, one shadow and the sky among them.

A repeat is hidden by blending three turned copies of the picture round each point (after Heitz and Neyret, 2018, and Mikkelsen, 2022).
What is laid in courses cannot be turned, so there broad patches of light and dark, and marks that are plain in one place and faint in the next, do it.

## The library

Fifty surfaces, made with Higgsfield from a written description, one picture each; `tools/pbr` made the rest from the picture. The
manifest (`assets/manifest.json`, `materials`) says for each where it came from.

| Surface | Id | Repeat | Depth | Surface | Id | Repeat | Depth |
|---|---|---|---|---|---|---|---|
| Oak boards | `oak-boards` | 1.05 m | 0.4 cm | Forest floor | `forest-floor` | 1.5 m | 1.4 cm |
| Dark panelling | `dark-panelling` | 1 m | 0.8 cm | Meadow | `meadow` | 1.5 m | 0.8 cm |
| Red brick | `red-brick` | 1.1 m | 1.1 cm | Sand | `sand` | 1 m | 1.1 cm |
| White brick | `white-brick` | 1.1 m | 1 cm | Snow | `snow` | 2 m | 2.4 cm |
| Cobbles | `cobbles` | 1.5 m | 3 cm | Mud | `mud` | 1.5 m | 1.8 cm |
| Flagstones | `flagstones` | 2.5 m | 1.5 cm | Rusty iron | `rusty-iron` | 1 m | 0.4 cm |
| Mossy rock | `mossy-rock` | 2 m | 6 cm | Brushed steel | `brushed-steel` | 0.4 m | 0.006 cm |
| Cliff rock | `cliff-rock` | 4 m | 10 cm | Brass | `brass` | 0.4 m | 0.008 cm |
| Slate roof | `slate-roof` | 2 m | 1.4 cm | Painted metal | `painted-metal` | 1 m | 0.12 cm |
| Clay tiles | `clay-tiles` | 2 m | 5.5 cm | Worn leather | `worn-leather` | 0.4 m | 0.1 cm |
| Thatch | `straw-thatch` | 1 m | 1.1 cm | Herringbone wool | `wool-weave` | 0.231 m | 0.11 cm |
| Lime plaster | `lime-plaster` | 2 m | 0.6 cm | Linen | `linen` | 0.2 m | 0.05 cm |
| Concrete | `concrete` | 2 m | 0.22 cm | Carpet | `carpet` | 0.4 m | 0.26 cm |
| Asphalt | `asphalt` | 1.5 m | 0.32 cm | Marble | `marble` | 1.5 m | 0.02 cm |
| Gravel | `gravel` | 0.8 m | 2 cm | Terrazzo | `terrazzo` | 0.6 m | 0.02 cm |
| Tatami | `tatami` | 0.6 m | 0.11 cm | Plaster over brick | `plaster-over-brick` | 1.8 m | 2 cm |
| Cedar bark | `cedar-bark` | 1 m | 1.1 cm | Shoji paper | `shoji-paper` | 0.35 m | 0.012 cm |
| Pine bark | `pine-bark` | 1 m | 3.2 cm | Pan tiles | `pan-tiles` | 3 m | 5.5 cm |
| Cherry bark | `cherry-bark` | 1 m | 0.6 cm | Cedar boards | `cedar-boards` | 1.2 m | 0.9 cm |
| Birch bark | `birch-bark` | 0.8 m | 0.35 cm | Charred cedar | `charred-cedar` | 1 m | 0.9 cm |
| Moss | `moss` | 0.8 m | 3 cm | Copper with patina | `copper-patina` | 1.5 m | 0.1 cm |
| Autumn leaves | `autumn-leaves` | 1.2 m | 0.9 cm | Corrugated iron | `corrugated-iron` | 1.67 m | 1.8 cm |
| River pebbles | `river-pebbles` | 0.8 m | 2.4 cm | Deck plate | `deck-plate` | 0.5 m | 0.2 cm |
| Wet sand | `wet-sand` | 2 m | 0.3 cm | Indigo cloth | `indigo-cloth` | 0.5 m | 0.1 cm |
| Cracked earth | `cracked-earth` | 2 m | 2.4 cm | Parquet | `parquet` | 1.4 m | 0.08 cm |

## From a picture

Two forms of the same steps, with the same numbers, which `node tools/pbr/same.mjs <pictures>` compares:

1. The slow light is divided out: a lamp to one side, dark corners.
2. It is made to repeat. If its edges nearly meet they are healed; if not, its ends are laid over one another and cut along the line
   where they differ least.
3. Its height is read from it at five scales. Joints lie back: where they are lighter than the bricks between them, that is noticed.
4. Lean and occlusion are worked out from the height and from how deep it is, and what is only shade is taken out of the colour.

In the page (`engine/material/frompicture.js`) this takes about a second of a slow computer, in slices of a tenth of a second or less, at
512 pixels a side. The picture itself is not kept in the world, only what was made of it; while the page stays open it can be read again as something else.

It cannot see round corners: a photograph taken at a slant, or in hard sunlight with long shadows, gives a surface with those in it.

## From blocks

A material can also be put together from blocks: noise, bricks, colour ramps, blends. See [BLOCKS.md](BLOCKS.md). And it can come from outside, as a set of picture files or straight from Poly Haven: [HAVEN.md](HAVEN.md).

## Adding a surface to the library

1. A square picture, 1024 pixels a side or more, evenly lit, nearly repeating: `<pictures>/<id>.png`. The id must not be one of the plain names. Count
   something in it whose size is known (ribs, bricks, ridges) before saying how wide it is: every depth and lean goes by that.
2. A recipe in `tools/pbr/recipes.json`: a label, its group (`wood`, `stone`, `brick`, `metal`, `cloth`, `ground`, `made`), `tile` in metres, `feel`,
   how deep it is in centimetres (`relief`), which way its grain runs (`grain`), whether it is laid the right way up or along a piece (`run`), whether it may be broken up (`lay`), and
   how its height is to be read. `tools/pbr/make.py` lists every setting with what it starts as.
3. `python tools/pbr/make.py <pictures> <id>` writes six files under `assets/materials/<id>/` and one line in the manifest. It needs numpy and opencv.
4. Look at it: `python tools/pbr/look.py assets/materials sheet.jpg <id>` lays it three by three and on a ball, without a browser;
   `--slant` shows it as a wall seen at a slant, without its depth and with it. A height is good when that looks right, whatever it looks like as a grey picture.
5. Its sample for the shelf is `assets/thumb/material_<id>.jpg`, 160 pixels a side, taken by `tools/thumbs.html` (`shootSurface`).
6. `node tests/materials.test.mjs` counts the library and checks each file against the table; `node tools/world_doc.mjs` lists it in `docs/WORLD.md`.

## Where the code is

| File | What it holds |
|---|---|
| `engine/material/material.js` | The document, its limits, what a name stands for |
| `engine/material/lay.js` | How a surface lies on a thing |
| `engine/material/parallax.js`, `engine/render/parallax.js` | How deep it looks: the method in plain numbers, and the same for the graphics card |
| `engine/material/frompicture.js`, `samples.js` | From a picture; the ball, the slab and the cloth |
| `engine/render/wear.js` | The programs, the pictures as they come and go, who wears what |
| `studio/materials.js` | The shelf, the row, the bench |
| `tools/pbr/` | The library's workshop |

# Buildings by rules

Houses, streets and what lies about are put together by rules: small documents that say how a lot becomes walls, a wall becomes posts and screens, and a roof
becomes tiles. Each comes in as many ways as there are seeds. Why it is made this way: `docs/adr/ADR-006-building.md`.

## In the studio

**Add → Houses** holds the houses, the streets, and over them the row for building by rules.

- **A house.** Tap it to place it. Its four corners are dots on the ground: drag one and the house grows to it, the corner across stays. In Inspect: seed, width, depth, storeys,
  manner (its materials), wear, how many windows are lit, and for houses that stand in rows whether somebody stands beside them. **Roll** draws another of the same kind.
- **A street.** Choose which, press **Draw a street**, tap the ground where it should go, press Done. Drag the places of its line to bend it; the small dots between them add another.
  On a slope each house stands on a plinth, with steps down to the way; ground too steep for that is left open.
- **Dress this place** puts there what belongs there, and **How much** says how much. Dressing again gives another arrangement. **Clear what lies about** takes all of it away and nothing
  else. To keep one of the things, take the Dressing mark off it in Inspect.
- **Take apart** turns a street into its houses (the way stays, with the plinths and steps they stand on), a house into its pieces (the roof, the front, the veranda), a piece into its single posts, boards and screens. Nothing moves by it.

In Chat: "a street of six townhouses down to the river, dress it lightly".

## Kinds

| kind | what |
|---|---|
| `house:teahouse` | a room of mats by the water: a veranda on posts, wide eaves, paper screens lit from inside, a round window. Can be entered |
| `house:townhouse` | lattice and tile, one to three storeys, with a passage, a hearth and stairs that can be climbed |
| `house:farmhouse` | long and low under thatch |
| `house:shop`, `house:storehouse` | an open front under an awning; thick white walls |
| `house:gate`, `house:gardenwall`, `house:castlewall` | a gate one walks through; walls that go down a slope in steps |
| `house:redbridge`, `house:plankbridge` | an arched bridge with capped posts; a plain one |
| `house:well`, `house:tower` | a covered well; a watch tower |
| `house:brickhouse`, `house:shed`, `house:cottage` | in another manner: a brick town house, a harbour shed, a stone cottage |
| `town:street`, `town:hamlet`, `town:terrace`, `town:quay`, `town:cottages` | houses along a line, with the way between them |
| `prop:*` | what lies about: barrel, crates, broom, firewood, pots, bench, washing, lantern post, stone lantern, bucket, ladder, cart, sacks, jars, baskets, ropes, signpost |
| `dress:*` | small things strewn in spots: leaves, moss, pebbles, stones, trodden earth |
| `part:*` | one part by itself: a post, a paper screen, a roof |

A wide side is x, the front looks to +z, and the ground is at 0. Widths go by the half bay (0.91 m) in timber and by the half brick in brick.

## A rule set

A world can hold rule sets of its own, at `rules.<id>`; its houses are then of the kind `house:<id>`.

```json
{ "op": "set", "id": "world", "path": "rules.hut", "value": {
  "schema": "arcadia.rules/1", "name": "Hut", "about": "Four walls and a roof.",
  "settings": { "width": { "t": "num", "d": 3.6, "min": 2, "max": 6, "step": 0.1 }, "depth": { "t": "num", "d": 3, "min": 2, "max": 6, "step": 0.1 } },
  "manners": { "plain": { "label": "Plain", "beam": "wood #6a543f", "wall": "plaster #d8cdb4", "roof": "tile #50565f" } },
  "lot": ["width", 2.4, "depth"],
  "rules": {
    "Lot": [ { "faces": { "all": "Wall" } },
             { "put": [ { "part": "roof", "of": "roof", "wood": "beam", "wall": "wall", "ridge": "roof" } ], "at": [0, "h", 0], "size": ["w", 1, "d"] } ],
    "Wall": [ { "put": [ { "part": "plaster", "of": "wall" }, { "solid": true } ], "at": [0, 0, -0.1], "size": ["w", "h", 0.1] } ] } } }
```

A rule works on a **scope**: a box with x to the right, y up and z towards whoever looks at it. Its steps, each with one verb:

| step | does |
|---|---|
| `move`, `size`, `inset`, `turn`, `reach: "ground"` | change the scope for the steps after it |
| `set: { name: sum }` | gives a name to a number, for the steps after it and all they call |
| `split: "x", into: [[size, what], ["~size", what], ["*", [...]]]` | cuts it: fixed sizes, sizes that float with what is left (`~`), groups as often as they fit (`*`) |
| `faces: { front, back, left, right, sides, all, top, bottom }` | each face a scope of its own (`sides`: left and right; `all`: the four) |
| `put: what, at, size, turn, tip` | something in a scope of its own; the size is in the axes of the scope around it |
| `as`, `when … do … else`, `choose: [[weight, what, sum?], …]` | another rule; by condition; by chance |
| `part: name, …` | ends here: a part, with its settings |
| `solid: true \| "round" \| "ramp z"`, `mark`, `group` | something to bump into; a place that has a meaning (`door`, `lamp`, `eave`, `touch`); the name of the piece |

A **sum** is a number or words: `w h d` (the scope), `i n first last` (in a repeat), names and settings, `min max abs floor ceil round sqrt sin cos tan clamp even`,
`rand(a, b) chance(p) int(a, b) pick(…)`, and what a wall may ask: `near` (metres to a neighbour before it), `street`, `drop`, `wet`, `ground`, `rise`.

A **finish** is a name from the manners or a stuff and a colour, `wood #5b4735`. Stuffs: plain, wood, char, plaster, tile, thatch, stone, brick, paper, metal, cloth, mat, glass, paint,
bamboo, straw, earth, leaf, slate, lamp.

At most 160 rules, 2,400 steps, 28 deep, 5,000 parts. A set that does not hold is refused, and what is wrong with it is said in words.
`arcadia_house_rules` (MCP) gives any of ours in full to start from, and every part with its settings.

## A set of dressing

```json
{ "schema": "arcadia.dress/1", "id": "mine", "name": "Mine", "rules": [
  { "put": "barrel", "where": "wall", "when": "corner < 1 && eave > 0.25", "chance": 0.3, "apart": 4, "set": { "full": "water" }, "why": "Rain runs off the eave at a corner." },
  { "scatter": "leaves", "where": "tree", "chance": 0.6, "reach": 1.1, "many2": "int(8, 18)", "why": "Leaves lie under the trees they fell from." } ] }
```

`where`: wall, corner, way, shore, tree, open (round about a house), between (two walls that face each other), door. A condition may ask `house side front door corner len eave clear way water
tree wind slope high up`. `chance` is meant at half density. Ways, doors, starting places and goals are kept free whatever the rules say.

## What it costs

High allows 560,000 triangles for all buildings together, a phone 150,000. Close up (within 17 m on high, 7 m on a phone) a house has every tile, brick and peg; as far as 55 m
(24 m) it has its form; beyond that a few faces in its colours. What does not fit is drawn a level plainer: the form of all that is near comes first, then the tiles of the nearest.
A street of 40 houses is 47 draws and 560,000 triangles on high, 41 draws and 166,000 on a phone; the tea house by itself is 2 draws and 91,000.

Switches: `grammar`, `fine`, `pieces`, `dressing` in Techniques, or `?off=fine,pieces`. They stop the drawing only: what is not drawn can still be bumped into. To take dressing out of a
world, use **Clear what lies about**.

## Files

`engine/build/`: `grammar.js` (rules to parts), `parts.js` and `roofs.js` (parts to meshes), `solid.js` (the mesh), `shapes.js` (what is drawn many times), `stuff.js` and `skin.js` (finishes and
their material), `raise.js` (levels, shade, wear, colliders), `houses.js`, `town.js`, `props.js`, `scatter.js`, `dress.js` (the sets), `kinds.js` (kinds for the kit), `draw.js` (what is drawn), `work.js` (what the
studio, the chat and MCP call). `tools/build_look.mjs` draws any of it without a browser; `tools/build_thumbs.mjs` makes the shelf's pictures. `tests/build.test.mjs` holds the proofs.

## Walls and gates (alpha 29)

`build:wall` has a `style`: `plain`, or `tiled roof`, a court wall on a foot of stone, plaster between timber posts, with a little roof of tiles. `build:doors` are two leaves of boards with rails and studs; give them
*Moves* or *Opens with a key* and they are a gate.

# Landscapes

Land without an end: mountains, valleys, rivers that run downhill, lakes, ponds, coasts and seas, and what grows there, from meadow and forest to jungle and bamboo. It is made from a sentence, from sliders, or by hand, and it is walked through, filmed, played in, or taken to other programs.

![A landscape in the studio](images/landscapes.jpg)

Open it in the studio from the tool **Land** (or World, then Landscapes), or by itself at `land.html`.

## What you can do

| | |
|---|---|
| **Describe** | Say what it should be, or what should change where you look. Claude reads it, on the studio's own line, and sets numbers and strokes. Where Claude cannot be asked, plain words are read one by one: islands, bamboo, misty, more rivers, no cliffs, autumn, dawn. |
| **Shape** | Sliders for land and water: hills, mountains and how high, cliffs, stone pillars, terraces, sea, rivers, lakes, ponds. |
| **Life** | Season, warmth, rain, how much grows, and how much there is of each of twelve kinds of country. |
| **Light** | Time of day, clouds, rain or snow, haze, mist in the valleys. |
| **Draw on it** | Mountain, valley, land from the sea, raise, lower, level, soften, sea, river, lake, pond, grow, clear, one tree, path. On the land itself or on the map. Every stroke can be taken back. |
| **See it** | Look round, walk, fly, or the map from above. |
| **Play in it** | The land becomes a world in the studio, with somebody to walk and swim in it. Houses, animals, cars and rules go on top. Opened again from that world, the room changes the land under it. |
| **Save** | A film (fly over, down a river, go round, rise), a 16-bit height map, or a folder for Blender. |

## What a land is

A short list of numbers, and the strokes done to it since. The same list is the same land, on every machine.

```json
{ "format": "arcadia.land/1", "name": "River valleys", "seed": 12, "sea": 0.16, "rivers": 0.66, "mountains": 0.5,
  "season": "summer", "favour": { "bamboo": 2 }, "strokes": [{ "do": "lake", "at": [[120, 40]], "r": 60 }] }
```

A world carries it as text in the setting `world.land`, with `world.source` set to `landscape`. Nothing of the land itself is in the file, which stays a few hundred bytes. `engine/lands/recipe.js` says what each number means and mends what makes no sense.

x grows to the east, z to the south, heights are metres, the sea stands at 0.

## How it is worked out

1. **The great forms.** Which part is sea, how far inland a place is, where the mountain ranges run. Large strokes (mountain, valley, sea, land from the sea) belong here, so that rivers find their way round them.
2. **Water.** On a net of points some 190 m apart each point hands its rain to the lowest of its neighbours. Water gathers on the way, so streams grow into rivers. A hollow fills to a lake and breaks out over its lowest rim. Because each point looks only a few steps round itself, a river can be worked out anywhere without working out the whole land, and it is the same river from whichever side one comes.
3. **The ground.** Worked out every 16 m and drawn smoothly between. Valleys are cut to the height of their river; slopes get gullies that run down them and branch; then cliffs, terraces, dunes, pillars, ponds.
4. **Hands.** Raise, lower, level, soften, drawn rivers, lakes and ponds lie on top.
5. **Climate.** Warmth falls with height, rain changes over the land, river banks are wetter. Each of the twelve kinds of country says what it likes; the one that likes a place best has it.
6. **What grows.** Each country has its trees and what stands under them. They are placed by the square of 64 m, by lot, and the lot is the same each time.

One height takes about two millionths of a second here (two cores, no graphics card), so a hand can pull the ground up while one watches.

## How it is drawn

- The ground is laid in tiles, fine underfoot and coarse far off, and slides from one size to the next ([BIG_WORLDS](BIG_WORLDS.md)).
- The nearest trees are grown ones, with wood, leaves, wind and shadow: 170 on a phone's setting, up to 1,500 on the highest. All others, tens of thousands, are two small cards each with a picture of such a tree; where they stand is written once.
- Grass stands about the eye ([GRASS](GRASS.md)) and knows the country it grows in.
- Rivers carry ripples the way they run and go white where they are quick; lakes lie still; the sea has its own surface.
- Plants and tiles are worked out beside the page before they are needed (`engine/lands/ahead.js`).

Three trees were added for it: palm, acacia, and a broad-leaved plant for the jungle floor. The others are this engine's own and EZ-Tree's; the ways of laying out and lighting much of what grows come from Kawabe.

## In a game

Lakes lie at their own height and rivers run, and the game knows it (`engine/lands/afloat.js`): who can swim does so in a mountain lake, a crate floats there, and a river carries it off. A river moves at 0.35 to 2.2 m/s, by how steeply it falls.

## For other programs

- **Height map.** `height.png`, 16-bit grey, and how many metres black and white are. Unity, Unreal, Godot, Gaea and World Machine read it.
- **Blender.** A folder with the ground, its colours, the water, the trees and where each stands, and `land.py`:

```
blender -b --factory-startup -P land.py -- --in . --picture land.png --samples 64
blender -b --factory-startup -P land.py -- --in . --blend land.blend --glb land.glb
```

Trees are instances on points, so the `.blend` stays small and can be edited. A `.glb` takes the nearest 300 trees.

![The same land, drawn in Blender with no window open](images/land-blender.jpg)

## For Claude and other agents

Five tools of the MCP server ([MCP](MCP.md)): `arcadia_land_make`, `arcadia_land_change`, `arcadia_land_survey`, `arcadia_land_export`, `arcadia_land_blender`. All the others that take a world work on this one too. `arcadia://land/presets` says what a land is made from; `arcadia://land/{world}/map.png` shows it from above.

Ask `arcadia_land_survey` for the height before putting a thing down.

## What it does not do

- No caves and no overhangs: the ground has one height at each place.
- No weather that wears the land away while one watches, and no snow that gathers.
- Rivers do not flood, and a drawn river does not change where the others run.
- Where two rivers meet at different heights there can be a fall of up to three metres, without spray.
- No roads or towns are laid by it. Level a place and build there.
- Not tried on a real phone, a graphics card or Safari.

## Sources

- Levels of detail: Ulrich 2002; Strugar, CDLOD, 2010.
- Gullies that run down a slope: after an idea by Clay John, "Eroded terrain noise", 2018; the sums are our own.
- Trees: EZ-Tree by Daniel Greenheck (MIT) for five of them, the rest grown by `engine/grow`.
- Kawabe (ruvnet/kawabe) for how much can grow at once and still be drawn.

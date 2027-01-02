# Carved land and water with waves

Two features of the engine that any world can switch on, by hand, by chat or by an agent: land that looks as if water had run off it for a very
long time, and water with real waves that things float on and boats sail on. "The strait" (World menu) shows both.

Both are off unless a world asks for them. A world that does not is the same to the last bit as it was (`tests/erosion.test.mjs`, `tests/water.test.mjs`).

| File | What it is |
|---|---|
| `engine/land/shape.js` | Land shaped by hand: hills, level ground, terraces, ways |
| `engine/land/erosion.js` | The carving: a filter over the height of any land |
| `engine/land/ground.js` | Carved ground as it is drawn: the mesh, its skin, what it is made of |
| `engine/land/maps.js` | The land as small pictures: heights, colours from far off, the shadow of the hills |
| `engine/land/waves.js` | The waves, as a table of numbers and as the height of the water at a place and time |
| `engine/land/water.js` | The surface of the water: its mesh, and the numbers it is drawn from |
| `engine/land/surface.js` | What it looks like, in eight pieces that can each be done another way |
| `engine/land/rigging.js` | A boat's sail, its spars, its wake |
| `engine/render/behind.js` | What has been drawn so far, for whatever is looked through: one copy of the picture and one of its depth |
| `engine/land/textures.js` | The small pictures used by all of them, made in the page |
| `engine/play/float.js` | What holds loose things up in the water |
| `engine/play/boat.js` | How a boat is driven, steered, and leans |
| `games/strait/world.js` | The strait |
| `games/harbour.js` | What a working quay is made of: cranes from beams, stacks of containers, bollards |

## Kinds of land

`ground.land` says what the land is like. The middle is kept level within `ground.level` metres, so that there is somewhere to stand and build.

| Land | |
|---|---|
| `flat`, `hills`, `dunes`, `peaks` | As their names say |
| `valley` | A river along z, clear of the middle, hills to either side |
| `island` | Hills in a round island, sea on every side |
| `strait` | Two hilly islands with a channel of deep water between them; the level middle lies at the head of a cove |
| `coast` | Level land beside the sea. The shore runs along z, `level` metres to the east, and goes sheer down there, so that a quay can be built along it. The level ground reaches five times as far inland and three and a half times as far to either side; beyond, the shore winds and hills rise. "Quayside circuit" stands on it |
| `bay` | A beach in a long bow, open to the sea in the east. The bed goes down so slowly that waves stand up far out and run in a long way (`SURF.md`); to the north a headland of rock with grass on its back, and a stack before its end; behind the sand low dunes, level land, hills. With a vista another headland further up the coast |
| `overlook` | A mountain's shoulder over a wide valley |

A road goes over any of them: `road:way` is laid along a line of places (`line`), follows the ground, keeps the grass off, and can close on itself. With `kerbs` it has red and white ones wherever it bends.

## Shaped by hand

`ground.shape` is text, one feature a line, laid over the land the other settings make, in the order written:

    hill -150 -146 62 13                               a hill 13 m high, 62 m from its top to its foot (a height below 0: a hollow)
    level 96 -70 24 0.8                                level ground at 0.8 m, 24 m round, joined to the land about it over half as much again
    crag 175 60 120 96                                 a mountain 96 m high, 120 m from its top to its foot, with ridges, gullies and faces of rock
    level -14 -43 8.5 7.6 13                           the same with a fifth number: joined to it over 13 m, which makes a knoll one can walk up
    steps -62 -66 36 2.4                               the slope there goes up in level steps of 2.4 m, as rice terraces do
    way 9 9 1.6 9 : 96 74, 118 88, 140 94, 160 112     a way 9 m wide, from 1.6 m at its first point to 9 m at its last, its sides 9 m broad:
                                                       a gorge where the land is higher, a causeway where it is lower
    track 12 34 4 : 0 -150 14, 0 -40 14, ...           the bed of a racing circuit, round and closed, at the height of each place, leaning up to
                                                       4 degrees in its bends; the land meets it over 34 m (`RACING.md`)

Up to 40 lines. A line that cannot be read is left out and said so (`parseShape`). It works on flat land too, which is then no longer flat. The picture, the physics, the grass and whoever asks how high the ground is
all have it from one place (`engine/land/shape.js`, through `createTerrain`). With `ground.river` a valley's river is up to four times as broad, and deeper; above `ground.snowLine` snow lies whatever the season, and no grass grows.

## Erosion

| Setting | Default | |
|---|---|---|
| `ground.erosion` | 0 (off) | How much is cut away. 1 is natural, 2 is a lot |
| `ground.gullies` | 26 m | How far apart the largest gullies lie |
| `ground.ridges` | 0.6 | How sharp the ground is between them |
| `ground.detail` | 5 | How many sizes of gully there are, each half as large as the one before |

It works on every kind of land but flat, and nothing is simulated. Running water cuts straight down the slope, so the filter lays stripes down
the slope: in each cell of a loose grid a wave whose crests run downhill, the waves of neighbouring cells added so that they join. The result is
gullies with ridges between them. Then it does the same again at half the size, but following the slope of the land as it now is, so the smaller gullies
run into the larger ones; and so on, `detail` times. Because each size follows the last, drainage branches as real drainage does.

What it will not do:

- cut the level middle, where people build; the ground under water, beyond the shore; or land that is nearly flat;
- dig a pit. A place is never cut deeper than the lowest of the ground round it, so water could always run out, and a walker can walk out;
- make a step a walker cannot take where there was none: on ground under 35 degrees less than half a percent of all steps between neighbouring cells become too steep.

A knife's edge in the land, such as the crest of a dune, is worn round by about a third of a metre, so that it does not cross the grid like the teeth of a saw.

There is one ground. The heights are worked out once on a grid (320 cells a side at most, 1.25 m each on small lands), and that grid is what is drawn, what the
physics stands on, and what `heightAt` reads, so all three are the same surface. Beyond the edge (`ground.vista`) the cells double in size from ring to ring, and
gullies too small for the cells are left out; the rings meet corner to corner.

The filter also says, for each place, whether it lies in a bed or on a ridge. That is what the ground is coloured by: beds are dark, wet and full of
rubble or lush grass, ridges are pale and dry, gentle ground is turf, steep ground is rock.

## Water

`ground.water` says whether there is any. With `water.height` at 0 it is the flat sheet that worlds always had.

| Setting | Default | |
|---|---|---|
| `water.height` | 0 m | From trough to crest, of the larger waves. No higher than a seventh of the length, where a wave would break |
| `water.length` | 20 m | From one crest to the next |
| `water.direction` | 57° | Where the wind and the waves go: 0 is towards +z, 90 towards +x |
| `water.chop` | 0.5 | How far crests are drawn together: 0 is a round swell, 1 is sharp |
| `water.foam` | 0.5 | How easily crests break into foam |
| `water.clear` | 6 m | How far one sees into it |
| `water.colour` | deep green | Its colour where it is deep |
| `water.level` | 0 m | Higher or lower than the water usually lies in this land |
| `water.float` | off | Loose things float in still water too. With waves they always do |

| `water.sea` | `plain` | `plain`: the ten waves below. `wind`: all the waves that wind raises over open water (see *The sea that wind raises*) |
| `water.spread` | 0.1 | In a wind's sea: how much its waves come from all sides, 0 to 1 |
| `water.swell`, `water.swellLength`, `water.swellDirection` | 0 m, 90 m, 20° | In a wind's sea: long waves from a storm far away that run through it, how high, how long, and where to |

The studio has a row of buttons that set the first few together, each one step of Undo: Still, Calm (2 cm), Lake (12 cm), Breeze (40 cm), Sea (1.1 m), Storm (3 m); and three seas of the other kind: Long swell, Open sea, Gale.

**One description.** With `water.sea` at `plain`, `waves.js` turns the settings into a table of ten trochoidal waves: each speck of water goes round in a circle, so that crests are sharp and troughs are
broad. The long ones run nearly with the wind, so crests are long and lie across it; only the short ones fan out. Each travels at the speed deep water gives a wave of its length.
The shader raises the surface from that table and `heightAt(x, z, t)` answers from the same table. The first five waves carry the sea on every device and are all that
things float on, so a race is the same race on a phone, on a desktop and in a check with no screen. In a river the water also goes somewhere, and what lies in it goes along. A picture at medium or better draws five more, shorter, a few centimetres high.

### The sea that wind raises

With `water.sea` at `wind` the same height, length, direction, choppiness and foam make another sea (`engine/land/ocean.js`, `swell.js`; ADR-055). Its methods are those of
[NVIDIA WaveWorks](https://github.com/NVIDIA-RTX/WaveWorks) 2.2 (MIT, © 2026 NVIDIA Corporation), written again for a page.

- **Waves.** About 2,300 of them, each as high as a wind over so much open water makes it (the JONSWAP spectrum), spread about the wind as they are at sea. A swell from far away may run through them. `windFor(height, length)` says what wind, over how much water, would raise such a sea.
- **Four squares of water** hold them, each a 64 by 64 sheet that repeats: two large ones turned against each other, so that one does not see them repeat, one for the waves between, one for the small ones. A Fourier transform adds them up twenty times a second; from one to the next it is drawn across.
- **One sea for everybody.** It is worked out by the processor as a function of the time alone. What floats asks the same sheets that the picture is made from, and the two agree to within about a hundredth of the sea's height. So a race is the same race on every device here too.
- **Far off**, where many waves fall into one pixel, smaller copies of the sheets say how the water leans on the whole and how much the leans differ that can no longer be seen. That makes the sheen on the horizon.
- **Foam stays.** Where the water is drawn together too far a crest breaks. That is written down on a sheet about the camera (144 m wide, 96 m on a phone), spreads, and dies away in some seconds, so a crest leaves white lace on the water it has crossed, and the water under it is pale with air.
- In a world with waves that break and are surfed, the sea between them stays plain.

### Wakes and rings

In either kind of sea, boats, swimmers, things that bob and things that fall in make waves (`engine/land/wakes.js`), and those are real: a hull presses on the water and goes on, and what the water does about it is a wake. Its arms stand 19 to 20 degrees to either side, and the waves straight behind are as long as the boat's speed says. They
cross each other, stop at land, and lift what floats. They live on a square of water that goes along with whoever plays (40 m for swimmers, 15 boat's lengths for boats, 192 m at most), and rest while nobody stirs them. A boat does not feel wakes itself, so that how it handles stays as it was tuned. Without a graphics card, and on a surf beach, there are none.

**The surface.** Squares laid out afresh each frame, small near the eye and doubling outwards to the horizon, with corners that always lie on the same places of the world, so
the waves do not swim when the view moves. Waves too small for a square, and then too small for a pixel, are left out, and what they would have done
to the light is added to the roughness instead. That is what keeps the sun's path on the water whole at a distance.
It mirrors the sky and the land beyond it, more the flatter it is seen. Light fades in it by depth, red first. The thin tops of waves glow against the sun. There is foam where a crest folds, along
the shore, and round whatever stands in it.

**What stands in it** (ADR-027). On High and Ultra, where there is a graphics card, everything above the water is drawn a second time each frame, small, as an eye under the
surface sees it looking up (`render/mirror.js`), and the water looks its mirrored rays up in that picture: a boat, a rock, a tree, the pier and whoever stands on it, and the land
itself, which below High is followed over its heights instead. Rough water blurs what it mirrors and breaks it up, as it does the sky. Grass, the sky and things that are seen
through are not in the picture.
Whatever is built in code (rock, wood, posts, hulls) is dark and shining as high as the water runs up it: a hand's breadth by a pond, about the height of its waves in a sea. And
where a swell runs against something fixed that stands in deep water and looks out of it, white water is thrown up at the side the waves come from, about once a wave, with drops
and spray that the wind takes on (`land/strikes.js`, the particle recipe "Wave on rock").

**Things that float.** Each loose thing is taken as a few blocks, and each block is pushed up by the weight of the water it pushes aside. Nobody has to say how anything floats: a pallet lies half under, a barrel lies high, a stone sinks,
a cube of wood lies on its edge. `c.float` (Floats) is for special cases: `ballast` makes a buoy stand up, `moored` gives it a chain, `holds` lets it take in water.

**Boats.** `c.sail` (Sails) makes a hull a boat: the player or a bot steers it with the controls of a car, and it races through gates as a car does. `vehicle:boat` is one ready made. It leans out of a turn, rides the waves by
its length, comes up again when it is turned over, and goes slower into the wind the more `wind` is set to. Its sail is cloth, and fills, shakes and changes sides by the wind over the moving boat.

## Leaving parts out

Each part of the picture can be left out by itself, to see what it does and what it costs. The shader is then made again without it, so it is not paid for either. The land, the waves that things ride on
and the game are the same.

| Flag | What goes when it is false |
|---|---|
| `E.sea.show.waves` | The surface lies flat |
| `E.sea.show.ripples` | The wind's small waves, and with them the glitter |
| `E.sea.show.reflections` | The land in the water, and the second picture where there is one; the sky stays |
| `E.sea.show.refraction` | What lies under water is seen straight (medium and up) |
| `E.sea.show.caustics` | The net of light on the bed (medium and up) |
| `E.sea.show.absorption` | Water is as clear as glass at any depth |
| `E.sea.show.scattering` | The glow in the tops of waves |
| `E.sea.show.foam` | All foam, and boats' wakes |
| `E.land.show.erosion` | Gullies finer than the mesh, and the stuff that beds and ridges are made of |
| `E.land.show.relief` | Stones, turf and cracks close by (not on a phone, which has none) |
| `E.land.show.hillshade` | The shadow of the hills beyond the reach of the sun's shadow maps, on the land and on what stands on it |

Where the engine has switches for its techniques (`E.tech`), a part of the same name follows its switch, and `cloth` holds the sails still.

## What it costs

Counted on "The strait". How long a picture takes on a real graphics card has not been measured yet.

| | Phone and all of WebGL 2 (low) | WebGPU (medium and up) | No graphics card (minimal) |
|---|---|---|---|
| Passes | none added | none added; what has been drawn so far is copied once a frame, its colour and its depth | none |
| Carved ground: look-ups in pictures at each pixel | 7 | 9 | none |
| Water: look-ups in pictures at each pixel | 32 | 41 | none |
| of these for reflections, ripples, foam, caustics | 17, 3, 4, none | 22, 6, 5, 2 | |
| Waves worked out at each corner and each pixel | 5 | 10 | 5, at corners only |
| Triangles of ground | 210,000 | 210,000 | 210,000 |
| Triangles of water, looking along the channel | 47,000 | 182,000 | the sheet's own |
| What stands above the water, drawn a second time for it to mirror (High and Ultra only, ADR-027) | none | 13 to 14 hand-overs more on the strait; on Quayside circuit 84 more (264 to 348) and a fifth more triangles; then the water has 22 look-ups, not 41 | none |
| The ground's corners in graphics memory | 6.4 MB | 6.4 MB | 6.4 MB |
| Pictures in graphics memory | 2.9 MB | 5.0 MB, and the two copies: 25 MB at 1920 by 1080 | 0.6 MB |

(Uncarved ground of that size has 97,000 triangles, each with corners of its own: 11.6 MB.) The four small pictures, 1.1 to 1.3 MB, are kept as long as the page is open; everything else goes with the world.

Carved ground takes 0.3 to 0.7 s to make on a desktop's processor when a world opens or its land is changed; going from editing to playing keeps it.
Asking it for 100,000 heights takes 20 ms on that processor, less than uncarved land takes (143). Sixty floating crates take 0.5 to 0.7 ms a step.

A sea that wind raises costs the processor 0.7 to 1 ms twenty times a second, and the card four small pictures with their copies, three smaller ones and one sheet of foam each frame. A wake costs 1.5 ms twenty times a second (0.4 on a phone, whose square is coarser), and only while the water is stirred. Measured on the processor of a small server; on a real phone or graphics card it has not been measured. Drawn in software, where every sum counts, a picture of the strait takes 17 to 24 % longer than with the plain sea at a phone's settings, and 3 to 10 % at medium.

A graphics card may allow no more than 16 pictures for one surface. There the far hills lay no shadow beyond the reach of the sun's own, and while somebody stirs the water the second, mirrored picture is left out; and carved land goes without a light it has learnt (`E.tight`).

## Checked by

| | |
|---|---|
| `node tests/erosion.test.mjs` | Off is as before to the last bit; gullies run downhill and collect; one ground for picture, physics and `heightAt`; no steps a walker cannot take |
| `node tests/water.test.mjs` | The shader's numbers against the processor's; heights as asked; what floats, how deep; boats; a race with no screen; a river carries things along |
| `node tests/shaders.test.mjs` | Every shader builds, whole and without each part, with the second picture and without; how much it looks up; the sea's squares meet corner to corner; what is left when a world goes. (three.js draws to a device that only listens: no graphics card is needed) |
| `node tests/mirror.test.mjs` | The eye under the water sees a thing where the camera sees its image; its picture begins at the surface and holds nothing from under it; a place found in the picture is found again in the world |
| `node tests/strikes.test.mjs` | Where the waves meet a thing; when one has arrived; a rock in a sea is struck about once a wave, never twice within a breath, not in a calm, not far from the camera |
| `water_test.mjs` (tests/browser) | In a real page: no second picture on WebGL 2; on WebGPU at High it is drawn, holds the land and the pier, and the water finds them in it; off by its switch and at Medium; rocks are struck and spray is thrown |

## Whose ideas

None of the code is anybody else's; the ideas are.

- Stripes that follow the slope, added size by size: Clay John's eroded terrain noise, made better by Fewes and by Rune Skovbo Johansen.
- Waves in which every speck goes round a circle: Franz Josef von Gerstner, 1802.
- How high the waves are that a wind raises: Willard Pierson and Lionel Moskowitz, 1964.
- How steep the ripples between them are: Charles Cox and Walter Munk, who measured it from photographs of the sun's glitter in 1954.
- Squares of doubling size whose corners slide into place: Filip Strugar's continuous levels of detail.
- Adding what is lost of a surface's slopes to its roughness: Marc Olano and Dan Baker.
- Cloth as points held together by threads of fixed length: Thomas Jakobsen.
- A mirror's picture that begins at the mirror, by laying the first plane of the eye's view on it: Eric Lengyel, 2005. Drawing what a flat mirror shows from behind it is older than anyone can name.
- That Arcadia's water should mirror what stands in it and do something where it meets rock was seen in "Last Light", a kayak game on its maker's page, which was sent for review. It shows no licence and no source; only that these things are worth having was taken from it.
- What floats: Archimedes.

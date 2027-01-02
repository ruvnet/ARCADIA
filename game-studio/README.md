<p align="center"><img src="docs/images/banner.svg" alt="Arcadia: a 3D game studio in a web page. Build by hand, or ask Claude. Play it. Publish it." width="100%"></p>

<p align="center">
<b><a href="#start">Start</a></b> ·
<b><a href="#what-you-can-play">Worlds</a></b> ·
<b><a href="#the-studio">The studio</a></b> ·
<b><a href="#how-it-works">How it works</a></b> ·
<b><a href="#publish-a-game">Publish</a></b> ·
<b><a href="#for-agents">Agents</a></b> ·
<b><a href="docs/README.md">All guides</a></b>
</p>

Arcadia makes 3D games in a browser, on a phone as well as on a computer. A game is one JSON document, called a world. You change it
by hand or by chatting with Claude, an engine plays it, and **Publish** turns it into a game of its own.

![The studio with a riverside village open: the scene and the shelf on the left, the world in the middle, its settings and the chat on the right](docs/images/studio.jpg)

## Start

```
git clone https://github.com/ruvnet/arcadia.git
cd arcadia/game-studio
python3 -m http.server 8000
```

Open `http://127.0.0.1:8000/studio.html`. Nothing is installed and nothing is built: three.js, the physics and all models are in the
folder (about 300 MB). Any static web server does.

The studio opens with a tour. **World** lists the ready worlds, **Play** plays the one that is open, and **Find** finds any tool or setting by name.

<details>
<summary><b>Things you can put in the address</b></summary>

| Address | What it does |
|---|---|
| `?game=pass` | Opens one world as a game by itself |
| `?q=low`, `medium`, `high`, `ultra` | How fine the picture is |
| `?gl` | Uses WebGL 2 even where there is WebGPU |
| `?forms=binary` | Takes baked places from GLB and KTX2 files |
| `?cloud=http://127.0.0.1:8787` | Connects to the local server ([HOSTING.md](docs/HOSTING.md)); only on your own machine |

If something will not load, **World → This page** shows what went wrong, with a button that copies it.

</details>

## What you can play

50 worlds come with it: 44 games and six places to build in. Each can be opened, played, taken apart and changed. Some of them:

| | | |
|:---:|:---:|:---:|
| <img src="assets/wide/hamlet.jpg" alt="Kawabe hamlet" width="270"><br>**Kawabe hamlet**<br>A quest in a riverside village | <img src="assets/wide/alley.jpg" alt="The alley" width="270"><br>**The alley**<br>A misty lane at dawn | <img src="assets/wide/kawabe.jpg" alt="Kawabe" width="270"><br>**Kawabe**<br>Twelve people with days of their own |
| <img src="assets/wide/pass.jpg" alt="Fernholt Pass" width="270"><br>**Fernholt Pass**<br>Racing on a mountain road | <img src="assets/wide/reef.jpg" alt="Glass reef" width="270"><br>**Glass reef**<br>Surfing a hollow wave | <img src="assets/wide/powder.jpg" alt="First chair" width="270"><br>**First chair**<br>Snowboard tricks in new snow |
| <img src="assets/wide/warm.jpg" alt="Leaf fall" width="270"><br>**Leaf fall**<br>A hang glider over autumn woods | <img src="assets/wide/deep.jpg" alt="One breath" width="270"><br>**One breath**<br>Diving for pearls | <img src="assets/wide/drift.jpg" alt="Driftstone" width="270"><br>**Driftstone**<br>Islands made of nothing but maths |
| <img src="assets/wide/night.jpg" alt="The long night" width="270"><br>**The long night**<br>Three waves come for the shrine | <img src="assets/wide/lifeboat.jpg" alt="Lifeboat" width="270"><br>**Lifeboat**<br>A rescue in a gale | <img src="assets/wide/flat.jpg" alt="The flat" width="270"><br>**The flat**<br>A fetch quest in an open doll's house |

<details>
<summary><b>All 50, by kind</b></summary>

**Adventure**

| World | In the address | What it is |
|---|---|---|
| Kawabe hamlet | `?game=hamlet` | The riverside village Arcadia grew out of. |
| Kawabe | `?game=kawabe` | A river valley where the year has stood still, and twelve people who live there and think for themselves. |
| The alley | `?game=alley` | A misty village lane at dawn, built and lit beforehand: baked light, lanterns, a camera at the shoulder. |
| Under the cherries | `?game=grove` | A river valley in the week the cherries fall: every tree in it is grown, and no two along the path are alike. |
| The overlook | `?game=overlook` | A spur high on a mountainside in late light: hills in a sea of cloud, a walled town on the plain, ranges to the horizon. |
| The koi garden | `?game=koi` | First light in a tea garden: koi, a waterfall, petals, mist in the bamboo. |
| The tea house | `?game=teahouse` | You are asked to tea: down a lane of townhouses, over a red bridge, through a garden gate. |
| The high pasture | `?game=pasture` | Tall summer grass that parts as you walk, a mown path to a hut, a stream. |
| The flat | `?game=flat` | The top floor of an old town block on the day of a move, cut open like a model and lit by a low sun. |
| The light in the window | `?game=snowed` | A winter’s night, new snow a hand deep, and a house with its lamp left on. |
| The arboretum | `?game=arboretum` | Sixteen trees in a park, each grown from a page of numbers by the way of EZ-Tree. |
| Driftstone | `?game=drift` | Five islands in the air with bridges between them, and no mesh in any of it: the ground is a page of maths. |
| The hall without end | `?game=endless` | A floor, a column and a hole in the roof, each said once and repeated for ever. |
| The gatekeeper | `?game=keeper` | A keeper, a riddle and a gate. |
| Lock and key | `?game=lock` | A plate that opens a door, a knot of thorn that has swallowed a key, a gate that wants it. |
| One breath | `?game=deep` | A low island with a reef round it, and nine pearls on the sea’s bed. |
| Tumbledown | `?game=tumble` | A village street that is one long stair, and everything carried up it is coming down again. |

**Surf**

| World | In the address | What it is |
|---|---|---|
| First light | `?game=surf` | Surf a bay under a headland as the sun comes up behind the waves. |
| The long point | `?game=point` | A long wave that peels from the end of a headland right across the bay, late in the afternoon. |
| Glass reef | `?game=reef` | A short, fast, hollow wave over a reef, at noon, in water you can see the bottom through. |
| Town beach | `?game=town` | Two peaks that break both ways before a seafront, and four others out there with you. |
| Spray cove | `?game=cove` | A ski of your own, and a cove with waves standing up across it. |
| Thunder bank | `?game=bank` | Waves as high as a house, far out over a bank on a cold bright morning, and a ski to tow you in: nobody paddles into these. |
| Last light | `?game=dusk` | Low, slow rollers as the sun goes down behind the land, a long board, and a fire on the beach. |

**Snow and air**

| World | In the address | What it is |
|---|---|---|
| First chair | `?game=powder` | Down a mountain in new snow on a board: kickers, rails, turns, grabs and flips, named and counted as they run together. |
| Let go | `?game=outrun` | A loaded face, one way down, and the whole of it lets go behind you. |
| Leaf fall | `?game=warm` | An autumn mountain and a wing to hang beneath. |

**Drive, sail, fly, ride**

| World | In the address | What it is |
|---|---|---|
| Fernholt Pass | `?game=pass` | A mountain road under old trees: two lanes, steel rails close by, broken sunlight on the asphalt and mist in the gorge. |
| Kestrel Ridge | `?game=kestrel` | Two kilometres of road through the hills, six cars to choose from and set up, and twelve things to drive for: licence tests, races, lap times against your own ghost, a drift and a championship. |
| Saltmarsh | `?game=saltmarsh` | The second circuit: fast and flat between lagoons in the evening, with a straight of half a kilometre, a banked bend that never seems to end, and eleven things to drive for. |
| Quayside circuit | `?game=circuit` | Three laps round a quay against three other cars. |
| The long road | `?game=longroad` | Five letters, five gates, three and a half kilometres: fields, a river, woods, a pass, and the light is going. |
| Island rings | `?game=rings` | A seaplane and eleven rings: up a channel between cliffs, round the head of an island, and home over its hills. |
| The strait | `?game=strait` | Sail a small boat round a channel between two islands, through the gates and past the rocks, against two others. |
| Lifeboat | `?game=lifeboat` | A gale, a ship on the rocks, and her people in five rafts on the far side of an island. |
| The paddock | `?game=paddock` | A bay horse, a ring with six low fences and a clock. |

**Fight**

| World | In the address | What it is |
|---|---|---|
| The toll | `?game=toll` | Three people hold a misty lane at dawn, and want paying. |
| The mat | `?game=mat` | Three rounds of hands and feet in a practice yard at dusk. |
| The long night | `?game=night` | Three waves come for the shrine on a clock. |
| Meadow ring | `?game=arena` | Last one standing: seven round an old watch post in the hills, a wall of light that closes in, farmsteads to hide in, and walls you raise yourself. |

**Build, throw, run and play music**

| World | In the address | What it is |
|---|---|---|
| Kawabe settlement | `?game=settle` | A house, a field and four people in a river valley. |
| Yard sling | `?game=sling` | A sling in a farmyard, eight throws, and stacks of real cartons, crates and tyres with cones on top. |
| Dockside dash | `?game=dash` | A side-on run along container tops, out on a harbour mole: gaps, lifts, spikes, a still one, a flag. |
| Festival night | `?game=festival` | A game made of music. |

**Places to build in**

| World | In the address | What it is |
|---|---|---|
| The yard | `?game=yard` | A loading yard at the edge of a meadow. |
| The depot | `?game=depot` | Racks of cartons, ladders, lockers, a place to sit: every model in it is one of NVIDIA’s, at its true size and weight. |
| The workshop | `?game=workshop` | Fourteen things modelled from simple shapes: a crate, a rocket, a fox, a car. |
| The sample room | `?game=samples` | Twelve materials put together from blocks, on walls, balls and steps. |
| Empty meadow | `?game=meadow` | Grass, trees and a wayfarer. |
| Bare slab | `?game=slab` | A concrete slab in a meadow: a clean floor to build on. |

</details>

## The studio

### Lifelike people

Sculpt a face and a body, dress them, give them armour and filmed moves. Hair can come from a 3D model of a head. Eyes look about,
blink, and come back to you. ([LIFELIKE.md](docs/LIFELIKE.md), [HAIR.md](docs/HAIR.md))

![The character designer on its Hair page: a lifelike person with a brown bob that came from a model](docs/images/people.jpg)

<p align="center"><img src="docs/images/eyes.jpg" alt="The same eyes four times: ahead, aside, half shut and shut" width="70%"></p>

### Ask Claude

Say what you want changed. Claude edits through the same commands as you, so **Undo** takes its work back, and each result is checked
by simulation. Chat works where the page runs inside Claude; everything else works anywhere.

![The chat has stacked three crates and says that all loose things stay where they were put](docs/images/chat.jpg)

<sub>This picture was taken with a stand-in for Claude that the tests use.</sub>

### Materials from blocks

Put a surface together from noise, bricks, warps and colour ramps, and see it on the thing at once. Material Maker files open too. ([BLOCKS.md](docs/BLOCKS.md))

![A brick wall as a graph of blocks, with its picture at the top right](docs/images/blocks.jpg)

### Landscapes

Land without an end: mountains, rivers that run downhill, lakes, coasts, and what grows there, from meadow and forest to jungle and bamboo. Say what it
should be and Claude shapes it, or use the sliders, or draw a river with your finger. Then walk in it, fly over it, film it, and press **Play in it**: it is a
world in the studio, with lakes to swim in. ([LANDSCAPES.md](docs/LANDSCAPES.md))

![Four lands: wooded islands, high mountains with a lake, autumn lakes, and a misty bamboo valley](docs/images/four-lands.jpg)

It goes out as a height map for Unity, Unreal or Godot, and to Blender with all its trees:

![A river valley from Landscapes, drawn by Blender with no window](docs/images/land-blender.jpg)

### The Water Lab

A room of its own for water: a sea that a wind raises, a wave that breaks, and a glass wave tank. Measure it, film it (MP4, up to 4K), then
press **Use this water** and it is in your game. It goes to Blender too, as a surface that moves. ([WATER_LAB.md](docs/WATER_LAB.md))

![A hollow wave breaking in the Water Lab, with its height at the pole drawn below it](docs/images/water-lab.jpg)

### On a phone

The whole studio is there: building, finding, playing. Games have touch controls of their own, and take a game controller by USB or Bluetooth. ([SCREEN.md](docs/SCREEN.md), [CONTROLLERS.md](docs/CONTROLLERS.md))

![Five phones: building, the list of tools, and three games being played](docs/images/phones.jpg)

### And the rest

| To make | There is | Guide |
|---|---|---|
| Land and weather | Carved hills, rivers, a sea that wind raises, seasons, snow, clouds, a country to the horizon | [LAND](docs/LAND.md) · [COUNTRY](docs/COUNTRY.md) · [SKY](docs/SKY.md) |
| Things that grow | Trees grown from a seed, meadows of real blades | [TREES](docs/TREES.md) · [GRASS](docs/GRASS.md) |
| Buildings and models | Streets by rules, a modeler, shapes made of maths, Poly Haven | [BUILDINGS](docs/BUILDINGS.md) · [MATHS](docs/MATHS.md) · [HAVEN](docs/HAVEN.md) |
| Cars and races | Tyres that slip and wear, a garage, licence tests, replays | [DRIVING](docs/DRIVING.md) · [RACING](docs/RACING.md) |
| Waves, snow and air | Surfing, a ski, snowboards, avalanches, hang gliders | [SURF](docs/SURF.md) · [SNOW](docs/SNOW.md) |
| Sound | Music that writes itself, MIDI, games played in time | [MUSIC](docs/MUSIC.md) |
| Company | People with a day of their own, and friends in the same game | [VILLAGE](docs/VILLAGE.md) · [TOGETHER](docs/TOGETHER.md) |

## How it works

<p align="center"><img src="docs/images/how-it-works.svg" alt="You, Claude in chat and your agents use one set of commands. They change the world, one JSON document. The engine plays it, and Publish sends it out." width="88%"></p>

- **One document.** Everything about a game is in its world file. [WORLD.md](docs/WORLD.md) lists every setting.
- **One way to change it.** Panels, chat and agents all send the same commands. Each is checked before it is done, and can be undone.
- **Many kinds of device.** WebGPU where there is one, WebGL 2 where there is not, and a lighter picture for phones and for computers without a graphics card. ([PICTURE.md](docs/PICTURE.md))

## Publish a game

<p align="center"><img src="docs/images/publish.svg" alt="Three steps: the game, is it ready, where to. Then any web host, claude.ai, or an app." width="88%"></p>

**Publish**, in the bar, does it in the page. The same from a command line:

```
node tools/build_web.mjs out --game world.json   # one game by itself, with only what it uses
node tools/build_web.mjs                         # dist/web: the whole studio, installable, offline
```

[PUBLISHING.md](docs/PUBLISHING.md) has the whole of it, and [SHIPPING.md](docs/SHIPPING.md) the desktop and phone projects.

## For agents

An MCP server lets an agent start a world, change it, play it with no screen, and build it. It is plain Node 22 and installs nothing.

```
claude mcp add arcadia -- node /path/to/arcadia/game-studio/tools/mcp/stdio.mjs --dir /path/to/worlds
```

64 tools, with resources and prompts: [MCP.md](docs/MCP.md). Make a landscape from a sentence, set up a sea and read it, or take a world into **Blender with no window**: a picture,
a film, a `.blend`, a `.glb`. (Blender is not part of this; the tools find yours, or `pip install bpy`.)

![A gale from the Water Lab and the studio's yard, both drawn by Blender with no window](docs/images/blender.jpg)

## What is where

| Folder | What it holds |
|---|---|
| [`engine/`](engine) | The runtime: world file and commands, drawing, physics, people, animals, sound, and the game itself |
| [`studio/`](studio) | The editor: panels, designers, chat, lessons, publishing |
| [`games/`](games) | The ready worlds |
| [`assets/`](assets) | Models, surfaces, baked places and pictures. Whose they are: [`LICENCES.md`](assets/LICENCES.md) |
| [`tools/`](tools) | Builders, checks, bots that play the games, the MCP server, the asset pipeline |
| [`cloud/`](cloud) | A multi-tenant server for Cloudflare. Local only; nothing is deployed |
| [`platform/`](platform) | The installable web build, and first drafts for Electron, Tauri and Capacitor |
| [`tests/`](tests) | 107 suites that need no screen, and 76 that drive a real page in `tests/browser/` |
| [`docs/`](docs/README.md) | The guides, and why things are built as they are |

## Check it

```
node tools/syntax.mjs                                   # every module parses, every import exists
for f in tests/*.test.mjs; do node "$f" || break; done  # the engine's tests
node tools/playtest.mjs hamlet                          # a bot plays a world through
cd cloud && npm install && npm test                     # the server's tests, in a local Workers runtime
```

The browser suites need `puppeteer-core` and a Chrome with WebGPU: [tests/browser/README.md](tests/browser/README.md).

## What has not been tried

This is **alpha 36**. What each release added is in [CHANGES.md](docs/CHANGES.md).

Everything was checked in headless Chrome with a software renderer. Its maker, Claude, has not tried it on a real phone, in Safari, or on
a graphics card, and nobody has listened to its sound in those checks (it is measured). Nothing has been deployed to Cloudflare, and the
desktop and phone apps have never been built.

## Whose work this stands on

| What | From | Terms |
|---|---|---|
| Most models | NVIDIA SimReady Assets (`nvidia/simready-assets` on Hugging Face), © NVIDIA Corporation. Converted and simplified; [ASSETS.md](docs/ASSETS.md) lists each | CC BY 4.0 |
| Lifelike people | The open character kit of [Kawabe](https://github.com/ruvnet/kawabe), © 2026 rUv, on Meta's Momentum Human Rig | MIT, Apache 2.0 |
| Drawing | three.js | MIT |
| Physics | Rapier by Dimforge; Jolt Physics | Apache 2.0; MIT |
| Trees and blocks | [EZ-Tree](https://github.com/dgreenheck/ez-tree); [Material Maker](https://github.com/RodZill4/material-maker) | MIT |
| The sea that wind raises, and wakes: its methods | [NVIDIA WaveWorks](https://github.com/NVIDIA-RTX/WaveWorks) | MIT |
| Hair; ideas for eyes and skin | [mesh-2-hair](https://github.com/vibegameengine/mesh-2-hair); [charbaby](https://github.com/directed-games/charbaby) | MIT |
| The car that learns | ruv-FANN | in `vendor/ruv-fann` |
| Surfaces and skies you bring in | Powered by [Poly Haven](https://polyhaven.com) | CC0 |
| Distance formulas | Inigo Quilez | |

Each library lies in [`vendor/`](vendor) with its licence. The credits in `assets/manifest.json` go with any game made from these models; **Publish** writes them for you.

Arcadia's own code in this folder has no licence of its own yet: that choice is its owner's.

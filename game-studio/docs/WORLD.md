# The world file

Written by `node tools/world_doc.mjs` from the tables the studio and the game themselves read. Do not edit by hand.

A game in Arcadia is one JSON document, `arcadia.world/1`. The studio edits it, chat edits it, the game plays it, and the server keeps
it. Nothing else is saved: there is no script in a world, only things, their settings and their behaviours. A world that does not
fit what is written here is mended when it is opened (`repair` in `engine/world.js`), and what was wrong is said.

## Its shape

```json
{ "format": "arcadia.world/1",
  "meta": { "name": "A name", "notes": "" },
  "settings": { "hour": 10.4, "game": { "goal": "none" }, "...": "see Settings" },
  "models": { "...": "things modelled in the studio, by id" },
  "characters": { "...": "people designed in the studio, by id; one with "lifelike" stands as a lifelike body shaped by sliders (docs/LIFELIKE.md)" },
  "materials": { "...": "what things here are made of, by id" },
  "score": { "...": "music written down, if the world has any: docs/MUSIC.md" },
  "entities": { "e1": { "id": "e1", "kind": "asset:pallet", "name": "Pallet", "pos": [0, 0, 0], "rot": [0, 0, 0], "scale": 1, "body": "dynamic", "hidden": false, "p": {}, "c": {} } },
  "order": ["e1"] }
```

Metres; y is up; the ground is y = 0. `pos` is where the middle of a thing's base sits. `rot` is pitch, yaw and roll in degrees
(yaw 0 faces +z). `body` is `dynamic` (falls, can be pushed), `fixed` (solid, never moves) or `none` (nothing collides with it).
`p` holds the settings of its kind; `c` holds its behaviours. A thing with `hidden` true is not drawn in the editor and is in no game,
unless something in the game brings it (see Behaviours): then it waits, and appears when it is brought.

## Changing it

Every change, by hand, by chat or by a test, is a list of commands that succeed or fail together and can be undone as one step:

```json
{ "op": "add", "entity": { "kind": "item:coin", "pos": [2, 0, -3], "name": "Coin" } }
{ "op": "set", "id": "e12", "path": "pos" | "rot" | "scale" | "name" | "body" | "hidden" | "p.<setting>" | "c.<behaviour>" | "c.<behaviour>.<setting>", "value": ... }
{ "op": "set", "id": "world", "path": "settings.<path>", "value": ... }
{ "op": "set", "id": "world", "path": "groom", "value": { "do": "mow", "along": [[x, z], [x, z]], "wide": 2 } }        (one stroke over the grass, or null: docs/GRASS.md)
{ "op": "set", "id": "world", "path": "score" | "score.bpm" | "score.name" | "score.parts.<n>.voice" | "score.parts.<n>.gain" | "score.parts.<n>.when" | "score.parts.<n>", "value": ... }        (music written down, whole or in part; null takes the score or a part away; when: a part that comes and goes with the game: docs/MUSIC.md)
{ "op": "remove", "id": "e12" }
{ "op": "order", "id": "e12", "index": 0 }        (where it stands in the scene list)
```

A behaviour set to `null` is taken off.

## Settings

195 of them. `settings.game` is what makes a world a game.

### The world itself

| Path | What it is | May be | Starts as |
|---|---|---|---|
| `settings.hour` | Time of day | a number from 0 to 24 h | 10.4 |
| `settings.gravity` | Gravity | a number from -40 to 0 m/s² | -9.81 |
| `settings.world.reach` | Reach | a number from 0 to 2000 m | 0 |
| `settings.world.source` | Country made by rules | `none`, `long road`, `landscape` | "none" |
| `settings.world.seed` | Number it begins from | a whole number from 0 to 9999 | 1 |
| `settings.world.land` | What the landscape is made from | text, up to 200000 characters | (empty) |
| `settings.world.clock` | Day goes on, a minute | a number from 0 to 120 min | 0 |

### `physics.`

| Path | What it is | May be | Starts as |
|---|---|---|---|
| `settings.physics.engine` | Physics | `rapier`, `jolt` | "rapier" |

### `look.`

| Path | What it is | May be | Starts as |
|---|---|---|---|
| `settings.look.fog` | Fog | a number from 0 to 0.05 | 0.0052 |
| `settings.look.dof` | Tilt-shift blur | a number from 0 to 5 | 0.9 |
| `settings.look.bloom` | Bloom | a number from 0 to 2 | 0.55 |
| `settings.look.autumn` | Autumn | a number from 0 to 1 | 0 |
| `settings.look.weather` | Weather | `clear`, `rain`, `snow`, `petals`, `leaves`, `fireflies`, `ash` | "clear" |
| `settings.look.weatherAmount` | How much of it | a number from 0 to 1 | 0.5 |
| `settings.look.snow` | Snow | a number from 0 to 1 | 0 |
| `settings.look.living` | Glowing water at night | a number from 0 to 1 | 0 |
| `settings.look.blossom` | Blossom | a number from 0 to 1 | 1 |
| `settings.look.mist` | Low mist | a number from 0 to 0.6 | 0 |
| `settings.look.mistTop` | Mist height | a number from 0.3 to 200 m | 3 |
| `settings.look.mistBase` | Mist lies from | a number from -400 to 400 m | 0 |
| `settings.look.mistWide` | Mist billows | a number from 1 to 800 m | 5.3 |
| `settings.look.ranges` | Far ranges | a number from 0 to 2 | 0 |
| `settings.look.sunHaze` | Glow towards the sun | a number from 0 to 3 | 0 |
| `settings.look.shadowFar` | Shadows drawn as far as (0: by the camera) | a number from 0 to 120 m | 0 |
| `settings.look.hazeHigh` | Haze stands high | a number from 0 to 1 | 0 |
| `settings.look.hazeLight` | Haze brightness | a number from 0.3 to 3 | 1 |
| `settings.look.style` | Style | `plain`, `film`, `traced`, `painted`, `comic`, `inkwash`, `sketch`, `noir` | "plain" |
| `settings.look.styleAmount` | How much of it | a number from 0 to 1 | 1 |
| `settings.look.clouds` | Cloud cover | a number from 0 to 1 | 0.38 |
| `settings.look.wind` | Wind | a number from 0 to 3 | 1 |
| `settings.look.mistDrift` | Mist drift | a number from 0 to 1 | 0.5 |
| `settings.look.phone` | At most on a phone | a number from 0 to 1000 k | 0 |
| `settings.look.reach` | Drawn up to | a number from 0 to 2000 m | 0 |
| `settings.look.sky` | Light | `clock`, `air`, `set`, `photo` | "clock" |
| `settings.look.skyTurn` | Turn the sky | a number from 0 to 360 ° | 0 |
| `settings.look.airAmount` | Air | a number from 0 to 4 | 1 |
| `settings.look.airHaze` | Haze | a number from 0 to 60 | 1 |
| `settings.look.airOzone` | Ozone | a number from 0 to 4 | 1 |
| `settings.look.airGround` | Light off the ground | a number from 0 to 1 | 0.3 |
| `settings.look.airFar` | Distance is felt | a number from 0 to 20 | 3 |
| `settings.look.airSun` | Size of the sun | a number from 0.25 to 12 | 1 |
| `settings.look.airTint` | Colour of the air | three numbers from 0 to 1: red, green, blue | [0.456, 0.672, 1] |
| `settings.look.airDust` | Colour of the haze | three numbers from 0 to 1: red, green, blue | [1, 1, 1] |
| `settings.look.skyLight` | Sky light | a number from 0 to 4 | 1 |
| `settings.look.keyLight` | Key light | a number from 0 to 4 | 1 |
| `settings.look.lampLight` | Lantern light | a number from 0 to 4 | 1 |
| `settings.look.learned` | Learned light | a number from 0 to 1 | 1 |
| `settings.look.nights` | Nights one can see in | a number from 0 to 2 | 0 |
| `settings.look.tone` | Film | `neutral`, `agx`, `aces` | "neutral" |
| `settings.look.exposure` | Exposure | a number from 0.1 to 8 | 1 |
| `settings.look.contrast` | Contrast | a number from 0.5 to 1.6 | 1 |
| `settings.look.saturation` | Saturation | a number from 0 to 1.8 | 1 |
| `settings.look.warmth` | Warmth | a number from -1 to 1 | 0 |
| `settings.look.vignette` | Vignette | a number from 0 to 1 | 0.22 |
| `settings.look.lens` | Old glass | a number from 0 to 1 | 0 |
| `settings.look.halation` | Red glow of film | a number from 0 to 1 | 0 |
| `settings.look.hand` | Held in the hand | a number from 0 to 1 | 0 |
| `settings.look.grain` | Grain | a number from 0 to 0.1 | 0.012 |
| `settings.look.split` | Cool shadows, warm lights | a number from -1 to 1 | 0 |
| `settings.look.shafts` | Light shafts in mist | a number from 0 to 2 | 0 |
| `settings.look.tint` | Tint | a number from -1 to 1 | 0 |
| `settings.look.vibrance` | Vibrance | a number from -1 to 1 | 0 |
| `settings.look.fade` | Faded blacks | a number from 0 to 0.4 | 0 |
| `settings.look.lift` | Shadows | three numbers from 0 to 1: red, green, blue | [0.5, 0.5, 0.5] |
| `settings.look.gamma` | Midtones | three numbers from 0 to 1: red, green, blue | [0.5, 0.5, 0.5] |
| `settings.look.gain` | Highlights | three numbers from 0 to 1: red, green, blue | [0.5, 0.5, 0.5] |
| `settings.look.lut` | Colour table | text, up to 32 characters | (empty) |
| `settings.look.lutMix` | Strength of the table | a number from 0 to 1 | 1 |
| `settings.look.canopy` | Trees in the paint | a number from 0 to 1 | 0 |
| `settings.look.motion` | Motion blur | a number from 0 to 1 | 0 |
| `settings.look.petals` | Falling petals | a number from 0 to 3 | 1 |
| `settings.look.grass` | Grass drawn as | `tufts`, `blades` | "tufts" |
| `settings.look.trees` | Trees drawn as | `simple`, `grown` | "simple" |

### `cloud.`

| Path | What it is | May be | Starts as |
|---|---|---|---|
| `settings.cloud.on` | Clouds | true or false | false |
| `settings.cloud.kind` | Kind | `fair`, `deck`, `towering`, `storm` | "fair" |
| `settings.cloud.cover` | Cover | a number from 0 to 1 | 0.4 |
| `settings.cloud.base` | Base | a number from 50 to 6000 m | 900 |
| `settings.cloud.thickness` | Thickness | a number from 50 to 6000 m | 700 |
| `settings.cloud.density` | Density | a number from 0.1 to 4 | 1 |
| `settings.cloud.detail` | Detail | a number from 0 to 1 | 0.6 |
| `settings.cloud.high` | High thin cloud | a number from 0 to 1 | 0.25 |
| `settings.cloud.speed` | Speed | a number from 0 to 60 m/s | 8 |
| `settings.cloud.direction` | Moving towards | a number from 0 to 360 ° | 60 |
| `settings.cloud.shadow` | Shadow on the land | a number from 0 to 1 | 0.8 |

### `ground.`

| Path | What it is | May be | Starts as |
|---|---|---|---|
| `settings.ground.type` | Ground | `meadow`, `concrete`, `sand`, `snow`, `none` | "meadow" |
| `settings.ground.size` | Ground size | a number from 20 to 2000 m | 240 |
| `settings.ground.vista` | Land beyond the edge | a number from 0 to 2000 m | 0 |
| `settings.ground.soft` | Gives way like | `none`, `snow`, `sand`, `clay`, `mud` | "none" |
| `settings.ground.softDeep` | How deep (0: as usual) | a number from 0 to 40 cm | 0 |
| `settings.ground.surface` | Made of | text, up to 40 characters | (empty) |
| `settings.ground.grass` | Grass tufts | a whole number from 0 to 60000 | 26000 |
| `settings.ground.grassTall` | Grass height | a number from 0.2 to 2.5 | 1 |
| `settings.ground.mix` | What grows | `meadow`, `lawn`, `pasture`, `steppe`, `dune`, `marsh`, `reed`, `rice`, `wheat`, `wood`, `alpine`, `bare` | "meadow" |
| `settings.ground.season` | Season of the grass | `spring`, `summer`, `autumn`, `winter` | "summer" |
| `settings.ground.drought` | Drought | a number from 0 to 1 | 0 |
| `settings.ground.land` | Land | `flat`, `hills`, `valley`, `island`, `dunes`, `peaks`, `overlook`, `strait`, `coast`, `bay`, `slope`, `reef` | "flat" |
| `settings.ground.relief` | Relief | a number from 0 to 120 m | 6 |
| `settings.ground.scale` | Feature size | a number from 10 to 600 m | 60 |
| `settings.ground.level` | Level middle | a number from 0 to 400 m | 14 |
| `settings.ground.deep` | Sea deep far out | a number from 3 to 30 m | 7.5 |
| `settings.ground.seed` | Seed | a whole number from 0 to 9999 | 1 |
| `settings.ground.water` | Water | true or false | false |
| `settings.ground.shape` | Shaped by hand | text, up to 3200 characters (several lines) | (empty) |
| `settings.ground.river` | Breadth of the river | a number from 0.5 to 4 | 1 |
| `settings.ground.snowLine` | Snow lies above | a number from 0 to 400 m | 0 |
| `settings.ground.erosion` | Erosion | a number from 0 to 2 | 0 |
| `settings.ground.gullies` | Gullies apart | a number from 6 to 160 m | 26 |
| `settings.ground.ridges` | Sharp ridges | a number from 0 to 1 | 0.6 |
| `settings.ground.detail` | Sizes of gully | a whole number from 1 to 7 | 5 |

### `water.`

| Path | What it is | May be | Starts as |
|---|---|---|---|
| `settings.water.height` | Wave height | a number from 0 to 6 m | 0 |
| `settings.water.length` | Wave length | a number from 1 to 160 m | 20 |
| `settings.water.direction` | Wind towards | a number from 0 to 360 ° | 57 |
| `settings.water.chop` | Choppiness | a number from 0 to 1 | 0.5 |
| `settings.water.foam` | Foam | a number from 0 to 2 | 0.5 |
| `settings.water.clear` | Clear to | a number from 0.3 to 40 m | 6 |
| `settings.water.sea` | Kind of sea | `plain`, `wind` | "plain" |
| `settings.water.spread` | Waves from all sides | a number from 0 to 1 | 0.1 |
| `settings.water.swell` | Swell height | a number from 0 to 6 m | 0 |
| `settings.water.swellLength` | Swell length | a number from 10 to 300 m | 90 |
| `settings.water.swellDirection` | Swell towards | a number from 0 to 360 ° | 20 |
| `settings.water.colour` | Deep colour | three numbers from 0 to 1: red, green, blue | [0.07, 0.25, 0.27] |
| `settings.water.level` | Water level | a number from -100 to 100 m | 0 |
| `settings.water.float` | Things float | true or false | false |

### `camera.`

| Path | What it is | May be | Starts as |
|---|---|---|---|
| `settings.camera.dist` | Camera distance | a number from 1.6 to 60 m | 8.6 |
| `settings.camera.pitch` | Camera pitch | a number from 8 to 75 ° | 26 |
| `settings.camera.yaw` | Camera yaw | a number from -360 to 360 ° | 24 |
| `settings.camera.fov` | Field of view | a number from 12 to 70 ° | 34 |
| `settings.camera.mode` | Camera | `follow`, `side`, `chase`, `top`, `shoulder`, `iso` | "follow" |
| `settings.camera.card` | View on its first card | text, up to 90 characters | (empty) |

### `game.`

| Path | What it is | May be | Starts as |
|---|---|---|---|
| `settings.game.goal` | Goal | `none`, `collect`, `reach`, `clear`, `survive`, `race`, `heat`, `session`, `quest`, `grow`, `song` | "none" |
| `settings.game.target` | Target | a whole number from 0 to 1000000 | 0 |
| `settings.game.time` | Time limit | a number from 0 to 3600 s | 0 |
| `settings.game.lives` | Lives | a whole number from 0 to 99 | 0 |
| `settings.game.turns` | Fights in turns | true or false | false |
| `settings.game.balance` | Balance and finishing strokes | true or false | false |
| `settings.game.saves` | Goes on where it was left | true or false | false |
| `settings.game.clock` | A race’s clock starts | `at once`, `at the first gate` | "at once" |
| `settings.game.title` | Title | text, up to 60 characters | (empty) |
| `settings.game.brief` | Brief | text, up to 240 characters | (empty) |
| `settings.game.by` | Made by | text, up to 80 characters | (empty) |
| `settings.game.quest` | Quest steps | text, up to 2400 characters (several lines) | (empty) |
| `settings.game.goals` | Goals to tick off | text, up to 900 characters (several lines) | (empty) |
| `settings.game.next` | The place after this one | text, up to 40 characters | (empty) |
| `settings.game.fall` | Fall line | a number from -1000 to 1000 m | -14 |
| `settings.game.people` | People at the start | a whole number from 1 to 200 | 4 |
| `settings.game.food` | Food at the start | a whole number from 0 to 5000 | 30 |
| `settings.game.wood` | Wood at the start | a whole number from 0 to 5000 | 40 |
| `settings.game.stone` | Stone at the start | a whole number from 0 to 5000 | 0 |

### `sound.`

| Path | What it is | May be | Starts as |
|---|---|---|---|
| `settings.sound.music` | Music | `none`, `calm`, `village`, `arcade`, `race`, `mist`, `flight`, `yard`, `score` | "calm" |
| `settings.sound.tune` | Tune | a whole number from 1 to 999 | 1 |
| `settings.sound.musicVolume` | Music volume | a number from 0 to 1 | 0.6 |
| `settings.sound.air` | Air of the place | `none`, `meadow`, `night`, `water`, `rain`, `wind`, `yard`, `mist` | "meadow" |
| `settings.sound.airVolume` | Air volume | a number from 0 to 1 | 0.6 |
| `settings.sound.effects` | Effects volume | a number from 0 to 1 | 0.8 |
| `settings.sound.track` | Your own track | text, up to 80 characters | (empty) |
| `settings.sound.trackAsset` | Where the track is kept on the server | text, up to 80 characters | (empty) |

### `controls.`

| Path | What it is | May be | Starts as |
|---|---|---|---|
| `settings.controls.A` | Button A | `none`, `a`, `b`, `c`, `menu`, `reset`, `go`, `stop` | "a" |
| `settings.controls.B` | Button B | `none`, `a`, `b`, `c`, `menu`, `reset`, `go`, `stop` | "b" |
| `settings.controls.X` | Button X | `none`, `a`, `b`, `c`, `menu`, `reset`, `go`, `stop` | "b" |
| `settings.controls.Y` | Button Y | `none`, `a`, `b`, `c`, `menu`, `reset`, `go`, `stop` | "c" |
| `settings.controls.LB` | Button LB | `none`, `a`, `b`, `c`, `menu`, `reset`, `go`, `stop` | "none" |
| `settings.controls.RB` | Button RB | `none`, `a`, `b`, `c`, `menu`, `reset`, `go`, `stop` | "none" |
| `settings.controls.LT` | Button LT | `none`, `a`, `b`, `c`, `menu`, `reset`, `go`, `stop` | "stop" |
| `settings.controls.RT` | Button RT | `none`, `a`, `b`, `c`, `menu`, `reset`, `go`, `stop` | "go" |
| `settings.controls.Back` | Button Back | `none`, `a`, `b`, `c`, `menu`, `reset`, `go`, `stop` | "reset" |
| `settings.controls.Start` | Button Start | `none`, `a`, `b`, `c`, `menu`, `reset`, `go`, `stop` | "menu" |
| `settings.controls.L3` | Button L3 | `none`, `a`, `b`, `c`, `menu`, `reset`, `go`, `stop` | "none" |
| `settings.controls.R3` | Button R3 | `none`, `a`, `b`, `c`, `menu`, `reset`, `go`, `stop` | "none" |
| `settings.controls.sticks` | Sticks | `usual`, `swapped` | "usual" |
| `settings.controls.dpad` | The d-pad moves too | true or false | true |
| `settings.controls.dead` | Dead zone | a number from 0 to 0.6 | 0.18 |
| `settings.controls.look` | Looking speed | a number from 0.2 to 4 | 1 |
| `settings.controls.invert` | Push up to look down | true or false | false |
| `settings.controls.rumble` | Rumble | true or false | true |
| `settings.controls.hand` | Buttons under the thumb of the | `right`, `left` | "right" |
| `settings.controls.touchSize` | Size on a touch screen | a number from 0.7 to 1.6 | 1 |
| `settings.controls.stickX` | Stick, across | a number from -1 to 1 | -1 |
| `settings.controls.stickY` | Stick, down | a number from -1 to 1 | -1 |
| `settings.controls.padX` | Buttons, across | a number from -1 to 1 | -1 |
| `settings.controls.padY` | Buttons, down | a number from -1 to 1 | -1 |
| `settings.controls.driving` | A car, by touch | `pedals`, `stick` | "pedals" |
| `settings.controls.keys` | Keys | text, up to 400 characters (several lines) | (empty) |

### `race.`

| Path | What it is | May be | Starts as |
|---|---|---|---|
| `settings.race.events` | Events | text, up to 4000 characters (several lines) | (empty) |

### `screen.`

| Path | What it is | May be | Starts as |
|---|---|---|---|
| `settings.screen.look` | Look of the screen | `auto`, `yard`, `coinop`, `storybook`, `visor`, `pitlane`, `quiet`, `console`, `hairline` | "auto" |
| `settings.screen.color` | Its main colour, like #ff5a4a | text, up to 7 characters | (empty) |
| `settings.screen.text` | Size of what is shown | a number from 0.7 to 1.6 | 1 |
| `settings.screen.plates` | Behind the words | `as the look`, `clear`, `solid` | "as the look" |
| `settings.screen.layout` | Where each part stands | text, up to 9000 characters (several lines) | (empty) |
| `settings.screen.font` | Lettering | `as the look`, `sturdy`, `plain`, `typed`, `fast`, `future`, `old`, `round`, `book` | "as the look" |
| `settings.screen.corner` | Corners | `as the look`, `sharp`, `soft`, `round`, `pill`, `cut` | "as the look" |
| `settings.screen.edge` | Edges | `as the look`, `none`, `thin`, `bold`, `double` | "as the look" |
| `settings.screen.buttons` | Shape of the buttons | `as the look`, `round`, `square`, `pill`, `clear` | "as the look" |
| `settings.screen.ink` | Colour of the words | text, up to 7 characters | (empty) |
| `settings.screen.plate` | Colour behind the words | text, up to 7 characters | (empty) |
| `settings.screen.warn` | Colour of a warning | text, up to 7 characters | (empty) |

## Materials

A thing with `p.mat` (shapes, walls, slabs), a shape's `finish` in a model, and `settings.ground.surface` (level ground only) can name a
surface of the library by its id, or one of the world's own materials as `mat:<id>`. A name that nothing answers to is the plain look.
A material is kept at `materials.<id>` and set whole, or a field at a time (`materials.<id>.rough`, `materials.<id>.wear.moss`); `null`
takes away one that nothing is made of. Up to 64 to a world, 6 of them with pictures of their own. `docs/MATERIALS.md` says more.

| Field | What it is | May be | Starts as |
|---|---|---|---|
| `name` | Name | text, up to 80 characters | "Material" |
| `from` | Surface | a surface of the library, or empty | (empty) |
| `color` | Colour | a colour, `#rrggbb` | "#ffffff" |
| `tile` | Repeat | a number from 0.02 to 20 m | as the surface has it |
| `turn` | Turned | a number from -180 to 180 ° | 0 |
| `relief` | Relief | a number from 0 to 12 cm | as the surface has it |
| `normal` | Shading | a number from 0 to 3 | 1 |
| `rough` | Roughness | a number from 0 to 1 | as the surface has it |
| `metal` | Metal | a number from 0 to 1 | as the surface has it |
| `ao` | Shade in hollows | a number from 0 to 2 | 1 |
| `coat` | Clear lacquer | a number from 0 to 1 | as the surface has it |
| `sheen` | Sheen of cloth | a number from 0 to 1 | as the surface has it |
| `glow` | Glow | a number from 0 to 8 | 0 |
| `clear` | See-through | a number from 0 to 1 | 0 |
| `wear.moss` | Moss | a number from 0 to 1 | 0 |
| `wear.wet` | Wet | a number from 0 to 1 | 0 |
| `wear.dust` | Dust | a number from 0 to 1 | 0 |
| `wear.snow` | Snow | a number from 0 to 1 | 0 |
| `feel` | Weighs and grips like | `plain`, `wood`, `stone`, `plaster`, `tile`, `thatch`, `metal`, `rubber`, `ice`, `glass`, `paint` | as the surface has it |

The library (50 surfaces):

- Wood: `oak-boards`, `dark-panelling`, `straw-thatch`, `cedar-bark`, `pine-bark`, `cherry-bark`, `birch-bark`, `cedar-boards`, `charred-cedar`, `parquet`
- Stone: `cobbles`, `flagstones`, `mossy-rock`, `cliff-rock`, `slate-roof`, `clay-tiles`, `marble`, `terrazzo`, `pan-tiles`
- Brick: `red-brick`, `white-brick`, `plaster-over-brick`
- Metal: `rusty-iron`, `brushed-steel`, `brass`, `painted-metal`, `copper-patina`, `corrugated-iron`, `deck-plate`
- Cloth: `worn-leather`, `wool-weave`, `linen`, `carpet`, `tatami`, `indigo-cloth`
- Ground: `gravel`, `forest-floor`, `meadow`, `sand`, `snow`, `mud`, `moss`, `autumn-leaves`, `river-pebbles`, `wet-sand`, `cracked-earth`
- Made: `lime-plaster`, `concrete`, `asphalt`, `shoji-paper`

## Trees of a world's own

`trees.<id>` holds a tree as a short document, set whole; `tree:<id>` is then a kind like any other, and `null` takes away one that nothing is grown from.

    { "species": "cherry", "seed": 5, "age": 100, "spread": 1.2, "season": "spring" }
    { "species": "oak", "ez": "oak-large" }
    { "species": "birch", "seed": 7, "ez": { "branch": { "levels": 2, "angle": { "1": 40 }, "children": { "0": 9, "1": 5 } }, "leaves": { "count": 14 } } }

With `ez` its limbs grow as EZ-Tree grows them: one of its trees by name (`ash-large`, `ash-medium`, `ash-small`, `aspen-large`, `aspen-medium`, `aspen-small`, `bush-1`, `bush-2`, `bush-3`, `oak-large`, `oak-medium`, `oak-small`, `pine-large`, `pine-medium`, `pine-small`, `trellis`), or only what differs from its usual numbers. The species then gives leaves,
bark and seasons. `docs/TREES.md` says more.

| Number of `ez` | What it is | From | To |
|---|---|---|---|
| `branch.children.0` | Boughs on the trunk | 0 | 100 |
| `branch.children.1` | Branches on a bough | 0 | 100 |
| `branch.children.2` | Twigs on a branch | 0 | 100 |
| `branch.angle.1` | Angle (°) | 0 | 180 |
| `branch.angle.2` | Angle (°) | 0 | 180 |
| `branch.angle.3` | Angle (°) | 0 | 180 |
| `branch.start.1` | Where they begin | 0 | 1 |
| `branch.start.2` | Where they begin | 0 | 1 |
| `branch.start.3` | Where they begin | 0 | 1 |
| `branch.length.0` | Length | 0.1 | 120 |
| `branch.radius.0` | Thickness | 0.05 | 6 |
| `branch.gnarliness.0` | Gnarled | -0.6 | 0.6 |
| `branch.taper.0` | Taper | 0 | 1 |
| `branch.twist.0` | Twist | -0.6 | 0.6 |
| `branch.sections.0` | Bends | 1 | 24 |
| `branch.length.1` | Length | 0.1 | 120 |
| `branch.radius.1` | Thickness, of what bears it | 0.05 | 6 |
| `branch.gnarliness.1` | Gnarled | -0.6 | 0.6 |
| `branch.taper.1` | Taper | 0 | 1 |
| `branch.twist.1` | Twist | -0.6 | 0.6 |
| `branch.sections.1` | Bends | 1 | 24 |
| `branch.length.2` | Length | 0.1 | 120 |
| `branch.radius.2` | Thickness, of what bears it | 0.05 | 6 |
| `branch.gnarliness.2` | Gnarled | -0.6 | 0.6 |
| `branch.taper.2` | Taper | 0 | 1 |
| `branch.twist.2` | Twist | -0.6 | 0.6 |
| `branch.sections.2` | Bends | 1 | 24 |
| `branch.length.3` | Length | 0.1 | 120 |
| `branch.radius.3` | Thickness, of what bears it | 0.05 | 6 |
| `branch.gnarliness.3` | Gnarled | -0.6 | 0.6 |
| `branch.taper.3` | Taper | 0 | 1 |
| `branch.twist.3` | Twist | -0.6 | 0.6 |
| `branch.sections.3` | Bends | 1 | 24 |
| `branch.levels` | Times it branches | 0 | 3 |
| `branch.force.strength` | Pull | -0.12 | 0.12 |
| `branch.force.direction.x` | Pull across | -1 | 1 |
| `branch.force.direction.y` | Pull up | -1 | 1 |
| `branch.force.direction.z` | Pull along | -1 | 1 |
| `leaves.count` | On a twig | 0 | 60 |
| `leaves.size` | Size | 0 | 12 |
| `leaves.sizeVariance` | Sizes vary | 0 | 1 |
| `leaves.angle` | Angle (°) | 0 | 100 |
| `leaves.start` | Where they begin | 0 | 1 |
| `trellis.position.x` | Across | -20 | 20 |
| `trellis.position.y` | Up | 0 | 20 |
| `trellis.position.z` | Before it | -20 | 20 |
| `trellis.width` | Wide | 1 | 60 |
| `trellis.height` | Tall | 1 | 80 |
| `trellis.spacing` | Between bars | 0.2 | 10 |
| `trellis.force.strength` | Holds on | 0 | 0.2 |
| `trellis.force.maxDistance` | Reaches | 0.2 | 30 |
| `trellis.force.falloff` | Falls off | 0.2 | 5 |

## Models that came from files

`things.<id>` holds a model the studio made of somebody's `.glb` or `.gltf`, set whole: `{ name, by, size, mass, center, friction, bounce, collider, parts, materials }`, its triangles and small pictures as text
(`engine/haven/thing.js`). `thing:<id>` is then a kind like any other, and `null` takes away one that no longer stands anywhere. Up to 12 to a world, 8,000 triangles and 640 KB each. `docs/HAVEN.md` says more.

## A sky from a photograph

`sky` holds one, set whole: `{ name, by, image, sun: { dir, color, strength }, fog, night }`, where `image` is a JPEG of the whole sky without its sun, coded (`engine/haven/hdr.js`). The studio makes it
from an `.hdr`. `settings.look.sky` "photo" lights the world by it, `settings.look.skyTurn` turns it; `null` takes it away, and the hour lights the world again. `docs/HAVEN.md` says more.

## A country round it

Soft air, mountains, woods in layers, worn ways: ordinary settings and a few `tree:wood` things, laid in one step by `lay(doc, { season, ways, woods, open })` (`engine/surround.js`), by the studio's Land and water, by the chat's `build` tool
(`do: "country"`) and by `arcadia_country`. `look.nights` (0 to 2) makes nights one can see in. `docs/COUNTRY.md` says more.

## Ground that gives way, and cloth laid over things

`settings.ground.soft` "snow", "sand", "clay" or "mud" lets feet, wheels and things leave marks (`ground.softDeep`: how deep, in centimetres; 0 is the usual). `shape:throw` is a cloth that is
dropped over whatever stands at its place and keeps the folds. `look.lens`, `look.halation` and `look.hand` make the camera less than perfect. `docs/SOFT.md` says more.

## Goals

`settings.game.goal` is one of:

| Goal | What it means |
|---|---|
| `none` | No goal: a place to be in. |
| `collect` | Win by reaching the target score. |
| `reach` | Win by reaching a trigger whose action is "win". |
| `clear` | Win by defeating everything whose health "counts". |
| `survive` | Win by lasting until the time runs out. |
| `race` | Win by passing every checkpoint, the target number of laps. |
| `heat` | The best score when the time runs out: win with at least the target. For surfing: the best two waves count, ten points each at the most. |
| `session` | Points when the time runs out: win with at least the target. For surfing: every move is worth points, moves close together are a combination that counts as many times over as it has tricks, and a fall loses what was in hand. |
| `grow` | A settlement to build: choose a building, tap the ground to raise it. People need food and houses; wood and stone build more. Win by making a town of it (reach the people each stage asks, build a mill, then a shrine). |
| `song` | The world’s score is played, and one part of it comes as notes to strike in time: the main button for the low ones, the second for the high. Win by striking at least the target, in parts of a hundred, of them (70 where none is set). The world needs a score, and its music set to "score"; a thing that Is tapped along to says which part and how hard. |
| `quest` | Win by taking the steps of the quest in order. The steps are text, one a line: "talk Elder \| Speak with the elder", "collect 5 \| Gather five blossoms", "take Key \| Take the key", "clear \| Break the thorns", "reach Bell house \| Go to the bell", "surf tube 2 \| Two seconds under the lip". |

A quest's steps are text in `settings.game.quest`, one a line: what the step needs, a bar, and what the player is told. A step needs one of:

- `talk <name>`: speak with the thing of that name (it must have the Talks behaviour)
- `reach <name>`: come to the thing of that name (if it has a Trigger: set the trigger off)
- `take <name>`: take the Pickup of that name
- `collect <n>`: the score reaches n
- `clear [n]`: n of the things whose health "counts" are defeated; every one of them when no number is given; or clear <names, commas between>: everything of those names is defeated, or calmed
- `build <name>`: the player has put up the thing of that name (it must have the Can be put up behaviour, and the world a Building yard)
- `wait <seconds>`: that long passes
- `surf <what> [n]`: something done on a wave by whoever is played, since the step began. What it can be: wave (a wave ridden out and not fallen off); score n (a wave worth n, of ten); long n (a ride n metres long); tube n (n seconds under the lip in one go); air (a flight off the lip, landed); spin n (a flight turned through n degrees (180, 360, 540 and so on), landed); flip (a flight head over heels, landed); grab (a flight with n different holds of the board (1 if no number is given)); snap (a snap at the top of the wave); lip (a hard turn off the lip); cutback (a cutback); floater (a floater); combo n (a combination worth n points that became theirs); points n (n points in all, from the start of the game); dolphin (in the air while a dolphin is, or over one); birds (through the birds); five (five toes over the nose of a long board); ten (ten toes over the nose of a long board); slide (a tail slide at the lip (two taps)); layback n (n seconds laid back into the wave (both buttons)); stall (a stall that brought the tube over them (a tap of the second button)); kick (the board turned over in the air, landed (a tap in the air)); shove (the board turned round in the air, landed (two taps of the second button)); revert (a revert: a tap just after landing); sling (a rope let go at the right moment, where a ski tows them in); late (a late drop: up on their feet when the wave is already steep)

## Behaviours

Put under `c` on a thing. 47 of them.

One thing can set off another, by name. A Trigger (its action), a Pickup when it is taken (then), a thing with Health when it is defeated (then), someone who Talks (does), a Timer when its time comes and a Counter when it reaches its count (does) can each do one of three things to every thing whose name is written in their "thing" setting (several names with commas between them): "takes away" (it is gone from the game), "brings" (a thing that is hidden appears: hide it with the eye in the Scene list, or set hidden to true, and it is in no game until something brings it) or "sets going" (a thing that Moves to and fro, and waits, starts moving; a Timer that waits starts its clock; a Counter counts one; a thing that Works, and waits, begins to turn or swing; a thing that Changes the world begins to change it). A door is a box that moves, waits and goes once; a key is a Pickup with a name, and the gate is a Trigger that needs it; three plates that each set going one Counter with a count of 3 open one gate between them; a Timer that brings a hidden band of foes is a wave.

### `c.player`: Player

The person playing controls this thing. One per world.

No settings.

### `c.walk`: Walks

Moves on foot: for people. Needs a player or a bot to tell it where to go. Only for a figure.

| Setting | May be | Starts as |
|---|---|---|
| `pace` | a number from 0.5 to 14 m/s | 5.2 |
| `jump` | a number from 0 to 14 m/s | 0 |
| `lane` | `free`, `side` | "free" |

### `c.roll`: Rolls

Moves by being pushed along the ground: for balls and loose things. Needs a player or a bot to tell it where to go.

| Setting | May be | Starts as |
|---|---|---|
| `push` | a number from 1 to 80 m/s² | 16 |
| `top` | a number from 1 to 60 m/s | 9 |
| `jump` | a number from 0 to 14 m/s | 0 |

### `c.enter`: Can be got into

The player can get into this and drive it. For a thing that Drives or Sails and is not the player’s from the start. Near it the action button gets in; the stick then steers it, and the action button brakes. Once it stands, the action button gets out again, beside it. The second button puts it back on its wheels. Whoever is played sits in it where it has a seat. Tied up, a boat with nobody in it lies where it was left; else a river takes it along.

| Setting | May be | Starts as |
|---|---|---|
| `reach` | a number from 0.3 to 8 m | 1.6 |
| `tied` | true or false | false |

### `c.drive`: Drives

A car: an engine with gears, four sprung wheels, tyres that slip. Its weight goes forward under the brakes and outward in a bend, and what each tyre holds goes with it; a road, gravel, grass, sand and snow hold differently, and rain takes a quarter of a road’s grip. Needs a player or a bot to steer it. Forward on the stick is the throttle, back is the brake and then reverse; the action button brakes, and held in a bend with the throttle down it brings the tail round. Driven wheels: all four hold best, the back ones slide, the front ones run wide. Help is how much is done for whoever drives: brakes that do not lock, wheels that do not spin, slides that are caught; at 0 nothing is. For a circuit: tyres other than road ones hold more, but only when warm, and wear; wing presses the car down the harder the faster it goes, for some top speed; balance below 0 makes the front give first, above 0 the back; gearing below 0 is short, above 0 long; springs below 0 are soft.

| Setting | May be | Starts as |
|---|---|---|
| `power` | a number from 1 to 40 m/s² | 9 |
| `top` | a number from 3 to 90 m/s | 28 |
| `grip` | a number from 0.2 to 3 | 1 |
| `turn` | a number from 0.3 to 2 | 1 |
| `drives` | `all`, `rear`, `front` | "all" |
| `help` | a number from 0 to 1 | 0.8 |
| `tyres` | `road`, `sport`, `soft`, `medium`, `hard`, `wet` | "road" |
| `wing` | a number from 0 to 1 | 0 |
| `balance` | a number from -1 to 1 | 0 |
| `brakes` | a number from 0 to 1 | 0.5 |
| `gearing` | a number from -1 to 1 | 0 |
| `stiff` | a number from -1 to 1 | 0 |
| `gears` | `automatic`, `by hand` | "automatic" |

### `c.fly`: Flies

An aeroplane that never stalls: the stick banks it and tips its nose. Hitting the ground, the water or anything solid is a crash. Needs a player or a bot.

| Setting | May be | Starts as |
|---|---|---|
| `speed` | a number from 6 to 120 m/s | 26 |
| `boost` | a number from 6 to 200 m/s | 40 |
| `turn` | a number from 0.2 to 4 rad/s | 1.1 |
| `climb` | a number from 0.1 to 1.4 rad | 0.6 |
| `invert` | true or false | false |

### `c.ride`: Can be ridden

An animal that can be ridden. The player comes near and presses the action button to get up. The stick says which way, and by how far it is pushed how fast: a walk, a trot, a canter; a gallop while the action button is held. The second button jumps. Drawn back, it stops, and then steps backwards; when it stands, the action button gets the rider down. Rider is the name of somebody who is up when the game begins (a Bot in race mode rides the course). With nobody up it grazes and wanders so far from where it stands, comes when it is called, and shies from a fight. An animal without this behaviour lives the same way, and lets nobody up. Only for a animal.

| Setting | May be | Starts as |
|---|---|---|
| `reach` | a number from 1 to 6 m | 2.2 |
| `top` | a number from 2 to 18 m/s | 13 |
| `jump` | a number from 0 to 1.4 m | 1.1 |
| `wander` | a number from 0 to 200 m | 8 |
| `rider` | text, up to 80 characters | (empty) |

### `c.wing`: Wing

Somebody on foot who can fly under a wing: off a height, or off a slope at a run, they jump, and the same button pressed again in the air opens it. The stick steers; forward dives and gains speed, back slows down, and speed pulled back becomes height again. Nobody gets higher than they started unless the air goes up: over Warm air, and where the wind meets a slope. Once more, and it is folded. Landed slowly they walk on. Only for a figure.

| Setting | May be | Starts as |
|---|---|---|
| `color` | three numbers from 0 to 1: red, green, blue | [0.8, 0.3, 0.1] |
| `stripe` | three numbers from 0 to 1: red, green, blue | [0.95, 0.88, 0.7] |

### `c.swim`: Swims

Somebody on foot who swims where the water is deeper than their shoulders, instead of going under. It needs a land with water. The stick says which way; the action button, held, dives, the second one, held, comes up, and each press of it while they swim is a hard stroke. Beside a jetty, a boat or a rock it takes them out of the water. Under water their breath runs out in so many seconds, more for each Pearl they have taken; then it costs some health and carries them up. Nobody drowns. Only for a figure.

| Setting | May be | Starts as |
|---|---|---|
| `breath` | a number from 5 to 180 s | 30 |
| `more` | a number from 0 to 20 s | 2 |

### `c.snowboard`: Snowboards

Stands on a snowboard from the start and rides down whatever slopes. It needs a hillside (the land “slope” is made for it), and a player or a bot. The stick steers; forward, or the second button, is a tuck, for speed, back is the brake. The action button, held, crouches, and let go, jumps, the higher the longer it was held. In the air the stick sideways turns them round, forward or back tips them over, and the second button takes hold of the board: which way the stick is held then says where. They have to come down along the way they are going, or they fall. Kickers throw them up, rails are ridden by landing on them, a Finish ends the run, and Loose snow sends an avalanche after them. Tricks are named and worth points as in surfing; the goal “session” counts those. Bold is how much a bot dares. Only for a figure.

| Setting | May be | Starts as |
|---|---|---|
| `color` | three numbers from 0 to 1: red, green, blue | [0.07, 0.3, 0.42] |
| `stripe` | three numbers from 0 to 1: red, green, blue | [0.96, 0.66, 0.16] |
| `bold` | a number from 0 to 1 | 0.7 |

### `c.surf`: Surfs

Rides breaking waves on a board, waiting beyond the break. It needs a sea with “Waves that break” in it, and a player or a bot. The action button paddles when a wave comes and stands them up once it has them. On the wave the stick points where they go: up the face, down it, along it or back to the break. The action button is a snap at the lip and a hop below it; held on the way up and let go at the lip, a flight. The second button tucks under the lip. In the air the stick sideways spins them, the action button with the stick up or down flips them, and the second button holds the board. Moves are named and judged, at most ten points a wave; the goal “heat” counts the best two waves. Moves close together are a combination, worth points as many times over as it has tricks, kept once they ride out of it and lost in a fall; the goal “session” counts those. Help is how far the wave waits and how much is forgiven: 1 for a beginner, 0 for none. Bold is how much a bot dares. With Teach the first minute explains itself. Towed in, for waves too fast to paddle for, gives them a ski with a driver: the action button held as a wave comes is its rope, and let go as the wave lifts them it leaves them on it at speed, the more for the right moment. Rides “ski” seats them on a ski of their own instead, which needs no wave to go: the stick steers it and sets its pace, the action button held and let go hops it, the second button turns it hard. Off the face of a wave it flies; up there the stick sideways spins it, the action button with the stick forward or back flips it, the second button with the stick sideways rolls it, and both buttons let go of it with the feet. It has to come down by whole turns, or they fall. Its tricks are points (goal “session”). Only for a figure.

| Setting | May be | Starts as |
|---|---|---|
| `board` | `short`, `fish`, `fun`, `long`, `gun` | "short" |
| `color` | three numbers from 0 to 1: red, green, blue | [0.95, 0.93, 0.86] |
| `stripe` | three numbers from 0 to 1: red, green, blue | [0.86, 0.32, 0.16] |
| `help` | a number from 0 to 1 | 0.8 |
| `bold` | a number from 0 to 1 | 0.8 |
| `teach` | true or false | false |
| `tow` | true or false | false |
| `rides` | `board`, `ski` | "board" |

### `c.sail`: Sails

A boat: a floating hull with a sail, a keel and a rudder. It needs water to lie in (Water on, in a land that has some), and a player or a bot to steer it, as Drives does: forward to sail, back to row, left and right for the rudder. Wind is how much the wind has to say: at 0 it sails as well in any direction, at 1 hardly at all straight into it. The sail is drawn on a mast of the height given, standing so far ahead of the middle; a mast of 0 draws none. It can also be moved by an engine, or by a pole pushed against the bottom, in strokes: then it has no sail and the wind has no say.

| Setting | May be | Starts as |
|---|---|---|
| `power` | a number from 0.2 to 30 m/s² | 3.2 |
| `top` | a number from 0.5 to 40 m/s | 7.5 |
| `turn` | a number from 0.2 to 3 | 1 |
| `wind` | a number from 0 to 1 | 0.25 |
| `draught` | a number from 0 to 5 m | 0 |
| `mast` | a number from 0 to 30 m | 2.2 |
| `ahead` | a number from -10 to 10 m | 0.7 |
| `cloth` | three numbers from 0 to 1: red, green, blue | [0.9, 0.86, 0.76] |
| `by` | `sail`, `engine`, `pole` | "sail" |

### `c.float`: Floats

How a loose thing lies in water. With waves (or with “Things float” on) every loose thing is held up by the water it pushes aside, by its own size and weight, and needs no behaviour for it; this one is for more. Ballast is how low its weight sits: a buoy stands upright because of it. Moored keeps it on a chain of so many metres to where it was put. Holds is how much of it keeps water out: less than 1 and it lies deeper, 0 and it sinks.

| Setting | May be | Starts as |
|---|---|---|
| `ballast` | a number from 0 to 1 | 0.7 |
| `moored` | a number from 0 to 60 m | 0 |
| `holds` | a number from 0 to 1 | 1 |

### `c.health`: Health

Can be hurt and defeated. Strikes, hazards and (if breakAt is set) hard knocks take hit points. When it is defeated it can take away, bring or set going the thing named in Thing.

| Setting | May be | Starts as |
|---|---|---|
| `hp` | a number from 1 to 1000 | 3 |
| `breakAt` | a number from 0 to 100000 N·s | 0 |
| `points` | a whole number from 0 to 100000 | 0 |
| `counts` | true or false | false |
| `then` | `nothing`, `takes away`, `brings`, `sets going` | "nothing" |
| `thing` | text, up to 80 characters | (empty) |

### `c.pickup`: Pickup

Taken when the player comes within reach; gives score, health or time, or nothing but itself. One with a name is carried if a Trigger needs it (a key). Taking it can also take away, bring or set going the thing named in Thing. With Keep on it goes in the bag, and what it gives and does waits until the player uses it there; Picture is what it looks like in the bag.

| Setting | May be | Starts as |
|---|---|---|
| `give` | `score`, `health`, `time`, `nothing` | "score" |
| `amount` | a number from 0 to 100000 | 1 |
| `reach` | a number from 0.2 to 20 m | 0.9 |
| `respawn` | a number from 0 to 600 s | 0 |
| `keep` | true or false | false |
| `picture` | text, up to 40 characters | (empty) |
| `then` | `nothing`, `takes away`, `brings`, `sets going` | "nothing" |
| `thing` | text, up to 80 characters | (empty) |

### `c.trigger`: Trigger

Something happens when the player (or anything) comes within reach. It can take away, bring or set going the thing named in Thing: a plate that opens a door. With Needs written, it happens only for a player who carries the Pickup of that name (a key), and uses it up; Locked is what is said to one who does not.

| Setting | May be | Starts as |
|---|---|---|
| `reach` | a number from 0.2 to 200 m | 1.5 |
| `who` | `player`, `anything` | "player" |
| `once` | true or false | true |
| `action` | `win`, `lose`, `score`, `say`, `checkpoint`, `teleport`, `hurt`, `takes away`, `brings`, `sets going` | "win" |
| `amount` | a number from -100000 to 100000 | 1 |
| `text` | text, up to 400 characters | (empty) |
| `to` | three numbers, each from -5000 to 5000 m | [0, 0, 0] |
| `thing` | text, up to 80 characters | (empty) |
| `needs` | text, up to 80 characters | (empty) |
| `locked` | text, up to 200 characters | (empty) |

### `c.hazard`: Hazard

Hurts whatever has health and touches it.

| Setting | May be | Starts as |
|---|---|---|
| `damage` | a number from 0 to 1000 | 1 |
| `reach` | a number from 0 to 50 m | 0 |
| `knock` | a number from 0 to 40 m/s | 4 |

### `c.mover`: Moves to and fro

A platform or gate: travels to an offset and back. Carries whoever stands on it. One that waits stands still until something sets it going; one that goes once stays where it arrives: a door.

| Setting | May be | Starts as |
|---|---|---|
| `to` | three numbers, each from -500 to 500 m | [0, 2, 0] |
| `seconds` | a number from 0.2 to 120 s | 3 |
| `pause` | a number from 0 to 60 s | 0.5 |
| `waits` | true or false | false |
| `once` | true or false | false |

### `c.spin`: Spins

Turns steadily about an axis.

| Setting | May be | Starts as |
|---|---|---|
| `speed` | a number from -1440 to 1440 °/s | 90 |
| `axis` | `y`, `x`, `z` | "y" |

### `c.works`: Works

Sets the moving pieces of a model going, if it has any: a water wheel and a record go round, a bell and its striker swing. Speed is how many times a minute; below nothing, the other way round. One that waits stands still until something sets it going.

| Setting | May be | Starts as |
|---|---|---|
| `speed` | a number from -600 to 600 a minute | 10 |
| `waits` | true or false | false |

### `c.bot`: Bot

Decides for itself: wanders, patrols between two points, chases the player when it sees them, or (in a car) races through the gates. With foe set to anyone, it goes for whoever with Health is nearest, the player or another bot. One that waits stands where it is and does nothing until something sets it going, or hurts it. Pace is how near the limit a racing car is driven, where the gates stand on a road: it then takes the line on which the road bends least, brakes in time and goes round whoever is in the way.

| Setting | May be | Starts as |
|---|---|---|
| `mode` | `wander`, `patrol`, `chase`, `guard`, `race` | "wander" |
| `range` | a number from 0 to 200 m | 6 |
| `sight` | a number from 0 to 200 m | 9 |
| `damage` | a number from 0 to 1000 | 1 |
| `every` | a number from 0.1 to 30 s | 1.2 |
| `foe` | `player`, `anyone` | "player" |
| `waits` | true or false | false |
| `pace` | a number from 0.5 to 1.1 | 0.92 |

### `c.shoot`: Shoots

Fires bolts at whoever is nearest ahead. The player holds the action button; a bot fires at its foe when it is in range and nothing stands between. A bolt is spent on the first thing it meets, and hurts what has Health. What it looks like is up to the world: a bolt of light, or something thrown. Only for a figure.

| Setting | May be | Starts as |
|---|---|---|
| `damage` | a whole number from 1 to 100 | 1 |
| `every` | a number from 0.05 to 10 s | 0.4 |
| `speed` | a number from 4 to 120 m/s | 28 |
| `range` | a number from 2 to 200 m | 28 |
| `spread` | a number from 0 to 30 ° | 2 |
| `aim` | a number from 0 to 3.14 rad | 0.6 |
| `looks` | `bolt`, `book`, `plate`, `stone`, `snowball` | "bolt" |

### `c.fight`: Fights

Fights with hands and feet, in moves taken from film. The player presses the action button: a hook, then an overhand, then a crescent kick, then turning kicks, each if pressed in time; pressed at a run, a flying kick. The second button ducks, and a high blow goes over somebody who is low. A bot closes in, picks a move for the distance, and ducks or blocks as well as its Skill allows. Needs Walks, and Health to be worth hitting. Only for a figure.

| Setting | May be | Starts as |
|---|---|---|
| `power` | a number from 0.25 to 10 | 1 |
| `quick` | a number from 0.6 to 2 | 1.15 |
| `skill` | a number from 0 to 1 | 0.35 |

### `c.spar`: Fights with a stick

Blows that can be seen coming, for whoever is played with a staff and for whoever they meet with one. Somebody who strikes draws back first, for as long as Wind says; then the blow lands on whoever is still there. Standing still turns it aside, the second button steps out of its way while it is coming, and whoever is hit while drawing back staggers and cannot act for a moment. Guard is how often they turn a blow aside themselves. Hard is how often their own blow cannot be turned, only got out of the way of: it takes longer, and glints red instead of gold. Text is said to the player at the first such fight. It needs Walks, and for the others Health and a Bot that hurts. Only for a figure.

| Setting | May be | Starts as |
|---|---|---|
| `wind` | a number from 0.2 to 2 s | 0.6 |
| `guard` | a number from 0 to 1 | 0.3 |
| `hard` | a number from 0 to 1 | 0 |
| `text` | text, up to 240 characters (several lines) | (empty) |

### `c.turn`: In turns

How somebody acts when fights are played in turns (the game setting “Fights in turns”). Points are what they may spend in a turn: one for each metre walked, 4 for a shot, 3 for a blow, 5 for a kick. Aim is how likely they are to hit from close by, in a hundred. First says who goes before whom. Shot and Blow are what a shot and a blow are called on the button. Without this, somebody has 8 points, aims at 75 and goes in the middle. Only for a figure.

| Setting | May be | Starts as |
|---|---|---|
| `points` | a whole number from 2 to 30 | 8 |
| `aim` | a whole number from 5 to 99 | 75 |
| `first` | a whole number from 0 to 10 | 5 |
| `shot` | text, up to 16 characters | (empty) |
| `blow` | text, up to 16 characters | (empty) |

### `c.build`: Builds

The player can raise a wall just ahead with the second button, as cover. Each one uses up one of its walls. Only for a figure.

| Setting | May be | Starts as |
|---|---|---|
| `walls` | a whole number from 1 to 99 | 6 |
| `width` | a number from 1 to 8 m | 2.6 |
| `height` | a number from 1 to 6 m | 2.1 |

### `c.light`: Gives light

A lamp: it lights what is round it, and goes where the thing goes. Lit always, at dusk, or only once something sets it going (a Trigger, a Pickup, a word). A few burn at a time, the nearest; how many depends on the computer. A little flicker makes it a flame.

| Setting | May be | Starts as |
|---|---|---|
| `color` | three numbers from 0 to 1: red, green, blue | [1, 0.76, 0.46] |
| `strength` | a number from 0 to 120 | 8 |
| `range` | a number from 0.5 to 60 m | 8 |
| `flicker` | a number from 0 to 1 | 0 |
| `when` | `always`, `at dusk`, `once set going` | "always" |
| `up` | a number from -10 to 20 m | 0 |

### `c.emit`: Gives off

Smoke, a fire’s flames, steam, falling petals, sparks: a recipe for small things that this thing gives off, always, at dusk, while it moves, once something sets it going, or once at a moment: when it is struck, lands after a fall, is taken or broken. It goes where the thing goes. The recipe is one that ships (smoke, campfire, candle, moths, steam, breath, fireflies, petals, leaves, pollen, waterfall, fountain, cascade, crumbs, pour, overflow, splash, strike, sparks, splinters, chips, dust, tyres, ripples, bubbles, confetti) or one of the world’s own, by its id.

| Setting | May be | Starts as |
|---|---|---|
| `recipe` | text, up to 32 characters | "smoke" |
| `amount` | a number from 0 to 4 | 1 |
| `size` | a number from 0.1 to 6 | 1 |
| `when` | `always`, `at dusk`, `while moving`, `once set going`, `when struck`, `when it lands`, `when taken`, `when broken` | "always" |
| `from` | `top`, `middle`, `foot` | "top" |
| `up` | a number from -10 to 40 m | 0 |
| `tint` | three numbers from 0 to 1: red, green, blue | [1, 1, 1] |

### `c.fluid`: Flows

Something that flows over a patch round this thing: a bank of mist that parts for whoever walks through it, ink in water that is drawn out by what swims there, or tall grass that shows the wind.

| Setting | May be | Starts as |
|---|---|---|
| `look` | `mist`, `ink`, `tall grass` | "mist" |
| `size` | two numbers, each from 1 to 40 m | [10, 8] |
| `height` | a number from 0.2 to 4 m | 0.9 |
| `amount` | a number from 0 to 2 | 1 |
| `color` | three numbers from 0 to 1: red, green, blue | [1, 1, 1] |

### `c.ragdoll`: Goes limp

Knocked off their feet they fall as a body falls, lie as they fell, and get up again if they are able. Drop is the height of a fall that does it (0 never); blow the speed at which being thrown or struck does it, in metres a second. With Dive, the player throws themselves down with the action button, and slides. Each fall can take away, bring or set going the thing named in Thing (a Counter, to count them). Needs the world’s Physics set to jolt; on rapier they go down the way they always did. Only for a figure.

| Setting | May be | Starts as |
|---|---|---|
| `drop` | a number from 0 to 40 m | 3 |
| `blow` | a number from 1 to 30 m/s | 4.5 |
| `wait` | a number from 0 to 10 s | 0.7 |
| `dive` | true or false | false |
| `then` | `nothing`, `takes away`, `brings`, `sets going` | "nothing" |
| `thing` | text, up to 80 characters | (empty) |

### `c.soft`: Soft

Gives way: a cloth that hangs, blows in the wind and is brushed aside by whoever walks through it, or a ball that squashes and springs back. Firm says how much it resists; wind how much the wind has of it. Needs the world’s Physics set to jolt; on rapier it hangs still. For Cloth and Soft ball. Only for a shape.

| Setting | May be | Starts as |
|---|---|---|
| `firm` | a number from 0 to 1 | 0.5 |
| `wind` | a number from 0 to 4 | 1 |

### `c.zone`: Ring

A ring round this thing that closes on it. Whoever with Health is outside is hurt every second. Bots keep inside it. One to a world.

| Setting | May be | Starts as |
|---|---|---|
| `radius` | a number from 5 to 2000 m | 60 |
| `to` | a number from 1 to 2000 m | 8 |
| `wait` | a number from 0 to 3600 s | 15 |
| `over` | a number from 1 to 3600 s | 90 |
| `hurt` | a whole number from 0 to 100 | 1 |

### `c.mind`: Mind

A racing car that learns to drive by watching: the person playing, or the game’s own pilot. It drives with what it has learned as far as that has earned trust, and with the pilot’s hands for the rest. The network is ruv-FANN’s. What it learned can be kept in the world. Needs Drives, and a Bot in race mode.

| Setting | May be | Starts as |
|---|---|---|
| `learns` | `player`, `pilot`, `nothing` | "player" |

### `c.sling`: Throws

A sling: the player turns it and draws it back with the stick, and the action button lets fly. What it throws is a ball with weight; the world does the rest. With Burst above nothing, the button pressed again in flight bursts the ball: it all but stops and shoves what is near it. Out of throws with something still standing, and the game is lost; each throw not used is worth the bonus.

| Setting | May be | Starts as |
|---|---|---|
| `throws` | a whole number from 1 to 99 | 6 |
| `speed` | a number from 4 to 80 m/s | 24 |
| `lift` | a number from 5 to 70 ° | 26 |
| `burst` | a number from 0 to 200 N·s | 0 |
| `bonus` | a whole number from 0 to 100000 | 50 |
| `ball` | a number from 0.08 to 1.5 m | 0.24 |
| `mass` | a number from 0.2 to 400 kg | 8 |

### `c.talk`: Talks

Says something when the player comes close and presses the action button. Give them a persona as well, and where Claude can be asked the player may answer back and be answered in this person’s own words. They can also do one thing for the player, once: give score, mend health, take something away (a gate, a wall), bring something, set something going, or end the game as won. With “When” written, and Claude there to judge, they do it only when the talk has earned it; otherwise they do it when first spoken to, so the game can always be finished.

| Setting | May be | Starts as |
|---|---|---|
| `says` | text, up to 600 characters | "Hello, traveller." |
| `reach` | a number from 0.5 to 20 m | 2.2 |
| `persona` | text, up to 600 characters (several lines) | (empty) |
| `does` | `nothing`, `gives score`, `heals`, `takes away`, `brings`, `sets going`, `wins the game` | "nothing" |
| `amount` | a number from 0 to 100000 | 1 |
| `thing` | text, up to 80 characters | (empty) |
| `when` | text, up to 300 characters (several lines) | (empty) |

### `c.timer`: Timer

Does something after a while, once or again and again: brings the next wave, takes a gate away, says a word, ends the game. Its clock starts with the game; one that waits does not start until something sets it going. Given a label, it shows on the HUD how long is left. In one that goes again, {n} in its thing or its text is 1 the first time and 2 the second: "Wave {n}". With Round it begins again at 1 after its last time, and a loose thing it brings that is there already is put back where it began: eight casks that never stop coming.

| Setting | May be | Starts as |
|---|---|---|
| `after` | a number from 0 to 3600 s | 10 |
| `every` | a number from 0 to 3600 s | 0 |
| `times` | a whole number from 0 to 1000 | 0 |
| `round` | true or false | false |
| `does` | `says`, `takes away`, `brings`, `sets going`, `wins the game`, `loses the game` | "says" |
| `thing` | text, up to 80 characters | (empty) |
| `text` | text, up to 400 characters | (empty) |
| `waits` | true or false | false |
| `label` | text, up to 24 characters | (empty) |

### `c.alter`: Changes the world

Set going (or as the game begins, with Waits off), it changes the world’s settings over so many seconds, from what they are to what it says: dusk falls, mist comes up, spring turns to summer. Season changes all that belongs to one: the grass, the trees, blossom, red leaves, snow. Changes is text, one a line, a setting and what it becomes: "look.weather rain", "look.fog 0.01", "hour 19", "sound.music mist", "world.clock 60". A line wins over the season. What can change is how the world looks and sounds, the hour, the weather, the water and what the grass does; not the land, the physics or the game’s own rules. Numbers and colours glide, the rest changes half-way. The document stays as it is: the next game begins as this one did.

| Setting | May be | Starts as |
|---|---|---|
| `season` | `as it is`, `spring`, `summer`, `autumn`, `winter` | "as it is" |
| `over` | a number from 0 to 600 s | 8 |
| `changes` | text, up to 1200 characters (several lines) | (empty) |
| `waits` | true or false | true |
| `then` | `nothing`, `takes away`, `brings`, `sets going` | "nothing" |
| `thing` | text, up to 80 characters | (empty) |

### `c.beat`: Moves with the music

In time with the world’s music a lamp glows brighter, and a thing, or somebody who walks, hops. On every beat, on the first beat of every bar, or with the notes of one part of the score (Part: its name or its number). Much is how far: at 1 a lamp is twice as bright for a moment, and a thing is lifted a hand’s breadth. It needs music that has a beat, a style or a score; with none, it is still. A part that comes and goes with the game (Sound: Plays) moves things only while it is heard.

| Setting | May be | Starts as |
|---|---|---|
| `on` | `beat`, `bar`, `part` | "beat" |
| `part` | text, up to 40 characters | (empty) |
| `does` | `glow`, `hop` | "glow" |
| `much` | a number from 0 to 2 | 0.6 |

### `c.taps`: Is tapped along to

For a game whose goal is "song": says which part of the world’s score is played by hand, and how hard that is. Part is its name or its number; left empty, the drums, or whatever carries the tune. Ease is how close together two notes may come: easy, steady, quick, or all of them. Passes is how often the score is gone through; at 0, as often as makes about a minute. Low notes are the main button’s, high ones the second button’s. Heard: "yours" leaves the part out of the music, and each note sounds as it is struck; "both" plays it as written as well.

| Setting | May be | Starts as |
|---|---|---|
| `part` | text, up to 40 characters | (empty) |
| `ease` | `easy`, `steady`, `quick`, `all` | "easy" |
| `passes` | a whole number from 0 to 8 | 0 |
| `heard` | `yours`, `both` | "yours" |

### `c.calm`: Can be calmed

For a foe that need not be fought. Each time the player rings a bell near them they stop and listen for a while; rung to often enough, or spoken to while they listen (give them Talks as well), they lay down what they came with, sit, and are gone. That counts as a defeat does (Health, counts), and can set something off. With a persona, and Claude there to judge, the talk has to earn it.

| Setting | May be | Starts as |
|---|---|---|
| `rings` | a whole number from 1 to 20 | 3 |
| `listens` | a number from 0.5 to 60 s | 4 |
| `says` | text, up to 200 characters | (empty) |
| `then` | `nothing`, `takes away`, `brings`, `sets going` | "nothing" |
| `thing` | text, up to 80 characters | (empty) |

### `c.bell`: Rings a bell

For the player: the second button rings a small bell. Whoever near by Can be calmed stops and listens. With Needs written, only once the player has taken the Pickup of that name (the bell itself). Rung with nobody near to hear it in a world with a quest, it is answered: its echo runs a little way along the ground, the way to go next. Only for a figure.

| Setting | May be | Starts as |
|---|---|---|
| `reach` | a number from 1 to 60 m | 9 |
| `every` | a number from 0.2 to 10 s | 1.1 |
| `needs` | text, up to 80 characters | (empty) |

### `c.place`: A place for

Somewhere the people who live here go (Lives here): to work, eat, fetch wood, meet, be alone, pray. Who names those it is for, by trade or by name, commas between; empty, it is for anybody. Room is how many at once; Opens and Shuts are hours. Doing is what they do there; Stand is where: in front of it, round it, or in it, as in a field; and Reach how far from it. A place that is hidden is nobody’s until something brings it; with Calls everybody on, all who can get there come when it is brought, and stay: a feast, a fire, the last bell of a story.

| Setting | May be | Starts as |
|---|---|---|
| `for` | `work`, `food`, `wood`, `company`, `quiet`, `prayer` | "work" |
| `who` | text, up to 200 characters | (empty) |
| `act` | `work`, `forage`, `sit`, `talk`, `listen`, `idle`, `cheer` | "work" |
| `room` | a whole number from 1 to 40 | 3 |
| `opens` | a number from 0 to 23 h | 5 |
| `shuts` | a number from 1 to 24 h | 21 |
| `stand` | `in front`, `round it`, `in it` | "in front" |
| `reach` | a number from 0 to 20 m | 0.8 |
| `calls` | true or false | false |

### `c.lives`: Lives here

Somebody with a life of their own. Every morning they make a plan for the day: where to go, when, what for and with whom, out of their trade, what they want (food, wood, company, quiet, prayer, each from 0 to 1), whom and which places they are fond of, the season, and what they remember of the player and of each other. They walk there, work, sit, meet, and go home at night; spoken to, they say what is on their mind. It needs Walks, and things that are A place for something; Home is the name of the house they sleep in, Work the names of places where they work beside those their trade opens. The plans are made by rules. Where Claude can be asked, and the player has agreed, one small request a day of the game makes the plans of all of them instead. Says is what they may say, one a line, with a word and a bar before a line for when it fits: "spring | ...", "work | ...", "rain | ...", "still | ..." (the clock stands still), "step 3 | ..." (the quest’s third step is the one in hand). The day goes on as fast as the world’s clock (world.clock); at 0 it stands still. Only for a figure.

| Setting | May be | Starts as |
|---|---|---|
| `trade` | text, up to 40 characters | "farmer" |
| `home` | text, up to 80 characters | (empty) |
| `work` | text, up to 200 characters | (empty) |
| `food` | a number from 0 to 1 | 0.5 |
| `wood` | a number from 0 to 1 | 0.4 |
| `company` | a number from 0 to 1 | 0.5 |
| `quiet` | a number from 0 to 1 | 0.4 |
| `prayer` | a number from 0 to 1 | 0.3 |
| `fond` | text, up to 200 characters | (empty) |
| `about` | text, up to 240 characters (several lines) | (empty) |
| `says` | text, up to 2000 characters (several lines) | (empty) |
| `rises` | a number from 3 to 12 h | 6 |
| `beds` | a number from 15 to 24 h | 21.5 |

### `c.raise`: Can be put up

A house, a field or a mill that the player may put up while they play. It waits hidden; once the Building yard has been set going it is in a row of things to choose from, goes before the player as a mark on the ground, and is put down where they want it: with the button, or with a tap or a click on the ground. As says what it is to the settlement, and so what it costs and does; Comes names the figures who then come to live by it (they wait hidden on the road they will come by, with Lives here and the name of this house as their Home); Says is said when it stands, and Then sets something else going. Only for a thing.

| Setting | May be | Starts as |
|---|---|---|
| `label` | text, up to 24 characters | "House" |
| `as` | `house`, `field`, `workshop`, `mill`, `storehouse`, `kiln`, `market`, `tea house` | "house" |
| `comes` | text, up to 200 characters | (empty) |
| `says` | text, up to 240 characters (several lines) | (empty) |
| `then` | `nothing`, `takes away`, `brings`, `sets going` | "nothing" |
| `thing` | text, up to 200 characters | (empty) |

### `c.yard`: Building yard

Whatever opens the building when something sets it going (a shrine that wakes, a word with a carpenter): from then on the player may put up what Can be put up, near the village, while there is enough lying ready. Wood, Food and Stone are what lies there at first; more comes in as the settlement works (the goal grow has the same rules), and people come to live there while there is a roof for them and food to spare. Text is said when the player first comes near after that, and Done when all of it stands and everybody has come. Only for a thing.

| Setting | May be | Starts as |
|---|---|---|
| `wood` | a number from 0 to 999 | 40 |
| `food` | a number from 0 to 999 | 40 |
| `stone` | a number from 0 to 999 | 10 |
| `village` | text, up to 40 characters | "The village" |
| `text` | text, up to 240 characters (several lines) | (empty) |
| `done` | text, up to 240 characters (several lines) | (empty) |

### `c.counter`: Counter

Counts each time something sets it going, and at its count does something: three plates that open one gate, five foes whose defeat brings the last. Given a label, it shows on the HUD how far it has got.

| Setting | May be | Starts as |
|---|---|---|
| `count` | a whole number from 1 to 10000 | 3 |
| `does` | `says`, `takes away`, `brings`, `sets going`, `wins the game`, `loses the game` | "says" |
| `thing` | text, up to 80 characters | (empty) |
| `text` | text, up to 400 characters | (empty) |
| `again` | true or false | false |
| `label` | text, up to 24 characters | (empty) |

### `c.dressing`: Dressing

Put here by the rules that dress a place. "Clear" takes everything with this mark away; take the mark off a thing to keep it.

| Setting | May be | Starts as |
|---|---|---|
| `by` | text, up to 40 characters | "living" |


## Kinds

406 kinds of thing, by the shelf they are on in the studio.

### Models (45)

Real things at their true size and weight, from NVIDIA's SimReady dataset; `docs/ASSETS.md` lists each with its source. A model has no settings of its own but can be scaled. Some have shelves (`decks`): flat tops a thing can be stood on.

`asset:forklift` Pallet stacker · `asset:bicycle` Bicycle · `asset:pallet` Pallet · `asset:cake` Cake · `asset:cone` Traffic cone · `asset:box_a` Cardboard box · `asset:box_b` Cardboard box · `asset:box_c` Cardboard box · `asset:box_blue` Blue box · `asset:box_cube` Cube box · `asset:crate` Crate · `asset:tire` Tire · `asset:wetsign` Wet floor sign · `asset:trashcan` Trash can · `asset:drum` Plastic drum · `asset:bucket` Bucket · `asset:can` Drink can · `asset:tin` Tin can · `asset:apple` Apple · `asset:orange` Orange · `asset:banana` Banana · `asset:cereal` Cereal box · `asset:mug` Mug · `asset:rubiks` Rubik's cube · `asset:post` Delineator post · `asset:monitor` Monitor · `asset:fence` Metal fence · `asset:locker` Locker with a bench (3 shelves) · `asset:marble` Marble · `asset:toaster` Toaster · `asset:stepladder` Step ladder · `asset:rack` Warehouse rack (2 shelves) · `asset:rollladder` Rolling ladder · `asset:barrier` Barrier with a screen · `asset:floorsign` Floor sign · `asset:coffeetable` Coffee table (1 shelf) · `asset:baseball` Baseball · `asset:padchair` Padded chair · `asset:stool` Wooden stool (1 shelf) · `asset:sidetable` Side table (1 shelf) · `asset:stove` Gas stove · `asset:woodchair` Wooden chair · `asset:barrel` Plastic barrel · `asset:woodcrate` Wooden crate · `asset:tricycle` Tricycle

### Vehicles (10)

**`asset:gen_dinghy`** Sailing dinghy. Body: dynamic; can be scaled.

| Setting | May be | Starts as |
|---|---|---|
| `driver` | `auto`, `nobody`, `traveller`, `reed`, `crane`, `porter`, `tenant`, `courier`, `dockhand`, `racer`, `pilot`, `champion`, `weaver`, `fisherman`, `keeper`, `farmer`, `swordsman`, `brigand`, `brawler`, `scout`, `dancer`, `stone`, `child`, `merchant`, `cook`, `monk`, `warden`, `surfer` | "auto" |

**`asset:gen_seaplane`** Seaplane. Body: dynamic; can be scaled; comes with `fly`.

| Setting | May be | Starts as |
|---|---|---|
| `paint` | three numbers from 0 to 1: red, green, blue | [0.71, 0.261, 0.225] |

**`asset:gen_racer`** Old racing car. Body: dynamic; can be scaled; comes with `drive`, `enter`.

| Setting | May be | Starts as |
|---|---|---|
| `paint` | three numbers from 0 to 1: red, green, blue | [0.181, 0.317, 0.323] |
| `driver` | `auto`, `nobody`, `traveller`, `reed`, `crane`, `porter`, `tenant`, `courier`, `dockhand`, `racer`, `pilot`, `champion`, `weaver`, `fisherman`, `keeper`, `farmer`, `swordsman`, `brigand`, `brawler`, `scout`, `dancer`, `stone`, `child`, `merchant`, `cook`, `monk`, `warden`, `surfer` | "auto" |

**`asset:gen_van`** Camper van. Body: dynamic; can be scaled; comes with `drive`, `enter`.

| Setting | May be | Starts as |
|---|---|---|
| `paint` | three numbers from 0 to 1: red, green, blue | [0.314, 0.509, 0.485] |

**`asset:gen_tractor`** Farm tractor. Body: dynamic; can be scaled; comes with `drive`, `enter`.

| Setting | May be | Starts as |
|---|---|---|
| `paint` | three numbers from 0 to 1: red, green, blue | [0.556, 0.22, 0.198] |
| `driver` | `auto`, `nobody`, `traveller`, `reed`, `crane`, `porter`, `tenant`, `courier`, `dockhand`, `racer`, `pilot`, `champion`, `weaver`, `fisherman`, `keeper`, `farmer`, `swordsman`, `brigand`, `brawler`, `scout`, `dancer`, `stone`, `child`, `merchant`, `cook`, `monk`, `warden`, `surfer` | "auto" |

**`asset:gen_riverboat`** River boat. Body: dynamic; can be scaled; comes with `sail`, `enter`. No settings.

**`asset:gen_tug`** Harbour tug. Body: dynamic; can be scaled; comes with `sail`, `enter`.

| Setting | May be | Starts as |
|---|---|---|
| `paint` | three numbers from 0 to 1: red, green, blue | [0.263, 0.342, 0.266] |

**`vehicle:car`** Car. Body: dynamic; comes with `drive`, `enter`.

| Setting | May be | Starts as |
|---|---|---|
| `color` | three numbers from 0 to 1: red, green, blue | [0.8, 0.22, 0.16] |
| `trim` | three numbers from 0 to 1: red, green, blue | [0.93, 0.91, 0.86] |

**`vehicle:plane`** Aeroplane. Body: dynamic; comes with `fly`.

| Setting | May be | Starts as |
|---|---|---|
| `color` | three numbers from 0 to 1: red, green, blue | [0.9, 0.72, 0.16] |
| `trim` | three numbers from 0 to 1: red, green, blue | [0.16, 0.24, 0.42] |

**`vehicle:boat`** Sailing dinghy. Body: dynamic; comes with `sail`, `enter`.

| Setting | May be | Starts as |
|---|---|---|
| `color` | three numbers from 0 to 1: red, green, blue | [0.55, 0.37, 0.22] |
| `trim` | three numbers from 0 to 1: red, green, blue | [0.86, 0.84, 0.78] |
| `driver` | `auto`, `nobody`, `traveller`, `reed`, `crane`, `porter`, `tenant`, `courier`, `dockhand`, `racer`, `pilot`, `champion`, `weaver`, `fisherman`, `keeper`, `farmer`, `swordsman`, `brigand`, `brawler`, `scout`, `dancer`, `stone`, `child`, `merchant`, `cook`, `monk`, `warden`, `surfer` | "auto" |

### Village (19)

**`asset:gen_lighthouse`** Lighthouse. Body: fixed; can be scaled; comes with `light`. No settings.

**`asset:gen_boulder`** Mossy boulder. Body: fixed; can be scaled. No settings.

**`asset:gen_oakdoor`** Arched oak doors. Body: fixed; can be scaled. No settings.

**`asset:gen_window`** Shuttered window. Body: fixed; can be scaled. No settings.

**`asset:gen_streetlamp`** Cast-iron street lamp. Body: fixed; can be scaled; comes with `light`. No settings.

**`asset:gen_cart`** Market cart. Body: dynamic; can be scaled. No settings.

**`asset:gen_well`** Village well. Body: fixed; can be scaled. No settings.

**`asset:gen_waterwheel`** Water wheel. Body: fixed; can be scaled; comes with `works`. No settings.

**`asset:gen_stall`** Market stall. Body: fixed; can be scaled. No settings.

**`asset:gen_bell`** Bell in its frame. Body: fixed; can be scaled; comes with `works`. No settings.

**`asset:gen_guardian`** Stone guardian. Body: fixed; can be scaled. No settings.

**`asset:gen_basin`** Stone water basin. Body: fixed; can be scaled. No settings.

**`asset:gen_letterbox`** Letterbox. Body: fixed; can be scaled.

| Setting | May be | Starts as |
|---|---|---|
| `paint` | three numbers from 0 to 1: red, green, blue | [0.652, 0.367, 0.228] |

**`asset:gen_barricade`** Sandbag barricade. Body: dynamic; can be scaled. No settings.

**`asset:gen_lantern`** Stone lantern. Body: fixed; can be scaled; comes with `light`. No settings.

**`asset:gen_barrels`** Barrels and buckets. Body: fixed; can be scaled. No settings.

**`asset:gen_woodshed`** Woodshed. Body: fixed; can be scaled. No settings.

**`asset:gen_shrine`** Small shrine. Body: fixed; can be scaled; comes with `light`. No settings.

**`asset:gen_scarecrow`** Scarecrow. Body: fixed; can be scaled. No settings.

### Home (5)

**`asset:gen_armchair`** Armchair. Body: dynamic; can be scaled.

| Setting | May be | Starts as |
|---|---|---|
| `paint` | three numbers from 0 to 1: red, green, blue | [0.531, 0.351, 0.108] |

**`asset:gen_chest`** Treasure chest. Body: dynamic; can be scaled.

| Setting | May be | Starts as |
|---|---|---|
| `paint` | three numbers from 0 to 1: red, green, blue | [0.252, 0.424, 0.412] |

**`asset:gen_gramophone`** Gramophone. Body: dynamic; can be scaled; comes with `works`. No settings.

**`asset:gen_stove`** Iron stove. Body: dynamic; can be scaled; comes with `light`. No settings.

**`asset:gen_jar`** Jar with a ladle. Body: fixed; can be scaled. No settings.

### Sets (2)

**`set:alley`** Misty alley. Body: fixed. No settings.

**`set:flat`** The flat. Body: fixed. No settings.

### Shapes (7)

**`shape:box`** Box. Body: dynamic.

| Setting | May be | Starts as |
|---|---|---|
| `size` | three numbers, each from 0.05 to 200 m | [1, 1, 1] |
| `color` | three numbers from 0 to 1: red, green, blue | [0.74, 0.7, 0.62] |
| `mat` | `plain`, `wood`, `stone`, `plaster`, `tile`, `thatch`, `metal`, `rubber`, `ice`, `glass`, `paint`, a surface of the library or `mat:<id>` (see Materials) | "plain" |

**`shape:throw`** Cloth laid over. Body: none.

| Setting | May be | Starts as |
|---|---|---|
| `size` | two numbers, each from 0.3 to 8 m | [1.8, 1.8] |
| `stiff` | a number from 0.02 to 0.9 | 0.16 |
| `color` | three numbers from 0 to 1: red, green, blue | [0.72, 0.66, 0.54] |
| `mat` | `plain`, `wood`, `stone`, `plaster`, `tile`, `thatch`, `metal`, `rubber`, `ice`, `glass`, `paint`, a surface of the library or `mat:<id>` (see Materials) | "plain" |

**`shape:ball`** Ball. Body: dynamic.

| Setting | May be | Starts as |
|---|---|---|
| `radius` | a number from 0.03 to 50 m | 0.5 |
| `color` | three numbers from 0 to 1: red, green, blue | [0.85, 0.36, 0.26] |
| `mat` | `plain`, `wood`, `stone`, `plaster`, `tile`, `thatch`, `metal`, `rubber`, `ice`, `glass`, `paint`, a surface of the library or `mat:<id>` (see Materials) | "rubber" |

**`shape:cylinder`** Cylinder. Body: dynamic.

| Setting | May be | Starts as |
|---|---|---|
| `radius` | a number from 0.03 to 50 m | 0.5 |
| `height` | a number from 0.03 to 200 m | 1 |
| `color` | three numbers from 0 to 1: red, green, blue | [0.56, 0.6, 0.64] |
| `mat` | `plain`, `wood`, `stone`, `plaster`, `tile`, `thatch`, `metal`, `rubber`, `ice`, `glass`, `paint`, a surface of the library or `mat:<id>` (see Materials) | "metal" |

**`shape:ramp`** Ramp. Body: fixed.

| Setting | May be | Starts as |
|---|---|---|
| `size` | three numbers, each from 0.05 to 200 m | [2, 1, 3] |
| `color` | three numbers from 0 to 1: red, green, blue | [0.66, 0.6, 0.5] |
| `mat` | `plain`, `wood`, `stone`, `plaster`, `tile`, `thatch`, `metal`, `rubber`, `ice`, `glass`, `paint`, a surface of the library or `mat:<id>` (see Materials) | "wood" |

**`shape:cloth`** Cloth. Body: none; comes with `soft`.

| Setting | May be | Starts as |
|---|---|---|
| `size` | two numbers, each from 0.3 to 12 m | [1.8, 1.2] |
| `pin` | `top`, `top corners`, `side`, `top and bottom`, `nothing` | "top" |
| `slits` | a whole number from 0 to 8 | 0 |
| `gather` | a number from 1 to 2 | 1 |
| `cloth` | `silk`, `cotton`, `canvas` | "cotton" |
| `color` | three numbers from 0 to 1: red, green, blue | [0.17, 0.24, 0.4] |
| `trim` | three numbers from 0 to 1: red, green, blue | [0.92, 0.89, 0.8] |
| `pattern` | `plain`, `stripes`, `border`, `disc`, `checks`, `waves` | "plain" |

**`shape:softball`** Soft ball. Body: dynamic; comes with `soft`.

| Setting | May be | Starts as |
|---|---|---|
| `radius` | a number from 0.1 to 2 m | 0.35 |
| `mass` | a number from 0.05 to 60 kg | 0.8 |
| `color` | three numbers from 0 to 1: red, green, blue | [0.93, 0.42, 0.24] |
| `trim` | three numbers from 0 to 1: red, green, blue | [0.97, 0.9, 0.76] |

### Built (7)

**`build:slab`** Concrete slab. Body: none.

| Setting | May be | Starts as |
|---|---|---|
| `size` | two numbers, each from 1 to 400 m | [24, 18] |
| `bay` | a number from 0 to 50 m | 4 |
| `border` | true or false | true |
| `color` | three numbers from 0 to 1: red, green, blue | [0.6, 0.59, 0.57] |
| `paint` | three numbers from 0 to 1: red, green, blue | [0.86, 0.66, 0.13] |
| `mat` | `plain`, `wood`, `stone`, `plaster`, `tile`, `thatch`, `metal`, `rubber`, `ice`, `glass`, `paint`, a surface of the library or `mat:<id>` (see Materials) | "plain" |

**`build:container`** Shipping container. Body: fixed.

| Setting | May be | Starts as |
|---|---|---|
| `color` | three numbers from 0 to 1: red, green, blue | [0.56, 0.23, 0.17] |

**`build:wall`** Wall. Body: fixed.

| Setting | May be | Starts as |
|---|---|---|
| `size` | three numbers, each from 0.05 to 200 m | [4, 2.4, 0.25] |
| `color` | three numbers from 0 to 1: red, green, blue | [0.86, 0.83, 0.76] |
| `mat` | `plain`, `wood`, `stone`, `plaster`, `tile`, `thatch`, `metal`, `rubber`, `ice`, `glass`, `paint`, a surface of the library or `mat:<id>` (see Materials) | "plaster" |
| `style` | `plain`, `tiled roof` | "plain" |

**`build:doors`** Gate doors. Body: fixed.

| Setting | May be | Starts as |
|---|---|---|
| `size` | three numbers, each from 0.05 to 200 m | [3, 2.5, 0.18] |
| `color` | three numbers from 0 to 1: red, green, blue | [0.34, 0.22, 0.13] |

**`build:rails`** Riding ring. Body: fixed.

| Setting | May be | Starts as |
|---|---|---|
| `size` | two numbers, each from 6 to 200 m | [60, 40] |
| `height` | a number from 0.6 to 2.4 m | 1.3 |
| `gap` | a number from 0 to 20 m | 4 |
| `color` | three numbers from 0 to 1: red, green, blue | [0.9, 0.89, 0.85] |

**`build:trough`** Water trough. Body: fixed.

| Setting | May be | Starts as |
|---|---|---|
| `length` | a number from 0.6 to 6 m | 1.8 |
| `color` | three numbers from 0 to 1: red, green, blue | [0.52, 0.5, 0.46] |

**`item:bale`** Bale of straw. Body: dynamic.

| Setting | May be | Starts as |
|---|---|---|
| `color` | three numbers from 0 to 1: red, green, blue | [0.8, 0.68, 0.36] |

### Markings (3)

**`mark:line`** Painted line. Body: none.

| Setting | May be | Starts as |
|---|---|---|
| `length` | a number from 0.2 to 400 m | 4 |
| `width` | a number from 0.02 to 5 m | 0.1 |
| `color` | three numbers from 0 to 1: red, green, blue | [0.84, 0.84, 0.8] |

**`mark:hatch`** Hatched zone. Body: none.

| Setting | May be | Starts as |
|---|---|---|
| `size` | two numbers, each from 0.5 to 100 m | [5, 2.6] |
| `stripe` | a number from 0.04 to 1 m | 0.16 |
| `gap` | a number from 0.1 to 5 m | 0.5 |
| `color` | three numbers from 0 to 1: red, green, blue | [0.86, 0.66, 0.13] |

**`mark:bays`** Parking bays. Body: none.

| Setting | May be | Starts as |
|---|---|---|
| `count` | a whole number from 1 to 40 | 3 |
| `width` | a number from 0.5 to 20 m | 1.75 |
| `depth` | a number from 0.5 to 40 m | 2.5 |
| `color` | three numbers from 0 to 1: red, green, blue | [0.84, 0.84, 0.8] |

### Plants (18)

**`plant:pine`** Pine. Body: fixed.

| Setting | May be | Starts as |
|---|---|---|
| `scale` | a number from 0.3 to 3 | 1 |
| `seed` | a whole number from 0 to 9999 | 1 |

**`plant:oak`** Oak. Body: fixed.

| Setting | May be | Starts as |
|---|---|---|
| `scale` | a number from 0.3 to 3 | 1 |
| `seed` | a whole number from 0 to 9999 | 1 |

**`plant:cherry`** Cherry tree. Body: fixed.

| Setting | May be | Starts as |
|---|---|---|
| `scale` | a number from 0.3 to 3 | 1 |
| `seed` | a whole number from 0 to 9999 | 1 |

**`plant:willow`** Willow. Body: fixed.

| Setting | May be | Starts as |
|---|---|---|
| `scale` | a number from 0.3 to 3 | 1 |
| `seed` | a whole number from 0 to 9999 | 1 |

**`plant:bamboo`** Bamboo. Body: fixed.

| Setting | May be | Starts as |
|---|---|---|
| `scale` | a number from 0.3 to 3 | 1 |
| `seed` | a whole number from 0 to 9999 | 1 |

**`plant:shrub`** Shrub. Body: fixed.

| Setting | May be | Starts as |
|---|---|---|
| `scale` | a number from 0.3 to 3 | 1 |
| `seed` | a whole number from 0 to 9999 | 1 |

**`plant:boulder`** Boulder. Body: fixed.

| Setting | May be | Starts as |
|---|---|---|
| `radius` | a number from 0.2 to 6 m | 0.8 |
| `seed` | a whole number from 0 to 9999 | 1 |

**`plant:daisies`** Daisies. Body: none.

| Setting | May be | Starts as |
|---|---|---|
| `across` | a number from 0.6 to 30 m | 3 |
| `thick` | a number from 0.1 to 1 | 0.55 |
| `seed` | a whole number from 0 to 9999 | 1 |

**`plant:lupines`** Lupines. Body: none.

| Setting | May be | Starts as |
|---|---|---|
| `across` | a number from 0.6 to 30 m | 3 |
| `thick` | a number from 0.1 to 1 | 0.55 |
| `seed` | a whole number from 0 to 9999 | 1 |

**`plant:spiderlilies`** Spider lilies. Body: none.

| Setting | May be | Starts as |
|---|---|---|
| `across` | a number from 0.6 to 30 m | 3 |
| `thick` | a number from 0.1 to 1 | 0.55 |
| `seed` | a whole number from 0 to 9999 | 1 |

**`plant:cushions`** Alpine cushions. Body: none.

| Setting | May be | Starts as |
|---|---|---|
| `across` | a number from 0.6 to 30 m | 3 |
| `thick` | a number from 0.1 to 1 | 0.55 |
| `seed` | a whole number from 0 to 9999 | 1 |

**`plant:wheat`** Wheat. Body: none.

| Setting | May be | Starts as |
|---|---|---|
| `across` | a number from 0.6 to 30 m | 6 |
| `thick` | a number from 0.1 to 1 | 0.9 |
| `seed` | a whole number from 0 to 9999 | 1 |

**`plant:cattails`** Cattails. Body: none.

| Setting | May be | Starts as |
|---|---|---|
| `across` | a number from 0.6 to 30 m | 3 |
| `thick` | a number from 0.1 to 1 | 0.55 |
| `seed` | a whole number from 0 to 9999 | 1 |

**`plant:lotus`** Lotus. Body: none.

| Setting | May be | Starts as |
|---|---|---|
| `across` | a number from 0.6 to 30 m | 3 |
| `thick` | a number from 0.1 to 1 | 0.55 |
| `seed` | a whole number from 0 to 9999 | 1 |

**`plant:spruce`** Spruce. Body: fixed.

| Setting | May be | Starts as |
|---|---|---|
| `scale` | a number from 0.3 to 3 | 1 |
| `seed` | a whole number from 0 to 9999 | 1 |

**`plant:dwarfpine`** Dwarf pine. Body: fixed.

| Setting | May be | Starts as |
|---|---|---|
| `scale` | a number from 0.3 to 3 | 1 |
| `seed` | a whole number from 0 to 9999 | 1 |

**`plant:deadtree`** Dead tree. Body: fixed.

| Setting | May be | Starts as |
|---|---|---|
| `scale` | a number from 0.3 to 3 | 1 |
| `seed` | a whole number from 0 to 9999 | 1 |

**`nature:belt`** Meadow belt. Body: fixed.

| Setting | May be | Starts as |
|---|---|---|
| `inner` | a number from 2 to 300 m | 21 |
| `outer` | a number from 4 to 400 m | 46 |
| `far` | a number from 10 to 600 m | 150 |
| `trees` | a whole number from 0 to 80 | 20 |
| `boulders` | a whole number from 0 to 80 | 14 |
| `shrubs` | a whole number from 0 to 400 | 90 |
| `flowers` | a whole number from 0 to 2000 | 320 |
| `farTrees` | a whole number from 0 to 600 | 130 |
| `seed` | a whole number from 0 to 9999 | 1 |

### Game (11)

**`item:coin`** Coin. Body: none; comes with `pickup`, `spin`.

| Setting | May be | Starts as |
|---|---|---|
| `size` | a number from 0.1 to 5 m | 0.5 |
| `color` | three numbers from 0 to 1: red, green, blue | [1, 0.76, 0.22] |

**`item:gem`** Gem. Body: none; comes with `pickup`, `spin`.

| Setting | May be | Starts as |
|---|---|---|
| `size` | a number from 0.1 to 5 m | 0.45 |
| `color` | three numbers from 0 to 1: red, green, blue | [0.3, 0.85, 1] |

**`item:heart`** Heart. Body: none; comes with `pickup`, `spin`.

| Setting | May be | Starts as |
|---|---|---|
| `size` | a number from 0.1 to 5 m | 0.5 |
| `color` | three numbers from 0 to 1: red, green, blue | [0.95, 0.25, 0.32] |

**`item:star`** Star. Body: none; comes with `pickup`, `spin`.

| Setting | May be | Starts as |
|---|---|---|
| `size` | a number from 0.1 to 5 m | 0.6 |
| `color` | three numbers from 0 to 1: red, green, blue | [1, 0.86, 0.3] |

**`item:sling`** Sling. Body: fixed; comes with `player`, `sling`.

| Setting | May be | Starts as |
|---|---|---|
| `color` | three numbers from 0 to 1: red, green, blue | [0.46, 0.3, 0.17] |

**`item:flag`** Finish flag. Body: fixed; comes with `trigger`.

| Setting | May be | Starts as |
|---|---|---|
| `height` | a number from 0.8 to 20 m | 2.6 |
| `color` | three numbers from 0 to 1: red, green, blue | [0.86, 0.2, 0.18] |

**`item:gate`** Gate. Body: fixed; comes with `trigger`.

| Setting | May be | Starts as |
|---|---|---|
| `width` | a number from 1 to 60 m | 4 |
| `height` | a number from 1 to 30 m | 3 |
| `color` | three numbers from 0 to 1: red, green, blue | [0.95, 0.62, 0.16] |

**`item:ring`** Ring. Body: none; comes with `trigger`.

| Setting | May be | Starts as |
|---|---|---|
| `radius` | a number from 0.5 to 40 m | 3 |
| `color` | three numbers from 0 to 1: red, green, blue | [1, 0.78, 0.25] |

**`item:spikes`** Spikes. Body: fixed; comes with `hazard`.

| Setting | May be | Starts as |
|---|---|---|
| `size` | two numbers, each from 0.4 to 60 m | [2, 1] |
| `color` | three numbers from 0 to 1: red, green, blue | [0.78, 0.2, 0.16] |

**`item:pad`** Platform. Body: fixed.

| Setting | May be | Starts as |
|---|---|---|
| `size` | three numbers, each from 0.2 to 200 m | [3, 0.4, 3] |
| `color` | three numbers from 0 to 1: red, green, blue | [0.55, 0.5, 0.42] |
| `mat` | `plain`, `wood`, `stone`, `plaster`, `tile`, `thatch`, `metal`, `rubber`, `ice`, `glass`, `paint`, a surface of the library or `mat:<id>` (see Materials) | "stone" |
| `trim` | three numbers from 0 to 1: red, green, blue | [0.95, 0.72, 0.2] |

**`item:jump`** Fence to jump. Body: fixed; comes with `trigger`.

| Setting | May be | Starts as |
|---|---|---|
| `width` | a number from 1.5 to 8 m | 3.4 |
| `height` | a number from 0.3 to 1.3 m | 0.8 |
| `color` | three numbers from 0 to 1: red, green, blue | [0.8, 0.18, 0.14] |
| `stand` | three numbers from 0 to 1: red, green, blue | [0.92, 0.91, 0.87] |

### Hamlet (39)

**`hamlet:house`** House. Body: fixed.

| Setting | May be | Starts as |
|---|---|---|
| `tier` | a whole number from 1 to 2 | 1 |
| `plinth` | a number from 0.15 to 2.5 m | 0.45 |
| `built` | a number from 0 to 1 | 1 |

**`hamlet:store`** Storehouse. Body: fixed.

| Setting | May be | Starts as |
|---|---|---|
| `tier` | a whole number from 1 to 2 | 1 |
| `plinth` | a number from 0.15 to 2.5 m | 0.45 |
| `built` | a number from 0 to 1 | 1 |

**`hamlet:tower`** Watchtower. Body: fixed.

| Setting | May be | Starts as |
|---|---|---|
| `tier` | a whole number from 1 to 2 | 1 |
| `plinth` | a number from 0.15 to 2.5 m | 0.45 |
| `built` | a number from 0 to 1 | 1 |

**`hamlet:workshop`** Workshop. Body: fixed.

| Setting | May be | Starts as |
|---|---|---|
| `tier` | a whole number from 1 to 2 | 1 |
| `plinth` | a number from 0.15 to 2.5 m | 0.45 |
| `built` | a number from 0 to 1 | 1 |

**`hamlet:market`** Market. Body: fixed.

| Setting | May be | Starts as |
|---|---|---|
| `tier` | a whole number from 1 to 2 | 1 |
| `plinth` | a number from 0.15 to 2.5 m | 0.45 |
| `built` | a number from 0 to 1 | 1 |

**`hamlet:school`** School. Body: fixed.

| Setting | May be | Starts as |
|---|---|---|
| `plinth` | a number from 0.15 to 2.5 m | 0.45 |
| `built` | a number from 0 to 1 | 1 |

**`hamlet:mill`** Water mill. Body: fixed.

| Setting | May be | Starts as |
|---|---|---|
| `plinth` | a number from 0.15 to 2.5 m | 0.45 |
| `built` | a number from 0 to 1 | 1 |

**`hamlet:field`** Rice field. Body: none.

| Setting | May be | Starts as |
|---|---|---|
| `built` | a number from 0 to 1 | 1 |

**`hamlet:bridge`** Timber bridge. Body: fixed.

| Setting | May be | Starts as |
|---|---|---|
| `length` | a number from 5 to 40 m | 10 |
| `drop` | a number from 0.4 to 8 m | 1.6 |
| `built` | a number from 0 to 1 | 1 |

**`hamlet:lantern`** Road lantern. Body: fixed. No settings.

**`hamlet:teahouse`** Tea house. Body: fixed. No settings.

**`hamlet:spring`** Hot spring. Body: fixed. No settings.

**`hamlet:kiln`** Climbing kiln. Body: fixed. No settings.

**`hamlet:stones`** Standing stones. Body: fixed.

| Setting | May be | Starts as |
|---|---|---|
| `marks` | true or false | false |

**`hamlet:greattree`** Great tree. Body: fixed. No settings.

**`hamlet:jizo`** Wayside statues. Body: fixed. No settings.

**`hamlet:pier`** Fishing stage. Body: fixed.

| Setting | May be | Starts as |
|---|---|---|
| `length` | a number from 3 to 20 m | 7 |
| `drop` | a number from 0.4 to 10 m | 3 |

**`hamlet:mine`** Old mine. Body: fixed. No settings.

**`hamlet:graves`** Old stones. Body: fixed. No settings.

**`hamlet:beacon`** Beacon. Body: fixed. No settings.

**`hamlet:shrine`** Wayside shrine. Body: fixed.

| Setting | May be | Starts as |
|---|---|---|
| `season` | `spring`, `summer`, `autumn`, `winter` | "spring" |
| `awake` | true or false | false |

**`hamlet:toro`** Stone lantern. Body: fixed.

| Setting | May be | Starts as |
|---|---|---|
| `lit` | true or false | true |

**`hamlet:brazier`** Brazier. Body: fixed.

| Setting | May be | Starts as |
|---|---|---|
| `lit` | true or false | true |

**`hamlet:bellhouse`** Bell house. Body: fixed.

| Setting | May be | Starts as |
|---|---|---|
| `bell` | `none`, `stone`, `bronze` | "bronze" |

**`hamlet:waymark`** Waymark. Body: fixed. No settings.

**`hamlet:sign`** Signboard. Body: fixed. No settings.

**`hamlet:target`** Straw target. Body: fixed; comes with `health`. No settings.

**`hamlet:coin`** Mon coin. Body: none; comes with `pickup`, `spin`. No settings.

**`hamlet:blossom`** Blossom. Body: none; comes with `pickup`, `spin`. No settings.

**`hamlet:pearl`** Pearl. Body: none; comes with `pickup`, `spin`. No settings.

**`hamlet:thorn`** Hush thorn. Body: fixed; comes with `hazard`, `health`. No settings.

**`hamlet:knot`** Hush knot. Body: fixed; comes with `health`. No settings.

**`hamlet:glass`** Hush glass. Body: fixed.

| Setting | May be | Starts as |
|---|---|---|
| `crystals` | a whole number from 3 to 24 | 9 |
| `spread` | a number from 0.5 to 5 m | 1.5 |

**`hamlet:heron`** Heron. Body: none.

| Setting | May be | Starts as |
|---|---|---|
| `white` | true or false | false |

**`hamlet:deer`** Deer. Body: none.

| Setting | May be | Starts as |
|---|---|---|
| `stag` | true or false | false |

**`hamlet:fox`** Fox. Body: none. No settings.

**`hamlet:hare`** Hare. Body: none.

| Setting | May be | Starts as |
|---|---|---|
| `white` | true or false | false |

**`hamlet:tanuki`** Tanuki. Body: none. No settings.

**`hamlet:owl`** Owl. Body: none. No settings.

### Effects (25)

**`effect:smoke`** Smoke. Body: none; comes with `emit`. No settings.

**`effect:campfire`** Camp fire. Body: fixed; comes with `emit`, `light`. No settings.

**`effect:candle`** Candle. Body: dynamic; comes with `emit`, `light`. No settings.

**`effect:moths`** Moths at a lamp. Body: none; comes with `emit`. No settings.

**`effect:steam`** Steam. Body: dynamic; comes with `emit`. No settings.

**`effect:fireflies`** Fireflies. Body: none; comes with `emit`. No settings.

**`effect:petals`** Falling petals. Body: none; comes with `emit`. No settings.

**`effect:leaves`** Falling leaves. Body: none; comes with `emit`. No settings.

**`effect:pollen`** Motes in a sunbeam. Body: none; comes with `emit`. No settings.

**`effect:waterfall`** Waterfall spray and mist. Body: none; comes with `emit`. No settings.

**`effect:fountain`** Fountain. Body: fixed; comes with `emit`. No settings.

**`effect:bubbles`** Bubbles. Body: none; comes with `emit`. No settings.

**`effect:mist`** Ground mist. Body: none; comes with `fluid`. No settings.

**`effect:ink`** Ink in water. Body: none; comes with `fluid`. No settings.

**`effect:tallgrass`** Tall grass. Body: none; comes with `fluid`. No settings.

**`water:fall`** Waterfall. Body: fixed; comes with `emit`.

| Setting | May be | Starts as |
|---|---|---|
| `height` | a number from 0.8 to 9 m | 2 |
| `width` | a number from 0.5 to 6 m | 1.2 |
| `seed` | a whole number from 0 to 9999 | 1 |

**`water:basin`** Basin of water. Body: fixed.

| Setting | May be | Starts as |
|---|---|---|
| `size` | three numbers, each from 0.4 to 4 m | [1.6, 0.5, 1] |
| `fill` | a number from 0 to 0.95 | 0.6 |
| `pour` | a number from 0 to 1 | 0.5 |

**`water:pond`** Pond. Body: fixed.

| Setting | May be | Starts as |
|---|---|---|
| `size` | two numbers, each from 1 to 24 m | [4.4, 3.2] |
| `shape` | `round`, `bean`, `wild`, `square` | "bean" |
| `depth` | a number from 0.2 to 2 m | 0.7 |
| `rim` | `stones`, `low stones`, `none` | "stones" |
| `clarity` | a number from 0 to 1 | 0.7 |
| `water` | three numbers from 0 to 1: red, green, blue | [0.03, 0.075, 0.055] |
| `lilies` | a whole number from 0 to 60 | 9 |
| `seed` | a whole number from 0 to 9999 | 1 |

**`water:break`** Waves that break. Body: none.

| Setting | May be | Starts as |
|---|---|---|
| `height` | a number from 0.3 to 6 m | 1.8 |
| `length` | a number from 10 to 400 m | 90 |
| `side` | `right`, `left`, `both` | "right" |
| `peel` | a number from 1.5 to 25 m/s | 5.5 |
| `character` | a number from 0 to 1 | 0.5 |
| `period` | a number from 5 to 40 s | 11 |
| `waves` | a whole number from 1 to 12 | 4 |
| `lull` | a number from 0 to 120 s | 12 |
| `vary` | a number from 0 to 1 | 0.3 |
| `build` | a number from 0 to 1 | 0 |
| `blown` | a number from 0 to 1 | 0.4 |
| `dolphins` | a whole number from 0 to 8 | 0 |
| `whales` | a whole number from 0 to 2 | 0 |
| `birds` | a whole number from 0 to 30 | 0 |
| `seed` | a whole number from 0 to 9999 | 1 |

**`water:break-point`** A long point wave. Body: none.

| Setting | May be | Starts as |
|---|---|---|
| `height` | a number from 0.3 to 6 m | 1.7 |
| `length` | a number from 10 to 400 m | 260 |
| `side` | `right`, `left`, `both` | "right" |
| `peel` | a number from 1.5 to 25 m/s | 5.2 |
| `character` | a number from 0 to 1 | 0.38 |
| `period` | a number from 5 to 40 s | 13 |
| `waves` | a whole number from 1 to 12 | 5 |
| `lull` | a number from 0 to 120 s | 14 |
| `vary` | a number from 0 to 1 | 0.25 |
| `build` | a number from 0 to 1 | 0 |
| `blown` | a number from 0 to 1 | 0.5 |
| `dolphins` | a whole number from 0 to 8 | 0 |
| `whales` | a whole number from 0 to 2 | 0 |
| `birds` | a whole number from 0 to 30 | 0 |
| `seed` | a whole number from 0 to 9999 | 1 |

**`water:break-reef`** A hollow reef wave. Body: none.

| Setting | May be | Starts as |
|---|---|---|
| `height` | a number from 0.3 to 6 m | 2.3 |
| `length` | a number from 10 to 400 m | 80 |
| `side` | `right`, `left`, `both` | "right" |
| `peel` | a number from 1.5 to 25 m/s | 7.6 |
| `character` | a number from 0 to 1 | 1 |
| `period` | a number from 5 to 40 s | 12 |
| `waves` | a whole number from 1 to 12 | 3 |
| `lull` | a number from 0 to 120 s | 16 |
| `vary` | a number from 0 to 1 | 0.2 |
| `build` | a number from 0 to 1 | 0 |
| `blown` | a number from 0 to 1 | 0.9 |
| `dolphins` | a whole number from 0 to 8 | 0 |
| `whales` | a whole number from 0 to 2 | 0 |
| `birds` | a whole number from 0 to 30 | 0 |
| `seed` | a whole number from 0 to 9999 | 1 |

**`water:break-peak`** A beach peak. Body: none.

| Setting | May be | Starts as |
|---|---|---|
| `height` | a number from 0.3 to 6 m | 1.3 |
| `length` | a number from 10 to 400 m | 46 |
| `side` | `right`, `left`, `both` | "both" |
| `peel` | a number from 1.5 to 25 m/s | 4.6 |
| `character` | a number from 0 to 1 | 0.5 |
| `period` | a number from 5 to 40 s | 8 |
| `waves` | a whole number from 1 to 12 | 4 |
| `lull` | a number from 0 to 120 s | 8 |
| `vary` | a number from 0 to 1 | 0.6 |
| `build` | a number from 0 to 1 | 0 |
| `blown` | a number from 0 to 1 | 0.3 |
| `dolphins` | a whole number from 0 to 8 | 0 |
| `whales` | a whole number from 0 to 2 | 0 |
| `birds` | a whole number from 0 to 30 | 0 |
| `seed` | a whole number from 0 to 9999 | 1 |

**`water:break-rollers`** Rollers. Body: none.

| Setting | May be | Starts as |
|---|---|---|
| `height` | a number from 0.3 to 6 m | 0.9 |
| `length` | a number from 10 to 400 m | 160 |
| `side` | `right`, `left`, `both` | "right" |
| `peel` | a number from 1.5 to 25 m/s | 4 |
| `character` | a number from 0 to 1 | 0.05 |
| `period` | a number from 5 to 40 s | 9 |
| `waves` | a whole number from 1 to 12 | 6 |
| `lull` | a number from 0 to 120 s | 10 |
| `vary` | a number from 0 to 1 | 0.2 |
| `build` | a number from 0 to 1 | 0 |
| `blown` | a number from 0 to 1 | 0.1 |
| `dolphins` | a whole number from 0 to 8 | 0 |
| `whales` | a whole number from 0 to 2 | 0 |
| `birds` | a whole number from 0 to 30 | 0 |
| `seed` | a whole number from 0 to 9999 | 1 |

**`water:break-wedge`** A wedge. Body: none.

| Setting | May be | Starts as |
|---|---|---|
| `height` | a number from 0.3 to 6 m | 2.8 |
| `length` | a number from 10 to 400 m | 38 |
| `side` | `right`, `left`, `both` | "right" |
| `peel` | a number from 1.5 to 25 m/s | 5 |
| `character` | a number from 0 to 1 | 0.9 |
| `period` | a number from 5 to 40 s | 10 |
| `waves` | a whole number from 1 to 12 | 3 |
| `lull` | a number from 0 to 120 s | 12 |
| `vary` | a number from 0 to 1 | 0.5 |
| `build` | a number from 0 to 1 | 0 |
| `blown` | a number from 0 to 1 | 0.6 |
| `dolphins` | a whole number from 0 to 8 | 0 |
| `whales` | a whole number from 0 to 2 | 0 |
| `birds` | a whole number from 0 to 30 | 0 |
| `seed` | a whole number from 0 to 9999 | 1 |

**`water:break-big`** A big wave over a bank. Body: none.

| Setting | May be | Starts as |
|---|---|---|
| `height` | a number from 0.3 to 6 m | 5.5 |
| `length` | a number from 10 to 400 m | 150 |
| `side` | `right`, `left`, `both` | "right" |
| `peel` | a number from 1.5 to 25 m/s | 10.5 |
| `character` | a number from 0 to 1 | 0.75 |
| `period` | a number from 5 to 40 s | 17 |
| `waves` | a whole number from 1 to 12 | 3 |
| `lull` | a number from 0 to 120 s | 24 |
| `vary` | a number from 0 to 1 | 0.15 |
| `build` | a number from 0 to 1 | 0 |
| `blown` | a number from 0 to 1 | 0.8 |
| `dolphins` | a whole number from 0 to 8 | 0 |
| `whales` | a whole number from 0 to 2 | 0 |
| `birds` | a whole number from 0 to 30 | 0 |
| `seed` | a whole number from 0 to 9999 | 1 |

### Animals (26)

**`creature:deer`** Deer. Body: none.

| Setting | May be | Starts as |
|---|---|---|
| `count` | a whole number from 1 to 24 | 4 |
| `range` | a number from 1 to 60 m | 9 |
| `size` | a number from 0.5 to 2 | 1 |
| `seed` | a whole number from 0 to 9999 | 1 |

**`creature:stag`** Stag. Body: none.

| Setting | May be | Starts as |
|---|---|---|
| `count` | a whole number from 1 to 24 | 1 |
| `range` | a number from 1 to 60 m | 10 |
| `size` | a number from 0.5 to 2 | 1 |
| `seed` | a whole number from 0 to 9999 | 1 |

**`creature:fox`** Fox. Body: none.

| Setting | May be | Starts as |
|---|---|---|
| `count` | a whole number from 1 to 24 | 1 |
| `range` | a number from 1 to 60 m | 12 |
| `size` | a number from 0.5 to 2 | 1 |
| `seed` | a whole number from 0 to 9999 | 1 |

**`creature:hare`** Hares. Body: none.

| Setting | May be | Starts as |
|---|---|---|
| `count` | a whole number from 1 to 24 | 3 |
| `range` | a number from 1 to 60 m | 6 |
| `size` | a number from 0.5 to 2 | 1 |
| `seed` | a whole number from 0 to 9999 | 1 |

**`creature:snowhare`** Snow hares. Body: none.

| Setting | May be | Starts as |
|---|---|---|
| `count` | a whole number from 1 to 24 | 3 |
| `range` | a number from 1 to 60 m | 6 |
| `size` | a number from 0.5 to 2 | 1 |
| `seed` | a whole number from 0 to 9999 | 1 |

**`creature:boar`** Wild boar. Body: none.

| Setting | May be | Starts as |
|---|---|---|
| `count` | a whole number from 1 to 24 | 3 |
| `range` | a number from 1 to 60 m | 7 |
| `size` | a number from 0.5 to 2 | 1 |
| `seed` | a whole number from 0 to 9999 | 1 |

**`creature:monkey`** Snow monkeys. Body: none.

| Setting | May be | Starts as |
|---|---|---|
| `count` | a whole number from 1 to 24 | 5 |
| `range` | a number from 1 to 60 m | 5 |
| `size` | a number from 0.5 to 2 | 1 |
| `seed` | a whole number from 0 to 9999 | 1 |

**`creature:tanuki`** Tanuki. Body: none.

| Setting | May be | Starts as |
|---|---|---|
| `count` | a whole number from 1 to 24 | 2 |
| `range` | a number from 1 to 60 m | 6 |
| `size` | a number from 0.5 to 2 | 1 |
| `seed` | a whole number from 0 to 9999 | 1 |

**`creature:raccoon`** Raccoons. Body: none.

| Setting | May be | Starts as |
|---|---|---|
| `count` | a whole number from 1 to 24 | 2 |
| `range` | a number from 1 to 60 m | 6 |
| `size` | a number from 0.5 to 2 | 1 |
| `seed` | a whole number from 0 to 9999 | 1 |

**`creature:sheep`** Sheep. Body: none.

| Setting | May be | Starts as |
|---|---|---|
| `count` | a whole number from 1 to 24 | 6 |
| `range` | a number from 1 to 60 m | 7 |
| `size` | a number from 0.5 to 2 | 1 |
| `seed` | a whole number from 0 to 9999 | 1 |

**`creature:cow`** Cows. Body: none.

| Setting | May be | Starts as |
|---|---|---|
| `count` | a whole number from 1 to 24 | 3 |
| `range` | a number from 1 to 60 m | 9 |
| `size` | a number from 0.5 to 2 | 1 |
| `seed` | a whole number from 0 to 9999 | 1 |

**`creature:dog`** Dog. Body: none.

| Setting | May be | Starts as |
|---|---|---|
| `count` | a whole number from 1 to 24 | 1 |
| `range` | a number from 1 to 60 m | 5 |
| `size` | a number from 0.5 to 2 | 1 |
| `seed` | a whole number from 0 to 9999 | 1 |

**`creature:cat`** Cat. Body: none.

| Setting | May be | Starts as |
|---|---|---|
| `count` | a whole number from 1 to 24 | 1 |
| `range` | a number from 1 to 60 m | 4 |
| `size` | a number from 0.5 to 2 | 1 |
| `seed` | a whole number from 0 to 9999 | 1 |

**`creature:crane`** Red-crowned cranes. Body: none.

| Setting | May be | Starts as |
|---|---|---|
| `count` | a whole number from 1 to 24 | 4 |
| `range` | a number from 1 to 60 m | 7 |
| `size` | a number from 0.5 to 2 | 1 |
| `aloft` | a number from 0 to 1 | 0 |
| `seed` | a whole number from 0 to 9999 | 1 |

**`creature:gull`** Gulls. Body: none.

| Setting | May be | Starts as |
|---|---|---|
| `count` | a whole number from 1 to 24 | 7 |
| `range` | a number from 1 to 60 m | 8 |
| `size` | a number from 0.5 to 2 | 1 |
| `aloft` | a number from 0 to 1 | 0.6 |
| `seed` | a whole number from 0 to 9999 | 1 |

**`creature:eagle`** Eagle. Body: none.

| Setting | May be | Starts as |
|---|---|---|
| `count` | a whole number from 1 to 24 | 1 |
| `range` | a number from 1 to 60 m | 26 |
| `size` | a number from 0.5 to 2 | 1 |
| `aloft` | a number from 0 to 1 | 1 |
| `seed` | a whole number from 0 to 9999 | 1 |

**`creature:crow`** Crows. Body: none.

| Setting | May be | Starts as |
|---|---|---|
| `count` | a whole number from 1 to 24 | 6 |
| `range` | a number from 1 to 60 m | 8 |
| `size` | a number from 0.5 to 2 | 1 |
| `aloft` | a number from 0 to 1 | 0.3 |
| `seed` | a whole number from 0 to 9999 | 1 |

**`creature:pigeon`** Pigeons. Body: none.

| Setting | May be | Starts as |
|---|---|---|
| `count` | a whole number from 1 to 24 | 6 |
| `range` | a number from 1 to 60 m | 4 |
| `size` | a number from 0.5 to 2 | 1 |
| `aloft` | a number from 0 to 1 | 0.2 |
| `seed` | a whole number from 0 to 9999 | 1 |

**`creature:koi`** Koi. Body: none.

| Setting | May be | Starts as |
|---|---|---|
| `count` | a whole number from 1 to 40 | 5 |
| `length` | a number from 0.15 to 1.2 m | 0.5 |
| `variety` | `mixed`, `kohaku`, `sanke`, `showa`, `tancho`, `shiro`, `hi`, `bekko`, `asagi`, `ogon`, `platinum`, `kujaku`, `chagoi`, `karasu` | "mixed" |
| `tame` | a number from 0 to 1 | 0.8 |
| `seed` | a whole number from 0 to 9999 | 1 |

**`creature:fry`** Small fry. Body: none.

| Setting | May be | Starts as |
|---|---|---|
| `count` | a whole number from 4 to 120 | 40 |
| `size` | a number from 0.5 to 3 | 1 |
| `seed` | a whole number from 0 to 9999 | 1 |

**`creature:duck`** Ducks. Body: none.

| Setting | May be | Starts as |
|---|---|---|
| `count` | a whole number from 1 to 12 | 2 |
| `size` | a number from 0.4 to 2 | 1 |
| `seed` | a whole number from 0 to 9999 | 1 |

**`creature:heron`** Heron. Body: none.

| Setting | May be | Starts as |
|---|---|---|
| `count` | a whole number from 1 to 3 | 1 |
| `size` | a number from 0.5 to 2 | 1 |
| `range` | a number from 1 to 20 m | 3 |
| `seed` | a whole number from 0 to 9999 | 1 |

**`creature:frog`** Frogs. Body: none.

| Setting | May be | Starts as |
|---|---|---|
| `count` | a whole number from 1 to 12 | 3 |
| `size` | a number from 0.5 to 3 | 1 |
| `range` | a number from 0.5 to 12 m | 2 |
| `seed` | a whole number from 0 to 9999 | 1 |

**`creature:dragonfly`** Dragonflies. Body: none.

| Setting | May be | Starts as |
|---|---|---|
| `count` | a whole number from 1 to 20 | 3 |
| `size` | a number from 0.5 to 4 | 1 |
| `range` | a number from 0.5 to 20 m | 3 |
| `seed` | a whole number from 0 to 9999 | 1 |

**`creature:butterfly`** Butterflies. Body: none.

| Setting | May be | Starts as |
|---|---|---|
| `count` | a whole number from 1 to 40 | 5 |
| `size` | a number from 0.5 to 4 | 1 |
| `range` | a number from 0.5 to 30 m | 4 |
| `seed` | a whole number from 0 to 9999 | 1 |

**`animal:horse`** Horse. Body: none; comes with `ride`.

| Setting | May be | Starts as |
|---|---|---|
| `coat` | `as made`, `chestnut`, `black`, `grey`, `palomino` | "as made" |
| `saddle` | true or false | true |
| `size` | a number from 0.6 to 1.2 | 1 |

### Road (9)

**`road:way`** Road. Body: none.

| Setting | May be | Starts as |
|---|---|---|
| `line` | line | [0,-16, 0,0, 6,16] |
| `width` | a number from 1 to 30 m | 7 |
| `closed` | true or false | false |
| `lines` | true or false | true |
| `kerbs` | true or false | false |
| `color` | three numbers from 0 to 1: red, green, blue | [0.62, 0.62, 0.62] |
| `mat` | `plain`, `wood`, `stone`, `plaster`, `tile`, `thatch`, `metal`, `rubber`, `ice`, `glass`, `paint`, a surface of the library or `mat:<id>` (see Materials) | "asphalt" |

**`road:gate`** Letter gate. Body: fixed.

| Setting | May be | Starts as |
|---|---|---|
| `width` | a number from 2.5 to 12 m | 6.6 |
| `height` | a number from 2.4 to 7 m | 3.9 |
| `color` | three numbers from 0 to 1: red, green, blue | [0.72, 0.3, 0.16] |

**`road:fence`** Rail fence. Body: fixed.

| Setting | May be | Starts as |
|---|---|---|
| `length` | a number from 1.5 to 24 m | 8 |
| `rise` | a number from -4 to 4 m | 0 |
| `seed` | a whole number from 0 to 999 | 1 |

**`road:wall`** Dry wall. Body: fixed.

| Setting | May be | Starts as |
|---|---|---|
| `length` | a number from 1 to 16 m | 6 |
| `rise` | a number from -4 to 4 m | 0 |
| `seed` | a whole number from 0 to 999 | 1 |

**`road:pole`** Wire pole. Body: fixed.

| Setting | May be | Starts as |
|---|---|---|
| `height` | a number from 3 to 14 m | 7.2 |
| `span` | a number from 0 to 80 m | 0 |
| `drop` | a number from -30 to 30 m | 0 |

**`road:stone`** Milestone. Body: fixed.

| Setting | May be | Starts as |
|---|---|---|
| `seed` | a whole number from 0 to 999 | 1 |

**`road:sign`** Finger post. Body: fixed.

| Setting | May be | Starts as |
|---|---|---|
| `arms` | a whole number from 1 to 4 | 2 |
| `seed` | a whole number from 0 to 999 | 1 |

**`road:sheaves`** Drying sheaves. Body: fixed.

| Setting | May be | Starts as |
|---|---|---|
| `length` | a number from 1.5 to 12 m | 5 |
| `seed` | a whole number from 0 to 999 | 1 |

**`road:bridge`** Road bridge. Body: fixed.

| Setting | May be | Starts as |
|---|---|---|
| `length` | a number from 6 to 60 m | 26 |
| `width` | a number from 3 to 10 m | 6 |
| `depth` | a number from 1 to 14 m | 4 |

### Maths (1)

**`math:shape`** Shape of maths. Body: fixed.

| Setting | May be | Starts as |
|---|---|---|
| `page` | text, up to 12000 characters (several lines) | "# a shape a line; what comes later is..." |
| `draw` | `auto`, `live`, `mesh`, `splats` | "auto" |
| `reach` | a number from 10 to 600 m | 160 |
| `walk` | a number from 4 to 400 m | 80 |
| `grip` | a number from 0 to 1.5 | 0.8 |

### Racing (7)

**`race:course`** Circuit. Body: fixed.

| Setting | May be | Starts as |
|---|---|---|
| `line` | line | [0,-60,0, 0,0,0, 0,60,0, -30,100,0, -70,100,0, -100,60,0, -100,0,0, -100,-60,0, -70,-100,0, -30,-100,0] |
| `width` | a number from 5 to 24 m | 11 |
| `bank` | a number from 0 to 24 ° | 3 |
| `kerbs` | true or false | true |
| `gravel` | true or false | true |
| `verge` | a number from 0 to 12 m | 0 |
| `start` | a number from 0 to 9999 m | 0 |
| `marks` | `circuit`, `double`, `dashed` | "circuit" |
| `seed` | a whole number from 0 to 999 | 1 |
| `mat` | `plain`, `wood`, `stone`, `plaster`, `tile`, `thatch`, `metal`, `rubber`, `ice`, `glass`, `paint`, a surface of the library or `mat:<id>` (see Materials) | "asphalt" |

**`race:gravel`** Gravel traps. Body: none.

| Setting | May be | Starts as |
|---|---|---|
| `line` | line | [0,-60,0, 0,0,0, 0,60,0, -30,100,0, -70,100,0, -100,60,0, -100,0,0, -100,-60,0, -70,-100,0, -30,-100,0] |
| `width` | a number from 5 to 24 m | 11 |
| `bank` | a number from 0 to 24 ° | 3 |
| `kerbs` | true or false | true |
| `gravel` | true or false | true |
| `verge` | a number from 0 to 12 m | 0 |
| `mat` | `plain`, `wood`, `stone`, `plaster`, `tile`, `thatch`, `metal`, `rubber`, `ice`, `glass`, `paint`, a surface of the library or `mat:<id>` (see Materials) | "gravel" |

**`race:rails`** Barriers. Body: fixed.

| Setting | May be | Starts as |
|---|---|---|
| `line` | line | [0,-60,0, 0,0,0, 0,60,0, -30,100,0, -70,100,0, -100,60,0, -100,0,0, -100,-60,0, -70,-100,0, -30,-100,0] |
| `width` | a number from 5 to 24 m | 11 |
| `bank` | a number from 0 to 24 ° | 3 |
| `kerbs` | true or false | true |
| `gravel` | true or false | true |
| `verge` | a number from 0 to 12 m | 0 |
| `color` | three numbers from 0 to 1: red, green, blue | [0.3, 0.31, 0.33] |
| `side` | `both`, `left`, `right` | "both" |
| `look` | `circuit`, `road` | "circuit" |

**`race:gantry`** Start gantry. Body: fixed.

| Setting | May be | Starts as |
|---|---|---|
| `width` | a number from 6 to 34 m | 15 |
| `height` | a number from 4 to 9 m | 5.6 |
| `color` | three numbers from 0 to 1: red, green, blue | [0.05, 0.055, 0.065] |
| `trim` | three numbers from 0 to 1: red, green, blue | [0.8, 0.1, 0.05] |

**`race:stand`** Grandstand. Body: fixed.

| Setting | May be | Starts as |
|---|---|---|
| `width` | a number from 6 to 80 m | 28 |
| `rows` | a whole number from 3 to 20 | 9 |
| `people` | a number from 0 to 1 | 0.7 |
| `color` | three numbers from 0 to 1: red, green, blue | [0.1, 0.2, 0.36] |
| `seed` | a whole number from 0 to 999 | 1 |

**`race:board`** Trackside board. Body: fixed.

| Setting | May be | Starts as |
|---|---|---|
| `shows` | `metres`, `arrow`, `stripes` | "metres" |
| `metres` | a whole number from 10 to 990 | 100 |
| `left` | true or false | false |
| `width` | a number from 0.5 to 12 m | 1.1 |
| `height` | a number from 0.4 to 3 m | 0.9 |
| `up` | a number from 0 to 4 m | 0.7 |
| `color` | three numbers from 0 to 1: red, green, blue | [0.86, 0.86, 0.82] |
| `ink` | three numbers from 0 to 1: red, green, blue | [0.03, 0.03, 0.035] |

**`race:tyres`** Tyre wall. Body: fixed.

| Setting | May be | Starts as |
|---|---|---|
| `length` | a number from 1 to 40 m | 6 |
| `high` | a whole number from 1 to 6 | 3 |
| `deep` | a whole number from 1 to 4 | 2 |
| `color` | three numbers from 0 to 1: red, green, blue | [0.8, 0.79, 0.75] |

### Racing cars (7)

**`race:pipkin`** Pipkin. Body: dynamic; comes with `drive`, `enter`.

| Setting | May be | Starts as |
|---|---|---|
| `color` | three numbers from 0 to 1: red, green, blue | [0.9, 0.62, 0.1] |
| `trim` | three numbers from 0 to 1: red, green, blue | [0.92, 0.91, 0.86] |
| `number` | a whole number from 0 to 99 | 0 |

**`race:larkspur`** Larkspur. Body: dynamic; comes with `drive`, `enter`.

| Setting | May be | Starts as |
|---|---|---|
| `color` | three numbers from 0 to 1: red, green, blue | [0.1, 0.22, 0.52] |
| `trim` | three numbers from 0 to 1: red, green, blue | [0.86, 0.84, 0.76] |
| `number` | a whole number from 0 to 99 | 0 |

**`race:thornback`** Thornback. Body: dynamic; comes with `drive`, `enter`.

| Setting | May be | Starts as |
|---|---|---|
| `color` | three numbers from 0 to 1: red, green, blue | [0.05, 0.2, 0.12] |
| `trim` | three numbers from 0 to 1: red, green, blue | [0.9, 0.88, 0.8] |
| `number` | a whole number from 0 to 99 | 0 |

**`race:quill`** Quill. Body: dynamic; comes with `drive`, `enter`.

| Setting | May be | Starts as |
|---|---|---|
| `color` | three numbers from 0 to 1: red, green, blue | [0.78, 0.8, 0.82] |
| `trim` | three numbers from 0 to 1: red, green, blue | [0.05, 0.06, 0.07] |
| `number` | a whole number from 0 to 99 | 0 |

**`race:vesper`** Vesper. Body: dynamic; comes with `drive`, `enter`.

| Setting | May be | Starts as |
|---|---|---|
| `color` | three numbers from 0 to 1: red, green, blue | [0.006, 0.007, 0.009] |
| `trim` | three numbers from 0 to 1: red, green, blue | [0.72, 0.035, 0.02] |
| `number` | a whole number from 0 to 99 | 0 |

**`race:nightjar`** Nightjar GT. Body: dynamic; comes with `drive`, `enter`.

| Setting | May be | Starts as |
|---|---|---|
| `color` | three numbers from 0 to 1: red, green, blue | [0.74, 0.08, 0.05] |
| `trim` | three numbers from 0 to 1: red, green, blue | [0.94, 0.93, 0.9] |
| `number` | a whole number from 0 to 99 | 0 |

**`race:halcyon`** Halcyon. Body: dynamic; comes with `drive`, `enter`.

| Setting | May be | Starts as |
|---|---|---|
| `color` | three numbers from 0 to 1: red, green, blue | [0.92, 0.92, 0.9] |
| `trim` | three numbers from 0 to 1: red, green, blue | [0.05, 0.3, 0.52] |
| `number` | a whole number from 0 to 99 | 0 |

### Snow (4)

**`slope:kicker`** Kicker. Body: none.

| Setting | May be | Starts as |
|---|---|---|
| `high` | a number from 0.4 to 5 m | 1.8 |
| `long` | a number from 2 to 20 m | 7 |
| `wide` | a number from 1.5 to 20 m | 5 |
| `lies` | a number from 0 to 45 ° | 0 |

**`slope:rail`** Rail. Body: none.

| Setting | May be | Starts as |
|---|---|---|
| `long` | a number from 2 to 30 m | 9 |
| `high` | a number from 0.2 to 2 m | 0.55 |
| `lies` | a number from 0 to 45 ° | 0 |
| `color` | three numbers from 0 to 1: red, green, blue | [0.86, 0.22, 0.1] |

**`slope:finish`** Finish. Body: none.

| Setting | May be | Starts as |
|---|---|---|
| `wide` | a number from 6 to 40 m | 16 |
| `high` | a number from 3 to 9 m | 5.5 |
| `color` | three numbers from 0 to 1: red, green, blue | [0.86, 0.22, 0.1] |
| `trim` | three numbers from 0 to 1: red, green, blue | [0.95, 0.93, 0.88] |

**`slope:snowpack`** Loose snow. Body: none.

| Setting | May be | Starts as |
|---|---|---|
| `wide` | a number from 20 to 200 m | 90 |
| `pace` | a number from 6 to 30 m/s | 17 |
| `near` | a number from 10 to 200 m | 45 |

### Air (1)

**`air:warm`** Warm air. Body: none.

| Setting | May be | Starts as |
|---|---|---|
| `wide` | a number from 5 to 60 m | 18 |
| `high` | a number from 10 to 300 m | 90 |
| `strong` | a number from 0.5 to 9 m/s | 4 |

### Under water (9)

**`sea:coral`** Coral. Body: fixed.

| Setting | May be | Starts as |
|---|---|---|
| `sort` | `mixed`, `brain`, `table`, `branch`, `finger`, `fan`, `tube` | "mixed" |
| `size` | a number from 0.3 to 6 m | 1.6 |
| `color` | three numbers from 0 to 1: red, green, blue | [0.9, 0.56, 0.36] |
| `seed` | a whole number from 0 to 9999 | 1 |

**`sea:weed`** Seaweed. Body: none.

| Setting | May be | Starts as |
|---|---|---|
| `sort` | `kelp`, `eelgrass` | "kelp" |
| `high` | a number from 0.3 to 14 m | 4 |
| `wide` | a number from 0.3 to 12 m | 2.4 |
| `many` | a whole number from 1 to 160 | 5 |
| `color` | three numbers from 0 to 1: red, green, blue | [0.24, 0.32, 0.1] |
| `seed` | a whole number from 0 to 9999 | 1 |

**`sea:clam`** Clam. Body: none.

| Setting | May be | Starts as |
|---|---|---|
| `size` | a number from 0.2 to 3 m | 0.7 |
| `open` | a number from 0 to 1 | 1 |
| `color` | three numbers from 0 to 1: red, green, blue | [0.66, 0.5, 0.44] |

**`sea:chest`** Sunken chest. Body: fixed. No settings.

**`item:pearl`** Pearl. Body: none; comes with `pickup`.

| Setting | May be | Starts as |
|---|---|---|
| `size` | a number from 0.03 to 1 m | 0.13 |
| `color` | three numbers from 0 to 1: red, green, blue | [0.97, 0.94, 0.92] |

**`sea:fish`** Shoal of fish. Body: none.

| Setting | May be | Starts as |
|---|---|---|
| `sort` | `mixed`, `blue`, `silver`, `orange`, `parrot`, `striped` | "mixed" |
| `count` | a whole number from 1 to 80 | 18 |
| `size` | a number from 0.3 to 4 | 1 |
| `range` | a number from 2 to 60 m | 9 |
| `seed` | a whole number from 0 to 9999 | 1 |

**`sea:turtle`** Sea turtle. Body: none.

| Setting | May be | Starts as |
|---|---|---|
| `count` | a whole number from 1 to 6 | 1 |
| `size` | a number from 0.3 to 3 | 1 |
| `range` | a number from 4 to 80 m | 18 |
| `seed` | a whole number from 0 to 9999 | 1 |

**`sea:ray`** Manta ray. Body: none.

| Setting | May be | Starts as |
|---|---|---|
| `count` | a whole number from 1 to 6 | 1 |
| `size` | a number from 0.3 to 2.5 | 1 |
| `range` | a number from 6 to 120 m | 28 |
| `seed` | a whole number from 0 to 9999 | 1 |

**`sea:jelly`** Jellyfish. Body: none.

| Setting | May be | Starts as |
|---|---|---|
| `count` | a whole number from 1 to 30 | 6 |
| `size` | a number from 0.3 to 4 | 1 |
| `range` | a number from 2 to 40 m | 8 |
| `seed` | a whole number from 0 to 9999 | 1 |

### Lying about (23)

**`prop:surfboard`** Surfboard. Body: fixed.

| Setting | May be | Starts as |
|---|---|---|
| `board` | `short`, `fish`, `long`, `fun`, `gun` | "short" |
| `lies` | `stood in the sand`, `on the ground` | "stood in the sand" |
| `color` | three numbers from 0 to 1: red, green, blue | [0.95, 0.93, 0.86] |
| `stripe` | three numbers from 0 to 1: red, green, blue | [0.86, 0.32, 0.16] |

**`prop:barrel`** Barrel. Body: fixed.

| Setting | May be | Starts as |
|---|---|---|
| `seed` | a whole number from 0 to 9999 | 1 |
| `big` | a number from 0.6 to 1.6 | 1 |
| `full` | `closed`, `water`, `empty` | "closed" |
| `wear` | a number from 0 to 1 | 0.4 |

**`prop:crates`** Crates. Body: fixed.

| Setting | May be | Starts as |
|---|---|---|
| `seed` | a whole number from 0 to 9999 | 1 |
| `wear` | a number from 0 to 1 | 0.4 |

**`prop:broom`** Broom. Body: fixed.

| Setting | May be | Starts as |
|---|---|---|
| `seed` | a whole number from 0 to 9999 | 1 |
| `wear` | a number from 0 to 1 | 0.4 |

**`prop:firewood`** Firewood. Body: fixed.

| Setting | May be | Starts as |
|---|---|---|
| `seed` | a whole number from 0 to 9999 | 1 |
| `width` | a number from 0.6 to 4 m | 1.5 |
| `height` | a number from 0.4 to 1.7 m | 0.9 |
| `wear` | a number from 0 to 1 | 0.4 |

**`prop:pots`** Flower pots. Body: fixed.

| Setting | May be | Starts as |
|---|---|---|
| `seed` | a whole number from 0 to 9999 | 1 |
| `width` | a number from 0.4 to 2.4 m | 0.95 |
| `wear` | a number from 0 to 1 | 0.4 |

**`prop:bench`** Bench. Body: fixed.

| Setting | May be | Starts as |
|---|---|---|
| `seed` | a whole number from 0 to 9999 | 1 |
| `width` | a number from 0.7 to 3 m | 1.45 |
| `wear` | a number from 0 to 1 | 0.4 |

**`prop:washing`** Washing. Body: fixed.

| Setting | May be | Starts as |
|---|---|---|
| `seed` | a whole number from 0 to 9999 | 1 |
| `width` | a number from 1 to 9 m | 3.6 |
| `height` | a number from 1.8 to 5 m | 2.9 |
| `wear` | a number from 0 to 1 | 0.4 |

**`prop:lamppost`** Lantern post. Body: fixed; comes with `light`.

| Setting | May be | Starts as |
|---|---|---|
| `seed` | a whole number from 0 to 9999 | 1 |
| `wear` | a number from 0 to 1 | 0.4 |
| `lit` | a number from 0 to 1 | 1 |

**`prop:stonelamp`** Stone lantern. Body: fixed; comes with `light`.

| Setting | May be | Starts as |
|---|---|---|
| `seed` | a whole number from 0 to 9999 | 1 |
| `big` | a number from 0.6 to 1.8 | 1 |
| `wear` | a number from 0 to 1 | 0.4 |
| `lit` | a number from 0 to 1 | 0.8 |

**`prop:bucket`** Bucket. Body: fixed.

| Setting | May be | Starts as |
|---|---|---|
| `seed` | a whole number from 0 to 9999 | 1 |
| `wear` | a number from 0 to 1 | 0.4 |

**`prop:ladder`** Ladder. Body: fixed.

| Setting | May be | Starts as |
|---|---|---|
| `seed` | a whole number from 0 to 9999 | 1 |
| `height` | a number from 1.6 to 5 m | 2.6 |
| `wear` | a number from 0 to 1 | 0.4 |

**`prop:cart`** Handcart. Body: fixed.

| Setting | May be | Starts as |
|---|---|---|
| `seed` | a whole number from 0 to 9999 | 1 |
| `wear` | a number from 0 to 1 | 0.4 |

**`prop:sacks`** Sacks. Body: fixed.

| Setting | May be | Starts as |
|---|---|---|
| `seed` | a whole number from 0 to 9999 | 1 |
| `wear` | a number from 0 to 1 | 0.4 |

**`prop:jars`** Big jars. Body: fixed.

| Setting | May be | Starts as |
|---|---|---|
| `seed` | a whole number from 0 to 9999 | 1 |
| `wear` | a number from 0 to 1 | 0.4 |

**`prop:baskets`** Baskets. Body: fixed.

| Setting | May be | Starts as |
|---|---|---|
| `seed` | a whole number from 0 to 9999 | 1 |
| `wear` | a number from 0 to 1 | 0.4 |

**`prop:ropes`** Ropes. Body: fixed.

| Setting | May be | Starts as |
|---|---|---|
| `seed` | a whole number from 0 to 9999 | 1 |
| `wear` | a number from 0 to 1 | 0.4 |

**`prop:signpost`** Signpost. Body: fixed.

| Setting | May be | Starts as |
|---|---|---|
| `seed` | a whole number from 0 to 9999 | 1 |
| `wear` | a number from 0 to 1 | 0.4 |

**`dress:leaves`** Fallen leaves. Body: fixed.

| Setting | May be | Starts as |
|---|---|---|
| `spots` | line | [0,0,0.9,24] |
| `seed` | a whole number from 0 to 9999 | 1 |
| `size` | a number from 0.3 to 3 | 1 |

**`dress:moss`** Moss. Body: fixed.

| Setting | May be | Starts as |
|---|---|---|
| `spots` | line | [0,0,0.9,24] |
| `seed` | a whole number from 0 to 9999 | 1 |
| `size` | a number from 0.3 to 3 | 1 |

**`dress:pebbles`** Pebbles. Body: fixed.

| Setting | May be | Starts as |
|---|---|---|
| `spots` | line | [0,0,0.9,24] |
| `seed` | a whole number from 0 to 9999 | 1 |
| `size` | a number from 0.3 to 3 | 1 |

**`dress:stones`** Stones. Body: fixed.

| Setting | May be | Starts as |
|---|---|---|
| `spots` | line | [0,0,0.9,5] |
| `seed` | a whole number from 0 to 9999 | 1 |
| `size` | a number from 0.3 to 3 | 1 |

**`dress:tread`** Trodden earth. Body: fixed.

| Setting | May be | Starts as |
|---|---|---|
| `spots` | line | [0,0,0.9,0] |
| `seed` | a whole number from 0 to 9999 | 1 |

### Houses (20)

**`house:teahouse`** Tea house. Body: fixed; comes with `light`.

| Setting | May be | Starts as |
|---|---|---|
| `seed` | a whole number from 0 to 9999 | 1 |
| `width` | a number from 5.005 to 10.465 m | 6.825 |
| `depth` | a number from 4.095 to 6.825 m | 5.005 |
| `manner` | `earth`, `white`, `dark` | "earth" |
| `wear` | a number from 0 to 1 | 0.35 |
| `lit` | a number from 0 to 1 | 0.8 |

**`house:townhouse`** Townhouse. Body: fixed; comes with `light`.

| Setting | May be | Starts as |
|---|---|---|
| `seed` | a whole number from 0 to 9999 | 1 |
| `width` | a number from 4.55 to 9.1 m | 5.46 |
| `depth` | a number from 6.37 to 12.74 m | 7.28 |
| `storeys` | a whole number from 1 to 3 | 2 |
| `manner` | `old`, `white`, `dark`, `red` | "old" |
| `wear` | a number from 0 to 1 | 0.35 |
| `lit` | a number from 0 to 1 | 0.8 |
| `beside` | `none`, `left`, `right`, `both` | "none" |

**`house:shop`** Shop. Body: fixed; comes with `light`.

| Setting | May be | Starts as |
|---|---|---|
| `seed` | a whole number from 0 to 9999 | 1 |
| `width` | a number from 3.64 to 8.19 m | 4.55 |
| `depth` | a number from 4.55 to 9.1 m | 5.46 |
| `storeys` | a whole number from 1 to 2 | 2 |
| `manner` | `old`, `white`, `green` | "old" |
| `wear` | a number from 0 to 1 | 0.35 |
| `lit` | a number from 0 to 1 | 0.8 |
| `beside` | `none`, `left`, `right`, `both` | "none" |

**`house:farmhouse`** Farmhouse. Body: fixed; comes with `light`.

| Setting | May be | Starts as |
|---|---|---|
| `seed` | a whole number from 0 to 9999 | 1 |
| `width` | a number from 8.19 to 15.47 m | 10.92 |
| `depth` | a number from 5.46 to 8.19 m | 6.37 |
| `manner` | `earth`, `white`, `grey` | "earth" |
| `wear` | a number from 0 to 1 | 0.35 |
| `lit` | a number from 0 to 1 | 0.8 |

**`house:storehouse`** Storehouse. Body: fixed; comes with `light`.

| Setting | May be | Starts as |
|---|---|---|
| `seed` | a whole number from 0 to 9999 | 1 |
| `width` | a number from 3.64 to 9.1 m | 5.46 |
| `depth` | a number from 3.64 to 7.28 m | 4.55 |
| `storeys` | a whole number from 1 to 2 | 2 |
| `manner` | `white`, `black`, `boards` | "white" |
| `wear` | a number from 0 to 1 | 0.35 |
| `lit` | a number from 0 to 1 | 0.8 |

**`house:gate`** Gate. Body: fixed.

| Setting | May be | Starts as |
|---|---|---|
| `seed` | a whole number from 0 to 9999 | 1 |
| `width` | a number from 1.82 to 4.55 m | 2.73 |
| `height` | a number from 2.2 to 3.6 m | 2.7 |
| `open` | a number from 0 to 1 | 0.9 |
| `manner` | `old`, `dark`, `red` | "old" |
| `wear` | a number from 0 to 1 | 0.35 |
| `lit` | a number from 0 to 1 | 0.8 |

**`house:gardenwall`** Garden wall. Body: fixed.

| Setting | May be | Starts as |
|---|---|---|
| `seed` | a whole number from 0 to 9999 | 1 |
| `width` | a number from 1.82 to 45.5 m | 9.1 |
| `height` | a number from 1.1 to 2.8 m | 1.85 |
| `manner` | `white`, `earth`, `lines`, `boards` | "white" |
| `wear` | a number from 0 to 1 | 0.35 |
| `lit` | a number from 0 to 1 | 0.8 |

**`house:castlewall`** Castle wall. Body: fixed.

| Setting | May be | Starts as |
|---|---|---|
| `seed` | a whole number from 0 to 9999 | 1 |
| `width` | a number from 3.64 to 45.5 m | 14.56 |
| `height` | a number from 0.9 to 6 m | 2.6 |
| `upper` | a number from 0 to 2.6 m | 1.75 |
| `manner` | `white`, `black` | "white" |
| `wear` | a number from 0 to 1 | 0.35 |
| `lit` | a number from 0 to 1 | 0.8 |

**`house:redbridge`** Red bridge. Body: fixed.

| Setting | May be | Starts as |
|---|---|---|
| `seed` | a whole number from 0 to 9999 | 1 |
| `width` | a number from 3.6 to 24 m | 8.4 |
| `depth` | a number from 1.4 to 4 m | 2.1 |
| `rise` | a number from 0 to 3 m | 0.95 |
| `manner` | `red`, `dark`, `white` | "red" |
| `wear` | a number from 0 to 1 | 0.35 |
| `lit` | a number from 0 to 1 | 0.8 |

**`house:plankbridge`** Plank bridge. Body: fixed.

| Setting | May be | Starts as |
|---|---|---|
| `seed` | a whole number from 0 to 9999 | 1 |
| `width` | a number from 2.1 to 20 m | 5.4 |
| `depth` | a number from 0.8 to 2.6 m | 1.3 |
| `rails` | `none`, `plain` | "none" |
| `manner` | `grey`, `fresh` | "grey" |
| `wear` | a number from 0 to 1 | 0.35 |
| `lit` | a number from 0 to 1 | 0.8 |

**`house:well`** Well. Body: fixed.

| Setting | May be | Starts as |
|---|---|---|
| `seed` | a whole number from 0 to 9999 | 1 |
| `width` | a number from 0.9 to 2 m | 1.25 |
| `height` | a number from 1.9 to 3 m | 2.35 |
| `manner` | `timber`, `stone` | "timber" |
| `wear` | a number from 0 to 1 | 0.35 |
| `lit` | a number from 0 to 1 | 0.8 |

**`house:tower`** Watch tower. Body: fixed; comes with `light`.

| Setting | May be | Starts as |
|---|---|---|
| `seed` | a whole number from 0 to 9999 | 1 |
| `width` | a number from 2.1 to 4.2 m | 2.73 |
| `storeys` | a whole number from 1 to 6 | 3 |
| `stage` | a number from 1.9 to 3 m | 2.3 |
| `manner` | `old`, `dark`, `red` | "old" |
| `wear` | a number from 0 to 1 | 0.35 |
| `lit` | a number from 0 to 1 | 0.8 |

**`house:brickhouse`** Brick town house. Body: fixed; comes with `light`.

| Setting | May be | Starts as |
|---|---|---|
| `seed` | a whole number from 0 to 9999 | 1 |
| `width` | a number from 4.5 to 9 m | 5.4 |
| `depth` | a number from 5.4 to 12.6 m | 8.1 |
| `storeys` | a whole number from 1 to 4 | 3 |
| `manner` | `red`, `stock`, `brown`, `painted` | "red" |
| `wear` | a number from 0 to 1 | 0.35 |
| `lit` | a number from 0 to 1 | 0.8 |
| `beside` | `none`, `left`, `right`, `both` | "none" |

**`house:shed`** Harbour shed. Body: fixed; comes with `light`.

| Setting | May be | Starts as |
|---|---|---|
| `seed` | a whole number from 0 to 9999 | 1 |
| `width` | a number from 4.8 to 12 m | 7.2 |
| `depth` | a number from 6 to 24 m | 11.4 |
| `height` | a number from 2.6 to 5 m | 3.4 |
| `manner` | `red`, `tar`, `grey`, `blue` | "red" |
| `wear` | a number from 0 to 1 | 0.35 |
| `lit` | a number from 0 to 1 | 0.8 |

**`house:cottage`** Stone cottage. Body: fixed; comes with `light`.

| Setting | May be | Starts as |
|---|---|---|
| `seed` | a whole number from 0 to 9999 | 1 |
| `width` | a number from 5.4 to 12 m | 7.6 |
| `depth` | a number from 4 to 6.6 m | 4.9 |
| `storeys` | a whole number from 1 to 2 | 1 |
| `manner` | `slate`, `thatch`, `white` | "slate" |
| `wear` | a number from 0 to 1 | 0.35 |
| `lit` | a number from 0 to 1 | 0.8 |

**`town:street`** Street of townhouses. Body: fixed.

| Setting | May be | Starts as |
|---|---|---|
| `seed` | a whole number from 0 to 9999 | 1 |
| `line` | line | [-24,0, -8,2.5, 8,-2.5, 24,0] |
| `houses` | a whole number from 0 to 60 | 24 |
| `sides` | `both`, `left`, `right` | "both" |
| `way` | a number from 1.2 to 12 m | 4 |
| `apart` | a number from 0.2 to 12 | 1 |
| `designs` | a whole number from 1 to 20 | 8 |
| `wear` | a number from 0 to 1 | 0.35 |
| `lit` | a number from 0 to 1 | 0.8 |
| `bare` | true or false | false |

**`town:hamlet`** Hamlet. Body: fixed.

| Setting | May be | Starts as |
|---|---|---|
| `seed` | a whole number from 0 to 9999 | 1 |
| `line` | line | [-24,0, -8,2.5, 8,-2.5, 24,0] |
| `houses` | a whole number from 0 to 60 | 24 |
| `sides` | `both`, `left`, `right` | "both" |
| `way` | a number from 1.2 to 12 m | 2.8 |
| `apart` | a number from 0.2 to 12 | 1 |
| `designs` | a whole number from 1 to 20 | 8 |
| `wear` | a number from 0 to 1 | 0.35 |
| `lit` | a number from 0 to 1 | 0.8 |
| `bare` | true or false | false |

**`town:terrace`** Brick terrace. Body: fixed.

| Setting | May be | Starts as |
|---|---|---|
| `seed` | a whole number from 0 to 9999 | 1 |
| `line` | line | [-24,0, -8,2.5, 8,-2.5, 24,0] |
| `houses` | a whole number from 0 to 60 | 24 |
| `sides` | `both`, `left`, `right` | "both" |
| `way` | a number from 1.2 to 12 m | 6 |
| `apart` | a number from 0.2 to 12 | 1 |
| `designs` | a whole number from 1 to 20 | 8 |
| `wear` | a number from 0 to 1 | 0.35 |
| `lit` | a number from 0 to 1 | 0.8 |
| `bare` | true or false | false |

**`town:quay`** Harbour row. Body: fixed.

| Setting | May be | Starts as |
|---|---|---|
| `seed` | a whole number from 0 to 9999 | 1 |
| `line` | line | [-24,0, -8,2.5, 8,-2.5, 24,0] |
| `houses` | a whole number from 0 to 60 | 24 |
| `sides` | `both`, `left`, `right` | "both" |
| `way` | a number from 1.2 to 12 m | 5 |
| `apart` | a number from 0.2 to 12 | 1 |
| `designs` | a whole number from 1 to 20 | 8 |
| `wear` | a number from 0 to 1 | 0.35 |
| `lit` | a number from 0 to 1 | 0.8 |
| `bare` | true or false | false |

**`town:cottages`** Row of cottages. Body: fixed.

| Setting | May be | Starts as |
|---|---|---|
| `seed` | a whole number from 0 to 9999 | 1 |
| `line` | line | [-24,0, -8,2.5, 8,-2.5, 24,0] |
| `houses` | a whole number from 0 to 60 | 24 |
| `sides` | `both`, `left`, `right` | "both" |
| `way` | a number from 1.2 to 12 m | 2.6 |
| `apart` | a number from 0.2 to 12 | 1 |
| `designs` | a whole number from 1 to 20 | 8 |
| `wear` | a number from 0 to 1 | 0.35 |
| `lit` | a number from 0 to 1 | 0.8 |
| `bare` | true or false | false |

### Building parts (57)

**`part:post`** Post. Body: fixed.

| Setting | May be | Starts as |
|---|---|---|
| `size` | three numbers, each from 0.004 to 60 m | [0.12, 2.6, 0.12] |
| `stuff` | `plain`, `wood`, `char`, `plaster`, `tile`, `thatch`, `stone`, `brick`, `paper`, `metal`, `cloth`, `mat`, `glass`, `paint`, `bamboo`, `straw`, `earth`, `leaf`, `slate`, `lamp` | "wood" |
| `color` | three numbers from 0 to 1: red, green, blue | [0.369, 0.29, 0.22] |
| `bevel` | a number from 0 to 0.05 | 0.009 |
| `round` | true or false | false |
| `pegs` | a number from 0 to 9 | 0 |

**`part:beam`** Beam. Body: fixed.

| Setting | May be | Starts as |
|---|---|---|
| `size` | three numbers, each from 0.004 to 60 m | [3.64, 0.18, 0.12] |
| `stuff` | `plain`, `wood`, `char`, `plaster`, `tile`, `thatch`, `stone`, `brick`, `paper`, `metal`, `cloth`, `mat`, `glass`, `paint`, `bamboo`, `straw`, `earth`, `leaf`, `slate`, `lamp` | "wood" |
| `color` | three numbers from 0 to 1: red, green, blue | [0.333, 0.259, 0.192] |
| `bevel` | a number from 0 to 0.05 | 0.007 |
| `nose` | a number from 0 to 0.6 | 0 |
| `pegs` | a whole number from 0 to 40 | 0 |
| `round` | true or false | false |

**`part:brace`** Brace. Body: fixed.

| Setting | May be | Starts as |
|---|---|---|
| `size` | three numbers, each from 0.004 to 60 m | [1.6, 1.6, 0.09] |
| `stuff` | `plain`, `wood`, `char`, `plaster`, `tile`, `thatch`, `stone`, `brick`, `paper`, `metal`, `cloth`, `mat`, `glass`, `paint`, `bamboo`, `straw`, `earth`, `leaf`, `slate`, `lamp` | "wood" |
| `color` | three numbers from 0 to 1: red, green, blue | [0.333, 0.259, 0.192] |
| `thick` | a number from 0.02 to 0.4 | 0.09 |
| `down` | true or false | false |

**`part:bracket`** Bracket. Body: fixed.

| Setting | May be | Starts as |
|---|---|---|
| `size` | three numbers, each from 0.004 to 60 m | [0.7, 0.3, 0.12] |
| `stuff` | `plain`, `wood`, `char`, `plaster`, `tile`, `thatch`, `stone`, `brick`, `paper`, `metal`, `cloth`, `mat`, `glass`, `paint`, `bamboo`, `straw`, `earth`, `leaf`, `slate`, `lamp` | "wood" |
| `color` | three numbers from 0 to 1: red, green, blue | [0.333, 0.259, 0.192] |

**`part:boards`** Boards. Body: fixed.

| Setting | May be | Starts as |
|---|---|---|
| `size` | three numbers, each from 0.004 to 60 m | [1.82, 2, 0.03] |
| `stuff` | `plain`, `wood`, `char`, `plaster`, `tile`, `thatch`, `stone`, `brick`, `paper`, `metal`, `cloth`, `mat`, `glass`, `paint`, `bamboo`, `straw`, `earth`, `leaf`, `slate`, `lamp` | "wood" |
| `color` | three numbers from 0 to 1: red, green, blue | [0.416, 0.325, 0.251] |
| `run` | `up`, `across` | "up" |
| `wide` | a number from 0.04 to 1 | 0.18 |
| `lap` | true or false | false |
| `battens` | a number from 0 to 4 | 0 |
| `of2` | text, up to 40 characters | "wood #554231" |

**`part:floor`** Floor. Body: fixed.

| Setting | May be | Starts as |
|---|---|---|
| `size` | three numbers, each from 0.004 to 60 m | [3.64, 0.06, 1.82] |
| `stuff` | `plain`, `wood`, `char`, `plaster`, `tile`, `thatch`, `stone`, `brick`, `paper`, `metal`, `cloth`, `mat`, `glass`, `paint`, `bamboo`, `straw`, `earth`, `leaf`, `slate`, `lamp` | "wood" |
| `color` | three numbers from 0 to 1: red, green, blue | [0.545, 0.424, 0.298] |
| `run` | `along`, `across` | "along" |
| `wide` | a number from 0.04 to 0.6 | 0.14 |

**`part:joists`** Joists. Body: fixed.

| Setting | May be | Starts as |
|---|---|---|
| `size` | three numbers, each from 0.004 to 60 m | [3.64, 0.08, 1.82] |
| `stuff` | `plain`, `wood`, `char`, `plaster`, `tile`, `thatch`, `stone`, `brick`, `paper`, `metal`, `cloth`, `mat`, `glass`, `paint`, `bamboo`, `straw`, `earth`, `leaf`, `slate`, `lamp` | "wood" |
| `color` | three numbers from 0 to 1: red, green, blue | [0.333, 0.259, 0.192] |
| `every` | a number from 0.2 to 2 | 0.455 |
| `run` | `along`, `across` | "across" |

**`part:ceiling`** Ceiling. Body: fixed.

| Setting | May be | Starts as |
|---|---|---|
| `size` | three numbers, each from 0.004 to 60 m | [3.64, 0.05, 3.64] |
| `stuff` | `plain`, `wood`, `char`, `plaster`, `tile`, `thatch`, `stone`, `brick`, `paper`, `metal`, `cloth`, `mat`, `glass`, `paint`, `bamboo`, `straw`, `earth`, `leaf`, `slate`, `lamp` | "wood" |
| `color` | three numbers from 0 to 1: red, green, blue | [0.604, 0.486, 0.345] |
| `of2` | text, up to 40 characters | "wood #554231" |
| `wide` | a number from 0.1 to 1 | 0.36 |

**`part:plaster`** Plaster. Body: fixed.

| Setting | May be | Starts as |
|---|---|---|
| `size` | three numbers, each from 0.004 to 60 m | [1.82, 2.4, 0.08] |
| `stuff` | `plain`, `wood`, `char`, `plaster`, `tile`, `thatch`, `stone`, `brick`, `paper`, `metal`, `cloth`, `mat`, `glass`, `paint`, `bamboo`, `straw`, `earth`, `leaf`, `slate`, `lamp` | "plaster" |
| `color` | three numbers from 0 to 1: red, green, blue | [0.788, 0.741, 0.643] |
| `two` | true or false | true |

**`part:lattice`** Lattice. Body: fixed.

| Setting | May be | Starts as |
|---|---|---|
| `size` | three numbers, each from 0.004 to 60 m | [1.7, 1.9, 0.06] |
| `stuff` | `plain`, `wood`, `char`, `plaster`, `tile`, `thatch`, `stone`, `brick`, `paper`, `metal`, `cloth`, `mat`, `glass`, `paint`, `bamboo`, `straw`, `earth`, `leaf`, `slate`, `lamp` | "wood" |
| `color` | three numbers from 0 to 1: red, green, blue | [0.306, 0.231, 0.173] |
| `bar` | a number from 0.008 to 0.2 | 0.026 |
| `gap` | a number from 0.005 to 0.6 | 0.04 |
| `rails` | a whole number from 0 to 12 | 2 |
| `frame` | a number from 0 to 0.2 | 0.04 |
| `back` | text, up to 40 characters | "plain #17130f" |
| `behind` | `none`, `dark`, `paper` | "dark" |
| `lit` | a number from 0 to 1 | 0 |
| `diamond` | true or false | false |

**`part:shoji`** Paper screens. Body: fixed.

| Setting | May be | Starts as |
|---|---|---|
| `size` | three numbers, each from 0.004 to 60 m | [1.7, 1.87, 0.1] |
| `stuff` | `plain`, `wood`, `char`, `plaster`, `tile`, `thatch`, `stone`, `brick`, `paper`, `metal`, `cloth`, `mat`, `glass`, `paint`, `bamboo`, `straw`, `earth`, `leaf`, `slate`, `lamp` | "wood" |
| `color` | three numbers from 0 to 1: red, green, blue | [0.541, 0.416, 0.282] |
| `paper` | text, up to 40 characters | "paper #eee6d2" |
| `panels` | a whole number from 1 to 8 | 2 |
| `open` | a number from 0 to 1 | 0 |
| `cols` | a whole number from 1 to 12 | 4 |
| `rows` | a whole number from 0 to 24 | 0 |
| `kick` | a number from 0 to 1.2 | 0.28 |
| `of2` | text, up to 40 characters | "wood #8a6a48" |
| `lit` | a number from 0 to 1 | 1 |
| `style` | `grid`, `wide`, `tall`, `view` | "grid" |

**`part:round`** Wall with a round window. Body: fixed.

| Setting | May be | Starts as |
|---|---|---|
| `size` | three numbers, each from 0.004 to 60 m | [2.6, 2.3, 0.08] |
| `stuff` | `plain`, `wood`, `char`, `plaster`, `tile`, `thatch`, `stone`, `brick`, `paper`, `metal`, `cloth`, `mat`, `glass`, `paint`, `bamboo`, `straw`, `earth`, `leaf`, `slate`, `lamp` | "plaster" |
| `color` | three numbers from 0 to 1: red, green, blue | [0.788, 0.741, 0.643] |
| `ring` | text, up to 40 characters | "wood #554231" |
| `bars` | text, up to 40 characters | "bamboo #9b8a58" |
| `radius` | a number from 0.15 to 2 | 0.62 |
| `up` | a number from 0.2 to 3 | 1.15 |
| `at` | a number from 0 to 1 | 0.5 |
| `lit` | a number from 0 to 1 | 1 |
| `paper` | text, up to 40 characters | "paper #eee6d2" |

**`part:door`** Door. Body: fixed.

| Setting | May be | Starts as |
|---|---|---|
| `size` | three numbers, each from 0.004 to 60 m | [0.9, 2, 0.06] |
| `stuff` | `plain`, `wood`, `char`, `plaster`, `tile`, `thatch`, `stone`, `brick`, `paper`, `metal`, `cloth`, `mat`, `glass`, `paint`, `bamboo`, `straw`, `earth`, `leaf`, `slate`, `lamp` | "wood" |
| `color` | three numbers from 0 to 1: red, green, blue | [0.42, 0.318, 0.231] |
| `of2` | text, up to 40 characters | "metal #3c3a38" |
| `style` | `plank`, `lattice`, `panel`, `ledged`, `store` | "plank" |
| `leaves` | a whole number from 1 to 2 | 1 |
| `open` | a number from 0 to 1 | 0 |
| `swing` | a number from 45 to 178 | 100 |
| `slide` | true or false | false |
| `side` | `left`, `right` | "left" |
| `lit` | a number from 0 to 1 | 0 |
| `glass` | true or false | false |

**`part:window`** Window. Body: fixed.

| Setting | May be | Starts as |
|---|---|---|
| `size` | three numbers, each from 0.004 to 60 m | [1, 1.5, 0.2] |
| `stuff` | `plain`, `wood`, `char`, `plaster`, `tile`, `thatch`, `stone`, `brick`, `paper`, `metal`, `cloth`, `mat`, `glass`, `paint`, `bamboo`, `straw`, `earth`, `leaf`, `slate`, `lamp` | "wood" |
| `color` | three numbers from 0 to 1: red, green, blue | [0.369, 0.29, 0.22] |
| `glass` | text, up to 40 characters | "glass #2a3338" |
| `style` | `sash`, `casement`, `fixed` | "sash" |
| `cols` | a whole number from 1 to 12 | 3 |
| `rows` | a whole number from 1 to 12 | 2 |
| `deep` | a number from 0 to 0.6 | 0.1 |
| `lit` | a number from 0 to 1 | 0 |
| `sill` | text, up to 40 characters | "stone #8c897f" |
| `ledge` | a number from 0 to 0.3 | 0.05 |
| `reveal` | text, up to 40 characters | "plaster #c9bda4" |
| `drawn` | true or false | false |
| `shutters` | a number from 0 to 1 | 0 |
| `of2` | text, up to 40 characters | "wood #6b513b" |
| `curtain` | a number from 0 to 1 | 0 |

**`part:reveal`** Jambs of an opening. Body: fixed.

| Setting | May be | Starts as |
|---|---|---|
| `size` | three numbers, each from 0.004 to 60 m | [1, 2.1, 0.34] |
| `stuff` | `plain`, `wood`, `char`, `plaster`, `tile`, `thatch`, `stone`, `brick`, `paper`, `metal`, `cloth`, `mat`, `glass`, `paint`, `bamboo`, `straw`, `earth`, `leaf`, `slate`, `lamp` | "plaster" |
| `color` | three numbers from 0 to 1: red, green, blue | [0.788, 0.741, 0.643] |
| `drawn` | true or false | false |
| `foot` | true or false | false |

**`part:loop`** Loophole. Body: fixed.

| Setting | May be | Starts as |
|---|---|---|
| `size` | three numbers, each from 0.004 to 60 m | [0.4, 0.4, 0.28] |
| `stuff` | `plain`, `wood`, `char`, `plaster`, `tile`, `thatch`, `stone`, `brick`, `paper`, `metal`, `cloth`, `mat`, `glass`, `paint`, `bamboo`, `straw`, `earth`, `leaf`, `slate`, `lamp` | "plaster" |
| `color` | three numbers from 0 to 1: red, green, blue | [0.788, 0.741, 0.643] |
| `form` | `square`, `round`, `three` | "square" |

**`part:curtain`** Curtain. Body: fixed.

| Setting | May be | Starts as |
|---|---|---|
| `size` | three numbers, each from 0.004 to 60 m | [1.7, 0.7, 0.05] |
| `stuff` | `plain`, `wood`, `char`, `plaster`, `tile`, `thatch`, `stone`, `brick`, `paper`, `metal`, `cloth`, `mat`, `glass`, `paint`, `bamboo`, `straw`, `earth`, `leaf`, `slate`, `lamp` | "cloth" |
| `color` | three numbers from 0 to 1: red, green, blue | [0.184, 0.243, 0.361] |
| `of2` | text, up to 40 characters | "cloth #e6dfcf" |
| `strips` | a whole number from 1 to 12 | 4 |
| `mark` | `none`, `leaf`, `ring`, `cup`, `wave`, `fish`, `gourd`, `steps` | "ring" |
| `pole` | text, up to 40 characters | "bamboo #8d7f4e" |
| `sway` | a number from 0 to 2 | 0.6 |

**`part:blind`** Blind. Body: fixed.

| Setting | May be | Starts as |
|---|---|---|
| `size` | three numbers, each from 0.004 to 60 m | [1.7, 1.5, 0.03] |
| `stuff` | `plain`, `wood`, `char`, `plaster`, `tile`, `thatch`, `stone`, `brick`, `paper`, `metal`, `cloth`, `mat`, `glass`, `paint`, `bamboo`, `straw`, `earth`, `leaf`, `slate`, `lamp` | "bamboo" |
| `color` | three numbers from 0 to 1: red, green, blue | [0.659, 0.576, 0.361] |
| `down` | a number from 0.05 to 1 | 0.7 |

**`part:block`** Block. Body: fixed.

| Setting | May be | Starts as |
|---|---|---|
| `size` | three numbers, each from 0.004 to 60 m | [1.2, 0.4, 0.4] |
| `stuff` | `plain`, `wood`, `char`, `plaster`, `tile`, `thatch`, `stone`, `brick`, `paper`, `metal`, `cloth`, `mat`, `glass`, `paint`, `bamboo`, `straw`, `earth`, `leaf`, `slate`, `lamp` | "stone" |
| `color` | three numbers from 0 to 1: red, green, blue | [0.549, 0.537, 0.498] |
| `course` | a number from 0 to 2 | 0 |
| `long` | a number from 0.1 to 4 | 0.6 |
| `bevel` | a number from 0 to 0.1 | 0.012 |
| `joint` | a number from 0 to 0.05 | 0.005 |

**`part:rubble`** Rubble. Body: fixed.

| Setting | May be | Starts as |
|---|---|---|
| `size` | three numbers, each from 0.004 to 60 m | [2, 1.4, 0.4] |
| `stuff` | `plain`, `wood`, `char`, `plaster`, `tile`, `thatch`, `stone`, `brick`, `paper`, `metal`, `cloth`, `mat`, `glass`, `paint`, `bamboo`, `straw`, `earth`, `leaf`, `slate`, `lamp` | "stone" |
| `color` | three numbers from 0 to 1: red, green, blue | [0.549, 0.537, 0.498] |
| `mortar` | text, up to 40 characters | "plaster #b3a88f" |
| `unit` | a number from 0.08 to 1.2 | 0.24 |
| `two` | true or false | false |

**`part:brick`** Brick. Body: fixed.

| Setting | May be | Starts as |
|---|---|---|
| `size` | three numbers, each from 0.004 to 60 m | [2.25, 1.5, 0.113] |
| `stuff` | `plain`, `wood`, `char`, `plaster`, `tile`, `thatch`, `stone`, `brick`, `paper`, `metal`, `cloth`, `mat`, `glass`, `paint`, `bamboo`, `straw`, `earth`, `leaf`, `slate`, `lamp` | "brick" |
| `color` | three numbers from 0 to 1: red, green, blue | [0.643, 0.329, 0.235] |
| `mortar` | text, up to 40 characters | "plaster #a79c88" |
| `two` | true or false | false |
| `hide` | a whole number from 0 to 63 | 0 |

**`part:arch`** Arch. Body: fixed.

| Setting | May be | Starts as |
|---|---|---|
| `size` | three numbers, each from 0.004 to 60 m | [1.2, 0.225, 0.11] |
| `stuff` | `plain`, `wood`, `char`, `plaster`, `tile`, `thatch`, `stone`, `brick`, `paper`, `metal`, `cloth`, `mat`, `glass`, `paint`, `bamboo`, `straw`, `earth`, `leaf`, `slate`, `lamp` | "brick" |
| `color` | three numbers from 0 to 1: red, green, blue | [0.643, 0.329, 0.235] |
| `rise` | a number from 0 to 2 | 0 |
| `deep` | a number from 0.05 to 1 | 0.225 |
| `key` | text, up to 40 characters | "stone #8c897f" |
| `keystone` | true or false | false |
| `wedge` | a number from 0.04 to 0.6 | 0.075 |
| `fill` | text, up to 40 characters | "plaster #c9bda4" |

**`part:mould`** Moulding. Body: fixed.

| Setting | May be | Starts as |
|---|---|---|
| `size` | three numbers, each from 0.004 to 60 m | [2, 0.16, 0.14] |
| `stuff` | `plain`, `wood`, `char`, `plaster`, `tile`, `thatch`, `stone`, `brick`, `paper`, `metal`, `cloth`, `mat`, `glass`, `paint`, `bamboo`, `straw`, `earth`, `leaf`, `slate`, `lamp` | "stone" |
| `color` | three numbers from 0 to 1: red, green, blue | [0.549, 0.537, 0.498] |
| `form` | `string`, `cornice`, `cap`, `sill` | "string" |
| `blocks` | a number from 0 to 1 | 0 |

**`part:footing`** Footing. Body: fixed.

| Setting | May be | Starts as |
|---|---|---|
| `size` | three numbers, each from 0.004 to 60 m | [0.4, 0.2, 0.4] |
| `stuff` | `plain`, `wood`, `char`, `plaster`, `tile`, `thatch`, `stone`, `brick`, `paper`, `metal`, `cloth`, `mat`, `glass`, `paint`, `bamboo`, `straw`, `earth`, `leaf`, `slate`, `lamp` | "stone" |
| `color` | three numbers from 0 to 1: red, green, blue | [0.549, 0.537, 0.498] |
| `form` | `field`, `cut` | "field" |
| `show` | a number from 0 to 2 | 0.08 |

**`part:flatstone`** Flatstone. Body: fixed.

| Setting | May be | Starts as |
|---|---|---|
| `size` | three numbers, each from 0.004 to 60 m | [0.8, 0.2, 0.55] |
| `stuff` | `plain`, `wood`, `char`, `plaster`, `tile`, `thatch`, `stone`, `brick`, `paper`, `metal`, `cloth`, `mat`, `glass`, `paint`, `bamboo`, `straw`, `earth`, `leaf`, `slate`, `lamp` | "stone" |
| `color` | three numbers from 0 to 1: red, green, blue | [0.549, 0.537, 0.498] |

**`part:steps`** Steps. Body: fixed.

| Setting | May be | Starts as |
|---|---|---|
| `size` | three numbers, each from 0.004 to 60 m | [1.4, 0.54, 0.9] |
| `stuff` | `plain`, `wood`, `char`, `plaster`, `tile`, `thatch`, `stone`, `brick`, `paper`, `metal`, `cloth`, `mat`, `glass`, `paint`, `bamboo`, `straw`, `earth`, `leaf`, `slate`, `lamp` | "stone" |
| `color` | three numbers from 0 to 1: red, green, blue | [0.549, 0.537, 0.498] |
| `count` | a whole number from 0 to 40 | 0 |
| `form` | `stone`, `wood` | "stone" |

**`part:chimney`** Chimney. Body: fixed.

| Setting | May be | Starts as |
|---|---|---|
| `size` | three numbers, each from 0.004 to 60 m | [0.9, 1.6, 0.45] |
| `stuff` | `plain`, `wood`, `char`, `plaster`, `tile`, `thatch`, `stone`, `brick`, `paper`, `metal`, `cloth`, `mat`, `glass`, `paint`, `bamboo`, `straw`, `earth`, `leaf`, `slate`, `lamp` | "brick" |
| `color` | three numbers from 0 to 1: red, green, blue | [0.643, 0.329, 0.235] |
| `pots` | a whole number from 0 to 8 | 2 |
| `pot` | text, up to 40 characters | "tile #b5633f" |
| `cap` | text, up to 40 characters | "stone #8c897f" |
| `style` | `brick`, `rubble` | "brick" |

**`part:railing`** Railing. Body: fixed.

| Setting | May be | Starts as |
|---|---|---|
| `size` | three numbers, each from 0.004 to 60 m | [3.64, 0.8, 0.1] |
| `stuff` | `plain`, `wood`, `char`, `plaster`, `tile`, `thatch`, `stone`, `brick`, `paper`, `metal`, `cloth`, `mat`, `glass`, `paint`, `bamboo`, `straw`, `earth`, `leaf`, `slate`, `lamp` | "wood" |
| `color` | three numbers from 0 to 1: red, green, blue | [0.416, 0.325, 0.243] |
| `style` | `plain`, `veranda`, `iron`, `turned`, `capped` | "plain" |
| `every` | a number from 0.2 to 4 | 0.91 |
| `of2` | text, up to 40 characters | "metal #3c3a38" |
| `ends` | true or false | true |

**`part:stairs`** Stairs. Body: fixed.

| Setting | May be | Starts as |
|---|---|---|
| `size` | three numbers, each from 0.004 to 60 m | [0.9, 2.7, 2.6] |
| `stuff` | `plain`, `wood`, `char`, `plaster`, `tile`, `thatch`, `stone`, `brick`, `paper`, `metal`, `cloth`, `mat`, `glass`, `paint`, `bamboo`, `straw`, `earth`, `leaf`, `slate`, `lamp` | "wood" |
| `color` | three numbers from 0 to 1: red, green, blue | [0.545, 0.424, 0.298] |
| `rail` | true or false | false |

**`part:ladder`** Ladder. Body: fixed.

| Setting | May be | Starts as |
|---|---|---|
| `size` | three numbers, each from 0.004 to 60 m | [0.45, 2.7, 0.6] |
| `stuff` | `plain`, `wood`, `char`, `plaster`, `tile`, `thatch`, `stone`, `brick`, `paper`, `metal`, `cloth`, `mat`, `glass`, `paint`, `bamboo`, `straw`, `earth`, `leaf`, `slate`, `lamp` | "wood" |
| `color` | three numbers from 0 to 1: red, green, blue | [0.333, 0.259, 0.192] |
| `every` | a number from 0.15 to 1 | 0.3 |

**`part:roof`** Roof. Body: fixed.

| Setting | May be | Starts as |
|---|---|---|
| `size` | three numbers, each from 0.004 to 60 m | [5.46, 1.6, 3.64] |
| `stuff` | `plain`, `wood`, `char`, `plaster`, `tile`, `thatch`, `stone`, `brick`, `paper`, `metal`, `cloth`, `mat`, `glass`, `paint`, `bamboo`, `straw`, `earth`, `leaf`, `slate`, `lamp` | "tile" |
| `color` | three numbers from 0 to 1: red, green, blue | [0.314, 0.337, 0.373] |
| `form` | `gable`, `hip`, `hipgable`, `shed`, `skirt` | "gable" |
| `cover` | `pan`, `roll`, `slate`, `flat`, `shingle`, `thatch`, `boards`, `iron`, `bare` | "pan" |
| `pitch` | a number from 5 to 62 | 27 |
| `over` | a number from 0 to 2.6 | 0.8 |
| `verge` | a number from 0 to 2 | 0.4 |
| `curve` | a number from 0 to 0.5 | 0 |
| `lift` | a number from 0 to 0.8 | 0 |
| `gi` | a number from 0.1 to 0.9 | 0.5 |
| `set` | a number from 0.05 to 1.5 | 0.35 |
| `reach` | a number from 0.3 to 4 | 1 |
| `sides` | text, up to 40 characters | "front" |
| `wood` | text, up to 40 characters | "wood #5f4b39" |
| `wall` | text, up to 40 characters | "plaster #c9bda4" |
| `mortar` | text, up to 40 characters | "plaster #a59e8c" |
| `ridge` | text, up to 40 characters | "tile #50565f" |
| `gable` | `timber`, `plaster`, `boards`, `lattice`, `stone`, `none` | "timber" |
| `crest` | `own`, `layers`, `cap`, `boards` | "own" |
| `layers` | a whole number from 1 to 7 | 3 |
| `big` | a number from 0.4 to 2 | 1 |
| `thick` | a number from 0.15 to 1.2 | 0.5 |
| `rafters` | true or false | true |
| `gutter` | a whole number from 0 to 2 | 0 |
| `pendant` | true or false | false |
| `barge` | a number from 0.05 to 0.6 | 0.2 |
| `sag` | a number from 0 to 0.3 | 0 |
| `wear` | a number from 0 to 1 | 0.3 |

**`part:awning`** Awning. Body: fixed.

| Setting | May be | Starts as |
|---|---|---|
| `size` | three numbers, each from 0.004 to 60 m | [3.6, 2.4, 1.5] |
| `stuff` | `plain`, `wood`, `char`, `plaster`, `tile`, `thatch`, `stone`, `brick`, `paper`, `metal`, `cloth`, `mat`, `glass`, `paint`, `bamboo`, `straw`, `earth`, `leaf`, `slate`, `lamp` | "cloth" |
| `color` | three numbers from 0 to 1: red, green, blue | [0.663, 0.31, 0.227] |
| `of2` | text, up to 40 characters | "cloth #e8dcc0" |
| `stripes` | a whole number from 0 to 40 | 8 |
| `drop` | a number from 0.05 to 2 | 0.5 |
| `pole` | text, up to 40 characters | "wood #554231" |
| `valance` | a number from 0 to 0.6 | 0.18 |
| `sway` | a number from 0 to 2 | 0.35 |

**`part:pipe`** Pipe. Body: fixed.

| Setting | May be | Starts as |
|---|---|---|
| `size` | three numbers, each from 0.004 to 60 m | [0.12, 5, 0.12] |
| `stuff` | `plain`, `wood`, `char`, `plaster`, `tile`, `thatch`, `stone`, `brick`, `paper`, `metal`, `cloth`, `mat`, `glass`, `paint`, `bamboo`, `straw`, `earth`, `leaf`, `slate`, `lamp` | "metal" |
| `color` | three numbers from 0 to 1: red, green, blue | [0.353, 0.322, 0.282] |

**`part:lantern`** Lantern. Body: fixed.

| Setting | May be | Starts as |
|---|---|---|
| `size` | three numbers, each from 0.004 to 60 m | [0.28, 0.48, 0.28] |
| `stuff` | `plain`, `wood`, `char`, `plaster`, `tile`, `thatch`, `stone`, `brick`, `paper`, `metal`, `cloth`, `mat`, `glass`, `paint`, `bamboo`, `straw`, `earth`, `leaf`, `slate`, `lamp` | "wood" |
| `color` | three numbers from 0 to 1: red, green, blue | [0.333, 0.259, 0.192] |
| `paper` | text, up to 40 characters | "paper #f0dcae" |
| `style` | `hung`, `wall`, `floor`, `stone`, `glass` | "hung" |
| `lit` | a number from 0 to 1 | 1 |
| `mark` | `none`, `leaf`, `ring`, `cup`, `wave`, `fish`, `gourd`, `steps` | "none" |

**`part:sign`** Sign. Body: fixed.

| Setting | May be | Starts as |
|---|---|---|
| `size` | three numbers, each from 0.004 to 60 m | [0.7, 0.45, 0.04] |
| `stuff` | `plain`, `wood`, `char`, `plaster`, `tile`, `thatch`, `stone`, `brick`, `paper`, `metal`, `cloth`, `mat`, `glass`, `paint`, `bamboo`, `straw`, `earth`, `leaf`, `slate`, `lamp` | "wood" |
| `color` | three numbers from 0 to 1: red, green, blue | [0.29, 0.208, 0.149] |
| `of2` | text, up to 40 characters | "paint #e4c98c" |
| `mark` | `leaf`, `ring`, `cup`, `wave`, `fish`, `gourd`, `steps` | "leaf" |
| `hung` | true or false | true |
| `form` | `board`, `round`, `tall` | "board" |

**`part:mats`** Mats. Body: fixed.

| Setting | May be | Starts as |
|---|---|---|
| `size` | three numbers, each from 0.004 to 60 m | [2.73, 0.055, 2.73] |
| `stuff` | `plain`, `wood`, `char`, `plaster`, `tile`, `thatch`, `stone`, `brick`, `paper`, `metal`, `cloth`, `mat`, `glass`, `paint`, `bamboo`, `straw`, `earth`, `leaf`, `slate`, `lamp` | "mat" |
| `color` | three numbers from 0 to 1: red, green, blue | [0.769, 0.714, 0.518] |
| `edge` | text, up to 40 characters | "cloth #2c3a30" |

**`part:hearth`** Hearth. Body: fixed.

| Setting | May be | Starts as |
|---|---|---|
| `size` | three numbers, each from 0.004 to 60 m | [0.72, 0.09, 0.72] |
| `stuff` | `plain`, `wood`, `char`, `plaster`, `tile`, `thatch`, `stone`, `brick`, `paper`, `metal`, `cloth`, `mat`, `glass`, `paint`, `bamboo`, `straw`, `earth`, `leaf`, `slate`, `lamp` | "wood" |
| `color` | three numbers from 0 to 1: red, green, blue | [0.333, 0.259, 0.192] |
| `kettle` | true or false | true |
| `hook` | a number from 0 to 4 | 0 |

**`part:kettle`** Kettle. Body: fixed.

| Setting | May be | Starts as |
|---|---|---|
| `size` | three numbers, each from 0.004 to 60 m | [0.24, 0.2, 0.24] |

**`part:table`** Table. Body: fixed.

| Setting | May be | Starts as |
|---|---|---|
| `size` | three numbers, each from 0.004 to 60 m | [0.9, 0.32, 0.55] |
| `stuff` | `plain`, `wood`, `char`, `plaster`, `tile`, `thatch`, `stone`, `brick`, `paper`, `metal`, `cloth`, `mat`, `glass`, `paint`, `bamboo`, `straw`, `earth`, `leaf`, `slate`, `lamp` | "wood" |
| `color` | three numbers from 0 to 1: red, green, blue | [0.333, 0.259, 0.192] |

**`part:cushion`** Cushion. Body: fixed.

| Setting | May be | Starts as |
|---|---|---|
| `size` | three numbers, each from 0.004 to 60 m | [0.52, 0.07, 0.52] |
| `stuff` | `plain`, `wood`, `char`, `plaster`, `tile`, `thatch`, `stone`, `brick`, `paper`, `metal`, `cloth`, `mat`, `glass`, `paint`, `bamboo`, `straw`, `earth`, `leaf`, `slate`, `lamp` | "cloth" |
| `color` | three numbers from 0 to 1: red, green, blue | [0.42, 0.227, 0.227] |

**`part:jar`** Jar. Body: fixed.

| Setting | May be | Starts as |
|---|---|---|
| `size` | three numbers, each from 0.004 to 60 m | [0.34, 0.4, 0.34] |
| `stuff` | `plain`, `wood`, `char`, `plaster`, `tile`, `thatch`, `stone`, `brick`, `paper`, `metal`, `cloth`, `mat`, `glass`, `paint`, `bamboo`, `straw`, `earth`, `leaf`, `slate`, `lamp` | "tile" |
| `color` | three numbers from 0 to 1: red, green, blue | [0.42, 0.29, 0.216] |
| `form` | `jar`, `vase`, `bowl`, `pot`, `bottle`, `ball` | "jar" |
| `glaze` | text, up to 40 characters | "tile #3b3f3c" |

**`part:scroll`** Scroll. Body: fixed.

| Setting | May be | Starts as |
|---|---|---|
| `size` | three numbers, each from 0.004 to 60 m | [0.42, 1.3, 0.02] |
| `stuff` | `plain`, `wood`, `char`, `plaster`, `tile`, `thatch`, `stone`, `brick`, `paper`, `metal`, `cloth`, `mat`, `glass`, `paint`, `bamboo`, `straw`, `earth`, `leaf`, `slate`, `lamp` | "cloth" |
| `color` | three numbers from 0 to 1: red, green, blue | [0.541, 0.478, 0.353] |
| `paper` | text, up to 40 characters | "paper #e6dcc4" |

**`part:bell`** Bell. Body: fixed.

| Setting | May be | Starts as |
|---|---|---|
| `size` | three numbers, each from 0.004 to 60 m | [0.5, 0.75, 0.5] |
| `stuff` | `plain`, `wood`, `char`, `plaster`, `tile`, `thatch`, `stone`, `brick`, `paper`, `metal`, `cloth`, `mat`, `glass`, `paint`, `bamboo`, `straw`, `earth`, `leaf`, `slate`, `lamp` | "metal" |
| `color` | three numbers from 0 to 1: red, green, blue | [0.373, 0.416, 0.333] |

**`part:curb`** Well curb. Body: fixed.

| Setting | May be | Starts as |
|---|---|---|
| `size` | three numbers, each from 0.004 to 60 m | [1.1, 0.8, 1.1] |
| `stuff` | `plain`, `wood`, `char`, `plaster`, `tile`, `thatch`, `stone`, `brick`, `paper`, `metal`, `cloth`, `mat`, `glass`, `paint`, `bamboo`, `straw`, `earth`, `leaf`, `slate`, `lamp` | "stone" |
| `color` | three numbers from 0 to 1: red, green, blue | [0.549, 0.537, 0.498] |
| `form` | `timber`, `stone` | "timber" |
| `water` | a number from 0 to 3 | 0.4 |

**`part:bucket`** Bucket. Body: fixed.

| Setting | May be | Starts as |
|---|---|---|
| `size` | three numbers, each from 0.004 to 60 m | [0.3, 0.28, 0.3] |
| `stuff` | `plain`, `wood`, `char`, `plaster`, `tile`, `thatch`, `stone`, `brick`, `paper`, `metal`, `cloth`, `mat`, `glass`, `paint`, `bamboo`, `straw`, `earth`, `leaf`, `slate`, `lamp` | "wood" |
| `color` | three numbers from 0 to 1: red, green, blue | [0.545, 0.42, 0.271] |

**`part:pulley`** Pulley. Body: fixed.

| Setting | May be | Starts as |
|---|---|---|
| `size` | three numbers, each from 0.004 to 60 m | [0.3, 0.3, 0.08] |
| `stuff` | `plain`, `wood`, `char`, `plaster`, `tile`, `thatch`, `stone`, `brick`, `paper`, `metal`, `cloth`, `mat`, `glass`, `paint`, `bamboo`, `straw`, `earth`, `leaf`, `slate`, `lamp` | "wood" |
| `color` | three numbers from 0 to 1: red, green, blue | [0.42, 0.31, 0.212] |
| `rope` | a number from 0 to 6 | 1 |
| `hang` | a number from 0 to 1 | 0.05 |
| `load` | `none`, `bucket`, `hook` | "bucket" |

**`part:cask`** Barrel. Body: fixed.

| Setting | May be | Starts as |
|---|---|---|
| `size` | three numbers, each from 0.004 to 60 m | [0.58, 0.74, 0.58] |
| `stuff` | `plain`, `wood`, `char`, `plaster`, `tile`, `thatch`, `stone`, `brick`, `paper`, `metal`, `cloth`, `mat`, `glass`, `paint`, `bamboo`, `straw`, `earth`, `leaf`, `slate`, `lamp` | "wood" |
| `color` | three numbers from 0 to 1: red, green, blue | [0.49, 0.38, 0.263] |
| `of2` | text, up to 40 characters | "metal #3c3a38" |
| `full` | `closed`, `water`, `empty` | "closed" |

**`part:broom`** Broom. Body: fixed.

| Setting | May be | Starts as |
|---|---|---|
| `size` | three numbers, each from 0.004 to 60 m | [0.3, 1.5, 0.12] |
| `stuff` | `plain`, `wood`, `char`, `plaster`, `tile`, `thatch`, `stone`, `brick`, `paper`, `metal`, `cloth`, `mat`, `glass`, `paint`, `bamboo`, `straw`, `earth`, `leaf`, `slate`, `lamp` | "straw" |
| `color` | three numbers from 0 to 1: red, green, blue | [0.553, 0.455, 0.275] |
| `stick` | text, up to 40 characters | "bamboo #a08c58" |

**`part:logs`** Firewood. Body: fixed.

| Setting | May be | Starts as |
|---|---|---|
| `size` | three numbers, each from 0.004 to 60 m | [1.5, 0.9, 0.42] |
| `stuff` | `plain`, `wood`, `char`, `plaster`, `tile`, `thatch`, `stone`, `brick`, `paper`, `metal`, `cloth`, `mat`, `glass`, `paint`, `bamboo`, `straw`, `earth`, `leaf`, `slate`, `lamp` | "wood" |
| `color` | three numbers from 0 to 1: red, green, blue | [0.427, 0.325, 0.22] |
| `of2` | text, up to 40 characters | "wood #c6a475" |
| `unit` | a number from 0.06 to 0.4 | 0.13 |

**`part:sack`** Sack. Body: fixed.

| Setting | May be | Starts as |
|---|---|---|
| `size` | three numbers, each from 0.004 to 60 m | [0.46, 0.66, 0.4] |
| `stuff` | `plain`, `wood`, `char`, `plaster`, `tile`, `thatch`, `stone`, `brick`, `paper`, `metal`, `cloth`, `mat`, `glass`, `paint`, `bamboo`, `straw`, `earth`, `leaf`, `slate`, `lamp` | "cloth" |
| `color` | three numbers from 0 to 1: red, green, blue | [0.722, 0.651, 0.486] |

**`part:wheel`** Wheel. Body: fixed.

| Setting | May be | Starts as |
|---|---|---|
| `size` | three numbers, each from 0.004 to 60 m | [0.9, 0.9, 0.07] |
| `stuff` | `plain`, `wood`, `char`, `plaster`, `tile`, `thatch`, `stone`, `brick`, `paper`, `metal`, `cloth`, `mat`, `glass`, `paint`, `bamboo`, `straw`, `earth`, `leaf`, `slate`, `lamp` | "wood" |
| `color` | three numbers from 0 to 1: red, green, blue | [0.416, 0.31, 0.212] |
| `spokes` | a whole number from 4 to 24 | 12 |

**`part:linen`** Washing line. Body: fixed.

| Setting | May be | Starts as |
|---|---|---|
| `size` | three numbers, each from 0.004 to 60 m | [3.4, 0.2, 0.1] |
| `stuff` | `plain`, `wood`, `char`, `plaster`, `tile`, `thatch`, `stone`, `brick`, `paper`, `metal`, `cloth`, `mat`, `glass`, `paint`, `bamboo`, `straw`, `earth`, `leaf`, `slate`, `lamp` | "cloth" |
| `color` | three numbers from 0 to 1: red, green, blue | [0.906, 0.882, 0.824] |
| `of2` | text, up to 40 characters | "cloth #5a7391" |
| `of3` | text, up to 40 characters | "cloth #b4604a" |
| `sag` | a number from 0 to 1 | 0.12 |
| `sway` | a number from 0 to 2 | 0.7 |

**`part:sprig`** Small plant. Body: fixed.

| Setting | May be | Starts as |
|---|---|---|
| `size` | three numbers, each from 0.004 to 60 m | [0.4, 0.4, 0.4] |
| `stuff` | `plain`, `wood`, `char`, `plaster`, `tile`, `thatch`, `stone`, `brick`, `paper`, `metal`, `cloth`, `mat`, `glass`, `paint`, `bamboo`, `straw`, `earth`, `leaf`, `slate`, `lamp` | "leaf" |
| `color` | three numbers from 0 to 1: red, green, blue | [0.373, 0.498, 0.259] |
| `flower` | text, up to 40 characters | "leaf #cf6a55" |
| `blooms` | a number from 0 to 1 | 0.35 |
| `leaves` | a whole number from 4 to 120 | 54 |

**`part:shoots`** Rows of young plants. Body: none.

| Setting | May be | Starts as |
|---|---|---|
| `size` | three numbers, each from 0.004 to 60 m | [4, 0.4, 6] |
| `stuff` | `plain`, `wood`, `char`, `plaster`, `tile`, `thatch`, `stone`, `brick`, `paper`, `metal`, `cloth`, `mat`, `glass`, `paint`, `bamboo`, `straw`, `earth`, `leaf`, `slate`, `lamp` | "leaf" |
| `color` | three numbers from 0 to 1: red, green, blue | [0.525, 0.659, 0.243] |
| `apart` | a number from 0.15 to 3 | 0.5 |
| `rows` | a number from 0.2 to 4 | 0.8 |

**`part:rope`** Coil of rope. Body: fixed.

| Setting | May be | Starts as |
|---|---|---|
| `size` | three numbers, each from 0.004 to 60 m | [0.6, 0.18, 0.6] |
| `stuff` | `plain`, `wood`, `char`, `plaster`, `tile`, `thatch`, `stone`, `brick`, `paper`, `metal`, `cloth`, `mat`, `glass`, `paint`, `bamboo`, `straw`, `earth`, `leaf`, `slate`, `lamp` | "straw" |
| `color` | three numbers from 0 to 1: red, green, blue | [0.651, 0.553, 0.357] |
| `turns` | a whole number from 1 to 12 | 5 |

**`part:sill`** Slab. Body: fixed.

| Setting | May be | Starts as |
|---|---|---|
| `size` | three numbers, each from 0.004 to 60 m | [1.2, 0.1, 0.4] |
| `stuff` | `plain`, `wood`, `char`, `plaster`, `tile`, `thatch`, `stone`, `brick`, `paper`, `metal`, `cloth`, `mat`, `glass`, `paint`, `bamboo`, `straw`, `earth`, `leaf`, `slate`, `lamp` | "wood" |
| `color` | three numbers from 0 to 1: red, green, blue | [0.333, 0.259, 0.192] |
| `bevel` | a number from 0 to 0.1 | 0.008 |

**`part:span`** Arched bridge. Body: fixed.

| Setting | May be | Starts as |
|---|---|---|
| `size` | three numbers, each from 0.004 to 60 m | [10, 2, 2.4] |
| `stuff` | `plain`, `wood`, `char`, `plaster`, `tile`, `thatch`, `stone`, `brick`, `paper`, `metal`, `cloth`, `mat`, `glass`, `paint`, `bamboo`, `straw`, `earth`, `leaf`, `slate`, `lamp` | "wood" |
| `color` | three numbers from 0 to 1: red, green, blue | [0.541, 0.439, 0.314] |
| `rail` | text, up to 40 characters | "wood #6a533e" |
| `cap` | text, up to 40 characters | "metal #3c3a38" |
| `rise` | a number from 0 to 6 | 0.9 |
| `rails` | `none`, `plain`, `capped` | "capped" |
| `piers` | a whole number from 0 to 6 | 1 |
| `foot` | a number from 0.2 to 12 | 2 |

### Trees (18)

**`tree:cherry`** Cherry. Body: fixed.

| Setting | May be | Starts as |
|---|---|---|
| `seed` | a whole number from 0 to 99999 | 1 |
| `age` | a number from 1 to 100 yr | 70 |
| `size` | a number from 0.3 to 2.5 | 1 |
| `season` | `spring`, `summer`, `autumn`, `winter` | "spring" |
| `full` | a number from 0.1 to 1.6 | 1 |
| `shed` | a number from 0 to 150 /s | 14 |

**`tree:oak`** Oak. Body: fixed.

| Setting | May be | Starts as |
|---|---|---|
| `seed` | a whole number from 0 to 99999 | 1 |
| `age` | a number from 1 to 100 yr | 85 |
| `size` | a number from 0.3 to 2.5 | 1 |
| `season` | `spring`, `summer`, `autumn`, `winter` | "summer" |
| `full` | a number from 0.1 to 1.6 | 1 |
| `shed` | a number from 0 to 150 /s | 0 |

**`tree:camphor`** Camphor. Body: fixed.

| Setting | May be | Starts as |
|---|---|---|
| `seed` | a whole number from 0 to 99999 | 1 |
| `age` | a number from 1 to 100 yr | 100 |
| `size` | a number from 0.3 to 2.5 | 1 |
| `season` | `spring`, `summer`, `autumn`, `winter` | "summer" |
| `full` | a number from 0.1 to 1.6 | 1 |
| `shed` | a number from 0 to 150 /s | 0 |

**`tree:maple`** Japanese maple. Body: fixed.

| Setting | May be | Starts as |
|---|---|---|
| `seed` | a whole number from 0 to 99999 | 1 |
| `age` | a number from 1 to 100 yr | 60 |
| `size` | a number from 0.3 to 2.5 | 1 |
| `season` | `spring`, `summer`, `autumn`, `winter` | "summer" |
| `full` | a number from 0.1 to 1.6 | 1 |
| `shed` | a number from 0 to 150 /s | 0 |

**`tree:winter`** Bare winter tree. Body: fixed.

| Setting | May be | Starts as |
|---|---|---|
| `seed` | a whole number from 0 to 99999 | 1 |
| `age` | a number from 1 to 100 yr | 80 |
| `size` | a number from 0.3 to 2.5 | 1 |
| `season` | `spring`, `summer`, `autumn`, `winter` | "winter" |
| `full` | a number from 0.1 to 1.6 | 1 |
| `shed` | a number from 0 to 150 /s | 0 |

**`tree:willow`** Willow. Body: fixed.

| Setting | May be | Starts as |
|---|---|---|
| `seed` | a whole number from 0 to 99999 | 1 |
| `age` | a number from 1 to 100 yr | 65 |
| `size` | a number from 0.3 to 2.5 | 1 |
| `season` | `spring`, `summer`, `autumn`, `winter` | "summer" |
| `full` | a number from 0.1 to 1.6 | 1 |
| `shed` | a number from 0 to 150 /s | 0 |

**`tree:birch`** Birch. Body: fixed.

| Setting | May be | Starts as |
|---|---|---|
| `seed` | a whole number from 0 to 99999 | 1 |
| `age` | a number from 1 to 100 yr | 60 |
| `size` | a number from 0.3 to 2.5 | 1 |
| `season` | `spring`, `summer`, `autumn`, `winter` | "summer" |
| `full` | a number from 0.1 to 1.6 | 1 |
| `shed` | a number from 0 to 150 /s | 0 |

**`tree:spruce`** Spruce. Body: fixed.

| Setting | May be | Starts as |
|---|---|---|
| `seed` | a whole number from 0 to 99999 | 1 |
| `age` | a number from 1 to 100 yr | 60 |
| `size` | a number from 0.3 to 2.5 | 1 |
| `season` | `spring`, `summer`, `autumn`, `winter` | "summer" |
| `full` | a number from 0.1 to 1.6 | 1 |
| `shed` | a number from 0 to 150 /s | 0 |

**`tree:blackpine`** Black pine. Body: fixed.

| Setting | May be | Starts as |
|---|---|---|
| `seed` | a whole number from 0 to 99999 | 1 |
| `age` | a number from 1 to 100 yr | 80 |
| `size` | a number from 0.3 to 2.5 | 1 |
| `season` | `spring`, `summer`, `autumn`, `winter` | "summer" |
| `full` | a number from 0.1 to 1.6 | 1 |
| `shed` | a number from 0 to 150 /s | 0 |
| `stone` | a number from 0 to 1.6 m | 0 |

**`tree:bamboo`** Bamboo. Body: fixed.

| Setting | May be | Starts as |
|---|---|---|
| `seed` | a whole number from 0 to 99999 | 1 |
| `age` | a number from 1 to 100 yr | 70 |
| `size` | a number from 0.3 to 2.5 | 1 |
| `season` | `spring`, `summer`, `autumn`, `winter` | "summer" |
| `full` | a number from 0.1 to 1.6 | 1 |
| `shed` | a number from 0 to 150 /s | 0 |

**`tree:wisteria`** Wisteria on a frame. Body: fixed.

| Setting | May be | Starts as |
|---|---|---|
| `seed` | a whole number from 0 to 99999 | 1 |
| `age` | a number from 1 to 100 yr | 75 |
| `size` | a number from 0.3 to 2.5 | 1 |
| `season` | `spring`, `summer`, `autumn`, `winter` | "spring" |
| `full` | a number from 0.1 to 1.6 | 1 |
| `shed` | a number from 0 to 150 /s | 6 |

**`tree:fern`** Fern. Body: none.

| Setting | May be | Starts as |
|---|---|---|
| `seed` | a whole number from 0 to 99999 | 1 |
| `age` | a number from 1 to 100 yr | 60 |
| `size` | a number from 0.3 to 2.5 | 1 |
| `season` | `spring`, `summer`, `autumn`, `winter` | "summer" |
| `full` | a number from 0.1 to 1.6 | 1 |
| `shed` | a number from 0 to 150 /s | 0 |

**`tree:reed`** Reeds. Body: none.

| Setting | May be | Starts as |
|---|---|---|
| `seed` | a whole number from 0 to 99999 | 1 |
| `age` | a number from 1 to 100 yr | 60 |
| `size` | a number from 0.3 to 2.5 | 1 |
| `season` | `spring`, `summer`, `autumn`, `winter` | "summer" |
| `full` | a number from 0.1 to 1.6 | 1 |
| `shed` | a number from 0 to 150 /s | 0 |

**`tree:azalea`** Azalea. Body: none.

| Setting | May be | Starts as |
|---|---|---|
| `seed` | a whole number from 0 to 99999 | 1 |
| `age` | a number from 1 to 100 yr | 60 |
| `size` | a number from 0.3 to 2.5 | 1 |
| `season` | `spring`, `summer`, `autumn`, `winter` | "spring" |
| `full` | a number from 0.1 to 1.6 | 1 |
| `shed` | a number from 0 to 150 /s | 0 |

**`tree:palm`** Palm. Body: fixed.

| Setting | May be | Starts as |
|---|---|---|
| `seed` | a whole number from 0 to 99999 | 1 |
| `age` | a number from 1 to 100 yr | 60 |
| `size` | a number from 0.3 to 2.5 | 1 |
| `season` | `spring`, `summer`, `autumn`, `winter` | "summer" |
| `full` | a number from 0.1 to 1.6 | 1 |
| `shed` | a number from 0 to 150 /s | 0 |

**`tree:acacia`** Acacia. Body: fixed.

| Setting | May be | Starts as |
|---|---|---|
| `seed` | a whole number from 0 to 99999 | 1 |
| `age` | a number from 1 to 100 yr | 70 |
| `size` | a number from 0.3 to 2.5 | 1 |
| `season` | `spring`, `summer`, `autumn`, `winter` | "summer" |
| `full` | a number from 0.1 to 1.6 | 1 |
| `shed` | a number from 0 to 150 /s | 0 |

**`tree:broadleaf`** Broad-leaved plant. Body: fixed.

| Setting | May be | Starts as |
|---|---|---|
| `seed` | a whole number from 0 to 99999 | 1 |
| `age` | a number from 1 to 100 yr | 60 |
| `size` | a number from 0.3 to 2.5 | 1 |
| `season` | `spring`, `summer`, `autumn`, `winter` | "summer" |
| `full` | a number from 0.1 to 1.6 | 1 |
| `shed` | a number from 0 to 150 /s | 0 |

**`tree:wood`** Wood. Body: fixed.

| Setting | May be | Starts as |
|---|---|---|
| `species` | `mixed`, `cherry`, `oak`, `camphor`, `maple`, `winter`, `willow`, `birch`, `spruce`, `blackpine`, `bamboo`, `wisteria`, `fern`, `reed`, `azalea`, `palm`, `acacia`, `broadleaf` | "mixed" |
| `many` | a whole number from 1 to 500 | 40 |
| `area` | two numbers, each from 4 to 600 m | [60, 60] |
| `gap` | a number from 0.5 to 40 m | 5 |
| `clear` | a number from 0 to 280 m | 0 |
| `kinds` | a whole number from 1 to 6 | 3 |
| `age` | a number from 1 to 100 yr | 60 |
| `ages` | a number from 0 to 1 | 0.3 |
| `season` | `own`, `spring`, `summer`, `autumn`, `winter` | "own" |
| `full` | a number from 0.1 to 1.6 | 1 |
| `shed` | a number from 0 to 150 /s | 0 |
| `seed` | a whole number from 0 to 99999 | 1 |
| `ways` | a number from 0 to 20 m | 0 |

### People (33)

**`figure:wayfarer`** Wayfarer (player). Body: none.

| Setting | May be | Starts as |
|---|---|---|
| `pace` | a number from 1 to 14 m/s | 5.2 |
| `staff` | true or false | true |

**`figure:villager`** Villager. Body: none.

| Setting | May be | Starts as |
|---|---|---|
| `role` | `farmer`, `carpenter`, `mason`, `weaver`, `smith`, `merchant`, `elder`, `child`, `plain` | "farmer" |
| `hue` | a whole number from 0 to 5 | 0 |
| `tone` | a whole number from 0 to 2 | 0 |
| `act` | `idle`, `talk`, `listen`, `wave`, `work`, `forage`, `sit`, `cheer` | "idle" |

**`figure:still`** Still one. Body: none; comes with `walk`, `bot`, `health`. No settings.

**`figure:wanderer`** Wanderer. Body: none; comes with `walk`. No settings.

**`figure:traveller`** Traveller. Body: none; comes with `walk`.

| Setting | May be | Starts as |
|---|---|---|
| `cloth` | three numbers from 0 to 1: red, green, blue | [0.196, 0.221, 0.272] |
| `tall` | a number from 0.8 to 1.25 | 1 |
| `staff` | true or false | false |
| `act` | `idle`, `talk`, `listen`, `wave`, `work`, `forage`, `sit`, `cheer` | "idle" |

**`figure:reed`** Reed fighter. Body: none; comes with `walk`.

| Setting | May be | Starts as |
|---|---|---|
| `cloth` | three numbers from 0 to 1: red, green, blue | [0.379, 0.462, 0.277] |
| `tall` | a number from 0.8 to 1.25 | 1 |
| `staff` | true or false | false |
| `act` | `idle`, `talk`, `listen`, `wave`, `work`, `forage`, `sit`, `cheer` | "idle" |

**`figure:crane`** Old master. Body: none; comes with `walk`.

| Setting | May be | Starts as |
|---|---|---|
| `cloth` | three numbers from 0 to 1: red, green, blue | [0.201, 0.244, 0.289] |
| `tall` | a number from 0.8 to 1.25 | 1 |
| `staff` | true or false | false |
| `act` | `idle`, `talk`, `listen`, `wave`, `work`, `forage`, `sit`, `cheer` | "idle" |

**`figure:lamp`** Standard lamp. Body: none; comes with `walk`.

| Setting | May be | Starts as |
|---|---|---|
| `tall` | a number from 0.8 to 1.25 | 1 |
| `act` | `idle`, `talk`, `listen`, `wave`, `work`, `forage`, `sit`, `cheer` | "idle" |

**`figure:porter`** Porter. Body: none; comes with `walk`.

| Setting | May be | Starts as |
|---|---|---|
| `cloth` | three numbers from 0 to 1: red, green, blue | [0.274, 0.312, 0.383] |
| `tall` | a number from 0.8 to 1.25 | 1 |
| `staff` | true or false | false |
| `act` | `idle`, `talk`, `listen`, `wave`, `work`, `forage`, `sit`, `cheer` | "idle" |

**`figure:clock`** Tall clock. Body: none; comes with `walk`.

| Setting | May be | Starts as |
|---|---|---|
| `tall` | a number from 0.8 to 1.25 | 1 |
| `act` | `idle`, `talk`, `listen`, `wave`, `work`, `forage`, `sit`, `cheer` | "idle" |

**`figure:wardrobe`** Wardrobe. Body: none; comes with `walk`.

| Setting | May be | Starts as |
|---|---|---|
| `tall` | a number from 0.8 to 1.25 | 1 |
| `act` | `idle`, `talk`, `listen`, `wave`, `work`, `forage`, `sit`, `cheer` | "idle" |

**`figure:tenant`** Tenant. Body: none; comes with `walk`.

| Setting | May be | Starts as |
|---|---|---|
| `cloth` | three numbers from 0 to 1: red, green, blue | [0.321, 0.373, 0.181] |
| `tall` | a number from 0.8 to 1.25 | 1 |
| `staff` | true or false | false |
| `act` | `idle`, `talk`, `listen`, `wave`, `work`, `forage`, `sit`, `cheer` | "idle" |

**`figure:courier`** Courier. Body: none; comes with `walk`.

| Setting | May be | Starts as |
|---|---|---|
| `cloth` | three numbers from 0 to 1: red, green, blue | [0.652, 0.524, 0.295] |
| `tall` | a number from 0.8 to 1.25 | 1 |
| `staff` | true or false | false |
| `act` | `idle`, `talk`, `listen`, `wave`, `work`, `forage`, `sit`, `cheer` | "idle" |

**`figure:dockhand`** Dockhand. Body: none; comes with `walk`.

| Setting | May be | Starts as |
|---|---|---|
| `cloth` | three numbers from 0 to 1: red, green, blue | [0.248, 0.258, 0.309] |
| `tall` | a number from 0.8 to 1.25 | 1 |
| `staff` | true or false | false |
| `act` | `idle`, `talk`, `listen`, `wave`, `work`, `forage`, `sit`, `cheer` | "idle" |

**`figure:racer`** Racer. Body: none; comes with `walk`.

| Setting | May be | Starts as |
|---|---|---|
| `cloth` | three numbers from 0 to 1: red, green, blue | [0.297, 0.459, 0.334] |
| `tall` | a number from 0.8 to 1.25 | 1 |
| `staff` | true or false | false |
| `act` | `idle`, `talk`, `listen`, `wave`, `work`, `forage`, `sit`, `cheer` | "idle" |

**`figure:pilot`** Pilot. Body: none; comes with `walk`.

| Setting | May be | Starts as |
|---|---|---|
| `tall` | a number from 0.8 to 1.25 | 1 |
| `staff` | true or false | false |
| `act` | `idle`, `talk`, `listen`, `wave`, `work`, `forage`, `sit`, `cheer` | "idle" |

**`figure:champion`** Champion. Body: none; comes with `walk`.

| Setting | May be | Starts as |
|---|---|---|
| `cloth` | three numbers from 0 to 1: red, green, blue | [0.353, 0.466, 0.482] |
| `tall` | a number from 0.8 to 1.25 | 1 |
| `staff` | true or false | false |
| `act` | `idle`, `talk`, `listen`, `wave`, `work`, `forage`, `sit`, `cheer` | "idle" |

**`figure:weaver`** Weaver. Body: none; comes with `walk`.

| Setting | May be | Starts as |
|---|---|---|
| `cloth` | three numbers from 0 to 1: red, green, blue | [0.201, 0.265, 0.364] |
| `tall` | a number from 0.8 to 1.25 | 1 |
| `staff` | true or false | false |
| `act` | `idle`, `talk`, `listen`, `wave`, `work`, `forage`, `sit`, `cheer` | "idle" |

**`figure:fisherman`** Fisherman. Body: none; comes with `walk`.

| Setting | May be | Starts as |
|---|---|---|
| `cloth` | three numbers from 0 to 1: red, green, blue | [0.307, 0.393, 0.473] |
| `tall` | a number from 0.8 to 1.25 | 1 |
| `staff` | true or false | false |
| `act` | `idle`, `talk`, `listen`, `wave`, `work`, `forage`, `sit`, `cheer` | "idle" |

**`figure:keeper`** Keeper. Body: none; comes with `walk`.

| Setting | May be | Starts as |
|---|---|---|
| `cloth` | three numbers from 0 to 1: red, green, blue | [0.415, 0.178, 0.161] |
| `tall` | a number from 0.8 to 1.25 | 1 |
| `staff` | true or false | false |
| `act` | `idle`, `talk`, `listen`, `wave`, `work`, `forage`, `sit`, `cheer` | "idle" |

**`figure:farmer`** Farmer. Body: none; comes with `walk`.

| Setting | May be | Starts as |
|---|---|---|
| `cloth` | three numbers from 0 to 1: red, green, blue | [0.288, 0.35, 0.407] |
| `tall` | a number from 0.8 to 1.25 | 1 |
| `staff` | true or false | false |
| `act` | `idle`, `talk`, `listen`, `wave`, `work`, `forage`, `sit`, `cheer` | "idle" |

**`figure:swordsman`** Swordsman. Body: none; comes with `walk`.

| Setting | May be | Starts as |
|---|---|---|
| `tall` | a number from 0.8 to 1.25 | 1 |
| `staff` | true or false | false |
| `act` | `idle`, `talk`, `listen`, `wave`, `work`, `forage`, `sit`, `cheer` | "idle" |

**`figure:brigand`** Brigand. Body: none; comes with `walk`.

| Setting | May be | Starts as |
|---|---|---|
| `cloth` | three numbers from 0 to 1: red, green, blue | [0.501, 0.446, 0.275] |
| `tall` | a number from 0.8 to 1.25 | 1 |
| `staff` | true or false | false |
| `act` | `idle`, `talk`, `listen`, `wave`, `work`, `forage`, `sit`, `cheer` | "idle" |

**`figure:brawler`** Brawler. Body: none; comes with `walk`.

| Setting | May be | Starts as |
|---|---|---|
| `cloth` | three numbers from 0 to 1: red, green, blue | [0.344, 0.203, 0.192] |
| `tall` | a number from 0.8 to 1.25 | 1 |
| `staff` | true or false | false |
| `act` | `idle`, `talk`, `listen`, `wave`, `work`, `forage`, `sit`, `cheer` | "idle" |

**`figure:scout`** Scout. Body: none; comes with `walk`.

| Setting | May be | Starts as |
|---|---|---|
| `tall` | a number from 0.8 to 1.25 | 1 |
| `staff` | true or false | false |
| `act` | `idle`, `talk`, `listen`, `wave`, `work`, `forage`, `sit`, `cheer` | "idle" |

**`figure:dancer`** Dancer. Body: none; comes with `walk`.

| Setting | May be | Starts as |
|---|---|---|
| `cloth` | three numbers from 0 to 1: red, green, blue | [0.752, 0.608, 0.382] |
| `tall` | a number from 0.8 to 1.25 | 1 |
| `staff` | true or false | false |
| `act` | `idle`, `talk`, `listen`, `wave`, `work`, `forage`, `sit`, `cheer` | "idle" |

**`figure:stone`** Stone keeper. Body: none; comes with `walk`.

| Setting | May be | Starts as |
|---|---|---|
| `tall` | a number from 0.8 to 1.25 | 1 |
| `staff` | true or false | false |
| `act` | `idle`, `talk`, `listen`, `wave`, `work`, `forage`, `sit`, `cheer` | "idle" |

**`figure:child`** Child. Body: none; comes with `walk`.

| Setting | May be | Starts as |
|---|---|---|
| `cloth` | three numbers from 0 to 1: red, green, blue | [0.605, 0.488, 0.237] |
| `tall` | a number from 0.8 to 1.25 | 1 |
| `staff` | true or false | false |
| `act` | `idle`, `talk`, `listen`, `wave`, `work`, `forage`, `sit`, `cheer` | "idle" |

**`figure:merchant`** Merchant. Body: none; comes with `walk`.

| Setting | May be | Starts as |
|---|---|---|
| `cloth` | three numbers from 0 to 1: red, green, blue | [0.624, 0.342, 0.176] |
| `tall` | a number from 0.8 to 1.25 | 1 |
| `staff` | true or false | false |
| `act` | `idle`, `talk`, `listen`, `wave`, `work`, `forage`, `sit`, `cheer` | "idle" |

**`figure:cook`** Cook. Body: none; comes with `walk`.

| Setting | May be | Starts as |
|---|---|---|
| `cloth` | three numbers from 0 to 1: red, green, blue | [0.318, 0.124, 0.138] |
| `tall` | a number from 0.8 to 1.25 | 1 |
| `staff` | true or false | false |
| `act` | `idle`, `talk`, `listen`, `wave`, `work`, `forage`, `sit`, `cheer` | "idle" |

**`figure:monk`** Monk. Body: none; comes with `walk`.

| Setting | May be | Starts as |
|---|---|---|
| `cloth` | three numbers from 0 to 1: red, green, blue | [0.649, 0.474, 0.191] |
| `tall` | a number from 0.8 to 1.25 | 1 |
| `staff` | true or false | false |
| `act` | `idle`, `talk`, `listen`, `wave`, `work`, `forage`, `sit`, `cheer` | "idle" |

**`figure:warden`** Warden. Body: none; comes with `walk`.

| Setting | May be | Starts as |
|---|---|---|
| `tall` | a number from 0.8 to 1.25 | 1 |
| `staff` | true or false | false |
| `act` | `idle`, `talk`, `listen`, `wave`, `work`, `forage`, `sit`, `cheer` | "idle" |

**`figure:surfer`** Surfer. Body: none; comes with `walk`.

| Setting | May be | Starts as |
|---|---|---|
| `cloth` | three numbers from 0 to 1: red, green, blue | [0.144, 0.355, 0.43] |
| `tall` | a number from 0.8 to 1.25 | 1 |
| `staff` | true or false | false |
| `act` | `idle`, `talk`, `listen`, `wave`, `work`, `forage`, `sit`, `cheer` | "idle" |


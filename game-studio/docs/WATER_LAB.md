# The Water Lab

A room of the studio for looking at water. It opens from the rail, from **World** and from **Find**, over whatever is open there, and **Back** returns to it. It runs on the engine the games run on, and adds to it a wave tank, readings and films.

**Use this water** puts the sea you have made into the world that is open, and **Use this wave** puts the wave where the water there is two to seven metres deep, near what you were looking at. One Undo takes either out again. A world without a sea cannot take them: **Start a new world with it**, under Water, makes one. (How a room works: [ADR-057](adr/ADR-057-rooms-of-the-studio.md).)

It is also a page of its own, `water.html`:

```
water.html ?bench=sea | wave | tank   ?q=low|medium|high   ?gl   ?soft
```

## The three benches

| Bench | What it is | What can be set |
|---|---|---|
| Open sea | The sea that a wind raises (`engine/land/ocean.js`, ADR-055), by an island with a light | The wind and over how many kilometres it blows, a swell from elsewhere, how sharp the crests are, foam. Six seas to begin from. Boats and a ship to send across, a storm of seventy seconds to ride out |
| Breaking wave | A wave that throws its lip (`engine/surf`, docs/SURF.md), in First light's bay | Height, soft to hollow, how fast it runs along, the set |
| Wave tank | 24 by 15 metres of water behind glass (`studio/lab/tank.js`) | Seven tanks: open water, two gaps, a harbour, a shoal, an island, a dam that breaks, a river. The paddle, the level, whether high waves lean forward. Pour, stir, raise the floor, dig |

What is put into the water floats or sinks by its own weight (`engine/play/float.js`). A tap drops what is chosen below the picture.

## Readings

A pole stands in the water and is read ten times a second. Under **Readings**: the significant height (4 times the standard deviation), the highest wave, the time and length from one to the next, how the energy lies over long and short waves beside what such a wind should raise (JONSWAP), and a cut through the water as it is. On the sea the last minute is worked out at once, for a sea is a sum that holds for any time. **Save the readings** writes them as `.csv`.

## Films

**Make the film** draws picture by picture: the world waits for each one, so the film is smooth at any size, however slow the device. 2 to 60 seconds; wide, upright, square, cinema; 720p to 4K; 24, 30 or 60 a second; a quarter of the speed to twice as fast; six ways for the camera to go; with the height graph in it or without. What lies inside the frame on the screen is what is in the film. **Record what I do** takes what is on the screen as it happens.

The pictures are coded by the browser (WebCodecs: H.264, else VP9) and put into an `.mp4` by `engine/video/mp4.js`, here on the page: nothing is sent anywhere. A browser that codes no films gives single pictures in a `.zip`. There is no sound in them.

```js
const F = createFilmer(E);      // engine/video/film.js, for any page with an engine
const r = await F.film({ width: 1920, height: 1080, rate: 30, seconds: 10, camera: (u) => ({ eye, target, fov }), tell: ({ done, of, left }) => {} });      // r.blob
```

## The tank's sums, and how they were checked

The shallow water equations on a net of 10 cm (15 on a phone), after Stelling and Duinmeijer (2003), with edges that let waves out (Flather 1976). `tests/tank.test.mjs` holds them against what is known:

| Question | Answer |
|---|---|
| A lake over hills, five seconds | stays at rest (under 0.1 mm/s) |
| A closed basin, whatever is done in it | keeps its water to 2 parts in 10,000 |
| How fast a low wave runs, 0.3 to 1.6 m deep | the root of g times the depth, within 2 % |
| A dam of 1 m breaking over 0.2 m | the step and the level behind it as Stoker (1957) has them, within 2 cm |
| Waves at an open edge | under 3 % comes back |
| Two gaps | dark where the two ways differ by half a wave |

What it cannot do: in such sums all waves run as fast as long ones, so short ripples do not fall behind; nothing is thrown over; and with "high waves lean forward" on, a high wave soon becomes a step.

## To Blender

**Save it for Blender** (under Film) writes up to five seconds as a `.zip`: the surface as a point cache, its foam, light and camera, a script, and a `README.txt`. Then, with no window:

```
blender -b --factory-startup -P water.py -- --in . --picture still.png --samples 64
blender -b --factory-startup -P water.py -- --in . --film water.mp4 --blend water.blend --glb water.glb --usd water.usdc --abc water.abc
```

Blender 4.2 or later; made with 5.3. The same without a page, from Node: `studio/lab/study.js` runs a sea or a tank, `studio/lab/blender.js` writes the files.

## For agents (docs/MCP.md)

| Tool | What it does |
|---|---|
| `arcadia_water_sea`, `arcadia_water_tank` | run a sea or a tank, read at up to twelve poles, beside what the book expects |
| `arcadia_water_read`, `arcadia_water_runs`, `arcadia_water_theory` | look closer, list, ask the book |
| `arcadia_water_world` | give an open world this sea |
| `arcadia_water_export`, `arcadia_water_blender` | files, and pictures, films, `.blend`, `.glb`, `.usdc`, `.abc` by Blender with no window |
| `arcadia_blender`, `arcadia_blender_model`, `arcadia_blender_world` | is Blender here; a model or a whole world into it |

Resources: `arcadia://water/presets`, `equations`, `blender`, `runs`, and for each run `arcadia://water/run/{id}` with `series.csv`, `spectrum.csv` and `map.png`. Prompt: `study_water`. Set `ARCADIA_BLENDER` to the program `blender`, or to a Python that has `bpy`. Only the two scripts in `tools/blender/` are ever run in it.

## As a page elsewhere

`node tools/pack_lab.mjs <out> [--local-three]` makes the lab as a folder: 18 MB with three.js, of which a visitor fetches what a bench needs.

## Tests

`tests/mp4.test.mjs` (against ffmpeg), `tests/tank.test.mjs`, `tests/study.test.mjs` (with `ARCADIA_BLENDER` set it also runs Blender), `tests/browser/lab_test.mjs`.

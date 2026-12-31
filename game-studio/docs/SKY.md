# The air and the clouds

A world can be lit by its own air in place of the painted sky, and can have clouds with depth. Either works without the other.
Both are off unless a world asks for them, and a world that does not is drawn exactly as before.

In the studio they are two groups in the World panel, **Sky and air** and **Clouds**, each with a row of samples to start from; every
sample is one step of Undo. In chat they are asked for in words. An agent sets the same settings (`docs/MCP.md`).

## The air (`look.sky: "air"`)

The hour says where the sun stands, as it always has. Everything else is worked out from how its light comes through the air:

- **The dome.** Blue overhead because air scatters blue most, pale at the horizon because one looks through so much of it, orange
  where the sun is low because the blue has been scattered out on the way. After sunset the planet's own shadow rises opposite the
  sun, grey-blue under a band of rose. Stars and the moon are the ones there were, and come out as the light goes.
- **The sunlight.** Its colour and strength are the same sum, done in plain JavaScript, so the light on the ground and the disc in
  the sky always agree.
- **The light of the sky.** The environment map is made from this dome.
- **Distance.** Each thing loses some of its own light on the way to the eye, most of it blue (on Earth), and takes on the light of the
  air in front of it: bluer away from the sun, warmer towards it. Once the sun is down the air close by lies in shade, and only what is far
  takes the red of the horizon. The world's own even fog and low mist still lie over that, in the same colour.
- **The land goes on.** Below the horizon the dome is drawn as level land (or sea) in the colour the world's own ground has at its
  edge, through the same air, so a small world has no edge and none shows from an aeroplane. It lies at the lowest height the world's
  edge has, with paler and darker stretches in it.
- **The eye.** At noon a picture is exposed as it is under the painted sky. As the light goes the picture opens, not all the way: dusk
  is darker than noon, and is still a picture. After sunset the glow is many times brighter than the rest of the sky, which an eye hardly
  notices, as it opens for each part by itself; so the dimmer parts are raised towards the glow, and dusk goes over into night with no
  dark gap between.

| Setting | What it does | Starts as |
|---|---|---|
| `look.sky` | `clock` the painted sky, `air` this one, `set` the light a baked place was made in | `clock` |
| `look.airAmount` | How much air there is: 1 is Earth's. Little of it: a dark sky and hard light | 1 |
| `look.airHaze` | How much haze is in it: 1 a clean day, 12 a hazy one, 28 dust | 1 |
| `look.airFar` | How strongly distance is felt: 1 as on Earth, where a hill two kilometres off is hardly paler. More makes a small world look larger. Clouds stand at their true distances and take a quarter of it | 3 |
| `look.airSun` | The size of the sun: 1 as it is from Earth | 1 |
| `look.airOzone` | Ozone high up, which keeps the top of the sky blue at dusk | 1 |
| `look.airGround` | How bright the land is that throws light back up into the air | 0.3 |
| `look.airTint` | The colour the air scatters most: what colour the sky is, and by what is left over, the sunset | blue |
| `look.airDust` | The colour of the haze | white |

Samples: Painted, Clear, Hazy, Desert dust, Thin air, Another world. They also set `look.fog`, because the usual fog hides what
clear air is there to show.

## The clouds (`cloud.on`)

One layer of the sky, between a base and a top, that is looked through a step at a time; and, if wanted, a thin sheet far above it.
A map says where cloud stands and how tall it grows there; the cloud is then cut out of a block of noise. The layer bends down with
distance, so clouds come down to the horizon.

At each step where there is cloud four lights are added up: the sun's, through as much cloud as lies between (looked for in six
places towards the sun, in four on low); the sky's, from above and from low down all round; what has seeped through the cloud
overhead after being thrown about in it; and the land's, from below. That is what makes them dark underneath where they are thick and
pale where they are thin, white where the sun is on them and edged with light against it. In the last light the tops are still lit when
the undersides are not. A storm's underside is not flat but hangs in slow rolls. Beyond some fifteen kilometres they go over into the
haze, before they are finer than the rays that look for them.

They are put into the picture after the scene is lit and before it is smoothed, with depth respected: a mountain stands in front of a
cloud, a cloud in front of a mountain, and one can fly into them. The air lies in front of a cloud as it does in front of a hill. Their shade
falls on the land from the same map and drifts with them. A sky that is closed takes the colour out of the air beneath it, greys the
light, and the picture opens a little for it.

They work under the painted sky too: its flat clouds are put away while these are on, and the light is the hour's.

| Setting | What it does | Starts as |
|---|---|---|
| `cloud.on` | Clouds with depth, or none | false |
| `cloud.kind` | `fair` heaps with room between them, `deck` a low sheet of rolls, `towering` tall heaps, `storm` a dark ceiling | `fair` |
| `cloud.cover` | How much of the sky: 0 none, 1 closed | 0.4 |
| `cloud.base`, `cloud.thickness` | Where the layer begins and how deep it is, in metres | 900, 700 |
| `cloud.density` | How solid they are | 1 |
| `cloud.detail` | How finely their edges are cut | 0.6 |
| `cloud.high` | The thin sheet at 7,200 m | 0.25 |
| `cloud.speed`, `cloud.direction` | How fast they drift (m/s) and towards where (0 is +z, 90 is +x) | 8, 60 |
| `cloud.shadow` | How much of the sun their shade takes from the land | 0.8 |

Where they stand comes from the ground's seed (`ground.seed`): the same seed is the same sky on every machine.

**While a world is played** clouds can come and go (`c.alter`: `cloud.on`, or rain and snow, which bring a closed sky with them). They gather over about three seconds, once their map is there, and part as slowly; how far the sky is
shut, the fog that comes with rain and snow and the painted clouds follow the same number (`E.clouds.come`, 0 to 1). Clouds of another kind begin when the old ones have gone. The picture of a world in which something may bring clouds is made
for them from the start, in the editor and in play, with none up there: one number then skips their passes and the look at their map (`some` in `clouds.js`, `idle` in `kept.js`), and no shader is new when they come. Their noise is made
a quarter of a minute into the game, a millisecond and a half in each picture. On a card made of paper, at a phone's size, snow that came in play cost one frame of 1,097 ms with 41 new shaders before this, and none new and 14 ms at the most after it.

Far hills (`look.ranges`) stand in front of clouds, and are lost in the fog that falling rain or snow brings.

A game can ask: `E.cloudAt(x, z)` is how much of the sun is covered there now, 0 to 1, from the same map in plain JavaScript.

## What it costs

Nothing is made and nothing is paid for until a world asks. Then, by the kind of device (`docs/PICTURE.md`):

| | low, and all of WebGL 2 | medium | high | ultra |
|---|---|---|---|---|
| Rays a frame, for each point of the picture | 1 in 16 | 1 in 16 | 1 in 16 | 1 in 9 |
| Steps a ray may take | 26 | 40 | 56 | 72 |
| Looks towards the sun from each | 4 | 6 | 6 | 6 |
| What cuts the edges finely | the first block again, smaller | a second block | a second block | a second block |
| The view of the sky | 96 x 56 | 192 x 108 | 192 x 108 | 192 x 108 |

- **The air.** One small picture, drawn again only when the sun moves, the eye rises or sinks, or the air is changed. After that, one
  texture read for each point of a thing (its distance) and two or three for each point of the dome. Two tables are worked out in the
  page when the air changes: 15 to 26 ms on the slow machine this was written on. About 190 KB of textures, 65 KB on low.
- **When the sun moves** a little, the light of the sky is made again. That takes about 2 ms of the page's time in a village, and it is drawn into
  the picture that was there: were it a new one each time, three.js would build every shader in the world anew, and the village would stand still
  for a third of a second. The same holds under the painted sky.
- **The clouds, in passes.** Two small ones and a copy each frame, and one of the picture's full size to lay them in.
- **The clouds, in texture reads.** At high a ray makes 62 to 76 reads on average under fair and broken clouds, 151 under an overcast,
  48 under towering clouds, 82 under a storm, and 432 at the most that was met. On low it is 28 to 45, and 84 under an overcast. (Counted
  in a plain JavaScript copy of the ray, over whole pictures.) Putting frames together takes 16 for each point that is kept, and laying in
  takes 9 for each point of the picture, or 1 where what stands there is lower than the clouds. Taken together that is 16 to 23 reads
  for each point of the picture at high, and 15 to 18 on low.
- **Their shade.** One read more for each lit point of the land.
- **Measured** on one graphics card, an NVIDIA L40S (a large card for data centres, many times as fast as a laptop's), 1920 x 1080 points, a
  village: the clouds' own passes take 0.07 to 0.13 ms of the card's time at high, 0.07 to 0.12 at medium and 0.08 to 0.17 at ultra, in a
  frame of 0.8 to 1.2 ms. The air cannot be told from the painted sky (1.03 ms the whole frame, against 1.07).
- **Memory.** 0.8 MB for the noise and the map. What is kept from frame to frame, with the picture they are laid into, is about 27 MB at
  1920 x 1080 on high and about 10 MB on a phone drawing 585 x 1266 points.
- **Making the noise.** About a second of work in the page the first time, and a third to half a second for each new seed or kind, in slices of
  7 ms between frames, so nothing stands still meanwhile.

A computer with no graphics card (`minimal`) draws neither: its plain sky takes its colours from the same sums, a closed sky is grey and dims the
sun, and `E.cloudAt` answers as it does elsewhere.

## To see or time the picture without one of them

`E.may` (the engine: `window.__arcadia` in the page) says what of the sky may be drawn. A change is seen at the next frame, and nothing in
the world changes with it: its settings stay, and `E.cloudAt` goes on answering a game as before.

| Switch | Off, the picture is drawn |
|---|---|
| `E.may.air` | under the painted sky, with the world's own fog |
| `E.may.clouds` | without clouds with depth: their passes are not in the picture at all |
| `E.may.cloudShade` | with clouds that throw no shade: the one read for each lit point goes too, as it does where `cloud.shadow` is 0 |

`tests/browser/sky_speed.mjs <tree> <out>` draws one village under each kind of sky, times each, and where the browser lets the card's own
clock be read says what each pass took.

## Where it is

| File | What it holds |
|---|---|
| `engine/render/airmodel.js` | The air as numbers: the two tables, the sunlight, the brightness of the sky. Runs in Node |
| `engine/render/air.js` | What is drawn with them: the view of the sky, the dome, the distance in every material |
| `engine/render/weather.js` | The map of the clouds, the noise they are cut from, how much sun they let through. Runs in Node |
| `engine/render/clouds.js` | The clouds: what a ray through them meets and what light it finds there, and their shade |
| `engine/render/kept.js` | A picture worked out for a sixteenth of its points a frame, put together over several, and laid into the scene by its depth. The clouds use it; anything else as soft can |
| `engine/render/skies.js` | The samples, what a world's settings ask of its sky, and how the land lies where it ends. Runs in Node |
| `studio/sky.js` | The two groups in the inspector |
| `engine/render/sky.js` | The clock, and which of the skies is up; what a closed sky does to the light |

## Checks

`node tests/air.test.mjs` (no screen): light through air, the shader given the same numbers as the page, cover and seed, old templates unchanged.
`tests/browser/sky_test.mjs` (a real page): every tier opens, what is in front hides what is behind, the shade lies where the page says the
sun is covered, nothing boils, each part can be switched off for the picture alone, nothing is left behind, no shader is built again when only
the sun moves, pictures.

## Whose ideas it stands on

- Sébastien Hillaire, *A Scalable and Production Ready Sky and Atmosphere Rendering Technique* (2020): a small picture of the sky, and
  light scattered many times reckoned as one table.
- Eric Bruneton and Fabrice Neyret, *Precomputed Atmospheric Scattering* (2008): how the table of transmittance is laid out.
- Andrew Schneider, *The Real-Time Volumetric Cloudscapes of Horizon Zero Dawn* (2015) and after: clouds cut from a small block of
  Perlin's and Worley's noise by a map of the weather; a part of the picture's rays each frame, the rest carried over.
- Magnus Wrenninge and others (*Oz: The Great and Volumetric*, 2013): several softer copies of the sunlight in place of light
  scattered many times within a cloud.
- William Cornette and Joseph Shanks, Louis Henyey and Jesse Greenstein: how haze and droplets throw light on.
- Jorge Jimenez: the noise that says where along its first stride a ray begins.

The code is our own, written from the equations and the ideas.

## What has not been tried

One graphics card has drawn all of it, an NVIDIA L40S, in Chrome on Linux: every tier, and WebGL 2. No card of the kind most people have, and no
real phone: how long it takes there is reckoned from how many texture reads it makes, and not measured. Nor any other browser.

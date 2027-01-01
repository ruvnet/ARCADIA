# The picture on each kind of device

One page has to draw on a desktop with a graphics card, on a phone, and on a computer with no graphics card at all. This is
how it decides what to draw with, and what was measured. The code is `engine/engine.js` (the choice), `engine/render/pipeline.js`
(the tiers), `engine/render/governor.js` (holding the pace) and `engine/render/materials.js`, `sky.js`, `surfaces.js`, `set.js`
(the plain versions a processor is given).

## What is decided, in order

1. **WebGPU or WebGL 2.** WebGPU where the browser has it, WebGL 2 otherwise. `?gl` in the address forces WebGL 2.
2. **Is a graphics card drawing, or the processor?** The page asks the browser what it is drawing with. A fallback adapter, or a
   name such as SwiftShader, llvmpipe or WARP, means the processor. `?soft=1` and `?soft=0` say so by hand.
3. **Is it a phone?** A coarse pointer, or a short side under 700 px.
4. **Which tier.** A person's choice (World settings, Picture on this device) if there is one. Otherwise:

| Device | Drawn with | Starts at | What the page may change by itself |
|---|---|---|---|
| Desktop with a card, WebGPU | WebGPU | medium | Pixels, down to 70% of a side. Tried at high once, if there is room. A tier down if pixels are not enough. |
| Desktop with a card, no WebGPU | WebGL 2 | low | Pixels. |
| Phone | either | low | Pixels. At rest it draws every other frame. |
| No graphics card | WebGL 2, even where WebGPU exists | minimal | The size of a pixel. A still picture is drawn sharp. |

## The tiers

| Tier | What is drawn |
|---|---|
| minimal | The lit scene, the film (tone and grade). Nothing else. |
| low | The lit scene, a bloom worked out at a quarter of the picture's width and height, the film, a short FXAA (five to nine looks a pixel, where the full one takes up to forty). |
| medium | Adds a pre-pass and ambient occlusion at half size. |
| high | Adds temporal anti-aliasing, light through the mist, depth of field, sharpening. |
| ultra | As high, with occlusion at full size. Only ever chosen by hand. |

## Holding the pace (the governor)

The governor is fed how long each frame took and decides what the next is drawn with. It knows nothing of the renderer, so it
is tested in Node against made-up machines: `node tests/governor.test.mjs`.

With a card:

- Frames running long give up pixels first, 16% of a side at a time, down to 70%.
- What is given up has to buy something. Pixels that change nothing are given back. A tier that changes nothing is given
  back too, and the pace that is left is taken to be the screen's own. A browser held to thirty frames a second is not a slow
  card, and is not treated as one.
- Pixels come back a tenth at a time when frames have room.
- A desktop on WebGPU that started at medium and has run at full size with room to spare for eight seconds is tried at high,
  once. If that runs long it goes back and stays.

On a processor the unit is the size of a pixel, `n`: each drawn pixel covers `n` by `n` of the screen's, shown with hard edges.

- It starts from about 150,000 pixels whatever the window (1280 by 800 starts at `n` = 3).
- Two slow windows in a row, judged by the middle frame of each: one size coarser. A step that does not buy a fifth is taken
  back and not tried again in that world. Much of a frame on a processor is not pixels at all.
- From any two sizes measured it is known how a frame divides, and so what a finer size would cost. It is taken when it would
  still leave a fifth to spare.
- A frame in which something was built is not timed.
- **A still picture sharpens.** While a game is played, the view is turned or something is dragged, the picture is coarse and
  quick. Half a second after the last of that, it is drawn once with every pixel (or the finest size that takes under a
  second) and then only looked after. A press on a panel draws one new sharp picture; it does not go coarse.

## What a processor is given

Each of these was measured before it was kept.

- WebGL 2 in place of WebGPU: about five times faster in software.
- No shadows, no grass, no pre-pass, no bloom.
- Materials lit simply (Lambert), wearing their colour picture alone. The other two pictures of each model are not fetched.
- A plain sky and one hemisphere light in place of the image-based sky. Mist that does not drift.
- A baked place (The alley) is drawn as its colour times the light stored for it, with the three nearest lanterns worked out
  by hand. Only its colour pictures are fetched.
- The world is stepped as often as it takes to keep the game at its own speed, whatever a frame costs.
- The next frame is not begun until the last is done. Asked for regardless, frames pile up unseen and the page falls seconds
  behind the hands on it.

## Measured on a graphics card

One card so far, and a strong one: an NVIDIA L40S (rented through Higgsfield for the purpose; about the strength of the best
desktop cards), Chrome 159, WebGPU, 1920 by 1080, in play. The first figures are the card's own time for a frame, in
milliseconds, from its timestamps. The last column is the page's share, on one of that machine's processor cores.

| World | low | medium | high | ultra | ultra at 3840 by 2160 | the page's own work |
|---|---|---|---|---|---|---|
| The alley | 0.8 | 1.3 | 1.4 | 1.8 | 4.3 | 5 to 7 |
| The toll | 0.9 | 1.3 | 1.5 | 1.5 | not measured | 5 to 10 |
| The overlook | 0.8 | 1.1 | 1.1 | 1.3 | 4.3 | 3 to 4 |
| The yard | 0.4 | 1.0 | 1.1 | 1.4 | not measured | 3 to 5 |
| Kawabe hamlet | 0.5 | 0.9 | 1.0 | 1.0 | 2.5 | 3 to 4 |
| Quayside circuit | 0.3 | 0.7 | 0.8 | 1.0 | not measured | 4 to 5 |

At the size a phone draws (585 by 1266, tier low) the alley takes that card 0.4 ms and the overlook 0.4 ms.

What to make of it: on a strong card the page's own work is the larger part of a frame, not the picture. By the makers' figures
an ordinary gaming laptop's card has about a seventh of this one's strength and a new phone's about a fortieth, which would put
the alley at ultra near 13 ms on such a laptop, and at low near 15 ms on such a phone. Those two are sums, not measurements.

A card left with little to do drops to a tenth of its clock, and every figure is then ten times too long. `bench.mjs` keeps it
busy between frames with sums that nobody reads.

**What it found.** The studio's panels were frosted glass: `backdrop-filter: blur()` over the living picture. To draw that, the
browser reads the picture back and blurs it again for every frame. With the panels up the page ran at 20 to 30 frames a second
on this card, whatever the tier; without the blur, at a steady 60 at ultra. The governor saw long frames and made the picture
coarser, which could not help. The blur is gone from everything that lies over the picture (`--glass-blur` in `tokens.css`), and
`tests/steady.test.mjs` keeps it gone.

## Measured without one

Two cores, no graphics card (Chrome's software renderer, llvmpipe). A frame in play, in milliseconds, window 1280 by 800.
Timing a frame honestly on a software renderer means making it by hand and waiting until the renderer says it is done
(`tests/browser/bench.mjs`): the time between animation frames, and `gl.finish()`, both mislead there.

| World | As it was (WebGPU, low, every pixel) | WebGL 2, low, every pixel | Processor tier, 426 by 266 |
|---|---|---|---|
| The yard | 2222 | 456 | 39 |
| The alley | 7672 | 1230 | 76 |
| The long night | 2482 | 481 | 17 |
| Dockside dash | not measured | not measured | 18 |
| Kawabe settlement | not measured | not measured | 26 |
| Quayside circuit | not measured | not measured | 43 |
| Meadow ring | not measured | not measured | 20 |

**A phone's picture, before and after the meadows came** (28 December; `tests/browser/cpu_bench.mjs`: 390 by 844, tier low, WebGL 2, milliseconds of processor time a picture takes when a
processor does the graphics card's work; the least of many, on a busy machine, good to about ten). It says what costs more than what, not how fast a phone is: a graphics card minds
corners far less than this, and pictures looked up far less.

| World | Alpha 17 | With grass, trees and land, at first | As it is now | of it for pixels, alpha 17 and now |
|---|---|---|---|---|
| The yard | 160 | 173 | 130 | 133, 93 |
| Empty meadow | 140 | 262 | 220 | 133, 147 |
| Kawabe hamlet | 170 | 323 | 280 | 147, 187 |
| Quayside circuit | 190 | 348 | 290 | 200, 200 |
| Dockside dash | 110 | 437 | 280 | 80, 240 |

What was cut for it, on low only unless it says otherwise: the sky is painted last, where nothing stands before it (every tier); its clouds are three looks into a small picture and not twenty sums
of slopes (`engine/render/lowsky.js`); stars and dusk are worked out only while there are any (every tier); the grain of ground and things is looked up, one look in place of four sines
(`materials.js`, `noise.looked`); water, snow and the layers of a slope are left out of the ground's work where there are none (every tier); a shadow's edge takes three looks and not five;
bloom is worked out at half its former width and height; edges are smoothed with five to nine looks a pixel where the long FXAA takes up to forty.

**What a phone holds on its graphics card** (28 December; `tests/browser/glmem.mjs` counts every picture, shape and buffer WebGL 2 is asked for until it is given back: megabytes while the world is
played, one world after another in the same page; the same window and tier as above):

| World | Alpha 17 | Alpha 18 |
|---|---|---|
| The yard | 153 | 127 |
| Empty meadow | 39 | 57 |
| Kawabe hamlet | 64 | 142 |
| Quayside circuit | 167 | 162 |
| Dockside dash | 73 | 166 |
| The alley | 164 | 174 |

The hamlet has eight villagers now who are somebody each, at twelve megabytes apiece, and furnished houses; the dash has a harbour. A model's picture wider than 1024 is made smaller as it is opened
on a phone and where a processor draws (`engine/assets.js`, `opts.most`): seven models came with pictures of 1536 or 2048, twenty-one megabytes each on the card, and with them the dash held 204 and
the circuit 191. While one world takes another's place both are held for a moment: at the most 269 (the alley after the dash). The page's own memory, swept, was 368 MB after these six (alpha 17:
308): it grew by some fifty with every world visited, in both.

**What held on to it** (found for alpha 19.3, with a snapshot of the page's memory read by `tests/browser/heap_read.mjs`): the list by which
things are told apart for drawing (`engine/render/see.js`) kept each thing's number, and with it its mesh and all its corners, for ninety
frames after it had left the scene. So a world that went was still held while the next one arrived, and on a page that had stopped
drawing it was held for good. A thing taken out of the scene gives its number back in the same frame now. Measured on a phone-sized
page, WebGL 2 at Low, opening the hamlet, then Quayside circuit, then the bare slab:

| Array buffers held, MB | as it opens | the hamlet | the circuit | then the bare slab |
|---|---|---|---|---|
| alpha 19.2 | 65 | 171 | 267 | 219 |
| alpha 19.3 | 58 | 129 | 181 | 136 |

What is left on the bare slab over what the page opens with: the pictures of trees seen from afar (22 MB, read once and kept), tables the
shaders look things up in (about 20 MB), the physics' own memory (6 MB, which never shrinks), and many small things. The first of these is
the next to look at.

A sharp still picture of The yard at 1280 by 800 takes about 115 ms. The alley's takes most of a second, so its still picture
is drawn at half size instead (640 by 400, about 115 ms).

Where a frame goes (`tests/browser/soft_parts.mjs`): in The yard two thirds of it is the models, 352,000 triangles in 93
meshes, so simpler models for a processor would be the next thing to try there. In The alley no part stands out: 156,000
triangles in 36 materials, each costing about the same, and going coarser buys little, so the governor holds it at the first
size. With every mesh hidden a frame costs 6 to 8 ms.

## Creative styles

A world picks a style (`settings.look.style`) and how much of it (`settings.look.styleAmount`, 0 to 1). A style is a way of
finishing the picture, under one name; the table is `engine/render/styles.js`, and everything a style does is worked out from it,
so picking one is a single setting and a single step of Undo. A world's own light, weather and grade are left as they are: a
style multiplies or adds to them.

| Style | What it does |
|---|---|
| Plain | Nothing laid over the picture. |
| Film | Deeper contrast, quieter colour, grain, darker corners. |
| Traced | A rotoscope look: ink along every edge, light in flat bands, figures moving on twos. |
| Painted | The colours of each shape run together, edges kept, no lines. |
| Comic | Heavy ink, three flat tones, dots in the shade, bright colour. |
| Ink wash | Almost no colour, on paper, with a thin line. |
| Sketch | Pale shading under dark lines, on paper. |
| Noir | Black and white, hard light, grain. |

The work is one more step at the end of the pipeline (`render/pipeline.js`, step 8, "the tracing"), built only for a world whose
style needs it:

- **The brush.** Each pixel takes the colour of the calmest of the four quarters round it (Kuwahara's filter), the quarters
  weighed and not picked outright, which keeps the picture from going blocky. Sixteen samples a quarter; nine on a phone.
- **The bands.** Light is put into a few flat steps, hue kept, with a soft join between one step and the next.
- **The ink.** A line where the distance behind a pixel breaks, or where the way the surface faces turns. The break is looked for
  in one over the distance, which runs straight across any flat surface however it lies, so a floor seen at a glancing angle is
  not taken for an edge. The line wavers a little, a dozen times a second. Grass is left out of what is measured while there is
  ink, so no blade is outlined, and a line behind a blade is hidden by it.
- **Dots and paper.** A comic's dots in the shade; the tooth and warmth of paper.
- **On twos.** Where a style says so, a figure is drawn afresh twelve times a second and held between (`figure/body.js`); where
  it stands and which way it faces go on moving every frame.

Lines need the picture measured (depth, and which way each surface faces). Medium and above measure it anyway; a phone (Low)
measures it only for a style with ink. A traced picture is not smoothed over time, so High and Ultra give up their steadier
edges, depth of field and light shafts while a style with ink is on. **A processor (Minimal) draws every world plain.**

## Land beyond the edge, and things that hang loose

- `settings.ground.vista` draws the land on past the ground's edge, to be looked at and not walked on: a ring of cells eight
  times the ground's own (`terrain.js`, `vistaMesh`). The ground's last line of heights runs straight between the vista's coarser
  points, in the picture and in the physics alike, so the two meet without a crack. The camera sees as far as the land goes.
- `look.ranges` stands flat ranges on the horizon, each paler than the one before; `look.mistBase`, `look.mistTop` and
  `look.mistWide` lay mist from any height (a sea of cloud below a mountainside); `look.sunHaze` and `look.hazeLight` make the haze
  glow; `look.clouds` is how much of the sky is cloud; `camera.fov` is the field of view in play.
- A character may wear what hangs loose: a cloak (three bones), long hair (two) and a sash's tails (one). `figure/body.js` swings
  them by the wind (`look.wind`, and the engine's `wind` for where it blows to) and by their wearer's going, with a flutter of
  their own; a cloak never swings forward through its wearer.

## Standing on the ground, and seeing whom you play

On Low there is no ambient occlusion, and in the shade, where the sun draws no shadow, people and crates seemed to hover. So on Low
(and Minimal) every person, animal, vehicle, crate and wall has a soft dark patch where it meets what it stands on
(`engine/render/underfoot.js`). It is reckoned from the thing's own size and turn: it shrinks and fades as the thing leaves the ground,
and lies on whatever is under it, a floor as well as a hillside. All of a world's patches are one draw. Switch: `contact`.

The view that follows somebody from behind stays on their side of walls, houses and hills (`engine/play/boom.js`). It looks along three
lines, half a metre apart; only what blocks the middle one and a neighbour brings it nearer, so a post or a trunk does not. It comes in
within a third of a second and goes out again over a second or two. From steeper than 38 degrees it looks over walls and stays where it
is. What can be pushed and who walks past are ignored.

## In the address

| | |
|---|---|
| `?gl` | WebGL 2 even where WebGPU exists |
| `?q=low` | a tier, as if chosen by hand (`minimal`, `low`, `medium`, `high`, `ultra`) |
| `?soft=1`, `?soft=0` | treat this device as having no graphics card, or as having one |
| `?softn=2` | the pixel size a processor starts at |
| `?still` | the loop stopped, for tests and pictures; nothing moves and nothing is governed |

## What has not been tried

One strong card has been measured, in Chrome on Linux. A phone, a laptop's own graphics, a Mac, Safari and Firefox have not, and
whether medium, or high, holds sixty frames a second on any of those is not known. The World menu's
This page says what a device is drawing with, what a frame takes and what the governor changed, in lines that can be copied.

The creative styles have not been seen on a phone.

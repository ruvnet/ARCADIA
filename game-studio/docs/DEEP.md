# Under water

The demo is *One breath*: nine pearls on the bed round a reef, and a chest out in the deep. Everything in it can be put into any world that has water.

## Hands

| | stick | action button | second button |
|---|---|---|---|
| swimming | which way, seen from the camera | hold to dive | hold to come up; each press, while swimming, is one hard stroke |
| beside a jetty, a boat, a rock | | | climbs out |

Where the water is deeper than the shoulders, walking becomes swimming, and turns back into walking at the shore. Along the top it costs nothing. Below, the breath runs down and is shown in seconds. When it is gone it costs some health and carries them up: nobody drowns.

## In a world of your own

1. **Land and water**: a land with Water on. The land **reef** is made for this: a level island, a lagoon, a crest with two gaps in it, and the deep (*Sea deep far out* says how deep). *Clear to* and *Deep colour* are what one sees under water too.
2. Give the player the behaviour **Swims**. *Breath* is how long they can stay under, *Each pearl adds* what a pearl gives.
3. From the shelf's group *Under water*: **Coral** (six sorts, or a whole head of them), **Seaweed** (kelp, eelgrass), **Clam**, **Pearl**, **Sunken chest**; and what lives there: **Shoal of fish**, **Sea turtle**, **Manta ray**, **Jellyfish**. Each keeps to the water about its mark.
4. Goal: *quest*, with `collect 9` for the pearls.

Claude does this when asked: "a reef to dive on, with pearls".

## How it is made

- `engine/deep/swim.js`: the swimmer, as numbers. `engine/play/swim.js`: what the game makes of it. Their pose is in `engine/surf/stance.js` (swims).
- `engine/deep/below.js`: what an eye under water sees, laid over every material where the haze is: a net of light on the bed, red going first, shafts, and the surface from beneath, a window onto the sky with a mirror round it. A world in which nobody swims has none of it in its shaders.
- `engine/deep/life.js`: shoals, turtle, rays, jellyfish; a whole shoal is one draw. `engine/deep/kit.js`: corals, weed, clam, chest.
- `node tests/swim.test.mjs` swims the demo to its end with no screen; `tests/browser/swim_test.mjs` looks at it on a page.

## Limits

Waves do not move a diver. Nobody can be met, fought or ridden under water. On WebGL and the light tier the shafts are fewer and nothing of the land above is seen bent through the surface.

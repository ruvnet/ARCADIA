# ADR-037: The Kawabe page's pictures, in Arcadia's engine

Date: 30 December 2026. State: built (alpha 22). Read from the page's version `1798673439-8817`, which was not written to.

## What was wanted

"Improve graphics based on Kawabe improvements in artifacts."

## What was taken, and how

| On the page | Here | How |
|---|---|---|
| Hair from strand cards, fibre light, a second face, hat, sandals (its ADR 0047, 0048) | `engine/figure/kawabe/{kit,hair}.js`, `assets/lifelike/cast/`, `engine/render/hair.js` | the kit unchanged; its light written again for three.js materials |
| The night sky: three depths of stars, the river, falling stars (0059) | `engine/render/sky.js` | written again; a phone has two depths |
| Living light in water (0059) | `engine/render/alive.js`, in all three waters; `settings.look.living` | written again |
| Snow: colour, wind ridges, crystals, a thawed ring round a fire (0041) | `engine/render/snow.js`, in both grounds, grass, houses and things | written again, by rule. Matsynth's own shader files are not carried; the hue of clean and wet snow is the one the page worked out with them |
| Rocks split along flat faces (0041) | `engine/mesh.js` `stone` | the page's own function |
| Plants by place and height (0053) | `engine/wildplants.js`: ten kinds on the Plants shelf | written again as patches that follow the ground |

## What was found on the way

- A branch in a material's light lost what both sides have in common (the shadow is worked out where it is first met). Hair and skin are both worked out and one is kept.
- The kit's trousers, hat and soles list their corners in no order; this engine lights by that order. They are turned to face out.
- Hair's paint lies on one sheet with the jacket's: read too coarsely, the two ran together at the crown.

## Not taken

- Single strands on a computer (0052): a quarter of a million points for one head.
- The great peaks' stone, the free-falling waterfall, fires that rain wears down, the endless country: each is a piece of work of its own.
- The clock that asks a Mac's chip (0045, 0046).

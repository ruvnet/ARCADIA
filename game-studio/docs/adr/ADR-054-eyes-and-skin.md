# ADR-054: Living eyes and skin

**Status:** accepted, alpha 33 (1 January 2027)

## What was asked

"https://github.com/directed-games/charbaby"

## What there is

charbaby builds a rigged head from reference photographs with Python, Blender, PyTorch and a CUDA card. None of that runs in a page, and Arcadia makes nobody real. What it has for the page are materials: layered skin, an eye with depth, teeth, lashes (MIT).
They want a head of many parts and a dozen pictures. Arcadia's people are one surface with one picture, drawn by the dozen.

## Decisions

1. **The ideas are taken, the code is written anew** (`engine/render/eyes.js`), and the licence lies in `vendor/charbaby/LICENSE.txt`.
2. **An eye has depth**: the view is bent at the dome and followed to the iris behind it; the pupil widens in the dark; light entering on one side falls on the other; the lid throws its shade; corners give way to flesh.
3. **Light comes through ears**, which do not stand in their own shadow for it. **Skin has pores**, worked out and not stored, and only from near.
4. **Eyes hold, glance and blink.** They come back to whoever looks at them from before and near. The upper lid is drawn round the ball in the shader of points: the body needs no shapes for it.
5. **No part for it on the lightest setting**, where nobody is near enough and nothing is to spare.

## Measured

With a face filling the whole picture, drawn in software, a picture takes about 15 % longer. At the distance of a game it is not to be told from before.

## Not yet

Lips that speak, brows that move, tears, lashes of their own. charbaby's own results cannot be brought in: they are heads without a body.

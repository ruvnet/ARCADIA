# ADR-055: The sea that wind raises

**Status:** accepted, alpha 34 (2 January 2027)

## What was asked

"https://github.com/NVIDIA-RTX/WaveWorks"

## What there is

WaveWorks 2.2 is NVIDIA's ocean for games: a library in C++ with HLSL shaders for Direct3D 12 and Vulkan, and a sample that draws with it, both MIT. It works out wind waves by a Fourier transform in four squares one inside the other, keeps foam as an energy that spreads and dies away, moves waves that things make on a square of their own, and reads heights back for what floats. None of it runs in a page: it wants double precision in shaders, compute on a desktop card, 128 to 512 points a side.
Arcadia had a table of ten trochoidal waves, foam only where a crest was folding just then, and wakes that were a strip of white drawn behind a boat.

## Decisions

1. **The methods are taken and written again**; the licence lies in `vendor/waveworks/LICENSE.txt`, goes with every game, and the credits of a game with a sea name it. Their textures and their sample's sky are not used.
2. **The processor works the sea out, not the card.** 64 points a side, twenty times a second, under a millisecond. Then what floats and what is drawn are the same numbers with no reading back, the same on WebGPU, WebGL 2 and with no screen at all. The card draws the sheets finer, makes their slopes and smaller copies, and keeps the foam.
3. **Two large squares turned against each other** instead of one, as so small a square would be seen to repeat.
4. **Height and length stay what one sets**, as before: the spectrum is made so high and so long. Wind and fetch follow from them. Seas of worlds that exist are not changed: `water.sea` is `plain` until somebody says otherwise.
5. **Foam lies on one sheet about the camera** and not in each square: no pattern of it repeats, and boats churn the same sheet.
6. **A hull presses, where theirs lifts.** So the wake comes out of the water's own laws. Waves end at land. The square lies on the world like a stamp that repeats, so it can follow without being copied.
7. **Boats do not feel wakes.** Their handling was tuned without, and races should not change.
8. **Surf beaches keep the plain sea**: the breaking wave is a shape of its own there, joined to that sea.

## Checked

`tests/ocean.test.mjs`. NVIDIA's own library was built here with its processor version, and Arcadia's transform gives the same heights from the same wind and the same dice: within half a millimetre where the waves are 1.8 m (`tests/ocean_ref.json` holds 192 of its numbers). Behind a hull at 4 m/s the waves are 10.6 m long where the book says 10.2, and the wake opens 20 degrees to either side where Kelvin has 19.5. The test players finish the five worlds that were given this sea in the same times as before, to within two seconds.

## Not yet

Waves that bend round a head or grow steeper towards a beach; a boat that feels another's wake; more than 64 points a side for those who have a card to spare. How it runs on a real phone and a real card has not been measured.

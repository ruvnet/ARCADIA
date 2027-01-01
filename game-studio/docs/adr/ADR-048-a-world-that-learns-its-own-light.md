# ADR-048: A world that learns its own light

**Status:** accepted, alpha 30 (31 December 2026)

## What was asked

"Push further beyond sota."

## What there is

Light that bounces runs in browsers by now: radiance cascades for three.js, probe volumes, resampled path tracing. What was found of it asks for WebGPU and a strong card. Light kept in a small network (Coomans and others, 2026) is cheap to draw, but is made beforehand, on a workstation, for a scene that does not change.

## Decisions

1. **Taught where the world is made.** The studio has the world, a processor and half a minute. Nobody has to send anything anywhere.
2. **All hours in one.** Where the sun stands is a question to the network, not another set of data.
3. **The lamps too.** They cost the most on a phone, and had no shadows at all. Learnt, they are free however many there are.
4. **Asked while a surface is drawn.** No second pass, no WebGPU, no more than one small picture: the phone gets the same as the computer.
5. **A map and a small network.** Measured on the hamlet (211,000 triangles, 131 lamps) with places it had not seen, from the same lesson: 32 sines wide without a map explained 90 % of the differences in the sky's light, 34 % in what is thrown back and 73 % in the lamps; 16 wide with a map of 32 by 32, 95 %, 41 % and 85 %, in half the time to learn and for less than half the work to ask. With a map of 48 by 48 and a longer lesson: 93 %, 69 % and 84 %, and the edges of each pool of light are clean.
6. **It says how well it knows.** The section in the studio shows those figures for the world at hand.
7. **Off unless taught.** Nobody's own world changes by itself. The demos come with theirs.

## What it costs

On this machine's processor, drawing with WebGL 2 at the phone's setting: about a fifth to a quarter more time a picture. On a graphics card it has not been measured.

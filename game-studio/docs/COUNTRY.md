# A country round a world

**Land and water → A country round it.** Pick a season, and the place you have built stands in a country: soft air with depth in it, mountains on the horizon, woods in layers, bushes and ferns where the woods begin, flowers in the grass, nights lit by the moon.

- **Spring, Summer, Autumn, Winter**: what grows, and in which colours the air is kept.
- **Only the air**: the light, the haze and the mountains, and nothing planted.
- **Take the woods away**: everything it planted goes; the light stays.
- One step of Undo takes all of it back. Picking another season replaces the one before.
- It keeps off what is built and off the water. How much of the middle stays free goes by how far your things reach.

What it leaves behind are ordinary settings and a few things called "Country: ...": change them, move them, or delete them one by one.

## Ways

Asked for in the chat ("a path from the gate to the well") or by a program, a way is worn through the grass: earth with small stones in the middle, trodden grass beside it. Woods keep off it. By hand the same is done with the grass brush: **Tread**, and **Sow → Bare earth**.

## Nights one can see in

`look.nights`, from 0 (as dark as it was) to 2. The moon is brighter and bluer, what is dim loses its colour as it does for the eye, and lamps light more of what stands round them.

## Many lamps

Every window and lantern that glows is found by itself and lights what is near it (`engine/render/glows.js`); nothing has to be set for it.

A few lamps near the eye are full lights with glints and are as dear as they ever were. All others within 90 metres now light the ground too, up to 6 on a phone and 16 on a strong computer, as one cheap light without glints (`engine/render/pools.js`).

## For a program and for the chat

The chat's `build` tool takes `do: "country"`; the MCP server has `arcadia_country`. Both use `lay()` in `engine/surround.js`. Test: `tests/surround.test.mjs`. Why it is so: `docs/adr/ADR-046-a-country-round-a-world.md`.

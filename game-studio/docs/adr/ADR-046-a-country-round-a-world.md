# ADR-046: A country round a world

**Status:** accepted, alpha 28 (31 December 2026)

## What was asked

"The graphics are lot better in https://github.com/ruvnet/kawabe". Both were drawn from the same height on their finest setting and laid side by side.

## What the difference was

Hardly the renderer. Kawabe stands its hamlet in a country: hills, woods in layers, mountains, haze that turns blue with distance, worn paths, a night with a moon in it. Arcadia could draw nearly all of that, but its worlds did not ask for it: a flat meadow, an empty horizon, a dark sky, black nights.

## Decisions

1. **One step for all of it.** Thirty settings and five things nobody would find one by one become one button, with a season as its only question.
2. **Only what a world already has.** It writes ordinary settings and things. Nothing new has to be saved, published or understood by an older reader.
3. **The demo worlds use it too**, through the same function, so that it is seen before it is looked for. The surf places and the big circuits are left as they were tuned.
4. **What was missing in the renderer was added:** earth and stones where grass is worn away; nights one can see in; light from many lamps at the price of one.
5. **Lamps as sums, not as lights.** A point light makes every surface dearer, so a phone had two. The rest are added up as light without glints, a few sums each and no texture (mobile browsers allow sixteen of those at most, and some of our ground uses all).
6. **`look.nights` is 0 for worlds that do not ask.** Nobody's own world changes by itself.

## What it does not do

It does not raise hills: the lie of the land is what people build on, and changing it under them would break things. Kawabe's own code is not used here; its records in `docs/adr` were read.

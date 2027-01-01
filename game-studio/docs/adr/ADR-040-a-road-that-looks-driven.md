# ADR-040: A road that looks driven

**Status:** accepted, alpha 24 (31 December 2026)

## What was asked

A picture of a car on a wooded mountain road: a chase view, glossy black paint, trees close on both sides, broken sunlight on the asphalt, haze over cliffs, everything beside the car drawn out by its speed, a rev counter and a round map. "Make our driving graphics this good." The post it came from calls it a video, so it was taken as the mark for the look and not as proof of what runs live. Its cars look like makes there are; none of their shapes, badges or lettering is used here.

## What our own picture lacked

Set side by side with Kestrel Ridge: nothing stood near the road, so speed could not be seen; the sky ended in a hard edge against far hills; paint reflected an even sky, so it looked like plastic; shadows were drawn only eleven metres round the car; and the display was a bar of numbers.

## Decisions

1. **A road through the country is a circuit with a verge.** `race:course` takes `verge` (its rails stand that far from the edge, with neither kerbs nor gravel) and `marks` (`circuit`, `double`, `dashed`). `race:rails` takes `look: road`: one beam with two waves on round posts, with reflectors. Racing, rivals, laps and ghosts need nothing new.
2. **The haze can stand high.** `look.hazeHigh` says how slowly the haze at the sky's foot thins upwards, so mountains fade into the sky and not against it.
3. **Mountains with ridges.** The ground's shape has `crag x z r h`, cut by folded noise and drawn aside by more of it.
4. **Paint shows the trees.** With `look.canopy`, a car's material works out where its reflection meets the crowns overhead, a plane 6.5 m up with gaps of noise in it, and takes that share of the sky's light. The crowns stay where they are, so light runs over the car as it drives. It costs three noise lookups a pixel of a car and no second picture of the world.
5. **The dark under a car** is one soft square, so that a car in the shade still stands on the road.
6. **Shadows as far as the road needs.** `look.shadowFar`, in metres.
7. **Two round glasses.** Revs with gear, speed and pedals in one; a map that turns with the car in the other, with lines of equal height and the next 150 m of road lit. They stand clear of a phone's stick and pedals in all three shapes of screen.
8. **The camera looks over the rail.** Its line of sight back from a car starts 0.95 m higher, so a steel rail no longer pulls it up to the bumper.

## What it costs

On the phone's setting the pass is about 165,000 triangles a frame, against about 416,000 on Saltmarsh. That is a count, not a frame rate: no phone or graphics card has been tried here.

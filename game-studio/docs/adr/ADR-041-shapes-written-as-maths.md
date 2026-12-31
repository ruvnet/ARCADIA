# ADR-041: Shapes written as maths

**Status:** accepted, alpha 25 (31 December 2026)

## What was asked

An article on signed distance fields, with the words "implement everything": primitives, joins, cuts and blends, endless repetition, soft shadows and occlusion from the same function, materials, splats made from a field, a stored form that costs less to draw, and scenes that a coding model can write.

## Decisions

1. **A page of text, not code.** A world that comes from somebody else must not run code. A small language of shapes is read, checked line by line, and turned into maths twice: for a processor (`engine/field/eval.js`) and for a graphics card (`engine/field/shade.js`). It works in both renderers, and Claude can write it.
2. **The two must agree.** Physics stands on one and the picture shows the other. `tests/browser/field_test.mjs` compares them at 1024 places on every page of the cheat sheet. The dice for `vary` are whole numbers small enough for a card to keep exactly; the usual sine trick differed between the two.
3. **A thing among things.** A page is an entity with a place, a turn and a body. The ray writes a depth and uses the engine's own light, shadows and haze, so meshes and maths share one picture.
4. **Phones get triangles.** The article says itself that a phone is where this is weak. On Low the outline is a mesh, and everything within it is still worked out by the maths.
5. **Never overstate.** Noise, twist, taper and uneven stretch all make the distance less exact, so each scales its own distance down. The Node suite goes from random places by nine tenths of the distance given and must not end up inside.

## What is not done

There is no light bounced from one surface of the maths to another beyond the engine's own. Characters are not made this way. Streaming a planet from orbit to a pebble is not attempted. Nothing here has run on a real phone or graphics card yet.

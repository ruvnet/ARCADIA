# Ground that gives way, cloth laid over things, and a camera that is not perfect

Three things that make a picture look lived in. All three are settings or things of the world, so chat, tools and undo know them.

## Ground that gives way

**Sky and ground → Gives way like.** Snow, sand, clay or mud. Whoever walks leaves footprints, wheels leave ruts, what falls or is pushed leaves its shape.

| | How deep by itself | What it does |
|---|---|---|
| Snow | 16 cm | Packs down; steep walls stay. Falling snow fills the marks again. |
| Sand | 6 cm | Rises as a rim beside the mark and slides back to its slope. Level again after some minutes. |
| Clay | 4.5 cm | Keeps every mark. |
| Mud | 8 cm | A soft rim that sinks back in about a minute. |

- **How deep (0: as usual)** is in centimetres, up to 40.
- It lies on open ground: not inside houses, not on roads and floors laid on the ground.
- The marks go with whoever is looked at: a fine square of 10 metres on a phone to 15 on a strong computer, where a coarser one of 35 metres lies round it. What is left behind is forgotten.
- It is for the eye. It lies on top of the firm ground, and people walk on that, so they are in it up to the ankle; nobody is slowed down by it, and nothing falls into a hole.
- What gives way in one game is not saved with the world.

## Cloth laid over things

**Add → Shapes → Cloth laid over.** Put it where something stands. It is dropped from above, comes to rest over whatever is there, and keeps the folds. When what is under it is moved or changed, it is laid again a moment later.

- **Size**, **stiff** (low for silk, high for canvas), colour, or any surface of the library.
- It is worked out once and then stands still: it costs no more than any other shape. For cloth that moves while one plays there is `shape:cloth` with the Jolt physics.
- It looks at the outer shape of a thing (the one physics uses). A chair with a very open back is covered as if it were a little fuller.

## A camera that is not perfect

**Look → Old glass, Red glow of film, Held in the hand.**

- **Old glass**: corners go soft and lose light, edges far from the middle show a little colour.
- **Red glow of film**: a warm ring round what is very bright, as film shows it.
- **Held in the hand**: the camera is never quite still. It stands still for whoever has asked their device for less movement.

From 0.2 to 0.4 is plenty. All three cost nothing at 0.

## A world that uses all three

**The light in the window**: a house on a winter's night, five logs in the snow, a blanket on the bench.

## Where it is

`engine/land/soft.js` (the marks, as numbers), `engine/render/softly.js` (drawing them), `engine/drape.js` (cloth), `engine/render/pipeline.js` (glass and film). Tests: `tests/soft.test.mjs`, `tests/drape.test.mjs`, `tests/browser/soft_ground_test.mjs`. Why: `docs/adr/ADR-045-ground-that-gives-way.md`.

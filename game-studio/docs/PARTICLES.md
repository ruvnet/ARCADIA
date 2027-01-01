# Smoke, rain, water and what lives in it

Everything here is an ordinary part of a world: it is on the shelves (**Effects**, **Animals**), in the inspector (**Gives off**, **Flows**, **Weather**), and in the world's document, so it can be undone, asked for in the chat, and changed over MCP. Why it is built as it is: `docs/adr/ADR-007-particles-fluids-creatures.md`.

## What a thing gives off

Any thing can carry the behaviour **Gives off** (`c.emit`):

```json
{ "recipe": "smoke", "amount": 1, "size": 1, "when": "always", "from": "top", "up": 0, "tint": [1, 1, 1] }
```

`when` is *always*, *at dusk*, *while moving*, *once set going* (by a Trigger, a Pickup, a word), or a moment: *when struck*, *when it lands*, *when taken*, *when broken*. It goes where the thing goes, turns with it, and stops when the thing is gone.

Recipes that ship: smoke, campfire, candle, moths, steam, breath, fireflies, petals, leaves, pollen, waterfall, cascade, pour, overflow, fountain, splash, strike (a wave on rock), sparks, splinters, chips, dust, tyres, ripples, bubbles, crumbs, confetti. Those that go on by themselves stand under **Effects** as things of their own (a camp fire comes with its stones, its logs and its light).

Some of it happens by itself. A thing that is struck gives off sparks, splinters or chips by what it is made of. Feet raise dust, more of it on sand and snow; a sliding wheel raises more. People's breath shows where there is snow. Something that falls into water throws a crown of drops and sends out rings. Winning throws confetti.

## A recipe of your own

**Effects → New recipe**, or start from one that ships. The bench shows it as it will be: over a floor, before a wall, by day or at night, in as much wind as you like. A recipe has up to six layers; each says where its specks come from, how many, how they move, what happens where they land, and what they look like. In the document it is `particles.<id>`:

```json
{ "name": "Blue smoke", "layers": [ { "name": "Smoke", "look": "puff", "rate": 16, "life": [4, 6], "speed": [0.6, 1], "gravity": -0.03, "drag": 0.6, "wind": 0.9, "swirl": 0.3,
  "big": [0.2, 0.3], "grow": [1, 4, 7], "color0": [0.3, 0.4, 0.7], "color1": [0.5, 0.6, 0.8], "color2": [0.7, 0.75, 0.85], "cover": 0.35, "fade": [0.05, 0.7], "soft": 0.4 } ] }
```

What is left out takes its usual value. `look` is a painted card (puff, wisp, flame, taper, dot, spark, drop, flake, ring, crown, spray, bubble) or a small solid thing (petal, leaf, maple, splinter, chip, moth, scrap). All fields, with their limits, are in `FIELDS` of `engine/parts/recipe.js`; the inspector, the chat and the checks read them from there.

## Weather

`settings.look.weather`: clear, rain, snow, petals, leaves, fireflies, ash; `settings.look.weatherAmount`, 0 to 1. It falls round whoever looks. Rain ends at roofs and draws rings on water; snow settles on what it meets, whitens whatever takes `look.snow` little by little (most of the way in about a minute), and thaws when it stops.

Where the weather changes while a world is played (`c.alter`), the new one begins little by little and what fell before comes down and is not replaced, over the three seconds in which the sky closes or opens. More or less of the same is only
that: it is not begun again. In the engine: `E.parts.air(layers, { over, much, room })`, `E.parts.airs(much)`, and `E.parts.expect(layers)`, which makes what will draw them while the world loads.

## Water

- **Pond** (`water:pond`): size, shape (round, bean, wild, square), depth, rim, clarity, colour, lilies. On level ground it is a real hole; on a slope it is a picture of one, and lies best on a level spot.
- **Waterfall** (`water:fall`): a heap of rock with a lip; the water is as high as the rock is and as wide.
- **Basin of water** (`water:basin`): it fills from a spout, slops when something is pushed through it, and runs over.
- **Flows** (`c.fluid`: *mist*, *ink*, *tall grass*), as the things Ground mist, Ink in water and Tall grass. Ink (or paint: it has a colour) set down in a pond keeps to the pond, and the fish draw it out.

## Animals

One thing is a whole company, and lives where it is put: **Koi**, **Small fry**, **Ducks**, **Frogs**, **Heron**, **Dragonflies**, **Butterflies**. Koi, fry and ducks need water: a pond, or the water of the land. Koi come to whoever stands still beside them, gather for food (stand quietly at the rim while playing, and crumbs are thrown), and shoot away from a splash. `variety` picks one of thirteen kinds of koi, or leaves them mixed.

## Switches

`particles`, `softparticles`, `spray`, `fallmist`, `petals`, `weather`, `flow`, `particlewater`, `creatures`: in the list of techniques, and in the address as `?off=weather,creatures`. Off means no pass and no work.

## For whoever builds on it

```js
E.parts.add(recipe | id, { at, q, k, amount, tint })   // goes on until e.stop()
E.parts.burst('sparks', [x, y, z], { k: 0.8 })          // once
E.ripple(x, z, strength)                                // the water was touched there: 1 is a stone the size of a fist
E.weather                                               // { kind, amount, white, wet }: what falls, how much, and how white and how wet it has made the world (0 to 1)
scene.life.scare(x, z, strength); scene.life.feed(x, z, n)
```

A new animal is a body and a pose (`engine/creatures/bodies.js`), a handful of rules (`others.js`), and a line in `kinds.js`. A new recipe that ships is a line in `engine/parts/recipes.js`; `tests/parts.test.mjs` holds it to its limits. `viewer/parts_look.mjs` draws every recipe at three moments over a floor and before a wall.

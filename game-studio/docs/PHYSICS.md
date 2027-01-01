# Physics: what moves a world

A world is moved by one of two engines. **Rapier** is the usual one and the quicker with many loose things. **Jolt** is for worlds with people
who go limp, and cloth and balls that give way. The choice is a setting of the world: World, Physics, or
`settings.physics.engine: "jolt"`. Nothing else has to change: both take the same things, and every game made for one plays on the other.
Jolt is fetched (0.9 MB) when a world that wants it is played, and a game built from the studio carries it only then.

## What only Jolt does

### Goes limp (`c.ragdoll`, on a figure that walks)
Knocked off their feet they fall as a body falls, lie as they fell, and get up again if they are able.

| Setting | Usual | |
|---|---|---|
| `drop` | 3 m | A fall from higher than this does it. 0: never. |
| `blow` | 4.5 m/s | Thrown or struck faster than this does it. A heavy thing does it at less. |
| `wait` | 0.7 s | How long they lie at least. |
| `dive` | off | The player throws themselves headlong with the action button, and slides on whatever is smooth (material: ice). |
| `then`, `thing` | nothing | Each fall can set something off by name: a Counter with a label counts them on the screen. |

In a fight the hardest blows lay somebody down, and whoever is defeated stays down. On Rapier the same setting plays the fall there always was.

### Cloth (`shape:cloth`)
Hang it from a fixed beam or pole at its upper edge: a thing's place is the middle of its lower edge, so a curtain 1.2 m tall under a beam at
2.4 m stands at y = 1.2. `size` wide and tall, `pin` (top, top corners, side, top and bottom, nothing), `slits` cuts it into strips that hang from
one band, `gather` is how much more cloth there is than the edge is long (1.6: a curtain in folds), `cloth` (silk, cotton, canvas), `color`,
`trim`, `pattern` (plain, stripes, border, disc, checks, waves). It blows with the world's wind (`look.wind`) and parts for whoever walks through.
Under its Soft behaviour: `wind`, how much the wind has of it.

### Soft ball (`shape:softball`)
`radius`, `mass`, `color`, `trim`; under Soft, `firm`: 0 sits down like a half-blown ball, 1 hardly gives.

### Cars
Until alpha 22 a car had an engine and gears only here. It has them on either engine now, and is the same car on both: `docs/DRIVING.md`.

## A timer that goes round
`c.timer.round` (any engine): after its last time it begins again at 1, and a loose thing it brings that is there already is put back where it
began. Eight hidden casks and one timer (`every: 3, times: 8, round: true, does: brings, thing: "Cask {n}"`) are a street of casks without end.

## A great ball that rolls on
A ball is held back in its rolling, or it would roll for ever; a drum as tall as a man should not be. A model of the world's own has the setting
`spin` for that (any engine): how much of its spin a second takes away. -1, the usual, leaves it to its form (2.2 for a ball); 0.05 rolls down a street.

## Techniques
`jolt` shows whether this world is on it (it is no switch). `ragdolls` and `softbodies` are switches: off, people go down the way they always did,
and a cloth hangs still and a ball is firm, at once.

## Tumbledown
`games/tumble/`: a village street that is one long stair, and everything that was carried up it is coming down again. Climb past casks, the mill's
arms, logs and carts to the bell. Ringing it lays planks over the stairs and lets three great drums go behind you: get down before they do, on your
feet or on your belly. Seven paper lanterns stand a step out of the way. It is made of the kit and its behaviours only.

## For whoever works on it
`docs/adr/ADR-008-physics.md` has the interface, the reasons and the numbers. `node tests/physics.test.mjs`, `ragdoll`, `soft` and `vehicle` hold the
bounds; `ENGINE=jolt node tests/templates.test.mjs` plays every template on Jolt; `node tools/physics_bench.mjs` times both.

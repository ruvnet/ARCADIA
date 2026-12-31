# Driving

Any thing with the **Drives** behaviour is a car: the car from the shelf, the racing car, the camper van, the tractor, or a model of your own.
It is the same car on either physics (`engine/play/car.js`).

## How a car goes

| Part | What it does |
|---|---|
| Tyres | Each wheel's rubber is bent by however much wheel and road disagree. It holds most at a little slip and less beyond: that is a slide. Along and across share the one grip, so braking in a bend costs bend. |
| Weight | It goes forward under the brakes, back under the throttle, outward in a bend, and what each tyre can do goes with it. |
| Springs | Dampers softer on the way in than on the way out, a bar across each axle, a stop at the end. A wheel feels a little ahead, so a kerb is climbed and not struck. |
| Engine | Turns between idle and a red line, pulls hardest in the middle, holds back with the foot off. Two to five gears by how fast the car is; they change by themselves. |
| Air | Holds it back by the square of its speed. Close behind another car there is up to 42% less of it: that is how one passes. |
| Ground | Asphalt 1, concrete 0.96, cobbles and stone 0.84, planks 0.76, dirt 0.74, gravel 0.70, metal 0.66, grass 0.66, sand 0.60, mud 0.50, snow 0.42, ice 0.17. Rain takes up to a quarter of a hard road's grip; snow that lies takes more. |

What a wheel stands on is read from the world: a road (`road:way`) by what it is made of, a slab, a thing by its material or its name, else the ground.

## Settings (`c.drive`)

| Setting | Usual | |
|---|---|---|
| `power` | 9 m/s2 | How hard it pulls away. |
| `top` | 28 m/s | Its top speed on the level. |
| `grip` | 1 | 1 is a road car on a dry road. |
| `turn` | 1 | How far the front wheels go round. |
| `drives` | all | Which wheels the engine turns: `all` holds best, `rear` slides, `front` runs wide. |
| `help` | 0.8 | How much is done for whoever drives: brakes that do not lock, wheels that do not spin, a slide that is caught. 0: nothing. |

## The hands

- **Phone:** the stick is a wheel (it only steers, finely near the middle), Gas and Brake are under the other thumb. A thumb can roll from one to the other; over both, in a bend, it pulls the hand brake and the tail comes round.
  Settings, Controls, *A car, by touch*: `stick` puts all of it on the stick, as it was (`settings.controls.driving`).
- **Keyboard:** W A S D or the arrows; Space brakes, and with W held in a bend it is the hand brake; Shift goes back on the road.
- **Controller:** the left stick steers, the triggers are gas and brake; A is the brake button.
- A car on its side or stuck shows a **Back on the road** button.

## Races

Lay one closed road, stand gates on it, set the goal to a race. Rivals (`c.bot: { mode: 'race', pace: 0.92 }`) work out the line on which that road bends least, how fast each place
of it can be taken, brake in time, go round whoever is in the way, and slow down for rain and snow because their tyres do. `pace` is how near the limit they drive (1 is at it).
Without a road under the gates they steer from gate to gate, as they always did. The screen shows the gear with the engine's revs, the time of this lap (`Time`) and the best lap; `{gear}`, `{revs}`, `{lap time}` and `{best lap}` may stand in words of your own.

A race on a circuit, with a garage, events, tyres that warm and wear, a wing and gears by hand: `RACING.md`.

## Numbers

Measured by `node tests/vehicle.test.mjs` (the shelf's car, dry road): 0 to 20 m/s in 4.3 s, 1.34 g under the brakes (1.23 with no help), 1.04 g in a bend leaning 3 degrees; on gravel 0.96 g, grass 0.90, snow 0.59,
ice 0.23 under the brakes. 38% of the weight on the front wheels as it pulls away, 71% as it brakes. One car costs about 20 millionths of a second a step on this machine. Quayside circuit: three laps in about 79 s dry, 89 in heavy rain.
It is a model for games and not of one real car: nobody has compared it with one.

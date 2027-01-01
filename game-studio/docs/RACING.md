# Racing on a circuit

Three templates show it: **Fernholt Pass** (a road through a mountain wood, a mile round), **Kestrel Ridge** (hills, two kilometres) and **Saltmarsh** (flat, between lagoons). All are made by `games/kestrel/build.js` from a line of places, a list of events and what stands round them.

## Making a circuit

1. Add a **Circuit** (`race:course`). Its line is a list of places, `[across, along, high]`, in the order they are driven, from four to forty-eight. It closes by itself.
2. Give the ground the same line, so that the land lies under the road: `ground.shape` = `track 12 34 4 : 0 -150 14, 0 -40 14, ...` (width; over how many metres it meets the land about it; how far it leans, in degrees).
3. Add **Gravel traps** and **Barriers** with the same line, and a **Start gantry** where the line is.
4. Put cars on it. A car with nobody in it is one of the garage; a car with a Bot in race mode is a rival.
5. Set the goal to `race`, and write what there is to drive for.

## A road through the country

Give the course `verge` (metres from the edge to the rail; no kerbs, no gravel) and `marks` (`double`, two yellow lines, or `dashed`), and the barriers `look: road`. The ground's `track` takes the verge as a fourth number: `track 9.6 15 3 1.5 : ...`. Leave the gravel out, and plant trees from about four metres behind the rails. Then the look:

| Setting | What it does |
| --- | --- |
| `look.canopy` | trees and the gaps between them run over polished paint |
| `look.hazeHigh` | the haze at the sky's foot stands higher, so far mountains fade into it |
| `look.shadowFar` | shadows are drawn this many metres round the car |
| `look.motion` | what goes past is drawn out by its speed |

## Events: `settings.race.events`, one a line

```
race "Morning cup" laps 2 cars 6 level 0.15 hour 8.5 in street by "Six small cars, two laps."
trial "Against the clock" laps 4 in race gold 56.5 silver 60 bronze 67 needs 3
test "Pull away and stop" from 60 to 300 stop in pipkin gold 13.9 silver 14.8 bronze 17
test "The hairpin" from 1080 to 1420 rolling 40 in nightjar gold 12.5 silver 13.6 bronze 16
drift "The long way round" from 1500 to 1790 rolling 26 gold 1400 silver 800 bronze 300
cup "Kestrel cup" of "Morning cup", "In the rain", "Ridge three hundred" needs 5
```

| Word | What it says |
| --- | --- |
| `laps`, `cars`, `level` | how long, how many with you, how good they are (0 to 1) |
| `from`, `to`, `rolling`, `stop` | a piece of the road in metres round it; begun at so many metres a second; to be stopped at its end |
| `in` | `street`, `sport`, `race`, `prototype`, or names of cars |
| `hour`, `weather`, `amount` | its own time of day; `clear`, `rain` or `snow`; how much |
| `gold`, `silver`, `bronze` | seconds, points, or (in a race) places |
| `needs` | medals won before it opens |
| `wear` | tyres wear so many times faster |
| `on`, `backwards`, `by` | which circuit, the other way round, a sentence about it |

## Cars

| Car | Class | To 100 km/h | Top | Holds |
| --- | --- | --- | --- | --- |
| Pipkin | Street | 7.3 s | 192 km/h | 1.08 g |
| Larkspur | Street | 5.3 s | 211 km/h | 1.13 g |
| Thornback | Sport | 3.8 s | 274 km/h | 1.19 g |
| Quill (electric) | Sport | 2.2 s | 251 km/h | 1.20 g |
| Nightjar GT | Race | 3.3 s | 277 km/h | 1.52 g |
| Halcyon | Prototype | 3.1 s | 308 km/h | 1.75 g |

Measured on a level road by `tests/race.test.mjs`, which fails if a car no longer does what is said of it.

**Drives** has what a circuit adds: `tyres` (road, sport, soft, medium, hard, wet), `wing` (0 to 1), `balance` (−1 the front gives first, 1 the tail), `brakes` (0 to 1, how much at the front), `gearing` (−1 pulls away harder, 1 goes faster), `stiff` (−1 to 1), `gears` (automatic, by hand). Whoever plays sets their own in the garage; that changes nothing in the world.

## On the screen

- **Keys**: C looks from somewhere else (behind, closer, bonnet, cockpit). With gears by hand, E goes up and Q down; on a controller, the shoulder buttons.
- **The line on the road**: green where you may go as fast as you go, amber where that is just too fast, red where you have to be on the brakes. It is worked out for your car, your tyres and the wet, as you drive.
- **Tyres**: blue is cold, green is right, red is too hot. How full each is says how much of it is left.
- **All four wheels over the white line** is leaving the road. A lap with that in it does not count; in a race, from the fourth time, it costs three seconds each time; it ends a test.
- **Watch it**, after a race: from beside the road, above, behind, ahead, the front wheel, the cockpit, or cut together.

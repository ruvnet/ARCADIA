# ADR-039: Racing on a circuit

Status: accepted, alpha 23.

## What was asked

"State of the art racing", in the manner of the best circuit racing games. Nothing of theirs is used: no make, car, name, circuit, badge, picture or code. What was studied is what such games let one do, and what is published about how cars, tyres and racing lines are worked out.

## What was decided

1. **A circuit is one thing** (`race:course`), given by a closed line of places, each with its height. One module (`engine/race/course.js`) answers everything that anybody asks about it: where the road is, how far round and how far off the middle a point lies, how the road leans, where the kerbs, the gravel and the barriers are. The road one sees, the road one drives on, the land under it (`ground.shape`: `track`), the map on the screen, the distance boards and the drivers all read that one answer, so none of them can disagree with another.
2. **Cars are pages of numbers** (`engine/race/cars.js`). A skin is drawn over sections along the car's length and cut round its wheels (`body.js`); the same page says how it drives. There are six, of this project's own invention, in four classes. They are drawn by a paint material of their own with a clear coat and flakes (`engine/render/car.js`), and each has a cockpit.
3. **One car model for everything** (ADR-038), with what a circuit needs added to it: six kinds of tyre that warm as they work, hold most when warm, and wear; a wing that presses the car down with the square of its speed and costs it top speed; and balance, brake bias, springs and gearing to set up.
4. **What there is to drive for is text**, one event a line (`settings.race.events`, `engine/race/events.js`): races, time trials, licence tests, drifts, championships. A person can write it, the chat can, and a mistake is answered with its line.
5. **The race is kept by a module that draws nothing** (`engine/race/race.js`): grid, lamps, laps and thirds, track limits, the ghost, points, medals. It runs without a page, so every kind of event is driven to its end in a test.
6. **Rivals drive the same car by the same rules.** They follow the line that bends least, brake for what the road ahead allows, keep behind whoever they would otherwise hit, and go past when there is room. How good they are is how near the limit they go. They get no extra pull and no extra hold.
7. **What one wins is kept on the device** (medals, best times, ghosts, how each car is set up), for each world by its name.

## What it is not

- The tyre is a model of a tyre in the middle of the range between a game and a laboratory: one contact patch a wheel, one temperature a tyre. There is no flexing carcass, no aquaplaning film, no damage to the car.
- Rivals are drivers written by hand. They are not trained by reinforcement learning, as the research this looked at does it.
- No more than twelve cars at once.

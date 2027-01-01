# Snow: riding down a mountain

Two demos stand on the shelf **Snow**: *First chair* (tricks are points) and *Let go* (an avalanche is behind you). Everything in them can be put into any world.

## Hands

| | stick | action button | second button |
|---|---|---|---|
| on the snow | steer; forward for speed, back to brake | hold to crouch, let go to jump | tuck, for speed |
| in the air | sideways to turn round, forward or back to go over | | hold the board; where, by the stick |
| on a rail | sideways to turn the board across it | jump off | |

Come down along the way you are going, or you fall. Left alone, the board comes round by itself. Tricks that follow closely on one another count as many times over as there are of them, as in the surf; a fall loses what was not yours yet.

## A mountain of your own

1. **Land and water**: Land *slope*, Relief 110, Ground size 1000, Ground *snow*, Gives way like *snow*. The run falls three times the relief, from a level top in the north (z about 0.46 of the size) to a foot in the south (z about -0.43 of it), and winds about the middle. Another Seed is another mountain.
2. Put a figure at the top, turned 180, and give it **Player**, **Walks** and **Snowboards**. Somebody with **Bot** in place of Player rides as well.
3. From the shelf's group *Snow*: **Kicker**, **Rail**, **Finish**, and **Loose snow** for an avalanche. They are ridden towards where they look, so they are turned 180 too. *Slope under it* lays a kicker or a rail on the hill.
4. Goal: *session* for points against the clock, *reach* for getting down.

Claude does all of this when asked: "make me a mountain to snowboard down with an avalanche".

## How it is made

- `engine/slope/ride.js`: the board, as numbers. Its edge holds until it is asked for too much, then it skids; the air sets the top speed; where the ground falls away faster than a body does, they fly.
- `engine/slope/avalanche.js`: the front in nine parts, each as fast as its ground is steep. It gains on whoever is far ahead and hardly on whoever is near.
- `engine/play/slope.js`: what is counted, the buttons, the screen. `engine/slope/riders.js`, `bank.js`, `powder.js`: what is seen.
- `node tests/slope.test.mjs` rides both with no screen.

# Air: flying under a wing

*Leaf fall* stands on the same shelf. Give a figure **Wing** beside **Player** and **Walks**, and:

- off a height, or off a slope at a run: jump, and press the same button again in the air;
- forward dives and gains speed, back slows down; speed pulled back becomes height again;
- once more, and the wing is folded; slow down just before the ground to land on your feet.

Nobody gets higher than they started, unless the air goes up: put **Warm air** (shelf, group *Air*) where it should, with its width, height and strength. In the game leaves turn in it. Where the wind of the world meets a slope the air rises a little as well.

`engine/air/wing.js` is the glider's arithmetic, `engine/play/air.js` the game's part, `engine/air/flyers.js` what is seen. `node tests/wing.test.mjs` flies it with no screen.

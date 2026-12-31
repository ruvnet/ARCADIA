# ADR-022: Surfing counted as a trick game, and company in the water

Status: accepted, 28 December 2026. Follows ADR-016 (waves that break).

## What was asked

"Improve the surfing, similar to a skate boarding or snow boarding style game with different types of activities, points, tricks, objects (whales, dolphins, birds, other surfers), jet ski boosts and tricks." This record covers the first part: tricks, points, and the animals. Other surfers, the jet ski, more kinds of wave and more places follow in records of their own.

## Decisions

**One list of moves, two ways of counting.** A heat was judged wave by wave, ten points at the most (ADR-016). That stays. The same moves are now worth points as well, by the same weights: `engine/surf/tricks.js` holds the list, and `play/surf.js` tells both counts of every move. So a world chooses how it is scored (`heat` or `session`) and nothing about how it is ridden changes.

**A combination is the wave, as long as it flows.** Skateboard games end a combination when the wheels roll without a trick. A wave gives no such moment: one is always doing something on it. So turns at the foot and the top of the wave keep a combination going and add their own points, but only real tricks raise how many times it counts. In practice a wave ridden without a fall is one combination, and the tension is the one the reference games have: the longer it gets, the more a fall costs.

**The board is held to fly.** A tap was a snap or a hop, and a flight happened by itself when the speed was there. That is too rare to build tricks on, and the player could not ask for it. Held, the button now gathers for a flight and lowers what it takes; let go, they leave the water wherever they are. A tap is what it was, so the first wave still teaches itself with one button, and the robot's old runs are the same.

**What turns in the air is what is drawn.** The board's own heading, by which it rides on after landing, is left alone in flight (it goes on easing towards the way down the face, as before). The spin and the flip are two angles beside it, laid over the drawing: the board about its deck's normal, and both about the middle of whoever stands on it. The stance already stands a body on a board wherever the board is, so the body follows; it is told what is up while it is head over heels, and which way its own frame is turned while the board stands on end.

**Landing is judged by angles, kindly.** Round by half turns, over by whole ones, within a tolerance that `help` widens. Half a turn out, the tail slides on round after landing instead of the board being turned in the water model.

**Animals are of the game, not of the picture.** Ducks and koi (ADR-007) are drawn by the scene and know nothing of a game. Dolphins have to be where the points say they are, on a server or in a test as on a phone, so `surf/life.js` steps with the game and `surf/lifeview.js` only draws. They are settings of the place where the waves break, since without waves they have nothing to do.

**The whale is not worth points.** It comes out of the water where whoever waits will see it: a wave that is being ridden stands between the camera and the open sea, and hides anything lower than about eight metres behind it. A bonus for being in the air at that moment could hardly ever be had, so there is none.

## What it costs

Three more draws while anything of a kind is there (dolphins, whale, gulls; terns a fourth), about 620 triangles a dolphin, 880 the whale, 250 a gull. No pictures: they are coloured by their corners.

## Not done here

Other surfers who take waves of their own, the jet ski, longboard moves on the nose, more kinds of wave and more places, goals to tick off at each place.

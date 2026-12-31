# ADR-033: A ride looked at again

Date: 30 December 2026. State: built (alpha 19.8).

## What was wanted

The fifth thing True Surf has and ours did not (`ADR-032`): to look at a ride again from another side.

## What was weighed

1. **Play the presses again.** The game gives the same run for the same presses, so a list of presses would be enough, and small. But
   to show second 20 of a ride it would have to be played from the start of the game, with everything the game does on the way
   (goals, points, music on the beat), or in a second game beside the first. Drawing back and forth would be out of the question.
2. **Record the picture.** One angle only, and megabytes a second.
3. **Keep where everybody was** (taken). The waves are the large part of the picture and need no keeping: they follow from the time.
   What is left is a few hundred numbers thirty times a second.

## What was decided

- **Whole objects are kept, not a list of fields.** Whatever a surfer, a ski or a dolphin holds in numbers goes into a row; whatever
  else it holds is kept only when it changes. So a new field in `ride.js` is in the replay the day it is written, and nobody has to
  remember to add it.
- **The objects themselves are moved, and moved back.** A second set of surfers for the film would need its own bodies, boards and
  spray. The real ones are put where they were, at full precision put back afterwards, and the closures of the game are never
  touched, for the game does not step meanwhile.
- **The camera follows a smoothed way.** The way they went is known whole, before and after, so it is smoothed over about half a
  second to both sides. A camera that knows only the past lags behind or rocks.
- **It is cut by what happened.** Flights and tubes are marked as they are ridden. The film goes to another side for each flight and
  slows it to 45 in 100, goes into the tube with them, shows a fall from the beach, and changes sides every four seconds or so
  between.

## What it does not do

No sound: the music's clock belongs to the game and stands still with it. It is not saved, sent or shared. A ski that is ridden is
left out, because its ride has no beginning and no end.

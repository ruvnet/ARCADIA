# ADR-034: The screen is laid out on the game itself

Date: 30 December 2026. State: built (alpha 20).

## What was wanted

"There is no obvious way to design game ui and controls." There was a dialog for controllers, found only in Inspect with nothing
chosen, and a choice of nine looks, seen only while playing and forgotten with the visit: a published game did not have it. Where the
readouts stood, what they were called and which keys played could not be changed at all.

## What was weighed

1. **A canvas of boxes**, as interface builders have: a grey screen with stand-ins. It is free of the game, and says nothing about how
   it will look over it, or whether a thumb reaches it.
2. **More rows in Inspect**: numbers for places. Cheap, and nobody finds a number for a place.
3. **The game itself, held still** (taken). The parts that are dragged are the parts that will be there, in the look they will have,
   over the picture they will lie on, and on a phone under the thumb that will use them.

## What was decided

- **It is text in the world**, one part a line, as quests and goals are. The tool, the chat, MCP and a person write the same thing, and
  the same check reads it.
- **Hundredths of the screen, and the near edge.** Pixels do not travel between screens. A part's own edge is what stands at the place
  in the outer thirds, so words that grow never run off.
- **Two layouts, one until there are two.** Upright and wide are different games for the thumbs. Making everybody do both is a chore.
- **The panel never lies on the game.** On a phone it is closed at first, and the game has the whole screen. When it opens, picture
  and readouts are drawn smaller beside it.
- **A button does what a Trigger does.** No second set of verbs: it takes away, brings or sets going a thing by its name.
- **The keys belong to the world, only in play.** In the editor the usual ones hold, so nobody loses the studio's by giving W away.

## What it costs

Moving a part writes nothing to the world until it is let go. In play the layout is read once when it changes; a readout that is placed
is moved to another layer when it is drawn, and that is all.

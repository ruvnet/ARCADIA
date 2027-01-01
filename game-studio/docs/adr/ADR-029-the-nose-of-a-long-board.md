# ADR-029: The nose of a long board; one's best at a place; a tab for the surf; birds that can be flown through

Date: 29 December 2026. State: built (alpha 19.5).

## What was missing

After alpha 19.4 the seven places each had goals, but four things stood out when the places were gone through again by their
goals and their boards:

1. **Last light had nothing of its own to do.** It is the one place where whoever plays is on a long board. A long board does not
   leave the water, so no flight, spin or hold counts there, and its second button (tuck) did nothing a long board is ridden for.
   Its goals were the short board's goals with the flights left out.
2. **A place had goals but no memory of how well it had gone.** With all five goals done there was nothing left to come back for.
3. **The seven places stood among thirty other demos in the welcome**, findable by scrolling.
4. **One goal was luck.** Alpha 19.4 gave Town beach the goal "Fly through the birds", because the robot had done it there. When
   the others in the water began to walk their long boards, the robot's game went a little differently and it never did. Measured,
   it had been chance all along: in its fifty times in the air at Town beach, First light and The long point the robot came within
   the 2.1 m it took twice. The gulls glide along the crest, nearly three metres behind where a board leaves the lip, and a flight
   goes away from there, down the face.

## What was decided

**A long board is walked along.** `GOES.long.nose` makes the second button a walk to the nose and back; a short board and a fish
keep their tuck. How far forward they stand is one number (`R.fore`, 0 to 1), and everything else follows from it:

- It grows only on a clean stretch (riding, not under the lip, between a quarter and nine tenths of the way up the face, faster than
  2.6 m/s) and falls back by itself where that is not so. Nobody has to be told when it is allowed: where it is not, they walk back.
- A second out there is **Hang five**; a little over two in one go is **Hang ten**. Both are counted as moves like any other
  (`did(T, 'five' | 'ten')`), so combinations, the beat, stoke, the large print and the feats a goal or a quest can ask for
  (`surf five`, `surf ten`) all have them without a line of their own.
- The board is held back a little out there and turns far less. That is what keeps a nose ride just ahead of the break,
  where it belongs, and what makes it a thing to hold and not a button to keep down: the wave comes up behind, the face steepens,
  and low on a steep face with the break near the nose goes under.
- The figure stands upright at the nose with its feet together (`engine/surf/stance.js`).

Not taken: a walk in steps (cross-stepping) with a button press for each. On a phone that is a third thing to learn in a game
whose two buttons are already full, and rows of frames could not have told whether its timing was fair.

**The name of the timer.** `R.nose` was already the timer of a nose that goes under by itself (`lasts('nose', …)`), and it set the
new number back to nothing at every step. The new one is `R.fore`. A check now asks that somebody is on the nose for more
than a second (`tests/surf.test.mjs`), which the first version did not pass.

**Whether it holds back, and whether it turns less, are measured and not read off the code.** The same hands ride the same
wave twice, once with the button and once with it never down. Until the first step forward the two rides are one, step for
step. From there to the end of that first time on the nose, the one who walked has less water under the board (19.5 m
against 20.1 in 3.5 s), and asked to turn for a third of a second comes round 6° against 24°.

**One's best is kept where the goals are kept.** `studio/goals.js` keeps, beside the goals of a world, the most points of a game
there and the best wave (`bestOf`, `beat`). The game still knows nothing of it: the page reads both from what the game already
shows at its end (`h.surf.points`, `h.surf.top`). The end card says the best, or that this game beat it and what it was.

**The surf has a tab.** `games/index.js`: `SORTS` has `Surf`, with the seven places in the order they lead on in.

**The birds can be gone for.** Their line along the crest begins four metres ahead of the board, not five and a half, and a
flight within 3.2 m of one of them counts; a hop does not, as with the dolphins. That is fifteen of the same fifty times in the air
(six of eleven at Town beach). Not taken: putting the birds where a flight goes, over the face. On a small wave that would be about
the height of the rider's head, between the rider and where the picture is taken from. A check now plays Town beach and asks for
three flights among the birds, none of them a hop (`tests/surf.test.mjs`).

**What this says about the goals.** "The robot reached it once" was the bar for a goal in alpha 19.4, and it let a goal through
that depended on who else happened to be on which wave. The robot plays each place the same way every time, so one game says
nothing about how often. For a goal that leans on the sea's company, the count over a whole game is what to look at.

**One bubble, and an order in it.** Listening to what the first waves say at Last light showed that a goal reached while the
first wave still explains itself was never read: the lesson took the bubble back in the same step, and only the bell told of it.
That is alpha 19.4 as released. Of goals reached in one moment only the last was read, and it replaced how the wave had gone.
Now a goal is read to its end, goals reached together are one line, the lesson waits, a tip that comes meanwhile is let go,
and how the wave went comes back afterwards (`engine/play/surf.js`: `tell`, three ranks). The lesson of a long board speaks of
its nose where another speaks of tucking, and not of flying, which a long board does not do.

**What is made in the air is said under the flight.** The film of a flight among the birds showed the birds only with the
page's writing left off: the large print stood exactly where they were, and over the rider at the top of the flight. A move made
in the air is now said lower, just over the combination. On a phone held sideways no place is free of the rider for the whole
second and a quarter (the print there meets the landing as it fades); held upright it is clear throughout.

**What is said large stands for its time.** The same film showed no name at all for the flight that followed (a Nose grab
360): it is named as it lands, the landing is followed at once by a turn, and a turn, which is not said, took its place as the
last move. Counted with the robot at three places in alpha 19.4: 47 of 146 moves that were said large stood for less than a
second, and 25 of the 57 worth 900 or more. A move that is not said no longer takes the place of one that is
(`engine/play/surf.js`: `did`; the move says itself whether it is said, `say`), and a check counts that none is cut short.

## What it costs

Nothing a frame can measure: one number a rider, and two lines on the end card.

## Not known

Whether the hold feels right in the hands (two and a fifth seconds for ten toes), and whether a person finds the clean stretch as
the robot does. The robot reaches both at Last light in its first minute.

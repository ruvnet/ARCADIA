# ADR-057: Rooms of the studio

Status: accepted, 1 January 2027

## Asked for

"Integrate water lab into Arcadia". The Water Lab (ADR-056) was a page of its own, and the studio had a link to it.

## Decided

1. **A room is a page that opens over the studio** (`studio/rooms.js`), in a frame that fills the window. The lab stays one page, which opens in the studio, by itself, and as an artifact of its own, from the same files. It was not taken apart into panels: it has a picture, a loop, a camera and a scene of its own, and two of those in one page would have had to share what neither is made to share.
2. **The studio holds still meanwhile.** Its loop stops, its world stays as it is, and on Back it goes on at the same moment.
3. **They speak by messages**, each taken only from the window it is expected from. A room can say four things: I am ready, I am done, save this file, put this into the game. What it hands over is looked at as a file from outside is: settings go through the store, one list of names at a time, and a whole world through repair. So one **Undo** takes the lab's sea out of a game again.
4. **Files are saved by the studio.** On claude.ai only the outer page has the host's ear.
5. **Both pages share their code.** The packer builds them together (`ROOMS` in `tools/bundle.mjs`): the lab adds about 190 KB to the studio, not another engine.

## What it costs

While a room is open there are two engines in memory. A phone with little of it may feel that; the studio's own stops drawing but does not let go of its models.

## Not done

Rooms for what already has a desk in the studio (people, models, surfaces): those work on things of the open world and belong beside it.

# ADR-032: One more layer over two buttons; the sea of the day; five boards; the tube through their eyes

Date: 29 December 2026. State: built (alpha 19.7).

## What was asked

Two things, an hour apart: "Sample true surf for better surf game capabilities", and "Add more capabilities if you hit multiple
moves or hold down different controls for longer or shorter duration and combinations".

True Surf is a mobile surfing game by True Axis. It was studied from what is written about it: its store pages, its maker's pages
and what its players say. It was not played, and nothing of it was taken: no code, picture, name, place or brand. What it was read
for is what a surf game can offer that ours did not.

| What it has | Ours, before | What was done |
| --- | --- | --- |
| The tube is seen from inside | from behind, close | the surfer's own eyes, with the board in the picture |
| One waits, looks at the waves and chooses | the next wave was the next wave | the next three are shown, and one can be let by |
| A quiver of boards | the place gives the board | five, all there from the first game |
| Conditions that change, from a forecast | a place always has the same sea | today's sea, drawn from the date; a big swell when one likes |
| The ride can be looked at again | nothing | not in this release: a ride has to be recorded first |

And three things its players complain of, to keep out: boards that have to be earned by long play, being thrown into the air
without having asked for it, and big waves that others always get. So every board is there from the start, a flight is asked for
by holding and letting go, and the player's wave is the player's.

## Presses

**A layer over what was there.** On a phone there are two buttons and a stick, and there will not be a third button. What was
left was *how* they are pressed. `engine/surf/touch.js` tells a tap from a hold, once from twice, and one from both, and knows how
long each has been down. It says nothing of surfing.

**Nothing waits.** The usual way to tell one tap from two is to hold the first back until the second can no longer come. That
makes the first late, always, by a third of a second, on a wave. So a first tap does at once what it always did, and a second
changes it into something else: a snap into a tail slide, a hold into a shove-it (a hold shorter than a third of a second is then
forgotten, or every shove-it would be called an indy).

**A hold that means two things.** Snap held after landing has always gathered them for the next flight. It would have been a
revert as well, and each flight would have begun with one nobody asked for. So a revert is a *tap*: it is made when the button is
let go in time.

**Only for whoever plays.** The robots play the games in the checks, and the places' goals, targets and stars were measured by
them. With the layer in their hands every one of those numbers would have moved. `deft` is on for the player and off for the rest.

**It can go wrong.** A trick that cannot fail is a button. The board turning under them has to be back before the water, and
leaning back is worth more every tenth of a second until it is a fall.

**It has to be found.** Seventeen tricks on two buttons are of no use to somebody who knows of four. They are listed on the title
card, ticked when done, and one is said on the way out to the next wave, by turns with the next goal. The words are written once.

## The sea

A real forecast needs a request to a server from a page that may ask nobody, and a key. The date is enough for what it is for:
a reason to come again, and one sea for everybody on the same day. A big sea makes the break run along faster as well as higher,
or whoever rides would be left standing in front of it; how much bigger a place may get goes by how big it is.

## The lip from inside

The wave was made to be looked at from the shore and from a camera at some metres. Through the surfer's eyes the lip falls past at
arm's length, and there its torn edge was sheets of white with straight sides: paper. Pictures showed it, no check did. Within seven
metres of the eye the strands come from a second, finer reading of the same texture, the white is broken up by it, and in the last
part of the fall what is left of the edge goes to drops. The strips of water are also cut shorter there (a quarter as long).

**What nearly went wrong.** Robots play the games in the checks with the player's hands. With the new layer in them they fell on five
waves of five: a tuck let go of quickly, as the lip passed, was read as a stall, and the board slowed under the lip. A person who
surfs as they did in alpha 19.6 would have met the same. A stall now has to begin on the open face, and a check asks that whoever
plays as before rides as before.

## What it was checked by

`tests/surf.test.mjs` plays each press by a robot's hands until it has been counted, and has the two that can go wrong go wrong.
`tests/browser/surfday_test.mjs` and `surfmoves_test.mjs` do it on the page and take a picture of each. Rows of frames cannot say
whether a double tap *feels* quick enough on glass: 0.38 s and 0.20 s are ordinary numbers for it and nobody has tried them here.

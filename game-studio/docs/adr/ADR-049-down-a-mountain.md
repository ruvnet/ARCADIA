# ADR-049: Down a mountain

**Status:** accepted, alpha 31 (1 January 2027)

## What was asked

"improve all demos with capabilties from the kawabe repo." and "Push further beyond sota."

## What there is

Kawabe lets people slide down steep snow and run from avalanches (its ADR 0066). Arcadia had snow that gives way (alpha 27), and from the surf a stance on a board, names for tricks and a count of combinations (alpha 19 to 22).

## Decisions

1. **Kawabe's idea, a game of its own.** Its avalanche was read for what it does to a walk in the mountains; the code here is new and made for a board: numbers that can be ridden with no screen, and give the same run twice.
2. **One count for waves and snow.** `surf/tricks.js` names and sums both. What a grab is called is the same on both boards.
3. **A land made for it.** `slope` is a mountain by numbers like the other lands, with its run known to whoever asks (`T.places.run`), so that kickers, woods and bots can be set along it.
4. **The board rides on the ground as it is drawn** (`T.faceAt`), not on the smooth land behind it: on cells of four and a half metres the two lie a hand apart.
5. **An avalanche is a body, not only specks.** Specks alone were mist on a phone. Lobes that roll, swell and sink, soft in their light and ragged at the rim, give it weight; the specks boil off them. It is not drawn while it is behind the camera, which is nearly always.
6. **It is seen once, then heard.** As it lets go, time slows and the picture turns round to it for a moment; after that it is a rumble, a shake, and metres on the screen. Whoever asks their device for less movement is spared the turn.
7. **It waits a little.** One fall leaves it a few metres behind; two do not.

## Not yet

Skis, sledges, a lift up, an avalanche that takes trees with it, and riding a whole mountain in any direction (the run is one way). Wings and warm air (Kawabe's ADR 0031) come next.

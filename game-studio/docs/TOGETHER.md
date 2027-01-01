# Playing together

Other people who have the same page open can be seen in one's own game: walking, on a board, under a wing, or in a car (a car is seen as a ghost of light).

**In the studio:** open one of the games as it came, press *Together* in the bar, say what you are called, *Open ... to others*. The others find it under the same button, or type its word.
**On a game's own page:** *Play with others* on its card.

*Start everybody together* counts three and begins the game afresh for all. *Say* has eight things to say. The list at the left shows points.

## Where it works

| Where | What it takes |
|---|---|
| On claude.ai | the page has the capability `room`, and the people are signed in: members of the owner's organization, or guests invited by name. There is no line for somebody who only has a public link |
| Two tabs of one browser | `?together=anyname` in the address of both. To try it out |
| Any other web host | nothing of it is shown. It would need a small server of one's own |

## For a game that is published

The game's page has all of it already. It shows the button as soon as there is a line. On claude.ai that is when the artifact declares the capability `room`.

## In the code

`engine/together/wire.js` the line; `pack.js` what goes over it, and how it is read with care; `others.js` how the others are drawn; `studio/together.js` what one sees and presses. Why it is so: `docs/adr/ADR-051-playing-together.md`. Checks: `tests/together.test.mjs`, `tests/browser/together_test.mjs` (two pages).

What goes over the line, fifteen times a second at most: a name of up to twenty letters, which look, where and how one stands, points, and which of eight things was said last. Less than a kilobyte each time. Nothing is kept.

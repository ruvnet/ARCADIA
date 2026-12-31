# ADR-028: Goals for a place, kept between visits; and a surf game that is looked at before it is changed

Date: 29 December 2026. State: built (alpha 19.4).

## What was asked

"Improve surf game", and nothing more.

## How it was decided what to improve

Nobody had ever seen the game move: it had been built by checks and by single pictures. So it was filmed first. The test player rode
each kind of moment on a phone-sized page (held sideways and upright, WebGL 2 at Low, which is what a phone gets), and a picture was
taken every fifth of a second: a whole ride, a flight, a fall, the tube, a tow-in, the ski, the town beach, the wait, the end card
(`tests/browser/surf_play.mjs` with a list of moments; `tools/surf/strip.py` lays the frames out in rows). Read as rows of frames, the picture
held up. What did not:

1. Towed into the big wave, whoever plays was a speck: the view looked back along the rope from beyond the ski, and the ski filled it.
2. Tricks were named in a list set in small print. Nothing said, at the moment, what had just been done.
3. Nothing carried over from one game to the next, and the seven places were seven separate templates.
4. The nearest dolphin swam where the picture is taken from, and leapt between the eye and the wave every two seconds.
5. On a ski of one's own, the ski was a fifth of the picture's height at most.
6. The end card was one sentence ("19.4 of the 7 points it took").

Not found, because rows of frames cannot show it: how it feels in the hands, and how it sounds.

## What was decided

**Goals are data, and they are a list in any order.** `settings.game.goals` holds up to eight lines, written as a quest's surf
steps are (`surf spin 360 | Turn right round in the air and land it`). A quest is a story told in order and ends the game; goals
are a card to tick off while playing whatever the game is (a heat, a session, a quest), and they end nothing. They are judged by the
same word a quest's step is judged by (`G.surf.feat(what, n, 0)`), so anything a quest can ask for a goal can, and the checker and the
MCP tools read both with one grammar (`engine/play/quest.js`: `parseGoals`). Two words were added for both: `sling` and `late`.

**The game does not know where goals are kept.** It says what they are and which are reached (`G.goals`), and takes the keys of
those done before (`G.goals.take(keys)`). The page keeps them (`studio/goals.js`), by the world's title, in `localStorage`: a list of
short keys ("spin 360"), not positions in the list, so that a goal added or moved later does not tick the wrong line. Where a browser
keeps nothing, they last for the visit and nothing is thrown.

**A place leads to the next.** `settings.game.next` names a template; the end card offers it where the page has it. The seven places
are a ring in the order of how hard they are: First light, Last light, The long point, Town beach, Glass reef, Thunder bank, Spray cove.

**Every goal was reached by the robot before it was written down.** `tools/surf/feats.mjs` plays a place and prints what was done
there. Two things followed from it: Glass reef's game ends with its fifth step, so a wave's score and a combination that becomes
theirs after that are never counted there, and its goals are things that happen on the way; and "hang five" and "hang ten", which
have names in the table of moves, are told apart by nothing in the game, so no goal asks for them.

**What is said large** is the last move the game already kept, with two things added to it (its points, and whether it was a trick).
It is drawn by the page, over the picture, for a second and a quarter, with an edge of ink so that it holds on a bright sky.

**The views** were changed by their numbers only (`engine/surf/view.js`): the tow-in view is taken from behind whoever is
towed, on the shore's side, as from a boat that follows; the view behind a ski is a fifth nearer; the ride's view widens by three degrees at speed and jolts on a landing.
The dolphins keep six metres and more ahead of the board, and leap half as often.

## What it costs

Nothing in the picture. Goals are asked five times a second (up to eight short searches of a list of at most 400 feats). The callout
is one element whose text changes when a trick is made.

## What is not known

- Whether a person can reach each goal. The robot can, and the robot is far better than a person: it makes 340,000 points where a
  session asks for 40,000. The goals were ordered from what a first visit does to what takes practice by judgement, not by anybody's
  hands.
- How any of it feels or sounds.
- Whether goals are kept inside the Claude app from one visit to the next: that depends on what the app's page viewer lets a page keep.

## Not done

- Goals for games without surfing. The words a goal can use are a wave's words.
- Hang five and hang ten on a long board.
- A second surfer with a tow ski, riding one wave together, skis racing through gates.
- A film of one's best wave at the end.

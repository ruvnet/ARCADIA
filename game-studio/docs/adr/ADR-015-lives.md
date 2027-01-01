# ADR-015: People with a day of their own, and a year that turns

Status: second round, 28 December 2026. Code: `engine/play/plans.js`, `lives.js`, `ways.js`, `alter.js`, `spar.js`, `raise.js`, `progress.js`, `engine/turning.js`, `studio/planner.js`, `studio/saved.js`. What it means for somebody who builds a world is in
[VILLAGE.md](../VILLAGE.md).

## Why

Kawabe was asked for as a whole game: a valley with four seasons in it, and villagers who think for themselves. Two things were missing in Arcadia. Its people stood, followed a leash or fought, and nothing in a world could change
once it was being played but what stood in it. And whoever plays may have Claude at hand, or not; may want to spend their usage on a village, or not. The game must be good either way.

## What others do

- **A language model lives each of them.** In [Park and others, 2023](https://arxiv.org/abs/2304.03442) twenty-five people keep a stream of memories, reflect on it, plan the day in large pieces and then in smaller ones, and
  react as things happen. It is the best picture there is of such a village. By the authors' own account two days of it took several days to run and thousands of dollars, and some of its people walked into shops that had shut and
  a bathroom that was taken, because nothing told them otherwise.
- **Wants that pull.** In The Sims, places offer what they are good for and people go where their wants are answered best. Cheap, never wrong about a door, and after an hour the hand of the rule can be seen.
- **Finding the way.** One search a walker, or one field a goal that every walker reads ([Emerson, Game AI Pro](https://www.taylorfrancis.com/books/9780429100277/chapters/10.1201/b16725-29)).

## What was decided

**The rules make the day; Claude may make it better.** Every morning each person gets a plan from plain code: it scores what they want against the places that answer it, with the season, the weather, who is fond of whom, who met
yesterday, the hours a place is open and how many it holds, and how much of the day the walk takes. That plan is lived whatever else happens. A test holds it to its own promises for forty mornings: no gap, no place overfull or shut,
nobody away from home at night.

**One request a day of the game, for all of them.** Where Claude is there and whoever plays has said yes, the village is sent once a morning as a sheet of data, and the plans come back as data. It is sent from the game's own step, so
it cannot be sent while nobody plays, and it is counted there: one a day, never two within two minutes, none while the clock stands. With a day of 24 minutes that is seven or eight in three hours of playing.

**An answer is evidence, not an order.** It is held against the village place by place. A plan that sends somebody to a shut shop, a full bench, over a bridge that is not there or out at night is refused, with a sentence that says why,
and that person lives by the rules that day. The others keep theirs. So the two faults reported above cannot reach the screen, and a prompt hidden in a villager's description can at worst make an odd sentence.

**What they say is written.** Each has a dozen or more lines of their own, chosen by what they are doing, the season, the hour and the step of the quest. Claude adds what is on somebody's mind that day, in the same single answer. A talk in
which Claude answers for somebody is a separate thing that was there before (`voice.js`), asked only when the player speaks; it is now told where they are, what for, and what they remember.

**One field a place.** Twenty places are gone to again and again by everybody. The way to each is worked out once, a little in every step, over squares of 1.5 m, and costs the walker nothing to ask. Land is looked at once before play, by
rays: what can be stood on, slopes, walls, thin rails, decks over water. When a bridge is brought the squares about it are looked at again.

**Far off, nobody is simulated.** Within 58 m of the player people walk by the physics. Beyond, they move by the clock, and whoever stands still at their work is not stepped at all.

**A season is something a thing does.** `c.alter` takes settings from what they are to what it says over so many seconds; a season is a handful of them under one name. The document is never written to: what has changed lies over it while the
game is played (`turning.js`), so stopping gives back the world as it was. The light and the sound glide; trees and grass turn as a wave that goes out from the thing.

**What may come is there from the start.** A shader that has to be compiled in the middle of a game is a halt that everybody sees, a second and more on a phone. Mist, clouds and what draws rain or snow are part of every shader or
of the picture's own passes; so a world is read before it is put up, and where something in it may bring one of them, the picture is made with it, at nothing. One number skips what an empty sky would cost. Compiling ahead, unseen, and changing over when it is
ready was weighed: it needs two pictures' worth of shaders in memory, on the devices that have least of it.

**A fight is read before it is felt.** On a small screen, seen from behind, a blow that lands in the moment it begins is only bad luck. So whoever strikes draws back first and shows it, and there is an answer for each kind of player: stand still, step aside, or be
quicker. None needs a button of its own: the second one says what it does just then. Two never strike at once. Whoever would rather not fight rings or talks, as before.

**The player builds by the settlement's rules, not by new ones.** What a mill costs and what it yields, and when somebody moves in, were there already for the game where one builds a town from above (`settle.js`). Here they run a yard inside a story: three things to
put up, one card, one mark on the ground. Every house and every person that will ever be there is in the document, hidden, so that whoever makes the world decides what can be built and who comes, and a check without a screen can say what is missing. Where a thing
may stand is asked by its own feet on the land.

**What is kept of a game is what is different.** `progress.js` writes down only the things that are no longer as the document has them, and the few numbers of the game itself. A world is known again by its quest and its things, not by its
look, so that a release that adds settings does not cost anybody their place in the story.

## What it costs

Node, a median over a whole game of Kawabe on a shared server's processor, two cores with other work on them: twelve lives 0.08 ms a step (0.18 at the 95th of a hundred), a plan 0.1 to 0.3 ms with one person planned a step, looking at the land 0.2 s once, the way to a place
7 to 10 ms spread over a second, everything the game does in a step 0.5 ms. What is kept of a game: about 6,000 characters after a few seconds, 0.2 ms to write down. One request to Claude: eleven thousand characters for Kawabe's twelve people and thirty-nine places, homes counted.

## Weighed and left out

- **Asking Claude more often**, at each meeting or for each of them. It would cost whoever plays twelve times as much for something most of which happens out of sight.
- **Days written by hand.** Twelve timetables are quickly written and quickly known by heart; and they say nothing for the next world.
- **A mesh to walk on.** Better for doors and stairs; it would have to be built for land that a chat can change in one sentence.
- **Free building**, as in a game that is about it. A story needs to know what stands and who lives there; three things that the village answers to are worth more here than thirty that nobody remarks on.
- **Reflection**: letting them draw their own conclusions from what they remember. What they remember is already a sentence each; it can come later without another request.

## Not known yet

- No answer of the real Claude has been through this, only stand-ins that answer well, badly, too late, too long and not at all.
- The seasons, the light, the night and the snow have been looked at in a browser at a phone's quality, in single pictures. How the turning looks while it goes on, the cards and the fights have not, and nobody has heard the sounds.
- On a real phone nothing of this has been measured yet: triangles and shaders were counted on a card made of paper.

# The Screen tool: designing what a game shows, and what plays it

**Screen** is a button in the bar (on a phone: in the row at the bottom, and in the bar while a game is played). It starts the game,
holds it still, and draws a line round every part of its screen.

- **Drag** a part to move it. It stands exactly in the middle, at the margin, or in line with another part when it is let go near
  there (hold Alt for none of that). The arrow keys move the chosen part by a hair, with Shift by more.
- **Tap** a part to name it, size it, colour it, draw it as a plate, as words only or as a bar, hide it, or put it back.
- **Text, Button, Picture, Bag** put your own on the screen. Words can have a number in them that changes as the game is played:
  `Gold {score}`. A button presses one of the game's buttons, plays again, opens or closes a page, uses a thing from the bag, or takes
  away, brings or sets going any named thing of the world. A picture is one of the studio's 57, or one of your own (PNG, JPEG, WebP,
  GIF or SVG; it is drawn anew at no more than 256 dots across and kept in the world).
- **Pages** lie over the game: a pause menu, a map, a title. A page is a card, a sheet or the whole screen. It opens by a button, by a
  key, or by itself when the game starts, is won or is lost. The game waits behind it unless told to go on.
- **When and how it appears**: any part can be shown only while a number is over or under something, or with or without a thing in the
  bag; and it can fade in, rise, pop, glow or sway.
- **Ready-made**: a title page, a pause menu, a bag, pages for winning and losing, the last ten seconds. One tap adds one, another takes
  it away.
- **Style**: eight ready-made designs, nine looks, and what they are made of: the main colour, the colour of words, of what is behind
  them and of warnings, eight sorts of lettering, corners, edges and the shape of the buttons. Words that are hard to read on their
  colour are told of, and mended with one tap.
- **Controls**: the side and size of the touch buttons, every key of the keyboard, and the way into the controller dialog
  (`docs/CONTROLLERS.md`).
- **Sideways / Upright** (the phone in the bar) lays out the screen of a phone held the other way, at that phone's own size, on any
  device. The two are kept apart. Until the second is touched, the first serves for both.
- **Try it** plays on with what you have made. **Done** goes back to where you came from.

All of it is part of the world: Undo takes it back, a copy has it, a published game has it.

## In the world file

`settings.screen.layout` is text, one part a line. What is not named stays where the look has it.

    score at 50 4 size 1.4 called "Gold"
    time tall 50 10
    quest hidden
    health as bar color #ff5a4a
    a at 88 82 size 1.2 called "Fire"
    text "Level one" at 50 6
    button "Open the gate" does "sets going" to "Gate" at 90 50
    picture "crown" at 50 14 size 2
    bag "Bag" at 50 97 slots 5 as row
    page "Pause" as card key p
    text "Paused" on "Pause" at 50 30 size 1.8 as plain
    button "Go on" does closes on "Pause" at 50 50
    button "" icon "pause" does opens to "Pause" at 97 40

| Word | What it says |
|---|---|
| `at X Y` | Where it stands on a wide screen, in hundredths across and down, inside what a phone's edge leaves free |
| `tall X Y` | The same on a screen held upright. Whichever is missing, the other serves |
| `size S` | 0.5 to 2.5; 1 is the usual |
| `called "..."` | What it says in place of its own name |
| `as plain`, `bar`, `ring`, `pips` | Words with no plate; a line or a ring that fills (score, time, quest, lap, health, lives: what has a most); as so many pictures, three hearts of five |
| `icon "heart"` | A picture in place of the name, or on a button |
| `if score > 10`, `if has "Key"`, `if lacks "Key"` | Shown only while that is so (`<`, `<=`, `=`, `>=`, `>`) |
| `with pop` | How it comes: `fade`, `rise`, `pop`, `pulse`, `sway` |
| `on "Pause"` | It stands on that page |
| `key i` | For a button or a page: the key that presses it |
| `color #rrggbb` | Its own colour |
| `hidden` | Not shown |
| `does ...` | For a button: `a`, `b`, `c`, `reset` (the last checkpoint), `again`, `closes`; `opens` or `uses` with `to "a name"`; `"takes away"`, `"brings"`, `"sets going"` with `to "a name"` |

In the outer thirds the numbers are for that edge of the part which faces the edge of the screen, and in the middle for its middle. So
a part at the right stays at the right whatever it comes to say.

The parts: `goal`, `say`, `stick`, `a`, `b`, `waves`, `combo`, and every readout by its label (`score`, `time`, `quest`, `lives`,
`health`, `lap`, `km/h`, or the label of a Timer or a Counter). With the look Console also
`log`, `strength`, `pockets`, `readouts` and `clock`, and with Hairline `strength`, `way`, `told` and `pockets`: a part of a board that is
given a place leaves the board. Up to 60 things of one's own.

The rest: `settings.screen.look`, `.color`, `.ink`, `.plate`, `.warn`, `.font`, `.corner`, `.edge`, `.buttons`, `.text`, `.plates`; `settings.controls.hand`, `.touchSize`; and `settings.controls.keys`,
one action a line:

    a: space, m
    up: i

The actions are `up`, `left`, `down`, `right`, `a`, `b`, `c`, `turnleft`, `turnright`, `reset`. A key given to one is taken from
whatever had it. Escape, Tab, Ctrl and Alt stay with the browser.

The check that runs before a game is published tells of a line it cannot read, a part the game does not show, and a button that does
something to a thing that is not there.

## The bag

A thing with the Pickup behaviour and **Keep** on goes in the bag when it is taken, and what it gives (health, points, time) and does
waits until the player uses it there. A Pickup that a Trigger needs is carried as before, and shows in the bag too. `Picture` says what it
looks like; without one the bag guesses from its name. What is in the bag is kept with a saved game.

## Wizards

- **New game** (Find, or the World menu): what kind, how its screen looks, what it has, the rules, its name.
- **Set it up step by step** (Screen, Parts): the design, the pieces, the hands.
- **Make something happen** (Rules in the rail, Rule on a chosen thing): when this, then that, said back in a sentence before it is made.
  It writes a Trigger, a Pickup, Health or a Timer on a thing, or a button on the screen, as Inspect would. One Undo takes it back.

## Where it is

- `engine/play/screen.js`: reads and writes the text; knows of no page. Which parts a game has is worked out from the world alone.
- `studio/ui/screen.js`: lays it out, in the studio and in a published game.
- `studio/screen.js`: the tool. `studio/ui/pictos.js`: the pictures. `studio/ui/gameui.css`: how it is drawn.
- `engine/play/kits.js`: the ready-made designs and pieces. `studio/wizards.js`, `studio/ui/wizard.js`: the wizards. `studio/nav.js`: the rail
  and Find.
- `engine/play/game.js` `G.order(does, thing)`: what a button of one's own does; `G.bag()`, `G.use(name)`: the bag. `engine/input.js` `I.setKeys(map)`: the keys.

## What it does not do yet

- A bag cannot be sorted, things in it cannot be combined, and there is no shop.
- The track of a song, a fight in turns and the buildings of a settlement have boards of their own, which are not moved from here.
- Two games on one screen, and text that scrolls.

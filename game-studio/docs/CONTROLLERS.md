# Game controllers, and the controls of a game

A game made here is played with keys, with a thumb on a touch screen, or with a game controller. What a controller's buttons
do, how it feels, and where the touch controls sit are part of the world and are designed in the studio: World settings,
Controls in play, **Design the controls**. The code is `engine/pads.js` (no page needed, tested in Node), `engine/input.js`
(reads a controller each frame through it) and `studio/padui.js` (the designer).

## USB or Bluetooth

Either, and the page cannot tell which. A controller reaches a page through the browser's Gamepad API once the system has it,
and it looks the same there however it is connected.

- **USB:** plug it in, then press any button on it. A browser shows a controller to a page only after a button is pressed.
- **Bluetooth:** pair it in the device's own Bluetooth settings first, then press any button on it. A page cannot pair a
  controller. Browsers do not let pages reach input devices over Bluetooth directly, on purpose.
- **Inside another page** (an artifact, an embed) a page may not be allowed to see controllers at all. The designer says so
  when that is the case. Opened in a tab of its own, it can.

## Three layers

**1. The device.** The browser hands over numbered buttons and axes. For a controller it knows, the numbers follow the
standard layout. For one it does not, they are the maker's own, and a map says which is which. A map is made by a lesson:
the designer asks for each control in turn ("Press the bottom one of the four buttons under your right thumb") and watches
what moves. It handles buttons numbered any way, triggers and d-pads that report as axes, a d-pad that reports as one "hat"
axis with eight values, and parts that never keep still, such as a gyroscope. A map belongs to a kind of controller in one
browser, so it is kept in the browser (`localStorage`, key `arcadia:pads`, under the maker's and product's numbers) and serves
every world.

**2. The game.** What each control does is the world's, in `settings.controls`:

| Setting | What it is | Usual |
|---|---|---|
| `A` `B` `X` `Y` `LB` `RB` `LT` `RT` `Back` `Start` `L3` `R3` | what the button does: `none`, `a` (the main button), `b`, `c`, `menu` (stop the game), `reset`, `go`, `stop` | A: a. B and X: b. Y: c. RT: go. LT: stop. Start: menu. Back: reset. The rest: none. |
| `sticks` | `usual` (left moves, right looks) or `swapped` | usual |
| `dpad` | the d-pad moves too | true |
| `dead` | how far a stick must be pushed before it counts, 0 to 0.6 | 0.18 |
| `look` | how fast the looking stick turns the view, 0.2 to 4 | 1 |
| `invert` | push up to look down | false |
| `rumble` | shake the controller when the player is hurt, strikes, wins or loses | true |
| `hand` | which thumb has the touch buttons: `right` or `left` | right |
| `touchSize` | how big the touch stick and buttons are, 0.7 to 1.6 | 1 |
| `stickX` `stickY` `padX` `padY` | where the touch stick rests and the buttons sit, as shares of the screen from its top left; -1 for the usual corner | -1 |

`a`, `b` and `c` are the game's three buttons. What they mean depends on the world: strike, jump, throw, brake
(`engine/play/controls.js`). `go` and `stop` add to the stick, which is what a car and an aeroplane read.
These are ordinary settings: they are changed through the same commands as everything else, Undo takes a change back, chat
can set them, and a published game carries them.

**3. A controller the browser does not show.** Where the browser has WebHID (Chrome and Edge on a desktop, not Safari, not
Firefox, not phones), the designer can ask for a controller directly and hear its raw reports. Nothing is known about the
layout of a controller heard this way, so it has to be taught. The lesson reads a report the way reports are built: one bit
alone is a button, a half-byte that takes a value for each direction is a d-pad, a whole byte moving is a stick or a trigger,
and a byte that changes all the time is a counter or a sensor and is ignored.

## The designer

- A drawn controller. Whatever is pressed lights, in the drawing and in the list of buttons, so a button can be found by
  pressing it.
- For each button, a choice of what it does, named for this world.
- Sticks swapped or not, dead zone, looking speed, looking turned round, rumble with a button to try it.
- Teach it this controller, and forget what was taught.
- A touch screen in small, with the stick and the buttons to drag to where they should rest, which thumb has the buttons, and
  a size.
- The keys, listed. They are the same in every world and cannot be changed yet.
- Back to the usual, in one step.

## Tested with, and not

`node tests/pads.test.mjs` teaches made-up controllers of each awkward kind and reads them back: one the browser knows, one
numbered its own way with triggers on axes and a hat, one with a gyroscope and a flickering button, one with a d-pad on two
axes, one heard as nine raw bytes, one whose sticks are sixteen bits wide. `tests/browser/controls_test.mjs` drives the
designer in a page with stand-ins in the shape the browser gives, including a stand-in for WebHID, and then plays with what
was designed.

**No real controller has been connected to any of this.** Not by USB, not by Bluetooth, not through WebHID. What a real
controller reports may differ from the stand-ins in ways not thought of here, most likely in what it does at rest and in how
WebHID reports are laid out. Rumble has been called on a stand-in and never felt.

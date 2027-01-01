# The studio's page

How the page of the studio is put together, part by part. Colours, type and sizes are in `studio/ui/tokens.css`; every component can be
seen in `design-system.html`.

## Notices

What just happened is said once, at the top of the view, and goes by itself. There is one component for all of it, in the studio, in a
game seen by itself and in play: `studio/ui/toasts.js`.

```js
toast('Saved as a file');                                      // a note, for as long as it takes to read
toast('The view is sharp again', 1800);                        // or for so many milliseconds
toast(error);                                                  // an Error: a fault, titled "Nothing was changed" unless another title is given
toast('Crate deleted', { undo: true });                        // with an Undo button, for as long as it is the last thing done
const t = toast('Making a material', { kind: 'busy', progress: 0.2 });
t.update({ progress: 0.6 });  t.done('Made');  t.fail('That is not a picture');  t.close();
```

| Setting | What it does |
|---|---|
| `kind` | `note`, `good`, `warn`, `bad` (stays 8 s, can be closed), `busy` (a spinner, and a bar if `progress` is given; stays until it is told how it ended) |
| `title`, `icon` | a line above the text; a name from `studio/ui/icons.js` |
| `action: { label, run }` | one button. The notice then stays at least 7 s |
| `undo` | `true`: the studio's Undo. A function: what gives it back |
| `id` | the one that is there under this id is changed, not joined by another |
| `sticky` | stays until it is closed |
| `count: false` | the same words again are not counted. (Otherwise the same words twice in a row become one, with ×2) |

At most three stand there on a phone and four on a computer, and never more than there is room for. The others wait their turn; a fault
does not wait behind a note.

### What is a notice, and what is not

| It says | So it is |
|---|---|
| something is done, or could not be done (saved, copied, added, deleted, refused) | a notice |
| something that was not asked for: the picture made simpler, a controller that came or went, a new release, saving that fails, changes brought in from elsewhere, Claude's answer while the chat is out of sight | a notice (`studio/notices.js`) |
| the offer of a lesson | a notice with Start, which stays |
| in a game: a thing taken that is wanted later, a checkpoint, a lap, a step of a quest done, a door that wants its key | a notice in the look of the game (`studio/notices.js`) |
| coins, hits, hearts, gates of a race | nothing: the chips say it |
| what somebody or something in a game says | speech: `#hudSay`, at the foot |
| the title of a game, how it ended | cards |
| a place that is arriving, or that waits to be fetched | a plate in the middle of the view, because it stands there instead of the picture |
| the picture has stopped | a plate, until it is no longer so |
| an error that belongs to a field or a button of a form (an address that is taken, somebody brought from a file, measuring) | a line beside it |
| what Claude says in the chat | the chat |

### Where they stand

In the middle column, in the first stretch from the bar down that is tall enough and has nothing in it (`studio/ui/toastroom.js`). In
play that is under the row of chips and what hangs from it, and above whoever is played. On a phone that lies on its side there may be
too little there; then it is under the player's feet, between the thumbs. The place is looked at again five times a second while any are there.

- Never over a card, a dialog, a lesson's bubble, a bench's bar, the stick or a button. A new thing that hangs over the view is added to the list `THINGS` in `toastroom.js`.
- A dialog covers the page: a notice stands above it, or beside it on a wide screen, or the dialog is made that much shorter meanwhile.
- A sheet pulled all the way up to the bar leaves no room: they then stand over its head.
- Something that covers the whole page for a while (a loading screen) carries the attribute `data-quiet`: notices wait, with their clocks stopped, until it is hidden or gone.
- In play, where the left thumb may land, a touch goes through a notice to the game; only its buttons are pressed.

### In play

A notice wears the look of the game's display: `.hud-toast` in `hud.css` for six of them, `toasts.css` for the console and the hairline
look. A few words are set in the look's display face, a sentence in the face it speaks in. A game tells little: one notice for one
moment, and nothing at its end, which the end card tells. The console look keeps its own list of steps done, so there steps are not told.

`engine/play/game.js` marks the words that are news and not speech (`hud().aside`: `'locked'` or `'checkpoint'`), so that a screen does not say them twice.

### Hands, keys, ears

- A flick up or sideways puts one away. A mouse over one, the focus in one or a finger on one stops all the clocks, and so does a page that is out of sight.
- They are the first thing in the page, so Tab from nowhere comes to their buttons. Escape closes the one that has the focus, and the focus goes back to where it was.
- In play a controller presses the newest button there is with one that the world leaves free (Back, usually); the button shows which.
- Two unseen lines are read out: `role="status"` for notes, `role="alert"` for warnings and faults. The notices themselves are not live, so nothing is read twice.
- They move by `transform` and `opacity` alone; with less motion asked for they only fade.

### Undo

A step can be taken back from its notice until something else is done; then the button goes, so that it is never for the wrong thing. A
world that takes the place of another (a template, a file, a project from the cloud) empties the list of steps: `swapped()` in
`studio/studio.js` keeps what was here until the next change, and Undo gives it back with its steps. That is offered where the world was
somebody's own: kept in this browser, or changed since.

### Tests

`tests/toasts.test.mjs` (Node: the row, limits, ids, counts, clocks, what is read out, where, and what a game tells, from worlds really
played) and the browser suite `toast` (desktop, `phone`, `side`). Tests of the page read `#toast`: an unseen element that carries the newest words, and
the class `on` while any notice is there. A script that takes pictures and hides `#toast` is shown no notices.

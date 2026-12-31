# Publishing: a whole game out of the studio

A world becomes a game that somebody else can play: a title card, the game, its end, and nothing of the studio to be seen. It is put together in the page itself, on a phone as well as on a computer, and handed over
as a file. Nothing is sent anywhere by the studio.

## In the studio

**Publish** is a button in the bar, and in the World menu. One sheet opens, with three short steps. A lesson goes through them once with whatever game is at hand: *A game goes out*, among the lessons in the World menu (`studio/learn.js`: `out`).

1. **The game.** Its name, one line about it, by whom, and the picture for its first card. The first picture is taken by itself, from the view the game has behind its title: a little way off, with whoever is played small in the place. "Take it again" steps
   out of the way so that the view can be turned by hand. The view it is then taken from is kept in the world (`camera.card`), and the game's title stands before that very view.
2. **Is it ready?** This runs by itself while the sheet is open, and can be stopped.
   - *Can it be finished?* The test player plays it to its end. A game it cannot win can still be published, and the sheet says where it got stuck.
   - *How much there is to fetch*, on a phone and on a computer. Every file the game needs is fetched and counted for this, so a file that is missing is found here and not by a player.
   - *On a phone*: triangles at once, pictures in memory and work per step, against what a phone is given ([PICTURE.md](PICTURE.md), [SEEING.md](SEEING.md)). Triangles are reckoned from what stands in the world; the pictures are counted.
   - *Whom it thanks*: the credits, written from what is in the game.
   - What is wrong with it, a line each, with a button that mends it or goes there.
3. **Where to?**

| Place | What you get | Then |
|---|---|---|
| Any web host | `<name>.zip`: a folder that runs as it is | Unpack it and put the folder up. Over https it can be installed. Once it has been opened, it plays without a network. |
| Its own page on claude.ai | `<name>-page.zip`, and a sentence to send with it | Give both to Claude in a chat. A page cannot publish another page, but Claude can: it makes an artifact of the files. Only you can see it until you share it. |
| An app | `<name>-app.zip`: the same game with projects for Electron, Tauri and Capacitor, set to its name, identifier, version and icon | On a computer, as `README.md` in it says. The shells have never been built here ([SHIPPING.md](SHIPPING.md)). |
| An address in Arcadia | Only where the page is connected to a server ([HOSTING.md](HOSTING.md)) | The Cloud part of the World menu. |

A chat with Claude takes 20 files a message, archives among them. How large a file may be depends on the account, and it can be as little as 30 MB
([Upload files to Claude](https://support.claude.com/en/articles/8241126-upload-files-to-claude)); a game that is larger can be had in parts of 25 MB, which are unpacked into one folder.

## What the player has

- **A title card**: the name, the line, who made it, how it is played with what they hold in their hands, and Play; behind it the game, seen from its own view ([engine/cardview.js](../engine/cardview.js)). Only controls that do something in this world are
  named. Where they have been before, Continue comes first, and New game beside it.
- **Their place, kept by itself** on their device, every twelve seconds, at each step of a quest and when the page is put away. One place for each game.
- **Settings** of their own: sound and music, how fine the picture is, how the camera turns and over which shoulder it looks, which side the stick is on, how large the words are. The same when the game is halted.
- **Credits**, with every line [ASSETS.md](ASSETS.md) asks for.
- **An end**: how it ended, what was done, and playing it again.

Full screen is offered only where the browser lets a page have it: not in Safari on an iPhone, and not where the page sits in a frame that forbids it.

## From the source, and through an agent

```
node tools/build_web.mjs out --game world.json            # a folder for any web host (a template's id will do too); out.zip gives an archive
node tools/build_web.mjs out --game world.json --app --identifier com.example.mygame
node tools/pack_page.mjs --game world.json out            # a page of its own for claude.ai: few files, the largest under 32 MB
```

`--title`, `--line`, `--by`, `--picture card.jpg`, `--track music.mp3` and `--version 1.0.0` say what the sheet asks. The MCP server does the same with `arcadia_publish_game`: it plays the game first, builds the folder or the archive, and answers
with the sizes, the list of files, the credits and what to do next ([MCP.md](MCP.md)). A page for claude.ai has its code in a handful of files where esbuild is at hand (`cd cloud && npm install`, or `ARCADIA_ESBUILD`), and in some
three hundred without it.

## What is in the folder

`index.html` is the studio's page with the studio put away; `world.json` is the game; `game.json` says what it is, how large, and which device asks for which file; `CREDITS.txt` is whom it thanks. `sw.js` keeps the page at the
first visit and everything else this device needs as soon as the game stands. A page for claude.ai has packs in place of single files ([engine/packs.js](../engine/packs.js)), no service worker, and three.js from cdn.jsdelivr.net;
`HOW-TO-PUBLISH.txt` tells Claude what to do with it. The code is the studio's and is only put away: whoever looks for it finds it.

## For whoever adds a behaviour or a kind

**To be kept**, a behaviour has a row under its own name in `KEEPS` ([engine/play/progress.js](../engine/play/progress.js)):

1. `mybehaviour: { keep: (T, G) => value, back: (T, value, G) => { ... } }`. `T` is the thing, `G` the game. The value is plain data, and small: what a new game could not work out by itself.
2. `keep` gives `undefined` when all is as it began. `back` is called on a new game that has not yet moved, and puts the thing as it was.
3. Is there nothing to keep? Then the row is a sentence that says why. A behaviour without a row fails `tests/keep.test.mjs`.
4. Something that belongs to the whole game and not to one thing asks for its own part: `G.keeper('name', { v: 1, keep, back, busy })`. Raise `v` when its form changes: an older part is then left out, and said to be. `busy` says "not just now".
5. `node tests/keep.test.mjs <template>` plays half-way, keeps, goes on in a new game and compares all that both know of every thing. What it names is what was forgotten.

**To be shipped**, a kind or a behaviour that fetches a file has a row in `PARTS` ([engine/ship.js](../engine/ship.js)):

6. `{ id, says: /which file names are its own/, of(U, add, { doc, man, read }) { add(path, who, pack); } }`.
7. `who` is any of `p` (a phone), `c` (a computer) and `s` (one without a graphics card). `pack` names what is fetched together.
8. What a world uses is said in `usesOf`, by names; `PARTS` turns the names into files. A name that is only in data, or put together in code, is not found by itself.
9. Ask for files with `patient()` from [engine/net.js](../engine/net.js), never with `fetch`: on claude.ai they lie in packs, and only `patient` looks there. Somebody to be thanked has a `credit` in the catalogue.
10. `node tests/ship.test.mjs <template>` plays it on three kinds of device with every file it asks for written down. It fails for one that is on no list, and when a tenth of the list is never asked for.

## How it is tried

`tests/ship.test.mjs` and `tests/keep.test.mjs` need no browser. The proof is `tests/browser/ship_test.mjs`: it publishes from the packed studio page in a window the size of a phone, unpacks the archive elsewhere, serves it with every other host
refused, plays it from its title to its end, leaves it in the middle and goes on, and plays it with the network gone. `tests/browser/page_proof.mjs` does the same for a page of its own on claude.ai: the folder must fit what an artifact may hold, and is
played from its title card to its end card. Why it was built this way: [ADR-021](adr/ADR-021-publishing.md).

At alpha 19 Kawabe went through both: 43.7 MB as an archive for a web host (302 files), 54 MB in 81 files as a page for claude.ai, of which a phone fetches 34 MB. The page was then put on claude.ai as an artifact of its own, as
`HOW-TO-PUBLISH.txt` says. In an emulation of the viewer, on a computer with no graphics card, its title card stood after seven seconds and Play started the game. On a phone, and in a person's hands, it has not been tried.

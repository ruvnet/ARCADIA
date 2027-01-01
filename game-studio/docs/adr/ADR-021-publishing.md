# ADR-021: A whole game out of the studio

Status: first round, 28 December 2026. Code: `engine/ship.js`, `engine/shipping.js`, `engine/zip.js`, `engine/ready.js`, `engine/play/progress.js`, `engine/play/deeds.js`, `studio/publish.js`, `studio/player.js`, `studio/saved.js`,
`studio/playset.js`, `tools/ship_game.mjs`, `tools/bundle.mjs`, `tools/mcp/publish.mjs`. How it is used is in [PUBLISHING.md](../PUBLISHING.md).

## Why

A game could be built as a page of its own by somebody with the source and a command line. Whoever makes a game on a phone, in the studio on claude.ai, has neither. The Publish button there was needed a server that does not run. And nothing as large as
Kawabe (376 things, 34 people, a quest of days) had gone through any of it. A finished game also wants what a world has not got: a title, a place that is kept, settings, credits, an end.

## What was decided

**What a world uses is said once.** Three places knew it before, each a little differently: the builder, the packer and the scene. Now `engine/ship.js` goes from the world and the catalogue to the list of files, and all ask there. A kind of thing that
comes as files is one row in a table. The table cannot be trusted by looking at it, so a test plays every template to its end on three kinds of device with every request written down, and compares.

**The page makes the game, not a server.** The files are fetched as the game itself would fetch them, and written into an archive piece by piece. An archive is made of the very pieces that were fetched, so a game of a hundred megabytes is never one array in a phone's
memory. The studio on claude.ai has its code bundled and its files in packs; `tools/pack_page.mjs` therefore writes down what a game is made with, and puts what a game needs and the studio does not (three.js, the shells of the apps, the page before the studio
was filled in) into a pack of its own, which is fetched when somebody publishes and not before.

**A game is the studio's page with the studio put away.** A second, smaller page for games was considered: it would open sooner, and it would be a second thing to keep right with every release. The studio's own code is a small part of what a game fetches.
What only the studio opens (the server's side, this step, the test player) is not taken along.

**Nothing is published by the studio itself.** A page on claude.ai cannot make another one. The sheet says so in a sentence, and gives the person a file and the words to send with it. The archive carries its own instructions for whoever opens it.

**Trying the game is part of publishing it, and never in the way of it.** The test player plays the world to its end with no screen while the sheet is open. What it cannot win may still be good, so it says what it found and lets go.

**Progress is many small parts, each with a version.** What was kept before belonged to one world as it was: change a door, and it was void. Now every behaviour gives and takes its own part of each thing, the whole carries the world's mark, and a world that has been
changed since keeps what still fits and says what does not. It is written in slices of two milliseconds; when something happens between two slices it begins again, so that a thing taken in between is never there twice.

**A game by itself is begun behind its title.** Its page has nothing else to do while somebody reads the card, so the world is put up at once, from where they had been, and stands still. Play has nothing to wait for.

**The title stands before the place, not before a figure.** The game's own camera is close behind whoever is played, and at a title that is a back, or in a new world a face, in the middle of a lawn. So the title has a view of its own, in this order: the one the
maker turned to when the picture for the card was taken; a baked place's own first camera; or the game's own, from twice as far off and lower, from behind, and from the side where nothing stands between. The picture that goes with the game is taken from there too.

## What was not done

- A game cannot be put on a store from here. The app projects are the shells of `platform/` with the game's names in them, and have never been built.
- An archive cannot be opened again in the studio as a world. Its `world.json` can: "Open a file" in the World menu.
- What a talk said, and a fight that is still going on, are not kept: the game waits until the fight is over.

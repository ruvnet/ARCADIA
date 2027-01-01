# Arcadia game studio

A 3D game studio in a web page. A game is one JSON document (a world): things, their settings and their behaviours, with a goal.
The studio edits it by hand or through chat with Claude, a fixed runtime plays it, and a server can keep and publish it. Drawn
with three.js on WebGPU (WebGL 2 where there is none), physics by Rapier, real-world models from NVIDIA's SimReady dataset,
people and places lifted from Kawabe.

## The models and pictures are not in the repository

`assets/` here holds only the catalogue, the material blocks and the licences. The rest (models, surfaces, baked places, people: about 275 MB) is kept
apart, in *Arcadia assets.zip*: it unpacks into a folder called `arcadia`. Put what is in
that folder in here and the studio opens. Without it the studio does not open, and most of the tests need it too.

## Run it

Serve this folder with any static server and open `studio.html`:

```
python3 -m http.server 8000        # then http://127.0.0.1:8000/studio.html
```

Nothing is installed and nothing is built: the page loads three.js and Rapier from `vendor/`. The only thing it asks of another
host is its fonts, and it does without them.

Useful on the address: `?q=low|medium|high|ultra` (how fine a picture), `?gl` (force WebGL 2), `?game=dash` (a template as a game
by itself), `?forms=binary` (baked places from GLB and KTX2 instead of the text forms), `?cloud=http://127.0.0.1:8787` (the local
server; believed only on a developer's own machine, see `docs/HOSTING.md`).

When something will not load, the World menu ends with **This page**: the release, what it is drawing with, what it holds and
the last things that went wrong, with a button that copies it.

## A game out of the studio

**Publish**, in the bar, makes the world that is open into a game of its own: a file for any web host, for a page on claude.ai, or for an app. The same from here: `node tools/build_web.mjs out --game world.json`.
`docs/PUBLISHING.md` has the whole of it.

## Music, and games made of it

**Sound**, among the world's settings, is a style that writes itself, a track of your own, or music written down as notes: brought in from a MIDI file (Pulse Studio saves them),
written down from a style, or written by hand on a grid of squares. A part of it can come and go with the game. A game can count its beat, things can move with it, and with the goal
`song` the score is the level: *Festival night* is played by striking a drum in time. `docs/MUSIC.md` has the whole of it.

## What is where

| Folder | What it holds |
|---|---|
| `engine/` | The runtime: the world file and its commands (`world.js`), drawing (`render/`), physics, input, people (`figure/`, `character/`), animals (`animal/`), the modeler (`model/`), sound (`audio/`), learning (`mind/`), and the game itself (`play/`). |
| `studio/` | The editor: the page's panels, chat, lessons, the game seen by itself, the cloud's side of the page. |
| `games/` | The templates. Each is built through the same commands a person or chat would use. |
| `assets/` | Models (mesh packs, textures, pictures), surfaces things can be made of (`materials/`), baked places (`sets/`), heroes, and `manifest.json`, the catalogue. |
| `tools/` | Builders (`build_web.mjs`), checks (`syntax.mjs`, `pack_check.mjs`), bots that play the games (`bots.mjs`, `playtest.mjs`), the asset pipeline (`pipeline/`), the alley's bake (`alley/`), and the writers of `docs/ASSETS.md` and `docs/WORLD.md`. |
| `tools/pbr/` | A picture of a surface made into a material for the library (`docs/MATERIALS.md`). Needs Python with numpy and opencv. |
| `tools/people/`, `tools/mocap/` | A figure from a generator put on the skeleton everybody shares, and moves taken from a phone's clips (`docs/PEOPLE.md`, `tools/mocap/README.md`). |
| `tools/animals/` | An animal from a generator put on the four-legged skeleton, with the back worked out that its saddle hid (`docs/ANIMALS.md`). |
| `tools/mcp/` | The MCP server: an agent starts, changes, checks, plays, saves and builds worlds through it, over stdio (`stdio.mjs`) or HTTP (`http.mjs`). `docs/MCP.md` says how to connect it and lists every tool, resource and prompt. |
| `tests/` | Engine tests that run in Node with no screen; `tests/browser/` holds the suites that drive a real page. |
| `cloud/` | The multi-tenant server: one Cloudflare Worker, Durable Objects, D1, R2, KV. Local only; nothing is deployed. |
| `platform/` | The installable web build's manifest and service worker, and first-draft shells for Electron, Tauri and Capacitor. |
| `docs/` | `WORLD.md` (the world file in full), `MATERIALS.md` (what things are made of), `adr/ADR-004-surfaces.md` (how deep they look, and why it is done so), `ASSETS.md` (every model and its source), `SHIPPING.md`, `HOSTING.md`, `ALLEY_BUILD.md` with `ADR-001.txt` and the brief it answers (`ALLEY_PROMPT.md`), `HERO.md`, `PEOPLE.md` (people who come as files, and moves that come from film), `ANIMALS.md` (the horse: its paces, riding it, and what the next animal needs), `PICTURE.md` (what each kind of device is drawn with, and what was measured), `LAND.md` (land carved as if by water, waves, and what floats on them), `SURF.md` (waves that break, and surfing them), `CONTROLLERS.md` (game controllers by USB or Bluetooth, and the controls of a game), and `CHANGES.md` (what each release added), `GRASS.md` (a meadow of real blades, its brush, and the tour that judges what grows), `VILLAGE.md` (people with a day of their own, a year that turns, and a story one can leave and go on with). |

## Check it

```
node tools/syntax.mjs                                   # every module parses, every import exists
for f in tests/*.test.mjs; do node "$f" || break; done  # the engine tests
node tools/playtest.mjs hamlet                          # a bot plays a template through with no screen
node tests/mcp.test.mjs                                 # the MCP server alone, end to end over stdio and HTTP (docs/MCP.md)
cd cloud && npm install && npm test                     # the server's tests, in the local Workers runtime
```

The browser suites need `puppeteer-core` and a Chrome with WebGPU: see `tests/browser/README.md`.

## Build it

```
node tools/build_web.mjs                    # dist/web: the whole studio, installable, offline
node tools/build_web.mjs --game world.json  # dist/game: one game by itself, with only what it uses
```

`docs/SHIPPING.md` says what each build holds and what has and has not been tried. The desktop and phone shells are written and
have never been built.

## What has not been tried

(Where the whole of it stands, what waits for a decision and what was begun and not finished: `docs/HANDOVER.md`.)

Said plainly, because it matters: no real graphics card (everything was drawn by a software renderer, which is also why the
page's handling of a computer with no graphics card is the best-tested path it has: `docs/PICTURE.md`), no real phone, no
browser other than headless Chrome, no deployment to Cloudflare, no native build, and no sound heard by anyone (it is measured).
Chat and the people who answer have been tested against a stand-in for Claude that keeps to the documented interface.

## Whose work this stands on

- Models: NVIDIA SimReady Assets (`nvidia/simready-assets` on Hugging Face), © NVIDIA Corporation, CC BY 4.0. Converted and
  simplified; `docs/ASSETS.md` lists each one. The attribution in `assets/manifest.json` goes with any game made from them.
- three.js (MIT) and Rapier by Dimforge (Apache 2.0), each under `vendor/` with its licence.
- ruv-FANN's WebAssembly build (`vendor/ruv-fann`, with its licence), for the car that learns.
- People's motion, plants and the hamlet's buildings: from Kawabe.

Arcadia's own code carries no licence file yet: that choice is its owner's.

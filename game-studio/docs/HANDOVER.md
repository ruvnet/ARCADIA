# Where Arcadia stands

Written at the end of the 72 hours the mission was given (26 to 29 December 2026), for whoever takes it from here.
What changed, release by release, is in `CHANGES.md`. Why things are as they are is in `adr/`.

## What there is

- **The studio**, alpha 19.5: a game is a world file (`arcadia.world/1`) that the studio, the chat, a program (MCP) and a person
  all change through the same commands, with undo. Thirty-seven templates to start from, nine lessons, a modeler, a character
  designer, a controls designer, a score and a sheet to write music on, and Publish, which sends a finished game out as a folder
  for any web host, a page of its own, or an app project.
- **A surf game in seven places** (`docs/SURF.md`): waves that curl and break, tricks, combinations, a ski to be towed by and one
  to ride, dolphins, a whale, birds, others in the water. Each place has five goals that are kept between visits, keeps one's best, and
  leads on to the next; they have a tab of their own in the welcome. On the long board of Last light one walks to the nose
  (hang five, hang ten), and flying through the birds is something one can go for. It was filmed and read frame by frame before alpha 19.4 changed it
  (`docs/adr/ADR-028-goals-for-a-place.md`, `ADR-029-the-nose-of-a-long-board.md`).
- **The engine**: three.js 0.187 on WebGPU with a WebGL 2 fallback and a path for computers with no graphics card; Rapier or
  Jolt; land carved by erosion, a sea with waves that things ride and that break, grown trees and grass, weather, particles,
  people, animals, buildings raised by rules; a quality that follows the machine.
- **A back end for many tenants on Cloudflare** (`cloud/`): sign-in, saving, assets, publishing to an address, a chat proxy with a
  daily allowance, a proxy for Pulse, rooms for more than one player. It runs on a developer's machine. **Nothing is deployed.**
- **App projects** (`platform/`): the installable web build, and projects for Tauri (Mac, Windows, Linux), Capacitor (iOS,
  Android) and Electron. The web build is checked. **The others have never been built**: they need their toolchains and their
  owner's signing accounts.
- **An MCP server** (`tools/mcp/`): every command, resource and prompt of the studio for a program. Tested against its own client;
  never used with a real one.

## How to check it

`README.md` says how to run it and how to run the checks: `node tests/<name>.test.mjs` for each of the Node suites, and
`tests/browser/` for the suites that use the page as a person would. All of them were passing at the last release.

## What has never been tried

- A real graphics card. Every picture was drawn by a processor standing in for one. What is known is what is drawn, not how
  long it takes: above all the second picture that water mirrors things with (ADR-027), the breaking waves, and grass at High.
- A real phone, a real thumb, Safari, Firefox. Phones were a phone-sized window in headless Chrome, with touch events.
- A real controller, a real loudspeaker, real ears. Sound is measured, never heard; the delay found by tapping was checked with
  taps that were faked.
- Cloudflare itself, the native shells, the desktop-app install, a real MCP client, and the real page host for a published game
  (seen only through a stand-in for it).
- Chat and the people who answer, against Claude itself: they were tested against a stand-in that keeps to the documented
  interface.

## What waits for its owner

Each of these is a decision or a deed that was not the builder's to take.

- Deploying the back end to a Cloudflare account, with its hostnames and its way of signing in.
- Signing and building the apps.
- Whether a published game's page may ask Claude for what its people say (it counts against the usage of whoever plays).
- Connecting Pulse's signed-in tools, through the back end, with a secret kept there.
- Pushing the source anywhere.
- More generated models, and renting a graphics card to measure on: each had a budget, and both are all but spent.
- Whether ruv-FANN's WebAssembly goes into the page that is the studio artifact. The standalone build uses it; in that page a
  Mind learns on a plain JavaScript twin, because the WebAssembly is a binary nobody here could read before sending it there.

## Begun and not finished

- What keeps the page's memory after each world visited (the reason a phone may stall after several). One holder was found and
  mended in alpha 19.3: a world that had gone was held until ninety more frames were drawn (`docs/PICTURE.md` has the numbers:
  83 MB less after two worlds). What is left to look at is named there. Whether a real phone now gets through its worlds is not known.
- The flat with fights in turns: built and played; its picture in the style that was asked for is not.
- Kawabe as a whole game: published from the studio; its water garden is not rebuilt in it.
- Of the water work (ADR-027): a second swell across the first, and a place built to show all of it.
- The second parts named along the way: an ocean by Fourier transform, a path tracer in Rust and WebAssembly, a pack of skills for
  agents, a door for `.glb` files, a `.pulse` project read directly, search over assets, and memory for a game's people that outlasts
  one game.

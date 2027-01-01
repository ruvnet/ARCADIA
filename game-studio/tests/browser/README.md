# The browser suites

These open the studio page in headless Chrome and use it as a person would: real mouse, touch and keyboard events, real pages,
real frames. Each prints a line for every check and ends with `N passed, M failed` and whatever the page logged.

```
cd tests/browser && npm install          # puppeteer-core; it drives a Chrome you already have
CHROME=/path/to/chrome node studio_test.mjs /tmp/out            # one suite, desktop size
CHROME=/path/to/chrome node studio_test.mjs /tmp/out phone      # the same on a phone's screen, by touch
./run_some.sh mytag studio studio_phone game                    # some, one after another -> /tmp/mytag/summary.txt
./run_all2.sh mytag                                             # all of them
```

`ROOT` is the tree to test (default: this repository). `Q='&gl'` runs the page on WebGL 2 instead of WebGPU. `CHROME` is the
browser (default `/usr/bin/google-chrome`). The two `cloud` suites need the local server: `cd cloud && npm run dev`.

| Suite | What it walks through |
|---|---|
| `studio` | The editor: handles, the scene list, the inspector, the shelf, undo, play and stop. |
| `chat` | Chat that edits the world, against a stand-in for Claude that keeps to the documented interface. |
| `game` | Every template played in the page; behaviours, goals, the HUD. |
| `model`, `char` | The modeler and the character designer. |
| `sound`, `audio` | The Sound section, and what is actually played (measured, not heard). |
| `score` | Music written down, on a phone held upright: a style written down, a MIDI file brought in and saved, parts changed and undone, the beat a game counts, the ring on the button; and a part told when it plays, silent in the game while what it waits for does not hold and heard in the studio all the same. |
| `beats` | Music written by hand, on a phone held upright and on a computer: begun from nothing, squares tapped by a real thumb or click, undone, a bar made as the one before, the tune's rows, a bar added, the tempo, Listen; and what was written played as a game. |
| `taps` | Festival night, a song to tap along with, on a phone held upright and on a computer: the track under the chips and the two pads in place of the usual buttons, notes struck by stand-in hands as they are due, a real thumb and a real click on a pad, notes let by. The page is given no sound, so that the game counts the beat itself: stepped at this machine's pace it could not keep up with a loudspeaker. Then the card as a player sees it: finding how late the sound comes by tapping with a click (a sound of its own is given, since the page has none), what is found being set and said, and the click stopping when the card is left. |
| `tow` | Thunder bank on a phone held sideways: the ski beside whoever waits, the rope taken with a thumb, the ring that closes, let go, the wave ridden, and the ski beside them again. |
| `ski` | Spray cove on a phone held sideways: seated on a ski while the world is edited; in play the view from behind, the thumb that steers and sets the pace, Hop held and let go, a 360, a backflip and a barrel roll by real touches, the fall for coming down with the feet off, and the test player winning the session. |
| `learn`, `lessons` | The welcome and every lesson, walked to the end. |
| `out` | The lesson “A game goes out”, on a phone held upright or on a computer: refused where there is no game to send out; then Publish gone through by pressing what the lesson points at, from the first card to the folder that is made. |
| `cycleb` | The ring, the settlement and the car that learns. |
| `player` | A game seen by itself: the card, the menu, the end. |
| `surf` | First light, the surfing game, once through on a phone held sideways: its card, the wave in the inspector, a wave by two thumbs, a fall and out again, the end, once more; then a wave with keys and one with a controller. |
| `shelf` | The Add shelf and its search; shelves that hold; leaving a world lets its models go. |
| `talk` | People who answer, and The gatekeeper, against a stand-in for Claude. |
| `pad` | A gamepad, as a stand-in in the shape browsers give. |
| `controls` | The controls designer: a controller the browser knows, one taught by pressing what is asked for, one heard as raw bytes through a stand-in for WebHID, the touch controls dragged into place; then played with. |
| `overlook` | The overlook and creative styles: the land beyond the edge, three people in robes, the inspector's Style row, each style measured from what is drawn, figures on twos, and a cloak in the wind. |
| `alley` | A place that arrives as files: counted in, a lost request asked for again, a missing file named, a visit cut short. |
| `setoff` | One thing setting off another: Lock and key in the editor and played through; a hidden thing is no unseen wall. |
| `rules` | Rules on a clock and on a count: a timer and a counter in the inspector, The long night played wave by wave. |
| `soft` | A computer with no graphics card, which the machine these were written on is: found out unasked, drawn coarse while anything moves and sharp once still, the game at its own speed. The real loop runs. |
| `motion` | How things come and go, with motion on: the loading screen, dialogs arriving and leaving, a game's cards; and that none of it moves when less motion is asked for or the page is held still. The real loop runs. |
| `toast` | Notices: each kind in the editor and in play in every look, what they keep clear of (the bar, a dialog, a lesson, chips, the stick, whoever is played), a flick, Undo, five at once, less motion. `phone`, and `side` for a phone on its side. |
| `sky` | The air and the clouds: as bright as before at noon, a storm that is dark, what stands in front hiding what is behind, nothing boiling, nothing left behind after twenty changes, the inspector’s two rows, pictures. `phone` and `soft` (no graphics card) as its parts. |
| `cloud` | The studio with the server: sign in, save, two devices, publish, chat through the server, Pulse. |
| `grass` | Grass as blades: the brush with a real mouse or finger, feet, each switch, the card's own blades beside the plain sums, The high pasture. |
| `export` | `tools/build_web.mjs --game`: one game by itself as a folder. |
| `ship` | The proof that a whole game leaves the studio (`docs/PUBLISHING.md`): Kawabe, Dockside dash and a world made from nothing are published from the packed studio page in a window the size of a phone, unpacked elsewhere, served with every other host refused, played to their end by the test player, left in the middle and gone on with, and played with the network gone. Long: name one to play only that (`node ship_test.mjs /tmp/out nothing`). Needs esbuild (`ARCADIA_ESBUILD`). |
| `page_proof.mjs` | The same proof for a page of its own on claude.ai (`node page_proof.mjs <out> [template]`): `tools/pack_page.mjs --game` makes the folder, which must fit what an artifact may hold; it is served with every other host refused, opened in a window the size of a phone, and played from its title card to its end card by the test player. |
| `pwa` | The whole installable build, offline (`node pwa_test.mjs dist/web`). |
| `loading` | The screen before a world and before a game: up at once, saying what is being done, a gauge that never goes back, and Back to building. Prints how long the page was held, and by what. |
| `steady` | A game that stops dead: the plate that says so, the safer way of drawing next time, the choice in the World menu. It asks for pictures at a screen's beat, which nothing else holds this browser to (the file says why). |
| `fight`, `turns` | Fights with hands and feet, the traveller in a baked place; fights played in turns. |
| `quality` | Every tier drawn, from the plainest to ultra, and the cameras. |
| `land`, `mat` | Carved land, its skin, water and weather; the materials, each drawn and measured. |
| `water` | Water that mirrors what stands in it, wets it and breaks on it, on The strait. Plain (WebGL 2, low): no second picture; things wet as high as the sea goes; rocks struck about once a wave, gates and posts left alone; each switch. With `gpu` as its second word (WebGPU, high; needs a browser that has it): the second picture is drawn, holds the land and the pier, and the water finds them in it; off by its switch and at Medium; pictures of the pier, the boats, a calm, a rock being struck. |
| `jolt` | The second physics: a world put up on it, played, left, and nothing kept. |
| `grow`, `build`, `horse`, `far` | Trees that are grown and their bench; houses and streets by rules; the horse; many things far off drawn as few. |

## What to know before trusting them

They were written and only ever run on one machine: two CPU cores, no graphics card, Chrome drawing WebGPU in software
(`--use-webgpu-adapter=swiftshader`). The page is opened with `?still` (its draw loop stopped) and stepped by the test, so a
suite takes minutes there. On a machine with a real graphics card the flags in each file's `puppeteer.launch` line will want
changing, and nothing here has been tried that way.

`gpu.sh` is a lock: one browser at a time, because two software renderers side by side ran that machine out of memory.

`thumbs.mjs`, `world_thumbs.mjs` and `views.mjs` take pictures with the engine (the shelf's, the templates', any view).
`card_try.mjs <out> <template> '<views as JSON>'` draws a template from views given by hand: to choose the view behind a game's title card
(`settings.camera.card`) and its wide picture for the loading screen.
`surf_play.mjs` lets the robot play a surf place in a real page and takes a picture at each moment it is given (`PAGES=1`: the whole page, with what the game writes over the picture); with moments a fifth of a second apart it is a film to read frame by frame, which `tools/surf/strip.py` lays out in rows (that is how alpha 19.4 found what to change in the surf game: `docs/adr/ADR-028-goals-for-a-place.md`). `next_look.mjs` asks for the place after First light on a page that runs by itself, and waits for it to be in play.

`mem_world.mjs` and `mem_tour.mjs` measure the browser's memory as worlds are opened and left. `heap_snap.mjs` opens a few worlds, goes back to the bare slab and has the browser write down everything the page still holds; `heap_read.mjs` reads that and says which buffers are the large ones and who holds each (that is how alpha 19.3 found what kept a world that had gone: `docs/PICTURE.md`).

## The tour

`tour.mjs <outDir> <world> [weathers] [tier]` is a judge for everything that grows: one fixed walk through a world that measures flicker, jumps, roots, lines, things that
vanish with distance and stretched pictures, and says where each is (`docs/GRASS.md`). `tour_proof.sh <outDir>` puts four faults in on purpose and shows that each is found.
With no card it takes fewer pictures of each stretch (`soft` in the file), and says nothing about time.
`tour_all.sh <outDir> [world]` starts all of it at once on a machine with a card: every weather, phone and computer, and the faults.

What is too much (`LIMIT` in the file): flicker, a turn of a hundredth of a degree changes the picture by as much as a shift of 0.35 of a point would (the turn itself is 0.09, and with no
smoothing of edges that is what remains; through the longer lens of the zoom the same turn is 0.15 and more, so there it is the harder test), or 40 points in ten thousand become what nothing beside them was; jumps, three times the usual change and 0.45 of 255; a plant that covers less than
55% or more than 160% of what it should by its distance; a step of colour across the land 7 of 255 beyond what is usual round about.

## Measuring

`bench.mjs` times a frame honestly on a software renderer (it makes each frame by hand and waits until the renderer says it is
done), per world, tier and size. `soft_parts.mjs` takes each group of meshes out in turn to show where a frame goes.

`cpu_bench.mjs` says what one picture on a phone costs a processor, and which surfaces it goes on; `glmem.mjs` counts what a phone holds on its graphics card, world after world
(`docs/PICTURE.md` has both tables). `boot_all.mjs <outDir>` opens and plays every world in one page and leaves a picture of each; with `PAGE=index.html IDS_FROM=<tree>` and a folder
made by `tools/pack_page.mjs --local-three` as `ROOT` it does so in the page as it is on claude.ai, and names every file that was asked for and not there.

`sky_speed.mjs` is for a machine with a card: `node sky_speed.mjs <tree> <out> 1920x1080` draws one village under each kind of sky, at each tier,
as fast as the card takes the frames, and with WebGPU says what each pass took by the card's own clock. It leaves a picture of each.
`docs/PICTURE.md` has what they found.

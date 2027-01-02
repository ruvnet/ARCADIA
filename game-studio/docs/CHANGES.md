# What each release added

Newest first. These are the notes written as the work went, release by release, in the words they were reported in.
Figures such as "714 browser checks" are counts of the checks in `tests/` and `tests/browser/` that passed on that release.

## Alpha 36: land without an end

_2027-01-02_

- Landscapes, a room of the studio: mountains, valleys, rivers that run downhill, lakes, ponds, coasts and seas, with meadow, forest, pines, jungle, bamboo, blossom, marsh, moor, savanna, dunes, alpine pasture and snow.
- Say what it should be and Claude shapes it, or use the sliders, or draw on the land or the map: raise a mountain, draw a river, brush in a wood. Every stroke can be taken back.
- Look round, walk, fly, see the map; film it; take it out as a 16-bit height map or to Blender with all its trees.
- Play in it: one button makes it a world in the studio with somebody to walk in it. Mountain lakes are swum in, crates float there, and a river carries them off.
- The land is a few hundred bytes in the world's file, and the same on every machine.
- Three new trees: palm, acacia, and a broad-leaved plant for the jungle floor. Larger boulders are rounder.
- For Claude and other agents: five landscape tools in the MCP server, which now has 64.
- Mended: the web build left out the files of the Water Lab.
- Flying fast, the longest wait in a frame went from 57 to 21 ms, drawn in software. Not tried by me on a real phone, a graphics card or Safari.
- Checked: 107 Node suites, and nine browser suites on phone and desktop sizes, two of them on the packed page.

## Alpha 35: the Water Lab

_2027-01-01_

- A lab for water, in the studio and as a page of its own: an open sea, a breaking wave and a wave tank, with boats, ducks, buoys and stones to put in.
- It measures what it makes: wave height, length, period and spectrum at a pole, saved as a table.
- Films of it in 720p to 4K, upright or wide, made in the page and saved as MP4. A whole picture at a time, so a slow machine makes the same film.
- Use this water, or this wave: one button puts it in the game that is open, and Undo takes it out.
- For Claude and other agents: water tools, guides and pictures in the MCP server, which now has 59 tools.
- Blender without a window: the same water as a mesh that moves, drawn with Cycles, by a script or by a tool.
- Rooms: larger tools open over the studio and hand back what was made in them. The landscape generator will be the next.
- Not tried by me on a real phone, a graphics card or Safari.
- Checked: 106 Node suites, and ten browser suites on phone and desktop sizes, one of them on the packed page.

## Alpha 34: the sea that wind raises

_2027-01-01_

- After the methods of NVIDIA WaveWorks (MIT), written again for a page: some 2,300 waves raised by a wind over open water, with a swell through them, where there were ten.
- Held against NVIDIA's own library, built here: the same heights to within half a millimetre on waves of 1.8 m.
- Foam stays where a crest has broken, and dies away. Far water shines by what its waves really do.
- Boats, swimmers and what falls in make real waves. A boat's wake opens 20 degrees to either side, where the book says 19.5.
- A new world, Lifeboat: a gale, a ship on the rocks, five rafts to bring home. The strait, Island rings, Dockside dash, Quayside circuit and One breath have the new sea too.
- Three new seas in the studio: Long swell, Open sea, Gale. Worlds that exist keep the sea they have.
- Mended: on graphics cards that allow only 16 pictures a surface, carved land was not drawn at High.
- Drawn in software, a picture takes 17 to 24 % longer at a phone's settings. Not tried by me on a real phone, a graphics card or Safari.
- Checked: 103 Node suites and 20 browser suites, and three worlds played from the packed page.

## Alpha 33: hair from a model, and living eyes

_2027-01-01_

- Hair from a model: a 3D model of a head lends its hair to somebody lifelike. Strands are grown through it by mesh-2-hair (MIT), gathered into at most 600 locks and laid on the character's own head; dyed, cut, waved and worn under a hat like any other. About 24 KB, kept with the world.
- All its strands can be saved for Unreal (.abc) and Blender (.obj).
- Eyes have depth, a glint and pupils that widen in the dark; they hold, glance, blink, and come back to you. Light comes through ears, and skin has pores from near. After ideas of charbaby (MIT).
- Mended: the back of every head was bald under short hair. On a phone a sheet lay over the face one was working on.
- charbaby's own work, a head from photographs, needs Blender and a CUDA card, and was not brought over.
- Not tried by me on a real phone, a graphics card or Safari.
- Checked: all 102 test files with no screen, twenty-four page checks on phone and desktop sizes, and the packed page itself.

## Alpha 32: together, and under water

_2027-01-01_

- Playing together: others who have the page open are seen in your game, walking, on a board, under a wing, swimming, or as the ghost of a car. A word for a game, a list to join from, a count to start at once, and eight things to say.
- Each page keeps its own game: nobody can push, strike or stop another. A game you publish has it on its own card, where its page has the capability "room".
- One breath: a reef to swim and dive on, with nine pearls, corals, kelp, shoals, turtles, manta rays and jellyfish. Each pearl lets you stay under longer.
- For building: the behaviour Swims, a land with a reef, and a shelf Under water. The chat knows them.
- Tried between two pages of one browser. Not tried by me with two people on claude.ai, on a real phone, a graphics card or Safari.
- Checked here: every Node suite, twenty-five page checks in a processor-drawn browser (one of them on High did not finish in its time), and the packed page by itself.

## Alpha 31: down a mountain, and under a wing

_2027-01-01_

- First chair: a snowboard run with kickers, rails, turns, grabs and flips that are named and add up, and two riders who ride on their own.
- Let go: the slope comes loose behind you, and an avalanche follows you down.
- Leaf fall: hang under a wing off an autumn mountain. Where leaves turn in the air it rises, and carries you up to stars higher than where you began.
- For building: a land made for riding, kickers, rails, an arch, loose snow and warm air on the shelf, and the behaviours Snowboards and Wing. The chat knows them.
- Not tried by me on a real phone, a graphics card or Safari, and I cannot hear the board.
- Checked here: every Node suite (the whole list, with its complaints mended and run again), a list of page checks in a processor-drawn browser, and the packed page by itself.

## Alpha 30: a world that learns its own light

_2027-01-01_

- Press one button and in about half a minute a world knows its light: darker under eaves and in corners, colour thrown back by walls, at every hour of the day.
- Every standing lamp too, with the shadows of what stands in its way. The hamlet lights 131 lamps at night with no lights of their own, on a phone as well.
- What it learnt is a small network of 14 KB, kept with the world. 23 demos bring theirs.
- Mended: a pond could leave a hole in the ground of the next world.
- On this computer's processor a picture takes about a fifth to a quarter longer. Not tried on a real phone, a graphics card or Safari by me.
- Checked: every test with no screen, 20 browser runs on phone and desktop sizes, and the packed page itself.

## Alpha 29: animals, and the shape of a fight

_2026-12-31_

- Eighteen kinds of animals from the Kawabe game live in 33 demos: deer, foxes, hares, boar, monkeys, sheep, cows, a dog and a cat, cranes, gulls, an eagle and more. Shy ones run, a dog comes to you, birds fly up and settle again. None can be hurt.
- They are on the shelf for any world, and a country laid round a world brings its own, by the season.
- Fights have a balance that can be broken. Turn a few blows and the next one finishes it. Foes take turns instead of coming all at once, a glint warns of every blow, and time slows for an instant.
- Court walls with tiled roofs and real gate doors stand where there were bare grey slabs.
- Not tried on a real phone, a graphics card or Safari by me.
- Checks: every demo played to its end by a player made of code (45 of 45), 19 runs in a browser at four screen sizes, and five more on the packed studio.

## Alpha 28: a country round every world

_2026-12-31_

- Measured against the Kawabe game side by side, and brought up to it: soft air, mountains on the horizon, woods in layers, bushes and ferns where they begin, flowers, and ways worn through the grass.
- One button lays it round any world, in spring, summer, autumn or winter. Claude in the chat can do it too, and so can a program through MCP. One step of undo takes it back.
- 21 demos and the hamlet stand in such a country now, and every one that can be won still can be.
- Nights: every lit window and lantern lights the ground before it, also on a phone, and eyes get used to the dark.
- Not tried on a real phone, a graphics card or Safari by me.
- Checks: every demo played to its end by a player made of code (45 of 45), 25 runs in a browser at four screen sizes, and six more on the packed studio.
- Alpha 28.1: an empty world opened after a night is no longer white.

## Alpha 27: ground that gives way

_2026-12-31_

- Snow, sand, clay and mud keep footprints, the ruts of wheels and the shapes of what falls. Snow fills up again while it snows, sand slides back, clay keeps every mark.
- A cloth can be laid over whatever stands somewhere. It settles by itself, keeps its folds, and is laid again when the thing under it moves.
- The camera can be less than perfect: old glass, the red glow of film, and a hand that is never quite still.
- The light in the window: a house on a winter’s night, five logs to bring in through the snow, and a van that can be driven.
- Found on the way: the new game could not be won, because its goal was a hidden thing and hidden things take no part in play. A player made of code found that out. Its lamps burned out the snow beside them; calmed.
- Of the two checks of the tree grower that failed on an upright phone, one was the check’s own camera, too near to see all three trees. Another shows now: with the wind set to none, a picture of the tree still changes a little. Not yet found; alpha 26 does it too.
- Checked: 18 browser runs and 17 suites without a page on the final code, six runs on the packed page.

## The source is on GitHub

_2026-12-31_

- Pushed to ruvnet/arcadia, branch arcadia-game-studio, folder game-studio: alpha 26 without its models and pictures. The Rust engine there and the main branch are as they were.

## Alpha 26: EZ-Tree, and things from outside

_2026-12-31_

- Trees can be grown by EZ-Tree’s numbers: its sixteen trees come out limb for limb as the original grows them, and files saved at eztree.dev open. Bark, leaves, wind and seasons are ours.
- The arboretum shows all sixteen in a park; each has a post that says which numbers make it what it is.
- Surfaces, things and skies come in from Poly Haven or from files. A studio you host yourself shows its whole shelf; on claude.ai, where a page may not fetch from other sites, you download there and open the file here.
- Any .glb or .gltf of something that stands still becomes a thing of the world: thinned, with small pictures and a shape the physics knows, and kept in the world itself.
- A photographed sky (.hdr) lights the world. Its sun is taken out of the picture and shines by itself, so that it throws shadows.
- Found on the way: moving one of the new sliders changed the numbers but not the tree; the side rail said People while a tree was on the bench; a game made for claude.ai carried the code of all forty demo worlds and was three files over the limit. All mended.
- Checked: 24 browser runs while it was made, 14 on the final code and nine on the packed page, and the suites without a page. Two checks of the tree grower fail on an upright phone only; they fail in alpha 25 as well, and are to be mended. The long check of materials on the finest setting did not end in its time after 26 good checks.
- Afterwards the long check of materials ended on a phone’s size: 29 of 29.

## Alpha 25: worlds of maths, materials of blocks

_2026-12-31_

- A shape can be written as a page of maths, a line for each shape: joined, cut, melted, twisted, repeated for ever, every copy different. The ground one walks on, the picture and the shadow all come from that page.
- Two worlds are made that way: Driftstone, five islands in the air, and The hall without end, fifteen lines long.
- The page has an editor with a cheat sheet, ready pages and a starter prompt; Claude and MCP clients write it too.
- A material can be put together from blocks: cards with a picture of what each gives, and lines between them, by touch or by mouse. The 376 blocks are Material Maker’s (MIT), and its files open here.
- The sample room shows twelve materials of our own made so. The world holds no picture of them, only their graphs, two kilobytes each.
- Found on the way: both worlds of maths were won after two stars, since a star counts ten; one star lay on top of an arch where nobody could reach it; far trees laid their shade on empty air. All mended, and a test player now plays both to the end.
- Checked in Chrome at three sizes: blocks 24 of 24 at each, maths 17 of 17 at each, the tabs, the studio, the shelves, the screen tool, the boards, and the page as it is put online, racing included. One check of the chat counted ten tools where there are twelve now; brought up to date. A dozen older checks still go. Not tried on a real phone, a graphics card or in Safari.
- Afterwards the rest of the list ended: 26 browser runs. Two checks failed, both because they still counted ten of Claude’s tools and there are twelve; brought up to date in alpha 26.

## Alpha 24: driving that looks like the picture

_2026-12-31_

- Fernholt Pass: a mountain road through a thick wood, with guard rails, double yellow lines, dappled shade and grey peaks in the haze. Eight events are on it.
- Vesper, a black car of our own with a tall wing and a light bar from side to side. No real make or badge is in it.
- The picture smears with speed at its edges and stays sharp on the car, the paint mirrors the crowns of the trees overhead, and a car darkens the road under it.
- A round map that turns with the car, with the lines of the hills on it, and a dial of revs with the gear in its middle.
- The two older circuits and the long road got the same blur, haze and paint.
- Rails, lines and verges are words in the world file, so any circuit can become a mountain road.
- The picture it was measured against comes from a video. On a graphics card it comes near; on a phone the shade under the trees is plainer and leaves are fewer.
- Checked in Chrome at three sizes: racing 34 of 34 at each, driving, the tabs, publishing and the players without a failure, and the page as it is put online. On the first run there, one check of reversing failed; run again it passed. The long list of older checks still goes. Not tried on a real phone or in Safari.
- Afterwards the rest of the lists ended: 40 browser runs and 14 heavy suites. One check failed: a list of worlds did not name the new one; mended in alpha 25.

## Alpha 23: racing on circuits

_2026-12-31_

- Two circuits of our own: Kestrel Ridge, two kilometres through hills, and Saltmarsh, fast and flat between lagoons. The road leans into its bends and has kerbs, gravel, barriers, tyre walls, stands and distance boards.
- Six cars of our own in four classes, from a small hatchback to a prototype, with a clear coat over the paint, brake lights, a cockpit each and an engine note each. No real make, car or circuit is in it.
- Tyres of six kinds that warm, hold most when warm, and wear; a wing; balance, springs, brake bias, gearing; gears by hand.
- Twenty-three events: licence tests, races, lap times against one’s own ghost, drifts and two championships, with medals that open the harder ones. A lap alone can decide one’s place on the grid. Events have their own hour and weather.
- Start lamps, thirds of the lap, track limits, gaps, a map, the state of the tyres, a line on the road that shows where to brake, four views, and the race looked at again from seven places.
- Rivals drive the same cars by the same rules, with no extra pull or hold.
- What there is to drive for is text in the world file, so the chat, a person or an MCP client can write it. A circuit is one line that moves the road, its barriers and the land together.
- Found on the way: carved land with blades of grass under clouds asked a graphics card for 17 pictures where 16 are certain, and then nothing at all was drawn on High. More are asked for now, and where a card has no more, that world goes without the clouds’ shadows.
- Released with 66 light Node suites, the new racing suite (17 checks) and 22 browser runs, among them racing at three screen sizes (34 checks each), all passing. The packed page was tried in five more runs. The rest of the lists go on. Nobody has yet driven it on a real phone, with a real controller or on a real graphics card.
- Afterwards the rest of the lists ended: 46 browser runs and 82 of 87 Node suites, none failing in the end. One check of the MCP server still expected the list of templates from before Saltmarsh; it was brought up to date.

## Alpha 22: the Kawabe page’s pictures, and cars with real tyres

_2026-12-30_

- From the user’s Kawabe page (read, not changed): lifelike people have hair in strands that takes the light as hair does and swings, six styles with six sliders, a second face, a straw hat and sandals.
- Night has stars at three depths, a pale river of stars and falling stars. Water glows where it is stirred, by a slider.
- Snow drifts, sparkles, and thaws in a ring round a fire. Rocks split along flat faces. Ten new plants and trees on the shelf: spruce, dwarf pine, dead tree, wheat, cattails, lotus, daisies, lupines, spider lilies, cushions.
- Not brought over: single strands on a computer, the great peaks’ stone, the free-falling waterfall, fires that rain wears down.
- A car has an engine with gears, a weight that shifts, sprung wheels and tyres that slip. It slides, and can be held in the slide. It is the same car on both physics engines.
- What the wheels stand on matters: road, cobbles, gravel, dirt, grass, sand, snow, ice. Rain takes a quarter of a hard road’s grip. Close behind another car the air holds one back less.
- Rivals work out the line on which the road bends least, brake in time and go round whoever is in the way.
- On a phone the stick only steers and Gas and Brake are buttons; both together in a bend are the hand brake. The Screen tool’s Controls can put it all back on the stick. A stuck car is offered a way back.
- Tyre marks, smoke, thrown earth, squeal, an engine that follows its revs, a view that widens with speed. Gear, lap time and best lap on the screen.
- Checked before it came out: 21 browser runs with 500 checks and 65 Node suites, none failing, and the packed page by itself; the remaining runs go on.
- Afterwards the rest of the lists ended. Four checks failed: two asked for sentences and a hair style count that alpha 22 had changed on purpose, one drove into a wall while it was timed, one could not start for a stand-in it lacked. One found a true fault: lap times were forgotten when a race was gone on with later. All are mended in alpha 23.

## Alpha 21: a design system for games, Find, and wizards

_2026-12-30_

- The three gaps of alpha 20 are closed. The sideways screen can be laid out on a phone held upright, at its real size, and the other way about. What Console and Hairline draw themselves can be moved. Pictures, bags and pages can be added.
- A page is a title, a pause menu, a map or an end card. It opens by a button, by a key, or when the game starts, is won or is lost.
- A bag holds what the player picks up until they use it there. It is kept with a saved game.
- 57 pictures drawn for this, and one’s own can be brought in. Words can hold live numbers. Any part can be shown only while something is so.
- Eight ready-made designs; four colours, eight sorts of lettering, corners, edges and buttons that every part follows. Words that are hard to read are told of, and mended with one tap.
- A phone has six tabs, a computer has a rail of tools, and both have Find, which knows every tool, setting, thing, game and lesson. Play is at the top right everywhere.
- Three wizards: a new game, the game’s screen, and “when this happens, do that”. Each writes what the ordinary tools would, as one step that Undo takes back.
- The MCP server has a tool for the screen as well: 45 tools now.
- Checked before it went out: 28 browser runs with 690 checks, and 75 of 86 Node suites, none failing; the rest go on. A publishing lesson that had lost its button on a phone was found by them and mended. All of it in a desktop browser made to act like a phone, not on a real one.
- Afterwards all of the lists ended with nothing failing (six Node suites it does not touch were not run again: jet, loading, ride_page, grass, far, trees).

## Alpha 20: Screen, for designing what a game shows and what plays it

_2026-12-30_

- “There is no obvious way to design game UI and controls.” There was not. The controls dialog could only be found in Inspect with nothing chosen, the look could only be changed while playing, and a published game lost it.
- Screen is a button of its own: in the bottom row on a phone, in the top bar on a computer, and in the bar while a game is played. It holds the game still and draws a line round every button and readout.
- Drag a part to move it; it lines up with the middle, the margin and the other parts. Tap one to name, size, colour or hide it, or draw it as words only or as a bar.
- Texts and buttons of one’s own. A button presses a game button, starts again, or takes away, brings or sets going any named thing in the world.
- Nine looks, a colour, the size of the words and what is behind them. The side and size of the touch buttons, every key of the keyboard, and the way into the controller dialog.
- An upright phone and a wide screen can each have a layout. On a computer the upright phone is shown in a frame.
- It is all saved in the world: Undo takes it back and a published game keeps it. Claude’s chat and the MCP tools can write it too, and the check before publishing reads it.
- A lesson, Design the screen, shows how in a minute. On an upright phone, what is said now stands above the stick and no longer on it.
- All 31 browser runs and 84 of 86 Node suites have ended. Two tests still counted nine lessons where there are now ten; they were corrected. The lesson’s card first lay over the tabs it speaks of; that was mended within the hour. Not run again: the suites for far things and grown trees, which this does not touch. It was tried in a desktop browser made to act like a phone, not on a real phone or controller.

## Alpha 19.9: catching a wave, mended after its first play on a real phone

_2026-12-30_

- “I can’t see the character and it’s hard to catch a wave.” Both were true. The list of coming waves, new in alpha 19.7, lay on top of the surfer on a phone held upright. And whoever held Paddle early was carried in to the shore, out of reach of every wave: played by hands that hold the button all the time, Glass reef gave no wave at all in two minutes.
- No check had found it, because the robot that plays the games in the checks presses at the right moment. There are checks now with hands that hold, tap, press late, wander with the stick, or never press again.
- One press of Paddle is enough from six seconds before the wave, held or not, and the ring round the button fills as it comes. Paddling early does no harm. They get up by themselves if nobody presses Stand up.
- On an upright phone the surfer lies nearer and in the middle. The coming waves, what is said and what a ride came to hang one below the other in the sky.
- How a wave is caught is said at every place until you have stood on one, not only at the first bank.
- Watch that wave: a button after each ride, also when a game is played from the studio, which has no menu to find the replay in. There, closing a replay would have stopped the game, because Stop lay over the close button. That is mended too.
- Checked on a frozen copy that equals what was released: all 85 Node suites, and 33 browser runs. One check failed at first, sideways and upright: it asked for the Let it by button on the very first wave, where it is now left out on purpose. It was corrected and passes in both. Nine runs that only draw land, water, grass and sky were left out, because nothing they draw was changed; they passed in alpha 19.8.

## Alpha 19.8: watch your wave again

_2026-12-30_

- The fifth and last idea from True Surf. The last wave you rode is kept, and the best one of the game. Halt the game and choose Watch your ride, or take Watch your best wave on the card at the end.
- Film cuts it together by what happened: another side for each flight, slowed by itself, into the tube with you, a fall from the beach. Or stay with one place: as it was ridden, from the beach, from the water, from behind the wave, from above, or through your own eyes.
- Hold it still, draw it back and forth, slow it to a half or a quarter, and drag the picture round the surfer.
- The dolphins, the gulls and the others in the water are in it too. The waves need no keeping, because they follow from the time alone, so a ride of 25 seconds takes about two megabytes. It stays in the page and is gone when the game is.
- The game stands still meanwhile and goes on as if nobody had looked. A check plays the same game twice, once with looking, and asks for the same events.
- Not in it: sound, saving or sharing a replay, and rides on a ski of your own.
- Checked on a frozen copy that equals what was released: all 85 Node suites, and 40 browser runs with 913 checks, none failing, among them the replay sideways and upright, every run that plays the surf game at Low and at High, and the run that publishes games and opens them. The last of them ended an hour and a half after the release.

## Alpha 19.7: the surf game, with more to do on two buttons

_2026-12-29_

- “Sample true surf for better surf game capabilities.” True Surf, True Axis’ mobile game, was read about and not played. Only ideas were taken: no picture, code, name or place of it. What it had and ours did not: the tube seen from inside, choosing a wave, a quiver of boards, a sea that changes, and replays. The first four are in; replays need a ride to be recorded first.
- “Add more capabilities if you hit multiple moves or hold down different controls for longer or shorter duration and combinations.” It now counts how a button is pressed: tapped, tapped twice, held for longer, both together, or one straight after the other. On the wave that gives a tail slide, a layback, a pump and a stall. In the air: a kickflip, a shove-it, a varial flip and a tweaked grab. Coming down: a stomped landing and a revert. A flight goes higher the longer Snap is held.
- What worked before works as before. No first tap waits to see whether a second will come, so nothing got slower.
- The title card has a list of all the tricks and how each is pressed. What has been done in the game is ticked, and on the way out to the next wave one that has not been done yet is suggested.
- While you wait, the next three waves are shown with height, kind and seconds, and the second button lets one go by. Five boards are there from the first game; none has to be earned. The sea is as the place is made, today’s, or a big swell. Today’s is made up from the date and is the same for everybody that day. It is not a forecast.
- Two faults were found on the way and mended. A tuck let go of quickly as the lip passed was read as a stall, and the robot fell on five waves of five; it rides now as it did in alpha 19.6, and a check asks for that. And the falling lip, seen from inside, looked like torn paper; near the eye it is torn finer now and ends in drops.
- Not known: whether two taps feel quick enough on real glass, and how fair the new tricks are in a hand. A robot pressed them here.
- Checked on a frozen copy that equals what was released: all 85 Node suites, and 28 browser runs, none failing. The rest of the browser list was left to alpha 19.8, which holds all of this.

## Alpha 19.6: lifelike people, with the Kawabe page’s own builder, movements and armour

_2026-12-29_

- “Use the kawabe artifact implementation”, and “I want everything included”. A character in Arcadia can now be a lifelike body in place of the sculpted one. It is the open character kit of the Kawabe page, run as its makers wrote it: the kit, its data, the puppet that moves its people, their 33 filmed movements and their armour are that page’s files, byte for byte, and a check holds their sums.
- The builder has the page’s tabs: Body and Face with 46 sliders, Hair, Clothes, and Moves. Surprise me draws somebody new. Armour is a section of its own here: helmet, cuirass, sleeves, shin guards and two swords, in seven makes and six colours of lacing, cut to the body as it is shaped. On the Kawabe page armour is found in the game; here it is chosen.
- They move as they do on the Kawabe page: the feet pass over the ground as fast as the body goes, each finds the ground beneath it, and a hand takes hold of a staff. What that page has no movement for stays Arcadia’s: the filmed fights, riding, driving, a surfboard, going limp.
- A lifelike person is a character like any other: placed, played, or playing themselves, shaped by Claude in chat or over MCP, and carried whole into a published game with the kit’s licences and credits.
- Two faults were found before release by publishing a game with lifelike people in it, and mended. Put up straight into play, a game drew them as the sculpted stand-in, because nobody waited for the kit. And with four or more of them the first was let go of before anybody wore it. A check now publishes a game with five and looks from the first moment.
- Licences: the kit is MIT, (c) 2026 rUv; its body comes of Meta’s Momentum Human Rig under Apache 2.0, and both licences and the notice go wherever it goes. The puppet, the movements and the armour are the Kawabe page’s own files, which the kit’s licence does not name; the movements came from Higgsfield’s library, so its terms are worth reading before they are passed on by themselves. Nothing of Epic’s was taken: Humanoit was read and left aside for that reason.
- Limits, as the kit has them: one adult body, hair as a cap with painted strands, eyes that do not blink, one jacket and one pair of trousers. The kit asks that nobody real is made with it. What was modelled in the studio cannot be worn by a lifelike body yet.
- Not known: how it runs on a real phone or graphics card with several lifelike people in view. Everything was drawn in software here.
- Checked on a frozen copy that equals what was released, but for one check that was mended (it watched a hand while the body walked on the spot; it watches a foot as well now): 85 of 85 Node suites, and since the release all 33 browser runs have ended, with no failure left. One more run, which compares far things drawn two ways, was started without its list of places and gave no result; its Node suite passes.

## Alpha 19.5: the nose of a long board, goals that are read, birds that can be flown through

_2026-12-29_

- The second round of “improve the surf game”. The first was found by filming the game. This one was found by going through the seven places by their goals and their boards, and by listening to what the first waves say.
- The nose of a long board. Last light is the one place where you ride a long board, which does not leave the water, and its second button did nothing a long board is ridden for. It now walks you to the nose: a second out there is Hang five, a little over two in one go is Hang ten. Out there the board is held back a little and turns far less, so the wave comes up behind you; low on a steep face the nose goes under. Two of Last light’s five goals are these, and its first wave tells you how. Under a lip the button is Tuck, as on any board. The others in the water who ride long boards do it too.
- A goal that is reached is read. In alpha 19.4 a goal reached while the first wave still explained itself rang its bell and was never read: the lesson took the bubble back at once. Of goals reached in the same moment only the last was read, and it replaced how the wave had gone. Now a goal is read to its end, goals reached together are one line, the lesson waits, and how the wave went is said after them.
- The birds can be flown through. “Fly through the birds” at Town beach was luck in alpha 19.4: over fifty of its times in the air at three places the robot came within the 2.1 m it took twice. The gulls glide along the crest, behind where a board leaves the lip. Their line now begins four metres ahead, not five and a half, and a flight within 3.2 m of one of them counts (a hop does not): fifteen of the same fifty, six of eleven at Town beach.
- What is said large stands for its time, and under a flight. In alpha 19.4 a turn that is not said took the place of a trick that was: with the robot at three places, 47 of 146 moves said large stood for less than a second, and 25 of the 57 worth 900 or more, most of them flights, which are named as they land. That is mended. And what is made in the air (among the birds, as a dolphin leaps) is now said under the flight, just over the combination, where it does not cover the flight or the birds.
- Each place keeps your best: the most points of a game there and the best wave. The end card says it, or that this game beat it and what it was; the title card has it beside the goals.
- The seven places have a tab of their own in the welcome, Surf, and stand in it in the order they lead on.
- What this says about how the goals were set: “the robot reached it once” was the bar in alpha 19.4, and it let a goal through that depended on who else happened to be on which wave. For a goal that leans on the sea’s company the count over a whole game is what to look at, and a check now asks for it.
- Also mended: the robot that plays for the films pointed its stick by the camera, not from the shore as the game reads it. No check used it. In the films of alpha 19.4 its stick was turned by as much as the camera looked aside from the shore; what those films showed of the picture stands.
- Not known: how the walk and the hold feel in the hands (two and a fifth seconds for ten toes); how any of it sounds; whether goals and bests are kept inside the Claude app from one visit to the next.
- Checked before it went out: 15 of the 25 browser runs (443 checks, none failed), among them every run that plays the surf game, on WebGL 2 at Low and on WebGPU at High (39 checks each, with the walk to the nose, the best on the end card and the new tab among them), the studio and a game on a desktop and on a phone-sized page, a game published by itself, and the run that publishes games and opens them; and 78 of the 84 Node suites. The robot reaches all 35 goals on this code. The other ten browser runs and six suites look at land, water, grass, sky and far views, which this change does not touch; they were still running when it went out, and what they find is added here. Added at 15:46: all of them passed. In all, 25 browser runs with 659 checks and none failed, and 84 of 84 Node suites.

## Alpha 19.4: the surf game, looked at in motion and improved

_2026-12-29_

- You asked: improve the surf game. Nobody had seen it move, so it was filmed first: the test player rode each kind of moment on a phone-sized page, sideways and upright, and a picture was taken every fifth of a second. Read as rows of frames, the picture held up. Six other things did not, and those were changed.
- Goals. Each of the seven places has five things to tick off, in any order, from what a first visit does to what takes practice (ride a wave out, snap at the top, fly and land it, stay under the lip). A goal that is reached is said and a bell is struck; they are kept on the device between visits; the title card says which comes next, and while you wait for a wave the game reminds you.
- A tour. The places lead on to one another: First light, Last light, The long point, Town beach, Glass reef, Thunder bank, Spray cove, and round again. The end card has a button for the next one.
- The end card tells the session: a star for each goal that is done, the goals with their ticks, and who stood where among those in the water. It used to be one sentence. A place’s stars also stand on its card in the welcome.
- Tricks are said large. Each trick stands over the picture for a second as it is made, with what it was worth, edged in ink so that it reads on a bright sky. Before, they were only in a list in small print.
- Towed into the big wave, you see yourself. The view used to look back along the rope from beyond the ski, which filled the picture; whoever was towed was a speck. It is now taken from behind you, as from a boat that follows: you to one hand, the ski ahead at the other, the wave coming up behind both.
- On a ski of your own the view is a fifth nearer. Dolphins keep six metres ahead of the board and leap half as often: the nearest one used to leap between the eye and the wave every two seconds.
- Stoked is seen: the edge of the picture glows while everything counts double. A phone in the hand gives a short buzz on a landing, a fall and a goal, where its browser can (Android’s can, an iPhone’s cannot).
- Goals are data like the rest of a game: settings.game.goals, written as a quest’s surf steps are, so the studio, the chat and MCP can change them. Every one of the 35 was reached by the robot before it was written down (tools/surf/feats.mjs).
- One goal is known to be luck, found after the checks had begun: “Fly through the birds” at Town beach. The robot did it once in the game that set the goals, but measured over fifty of its times in the air at three places it came near enough only twice. The gulls glide along the crest, behind where a board leaves the lip. The next build brings them nearer and counts a flight that passes close.
- Not known: whether a person can reach the other goals (the robot can, and it is far better than a person); how any of it feels in the hands or sounds; whether goals are kept inside the Claude app from one visit to the next.
- Checked before it went out: 15 of the 25 browser runs (435 checks, none failed), among them every run that plays the surf game, on WebGL 2 at Low and on WebGPU at High, the studio and a game on a desktop and on a phone-sized page, a game published by itself, and the run that publishes games and opens them; and 78 of the 84 Node suites. One Node check failed first and was a real fault: the MCP tool that lists goals answered with a note its declared shape did not name. It is mended and passes (39 of 39). The other ten browser runs and six suites look at land, water, grass, sky and far views, which this change does not touch; they were still running when it went out, and what they find is added here. Added at 13:40: all of them passed. In all, 25 browser runs with 651 checks and none failed, and 84 of 84 Node suites.

## Alpha 19.3: a world that has gone lets go of its memory

_2026-12-29_

- Why. You wrote that the alley got stuck on your phone, and asked for better performance. A phone gives a page only so much memory, and Arcadia’s page grew with each world visited. I had measured that growth before and not found its cause.
- What held it. I had the browser write down everything the page still held after two worlds and read that list. The largest holder was the list by which things are told apart for drawing: it kept each thing’s number, and with the number its mesh and all its corners, for ninety frames after the thing had left the scene. So a world that had gone was still held while the next one arrived, when memory is shortest; and on a page that had stopped drawing it was held for good.
- The mend is small: a thing taken out of the scene gives its number back in the same frame. A thing that is only hidden keeps its number, as before.
- Measured on a phone-sized page, WebGL 2 at Low, opening the hamlet, then Quayside circuit, then the bare slab. Array buffers held, in MB, before and after: as the page opens 65 and 58; with the hamlet 171 and 129; with the circuit 267 and 181; back on the bare slab 219 and 136.
- What is still held on the bare slab, over what the page opens with: the pictures of trees seen from afar (22 MB, read once and kept), tables the shaders look things up in (about 20 MB), the physics’ own memory (6 MB, which never shrinks), and many small things. Not mended in this release.
- Two tools for the next such search are in the source: tests/browser/heap_snap.mjs opens a few worlds and has the browser write down what the page holds; heap_read.mjs says which buffers are the large ones and who holds each.
- Not known: whether your phone now gets through the worlds it stalled in. The numbers come from a phone-sized page on this machine’s processor, not from a phone.
- Checked: 631 browser checks in 25 runs and all 83 Node suites, on the release’s frozen copy, and nothing failed. Before it went out: 348 checks in 13 runs (the studio and a game by mouse and by touch, loading, the shelf of games, worlds opened one after another, things held steady, land, the water and surfing on WebGL and where WebGPU draws) and 70 Node suites, among them every suite that starts the drawing engine. In the hour after: the other 12 runs and 13 suites. The page as it is sent was seen starting in a stand-in for the page host, with its welcome and all 37 templates.

## Alpha 19.2: water that mirrors what stands in it

_2026-12-29_

- Asked for by a review. You sent a kayak game made with another tool (“Last Light”) and asked for its waves to be reviewed. I could not start the game here, so the review rests on its trailer, frame by frame, and on its maker’s notes. Arcadia’s waves were level with it or ahead; its water looked better because things were mirrored in it and because it did something where it met rock. This release takes those two over, as ideas only: that game shows no licence, and none of its code, pictures or names is here.
- Things mirrored in water. On High and Ultra, where there is a graphics card, whatever stands above the water is drawn a second time each frame, small, as an eye under the surface sees it looking up: a boat with its sail, a rock, the pier and whoever stands on it, the land. The water looks its mirrored rays up in that picture, and blurs and breaks what it finds by its own roughness, as it does the sky. Phones, and everything below High, mirror the sky and the land as before.
- The second picture is paid for in part by a cheaper water. Following a ray over the land’s heights took 19 of the water’s 41 look-ups at each pixel; with the picture it has 22. The picture has half the screen’s width at most, holds no grass and nothing that is seen through, and shadows are not drawn again for it. What it adds is counted: on the strait 13 or 14 things more are handed to the graphics card each frame; on Quayside circuit, a busy quay, a third more (264 to 348) and a fifth more triangles.
- Wet as high as the water reaches. Rock, wood, posts and hulls that are built in code are dark and shining below a line above the water’s rest: a hand’s breadth by a pond, about the height of its waves in a sea. The rougher the surface, the darker it gets. On phones too; not where there is no graphics card at all.
- White water on rock. Where a swell runs against something fixed that stands in deep water and looks out of it, white water is thrown up at the side the waves come from, about once a wave, with drops and spray the wind takes on: a new particle recipe, “Wave on rock”. A gate between two posts is not taken for a rock, nor are the pier’s posts, nor a boat at its mooring. On phones too.
- Three switches in the list of techniques, under Water: Things mirrored in water, Wet where the water reaches, White water on rock. All three are to be seen in The strait: at the pier, round the boats, and at the rocks in the channel.
- Not known: how long the second picture takes on a real graphics card. It has only been drawn by a processor standing in for one. If it is too dear, its switch turns it off; and when frames run long the studio leaves High by itself, which turns it off as well. I have seen single frames, not the water in motion.
- Not done, of what the review proposed: a second swell across the first, and a place built to show all of it. And things with pictures for surfaces (crates, barrels) do not get the wet band.
- Checked: 631 browser checks in 25 runs on the release’s frozen copy, among them the water’s own on WebGL and where WebGPU draws, surfing on both, and materials at High; and all 83 Node suites. Three more places with a sea were looked at with the mirror on: a surf line-up, the docks and Spray cove. One check was out of date and is mended: on the busy quay it counted what the water mirrors among the things handed to the graphics card; it now counts those apart and holds them to half as many again.

## Alpha 19.1: a game made of music

_2026-12-29_

- A song to tap along with. A new goal, “song”: the world’s score is the level. One part of it comes down a track as notes, low ones for the main button and high ones for the second, and is struck as each note reaches the ring: right on, good, or let by. Ten in a row are said aloud, and the share that was struck decides the game. Keys, two thumbs or a controller.
- Whoever plays is the drummer: the part that is tapped is left out of the music, and each note sounds as it is struck. A press that strikes nothing ends the row and dulls both hands for a moment, so drumming on both buttons loses.
- Festival night (World menu, and the welcome, marked New): a shrine court after dark, a drum, a flute, dancers in a ring. Sixteen bars written for it, gone through twice; seven notes in ten win it. The lanterns glow with the drum, the stone lanterns with the small bell, and the dancers hop on the beat.
- What moves with the music: a behaviour for any thing. A lamp glows, a thing or a person hops, on every beat, on the first beat of the bar, or with the notes of one part.
- Music written by hand: “Write it by hand”, in the Sound section. One bar of one part as a grid of squares, four to the beat: a drum kit’s rows, or the notes of a scale. A square tapped is a note put down, and heard. Listen plays the open bar round and round. Every change can be undone; what is written goes out as a MIDI file, and with the goal “song” it is a game.
- How late the sound comes, found by tapping. Over wireless headphones what is played is heard a fifth of a second later, and no page can know it. On the card of a song a click plays and you tap a pad with what you hear, ten times; the middle of your taps is the delay, and it is set for you on that device. The click has a clock of its own, so a halted song stays where it is.
- Parts that come and go with the game. A part of a score can be told when it plays (Sound: Plays): all the time, while there is danger, while there is none, while a run is on, while little is left, or towards the end. It is written once and plays on in silence, so it is in step when it comes back; the mixer glides it in and out. In Festival night the small bell rings only while ten strokes in a row last, and the stone lanterns glow with it only then. In the studio every part is heard.
- A ninth lesson, “A game goes out”: Publish gone through once with whatever game is at hand, the lesson pointing at each thing to press, over the sheet.
- The chat knows of all of it. Its list of behaviours is a line each now, with one read in full on asking: the list had outgrown one answer.
- Found on the way: a part of a score vanished from the world with its last note, which a sheet for writing music cannot have: a part may stand empty now, and a score still needs one note. A tune’s rows changed key and shrank under the first note put down: they stay as they are while what is written lies on them.
- Not known: how any of it sounds or feels. Nobody has heard it, and I cannot. The test player goes by the clock and does not listen; the reckoning of the delay is checked with a sound and hands that are faked.
- Checked: 887 browser checks in 32 runs on the release’s frozen copy, one of them surfing where WebGPU draws, and all 81 Node suites. Two checks were out of date and are mended: one expected eight lessons where there are nine now, and one expected Spray cove still to be marked as the newest game.

## Alpha 19: publish a whole game, and Kawabe as the proof

_2026-12-29_

- Publish, in the bar and in the World menu. One sheet, three steps. The game: its name, a line about it, by whom, and the picture for its first card. Is it ready: the test player plays it to its end, every file it needs is fetched and counted for a phone and for a computer, and whom it thanks is written from what is in it. Where to: a folder for any web host, a page of its own on claude.ai, or an app project.
- What the player has: a title card with how it is played on what they hold, Continue and New game where they have been before, settings of their own, credits, and an end that says what was done. Nothing of the studio is to be seen.
- Their place is kept by itself on their own device, every twelve seconds, at each step of a story and when the page is put away. A game for a web host can be installed, and plays without a network once it has been opened.
- Kawabe is a whole game in Arcadia now (World menu, and the welcome, marked New): a valley with a river down its middle where the year has stood still. Four shrines, a season each: calm what sits there, ring, and the season comes over the whole valley. Twelve people take up their days. After the second shrine the valley builds a house, a field and a mill. Seventeen steps; the test player needs eight and a half minutes.
- What Kawabe can do, any world can: people who live somewhere and have a day of their own, planned by rules or, where the player allows it, by Claude; a year that turns while the world is played; foes who can be fought, talked to or rung to rest; houses put up in the middle of a story; a boat on a river; a story one can leave and go on with; land shaped by hand. Each is a behaviour or a setting, for the inspector, the chat and an agent.
- The proof: Kawabe went through Publish and was played from its title card to its end as a folder for a web host (left in the middle, opened again, continued, then with the network cut) and as a page of its own.
- The two lines of work are one again: everything from alpha 18.1 to 18.6 (tricks, sea life, places, music by MIDI and on the beat, big waves, the tow ski, the ski of one’s own) is in the same studio as Kawabe and Publish.
- Mended on the way: the loading screen could name the land twice, and its bar go back, where models arrived late: the last part of laying the land is a stage of its own now. Two sounds were too soft to be heard, the horse’s snort and a blade drawn. More than six of health ran under the next chip on an upright phone: there it is a number over a line now. A button of the Publish sheet could be drawn anew under a finger while the checks finished behind it. Inside a frame the page wrote two complaints to the console that it had no cause for. Twelve checks were out of step with the code they checked, and were brought up to it.
- An accident, mended and proven harmless: a merge tool wrote through a shared file into six working copies. The main copy, packed again, gave the same 354 files as the studio that was out. The tool can no longer do it.
- Not known: how any of it is on a real phone. And the people of a published game answer in words of their own only where its page is allowed to ask Claude, which is the player’s own usage: the page made here is not.
- Checked: 1,200 checks in the browser over 47 runs on copies of this tree, at a phone's settings and at a computer's: the studio and a game by touch and by mouse, lessons, toasts, sound, the chat, the player's card, loading, fights, quality, the alley, grass, land, sky, materials, the cloud and the installable build; the publishing suite of 61 (Kawabe, Dockside dash and a world of three things, each through all three ways out); the proof that plays the page Publish made of Kawabe from its title to its end; surfing where WebGL draws and where WebGPU draws. All 77 Node suites, among them all 36 templates played to their end by the test player. Said plainly: the studio was updated at 10:02 with seven suites of the long list still to run; they ran afterwards and passed. And one Node suite, loading, did not pass in one piece: twice a two-minute wait for the workshop ran out while the machine was busy with other checks; by itself it passed, and the wait is five minutes now.

## Alpha 18.6: a ski of your own

_2026-12-29_

- Spray cove: a ski to ride, a cove with waves standing up across it six to a set, and three minutes. Tricks are points; 20,000 wins it. Somebody else is out there on a ski too.
- How it goes. It goes by itself. The stick steers it; forward is faster, back is slower. The small button turns it hard. The view is from behind, and does not turn when the ski does a trick.
- How it flies. Off the steep part of a wave, where it is about to break, it flies by itself. Anywhere else, and to go higher, hold Hop as the wave comes: a ring fills round the button, and what was gathered goes into the flight. Let go on flat water and it hops.
- In the air. The stick to the side: a 360. Flip held with the stick back or forward: a backflip, a front flip. Roll held with the stick to the side: a barrel roll. Both buttons: a superman, feet off and holding on by the hands. Let go, it comes to rest on the nearest whole turn.
- Coming down. By whole turns, with your feet on it: else you are thrown off, lose what you had in hand, and swim back to it in three seconds. A little askew is forgiven, at half the pace and for nothing. A trick brought down well is paid in speed for a moment.
- Whatever the stick was doing as the ski left the water does not count in the air until it is let go. Nobody who steers through a jump is spun round for it.
- Any surfer in any surf world can be given one: Surfs, Rides, ski. The others go on surfing. While the world is edited they sit on it in the water.
- Three things were wrong on the way and are rules now. Chop threw it off the water every second: a hull lies on the water along its whole length. It left a wave at the first bump with a third of the rise: it leaves when there is room between it and the water. It went 140 m up the beach in one check: it can never move to where it could not float.
- The other ski and the test player look at the water ahead and steer for the steepest face that has not broken, as a person does.
- Not known: whether 20,000 points is fair to ask of a person. The test player makes about 107,000 and never falls. And nothing here has been played by a hand: how the hop’s timing and the spin’s pace feel is for a thumb to say.
- Checked: all 66 Node suites, among them 17 new checks of the ski and all 35 demos played to their end by the test player; after the last two small changes (what a hop is called, which way the ski faces at the start) the six suites they touch were run again. In the browser at a phone's settings: the new suite of 20 checks with real touches, surfing (25), the tow ski (14), music (20), the studio and the game on a phone, the welcome, loading, controls, lessons, toasts, sound and chat. Where WebGPU draws: the surfing suite (25) and the ski's (20), nothing refused, and two pictures looked at. Not tried: a real phone, a real thumb.

## Alpha 18.5: big waves, and a ski to tow you in

_2026-12-29_

- Thunder bank: waves five and a half metres high, far out over a bank on a cold bright morning. Nobody paddles into these. Four minutes; the best two waves count.
- The ski. It lies beside you with its driver while you wait. As the set comes the big button is its rope: hold it and you are on your feet and pulled along before the wave, the ski the rope’s length ahead. Let go as the wave lifts you and you are on it at speed.
- The sling. Let go at the right moment, at the foot of the face, and you go along the wave up to a quarter faster. It is counted: a Tow-in and a Slingshot begin what you string together. A ring closes round the button as the moment comes, and the button lights when it is there. Too soon, or never, and the wave goes by.
- Big waves are ridden now. Measured: a board goes along a wave of five and a half metres at eleven and a half metres a second, which is hardly more than such a wave breaks along at. So they are raced: a line a little above halfway up the face, no going back for the tube. The test player learned that; before, it fell on every one.
- A sixth kind of wave on the shelf, “A big wave over a bank”, and a setting for any surfer, Towed in. A bay can be made deep (Land: sea deep far out), which a big wave needs: it fades where the water is shallower than nine tenths of its height.
- The ring round the button also closes while you gather for a flight on the way up a face. That was counted before, and not shown.
- The ski is one model of this project’s own design, written as shapes for the studio’s modeller and built when play begins: a hull, a driver in a vest and a helmet, and a sled behind. It throws water behind it and is heard.
- Mended: at the start of a surfing game the first hint lay over a long title on a wide screen as well, and a lesson’s words stayed up while waiting for the next wave.
- Not there yet: a ski you ride yourself, with jumps and tricks of its own. That is next.
- Checked: all 65 suites that run without a page pass; the surfing's own has 24 checks now, two of them new (a big wave raced and ridden out; the tow, the sling, letting go too soon and never), and the test player wins all 34 templates. In a page at a phone's settings, drawn by a processor: a new suite for the tow with real touches (14 checks: the ski beside whoever waits, the rope taken with a thumb, the ring that closes, let go, the wave ridden, the ski beside them again), the surfing suite (25), the studio (44), games (43), the welcome (42), the shelf (25), loading (9), controls (44), lessons (70), notices (35), sound (19), the chat (34) and the score (20). The surfing suite again where WebGPU draws at high quality (25, nothing refused by the graphics), and Thunder bank drawn there three times with nothing refused. Every new picture was looked at. Not checked: a real phone, and how the timing feels under a thumb. The moment to let go is about a second long; it may want to be longer. The nine points asked for two waves are a guess: the test player makes nine and a half on one.

## Alpha 18.4: music written down, one clock, and Pulse Studio by way of MIDI

_2026-12-29_

- A world can carry its music as notes: a score. Arcadia’s own small instruments play it and begin again when it is over. In World, Sound: bring in a MIDI file (Pulse Studio saves them, and so does almost anything that makes music), or write down the style that is playing and change it from there.
- Each part of a score can be given another instrument, made louder or softer, or left out; the tempo can be changed; all of it can be undone. The score is saved as a MIDI file again, which Pulse Studio opens. Inside the Claude app that file arrives in a .zip, because the app passes on only certain kinds of file.
- What comes across is the notes. Pulse’s own sounds, its mix and its mastering do not: for those, bring the audio in as a track, as before. A track has no beat a game can count.
- One clock. A game can ask where in the music it is: the tempo, the beat and the bar, by the loudspeaker’s own clock where music is heard, and counted from the game’s time where it is not. A style has a beat as well as a score.
- On the beat, in the surf. A snap, a turn off the lip or a take-off that comes of a press on a beat counts half as much again and is marked with a note; each one running adds a tenth more, up to twice. A press off the beat ends the run and costs nothing else. A ring closes on the big button as each beat comes, and the last of the lessons says what it is for.
- Pulse in the Sound panel now works inside Claude, where there is no server: it writes what the music should be from the world (its title, its mood, its place, and the tempo of a score, asking that it be kept) and makes the link that opens Pulse with that already written. The page forms the link itself, exactly as Pulse’s own tool answers; nothing is sent until you open it. New there: hum a tune and get its notes.
- The chat can write music: ask it for a tune and it sets a score like any other change, which undo takes back. Three tools for programs (give a world a score from MIDI, from a style or whole; read it, as MIDI too; take it away): 43 in all.
- Mended on the way: a change made by a button in the inspector, and undo by the keyboard while a button there held the focus, left the panel showing what was no longer so. On a phone held upright the first hint of the surfing lay over the title of the game.
- Not done: a .pulse project read directly, layers that come and go with the game, games made of music, and Pulse’s signed-in tools. A real file from Pulse has not been read yet: the files tried were written here, to Pulse’s published shape.
- Checked: all 65 suites that run without a page pass (the new one for MIDI and scores has 10 checks, the surfing's 22, the server for programs 39). In a page at a phone's settings, drawn by a processor: a new suite for the score (20 checks: a style written down, a MIDI file brought in and saved, parts changed and undone, the beat a game counts, the ring), sound (19), the chat (34), the studio (44 on a phone, 41 on a computer), games (43), the welcome (42), the modeler, the character designer, materials, building, controls, notices, lessons, the shelf and loading. The surfing suite twice (25 checks each): as a phone draws it, and where WebGPU draws at high quality, with nothing refused by the graphics. Pulse's public tool was asked seven times, without an account: five times it gave a link, and the page's own links are the same word for word; twice it refused, and the page refuses the same. Not checked: nobody has listened to any of it. What is checked is that notes are asked for at the right times and that a signal goes out. How the ring and the sound agree on a real phone is not known, least of all with Bluetooth headphones. No file exported from Pulse itself has been read yet.

## Alpha 18.3: more waves, more places, and lists of things to do

_2026-12-28_

- Five kinds of wave, ready made, on the shelf beside “Waves that break”: a long point wave, a hollow reef wave, a beach peak that breaks to both sides, rollers, and a wedge. Each is the same thing with other numbers to begin with, and every number can be changed afterwards.
- The long point: a wave that peels from the end of a headland right across the bay, in the afternoon. A trick run: three minutes, and 40,000 points to make.
- Glass reef: a short, fast, hollow wave out in clear water at noon, with heads of rock to seaward. A list of five things to do, one after another: ride a wave out, two seconds under the lip, a flight, four seconds under the lip, 12,000 points joined together.
- Town beach: two peaks that break both ways before a seafront, with four others in the water. Everybody surfs the peak they are nearest to and shares it with whoever else is there.
- Last light: low, slow rollers as the sun goes down behind the land, on a long board, with a fire on the sand.
- Lists of things to do. A quest can now ask for things done on a wave (surf tube 3, surf spin 360, surf combo 12000 and a dozen more), each with the words the player is told. They are ticked off in order, the tube while you are still in it.
- A wave that runs into water too shallow for it fades and is ridden out. Before, what was left of its lip knocked the rider off and the combination was lost with it.
- What the test player could not ride is said in the notes and not shipped: a point that runs along at more than about 5.5 m/s, a hollow wave in less than 2.8 m of water, and any wave over three metres. The big ones come with the jet ski.
- Checked: all 64 suites that run without a page pass, the surfing's own now 21 checks. In a page at a phone's settings, drawn by a processor: the surfing suite (25 checks), the welcome (42), the studio (44), games (43), the shelf (25), loading (9), lessons (70), controls (44), notices (35) and sound (18). The surfing suite again where WebGPU draws, at high quality (25), and each of the four new places played there once with nothing refused by the graphics. Every new picture was looked at, on a phone held sideways and upright. Not checked: a real phone, a real graphics card, how it feels to play, and whether 40,000 and 30,000 points are the right things to ask of a person: the test player makes more than ten times that.

## Alpha 18.2: tricks, points and company in the water

_2026-12-28_

- Flights. Hold the button on the way up the face and let go at the lip, and the board leaves the water. In the air the stick turns you round, the first button with the stick up or down takes you head over heels, and the second takes hold of the board: by its nose, its tail, either rail, or with both hands. Land it and what you did has a name: Indy 360, Backflip, Mute to tail grab 540. Come down sideways or on your head and you fall.
- Points and combinations, as in a skating game. Every move has its points. Moves that follow each other closely are one combination, counted as many times over as it has tricks. Ride on and it is yours; fall and it is lost. A readout between the thumbs shows it grow, with the time left to add to it.
- Stoke. Points fill a meter. When it is full everything counts double for a while, the board leaves the water higher, and one more hold is open: the Superman, stretched out behind the board with both hands on it.
- Dolphins come to a wave that is being ridden, swim in its face ahead of you and leap out of it. Riding beside them, flying when they fly and flying over one all count. A whale comes up for air out at sea and breaches before whoever is waiting. Gulls and terns rest on the water, rise as you come, and glide along the crest.
- Two more surfers, Kai and Mo, sit either side of you. They take the waves that are theirs and are scored as you are, and the better of them is on the board as the one to beat. They have manners: they paddle out of the way of a wave that is not theirs, never take off in front of you, and leave a wave you take off on. Riding one wave together is not made yet.
- A session is a second way to play a surf world: points against the clock instead of the best two waves.
- The picture leaves room ahead of whoever rides, so that what is coming along the wave is seen before it is there, and it goes up with a high flight.
- Mended on the way. Where WebGPU draws (a computer with a graphics card, at high quality) no sea at all was drawn in the surfing game: surfers and dolphins hung over the sand. That had been so since alpha 18.1. The waves handed the shader more separate tables than a graphics card will take at once; they now go in one. The surfing suite passed all the same, because it asked what happened and not what was drawn; it now fails when the graphics refuse anything, and it is run on that path as well as on a phone's. Also: the whale, which waits for a quiet moment, no longer misses it; and two checks that alpha 18.1 went out without (how the breakers are described, and the surf world played at a distance) pass.
- Checked: all 64 suites that run without a page pass (one of them, on how people are let go of between worlds, had been failing since alpha 18.1 through a fault of its own and is mended). In a page at a phone's settings, drawn by a processor: the surfing suite (25 checks: touch, keys and a controller), the studio (44), games (43), loading (9), the welcome (42), controls (44), sound (18), notices (35) and lessons (70). The surfing suite again where WebGPU draws, at high quality: 25. The new pictures were looked at one by one, on a phone held sideways and upright, and on the WebGPU path. Not checked: a real phone, a real graphics card, and how it feels to play.

## Alpha 18.1: waves that break, and a morning’s surfing

_2026-12-28_

- Waves that break. They rise as they come into shallow water, stand up, throw their lip before them, land it and run in as white water, in sets with a lull between. They are a thing of the world like any other (Effects, Waves that break): set one down in a sea, turn it the way the waves should go, and say how high, how hollow, how fast it peels and to which side.
- First light, a surfing game: three minutes in a bay as the sun comes up behind the waves, and the best two waves count. Paddle for a wave, stand up, drop down the face and turn at its foot, go up to the lip, tuck into the tube. Turns, snaps, airs, floaters and seconds under the lip are counted, each by how fast and how sharply it was done. The first wave explains itself, a line at a time.
- It is played with two thumbs, with keys or with a controller, and the stick means the same whichever way the camera looks: up the face, down it, along the wave.
- Anybody can be given the behaviour Surfs; there is a surfer dressed for it, and a board in three kinds (short, fish, long) that is also a thing to stand in the sand. The land Bay is made for it: a beach in a long bow, a bed that goes down slowly, a headland for the waves to break off, and a stack the sea has cut off.
- Whatever floats, floats on these waves: it is lifted by the swell, carried on by the front, and rolled about by the white water.
- Under water after a fall the eye is in the water’s own colour, light above and dark below, with bubbles drawn up through it.
- Checked before it went out, with a processor doing the graphics card's work: the suites that need no browser (29 templates won by their robots, the waves' own ten checks, people, controls, water, shaders, MCP); in a browser the surfing game once through on a phone held sideways with real touches, then with keys and with a controller (24 checks), the welcome and every lesson, the games (43), the studio and the loading screen on a phone's window; and the bay, with six other worlds, opened and played in the page as it is packed for claude.ai. Not tried: a real phone, Safari, a real graphics card. The materials suite of alpha 18 has still not had the machine to itself.

## Alpha 18: a meadow you can lose something in, a horse to look for it on, and streets built by rules

_2026-12-28_

- Grass is drawn blade by blade, in clumps, with twelve mixtures from lawn to reeds. It bends in gusts that cross the field, gives way under feet, hooves and wheels, and stays lying where somebody walked. A brush mows, combs and sows it.
- Trees are grown: boughs reach for the free light, twigs branch by one rule, leaves are cut out of high-resolution pictures, flutter one by one and let the sun through. Nine species, each from a seed, and a bench to make your own. The demos wear them.
- There is a horse. Walk up, mount, ride through walk, trot, canter and gallop, jump. The high pasture and The paddock are built round grass and horse.
- Seven new demos: The high pasture, The paddock, The long road (five letters, five gates, before dark), Tumbledown (throw yourself headlong), Under the cherries, The koi garden and The tea house. The hamlet is furnished, and its villagers are new people.
- Five older demos are built anew. Dockside dash runs along a harbour mole with cranes, sheds and a tug behind it. Quayside circuit is a real road between a harbour and fields. Meadow ring has a watch tower, four farmsteads and a wall of light that closes in over the hills. Island rings is a flight up a channel between cliffs. Yard sling stands in a farmyard.
- Two new things to build with: a road that follows the places you give it, with kerbs in its bends, and level land by the sea for a quay to stand on.
- Houses, streets and bridges are built by rules: draw a line and a street stands there, each house another one, down to the last tile. Drag a corner, roll it again, dress it with what lies about.
- Twenty-one new props, among them a camper van, a tractor, a harbour tug, a market stall, a stove that burns and a bell that swings. Racing cars, boats and the tractor have somebody at the wheel, and eight of the models can be painted another colour.
- You can get into things: in The yard and The depot walk up to the camper van or the tractor, get in, drive over the meadow, and get out where you like. Any car or boat you place can be got into.
- A world can run on Jolt instead of Rapier: whoever is knocked down falls as a body does, cloth hangs, soft balls squash.
- Five more people to place: a child, a merchant, a cook, a monk and a warden. They, and others of the cast, now play the parts that drawn figures had in the high pasture, The paddock, The koi garden, Under the cherries and the settlement.
- Somebody of your own: bring a model of a person as a .glb, mark a few joints, and they walk, fight and talk with everybody else’s moves.
- The view keeps out of walls, people and things stand on the ground on a phone too, and rain and snow bring a closed sky.
- A loading screen of its own comes before every world and every game: its picture, a gauge, and what is arriving just now. The work behind it is cut into small pieces, so the screen keeps moving where the page used to stand still for the whole of it (measured with a processor drawing, the longest pause in the heaviest world is two seconds of eighteen), and one can go back to building at any moment. Between building and playing the same land, houses, trees and shaders stay, so Play begins sooner.
- Notices are toasts: one component for the studio, the player and the games, with progress, Undo or another button where one helps, in the look of the game that is played.
- Less to draw: people far away are drawn with a fraction of their triangles, models share one shader, floating things ask the waves less, and a world opens where its game begins.
- On a phone the picture is worked out more thriftily: the sky is painted last and only where it shows, and clouds, grain, shadows, glow and smooth edges take fewer looks. The yard now costs less than in alpha 17; the meadow, the hamlet and the circuit about half as much again, for all that grows there; Dockside dash two and a half times its plain forerunner. (Measured with a processor doing the graphics card’s work, not on a phone.) What a phone holds on its graphics card while a world is played: the yard 127 MB (153 before), the circuit 162 (167), the alley 174 (164), the hamlet 142 (64: eight villagers who are somebody each), the dash 166 (73: a harbour). Models’ pictures wider than 1024 are made smaller there as they are opened.
- Checked before it went out, with a processor doing the graphics card's work: every suite that needs no browser (templates won by their robots, physics on both engines, people, trees, grass, loading, the horse's page, twelve worlds with nobody missing); in a browser the studio, the games (43 checks on a computer's window and 43 on a phone's), fights, turns, rules, sound, lessons, the modeler, toasts, loading, trees, the sky, Jolt, the no-card path and the plate for a picture that stops; and all 28 worlds opened and played in the page as it is packed for claude.ai, which found that Jolt was not started from its pack and had it mended. The materials suite takes twenty minutes here and was still running. Not tried: a real phone, Safari, a real graphics card for the grass and the trees.

## Alpha 17: eighteen new people, The strait, a real sky, deep surfaces, and the flat with a story

_2026-12-28_

- Eighteen new people, generated through Higgsfield and given Arcadia’s own skeleton: a courier, a dockhand, a pilot, a racing driver, a fisherman, a weaver, a swordsman and more, and two that are furniture, a tall clock and a wardrobe on legs. Each walks, runs, fights, sits, waves and talks, as the player or by itself. They are on the People shelf and have parts in Meadow ring, The toll, The gatekeeper, Lock and key, The strait, Island rings and The flat.
- The flat has a story now, Moving day. You are the courier. Three things are still to be fetched for Mrs Abel, and each one wakes a piece of furniture. Fights are played in turns: walk on a board, see the chance before you throw, look for something to stand behind.
- The strait is new: a sailing race between two islands in late light, on real waves, against two others.
- Land can be worn by water: erosion cuts gullies and ridges into any hill. Water has waves that boats ride, foam where it breaks and colour by its depth.
- The sky can be worked out from how light scatters in air: noon, dusk and night come from the height of the sun, with clouds that have depth and throw shadows. Grading has wheels for shadows, midtones and highlights and takes .cube files. Motion blur can be switched on.
- Fifty surfaces, twenty of them new. Bricks, cobbles, rock and wood have real depth: joints sink in, one stone hides part of the next, and they shade each other. Any surface can be mossy, wet, dusty or snowed on.
- What is out of view, hidden behind something or too far to matter is no longer drawn. On a strong graphics card at full HD, Quayside circuit went from 687 draws to 198 and from 6.2 to 3.8 thousandths of a second a picture, the depot from 6.1 to 3.1, the yard from 5.0 to 2.3.
- Settings are in pages now, with a page that lists every technique, a switch for each and what it costs. All of it is there for Claude too, in the chat and through the MCP server (36 tools).
- A world can be saved as a file and opened again. In the Claude desktop app the studio can be installed as an app of its own for Mac, Windows or Linux, with its own window and menus.
- On the graphics card every page check passed: 803 on WebGPU and 242 on WebGL 2, with 316 of the engine and a robot winning every game. The packed page now in the studio passed 41 more. Three counts in the tests had to be corrected for the new tools, and two checks of the loading screen’s movement failed on the busy machine and are being run again.

## Alpha 16: two fights, with the moves from your clips on the Higgsfield character

_2026-12-27_

- Smoother everywhere: the studio’s frosted-glass panels made the browser blur the living picture again for every frame. With them the page ran at 20 to 30 frames a second even on a strong graphics card; without them, at a steady 60 at Ultra. The buttons in The alley were frosted too, so this may be what stopped it on your phone.
- For the first time the studio has been run on a real graphics card (an NVIDIA L40S rented through Higgsfield). A frame of The alley at Ultra, 1920 by 1080, takes it 1.8 milliseconds; the page’s own work takes 5 to 7. The figures for six worlds are in docs/PICTURE.md.
- The mat: three rounds on a practice yard at the end of the day. The toll: three people who stand in the lane of The alley, by lantern light. Strike is one button, pressed again in time for the next blow; the other ducks. Kicks, punches, ducks and blocks are from your clips. The flinch, the stagger and the fall are made by hand.
- The generated character is in the studio as the Traveller, on the People shelf. Its jacket colour and height can be set, and it can be played or run by the computer in any world. It is the hero of The alley too. A phone fetches 1.3 MB for it, a computer 3.4 MB.
- The Traveller and every character designed here now walk by setting their feet down: each foot stays where it is put, and the hips, back and arms follow.
- In a fight the view leans round so that both people are seen, the opponent’s name and strength are shown, and a blow that lands is felt.
- The guard for games that stop dead now asks the graphics card itself whether it has finished its pictures. A phone’s card can stop without a word while the page goes on asking; after eight seconds the page now says so and offers to reload.
- What took the moves from the clips is in the source as a tool (tools/mocap), so other clips can be used the same way. Your clips are not in the studio or in any archive.
- Checked: 1,241 browser tests on WebGPU at the size of a desktop and of a phone (most of them on the real card), 153 on WebGL 2, 44 against the server on this machine and 410 without a browser. All of them passed.

## Alpha 15.2: the camera at the shoulder holds on a slow device

_2026-12-27_

- In The alley and The overlook the camera follows close behind. Below about fourteen pictures a second its easing became unstable, and it flew off, twice as far with every picture. On a slow or busy phone that would look like a game that has stopped. It is worked out exactly now and holds at any rate.
- This may or may not be what you saw on your phone: your screenshot shows the camera where it should be.
- The new check plays at ten pictures a second with each of the four cameras.
- Checks for this release, with software drawing in Chrome: 160 on WebGPU, all passed (every quality and every camera, then The alley, The overlook, the game loop and the studio on a phone screen). The checks that need no browser pass too.

## Alpha 15.1: High and Ultra quality draw again

_2026-12-27_

- On a computer drawing with WebGPU, choosing High or Ultra left the picture blank: the sun’s shadows at those two settings are made only when the first surface is drawn, and the engine asked for them one step too early. After that first step they would also have stood still while things moved. Both are mended.
- No check had ever opened those two settings the way a person does. One does now: it opens all four qualities, on a desktop and a phone screen, and looks whether a shadow goes with what throws it.
- Checks for this release, with software drawing in Chrome: 204 on WebGPU passed (all four qualities on a desktop and a phone screen, the guard, the studio, the game loop, The alley, The overlook, a game by itself), after two that read the release name were corrected for a name with a point in it. The checks that need no browser pass too.

## Alpha 15: a guard for games that stop dead; controllers; an MCP server; The overlook; creative styles

_2026-12-27_

- You reported The alley getting stuck on your phone. I could not reproduce it here, so the cause is not known. What was added: iPhones and iPads are drawn with WebGL 2 first; a picture that stands still while the page is awake is noticed and said, with the fault if there is one; a game that dies is drawn another way the next time; and the World menu has a Draw with choice.
- The controller designer: lay out what each button and stick does, over USB or Bluetooth, and teach it a pad it does not know. No real controller has been connected to it, and inside Claude’s own frame a page may not be allowed to see one.
- An MCP server with 32 tools and the worlds as resources: an agent can start, change, check, play, save and build worlds. It passes its own end-to-end tests. It has not been run against Claude Code, Claude Desktop or any other real client. Not there: sign-in by OAuth, the older HTTP+SSE transport, picking up a broken stream, long-running tasks.
- The overlook: a new world. A spur above a valley of mist, three people in long robes, ink lines and flat bands of colour. Its movement has been measured, not watched.
- Eight creative styles for any world: Plain, Film, Traced, Painted, Comic, Ink wash, Sketch, Noir. A computer with no graphics card draws every world plain.
- Checked on alpha 15. On WebGPU: 1,141 browser checks in the whole run, of which seven failed (six because a test still counted the old number of characters and bones, one a status line that was a frame late); all were mended and run again, and pass. The guard’s own 28 checks pass on the final files, as do the studio, The overlook, a phone’s player and the lessons, run again on them; the other suites were run before the guard went in. On WebGL 2: 551 pass. 88 against the local server, and every engine and studio test. Not checked, because it cannot be here: a real phone, Safari’s engine, a real graphics card, a real controller, a real MCP client.

## Alpha 14: speed with no graphics card; a loading screen and dialogs in the game’s own style; rules on a clock

_2026-12-27_

- A computer with no graphics card is now drawn for. Until now it was given the same picture as a phone, by the same means, and it could not keep up: The yard took about 2.2 seconds a frame and The alley 7.7. The page now knows when its picture is made by the processor, and gives it one it can afford: WebGL 2 (about five times quicker than WebGPU when both are worked out in software), no shadows, no grass, a plain sky, plain materials, and fewer, larger pixels. Measured here in a window of 1280 by 800: The yard 39 thousandths of a second a frame, The alley 76, The long night 17, Dockside dash 18, Kawabe hamlet 26.
- A still picture sharpens. While anything moves, the picture is made of fewer, larger pixels; half a second after everything is still, it is drawn once with every pixel. So a world can be read and built in at full sharpness on a machine that could not turn it at that.
- A phone at rest draws every other frame. When nothing in the world is moving and nothing is being touched, a phone or tablet draws half as often, and goes back to every frame at the first touch.
- The quality follows the machine by rules that are written down and tested. Pixels are given up before a whole step of quality; whatever is given up must buy something, or it is given back; a screen that only shows thirty pictures a second is not mistaken for a slow machine; a desktop that started at Medium is tried once at High. 26 tests hold the rules against made-up machines. No real machine was tried.
- The Quality picker says what Auto has chosen, and This page (World menu) lists every change the page made to the quality by itself, with why.
- The page arrives behind container doors. A hazard-striped seam, the name on a bolted plate, a gauge of 24 cells that fills as things arrive, four lamps for the four things it waits on. The doors part when the first picture is ready. It was sent to you as a short film on 27 December.
- Dialogs come and go the way the game’s own things do: they rise into place and fall away, on a phone as a sheet from the bottom edge; the end-of-game card is stamped in. On a device that asks for less motion nothing travels: a dialog’s cover fades and that is all.
- Rules on a clock or a count. A Timer does one thing after a while, once or again and again (“Wave {n}” brings Wave 1, then Wave 2). A Counter does one thing when something has happened so many times. Both can show on the HUD. A sixteenth template, The long night, is built on them: hold a shrine court while the bell brings three waves. An eighth lesson, Waves on a clock, has you change the clock yourself.
- Bots that go round things. A chaser used to walk straight at you and stop against the first wall; it now feels for a way round.
- A fault found by the full run, and mended before release. A game exported by itself asked the server for the World menu’s sixteen template pictures, which such a game does not carry. The cause was the new dialogs: a closed one now stays laid out, so that it can leave the way it came, and the pictures inside it were fetched at once. They now wait for the menu to be opened. The studio itself starts sixteen pictures lighter for it.
- A hazard of mine in the builder, closed. tools/build_web.mjs empties the folder it builds into, and until now it emptied whatever folder it was pointed at. It now refuses a folder that holds files and is not one of its own builds (unless told --replace), refuses outright a folder that holds the repository, and marks a build as its own from the first file. If you run the builder from the alpha 13 archive, point it at a new folder.
- docs/PICTURE.md says what each kind of device is drawn with and what was measured.
- Alpha 13’s promise kept: the rest of the WebGL 2 list was run after that release. 308 more checks, all pass, which makes 465 on WebGL 2 for alpha 13.
- Checked on alpha 14: the full WebGPU run was 1,058 browser checks, of which one failed (the exported game above). After the mend, the seven suites it touches were run again on the final files, 218 checks, and the export suite once more after the builder’s change: all pass. So 1058 checks pass on WebGPU; 840 of them ran on the files as they were before that one mend. On WebGL 2: 473, all passing on the final files; the dialog suite failed one check there the first time, while another job of mine was loading the machine, and passed when run again alone. 88 against the local server, 273 engine and studio tests. Not checked, because it cannot be here: a real phone, Safari’s engine, a real graphics card, a screen that really shows thirty pictures a second, the real artifact host.

## Alpha 13: one thing sets off another; a page that says what is wrong; the source to take away

_2026-12-27_

- One thing sets off another, by name. A plate you step on, something you pick up, a foe you defeat or a word with someone can now take a named thing away, bring one that was waiting, or set a waiting mover going. So: a plate that slides a door open, a foe whose defeat brings a key, a gate that wants the key and uses it up.
- Hidden now means waiting. A thing marked Hidden that something brings is out of the game until it is brought; any other hidden thing is in no game at all. That also puts a fault right: in the page, a hidden thing used to stand in play as a wall nobody could see. The screenless runner left it out, so the bots never met it.
- A key is a pickup that gives nothing and is carried. A trigger can need one by name: without it, it says what it wants; with it, it opens and the key is used up. The HUD shows what you carry. A door is a mover that waits and goes once. A quest step can be “take Key”, and reaching a thing that has a trigger now means its trigger has fired.
- The studio says when a name answers to nothing: under the behaviour in the inspector, and in what chat is told when it checks a world.
- A fifteenth template, Lock and key: a walled court, a plate that opens the first door, a knot of thorn whose defeat brings a key, a locked gate, a shrine. A bot wins it with no screen. The seventh lesson, A key and a door, has you build the same thing yourself in nine steps, and a script walks it to the end on a desktop and a phone.
- When the graphics card lets go of the page, the page says so. A phone that runs short of memory takes the picture away from a page, and until now the view simply froze or went black: the other way a place can seem not to load. Now: The picture has stopped, why, that your world is kept, and a Reload button. A baked place that was up when it happened is held back at the next start rather than fetched unasked, so the studio cannot be caught in a loop of fetching it and falling over. Tested on WebGL 2 by really losing the context (the browser has an extension for exactly that); on WebGPU the renderer is told a device was lost, the way its own backend tells it.
- This page. The World menu now ends with what this page is: which release, WebGPU or WebGL 2, the quality, the graphics card’s name, the screen, what the page is holding on the card (pictures, megabytes, meshes), the world and where its place stands, and the last things that went wrong, with a button that copies it. The release is on the start card too. If something will not load, that is what to send me.
- The alley opens from behind the wanderer. In the editor a world used to open from high up and far off, which for a lane between houses is dark roofs in fog: on a phone it looked as if nothing had arrived. A world filmed from the shoulder now opens from there, a little further back than in play.
- When the picture stops, so does the sound: the music and the weather no longer play on under a frozen view.
- Patient fetching for everything, not only places. Models, pictures and people are now fetched the way the alley has been since alpha 12: given up after 40 seconds of silence, asked for three times in all with a pause between (longer each time, and as long as a server asks for when it says it is busy), and a failure names the file.
- On a phone, the hairline HUD’s title no longer sits on top of the first line the player is told.
- One game by itself, as a folder. The web builder takes a world and makes a page that opens as that game and holds only what the game uses: Dockside dash is 12 MB against 43 MB for the whole studio. Checked 18 of 18, including that nothing it does not use is inside.
- The source, ready to take away, sent as two archives: the code (1.3 MB) and the models, places and libraries (about 64 MB). A README, the browser tests inside the repository with how to run them, the asset pipeline written up with a fetcher for SimReady, the release notes (docs/CHANGES.md, these very notes), and no path left that names my machine. Left out on purpose: my working log, the two reference pictures, the local server’s throwaway key. A check looks for that key in every file before the archive is made.
- A fault of mine in the making of it, caught before it left: the list of files for git to ignore said “dist” anywhere, which would have dropped the ruv-FANN library’s own folder from the repository. It now names only the builds at the top.
- Alpha 12’s promise kept: the rest of the WebGL 2 list was run after that release. 289 more checks, all pass, which makes 503 on WebGL 2 for alpha 12.
- Checked on alpha 13’s own files, all passing: 895 browser checks on WebGPU, 157 on WebGL 2, 88 against the local server, 230 engine and studio tests. Not checked, because it cannot be here: a real phone, Safari’s engine, a real graphics card, the real artifact host. One change went in after the full run, the alley’s opening view. The nine suites that open the alley or whose tests were corrected were run again on the final files (317 of the 895 on WebGPU), as were all 157 on WebGL 2 and the 88 against the server; the other 578 were run on the files as they stood before that one change, which adds a single branch taken only by a world filmed from the shoulder. The rest of the WebGL 2 list follows the release, as last time.

## Alpha 12: The alley and the trap it set; people who answer; a gamepad

_2026-12-27_

- The alley was reported as not loading, and it set a trap. With exactly the files the studio page serves it does arrive and play here, at a phone’s size, on both renderers. Two things were wrong all the same. While its 38 files (16 MB) arrived, the page showed an empty dark view and said nothing, and one lost request left it waiting for ever. Worse: the browser keeps the last world, and the studio waited for that world’s place before showing anything at all. So once The alley had been picked and could not arrive, or was more than a phone could hold, the studio itself stopped opening on every visit after.
- What is changed. The studio opens at once, whatever world it kept, and a model that is slow or missing no longer stops it either. A place says how far along it is in the middle of the view (files and megabytes), then that it is being built. A request that falls silent for 40 seconds is given up and made again, three times in all; a failure names the file and offers Try again. When the page opens on a place this device has never managed to fetch, the place is held back and offered (Fetch it), with the World menu in reach; one that arrived and stayed up is fetched unasked next time, and has to prove itself again on each visit.
- Lighter on phones. The alley’s tiling pictures are made at half size as they are decoded (a quarter of their memory: about 53 MB on the graphics card in place of 212), two at a time in place of all 36 at once, and each decoded copy is let go once the graphics card has it. The baked light stays whole. The world that was there before gives up its models before the new place is unpacked, not after.
- What could not be tested here: a real phone, Safari’s engine, and the real artifact host. So I do not know which of these was the case on the phone that reported it. The page now says where it stops.
- People who answer. Someone who talks has always had a line to say. Give them a persona as well (who they are, what they know, how they speak) and, where Claude can be asked, the player may answer: a field appears, and Claude writes the reply in that person’s own words, knowing the game’s aim, where the player stands in it, and what the two have said so far. Where there is no Claude they say their line and no more, so no game depends on it.
- What keeps it honest and small. The field says “Claude writes the reply” in every look of the HUD. If a player sincerely asks whether they are talking to a machine, the rules have Claude say so plainly. A reply is at most three short sentences of plain speech, and one that carries a web address, an email address or a telephone number is not said at all. What a game’s author wrote about a character is given to Claude as a description, not as orders; what the player types is quoted as words. A game answers at most 40 times.
- Talk can earn something. Someone who talks can do one thing for the player, once: give score, mend health, take something away (a gate, a wall) or end the game as won. Write what earns it (“the player answers the riddle: a river”) and, where Claude listens, Claude judges whether the talk has earned it; the game then does it. Where there is nobody to judge, they do it on being spoken to, so every game can still be finished.
- A fourteenth template built on that, The gatekeeper: a walled court, a shrine inside, a gate, and a keeper who asks a riddle. Inside Claude you must answer him; anywhere else he lets you through. A bot wins it with no screen, and a test plays it with a stand-in for Claude: a wrong answer leaves the gate standing, the right one takes it away.
- The hamlet’s four speakers have personas: Elder Sato, Aiko the weaver, Daichi the smith and the storekeeper. A sixth lesson, Someone to talk to, has you speak with them and then write who one of them is.
- docs/WORLD.md: the world file in full (every setting, kind, behaviour and goal), written by a tool from the tables the studio and the game themselves read, so it cannot drift from the code.
- A gamepad in play: the left stick or the d-pad moves, the right stick looks round, A is the main button, B the second, Start stops; in a car the triggers are the accelerator and the brake. A stick resting a little off centre moves nothing, and in the editor a gamepad does nothing at all.
- A game seen by itself now says how it is played, under its Play button, in the words of what is in your hands: keys, a touch screen or a gamepad. The words are worked out from the world file by the rules the game itself uses, and a test holds them against the game’s own buttons for every template.
- The main button reads Talk beside someone who talks, and Answer when they can be answered.
- Not tested, because it cannot be here: a real gamepad (the tests hand the page a stand-in in the shape browsers give); whether claude.ai’s frame lets a page read a gamepad at all; and an answer from Claude itself (the tests use a stand-in that keeps what it was asked and answers from a list).
- A mistake of mine, found and put right. Five of the browser suites (chat, the modeler, the character designer and the two sound suites) had the released folder written into them, so when I ran them “on the working copy” before alpha 11 they tested the release before it. For alpha 11 that was 164 of the 713 WebGPU checks I reported. They now test the folder they are told to. Run again on alpha 11’s own files, all 164 pass; one of them had been holding an out-of-date number (98 kinds of thing where there are 119), which the wrong aim had hidden. Earlier alphas were run on the released folder after merging, and are not affected.
- Checked: 862 browser checks on WebGPU, 214 on WebGL 2, 206 engine and studio tests. Said exactly: 539 of the WebGPU checks were run before the change to how a place is fetched and not again after it (people who answer, the gamepad, the lessons, chat, the modeler, the character designer, sound); the other 323 (every template played, worlds left and returned to, the studio and a game by itself on a phone, the server suites, and 60 new checks of the alley arriving) and all of the WebGL 2 ones were run after it. The rest of the usual WebGL 2 list is run after this update and reported here. The server’s own 131 tests were not run again: nothing in the server changed.

## Alpha 11: 21 more real-world models, shelves that hold things, a depot

_2026-12-27_

- 21 more models from NVIDIA’s SimReady dataset, 45 in all: a pallet rack, lockers, two ladders, a stove, barrels and crates, chairs, stools and tables, a monitor, a toaster, barriers, posts and signs, a tricycle, a marble, a baseball. Each was converted, simplified and given its collision shape here. docs/ASSETS.md lists every one with its source file, size, weight and triangle count.
- Shelves are real. The conversion finds the flat decks of a model (a rack’s shelves, a table top, the floors of a locker) and gives each an exact collision slab, so a carton set on a shelf stays on it. “Set down” (it was “To ground”) rests a thing on whatever is under it: a shelf, a table, or the ground.
- A new template, The depot: three racks loaded with cartons, lockers, ladders, pallets, a desk and a sitting corner. 107 things, 98 of them loose, all at rest within two seconds. The Quayside circuit is dressed with the new models too: a tyre rack, fences, posts, barrels on the pallets.
- The Add shelf can be searched, by name or by what a thing is (“chair”, “ladder”, “container”: the class NVIDIA gives each model).
- Chat knows the shelves: the catalogue it reads gives each model’s decks, and its rules say how to stand a thing on one.
- The page lets a world go when you leave it. Before, it kept every model, picture and baked place it had ever loaded: a tour of five worlds in one page (the alley, the yard, the circuit, the hamlet, an empty meadow) climbed from 3.0 to 3.4 GB and went on climbing. Now the same tour stays between 2.7 and 2.8 GB, the size of its largest world, and each world comes back whole when you return. Measured on my software renderer, which keeps freed memory for itself rather than handing it back; what a real graphics card does I cannot measure here.
- A link can no longer point the studio at a server of its author’s choosing. The address in a link (?cloud=) is now believed only on a developer’s own machine or when it is the page’s own; a hosted page keeps to the server it was built for. Nothing is hosted yet, so nobody was exposed; it is closed before anyone could be.
- For this batch I downloaded 22 assets (757 files, 799 MB) from huggingface.co/datasets/nvidia/simready-assets. 21 are used; one workbench was left out as too heavy for a phone (248,000 triangles after simplifying).
- Checked: 713 browser checks on WebGPU, 381 again on WebGL 2, 184 engine and studio tests, and the server’s own 131.

## Alpha 10: a game by itself, three more lessons, and the studio with a server

_2026-12-27_

- A game by itself. World, See it as a player would: the studio is put away and what is left is a title card, Play, the game and a small menu (sound, start again, full screen, back). Esc brings the studio back. A published game opens this way for whoever has its address.
- Three more lessons, each of which plays a finished game and then changes it: A fight you can change (make a fighter tougher, close the ring faster), Grow a town (build a house and a field, then give yourself a richer start), Teach a car to drive (drive, watch the white car earn the wheel, keep what it learned). The welcome offers the one that suits the game you picked. Walked from start to finish in the tests, on a desktop and on a phone.
- The World menu shows every template with its own picture. Until now only the first six had one: the pictures were wired to six names, and every game added since showed a blank square.
- With a server (not in the claude.ai page, which may not reach one): sign in, and a world is kept as a project and saved as you work, by sending only what changed. Two devices on one project keep each other's changes. Publish gives the game an address anyone can open. A mark on the World button says whether it is saved. All of it runs against the Cloudflare Worker on this machine; nothing is deployed.
- Chat through the server, for a page outside claude.ai: the server holds the model key and counts each request against the account's day. Proven only against a stand-in that answers with canned text: it has never asked a real model.
- Pulse in the Sound section, through the server. I asked pulse.ruv.io's public endpoint what it offers, read only: a song directory, and a link that opens Pulse with a direction already written. So the studio writes a direction from the world, Pulse returns the link and says what going on would cost there (a sketch was free; a minute of finished music was quoted at 19 Pulse credits), and you bring the exported file in. Nothing is made or charged by asking. The server has so far only talked to a stand-in that answers in the shapes the real one gave.
- A slip of my own, caught by the tests: a new setting on the chat was hidden by a function of the same name inside it, so chat through the server could not work. The check that reads every module now looks for that kind of collision.
- Checked: 675 browser checks on WebGPU, 362 again on WebGL 2, 174 engine and studio tests, and the server's own 131.

## Alpha 9: a ring, a settlement, and a car that learns

_2026-12-27_

- Meadow ring: last one standing. Seven in a meadow with containers and walls for cover. Hold Shoot and you turn to whoever is nearest ahead and keep facing them while you move; bolts are spent on the first thing they meet. Six bots fight you and each other, a ring of light closes on the middle and bites whoever is outside it, and Wall raises cover a step ahead.
- Kawabe settlement: the building game. Nobody is played: the view is a map you slide with a finger. Choose a building, tap the ground. People need houses and food; wood and stone build more; a hamlet becomes a village and then a town. Ten kinds of building from Kawabe, each with a price and a job.
- A car that learns: in Quayside circuit the white car has a Mind. It watches how whoever plays drives and trains a small network as the race goes on (six numbers in, twelve between, two out, in ruv-FANN’s own format). It is given the wheel as what it learned earns trust, the game’s own pilot takes over when it loses its way, and Keep what it learned stores the network in the world. It usually ends up faster than its teacher.
- In the studio page a Mind learns on a plain JavaScript twin of ruv-FANN: given the same network, its answers match the WebAssembly’s to within 0.00002, and the two learn alike. The standalone build uses ruv-FANN’s WebAssembly itself. The WebAssembly is a binary I cannot read, so it is not in the studio page until you say it may be.
- Four new behaviours to build with: Shoots, Builds, Ring and Mind, and a new goal, grow. Each of the three games is a template made of them, so all of it can be changed.
- The installable web build was built and run for the first time: 10 of 10 checks, including opening and playing the alley with the network gone.
- Checked: 465 browser checks on WebGPU, 262 again on WebGL 2, and 146 engine tests. A bot plays each of the twelve templates and must win.

## Alpha 8: sound, a welcome, two lessons

_2026-12-27_

- Every game has sound: music the engine writes bar by bar in one of seven styles, the air of the place (seven of them), and 32 effects placed where things happen. Each template has its own. A Sound section in the world’s settings chooses them; a switch in the bar turns it all off.
- Your own music: bring in a file (a Pulse Studio export, for one) and it plays in place of the written music in that world. It is kept in this browser, not in the world file.
- All of it was made from recipes and checked by measurement: length, level, where the energy is. I cannot hear, so nobody has listened to a single sound.
- A first visit is asked what it would like to make, with a picture of each of the ten templates, then offered a first lesson (twelve steps: add a coin, set a goal, play, win) and a tour of the studio (seven). Both work on a phone, where the sheet now fills the width.
- A defect found and fixed. In Alpha 7, pressing Play before the alley’s files had arrived dropped the wanderer through the world. Play now waits for the place and starts by itself when it is there.
- Checked: 14 suites on WebGPU (389 checks) and 8 of them again on WebGL 2 (260), with nothing logged but one known note from the software driver, and 122 engine tests.

## Alpha 7: a slingshot game, a hamlet with a quest, and stacks that stand

_2026-12-27_

- Yard sling, in the manner of your terds.ruv.io and original: five stacks of SimReady props with a cone or a sign on each, eight throws, a burst in flight, a bonus for throws not used. A bot wins it in 15 seconds with five throws.
- A defect found and fixed. In Alpha 6, when Play started, a stack that had something resting on a rim or on slats (a crate on a crate, cartons on a pallet) sank through the floor and burst apart. The yard and the circuit both did it. The tests had only checked stacks the other way round; they now check both.
- Kawabe’s hamlet is a template: houses, a mill, a bridge, a shrine, people to talk to, thorns to break, a quest in five steps. The HUD gives the way to the next step.
- The alley was baked again (framed far windows, lightmap 21 texels a metre) and has light shafts on the High tier: 242 draws, 1.50 million triangles.
- Checked: 252 browser checks on WebGPU with no errors or warnings, the same 252 on WebGL 2, and 112 engine tests.

## Alpha 6: the alley, built to ADR-001

_2026-12-27_

- A baked set: 140 thousand triangles modelled by script, unwrapped and lit in Blender Cycles (two lightmaps and a grid of probes), packed with Meshopt and KTX2, and a text form of every file for hosts like this one.
- The hero file was missing, so a stand-in walks: rigged in Blender, idle and walk clips, verlet cloak at 60 Hz, feet placed by IK. A real hero replaces one file.
- High tier, fixed camera: 238 draws, 1.49M triangles, 156 MB of textures as KTX2. All nine browser suites pass on WebGPU and on WebGL 2.
- Found on the way: the test scripts had been recording errors but not warnings. Fixed; the one real warning it uncovered is fixed too.
- Not measured: frame time. This machine has no graphics card.

## Design system, 3D modeler and character designer

_2026-12-26_

- The studio is rebuilt on a design system: tokens, components, icons, six HUD looks. On a phone the panels are one bottom sheet; on a wide screen, two columns.
- A 3D modeler inside the studio. Shapes are joined, cut, overlapped or painted with smooth blends; the result is a mesh with a collider that you place like any model.
- A character designer on a real skeleton. What you design is the player or a bot, and wears things you modelled.
- Chat has two more tools, so Claude can model things and design people through the same undoable commands.
- Picture: cascaded shadows, water you can see into, light through leaves.
- Checked: 234 browser checks on desktop and phone layouts and 94 screenless tests pass. The designer, modeler, studio and game suites pass on the WebGL 2 path too, with the same picture. The updated page was opened in the real artifact viewer, modeler and designer included.
- Not checked: a real phone, a real graphics card (no frame rate yet), chat against Claude itself.
- Limits: the people are stylised toy figures, and each is 60 to 100 thousand triangles at full detail.

## The engine moves to three.js

_2026-12-26_

- three.js r188: its WebGPU renderer where the browser has WebGPU, WebGL 2 where it has not. The studio no longer needs WebGPU.
- Physically based materials everywhere; a sky with clouds, sun, moon and stars that also lights the world; haze that meets the horizon; exposure that follows the hour.
- Four quality tiers, chosen under World, then Picture on this device: low (bloom, FXAA), medium (+ ambient occlusion), high (+ reflections, temporal anti-aliasing, depth of field), ultra.
- Kawabe's people now stand on a real skeleton (19 bones) and play their clips as bone turns: the base the character designer needs.
- All 156 browser checks and 37 screenless checks pass on the new renderer. Not measured: frame rate, which needs a real graphics card.
- Two slips in three r188 found and worked round (per-instance data made from a plain array is bound per vertex).
- Earlier the same afternoon: land with hills, valleys, islands and water; a ray-cast car with a racing circuit and three bots; an aeroplane with a ring course.

## Behaviours, rules and the first game

_2026-12-26_

- A world becomes a game through behaviours on things (11 so far) and a goal on the world: collect, reach, clear, survive or race. All of it is data the inspector and Claude edit.
- The game runs the same with no screen. A bot plays Dockside dash start to finish in a quarter of a second of computing, which is how a level is proved finishable before anyone is handed it.
- New game pieces: coin, gem, heart, star, finish flag, gate, ring, spikes, platform, and one of Kawabe's still ones as a foe.
- Found and fixed by measuring: walkers could start sunk into the floor and stutter (they moved at about 60% of their pace on a roof), and rode moving platforms unevenly. Both are exact now and held by tests. The yard build from this morning still has the stutter.
- Checks: 14 game tests with no screen, 21 in a test browser on desktop and 21 on a phone layout, 28 + 30 studio, 34 chat, 12 command-layer.
- The Cloudflare back end finished building: 131 tests pass locally. Nothing is deployed.

## Studio alpha

_2026-12-26_

- A world is now a document: 83 things for the yard, each with a kind, place, body and settings. Every edit is a command that can be undone.
- 44 kinds to add: 24 scanned models, 18 made kinds (shapes, walls, containers, markings, trees, a meadow belt) and 2 people.
- Handles: drag to move on the ground, yellow to turn, white to lift, blue to size. On a phone, a thing is moved in preference to a handle hidden behind it.
- Chat edits through four tools and falls back to a one-step plan where a viewer cannot run page tools. Locked things are left alone.
- Checks: 28 desktop, 30 phone, 30 chat, 12 command-layer. Chat was tested against a stand-in that enforces the documented rules, not against Claude itself.

## Models repacked so the yard can be shared by public link

_2026-12-26_

- Geometry is now plain JSON and textures are JPEG files; the earlier .glb files were not served to public-link visitors.
- Pallet stacker cut from 152,078 to 60,828 triangles, bicycle to 38,428. Whole asset set: 8.2 MB, was 14 MB.
- Every pack is decoded and compared with its source: largest position error 0.015 mm.

## Research report delivered

_2026-12-26_

- Five strands, 205 sources. Main finding: nobody ships editor + chat + verification + export together.
- pulse.ruv.io is a music studio with a small public MCP, not a generation API.
- The report recommends three.js with a WebGL 2 fallback; the build keeps Kawabe's renderer for now. Owner's call.

## Runtime 0.1 playable: Arcadia yard

_2026-12-26_

- Kawabe's renderer, wayfarer and scenery in a reusable engine, with textured models and Rapier physics.
- Colliders refined so stacks stand: exact boxes, flat bases, rolling resistance.
- Tested in a software-rendered browser only. Not yet run on a real phone.

## Engine core lifted out of Kawabe

_2026-12-26_

- Renderer, mesh builder, figure and animation copied by script, with Kawabe itself untouched.
- 24 SimReady assets converted from OpenUSD with materials rebuilt from OmniPBR.

## Mission started

_2026-12-26_

- Research launched in five parallel strands.

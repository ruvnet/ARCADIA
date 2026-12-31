# Waves that break, and surfing them

Any world with a sea can have waves that stand up, curl over, land and run in as white water. They are an ordinary thing of the world (**Effects → Waves that break**), so they can be moved, undone, asked for in the chat and changed over MCP. Why they are built as they are: `docs/adr/ADR-016-breakers.md`; why surfing is counted as it is: `docs/adr/ADR-022-surf-tricks.md`; why a place has goals: `docs/adr/ADR-028-goals-for-a-place.md`.

## A place where waves break

`water:break` is set down in the sea where the waves are to begin to break, at the water's height, and turned the way they go. In the editor a post, an arrow and a dashed line show where, which way, and how the break will run; in play there is nothing to be seen of it.

| Setting | What it does |
| --- | --- |
| Height (`height`) | From still water to the crest as the wave stands upright, in metres. |
| Breaks along (`length`) | How far along its crest a wave breaks before it runs out into deep water again. |
| Runs to the (`side`) | Which way the break runs along the crest, for somebody who looks the way the waves go: right, left, or both ways from the middle. |
| Runs along at (`peel`) | How fast, in metres a second. Slow is kind to whoever rides it: 4 to 6 is easy, 8 is hard work. |
| Crumbling to hollow (`character`) | 0 spills down its own front, 0.5 curls over, 1 throws its lip out and leaves a tube that lasts. |
| Between waves, Waves in a set, Between sets (`period`, `waves`, `lull`) | Waves come in sets, with a lull after each. |
| How different (`vary`) | How much one wave differs from the next in height, kind, pace and moment. |
| Spray blown back (`blown`) | How strongly a wind off the land takes spray and mist from the lip and carries them back over the wave. |
| Begins small (`build`) | The first set is small and kind, the third is as large as the height says. |
| Dolphins, Whales, Seabirds (`dolphins`, `whales`, `birds`) | Who lives there: up to 8, 2 and 30. See *Who else is in the water*. |

A wave of 2 m goes at about 8 metres a second and is lower where the water is too shallow for it. While it breaks along 90 m it comes in by some 130 m, so leave that much sea before the beach. Two to six metres of water where it begins is right. A world can have four such places.

The land **Bay** (`settings.ground.land`: `bay`) is made for this: a beach in a long bow, a bed that goes down slowly, and a headland for the waves to break off, with grass on its back, walls of rock, and a stack before its end that the sea has cut off. With land to look at beyond the edge (`settings.ground.vista`, 300 in First light) there is another headland further up the coast, and an islet.

## Kinds of wave

Six are ready made (`engine/surf/kinds.js`: `WAVES`). Each is `water:break` with other numbers to begin with, under a name of its own on the shelf, and every number can be changed afterwards.

| Kind | Height | Breaks along | Runs along at | Character | What it is for |
|---|---|---|---|---|---|
| `water:break-point` A long point wave | 1.7 m | 260 m | 5.2 m/s | 0.38 | turns, one after another, for a long way |
| `water:break-reef` A hollow reef wave | 2.3 m | 80 m | 7.6 m/s | 1 | the tube |
| `water:break-peak` A beach peak | 1.3 m | 46 m, to both sides | 4.6 m/s | 0.5 | short rides, often |
| `water:break-rollers` Rollers | 0.9 m | 160 m | 4 m/s | 0.05 | a first wave, and a long board |
| `water:break-wedge` A wedge | 2.8 m | 38 m | 5 m/s | 0.9 | one steep drop |
| `water:break-big` A big wave over a bank | 5.5 m | 150 m | 10.5 m/s | 0.75 | being towed into, and staying ahead of |

They were tried by the pilot on the bay of First light, 150 s each: it rides all of them without falling more than now and then. What it could not ride is left out or said here:

- **A point that runs along too fast.** At 1.7 m and 6.2 m/s the pilot fell on seven waves of eight: the break outruns the board. 4.8 to 5.4 m/s is ridden.
- **Shallow water.** A wave shoals: where the water is less deep than the wave is high and a little more, it is further on in its life than it would be, and the lip of a hollow one comes down on whoever is under it. A hollow wave of 2.3 m wants 2.8 m of water all the way; the bay gets that deep 70 m from the sand.
- **Over three metres a wave is raced, and towed into.** A wave goes at 5.6 m/s for each root of a metre it is high, and the water held a board back as if every wave were two metres. That is mended (`big` in `engine/surf/ride.js`: over 2.8 m the drag is less by as much as the wave is larger), and a board then goes along a big wave at about 4.8 m/s for each root of a metre: 10 m/s at 4.2 m, 11.5 at 5.5. That is hardly more than such a wave breaks along at, so there is no going back for the tube and no cutting back: a line a little above halfway up the face is fastest, and whoever holds it rides the wave out (`engine/surf/pilot.js` does, for waves over 2.8 m). See *Big waves and the ski*.

**Where there are several**, everybody waits at the one they are nearest to and shares its waves with whoever else waits there (`engine/play/surf.js`: `begin`). At one that breaks both ways they sit by turns to either hand of its peak.

**How a wave is laid** (`games/surf/places.js`: `layOf`). The place where a wave breaks runs along its crest at `peel` while the wave goes on at its own speed, so the pocket, and whoever rides in it, crosses the water at an angle to both. To have a ride begin at one place and end at another, the wave is turned by the angle whose tangent is `peel` over the wave's speed (to the other hand for a wave that runs to the right), and breaks along its crest for the distance between the two places times `peel` over the root of the sum of both speeds squared.

## Places

| Template | The wave | To do |
|---|---|---|
| `surf` First light | a hollow left off the end of a headland, at sunrise | a heat: the best two waves |
| `point` The long point | a long point wave from the headland right across the bay, in the afternoon | a session: 40,000 points in three minutes |
| `reef` Glass reef | a hollow reef wave out in clear water, at noon, with heads of rock to seaward | a list of five things to do, one after another, in five minutes |
| `town` Town beach | two beach peaks before a seafront, four others in the water | a session: 30,000 points in two and a half minutes |
| `bank` Thunder bank | a big wave far out over a bank, on a cold bright morning, and a ski to tow you in | a heat: the best two waves |
| `cove` Spray cove | a bar across a cove where waves stand up six to a set, and a small peak nearer the sand; nobody surfs here | a session on a ski of one's own: 20,000 points in three minutes |
| `dusk` Last light | rollers at sunset, on a long board | a heat with time to spare |

They are played in that order as a tour: each has five goals (see *Goals*), and its end card offers the next (`settings.game.next`), from Spray cove round to First light again.

They are all the land `bay` with another seed, height, hour and water; Thunder bank's bay is deep (`settings.ground.deep` 16, where the others have 7.5), and Spray cove's a little deeper than most (9).

## What rides on them

Whatever floats, floats on them: it is lifted by the swell, carried on by the front, and rolled about by the white water. What asks the sea how high it stands (`E.sea.waves.at(x, z, t)`) is told of these waves like of any other, and besides `v` (how the water there moves), `white` (how much of it is white water) and `roof` (how high the lip hangs over that point, or null).

## Surfs

The behaviour **Surfs** (`c.surf`) puts whoever is played, or a bot, on a board as soon as the water is deep enough.

```json
{ "kind": "figure:surfer", "c": { "player": {}, "walk": {}, "surf": { "board": "short", "help": 0.8, "teach": true } } }
```

Anybody can (`docs/PEOPLE.md`); `figure:surfer` is dressed for it. Against the sun its light stands round the edge of whoever surfs. `board` is short, fish, fun, long or gun (a fish goes faster and turns a little wider; a long board is taken by a wave sooner, glides, turns a third more slowly and does not leave the water); `color` and `stripe` paint it; `help` is how forgiving the wave is (0 to 1); `teach` lets the first wave explain itself, one short line at a time; `bold` is for a bot: how much it dares.

| | Thumbs | Keys | Controller |
| --- | --- | --- | --- |
| Go | stick | WASD or arrows | left stick |
| Paddle, stand up, snap at the lip, hop | first button | Space | A |
| Fly: held on the way up, let go at the lip | first button, held | Space, held | A, held |
| Tuck low on the wave; on a long board, walk to its nose | second button | Shift | B |
| In the air: spin | stick to the side | A, D or the arrows | left stick |
| In the air: head over heels | first button held, stick up or down | Space held, W or S | A held, stick |
| In the air: take hold of the board | second button | Shift | B |
| While waiting: let the next wave go by | second button | Shift | B |
| Lean forward for speed; tuck and hold back | | | right trigger; left trigger |

The stick points where one goes on the wave as it is seen from the shore: up is up the face, down is down it, to the side the wave is still whole is on along it, back towards the break is slower. Let go, and one rides straight along, halfway up. It stays so whichever way the camera looks.

What moves a board is what moves one: its weight, down a face that moves on under it; the water, which runs up the face; the drag of a board that skims; and the edge that keeps it from going sideways. So speed is made by dropping down the face and turning hard at the foot, kept by going up and down, and lost on the flat.

**What is counted.** Bottom turn, top turn, snap, off the lip, cutback, floater, every flight by its own name, tube (seconds under the lip, by where the lip really is), late drop, hang five and hang ten on a long board, what is played off the sea's company, and how far one rode. Each by how fast and how sharply it was done; the same again on the same wave counts for a little more than half of the time before. A wave comes to 10 at the most, the nearer the harder.

**The nose of a long board.** A long board does not leave the water, and on the open face its second button does not tuck: it walks them to the nose (`GOES.long.nose`; `R.fore`, 0 at the middle to 1 at the nose, there in nine tenths of a second, back in half one). It takes a clean stretch to do it: riding, not under the lip, between a quarter and nine tenths of the way up the face, and faster than 2.6 m/s; where that is not so they walk back by themselves. A second on the nose is **Hang five**, a little over two in one go is **Hang ten** (`say('nose', { ten })`; each once for a time out there). Out there the board is held back a little (half as much drag again) and turns far less (four tenths of what it does), so the wave comes up behind them: that is where a nose ride lives, just ahead of the break. Low on a steep face with the break near, the nose goes under. They stand upright with their feet together at the nose (`engine/surf/stance.js`: `nose`, `noseAt`); the button says **Nose** where it would say **Tuck**, and under a lip it is Tuck again, there as on any board. Bots on long boards do it too, once they dare at all (`bold` over 0.4).

On a long board the first wave says so (`Riding along the open face, hold Nose…`) where on another it speaks of tucking, and it says nothing of flying.

**Falls.** The lip comes down on them, the tube shuts, the nose goes under, the white water catches them. They go over with the wave, are a breath under water, and are out beyond the break again two seconds later.

**How it is looked at.** Low over the water from the shore's side, a little ahead, so that the wave stands over them and they come towards the picture. The picture widens a little as they gather speed, and gives a small jolt when they come down from a flight. It leaves room ahead of them: what is coming along the wave (dolphins, birds, somebody else) is seen before it is there. Held upright a phone has no room to give, and they stay in the middle. In a high flight the picture goes up with them. It comes nearer as they go under the lip; from behind them, looking out, once they are deep in a tube with room enough for a camera. Beyond the break the picture looks out to sea, where the next wave comes from. Dragging turns it aside, and it comes back by itself.

**The board** is a thing of its own too (**Lying about → Surfboard**, `prop:surfboard`): short, fish or long, standing in the sand, leaning or lying, in colours of one's own.

## Flights

Tapped, the first button is a snap at the lip and a hop below it. **Held**, it gathers them: they go low, and leave the water when it is let go, or by themselves when they come to the lip. The longer it was held (up to about half a second), the higher they go and the less speed it takes, so the place to press is the foot of the wave.

In the air the stick to the side turns them round with the board, faster while they hold it. With the first button held, the stick up takes them over backwards and down over forwards. Let go of the stick and they come to rest on the nearest half turn (round) or whole turn (over), as far as `help` allows. They come down well when they have come round by half turns and over by whole ones, near enough; a little off, and it counts for less and costs speed; far off, and they fall: *came down sideways*, *on your back*, *on your head*. Whoever comes down the wrong way round slides the tail on round and rides on.

The second button takes hold of the board. Which hold it is, the stick says as the button goes down:

| Stick | Hold |
| --- | --- |
| let go | Indy: the back hand on the rail before the toes |
| on along the wave | Nose grab |
| back towards the break | Tail grab |
| up | Stalefish: the back hand behind the heels |
| down | Mute: the front hand on the rail before the toes |
| both buttons | Double grab; **Superman** while they are stoked: both hands on the rails, the body flung out behind |

A flight is named as it would be on a skateboard or on snow, the hold first, then how often over, then how far round: *Indy 360*, *Mute backflip*, *Rodeo 540*, *Alley-oop 360* (round against the way they are going), *Nose grab to tail grab 540*.

## How a button is pressed

There are two buttons and a stick, and since alpha 19.7 it counts how they are pressed: tapped, tapped twice, held for a shorter or a longer time, both together, or one straight after the other. Everything that worked before works as before; these lie over it.

| | Trick | How |
| --- | --- | --- |
| On the wave | Snap, or off the lip | Climb to the top and press Snap. The harder you climb, the more it is worth. |
| On the wave | Tail slide | At the top, tap Snap twice, quickly. |
| On the wave | Layback | On the open face, hold both buttons. The longer you hold, the more it is worth. After about two and a half seconds you fall. |
| On the wave | Pump | Hold Tuck for a moment, let go, and press Snap straight after. It gives you speed. |
| On the wave | Stall | Tap Tuck. The board slows, and the lip catches you up: that is how you get into the tube. |
| On the wave | Tube | Under the lip, hold Tuck. You see it through your own eyes until you come out. |
| On the wave | Cutback | Push the stick back the way you came, then turn on again. |
| On the wave | Hang five, hang ten | Riding along the open face, hold Nose. You walk to the front: stay there. |
| In the air | Air | Hold Snap as you climb and let go at the top. Hold it longer and you fly higher. |
| In the air | Spin | Push the stick to the side. Let go to stop on the nearest half turn. |
| In the air | Backflip, front flip | Hold Flip and push the stick up or down. |
| In the air | Kickflip | Tap Flip. The board turns over under your feet. |
| In the air | Shove-it | Tap Grab twice. The board turns round under your feet. |
| In the air | Varial flip | A kickflip and a shove-it in one flight. |
| In the air | Grabs | Hold Grab. The stick chooses which: none for an indy, on for the nose, back for the tail, up for a stalefish, down for a mute. Both buttons: a double grab. |
| In the air | Tweaked grab | While you hold it, push the stick up or down. A hold that is kept is worth more too. |
| As you land | Stomped landing | Press Grab just as the board touches down. A landing that was a little off counts as clean. |
| As you land | Revert | Tap Snap straight after you land. The board turns round on the water, and your combination goes on. |

The list is `engine/surf/list.js`, and it is the one place these words are written: the leaf **Tricks** on a surf game's title card (and on the same card when the game is halted, where what has been done in this game is ticked), the tips between waves (*Try this: …*, by turns with *Next goal*, and only what has not been done yet) and the table above are all of it. A long board is offered only what it can do.

**How a press is told from another** (`engine/surf/touch.js`). Let go within 0.20 s: a tap. Down again within 0.38 s of the last press: twice. Both down within 0.16 s of each other: together. Nothing waits to see whether a second tap will come: a first tap does at once what it always did, and a second turns it into the other thing (a snap becomes a tail slide while it is still being made).

**What it asks.** The board takes 0.36 s to turn over and 0.34 s to turn round, and it has to be under them when the water comes: *the board was not under you*. A layback ends in a fall after 2.7 s: *laid back too long*. A flight goes higher the longer it was gathered for, now up to a second and a quarter.

Only whoever plays has these (`createRide(…, { deft })`): the robots and the others in the water ride as they did, so what the places were measured by still holds.

## Points and combinations

Every move is worth points as well (`engine/surf/tricks.js`): about 400 for a good snap, 600 for a plain flight, 1,400 for a full turn in the air, more with a hold and the higher it went. Moves that follow one another within a little over three seconds are one **combination**. It is worth the sum of its moves, as many times over as there are tricks in it: turns at the foot and the top of the wave add their points and keep it going, but do not raise how many times it counts. It becomes theirs when nothing has followed for those three seconds, or when the wave is over. **A fall loses it.** In the air and under the lip nothing runs out.

Thirty thousand points fill the **Stoke** bar. Then they are stoked for 22 seconds of riding: everything counts double, the board leaves the water higher and keeps its pace better, and both buttons together in the air are a Superman.

The board at the bottom of the screen shows the combination in hand: what it comes to and how many times over, its last four moves, and a line that runs out; then, for a moment, what became theirs, or what was lost.

**Said large.** Each trick, and anything else worth 200 points or more (a tow-in, a late drop), stands over the picture for a second and a quarter as it is made: its name, and under it what it was worth (`play/surf.js` keeps the last move with its points and whether it was a trick; `studio/studio.js`: `renderFlash`). A flight worth 900 or more is said larger still. Turns at the foot and the top of the wave are not said: they stay in the list, and they do not take the place of what is being said (until alpha 19.5 they did: at Town beach, First light and The long point 47 of the robot's 146 moves that were said large were gone in less than a second, and 25 of the 57 worth 900 or more, most of them flights, which are named as they land and are followed by a turn at once). What is made in the air (among the birds, as a dolphin leaps) is said under the flight, just over the combination, and not up where everything else is said: that is where whoever flies is, and what they fly among (the last move says whether it was made in the air; until alpha 19.5 the large print stood over the birds one had just flown through). While they are stoked the edge of the picture glows, and what is said is larger. A phone in the hand gives a short buzz for a landing, a fall and a goal, where its browser can (`engine/input.js`: `I.rumble`; Android's can, an iPhone's cannot).

## Big waves and the ski

**Deep water.** A wave fades where the water is shallower than nine tenths of its height. A bay's bed goes down from the strand to a depth far out that is a setting: `settings.ground.deep`, 7.5 m unless it is said (then the water is 2.7 m deep 60 m from the sand and 5.8 m at 220 m). At 16 it is 5.5 m deep at 60 m and 9.7 m at 140 m, and a wave of five and a half metres has room.

**Towed in** (`c.surf.tow`). Nobody paddles into a wave that goes at 13 m/s. Whoever has Towed in has a ski with a driver (`engine/surf/ski.js` says where it is, `skiview.js` draws it, `skimodel.js` is its shape):

- While they wait, the ski lies a few lengths beside them.
- While they are towed the picture is taken from behind them on the shore's side, as from a boat that follows, looking half along the rope and half out to sea: they stand large to one hand, the ski is ahead of them at the other, and the wave comes up across the picture behind both. (Until alpha 19.4 it looked back along the rope from beyond the ski, which filled the picture, and whoever was towed was a speck.)
- When a wave is four and a half seconds away, the first button is the rope. Held, they are on their feet and pulled (`ride.js`: the state `tow`): along the crest at the pace the wave breaks along, a little faster or slower so as to be the right way ahead of where it breaks, and in towards the shore at half the wave's own speed, so that it comes up behind them in its own time. The ski is the rope's length, 11 m, ahead.
- Let go, and the wave has them, standing and at speed. How right the moment is, is `R.sling`, 0 to 1: best when the crest is between one and a half wave heights and a little more than half of one behind them, at the foot of its face. They go on along the wave up to a quarter faster for it, and it counts as a *Slingshot* after the *Tow-in*. The ring round the button closes as the moment comes, and the button lights when it is there.
- Let go long before the wave is there, and they sink back and it goes by. Never let go, and the ski takes them over its shoulder: it goes by as well.
- The ski then goes on along the crest and out to sea over the shoulder, comes to whoever falls, and is beside them again when they are out beyond the break.

The ski is of the game, not of the picture: it steps with the game, so a check sees the same ski as a phone. It pushes nobody: `ride.js` moves whoever is towed. It is heard as an engine (`engine/audio/gamesound.js`).

**What it costs.** One model of about 20,000 triangles at a phone's settings and 46,000 at high quality, built once when play begins (a third of a second on a computer), one draw; a rope of ten triangles; up to 22 cards of spray a picture while it goes.

Not made yet: a second surfer with a tow ski; and the tow ski's driver is of a piece with it.

## A ski of one's own

**Rides: ski** (`c.surf.rides`, `board` unless it is said). Whoever has it sits on a ski instead of lying on a board. It needs no wave to go, takes none from anybody, and is counted in points: its tricks are moves like a board's, joined into combinations and banked the same way (`play/surf.js`: `beginJet`, `heardJet`, `jetStep`). `engine/surf/jet.js` says where it is and how it has turned, and answers to the names a board's ride has wherever it can, so the display, the sound and the checks needed little of their own.

| On the water | |
|---|---|
| the stick to the side | steers |
| the stick forward, back | faster, slower (it goes by itself at three quarters) |
| the first button, held and let go | a hop: the ring round the button fills in six tenths of a second, stays full for about as long, and then fades. Still held when a wave throws the ski, what was gathered goes into the flight |
| the second button | a hard turn, which costs pace; held round at speed it is a Power turn |

| In the air | |
|---|---|
| the stick to the side | round: a 360 |
| the first button with the stick back, forward | over: a backflip, a front flip |
| the second button with the stick to the side | about its own length: a barrel roll |
| both buttons | they let go with their feet: a superman, for as long as both are held |

**Coming down.** It has to have come round, over and about by whole turns, near enough (half a radian, and three tenths more with full Help), and with its rider's feet on it. Let go, it comes to rest on the nearest whole turn as far as there is Help. Askew by less than a right angle and a bit, it is kept, at half its pace, for nothing. Else they are thrown off: what was in hand is lost, the ski runs on and lies there, and they swim to it and are on it again in three seconds. A trick brought down well is paid in pace: for nearly two seconds it goes five metres a second faster than it can.

**What the stick was doing as it left the water does not count up there until it has been let go** (or thrown the other way). Nobody who steers through a jump is turned round for it, and nobody who holds the stick forward for pace goes over for pressing Hop.

**Why it flies where it does.** Three things were wrong in turn, and each is a rule now.
- *Chop threw it.* A point that follows the water at 17 m/s leaves it at every ripple: 187 flights in three minutes, 151 of them under a quarter of a second. A hull is longer than chop: it lies on the water under its bow, its middle and its stern together (`JET.half`), and what is shorter than itself goes by underneath.
- *It left a face at the first unevenness*, with a third of the rise the face had to give. Whether it flies is now decided by the room that opens between the ski on the water and a copy of it that falls freely and is only ever pushed up by the water (`JET.gap`, 14 cm), not by one step's change: so it leaves at the steepest part of a face, with seven tenths of the face's rise (`JET.takes`), and a rise under 2.6 m/s is no flight at all.
- *It went up the beach.* Looking ahead and steering away is help, not a rule: it now also never moves to where it could not float (`JET.floats`, 45 cm of water) or out of the world, whatever its hands do, in the air as on the water.

Only the steep part of a wave, where it is about to break, throws it by itself; anywhere else a hop gathered in time does. A face gives up to 9.5 m/s of rise, a hop up to 5.8, both together 11 at the most: two and a quarter seconds, enough for two turns of anything, and not more.

**Worth** (`tricks.js`: `skiAirOf`). A flight with nothing done in it is Air or Big air, worth little and no trick: it does not make a combination count more times over. Superman, 360, barrel roll and flip are tricks, each worth more than the last, more again for the length and height of the flight and for two things in one flight, and seven tenths for one only just brought down. A Power turn is worth a little and is no trick, but it keeps a combination alive through the turn at the end of a run, as a hop on flat water does.

**As it is seen** (`jetview.js`). Its hull is the tow ski's model without the driver and the sled, with a well cut on each side of the seat, a coloured hood and a grab rail, at four fifths of its size: about 14,000 triangles on a phone and 32,000 at high quality, built once. Whoever rides is the game's own figure, astride it (`stance.js`: `astride`, with `ASTRIDE` saying where seat, bars and wells are): hands on the bars always, up off the seat in the air, hung into a turn, and for a superman flung out behind and holding on by the hands alone. A check holds the wrists within nine centimetres of the bars in all of these. While a world is edited they sit on it in the water, as a surfer sits on a board.

**The view** (`view.js`: `chase`) is from behind, as a car's is. It follows the way the ski goes, not the way it points, so a spin or a flip turns the ski and not the picture; it hangs further back the faster the ski goes and goes up with it. At full pace it is five and a half metres behind (seven until alpha 19.4, when the ski was a fifth of the picture's height at most).

**Its pilot** (`jetpilot.js`) plays the other ski of a world and the checks. It goes out and in across the waves, looks at the water ahead for the steepest face that has not broken and steers for it, gathers as the face comes under it, and decides as it leaves the water what there is time for. Each ski of a world has waves of its own, the first the highest.

**Spray cove**: the test player makes about 107,000 points there in three minutes and never falls. The target is 20,000. Whether that is fair to ask of a person is not known.

Not made yet: skis racing one another through gates; riding a ski to a wave and getting off it onto a board; anything a ski and a surfer do together.

## On the beat

Where the world's music has a beat (a style or a score: not a track of one's own, and not silence asked for), a press on a beat counts for more: a snap, a turn off the lip or a flight that comes of it is worth half as much again, a tenth more for each one before it up to twice, and is marked with a note in the list of what was done. A press off the beat ends the run and costs nothing else. A ring closes on the big button as each beat comes, from standing up to the end of the wave, and the last of the lessons says what it is for. `docs/MUSIC.md` says how the beat is told, and what has not been checked: how the ring and the sound agree on a real phone.

## The sea of the day, one's own board, and choosing a wave

**The sea** (`engine/surf/day.js`). On the title card one chooses: *as this place is made*; *today's*, another every day, drawn from the date and the place and so the same for everybody all day; or *a big swell*. A day has a size, a wind (off the land it is clean and hollow, on the shore it crumbles), a tide (low water hollower, high water fuller and longer) and a distance between waves. It is made up from the date and is no forecast: a published game can ask nobody for one. The place itself is not changed: back in the studio it has the sea it was made with (`breaks.day(D)`).

**The board.** Five, and none has to be earned: short, fish, a **fun board** (2.20 m, caught early, turns well enough, leaves the water), long, and a **gun** (2.46 m, for big waves: fast and steady, slow to turn). `board` in `c.surf` takes any of them; whoever plays can take another than the place gives.

**The waves that come.** While one waits, the next three stand at the foot of the screen: how high, of what kind, in how many seconds, and which of them is best. The second button, **Let it by**, lets the next one go.

**In the tube** one looks out through one's own eyes: from the surfer's head, with only the board to be seen of them, until a moment after they are out. *Settings → In the tube → From behind* has the old view. Seen from the shore the lip is torn into strands as wide as an arm; within a few metres of the eye it is torn finer, is water with white in it rather than white, and the last of it falls as drops (`wall.js`, `X.close`). Nothing that is done elsewhere is explained while one is in there.

## Catching a wave

Made easier in alpha 19.9, after the first time somebody played it on a real phone and could neither see the surfer nor catch a wave.

- **Paddle, once.** A press from six seconds before the wave until it is there is enough, held or not. The ring round the button fills as it comes. The wave is in reach for little more than a second, and until then the press had to fall in it.
- **Paddling early does no harm.** It used to carry them in to the shore, past every wave: whoever held the button all the time caught none.
- **They get up by themselves**, a moment later than somebody who presses *Stand up* at the right time, which is still what makes a clean start. This goes with `help`: at 0 nobody gets up for them.
- **How a wave is caught is said everywhere**, until they have stood on one, and not only at the first bank.
- On a phone held upright they lie in the middle of the picture, nearer. The coming waves, what is said, what a ride came to and **Watch that wave** hang one below the other in the sky.

`tests/surf.test.mjs` has hands that are no robot's: that hold, that tap, that press late, that never press again.

## Watching a ride again

The last ride is kept, and the best of the game (`engine/surf/tape.js`). Halt the game and press **Watch your ride**, or **Watch your best wave** on the card at the end. It is shown cut together (*Film*), or from one place all through: as it was ridden, from the beach, from the water before them, from behind the wave, from above, or through their own eyes. It can be held still, drawn back and forth, slowed to a half or a quarter, and dragged round them. In the film a flight is slowed by itself.

**What is kept.** A wave follows from the time alone, but for how long its break was held back for whoever rides it. So thirty times a second the time is kept, that number, and where everybody was and how they stood: about eighty numbers for whoever surfs, thirty for a dolphin or a gull. A ride of twenty-five seconds is two megabytes. Kept in the page, for the game that is being played, and gone with it.

**How it is shown** (`engine/surf/film.js`). The game stands still. The sea's clock is put back, everybody is put where they were, and the same code that draws the game draws them. Closed, everything is put back to the last figure, and the game goes on as if nobody had looked; a check plays the same game twice, once with looking, and asks for the same events. There is no sound to it yet, and a ride on a ski of one's own is not kept.

## Who else is in the water

A place where waves break can have company (`engine/surf/life.js`, drawn by `engine/surf/lifeview.js` with bodies from `engine/creatures/sea.js`). It is the same on every run.

**Dolphins** keep together out beyond the break and come up to breathe. When a wave is coming for whoever is played they are beside them, and once it is being ridden most of them come along: in the face of the wave six metres and more ahead of the board, leaping out of it one after another, each some four seconds after its last leap. (They were three and a half metres ahead until alpha 19.4, which is where the picture is taken from: the nearest one leapt between the eye and the wave.) Riding beside them is a *Dolphin escort* every few seconds. Being in the air while one of them is, within nine metres, is an *Air with a dolphin*; passing over one is *Over the dolphin*.

**A whale** lies further out. It blows, rolls three times and shows its flukes as it goes down. About once a minute, while whoever is played waits for a wave, it comes out of the water for most of its length in front of them, and falls back on its side. Once its leap is due it stays down and waits for such a quiet moment rather than coming up for air and missing it. It is there to be looked at, and counts for nothing.

**Gulls**: some sit on the water where the wave runs out and get up when it comes (*Scattered the flock*, if a board was the cause); the others soar over the line-up, and glide along the crest of a wave that is being ridden, a little ahead of the board (the first of them four metres on, each a length behind the next). A flight that passes within 3.2 m of one of them is *Through the birds*, and those get out of the way, upwards; a hop is no flight. (Until alpha 19.5 it took 2.1 m and the line was a metre and a half further on. The line glides along the crest, nearly three metres behind where a board leaves the lip, so the robot came that near twice in its fifty times in the air at Town beach, First light and The long point, by chance: a goal asked for it that nobody could go for. Now it is fifteen of the fifty: six of eleven at Town beach, five of twenty-three at First light, four of sixteen at The long point.)

**Other surfers** are whoever else in the world has the behaviour Surfs and no player's hands: they are ridden by a pilot (`engine/surf/pilot.js`), as bold as `bold` says. Each waits in a place of their own along the crest, which is also further in the further along it is, because the break runs along the wave as it comes. The first of them sits deepest, 6.5 m before whoever is played; the others sit beyond, the next 13 m on. So one of them is in the picture while you wait, and takes off towards you. With two of them each takes one wave in three and the third is left to you; you may take any. Their waves are scored as yours are, and the best of them is on the board.

They have manners. For a wave that is not theirs they paddle out of its way, towards the open sea and over its back. None of them takes off in front of you on a wave you are already on. One that is up on a wave you take off on leaves it to you: before it reaches you, and the sooner the faster it comes. Nobody is knocked off by anybody else, and two pilots who meet both go down. *Party wave*, *Close call* and *Sprayed* are in the table of moves for two who ride one wave; with these manners they hardly come about (riding one wave together, one out on the shoulder and one in the pocket, is not made yet).

## A session

`settings.game.goal`: `session`. The points count: `settings.game.target` of them by the time `settings.game.time` is up, and the game is won. A wave that is being ridden when the time is up is still counted.

## A list of things to do

`settings.game.goal`: `quest`, and in `settings.game.quest` steps that begin with `surf` (`engine/play/quest.js`: `SURFS`), one a line, each with what the player is told after a bar:

```
surf wave | Ride a wave to its end
surf tube 2 | Get under the lip and stay there for two seconds
surf air | Fly off the lip and land it
surf combo 12000 | Join tricks worth 12,000 points
```

They are taken in order, and each counts from the moment it became the one to do. What a step can ask for: `wave` (ridden out, not fallen off), `score n` (a wave worth n), `long n` (metres on one wave), `tube n` (seconds under the lip in one go; it is ticked off while they are still in there), `air`, `spin n` (degrees: 180, 360, 540), `flip`, `grab [n]` (different holds in one flight), `snap`, `lip`, `cutback`, `floater`, `five` and `ten` (on the nose of a long board), `combo n` (points of a combination that became theirs), `points n` (in all, from the start), `dolphin`, `birds`. `settings.game.time` is how long there is for all of it. Other steps (talk, reach, take, wait) may stand among them. The board shows the wave in hand and the points; the game ends with the last step.

## Goals

`settings.game.goals`: things to tick off at a place, in any order, each once for good. They are written as a quest's surf steps are, one a line, with what the player is told after a bar:

```
surf wave | Ride a wave to its end
surf snap | Snap at the top of the wave
surf score 6 | Ride a wave worth 6
surf air | Fly off the lip and land it
surf tube 1 | Stay under the lip for a second
```

What a goal can ask for is what a quest's surf step can (above), and two things more that both may use: `sling` (the rope of a tow ski let go so that it counts as a Slingshot) and `late` (a late drop). Each goal counts from the start of the game, whatever else the game is: a heat, a session or a quest. Up to eight are read; a line that is no surf step, or the same goal twice, is said by the checker (`engine/play/check.js`) and left out.

- **While playing.** A goal that is reached is said where the game speaks, with how many are done (`Goal 3 of 5: Fly off the lip and land it`), and a bell is struck (`fx('goal')`). Goals reached in one moment, as when a wave is ridden out that was long enough and worth enough, are one line (`Goals 3 to 5 of 5: …; …; …`), read for longer. The line is read to its end (`engine/play/surf.js`: `tell`): the first wave's lesson waits for it, a tip that comes meanwhile is let go, and how the wave went is said after it. (Until alpha 19.5 the lesson took the bubble back at once, so a goal reached on the first wave rang its bell and was not read; and of goals reached together only the last was.)
- **Kept.** The page keeps which goals of a world are done, on this device, under the world's title (`studio/goals.js`; `localStorage`, and for the visit only where the browser keeps nothing). The next game there begins with them ticked (`G.goals.take(keys)`), and they are not said again.
- **The title card** says how many are done and which comes next. **The end card** has a star for each one that is done, the goals with their ticks (those of this game in the accent colour), who stood where among those in the water, and a button for the place after this one where the page has it (`settings.game.next`: a template's id; a game published by itself has no other places and shows none).
- **The welcome** shows a place's stars on its card once one of its goals is done, and has a tab of its own for the seven places (**Surf**).
- **One's best.** The page keeps the most points of a game at each place and the best wave there (`studio/goals.js`: `bestOf`, `beat`; beside the goals, under the world's title). The end card says it (`Best here: 31,200 points · best wave 8.4`), or that this game beat it and what it was; the title card has it after the goals.

The seven places have five each, from what a first visit can do to what takes practice. `node tools/surf/feats.mjs [place ...]` plays each place with the robot and prints what it did there, which feats were reached and which goals: every goal of every place is reached by the robot in one game (the game of Glass reef is a list of five things and ends with the fifth, so its goals are ones that happen on the way).

## A heat

`settings.game.goal`: `heat`. The best two waves count against `settings.game.target`; `settings.game.time` is how long it lasts, and a wave that is being ridden when the time is up is still counted. **First light** (`games/surf`) is such a game. Its end says what the best two waves came to and what it took, and lists who stood where.

## What it costs

| | Low (a phone) | Medium | High |
| --- | --- | --- | --- |
| Draws more than the sea alone | 3 | 3 | 3, and those for shadows |
| Triangles more, on average and at most | 42,000 and 47,000 | 70,000 and 79,000 | 71,000 and 80,000 |
| Cards of spray | 880 | 1,420 | 1,920 |
| Pictures kept in memory | 1.0 MB | 2.4 MB | 2.4 MB |

(Counted in seven moments of First light with a wave being ridden close to the eye; two triangles to a card of spray are among them.)

`Breaking waves`, `Foam left on the sea` and `Water spray` are switches in the list of techniques (`?off=breakers,seafoam,spray`). Off means that no draw is made and nothing is worked out for the picture; what floats still feels the waves.

## Making the table again

`node tools/surf/make.mjs` compiles the solver (`tools/surf/breaker.c`), lets three waves run to the moment their lip lands (a minute for all three on one core) and packs them into `engine/surf/waves-data.js`. `--keep <folder>` keeps the raw runs, `--look <file.png>` draws the profiles.

`node tests/surf.test.mjs` checks the lot: the size of the table, that the shader puts the water where the processor says it is, that the wave has no edge, that seas without such waves are what they were, that a run can be repeated, that somebody who only presses the one button gets a ride, how flights are named and what a combination comes to, that full turns and backflips are landed and endless ones are not, that the dolphins come and the whale shows itself, and that a session can be won. `tests/browser/surf_test.mjs` plays First light once through on a phone’s page, with two thumbs, with keys and with a controller, from its card in the welcome to the end card, with its goals, its stars, and on to the next place. `node tests/goals.test.mjs` checks goals: how they are read, that every place has five and leads on to the next, that they are kept, and that the robot reaches all five of First light in one heat.

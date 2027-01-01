# ADR-024: Big waves, and a ski to tow into them

Status: accepted, 29 December 2026. Follows ADR-016 (waves that break) and ADR-022 (surfing as a trick game).

## What was asked

"... jet ski boosts and tricks." This record covers the big waves, which nobody stayed on, and the ski that tows a surfer into them and slings them along. A ski one rides oneself, with tricks of its own, follows in a record of its own.

## What was found

Alpha 18.3 left waves over three metres out because the test player fell on every one. It was not the water that threw it off. Measured with the stick simply held one way: a board goes along a wave of 4.2 m at 9.4 to 10 m/s and along one of 5.5 m at 11.5 m/s, fastest a little above halfway up the face. A wave of that size breaks along at about the same pace. So there is nothing to spare: the test player's habit of going back to where the wave goes over, to sit under its lip, and of cutting right back when it was far ahead, cost it the wave every time. Held to a line, the same waves are ridden out with no fall.

## Decisions

**Big waves are raced.** For a wave over 2.8 m that breaks along at more than 0.86 of the pace the board has shown on it, the test player holds a line at 0.56 of the face, turns at the top only when it is well ahead, never goes back for the tube and never cuts back. Nothing in the water was changed for it.

**Deep water is a setting of the bay.** A wave fades in water shallower than nine tenths of its height (alpha 18.3). The bay's bed went down to 7.5 m and no further, which is 5.8 m where the world ends. `settings.ground.deep` says how deep, 7.5 unless it is said, so every bay there is stays as it was.

**The tow is a state of the ride, not a vehicle that pulls.** A rope between two bodies with their own physics would have to be tuned on a phone nobody here has. Instead the ride itself has a state in which it is moved the way a towed surfer moves, and the ski is placed the rope's length ahead of it. What the player decides is the same as on the water: when to take the rope, and when to let go.

**The ski aims; the player times.** While it pulls, the ski holds them the right way ahead of where the wave breaks, by going along a little faster or slower than the break does. That leaves one thing to get right, and it is the one that can be seen: the wave coming up behind. A ring closes round the button as the moment comes.

**Letting go at the right moment is worth pace, and is counted.** Up to a quarter more along the wave, and a Slingshot after the Tow-in in what is strung together. The right moment is at the foot of the face: let go on the flat before the wave, and the flat has taken the pace again by the time the wave is there.

**One button still.** The first button was paddle and stand up; with a ski it is take the rope and let go. Nobody has to learn a third.

**The ski and its driver are one model.** Written as a document of shapes for the studio's own modeller and built when play begins: no file to fetch, and it takes the colours of the surfer's board. Its design is this project's own and it carries no maker's name. A driver who is a person of the world, who could get off, would need a seat, a pose and a mind; that is for the ski one rides oneself.

## What it costs

See docs/SURF.md, *Big waves and the ski*.

## Not done here

- A ski to ride, with jumps and tricks of its own.
- Nobody has felt the timing with a thumb. The window is about a second long on a wave of five and a half metres; it may want to be longer.
- The test player makes nine and a half points a wave of ten at Thunder bank, by flying off the top again and again. What a person makes is not known, and the nine points asked for two waves are a guess.

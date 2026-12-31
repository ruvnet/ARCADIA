# ADR-023: Music written down, one clock, and Pulse Studio by way of files and links

Status: accepted, 28 December 2026.

## What was asked

"Deep integration of pulse.ruv.io into game studio for audio, music and other music game applications." This record covers the first step: music from Pulse plays in a game, a game knows where in the music it is, and one game uses that. Music games, stems as layers, a `.pulse` project read directly and Pulse's signed-in tools follow in records of their own.

## What Pulse offers a program

Read from its public pages and its public tool endpoint on 28 December 2026, with no account:

- It is a music studio in a browser. It does not hand back audio to a program.
- It exports and imports **Standard MIDI files** (types 0 and 1 read; type 1 written, 960 to the quarter note, a conductor track and a track for each part; 4 MB, 32 parts).
- Its tool `pulse_lyria_plan` answers with a **link** that opens Pulse with a direction already written. The link is its arguments written into the address and nothing else.
- Its tool `pulse_search_songs` searches a directory of songs. A page in a browser may not call it (no CORS headers).
- A fuller set of tools sits behind a sign-in. It has not been touched.

## Decisions

**The exchange is notes, as MIDI.** What a game needs from music is more than sound: it needs to know the beat. An audio file does not say where its beats are; a MIDI file does. So the deep way in is MIDI, and audio stays what it was (a track of the author's own, with no beat). The price is that Pulse's own sounds do not come across: Arcadia plays the notes with its own small instruments. That is said wherever it matters.

**A score is part of the world, not a file beside it.** `doc.score` travels with the world through undo, save, the cloud, the MCP server and publishing with no code of its own in any of them. A track of audio could not: it is megabytes, and lives in the browser. A score of a few hundred notes is a few kilobytes.

**Notes are flat numbers in fours** (`when, how long, key, how hard`, in 96ths of a beat). The chat can write them, a person can read them, a diff is small, and nothing has to be parsed twice. 96 divides by 2, 3, 4, 6, 8, 12, 16 and 32, so triplets and swing stay whole numbers.

**One clock, and it is the loudspeaker's.** `M.clock()` says where the music is by when each bar was scheduled on the audio clock, less the output's delay where the browser admits to one. A game asks `G.beat()`. Where nothing is heard (a test, a game played without a page, sound switched off) the beat is counted from the game's own time at the same tempo, so that a game is the same game every time it is checked. A style has a beat as well as a score: nothing about the beat needs Pulse.

**A press is judged, not a trick.** The surf game holds each press and each letting-go against the beat at the moment it happens, and a trick that comes of it inherits the verdict. A flight goes by the moment it left the water. Judging the trick's own moment would have rewarded luck: a snap happens some frames after the thumb asked for it.

**It is a bonus, never a need.** On the beat counts half as much again and builds a groove; off it costs nothing but the groove. Whoever plays without sound, or cannot hear, loses no wave by it. The ring on the button shows the beat to the eye.

**With no server the page forms Pulse's link itself.** The studio inside Claude has no server to ask through. Since the link is only the direction written into the address, the page writes it, by the rules Pulse's own tool keeps (checked against its answers, word for word, in `tests/pulse.test.mjs`). Nothing is sent to Pulse until the person opens the link. If Pulse changes how it reads the link, the link still opens Pulse; only the direction would be lost.

**The inspector is drawn again under a button, never under typing.** Found while making the score's panel: a change that came from a button in the inspector left the panel as it was, because the rule that protects a field being typed in also covered a button that merely held the focus. Undo by the keyboard had the same fault everywhere in the inspector. The rule now asks whether somebody is typing or has a list open.

## What it costs

`engine/audio/midi.js` is about 16 kB of source with nothing brought in. A score of 16 bars and five parts (324 notes) is about 5 kB in a world. Playing a score costs what a style costs: the notes of one bar are looked up and scheduled 0.7 s ahead.

## Not done here

- Nobody has listened. What is checked is that notes are asked for at the right times, that a signal goes out, and the numbers.
- How the ring and the sound agree on a real phone, above all with Bluetooth headphones, whose delay a browser does not always report. A setting to shift the beat by hand may be needed.
- Changes of tempo within a MIDI file, pitch bend, pedals and controllers are left out.
- A real file exported from Pulse has not been read yet: the files tried were written here, to Pulse's published shape, and by hand.

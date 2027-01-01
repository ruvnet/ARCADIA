# ADR-026: A game made of music

Date: 29 December 2026. State: built (alpha 19.1).

## What was asked

"Deep integration of pulse.ruv.io into game studio for audio, music and other music game applications." Step one (ADR-023) gave a world a score, MIDI in and out, one clock for the
music and a beat a game can count. This is the first game that is made of the music itself.

## What was decided

1. **The score is the level.** A game whose goal is `song` plays the world's score and turns one part of it into notes to strike. Nothing else is authored: no chart file, no
   second timeline. Whatever changes the score (the Sound section, a MIDI file from Pulse Studio, the chat, a program through MCP) changes the game.
2. **Two buttons, the ones every game has.** Low notes are the main button's, high notes the second button's. So it is played with keys, thumbs and a controller with no new
   controls, the controls designer applies to it, and a test player can play it. More lanes can come later: the chart knows up to four.
3. **A chart is thinned by time, not by notes.** How close two notes may come is given in seconds, so `easy` is as easy at 140 beats a minute as at 80. What lies on a beat is kept
   before what lies between, and a harder stroke before a softer one, which keeps the pattern a listener hears.
4. **The clock is the loudspeaker's.** A note is due when it is heard (`M.clock()`, less the output's delay where the browser says what it is), not when the game's own time says.
   Where nothing is heard the game counts for itself, so a check is the same every time. If the one becomes the other, the chart begins again.
5. **Whoever plays is the drummer.** The part that is tapped is left out of the music, and a note sounds when it is struck. A game in which the music plays itself and a click is laid over it
   teaches the eye; this one is heard to go wrong. Over a loudspeaker that is late the stroke would come behind the music, so there the part plays as written.
6. **Drumming on both buttons loses.** A press that strikes nothing ends the row and dulls both hands for a fifth of a second.
7. **The track is drawn in the page**, on a canvas of its own, from where the music is at the moment of each picture: it runs evenly on a phone that draws the world at half the
   rate, and costs the picture nothing.
8. **The level is written in the studio.** *Write it by hand* opens a bar of a part as a grid of squares, four to the beat (`studio/beats.js`). It writes the world's score and nothing else, so there is one
   kind of music in a world, whoever wrote it: a hand, a MIDI file from Pulse Studio, the chat, or a style written down.
9. **What is heard is seen.** The behaviour `beat` lets lamps glow and things and people hop with the beat, the bar or one part's notes: the same clock, read by the picture.
10. **How late the sound comes is asked of the player's hands.** A wireless loudspeaker is late by a fifth of a second or more and the page cannot know it. The setting is the player's own, on their
   device, and beside it a click can be tapped along to (`engine/audio/latefind.js`): the middle one of eight taps is the delay. It is measured as the game will use it: on the clock of what is heard,
   read on the next picture, with the hand's own habit of tapping early left in. The click has a sound and a clock of its own, so a halted song does not move.
11. **A part may stand empty.** A score needs one note; a part needs none. A sheet for writing music in which a part vanished with its last note would be a poor sheet. A MIDI file's empty tracks
   are still left out where the file is read.
12. **A layer is a part with a word, not a second kind of music.** A part's `when` says while what it is heard (`danger`, `calm`, `streak`, `low`, `last`). The part is written once and plays on in
   silence, so it is in step whenever it comes back; the game reads what holds from what it already tells its display, and a gain for each part glides. Six words that mean the same in every
   kind of game were chosen over conditions written by hand: a part can be moved from one world to another and still means something. What moves with a part moves only while it is heard.

## What it costs

The chart of sixteen bars gone through twice is 124 notes of 217; making it takes under a millisecond. A step of the game looks at the notes within a tenth of a second of now.

## What is not known

Whether it feels right by ear. The test player goes by the clock and does not listen. Whether the delay that is found by tapping is the one a person then plays best with: the reckoning is
checked, with a sound and hands that are faked; no ear and no real loudspeaker has been part of it.

## Not done

More than two lanes on a page; reading a `.pulse` project; a layer that waits for something of a world's own (a counter, a place reached).

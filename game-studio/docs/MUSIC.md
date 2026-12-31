# Music: written down, counted, and exchanged with Pulse Studio

A world's music is one of three things, and the first that is there is played:

1. **A track of the author's own**: a whole audio file, kept in the browser (`settings.sound.track`, `engine/audio/tracks.js`).
2. **A score**: notes written down, kept in the world itself (`doc.score`), played by Arcadia's own small instruments. `settings.sound.music` is `score`.
3. **A style**: music that writes itself, bar by bar, from a tempo, a scale and a seed (`settings.sound.music`, `settings.sound.tune`, `engine/audio/music.js`).

This page is about the second, and about the beat that the second and third give a game.

## A score

```
{ format: "arcadia.score/1", name, bpm, sig: [4, 4], bars,
  parts: [{ name, voice, gain, program, drums, notes: [t, d, n, v,  t, d, n, v, ...] }] }
```

`t` and `d` are when a note begins and how long it is held, in 96ths of a beat, whole numbers; `n` is the key (60 is middle C) and `v` how hard it is struck (1 to 127). A beat is a quarter note whatever the time signature. `bars` is the length; when it is over the score begins again. `voice` is which of the instruments plays the part: `pad`, `drone`, `pluck`, `koto`, `flute`, `bell`, `bass`, `sawbass`, `lead`, or `drums` (whose keys are the drum channel's: 36 a kick, 38 a snare, 42 a hat, and so on: `drumOf`). `gain` is how loud the part is (0 to 2). `program` is the General MIDI instrument the part goes out as: the one it came as, where that is the voice it plays here, else the voice's own (`PROGRAM`), so that a part given another instrument, or written with none, is that instrument in other programs too.

Limits (`MOST`): 32 parts, 24,000 notes, 512 bars; a MIDI file of 4 MB. They are Pulse Studio's own for parts and file size.

**In a world.** `doc.score` is set whole with `{ op: "set", id: "world", path: "score", value: <score> }` (`null` takes it away), and in parts: `score.bpm`, `score.name`, `score.parts.<n>.voice`, `score.parts.<n>.gain`, `score.parts.<n>.name`, and `score.parts.<n>` with `null` to leave a part out. Every one of them can be undone. What is not a score is refused and says why (`checkScore`).

**How loud.** A score with many notes at once is turned down, so that it is of a loudness with the styles (`layOut` in `engine/audio/midi.js`: by the notes a beat in its busiest bars). It has been measured, not listened to.

## Standard MIDI files

`engine/audio/midi.js` reads and writes them, with nothing but bytes and numbers.

- **Read** (`readMidi`): files of type 0 (everything in one track, taken apart by channel) and type 1 (a track for each part). Notes, the first tempo, the first time signature, the name and the instrument of each part. Running status, keys never let go (held until the track ends) and system messages are dealt with. Changes of tempo within the file are not kept: the notes keep their places in the bar and the whole is played at the first tempo. Pitch bend, pedals and controllers are left out. Time counted in film frames is refused, and says so.
- **A score of it** (`scoreOf`): bars of nothing before the first note are left out; each instrument is given the voice nearest to it (`voiceOf`: pianos are plucked, strings and organs are pads, winds are flutes, and so on); too many notes are cut off in time, every part at the same bar, and it is said.
- **Write** (`writeMidi`): type 1, 960 to the quarter note, a first track with the name, the tempo and the time signature and one track for each part: what Pulse Studio writes itself, and reads.
- **The styles, written down** (`engine/audio/score.js`: `scoreOfStyle(style, bars, { seed, intensity })`): any of the styles as a score, to keep, to change, or to open somewhere else.

A score written out and read in again is the same score, note for note (`tests/midi.test.mjs`).

## With Pulse Studio

Pulse Studio (pulse.ruv.io) exports a song as a Standard MIDI file and imports one.

- **From Pulse into a game.** In Pulse, export the song as MIDI. In Arcadia: World, Sound, *Bring in a MIDI file*. The parts appear one under another; each can be given another instrument, made louder or softer, or left out; the tempo can be changed. The music setting becomes `score`.
- **From a game into Pulse.** *Write down this style* makes a score of sixteen bars of the style that is playing; *Save as a MIDI file* writes the world's score out. Pulse imports the file. Inside the Claude app the file arrives in a `.zip` (the app passes on only certain kinds of file by their names, and `.mid` is not among them); on a page of its own it is the `.mid` itself.
- **A direction for Pulse, written from the world.** The same panel writes what the music should be from the world's title, its brief, its mood and its place (and, where the world has a score, its tempo and length, asking that the tempo be kept), and makes a link that opens Pulse with that already written: a sketch to edit there, variations in Song Lab, a finished track with Lyria (for Pulse credits, which Pulse shows before anything is made), or *Hum a tune*, which opens Pulse's hum-to-notes and needs no words. The link is the direction written into the address and nothing more. With no server the page forms it itself (`localPlan` in `studio/pulse.js`), exactly as Pulse's own tool answers for the same arguments (asked on 28 Dec 2026 for each shape the studio sends, and kept in `tests/pulse.test.mjs`); nothing is sent anywhere until the link is opened. With a server (`docs/HOSTING.md`) Pulse's tool is asked, and its directory of songs can be searched as well.

What comes across is the notes. Pulse's own sounds, its mix and its mastering do not: Arcadia plays the notes with its own instruments. For Pulse's sound as it is, export the audio there and bring the file in as a track of your own; a track has no beat a game can count (see below).

Not made yet: a `.pulse` project read directly, and Pulse's signed-in tools. Made since: a game of the score itself, and parts that come and go with the game (both below).

## Written by hand

*Write it by hand*, in the Sound section (`studio/beats.js`, `engine/audio/steps.js`), opens one bar of one part as a grid: a row for each drum or note and four squares to the beat. A square that is tapped is a note put down, and is heard; tapped again, it is taken away.
A drum part has the kit for rows (hat, rim, snare, deep drum, kick, and whatever else it strikes); a tune has the notes of the five-note scale that fits what is written, a little above and below. The bar that is open plays round and round while *Listen* is on.
Bars are stepped through, made as the bar before, emptied and added; parts are chosen and added; the tempo is the score's. A world with no music written down begins with four bars, a drum and a flute, and one deep stroke on the first beat.
A score needs one note at least, so the last one cannot be taken away before another is put down, and the sheet says so; a part may stand empty while it is written.
Every change is a command and can be undone. What is written is the world's score like any other: it goes out as a MIDI file, and with the goal `song` it is a game (below).

## Written by the chat, and by programs

- **The chat in the studio** is told what a score is (`studio/chat.js`) and can write one: "write a slow tune for this beach" comes back as a command that sets `score` and the music to `score`, which undo takes back like anything else. What it writes is checked like any score.
- **Programs** (`docs/MCP.md`): `arcadia_score_put` gives a world a score from a MIDI file, from a style written down, or from a score document; `arcadia_score_get` reads it in a few lines, as a MIDI file or whole; `arcadia_score_remove` takes it away. A part is changed with `arcadia_apply`.

## The beat

`G.beat()` says where in the music the game is: `{ bpm, perBar, beat, bar, at }`: the tempo, the beats in a bar, the beat counted from the music's start, the bar, and how far through the bar (0 to 1). It is `null` where the world has no music with a beat: no music, or a track of the author's own.

- **Where music is heard** it is the loudspeaker's own clock (`engine/audio/music.js`: `M.clock()`), from when each bar was scheduled, less the delay of the output where the browser says what it is.
- **Where nothing is heard** (a check, a game played without a page) it is counted from the game's time at the tempo of the world's music, so that the same game is the same every time.

Anything in a game may ask for it.

## On the beat, in the surf

`engine/surf/beat.js`. Each time whoever is played puts a button down or lets one go, the moment is held against the beat. A trick that comes of a press within 0.13 of a beat either side of one (a snap, a turn off the lip, a flight, which goes by the moment it left the water) counts half as much again, is marked with a note in the list of what was done, and begins a *groove*: each one running adds a tenth more, up to twice. A press that was off the beat ends it. Three running, and the game says so.

For the thumb, a ring closes on the big button as each beat comes, from standing up to the end of the wave, and the button lights when a press was on it. The first trick on the beat says what it was worth.

By themselves about one press in eight falls on a beat (the test player's, which does not listen: 6 of 47).

## A song to tap along with

A game whose goal is `song` is made of the world's score (`engine/play/taps.js`, `engine/audio/chart.js`). The score is played, and one part of it comes towards a ring as notes to strike: the main button for the low ones, the second button for the high ones. "Festival night" (World menu) is one.

- **Which part, and how hard.** A thing that *Is tapped along to* (`c.taps`) says: `part` is a part's name or its number (left empty: the drums, where they have a pattern, else whatever carries the tune); `ease` is how close together two notes may come, in seconds, the same at any tempo: `easy` 0.46 (about a note a beat), `steady` 0.24 (eighths), `quick` 0.16, `all` 0.09; `passes` is how often the score is gone through (at 0, as often as makes about a minute). What is on a beat is kept before what is on a half, and a harder stroke before a softer one. The first bar is left free, to listen.
- **Low and high.** Of drums, the deep ones (kick, taiko, toms) are low and the sharp ones (snare, rim, wood, metal) high. Of a tune, the lower half of its notes is low. A part on a single key goes to both hands in turn.
- **Struck or not.** Within 55 thousandths of a second of its moment a note is *right on* (300 points), within 120 it is *good* (100); every ten in a row count a fifth more, up to twice. A press that strikes nothing ends the row and leaves both hands dull for a fifth of a second, so that drumming on both buttons loses.
- **Heard.** The part that is tapped is left out of the music, and each note sounds in the part's own voice as it is struck: whoever plays is the drummer, and a note let by is silence (`heard: yours`; `both` plays the part as written as well). Where the sound is set to come late by more than six hundredths of a second (wireless headphones: the player's own setting, *Sound comes late by*), a stroke would be heard behind the music, so there the part plays as written and the notes are due that much later.
- **How late, found by tapping.** Nothing in a page can know how late a wireless loudspeaker is. So the card of a song (its title card, and the card of a halted game) offers *Find it by tapping* beside that setting (`engine/audio/latefind.js`): a click plays, eighty to the minute, and whoever plays taps a pad with what they hear, ten times. The first two taps find the click; of the other eight the middle one is taken, less the delay the browser itself knows of, in hundredths of a second, between nothing and four tenths. Taps that lie far apart from one another say nothing, and that is said. The click has a clock of its own, so a song that is halted stays exactly where it is. A tap is read on the next picture, as a press is in the game, and people tap a little before a steady click by habit: both are in what is found, and belong there.
- **Won.** When the music is over: with at least `game.target` in a hundred of the notes struck (70 where none is set).
- **The clock** is the beat's own (above): the loudspeaker's where music is heard. If the music only starts after the game has (sound is allowed with the first touch), the chart begins again with it.
- **On the page** (`studio/ui/tapshud.js`): a track under the chips with the low notes on its lower line and the high ones on its upper, a ring where they are struck, what the last press was, how many in a row and how many of all; and two wide pads, the low notes' under the right thumb. Keys are Space and Shift, a controller's are A and B.
- **Checked** by `tests/taps.test.mjs`: hands with a sense of time win it, sloppy ones win with fewer points, idle and mad ones lose. Nobody has played it by ear: the test player does not listen.

The level is the score: change a part in the Sound section, bring in a MIDI file from Pulse Studio, or let the chat write a tune, and the game is another game.

## What moves with the music

A thing that *Moves with the music* (`c.beat`) does so on every beat, on the first beat of every bar, or with the notes of one part of the score (`on`, `part`). A lamp (*Gives light*) glows brighter for a fifth of a second (`does: glow`); a thing is lifted and let down, and somebody who walks hops (`does: hop`). `much` is how far. In Festival night the lanterns go with the drum, the stone lanterns with the small bell, and the dancers hop on the beat.

Not checked: how the ring and the sound agree on a real phone. Bluetooth headphones delay the sound by a tenth of a second and more, and a browser does not always say by how much. Nobody has listened to any of this: what is checked is that notes are asked for at the right times, that a signal goes out, and what the numbers are.

## Parts that come and go

A part of a score can be told when it plays. In the Sound section each part has *Plays*; in the world it is the part's `when` (`score.parts.<n>.when`), one of six words:

| `when` | In the inspector | It holds while |
|---|---|---|
| `always` (or nothing) | All the time | always |
| `danger` | While there is danger | somebody to fight stands before whoever plays, a fight in turns is on, or the ring has closed past them |
| `calm` | While there is none | none of those |
| `streak` | While a run is on | ten notes in a row in a song (the ten the track says aloud); on a wave, being stoked |
| `low` | While little is left | a third of their health or less; where only lives are counted, the last one |
| `last` | Towards the end | the last quarter of a song, of the time or of what is to be had; the last step of a story; the last lap |

Such a part is a layer. It is written once, like any part, and the game opens and closes it: drums that come in when a foe stands there, a bell that rings while a run lasts.
Nothing is composed anew and nothing is cut: the part plays on in silence, so it is always in step when it is heard again.

- **How it is done.** In a score with a layer each part has a gain of its own on the way to its instrument's bus (`engine/audio/music.js`: `M.mix`). The game says which parts play (`engine/play/layers.js`, from what it tells its display, four times a second) and the mixer glides them, about a second from silence to full. A score with no layer is played exactly as before, with not one gain more.
- **In the studio every part is heard**, since no game is on to open or close anything. In a game a part that waits begins silent.
- **Before a game begins and after it is over** only what always plays is heard.
- **What moves with a part** (*Moves with the music*, on `part`) moves only while the part is heard: what is not heard is not seen.
- **A MIDI file has no word for it.** Written out and brought in again, every part plays all the time.
- **Where a game has nothing of the kind** (no health, no foe) a part that waits for it is silent, and `calm` is always there. A part's `when` needs no knowledge of the game it is put in.

Festival night uses it: the small bell is a layer on `streak`. It is silent until ten strokes in a row have been struck, rings while the run lasts, and the stone lanterns round the drum glow with it only then.

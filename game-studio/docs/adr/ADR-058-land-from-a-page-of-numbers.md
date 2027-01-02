# ADR-058: Land from a page of numbers

Status: accepted, 2 January 2027 (alpha 36)

## Asked for

"Great detailed landscaping tool to build everything from land to mountains to rivers to seas to ponds to the trees and grass and forest and jungle and bamboo and everything in between, this is a kind of world generator high resolution ultra-optimized ... Ai powered infinite generated landscapes."

## The question

What is a landscape, in a file, in memory and to Claude? It has to have no edge, hold rivers that make sense, take a brush, run on a phone, and be something a language model can write.

## Considered

1. **A height map that is painted and saved.** What most editors do. It has an edge, one square kilometre at half a metre is megabytes, and a model cannot write one.
2. **Erosion worked out over the whole map.** The best looking rivers there are. But water at one place then depends on all of the land, so nothing can be worked out on its own, and a brush stroke means doing it over.
3. **Noise alone.** Endless and quick, and rivers either do not exist or run uphill.
4. **Numbers and strokes, with water worked out on a coarse net nearby.** Chosen.

## Decided

- A land is `arcadia.land/1`: seventeen numbers, a season, how much of each country, and a list of strokes. A world carries it as one setting. `repair()` makes something that can be stood on of whatever is sent, and says what it left out.
- **Water is worked out locally.** Each point of a 190 m net drains to its lowest neighbour; hollows overflow by a rule that needs only two or three steps round them. So any piece of a river can be had without the rest, the same from every side. A river's level only ever falls (tested along 829 rivers).
- **Large strokes come before the water, small ones after.** A mountain put down turns rivers aside; a lawn that is levelled does not.
- **A change says where it changed something.** `between(a, b)` gives a box, everything, or nothing, and only that box is laid anew: ground first, while the hand still moves, then what grows.
- **The source stays, its land is swapped.** Whoever holds the country (the grass, the woods, the physics) asks it again and need not be told who it is now.
- **Claude writes the same page a person does.** It is given the numbers, what lies round where the person looks as a small grid of heights, and the strokes. What comes back goes through `repair()`. It never sends heights.
- **It is a room** (ADR-057). Claude is asked on the studio's line: the room sends the messages and gets text back.
- **Plants and tiles are worked out ahead, beside the page,** with the way without workers kept for tests and for what is needed at once.
- **Far trees are instances that are never touched again,** not trees that are sorted each frame.

## What came of it

- The land of a world is some 400 bytes.
- 1.8 µs a height, 4 to 24 ms for the plants of a square of 64 m; flying at 78 m/s the longest wait in a frame went from 57 to 21 ms once plants came from beside the page (two cores, no graphics card).
- Five tools in the MCP server, a height map, and Blender with no window.

## The price

- Rivers can only drain as far as the net sees: there are no great plains with one river for a hundred kilometres, and valleys are as far apart as the net makes them (the number `scale`).
- Two rivers can meet at different heights, which makes a small fall.
- A new version of the rules is another land from the same numbers. The rules are therefore not changed any more without a new format name; additions come as new numbers whose usual value changes nothing.
- No overhangs.

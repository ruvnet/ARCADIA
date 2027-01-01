# ADR-042: Materials put together from blocks

**Status:** accepted, alpha 25 (31 December 2026)

## What was asked

A link to Material Maker, with no other word. Read as: the studio should have a way to make materials from nodes, as that program does.

## Decisions

1. **Its blocks, our compiler and our desk.** The definitions are data under the MIT licence, and several hundred tried ones are worth more than thirty of our own. The program that reads them there is written for Godot; ours is written anew for a web page.
2. **Its files open here.** The graph is kept in a shorter form a person and a model can write, and goes to and from `.ptex` without loss for the blocks that are here.
3. **A picture is kept, but need not be.** Drawing a graph takes a fraction of a second to a few seconds, so what the desk makes is stored. A graph written by a model has no picture, and is drawn where it is played.
4. **A graphics context of its own.** The page may be drawn by WebGPU or WebGL; graphs are always drawn by WebGL 2, off to the side, and that context is let go after twenty seconds without work.
5. **Touch first.** A line can be drawn, but it can also be made by two taps, and the places it can go to stand out. Dots are 14 pixels and answer within 32 by 30.
6. **What does not fit is said, not guessed.** An unknown block, a circle, a shape led into a colour: each is refused in a sentence.

## Found on the way

- The lean of Material Maker points the other way across, and its pictures begin at the top. Both were found by comparing each lean with the slope of its own height.
- Whole numbers where fractions are meant pass in Godot's dialect and not in a browser's. The line the browser's compiler points at is mended and tried again.
- Choices called `A+B` and `A*B` were the same word to the first reader.

## What is not done

Graphs that move, layers painted by hand, meshes, and export to other engines. Nothing here has run on a real phone or graphics card yet.

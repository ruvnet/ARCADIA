# ADR-053: Hair from a model

**Status:** accepted, alpha 33 (1 January 2027)

## What was asked

"https://github.com/vibegameengine/mesh-2-hair"

## What there is

mesh-2-hair turns a sculpted lump of hair into some twenty thousand strands. Arcadia's lifelike people wear a few hundred painted cards (the Kawabe kit). Between the two lies a factor of forty, and another head.

## Decisions

1. **Only the MIT part is taken**: the conversion and the writers of `.abc` and `.obj`, in one file with the part of three.js they use. The studio of that repository is GPL-3.0 and was neither fetched nor read.
2. **It runs once, in a worker, when somebody brings a model.** What is kept is its result. No game carries the library.
3. **Strands become locks, and a lock is a true strand**, the one nearest the middle of its bunch.
4. **Kept with the character, as text**, about 24 KB. A hair that lay in one browser only would be missing for everybody else.
5. **Measured on a middle head**, by skull, brow, mouth and chin, and laid anew whenever the head under it changes. Every slider of the face goes on working.
6. **The same points as the kit's own hair**, so that nothing behind it had to be taught anything.
7. **Skin need not be green.** It is the cleanest, but few models come so.

## Found on the way

The close scalp under every hair style was read across twice the breadth of its picture, so that the back of every head was cut away between painted strands. The same is so in the Kawabe page. Mended here in `engine/figure/kawabe/kit.js`.

On a phone the designer framed who is on the bench only for a sheet that was open already; a sheet opened afterwards lay over the face.

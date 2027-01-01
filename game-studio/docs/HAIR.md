# Hair from a model

Somebody lifelike can wear hair that came from a 3D model of a head: one lump of hair, as the makers of 3D models from a picture give it. Strands
are grown through the lump, gathered into at most 600 locks, and laid on the character's own head.

## In the studio

Designer, a **Lifelike** person, **Hair**, **Hair from a model**.

- **Choose a file**: a `.glb` of one head with its hair, upright, up to 60 MB and 400,000 triangles. It is worked out in the browser, in a worker; the file is sent nowhere.
- **Try a sample**: a head with a bob, made by rule in `engine/figure/mane_make.js sampleHead()`. It is like nobody.
- The skin of the model is best painted plain bright green. Without that, skin is told from hair by what is at the tip of the nose and what is on the crown.
- Then it is like any other hair: dyed, cut, drawn out, lifted, waved, under a straw hat or a helmet. **Higher**, **Further forward** and **Larger** set it right on the head. A beard or a moustache that came with it can be left off.
- **Save strands**: all of them (some 15,000 to 25,000), as Alembic `.abc` for Unreal or `.obj` curves for Blender. They are there until the page is closed or another model is brought.
- Any style from the shelf takes its place; undo brings it back.

## What is kept

`characters.<id>.lifelike.mane`: `{ name, n, shell, face, fit: { up, fore, size }, d }`. `d` is the locks as one text of about 24 KB: nine points to a lock, each step kept to about a fifth of a millimetre. It goes wherever the
world goes: into a file, a published game, a visitor's page. A game carries `engine/figure/mane.js` and not the library that grew the strands.

`"mane": null` takes it off. Claude and the MCP tools may set `mane.fit`, `mane.face` and the hair sliders; they never write `d`.

## How it works

1. `figure/glb.js` reads the file; `mane_make.js` puts its materials on one picture and, where there is no green, finds the skin.
2. mesh-2-hair (`vendor/mesh2hair/`) finds crown, parting, ears, brow, mouth and chin, works out which way the hair runs, and lays strands through it.
3. `gather()` leaves out the short filler where longer hair grows, sorts the rest by where they start, run and end, and keeps of each bunch the one true strand nearest its middle. An average would lose the curls.
4. `mane.js layMane()` stretches the locks from the head they were kept on to the head that wears them, sets their roots on its skin, pushes every point out of skull, neck and shoulders, keeps long locks out of the eyes, and writes the same 32-byte points as the kit's own hair. Paint, light, swing and levels of detail follow by themselves. A phone draws about 300 locks, broader.

## Whose it is

mesh-2-hair is MIT, (c) 2026 VibeGameEngine (https://github.com/vibegameengine/mesh-2-hair, commit 7024f03; `vendor/mesh2hair/LICENSE.txt`). Only its conversion and its two writers are used. Its studio is under the GPL and is not here.
Its example heads are not here either. Bring only hair you may use, and nobody real.

## Not yet

A comb and scissors to draw with; plaits and ties kept as such; hair from a photograph; a model whose head is not upright.

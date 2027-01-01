# Surfaces, things and skies from outside

Studio, **Surfaces**, **Poly Haven, or files**; or **Models**, **From a file, or Poly Haven**; or **Land and water**, **Sky from a photograph**; or let files fall on the picture.

## Where the page may ask Poly Haven

A studio you host yourself shows Poly Haven's shelf: surfaces, things and skies, found by a word, the most used first. One tap fetches
what is needed (four pictures at 1K, a model at 1K, or one `.hdr` at 2K) and makes it a material, a thing, or the sky of your world.

A page on claude.ai may not fetch from other sites. There the same shelf says where to download, and opens the files.

## From files

| What | How it is known |
|---|---|
| A surface | A `.zip`, or the pictures one by one. What each is stands in its name: `_diff`, `_nor_gl`, `_rough`, `_arm`, `_ao`, `_disp`, `_metal` (Poly Haven), `_Color`, `_NormalGL`, `_Roughness` (ambientCG), and the like. JPG, PNG, WebP, EXR |
| A thing | A `.glb`, or a `.gltf` with the files it names (all together, or in a `.zip`). What stands still: bones and movements stay behind, and that is said. Not read: Draco, meshopt and KTX2, FBX, OBJ, `.blend` |
| A sky | An `.hdr` (or `.exr`) twice as wide as it is high |

A surface needs its colour; the rest is worked out or left plain where it is missing. How wide it is comes with those from the shelf; for files, set
**Repeat**. A world keeps six materials with pictures of their own, 256 KB each, and one sky of up to 640 KB, so that it stays one file that can be sent.

## What becomes of a model

Its parts are put where its nodes put them, everything of one material together, and it is stood on its feet in the middle. It is thinned to 6,000 triangles, its
pictures to 512 points. What it is to the physics is worked out from its shape: up to eight hulls, so that there is room under a table. Its weight is guessed from
its bulk. Metres are taken as metres; what would be larger than a street was drawn in other units and is brought to size, and that is said. All of it is kept in
the world (`things.<id>`, at most 640 KB each, twelve to a world), so a game made with it needs no other file.

## What becomes of a sky

A photograph of a sky holds the sun itself, thousands of times as bright as the blue. That light is taken out of the picture and given to a light of its own,
from the same place and in the same colour, which throws shadows. The rest is brought to one brightness and kept as a small JPEG. `doc.sky` is
`{ name, by, image, sun: { dir, color, strength }, fog, night }`; `look.sky: 'photo'` lights the world by it, `look.skyTurn` turns it,
`look.skyLight` and `look.keyLight` make sky and sun stronger. Hour and clouds rest meanwhile.

## Whose it is

Everything at Poly Haven is CC0: use it for anything, no credit owed. Its public API asks whoever shows its assets live to say "Powered by Poly Haven"; the shelf
does. Arcadia is not part of Poly Haven, and none of the code of its Blender add-on (GPL) is here. In code: `engine/haven/maps.js`, `engine/haven/gltf.js`,
`engine/haven/thing.js`, `engine/haven/hdr.js`,
`engine/render/photosky.js`, `studio/haven.js`. Why: `docs/adr/ADR-044-from-outside.md`.

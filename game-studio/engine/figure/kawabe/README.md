# The open character kit of Kawabe, as Arcadia holds it

This folder and `assets/lifelike/` hold the character kit that the Kawabe page publishes "so others can take it":
a lifelike adult body, shaped by sliders, with its paint, eyes, hair and clothes. Arcadia takes it as it is.
`engine/figure/lifelike.js` stands that body on Arcadia's skeleton; `engine/character/look.js` holds the rules for a look.

Taken on 30 December 2026 from the Kawabe page, version `1798673439-8817` (the kit's third round: hair from strand cards, a second face, a straw hat, sandals). Before that, on 29 December, version `1798582589-c708`.

| Here | On the Kawabe page | sha256 |
|---|---|---|
| `engine/figure/kawabe/kit.js` | `js/kit.js` | `c5f6ac85b3dbf085eab6b12a05cc41fb8068f9faa1c5be1a993785de2154f866`, with the changes told of below; as taken: `98451b87400ccb2e5aa7eb0ca1ba8dfa6e75013483fd04ab48c475619f0229c2` |
| `assets/lifelike/cast/kit.js` | `cast/kit.js` | `d8afc7788731eec58a035d989cd63401f9b85c0280f9ab3baf33b0baf108e57a` |
| `engine/figure/kawabe/hair.js` | `js/hair.js` | `f36c6bc97ec32dac92a33739340291a7ebd039f8ef97a11bbb4700b449c80c08` |
| `assets/lifelike/cast/kitface2.js` | `cast/kitface2.js` | `40089eca9fa4e4814f879b237492a917b553d3aed7112c30b06d821652b8e770` |
| `assets/lifelike/cast/kitshapes.js` | `cast/kitshapes.js` | `899fb48469427c26d97d8afacbdf92b8e17442bc385d655a7a127c1537ff7913` |
| `assets/lifelike/cast/kitwear.js` | `cast/kitwear.js` | `b0b441203776e8b44b5307be62812107cbe9cd6587eb5c874e04ee1550e9a65e` |
| `assets/lifelike/cast/kit-LICENSE.txt` | `cast/kit-LICENSE.txt` | `cfc7749b96f63bd31c3c42b5c471bf756814053e847c10f3eb003417bc523d30` |
| `assets/lifelike/cast/kit-NOTICE.txt` | `cast/kit-NOTICE.txt` | `8c23e8802ca37c317d794bdafdc7ece3bf65c37ccece7a5835108b3d93fbf5ad` |
| `assets/lifelike/LICENSE-kit.txt` (and here) | `LICENSE-kit.txt` | `e10f6942861f82297665ea90fe0e358febb3022f46c9384af41e79d0f0ddfb79` |
| `assets/lifelike/docs/kit.md` | `docs/kit.md` | `38d78222475627a19ad6f2adc2aa5818a784af30296b59522bf2dafc3956131d` |
| `engine/figure/kawabe/puppet.js` | `js/puppet.js` | `1083c81c657137af7e1b6436399b16c87e954b416e33c23c595fa7454405b9d4` |
| `assets/lifelike/cast/moves.js` | `cast/moves.js` | `84e42c2ec997cd60ceed41b711844bf161673c6837e8fe5a806bc7bd9ee46a62` |
| `engine/figure/kawabe/suits.js` | `js/suits.js` | `29a077c9a988c77f853bb8a14f69c42c260e7a6d4c2f58cb93392502983092fc` |
| `tools/kawabe-kit/*.py.txt` | `tools/kit/*.py.txt` | fourteen files, see the readme there |

The last four rows are not of the kit but of the page itself: the puppet that moves its people, their 33 movements, their armour, and the tools that made the kit.

`tests/lifelike.test.mjs` fails if any of these is not the file that is named here.

## Licences

- The kit is under the MIT licence, Copyright (c) 2026 rUv (`LICENSE-kit.txt`): `kit.js`, what is worn, the paint and
  the masks, the shapes not named m0 to m40, and its page.
- The shape of the body, its skeleton and the shapes named m0 to m40 are derived from Meta's Momentum Human Rig and stay
  under the Apache License 2.0 (`assets/lifelike/cast/kit-LICENSE.txt`). `assets/lifelike/cast/kit-NOTICE.txt` says what
  was taken from it and what was changed. Both files go wherever the three data files go: a game published from Arcadia
  that has somebody lifelike carries them (`engine/ship.js`), and names both in its credits.
- `puppet.js`, `moves.js` and `suits.js` are files of the Kawabe page, which is rUv's own; its `LICENSE-kit.txt` does not name them. They are used here at rUv's word. The movements are, in the words
  of the file itself, from "Higgsfield's motion library, taken off the characters it was fitted to": whoever passes them on outside Arcadia should look at Higgsfield's terms first.
- Nothing here is from Epic Games.

## What Arcadia changed

In `kit.js`, two things, each marked "Arcadia's" where it stands (alpha 33); in the other files above, nothing:

- **The scalp's picture.** Each close shell of hair was read across the whole breadth of its box on the sheet, of which it is painted only the left half: the back of every head was cut away between the strands painted on the right. It is read across its own half now. (The Kawabe page has the same fault.)
- **Hair from a model.** A look may carry a `mane` (`engine/figure/mane.js`), whose locks are then laid over the shell in place of the style's own cards.

Beside them stand four things that are Arcadia's own:

- `again.js`, in place of the Kawabe page's `js/again.js`, which `kit.js` imports. The page's file imports the three data
  files as modules. Arcadia's fetches them as text, the way it fetches every other file, and reads the constants in them
  without running anything. `kit.js` is not told the difference. It answers for `moves.js` in the same way.
- `bones.js` lays the puppet's answer, a turn and a place for each of the 26 joints, on the bones of an Arcadia body.
- `wardrobe.js` holds the two lists of colours that `suits.js` asks its page's wardrobe for.
- `engine/figure/lifelike.js` gives `kit.js` the renderer it asks for (one that keeps the bytes it is handed), reads the
  body it has shaped, and gives each of the kit's 26 joints a bone of Arcadia's. The points, their weights and their centres of
  rotation are the kit's; `render/materials.js` turns a point about its centre as the Kawabe page's renderer does.

## What the kit asks

One adult body; no child's body. Its makers ask that it is not used to make a likeness of a real person.

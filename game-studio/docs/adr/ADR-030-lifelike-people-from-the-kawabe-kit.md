# ADR-030: Lifelike people, from the open character kit of Kawabe

Date: 29 December 2026. State: built (alpha 19.6).

## What was missing

Arcadia had three sorts of people. Kawabe's villagers are built in code. Characters are designed in the studio from simple forms:
they are changed by sliders, live in the world file and go into a published game, but they are figures, not people. And somebody
can come as a file from a generator: closer to a person, but one fused statue that no slider changes, kept in one browser, and
left behind when a game is published ("somebody plain stands in").

Nothing gave a person who is lifelike, can be shaped, and travels with the game.

Two things were looked at.

- **Humanoit** (github.com/azakhary/humanoit). Its code is MIT. Its characters are MetaHuman data from Epic, under the Unreal
  Engine licence: its setup makes the user accept that licence, and the licence has a part for tools that let others build
  products, which Arcadia is. That data was not downloaded and is not in Arcadia.
- **The Kawabe page's own kit**, published the same day "so others can take it": a lifelike adult body on Meta's open body
  (Momentum Human Rig, Apache 2.0), with a face, skin, eyes, hair and clothes made for it, shaped by 46 sliders. MIT for all
  that is Kawabe's. Nothing of Epic's.

## What was decided

**The kit is taken as it stands, and run as its makers wrote it.** `engine/figure/kawabe/kit.js` and the three data files in
`assets/lifelike/cast/` are the files of the Kawabe page, byte for byte; a check holds their sums. Both licences and Meta's notice
lie beside them (`engine/figure/kawabe/README.md` says which file is which).

The kit was written for a renderer that draws 32-byte points on a `GPUDevice`. Its page says how to give it another one, and that
is what was done: `engine/figure/lifelike.js` hands it a renderer that keeps the bytes it is given. After each look the two
buffers the kit fills (the body; everything worn) are read into somebody of Arcadia's.

Only one file beside the kit is not the page's: `again.js`, which `kit.js` imports to fetch its data. The page's version imports
the data files as modules. A studio page that is bundled, and a published game whose files lie in packs, cannot do that, so
Arcadia's version fetches them as text like any other file and reads the constants in them. Nothing in them is run.

**The body stands on Arcadia's skeleton.** Arcadia's skeleton is Kawabe's older rig, so the two are close.

- The kit's 26 joints are folded onto Arcadia's bones: the three joints of the spine onto spine and chest, toes onto feet. The
  kit's left is at +x, which Arcadia's skeleton calls R.
- The skeleton at rest takes this body's own lengths from where the kit's joints are (`fit.js skeletonOf`), so longer legs are
  longer bones and the walk fits them. The kit is made in a T; Arcadia's people hang their arms. What ties the two is how each
  bone was turned when the surface was made, as for everybody who comes as a file.
- Six bones are grown for it: two lengths of fingers on each hand, which close in a fist as the kit's hands do, and two collar
  bones. Arcadia's clips do not move a collar bone, so each follows its arm by a share of how far the arm is from level. The
  shoulders sink when the arms hang and rise when they are lifted. Without that, a body made with level arms stands square.

**It is drawn turned about centres of rotation, as on the Kawabe page.** Every point of the kit carries the centre it turns
about. `render/materials.js centred()` mixes the bones' turns as quaternions and carries the point round its centre: the same
arithmetic as the page's shader, written for three.js. The skeleton's own blending is left to give each point the way it faces
and what moved, for motion blur. Measured without a screen: in the pose the kit was made in, every point lands within 0.1 mm of
where the kit has it; hanging its arms the bare body keeps 96.5% of the room it takes up, against 95.8% blended plainly.

**A look lives in the character.** `characters.<id>.lifelike` holds the kit's own form of a look: the sliders that were moved and
fourteen choices by number, a few hundred bytes. It is checked value by value by the Kawabe page's rules, so a look kept there
can be set here. Because it is in the world file, a lifelike character goes into a published game whole, which a brought-in
person does not. The game then carries the kit's three files (1.3 MB), both licences, the notice and the kit's page, and names
the kit and Meta's body in its credits.

The character keeps its sculpted fields. They are what is seen until the kit has arrived, and where it cannot be had.

**One kit serves everybody.** It is shaped for one look, read, and shaped for the next. A body is known to the engine by a name
made from its look, so the same look is the same body wherever it stands. The two painted sheets lie side by side in one picture,
shared by all whose paint is the same: a slider that only changes shape does not make a new picture. A step of a slider takes
about 10 ms in headless Chrome.

**The designer follows the Kawabe builder.** Body, Face, Hair and Clothes, with the kit's sliders, skins, eyes, hair and dyes,
"Set these back" and "Surprise me". The Body section says which body a character has: sculpted or lifelike. On the bench somebody
lifelike is turned towards the sun, because a face like a real one wants light on it.

## What it costs

- 1.3 MB fetched the first time a world has somebody lifelike, and not before.
- One picture for each different paint in use: 3072 by 2048 where there is a graphics card, 1536 by 1024 on a phone.
- 21,600 triangles for one dressed body at its finest; 13,000 and 9,500 at the two lighter settings.

## What is not there

- The kit's own limits come with it: one adult body and no child's; hair that is a shaped cap with painted strands; one jacket
  and one pair of wide trousers; eyes that do not blink; no likeness of a real person, which its makers ask.
- What a sculpted character wears from the modeller (a hat, a sword on the back) is not put on a lifelike body yet.
- A lifelike body far off is drawn with the same triangles as near by. The kit has coarser lists; they are used by the lighter
  settings and not yet by distance.
- The moves are Arcadia's. Kawabe's own filmed moves were not taken.
- Seen in headless Chrome only: no real phone, no Safari, no real graphics card.

## Checks

`tests/lifelike.test.mjs` (7): the files are the ones that were taken; they are read as data; every point hangs on bones that
exist, feet on the ground, arms hanging at rest; the made pose is reproduced and the body stays whole; sliders and choices change
it; a look is checked by the page's rules; a game with somebody lifelike carries the kit, its licences and its thanks.
`tests/browser/life_test.mjs`: the designer, the world and a game played as somebody lifelike.

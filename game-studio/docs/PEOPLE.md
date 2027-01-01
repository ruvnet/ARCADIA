# People who come as files, and moves that come from film

Arcadia draws four sorts of people. Kawabe's villagers and wayfarer are built in code. Characters are designed in the studio
(`engine/character/`). Somebody can come as a file: one surface with pictures of its own, from a generator or a sculptor, put on
the skeleton everybody shares. And a character can be lifelike: a body shaped by sliders, from the open character kit of Kawabe
(`docs/LIFELIKE.md`). This page is about the third sort, and about the moves all but Kawabe's people can do.

## Who there is

Each is a kind of its own, `figure:<id>`, on the People shelf and in chat. What a world can change about them: the height (`p.tall`) and,
where one colour rules, the colour of the clothes (`p.cloth`). The part that is cloth is told by its hue in the picture and by its height
on the body; folds and wear stay.

| id | Label | Height | Who | Dyed |
|---|---|---|---|---|
| `traveller` | Traveller | 1.80 m | Straw hat, straw cape, a roll on the back | Jacket |
| `reed` | Reed fighter | 1.74 m | Green tunic, red headband | Tunic |
| `crane` | Old master | 1.73 m | White beard, grey robe | Belt |
| `porter` | Porter | 1.82 m | Broad, bald, a quilted coat | Coat |
| `tenant` | Tenant | 1.58 m | An old woman in a cardigan and glasses | Cardigan |
| `courier` | Courier | 1.72 m | Cap, scarf, a satchel at the hip | Jacket |
| `dockhand` | Dockhand | 1.80 m | Hard hat, plait, tool belt | Overalls |
| `racer` | Racer | 1.70 m | A racing driver's suit and gloves | Suit |
| `pilot` | Pilot | 1.74 m | Leather jacket, goggles, high boots | |
| `surfer` | Surfer | 1.70 m | Barefoot, a short wetsuit in blue and coral, hair tied back | Suit |
| `champion` | Champion | 1.76 m | Light armour over a suit, a red sash | Suit |
| `weaver` | Weaver | 1.60 m | Headcloth, indigo work clothes, an apron | Clothes |
| `fisherman` | Fisherman | 1.66 m | White beard, a basket on the hip | Jacket |
| `keeper` | Keeper | 1.52 m | An old woman, white jacket with wide sleeves, bells | Trousers |
| `farmer` | Farmer | 1.72 m | Headband, open jacket, straw sandals | Clothes |
| `swordsman` | Swordsman | 1.86 m | Steel mask, hood, plates to the knee | |
| `brigand` | Brigand | 1.78 m | Wooden mask, a ragged poncho | Poncho |
| `brawler` | Brawler | 2.05 m | Horned mask, fur collar, rope belt | Tunic |
| `scout` | Scout | 1.68 m | White mask and hood, one shoulder plate | |
| `dancer` | Dancer | 1.70 m | White mask, hair pinned up, wide sleeves | Tunic |
| `stone` | Stone keeper | 2.10 m | A hooded statue in a robe to the ground | |
| `child` | Child | 1.24 m | A mop of black hair, a patched yellow jacket | Jacket |
| `merchant` | Merchant | 1.68 m | Moustache, orange sleeves, purses at the belt | Sleeves |
| `cook` | Cook | 1.58 m | White headcloth, dotted red jacket, a long apron | Jacket |
| `monk` | Monk | 1.72 m | Shaven head, saffron and brown, a string of beads | Robe |
| `warden` | Warden | 1.82 m | Veiled face, grey plates and beads | |
| `lamp` | Standard lamp | 2.05 m | A lamp that has come alive | |
| `clock` | Tall clock | 2.15 m | A grandfather clock that has come alive | |
| `wardrobe` | Wardrobe | 2.05 m | A wardrobe that has come alive | |

A phone fetches 24,000 to 30,000 triangles and pictures of 1,024: 0.62 to 0.81 MB a person, the traveller 1.29. A computer fetches 60,000
and 2,048: 1.40 to 2.02 MB, the traveller 3.42. A computer with no graphics card fetches 10,000 to 13,000 and the colour picture alone.

All were made with Tripo H3.5 through Higgsfield from descriptions, the thirteen from `keeper` to `warden` for Kawabe.

## Somebody of your own

**In the studio:** People, Bring somebody. Choose a `.glb` of one person standing with their arms held out (up to 40 MB and two million
triangles), say how tall they are, and wait: four to ten seconds of work for one core of a computer. They then stand on the bench as they were made, with every
joint a dot. A dot that is in the wrong place is dragged to the right one, from the front and from the side, and the bones are put in
again when it is let go. Walk and Strike show how they move. Keep them puts them on the shelf and in the world.

Bring only what you may use.

**From a command line,** by the same code: `node tools/people/bring.mjs <file.glb> <id> --height 1.72 --look out.png`. It writes
`assets/people/<id>/`, the entry in `assets/manifest.json` and the recipe, and draws them in six poses. `ARCADIA_MODULES` names a folder
with `sharp` and `meshoptimizer` in its `node_modules`.

What happens to the file, all of it in a worker (`engine/figure/bring.js`):

| Step | Where | Notes |
|---|---|---|
| Read | `glb.js` | Several meshes and materials become one, their pictures one sheet. Meshopt is read, Draco and KTX2 are refused. Bones of its own are not used |
| Lighter | `thin.js` | To 60,000, 24,000 and 10,000 triangles, by Garland and Heckbert's quadrics. Every corner left is one the maker made, so nothing slides on the picture; cuts of the picture are kept; hands and face keep more than the rest |
| Stood up | `find.js` | Whichever way is up in the file and whichever way it looks: the plane that mirrors a person says which way across is, the toes which way forward is |
| Joints | `find.js` | See below |
| Bones | `fit.js` | The skeleton at rest with this person's own lengths, and which bones each point follows |
| Pictures | `bring.js` | Raised by how dark they are on average, since a maker paints its shadows in; two sizes |

**Where they are kept.** In the browser's own storage (`engine/figure/own.js`, IndexedDB `arcadia-people`), about 10 MB each, under a name
worked out from the bytes of the file: `own-` and twelve letters and digits. The file itself is not kept and nothing is sent anywhere.

**What a world holds of them.** A world is plain data and stays small, so the surface is not in it. It has a character of that name
(`characters.own-...`, about 900 letters), as tall and in the same colours, with `brought: { from, height }`. Where the file is in the browser
`figure:own-...` is drawn as the person; everywhere else, in a published game too, the character stands in: somebody plain. The studio
says so when such a world is opened and in the inspector. Whoever brings the same file gets the same name, and the world finds them.

## Joints found without a hand

`engine/figure/find.js` takes points and triangles and gives a recipe: where the joints are, how the feet stand, where the sleeves are set
in, which way fingers and thumbs bend. It says in words what it was unsure of. It wants somebody standing with their arms held out,
straight or at a slant; anything else is refused with a sentence.

- **Arms** are followed from the fingertip inwards, slice by slice. The wrist is the narrowest place behind the hand; a sleeve hangs below
  the arm in it, so the arm runs above the sleeve's own middle; the elbow is halfway.
- **Legs** are followed up from the ground for as long as there are two of them. Above that a skirt or a coat hides them, and hip and knee
  are put where a body of that shoulder height has them. Somebody made in a stride is told left from right by where the legs part, and a
  foot on its toes is laid flat.
- **Hands** are walked over from the wrist: fingertips are the places further than everything round them, and the thumb is the one whose
  web is nearest the wrist.
- **What is carried or hangs** is found too: a bag or a basket on one hip is made stiff and goes with the hips; an apron goes as the
  thighs under it go.

Against the five whose joints were read off drawings by hand, in centimetres, the right and the left side:

| | Shoulder | Elbow | Wrist | Hip | Knee | Ankle |
|---|---|---|---|---|---|---|
| `reed` | 1.5 1.2 | 1.0 1.0 | 0.5 1.4 | 1.1 1.5 | 1.7 2.6 | 0.3 0.4 |
| `crane` | 3.6 2.6 | 3.5 2.6 | 1.2 1.4 | 1.4 1.6 | 2.1 2.7 | 0.6 0.7 |
| `traveller` | 0.9 0.9 | 1.4 1.4 | 1.4 2.2 | 4.5 4.7 | 3.8 4.1 | 0.9 1.6 |
| `porter` | 1.0 2.6 | 1.3 1.6 | 1.7 1.1 | 6.5 6.5 | 3.5 4.2 | 2.4 1.1 |
| `lamp` | 3.2 1.3 | 7.0 3.4 | 3.1 5.0 | 6.6 4.9 | 8.5 6.8 | 8.5 11.6 |

Hips and knees under a coat are a guess for the hand and the find alike. The lamp is no person: its legs are rods, and its recipe stays the
hand's. `node tests/find.test.mjs` measures this again.

`node tools/people/find.mjs <thinned folder> <id> --look out.png` writes `tools/people/<id>.json` and draws the find over the figure. What a
hand knows better goes under `"by hand"` in that file (`{ "joints": { "head": [0, 1.5, 0.02] } }`), and always wins; label, credit, `cloth`,
`material` and `keep` are left as they are.

## One of ours, step by step

1. **Thin it:** `python tools/people/thin.py <file.glb> <folder> <height>` (Blender's Python), or let `bring.mjs` do all of it.
2. **Find its joints** (above) and look at the drawing.
3. **Fit and pack it:** `tools/people/build.sh <id> <folder>` writes `assets/people/<id>/` and the manifest entry.
4. **Look at it:** `node tools/people/look.mjs <id> out.png "stand;step;up;sit;kick;punch" front,side,back`, a few seconds without a browser; or
   `tools/people/look.html`, the engine itself.
5. Add a label, `"material": { "lift": 1.6 }` (how much its dark pictures are raised) and `cloth`, and build it once more.

What else a recipe can say:

| Entry | For |
|---|---|
| `hard` | A body of hard pieces (the clock, the wardrobe): planes that cut it where piece meets piece. Every piece follows one bone wholly, the cuts are closed, and `balls` and `rods` are put where the maker left a gap |
| `parts` | Things that are stiff, hang from bone to bone (`down`), or lie over the body and go as it goes (`over`), told by a box, a colour or a place on them |
| `keep` | Arms that go round a box (`x`, `z`, `y`: a wardrobe's own door), and thighs that open only so far (`legs`, in degrees: a robe to the ground) |
| `swing` | A piece that swings by itself (the clock's pendulum) |
| `still` | Stands exactly as made until a bot that waits is woken: furniture that comes alive |
| `roll`, `splay`, `pitch` | How palms, legs and feet were turned as it was made |

Not done: a face that moves, separate fingers, clothes that can be taken off (there is nothing under them), and hair or cloth that is
simulated. A robe or a skirt is shared out between the legs, so a high kick stretches it; wide sleeves stay stiff when the arms go over the head.

## Moves from film

`engine/figure/moves-data.js` holds four clips of somebody fighting the air, thirty times a second, as turns of seventeen bones and the
way the hips went. Nothing of the pictures is in it. `engine/figure/moves.js` says which stretch of which clip is which move, when a
blow lands, with what, how hard and how far it reaches:

| Move | Lands with | Notes |
|---|---|---|
| Guard | | The stance somebody holds who faces an opponent |
| Lead hook, Overhand | fist | The first two of a combination |
| Crescent kick, Turning kicks | foot | The last two; the turning kicks land twice |
| Flying kick | foot | A strike at a run |
| Duck, High block | | High blows pass over one who ducks; a guard takes three quarters off |
| Tuck jump | | |
| Takes a blow, Takes a hard blow, Goes down | | Keyed by hand: nobody was filmed being hit |

A thing that Walks and has the behaviour **Fights** uses them: the main button strikes, and strikes again if pressed in time; the
second ducks. A Bot with Fights picks a move by distance and sees a blow coming as well as its skill allows. `games/mat/world.js` is
three rounds of it, and holds nothing any other world could not.

The capture itself (tracking, the lens, the fit to one body, the feet on the floor) is in `tools/mocap`, which has a page of its own.

## Walking

`engine/figure/gait.js` moves the legs of designed characters and of people from files. No clip is played: each foot is set down
somewhere in the world and stays there while the body passes over it, so nothing slides at any pace, sideways, backwards, on a slope or
for any length of leg. `node tests/gait.test.mjs` walks two bodies at seven paces and measures it.

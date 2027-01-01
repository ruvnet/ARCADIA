# Animals on four legs, and riding

The first is a horse, `animal:horse`, on a shelf of its own (Animals). It stands where it is put while a world is edited. As soon as the
world is played it is alive: it wanders, grazes, comes when it is called, shies from a fight, and can be ridden. `games/paddock/world.js`
is a small world for it: a ring with six low fences, a round against the clock, open land, and two loose horses.

## What a world can say

| Setting | Default | What it does |
|---|---|---|
| `p.coat` | `as made` (a bay) | `chestnut`, `black`, `grey` or `palomino`: the coat, the lower legs, and mane and tail are each dyed, their shading kept |
| `p.saddle` | true | off: the back under it is seen; bridle and breast strap stay on |
| `p.size` | 1 | 0.6 to 1.2 times life size (1.62 m at the withers); paces, steps and jumps go with it |
| `c.ride` | on | *Can be ridden*: how near one must be (`reach`), its top speed (`top`, 13 m/s), how high it jumps (`jump`, 1.1 m; 0: not at all), how far it strays (`wander`, 8 m), and who begins in the saddle (`rider`, a name). Without it a horse only roams |
| `settings.game.clock` | `at once` | `at the first gate`: a race is timed from the moment its first gate is passed |

`item:jump` is a fence whose rail height is a setting. Like `item:gate` it is a gate of a race, and it has to be jumped. `build:rails` is a ring of
rails with a way in; `build:trough` and `item:bale` are what stands about in such a place.

**The controls.** Beside a horse the action button says Mount. In the saddle the stick says which way and how fast: a little for a walk,
half for a trot, all of it for a canter, and a gallop while the action button is held. The second button says Jump: the horse is told, and
takes off from where it can clear what is in front of it. Standing still, the action button says Dismount. On foot, the second button (or
F, or C on a gamepad) calls the nearest horse, if one is within 40 m. Touch, keyboard and gamepad all go through `engine/play/controls.js`.

**Bots ride.** Give a figure a Bot in race mode, and write its name as the `rider` of a horse.

## How it goes

Nothing is played back (`engine/animal/stride.js`). Each hoof is set down somewhere in the world and stays there while the body passes
over it, first flat, then rolling off its toe; then it swings to where the body is going to be. When each comes down is the pace's
business (`gaits.js`), and one pace turns into another by the feet drifting to their new times, so that nothing is skipped.

| Pace | Speed | Feet come down (share of a stride) | Stride at that speed | On the ground, fore |
|---|---|---|---|---|
| Walk | 1.7 m/s | LH 0, LF 0.24, RH 0.50, RF 0.74 | 1.84 m | 0.62 |
| Trot | 3.6 | LH and RF 0, RH and LF 0.50 | 2.74 m | 0.39 |
| Canter (left lead) | 6.5 | RH 0, LH 0.29, RF 0.31, LF 0.57 | 3.77 m | 0.32 |
| Gallop (left lead) | 13 | RH 0, LH 0.12, RF 0.31, LF 0.49 | 5.98 m | 0.21 |
| Rein-back | -0.9 | LH 0, RF 0.04, RH 0.50, LF 0.54 | 0.98 m | 0.63 |

It goes up a pace at 2.35, 4.7 and 9 m/s and down again at 8.2, 4.2 and 2, so that it does not dither between two. On the other lead left and right
change places; the lead is taken from the way it turns. A bigger or smaller animal has the pace that goes with its speed over the root of its leg length.

- **The legs** bend as a horse's do. A fore leg stands on a straight knee, which gives just before the hoof leaves the ground; in the air knee and elbow
  share what the leg has to shorten, about two to one. A hind leg's stifle and hock fold as one, tied as they are by its sinews.
  The knee folds to about 73 degrees in a walk, 91 in a trot and 113 in a gallop.
- **The trunk** rides on the legs: highest over a standing leg in the walk, lowest in the middle of a stance in the other paces, never higher than the
  legs that stand can reach. The pelvis follows the hind legs and tucks under in canter and gallop.
- **Neck and head** nod twice a stride in a walk and swing once in a canter; at a gallop the neck is long and low. In a turn the animal leans and bends along it.
- **On a slope** the legs stand towards the slope's own upright, steps are shorter, and each hoof lies as the ground lies. A step's edge is seen before the hoof
  is there and stepped over (at a walk up steps of 16 cm a swinging toe still cuts the edge by up to 5 cm; one that is down never sinks in).
- **Standing** it rests a hind leg, moves its ears one at a time, flicks its tail, shakes its head and grazes, its muzzle on the ground wherever the ground is (the neck is drawn out by a sixth for that: a horse slides its shoulders forward, which these bones do not).

### Where the numbers come from

- Witte, Hirst and Wilson, *Effect of speed on stride parameters in racehorses at gallop in field conditions*, J. Exp. Biol. 209 (2006) 4389:
  [stride frequency, and the time each foot is down, from 9 to 17 m/s](https://cob.silverchair.com/jeb/article-pdf/209/21/4389/1541743/4389.pdf). The gallop's stride and stance are its fitted curves.
- Clayton, *Comparison of the stride kinematics of the collected, working, medium and extended trot in horses*, Equine Vet. J. 26 (1994) 230:
  [stride lengths from 3.2 to 4.9 m/s](https://madbarn.com/research/comparison-of-the-stride-kinematics-of-the-collected-working-medium-and-extended-trot-in-horses). The trot's stride is a line through them.
- Clayton, *Comparison of the stride kinematics of the collected, medium, and extended walks in horses*, Am. J. Vet. Res. 56 (1995) 849:
  [1.57 m at 1.37 m/s, 1.93 m at 1.82](https://agris.fao.org/search/fr/records/65df0ea563b8185d9caa9089).
- Clayton and Hobbs, *A review of biomechanical gait classification with reference to collected trot, passage and piaffe in dressage horses*,
  Animals 9 (2019) 763: [the speeds of each pace, and how evenly a walk is spaced](https://pmc.ncbi.nlm.nih.gov/articles/PMC6826507).
- Loscher and others, *Timing of head movements is consistent with energy minimization in walking ungulates*, Proc. R. Soc. B 283 (2016) 20161908:
  [how far head and withers rise and fall in a walk](https://pmc.ncbi.nlm.nih.gov/articles/PMC5136594).
- Hildebrand's gait diagrams, for the order of the feet: [symmetrical gaits of horses, 1965](https://scilit.com/publications/b17c0ed7f2f640b4c7f51bccf81a27e5) and
  [asymmetrical gaits, 1977](https://scilit.com/publications/070f8539240a9b73f29cd1d31456b9ca).
- From memory and not looked up again: Clayton's canter strides (2.00 m at 3.27 m/s to 3.47 m at 5.97), Muybridge's plates (a galloping horse leaves the ground
  with its legs gathered under it, not stretched out), Hoyt and Taylor on when horses change pace, and Alexander on animals of different sizes
  moving alike at the same speed over the root of the leg.

How far each joint folds in the air was set by eye against those plates; no measured joint angles were copied.

## Being ridden

`engine/play/steed.js` is the horse as the physics has it: two walkers' capsules a fixed way apart, one under each end, so that it is as long as it
is, lies along a slope, does not turn its hindquarters into a wall, and pushes what is loose. It looks ahead, pulls up before a wall or a beam its rider
would not fit under, wades no deeper than its belly, and measures its stride to a fence. In a jump both hind feet step in and push, each end has a flight of its own, and the forefeet come down one after the other, so that it canters straight on. `engine/play/ride.js` is who is on it and what the
buttons mean; `engine/animal/rider.js` seats a person: seat in the saddle, feet in the irons, hands at the reins, swung up from the near side, folded forward
over a fence. `mind.js` is what it does with nobody up. All of it runs with no screen, so the headless player rides too.

The camera steps back and widens a little as the horse goes faster (`view.js`).

## What touches the ground says so

`H.feet()` gives each hoof's place, whether it is down, whether it slides, and its speed. Each frame every hoof that is down, and every one that swings low, calls `E.press?.step(x, z, radius, depth, dx, dz)`
(the grass, if it can be trodden), and every hoof that comes down makes its sound by what it lands on (grass, sand, stone, wood, metal, snow or water: one
effect in `engine/audio/sfx.js`), dust on sand, a splash in water.

## How the horse was made, and the next animal

`assets/animals/horse` came from Tripo H3.5 through Higgsfield as one skin, from a description written for this project. `tools/animals/build.sh <id> <file.glb>`
does the rest, from a recipe (`tools/animals/horse.json`) that says where the joints are:

1. `thin.py` welds it, cuts off the reins (they are drawn anew, from the bit to the hands or the neck) and makes 58,448, 28,000 and 10,000 triangles.
2. `rig.py` lays the skeleton in: 40 bones, the same for every four-legged animal (`skeleton.js`). Which bones a point follows is worked out from the piece of the body it is nearest to and smoothed over the skin;
   saddle, blanket and girth are one stiff piece, so are the hooves. It also tells coat, dark legs, and mane and tail apart, for the dye.
3. `bare.py` works out the back under the saddle: the surface that bends least while it carries on the skin round the hole, kept under where the blanket lay.
4. `pictures.py` and `pack.mjs` write the files and the entry in `assets/manifest.json` under `animals`.

A dog, a deer or a cow takes a recipe and nothing else to stand, be dyed and go: the same bones with other lengths. `beastOf('dog', { withers: 0.6, ... })` makes one
without a model, which is how the tests know that it goes. What each would still want is its own habits and voice, and a dog's own gallop (it has two flights in a stride, a horse one).

## What it costs

| | No graphics card | Phone, WebGL 2 | Computer, WebGPU |
|---|---|---|---|
| To fetch, once | 0.46 MB | 0.88 MB | 1.97 MB |
| Triangles | 10,000 | 28,000 | 58,448 |
| Picture memory, all horses together | 5.6 MB | 12.6 MB | 50 MB |
| Draws for each horse | 1, and 1 for its reins | the same | the same |
| Pictures looked up for each point of it | 1 | 3 | 3 |

A horse without its saddle is drawn with 49,400, 25,500 or 11,200 triangles, one draw more, one picture more (2 MB), and 60 KB more to fetch. Working out how one horse goes takes about 0.1 ms of a
frame, and 0.06 to 0.16 ms of each step of the physics (measured on the processor of a small server). No pass of its own is drawn for any of it, and a world with no horse
fetches nothing. The horse is drawn at one level of detail whatever the distance.

## Checked, and not

`node tests/horse.test.mjs` holds the files together, times the feet of each pace against the figures above, and measures on the posed skeleton, not on what the stride says of itself, that a hoof which is down
moves less than a centimetre and that no joint leaves its range, at thirteen speeds, on slopes of 9 and 17 degrees, on steps, round four circles, on the spot, through every change of pace, in a sliding halt, at three sizes and on a dog's
measures; then over rides the physics really ran, across hills, up a stair and over fences of 0.5 to 1.1 m at 4 to 11 m/s, where every hoof clears the rail; then somebody mounts, rides, jumps and gets down with no
screen, twice alike, and a robot rides the paddock's round. `node tests/ride_page.test.mjs` runs the page's own engine and scene against a graphics device that only listens, as a computer and as a phone: the buttons, the reins, the view,
the call, a coat or a saddle changed in the inspector, and that nothing is left behind when play stops.

Not done: a horse in harness or a second rider; a rider's reins as something that can go slack and swing; a mane and tail of loose hair (they are part of the skin, the tail on four bones);
bridle and breast strap cannot be taken off; swimming (it will not go out of its depth).

## Animals of field and wood (alpha 29)

Eighteen kinds, each a small company that lives where it is put: deer, stag, fox, hares, snow hares, wild boar, snow monkeys, tanuki, raccoons, sheep, cows, dog, cat, red-crowned cranes, gulls, eagle, crows, pigeons
(`creature:deer` and so on, on the shelf of Animals). They were made for the Kawabe game (github.com/ruvnet/kawabe) and brought over by `tools/critters/pack.mjs`.

| Setting | What it does |
|---|---|
| `p.count` | how many, 1 to 24 |
| `p.range` | how far they stray from their place, in metres |
| `p.size` | 0.5 to 2 times life size |
| `p.aloft` | birds only: how many of them ride the wind (0 to 1) |

What they do (`engine/creatures/wildmind.js`, plain numbers): graze, walk a little, sit, lie down, sleep at night. A shy one lifts its head when somebody comes, and is gone when somebody comes near or a car goes by; the rest of
the herd follows half a second later. Birds fly off together and come down again when nobody is about. Sheep and cows let one stand beside them. A dog comes to whoever comes. They keep out of water and walk round what is built.
None of them can be hurt.

How they are drawn: one herd is one call (`engine/render/herd.js`), with the skeleton of each worked out on the processor (`engine/creatures/critter.js`) and four bones to a point on the card. Three finenesses, chosen by the nearest of them.
A kind is 60 to 250 KB and is fetched when the first of it is seen. A published game takes along only the kinds it has.

`country()` in `engine/surround.js` puts some into every country by its season (`LIVING`); `life: 0` leaves them out. The demo worlds have theirs in `LIVES` in `games/index.js`, placed by where the player begins.

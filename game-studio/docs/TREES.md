# Trees that are grown

Every tree on the Trees shelf is grown: from a species, a seed and an age, in the page, in a second or two. None was modelled and none is
fetched. Two trees with the same numbers are the same tree; another seed is another tree of the same kind.

## Putting trees in a world

| Kind | What it is |
|---|---|
| `tree:cherry` `tree:oak` `tree:maple` `tree:camphor` `tree:birch` `tree:willow` `tree:winter` | Broad trees and a birch. `camphor` is the old tree of a shrine; `winter` an old zelkova with its leaves down |
| `tree:spruce` `tree:blackpine` | A spruce, and a crooked pine that can stand on a stone |
| `tree:bamboo` `tree:wisteria` | A stand of canes; a vine on a frame one can walk under |
| `tree:fern` `tree:reed` `tree:azalea` | What stands low. One walks through it |
| `tree:wood` | Up to 500 trees strewn over a stretch of ground, a few different ones of each species, none nearer another than you say |
| `tree:<your own>` | A tree drawn in "Grow a tree" and kept in the world (`doc.trees`) |

Each has: Seed, Age (1 to 100), Size, Season (spring, summer, autumn, winter), How full, and Falling (petals or leaves a second). The pine has a
stone beneath it. The trunk stands in the way of whoever walks; the crown does not. On a slope the foot of a tree follows the ground.

World settings that trees answer to: Wind (0 is still), Snow, Autumn, Blossom (how much of it is out), and **Falling petals** (`look.petals`, 0 to 3, 1 by
default: all that falls, more or less of it). They follow the weather (`E.weather`): in
rain leaves go dark and glossy and hang, and jump under the drops; falling snow lies on them, more of it the longer it falls. `E.look.rain`, `E.look.wet` and
`E.look.frost` (0 to 1; rime on every thin twig) say otherwise where a game sets them.

## The trees that were there before

A world with `look.trees: "grown"` (Settings, Trees drawn as) shows the simple trees of the Plants shelf, a meadow belt and the hamlet's great tree as grown ones. The document does
not change: a `plant:cherry` stays one, stands in the same place and on the same trunk to whoever walks into it. `engine/grow/instead.js` says which species stands for which,
how old and how large. A belt grows in stands: pines with pines, broad trees together, cherries by threes and fours. The seasons go one tree at a time: at the half of
autumn half of them have turned; a phone, which has one shape of each species where other devices have two, turns them all.

**From the first picture on.** Until a tree has grown, a picture of that very tree, taken beforehand from eight sides (`assets/trees/`, 200 KB for all that a belt needs), stands
in its place, lit like the rest. The page waits for these pictures behind its cover, for two and a half seconds at most. When the tree arrives it takes over in half a second, straight at
the level that is wanted there. What a near tree will want next is grown while nothing else is waited for, whether anybody looks that way or not, so that it is there when somebody turns
round. After a change to a species, a leaf sheet or the way trees grow, take the pictures again: the head of `tools/tree_afar.mjs` says how; `tests/trees.test.mjs` fails until that is done.

**From above** (the editor, Build mode, the seaplane). A tree that is drawn as its picture is two cards: the trunk stands upright, the crown turns to the eye whatever the height it looks from,
and is as deep as the tree is wide. Where a tree throws no shadow of its own (on a phone past 45 m, and under one that is still its picture) a soft dark patch, as large as the crown's
shadow, lies on the ground where that would fall. It has no gaps in it as a real one has. It goes with Soft shadows. What is not mended yet: a picture looked down on still shows the gaps the crown has from the side.

## Grow a tree

Studio, Trees shelf, Grow a tree (or select a tree and choose Grow it on). The tree stands on the bench and grows as you draw the age slider.

- **Species**, and a die for the seed. **Age**, **Season**, how full, how much falls.
- **Crown**: its own, or round, oval, cone, column, vase, spreading, layered; or painted: put clouds where leaves should be and the boughs grow there.
- **Habit**: tall, wide, lean, gnarled, twist, the angle of its boughs, how it reaches for light or is weighed down, how it tapers, a stone beneath.

Closing the bench puts the tree on the shelf as the world's own. One drag is one step of Undo. The chat and MCP can do all of it: "plant a row of old
cherries along the path", "make the oak by the gate a hundred years old and lean it to the left".

    { "format": "arcadia.tree/1", "species": "cherry", "seed": 5, "age": 100, "spread": 1.2, "season": "spring" }

`{ op: "set", id: "world", path: "trees.old", value: that }` keeps it, and `tree:old` is then a kind like any other.

## Limbs as EZ-Tree grows them

EZ-Tree (https://www.eztree.dev, by Daniel Greenheck, MIT licence) has another way of growing: a tree is a page of numbers for the trunk and each of
three orders of branches: how many, at what angle, from where, how long, how thick, how crooked. Arcadia has that way beside its own. The limbs are
those EZ-Tree would grow from the same numbers, twig by twig; the leaves, the bark, the wind, the seasons and what is seen from afar are Arcadia's.

- **In the studio**: Trees shelf, Grow a tree, and choose one of the sixteen; or open **EZ-Tree limbs** on the bench of any tree. The part chooser goes
  from the whole tree to the trunk, boughs, branches, twigs, leaves and trellis, each with its sliders. "As its species grows" goes back to the other way.
- **Files**: Open a file reads the settings eztree.dev saves (Export, JSON); Save writes one it can open.
- **The arboretum** (New game) has all sixteen in a park.

    { "species": "oak", "ez": "oak-large" }
    { "species": "birch", "seed": 7, "ez": { "branch": { "levels": 2, "angle": { "1": 40 }, "children": { "0": 9, "1": 5 } }, "leaves": { "count": 14 } } }

Only what differs from EZ-Tree's usual numbers needs to be said, and only that is kept. Numbers out of range are mended and said so; a tree has at most
4,000 limbs and 60,000 leaves. `age` makes it younger, `season` colours it. Crown, habit and species shape do not apply to such a tree: its numbers say it all.
In code: `engine/grow/ez.js` (`limbs`, `ezPlan`), `ezpresets.js`. Why: `docs/adr/ADR-043-trees-by-ez-tree.md`.

## In code

```js
import { plant } from './engine/grow/tree.js';                    // plain JS, no page needed
const T = plant({ species: 'oak', seed: 3, age: 80 }, { level: 0 });   // T.wood, T.leaves: positions, normals, uv, index

const G = await E.withGrove();                                     // the renderer's side
const t = G.add({ doc: { species: 'oak', seed: 3 }, pos: [0, 0, 0], shed: 10 }); t.move([4, 0, 0]); t.letGo(0); t.remove();
G.shadeAt(x, z);                                                    // how much of the sky the crowns take there, 0 to 1
```

`node tools/tree_look.mjs out.png cherry,oak seed=1,2 age=60` draws trees without a browser. A species is a row of numbers in `engine/grow/species.js`; what each
means is told in `engine/grow/habits.js`. Why it is built this way, with sources: `docs/adr/ADR-005-growth.md`.

## What it costs

A belt of simple trees was one mesh of 25,000 to 152,000 triangles, drawn whole in the picture and again in the shadow's. Grown, from where the player starts, wood and leaves together
(and what falls in the shadow's picture), counted in Node on 28 December:

| World | trees | before | phone | high |
|---|---|---|---|---|
| yard | 178 | 49,236 | 22,000 + 11,982 | 95,728 + 41,182 |
| hamlet | 208 | 152,255 | 17,658 + 1,964 | 100,672 + 23,730 |
| rings | 150 | 130,120 | 9,712 + 0 | 31,058 + 17,672 |
| keeper | 164 | 59,860 | 49,870 + 13,972 | 180,156 + 58,528 |
| koi garden | 174 | 63,314 | 54,266 + 12,336 | 236,560 + 86,350 |
| tumble | 77 | 25,526 | 23,946 + 3,950 | 48,106 + 13,782 |

The yard was counted again when crowns had been filled in from above; the others were not. A phone that has little to draw draws it finer, up to about half of what it may.

What may be drawn is a budget, all that grows together, a shadow's triangles counted half. Everything steps back a little sooner when there is more of it.

| Tier | Triangles | Measured in "Under the cherries" (407 trees), walking the path |
|---|---|---|
| minimal | 40,000 | |
| low, a phone on WebGL 2 | 130,000 | 114,932 and 34,962 of shadow |
| medium | 900,000 | 367,132 and 145,166 |
| high | 2,200,000 | 488,130 and 161,636 (up a slope full of trees 1,598,140 and 403,694) |
| ultra | 5,000,000 | 488,130 and 161,636 |

Two draws for each kind of tree at each level, and two more in a shadow; the soft patches are one draw for all trees. A tree that is its picture is four triangles, its patch 112. 400 trees of eight kinds are 38 draws in the picture and 18 in a shadow on high, 28 and 4 on a
phone, and take half a millisecond of the processor each picture (measured on a server's; reckon with more on a phone). Their shapes are 7.7 MB on high and 2.5 on a phone. A
tree takes 64 bytes more. Growing one takes 0.1 to 0.6 s of a worker's time; two or three workers share it. No pass is added.
Pictures: a species' leaves 5.6 MB (1.4 on a phone), its bark 2.8 (0.7), what makes its leaves quiver 0.35 (none on a phone), each kind's picture of itself from afar
1.4 (0.35).

Frame times on an NVIDIA L40S at 1920 by 1080, a meadow and then 400 trees in it: medium 2.4 and 6.1 ms, high 1.9 and 2.4, ultra 1.9 and 6.2; a phone's page through
WebGL 2 5.4 and 5.5. They were taken on 27 December, before the last changes, with birches and spruces drawn as pictures only: they have to be taken again.

From afar to near a tree has four levels, the last its own picture. It is always one of them: it leaves the one it has where the band to the next ends and comes back only where that
band begins, and changes over in 0.45 s, so nobody who stands still sees two at once. In play, whatever hangs within an arm's length of the line from the eye to the player gives way,
leaves by the cluster and limbs by the pixel; a trunk does not, and no shadow changes. Leaves right before the eye (nearer than 0.9 to 2.4 m) thin out.

Switches (`?off=...` in the address, or the techniques page): `fractal` (what branches by rule), `colonize` (boughs that grow towards light), `blossoms`
(all leaves and flowers), `cutout`, `translucency`, `petals`.

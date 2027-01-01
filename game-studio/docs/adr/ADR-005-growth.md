# ADR-005: how trees are grown, and how a wood of them is drawn

28 December 2026. Accepted for the grown trees (`docs/TREES.md`).

## The question

Arcadia's plants were models of plants: a trunk, a few balls of green. The user asked for trees by name: fractal trees, space colonization,
foliage and blossoms drawn many at once, leaves cut out of their cards and lit through, wind, falling petals. The brief adds the measure:
trees that are grown, and that an art director would keep.

It has to hold close up, where one looks into a crown against the sun, and for four hundred trees on a hillside; on a big card and on the
user's own phone, which draws through WebGL 2 and may spend 150,000 triangles on everything that grows. A tree must be a short document, so
that a person can turn a dial, Claude can write one, and a world with a hundred of them stays small. Nothing may jump: not with age, not with
distance, not in the wind.

## What was weighed: the shape of a tree

| Way | What it does | Why it was or was not taken |
|---|---|---|
| Branching by rule: Honda 1971 (Journal of Theoretical Biology 31), and L-systems ([The Algorithmic Beauty of Plants, chapter 2, which gives both](https://algorithmicbotany.org/papers/abop/abop-ch2.pdf)), [Weber and Penn 1995](https://www.doi.org/10.1145/218380.218427) | A shoot bears shoots at angles and lengths told by numbers; each is a smaller copy of what bears it | **Taken for what is regular**: a spruce's whorls, a birch's twigs, the short shoots that bear leaves. By itself a broad crown comes out as a diagram |
| Growing towards light: [space colonization, Runions, Lane and Prusinkiewicz 2007](https://algorithmicbotany.org/papers/colonization.egwnp2007.html) | A cloud of points is the light there is; every branch end grows towards the points nearest to it, and a point that is reached is gone | **Taken for crowns, roots and pads.** The crown is as wide and as full as the cloud, whoever draws the cloud: a species, a slider, or a person who paints it |
| Buds that compete for light over many years ([Pałubicki and others 2009](https://www.algorithmicbotany.org/papers/selforg.sig2009.html)) | The most lifelike growth there is, year by year | Slow to run and slow to steer: the shape is what comes out, not what was asked for |
| Models made elsewhere, or by hand | As good as whoever made them | Nothing here may be fetched, and two of the same would be the same |

Thickness follows Leonardo's rule and the pipe model (Shinozaki and others, 1964): every tip hangs on its own thread of wood and the threads run
down side by side. [Eloy 2011](https://arxiv.org/pdf/1105.2591) collects what has been measured: powers between 1.8 and 2.3. Here it is 1.95 in old
wood and 1.5 in young shoots, which thin faster.

## What was weighed: leaves

| Way | Why it was or was not taken |
|---|---|
| A leaf a mesh | A cherry in bloom has some 200,000 petals; a tree may have 60,000 triangles |
| Clusters on cards, cut out by their picture | **Taken.** Folded down the middle close up, flat further off |
| Cover kept as pictures shrink ([Castaño 2010](https://www.ludicon.com/castano/blog/articles/computing-alpha-mipmaps/)) | **Taken**, and measured as a card reads a picture, between its texels too: where leaves are islands a texel or two wide, counting texels alone lost a cherry 45 parts in 100 of its cover by the time it was 28 pixels tall. Now it is within 3 |
| Edges by chance ([Wyman and McGuire 2017](https://research.nvidia.com/publication/2017-02_hashed-alpha-testing)) | **Taken** where the picture is smoothed over time, for what stands still in it |
| Cover given to the samples of a pixel ([Golus on alpha to coverage](https://bgolus.medium.com/anti-aliased-alpha-test-the-esoteric-alpha-to-coverage-8b177335ae4f)) | **Taken** for the pictures on the shelf only: the world is drawn with one sample |
| Order by distance and blend | Thousands of cards a tree, sorted every frame. **Taken for bare twigs alone**, in no order: they are thinner than a pixel and all one colour, and their cover laid over the sky is a haze with no grain in it, on a phone too |
| Light through a leaf ([Sousa, GPU Gems 3, chapter 16](https://developer.nvidia.com/gpugems/GPUGems3/gpugems3_ch16.html); [Barré-Brisebois and Bouchard 2011](https://ea.com/frostbite/news/approximating-translucency-for-a-fast-cheap-and-convincing-subsurface-scattering-look); [Habel, Kusternig and Wimmer 2007](https://cg.tuwien.ac.at/research/publications/2007/Habel_2007_RTT)) | **Taken in one term**: which side of the leaf's own plane the sun is on says whether it is seen lit or lit through |
| Wind in layers ([Sousa, as above](https://developer.nvidia.com/gpugems/GPUGems3/gpugems3_ch16.html); [Zioma, chapter 6](https://developer.nvidia.com/gpugems/GPUGems3/gpugems3_ch06.html)) | **Taken**: trunk, bough, twig, leaf, each knowing its own beat |
| Fewer and larger leaves with distance ([Cook, Halstead, Planck and Ryu 2007](https://graphics.pixar.com/library/StochasticSimplification/paper.pdf)) | **Taken**: which are kept is decided once for each leaf, and what is kept grows by what was dropped |

three.js 0.187 brings what this is built of and none of it ready made: instanced geometry, `maskNode` and `maskShadowNode`, a lighting model one can
write oneself, pictures with small sizes of one's own. WebGPU allows eight vertex buffers to a draw, so everything about one tree goes into one.

## What was chosen

1. **A tree is a document and a species is numbers** (`engine/grow/species.js`). The same document gives the same tree byte for byte, in a worker,
   in the page or in Node.
2. **The old tree is grown first**, and each shoot is given the time it was born. A younger tree is the same tree looked at earlier. So a slider from
   1 to 100 grows it without a jump, and a tree costs one growth however often its age is changed.
3. **Wood is one skin** (`skin.js`). Where a limb leaves its bearer a window is cut in the bearer's skin, the foot of the limb is laid on it as a
   ring, and the two are sewn. Every edge has two faces, so light and bark run across a fork. Thinner limbs are light closed tubes, the finest
   shoots ribbons. How many of each is found by what they cost, within the level's budget.
4. **Leaves know the crown.** For every place the sky it can see is looked up through a coarse box count of the leaves about it. That darkens the
   inside, and turns each leaf's normal towards where its light comes from, so the crown is lit as a round mass.
5. **Pictures are painted by code** once in the page (`paint.js`, `pictures.js`, `bark.js`): leaves with veins, petals with notches, bark with relief. Beside
   each sheet lies a small one that says how each leaf turns about its own stalk, so every leaf quivers by itself, not only the card it is on.
6. **A wood is a few trees many times over** (`engine/render/grown.js`): one draw for the wood and one for the leaves of each kind at each level.
   Levels have 60,000, 12,000 and 2,000 triangles; past that a tree is a picture of itself, taken from eight sides. A picture keeps colour, facing
   and sky, and is lit where it stands.
7. **One level gives way to the next cluster by cluster over a stretch of distance.** Each cluster has a number; as the eye draws back those of the finer
   level shrink away in turn while the coarser ones come. It depends on where the eye is and on nothing else, so nothing moves while nobody
   moves. Cards are sized by measured cover, so a crown covers as much of the picture before as after.
8. **What the device may draw is solved, not chased.** How far everything steps back is worked out from where the trees stand, not from the last frame's
   count: a governor that chased it ran past the mark while trees were still changing.
9. **A tree stands there before it has grown.** A picture of it, taken beforehand, is lent to every tree at once and gives way in half a second, straight to the level that is wanted:
   passing through all of them in turn, a tree seen from a height was a flat oval with a few clusters round it for more than a second. What was weighed: the simple
   trees until the grown ones come (another shape would dissolve into another), and a coarse mesh in a file (three times the bytes for a second or two).
10. **The foot follows the ground.** Each tree is told how the land falls away under it, and whatever stands low and near goes with it.
11. **Petals are written once.** A petal's whole way is known when it lets go, so the card works out where it is; that is why there can be thousands.

12. **The size of a leaf's picture goes by the area a pixel covers,** not by the side that is squeezed most, as a graphics card has it: most cards are seen at a slant, and a
   picture one or two sizes too soft turns a spray of blossom into a disc. For the same reason the sprays for the coarser levels have air between them.
13. **Leaves too small to tell apart are lit together.** Where a leaf is a few pixels, its card is lit as a cloud of leaves that face every way, which is also how the far
   picture is lit: near and far agree, and no card is seen to be a card.
14. **Species differ in numbers, not in code.** What tells one from another are uniforms, so all of them share a few shader programs, made once.
15. **Seen from above, a picture is a crown and a trunk.** One upright card is a line on the ground when one looks down on it. The crown's card now turns about the middle of the crown to
   face the eye, and grows as deep as the crown is wide; the trunk's stays upright. What was weighed: a second row of pictures taken from fifty degrees up (twice the bytes, and one more place
   where one picture gives way to another), and a real level wherever a tree is looked down on (from the seaplane a hundred stand in view, more than a phone may draw).
16. **Shade where no shadow reaches.** A phone draws trees' shadows to 45 m. Past that, and under a tree that is still its picture, a soft patch lies in their place, as strong as the real
   one is missing: one draw for all of them. Each is 49 points laid on the ground one by one. A flat sheet, tilted to the slope under its middle, was tried first: with a low sun it spans
   a hollow, and where the land rises beside it, it ended in a hard line.
17. **Crowns are closed on top.** Boughs that grow towards light leave the middle to the trunk, and from above a crown was a ring. A share of the light (`roof` in `crown.js`) is dealt evenly
   under the dome; a willow has short leafy shoots where its strands begin.
18. **Bark keeps its size.** How often its picture goes round a limb falls row by row as the limb thins, and what lies between two rows is stretched to fit: the grain on a twig is
   that of the trunk, drawn out 1.8 to 3.8 times at most (a birch at its coarsest level 5.2), where the tour had found up to 50.

## What it costs

No pass is added. A leaf's pixel looks up one picture, or two where leaves quiver (not on phones), then the sky and the shadow; bark two and the same.
A species' sheet is 5.6 MB (1.4 on a phone), its bark 2.8 (0.7), its quiver 0.35 (none), each kind's far picture 1.4 (0.35). Times are in `docs/TREES.md`.

## What was left out, and why

- **Leaves that are seen to move are not smoothed over time.** three's smoothing keeps 95 parts in 100 of the past at every pixel. A leaf that moves a quarter of a
  pixel a picture was smeared over a third of a second; told of its motion, its past was fetched from between two texels sixty times a second and the crown
  went as soft as wool. So near leaves in a wind stand outside it, with the camera's shake taken back out. Still air and far trees keep it.
- **The noise in three's soft shadows is left as it is.** It is fixed to the screen, so no smoothing can average it away; on leaves, which lie close to their own
  shadow twins, it showed as a pattern of dots. A leaf now asks for its shadow a hand's breadth nearer the sun. Turning that noise every picture would soften
  every shadow in the engine on high and ultra; it is one line in `render/sky.js` and not this part's to change.
- **Trees do not shade each other's far pictures**: a card's own shadow drew streaks across it. A picture carries its own shade.
- **Cards of leaves differ in how much picture a square metre gets**, up to 8.7 times: large clusters, small ones and the ribbons of the finest shoots share one sheet.
- **A picture seen from above keeps the gaps it has from the side**: an opening in the cherry's crown, two in the oak's, where the tree itself is closed. To be filled in `leafage.js`, `far`.
- **No collisions with boughs**, only with the trunk; and nobody bends a bough by walking into it.
- **The general crowd is somebody else's** (ADR-013). What is here does the same in little behind `add`, `move`, `remove` and `update`, so that it can be
  handed over; falling petals likewise behind `fall(source, rate)` (ADR-007).
- **The pictures of bark generated for the project** were looked at and not used: bark painted here has relief that fits it and no seam.

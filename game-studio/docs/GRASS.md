# Grass

A world draws its grass as **tufts** (light little models, as always) or as **blades** (grass). Blades grow in tussocks of several kinds, bend in the one wind of
the world as gusts cross the land, lie down under feet and wheels, glow when the sun is behind them, and can be mown, combed, trodden, sown and let grow. Why it is
made the way it is: `docs/adr/ADR-014-grass.md`. To see it: the template *The high pasture*.

## In the studio

With nothing selected, under **Place**, **Grass**: Tufts or Blades; then what is sown, the season, how dry the summer was, and how tall it stands.
Under **Grass brush**: choose what to do and draw over the land with the mouse or one finger. The right button, or two fingers, turn the view. One stroke is one step
of Undo. Escape, or Done, puts the brush away.

| Setting | Default | What it does |
|---|---|---|
| `look.grass` | `tufts` | `blades` for real grass (on ground of the kind meadow; on sand with the mixtures dune, steppe and bare) |
| `ground.mix` | `meadow` | what is sown where nobody says otherwise |
| `ground.season` | `summer` | spring: short and fresh, daisies; summer: tall, in head and in flower; autumn: pale and thinner; winter: low, beaten down |
| `ground.drought` | 0 | 0 to 1: shorter, paler, sparser |
| `ground.grassTall`, `ground.grass` | 1, 26000 | as before: how tall, and how much (26,000 is as thick as the mixture is meant to be) |

Mixtures: `meadow`, `lawn`, `pasture`, `steppe`, `dune`, `marsh`, `reed`, `rice`, `wheat`, `wood` (a wood's floor), `alpine`, `bare`. Each is a few lines of numbers in
`engine/grass/mixtures.js`: which kinds of grass in what shares, how tall, how thick, how uneven, in rows or not, which flowers.

By itself the grass stands taller and greener in hollows and near water, shorter and drier on ridges; reeds grow at the water's edge; none grows on rock, snow, roads and
floors, under water or inside things; it is lower beside walls and thinner under trees, where a tree tells of its shade (`E.shade(x, z)`, 0 to 1).

## In words: the chat and an agent

One command, with a line or a round patch:

```
{ "op": "set", "id": "world", "path": "groom", "value": { "do": "mow", "along": [[2, 20], [0, 11], [-6, -7]], "wide": 2.4 } }
```

| `do` | also | |
|---|---|---|
| `mow` | `tall` (0.05 m), `stripes` | cut, and laid the way the mower went |
| `grow` | `much` (0 to 1) | taller than it would stand; a cut grows out |
| `comb` | `way` in degrees, `much` | laid over along the line, or the way that is given |
| `tread` | `much` | a path worn into it: low, thin, ragged |
| `sow` | `mix`, `thick` | another mixture |
| `clear` | | as if nobody had been there |

`"at": [x, z]` in place of `"along"` for a patch; `"wide"` is across, in metres. `"value": null` lets everything grow back. What was done is kept as `groom` in the world's document
(a mown path over 100 m takes about 800 letters; there is room for 60,000).

## Weather

The grass reads `E.weather` (`{ kind, amount, white, wet }`, made where rain and snow are drawn: `look.weather`, `look.weatherAmount`): under rain its tips jump, and it grows darker, glossier and heavier as it
gets wet, with drops at the tips near by. `look.snow` whitens first the tips, then lies on it and lays it down, until only what is tall stands out. `E.look.rain`, `E.look.wet` and `E.look.frost` go before all that
where somebody sets them. The world's fog lies over it as over everything. `look.wind` is the wind: 0 is still.

## For whoever writes code

- `E.press.step(x, z, radius, depth, dx, dz)`: something presses the grass here and moves that way. People, bots, cars and loose things do so already (`engine/grass/tread.js`). An animal
  with four feet calls it for each foot that is down.
- `E.withMeadow()` fetches the code; `E.meadow` is what `engine/scene.js` builds. A world with tufts fetches none of it.
- `gustAt(p, time, blow)` in `engine/grass/blade.js` is the gust that crosses the land; trees that ask it sway with the grass.
- `E.levelEye = [x, y, z]`: what is fine and what is coarse is chosen as if the eye were there, while the picture stays. For the tour only.
- Techniques: `grass`, `grooming`, `trodden`, `farGrass`. Off means off.
- `node tools/grass_look.mjs out.png mix=wheat eye=0,1.6,6 at=0,0.4,-6 tier=low` draws a meadow without a browser in a few seconds, with the shader's own sums of light.

**A country without an end** (`world.source`, such as *The long road*) has no edge to lay a map up to. There the meadow's maps go along with the eye (`engine/grass/roam.js`): the heights, surveyed once
at each corner of the ground's finest tiles, so that a blade stands on the triangles that are drawn; and the wide map, a point a metre in squares of sixteen, over 128 to 512 m by how far the last blade
stands off. What comes in ahead is worked out a square at a time, 0.4 to 0.6 ms a frame. Beyond it the tiles carry the meadow's colour at their own corners. Houses, walls and trunks take their place
from the grass when their square comes, and give it back. Half of what lies round whoever drives is road, so the list of blades goes by what grows in
each square metre: on Low 24,000 to 29,000 stand at the van's camera, where 10,000 to 17,000 did for the same work. `E.meadow.roam.stats` says how much was surveyed and laid; `node tests/roam.test.mjs [low|high]` asks
at ten places of the road whether every blade stands on the drawn ground and none in anything. A new land needs `survey` and `sward` (`docs/BIG_WORLDS.md`).

Budgets, blades drawn at most: low 39,000 (three on a root; at most 148,000 triangles and 210,000 corners with those that turn out not to be there); medium 120,000; high 250,000; ultra 400,000; minimal draws none, the ground alone
wears the colour. The distance to which all of them stand goes in and out by itself until the budget is used (`TIERS` in `engine/grass/sow.js`: `from`, `to`; `E.meadow.lister.tier.from` just now).

## The tour

```
ROOT=<a copy of the tree> node tests/browser/tour.mjs <out> <world> [sun,dusk,night,wind,rain,fog,snow] [low|medium|high|ultra]
```

`ONLY=walk,play` takes only those stretches, `PARTS=stretches,roots,lag,shade,outlook,shrink,stretch` only those parts: a short job is done sooner than a long one.

One fixed walk through a world (a template's id, or `sown`, a meadow made for it): at eye height, from the camera a game is played with, in among the leaves of a tree, crouching, along a slope, under a tree towards the sun, from a roof, up to 200 m and down again, turning on
the spot, zooming, somebody walking through. It writes a table (`tour.txt`), everything it measured (`tour.json`), a sheet of pictures for each weather, and what it found wrong, with the place. It looks for flicker,
jumps, roots that float or stand in things, lines across the land, plants that vanish with distance, what is missing just after a fast turn, stretched pictures on leaves and bark, shade that is darker than a plain floor's beside it, and what the page complained of.
`tests/browser/tour_proof.sh` puts four faults in on purpose and shows that each is found.

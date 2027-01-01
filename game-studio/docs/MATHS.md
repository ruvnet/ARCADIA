# Shapes made of maths

A **shape of maths** (`math:shape`) has no mesh. It is a page of text that says how far any place is from the nearest surface: a signed distance field. The picture, the ground one walks on, the shadow and the small preview all come from that page.

Two templates are made this way: **Driftstone** (five islands in the air, with bridges) and **The hall without end** (fifteen lines, repeated for ever).

## The page

```
# a floating island
look turf color #8ba44a #40602a size 0.6 over rock 0.62
egg 8 4.2 7 rough 1.4 3.4 as rock
cone 5.4 9 0.8 at 0 -5 0 turn 180 0 0 rough 1 2 blend 2.2 as rock
cut box 26 8 26 at 0 5.4 0 rough 0.35 6 blend 1
group at 1 1.6 -1
  cylinder 0.3 3 at 0 1.5 0 ring 8 2 as marble
  cylinder 2.6 0.3 at 0 3.1 0 round 0.08 as marble
end
```

A shape a line, in metres, with y upwards. A line is **joined** to what stands before it in its group; one that begins with `cut` is taken away from that; `keep` keeps only what lies in both. `#` begins a comment.

**Shapes:** `ball r`, `box w h d`, `torus R r`, `cylinder r h`, `capsule r h`, `cone r h top`, `egg rx ry rz`, `prism sides r h`, `octa r`, `link long r thick`, `arch w h d thick`, `ground`, `hills high size`.

**After a shape or a group:**

| Words | What they do |
| --- | --- |
| `at x y z`, `turn x y z`, `scale k`, `stretch x y z`, `mirror xz` | where it is, how it lies, how large |
| `round r`, `shell t`, `blend k` | rounded edges; hollow; melted into what is there over k metres |
| `rough depth size`, `twist deg`, `taper t` | noise; turned as it rises; narrower as it rises |
| `every x y z`, `times x y z`, `ring n r`, `vary v` | repeated without end; that many; in a circle; every copy different |
| `as rock` | what it is made of |

**Materials:** rock, grass, earth, sand, snow, marble, wood, brick, tiles, concrete, gold, steel, clay, lamp, water, leaf. A page can have its own: `look NAME color #light #dark rough r metal m glow g size s PATTERN over OTHER 0.6`. With `over`, it lies on whatever of the other faces up.

Repeated shapes must fit well inside their cell. A page holds 64 shapes, 16 looks and groups six deep.

## How it is drawn

| `p.draw` | What happens | Where |
| --- | --- | --- |
| `live` | A ray for every pixel, going along by the distance the maths gives. Soft shadows and the dark in hollows are asked of the same maths. It has a depth, so people, trees and cars stand in it properly | Medium and up |
| `mesh` | Triangles are found once; their colour, their grain and which way they face are still worked out by the maths at every pixel | Low: phones |
| `splats` | A soft disc at every point of the surface, turned as it is turned. They are not sorted | when asked for |
| `auto` | The one that fits the device | |

Pages with an end and more than three shapes also keep their distances in a small cube of numbers. Far from the surface that cube is read, and close to it the maths itself. A page that repeats evenly is drawn on a phone as one tile, laid down again and again.

## What is physical

Physics gets a mesh of the page when the world opens. A page without end can be walked on across `p.walk` metres; beyond that it is only seen. The mesh is coarser than the picture, by up to about a hundredth of the shape's length.

## For Claude and other agents

The chat has a `maths` tool, and MCP has `arcadia_maths`. Without a page they say how one is written, with examples; with a page they say what is wrong in it by line, how large it is, and how high its surface is at places one names. The studio's **Starter prompt** can be handed to any coding model.

## Where this comes from

The idea of shaping scenes with distance functions, and most of the formulas for the simple shapes, are known through Inigo Quilez's articles. The formulas here were written out anew in this project's own terms. What to build was suggested by an article of Jake Steinerman's (30 December 2026); no picture or code of the works it shows is used.

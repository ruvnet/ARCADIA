# The tools that made the character kit

The fourteen files `*.py.txt` are the Kawabe page's own (`tools/kit/` there), taken byte for byte on 29 December 2026. They are here so that whoever wants to know how the lifelike body, its paint, its
sliders and its clothes came about, or to make them anew, can read it. Arcadia does not run them, and no build or test of Arcadia needs them.

They cannot be run as they stand: they look for their own folders (`/home/claude/kit`, `/home/claude/game`), and they start from Meta's Momentum Human Rig, which is not in this repository
(github.com/facebookresearch/MHR). In the order they are used:

| File | What it does |
|---|---|
| `mhr.py.txt` | reads Meta's body and works out its rest shape. **Apache License 2.0**, see `kit-LICENSE.txt` and `kit-NOTICE.txt` |
| `shape.py.txt` | turns it into the pose, the measure and the 26 joints the kit has |
| `eyes.py.txt`, `eyepaint.py.txt` | opens the lids, puts a ball behind each, paints an eye |
| `sheet.py.txt`, `raster.py.txt` | draws the grey picture of the head that a painter paints over; the small renderer that does it |
| `bake.py.txt`, `skin.py.txt` | carries that paint back onto the body; paints the rest of the skin and the under-clothes |
| `shapes.py.txt` | what the sliders move |
| `wear.py.txt` | hair, jacket, sash, trousers, cut to the body |
| `build1.py.txt`, `build.py.txt`, `pack.py.txt` | writes the kit's files (`assets/lifelike/cast/`) |
| `look2.py.txt` | pictures of it, to look at |

Licence: MIT, (c) 2026 rUv (`LICENSE-kit.txt`), but for `mhr.py.txt` and what comes of Meta's body, which stay under Apache 2.0.

# ADR-014: Grass, and the tour that judges everything that grows

Status: built. Code: `engine/grass/`, `studio/groom.js`, `tools/grass_look.mjs`, `tests/browser/tour.mjs`. How to use it: `docs/GRASS.md`.

## Context

Arcadia drew grass as up to 26,000 stiff tufts within 46 m, in one call, and as real blades only in baked places such as the alley. Asked for was a
meadow: blades in clumps, mown and combed and trodden, moved by the wind and by whoever walks through, lit from behind; no flicker, no jumps, nothing that
floats or vanishes; and smooth on a phone.

What had to hold: no build step; WebGPU on a computer and WebGL 2, which has no compute, on a phone; worlds that exist stay exactly as they were; what a
person does to the grass is part of the world's document, so it must be small, be undone step by step, and be something the chat and an agent can say in words.

## What others did

**Each blade a shape of its own.** Klemens Jahrmann and Michael Wimmer
([I3D 2017](https://www.cg.tuwien.ac.at/research/publications/2017/JAHRMANN-2017-RRTG/), abstract read) draw every blade as geometry of its own, leave out on
the card those that cannot be seen, and bend each one as a whole under gravity, wind and whatever touches it. Eric Wohllaib showed how the fields of
Ghost of Tsushima are made ([GDC 2021](https://gdcvault.com/play/1027214/); the page gives only the title, what follows is from memory): tiles of blades worked
out by compute each frame, each blade a curve, blades grouped in cells round scattered points that hand down height, lean and colour, fewer and broader ones with
distance. AMD's sample with mesh shaders ([Faber, Kuth, Meyer and Oberberger](https://gpuopen.com/learn/mesh_shaders/mesh_shaders-procedural_grass_rendering/))
thins the blades of a patch by degrees, the last one narrowing away and the rest growing broader, bends normals towards the ground's and darkens the roots.

**Cards.** Most engines draw far grass, and many near, as sheets with blades painted on them and cut out. They fill many points of the picture several times over, and
when the painted sheet is made small its cut-out shrinks: the meadow melts with distance unless that is made good.

**Chance that can be asked again.** Brent Burley ([JCGT 2020](https://jcgt.org/published/0009/04/01/paper.pdf), found but not read through) gives a hash
that scrambles a well-spread sequence so that any first part of it is well spread too.

**three.js 0.187** has storage buffers, compute and indirect draws in TSL for WebGPU, and for WebGL 2 instanced draws and reading textures in the vertex shader. It has no grass.

## What was chosen, and why

**No blade is kept anywhere.** A blade is worked out from its place in the list of its square (16 m) by whole-number hashing: where it stands, its tussock and
from that its kind, height, lean and colour. The list's order is a scrambled base-four sequence, so any first part of it is even over the square: a square is thinned
by drawing less of its list, and a blade is the same blade from wherever one comes. Nothing is generated or streamed per blade; what is streamed is a small map
round the eye (a quarter of a metre a point) that says how tall, thick, shaded and combed the grass is. The first of it is filled in the first frame of a world, among those
in which shaders are made; from then on it is filled a few rows at a time within 0.6 to 1 ms a frame. The map of the whole land is laid when it is first drawn, when
whatever stands on the land has been set down, and later only where something changed.

**The same sums twice.** `sow.js` in JavaScript and `blade.js` in TSL do the same arithmetic. On WebGPU compute picks the blades once a frame into three indirect
draws. It keeps what stands in a cone round the view, which is more than is in the picture, and has room for all of that (`keeps` in `sow.js`): what found no room would be missing, now here, now there. On WebGL 2 every corner works its own blade out again in the vertex shader (18 texture reads a corner against 6; a root that turns out not to be there stops after 14), which
is why a phone's budget is 39,000. The JavaScript twin is what lets a test, the tour and a preview without a browser (`tools/grass_look.mjs`) know every blade.

**On a phone three blades to a root.** It is corners that cost there, and at the camera a game is played with (8.6 m behind, 26 degrees down) the first version had 7,000 to 8,600 blades in view: a
green floor with strokes on it. Now each root on Low bears three blades that come out of one point. Close by each is a strip; from about 5 to 9 m on it is one triangle, root, shoulder and tip, with
its breadth at the shoulder, where it is seen (a triangle standing on its broad end hides it among the others): seven corners and three triangles for three blades. Such a blade is straight, from its root to
where its tip hangs: were its shoulder left on the arc, the triangle would fill the bow like a sail. A flower's stem goes with the grass round it in colour and light, or it is a matchstick with a dot on it. The distance to which all of them stand
goes in and out by itself, by at most 2.5% a frame, until as many blades are in view as may be, or their corners are used up.

**Asked after is not drawn.** On WebGL 2 a blade that turns out to be out of view, or not to grow there, has cost its corners all the same. In the high pasture seven roots of ten were such: the list went by
the thickest, the tallest and the steepest there is anywhere in a square of 16 m. Now each quarter, and each quarter of that, down to a metre, goes by its own (`F.tiles.finer` in `field.js`), and how many
blades will be there and in view is reckoned square by square, so that the budget is one of what is seen. (It has a price when a world begins: laying out a land of 240 m takes 34 ms and not 26, one of 512 m
76 ms and not 29, counted in Node on one core; a stroke of the brush half a millisecond more.)

**The rest is painted.** A meadow has thousands of blades to a square metre and nobody can draw them. `turf.js` paints some of it once, blade by blade from the lowest to the highest, into a small
picture that repeats (256 points on a phone, 512 else). The ground wears it under the blades and beyond them, laid a second time larger and turned. How boldly was measured and not guessed: the same view
of the high pasture was drawn with all the blades of High and with those of Low, and the light and dark in it compared at every size from one point to sixteen (Low had a third of High's at ten metres:
strokes on a lawn). What is slow in the painting is taken out of it, or from above one saw the same patches again and again, like a woven cloth. It took the place of six to seven values of noise a point.

**Where the grass ends.** Round whatever stands on the land there is a hand's breadth of trodden earth, darker and browner than the grass, with an edge as ragged as tufts make it. (The land's own colour is
lighter than a meadow seen from above, since one looks down among the blades; it stood round every house and post as a pale rim.)

**A blade has the sky on both its faces.** What falls on the one shines through to the other. The first version forgot that: in the shadow of a house the meadow was nearly black. The tour now lays a
plain floor of the meadow's own colour in the same shadow and compares.

**An arc and not a Bezier curve.** The brief said Bezier. A strip along an arc of a circle keeps its length however far it is bent, so nothing stretches in a gust or
under a foot, and bending is adding an angle; a Bezier's length has to be corrected after every push. Two angles, at the root and along the blade, give the same shapes.

**Levels nobody sees.** Near blades have 7 joints (a phone 4), further ones 3 (a phone 2), far ones are a single triangle. Before a blade goes over its joints slide to
where the simpler shape has them. Blades come in one by one, small, by their place in the list, and those that are left grow broader. A blade narrower
than a point of the picture is drawn a point wide (on Low two, where nothing smooths an edge but FXAA) and gives way to the meadow's mean colour by as much as it is too thin.

**The ground is part of the meadow.** The land's own material wears a map of the meadow's mean colour, patch by patch of what grows there, lit as a stand of blades is. How far it does so at a place goes by
how much more ground is seen there than in the full meadow, which depends on how steeply one looks; the shade at the foot of a blade goes at the same
rate. (The first pictures from a card had dark sprigs standing on light ground from 25 m on. That is what this cured.) Past the land's edge what is green goes on in the same colour.

**A land that goes along.** The map of the whole land is laid once, and four kilometres of road do not fit into one. Three ways were open: a map to each square of 64 m (the shader would have to choose
among nine for every corner of every blade), a coarser map of everything (a point for eight metres of the road: no edge of it left), or a window that goes with the eye and wraps round on itself, as the
near maps do. The last changes three lines of the shader, and nothing for a land with an edge. The heights in the window are those of the ground's tiles, cut the way they are cut, and slid where they
slide, by the same middle. What the country's rules say of a place (how far from the road, how thick the woods) is surveyed at the same corners and read from between them: the survey takes 2 to 2.8 microseconds
a corner in Node, and a point of the maps then 0.6 to 1.0, all told. The ground beyond the window has the meadow's colour at its corners, worked out by the same sums, so the window has no rim to be seen.

**What was done to it is a map of its own,** half a metre a square: height, thickness, direction, mixture. It is kept as text by a small range coder with weights that learn
(G. N. N. Martin's coder in Igor Pavlov's form). A path mown over 100 m costs about 800 letters; a world may spend 60,000. One stroke is one command with a line or a round patch,
the same from the brush, the chat and an agent.

**Feet by the processor.** A map of 256 x 256 points over 48 m that goes with the eye (a phone 128 over 32 m), worked on only where something still lies. We did not move it to
compute: with nobody about it costs nothing, and it would have needed a second path for WebGL 2.

**A tour instead of opinions.** One fixed walk that measures flicker, jumps, roots, lines, vanishing, stretching, what lags behind a fast turn, and how dark the shade is (`tests/browser/tour.mjs`). Jumps are looked for with the picture
standing still while only the point that levels go by walks on (`E.levelEye`): nothing moves, so whatever changes is a level changing. It is proven with four faults put in on purpose.

## What it costs

No pass is added. Counted at the worst of eight cameras over meadow, pasture and lawn (`tests/grass.test.mjs`); asked after is what the vertex shader (WebGL 2) or compute (WebGPU) goes through:

| | blades drawn | triangles drawn | asked after | draws |
|---|---|---|---|---|
| low (WebGL 2) | 38,000 | 59,000 | 22,000 roots of three blades, 133,000 triangles | 4 |
| medium | 109,000 | 452,000 | 166,000, 680,000 triangles | 7 |
| high | 226,000 | 1,009,000 | 343,000, 1,556,000 triangles | 8 |
| ultra | 365,000 | 1,721,000 | 535,000, 2,670,000 triangles | 8 |

On Low at the play camera, on a phone's picture, that is 131,000 to 139,000 corners and 2.2 to 2.4 million texture reads a frame for 34,000 to 36,000 blades in view (32,000 in the high pasture, whose camera
is lower and sees more land). The first version had 93,000 to 112,000 corners and 2.2 to 2.7 million reads for a quarter of the blades. The most it comes to in any of the views counted is 2.7 million, against
6.8 million at 1920 x 1080 before.

The ground's shader reads six pictures of the meadow's a point (the painted one twice, and where somebody has trodden) and no longer works out any noise of its own. minimal draws no blade: the ground
alone, in the meadow's colours and its painted grass.

## What was left out

Blades in the shadow map beyond the nearest (high and ultra) or at all (the rest: the ground is darkened instead). Collision of a blade with anything but the press map. Fire, cutting in play,
and grass that grows on roofs. The alley keeps its own blades (`render/blades.js`): they are baked with its light, and gained nothing. Painted cards for the far meadow: the ground does it for nothing.

# ADR-027: Water that mirrors what stands in it, wets it, and breaks on it

Date: 29 December 2026. State: built (alpha 19.2).

## What was asked

"Review waves from this game", with a link to "Last Light", a kayak game made with another tool and shown on its maker's page. The review
(written in the conversation, and noted in docs/MISSION.md) found Arcadia's waves level with that game's or ahead of them, and its water
behind in three things: nothing but the sky and the land was mirrored in it; a rock looked the same above the waterline as high up; and a
swell that reached a rock did nothing there. These are the first two of the four things the review proposed to take over, and half of what
the second names (the third and fourth are under "Not done").

Only ideas were taken. The game shows no licence and publishes no source: none of its code, pictures or names is here, and the way each
thing is done below is Arcadia's own.

## What was decided

1. **A second picture, drawn from below.** Where there is a graphics card (High and Ultra, on WebGPU), everything that stands above the
   water is drawn once more each frame as an eye sees it that lies as far under the surface as the camera is above it (`render/mirror.js`,
   `render/mirrored.js`). The water looks its mirrored rays up in that picture: the land, a boat, a rock, a tree, whoever stands on the pier.
   Below High nothing changes: water mirrors the sky from the sky's own picture and the land by following a ray over the land's heights.
2. **The picture replaces the ray over the land, it is not added to it.** Following a ray over the heights cost the water 19 of its 41
   look-ups at each pixel. With the picture it has 22. So the second pass is paid for in part by a cheaper water shader.
3. **It begins at the water.** The first of the eye's six planes is laid on the surface (Lengyel's oblique near plane), so what lies
   under the water is never in the picture, and no thing has to be cut by a plane of its own (which would have meant a second version of
   every shader). The plane lies a little under the water's rest, the more the higher the sea, so that no gap opens between a rock and its
   image where a wave lowers the water.
4. **Where a ray goes in the picture depends on how far off the thing is.** A hull at the water's edge is mirrored where the wave is; a
   hill behind it somewhere else altogether once the wave leans. The picture has depth, and is asked twice how far it is to what stands
   there before it is asked what it looks like. Rough water blurs it: the picture has smaller copies of itself, and the rougher the water
   and the further the thing, the smaller the copy that is read.
5. **Small, and without what a mirror does not need.** Half the screen's width at most (1024 pixels at most), a little wider than the
   camera sees so that waves can look past the edges, no grass, nothing that is seen through, no sky (the sky is still mirrored from its
   own picture, blurred by the water's roughness as before), and no shadows drawn again: it is lit by the maps the frame has.
6. **It is handed its own list.** `render/see.js` gives the eye below what stands within its six planes, whether the camera sees it or
   not: a rock stack whose top is above the screen is still in the water. Things in pieces by their pieces, things drawn in lists in lists
   of their own.
7. **Wet as high as the water reaches.** What is built in code (rock, wood, posts, hulls: the `kit` and `leaf` materials) is darker and shines below a
   line above the water's rest: a hand's breadth by a pond, about the height its waves go in a sea. Rough surfaces darken more than smooth
   ones. The line is uneven. On every device that draws surfaces at all. The land already did this for its shore.
8. **White water where a swell strikes.** Each fixed thing that stands in water deep enough to carry a swell, looks out of it and is at
   least 1.2 m across is watched where the waves first meet it: a ray along the water, coming with the waves, is sent at the middle of its
   weather side and a third of the way to either end, and the first that meets the thing's own body says where (`land/strikes.js`). So a
   gate between two posts is no rock, nor is a rock behind another. When the water there comes up fast through a mark an eighth of the
   sea's height above rest, a burst is thrown: a sheet of white, drops, and spray the wind takes on (the particle recipe `strike`).
   Never twice within 1.25 s at one rock, five a second at most everywhere, nothing in a calm, nothing further than 90 m from the camera.
9. **Each has a switch** (the list of techniques: Water): "Things mirrored in water", "Wet where the water reaches", "White water on rock".

## What it costs

Counted on "The strait" at the pier and behind the boats, and on "Quayside circuit" as a race begins, with no graphics card (so: what is
drawn, not how long it takes).

| | Without | With the mirror |
|---|---|---|
| Water: look-ups in pictures at each pixel | 41 | 22 |
| The strait: things handed over in a frame | 65 to 77 | 13 to 14 more, into a picture of 480 by 300 for a window of 960 by 600 |
| Quayside circuit, a busy quay: handed over in a frame | 264, of 1.8 million triangles | 348, of 2.2 million: a third more hand-overs, a fifth more triangles (`tests/far.test.mjs` holds it under half as many again) |
| Pictures in graphics memory | | one more, with its smaller copies and its depth: about 8 MB at 1920 by 1080 |
| Shaders | | each thing that gets into the mirrored picture is built once more for it: ahead of the first frame, with the frame's own |

The wet band adds one noise and a branch to the shader of what is built in code, taken only where there is water. Watching rocks costs
one wave height a frame for each rock near the camera.

## What is not known

- How long the second picture takes on a real graphics card. It has only been drawn by a processor standing in for one. If it is too
  dear, the switch turns it off, and the quality governor leaves High when frames run long, which turns it off as well.
- How much longer a world with a sea takes to open on High, now that a second set of shaders is built for it.
- How it looks in motion. I have seen single frames.

## Not done

- A second swell across the first, and a place built to show all of it: the review's third and fourth points.
- Things with pictures for surfaces (crates, barrels, buoys) do not get the wet band; they float, and a band at the height of the
  sea's rest would be wrong for what rides up and down with it. The same is why a boat's hull is wet to the line of the sea and not to its own waterline.
- The breaking waves of the surf places do not mirror things in their faces.
- The far ranges of a sky (`look.ranges`) are not in the mirrored picture.

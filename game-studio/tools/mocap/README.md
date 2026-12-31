# Moves from a phone

A clip of somebody moving, filmed with one phone, becomes a move that any character in Arcadia can do. Only the movement is kept: where
the joints went. No picture, face or room is written into anything the tool makes.

    tools/mocap/capture.sh <session folder> <pose_landmarker_heavy.task> --add

| Step | What it does |
|---|---|
| `track.py` | Finds 33 points of the body in every frame, twice over (each frame alone, and followed through the clip); where the two disagree, a point is trusted less. |
| `lens.py` | Works out the lens and how the phone was held from the room's own straight edges. |
| `fit.py` | Fits one body to all the clips at once: bones that keep their length, seen where the points were through that lens, feet that stand still on a floor, no jerks. A phone held near makes what comes closer look larger, and that gives the depth away. |
| `retarget.py` | Turns the bones of Arcadia's skeleton the way the filmed ones went, then bends the legs so that the feet come down where they did. |
| `pack.py` | Thirty frames a second, seventeen bones, sixteen bits a number: about 200 bytes a frame, in `engine/figure/moves-data.js`. |

Then `engine/figure/moves.js` says which frames are which move, when a blow lands, with what, and how hard.

## To film

- The whole body in the picture for the whole move, feet and hands included. The phone still, upright, three metres off.
- As much light as there is. A fast foot in a dim room is a smear, and a smear has no ankle in it: 27 frames of the first session had
  to be read by eye (`hand` in `session.json`).
- One move, a pause, the next move. Being hit and falling too, if somebody can do it safely: those are the moves that are keyed by hand now.

## What it does not do

Fingers, faces, two people at once, or a camera that moves. Depth is its weakest guess: a kick straight at the camera is less sure than
one across it.

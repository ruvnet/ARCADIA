# ADR-045: Ground that gives way, cloth laid over things, and an imperfect camera

**Status:** accepted, alpha 27 (January 2027)

## What was asked

A post that shows what makes a page look like a photograph: ground that keeps footprints, cloth that lies over shapes, very many objects at once, and a camera with the faults of a real one. There was no other word. Read as: Arcadia should be able to do these things. Only the ideas are used; code, pictures and scenes are our own.

## Decisions

1. **The marks are a map of heights that goes with whoever is looked at.** It wraps round, so nothing slides when one walks on and nothing is copied. A map of the whole world would be thousands of times as large.
2. **Pure numbers first.** Pressing, rims, sliding and filling run without a picture and are tested without one. The picture only uploads the rows that changed.
3. **For the eye, not for the feet.** Physics keeps the firm ground. A changing ground under a character controller costs much and wins little; the soft layer lies on top of it, so whoever walks is in it up to the ankle.
4. **A fine sheet near, a wide one beyond.** The fine one carries the marks; the wide one keeps snow from ending at a visible edge.
5. **Cloth is settled once.** It is dropped over the outer shapes of what is under it until it rests, then it is a mesh like any other. It is laid again when they change, after the hand has let go, since laying it takes up to half a second.
6. **Its own way of being covered.** A surface is laid along the cloth's own threads, so a weave follows the folds.
7. **Lens faults in the last step of the picture.** They share the passes that were there. At 0 none of it runs.
8. **Held in the hand is off for whoever asks for less movement.**

## What was already there

Very many objects: things of the same kind are drawn together, each with nearer and farther versions, and only what is in view is drawn (ADRs on foliage, view and instancing). Nothing new was needed.

## What it does not do

No tracks that last over a saved game, no slower walking in deep snow, no cloth that can be pulled off while one plays.

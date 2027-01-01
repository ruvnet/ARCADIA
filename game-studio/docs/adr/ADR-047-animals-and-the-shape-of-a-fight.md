# ADR-047: Animals of field and wood, and the shape of a fight

**Status:** accepted, alpha 29 (31 December 2026)

## What was asked

"Improve all demos with capabilties from the kawabe repo."

## Decisions: animals

1. **Kawabe's own bodies, moved by Kawabe's own code.** Seventeen skinned animals were packed again (2.2 MB for all), and `critter.js` came over with its paces. What they think was written again as plain numbers, so that it can be tested without a picture.
2. **One thing is one company.** A herd has one place, one fright and one draw call.
3. **Nobody can hurt them.** They take no part in winning or losing. A world with animals plays as it did without.
4. **Placed by where the player begins**, ahead and a little to the side, so that they are seen in the first minute.

## Decisions: fights

After ADR 0063 of Kawabe.

1. **A setting of the world, `game.balance`, off unless asked for.** It works for all three ways of fighting here: a staff, a stick whose blows are seen coming, fists and feet.
2. **Balance, then one stroke.** Blows, and above all blows turned aside, use up a foe's balance. Without it they are helpless for three seconds and the next blow finishes them. One with eight or more of health loses a third instead.
3. **One at a time.** The others stand round. Two at once only when there are four or more.
4. **Nothing is written over the fight.** On a phone the line that explained it stood before the two who fought. The button and the foe's bar say it.
5. **A glint before every blow**, gold if it can be turned, red if it can only be got out of the way of.
6. **Time runs slow for an instant** at the best moments, and never for whoever has asked their device for less movement.

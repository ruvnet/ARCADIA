# ADR-031: The Kawabe page's own movements and armour on lifelike people

Date: 29 December 2026. State: built (alpha 19.6). Follows ADR-030.

## What was missing

The character kit of the Kawabe page was brought in first (ADR-030). Its people still walked and struck on Arcadia's clips, which know
nothing of the kit's collar bones, upper chest, toes and fingers. Three parts of what the page has were left behind: its movements
(33 of them) with the puppet that plays them, its Moves tab, and its armour. The tools that made the kit were left behind as well.

## What was decided

**The puppet runs as its page has it.** `kawabe/puppet.js` and `assets/lifelike/cast/moves.js` are the page's files, byte for
byte. Arcadia's clip player was once written to the same form of request (what somebody does, how far through it they are, how fast they
go, what they carry), so the request goes with the pose (`anim.js`: `out.ask`) and a lifelike body hands it to its puppet
(`body.js kawabe()`).

**Every joint has a bone.** The puppet answers with a turn and a place for each of 26 joints. At first some of them shared a bone;
now each has its own, and `kawabe/bones.js` lays the answer on them. What hangs on bones (a staff, a lantern, the picture for motion blur,
going limp) goes on working. A check walks the bones from the root out, for all 57 actions: each lies within 0.02 mm of its joint.

**What the page has no movement for stays Arcadia's**: the filmed fights, riding, driving, the board, going limp. When a body goes
back to a clip its bones are put where they rest first. A jump is the page's leap, by how far through it somebody is.

**Armour is cut to the body.** `kawabe/suits.js` builds plates to an older figure's measure; the kit says where a point of that measure
lies on this body (`kit.fit`). It is one more surface with its own sheet of paint, in the free quarter of the body's picture. In the
page armour is found in the game. Here somebody designs a character, so it is a choice: five pieces, seven makes, six colours of lacing, kept in the
look. The names of the makes are Arcadia's.

**The tools lie in the repository to be read** (`tools/kawabe-kit/`). They are not run: they start from Meta's files, which are not here.

## What to know

- `LICENSE-kit.txt` does not name the puppet, the movements or the armour. They are rUv's own page's files. The movements came from
  Higgsfield's motion library; its terms decide whether they may be passed on by themselves.
- A game with somebody lifelike grows by the movements: 231 kB.
- `?off=kawabe` turns the puppet off, and everybody moves on Arcadia's clips.

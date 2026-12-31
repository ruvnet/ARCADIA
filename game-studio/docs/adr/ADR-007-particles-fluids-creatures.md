# ADR-007: Particles, flowing things, and what swims and flies

Status: built. Code: `engine/parts/`, `engine/creatures/`, `engine/life.js`, and in `engine/render/`: `particles.js`, `particles-gpu.js`, `herd.js`, `pond.js`, `underwater.js`, `flow.js`, `fluid2d-gpu.js`, `tank.js`, `trough.js`. How to use it: `docs/PARTICLES.md`.

## The question

A world made in Arcadia had nothing in its air and nothing in its water: no smoke, no rain, no spray under a fall, no petals, no fish. All of these are asked for by name, on a strong computer and on a phone, from one document that says nothing of either. So the question was less "how does one draw smoke" than "what is the least machinery that gives all of it, looks right, and falls away quietly where there is no room for it".

## What was looked at

- **Small things in moving air.** The usual way to make smoke curl is curl noise ([Bridson and others, 2007](https://www.dneg.com/wp-content/uploads/2022/11/2007.pdf)). Its older cousin, a sum of a few random waves each of which runs across its own motion ([Fung and others, 1992](https://www.cambridge.org/core/journals/journal-of-fluid-mechanics/article/kinematic-simulation-of-homogeneous-turbulence-by-unsteady-random-fourier-modes/6FA0FD39B7FEDBD39F5BE74983FCD74A)), needs no table and no derivative, and is exactly free of sources and sinks.
- **Soft edges**: [Lorach's soft particles, 2007](https://developer.download.nvidia.com/whitepapers/2007/SDK10/SoftParticles_hi.pdf), which compare a speck's depth with that of what stands behind it. **Order**: [weighted blended transparency](https://www.jcgt.org/published/0002/02/09/paper.pdf), which needs none.
- **Flowing sheets**: Stam's [Stable Fluids, 1999](https://pages.cs.wisc.edu/~chaol/data/cs777/stam-stable_fluids.pdf) and its [version for games, 2003](https://wdv.com/Aerospace/Fluids/StamFluidsforGames.pdf).
- **Water in space**: [Position Based Fluids](https://history.siggraph.org/?p=108378) (Macklin and Müller, 2013) against [MLS-MPM](https://www.math.ucla.edu/~cffjiang/research/mlsmpm/hu2018mlsmpm.pdf) (Hu and others, 2018); how others fared [in WebGPU](https://tympanus.net/codrops/2025/02/26/webgpu-fluid-simulations-high-performance-real-time-rendering/), where a method that looks for neighbours managed about thirty thousand drops on a plain laptop and MLS-MPM about a hundred thousand. For its look: [van der Laan, Green and Sainz, 2009](https://www.win.tue.nl/~wstahw/edu/2IV05/andrei/particle_rendering/provided/p91-van_der_laan.pdf), and the [narrow-range filter](https://www.cemyuksel.com/research/papers/narrowrangefilter.pdf) of Truong and Yuksel, 2018.
- **How a carp swims**: [Videler and Hess, 1984](https://cob.silverchair.com/jeb/article/109/1/209/4156/Fast-Continuous-Swimming-of-Two-Pelagic-Predators) filmed the wave that runs down a fish's back (least a quarter of the way from the nose, about one wave to a body, a tenth of a length to either side at the tail); [a study of koi in 2007](https://cob.silverchair.com/jeb/article/210/24/4379/17264/Routine-turning-maneuvers-of-koi-carp-Cyprinus) how they turn: head first, the bend following, within a third of a length. **How a shoal holds together**: [Reynolds, 1987](https://www.cs.toronto.edu/~dt/siggraph97-course/cwr87).

## What was chosen, and why

**One simulation, said twice.** A recipe is a document of up to six layers. The same layer runs on the processor (`parts/sim.js`) and on the graphics card (`particles-gpu.js`), with the same dice (one whole-number hash of the speck's number) and the same six waves for swirling air, so a speck of a given number does the same thing in both. That is what makes them comparable, and comparing them paid at once: it showed that on the *processor* half of all swirling specks were being flung away in their first step, because a marker value could not be held exactly in a short float. Drag is integrated exactly, not stepped, so a phone at thirty steps a second and a computer at sixty draw the same arc.

**Who moves what.** Things that are many are small, and solid or only light: the order they are drawn in does not matter, and the card can have them (snow, rain, petals, a hundred thousand and more). Things that hide are large and few: the processor moves and sorts them. So nothing needed order-independent blending, and no wrong order is ever seen.

**Drawn where the smoothing cannot eat them.** On High and Ultra the picture is steadied over time, and a speck that is in a pixel for one frame counts for a twentieth of it. Specks are therefore a picture of their own, laid over the steadied one before the lens blur, with the lit scene's depth to say what hides them and how close it is. On lower tiers they stand in the scene itself. A phone does not read depth at all: a card there is simply never drawn larger than the room it has, which the physics is asked for a few times a frame.

**Clouds lit as clouds.** The puffs are small clouds worked out in depth when a world first has particles: how much light reaches each part from six sides, in two small sheets. A card mixes the six by where the sun stands. Nothing is downloaded, and smoke goes silver against the light by itself.

**The flat fluid keeps its motion on the edges** of the squares and carries its load across them. Stam's own way of carrying loses mass; this loses none (one part in ten million after ten seconds), and the pressure sweep is a chessboard, so the card can do all the white squares at once and get what the processor gets.

**MLS-MPM for water in space**, not position based fluids: there is no search for neighbours, the cost is steady however it is stirred, and it bore out here: twenty-five thousand drops in a basin on High, thirty-four thousand on Ultra. It needs compute, so it is for WebGPU on High and Ultra. Everywhere else the same basin has a sheet of water that rises as it fills, slops, and runs over: a person on a phone sees a full basin, not an empty one.

**A pond is a real hole**: cut out of the ground's picture and, where the land is level, out of its physics too, so a stone thrown in goes down and a wanderer can wade. Light under water is worked out from the waves above it: how much a small patch of surface shrinks on its way to the bed says how bright the bed is there. That gives the web of light one knows from any pool, costs no picture of its own, and over a wide floor neither adds nor takes any light.

**Animals are one mesh to a kind**, bent by bones kept in a small picture, a row to an animal, with last frame's bones beside this one's so that a beating tail is not smeared. The koi's coats are painted by code: thirteen kinds, no two alike. What they do is plain arithmetic with a seed, so ten minutes of a pond can be watched in a test.

## What it costs

Measured by the card's own clock on a rented NVIDIA L40S, a window of 1920 x 1080 (the frame-rate keeper drew between 1.2 and 2 million pixels of it), one thing at a time on an empty meadow. "Page" is what the browser's own thread spends more in a frame. A laptop's card is slower by its own factor; the order of the figures stays.

| | High: card | High: page | Medium: card |
|---|---|---|---|
| Snow at half, 52,000 specks (26,000 on Medium) | 0.02 to move, 0.04 to draw | 0.1 ms | 0.01 and 0.02 ms |
| All the snow there is, 104,000 (52,000) | 0.03 and 0.07 ms | under 0.1 | 0.02 and 0.04 |
| Rain at half, 18,300 (9,200) | 0.01 and 0.02 | under 0.1 | 0.01 and 0.01 |
| A chimney and a camp fire, 208 specks | 0.01 | 0.3 | 0.01 |
| The foot of a waterfall, 417 specks, large and soft | 0.08 | 0.2 | 0.03 |
| A pond with twelve lilies and twenty koi | within the spread of two measurements, 0.1 | 0.6 | the same, 0.6 |
| Ground mist, 9 x 7 m | 0.09 | 1.5 with the sheet on the processor | 0.05 |
| Tall grass, 485,000 triangles in all passes | 0.35 | 3.0 with the sheet on the processor | 0.20 |
| A basin of 24,600 drops | 0.37 to move, 0.12 for the surface | 0.6 | a sheet of water: 0.02 |

Ultra's basin holds 34,000 drops and takes 0.57 ms to move. After these figures were taken the mist, the ink and the grass were given the sheet that runs on the card, on Medium and above, to take their 1.5 and 3 ms off the page; on the page a step of the sheet now takes 0.01 ms for mist and grass and 0.2 for ink. That has been looked at and compared number by number; what it costs the card has not been measured (the rented card's time was used up).

**On a phone** (WebGL 2, Low) there is no pass more than before and nothing is computed on the card; while a pond is in view the picture so far is copied once a frame, for the water to look through. 4,000 flakes take the processor 0.3 ms a step, 4,000 drops of rain 0.5, twenty koi about 0.3, a sheet of mist 0.3 to 0.9 (on one core of the machine this was built on; a phone's takes two to four times as long). A pixel of a speck reads two painted sheets once each; a pixel of the pond's surface reads that copy once and the rings once, besides what any lit surface reads. Pictures kept: the painted sheets 2 x 512 x 256, 256 x 128 for each koi's coat, 256 x 256 of gravel, 32 KB of rings: under 5 MB for a garden with fourteen koi.

**On High and Ultra** there is one pass more for the specks, and seven for a basin of drops, two of them small. Pictures kept: the painted sheets 2 x 1024 x 512, 512 x 256 for each koi's coat.

## What was left out, and why

- **Shadows thrown by smoke and rain.** Specks are in shadow (the sun is asked for, a few at a time), but throw none. A shadow for each would need its own depth picture.
- **Drops that wet and darken what they fall on**, and puddles: that belongs to the materials, and another part is working on those.
- **Fish in the current, and water of drops that carries things.** A body pushes the water in a basin; the water does not push back. A pond holds up what floats.
- **Fluid in space on a phone.** WebGL 2 has no compute; doing it on the processor would be a few hundred drops, which looks like peas.
- **Wings beating too fast to see** are drawn at whatever angle they have at that moment, not blurred.

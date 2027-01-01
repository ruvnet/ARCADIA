// What the cheat sheet shows, a page each: the smallest that makes its point; and whole pages to start from. The six at its head are the ones every introduction to distance functions begins with.
export const SHEET = [
  { id: 'ball', name: 'A ball', say: 'How far to its middle, less its radius.', page: 'ball 1 as clay', maths: 'length(p) - r' },
  { id: 'join', name: 'Joined', say: 'The nearer of the two. The seam stays hard.', page: 'box 1.6 1.6 1.6 at -0.3 0 0 as clay\nball 0.95 at 0.7 0.5 0.4 as clay', maths: 'min(a, b)' },
  { id: 'cut', name: 'Cut away', say: 'The second is taken out of the first.', page: 'box 1.8 1.8 1.8 as clay\ncut ball 1.2 at 0.6 0.6 0.6', maths: 'max(a, -b)' },
  { id: 'melt', name: 'Melted', say: 'Joined with a soft seam: blend says over how many metres.', page: 'box 1.6 1.6 1.6 at -0.3 0 0 as clay\nball 0.95 at 0.7 0.5 0.4 blend 0.6 as clay', maths: 'smooth min(a, b, k)' },
  { id: 'again', name: 'Again and again', say: 'Space is folded, so one shape is everywhere. It costs no more than one.', page: 'group every 2 0 2\n  box 1 1 1 at 0 0.5 0 round 0.18 as brick\nend\nground as concrete', maths: 'p - s * round(p / s)' },
  { id: 'differ', name: 'No two alike', say: 'vary gives every copy its own size, turn and place.', page: 'group every 2.4 0 2.4 vary 0.8\n  octa 0.8 stretch 0.7 1.7 0.7 at 0 0.6 0 as steel\nend\nground as sand', maths: 'a number of its own for every cell' },
  { id: 'rough', name: 'Roughened', say: 'Noise pushes the surface in and out: how deep, and how far from bump to bump.', page: 'egg 1.4 1 1.2 rough 0.3 0.7 as rock', maths: 'd + a * noise(p / s)' },
  { id: 'ring', name: 'In a ring', say: 'Copies about a circle, all facing outwards.', page: 'cylinder 0.16 1.6 ring 10 1.3 at 0 0.8 0 as marble\ncylinder 1.7 0.2 at 0 1.7 0 round 0.05 as marble\ncylinder 1.8 0.2 round 0.05 as marble', maths: 'the angle, folded' },
  { id: 'shell', name: 'Hollow', say: 'shell leaves a wall of that thickness.', page: 'group\n  ball 1.2 shell 0.12 as gold\n  cut box 4 4 4 at 2 2 2\nend', maths: 'abs(d) - t / 2' },
  { id: 'twist', name: 'Twisted', say: 'So many degrees for every metre upwards.', page: 'box 0.9 2.6 0.9 twist 60 round 0.08 as wood', maths: 'turn p by k * height' },
  { id: 'over', name: 'One thing over another', say: 'A look can lie on whatever faces up, as moss does on rock.', page: 'look moss color #7f9a3e #41601f over rock 0.55\negg 1.6 0.9 1.3 rough 0.3 0.8 as rock', maths: 'mix by how far up it faces' },
  { id: 'hills', name: 'Land', say: 'Hills without end: how high, and how far apart.', page: 'look grass over rock 0.8\nhills 5 16 as rock', maths: 'height - noise(x, z)' },
];
export const PAGES = [
  { id: 'island', name: 'Floating island', page: 'look turf color #8ba44a #40602a size 0.6 over rock 0.62\negg 8 4.2 7 rough 1.4 3.4 as rock\ncone 5.4 9 0.8 at 0 -5 0 turn 180 0 0 rough 1 2 blend 2.2 as rock\ncut box 26 8 26 at 0 5.4 0 rough 0.35 6 blend 1\ngroup at 1 1.6 -1\n  cylinder 0.3 3 at 0 1.5 0 ring 8 2 as marble\n  cylinder 2.6 0.3 at 0 3.1 0 round 0.08 as marble\nend' },
  { id: 'hall', name: 'Endless hall', page: 'ground as tiles\ngroup every 6 0 6\n  cylinder 0.5 6 at 0 3 0 as marble\n  box 1.4 0.4 1.4 at 0 0.2 0 round 0.06 blend 0.1 as marble\nend\ngroup at 0 6.4 0\n  box 4000 0.8 4000 as concrete\n  cut box 3.4 3 3.4 every 6 0 6 at 3 0 3\nend' },
  { id: 'cave', name: 'Cave', page: 'group\n  egg 14 7 14 rough 1.2 5 as rock\n  cut egg 10 4.4 10 at 0 -1 0 rough 1.4 3 as earth\n  cut capsule 2 20 at 0 -1.5 9 turn 90 0 0 rough 0.4 1.4 as earth\nend\ngroup every 3.4 0 3.4 times 4 1 4 vary 0.9 at 0 -4 0\n  cone 0.7 2.2 0.05 at 0 0.6 0 rough 0.1 0.5 as rock\nend' },
  { id: 'crystals', name: 'Crystal field', page: 'look glass color #8fdce2 #2f7f96 rough 0.1 glow 0.15 plain\nhills 2.5 24 as sand\ngroup every 7 0 7 vary 0.9\n  octa 1.2 stretch 0.6 2 0.6 at 0 0.8 0 as glass\n  octa 0.7 stretch 0.6 2 0.6 at 0.9 0.2 0.3 turn 0 0 -24 as glass\nend' },
  { id: 'tower', name: 'Twisted tower', page: 'group twist 9\n  box 5 22 5 at 0 11 0 round 0.3 as concrete\n  cut box 4.2 0.9 9 every 0 1.6 0 times 1 12 1 at 0 11 0 as lamp\nend\ncylinder 6 0.6 at 0 0.3 0 round 0.1 as concrete' },
  { id: 'arches', name: 'Arches to the horizon', page: 'hills 1.4 30 as sand\narch 7 8 1.2 1 at 0 3.8 0 rough 0.12 0.8 every 0 0 9 times 1 1 24 as brick' },
];
// what to hand to a coding model, here or anywhere: the language, and room for the idea
export const promptFor = (idea = '[describe the land, the buildings and what they are made of]') => `Write a world as a page of maths for Arcadia (kind "math:shape", its text in p.page). There are no meshes: every line is a signed distance function, and the renderer goes along a ray by the distance it is told.

One shape a line, in metres, y up:
- shapes: ball r | box w h d | torus R r | cylinder r h | capsule r h | cone r h top | egg rx ry rz | prism sides r h | octa r | link long r thick | arch w h d thick | ground | hills high size
- before a shape: nothing (join it to what is there), cut (take it away), keep (keep only what lies in both)
- after it: at x y z, turn x y z (degrees), scale k, stretch x y z, round r, shell t, blend k (melt the seam over k metres), rough depth size (noise), twist deg, taper t, mirror xz, as MATERIAL
- repetition: every x y z (without end), times x y z (that many), ring n r, vary 0..1 (every copy a little different). Keep a shape well inside its cell.
- group ... end takes the same words and holds other lines
- materials: rock grass earth sand snow marble wood brick tiles concrete gold steel clay lamp water leaf, or your own: look moss color #7f9a3e #41601f rough 0.95 size 0.4 over rock 0.6

Rules: order matters, a cut only takes from lines before it in its group; put cuts for one thing in a group with it; at most 64 shapes; # begins a comment.
Start with a floating island: a rough egg of rock, a cone hanging under it, its top planed off with a cut box, grass over what faces up. Then expand it with this idea:
${idea}`;

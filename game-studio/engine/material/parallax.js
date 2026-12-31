// How deep a flat face looks. A wall of bricks is drawn as one flat face; its mortar lies a centimetre back only in the picture of its
// height. So the line of sight is followed on, past the face, down through that height until it meets it, and what lies there is shown
// in place of what lies on the face: near bricks hide the mortar behind them, and all of it shifts as the eye moves, as it should.
// (Parallax occlusion mapping: Brawley and Tatarchuk, ShaderX3, 2004; Tatarchuk, "Dynamic Parallax Occlusion Mapping with Approximate
// Soft Shadows", 2006. What else was weighed, and why this: docs/adr/ADR-004-surfaces.md.)
//
// This file is the method in plain numbers, so that it can be checked against a height whose answer is known (tests/materials.test.mjs).
// render/parallax.js is the same, line for line, for the graphics card, and takes its numbers from here.
//
//   const s = sight({ relief, nv, px }, GRADES.high);                                            // is it worth it here, and in how many steps?
//   const hit = march(tall, at, along(eye, s.relief), face, s.steps, GRADES.high.halve);          // -> { t, at, tall, drawn }: where the line of sight ends
//   const lit = shade(tall, hit.at, hit.tall, toLight(sun, s.relief), GRADES.high.shade);         // 1 in the light .. 0 with something in the way
//
// Lengths are metres on the surface. tall(x, y): how high it is there, 0..1. relief: metres from 0 to 1. face: the height that lies
// level with the thing's own face (what is higher stands out of it, what is lower lies in it). t: how far down the line of sight has
// come, 0 at the highest, 1 at the lowest. drawn: how many times longer the picture is drawn out there than on the face, down a side that is steep. along: how far it goes sideways on that whole way down.

// How it is done at each tier. least, most: the steps down; per: steps to a pixel that the line of sight runs along the surface; halve: how
// often the last step is then halved; shade: how many steps towards the light, for what stands in it (0: not asked).
export const GRADES = {
  mid: { least: 4, most: 12, per: 0.5, halve: 2, shade: 0 },
  high: { least: 6, most: 28, per: 0.6, halve: 2, shade: 8 },
  ultra: { least: 8, most: 48, per: 0.9, halve: 3, shade: 16 },
};
export const STEEP = 0.14;        // seen from flatter than this (the cosine, 82 degrees) the line of sight is followed no further along: it would run on for ever
export const EDGE = 0.03;         // and from there to nearly edge on (88 degrees) the relief fades: a face that is a sliver has none to show
export const SEEN = [1, 2.6];     // how many pixels the whole relief must cover to begin to be drawn, and to be drawn in full
export const FINEST = 1;           // the finest a height is read: this many halvings of the picture's size
export const LOW_SUN = 0.2;       // a sun lower than this throws no longer shadows into the hollows
export const SOFT = [0.02, 0.28, 1.6];      // a shadow begins where something stands this much of the relief above the line to the light; is whole at this much; and what is near counts more, up to so many times

const mix = (a, b, t) => a + (b - a) * t, clamp = (v, a, b) => Math.min(b, Math.max(a, v)), smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

// Is there anything to see? relief: metres; px: metres a pixel covers there, square on; nv: the cosine between the face and the eye.
//   -> { relief: how much of it to draw (it fades out as it grows finer than the pixels), steps }
export function sight({ relief, nv, px }, g) {
  const D = relief * smooth(SEEN[0], SEEN[1], relief / px) * smooth(EDGE, STEEP, nv), reach = D * Math.sqrt(1 - Math.min(1, nv * nv)) / Math.max(nv, STEEP); return { relief: D, steps: clamp(Math.ceil(reach / px * g.per), g.least, g.most) };
}
// The part of a direction that runs along a face, n being the way the face itself faces. What is laid from one of three sides, or from above, has a
// picture whose axes are not square to the face: the step is taken along the face, and only then read in the picture's axes. (With the side it was
// laid from taken for the way it faces, a roof seen from above smears down its slope.)
export const onFace = (v, n) => { const d = v[0] * n[0] + v[1] * n[1] + v[2] * n[2]; return [v[0] - n[0] * d, v[1] - n[1] * d, v[2] - n[2] * d]; };
// How far the line of sight goes sideways on its whole way down. eye: the direction to it along the face, in the picture's axes (across, up), and out of the face
export const along = (eye, relief) => { const k = -relief / Math.max(eye[2], STEEP); return [eye[0] * k, eye[1] * k]; };

// Down in even steps until it is under the surface; then the last step is halved a few times, and between its two ends the surface is taken for
// straight. (Even steps, so that nothing the size of a step is jumped over: halving alone would find some crossing, not the first.)
// early: how much of a step sooner they begin (0..1).
export function march(tall, at, way, face, steps, halve = 0, early = 0) {
  const x0 = at[0] - way[0] * (1 - face), y0 = at[1] - way[1] * (1 - face), over = (t) => 1 - t - tall(x0 + way[0] * t, y0 + way[1] * t);      // how high the line stands over the surface, t of the way down
  let a = 0, b = 1, da = Infinity, db = 0, i = 0;
  for (; i <= steps + 1; i++) { const t = Math.min(1, Math.max(0, i - early) / steps), d = over(t); if (d <= 0) { b = t; db = d; break; } a = t; da = d; }      // (at the lowest it is always under)
  if (i === 0) b = 0; else for (let n = 0; n < halve; n++) { const t = (a + b) / 2, d = over(t); if (d > 0) { a = t; da = d; } else { b = t; db = d; } }
  const t = b > a ? mix(a, b, da / (da - db)) : b; return { t, at: [x0 + way[0] * t, y0 + way[1] * t], tall: 1 - t, drawn: b > a ? clamp((da - db) / (b - a), 1, 8) : 1 };
}

// From where the line of sight ended towards the light: how far the surface stands above that line anywhere on the way out, what is near counting
// for more. to: how far sideways the light is, on the whole way from lowest to highest.  -> 1 in full light .. 0
export const toLight = (sun, relief) => { const k = relief / Math.max(sun[2], LOW_SUN); return [sun[0] * k, sun[1] * k]; };
export function shade(tall, at, h, to, steps) {
  let dark = 0; const left = 1 - h; for (let i = 0; i < steps; i++) { const s = (i + 0.5) / steps, k = s * left; dark = Math.max(dark, (tall(at[0] + to[0] * k, at[1] + to[1] * k) - h - k) * (SOFT[2] - s)); } return 1 - smooth(SOFT[0], SOFT[1], dark);
}
// The poor man's form, for phones: one look at the height, and the place is shifted by it along the direction to the eye, by the relief at most
// (Kaneko and others, 2001; Welsh, 2004, for the limit). It shifts; it hides nothing.
export const nudge = (tall, at, eye, relief, face) => { const k = (tall(at[0], at[1]) - face) * relief; return [at[0] + eye[0] * k, at[1] + eye[1] * k]; };

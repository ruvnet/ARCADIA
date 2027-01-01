// material/parallax.js on the graphics card: the same steps under the same names, with the same numbers (read them there; what each is for
// is said there). One line of sight is followed for a pixel, however the surface lies on the thing: who calls says how high it is at a
// place (`tall`), where that place is, and which way the eye and the sun are, in the picture's own two axes and out of the face.
//
//   const hit = sink({ tall, at, eye, nv, sun, ns, relief, face, px, early }, grade)
//     tall(p)       a vec2 in metres -> how high the surface is there, 0..1. It must read the picture at one fixed fineness (level) and ask for
//                   no slopes of p: it is read inside a loop, and what is displaced has slopes that jump, which would show as seams
//     at            where the line of sight meets the face (vec2, metres)
//     eye, sun      the directions to them along the face (vec2); nv, ns: the cosines between them and the way it faces
//     relief, face  metres from lowest to highest; the height (0..1) that lies level with the face
//     px            the metres a pixel covers there, square on (pixelOf)
//     early         0..1, how much of a step sooner the steps begin (scatter): else they fall at the same depths everywhere, and edges are cut in stairs
//   -> { at: where it ends, sunk: how far beyond the face that is along the line of sight (metres; below 0 where it stands out), lit: 0..1,
//        drawn: how many times longer than on the face the picture is drawn out there, down a steep side (1: not at all),
//        per: how far the line of sight runs while the height falls from 1 to 0 (metres) }
//   Where nothing would be seen, nothing is read: at is as it was, sunk 0, lit 1, drawn 1, per 0.
import { TSL } from './lib.js';
import { GRADES, STEEP, EDGE, SEEN, LOW_SUN, SOFT, FINEST } from '../material/parallax.js';
const { float, int, vec2, If, Loop, Break, abs, ceil, clamp, dot, fract, interleavedGradientNoise, length, max, mix, screenCoordinate, smoothstep, sqrt, step, uniform } = TSL;

// How much of the surface one pixel covers, square on: from how far the place on it moves between a pixel and the next across and the next down.
// (Seen at a slant a pixel covers more, by just what the cosine nv takes off again: so it needs nothing of the lens or of the picture's size.)
export const areaOf = (gx, gy) => abs(gx.x.mul(gy.y).sub(gx.y.mul(gy.x)));
export const pixelOf = (area, nv) => sqrt(area.mul(max(nv, 0.02)));
// The part of a direction that runs along a face: it is this that is then read in the picture's axes, whichever side the picture was laid from
export const onFace = (v, n) => v.sub(n.mul(dot(v, n)));
// The fineness a height is read at: half way between how far a pixel reaches along the slant and across it, and half as fine as the picture at most.
// (Looked at side by side, finer showed nothing more: grain that small is seen by how it is shaded.)
// size: the picture's pixels to a metre
export const levelOf = (area, size) => max(float(FINEST), sqrt(area).mul(size).max(1e-6).log2().add(0.5));

// Where the picture is smoothed over time (three's TRAA shifts the camera by a part of a pixel, a new one each frame), every pixel begins its steps a
// little sooner than its neighbour, and by another part each frame: what is left of the steps then smooths out. Where it is not, all begin alike.
const turn = uniform(0).onRenderUpdate(({ camera }, self) => { const v = camera?.view; self.value = v?.enabled ? 1 + (((v.offsetX || 0) + 0.5) % 1 + 1) % 1 : 0; });
export const scatter = () => fract(interleavedGradientNoise(screenCoordinate.xy).add(turn)).mul(step(0.5, turn));
export function sink({ tall, at, eye, nv, sun, ns, relief, face, px, early }, g) {
  const out = { at: vec2(at).toVar(), sunk: float(0).toVar(), lit: float(1).toVar(), drawn: float(1).toVar(), per: float(0).toVar() }, D = relief.mul(smoothstep(SEEN[0], SEEN[1], relief.div(px))).mul(smoothstep(EDGE, STEEP, nv)).toVar();
  If(D.greaterThan(1e-5), () => {
    const flat = max(nv, STEEP).toVar(), way = eye.mul(D.div(flat)).negate().toVar(), steps = clamp(ceil(length(way).div(px).mul(g.per)), g.least, g.most).toVar(), start = out.at.sub(way.mul(float(1).sub(face))).toVar();
    const over = (t) => float(1).sub(t).sub(tall(start.add(way.mul(t)))), a = float(0).toVar(), b = float(1).toVar(), da = float(1).toVar(), db = float(0).toVar(), t = float(0).toVar(), d = float(0).toVar();
    const sooner = early ? early.toVar() : float(0);
    Loop({ start: int(0), end: int(g.most + 2), type: 'int', condition: '<' }, ({ i }) => { t.assign(max(float(i).sub(sooner), 0).div(steps).min(1)); d.assign(over(t)); If(d.lessThanEqual(0), () => { b.assign(t); db.assign(d); Break(); }); a.assign(t); da.assign(d); });
    for (let n = 0; n < g.halve; n++) { t.assign(a.add(b).mul(0.5)); d.assign(over(t)); If(d.greaterThan(0), () => { a.assign(t); da.assign(d); }).Else(() => { b.assign(t); db.assign(d); }); }
    t.assign(mix(a, b, da.div(max(da.sub(db), 1e-6)).clamp(0, 1))); out.at.assign(start.add(way.mul(t))); out.per.assign(D.div(flat)); out.sunk.assign(t.sub(float(1).sub(face)).mul(out.per)); out.drawn.assign(mix(float(1), clamp(da.sub(db).div(max(b.sub(a), 1e-4)), 1, 8), step(1e-5, b.sub(a))));      // (met at once, at the very top: not drawn out at all)
    if (g.shade) {
      const left = t.toVar(), to = sun.mul(D.div(max(ns, LOW_SUN))).mul(left).toVar();
      // (asked only of what faces the sun and lies low enough for a shadow a pixel long)
      If(ns.greaterThan(0.02).and(left.mul(D).greaterThan(px.mul(0.5))), () => {
        const dark = float(0).toVar(), h = float(1).sub(left).toVar(), n = clamp(ceil(length(to).div(px).mul(g.per)), g.shade / 2, g.shade).toVar();
        Loop({ start: int(0), end: int(g.shade), type: 'int', condition: '<' }, ({ i }) => { const s = float(i).add(early ? float(1).sub(sooner) : 0.5).div(n).toVar(); If(s.greaterThan(1), () => { Break(); }); dark.assign(max(dark, tall(out.at.add(to.mul(s))).sub(h).sub(left.mul(s)).mul(float(SOFT[2]).sub(s)))); });
        out.lit.assign(float(1).sub(smoothstep(SOFT[0], SOFT[1], dark)));
      });
    }
  });
  return out;
}
// For phones: one look at the height, and the place is shifted by it
export const nudge = ({ tall, at, eye, relief, face, px }) => { const D = relief.mul(smoothstep(SEEN[0], SEEN[1], relief.div(px))); return at.add(eye.mul(tall(at).sub(face).mul(D))); };
export { GRADES };

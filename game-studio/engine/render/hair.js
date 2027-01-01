// Hair and skin on somebody lifelike (figure/lifelike.js), from the Kawabe page's renderer (its js/gfx.js: fibre, fsHero; docs/adr/0048), written again for this engine's materials.
//
// A head of hair is a close shell and some hundreds of narrow cards over it (figure/kawabe/hair.js), each carrying a painting of strands. The attribute 'strand' says for every point how freely it
// may swing: nought is not hair at all, one part in 127 is the shell, more is a card. The paint's fourth number is, on hair, how much of the place its strands cover.
//   hairOn(m, map, U)      a material of a whole body is told which of it is hair and which is skin: what is left out between the strands, what colour a strand is, and how both take the light
//   swayed(at, turn)       a point of a card with the wind in it, and the lag of its own weight behind the head (mesh.userData.sway: how far, in the body's own frame; figure/body.js)
//
// Light on a fibre, after Marschner and others (2003), in the plain form that games use. It leaves by three paths: off the outside, in the light's own colour, thrown a little to one side of where a
// mirror would throw it since the scales are tilted; in, off the far wall and out again, in the hair's colour, broader, to the other side; and straight through, seen with the light behind it.
// Skin lets some light in at one place and out at another: past the line where light turns to shade it is still lit a little, redder than where the light falls.
import { THREE, TSL } from './lib.js';
import { eyesOn } from './eyes.js';
const { Fn, If, float, vec2, vec3, attribute, uniform, uniformArray, mix, smoothstep, clamp, fract, floor, sin, cos, asin, dot, cross, length, max, min, pow, sqrt, exp, abs, log2, normalize, select, sign, varying, texture, uv, positionView, positionWorld, positionGeometry, normalGeometry, normalViewGeometry, normalView, positionViewDirection,
  cameraViewMatrix, diffuseColor, screenCoordinate } = TSL;
const dice = (p) => fract(sin(dot(p, vec2(127.1, 311.7))).mul(43758.5453));

const fibre = /*@__PURE__*/ Fn(([t, v, l, alb, jit]) => {
  const sl = dot(t, l), sv = dot(t, v), cl = sqrt(max(sl.mul(sl).oneMinus(), 0)).toVar(), cv = sqrt(max(sv.mul(sv).oneMinus(), 0)), cphi = clamp(dot(l, v).sub(sl.mul(sv)).div(max(cl.mul(cv), 0.001)), -1, 1).toVar(), ch = sqrt(cphi.mul(0.5).add(0.5));
  const cd = cos(abs(asin(clamp(sv, -1, 1)).sub(asin(clamp(sl, -1, 1)))).mul(0.5)).toVar(), fr = pow(cd.mul(ch).oneMinus(), 5).mul(0.953).add(0.047).toVar(), into = fr.oneMinus().mul(fr.oneMinus()), x = sl.add(sv).add(jit).toVar(), a = max(alb, vec3(0.002)), thick = max(cd, 0.3), lobe = (at, w) => { const d = x.sub(at); return exp(d.mul(d).div(w).negate()); };
  const r = lobe(-0.11, 0.0265).mul(3.47 * 0.11).mul(ch).mul(fr), back = lobe(0.19, 0.106).mul(1.73 * 0.55).mul(exp(cphi.sub(1).mul(3.4))).mul(into).mul(pow(a, vec3(float(0.8).div(thick)))), through = lobe(0.05, 0.0098).mul(5.7).mul(exp(cphi.add(1).mul(-3.6))).mul(into).mul(pow(a, vec3(float(0.45).div(thick))));
  return vec3(r).add(back).add(through).div(max(cd.mul(cd), 0.12)).mul(cl);
});

export function hairOn(m, map, U, o = {}) {
  const how = varying(attribute('strand', 'float')), isHair = how.greaterThan(0.004), place = uv(0), skinPaint = texture(map, place), bare = !!o.bare;
  // (the strands' paint lies on one sheet with the jacket's: seen from the side a coarse enough picture of it would mix the two at the roots. So it is never read coarser than four of its points to one, nor right at its upper edge)
  const size = o.wide || 3072, fine = (d) => d.mul(min(float(1), float(4).div(max(length(d.mul(vec2(size, size / 1.5))), 0.001)))), paint = texture(map, vec2(place.x, max(place.y, 0.2525))).grad(fine(place.dFdx()), fine(place.dFdy()));
  // ---- what is there and what is not: where the paint is seen larger than it is, its edges; where smaller, the share of it that is covered, thrown for once at each pixel and each card
  const kept = Fn(() => {
    const dx = place.dFdx().mul(vec2(size, size / 1.5)), dy = place.dFdy().mul(vec2(size, size / 1.5)), tiny = clamp(log2(max(max(dot(dx, dx), dot(dy, dy)), 1e-6)).mul(0.5), 0, 1), edge = clamp(paint.a.sub(0.5).div(max(paint.a.fwidth(), 0.02)).add(0.5), 0, 1), cover = mix(edge, clamp(paint.a.mul(1.15), 0, 1), tiny);
    const throwOf = dice(floor(screenCoordinate.xy).add(floor(positionView.z.mul(900)).mul(vec2(7, 11)))); return cover.greaterThan(mix(float(0.36), mix(0.2, 0.9, throwOf), U.steady));      // (thrown for only where many pictures are laid over one another in time; else the grain would be seen)
  })();
  m.maskNode = select(isHair, kept, true); m.maskShadowNode = select(isHair, paint.a.greaterThan(0.4), true);
  // (hair looks for its shade a little way toward the sun: its own cards would lie on it in blocks)
  m.receivedShadowPositionNode = select(isHair, positionWorld.add(normalize(U.sunDir).mul(0.12)), positionWorld);
  const own = paint.rgb.div(max(paint.a, 0.08)), strandColor = vec3(own.x, min(own.y, own.x.mul(1.03)), min(own.z, min(own.x, own.y).mul(1.02))), look = { isHair, color: (c) => select(isHair, strandColor, c) }; if (bare) return look;

  // (a card is lit by the way out of the head at its place, from whichever side it is seen: the engine would turn that round on its back)
  const eyes = o.eyes === false ? null : eyesOn(m, map, place, isHair, U); m.normalNode = select(isHair, normalViewGeometry, eyes ? eyes.normal(m.normalNode || normalView) : m.normalNode || normalView);
  if (eyes) { if (m.roughnessNode) m.roughnessNode = eyes.rough(m.roughnessNode); const color = look.color; look.color = (c) => eyes.color(color(c)); m.receivedShadowPositionNode = positionWorld.add(normalize(U.sunDir).mul(select(isHair, 0.12, eyes.thin.mul(0.06)))); }      // (an ear does not stand in its own light)
  const eyeSun = normalize(cameraViewMatrix.mul(TSL.vec4(U.sunDir, 0)).xyz), N = normalView;
  // the way the strands run: along the paint, from root to end (on the shell the paint runs the other way), laid along the head's own curve: taken flat from each triangle the shine would jump from one to the next
  const along = Fn(() => {
    const px = positionView.dFdx(), py = positionView.dFdy(), ux = place.dFdx(), uy = place.dFdy(), t = py.mul(ux.x).sub(px.mul(uy.x)).mul(sign(uy.y.mul(ux.x).sub(ux.y.mul(uy.x)))).toVar(); t.assign(select(how.lessThan(0.012), t.negate(), t));
    const n = normalize(select(dot(t, t).greaterThan(1e-18), t, vec3(0, -1e-4, 0))).toVar(); return normalize(n.sub(N.mul(dot(n, N)).mul(0.9)).add(vec3(0, -0.02, 0)));
  })();
  const jit = dice(vec2(floor(place.x.mul(1536)), 3)).sub(0.5).mul(0.34), skin = select(isHair, 0, 1).mul(place.x.lessThan(2 / 3).select(1, 0)).mul(smoothstep(0.50, 0.58, skinPaint.a)).mul(smoothstep(0.95, 0.88, skinPaint.a));
  const setup = m.setupLightingModel.bind(m); m.setupLightingModel = (builder) => {
    const L = setup(builder), direct = L.direct.bind(L), shine = L.indirectSpecular.bind(L); let T = null;
    L.direct = (q, b) => {      // (both ways of taking the light are worked out and one is kept: a branch here lost what the two have in common)
      T ||= along.toVar(); const l = q.lightDirection, R = q.reflectedLight, alb = diffuseColor.rgb, light = q.lightColor, hair = light.mul(select(isHair, 1, 0)), nl = dot(N, l); direct({ ...q, lightColor: light.mul(select(isHair, 0, 1)) }, b);
      // (a fibre is lit most when the light is square to it, whichever way its card happens to face)
      const wrap = clamp(nl.add(0.3).div(1.3), 0, 1), tl = dot(T, l), on = mix(wrap, sqrt(max(tl.mul(tl).oneMinus(), 0)), 0.5).mul(smoothstep(-0.7, 0.25, nl).mul(0.75).add(0.25)), far = vec3(0.20, 0.07, 0.035), spread = max(clamp(vec3(nl).add(far).div(far.add(1)), 0, 1).sub(max(nl, 0)), 0);
      if (eyes) R.directDiffuse.addAssign(eyes.through(l, light, alb)); R.directDiffuse.addAssign(hair.mul(on).mul(alb).mul(1 / Math.PI).add(light.mul(spread).mul(alb).mul(skin).mul(0.7 / Math.PI))); R.directSpecular.addAssign(hair.mul(fibre(T, positionViewDirection, l, alb, jit)).mul(1.7 / Math.PI));
    };
    L.indirectSpecular = (b) => { shine(b); const R = b.context.reflectedLight; R.indirectSpecular.assign(mix(R.indirectSpecular, R.indirectSpecular.mul(0.22), select(isHair, 1, 0))); };
    return L;
  };
  look.warm = (c) => c.mul(mix(vec3(1), vec3(1.13, 1.025, 1.005), exp(pow(dot(N, eyeSun).sub(0.04), 2).div(-0.07)).mul(skin))); return look;
}

// where a point of a card goes besides where its bones take it. at: where that is, turn: its turn (a quaternion); both in the surface's own frame
const STILL = new THREE.Vector3();
export function swayed(at, turn, rot, U) {
  const s = uniform(new THREE.Vector3()).onObjectUpdate(({ object }, self) => { self.value.copy(object.userData.sway || STILL); }), free = attribute('strand', 'float');
  return Fn(() => { const p = at.toVar(); If(free.greaterThan(0.012), () => {
    const t = free.mul(free), n = rot(turn, normalGeometry), g = positionGeometry, wave = vec3(sin(U.time.mul(2.3).add(g.y.mul(9)).add(g.x.mul(5))), 0, cos(U.time.mul(1.9).add(g.y.mul(7)).add(g.z.mul(5)))).mul(U.wind.mul(0.011).add(0.003)), d = s.add(wave).toVar(); d.subAssign(n.mul(min(dot(d, n), 0)).mul(0.85)); p.addAssign(d.mul(t)); });      // (but not into the head)
    return p; })();
}

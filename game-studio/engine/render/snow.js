// Snow that lies, after the Kawabe page (its js/gfx.js and js/flame.js; docs/adr/0041): where the ground is open and level the wind packs it into low ridges; here and there a crystal lies just so and throws
// the light back; and a fire out of doors thaws a ring round itself, where the ground is wet, the turf is green and the grass stands up again. What colour it is comes from what ice was measured to do to
// light, by way of Matsynth (github.com/xirtus/Matsynth), whose numbers that page worked out: clean snow is nearly white, a breath of blue in it; none of Matsynth's code is here.
//   lying(U, xz)               how much snow lies at a place: the world's own amount, less what the fires near by have thawed      thaw(U, xz): 1 beside a fire, 0 beyond its ring
//   crusted(U, w, n, away)     -> { tone, lean } what the wind has made of it: how light it is there, and how far it leans (a direction in the world, to be added to the way the ground faces)
//   glitter(m, U, amount)      a material whose snow has crystals in it: they are lit where the sun's own light falls, shade and all.  amount: how much snow there is at a pixel (a node)
import { TSL } from './lib.js';
import { vnoise } from './materials.js';
const { Fn, If, Loop, float, vec2, vec3, mix, smoothstep, clamp, floor, fract, sin, dot, max, pow, exp2, log2, ceil, step, length, normalize, positionWorld, positionViewDirection, cameraViewMatrix, cameraPosition, screenSize, cameraProjectionMatrix } = TSL;
export const SNOW = vec3(0.865, 0.888, 0.915), WET = vec3(0.70, 0.755, 0.80);

export const thaw = (U, xz) => Fn(() => {
  const m = float(0).toVar(), p = vec2(xz).toVar();
  If(U.fires.greaterThan(0.5), () => { for (let k = 0; k < 4; k++) { const f = U.melt.element(k); If(f.w.greaterThan(0.001), () => {
    const d = p.sub(f.xy), q = length(d).div(f.z), rag = sin(d.x.mul(4.3).add(f.x)).mul(sin(d.y.mul(3.7).add(f.y))).mul(0.11).add(sin(d.x.mul(11).sub(d.y.mul(9))).mul(0.05)); m.assign(max(m, f.w.mul(smoothstep(0.30, 1.0, q.add(rag)).oneMinus()))); }); } });
  return m;
})();
export const lying = (U, xz) => U.snow.mul(smoothstep(0.04, 0.62, thaw(U, xz)).oneMinus());

// low ridges across the wind, and the lumps between them; it leans by the slope of that, which goes with the distance, where it would only shimmer
const ridge = (p) => { const along = p.x.mul(0.84).add(p.y.mul(0.54)), across = p.x.mul(-0.54).add(p.y.mul(0.84)), v = vnoise(vec2(along.mul(2.6).add(vnoise(p.mul(0.8)).mul(1.8)), across.mul(0.75))); return v.mul(v).mul(0.6).add(vnoise(p.mul(9)).mul(0.13)); };
export const crusted = (U, w, n, away) => {
  const near = smoothstep(46, 16, away), packed = smoothstep(0.42, 0.66, vnoise(w.xz.mul(0.043).add(7.3))).mul(smoothstep(0.82, 0.95, n.y)).mul(smoothstep(0.4, 0.9, U.snow)).mul(0.75).add(0.25), e = 0.05, h = ridge(w.xz).toVar();
  const lean = vec2(h.sub(ridge(w.xz.add(vec2(e, 0)))), h.sub(ridge(w.xz.add(vec2(0, e))))).mul(0.055 / e).mul(packed).mul(near);
  return { tone: h.mul(0.16).mul(packed).mul(near).add(0.93), lean: vec3(lean.x, 0, lean.y) };
};

// which crystal glints changes as the eye moves. Never finer than a pixel. v: to the eye, l: to the light, both in the world
const sparkle = Fn(([w, v, l, d]) => {
  const px = d.mul(2).div(cameraProjectionMatrix.element(1).y.mul(screenSize.y)), cell = exp2(ceil(log2(max(px.mul(1.5 / 0.014), 1)))).mul(0.014).toVar(), q = w.xz.div(cell), id = floor(q).toVar(), r = (a, b) => fract(sin(dot(id, vec2(a, b))).mul(43758.5453)), facet = normalize(vec3(r(127.1, 311.7).sub(0.5), 0.42, r(269.5, 183.3).sub(0.5))), h = normalize(l.add(v));
  return smoothstep(0.986, 0.998, dot(facet, h)).mul(smoothstep(0.16, 0.48, length(fract(q).sub(0.5))).oneMinus()).mul(step(0.35, r(419.2, 371.9))).mul(float(0.014).div(cell));
});
export function glitter(m, U, amount) {
  const was = m.setupLightingModel.bind(m);
  m.setupLightingModel = (builder) => { const L = was(builder), direct = L.direct.bind(L); L.direct = (q, b) => { direct(q, b); const away = length(positionWorld.sub(cameraPosition)), l = cameraViewMatrix.transpose().mul(TSL.vec4(q.lightDirection, 0)).xyz, v = normalize(cameraPosition.sub(positionWorld)); q.reflectedLight.directSpecular.addAssign(q.lightColor.mul(sparkle(positionWorld, v, normalize(l), away)).mul(amount).mul(smoothstep(42, 30, away)).mul(9 / Math.PI)); }; return L; };
  return m;
}

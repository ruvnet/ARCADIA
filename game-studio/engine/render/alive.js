// Living light in the water, as on the Kawabe page (its js/gfx.js: biolum): a plankton that wakes when the sun is low and shines where it is stirred. It drifts in clouds, lies thick where the water laps
// land and stone, and flares round whoever wades. Each spark beats in its own time; far off, where a spark is less than a pixel, only their sum is drawn. A world asks for it: settings.look.living.
//   living(U, { p, y, deep, stirred, away })      p: where, from above; y: how high the water stands there; deep: metres of water under it; stirred: 0..1 (foam); away: metres from the eye      -> light, to be added
import { TSL } from './lib.js';
import { vnoise } from './materials.js';
const { Fn, If, float, vec2, vec3, mix, smoothstep, clamp, floor, fract, sin, dot, max, step, length } = TSL, hash = (p) => fract(sin(dot(p, vec2(127.1, 311.7))).mul(43758.5453));

export const living = (U, { p, y, deep, stirred, away }) => Fn(() => {
  const out = vec3(0).toVar(), wake = U.living.mul(smoothstep(0.35, 0.96, max(U.dusk, U.night))).toVar();
  If(wake.greaterThan(0.001), () => {
    const t = U.time, d = vec2(t.mul(0.055), t.mul(-0.038)), near = length(p.sub(U.hero.xz)).toVar();
    const cloudy = smoothstep(0.46, 0.80, vnoise(p.mul(0.09).add(d.mul(0.4))).mul(0.6).add(vnoise(p.mul(0.31).sub(d)).mul(0.4))).toVar(), edge = smoothstep(0.02, 0.46, deep.add(vnoise(p.mul(1.7).add(d.mul(6))).sub(0.5).mul(0.20))).oneMinus();
    const wading = smoothstep(0.35, 2.2, near).oneMinus().mul(step(0.5, U.hero.w)).mul(step(U.hero.y, y.add(0.25)));
    const roused = clamp(edge.mul(sin(t.mul(1.5).add(p.x.add(p.y).mul(0.8)).add(vnoise(p.mul(0.5)).mul(6))).mul(0.45).add(0.55)).add(stirred).add(wading.mul(sin(near.mul(9).sub(t.mul(7))).mul(0.4).add(0.9))), 0, 1.7).toVar(), spark = float(0).toVar();
    If(away.lessThan(55), () => { for (let k = 0; k < 2; k++) {
      const q = p.add(d.mul(0.6 + k)).mul(3.4 + k * 4.3).add(k * 17.3), c = floor(q).toVar(), at = vec2(hash(c.add(5.1)), hash(c.add(9.7))).mul(0.6).add(0.2), beat = sin(t.mul(hash(c.add(2.3)).mul(2.6).add(0.9)).add(hash(c).mul(40))).mul(0.5).add(0.5);
      spark.addAssign(step(float(0.86).sub(clamp(roused.add(cloudy.mul(0.5)), 0, 1).mul(0.50)), hash(c.add(3.7))).mul(beat.mul(beat).mul(beat)).mul(smoothstep(0.03, 0.19, length(fract(q).sub(at))).oneMinus())); } });
    const motes = mix(spark, float(0.08), smoothstep(14, 55, away)).mul(clamp(cloudy.mul(0.8).add(roused).add(0.14), 0, 1.6)), haze = cloudy.mul(0.11).add(roused.mul(0.30)).add(roused.mul(roused).mul(0.22));
    out.assign(vec3(0.015, 0.26, 0.90).mul(haze).add(vec3(0.28, 0.78, 1.0).mul(motes).mul(1.7)).mul(wake)); });
  return out;
})();

// What lies under water, as the eye above it sees it: the light that the waves gather into moving lines on the bottom and on the backs of the fish, and
// the water's own colour that comes in between with depth. One set of small waves is used for the surface, for how it bends what is seen through it, and
// for the light under it, so that all three belong together. (engine/render/pond.js draws a pond with it, herd.js the animals.)
//
//   const W = createUnderwater(E, { level, clarity, color, rings });      rings: parts/ripples.js, or none (water that lies in the land)
//   W.slope(xz) -> vec3: the surface's slope along x and z, and how it curves      W.light(p) -> how much the sun is gathered at p (1 as in the open)
//   W.seen(color, p) -> as it looks through the water between p and the eye      W.through(metres) -> what is left of light on its way
//   W.update()  each frame: hands the rings over
import { THREE, TSL } from './lib.js';
const { Fn, float, vec2, vec3, vec4, uniform, texture, sin, cos, exp, clamp, mix, max, abs, normalize, cameraPosition, length, smoothstep, sqrt } = TSL;

// small waves on a sheltered pond: [length in metres, which way (radians off the wind), height in metres]; each runs as fast as a wave of its length does
const WAVES = [[0.62, 0.3, 0.0016], [0.41, -0.8, 0.0013], [0.29, 1.15, 0.0009], [0.205, -0.25, 0.0006], [0.15, 0.75, 0.0004]].map(([l, a, h]) => { const k = Math.PI * 2 / l; return { k, a, h, w: Math.sqrt(9.81 * k + 7.4e-5 * k * k * k) }; });

// where a second look at the picture is not to be had, or would cost too much: a phone, WebGL 2, the processor
export const plainWater = (E) => E.SOFT || E.backend !== 'webgpu' || E.tier === 'low' || E.tier === 'minimal';

export function createUnderwater(E, o = {}) {
  const { U } = E.three, W = { level: uniform(o.level ?? 0), murk: uniform(1), tint: uniform(new THREE.Vector3(0.03, 0.075, 0.055)), calm: uniform(1), blow: uniform(new THREE.Vector2(1, 0)), rings: o.rings || null };
  let tex = null, half = null; const from = uniform(new THREE.Vector3());      // (where the grid of rings lies, and how wide it is)
  if (W.rings) { half = new Uint16Array(W.rings.n * W.rings.n * 4); tex = new THREE.DataTexture(half, W.rings.n, W.rings.n, THREE.RGBAFormat, THREE.HalfFloatType); tex.minFilter = tex.magFilter = THREE.LinearFilter; tex.generateMipmaps = false; tex.needsUpdate = true; from.value.set(W.rings.x0, W.rings.z0, W.rings.side); }
  const plain = plainWater(E), few = plain ? WAVES.slice(0, 4) : WAVES, rough = THREE.DataUtils.toHalfFloat; let version = -1;
  // water takes red first, then blue, then green; clarity 1: one sees some four metres into it
  const TAKE = vec3(0.62, 0.2, 0.3); W.set = (clarity = 0.6, color = null) => { W.murk.value = 0.35 + 3.4 * Math.pow(1 - Math.min(1, Math.max(0, clarity)), 1.6); if (color) W.tint.value.set(color[0], color[1], color[2]); }; W.set(o.clarity, o.color);
  W.ring = (xz) => (tex ? texture(tex, xz.sub(vec2(from.x, from.y)).div(from.z)).level(0) : vec4(0));
  W.slope = Fn(([xz]) => {
    const b = W.blow, s = vec3(0).toVar(); for (const w of few) { const c = Math.cos(w.a), n = Math.sin(w.a), d = vec2(b.x.mul(c).sub(b.y.mul(n)), b.x.mul(n).add(b.y.mul(c))), ph = xz.dot(d).mul(w.k).sub(U.time.mul(w.w)), f = cos(ph).mul(w.h * w.k); s.addAssign(vec3(d.x.mul(f), d.y.mul(f), sin(ph).mul(-w.h * w.k * w.k))); }
    s.mulAssign(W.calm); if (tex) { const r = W.ring(xz); s.addAssign(vec3(r.y, r.z, r.w)); } return s;
  });
  // The light under a wavy surface. Each patch of the surface sends the light that falls on it a little aside, by its slope and by how deep it falls; where
  // neighbours lean together the light lies thick, in the bright web one sees on the floor of any pool. To know how much reaches a point, go back up along the
  // way it came (twice, for the way depends on where one arrives), and ask how much a small patch there has shrunk or spread on its way down: the light is
  // the same, so it is that much brighter or fainter. On the whole it neither adds nor takes any (measured over a wide floor: 1.00).
  const L = [0.95, 0.7, 0.57, 0.45, 0.37, 0.31, 0.26].slice(0, plain ? 5 : 7).map((l, i) => { const k = Math.PI * 2 / l, a = 0.4 + i * 2.39996; return { x: Math.sin(a) * k, z: Math.cos(a) * k, h: 0.0068 * Math.pow(l, 1.5), w: Math.sqrt(9.81 * k), p: i * 1.7 }; });
  const turnOf = (w, q) => q.x.mul(w.x).add(q.y.mul(w.z)).sub(U.time.mul(w.w)).add(w.p);
  W.light = Fn(([p]) => {
    const d = clamp(W.level.sub(p.y), 0, 1.5), K = d.mul(0.6), q0 = p.xz.add(U.sunDir.xz.mul(d.mul(0.55))), q = vec2(q0).toVar();
    for (let n = 0; n < (plain ? 1 : 2); n++) { const s = vec2(0).toVar(); for (const w of L) { const c = cos(turnOf(w, q)).mul(w.h); s.addAssign(vec2(c.mul(w.x), c.mul(w.z))); } if (tex) s.addAssign(W.ring(q).yz); q.assign(q0.sub(s.mul(K))); }
    const c = vec3(0).toVar(); for (const w of L) { const s = sin(turnOf(w, q)).mul(-w.h); c.addAssign(vec3(s.mul(w.x * w.x), s.mul(w.z * w.z), s.mul(w.x * w.z))); } if (tex) { const r = W.ring(q).w.mul(0.5); c.addAssign(vec3(r, r, 0)); }
    const J = abs(c.x.mul(K).add(1).mul(c.y.mul(K).add(1)).sub(c.z.mul(K).mul(c.z.mul(K)))); return mix(float(1), float(1).div(clamp(J, 0.27, 2.6)), smoothstep(0.02, 0.25, d));
  });
  W.through = (m) => exp(TAKE.mul(W.murk).mul(m).negate());
  W.glow = () => W.tint.mul(float(1).sub(U.night.mul(0.95)));      // what the water itself sends back: daylight that has gone astray in it
  W.seen = (color, p) => { const eye = cameraPosition.sub(p), over = eye.y.div(length(eye)), up = sqrt(float(1).sub(float(1).sub(over.mul(over)).mul(0.5625))), d = max(W.level.sub(p.y), 0), T = W.through(d.div(up).add(d)).toVar(); return color.mul(T).add(W.glow().mul(float(1).sub(T.y))); };      // (down to it and back up again. In the water a line of sight is never flatter than 42 degrees: it is bent as it goes in)
  W.update = () => {
    const w = E.wind, l = Math.hypot(w.x, w.z) || 1; W.blow.value.set(w.x / l, w.z / l); W.calm.value = 0.55 + 0.9 * (w.power ?? 0.35) * (E.tech.on('wind') ? E.look.sway ?? 1 : 0);
    const R = W.rings; if (!R || R.version === version) return; version = R.version; const a = R.out; for (let i = 0; i < half.length; i++) half[i] = a[i] ? rough(a[i]) : 0; tex.needsUpdate = true;
  };
  W.normal = (xz) => { const s = W.slope(xz); return normalize(vec3(s.x.negate(), 1, s.y.negate())); };
  W.dispose = () => { tex?.dispose(); };
  return W;
}

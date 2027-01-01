// Living eyes and skin for somebody lifelike (figure/lifelike.js). Two things are done here that make the difference between a face and a mask:
//   an eye has depth: the iris lies behind a clear dome of water, so it shifts under it as one goes round; the pupil widens in the dark; the lid throws its shade; and it looks about and blinks
//   skin is not paint: light comes through an ear that the sun stands behind, and close to, it has pores
// The ideas of depth, limbus, caustic and thin places are those of charbaby's materials (web/charbaby-materials-webgpu.js, MIT, (c) 2026 charbaby contributors: vendor/charbaby/LICENSE.txt), written anew for this engine: theirs takes a head of
// many parts with a dozen pictures, ours one surface with one. Light through a thin place is after Barre-Brisebois and Bouchard (2011). Blinking and looking about are ours.
//
//   lidded()                                  in the shader of points: a point of the face with its upper lid drawn down over the ball
//   eyesOn(m, map, place, isHair, U)          in the shader of surfaces: { isEye, color(c), normal(n), rough(r), thin, pores(n) }
//   createLook(seed)                          who it is that looks about: step(t, toward, dark) -> [x, y, lid, pupil]
//   mesh.userData.life: those four; mesh.userData.eyes: { a, b }: the middle of each eye and how large its ball is (figure/lifelike.js ballOf)
import { THREE, TSL } from './lib.js';
const { Fn, If, float, vec2, vec3, vec4, uniform, mix, smoothstep, clamp, fract, floor, sin, dot, cross, length, max, min, pow, sqrt, abs, normalize, select, varying, texture, uv, positionView, positionGeometry, normalGeometry, normalViewGeometry, positionViewDirection, cameraViewMatrix, attribute, atan, cos } = TSL;

// (the kit's sheet: an eye's picture is the square at 512, 512 of the worn sheet's 1024, which lies on the right third and the upper half of a body's one picture; in it the ball is laid out by angle, 1.10 radians to its edge)
const AT = [0.875, 0.3125], WIDE = [1 / 12, 1 / 8], RING = 0.5 * Math.asin(0.0052 / 0.0156) / 1.10, PAINTED = 0.36, TURN = 0.5 / 1.10, STILL = new THREE.Vector4(0, 0, 0, PAINTED), NONE = new THREE.Vector4(0, -99, 0, 0.0157);
const within = (p) => p.x.greaterThan(AT[0] - WIDE[0] / 2).and(p.x.lessThan(AT[0] + WIDE[0] / 2)).and(p.y.greaterThan(AT[1] - WIDE[1] / 2)).and(p.y.lessThan(AT[1] + WIDE[1] / 2));
const lifeOf = () => uniform(new THREE.Vector4()).onObjectUpdate(({ object }, self) => { self.value.copy(object.userData.life || STILL); }), eyeOf = (k) => uniform(new THREE.Vector4()).onObjectUpdate(({ object }, self) => { self.value.copy(object.userData.eyes?.[k] || NONE); });
const dice = (p) => fract(sin(dot(p, vec2(127.1, 311.7))).mul(43758.5453));

/* A point of the face as the lids have it. The upper lid goes round the ball's own middle, as it does; what is further from the ball goes less, and the lower lid stays. */
export const lidded = () => {
  const life = lifeOf(), a = eyeOf('a'), b = eyeOf('b'), strand = attribute('strand', 'float');
  return Fn(() => {
    const p = positionGeometry.toVar(), shut = life.z;
    If(shut.greaterThan(0.01).and(strand.lessThan(0.004)).and(within(uv(0)).not()), () => {
      const e = select(p.x.greaterThan(0), vec4(a), vec4(b)).toVar(), d = p.sub(e.xyz).toVar(), r = length(d).toVar(), R = e.w;
      If(r.lessThan(R.mul(1.9)), () => {
        const share = smoothstep(1.15, 1.85, r.div(R)).oneMinus().mul(smoothstep(-0.28, 0.06, d.y.div(R))).mul(smoothstep(0.05, 0.40, d.z.div(R))).mul(smoothstep(0.86, 1.25, abs(d.x).div(R)).oneMinus()).mul(shut).toVar(), turn = share.mul(0.68), c = cos(turn), s = sin(turn), out = max(r, R.mul(share.mul(0.05).add(1.0))).div(r);
        p.assign(e.xyz.add(vec3(d.x, d.y.mul(c).sub(d.z.mul(s)), d.z.mul(c).add(d.y.mul(s))).mul(out))); });
    });
    return p;
  })();
};

export function eyesOn(m, map, place, isHair, U) {
  const life = lifeOf(), a = eyeOf('a'), isEye = within(place).and(isHair.not()), e = place.sub(vec2(...AT)).div(vec2(...WIDE)), n = varying(normalGeometry), N0 = normalViewGeometry, sun = normalize(cameraViewMatrix.mul(vec4(U.sunDir, 0)).xyz);
  // the two ways across the ball that the picture runs, in metres for the whole of it
  const px = positionView.dFdx(), py = positionView.dFdy(), ux = e.dFdx(), uy = e.dFdy(), det = ux.x.mul(uy.y).sub(ux.y.mul(uy.x)), safe = select(abs(det).lessThan(1e-12), 1e-12, det), T = px.mul(uy.y).sub(py.mul(ux.y)).div(safe), B = py.mul(ux.x).sub(px.mul(uy.x)).div(safe);
  const ring = e.sub(life.xy), r0 = length(ring), iris = smoothstep(RING * 0.97, RING * 1.05, r0).oneMinus(), depth = a.w.mul(0.17).mul(clamp(r0.div(RING).pow(2).oneMinus(), 0, 1));
  const seen = Fn(() => {
    const eta = 1 / 1.376, v = positionViewDirection, nv = clamp(dot(N0, v), 0.05, 1), k = sqrt(max(float(1).sub(nv.mul(nv).oneMinus().mul(eta * eta)), 0)), into = v.mul(-eta).add(N0.mul(nv.mul(eta).sub(k))), off = into.div(max(dot(into, N0).negate(), 0.35)).mul(depth);      // (bent as it goes in, and then as far along as the iris lies deep)
    const at = ring.add(vec2(dot(off, T).div(max(dot(T, T), 1e-9)), dot(off, B).div(max(dot(B, B), 1e-9)))).toVar(), r = length(at).div(RING).toVar(), wide = life.w, pupil = smoothstep(wide.sub(0.035), wide.add(0.035), r).oneMinus();
    const r2 = select(r.lessThan(1), select(r.lessThan(wide), r.div(wide).mul(PAINTED), r.sub(wide).div(wide.oneMinus()).mul(1 - PAINTED).add(PAINTED)), r), q = select(r0.lessThan(RING * 1.1), at.mul(r2.div(max(r, 0.001))), ring);
    const c = texture(map, vec2(...AT).add(clamp(q, -0.49, 0.49).mul(vec2(...WIDE)))).grad(place.dFdx(), place.dFdy()).rgb.toVar();
    c.mulAssign(mix(float(1), clamp(dot(normalize(T.mul(ring.x).add(B.mul(ring.y)).add(vec3(1e-6))), sun).negate().mul(0.5).add(0.62), 0.5, 1.15).mul(1.25), iris.mul(U.night.oneMinus())));      // (light that comes in on one side of the dome falls on the other side of the iris)
    c.assign(mix(c, vec3(0.006, 0.005, 0.005), pupil.mul(iris)));
    c.mulAssign(mix(float(0.84), float(1), iris)); const corner = smoothstep(0.50, 0.74, abs(n.x).add(max(n.y.negate().sub(0.16), 0).mul(0.9))).mul(iris.oneMinus()), under = smoothstep(-0.20, -0.36, n.y).mul(iris.oneMinus());
    c.assign(mix(c, vec3(0.34, 0.125, 0.095), max(corner, under.mul(0.8)))); c.mulAssign(mix(float(0.36), float(1), smoothstep(0.42, 0.02, n.y.add(life.z.mul(0.7)))));      // (in its corners and along the lower lid the ball gives way to flesh, and under the upper lid it is darker)
    const catches = smoothstep(0.955, 0.985, dot(dome, normalize(vec3(-0.22, 0.42, 0.88)))).mul(iris); return c.add(vec3(0.62).mul(catches)); });
  const tilt = T.mul(ring.x).add(B.mul(ring.y)).div(max(a.w, 0.004)), dome = normalize(N0.add(tilt.mul(0.55).mul(iris)));      // (the dome stands out from the ball, and turns away faster than it)
  const g = varying(positionGeometry), skinPaint = texture(map, place), skin = select(isHair.or(isEye), 0, 1).mul(place.x.lessThan(2 / 3).select(1, 0)).mul(smoothstep(0.50, 0.58, skinPaint.a)).mul(smoothstep(0.95, 0.88, skinPaint.a));
  const big = a.w.div(0.01566), thin = smoothstep(0.0700, 0.0790, abs(g.x).div(big)).mul(smoothstep(-0.062, -0.045, g.y.sub(a.y).div(big))).mul(smoothstep(0.045, 0.030, g.y.sub(a.y).div(big))).mul(skin);      // (the ears: what stands out at the sides of the head)
  // pores: a little grain of one to two of the picture's points, there only from near
  const pores = Fn(([nn]) => {
    const at = place.mul(vec2(1700, 1133)), wide = max(length(at.dFdx()), length(at.dFdy())), near = smoothstep(0.75, 0.25, wide).mul(skin).toVar(), out = vec3(nn).toVar();
    If(near.greaterThan(0.01), () => { const h = (q) => { const i = floor(q), f = fract(q), w = f.mul(f).mul(f.mul(-2).add(3)); return mix(mix(dice(i), dice(i.add(vec2(1, 0))), w.x), mix(dice(i.add(vec2(0, 1))), dice(i.add(vec2(1, 1))), w.x), w.y); }, mm = h(at), dx = h(at.add(vec2(0.5, 0))).sub(mm), dy = h(at.add(vec2(0, 0.5))).sub(mm); out.assign(normalize(nn.add(normalize(T).mul(dx).add(normalize(B).mul(dy)).mul(near).mul(0.20)))); });
    return out; });
  return { isEye, thin, skin, color: (c) => select(isEye, seen(), c), normal: (x) => select(isEye, dome, pores(x)), rough: (r) => select(isEye, mix(float(0.22), float(0.045), iris), r),
    // what comes through a thin place from a light behind it
    through: (l, light, alb) => { const half = normalize(l.add(normalViewGeometry.mul(0.32))), lobe = pow(max(dot(positionViewDirection, half.negate()), 0), 2.6).mul(0.95).add(0.10); return light.mul(alb).mul(vec3(1.0, 0.26, 0.12)).mul(lobe).mul(thin).mul(2.3 / Math.PI); } };
}

/* Who looks about. Eyes do not glide: they hold, and then are somewhere else within a few hundredths of a second; they come back to whoever stands before them more often than not; and every few seconds the lids come down, more
   often with a large glance. t: seconds; toward: [x, y] how far to the side and up whoever is looked at stands, in radians from straight ahead, or null; dark: 0 by day to 1 by night. */
export function createLook(seed = 1) {
  let s = Math.max(1, Math.floor(Math.abs(seed) * 99991) % 2147483646), was = null, next = 0, from = [0, 0], to = [0, 0], set = -9, blinkAt = 1 + (s % 97) / 40, pupil = PAINTED, kind = 0; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647, L = { now: new THREE.Vector4(0, 0, 0, PAINTED) };
  L.step = (t, toward = null, dark = 0) => {
    if (was === null || t < was || t - was > 2) { was = t; next = Math.min(next, t); blinkAt = t + 0.6 + rnd() * 3; } const dt = t - was; was = t;
    if (t >= next) { from = [L.now.x / TURN, -L.now.y / TURN]; kind = toward && rnd() < 0.78 ? 1 : 0; const wide = rnd() < 0.2 ? 0.34 : 0.13; to = kind ? toward.slice() : [(rnd() - 0.5) * 2 * wide, (rnd() - 0.55) * wide]; set = t; next = t + (kind ? 1.2 + rnd() * 2.6 : 0.5 + rnd() * 1.5); if (Math.hypot(to[0] - from[0], to[1] - from[1]) > 0.22 && rnd() < 0.5) blinkAt = Math.min(blinkAt, t + 0.02); }
    if (kind && toward) to = toward.slice(); const k = Math.min(1, (t - set) / 0.045), e = k * k * (3 - 2 * k), x = Math.max(-0.42, Math.min(0.42, from[0] + (to[0] - from[0]) * e)), y = Math.max(-0.30, Math.min(0.24, from[1] + (to[1] - from[1]) * e));
    if (t > blinkAt + 0.24) blinkAt = t + (rnd() < 0.12 ? 0.10 : 1.8 + rnd() * 3.8); const b = t - blinkAt, lid = b < 0 ? 0 : b < 0.07 ? b / 0.07 : b < 0.11 ? 1 : Math.max(0, 1 - (b - 0.11) / 0.13), want = 0.30 + 0.26 * dark + (kind ? 0.03 : 0); pupil += (want - pupil) * Math.min(1, dt * 2.5);
    L.now.set(x * TURN, -y * TURN, Math.max(lid * lid * (3 - 2 * lid), Math.max(0, -y) * 0.9), pupil); return L.now;      // (looking down, the lid goes with the eye)
  };
  return L;
}

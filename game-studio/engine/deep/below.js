// What the world looks like to an eye under water. It is laid over every material where the haze is (render/sky.js), so that all there is has it, on every device:
//   the sun's light comes down through the waves gathered into a moving net; on its way to the eye the water takes red first, then green; what is far is the water's own colour, lighter above than below;
//   the surface seen from beneath is a round window onto the sky, bent and broken by the waves, and outside that window a mirror of the deep; shafts of light hang in it.
// After Kawabe's "drowned" (its ADR 0069), written anew for Arcadia's sea: its level, its colour and how clear it is are the world's own (settings.water).
//   const D = createBelow(E);   D.over(fog) -> that fog, and under water this instead      D.set({ on, level, colour, clear })  each frame      D.dispose()
// It costs a world in which nobody can swim nothing: there it is never made.
import { THREE, TSL } from '../render/lib.js';
const { Fn, If, float, vec2, vec3, vec4, uniform, sin, cos, exp, mix, max, min, abs, dot, normalize, length, smoothstep, positionWorld, cameraPosition, output } = TSL;
export function createBelow(E) {
  const { U, scene, world } = E.three, few = E.LOW || E.SOFT, D = { on: false };
  const u = { on: uniform(0), level: uniform(0), tint: uniform(new THREE.Vector3(0.05, 0.28, 0.34)), fade: uniform(new THREE.Vector3(0.20, 0.045, 0.035)), day: uniform(1), sun: uniform(new THREE.Vector3(1, 0.95, 0.85)) };
  // the net of light: three families of waves crossing at a third of a turn, each bent by the next; light stands along their crests, and brightest where two of them meet. Cells a metre or so across
  const t = U.time, FAM = [[1, 0, 0.9], [-0.5, 0.866, 1.1], [-0.5, -0.866, 1.0]];
  const net = (p, scale) => { const q0 = p.mul(scale), q = q0.add(vec2(sin(q0.y.mul(1.7).add(t.mul(0.9))).add(sin(q0.x.mul(0.9).sub(t.mul(0.6))).mul(0.6)), cos(q0.x.mul(1.9).sub(t.mul(0.8))).add(sin(q0.y.mul(1.1).add(t.mul(0.5))).mul(0.6))).mul(0.42)); let a = float(1), b = float(1); for (const [x, y, w] of FAM) { const v = abs(sin(q.x.mul(x).add(q.y.mul(y)).mul(2.1).add(t.mul(0.35 * w)).add(w * 3))), lo = min(a, v), hi = max(a, v); b = min(b, hi); a = lo; } const line = float(1).sub(a).clamp(0, 1), cross = float(1).sub(b).clamp(0, 1); return line.pow(9).mul(0.9).add(cross.pow(5).mul(1.5)).min(2); };
  // what the water itself looks like, looking that way from so deep: light comes down through it, so it is brightest straight up
  const own = (dir, deep) => { const up = dir.y.mul(0.5).add(0.5); return u.tint.mul(mix(float(0.16), float(1.25), up.mul(up))).mul(exp(u.fade.mul(deep).mul(-0.55))).mul(u.day); };
  // the surface from beneath, seen from `eye` that way
  const roof = (eye, dir) => {
    const deep = max(u.level.sub(eye.y), 0), far = min(deep.div(max(dir.y, 0.02)), 400), at = eye.xz.add(dir.xz.mul(far)), a1 = at.x.mul(0.9).add(at.y.mul(0.5)).add(t.mul(1.1)), a2 = at.x.mul(-0.6).add(at.y.mul(1.3)).sub(t.mul(1.5)), a3 = at.x.mul(2.3).sub(at.y.mul(1.7)).add(t.mul(2.1)), calm = smoothstep(60, 4, far);
    const tilt = vec2(cos(a1).mul(0.055).add(cos(a3).mul(0.04)).sub(cos(a2).mul(0.03)), cos(a2).mul(0.065).add(cos(a1).mul(0.03)).sub(cos(a3).mul(0.03))).mul(calm.mul(0.85).add(0.15));
    const c = dir.y.add(dot(dir.xz, tilt)), window = smoothstep(0.645, 0.70, c), high = c.sub(0.66).div(0.34).clamp(0, 1), s = normalize(vec3(dir.x.mul(1.33).add(tilt.x), max(high, 0.05), dir.z.mul(1.33).add(tilt.y))), glare = max(dot(s, U.sunDir), 0);
    const sky = mix(vec3(0.72, 0.84, 0.90), vec3(0.34, 0.60, 0.86), high).mul(u.day).add(u.sun.mul(glare.pow(few ? 60 : 180).mul(7).add(glare.pow(9).mul(0.5))).mul(u.day)), deepway = normalize(vec3(dir.x, dir.y.negate(), dir.z)), mirror = own(deepway, deep).mul(0.95).add(u.tint.mul(net(at, 0.7)).mul(0.07).mul(u.day).mul(calm)), edge = smoothstep(0.60, 0.67, c).mul(smoothstep(0.76, 0.68, c)).mul(0.4).mul(u.day);
    return mix(own(dir, deep), mix(mirror, sky, window).add(edge), exp(u.fade.y.mul(far).mul(-1.1)));
  };
  // shafts: where the net stands open above, along the way one looks
  const shafts = (eye, dir, far) => { const n = few ? 2 : 5; let sum = float(0); for (let i = 0; i < n; i++) { const d = min(far, 22).mul((i + 0.6) / n), p = eye.add(dir.mul(d)), lie = p.xz.sub(U.sunDir.xz.mul(p.y.sub(u.level).div(max(U.sunDir.y, 0.25)))); sum = sum.add(net(lie, 0.33).mul(exp(max(u.level.sub(p.y), 0).mul(-0.11))).mul(float(1).sub(d.div(24)))); } return sum.div(n); };
  const seen = Fn(([col]) => {
    const p = positionWorld, eye = cameraPosition, v = p.sub(eye), far = length(v).toVar(), dir = v.div(max(far, 1e-4)), deep = max(u.level.sub(p.y), 0), mine = max(u.level.sub(eye.y), 0), c = vec3(col).toVar(); c.mulAssign(min(float(1), u.day.mul(0.55).div(max(max(c.r, max(c.g, c.b)), 1e-3))));      // (the sun's glare does not come down here: its light is scattered by the time it does)
   
    const lit = net(p.xz.sub(U.sunDir.xz.mul(deep.negate().div(max(U.sunDir.y, 0.3)))), few ? 1.0 : 1.05).mul(exp(deep.mul(-0.16))).mul(u.day); c.mulAssign(exp(u.fade.mul(deep).mul(-0.38)).mul(lit.mul(0.80).add(0.88)));
    const T = exp(u.fade.mul(far).negate()); const w = own(dir, mine); c.assign(c.mul(T).add(w.mul(vec3(1).sub(T))));
    c.addAssign(u.tint.mul(shafts(eye, dir, far)).mul(u.sun).mul(u.day).mul(0.34).mul(float(1).sub(exp(far.mul(-0.16)))));
    // what stands out of the water is only to be seen through the window, and is broken there
    const above = smoothstep(0, 0.06, p.y.sub(u.level)); return mix(c, roof(eye, dir), above.mul(few ? 1 : 0.94));
  });
  const wrapped = new Map(); D.over = (fog) => { if (wrapped.has(fog)) return wrapped.get(fog); const w = Fn(() => { const c = vec4(fog).toVar(); If(u.on.greaterThan(0.5), () => { c.assign(vec4(seen(output.rgb), output.a)); }); return c; })(); wrapped.set(fog, w); return w; };
  // the ball the eye is in while it is under: the surface above, the deep below, and nothing of the sky beyond
  const far = Math.min(150, E.three.camera.far * 0.8), m = new THREE.MeshBasicNodeMaterial({ side: THREE.BackSide, depthWrite: true, fog: false }); m.name = 'under water'; m.colorNode = Fn(() => { const dir = normalize(positionWorld.sub(cameraPosition)), c = mix(own(dir, max(u.level.sub(cameraPosition.y), 0)), roof(cameraPosition, normalize(vec3(dir.x, max(dir.y, 0.021), dir.z))), smoothstep(0.02, 0.09, dir.y)); return c.add(u.tint.mul(shafts(cameraPosition, dir, float(22))).mul(u.sun).mul(u.day).mul(0.34)); })();
  const ball = D.ball = new THREE.Mesh(new THREE.SphereGeometry(far, few ? 32 : 48, few ? 20 : 32), m); ball.name = 'under water'; ball.frustumCulled = false; ball.visible = false; ball.renderOrder = -900; ball.userData.unmirrored = true; world.add(ball);
  D.set = (o) => { D.on = !!o.on; u.on.value = D.on ? 1 : 0; ball.visible = D.on; if (!D.on) return; ball.position.copy(E.three.camera.position); u.level.value = o.level; if (o.colour) { const c = o.colour, most = Math.max(c.x, c.y, c.z, 1e-3); u.tint.value.set(c.x / most * 0.34 + 0.01, c.y / most * 0.34 + 0.02, c.z / most * 0.34 + 0.04); } if (o.clear) { const k = 5 / Math.max(2, o.clear), c = u.tint.value, most = Math.max(c.x, c.y, c.z); u.fade.value.set(k * (0.05 + 0.30 * (1 - c.x / most)), k * (0.05 + 0.12 * (1 - c.y / most)), k * (0.05 + 0.12 * (1 - c.z / most))); } if (o.day != null) u.day.value = o.day; };
  D.uniforms = u; D.dispose = () => { world.remove(ball); ball.geometry.dispose(); m.dispose(); wrapped.clear(); D.on = false; }; void scene; return D;
}

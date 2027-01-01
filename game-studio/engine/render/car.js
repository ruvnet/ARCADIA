// How a racing circuit's cars are drawn (race/body.js makes their shape): paint under a clear coat with fine flakes in it, dark glass, rubber, metal, lamps that light and brake lights that come on; and the ghost of a lap, which is light only.
//   createCars(E, { mats, lit, U, cheap }) -> { dress(e, made): the meshes of one car, put on its node; ghost(made) -> { node, show(k) }: the same car as a ghost }
// A car's node: e.mesh its body; e.moving its four wheels, by name, as a modelled car has them (scene.js turns them); e.seat { node, rim, eye }: what is seen from the driver's seat, hidden until somebody sits there.
// mesh.userData.stop: 0..1, how hard it brakes (its red lamps); mesh.userData.rain: 0..1, how wet the paint is.
import * as THREE from 'three/webgpu';
import { Fn, If, abs, attribute, clamp, cameraPosition, dot, float, floor, fract, hash, max, mix, normalGeometry, normalView, normalWorld, positionGeometry, positionViewDirection, positionWorld, pow, round, select, sin, smoothstep, time, uniform, vec2, vec3, vec4, normalize, normalViewGeometry, reflect, mx_noise_float, uv } from 'three/tsl';
import { fromMB } from './geometry.js';

export function createCars(E, { mats, lit, cheap }) {
  const known = new WeakMap(), geo = (mb) => { let g = known.get(mb); if (!g) known.set(mb, g = fromMB(mb)); return g; };      // (cars painted alike share one shape: race/kit.js keeps what it made)
  const aux = attribute('aux', 'float'), vcol = attribute('color', 'vec3'), ofObject = (k, d) => uniform(d).onObjectUpdate(({ object }) => object.userData[k] ?? d);
  let paint = null, light = null, under = null; const canopy = uniform(0);
  // what polished paint shows of a road under trees: the sky only through the gaps between crowns seven metres up, and the dark of the wood to either side. The crowns stay where they are, so the light runs over the car as it drives.
  // It is asked for by the world (look.canopy, 0..1), and is told to the material as how much of the sky each part of it sees, which counts for its clear coat too
  const crowns = Fn(() => {
    const V = normalize(cameraPosition.sub(positionWorld)), R = reflect(V.negate(), normalWorld), up = max(R.y, 0.10), hit = positionWorld.xz.add(R.xz.div(up).mul(6.5)), a = mx_noise_float(hit.mul(0.16)), b = mx_noise_float(hit.mul(0.62).add(17)), leaf = mx_noise_float(hit.mul(2.3).add(5));
    const gap = smoothstep(0.02, 0.20, a.add(b.mul(0.55)).add(leaf.mul(0.28)).add(R.y.mul(0.34)).sub(0.04)), low = smoothstep(0.08, 0.50, R.y.add(b.mul(0.10)));
    const body = clamp(dot(vcol, vec3(0.4, 0.4, 0.4)).mul(4), 0, 1); return mix(mix(float(0.14), float(0.48), body), mix(float(6), float(1.9), body), gap.mul(low));      // (pale and coloured paint keeps more of the plain light of the sky: it is seen by that, black by what it reflects)
  });
  const material = () => {
    if (paint) return paint; const m = new THREE.MeshPhysicalNodeMaterial(), stop = ofObject('stop', 0), rain = ofObject('rain', 0), tint = uniform(new THREE.Vector4()).onObjectUpdate(({ object }, self) => { const t = object.userData.tint; if (t) self.value.copy(t); else self.value.set(0, 0, 0, 0); });
    const code = round(aux.negate()), is = (n) => aux.lessThan(-1.5).and(code.equal(n)), isPaint = is(11), isGlass = is(10), isMetal = is(7), isLamp = aux.lessThanEqual(-1.1).and(aux.greaterThan(-1.5));
    // flakes: each a speck a few millimetres wide that leans its own way, seen only from near by
    const p = positionGeometry, cell = floor(p.mul(420)), one = hash(cell.x.add(cell.y.mul(57)).add(cell.z.mul(113))), near = smoothstep(9, 2.5, positionWorld.distance(cameraPosition)), fleck = smoothstep(0.86, 1, one).mul(near);
    m.colorNode = mix(vcol.mul(select(isPaint, float(1).add(fleck.mul(0.5)), 1)), tint.rgb, tint.a);
    m.metalnessNode = select(isMetal, 1, select(isPaint, float(0.22).add(fleck.mul(0.4)), 0)); m.roughnessNode = select(isPaint, float(0.42).sub(fleck.mul(0.18)), select(isGlass, 0.05, select(isMetal, 0.26, select(is(8), 0.86, select(isLamp, 0.2, 0.72)))));
    m.specularIntensityNode = select(isPaint, 0.35, 1); m.clearcoatNode = select(isPaint, 1, select(isGlass.or(isLamp), 0.7, rain.mul(0.5))); m.clearcoatRoughnessNode = mix(float(0.035), float(0.09), rain);
    // lamps: white ones as bright as they were made; red ones faint until the brakes are on
    const red = vcol.r.greaterThan(vcol.g.mul(3)); m.emissiveNode = select(isLamp, vcol.mul(select(red, mix(float(1.1), float(9), stop), 3.2)), vec3(0)).add(tint.rgb.mul(tint.a).mul(0.4));
    m.aoNode = mix(float(1), crowns(), canopy); m.name = 'car'; return (paint = m);
  };
  const glass = () => {
    if (light) return light; const m = new THREE.MeshBasicNodeMaterial(), k = ofObject('show', 1), edge = pow(float(1).sub(abs(dot(normalView, positionViewDirection))), 2.2), band = smoothstep(0.86, 1, fract(positionGeometry.z.mul(1.5).sub(time.mul(0.55)))).mul(0.25);
    m.colorNode = vec3(0.34, 0.78, 1.0).mul(edge.mul(1.7).add(0.16).add(band)); m.opacityNode = clamp(edge.mul(0.75).add(0.13).add(band), 0, 0.9).mul(k); m.transparent = true; m.depthWrite = false; m.fog = false; m.name = 'ghost'; return (light = m);
  };
  // the dark under a car, where no light gets in: it holds the car to the road where there is no sun to throw a shadow
  const shade = () => {
    if (under) return under; const m = new THREE.MeshBasicNodeMaterial(), q = abs(uv().sub(0.5)).mul(2), edge = (v, a) => smoothstep(1, a, v); m.colorNode = vec3(0.004, 0.005, 0.006); m.opacityNode = edge(q.x, 0.45).mul(edge(q.y, 0.66)).mul(0.80); m.transparent = true; m.depthWrite = false; m.polygonOffset = true; m.polygonOffsetFactor = -2; m.polygonOffsetUnits = -2; m.name = 'car shade'; return (under = m);
  };
  const flat = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  const placed = (part, w, name) => { part.position.fromArray(w.at); part.rotation.order = 'YXZ'; part.name = name; return part; };
  return {
    look(L) { canopy.value = L.canopy || 0; },
    dress(e, made) {
      const mat = cheap ? mats.kit : material(), cast = !e.noShadow; e.shared = true; e.car = true; e.mesh = lit(new THREE.Mesh(geo(made.mesh), mat), cast); e.tris = made.mesh.count / 3; e.node.add(e.mesh); e.mesh.userData.plain = true;
      e.moving = {}; for (const [name, w] of Object.entries(made.moving)) { const part = placed(lit(new THREE.Mesh(geo(w.mesh), mat), cast && !E.LOW), w, name);      // (on a phone the body's shadow is enough)
  e.moving[name] = part; e.tris += w.mesh.count / 3; e.node.add(part); }
      if (!cheap && made.def?.size) { const s = new THREE.Mesh(flat, shade()), [w, , l] = made.def.size; s.scale.set(w * 1.22, 1, l * 1.10); s.position.y = 0.03; s.renderOrder = 1; s.name = 'under'; s.castShadow = s.receiveShadow = false; e.node.add(s); }
      e.turns = true; if (made.cabin) { const C = made.cabin; e.sits = () => { if (e.seat) return e.seat; const node = new THREE.Group(), inside = lit(new THREE.Mesh(geo(C.mesh), mat), false), rim = placed(lit(new THREE.Mesh(geo(C.rim.mesh), mat), false), C.rim, 'rim'); rim.rotation.order = 'XYZ'; rim.rotation.x = C.rim.tilt || 0; node.add(inside, rim); node.visible = false; e.node.add(node); return (e.seat = { node, rim, eye: C.eye, tilt: C.rim.tilt || 0 }); }; }
      return e;
    },
    repaint(e, made) { if (!e.car) return; e.mesh.geometry = geo(made.mesh); for (const [name, w] of Object.entries(made.moving)) if (e.moving[name]) e.moving[name].geometry = geo(w.mesh); if (e.seat && made.cabin) { e.seat.node.children[0].geometry = geo(made.cabin.mesh); e.seat.node.children[1].geometry = geo(made.cabin.rim.mesh); } e.dirty = true; },
    ghost(made) { const node = new THREE.Group(), parts = [new THREE.Mesh(geo(made.mesh), glass()), ...Object.entries(made.moving).map(([name, w]) => placed(new THREE.Mesh(geo(w.mesh), glass()), w, name))]; for (const p of parts) { p.castShadow = false; p.receiveShadow = false; p.renderOrder = 6; } node.add(...parts); node.name = 'ghost'; return { node, wheels: parts.slice(1), show(k) { node.visible = k > 0.01; for (const p of parts) p.userData.show = k; } }; },
  };
}

// The sky and the light that comes from it. One clock (the hour) drives everything: where the sun or the moon stands, what
// colour its light is, the sky dome with its clouds, the stars, the haze, and the light the sky itself throws on the world
// (an environment map made from the dome, remade when the hour moves).
//
//   const sky = createSky(renderer, scene, U);      // U: the shared uniforms (materials.js)
//   sky.update(hour, target, reach, look)            // every frame: target [x, y, z] is what the camera looks at, reach the half-width shadows cover
//   sky.sun (the light), sky.night (0 day .. 1 night), sky.dusk, sky.dir [x, y, z] towards the light
import { THREE, TSL } from './lib.js';
import { SkyMesh } from 'three/addons/objects/SkyMesh.js';
import { Cascades } from './cascades.js';
import { lowSky } from './lowsky.js';
import { createAirSky } from './air.js';
import { createAir, MOST } from './airmodel.js';
import { KINDS, seeping } from './weather.js';
const { Fn, If, float, vec2, vec3, vec4, uniform, mix, smoothstep, fract, floor, sin, cos, dot, min, max, clamp, fwidth, pow, exp, abs, select, length, normalize, positionWorld, cameraPosition, nodeObject, fog, texture, equirectUV, mx_noise_float } = TSL;

const sstep = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const lerp3 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

// Some layers hold things that exist only to throw shadows, and are never in the picture: layer 4 for the sun or a set's key light
// (a set's shadow mesh whole, in one draw; the crowns of trees), and layers 10 and up one for each lantern of a set (only what lies
// within that lantern's reach: render/set.js). A light's shadow camera that has more than the default layer switched on keeps its
// own layers, so each light is given the one meant for it.
export const KEY_SHADOW_ONLY = 4, MOVING_SHADOW = 5, LAMP_LAYER = 10;      // (5: one merged mesh for a figure that is drawn in many: every light that throws shadows looks at it, the picture does not)

export function createSky(renderer, scene, U, o = {}) {
  const S = { night: 0, dusk: 0, dir: [0.5, 0.7, 0.4], gain: o.gain ?? 0.05, envEvery: o.envEvery ?? 0.25, envSize: o.envSize ?? 128 };

  // ---- the dome: three's atmosphere by day, a deep gradient with stars and a moon by night ----
  const dome = new SkyMesh(); dome.scale.setScalar(4000); dome.frustumCulled = false; dome.userData.unmirrored = true; dome.renderOrder = 100;      // (after everything solid: only what is still open is painted. The farthest ranges come after it, and what can be seen through comes after those)
 
  dome.rayleigh.value = 1.3; dome.mieCoefficient.value = 0.0052; dome.mieDirectionalG.value = 0.82;
  dome.cloudCoverage.value = o.clouds ?? 0.38; dome.cloudDensity.value = 0.45; dome.cloudElevation.value = 0.5;
  const moonDir = uniform(new THREE.Vector3(0, 1, 0)), nightU = uniform(0), starsOn = uniform(1);

  // The stars, as on the Kawabe page: three depths of them, the pale river the old stories speak of with lanes of dust in it, and now and then one that falls. The whole sky turns, slowly.
  // One star to a square of the sky at most; px: how wide a pixel is there, so that no star is thinner than one and none of them crawls. few: a phone has two depths, and the river without its own small stars
  const few = !!(o.few || o.cheap), h2 = Fn(([p]) => fract(sin(dot(p, vec2(127.1, 311.7))).mul(43758.5453))), slow = Fn(([p]) => { const i = floor(p).toVar(), f = fract(p).toVar(), u = f.mul(f).mul(f.mul(-2).add(3)), a = (x, y) => h2(i.add(vec2(x, y))); return mix(mix(a(0, 0), a(1, 0), u.x), mix(a(0, 1), a(1, 1), u.x), u.y); });
  const layer = Fn(([q, px, rare, size, seed]) => {
    const c = floor(q).add(seed).toVar(), h = h2(c).toVar(), out = vec3(0).toVar(); If(h.greaterThan(rare), () => {
      const at = vec2(h2(c.add(3.1)), h2(c.add(7.7))).mul(0.7).add(0.15), k = h2(c.add(9.2)), own = size.mul(h2(c.add(1.3)).mul(0.9).add(0.55)).toVar(), r = max(own, px.mul(0.85)).toVar(), core = smoothstep(r.mul(0.25), r, length(fract(q).sub(at))).oneMinus(), twinkle = sin(U.time.mul(h2(c.add(5.9)).mul(3).add(1.1)).add(h.mul(60))).mul(0.28).add(0.72);
      const tint = mix(mix(vec3(0.62, 0.74, 1.0), vec3(1.0, 0.98, 0.95), smoothstep(0, 0.45, k)), vec3(1.0, 0.78, 0.55), smoothstep(0.74, 1, k)); out.assign(tint.mul(core).mul(twinkle).mul(min(own.mul(own).div(r.mul(r)).add(0.16), 1))); });
    return out;
  });
  const starsOf = Fn(([d]) => {
    const flat = d.xz.div(max(d.y, 0).add(0.35)), a = U.time.mul(0.0012), ca = cos(a), sa = sin(a), q = vec2(flat.x.mul(ca).sub(flat.y.mul(sa)), flat.x.mul(sa).add(flat.y.mul(ca))).toVar(), px = clamp(length(fwidth(flat)).mul(0.7), 0.0002, 0.01).toVar(), at = (k, rare, size, seed) => layer(q.mul(k), px.mul(k), float(rare), float(size), float(seed));
    const s = at(17, 0.91, 0.055, 0).mul(3).add(at(41, 0.87, 0.085, 41).mul(1.0)).toVar(); if (!few) s.addAssign(at(93, 0.82, 0.12, 83).mul(0.42));
    const off = dot(d, vec3(0.447, 0.506, -0.737)), cl = slow(q.mul(6).add(2)).mul(0.46).add(slow(q.mul(15).add(4)).mul(0.30)).add(slow(q.mul(39).add(6)).mul(0.24)), river = exp(off.mul(off).mul(-20)).mul(smoothstep(0.22, 0.85, cl)).mul(smoothstep(0.48, 0.68, slow(q.mul(10).add(9))).mul(-0.7).add(1)).toVar();
    s.addAssign(vec3(0.40, 0.45, 0.70).mul(river).mul(0.20)); if (!few) If(river.greaterThan(0.01), () => { s.addAssign(at(140, 0.68, 0.22, 131).mul(river).mul(0.9)); });
    // a falling star: a few in a minute, most minutes
    const n = floor(U.time.div(9)), u = fract(U.time.div(9)).mul(11); If(u.lessThan(1).and(h2(vec2(n, 3)).greaterThan(0.35)), () => {
      const way = normalize(vec2(h2(vec2(n, 11)), h2(vec2(n, 13))).sub(0.5).add(vec2(0.001, 0))).toVar(), head = vec2(h2(vec2(n, 5)), h2(vec2(n, 7))).sub(0.5).mul(1.7).add(way.mul(u).mul(0.65)), rel = q.sub(head).toVar(), along = clamp(dot(rel, way.negate()), 0, 0.24).toVar();
      s.addAssign(vec3(0.85, 0.92, 1.0).mul(smoothstep(0, max(px.mul(1.4), 0.006), length(rel.add(way.mul(along)))).oneMinus()).mul(along.div(0.24).oneMinus()).mul(sin(u.mul(Math.PI))).mul(3.5)); });
    return s;
  });
  const clockGain = uniform(o.gain ?? 0.05);      // (the clock's own sky, always the same: S.gain is what the air of this hour asks for, and a shader that reads it is made for that hour only)
  const nightSky = Fn(() => {
    const d = normalize(positionWorld.sub(cameraPosition)), up = smoothstep(-0.02, 0.6, d.y);
    const base = mix(vec3(0.012, 0.018, 0.04), vec3(0.002, 0.004, 0.014), up);
    const star = starsOf(d).mul(smoothstep(0.0, 0.16, d.y)).mul(starsOn);
    const md = dot(d, moonDir), moon = smoothstep(0.99955, 0.9997, md).mul(1.6).add(pow(max(md, 0), 220).mul(0.08));
    return base.add(star).add(vec3(0.85, 0.9, 1.0).mul(moon));
  });
  // the hour after the sun is low: a band of fire along the horizon, strongest where the sun went, violet above
  const duskU = uniform(0), sunFlat = uniform(new THREE.Vector3(1, 0, 0));
  const duskSky = Fn(() => {
    const d = normalize(positionWorld.sub(cameraPosition)), flat = normalize(vec3(d.x, 0, d.z)), toward = pow(max(dot(flat, sunFlat), 0), 1.6).mul(0.75).add(0.25), up = smoothstep(-0.05, 0.5, d.y);
    return mix(mix(vec3(1.0, 0.36, 0.10), vec3(0.95, 0.52, 0.42), smoothstep(0, 0.18, d.y)), vec3(0.10, 0.10, 0.26), up).mul(toward);
  });
  // near the horizon, and everywhere below it, the sky takes the colour of the haze: far ground and sky then meet without a seam
  const fogColor = uniform(new THREE.Color(0.6, 0.7, 0.75)), fogDensity = uniform(0.0058), hazeBand = uniform(1), hazeRise = uniform(-22);      // (hazeRise: how soon the haze at the sky's foot thins out upwards; look.hazeHigh has it stand higher, as in a wooded gorge)
  // Thick fog is a lid as well as a wall: a layer of it some ninety metres deep, which hides the sky by as much as the look upwards is slanted. (Thin fog,
  // up to 0.012, leaves the sky as it is: without this trees stood white against a deep blue sky.)
  const lid = (d) => { const k = fogDensity.sub(0.012).max(0).mul(90).div(max(d.y, 0.05)); return float(1).sub(exp(k.mul(k).negate())); }, through = (y, fog) => Math.exp(-((Math.max(0, fog - 0.012) * 90 / Math.max(0.17, y)) ** 2));
  const lost = (d) => max(exp(max(d.y, 0).mul(hazeRise)).mul(hazeBand).mul(smoothstep(0.0, 0.0025, fogDensity)), lid(d));
  // (stars and the hour's fire are worked out only while there are any)
  const domeColor = (node, stars) => Fn(() => {
    const d = normalize(positionWorld.sub(cameraPosition)), c = nodeObject(node).rgb.mul(clockGain).mul(float(1).sub(nightU.mul(0.985))).toVar();
    If(duskU.greaterThan(0.0005), () => { c.addAssign(duskSky().mul(duskU)); }); if (!stars) c.addAssign(vec3(0.004, 0.007, 0.018).mul(nightU)); else If(nightU.greaterThan(0.0005), () => { c.addAssign(nightSky().mul(nightU)); });
    return vec4(mix(c, fogColor, lost(d)), 1);
  })();
  // ---- haze: thicker with distance, and lying low; it drifts. How much of a point at p is hidden by it ----
  // fogDensity: the even part (as before: it closes in with the square of the distance, so what is near stays clear);
  // mist: the low part's density at the height mistBase, thinning to a third every mistTop metres above it.
  const mist = uniform(0), mistTop = uniform(3), mistBase = uniform(0), mistDrift = uniform(0), mistGrain = uniform(0.19),      // (mistGrain: one over the size of its billows, in metres)
     fogMax = uniform(1), fogSun = uniform(new THREE.Color(0, 0, 0)), sunU = uniform(new THREE.Vector3(0, 1, 0));
  const hazeOf = (low) => Fn(([p]) => {
    const v = p.sub(cameraPosition), D = length(v), even = fogDensity.mul(D);
    if (!low) return float(1).sub(exp(even.mul(even).negate())).mul(fogMax);
    // the low part, summed along the line of sight (the exact sum of a density that falls off with height)
    const t = v.y.div(mistTop), ts = select(abs(t).lessThan(0.001), float(0.001), t), sum = mist.mul(exp(cameraPosition.y.sub(mistBase).div(mistTop).negate())).mul(D).mul(float(1).sub(exp(ts.negate())).div(ts));
    if (o.cheap) return float(1).sub(exp(even.mul(even).add(sum.max(0)).negate())).mul(fogMax);      // (a processor draws it: the mist lies still, and is not worked out as noise at every pixel)
    const q = p.mul(mistGrain).add(vec3(U.time.mul(0.045), U.time.mul(0.012), U.time.mul(0.03))), drift = mx_noise_float(q).mul(0.65).add(mx_noise_float(q.mul(2.7).add(11)).mul(0.35));
    return float(1).sub(exp(even.mul(even).add(sum.mul(drift.mul(mistDrift).add(1)).max(0)).negate())).mul(fogMax);
  });
  const hazeEven = hazeOf(false), hazeAt = hazeOf(true);       // (a world without mist does not pay for its drifting)
  const lowMist = (p) => { const v = p.sub(cameraPosition), t = v.y.div(mistTop).clamp(-60, 60), ts = select(abs(t).lessThan(0.001), float(0.001), t); return mist.mul(exp(cameraPosition.y.sub(mistBase).div(mistTop).negate())).mul(length(v)).mul(float(1).sub(exp(ts.negate())).div(ts)).max(0); };      // (the low part again, lying still: for a line of sight that has no end, and for clouds)
  // the haze's own colour: the sky's light scattered in it, brighter looking towards the sun
  const hazeColor = Fn(([d]) => fogColor.add(fogSun.mul(pow(max(dot(d, sunU), 0), 5))));
  S.air = { hides: (p) => hazeAt(p), colour: (d) => hazeColor(d) };      // (for specks, which work it out once a corner: render/particles.js)
  // ---- the dome when the sky is a picture (a set's own sky: render/set.js) ----
  const skyTex = texture(new THREE.Texture()), skyGain = uniform(1);
  const pictureSky = Fn(() => {
    const d = normalize(positionWorld.sub(cameraPosition)), c = skyTex.sample(equirectUV(d)).rgb.mul(skyGain);
    return vec4(mix(c, hazeColor(d), hazeAt(cameraPosition.add(d.mul(260)))), 1);
  });
  // On a processor the clock's sky is two colours, the horizon's and the zenith's, set by the hour: the atmosphere and its clouds
  // are a long sum at every pixel of sky, and a processor has better things to do.
  const zenith = uniform(new THREE.Color(0.10, 0.26, 0.62)), horizon = uniform(new THREE.Color(0.45, 0.60, 0.78));
  const plainSky = Fn(() => { const d = normalize(positionWorld.sub(cameraPosition)); return vec4(mix(mix(horizon, zenith, smoothstep(-0.02, 0.55, d.y)), fogColor, lost(d)), 1); });
  const dayOf = (m) => (o.low ? lowSky(m) : m.skyNode ?? m.material.colorNode), clockSky = o.cheap ? plainSky() : domeColor(dayOf(dome), true);      // (the add-on names its colour skyNode from r188; before that it is only on the material)
  dome.material.colorNode = clockSky;
  scene.add(dome);

  // ---- far ranges: four rounds of ridge standing on the horizon beyond everything, each paler than the one in front of it.
  // They are shapes, not country: they go where the eye goes, the way the dome does, and nothing can be walked to. look.ranges
  // is how tall they stand (0: none). Each round's top is a sum of a few waves, the same every time for a given round.
  const rangesU = uniform(0), rangesGone = uniform(0), ranges = new THREE.Group(); ranges.visible = false; scene.add(ranges);
  { const ROUNDS = [[0.96, 9.5, 0.60, 1.9], [0.93, 8.4, 0.46, 4.3], [0.90, 7.0, 0.33, 2.6], [0.87, 5.4, 0.22, 0.7]], N = 720;      // how far (as a share of how far the camera sees), how high its tallest stands (degrees), how far gone into the haze, its own phase
    ROUNDS.forEach(([far, deg, pale, ph], i) => {
      const pos = new Float32Array((N + 1) * 2 * 3), up = new Float32Array((N + 1) * 2), idx = [];
      for (let k = 0; k <= N; k++) { const a = k / N * Math.PI * 2, wave = (f, am, p) => am * Math.abs(Math.sin(a * f + p)) ** 1.7;
        const h = (wave(3, 1, ph) + wave(7, 0.55, ph * 2.3) + wave(13, 0.3, ph * 0.7 + 1) + wave(29, 0.16, ph + 4) + wave(61, 0.07, ph * 3)) / 1.55, tall = Math.tan(deg * Math.PI / 180) * far * (0.18 + 0.82 * h);
        pos.set([Math.cos(a) * far, tall, Math.sin(a) * far, Math.cos(a) * far, -0.5 * far, Math.sin(a) * far], k * 6); up[k * 2] = 1; up[k * 2 + 1] = 0; if (k < N) idx.push(k * 2, k * 2 + 1, k * 2 + 2, k * 2 + 1, k * 2 + 3, k * 2 + 2); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('up', new THREE.BufferAttribute(up, 1)); g.setIndex(idx);
      const m = new THREE.MeshBasicNodeMaterial(); m.fog = false; m.depthWrite = false; m.side = THREE.DoubleSide; m.name = 'ranges';
      const d = normalize(positionWorld.sub(cameraPosition)), top = TSL.attribute('up', 'float');
      // its own colour is the haze's, cooler and darker; it goes over to the haze by how far off it is, and altogether at its foot
      m.userData.paint = (haze, own) => { const body = mix(own.mul(vec3(0.27, 0.40, 0.60)), haze, float(pale)); m.colorNode = mix(haze, body, smoothstep(0, 0.5, top).mul(0.85).add(0.15).mul(rangesGone.oneMinus())); m.needsUpdate = true; }; m.userData.paint(hazeColor(d), fogColor);
      m.positionNode = TSL.positionLocal.mul(vec3(1, mix(float(1), rangesU, top), 1));      // (only the tops rise and fall with the setting)
      const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.userData.unmirrored = true; mesh.renderOrder = 101 + i * 0.1; ranges.add(mesh); }); }
  S.ranges = ranges;

  // ---- the light: the sun by day, the moon by night; one light, so one set of shadows ----
  const casters = o.casters || new Set();      // every light whose shadow is drawn: the engine has each drawn once a frame, however many passes ask
  const sun = new THREE.DirectionalLight(0xffffff, 3); sun.castShadow = true; scene.add(sun); scene.add(sun.target); casters.add(sun);
  const size = o.shadowSize ?? 2048; sun.shadow.mapSize.set(size, size); sun.shadow.camera.near = 1; sun.shadow.camera.far = 120; sun.shadow.camera.layers.enable(KEY_SHADOW_ONLY); sun.shadow.camera.layers.enable(MOVING_SHADOW);
  // Shadows one of two ways, chosen once: a single map that follows what the camera looks at (cheap; reaches about 60 m), or
  // cascades: several maps laid along the view, fine near the eye and coarse far off, so a race track or a coastline is shadowed
  // to the distance. o.cascades: how many (0 = the single map).
  // A phone's soft edge of a shadow: three looks in a triangle that lies the same everywhere, each of them four texels blended by the card. (The usual five are turned by
  // another angle at every pixel, a sine and a cosine a look, for everything that light falls on: on a blade of grass there is nothing else to look up.)
  const threeLooks = Fn(({ depthTexture, shadowCoord, shadow, depthLayer }) => { const r = 1.15 / shadow.mapSize.x, look = (x, y) => { let d = texture(depthTexture, shadowCoord.xy.add(vec2(x * r, y * r))); if (depthTexture.isArrayTexture) d = d.depth(depthLayer); return d.compare(shadowCoord.z); }; return look(0, -1).add(look(0.866, 0.5)).add(look(-0.866, 0.5)).div(3); });
  if (o.low) sun.shadow.filterNode = threeLooks;
  const csm = o.cascades ? new Cascades(sun, { cascades: o.cascades, maxFar: o.shadowFar ?? 220, mode: 'practical', lightMargin: 160 }) : null;
  if (csm) { csm.fade = true; sun.shadow.shadowNode = csm; S.csm = csm; sun.shadow.camera.far = 700; sun.shadow.bias = -0.00012; sun.shadow.normalBias = 0.03; sun.shadow.radius = 2.2; }      // each cascade's light stands 160 m back from what it covers, so its map must see that far and on through the scene; the cascades copy these settings when first drawn
  // a floor under the darkness, so a night scene can still be read: a faint light from above and below
  const fill = new THREE.HemisphereLight(0xffffff, 0x444444, 0); scene.add(fill);
  // a light somebody carries (the wayfarer's lantern)
  const lamp = new THREE.PointLight(0xffaa55, 0, 9, 2); lamp.castShadow = false; scene.add(lamp);
  Object.assign(S, { dome, sun, fill, lamp, hazeBand });      // (hazeBand: how thick the haze stands at the sky's foot; a sea to the horizon sets it: land/water.js)
  // A set's key light is a light of its own: one shadow map laid over the whole set (ADR-001: one shadowed directional light), whatever
  // the clock's sun does about cascades. Only one of the two is ever lit.
  let key = null;
  const keyLight = () => { if (!key) { key = new THREE.DirectionalLight(0xffffff, 0); key.castShadow = true; key.shadow.mapSize.set(size, size); if (o.low) key.shadow.filterNode = threeLooks; key.shadow.camera.near = 1; key.shadow.camera.far = 140; key.shadow.camera.layers.enable(KEY_SHADOW_ONLY); key.shadow.camera.layers.enable(MOVING_SHADOW); key.visible = false; scene.add(key); scene.add(key.target); casters.add(key); } return key; };

  // ---- haze ----
  const toPoint = normalize(positionWorld.sub(cameraPosition)), evenFog = fog(hazeColor(toPoint), hazeEven(positionWorld)), mistFog = fog(hazeColor(toPoint), hazeAt(positionWorld));
  scene.fogNode = evenFog;

  // ---- the sky as a light: an environment map of the dome without its sun (the sun is a light of its own) ----
  const pmrem = new THREE.PMREMGenerator(renderer), envScene = new THREE.Scene(), envDome = new SkyMesh(); envDome.scale.setScalar(100);
  for (const k of ['rayleigh', 'mieCoefficient', 'mieDirectionalG', 'cloudCoverage', 'cloudDensity', 'cloudElevation']) envDome[k].value = dome[k].value;
  envDome.showSunDisc.value = 0; envDome.cloudSpeed.value = 0;
  const clockEnv = domeColor(dayOf(envDome), false); envDome.material.colorNode = clockEnv;
  envScene.add(envDome);
  let envRT = null, envAt = -1e9, envSun = new THREE.Vector3(0, -2, 0);
  const remakeEnv = (true3) => {
    if (o.cheap) { envSun.copy(true3); envAt = performance.now(); return; }      // (no picture of the sky is made to light by: `fill` stands in for it, below)
    envDome.sunPosition.value.copy(true3);
    envRT = pmrem.fromScene(envScene, 0, 0.1, 500, { size: S.envSize, renderTarget: envRT });      // (into the same picture again: a new one makes three build every shader of the world anew, each time the sun has moved a little)
    scene.environment = envRT.texture; envSun.copy(true3); envAt = performance.now();
  };

  // There is a picture of the sky from the start, before the first world and the first frame: a material that is made while there is none would be without its light for good
  // (a tree's trunk, black). It is taken again as soon as the hour is known, into the same picture.
  if (!o.cheap) { remakeEnv(new THREE.Vector3(0.45, 0.72, -0.45).normalize()); envAt = -1e9; envSun.set(0, -2, 0); }

  const v = new THREE.Vector3();
  let rigged = null;
  // the haze, whoever sets the light: look = { fog, mist, mistTop, mistBase, mistDrift, fogMax }
  const haze = (look) => {
    // how much of the sky is cloud (the sky's own light is made again when it changes; while a season or the weather is turning, no more often than that is done anyway). The painted ones go as those with depth come
    { const C = look.cloud, up = C ? (C.over || C.empty ? S.come || 0 : 1) : 0, c = (look.clouds ?? (o.clouds ?? 0.38)) * (1 - up); if (dome.cloudCoverage.value !== c) { dome.cloudCoverage.value = c; envDome.cloudCoverage.value = c; if (!look.turning) envAt = -1e9; envSun.set(0, -2, 0); } }
    S.fog = fogDensity.value = look.fog ?? 0.0058; hazeRise.value = -22 * Math.pow(0.055, look.hazeHigh || 0); mist.value = look.mist ?? 0; mistTop.value = Math.max(0.2, look.mistTop ?? 3); mistBase.value = look.mistBase ?? 0; mistGrain.value = 1 / Math.max(1, look.mistWide ?? 5.3); mistDrift.value = look.mistDrift ?? 0; fogMax.value = look.fogMax ?? 1;
    let want = aired && air ? (mist.value > 0 ? air.mistFog : air.fog) : mist.value > 0 ? mistFog : evenFog; if (S.below) want = S.below.over(want); if (scene.fogNode !== want) scene.fogNode = want;
  };
  // ---- a world lit by its own air (look.sky 'air'; render/air.js): the same hour, the same sun, and everything else taken from how
  // its light comes through the air. Made when a world first asks for it; its pictures are let go when no world does. ----
  let air = null, aired = false, numbers = null, numbersFor = '';
  const starry = uniform(0), airHaze = { even: hazeEven, mist: hazeAt, lid, rise: hazeRise, band: hazeBand.mul(smoothstep(0.0, 0.0025, fogDensity)), land: (p) => { const e = fogDensity.mul(length(p.sub(cameraPosition))).min(8); return float(1).sub(exp(e.mul(e).add(lowMist(p)).negate())).mul(fogMax); }, sky: (d) => float(1).sub(exp(lowMist(cameraPosition.add(d.mul(6e4))).negate())).mul(fogMax) };
  function setAir(on) {
    if (on === aired) return; aired = on; envAt = -1e9; envSun.set(0, -2, 0); if (o.cheap) return;
    if (on && !air) air = createAirSky(renderer, { nightSky, night: starry, haze: airHaze, small: (o.envSize ?? 128) <= 64 }); if (!on) air?.free();
    if (!on) dome.position.set(0, 0, 0); envCloudy = false;
    dome.material.colorNode = on ? air.dome : clockSky; dome.material.needsUpdate = true; envDome.material.colorNode = on ? air.env : clockEnv; envDome.material.needsUpdate = true;
    for (const r of ranges.children) { const d = normalize(positionWorld.sub(cameraPosition)); r.material.userData.paint(on ? air.edge(d) : hazeColor(d), on ? air.edge(d) : fogColor); }
  }
  // the hour's light through this air: the sunlight on the ground, how far the picture is opened for it, the haze's colour in numbers
  function airLight(look, el, moon) {
    const k = look.air, low = Math.max(0, -el), night = sstep(0.02, 0.3, low); S.exposure = moon || el < 0 ? 2.5 - sstep(0, 0.3, low) : 1 + 1.5 * (1 - sstep(0.1, 0.75, el)); starry.value = night;
    let D, gain; const at = { sun: [v.x, v.y, v.z], eye: S.eye || [0, 2, 0], shown: S.exposure, land: look.beyond?.color, floor: look.beyond?.floor, rim: look.beyond?.rim, wet: look.beyond?.wet, sea: look.beyond?.sea, night };
    if (air) { D = air.update(k, at); gain = air.gain; if (air.fresh) { air.fresh = false; envAt = Math.min(envAt, performance.now() - S.envEvery * 1000); if (air.changed) { air.changed = false; envSun.set(0, -2, 0); } } }
    else { const key = JSON.stringify(k); if (key !== numbersFor) { numbers = createAir(k); numbersFor = key; } D = numbers.day(v.y, Math.max(1, at.eye[1])); gain = Math.min(MOST, D.lift / S.exposure); }      // (a processor draws the picture: the numbers alone)
    if (!moon) { const m = Math.max(D.sun[0], D.sun[1], D.sun[2], 1e-6); sun.color.setRGB(D.sun[0] / m, D.sun[1] / m, D.sun[2] / m); sun.intensity = m * gain; }
    const dim = 1 - night, h = D.horizon, b = look.hazeLight ?? 1; fogColor.value.setRGB(h[0] * gain * b + 0.006 * night, h[1] * gain * b + 0.010 * night, h[2] * gain * b + 0.026 * night); { const g = gain * dim; fogSun.value.setRGB(Math.max(0, D.toward[0] - h[0]) * g, Math.max(0, D.toward[1] - h[1]) * g, Math.max(0, D.toward[2] - h[2]) * g); }
    if (o.cheap) { const a = D.above, z = a, L = at.land || [0.07, 0.12, 0.035], up = Math.max(0, v.y); zenith.value.setRGB(z[0] * gain + 0.002 * night, z[1] * gain + 0.004 * night, z[2] * gain + 0.014 * night); horizon.value.copy(fogColor.value);      // (the plain dome's two colours, and the light from above and below, by the same numbers. It has its upper colour from a third of the way up, where the sky is about as bright as it is on the whole)
      fill.color.setRGB(a[0] * gain * 1.4, a[1] * gain * 1.4, a[2] * gain * 1.4); fill.groundColor.setRGB(...[0, 1, 2].map((i) => L[i] * (D.sun[i] * up / Math.PI + a[i]) * gain)); fill.intensity = Math.PI; if (night > 0) { fill.color.r += 0.035 * night; fill.color.g += 0.047 * night; fill.color.b += 0.088 * night; } }
    S.hour = D; S.gain = gain; return D;
  }
  // ---- clouds with depth (render/clouds.js) ----
  // What lies between the eye and a cloud, by whichever sky there is: how much of it comes through the air, the colour of the air at the
  // horizon, and how far it is lost in the world's own fog and mist (as the dome behind it is)
  const veiled = (d, p) => { const y = abs(d.y), D = length(p.sub(cameraPosition)), e = fogDensity.mul(D).min(8), fog = max(exp(y.mul(hazeRise)).mul(airHaze.band).mul(float(1).sub(exp(e.mul(e).negate()))), lid(d)), brim = max(exp(y.mul(-260)).mul(smoothstep(6000, 30000, D)), smoothstep(16000, 46000, D).mul(0.92)); return float(1).sub(float(1).sub(max(fog, brim)).mul(exp(lowMist(p).negate()))); };      // (brim: along the very horizon what is far off goes over into the air, as the land does there: render/air.js; and so does, all the way, what is so far that a cloud is finer than the rays that look for it)
  const clockAir = { clear: (a, b, D) => exp(D.mul(vec3(1.6e-5, 2.2e-5, 3.2e-5)).negate()), edge: (d) => mix(hazeColor(d), veilColor, veil), veil: veiled }; clockAir.before = clockAir.edge; let airAir = null;
  const veil = uniform(0), veilColor = uniform(new THREE.Vector3(0.3, 0.3, 0.3)); let cloudyEnv = null, envCloudy = false, wasShut = 0;
  // The hour's light as a cloud meets it, and what a closed sky does to everything under it: S.shut (0..1, set by the engine) is how much of
  // the sky is shut off. Its underside is lit by what gets through; the air below takes its colour; and the eye opens a little for it.
  function underCloud(look, moon) {
    const on = !!look.cloud, C = on && look.cloud.over && S.ceiling ? { ...S.ceiling, shadow: look.cloud.shadow } : look.cloud, shut = on ? S.shut || 0 : 0;      // (S.ceiling: what is up there now, where clouds come and go: render/clouds.js)
    if (!o.cheap && on !== envCloudy) { envCloudy = on; envDome.material.colorNode = on && !aired ? (cloudyEnv ||= vec4(mix(clockEnv.rgb, veilColor, veil.mul(0.92)), 1)) : aired ? air.env : clockEnv; envDome.material.needsUpdate = true; envAt = -1e9; envSun.set(0, -2, 0); }
    if (air && aired) { const want = on && S.clouds && C.shadow > 0 ? air.domeUnder(S.clouds.shadeAt) : air.dome; if (dome.material.colorNode !== want) { dome.material.colorNode = want; dome.material.needsUpdate = true; } air.u.open.value = on ? 1 - shut * C.shadow : 1; }      // (the land beyond the world lies under the same clouds)
    if (!on) { veil.value = 0; if (air) air.u.veil.value = 0; S.cloudLight = null; if (wasShut) { wasShut = 0; envSun.set(0, -2, 0); } return; }
    const sc = sun.color, k = sun.intensity, here = [sc.r * k, sc.g * k, sc.b * k], night = S.night, up = Math.max(0, S.dir[1]), L = look.beyond?.color || [0.07, 0.12, 0.035], at = (h) => (air ? air.model : numbers).sunAt(v.y, h).map((c) => c * S.gain);
    let low = here, top = here, sheet = here, above, dir = [v.x, v.y, v.z];
    if (aired) { above = S.hour.above.map((c, i) => c * S.gain + [0.006, 0.009, 0.020][i] * night); if (!moon) { low = at(C.base); top = at(C.base + C.thickness * 0.9); sheet = at(7200); } }
    else { const b = 1 - night, f = fogColor.value; above = [f.r * 0.42 + 0.01 * night, f.g * 0.55 + 0.014 * night, f.b * 0.78 + 0.028 * night]; if (!moon && v.y < 0.02) { const g = Math.max(0, Math.min(1, (v.y + 0.09) / 0.11)) * b; low = [1.5 * g, 0.5 * g, 0.2 * g]; top = [2.0 * g, 0.7 * g, 0.32 * g]; sheet = [2.6 * g, 1.0 * g, 0.55 * g]; } }
    if (moon) dir = S.dir;
    // (the shade in a cloud is not as blue as the sky that lights it: white light that has wandered through it and its neighbours is in it too)
    const grey0 = above[0] * 0.2126 + above[1] * 0.7152 + above[2] * 0.0722, aloft = above.map((c) => c + (grey0 - c) * 0.5);
    const late = aired && !moon ? 1 - sstep(-0.05, 0.1, v.y) : 0, beside = [fogColor.value.r, fogColor.value.g, fogColor.value.b].map((h, i) => { const c = late ? h + (S.hour.low[i] * S.gain + [0.006, 0.010, 0.026][i] * night - h) * late : h; return c + ((c * 0.3 + above[i] * 0.5) - c) * shut; });      // (late: once the sun is down only a narrow band of the horizon is red, and what lights a cloud from the side is the sky a little higher up)
    const land = L.map((a, i) => a * (here[i] * up / Math.PI * (1 - shut * 0.85) + above[i])), grey = land[0] * 0.3 + land[1] * 0.6 + land[2] * 0.1, K = KINDS[C.kind] || KINDS.fair, seep = seeping(K.thick * C.density * C.thickness * 0.21), under = [0, 1, 2].map((i) => 1.2 * ((low[i] * Math.max(0, dir[1]) / Math.PI + aloft[i]) * seep + aloft[i] * 0.03 + (land[i] * 0.35 + grey * 0.65 + beside[i] * (0.08 + 0.25 * K.ragged)) * 0.52) + low[i] * (0.002 + 0.04 * seep));      // (under: what the ceiling looks like from below on the whole, as render/clouds.js lights it)
    const w = shut * shut * (3 - 2 * shut), lum = (c) => c[0] * 0.2126 + c[1] * 0.7152 + c[2] * 0.0722, open = lum(here) * up + Math.PI * lum(above), now = lum(here) * up * (1 - shut * C.shadow) + Math.PI * (lum(above) * (1 - shut) + lum(under) * shut), eye = Math.max(1, Math.min(2.4, (open / Math.max(1e-5, now)) ** 0.42));
    veil.value = w * 0.9; veilColor.value.set(under[0], under[1], under[2]); if (air) { air.u.veil.value = w * 0.9; air.u.veilColor.value.copy(veilColor.value); }
    S.exposure *= eye; { const f = fogColor.value, g = w * 0.9; f.setRGB(f.r + (under[0] - f.r) * g, f.g + (under[1] - f.g) * g, f.b + (under[2] - f.b) * g); fogSun.value.multiplyScalar(1 - g); }
    // (where no clouds are drawn, a processor's picture or the plainest tier: the sun is dimmer by as much as they would cover, and the plain dome goes grey)
    if (o.cheap || S.flat) { sun.intensity *= 1 - shut * C.shadow * 0.9; if (o.cheap) for (const c of [zenith.value, horizon.value]) c.setRGB(c.r + (under[0] - c.r) * shut, c.g + (under[1] - c.g) * shut, c.b + (under[2] - c.b) * shut); }
    { const mark = shut + lum(under) * w * 3; if (Math.abs(mark - wasShut) > 0.015) { wasShut = mark; envSun.set(0, -2, 0); } }      // (the light of the sky is made again when what hangs over it has changed)
    S.cloudLight = { shade: C.shadow, sun: dir, key: S.dir, sunLow: low, sunTop: top, sunSheet: sheet, above: aloft, below: land, beside };
  }
  // The look with only what may be drawn of it (engine.js: E.may): the rest as if the world had never asked for it
  const allowed = (look) => { const m = S.may; return !m || (m.air && m.clouds && m.cloudShade) ? look : { ...look, air: m.air ? look.air : null, cloud: !m.clouds || !look.cloud ? null : m.cloudShade ? look.cloud : { ...look.cloud, shadow: 0 } }; };
  // what the air is to a cloud just now (a different node by which sky there is: the pipeline builds the clouds again when it changes)
  Object.defineProperty(S, 'distance', { get: () => (aired && air ? (airAir ||= { clear: air.clear, edge: air.edge, before: air.before, veil: veiled }) : clockAir) });
  // A fixed light in place of the clock: the sky a set was lit by, its key, its exposure (render/set.js: rig). null hands the sky back to the clock.
  function setRig(rig) {
    if (rig === rigged) return; rigged = rig;
    if (rig) { setAir(false); skyTex.value = rig.env; scene.environment = o.cheap ? null : rig.env; dome.material.colorNode = pictureSky(); keyLight().visible = true; sun.visible = false; S.sun = key; }
    else { dome.material.colorNode = clockSky; if (envRT) scene.environment = envRT.texture; envAt = -1e9; envSun.set(0, -2, 0); if (key) key.visible = false; sun.visible = true; S.sun = sun; }
    dome.material.needsUpdate = true;
  }
  S.update = (hour, target, reach, look = {}, rig = null) => {
    look = allowed(look); setRig(rig); if (!rig) setAir(!!look.air);
    { const e = S.eye || target; if (Math.max(Math.abs(e[0]), Math.abs(e[2])) > 900) dome.position.set(e[0], 0, e[2]); else dome.position.set(0, 0, 0); }      // (the dome reaches 2 km: in a country that goes on for longer it goes along)
    // (clouds with depth hang behind them and over them, not before them: so they say how far off they are. And falling rain or snow hides them: rangesGone, by the fog that comes with it)
    { const on = (look.ranges || 0) > 0; ranges.visible = on; if (on) { const f = (S.gone || 0) * 900; rangesGone.value = 1 - Math.exp(-f * f); for (const r of ranges.children) r.material.depthWrite = !!look.cloud; } if (on) { const far = S.far || 900, e = S.eye || target; rangesU.value = look.ranges; ranges.scale.set(far, far, far); ranges.position.set(e[0], Math.min(e[1], target[1]) - 0.03 * far, e[2]); } }
    if (rig) {
      const d = rig.sunDir, l = Math.hypot(d[0], d[1], d[2]) || 1, key = look.keyGain ?? 1, env = rig.envIntensity * (look.envGain ?? 1); S.dir = [d[0] / l, d[1] / l, d[2] / l]; S.night = rig.night || 0; S.dusk = 0; S.exposure = rig.exposure ?? 1;
      const K = S.sun; K.color.setRGB(rig.sunColor[0], rig.sunColor[1], rig.sunColor[2]); K.intensity = rig.sunIntensity * key; sunU.value.set(S.dir[0], S.dir[1], S.dir[2]);
      // shadows: one map laid over the whole set, so they do not swim as the camera moves
      // (out in the open it goes along with whoever is followed, a metre at a time)
      const c = rig.shadowCenter || target.map(Math.round), r = rig.shadowReach || reach, cam = K.shadow.camera;
      K.position.set(c[0] + S.dir[0] * 60, c[1] + S.dir[1] * 60, c[2] + S.dir[2] * 60); K.target.position.set(c[0], c[1], c[2]);
      if (cam.right !== r) { cam.left = -r; cam.right = r; cam.top = r; cam.bottom = -r; cam.updateProjectionMatrix(); } K.shadow.bias = -0.00012 * (r / 12); K.shadow.normalBias = 0.012 + r * 0.0012; K.shadow.radius = 2.2;
      fill.intensity = 0; scene.environmentIntensity = env; skyGain.value = env * (rig.skyGain ?? 1);
      const f = rig.fogColor || [0.26, 0.30, 0.36], g = rig.fogSun || [0, 0, 0]; fogColor.value.setRGB(f[0] * env / rig.envIntensity, f[1] * env / rig.envIntensity, f[2] * env / rig.envIntensity); fogSun.value.setRGB(g[0] * key, g[1] * key, g[2] * key); haze(look);
      return;
    }
    // the day, as Kawabe has it: the sun climbs and sets, then the moon takes over
    const el = Math.sin((hour - 6) / 12 * Math.PI), az = (hour - 6) / 12 * Math.PI, moon = el < -0.1;
    const dayL = sstep(-0.1, 0.22, el), nightL = sstep(0.1, 0.32, -el), warm = Math.exp(-(((el - 0.05) / 0.3) ** 2)), amb = sstep(-0.3, 0.15, el), glow = 1 - sstep(-0.05, 0.3, el), sunset = Math.exp(-(((el - 0.02) / 0.17) ** 2));      // warm: the light yellows through the afternoon; sunset: the sky itself catches fire, only near the horizon
    S.night = 1 - amb; S.dusk = glow;
    // the eye (and any camera) opens up as the light goes: a low sun gives less light to the ground, the moon far less
    S.exposure = moon ? 1.5 : 1 + 1.5 * (1 - sstep(0.1, 0.75, el));
    // the sun crosses to the far side of the usual view (z < 0), so by day things are lit from behind and to the side and their shadows fall towards the eye: depth reads at a glance
    const d = moon ? [-Math.cos(az) * 0.6, Math.max(0.4, -el * 0.8), -0.5] : [Math.cos(az) * 0.8, Math.max(0.17, el * 0.85), -0.45], l = Math.hypot(d[0], d[1], d[2]); S.dir = [d[0] / l, d[1] / l, d[2] / l];
    // the light keeps a little height so shadows never run to the horizon; the disc in the sky goes where the sun really is
    v.set(Math.cos(az) * 0.8, el * 0.85, -0.45).normalize(); dome.sunPosition.value.copy(v); sunFlat.value.set(v.x, 0, v.z).normalize(); duskU.value = sunset * 0.6 * (1 - sstep(0.35, 0.9, S.night)); moonDir.value.set(-Math.cos(az) * 0.6, Math.max(0.4, -el * 0.8), -0.5).normalize(); nightU.value = S.night;
    const c = moon ? [0.50, 0.64, 1.0] : lerp3([1.0, 0.95, 0.84], [1.0, 0.52, 0.24], warm), k = moon ? 0.5 * nightL : 3.3 * dayL;
    sun.color.setRGB(c[0], c[1], c[2]); sun.intensity = k;
    sun.position.set(target[0] + S.dir[0] * 60, target[1] + S.dir[1] * 60, target[2] + S.dir[2] * 60); sun.target.position.set(target[0], target[1], target[2]);
    // Cascades: made by three when the first surface is drawn (there is nothing to fit before that), and fitted to whichever camera
    // happened to be looking just then. They are for the picture, so they follow the picture's camera, whose near edge moves with its
    // distance. Their lights are bare stand-ins with no brightness of their own: they shine when the sun does.
    if (csm) { if (csm.camera) { if (S.viewer) csm.camera = S.viewer; csm.updateFrustums(); } for (const l of csm.lights || []) { l.shadow.camera.layers.enable(KEY_SHADOW_ONLY); l.shadow.camera.layers.enable(MOVING_SHADOW); l.follows = sun; casters.add(l); } }
    else { const cam = sun.shadow.camera; if (cam.right !== reach) { cam.left = -reach; cam.right = reach; cam.top = reach; cam.bottom = -reach; cam.updateProjectionMatrix(); } sun.shadow.bias = -0.00012 * (reach / 12); sun.shadow.normalBias = 0.012 + reach * 0.0012; sun.shadow.radius = 2.2; }
    fill.color.setRGB(0.20, 0.27, 0.50); fill.groundColor.setRGB(0.05, 0.06, 0.10); fill.intensity = 0.55 * S.night;
    if (o.cheap) {      // the sky as a light, by the hour: from above its own colour, from below what the ground throws back; and the dome's two colours
      const sk = lerp3(lerp3([0.50, 0.66, 1.0], [0.92, 0.62, 0.50], sunset * 0.7), [0.20, 0.27, 0.50], S.night), gr = lerp3([0.40, 0.36, 0.28], [0.05, 0.06, 0.10], S.night);
      fill.color.setRGB(sk[0], sk[1], sk[2]); fill.groundColor.setRGB(gr[0], gr[1], gr[2]); fill.intensity = (1.25 * amb + 0.55 * S.night) * (look.skyLight ?? look.envGain ?? 1);
      const z = lerp3(lerp3([0.10, 0.26, 0.62], [0.16, 0.16, 0.36], sunset * 0.8), [0.002, 0.004, 0.014], S.night), h = lerp3(lerp3([0.45, 0.60, 0.78], [0.95, 0.45, 0.20], sunset), [0.012, 0.018, 0.04], S.night);
      zenith.value.setRGB(z[0], z[1], z[2]); horizon.value.setRGB(h[0], h[1], h[2]);
    }
    const f = lerp3([0.006, 0.010, 0.026], lerp3(lerp3([0.50, 0.62, 0.72], [0.62, 0.60, 0.56], warm * 0.6), [0.78, 0.40, 0.22], sunset), amb); { const b = 1 + ((look.hazeLight ?? 1) - 1) * dayL; fogColor.value.setRGB(f[0] * b, f[1] * b, f[2] * b); } { const g = (look.sunHaze || 0) * dayL * 0.5; fogSun.value.setRGB(c[0] * g, c[1] * g, c[2] * g); } sunU.value.set(v.x, v.y, v.z); haze(look);
    // (the haze glows towards where the sun really is, in the sun's own colour: look.sunHaze)
    if (aired) { airLight(look, el, moon); if (S.eye) dome.position.set(S.eye[0], S.eye[1], S.eye[2]); }
    { const t = through(S.dir[1], fogDensity.value); if (t < 0.999) { sun.intensity *= 0.12 + 0.88 * t; fogSun.value.multiplyScalar(t); } }      // (little of the sun comes through thick fog, and no shadow is hard in it)
    underCloud(look, moon);
    // nights one can see in (look.nights): the moon is brighter, the haze takes its blue, and the eye opens wider
    if (look.nights > 0 && S.night > 0) { const n = look.nights * S.night; if (moon) { sun.intensity *= 1 + 1.6 * n; const c = sun.color, k = Math.min(1, n); c.setRGB(c.r + (0.36 - c.r) * k, c.g + (0.50 - c.g) * k, c.b); } { const c = fill.color, k = Math.min(1, n) * 0.6; c.setRGB(c.r + (0.16 - c.r) * k, c.g + (0.20 - c.g) * k, c.b + (0.52 - c.b) * k); } S.exposure *= 1 + 0.75 * n; const f = fogColor.value; f.setRGB(f.r * (1 + 0.7 * n), f.g * (1 + 1.5 * n), f.b * (1 + 1.3 * n)); }
    scene.environmentIntensity = look.envIntensity ?? 1;
    // the sky's own light is remade when the sun has moved enough to see, and not too often
    if (v.distanceToSquared(envSun) > (aired && Math.abs(v.y) < 0.3 ? 0.00008 : 0.0006) && performance.now() - envAt > S.envEvery * 1000) remakeEnv(v);      // (through the world's own air a low sun changes everything within a degree)
  };
  S.setLamp = (p, col) => { if (!p) { lamp.intensity = 0; return; } lamp.position.set(p[0], p[1], p[2]); lamp.distance = p[3] || 9; lamp.color.setRGB(col[0], col[1], col[2]).multiplyScalar(1 / Math.max(col[0], col[1], col[2], 0.001)); lamp.intensity = Math.max(col[0], col[1], col[2]) * 14; };
  S.remakeEnv = () => remakeEnv(v);
  // how dark shadows are: 1 as they fall, 0 none (they are still made: this is for looking at a picture without them)
  S.shade = (k) => { if (S.shaded === k) return; S.shaded = k; for (const l of [sun, key, ...(csm?.lights || [])]) if (l?.shadow) l.shadow.intensity = k; };
  S.dispose = () => { envRT?.dispose(); pmrem.dispose(); dome.dispose(); envDome.dispose(); };
  return S;
}

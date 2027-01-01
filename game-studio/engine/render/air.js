// The sky and the distance of a world that is lit by its own air (look.sky: 'air'): sunlight scattered by air, by haze and by
// itself again, round a planet. The numbers and the reckoning are render/airmodel.js; this is what is drawn with them:
//
//   the view of the sky   a small picture of the whole upper half of the sky, one row for each height above the horizon (finest at
//                         the horizon, where the colours change fastest), one column for each way round from the sun. It is made
//                         again when the sun moves, when the eye rises or sinks, or when the air is changed; not every frame.
//   the dome              that picture, the sun's own disc in front of it, stars and moon by night; and below the horizon the land
//                         (or the sea) going on, seen through the same air as everything else, so that no world has an edge
//   the distance          how much of a thing's own colour comes through the air in front of it, for each of the three colours by
//                         itself, and the light of that air laid over it: scene.fogNode, in every material
//   the light of the sky  the same dome without its sun, for the environment map (render/sky.js makes it)
//
//   const air = createAirSky(renderer, { nightSky, night, haze: { even, mist }, small });
//   air.update(look, { sun: [x, y, z] towards the sun, eye: [x, y, z], night })  -> the hour in numbers (airmodel.js: day), with `gain`
//   air.dome, air.env (colour nodes for a dome's material)   air.fog, air.mistFog (fog nodes)   air.at(d), air.edge(d), air.before(d), air.clear(from, to, metres)
//   air.free()        let the pictures go (they are made again when next asked for)
import { THREE, TSL } from './lib.js';
import { createAir, R, TOP, TRANS, MULTI, SUN, SKY, MOST } from './airmodel.js';
import { vnoise } from './materials.js';
const { Fn, If, Loop, float, vec2, vec3, vec4, uniform, uv, texture, output, sqrt, exp, sin, cos, acos, asin, pow, abs, max, min, mix, clamp, dot, length, normalize, smoothstep, fract, fwidth, select, positionWorld, cameraPosition, screenCoordinate } = TSL;

const PI = Math.PI, HH = TOP * (2 * R + TOP), GLOW = 32;      // (GLOW: the second table holds small numbers, and is kept this many times larger, where a half float is fine enough)
const rowed = (x, n) => x.mul((n - 1) / n).add(0.5 / n);      // 0..1 to the middles of the first and the last texel of n

export function createAirSky(renderer, o) {
  const W = o.small ? 96 : 192, H = o.small ? 56 : 108, STEPS = o.small ? 20 : 30;
  const V3 = (x = 0, y = 0, z = 0) => uniform(new THREE.Vector3(x, y, z));
  const u = { ray: V3(), mie: V3(), mieOut: V3(), ozo: V3(), light: V3(), g: uniform(0.8), hRay: uniform(8000), hMie: uniform(1200), ozoAt: uniform(25e3), ozoHalf: uniform(15e3), size: uniform(0.00465),
    sun: V3(0, 1, 0), flat: V3(1, 0, 0), eye: uniform(2), day: uniform(1), far: uniform(1), disc: V3(), land: V3(), landSun: V3(), sea: V3(), open: uniform(1), glow: uniform(1), even: uniform(0), late: uniform(0), close: V3(), wet: uniform(0), floor: uniform(0), rim: uniform(0), veil: uniform(0), veilColor: V3() };
  const S = { u, model: null, now: null, made: 0, tables: null };

  // ---- the two tables, handed over as pictures ----
  const sheet = (t) => { const x = new THREE.DataTexture(new Uint16Array(t.w * t.h * 4), t.w, t.h, THREE.RGBAFormat, THREE.HalfFloatType); x.minFilter = x.magFilter = THREE.LinearFilter; x.generateMipmaps = false; return x; };
  const transT = sheet(TRANS), multiT = sheet(MULTI); S.tables = [transT, multiT]; const half = THREE.DataUtils.toHalfFloat, one = half(1);
  const fill = (tex, tab, k) => { const d = tex.image.data; for (let i = 0; i < tab.length / 3; i++) { for (let c = 0; c < 3; c++) d[i * 4 + c] = half(tab[i * 3 + c] * k); d[i * 4 + 3] = one; } tex.needsUpdate = true; };
  const through = (h, mu) => {      // how much light comes from above the air down to height h, along a line whose sine is mu (airmodel.js: through)
    const rho2 = h.mul(h.add(2 * R)), rho = sqrt(rho2), rm = h.add(R).mul(mu), a = float(TOP).sub(h), d = sqrt(max(rm.mul(rm).add(float(HH).sub(rho2)), 0)).sub(rm);
    return texture(transT, vec2(rowed(clamp(d.sub(a).div(rho.add(Math.sqrt(HH)).sub(a)), 0, 1), TRANS.w), rowed(clamp(rho.div(Math.sqrt(HH)), 0, 1), TRANS.h))).level(0).rgb;
  };
  const lit = (h, mu) => { const e = sqrt(h.mul(h.add(2 * R))).div(h.add(R)).negate(); return through(h, max(mu, e)).mul(smoothstep(-1, 1, mu.sub(e).div(u.size))); };      // (and none where the planet stands in the way)
  const glow = (h, mu) => texture(multiT, vec2(rowed(sqrt(clamp(mu.add(0.25).div(1.25), 0, 1)), MULTI.w), rowed(sqrt(clamp(h.div(TOP), 0, 1)), MULTI.h))).level(0).rgb.div(GLOW);

  // ---- the view of the sky ----
  const view = new THREE.RenderTarget(W, H, { type: THREE.HalfFloatType, depthBuffer: false, generateMipmaps: false }); view.texture.name = 'air.view'; view.texture.minFilter = view.texture.magFilter = THREE.LinearFilter; view.texture.wrapS = view.texture.wrapT = THREE.ClampToEdgeWrapping;
  const phaseRay = (nu) => nu.mul(nu).add(1).mul(3 / (16 * PI)), phaseMie = (nu) => { const g2 = u.g.mul(u.g); return nu.mul(nu).add(1).mul(float(1).sub(g2)).mul(3 / (8 * PI)).div(g2.add(2).mul(pow(max(g2.add(1).sub(u.g.mul(nu).mul(2)), 1e-4), 1.5))); };
  const looking = Fn(() => {
    const p = uv(), az = clamp(p.x.mul(W).sub(0.5).div(W - 1), 0, 1).mul(PI), v = clamp(p.y.mul(H).sub(0.5).div(H - 1), 0, 1), lat = v.mul(v).mul(PI / 2), sy = u.sun.y, sx = sqrt(max(float(1).sub(sy.mul(sy)), 0));
    const mu = sin(lat).toVar(), nu = clamp(cos(lat).mul(cos(az)).mul(sx).add(mu.mul(sy)), -1, 1).toVar(), h0 = max(u.eye, 1), r0 = h0.add(R), rho2 = h0.mul(h0.add(2 * R)), rm = r0.mul(mu);
    const far = sqrt(max(rm.mul(rm).add(float(HH).sub(rho2)), 0)).sub(rm).toVar(), pr = phaseRay(nu).toVar(), pm = phaseMie(nu).toVar(), L = vec3(0).toVar(), left = vec3(1).toVar();
    Loop(STEPS, ({ i }) => {      // (short steps near the eye, long ones far off)
      const x = float(i).add(0.5).div(STEPS), t = far.mul(x).mul(x), dt = far.mul(x).mul(2 / STEPS), t2 = t.mul(t).add(rm.mul(t).mul(2)), r = sqrt(r0.mul(r0).add(t2)), h = clamp(rho2.add(t2).div(r.add(R)), 0, TOP), ms = r0.mul(sy).add(t.mul(nu)).div(r);
      const dr = exp(h.div(u.hRay).negate()), dm = exp(h.div(u.hMie).negate()), dz = max(float(1).sub(abs(h.sub(u.ozoAt)).div(u.ozoHalf)), 0);
      const sr = u.ray.mul(dr), sm = u.mie.mul(dm), out = sr.add(u.mieOut.mul(dm)).add(u.ozo.mul(dz)).add(1e-12).toVar(), step = exp(out.mul(dt).negate()).toVar();
      L.addAssign(left.mul(sr.mul(pr).add(sm.mul(pm)).mul(lit(h, ms)).add(sr.add(sm).mul(glow(h, ms)))).mul(vec3(1).sub(step)).div(out)); left.mulAssign(step);
    });
    const seen = L.mul(u.light).toVar(); return vec4(seen.mul(pow(max(dot(seen, vec3(0.2126, 0.7152, 0.0722)), 1e-9).div(u.glow), u.even)), 1);      // (airmodel.js: evening)
  });
  const mat = new THREE.NodeMaterial(); mat.name = 'air.view'; mat.fragmentNode = looking(); mat.depthTest = mat.depthWrite = false; const quad = new THREE.QuadMesh(mat);

  // ---- reading it. d: a unit direction ----
  const viewT = texture(view.texture), side = (c) => rowed(acos(clamp(c, -1, 1)).div(PI), W);
  S.at = (d) => viewT.sample(vec2(side(dot(d.xz, u.flat.xz).div(max(length(d.xz), 1e-4))), rowed(sqrt(asin(clamp(d.y, 0, 1)).div(PI / 2)), H))).level(0).rgb;
  // The colour of the air at the horizon on the side d looks to. It is what everything goes over to with distance. (The angle is taken
  // from the direction itself and not from where it points on the map, so that straight down there is no seam where all sides meet.)
  // By night it is the night sky's own colour there (render/sky.js: nightSky), or what is far off would go black before the sky did.
  S.edge = (d) => mix(viewT.sample(vec2(side(dot(d, u.flat)), rowed(float(0), H))).level(0).rgb.add(vec3(0.012, 0.018, 0.040).mul(o.night)), u.veilColor, u.veil);
  // The light of the air in front of something on the land, D metres off. Once the sun is down the red by the horizon is that of air far beyond, which still
  // has the sun on it; the air close by lies in the shade and has the colour of the sky a little higher up.
  S.haze = (d, D) => mix(S.edge(d), mix(u.close, u.veilColor, u.veil), u.late.mul(exp(D.div(-14000))));
  // The light of the air in front of something high up, a cloud: that of the sky in the same direction (the horizon's, for what lies below the level), so that what is far off fades into the sky behind it.
  S.before = (d) => mix(viewT.sample(vec2(side(select(d.y.greaterThan(0), dot(d.xz, u.flat.xz).div(max(length(d.xz), 1e-4)), dot(d, u.flat))), rowed(sqrt(asin(clamp(d.y, 0, 1)).div(PI / 2)), H))).level(0).rgb.add(vec3(0.012, 0.018, 0.040).mul(o.night).mul(float(1).sub(clamp(d.y, 0, 1)))), u.veilColor, u.veil);
  // Along the very horizon one looks through the most air there is: within a third of a degree of it land, clouds and sky go over into one colour. y: how far off the level one looks (a sine)
  S.brim = (y) => exp(max(y, 0).mul(-260));
  // How much of a thing's light comes through the air between two heights a and b, D metres apart, for each colour. The air thins as
  // it rises: its mean along the line is that of the middle, a little more the further the ends lie apart.
  const mean = (a, b, h) => { const q = b.sub(a).div(h.mul(2)), q2 = q.mul(q); return exp(a.add(b).div(h.mul(2)).negate().min(3)).mul(q2.div(6).add(q2.mul(q2).div(120)).add(1).min(40)); };
  // How strongly distance is felt (u.far) counts along the level; looking down or up it counts for less, or the land under an aeroplane would be lost in blue.
  // (stretch: how much of that to go by. Land is made to look larger than it is; clouds stand where they stand, and take a quarter of it.)
  S.clear = (a, b, D, stretch = 1) => { const level = float(1).sub(abs(b.sub(a)).div(max(D, 1e-3))).max(0); return exp(u.ray.mul(mean(a, b, u.hRay)).add(u.mieOut.mul(mean(a, b, u.hMie))).mul(D.mul(u.far.sub(1).mul(level.mul(level)).mul(stretch).add(1))).negate()); };

  // ---- the distance: what every material is finished with. The world's own even fog and low mist lie over it, in the same colour ----
  const finish = (haze) => Fn(() => {
    const v = positionWorld.sub(cameraPosition), D = length(v).toVar(), d = v.div(max(D, 1e-4)).toVar(), t = S.clear(cameraPosition.y, positionWorld.y, D).toVar(), e = S.haze(d, D).toVar();
    return vec4(mix(output.rgb.mul(t).add(e.mul(vec3(1).sub(t))), e, haze(positionWorld)), output.a);
  })();
  S.fog = finish(o.haze.even); S.mistFog = finish(o.haze.mist);

  // ---- the dome ----
  // What lies beyond the world, below the horizon: level land, or the sea, for ever. The land is not one even colour: broad paler and
  // darker stretches, and darker still where woods might be (none close to the world's own edge); each goes before a point of the picture (px: how wide one is, an angle) covers as much as it does.
  const beyond = (d, e, shade, px) => {
    const D = max(cameraPosition.y.sub(u.floor), 0.5).div(max(d.y.negate(), 1e-5)).min(4e5).toVar(), up = vec3(d.x, d.y.negate(), d.z), q = float(1).sub(up.y), face = q.mul(q).mul(q).mul(q).mul(q).mul(0.6).add(0.02);
    const p = cameraPosition.add(d.mul(D)).toVar(), wide = px.mul(D).div(max(d.y.negate(), 1e-4)).toVar(), seen = (m) => float(1).sub(smoothstep(m * 0.2, m * 0.8, wide)), at = (m, k) => vnoise(p.xz.div(m).add(k));
    const woods = smoothstep(0.5, 0.66, at(620, 3).mul(0.68).add(at(170, 11).mul(0.32))).mul(smoothstep(0, 1500, max(abs(p.x), abs(p.z)).sub(u.rim))), patch = at(1500, 0).sub(0.5).mul(0.5).mul(seen(1500)).add(1).mul(mix(float(0.92), float(1).sub(woods.mul(0.3)), seen(560)));
    const t = S.clear(cameraPosition.y, p.y, D).toVar(); return mix(mix(u.land.add(shade ? u.landSun.mul(shade(p)) : u.landSun).mul(patch), u.sea.add(S.at(normalize(up)).mul(face)), u.wet).mul(t).add(e.mul(vec3(1).sub(t))), e, max(o.haze.land(p), S.brim(up.y)));
  };
  const dither = () => fract(fract(dot(screenCoordinate.xy, vec2(0.06711056, 0.00583715))).mul(52.9829189)).sub(0.5).mul(0.022).add(1);      // (a slow gradient in eight bits shows its steps: each pixel is a hair lighter or darker than its neighbour)
  const band = (d) => (o.haze.lid ? max(exp(max(d.y, 0).mul(o.haze.rise ?? -22)).mul(o.haze.band), o.haze.lid(d)) : exp(max(d.y, 0).mul(o.haze.rise ?? -22)).mul(o.haze.band));      // (where a world has fog of its own, the sky close to the horizon is lost in it as the land is)
  // shade: what clouds take from the sunlight at a point of the land (render/clouds.js: shadeAt), or null
  const domeOf = (shade) => Fn(() => {
    const d = normalize(positionWorld.sub(cameraPosition)).toVar(), e = S.edge(d).toVar(), px = length(fwidth(d)).mul(0.6).toVar(), c = vec3(0).toVar();
    If(d.y.greaterThan(0), () => {
      const q = length(d.sub(u.sun)).div(u.size), m = sqrt(max(float(1).sub(q.mul(q)), 0)), disc = pow(m.max(0.001), vec3(0.40, 0.50, 0.65)).mul(u.disc).mul(smoothstep(0, 0.2, m));      // (the rim of the sun is dimmer than its middle, and redder: Neckel's fit)
      c.assign(S.at(d).add(disc)); If(o.night.greaterThan(0), () => { c.addAssign(o.nightSky().mul(o.night)); }); c.assign(mix(mix(c, e, band(d)), e, o.haze.sky(d)));      // (stars are worked out only where there is any night to see them in)
    }).Else(() => { c.assign(beyond(d, e, shade, px).add(vec3(0.004, 0.006, 0.013).mul(o.night))); });
    return vec4(c.mul(dither()), 1);
  })();
  S.dome = domeOf(null); let shaded = null, by = null; S.domeUnder = (shade) => { if (by !== shade) { by = shade; shaded = domeOf(shade); } return shaded; };
  // the same without its sun and its stars, seen from the ground: what the sky throws on things
  S.env = Fn(() => {
    const d = normalize(positionWorld.sub(cameraPosition)).toVar(), e = S.edge(d).toVar(), up = mix(S.at(d), e, band(d)), t = exp(min(d.y, 0).mul(9)), down = mix(mix(u.land.add(u.landSun.mul(u.open)), u.sea.add(S.at(vec3(d.x, d.y.negate(), d.z)).mul(0.06)), u.wet), e, t);
    return vec4(mix(select(d.y.greaterThan(0), up, down), u.veilColor, u.veil.mul(0.92)).add(vec3(0.004, 0.007, 0.018).mul(o.night)), 1);
  })();

  // ---- keeping up with the hour ----
  let key = '', was = { y: 9, eye: -1e9, gain: 0 }, live = false; const set3 = (n, a, k = 1) => n.value.set(a[0] * k, a[1] * k, a[2] * k);
  // look: the settings (world.js: look.air...); at: { sun, eye, shown (how far the picture's exposure is already opened), night }
  S.update = (look, at) => {
    const k = JSON.stringify([look.amount, look.haze, look.ozone, look.ground, look.sun, look.tint, look.dust]);
    if (k !== key || !live) {
      if (k !== key) { S.model = createAir(look); key = k; was.y = 9; S.changed = true; }
      const A = S.model, n = A.n; fill(transT, A.trans, 1); fill(multiT, A.multi, GLOW); set3(u.ray, n.ray); set3(u.mie, n.mie); set3(u.mieOut, n.mieOut); set3(u.ozo, n.ozo); u.g.value = n.g; u.hRay.value = n.hRay; u.hMie.value = n.hMie; u.ozoAt.value = n.ozoAt; u.ozoHalf.value = n.ozoHalf; u.size.value = n.size; live = false;
    }
    const s = at.sun, eye = Math.max(1, at.eye[1]), moved = Math.abs(s[1] - was.y) > 0.0002, rose = Math.abs(eye - was.eye) > Math.max(1.5, was.eye * 0.02);
    if (moved || rose || !S.now) { S.now = S.model.day(s[1], Math.min(eye, 12000)); was.y = s[1]; was.eye = eye; }
    const gain = Math.min(MOST, S.now.lift / at.shown), D = S.now, flat = Math.hypot(s[0], s[2]) || 1; S.gain = gain;
    u.sun.value.set(s[0], s[1], s[2]); u.flat.value.set(s[0] / flat, 0, s[2] / flat); u.far.value = look.far ?? 1; u.eye.value = was.eye; set3(u.light, SUN, SKY * gain); u.even.value = D.even; u.glow.value = Math.max(D.glow * gain, 1e-9); { const x = Math.max(0, Math.min(1, (s[1] + 0.05) / 0.15)), n = at.night || 0; S.late = u.late.value = 1 - x * x * (3 - 2 * x); u.close.value.set(D.low[0] * gain + 0.012 * n, D.low[1] * gain + 0.018 * n, D.low[2] * gain + 0.040 * n); }
    // the sun's face: far brighter than a picture can hold, so it is kept to what the glow round it is worked out from, in its own colour
    { const c = D.sun, m = Math.max(c[0], c[1], c[2], 1e-9), b = Math.min(70, m * gain * 1500); set3(u.disc, [0, 1, 2].map((i) => b * (0.35 + 0.65 * c[i] / m) * Math.min(1, m * 4000))); }
    // the land beyond the world: its own colour, in the light there is; and the sea
    { const L = at.land || [0.07, 0.12, 0.035], up = Math.max(0, s[1]), sunny = [0, 1, 2].map((i) => D.sun[i] * up / PI * gain), lit = [0, 1, 2].map((i) => sunny[i] + D.above[i] * gain); set3(u.landSun, L.map((v, i) => v * sunny[i])); set3(u.land, L.map((v, i) => v * D.above[i] * gain)); set3(u.sea, (at.sea || [0.012, 0.085, 0.10]).map((v, i) => v * lit[i]));      // (as the world's own water is by day: render/materials.js)
      u.floor.value = at.floor ?? 0; u.rim.value = at.rim ?? 0; u.wet.value = at.wet ?? 0; }
    if (!live || moved || rose || Math.abs(gain - was.gain) > was.gain * 0.004) { was.gain = gain; live = true; S.made++; draw(); S.fresh = true; }
    return D;
  };
  let state;
  function draw() { state = THREE.RendererUtils.resetRendererState(renderer, state); renderer.setRenderTarget(view); quad.render(renderer); THREE.RendererUtils.restoreRendererState(renderer, state); }
  S.free = () => { view.dispose(); transT.dispose(); multiT.dispose(); live = false; };
  S.dispose = () => { S.free(); mat.dispose(); };
  return S;
}

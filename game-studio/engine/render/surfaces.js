// What a baked set is made of. A set (render/set.js) arrives with its light already worked out and stored on a second UV set;
// these materials put texture and weather on its surfaces and light them from that store, so the page only has to add what moves:
// the key light and its shadows, the nearest lanterns, reflections.
//
//   const surf = createSurfaces(U, { lightmap, textures, env, info });
//   mesh.material = surf.material('wood_weathered');
//   surf.rig.sky.value = 0.45; surf.rig.key.value.set(r, g, b); ...        // how strong each stored layer is, any frame
//
// A surface is: a tiling texture set (colour; normal; occlusion, roughness, metal packed in one), laid by the mesh's own UVs where
// the grain has a direction (wood, cloth, tile) and by position from three sides where it has none (stone, earth, plaster);
// broad patches of lighter and darker so the tiling does not show; and four masks painted on the vertices when the set was built:
// dirt (r), moss (g), a shade of its own for every piece (b), standing water (a).
import { THREE, TSL } from './lib.js';
import { vnoise, dyed, glowing } from './materials.js';
import { hairOn } from './hair.js';
const { Fn, float, vec2, vec3, vec4, uniform, texture, uv, attribute, mix, smoothstep, clamp, max, min, dot, abs, pow, normalize, positionWorld, normalWorld, normalView, positionViewDirection,
  select, frontFacing, cameraWorldMatrix, transformNormalToView, normalMap, roughness, pmremTexture, pow4, sin, step } = TSL;

// How each named material is drawn. tex: which texture set; lay: 'uv' | 'tri' (three-sided) | 'top' (from above, by x and z);
// tile: metres one repeat covers (for 'tri' and 'top'); tint: multiplies the texture's colour (linear); flat: the colour when there
// is no texture set (and the clay view's stand-in); rough, metal: multiply the packed values; dirt, moss, wet: how readily it
// takes each (0 = never); glow: light given off, in units of the lantern's colour.
// A set may bring its own table (set.json, materials), and may draw many colours with one material: with `tinted`, every vertex
// carries its own tint in a second colour (rgb at half strength, so a tint can brighten; a: its roughness), and the material's
// picture, if it has one, is pale and plain to take it. `glass`: a pane, seen through, that shows the sky at a glancing angle.
export const SURFACES = {
  earth:          { tex: 'earth',   lay: 'top', tile: 2.0, flat: [0.16, 0.13, 0.10], dirt: 0, moss: 0.9, wet: 1, pools: true },
  stone:          { tex: 'stone',   lay: 'tri', tile: 1.5, flat: [0.27, 0.27, 0.26], dirt: 0.8, moss: 1, wet: 0.7 },
  wood_weathered: { tex: 'wood',    lay: 'uv', tint: [1.0, 0.96, 0.90], flat: [0.20, 0.17, 0.14], dirt: 0.9, moss: 0.7, wet: 0.5, shade: 0.32 },
  wood_dark:      { tex: 'wood',    lay: 'uv', tint: [0.42, 0.36, 0.31], flat: [0.075, 0.06, 0.05], dirt: 0.6, moss: 0.5, wet: 0.5, shade: 0.2 },
  wood_black:     { tex: 'wood',    lay: 'uv', tint: [0.16, 0.15, 0.15], flat: [0.03, 0.03, 0.03], dirt: 0.2, moss: 0, wet: 0.3, rough: 0.8 },
  wood_log:       { tex: 'wood',    lay: 'uv', tint: [1.25, 1.05, 0.82], flat: [0.26, 0.20, 0.14], dirt: 0.5, moss: 0.4, wet: 0.4, shade: 0.35 },
  bamboo:         { tex: 'wood',    lay: 'uv', tint: [1.5, 1.45, 0.9], flat: [0.38, 0.36, 0.2], dirt: 0.3, moss: 0, wet: 0.3, rough: 0.7 },
  bark:           { tex: 'bark',    lay: 'uv', flat: [0.10, 0.085, 0.07], dirt: 0.3, moss: 1, wet: 0.5 },
  needle:         { tex: null,      lay: 'uv', flat: [0.020, 0.036, 0.024], dirt: 0, moss: 0, wet: 0.2, rough: 0.95 },
  roof_tile:      { tex: 'tile',    lay: 'uv', flat: [0.07, 0.075, 0.085], dirt: 0.5, moss: 0.9, wet: 0.9, rough: 0.9 },
  tile_wall:      { tex: 'tile',    lay: 'tri', tile: 1.0, flat: [0.05, 0.055, 0.06], dirt: 0.8, moss: 0.4, wet: 0.6 },
  plaster:        { tex: 'plaster', lay: 'tri', tile: 2.0, tint: [0.62, 0.60, 0.55], flat: [0.34, 0.33, 0.30], dirt: 1, moss: 0.6, wet: 0.3 },      // (earth plaster gone grey with years of rain)
  plaster_white:  { tex: 'plaster', lay: 'tri', tile: 2.0, tint: [1.08, 1.07, 1.02], flat: [0.62, 0.61, 0.57], dirt: 1, moss: 0.6, wet: 0.3 },
  paper:          { tex: 'paper',   lay: 'uv', flat: [0.70, 0.66, 0.56], dirt: 0.4, moss: 0, wet: 0 },
  paper_dark:     { tex: 'paper',   lay: 'uv', tint: [0.05, 0.05, 0.05], flat: [0.03, 0.03, 0.03], dirt: 0, moss: 0, wet: 0 },
  paper_lit:      { tex: 'paper',   lay: 'uv', flat: [0.75, 0.62, 0.42], dirt: 0, moss: 0, wet: 0, glow: 1.0, lamp: true },
  window_lit:     { tex: 'paper',   lay: 'uv', flat: [0.80, 0.60, 0.35], dirt: 0, moss: 0, wet: 0, glow: 0.8 },
  cloth_indigo:   { tex: 'cloth',   lay: 'uv', tint: [0.10, 0.15, 0.30], flat: [0.03, 0.045, 0.09], dirt: 0.5, moss: 0, wet: 0.4, two: true },
  cloth_red:      { tex: 'cloth',   lay: 'uv', tint: [1.1, 0.16, 0.12], flat: [0.35, 0.05, 0.04], dirt: 0.2, moss: 0, wet: 0.2 },
  straw:          { tex: 'straw',   lay: 'uv', flat: [0.42, 0.34, 0.18], dirt: 0.5, moss: 0.2, wet: 0.3 },
  iron:           { tex: 'metal',   lay: 'tri', tile: 0.5, flat: [0.06, 0.055, 0.05], dirt: 0.3, moss: 0, wet: 0.6, metal: 1 },
  clay:           { tex: 'clay',    lay: 'tri', tile: 1.0, flat: [0.33, 0.20, 0.13], dirt: 0.7, moss: 0.3, wet: 0.7 },
  clay_dark:      { tex: 'clay',    lay: 'tri', tile: 1.0, tint: [0.28, 0.33, 0.42], flat: [0.09, 0.07, 0.06], dirt: 0.7, moss: 0.3, wet: 0.7 },
  // what a traveller wears (figure/rigged.js; tools/alley/hero.py)
  cloth_dark:     { tex: 'cloth',   lay: 'uv', tint: [0.24, 0.235, 0.24], flat: [0.072, 0.07, 0.072], dirt: 0.9, moss: 0, wet: 0.5, two: true },
  cloth_grey:     { tex: 'cloth',   lay: 'uv', tint: [0.53, 0.53, 0.50], flat: [0.16, 0.16, 0.15], dirt: 0.8, moss: 0, wet: 0.5 },
  cloth_rust:     { tex: 'cloth',   lay: 'uv', tint: [0.62, 0.23, 0.13], flat: [0.19, 0.07, 0.04], dirt: 0.5, moss: 0, wet: 0.4 },
  straw_thatch:   { tex: 'straw',   lay: 'uv', tint: [0.62, 0.64, 0.66], flat: [0.26, 0.22, 0.13], dirt: 0.5, moss: 0, wet: 0.5, two: true },
  straw_loose:    { tex: null,      lay: 'uv', flat: [0.50, 0.42, 0.23], dirt: 0.2, moss: 0, wet: 0.2, two: true, rough: 0.7 },
  skin:           { tex: null,      lay: 'uv', flat: [0.42, 0.27, 0.19], dirt: 0.2, moss: 0, wet: 0, rough: 0.6 },
  hair:           { tex: null,      lay: 'uv', flat: [0.012, 0.011, 0.010], dirt: 0, moss: 0, wet: 0.3, rough: 0.45 },
};
const PLAIN = { tex: null, lay: 'uv', flat: [0.3, 0.3, 0.3], dirt: 0.5, moss: 0.5, wet: 0.5 };

// The colour of a glowing body at K kelvin: linear, brightest channel 1 (Kim et al.'s fit; the bake uses the same: tools/alley/bake.py)
export function kelvin(K) {
  const T = K, x = T < 4000 ? -0.2661239e9 / T ** 3 - 0.2343589e6 / T ** 2 + 0.8776956e3 / T + 0.179910 : -3.0258469e9 / T ** 3 + 2.1070379e6 / T ** 2 + 0.2226347e3 / T + 0.240390;
  const y = T < 2222 ? -1.1063814 * x ** 3 - 1.34811020 * x ** 2 + 2.18555832 * x - 0.20219683 : T < 4000 ? -0.9549476 * x ** 3 - 1.37418593 * x ** 2 + 2.09137015 * x - 0.16748867 : 3.0817580 * x ** 3 - 5.87338670 * x ** 2 + 3.75112997 * x - 0.37001483;
  const X = x / y, Z = (1 - x - y) / y, c = [Math.max(0, 3.2406 * X - 1.5372 - 0.4986 * Z), Math.max(0, -0.9689 * X + 1.8758 + 0.0415 * Z), Math.max(0, 0.0557 * X - 0.2040 + 1.0570 * Z)], m = Math.max(...c);
  return c.map((v) => v / m);
}

// Light that was worked out beforehand takes the place of the sky's diffuse light on a surface; reflections still come from the sky.
class BakedLight extends THREE.LightingNode {
  static get type() { return 'ArcadiaBakedLight'; }
  constructor(irradiance, radiance) { super(); this.irradianceNode = irradiance; this.radianceNode = radiance; }
  setup(builder) { builder.context.iblIrradiance.addAssign(this.irradianceNode); builder.context.radiance.addAssign(this.radianceNode); }
}

export function createSurfaces(U, set) {
  const { lightmap: LM, textures: TEX = {}, env } = set, info = set.info || {}, quality = set.quality || 'full';
  const LUMA = vec3(0.2126, 0.7152, 0.0722);
  // how strong each stored layer is now: the sky; the key (colour times strength); the lanterns (colour times candela); the far lanterns' own light
  const rig = { sky: uniform(0.45), key: uniform(new THREE.Vector3(1, 1, 1)), lamp: uniform(new THREE.Vector3(1, 0.26, 0.01)), far: uniform(1), bounce: uniform(new THREE.Vector3(0.92, 0.86, 0.78)),
    glow: uniform(1), damp: uniform(0.25), moss: uniform(1.35), dirt: uniform(1), open: uniform(LM?.open ?? 0.6), relief: uniform(1),
    baked: uniform(1) };      // 1: the stored light. 0: what the same frame is without it - the sky's light on every surface as if nothing stood in its way, and no bounce (ADR-001's comparison)
  const mask = attribute('color', 'vec4');
  // quality 'bare' (a processor draws the picture: set.js): a surface is its colour picture times the light that was stored for
  // it, and nothing is lit at run time by the renderer's own lights. The nearest lanterns' direct light, which the store does not
  // hold, is added by hand from three numbers each: where it hangs, its colour times its strength, how far it reaches.
  const bare = quality === 'bare', NEAR = 3;
  rig.lamps = Array.from({ length: NEAR }, () => ({ pos: uniform(new THREE.Vector3(0, -1000, 0)), col: uniform(new THREE.Vector3(0, 0, 0)), range: uniform(5) }));
  const lanterns = Fn(() => {
    const sum = vec3(0).toVar();
    for (const l of rig.lamps) { const v = l.pos.sub(positionWorld), d2 = max(dot(v, v), 0.04), q = d2.div(l.range.mul(l.range)), win = clamp(float(1).sub(q.mul(q)), 0, 1); sum.addAssign(l.col.mul(max(dot(normalWorld, v.div(d2.sqrt())), 0)).mul(win.mul(win)).div(d2)); }
    return sum.div(Math.PI);      // (as a point light's: candela over the square of the distance, faded out at its reach, on a matte surface)
  });

  // ---- the stored light, as radiance leaving a white surface ----
  // (at: where in the lightmap. A surface asks at its own second UV; a blade of grass asks at its root's place on the ground)
  const storedAt = (at) => Fn(() => {
    if (!LM) return vec4(vec3(0.22, 0.25, 0.3).mul(rig.sky), rig.open);      // a set whose light has not been baked yet is lit evenly
    const s = texture(LM.sky, at).rgb, a = texture(LM.aux, at).rgb;
    const sky = s.mul(s).mul(LM.skyRange), k = a.mul(a).mul(vec3(LM.auxRange[0], LM.auxRange[1], LM.auxRange[2]));     // (kept square-rooted: the dark end is where the eye is sharpest)
    return vec4(sky.mul(rig.sky).add(rig.key.mul(rig.bounce).mul(k.x)).add(rig.lamp.mul(rig.bounce).mul(k.y)).add(rig.lamp.mul(k.z).mul(rig.far)), dot(sky, LUMA));
  })();
  const stored = () => storedAt(uv(1));

  // ---- laying a texture ----
  const TRI = Fn(([tex, scale]) => {                                         // from three sides, weighted by which way the surface faces
    const p = positionWorld.mul(scale), n = normalWorld, w = pow(abs(n), vec3(4)), k = w.div(w.x.add(w.y).add(w.z));
    return texture(tex, p.zy).mul(k.x).add(texture(tex, p.xz).mul(k.y)).add(texture(tex, p.xy).mul(k.z));
  });
  const TRI_NORMAL = Fn(([tex, scale, strength]) => {                       // the same for a normal map: each side's lean is turned into the world, then blended
    const p = positionWorld.mul(scale), n = normalWorld, w = pow(abs(n), vec3(4)), k = w.div(w.x.add(w.y).add(w.z));
    const lean = (t) => vec3(t.xy.mul(2).sub(1).mul(strength), t.z.mul(2).sub(1));
    const x = lean(texture(tex, p.zy)), y = lean(texture(tex, p.xz)), z = lean(texture(tex, p.xy));
    const wx = vec3(x.xy.add(n.zy), abs(x.z).mul(n.x)).zyx, wy = vec3(y.xy.add(n.xz), abs(y.z).mul(n.y)).xzy, wz = vec3(z.xy.add(n.xy), abs(z.z).mul(n.z));
    return normalize(wx.mul(k.x).add(wy.mul(k.y)).add(wz.mul(k.z)));
  });

  function material(name) {
    const S = { ...PLAIN, ...(SURFACES[name] || {}), ...(info.materials?.[name] || {}) }, T = S.tex && TEX[S.tex] ? TEX[S.tex] : null;
    if (bare) {
      const m = new THREE.MeshBasicNodeMaterial(); m.name = 'set:' + name; if (S.two) m.side = THREE.DoubleSide;
      const w = positionWorld, tint = S.tint ? vec3(S.tint[0], S.tint[1], S.tint[2]) : vec3(1), scale = 1 / (S.tile || 2), at = S.lay === 'top' ? w.xz.mul(scale) : S.lay === 'tri' ? w.xz.add(w.y).mul(scale) : uv(0);
      const own = S.tinted ? attribute('color_1', 'vec4').rgb.mul(2) : null;      // each vertex's own tint
      let albedo = (T ? texture(T.albedo, at).rgb.mul(own || tint) : own || vec3(S.flat[0], S.flat[1], S.flat[2])).mul(mask.b.sub(0.5).mul(S.shade ?? 0.18).add(1));
      // moss, dirt and standing water where the masks say, without their ragged edges
      if (S.dirt) albedo = mix(albedo, vec3(0.070, 0.058, 0.045), clamp(mask.r.mul(S.dirt).mul(rig.dirt), 0, 1).mul(0.6));
      if (S.moss) albedo = mix(albedo, vec3(0.050, 0.072, 0.020), smoothstep(0.42, 0.62, mask.g.mul(S.moss).mul(rig.moss)));
      if (S.pools) albedo = mix(albedo, vec3(0.016, 0.017, 0.016), smoothstep(0.30, 0.44, mask.a).mul(0.8));
      let out = mix(albedo, vec3(0.45, 0.445, 0.435), U.clay).mul(stored().rgb.add(lanterns()));
      if (S.glow) { const hue = rig.lamp.div(max(max(rig.lamp.x, rig.lamp.y), max(rig.lamp.z, 1e-4))); out = out.add(hue.mul(vec3(0.95, 1.05, 1.6)).mul(S.glow).mul(rig.glow).mul(T ? texture(T.albedo, at).g.mul(0.5).add(0.6) : float(1))); }
      m.colorNode = out; return m;
    }
    const m = new THREE.MeshStandardNodeMaterial(); m.name = 'set:' + name; if (S.two) m.side = THREE.DoubleSide;
    const w = positionWorld, flat = vec3(S.flat[0], S.flat[1], S.flat[2]), tint = S.tint ? vec3(S.tint[0], S.tint[1], S.tint[2]) : vec3(1);
    const scale = 1 / (S.tile || 2), at = S.lay === 'top' ? w.xz.mul(scale) : uv(0), tri = S.lay === 'tri' && quality !== 'low';
    const sample = (tex) => (tri ? TRI(tex, scale) : texture(tex, S.lay === 'tri' ? w.xz.add(w.y).mul(scale) : at));
    // colour: the texture, the piece's own shade, broad patches
    const broad = vnoise(w.xz.mul(0.37).add(w.y.mul(0.21))).mul(0.6).add(vnoise(w.xz.mul(1.9).add(w.y.mul(1.3)).add(7)).mul(0.4));
    const piece = mask.b.sub(0.5).mul(S.shade ?? 0.18).add(1);
    const own = S.tinted ? attribute('color_1', 'vec4') : null;      // each vertex's own tint and roughness
    let albedo = (T ? sample(T.albedo).rgb.mul(own ? own.rgb.mul(2) : tint) : own ? own.rgb.mul(2) : flat).mul(piece).mul(broad.mul(S.tinted ? 0.12 : 0.30).add(S.tinted ? 0.94 : 0.85));
    const orm = T ? sample(T.orm).rgb : vec3(1, 0.85, 0);
    let rough = own ? (T ? orm.g.mul(own.a) : own.a) : orm.g.mul(S.rough ?? 1), ao = orm.r;
    // moss: where the mask says, in ragged patches, on what faces the sky more than on what does not
    const fine = vnoise(w.xz.mul(9).add(w.y.mul(7))).mul(0.6).add(vnoise(w.xz.mul(31).add(w.y.mul(23))).mul(0.4));
    const moss = S.moss ? smoothstep(0.42, 0.62, mask.g.mul(S.moss).mul(rig.moss).add(fine.sub(0.5).mul(0.5))) : float(0);
    const mossCol = mix(vec3(0.030, 0.052, 0.016), vec3(0.070, 0.092, 0.024), fine);
    // dirt: splashed up from the ground, gathered in what is low
    const dirt = S.dirt ? clamp(mask.r.mul(S.dirt).mul(rig.dirt).mul(fine.mul(0.7).add(0.65)), 0, 1) : float(0);
    albedo = mix(mix(albedo, vec3(0.070, 0.058, 0.045), dirt.mul(0.75)), mossCol, moss); rough = mix(mix(rough, 0.95, dirt.mul(0.6)), 0.92, moss);
    // water: damp darkens what can soak it up and smooths it a little; a pool is a mirror lying level
    const edge = vnoise(w.xz.mul(7)).mul(0.6).add(vnoise(w.xz.mul(29)).mul(0.4)).sub(0.5);
    const pool = S.pools ? smoothstep(0.30, 0.44, mask.a.add(edge.mul(0.5))) : float(0), shore = S.pools ? smoothstep(0.05, 0.40, mask.a.add(edge.mul(0.4))) : float(0);
    const damp = S.wet ? clamp(rig.damp.mul(S.wet).mul(broad.mul(0.8).add(0.5)).add(shore.mul(0.85)), 0, 1).mul(float(1).sub(moss.mul(0.5))) : float(0);
    albedo = albedo.mul(mix(float(1), float(0.55), damp)); albedo = mix(albedo, vec3(0.016, 0.017, 0.016), pool.mul(0.86));
    rough = mix(mix(rough, rough.mul(0.45), damp), 0.035, pool);
    // which way it faces: the texture's relief, laid flat again where water covers it and in the clay view
    const strength = float(S.bump ?? 1).mul(rig.relief).mul(float(1).sub(U.clay)).mul(float(1).sub(pool));
    if (T) {
      const n = tri ? transformNormalToView(TRI_NORMAL(T.normal, scale, strength)) : normalMap(texture(T.normal, S.lay === 'tri' ? w.xz.add(w.y).mul(scale) : at), vec2(strength));
      m.normalNode = S.pools ? normalize(mix(n, transformNormalToView(vec3(0, 1, 0)), pool)) : n;
    } else if (S.pools) m.normalNode = normalize(mix(normalView, transformNormalToView(vec3(0, 1, 0)), pool));
    m.colorNode = mix(albedo, vec3(0.45, 0.445, 0.435), U.clay); m.roughnessNode = mix(clamp(rough, 0.03, 1), 0.85, U.clay);
    m.metalnessNode = S.metal ? (T ? orm.b.mul(S.metal) : float(S.metal)).mul(float(1).sub(U.clay)) : float(0); m.aoNode = mix(ao, 1, U.clay);
    // light: what was stored, in place of the sky's diffuse light; the sky's reflection, dimmed where little of the sky can be seen
    const L = stored(), seen = LM ? clamp(L.w.div(rig.open), 0.04, 1) : float(1);
    let r = positionViewDirection.negate().reflect(normalView); r = pow4(roughness).mix(r, normalView).normalize().transformDirection(cameraWorldMatrix);      // (as three's own environment light looks it up)
    const radiance = env ? pmremTexture(env, r, roughness).mul(rig.sky).mul(mix(seen, 1, pool.mul(0.35))) : vec3(0);
    const unbaked = env ? pmremTexture(env, normalWorld, float(1)).mul(rig.sky).mul(Math.PI) : vec3(0.7).mul(rig.sky);
    const light = new BakedLight(mix(unbaked, L.rgb.mul(Math.PI), rig.baked), mix(env ? pmremTexture(env, r, roughness).mul(rig.sky) : vec3(0), radiance, rig.baked)); m.setupEnvironment = () => light;
    if (S.glass) {      // a pane: nearly clear seen square on, a mirror of the sky seen along it
      const along = float(1).sub(normalView.dot(positionViewDirection).abs()).clamp(0, 1), glance = along.mul(along).mul(along);
      m.transparent = true; m.depthWrite = false; m.side = THREE.DoubleSide; m.opacityNode = mix(float(S.glass), float(0.85), glance).mul(float(1).sub(U.clay).mul(0.999).add(0.001));
    }
    if (S.glow) {
      // lit from inside: brightest at the height of the flame, and never quite still
      const beat = S.lamp ? sin(U.time.mul(7.3)).mul(0.025).add(sin(U.time.mul(13.1).add(1.7)).mul(0.02)).add(1) : float(1);
      // (paper holds its colour only while it stays under white: deep at the rim, where the light crosses more paper, yellow where the flame shows through.
      //  The glow around it is the halo's and the bloom's work, not this surface's.)
      const hue = rig.lamp.div(max(max(rig.lamp.x, rig.lamp.y), max(rig.lamp.z, 1e-4))), facing = normalView.z.max(0), hot = facing.mul(facing).mul(facing);
      m.emissiveNode = mix(hue.mul(0.72), hue.mul(vec3(1.2, 1.5, 3.0)), hot).mul(S.glow).mul(rig.glow).mul(beat).mul(T ? sample(T.albedo).g.mul(0.5).add(0.6) : float(1));
    }
    return m;
  }
  // ---- what moves through the set ----
  // No lightmap can follow someone who walks. Their stored light is the light in mid-air where they stand (the set's probes),
  // held as six colours, one for each way a surface can face, and blended by the normal: an ambient cube.
  function ambient() {
    const faces = [0, 1, 2, 3, 4, 5].map(() => uniform(new THREE.Vector3(0.07, 0.08, 0.09))), open = uniform(1);
    const node = Fn(() => { const n = normalWorld, n2 = n.mul(n); return mix(faces[1], faces[0], step(0, n.x)).mul(n2.x).add(mix(faces[3], faces[2], step(0, n.y)).mul(n2.y)).add(mix(faces[5], faces[4], step(0, n.z)).mul(n2.z)); })();
    // six: what a probe holds for one place, [+x, -x, +y, -y, +z, -z], each { sky: [r, g, b], aux: [key bounce, lantern bounce, far lanterns] }; put together as the walls' light is
    const set = (six) => {
      const sky = rig.sky.value, key = rig.key.value, lamp = rig.lamp.value, b = rig.bounce.value, far = rig.far.value; let up = 0;
      six.forEach((f, i) => {
        faces[i].value.set(f.sky[0] * sky + key.x * b.x * f.aux[0] + lamp.x * b.x * f.aux[1] + lamp.x * f.aux[2] * far, f.sky[1] * sky + key.y * b.y * f.aux[0] + lamp.y * b.y * f.aux[1] + lamp.y * f.aux[2] * far, f.sky[2] * sky + key.z * b.z * f.aux[0] + lamp.z * b.z * f.aux[1] + lamp.z * f.aux[2] * far);
        if (i === 2) up = 0.2126 * f.sky[0] + 0.7152 * f.sky[1] + 0.0722 * f.sky[2];
      });
      open.value = Math.max(0.04, Math.min(1, up / Math.max(1e-4, rig.open.value)));      // how much of the sky can be seen from here: reflections of it are dimmed by as much
    };
    return { faces, open, node, set };
  }
  // The same named surfaces on a body that moves: laid by its own UVs (nothing fixed to the world may show on it), mud and damp
  // where its colour says (red, alpha), lit by an ambient cube.
  function dynamic(name, amb) {
    const S = { ...PLAIN, ...(SURFACES[name] || {}), ...(info.materials?.[name] || {}) }, T = S.tex && TEX[S.tex] ? TEX[S.tex] : null;
    if (bare) {      // whoever walks through: their colour, the light in mid-air where they stand, the nearest lanterns
      const m = new THREE.MeshBasicNodeMaterial(); m.name = 'figure:' + name; if (S.two) m.side = THREE.DoubleSide;
      const tint = S.tint ? vec3(S.tint[0], S.tint[1], S.tint[2]) : vec3(1), albedo = (T ? texture(T.albedo, uv(0)).rgb.mul(tint) : vec3(S.flat[0], S.flat[1], S.flat[2])).mul(mask.b.sub(0.5).mul(S.shade ?? 0.2).add(1));
      m.colorNode = mix(albedo, vec3(0.45, 0.445, 0.435), U.clay).mul(amb.node.add(lanterns())); return m;
    }
    const m = new THREE.MeshStandardNodeMaterial(); m.name = 'figure:' + name; if (S.two) m.side = THREE.DoubleSide;
    const at = uv(0), flat = vec3(S.flat[0], S.flat[1], S.flat[2]), tint = S.tint ? vec3(S.tint[0], S.tint[1], S.tint[2]) : vec3(1);
    const fine = vnoise(at.mul(19)).mul(0.6).add(vnoise(at.mul(57).add(3)).mul(0.4)), piece = mask.b.sub(0.5).mul(S.shade ?? 0.2).add(1);
    let albedo = (T ? texture(T.albedo, at).rgb.mul(tint) : flat.mul(fine.mul(0.3).add(0.85))).mul(piece);
    const orm = T ? texture(T.orm, at).rgb : vec3(1, 0.85, 0); let rough = T ? orm.g.mul(S.rough ?? 1) : float(S.rough ?? 0.85);
    const dirt = S.dirt ? clamp(mask.r.mul(S.dirt).mul(rig.dirt).mul(fine.mul(0.7).add(0.65)), 0, 1) : float(0), damp = S.wet ? clamp(mask.a.mul(S.wet).mul(rig.damp.mul(2.4)), 0, 1) : float(0);
    albedo = mix(albedo, vec3(0.070, 0.058, 0.045), dirt.mul(0.7)).mul(mix(float(1), float(0.6), damp)); rough = mix(mix(rough, 0.95, dirt.mul(0.6)), rough.mul(0.55), damp);
    if (T) m.normalNode = normalMap(texture(T.normal, at), vec2(float(S.bump ?? 1).mul(rig.relief).mul(float(1).sub(U.clay))));
    m.colorNode = mix(albedo, vec3(0.45, 0.445, 0.435), U.clay); m.roughnessNode = mix(clamp(rough, 0.03, 1), 0.85, U.clay); m.metalnessNode = float(0); m.aoNode = mix(orm.r, 1, U.clay);
    let r = positionViewDirection.negate().reflect(normalView); r = pow4(roughness).mix(r, normalView).normalize().transformDirection(cameraWorldMatrix);
    const light = new BakedLight(amb.node.mul(Math.PI), env ? pmremTexture(env, r, roughness).mul(rig.sky).mul(amb.open) : vec3(0)); m.setupEnvironment = () => light;
    return m;
  }
  // Two more that move: somebody in pictures of their own (figure/persons.js), and somebody made in the studio, whose corners each
  // say their colour, roughness, metal and glow (render/geometry.js fromBuilt). Lit as the surfaces above are.
  const hurt = () => uniform(new THREE.Vector4(0, 0, 0, 0)).onObjectUpdate(({ object }, self) => { const t = object.userData.tint; if (t) self.value.copy(t); else self.value.set(0, 0, 0, 0); return self.value; });      // (a flash of colour: a blow taken)
  const inHere = (m, amb) => { let r = positionViewDirection.negate().reflect(normalView); r = pow4(roughness).mix(r, normalView).normalize().transformDirection(cameraWorldMatrix); const light = new BakedLight(amb.node.mul(Math.PI), env ? pmremTexture(env, r, roughness).mul(rig.sky).mul(amb.open) : vec3(0)); m.setupEnvironment = () => light; return m; };
  function worn(tex, amb, cloth, glow, whole = false) {      // (whole: a body with cloth and hair that are seen from within as well, figure/lifelike.js: both sides are drawn alike)
    const lit = glowing(texture(tex.albedo, uv(0)).rgb, glow), t = hurt(), albedo = mix(dyed(texture(tex.albedo, uv(0)).rgb, cloth), t.rgb, t.a.mul(0.6)).mul(whole ? float(1) : select(frontFacing, 1, 0.2));      // (the inside, seen where the skin was cut, is dark: materials.js person)
    if (bare || !tex.orm) { const m = new THREE.MeshBasicNodeMaterial(); m.name = 'person'; m.side = THREE.DoubleSide; m.shadowSide = THREE.BackSide; const own = whole ? mix(hairOn(m, tex.albedo, U, { bare: true }).color(albedo), t.rgb, t.a.mul(0.6)) : albedo; m.colorNode = mix(own, vec3(0.45, 0.445, 0.435), U.clay).mul(amb.node.add(lanterns())).add(t.rgb.mul(t.a).mul(0.3)).add(lit); return m; }
    const m = new THREE.MeshStandardNodeMaterial(), orm = texture(tex.orm, uv(0)).rgb; m.name = 'person'; m.side = THREE.DoubleSide; m.shadowSide = THREE.BackSide; m.colorNode = mix(albedo, vec3(0.45, 0.445, 0.435), U.clay); m.roughnessNode = mix(clamp(orm.g, 0.05, 1), 0.85, U.clay); m.metalnessNode = orm.b.mul(float(1).sub(U.clay)); m.aoNode = mix(orm.r, 1, U.clay);
    m.normalNode = normalMap(texture(tex.normal, uv(0)), vec2(rig.relief.mul(float(1).sub(U.clay)))); m.emissiveNode = t.rgb.mul(t.a).mul(0.35).add(lit); if (whole) m.colorNode = mix(mix(hairOn(m, tex.albedo, U).color(albedo), t.rgb, t.a.mul(0.6)), vec3(0.45, 0.445, 0.435), U.clay); return inHere(m, amb);
  }
  function sculpted(amb) {
    const t = hurt(), own = attribute('color', 'vec3'), surf = attribute('surface', 'vec4'), albedo = mix(own, t.rgb, t.a.mul(0.6));
    if (bare) { const m = new THREE.MeshBasicNodeMaterial(); m.name = 'sculpted'; m.colorNode = mix(albedo, vec3(0.45, 0.445, 0.435), U.clay).mul(amb.node.add(lanterns())).add(own.mul(surf.z).mul(4)); return m; }
    const m = new THREE.MeshStandardNodeMaterial(); m.name = 'sculpted'; m.colorNode = mix(albedo, vec3(0.45, 0.445, 0.435), U.clay); m.roughnessNode = clamp(surf.x, 0.05, 1); m.metalnessNode = surf.y; m.emissiveNode = own.mul(surf.z).mul(4).add(t.rgb.mul(t.a).mul(0.35)); return inHere(m, amb);
  }
  return { rig, material, dynamic, ambient, worn, sculpted, SURFACES, storedAt, env, baked: (irradiance, radiance) => new BakedLight(irradiance, radiance) };
}

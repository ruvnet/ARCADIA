// What things are made of, as the renderer sees it. Every surface is physically based: a base colour, how rough it is, whether it
// is metal, what it gives off. Three families:
//   made things (mesh.js: a colour and one attribute a vertex)   kit(), ground(), figure()
//   modelled assets (textures: colour, occlusion/roughness/metal, normal)   model()
//   helpers drawn over the picture (handles, the collider view)   overlay(), xray()
// The attribute on a made vertex (see mesh.js and kit.js):
//   > 0 it sways in the wind by that much       -1..0 paper that glows at dusk       -1.25 lit from within, in its own colour
//   <= -2 a material: 2 thatch, 3 wood, 4 stone, 5 plaster, 6 tile, 7 metal, 8 rubber, 9 ice, 10 glass, 11 paint (glossy)
// A thing is tinted (the editor's selection) by setting mesh.userData.tint = Vector4(r, g, b, amount).
import { THREE, TSL } from './lib.js';
import { depthBehind, pictureBehind, bentTo } from './behind.js';
import { hairOn, swayed } from './hair.js';
import { lidded } from './eyes.js';
import { living } from './alive.js';
import { SNOW, lying, thaw, crusted, glitter } from './snow.js';
const { Fn, If, float, vec2, vec3, vec4, attribute, uniform, mix, smoothstep, clamp, fract, floor, sin, cos, dot, round, max, pow, select, positionLocal, positionGeometry, positionWorld, normalWorld,
  modelWorldMatrix, modelWorldMatrixInverse, materialEmissive, materialColor, bufferAttribute, transformNormalToView, normalViewGeometry, length, step, normalize, positionView, normalView, cross, abs, sign, exp,
  texture, uv, normalMap, frontFacing, screenUV, perspectiveDepthToViewZ, cameraNear, cameraFar, cameraPosition, cameraViewMatrix, uniformArray } = TSL;

const ZERO = new THREE.Vector4(0, 0, 0, 0);
// one value per thing drawn, read from the thing itself
const tintOf = () => uniform(new THREE.Vector4()).onObjectUpdate(({ object }, self) => { self.value.copy(object.userData.tint || ZERO); });

// The clothes of somebody who came with a picture of their own (figure/persons.js) can be dyed. Which part of the picture is that cloth
// is told by its hue (cloth: { mean, axis, lo, hi, above }, worked out by tools/people); its folds and wear stay, in the new colour.
// mesh.userData.cloth = Vector4(r, g, b, amount), in linear light.
export const dyed = (albedo, cloth) => {
  if (!cloth) return albedo;
  const dye = uniform(new THREE.Vector4()).onObjectUpdate(({ object }, self) => { self.value.copy(object.userData.cloth || ZERO); }), m = cloth.mean, own = m[0] * 0.2126 + m[1] * 0.7152 + m[2] * 0.0722;
  const share = dot(albedo, vec3(...cloth.axis)).div(albedo.r.add(albedo.g).add(albedo.b).add(0.002)); let k = smoothstep(cloth.lo, cloth.hi, share).mul(dye.a);
  if (cloth.above) k = k.mul(smoothstep(cloth.above[0], cloth.above[1], positionGeometry.y));      // (a jacket, say, and not the bluish spots on the trousers below its hem)
  return mix(albedo, dye.rgb.mul(dot(albedo, vec3(0.2126, 0.7152, 0.0722)).div(own)), k);
};

// Part of somebody can give light (a lampshade): glow: { above: [y0, y1], strength }, from the same recipe. mesh.userData.glow says how much of it, 0 to 1.
export const glowing = (albedo, glow) => {
  if (!glow) return vec3(0); const k = uniform(1).onObjectUpdate(({ object }) => object.userData.glow ?? 1);
  return albedo.mul(smoothstep(glow.above[0], glow.above[1], positionGeometry.y)).mul(k).mul(glow.strength ?? 2);
};

// ---- noise the surfaces are detailed with (cheap, and the same on every machine that matters) ----
export const hash21 = /*@__PURE__*/ Fn(([p]) => fract(sin(dot(p, vec2(127.1, 311.7))).mul(43758.5453)));
// (a corner is made a whole number once more before it is asked for: a real card reckons p + 1 and the product in one go, a hair differently for the two cells that share it, and each cell then showed its edge)
const corner = (i, x, y) => hash21(floor(i.add(vec2(x + 0.5, y + 0.5))));
// (a smoothstep is always written low edge first: with the edges the other way round some shader compilers refuse it)
// On a phone the numbers are looked up: a picture holds one for each cell, 256 cells a side, and one look between four of them does what four
// sines do (a pixel of open ground asks for fourteen of these noises: fifty-six sines). Its smaller sizes settle on the middle, so grain that has
// become finer than a pixel fades where it would shimmer. Which of the two is settled by the engine before anything is made (noise.looked).
export const noise = { looked: false };
const CELLS = 256; let numbers = null;
const lookUp = () => {
  if (numbers) return numbers; const d = new Uint8Array(CELLS * CELLS); for (let y = 0, i = 0; y < CELLS; y++) for (let x = 0; x < CELLS; x++) { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; d[i++] = Math.floor((s - Math.floor(s)) * 256); }
  numbers = new THREE.DataTexture(d, CELLS, CELLS, THREE.RedFormat, THREE.UnsignedByteType); numbers.name = 'noise'; numbers.wrapS = numbers.wrapT = THREE.RepeatWrapping; numbers.magFilter = THREE.LinearFilter; numbers.minFilter = THREE.LinearMipmapLinearFilter; numbers.generateMipmaps = true; numbers.needsUpdate = true; return numbers;
};
export const vnoise = /*@__PURE__*/ Fn(([p]) => {
  const i = floor(p), f = fract(p), u = f.mul(f).mul(f.mul(-2).add(3));
  if (noise.looked) return texture(lookUp(), i.add(u).add(0.5).div(CELLS)).r;
  return mix(mix(corner(i, 0, 0), corner(i, 1, 0), u.x), mix(corner(i, 0, 1), corner(i, 1, 1), u.x), u.y);
});
const G = 2.2;                                                    // detail is authored as "how much lighter or darker to the eye"
// Relief from a height worked out in the shader (no texture): the normal leans by the slope of the height across the screen.
// It fades with distance, where the grain would be finer than a pixel and only shimmer.
export const relief = (height, scale, far = 40) => {
  const sx = positionView.dFdx(), sy = positionView.dFdy(), n = normalView, r1 = cross(sy, n), r2 = cross(n, sx), det = dot(sx, r1);
  const k = float(scale).mul(exp(positionView.z.mul(1 / far))), grad = sign(det).mul(r1.mul(height.dFdx().mul(k)).add(r2.mul(height.dFdy().mul(k))));
  return normalize(n.mul(abs(det)).sub(grad));
};

// What every material shares: the clock, the wind, the season, the hour's glow. The engine sets these each frame.
export function createShared() {
  return { time: uniform(0), wind: uniform(1), dusk: uniform(0), autumn: uniform(0), snow: uniform(0), blossom: uniform(1), waterY: uniform(-1000), reach: uniform(0), detail: uniform(1), clay: uniform(0), living: uniform(0), fires: uniform(0), melt: uniformArray(Array.from({ length: 4 }, () => new THREE.Vector4()), 'vec4'), steady: uniform(0),      // living: how much light there is in the water at night (alive.js)   steady: 1 where the picture is smoothed over time (pipeline.js)   clay: 1 shows every surface as plain grey clay, to judge form and light without colour
    hero: uniform(new THREE.Vector4(0, 0, 0, 0)), eye: uniform(new THREE.Vector3(0, -1e6, 0)), night: uniform(0), sunDir: uniform(new THREE.Vector3(0.5, 0.7, -0.4)), sunColor: uniform(new THREE.Color(3, 3, 3)) };
}

// o.cheap: a processor draws the picture (engine.js: SOFT). Every surface is then its plain colour under the plainest light:
// no grain worked out for each pixel, no gloss, no relief, no reflection of the sky, nothing that sways. It is the same world,
// drawn at a tenth of the cost a pixel.
export function createMaterials(U, o = {}) {
  const cheap = !!o.cheap, bare = () => null; let shine = null;      // (shine: what every model's material adds to its light, made once: model())
  const CLAY = vec3(0.45, 0.445, 0.435);
  const aux = attribute('aux', 'float'), vcol = attribute('color', 'vec3');

  // ---- made things: the colour of a point, with the grain of what it is made of ----
  const madeColor = Fn(() => {
    const a = aux, w = positionWorld, n = normalWorld, c = vec3(vcol).toVar(), h = vec2(w.x.add(w.z.mul(0.7)), w.z.sub(w.x.mul(0.7)));
    If(a.lessThan(-1.5), () => {
      const m = round(a.negate()), k = float(1).toVar();
      If(m.equal(2), () => {                                        // thatch: strands combed down the slope, weathered
        const flat = dot(n.xz, n.xz).lessThan(0.0004), dir = select(flat, vec2(1, 0), n.xz.normalize()), across = dot(w.xz, vec2(dir.y.negate(), dir.x)), down = dot(w.xz, dir).mul(0.5).add(w.y);
        k.mulAssign(vnoise(vec2(across.mul(24), down.mul(1.3))).mul(0.40).mul(vnoise(vec2(across.mul(7), down.mul(0.6))).mul(0.8).add(0.6)).add(0.74));
        k.mulAssign(smoothstep(0, 0.5, fract(down.mul(1.7).add(vnoise(vec2(across.mul(1.5), 0)).mul(0.8)))).mul(0.10).add(0.90));
      }).ElseIf(m.equal(3), () => {                                 // wood: grain along the piece
        k.mulAssign(vnoise(vec2(h.x.add(h.y).mul(8), w.y)).mul(0.34).add(0.78)); k.mulAssign(vnoise(h.mul(2).add(w.y)).mul(0.10).add(0.94));
      }).ElseIf(m.equal(4), () => {                                 // stone: blotches and speckle, moss where it faces the sky
        k.mulAssign(vnoise(h.mul(2.1).add(w.y)).mul(0.36).add(0.76)); k.mulAssign(vnoise(h.mul(12).add(w.y.mul(9))).mul(0.20).add(0.90));
      }).ElseIf(m.equal(5), () => {                                 // plaster: stains
        k.mulAssign(vnoise(vec2(h.x.mul(1.3), w.y.mul(1.2))).mul(0.16).add(0.88)); k.mulAssign(vnoise(h.mul(19)).mul(0.07).add(0.96));
      }).ElseIf(m.equal(6), () => {                                 // tile: courses
        k.mulAssign(smoothstep(0, 0.35, fract(w.y.mul(3.3))).mul(0.26).add(0.78)); k.mulAssign(vnoise(vec2(h.x.mul(5), floor(w.y.mul(3.3)))).mul(0.18).add(0.88));
      }).ElseIf(m.equal(7), () => {                                 // metal: faint brushing
        k.mulAssign(vnoise(vec2(h.x.mul(60), w.y.mul(3))).mul(0.08).add(0.96));
      });
      c.mulAssign(pow(mix(float(1), k, U.detail), G));
      If(m.equal(4), () => { c.assign(mix(c, vec3(0.089, 0.133, 0.047), smoothstep(0.5, 0.78, vnoise(h.mul(0.8).add(3))).mul(clamp(n.y, 0, 1)).mul(0.6).mul(U.detail))); });
    });
    // leaves turn in autumn; snow lies on whatever faces the sky
    If(a.greaterThan(0.01), () => { c.assign(mix(c, vec3(c.g.mul(1.5).add(0.05), c.g.mul(0.62), c.b.mul(0.35)), U.autumn.mul(vnoise(w.xz.mul(0.35)).mul(0.5).add(0.5)).mul(0.9))); });
    If(U.snow.greaterThan(0.001), () => { c.assign(mix(c, SNOW, lying(U, w.xz).mul(0.92).mul(smoothstep(0.5, 0.85, n.y.add(vnoise(w.xz.mul(0.6)).mul(0.15)))))); });
    return c;
  });
  const madeRough = Fn(() => {
    const a = aux, m = round(a.negate());
    return select(a.greaterThan(-1.5), 0.8, select(m.equal(2), 0.96, select(m.equal(3), 0.7, select(m.equal(4), 0.9, select(m.equal(5), 0.93, select(m.equal(6), 0.5,
      select(m.equal(7), 0.34, select(m.equal(8), 0.9, select(m.equal(9), 0.07, select(m.equal(10), 0.04, select(m.equal(11), 0.2, 0.8)))))))))));
  });
  const madeMetal = Fn(() => select(aux.lessThan(-1.5).and(round(aux.negate()).equal(7)), 1, 0));
  const madeGlow = Fn(() => {
    const a = aux, paper = a.lessThan(-0.01).and(a.greaterThan(-1.1)), lit = a.lessThanEqual(-1.1).and(a.greaterThan(-1.5));
    return select(lit, vcol.mul(5), select(paper, vec3(4.0, 2.1, 0.55).mul(a.negate()).mul(U.dusk), vec3(0)));
  });
  // wind: a slow gust across the land and a quicker shiver, by how much the vertex is allowed to move
  const sway = Fn(() => {
    const a = max(aux, 0), w = modelWorldMatrix.mul(vec4(positionLocal, 1)).xyz, ph = U.time.mul(1.6).add(w.x.mul(0.35)).add(w.z.mul(0.27)), gust = sin(U.time.mul(0.6).add(w.x.mul(0.07)).add(w.z.mul(0.05)));
    const off = vec3(sin(ph).mul(0.07).add(gust.mul(0.06)), 0, cos(ph.mul(0.8)).mul(0.06)).mul(a).mul(U.wind);
    return positionLocal.add(modelWorldMatrixInverse.mul(vec4(off, 0)).xyz);
  });
  const withTint = (color, tint) => mix(color, tint.rgb, tint.a);
  // light through something thin: seen against the sun, a leaf or a blade glows in its own colour
  const through = (color, amount) => { const v = normalize(positionWorld.sub(cameraPosition)); return color.mul(U.sunColor).mul(pow(max(dot(v, U.sunDir), 0), 4).mul(0.09)).mul(amount); };
  // the land and what lies on it: broad patches, mottling, and fine grain, so a floor is a surface and not a flat colour
  const grain = Fn(() => { const w = positionWorld; return vnoise(w.xz.mul(0.31)).mul(0.5).add(vnoise(w.xz.mul(2.9).add(13)).mul(0.3)).add(vnoise(w.xz.mul(23).add(5)).mul(0.2)); });
  // (what a world has none of, water or snow, is not worked out in it; nor are the layers of a slope on the level)
  const wetness = Fn(() => { const k = float(0).toVar(); If(U.waterY.greaterThan(-900), () => { k.assign(float(1).sub(smoothstep(U.waterY.add(0.06), U.waterY.add(0.5), positionWorld.y.add(vnoise(positionWorld.xz.mul(1.3)).mul(0.14)))).mul(smoothstep(U.waterY.sub(1.5), U.waterY.sub(0.25), positionWorld.y))); });      // (what lies deeper does not shine: there is water on it, not a wet skin)
 return k; });
  const snowy = Fn(() => lying(U, positionWorld.xz).mul(0.92).mul(smoothstep(0.5, 0.85, normalWorld.y.add(vnoise(positionWorld.xz.mul(0.6)).mul(0.15)))));      // how much of the land is white at a pixel
  const landColor = Fn(() => {
    const w = positionWorld, n = normalWorld, g = grain(), c = vec3(vcol).mul(pow(mix(float(1), g.mul(0.36).add(0.82), U.detail), G)).toVar();
    // steep ground shows its layers; ground the water laps is wet and dark
    const steep = float(1).sub(smoothstep(0.7, 0.9, n.y.add(g.sub(0.5).mul(0.14)))).toVar();
    If(steep.greaterThan(0.004), () => { const bed = w.y.mul(2.6).add(vnoise(w.xz.mul(0.22)).mul(2.4)).add(vnoise(w.xz.mul(0.021)).mul(26)).toVar(), strata = vnoise(vec2(bed, 0.5)).mul(0.34).add(0.8), near = float(1).sub(smoothstep(70, 300, positionView.length())).mul(vnoise(w.xz.mul(0.047).add(3)).mul(0.9).add(0.25)); c.mulAssign(pow(mix(float(1), strata, steep.mul(U.detail).mul(near)), G)); });
    c.mulAssign(mix(float(1), float(0.5), wetness()));
    // (where a fire has thawed it the ground is wet, and what grows on it green)
    If(U.snow.greaterThan(0.001), () => { const hot = thaw(U, w.xz).toVar(), lum = dot(c, vec3(0.3, 0.6, 0.1)); c.assign(mix(c, lum.mul(vec3(0.60, 1.12, 0.34)).add(vec3(0, 0.012, 0)).mul(0.72), hot.mul(U.snow).mul(0.55))); c.assign(mix(c, SNOW.mul(noise.looked ? float(1) : crusted(U, w, n, positionView.length()).tone), snowy())); });
    return c;
  });

  // (the plain colour of a made point: its own, white where snow lies on what faces the sky)
  const plainColor = Fn(() => mix(vec3(vcol), SNOW, lying(U, positionWorld.xz).mul(0.92).mul(smoothstep(0.5, 0.85, normalWorld.y))));
  const plain = (colorNode, glowNode, o = {}) => { const m = new THREE.MeshLambertNodeMaterial(); m.colorNode = mix(colorNode, CLAY, U.clay); if (glowNode) m.emissiveNode = glowNode; m.setupEnvironment = () => null; m.side = o.side ?? THREE.FrontSide; m.name = o.name || 'plain'; return m; };
  // What stands in water is wet as high as the water runs up it: darker, the more the rougher it is, and shining (ADR-027). U.reach says how far
  // above the water's rest that is: a hand's breadth by a pond, a wave's height in a sea. Its edge is uneven.
  const soaked = Fn(() => { const k = float(0).toVar(); If(U.waterY.greaterThan(-900).and(U.reach.greaterThan(0)), () => { const w = positionWorld, edge = U.reach.mul(0.5).add(0.03), top = U.waterY.add(U.reach), y = w.y.add(vnoise(w.xz.mul(2.1).add(w.y.mul(1.3))).sub(0.5).mul(edge)); k.assign(smoothstep(top, top.sub(edge), y).mul(smoothstep(U.waterY.sub(1.5), U.waterY.sub(0.25), w.y))); }); return k; });
  const made = (o = {}) => {
    if (cheap) { const tint = tintOf(), m = plain(withTint(plainColor(), tint), madeGlow().add(tint.rgb.mul(tint.a).mul(0.5)), o); if (o.offset) { m.polygonOffset = true; m.polygonOffsetFactor = -o.offset; m.polygonOffsetUnits = -o.offset * 2; } if (o.soft) m.normalNode = normalViewGeometry; return m; }
    const m = new THREE.MeshStandardNodeMaterial(), tint = tintOf();
    m.colorNode = mix(withTint(o.land ? landColor() : madeColor(), tint), CLAY, U.clay); m.roughnessNode = o.land ? mix(noise.looked ? float((o.rough ?? 0.84) + 0.08) : grain().mul(0.16).add(o.rough ?? 0.84), float(0.22), wetness()) : o.rough != null ? float(o.rough) : madeRough(); m.metalnessNode = o.metal ? madeMetal() : float(0);
    if (o.soaks) { const wet = soaked(), dry = m.roughnessNode; m.colorNode = mix(withTint(madeColor(), tint).mul(mix(float(1), mix(float(0.9), float(0.56), smoothstep(0.3, 0.9, dry)), wet)), CLAY, U.clay); m.roughnessNode = mix(dry, dry.mul(0.3).max(0.08), wet); }
    if (o.land) m.normalNode = relief(vnoise(positionWorld.xz.mul(14)).mul(0.5).add(vnoise(positionWorld.xz.mul(47)).mul(0.5)), 0.0035, 22);
    if (o.land && !noise.looked) { const flat = m.normalNode; m.normalNode = Fn(() => { const n = vec3(flat).toVar(); If(U.snow.greaterThan(0.001), () => { const k = snowy().toVar(), at = crusted(U, positionWorld, normalWorld, positionView.length()); n.assign(normalize(mix(n, normalViewGeometry.add(cameraViewMatrix.mul(vec4(at.lean, 0)).xyz), k))); }); return n; })(); glitter(m, U, snowy()); }
    m.emissiveNode = o.soft ? madeGlow().add(tint.rgb.mul(tint.a).mul(0.5)).add(through(madeColor(), max(aux, 0).min(1))) : madeGlow().add(tint.rgb.mul(tint.a).mul(0.5)); if (o.sway) m.positionNode = sway();
    if (o.offset) { m.polygonOffset = true; m.polygonOffsetFactor = -o.offset; m.polygonOffsetUnits = -o.offset * 2; }
    m.side = o.side ?? THREE.FrontSide; m.name = o.name || 'made'; if (o.soft) m.normalNode = normalViewGeometry;      // a normal given by hand is not turned round on the back of a leaf
    return m;
  };

  const M = {
    U,
    kit: made({ sway: true, metal: true, soaks: true, name: 'kit' }),                       // shapes, buildings, plants: anything built in code
    leaf: made({ sway: true, side: THREE.DoubleSide, soft: true, soaks: true, name: 'leaf' }),      // foliage is seen from both sides, and lit as the soft mass its normals describe
    ground: made({ land: true, rough: 0.86, name: 'ground' }),                 // the land itself
    decal: made({ land: true, rough: 0.78, offset: 2, name: 'decal' }),        // slabs and paint lying on the land: never fights it for depth
    figure: made({ name: 'figure' }),                                          // people: skinned, no wind
    // the floor of the bench a model is worked on: plain, with a metre grid that fades towards the edge
    bench: (() => {
      const m = cheap ? new THREE.MeshLambertNodeMaterial() : new THREE.MeshStandardNodeMaterial(), w = positionWorld, line = (v, width) => float(1).sub(smoothstep(0, width, abs(fract(v.add(0.5)).sub(0.5)))), d = length(w.xz);
      const fine = max(line(w.x.mul(10), 0.035), line(w.z.mul(10), 0.035)).mul(float(1).sub(smoothstep(1.5, 4, d))), metre = max(line(w.x, 0.012), line(w.z, 0.012)), fade = float(1).sub(smoothstep(6, 24, d));
      m.colorNode = mix(vec3(0.115, 0.125, 0.12), vec3(0.34, 0.37, 0.35), max(fine.mul(0.35), metre.mul(0.8)).mul(fade)); if (cheap) m.setupEnvironment = () => null; else { m.roughnessNode = float(0.9); m.metalnessNode = float(0); } m.name = 'bench';
      return m;
    })(),
    // a handle or a guide, drawn over everything in its own colour (userData.tint is the colour here, all of it)
    overlay: (() => { const m = new THREE.MeshBasicNodeMaterial(), t = tintOf(); m.colorNode = t.rgb; m.opacityNode = t.a; m.transparent = true; m.depthTest = false; m.depthWrite = false; m.toneMapped = false; m.fog = false; m.side = THREE.DoubleSide; m.name = 'overlay'; return m; })(),
    // what physics sees, laid over the thing
    xray: (() => { const m = new THREE.MeshBasicNodeMaterial(); m.colorNode = vcol; m.opacityNode = float(0.5); m.transparent = true; m.depthWrite = false; m.fog = false; m.name = 'xray'; return m; })(),
    // a modelled asset. m: one material of a mesh pack (assets.js); tex: { albedo, orm, normal } textures or null. (What they all have in common is one and the same node: three.js
    // knows a shader by its nodes, and thirty models that differ only in their pictures are then one shader and not thirty)
    model(m, tex) {
      shine ||= (() => { const t = tintOf(), of = t.rgb.mul(t.a).mul(0.6); return { still: materialEmissive.add(of), glowing: materialEmissive.mul(uniform(1).onObjectUpdate(({ object }) => object.userData.glow ?? 1)).add(of) }; })();
      if (cheap) {      // its colour picture and nothing else (the other two are not even fetched: assets.js)
        const mat = new THREE.MeshLambertNodeMaterial(), b = m.base || [1, 1, 1, 1]; mat.color.setRGB(b[0], b[1], b[2]); mat.opacity = b[3] ?? 1; if (tex.albedo) mat.map = tex.albedo;
        if (m.emissive) mat.emissive.setRGB(m.emissive[0], m.emissive[1], m.emissive[2]); if (m.lit) mat.emissiveMap = tex.albedo; if (m.blend) { mat.transparent = true; mat.depthWrite = false; } if (m.cut) { mat.alphaTest = m.cut; mat.side = THREE.DoubleSide; }
        if (m.paint && tex.albedo) mat.colorNode = vec4(dyed(materialColor.rgb, m.paint), materialColor.a);
        mat.emissiveNode = shine.still; mat.setupEnvironment = bare; mat.name = 'model'; return mat;
      }
      const mat = new THREE.MeshStandardNodeMaterial(), b = m.base || [1, 1, 1, 1];
      mat.color.setRGB(b[0], b[1], b[2]); mat.opacity = b[3] ?? 1; mat.roughness = m.rough ?? 1; mat.metalness = m.metal ?? (tex.orm ? 1 : 0);
      if (tex.albedo) mat.map = tex.albedo;
      if (tex.orm) { mat.aoMap = tex.orm; mat.aoMapIntensity = m.ao ?? 1; mat.roughnessMap = tex.orm; mat.metalnessMap = tex.orm; }
      if (tex.normal) { mat.normalMap = tex.normal; const s = m.bump ?? 1; mat.normalScale.set(s, m.up ? -s : s); }      // (up: green points up the picture, as glTF has it, and the picture is read from the top down)
      if (m.emissive) mat.emissive.setRGB(m.emissive[0], m.emissive[1], m.emissive[2]); if (m.lit) mat.emissiveMap = tex.albedo;      // (lit: it glows in the colours of its own picture)
      if (m.blend) { mat.transparent = true; mat.depthWrite = false; } if (m.paint && tex.albedo) mat.colorNode = vec4(dyed(materialColor.rgb, m.paint), materialColor.a);      // (its paint in another colour: mesh.userData.cloth, as with people's clothes)
      if (m.cut) { mat.alphaTest = m.cut; mat.side = THREE.DoubleSide; }      // (leaves and lace: cut out of their picture)
      mat.emissiveNode = m.emissive ? shine.glowing : shine.still; mat.name = 'model';
      return mat;
    },
    // somebody who came with pictures of their own, whose clothes can be dyed (figure/persons.js)
    person(tex, cloth, glow, rim = false, whole = false) {
      // a generator makes one skin, and where it had to be cut (tools/people/rig.py) one can see in: the inside is drawn too, and is dark
      // (whole: a body of the open kit, whose hair and cloth are seen from within as well: both sides are drawn alike. figure/lifelike.js)
      const inside = whole ? float(1) : select(frontFacing, 1, 0.2), tint = tintOf(), color = withTint(dyed(texture(tex.albedo, uv(0)).rgb, cloth), vec4(tint.rgb, tint.a.mul(0.6))).mul(inside), lit = glowing(texture(tex.albedo, uv(0)).rgb, glow);
      if (cheap || !tex.orm) { const m = plain(color, tint.rgb.mul(tint.a).mul(0.3).add(lit), { name: 'person', side: THREE.DoubleSide }); m.shadowSide = THREE.BackSide; if (whole) { const h = hairOn(m, tex.albedo, U, { bare: true }); m.colorNode = mix(withTint(h.color(texture(tex.albedo, uv(0)).rgb), vec4(tint.rgb, tint.a.mul(0.6))), CLAY, U.clay); } return m; }
      const m = new THREE.MeshStandardNodeMaterial(), orm = texture(tex.orm, uv(0)).rgb, held = float(1).sub(U.clay); m.name = 'person'; m.side = THREE.DoubleSide; m.shadowSide = THREE.BackSide;
      m.colorNode = mix(color, CLAY, U.clay); m.roughnessNode = mix(clamp(orm.g, 0.05, 1), 0.85, U.clay); m.metalnessNode = orm.b.mul(held); m.aoNode = mix(orm.r, 1, U.clay);
      m.normalNode = normalMap(texture(tex.normal, uv(0)), vec2(held)); m.emissiveNode = tint.rgb.mul(tint.a).mul(0.35).add(lit);
      // (rim: somebody who is mostly seen against the sun, as whoever surfs is: its light comes round them, through hair and wet cloth, and stands as a line along their edge)
      if (whole) { const h = hairOn(m, tex.albedo, U); m.colorNode = mix(withTint(h.warm(h.color(texture(tex.albedo, uv(0)).rgb)), vec4(tint.rgb, tint.a.mul(0.6))), CLAY, U.clay); }
      if (rim) { const eye = normalize(positionView.negate()), sun = cameraViewMatrix.mul(vec4(U.sunDir, 0)).xyz, turned = clamp(dot(normalView, eye), 0, 1).oneMinus(), behind = clamp(dot(eye.negate(), sun), 0, 1); m.emissiveNode = m.emissiveNode.add(U.sunColor.mul(pow(turned, 2.4)).mul(smoothstep(-0.30, 0.40, dot(normalView, sun))).mul(behind.mul(behind)).mul(mix(vec3(1), color, 0.45)).mul(held).mul(2.2)); }
      return m;
    },
    // A surface whose corners turn about centres of their own (figure/lifelike.js: the attribute 'centre'). A corner is carried round the point its bones would take it about, by the mix of their
    // turns, as the renderer of the Kawabe page does it: flesh and cloth keep their fulness at a bent elbow and do not twist thin at a wrist. (The skeleton's own blending still gives the direction
    // a corner faces.) turns, moves: for each bone its turn, as a quaternion, and where it puts the origin, in the surface's own frame: whoever poses the bones keeps them up (figure/body.js)
    centred(m, turns, moves, swing = false) {
      const Q = uniformArray(turns, 'vec4'), T = uniformArray(moves, 'vec4'), j = attribute('skinIndex', 'uvec4'), w = attribute('skinWeight', 'vec4'), c = attribute('centre', 'vec3');
      const at0 = swing && !cheap ? lidded() : positionGeometry, rot = (q, v) => { const t = cross(q.xyz, v).mul(2); return v.add(t.mul(q.w)).add(cross(q.xyz, t)); };
      m.positionNode = Fn(() => {
        const q0 = Q.element(j.x).toVar(), q = q0.mul(w.x).toVar(), at = rot(q0, c).add(T.element(j.x).xyz).mul(w.x).toVar();
        for (const [b, s] of [[j.y, w.y], [j.z, w.z], [j.w, w.w]]) { const k = Q.element(b).toVar(); q.addAssign(k.mul(select(dot(q0, k).greaterThanEqual(0), s, s.negate()))); at.addAssign(rot(k, c).add(T.element(b).xyz).mul(s)); }
        q.assign(normalize(q)); const p = rot(q, at0.sub(c)).add(at); return swing ? swayed(p, q, rot, U) : p;
      })();
      return m;
    },
    // A model made in the studio (render/geometry.js fromBuilt). Every vertex says what it is made of: colour, roughness, metalness,
    // glow, and a finish (model/sdf.js FINISHES: 0 matte, 1 gloss, 2 metal, 3 wood, 4 stone, 5 fabric, 6 skin, 7 rubber, 8 glass, 9 glow),
    // which gives the surface its grain. mesh.userData.pick = the number of a shape to light up (the modeler's selection), or -1.
    sculpt: (() => {
      const m = new THREE.MeshStandardNodeMaterial(), tint = tintOf(), surf = attribute('surface', 'vec4'), shape = attribute('shape', 'float'), w = positionGeometry, f = round(surf.w);
      const pick = uniform(-1).onObjectUpdate(({ object }) => object.userData.pick ?? -1), picked = float(1).sub(smoothstep(0.25, 0.5, abs(shape.sub(pick))));
      if (cheap) return plain(withTint(vec3(vcol), tint), vcol.mul(surf.z).mul(4).add(tint.rgb.mul(tint.a).mul(0.5)).add(vec3(0.16, 0.75, 0.92).mul(picked).mul(0.3)), { name: 'sculpt' });
      // grain in the model's own space, so it stays put when the thing moves
      const grainOf = Fn(() => {
        const k = float(1).toVar();
        If(f.equal(3), () => { k.assign(vnoise(vec2(w.x.add(w.z).mul(26), w.y.mul(3.2))).mul(0.30).add(0.82).mul(vnoise(w.xz.mul(7).add(w.y)).mul(0.10).add(0.95))); })                 // wood: grain along the piece
          .ElseIf(f.equal(4), () => { k.assign(vnoise(w.xz.mul(9).add(w.y.mul(7))).mul(0.30).add(0.80).mul(vnoise(w.xy.mul(41).add(w.z.mul(37))).mul(0.16).add(0.92))); })                // stone: blotch and speckle
          .ElseIf(f.equal(5), () => { k.assign(sin(w.x.mul(520)).mul(sin(w.y.mul(520))).mul(0.02).add(0.985).mul(vnoise(w.xy.mul(13).add(w.z.mul(11))).mul(0.10).add(0.95))); })            // fabric: a weave, and wear
          .ElseIf(f.equal(2), () => { k.assign(vnoise(vec2(w.x.add(w.z).mul(140), w.y.mul(6))).mul(0.07).add(0.965)); })                                                                   // metal: faint brushing
          .ElseIf(f.equal(6), () => { k.assign(vnoise(w.xy.mul(60).add(w.z.mul(53))).mul(0.05).add(0.975)); });                                                                            // skin: barely there
        return mix(float(1), k, U.detail);
      });
      const g = grainOf(), base = vcol.mul(pow(g, G));
      const rim = pow(float(1).sub(clamp(dot(normalView, normalize(positionView.negate())), 0, 1)), 2.2);      // strongest where the surface turns away
      m.colorNode = mix(withTint(base, tint), CLAY, U.clay);
      m.roughnessNode = clamp(surf.x.add(float(1).sub(g).mul(0.6)), 0.03, 1); m.metalnessNode = surf.y;
      m.emissiveNode = vcol.mul(surf.z).mul(4).add(tint.rgb.mul(tint.a).mul(0.5)).add(vec3(0.16, 0.75, 0.92).mul(picked).mul(rim.mul(1.5).add(0.035))); m.name = 'sculpt';
      return m;
    })(),
    // Grass: one tuft drawn many times (mesh.js buildTuft: position is x, height fraction, z; 'tl' is how far up the blade, and its lean).
    // inst: nine numbers a tuft: x, y, z, height, yaw, seed, r, g, b (scenery.js scatterGrass; the colour is already linear here)
    grass(inst) {
      const m = new THREE.MeshStandardNodeMaterial(), tl = attribute('tl', 'vec3');
      // (in three r188 a per-instance attribute made from a plain array is bound per vertex; an instanced buffer of our own is honoured)
      const buf = m.inst = new THREE.InstancedInterleavedBuffer(inst, 9), per = (offset) => bufferAttribute(buf, 'vec3', 9, offset).setInstanced(true), ip = per(0), im = per(3), tn = per(6);
      m.positionNode = Fn(() => {
        const p = positionLocal, h = im.x.mul(float(1).sub(U.snow.mul(0.45))), c = cos(im.y), sn = sin(im.y), t = tl.x, bend = t.mul(t).mul(h);
        const l = vec3(p.x, 0, p.z).add(vec3(tl.y, 0, tl.z).mul(bend).mul(0.5));
        const w = ip.add(vec3(l.x.mul(c).add(l.z.mul(sn)), p.y.mul(h).mul(float(1).sub(t.mul(0.12).mul(length(tl.yz)))), l.z.mul(c).sub(l.x.mul(sn)))).toVar();
        const ph = U.time.mul(1.7).add(ip.x.mul(0.31)).add(ip.z.mul(0.23)).add(im.z.mul(2)), gust = sin(U.time.mul(0.6).add(ip.x.mul(0.07)).add(ip.z.mul(0.05)));
        w.x.addAssign(sin(ph).mul(0.07).add(gust.mul(0.11)).mul(bend).mul(U.wind)); w.z.addAssign(cos(ph.mul(0.8)).mul(0.05).mul(bend).mul(U.wind));
        // it parts round whoever walks through it
        const hd = w.xz.sub(U.hero.xz), hl = length(hd), push = float(1).sub(smoothstep(0.2, 1.1, hl)).mul(bend).mul(step(0.5, U.hero.w));
        w.x.addAssign(hd.x.div(max(hl, 0.06)).mul(push).mul(0.6)); w.z.addAssign(hd.y.div(max(hl, 0.06)).mul(push).mul(0.6)); w.y.subAssign(push.mul(0.25));
        return w;
      })();
      m.colorNode = Fn(() => {
        const t = tl.x, lum = dot(tn, vec3(0.3, 0.6, 0.1)), fall = mix(tn, vec3(lum.mul(1.9), lum.mul(1.18), lum.mul(0.24)), U.autumn.mul(0.7)), c = mix(fall, vec3(0.80, 0.84, 0.90), U.snow.mul(t.mul(0.55).add(0.35)));
        return mix(c.mul(0.22), c.mul(1.25).add(vec3(0.004, 0.004, 0)), pow(t, 0.7));      // dark at the root, bright at the tip
      })();
      // blades are lit like the ground they grow from, so a meadow reads as one soft surface, not as glitter
      m.normalNode = transformNormalToView(normalize(vec3(tl.y.mul(0.25), 1, tl.z.mul(0.25))));
      m.emissiveNode = through(m.colorNode, tl.x); m.roughnessNode = float(0.82); m.metalnessNode = float(0); m.side = THREE.DoubleSide; m.name = 'grass';
      return m;
    },
    // Water lying in the land (terrain.js waterMesh). It is drawn after everything solid and looks through itself at what is behind:
    // the bed shows where it is shallow, bent by the ripples; with depth the red goes first and the water's own colour takes over;
    // the sky and the sun come off the top by the angle it is seen at; foam gathers where it is thin.
    water() {
      if (cheap) { const m = plain(vec3(0.045, 0.15, 0.18), null, { name: 'water' }); m.transparent = true; m.opacity = 0.8; m.depthWrite = false; return m; }      // (still, and of one colour: looking through it costs a second picture of everything behind)
      const m = new THREE.MeshStandardNodeMaterial(), w = positionWorld;
      const ripple = Fn(() => {
        const a = w.xz.mul(0.9).add(vec2(U.time.mul(0.35), U.time.mul(0.22))), b = w.xz.mul(2.3).sub(vec2(U.time.mul(0.28), U.time.mul(0.41)));
        const e = 0.18, h = (q) => vnoise(q).add(vnoise(q.mul(2.1).add(7)).mul(0.5));
        const dx = h(a.add(vec2(e, 0))).sub(h(a.sub(vec2(e, 0)))).add(h(b.add(vec2(e, 0))).sub(h(b.sub(vec2(e, 0)))).mul(0.6)), dz = h(a.add(vec2(0, e))).sub(h(a.sub(vec2(0, e)))).add(h(b.add(vec2(0, e))).sub(h(b.sub(vec2(0, e)))).mul(0.6));
        return normalize(vec3(dx.mul(-0.2), 1, dz.mul(-0.2)));
      });
      const N = ripple(), uvR = bentTo(screenUV.add(N.xz.mul(0.03)));
      const thick = positionView.z.sub(perspectiveDepthToViewZ(depthBehind(uvR), cameraNear, cameraFar)).max(0);      // metres of water along the line of sight
      const pass = exp(thick.mul(vec3(-0.85, -0.2, -0.15))), day = float(1).sub(U.night.mul(0.94));
      const body = pictureBehind(uvR).rgb.mul(pass).add(vec3(0.012, 0.085, 0.10).mul(day).mul(float(1).sub(pass.g)));
      const foam = float(1).sub(smoothstep(0.0, 0.3, thick)).mul(smoothstep(0.3, 0.72, vnoise(w.xz.mul(3).add(vec2(U.time.mul(0.5), 0))).add(sin(thick.mul(26).sub(U.time.mul(2.2))).mul(0.22))));
      m.colorNode = vec3(0.85, 0.9, 0.92); m.backdropNode = body; m.backdropAlphaNode = float(1).sub(foam.mul(0.85)); m.normalNode = transformNormalToView(N);
      m.roughnessNode = mix(float(0.05), float(0.6), foam); m.metalnessNode = float(0); m.transparent = true; m.depthWrite = false; m.name = 'water';
      m.emissiveNode = living(U, { p: w.xz, y: w.y, deep: thick.mul(0.55), stirred: foam.mul(0.6), away: positionView.length() });
      return m;
    },
  };
  return M;
}

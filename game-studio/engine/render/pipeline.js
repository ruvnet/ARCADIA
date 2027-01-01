// How a frame is put together (ADR-001, "Frame order"). Expensive, camera-dependent work happens here; everything static was
// baked before the page loaded.
//
//   1  pre-pass      which way every surface faces, how far it is, how it moved since the last frame
//   2  occlusion     GTAO at half resolution, from the pre-pass
//   3  lit scene     the picture itself; occlusion is applied to indirect light only, and fog is part of each material
//      clouds        where a world has them (render/clouds.js): laid into the lit scene, behind and in front of what is in it; and the
//                    shade they throw is taken off the sun's light in step 3
//   4  TRAA          temporal anti-aliasing
//   4b motion blur   where a world asks for it (look.motion; render/motion.js)
//   4c specks        smoke, rain, sparks (render/particles.js), a picture of their own: what is new each frame does not survive step 4
//   5  depth of field
//   6  bloom
//   7  the film      tone mapping (AgX, or the tone a world asks for), then grade, vignette and grain. A grade that is more than
//                    balance, contrast and saturation comes as one table to look colours up in (render/grade.js)
//   8  the tracing   where a world asks for a rotoscope look (look.roto) or a painted one (look.paint): colours run together
//                    into flat shapes, light falls into bands, and ink runs along the edges of things
//
//   const P = createPipeline(renderer, scene, camera, overlayScene, { tier: 'medium' });
//   P.set({ bloom, threshold, dof, focus, range, vignette, grain, ... })      // the look, any frame
//   P.setTier('high'); P.setTone('agx'); P.setView('clay'); P.setOverlay(true); P.render();
//
// Tiers:  minimal step 3 and the film of step 7, no more  (a computer with no graphics card: every pass is paid for by the processor)
//         low     steps 3, 6 (at half its size), 7 and a short FXAA      (phones; the WebGL 2 fallback runs this at most)
//         medium  + steps 1 and 2                        (laptops)
//         high    + steps 4 and 5, and sharpening         (desktops with a GPU)
//         ultra   as high, with occlusion at full resolution
// Views (for looking at one thing at a time): final, clay, wireframe, normals, ao, overdraw. Clay is the finished picture with every
// surface turned to plain grey by its own material (the engine sets the shared `clay` value): the light is the real light.
import { THREE, TSL } from './lib.js';
import { ao } from 'three/addons/tsl/display/GTAONode.js';
import { bloom } from 'three/addons/tsl/display/BloomNode.js';
import { fxaa } from 'three/addons/tsl/display/FXAANode.js';
import { dof } from 'three/addons/tsl/display/DepthOfFieldNode.js';
import { traa } from 'three/addons/tsl/display/TRAANode.js';
import { sharpen } from 'three/addons/tsl/display/SharpenNode.js';
import { denoise } from 'three/addons/tsl/display/DenoiseNode.js';
import { godrays } from 'three/addons/tsl/display/GodraysNode.js';
import { gaussianBlur } from 'three/addons/tsl/display/GaussianBlurNode.js';
import { motionBlur, cameraBlur, TILES } from './motion.js';
const { Fn, If, min, clamp, pass, mrt, normalView, screenUV, screenSize, uniform, vec2, vec3, vec4, float, mix, smoothstep, length, fract, floor, abs, sin, dot, max, select, screenCoordinate, mx_noise_float, renderOutput, builtinAOContext, sRGBTransferOETF, velocity, packNormalToRGB, unpackRGBToNormal, sample, rtt, convertToTexture, texture3D } = TSL;

export const TIERS = ['minimal', 'low', 'medium', 'high', 'ultra'];
export const VIEWS = ['final', 'clay', 'wireframe', 'normals', 'ao', 'overdraw'];
export const TONES = { neutral: THREE.NeutralToneMapping, agx: THREE.AgXToneMapping, aces: THREE.ACESFilmicToneMapping };
const { builtinShadowContext } = TSL;      // (for the clouds' shade)

const MEASURED = new THREE.Layers();      // layer 0

export function createPipeline(renderer, scene, camera, overlayScene, o = {}) {
  const may = (id) => !o.tech || o.tech.on(id);      // each technique has a switch (../techniques.js)
  const pipe = new THREE.RenderPipeline(renderer); pipe.outputColorTransform = false;        // tone mapping happens here, at a place of our choosing
  const U = { bloom: uniform(0.4), threshold: uniform(1.0), dof: uniform(0), focus: uniform(10), range: uniform(8), vignette: uniform(0.22), grain: uniform(0.012), time: uniform(0),
    // the grade, in display values: white balance, contrast about mid grey, saturation, a tint for the dark end and one for the bright, lifted blacks
    glass: uniform(0), halo: uniform(0), rods: uniform(0), shafts: uniform(0), shaftColor: uniform(new THREE.Vector3(1, 1, 1)),
    // the tracing: how much the brush runs colours together, how far light is put into bands and how many, the ink's strength, its line's half-width in pixels (of a picture 760 high) and how far it wavers; the camera's near and far, for reading distances
    paint: uniform(0), band: uniform(0), bands: uniform(5), ink: uniform(0), line: uniform(1), boil: uniform(0.7), halftone: uniform(0), paper: uniform(0), near: uniform(0.1), far: uniform(900),
    balance: uniform(new THREE.Vector3(1, 1, 1)), contrast: uniform(1), saturation: uniform(1), shadows: uniform(new THREE.Vector3(0, 0, 0)), highlights: uniform(new THREE.Vector3(0, 0, 0)), fade: uniform(0) };
  const P = { pipe, U, tier: null, tone: 'neutral', view: 'final', overlay: false, motion: false, table: null, parts: {} };
  // what the motion blur goes by: this frame's camera and the last one's (render/motion.js)
  const M = { shutter: uniform(0), size: uniform(new THREE.Vector2(1, 1)), near: U.near, far: U.far, reach: uniform(20), back: uniform(new THREE.Matrix4()), projInv: uniform(new THREE.Matrix4()), viewInv: uniform(new THREE.Matrix4()), hero: uniform(0), tick: uniform(0) };
  const seen = { vp: new THREE.Matrix4(), at: new THREE.Vector3(), way: new THREE.Quaternion(), any: false }; let live = [], blur = null;

  // where a point of the picture is, by a size that is asked for once: three's own screenUV gives every surface a size of its own to be sent (render/cascades.js says what that costs)
  const size = uniform(new THREE.Vector2(1, 1)), here = screenCoordinate.xy.div(size);
  const LUMA = vec3(0.2126, 0.7152, 0.0722);
  const grade = (c) => {
    if (!may('grade')) return c;
    if (P.table) { const n = P.table.n; return texture3D(P.table.tex, c.clamp(0, 1).mul((n - 1) / n).add(0.5 / n)).rgb; }      // (the whole grade in one look-up)
    let g = c.mul(U.balance); const l = dot(g, LUMA);
    g = mix(vec3(l), g, U.saturation); g = g.sub(0.5).mul(U.contrast).add(0.5);
    g = g.add(U.shadows.mul(float(1).sub(smoothstep(0, 0.5, l)))).add(U.highlights.mul(smoothstep(0.5, 1, l)));
    return max(g.mul(float(1).sub(U.fade)).add(U.fade), 0);
  };
  // A phone's smoothing of edges: nine looks a pixel, five where nothing changes, and no search along the edge (the short form of FXAA, as Timothy Lottes laid it
  // out for consoles). The long form looks up to forty times where the picture is full of small things, and a meadow is all small things.
  const smoothed = (node, keep) => {
    const t = keep(rtt(node, null, null, { depthBuffer: false, type: THREE.UnsignedByteType })), px = vec2(1, 1).div(size), light = (c) => dot(c, vec3(0.299, 0.587, 0.114)); t.name = 'filmed';
    return Fn(() => {
      const at = here, look = (x, y) => light(t.sample(at.add(px.mul(vec2(x, y)))).rgb), c = t.sample(at).rgb.toVar(), m = light(c).toVar(), nw = look(-1, -1).toVar(), ne = look(1, -1).toVar(), sw = look(-1, 1).toVar(), se = look(1, 1).toVar();
      const lo = min(m, min(min(nw, ne), min(sw, se))).toVar(), hi = max(m, max(max(nw, ne), max(sw, se))).toVar();
      If(hi.sub(lo).greaterThan(max(0.04, hi.mul(0.13))), () => {
        const way = vec2(sw.add(se).sub(nw.add(ne)), nw.add(sw).sub(ne.add(se))).toVar(), soft = max(nw.add(ne).add(sw).add(se).mul(0.25 / 8), 1 / 128); way.assign(clamp(way.div(min(abs(way.x), abs(way.y)).add(soft)), vec2(-8, -8), vec2(8, 8)).mul(px));
        const a = t.sample(at.sub(way.mul(1 / 6))).rgb.add(t.sample(at.add(way.mul(1 / 6))).rgb).mul(0.5).toVar(), b = a.mul(0.5).add(t.sample(at.sub(way.mul(0.5))).rgb.add(t.sample(at.add(way.mul(0.5))).rgb).mul(0.25)).toVar(), l = light(b);
        c.assign(select(l.lessThan(lo).or(l.greaterThan(hi)), a, b)); });
      return vec4(c, 1);
    })();
  };
  // an eye in the dark sees light and hardly any colour: what is dim at night goes a pale blue, and what a lamp warms keeps its own (look.nights)
  const dark = (c) => { const l = dot(c, LUMA).toVar(), k = U.rods.mul(smoothstep(0.62, 0.10, l)).mul(smoothstep(0.16, 0.0, c.r.sub(c.b))).mul(0.72); return mix(c, vec3(0.80, 0.97, 1.32).mul(l), k); };
  // the lens: darker corners, a breath of grain; both in display values, after the film
  const lens = (c) => {
    const d = screenUV.sub(0.5), v = float(1).sub(smoothstep(0.35, 0.95, length(d).mul(1.25)).mul(U.vignette));
    const n = fract(sin(dot(screenUV.add(fract(U.time)), vec2(12.9898, 78.233))).mul(43758.5453)).sub(0.5).mul(U.grain);
    return vec4(c.rgb.mul(v).add(n), 1);
  };
  // old glass: the picture bulges a little, colours part towards the corners (red is drawn larger than blue), and the corners are soft. One look a colour in the middle, six in all
  const glassy = (node, keep) => {
    const t = keep(convertToTexture(node)), d = screenUV.sub(0.5), r2 = dot(d.mul(vec2(size.x.div(size.y), 1)), d.mul(vec2(size.x.div(size.y), 1))), bulge = U.glass.mul(0.13), full = float(1).add(bulge.mul(r2)).div(float(1).add(bulge.mul(0.62))), part = U.glass.mul(0.0085).mul(r2), at = (k) => d.mul(full).mul(float(1).add(k)).add(0.5), soft = U.glass.mul(r2).mul(2.6).div(size.y), a = vec2(soft, soft.mul(0.6)), b = vec2(soft.mul(-0.6), soft);
    const two = (k, o) => t.sample(at(k).add(o)).rgb.add(t.sample(at(k).sub(o)).rgb).mul(0.5); return vec4(two(part, a).r, two(float(0), b).g, two(part.negate(), a).b, 1);
  };
  // 8: the tracing. A rotoscope look, as if every picture had been drawn over by hand. Three things, each with its own amount:
  //   the brush  each pixel takes the average colour of whichever of the four quarters round it is the calmest (Kuwahara's
  //              filter): inside a shape the colours run together, and at an edge the calm quarter is the one that does not
  //              cross it, so edges stay. reach: how many steps a quarter runs each way (3: sixteen samples a quarter)
  //   the bands  the light of a shape falls into a few flat steps (its hue is kept), with a soft join between one and the next
  //   the ink    a line where the distance behind a pixel breaks (the edge of a thing) or the way its surface faces turns (a
  //              crease). The break is looked for in one over the distance, which runs straight across any flat surface however
  //              it lies, so a floor seen at a glancing angle is not taken for an edge. The line wavers a little, a dozen times
  //              a second, as a hand's would from one drawing to the next.
  // Everything is sized to the picture's height, so it looks alike on any screen. geo: { depth, nrm } of the measuring pass.
  const trace = (node, geo, reach, keep) => {
    const tex = keep(convertToTexture(node)), px = vec2(1, 1).div(screenSize).mul(screenSize.y.div(760).max(1)), step = px.mul(float(0.9).add(U.paint.mul(0.9))), n = (reach + 1) * (reach + 1);
    // (the quarters are weighed by how calm they are, steeply, and not picked outright: picked, neighbouring pixels take different
    // quarters and the picture goes blocky)
    let all = vec3(0), weight = float(0);
    for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      let sum = vec3(0), sq = float(0);
      for (let i = 0; i <= reach; i++) for (let j = 0; j <= reach; j++) { const c = tex.sample(screenUV.add(vec2(sx * i, sy * j).mul(step))).rgb, l = dot(c, LUMA); sum = sum.add(c); sq = sq.add(l.mul(l)); }
      const mean = sum.div(n), ml = dot(mean, LUMA), spread = sq.div(n).sub(ml.mul(ml)).max(0), r = float(1).div(spread.add(0.00003)), w = r.mul(r).mul(r).mul(r);
      all = all.add(mean.mul(w)); weight = weight.add(w);
    }
    let c = mix(tex.sample(screenUV).rgb, all.div(weight), U.paint.min(1));
    // the bands: levels at the middle of each step, joined softly where one step meets the next
    const l = dot(c, LUMA).max(0.0005), x = l.mul(U.bands).add(0.5), q = floor(x).sub(0.5).add(smoothstep(0.5 - 0.09, 0.5 + 0.09, fract(x))).div(U.bands).max(0);
    c = mix(c, c.mul(q.div(l)).min(vec3(1)), U.band);
    // dots in the shade, as a printed comic has: a grid turned half a right angle; the darker the place, the larger its dot
    { const g = screenUV.mul(screenSize).div(screenSize.y.div(760).max(1).mul(6.5)), cell = fract(vec2(g.x.add(g.y), g.x.sub(g.y)).mul(0.7071)).sub(0.5), lum = dot(c, LUMA), r = float(0.6).sub(lum).mul(0.95).clamp(0, 0.52);
      c = mix(c, c.mul(0.52), float(1).sub(smoothstep(r.sub(0.07), r.add(0.07), length(cell))).mul(U.halftone)); }
    // paper: its tooth (a fine grain and a slower mottle, both still) and its warmth
    { const at = screenUV.mul(screenSize).div(screenSize.y.div(760).max(1)), tooth = mx_noise_float(vec3(at.div(2.3), 1.7)).mul(0.6).add(mx_noise_float(vec3(at.div(11), 5.1)).mul(0.4));
      c = mix(c, c.mul(vec3(1.0, 0.972, 0.925)), U.paper.mul(0.7)).mul(float(1).sub(U.paper.mul(0.11).mul(tooth.mul(0.5).add(0.5)))); }
    if (!geo) return vec4(c, 1);
    // the ink
    const beat = floor(U.time.mul(12)), wob = vec2(mx_noise_float(vec3(screenUV.mul(screenSize).div(46), beat)), mx_noise_float(vec3(screenUV.mul(screenSize).div(46).add(31.7), beat))).mul(px).mul(U.boil), at = screenUV.add(wob);
    const inv = (uv) => U.far.sub(U.far.sub(U.near).mul(geo.depth.sample(uv).r)).div(U.near.mul(U.far)), o = px.mul(U.line), ox = vec2(o.x, 0), oy = vec2(0, o.y);
    const a0 = inv(at), bend = abs(inv(at.sub(ox)).add(inv(at.add(ox))).sub(a0.mul(2))).add(abs(inv(at.sub(oy)).add(inv(at.add(oy))).sub(a0.mul(2)))).div(a0), dist = float(1).div(a0);
    const n0 = geo.nrm(at), turn = float(1).sub(dot(n0, geo.nrm(at.sub(ox))).min(dot(n0, geo.nrm(at.add(ox)))).min(dot(n0, geo.nrm(at.sub(oy)))).min(dot(n0, geo.nrm(at.add(oy)))));
    const edge = smoothstep(0.03, 0.09, bend).max(smoothstep(0.3, 0.62, turn).mul(float(1).sub(smoothstep(50, 240, dist))));
    // (grass is in the picture and not in what is measured: where it stands in front, the line behind it is hidden)
    const shown = float(1).sub(smoothstep(1.002, 1.006, U.far.sub(U.far.sub(U.near).mul(geo.seen.sample(screenUV).r)).div(U.near.mul(U.far)).div(inv(screenUV))));
    const ink = edge.mul(U.ink).mul(shown).mul(float(1).sub(smoothstep(250, 1500, dist).mul(0.65))).min(1);
    return vec4(mix(c, mix(c.mul(0.22), vec3(0.055, 0.045, 0.07), 0.55), ink), 1);
  };
  // what everything is drawn with when only its form, or only its cost, is wanted
  const SEE = {};
  const seeing = (view) => {
    if (SEE[view]) return SEE[view];
    if (view === 'wireframe') { const m = new THREE.MeshBasicNodeMaterial(); m.colorNode = vec3(0.92, 0.80, 0.42); m.wireframe = true; m.fog = false; m.name = 'see-wire'; return (SEE.wireframe = m); }
    if (view === 'normals') { const m = new THREE.MeshBasicNodeMaterial(); m.colorNode = normalView.mul(0.5).add(0.5); m.fog = false; m.name = 'see-normals'; return (SEE.normals = m); }
    if (view === 'overdraw') { const m = new THREE.MeshBasicNodeMaterial(); m.colorNode = vec3(0.10, 0.045, 0.02); m.transparent = true; m.blending = THREE.AdditiveBlending; m.depthTest = false; m.depthWrite = false; m.side = THREE.DoubleSide; m.fog = false; m.name = 'see-overdraw'; return (SEE.overdraw = m); }
    return null;
  };

  // handles are drawn through a camera of their own: the same view, without the sub-pixel shake temporal anti-aliasing gives the main one
  const overCam = camera.clone(), preCam = camera.clone();
  function build() {
    for (const n of live) n.dispose?.(); live = []; blur = null; P.specks?.bind(null);
    const tier = P.tier, view = P.view, parts = P.parts = {}, keep = (n) => { live.push(n); return n; }, plain = view === 'wireframe' || view === 'normals' || view === 'overdraw';
    const beauty = keep(pass(scene, camera)); parts.beauty = beauty;
    let col = beauty.getTextureNode('output'), temporal = false, occ = null, shade = null;
    const bare = tier === 'minimal';
    if (P.clouds && !bare && !plain) { col = keep(rtt(P.clouds.over(col, beauty, camera, tier, keep), null, null, { depthBuffer: false })); col.name = 'cloudsLaid'; parts.clouds = true; }
    const traced = !!P.traced && view === 'final' && !bare, inked = traced && !!P.inked; let geo = null;
    if ((tier !== 'low' || inked) && !bare && !plain) {
      // 1: what the picture needs to know about itself before it is lit
      // It is drawn through a camera of its own, kept the same as the picture's (shake and all). The renderer keeps one list of
      // what to draw for each pair of scene and camera, and this pass is first asked for while the lit scene is in the middle of
      // being drawn: through the same camera it would overwrite the very list being read. It sees the default layer only
      // (far grass is drawn but not measured).
      const pre = keep(pass(scene, preCam)); pre.transparent = false; pre.setLayers(MEASURED); parts.pre = pre;
      const measure = pre.updateBefore.bind(pre); pre.updateBefore = (frame) => { preCam.copy(camera, false); return measure(frame); };
      const timed = (tier === 'high' || tier === 'ultra') && !traced;      // (a traced picture is not smoothed over time: its lines are drawn afresh each frame, and would shimmer against a picture that is)
      // (which way a surface faces is packed into 8 bits a channel, as three's own example does: half the memory of the default target)
      const moving = P.motion && view === 'final' && tier !== 'low';
      pre.setMRT(mrt(timed || moving ? { output: packNormalToRGB(normalView), velocity } : { output: packNormalToRGB(normalView) })); pre.getTexture('output').type = THREE.UnsignedByteType;
      const packed = pre.getTextureNode('output'), nrm = sample((uv) => unpackRGBToNormal(packed.sample(uv))), depth = pre.getTextureNode('depth');
      if (inked) geo = { depth, nrm: (uv) => unpackRGBToNormal(packed.sample(uv)), seen: beauty.getTextureNode('depth') };
      if (tier !== 'low') {
      const steady = timed && (view === 'final' || view === 'clay');
      if (may('ao') || view === 'ao') {
      // 2: how much of the sky each point can see. Its grain is smoothed over time where step 4 runs, and over space where it does not
      occ = keep(ao(depth, nrm, camera)); occ.resolutionScale = tier === 'ultra' ? 1 : 0.5; occ.useTemporalFiltering = steady; parts.ao = occ;
      // (the smoothing is drawn into a picture of its own first: written straight into the lit scene it would be worked out again for every surface)
      shade = steady ? occ.getTextureNode().sample(here).r : keep(rtt(keep(denoise(occ.getTextureNode(), depth, nrm, camera)))).sample(here).r;
      // 3: the lit scene takes it as shade on indirect light alone
      beauty.contextNode = builtinAOContext(shade);
      }
      const skip = globalThis.__ppSkip || '';      // (for finding a fault: leave a step out)
      // 3, still: light through the mist. From the eye to each point the key light's shadow map is asked, a dozen and a half times,
      // whether the air there is lit; where it is, the mist glows in the light's colour. At half resolution, smoothed, and only on
      // the tiers that can afford it (ADR-001: raymarched volumetrics, optional on High).
      if (steady && P.shaftLight && !skip.includes('shafts')) {
        const rays = keep(godrays(depth, camera, P.shaftLight)); rays.raymarchSteps.value = 18; rays.density.value = 1.0; rays.maxDensity.value = 0.8; rays.distanceAttenuation.value = 1.2; rays.resolutionScale = 0.5; parts.rays = rays;
        const soft = keep(gaussianBlur(rays.getTextureNode(), null, 3));
        col = col.add(soft.r.mul(U.shaftColor).mul(U.shafts));
      }
      if (steady) {
        if (!skip.includes('traa')) { const smooth = keep(traa(col, depth, pre.getTextureNode('velocity'), camera)); smooth.useSubpixelCorrection = false; col = smooth.getTextureNode(); parts.traa = smooth; temporal = true; }      // 4 (taken as the picture it resolves to: handed on as a node, the next step drew nothing)
        if (moving && !skip.includes('motion')) { blur = motionBlur({ color: col.isTextureNode ? col : keep(convertToTexture(col)), depth, velocity: pre.getTextureNode('velocity'), uniforms: M, taps: tier === 'ultra' ? 21 : 13, keep }); col = blur.node; parts.motion = blur; }      // 4b
        if (P.specks && temporal) { const lit = beauty.getTextureNode('depth'); P.specks.bind(lit); const own = keep(pass(P.specks.scene, overCam)); parts.specks = own; const t = own.getTextureNode('output'); col = vec4(col.rgb.mul(float(1).sub(t.a.clamp(0, 1))).add(t.rgb), 1); }      // 4c
        if (!skip.includes('dof') && may('dof')) { const d = keep(dof(col, beauty.getViewZNode(), U.focus, U.range, U.dof)); parts.dof = d; col = mix(col, d, smoothstep(0, 0.02, U.dof)); }      // 5
      } else if (moving) { blur = motionBlur({ color: col.isTextureNode ? col : keep(convertToTexture(col)), depth, velocity: pre.getTextureNode('velocity'), uniforms: M, taps: 9, keep }); col = blur.node; parts.motion = blur; }
      }
    }
    // a phone's blur: the camera's own movement, from how far away things are
    if (P.motion && tier === 'low' && view === 'final') { blur = cameraBlur({ color: col, depth: beauty.getTextureNode('depth'), uniforms: M, keep }); col = blur.node; parts.motion = blur; }
    let out;
    if (view === 'ao' && occ) out = vec4(vec3(shade), 1);
    else if (plain) out = vec4(sRGBTransferOETF(col.rgb), 1);
    else if (bare) out = vec4(grade(renderOutput(col, TONES[P.tone] ?? THREE.NeutralToneMapping, THREE.SRGBColorSpace).rgb), 1);      // 7 alone: the film and the grade, in the one pass that puts the picture on the screen
    else {
      const glow = !may('bloom') ? null : keep(bloom(col.min(vec3(6)), U.bloom, 0.55, U.threshold)); if (glow && tier === 'low') glow.setResolutionScale(0.25); parts.bloom = glow;      // 6 (capped: a glint should sparkle, not whiten a quarter of the screen)
      // (halation: light goes through the film, comes back from behind it, and has lost all but its red by then)
      out = renderOutput(glow ? col.add(glow.mul(vec4(vec3(1, 1, 1).add(vec3(1.5, 0.28, 0.06).mul(U.halo)), 1))) : col, TONES[P.tone] ?? THREE.NeutralToneMapping, THREE.SRGBColorSpace);                               // 7
      out = vec4(grade(dark(out.rgb)), 1);
      if (traced) { out = trace(out, geo, tier === 'low' ? 2 : 3, keep); parts.trace = true; }      // 8 (a phone's brush is a size smaller: nine samples a quarter)
    }
    if (P.overlay) { const ov = keep(pass(overlayScene, overCam)); parts.overlay = ov; const t = ov.getTextureNode('output'); out = vec4(mix(out.rgb, sRGBTransferOETF(t.rgb.div(t.a.max(0.0001))), t.a), 1); }      // (what the pass holds is colour times cover: divided back, or anything see-through would be laid on as grey)
    if ((view === 'final' || view === 'clay') && !bare) { out = temporal ? keep(sharpen(out, 1.1)) : tier === 'low' ? smoothed(out, keep) : keep(fxaa(out)); if (P.glass && may('lens')) out = glassy(out, keep); if (may('lens')) out = lens(out); }
    pipe.outputNode = out; pipe.needsUpdate = true; if (o.steady) o.steady.value = temporal ? 1 : 0;
    // 3, still: the clouds' shade is taken off the sun's light and nothing else
    if (parts.clouds && P.cloudShade) beauty.contextNode = builtinShadowContext(P.clouds.shade(), P.sunLight, beauty.contextNode);
    // (an effect that is given a sum and not a picture first draws it into one of its own, and does not let that go itself: it is let go with the rest)
    for (const n of [...live]) for (const from of [n.textureNode, n.beautyNode]) if (from?.isRTTNode && !live.includes(from)) live.push(from);
  }
  P.rebuild = () => { if (P.tier) build(); };
  P.setSpecks = (specks) => { if (P.specks === (specks || null)) return; P.specks?.bind(null); P.specks = specks || null; if (P.tier === 'high' || P.tier === 'ultra') build(); };      // (whoever draws them: { scene, bind(depth) }; asked for only while a world has any)
  P.setTier = (tier) => { if (!TIERS.includes(tier)) tier = 'medium'; if (tier === P.tier) return; P.tier = tier; build(); };
  P.setTone = (tone) => { if (!TONES[tone]) tone = 'neutral'; if (tone === P.tone) return; P.tone = tone; if (P.tier) build(); };
  P.setView = (view) => { if (!VIEWS.includes(view)) view = 'final'; if (view === P.view) return; P.view = view; scene.overrideMaterial = seeing(view); if (P.tier) build(); };
  P.setOverlay = (on) => { on = !!on; if (on === P.overlay) return; P.overlay = on; if (P.tier) build(); };
  // which light's shafts are drawn in the mist (one that throws a shadow, whose shadow map has been drawn at least once), or none
  P.setShafts = (light) => { light = light || null; if (light === P.shaftLight) return; P.shaftLight = light; if (P.tier === 'high' || P.tier === 'ultra') build(); };
  // the clouds of a world that has them (render/clouds.js), what lies between them and the eye (render/sky.js: distance), the light they shade, and whether they do; or none
  P.setClouds = (clouds, air, sun, shade = true) => { clouds = clouds || null; if (clouds === (P.clouds || null) && (!clouds || (air === P.air && sun === P.sunLight && shade === P.cloudShade))) return; P.clouds = clouds; P.air = air; P.sunLight = sun; P.cloudShade = shade; if (clouds) clouds.air = air; if (P.tier && P.tier !== 'minimal') build(); };
  // the tracing, on or off (it is built only for a world that asks for it: look.roto, look.paint)
  P.setTrace = (on, inked = on) => { on = !!on; inked = on && !!inked; if (on === !!P.traced && inked === !!P.inked) return; P.traced = on; P.inked = inked; if (P.tier && P.tier !== 'minimal') build(); };      // (inked: there are lines to draw, so the picture must be measured for them)
  // old glass, built only where a world asks for it (look.lens)
  P.setGlass = (on) => { on = !!on; if (on === !!P.glass) return; P.glass = on; if (P.tier && P.tier !== 'minimal') build(); };
  // motion blur, built only where a world asks for it; how much of a frame's movement is seen is `shutter`, any frame
  P.setMotion = (on) => { on = !!on; if (on === P.motion) return; P.motion = on; if (P.tier && P.tier !== 'minimal') build(); };
  // the grade as a table (render/grade.js bake: n by n by n colours, red fastest), or null for the plain one
  P.setTable = (data, n = 33) => {
    if (!data) { if (!P.table) return; P.table.tex.dispose(); P.table = null; if (P.tier) build(); return; }
    const fresh = !P.table || P.table.n !== n, px = fresh ? new Uint16Array(n * n * n * 4) : P.table.tex.image.data, half = THREE.DataUtils.toHalfFloat; for (let i = 0, o = 0; i < data.length; i += 3) { px[o++] = half(data[i]); px[o++] = half(data[i + 1]); px[o++] = half(data[i + 2]); px[o++] = 15360; }
    if (!fresh) { P.table.tex.needsUpdate = true; return; }
    P.table?.tex.dispose(); const tex = new THREE.Data3DTexture(px, n, n, n); tex.format = THREE.RGBAFormat; tex.type = THREE.HalfFloatType; tex.minFilter = tex.magFilter = THREE.LinearFilter; tex.wrapS = tex.wrapT = tex.wrapR = THREE.ClampToEdgeWrapping; tex.unpackAlignment = 1; tex.needsUpdate = true; P.table = { tex, n }; if (P.tier) build();
  };
  P.set = (v) => { for (const k in v) { const u = U[k]; if (!u || v[k] == null) continue; if (u.value && u.value.isVector3) u.value.set(v[k][0], v[k][1], v[k][2]); else u.value = v[k]; } };
  // v: { shutter, hero } for this frame: how much of the movement since the last one is seen, and how far off whoever is followed is
  P.render = (v) => {
    overCam.copy(camera, false); overCam.clearViewOffset?.(); renderer.getDrawingBufferSize(size.value);
    if (P.motion && blur) {
      renderer.getDrawingBufferSize(M.size.value); const h = M.size.value.y; M.reach.value = h / TILES; blur.resize(M.size.value.x, h); U.near.value = camera.near; U.far.value = camera.far;
      // a camera that jumps has not swept across what lies between: a cut in a film is not a blur
      const cut = !seen.any || seen.at.distanceTo(overCam.position) > 6 || seen.way.angleTo(overCam.quaternion) > 0.6; M.shutter.value = cut ? 0 : v?.shutter || 0; M.hero.value = v?.hero || 0; M.tick.value = (M.tick.value + 1) % 64;
      M.projInv.value.copy(overCam.projectionMatrixInverse); M.viewInv.value.copy(overCam.matrixWorld); M.back.value.copy(seen.vp);
    }
    pipe.render();
    seen.vp.multiplyMatrices(overCam.projectionMatrix, overCam.matrixWorldInverse); seen.at.copy(overCam.position); seen.way.copy(overCam.quaternion); seen.any = true;
  };
  // Every shader the next picture needs is written and compiled ahead of it, in small pieces, with the page free in between: tell(done, of) as they come. What three.js's own PassNode.compileAsync
  // does, for each of the passes that draw the world, and with a count. (Shadows are left out: those are compiled as they are drawn)
  P.compile = async (tell = () => {}) => {
    const passes = [P.parts.pre, P.parts.beauty, P.parts.specks].filter((p) => p?.scene && p.renderTarget), sum = [0, 0], at = new THREE.Vector2(); preCam.copy(camera, false); overCam.copy(camera, false);
    for (const p of passes) {
      const target = renderer.getRenderTarget(), many = renderer.getMRT(), context = renderer.contextNode, cam = p.camera, mask = cam.layers.mask, before = sum[0]; let most = 0;
      p.renderTarget.samples = p.options.samples === undefined ? renderer.samples : p.options.samples; renderer.getDrawingBufferSize(at); p.setSize(at.x, at.y); renderer.setRenderTarget(p.renderTarget); renderer.setMRT(p._mrt); if (p.contextNode !== null) renderer.contextNode = p._getContextNode(renderer); if (p._layers) cam.layers.mask = p._layers.mask;
      try { await renderer.compileAsync(p.scene, cam, null, (e) => { if (e.total > most) { sum[1] += e.total - most; most = e.total; } sum[0] = before + e.loaded; tell(sum[0], sum[1]); }); } finally { cam.layers.mask = mask; renderer.setRenderTarget(target); renderer.setMRT(many); renderer.contextNode = context; }
    }
  };
  P.dispose = () => { for (const n of live) n.dispose?.(); for (const m of Object.values(SEE)) m.dispose(); P.table?.tex.dispose(); pipe.dispose(); };
  P.setTier(o.tier || 'medium');
  return P;
}

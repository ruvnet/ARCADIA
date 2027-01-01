// Things mirrored in the water (ADR-027). The sea mirrors the sky from its picture of the sky, and the land by following a ray over the
// land's heights (land/surface.js). Neither knows of a boat, a rock, a tree or whoever stands on the shore. Here those are drawn once
// more each frame, smaller, as an eye under the water sees them looking up (render/mirrored.js), and the water looks its mirrored rays
// up in that picture.
//
//   const M = createMirror(E)
//   M.draw(level, crest) -> bool       before the frame's own picture: what stands above water at that level, drawn through the eye below.
//                                      False where there is nothing to mirror (the camera at the water or under it)
//   M.seen(P, R, rough, far) -> vec4   in a shader: what a ray from P on the water towards R (up, of length one) comes upon. rgb what
//                                      is there, a how much of the sky it stands in front of. rough: how rough the water is at P;
//                                      far: how far P is from the camera
//   M.eye                              the camera it is drawn through: render/see.js hands that one a list of its own
//   M.skips(mesh) -> bool              not drawn into it: the water, the sky, what is seen through, grass
//   M.compile(level, crest)            ahead of the first frame: the shaders of what will be in it, made ready (a promise)
//   M.rest()                           nothing is drawn this frame: the water mirrors as it does without
//   M.stats                            { on, width, height, things, ms }
//
// Where the ray goes in the picture depends on how far off the thing is that it meets: a thing at the water's edge is mirrored where
// the wave is, a hill behind it somewhere else altogether when the wave leans. So the picture is asked twice how far it is to what
// stands there, and a third time for what it looks like. (A wave that is lower than the water at rest looks from lower down: that comes
// of itself, since P is where the wave is.)
//
// Only where there is a graphics card to pay for a second picture: High and Ultra on WebGPU (land/water.js asks for it there). The
// picture has half the screen's width at most, takes in a little more than the camera does, and holds neither grass nor anything
// that is seen through. Shadows are not drawn again for it: it is lit by the maps the frame has.
import { THREE, TSL } from './lib.js';
import { eyeBelow, blank } from './mirrored.js';
const { texture, uniform, vec2, vec4, float, min, dot, smoothstep, step, mix, log2 } = TSL;

export const GLASS = { scale: 0.5, most: 1024, wide: 1.12, reach: 60 };      // share of the screen; most pixels across; how much wider than the camera; how far off the open sky is taken to be

export function createMirror(E) {
  const { renderer, scene, camera } = E.three, zero = renderer.coordinateSystem === THREE.WebGPUCoordinateSystem;
  const eye = new THREE.PerspectiveCamera(); eye.name = 'eye below the water'; eye.matrixAutoUpdate = false; eye.matrixWorldAutoUpdate = false; eye.layers.set(0);
  const target = new THREE.RenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 0 }); target.texture.name = 'mirrored'; target.texture.generateMipmaps = true; target.texture.minFilter = THREE.LinearMipmapLinearFilter; target.depthTexture = new THREE.DepthTexture(4, 4);
  // (show, blur: for whoever wants to look at what it gives, by itself and sharp: 1 and 0)
  const u = { vp: uniform(new THREE.Matrix4()), inv: uniform(new THREE.Matrix4()), lens: uniform(300), on: uniform(0), show: uniform(0), blur: uniform(1) }, out = blank(), size = new THREE.Vector2(), clear = new THREE.Color();
  const M = { eye, target, u, names: null, stats: { on: false, width: 0, height: 0, things: 0, ms: 0 } };      // (names: an empty list, for whoever wants to know what was drawn into it)

  M.skips = (q) => { const m = Array.isArray(q.material) ? q.material[0] : q.material; return !!q.userData.unmirrored || !m || m.transparent || m.depthWrite === false; };

  // where the eye is for this frame, and how large its picture: false where there is nothing to mirror
  const aim = (level, crest) => {
    camera.updateMatrixWorld(); eyeBelow({ world: camera.matrixWorld.elements, fov: camera.fov, aspect: camera.aspect, near: camera.near, far: camera.far }, level, { sink: Math.min(0.5, 0.03 + 0.35 * crest), wide: GLASS.wide, zero }, out); if (!out.ok) return false;
    eye.matrixWorld.fromArray(out.world); eye.matrixWorldInverse.fromArray(out.view); eye.projectionMatrix.fromArray(out.proj); eye.projectionMatrixInverse.copy(eye.projectionMatrix).invert(); eye.position.set(out.world[12], out.world[13], out.world[14]);
    eye.near = camera.near; eye.far = camera.far; eye.fov = camera.fov; eye.aspect = camera.aspect; eye.coordinateSystem = camera.coordinateSystem;
    renderer.getDrawingBufferSize(size); const k = Math.min(GLASS.scale, GLASS.most / Math.max(size.x, size.y, 1)), w = Math.max(64, Math.round(size.x * k)), h = Math.max(36, Math.round(size.y * k)); if (target.width !== w || target.height !== h) target.setSize(w, h); return true;
  };
  // with the renderer set to draw into it, and set back afterwards whatever happens
  const into = (f) => { const was = renderer.getRenderTarget(), many = renderer.getMRT(), auto = renderer.autoClear, alpha = renderer.getClearAlpha(); renderer.getClearColor(clear); renderer.setMRT(null); renderer.setRenderTarget(target); renderer.autoClear = true; renderer.setClearColor(0x000000, 0); const back = () => { renderer.setRenderTarget(was); renderer.setMRT(many); renderer.autoClear = auto; renderer.setClearColor(clear, alpha); }; let r; try { r = f(); } catch (e) { back(); throw e; } if (r?.then) return r.finally(back); back(); return r; };
  M.draw = (level, crest = 0) => {
    const t0 = performance.now(), ok = aim(level, crest); u.on.value = ok ? 1 : 0; M.stats.on = ok; if (!ok) return false; into(() => renderer.render(scene, eye));
    u.vp.value.fromArray(out.vp); u.inv.value.fromArray(out.inv); u.lens.value = out.proj[5] * target.height / 2; Object.assign(M.stats, { width: target.width, height: target.height }); M.stats.ms += (performance.now() - t0 - M.stats.ms) * 0.1; return true;
  };
  // every shader its picture needs, written and compiled ahead of the first frame (as render/pipeline.js does it for the frame's own pictures)
  M.compile = async (level, crest = 0) => { if (aim(level, crest)) await into(() => renderer.compileAsync(scene, eye)); };

  // ---- in a shader
  const picture = texture(target.texture), depth = texture(target.depthTexture);
  // (A picture that was drawn into is looked up from its top left, on either renderer: three.js turns it over where it lies the other way up. So down the picture is down the screen.)
  const where = (p) => { const c = u.vp.mul(vec4(p, 1)).toVar(), at = c.xy.div(c.w.max(1e-4)); return { uv: vec2(at.x.mul(0.5).add(0.5), at.y.mul(-0.5).add(0.5)), ahead: step(0.01, c.w) }; };      // (ahead: not behind that eye)
  const inside = (uv) => smoothstep(0, 0.04, min(min(uv.x, uv.x.oneMinus()), min(uv.y, uv.y.oneMinus())));
  M.seen = (P, R, rough, far) => {
    let t = far.mul(0.6).clamp(2, 40).toVar();      // (a first guess: what is mirrored stands about as far beyond the water as the water is from the eye)
    for (let i = 0; i < 2; i++) {
      const g = where(P.add(R.mul(t))), uv = g.uv.clamp(0.002, 0.998).toVar(), d = depth.sample(uv), there = picture.sample(uv).level(0).a, s = u.inv.mul(vec4(uv.x.mul(2).sub(1), uv.y.mul(-2).add(1), zero ? d : d.mul(2).sub(1), 1)), at = s.xyz.div(s.w);
      t = mix(float(GLASS.reach), dot(at.sub(P), R).clamp(0.3, GLASS.reach * 4), step(0.5, there)).toVar();
    }
    const g = where(P.add(R.mul(t))), uv = g.uv.toVar(), wide = rough.mul(rough).mul(t.div(t.add(far))).mul(u.lens).mul(2), c = picture.sample(uv.clamp(0.002, 0.998)).level(log2(wide.max(1)).min(5).mul(u.blur));
    return vec4(c.rgb, c.a).mul(inside(uv)).mul(g.ahead).mul(u.on);
  };
  M.rest = () => { u.on.value = 0; M.stats.on = false; };      // nothing is drawn into it this frame: the water mirrors as it does without
  M.dispose = () => { target.depthTexture?.dispose(); target.dispose(); };
  return M;
}

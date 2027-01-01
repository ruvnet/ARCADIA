// A picture worked out for a few of its points at a time and put together over several frames: for what is soft and dear to work out, as
// clouds are (render/clouds.js), or light in misty air. Rays go through a quarter of the screen's points each way, and each frame a
// different one of every four half-size points gets its ray; the others are carried over from the frame before, moved by how the eye and
// the thing itself have moved (Guerrilla's way, and Bavoil's before it). What is kept is then laid into the lit scene by its depth.
//
//   const K = createKept({ name, ready, drift })     one for each such thing, for as long as the thing lasts: a pipeline that is put together anew goes on where the last one was
//       ready() -> is there anything to work out yet?     idle() -> is there nothing at all to see just now? Then no ray is cast.     drift() -> { x, y } how far (metres, x and z) the thing itself has been carried by the wind so far
//   K.pass({ depth, camera, size, march }) -> node      for the pipeline to keep and let go. size: the kept picture's side, a share of the screen's
//       march(light, away) -> node      the shader of one ray: it assigns light (rgb: what is added; a: how much of what lies behind comes through) and away (x: how far off it is, metres)
//   K.sight(depth) -> { d, len, solid(), grain() }      for that shader: which way the ray goes (d; len: how long it was before it was made a unit); how far off the first solid thing is; where along its first stride to begin, 0..1
//   K.over(pass, picture, depth, leave) -> node         the picture with it laid in. leave(me, r) -> true where what is seen stands nearer than anything kept could
//   K.u    where the eye is and was, and whose turn it is (uniforms)        K.free()    let its pictures go
import { THREE, TSL } from './lib.js';
const { Fn, If, float, vec2, vec4, uniform, uv, texture, passTexture, outputStruct, property, context, abs, floor, fract, max, min, mix, clamp, dot, length, normalize, select, screenUV, perspectiveDepthToViewZ } = TSL;
const ORDER = [[0, 0], [1, 1], [1, 0], [0, 1]];          // which of every four points gets its ray, frame by frame

export function createKept(o) {
  const V3 = (x = 0, y = 0, z = 0) => uniform(new THREE.Vector3(x, y, z)), V2 = (x = 0, y = 0) => uniform(new THREE.Vector2(x, y));
  const u = { eye: V3(), fwd: V3(0, 0, -1), right: V3(1, 0, 0), up: V3(0, 1, 0), tan: V2(1, 1), near: uniform(0.1), far: uniform(900), eye0: V3(), fwd0: V3(0, 0, -1), right0: V3(1, 0, 0), up0: V3(0, 1, 0), tan0: V2(1, 1), blown: V3(), phase: V2(), beat: uniform(0), fresh: uniform(1), age: uniform(0), kept: V2(1, 1), cast: V2(1, 1) };
  // this frame's rays (cast: the light, and how far off it is), all of them put together (now: the light, and how far off the furthest thing behind it is), and that as it was a frame ago
  const T = { depthBuffer: false, type: THREE.HalfFloatType, generateMipmaps: false }, target = (a, b) => { const t = new THREE.RenderTarget(1, 1, { ...T, count: 2 }); t.textures[0].name = `${o.name}.${a}`; const d = t.textures[1]; d.name = `${o.name}.${b}`; d.format = THREE.RedFormat; d.minFilter = d.magFilter = THREE.NearestFilter; return t; };
  const cast = target('light', 'away'), now = target('now', 'limit'), was = new THREE.RenderTarget(1, 1, T); was.texture.name = `${o.name}.was`;
  let n = 0, since = 0, blew = null, state; const quad = new THREE.QuadMesh(), K = { u, cast, now, was };

  // ---- for the shader of a ray ----
  const rayAt = (at) => u.fwd.add(u.right.mul(at.x.mul(2).sub(1).mul(u.tan.x))).add(u.up.mul(float(1).sub(at.y.mul(2)).mul(u.tan.y)));      // (its length is the distance to a plane one metre off: what turns depth into distance)
  // One over how far off the furthest thing is that shows within a kept point (0: open sky): where a branch or the edge of a roof crosses
  // it, the ray goes by to the sky, and the thing itself is left out when what is kept is laid in.
  const beyondAt = (depth, at) => { let most = null; for (const [x, y] of [[-0.25, -0.25], [0.25, -0.25], [-0.25, 0.25], [0.25, 0.25]]) { const z = depth.sample(at.add(vec2(x, y).div(u.kept))).r; most = most ? max(most, z) : z; } const z = most.toVar(); return select(z.greaterThanEqual(0.9999999), float(0), float(-1).div(perspectiveDepthToViewZ(z, u.near, u.far))); };
  K.sight = (depth) => {
    const cell = floor(uv().mul(u.cast)), texel = cell.mul(2).add(u.phase), at = texel.add(0.5).div(u.kept).min(1), r = rayAt(at).toVar(), len = length(r).toVar(), d = r.div(len).toVar();
    const solid = () => { const z = beyondAt(depth, at).toVar(); return select(z.lessThanEqual(0), float(1e9), len.div(max(z, 1e-7))).toVar(); };
    const grain = () => fract(fract(dot(texel, vec2(0.06711056, 0.00583715))).mul(52.9829189).add(u.beat)).toVar();      // (Jimenez's gradient noise, moved on each time round, so that the steps never line up into bands)
    return { d, len, solid, grain };
  };

  // ---- the pictures: this frame's rays, and all of them put together ----
  class KeptPass extends THREE.Node {
    static get type() { return 'ArcadiaKept'; }
    constructor(how) {
      super('vec4'); this.updateBeforeType = THREE.NodeUpdateType.FRAME; this.how = how; this.march = new THREE.NodeMaterial(); this.march.name = `${o.name}.march`; this.settle = new THREE.NodeMaterial(); this.settle.name = `${o.name}.settle`; this.out = passTexture(this, now.textures[0]); this.limit = passTexture(this, now.textures[1]);
      for (const m of [this.march, this.settle]) m.depthTest = m.depthWrite = false;
    }
    setup(builder) {
      this.anew = true; const shared = context(builder.getSharedContext()), light = texture(cast.textures[0]), away = texture(cast.textures[1]), old0 = texture(was.texture);
      this.march.contextNode = shared; { const a = property('vec4'), b = property('vec4'); this.march.colorNode = this.how.march(a, b); this.march.outputNode = outputStruct(a, b); } this.march.needsUpdate = true;
      // Putting them together. A point that had its ray this frame takes it, softened by what was there; the others are what was seen
      // there a moment ago, wherever that now is, held within what the rays round about them say now: so nothing trails behind.
      const kept = property('vec4'), limit = property('vec4'); this.settle.contextNode = shared; this.settle.outputNode = outputStruct(kept, limit); this.settle.colorNode = Fn(() => {
        const texel = floor(uv().mul(u.kept)), cell = floor(texel.mul(0.5)), mine = abs(texel.sub(cell.mul(2)).sub(u.phase)), hit = float(1).sub(min(mine.x.add(mine.y), 1)), px = vec2(1).div(u.cast), at = cell.add(0.5).mul(px);
        const now = light.sample(at).level(0).toVar(), lo = now.toVar(), hi = now.toVar(); for (const [x, y] of [[-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [1, 1], [-1, 1], [1, -1]]) { const n = light.sample(at.add(vec2(x, y).mul(px))).level(0); lo.assign(min(lo, n)); hi.assign(max(hi, n)); }
        const near = light.sample(texel.sub(u.phase).mul(0.5).add(0.5).mul(px)).level(0), here = uv(), r = rayAt(here), d = normalize(r), p = u.eye.add(d.mul(away.sample(at).level(0).r)).sub(u.blown).sub(u.eye0);
        const z = dot(p, u.fwd0), from = vec2(dot(p, u.right0).div(z.mul(u.tan0.x)).mul(0.5).add(0.5), float(0.5).sub(dot(p, u.up0).div(z.mul(u.tan0.y)).mul(0.5))), moved = length(from.sub(here).mul(u.kept)).toVar(), calm = float(1).sub(clamp(moved.mul(4), 0, 1)).toVar();
        // (calm: 1 while the view stands still. The rays about a point are few and grainy, and hold what was seen the more loosely the less there is to go wrong: held closely, a still edge would twinkle)
        const old = old0.sample(from).level(0), room = hi.sub(lo).mul(mix(float(0.35), float(1.2), calm)).add(0.002), held = clamp(old, lo.sub(room), hi.add(room)), off = length(old.sub(held)).mul(3).min(1), good = select(z.greaterThan(0).and(from.x.greaterThan(0)).and(from.x.lessThan(1)).and(from.y.greaterThan(0)).and(from.y.lessThan(1)).and(u.fresh.lessThan(0.5)), float(1), float(0));
        const take = mix(mix(float(0.006), float(0.16), clamp(moved.mul(0.1), 0, 1)), max(mix(mix(float(0.14), float(0.07), calm), float(0.6), clamp(moved.mul(0.1), 0, 1)), float(1).div(u.age.add(1))), hit), fresh = mix(near, now, hit);
        kept.assign(mix(fresh, held, good.mul(float(1).sub(max(take, off.mul(mix(float(0.25), float(0.6), hit)))))));      // (off: how far what was seen a moment ago is from anything there now. It is let go the quicker)
        limit.assign(vec4(beyondAt(this.how.depth, texel.add(0.5).div(u.kept)), 0, 0, 1)); return vec4(0);
      })(); this.settle.needsUpdate = true;
      return this.out;
    }
    updateBefore({ renderer }) {
      const { camera: c, size: share } = this.how, size = renderer.getDrawingBufferSize(this.size ||= new THREE.Vector2()), kw = Math.max(8, Math.round(size.x * share)), kh = Math.max(8, Math.round(size.y * share)), e = c.matrixWorld.elements, set = (v, i) => v.value.set(e[i], e[i + 1], e[i + 2]), past = () => { for (const k of ['eye', 'fwd', 'right', 'up', 'tan']) u[k + '0'].value.copy(u[k].value); };
      if (n && !this.anew && o.idle?.()) { u.fresh.value = 1; return; } this.anew = false;      // (nothing is up there. Once it is drawn all the same, each time it was put together: so its shaders are there when something comes)
      if (now.width !== kw || now.height !== kh) { now.setSize(kw, kh); cast.setSize(Math.ceil(kw / 2), Math.ceil(kh / 2)); }      // (what was seen before is read by where in the picture it was, so it serves at its old size once more)
      u.kept.value.set(kw, kh); u.cast.value.set(cast.width, cast.height); if (n) past();
      set(u.right, 0); set(u.up, 4); set(u.fwd, 8); u.fwd.value.negate(); set(u.eye, 12); { const t = Math.tan(c.fov * Math.PI / 360); u.tan.value.set(t * c.aspect, t); } u.near.value = c.near; u.far.value = c.far; if (!n) { past(); u.fresh.value = 1; }
      // (the view has jumped, as when a game begins: what was seen before is of no use)
      if (u.fwd.value.dot(u.fwd0.value) < 0.9 || u.eye.value.distanceTo(u.eye0.value) > 60) u.fresh.value = 1;
      { const q = ORDER[n % 4]; u.phase.value.set(q[0], q[1]); u.beat.value = (Math.floor(n / 4) * 0.61803) % 1; const w = o.drift(); blew ||= { x: w.x, y: w.y }; u.blown.value.set(w.x - blew.x, 0, w.y - blew.y); blew.x = w.x; blew.y = w.y; }
      state = THREE.RendererUtils.resetRendererState(renderer, state); quad.name = o.name;
      renderer.setRenderTarget(cast); quad.material = this.march; quad.render(renderer); renderer.setRenderTarget(now); quad.material = this.settle; quad.render(renderer); renderer.setRenderTarget(null); if (was.width !== kw || was.height !== kh) was.setSize(kw, kh); renderer.copyTextureToTexture(now.textures[0], was.texture);
      THREE.RendererUtils.restoreRendererState(renderer, state); n++; const ready = o.ready(); since = u.fresh.value || !ready ? 0 : since + 1; u.age.value = Math.floor(since / 4); if (ready) u.fresh.value = 0;      // (age: how often a point has had a ray of its own since the last fresh start: the first few count for more)
    }
    dispose() { super.dispose(); this.march.dispose(); this.settle.dispose(); }
  }
  K.pass = (how) => new KeptPass(how);

  // The picture with what is kept laid in. What stands nearer than the thing itself is left as it is, to the very point; anything else
  // takes it from the four nearest kept points, leaving out those that were seen past something much nearer or further than itself: so
  // the edge of a hill, a roof or a wing stays sharp.
  K.over = (pass, picture, depth, leave) => Fn(() => {
    const z = depth.sample(screenUV).r, me = select(z.greaterThanEqual(0.9999999), float(0), float(-1).div(perspectiveDepthToViewZ(z, u.near, u.far))).toVar();      // one over the distance (none: 0)
    const c = vec4(picture).toVar(), before = leave(me, rayAt(screenUV));
    If(before.not(), () => {
      const q = screenUV.mul(u.kept).sub(0.5), i = floor(q), f = fract(q), laid = vec4(0).toVar(), torn = float(0).toVar(), four = [[0, 0], [1, 0], [0, 1], [1, 1]].map(([x, y]) => { const at = i.add(vec2(x + 0.5, y + 0.5)).div(u.kept).toVar(), n = pass.limit.sample(at).r, off = abs(n.sub(me)).div(max(max(n, me), 1e-7)).toVar(); torn.assign(max(torn, off)); return { at, off, w: (x ? f.x : float(1).sub(f.x)).mul(y ? f.y : float(1).sub(f.y)) }; });
      // (torn: an edge runs through these four)
      If(torn.greaterThan(0.08), () => {
        const sum = vec4(0).toVar(), all = float(0).toVar(); for (const { at, off, w: near } of four) { const w = near.add(0.002).div(off.mul(18).add(1).pow(3)).toVar(); sum.addAssign(pass.out.sample(at).mul(w)); all.addAssign(w); } laid.assign(sum.div(all));      // (no level is asked for: a pass's texture node forgets where it was to be read when it is told one)
      }).Else(() => {
        // Where none does, each place takes the mean of the four round each of its corners. Neighbouring points have their rays in different frames and
        // may not agree yet; taken two by two, so that all four turns are in every one, they never show as a pattern of dots.
        for (const [x, y] of [[-0.5, -0.5], [0.5, -0.5], [-0.5, 0.5], [0.5, 0.5]]) laid.addAssign(pass.out.sample(screenUV.add(vec2(x, y).div(u.kept))).mul(0.25));
      });
      c.assign(vec4(c.rgb.mul(laid.a).add(laid.rgb), c.a));
    });
    return c;
  })();
  K.free = () => { cast.dispose(); now.dispose(); was.dispose(); n = since = 0; blew = null; u.fresh.value = 1; };
  return K;
}

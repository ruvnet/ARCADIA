// Motion blur: what moves while the shutter is open is drawn out along the way it went, as film does.
//
// Where the frame has been measured (render/pipeline.js, step 1: how every point moved since the last frame, things and camera
// alike) it is a reconstruction filter, after McGuire and others 2012 and Guertin and others 2014. In words:
//   1  the picture is cut into tiles, and each tile finds the longest movement in it, and then the longest among its neighbours: that
//      is how far a pixel may have to look for something that swept over it
//   2  each pixel looks along that way, and along its own, at a dozen places. What it finds counts if it moved far enough to have
//      passed over this pixel, or if this pixel moved over it; how far off each one is decides which of the two is in front
// So a kick is drawn out beyond the leg's own edge, a still wall behind it stays sharp, and a still person before a rushing
// background keeps their outline.
//
// Where it has not (a phone, WebGL 2) there is a light version: only the camera's own movement, worked out from how far away each
// point is, five looks a pixel, and none for what is nearer than whoever the camera follows, who moves with it.
//
//   const M = motionBlur({ color, depth, velocity, uniforms, taps, keep });      // color: a texture node; -> { node, resize(w, h) }
//   const M = cameraBlur({ color, depth, uniforms, keep });                      // node: the picture to go on with
//
// uniforms: { shutter  how much of the last frame's movement the shutter saw (1: all of it)
//             size     the picture in pixels        near, far   the camera's
//             reach    the longest smear to either side, in pixels
//             back, projInv, viewInv      the last frame's view and projection; this one's undone
//             hero     how far off whoever is followed is (0: nobody)      tick   counts frames, so the grain of it is never the same }
import { TSL } from './lib.js';
const { Fn, vec2, vec4, float, int, screenUV, mix, clamp, abs, min, max, length, dot, select, smoothstep, fract, normalize, If, Loop, rtt, getViewPosition } = TSL;

export const TILES = 27;      // tiles to the height of the picture

// how far something is, from the depth the pass wrote (0 near, 1 far)
const away = (d, u) => u.near.mul(u.far).div(u.far.sub(u.far.sub(u.near).mul(d)));
// a grain that has no pattern the eye picks up (Jimenez 2014), another one every frame
const grain = (px, tick) => { const p = px.add(tick.mul(5.588238)); return fract(float(52.9829189).mul(fract(dot(p, vec2(0.06711056, 0.00583715))))); };
// where a point was on the last picture, if nothing but the camera has moved; as a step across the picture
const swept = (uv, d, u) => {
  const world = u.viewInv.mul(vec4(getViewPosition(uv, d, u.projInv), 1)), was = u.back.mul(vec4(world.xyz, 1)), q = was.xy.div(was.w);
  return uv.sub(vec2(q.x.mul(0.5).add(0.5), float(0.5).sub(q.y.mul(0.5))));
};

export function motionBlur({ color, depth, velocity, uniforms: u, taps = 13, keep = (n) => n }) {
  // half of what the shutter saw, in pixels, and no longer than the reach. (The sky is not measured: its movement is the camera's.)
  const half = Fn(([uv]) => {
    const v = velocity.sample(uv).level(0).xy.mul(vec2(0.5, -0.5)).toVar(); If(depth.sample(uv).r.greaterThan(0.99999), () => { v.assign(swept(uv, float(0.99999), u)); });
    v.mulAssign(u.size.mul(u.shutter).mul(0.5)); return v.mul(min(1, u.reach.div(max(length(v), 0.0001))));
  });
  const tile = vec2(u.reach).div(u.size);      // (a tile is as wide as the reach, across the picture)
  const longest = Fn(() => {
    const best = vec2(0).toVar(), far = float(0).toVar();
    Loop(6, 6, ({ i, j }) => { const v = half(screenUV.add(vec2(float(i).add(0.5).div(6).sub(0.5), float(j).add(0.5).div(6).sub(0.5)).mul(tile))).toVar(), l = dot(v, v); If(l.greaterThan(far), () => { far.assign(l); best.assign(v); }); });
    return vec4(best, 0, 1);
  });
  const tiles = keep(rtt(longest(), TILES * 2, TILES));
  const around = Fn(() => {
    const best = vec2(0).toVar(), far = float(0).toVar();
    Loop({ start: int(-1), end: int(1), type: 'int', condition: '<=' }, { start: int(-1), end: int(1), type: 'int', condition: '<=' }, ({ i, j }) => { const v = tiles.sample(screenUV.add(vec2(float(i), float(j)).mul(tile))).xy.toVar(), l = dot(v, v); If(l.greaterThan(far), () => { far.assign(l); best.assign(v); }); });
    return vec4(best, 0, 1);
  });
  const near = keep(rtt(around(), TILES * 2, TILES));
  const gather = Fn(() => {
    const X = screenUV.toVar(), px = X.mul(u.size), g = grain(px, u.tick).toVar(), here = color.sample(X).toVar(), out = here.toVar();
    const vn = near.sample(X.add(vec2(g.sub(0.5), fract(g.mul(7.13)).sub(0.5)).mul(tile).mul(0.6))).xy.toVar(), ln = length(vn).toVar();
    If(ln.greaterThan(0.6), () => {
      const vc = half(X).toVar(), lc = max(length(vc), 0.5).toVar(), zc = away(depth.sample(X).r, u).toVar(), dn = vn.div(ln).toVar();
      // the way this pixel itself is taken to have gone: its own, or where it stood nearly still, across the way of its neighbours
      const side = vec2(dn.y.negate(), dn.x), across = select(dot(side, vc).lessThan(0), side.negate(), side), dc = normalize(mix(across, vc.div(lc), clamp(lc.sub(0.5).div(1.5), 0, 1))).toVar();
      const N = taps, weight = float(N / 40).div(lc).toVar(), sum = here.rgb.mul(weight).toVar(), j = g.sub(0.5).mul(0.95).toVar();
      Loop(N, ({ i }) => {
        const t = mix(float(-1), float(1), float(i).add(j).add(1).div(N + 1)).toVar(), own = int(i).mod(int(2)).equal(int(1)), d = select(own, dc, dn).toVar(), T = abs(t).mul(select(own, lc, ln)).toVar(), S = X.add(d.mul(select(own, lc, ln)).mul(t).div(u.size)).toVar();      // (every other look goes along this pixel's own way)
        const vs = half(S).toVar(), ls = max(length(vs), 0.5).toVar(), zs = away(depth.sample(S).r, u).toVar(), ext = min(zc, zs).mul(0.04).add(0.02);
        const front = clamp(float(1).sub(zs.sub(zc).div(ext)), 0, 1), behind = clamp(float(1).sub(zc.sub(zs).div(ext)), 0, 1), wa = abs(dot(dc, d)), wb = abs(dot(vs.div(ls), d));
        const cone = (l) => clamp(float(1).sub(T.div(l)), 0, 1), lm = min(ls, lc), drum = float(1).sub(smoothstep(lm.mul(0.95), lm.mul(1.05), T));
        const w = front.mul(cone(ls)).mul(wb).add(behind.mul(cone(lc)).mul(wa)).add(drum.mul(max(wa, wb)).mul(2)).toVar();
        weight.addAssign(w); sum.addAssign(color.sample(S).level(0).rgb.mul(w));
      });
      out.assign(vec4(sum.div(weight), here.a));
    });
    return out;
  });
  return { node: keep(rtt(gather())), resize(w, h) { const n = Math.max(2, Math.ceil(w / h * TILES)); if (n === tiles.renderTarget.width) return; tiles.setSize(n, TILES); near.setSize(n, TILES); } };
}

export function cameraBlur({ color, depth, uniforms: u, taps = 5, keep = (n) => n }) {
  const free = (d) => smoothstep(u.hero.mul(1.12), u.hero.mul(1.7).add(0.01), away(d, u));      // 0 for whoever is followed and all that is nearer, 1 for what lies well beyond
  const gather = Fn(() => {
    const X = screenUV.toVar(), here = color.sample(X).toVar(), d = depth.sample(X).r.toVar(), out = here.toVar(), k = free(d).toVar();
    const v = swept(X, d.min(0.99999), u).mul(u.shutter).mul(0.5).mul(k).toVar(), l = length(v.mul(u.size)); v.mulAssign(min(1, u.reach.div(max(l, 0.0001))));
    If(l.greaterThan(0.75), () => {
      const g = grain(X.mul(u.size), u.tick).sub(0.5).toVar(), sum = here.rgb.toVar(), weight = float(1).toVar();
      Loop(taps, ({ i }) => { const S = X.add(v.mul(float(i).add(g).add(0.5).div(taps).mul(2).sub(1))).toVar(), w = free(depth.sample(S).r).toVar(); sum.addAssign(color.sample(S).level(0).rgb.mul(w)); weight.addAssign(w); });
      out.assign(vec4(sum.div(weight), here.a));
    });
    return out;
  });
  return { node: keep(rtt(gather())), resize() {} };
}

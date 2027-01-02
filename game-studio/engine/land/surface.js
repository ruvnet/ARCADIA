// What the surface of water looks like, in pieces. Each piece finds what it finds in X (what is known of the point that is seen, so far)
// and puts there what it has worked out itself. Where the surface lies, and the numbers it all works from, are water.js's.
//
// The pieces know nothing of each other but what stands in X, so one of them can be done another way: waves from a spectrum instead of a
// table, a mirror that is a picture of its own, a river with a map of how it flows.
//
//   surface(sea, fine, off, how) -> a material      sea: what createSea knows (water.js)      fine: with the picture behind the water, bent; or without      off: the parts left out (PARTS)
//                     how: { name, pieces(all) -> the pieces in their order }, for water with a shape of its own (a wave that breaks: ../surf/wall.js); sea.surf: such waves, whose left(X) says how much of the foam they have left lies here
//
//   raised    X.rest  where the speck of water that is seen lies when there are no waves      X.shoal  how much of the waves the depth leaves
//   leaning   X.big  how the waves make it lean      X.swell, X.old  how far they draw it together, now and a moment ago      X.lost  slopes too small to be seen, squared
//   wakened   X.big  with the waves on it that boats and swimmers have made
//   rippled   X.lean  the same with the wind's ripples on it      X.bubbling  where these are sharp      X.gust  where the wind strikes
//   faced     X.N  its normal      X.rough      X.fres  how much of the light it turns back, by the angle it is seen at
//   mirroring X.mirror  what is seen in it
//   murky     X.daylight  the light that falls on it      X.body  what comes back out of the deep      X.glow  what comes through the tops of waves
//   seenInto  X.through  what is seen in and under it      X.near  how far behind it the next thing lies, along the eye's ray      X.hides  how much of what lies behind it it hides (where that is not at hand)
//   foaming   X.foam  0..1      X.net  the bubbles
import { THREE, TSL } from '../render/lib.js';
import { depthBehind, pictureBehind } from '../render/behind.js';
import { living } from '../render/alive.js';
import { SWELL, MOST } from './waves.js';
const { float, vec2, vec3, varying, texture, mix, smoothstep, abs, max, dot, sin, cos, fract, pow, sqrt, exp, length, normalize, reflect, step, positionWorld, positionView, cameraPosition,
  cameraNear, cameraFar, screenUV, perspectiveDepthToViewZ, transformNormalToView, pmremTexture } = TSL;

// light that this material works out for itself: what the surface mirrors, and the sky's light on its foam
class WaterLight extends THREE.LightingNode {
  static get type() { return 'ArcadiaWaterLight'; }
  constructor(irradiance, radiance) { super(); this.irradianceNode = irradiance; this.radianceNode = radiance; }
  setup(builder) { builder.context.iblIrradiance.addAssign(this.irradianceNode); builder.context.radiance.addAssign(this.radianceNode); }
}

const GLARE = 0.5;
function raised(X, { corner, shoalAt, shape }) {
  const c = corner(), s0 = shoalAt(c.xy); X.rest = varying(c.xy, 'vRest'); X.shoal = varying(s0, 'vShoal'); X.m.positionNode = shape(X.n, c.xy, c.z, s0);
  X.w = positionWorld; X.V = normalize(cameraPosition.sub(X.w)); X.far = length(cameraPosition.sub(X.w));
}

// The waves' own lean, from their table (waves.js speck), and how far they draw the surface together. A wave too short for a pixel is left out, and counted among what is lost
function leaning(X, { uA, uB, uD, swell: open }) {
  if (open && !X.surf) { if (!X.n) { X.big = vec2(0); X.swell = X.old = X.lost = float(0); return; } const L = open.lean(X.rest), s = X.shoal, drawn = L.drawn.mul(s); X.big = L.lean.mul(s).div(max(drawn.oneMinus(), 0.34)); X.swell = drawn; X.lost = L.lost.mul(s).mul(s); X.froth = open.froth(X.rest); X.old = drawn; return; }      // (waves that the wind has raised: swell.js has them ready, and what of them is lost in a pixel too)
  const { rest, shoal } = X, rx = rest.dFdx(), ry = rest.dFdy(); let xx = float(0), zz = float(0), xz = float(0), yx = float(0), yz = float(0), old = float(0), swell = float(0), lost = float(0);
  for (let i = 0; i < X.n; i++) { const a = uA.element(i), b = uB.element(i), d = uD.element(i), th = dot(a.xy, rest).add(a.z), a1 = max(abs(dot(a.xy, rx)), abs(dot(a.xy, ry))), keep = smoothstep(0.7, 2.5, a1).oneMinus(), co = cos(th).mul(keep).mul(shoal), si = sin(th).mul(keep).mul(shoal), kd = d.x.mul(co);
    xx = xx.add(b.x.mul(b.x).mul(kd)); zz = zz.add(b.y.mul(b.y).mul(kd)); xz = xz.add(b.x.mul(b.y).mul(kd)); yx = yx.sub(a.x.mul(a.w).mul(si)); yz = yz.sub(a.y.mul(a.w).mul(si)); if (i < SWELL) { old = old.add(d.x.mul(co.mul(d.y).sub(si.mul(d.z)))); swell = swell.add(kd); } lost = lost.add(d.w.mul(keep.mul(keep).oneMinus()).mul(shoal)); }
  const ax = xx.oneMinus(), bz = zz.oneMinus(), ny = max(bz.mul(ax).sub(xz.mul(xz)), 0.08), nx = xz.negate().mul(yz).sub(bz.mul(yx)), nz = xz.negate().mul(yx).sub(ax.mul(yz));
  X.big = vec2(nx.div(ny).negate(), nz.div(ny).negate()); X.swell = swell; X.old = old; X.lost = lost;
}

// What boats, swimmers and whatever falls in have made of it (wakes.js)
function wakened(X, { wakes }) { if (!wakes) return; const l = wakes.lean(X.rest); X.big = X.big.add(l); X.lost = X.lost.add(dot(l, l).mul(0.05)); }

// The wind's ripples: one picture at several sizes, each going at the pace of waves of its length; gusts darken the water in patches
function rippled(X, { u, uRip, uAmp, rip, foamT }) {
  const { rest, shoal } = X, gust = X.gust = texture(foamT, rest.sub(u.wind.mul(u.time.mul(1.7))).div(vec2(143, 143))).b.mul(0.65).add(texture(foamT, rest.yx.add(u.wind.yx.mul(u.time.mul(0.9))).div(vec2(61, 61))).b.mul(0.35)), rough = mix(u.gusts, float(2).sub(u.gusts), smoothstep(0.25, 0.75, gust));
  let lean = X.big, lost = X.lost, bubbling = float(0); const lap = shoal.mul(0.55).add(0.45), lumps = X.fine ? 2 : 1;      // (lumps: the pictures whose waves are of the size of a breaking crest)
  for (let i = 0; i < X.layers; i++) { const r = uRip.element(i), k = uAmp.element(i), e = r.xy, q = rest.sub(u.flow), t = texture(rip, vec2(dot(q, e).mul(r.z).sub(r.w), q.x.mul(e.y).sub(q.y.mul(e.x)).mul(r.z).add(k.y))), a = k.x.mul(rough).mul(lap), l = t.rg.mul(2).sub(1).mul(rip.of.slope);
    lean = lean.add(e.mul(l.x).add(vec2(e.y, e.x.negate()).mul(l.y)).mul(a)); lost = lost.add(max(t.b.mul(rip.of.square).sub(dot(l, l)), 0).mul(a).mul(a)); if (i === lumps || i === lumps + 1) bubbling = bubbling.add(t.a.sub(0.5).mul(i > lumps ? 0.5 : 1.25)); }
  X.lean = lean; X.lost = lost; X.bubbling = bubbling;
}

// Seen along the surface, only the sides of waves that face the eye are seen: on the whole it leans towards whoever looks
function faced(X) {
  const { V, lean, lost } = X, flat = X.flat = normalize(V.xz.add(vec2(1e-5, 0))), graze = float(1).sub(V.y.clamp(0, 1)), tilt = sqrt(lost.add(1e-6)).mul(graze.mul(graze).mul(graze)).mul(1.05); X.N = normalize(vec3(lean.x.negate().add(flat.x.mul(tilt)), 1, lean.y.negate().add(flat.y.mul(tilt))));
  X.rough = pow(lost.add(0.00001), 0.25).clamp(0.03, 0.62); const NV = max(dot(X.N, V), 0.02); X.fres = pow(NV.oneMinus(), 5).mul(max(X.rough.oneMinus(), 0.3).sub(0.02)).add(0.02);
}

// What it mirrors: the sky, and the land that stands beyond (followed over the land's heights, coarser the further it goes). Where a
// second picture is drawn for it (render/mirror.js: High and Ultra), the land and everything that stands on it or floats is looked up there
function mirroring(X, { U, u, maps, glass }) {
  const { w, V, N, rough, fine, skyAt, overhead } = X, Rr = reflect(V.negate(), N), R = normalize(vec3(Rr.x, max(abs(Rr.y), 0.012), Rr.z)), twice = mix(float(1), float(0.62), step(Rr.y, 0)); let mirrored = skyAt(R, rough).mul(twice);      // (twice: a ray that went down has met the water a second time)
  const things = glass && fine && X.sheet && X.has('mirror') && X.has('reflections') ? glass.seen(w, R, rough, X.far) : null;
  // (show: what the picture gives, by itself, and purple where it gives nothing)
  if (things) mirrored = mix(mirrored.mul(things.a.oneMinus()).add(things.rgb.mul(twice)), things.rgb.add(vec3(0.5, 0, 0.5).mul(things.a.oneMinus())), glass.u.show);
  else if (maps.tone && X.has('reflections')) {
    const steps = fine ? 14 : 9, grow = fine ? 1.42 : 1.68, first = fine ? 4 : 5.5; let cover = float(0), hitFar = float(0), t = first, was = 0, over = float(0.4);      // (over: how far the ray ran above the land at the step before)
    for (let i = 0; i < steps; i++) { const p = w.add(R.mul(t)), h = maps.heightAt(p.xz).sub(p.y).toVar(), k = smoothstep(0, float(t).mul(rough.mul(0.55).add(fine ? 0.02 : 0.04)).add(0.15), h).mul(cover.oneMinus()).toVar(); cover = cover.add(k); hitFar = hitFar.add(k.mul(mix(float(was), float(t), over.div(over.add(h.max(0)).max(0.01))))); over = h.negate().max(0.01); was = t; t *= grow; }
    const at = w.add(R.mul(hitFar.div(max(cover, 0.001)))), e = maps.half / 70, hx = maps.heightAt(at.xz.add(vec2(e, 0))).sub(maps.heightAt(at.xz.sub(vec2(e, 0)))), hz = maps.heightAt(at.xz.add(vec2(0, e))).sub(maps.heightAt(at.xz.sub(vec2(0, e)))), nl = normalize(vec3(hx.negate(), 2 * e, hz.negate()));
    const lit = U.sunColor.mul(max(dot(nl, U.sunDir), 0)).mul(maps.lit ? maps.lit(vec3(at.x, maps.heightAt(at.xz).add(0.5), at.z)) : 1).div(Math.PI), seen = maps.toneAt(at.xz).mul(0.8).mul(lit.add(overhead.mul(nl.y.mul(0.4).add(0.6)))), air = float(1).sub(exp(hitFar.div(max(cover, 0.001)).mul(u.haze).pow2().negate()));
    mirrored = mix(mirrored, mix(seen, skyAt(normalize(vec3(R.x, 0.02, R.z)), float(0.5)), air), cover);
  }
  // a trough sees less of the sky than a crest does
  const stands = X.stands = w.y.sub(u.level).div(u.crest).clamp(-1, 1.4); X.mirror = mirrored.mul(stands.mul(0.12).add(1));
}

// Light on the water's own murk, from all of the sky and the sun; and the thin tops of waves, which against the sun glow in the colour water has when there is little of it
function murky(X, { U, u, maps }) {
  const { w, V, N, flat, stands, overhead } = X, sunUp = X.sunUp = U.sunDir.y.clamp(0, 1), open = X.open = maps.lit ? maps.lit(w) : float(1), daylight = X.daylight = overhead.add(U.sunColor.mul(sunUp).mul(open).div(Math.PI)); X.body = u.colour.mul(daylight).mul(stands.mul(0.5).add(1)).mul(u.murk);      // (of the light that goes into deep water a few hundredths come back, fewest from a calm lake)
  // (a sea with real slopes: what comes back out of it is brighter where it faces the sun, and where a crest has beaten air into it the water under the foam is pale)
  if (X.froth) { const sunlit = max(dot(N, U.sunDir), 0).mul(1.35).add(sunUp.mul(0.15)), facing = max(dot(N, V), 0); X.body = u.colour.mul(overhead.add(U.sunColor.mul(sunlit).mul(open).div(Math.PI))).mul(stands.mul(0.45).add(1)).mul(u.murk).mul(facing.mul(facing).mul(0.9).add(0.75)).add(mix(u.glow, vec3(dot(u.glow, vec3(0.33))), 0.3).mul(daylight).mul(smoothstep(0.03, 0.9, X.froth.x)).mul(X.froth.y).mul(1.25)); }
  const lift = stands.max(0), against = pow(max(dot(normalize(V.xz.negate()), normalize(U.sunDir.xz)), 0), 3).mul(smoothstep(0.75, 0.05, U.sunDir.y)), facing = max(dot(N.xz, flat), 0); X.glow = !X.has('scattering') ? vec3(0) : u.glow.mul(U.sunColor).mul(open).mul(lift.mul(lift)).mul(against.mul(facing.mul(2.4).add(0.35)).mul(0.5)).add(u.glow.mul(daylight).mul(lift).mul(0.10));
}

// How much water lies in the way, and what is behind it
function seenInto(X, { u, maps, rip }) {
  const { w, V, N, far, body, daylight, open, sunUp } = X, bedUnder = X.bedUnder = u.level.sub(maps.heightAt(w.xz)), slant = max(sqrt(float(1).sub(float(1).sub(V.y.mul(V.y)).mul(0.5625))), 0.3), fade = X.has('absorption') ? u.fade : vec3(0.0001);      // (slant: how steeply the eye's ray goes down once it has bent into the water)
  if (X.fine) {
    const flatView = transformNormalToView(vec3(0, 1, 0)), bend = transformNormalToView(N).xy.sub(flatView.xy), z0 = positionView.z, zOf = (uv) => perspectiveDepthToViewZ(depthBehind(uv), cameraNear, cameraFar), straight = z0.sub(zOf(screenUV)).max(0);
    const pull = !X.has('refraction') ? vec2(0) : bend.mul(straight.min(3).mul(0.055)).div(far.mul(0.05).add(1)).mul(vec2(1, -1)), uvB = screenUV.add(vec2(pull.x, pull.y)).clamp(0.001, 0.999), zB = zOf(uvB), clear = step(zB, z0.sub(0.02)), uv = mix(screenUV, uvB, clear), stretch = far.div(z0.negate()), thick = z0.sub(mix(zOf(screenUV), zB, clear)).max(0).mul(stretch);      // (if what lies at the bent place stands in front of the water, it is not looked at)
    const sunk = thick.mul(V.y.max(0.05)), pass = exp(fade.negate().mul(thick.add(sunk.mul(0.6)))), bedAt = w.sub(V.mul(thick)).xz, dance = texture(rip, bedAt.div(5.3).add(u.wind.mul(u.time.mul(0.055)))).a.mul(texture(rip, bedAt.yx.div(4.1).sub(u.wind.mul(u.time.mul(0.047)))).a), web = !X.has('caustics') ? float(0.07) : smoothstep(0.24, 0.46, dance).mul(smoothstep(0.1, 0.7, sunk)).mul(exp(sunk.mul(-0.45))).mul(open).mul(sunUp);
    X.through = pictureBehind(uv).rgb.mul(web.mul(1.1).add(0.92)).mul(pass).add(body.mul(vec3(1).sub(exp(fade.negate().mul(thick))))); X.near = straight.mul(stretch);
  } else {
    const deep = max(bedUnder, 0), L = deep.div(slant), pass = exp(fade.negate().mul(L.add(deep.mul(0.6)))), least = pass.x;      // (red goes first: what stands in the water is seen through as far as red would be, and the bed's other colours are put back from the land's own picture)
    const bed = maps.tone ? maps.toneAt(w.xz.add(N.xz.mul(deep.min(3).mul(0.6)))).mul(daylight).mul(0.62) : vec3(0.1); X.through = body.mul(vec3(1).sub(pass)).add(bed.mul(pass.sub(least))); X.near = deep.div(max(V.y, 0.2)); X.hides = least.oneMinus();
  }
}

// Foam. Three makings of it, each a number of how much; the picture of bubbles decides where within that it lies
function foaming(X, { u, foamT, surf }) {
  const { rest, swell, old, bubbling, gust, bedUnder, w, near, far } = X, drift = u.wind.mul(u.time).mul(u.still).add(u.flow.mul(2.9)), f3 = texture(foamT, rest.add(drift.mul(0.15)).div(29)), pulled = f3.rg.sub(0.3).mul(1.5), f1 = texture(foamT, rest.add(pulled).sub(drift.mul(0.35)).div(6.3)), f2 = texture(foamT, rest.yx.add(pulled).add(drift.yx.mul(0.22)).div(2.1)), net = X.net = f1.r.mul(0.62).add(f2.g.mul(0.38)).mul(f3.b.mul(0.7).add(0.65));
  const F = swell.div(u.high), back = old.div(u.high), lump = f3.b.sub(0.5).mul(1.7), blown = gust.sub(0.5).mul(1.6), breaking = smoothstep(u.breaks.sub(0.25), u.breaks.add(0.55), F.add(bubbling.mul(1.5)).add(lump).add(blown)), trail = smoothstep(u.breaks.sub(0.5), u.breaks.add(1), back.add(bubbling.mul(1.2)).add(lump).add(blown)).mul(0.6).mul(smoothstep(-1.6, 0.4, F));      // (a crest breaks here and there along its length, not all at once)
  // (where it is written down what has churned, a crest leaves that behind, and it lies as the bubbles lie, thinner and thinner)
  const kept = X.froth ? X.froth.x.mul(X.froth.y) : null, left = kept ? kept.mul(kept.mul(0.45).add(0.42)).add(lump.mul(0.10).mul(kept)).max(0) : null, trailing = left ? mix(trail, left, X.froth.y) : trail;
  const along = dot(rest, u.wind), acrossW = rest.x.mul(u.wind.y).sub(rest.y.mul(u.wind.x)), lanes = texture(foamT, vec2(acrossW.div(23), along.div(210).sub(u.time.mul(0.004)))).b, streaks = smoothstep(0.62, 0.86, lanes).mul(u.streak);
  // along the shore: a line that comes in with each wave and lies thin behind; round whatever stands in the water: by how near the eye finds something behind the surface
  const reachIn = u.deep.mul(0.33).add(0.12), dS = bedUnder.add(w.y.sub(u.level).mul(0.4)), beat = fract(u.time.mul(0.13).add(f3.b.mul(1.3)).add(gust.mul(0.8))), line = smoothstep(0.24, 0, abs(dS.div(reachIn).sub(beat.oneMinus().mul(1.25)))).mul(smoothstep(0, 0.2, beat)).mul(smoothstep(1, 0.75, beat)), wash = smoothstep(reachIn.mul(0.75), 0, dS), shore = max(wash.mul(0.72), line.mul(0.62)).mul(step(-0.4, dS)).mul(u.surf);
  const round = smoothstep(0.42, 0.02, near).mul(u.surf).mul(0.85);
  const lies = max(max(max(X.froth ? breaking.mul(f1.b.mul(0.7).add(0.5)).min(0.93) : breaking, trailing).mul(u.foam), streaks), max(shore, X.fine ? round : float(0))), much = lies.clamp(0, 1).mul(0.82); X.nets = [f1.r, f2.g, f3.b]; X.foam = !X.has('foam') ? float(0) : smoothstep(much.oneMinus().mul(0.92), much.oneMinus().mul(0.92).add(0.42), net.add(0.05)).mul(smoothstep(0, 0.1, much)).mul(mix(float(0.92), float(0.25), smoothstep(60, 500, far))).mul(smoothstep(2600, 500, far)).toVar(); if (X.froth && X.has('foam')) X.foam = X.foam.mul(mix(float(0.62), float(1), smoothstep(0.1, 0.7, X.fine ? texture(foamT, rest.add(pulled.mul(0.3)).div(0.83)).r.mul(0.6).add(f2.r.mul(0.5)) : f2.r))).toVar(); if (surf && X.has('foam')) X.foam = max(X.foam, surf.left(X)).toVar();      // (what waves that have broken left behind)
}

const ALL = { raised, leaning, wakened, rippled, faced, mirroring, murky, seenInto, foaming };
export function surface(sea, fine, off, how = null) {
  const { U, u, maps } = sea, has = (id) => !off.includes(id), m = new THREE.MeshPhysicalNodeMaterial(); m.name = (how?.name || 'sea') + (fine ? '' : ', plain'); m.ior = 1.333; m.metalness = 0;
  // the sky from a direction, blurred as a surface of that roughness blurs it. (A node of its own for each: one node is worked out once in a shader, whatever it is asked, so a shared one looks the same way for everybody)
  const skyAt = (dir, r) => { const n = pmremTexture(sea.sky(), dir, r); sea.envs.push(n); return n.mul(u.env); }, X = { m, fine, has, sheet: !how, n: !has('waves') ? 0 : fine ? MOST : SWELL, layers: !has('ripples') ? 0 : fine ? 6 : 3, skyAt, overhead: skyAt(vec3(0, 1, 0), float(1)) };      // (overhead: the light of the whole sky)
  for (const piece of how ? how.pieces(ALL) : Object.values(ALL)) piece(X, sea);
  // ---- put together
  const { w, N, rough, fres, foam, through, glow, open } = X, inside = step(max(abs(w.x), abs(w.z)), u.edge);      // (a lake or a river ends where its land does)
  m.normalNode = X.normal || transformNormalToView(normalize(mix(N, vec3(0, 1, 0), foam.mul(0.45)))); m.roughnessNode = mix(rough, float(0.85), foam); m.metalnessNode = float(0);
  // (Towards a low sun the glitter would burn the picture out over half its width: the surface turns back GLARE of the sun's own light. Foam is given the rest again by its colour.)
  m.colorNode = X.foamColor ? mix(X.foamColor, vec3(0.45, 0.445, 0.435), U.clay).div(GLARE) : mix(vec3(0.80, 0.84, 0.85), vec3(0.45, 0.445, 0.435), U.clay).mul(has('foam') ? X.net.mul(0.3).add(0.78) : 1).div(GLARE); m.setupEnvironment = () => new WaterLight((X.skylight || X.overhead).mul(Math.PI * GLARE), X.mirror);
  m.receivedShadowNode = (shadow) => (X.sunlit ? shadow.mul(X.sunlit) : shadow).mul(open).mul(GLARE);
  const seenIn = X.shine ? X.through.add(X.glow).mul(fres.oneMinus()) : through.mul(fres.oneMinus()).add(glow.mul(fres.oneMinus())); { const lit = living(U, { p: w.xz, y: w.y, deep: X.bedUnder || float(4), stirred: foam.mul(0.6), away: X.far || positionView.length() }); m.emissiveNode = X.shine ? X.shine.add(lit) : lit; }
  m.transparent = true; m.depthWrite = true; m.side = how ? THREE.DoubleSide : THREE.FrontSide; if (how) m.forceSinglePass = true; m.maskNode = (X.whole ? inside.mul(X.whole) : inside).greaterThan(0.5);
  if (fine) { m.backdropNode = seenIn; m.backdropAlphaNode = foam.oneMinus(); }
  else {      // laid over the land that is already drawn, by as much as the water hides of it. (Its own light is divided by that share, so that haze and shore fade it as they should.)
    const a = float(1).sub(X.hides.oneMinus().mul(fres.oneMinus()).mul(foam.oneMinus())).max(0.02).toVar(), lighting = m.setupLighting; m.backdropNode = seenIn; m.backdropAlphaNode = foam.oneMinus(); m.opacityNode = a.mul(smoothstep(-0.02, 0.06, X.bedUnder.add(w.y.sub(u.level)))); m.setupLighting = function (builder) { return lighting.call(this, builder).div(a); };
  }
  return m;
}

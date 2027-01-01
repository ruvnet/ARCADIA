// A blade as the graphics card works it out: the sums of sow.js again, then the wind, whoever has trodden there, the weather, and its light.
// The two must agree: tests/browser/grass_test.mjs reads back what the card made and lays it beside what sow.js says.
//
//   const S = createBladeShader(E, maps);      // maps: the textures (meadow.js)
//   S.grow(tx, tz, i)        // inside a shader: everything about one blade, as nodes     S.move(b)  the wind, feet and weather put to it
//   S.strip(b, t, tc, side)  // a corner of its strip: { at, col, n, ... }
//   S.material({ kept })     // what the strips are drawn with. kept: how to ask for a blade that pick.js has worked out (WebGPU); without it each corner works its blade out (WebGL 2)
//   S.dress(material)        // the ground's own material, wearing the meadow's colour where grass grows
//   S.G                      // the numbers that change with the frame, the device and the weather
//
// Light. A blade is thin: the side turned from the sun glows with the light that comes through it, yellower and stronger in colour than what it
// throws back, and against the sun more of it comes straight on. Its flat strip is lit as if it were rounded across. Down among the
// blades there is less sun and less sky. Far off no blade is seen by itself: its colour, the way it faces and its light go over into those of the
// ground, which wears the meadow's mean colour and is lit as a stand of blades is that face every way (and is darker the more steeply one looks
// down into it). As the blades thin out the ground between them takes on that look, and at the same rate they lose the shade at their feet: a blade
// always stands on ground of its own colour. By the time the last of them end, blade and ground are the same, so there is no line to be seen where they do.
//
// A blade narrower than a pixel is drawn a pixel wide and fainter: its own colour gives way to the meadow's mean by as much as it is too
// thin. Drawn thinner it would come and go between pixels as the view moves, and the meadow would crawl.
import { THREE, TSL } from '../render/lib.js';
import { lying, crusted, glitter } from '../render/snow.js';
import { A, B, C, D, E as E5, DIGITS, TILE, FINE, SQ } from './numbers.js';
import { KIND_ROWS } from './mixtures.js';
import { POINT, MARGIN, HIGH, THICK, OWN, LUMP } from './field.js';
import { TUSSOCK, SINK, HEADS, STALK, CLOSER, BESIDE, LONE, WIDEST } from './sow.js';
import { TURNED, WORN, FARTHER } from './turf.js';
const { fract, step, Fn, If, float, int, uint, vec2, vec3, vec4, ivec2, uvec3, uniform, attribute, texture, textureLoad, mix, smoothstep, clamp, select, floor, sin, cos, dot, cross, max, min, abs, sign, sqrt, pow, exp, length, normalize, varyingProperty, instanceIndex, cameraPosition, positionPrevious, normalView, positionViewDirection,
  positionWorld, normalWorldGeometry, diffuseColor, cameraViewMatrix, pmremTexture, fwidth } = TSL;

const TAU = Math.PI * 2, CLAY = vec3(0.45, 0.445, 0.435), SNOW = vec3(0.865, 0.888, 0.915), RIME = vec3(0.66, 0.73, 0.82), num = (v) => uint(v >>> 0);
export const LISTED = 128;      // blocks a row of the list's picture
// light that has come through a blade, as a share of what it throws back; and how a stand of blades far off takes the sun: by its height, evenly, straight through
export const THROUGH = [1.14, 1.18, 0.55], AFAR = [0.40, 0.30, 0.16], AMONG = 0.40;
// how bright a meadow is by how steeply one looks down on it (0 along it, 1 straight down): one sees further in among the blades. And how much of the light is lost down there, by how thick and how tall it stands
export const OPEN = [1.06, -0.71, 0.27], DEEP = 5.5;
export const BOTH = 0.6;      // a blade has the sky on both its faces: what falls on the one shines through to the other, so much of it as its neighbours leave. (In the shade of a house this is a third of all the light there is; a floor has it from above alone)
const SHEEN = 0.045;      // how much of the sky a blade throws back unchanged by its own colour: little by day, and by night a good part of what is seen of it
const NIGHT = [0.55, 0.40, 1.5];      // by night the light comes from all of the sky, so it is less dark among the blades: by so much for the sky's light, for the moon's, and so much more of the sheen
const WAVE = 0.26;      // how much lighter the crest of a gust is, where the grass lies over and shows its flat

// ---- the numbers (numbers.js)
const stir = /*@__PURE__*/ Fn(([h0]) => { const h = uint(h0).toVar(); h.assign(h.bitXor(h.shiftRight(num(15))).mul(num(B))); h.assign(h.bitXor(h.shiftRight(num(13))).mul(num(C))); return h.bitXor(h.shiftRight(num(16))); }).setLayout({ name: 'meadowStir', type: 'uint', inputs: [{ name: 'h0', type: 'uint' }] });
const cellOf = /*@__PURE__*/ Fn(([i, j, salt]) => stir(uint(i).mul(num(D)).bitXor(uint(j).mul(num(E5))).add(salt.mul(num(A))))).setLayout({ name: 'meadowCell', type: 'uint', inputs: [{ name: 'i', type: 'int' }, { name: 'j', type: 'int' }, { name: 'salt', type: 'uint' }] });
const part = (h, k) => float((k ? h.shiftRight(num(8 * k)) : h).bitAnd(num(255))).div(255), half = (h, k) => float((k ? h.shiftRight(num(16)) : h).bitAnd(num(65535))).div(65536);
const lump = /*@__PURE__*/ Fn(([p, size, salt]) => { const u = p.div(size).toVar(), c = floor(u).toVar(), f = u.sub(c).toVar(), e = f.mul(f).mul(f.mul(-2).add(3)).toVar(), i = int(c.x).toVar(), j = int(c.y).toVar(), at = (a, b) => float(cellOf(i.add(int(a)), j.add(int(b)), salt)).div(4294967296); return mix(mix(at(0, 0), at(1, 0), e.x), mix(at(0, 1), at(1, 1), e.x), e.y); }).setLayout({ name: 'meadowLump', type: 'float', inputs: [{ name: 'p', type: 'vec2' }, { name: 'size', type: 'float' }, { name: 'salt', type: 'uint' }] });
const even = (v) => { const t = clamp(v.sub(0.16).div(0.68), 0, 1); return t.mul(t).mul(t.mul(-2).add(3)).mul(0.5).add(t.mul(0.5)); };
const spot = /*@__PURE__*/ Fn(([tx, tz, i, salt]) => {
  const s = cellOf(tx, tz, salt).toVar(), x = num(0).toVar(), z = num(0).toVar(), q = num(0).toVar();
  for (let l = 0; l < DIGITS; l++) { q.assign((l ? i.shiftRight(num(2 * l)) : i).bitAnd(num(3)).bitXor(s.shiftRight(num(30)))); x.assign(x.mul(num(2)).add(q.bitAnd(num(1)))); z.assign(z.mul(num(2)).add(q.shiftRight(num(1)))); s.assign(s.bitXor(s.shiftRight(num(15))).mul(num(A)).add(q.add(num(1)).mul(num(B)))); }
  return uvec3(x, z, stir(s));
}).setLayout({ name: 'meadowSpot', type: 'uvec3', inputs: [{ name: 'tx', type: 'int' }, { name: 'tz', type: 'int' }, { name: 'i', type: 'uint' }, { name: 'salt', type: 'uint' }] });

// ---- the wind, one for the whole world: gusts cross the land as waves, and grass, trees and the far ground answer the same ones.
// blow: the way it goes (x, z). 0 between gusts, 1 in the middle of one. (The trees of render/leafage.js sway by these very numbers.)
export const gustAt = (p, t, blow) => { const d = p.x.mul(blow.x).add(p.y.mul(blow.y)), c = p.y.mul(blow.x).sub(p.x.mul(blow.y)); return smoothstep(-0.2, 1.3, sin(d.mul(0.16).sub(t.mul(1.1)).add(sin(c.mul(0.07)).mul(1.3))).add(sin(d.mul(0.37).sub(t.mul(2.3)).add(c.mul(0.11)).add(2.1)).mul(0.45))); };

// ---- light on what grows. o: { alb, thr, vis, ao, gloss, far, tall } as nodes; the sums of tools/grass_look.mjs
const nearLight = (N, V, L, o) => { const nl = dot(N, L), same = smoothstep(-0.25, 0.25, nl), on = abs(nl).mul(0.62).add(0.24).add(o.high.mul(0.14)), lobe = pow(max(dot(V, L).negate(), 0), 5), shine = pow(max(dot(N, normalize(L.add(V))), 0), 26).mul(o.gloss).mul(same); return mix(o.thr, o.alb, same).mul(on).add(o.thr.mul(lobe).mul(0.55)).add(shine.mul(0.5)); };
const farLight = (N, V, L, o) => { const k = dot(V, L), same = clamp(k.mul(0.62).add(0.5), 0, 1), on = max(dot(N, L), 0).mul(AFAR[0]).add(AFAR[1]), lobe = pow(max(k.negate(), 0), 5); return mix(o.thr, o.alb, same).mul(on).add(o.thr.mul(lobe).mul(AFAR[2])); };
class MeadowLight extends THREE.LightingModel {
  constructor(o) { super(); this.o = o; }
  direct({ lightDirection, lightColor, reflectedLight }) { const o = this.o, N = normalView, V = positionViewDirection; reflectedLight.directDiffuse.addAssign(lightColor.mul(o.vis).mul(mix(nearLight(N, V, lightDirection, o), farLight(N, V, lightDirection, o), o.far)).mul(1 / Math.PI)); }
  indirect(builder) { const { irradiance, reflectedLight } = builder.context, o = this.o; reflectedLight.indirectDiffuse.addAssign(irradiance.mul(1 / Math.PI).add(o.sky).mul(o.ao).mul(o.alb.mul(o.up).add(o.thr.mul(BOTH)).add(o.sheen))); }
}
class MeadowMaterial extends THREE.NodeMaterial {
  static get type() { return 'MeadowMaterial'; }
  constructor(name) { super(); this.isMeadowMaterial = true; this.lights = true; this.fog = true; this.side = THREE.DoubleSide; this.name = name; this.model = null; }
  setupLightingModel() { return this.model; }
  setupEnvironment() { return null; }
}

export function createBladeShader(E, T) {
  const { U, scene } = E.three, V2 = THREE.Vector2, V3 = THREE.Vector3, V4 = THREE.Vector4;
  const G = {
    seed: uniform(1, 'uint'), lie: uniform(new V3(120, 1, 1)),                                   // the ground: half its width, metres a cell, cells a side
    near: uniform(new V4(0, 0, 0, 128)), size: uniform(512, 'int'), wide: uniform(new V3(120, 0.5, 512)),      // the near maps: where the eye is, how far round it they are filled, metres across; points a side. The wide ones: half their width, metres a point, points a side
    tier: uniform(new V4(400, 6, 90, 2)), thin: uniform(1.5), under: uniform(0), fill: uniform(1), deep: uniform(1), turf: uniform(2.4), zoom: uniform(1), px: uniform(0.0006), at: uniform(new V2(9, 32)),      // blades a square metre, all of them to here, none beyond, how much broader; how quickly they thin out in between; how much under-growth, painted grass and dark there is among them (sow.js TIERS); metres a square of painted grass is across; how far the lens sees; metres a pixel is, a metre off; where joints are let go
    blow: uniform(new V3(0.84, 0.54, 0.35)), wet: uniform(0), rain: uniform(0), frost: uniform(0), press: uniform(new V4(0, 0, 48, 0)),      // (press: where its map's middle is, metres across, and whether it is asked at all)
    dark: uniform(0.3), full: uniform(1), mean: uniform(new V4(0, 0, 0, 0)), earth: uniform(new V3(0.07, 0.06, 0.03)), afar: uniform(1), bare: uniform(0), sky: uniform(1), eye: uniform(new V3()), envs: [], rim: uniform(new V2(40, 60)),      // (rim: where a land that goes along has no map any more, metres from the eye)
  };
  const tab = (row, c) => textureLoad(T.table, ivec2(int(c), row)), dye = (v) => { const r = floor(v.div(65536)).toVar(), g = floor(v.sub(r.mul(65536)).div(256)).toVar(), c = vec3(r, g, v.sub(r.mul(65536)).sub(g.mul(256))).div(255); return c.mul(c); }, signed = (v) => v.sub(128 / 255).mul(255 / 127), isNear = (p) => max(abs(p.x.sub(G.near.x)), abs(p.y.sub(G.near.y))).lessThan(G.near.z), wideUV = (p) => p.div(G.wide.x.mul(2)).add(0.5);
  const wrap = (i, n) => i.bitAnd(int(n).sub(int(1)));      // (T.roams: the land goes along with the eye and wraps round on itself, roam.js; else it ends)
  const seenAt = (p) => { const c = texture(T.seen, wideUV(p)).level(0); return vec4(c.rgb.mul(c.rgb), c.a); };
  // the ground's own triangles (place.js lieOf): height in x, how much it rises to +x and +z in y and z. (A point of T.lie holds the heights of the four corners of a cell: one look instead of four, and this is asked at every corner of every blade)
  const lieAt = Fn(([p]) => {
    const u = p.add(G.lie.x).div(G.lie.y).toVar(), c = (T.roams ? floor(u) : clamp(floor(u), 0, G.lie.z.sub(1))).toVar(), f = u.sub(c).toVar(), i = int(c.x).toVar(), j = int(c.y).toVar(), four = textureLoad(T.lie, T.roams ? ivec2(wrap(i, G.lie.z), wrap(j, G.lie.z)) : ivec2(i, j)).toVar(), a = four.x, d = four.y, b = four.z, q = four.w;
    // (ground in tiles: every other cell is cut the other way, tiles.js. So it is looked at in a mirror)
    if (T.roams) { const e = select(int(i.bitXor(j)).bitAnd(int(1)).equal(int(1)), four, four.yxwz).toVar(), s = select(int(i.bitXor(j)).bitAnd(int(1)).equal(int(1)), f.x, f.x.oneMinus()).toVar(); return vec3(select(s.add(f.y).lessThanEqual(1), e.x.add(e.y.sub(e.x).mul(s)).add(e.z.sub(e.x).mul(f.y)), e.w.add(e.z.sub(e.w).mul(s.oneMinus())).add(e.y.sub(e.w).mul(f.y.oneMinus()))), mix(d.sub(a), q.sub(b), f.y).div(G.lie.y), mix(b.sub(a), q.sub(d), f.x).div(G.lie.y)); }
    const y = select(f.x.add(f.y).lessThanEqual(1), a.add(d.sub(a).mul(f.x)).add(b.sub(a).mul(f.y)), q.add(b.sub(q).mul(f.x.oneMinus())).add(d.sub(q).mul(f.y.oneMinus())));
    return vec3(y, mix(d.sub(a), q.sub(b), f.y).div(G.lie.y), mix(b.sub(a), q.sub(d), f.x).div(G.lie.y));
  });
  const openAt = (steep) => steep.mul(steep).mul(OPEN[2]).add(steep.mul(OPEN[1])).add(OPEN[0]), deepOf = (thick, tall) => exp(thick.mul(tall).mul(-DEEP)).oneMinus();
  const densityAt = (d) => G.tier.x.mul(min(pow(G.tier.y.div(max(d, 0.001)), G.thin), 1)).mul(smoothstep(G.tier.z.mul(0.70), G.tier.z, d).oneMinus());
  const loneAt = (d, steep) => { const k = G.full.mul(-LONE).div(max(steep, 0.05)).toVar(), more = max(exp(k.mul(sqrt(max(densityAt(d).div(G.tier.x), 0)))).sub(exp(k)), 0).toVar(); return more.div(more.add(0.12)); };      // (sow.js lone)

  // what a kind looks like, from the two points of the table that say so (meadow.js packed)
  const coat = (dyes, more) => ({ cRoot: dye(dyes.x).toVar(), cTip: dye(dyes.y).toVar(), cDry: dye(dyes.z).toVar(), cHead: dye(dyes.w).toVar(), gloss: more.x, through: more.y });
  // ---- one blade (sow.js S.blade, line for line)
  const grow = (tx, tz, i) => {
    const P0 = spot(int(tx), int(tz), i, G.seed.add(num(11))).toVar(), h1 = stir(P0.z.add(i)).toVar(), h2 = stir(h1.add(num(1))).toVar(), b0 = part(h1, 0), b1 = part(h1, 1), b2 = part(h1, 2).toVar(), b3 = part(h1, 3), c0 = part(h2, 0), c1 = part(h2, 1).toVar(), c2 = part(h2, 2), c3 = part(h2, 3).toVar();
    const p0 = vec2(tx, tz).mul(TILE).add(vec2(float(P0.x), float(P0.y)).add(vec2(half(P0.z, 0), half(P0.z, 1))).mul(TILE / FINE)).toVar();
    const u = p0.div(TUSSOCK).toVar(), c = floor(u).toVar(), best = float(9).toVar(), mid = vec2(0).toVar(), id = num(0).toVar();
    for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const k = c.add(vec2(a, b)).toVar(), n = cellOf(int(k.x), int(k.y), G.seed.add(num(21))).toVar(), q = k.add(0.1).add(vec2(half(n, 0), half(n, 1)).mul(0.8)).toVar(), v = u.sub(q).toVar(), d = dot(v, v).toVar(); If(d.lessThan(best), () => { best.assign(d); mid.assign(q); id.assign(n); }); }
    mid.mulAssign(TUSSOCK); const g1 = stir(id).toVar(), g2 = stir(g1.add(num(1))).toVar(), a0 = part(g1, 0), a1 = part(g1, 1).toVar(), a2 = part(g1, 2).mul(TAU).toVar(), a3 = part(g1, 3), a4 = part(g2, 0), a5 = part(g2, 1), a6 = part(g2, 2).toVar();
    // its mixture, and which kind of that
    const mark = float(0).toVar(); If(isNear(mid), () => { const q = floor(mid.div(POINT)); mark.assign(textureLoad(T.groom, ivec2(int(q.x).bitAnd(G.size.sub(int(1))), int(q.y).bitAnd(G.size.sub(int(1))))).b); }).Else(() => { const u1 = floor(mid.add(G.wide.x).div(G.wide.y)), q = T.roams ? u1 : clamp(u1, 0, G.wide.z.sub(1)); mark.assign(textureLoad(T.wideGroom, T.roams ? ivec2(wrap(int(q.x), G.wide.z), wrap(int(q.y), G.wide.z)) : ivec2(int(q.x), int(q.y))).b); });
    const row = int(mark.mul(255).add(0.5)).add(int(KIND_ROWS)).toVar(), cum = tab(row, 0).toVar(), m2 = tab(row, 1).toVar(), clump = m2.x, rows = m2.y, few = m2.z.mul(G.under).toVar();
    const pick = select(c0.lessThan(OWN), c1, even(lump(mid, float(LUMP), G.seed.add(num(31)))).mul(0.7).add(a0.mul(0.3))).toVar(), kind = int(cum.x.add(0.5)).shiftRight(select(pick.lessThan(cum.y), int(0), select(pick.lessThan(cum.z), int(4), select(pick.lessThan(cum.w), int(8), int(12))))).bitAnd(int(15)).toVar();
    const k0 = tab(kind, 0).toVar(), k1 = tab(kind, 1).toVar(), dyes = tab(kind, 2).toVar(), k3 = tab(kind, 3).toVar(), k5 = tab(kind, 4).toVar(), inRows = rows.greaterThan(0), low = b0.lessThan(few).toVar(), b = select(low, b0.div(max(few, 0.0001)), b0.sub(few).div(few.oneMinus()));
    const pull = k1.w.mul(b2.mul(0.3).add(0.35)).mul(G.under.mul(CLOSER).add(1)), line = floor(p0.x.div(max(rows, 0.001))).add(0.5).mul(rows), p = select(inRows, vec2(mix(p0.x, line, 0.8), p0.y), mix(p0, mid, pull)).toVar();
    // what the place gives
    const fa = vec4(0).toVar(), fb = vec4(0).toVar(); If(isNear(p), () => { const w = p.div(G.near.w); fa.assign(texture(T.place, w).level(0)); fb.assign(texture(T.groom, w).level(0)); }).Else(() => { const w = wideUV(p); fa.assign(texture(T.widePlace, w).level(0)); fb.assign(texture(T.wideGroom, w).level(0)); });
    const tall = fa.x.mul(fa.x).mul(HIGH).toVar(), thick = fa.y.mul(THICK).toVar(), room = fa.z.mul(2).sub(0.5 + MARGIN), shade = fa.w, comb = signed(fb.xy).toVar(), moist = signed(fb.w).toVar();
    const lie = lieAt(p).toVar(), off = select(inRows, vec2(0), p.sub(mid).div(TUSSOCK * 0.55)).toVar(), rr = min(dot(off, off), 1);
    const long = tall.mul(k0.x).mul(select(low, b.mul(0.24).add(0.32), k0.y.mul(b.oneMinus()).oneMinus())).mul(a1.sub(0.5).mul(0.9).mul(clump).add(1)).mul(rr.mul(k1.w).mul(0.3).oneMinus());
    const an = b1.mul(TAU), bend = vec2(sin(an), cos(an)).mul(k1.x.mul(b2.mul(0.9).add(0.35)).mul(select(low, 1.5, 1))).add(vec2(sin(a2), cos(a2)).mul(k1.x.mul(0.55).mul(clump).mul(a4.mul(1.2).add(0.4)))).add(off.mul(k1.x.mul(0.75).mul(k1.w).mul(G.under.mul(0.8).add(1)))).sub(clamp(lie.yz, -1, 1).mul(0.35)).toVar();
    const cl = length(comb).toVar(), cw = min(cl, 1); bend.assign(select(cl.greaterThan(0.02), mix(bend, comb.div(max(cl, 0.001)).mul(1.15), cw), bend));
    const l = length(bend).toVar(), way = select(l.greaterThan(0.0001), bend.div(max(l, 0.0001)), vec2(0, 1)).toVar(), turn = c1.sub(0.5).mul(1.5), st = sin(turn).toVar(), ct = cos(turn).toVar(), head = select(low.not().and(c2.lessThan(k5.x)).and(tall.greaterThan(HEADS)), 1, 0).toVar();
    const curl = way.mul(k1.y.mul(c3.mul(0.8).add(0.5)).mul(a1.mul(0.4).add(0.8))).mul(head.mul(-0.6).add(1)), cut = clamp(tall.mul(6), 0.3, 1);
    return { rank: float(i).div(SQ).mul(head.mul(G.under).mul(STALK).add(1)), root: vec3(p.x, lie.x.sub(min(long.mul(0.12), SINK)), p.y).toVar(), ok: room.greaterThan(0).and(thick.greaterThan(0.01)).and(tall.greaterThan(0.004)), long: long.toVar(), wide: k0.z.mul(b3.mul(0.56).add(0.72)).mul(select(low, 1.3, 1)).toVar(), taper: k0.w, bend, curl: curl.toVar(), face: vec2(way.x.mul(ct).add(way.y.mul(st)), way.y.mul(ct).sub(way.x.mul(st))).toVar(), stiff: k1.z,
      head, from: k5.y, headWide: k5.z, nod: k5.w, tall, thick, shade, comb, off, slope: lie.yz, own: b1, tone: a3.sub(0.5).mul(0.30).add(c3.sub(0.5).mul(0.22)).toVar(), warm: a6.sub(0.5), bloom: select(a5.lessThan(k3.w), 1, 0), dry: clamp(k3.z.mul(cut).mul(c1.mul(1.3).add(0.35)).sub(moist.mul(0.28)).add(a6.sub(0.5).mul(0.24)), 0, 1).toVar(), kind, ...coat(dyes, k3) };
  };

  // ---- how far off it is, and what that makes of it: whether it is there, how far grown, how broad; then the wind, feet and the weather
  const move = (b) => {
    const p = b.root.xz, dist = length(b.root.sub(G.eye)).toVar(), d = dist.mul(G.zoom).toVar(), rho = densityAt(d).mul(b.thick).toVar(), up = clamp(rho.sub(b.rank).div(rho.mul(0.28).add(0.0001)), 0, 1).toVar(); b.keep = b.ok.and(up.greaterThan(0)); b.d = d;
    const more = min(G.tier.w.mul(min(pow(max(d.div(G.tier.y), 1), G.thin.mul(0.5)), 3.2)), max(float(WIDEST).div(b.wide), 1)).toVar(); b.size = up.mul(0.75).add(0.25).toVar(); b.more = more.mul(min(b.size.add(0.35), 1)).mul(up).toVar(); b.px = dist.mul(G.px).toVar();
    const g = gustAt(p, U.time, G.blow).toVar(), give = U.wind.mul(G.wet.mul(-0.4).add(1)).mul(G.frost.mul(-0.5).add(1)).div(b.stiff).mul(clamp(b.long.mul(1.1).add(0.25), 0.3, 1.1)).toVar(), W = G.blow.xy, X = vec2(W.y.negate(), W.x), h = b.own.mul(TAU).toVar(), t = U.time;
    const bend = b.bend.mul(G.wet.mul(0.30).add(1)).add(W.mul(give.mul(g.mul(0.42).add(0.05)).add(give.mul(sin(t.mul(2.3).add(h))).mul(0.07).mul(g.add(0.35))))).add(X.mul(give.mul(sin(t.mul(1.9).add(h.mul(2.3)))).mul(0.05).mul(g.add(0.3)))).toVar(), curl = b.curl.mul(G.wet.mul(0.25).add(1)).add(W.mul(give.mul(sin(t.mul(b.own.mul(3).add(6)).add(h.mul(8)))).mul(0.20).mul(g.mul(0.8).add(0.2)))).toVar();
    // a drop strikes: the tip starts, and is still again before the next
    const beat = t.mul(b.own.mul(1.7).add(0.9)).add(h.mul(3)).fract().toVar(); curl.addAssign(b.face.mul(G.rain.mul(exp(beat.mul(-7))).mul(sin(beat.mul(34))).mul(0.45)));
    // snow: first the tips are white, then it lies on them and lays them down, then only what is tall stands out of it
    const s = lying(U, b.root.xz).toVar(), load = smoothstep(0.25, 0.8, s), deep = smoothstep(0.45, 1, s); bend.addAssign(b.face.mul(load.mul(0.75))); b.long.mulAssign(deep.mul(-0.6).add(1));
    // whoever has trodden here (press.js)
    const q = p.sub(G.press.xy).div(G.press.z), here = smoothstep(0.42, 0.49, max(abs(q.x), abs(q.y))).oneMinus().mul(G.press.w), f = texture(T.press, p.div(G.press.z)).level(0).toVar(), v = signed(f.xy).toVar(), laid = f.z.mul(f.z).mul(here).toVar(), push = v.mul(abs(v)).mul(here).toVar();
    bend.assign(bend.mul(laid.oneMinus()).add(push.mul(1.42))); curl.mulAssign(laid.mul(-0.6).add(1)); b.long.mulAssign(laid.mul(-0.1).add(1)); b.laid = laid; b.gust = g;
    b.long.mulAssign(b.size); b.bend = bend; b.curl = curl; return b;
  };
  // ...and how far it goes over into the meadow as a whole: in its colour, in how it takes the light, and in the shade at its foot. (More where few are drawn: bright by themselves on ground that is not, they would be strokes on a carpet)
  const blend = (b) => {
    b.ground = normalize(vec3(b.slope.x.negate(), 1, b.slope.y.negate())).toVar(); const steep = max(dot(b.ground, normalize(G.eye.sub(b.root))), 0).toVar(); b.far = smoothstep(0.45, 0.85, b.d.div(G.tier.z)).toVar(); b.lone = loneAt(b.d, steep).toVar(); b.lit = max(b.far, b.lone.mul(G.under.mul(0.2).add(0.35))).toVar();
    b.mean = seenAt(b.root.xz).rgb.mul(openAt(steep)).toVar(); return b;
  };

  // where three stand on one root (sow.js beside): the same blade, but for how it leans, how long it is and its shade of colour. k: -1, 0 or 1
  const beside = (b, k) => { const c = b.own.mul(7.3).add(k.mul(0.37)).add(1).fract().toVar(), out = abs(k).toVar(); return { ...b, bend: b.bend.add(vec2(b.face.y.negate(), b.face.x).mul(k.mul(c.mul(BESIDE[1]).add(BESIDE[0])))).add(b.face.mul(out.mul(BESIDE[2]))).toVar(), long: b.long.mul(out.mul(c.mul(BESIDE[4]).add(BESIDE[3])).oneMinus()).toVar(), tone: b.tone.add(out.mul(c.sub(0.5)).mul(0.16)).toVar(), head: b.head.mul(out.oneMinus()).toVar() }; };

  // ---- a corner of its strip: t up the blade (tc: where that joint goes as the simpler shape takes over), side -1 or 1
  const breadth = (t, taper) => { const s = t.mul(t); return mix(s.mul(s).oneMinus(), t.oneMinus(), taper).mul(smoothstep(0, 0.3, t).mul(0.38).add(0.62)); };
  const strip = (b, t0, side) => {
    const t = select(b.head.greaterThan(0.5), select(t0.lessThan(0.43), t0.div(0.43).mul(b.from), b.from.add(t0.sub(0.43).div(0.57).mul(b.from.oneMinus()))), t0).toVar(), h = max(t.sub(b.from).div(max(b.from.oneMinus(), 0.001)), 0).mul(b.head).toVar(), kl = max(length(b.curl), 0.0001).toVar(), bow = b.straight ? mix(t, float(1), b.straight) : t, hang = b.straight ? mix(h, b.head, b.straight) : h, nod = b.curl.div(kl).mul(hang.mul(hang).mul(b.nod)).toVar();      // (straight, 0 to 1: a blade of one triangle goes from its root to where its tip hangs in one line, and its shoulder on that. Were that left on the arc, the triangle would fill the bow like a sail)
    // along an arc: its length stays the same however far it is bent
    const a = b.bend.add(b.curl.mul(0.5).mul(bow)).add(nod.mul(0.5)).toVar(), m = length(a).toVar(), e = min(m, 1.52).toVar(), dir = select(m.greaterThan(0.0001), a.div(max(m, 0.0001)), b.face).toVar(), x = kl.mul(bow).mul(0.5), x2 = x.mul(x), sinc = x2.div(42).oneMinus().mul(x2.div(20)).oneMinus().mul(x2.div(6)).oneMinus(), reach = t.mul(b.long).mul(sinc);
    const spine = b.root.add(vec3(dir.x.mul(sin(e)), cos(e), dir.y.mul(sin(e))).mul(reach)).toVar(), a2 = (b.straight ? mix(b.bend.add(b.curl.mul(t)).add(nod), a, b.straight) : b.bend.add(b.curl.mul(t)).add(nod)).toVar(), m2 = length(a2).toVar(), e2 = min(m2, 2.6), dir2 = select(m2.greaterThan(0.0001), a2.div(max(m2, 0.0001)), b.face), tan = vec3(dir2.x.mul(sin(e2)), cos(e2), dir2.y.mul(sin(e2))).toVar();
    const flat = vec3(b.face.y.negate(), 0, b.face.x), over = normalize(flat.sub(tan.mul(dot(flat, tan)))).toVar(), see = normalize(G.eye.sub(spine)).toVar(), out = cross(tan, see).toVar(), ol = length(out).toVar(), right = select(ol.greaterThan(0.02), out.div(max(ol, 0.02)), over).toVar();
    const wide = max(b.wide.mul(breadth(t, b.taper)).mul(b.more), select(h.greaterThan(0), b.headWide.mul(sin(min(h.mul(0.93).add(0.07), 1).mul(Math.PI))).mul(max(b.more.mul(0.62), 1)), 0)).mul(0.5).toVar(), lies = dot(over, right).toVar(), shows = abs(lies).mul(wide).toVar(), least = b.px.mul(0.5).mul(t.mul(t).mul(t).mul(-0.6).add(1)).mul(b.straight ? b.straight.add(1) : 1).toVar();      // (a blade of one triangle has all of it to one side)
    const at = spine.add(over.mul(wide.mul(side))).add(right.mul(side.mul(select(lies.lessThan(0), -1, 1)).mul(max(least.sub(shows), 0)))).toVar(), faint = clamp(shows.div(max(least, 0.00001)), 0, 1).toVar();
    // which way it faces: its own flat, turned to whoever looks, rounded across, softened towards the ground's own way, and outward from the middle of its tussock
    const face = normalize(cross(over, tan)).toVar(), to = select(dot(face, see).lessThan(0), -1, 1), soft = mix(float(0.34), float(1), b.lit), round = b.lit.oneMinus(), n = normalize(face.mul(to).mul(soft.oneMinus()).add(b.ground.mul(soft)).add(vec3(b.off.x, 0, b.off.y).mul(round.mul(0.30))).add(over.mul(side).mul(round.mul(0.42)))).toVar();
    // its colour: from root to tip, by its tussock and its own; the tips die back first; a head has its own
    const own = mix(b.cRoot, b.cTip, pow(t, 0.85)).mul(b.tone.add(1)).mul(vec3(b.warm.mul(0.26).add(1), 1, b.warm.mul(-0.18).add(1))).toVar(); own.assign(mix(own, own.mul(vec3(0.84, 0.99, 1.38)), b.bloom.mul(t.mul(0.6).add(0.25))));
    const dt = clamp(b.dry.mul(0.9).add(t.sub(0.6).mul(1.5).mul(b.dry)), 0, 1); own.assign(mix(own, b.cDry.mul(t.mul(0.38).add(0.62)).mul(b.tone.mul(0.7).add(1)), dt)); own.assign(mix(own, b.cHead.mul(b.tone.add(1)), smoothstep(0, 0.12, h))); own.mulAssign(b.shade.mul(-0.42).add(1));
    const wave = b.gust.sub(0.35).mul(min(U.wind, 1.5)).mul(WAVE).add(1), way = dot(b.comb, normalize(see.xz.add(0.0001))).mul(-0.17).add(1).mul(b.laid.mul(0.42).add(1)), col = mix(mix(b.mean, own, faint.mul(0.75).add(0.25)), b.mean, max(b.far, b.lone.mul(t.mul(G.under.mul(0.15).sub(0.75)).add(0.75)))).mul(wave).mul(way).toVar();
    const fell = lying(U, b.root.xz).toVar(), white = clamp(fell.mul(1.7).mul(t.mul(0.75).add(0.35)).sub(b.own.mul(0.25)), 0, 1), over1 = max(b.far, b.lone.mul(0.92)), rime = G.frost.mul(mix(t.mul(0.5).add(0.35), float(0.6), over1)); col.assign(mix(mix(col.mul(mix(float(1), float(0.70), G.wet)), RIME, rime), SNOW, mix(white, fell.mul(0.92), over1))); col.assign(mix(col, CLAY, U.clay));
    const bead = G.wet.mul(smoothstep(0.80, 1, t)).mul(smoothstep(2.5, 6, b.d).oneMinus()).mul(select(b.own.lessThan(0.4), 1, 0)).mul(b.head.oneMinus()).toVar(); col.assign(mix(col, vec3(0.62, 0.68, 0.74), bead.mul(0.75)));      // (wet: a drop hangs at some of the tips near by)
    const yr = clamp(at.y.sub(b.root.y).div(max(b.tall.mul(0.66).mul(b.laid.mul(-0.75).add(1)), 0.02)), 0, 1).toVar(), deep = deepOf(b.thick, b.tall).mul(G.deep).mul(b.lone.oneMinus()).mul(fell.mul(-0.8).add(1)).toVar();      // (snow among the blades throws light back up)
    return { at, n, col, ao: mix(float(1), smoothstep(0, 0.9, yr).mul(1 - AMONG).add(AMONG), deep), vis: mix(float(1), pow(yr, 1.5).mul(G.dark.oneMinus()).add(G.dark), deep), gloss: b.gloss.add(G.wet.mul(0.35)).add(bead).mul(faint).mul(b.lit.oneMinus()), through: mix(b.through, float(1), b.lit), far: b.lit };
  };

  // the engine's picture of the sky, seen very softly: what lights whatever faces that way
  const skyAt = (n) => { if (!scene.environment) return vec3(0.20, 0.27, 0.36).mul(G.sky); const node = pmremTexture(scene.environment, n, float(0.85)); G.envs.push(node); return node.mul(G.sky); };
  const vA = varyingProperty('vec4', 'vMeadowA'), vN = varyingProperty('vec4', 'vMeadowN'), vL = varyingProperty('vec4', 'vMeadowL'), vS = varyingProperty('vec3', 'vMeadowS'), first = () => uniform(0, 'int').onObjectUpdate(({ object }) => object.userData.first || 0), shape = () => uniform(new V2(0, 1)).onObjectUpdate(({ object }, self) => { self.value.set(object.userData.over?.[0] ?? 1e6, object.userData.over?.[1] ?? 2e6); });
  // which way what is drawn moved since the last picture is not told of the wind: the smoothing over time would fetch each blade from between its texels and the meadow would go as soft as wool
  const stands = (go) => Fn((builder) => { const now = go().toVar(); if (builder.needsPreviousData()) positionPrevious.assign(now); return now; })();
  // light for what grows, from what the vertex shader handed on
  const light = () => { const alb = diffuseColor.rgb, N = normalize(vN.xyz); return new MeadowLight({ alb, thr: alb.mul(mix(vec3(1), vec3(...THROUGH), vL.z)), ao: mix(vL.x, float(1), U.night.mul(NIGHT[0])), vis: mix(vL.y, float(1), U.night.mul(NIGHT[1])), sheen: U.night.mul(NIGHT[2]).add(1).mul(SHEEN), gloss: vA.w, far: vN.w, up: N.y.mul(0.25).add(0.75), sky: vS, high: max(U.sunDir.y, 0) }); };
  const handOn = (s) => { vA.assign(vec4(s.col, s.gloss)); vN.assign(vec4(s.n, s.far)); vL.assign(vec4(s.ao, s.vis, s.through, 0)); vS.assign(skyAt(normalize(s.n.add(vec3(0, 0.5, 0))))); };
  const finish = (m) => { m.colorNode = vec4(vA.rgb, 1); m.normalNode = cameraViewMatrix.transformDirection(normalize(vN.xyz)); m.model = light(); return m; };

  const S = { G, T, grow, move, blend, beside, strip, coat, stands, handOn, finish, seenAt, lieAt, isNear, wideUV, signed, tab, stir, cellOf, part, half, lump, even, skyAt, MeadowMaterial, first, densityAt, gust: (p) => gustAt(p, U.time, G.blow) };
  // the strips. kept: (n) => the blade that pick.js has worked out for the n-th strip of this draw; tips: how many stand on one root; block: how many the list asks for at a time
  S.material = (o = {}) => {
    const m = new MeadowMaterial('meadow'), start = first(), over = shape(), half = uniform(0).onObjectUpdate(({ object }) => object.userData.half || 0), corner = attribute('position', 'vec3'), leaf = o.tips > 1 ? attribute('leaf', 'float') : null;
    m.positionNode = stands(() => {
      let b; if (o.kept) b = o.kept(instanceIndex); else { const n = instanceIndex.toInt(), block = start.add(n.div(int(o.block))).toVar(), k = n.mod(int(o.block)), e = textureLoad(T.list, ivec2(block.mod(int(LISTED)), block.div(int(LISTED)))).toVar(); b = move(grow(e.x, e.y, uint(e.z.add(float(k).mul(e.w)).add(0.5)))); }
      const draw = () => { const m = smoothstep(over.x, over.y, b.d).toVar(), t = mix(corner.y, corner.z, m), one = m.mul(half).toVar(), q = blend(leaf ? { ...b, straight: one, more: b.more.mul(one.add(1)).toVar() } : b), s = strip(leaf ? beside(q, leaf) : q, t, corner.x); handOn(s); return s.at; }; if (o.kept) return draw();
      const at = G.eye.add(vec3(0, -9000, 0)).toVar(); If(b.keep, () => { at.assign(draw()); }); return at;      // (what is not there is put where nothing is seen, all its corners in one place, and no more is worked out for it)
    });
    return finish(m);
  };

  // ---- the ground under it, and the meadow where no blade is drawn any more
  // material: a lit material of the ground's (materials.js, land/ground.js). What comes back is a new one with the same nodes under the meadow's; the first is left as it is.
  // plain: for a processor, which draws no blades: the colour alone
  S.dress = (from, o = {}) => {
    const m = o.plain ? new THREE.MeshLambertNodeMaterial() : new THREE.MeshStandardNodeMaterial(), w = positionWorld, p = w.xz; m.name = from.name + ', meadow'; for (const k of ['side', 'polygonOffset', 'polygonOffsetFactor', 'polygonOffsetUnits', 'transparent', 'fog']) m[k] = from[k]; if (from.positionNode) m.positionNode = from.positionNode;
    // past the edge of the land no grass is sown: what is green there is given the meadow's mean colour, as light or dark as it was, so that the land does not end at a line
    const base = (from.colorNode.rgb ?? from.colorNode).toVar(), inside = (T.roams ? smoothstep(G.rim.x, G.rim.y, length(p.sub(G.eye.xz))).oneMinus() : smoothstep(0, 1.5, G.wide.x.sub(max(abs(p.x), abs(p.y))))).toVar(), green = smoothstep(0.012, 0.045, base.g.sub(max(base.r, base.b))), sn0 = mix(T.roams ? vec4(base, clamp(attribute('aux', 'float'), 0, 1)) : vec4(G.mean.rgb.mul(clamp(dot(base, vec3(0.2126, 0.7152, 0.0722)).div(0.175), 0.5, 1.35)), G.mean.a.mul(green)), seenAt(p), inside).toVar(), snow = lying(U, p).mul(0.92).toVar(), crust = o.plain ? null : crusted(U, w, normalWorldGeometry, length(w.sub(cameraPosition))), white = crust ? SNOW.mul(crust.tone) : SNOW;
    // the thousands of blades that are not drawn, painted (turf.js): once as they are, and once larger and turned, so that no pattern repeats. Finer than the picture it is smooth by itself
    const lay = (T.roams ? mix(vec4(0.40, 0.62, 1, 0), texture(T.widePlace, wideUV(p)).level(0), inside) : texture(T.widePlace, wideUV(p)).level(0)).toVar(), tall = lay.x.mul(lay.x).mul(HIGH).toVar(), rough = smoothstep(0.02, 0.20, tall).mul(0.65).add(0.35).toVar(), one = texture(T.turf, p.div(G.turf)).rg.mul(2).sub(1).toVar(), two = texture(T.turf, vec2(p.x.mul(TURNED[0]).add(p.y.mul(TURNED[1])), p.y.mul(TURNED[0]).sub(p.x.mul(TURNED[1]))).div(G.turf.mul(TURNED[2]))).rg.mul(2).sub(1).toVar();
    // Round whatever stands there the grass is trodden, or never came up: earth, browner and darker than the meadow (the land's own colour is lighter than a meadow seen from above, and stood round everything as a
    // pale rim), and its edge as ragged as tufts make it
    const by = smoothstep(1.3, 0.1, lay.z.mul(2).sub(0.5)).mul(inside).toVar(), torn = smoothstep(0.42, 0.88, sn0.a.add(one.x.mul(0.40).add(two.x.mul(0.30)).mul(sn0.a.mul(sn0.a.oneMinus()).mul(4)))), sn = vec4(sn0.rgb, mix(sn0.a, torn, by)).toVar(), full = sn.a.mul(G.afar).toVar();
    const bare0 = mix(base, mix(base, G.earth.mul(one.x.mul(0.45).add(1.15)), 0.9), by.mul(G.afar)).toVar();
    // a way worn through it: earth of its own colour, uneven, with small stones pressed into it. (Only where turf would be: sand and snow are what they are.)
    const bare = o.plain ? bare0 : Fn(() => { const out = bare0.toVar(), worn = full.oneMinus().mul(inside).mul(by.oneMinus()).mul(smoothstep(-0.012, 0.012, base.g.sub(base.b))).toVar(), away = length(w.sub(cameraPosition)).toVar(); If(worn.greaterThan(0.02), () => {
      const soil = vec3(0.150, 0.106, 0.064).mul(two.x.mul(0.55).add(1)).mul(one.x.mul(0.5).add(1)).toVar();
      If(away.lessThan(22), () => { const near = smoothstep(22, 9, away).toVar(); for (const [size, few, k] of [[4.2, 0.55, 1], [10.5, 0.35, 0.7]]) { const q = p.mul(size).add(one.xy.mul(0.10)).toVar(), c = floor(q).toVar(), at = q.sub(c), h = fract(sin(vec3(dot(c, vec2(127.1, 311.7)), dot(c, vec2(269.5, 183.3)), dot(c, vec2(419.2, 371.9)))).mul(43758.5453)).toVar(), off = at.sub(h.xy.mul(0.4).add(0.3)).toVar(), r = h.z.mul(0.18).add(0.14), e = length(off.mul(vec2(1, h.x.mul(0.6).add(0.9)))).div(r).toVar(), is = step(few, fract(h.z.mul(7.13).add(h.x))).mul(near).mul(k).toVar();
        soil.mulAssign(smoothstep(1.5, 0.9, e).mul(is).mul(-0.45).add(1)); soil.assign(mix(soil, vec3(0.235, 0.215, 0.185).mul(h.y.mul(0.7).add(0.6)).mul(off.y.div(r).mul(-0.28).add(1)), smoothstep(1, 0.72, e).mul(is))); } });
      out.assign(mix(out, soil, worn.mul(0.85))); }); return out; })().toVar();
    const tint = vec3(0.30, 0.10, -0.20).mul(one.y.add(two.y).mul(0.6).mul(rough)).add(1).toVar(), bold = rough.mul(G.fill.mul(0.4).add(0.6)).toVar(), above = (steep) => one.x.mul(FARTHER[0]).mul(steep.mul(0.5).add(0.5)).mul(bold).add(1).mul(two.x.mul(FARTHER[1]).mul(steep.mul(-0.65).add(1.15)).mul(bold).add(1)).max(0.12);
    if (o.plain) { m.colorNode = mix(bare, mix(sn.rgb.mul(above(float(0.6))).mul(tint), SNOW, snow), full.mul(U.clay.oneMinus())); if (from.emissiveNode) m.emissiveNode = from.emissiveNode; m.setupEnvironment = () => null; return m; }
    const d = length(w.sub(cameraPosition)).toVar(), see = normalize(cameraPosition.sub(w)).toVar(), steep = max(dot(normalWorldGeometry, see), 0).toVar(), far = max(max(loneAt(d.mul(G.zoom), steep), G.bare), inside.oneMinus()).toVar(), here = far.mul(full).toVar();
    const comb = T.roams ? signed(texture(T.wideGroom, wideUV(p)).level(0).xy).mul(inside) : signed(texture(T.wideGroom, wideUV(p)).level(0).xy), g = mix(float(0.35), gustAt(p, U.time, G.blow), smoothstep(3.7, 13.6, length(fwidth(p))).oneMinus());      // (the waves of the wind are let go before they grow finer than the picture)
    // where somebody has just gone the grass lies: a mat with its flats up, that has less dark in it, lighter seen the way it was pushed over and darker seen against it, as a mown lawn is
    const gone = p.sub(G.press.xy).div(G.press.z), trod = texture(T.press, p.div(G.press.z)).level(0).toVar(), laid = trod.z.mul(trod.z).mul(smoothstep(0.42, 0.49, max(abs(gone.x), abs(gone.y))).oneMinus()).mul(G.press.w).mul(smoothstep(0.04, 0.14, tall)).toVar(), trail = laid.mul(dot(signed(trod.xy), normalize(see.xz.add(0.0001))).mul(-0.34).add(0.20)).add(1).toVar();
    const meadow = mix(sn.rgb.mul(openAt(steep)).mul(above(steep)).mul(tint).mul(g.sub(0.35).mul(min(U.wind, 1.5)).mul(WAVE).add(1)).mul(dot(comb, normalize(see.xz.add(0.0001))).mul(-0.17).add(1)).mul(mix(float(1), float(0.70), G.wet)), RIME, G.frost.mul(0.6));
    // between the blades close by: the painted grass, lower down than their tips and so darker, with earth and last year's leaves in it, more of them where more blades are drawn; in short grass, more grass
    const turf = smoothstep(0.05, 0.16, tall).oneMinus().toVar(), low = mix(mix(mix(base, G.earth, 0.6), sn.rgb.mul(mix(G.fill.mul(-0.09).add(0.85), float(0.94), turf)), max(mix(float(0.70), float(0.92), turf), G.fill)).mul(one.x.mul(WORN[0]).mul(bold).add(1).mul(two.x.mul(WORN[1]).mul(bold).add(1)).max(0.12)).mul(tint).mul(mix(float(1), float(0.70), G.wet)), RIME, G.frost.mul(0.35)), sunk = full.mul(deepOf(lay.y.mul(THICK), tall)).mul(G.deep).mul(far.oneMinus()).mul(snow.oneMinus()).mul(U.night.mul(-0.45).add(1)).mul(laid.mul(-0.7).add(1)).toVar();
    m.colorNode = mix(mix(mix(bare, white, snow.mul(by)), mix(mix(low, meadow, far).mul(trail), white, snow), full), CLAY, U.clay); m.roughnessNode = mix(from.roughnessNode ?? float(0.9), mix(float(0.95), float(0.80), G.wet), full); m.metalnessNode = from.metalnessNode ?? float(0); if (from.normalNode) m.normalNode = mix(from.normalNode, cameraViewMatrix.transformDirection(normalWorldGeometry), here.mul(0.85)).normalize(); if (from.emissiveNode) m.emissiveNode = from.emissiveNode; if (from.normalNode) m.normalNode = normalize(m.normalNode.add(cameraViewMatrix.mul(vec4(crust.lean, 0)).xyz.mul(snow)));
    m.aoNode = (from.aoNode ? from.aoNode.mul(mix(float(1), float(AMONG), sunk)) : mix(float(1), float(AMONG), sunk)); const held = from.receivedShadowNode; m.receivedShadowNode = (shadow) => (held ? held(shadow) : shadow).mul(mix(float(1), G.dark, sunk));
    // lit as a stand of blades where it stands for one: what that differs by from plain ground is laid on for each light
    const plain = m.setupLightingModel.bind(m); m.setupLightingModel = (builder) => { const L = plain(builder), was = L.direct.bind(L); L.direct = (q, b) => { was(q, b); const N = normalView, l = q.lightDirection, alb = diffuseColor.rgb, thr = alb.mul(vec3(...THROUGH)); q.reflectedLight.directDiffuse.addAssign(q.lightColor.mul(farLight(N, positionViewDirection, l, { alb, thr }).sub(alb.mul(max(dot(N, l), 0)))).mul(here.mul(snow.oneMinus()).mul(U.clay.oneMinus()).mul(1 / Math.PI))); }; const from1 = L.indirect.bind(L); L.indirect = (b) => { from1(b); const q = b.context; q.reflectedLight.indirectDiffuse.addAssign(q.irradiance.add(q.iblIrradiance).mul(q.ambientOcclusion).mul(diffuseColor.rgb).mul(vec3(...THROUGH)).mul(full.mul(max(far, G.fill)).mul(snow.oneMinus()).mul(U.clay.oneMinus()).mul(BOTH / Math.PI))); }; return L; }; glitter(m, U, snow);
    return m;
  };
  void sqrt; void sign; return S;
}

// What a thing made of a surface is drawn with. A surface (material/material.js) is a set of three pictures and a dozen numbers; a
// thing is laid with it (material/lay.js) and wears it. One material here draws every surface: the numbers and the pictures are read
// from the thing itself as it is drawn, so a hundred surfaces cost a hundred sets of pictures and not a hundred programs.
//
//   const W = createWear(E);
//   W.know(manifest.materials, doc.materials);                 // whose names count, and what they stand for
//   W.dress(e, { ref: 'red-brick', form: 'flat', seed: e.id });   // a thing E.make made of something starred (kit.js) puts it on
//   W.cover(mesh, 'cobbles', 'land');                          // a whole mesh wears it: a level ground, a sample on the bench
//   W.changed('mat:rust');   W.anchor(e);   W.trim();          // a material was changed; a thing was moved; let go of what nobody wears
//
// How much is done for a pixel goes by the tier the picture is drawn at (render/pipeline.js). Samples are of the three pictures:
//   bare   (a processor draws)       colour only, once; no relief, no gloss
//   low    (phones, all of WebGL 2)  one lay of each picture: 3 samples on flat faces, 9 on round and free forms
//   mid    (medium)                  what has no joints is broken up and turned, so that no repeat shows: 3 to 9 samples, about 4 as a rule
//   high, ultra                      as mid, with more care for the relief
// And its relief, where it covers more than a pixel or two (parallax.js; else nothing is read for it): low shifts the picture by one look at the
// height; from mid on the line of sight is followed down into it (at most 15 looks; high 31; ultra 52), and from high on it lies in its own shade
// (8 or 16 looks more, towards the sun). On ultra the depth it ends at is written too, so that what stands in a surface is hidden by it.
// `E.three.U.relief`, 0 to 1, takes all of that away at once and gives it back.
// How a repeat is hidden: the surface is cut into a net of triangles, every corner of the net has a place and a turn of its own on the
// picture, and each point blends the three corners round it (Heitz and Neyret, "By-Example Noise", 2018; Mikkelsen, "Practical
// Real-Time Hex-Tiling", 2022; written here from the idea). Relief is added as a lean of the surface, which can be summed over
// any number of layers (Mikkelsen, "Surface Gradient-Based Bump Mapping Framework", 2020).
import { THREE, TSL } from './lib.js';
import { toLinear } from './geometry.js';
import { lying as snowAt } from './snow.js';      // (named so: in here `lying` is a thing that lies on the ground)
import { patient } from '../net.js';
import { createLive } from '../blocks/live.js';
import { DRESSED } from '../kit.js';
import { surfaceOf, MAT } from '../material/material.js';
import { layOver, layKey, wayOf, parted, layModel, wears } from '../material/lay.js';
import { sink, scatter, nudge, onFace, areaOf, pixelOf, levelOf, GRADES } from './parallax.js';
const { Fn, If, Discard, depth, cameraNear, cameraFar, cameraPosition, positionWorld, viewZToPerspectiveDepth, float, vec2, vec3, vec4, attribute, uniform, varying, property, texture, mix, smoothstep, clamp, fract, floor, sin, cos, uint, ivec2, uvec2, dot, cross, abs, sign, max, min, pow, sqrt, step, normalize, length,
  positionView, positionViewDirection, normalGeometry, normalViewGeometry, normalWorldGeometry, transformNormalToView, transformDirection, cameraViewMatrix } = TSL;

const RAD = Math.PI / 180, ZERO = new THREE.Vector4(0, 0, 0, 0), CLAY = vec3(0.45, 0.445, 0.435), SNOW = vec3(0.865, 0.888, 0.915);
const V4 = () => new THREE.Vector4();
// Chance, the same on every card. p: whole numbers. It is worked out in whole numbers too (mixed as Yann Collet's xxHash does it), for two reasons a real
// card gave where a processor gives none. Cells that meet at a corner must get the same number for it, and with the usual fract(sin(p . k) * 43758) they
// need not: a compiler may work out one cell's "p + 1" otherwise than the next cell's own p, and a last bit's difference shows as a step along the line
// between them. And it may put off the subtraction in fract until after the number has been added to a place on a picture, which is then known to four
// pixels only, and the surface falls into little blocks. Whole numbers come out alike in whatever order they are taken.
const chance = /*@__PURE__*/ Fn(([p]) => {
  const q = uvec2(ivec2(floor(p.add(0.5)))), h = q.x.mul(uint(0x9E3779B1)).add(q.y.mul(uint(0x85EBCA77))).toVar();
  h.assign(h.bitXor(h.shiftRight(uint(15))).mul(uint(0xC2B2AE3D))); h.assign(h.bitXor(h.shiftRight(uint(13))).mul(uint(0x27D4EB2F))); return h.bitXor(h.shiftRight(uint(16)));
});
const part = (h, from) => float(h.shiftRight(uint(from)).bitAnd(uint(1023))).div(1024);
// three numbers out of two, each so many thousandths (of 1,024) from 0 up to 1
const any3 = /*@__PURE__*/ Fn(([p]) => { const h = chance(p).toVar(); return vec3(part(h, 0), part(h, 10), part(h, 20)); });
// slow changes from place to place, 0..1: a number at every corner of a net of squares, and smoothly from one to the next
const vnoise = /*@__PURE__*/ Fn(([p]) => { const i = floor(p).toVar(), f = p.sub(i).toVar(), u = f.mul(f).mul(f.mul(-2).add(3)).toVar(), at = (x, y) => part(chance(i.add(vec2(x, y))), 4); return mix(mix(at(0, 0), at(1, 0), u.x), mix(at(0, 1), at(1, 1), u.x), u.y); });

export function createWear(E, o = {}) {
  const { U } = E.three, sunk = (U.relief ||= uniform(1)), base = o.base || '', aniso = E.SOFT ? 1 : E.LOW ? 2 : 8, small = E.LOW || E.SOFT;      // (small: the pictures at half their size)
  let library = {}, own = {}, W = null;
  // what is made of blocks and came without a picture is drawn here first (blocks/live.js); until then it is a plain colour
  let live = null; const blocky = (ref) => { const m = typeof ref === 'string' && ref.startsWith(MAT) && Object.hasOwn(own, ref.slice(MAT.length)) ? own[ref.slice(MAT.length)] : null; return m?.blocks && !m.picture ? m : null; };
  const lookOf = (ref) => { const m = blocky(ref); if (!m) return surfaceOf(ref, library, own); if (!live) { live = createLive({ small, get: (path) => patient(base + path, { wait: o.patience, what: 'surface', name: path }) }); live.on = () => { for (const [id, q] of Object.entries(own)) if (q.blocks && !q.picture) W.changed(MAT + id); E.wake?.(); }; } const p = live.of(m.blocks, m.tile), id = ref.slice(MAT.length); const s = surfaceOf(ref, library, p ? { [id]: { ...m, picture: p } } : { [id]: { ...m, from: '' } }); if (!p) s.mean = [0.46, 0.44, 0.41]; return s; };

  // ------------------------------------------------------------------------------------------------ pictures
  // A single dot of a colour stands in for a picture until it is here, and for good where a material has none.
  const dots = new Map(), speck = (r, g, b, srgb) => { const c = [r, g, b].map((v) => Math.round(Math.min(1, Math.max(0, v)) * 255)), k = c.join() + !!srgb; let t = dots.get(k); if (!t) dots.set(k, t = kept(new THREE.DataTexture(new Uint8Array([...c, 255]), 1, 1), srgb)); return t; };
  function kept(t, srgb) { t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.flipY = false; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = aniso; t.generateMipmaps = !t.isDataTexture; t.needsUpdate = true; return t; }
  // Pictures are unpacked a few at a time: a dozen at once is a hundred megabytes in one moment, which a phone may not have.
  const slots = E.LOW ? 2 : 6, queue = []; let busy = 0;
  const turn = () => new Promise((go) => { const start = () => { busy++; go(() => { busy--; queue.shift()?.(); }); }; if (busy < slots) start(); else queue.push(start); });
  const bytesOf = (url) => { const b = atob(url.slice(url.indexOf(',') + 1)), a = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); return new Blob([a], { type: 'image/jpeg' }); };      // (kept in the world as text; a page may not be allowed to fetch what is written into its own address)
  async function picture(url, srgb) {
    const blob = url.startsWith('data:') ? bytesOf(url) : await patient(base + url, { wait: o.patience, what: 'surface', name: url }), done = await turn();
    try { const bm = await createImageBitmap(blob, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }), t = kept(new THREE.Texture(bm), srgb); if (E.LOW) t.onUpdate = () => { t.onUpdate = null; bm.close?.(); }; t.userData.bytes = Math.round(bm.width * bm.height * 16 / 3); t.userData.size = bm.width; return t; } finally { done(); }
  }
  // what has been asked for: key -> { key, state: 'coming' | 'here' | 'failed', c, n, m (colour; lean and height; occlusion, roughness, metal), bytes, used, done }
  const shelf = new Map(), names = new WeakMap(); let clock = 0, coming = 0;
  const keyOf = (s) => { if (!s.picture) return s.id ? 'lib:' + s.id : null; let k = names.get(s.picture); if (!k) { let h = 2166136261; for (const p of [s.picture.color, s.picture.normal, s.picture.orm]) for (let i = 0; i < p.length; i += 7) h = Math.imul(h ^ p.charCodeAt(i), 16777619); names.set(s.picture, k = `own:${(h >>> 0).toString(36)}:${s.picture.color.length + s.picture.normal.length * 3}`); } return k; };
  function ask(s, key) {
    let p = shelf.get(key); if (p && p.state !== 'failed') { p.used = ++clock; return p; }
    const L = s.picture ? null : library[s.id], files = L ? (small && L.small ? L.small : L.files).map((f) => L.dir + f) : [s.picture.color, s.picture.normal, s.picture.orm]; p = { key, state: 'coming', c: null, n: null, m: null, bytes: 0, used: ++clock, tries: (p?.tries || 0) + 1 }; shelf.set(key, p); coming++;
    p.done = Promise.all([picture(files[0], true), E.SOFT ? null : picture(files[1]), E.SOFT ? null : picture(files[2])]).then((t) => {
      coming--; if (shelf.get(key) !== p) { for (const x of t) x?.dispose(); return; }      // (let go of while it was on its way)
      [p.c, p.n, p.m] = t; p.state = 'here'; p.bytes = t.reduce((a, x) => a + (x?.userData.bytes || 0), 0); for (const r of worn.values()) if (r.key === key) fill(r, p); E.wake?.(); W.on.pictures?.(key);
    }, (err) => { coming--; p.state = 'failed'; console.warn('a surface comes without its pictures:', err?.message || err); });
    return p;
  }
  function fill(r, p) { const s = r.s, here = p?.state === 'here'; r.here = !r.key || here; r.c = here ? p.c : speck(...s.mean, true); r.n = here && p.n ? p.n : speck(0.5, 0.5, 0.5); r.m = here && p.m ? p.m : speck(1, s.ownRough, s.ownMetal); r.deeper.set(here && p.n ? s.relief / 100 : 0, s.face, p?.n?.userData.size || 1, 0); }

  // ------------------------------------------------------------------------------------------------ what each name is, in numbers
  // ref -> { ref, s (material.js surfaceOf), key, c, n, m, and the numbers its things are drawn by }
  const worn = new Map(), PLAIN = surfaceOf(MAT + 'none', {}, { none: {} });
  function settle(r) {
    const s = r.s = lookOf(r.ref) || PLAIN, a = (s.turn + (s.run === 'long' && s.grain === 'across' ? 90 : 0)) * RAD, key = keyOf(s);      // (a picture whose grain runs across it is turned to go along what it is laid on)
    r.tint.set(toLinear(s.color[0]), toLinear(s.color[1]), toLinear(s.color[2]), s.glow); r.map.set(1 / s.tile, 1 / (s.tile * s.tall), Math.cos(a), Math.sin(a)); r.form.set(s.normal, s.rough - s.ownRough, s.metal - s.ownMetal, s.ao); r.wear.set(s.wear.moss, s.wear.wet, s.wear.dust, s.wear.snow);
    r.fx.set(s.lay === 'laid' ? 0 : s.lay === 'drawn' ? 1 : 2, 0, s.coat, s.sheen); r.deep.set(toLinear(s.mean[0]), toLinear(s.mean[1]), toLinear(s.mean[2]), s.clear); r.key = key; fill(r, key ? ask(s, key) : null); return r;
  }
  const record = (ref) => { let r = worn.get(ref); if (!r) { r = { ref, tint: V4(), map: V4(), form: V4(), wear: V4(), fx: V4(), deep: V4(), deeper: V4() }; settle(r); worn.set(ref, r); } return r; };
  const NONE = settle({ ref: null, tint: V4(), map: V4(), form: V4(), wear: V4(), fx: V4(), deep: V4(), deeper: V4() });
  const of = (object) => worn.get(object.userData.wear?.ref) || NONE;

  // ------------------------------------------------------------------------------------------------ the materials, made when first worn
  const grade = () => (W?.as ? W.as : E.SOFT ? 'bare' : E.tier === 'medium' ? 'mid' : E.tier === 'high' || E.tier === 'ultra' ? E.tier : 'low');
  const made = new Map(), materialFor = (way, r, lying, alone, ground) => { const g = grade(), kind = r.s.clear > 0 ? 'clear' : r.s.coat > 0 && g !== 'low' && g !== 'bare' ? 'coat' : 'plain', cut = g === 'ultra' && W.carve && kind !== 'clear' && !lying && !ground, key = `${g} ${way} ${kind} ${lying ? 'lying' : cut ? (alone ? 'carved alone' : 'carved') : ''}`; let m = made.get(key); if (!m) { m = build(g, way, kind, lying, cut, cut && alone); m.name = 'wear ' + key.trim(); made.set(key, m); } return m; };

  // cut: the depth the relief ends at is written (not for a ground or what lies on one: what is a hand's breadth under it would show through its
  // hollows, and its stones would stand through whatever is painted on it); alone: and where the line of sight leaves a face past its edge, there is nothing
  function build(g, way, kind, lying, cut, alone) {
    const tri = way === 'tri', low = g === 'low', march = GRADES[g], high = !!march?.shade, num = (k) => uniform(new THREE.Vector4()).onObjectUpdate(({ object }, self) => { self.value.copy(of(object)[k]); });
    const tint = uniform(new THREE.Vector4()).onObjectUpdate(({ object }, self) => { self.value.copy(object.userData.tint || ZERO); }), paint = num('tint'), map = num('map');
    const place = uniform(new THREE.Vector4()).onObjectUpdate(({ object }, self) => { const w = object.userData.wear; if (w) self.value.set(w.shift[0], w.shift[1], w.shift[2], w.scale); });      // where the picture is begun on this thing, and how much larger than life the thing is
    const pic = (k, dot) => { const t = texture(dot, vec2(0)); t.mergeable = false; t.onObjectUpdate(({ object }) => of(object)[k]); return t; }, tc = pic('c', speck(1, 1, 1, true));      // (each keeps a place of its own even while all three stand on one dot)
    const lay = attribute('lay', 'vec3'), facing = attribute('facing', 'vec3');
    // to the picture's own axes: metres across it and up it. (The picture's first row is its top, hence the sign when it is read.)
    const spun = (p) => vec2(p.x.mul(map.z).add(p.y.mul(map.w)), p.y.mul(map.z).sub(p.x.mul(map.w))), unspun = (p) => vec2(p.x.mul(map.z).sub(p.y.mul(map.w)), p.x.mul(map.w).add(p.y.mul(map.z))), read = (p) => vec2(p.x.mul(map.x), p.y.mul(map.y).negate());
    const at = tri ? null : varying(Fn(() => spun(lay.xy.add(vec2(dot(place.xyz, facing), dot(place.xyz, cross(normalGeometry, facing)))).mul(place.w)))()), q = tri ? varying(lay.mul(place.w).add(place.xyz)) : null, face = tri ? varying(facing) : null;
    // the three sides a free form is laid from, each seen from outside: which way it looks, its place on the picture, and back again
    const SIDES = tri ? [['x', (v, s) => vec2(v.z.negate().mul(s), v.y), (l, s) => vec3(0, l.y, l.x.negate().mul(s))], ['y', (v, s) => vec2(v.x.mul(s), v.z.negate()), (l, s) => vec3(l.x.mul(s), 0, l.y.negate())], ['z', (v, s) => vec2(v.x.mul(s), v.y), (l, s) => vec3(l.x.mul(s), l.y, 0)]] : null;
    const white = (c, up, k) => mix(c, SNOW, k.mul(smoothstep(0.45, 0.85, up)));

    if (g === 'bare') {
      const m = new THREE.MeshLambertNodeMaterial(), color = Fn(() => {
        let c; if (!tri) c = tc.sample(read(at)).rgb; else {      // (of the three sides, the one it faces most)
          const n = normalize(face), a = abs(n).toVar(), dx = q.dFdx(), dy = q.dFdy(), P = vec2(0).toVar(), X = vec2(0).toVar(), Y = vec2(0).toVar(), put = ([axis, to]) => { const s = sign(n[axis].add(1e-5)); P.assign(read(spun(to(q, s)))); X.assign(read(spun(to(dx, s)))); Y.assign(read(spun(to(dy, s)))); };
          If(a.x.greaterThan(a.y).and(a.x.greaterThan(a.z)), () => put(SIDES[0])).ElseIf(a.y.greaterThan(a.z), () => put(SIDES[1])).Else(() => put(SIDES[2])); c = tc.sample(P).grad(X, Y).rgb;
        }
        const w = num('wear'); return white(c.mul(paint.rgb).mul(w.y.mul(-0.35).add(1)), normalWorldGeometry.y, max(w.w, snowAt(U, positionWorld.xz)).mul(0.92));
      })();
      m.colorNode = mix(mix(color, tint.rgb, tint.a), CLAY, U.clay); m.emissiveNode = color.mul(paint.w).add(tint.rgb.mul(tint.a).mul(0.5)); m.setupEnvironment = () => null; if (kind === 'clear') { m.transparent = true; m.depthWrite = false; m.opacityNode = num('deep').w.mul(-0.85).add(1); } return finish(m, lying);
    }

    const tn = pic('n', speck(0.5, 0.5, 0.5)), tm = pic('m', speck(1, 0.7, 0)), form = num('form'), wear = num('wear'), fx = num('fx'), deep = num('deep');
    // its relief on this thing (metres, no more than the thing can carry), the height that lies level with the thing's face, the picture's width in pixels
    const deeper = uniform(new THREE.Vector4()).onObjectUpdate(({ object }, self) => { self.value.copy(of(object).deeper); self.value.x = Math.min(self.value.x, object.userData.wear?.most ?? 0); });
    // what the colour's own work leaves for the rest of the material
    const out = { rough: property('float', 'wearRough'), metal: property('float', 'wearMetal'), open: property('float', 'wearOpen'), drawn: property('float', 'wearDrawn'), normal: property('vec3', 'wearNormal'), glow: property('vec3', 'wearGlow'), lit: property('float', 'wearLit'), see: property('float', 'wearSee'), sunk: property('float', 'wearSunk') };
    // a sample of the pictures at p (metres on the picture): with its spread given (gx, gy), so that it may stand inside a branch, or without
    // (keen: where the picture is smoothed over time, on high, it can be given finer pictures than one frame alone could show. Down a steep side, where
    // a picture is drawn out into streaks, it is read as much softer: out.drawn holds both)
    const keen = high ? 0.8 : 1, sample = (p, gx, gy, shift = null) => { const t = shift ? read(p).add(shift) : read(p); return [tc, tn, tm].map((x) => (gx ? x.sample(t).grad(read(gx).mul(out.drawn), read(gy).mul(out.drawn)) : x.sample(t)).rgb); };
    const lean = (n) => { const l = n.xy.mul(2).sub(1.0039); return l.div(sqrt(max(float(1).sub(dot(l, l)), 0.04))); };      // how far the surface leans, as a slope (the picture holds the normal; what it is short of 1 is its height)

    const look = Fn((pass) => {
      // (a pass that only measures, or throws a shadow, wants the form and not the colour: it is given no colour to work out)
      const measuring = !!pass.renderer.getMRT(); if (pass.material.isShadowPassMaterial || (measuring && !cut)) return vec3(0);
      const C = vec3(0).toVar(), H = float(0).toVar(), M = vec3(0).toVar(), N = normalViewGeometry.toVar(), V = positionViewDirection.toVar(), up = normalWorldGeometry.y, T = vec3(0).toVar(), B = vec3(0).toVar(), L = vec2(0).toVar(), L3 = vec3(0).toVar(), lit = float(1).toVar(), w = vec2(0).toVar(), S = transformDirection(U.sunDir, cameraViewMatrix).toVar(), nv = dot(V, N).toVar(), ns = dot(S, N).toVar(), snow = max(wear.w, snowAt(U, positionWorld.xz).mul(0.92)).toVar(), relief = deeper.x.mul(sunk).mul(float(1).sub(snow.mul(0.75).mul(smoothstep(0.42, 0.78, up)))).toVar(), way = measuring ? { ...march, shade: 0 } : march, early = high ? scatter() : null;      // (V, nv, ns: worked out here and not where they are first wanted, which is inside a branch. Snow fills what it lies on)
      // what the relief comes to for the rest: how far beyond the face the line of sight went (along itself), what of the sun's light gets there
      const fell = (hit) => { out.sunk.assign(hit.sunk); out.drawn.assign(mix(float(1), hit.drawn, 0.6).mul(keen)); lit.mulAssign(hit.lit.mul(0.92).add(0.08)); }, deepen = () => { if (cut) depth.assign(viewZToPerspectiveDepth(positionView.z.mul(out.sunk.div(length(positionView)).add(1)), cameraNear, cameraFar)).toStack(); }; out.sunk.assign(0); out.drawn.assign(keen);
      if (tri) {
        const n = normalize(face).toVar(), k = pow(abs(n), vec3(7)).toVar(), at3 = q.toVar(), dx = low ? null : q.dFdx().toVar(), dy = low ? null : q.dFdy().toVar(); k.divAssign(k.x.add(k.y).add(k.z));
        if (march) If(relief.greaterThan(1e-5), () => {
          // The way to the eye and to the sun in the thing's own frame, found from how the same small triangle lies in both. Then the line of sight is
          // followed on the one side of the three that it faces most, and where it ends is looked at from all three.
          const px = positionView.dFdx().toVar(), py = positionView.dFdy().toVar(), n0 = cross(px, py).toVar(), n1 = cross(dx, dy).toVar(), one = float(1).div(max(dot(n0, n0), 1e-20)), own = (v) => onFace(dx.mul(dot(cross(v, py), n0)).add(dy.mul(dot(cross(px, v), n0))).add(n1.mul(dot(v, n0))).mul(one), n);
          const e3 = own(V).toVar(), s3 = own(S).toVar(), at = vec2(0).toVar(), eye = vec2(0).toVar(), sun = vec2(0).toVar(), put = ([axis, to], i) => { const s = sign(n[axis].add(1e-5)); at.assign(spun(to(q, s)).add(i * 0.37)); eye.assign(spun(to(e3, s))); sun.assign(spun(to(s3, s))); };
          If(k.x.greaterThan(k.y).and(k.x.greaterThan(k.z)), () => put(SIDES[0], 0)).ElseIf(k.y.greaterThan(k.z), () => put(SIDES[1], 1)).Else(() => put(SIDES[2], 2));
          const area = length(n1).toVar(), fine = levelOf(area, deeper.z.mul(map.x)).toVar(), hit = sink({ tall: (p) => tn.sample(read(p)).level(fine).z, at, eye, nv, sun, ns, relief, face: deeper.y, px: pixelOf(area, nv), early }, way); at3.subAssign(e3.mul(hit.sunk)); fell(hit);
        });
        deepen(); if (measuring) return vec3(0);
        SIDES.forEach(([axis, to, back], i) => {
          const s = sign(n[axis].add(1e-5)), part = () => { const [c, l, m] = sample(spun(to(at3, s)).add(i * 0.37), low ? null : spun(to(dx, s)), low ? null : spun(to(dy, s))); C.addAssign(c.mul(k[axis])); H.addAssign(l.z.mul(k[axis])); M.addAssign(m.mul(k[axis])); L3.addAssign(back(unspun(lean(l)), s).mul(k[axis])); };
          if (low) part(); else If(k[axis].greaterThan(0.015), part);      // (seldom more than two sides show at once)
        });
        w.assign(at3.xy.add(at3.z.mul(vec2(0.71, 0.53))));
      } else {
        T.assign(varying(transformNormalToView(facing))); T.assign(normalize(T.sub(N.mul(dot(N, T))))); B.assign(cross(N, T));
        const along = (v) => spun(vec2(dot(v, T), dot(v, B))), p = at.toVar(), flat = (gx, gy) => { const [c, l, m] = sample(p, gx, gy); C.assign(c); H.assign(l.z); M.assign(m); L.assign(lean(l)); };
        if (low) { If(relief.greaterThan(1e-5), () => { p.assign(nudge({ tall: (t) => tn.sample(read(t)).z, at, eye: along(V), relief, face: deeper.y, px: pixelOf(areaOf(at.dFdx(), at.dFdy()), nv) })); }); flat(); } else {
          const gx = at.dFdx().toVar(), gy = at.dFdy().toVar(), broken = fx.x.greaterThan(0.5), rest = at.toVar();
          // The net a surface without joints is broken up by: slanted so that its triangles are halves of squares; b the square, f the place in it, hi:
          // in the far half; share: how much each of the triangle's corners counts here. A corner has a place and a turn of its own on the picture.
          const g0 = read(at).mul(2.4).toVar(), g2 = vec2(g0.x.sub(g0.y.mul(0.57735)), g0.y.mul(1.1547)).toVar(), b = floor(g2).toVar(), f = fract(g2).toVar(), hi = step(1, f.x.add(f.y)).toVar();
          const share = pow(vec3(abs(float(1).sub(f.x).sub(f.y)), mix(f.x, float(1).sub(f.y), hi), mix(f.y, float(1).sub(f.x), hi)), vec3(6)).toVar(); share.divAssign(share.x.add(share.y).add(share.z));
          const CORNERS = [[vec2(hi), 'x'], [vec2(1, 0), 'y'], [vec2(0, 1), 'z']], turnOf = (r) => { const a = r.z.sub(0.5).mul(6.2832).mul(step(1.5, fx.x)), cs = cos(a).toVar(), sn = sin(a).toVar(); return { cs, sn, go: (v) => vec2(v.x.mul(cs).sub(v.y.mul(sn)), v.x.mul(sn).add(v.y.mul(cs))) }; };
          If(relief.greaterThan(1e-5), () => {
            // The line of sight is followed in one picture and not in the blend: in that of the corner that counts most. Its relief is let down to the
            // picture's mean height (its smallest copy knows it) where the next corner takes over, so that both agree there on where it ends; the
            // other corners are read as if they lay at that height throughout (rest).
            const most = max(share.x, max(share.y, share.z)), least = min(share.x, min(share.y, share.z)), whole = mix(float(1), smoothstep(0, 0.4, most.mul(2).add(least).sub(1)), step(0.5, fx.x)).toVar(), corner = mix(mix(vec2(0, 1), vec2(1, 0), step(share.z, share.y)), vec2(hi), step(max(share.y, share.z), share.x)), r = any3(b.add(corner)).mul(step(0.5, fx.x)).toVar(), { go } = turnOf(r);
            // (water: where it stands in the hollows, below, it is level, and it is its surface that is met)
            const mean = tn.sample(vec2(0.5)).level(12).z.toVar(), film = clamp(wear.y.mul(1.15).sub(vnoise(at.mul(1.3).add(17)).mul(0.4)).div(0.6), 0, 1).mul(smoothstep(0.75, 0.97, up)).mul(step(0.002, wear.y)).toVar();
            const area = areaOf(gx, gy).toVar(), fine = levelOf(area, deeper.z.mul(map.x)).toVar(), hit = sink({ tall: (t) => max(film, mix(mean, tn.sample(read(go(t)).add(r.xy)).level(fine).z, whole)), at: p, eye: along(V), nv, sun: along(S), ns, relief, face: deeper.y, px: pixelOf(area, nv), early }, way);
            if (alone) { const edge = attribute('edge', 'vec4'), l = lay.xy.add(unspun(hit.at.sub(p)).div(place.w)); Discard(hit.sunk.greaterThan(1e-4).and(l.x.lessThan(edge.x).or(l.y.lessThan(edge.y)).or(l.x.greaterThan(edge.z)).or(l.y.greaterThan(edge.w)))); }
            rest.subAssign(along(V).mul(deeper.y.sub(mean).mul(hit.per))); p.assign(hit.at); fell(hit);
          });
          deepen(); if (measuring) return vec3(0);
          If(broken, () => {
            // (the corner whose relief was followed is read where that ended, the others at rest: followed through somebody else's relief a picture is bent out of shape)
            const sum = float(0).toVar(); CORNERS.forEach(([corner, c3]) => If(share[c3].greaterThan(0.02), () => {
              const r = any3(b.add(corner)).toVar(), { cs, sn, go } = turnOf(r), mine = step(max(share.x, max(share.y, share.z)).sub(1e-4), share[c3]), [c, l, m] = sample(go(mix(rest, p, mine)), go(gx), go(gy), r.xy), n = lean(l), k = share[c3].mul(l.z.mul(0.8).add(0.2)).toVar();      // (where two meet, what stands higher wins: a pebble is not half there)
              C.addAssign(c.mul(k)); H.addAssign(l.z.mul(k)); M.addAssign(m.mul(k)); L.addAssign(vec2(n.x.mul(cs).add(n.y.mul(sn)), n.y.mul(cs).sub(n.x.mul(sn))).mul(k)); sum.addAssign(k);
            }));
            const s = max(sum, 0.001); C.divAssign(s); H.divAssign(s); M.divAssign(s); L.divAssign(s);
          }).Else(() => flat(gx, gy));
        }
        L.assign(unspun(L)); w.assign(p);
      }
      // ---- its own numbers: broad patches of lighter and darker, as anything large has, which also hide that a picture repeats
      const metal = clamp(M.z.add(form.z), 0, 1).toVar(), rough = clamp(M.y.add(form.y), 0.03, 1).toVar(), open = pow(max(M.x, 0.02), form.w).toVar(), steep = form.x.toVar();
      // (and a mark that comes round again with every repeat, a chip in the paint, a dark brick, is plain in one place and faint in the next)
      C.assign(max(mix(deep.xyz, C, vnoise(w.mul(0.61).add(31)).mul(0.75).add(0.45)), 0)); C.mulAssign(mix(float(1), vnoise(w.mul(0.43).add(7)).mul(0.2).add(vnoise(w.mul(1.9).add(3)).mul(0.1)).add(0.85), float(1).sub(metal.mul(0.7)))); C.mulAssign(paint.rgb);
      // ---- what weather does to it
      If(wear.x.add(wear.y).add(wear.z).add(snow).greaterThan(0.002), () => {
        const n1 = vnoise(w.mul(1.3).add(17)).toVar(), n2 = vnoise(w.mul(6.3).add(5)).toVar(), n3 = vnoise(w.mul(37)).toVar(), top = clamp(up, 0, 1).toVar(), low1 = float(1).sub(H).toVar();
        // moss: from the hollows and the damp side outwards, on what faces up before what stands
        const gm = n1.mul(0.42).add(n2.mul(0.2)).add(low1.mul(0.3)).add(top.mul(0.2)), eg = mix(float(1.05), float(0.05), wear.x), mo = smoothstep(eg, eg.add(0.16), gm).mul(step(0.002, wear.x)).toVar();
        C.assign(mix(C, mix(vec3(0.045, 0.075, 0.016), vec3(0.15, 0.19, 0.045), n3.mul(0.55).add(n2.mul(0.45))), mo.mul(0.94))); rough.assign(mix(rough, 0.95, mo)); metal.mulAssign(float(1).sub(mo)); open.assign(mix(open, n3.mul(0.45).add(0.5), mo)); steep.mulAssign(float(1).sub(mo.mul(0.55)));
        // dust: lies on what faces up and keeps in the hollows
        const du = clamp(top.mul(0.75).add(0.25).mul(low1.mul(0.5).add(0.7)).mul(n1.mul(0.5).add(0.75)), 0, 1).mul(wear.z).mul(0.9).toVar(); C.assign(mix(C, vec3(0.36, 0.30, 0.225).mul(n2.mul(0.16).add(0.92)), du)); rough.assign(mix(rough, 0.96, du)); metal.mulAssign(float(1).sub(du)); steep.mulAssign(float(1).sub(du.mul(0.5)));
        // wet: what is porous drinks and darkens; what lies level fills from its lowest places with a film that is smooth
        const pores = smoothstep(0.25, 0.8, rough).mul(float(1).sub(metal)), pool = smoothstep(0, 0.12, wear.y.mul(1.15).sub(H.mul(0.6).add(n1.mul(0.4)))).mul(smoothstep(0.75, 0.97, up)).mul(step(0.002, wear.y)).toVar(); C.mulAssign(mix(float(1), float(0.42), pores.mul(max(wear.y, pool)))); rough.assign(mix(rough, max(rough.mul(0.45), 0.12), wear.y)); rough.assign(mix(rough, 0.05, pool)); steep.mulAssign(float(1).sub(pool.mul(0.94))); open.assign(mix(open, 1, pool.mul(0.92)));      // (however deep the hollow, the water in it lies open to the sky)
        // snow: on whatever faces the sky, the high places last
        const sn = smoothstep(0.42, 0.78, up.add(n1.mul(0.22)).add(n2.mul(0.08)).sub(0.1).sub(H.mul(0.12))).mul(snow).toVar(); C.assign(mix(C, SNOW, sn)); rough.assign(mix(rough, 0.75, sn)); metal.mulAssign(float(1).sub(sn)); open.assign(mix(open, 1, sn.mul(0.8))); steep.mulAssign(float(1).sub(sn.mul(0.85)));
      });
      // ---- which way it faces, relief and all
      const n = vec3(0).toVar();
      if (tri) { const px = positionView.dFdx(), py = positionView.dFdy(), r1 = cross(py, N), r2 = cross(N, px), d = dot(px, r1); n.assign(normalize(N.mul(abs(d)).add(sign(d).mul(r1.mul(dot(L3, q.dFdx())).add(r2.mul(dot(L3, q.dFdy()))).mul(steep))))); }
      else n.assign(normalize(N.add(T.mul(L.x.mul(steep))).add(B.mul(L.y.mul(steep)))));
      n.assign(normalize(n.add(V.mul(max(float(0.03).sub(dot(n, V)), 0))))); out.normal.assign(n);      // (what leans away past the edge is brought back to it: seen from behind, a surface would be black)
      // the soft light at the edge of cloth, and lacquer where there is no second layer to be had for it
      const edge = float(1).sub(clamp(nv, 0, 1)); C.addAssign(C.mul(2.2).add(0.05).mul(pow(edge, 2.6)).mul(fx.w)); if (kind !== 'coat') rough.assign(mix(rough, 0.14, fx.z.mul(0.8)));
      // far off, relief finer than a pixel does not sparkle: it is roughness (after Tokuyoshi and Kaplanyan, 2019)
      const nx = n.dFdx(), ny = n.dFdy(); rough.assign(sqrt(clamp(rough.mul(rough).add(dot(nx, nx).add(dot(ny, ny)).mul(0.35).min(0.22)), 0, 1)));
      // light that comes along a surface does not reach into its small hollows (after Chan, "Material Advances in Call of Duty: WWII", 2018)
      lit.mulAssign(clamp(abs(dot(n, S)).add(open.mul(open).mul(2)).sub(0.55), 0, 1));
      const bright = C.mul(paint.w), see = float(1).sub(deep.w.mul(float(1).sub(pow(edge, 4).mul(0.8))).mul(0.94));
      out.metal.assign(metal.mul(float(1).sub(U.clay))); out.rough.assign(mix(rough, 0.85, U.clay)); out.open.assign(open); out.lit.assign(lit); out.glow.assign(bright); out.see.assign(see);
      return mix(mix(C, tint.rgb, tint.a), CLAY, U.clay);
    });

    const m = kind === 'coat' ? new THREE.MeshPhysicalNodeMaterial() : new THREE.MeshStandardNodeMaterial(), color = look();
    m.colorNode = color; m.roughnessNode = out.rough; m.metalnessNode = out.metal; m.aoNode = out.open; m.emissiveNode = out.glow.add(tint.rgb.mul(tint.a).mul(0.5));
    m.normalNode = Fn((b) => (b.renderer.getMRT() ? normalViewGeometry : out.normal))();      // (the pass that measures the picture is told how the thing itself faces: its occlusion is of forms, and the relief has its own)
    m.receivedShadowNode = Fn(([s]) => s.mul(out.lit));
    if (high) m.receivedShadowPositionNode = positionWorld.add(normalize(positionWorld.sub(cameraPosition)).mul(out.sunk));      // (a shadow that falls on it falls where the line of sight ended: it bends over bricks and into gaps)
    if (kind === 'coat') { m.clearcoatNode = fx.z; m.clearcoatRoughnessNode = float(0.09); m.clearcoatNormalNode = Fn(() => normalize(mix(normalViewGeometry, out.normal, 0.12)))(); }
    if (kind === 'clear') { m.transparent = true; m.depthWrite = false; m.opacityNode = out.see; }
    return finish(m, lying);
  }
  const finish = (m, lying) => { if (lying) { m.polygonOffset = true; m.polygonOffsetFactor = -2; m.polygonOffsetUnits = -4; } return m; };

  // ------------------------------------------------------------------------------------------------ who wears what
  // every mesh that wears a surface: mesh -> { ref, form, lying, key (lay.js layKey: how it was laid), o }
  const dressed = new Map();
  const hash = (seed) => { let h = 2166136261; for (const c of String(seed)) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return [0, 1, 2].map((i) => { h = Math.imul(h ^ (h >>> 15), 2246822507 + i); return ((h >>> 0) % 9973) / 9973; }); };
  // Where on the picture a thing begins. What stands fast begins where it stands, so that one wall's courses go on in the next; what can be
  // carried about begins anywhere, so that no two crates are alike. What is laid in courses starts whole at its own foot either way.
  function shiftOf(D, s, e) {
    if (D.form === 'land' || D.form === 'free' || (wayOf(s, D.form) === 'own' && D.form !== 'flat')) return [0, 0, 0];
    if (D.o.loose) { const h = hash(D.o.seed), k = s.tile * 7; return [h[0] * k, s.lay === 'laid' ? 0 : h[1] * k, h[2] * k]; }
    if (!e) return [0, 0, 0]; const p = new THREE.Vector3(e.pos.x, e.pos.y, e.pos.z).applyQuaternion(new THREE.Quaternion(e.quat.x, e.quat.y, e.quat.z, e.quat.w).invert()); return [p.x, s.lay === 'laid' ? 0 : p.y, p.z];
  }
  const attr = (g, name, a, k = 3) => g.setAttribute(name, new THREE.BufferAttribute(a, k));
  // a geometry of some of another's triangles (each its own three corners, as fromMB leaves them)
  function some(g, tris, names) { const out = new THREE.BufferGeometry(); for (const name of names) { const a = g.attributes[name], k = a.itemSize, b = new Float32Array(tris.length * 3 * k); tris.forEach((t, i) => b.set(a.array.subarray(t * k, (t + 3) * k), i * 3 * k)); attr(out, name, b, k); } out.computeBoundingSphere(); out.computeBoundingBox(); return out; }
  // How deep a relief a thing can carry (metres): a third of its least measure; where it is round far less, since the line of sight is followed
  // through a piece that is taken for flat. What lies on the ground, or has no thickness (a sheet), carries any: the ground is under it.
  function carries(g, form, lying) { if (form === 'land' || lying) return Infinity; if (form === 'cloth') return 0.006; if (!g.boundingBox) g.computeBoundingBox(); const b = g.boundingBox, least = Math.min(b.max.x - b.min.x, b.max.y - b.min.y, b.max.z - b.min.z); return least < 1e-4 ? Infinity : least * (form === 'flat' ? 0.34 : 0.07); }
  function put(mesh, D, e) {
    const r = record(D.ref), s = r.s, key = layKey(s, D.form); mesh.userData.wear = { ref: D.ref, shift: shiftOf(D, s, e), scale: D.o.scale || 1, most: carries(mesh.geometry, D.form, D.lying) * (D.o.scale || 1) }; D.e = e || null;
    if (D.form !== 'free' && D.key !== key) { const g = mesh.geometry, P = g.attributes.position, L = layOver(P.array, g.attributes.normal.array, P.count, s, D.form); attr(g, 'lay', L.lay); attr(g, 'facing', L.facing); if (L.edge) attr(g, 'edge', L.edge, 4); } D.key = key;
    mesh.material = materialFor(wayOf(s, D.form), r, D.lying, D.form === 'flat' && !!D.o.loose, D.form === 'land'); dressed.set(mesh, D); return mesh;
  }
  W = {
    on: { pictures: null },
    as: null,         // 'low' | 'mid' | 'high' | 'ultra': dressed as at that tier whatever the tier is, to look at one or time it without the rest of the picture changing
    carve: true,      // on ultra: the depth a surface's relief ends at is written, and a thing that stands alone loses its straight edges (W.again() after a change)
    // the library (manifest.materials) and the world's own (doc.materials: read afresh each time, so later changes to it are seen)
    know(lib, mine) { library = lib || {}; own = mine || {}; for (const r of worn.values()) settle(r); },
    look: (ref) => lookOf(ref),
    // how many materials of blocks are still to be drawn (the loading screen waits for them)
    drawing: () => live?.coming || 0,
    // A thing E.make made: whichever of its corners are marked as made of the surface put it on. o: { ref, form, loose (it can be carried about), lying (on the ground), seed }
    dress(e, o2) {
      if (!lookOf(o2.ref)) return false; const g = e.mesh.geometry, n = g.attributes.position.count, { worn: on, rest } = parted(g.attributes.aux.array, n, DRESSED); if (!on.length) return false;
      if (rest.length) { const m = new THREE.Mesh(some(g, rest, ['position', 'normal', 'color', 'aux']), e.mesh.material); m.castShadow = e.mesh.castShadow; m.receiveShadow = e.mesh.receiveShadow; e.node.add(m); e.rest = m; if (e.mode === 3) m.renderOrder = 1; }
      e.mesh.geometry = some(g, on, ['position', 'normal']); g.dispose(); put(e.mesh, { ref: o2.ref, form: o2.form || 'flat', lying: !!o2.lying || e.mode === 3, o: o2 }, e); return true;
    },
    // A model made in the studio (E.makeBuilt): the shapes of it that wear something become parts of their own, and the mesh it came as
    // keeps what is plain. b: what was built; doc: the model; plain: its mesh -> the parts, to be put beside it, or null when it wears nothing
    dressModel(b, doc, plain, scale = 1) {
      const cut = partsOf(b, doc); if (!cut) return null; if (cut.rest) plain.geometry = cut.rest; plain.visible = !!cut.rest;
      return cut.parts.map((p) => { const m = new THREE.Mesh(p.geometry); m.castShadow = plain.castShadow; m.receiveShadow = plain.receiveShadow; return put(m, { ref: p.ref, form: 'free', o: { scale } }, null); });
    },
    // a whole mesh wears it. form: 'flat' | 'land' | 'ball' | 'cylinder'; or 'given': its geometry has lay and facing already (a cloth)
    cover(mesh, ref, form = 'flat', o2 = {}) { if (form === 'given') { const r = record(ref); mesh.userData.wear = { ref, shift: [0, 0, 0], scale: o2.scale || 1, most: Infinity }; mesh.material = materialFor('own', r, false); dressed.set(mesh, { ref, form, o: o2, key: '' }); return mesh; } return put(mesh, { ref, form, lying: !!o2.lying, o: o2 }, null); },
    // it is taken down: a thing, or a mesh
    leave(x) { if (!x) return; if (x.isMesh) { dressed.delete(x); return; } dressed.delete(x.mesh); if (x.rest) { x.rest.geometry.dispose(); x.rest = null; } for (const m of x.worn || []) dressed.delete(m); },
    // it was set down somewhere else
    anchor(e) { const D = e?.mesh && dressed.get(e.mesh); if (D && !D.o.loose) e.mesh.userData.wear.shift = shiftOf(D, record(D.ref).s, e); },
    // something about a material changed (all of them, when no name is given): the numbers are taken up at once, and whatever is laid another way now is laid again
    changed(ref) { for (const r of worn.values()) if (!ref || r.ref === ref) settle(r); W.again(ref); },
    again(ref) { for (const [mesh, D] of [...dressed]) if (!ref || D.ref === ref) { if (D.form === 'given') mesh.material = materialFor('own', record(D.ref), false); else put(mesh, D, D.e); } },
    // the tier changed: everyone changes into that tier's material (the engine asks each frame; it is one comparison)
    keep() { const g = grade(); if (g !== W.grade) { W.grade = g; if (dressed.size) W.again(); } },
    grade: null,
    // when the pictures of a surface are here (or are known not to come)
    async ready(ref) { const m = blocky(ref); if (m) { lookOf(ref); await live.done(m.blocks, m.tile); } const r = record(ref); if (m) settle(r); if (r.key) await shelf.get(r.key)?.done; return r.here; },
    // Let go of the pictures nobody wears. spare: how many of the last ones worn are kept all the same, for somebody trying one after another.
    trim(spare = E.LOW ? 0 : 3) {
      const used = new Set([...dressed.values()].map((D) => D.ref)); let n = 0; const keys = new Set([...used].map((ref) => worn.get(ref)?.key)), idle = [...shelf.values()].filter((p) => !keys.has(p.key) && p.state !== 'coming').sort((a, b) => b.used - a.used);
      for (const p of idle.slice(spare)) { shelf.delete(p.key); for (const t of [p.c, p.n, p.m]) if (t) { t.dispose(); t.image?.close?.(); } n++; }
      for (const [ref, r] of [...worn]) if (!used.has(ref) && !(r.key && shelf.has(r.key))) worn.delete(ref); return n;
    },
    get held() { let bytes = 0; for (const p of shelf.values()) bytes += p.bytes; return { meshes: dressed.size, surfaces: worn.size, pictures: shelf.size, coming, bytes, materials: made.size }; },
    material: (ref, way = 'own') => materialFor(way, record(ref), false),
  };
  // a model's parts, laid once for everything made from it: built mesh -> how it was asked for -> { rest, parts }
  const cuts = new WeakMap();
  function partsOf(b, doc) {
    if (!wears(doc)) return null; const key = doc.shapes.map((s) => { const x = lookOf(s.finish); return x ? s.finish + layKey(x, 'free') : ''; }).join('|'); let of1 = cuts.get(b); if (!of1) cuts.set(b, of1 = new Map()); if (of1.has(key)) return of1.get(key);
    const L = layModel(doc, b.mesh, library, own), geo = (p) => { const g = new THREE.BufferGeometry(); for (const k of ['position', 'normal', 'lay', 'facing']) attr(g, k, p[k]); g.setIndex(new THREE.BufferAttribute(p.index, 1)); g.computeBoundingSphere(); g.computeBoundingBox(); return g; }; let cut = null;
    if (L) { let rest = null; if (L.rest.length) { rest = new THREE.BufferGeometry(); const m = b.mesh, shape = new Float32Array(m.shape); attr(rest, 'position', new Float32Array(m.position)); attr(rest, 'normal', new Float32Array(m.normal)); attr(rest, 'color', new Float32Array(m.color)); attr(rest, 'surface', new Float32Array(m.surface), 4); attr(rest, 'shape', shape, 1); rest.setIndex(new THREE.BufferAttribute(L.rest, 1)); rest.computeBoundingSphere(); rest.computeBoundingBox(); } cut = { rest, parts: L.parts.map((p) => ({ ref: p.ref, geometry: geo(p) })) }; }
    of1.set(key, cut); return cut;
  }
  W.grade = grade(); return W;
}

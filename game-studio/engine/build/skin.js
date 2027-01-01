// What a building's pieces are drawn with: one material for every stuff (stuff.js), told apart by the number each corner carries, and the packing
// of a mesh (solid.js) into 28 bytes a corner. The grain of wood, the bond of a brick wall seen from across the street, the woven mat and the
// drawn reed are worked out here from where a point lies on its own piece, so a rail's grain runs along the rail whichever way the rail runs.
// Every grain fades out before it is finer than a pixel, so nothing shimmers.
//
// It is made when the first building is (nothing is compiled for a world without one). When the library of surfaces is here (render/wear.js)
// `surfaceOf` says which of its pictures a stuff may wear; the lay of each corner is already in metres along and across its piece.
import { THREE, TSL } from '../render/lib.js';
import { STUFF, BY_NUMBER } from './stuff.js';
import { lying } from '../render/snow.js';
const { Fn, If, float, int, uint, vec2, vec3, vec4, attribute, uniform, mix, smoothstep, clamp, fract, floor, sin, cos, abs, max, min, pow, round, step, select, property, positionLocal, positionWorld, positionView, normalView, normalViewGeometry, normalWorldGeometry,
  modelWorldMatrix, modelWorldMatrixInverse, instanceIndex, varying, cross, dot, sign, exp, normalize, diffuseColor } = TSL;

// A smooth field of chance out of whole numbers. A hash made of sines is quicker to write, but a graphics card may work out the same corner of the
// net in two ways, one bit apart, and that one bit makes another number of it: the cells of the net then stand out as patches on a plain wall.
const dice = Fn(([x, y]) => { const h = x.mul(uint(2654435761)).add(y.mul(uint(2246822507))).toVar(); h.assign(h.bitXor(h.shiftRight(uint(15))).mul(uint(739982445))); h.assign(h.bitXor(h.shiftRight(uint(12)))); return float(h.bitAnd(uint(65535))).div(65535); }).setLayout({ name: 'builtDice', type: 'float', inputs: [{ name: 'x', type: 'uint' }, { name: 'y', type: 'uint' }] });
const vnoise = Fn(([p]) => { const c = floor(p).toVar(), f = p.sub(c).toVar(), u = f.mul(f).mul(f.mul(-2).add(3)).toVar(), x = uint(int(c.x)).toVar(), y = uint(int(c.y)).toVar(), x1 = x.add(uint(1)).toVar(), y1 = y.add(uint(1)).toVar(); return mix(mix(dice(x, y), dice(x1, y), u.x), mix(dice(x, y1), dice(x1, y1), u.x), u.y); }).setLayout({ name: 'builtNoise', type: 'float', inputs: [{ name: 'p', type: 'vec2' }] });

const SPAN = 32, ZERO = new THREE.Vector4(0, 0, 0, 0);
export const surfaceOf = (number) => STUFF[BY_NUMBER[number]]?.surface || null;      // (handed over with the lay: what the library draws in its place)

// a mesh as the graphics card takes it: place (3 floats), direction and the piece's own number (4 bytes), colour as seen and how much sky (4 bytes), lay, stuff and extra (4 short numbers)
export function pack(m) {
  const n = m.n, g = new THREE.BufferGeometry(), N = new Int8Array(n * 4), C = new Uint8Array(n * 4), L = new Int16Array(n * 4), b = (v) => (v < 0 ? 0 : v > 1 ? 255 : Math.round(v * 255)), s = (v) => { v = v / SPAN; if (v > 1 || v < -1) v = ((((v + 1) % 2) + 2) % 2) - 1; return Math.round(v * 32767); };
  for (let i = 0; i < n; i++) { const p = i * 3, q = i * 4; N[q] = Math.round(m.normal[p] * 127); N[q + 1] = Math.round(m.normal[p + 1] * 127); N[q + 2] = Math.round(m.normal[p + 2] * 127); N[q + 3] = Math.round(m.aux[p + 1] * 127); C[q] = b(m.color[p]); C[q + 1] = b(m.color[p + 1]); C[q + 2] = b(m.color[p + 2]); C[q + 3] = m.shade ? b(m.shade[i]) : 255; L[q] = s(m.lay[i * 2]); L[q + 1] = s(m.lay[i * 2 + 1]); L[q + 2] = Math.round(m.aux[p]); L[q + 3] = Math.round(Math.max(-1, Math.min(1, m.aux[p + 2])) * 32767); }
  g.setAttribute('position', new THREE.BufferAttribute(m.position, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 4, true)); g.setAttribute('color', new THREE.BufferAttribute(C, 4, true)); g.setAttribute('lay', new THREE.BufferAttribute(L, 4, true));
  g.setIndex(new THREE.BufferAttribute(n < 65536 ? new Uint16Array(m.index) : new Uint32Array(m.index), 1)); g.computeBoundingSphere(); g.computeBoundingBox(); return g;
}
export const bytes = (m) => m.n * 28 + m.k * (m.n < 65536 ? 2 : 4);

// o.cheap: a processor draws the picture; o.fine: relief from the grain (medium and up on a computer)
export function createSkin(U, o = {}) {
  const c4 = attribute('color', 'vec4'), l4 = attribute('lay', 'vec4'), n4 = attribute('normal', 'vec4'), id = round(l4.z.mul(32767)), is = (k) => abs(id.sub(STUFF[k].n)).lessThan(0.5);
  const tint = uniform(new THREE.Vector4()).onObjectUpdate(({ object }, self) => { self.value.copy(object.userData.tint || ZERO); }), CLAY = vec3(0.45, 0.445, 0.435), SNOW = vec3(0.865, 0.888, 0.915);
  const white = (c) => mix(c, SNOW, lying(U, positionWorld.xz).mul(0.92).mul(smoothstep(0.5, 0.85, normalWorldGeometry.y.add(o.cheap ? 0 : vnoise(positionWorld.xz.mul(0.6)).mul(0.15))))), extra = l4.w;
  // paper and glass with light behind them: from the room at dusk, from the day outside for whoever is in the room
  const lampLight = (c) => { const e = max(extra, 0).mul(U.dusk), warm = select(is('paper'), vec3(0.92, 0.50, 0.185), vec3(0.74, 0.40, 0.15)), day = max(extra.negate(), 0).mul(float(1).sub(U.night)).mul(0.62); return select(is('paper').or(is('glass')), warm.mul(e).add(c.mul(day)), select(is('lamp'), c.mul(2.2), vec3(0))); };
  if (o.cheap) { const m = new THREE.MeshLambertNodeMaterial(), c = white(pow(c4.rgb, vec3(2.2)).mul(mix(float(0.45), float(1), c4.a))); m.colorNode = mix(mix(c, tint.rgb, tint.a), CLAY, U.clay); m.emissiveNode = lampLight(c).add(tint.rgb.mul(tint.a).mul(0.5)); m.setupEnvironment = () => null; m.name = 'built'; return m; }
  const out = { rough: property('float', 'builtRough'), metal: property('float', 'builtMetal'), glow: property('vec3', 'builtGlow'), tall: property('float', 'builtTall') };
  const piece = varying(fract(n4.w.add(float(instanceIndex).mul(0.61803))));

  const look = Fn(() => {
    const a = l4.x.mul(SPAN).toVar(), c = l4.y.mul(SPAN).toVar(), s = piece.toVar(), e = extra.toVar(), C = pow(c4.rgb, vec3(2.2)).toVar(), k = float(1).toVar(), rough = float(0.85).toVar(), metal = float(0).toVar();
    // how many metres a pixel covers here: a grain of f lines a metre is let go before it is finer than that
    const px = max(abs(a.dFdx()).add(abs(a.dFdy())), abs(c.dFdx()).add(abs(c.dFdy()))).toVar(), band = (f) => float(1).sub(smoothstep(0.22, 0.7, px.mul(f))), n = (x, y) => vnoise(vec2(x, y));
    If(is('wood').or(is('char')).or(is('paint')), () => {      // long streaks, finer ones among them; paint hides most of it
      const q = s.mul(61.7), w = n(a.mul(1.7).add(q), c.mul(7).add(q)).mul(0.05), g = n(a.mul(2.2).add(q), c.add(w).mul(95)).sub(0.35).mul(0.30).mul(band(60)).add(n(a.mul(0.9).add(q), c.add(w).mul(26)).sub(0.5).mul(0.22).mul(band(18)));
      k.assign(float(1).sub(g.mul(select(is('paint'), 0.3, select(is('char'), 1.6, 1))))); rough.assign(select(is('paint'), 0.42, select(is('char'), 0.58, 0.72)).add(g.mul(0.35)));
    }).ElseIf(is('plaster'), () => { k.assign(n(a.mul(1.1).add(3), c.mul(0.9).add(s.mul(9))).mul(0.14).add(0.93).mul(float(1).sub(n(a.mul(9), c.mul(23)).sub(0.5).mul(0.07).mul(band(15)))).mul(float(1).sub(n(a.mul(90), c.mul(90)).sub(0.5).mul(0.05).mul(band(60))))); rough.assign(0.93);
    }).ElseIf(is('tile').or(is('slate')).or(is('stone')), () => {
      const st = is('stone'); k.assign(n(a.mul(select(st, 3, 11)).add(s.mul(50)), c.mul(select(st, 3, 11)).add(s.mul(20))).mul(0.26).add(0.84).mul(float(1).sub(n(a.mul(38), c.mul(38).add(s.mul(9))).sub(0.45).mul(select(st, 0.22, 0.08)).mul(band(26))))); rough.assign(select(st, 0.9, select(is('tile'), 0.5, 0.62)).add(k.oneMinus().mul(0.5)));
      If(e.greaterThan(0.5).and(st.not()), () => { const row = fract(a.mul(4.25)); k.mulAssign(float(1).sub(smoothstep(0.86, 0.97, row).mul(0.42).mul(band(5)))); k.mulAssign(mix(float(0.955), n(floor(a.mul(4.25)).mul(7.3).add(0.5), floor(c.mul(3.7)).add(0.5)).mul(0.24).add(0.835), band(4))); });      // courses of tiles, seen from across the street
      If(e.greaterThan(0.5).and(st), () => {      // field stones in their mortar, or setts: rows of uneven stones, each a little lighter or darker, round at its corners
        const z = select(e.greaterThan(0.85), vec2(0.34, 0.185), vec2(0.21, 0.135)), r = floor(c.div(z.y)), v = c.div(z.y).sub(r), x = a.div(z.x).add(n(r.mul(3.7).add(0.5), float(4.5)).mul(5)), q = floor(x), w = n(q.mul(2.9).add(0.5), r.mul(5.3).add(0.5)), g = x.sub(q), near = min(min(g, g.oneMinus()).mul(z.x), min(v, v.oneMinus()).mul(z.y)), corner = min(g, g.oneMinus()).mul(z.x).mul(min(v, v.oneMinus()).mul(z.y)), f = band(9);
        const joint = float(1).sub(smoothstep(0.006, 0.02, near).mul(smoothstep(0.00012, 0.0005, corner))); k.mulAssign(w.sub(0.5).mul(0.42).mul(f).add(1).mul(float(1).sub(smoothstep(0.02, 0.05, near).oneMinus().mul(0.14).mul(f)))); C.assign(mix(C, C.mul(0.62).add(vec3(0.05, 0.046, 0.04)), joint.mul(f).add(float(1).sub(f).mul(0.2)))); });
    }).ElseIf(is('brick'), () => {
      k.assign(n(a.mul(24).add(s.mul(70)), c.mul(24)).mul(0.26).add(0.86).mul(float(1).sub(n(a.mul(90), c.mul(90)).sub(0.5).mul(0.2).mul(band(60))))); rough.assign(0.9);
      If(e.greaterThan(0.5), () => {      // a flat face: the bond is drawn on it, long and short by turns, as the bricks of parts.js lie
        const row = floor(c.div(0.075)), v = c.sub(row.mul(0.075)), per = 0.3375, u0 = a.add(fract(row.mul(0.5)).mul(per)), m = floor(u0.div(per)), u = u0.sub(m.mul(per)), head = step(0.225, u), h = n(m.mul(2).add(head).mul(3.71).add(0.5), row.mul(5.13).add(0.5)), b = band(14);
        const joint = max(step(0.065, v), max(step(0.215, u).mul(step(u, 0.225)), step(0.3275, u))); k.mulAssign(h.sub(0.5).mul(0.44).mul(b).add(1)); C.assign(mix(C, vec3(0.36, 0.33, 0.28), joint.mul(b).add(float(1).sub(b).mul(0.17)))); k.mulAssign(0.9);
      });
    }).ElseIf(is('thatch').or(is('straw')), () => { const b = band(60), g = n(c.mul(95).add(s.mul(40)), a.mul(3.2)); k.assign(mix(float(0.97), g.mul(0.5).add(0.72), b).mul(n(c.mul(9), a.mul(1.4)).mul(0.24).add(0.86)).mul(smoothstep(0, 0.3, fract(a.mul(1.9).add(n(c.mul(1.3), 1).mul(0.5)))).mul(0.07).add(0.95))); rough.assign(0.97);
    }).ElseIf(is('paper'), () => { k.assign(n(a.mul(30), c.mul(30)).mul(0.05).mul(band(20)).add(0.97)); rough.assign(0.9);
    }).ElseIf(is('mat'), () => { k.assign(sin(c.mul(1100)).mul(0.06).mul(band(170)).add(0.95).add(n(a.mul(3), c.mul(40).add(s.mul(9))).sub(0.5).mul(0.08))); rough.assign(0.88);
    }).ElseIf(is('bamboo'), () => { const t = fract(a.mul(3.1).add(s)); k.assign(float(1).sub(float(1).sub(smoothstep(0, 0.06, abs(t.sub(0.5)))).mul(0.35).mul(band(12))).mul(n(a.mul(3), c.mul(160)).mul(0.1).mul(band(110)).add(0.95))); rough.assign(0.46);
    }).ElseIf(is('cloth'), () => { k.assign(sin(a.mul(2200)).mul(sin(c.mul(2200))).mul(0.05).mul(band(360)).add(0.97).add(n(a.mul(6), c.mul(6)).sub(0.5).mul(0.06))); rough.assign(0.95);
    }).ElseIf(is('metal'), () => { k.assign(n(a.mul(9), c.mul(70)).mul(0.14).mul(band(50)).add(0.93)); rough.assign(0.42); metal.assign(0.85);
    }).ElseIf(is('glass'), () => { rough.assign(0.07); }).ElseIf(is('earth').or(is('leaf')), () => { const w = positionWorld; k.assign(n(w.x.mul(2.3).add(a), w.z.mul(2.3)).mul(0.3).add(0.82).sub(n(w.x.mul(23), w.z.mul(23)).sub(0.5).mul(0.2).mul(band(16)))); rough.assign(0.95); });
    // Under a roof the light on a floor comes in at the sides, from the horizon and off the ground, and not from the blue overhead that the sky's own light
    // takes it from: so what lies flat and sees little sky is given that much more red and green, by day
    { const f = float(1).sub(c4.a).mul(max(normalWorldGeometry.y, 0)).mul(float(1).sub(U.dusk)); C.mulAssign(vec3(0.95, 0.42, -0.1).mul(f).add(1)); }
    C.mulAssign(pow(max(k, 0.05), 1.6)); const lit = white(C); out.rough.assign(mix(clamp(rough, 0.05, 1), 0.85, U.clay)); out.metal.assign(metal.mul(float(1).sub(U.clay))); out.glow.assign(lampLight(C)); out.tall.assign(k);
    return mix(mix(lit, tint.rgb, tint.a), CLAY, U.clay);
  });
  // What lies flat in the shade gets a little light from the walls and the horizon about it, which the sky's own light leaves out. Of an evening that is most
  // of what it has: without it stone is so dark that the film, which takes the least of the three colours away there, makes navy blue of grey.
  // (diffuseColor: the colour as it is in the end, with that of the tile it is on in it)
  const faint = diffuseColor.rgb.mul(0.07).mul(max(normalWorldGeometry.y, 0)).mul(c4.a).mul(float(1).sub(U.dusk));
  const m = new THREE.MeshStandardNodeMaterial(); m.colorNode = look(); m.roughnessNode = out.rough; m.metalnessNode = out.metal; m.aoNode = c4.a.mul(0.74).add(0.26); m.emissiveNode = out.glow.mul(float(1).sub(U.clay)).add(tint.rgb.mul(tint.a).mul(0.5)).add(faint);
  if (o.fine) m.normalNode = Fn((b) => { if (b.renderer.getMRT && b.renderer.getMRT()) return normalViewGeometry;      // the grain stands up a little: the lean of its height across the screen (after Mikkelsen, 2010), let go with distance
    const N = normalViewGeometry, sx = positionView.dFdx(), sy = positionView.dFdy(), r1 = cross(sy, N), r2 = cross(N, sx), det = dot(sx, r1), t = out.tall, f = float(0.0016).mul(exp(positionView.z.mul(0.12))), g = sign(det).mul(r1.mul(t.dFdx().mul(f)).add(r2.mul(t.dFdy().mul(f)))); return normalize(N.mul(abs(det)).sub(g)); })();
  // cloth moves in the wind by as much as it hangs free
  m.positionNode = Fn(() => { const s = select(is('cloth'), max(extra, 0), 0), w = modelWorldMatrix.mul(vec4(positionLocal, 1)).xyz, ph = U.time.mul(1.7).add(w.x.mul(0.9)).add(w.z.mul(0.7)), off = vec3(sin(ph).mul(0.05), 0, cos(ph.mul(0.83)).mul(0.09).add(sin(U.time.mul(0.6).add(w.x.mul(0.1))).mul(0.06))).mul(s).mul(U.wind); return positionLocal.add(modelWorldMatrixInverse.mul(vec4(off, 0)).xyz); })();
  m.name = 'built'; return m;
}

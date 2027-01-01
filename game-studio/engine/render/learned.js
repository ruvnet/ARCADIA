// The light a world has learnt (light/learn.js), on whatever is drawn in it: how much of the sky each place sees, and the colour that comes back from what stands around, at every hour. The small
// network is asked for every point that is drawn, or, where points are dear, at every corner. It takes no picture and no extra pass, so it works the same with WebGPU, with WebGL 2 and on a phone.
//   const L = createLearned(E, scene); L.wear(net | null)      L.update(sky, amount)      L.on
import { THREE, TSL } from './lib.js'; import { layout, SIDE, MAP, WIDE } from '../light/net.js'; import { BRIGHT, LIT } from '../light/learn.js';
const { Fn, vec3, vec4, float, uniform, uniformArray, texture, varying, positionWorld, normalWorld, normalWorldGeometry, mix, smoothstep, length, max, sin, exp, dot, diffuseColor } = TSL;
class LearnedLight extends THREE.Light { constructor(q) { super(0xffffff, 1); this.type = 'LearnedLight'; this.isLearnedLight = true; Object.assign(this, q); } }
class LearnedLightNode extends THREE.AnalyticLightNode {
  static get type() { return 'LearnedLightNode'; }
  setup(builder) {
    // blades, leaves and people are all corners, close together: asked there, and carried across. A wall has four: asked at every point. The ground is asked at every point too, but reads the map at its
    // corners: it wears so many pictures already that some phones have no room for another
    const Q = this.light, M = builder.material, close = M.isMeadowMaterial || M.isLeafMaterial || builder.object?.isSkinnedMesh || /^(bark|flowers|petals|leaf|person|animal)$/.test(M.name || ''), ground = /^ground/.test(M.name || ''), w4 = WIDE / 4;
    const where = positionWorld.sub(Q.middle).div(Q.reach), spot = where.xz.mul((SIDE - 1) / SIDE / 2).add(0.5), read = Q.map.sample(spot), keeps = ground ? varying(Q.map.sample(spot).level(0)) : close ? read.level(0) : read;
    const asked = Fn(() => {
      const p = where, n = M.isMeadowMaterial ? vec3(0, 1, 0) : close ? normalWorldGeometry : normalWorld, N = Q.numbers, X = [vec4(p.x, p.y.mul(2).sub(1), p.z, n.x).toVar(), vec4(n.y, n.z, Q.sun.x, Q.sun.y.mul(2).sub(1)).toVar(), vec4(keeps).toVar()]; let at = 0;
      // each block: what is added, then four rows of a layer's table, four columns at a time
      const layer = (from, many) => Array.from({ length: many }, () => { const s = N.element(at++).toVar(); for (const x of from) { s.addAssign(vec4(dot(N.element(at), x), dot(N.element(at + 1), x), dot(N.element(at + 2), x), dot(N.element(at + 3), x))); at += 4; } return s; }), sines = (l) => l.map((s) => sin(s).toVar());
      const [y, z] = layer(sines(layer(sines(layer(X, w4)), w4)), Q.lamps ? 2 : 1), in1 = float(1).sub(smoothstep(0.86, 1.0, length(p.xz))).mul(float(1).sub(smoothstep(1.0, 1.15, p.y))).mul(Q.much);
      const day = max(y.yzw, 0).mul(in1).mul(Q.back).div(BRIGHT), lit = Q.lamps ? max(exp(z.xyz.mul(Math.log(1 + LIT))).sub(1), 0).div(LIT).mul(in1).mul(Q.glow) : vec3(0); return vec4(mix(float(1), y.x.clamp(0.1, 1), in1), day.add(lit));
    });
    const known = (close ? varying(asked()) : asked()).toVar();
    builder.context.ambientOcclusion.mulAssign(known.x); builder.context.reflectedLight.directDiffuse.addAssign(known.yzw.mul(diffuseColor.rgb).mul(1 / Math.PI));
  }
}
LearnedLight.registerNode(LearnedLightNode);
// the network's numbers in the order the card reads them: for every four of a layer, what is added, then its table in squares of four
export function rows(net) { const { d } = net, out = []; for (const l of layout()) for (let o = 0; o < l.out; o += 4) { out.push([0, 1, 2, 3].map((k) => d[l.b + o + k])); for (let i = 0; i < l.in; i += 4) for (let k = 0; k < 4; k++) out.push([0, 1, 2, 3].map((j) => d[l.w + (o + k) * l.in + i + j])); } return out; }
export function createLearned(E, scene) {
  let light = null; const L = { get on() { return !!light; }, net: null,
    wear(net) { if (light) { scene.remove(light); light.dispose?.(); light.pic.dispose(); light = null; } L.net = net || null; if (!net || E.SOFT) return; const H = THREE.DataUtils.toHalfFloat, pic = new THREE.DataTexture(Uint16Array.from(net.d.subarray(0, MAP), (v) => H(Math.max(-6e4, Math.min(6e4, v)))), SIDE, SIDE, THREE.RGBAFormat, THREE.HalfFloatType); pic.minFilter = pic.magFilter = THREE.LinearFilter; pic.generateMipmaps = false; pic.needsUpdate = true; const R = rows(net); light = new LearnedLight({ pic, map: texture(pic), numbers: uniformArray(R.map((r) => new THREE.Vector4(...r)), 'vec4'), middle: uniform(new THREE.Vector3(...net.middle)), reach: uniform(new THREE.Vector3(net.reach, net.high, net.reach)), sun: uniform(new THREE.Vector3(0, 1, 0)), back: uniform(new THREE.Vector3()), glow: uniform(0), lamps: net.lamps || 0, much: uniform(1) }); scene.add(light); },
    // the lamps that stand still are in it: nobody else need light them (lamps.js)      glow: how bright they all are just now
    get lamps() { return light && light.lamps ? L.net.when : null; }, set glow(v) { if (light) light.glow.value = v * light.much.value; },
    update(sky, much = 1) { if (!light) return; const s = sky.sun, k = s.visible === false ? 0 : s.intensity; light.sun.value.set(...sky.dir); light.back.value.set(s.color.r * k, s.color.g * k, s.color.b * k); light.much.value = much; } };
  return L;
}

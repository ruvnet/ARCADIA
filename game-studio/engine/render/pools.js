// The light of many lamps at once, cheaply. A point light costs every surface a full reckoning, so only a few are lit (lamps.js). The others are here, in one light: what falls on a place from each,
// by how far it is and which way the surface faces, added up as light without a glint. It is a few sums a lamp and no picture, so a phone can have six where it could have two.
//
//   const P = createPools(E, scene);      P.set([{ pos: [x, y, z], range, color: [r, g, b] in linear light, times how strong }, ...])      every frame; what is beyond MANY is left out      P.on
import { THREE, TSL } from './lib.js';
const { Fn, Loop, vec3, float, uniformArray, uniform, positionWorld, normalWorld, dot, length, max, int, saturate } = TSL;
export const MANY = { minimal: 0, low: 6, medium: 10, high: 14, ultra: 16 };

class PoolLight extends THREE.Light { constructor(n) { super(0xffffff, 1); this.type = 'PoolLight'; this.isPoolLight = true; this.at = uniformArray(Array.from({ length: n }, () => new THREE.Vector4(0, -1e4, 0, 1)), 'vec4'); this.is = uniformArray(Array.from({ length: n }, () => new THREE.Vector4()), 'vec4'); this.many = uniform(0, 'int'); this.most = n; } }
class PoolLightNode extends THREE.AnalyticLightNode {
  static get type() { return 'PoolLightNode'; }
  setup(builder) {
    const L = this.light, sum = Fn(() => {
      const all = vec3(0).toVar();
      Loop({ start: int(0), end: L.many, type: 'int', condition: '<' }, ({ i }) => {
        const p = L.at.element(i), to = p.xyz.sub(positionWorld), d = max(length(to), 0.25).toVar(), rim = saturate(float(1).sub(d.div(p.w).pow(4)));      // (as a point light of three's fades towards its range)
        all.addAssign(L.is.element(i).xyz.mul(saturate(dot(normalWorld, to.div(d)).mul(0.8).add(0.2))).mul(rim.mul(rim)).div(d.mul(d)));
      });
      return all;
    });
    builder.context.irradiance.addAssign(sum());
  }
}
PoolLight.registerNode(PoolLightNode);

export function createPools(E, scene) {
  let light = null; const P = { get on() { return !!light; }, lit: 0,
    set(list) {
      const n = E.SOFT ? 0 : MANY[E.tier] ?? 6; if (!list.length || !n) { if (light) { light.many.value = 0; P.lit = 0; } return; }
      if (light && light.most !== n) { scene.remove(light); light.dispose?.(); light = null; } if (!light) { light = new PoolLight(n); scene.add(light); }
      const k = Math.min(n, list.length); for (let i = 0; i < k; i++) { const a = list[i]; light.at.array[i].set(a.pos[0], a.pos[1], a.pos[2], Math.max(0.5, a.range)); light.is.array[i].set(a.color[0], a.color[1], a.color[2], 0); } light.many.value = P.lit = k;
    },
    gone() { if (light) { scene.remove(light); light = null; } } };
  return P;
}

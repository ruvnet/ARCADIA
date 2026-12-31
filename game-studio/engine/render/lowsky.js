// The sky by day as a phone draws it: the same air and the same kind of clouds as three.js's SkyMesh, for about a fifth of the work a pixel.
// The air is its formula word for word (after Preetham, Shirley and Smits; three.js, MIT licence); what the sun and the air are at this hour is
// worked out once a corner of the dome. The clouds there are five noises of four sums each at every pixel of sky, and most of what a level view
// cost a phone. Here two of the four sizes of billow lie together in a picture of 256 by 256 that repeats, and three looks at it make the cloud:
// the large billows, the small ones that drift through them, and where there is a gap.
//   lowSky(dome)     the colour of the sky for a SkyMesh, whose settings it follows (turbidity, rayleigh, cloudCoverage ...)
import { THREE, TSL } from './lib.js';
const { Fn, If, float, vec3, vec4, acos, clamp, dot, exp, max, min, mix, normalize, positionWorld, cameraPosition, pow, smoothstep, texture, time, varying } = TSL;

const SIDE = 256, CELLS = 16, HIGH = 1.6; let sheet = null;
const fr = (x) => x - Math.floor(x);
const lean = (x, y) => { let a = fr(x * 0.1031), b = fr(y * 0.1030), c = fr(x * 0.0973); const d = a * (b + 33.33) + b * (c + 33.33) + c * (a + 33.33); a += d; b += d; c += d; return [fr((a + b) * c) * 2 - 1, fr((a + c) * b) * 2 - 1]; };
const billow = (x, y, n, grid) => {      // a noise of slopes, n cells to the picture: 0 on the average, about -1 to 1
  const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, s = u * u * u * (u * (u * 6 - 15) + 10), t = v * v * v * (v * (v * 6 - 15) + 10), g = (a, b, p, q) => { const k = ((b % n) * n + (a % n)) * 2; return grid[k] * p + grid[k + 1] * q; };
  const a = g(i, j, u, v), b = g(i + 1, j, u - 1, v), c = g(i, j + 1, u, v - 1), d = g(i + 1, j + 1, u - 1, v - 1), lo = a + (b - a) * s; return (lo + (c + (d - c) * s - lo) * t) * 1.6;
};
export const billows = () => {
  if (sheet) return sheet; const grid = (n) => { const g = new Float32Array(n * n * 2); for (let y = 0, k = 0; y < n; y++) for (let x = 0; x < n; x++) { const l = lean(x, y); g[k++] = l[0]; g[k++] = l[1]; } return g; }, one = grid(CELLS), two = grid(CELLS * 2), d = new Uint8Array(SIDE * SIDE);
  for (let y = 0, k = 0; y < SIDE; y++) for (let x = 0; x < SIDE; x++) { const p = (x + 0.5) / SIDE * CELLS, q = (y + 0.5) / SIDE * CELLS, v = billow(p, q, CELLS, one) + 0.5 * billow(p * 2, q * 2, CELLS * 2, two); d[k++] = Math.max(0, Math.min(255, Math.round((v / HIGH * 0.5 + 0.5) * 255))); }
  sheet = new THREE.DataTexture(d, SIDE, SIDE, THREE.RedFormat, THREE.UnsignedByteType); sheet.name = 'billows'; sheet.wrapS = sheet.wrapT = THREE.RepeatWrapping; sheet.magFilter = THREE.LinearFilter; sheet.minFilter = THREE.LinearMipmapLinearFilter; sheet.generateMipmaps = true; sheet.needsUpdate = true; return sheet;
};
const look = (p) => texture(billows(), p.div(CELLS)).r.sub(0.5).mul(HIGH * 2);

export function lowSky(dome) {
  // the sun and the air at this hour: the same at every corner of the dome
  const sun = normalize(dome.sunPosition), fade = float(1).sub(clamp(float(1).sub(exp(dome.sunPosition.y.div(450000))), 0, 1)),
    vSun = varying(sun), vE = varying(max(0, float(1).sub(pow(float(2.718281828459045), float(1.6110731556870734).sub(acos(clamp(sun.y, -1, 1))).div(1.5).negate()))).mul(1000)),
    vR = varying(vec3(5.804542996261093e-6, 1.3562911419845635e-5, 3.0265902468824876e-5).mul(dome.rayleigh.sub(float(1).sub(fade)))),
    vM = varying(vec3(1.8399918514433978e14, 2.7798023919660528e14, 4.0790479543861094e14).mul(dome.turbidity.mul(0.2 * 10e-18 * 0.434)).mul(dome.mieCoefficient));
  return Fn(() => {
    const d = normalize(positionWorld.sub(cameraPosition)).toVar(), up = max(d.y, 0).toVar(), long = float(1).div(up.add(float(0.15).mul(pow(float(93.885).sub(acos(up).mul(57.29577951308232)), -1.253)))).toVar();
    const Fex = exp(vR.mul(long.mul(8.4e3)).add(vM.mul(long.mul(1.25e3))).negate()).toVar(), at = dot(d, vSun).toVar(), g = dome.mieDirectionalG, gg = g.mul(g), half = at.mul(0.5).add(0.5);
    const rays = vR.mul(half.mul(half).add(1).mul(0.05968310365946075)).add(vM.mul(float(1).sub(gg).mul(0.07957747154594767).div(pow(float(1).sub(g.mul(2).mul(at)).add(gg), 1.5)))), lit = vE.mul(rays.div(vR.add(vM))).toVar(), a = lit.mul(float(1).sub(Fex)).toVar();
    const Lin = a.mul(a.sqrt()).toVar(); Lin.mulAssign(mix(vec3(1), lit.mul(Fex).sqrt(), clamp(pow(float(1).sub(vSun.y), 5), 0, 1)));
    const L0 = Fex.mul(0.1), disc = min(vE.mul(Fex), 80).mul(760).mul(clamp(at.sub(0.9999566769464484).mul(50000), 0, 1).mul(dome.showSunDisc)).toVar(), c = Lin.add(L0).mul(0.04).add(disc).add(vec3(0, 0.0003, 0.00075)).toVar();
    If(d.y.greaterThan(0).and(dome.cloudCoverage.greaterThan(0)), () => {
      const p = d.xz.div(d.y.mul(mix(1, 0.1, dome.cloudElevation))).mul(dome.cloudScale).add(time.mul(dome.cloudSpeed)).mul(1000).toVar(), drift = time.mul(dome.cloudSpeed).mul(900);
      const body = look(p).add(look(p.mul(4).add(drift)).mul(0.25)).mul(0.7).add(0.5).clamp(0, 1).toVar(), cov = clamp(dome.cloudCoverage.add(look(p.mul(0.3)).mul(0.2)), 0, 1), thin = float(1).sub(cov).toVar();
      const foot = smoothstep(0, dome.cloudElevation.mul(0.06).add(0.03), d.y).toVar(), mask = smoothstep(thin, thin.add(0.3), body).mul(foot).toVar(), deep = max(0, body.sub(thin)).toVar(), beer = exp(deep.mul(-4)).toVar();
      const light = vE.mul(Fex).mul(0.22 * 0.04).toVar(), shade = mix(0.45, 1, beer.mul(float(1).sub(beer.mul(beer))).mul(2.6).clamp(0, 1)), silver = float(0.51).div(pow(float(1.49).sub(at.mul(1.4)), 1.5)).clamp(0, 3), edge = mask.mul(float(1).sub(mask)).mul(4);
      const cloud = Lin.mul(0.04).add(vec3(0, 0.0003, 0.00075)).add(light.mul(shade.add(silver.mul(edge).mul(0.6)))).mul(smoothstep(-0.08, 0.3, vSun.y).max(0.03)), hides = float(1).sub(exp(deep.mul(dome.cloudDensity).mul(-12))).mul(foot).toVar();
      c.subAssign(L0.mul(0.04).add(disc).mul(hides)); c.assign(mix(c, mix(c, cloud, Fex), hides));
    });
    return vec4(c, 1);
  })();
}

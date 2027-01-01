// What the ground and the water need to know of the land away from the point they are drawing, as small pictures:
//   lay     how high the land is (one number a place, half precision), over the whole country: fine over the ground itself, coarser beyond.
//           The water reads its depth from it, and a phone everything it knows of the bed.
//   shade   up to what height a place lies in the shadow of the land, for where the sun is now. The sun's shadow maps reach some tens of
//           metres; a mountain's shadow is half a mile long. Worked out by one sweep over the land, a millisecond or two, when the sun has moved.
//   tone    the land's colour, as seen from far off: what stands in the water upside down, and the bed on a phone
// All of it is worked out from the terrain (terrain.js), by the processor, when a world is built.
import { THREE, TSL } from '../render/lib.js';
import { clamp } from '../math.js';
import { ripples, foam, grain, cliff } from './textures.js';
const { texture, uniform, abs, min, max, sign, float, smoothstep, positionWorld } = TSL;

// The four small pictures of textures.js as the renderer has them, each made the first time it is asked for and kept for the page: a third of a
// megabyte apiece, the same ones for every world. name: 'ripples' | 'foam' | 'grain' | 'cliff'
const MAKE = { ripples, foam, grain, cliff };
export function picture(data, n, o = {}) { const t = new THREE.DataTexture(data, n, n, THREE.RGBAFormat, THREE.UnsignedByteType); t.wrapS = t.wrapT = o.once ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = o.sharp || 1; t.needsUpdate = true; return t; }
export const shared = (E, name) => { const kept = E.three.small ||= {}; if (!kept[name]) { const P = MAKE[name](name === 'cliff' && E.LOW ? 128 : 256); kept[name] = picture(P.data, P.n, { sharp: E.LOW ? 4 : 8 }); kept[name].of = P; } return kept[name]; };

const INNER = 0.36;      // the ground itself takes this much of the picture to either side of its middle; the country beyond it the rest

export function createMaps(T, o = {}) {
  const half = T.half, reach = Math.max(half, T.reach || half), wide = reach > half * 1.02, n = o.size || 256, H = THREE.DataUtils.toHalfFloat;
  const inner = wide ? INNER : 0.5, back = (u) => { const a = Math.abs(u - 0.5), s = a <= inner ? a * half / inner : half + (a - inner) * (reach - half) / (0.5 - inner); return u < 0.5 ? -s : s; };      // (from the picture to the land)
  const height = o.heightAt || T.heightAt, M = { T, n, half, reach, wide, sun: null };

  // ---- how high the land is
  const lay = new Uint16Array(n * n), raw = M.raw = new Float32Array(n * n), line = Float64Array.from({ length: n }, (_, i) => back((i + 0.5) / n)); for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { let y = height(line[i], line[j]); if (T.sea && (i < 2 || j < 2 || i > n - 3 || j > n - 3)) y = Math.min(y, T.water - 9); raw[j * n + i] = y; lay[j * n + i] = H(clamp(y, -2000, 2000)); }
  // (round an island the rim is deep water whatever lies there: beyond it the picture goes on as it ends)
  M.lay = new THREE.DataTexture(lay, n, n, THREE.RedFormat, THREE.HalfFloatType); M.lay.magFilter = M.lay.minFilter = THREE.LinearFilter; M.lay.wrapS = M.lay.wrapT = THREE.ClampToEdgeWrapping; M.lay.needsUpdate = true;
  const uHalf = uniform(half), uReach = uniform(reach), uInner = uniform(inner);
  // where a point of the land is in the picture
  M.uv = (xz) => { const s = abs(xz), a = min(s, uHalf).mul(uInner).div(uHalf).add(wide ? max(s.sub(uHalf), 0).mul(float(0.5).sub(uInner)).div(uReach.sub(uHalf)) : 0); return sign(xz).mul(a).add(0.5); };
  M.heightAt = (xz) => texture(M.lay, M.uv(xz)).level(0).r;      // (asked for in both halves of a shader: the picture has no smaller copies)

  // the height at a point, from the picture (for what follows, and wherever a few centimetres do not matter)
  const across = (v) => { const s = Math.abs(v), a = s <= half ? s * inner / half : inner + (s - half) * (0.5 - inner) / Math.max(1e-6, reach - half); return clamp((v < 0 ? 0.5 - a : 0.5 + a) * n - 0.5, 0, n - 1.001); };
  function sampleRaw(x, z) { const u = across(x), v = across(z), i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, k = j * n + i; return (raw[k] * (1 - a) + raw[k + 1] * a) * (1 - b) + (raw[k + n] * (1 - a) + raw[k + n + 1] * a) * b; }
  M.near = sampleRaw;

  // ---- its colour from far off. paint(x, z, y, ny, ridge) -> [r, g, b] in linear light; kept as square roots, where eight bits are enough
  if (o.paint) {
    const t = o.toneSize || 128, px = new Uint8Array(t * t * 4), at = (x, z) => sampleRaw(x, z); for (let j = 0; j < t; j++) { const z = back((j + 0.5) / t), dz = Math.abs(back((j + 1) / t) - z); for (let i = 0; i < t; i++) { const x = back((i + 0.5) / t), d = Math.abs(back((i + 1) / t) - x), y = at(x, z), gx = (at(x + d, z) - at(x - d, z)) / (2 * d), gz = (at(x, z + dz) - at(x, z - dz)) / (2 * dz), l = 1 / Math.hypot(gx, 1, gz), c = o.paint(x, z, y, l), k = (j * t + i) * 4;
      px[k] = Math.min(255, Math.sqrt(Math.max(0, c[0])) * 255); px[k + 1] = Math.min(255, Math.sqrt(Math.max(0, c[1])) * 255); px[k + 2] = Math.min(255, Math.sqrt(Math.max(0, c[2])) * 255); px[k + 3] = 255; } }
    M.tone = new THREE.DataTexture(px, t, t, THREE.RGBAFormat, THREE.UnsignedByteType); M.tone.magFilter = M.tone.minFilter = THREE.LinearFilter; M.tone.wrapS = M.tone.wrapT = THREE.ClampToEdgeWrapping; M.tone.needsUpdate = true;
    M.toneAt = (xz) => { const c = texture(M.tone, M.uv(xz)).level(0).rgb; return c.mul(c); };
  }

  // ---- the shadow of the land itself
  if (o.shade) {
    const m = o.shadeSize || 256, R = Math.min(reach, half * 1.5), c = 2 * R / m, ground = new Float32Array(m * m), over = new Float32Array(m * m), bits = new Uint16Array(m * m); for (let j = 0; j < m; j++) for (let i = 0; i < m; i++) ground[j * m + i] = sampleRaw(-R + (i + 0.5) * c, -R + (j + 0.5) * c);
    M.shade = new THREE.DataTexture(bits, m, m, THREE.RedFormat, THREE.HalfFloatType); M.shade.magFilter = M.shade.minFilter = THREE.LinearFilter; M.shade.wrapS = M.shade.wrapT = THREE.ClampToEdgeWrapping; const NONE = H(-1000); bits.fill(NONE); M.shade.needsUpdate = true;
    const uR = uniform(R), uC = uniform(c);
    // Line by line away from the sun: what the place before it (towards the sun) hides, less what the light falls in one step, or what that place's own ground hides, if that is more
    // (nothing given for the direction: no shadow at all)
    M.light = (d) => {
      if (!d) { if (M.sun) { M.sun = null; bits.fill(NONE); M.shade.needsUpdate = true; } return false; }
      if (M.sun && Math.abs(M.sun[0] - d[0]) + Math.abs(M.sun[1] - d[1]) + Math.abs(M.sun[2] - d[2]) < 0.004) return false; M.sun = [d[0], d[1], d[2]];
      const flat = Math.hypot(d[0], d[2]); if (flat < 1e-3 || d[1] / flat > 6) { bits.fill(NONE); M.shade.needsUpdate = true; return true; }
      const alongX = Math.abs(d[0]) >= Math.abs(d[2]), a = alongX ? d[0] : d[2], b = alongX ? d[2] : d[0], sg = a > 0 ? 1 : -1, slip = b / Math.abs(a), drop = d[1] / Math.abs(a) * c, A = alongX ? 1 : m, B = alongX ? m : 1;
      for (let s = 0; s < m; s++) { const i = sg > 0 ? m - 1 - s : s; for (let j = 0; j < m; j++) { const k = i * A + j * B; if (s === 0) { over[k] = -1e4; continue; } const q = j + slip, j0 = Math.floor(q), f = q - j0, p = (i + sg) * A; if (j0 < 0 || j0 + 1 >= m) { over[k] = -1e4; continue; }
        const k0 = p + j0 * B, k1 = k0 + B, hid = over[k0] * (1 - f) + over[k1] * f, top = ground[k0] * (1 - f) + ground[k1] * f; over[k] = Math.max(hid, top) - drop; } }
      for (let k = 0; k < m * m; k++) bits[k] = over[k] < -900 ? NONE : H(over[k]); M.shade.needsUpdate = true; return true;
    };
    M.shadeUnder = (x, z) => { const i = Math.round((x + R) / c - 0.5), j = Math.round((z + R) / c - 0.5); return i < 0 || j < 0 || i >= m || j >= m ? -1e4 : over[j * m + i]; };      // (the same, for a test)
    // how much of the sun reaches a point: 1 in the open, 0 in the land's shadow; the edge of the shadow is a couple of metres soft
    M.lit = (p = positionWorld) => { const q = p.xz.div(uR), s = texture(M.shade, q.mul(0.5).add(0.5)).level(0).r, e = max(abs(q.x), abs(q.y)); return max(smoothstep(-0.35, 1, p.y.sub(s).div(uC.mul(0.9))), smoothstep(0.9, 1, e)); };
  }
  M.dispose = () => { for (const k of ['lay', 'tone', 'shade']) M[k]?.dispose(); };
  M.bytes = n * n * 2 + (M.tone ? M.tone.image.width ** 2 * 4 : 0) + (M.shade ? M.shade.image.width ** 2 * 2 : 0);
  return M;
}

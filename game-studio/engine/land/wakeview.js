// The waves that things make (wakes.js) as the water's shader asks for them: two moments of the square, between which the picture goes from one to the other.
//   const V = showWakes(R)      V.update(f)  each frame: f, how far from the last moment to this one      V.lift(p, cell) -> metres      V.lean(p) -> vec2, its slope      V.dispose()
// Between the square's points the slope is smoothed over four each way (a cubic B-spline, by four looks at the picture: Sigg and Hadwiger, GPU Gems 2, chapter 20), or one would see the points.
import { THREE, TSL } from '../render/lib.js';
const { float, int, vec2, uniform, texture, mix, smoothstep, max, abs, floor } = TSL;

export function showWakes(R) {
  const n = R.n, H = THREE.DataUtils.toHalfFloat, t = new THREE.DataArrayTexture(new Uint16Array(n * n * 4 * 2), n, n, 2); t.format = THREE.RGBAFormat; t.type = THREE.HalfFloatType; t.minFilter = t.magFilter = THREE.LinearFilter; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.generateMipmaps = false; t.name = 'wakes'; t.needsUpdate = true;
  const u = { mix: uniform(0), middle: uniform(new THREE.Vector2()), on: uniform(0) }, V = { R, t, u }; let seen = -1;
  const mask = (p) => { const d = abs(p.sub(u.middle)).div(R.size); return smoothstep(0.48, 0.4, max(d.x, d.y)).mul(u.on); }, both = (uv) => mix(texture(t, uv).depth(int(0)).level(0), texture(t, uv).depth(int(1)).level(0), u.mix);
  V.lift = (p, cell = null) => both(p.div(R.size)).x.mul(mask(p)).mul(cell ? smoothstep(R.cell * 6, R.cell * 2.5, cell) : 1);
  V.lean = (p) => { const q = p.div(R.cell), c = floor(q.sub(0.5)).add(0.5), f = q.sub(c), g = f.oneMinus(), f3 = f.mul(f).mul(f), g3 = g.mul(g).mul(g), w0 = g3.div(6), w1 = f3.mul(3).sub(f.mul(f).mul(6)).add(4).div(6), w2 = g3.mul(3).sub(g.mul(g).mul(6)).add(4).div(6), w3 = f3.div(6), s0 = w0.add(w1), s1 = w2.add(w3), a = c.sub(1).add(w1.div(s0)).div(n), b = c.add(1).add(w3.div(s1)).div(n);
    return both(a).yz.mul(s0.x.mul(s0.y)).add(both(vec2(b.x, a.y)).yz.mul(s1.x.mul(s0.y))).add(both(vec2(a.x, b.y)).yz.mul(s0.x.mul(s1.y))).add(both(b).yz.mul(s1.x.mul(s1.y))).mul(mask(p)); };
  V.update = (f) => { u.on.value = R.awake ? 1 : 0; if (!R.awake && seen === R.version) return; u.mix.value = R.face ? f : 1 - f; u.middle.value.set(R.middle[0], R.middle[1]); if (seen === R.version) return; const from = R.face * n * n * 4, a = R.out, b = t.image.data; if (R.version === seen + 1) for (let i = from, e = from + n * n * 4; i < e; i++) b[i] = H(a[i]); else for (let i = 0; i < a.length; i++) b[i] = H(a[i]); seen = R.version; t.needsUpdate = true; };
  V.dispose = () => t.dispose(); return V;
}

// A sky from a photograph (doc.sky, look.sky 'photo'): its picture on the dome and as the light of the sky, its sun as a light that throws shadows. What the numbers are and how they were
// got from the .hdr: haven/hdr.js. It is handed to the sky as a fixed light, the way a baked set hands over its own (render/sky.js: setRig).
//
//   const P = createPhotoSky(E);      P.rig(doc.sky, turn) -> what E.rig takes, or null while the picture is still being read      P.coming() -> is it?      P.dispose()
import * as THREE from 'three';
import { LIGHT } from '../haven/hdr.js';

export function createPhotoSky(E) {
  const HALF = Uint16Array.from(LIGHT, (v) => THREE.DataUtils.toHalfFloat(v)), ONE = THREE.DataUtils.toHalfFloat(1), P = {}; let of = null, px = null, rig = null, turned = null, busy = false, at = 0, asked = null;
  const read = async (image) => {
    const b = await (await fetch(image).catch(() => null))?.blob?.() || new Blob([Uint8Array.from(atob(image.split(',')[1]), (c) => c.charCodeAt(0))], { type: 'image/jpeg' }), full = await createImageBitmap(b), w = Math.min(full.width, E.LOW || E.SOFT ? 1024 : 2048), h = Math.round(w / 2), c = document.createElement('canvas'); c.width = w; c.height = h;
    const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(full, 0, 0, w, h); full.close?.(); return { w, h, d: g.getImageData(0, 0, w, h).data };
  };
  // (a turn is taken into the picture itself: everything that looks up the sky by a direction then agrees, whichever way it does so)
  const make = (sky, turn) => {
    const { w, h, d } = px, s = Math.round(turn / 360 * w) % w, half = new Uint16Array(w * h * 4); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = (y * w + x) * 4, j = (y * w + (x - s + w) % w) * 4; half[i] = HALF[d[j]]; half[i + 1] = HALF[d[j + 1]]; half[i + 2] = HALF[d[j + 2]]; half[i + 3] = ONE; }
    const env = new THREE.DataTexture(half, w, h, THREE.RGBAFormat, THREE.HalfFloatType); env.mapping = THREE.EquirectangularReflectionMapping; env.colorSpace = THREE.LinearSRGBColorSpace; env.minFilter = env.magFilter = THREE.LinearFilter; env.wrapS = THREE.RepeatWrapping; env.generateMipmaps = false; env.flipY = true; env.needsUpdate = true;
    const a = turn * Math.PI / 180, c = Math.cos(a), n = Math.sin(a), q = sky.sun, D = q ? [q.dir[0] * c - q.dir[2] * n, Math.max(0.05, q.dir[1]), q.dir[0] * n + q.dir[2] * c] : [0.3, 0.9, 0.3], was = rig;
    rig = { photo: true, env, envIntensity: 1, sunDir: D, sunColor: q ? q.color : [1, 1, 1], sunIntensity: q ? q.strength : 0, exposure: 1, night: sky.night || 0, fogColor: sky.fog, fogSun: q ? q.color.map((v) => v * q.strength * 0.05) : [0, 0, 0] }; turned = turn; if (was) setTimeout(() => was.env.dispose(), 400); E.wake?.();
  };
  P.coming = () => busy; P.dispose = () => { rig?.env.dispose(); rig = null; px = null; of = null; asked = null; };
  P.rig = (sky, turn = 0) => {
    if (!sky) { if (rig || px) P.dispose(); return null; }
    if (asked !== sky.image) { const mine = asked = sky.image; busy = true; read(mine).then((r) => { if (asked !== mine) return; px = r; of = mine; busy = false; make(sky, turn); }).catch((e) => { if (asked !== mine) return; busy = false; console.warn('the picture of the sky could not be read: ' + (e?.message || e)); }); }
    // (while a slider is being drawn the sky follows a few times a second, not every frame)
    if (rig && of === sky.image && turned !== turn && performance.now() - at > 160) { at = performance.now(); make(sky, turn); }
    return rig;
  };
  return P;
}

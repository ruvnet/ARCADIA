// The view of somebody who rides: from higher up and further back, further still the faster the animal goes, and drawn round behind it unless
// a hand is on the view. It is laid over whatever camera the world has, and lets go again when the rider gets down.
//   const V = createSaddleView(cam);   const up = V.step(dt, steed | null, touched, mode)      -> by how much higher the view looks
import { angDiff } from '../play/walker.js';

export function createSaddleView(cam) {
  let back = 0, up = 0, hold = 0;
  return { step(dt, H, touched, mode) {
    const v = H ? Math.abs(H.speed) : 0, k = H ? H.size : 1, want = H ? (1.2 + Math.min(14, v) * 0.27) * k : 0, d = (want - back) * Math.min(1, dt * (want > back ? 1.5 : 1.1)); back += d; if (back < 0.004 && !H) back = 0; if (mode !== 'shoulder' && mode !== 'iso') cam.dist += d; up += ((H ? 0.72 * k : 0) - up) * Math.min(1, dt * 2.6);
    hold = touched ? 1.7 : Math.max(0, hold - dt); if (H && !hold && v > 0.7 && (mode === 'follow' || mode === 'shoulder')) cam.yaw += angDiff(H.yaw + (H.speed < 0 ? 0 : Math.PI) + (H.speed < 0 ? Math.PI : 0), cam.yaw) * Math.min(1, dt * (0.7 + 0.13 * v));
    return up;
  } };
}

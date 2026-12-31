// A basin of water where the graphics card cannot be asked to move it drop by drop (tank.js): its surface is a sheet that rises as it fills, runs in rings from
// where the jet strikes, slops against the walls when something is pushed through it, and runs over the edge once it is full. The jet and what spills are specks.
//   const T = createTrough(E, { x, y, z, yaw, size, fill, pour })      the same calls as createTank: step(dt, touching), draw(), dispose()
import { THREE, TSL } from './lib.js';
import { createRipples } from '../parts/ripples.js';
import { createUnderwater } from './underwater.js';
import { waterSkin } from './pond.js';
const { attribute, vec3, positionLocal, modelWorldMatrix, vec4 } = TSL;

export function createTrough(E, o) {
  const { scene } = E.three, [w, h, d] = o.size, yaw = o.yaw || 0, cy = Math.cos(yaw), sy = Math.sin(yaw), local = (x, z) => { const dx = x - o.x, dz = z - o.z; return [dx * cy - dz * sy, dx * sy + dz * cy]; }, world = (x, z) => [o.x + x * cy + z * sy, o.z - x * sy + z * cy];
  const home = { x: o.x, z: o.z, reach: Math.hypot(w, d) / 2, room: (x, z) => { const [a, b] = local(x, z); return Math.min(w / 2 - Math.abs(a), d / 2 - Math.abs(b)); } }, deep = () => S.fill * h;
  const S = { N: 0, fill: Math.max(0.02, o.fill ?? 0.6), over: 0 }, rings = createRipples(home, { most: 56, speed: 1.35, fade: 0.45 }), W = createUnderwater(E, { level: o.y + S.fill * h, clarity: 0.8, rings }), m = waterSkin(E, W), g = new THREE.PlaneGeometry(w, d, 44, 28).rotateX(-Math.PI / 2), M = new THREE.Mesh(g, m); M.name = 'water of a basin'; M.renderOrder = 5; M.receiveShadow = true; M.position.set(o.x, 0, o.z); M.rotation.y = yaw;
  const at = modelWorldMatrix.mul(vec4(positionLocal, 1)).xz; m.positionNode = attribute('position', 'vec3').add(vec3(0, W.level.add(W.ring(at).x), 0)); scene.add(M);
  const spout = world(-w / 2 + 0.16, 0), lands = world(-w / 2 + 0.34, 0), jet = o.pour > 0 ? E.parts.add('pour', { at: [spout[0], o.y + h + 0.4, spout[1]], q: [0, Math.sin(yaw / 2), 0, Math.cos(yaw / 2)], amount: 0.4 + o.pour }) : null, lip = world(w / 2 + 0.1, 0); let spill = null;
  S.rings = rings; S.surface = (x, z) => W.level.value + rings.at(x, z); S.holds = (x, z) => home.room(x, z) > 0; S.stir = (x, z, s, r) => rings.stir(x, z, s, r); S.home = home;
  S.step = (dt, touching = []) => {
    if (!(dt > 0)) return; if (o.pour > 0) { S.fill = Math.min(1, S.fill + dt * o.pour * 0.0016 / (w * h * d)); if (deep() > 0) rings.stir(lands[0] + (Math.random() - 0.5) * 0.05, lands[1] + (Math.random() - 0.5) * 0.05, 0.12 * o.pour, 0.07); }
    for (const [x, y, z, r, vx, vy, vz] of touching) if (home.room(x, z) > -r && y - r < W.level.value) { const sp = Math.hypot(vx, vz), l = sp || 1; if (sp > 0.05) { rings.stir(x + vx / l * r, z + vz / l * r, -Math.min(1.4, sp * dt * 14), r); rings.stir(x - vx / l * r, z - vz / l * r, Math.min(1.4, sp * dt * 14), r); } if (vy < -0.2) rings.stir(x, z, Math.min(2, -vy * dt * 20), r); }
    W.level.value = o.y + S.fill * h - 0.006; rings.step(dt); if (S.fill >= 0.995 && !spill && o.pour > 0) spill = E.parts.add('overflow', { at: [lip[0], o.y + h - 0.02, lip[1]], q: [0, Math.sin((yaw + Math.PI / 2) / 2), 0, Math.cos((yaw + Math.PI / 2) / 2)], amount: o.pour });
  };
  S.draw = () => { W.update(); }; S.show = (on) => { M.visible = on; }; S.dispose = () => { M.removeFromParent(); g.dispose(); m.dispose(); W.dispose(); jet?.stop(); spill?.stop(); }; return S;
}

// Who treads the grass down (press.js), each frame: people and bots, whoever is fallen, vehicles on their wheels, whatever rolls or lies in it. Anything
// else that has feet hands them in by itself: E.press.step(x, z, radius, depth, dx, dz).
//
//   const T = createTread(E);      T.begin() each frame, then T.walker(w, groundAt) for each who walks ({ x, y, z, vx, vz, yaw, phase, down }) and T.thing(e, groundAt) for each thing (E.entities): what is loose and near the ground is taken
import { layDown } from './press.js';

const REST = 7;      // what lies still is pressed again only every so many frames: often enough that nothing rises through it
export function createTread(E) {
  let beat = 0; const T = { trodden: 0 };
  const yawOf = (q) => Math.atan2(2 * (q.x * q.z + q.w * q.y), 1 - 2 * (q.x * q.x + q.y * q.y)), upright = (q) => 1 - 2 * (q.x * q.x + q.z * q.z);      // (upright: how far its own up points up)
  T.walker = (w, groundAt) => {
    const P = E.press, up = w.y - groundAt(w.x, w.z); if (up > 0.35 || up < -1) return; const deep = up < 0.1 ? 1 : 1 - (up - 0.1) / 0.25, go = Math.hypot(w.vx || 0, w.vz || 0), yaw = w.yaw ?? 0, k = w.size || 1; T.trodden++;
    if (w.down) { layDown(P, w.x, w.z, yaw, 0.6 * k, 1.75 * k, 0, 0, 0); return; }
    // two feet, one ahead of the other as they go, and the legs that brush between them
    const fx = go > 0.2 ? w.vx / go : Math.sin(yaw), fz = go > 0.2 ? w.vz / go : Math.cos(yaw), s = 0.11 * k, a = go > 0.2 ? 0.22 * Math.sin((w.phase ?? E.time * 9)) : 0; P.step(w.x + fz * s + fx * a, w.z - fx * s + fz * a, 0.19 * k, deep, w.vx, w.vz); P.step(w.x - fz * s - fx * a, w.z + fx * s - fz * a, 0.19 * k, deep, w.vx, w.vz); P.step(w.x, w.z, 0.52 * k, deep * 0.72, w.vx, w.vz);      // (the lane a body makes through tall grass is wider than its feet)
  };
  // (loose: held where it is just now, as everything is in the editor, but it will lie there)
  T.thing = (e, groundAt, loose) => {
    const b = e.body, size = e.def?.size; if (!b || !size || e.hidden || (e.fixed && !loose)) return; const s = e.scale || 1, still = loose || b.isSleeping?.() || !e.awake; if (still && (beat + e.id) % REST) return; const g = groundAt(e.pos.x, e.pos.z); if (e.pos.y - g > 1.2 + size[1] * s) return;
    const v = still ? null : b.linvel(), q = e.quat, u = upright(q), P = E.press, w = size[0] * s, h = size[1] * s, d = size[2] * s; if (Math.min(w, h, d) < 0.04) return; T.trodden++;
    if (e.wheels) { for (const k of e.wheels) { const c = Math.cos(yawOf(q)), n = Math.sin(yawOf(q)), x = e.pos.x + (k[0] * c + k[2] * n) * s, z = e.pos.z + (k[2] * c - k[0] * n) * s; P.step(x, z, 0.24 * s, e.pos.y - groundAt(x, z) < 0.5 ? 1 : 0, v?.x || 0, v?.z || 0); } const low = 0.28 * s; layDown(P, e.pos.x, e.pos.z, yawOf(q), w * 0.8, d * 0.9, low - 0.13, v?.x || 0, v?.z || 0); return; }
    if (e.def.collider?.type === 'ball') { const r = e.def.collider.radius * s; if (e.pos.y - g < 0.35) P.step(e.pos.x, e.pos.z, Math.max(0.12, r * 0.8), 1, v?.x || 0, v?.z || 0); return; }
    // standing on its base, or fallen on its side: how much ground it covers goes by how it lies
    if (u > 0.7) layDown(P, e.pos.x, e.pos.z, yawOf(q), w, d, Math.max(0, e.pos.y - g), v?.x || 0, v?.z || 0);
    else if (u < -0.7) layDown(P, e.pos.x, e.pos.z, yawOf(q), w, d, Math.max(0, e.pos.y - h - g), v?.x || 0, v?.z || 0);
    else { const ux = 2 * (q.x * q.y - q.w * q.z), uz = 2 * (q.y * q.z + q.w * q.x), l = Math.hypot(ux, uz) || 1, r = Math.min(w, d); layDown(P, e.pos.x + ux * h / 2, e.pos.z + uz * h / 2, Math.atan2(ux / l, uz / l), r, h * l, Math.max(0, e.pos.y + Math.min(0, u * h) - r / 2 - g), v?.x || 0, v?.z || 0); }
  };
  T.begin = () => { beat++; T.trodden = 0; };
  return T;
}

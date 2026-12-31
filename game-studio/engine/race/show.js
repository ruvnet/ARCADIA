// What a race shows besides its cars: the view from the driver's seat and from the bonnet, the ghost of one's best lap, the line to drive on with where to brake, the brake lights, and the race looked at again when it is over (film.js).
//   const V = createRacing(E, G)      made by the scene when a race begins (scene.js)
//   V.frame(dt)      V.view(dt, cam) -> true if it has the camera      V.look(name): 'behind' | 'near' | 'bonnet' | 'seat'      V.next() -> the next of them      V.guide: 'all' | 'brakes' | 'none', the line on the road      V.film      V.dispose()
import * as THREE from 'three/webgpu';
import { attribute, float, fract, smoothstep, uv, vec3 } from 'three/tsl';
import { KIT } from '../kit.js';
import { createRaceFilm } from './film.js';

export const VIEWS = [['behind', 'Behind'], ['near', 'Close behind'], ['bonnet', 'Bonnet'], ['seat', 'Cockpit']];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), SEG = 46, GAP = 2, WIDE = 0.42;

export function createRacing(E, G, o = {}) {
  const R = G.race, V = { view: null, name: 'behind', guide: 'all', film: null }, me = () => G.player, entOf = (T) => T?.node?.ent, off = [];
  // ---- from the car itself: where the driver's eyes are, or over the bonnet. The head gives a little to what the car does; the horizon leans half as much as the car
  const sway = [0, 0, 0], v0 = new THREE.Vector3(), v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), q0 = new THREE.Quaternion(); let turn = 0;
  const from = () => {
    const T = me(), e = entOf(T); if (!e || V.film?.on) return null; const n = e.node, seat = e.seat, low = V.name === 'bonnet', S = T.size || [1.8, 1.2, 4.3], eye = low ? [0, S[1] * 0.80, S[2] * 0.13] : seat.eye;
    q0.copy(n.quaternion); v0.set(eye[0] + sway[0], eye[1] + sway[1], eye[2] + sway[2]).applyQuaternion(q0).add(n.position); v1.set(Math.sin(turn) * 20, low ? -1.1 : -0.75, Math.cos(turn) * 20).applyQuaternion(q0).add(v0); v2.set(0, 1, 0).applyQuaternion(q0); v2.y += 0.8; v2.normalize();
    return { eye: [v0.x, v0.y, v0.z], target: [v1.x, v1.y, v1.z], up: [v2.x, v2.y, v2.z] };
  };
  const seats = (on) => { const e = entOf(me()); if (!e) return; if (on && e.sits) e.sits(); if (e.seat) e.seat.node.visible = !!on; e.unseen = !!on; };
  V.look = (name) => { if (!VIEWS.some((q) => q[0] === name)) return V.name; const e = entOf(me()); if (name === 'seat' && !e?.sits) name = 'bonnet'; V.name = name; seats(name === 'seat'); E.riding = name === 'seat' || name === 'bonnet' ? from : null; return name; };
  V.next = () => V.look(VIEWS[(VIEWS.findIndex((q) => q[0] === V.name) + 1) % VIEWS.length][0]);
  V.camera = (dt, cam) => {
    if (!E.riding) return false; const T = me(), K = T?.car; if (!K) return false; const k = Math.min(1, dt * 7), u = Math.min(1.1, Math.abs(K.speed) / 60), seat = entOf(T)?.seat;
    sway[0] += (clamp(K.pull[0], -1.6, 1.6) * 0.022 - sway[0]) * k; sway[2] += (clamp(-K.pull[1], -1.6, 1.2) * 0.028 - sway[2]) * k; sway[1] += (Math.sin(E.time * 47) * 0.0016 * u - sway[1]) * Math.min(1, dt * 30); turn += (-K.steer * 0.42 - turn) * Math.min(1, dt * 5);
    if (seat && V.name === 'seat') seat.rim.rotation.set(seat.tilt, 0, K.steer * 4.4, 'XYZ');
    cam.dist = cam.full = 3; const p = T.body.translation(); cam.tx = p.x; cam.ty = p.y + 1; cam.tz = p.z; cam.fov = (V.name === 'seat' ? 0.98 : 0.86) * (1 + 0.10 * u); cam.yaw = K.yaw() + Math.PI; return true;
  };

  // ---- the ghost: one's best lap, in light
  let ghost = null; const at = {};
  const haunt = () => { const g = R.ghostAt(at); if (!g) { ghost?.show(0); return; } if (!ghost) { const e = me().e, K = KIT[e.kind]; if (!K) return; ghost = E.cars.ghost(K.make({ ...Object.fromEntries(Object.entries(K.params).map(([n, f]) => [n, structuredClone(f.d)])), ...e.p, ...(o.paint ? { color: o.paint } : {}) })); E.world3.add(ghost.node); off.push(() => E.world3.remove(ghost.node)); }
    ghost.node.position.set(...g.p); ghost.node.quaternion.set(...g.q); for (const w of ghost.wheels) if (/ f/.test(w.name)) w.rotation.y = -g.steer; const p = me().body.translation(), d = Math.hypot(p.x - g.p[0], p.z - g.p[2]); ghost.show(clamp((d - 2.2) / 5, 0, 1) * (E.riding ? 0.8 : 1)); };

  // ---- the line: a ribbon on the road ahead, green where one may go as fast as one goes, amber where that is just too fast, red where one has to be on the brakes. `brakes` shows the red alone
  let line = null, last = -1, tick = 0;
  const makeLine = () => {
    const n = (SEG + 1) * 2, g = new THREE.BufferGeometry(), P = new THREE.BufferAttribute(new Float32Array(n * 3), 3), C = new THREE.BufferAttribute(new Float32Array(n * 4), 4), T = new Float32Array(n * 2), I = []; P.setUsage(THREE.DynamicDrawUsage); C.setUsage(THREE.DynamicDrawUsage);
    for (let i = 0; i < SEG; i++) { const a = i * 2; I.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } g.setAttribute('position', P); g.setAttribute('tone', C); g.setAttribute('uv', new THREE.BufferAttribute(T, 2)); g.setIndex(I);
    const m = new THREE.MeshBasicNodeMaterial(), tone = attribute('tone', 'vec4'), q = uv(), edge = smoothstep(0, 0.16, q.x).mul(smoothstep(1, 0.84, q.x)), arrow = fract(q.y.sub(q.x.sub(0.5).abs().mul(0.55))), dash = smoothstep(0.05, 0.12, arrow).mul(smoothstep(0.78, 0.70, arrow));
    m.colorNode = vec3(tone.rgb).mul(1.5); m.opacityNode = tone.a.mul(edge).mul(dash.mul(0.8).add(0.12)); m.transparent = true; m.depthWrite = false; m.side = THREE.DoubleSide; m.polygonOffset = true; m.polygonOffsetFactor = -4; m.polygonOffsetUnits = -8; m.name = 'line'; void float;
    const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = 3; E.world3.add(mesh); off.push(() => { E.world3.remove(mesh); g.dispose(); m.dispose(); }); return { mesh, P, C, T, y: null };
  };
  const guide = () => {
    const L = G.raceLine?.(), T = me(), K = T?.car, show = !!L && !!K && V.guide !== 'none' && R.state !== 'over' && !V.film?.on; if (line) line.mesh.visible = show; if (!show) return; line ||= makeLine(); line.mesh.visible = true;
    if (!line.y) { line.y = new Float32Array(L.count); for (let i = 0; i < L.count; i++) line.y[i] = (R.course.high(L.x[i], L.z[i]) ?? 0) + 0.035; line.s = new Float32Array(L.count + 1); for (let i = 0; i < L.count; i++) line.s[i + 1] = line.s[i] + L.ds[i]; }
    const p = T.body.translation(), i0 = last = L.near(p.x, p.z, last); if (tick++ % 2) return; const v = Math.max(8, K.speed), hold = 1.02 * K.grip * (T.hands?.hold ?? K.wheels.reduce((s, w) => s + (w.contact ? (w.on?.grip ?? 1) * (w.gives ?? 1) : 1), 0) / 4) * 0.93, fade = L.ahead(i0, 4); let i = fade, far = 4;
    for (let k = 0; k <= SEG; k++) {
      const c = Math.cos(L.yaw[i]), s = Math.sin(L.yaw[i]), y = line.y[i], may = L.slow(i, 14 + v * v / 11, hold, K.press || 0), over = v / Math.max(1, may), a = k * 2, want = over > 1.10 ? 2 : over > 1.0 ? 1 : 0, tilt = R.course.high(L.x[i] + c * WIDE, L.z[i] - s * WIDE), tilt2 = R.course.high(L.x[i] - c * WIDE, L.z[i] + s * WIDE);
      line.P.setXYZ(a, L.x[i] + c * WIDE, tilt != null ? tilt + 0.035 : y, L.z[i] - s * WIDE); line.P.setXYZ(a + 1, L.x[i] - c * WIDE, tilt2 != null ? tilt2 + 0.035 : y, L.z[i] + s * WIDE);
      const out = Math.min(1, k / 3) * Math.min(1, (SEG - k) / 10), al = out * (want === 2 ? 0.85 : V.guide === 'brakes' ? (want === 1 ? 0.35 : 0) : want === 1 ? 0.7 : 0.46), col = want === 2 ? [0.95, 0.05, 0.03] : want === 1 ? [0.98, 0.52, 0.04] : [0.05, 0.62, 0.42]; for (const j of [a, a + 1]) line.C.setXYZW(j, col[0], col[1], col[2], al);
      const q = line.s[i] / 3; line.T[a * 2] = 0; line.T[a * 2 + 1] = q; line.T[a * 2 + 2] = 1; line.T[a * 2 + 3] = q; i = L.ahead(i, GAP + v * 0.03); far += GAP; void far;
    }
    // (past the line the count of metres begins again: the last piece before it would show the whole round in one)
    for (let k = SEG; k > 0; k--) if (line.T[k * 4 + 1] < line.T[k * 4 - 1] - 9) { const whole = Math.round(line.s[L.count] / 3); for (let j = k; j <= SEG; j++) { line.T[j * 4 + 1] += whole; line.T[j * 4 + 3] += whole; } break; }
    line.P.needsUpdate = line.C.needsUpdate = true; line.mesh.geometry.attributes.uv.needsUpdate = true;
  };

  // the car as whoever plays has had it painted (what is chosen in the garage holds for them, and not for the world)
  const painted = (more) => { const T = G.player, e = entOf(T), K = KIT[T.e.kind]; if (e?.car && !e.gone && K) E.cars.repaint(e, K.make({ ...Object.fromEntries(Object.entries(K.params).map(([n, f]) => [n, structuredClone(f.d)])), ...T.e.p, ...more })); }; if (o.paint) { painted({ color: o.paint }); off.push(() => painted({})); }
  const cars = [G.player, ...R.field], wet = () => Math.min(1, E.weather?.wet || 0);
  V.film = createRaceFilm(E, G, V, cars);
  V.frame = (dt) => {
    for (const T of cars) { const e = entOf(T); if (!e?.car || T.gone) continue; const stop = V.film.on ? e.shown || 0 : clamp((T.car.brakes || 0) * 1.6, 0, 1), rain = wet(); for (const m of [e.mesh, ...(V.name === 'seat' && e.seat ? e.seat.node.children : [])]) { const u = m.userData; u.stop = (u.stop || 0) + (stop - (u.stop || 0)) * Math.min(1, dt * 18); u.rain = rain; } }
    haunt(); guide(); if (!V.film.on) V.film.note(dt);
  };
  V.dispose = () => { V.film.close(); E.riding = null; for (const f of off.splice(0)) f(); };
  return V;
}

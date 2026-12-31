// Petals and leaves that let go. Each is a small cut-out card that turns and glides down on the wind, comes to rest on the ground or on
// water, lies there a while and is gone. A petal's whole way is known the moment it lets go (where from, where to, how long), so it is
// written once and never touched again: the card works out where on its way it is. That is why there can be thousands.
//
//   const P = createPetals(E, mats, parent);                // mats: leafage.js
//   const s = P.fall({ from: () => [x, y, z], sheet, key, through, size, speed }, rate)      // rate: how many a second; s.rate can be set, s.stop()
//   P.update(dt);   P.count;   P.dispose()
//
// arcadia_parts builds the general particles (engine/render/particles.js); what is behind `fall` can then be handed to it.
import { THREE, TSL } from './lib.js';
const { Fn, vec3, attribute, varying, smoothstep, sin, cos, normalize, cross, positionGeometry, normalLocal, positionPrevious } = TSL;

const EACH = 12;      // numbers to a petal: leaves (place, when), lands (place, how long it falls), own (chance, size, how long it lies, on water)
const MOST = { minimal: 0, low: 700, medium: 2600, high: 7000, ultra: 14000 };

export function createPetals(E, mats, parent = E.three.world) {
  const { U } = E.three, flows = new Set(), group = new THREE.Group(), P = { flows, group, count: 0 }; group.name = 'petals'; parent.add(group); let seed = 90210; const R = () => { seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
  const blow = mats.blow;
  // where a petal is at a time, and how it is turned. -> { at, x (across it), y (along it), show }
  const way = (t) => {
    const from = attribute('leaves', 'vec4'), to = attribute('lands', 'vec4'), own = attribute('own', 'vec4'), age = t.sub(from.w), s = age.div(to.w).clamp(0, 1), c = own.x, k = c.mul(97.3), W = vec3(blow.x, 0, blow.y), X = vec3(blow.y.negate(), 0, blow.x);
    const free = smoothstep(0, 0.10, s).mul(smoothstep(0.90, 1, s).oneMinus()), beat = c.mul(1.4).add(1.9), swing = age.mul(beat).add(k), fall = to.xyz.sub(from.xyz), late = s.mul(s).mul(0.35).add(s.mul(0.65));
    // it slips to one side and the other, rises a little at the end of each slip, and is taken further by every gust
    let p = from.xyz.add(vec3(fall.x.mul(late), fall.y.mul(s), fall.z.mul(late))).add(W.mul(sin(swing)).add(X.mul(cos(swing.mul(0.73).add(k)))).mul(free.mul(c.mul(0.22).add(0.16)))).add(vec3(0, 1, 0).mul(sin(swing.mul(2)).mul(free).mul(0.07)));
    p = p.add(W.mul(sin(from.x.mul(0.21).add(from.z.mul(0.17)).sub(t.mul(1.1))).mul(free).mul(0.35)).mul(U.wind));
    // on water it goes with the wind, slowly, and rides the ripples
    const lain = age.sub(to.w).max(0), on = own.w; p = p.add(W.mul(lain.mul(0.055).mul(on)).mul(U.wind)).add(vec3(0, 1, 0).mul(sin(t.mul(1.3).add(p.x.mul(2)).add(p.z.mul(1.7))).mul(0.008).mul(on)));
    const settle = smoothstep(0.93, 1, s), yaw = k.add(age.min(to.w).mul(c.sub(0.5).mul(3))), tip = age.min(to.w).mul(c.mul(3.1).add(1.7)).add(k.mul(3)), flat = settle.oneMinus(), pitch = sin(tip).mul(1.15).mul(flat), roll = cos(tip.mul(0.77).add(1)).mul(1.0).mul(flat).add(settle.mul(sin(k)).mul(0.10));
    const f = vec3(sin(yaw), 0, cos(yaw)), r = vec3(cos(yaw), 0, sin(yaw).negate()), up = vec3(0, 1, 0), y = f.mul(cos(pitch)).add(up.mul(sin(pitch))), n0 = up.mul(cos(pitch)).sub(f.mul(sin(pitch))), x = r.mul(cos(roll)).add(n0.mul(sin(roll)));
    const show = smoothstep(0, 0.02, s).mul(age.greaterThanEqual(0).select(1, 0)).mul(smoothstep(own.z.mul(0.82), own.z, lain).oneMinus()); return { at: p, x: normalize(x), y: normalize(y), show, size: own.y };
  };
  const place = (o) => Fn((builder) => { const put = (t) => { const w = way(t), q = positionGeometry, curl = q.x.mul(q.x).add(q.y.sub(0.5).mul(q.y.sub(0.5))).mul(0.5), n = normalize(cross(w.y, w.x)); return { p: w.at.add(w.x.mul(q.x).add(w.y.mul(q.y.sub(0.5))).add(n.mul(curl)).mul(w.size.mul(w.show))), n }; }; const now = put(U.time); normalLocal.assign(now.n); if (builder.needsPreviousData()) positionPrevious.assign(put(mats.was).p); return now.p; })();

  // a flow: one draw for whatever comes from one kind of tree
  P.fall = (src, rate = 20) => {
    const room = Math.max(8, Math.round((src.most ?? 1) * (MOST[E.tier] ?? 700))), data = new Float32Array(room * EACH), buf = new THREE.InstancedInterleavedBuffer(data, EACH, 1); buf.setUsage(THREE.DynamicDrawUsage); for (let i = 0; i < room; i++) data[i * EACH + 3] = -1e6, data[i * EACH + 7] = 1;
    const c = src.cell || [0.5, 0.5, 1, 1], g = new THREE.InstancedBufferGeometry(), at = [-0.5, 0, 0, 0.5, 0, 0, 0.5, 1, 0, -0.5, 1, 0, 0, 0.5, 0]; g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(at), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1]), 3)); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array([c[0], c[3], c[2], c[3], c[2], c[1], c[0], c[1], (c[0] + c[2]) / 2, (c[1] + c[3]) / 2]), 2)); g.setIndex([4, 0, 1, 4, 1, 2, 4, 2, 3, 4, 3, 0]);
    ['leaves', 'lands', 'own'].forEach((k, i) => g.setAttribute(k, new THREE.InterleavedBufferAttribute(buf, 4, i * 4))); g.instanceCount = room;
    const m = new THREE.Mesh(g, mats.loose(src.key, { sheet: src.sheet, through: src.through, place: place(src), shade: varying(attribute('own', 'vec4').x) })); m.frustumCulled = false; m.matrixAutoUpdate = false; m.castShadow = false; m.receiveShadow = true; group.add(m);
    let next = 0, owed = 0; const F = { rate, mesh: m, room };
    // one lets go at a time: how long it will fall by how high it is, how far it drifts by the wind, what it comes down on
    const drop = (when) => {
      const p = src.from(R); if (!p) return; const w = E.wind || { x: 1, z: 0, power: 0.3 }, y0 = E.groundAt ? E.groundAt(p[0], E.heightAt(p[0], p[2]), p[2]) : 0, speed = (src.speed ?? 0.95) * (0.75 + 0.5 * R()), T = Math.max(0.6, (p[1] - y0) / speed), far = T * (0.35 + 1.5 * (w.power ?? 0.35)) * (0.35 + 0.9 * R()) * (E.look.sway ?? 1), x = p[0] + w.x * far + (R() - 0.5) * T * 0.35, z = p[2] + w.z * far + (R() - 0.5) * T * 0.35, land = E.heightAt(x, z), water = (E.waterY ?? -1000) > land, y = (water ? E.waterY : E.groundAt ? E.groundAt(x, land, z) : land) + 0.012 + 0.006 * R();
      const lie = Math.max(2, Math.min(90, room / Math.max(0.5, F.rate) - T) * (0.7 + 0.3 * R())), i = next * EACH; data.set([p[0], p[1], p[2], when, x, y, z, T, R(), (src.size ?? 0.03) * (0.75 + 0.5 * R()), lie, water ? 1 : 0], i); next = (next + 1) % room; return T + lie;
    };
    // (it has been going on for a while when you first look: as many are on their way and lying about as there would be)
    F.fill = () => { const now = E.time, n = Math.min(room, Math.round(F.rate * 60)); for (let i = 0; i < n; i++) drop(now - (n - i) / Math.max(0.5, F.rate)); buf.needsUpdate = true; };
    F.update = (dt) => { owed += dt * F.rate; if (owed < 1) return; let n = Math.min(400, Math.floor(owed)); owed -= n; if (owed > 50) owed = 0; for (; n > 0; n--) drop(E.time - R() * dt); buf.needsUpdate = true; };
    F.stop = () => { flows.delete(F); group.remove(m); g.dispose(); }; F.fill(); flows.add(F); return F;
  };
  P.update = (dt) => { P.count = 0; for (const F of flows) { if (dt > 0) F.update(dt); P.count += F.room; } };
  P.dispose = () => { for (const F of [...flows]) F.stop(); group.removeFromParent(); };
  return P;
}

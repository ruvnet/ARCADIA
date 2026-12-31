// Dolphins, a whale and gulls as they are seen (life.js says where they are): each kind one herd (render/herd.js), bent by its own bones (creatures/sea.js), and the water they throw:
// where a dolphin leaves the sea and where it comes back, a whale's breath standing in the air, and all the water a whale brings up with it and throws about as it falls.
//
//   const V = createLifeView(E, L)      L: surf/life.js      V.frame(dt)      once a picture      V.dispose()
import { createHerd } from '../render/herd.js';
import { SEA } from '../creatures/sea.js';
import { CELL } from './spray.js';
import { rng } from '../math.js';

const TAU = Math.PI * 2, lerp = (a, b, t) => a + (b - a) * t, round = (a, b, t) => { let d = (b - a) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return a + d * t; };

export function createLifeView(E, L) {
  const R0 = rng(41), some = (a, b) => a + (b - a) * R0(), V = { herds: {} }, s = {}, low = E.LOW || E.SOFT;
  const herd = (name, body, list, variant) => { if (!list.length) return null; const H = createHerd(E, { name, mesh: body.mesh(variant), bones: body.bones, most: list.length, wings: 'solid', rough: name === 'gulls' ? 0.7 : 0.32 }); return { H, body, list }; };
  V.herds.dolphins = herd('dolphins', SEA.dolphin, L.dolphins); V.herds.whales = herd('whales', SEA.whale, L.whales); V.herds.gulls = herd('gulls', SEA.gull, L.birds.filter((q) => q.kind !== 'tern')); V.herds.terns = herd('terns', SEA.gull, L.birds.filter((q) => q.kind === 'tern'), 'tern');
  // the water they throw: with the spray of the waves (spray.js), a card to a splash of drops
  function water(e) {
    const F = E.sea?.wall?.spray, t = E.sea.now(); if (!F) return; const [x, y, z] = e.at, up = (n, wide, high, size, life, cells) => { for (let i = 0; i < n; i++) { const a = some(0, TAU), r = some(0, wide); F.throw([x + Math.cos(a) * r * 0.4, y + some(0, 0.3), z + Math.sin(a) * r * 0.4], [Math.cos(a) * r * some(0.6, 1.6), some(0.5, 1) * high, Math.sin(a) * r * some(0.6, 1.6)], size * some(0.7, 1.4), cells[i % cells.length], life * some(0.7, 1.2), t); } };
    if (e.name === 'leap') up(low ? 5 : 9, 1.1, 3.2, 0.16, 0.7, [CELL.drops, CELL.fine]); else if (e.name === 'splash') up(low ? 8 : 14, 1.8, 3.6, 0.22, 0.9, [CELL.drops, CELL.fine, CELL.torn]);
    else if (e.name === 'blow') up(low ? 8 : 14, 0.5, 6.5, 0.5, 1.6, [CELL.mist, CELL.fine]); else if (e.name === 'breach') up(low ? 14 : 26, 3.2, 7, 0.6, 1.5, [CELL.torn, CELL.drops, CELL.mist]); else if (e.name === 'crash') up(low ? 22 : 44, 7, 9.5, 0.9, 2.1, [CELL.torn, CELL.drops, CELL.mist, CELL.fine]);
  }
  V.frame = () => {
    const a = E.alpha ?? 1; while (L.events.length) water(L.events.shift());
    for (const k in V.herds) { const D = V.herds[k]; if (!D) continue; const { H, body, list } = D, per = body.bones * 12; H.next(); let n = 0;
      for (const q of list) { if (q.shown === false) continue; const w = q.was; s.x = lerp(w.x ?? q.x, q.x, a); s.y = lerp(w.y ?? q.y, q.y, a); s.z = lerp(w.z ?? q.z, q.z, a); s.yaw = round(w.yaw ?? q.yaw, q.yaw, a); s.pitch = lerp(w.pitch ?? q.pitch, q.pitch, a); s.roll = round(w.roll ?? q.roll, q.roll, a); s.size = q.size; s.beat = q.beat; s.amp = q.amp; s.bow = q.bow; s.fins = q.fins; s.fluke = q.fluke; s.flap = q.flap; s.fold = q.fold; body.pose(H.M, n * per, s); n++; }
      H.show(n); }
  };
  V.dispose = () => { for (const k in V.herds) V.herds[k]?.H.dispose(); V.herds = {}; };
  return V;
}

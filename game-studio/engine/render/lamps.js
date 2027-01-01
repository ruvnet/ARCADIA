// Lamps: whatever in a world gives light (the behaviour "Gives light"), as light. Every light costs something on every surface it might
// fall on, so there are a few and no more, and they go to whoever is nearest to what is being looked at. A light that changes hands
// fades out in one place before it comes up in the next; none is ever switched off outright (to three that is another picture to
// compile), only dark.
//
//   const L = createLamps(E, scene);
//   L.set([{ at() -> [x, y, z] | null, color: [r, g, b], strength, range, flicker, dusk, on() -> bool, show(k) }, ...])      // when the world is built
//     (show: told every frame how bright it is, 0 to 1, lit up or not among the few: a lamp too far off to light anything still glows)
//   L.update(focus [x, y, z], dt, night 0..1);      // every frame
//   L.lit -> how many are lit just now
import { THREE } from './lib.js';
import { toLinear } from './geometry.js';
import { createPools } from './pools.js';

export const MOST = { minimal: 1, low: 2, medium: 4, high: 6, ultra: 8 };

export function createLamps(E, scene) {
  const group = new THREE.Group(); group.name = 'lamps'; scene.add(group);
  let list = [], slots = []; const pools = createPools(E, scene);      // (those beyond the few: render/pools.js)
  const L = { lit: 0, get wanted() { return list.length; },
    set(next) {
      list = next.slice(); const full = list.filter((a) => !a.cheap).length; if (list.length <= Math.min(full, MOST[E.tier] ?? 4)) pools.gone(); const n = Math.min(full, MOST[E.tier] ?? 4);      // (cheap: a window or a painted lantern, found by glows.js; it is never one of the few)
      while (slots.length > n) { const s = slots.pop(); group.remove(s.light); s.light.dispose(); }
      while (slots.length < n) { const light = new THREE.PointLight(0xffffff, 0, 6, 2); light.castShadow = false; group.add(light); slots.push({ light, of: null, w: 0 }); }
      for (const s of slots) if (!list.includes(s.of)) { s.of = null; s.w = 0; s.light.intensity = 0; }
    },
    update(focus, dt, night) {
      if (!list.length) return; const gain = (E.look?.lampGain ?? 1) * (1 + 2.4 * (E.look?.nights || 0) * night); if (E.tech && !E.tech.on('lamps')) { pools.set([]); for (const s of slots) s.light.intensity = 0; for (const a of list) a.show?.(0); L.lit = 0; return; }
      for (const a of list) { a.pos = a.at(); a.level = a.pos && a.on() ? (a.dusk ? Math.min(1, night * 1.6) : 1) : 0; a.far = a.pos ? Math.hypot(a.pos[0] - focus[0], a.pos[1] - focus[1], a.pos[2] - focus[2]) - a.range * 0.5 : 1e9; if (a.level <= 0) a.far += 1e6; a.glow = a.glow == null || dt <= 0 ? a.level : a.glow + (a.level - a.glow) * Math.min(1, dt * 5); a.more = a.pulse ? a.pulse() : 1; a.show?.(Math.min(2, a.glow * a.more)); }
      // those the world has learnt by heart (learned.js) are lit already, shadows and all, and want no light of their own
      const known = E.learned?.lamps && (E.look?.learned ?? 1) > 0.5 ? E.learned.lamps : null; if (known) { let n = 0, sum = 0; for (const a of list) if (a.still && (a.dusk ? 'dusk' : 'always') === known) { n++; sum += a.pos ? a.glow * (1 - a.flicker * 0.3) : 0; } E.learned.glow = n ? sum / n * gain * (1 + 0.03 * Math.sin(E.time * 9.1)) : 0; } const mine = known ? list.filter((a) => !(a.still && (a.dusk ? 'dusk' : 'always') === known)) : list;
      const row = [...mine].sort((a, b) => a.far - b.far), near = row.filter((a) => !a.cheap).slice(0, slots.length).filter((a) => a.level > 0 || a.glow > 0.01), step = dt > 0 ? Math.min(1, dt * 3) : 1; let lit = 0;
      for (const s of slots) if (s.of && !near.includes(s.of) && s.w <= 0.001) s.of = null;
      for (const a of near) if (!slots.some((s) => s.of === a)) { const s = slots.find((q) => !q.of); if (s) { s.of = a; s.w = dt > 0 ? 0 : 1; } }
      for (const s of slots) {
        const a = s.of; if (!a) { s.light.intensity = 0; continue; } const want = near.includes(a) ? 1 : 0; s.w += Math.sign(want - s.w) * Math.min(Math.abs(want - s.w), step); if (!a.pos) { s.light.intensity = 0; continue; }
        const t = E.time, i = list.indexOf(a), beat = 1 - a.flicker * (0.32 + 0.16 * Math.sin(t * 11.3 + i * 2.1) + 0.12 * Math.sin(t * 23.7 + i * 5.3) + 0.08 * Math.sin(t * 5.1 + i));
        s.light.position.set(a.pos[0], a.pos[1], a.pos[2]); s.light.distance = a.range; s.light.color.setRGB(toLinear(a.color[0]), toLinear(a.color[1]), toLinear(a.color[2])); s.light.intensity = a.strength * a.glow * s.w * beat * (a.more || 1) * gain; if (s.w > 0.01) lit++;
      }
      L.lit = lit;
      // whoever has not got one of the few, or not the whole of it yet, is one of the many
      if (mine.length > slots.length || known) pools.set(row.filter((a) => a.pos && a.glow > 0.01 && a.far < 90).map((a) => { const s = slots.find((q) => q.of === a), k = a.strength * a.glow * (a.more || 1) * gain * (1 - (s ? s.w : 0)); return k > 0.01 ? { pos: a.pos, range: a.range, color: (a.linear || a.color.map(toLinear)).map((c) => c * k) } : null; }).filter(Boolean)); L.pools = pools.lit;
    },
    dispose() { L.set([]); scene.remove(group); },
  };
  return L;
}

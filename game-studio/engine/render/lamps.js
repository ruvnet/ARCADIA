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

export const MOST = { minimal: 1, low: 2, medium: 4, high: 6, ultra: 8 };

export function createLamps(E, scene) {
  const group = new THREE.Group(); group.name = 'lamps'; scene.add(group);
  let list = [], slots = [];
  const L = { lit: 0, get wanted() { return list.length; },
    set(next) {
      list = next.slice(); const n = Math.min(list.length, MOST[E.tier] ?? 4);
      while (slots.length > n) { const s = slots.pop(); group.remove(s.light); s.light.dispose(); }
      while (slots.length < n) { const light = new THREE.PointLight(0xffffff, 0, 6, 2); light.castShadow = false; group.add(light); slots.push({ light, of: null, w: 0 }); }
      for (const s of slots) if (!list.includes(s.of)) { s.of = null; s.w = 0; s.light.intensity = 0; }
    },
    update(focus, dt, night) {
      if (!list.length) return; if (E.tech && !E.tech.on('lamps')) { for (const s of slots) s.light.intensity = 0; for (const a of list) a.show?.(0); L.lit = 0; return; }
      for (const a of list) { a.pos = a.at(); a.level = a.pos && a.on() ? (a.dusk ? Math.min(1, night * 1.6) : 1) : 0; a.far = a.pos ? Math.hypot(a.pos[0] - focus[0], a.pos[1] - focus[1], a.pos[2] - focus[2]) - a.range * 0.5 : 1e9; if (a.level <= 0) a.far += 1e6; a.glow = a.glow == null || dt <= 0 ? a.level : a.glow + (a.level - a.glow) * Math.min(1, dt * 5); a.more = a.pulse ? a.pulse() : 1; a.show?.(Math.min(2, a.glow * a.more)); }
      const near = [...list].sort((a, b) => a.far - b.far).slice(0, slots.length).filter((a) => a.level > 0 || a.glow > 0.01), step = dt > 0 ? Math.min(1, dt * 3) : 1; let lit = 0;
      for (const s of slots) if (s.of && !near.includes(s.of) && s.w <= 0.001) s.of = null;
      for (const a of near) if (!slots.some((s) => s.of === a)) { const s = slots.find((q) => !q.of); if (s) { s.of = a; s.w = dt > 0 ? 0 : 1; } }
      for (const s of slots) {
        const a = s.of; if (!a) { s.light.intensity = 0; continue; } const want = near.includes(a) ? 1 : 0; s.w += Math.sign(want - s.w) * Math.min(Math.abs(want - s.w), step); if (!a.pos) { s.light.intensity = 0; continue; }
        const t = E.time, i = list.indexOf(a), beat = 1 - a.flicker * (0.32 + 0.16 * Math.sin(t * 11.3 + i * 2.1) + 0.12 * Math.sin(t * 23.7 + i * 5.3) + 0.08 * Math.sin(t * 5.1 + i));
        s.light.position.set(a.pos[0], a.pos[1], a.pos[2]); s.light.distance = a.range; s.light.color.setRGB(toLinear(a.color[0]), toLinear(a.color[1]), toLinear(a.color[2])); s.light.intensity = a.strength * a.glow * s.w * beat * (a.more || 1); if (s.w > 0.01) lit++;
      }
      L.lit = lit;
    },
    dispose() { L.set([]); scene.remove(group); },
  };
  return L;
}

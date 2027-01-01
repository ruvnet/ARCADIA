// White water on rock (ADR-027). Where a swell runs against something that stands in the sea, it is thrown up: a sheet of white at the
// side the waves come from, drops, and spray that the wind takes on over the rock. The sea already lays foam round whatever stands in it
// (land/surface.js: round); this is what happens when a crest arrives.
//
//   const K = createStrikes(E)
//   K.step(dt)        each frame: looks at the water in front of every rock near the camera, and throws spray where a crest has just come
//   K.where()         where each rock is met by the waves, and by what that was found: what is drawn of it, its body, or its box
//   K.forget()        another world
//   K.stats           { rocks: how many stand in the sea, near: how many of them were looked at, thrown: bursts so far }
//
// A rock, here, is a thing that never moves (a fixed body, and not one that is only held still while its world is edited), is at least STRIKE.wide across, stands in water deep enough to carry a
// swell, and looks out of it. It is found by its box; the place where the waves meet it is where a ray along the water, coming with the
// waves, first meets its body: at the middle of the box's weather side or, failing that, a third of the way to either end. A thing the
// rays go through (a gate between two posts) or that stands behind another is no rock. A body is often a plain box round a thing that
// is not one, so the same ray is then sent at what is drawn, and where it meets that is the place. Where there is no physics to ask, it
// is the middle of the box's side. Nothing is thrown in a calm (a sea lower than STRIKE.least), and no rock is struck more often than
// every STRIKE.rest seconds.
//
// The arithmetic of where and when knows nothing of three.js and is tested in Node (tests/strikes.test.mjs).
export const STRIKE = { least: 0.15, wide: 1.2, near: 90, rest: 1.25, most: 5, rise: 0.22 };      // (least: how high the sea goes, metres; most: bursts a second, everywhere; rise: how fast the water must be coming up, metres a second for each metre of crest)

// where the waves meet a box: box [x0, z0, x1, z1], d [x, z] the way the waves go (of length one). -> [x, z], a little inside its weather side
export function weatherSide(box, d, inside = 0.2) {
  const cx = (box[0] + box[2]) / 2, cz = (box[1] + box[3]) / 2, hx = (box[2] - box[0]) / 2, hz = (box[3] - box[1]) / 2, r = (Math.abs(d[0]) * hx + Math.abs(d[1]) * hz) * (1 - inside);
  return [cx - d[0] * r, cz - d[1] * r];
}
// has a wave just arrived? was, now: how high the water stood there a moment ago and stands now, above its rest; crest: how high this sea
// goes (land/waves.js: from its lowest to about its highest; most waves reach half of that). It has when the water comes up through a
// mark an eighth of that above rest. -> 0, or how hard it strikes (about 0.7 for an ordinary wave of this sea, more for one that comes up fast)
export function struck(was, now, dt, crest) {
  if (!(crest >= STRIKE.least) || !(dt > 0)) return 0; const mark = crest * 0.125, rise = (now - was) / dt; if (!(was < mark && now >= mark) || rise < STRIKE.rise * crest) return 0;
  return Math.min(1.6, Math.max(0.45, rise / (1.3 * crest)));
}

// where a ray that comes with the waves first meets a thing's own body. ray(o, d, max) -> { owner, point } or null (the physics' own); owner: the thing.
// -> [x, z], or null when every ray goes past it or meets something else first
export function firstMet(box, d, y, ray, owner) {
  const cx = (box[0] + box[2]) / 2, cz = (box[1] + box[3]) / 2, hx = (box[2] - box[0]) / 2, hz = (box[3] - box[1]) / 2, r = Math.abs(d[0]) * hx + Math.abs(d[1]) * hz, across = Math.abs(d[1]) * hx + Math.abs(d[0]) * hz;
  for (const k of [0, 0.33, -0.33]) { const ox = cx - d[0] * (r + 0.6) + d[1] * across * k, oz = cz - d[1] * (r + 0.6) - d[0] * across * k, hit = ray([ox, y, oz], [d[0], 0, d[1]], 2 * r + 1.2); if (hit && hit.owner === owner) return [hit.point[0] - d[0] * 0.1, hit.point[2] - d[1] * 0.1]; }
  return null;
}

export function createStrikes(E) {
  const K = { stats: { rocks: 0, near: 0, thrown: 0 } }, rocks = new Map(); let scanned = -1e9, at = 0, purse = 0, three = null;
  const measure = (e, level, crest) => {      // (its box as it stands in the world; three.js is asked only here)
    three ||= E.three.THREE; const b = new three.Box3().setFromObject(e.node); if (b.isEmpty()) return null; const wide = Math.min(b.max.x - b.min.x, b.max.z - b.min.z);
    if (wide < STRIKE.wide || b.min.y > level - 0.05 || b.max.y < level + Math.max(0.2, crest * 0.35)) return null; return { box: [b.min.x, b.min.z, b.max.x, b.max.z], wide, top: b.max.y };
  };
  // where the waves first meet a thing: its body by the physics' ray, then what is drawn of it by three's, along the same line. [x, z] or null
  let caster = null;
  const meet = (e, m, d, y) => {
    if (!E.P?.ray) return weatherSide(m.box, d); const p = firstMet(m.box, d, y, (o, way, max) => E.P.ray(o, way, max, null, true, false), e); if (!p || !three.Raycaster) return p;
    caster ||= new three.Raycaster(); caster.ray.origin.set(p[0] - d[0] * 3, y, p[1] - d[1] * 3); caster.ray.direction.set(d[0], 0, d[1]); caster.near = 0; caster.far = Math.hypot(m.box[2] - m.box[0], m.box[3] - m.box[1]) + 4;
    let hit = null; try { hit = caster.intersectObject(e.node, true)[0] || null; } catch { hit = null; } if (!hit) return p; const q = [hit.point.x - d[0] * 0.1, hit.point.z - d[1] * 0.1]; q.seen = true; return q;
  };
  // who stands in the sea: asked again every two seconds, and of each thing only when it has changed
  function scan(S) {
    const level = S.level, crest = (S.waves.plain || S.waves).crest, dir = S.waves.direction, d = [Math.sin(dir), Math.cos(dir)], seen = new Set();
    for (const e of E.entities) { if (!e.fixed || e.loose || !e.solid || e.hidden || !e.node || Math.abs(e.pos.y - level) > 40) continue; seen.add(e.id); const stamp = `${e.rev}|${e.pos.x}|${e.pos.y}|${e.pos.z}|${e.scale}|${crest.toFixed(2)}|${dir.toFixed(3)}`; const r = rocks.get(e.id); if (r && r.stamp === stamp) continue;
      const m = measure(e, level, crest), p = m && meet(e, m, d, level + 0.05), deep = !!p && level - S.T.heightAt(p[0], p[1]) > Math.max(0.35, crest * 0.6); rocks.set(e.id, { stamp, rock: deep ? { ...m, p, by: p.seen ? 'what is drawn' : E.P?.ray ? 'its body' : 'its box' } : null, was: null, last: -1e9 }); }      // (deep: a swell still runs there; on a beach it has spent itself)
    for (const id of rocks.keys()) if (!seen.has(id)) rocks.delete(id); let n = 0; for (const r of rocks.values()) if (r.rock) n++; K.stats.rocks = n;
  }
  K.step = (dt) => {
    const S = E.sea, P = E.parts; K.stats.near = 0; if (!S || !P || E.SOFT || !(dt > 0) || (E.tech && !E.tech.on('strike')) || S.off.includes('waves')) return; const W = S.waves, crest = (W.plain || W).crest; if (!(crest >= STRIKE.least)) return;      // (plain: the sea without the waves that break, where it has those: surf/breaks.js)
    at += dt; if (at - scanned > 2) { scanned = at; scan(S); } if (!K.stats.rocks) return; purse = Math.min(STRIKE.most, purse + dt * STRIKE.most);
    const dir = W.direction, d = [Math.sin(dir), Math.cos(dir)], eye = E.three.camera.position, t = S.now(), level = S.level;
    for (const r of rocks.values()) {
      const R = r.rock; if (!R) continue; const p = R.p; if (Math.hypot(p[0] - eye.x, p[1] - eye.z) > STRIKE.near) { r.was = null; continue; } K.stats.near++;
      const h = W.heightAt(p[0], p[1], t) - level, how = r.was == null ? 0 : struck(r.was, h, dt, crest); r.was = h; if (!how || at - r.last < STRIKE.rest || purse < 1) continue; r.last = at; purse -= 1;
      const big = how * Math.min(1.8, Math.max(0.6, crest / 0.6)) * Math.min(1.8, Math.max(0.6, R.wide / 3)), a = Math.atan2(d[0], d[1]);
      if (P.burst('strike', [p[0], level + h + 0.05, p[1]], { k: big, q: [0, Math.sin(a / 2), 0, Math.cos(a / 2)], vel: [d[0] * 0.9 * how, 0, d[1] * 0.9 * how] })) K.stats.thrown++;
    }
  };
  K.where = () => [...rocks.values()].filter((r) => r.rock).map((r) => ({ at: r.rock.p, box: r.rock.box, wide: r.rock.wide, by: r.rock.by }));      // (for whoever wants to look: where each rock is met, and by what that was found)
  K.forget = () => { rocks.clear(); scanned = -1e9; K.stats.rocks = K.stats.near = 0; };
  return K;
}

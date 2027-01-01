// Clouds with depth. A layer of the sky between two heights is looked through a step at a time; where there is cloud, the light that
// reaches that point is worked out (the sun's, through as much cloud as lies between; the sky's from above; the land's from below) and
// what it adds is laid behind what has been met already. So they are dark beneath, white where the sun is on them, edged with light
// against it, and one can fly into them. Where they are and how they are cut out of noise is render/weather.js; what their light is
// comes from the world's own air (render/air.js) or, under the clock's sky, from the hour (render/sky.js).
//
//   const C = createClouds(renderer, { numbers, wake });      numbers: nothing is to be drawn (a processor makes the picture), and only what is covered is wanted; wake: called when there is something new to show
//   C.set(settings, dt)               every frame: the world's settings (cloud.*), or null for none (everything is let go). In a world whose weather changes while it is played
//                                     (../turning.js) they also hold over: the seconds in which clouds gather and part (else they are there at once), fog: what comes with them, and
//                                     empty: none just now, but some will come. C.come: how far they have (0..1); C.haze: how much of that fog is there; C.settings: what is up there now
//   C.update({ time, key, ... })      every frame: how late it is, where the light on the land comes from, and the hour's light
//   C.over(picture, beauty, camera, tier, keep) -> node      the picture with the clouds in it (render/pipeline.js puts it there)
//   C.shade()  -> node                how much sunlight reaches a point of the land (a share, 0..1), for the sun's own light; C.shadeAt(p) at any point
//   C.at(x, z) -> 0..1                how much of the sun is covered there now, in plain JavaScript
//   C.ready()                         the noise is made a slice at a time while the page goes on: true once there is something to draw
//
// The cost is kept down three ways. Only one ray is cast for every sixteen points of the screen each frame (nine on ultra), and what the others saw is
// carried over (render/kept.js). A ray crosses clear air in long strides, turns to short ones where it meets cloud, and stops where
// nothing more would be seen. And the block of noise is small and repeats.
import { THREE, TSL } from './lib.js';
import { createKept } from './kept.js';
import { KINDS, SHAPE, sunward, MAP, MAP_N, LUMP, WISP, HIGH, MARGIN, lumps, wisps, weatherMap, createWeather } from './weather.js';
const { Fn, Loop, If, Break, float, int, vec2, vec3, vec4, uniform, texture, texture3D, exp, log, sqrt, pow, max, min, mix, clamp, dot, smoothstep, select, step, positionWorld } = TSL;

const PI = Math.PI, CURVE = 2.2e6, SHEET = 7200;         // CURVE: the layer bends down with distance as if the planet were this many metres round its middle, so that clouds come down to the horizon; SHEET: how high the thin sheet lies
const N_LUMP = 64, N_WISP = 32, AHEAD = 15;      // (AHEAD: seconds into a game that may bring clouds before their noise is made, a little in each picture)
// by tier: how many strides a ray may take, how many looks it takes towards the sun, whether wisps are cut, the size of what is kept (a share of the picture's side)
export const EFFORT = { ultra: { steps: 72, sun: 6, wisps: true, size: 0.6667 }, high: { steps: 56, sun: 6, wisps: true, size: 0.5 }, medium: { steps: 40, sun: 6, wisps: true, size: 0.5 }, low: { steps: 26, sun: 4, wisps: false, size: 0.5 } };

export function createClouds(renderer, o = {}) {
  const V3 = (x = 0, y = 0, z = 0) => uniform(new THREE.Vector3(x, y, z)), V2 = (x = 0, y = 0) => uniform(new THREE.Vector2(x, y));
  const u = { cover: uniform(0.4), spare: uniform(0), full: uniform(0.4), base: uniform(900), deep: uniform(700), thick: uniform(0.03), bite: uniform(0.95), wisp: uniform(0.3), low: uniform(0.35), dome: uniform(0.62), edge: uniform(1.5), ragged: uniform(0), foot: uniform(70), rolls: uniform(0), high: uniform(0.2), shadow: uniform(0.8), some: uniform(1),
    drift: V2(), time: uniform(0), sun: V3(0, 1, 0), key: V3(0, 1, 0), sunLow: V3(1, 1, 1), sunTop: V3(1, 1, 1), sunSheet: V3(1, 1, 1), above: V3(0.2, 0.3, 0.5), below: V3(0.1, 0.1, 0.1), beside: V3(0.3, 0.3, 0.3), sheetOn: uniform(1) }, kept = createKept({ name: 'clouds', ready: () => S.ready(), drift: () => u.drift.value, idle: () => S.on && !S.up }), eye = kept.u.eye;
  const LOOKS = { 6: Array.from({ length: 6 }, () => uniform(1)), 4: Array.from({ length: 4 }, () => uniform(1)) };      // (how far each look towards the sun goes: weather.js, sunward)
  const W = createWeather(), S = { u, kept, weather: W, on: false, settings: null, shut: 0, made: 0, light: null, come: 0, haze: 0, up: false };

  // ---- the noise and the map: made once in the page, a slice at a time between frames, and kept as numbers for the next world that has clouds ----
  let lumpT = null, wispT = null, mapT = null, blocks = null, making = 0, mapFor = '', shutFor = '', shown = null, held = null, over = 0, quiet = 0, gentle = false, once = '', none0 = {}; const turns = [];
  const block = (data, n, format) => { const t = new THREE.Data3DTexture(data, n, n, n); t.format = format; t.type = THREE.UnsignedByteType; t.minFilter = t.magFilter = THREE.LinearFilter; t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping; t.unpackAlignment = 1; t.needsUpdate = true; return t; };
  const sheet = (data, n) => { const t = new THREE.DataTexture(data, n, n, THREE.RGBAFormat, THREE.UnsignedByteType); t.minFilter = t.magFilter = THREE.LinearFilter; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.needsUpdate = true; return t; };
  const none = [block(new Uint8Array(2), 1, THREE.RGFormat), block(new Uint8Array(1), 1, THREE.RedFormat), sheet(new Uint8Array(4), 1)], lumpN = texture3D(none[0]), wispN = texture3D(none[1]), mapN = texture(none[2]);      // (none: stand-ins, until the real ones are here and after they are gone)
  // (gentle: nothing is waiting for it, since no cloud is up yet: then a small piece in each picture, and no more)
  const pause = () => new Promise((go) => { if (gentle) turns.push(go); else setTimeout(go, 0); });
  const slices = async (gen, mine) => { let r = gen.next(), t = performance.now(); while (!r.done) { if (performance.now() - t > (gentle ? 1.5 : o.slice ?? 7)) { await pause(); if (mine !== making) return null; t = performance.now(); } r = gen.next(); } return r.value; };
  async function make(kind, seed) {
    const mine = ++making, want = kind + ':' + seed;
    if (!blocks && !o.numbers) { const a = await slices(lumps(N_LUMP), mine), b = a && await slices(wisps(N_WISP), mine); if (!b) return; blocks = { a, b }; }
    const m = W.map && W.kind === kind && W.seed === seed ? W.map : await slices(weatherMap(kind, seed), mine); if (!m || mine !== making) return;
    const put = () => {
      Object.assign(W, { map: m, kind, seed }); mapFor = want; shutFor = ''; S.made++; if (o.numbers) return void o.wake?.();      // (a processor draws the picture: no clouds are drawn, and what they cover is still known)
      if (!lumpT) { lumpT = block(blocks.a, N_LUMP, THREE.RGFormat); wispT = block(blocks.b, N_WISP, THREE.RedFormat); lumpN.value = lumpT; wispN.value = wispT; }
      const was = mapT; mapT = sheet(m, MAP_N); mapN.value = mapT; was?.dispose(); kept.u.fresh.value = 1; o.wake?.();
    };
    if (over && S.come > 0 && mapFor && mapFor !== want) held = put; else { held = null; put(); }      // (clouds of another kind are still up there: when they have gone)
  }
  S.ready = () => !S.on || !shown || ((!!mapT || !!o.numbers) && mapFor === shown.kind + ':' + shown.seed);

  // ---- what is where: the formulas of weather.js again, in the shader's words ----
  const amount = (field) => clamp(field.sub(1).add(u.cover).add(u.spare).div(u.full), 0, 1);
  const reach = (k, tall) => mix(u.low, float(1), tall).mul(pow(max(k, 0.0001), u.dome));
  const mapAt = (xz) => mapN.sample(xz.sub(u.drift).div(MAP)).level(0);
  // p: a point (metres); h: how high it is above the layer's foot; k, top, roll: from the map; fine: whether to cut the wisps too, and how far they reach at this distance
  const cut = (p, h, k, top, roll, fine) => {
    const y = h.div(max(top, 1)), body = min(k.mul(u.edge), 1).mul(float(1).sub(pow(clamp(y, 0, 1), SHAPE.head))), q = p.xz.sub(u.drift), lx = q.x.mul(SHAPE.turn[0]).add(q.y.mul(SHAPE.turn[1])), lz = q.y.mul(SHAPE.turn[0]).sub(q.x.mul(SHAPE.turn[1]));
    const n = lumpN.sample(vec3(lx.div(LUMP), h.div(LUMP).add(u.time.mul(SHAPE.rise)), lz.div(LUMP))).level(0); let d = body.sub(float(1).sub(n.r).mul(u.bite));
    if (fine) d = d.sub(float(1).sub(fine.with ? wispN.sample(vec3(q.x.div(WISP), h.div(WISP).sub(u.time.mul(SHAPE.stir)), q.y.div(WISP))).level(0).r : lumpN.sample(vec3(lx, h, lz).mul(SHAPE.finer / LUMP).add(vec3(0.37, 0, 0))).level(0).g).mul(u.wisp).mul(fine.much));      // (without a block of wisps the finer cells of the first one serve, drawn smaller)
    const hang = u.ragged.mul(SHAPE.hang).mul(mix(float(1).sub(n.r), float(1).sub(roll).mul(1.3), SHAPE.broad)); return clamp(d.div(SHAPE.soft), 0, 1).mul(smoothstep(hang, hang.add(u.foot), h)).mul(h.div(u.deep).mul(0.45).add(0.55)).mul(step(h, u.deep)).mul(step(0, h));
  };
  const lift = (p) => p.y.add(dot(p.xz.sub(eye.xz), p.xz.sub(eye.xz)).div(2 * CURVE)).sub(u.base);      // height above the layer's foot, which bends away from the eye
  const lobe = (nu, g) => { const g2 = g * g; return float((1 - g2) / (4 * PI)).div(pow(max(float(1 + g2).sub(nu.mul(2 * g)), 1e-4), 1.5)); };      // Henyey and Greenstein's: how much light goes on (g > 0) or back (g < 0)

  // ---- the shade on the land: up along the sunlight to the middle of the layer, and how much gets through what stands there ----
  S.shadeAt = (p) => {
    const d = u.base.add(u.deep.mul(0.35)).sub(p.y).max(0).div(max(u.key.y, 0.12)), m = mapAt(p.xz.add(u.key.xz.mul(d))), k = amount(m.r);
    return mix(float(1), exp(min(k.mul(u.edge), 1).mul(reach(k, m.g)).mul(u.deep).mul(u.thick).mul(-0.147)), u.shadow);
  };
  S.shade = Fn(() => { const s = float(1).toVar(); If(u.some.greaterThan(0.5), () => { s.assign(S.shadeAt(positionWorld)); }); return s; });      // (no cloud up there: nothing to look for)
  S.at = (x, z, y = 0) => (S.settings && W.map ? W.cover(x, z, S.settings, [u.key.value.x, u.key.value.y, u.key.value.z], S.time || 0, y) : 0);

  // ---- a ray through the layer. Two pictures come of it: the light and how much of what lies behind is seen; and how far off the cloud is ----
  const marching = (depth, E, air, lightOut, awayOut) => Fn(() => {
    const { d, solid: first, grain: begin } = kept.sight(depth), nu = dot(d, u.sun).toVar(), solid = first(), grain = begin(), level = float(1).sub(d.y.abs()).toVar();
    // where the line of sight enters the layer and where it leaves it (the roots of a parabola, written so that nothing is lost where they are far apart)
    const a = dot(d.xz, d.xz).div(2 * CURVE).add(1e-12), b = d.y, foot = eye.y.sub(u.base).toVar(), head = foot.sub(u.deep).toVar(), rootOf = (c) => sqrt(max(b.mul(b).sub(a.mul(c).mul(4)), 0));
    const qf = rootOf(foot).toVar(), qh = rootOf(head).toVar(), upTo = (c, q) => select(b.greaterThan(0), c.mul(-2).div(max(b.add(q), 1e-7)), q.sub(b).div(a.mul(2))), downTo = (c, q) => c.mul(2).div(max(q.sub(b), 1e-7));
    const meetsFoot = b.mul(b).greaterThan(a.mul(foot).mul(4)).and(b.lessThan(0)), meetsHead = b.mul(b).greaterThan(a.mul(head).mul(4)).and(b.lessThan(0));
    const t0 = float(1e9).toVar(), t1 = float(0).toVar();
    If(foot.lessThan(0), () => { If(b.greaterThan(0.0005), () => { t0.assign(upTo(foot, qf)); t1.assign(upTo(head, qh)); }); })
      .ElseIf(head.lessThan(0), () => { t0.assign(0); t1.assign(select(meetsFoot, downTo(foot, qf), upTo(head, qh))); })
      .Else(() => { If(meetsHead, () => { t0.assign(downTo(head, qh)); t1.assign(select(meetsFoot, downTo(foot, qf), upTo(head, qh))); }); });
    const mid = clamp(t0.add(t1).mul(0.5), 50, 40000), last = min(min(t1, solid), t0.add(60000)).toVar();
    const light = vec3(0).toVar(), left = float(1).toVar(), wide = float(0).toVar(), reachSum = float(0).toVar();
    If(last.greaterThan(t0).and(t0.lessThan(80000)), () => {
      const s0 = clamp(u.deep.div(28), 14, 60).toVar(), g = max(float(0.012), log(last.div(max(t0, s0.mul(8)))).div(E.steps * 0.6)).toVar(), t = t0.toVar(), close = int(0).toVar(); t.addAssign(max(s0.mul(2.6), t.mul(g)).mul(grain));
      Loop(E.steps, ({ i }) => {
        If(t.greaterThanEqual(last).or(left.lessThan(0.012)), () => { Break(); });
        const stride = max(s0.mul(2.6), t.mul(g)).toVar(), ds = select(close.greaterThan(0), stride.div(2.6), stride).toVar(), p = eye.add(d.mul(t)).toVar(), h = lift(p).toVar(), m = mapAt(p.xz).toVar(), k = amount(m.r).toVar(), dn = float(0).toVar();
        If(k.greaterThan(0), () => { const top = reach(k, m.g).mul(u.deep).toVar(); If(h.lessThan(top), () => { dn.assign(cut(p, h, k, top, m.b, { with: E.wisps, much: float(1).sub(smoothstep(6000, 16000, t)) })); });
          If(dn.greaterThan(0.001), () => {
            If(close.lessThanEqual(0), () => { t.subAssign(ds.mul(grain.mul(0.5).add(0.4))); t.assign(max(t, t0)); close.assign(5); })      // (met in a long stride: back a little, and on in short ones)
              .Else(() => {
                // how much cloud lies between here and the sun: a few looks that way, each further than the last
                const far = LOOKS[E.sun], tau = float(0).toVar(); let from = float(0);
                far.forEach((f, j) => { const q = p.add(u.sun.mul(from.add(f).mul(0.5))), hq = lift(q), near = j < far.length / 2, mq = near ? null : mapAt(q.xz), kq = near ? k : amount(mq.r); tau.addAssign(cut(q, hq, kq, near ? top : reach(kq, mq.g).mul(u.deep), near ? m.b : mq.b, null).mul(f.sub(from))); from = f; });
                tau.mulAssign(u.thick); const st = dn.mul(u.thick), over = max(top.sub(h), 0).mul(min(k.mul(u.edge), 1)).mul(u.thick).mul(m.b.mul(0.91).add(0.245)).toVar();
                // Far off a stride is longer than one can see into a cloud, and where it happens to land is mostly in the dark within; what is seen is the skin. So there the light is taken as it is a little way in.
                { const coarse = smoothstep(1.5, 8, st.mul(ds)).toVar(), skin = (v) => v.assign(mix(v, min(v, v.mul(0.12).add(1)), coarse)); skin(tau); skin(over); }
                // the sun's light through that, once turned towards the eye and then, more evenly spread and less stopped, twice more (Wrenninge's way of standing in for light scattered many times)
                const y = clamp(h.div(u.deep), 0, 1), sunny = float(0).toVar(); let aa = 1, bb = 1, cc = 1; for (let q = 0; q < 3; q++) { sunny.addAssign(mix(lobe(nu, -0.3 * cc), lobe(nu, 0.78 * cc), 0.5).mul(aa).mul(exp(tau.mul(-bb)))); aa *= 0.5; bb *= 0.25; cc *= 0.55; }
                const powder = mix(float(1), float(1).sub(exp(st.mul(ds).mul(-2).sub(tau.mul(1.4)).sub(0.15))), float(0.25).mul(float(1).sub(smoothstep(0.2, 0.95, nu))));      // (a thin edge seen from the sun's side is darker than what lies deeper: Schneider's)
                // the light of the land and of the sky low down, from below and from the side the sun is on: so what hangs lowest is lightest, and the hollows between are dark
                const q0 = p.add(vec3(u.key.x.mul(200), -100, u.key.z.mul(200))), bare = exp(cut(q0, h.sub(100), k, top, m.b, null).mul(u.thick).mul(-150)), landward = u.below.add(u.beside.mul(u.ragged.mul(0.25).add(0.08))).mul(bare).mul(float(1).sub(y)).mul(0.75).mul(u.rolls.mul(m.b.mul(1.2).sub(0.6)).add(1));
                // the sky's light from above, and from low down all round on whatever stands clear of the foot; and the light of sun and sky that has
                // seeped through whatever stands over this point and between it and the sun: a good deal just under the top, little beneath a thick cloud, more beneath a thin one
                const seep = (o) => exp(o.mul(-0.3)).sub(exp(o.negate())).mul(0.9).add(float(0.35).div(o.mul(0.5).add(1)).mul(float(1).sub(exp(o.negate()))));      // (weather.js: seeping)
                const sunC = mix(u.sunLow, u.sunTop, y), skyward = u.above.mul(0.5).add(u.beside.mul(smoothstep(0.02, 0.3, y)).mul(0.22)).mul(y.mul(0.95).add(0.05)).mul(exp(tau.mul(-0.12)).mul(0.55).add(0.45)).add(sunC.mul(max(u.sun.y, 0)).div(PI).mul(seep(mix(over, tau, 0.5).toVar()))).add(u.above.mul(seep(over)));
                // a side one can see is open towards whoever sees it, and what light there is low in the sky on that side falls on it
                const facing = u.beside.mul(0.15).add(u.above.mul(0.25)).add(u.below.mul(0.4)).mul(level.mul(level)).mul(left);
                const through = exp(st.mul(ds).negate()).toVar(), w = left.mul(float(1).sub(through)).toVar();
                light.addAssign(sunC.mul(sunny).mul(powder).mul(3.0).add(skyward).add(landward).add(facing).mul(w)); left.mulAssign(through); wide.addAssign(t.mul(w)); reachSum.addAssign(w); close.assign(5); t.addAssign(ds);
              });
          }).Else(() => { close.subAssign(1); t.addAssign(ds); });
        }).Else(() => { close.subAssign(1); t.addAssign(ds); });
      });
    });
    left.assign(max(left.sub(0.012), 0).div(0.988));      // (a ray stops when next to nothing would come through: nothing it is, or the sun would shine through an overcast)
    const away = select(reachSum.greaterThan(0.0005), wide.div(max(reachSum, 0.0005)), mid).toVar();
    // what lies in front of a cloud is air, like what lies in front of a hill
    { const p = eye.add(d.mul(away)), c = air.clear(eye.y, p.y, away, 0.25), e = air.edge(d), body = float(1).sub(left); light.assign(mix(light.mul(c).add(air.before(d).mul(vec3(1).sub(c)).mul(body)), e.mul(body), air.veil(d, p))); }
    // the thin sheet, far above: one look, behind everything met so far
    If(u.high.mul(u.sheetOn).greaterThan(0).and(d.y.greaterThan(0.004)).and(left.greaterThan(0.02)).and(solid.greaterThan(1e8)), () => {
      const c = eye.y.sub(SHEET), t = upTo(c, rootOf(c)), q = eye.xz.add(d.xz.mul(t)).sub(u.drift.mul(1.7)), v = mapN.sample(vec2(q.x.mul(0.86).sub(q.y.mul(0.5)), q.x.mul(0.5).add(q.y.mul(0.86))).div(HIGH)).level(0).a, k = clamp(v.sub(1).add(u.high.mul(1.15)).div(0.55), 0, 1);
      const cover = float(1).sub(exp(k.mul(k).mul(-0.385).div(max(d.y, 0.18)))).mul(float(1).sub(smoothstep(40000, 110000, t))).mul(step(c, 0)).mul(float(1).sub(air.veil(d, eye.add(d.mul(t))))).toVar();
      light.addAssign(left.mul(cover).mul(u.sunSheet.mul(lobe(nu, 0.7).mul(0.55).add(0.10)).add(u.above.mul(0.4)))); left.mulAssign(float(1).sub(cover));
    });
    lightOut.assign(vec4(light, left)); awayOut.assign(vec4(away, 0, 0, 1)); return vec4(0);
  })();

  // The picture with the clouds in it, for the pipeline. Whatever is lower than the clouds' foot, where the eye is so too, stands before all of them.
  S.over = (picture, beauty, camera, tier, keep) => {
    const depth = beauty.getTextureNode('depth'), E = EFFORT[tier] || EFFORT.low, air = S.air, pass = keep(kept.pass({ depth, camera, size: E.size, march: (light, away) => marching(depth, E, air, light, away) }));
    return kept.over(pass, picture, depth, (me, r) => { const foot = u.base.sub(eye.y); return u.some.lessThan(0.5).or(foot.greaterThan(0).and(me.greaterThan(0)).and(r.y.div(max(me, 1e-7)).lessThan(foot.mul(0.97)))); });
  };

  // ---- keeping up with the world ----
  // What is up there now, of what is asked for. In a world whose sky stays as it is: that, at once. Else they gather as soon as their map is there, and part when none are wanted; and
  // those of another kind begin when the old ones have gone, which then goes twice as fast.
  const upNow = (C, dt) => {
    const want = C.empty ? null : C, id = C.kind + ':' + C.seed; over = C.over || 0; gentle = !want && !S.hurry; if (want && C.now) once = id;      // (S.hurry: somebody is choosing a race in the rain just now, so the sky for it is made without waiting: studio/race.js)
   
    if (id !== mapFor && id !== S.asked && (want || S.hurry || (quiet += dt) > AHEAD)) { S.asked = id; make(C.kind, C.seed).catch((err) => { S.asked = ''; console.error('the clouds could not be made', err); }); } if (turns.length) for (const go of turns.splice(0)) go();
    if (!over) { shown = want; S.come = want ? 1 : 0; } else if (want && mapFor === id) { shown = want; S.come = once === id ? 1 : Math.min(1, S.come + dt / over); once = ''; } else { S.come = Math.max(0, S.come - dt / over * (want ? 2 : 1)); if (S.come <= 0 && held) { held(); held = null; } }
    const k = S.come, e = k * k * (3 - 2 * k); S.haze = (shown?.fog || 0) * e; return !shown || k <= 0 ? (none0.of === C ? none0 : (none0 = { ...C, cover: 0, high: 0, of: C })) : k >= 1 ? shown : { ...shown, cover: shown.cover * e, high: shown.high * e };
  };
  S.set = (asked, dt = 0) => {
    if (!asked) { if (S.on) S.free(); return; }
    S.on = true; const C = S.settings = upNow(asked, dt), K = KINDS[C.kind] || KINDS.fair, c = C.cover, sm = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); }, shut = sm(0.7, 1, c);
    const here = !!mapT; S.up = here && (c > 0 || C.high > 0); u.some.value = S.up ? 1 : 0; u.cover.value = here ? c : 0; u.spare.value = here ? MARGIN * shut : 0; u.sheetOn.value = here ? 1 : 0; u.full.value = Math.max(0.25, c); u.base.value = C.base; u.deep.value = C.thickness; u.thick.value = K.thick * C.density; for (const n of [6, 4]) sunward(u.thick.value, C.thickness, n).forEach((v, i) => { LOOKS[n][i].value = v; }); u.bite.value = SHAPE.bite * (1 + (SHAPE.closed - 1) * shut); u.wisp.value = SHAPE.wisp * C.detail; u.low.value = K.low; u.dome.value = K.dome; u.edge.value = K.edge; u.ragged.value = K.ragged; u.foot.value = SHAPE.foot[0] + (SHAPE.foot[1] - SHAPE.foot[0]) * K.ragged; u.rolls.value = 1.3 * Math.min(1, K.ragged * 2); u.high.value = C.high; u.shadow.value = C.shadow;
    const key = JSON.stringify([C.cover, C.thickness, C.density, mapFor]); if (key !== shutFor) { shutFor = key; S.shut = W.shut(C); }
  };
  // at: { time, key (towards the light on the land) }, and where they are drawn, { sun (towards it), sunLow, sunTop, sunSheet, above, below, beside (the sky low down all round): [r, g, b] }
  S.update = (at) => {
    if (!S.on) return; const v3 = (n, a) => n.value.set(a[0], a[1], a[2]), [dx, dz] = W.drift(S.settings, at.time); S.time = at.time; u.time.value = at.time; u.drift.value.set(dx, dz); v3(u.key, at.key); if (!at.sun) return;
    v3(u.sun, at.sun); v3(u.sunLow, at.sunLow); v3(u.sunTop, at.sunTop); v3(u.sunSheet, at.sunSheet); v3(u.above, at.above); v3(u.beside, at.beside); { const b = at.below, l = b[0] * 0.3 + b[1] * 0.6 + b[2] * 0.1; v3(u.below, b.map((v) => v * 0.35 + l * 0.65)); }
  };
  S.free = () => { making++; S.on = S.up = false; S.settings = shown = held = null; S.asked = once = ''; mapFor = ''; S.shut = S.come = S.haze = quiet = over = 0; for (const go of turns.splice(0)) go(); [lumpN, wispN, mapN].forEach((n, i) => { n.value = none[i]; }); for (const t of [lumpT, wispT, mapT]) t?.dispose(); lumpT = wispT = mapT = null; W.map = null; kept.free(); };
  return S;
}

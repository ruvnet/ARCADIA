// The air and the clouds without a screen: sunlight comes through air as it should, the shader is given the very numbers the page
// reckons with, the map of the clouds keeps to its cover and its seed, and no world that was there before looks any different.
//   node tests/air.test.mjs
import fs from 'node:fs'; import crypto from 'node:crypto'; import assert from 'node:assert/strict'; import module from 'node:module';
import { createAir, SUN, SKY, BLUE, MOST, opening, evening, shares, TRANS, MULTI } from '../engine/render/airmodel.js';
import { KINDS, CLOUD_KINDS, MAP, MAP_N, SHAPE, MARGIN, amount, reach, passing, seeping, weatherMap, lumps, wisps, run, createWeather } from '../engine/render/weather.js';
import { AIRS, SKIES, skyOps, worn, skyLook } from '../engine/render/skies.js';
import { catalog, newWorld, createStore, repair, SETTINGS, getPath } from '../engine/world.js';
import { TEMPLATES } from '../games/index.js';
let n = 0; const test = async (name, fn) => { await fn(); n++; console.log('  ok', name); };
const cat = catalog(JSON.parse(fs.readFileSync(new URL('../assets/manifest.json', import.meta.url), 'utf8'))), RAD = Math.PI / 180, lum = (c) => c[0] * 0.2126 + c[1] * 0.7152 + c[2] * 0.0722;
const A = createAir({}), sunAt = (deg, h = 2) => A.sunAt(Math.sin(deg * RAD), h), look = (el, az) => [Math.cos(el * RAD) * Math.cos(az * RAD), Math.sin(el * RAD), Math.cos(el * RAD) * Math.sin(az * RAD)];

await test('the longer the way through the air, the less light gets through, and the redder it is', () => {
  let was = [2, 2, 2], ratio = 0; for (const deg of [90, 70, 50, 35, 20, 12, 7, 4, 2, 1, 0.5]) { const t = A.through(2, Math.sin(deg * RAD)); for (let c = 0; c < 3; c++) assert.ok(t[c] < was[c] && t[c] >= 0 && t[c] <= 1, `${deg} degrees, channel ${c}`); assert.ok(t[0] > t[1] && t[1] > t[2], `redder at ${deg}`); assert.ok(t[0] / t[2] > ratio, `redder than before at ${deg}`); ratio = t[0] / t[2]; was = t.slice(); }
  for (const h of [500, 3000, 9000, 30000]) assert.ok(A.through(h, 0.2)[2] > A.through(h / 2, 0.2)[2], `clearer from ${h} m`);
});
await test('the noon sun is near white, a low sun orange, and there is none below the horizon', () => {
  const noon = sunAt(62), low = sunAt(3); assert.ok(Math.min(...noon) / Math.max(...noon) > 0.8, 'near white: ' + noon.map((v) => v.toFixed(2))); assert.ok(low[0] > low[1] * 1.8 && low[1] > low[2] * 3, 'orange: ' + low.map((v) => v.toFixed(3)));
  assert.deepEqual(sunAt(-3), [0, 0, 0]); assert.ok(lum(sunAt(-1.5, 7200)) > 0.01, 'but a cloud high up still has it');
  assert.ok(Math.abs(lum(noon) / lum([3.3, 3.3 * 0.95, 3.3 * 0.84]) - 1) < 0.08, 'and the ground at noon is about as bright as under the clock\u2019s sun: ' + (lum(noon) / 3.14).toFixed(3));
});
await test('the sky is deep blue overhead at noon and pale at the horizon; at sunset orange on the sun\u2019s side and blue above', () => {
  const s = look(62, 0), top = A.sky([0, 1, 0], s), edge = A.sky(look(0, 90), s); assert.ok(top[2] > top[1] * 1.8 && top[1] > top[0] * 1.4, 'blue, and not cyan'); assert.ok(edge[0] / edge[2] > 0.6 && lum(edge) > lum(top) * 3, 'pale and brighter');
  const e = look(0.3, 0), side = A.sky(look(1, 15), e), away = A.sky(look(8, 180), look(-2, 0)), up = A.sky([0, 1, 0], e); assert.ok(side[0] > side[1] * 1.6 && side[1] > side[2] * 1.6, 'orange'); assert.ok(up[2] > up[1] && up[2] > up[0] * 1.3, 'blue above'); assert.ok(lum(A.sky(look(0.5, 180), look(-2, 0))) < lum(away), 'the planet\u2019s own shadow lies along the horizon opposite');
});
await test('the hour in numbers comes from the same air as the sunlight, and the eye opens as the light goes', () => {
  for (const deg of [60, 20, 5, 1]) assert.deepEqual(A.day(Math.sin(deg * RAD)).sun, sunAt(deg)); let was = 0; for (const deg of [60, 30, 10, 3, 0, -4, -8]) { const d = A.day(Math.sin(deg * RAD)); assert.ok(d.lift > was, 'opens further at ' + deg); was = d.lift; assert.ok([...d.above, ...d.zenith, ...d.horizon].every((v) => Number.isFinite(v) && v >= 0)); }
  assert.ok(Math.abs(A.day(Math.sin(62 * RAD)).lift - 1) < 0.1, 'noon is as it is'); assert.ok(opening(0) <= 1000);
});
await test('dusk goes over into night without a dark gap: as the sun sinks seven degrees, what the picture gets from overhead never halves in a degree and a half; by day nothing is raised', () => {
  for (const deg of [70, 20, 3, 0]) assert.equal(evening(Math.sin(deg * RAD)), -0); let was = 0; for (let deg = 0; deg <= 7; deg += 1.4) { const d = A.day(Math.sin(-deg * RAD)), shown = lum(d.zenith) * Math.min(MOST * 2, d.lift); if (was) assert.ok(shown < was && shown > was * 0.5, `${deg} degrees down: ${shown} after ${was}`); was = shown; assert.ok(lum(d.toward) > lum(d.zenith) * 2 && lum(d.toward) >= lum(d.away), 'the glow is still where the sun went'); }
  const d = A.day(Math.sin(-5 * RAD)), raw = A.sky([0, 1, 0], [Math.cos(5 * RAD), Math.sin(-5 * RAD), 0], 2, 16).map((v, i) => v * SUN[i] * SKY); assert.ok(lum(d.zenith) > lum(raw) * 1.5); assert.ok(Math.abs(d.zenith[0] / d.zenith[2] - raw[0] / raw[2]) < 1e-9, 'raised, and of the same colour');
});
await test('thin air has a dark sky, hazy air a white one, dust a yellow one, and another world\u2019s its own', () => {
  const s = look(50, 0), sky = (o) => createAir(o).sky(look(40, 180), s), of = (id) => { const k = AIRS[id].set; return sky({ amount: k['look.airAmount'], haze: k['look.airHaze'], ozone: k['look.airOzone'], ground: k['look.airGround'], tint: k['look.airTint'], dust: k['look.airDust'] }); };
  const clear = of('clear'), thin = of('thin'), hazy = of('hazy'), dust = of('dust'), other = of('other'); assert.ok(lum(thin) < lum(clear) * 0.4); assert.ok(hazy[0] / hazy[2] > clear[0] / clear[2] * 1.5 && lum(hazy) > lum(clear)); assert.ok(dust[0] > dust[2]); assert.ok(other[0] > other[1] && other[1] > other[2]);
  const o = createAir({ amount: 1.3, haze: 4, tint: [1, 0.62, 0.42] }).sunAt(Math.sin(2 * RAD)); assert.ok(o[2] > o[0], 'under a red sky the sun goes down blue'); assert.deepEqual(shares([1, 1, 1]), [1, 1, 1]); assert.ok(Math.abs(shares(BLUE)[1] - 0.41) < 0.02);
});
// The shader's side: made in Node with the page's own three.js, and asked what it was given (nothing is drawn)
if (module.registerHooks) {
  const V = new URL('../vendor/three/', import.meta.url).href; module.registerHooks({ resolve: (s, c, next) => (s === 'three/webgpu' || s === 'three' ? { url: V + 'three.webgpu.js', format: 'module', shortCircuit: true } : s === 'three/tsl' ? { url: V + 'three.tsl.js', format: 'module', shortCircuit: true } : next(s, c)) });
  const { THREE, TSL } = await import('../engine/render/lib.js'), { createAirSky } = await import('../engine/render/air.js'), { createClouds, EFFORT } = await import('../engine/render/clouds.js'), z = TSL.uniform(0), half = (v) => THREE.DataUtils.fromHalfFloat(v);
  const renderer = new Proxy({}, { get: (t, k) => (k === 'getClearColor' ? () => new THREE.Color() : () => null) });      // (stands in for a renderer: everything asked of it is nothing)
  await test('the shader is given the very numbers and tables the page reckons with', () => {
    const S = createAirSky(renderer, { small: true, nightSky: TSL.Fn(() => TSL.vec3(0)), night: z, haze: { even: () => z, mist: () => z, band: z, land: () => z, sky: () => z } }), set = { amount: 1.4, haze: 6, ozone: 0.7, ground: 0.4, sun: 2, far: 3, tint: BLUE, dust: [1, 0.9, 0.7] }, B = createAir(set), up = Math.sin(20 * RAD);
    const D = S.update(set, { sun: [Math.cos(20 * RAD), up, 0], eye: [0, 2, 0], shown: 1 }), u = S.u, same = (v, a) => assert.deepEqual([v.value.x, v.value.y, v.value.z], a); same(u.ray, B.n.ray); same(u.mie, B.n.mie); same(u.mieOut, B.n.mieOut); same(u.ozo, B.n.ozo);
    for (const [k, v] of Object.entries({ g: B.n.g, hRay: B.n.hRay, hMie: B.n.hMie, ozoAt: B.n.ozoAt, ozoHalf: B.n.ozoHalf, size: B.n.size, far: 3 })) assert.equal(u[k].value, v, k); assert.deepEqual(D.sun, B.sunAt(up)); assert.equal(u.light.value.x, SUN[0] * SKY * S.gain); assert.ok(Math.abs(S.gain - D.lift) < 1e-9);
    let tabs = 0; for (const [tab, size, k] of [[B.trans, TRANS, 1], [B.multi, MULTI, 32]]) { const t = S.tables[tabs++]; assert.equal(t.image.width, size.w); assert.equal(t.image.height, size.h); for (let i = 0; i < tab.length / 3; i += 7) for (let c = 0; c < 3; c++) { const v = half(t.image.data[i * 4 + c]) / k; assert.ok(Math.abs(v - tab[i * 3 + c]) <= Math.abs(tab[i * 3 + c]) * 0.001 + 1e-7, `table ${tabs} at ${i}: ${v} for ${tab[i * 3 + c]}`); } }
    const E = S.update(set, { sun: [Math.cos(5 * RAD), Math.sin(-5 * RAD), 0], eye: [0, 2, 0], shown: 2.3 }); assert.equal(u.even.value, evening(Math.sin(-5 * RAD))); assert.ok(u.even.value < -0.3 && Math.abs(u.glow.value - E.glow * S.gain) < 1e-12 * S.gain + 1e-9, 'and by the same rule at dusk');
    S.free();
  });
  await test('and so are the clouds: each kind\u2019s numbers, and the shade reckoned in the page is the shade on the land', async () => {
    const C = createClouds(renderer, { slice: 1e9 }), set = { on: true, kind: 'towering', cover: 0.5, base: 800, thickness: 1500, density: 1.5, detail: 0.5, high: 0.1, speed: 10, direction: 90, shadow: 0.7, seed: 3 }; C.set(set); assert.equal(C.ready(), false); for (let i = 0; i < 400 && !C.ready(); i++) await new Promise((r) => setTimeout(r, 25)); assert.ok(C.ready()); C.set(set);
    C.update({ time: 100, sun: [0.6, 0.8, 0], key: [0.6, 0.8, 0], sunLow: [1, 1, 1], sunTop: [1, 1, 1], sunSheet: [1, 1, 1], above: [1, 1, 1], below: [1, 1, 1], beside: [1, 1, 1] }); const u = C.u, K = KINDS.towering;
    for (const [k, v] of Object.entries({ cover: 0.5, spare: 0, full: 0.5, base: 800, deep: 1500, thick: K.thick * 1.5, bite: SHAPE.bite, wisp: SHAPE.wisp * 0.5, low: K.low, dome: K.dome, edge: K.edge, ragged: K.ragged, foot: SHAPE.foot[0], shadow: 0.7 })) assert.ok(Math.abs(u[k].value - v) < 1e-9, `${k}: ${u[k].value}, not ${v}`); assert.ok(Math.abs(u.drift.value.x - 1000) < 1e-6 && Math.abs(u.drift.value.y) < 1e-6, 'ten metres a second to the east for a hundred seconds');
    const W = C.weather; let some = 0; for (let i = 0; i < 40; i++) { const x = i * 911 - 9000, zz = i * 1373 - 20000, d = (800 + 1500 * 0.35) / 0.8, px = x + 0.6 * d - 1000, k = amount(W.read(px, zz, 0), 0.5), want = 1 - passing(K, k, W.read(px, zz, 1), 1500, 1.5); assert.ok(Math.abs(C.at(x, zz) - want) < 1e-9); if (want > 0.5) some++; } assert.ok(some > 5 && some < 35);
    assert.ok(C.shut > 0.3 && C.shut < 0.6); C.set(null); assert.equal(C.on, false); assert.equal(C.at(0, 0), 0); assert.ok(EFFORT.low.steps < EFFORT.medium.steps && EFFORT.medium.steps < EFFORT.high.steps && !EFFORT.low.wisps);
  });
} else console.log('  (this Node cannot be told where three.js is: the shader\u2019s side was not looked at)');

await test('no cover leaves the sky clear, full cover closes it, and between them the cover is the share of the sky', () => {
  for (const kind of CLOUD_KINDS) { const m = run(weatherMap(kind, 4)), share = (c) => { let k = 0; for (let i = 0; i < m.length; i += 4) if (amount(m[i] / 255, c) > 0) k++; return k / (m.length / 4); }; assert.equal(share(0), 0, kind); assert.equal(share(1), 1, kind); for (const c of [0.1, 0.3, 0.5, 0.68]) assert.ok(Math.abs(share(c) - c) < 0.02, `${kind} ${c}: ${share(c)}`);
    let least = 1; for (let i = 0; i < m.length; i += 4) least = Math.min(least, 1 - passing(KINDS[kind], amount(m[i] / 255, 1), m[i + 1] / 255, 700, 1)); assert.ok(least > 0.4, `${kind}: nowhere open under a full cover (${least.toFixed(2)})`); }
  assert.equal(amount(1, 0), 0); assert.ok(amount(0, 1) >= MARGIN - 1e-9); let was = 0; for (let k = 0; k <= 1.001; k += 0.1) { const r = reach(KINDS.fair, k, 0.5); assert.ok(r >= was); was = r; }
});
await test('light seeps through a cloud: none has been thrown about at the very top, most is met just under it, and beneath a thick one it is nearly dark', () => {
  assert.equal(seeping(0), 0); let top = 0, at = 0; for (let o = 0; o < 40; o += 0.1) { const v = seeping(o); assert.ok(v >= 0 && v < 1); if (v > top) { top = v; at = o; } } assert.ok(at > 0.8 && at < 4 && top > 0.4, `${top} at ${at}`);
  for (let o = 4; o < 60; o++) assert.ok(seeping(o + 1) < seeping(o)); assert.ok(seeping(6) > seeping(20) * 3 && seeping(150) < 0.01);
});
await test('one seed is one sky, another is another, and the map and the noise repeat without a seam', () => {
  const a = run(weatherMap('fair', 1)), b = run(weatherMap('fair', 1)), c = run(weatherMap('fair', 2)); assert.deepEqual(a, b); assert.notDeepEqual(a, c); assert.equal(a.length, MAP_N * MAP_N * 4);
  // the step across the seam is no greater than the steps inside
  const step = (get, len, at) => { let s = 0; for (let i = 0; i < len; i++) s += Math.abs(get(i, at) - get(i, at + 1)); return s / len; }, px = (i, j) => a[(((j + MAP_N) % MAP_N) * MAP_N + ((i + MAP_N) % MAP_N)) * 4]; let inside = 0; for (let j = 10; j < 250; j += 10) inside = Math.max(inside, step(px, MAP_N, j)); assert.ok(step(px, MAP_N, MAP_N - 1) <= inside * 1.25, 'the map');
  const N = 24, L = run(lumps(N, 1)), lx = (i, k) => L[(((k + N) % N) * N * N + (Math.floor(i / N) % N) * N + (i % N)) * 2]; inside = 0; for (let k = 0; k < N - 1; k++) inside = Math.max(inside, step(lx, N * N, k)); assert.ok(step(lx, N * N, N - 1) <= inside * 1.25, 'the lumps'); assert.deepEqual(L, run(lumps(N, 1))); assert.equal(run(wisps(16)).length, 4096);
});
await test('the clouds drift with the wind, and take their shade with them', () => {
  const W = createWeather(), C = { kind: 'fair', cover: 0.4, base: 900, thickness: 700, density: 1, speed: 12, direction: 30 }; assert.equal(W.cover(0, 0, C, [0, 1, 0], 0), 0, 'nothing is known before there is a map'); W.map = run(weatherMap('fair', 1)); const t = 500, [dx, dz] = W.drift(C, t); assert.ok(Math.abs(Math.hypot(dx, dz) - 6000) < 1e-6 && Math.abs(Math.atan2(dx, dz) - 30 * RAD) < 1e-9);
  for (let i = 0; i < 20; i++) { const x = i * 733, z = -i * 517; assert.ok(Math.abs(W.cover(x, z, C, [0.3, 0.9, 0.1], 0) - W.cover(x + dx, z + dz, C, [0.3, 0.9, 0.1], t)) < 1e-6); assert.ok(Math.abs(W.cover(x, z, C, [0.3, 0.9, 0.1], 0) - W.cover(x + MAP, z - MAP, C, [0.3, 0.9, 0.1], 0)) < 1e-6); }
  assert.ok(W.shut({ ...C, cover: 1 }) > W.shut(C) && W.shut({ ...C, cover: 0 }) === 0);
});
await test('every preset is made of settings there are, is one step of Undo, and is known again when it is worn', () => {
  for (const [table, name] of [[AIRS, 'air'], [SKIES, 'sky']]) for (const [id, p] of Object.entries(table)) {
    assert.ok(p.label && p.label.length <= 14 && /\.$/.test(p.about) && p.about.length < 130, id); const s = createStore(newWorld('Sky'), cat), before = JSON.stringify(s.doc.settings); const ops = skyOps(table, id); for (const o of ops) { const k = o.path.slice(9); assert.ok(SETTINGS[k], `${name} ${id}: ${k}`); }
    s.apply(ops, { label: p.label }); for (const o of ops) assert.deepEqual(getPath(s.doc.settings, o.path.slice(9).split('.')), o.value, `${id} ${o.path} is within its limits`); assert.equal(worn(table, s.doc.settings), id); assert.equal(s.undoStack.length, 1); s.undo(); assert.equal(JSON.stringify(s.doc.settings), before); }
  assert.deepEqual(skyOps(AIRS, 'constructor'), []); assert.equal(worn(SKIES, newWorld().settings), 'none');
});
await test('a world has them as settings, off unless asked for, and mended when they are wrong', () => {
  assert.deepEqual(SETTINGS['look.sky'].options, ['clock', 'air', 'set', 'photo']); assert.equal(SETTINGS['look.sky'].d, 'clock'); assert.equal(SETTINGS['cloud.on'].d, false); const w = newWorld('Old'); assert.equal(w.settings.cloud.on, false); assert.equal(w.settings.look.sky, 'clock');
  const old = JSON.parse(JSON.stringify(w)); delete old.settings.cloud; for (const k of Object.keys(old.settings.look)) if (k.startsWith('air')) delete old.settings.look[k]; const r = repair(old, cat); assert.equal(r.problems.length, 0, 'a world kept from before there were clouds has nothing wrong with it'); assert.deepEqual(r.doc.settings, w.settings);
  const bad = repair({ ...w, settings: { look: { sky: 'green', airHaze: 900, airTint: 'blue' }, cloud: { on: 'yes', kind: 'round', cover: 7 } } }, cat); assert.equal(bad.doc.settings.look.sky, 'clock'); assert.equal(bad.doc.settings.look.airHaze, 60); assert.deepEqual(bad.doc.settings.look.airTint, BLUE); assert.equal(bad.doc.settings.cloud.kind, 'fair'); assert.equal(bad.doc.settings.cloud.cover, 1); assert.ok(bad.problems.length >= 5);
});
await test('every template keeps the hour and look it was given (one that was built anew has a new number here), and no clouds', () => {
  const keys = 'hour look.fog look.dof look.bloom look.autumn look.snow look.blossom look.mist look.mistTop look.mistBase look.mistWide look.ranges look.sunHaze look.hazeLight look.style look.styleAmount look.clouds look.wind look.mistDrift look.sky look.skyLight look.keyLight look.lampLight look.tone look.exposure look.contrast look.saturation look.warmth look.vignette look.grain look.split look.shafts'.split(' ');
  const AIRY = 'yard dash circuit rings depot workshop sling arena settle hamlet keeper lock night mat meadow slab'.split(' ');      // (those with a country round them: engine/surround.js)
  const were = { yard: '04d658e6c0', dash: 'eaefba6f40', circuit: 'c31e4110f6', rings: '60280e91ab', depot: '9026af675e', workshop: '72d58909f1', sling: '65588024f0', arena: '27690b8523', settle: '59547dfdcb', hamlet: '831ecdb8fb', keeper: '217fbbc44d', lock: '3407ed0710', night: '3ed4499390', mat: '96a2ccf968', toll: '9000524100', alley: '482d1cc2fd', overlook: '386e8f7686', flat: '060ccab2f2', meadow: '45dbc95bbc', slab: '45dbc95bbc' };
  for (const [id, was] of Object.entries(were)) { const t = TEMPLATES.find((x) => x.id === id); assert.ok(t, id); const s = t.make(cat).settings; assert.equal(crypto.createHash('sha1').update(JSON.stringify(keys.map((k) => getPath(s, k.split('.'))))).digest('hex').slice(0, 10), was, `${id} looks as it did`); assert.equal(s.cloud.on, false, id); assert.equal(s.look.sky === 'air', AIRY.includes(id), id); }
});
await test('rain and snow bring a closed sky and a grey distance with them; fine weather leaves the world its own', () => {
  const s = newWorld('Weather').settings, fine = skyLook(s); assert.equal(fine.cloud, null); assert.equal('fog' in fine, false); for (const w of ['petals', 'leaves', 'fireflies', 'ash']) { s.look.weather = w; assert.equal(skyLook(s).cloud, null, w); }
  s.look.weather = 'rain'; s.look.weatherAmount = 0.4; const wet = skyLook(s); assert.equal(wet.cloud.kind, 'deck'); assert.ok(wet.cloud.on && wet.cloud.cover > 0.9 && wet.fog > s.look.fog); s.look.weatherAmount = 0.9; assert.equal(skyLook(s).cloud.kind, 'storm'); s.look.weatherAmount = 0; assert.equal(skyLook(s).cloud, null, 'none of it is none of it');
  s.look.weather = 'snow'; s.look.weatherAmount = 1; assert.ok(skyLook(s).fog > wet.fog); s.look.fog = 0.04; assert.equal(skyLook(s).fog, 0.04, 'a fog thicker than the weather\u2019s stays'); s.cloud.on = true; s.cloud.cover = 0.2; s.cloud.speed = 33; s.look.weather = 'clear'; assert.equal(skyLook(s).cloud.cover, 0.2); assert.equal(skyLook(s).cloud.speed, 33);
});
console.log(`${n} air and cloud tests passed`);

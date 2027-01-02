// The surface of water with waves on it: a sea out to the horizon, a lake, a river, all one description (waves.js says how it moves).
//
//   const S = createSea(E, T, settings.water, { maps, paint });     // T: the terrain it lies in; maps: the land's (maps.js), if somebody has made them already
//   S.update()        each frame, once the camera is placed
//   S.set(settings)   the settings have changed: nothing is built again, only numbers are       S.tick(dt)  one step of the physics has passed
//   S.waves           what floats asks of it (waves.js)      S.clock  the water's time, in the physics' own steps      S.dispose()
//   S.show.foam = false   the picture without one of its parts (PARTS): the shader is built anew without it, so it also costs that much less.
//                     The water itself is the same, and so is what floats on it. Where the engine has switches (E.tech), they are followed.
//
// The mesh. Square patches laid out afresh each frame from a tree of squares (Strugar's continuous levels of detail): small ones near
// the eye, each ring twice the size of the one before, out to where the camera stops seeing. A patch's corners always lie on the same
// places of the world, so waves do not swim when the view moves; between one size and the next the odd corners slide over to the even
// ones, so there is neither a crack nor a jump. Waves too short for a patch's cells are left out of the shape, and those too short for
// a pixel out of the normal too: what is lost of them becomes roughness, which is what holds the sun's glitter together far off.
//
// What is seen: the sky and the land's far side in the surface, by the angle it is seen at; the sun's glitter; the bed, bent, through as
// much water as lies in between, each colour fading at its own pace; the water's own colour; light through the thin tops of waves; foam where
// a wave folds, along the shore and round whatever stands in it. A phone sees no bent picture: it knows the bed from the land's maps. (surface.js)
import { THREE, TSL } from '../render/lib.js';
import { toLinear } from '../render/geometry.js';
import { clamp } from '../math.js';
import { createWaves, isOpen, SWELL, MOST } from './waves.js';
import { createMaps, shared } from './maps.js';
import { surface } from './surface.js';
import { createSwell } from './swell.js';
import { createWakes } from './wakes.js';
import { showWakes } from './wakeview.js';
import { TICK } from './ocean.js';
import { letGo } from '../render/behind.js';
import { createMirror } from '../render/mirror.js';
import { surf } from '../surf/bring.js';
const { Fn, float, floor, vec3, uniform, uniformArray, attribute, varying, mix, smoothstep, dot, sin, cos, fract, length, normalize, transformNormalToView } = TSL;

// What the picture of the water is made of, each by its name:
//   waves  the surface goes up and down      ripples  the wind's small waves between them      reflections  the land, upside down in it (the sky always is)
//   refraction  what lies under it is seen bent      caustics  the net of light on the bed      absorption  depth takes the colours out of light, red first
//   scattering  light through the thin tops of waves      foam  on crests, along the shore, round what stands in it
export const PARTS = ['waves', 'ripples', 'reflections', 'refraction', 'caustics', 'absorption', 'scattering', 'foam'];
const REACH = 2.9;      // a size of patch is used out to this many of its own widths (more than twice a square's diagonal, so that neighbours never differ by two sizes)

export function createSea(E, T, settings, o = {}) {
  const { U, sky, scene, camera, world } = E.three, cheap = E.SOFT, low = E.LOW, level = T.water ?? 0;
  const S = { clock: 0, level, waves: null, T, show: Object.fromEntries(PARTS.map((id) => [id, true])), off: '' }, blew = E.wind ? { x: E.wind.x, z: E.wind.z } : null;      // (blew: which way the wind went before there was a sea)
  const own = o.maps ? null : createMaps(T, { size: low ? 256 : 384, paint: o.paint, shade: !cheap && !E.tight, shadeSize: 256 }), maps = o.maps || own;
  const depthAt = (x, z) => level - T.heightAt(x, z);
  // waves that break, where the world has some (../surf): what works them out is here by now, or the sea is made again when it is; what draws them follows
  const breaks = S.breaks = o.breaks?.length && surf.is ? surf.is.createBreaks(o.breaks, { level, depthAt }) : null;

  // ---- the numbers both halves of the shader work from
  const A = Array.from({ length: MOST }, () => new THREE.Vector4()), B = Array.from({ length: MOST }, () => new THREE.Vector4(0, 1, 0, 1)), D = Array.from({ length: MOST }, () => new THREE.Vector4()), RIP = Array.from({ length: 6 }, () => new THREE.Vector4()), AMP = Array.from({ length: 6 }, () => new THREE.Vector4());
  const uA = uniformArray(A, 'vec4'), uB = uniformArray(B, 'vec4'), uD = uniformArray(D, 'vec4'), uRip = uniformArray(RIP, 'vec4'), uAmp = uniformArray(AMP, 'vec4');
  const u = { level: uniform(level), eye: uniform(new THREE.Vector3()), deep: uniform(1), colour: uniform(new THREE.Vector3()), fade: uniform(new THREE.Vector3()), foam: uniform(0.5), surf: uniform(0.5), breaks: uniform(3), crest: uniform(0.5), murk: uniform(0.3), time: uniform(0), wind: uniform(new THREE.Vector2(0, 1)), gusts: uniform(0.5), glow: uniform(new THREE.Vector3()), env: uniform(1), haze: uniform(0), streak: uniform(0), high: uniform(1), edge: uniform(T.sea ? 1e6 : maps.reach), flow: uniform(new THREE.Vector2(0, 0)), still: uniform(1), raise: uniform(0) };

  // ---- the waves, as a shader sees them (waves.js speck, line for line). n: how many; p: where the speck lies at rest; cell: how wide the mesh is there
  const shoalAt = (p) => smoothstep(0.1, u.deep, u.level.sub(maps.heightAt(p))).mul(0.8).add(0.2);      // lower in shallow water, as W.shoal has it
  // (a sea that the wind has raised has its waves from swell.js: thousands, worked out beforehand, and looked up here)
  const swell = S.open = !breaks && isOpen(settings) ? createSwell(E) : null, shape = (n, p, cell, s) => { const w = bare(n, p, cell, s); return kit.wakes ? w.add(vec3(0, kit.wakes.lift(p, cell), 0)) : w; }, bare = (n, p, cell, s) => { if (swell) { const d = n ? swell.shift(p, cell).mul(s) : vec3(0); return vec3(p.x.add(d.x), u.level.add(d.y).add(n ? s.mul(s).mul(u.raise) : 0), p.y.add(d.z)); } let x = float(0), y = s.mul(s).mul(u.raise), z = float(0);
    for (let i = 0; i < n; i++) { const a = uA.element(i), b = uB.element(i), th = dot(a.xy, p).add(a.z), fit = cell ? smoothstep(0.16, 0.42, cell.div(b.w)).oneMinus().mul(s) : s, q = b.z.mul(fit).mul(sin(th)); x = x.sub(b.x.mul(q)); z = z.sub(b.y.mul(q)); y = y.add(a.w.mul(fit).mul(cos(th))); }
    return vec3(p.x.add(x), n ? u.level.add(y) : u.level, p.y.add(z)); };
  S.shape = shape; S.uniforms = u; S.maps = maps;
  // where each corner of the mesh lies at rest: on its patch, or on the way to the next size's
  // (A small square can lie as far out as where the larger one beside it is already on the way to the size after: then it goes along with that too.)
  const corner = Fn(() => { const q = attribute('square', 'vec4'), g = attribute('position', 'vec3').xz, at = q.xy.add(g.mul(q.z)), slid = (p, reach) => length(vec3(p.x.sub(u.eye.x), u.eye.y.sub(u.level), p.y.sub(u.eye.z))).div(reach).sub(0.74).div(0.22).clamp(0, 1);
    const one = slid(at, q.w), once = at.sub(fract(g.mul(0.5)).mul(2).mul(q.z).mul(one)), two = slid(once, q.w.mul(2)); return vec3(once.sub(fract(floor(g.mul(0.5)).mul(0.5)).mul(4).mul(q.z).mul(two)), q.z.mul(one.add(two.mul(2)).add(1))); });

  const rip = cheap ? null : shared(E, 'ripples'), foamT = cheap ? null : shared(E, 'foam');

  // ---- what it looks like: surface.js, which is given what is known here
  const envs = [], made = { fine: null, plain: null }, kit = { U, u, uA, uB, uD, uRip, uAmp, rip, foamT, maps, corner, shoalAt, shape, swell, envs, sky: () => S.envTexture || scene.environment, surf: null }, material = (fine, off) => surface(kit, fine, off); let gone = false; S.wall = null; S.arriving = !!breaks;
  // (arriving: what draws them is on its way, or being made ready. Whoever shows how a world loads waits for it)
  if (breaks) import('../surf/wall.js').then(async (m) => { await m.readied(E); if (gone) return; S.wall = kit.surf = m.createWall(E, S, kit, breaks); envs.length = 0; for (const k of ['fine', 'plain']) { made[k]?.dispose(); made[k] = null; } E.wake?.(); }).catch((err) => console.error('could not fetch the breaking waves', err)).finally(() => { S.arriving = false; });
  // Somebody is going to stir it: boats, swimmers, what falls in (../play). size: how wide the square of water is that follows them; the same again is only smoothed out. What draws the sea is made anew for it, so this is asked before a game's first picture
  let wakes = null, beat = 0; S.wake = ({ size = 48 } = {}) => { if (breaks || cheap) return null; const n = low ? 64 : 128; if (!wakes || wakes.size !== size) { kit.wakes?.dispose(); wakes = S.wakes = createWakes({ size, n, depthAt }); kit.wakes = showWakes(wakes); S.off = '?'; } else wakes.forget(); return wakes; };
  const fineNow = () => E.backend === 'webgpu' && (E.tier === 'medium' || E.tier === 'high' || E.tier === 'ultra');
  // what stands above the water, mirrored in it (render/mirror.js): a second picture each frame, so only where a graphics card pays for it
  const glassNow = () => E.backend === 'webgpu' && (E.tier === 'high' || E.tier === 'ultra') && o.mirror !== false && !(E.tight && kit.wakes); S.glass = null; S.glassy = false; S.mirrors = false;

  // ---------------------------------------------------------------------------------------------- the mesh
  const N = low ? 16 : 32, MAX = 420, geo = new THREE.InstancedBufferGeometry(), patches = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4); patches.setUsage(THREE.DynamicDrawUsage);
  { const p = new Float32Array((N + 1) * (N + 1) * 3), ix = []; for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) { p[(j * (N + 1) + i) * 3] = i; p[(j * (N + 1) + i) * 3 + 2] = j; } for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const a = j * (N + 1) + i, b = a + N + 1; ix.push(a, b, a + 1, b, b + 1, a + 1); } geo.setAttribute('position', new THREE.BufferAttribute(p, 3)); geo.setAttribute('square', patches); geo.setIndex(ix); geo.instanceCount = 0; geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6); }
  let cell0 = 0.4, count = 0; const frustum = new THREE.Frustum(), box = new THREE.Box3(), pv = new THREE.Matrix4(), eye = new THREE.Vector3(), edge = T.sea ? Infinity : maps.reach;
  const visit = (l, x, z) => {
    const s = N * cell0 * 2 ** l; if (x >= edge || z >= edge || x + s <= -edge || z + s <= -edge) return; const h = S.waves.crest * 1.3 + 0.05; box.min.set(x - h * 2, level - h, z - h * 2); box.max.set(x + s + h * 2, level + h, z + s + h * 2); if (!frustum.intersectsBox(box)) return;
    const dx = Math.max(x - eye.x, 0, eye.x - x - s), dz = Math.max(z - eye.z, 0, eye.z - z - s), d = Math.hypot(dx, dz, eye.y - level);
    if (l > 0 && d < REACH * s / 2) { const q = s / 2; visit(l - 1, x, z); visit(l - 1, x + q, z); visit(l - 1, x, z + q); visit(l - 1, x + q, z + q); return; }
    if (d > camera.far || count >= MAX) return; const k = count++ * 4, a = patches.array; a[k] = x; a[k + 1] = z; a[k + 2] = cell0 * 2 ** l; a[k + 3] = REACH * s;
  };
  const lay = () => {
    camera.updateMatrixWorld(); eye.setFromMatrixPosition(camera.matrixWorld); u.eye.value.copy(eye); pv.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); frustum.setFromProjectionMatrix(pv, camera.coordinateSystem); count = 0;
    let top = 0; while (REACH * N * cell0 * 2 ** top < camera.far && top < 14) top++; const s = N * cell0 * 2 ** top, r = REACH * s, x0 = Math.floor((eye.x - r) / s), x1 = Math.floor((eye.x + r) / s), z0 = Math.floor((eye.z - r) / s), z1 = Math.floor((eye.z + r) / s); for (let j = z0; j <= z1; j++) for (let i = x0; i <= x1; i++) visit(top, i * s, j * s);
    geo.instanceCount = count; patches.clearUpdateRanges(); patches.addUpdateRange(0, count * 4); patches.needsUpdate = true; S.patches = count;
  };

  // ---- a processor draws it: the sheet it always had (terrain.js waterMesh), rising and falling with the waves that its corners can follow
  let sheet = null;
  if (cheap) {
    const g = o.sheet, m = new THREE.MeshLambertNodeMaterial(), p = attribute('position', 'vec3'), s = shoalAt(p.xz), cell = uniform(T.size / Math.min(T.cells, 110)); m.positionNode = shape(SWELL, p.xz, cell, s); let gx = float(0), gz = float(0); for (let i = 0; i < SWELL; i++) { const a = uA.element(i), b = uB.element(i), q = sin(dot(a.xy, p.xz).add(a.z)).mul(a.w).mul(smoothstep(0.16, 0.42, cell.div(b.w)).oneMinus()).mul(s); gx = gx.add(a.x.mul(q)); gz = gz.add(a.y.mul(q)); }
    if (swell) { const L = swell.lean(p.xz, (q) => TSL.log2(cell.mul(q.z).mul(64).max(1e-3)).clamp(0, 5)).lean; gx = L.x.mul(s).negate(); gz = L.y.mul(s).negate(); }
    const look = varying(normalize(vec3(gx.mul(2.2), 1, gz.mul(2.2)))); m.normalNode = transformNormalToView(look); m.colorNode = mix(u.colour.mul(2.2).add(vec3(0.02, 0.05, 0.05)), vec3(0.45, 0.445, 0.435), U.clay); m.setupEnvironment = () => null; m.transparent = true; m.opacity = 0.84; m.depthWrite = false; m.name = 'sea, sheet'; sheet = m;
    S.mesh = new THREE.Mesh(g, m); S.mesh.frustumCulled = false;
  } else { S.mesh = new THREE.Mesh(geo, null); S.mesh.frustumCulled = false; S.mesh.receiveShadow = true; }
  S.mesh.name = 'water'; S.mesh.userData.unmirrored = true; S.mesh.renderOrder = 5; S.mesh.matrixAutoUpdate = false; world.add(S.mesh);

  // ---------------------------------------------------------------------------------------------- the settings, as numbers
  let asked = ''; S.set = (w) => {
    if (swell) { const key = JSON.stringify(w); if (key === asked) return; asked = key; }      // (something else of the world has changed: this sea goes on as it is, with the foam that lies on it)
    S.settings = w; const V = createWaves(breaks ? { ...w, sea: 'plain' } : w, { level, depthAt, current: T.current }), dir = V.direction, wind = V.wind; { const now = breaks ? surf.is.withBreaks(V, breaks) : V; S.waves = S.waves ? Object.assign(S.waves, now) : now; } cell0 = clamp(V.length * 0.014, 0.25, 1) * (low ? 1.5 : 1);
    const c = (w.colour || [0.07, 0.25, 0.27]).map(toLinear), most = Math.max(...c, 1e-3), clear = Math.max(0.2, w.clear ?? 6); u.colour.value.set(c[0], c[1], c[2]); u.fade.value.set(...c.map((v) => 2.6 / clear * (1 + 1.7 * (1 - v / most)))); u.glow.value.set(...c.map((v) => 0.2 * Math.pow(v / most, 0.5)));
    u.deep.value = V.deepFrom; u.raise.value = V.raise; u.crest.value = Math.max(0.05, V.crest * 0.75); u.high.value = Math.max(1e-4, V.fold); { const t = clamp(V.height / 0.6, 0, 1); u.murk.value = 0.09 + 0.22 * t * t * (3 - 2 * t); } const white = clamp(w.foam ?? 0.5, 0, 2); const gale = clamp((wind - 2.2) / 2.4, 0, 1); u.foam.value = white > 0 ? Math.min(1.35, 0.55 + 0.6 * white) * gale * gale * (3 - 2 * gale) : 0;      // (in a light air no wave breaks, however steep)
    u.breaks.value = 3.3 - 1.2 * Math.sqrt(white) - 0.5 * Math.max(0, white - 0.9); u.streak.value = clamp((wind - 7) / 5, 0, 1) * Math.min(1, white) * (0.42 + 0.2 * Math.max(0, white - 0.6)); { const t = clamp((V.height - 0.015) / 0.24, 0, 1); u.surf.value = t * t * (3 - 2 * t) * (0.25 + 0.75 * Math.min(1, white)); }      // (surf: what a shore or a post has round it; nothing in a calm)
    u.wind.value.set(Math.sin(dir), Math.cos(dir));
    // how steep the ripples are, all together: after Cox and Munk, who read it off photographs of the sun's glitter; next to nothing in a calm
    const steep = (0.00015 + 0.0052 * wind * (() => { const t = clamp((wind - 0.5) / 3.6, 0, 1); return t * t * (3 - 2 * t); })()) * (0.6 + 0.8 * V.chop), L1 = clamp(V.length * 1.5, 3.4, 90), size = low ? [1, 0.27, 0.073] : [1, 0.5, 0.25, 0.12, 0.057, 0.027], off = low ? [8, -17, 23] : [8, -19, 25, -11, 33, -28], share = low ? [0.4, 0.34, 0.26] : [0.2, 0.18, 0.17, 0.16, 0.15, 0.14];      // (each picture holds waves from a fourth of its width down to a twenty-eighth)
    S.layers = size.map((q, i) => { const L = Math.max(0.55, L1 * q), a = dir + off[i] * Math.PI / 180; return { L, x: Math.sin(a), z: Math.cos(a), pace: Math.sqrt(1.56 * L / 8), amp: Math.sqrt(steep * (share[i] || 0)) }; }); S.steep = steep; u.gusts.value = clamp(0.35 + wind * 0.05, 0.4, 0.85);
    for (let i = 0; i < MOST; i++) { const v = V.table[i], ago = 0.55 * Math.sqrt(V.length / 20); D[i].set(v.k * v.d, Math.cos(v.w * ago), Math.sin(v.w * ago), (v.k * v.a) ** 2 / 2); }
    if (swell) u.breaks.value = 3.1 - 0.9 * Math.sqrt(white) - 0.2 * Math.max(0, white - 0.9);
    if (swell) swell.set(V.ocean, { breaks: u.breaks.value, high: u.high.value, white: u.foam.value });
    if (E.wind) { E.wind.x = Math.sin(dir); E.wind.z = Math.cos(dir); }
  };
  S.tick = (dt) => { S.clock += dt; if (swell) S.waves.ocean.ahead(S.clock); if (wakes) { const b = Math.floor(S.clock / TICK + 1e-6); if (b !== beat) { beat = b; wakes.step(TICK); } } };
  S.now = () => S.clock - (E.alpha == null || E.paused ? 0 : (1 - E.alpha) * E.P.STEP);      // the moment that is drawn lies between the last two steps, like everything that moves
  S.heightAt = (x, z) => (S.off.includes('waves') ? level : S.waves.heightAt(x, z, S.now()));      // (as it is drawn: for the camera, and for what lies on it to be looked at)
  S.update = () => {
    // (wanted only while the engine hands that eye a list of its own, render/see.js: with every kind of culling switched off it has none to give)
    const glassy = glassNow() && S.show.reflections && (!E.tech || (E.tech.on('reflections') && E.tech.on('mirror'))) && (!E.see || E.see.on); if (glassy && !S.glass) { S.glass = kit.glass = createMirror(E); if (E.see) E.see.mirror = S.glass; }
    const off = PARTS.filter((id) => !S.show[id] || (E.tech && !E.tech.on(id))).join(); if (off !== S.off || glassy !== S.glassy) { S.glassy = glassy; S.off = off; envs.length = 0; for (const k of ['fine', 'plain']) { made[k]?.dispose(); made[k] = null; } S.wall?.forget(); }
    if (!glassy && S.glass) { if (E.see?.mirror === S.glass) E.see.mirror = null; S.glass.dispose(); S.glass = kit.glass = null; }      // (its picture is let go of with the shader that read it)
    const t = S.now(); S.waves.write(t, A, B); if (cheap) { const up = off.includes('waves') ? 0 : 1; u.raise.value = S.waves.raise * up; if (!up) for (let i = 0; i < MOST; i++) A[i].w = B[i].z = 0; } u.time.value = t % 7200; u.env.value = scene.environmentIntensity; u.haze.value = E.look.fog;
    if (swell) { camera.updateMatrixWorld(); swell.update(t, eye.setFromMatrixPosition(camera.matrixWorld)); }
    kit.wakes?.update(clamp(t / TICK - beat, 0, 1));
    if (T.stream) { u.flow.value.set(0, (t * T.stream) % 9000); u.still.value = 0; }      // a river goes down its valley, and carries its ripples and its foam along
    if (T.sea && sky.hazeBand && !E.rig) {      // out at the horizon the sea has gone over to the haze altogether, so the foot of the sky must be of the haze's colour too, however thin the haze
      const f = E.look.fog || 0, k = clamp(f / 0.0025, 0, 1), s = k * k * (3 - 2 * k), gone = 1 - Math.exp(-((f * camera.far) ** 2)), want = s > 1e-4 ? Math.max(1, gone / s) : 1; if (Math.abs(sky.hazeBand.value - want) > 0.02 * want) { sky.hazeBand.value = want; sky.remakeEnv?.(); }
    }
    S.layers.forEach((l, i) => { RIP[i].set(l.x, l.z, 1 / l.L, (t * l.pace / l.L) % 1); AMP[i].set(l.amp, i * 0.37, 0, 0); });
    if (cheap) { S.wall?.update(t, 'plain', off); return; } own?.light?.(!E.tech || E.tech.on('hillshade') ? sky.dir : null);      // (maps that came with the ground are seen to by the ground)
    if (scene.environment && scene.environment !== S.envTexture) { S.envTexture = scene.environment; for (const n of envs) n.value = scene.environment; }
    const want = fineNow() ? 'fine' : 'plain'; if (scene.environment && !made[want]) made[want] = material(want === 'fine', S.glassy ? S.off : S.off + ',mirror'); S.mesh.visible = !!made[want]; S.mirrors = false; if (!S.mesh.visible) return; S.mesh.material = made[want]; lay(); S.wall?.update(t, want, S.off);
    S.mirrors = glassy && want === 'fine' && count > 0;      // (the engine draws the mirrored picture while this says so: there is water in view, and it looks things up in it)
  };
  S.dispose = () => { gone = true; if (S.glass) { if (E.see?.mirror === S.glass) E.see.mirror = null; S.glass.dispose(); S.glass = kit.glass = null; } S.mirrors = false; S.wall?.dispose(); swell?.dispose(); kit.wakes?.dispose(); if (blew) Object.assign(E.wind, blew); if (sky.hazeBand && sky.hazeBand.value !== 1) { sky.hazeBand.value = 1; sky.remakeEnv?.(); } world.remove(S.mesh); geo.dispose(); o.sheet?.dispose(); own?.dispose(); if (made.fine) letGo(); made.fine?.dispose(); made.plain?.dispose(); sheet?.dispose(); };
  S.set(settings); return S;
}

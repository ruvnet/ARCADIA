// The Arcadia runtime. One object owns the renderer, the physics, the assets, input and the loop; a game is what it is told to do.
//
//   const E = await createEngine({ canvas });
//   await E.assets.loadManifest('assets/manifest.json'); await E.assets.preload();
//   E.flatGround({ size: 120 });                       // something to stand on
//   const crate = E.spawn('crate', { pos: [0, 2, 0] }); // a model with its body: it falls, lands, can be struck and picked
//   E.onFixed((dt) => { ... }); E.onUpdate((dt) => { ... }); E.onDraw((dt) => { ... });
//   E.start();
//
// Drawing is three.js (render/): its WebGPU renderer where the browser has WebGPU, WebGL 2 where it has not; physically based
// materials, a sky that lights the world, and a frame finished by quality tier (render/pipeline.js). The mesh builder, the people
// and their clips are Kawabe's (mesh.js, figure/). Time runs in fixed physics steps (1/60 s) and what is drawn is blended between
// the last two, so motion stays smooth at any frame rate.
import { M, rng, clamp, lerp, sstep, vnoise, yawQuat, nlerp } from './math.js';
import { MB, VERT, setDetail, buildTuft } from './mesh.js';
import { terrainSteps, vistaSteps, waterMesh } from './terrain.js';
import { atOnce } from './steps.js';
import { THREE, TSL } from './render/lib.js';
import { fromMB, fromPack, fromBuilt, toLinear } from './render/geometry.js';
import { createShared, createMaterials, noise } from './render/materials.js';
import { createSky } from './render/sky.js';
import { createClouds } from './render/clouds.js';
import { createPipeline, TIERS, VIEWS } from './render/pipeline.js';
import { createGovernor } from './render/governor.js';
import { createSets } from './render/set.js';
import { createLearned } from './render/learned.js';
import { createLamps } from './render/lamps.js';
import { createParticles } from './render/particles.js';
import { createCrowd } from './render/crowd.js';
import { createCars } from './render/car.js';
import { createFields } from './field/draw.js';
import { createLod } from './render/lod.js';
import { clothColor } from './figure/cloth.js';
import { createUnderfoot } from './render/underfoot.js';
import { createSoftly } from './render/softly.js';
import { createSkids } from './render/skids.js';
import { treeDef } from './grow/kinds.js';
import { createSofts } from './render/soft.js';
import { createBuildings } from './build/draw.js';
import { createSwitches, REBUILDS } from './techniques.js';
import { createWear } from './render/wear.js';
import { createSeeing } from './render/see.js';
import { createHeroes } from './figure/rigged.js';
import { createPeople } from './figure/persons.js';
import { createLifelike } from './figure/lifelike.js';
import { createAfar } from './figure/afar.js';
import { createCompiled } from './render/compiled.js';
import { createAnimals } from './animal/animals.js';
import { createAssets } from './assets.js';
import { createPhysics } from './physics.js';
import { createChoice } from './physics-choice.js';
import { createInput } from './input.js';
import { carvingGround } from './land/ground.js';
import { createSea } from './land/water.js';
import { createBelow } from './deep/below.js';
import { createStrikes } from './land/strikes.js';
import { hasWaves } from './land/waves.js';
import { letGo } from './render/behind.js';
import { createPress } from './grass/press.js';

const TSLpass = TSL.pass;
const norm = (v) => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

export async function createEngine(opts = {}) {
  const canvas = opts.canvas;
  const LOW = opts.low ?? (matchMedia('(pointer: coarse)').matches || Math.min(innerWidth, innerHeight) < 700);      // lighter settings on phones and small screens
  // A software WebGPU adapter is several times slower than the same machine's software WebGL 2 (measured here: five times, on the
  // yard and on the alley alike). So where the only WebGPU on offer is drawn by the processor, WebGL 2 is used instead. (Left
  // alone when opts.soft is given by hand: then whoever asks decides the backend too.)
  const SOFT_NAME = /swiftshader|llvmpipe|softpipe|software|basic render|\bwarp\b/i;
  let viaGL = !!opts.forceWebGL;
  if (!viaGL && opts.soft === undefined && typeof navigator !== 'undefined' && navigator.gpu) {
    try { const a = await navigator.gpu.requestAdapter({ powerPreference: 'high-performance' }), i = a ? a.info || {} : null; if (a && (i.isFallbackAdapter === true || a.isFallbackAdapter === true || SOFT_NAME.test([i.vendor, i.architecture, i.device, i.description].join(' ')))) viaGL = true; }
    catch { /* no adapter to ask: three.js falls back by itself */ }
  }
  // How many pictures one surface may be made of. A graphics card has to allow 16; most allow more, and are asked for it, for carved land with blades of grass on it under clouds takes 17: on a card that
  // allows no more, the clouds then lay no shadow on such a world (may.cloudShade), nor do hills beyond the reach of the sun's own shadows (E.tight: land/ground.js, land/water.js). A surface that asks for too many is not drawn, and the whole picture with it.
  let room = 16; if (!viaGL && typeof navigator !== 'undefined' && navigator.gpu) { try { const a = await navigator.gpu.requestAdapter({ powerPreference: 'high-performance' }); room = Math.max(16, Math.min(32, a?.limits?.maxSampledTexturesPerShaderStage || 16)); } catch { room = 16; } } if (opts.room) room = opts.room;
  const renderer = new THREE.WebGPURenderer({ canvas, antialias: false, powerPreference: 'high-performance', forceWebGL: viaGL, ...(room > 16 ? { requiredLimits: { maxSampledTexturesPerShaderStage: room } } : {}) });
  try { await renderer.init(); } catch (e) { opts.onError?.('This browser could not start the renderer: ' + (e?.message || e)); throw e; }
  // Is the picture being drawn by the processor? A computer with no graphics card (or with it switched off) hands the browser a
  // software renderer, and there everything costs a hundred times what it does on a card. The page then runs its lightest tier
  // (SOFT, below: fewer pixels, no shadows, no grass, nothing after the lit scene but the film) and never asks for a new frame
  // before the last one is done. opts.soft says so by hand (true or false); left out, the renderer's own name decides.
  const drawnBy = (() => { try { const B = renderer.backend; if (B.device) { const i = B.device.adapterInfo || {}; return { name: [i.vendor, i.architecture, i.device, i.description].filter(Boolean).join(' '), fallback: i.isFallbackAdapter === true }; }
    const gl = B.gl, x = gl && gl.getExtension('WEBGL_debug_renderer_info'); return { name: x ? String(gl.getParameter(x.UNMASKED_RENDERER_WEBGL)) : '', fallback: false }; } catch { return { name: '', fallback: false }; } })();
  const SOFT = opts.soft ?? (drawnBy.fallback || SOFT_NAME.test(drawnBy.name));
  setDetail(SOFT ? 0.35 : LOW ? 0.55 : 1);
  renderer.toneMapping = THREE.NeutralToneMapping; renderer.toneMappingExposure = opts.exposure ?? 1; renderer.setClearColor(0x000000, 0);
  renderer.shadowMap.enabled = !SOFT; renderer.shadowMap.type = THREE.PCFShadowMap;      // (no shadows on a processor: each is the whole scene drawn again)
  const scene = new THREE.Scene(), overlay = new THREE.Scene(), camera = new THREE.PerspectiveCamera(34, 1, 0.1, 900);
  camera.layers.enable(3);      // layer 3: in the picture but not in the pass that measures it (render/blades.js)
  const world = new THREE.Group(), stage = new THREE.Group(); world.name = 'world'; stage.name = 'stage'; stage.visible = false; scene.add(world, stage);      // everything of the world document; and the bench a model or a character is worked on
  noise.looked = !SOFT && (LOW || !renderer.backend.isWebGPUBackend);      // (before any surface is made)
  const U = createShared(), mats = createMaterials(U, { cheap: SOFT }), tier = TIERS.includes(opts.quality) && (opts.quality === 'minimal' || (renderer.backend.isWebGPUBackend && !SOFT)) ? opts.quality : SOFT ? 'minimal' : !renderer.backend.isWebGPUBackend || LOW ? 'low' : 'medium';      // (the WebGL 2 fallback runs low at most: ADR-001; a processor runs minimal unless told otherwise by hand afterwards)
  const casters = new Set();
  const sky = createSky(renderer, scene, U, { casters, cheap: SOFT, few: LOW, low: noise.looked, shadowSize: SOFT ? 512 : LOW ? 1024 : 2048, envSize: SOFT ? 32 : LOW ? 64 : 128, cascades: opts.cascades ?? (tier === 'high' || tier === 'ultra' ? 3 : 0) });      // which way shadows are made is settled here, for the life of the page
  const tech = createSwitches(opts.off || []);      // each technique of the picture with a switch (techniques.js)
  const pipe = createPipeline(renderer, scene, camera, overlay, { tier, tech, steady: U.steady });
  let P = await createPhysics(opts.physics);      // (Rapier; a world may ask for the other: E.physics)
  const texture = (bitmap, srgb) => { const t = new THREE.Texture(bitmap); t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.flipY = false; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = LOW ? 2 : 8; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.needsUpdate = true; return t; };
  const assets = createAssets({ texture, material: (m, tex) => mats.model(m, tex), mesh: fromPack }, { base: opts.base, patience: opts.patience, cheap: SOFT, most: SOFT || LOW ? 1024 : 0 });
  const input = createInput(canvas, opts.input);

  let built = false;      // something was made or taken away in the frame being drawn (the governor does not time such a frame)
  const E = { tight: room <= 16 && !viaGL,
    P, assets, input, M, MB, LOW, SOFT, drawnBy: drawnBy.name, canvas, version: '0.2.0', three: { THREE, renderer, scene, world, stage, overlay, camera, mats, sky, pipe, U, casters },
    backend: renderer.backend.isWebGPUBackend ? 'webgpu' : 'webgl2',
    time: 0, frameMs: 16, paused: false, hour: opts.hour ?? 10.4, hourTarget: null,
    cam: { tx: 0, ty: 1, tz: 0, yaw: 0.6, pitch: 0.6, dist: 9, fov: 34 * Math.PI / 180 },
    wind: { x: 0.84, z: 0.54, power: 0.35 },      // where the wind blows to (a unit, on the ground) and how hard it pushes what hangs loose on a figure
    look: { dof: 1.0, bloom: 0.55, fog: 0.0058, sway: 1, twos: false, shadowReach: null, blossom: 1, autumn: 0, snow: 0,
      air: null, cloud: null, beyond: null,      // (the world's own air and its clouds, as settings, or null; what the land is like beyond its edge: { color, floor, rim, wet })
      mist: 0, mistTop: 3, mistBase: 0, mistWide: 5.3, mistDrift: 0, ranges: 0, sunHaze: 0, hazeLight: 1, ink: 0, line: 1, band: 0, bands: 5, paint: 0, halftone: 0, paper: 0, shafts: 0, fogMax: 1, tone: 'neutral', exposure: 1, envGain: 1, keyGain: 1, lampGain: 1, nights: 0, focus: null, grade: null },      // (the second line: what a world lit as a set was baked can also ask for)
    rig: null, fixedCam: null, far: 900,                      // a set's own light in place of the clock; a camera held where it is put ({ eye, target, fov in degrees }); how far the camera sees
    may: { get air() { return tech.on('air'); }, get clouds() { return tech.on('clouds'); }, get cloudShade() { return tech.on('cloudshade') && !(room <= 16 && !viaGL && E.terrain?.eroded); } },       // what of the sky may be drawn: false shows the picture (and what it costs) without it from the next frame on. The world keeps its settings, and cloudAt its answer
    hero: null, lamp: null, lampCol: null,                    // set by a game: [x, y, z, r] of who the camera follows; a carried light
    entities: [], statics: [], stats: { tris: 0, models: 0, bodies: 0, awake: 0 }, night: 0,
  };

  // whatever is still there when the physics changes over gets a body in the new one
  E.physics = createChoice(P, (next) => { P = E.P = next; for (const e of E.entities) { const t = e.pos; e.body = P.body(e.def, { pos: [t.x, t.y, t.z], quat: e.quat, fixed: e.fixed, sensor: !e.solid, sleeping: true, owner: e, scale: e.scale }); } });
  E.softs = createSofts(E);      // cloth and soft balls (render/soft.js)
  E.lamps = createLamps(E, scene); E.learned = createLearned(E, scene);      // (the light a world has learnt: light/learn.js)
  E.parts = createParticles(E);      // smoke, rain, sparks: nothing is made until a world has some
  tech.uses('air', () => !!E.look.air); tech.uses('clouds', () => !!E.look.cloud); tech.uses('cloudshade', () => (E.look.cloud?.shadow || 0) > 0);
  E.skids = createSkids(E, world);
  E.underfoot = createUnderfoot(E, world); tech.uses('contact', () => E.underfoot.on && E.underfoot.count > 0);      // the dark under what stands on something, where the picture has no ambient occlusion (render/underfoot.js)
  E.buildings = createBuildings(E);      // houses raised by rules, at three levels (build/draw.js)
  E.tech = tech; E.see = createSeeing(E); for (const [id, f] of Object.entries(E.see.uses)) tech.uses(id, f); tech.listen((id) => { E.wake?.(); E.see.shade.again(); if (REBUILDS.has(id)) pipe.rebuild(); });
  E.softly = createSoftly(E, world, mats); tech.uses('softground', () => E.softly.on);      // snow, sand, clay and mud that give way underfoot (render/softly.js)
  E.world3 = world; E.cars = createCars(E, { mats, lit: (m, cast) => lit(m, cast), cheap: SOFT }); E.fields = createFields(E, { mats, U, lit: (m, cast) => lit(m, cast), cheap: SOFT }); E.crowd = createCrowd(E); tech.uses('instances', () => E.crowd.known.size > 0); E.lod = createLod(E); E.afar = createAfar(E); E.compiled = createCompiled(renderer); tech.uses('lod', () => E.crowd.known.size > 0 || E.afar.stats.people > 0);      // many of the same in one go (render/crowd.js): every thing's picture, once it has one, is drawn there
  { const L = () => E.look, fine = () => pipe.tier !== 'minimal', set = () => E.entities.find((e) => e.set)?.set;      // which of them this world is using, for the list a person sees
    for (const [id, f] of Object.entries({ shadows: () => !SOFT, ao: () => pipe.tier !== 'minimal' && pipe.tier !== 'low', ibl: () => !SOFT, lamps: () => E.lamps.wanted > 0 || !!set()?.lamps.length, shafts: () => (pipe.tier === 'high' || pipe.tier === 'ultra') && (L().shafts || 0) > 0,
      fog: () => (L().fog || 0) > 0.0002 || (L().mist || 0) > 0, wind: () => (L().sway || 0) > 0, grass: () => !!grass || !!E.meadow?.on, grooming: () => !!E.meadow?.on && !!E.meadow.map && !E.meadow.map.empty, trodden: () => !!E.meadow?.on, farGrass: () => !!E.meadow?.on, bloom: () => fine() && (L().bloom || 0) > 0, dof: () => (pipe.tier === 'high' || pipe.tier === 'ultra') && (L().dof || 0) > 0.02,
      fractal: () => !!E.grove?.trees.size, colonize: () => !!E.grove?.trees.size, blossoms: () => !!E.grove?.trees.size, cutout: () => !!E.grove?.trees.size, translucency: () => !!E.grove?.trees.size,
      motion: () => fine() && (L().motion || 0) > 0.01, grade: () => { const g = L().grade; return !!L().table || !!g && (Math.abs(g.contrast - 1) > 0.004 || Math.abs(g.saturation - 1) > 0.004 || g.balance.some((v) => Math.abs(v - 1) > 0.004)); }, lens: () => fine() && ((L().grade?.vignette || 0) > 0.01 || (L().grade?.grain || 0) > 0.001),
      breakers: () => !!E.sea?.wall, seafoam: () => !!E.sea?.wall, mirror: () => !!E.sea?.mirrors, wetband: () => U.waterY.value > -900, strike: () => E.strikes.stats.rocks > 0, particles: () => E.parts.used(), softparticles: () => E.parts.usedSoft(), spray: () => E.parts.usedTag('spray'), fallmist: () => E.parts.usedTag('mist'), petals: () => E.parts.usedTag('petals') || !!E.grove?.petals.flows.size, weather: () => E.parts.weather.length > 0, creatures: () => E.herds > 0, particlewater: () => E.tanks > 0, flow: () => E.flows > 0 })) tech.uses(id, f);
    for (const [id, f] of Object.entries(E.buildings.uses)) tech.uses(id, f); }
  E.sets = createSets(E, { base: opts.base, forms: opts.forms, basis: opts.basis, patience: opts.patience });
  E.heroes = createHeroes(E, { base: opts.base, forms: opts.forms, patience: opts.patience });      // figures that arrive as rigged files (figure/rigged.js)
  E.people = createPeople(E, { base: opts.base, patience: opts.patience, texture });      // people who arrive as a surface on Arcadia's own skeleton (figure/persons.js)
  E.lifelike = createLifelike(E, { base: opts.base, patience: opts.patience, texture, small: SOFT || LOW, fine: SOFT ? 2 : LOW ? 1 : 0, plain: (opts.off || []).includes('kawabe') });      // and those shaped by sliders from the Kawabe page's open body (figure/lifelike.js): fetched when a world first has one
  E.surfaces = createWear(E, { base: opts.base, patience: opts.patience });      // what things are made of, where that is a surface of the library or a material of the world (render/wear.js)
  // Grass as blades (grass/meadow.js), fetched when a world first asks for it (look.grass); and where grass is trodden: whoever has feet hands in E.press.step(x, z, radius, depth, dx, dz)
  E.press = createPress(LOW ? { n: 128, span: 32 } : {}); E.meadow = null; let meadow = null;
  E.levelEye = null;      // (for the tour that looks for jumps, tests/browser/tour.mjs: how fine things are drawn goes by how far they are from here, while the picture stays where it is)
  E.withMeadow = () => (meadow ||= import('./grass/meadow.js').then((m) => (E.meadow = m.createMeadow(E))));
  E.base = opts.base || '';
  E.animals = createAnimals(E, { base: opts.base, patience: opts.patience, texture });      // animals on four legs (animal/animals.js)
  E.place = null;      // the set this world stands in, if it does (scene.js): whoever walks there asks it for the ground underfoot and the light in mid-air
  E.groundAt = (x, y, z) => { const S = E.place; if (!S?.heightAt) return y; const p = S.object?.parent?.position; return S.heightAt(x - (p?.x || 0), z - (p?.z || 0)) + (p?.y || 0); };

  // ------------------------------------------------------------------ things
  let nextId = 1;
  const lit = (mesh, cast = true) => { mesh.castShadow = cast; mesh.receiveShadow = true; return mesh; };
  const still = (o) => { o.matrixAutoUpdate = false; o.updateMatrix(); return o; };
  // Every thing in the world is an entity: something drawn, with a body. A body is 'dynamic' (it falls and can be pushed), 'fixed'
  // (solid, never moves) or 'none' (nothing collides with it, but a ray still finds it, so it can be picked). (loose: it is held still
  // only while the world is being edited: a boat at its mooring is no rock.)
  const entity = (kind, def, o) => {
    const p = o.pos || [0, 0, 0], q = o.quat || yawQuat(o.yaw || 0), s = o.scale || 1, body = o.body || (o.fixed ? 'fixed' : 'dynamic');
    const e = { id: nextId++, kind, def, name: o.name || def.label || kind, node: new THREE.Group(), parts: null, mesh: null, mode: 0, tris: 0, scale: s, tint: null, hidden: false, noShadow: !!o.noShadow, fixed: body !== 'dynamic', loose: !!o.loose, solid: body !== 'none', dirty: true, awake: true, rev: 0,
      pos: { x: p[0], y: p[1], z: p[2] }, quat: { x: q.x, y: q.y, z: q.z, w: q.w }, ppos: { x: p[0], y: p[1], z: p[2] }, pquat: { x: q.x, y: q.y, z: q.z, w: q.w }, data: o.data || null };
    e.node.matrixAutoUpdate = false; world.add(e.node);
    e.body = P.body(def, { pos: p, quat: q, fixed: e.fixed, sensor: !e.solid, sleeping: o.sleeping, owner: e, scale: s });
    E.entities.push(e); return e;
  };
  const tintVec = (rgba) => (rgba ? new THREE.Vector4(toLinear(rgba[0]), toLinear(rgba[1]), toLinear(rgba[2]), rgba[3] ?? 1) : null);
  const applyTint = (e) => { const t = tintVec(e.tint); e.node.traverse((c) => { if (c.isMesh && c !== e.xnode) c.userData.tint = t; }); };
  // the colour a model's paint is in (manifest: paint, tools/pipeline/paint.py); its own colour, or none given: as it was made
  const applyPaint = (e, own) => { const p = e.paint, was = own && clothColor(own), v = p && was && !p.every((q, i) => Math.abs(q - was[i]) < 0.004) ? new THREE.Vector4(toLinear(p[0]), toLinear(p[1]), toLinear(p[2]), 1) : null; e.painted = !!v; for (const c of e.node.children) if (c.isMesh) c.userData.cloth = v; };
  // a model from the manifest. o: { pos, yaw | quat, scale, body | fixed, sleeping, name, data, paint [r, g, b] }
  E.spawn = (kind, o = {}) => {
    const def = o.def || assets.def(kind); if (!def) throw new Error('no such asset: ' + kind);      // (o.def: its entry as somebody has changed it, a car that is driven for one)
    const e = entity(kind, def, o); e.paint = o.paint || null;
    assets.model(assets.file(def)).then((m) => { if (!E.entities.includes(e)) return; for (const p of m.parts) { const part = lit(new THREE.Mesh(p.mesh, p.mat), !e.noShadow); if (p.at) { part.position.fromArray(p.at); part.rotation.order = 'YXZ'; part.name = p.name; (e.moving ||= {})[p.name] = part; } e.node.add(part); } e.parts = m.parts; e.tris = m.tris; e.dirty = true; if (e.tint) applyTint(e); if (def.paint && e.paint) applyPaint(e, def.paint); E.crowd.add(e); });
    return e;
  };
  // a made thing: a mesh built in code (see kit.js) with the description the physics needs. made: { mesh, def, mode }; o as for spawn, and wear: the surface it is made of (render/wear.js dress)
  E.make = (made, o = {}) => { E.stir?.(); built = true;
    if (made.build) return E.buildings.make(entity(o.kind || 'made', made.def, o), made.build);
    if (made.field) return E.fields.make(entity(o.kind || 'made', made.def, o), made);      // (a shape written as maths: field/draw.js)
    if (made.moving) return E.cars.dress(entity(o.kind || 'made', made.def, o), made);      // (a car of a circuit's garage: render/car.js)
    const e = entity(o.kind || 'made', made.def, o), mode = made.mode || 0, plant = made.leaf || /^(plant|nature):/.test(e.kind);      // (leaf: thin things seen from both sides)
    e.mesh = lit(new THREE.Mesh(o.wear || made.soft ? fromMB(made.mesh) : E.crowd.shape(made.mesh), mode === 3 ? mats.decal : plant ? mats.leaf : mats.kit), mode !== 3 && !e.noShadow); e.mode = mode; e.tris = made.mesh.count / 3; e.node.add(e.mesh); if (made.soft) E.softs.wear(e, made.soft); else if (!o.wear || !E.surfaces.dress(e, o.wear)) E.crowd.add(e); return e;      // (what wears a surface begins on its picture at a place of its own, so it is drawn by itself; and so is what bends)
  };
  // a model made in the studio. b: what model/build.js built ({ mesh, def }); o as for spawn, and model: its document, for what its shapes are made of
  E.makeBuilt = (b, o = {}) => {
    const e = entity(o.kind || 'model', b.def, o);
    let g = builtGeometry.get(b); if (!g) builtGeometry.set(b, g = fromBuilt(b.mesh));      // everything made from one model shares its geometry
    e.mesh = lit(new THREE.Mesh(g, mats.sculpt), !e.noShadow); e.shared = true; e.tris = b.mesh.index.length / 3; e.node.add(e.mesh); if (o.model) { e.worn = E.surfaces.dressModel(b, o.model, e.mesh, e.scale); if (e.worn) e.node.add(...e.worn); } if (!e.worn) E.crowd.add(e); return e;
  };
  const builtGeometry = new WeakMap();
  // Grown trees (render/grown.js). What is given is what each is grown from: list: [{ doc (arcadia.tree/1, made whole), pos, yaw, scale, tint, shed }], its places
  // told from where the thing itself stands (one tree: at [0, 0, 0]). Its body is a thing's like any other; what is seen of it is drawn with all the other
  // trees, and comes when it has grown. The part of the engine that draws trees is fetched when a world first has one. def: what physics is told
  E.grove = null; let grove = null;
  E.withGrove = () => (grove ||= import('./render/grown.js').then((m) => { E.grove = m.createGrove(E); tech.listen((id) => { if (id === 'fractal' || id === 'colonize') E.grove.regrow(); }); return E.grove; }));
  E.standing = async () => { if (grove) await (await grove).standing(); };      // (something stands wherever there is a tree: the grown one, or for now its picture)
  E.grow = (list, o = {}) => { const e = entity(o.kind || 'tree', o.def || treeDef(list[0].doc, list[0].scale), o); e.shared = true; e.parts = []; return E.growOn(e, list, o.scale || 1); };
  // ...and trees that belong to a thing which has something else to show as well (a belt of trees with its stones: grow/instead.js)
  E.growOn = (e, list, size = 1) => {
    const own = e.trees = [], before = e.onRemove;
    const put = (t, T) => { const q = e.quat, p = t.pos || [0, 0, 0], y = yawQuat((t.yaw || 0) * Math.PI / 180), tx = 2 * (q.y * p[2] - q.z * p[1]), ty = 2 * (q.z * p[0] - q.x * p[2]), tz = 2 * (q.x * p[1] - q.y * p[0]);
      const at = [e.pos.x + p[0] + q.w * tx + q.y * tz - q.z * ty, e.pos.y + p[1] + q.w * ty + q.z * tx - q.x * tz, e.pos.z + p[2] + q.w * tz + q.x * ty - q.y * tx], quat = { x: q.w * y.x + q.x * y.w + q.y * y.z - q.z * y.y, y: q.w * y.y - q.x * y.z + q.y * y.w + q.z * y.x, z: q.w * y.z + q.x * y.y - q.y * y.x + q.z * y.w, w: q.w * y.w - q.x * y.x - q.y * y.y - q.z * y.z };
      if (T) T.move(at, quat); else return { doc: t.doc, pos: at, quat, scale: (t.scale ?? 1) * size, tint: t.tint, shed: t.shed || 0 }; };
    E.withGrove().then((G) => { if (!E.entities.includes(e)) return; for (const t of list) { const T = G.add(put(t)); T.of = e; own.push(T); } e.planted = true; E.onPlanted?.(e); });
    e.replant = () => own.forEach((T, i) => put(list[i], T)); e.onRemove = () => { for (const T of own) T.remove(); before?.(); }; return e;
  };
  // a baked set (render/set.js), already loaded: a place built and lit beforehand. It stands still, and once: its meshes are the set's own.
  E.spawnSet = (name, o = {}) => {
    const S = E.sets.get(name); if (!S) throw new Error('set not loaded: ' + name); if (S.object.parent) throw new Error(`the set "${name}" is already in this world`);
    const e = entity('set:' + name, S.def, { ...o, body: 'fixed' }); e.node.add(S.object); e.set = S; e.parts = []; e.tris = S.tris; e.shared = true; e.live = E.sets.attach(S, e.node);
    e.onRemove = () => { e.node.remove(S.object); e.live.dispose(); };
    return e;
  };
  E.remove = (e) => { const i = E.entities.indexOf(e); if (i < 0) return; E.entities.splice(i, 1); e.gone = true; E.wake?.(); built = true; e.onRemove?.(); E.crowd.drop(e); P.remove(e.body); world.remove(e.node); E.surfaces.leave(e); if (!e.shared) E.crowd.unshape(e.mesh?.geometry); e.xnode?.geometry.dispose(); };
  E.clear = () => { for (const e of E.entities.slice()) E.remove(e); };
  E.tint = (e, rgba) => { e.tint = rgba; applyTint(e); };
  // move a body somewhere else, at rest
  E.teleport = (e, pos, quat) => {
    e.body.setTranslation({ x: pos[0], y: pos[1], z: pos[2] }, true); if (quat) e.body.setRotation(quat, true);
    e.body.setLinvel({ x: 0, y: 0, z: 0 }, true); e.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
    Object.assign(e.pos, { x: pos[0], y: pos[1], z: pos[2] }); Object.assign(e.ppos, e.pos); if (quat) { Object.assign(e.quat, quat); Object.assign(e.pquat, quat); } e.dirty = true;
  };
  // put away for a while (out), or fetched back: it keeps its place and its state, and has neither a picture nor a body meanwhile (engine/stream.js)
  E.park = (e, out) => { if (!!e.parked === !!out) return; e.parked = !!out; if (out) { E.crowd.drop(e); world.remove(e.node); } else { world.add(e.node); E.crowd.add(e); e.dirty = true; } e.body.setEnabled(!out); if (!out && e.body.isDynamic()) e.body.sleep(); };
  // water with a shape of its own: data is an MB mesh, level, at the height the water stands
  E.addWater = (data) => { const m = still(new THREE.Mesh(fromMB(data), E.three.water ||= mats.water())); m.receiveShadow = true; m.renderOrder = 5; world.add(m); return m; };
  E.removeWater = (m) => { world.remove(m); m.geometry.dispose(); };
  // a vertex-coloured mesh built with MB (terrain, scenery, structures). o: { mode (3 = it lies on the ground), noShadow, leaf }
  E.addMesh = (data, o = {}) => {
    const mesh = still(lit(new THREE.Mesh(fromMB(data), o.mode === 3 ? mats.ground : o.leaf === false ? mats.kit : mats.leaf), o.mode !== 3 && !o.noShadow)); world.add(mesh);
    const s = { mesh, get visible() { return mesh.visible; }, set visible(v) { mesh.visible = v; if (s.water) s.water.visible = v; if (s.vista) s.vista.visible = v; } };
    E.statics.push(s); return s;
  };
  E.removeMesh = (s) => { const i = E.statics.indexOf(s); if (i >= 0) E.statics.splice(i, 1); world.remove(s.mesh); s.mesh.geometry.dispose(); if (s.body) P.remove(s.body); if (s.water) { world.remove(s.water); s.water.geometry.dispose(); letGo(); } if (s.vista) { world.remove(s.vista); s.vista.geometry.dispose(); } if (s.own) { s.own.dispose(); E.land = null; } if (s.sea) { s.sea.dispose(); E.sea = null; E.strikes.forget(); } };
  // a level floor: a grid coloured by col(x, z) -> [r, g, b], drawn as ground, with a slab under it to stand on
  E.flatGround = (o = {}) => {
    const size = o.size || 120, cell = o.cell || 2, h = size / 2, col = o.color || (() => [0.42, 0.50, 0.26]), mb = new MB();
    for (let z = -h; z < h; z += cell) for (let x = -h; x < h; x += cell) {
      const a = [x, 0, z], b = [x, 0, z + cell], c = [x + cell, 0, z + cell], d = [x + cell, 0, z];
      mb.tri(a, b, c, [col(a[0], a[2]), col(b[0], b[2]), col(c[0], c[2])]); mb.tri(a, c, d, [col(a[0], a[2]), col(c[0], c[2]), col(d[0], d[2])]);
    }
    // beyond the floor the land carries on to the horizon in the floor's own colour: a world with an edge looks like a table
    const far = 1400, e = col(h, h), apron = [[-far, -far, far, -h], [-far, h, far, far], [-far, -h, -h, h], [h, -h, far, h]];
    for (const [x0, z0, x1, z1] of apron) { const n = 6, dx = (x1 - x0) / n, dz = (z1 - z0) / n; for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const a = [x0 + i * dx, 0, z0 + j * dz], b = [a[0], 0, a[2] + dz], c = [a[0] + dx, 0, a[2] + dz], d = [a[0] + dx, 0, a[2]]; mb.tri(a, b, c, e); mb.tri(a, c, d, e); } }
    const s = E.addMesh(mb.finish(), { mode: 3 }); s.body = P.ground(h + 60, 0, o.friction ?? 0.9, { ground: true, name: 'Ground' }); E.terrain = null; E.waterY = -1000; return s;
  };
  // ground with a shape (terrain.js): the mesh that is drawn, the heightfield things stand on, and the water lying in it.
  // o: { terrain, color(x, z, h, ny) -> [r, g, b], friction, water (the world's water settings), kind, snow (land/ground.js) }
  // a world in which somebody can swim: what an eye under its water sees (deep/below.js). Asked for before the world's shaders are made; in any other world there is nothing of it
  E.below = null; E.swimmable = (on) => { if (!!E.below === !!on) return; if (on) E.below = sky.below = createBelow(E); else { E.below.dispose(); E.below = sky.below = null; } };
  E.land = null; E.sea = null;      // the ground when it is carved (land/ground.js), and the water when it has waves (land/water.js)
  E.strikes = createStrikes(E);      // white water where a swell runs against a rock (land/strikes.js)
  // (shapingGround: the same in small pieces, steps.js. Nothing is put into the world before all of it is made, so it can be left off anywhere)
  E.shapedGround = (o) => atOnce(E.shapingGround(o));
  E.shapingGround = function* (o) {
    const T = o.terrain, color = o.color || (() => [0.42, 0.50, 0.26]), G = T.eroded ? yield* carvingGround(E, T, o) : null, tm = G ? null : yield* terrainSteps(T, color), vm = G ? null : yield* vistaSteps(T, color); yield; const s = G ? carved(G) : E.addMesh(tm, { mode: 3 }); s.body = P.heightfield(T.field(), o.friction ?? 0.9, { ground: true, name: 'Ground' });
    E.fillWater(s, o);
    if (vm) { s.vista = still(lit(new THREE.Mesh(fromMB(vm), mats.ground), false)); world.add(s.vista); }      // the land beyond the edge: looked at, not stood on
    E.terrain = T; E.waterY = T.water ?? -1000; E.grove?.relay(); return s;
  };
  const carved = (G) => { E.land = G; const mesh = still(G.mesh); world.add(mesh); const s = { mesh, own: G, get visible() { return mesh.visible; }, set visible(v) { mesh.visible = v; if (s.water) s.water.visible = v; } }; E.statics.push(s); return s; };
  // the water lying in the ground s: a plain sheet, or one with waves on it where the world's water settings ask for them. What was there goes.
  E.fillWater = (s, o) => {
    const T = o.terrain; if (s.water) { world.remove(s.water); s.water.geometry.dispose(); s.water = null; letGo(); } if (s.sea) { s.sea.dispose(); s.sea = E.sea = null; E.strikes.forget(); } if (T.water == null) return; const waves = hasWaves(o.water) || !!o.breaks?.length;
    const wm = waves && !SOFT ? null : waterMesh(T); if (waves) { const c = o.color || (() => [0.42, 0.50, 0.26]); s.sea = E.sea = createSea(E, T, o.water, { breaks: o.breaks, maps: s.own?.maps, paint: (x, z, y, ny) => c(x, z, y, ny).map(toLinear), sheet: wm ? fromMB(wm) : null }); }
    else if (wm) { s.water = still(new THREE.Mesh(fromMB(wm), E.three.water ||= mats.water())); s.water.receiveShadow = true; s.water.renderOrder = 5; world.add(s.water); }
    s.own?.lapUp?.(waves ? o.water.height * 0.45 : 0);
  };
  // how high the ground is at a point (0 where it is flat)
  E.heightAt = (x, z) => (E.terrain ? E.terrain.heightAt(x, z) : 0);
  // grass: instances are x, y, z, height, yaw, seed, r, g, b (see scenery.js scatterGrass); drawn in one go
  let grass = null;
  E.grass = (data, count) => {
    if (grass) { world.remove(grass); grass.geometry.dispose(); grass.material.dispose(); grass = null; E.see.meadow(null); }
    if (!count) return;
    const tuft = buildTuft(), n = tuft.length / 6, pos = new Float32Array(n * 3), tl = new Float32Array(n * 3), inst = new Float32Array(count * 9); inst.set(data.subarray(0, count * 9));
    for (let i = 0; i < n; i++) { pos.set(tuft.subarray(i * 6, i * 6 + 3), i * 3); tl.set(tuft.subarray(i * 6 + 3, i * 6 + 6), i * 3); }
    for (let i = 0; i < count; i++) for (let c = 6; c < 9; c++) inst[i * 9 + c] = toLinear(inst[i * 9 + c]);
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('tl', new THREE.BufferAttribute(tl, 3)); g.instanceCount = count;
    grass = new THREE.Mesh(g, mats.grass(inst)); grass.count = count; grass.frustumCulled = false; grass.receiveShadow = true; grass.castShadow = false; world.add(grass); E.see.meadow(grass, inst, grass.material.inst);
  };
  // how much of the sun is covered by cloud at a point just now: 0 (none, or a world without clouds) to 1 (render/weather.js)
  E.cloudAt = (x, z) => (E.clouds?.on ? E.clouds.at(x, z, E.heightAt(x, z)) : 0);
  // how far the camera sees: as far as it is told to, and through clear air to the end of the land, from above it too
  { let far = E.far; Object.defineProperty(E, 'far', { set: (v) => { far = v; }, get: () => ((E.look.air && E.may.air) || (E.look.cloud && E.may.clouds) ? Math.max(far, 3200 + 1.3 * Math.max(0, camVectors().eye[1])) : far) }); }
  // something drawn over the picture in a flat colour: a handle, a guide. data: an MB mesh; rgba: its colour. Returns the mesh; move it as you like.
  E.overlayMesh = (data, rgba = [1, 1, 1, 1], order = 0) => { const m = new THREE.Mesh(fromMB(data), mats.overlay); m.userData.tint = tintVec(rgba); m.renderOrder = order; m.frustumCulled = false; m.visible = false; overlay.add(m); return m; };

  // something seen and not touched: a mesh in the world with no body (a bolt in flight). data: an MB mesh. Returns the mesh, hidden:
  // show it, move it, and take it away with E.unprop.
  E.prop = (data) => { const m = new THREE.Mesh(fromMB(data), mats.kit); m.castShadow = false; m.receiveShadow = false; m.frustumCulled = false; m.visible = false; world.add(m); return m; };
  E.unprop = (m) => { world.remove(m); m.geometry.dispose(); };
  // (the same of something built from a model, model/build.js: coloured and finished as its shapes say)
  E.propBuilt = (built) => { const m = new THREE.Mesh(fromBuilt(built.mesh), mats.sculpt); m.castShadow = false; m.receiveShadow = false; m.frustumCulled = false; m.visible = false; world.add(m); return m; };

  // ------------------------------------------------------------------ the bench
  // Where one thing is worked on by itself (a model in the modeler, a character in the designer): the world steps aside, a plain
  // floor takes its place, and whatever is put on E.three.stage is all there is. E.bench(true | false).
  const floor = (() => {
    const mb = new MB(), n = 48, R = 30; for (let i = 0; i < n; i++) { const a0 = i / n * 6.2832, a1 = (i + 1) / n * 6.2832; mb.tri([0, 0, 0], [Math.sin(a0) * R, 0, Math.cos(a0) * R], [Math.sin(a1) * R, 0, Math.cos(a1) * R], [0.36, 0.37, 0.36]); }
    const m = lit(new THREE.Mesh(fromMB(mb.finish()), mats.bench), false); m.name = 'bench floor'; stage.add(m); return m;
  })();
  E.bench = (on) => { on = !!on; world.visible = !on; stage.visible = on; E.benched = on; };
  // A picture of one thing by itself, for a shelf tile: object is any three.js object (it is not moved or changed).
  // o: { size (pixels, 256), yaw, pitch (radians), background [r, g, b], focus: { center [x, y, z], radius } to look at a part }.
  // Returns a JPEG data URL. The picture is drawn at its own size whatever the view's size is: the thing into a wide-range
  // target, then that through the same tone curve as the view into bytes.
  let snap = null;
  // the same of a model by the name of its file
  E.modelPicture = async (file) => { const m = await assets.model(file), g = new THREE.Group(); for (const p of m.parts) g.add(new THREE.Mesh(p.mesh, p.mat)); return E.snapshot(g); };
  E.snapshot = async (object, o = {}) => {
    const size = o.size || 256;
    if (!snap) {
      const sc = new THREE.Scene(), cam = new THREE.PerspectiveCamera(30, 1, 0.01, 500), key = new THREE.DirectionalLight(0xfff4e6, 3.0), fill = new THREE.HemisphereLight(0xdfe8ff, 0x8a8478, 0.9);
      key.position.set(2.2, 4, 3); sc.add(key, fill); const mat = new THREE.NodeMaterial(), src = TSL.texture(new THREE.Texture());
      mat.fragmentNode = TSL.renderOutput(src, THREE.NeutralToneMapping, THREE.SRGBColorSpace); mat.depthTest = false; mat.depthWrite = false;
      snap = { sc, cam, src, quad: new THREE.QuadMesh(mat), holder: new THREE.Group(), hdr: null, rt: null, cv: document.createElement('canvas') }; sc.add(snap.holder);
    }
    const { sc, cam, holder } = snap, bg = o.background || [0.80, 0.78, 0.73]; sc.background = new THREE.Color(bg[0], bg[1], bg[2]); sc.environment = scene.environment; sc.environmentIntensity = 0.6;
    const copy = object.clone(); copy.position.set(0, 0, 0); copy.quaternion.identity(); copy.updateMatrixWorld(true); holder.add(copy);
    const box = new THREE.Box3().setFromObject(copy), c = o.focus ? new THREE.Vector3(...o.focus.center) : box.getCenter(new THREE.Vector3()), r = Math.max(0.02, o.focus ? o.focus.radius : box.getSize(new THREE.Vector3()).length() / 2), yaw = o.yaw ?? 0.65, pitch = o.pitch ?? 0.38, d = r / Math.sin(cam.fov * Math.PI / 360) * 1.02;
    cam.position.set(c.x + Math.sin(yaw) * Math.cos(pitch) * d, c.y + Math.sin(pitch) * d, c.z + Math.cos(yaw) * Math.cos(pitch) * d); cam.near = d / 50; cam.far = d * 4; cam.lookAt(c); cam.updateProjectionMatrix(); cam.updateMatrixWorld();
    if (!snap.rt || snap.rt.width !== size) { snap.rt?.dispose(); snap.hdr?.dispose(); snap.hdr = new THREE.RenderTarget(size, size, { type: THREE.HalfFloatType, samples: 4 }); snap.rt = new THREE.RenderTarget(size, size, { type: THREE.UnsignedByteType }); snap.src.value = snap.hdr.texture; }
    const was = renderer.toneMappingExposure; renderer.toneMappingExposure = 1;
    try { renderer.setRenderTarget(snap.hdr); renderer.render(sc, cam); renderer.setRenderTarget(snap.rt); snap.quad.render(renderer); } finally { renderer.setRenderTarget(null); renderer.toneMappingExposure = was; holder.remove(copy); }
    const px = await renderer.readRenderTargetPixelsAsync(snap.rt, 0, 0, size, size), cv = snap.cv; cv.width = cv.height = size;
    const x = cv.getContext('2d'), im = x.createImageData(size, size), row = size * 4;
    if (E.backend === 'webgl2') for (let y = 0; y < size; y++) im.data.set(px.subarray((size - 1 - y) * row, (size - y) * row), y * row); else im.data.set(px.subarray(0, im.data.length));
    x.putImageData(im, 0, 0); return cv.toDataURL('image/jpeg', 0.86);
  };

  // ------------------------------------------------------------------ what physics sees
  // E.xray = true draws every body's colliders over its model: the hulls are read back from the physics world itself.
  const shapes = new Map(), HUE = [[0.25, 0.85, 0.95], [0.98, 0.66, 0.22], [0.60, 0.92, 0.40], [0.96, 0.45, 0.62], [0.68, 0.60, 0.98], [0.98, 0.88, 0.34]];
  function colliderGeometry(e) {
    const key = e.kind + '@' + e.scale; if (!e.mesh && shapes.has(key)) return shapes.get(key);
    const mb = new MB(), c = e.def.collider || { type: 'box', half: e.def.size.map(v => v / 2) }, s = e.scale; let k = 0;
    // a triangle of a convex shape, wound so that it faces away from the shape's middle g
    const face = (a, b, d, g, hue) => {
      const n = cross([b[0] - a[0], b[1] - a[1], b[2] - a[2]], [d[0] - a[0], d[1] - a[1], d[2] - a[2]]);
      if (n[0] * (a[0] - g[0]) + n[1] * (a[1] - g[1]) + n[2] * (a[2] - g[2]) >= 0) mb.tri(a, b, d, hue); else mb.tri(a, d, b, hue);
    };
    const one = (c) => {
    if (c.type === 'multi') { for (const part of c.parts) one(part); }
    else if (c.type === 'cylinder') {
      const n = 20, g = c.center.map(v => v * s), r = c.radius * s, hh = c.halfHeight * s;
      const at = (u, v, w) => c.axis === 'x' ? [g[0] + w, g[1] + u, g[2] + v] : c.axis === 'z' ? [g[0] + u, g[1] + v, g[2] + w] : [g[0] + u, g[1] + w, g[2] + v];
      for (let i = 0; i < n; i++) {
        const a0 = i / n * 6.2832, a1 = (i + 1) / n * 6.2832, p0 = at(Math.cos(a0) * r, Math.sin(a0) * r, -hh), p1 = at(Math.cos(a1) * r, Math.sin(a1) * r, -hh), q0 = at(Math.cos(a0) * r, Math.sin(a0) * r, hh), q1 = at(Math.cos(a1) * r, Math.sin(a1) * r, hh);
        face(p0, p1, q1, g, HUE[0]); face(p0, q1, q0, g, HUE[0]); face(at(0, 0, hh), q0, q1, g, HUE[1]); face(at(0, 0, -hh), p1, p0, g, HUE[1]);
      }
    } else if (c.type === 'ball') { mb.ball(c.center[0] * s, c.center[1] * s, c.center[2] * s, c.radius * s, c.radius * s, c.radius * s, HUE[0], 0, 8, 14); }
    else if (c.type === 'box') { const g = c.center || [0, c.half[1], 0]; mb.box(g[0] * s, g[1] * s, g[2] * s, c.half[0] * 2 * s, c.half[1] * 2 * s, c.half[2] * 2 * s, HUE[0]); }
    else if (c.type === 'hulls') for (const col of e.body.colliders_) {
      const V = col.vertices(), I = col.indices(), hue = HUE[k++ % HUE.length]; if (!V || !I) continue;
      const g = [0, 0, 0], nv = V.length / 3; for (let i = 0; i < nv; i++) { g[0] += V[i * 3] / nv; g[1] += V[i * 3 + 1] / nv; g[2] += V[i * 3 + 2] / nv; }
      const pt = (i) => [V[i * 3], V[i * 3 + 1], V[i * 3 + 2]];
      for (let i = 0; i < I.length; i += 3) face(pt(I[i]), pt(I[i + 1]), pt(I[i + 2]), g, hue);
    }
    };
    one(c);
    const geo = fromMB(mb.finish()); if (!e.mesh) shapes.set(key, geo); return geo;
  }
  E.xray = false; let xrayWas = false;
  function syncXray() {
    if (!E.xray && !xrayWas) return; xrayWas = E.xray;
    for (const e of E.entities) {
      if (E.xray && !e.xnode && (e.parts || e.mesh)) { e.xnode = new THREE.Mesh(colliderGeometry(e), mats.xray); e.xnode.renderOrder = 8; e.xnode.scale.setScalar(1 / e.scale); e.node.add(e.xnode); }      // the collider is already at the thing's size
      if (e.xnode) e.xnode.visible = E.xray;
    }
  }

  // ------------------------------------------------------------------ camera (Kawabe's: a target, a distance, a yaw and a pitch)
  function camVectors() {
    if (E.riding) { const v = E.riding(); if (v) return v; }      // (from inside a car, or a post beside the road: race/show.js, race/film.js)
    if (E.fixedCam) return { eye: [...E.fixedCam.eye], target: [...E.fixedCam.target] };
    const cam = E.cam, cp = Math.cos(cam.pitch), sp = Math.sin(cam.pitch);
    const eye = [cam.tx + Math.sin(cam.yaw) * cp * cam.dist, cam.ty + sp * cam.dist, cam.tz + Math.cos(cam.yaw) * cp * cam.dist];
    if (E.terrain) eye[1] = Math.max(eye[1], E.terrain.heightAt(eye[0], eye[2]) + 0.45, E.mayDive || E.dived ? -1e9 : (E.sea ? E.sea.heightAt(eye[0], eye[2]) + 0.15 : E.terrain.land === 'landscape' ? E.terrain.waterAt(eye[0], eye[2]) ?? -1e9 : E.waterY) + 0.3);      // the camera stays above the hills and the water
    return { eye, target: [cam.tx, cam.ty, cam.tz] };
  }
  // Has the camera come right up against somebody who stands at x, y, z? Their body would fill the picture: they are not drawn while it is there.
  E.crowds = (x, y, z, tall = 1.75, r = 0.6) => { const { eye } = camVectors(); return Math.hypot(eye[0] - x, eye[2] - z) < r && eye[1] > y - 0.2 && eye[1] < y + tall + 0.3; };
  const fovNow = () => (E.fixedCam?.fov ? E.fixedCam.fov * Math.PI / 180 : E.cam.fov);
  E.viewNow = () => ({ ...camVectors(), fov: fovNow() * 180 / Math.PI });      // the view as it is: { eye, target, fov in degrees }, as fixedCam takes it
  let VP = M.ident();
  E.project = (p) => {
    const x = VP[0] * p[0] + VP[4] * p[1] + VP[8] * p[2] + VP[12], y = VP[1] * p[0] + VP[5] * p[1] + VP[9] * p[2] + VP[13], w = VP[3] * p[0] + VP[7] * p[1] + VP[11] * p[2] + VP[15];
    if (w <= 0.01) return null;
    return [(x / w * 0.5 + 0.5) * canvas.clientWidth, (1 - (y / w * 0.5 + 0.5)) * canvas.clientHeight, w];
  };
  // the ray under a point of the canvas (CSS pixels), and what it meets first
  E.rayAt = (px, py) => {
    const W = canvas.clientWidth, H = Math.max(1, canvas.clientHeight), th = Math.tan(fovNow() / 2), nx = (px / W * 2 - 1) * th * W / H, ny = (1 - py / H * 2) * th;
    const { eye, target } = camVectors(), f = norm([target[0] - eye[0], target[1] - eye[1], target[2] - eye[2]]), r = norm(cross(f, [0, 1, 0])), u = cross(r, f);
    return { origin: eye, dir: norm([f[0] + r[0] * nx + u[0] * ny, f[1] + r[1] * nx + u[1] * ny, f[2] + r[2] * nx + u[2] * ny]) };
  };
  E.pick = (px, py, exclude) => { const r = E.rayAt(px, py); return P.ray(r.origin, r.dir, 600, exclude); };

  // ------------------------------------------------------------------ the loop
  const fixed = [], update = [], draw = [];
  E.onFixed = (f) => { fixed.push(f); return E; }; E.onUpdate = (f) => { update.push(f); return E; }; E.onDraw = (f) => { draw.push(f); return E; };

  function stepPhysics() {
    for (const e of E.entities) {
      if (e.fixed) continue;
      e.awake = !e.body.isSleeping();
      if (e.awake) { const a = e.ppos, b = e.pos, c = e.pquat, d = e.quat; a.x = b.x; a.y = b.y; a.z = b.z; c.x = d.x; c.y = d.y; c.z = d.z; c.w = d.w; }
    }
    E.sea?.tick(P.STEP); for (const f of fixed) f(P.STEP);
    P.step();
    let awake = 0;
    for (const e of E.entities) {
      if (e.fixed) continue;
      const now = !e.body.isSleeping();
      if (now || e.awake) { const t = e.body.translation(), r = e.body.rotation(); e.pos.x = t.x; e.pos.y = t.y; e.pos.z = t.z; e.quat.x = r.x; e.quat.y = r.y; e.quat.z = r.z; e.quat.w = r.w; e.dirty = true; if (!e.awake) { Object.assign(e.ppos, e.pos); Object.assign(e.pquat, e.quat); } }
      if (now) awake++;
      if (e.pos.y < -40 && E.rescue !== false) E.teleport(e, [(Math.random() - 0.5) * 4, 6, (Math.random() - 0.5) * 4]);       // whatever leaves the world comes back (a game decides for itself: E.rescue = false)
    }
    E.stats.awake = awake;
  }
  function sync(alpha) {
    let tris = 0, models = 0;
    for (const e of E.entities) {
      const n = e.node, away = e.hidden || (E.crowd.holds(e) && !E.xray && !e.hung);      // (hung: something of its own hangs on it that is not drawn with its kin, a sail)
      if (n.visible === away) n.visible = !away;      // (its picture is drawn with those of its kin; what physics sees is drawn over it here)
      if (!e.hidden && (e.parts || e.mesh)) { tris += e.tris; models++; }
      if (!e.dirty) continue;
      if (e.fixed || e.body.isSleeping()) { n.position.set(e.pos.x, e.pos.y, e.pos.z); n.quaternion.set(e.quat.x, e.quat.y, e.quat.z, e.quat.w); e.dirty = false; }
      else { const q = nlerp(e.pquat, e.quat, alpha); n.position.set(lerp(e.ppos.x, e.pos.x, alpha), lerp(e.ppos.y, e.pos.y, alpha), lerp(e.ppos.z, e.pos.z, alpha)); n.quaternion.set(q.x, q.y, q.z, q.w); }
      n.scale.setScalar(e.scale); n.updateMatrix(); e.rev++; e.replant?.();
    }
    E.stats.tris = tris; E.stats.models = models; E.stats.bodies = E.entities.length;
  }

  let tableKey = '';      // which grade the table on the graphics card is
  // the size of the picture follows the canvas; how many pixels it is drawn with is the governor's business (below)
  let dprNow = 0, sizeW = 0, sizeH = 0;
  function fit() {
    const R = E.reel, w = R ? R.w : Math.max(1, canvas.clientWidth), h = R ? R.h : Math.max(1, canvas.clientHeight);      // (E.reel: a film is being drawn, in a size of its own)
    if (!R && w > 8 && h > 8) gov.size(w, h);      // (a processor is given a number of pixels it can fill, whatever the size of the window)
    const d = R ? 1 : SOFT ? gov.ratio() : Math.min(gov.cap, window.devicePixelRatio || 1);
    if (w === sizeW && h === sizeH && d === dprNow) return; sizeW = w; sizeH = h; dprNow = d;
    renderer.setPixelRatio(d); renderer.setSize(w, h, false); camera.aspect = w / h;
  }

  let dry = false; const UP = [0, 1, 0];
  function render(alpha, dt) {
    // clouds with depth (render/clouds.js): made when a world first asks for them; how much of the sky they shut off is the sky's business
    if (E.look.cloud && !E.clouds) E.clouds = createClouds(renderer, { numbers: SOFT, wake: () => E.wake() }); const clouds = E.clouds; sky.may = E.may; if (clouds) { clouds.set(E.rig ? null : E.look.cloud, dt); sky.shut = clouds.shut; sky.come = clouds.come; sky.ceiling = clouds.settings; sky.gone = clouds.on ? clouds.haze : 0; sky.clouds = SOFT ? null : clouds; sky.flat = pipe.tier === 'minimal'; }
    E.alpha = alpha; fit(); sync(alpha); E.softs.frame(alpha); syncXray(); E.surfaces.keep();
    const cam = E.cam, { eye, target, up = UP } = camVectors(), asp = E.reel ? E.reel.w / E.reel.h : canvas.clientWidth / Math.max(1, canvas.clientHeight), near = Math.max(E.nearMin ?? 0.06, cam.dist * 0.02), late = clouds?.on ? clouds.haze - (E.look.cloud?.fog || 0) : 0, L = tech.on('fog') ? (late ? { ...E.look, fog: Math.max(0, E.look.fog + late) } : E.look) : { ...E.look, fog: 0, mist: 0 };      // (late: the fog that comes with rain and snow comes and goes with their clouds)
    const fov = fovNow();
    // held in the hand: the camera is never quite still. Slow drifts of a fraction of a degree, and a quicker tremor ten times as small; more of it while it follows somebody who runs
    if ((L.hand || 0) > 0.01 && !E.steadyHand) { const t = E.time, h = L.hand, w = (a, b, c) => Math.sin(t * a + c) * 0.6 + Math.sin(t * b + c * 1.7) * 0.4, d = Math.hypot(target[0] - eye[0], target[1] - eye[1], target[2] - eye[2]) || 1, k = h * d * 0.012, q = h * d * 0.0011; target[0] += w(0.71, 1.63, 0) * k + w(7.3, 11.9, 2) * q; target[1] += w(0.83, 1.37, 4) * k * 0.7 + w(8.9, 12.7, 1) * q; target[2] += w(0.67, 1.51, 2) * k; eye[1] += w(0.53, 1.13, 3) * h * 0.012; }
    VP = M.mul(M.persp(fov, asp, near, E.far), M.lookAt(eye, target, up));
    camera.fov = fov * 180 / Math.PI; camera.near = near; camera.far = E.far; camera.updateProjectionMatrix(); camera.position.set(eye[0], eye[1], eye[2]); camera.up.set(up[0], up[1], up[2]); camera.lookAt(target[0], target[1], target[2]); camera.updateMatrixWorld();
    sky.far = E.far; sky.eye = eye; sky.viewer = camera; sky.update(E.hour, target, L.shadowReach ?? clamp((cam.full || cam.dist) * 1.25 + 2.5, 6, 62), L, E.rig); if (!tech.on('ibl')) scene.environmentIntensity = 0; sky.shade(tech.on('shadows') ? 1 : 0); E.night = sky.night; E.learned.update(sky, L.learned ?? 1); E.lamps.update(E.hero || target, E.paused ? 0 : dt, sky.night); sky.setLamp(E.lamp, E.lampCol || [0, 0, 0]); renderer.toneMappingExposure = (opts.exposure ?? 1) * sky.exposure * (L.exposure ?? 1);
    // sets: their lanterns follow whoever is being followed, and their stored light is weighed as the light is now
    for (const e of E.entities) {
      if (!e.set) continue; const R = e.set.rig, s = e.set.surf.rig; if (!R) continue;
      const lampNow = { lampColor: R.lampColor, candela: tech.on('lamps') ? R.candela * L.lampGain : 0, halo: Math.min(1.5, L.fog * 12 + L.mist * 22) }; e.live.update(E.hero || target, E.paused ? 0 : dt, lampNow);
      e.set.grass?.update([eye[0] - e.pos.x, eye[1] - e.pos.y, eye[2] - e.pos.z]);
      s.sky.value = tech.on('ibl') ? R.envIntensity * L.envGain : 0; s.key.value.set(R.sunColor[0], R.sunColor[1], R.sunColor[2]).multiplyScalar(R.sunIntensity * L.keyGain); s.lamp.value.set(R.lampColor[0], R.lampColor[1], R.lampColor[2]).multiplyScalar(lampNow.candela); s.far.value = e.live.gate;
    }
    pipe.setTone(L.tone); if (L.grade) { pipe.set(L.grade); const T = L.table; if ((T?.key || '') !== tableKey) { tableKey = T?.key || ''; pipe.setTable(T ? T.make() : null); } }
    // shafts of the set's key light in the mist: once its shadow has been drawn, on the tiers that march it (render/pipeline.js)
    { const K = sky.sun, on = !!E.rig && tech.on('shafts') && (L.shafts || 0) > 0 && K?.visible && K.intensity > 0 && !!K.shadow?.map?.depthTexture; pipe.setShafts(on ? K : null); if (on) pipe.set({ shafts: L.shafts, shaftColor: [K.color.r * K.intensity * 0.44, K.color.g * K.intensity * 0.44, K.color.b * K.intensity * 0.44] }); }
    // the tracing (a world's creative style: render/styles.js). Grass is left out of what is measured while there is ink, so no blade is outlined
    { const ink = L.ink || 0, traced = Math.max(ink, L.band || 0, L.paint || 0, L.halftone || 0, L.paper || 0) > 0.01; pipe.setTrace(traced, ink > 0.01); if (grass) { grass.layers.set(ink > 0.01 ? 3 : 0); grass.visible = tech.on('grass'); }
      if (traced) pipe.set({ paint: L.paint || 0, band: L.band || 0, bands: L.bands || 5, ink, line: L.line ?? 1, halftone: L.halftone || 0, paper: L.paper || 0, near: camera.near, far: camera.far }); }
    U.time.value = E.time; U.wind.value = tech.on('wind') ? L.sway : 0; U.dusk.value = sky.dusk; U.night.value = sky.night; U.autumn.value = L.autumn; U.snow.value = L.snow; U.living.value = L.living || 0; U.blossom.value = L.blossom; U.reach.value = !tech.on('wetband') ? 0 : E.sea ? 0.05 + (E.sea.waves.plain || E.sea.waves).crest * 0.7 : 0.06; U.waterY.value = E.waterY ?? -1000; U.sunDir.value.set(sky.dir[0], sky.dir[1], sky.dir[2]); U.sunColor.value.copy(sky.sun.color).multiplyScalar(sky.sun.intensity);
    // (whoever chooses by where things are seen from goes by the view that is held, while one is: render/see.js freeze)
    const by = E.see?.frozen || camera, from = by === camera ? E.levelEye || eye : by.position.toArray();
    E.land?.light?.(sky.dir); E.sea?.update();
    if (E.below) { const lv = E.waterY ?? -1e9, under = (E.dived || !!E.fixedCam) && eye[1] < lv, sc = U.sunColor.value, w = E.waterLook || {}; E.below.set({ on: under, level: lv, colour: w.colour, clear: w.clear, day: Math.min(1.25, 0.05 + 0.20 * (1 - sky.night) + 0.28 * (sc.r * 0.3 + sc.g * 0.6 + sc.b * 0.1)) }); for (const s of E.statics) { if (s.sea?.mesh && under) s.sea.mesh.visible = false; if (s.water) s.water.visible = !under; } } if (E.meadow?.on) E.meadow.update(from, E.paused ? 0 : dt, by);
    const h = E.hero; U.hero.value.set(h ? h[0] : 0, h ? h[1] : 0, h ? h[2] : 0, h ? 1 : 0); U.eye.value.set(eye[0], eye[1], eye[2]);
    // (by now the sky has said what light the clouds stand in, or that none are to be drawn; what glows with the sun behind it, a blade of grass, glows less in their shade)
    if (clouds?.on) clouds.update({ time: E.time, key: sky.dir, ...sky.cloudLight }); { const C = !SOFT && clouds?.on && sky.cloudLight; pipe.setClouds(C ? clouds : null, sky.distance, sky.sun, C && C.shade > 0); if (C) U.sunColor.value.multiplyScalar(1 - clouds.at(target[0], target[2], target[1]) * C.shade); }
    pipe.set({ bloom: L.bloom * 0.5 + 0.2 * sky.dusk, dof: L.dof * 0.6, focus: L.focus ?? cam.dist, range: (L.focus ?? cam.dist) * 0.55 + 1.5, time: E.time });
    if (E.grove && world.visible) E.grove.update(from, E.paused ? 0 : dt, by);      // grown trees: which are near, which far
    E.underfoot.on = (pipe.tier === 'low' || pipe.tier === 'minimal') && tech.on('contact') && !E.below?.on; for (const f of draw) f(dt); E.underfoot.step(); E.skids.step();
    if (dt > 0 && !E.paused) { E.strikes.step(dt); E.parts.step(dt); } E.parts.draw(); pipe.setSpecks(E.parts.used() && tech.on('particles') ? E.parts : null);
    E.buildings.update(eye, fov, E.paused);
    let any = false; for (const o of overlay.children) if (o.visible) { any = true; break; }
    pipe.setOverlay(any || !!E.overlayHold);      // (overlayHold: a game whose marks come and go many times a second keeps the pass, rather than have the picture rebuilt each time)
    if (E.blind) return;      // time passes and everything moves, but no picture is made: for checks that walk a long way on a machine that draws slowly
    // motion blur: the shutter stays open for up to a thirtieth of a second, whatever the frame rate, so what is seen of a frame's movement is the more the quicker the frames come
    const blur = (L.motion || 0) > 0.01 && E.motion !== false && tech.on('motion'); pipe.setMotion(blur); pipe.setGlass((L.lens || 0) > 0.01 && tech.on('lens')); pipe.set({ glass: L.lens || 0, halo: L.halation || 0, rods: Math.min(1, (L.nights || 0) * sky.night) }); E.cars.look(L); E.fields.update(eye); E.lod.update(); E.crowd.update(camera); E.afar.update(E.crowd.views[0]);
    E.see.begin(E.paused ? 0 : dt);      // what of all this can be seen, and which shadows must be drawn again (render/see.js)
    if (dry) return;      // (E.prepare)
    if (E.sea?.mirrors && E.see.on) E.sea.glass.draw(E.sea.level, E.sea.waves.crest); else E.sea?.glass?.rest();      // what stands above the water, as the water mirrors it (render/mirror.js)
    pipe.render(blur ? { shutter: E.shutter ?? (L.shutter && !E.paused && dt > 0 ? Math.min(2.5, L.motion / 30 / dt) : 0), hero: h ? Math.hypot(h[0] - eye[0], h[1] + 1 - eye[1], h[2] - eye[2]) : 0 } : null);
  }

  let last = performance.now(), acc = 0, errors = 0, run = 0, idle = false;      // (idle: this frame was spaced out on purpose, see 'a still picture sharpens')
  // Holding the frame rate: when frames run long the picture is drawn with fewer pixels, and with more again once there is room.
  const dpr0 = Math.min(opts.dprCap ?? (LOW ? 1.5 : 2), window.devicePixelRatio || 1);        // what is actually being drawn: a cap above the screen's own ratio changes nothing
  // (what counts as a long frame and as a quick one: a card is held to the screen's own pace, a processor to a dozen frames a second)
  // (what is drawn with, frame by frame, is decided in render/governor.js, which is fed how long each frame took)
  const gov = createGovernor({ soft: SOFT, low: LOW, dpr: dpr0, auto: !opts.quality, tier, webgpu: !!renderer.backend.isWebGPUBackend, pixels: opts.softPixels, size: opts.softSize });
  if (SOFT) canvas.style.imageRendering = 'pixelated';      // a processor's pixels are whole ones, shown with hard edges: big square pixels look meant, a blur looks broken
  // E.onEase({ tier, why }) is told when the governor changes the tier: why is 'slow' (given up), 'pace' or 'back' (given back), 'room' (tried higher)
  E.onEase = null;
  function govern(dt) {
    if (opts.fixedQuality || dt <= 0 || document.hidden) return;
    const did = gov.feed(dt); if (did) { E.tier = did.tier; try { E.onEase?.(did); } catch (e) { console.error(e); } }
  }
  E.quality = gov;
  // which tier the picture is finished at: 'low' | 'medium' | 'high' | 'ultra' (render/pipeline.js)
  // (the WebGL 2 fallback always runs low: ADR-001)
  Object.defineProperty(E, 'tier', { get: () => pipe.tier, set: (t) => { pipe.setTier(t === 'minimal' ? t : E.backend === 'webgl2' ? 'low' : t); gov.tier = pipe.tier; } });
  // the quality as a person chooses it: a tier, which then stays, or 'auto', which starts at what suits the device and lets the governor move it
  E.setQuality = (v) => { const auto = !TIERS.includes(v); E.tier = auto ? (SOFT ? 'minimal' : LOW || E.backend === 'webgl2' ? 'low' : 'medium') : v; gov.auto = auto && !SOFT; gov.trial = gov.probe = null; return E.tier; };
  // what is looked at: the finished picture, or one thing about it ('clay' form and light without colour, 'wireframe', 'normals', 'ao', 'overdraw')
  Object.defineProperty(E, 'view', { get: () => pipe.view, set: (v) => { pipe.setView(VIEWS.includes(v) ? v : 'final'); U.clay.value = pipe.view === 'clay' ? 1 : 0; } });
  function tick(now) {
    let dt = Math.max(0, Math.min(SOFT ? 0.25 : 0.1, (now - last) / 1000)); last = now; if (E.slow) { E.slow.t -= dt; if (E.slow.t <= 0) E.slow = null; else if (!E.paused) dt *= E.slow.k; }      // (an instant in which time runs slow: play/balance.js asks for it)

    if (!idle) E.frameMs += (dt * 1000 - E.frameMs) * 0.05;
    if (E.hourTarget != null) { let dh = ((E.hourTarget - E.hour) % 24 + 36) % 24 - 12; E.hour = (E.hour + dh * Math.min(1, dt * 1.6) + 24) % 24; if (Math.abs(dh) < 0.01) E.hourTarget = null; }
    if (!E.paused) {
      E.time += dt; acc += dt; let n = 0;
      while (acc >= P.STEP && n++ < (SOFT ? 15 : 4)) { stepPhysics(); acc -= P.STEP; }      // (on a processor a frame is long: the world is stepped as often as it takes to keep the game at its own speed)
      if (acc > P.STEP) acc = 0;                               // a long stall is dropped, not replayed
    }
    for (const f of update) f(dt);
    render(E.paused ? 1 : acc / P.STEP, dt); E.compiled.step(); if (E.onShown) E.onShown(dt);
  }
  // When the graphics card lets go of the page (what a phone short of memory does), nothing more can be drawn, and three.js stops
  // without a word. E.lost: null | { api, message, reason }; E.onLost(info) is called once, and the loop ends.
  E.lost = null; E.onLost = null; E.frames = 0; E.failed = '';      // frames: pictures finished; failed: what went wrong, while the loop keeps failing

  { const lost0 = renderer.onDeviceLost;
    renderer.onDeviceLost = (info) => { lost0.call(renderer, info); if (E.lost) return; E.lost = { api: String(info?.api || ''), message: String(info?.message || ''), reason: String(info?.reason || '') }; try { E.onLost?.(E.lost); } catch (e) { console.error(e); } }; }
  // On a processor a frame can take longer than the screen waits for it. Asked for regardless, frames pile up unseen and the page
  // falls seconds behind the hands on it. So there the next frame is not begun until the renderer says the last one is done.
  let busy = false;
  const settled = () => { const B = renderer.backend; if (B.device) return B.device.queue.onSubmittedWorkDone();
    const gl = B.gl, s = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); gl.flush();      // WebGL 2: a fence after everything asked for, looked at until it has been passed
    return new Promise((done) => { const look = () => { if (gl.clientWaitSync(s, 0, 0) === gl.TIMEOUT_EXPIRED) setTimeout(look, 2); else { gl.deleteSync(s); done(); } }; look(); }); };
  E.settled = settled;
  // Has the card drawn what it was given? A page can go on asking for pictures while the card, or the process that speaks to it, has
  // died without a word: a phone does this. So a mark is put after the last picture, and looked at until it has been passed.
  //   E.shown    pictures the card is known to have finished
  //   E.pulse()  look now (the guard asks once a second); finds out, too, when the context is gone and nobody has said so
  let mark = null; E.shown = 0;
  E.pulse = () => {
    const B = renderer.backend, gl = B.gl; if (E.lost) return E.shown;
    if (gl) {
      if (gl.isContextLost()) { renderer.onDeviceLost({ api: 'WebGL', message: 'it was gone, and nothing had said so', reason: 'unsaid' }); return E.shown; }
      if (mark && gl.getSyncParameter(mark.s, gl.SYNC_STATUS) === gl.SIGNALED) { gl.deleteSync(mark.s); E.shown = mark.at; mark = null; }
      if (!mark && E.frames > E.shown) { const s = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); if (s) { gl.flush(); mark = { s, at: E.frames }; } }
    } else if (B.device && !mark && E.frames > E.shown) {
      const m = mark = { at: E.frames }, done = (n) => { if (mark === m) { E.shown = n; mark = null; } }; B.device.queue.onSubmittedWorkDone().then(() => done(m.at), () => done(E.shown));
    }
    return E.shown;
  };
  // On a processor a still picture sharpens. While anything is happening (a game being played, the view being turned, something
  // being dragged) the picture is drawn coarse and quick. Once nothing has happened for half a second it is drawn again with
  // every pixel, however long that takes, and after that only looked after now and then.
  //   E.stir()   something is happening, and will go on happening for a moment: draw coarse and quick
  //   E.wake()   something has changed once (a number typed, a button pressed): draw one picture now, as sharp as the last
  // A phone takes the same signs another way: with nothing happening it draws every other frame, which is half the heat and half
  // the battery for a picture in which only the grass moves. (A desktop with a card draws every frame: it has the power to spare.)
  let stirred = performance.now(), viewWas = '', beat = 0;
  const eases = !opts.fixedQuality && (SOFT || LOW);
  E.stir = () => { stirred = performance.now(); };
  E.wake = () => { gov.at = 0; };
  if (eases) {
    const on = (k, f) => addEventListener(k, f, { passive: true, capture: true }), here = (e) => e.target === canvas, typing = (e) => /^(INPUT|TEXTAREA|SELECT)$/.test(e.target?.tagName || '');
    for (const k of ['pointerdown', 'pointerup', 'wheel', 'touchstart', 'touchmove']) on(k, (e) => (here(e) ? E.stir() : E.wake()));      // hands on the picture itself; hands on the panels round it
    on('pointermove', (e) => { if (e.buttons) E.stir(); });      // (anything dragged, wherever it was picked up: a model off the shelf is carried over the picture, a slider changes it as it goes)
    for (const k of ['keydown', 'keyup']) on(k, (e) => (typing(e) ? E.wake() : E.stir()));
    for (const k of ['input', 'change', 'click']) on(k, E.wake);
  }
  function frame(now) {
    if (E.lost) return;
    if (busy || E.hold) { requestAnimationFrame(frame); return; }      // (E.hold: somebody is drawing frames by hand, to time them)
    idle = false; gov.beats = (gov.beats || 0) + 1;      // (beats: times the screen offered a frame; drawn: frames drawn. A phone at rest draws half of what it is offered.)
    if (eases) {
      const c = E.cam, view = c.tx + ',' + c.ty + ',' + c.tz + ',' + c.yaw + ',' + c.pitch + ',' + c.dist; if (view !== viewWas || E.hourTarget != null) { viewWas = view; stirred = performance.now(); }      // (the view turning, or the hour being changed)
      const still = !E.blind && gov.hold == null && performance.now() - stirred > 500; if (still !== gov.still) { gov.still = still; gov.at = 0; }
      if (SOFT) { if (still && gov.at && now - gov.at < 800) { requestAnimationFrame(frame); return; } }      // a sharp picture that is up is redrawn only now and then
      else if (still) { idle = true; if (++beat & 1) { requestAnimationFrame(frame); return; } }                 // a phone at rest: every other frame
    }
    const began = performance.now(); built = false; gov.drawn = (gov.drawn || 0) + 1;
    try { const was = last; tick(now); E.see.spent(performance.now() - began); if (!idle && !SOFT) govern((now - was) / 1000); E.frames++; if (++run > 60) { errors = 0; E.failed = ''; } }      // (frames spaced out on purpose are not held against the pace; a processor is governed below, by what a frame cost)
    catch (e) { run = 0; E.failed = String(e?.message || e).slice(0, 200); if (errors++ < 5) console.error('frame error', e); if (errors === 3) opts.onError?.('The engine stopped drawing: ' + (e?.message || e)); }      // never fail silently
    if (SOFT && !E.blind) {
      busy = true; const sharp = gov.still;
      // (what a frame cost, start to finish, is what the governor is fed here: the time between frames is rounded up to the screen's
      // own beat, which hides whether a step coarser bought anything. A sharp picture that takes most of a second is drawn a size
      // coarser next time.)
      const free = () => { busy = false; gov.cost = performance.now() - began; if (sharp) { gov.at = performance.now(); if (gov.cost > 900 && gov.fine < gov.n) gov.fine++; } else if (!built) govern(gov.cost / 1000); };      // (a frame in which something was made or taken away is not timed: building is not the pace)
      try { settled().then(free, free); } catch { busy = false; }
    }
    requestAnimationFrame(frame);
  }
  E.start = () => { last = performance.now(); requestAnimationFrame(frame); return E; };
  // tests and tools: advance by hand, and read back what was drawn
  // (three.js draws each pass once for one number of the frame, and only its own animation loop moves that number on. Where something is
  // carried from frame to frame, on high and ultra, several frames drawn by hand have to be several frames for it too.)
  const turnPage = () => { if (E.tier === 'high' || E.tier === 'ultra') renderer._nodes?.nodeFrame?.update?.(); };
  E.advance = (seconds, dt = 1 / 60) => { let t = last; for (let s = 0; s < seconds; s += dt) { t += dt * 1000; if (!E.blind) turnPage(); tick(t); } };
  // Another world is about to be shown (scene.js S.begin): everything is set as for its first picture, and what that needs is compiled, a little at a time. tell(done, of)
  const asItStands = (f) => { const was = E.paused; E.paused = true; last = performance.now(); try { f(); } finally { E.paused = was; last = performance.now(); } };
  // ...but first, in small pieces, what of it would hold the page for long if it were made while that picture is drawn: houses are cut, the grass is laid. What it hands back is how far along it is, 0 to 1
  E.ahead = function* () {
    const { eye } = camVectors(), fov = fovNow(), B = E.buildings; if (B.any) { let most = 1; for (let i = 0; i < 6000; i++) { B.update(eye, fov, false, 12, true); const n = B.stats.waiting; if (!n) break; most = Math.max(most, n); yield 0.5 * (1 - n / (most + 1)); } }
    if (E.meadow?.on) for (const f of E.meadow.laying(eye)) yield 0.5 + 0.5 * f;
  };
  E.preparing = 0; E.prepare = async (tell) => { dry = true; try { asItStands(() => { turnPage(); tick(last); }); } finally { dry = false; } E.preparing++; try { await pipe.compile(tell); if (E.sea?.mirrors && E.see.on) await E.sea.glass.compile(E.sea.level, E.sea.waves.crest); } finally { E.preparing--; } E.compiled.keep(240); };      // (kept for a while: a list that is laid anew in the first pictures would take its shader with it)
  E.look1 = (dt = 0) => asItStands(() => { turnPage(); last -= dt * 1000; tick(last + dt * 1000); });      // one picture of the world as it stands (dt: seconds that have gone by for whoever moves by themselves between two pictures, as after E.simulate(dt); a tenth at most)
  // One picture of a film (engine/video/film.js): the world goes on by dt seconds, however long that takes to draw, in the size E.reel = { w, h } says. take(canvas) is called while the picture can still be
  // read from the canvas; what comes back is done when the card is. Between films E.hold keeps the page from drawing in between.   E.onShown(dt): called after every picture, filmed or not
  E.shoot = (dt, take) => { turnPage(); const was = E.onShown; E.onShown = (d) => { was?.(d); take?.(canvas); }; try { last = performance.now(); tick(last + dt * 1000); } finally { E.onShown = was; last = performance.now(); } return settled(); };
  // run the world forward without drawing it (tests, fast-forward): physics steps and per-frame logic only
  // (each: the per-frame logic only every so many steps, for whoever has a whole game to run through)
  E.simulate = (seconds, each = 1) => { const n = Math.round(seconds / P.STEP); for (let i = 0; i < n; i++) { E.time += P.STEP; stepPhysics(); if ((i + 1) % each) continue; E.alpha = 1; for (const f of update) f(P.STEP * each); } };
  // Draw one frame now and hand back a PNG data URL of it; the world does not move. The frame is drawn into a texture and read from
  // there: a canvas cannot be read back reliably once its frame has been shown. frames > 1 lets what builds up over time settle.
  let capRT = null; const cap2d = document.createElement('canvas');
  E.capture = async (frames = 1) => {
    const was = E.paused; E.paused = true; last = performance.now();
    try {
      for (let i = 1; i < frames; i++) { turnPage(); tick(last); }
      turnPage(); fit(); const w = canvas.width, h = canvas.height;
      if (!capRT || capRT.width !== w || capRT.height !== h) { capRT?.dispose(); capRT = new THREE.RenderTarget(w, h, { type: THREE.UnsignedByteType, depthBuffer: false }); }
      renderer.setRenderTarget(capRT); try { tick(last); } finally { renderer.setRenderTarget(null); }
      const px = await renderer.readRenderTargetPixelsAsync(capRT, 0, 0, w, h); cap2d.width = w; cap2d.height = h;
      const x = cap2d.getContext('2d'), im = x.createImageData(w, h), row = w * 4;
      if (E.backend === 'webgl2') for (let y = 0; y < h; y++) im.data.set(px.subarray((h - 1 - y) * row, (h - y) * row), y * row);      // WebGL hands rows back bottom first
      else im.data.set(px.subarray(0, im.data.length));
      x.putImageData(im, 0, 0);
      return cap2d.toDataURL('image/png');
    } finally { E.paused = was; }
  };
  E.setHour = (h, now) => { if (now) { E.hour = h; E.hourTarget = null; } else E.hourTarget = h; };
  return E;
}

export { M, MB, rng, clamp, lerp, sstep, vnoise, yawQuat, VERT, THREE };

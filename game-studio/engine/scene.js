// The scene: a world document made real in the engine, and kept in step with it.
// In 'edit' mode nothing falls: every body is held where the document says, a free camera circles what is being built, and a
// selected thing shows handles. In 'play' mode the same document is set running: bodies as they were declared, the wayfarer under
// the player's hands, the camera behind. Stopping play throws the run away and shows the document again, untouched.
//
//   const scene = createScene(E, store);          // store: see world.js. The scene listens to it and follows every change.
//   scene.load('edit');   scene.select(id);   scene.play();   scene.stop();
import { glowsOf } from './render/glows.js';
import { KIT, defaults, footprints, outside, spreadCtx } from './kit.js';
import { restAt } from './world.js';
import { MB } from './mesh.js';
import { skyLook, landEnds } from './render/skies.js';
import { M, eulerQuat, clamp, lerp, vnoise, rng } from './math.js';
import { scatterGrass } from './scenery.js';
import { createTerrain } from './terrain.js';
import { skinSize } from './land/ground.js';
import { atOnce } from './steps.js';
import { drivenDef, beastDef, steedOf } from './sim.js';
import { styleLook } from './render/styles.js';
import { amounts, plain, bake, unpackLut } from './render/grade.js';
import { hasWaves, isOpen } from './land/waves.js';
import { createFlyers } from './air/flyers.js';
import { createDivers } from './deep/divers.js';
import { createOthers } from './together/others.js';
import { createSnowriders } from './slope/riders.js';
import { surf, hasBreaks, hasSurfers, breaksFor, KIND, isBreak } from './surf/bring.js';
import { createRig } from './land/rigging.js';
import { createPhotoSky } from './render/photosky.js';
import { piecesOf } from './drape.js';
import { THING, thingDef, fileOf as thingFile, unpackThing } from './haven/thing.js';
import { floats } from './play/float.js';
import { levelAt } from './lands/afloat.js';
import { dress } from './figure/wayfarer.js';
import { createFigure } from './figure/figures.js';
import { createStanding, dressSteed } from './animal/figure.js';
import { createSteed } from './play/steed.js';
import { createSaddleView } from './animal/view.js';
import { createBoom } from './play/boom.js';
import { createRingWall } from './render/ringwall.js';
import { createBody } from './figure/body.js';
import { createDriver, sitsAt } from './figure/driver.js';
import { patchOf } from './render/patch.js';
import { createWalker } from './play/walker.js';
import { createGame } from './play/game.js';
import { pointedAt } from './play/pointed.js';
import { built, building, MODEL } from './models.js';
import { worn, MAT } from './material/material.js';
import { createLife } from './life.js';
import { createRacing } from './race/show.js';
import { createTurning } from './turning.js';
import { createPlot } from './render/plot.js';
import { troddenOf } from './land/trodden.js';
import { sourceOf, reland } from './sources.js';
import { createWoods } from './render/woods.js';
import { createWaters } from './render/waters.js';
import { drawnStream, centresOf } from './country.js';
import { createQuilt } from './render/quilt.js';
import { createGrove } from './render/grove.js';
import { createLawn } from './render/lawn.js';
import { toLinear } from './render/geometry.js';
import { patient } from './net.js'; import { learn, pack as packLight, unpack as unpackLight, isFile as lightOnFile, lightFile } from './light/learn.js'; import { capture } from './light/capture.js'; import { SPECIES } from './grow/species.js'; import { clock as growthOf } from './grow/shape.js';
const LEAFY = { summer: [0.07, 0.13, 0.03], spring: [0.09, 0.16, 0.04], autumn: [0.34, 0.14, 0.03], winter: [0.5, 0.52, 0.55], cherry: [0.6, 0.36, 0.42] };      // (the colour a crown throws back)
import { TREE, treeOf, treeDef, standOf, woodDef } from './grow/kinds.js';
import { PLANTED, insteadOf } from './grow/instead.js';
import { physicsOf } from './physics-choice.js';
import { shapesOf } from './grass/place.js';
import { createTread } from './grass/tread.js';
import { turnPieces } from './play/pieces.js';

const RAD = Math.PI / 180;
const GROUND = {                                                // per ground type: two tones blended by noise, and the worn tone near slabs
  meadow: [[0.33, 0.44, 0.20], [0.46, 0.53, 0.26], [0.47, 0.41, 0.29]], concrete: [[0.52, 0.52, 0.50], [0.62, 0.61, 0.58], [0.50, 0.49, 0.46]],
  sand: [[0.76, 0.66, 0.46], [0.86, 0.77, 0.56], [0.70, 0.62, 0.45]], snow: [[0.84, 0.87, 0.92], [0.94, 0.95, 0.98], [0.74, 0.76, 0.80]],
};
const FORM = { 'shape:ball': 'ball', 'shape:cylinder': 'cylinder', 'shape:throw': 'cloth' };      // (how a surface is laid on a thing: material/lay.js. Everything else is made of flat faces)
const SPREAD = /^(nature:belt|tree:wood)$/;      // (what follows the ground wherever it goes: made again when the ground changes)
const FLAT = /^(build:slab|mark:|water:|effect:(campfire|fountain)$)/;                              // lies on the ground: grass and plants keep off it

export function createScene(E, store) {
  const S = { mode: 'edit', nodes: new Map(), hero: null, game: null, selected: null, snap: 0.05, on: { select: null, mode: null, fx: null }, sound: null }, shots = [];
  const doc = () => store.doc, I = E.input, cam = E.cam, parked = new Set();      // (parked: baked places that are not to be fetched until they are asked for)
  let ground = null, groundDirty = false, dirtyAt = 0, lie = null;      // (lie: what the ground was last built from)
  const life = S.life = createLife(E, S, store);      // what things give off, the weather, ponds, animals (life.js)
  const portrait = () => { const c = E.canvas, w = c?.clientWidth || innerWidth, h = c?.clientHeight || innerHeight; return h > w * 1.1; };

  let ends = null;      // (how the land lies where it ends, worked out once it stands: for a sky that carries it on to the horizon)
  // ------------------------------------------------------------------------------------------------ footprints, ground, grass
  // (stays: a world is being put up again, and nothing about its land was waiting to be made anew: between editing and playing the same land stays, with its water and its grass)
  const isCarved = (g) => g.erosion > 0 && g.land !== 'flat' && g.type !== 'none';
  const keyOf = (rects) => { const s = doc().settings, g = s.ground, w = s.water; return g.type !== 'none' && !sourceOf(s) ? JSON.stringify([g, w.level, rects, bladed(), w.height || 0, s.look.autumn, doc().groom || 0]) : null; };      // (all that the ground is made from: the same again, and it may stay)
  const buildGround = (stays) => atOnce(groundSteps(stays));
  function* groundSteps(stays = false) {      // (in small pieces, steps.js)
    const g = doc().settings.ground, rects = footprints(store.list()), w = doc().settings.water, key = keyOf(rects);
    if (key && ground?.key === key && (stays || isCarved(g))) { if (lie) { lie.water = w; fill(); } if (E.sea) E.sea.clock = 0; groundDirty = false; return; }
    if (ground) { E.surfaces.leave(ground.mesh); E.removeMesh(ground); ground = null; } E.terrain = null; E.waterY = -1000; lie = null;
    // (a country made by rules brings its own ground, in tiles, and its own grass: startStream)
    const land = sourceOf(doc().settings); if (land) { S.rects = footprints(store.list()); S.terrain = E.terrain = land.terrain; E.waterY = land.terrain.water ?? -1000; E.soil = 'meadow'; E.slabs = S.rects; E.grass(new Float32Array(9), 0); groundDirty = false; if (!bladed()) E.meadow?.clear(); else if (E.stream?.source === land) along(land); return; }
    const T = createTerrain(g, w), cover = T.flat && g.surface ? E.surfaces.look(g.surface) : null; S.rects = rects; S.terrain = T; E.soil = g.type; E.slabs = rects;      // (a surface is laid over level ground only; soil and slabs: what is underfoot, animal/ground.js)
    if (g.type !== 'none') {
      ends = () => landEnds(T, size, color);
      const [a, b, worn] = GROUND[g.type] || GROUND.meadow, size = g.size, W = T.water, rock = [0.47, 0.45, 0.42], shore = g.type === 'snow' ? [0.62, 0.66, 0.72] : [0.70, 0.63, 0.46], white = [0.92, 0.94, 0.97];
      const color = (x, z, h = 0, ny = 1, bare = false) => {
        const n = vnoise(x * 0.08 + 11, z * 0.08 + 5); let c = [lerp(a[0], b[0], n), lerp(a[1], b[1], n), lerp(a[2], b[2], n)];
        const d = rects.length ? outside(rects, x, z, true) : 99; if (d < 50) { const k = clamp(1 - d / 4, 0, 1) * 0.75; c = c.map((v, i) => lerp(v, worn[i], k)); }      // trodden earth round a slab
        if (T.flat || bare) return c;      // (bare: only what grows there. Carved ground works out the rest for itself: land/ground.js)
        const steep = T.land === 'overlook' ? clamp((0.74 - ny) / 0.2, 0, 1) : clamp((0.86 - ny) / 0.22, 0, 1); if (steep > 0) c = c.map((v, i) => lerp(v, rock[i] * (0.85 + 0.3 * n), steep));      // (a mountainside keeps its green on slopes a meadow would not)                                   // bare rock where it is steep
        if (W != null) { const k = clamp(1 - (h - W - (T.sand || 0)) / 0.9, 0, 1); if (k > 0) c = c.map((v, i) => lerp(v, shore[i], k * 0.85)); }                                         // a shore where the land meets water
        if (T.land === 'overlook' && h < -T.relief * 2) { const w = clamp((vnoise(x * 0.011 + 3, z * 0.011 + 8) - 0.34) / 0.2, 0, 1) * clamp((ny - 0.62) / 0.2, 0, 1); if (w > 0) c = c.map((v, i) => lerp(v, [0.13, 0.22, 0.13][i] * (0.8 + 0.5 * n), w * 0.85)); }      // woods on the valley's hills, as they look from far off
        if (T.land === 'peaks') { const k = clamp((h - T.relief * 1.15) / (T.relief * 0.5), 0, 1) * clamp((ny - 0.55) / 0.25, 0, 1); if (k > 0) c = c.map((v, i) => lerp(v, white[i], k)); }      // snow on the heights
        else if (g.snowLine > 0) { const k = clamp((h - g.snowLine + 2 * n) / 2.5, 0, 1) * clamp((ny - 0.5) / 0.25, 0, 1); if (k > 0) c = c.map((v, i) => lerp(v, white[i], k)); }      // ...or above the line the world draws
        return c;
      };
      ground = T.flat ? E.flatGround({ size, cell: Math.max(2, Math.round(size / 80)), color }) : yield* E.shapingGround(lie = { terrain: T, color, water: w, breaks: breakers(), kind: g.type, snow: T.land === 'peaks' ? [T.relief * 1.4, T.relief * 0.28] : g.snowLine > 0 ? [g.snowLine, 2.5] : null }); if (cover) E.surfaces.cover(ground.mesh, g.surface, 'land');
      ground.key = key;
      // (what gives way lies over it: not on slabs and floors, and not where water stands)
      E.softly.lay(g.soft === 'none' || !g.soft ? null : g.soft, (g.softDeep || 0) / 100, { heightAt: T.heightAt, color: (x, z, h) => color(x, z, h, T.flat ? 1 : T.normalAt?.(x, z, 0.5)?.[1] ?? 1), keep: (x, z) => clamp((outside(rects, x, z) - 0.02) / 0.35, 0, 1) * (W == null ? 1 : clamp((T.heightAt(x, z) - W - 0.02) / 0.2, 0, 1)), ref: cover ? g.surface : null });
    } else E.softly.lay(null);
    // (no grass on a processor: tens of thousands of tufts are more than it can draw)
    const want = g.type === 'meadow' && (!cover || cover.grows) && !bladed() ? Math.round(g.grass * (E.SOFT ? 0 : E.LOW ? 0.35 : 1)) : 0, dry = (x, z) => T.water == null || T.heightAt(x, z) > T.water + 0.25 + (w?.height || 0) * 1.1 + (T.sand || 0);
    if (want > 0) { const gr = scatterGrass(want, { half: Math.min(g.size / 2, 46), tall: g.grassTall ?? 1, heightAt: T.heightAt, keep: (x, z) => outside(rects, x, z) > 0.35 && dry(x, z) && (T.flat || T.normalAt(x, z)[1] > 0.8) }); E.grass(gr.data, gr.count); } else E.grass(new Float32Array(9), 0);
    groundDirty = false; life.land(ground); if (lie && !lie.breaks && surf.is && hasBreaks(doc())) fill();      // (what works out breaking waves came while the land was being made)
    E.look.beyond = ends?.() ?? null; ends = null; sow();
  }
  // A big world in pieces (stream.js): round whoever is played, or round where the editor's camera looks. E.stream is null in a world without a reach
  // (in pieces, as laying() is: what it hands back is how much is still to be made)
  function* startStream() {
    const here = () => (S.mode === 'play' && S.game ? centresOf(S.game, (T) => S.game.at(T), [{ x: cam.tx, z: cam.tz }]) : [{ x: cam.tx, z: cam.tz }]), land = sourceOf(doc().settings);
    E.stream = drawnStream(E, { doc: doc(), source: land, nodeOf: (id) => S.nodes.get(id), centres: here, quilt: createQuilt, grove: createGrove, woods: createWoods, waters: createWaters, lawn: createLawn, blades: bladed() && E.tier !== 'minimal', grown: grownOnes() }); if (!E.stream) return; if (land && E.meadow) along(land); if (land) E.far = land.far * (E.LOW ? 0.55 : 1); E.stream.set(E.tech.on('streaming')); yield* E.stream.filling(); if (land && !E.meadow) along(land);
  }
  const regrass = (later) => { if (E.meadow.change(grassy(), later) && E.meadow.roam) E.stream?.wear?.(E.meadow, { ...grassy(), table: E.meadow.table, seed: (doc().settings.ground.seed | 0) + 1 }); };
  // ...and its grass, where it is to have blades: the meadow's maps go along with the eye (grass/roam.js), and what comes and goes with the squares takes its place from it
  function along(land) {
    const W = E.stream; if (!bladed()) { if (E.meadow?.roam) { W.wear(null); E.meadow.clear(); } return; } if (!E.meadow) { E.withMeadow().then(() => { if (E.stream === W) along(land); }, (err) => { console.error('could not fetch the grass', err); }); return; }
    const g = doc().settings.ground, M = E.meadow, how = grassy(); M.build({ key: JSON.stringify([doc().settings.world, g, doc().settings.look.autumn]), terrain: land.terrain, ...how, seed: g.seed, waves: 0, shapes: S.nodes.size ? standing() : null, groom: doc().groom, shade: (x, z) => E.grove?.shadeAt(x, z) || 0, roam: { source: land, quilt: W.quilt, fov: doc().settings.camera.fov } }); W.wear(M, { ...how, table: M.table, seed: (g.seed | 0) + 1 });
  }
  const stopStream = () => { E.stream?.dispose(); E.stream = null; };
  E.tech.listen((id) => { if (id === 'streaming') E.stream?.set(E.tech.on('streaming')); }); E.tech.uses('streaming', () => !!E.stream); E.onUpdate((dt) => { E.stream?.update(dt); live.step(); const k = live.now().world?.clock || 0; if ((k || live.on()) && S.mode === 'play' && S.game) { const h = live.hour((doc().settings.hour + Math.round(S.game.time * k / 36) / 100) % 24); if (Math.abs(h - E.hour) > 0.004) E.setHour(h, true); } });      // (the day goes on in steps of half a minute, no more often: the sky is worked out anew for each)
  // ---- grass as blades (grass/meadow.js), where a world asks for it (look.grass): sown on the land as it is, kept off whatever stands there
  const bladed = () => { const s = doc().settings, c = s.ground.land === 'flat' && s.ground.surface ? E.surfaces.look(s.ground.surface) : null; return s.look.grass === 'blades' && (!c || c.grows) && (s.ground.type === 'meadow' || (s.ground.type === 'sand' && /^(dune|steppe|bare)$/.test(s.ground.mix))); };
  const grownOnes = () => doc().settings.look.trees === 'grown';      // the trees of the Plants shelf and of a belt are seen as grown ones (grow/instead.js)
  const GRASSY = /^settings\.ground\.(mix|season|drought|grass|grassTall)$/, tread = createTread(E); let standT = 0;
  const live = createTurning({ E, S, doc, apply: () => applySettings() });      // what a game has changed since it began, laid over the document's settings (turning.js)
  const grassy = () => { const s = live.now(), g = s.ground; return { mix: g.mix, tall: g.grassTall ?? 1, much: Math.min(1.5, g.grass / 26000), season: g.season, drought: g.drought || 0, autumn: s.look.autumn, ...live.grass() }; };
  // what stands on the land and stays there, seen from above: floors, walls, trunks, posts
  // ...and the crowns of trees, for the shade under them: one of the Plants shelf is about so many metres to a side at size 1. What a grown tree (kinds "tree:...") takes of the sky the
  // grove knows (render/grown.js shadeAt); here it is only said where they stand, so that the grass near one that came, went or moved is looked at again (grown: whether it is planted yet)
  const CROWN = { oak: 3, cherry: 2.8, willow: 2.8, pine: 1.9 }, crowns = () => store.list().map((e) => {
    if (e.hidden) return null; if (e.kind.startsWith('tree:') || S.nodes.get(e.id)?.ent?.trees) { const n = S.nodes.get(e.id)?.ent, d = e.kind.startsWith('plant:') ? [6, 4, 6] : n?.def?.size; return d && d[1] > 1.5 ? { x: e.pos[0], z: e.pos[2], hx: 0, hz: 0, c: 1, s: 0, r: Math.hypot(d[0], d[2]) / 2 * (e.scale || 1), clear: 99, grown: n.planted ? 1 : 0 } : null; }
    const r = e.kind.startsWith('plant:') ? (CROWN[e.kind.slice(6)] || 0) * (e.p.scale || 1) * (e.scale || 1) : 0; return r > 0 ? { x: e.pos[0], z: e.pos[2], hx: 0, hz: 0, c: 1, s: 0, r: r * 0.7, clear: 2.55, soft: Math.min(1.4, r * 0.35) } : null; }).filter(Boolean);
  const moved = new Map();      // (what the player has put up while they played: the document has it elsewhere, hidden)
  const standing = () => shapesOf(store.list().map((e) => moved.get(e.id) || e).filter((e) => !e.hidden && e.body === 'fixed' && !FLAT.test(e.kind)).map((e) => { const def = S.nodes.get(e.id)?.ent?.def; return def && { x: e.pos[0], y: e.pos[1], z: e.pos[2], yaw: e.rot[1] * RAD, scale: e.scale, collider: e.kind.startsWith('tree:') && def.collider?.parts ? { ...def.collider, parts: def.collider.parts.filter((q) => q.type !== 'ball') } : def.collider, size: def.size }; }).filter(Boolean), S.heightAt).concat((S.rects || []).map((r) => ({ x: r[0], z: r[1], hx: r[2], hz: r[3], c: r[4], s: r[5], r: 0, clear: 0 })), crowns());
  function sow() {
    if (!ground || !bladed()) { E.meadow?.clear(); return; } const land = ground; if (!E.meadow) { E.withMeadow().then(() => { if (ground === land) sow(); }, (err) => { console.error('could not fetch the grass', err); }); return; }
    const g = doc().settings.ground, w = doc().settings.water; E.meadow.build({ key: JSON.stringify([g, w.level, w.height, doc().settings.look.autumn]), terrain: S.terrain, ...grassy(), seed: g.seed, waves: (w.height || 0) + (S.terrain.sand || 0), shapes: S.nodes.size ? standing() : null, groom: doc().groom, shade: (x, z) => E.grove?.shadeAt(x, z) || 0 }); E.meadow.dress(ground.mesh); if (ground.vista) E.meadow.dress(ground.vista);
  }
  const stand = () => { patched = 0; clearTimeout(standT); standT = setTimeout(() => { if (E.meadow?.on) E.meadow.stand(standing()); }, 150); };
  E.onPlanted = () => stand();      // (a grown tree has come: its shade is asked for now)
  // who is on foot, on wheels, or lying in it
  const treading = () => { tread.begin(); const at = S.heightAt; for (const n of S.nodes.values()) { const H = n.hero || n.fig; if (H) { if (!H.hidden && !H.steed && !H.riding) tread.walker(H, at); continue; } const ent = n.ent; if (!ent) continue; if (S.mode === 'edit') { if (store.get(n.id)?.body === 'dynamic') tread.thing(ent, at, true); } else { const car = S.game?.things.get(n.id)?.car; if (car?.wheels && !car.boat) ent.wheels ||= car.wheels.map((q) => q.at); tread.thing(ent, at); } } for (const e of shots) if (!e.fixed) tread.thing(e, at); };
  // ground that gives way (render/softly.js): the same who tread the grass down leave their marks in it
  const sinking = (dt) => { const F = E.softly, at = S.heightAt; for (const n of S.nodes.values()) { const H = n.hero || n.fig; if (H) { if (!H.hidden && !H.riding && H.x != null) { const B = H.surf && S.game?.slope ? S.game.slope.riders.find((T) => T.walker === H)?.slope : null; if (B) { if (B.state === 'ride' || B.state === 'lost') F.board(n.id, H, B.lean, B.skid); } else F.walker(n.id, H); } continue; } const ent = n.ent; if (!ent || ent.fixed) continue; const car = S.game?.things.get(n.id)?.car; if (car?.wheels && !car.boat) ent.wheels ||= car.wheels.map((q) => q.at); F.thing(n.id, ent, at); } const l = doc().settings.look; F.tick(dt, cam.tx, cam.tz, l.weather === 'snow' ? 1 : 0); };
  // what a cloth laid over things comes to lie on: whatever stands within its reach, and is not cloth itself
  const underIt = (c) => store.list().filter((e) => e !== c && e.id !== c.id && !e.hidden && e.kind !== 'shape:throw' && !/^(figure|animal|creature|effect|water|mark|tree|nature|set):/.test(e.kind) && Math.hypot(e.pos[0] - c.pos[0], e.pos[2] - c.pos[2]) < 14).map((e) => ({ def: S.nodes.get(e.id)?.ent?.def || (KIT[e.kind] && e.kind !== 'math:shape' ? KIT[e.kind].make(worn(e.p, E.assets.manifest.materials, doc().materials).p, {}).def : E.assets.def(e.kind.replace(/^asset:/, ''))), pos: e.pos, quat: eulerQuat(e.rot), scale: e.scale || 1 })).filter((q) => q.def?.collider);
  // the dark under people and things, where the picture has no ambient occlusion of its own (render/underfoot.js): under what stands still (paving and kerbs do not count), laid once; under the rest, every frame
  const DOWN = [0, -1, 0], floorAt = (x, y, z) => { const d = E.P.wall([x, y, z], DOWN, 1.1); return d === null ? null : y - d; }; let patched = 0;      // (patched: when what stands still was last laid, by the things there were)
  const underStill = () => { if (!E.underfoot.on) { patched = 0; return; } if (patched === S.nodes.size + 1) return; patched = S.nodes.size + 1; const T = S.terrain, h = S.heightAt, flat = !T || T.flat;
    E.underfoot.still(doc().settings.ground.type === 'none' ? null : standing().filter((q) => q.clear < 0.6 && q.top > 0.3 && q.hx < 9 && q.hz < 9 && q.r < 3).slice(0, 2400).map((q) => { const y = floorAt(q.x, h(q.x, q.z) + 0.6, q.z) ?? h(q.x, q.z), big = Math.max(q.hx, q.hz, q.r); return { x: q.x, y: q.r || big < 0.5 ? h(q.x, q.z) : Math.min(y, h(q.x, q.z)), z: q.z, hx: q.hx, hz: q.hz, c: q.c, s: q.s, r: q.r, soft: 0.14 + Math.min(0.34, big * 0.3), dark: 0.5 * (1 - q.clear / 0.6), sx: flat ? 0 : h(q.x + 0.5, q.z) - h(q.x - 0.5, q.z), sz: flat ? 0 : h(q.x, q.z + 0.5) - h(q.x, q.z - 0.5) }; })); };
  const underMoving = () => { const U = E.underfoot; if (!U.on) return; underStill(); const out = [], ex = cam.tx, ez = cam.tz, far = 30 + cam.dist;
    for (const n of S.nodes.values()) { const H = n.hero || n.fig;
      if (H) { if (H.hidden || H.x == null || Math.abs(H.x - ex) > far || Math.abs(H.z - ez) > far || H.riding) continue; const f = floorAt(H.x, H.y + 0.35, H.z); if (f === null) continue; const up = Math.max(0, H.y - f), k = H.scale || 1, dark = 0.58 * Math.max(0, 1 - up / 0.9) ** 2; if (dark > 0.02) { const c = Math.cos(H.yaw || 0), s = Math.sin(H.yaw || 0); out.push(H.steed ? { x: H.x, y: f, z: H.z, hx: 0.12 * k, hz: 0.72 * k, c, s, r: 0.16 * k, soft: 0.42, dark: dark * 0.7 } : { x: H.x, y: f, z: H.z, hx: 0.09 * k, hz: 0.03, c, s, r: 0.11 * k, soft: 0.2 + up * 0.3, dark }); } continue; }
      const ent = n.ent; if (!ent || ent.fixed || ent.parked || ent.hidden || !ent.def?.size || Math.abs(ent.pos.x - ex) > far || Math.abs(ent.pos.z - ez) > far) continue; const rests = ent.body.isSleeping(); if (rests && n.patch !== undefined) { if (n.patch) out.push(n.patch); continue; }
      const def = ent.def, p = patchOf({ pos: ent.pos, quat: ent.quat, size: def.size, mid: def.collider?.center?.[1], scale: ent.scale }, floorAt); if (p && def.collider?.type === 'ball') { p.r = p.hx * 0.3; p.hx = p.hz = 0; p.soft = p.r * 2.4; } if (rests) n.patch = p; else delete n.patch; if (p) out.push(p); if (out.length >= 96) break; }
    U.moving(out); };
  const keepOff = (x, z, m = 0) => outside(S.rects || [], x, z) > m;
  // how high the ground is at a point of the world
  S.heightAt = (x, z) => (S.terrain ? S.terrain.heightAt(x, z) : 0);
  // ...and where something of this kind would lie if it were set down there: on the ground, or on the water if it is a boat, or loose in a world where things float
  const talls = {}, tallOf = (kind) => talls[kind] ??= store.cat.kinds[kind].size?.[1] ?? (KIT[kind] ? KIT[kind].make(defaults(kind), {}).def?.size?.[1] : 0) ?? 0;
  S.layAt = (x, z, kind) => { const y = S.heightAt(x, z), W = levelAt(S.terrain, x, z, y), k = store.cat.kinds[kind], boat = !!k?.comps?.sail; if (W == null || !k || y > W - 0.3 || !(boat || (k.body === 'dynamic' && floats(doc())))) return y; return Math.max(y, W - (k.comps?.sail?.draught || tallOf(kind) * (boat ? 0.1 : 0.5))); };
  // where a thing set down at (x, z) from the height `from` would come to stand: on a shelf or table top beneath it, else on the ground (engine/world.js restAt)
  // a circuit's car in another colour, or in its own again (the garage: studio/race.js)
  S.dressCar = (ent, id, color) => { const K = KIT['race:' + id], n = [...S.nodes.values()].find((q) => q.ent === ent), e = n && store.get(n.id); if (!K || !e) return; E.cars.repaint(ent, K.make({ ...Object.fromEntries(Object.entries(K.params).map(([k, f]) => [k, structuredClone(f.d)])), ...e.p, ...(color ? { color } : {}) })); };
  S.restAt = (x, z, from = Infinity, skip = null) => restAt(store, x, z, from, skip, S.layAt(x, z, store.get(skip)?.kind));

  // Who sits in an open car, on a tractor, in a dinghy (figure/driver.js): whoever its Driver says, or whoever suits it as long as it is one that is driven
  const NOBODY = new Float32Array(24), quatOf = (q) => [q.x, q.y, q.z, q.w];
  function seatIn(node, e, rider = null) {      // (rider: the entity of somebody who has got into it: play/enter.js)
    const seat = node.ent?.def.seat; if (!seat) return; const who = rider ? rider.kind.slice(7) : sitsAt(e, seat); if (who === 'nobody' || !E.people?.has(who)) return;
    const tall = rider?.p?.tall || 1, body = createBody(E, { person: who, cloth: rider ? rider.p?.cloth || null : (who === 'racer' && e.p?.paint) || null, tall }), D = createDriver(body.rig); node.driver = { body, draw(dt) {
      const ent = node.ent, o = ent.node, T = S.mode === 'play' ? S.game?.things.get(node.id) : null, C = T?.car || T?.plane; body.hidden = !!ent.hidden || !!T?.gone || !!ent.parked || !!ent.unseen;      // (its node is no sign: what is drawn with its kin has none on show)
      if (body.hidden) { body.pose(NOBODY); return; }
      const k = D.step(E.paused ? 0 : dt, { x: o.position.x, y: o.position.y, z: o.position.z, q: quatOf(o.quaternion), scale: ent.scale, seat, tall, steer: -(C?.steer || 0), speed: C?.speed || 0 }); body.place(k.x, k.y, k.z, k.yaw); if (E.crowds?.(k.x, k.y + 0.6, k.z, 1.0, 0.42)) body.hidden = true; body.pose(NOBODY, 0, D); },
      destroy() { body.destroy(); } };
  }
  // ------------------------------------------------------------------------------------------------ nodes: one per entity in the document
  function build(e) {
    const quat = eulerQuat(e.rot), body = S.mode === 'edit' ? (e.body === 'none' ? 'none' : 'fixed') : e.body, yaw = e.rot[1] * RAD, node = { id: e.id, kind: e.kind };
    if (e.kind.startsWith('asset:')) node.ent = E.spawn(e.kind.slice(6), { def: drivenDef(E.assets.def(e.kind.slice(6)), e), pos: e.pos, quat, scale: e.scale, body, sleeping: true, name: e.name, paint: e.p?.paint }), seatIn(node, e);
    else if (KIT[e.kind]) {
      const w = worn(e.p, E.assets.manifest.materials, doc().materials), ctx = { ...spreadCtx(e, S.rects || [], S.terrain), ...troddenOf(e, doc().groom) }; if (PLANTED.test(e.kind) && grownOnes()) { const look = doc().settings.look, at = e.kind === 'nature:belt' ? null : e.pos; ctx.grown = (name, x, z, size, k = 0) => { const t = insteadOf(name, x + (at ? at[0] + k * 0.37 : 0), z + (at ? at[2] : 0), { size, look, few: E.LOW || E.SOFT }); t.pos = [x, 0, z]; return t; }; } ctx.blades = bladed(); if (e.kind === 'shape:throw') ctx.under = () => ({ at: e.pos, yaw: e.rot[1] * RAD, floor: S.terrain ? (x, z) => S.terrain.heightAt(x, z) : (x, z) => Math.min(e.pos[1], 0), pieces: piecesOf(underIt(e)) });
      const made = KIT[e.kind].make(w.p, ctx);      // a belt of trees follows the ground and keeps off slabs and out of water
      if (made.build && e.c?.dressing) made.build.dressing = true;      // (so that the switch for dressing knows it: build/draw.js)
      if (made.trees && !made.mesh.count) node.ent = E.grow(made.trees, { def: made.def, pos: e.pos, quat, body, kind: e.kind, name: e.name, sleeping: true, loose: e.body === 'dynamic' }); else node.ent = E.make(made, { pos: e.pos, quat, body, kind: e.kind, name: e.name, sleeping: true, loose: e.body === 'dynamic', wear: w.ref ? { ref: w.ref, form: FORM[e.kind], loose: e.body === 'dynamic', lying: KIT[e.kind].mode === 3, seed: e.id } : null }); if (made.trees && !node.ent.trees) E.growOn(node.ent, made.trees); node.flat = FLAT.test(e.kind) || e.kind.startsWith('build:'); if (made.def?.seat) seatIn(node, e);
    }
    else if (e.kind.startsWith(TREE)) {      // a tree that is grown, or a wood of them (render/grove.js). In the editor its crown can be picked too, not the trunk alone
      const wood = e.kind === TREE + 'wood' ? standOf(e.p, { ...spreadCtx(e, S.rects || [], S.terrain), ...troddenOf(e, doc().groom) }) : null, t = wood ? null : treeOf(e.kind, e.p, doc().trees), o = { pos: e.pos, quat, body, kind: e.kind, name: e.name, sleeping: true };
      node.trees = wood || (t ? [{ doc: t.doc, pos: [0, 0, 0], scale: t.scale }] : null);
      if (wood) node.ent = E.grow(wood.map((w, i) => ({ ...w, shed: i % 3 ? 0 : e.p.shed })), { ...o, def: woodDef(e.p, wood) }); else if (t) node.ent = E.grow([t], { ...o, def: treeDef(t.doc, t.scale, S.mode === 'edit') });
    }
    else if (e.kind.startsWith(THING)) { const id = e.kind.slice(THING.length), t = doc().things?.[id]; if (t) { E.assets.give(thingFile(id, t), () => unpackThing(t)); node.ent = E.spawn(e.kind, { def: thingDef(id, t), pos: e.pos, quat, scale: e.scale, body, sleeping: true, name: e.name }); } }      // a model from a file, which the world carries (haven/thing.js)
    else if (e.kind.startsWith(MODEL)) { const m = doc().models?.[e.kind.slice(MODEL.length)]; if (m) node.ent = E.makeBuilt(built(m), { pos: e.pos, quat, scale: e.scale, body, kind: e.kind, name: e.name, sleeping: true, model: m }); }      // made in the studio
    else if (e.kind.startsWith('set:')) {                          // a place built and lit beforehand: it arrives when its files have
      const name = e.kind.slice(4);
      if (E.sets.ready(name)) { if (E.sets.get(name).object.parent) S.on.fail?.('A set stands once in a world: this one is already here.'); else { node.ent = E.spawnSet(name, { pos: e.pos, quat, name: e.name }); node.set = name; } }
      else if (parked.has(name)) { /* not to be fetched until it is asked for (S.retry): see S.hold */ }
      else E.sets.load(name).then(() => { if (S.nodes.get(e.id) === node && store.get(e.id)) { rebuild(e.id); applyRig(); S.on.set?.(name); if (S.wantPlay && S.mode === 'edit' && !S.waiting().length) S.play(); } }).catch((err) => { S.wantPlay = false; console.error('could not load the set', name, err); });      // (whoever shows how a place is arriving says that it failed: sets.onProgress)
    }
    else if (e.kind.startsWith('figure:')) node.fig = createFigure(E, { who: e.kind.slice(7), role: e.p.role, hue: e.p.hue, tone: e.p.tone, cloth: e.p.cloth, tall: e.p.tall, staff: e.p.staff, act: e.p.act, rim: !!e.c?.surf, pos: e.pos, yaw, solid: S.mode === 'play', owner: { docId: e.id }, ...madeOf(e) }), S.mode === 'edit' && e.c?.surf && surf.shows?.seat(E, node.fig, e.c.surf);      // (in the water, on their board)
    else if (e.kind.startsWith('animal:') && E.animals.has(e.kind.slice(7))) node.fig = createStanding(E, { ...beastLook(e), pos: e.pos, yaw, def: beastDef(e, E.assets.manifest), owner: { docId: e.id } });
    if (node.ent) { node.ent.data = { id: e.id }; node.ent.hidden = e.hidden; }
    if (node.ent && e.c?.sail) { const c = e.c.sail, z = node.ent.def.size, k = e.scale || 1; node.rig = createRig(E, { mast: c.by && c.by !== 'sail' ? 0 : c.mast / k, inside: node.ent.def.inside, ahead: c.ahead / k, cloth: c.cloth, size: z }); node.ent.node.add(node.rig.group); node.ent.hung = true; }      // a boat's sail, its wake, and what keeps the sea out of it (land/rigging.js)
    if (node.fig) node.fig.hidden = e.hidden;
    S.nodes.set(e.id, node); life.build(e, node); return node;
  }
  // a figure of a character designed in this world: what its body is built from. Bots are built a little coarser than the one played.
  // (lifelike: the character is a body of the open kit, shaped by its look: figure/lifelike.js. Once that body is known it is who stands there; until then, and where the kit cannot be had, the character as it was sculpted)
  const madeOf = (e) => { const ch = doc().characters?.[e.kind.slice(7)]; if (ch?.brought && E.people?.has(e.kind.slice(7))) return {}; if (ch?.lifelike?.on && E.lifelike && !E.lifelike.failed) { const id = E.lifelike.known(ch.lifelike); if (id) return { who: id, label: ch.name }; lifelikeWanted(e.kind, ch.lifelike); } return ch ? { made: { doc: ch, models: doc().models }, coarse: E.tier === 'low' || !!e.c?.bot } : {}; };
  const lifelikeWanted = (kind, look) => { E.lifelike.want(look).then((id) => { if (S.mode === 'edit') for (const n of [...S.nodes.values()]) if (n.kind === kind && n.fig && n.fig.person !== id && doc().characters?.[kind.slice(7)]?.lifelike?.on) rebuild(n.id); E.wake?.(); arrived(true); }, (err) => { console.warn('a lifelike body could not be made; the character stands as it was sculpted:', err?.message || err); arrived(true); }); };
  // S.lifelikeComing(): lifelike bodies this world has placed that are still on their way (play waits for them, as for a place)
  // await S.lifelikeHere(most): the same, waited for at most that many milliseconds -> true if all of them are here. A world that is put up straight into play asks this before anybody is made:
  // somebody lifelike wears another body altogether once the kit has come, and in play nobody is made twice. (Where the kit is late or lost, they stand as they were sculpted.)
  S.lifelikeHere = async (most = 9000) => { if (!E.lifelike || E.lifelike.failed) return true; const looks = Object.entries(doc().characters || {}).filter(([cid, ch]) => ch?.lifelike?.on && !E.lifelike.known(ch.lifelike) && store.list().some((e) => e.kind === 'figure:' + cid)).map(([, ch]) => ch.lifelike);
    if (!looks.length) return true; let timer = 0; const all = Promise.allSettled(looks.map((l) => E.lifelike.want(l))).then(() => true), late = new Promise((go) => { timer = setTimeout(() => go(false), most); }); const here = await Promise.race([all, late]); clearTimeout(timer); return here && looks.every((l) => E.lifelike.known(l)); };
  S.lifelikeComing = () => { if (!E.lifelike || E.lifelike.failed) return 0; let n = 0; for (const [cid, ch] of Object.entries(doc().characters || {})) { if (!ch?.lifelike?.on || E.lifelike.known(ch.lifelike) || !store.list().some((e) => e.kind === 'figure:' + cid)) continue; n++; lifelikeWanted('figure:' + cid, ch.lifelike); } return n; };
  const beastLook = (e) => ({ id: e.kind.slice(7), coat: e.p.coat, saddle: e.p.saddle, size: e.p.size || 1, name: e.id + e.name });      // an animal (animal/figure.js)
  function destroy(node) { life.drop(node); node.rig?.dispose(); node.driver?.destroy(); if (node.ent) E.remove(node.ent); node.fig?.destroy(); if (node.hero) { node.hero.destroy(); if (S.hero === node.hero) S.hero = null; } S.nodes.delete(node.id); }
  const rebuild = (id) => { const n = S.nodes.get(id), e = store.get(id); if (n) destroy(n); if (e) build(e); if (S.selected === id) tint(id, true); };
  function place(node, e) {
    const yaw = e.rot[1] * RAD;
    if (node.ent) { E.teleport(node.ent, e.pos, eulerQuat(e.rot)); E.surfaces.anchor(node.ent); } else if (node.fig) node.fig.place(e.pos[0], e.pos[1], e.pos[2], yaw); else if (node.hero) node.hero.place(e.pos[0], e.pos[1], e.pos[2], yaw);
  }
  const tint = (id, on) => { const n = S.nodes.get(id); if (!n) return; const c = on ? [1.0, 0.72, 0.18, 0.2] : null; if (n.ent) E.tint(n.ent, c); if (n.fig) n.fig.tint = c; };

  // motion blur is in a world, but whether anybody sees it is their own affair: who has asked their device for less motion starts without
  // it, and a choice made here is kept on this device (the studio's Device page, the player's settings)
  const less = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches; { let own = null; try { own = localStorage.getItem('arcadia.motionblur'); } catch { /* nothing is kept here */ } E.motion = own ? own === 'on' : !less; }
  S.setMotionBlur = (on) => { E.motion = !!on; try { localStorage.setItem('arcadia.motionblur', on ? 'on' : 'off'); } catch { /* it holds for this visit */ } E.wake?.(); };

  // the grade: plain where the picture can be graded as it is drawn, else worked out here into one table (render/grade.js). `key` says when it is another
  let lutFrom = null, lutIs = null;
  function gradeOf(k, st) {
    const L = k.lut && doc().luts?.[k.lut] || null; if (L !== lutFrom) { lutFrom = L; lutIs = L ? unpackLut(L) : null; }
    const A = amounts(k, st), easy = plain(A, lutIs) || (A.mix < 0.004 && plain(A, null)), g = { contrast: A.contrast, saturation: A.saturation, fade: A.fade, balance: A.balance, shadows: A.shadows, highlights: A.highlights, vignette: Math.min(1, k.vignette + st.vignette), grain: k.grain + st.grain };
    return { grade: g, table: easy ? null : { key: JSON.stringify(A) + '|' + (lutIs ? k.lut + ':' + L.data.length + L.data.slice(-64) : ''), make: () => bake(A, lutIs) } };
  }
  let thrifty = false;
  function applySettings(all) {
    const s = live.now();
    const above = live.sky(skyLook(s)); Object.assign(E.look, above);      // (the world's own air, and clouds with depth, or none; and what rain or snow brings with it)
    if (S.mode === 'edit' || all) E.setHour(s.hour, true);
    const k = s.look, st = styleLook(k.style, k.styleAmount);      // (the world's creative style, as amounts the engine understands)
    Object.assign(E.look, { fog: k.fog, dof: S.mode === 'edit' ? 0 : k.dof, bloom: k.bloom, autumn: k.autumn, snow: k.snow, living: k.living || 0, blossom: k.blossom, turning: live.on(), mist: live.mist(k.mist), mistTop: k.mistTop, mistBase: k.mistBase || 0, mistWide: k.mistWide || 5.3, mistDrift: k.mistDrift, reach: k.reach || 0, most: k.phone || 0, sway: k.wind ?? 1, clouds: k.clouds ?? 0.38, ranges: k.ranges || 0, sunHaze: k.sunHaze || 0, hazeLight: k.hazeLight ?? 1, hazeHigh: k.hazeHigh || 0, canopy: k.canopy || 0, shadowReach: k.shadowFar || null, ink: st.ink, line: st.line, band: st.band, bands: st.bands, paint: st.paint, halftone: st.halftone, paper: st.paper, twos: st.twos, shafts: k.shafts || 0, tone: k.tone, exposure: k.exposure, envGain: k.skyLight, keyGain: k.keyLight, lampGain: k.lampLight, learned: k.learned ?? 1, nights: k.nights || 0,
      petals: k.petals ?? 1, motion: k.motion || 0, lens: k.lens || 0, halation: k.halation || 0, hand: less ? 0 : k.hand || 0, shutter: S.mode !== 'edit', ...gradeOf(k, st), ...(above.fog != null ? { fog: above.fog } : {}) });
    if (E.LOW && !!k.phone !== !!thrifty) { thrifty = !!k.phone; E.crowd.cut = thrifty ? 96 : null; E.crowd.shadeCut = thrifty ? 32 : null; }      // (what stands still is laid together in squares of that size, so that on a phone what is behind one's back is not drawn, nor what the shadows' map does not reach: render/purse.js)
    if (E.meadow?.on) regrass(all);
    E.P.setGravity(s.gravity); applyRig(); if (S.mode === 'edit' && !E.physics.here(engineOf())) E.physics.fetch(engineOf()).then(arrived); life.settings(k, live.over(), live.falls());
    if (ground && lie && !groundDirty) { lie.water = s.water; fill(); }
  }
  // the water's settings are only numbers to it; from none to some waves it is made anew
  const fill = () => { const list = breakers(); if (S.terrain?.water != null && ((hasWaves(lie.water) || !!list) !== !!E.sea || !!list !== !!E.sea?.breaks || (!list && !!E.sea && isOpen(lie.water) !== !!E.sea.open))) { lie.breaks = list; E.fillWater(ground, lie); seeFar(); } else { if (list) E.sea?.breaks?.set(list); E.sea?.set(lie.water); } };
  // lines in the sea along which waves break (surf/), as numbers. What works them out is fetched when a world first has some; the water is made again with them in it when it is here
  function breakers() { const d = doc(); if (hasBreaks(d) && !surf.is) { surf.need(hasSurfers(d)).then(() => { if (hasBreaks(doc()) && ground && lie && !groundDirty) fill(); for (const e of store.list()) if (e.c?.surf && S.mode === 'edit' && S.nodes.has(e.id)) rebuild(e.id); arrived(true); }, (err) => { console.error('could not fetch the breaking waves', err); failed = true; arrived(true); }); return null; } return breaksFor(d); }
  let failed = false;
  // how far the view goes: a close camera sees near things whole and need not see far; a sea goes on to the horizon
  const seeFar = () => { const close = S.mode === 'play' && doc().settings.camera.mode === 'shoulder', g = doc().settings.ground, wide = Math.max(g.type !== 'none' && g.land !== 'flat' ? Math.max(900, (g.size / 2 + (g.vista || 0)) * 1.6) : 900, E.sea && S.terrain?.sea ? 4200 : 0); E.nearMin = close ? 0.1 : undefined; E.far = close && wide <= 900 ? 120 : wide; };
  // whose light this is: the clock's, or the light the world's set was baked under
  function applyRig() {
    let rig = null, set = null; if (doc().settings.look.sky === 'set') for (const n of S.nodes.values()) if (n.set && n.ent?.set?.rig) { rig = n.ent.set.rig; set = n.ent.set; break; }
    { const d = doc(), on = d.settings.look.sky === 'photo' && d.sky; if (on) rig = (S.photo ||= createPhotoSky(E)).rig(d.sky, d.settings.look.skyTurn); else if (S.photo) S.photo.rig(null); }
    E.rig = rig; S.set = set; E.place = set;
    { const d = doc(), w = d.settings.water || {}, c = w.colour || [0.07, 0.25, 0.27], lin = (v) => Math.pow(Math.max(0, v), 2.2); E.swimmable((!!d.settings.ground?.water || d.settings.world.source === 'landscape') && d.order.some((id) => d.entities[id].c?.swim)); E.waterLook = { colour: { x: lin(c[0]), y: lin(c[1]), z: lin(c[2]) }, clear: w.clear ?? 6 }; }      // (what an eye under water sees: deep/below.js)
  }

  // Make the document real. Everything of the last load is taken down first.
  // Another world has taken this one's place: let go of the models and baked places that it had and the new one has not, so that a
  // visit to one big world is not paid for in memory for the rest of the day. Asked again a little later while things are still arriving.
  let tidying = 0, asked = 0, gone = { models: 0, pictures: 0 };
  // The pictures of what nothing is made of any more are let go a little after the last change, so that trying one after another fetches none twice.
  let trimming = 0; const trimSurfaces = (wait, spare) => { clearTimeout(trimming); trimming = setTimeout(() => E.surfaces.trim(spare), wait); };
  E.surfaces.on.pictures = () => trimSurfaces(4000);      // (what arrives after everybody has changed their mind is let go of too)
  const tidy = (again) => { if (again) asked++; else { asked = 0; gone = { models: 0, pictures: 0 }; } if (asked > 150) return; clearTimeout(tidying); tidying = setTimeout(() => {      // (asked again for three minutes at most)
    if (S.loading) return tidy(true);      // (half a world stands: what the rest of it is made of is not to be thrown away)
    // the models go first, and without waiting for a place that is still arriving: its pictures are being unpacked just now, and
    // on a phone the old world's and the new one's together may be more than there is room for
    const keep = new Set(); for (const e of E.entities) { const f = e.def && (e.def.mesh || e.def.glb) ? E.assets.file(e.def) : null; if (f) keep.add(f); }
    E.surfaces.trim(0); const r = E.assets.trim(keep), folk = E.people.trim?.() ?? 0; if (r === -1 || folk === -1) return tidy(true);
    gone.people = (gone.people || 0) + folk; gone.models += r.models; gone.pictures += r.pictures; S.tidied = { ...gone, sets: 0, at: Date.now() };
    if (S.waiting().length) return tidy(true);      // a baked place that nothing stands in any more is looked for once the one arriving is here
    let sets = 0; for (const name of E.sets.loaded()) if (!E.entities.some((e) => e.set && e.set.name === name) && E.sets.drop(name)) sets++;
    S.tidied = { ...gone, sets, at: Date.now() };
  }, 1200); };
  S.tidy = () => tidy(false);
  // A place can be held back: it is in the world, and is not fetched until it is asked for. (A page that opens on a world this
  // device has never managed to fetch does not start on it unasked: it may be what the last visit died of.)
  S.hold = (name) => { parked.add(name); }; S.held = () => [...parked]; S.unhold = () => { parked.clear(); };
  // a place that could not be fetched, or was held back, is asked for (sets.js forgets a failed fetch, so this starts it afresh)
  S.retry = () => { parked.clear(); let n = 0; for (const e of store.list()) { if (e.hidden || !e.kind.startsWith('set:') || E.sets.ready(e.kind.slice(4))) continue; const p = E.sets.progress(e.kind.slice(4)); if (p && p.stage !== 'failed') continue; rebuild(e.id); n++; } return n; };
  // (A step at a time: between two of them whoever runs it may let the page breathe. It says how far along it is: [what is being done, how many of them are done, of how many])
  // (what of carved ground takes long goes first, some rows at a time: buildGround then finds it done. land/erosion.js keeps the last lands it worked out)
  function* carving() {
    const g = doc().settings.ground; if (!isCarved(g) || sourceOf(doc().settings) || (ground && ground.key === keyOf(footprints(store.list())))) return; const L = createTerrain(g, doc().settings.water).eroded; if (L?.slowly) yield* L.slowly(skinSize(E));
  }
  function* laying(mode) { due = false; E.compiled?.keep(); E.buildings?.hold(true); E.quality?.fresh?.(); E.see?.forget();      // (another world, or this one begun again: the governor lets go of what it learned about the last)
    S.game?.hush?.(); live.end(); moved.clear(); stopStream(); S.surfers?.dispose(); S.surfers = null; S.riders?.dispose(); S.riders = null; S.flyers?.dispose(); S.flyers = null; S.divers?.dispose(); S.divers = null; E.dived = false; S.others?.dispose(); S.others = null; S.racing?.dispose(); S.racing = null; E.sea?.waves?.breaks?.day?.(null); E.surfaces.know(E.assets.manifest.materials, doc().materials);
    { let n = 0; for (const node of [...S.nodes.values()]) { destroy(node); if (!(++n % 16)) yield ['ground', 0, 1]; } } for (const e of shots) E.remove(e); shots.length = 0; S.wantPlay = false; life.clear();
    // (the physics may change only while nothing is in it. Jolt gives each world a fresh one of its own; as long as it is Rapier before and after, the ground may stay where it is: buildGround)
    if (ground && (E.physics.now === 'jolt' || (engineOf() === 'jolt' && E.physics.here('jolt')))) { E.surfaces.leave(ground.mesh); E.removeMesh(ground); ground = null; } E.physics.fetch(engineOf()).then(arrived); E.physics.use(engineOf(), { gravity: doc().settings.gravity });
    S.mode = mode; S.hero = null; S.game = null; E.skids?.clear(); E.xray = S.mode === 'edit' ? E.xray : false; E.rescue = mode !== 'play';
    I.setMode(mode === 'play' ? 'play' : 'edit'); const waiting = groundDirty; groundDirty = true; applySettings(true); yield ['ground', 0.05, 1]; for (const f of carving()) yield ['ground', 0.05 + 0.55 * f, 1]; for (const f of groundSteps(!waiting)) yield ['ground', 0.6 + 0.35 * (f || 0), 1]; yield ['ground', 1, 1];
    patched = 0; { const all = store.list(); let n = 0; for (const e of all) { const m = e.kind.startsWith(MODEL) && doc().models?.[e.kind.slice(MODEL.length)]; if (m) try { for (const _ of building(m)) yield ['things', n, all.length]; } catch { /* build() says so */ } try { build(e); } catch (err) { console.error('could not build', e.id, e.kind, err); } if (!(++n & 1)) yield ['things', n, all.length]; } }
    E.softs.watched = () => (S.mode === 'play' && !E.fixedCam && S.game?.player && !S.game.player.gone ? S.game.at(S.game.player) : null);
    if (mode === 'play') {
      { const at = pointedAt(doc()); for (const n of S.nodes.values()) if (n.ent && at.has(n.id)) n.ent.node.userData.keep = true; }      // (drawn however far off they are: render/see.js)
      yield ['game', 0, 1]; startGame(); S.surfers = S.game.surf && surf.shows ? surf.shows.createSurfers(E, S.game) : null; S.riders = S.game.slope ? createSnowriders(E, S.game) : null; S.flyers = S.game.air ? createFlyers(E, S.game) : null; S.divers = S.game.deep ? createDivers(E, S.game) : null; S.racing = S.game.race ? createRacing(E, S.game, { paint: S.mine?.paint || null }) : null; if (S.racing) { S.racing.guide = S.mine?.guide || 'brakes'; S.racing.look(S.mine?.view || 'behind'); }
      const c = doc().settings.camera, top = c.mode === 'top', side = c.mode === 'side'; arm.v = [0, 0, 0]; cam.yaw = side ? 0 : c.yaw * RAD; cam.pitch = (top ? Math.max(c.pitch, 58) : c.pitch) * RAD; cam.dist = portrait() ? c.dist * 1.34 : c.dist; cam.fov = Math.min(78, (c.fov || 34) * (portrait() ? 46 / 34 : 1)) * RAD; wish.dist = cam.dist; boom.start();
      const f = S.game.focus(); if (f) { const p = f.walker ? [f.walker.x, f.walker.y, f.walker.z] : f.pos; cam.tx = p[0]; cam.tz = p[2]; cam.ty = p[1] + 1; if (c.mode === 'chase' || c.mode === 'shoulder') cam.yaw = (f.walker ? f.walker.yaw : f.yaw ?? 0) + Math.PI; if (c.mode === 'shoulder') { cam.pitch = 0.02 + Math.max(0, c.pitch - 26) * RAD; cam.dist = c.dist;      // (at the shoulder the view starts level; a world whose camera pitch is more than the usual 26 looks down by the difference)
        const r = shoulder(p, cam.yaw); cam.tx = r[0]; cam.ty = r[1]; cam.tz = r[2]; } }      // chasing starts from behind
    } else { E.overlayHold = false; E.hero = null; E.lamp = null; E.lampCol = null; if (S.selected && !store.get(S.selected)) S.selected = null; if (S.selected) tint(S.selected, true); }
    seeFar();
    yield ['land', 0, 1]; applyRig(); lampsDirty = true; { let most = 1; for (const left of startStream()) { most = Math.max(most, left); yield ['land', 1 - left / most, 1]; } } yield ['land', 1, 1]; if (E.meadow?.on) E.meadow.stand(standing());
    // what is heard (audio/gamesound.js, given by whoever made the scene): a game has its music, its air and its effects; the editor is quiet
    if (mode === 'play') S.sound?.start(S.game, live.now().sound, { stone: doc().settings.ground.type === 'concrete' || store.list().some((e) => e.kind.startsWith('set:')), score: (doc().score && S.game?.taps ? S.game.taps.backing(doc().score) : doc().score) || null }); else S.sound?.stop();      // (a song that is tapped along to is played without the part that whoever plays strikes: engine/play/taps.js)
    if (spoilt) { spoilt = false; return yield* laying('play'); }
    S.on.mode?.(mode);
  }
  // All at once, as a test, a tool or a server wants it: when this returns the world stands
  let laid = null, turnOf = 0;      // (laid: the steps of a load that somebody is taking in small pieces)
  S.load = (mode = S.mode) => { turnOf++; laid = null; S.loading = null; for (const _ of laying(mode)); E.buildings?.hold(false); };
  // ...and at a stroke what is left of one that is under way: somebody needs the whole world now
  S.finish = () => { if (!laid) return; const it = laid; laid = null; while (!it.next().done); };
  // The same for a page that somebody is looking at: in pieces no longer than a frame or two, so that the loading screen goes on moving and a finger is heard; then what is still on
  // its way is waited for, the shaders of the first picture are compiled, and it is drawn once, unseen. Nothing moves meanwhile (E.hold).
  //   await S.begin('play', { tell(what, done, of), laid() })  -> true, or false if another world was begun meanwhile      (laid: everything stands, nothing has been drawn: the place to turn the camera)
  // what: 'ground' 'things' 'game' 'land' 'arriving' 'near' 'shaders' 'picture'
  // From the moment a world is asked for nothing moves and nothing is drawn (E.hold), until it stands (S.begin) or S.goOn() is called: what was seen last stays on the screen, behind whatever is
  // shown before it. Whoever knows that a world will come before it is there, because making it takes long as well, calls S.halt() first (studio/ui/loading.js open)
  let wasHeld = false; S.halt = (mode = S.mode) => { if (!S.loading) wasHeld = !!E.hold; S.loading = mode; E.hold = true; }; S.goOn = () => { if (!S.loading) return; S.loading = null; E.hold = wasHeld; };
  S.loading = null; const breathe = () => (globalThis.scheduler?.yield ? scheduler.yield() : new Promise((go) => { const c = new MessageChannel(); c.port1.onmessage = () => { c.port1.close(); go(); }; c.port2.postMessage(0); }));
  S.begin = async (mode = S.mode, { tell = () => {}, laid: stands = () => {}, slice = 22, wait = 20000 } = {}) => {
    S.halt(mode); const mine = ++turnOf, late = () => mine !== turnOf; let t = performance.now(); const pause = async () => { if (performance.now() - t < slice) return; await breathe(); t = performance.now(); };
    try {
      if (mode === 'play' && S.lifelikeComing() > 0) { await S.lifelikeHere(Math.max(wait, 9000)); if (late()) return false; t = performance.now(); }      // (see S.lifelikeHere)
      const it = laid = laying(mode); for (;;) { if (laid !== it) break; const r = it.next(); if (r.done) break; tell(...r.value); await pause(); if (late()) return false; } if (laid === it) laid = null; stands();
      // (models and people that have not come yet: as they come. Who takes too long comes later, as anything added to a world does)
      const count = () => (E.assets.held?.arriving || 0) + (E.people?.coming?.() || 0) + (E.lifelike?.coming?.() || 0) + (E.surfaces.drawing?.() || 0) + S.waiting().length + (S.wavesComing() ? 1 : 0); let most = count(); const from = performance.now(); while (most && performance.now() - from < wait) { const n = count(); most = Math.max(most, n); tell('arriving', most - n, most); if (!n) break; await new Promise((go) => setTimeout(go, 60)); if (late()) return false; }
      if (E.standing) await Promise.race([E.standing(), new Promise((go) => setTimeout(go, 1500))]); if (late()) return false; t = performance.now();
      // (what the first picture needs of the land, and would hold the page for if it were made while that is drawn: houses cut, grass laid)
      if (E.ahead && !E.lost) { let far = 0; for (const f of E.ahead()) { far = Math.max(far, f); tell('near', far, 1); await pause(); if (late()) return false; } }      // (a stage of its own: it comes after what was waited for, and no stage is told twice. Several things are done in it, each counting for itself: what is told only goes forward)
      if (E.prepare && !E.lost) { tell('shaders', 0, 1); await breathe(); await E.prepare((done, of) => tell('shaders', done, of)); if (late()) return false; tell('picture', 0, 2); await breathe(); E.look1?.(); tell('picture', 1, 2); await breathe(); if (late()) return false; E.look1?.(); tell('picture', 2, 2); }
      return true;
    } catch (err) { console.error('could not put the world up', err); return !late(); } finally { if (!late()) { E.buildings?.hold(false); S.goOn(); E.quality?.fresh?.(); } }
  };
  // The game that plays this world (play/game.js), with the scene as its host: the scene owns what is seen, the game what happens.
  function startGame() {
    const things = new Map();
    // (a thing hidden in the document waits: the game keeps it only if something can bring it, and takes its body out of the world either way)
    for (const n of S.nodes.values()) { const e = store.get(n.id); if (!e) continue; things.set(n.id, { id: n.id, e, node: n, body: n.ent?.body || n.fig?.body || null, def: n.ent?.def || null, size: S.sizeOf(n.id), ...(e.hidden ? { waits: true } : {}) }); }
    S.game = createGame({
      forgets: 3000,      // (a game that goes on for hours does not hold on to everything that ever happened in it)
      dice: S.dice?.(),      // (given by the page: what falls by chance falls otherwise each time a person plays; a check always has the same luck)
      mine: S.mine ? { ...S.mine } : null,      // (what whoever plays has chosen for themselves, given by the page: { sea, board, eyes }, play/surf.js)
      P: E.P, doc: doc(), things, terrain: S.terrain, source: sourceOf(doc().settings), weather: () => E.weather, clock: () => S.sound?.clock?.() || null, late: () => E.soundLate || 0, sea: E.sea ? { waves: E.sea.waves, now: () => E.sea.clock, wake: (o) => E.sea?.wake(o), stir: (x, z, r, much) => E.sea?.open?.stir(x, z, r, much) } : null, defOf: (T) => T.node?.ent?.def, fx: (name, T, data) => { life.fx(name, T, data); if (S.divers && T?.swim && (name === 'bubbles' || name === 'dive' || name === 'kick')) S.divers.breathes(T, name === 'bubbles' ? 1 : 2); if (name === 'struck') return; landed(name, T); S.sound?.event(name, T, data); S.on.fx?.(name, T, data); },
      input: () => S.hands || { move: I.move(), a: I.held.a, b: I.held.b, camYaw: cam.yaw, go: I.pad?.go || 0, stop: I.pad?.stop || 0 },      // (S.hands: somebody else plays, as the test player does: { move, a, b, camYaw })
      // someone to answer for the people in it (play/voice.js): S.voice({ messages, signal, who }) -> text, given by whoever made the scene
      voice: (req) => (S.voice ? S.voice(req) : null), canVoice: () => !!S.voice && (S.canVoice ? !!S.canVoice() : true),
      // someone who stood becomes someone who walks: the standing figure goes, a walker in the same clothes takes its place
      walker(T, o) {
        const n = T.node, e = T.e; n.fig?.destroy(); n.fig = null; T.body = null;
        n.hero = dress(E, createWalker(E.P, { ...o, pos: e.pos, yaw: e.rot[1] * RAD, owner: { docId: e.id, name: e.name } }), { who: e.kind.slice(7), role: e.p.role, hue: e.p.hue, tone: e.p.tone, cloth: e.p.cloth, tall: e.p.tall, staff: e.p.staff, rim: !!e.c?.surf, ...madeOf(e) });
        return n.hero;
      },
      // an animal that stood becomes one that goes
      steed(T, o) { const n = T.node, e = T.e; if (!E.animals.has(e.kind.slice(7))) return null; n.fig?.destroy(); n.fig = null; T.body = null; n.hero = dressSteed(E, createSteed(E.P, { ...o, ...steedOf(e, E.assets.manifest), pos: e.pos, yaw: e.rot[1] * RAD, owner: { docId: e.id, name: e.name } }), beastLook(e)); return n.hero; },
      kinematic(T) { E.P.kinematic(T.body); if (T.node.ent) T.node.ent.fixed = false; },
      // what a sling throws: a rubber ball of a given weight, sent on its way; it stays in the world until play ends
      launch(o) { const made = KIT['shape:ball'].make({ radius: o.radius, color: [0.13, 0.14, 0.16], mat: 'rubber' }); made.def = { ...made.def, mass: o.mass, restitution: 0.2 };
        const ent = E.make(made, { pos: [o.pos[0], o.pos[1] - o.radius, o.pos[2]], body: 'dynamic', kind: 'shape:ball', name: 'Shot' }); ent.body.enableCcd(true); ent.body.setLinvel({ x: o.vel[0], y: o.vel[1], z: o.vel[2] }, true); shots.push(ent); return { body: ent.body }; },
      seated(S2, T) { const n = S2.node, e = store.get(S2.id); if (!n?.ent?.def.seat || !e) return; n.driver?.destroy(); n.driver = null; seatIn(n, e, T ? store.get(T.id) : null); },      // (somebody has got in, or out again)
      show(T, on) { const n = T.node; if (n.ent) { n.ent.hidden = !on; n.ent.body?.setEnabled(on); } if (n.hero) { n.hero.hidden = !on; n.hero.body.body.setEnabled(on); } if (n.fig) { n.fig.hidden = !on; n.fig.body?.setEnabled(on); } },
      // a wall raised in play: planks standing where they were asked for, until play ends
      raise(o) { const made = KIT['shape:box'].make({ size: o.size, color: [0.60, 0.45, 0.28], mat: 'wood' }); shots.push(E.make(made, { pos: o.pos, quat: eulerQuat([0, o.yaw / RAD, 0]), body: 'fixed', kind: 'shape:box', name: 'Wall' })); },
      // a building put up in play (a settlement): the kit's own, as it comes, standing until play ends
      spawn(o) { const k = KIT[o.kind]; if (!k) return; const made = k.make(Object.fromEntries(Object.entries(k.params).map(([n, f]) => [n, structuredClone(f.d)])), {}); shots.push(E.make(made, { pos: o.pos, quat: eulerQuat([0, (o.yaw || 0) / RAD, 0]), body: 'fixed', kind: o.kind, name: k.label })); },
      // a thing that waited is put up where the player wants it (play/raise.js). It is made anew there, for a house reads the ground it stands on; no grass grows through it from now on
      put(T) { moved.set(T.id, T.e); if (T.node) destroy(T.node); T.node = build(T.e); T.body = T.node.ent?.body || null; stand(); },
      settings: (news, now) => live.hear(news, now), plan: (req) => (S.plan ? S.plan(req) : null), canPlan: () => !!S.plan && !!S.canPlan?.(),      // (what changes as it is played; and the days of the people who live here, by Claude where the player has said yes: studio/planner.js)
      minds: S.minds || null,      // the networks a car with a Mind learns on (mind/net.js), given by whoever made the scene
      limps: () => E.tech.on('ragdolls'), softens: () => E.tech.on('softbodies'), windy: () => E.tech.on('wind'), soft(T, sim) { if (!T.node?.ent?.soft) return; if (sim) E.softs.live(T.node.ent, sim); else E.softs.still(T.node.ent); }, reach: E.LOW || E.SOFT ? 10 : 20,      // what is soft is drawn where its simulation has it (render/soft.js)
    });
    S.hero = S.game.player?.walker || null;
    if (!S.game.player) I.setMode('roam');      // nobody to play as: the view is a map, slid about with a finger
    E.overlayHold = !!S.game.ring || S.game.arms || !!S.game.raising;
    { const from = S.from; S.from = null; if (from) try { S.game.goOn?.(from); } catch (err) { spoilt = true; console.error('could not go on from what was kept', err); } }      // (S.from: what was kept of an earlier game: it goes on from there. play/progress.js, studio/saved.js)
  }
  let spoilt = false;      // what was kept could not be read: then the game begins anew
  // A place built beforehand arrives as files, and until it has there is no floor to stand on: play asked for before then starts when
  // the place is here (S.on.wait is told which it is waiting for). S.waiting(): the sets this world has that have not arrived.
  S.waiting = () => store.list().filter((e) => !e.hidden && e.kind.startsWith('set:') && !E.sets.ready(e.kind.slice(4))).map((e) => e.kind.slice(4));
  // S.wavesComing(): waves that break are on their way, or what they are drawn from is being made ready. Whoever shows how a world loads waits for them as for the people in it.
  S.wavesComing = () => !!E.sea?.arriving || (hasBreaks(doc()) && !surf.is && !failed);
  // What moves this world. Jolt is fetched when a world first asks for it: play waits for it, and goes on Rapier when it cannot be had.
  const engineOf = () => physicsOf(doc()), coming = () => (!E.physics.here(engineOf()) && !E.physics.failed) || surfing() || S.lifelikeComing() > 0;
  // (what works out breaking waves, and what draws those who ride them, is fetched when a world first has some: play waits for it)
  const surfing = () => { const d = doc(); if (!hasBreaks(d) || failed || (surf.is && (surf.shows || !hasSurfers(d)))) return false; surf.need(hasSurfers(d)).then(() => arrived(true), (err) => { console.error('could not fetch the breaking waves', err); failed = true; arrived(true); }); return true; };
  const arrived = (ok) => { if (!ok) S.on.fail?.('Jolt could not be fetched, so this world is played on Rapier: people do not go limp, and cloth hangs still.'); if (S.wantPlay && S.mode === 'edit' && !S.waiting().length && !coming()) S.play(); };
  // which of the techniques of the physics this world uses (techniques.js)
  E.tech.uses('jolt', () => engineOf() === 'jolt'); E.tech.uses('ragdolls', () => engineOf() === 'jolt' && store.list().some((e) => e.c?.ragdoll)); E.tech.uses('softbodies', () => engineOf() === 'jolt' && store.list().some((e) => /^shape:(cloth|softball)$/.test(e.kind)));
  S.play = () => { if (S.mode === 'play') return true; const w = S.waiting(); if (w.length || coming()) { S.wantPlay = true; S.on.wait?.(w); return false; } S.wantPlay = false; S.edit = { tx: cam.tx, ty: cam.ty, tz: cam.tz, yaw: cam.yaw, pitch: cam.pitch, dist: cam.dist }; put('play', 'play'); return true; };
  S.stop = () => { S.wantPlay = false; if (S.mode !== 'edit') { put('edit', 'stop'); if (S.edit) Object.assign(cam, S.edit); cam.fov = 34 * RAD; } };
  S.again = () => put('play', 'again');      // the same game from its beginning
  // How a world is put up: at once, or as whoever shows this page wants it done (S.loader(mode, why): studio/ui/loading.js, with S.begin). why: 'world' another one, 'land', 'play', 'again', 'stop'
  let due = false;      // (a world has been asked for, and nothing of it has been begun: what is changed in the file meanwhile is in it when it is)
  function put(mode, why) { if (S.loader) { S.halt(mode); due = true; S.loader(mode, why); } else S.load(mode); }

  // while a model is open on the bench it changes many times a second and nothing made from it is in view: those are remade when the bench closes
  let held = false; const stale = new Set();
  S.redraw = (id) => { if (S.nodes.get(id)) rebuild(id); };      // (somebody whose file has come, or gone)
  S.holdModels = (on) => { held = !!on; if (!held) { for (const kind of stale) for (const n of [...S.nodes.values()]) if (n.kind === kind) rebuild(n.id); stale.clear(); } };

  // ------------------------------------------------------------------------------------------------ following the document
  const afresh = new Set();      // things that follow the ground and have been moved
  let relay = 0;      // (when the cloths that lie over things are to be laid again)
  let lampsDirty = true;      // which things give light has changed: the list is made again before the next frame
  store.on((ch) => { E.wake(); lampsDirty = true;      // (engine.js, 'a still picture sharpens': a change to the world is drawn at once)
    if (ch.all) { S.selected = null; put('edit', 'world'); S.on.select?.(null); tidy(false); return; }
    if (due) return; S.finish();      // (a change to a world that is just being put up: the rest of it first)
    if (S.mode === 'play') return;                              // a run is not edited; the document is, and the next load shows it
    for (const op of ch.ops) {
      if (op.id === 'world') {
        if (String(op.path).startsWith('materials.')) { const mid = String(op.path).split('.')[1], ref = MAT + mid; E.surfaces.know(E.assets.manifest.materials, doc().materials); E.surfaces.changed(ref); trimSurfaces(4000);
          if (String(op.path).split('.').length < 3) { for (const n of [...S.nodes.values()]) { const e = store.get(n.id), m = n.kind.startsWith(MODEL) ? doc().models?.[n.kind.slice(MODEL.length)] : null; if (e && (Object.values(e.p || {}).includes(ref) || m?.shapes.some((x) => x.finish === ref))) rebuild(n.id); } if (doc().settings.ground.surface === ref) groundDirty = true; } continue; }      // a material changed: what is made of it shows it at once; one that came or went makes its things again
        if (String(op.path).startsWith('models.')) { const mid = String(op.path).slice(7), kinds = [MODEL + mid, ...Object.entries(doc().characters || {}).filter(([, ch]) => ch.extras.some((x) => x.model === mid)).map(([cid]) => 'figure:' + cid)]; for (const kind of kinds) { if (held) stale.add(kind); else for (const n of [...S.nodes.values()]) if (n.kind === kind) rebuild(n.id); } continue; }
        if (String(op.path).startsWith('characters.')) { const kind = 'figure:' + String(op.path).slice(11); if (held) stale.add(kind); else for (const n of [...S.nodes.values()]) if (n.kind === kind) rebuild(n.id); continue; }      // a character changed: everyone who is that character is made again      // a model changed: everything made from it is made again (once the modeler is done with it)
        if (String(op.path).startsWith('particles.')) { life.recipe(String(op.path).slice(10)); continue; }
        if (op.path === 'settings.world.land' && E.stream?.source?.swap && doc().settings.world.source === 'landscape') { const box = reland(E.stream.source, doc().settings); if (box !== false) E.stream.again(box); E.waterY = S.terrain.water ?? -1000; continue; }      // (a landscape that was worked on: only what has changed is made anew)
        if (String(op.path).startsWith('settings.world')) { put(S.mode, 'land'); return; }      // (another country, or another reach: everything is laid out anew)
        if (String(op.path).startsWith('things.')) { const kind = THING + String(op.path).slice(7); for (const n of [...S.nodes.values()]) if (n.kind === kind) rebuild(n.id); continue; }
        if (String(op.path).startsWith('trees.')) { const kind = TREE + String(op.path).slice(6); if (held) stale.add(kind); else for (const n of [...S.nodes.values()]) if (n.kind === kind) rebuild(n.id); continue; }      // a tree of the world's own was grown otherwise
        if (op.path === 'learned') continue;      // (worn at the next frame: S.wearLight)
        if (op.path === 'groom') { if (E.meadow?.on) E.meadow.groom(doc().groom); continue; }      // the grass was mown, trodden or sown
        if (op.path === 'settings.look.trees' || op.path === 'settings.look.grass' || (grownOnes() && /^settings\.look\.(blossom|autumn|snow)$/.test(op.path))) for (const n of [...S.nodes.values()]) if (PLANTED.test(n.kind)) rebuild(n.id);      // (the trees of the Plants shelf, grown or simple, in the season the world is in)
        if (op.path === 'settings.look.grass') groundDirty = true; if (GRASSY.test(op.path) && E.meadow?.on && bladed()) { regrass(); continue; }
        if (String(op.path).startsWith('settings.ground') || op.path === 'settings.water.level') groundDirty = true; else applySettings();
        for (const id of op.moved || Object.keys(op.restore || {})) { const n = S.nodes.get(id), e = store.get(id); if (n && e) place(n, e); }      // the land changed shape and took these with it
        continue;
      }
      const e = store.get(op.id), node = S.nodes.get(op.id);
      if (op.op === 'remove' || !e) { if (node) { if (node.flat || SPREAD.test(node.kind) || KIT[node.kind]?.follows) groundDirty = true; destroy(node); } if (S.selected === op.id) { S.selected = null; S.on.select?.(null); } continue; }
      if (op.op === 'add' || !node) { build(e); if (FLAT.test(e.kind) || e.kind.startsWith('build:') || KIT[e.kind]?.follows) groundDirty = true; continue; }
      if (op.op !== 'set') continue;
      const root = String(op.path).split('.')[0];
      if (root === 'pos' || root === 'rot') { place(node, e); if (node.flat) groundDirty = true; if (/^(water|creature):/.test(e.kind)) life.build(e, node); if (KIT[e.kind]?.follows && !S.terrain?.flat) { afresh.add(op.id); dirtyAt = performance.now(); } }      // (a building reads the ground under it: made anew where it has been put, once the dragging has stopped)
      else if (root === 'c') { if (/^c\.sail\b/.test(op.path)) rebuild(op.id); else life.build(e, node); }      // (the sail is part of how a boat looks)
      else if (root === 'hidden') { life.build(e, node); if (node.ent) node.ent.hidden = e.hidden; if (node.fig) node.fig.hidden = e.hidden; if (node.flat) groundDirty = true; }
      else if (root === 'scale' || root === 'p' || root === 'body') { rebuild(op.id); trimSurfaces(4000); if (FLAT.test(e.kind) || e.kind.startsWith('build:') || KIT[e.kind]?.follows) groundDirty = true; }
    }
    if (ground && lie && !groundDirty && (E.sea?.breaks || hasBreaks(doc())) && ch.ops.some((o) => o.id !== 'world' && isBreak(store.get(o.id)?.kind || o.entity?.kind || KIND))) fill();      // (a line of breaking waves came, went or was moved)
    // (what stands under a cloth was moved, or the cloth itself: it is laid again once the hand rests)
    if (ch.ops.some((o) => o.id !== 'world' && !/^(c|name|locked)\b/.test(String(o.path || ''))) && [...S.nodes.values()].some((n) => n.kind === 'shape:throw')) relay = performance.now() + 320;
    patched = 0; if (groundDirty) dirtyAt = performance.now(); else if (E.meadow?.on) stand();
  });

  // ------------------------------------------------------------------------------------------------ picking and selecting
  // what is under a point of the canvas: { id, point, normal } (id null for the ground or nothing)
  S.pick = (x, y) => {
    const hit = E.pick(x, y, S.hero?.body.body); if (!hit) return null;
    const o = hit.owner; return { id: o?.data?.id ?? o?.docId ?? null, point: hit.point, normal: hit.normal, dist: hit.dist };
  };
  // where a ray through a canvas point meets the level plane at height y (null if it runs away from it)
  S.onPlane = (x, y, height = 0) => { const r = E.rayAt(x, y); if (Math.abs(r.dir[1]) < 1e-4) return null; const t = (height - r.origin[1]) / r.dir[1]; return t > 0 && t < 2000 ? [r.origin[0] + r.dir[0] * t, height, r.origin[2] + r.dir[2] * t] : null; };
  S.select = (id) => { if (S.selected === id) return; if (S.selected) tint(S.selected, false); S.selected = id && store.get(id) ? id : null; if (S.selected) tint(S.selected, true); S.on.select?.(S.selected); };
  // size of a thing as it stands: [w, h, d] metres
  S.sizeOf = (id) => { const n = S.nodes.get(id), e = store.get(id); if (!n || !e) return [1, 1, 1]; const s = (n.ent || n.fig)?.def?.size || [0.64, 1.75, 0.64]; return s.map((v) => v * (e.scale || 1)); };
  // look at a thing (or everything) from a comfortable distance
  S.frame = (id) => {
    const e = id && store.get(id);
    if (e) { const s = S.sizeOf(id), r = Math.hypot(s[0], s[1], s[2]) / 2; cam.tx = e.pos[0]; cam.ty = e.pos[1] + s[1] / 2; cam.tz = e.pos[2]; cam.dist = clamp(r / Math.tan(cam.fov / 2) * 1.5, 1.2, 300); return; }
    // A world filmed from the shoulder is looked at from there in the editor too: behind whoever is played, a little further back than
    // in play. (From high up and far off, a lane between houses is roofs and dark: it looks as if nothing had arrived.)
    const view = doc().settings.camera, hero = view.mode === 'shoulder' ? (store.list().find((x) => !x.hidden && x.c && x.c.player) || store.list().find((x) => !x.hidden && x.kind.startsWith('figure:'))) : null;
    if (hero) { cam.tx = hero.pos[0]; cam.ty = hero.pos[1] + 1.45; cam.tz = hero.pos[2]; cam.yaw = (hero.rot[1] || 0) * RAD + Math.PI; cam.pitch = 0.09 + Math.max(0, view.pitch - 26) * RAD; cam.dist = clamp(view.dist + (portrait() ? 1.6 : 0.8), 2.5, 14); return; }
    let lo = [1e9, 1e9], hi = [-1e9, -1e9], n = 0; for (const x of store.list()) { if (SPREAD.test(x.kind)) continue; lo = [Math.min(lo[0], x.pos[0]), Math.min(lo[1], x.pos[2])]; hi = [Math.max(hi[0], x.pos[0]), Math.max(hi[1], x.pos[2])]; n++; }
    if (!n) { cam.tx = 0; cam.ty = 0.5; cam.tz = 0; cam.dist = 12; return; }
    cam.tx = (lo[0] + hi[0]) / 2; cam.tz = (lo[1] + hi[1]) / 2; cam.ty = 0.6; cam.dist = clamp(Math.hypot(hi[0] - lo[0], hi[1] - lo[1]) * 0.75 + 6, 6, 300);
  };

  // How a world is first seen when it is opened: as its game begins, from half as far off again, so that whoever is played is there, and the grass at their feet. (Laid out from high above,
  // a large world is a map: no blade of it is to be seen, and nothing says where one starts.) One that is seen from above in play, or has nobody in it, is laid out whole
  // ---- the light a world has learnt (light/learn.js)
  let lightWorn; S.wearLight = () => { const q = (E.tight && isCarved(doc().settings.ground) ? null : doc().learned) || null;      /* (one picture more than carved land may have on such a card) */ if (q === lightWorn) return; lightWorn = q; if (!lightOnFile(q)) { E.learned.wear(q ? unpackLight(q) : null); return; } E.learned.wear(null); S.lightComes = patient((E.base || '') + lightFile(q.file), { name: q.file }).then((r) => r.text()).then((t) => { if (lightWorn === q) { E.learned.wear(unpackLight(JSON.parse(t))); E.wake?.(); } }).catch((err) => console.error('could not bring the light of', q.file, err)); };
  // where trees stand near a place, as what they take from the light: { x, z, tall, wide, color }
  S.treesNear = (x, z, far) => { const out = []; for (const n of S.nodes.values()) { const e = n.trees && store.get(n.id); if (!e || e.hidden) continue; const a = (e.rot?.[1] || 0) * RAD, c = Math.cos(a), s = Math.sin(a); for (const t of n.trees) { const X = e.pos[0] + t.pos[0] * c + t.pos[2] * s, Z = e.pos[2] - t.pos[0] * s + t.pos[2] * c; if (Math.hypot(X - x, Z - z) > far) continue; const K = SPECIES[t.doc.species]; if (!K) continue; const g = growthOf(t.doc.age), k = t.scale || 1; out.push({ x: X, z: Z, tall: K.tall * g.high * k, wide: K.wide * 2 * g.high * k, color: LEAFY[t.doc.species === 'cherry' ? 'cherry' : t.doc.season] || LEAFY.summer }); } } return out; };
  // the lamps that stand still near there, all that burn together: at dusk, or always (the larger group)
  const stillLamps = (mid, reach) => { const all = lightList().filter((a) => a.still).map((a) => ({ a, at: [...(a.at() || [0, -1e4, 0])] })).filter(({ at }) => Math.hypot(at[0] - mid[0], at[2] - mid[1]) < reach * 1.15 && at[1] > -1e3), dusk = all.filter(({ a }) => a.dusk), rest = all.filter(({ a }) => !a.dusk), take = dusk.length >= rest.length ? dusk : rest; return { lamps: take.map(({ a, at }) => ({ at, range: a.range, color: (a.linear || a.color.map(toLinear)).map((c) => c * a.strength) })), when: take === dusk ? 'dusk' : 'always' }; };
  // learn it anew: on(part 0..1, doing) is called as it goes. In slices between frames, so that the page stays alive. -> what goes into the world as `learned`
  S.learnLight = async (o = {}, on = () => {}) => {
    const all = store.list().filter((e) => !e.hidden && !/^(tree|nature|creature|mark|effect|water):/.test(e.kind)), who = all.find((e) => e.c?.player), near = who ? all.filter((e) => Math.hypot(e.pos[0] - who.pos[0], e.pos[2] - who.pos[2]) < 60) : all, mid = o.middle || (near.length ? [0, 2].map((k) => near.reduce((q, e) => q + e.pos[k], 0) / near.length) : [0, 0]);
    const reach = o.reach || Math.max(14, Math.min(48, near.map((e) => Math.hypot(e.pos[0] - mid[0], e.pos[2] - mid[1])).sort((a, b) => a - b)[Math.floor(near.length * 0.85)] + 8 || 24)), w = capture(E, S, { middle: mid, reach }), g = learn(Object.assign(w, stillLamps(mid, reach)), o); let r, t0 = performance.now(); for (;;) { const t = performance.now(); do r = g.next(); while (!r.done && performance.now() - t < (o.slice ?? 12)); if (r.done) break; if (o.stop?.()) return null; on(r.value.part, r.value.doing); await new Promise((f) => setTimeout(f, 0)); }
    S.learnt = { seconds: (performance.now() - t0) / 1000, lamps: r.value.lamps || 0, lamp: r.value.lamp, sky: r.value.sky, bounce: r.value.bounce, tris: r.value.tris, reach, middle: mid }; return packLight(r.value);
  };
  S.open = () => {
    const view = doc().settings.camera, who = store.list().find((x) => !x.hidden && x.c && x.c.player); cam.yaw = view.yaw * RAD; cam.pitch = clamp(view.pitch, 9, view.mode === 'top' || view.mode === 'iso' ? 46 : 21) * RAD;
    if (!who || view.mode === 'top' || view.mode === 'iso' || view.mode === 'shoulder') return S.frame(null);
    const full = clamp(view.dist * (portrait() ? 1.9 : 1.55), 7, 30), least = Math.min(view.dist, full), p = who.pos, h = E.heightAt; cam.tx = p[0]; cam.ty = p[1] + 1; cam.tz = p[2]; if (view.mode === 'side') cam.yaw = 0.12; else if (view.mode === 'chase') cam.yaw = (who.rot[1] || 0) * RAD + Math.PI;
    // (no wall and no hill between, as far as may be)
    const cp = Math.cos(cam.pitch), d = [Math.sin(cam.yaw) * cp, Math.sin(cam.pitch), Math.cos(cam.yaw) * cp]; E.P.refresh?.(); const hit = E.P.ray([p[0], cam.ty + 0.4, p[2]], d, full + 0.4, S.nodes.get(who.id)?.ent?.body || null, true, false);
    cam.dist = hit ? clamp(hit.dist - 0.4, least, full) : full; while (h && cam.dist > least && !(h(p[0] + d[0] * cam.dist, p[2] + d[2] * cam.dist) < cam.ty + d[1] * cam.dist - 1)) cam.dist = Math.max(least, cam.dist - 1);
  };

  // ------------------------------------------------------------------------------------------------ handles on the selected thing
  // a ring on the ground and three balls: turn (on the ring, at the thing's front), lift (above it), size (on the ring, to the side)
  const ringMB = new MB(), RN = 48; for (let i = 0; i < RN; i++) { const a0 = i / RN * 6.2832, a1 = (i + 1) / RN * 6.2832, c0 = Math.cos(a0), s0 = Math.sin(a0), c1 = Math.cos(a1), s1 = Math.sin(a1), r0 = 0.965; ringMB.quad([c0 * r0, 0, s0 * r0], [c1 * r0, 0, s1 * r0], [c1, 0, s1], [c0, 0, s0], [1, 1, 1]); }
  const ballMB = new MB(); ballMB.ball(0, 0, 0, 1, 1, 1, [1, 1, 1], 0, 8, 14);
  const G = { ring: E.overlayMesh(ringMB.finish(), [0.435, 0.878, 0.961, 0.95], 1), turn: E.overlayMesh(ballMB.finish(), [0.435, 0.878, 0.961, 0.95], 2), lift: E.overlayMesh(ballMB.finish(), [0.96, 0.95, 0.90, 0.95], 2), size: E.overlayMesh(ballMB.finish(), [0.79, 0.655, 1.0, 0.95], 2) };
  // where the handles are, in the world; null when nothing is selected
  S.handles = () => {
    const e = S.selected && store.get(S.selected); if (!e || S.mode !== 'edit') return null;
    const s = S.sizeOf(e.id), r = Math.max(0.35, Math.hypot(s[0], s[2]) / 2 + 0.22), yaw = e.rot[1] * RAD, k = (cam.dist * 0.0125 + 0.015) * (I.touch ? 1.3 : 1), scalable = store.cat.kinds[e.kind]?.scalable;
    const at = { center: e.pos, r, k, turn: [e.pos[0] + Math.sin(yaw) * r, e.pos[1] + 0.02, e.pos[2] + Math.cos(yaw) * r], lift: [e.pos[0], e.pos[1] + s[1] + k * 2.6 + 0.12, e.pos[2]] };
    if (scalable) at.size = [e.pos[0] + Math.sin(yaw + 2.2) * r, e.pos[1] + 0.02, e.pos[2] + Math.cos(yaw + 2.2) * r];
    return at;
  };
  // which handle is under a canvas point, if any: 'turn' | 'lift' | 'size'
  S.handleAt = (x, y, reach = 30) => { const h = S.handles(); if (!h) return null; let best = null, bd = reach; for (const name of ['lift', 'turn', 'size']) { if (!h[name]) continue; const p = E.project(h[name]); if (!p) continue; const d = Math.hypot(p[0] - x, p[1] - y); if (d < bd) { bd = d; best = name; } } return best; };

  // ------------------------------------------------------------------------------------------------ the player, in play
  S.press = (name) => S.game?.press(name);
  S.strike = () => S.game?.press('a');
  S.hits = () => S.game?.hits || 0;

  // ------------------------------------------------------------------------------------------------ the camera at the shoulder
  // Close behind whoever is played, at shoulder height and a little to the right, on an arm: the arm shortens rather than let a
  // wall come between, and everything it does is eased (critically damped: it arrives without overshooting).
  const SHOULDER = { up: 1.5, side: 0.4 }, arm = { v: [0, 0, 0], side: 0.4 }, boom = createBoom(), wish = { dist: 0 }, duel = { w: 0, hold: 0, wait: 0, off: 0.5, mid: [0, 0] };
  // where the camera looks from behind a point p with the camera's yaw: beside the head, pulled in if a wall is there
  function shoulder(p, yaw, ease = 1) {
    // (over the right shoulder; in a fight, over the one on the side the view leans to, and further out)
    const far = duel.w > 0.3 ? 0.62 : SHOULDER.side, sg = duel.w > 0.3 ? Math.sign(duel.off) : I.mine.side === 'left' ? -1 : 1;
    const cy = Math.cos(yaw), sy = Math.sin(yaw), head = [p[0], p[1] + SHOULDER.up, p[2]], hit = E.P.ray(head, [cy * sg, 0, -sy * sg], far + 0.3, S.hero?.body.body, true, false);
    const room = hit ? Math.max(0, hit.dist - 0.3) : far; arm.side += (sg * Math.min(far, room) - arm.side) * Math.min(1, ease * (duel.w > 0.3 ? 0.4 : 1));
    return [head[0] + cy * arm.side, head[1], head[2] - sy * arm.side];
  }
  function shoulderCam(p, dt) {
    const c = doc().settings.camera, goal = shoulder(p, cam.yaw, Math.min(1, dt * 8)), w = 11, t = [cam.tx, cam.ty, cam.tz];
    // (worked out exactly for the time that has passed, not stepped: stepped, it flew apart below fourteen pictures a second)
    const e = Math.exp(-w * dt); for (let i = 0; i < 3; i++) { const d = t[i] - goal[i], q = arm.v[i] + w * d; t[i] = goal[i] + (d + q * dt) * e; arm.v[i] = (arm.v[i] - w * q * dt) * e; }
    cam.tx = t[0]; cam.ty = t[1]; cam.tz = t[2];
    // the arm: from where it looks, back along the view; whatever it meets, it stops short of
    const cp = Math.cos(cam.pitch), dir = [Math.sin(cam.yaw) * cp, Math.sin(cam.pitch), Math.cos(cam.yaw) * cp], full = portrait() ? c.dist * 1.2 : c.dist, hit = E.P.ray(t, dir, full + 0.35, S.hero?.body.body, true, false);
    const want = hit ? Math.max(0.45, Math.min(full, hit.dist - 0.3)) : full;
    cam.dist = want < cam.dist ? want : cam.dist + (want - cam.dist) * Math.min(1, dt * 3.5);      // in at once, out at leisure
  }

  // ------------------------------------------------------------------------------------------------ two who fight
  // From straight behind, whoever is played hides whoever they fight. So while somebody stands before them the view leans round to
  // where both can be seen, as far as there is room for the camera, and looks between the two. A hand on the view has the say: after
  // that it is left alone for a while.
  // a blow that lands is felt: whoever takes it flares for a moment, and the view gives a little
  const calm = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches, jolt = { w: 0, flares: [] };
  function landed(name, T) {
    if ((name !== 'hurt' && name !== 'block') || !T?.walker?.mover) return; if (!calm) jolt.w = Math.min(1, jolt.w + (name === 'block' ? 0.3 : 0.75)); const H = T.node?.hero; if (H && name === 'hurt') { H.tint = [1, 0.9, 0.78, 0.42]; jolt.flares.push({ H, t: 0.09 }); }
  }
  const settleJolt = (dt) => { for (let i = jolt.flares.length - 1; i >= 0; i--) { const f = jolt.flares[i]; if ((f.t -= dt) <= 0) { f.H.tint = null; jolt.flares.splice(i, 1); } } if (jolt.w > 0) jolt.w = Math.max(0, jolt.w - dt * 6); };
  function duelView(p, dt, full, touched) {
    const foe = S.game?.facing?.() || null; duel.hold = touched ? 2.5 : Math.max(0, duel.hold - dt); duel.w += ((foe ? 1 : 0) - duel.w) * Math.min(1, dt * 2.6); if (duel.w < 0.01) { duel.w = 0; duel.mid = [0, 0]; return p; }
    if (foe) {
      const dx = foe[0] - p[0], dz = foe[2] - p[2], behind = Math.atan2(dx, dz) + Math.PI, k = Math.min(1, dt * 5), at = [p[0] + dx * 0.4, p[1] + 1.35, p[2] + dz * 0.4]; duel.mid = [duel.mid[0] + (dx * 0.4 - duel.mid[0]) * k, duel.mid[1] + (dz * 0.4 - duel.mid[1]) * k];
      const turn = (a, b) => { let d = (a - b) % 6.2832; if (d > 3.1416) d -= 6.2832; if (d < -3.1416) d += 6.2832; return d; };
      if ((duel.wait -= dt) <= 0) { duel.wait = 0.15; let best = -9; const cp = Math.cos(cam.pitch), sp = Math.sin(cam.pitch);
        for (const off of [-0.95, -0.7, -0.45, -0.25, 0.25, 0.45, 0.7, 0.95]) { const y = behind + off, hit = E.P.ray(at, [Math.sin(y) * cp, sp, Math.cos(y) * cp], full + 0.35, S.hero?.body.body, true, false), room = hit ? Math.max(0, hit.dist - 0.35) / full : 1, v = Math.min(1, room) * 1.6 + Math.abs(off) * 0.5 - Math.abs(turn(y, cam.yaw)) * 0.3 - (Math.sign(off) !== Math.sign(duel.off) ? 0.12 : 0); if (v > best) { best = v; duel.off = off; } } }
      if (!duel.hold) cam.yaw += clamp(turn(behind + duel.off, cam.yaw) * 2.4, -1.5, 1.5) * duel.w * dt;
    }
    return [p[0] + duel.mid[0] * duel.w, p[1], p[2] + duel.mid[1] * duel.w];
  }

  const run = { fast: 0, push: 0, shake: 0 };      // (the view behind a car: wider the faster it goes, further back as it pulls away and nearer as it brakes, uneasy on rough ground)
  const turnMid = { w: 0, at: [0, 0] }, saddle = createSaddleView(cam);      // (saddle: the view of whoever rides: animal/view.js)
  // ------------------------------------------------------------------------------------------------ every step, every frame
  E.onFixed((dt) => { if (S.mode === 'play' && S.game) S.game.fixed(dt); });
  // the pieces of a thing that turn by themselves: a car's wheels go round, up and down with the road and into the bend; an aeroplane's propeller spins
  const WHEELS = ['wheel fl', 'wheel fr', 'wheel rl', 'wheel rr'];
  function turnParts(dt) {
    if (!S.game) return;
    for (const T of S.game.things.values()) {
      const M = T.node?.ent?.moving; if (!M || T.gone) continue; if (T.car || T.plane) T.node.ent.turns = true;      // (drawn by itself: render/crowd.js)
      if (T.car) for (let i = 0; i < 4; i++) { const m = M[WHEELS[i]], w = T.car.wheels[i]; if (!m || !w) continue; m.userData.y ??= m.position.y; m.position.y = m.userData.y + (w.comp - T.car.sag) / (T.node.ent.scale || 1); m.rotation.y = -w.steer; m.rotation.x = w.spin % 6.2832; }
      if (T.node.ent.def.turns) { T.node.ent.turns = true; turnPieces(T, M, T.node.ent.def.turns); }      // (turns: it is drawn by itself, not as one of many)
      if (T.plane && M.propeller) M.propeller.rotation.z -= dt * Math.min(44, 16 + Math.abs(T.plane.speed || 0));
    }
  }
  // whatever gives light, for render/lamps.js: where it is just now, and whether it is lit (somebody asleep until they are set going is dark until then)
  function lightList() {
    const out = [];
    for (const n of S.nodes.values()) {
      const e = store.get(n.id), c = e?.c?.light; if (!c) { if (e && !e.hidden && n.ent?.node && !n.ent.set) for (const q of glowsOf(n.ent.node)) { const v = [0, 0, 0], k = Math.min(1, q.area / 0.6); out.push({ cheap: true, still: !n.ent.body?.isDynamic?.() && !e.c?.mover, color: null, linear: q.color, strength: 1.5 + 4.5 * k, range: 5 + 3.5 * k, flicker: 0, dusk: true, at() { const m = n.ent.node.matrixWorld.elements, [x, y, z] = q.at; for (let i = 0; i < 3; i++) v[i] = m[i] * x + m[i + 4] * y + m[i + 8] * z + m[i + 12]; return v; }, on: () => { const t = S.game?.things.get(n.id); return !t || !t.gone; } }); } continue; } const own = n.ent?.def?.light, size = S.sizeOf(n.id), up = c.up || 0, T = () => S.game?.things.get(n.id);
      const local = own ? [own.at[0], own.at[1] + up, own.at[2]] : [0, (n.fig || n.hero ? size[1] : size[1] * 0.75) + up, 0], v = [0, 0, 0];
      const f = { color: c.color, strength: c.strength, range: c.range, flicker: c.flicker, dusk: c.when === 'at dusk', still: !(n.hero || n.fig) && c.when !== 'once set going' && !e.c.beat && !e.c.mover && !e.c.talk && e.body !== 'dynamic' && !n.ent?.body?.isDynamic?.(),
        at() {
          const ent = n.ent, H = n.hero || n.fig; if (ent) { const k = ent.scale || 1, q = ent.quat, x = local[0] * k, y = local[1] * k, z = local[2] * k, ix = q.w * x + q.y * z - q.z * y, iy = q.w * y + q.z * x - q.x * z, iz = q.w * z + q.x * y - q.y * x, iw = -q.x * x - q.y * y - q.z * z; v[0] = ent.pos.x + ix * q.w - iw * q.x - iy * q.z + iz * q.y; v[1] = ent.pos.y + iy * q.w - iw * q.y - iz * q.x + ix * q.z; v[2] = ent.pos.z + iz * q.w - iw * q.z - ix * q.y + iy * q.x; return v; }
          const crown = H?.body3?.head?.(), p = crown || (H?.x != null ? [H.x, H.y, H.z] : e.pos); v[0] = p[0]; v[1] = crown ? p[1] + 0.12 + up : p[1] + local[1]; v[2] = p[2]; return v; },
        show(k) { const H = n.hero || n.fig; if (H?.body3) H.body3.glow = k; else if (n.ent?.parts) n.ent.node.traverse((m) => { if (m.isMesh) m.userData.glow = k; }); },
        pulse: e.c.beat ? () => S.game?.pulse?.(n.id) ?? 1 : null,      // (a lamp that Moves with the music: engine/play/game.js says by how much, engine/render/lamps.js shows it)
        on: () => { if (S.mode === 'edit') return !e.hidden || S.selected === n.id; const t = T(); return !!t && !t.gone && !(c.when === 'once set going' && t.asleep !== false && !t.lit); } };
      out.push(f);
    }
    return out;
  }
  // Fires out of doors thaw the snow round them (render/snow.js): the four nearest are told to every surface. One newly lit takes some five seconds to clear its ring; in the editor it has cleared it already
  const hot = new Map(); let hotAt = -1; const BURNS = { campfire: 2.7, torch: 0.9, fire: 2.7 }; S.fires = 0;
  function thawing(dt) {
    const U = E.three.U; if (!(E.look.snow > 0)) { if (U.fires.value) U.fires.value = 0; hot.clear(); return; } hotAt -= dt; const list = [];
    for (const n of S.nodes.values()) { const e = store.get(n.id), c = e?.c?.emit; if (!c || e.hidden) continue; const reach = BURNS[c.recipe] ?? (doc().particles?.[c.recipe]?.layers?.some((l) => l.tag === 'flames') ? 2.2 : 0); if (!reach) continue; const p = n.ent ? n.ent.pos : e.pos, x = p.x ?? p[0], z = p.z ?? p[2], T = S.game?.things.get(n.id), burning = !T || !(T.gone || (c.when === 'once set going' && T.asleep !== false && !T.lit)); let k = hot.get(n.id) ?? (S.mode === 'edit' ? 1 : 0.0001); k = S.mode === 'edit' ? 1 : Math.max(0, Math.min(1, k + (burning ? dt / 5 : -dt / 12))); hot.set(n.id, k); const s = n.ent?.scale || 1; if (k > 0.001) list.push([x, z, reach * (c.size || 1) * s * (0.55 + 0.45 * k), k, (x - U.eye.value.x) ** 2 + (z - U.eye.value.z) ** 2]); }
    list.sort((a, b) => a[4] - b[4]); S.fires = Math.min(4, list.length); U.fires.value = S.fires ? 1 : 0; for (let i = 0; i < 4; i++) { const f = list[i], v = U.melt.array[i]; if (f) v.set(f[0], f[1], f[2], f[3]); else v.set(0, 0, 1, 0); }
  }
  // Boats: the wind in their sails, their wakes. And in the editor, where every body is held where the document has it, what will float is
  // drawn rising and tipping with the waves all the same (only drawn: it is still where it was put).
  const boats = (dt) => { for (const n of S.nodes.values()) { if (!n.rig) continue; const ent = n.ent, T = S.mode === 'play' ? S.game?.things.get(n.id) : null, B = T?.car?.boat ? T.car : null, q = ent.quat, yaw = Math.atan2(2 * (q.x * q.z + q.w * q.y), 1 - 2 * (q.x * q.x + q.y * q.y)), v = B ? B.body.linvel() : null; n.rig.step(dt, { yaw, vel: v ? [v.x, v.y, v.z] : [0, 0, 0], trim: B ? 0.35 + 0.65 * B.trim : 0.9 }); if (B) n.rig.wake(dt, [ent.pos.x, ent.pos.y, ent.pos.z], yaw, Math.abs(B.speed)); } };
  const bob = { q: { x: 0, y: 0, z: 0, w: 1 }, s: {} };
  function afloat() {
    const W = E.sea?.waves, w = doc().settings.water; if (!W || S.mode !== 'edit') return;
    for (const n of S.nodes.values()) { const ent = n.ent, e = ent && store.get(n.id); if (!e || (e.body !== 'dynamic' && !e.c?.sail) || (!w.float && !hasWaves(w) && !e.c?.sail) || Math.abs(e.pos[1] - W.level) > 1.6 || S.terrain.heightAt(e.pos[0], e.pos[2]) > W.level - 0.15) continue;
      const s = W.at(e.pos[0], e.pos[2], E.sea.now(), bob.s), k = n.selected || S.selected === n.id ? 0.5 : 1, sc = ent.scale, o = ent.node; o.position.set(ent.pos.x, ent.pos.y + (s.y - W.level), ent.pos.z); const ax = s.n[2] * 0.5 * k, az = -s.n[0] * 0.5 * k, l = Math.hypot(ax, az, 1), t = { x: ax / l, y: 0, z: az / l, w: 1 / l }, b = ent.quat; o.quaternion.set(t.w * b.x + t.x * b.w + t.y * b.z - t.z * b.y, t.w * b.y - t.x * b.z + t.y * b.w + t.z * b.x, t.w * b.z + t.x * b.y - t.y * b.x + t.z * b.w, t.w * b.w - t.x * b.x - t.y * b.y - t.z * b.z); o.scale.setScalar(sc); o.updateMatrix(); n.adrift = true; }
  }
  E.onUpdate((dt) => { S.wearLight();
    if (S.mode === 'play' && S.surfers?.film?.on) { const lk = I.look(); I.zoom(); S.surfers.film.frame(dt, cam, { dx: lk.dx, dy: lk.dy, turn: 0, zoom: 1, tall: portrait() }); S.surfers.frame(S.surfers.film.dt); E.hero = null; E.lamp = null; return; }      // (a ride is looked at again: surf/film.js)
    if (S.mode === 'play' && S.racing?.film.on) { const lk = I.look(); I.zoom(); S.racing.film.frame(dt, cam, { dx: lk.dx, dy: lk.dy, tall: portrait() }); S.racing.frame(dt); E.hero = null; E.lamp = null; return; }      // (a race is looked at again: race/film.js)
    if (!E.paused || S.mode === 'edit') boats(dt); I.poll?.(dt); if (S.mode === 'play') { turnParts(dt); S.surfers?.frame(dt); S.riders?.frame(dt); S.flyers?.frame(dt); S.divers?.frame(dt); S.racing?.frame(dt); } if (lampsDirty) { lampsDirty = false; E.lamps.set(lightList()); } thawing(E.paused && S.mode !== 'edit' ? 0 : dt);
    const lk = I.look(), pan = I.pan(), zoom = I.zoom();
    if (S.mode === 'play') {
      if (S.racing?.camera(dt, cam)) { E.hero = null; E.lamp = null; return; }      // (from the driver's seat, or over the bonnet)
      const mode = doc().settings.camera.mode, f = S.game?.focus(), h = f?.walker || null; if (f?.wing && S.flyers) { S.flyers.view(dt, f.wing, cam, { dx: lk.dx, dy: lk.dy, turn: I.turn(), zoom, tall: portrait() }); E.hero = null; E.lamp = null; return; } const lies = S.terrain?.land === 'landscape'; if (lies) E.waterY = (f?.swim ? S.terrain.waterAt(f.swim.x, f.swim.z) : null) ?? S.terrain.water ?? -1000; if (f?.swim && S.divers) { S.divers.view(dt, f.swim, cam, { dx: lk.dx, dy: lk.dy, turn: I.turn(), zoom, tall: portrait() }, E.waterY ?? 0); E.dived = S.divers.eye; E.hero = null; E.lamp = null; return; } E.dived = false; if (f?.slope && S.riders) { S.riders.view(dt, f.slope, cam, { dx: lk.dx, dy: lk.dy, turn: I.turn(), zoom, tall: portrait() }); E.hero = null; E.lamp = null; return; } if (f?.surf && S.surfers) { S.surfers.view(dt, f.surf, cam, { dx: lk.dx, dy: lk.dy, turn: I.turn(), zoom, tall: portrait(), eyes: S.mine?.eyes !== 'behind' }); E.hero = null; E.lamp = null; return; }      // (whoever surfs is filmed: surf/view.js)
      // (iso: a place cut open to be seen from one side keeps that side to the camera. The view neither turns nor tilts; it comes nearer and goes back.)
      const iso = mode === 'iso', view = doc().settings.camera;
      if (iso) { /* the yaw is the world's */ } else if (mode !== 'side') cam.yaw -= lk.dx * 0.0065 - I.turn() * dt * 1.9; else cam.yaw += (0 - cam.yaw) * Math.min(1, dt * 6);
      const close = mode === 'shoulder' && !f?.mount, long = !!f && !close && (mode === 'follow' || mode === 'chase' || mode === 'shoulder'); cam.full = 0; if (long) cam.dist = wish.dist;      // (long: from behind and further off. A wall may have it nearer for now: boom)
      if (mode !== 'top' && !iso) cam.pitch = clamp(cam.pitch + lk.dy * 0.0048, close ? -0.5 : mode === 'side' ? 0.05 : 0.14, close ? 1.1 : 1.3); if (iso) cam.dist = clamp(cam.dist * zoom, view.dist * 0.4, view.dist * (portrait() ? 2.1 : 1.6)); else if (!close) cam.dist = clamp(cam.dist * zoom, 1.6, 90); cam.fov = Math.min(78, (iso || !close ? (view.fov || 34) * (portrait() ? 46 / 34 : 1) : (view.fov && view.fov !== 34 ? view.fov : 40) * (portrait() ? 1.35 : 1))) * RAD;      // (at the shoulder the usual 34 degrees are too narrow: 40, unless the world says otherwise)
      if (f) {
        const a = E.alpha ?? 1; let hx = h ? lerp(h.px, h.x, a) : f.pos[0], hz = h ? lerp(h.pz, h.z, a) : f.pos[2]; const at0 = [hx, hz], hy = h ? lerp(h.py, h.y, a) : f.pos[1], vx = h ? h.vx : f.vel[0], vz = h ? h.vz : f.vel[2], k = Math.min(1, dt * 7);
        { const mid = S.game.turns?.middle(); turnMid.w += ((mid ? 1 : 0) - turnMid.w) * Math.min(1, dt * 3); if (mid) turnMid.at = mid; if (turnMid.w > 0.01) { hx += ((turnMid.at[0] - hx) * 0.45 + Math.sin(cam.yaw) * 1.3) * turnMid.w; hz += ((turnMid.at[1] - hz) * 0.45 + Math.cos(cam.yaw) * 1.3) * turnMid.w; } }      // a fight in turns: the view goes with whoever is up, and leans towards the rest
        const perch = saddle.step(dt, f.mount || null, lk.dx !== 0 || I.turn() !== 0, mode); settleJolt(dt); if (h?.mover && (close || mode === 'follow')) [hx, , hz] = duelView([hx, hy, hz], dt, close ? view.dist * (portrait() ? 1.2 : 1) : cam.dist, lk.dx !== 0 || I.turn() !== 0);
        if (mode === 'chase') { const sp = Math.hypot(vx, vz), K = f.car, head = f.yaw != null ? f.yaw - (K ? clamp(K.slide, -0.7, 0.7) * 0.5 + clamp(K.steer, -0.3, 0.3) * 0.4 * Math.min(1, sp / 12) : 0) : sp > 0.6 ? Math.atan2(vx, vz) : null; if (K) { const u = Math.min(1.1, Math.abs(K.speed) / 34), rough = K.wheels.reduce((s, w) => s + (w.contact && w.on?.loose ? 0.25 : 0), 0) * u; run.fast += (u - run.fast) * Math.min(1, dt * 2.2); run.push += (clamp(K.pull[1], -1.2, 0.8) - run.push) * Math.min(1, dt * 4); cam.fov *= 1 + 0.17 * run.fast * run.fast; run.shake = rough * 0.022; } if (head != null) { let d = (head + Math.PI - cam.yaw) % 6.2832; if (d > 3.1416) d -= 6.2832; if (d < -3.1416) d += 6.2832; cam.yaw += d * Math.min(1, dt * (f.yaw != null ? 3.4 : 2.2)); } }      // behind whatever is driven, by where it points
        if (close) { shoulderCam([hx, hy, hz], dt); E.hero = [at0[0], hy, at0[1], 1.1]; }
        else {
        const lead = mode === 'side' ? clamp(vx * 0.55, -3.2, 3.2) : iso ? 0 : vx * 0.2, lift = mode === 'side' ? cam.dist * 0.075 : 0;      // side on, the view runs ahead of the runner and sits a little high: what is coming matters more than what is behind
        cam.tx += (hx + lead - cam.tx) * (mode === 'side' ? Math.min(1, dt * 3.2) : k); cam.tz += (hz + (iso ? 0 : vz * 0.2) - cam.tz) * k; cam.ty += (hy + (h ? 1.0 : (f.h || 1) * 0.6) + perch + lift - cam.ty) * (mode === 'side' ? Math.min(1, dt * 4) : k); E.hero = mode === 'follow' || mode === 'chase' || iso ? [at0[0], hy, at0[1], 1.1] : null;
        }
        if (long) { wish.dist = cam.full = cam.dist; cam.dist = boom.step(E.P, dt, [cam.tx, cam.ty + (f.car ? 0.95 : 0), cam.tz], cam.yaw, cam.pitch, wish.dist * (f.car && mode === 'chase' ? 1 + run.push * 0.09 - run.fast * 0.06 : 1)); if (f.car && mode === 'chase' && run.shake) { cam.ty += Math.sin(E.time * 53) * run.shake; cam.tx += Math.sin(E.time * 61 + 1) * run.shake * 0.6; } }
        if (jolt.w > 0) { const j = jolt.w * jolt.w * 0.05; cam.ty += Math.sin(E.time * 71) * j; cam.tx += Math.sin(E.time * 83 + 1) * j * 0.7; cam.tz += Math.sin(E.time * 77 + 2) * j * 0.7; }
        const night = E.night || 0; if (h) h.lantern = night > 0.5;
        if (night > 0.02) { const fl = night * (0.9 + 0.08 * Math.sin(E.time * 9) + 0.05 * Math.sin(E.time * 23)); const lit = h?.body3?.lit; E.lamp = lit ? [lit[0] + Math.sin(h.yaw) * 0.34, lit[1] + 0.22, lit[2] + Math.cos(h.yaw) * 0.34, 9] : [at0[0], hy + 1.1, at0[1], 9]; E.lampCol = [1.5 * fl, 1.0 * fl, 0.5 * fl, 0]; } else { E.lamp = null; E.lampCol = null; }
      } else {     // nobody to play as: the view is a map. A drag slides it, the keys and the wheel move and zoom it, and it rides over the hills
        const mv = I.move(), sp = cam.dist * dt * 0.9, cy = Math.cos(cam.yaw), sy = Math.sin(cam.yaw), px = cam.dist * Math.tan(cam.fov / 2) * 2 / Math.max(1, E.canvas.clientHeight), tilt = Math.max(0.3, Math.sin(cam.pitch)), half = (doc().settings.ground.size || 240) / 2;
        cam.tx = clamp(cam.tx - (cy * pan.dx + sy * pan.dy / tilt) * px + (cy * mv[0] - sy * mv[1]) * sp, -half, half); cam.tz = clamp(cam.tz - (-sy * pan.dx + cy * pan.dy / tilt) * px + (-sy * mv[0] - cy * mv[1]) * sp, -half, half);
        const gy = S.terrain ? Math.max(S.terrain.heightAt(cam.tx, cam.tz), S.terrain.water ?? -1e9) : 0; cam.ty += (gy - cam.ty) * Math.min(1, dt * 5); cam.dist = clamp(cam.dist, 10, 160); E.hero = null; }
      return;
    }
    // edit: a free camera about a point on the ground
    cam.full = 0;
    const ob = S.orbit;      // set while one thing is looked at from all round (the bench): nearer, from below too, and a drag slides the view in its own plane
    cam.yaw -= lk.dx * 0.0065 - I.turn() * dt * 1.9; cam.pitch = clamp(cam.pitch + lk.dy * 0.0048, ob ? ob.low : 0.06, 1.52); cam.dist = clamp(cam.dist * zoom, ob ? ob.min : 0.6, ob ? ob.max : 400);
    const cy = Math.cos(cam.yaw), sy = Math.sin(cam.yaw), px = cam.dist * Math.tan(cam.fov / 2) * 2 / Math.max(1, E.canvas.clientHeight), mv = I.move(), sp = cam.dist * dt * 0.9;
    if (ob) { const cp = Math.cos(cam.pitch), spi = Math.sin(cam.pitch); cam.tx += (-cy * pan.dx - sy * spi * pan.dy) * px + (cy * mv[0] - sy * mv[1]) * sp; cam.ty = clamp(cam.ty + cp * pan.dy * px, ob.floor ?? -50, 400); cam.tz += (sy * pan.dx - cy * spi * pan.dy) * px + (-sy * mv[0] - cy * mv[1]) * sp; }
    else {
    cam.tx += -(cy * pan.dx + sy * pan.dy / Math.max(0.3, Math.sin(cam.pitch))) * px + (cy * mv[0] - sy * mv[1]) * sp;
    cam.tz += -(-sy * pan.dx + cy * pan.dy / Math.max(0.3, Math.sin(cam.pitch))) * px + (-sy * mv[0] - cy * mv[1]) * sp;
    }
    E.hero = null;
    if (groundDirty && performance.now() - dirtyAt > 350) { buildGround(); for (const n of [...S.nodes.values()]) if (SPREAD.test(n.kind) || KIT[n.kind]?.follows) rebuild(n.id); afresh.clear(); }      // once the dragging has stopped
    if (afresh.size && performance.now() - dirtyAt > 350) { for (const id of afresh) if (S.nodes.has(id)) rebuild(id); afresh.clear(); lampsDirty = true; }
  });
  // the path a throw would take (play/game.js: G.aim), as a line of dots drawn over the picture
  const dotMB = new MB(); dotMB.ball(0, 0, 0, 0.5, 0.5, 0.5, [1, 1, 1], 0, 4, 8); const dots = [];
  const aimDots = (pts) => { const n = pts ? Math.min(pts.length, 22) : 0; for (let i = 0; i < Math.max(n, dots.length); i++) { if (i < n) { const d = dots[i] || (dots[i] = E.overlayMesh(dotMB.finish(), [1.0, 0.93, 0.72, 0.9], 2)), p = pts[i]; d.visible = true; d.position.set(p[0], p[1], p[2]); d.scale.setScalar(Math.max(0.07, 0.17 - i * 0.004)); } else dots[i].visible = false; } };
  // what a fight shows: bolts in flight (lit from within, so they glow), the ring as a wall of light on the land (render/ringwall.js), and a mark over whoever the player is aiming at
  // (what a shot looks like is the world's: c.shoot.looks. What is thrown tumbles as it flies)
  const shape = (f) => { const mb = new MB(); f(mb); return mb.finish(); }, flying = [], LOOKS = {
    bolt: () => shape((b) => b.ball(0, 0, 0, 0.045, 0.045, 0.38, [1.0, 0.74, 0.32], -1.25, 4, 6)),
    book: () => shape((b) => { b.box(0, 0.021, 0, 0.17, 0.006, 0.24, [0.42, 0.09, 0.07]); b.box(0, -0.021, 0, 0.17, 0.006, 0.24, [0.42, 0.09, 0.07]); b.box(-0.083, 0, 0, 0.006, 0.048, 0.24, [0.50, 0.12, 0.08]); b.box(0.004, 0, 0, 0.154, 0.036, 0.228, [0.86, 0.80, 0.66]); }),
    plate: () => shape((b) => { b.cyl(0, -0.012, 0, 0.055, 0.12, 0.02, 20, [0.90, 0.90, 0.86]); b.cyl(0, 0.006, 0, 0.118, 0.12, 0.006, 20, [0.22, 0.36, 0.60]); }),
    stone: () => shape((b) => b.blob(0, 0, 0, 0.055, 0.045, 0.05, [0.46, 0.44, 0.40], rng(5), 0.22, 0.12)),
    snowball: () => shape((b) => b.ball(0, 0, 0, 0.055, 0.055, 0.055, [0.95, 0.97, 1.0], 0, 5, 8)) }, made = {};
  const wall = createRingWall(E, E.three.world), markDot = E.overlayMesh(dotMB.finish(), [1.0, 0.42, 0.30, 0.95], 3);      // (the ring is blue, not violet: over grass, violet and green make grey)
  const plot = createPlot(E);      // (where a house would stand, while the player has it in hand)
  function fightMarks() {
    const G = S.mode === 'play' ? S.game : null, B = G ? G.bolts : [], R = G ? G.ring : null, M = G ? G.mark() : null;
    for (let i = 0; i < Math.max(B.length, flying.length); i++) { if (i < B.length) { const b = B[i], look = LOOKS[b.looks] ? b.looks : 'bolt'; let m = flying[i]; if (m && m.userData.look !== look) { E.unprop(m); m = null; } if (!m) { m = flying[i] = E.prop(made[look] ??= LOOKS[look]()); m.userData.look = look; }
      m.visible = true; m.position.set(b.pos[0], b.pos[1], b.pos[2]); const t = look === 'bolt' ? 0 : (b.flown = (b.flown || 0) + 1 / 60); m.rotation.set(-Math.atan2(b.vel[1], Math.hypot(b.vel[0], b.vel[2])) + (look === 'plate' ? 0 : t * 13), Math.atan2(b.vel[0], b.vel[2]) + (look === 'plate' ? t * 22 : t * 3), look === 'plate' ? 0.16 : 0, 'YXZ'); } else flying[i].visible = false; }
    wall.show(R, S.heightAt); plot.show(G?.raising?.ghost || null);
    // whoever draws a stick back to strike warms as they do (play/spar.js), so that the blow is seen coming on a small screen as well
    for (const T of G?.spar?.folk || []) { const H = T.node?.hero, w = T.spar.wound || 0; if (!H || !(w > 0 || T.spar.lit)) continue; H.tint = w > 0 ? [1, T.spar.hard ? 0.12 : 0.52, T.spar.hard ? 0.08 : 0.14, 0.1 + 0.42 * w] : null; T.spar.lit = w > 0; }
    markDot.visible = !!M; if (M) { const p = G.at(M); markDot.position.set(p[0], p[1] + M.size[1] + 0.42, p[2]); markDot.scale.set(0.2, 0.2, 0.2); }
  }
  // A fight played in turns (play/turns.js), on the ground: a line of light round everywhere the player can still get to, the way they
  // would walk, and a ring under whoever is up and whoever is meant. All of it lies in the world, so that people stand in front of it.
  const LIFT = 0.035, GLOW = { edge: [0.30, 0.72, 1.0], way: [1.0, 0.92, 0.70], mine: [1.0, 0.92, 0.70], foe: [1.0, 0.36, 0.24] }, onGround = { key: '', mesh: null, rings: {} };
  const hoop = (mb, x, y, z, r, w, col, n = 28) => { for (let i = 0; i < n; i++) { const a = i / n * 6.2832, b = (i + 1) / n * 6.2832, s0 = Math.sin(a), c0 = Math.cos(a), s1 = Math.sin(b), c1 = Math.cos(b); mb.quad([x + s0 * r, y, z + c0 * r], [x + s1 * r, y, z + c1 * r], [x + s1 * (r + w), y, z + c1 * (r + w)], [x + s0 * (r + w), y, z + c0 * (r + w)], col); } };
  const lit = (mb, f) => { mb.sw = -1.15; f(); mb.sw = 0; return mb.finish(); };
  function turnMarks() {
    const F = S.mode === 'play' ? S.game?.turns : null, on = !!F?.on, key = on ? `${F.rev}:${F.ready()}` : '', D = onGround;
    if (key !== D.key) {
      D.key = key; if (D.mesh) { E.unprop(D.mesh); D.mesh = null; } const g = on ? F.ground() : null;
      if (g && (g.edge.length || g.path)) {
        const mb = new MB(); D.mesh = E.prop(lit(mb, () => {
          for (const [x0, z0, x1, z1, y] of g.edge) { const l = Math.hypot(x1 - x0, z1 - z0) || 1, nx = -(z1 - z0) / l * 0.017, nz = (x1 - x0) / l * 0.017, h = y + LIFT; mb.quad([x0 - nx, h, z0 - nz], [x0 + nx, h, z0 + nz], [x1 + nx, h, z1 + nz], [x1 - nx, h, z1 - nz], GLOW.edge); }
          if (g.path) { let left = 0.3; for (let n = 1; n < g.path.length; n++) { const a = g.path[n - 1], b = g.path[n], l = Math.hypot(b[0] - a[0], b[2] - a[2]); for (; left < l; left += 0.3) { const k = left / l, x = a[0] + (b[0] - a[0]) * k, y = a[1] + (b[1] - a[1]) * k + LIFT, z = a[2] + (b[2] - a[2]) * k, s = 0.035; mb.quad([x - s, y, z - s], [x - s, y, z + s], [x + s, y, z + s], [x + s, y, z - s], GLOW.way); } left -= l; } const e = g.path[g.path.length - 1]; hoop(mb, e[0], e[1] + LIFT, e[2], 0.24, 0.045, GLOW.way); }
        })); D.mesh.visible = true;
      }
    }
    const under = { up: on && F.who, meant: on && F.ready() ? F.aimed() : null };
    for (const k of ['up', 'meant']) { const T = under[k]; let m = D.rings[k]; if (!T) { if (m) m.visible = false; continue; } const col = k === 'up' && T === S.game.player ? 'mine' : 'foe';
      if (!m || m.userData.col !== col) { if (m) E.unprop(m); const mb = new MB(); m = D.rings[k] = E.prop(lit(mb, () => hoop(mb, 0, 0, 0, k === 'up' ? 0.36 : 0.42, k === 'up' ? 0.05 : 0.03, GLOW[col]))); m.userData.col = col; }
      const W = T.walker, a = E.alpha ?? 1; m.visible = true; m.position.set(lerp(W.px, W.x, a), lerp(W.py, W.y, a) + LIFT - 0.02, lerp(W.pz, W.z, a)); }
  }
  S.marks = () => ({ bolts: flying.filter((m) => m.visible).length, ring: wall.on, mark: markDot.visible, turn: { ground: !!onGround.mesh, up: !!onGround.rings.up?.visible, meant: !!onGround.rings.meant?.visible } });      // what of a fight is being drawn just now (for whoever checks it)
  // the others who play here from pages of their own (together/others.js). S.company: who they are just now, as their pages say: () => [{ id, data, at }], given by whoever made the scene; null: nobody
  S.kinds = () => store.cat.kinds; S.company = null; const company = (dt) => {
    if (S.mode !== 'play' || !S.company || !S.game) { if (S.others) { S.others.dispose(); S.others = null; } return; }
    S.others ||= createOthers(E, { me: () => { const p = S.game?.player; return !p || p.gone || p.car ? null : p.walker || null; }, kinds: () => store.cat.kinds, dress: (H, kind) => dress(E, H, { who: kind.slice(7) }), riders: () => S.riders, flyers: () => S.flyers, divers: () => S.divers, car: (u) => { const K = KIT[u.carKind]; if (!K || !E.cars) return null; try { return E.cars.ghost(K.make(Object.fromEntries(Object.entries(K.params).map(([n, f]) => [n, structuredClone(f.d)])))); } catch { return null; } } }); S.others.sync(S.company()); S.others.draw(dt); };
  E.onDraw((dt) => {
    if (relay && performance.now() > relay && S.mode === 'edit') { relay = 0; for (const n of [...S.nodes.values()]) if (n.kind === 'shape:throw') rebuild(n.id); }
    if (doc().settings.look.sky === 'photo' || S.photo) applyRig();
    for (const n of S.nodes.values()) { n.fig?.draw(dt); n.hero?.draw(dt); n.rig?.rigUp(); n.driver?.draw(dt); } company(dt); afloat(); if (E.meadow?.on && !E.paused && E.tech.on('trodden')) treading(); if (E.softly.on) sinking(E.paused ? 0 : dt); underMoving();
    aimDots(S.mode === 'play' && S.game ? S.game.aim() : null); fightMarks(); turnMarks(); if (S.mode === 'play') { S.sound?.under?.(!!E.dived && !!E.below?.on); S.sound?.frame(dt); E.stir(); } else S.sound?.under?.(false);      // (a game being played is something happening: engine.js, 'a still picture sharpens')
    const h = S.handles(); for (const k in G) G[k].visible = false; if (!h) return;
    G.ring.visible = true; G.ring.position.set(h.center[0], h.center[1] + 0.014, h.center[2]); G.ring.scale.set(h.r, 1, h.r);
    for (const name of ['turn', 'lift', 'size']) { const p = h[name]; if (!p) continue; const m = G[name]; m.visible = true; m.position.set(p[0], p[1], p[2]); m.scale.setScalar(h.k * (name === 'lift' ? 1.15 : 1)); }
  });
  return S;
}

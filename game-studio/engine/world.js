// A world is a document: plain JSON that says what exists, where, and how it behaves. Nothing in it is code.
// Everyone who changes a world (the editor's handles, the inspector, Claude) does it through the same few commands, each checked
// against what the catalog allows and each undoable. This file is the document, the catalog's rules for it, and the commands.
// It knows nothing of drawing or physics, so it runs anywhere: in the studio, in tests, on a server.
//
//   const store = createStore(newWorld('My yard'), catalog(manifest));
//   store.apply([{ op: 'add', entity: { kind: 'asset:cone', pos: [0, 0, 2] } }], { label: 'Add a cone' });
//   store.apply([{ op: 'set', id: 'e1', path: 'pos.1', value: 0.5 }]);   store.undo();   store.redo();
//
// The document (format "arcadia.world/1"):
//   { format, meta: { name, notes }, settings: { hour, gravity, look: {...}, ground: {...}, camera: {...} },
//     materials: { id: an arcadia.material/1 document }, models: { ... }, characters: { ... },
//     score: music written down, an arcadia.score/1 document (audio/midi.js), played where settings.sound.music is "score"; a world need not have one,
//     entities: { id: { id, name, kind, pos [x, y, z] m, rot [pitch, yaw, roll] degrees, scale, body, hidden, locked, p: {...}, c: {...} } },
//     order: [ids] }
// kind is "asset:<id>" (a model from the manifest), a kit kind ("shape:box", "plant:pine", ...) or a figure ("figure:wayfarer").
// p holds the kind's own settings (a box's size and colour); c holds components, the behaviours added to it.
import { MUSIC } from './audio/music.js';
import { checkScore, SCORE_VOICES, WHEN } from './audio/midi.js';
import { AMBIENCES } from './audio/ambience.js';
import { KIT, defaults, fit } from './kit.js';
import { HOUSE, useRules, okRules } from './build/kinds.js';
import { HOUSES } from './build/houses.js';
import { COMPONENTS } from './play/components.js';
import { createTerrain } from './terrain.js';
import { floats, carried, clear } from './play/float.js';
import { repairRecipe } from './parts/recipe.js';

import { repairModel, FINISH_NAMES } from './model/index.js';
import { repairMaterial, setMaterial, surfaceOf, usersOf, isId as isMaterialId, MAT, LIMITS as MATERIAL_LIMITS } from './material/material.js';
import { CLOUD_KINDS } from './render/weather.js';
import { kindOf as modelKind, MODEL } from './models.js';
import { repairCharacter, characterComps, RESERVED } from './character/character.js';
import { STYLE_IDS } from './render/styles.js';
import { checkLut, GRADES, GRADE_KEYS } from './render/grade.js';
import { checkSky } from './haven/hdr.js';
import { THING, THINGS, isThing, checkThing, thingKind } from './haven/thing.js';
import { BUTTONS, ACTIONS, USUAL } from './pads.js';
import { LOOK_IDS, DESIGN } from './play/screen.js';
import { clothColor } from './figure/cloth.js';
import { TREE, TREE_RESERVED, treeKinds, ownKind, repairTree } from './grow/kinds.js';
import { MIXTURES, MIXTURE_IDS, SEASONS } from './grass/mixtures.js';
import { unpack as readLight, isFile as lightOnFile } from './light/learn.js';
import { strokeGroom, checkGroom, strokeName, naturalOf } from './grass/groom.js';
import { COAT_IDS } from './animal/coats.js';
export const FORMAT = 'arcadia.world/1';
// pictures of one's own for a game's screen (doc.pictures: id -> { name, src }): small ones, and only of the kinds that hold no code
const PICTURES = 24, PICTURE_MAX = 90000;
export const checkPicture = (p) => !!p && typeof p === 'object' && typeof p.src === 'string' && p.src.length <= PICTURE_MAX && /^data:image\/(png|webp|jpeg);base64,[A-Za-z0-9+/]+=*$/.test(p.src);
const LUTS = 6;      // colour tables to a world (20,000 characters each)
const clone = (v) => v === undefined ? undefined : JSON.parse(JSON.stringify(v));
const BODY = ['dynamic', 'fixed', 'none'];
const F = {
  pos: { t: 'vec3', d: [0, 0, 0], min: -5000, max: 5000 }, rot: { t: 'vec3', d: [0, 0, 0], min: -3600, max: 3600 }, scale: { t: 'num', d: 1, min: 0.05, max: 50 },
  name: { t: 'text', d: '', max: 80 }, body: { t: 'pick', d: 'dynamic', options: BODY }, hidden: { t: 'bool', d: false }, locked: { t: 'bool', d: false },
};
// what can be set on the world itself
export const SETTINGS = {
  hour: { t: 'num', d: 10.4, min: 0, max: 24, step: 0.25, unit: 'h', label: 'Time of day' },
  gravity: { t: 'num', d: -9.81, min: -40, max: 0, step: 0.1, unit: 'm/s\u00b2', label: 'Gravity' },
  'physics.engine': { t: 'pick', d: 'rapier', options: ['rapier', 'jolt'], label: 'Physics' },      // what moves things: Jolt adds people who go limp, cloth and soft balls (physics.js, physics-jolt.js)
  'look.fog': { t: 'num', d: 0.0052, min: 0, max: 0.05, step: 0.0005, label: 'Fog' }, 'look.dof': { t: 'num', d: 0.9, min: 0, max: 5, step: 0.1, label: 'Tilt-shift blur' },
  'look.bloom': { t: 'num', d: 0.55, min: 0, max: 2, step: 0.05, label: 'Bloom' }, 'look.autumn': { t: 'num', d: 0, min: 0, max: 1, step: 0.05, label: 'Autumn' },
  'look.weather': { t: 'pick', d: 'clear', options: ['clear', 'rain', 'snow', 'petals', 'leaves', 'fireflies', 'ash'], label: 'Weather' }, 'look.weatherAmount': { t: 'num', d: 0.5, min: 0, max: 1, step: 0.05, label: 'How much of it' },      // (parts/recipes.js weatherLayers)
  'look.snow': { t: 'num', d: 0, min: 0, max: 1, step: 0.05, label: 'Snow' }, 'look.living': { t: 'num', d: 0, min: 0, max: 1, step: 0.05, label: 'Glowing water at night' }, 'look.blossom': { t: 'num', d: 1, min: 0, max: 1, step: 0.05, label: 'Blossom' },
  // mist that lies low and drifts (render/sky.js); the film the picture is finished on (render/pipeline.js)
  'look.mist': { t: 'num', d: 0, min: 0, max: 0.6, step: 0.005, label: 'Low mist' }, 'look.mistTop': { t: 'num', d: 3, min: 0.3, max: 200, step: 0.1, unit: 'm', label: 'Mist height' },
  // where the mist's foot is (0: on the level ground; far below it for a sea of cloud in a valley seen from above), ranges of
  // mountains standing on the horizon beyond everything (0: none), and how much the haze glows when looked through towards the sun
  'look.mistBase': { t: 'num', d: 0, min: -400, max: 400, step: 1, unit: 'm', label: 'Mist lies from' }, 'look.mistWide': { t: 'num', d: 5.3, min: 1, max: 800, step: 0.1, unit: 'm', label: 'Mist billows' }, 'look.ranges': { t: 'num', d: 0, min: 0, max: 2, step: 0.05, label: 'Far ranges' }, 'look.sunHaze': { t: 'num', d: 0, min: 0, max: 3, step: 0.05, label: 'Glow towards the sun' }, 'look.shadowFar': { t: 'num', d: 0, min: 0, max: 120, step: 1, unit: 'm', label: 'Shadows drawn as far as (0: by the camera)' }, 'look.hazeHigh': { t: 'num', d: 0, min: 0, max: 1, step: 0.05, label: 'Haze stands high' }, 'look.hazeLight': { t: 'num', d: 1, min: 0.3, max: 3, step: 0.05, label: 'Haze brightness' },
  // a creative style (render/styles.js): one name for a way of finishing the picture, and how much of it
  'look.style': { t: 'pick', d: 'plain', options: STYLE_IDS, label: 'Style' }, 'look.styleAmount': { t: 'num', d: 1, min: 0, max: 1, step: 0.05, label: 'How much of it' },
  'look.clouds': { t: 'num', d: 0.38, min: 0, max: 1, step: 0.02, label: 'Cloud cover' }, 'look.wind': { t: 'num', d: 1, min: 0, max: 3, step: 0.05, label: 'Wind' },
  'look.mistDrift': { t: 'num', d: 0.5, min: 0, max: 1, step: 0.05, label: 'Mist drift' },
  'look.phone': { t: 'num', d: 0, min: 0, max: 1000, step: 10, unit: 'k', label: 'At most on a phone' },      // (thousands of triangles in one picture, all together; 0: trees, houses and people each have the allowance they always had: render/purse.js)
  'look.reach': { t: 'num', d: 0, min: 0, max: 2000, step: 5, unit: 'm', label: 'Drawn up to' },      // (0: as far as they can be made out. What a game points at, and people, are always drawn: render/see.js)
  'look.sky': { t: 'pick', d: 'clock', options: ['clock', 'air', 'set', 'photo'], label: 'Light' }, 'look.skyTurn': { t: 'num', d: 0, min: 0, max: 360, step: 1, unit: '\u00b0', label: 'Turn the sky' },      // 'set': lit as the world's baked set was (render/set.js), whatever the hour says; 'air': by the hour's sun through air of its own (below)
  // the air of a world lit by it (render/air.js, docs/SKY.md): how much air there is (1: Earth's), how much haze in it, how much ozone high up;
  // how bright the land is that throws light back up; how strongly distance is felt (1: as on Earth, where a hill two kilometres off is hardly
  // paler); how large the sun stands; and what colour of light the air, and the haze, scatter most
  'look.airAmount': { t: 'num', d: 1, min: 0, max: 4, step: 0.05, label: 'Air' }, 'look.airHaze': { t: 'num', d: 1, min: 0, max: 60, step: 0.5, label: 'Haze' }, 'look.airOzone': { t: 'num', d: 1, min: 0, max: 4, step: 0.1, label: 'Ozone' },
  'look.airGround': { t: 'num', d: 0.3, min: 0, max: 1, step: 0.05, label: 'Light off the ground' }, 'look.airFar': { t: 'num', d: 3, min: 0, max: 20, step: 0.1, label: 'Distance is felt' }, 'look.airSun': { t: 'num', d: 1, min: 0.25, max: 12, step: 0.25, label: 'Size of the sun' },
  'look.airTint': { t: 'color', d: [0.456, 0.672, 1], label: 'Colour of the air' }, 'look.airDust': { t: 'color', d: [1, 1, 1], label: 'Colour of the haze' },
  // clouds with depth (render/clouds.js, docs/SKY.md): off unless a world asks for them. Where they stand comes from the ground's seed
  'cloud.on': { t: 'bool', d: false, label: 'Clouds' }, 'cloud.kind': { t: 'pick', d: 'fair', options: CLOUD_KINDS, label: 'Kind' }, 'cloud.cover': { t: 'num', d: 0.4, min: 0, max: 1, step: 0.02, label: 'Cover' },
  'cloud.base': { t: 'num', d: 900, min: 50, max: 6000, step: 25, unit: 'm', label: 'Base' }, 'cloud.thickness': { t: 'num', d: 700, min: 50, max: 6000, step: 25, unit: 'm', label: 'Thickness' }, 'cloud.density': { t: 'num', d: 1, min: 0.1, max: 4, step: 0.05, label: 'Density' },
  'cloud.detail': { t: 'num', d: 0.6, min: 0, max: 1, step: 0.05, label: 'Detail' }, 'cloud.high': { t: 'num', d: 0.25, min: 0, max: 1, step: 0.05, label: 'High thin cloud' }, 'cloud.speed': { t: 'num', d: 8, min: 0, max: 60, step: 0.5, unit: 'm/s', label: 'Speed' },
  'cloud.direction': { t: 'num', d: 60, min: 0, max: 360, step: 5, unit: '\u00b0', label: 'Moving towards' }, 'cloud.shadow': { t: 'num', d: 0.8, min: 0, max: 1, step: 0.05, label: 'Shadow on the land' },
  'look.skyLight': { t: 'num', d: 1, min: 0, max: 4, step: 0.05, label: 'Sky light' }, 'look.keyLight': { t: 'num', d: 1, min: 0, max: 4, step: 0.05, label: 'Key light' }, 'look.lampLight': { t: 'num', d: 1, min: 0, max: 4, step: 0.05, label: 'Lantern light' }, 'look.learned': { t: 'num', d: 1, min: 0, max: 1, step: 0.05, label: 'Learned light' }, 'look.nights': { t: 'num', d: 0, min: 0, max: 2, step: 0.05, label: 'Nights one can see in' },      // (a set's light, scaled)
  'look.tone': { t: 'pick', d: 'neutral', options: ['neutral', 'agx', 'aces'], label: 'Film' }, 'look.exposure': { t: 'num', d: 1, min: 0.1, max: 8, step: 0.05, label: 'Exposure' },
  'look.contrast': { t: 'num', d: 1, min: 0.5, max: 1.6, step: 0.01, label: 'Contrast' }, 'look.saturation': { t: 'num', d: 1, min: 0, max: 1.8, step: 0.01, label: 'Saturation' },
  'look.warmth': { t: 'num', d: 0, min: -1, max: 1, step: 0.02, label: 'Warmth' }, 'look.vignette': { t: 'num', d: 0.22, min: 0, max: 1, step: 0.01, label: 'Vignette' }, 'look.lens': { t: 'num', d: 0, min: 0, max: 1, step: 0.05, label: 'Old glass' }, 'look.halation': { t: 'num', d: 0, min: 0, max: 1, step: 0.05, label: 'Red glow of film' }, 'look.hand': { t: 'num', d: 0, min: 0, max: 1, step: 0.05, label: 'Held in the hand' },
  'look.grain': { t: 'num', d: 0.012, min: 0, max: 0.1, step: 0.002, label: 'Grain' }, 'look.split': { t: 'num', d: 0, min: -1, max: 1, step: 0.05, label: 'Cool shadows, warm lights' }, 'look.shafts': { t: 'num', d: 0, min: 0, max: 2, step: 0.05, label: 'Light shafts in mist' },
  // the grade (render/grade.js): what is done to the colours once the picture is taken. Shadows, midtones and highlights are each a colour; middle grey changes nothing
  'look.tint': { t: 'num', d: 0, min: -1, max: 1, step: 0.02, label: 'Tint' }, 'look.vibrance': { t: 'num', d: 0, min: -1, max: 1, step: 0.02, label: 'Vibrance' }, 'look.fade': { t: 'num', d: 0, min: 0, max: 0.4, step: 0.01, label: 'Faded blacks' },
  'look.lift': { t: 'color', d: [0.5, 0.5, 0.5], label: 'Shadows' }, 'look.gamma': { t: 'color', d: [0.5, 0.5, 0.5], label: 'Midtones' }, 'look.gain': { t: 'color', d: [0.5, 0.5, 0.5], label: 'Highlights' },
  'look.lut': { t: 'text', d: '', max: 32, label: 'Colour table' }, 'look.lutMix': { t: 'num', d: 1, min: 0, max: 1, step: 0.02, label: 'Strength of the table' },      // (a table is one of the world's own: doc.luts)
  // motion blur (render/motion.js), in play: 0.5 is a film camera's half-open shutter
  // what polished things reflect under trees: the sky through the gaps of their crowns (render/car.js)
  'look.canopy': { t: 'num', d: 0, min: 0, max: 1, step: 0.05, label: 'Trees in the paint' },
  'look.motion': { t: 'num', d: 0, min: 0, max: 1, step: 0.05, label: 'Motion blur' },
  // how much falls from the grown trees that let go of petals or leaves (render/petals.js): 0 none, 1 as each tree says
  'look.petals': { t: 'num', d: 1, min: 0, max: 3, step: 0.05, label: 'Falling petals' },
  'ground.type': { t: 'pick', d: 'meadow', options: ['meadow', 'concrete', 'sand', 'snow', 'none'], label: 'Ground' }, 'ground.size': { t: 'num', d: 240, min: 20, max: 2000, step: 10, unit: 'm', label: 'Ground size' },
  'ground.vista': { t: 'num', d: 0, min: 0, max: 2000, step: 10, unit: 'm', label: 'Land beyond the edge' },      // (drawn out to here, to be looked at: nothing walks on it)
  // what a level ground is made of (material/material.js): a surface of the library, or "mat:<id>" for a material of this world. Empty: as its type has it
  'ground.soft': { t: 'pick', d: 'none', options: ['none', 'snow', 'sand', 'clay', 'mud'], label: 'Gives way like' }, 'ground.softDeep': { t: 'num', d: 0, min: 0, max: 40, step: 0.5, unit: 'cm', label: 'How deep (0: as usual)' },
  'ground.surface': { t: 'text', d: '', max: 40, surface: true, label: 'Made of' },
  'ground.grass': { t: 'int', d: 26000, min: 0, max: 60000, label: 'Grass tufts' }, 'ground.grassTall': { t: 'num', d: 1, min: 0.2, max: 2.5, step: 0.05, label: 'Grass height' },
  // grass drawn as real blades (grass/), or as the tufts there were; what is sown, the season it is in, and how dry the summer has been. What was mown, trodden and sown by hand is kept beside the settings, as doc.groom
  'look.grass': { t: 'pick', d: 'tufts', options: ['tufts', 'blades'], label: 'Grass drawn as' }, 'look.trees': { t: 'pick', d: 'simple', options: ['simple', 'grown'], label: 'Trees drawn as' }, 'ground.mix': { t: 'pick', d: 'meadow', options: MIXTURE_IDS, label: 'What grows' },
  'ground.season': { t: 'pick', d: 'summer', options: SEASONS, label: 'Season of the grass' }, 'ground.drought': { t: 'num', d: 0, min: 0, max: 1, step: 0.05, label: 'Drought' },
  // the lie of the land (terrain.js): flat by default; the middle stays level for `level` metres whatever the land does further out
  'ground.land': { t: 'pick', d: 'flat', options: ['flat', 'hills', 'valley', 'island', 'dunes', 'peaks', 'overlook', 'strait', 'coast', 'bay', 'slope', 'reef'], label: 'Land' }, 'ground.relief': { t: 'num', d: 6, min: 0, max: 120, step: 0.5, unit: 'm', label: 'Relief' },
  'ground.scale': { t: 'num', d: 60, min: 10, max: 600, step: 5, unit: 'm', label: 'Feature size' }, 'ground.level': { t: 'num', d: 14, min: 0, max: 400, step: 1, unit: 'm', label: 'Level middle' }, 'ground.deep': { t: 'num', d: 7.5, min: 3, max: 30, step: 0.5, unit: 'm', label: 'Sea deep far out' },
  'ground.seed': { t: 'int', d: 1, min: 0, max: 9999, label: 'Seed' }, 'ground.water': { t: 'bool', d: false, label: 'Water' },
  // what was done to the land by hand, one feature a line (land/shape.js); how broad a valley's river is; and above which height snow lies on the ground whatever the season (0: nowhere)
  'ground.shape': { t: 'text', d: '', max: 3200, lines: 6, label: 'Shaped by hand' }, 'ground.river': { t: 'num', d: 1, min: 0.5, max: 4, step: 0.1, label: 'Breadth of the river' }, 'ground.snowLine': { t: 'num', d: 0, min: 0, max: 400, step: 0.5, unit: 'm', label: 'Snow lies above' },
  // the land carved as if by running water (land/erosion.js); at 0 it is left as it is
  'ground.erosion': { t: 'num', d: 0, min: 0, max: 2, step: 0.05, label: 'Erosion' }, 'ground.gullies': { t: 'num', d: 26, min: 6, max: 160, step: 1, unit: 'm', label: 'Gullies apart' }, 'ground.ridges': { t: 'num', d: 0.6, min: 0, max: 1, step: 0.05, label: 'Sharp ridges' }, 'ground.detail': { t: 'int', d: 5, min: 1, max: 7, label: 'Sizes of gully' },
  // the water (land/waves.js, land/water.js): with a wave height of 0 it is a plain sheet and the rest is not asked; the level is above or below where the land usually has its water
  'water.height': { t: 'num', d: 0, min: 0, max: 6, step: 0.02, unit: 'm', label: 'Wave height' }, 'water.length': { t: 'num', d: 20, min: 1, max: 160, step: 0.5, unit: 'm', label: 'Wave length' }, 'water.direction': { t: 'num', d: 57, min: 0, max: 360, step: 1, unit: '\u00b0', label: 'Wind towards' },
  'water.chop': { t: 'num', d: 0.5, min: 0, max: 1, step: 0.05, label: 'Choppiness' }, 'water.foam': { t: 'num', d: 0.5, min: 0, max: 2, step: 0.05, label: 'Foam' }, 'water.clear': { t: 'num', d: 6, min: 0.3, max: 40, step: 0.1, unit: 'm', label: 'Clear to' },
  // (sea: a table of ten waves, as worlds have had, or all that a wind raises over open water, with a swell through it: land/ocean.js)
  'water.sea': { t: 'pick', d: 'plain', options: ['plain', 'wind'], label: 'Kind of sea' }, 'water.spread': { t: 'num', d: 0.1, min: 0, max: 1, step: 0.05, label: 'Waves from all sides' }, 'water.swell': { t: 'num', d: 0, min: 0, max: 6, step: 0.05, unit: 'm', label: 'Swell height' }, 'water.swellLength': { t: 'num', d: 90, min: 10, max: 300, step: 1, unit: 'm', label: 'Swell length' }, 'water.swellDirection': { t: 'num', d: 20, min: 0, max: 360, step: 1, unit: '\u00b0', label: 'Swell towards' },
  'water.colour': { t: 'color', d: [0.07, 0.25, 0.27], label: 'Deep colour' }, 'water.level': { t: 'num', d: 0, min: -100, max: 100, step: 0.1, unit: 'm', label: 'Water level' }, 'water.float': { t: 'bool', d: false, label: 'Things float' },
  // a big world in pieces (stream.js): 0 keeps everything there, always. A country made by rules (sources.js) has no end, so it always has a reach
  'world.reach': { t: 'num', d: 0, min: 0, max: 2000, step: 16, unit: 'm', label: 'Reach' }, 'world.source': { t: 'pick', d: 'none', options: ['none', 'long road', 'landscape'], label: 'Country made by rules' }, 'world.seed': { t: 'int', d: 1, min: 0, max: 9999, label: 'Number it begins from' }, 'world.land': { t: 'text', d: '', max: 200000, label: 'What the landscape is made from' },
  'world.clock': { t: 'num', d: 0, min: 0, max: 120, step: 1, unit: 'min', label: 'Day goes on, a minute' },      // (in play: how many minutes of the day pass in one)
  'camera.dist': { t: 'num', d: 8.6, min: 1.6, max: 60, step: 0.1, unit: 'm', label: 'Camera distance' }, 'camera.pitch': { t: 'num', d: 26, min: 8, max: 75, step: 1, unit: '\u00b0', label: 'Camera pitch' },
  'camera.yaw': { t: 'num', d: 24, min: -360, max: 360, step: 1, unit: '\u00b0', label: 'Camera yaw' },
  'camera.fov': { t: 'num', d: 34, min: 12, max: 70, step: 1, unit: '\u00b0', label: 'Field of view' },
  'camera.mode': { t: 'pick', d: 'follow', options: ['follow', 'side', 'chase', 'top', 'shoulder', 'iso'], label: 'Camera' }, 'camera.card': { t: 'text', d: '', max: 90, label: 'View on its first card' },      // (card: "x y z, x y z, degrees": the eye, what it looks at, how wide. The Publish sheet writes it: cardview.js)      shoulder: close behind and a little to the right, on an arm that shortens rather than pass through a wall. iso: from one fixed side and height, for a place cut open to be looked into
  // the game: what winning is (play/components.js: GOALS), and what the player is told
  'game.goal': { t: 'pick', d: 'none', options: ['none', 'collect', 'reach', 'clear', 'survive', 'race', 'heat', 'session', 'quest', 'grow', 'song'], label: 'Goal' }, 'game.target': { t: 'int', d: 0, min: 0, max: 1000000, label: 'Target' },
  'game.time': { t: 'num', d: 0, min: 0, max: 3600, step: 5, unit: 's', label: 'Time limit' }, 'game.lives': { t: 'int', d: 0, min: 0, max: 99, label: 'Lives' }, 'game.turns': { t: 'bool', d: false, label: 'Fights in turns' }, 'game.balance': { t: 'bool', d: false, label: 'Balance and finishing strokes' }, 'game.saves': { t: 'bool', d: false, label: 'Goes on where it was left' }, 'game.clock': { t: 'pick', d: 'at once', options: ['at once', 'at the first gate'], label: 'A race\u2019s clock starts' },
  'game.title': { t: 'text', d: '', max: 60, label: 'Title' }, 'game.brief': { t: 'text', d: '', max: 240, label: 'Brief' }, 'game.by': { t: 'text', d: '', max: 80, label: 'Made by' }, 'game.quest': { t: 'text', d: '', max: 2400, lines: 6, label: 'Quest steps' },      // one step a line: see play/quest.js
  'game.goals': { t: 'text', d: '', max: 900, lines: 5, label: 'Goals to tick off' }, 'game.next': { t: 'text', d: '', max: 40, label: 'The place after this one' },      // goals: one a line, written as a quest's surf steps, done in any order and kept between visits (play/quest.js: parseGoals). next: the template the end card offers to go on to
  'game.fall': { t: 'num', d: -14, min: -1000, max: 1000, step: 0.5, unit: 'm', label: 'Fall line' },      // below this height the player is down: lower it for a pit, raise it and the floor is lava  // a settlement (goal "grow", play/settle.js): who and what it starts with
  'game.people': { t: 'int', d: 4, min: 1, max: 200, label: 'People at the start' }, 'game.food': { t: 'int', d: 30, min: 0, max: 5000, label: 'Food at the start' }, 'game.wood': { t: 'int', d: 40, min: 0, max: 5000, label: 'Wood at the start' }, 'game.stone': { t: 'int', d: 0, min: 0, max: 5000, label: 'Stone at the start' },
  // sound (engine/audio): music that writes itself in a style, from a tune number; the air of the place; how loud each is.
  // track: the file name of the author's own music, played in place of the style on a device that holds that file.
  'sound.music': { t: 'pick', d: 'calm', options: ['none', ...MUSIC, 'score'], labels: { score: 'score: the world\u2019s own, written down' }, label: 'Music' }, 'sound.tune': { t: 'int', d: 1, min: 1, max: 999, label: 'Tune' }, 'sound.musicVolume': { t: 'num', d: 0.6, min: 0, max: 1, step: 0.05, label: 'Music volume' },
  'sound.air': { t: 'pick', d: 'meadow', options: ['none', ...AMBIENCES], label: 'Air of the place' }, 'sound.airVolume': { t: 'num', d: 0.6, min: 0, max: 1, step: 0.05, label: 'Air volume' },
  'sound.effects': { t: 'num', d: 0.8, min: 0, max: 1, step: 0.05, label: 'Effects volume' }, 'sound.track': { t: 'text', d: '', max: 80, label: 'Your own track' }, 'sound.trackAsset': { t: 'text', d: '', max: 80, label: 'Where the track is kept on the server' },
  // a game controller (engine/pads.js): what each button does (a, b and c are the game's three buttons: play/controls.js says what
  // each means in a world), which stick moves, and how it feels. USB or Bluetooth is all one by the time a page sees a controller.
  ...Object.fromEntries(BUTTONS.map((b) => ['controls.' + b, { t: 'pick', d: USUAL[b], options: ACTIONS, label: 'Button ' + b }])),
  'controls.sticks': { t: 'pick', d: USUAL.sticks, options: ['usual', 'swapped'], label: 'Sticks' }, 'controls.dpad': { t: 'bool', d: USUAL.dpad, label: 'The d-pad moves too' },
  'controls.dead': { t: 'num', d: USUAL.dead, min: 0, max: 0.6, step: 0.01, label: 'Dead zone' }, 'controls.look': { t: 'num', d: USUAL.look, min: 0.2, max: 4, step: 0.05, label: 'Looking speed' },
  'controls.invert': { t: 'bool', d: USUAL.invert, label: 'Push up to look down' }, 'controls.rumble': { t: 'bool', d: USUAL.rumble, label: 'Rumble' },
  // the stick and buttons on a touch screen: which thumb has the buttons, how big they are, and where each rests, as shares of the
  // screen from its top left corner (-1: the usual corner)
  'controls.hand': { t: 'pick', d: 'right', options: ['right', 'left'], label: 'Buttons under the thumb of the' }, 'controls.touchSize': { t: 'num', d: 1, min: 0.7, max: 1.6, step: 0.05, label: 'Size on a touch screen' },
  'controls.stickX': { t: 'num', d: -1, min: -1, max: 1, step: 0.01, label: 'Stick, across' }, 'controls.stickY': { t: 'num', d: -1, min: -1, max: 1, step: 0.01, label: 'Stick, down' },
  'controls.padX': { t: 'num', d: -1, min: -1, max: 1, step: 0.01, label: 'Buttons, across' }, 'controls.padY': { t: 'num', d: -1, min: -1, max: 1, step: 0.01, label: 'Buttons, down' },
  // a car on a touch screen: pedals under one thumb and the wheel under the other (the stick only steers then), or all of it on the stick
  // what there is to drive on a circuit, one event a line (race/events.js)
  'race.events': { t: 'text', d: '', max: 4000, lines: 8, label: 'Events' },
  'controls.driving': { t: 'pick', d: 'pedals', options: ['pedals', 'stick'], label: 'A car, by touch' },
  'controls.keys': { t: 'text', d: '', max: 400, lines: 4, label: 'Keys' },      // which keys do what, one action a line, "a: space, j"; what is not named keeps its usual keys (play/screen.js)
  // what the game shows while it is played (play/screen.js): how it looks, its colour, how big it is written, and where each part stands, one a line
  'screen.look': { t: 'pick', d: 'auto', options: LOOK_IDS, label: 'Look of the screen' }, 'screen.color': { t: 'text', d: '', max: 7, label: 'Its main colour, like #ff5a4a' }, 'screen.text': { t: 'num', d: 1, min: 0.7, max: 1.6, step: 0.05, label: 'Size of what is shown' },
  'screen.plates': { t: 'pick', d: 'as the look', options: ['as the look', 'clear', 'solid'], label: 'Behind the words' }, 'screen.layout': { t: 'text', d: '', max: 9000, lines: 6, label: 'Where each part stands' },
  // the design of it, over the look: lettering, corners, edges, buttons, and the colours of the words, of what is behind them and of a warning
  'screen.font': { t: 'pick', d: 'as the look', options: DESIGN.font, label: 'Lettering' }, 'screen.corner': { t: 'pick', d: 'as the look', options: DESIGN.corner, label: 'Corners' }, 'screen.edge': { t: 'pick', d: 'as the look', options: DESIGN.edge, label: 'Edges' }, 'screen.buttons': { t: 'pick', d: 'as the look', options: DESIGN.buttons, label: 'Shape of the buttons' },
  'screen.ink': { t: 'text', d: '', max: 7, label: 'Colour of the words' }, 'screen.plate': { t: 'text', d: '', max: 7, label: 'Colour behind the words' }, 'screen.warn': { t: 'text', d: '', max: 7, label: 'Colour of a warning' },
};
// figures: Kawabe's people. The wayfarer is who the player walks as.
export const FIGURES = {
  'figure:wayfarer': { label: 'Wayfarer (player)', group: 'People', body: 'none', params: { pace: { t: 'num', d: 5.2, min: 1, max: 14, step: 0.1, unit: 'm/s' }, staff: { t: 'bool', d: true } } },
  'figure:villager': { label: 'Villager', group: 'People', body: 'none', params: { role: { t: 'pick', d: 'farmer', options: ['farmer', 'carpenter', 'mason', 'weaver', 'smith', 'merchant', 'elder', 'child', 'plain'] }, hue: { t: 'int', d: 0, min: 0, max: 5 }, tone: { t: 'int', d: 0, min: 0, max: 2 },
    act: { t: 'pick', d: 'idle', options: ['idle', 'talk', 'listen', 'wave', 'work', 'forage', 'sit', 'cheer'] } } },
  // one of Kawabe's still ones: masked, grey, slow. Something to be wary of.
  'figure:still': { label: 'Still one', group: 'People', body: 'none', params: {}, comps: { walk: { pace: 2.4 }, bot: { mode: 'chase', sight: 9 }, health: { hp: 2, points: 5 } } },
};

// The catalog: every kind a world may use, with its label, group, settings and what the physics is told. Built once from the manifest.
export function catalog(manifest = { assets: {} }) {
  const kinds = {}, library = manifest.materials || {}, wearable = [];
  // what a thing may be made of: the kit's plain names, then the library's surfaces, then this world's own materials (knowMaterials)
  const wearing = (params) => { const hit = Object.entries(params).filter(([, f]) => f.surfaces); if (!hit.length) return params; const own = { ...params }; for (const [name, f] of hit) { own[name] = { ...f, options: [...f.options, ...Object.keys(library)] }; wearable.push({ fld: own[name], base: own[name].options }); } return own; };
  const sitters = Object.entries(manifest.people || {}).filter(([, d]) => !d.still && d.curl?.length).map(([id]) => id), sits = { t: 'pick', d: 'auto', options: ['auto', 'nobody', ...sitters], label: 'Who sits in it' };      // (people with hands that can hold a wheel)
  for (const [id, d] of Object.entries(manifest.assets || {})) kinds['asset:' + id] = { label: d.label || id, group: d.group || 'Models', body: d.stands ? 'fixed' : 'dynamic', params: { ...(d.paint ? { paint: { t: 'color', d: clothColor(d.paint), label: d.paint.label } } : {}), ...(d.seat ? { driver: sits } : {}) }, size: d.size, mass: d.mass, asset: id, thumb: d.thumb, cls: d.wikidata_class, scalable: true, ...(d.decks ? { decks: d.decks } : {}), ...(d.words ? { words: d.words } : {}), ...(d.comps ? { comps: d.comps } : {}) };      // (decks: the flat shelves of a rack, to set things on; words: what else it may be asked for by, find.js)
  const pic = (k) => 'assets/thumb/' + k.replace(':', '_') + '.jpg';      // made kinds are pictured by tools/thumbs.html, like the models
  for (const [id, d] of Object.entries(manifest.sets || {})) kinds['set:' + id] = { label: d.label || id, group: 'Sets', body: 'fixed', params: {}, size: d.size, set: id, thumb: d.thumb || pic('set:' + id), scalable: false, once: true };      // a place built and lit beforehand (render/set.js)
  for (const [k, v] of Object.entries(KIT)) kinds[k] = { label: v.label, group: v.group, body: v.body || 'dynamic', params: wearing(v.seats && sitters.length ? { ...v.params, driver: sits } : v.params), scalable: false, thumb: pic(k), ...(v.comps ? { comps: v.comps } : {}) };
  for (const [k, v] of Object.entries(treeKinds())) kinds[k] = { label: v.label, group: 'Trees', body: v.body, params: v.params, scalable: false, thumb: pic(k), about: v.about };      // trees that are grown (grow/kinds.js)
  for (const [k, v] of Object.entries(FIGURES)) kinds[k] = { label: v.label, group: v.group, body: 'none', params: v.params, scalable: false, figure: true, thumb: pic(k), ...(v.comps ? { comps: v.comps } : {}) };
  // figures that arrive as rigged files (figure/rigged.js): a hero an artist made, or the stand-in for one
  for (const [id, d] of Object.entries(manifest.heroes || {})) kinds['figure:' + id] = { label: d.label || id, group: 'People', body: 'none', params: {}, scalable: false, figure: true, hero: id, thumb: d.thumb || pic('figure:' + id), comps: { walk: { pace: d.pace ?? 1.4 } } };
  // people who came as a surface with pictures of its own, on the skeleton everybody shares (figure/persons.js): they walk, run and fight like anybody
  for (const [id, d] of Object.entries(manifest.people || {})) kinds['figure:' + id] = { label: d.label || id, group: 'People', body: 'none', params: { ...(d.cloth ? { cloth: { t: 'color', d: clothColor(d.cloth), label: d.cloth.label } } : {}), tall: { t: 'num', d: 1, min: 0.8, max: 1.25, step: 0.01, label: 'Height' }, ...(d.curl?.length && !d.still ? { staff: { t: 'bool', d: false, label: 'Carries a staff' } } : {}), act: { t: 'pick', d: 'idle', options: ['idle', 'talk', 'listen', 'wave', 'work', 'forage', 'sit', 'cheer'], label: 'Doing' } }, scalable: false, figure: true, person: id, thumb: d.thumb || pic('figure:' + id), comps: { walk: { pace: d.pace ?? 4.2 } } };
  // animals on four legs (animal/animals.js): alive as soon as a world is played, and each stands as high as it is asked to
  for (const [id, d] of Object.entries(manifest.animals || {})) kinds['animal:' + id] = { label: d.label || id, group: 'Animals', body: 'none', params: { coat: { t: 'pick', d: 'as made', options: COAT_IDS, label: 'Coat' }, saddle: { t: 'bool', d: true, label: 'Saddle' }, size: { t: 'num', d: 1, min: 0.6, max: 1.2, step: 0.01, label: 'Size' } }, scalable: false, animal: id, thumb: d.thumb || pic('animal:' + id), comps: { ride: {} } };
  return { kinds, components: COMPONENTS, attribution: manifest.attribution || '', materials: library, wearable };
}
// A world's own materials (doc.materials: id -> an arcadia.material/1 document) can be chosen wherever a surface of the library can.
export function knowMaterials(cat, doc) { const own = Object.keys(doc.materials || {}).map((id) => MAT + id); for (const w of cat.wearable || []) w.fld.options = [...w.base, ...own]; }
// shapes of a model whose finish names a material there is not are matt; -> what each asked for
function mendFinishes(m, cat, doc) { const bad = []; for (const s of m.shapes) if (s.finish && !FINISH_NAMES.includes(s.finish) && !surfaceOf(s.finish, cat.materials, doc.materials)) { bad.push([s.id, s.finish]); s.finish = 'matte'; } return bad; }
const libraryOf = (cat) => (cat.materials && Object.keys(cat.materials).length ? cat.materials : null);      // (null: no library is known here, so no name can be said to be wrong)

// A world's own characters (doc.characters: id -> an arcadia.character/1 document) are figures like Kawabe's: "figure:<id>". A
// figure of one starts with the behaviours its abilities name (walk, health, and player or bot).
export const FIGURE = 'figure:';
export function knowCharacters(cat, doc) {
  // (one who has the name of somebody in the catalogue stands in front of them, for as long as this world has them)
  const under = cat.under || (cat.under = {});
  for (const [k, v] of Object.entries(cat.kinds)) if (v.character && !doc.characters?.[v.character]) { if (under[k]) cat.kinds[k] = under[k]; else delete cat.kinds[k]; }
  for (const id of Object.keys(doc.characters || {})) { const was = cat.kinds[FIGURE + id]; if (was && !was.character) under[FIGURE + id] = was; }
  for (const [id, ch] of Object.entries(doc.characters || {})) cat.kinds[FIGURE + id] = { label: ch.name, group: 'People', body: 'none', params: {}, scalable: false, figure: true, character: id, thumb: (cat.kinds[FIGURE + id]?.character && cat.kinds[FIGURE + id].thumb) || null, comps: characterComps(ch) };
}
const CHARACTER_ID = (id) => MODEL_ID.test(id || '') && !RESERVED.includes(id);

// A world's own models (doc.models: id -> an arcadia.model/1 document) are kinds like any other: "model:<id>". The catalog is told
// of them here, whenever the set of models changes.
export function knowModels(cat, doc) {
  for (const k of Object.keys(cat.kinds)) if (k.startsWith(MODEL) && !doc.models?.[k.slice(MODEL.length)]) delete cat.kinds[k];
  for (const [id, m] of Object.entries(doc.models || {})) cat.kinds[MODEL + id] = { ...modelKind(id, m), thumb: cat.kinds[MODEL + id]?.thumb || null };
  return cat;
}
// A world's own trees (doc.trees: id -> an arcadia.tree/1 document) are kinds too: "tree:<id>", beside the ones on the shelf.
export function knowTrees(cat, doc) {
  for (const [k, v] of Object.entries(cat.kinds)) if (v.tree && !doc.trees?.[v.tree]) delete cat.kinds[k];
  for (const [id, t] of Object.entries(doc.trees || {})) cat.kinds[TREE + id] = { ...ownKind(id, t), thumb: cat.kinds[TREE + id]?.thumb || null };
  // and so are the models it carries that came from files (doc.things: haven/thing.js): "thing:<id>"
  for (const [k, v] of Object.entries(cat.kinds)) if (v.thing && !doc.things?.[v.thing]) delete cat.kinds[k];
  for (const [id, t] of Object.entries(doc.things || {})) cat.kinds[THING + id] = { ...thingKind(id, t), thumb: cat.kinds[THING + id]?.thumb || null };
  return cat;
}
const TREE_ID = (id) => MODEL_ID.test(id || '') && !TREE_RESERVED.includes(id), TREES = 60;
// A world's own rule sets for buildings (doc.rules: id -> an arcadia.rules/1 document) are kinds too: "house:<id>". They are looked over before they
// are taken in (build/grammar.js checkRules), and never carried out as anything but rules. A world without any has no such entry at all.
export function knowRules(cat, doc) {
  useRules(KIT, doc); for (const [k, v] of Object.entries(cat.kinds)) if (v.ruled && !doc.rules?.[k.slice(HOUSE.length)]) delete cat.kinds[k];
  for (const id of Object.keys(doc.rules || {})) { const k = KIT[HOUSE + id]; cat.kinds[HOUSE + id] = { label: k.label, group: k.group, body: k.body, params: k.params, scalable: false, thumb: null, ruled: true, ...(k.comps ? { comps: k.comps } : {}) }; }
  return cat;
}
const RULE_ID = (id) => MODEL_ID.test(id) && !Object.hasOwn(HOUSES, id), RULESETS = 24;
const MODEL_ID = { test: (id) => typeof id === 'string' && /^[a-z][a-z0-9_-]{0,31}$/.test(id) && !SHARED.has(id) };      // (lower-case letters, digits, - and _; and not a name every object answers to)

export function newWorld(name = 'Untitled world') {
  const settings = {}; for (const [k, fld] of Object.entries(SETTINGS)) setPath(settings, k.split('.'), clone(fld.d));
  return { format: FORMAT, meta: { name, notes: '' }, settings, materials: {}, models: {}, characters: {}, luts: {}, entities: {}, order: [] };
}

function getPath(o, parts) { for (const k of parts) { if (o == null) return undefined; o = o[k]; } return o; }
function setPath(o, parts, value) {
  for (let i = 0; i < parts.length - 1; i++) { const k = parts[i]; if (o[k] == null || typeof o[k] !== 'object') o[k] = /^\d+$/.test(parts[i + 1]) ? [] : {}; o = o[k]; }
  const last = parts[parts.length - 1]; if (value === undefined) { if (Array.isArray(o)) o.splice(+last, 1); else delete o[last]; } else o[last] = value;
}

// A thing is looked up among a world's own things, a kind among the catalogue's own kinds, a setting among the settings there
// are. Every object also answers to "constructor", "__proto__" and the like: a command aimed at one of those names must find
// nothing, or it would be carried out on what every object in the page shares.
const SHARED = new Set(['__proto__', 'constructor', 'prototype']);
const owns = (table, key) => typeof key === 'string' && !!table && Object.hasOwn(table, key);

// An entity made whole: every field present, every value of the right type and inside its limits. Throws if the kind is unknown.
export function normalize(e, cat, problems) {
  const k = owns(cat.kinds, e.kind) ? cat.kinds[e.kind] : null; if (!k) throw new Error(`unknown kind "${String(e.kind).slice(0, 60)}"`);
  const note = (path, v) => problems?.push({ id: e.id, path, message: `"${path}" was out of range or the wrong type; set to ${JSON.stringify(v)}` });
  const take = (name, fld, d) => { const [v, changed] = fit({ ...fld, d: d ?? fld.d }, e[name] === undefined ? (d ?? fld.d) : e[name]); if (changed && e[name] !== undefined) note(name, v); return v; };
  const out = { id: String(e.id), name: take('name', F.name, k.label) || k.label, kind: e.kind, pos: take('pos', F.pos), rot: take('rot', F.rot), scale: k.scalable ? take('scale', F.scale) : 1,
    body: take('body', F.body, k.body), hidden: take('hidden', F.hidden), locked: take('locked', F.locked), p: {}, c: {} };
  for (const [name, fld] of Object.entries(k.params)) { const given = e.p?.[name], [v, changed] = fit(fld, given === undefined ? clone(fld.d) : given); if (changed && given !== undefined) note('p.' + name, v); out.p[name] = v; }
  for (const name of Object.keys(e.p || {})) if (!owns(k.params, name)) { if (problems) problems.push({ id: e.id, path: 'p.' + name, message: `"${e.kind}" has no setting called "${name}"; dropped` }); else throw new Error(`"${e.kind}" has no setting called "${name}"; it has ${Object.keys(k.params).join(', ') || 'none'}`); }
  // a kind can come with behaviours (a coin is a pickup that spins): a new thing gets them unless it says otherwise
  for (const [name, given] of Object.entries(e.c && typeof e.c === 'object' ? e.c : e.c === undefined && k.comps ? k.comps : {})) {
    try { out.c[name] = component(name, given, problems, e.id); } catch (err) { problems?.push({ id: e.id, path: 'c.' + name, message: err.message + '; dropped' }); if (!problems) throw err; }
  }
  return out;
}
// A behaviour's settings made whole. Throws if there is no such behaviour.
export function component(name, given, problems, id) {
  const def = COMPONENTS[name]; if (!def) throw new Error(`there is no behaviour called "${name}"`);
  const out = {}, g = given && typeof given === 'object' ? given : {};
  for (const [k, fld] of Object.entries(def.params)) { const [v, changed] = fit(fld, g[k] === undefined ? clone(fld.d) : g[k]); if (changed && g[k] !== undefined) problems?.push({ id, path: `c.${name}.${k}`, message: `out of range or the wrong type; set to ${JSON.stringify(v)}` }); out[k] = v; }
  for (const k of Object.keys(g)) if (!(k in def.params)) { if (problems) problems.push({ id, path: `c.${name}.${k}`, message: `"${name}" has no setting called "${k}"; dropped` }); else throw new Error(`"${name}" has no setting called "${k}"`); }
  return out;
}

// Check a whole document and mend what can be mended. Returns { doc, problems }.
export function repair(doc, cat) {
  const problems = [], out = newWorld(typeof doc?.meta?.name === 'string' && doc.meta.name.trim() ? doc.meta.name : 'Untitled world');
  if (doc?.meta && doc.meta.name != null && typeof doc.meta.name !== 'string') problems.push({ id: 'world', path: 'meta.name', message: 'the name was not text; the world is called "Untitled world"' });
  if (doc?.format !== FORMAT) problems.push({ id: 'world', path: 'format', message: `expected ${FORMAT}` });
  out.meta.notes = typeof doc?.meta?.notes === 'string' ? doc.meta.notes.slice(0, 2000) : '';
  if (doc?.meta && doc.meta.notes != null && typeof doc.meta.notes !== 'string') problems.push({ id: 'world', path: 'meta.notes', message: 'the notes were not text; left empty' });
  for (const [k, fld] of Object.entries(SETTINGS)) { const given = getPath(doc?.settings, k.split('.')); if (given === undefined) continue; const [v, changed] = fit(fld, given); if (changed) problems.push({ id: 'world', path: 'settings.' + k, message: `out of range; set to ${JSON.stringify(v)}` }); setPath(out.settings, k.split('.'), v); }
  let pictured = 0; for (const [id, m] of Object.entries(doc?.materials && typeof doc.materials === 'object' ? doc.materials : {})) {
    const say = (path, message) => problems.push({ id: 'world', path: `materials.${id}${path ? '.' + path : ''}`, message });
    if (!isMaterialId(id)) { say('', 'a material id is lower-case letters, digits, - and _; left out'); continue; } if (Object.keys(out.materials).length >= MATERIAL_LIMITS.materials) { say('', `a world can hold ${MATERIAL_LIMITS.materials} materials; left out`); continue; }
    const r = repairMaterial(m, libraryOf(cat)); for (const q of r.problems) say(q.path, q.message); if (r.doc.picture && ++pictured > MATERIAL_LIMITS.pictures) { delete r.doc.picture; say('picture', `a world can hold ${MATERIAL_LIMITS.pictures} materials with pictures of their own; this one\u2019s were left out`); } out.materials[id] = r.doc;
  }
  knowMaterials(cat, out);
  { const g = out.settings.ground; if (g.surface && !surfaceOf(g.surface, cat.materials, out.materials)) { problems.push({ id: 'world', path: 'settings.ground.surface', message: `there is no material called "${g.surface}"; the ground is as its type has it` }); g.surface = ''; } }
  for (const [id, m] of Object.entries(doc?.models && typeof doc.models === 'object' ? doc.models : {})) {
    if (!MODEL_ID.test(id)) { problems.push({ id: 'world', path: 'models.' + id, message: 'a model id is lower-case letters, digits, - and _; left out' }); continue; }
    try { const r = repairModel(m); out.models[id] = r.doc; for (const [sid, f] of mendFinishes(r.doc, cat, out)) r.problems.push({ path: `${sid}.finish`, message: `there is no finish or material called "${f}"; set to matte` }); for (const q of r.problems) problems.push({ id: 'world', path: `models.${id}.${q.path}`, message: q.message }); } catch (err) { problems.push({ id: 'world', path: 'models.' + id, message: err.message + '; left out' }); }
  }
  knowModels(cat, out);
  for (const [id, ch] of Object.entries(doc?.characters && typeof doc.characters === 'object' ? doc.characters : {})) {
    if (!CHARACTER_ID(id)) { problems.push({ id: 'world', path: 'characters.' + id, message: 'a character id is lower-case letters, digits, - and _, and not wayfarer, villager or still; left out' }); continue; }
    const r = repairCharacter(ch); out.characters[id] = r.doc; for (const q of r.problems) problems.push({ id: 'world', path: `characters.${id}.${q.path}`, message: q.message });
  }
  knowCharacters(cat, out);
  if (doc?.score != null) { const r = checkScore(doc.score); if (r.score) out.score = r.score; else problems.push({ id: 'world', path: 'score', message: `${r.problems[0] || 'not a score this can read'}; left out` }); }
  if (out.settings.sound.music === 'score' && !out.score) { out.settings.sound.music = 'calm'; problems.push({ id: 'world', path: 'settings.sound.music', message: 'the world asks for a score it does not have; set to calm' }); }
  for (const [id, p] of Object.entries(doc?.pictures && typeof doc.pictures === 'object' ? doc.pictures : {})) {
    if (!MODEL_ID.test(id) || !checkPicture(p) || Object.keys(out.pictures ||= {}).length >= PICTURES) { problems.push({ id: 'world', path: 'pictures.' + id, message: 'not a picture this can show; left out' }); continue; }
    out.pictures[id] = { name: String(p.name || id).slice(0, 40), src: p.src };
  }
  for (const [id, L] of Object.entries(doc?.luts && typeof doc.luts === 'object' ? doc.luts : {})) {
    if (!MODEL_ID.test(id) || !checkLut(L) || Object.keys(out.luts).length >= LUTS) { problems.push({ id: 'world', path: 'luts.' + id, message: 'not a colour table this can read; left out' }); continue; }
    out.luts[id] = { name: String(L.name || id).slice(0, 40), size: L.size, data: L.data };
  }
  if (doc?.sky != null) { const r = checkSky(doc.sky); if (r.sky) out.sky = r.sky; else problems.push({ id: 'world', path: 'sky', message: `${r.why}; left out` }); }
  if (out.settings.look.sky === 'photo' && !out.sky) { out.settings.look.sky = 'clock'; problems.push({ id: 'world', path: 'settings.look.sky', message: 'the world asks for a sky from a photograph and has none; lit by the hour' }); }
  // a world's own recipes for what things give off (parts/recipe.js); a world that has none says nothing of them
  for (const [id, q] of Object.entries(doc?.particles && typeof doc.particles === 'object' ? doc.particles : {})) {
    if (!MODEL_ID.test(id) || Object.keys(out.particles || {}).length >= OWN_RECIPES) { problems.push({ id: 'world', path: 'particles.' + id, message: 'a recipe\u2019s id is lower-case letters, digits, - and _, and a world holds at most ' + OWN_RECIPES + '; left out' }); continue; }
    const r = repairRecipe(q, { sparse: true }); (out.particles ||= {})[id] = r.doc; for (const p of r.problems) problems.push({ id: 'world', path: `particles.${id}.${p.path}`, message: p.message });
  }
  for (const [id, t] of Object.entries(doc?.trees && typeof doc.trees === 'object' ? doc.trees : {})) {
    if (!TREE_ID(id) || Object.keys(out.trees || {}).length >= TREES) { problems.push({ id: 'world', path: 'trees.' + id, message: 'a tree id is lower-case letters, digits, - and _, and not the name of a species; left out' }); continue; }
    const r = repairTree(t); (out.trees ||= {})[id] = r.doc; for (const q of r.problems) problems.push({ id: 'world', path: `trees.${id}.${q.path}`, message: q.message });
  }
  for (const [id, t] of Object.entries(doc?.things && typeof doc.things === 'object' ? doc.things : {})) {
    const r = isThing(id) && Object.keys(out.things || {}).length < THINGS ? checkThing(t) : { why: `its id is lower-case letters, digits, - and _, and a world holds at most ${THINGS}` }; if (r.thing) (out.things ||= {})[id] = r.thing; else problems.push({ id: 'world', path: 'things.' + id, message: `${r.why}; left out` });
  }
  knowTrees(cat, out);
  if (doc?.groom != null) { if (checkGroom(doc.groom)) out.groom = { schema: doc.groom.schema, plots: doc.groom.plots, data: doc.groom.data }; else problems.push({ id: 'world', path: 'groom', message: 'not a map of the grass this can read; left out' }); }
  for (const [id, r] of Object.entries(doc?.rules && typeof doc.rules === 'object' ? doc.rules : {})) {
    const c = RULE_ID(id) ? okRules(r) : { ok: false, problems: ['the id of a rule set is lower-case letters, digits, - and _, and not the name of one of our houses'] }; if (!c.ok || Object.keys(out.rules || {}).length >= RULESETS) { problems.push({ id: 'world', path: 'rules.' + id, message: (c.problems[0] || `a world holds at most ${RULESETS} rule sets`) + '; left out' }); continue; } (out.rules ||= {})[id] = clone(r);
  }
  knowRules(cat, out);
  const given = doc?.entities && typeof doc.entities === 'object' ? doc.entities : {}, ids = Array.isArray(doc?.order) ? [...new Set(doc.order.filter((id) => owns(given, id)))] : []; for (const id of Object.keys(given)) if (!ids.includes(id)) ids.push(id);
  for (const id of ids) { if (SHARED.has(id)) { problems.push({ id: 'world', path: 'entities', message: `"${id}" cannot be the id of a thing; left out` }); continue; } try { out.entities[id] = normalize({ ...doc.entities[id], id }, cat, problems); out.order.push(id); } catch (err) { problems.push({ id, path: 'kind', message: err.message + '; left out' }); } }
  if (doc?.learned != null) { const q = doc.learned; if (lightOnFile(q)) out.learned = { v: 1, file: q.file }; else if (readLight(q)) out.learned = { v: 1, middle: q.middle.slice(), reach: q.reach, high: q.high, sky: +q.sky || 0, bounce: +q.bounce || 0, ...(q.lamps > 0 ? { lamps: q.lamps | 0, lamp: +q.lamp || 0, when: q.when === 'always' ? 'always' : 'dusk' } : {}), data: q.data }; else problems.push({ id: 'world', path: 'learned', message: 'not light this can read; left out' }); }
  return { doc: out, problems };
}

const OWN_RECIPES = 32;
const ENTITY_ROOTS = new Set(['name', 'pos', 'rot', 'scale', 'body', 'hidden', 'locked', 'p', 'c']);
const LAND = new Set(['ground.land', 'ground.relief', 'ground.scale', 'ground.level', 'ground.deep', 'ground.seed', 'ground.size', 'ground.vista', 'ground.erosion', 'ground.gullies', 'ground.ridges', 'ground.detail', 'ground.shape', 'ground.river']);       // the settings that change how high the ground is

// Where a thing set down at (x, z) from the height `from` would come to stand: on the highest shelf or table top beneath it (a model's
// decks, turned and scaled as the model is), else on the ground. skip: the id of the thing being set down. -> { y, on: that thing | null }
export function restAt(store, x, z, from = Infinity, skip = null, ground = 0) {
  let y = ground, on = null; const RAD = Math.PI / 180;
  for (const e of store.list()) {
    if (e.id === skip || e.hidden) continue; const k = store.cat.kinds[e.kind]; if (!k || !k.decks || Math.abs(e.rot[0]) > 0.5 || Math.abs(e.rot[2]) > 0.5) continue;      // (a rack lying on its side has no shelves)
    const s = e.scale || 1, a = e.rot[1] * RAD, dx = x - e.pos[0], dz = z - e.pos[2], lx = (dx * Math.cos(a) - dz * Math.sin(a)) / s, lz = (dx * Math.sin(a) + dz * Math.cos(a)) / s;
    for (const d of k.decks) { const top = e.pos[1] + d.y * s; if (lx >= d.x[0] && lx <= d.x[1] && lz >= d.z[0] && lz <= d.z[1] && top <= from + 0.02 && top > y) { y = top; on = e; } }
  }
  return { y, on };
}

export function createStore(doc, cat) {
  if (!doc.materials) doc.materials = {}; knowMaterials(cat, doc);
  if (!doc.models) doc.models = {}; knowModels(cat, doc);      // a world made before there were models has none; the catalog learns the ones it has
  if (!doc.characters) doc.characters = {}; knowCharacters(cat, doc); knowTrees(cat, doc); knowRules(cat, doc);
  const S = { doc, cat, undoStack: [], redoStack: [], rev: 0 }, listeners = [];
  let seq = 0; for (const id of Object.keys(doc.entities)) { const m = /^e(\d+)$/.exec(id); if (m) seq = Math.max(seq, +m[1]); }
  S.newId = () => { do { seq++; } while (doc.entities['e' + seq]); return 'e' + seq; };
  S.get = (id) => (owns(doc.entities, id) ? doc.entities[id] : undefined);
  S.list = () => doc.order.map((id) => doc.entities[id]);
  S.on = (fn) => { listeners.push(fn); return () => listeners.splice(listeners.indexOf(fn), 1); };

  // one command, applied to the document; returns the command that undoes it
  function one(op) {
    if (op.op === 'add') {
      const e = normalize({ ...op.entity, id: '?' }, cat); e.id = typeof op.entity.id === 'string' && op.entity.id && !SHARED.has(op.entity.id) && !(op.entity.id in doc.entities) ? op.entity.id : S.newId();      // checked before it is given a number
      doc.entities[e.id] = e; const at = Number.isInteger(op.index) ? Math.max(0, Math.min(doc.order.length, op.index)) : doc.order.length; doc.order.splice(at, 0, e.id);
      op.id = e.id; op.entity = clone(e); return { op: 'remove', id: e.id };      // the command now carries what was really added, so doing it again gives the same thing with the same id
    }
    if (op.op === 'remove') {
      const e = S.get(op.id); if (!e) throw new Error(`nothing has the id "${String(op.id).slice(0, 60)}"`);
      const index = doc.order.indexOf(op.id); delete doc.entities[op.id]; doc.order.splice(index, 1); return { op: 'add', entity: e, index };
    }
    if (op.op === 'order') {
      const from = doc.order.indexOf(op.id); if (from < 0) throw new Error(`nothing has the id "${op.id}"`);
      doc.order.splice(from, 1); doc.order.splice(Math.max(0, Math.min(doc.order.length, op.index | 0)), 0, op.id); return { op: 'order', id: op.id, index: from };
    }
    if (op.op === 'set') {
      const parts = String(op.path).split('.'); let value = clone(op.value); if (value === null) value = undefined;
      if (parts.some((part) => SHARED.has(part))) throw new Error(`"${String(op.path).slice(0, 60)}" is not something that can be set`);
      if (op.id === 'world') {
        if (parts[0] === 'meta' && (parts[1] === 'name' || parts[1] === 'notes') && parts.length === 2) { const old = doc.meta[parts[1]]; doc.meta[parts[1]] = String(value ?? '').slice(0, parts[1] === 'name' ? 80 : 2000); return { op: 'set', id: 'world', path: op.path, value: old }; }
        if (parts[0] === 'materials') {
          // a material of this world: whole, at "materials.<id>" (null takes it away), or one thing about it, at "materials.<id>.rough"
          const mid = parts[1], L = libraryOf(cat); if (parts.length < 2 || !isMaterialId(mid)) throw new Error('a material is set at "materials.<id>" or "materials.<id>.<field>", and its id is lower-case letters, digits, - and _');
          const has = owns(doc.materials, mid) ? doc.materials[mid] : null, full = (m) => { if (m?.picture && !has?.picture && Object.values(doc.materials).filter((x) => x.picture).length >= MATERIAL_LIMITS.pictures) throw new Error(`a world can hold ${MATERIAL_LIMITS.pictures} materials with pictures of their own; take one away first`); };
          if (parts.length > 2) { if (!has) throw new Error(`there is no material "${mid}" in this world${Object.keys(doc.materials).length ? `; it has ${Object.keys(doc.materials).join(', ')}` : ''}`); const at = parts.slice(2).join('.'); if (at === 'picture') full({ picture: value }); return { op: 'set', id: 'world', path: op.path, value: setMaterial(has, at, value, L) }; }
          const old = has ? clone(has) : null;
          if (value === undefined) {
            if (!has) throw new Error(`there is no material "${mid}"`); const users = usersOf(doc, mid);
            if (users.length) throw new Error(`${users.slice(0, 4).map((u) => u.name).join(', ')}${users.length > 4 ? ` and ${users.length - 4} more` : ''} ${users.length > 1 ? 'are' : 'is'} made of "${old.name}"; make ${users.length > 1 ? 'them' : 'it'} of something else first`); delete doc.materials[mid];
          } else {
            if (typeof value !== 'object' || Array.isArray(value)) throw new Error('a material is a document: { name, from, color, tile, rough, metal, coat, sheen, wear, ... }'); if (value.picture === true) value.picture = old?.picture || null;      // (true: the pictures it has are kept)
            if (value.from && L && !owns(L, value.from)) throw new Error(`the library has no surface called "${String(value.from).slice(0, 40)}"; it has ${Object.keys(L).join(', ')}`);
            const r = repairMaterial(value, L); if (value.picture && !r.doc.picture) throw new Error(r.problems.find((q) => q.path === 'picture')?.message || 'its pictures could not be read'); full(r.doc); if (!has && Object.keys(doc.materials).length >= MATERIAL_LIMITS.materials) throw new Error(`a world can hold ${MATERIAL_LIMITS.materials} materials`); doc.materials[mid] = r.doc;
          }
          knowMaterials(cat, doc); return { op: 'set', id: 'world', path: op.path, value: old };
        }
        if (parts[0] === 'models') {
          // a model of this world, whole: set it to a document to add or change it, to null to take it away
          const mid = parts[1]; if (parts.length !== 2 || !MODEL_ID.test(mid || '')) throw new Error('a model is set whole, at "models.<id>", and its id is lower-case letters, digits, - and _');
          const old = doc.models[mid] ? clone(doc.models[mid]) : null;
          if (value === undefined) {
            if (!old) throw new Error(`there is no model "${mid}"`);
            const users = doc.order.filter((id) => doc.entities[id].kind === MODEL + mid); if (users.length) throw new Error(`${users.length} thing${users.length > 1 ? 's are' : ' is'} made from "${old.name}"; remove ${users.length > 1 ? 'them' : 'it'} first`);
            delete doc.models[mid];
          } else { const r = repairModel(value); if (!r.doc.shapes.length) throw new Error('a model needs at least one shape'); mendFinishes(r.doc, cat, doc); doc.models[mid] = r.doc; }
          knowModels(cat, doc); return { op: 'set', id: 'world', path: op.path, value: old };
        }
        if (parts[0] === 'characters') {
          // a character of this world, whole: set it to a document to add or change it, to null to take it away
          const cid = parts[1]; if (parts.length !== 2 || !CHARACTER_ID(cid)) throw new Error('a character is set whole, at "characters.<id>"; its id is lower-case letters, digits, - and _, and not wayfarer, villager or still');
          const old = doc.characters[cid] ? clone(doc.characters[cid]) : null;
          if (value === undefined) {
            if (!old) throw new Error(`there is no character "${cid}"`);
            const users = doc.order.filter((id) => doc.entities[id].kind === FIGURE + cid); if (users.length) throw new Error(`${users.length} ${users.length > 1 ? 'figures are' : 'figure is'} "${old.name}"; remove ${users.length > 1 ? 'them' : 'it'} first`);
            delete doc.characters[cid];
          } else { if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('a character is a document: { name, build, face, hair, outfit, colors, extras, abilities }'); doc.characters[cid] = repairCharacter(value).doc; }
          knowCharacters(cat, doc); return { op: 'set', id: 'world', path: op.path, value: old };
        }
        if (parts[0] === 'rules') {
          // a rule set for buildings, whole, or null to take it away: its houses are of the kind "house:<id>"
          const rid = parts[1]; if (parts.length !== 2 || !RULE_ID(rid || '')) throw new Error('a rule set is set whole, at "rules.<id>"; its id is lower-case letters, digits, - and _, and not the name of one of our houses');
          const old = doc.rules?.[rid] ? clone(doc.rules[rid]) : null;
          if (value === undefined) { if (!old) throw new Error(`there is no rule set "${rid}"`); const users = doc.order.filter((id) => doc.entities[id].kind === HOUSE + rid); if (users.length) throw new Error(`${users.length} thing${users.length > 1 ? 's are' : ' is'} built by "${old.name}"; remove ${users.length > 1 ? 'them' : 'it'} first`); delete doc.rules[rid]; if (!Object.keys(doc.rules).length) delete doc.rules; }
          else { const c = okRules(value); if (!c.ok) throw new Error('these rules do not hold: ' + c.problems.slice(0, 4).join('; ')); if (!old && Object.keys(doc.rules || {}).length >= RULESETS) throw new Error(`a world holds at most ${RULESETS} rule sets`); (doc.rules ||= {})[rid] = value; }
          knowRules(cat, doc); return { op: 'set', id: 'world', path: op.path, value: old };
        }
        if (parts[0] === 'score') {
          // the world's score: whole, at "score" (null takes it away); its tempo or its name, at "score.bpm" and "score.name"; and of one part its voice, how loud it is, its name or when it plays, at "score.parts.<n>.voice" (n from 0), or the part itself taken away with null
          const old = doc.score ? clone(doc.score) : null, back = { op: 'set', id: 'world', path: 'score', value: old };
          if (parts.length === 1) { if (value === undefined) { if (!old) throw new Error('this world has no score'); delete doc.score; } else { const r = checkScore(value); if (!r.score) throw new Error(r.problems[0] || 'that is not a score'); doc.score = r.score; } return back; }
          if (!old) throw new Error('this world has no score: set one whole, at "score"'); const next = clone(old);
          if (parts.length === 2 && parts[1] === 'bpm') next.bpm = Number(value); else if (parts.length === 2 && parts[1] === 'name') next.name = String(value ?? '');
          else if (parts[1] === 'parts' && /^\d+$/.test(parts[2] || '') && next.parts[+parts[2]]) { const p = next.parts[+parts[2]]; if (parts.length === 3 && value === undefined) { if (next.parts.length < 2) throw new Error('the last part of a score cannot be taken away: take the score away, at "score"'); next.parts.splice(+parts[2], 1); }
            else if (parts.length === 4 && parts[3] === 'voice') { if (!SCORE_VOICES.includes(value)) throw new Error(`a part is played by one of: ${SCORE_VOICES.join(', ')}`); p.voice = value; p.drums = value === 'drums'; } else if (parts.length === 4 && parts[3] === 'gain') p.gain = Number(value); else if (parts.length === 4 && parts[3] === 'name') p.name = String(value ?? ''); else if (parts.length === 4 && parts[3] === 'when') { const w = value ?? 'always'; if (!WHEN.includes(w)) throw new Error(`a part plays: ${WHEN.join(', ')}`); if (w === 'always') delete p.when; else p.when = w; } else throw new Error('of a part its voice, its gain, its name or when it plays can be set, or the part taken away with null'); }
          else throw new Error(`"${String(op.path).slice(0, 60)}" is not something of a score that can be set: score, score.bpm, score.name, score.parts.<n>.voice, .gain, .name or .when`);
          const r = checkScore(next); if (!r.score) throw new Error(r.problems[0] || 'that would not be a score any more'); doc.score = r.score; return back;
        }
        if (parts[0] === 'pictures') {
          // a picture for the game's screen, whole ({ name, src }), or null to take it away
          const pid = parts[1]; if (parts.length !== 2 || !MODEL_ID.test(pid || '')) throw new Error('a picture is set whole, at "pictures.<id>", and its id is lower-case letters, digits, - and _');
          const old = doc.pictures?.[pid] ? clone(doc.pictures[pid]) : null;
          if (value === undefined) { if (!old) throw new Error(`there is no picture "${pid}"`); delete doc.pictures[pid]; if (!Object.keys(doc.pictures).length) delete doc.pictures; }
          else { if (!checkPicture(value)) throw new Error('that is not a picture this can keep: { name, src }, a small PNG, WebP or JPEG written as a data address'); if (!old && Object.keys(doc.pictures || {}).length >= PICTURES) throw new Error(`a world holds at most ${PICTURES} pictures`); (doc.pictures ||= {})[pid] = { name: String(value.name || pid).slice(0, 40), src: value.src }; }
          return { op: 'set', id: 'world', path: op.path, value: old };
        }
        if (parts[0] === 'sky') {
          // the world's sky from a photograph, whole ({ name, by, image, sun, fog, night }: haven/hdr.js), or null to take it away: then the hour lights the world again
          if (parts.length !== 1) throw new Error('a sky is set whole, at "sky"; how it is turned is the setting look.skyTurn'); const old = doc.sky ? clone(doc.sky) : null, lit = doc.settings.look.sky;
          if (value === undefined) { if (!old) throw new Error('this world has no sky from a photograph'); delete doc.sky; if (lit === 'photo') doc.settings.look.sky = 'clock'; } else { const r = checkSky(value); if (!r.sky) throw new Error(r.why); doc.sky = r.sky; }
          if (op.lit) doc.settings.look.sky = op.lit; return { op: 'set', id: 'world', path: 'sky', value: old, lit };
        }
        if (parts[0] === 'luts') {
          // a colour table of this world, whole ({ name, size, data }: render/grade.js packLut), or null to take it away
          const lid = parts[1]; if (parts.length !== 2 || !MODEL_ID.test(lid || '')) throw new Error('a colour table is set whole, at "luts.<id>", and its id is lower-case letters, digits, - and _');
          doc.luts ||= {}; const old = doc.luts[lid] ? clone(doc.luts[lid]) : null;
          if (value === undefined) { if (!old) throw new Error(`there is no colour table "${lid}"`); delete doc.luts[lid]; }
          else { if (!checkLut(value)) throw new Error('that is not a colour table: { name, size, data }'); if (!old && Object.keys(doc.luts).length >= LUTS) throw new Error(`a world holds at most ${LUTS} colour tables`); doc.luts[lid] = { name: String(value.name || lid).slice(0, 40), size: value.size, data: value.data }; }
          return { op: 'set', id: 'world', path: op.path, value: old };
        }
        if (parts[0] === 'particles') {
          // a recipe of this world, whole ({ name, layers: [...] }: parts/recipe.js), or null to take it away
          const rid = parts[1]; if (parts.length !== 2 || !MODEL_ID.test(rid || '')) throw new Error('a recipe is set whole, at "particles.<id>", and its id is lower-case letters, digits, - and _');
          const old = doc.particles?.[rid] ? clone(doc.particles[rid]) : null;
          if (value === undefined) { if (!old) throw new Error(`there is no recipe "${rid}"`); delete doc.particles[rid]; if (!Object.keys(doc.particles).length) delete doc.particles; }
          else { if (!value || typeof value !== 'object' || !Array.isArray(value.layers) || !value.layers.length) throw new Error('a recipe is a document: { name, layers: [{ ... }] }, with at least one layer'); if (!old && Object.keys(doc.particles || {}).length >= OWN_RECIPES) throw new Error(`a world holds at most ${OWN_RECIPES} recipes of its own`); (doc.particles ||= {})[rid] = repairRecipe(value, { sparse: true }).doc; }
          return { op: 'set', id: 'world', path: op.path, value: old };
        }
        if (parts[0] === 'things') {
          // a model of this world that came from a file, whole (haven/thing.js), or null to take it away
          const tid = parts[1]; if (parts.length !== 2 || !isThing(tid)) throw new Error('a thing from a file is set whole, at "things.<id>"; its id is lower-case letters, digits, - and _'); const old = doc.things?.[tid] ? clone(doc.things[tid]) : null;
          if (value === undefined) { if (!old) throw new Error(`there is no thing "${tid}"`); const users = doc.order.filter((id) => doc.entities[id].kind === THING + tid); if (users.length) throw new Error(`${users.length} of "${old.name}" still ${users.length > 1 ? 'stand' : 'stands'} in the world; remove ${users.length > 1 ? 'them' : 'it'} first`); delete doc.things[tid]; if (!Object.keys(doc.things).length) delete doc.things; }
          else { const r = checkThing(value); if (!r.thing) throw new Error(r.why); if (!old && Object.keys(doc.things || {}).length >= THINGS) throw new Error(`a world holds at most ${THINGS} things from files`); (doc.things ||= {})[tid] = r.thing; }
          knowTrees(cat, doc); return { op: 'set', id: 'world', path: op.path, value: old };
        }
        if (parts[0] === 'trees') {
          // a tree of this world, whole (arcadia.tree/1: grow/kinds.js): set it to a document to add or change it, to null to take it away
          const tid = parts[1]; if (parts.length !== 2 || !TREE_ID(tid)) throw new Error('a tree is set whole, at "trees.<id>"; its id is lower-case letters, digits, - and _, and not the name of a species');
          doc.trees ||= {}; const old = doc.trees[tid] ? clone(doc.trees[tid]) : null;
          if (value === undefined) {
            if (!old) throw new Error(`there is no tree "${tid}"`);
            const users = doc.order.filter((id) => doc.entities[id].kind === TREE + tid); if (users.length) throw new Error(`${users.length} tree${users.length > 1 ? 's are' : ' is'} grown from "${old.name}"; remove ${users.length > 1 ? 'them' : 'it'} first`);
            delete doc.trees[tid];
          } else { if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('a tree is a document: { species, seed, age, size, season, full, ... }'); if (!old && Object.keys(doc.trees).length >= TREES) throw new Error(`a world holds at most ${TREES} trees of its own`); doc.trees[tid] = repairTree(value).doc; }
          knowTrees(cat, doc); return { op: 'set', id: 'world', path: op.path, value: old };
        }
        if (parts[0] === 'learned') {      // the light this world has learnt (light/learn.js pack), or null
          if (parts.length !== 1 || (value != null && !lightOnFile(value) && !readLight(value))) throw new Error('the learned light is set whole, as the studio packs it, or to null'); const old = doc.learned ? clone(doc.learned) : null; if (value == null) delete doc.learned; else doc.learned = clone(value); return { op: 'set', id: 'world', path: op.path, value: old };
        }
        if (parts[0] === 'groom') {
          // how the grass was mown, combed, trodden and sown (grass/groom.js): one stroke ({ do, along | at, wide, ... }) or a list of them laid on the map there is, or a whole map, or null to let everything grow back
          if (parts.length !== 1) throw new Error('the grass is groomed by setting "groom" to one stroke, for example { "do": "mow", "along": [[x, z], [x, z]], "wide": 2 }');
          const old = doc.groom ? clone(doc.groom) : null, g = doc.settings.ground, next = value === undefined ? null : value?.do || (Array.isArray(value) && value.length && value.length <= 200) ? strokeGroom(doc.groom, value, { half: g.size / 2, natural: naturalOf(g) }) : checkGroom(value) ? { schema: value.schema, plots: value.plots, data: value.data } : false;
          if (next === false) throw new Error('that is neither a stroke nor a map of the grass'); if (value?.do || Array.isArray(value)) op.said = strokeName(value); op.value = next; if (next) doc.groom = next; else delete doc.groom; return { op: 'set', id: 'world', path: op.path, value: old };
        }
        const key = parts.slice(1).join('.'), fld = owns(SETTINGS, key) ? SETTINGS[key] : null; if (parts[0] !== 'settings' || !fld) throw new Error(`the world has no setting "${op.path}"`);
        const old = clone(getPath(doc.settings, parts.slice(1))), tide = key === 'water.level', lie = LAND.has(key) || tide, before = lie && !op.restore ? createTerrain(doc.settings.ground, doc.settings.water) : null, was = {}, sea = floats(doc);
        if (fld.surface && value && !surfaceOf(value, cat.materials, doc.materials)) throw new Error(`there is no material called "${String(value).slice(0, 40)}"; a surface of the library goes by its id, and a material of this world as "${MAT}<id>"`);
        setPath(doc.settings, parts.slice(1), fit(fld, value)[0]);
        if (lie) {
          // The land changed shape under everything standing on it. Each thing keeps its height above the ground: it rises or sinks by
          // as much as the ground beneath it did. Undo puts back the very heights there were (they ride on the undoing command).
          if (op.restore) { for (const [id, y] of Object.entries(op.restore)) if (doc.entities[id]) { was[id] = doc.entities[id].pos[1]; doc.entities[id].pos[1] = y; } }
          // (In a world where things float, what is over water and clear of the bed keeps its height; and what the water carries goes up and down with it.)
          else if (tide) { const d = createTerrain(doc.settings.ground, doc.settings.water).water - before.water; if (before.water != null && Math.abs(d) > 1e-6) for (const id of doc.order) { const e = doc.entities[id]; if (carried(e, before)) { was[id] = e.pos[1]; e.pos[1] = +(e.pos[1] + d).toFixed(4); } } }
          else { const after = createTerrain(doc.settings.ground); for (const id of doc.order) { const e = doc.entities[id], g = after.heightAt(e.pos[0], e.pos[2]), d = sea && clear(e, before) ? Math.max(0, g - e.pos[1]) : g - before.heightAt(e.pos[0], e.pos[2]); if (Math.abs(d) > 1e-4) { was[id] = e.pos[1]; e.pos[1] = +(e.pos[1] + d).toFixed(4); } } }
          op.moved = Object.keys(was); return { op: 'set', id: 'world', path: op.path, value: old, restore: was };
        }
        return { op: 'set', id: 'world', path: op.path, value: old };
      }
      const e = S.get(op.id); if (!e) throw new Error(`nothing has the id "${String(op.id).slice(0, 60)}"`);
      if (!ENTITY_ROOTS.has(parts[0])) throw new Error(`"${parts[0]}" cannot be set on an entity`);
      const k = cat.kinds[e.kind], old = clone(getPath(e, parts));
      if (parts[0] === 'p') {
        const fld = owns(k.params, parts[1]) ? k.params[parts[1]] : null; if (!fld) throw new Error(`"${e.kind}" has no setting called "${parts[1]}"`);
        if (parts.length === 2) value = fit(fld, value)[0]; else { const whole = clone(e.p[parts[1]]); setPath(whole, parts.slice(2), value); e.p[parts[1]] = fit(fld, whole)[0]; return { op: 'set', id: op.id, path: op.path, value: old }; }
      } else if (parts[0] === 'c') {
        // c.<name>: add, replace or (with null) remove a behaviour;  c.<name>.<setting>: change one setting, adding the behaviour if it is not there
        if (parts.length < 2 || parts.length > 4) throw new Error('set a behaviour as "c.<name>" or one of its settings as "c.<name>.<setting>"');
        const name = parts[1], def = owns(COMPONENTS, name) ? COMPONENTS[name] : null; if (!def) throw new Error(`there is no behaviour called "${name}"; the behaviours are ${Object.keys(COMPONENTS).join(', ')}`);
        if (parts.length === 2) { if (value === undefined) delete e.c[name]; else e.c[name] = component(name, value); return { op: 'set', id: op.id, path: op.path, value: old === undefined ? null : old }; }
        const fld = owns(def.params, parts[2]) ? def.params[parts[2]] : null; if (!fld) throw new Error(`"${name}" has no setting called "${parts[2]}"; it has ${Object.keys(def.params).join(', ') || 'none'}`);
        const had = e.c[name] !== undefined, whole = had ? clone(e.c[name]) : component(name, {});
        if (parts.length === 3) whole[parts[2]] = fit(fld, value)[0]; else { const v = clone(whole[parts[2]]); setPath(v, parts.slice(3), value); whole[parts[2]] = fit(fld, v)[0]; }
        e.c[name] = whole; return had ? { op: 'set', id: op.id, path: op.path, value: old === undefined ? null : old } : { op: 'set', id: op.id, path: 'c.' + name, value: null };
      } else {
        const fld = parts[0] === 'scale' && !k.scalable ? { ...F.scale, min: 1, max: 1 } : F[parts[0]];
        if (parts.length === 1) value = fit(fld, value)[0]; else { const whole = clone(e[parts[0]]); setPath(whole, parts.slice(1), value); e[parts[0]] = fit(fld, whole)[0]; return { op: 'set', id: op.id, path: op.path, value: old }; }
      }
      setPath(e, parts, value); return { op: 'set', id: op.id, path: op.path, value: old === undefined ? null : old };
    }
    throw new Error(`unknown command "${op.op}"`);
  }
  function run(ops) {
    const inverse = [];
    try { for (const op of ops) inverse.unshift(one(op)); }
    catch (err) { for (const inv of inverse) { try { one(inv); } catch { /* the document was valid before; undoing cannot fail */ } } throw err; }      // all or nothing
    return inverse;
  }
  const tell = (ops, info) => { S.rev++; const ids = new Set(ops.map((o) => o.id).filter(Boolean)); for (const fn of listeners.slice()) fn({ ops, ids, ...info }); };

  // Apply commands as one step. info: { label, source: 'hand' | 'claude' | ..., merge: key }. Steps with the same merge key in a row
  // fold into one undo step (a drag is many small moves; undo should take the whole drag back).
  S.apply = (ops, info = {}) => {
    ops = spell(ops); const inverse = run(ops), top = S.undoStack[S.undoStack.length - 1];
    if (info.merge && top && top.merge === info.merge) {
      // the oldest value of each path is the one undo must restore, and the newest the one redo must set
      for (const inv of inverse.slice().reverse()) {
        const kept = inv.op === 'set' ? top.inverse.find((t) => t.op === 'set' && t.id === inv.id && t.path === inv.path) : null;
        if (!kept) top.inverse.unshift(inv); else if (inv.restore) kept.restore = { ...inv.restore, ...(kept.restore || {}) };      // heights the land carried: the oldest of each is what undo puts back
      }
      for (const o of ops) { const i = o.op === 'set' ? top.ops.findIndex((t) => t.op === 'set' && t.id === o.id && t.path === o.path) : -1; if (i >= 0) top.ops[i] = o; else top.ops.push(o); }
    }
    else S.undoStack.push({ ops, inverse, label: info.label || describe(ops, doc, cat), source: info.source || 'hand', merge: info.merge || null });
    if (S.undoStack.length > 200) S.undoStack.shift();
    S.redoStack.length = 0; tell(ops, info); return ops;
  };
  S.undo = () => { const step = S.undoStack.pop(); if (!step) return null; const ops = step.inverse.map((o) => ({ ...o })); run(ops); S.redoStack.push(step); tell(ops, { label: 'Undo: ' + step.label, source: 'undo' }); return step; };
  S.redo = () => { const step = S.redoStack.pop(); if (!step) return null; const ops = step.ops.map((o) => ({ ...o })); step.inverse = run(ops); S.undoStack.push(step); tell(ops, { label: 'Redo: ' + step.label, source: 'redo' }); return step; };
  S.mark = () => { const top = S.undoStack[S.undoStack.length - 1]; if (top) top.merge = null; };       // end a run of merged steps (the drag is over)
  // swap in another document (open a project, stop playing): history starts again
  S.replace = (next) => { S.doc = doc = next; if (!doc.materials) doc.materials = {}; knowMaterials(cat, doc); if (!doc.models) doc.models = {}; knowModels(cat, doc); if (!doc.luts) doc.luts = {}; if (!doc.characters) doc.characters = {}; knowCharacters(cat, doc); knowTrees(cat, doc); knowRules(cat, doc); S.undoStack.length = 0; S.redoStack.length = 0; seq = 0; for (const id of Object.keys(doc.entities)) { const m = /^e(\d+)$/.exec(id); if (m) seq = Math.max(seq, +m[1]); } tell([], { label: 'Open', source: 'open', all: true }); };
  return S;
}

// "settings.look.grade" is not a setting but a name for ten of them: a finished grade (render/grade.js) is spelt out here, once, for
// whoever asks for one by name (the studio, the chat, an agent). "none" is the clean one.
function spell(ops) {
  return ops.flatMap((o) => {
    if (o.op !== 'set' || o.id !== 'world' || o.path !== 'settings.look.grade') return [{ ...o }];
    const id = o.value === 'none' || o.value == null || o.value === '' ? 'clean' : String(o.value), g = Object.prototype.hasOwnProperty.call(GRADES, id) ? GRADES[id] : null; if (!g) throw new Error(`there is no finished grade "${id.slice(0, 40)}"; there are ${Object.keys(GRADES).join(', ')}`);
    return GRADE_KEYS.map((k) => ({ op: 'set', id: 'world', path: 'settings.look.' + k, value: clone(g.look[k]) }));
  });
}

// a few words for the history list
function describe(ops, doc, cat) {
  if (ops.length !== 1) { const adds = ops.filter((o) => o.op === 'add').length, rem = ops.filter((o) => o.op === 'remove').length; return adds && !rem ? `Add ${adds} things` : rem && !adds ? `Remove ${rem} things` : `${ops.length} changes`; }
  if (ops[0].path === 'learned') return 'Learn the light'; if (ops[0].path === 'groom') return ops[0].said || 'Groom the grass'; const o = ops[0], name = (id) => id === 'world' ? 'the world' : doc.entities[id]?.name || id;
  return o.op === 'add' ? `Add ${cat.kinds[o.entity.kind]?.label || o.entity.kind}` : o.op === 'remove' ? `Remove ${o.id}` : o.op === 'set' ? `Change ${String(o.path).split('.').pop()} of ${name(o.id)}` : 'Reorder';
}

// The world in a few lines, for a model to read: one line a thing, numbers short.
export function summarize(doc, cat, max = 400) {
  const n = (v) => +(+v).toFixed(2), lines = [];
  for (const id of doc.order.slice(0, max)) {
    const e = doc.entities[id], extra = Object.keys(e.p).length ? ' ' + JSON.stringify(e.p, (k, v) => typeof v === 'number' ? n(v) : v) : '';
    lines.push(`${id} ${e.kind} "${e.name}" pos ${e.pos.map(n).join(',')}${e.rot.some(Boolean) ? ' rot ' + e.rot.map(n).join(',') : ''}${e.scale !== 1 ? ' scale ' + n(e.scale) : ''}${e.body !== cat.kinds[e.kind]?.body ? ' body ' + e.body : ''}${e.hidden ? ' hidden' : ''}${extra}${Object.keys(e.c).length ? ' c ' + JSON.stringify(e.c, (k, v) => typeof v === 'number' ? n(v) : v) : ''}`);
  }
  if (doc.order.length > max) lines.push(`... and ${doc.order.length - max} more`);
  return lines.join('\n');
}
export { clone, getPath };

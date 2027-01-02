// Groups of world settings that stand in the inspector when nothing is selected, after "Look". One entry is one group: what it is
// called, a word about it, and which settings of engine/world.js it holds, in order. Anything more than plain fields (a button that
// brings in a file, a row of samples) is made by `extra`.
//
//   { id, legend, hint, keys: ['look.x', ...] | (settings) => [...], when?: (settings) => bool, extra?: (ctx) => node | null,
//     tab?: 'place' | 'look' | 'game' | 'sound' | 'device' (studio/worldtabs.js; the look if it does not say), first?: the extra stands before the fields, tail?: fields after those }
//   ctx: { el, store, set(key) -> (value, done), settings, toast, refresh(), E, materials }
import { gradeSection, lensSection } from './grade.js';
import { GRASS_SECTIONS } from './groom.js';
import { save } from './files.js';
import { parseEvents } from '../engine/race/events.js';
import { seenPanel } from './seen.js';

import { SEAS, SEA_KEYS, OPEN, OPEN_KEYS, openOf, isOpen, seaOf, hasWaves } from '../engine/land/waves.js';

const hilly = (s) => s.ground.land !== 'flat', circuits = () => !!globalThis.__studio?.store?.list().some((e) => e.kind === 'race:course');

export const SECTIONS = [
  lensSection,
  gradeSection({ save }),
  ...GRASS_SECTIONS,
  // what there is to drive for on a circuit, one event a line (engine/race/events.js)
  { id: 'events', tab: 'game', legend: 'Events on the circuit', when: (s) => s.game.goal === 'race' && (!!s.race?.events || circuits()), keys: ['race.events'], hint: (s) => { const { events, problems } = parseEvents(s.race?.events), wrong = problems.slice(0, 3).join('. '); return wrong ? `${events.length} understood. ${wrong}.` : `One a line: race "Name" laps 3 cars 6 level 0.5 in street; trial, test, drift or cup. ${events.length ? `${events.length} here.` : 'None yet: then it is one race for everybody who is there.'}`; } },
  // the land worked by hand, one feature a line (engine/land/shape.js)
  { id: 'shape', tab: 'place', legend: 'Shaped by hand', when: (s) => s.ground.type !== 'none', hint: 'One feature a line, in metres: hill x z radius height; level x z radius y; steps x z radius rise, for terraces; way wide bank y0 y1 : x z, x z, for a road, a gorge or a causeway. Later lines are laid over earlier ones.',
    keys: (s) => ['ground.shape', ...(s.ground.land === 'valley' ? ['ground.river'] : []), 'ground.snowLine'] },
  // the land, worn by running water (engine/land/erosion.js)
  { id: 'erosion', tab: 'place', legend: 'Erosion', when: hilly, hint: 'Cuts gullies into the slopes and leaves ridges between them, as if rain had run off this land for a very long time. At 0 the land is as it was. The level middle and the bed under water keep their shape.',
    keys: ['ground.erosion', 'ground.gullies', 'ground.ridges', 'ground.detail'] },
  // the water: a row of seas to start from, each one step of Undo; then what a sea is made of (engine/land/waves.js)
  { id: 'sea', tab: 'place', legend: 'Water', keys: [], hint: (s) => (hilly(s) ? 'Real waves, which loose things float on and boats sail on. Start from one of these, then change what you like. For waves that curl over and can be surfed, put Waves that break (Effects) into the sea.' : 'Flat ground holds no water. Choose another land above, such as an island or a strait, and there is water to set here.'),
    extra: ({ el, store, settings: s, toast, refresh }) => {
      if (!hilly(s)) return null;
      const now = s.ground.water ? (hasWaves(s.water) ? openOf(s.water) || seaOf(s.water) : 'still') : null, sail = (label, ops) => { try { store.apply(ops.map(([path, value]) => ({ op: 'set', id: 'world', path: 'settings.' + path, value })), { label }); } catch (err) { toast(err.message, 3500); } refresh(); }, wet = s.ground.water ? [] : [['ground.water', true]];
      const one = (id, label, about, to) => el('button', { class: 'tb', type: 'button', data: { sea: id }, 'aria-pressed': String(now === id), title: about, text: label, onclick: () => { if (now !== id) sail('Water: ' + label.toLowerCase(), [...wet, ...to]); } });
      return el('div', { class: 'cluster', id: 'seas', role: 'group', 'aria-label': 'Water' }, one('still', 'Still', 'A flat sheet, as worlds had before there were waves.', [['water.height', 0], ...(isOpen(s.water) ? [['water.sea', 'plain']] : [])]), ...Object.entries(SEAS).map(([id, q]) => one(id, q.label, q.about, [...(isOpen(s.water) ? [['water.sea', 'plain']] : []), ...SEA_KEYS.map((k) => ['water.' + k, q[k]])])), ...Object.entries(OPEN).map(([id, q]) => one(id, q.label, q.about, [['water.sea', 'wind'], ...OPEN_KEYS.map((k) => ['water.' + k, q[k]])])));
    } },
  { id: 'waves', tab: 'place', legend: 'Waves', when: (s) => hilly(s) && s.ground.water, hint: 'Wave height is from trough to crest. With waves, loose things float; without, only if Things float is on. A sea of the kind “wind” has all the waves that wind raises over open water, foam that stays behind a crest, and may have a swell from far away running through it.',
    keys: (s) => ['water.sea', ...(isOpen(s.water) ? ['water.spread', 'water.swell', 'water.swellLength', 'water.swellDirection'] : []), 'water.height', 'water.length', 'water.direction', 'water.chop', 'water.foam', 'water.clear', 'water.colour', 'water.level', 'water.float'] },
  // what level ground is made of: a surface of the library or a material of this world (studio/materials.js)
  { id: 'surface', tab: 'place', legend: 'What the ground is made of', hint: 'Boards, cobbles, sand, a floor you photographed. For level ground; grass comes up only through what it can grow in.', keys: [], when: (s) => s.ground.type !== 'none' && s.ground.land === 'flat', extra: ({ materials }) => materials?.ground() },
  { id: 'seen', tab: 'device', legend: 'What is drawn', hint: 'A world holds more than a picture shows. What nobody can see is not drawn, so that a frame costs what is in the picture and not what is in the world.', keys: ['look.reach', 'look.phone'], extra: seenPanel },
  { id: 'weather', tab: 'place', legend: 'Weather', hint: 'Falls round whoever looks, all over the world. Rain draws rings on water and ends at roofs; snow settles, and whitens the ground little by little.', keys: (s) => (s.look.weather === 'clear' ? ['look.weather'] : ['look.weather', 'look.weatherAmount']) },
  { id: 'pieces', legend: 'Big world', hint: 'Only what lies within the reach is there: the rest is put away, square by square, and fetched back in time. 0 keeps everything. A country made by rules goes on without end.', keys: ['world.reach', 'world.source', 'world.seed', 'world.clock'] },
  { id: 'falling', legend: 'Petals and leaves', hint: 'What falls from the grown trees, all of it together: 0 none, 1 as many as each tree says, 3 three times as many.', keys: ['look.petals'] },
  { id: 'physics', legend: 'Physics', keys: ['physics.engine'], hint: (s) => (s.physics?.engine === 'jolt' ? 'Jolt moves this world: people with Goes limp fall as bodies fall, Cloth hangs and blows, soft balls squash. It is fetched when the world is played (0.9 MB).' : 'Rapier moves this world. Jolt adds people who go limp when they are knocked down, and cloth and balls that give way.') },
];
// the air a world is lit through, and its clouds (sky.js)
import { learnedSection, countrySection, airSection, cloudSection, photoSection } from './sky.js'; SECTIONS.unshift(countrySection, learnedSection, photoSection, airSection, cloudSection);

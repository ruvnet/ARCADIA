// The houses, as rules (grammar.js reads them, parts.js cuts what they ask for). Everything here is data: a document could hold any of it, and
// a world may keep rule sets of its own beside these (world.js: doc.rules). The designs are ours: proportions of real buildings, no known one.
//
// Lengths are metres. Timber houses go by the half bay of 0.91 (a mat is 0.91 by 1.82), and a width asked for is brought to a whole number of
// them; brick goes by the brick (0.1125 is half of one and its joint). Every front looks towards +z.
import { SCHEMA } from './grammar.js';

const num = (label, d, min, max, step = 0.1, unit = 'm') => ({ t: 'num', d, min, max, step, unit, label }), int = (label, d, min, max) => ({ t: 'int', d, min, max, label }), pick = (label, d, options) => ({ t: 'pick', d, options, label });
// what every house can be set to; a rule set adds its own size, storeys and manners
const COMMON = { seed: int('Seed', 1, 0, 9999), wear: num('Wear', 0.35, 0, 1, 0.05, ''), lit: num('Lit windows', 0.8, 0, 1, 0.05, '') };
const set = (id, o) => { const { settings, ...rest } = o, m = Object.keys(o.manners); return { schema: SCHEMA, id, group: 'Houses', ...rest, settings: { seed: COMMON.seed, ...settings, ...(m.length > 1 ? { manner: pick('Manner', m[0], m) } : {}), wear: COMMON.wear, lit: COMMON.lit } }; };
const OLD = { post: 'wood #5e4a38', beam: 'wood #554231', rafter: 'wood #5f4b39', screen: 'wood #8a6a48', lattice: 'wood #4e3b2c', floor: 'wood #8b6c4c', boards: 'wood #6a5340', ceiling: 'wood #9a7c58', door: 'wood #6b513b', rail: 'wood #6a533e', wall: 'plaster #bfa984', roof: 'tile #50565f', gablewall: 'plaster #c4b28f', stone: 'stone #8c897f', dark: 'plain #17130f', sign: 'wood #4a3526', deck: 'wood #8a7050', frame: 'wood #5e4a38', brick: 'brick #a4543c' };

export const HOUSES = {};

// ------------------------------------------------------------------------------------------------ the tea house by the water
// One room of mats behind sliding screens, a veranda on two sides that goes out over the water on posts, two roofs one above the other: a low
// deep one over the veranda, and over the room a hipped gable of cedar shingles with a band of lit paper between them. In the end wall a round window.
HOUSES.teahouse = set('teahouse', {
  name: 'Tea house', about: 'A room of mats by the water: a veranda on posts, wide eaves, paper screens lit from inside, a round window.',
  settings: { width: num('Width', 6.825, 5.005, 10.465, 0.91), depth: num('Depth', 5.005, 4.095, 6.825, 0.91) },
  manners: {
    earth: { ...OLD, label: 'Earth walls', wall: 'plaster #ab9672', gablewall: 'plaster #ab9672', roof: 'wood #685d52' },
    white: { ...OLD, label: 'White walls', wall: 'plaster #e6dfcf', post: 'wood #4b392c', beam: 'wood #45342a', roof: 'wood #625950', screen: 'wood #6d5238', gablewall: 'plaster #e6dfcf' },
    dark: { ...OLD, label: 'Smoked timber', wall: 'plaster #8d7450', post: 'wood #35291f', beam: 'wood #30251c', rafter: 'wood #3a2d22', roof: 'wood #564e46', screen: 'wood #4b3828', lattice: 'wood #33271d', rail: 'wood #3a2c21', floor: 'wood #6b523a', gablewall: 'plaster #8d7450' },
  },
  vars: { ken: 0.91, ver: 1.365, rw: 'max(4, round((width - ver) / ken)) * ken', rd: 'max(3, round((depth - ver) / ken)) * ken', p: 0.12, fy: 0.52, ry: 0.58, hb: 2.55, plate: 3.62, w1: 'rw + ver', d1: 'rd + ver' },
  lot: ['w1', 'plate', 'd1'], flip: 'chance(0.5)', start: 'Lot',
  rules: {
    Lot: [
      { put: 'Room', at: ['ver', 0, 0], size: ['rw', 'plate', 'rd'] },
      { put: 'VerandaFront', at: [0, 0, 'rd'], size: ['w', 'hb', 'ver'] }, { put: 'VerandaLeft', at: [0, 0, 0], size: ['ver', 'hb', 'rd'] },
      { group: 'Lower roof' }, { put: [{ part: 'roof', form: 'skirt', sides: 'front left', reach: 'ver', over: 0.78, verge: 0.42, pitch: 15, curve: 0.1, lift: 0.1, cover: 'shingle', crest: 'boards', wood: 'rafter', of: 'roof', barge: 0.13 }], at: ['ver', 'hb', 0], size: ['rw', 1, 'rd'] },
      { group: 'Upper roof' }, { put: [{ part: 'roof', form: 'hipgable', over: 0.86, gi: 0.5, set: 0.3, pitch: 29, curve: 0.27, lift: 0.17, cover: 'shingle', crest: 'boards', gable: 'lattice', of: 'roof', wood: 'rafter', wall: 'wall', pendant: true, barge: 0.17 }], at: ['ver', 'plate', 0], size: ['rw', 1.6, 'rd'] },
      { mark: 'eave', out: 2.1 }, { mark: 'lamp', at: 'ver', strength: 9, range: 9 },
    ],
    // ---- the veranda: posts on stones, an edge beam, boards that run along it
    VerandaFront: [
      { group: 'Veranda' }, { put: [{ part: 'floor', run: 'along', wide: 0.137, of: 'floor' }], at: [0, 'fy - 0.09', '-0.06'], size: ['w + 0.06', 0.09, 'd + 0.1'] }, { put: [{ part: 'beam', of: 'beam', nose: 0.1, pegs: 5 }], at: [0, 'fy - 0.25', 'd - 0.12'], size: ['w', 0.16, 0.12] },
      { put: [{ part: 'joists', of: 'beam', run: 'across' }], at: [0, 'fy - 0.16', 0], size: ['w', 0.07, 'd - 0.12'] }, { put: [{ solid: true }], at: [0, 'fy - 0.25', '-0.06'], size: ['w', 0.25, 'd + 0.1'] },
      { put: [{ split: 'x', into: [['p', 'OuterPost'], ['*', [['~1.7', null], ['p', 'OuterPost']]]] }], at: [0, 0, 'd - 0.12'], size: ['w', 'hb', 'p'] },
      { put: [{ part: 'beam', of: 'beam', nose: 0.16, pegs: 4 }], at: [0, 'hb - 0.15', 'd - 0.125'], size: ['w', 0.15, 0.13] },
      { put: [{ part: 'railing', style: 'veranda', of: 'rail', every: 0.91 }, { solid: true }], at: [0.12, 'fy', 'd - 0.09'], size: ['w - 0.24', 0.62, 0.06] },
      { put: [{ part: 'lantern', style: 'hung', of: 'beam', lit: 'lit', mark: 'none' }], at: ['w - 0.62', 'hb - 0.62', 'd - 0.42'], size: [0.27, 0.46, 0.27] }, { mark: 'shore' },
    ],
    VerandaLeft: [
      { group: 'Veranda' }, { put: [{ part: 'floor', run: 'across', wide: 0.137, of: 'floor' }], at: ['-0.04', 'fy - 0.09', 0], size: ['w - 0.02', 0.09, 'd - 0.06'] }, { put: [{ part: 'beam', of: 'beam', pegs: 4 }], at: [0, 'fy - 0.25', 0], size: [0.12, 0.16, 'd'], turn: 90 },
      { put: [{ solid: true }], at: ['-0.04', 'fy - 0.25', 0], size: ['w - 0.02', 0.25, 'd'] },
      { put: [{ split: 'z', into: [['p', 'OuterPost'], ['*', [['~1.7', null], ['p', 'OuterPost']]], ['~0.001', null]] }], at: [0, 0, 0], size: ['p', 'hb', 'd'] },
      { put: [{ part: 'beam', of: 'beam', nose: 0 }], at: ['-0.005', 'hb - 0.152', '-0.16'], size: [0.13, 0.15, 'd + 0.3'], turn: 90 },
      { put: [{ part: 'railing', style: 'veranda', of: 'rail', every: 0.91 }, { solid: true }], at: [0.03, 'fy', 1.35], size: [0.06, 0.62, 'd + ver - 1.35 - 0.06'], turn: 90 },
      // two stones up from the garden, at the end away from the water
      { put: [{ part: 'flatstone', of: 'stone' }], at: ['-0.62', '-0.06', 0.14], size: [0.58, 0.42, 0.95] }, { put: [{ part: 'flatstone', of: 'stone' }], at: ['-1.2', '-0.06', 0.24], size: [0.62, 0.25, 0.8] },
      { put: [{ mark: 'door', to: 'veranda' }], at: ['-1.3', 0, 0.2], size: [0.02, 2, 0.9], turn: -90 },
    ],
    // (a post goes down to a stone on whatever lies beneath it: the garden, the bank, or the bed of the pond; a long one is tied to its neighbour above the water)
    OuterPost: [{ set: { g: 'min(ground, 0)' } }, { put: 'Stone', at: ['-0.13', 'g - 0.1', '-0.13'], size: ['p + 0.26', 0.18, 'p + 0.26'] }, { put: [{ part: 'post', of: 'post' }], at: [0, 'g + 0.07', 0], size: [null, 'h - 0.22 - g', null] }, { when: 'g < -0.45 && !last && w <= d + 0.01', do: [{ put: [{ part: 'sill', of: 'beam' }], at: ['p - 0.02', 'fy - 0.52', 0.03], size: ['1.7 + 0.04', 0.1, 0.06] }] }],
    Stone: [{ part: 'footing', of: 'stone' }],

    // ---- the room
    Room: [
      { group: 'Floor' }, { put: [{ part: 'sill', of: 'beam' }], at: ['-0.06', 'fy - 0.2', '-0.06'], size: ['w + 0.12', 'ry - fy + 0.2', 0.12] }, { put: [{ part: 'sill', of: 'beam' }], at: ['w - 0.06', 'fy - 0.2', 0.06], size: [0.12, 'ry - fy + 0.2', 'd - 0.12'] }, { put: [{ part: 'sill', of: 'beam' }], at: ['-0.06', 'fy - 0.2', 0.06], size: [0.12, 'ry - fy + 0.2', 'd - 0.12'] }, { put: [{ part: 'sill', of: 'beam' }], at: ['-0.06', 'fy - 0.2', 'd - 0.06'], size: ['w + 0.12', 'ry - fy + 0.2', 0.12] },
      { put: [{ part: 'mats' }], at: [0.06, 'ry - 0.055', 0.06], size: ['w - 0.12', 0.055, 'd - 0.12'] }, { put: [{ part: 'floor', of: 'floor' }], at: [0.02, 'fy - 0.12', 0.02], size: ['w - 0.04', 0.1, 'd - 0.04'] }, { put: [{ solid: true }], at: ['-0.06', 'ry - 0.4', '-0.06'], size: ['w + 0.12', 0.4, 'd + 0.12'] },
      { put: [{ split: 'x', into: [['~1', 'Under'], [0.3, null], ['~1', 'Under'], [0.3, null], ['~1', 'Under']] }], at: [0, 0, 'd / 2 - 0.05'], size: ['w', 'fy - 0.12', 0.1] },
      { group: 'Front screens' }, { put: 'FrontWall', at: ['-0.06', 0, 'd - 0.06'], size: ['w + 0.12', 'plate', 0.12] }, { group: 'Back wall' }, { put: 'BackWall', at: ['-0.06', 0, '-0.06'], size: ['w + 0.12', 'plate', 0.12] },
      { group: 'Side screens' }, { put: 'LeftWall', at: ['-0.06', 0, 0.06], size: [0.12, 'plate', 'd - 0.12'] }, { group: 'Wall with the round window' }, { put: 'RightWall', at: ['w - 0.06', 0, 0.06], size: [0.12, 'plate', 'd - 0.12'] },
      { group: 'Beams' }, { put: 'Plates', at: [0, 'plate - 0.15', 0], size: ['w', 0.15, 'd'] }, { group: 'Ceiling' }, { put: [{ part: 'ceiling', of: 'ceiling' }], at: [0.05, 'plate - 0.23', 0.05], size: ['w - 0.1', 0.05, 'd - 0.1'] }, { group: 'Inside' }, { put: 'Inside', at: [0.06, 'ry', 0.06], size: ['w - 0.12', 'plate - ry - 0.23', 'd - 0.12'] },
    ],
    Under: [{ inset: ['w / 2 - 0.05', 'w / 2 - 0.05', 0, 0, 0, 0] }, { as: 'PlainPost' }],
    Plates: [{ put: [{ part: 'beam', of: 'beam', nose: 0.17 }], at: [0, 0, 'd - 0.065'], size: ['w', 'h', 0.13] }, { put: [{ part: 'beam', of: 'beam', nose: 0.17 }], at: [0, 0, '-0.065'], size: ['w', 'h', 0.13] }, { put: [{ part: 'beam', of: 'beam', nose: 0.15 }], at: ['-0.065', 0.002, 0], size: [0.13, 'h - 0.004', 'd'], turn: 90 }, { put: [{ part: 'beam', of: 'beam', nose: 0.15 }], at: ['w - 0.065', 0.002, 0], size: [0.13, 'h - 0.004', 'd'], turn: 90 }],
    Post: [{ as: 'PlainPost' }, { put: [{ solid: true }], at: [0, 0.4, 0], size: ['w', 'h - 0.6', 'd'] }],
    PlainPost: [{ set: { g: 'min(ground, 0)' } }, { put: 'Stone', at: ['-0.12', 'g - 0.1', '-0.12'], size: ['w + 0.24', 0.18, 'd + 0.24'] }, { put: [{ part: 'post', of: 'post', bevel: 0.01 }], at: [0, 'g + 0.07', 0], size: [null, 'h - 0.2 - g', null] }],
    // the bands of a wall, from the sill up: what is seen through, a lintel, a strip of plaster, the timber the lower roof leans on, lit paper, the plate
    FrontWall: [{ split: 'x', into: [['p', 'Post'], ['4 * ken - p', 'Opening'], ['p', 'Post'], ['*', [['~1.7', 'LowBay'], ['p', 'PlainPost']]]] }],
    Opening: [{ set: { fill: 1 } }, { as: 'Bands' }], LowBay: [{ set: { fill: 2 } }, { as: 'Bands' }], PairBay: [{ set: { fill: 3 } }, { as: 'Bands' }], EarthBay: [{ set: { fill: 4 } }, { as: 'Bands' }], RoundBay: [{ set: { fill: 5 } }, { as: 'Bands' }], EntryBay: [{ set: { fill: 6 } }, { as: 'Bands' }],
    Bands: [{ split: 'y', into: [['ry', null], [1.92, 'Fill'], [0.1, 'Lintel'], ['~1', 'Plaster'], [0.12, 'Lintel'], [0.33, 'Transom'], [0.15, null]] }],
    Lintel: [{ inset: [0, 0, 0, 0, 0.012, 0.012] }, { part: 'sill', of: 'beam', bevel: 0.005 }], Plaster: [{ inset: [0, 0, 0, 0, 0.032, 0.032] }, { part: 'plaster', of: 'wall' }],
    Transom: [{ inset: [0, 0, 0, 0, 0.03, 0.035] }, { part: 'lattice', of: 'screen', behind: 'paper', lit: 'lit', bar: 0.014, gap: 0.075, rails: 1, frame: 0.024 }],
    Fill: [{ when: 'fill == 1', do: 'Screens4' }, { when: 'fill == 2', do: 'LowWindow' }, { when: 'fill == 3', do: 'Screens2' }, { when: 'fill == 4', do: 'EarthWall' }, { when: 'fill == 5', do: 'RoundWindow' }, { when: 'fill == 6', do: 'Entry' }],
    Screens4: [{ set: { gap: 'rand(0.72, 0.98)' } }, { size: [null, 'h - 0.045', null] }, { inset: [0, 0, 0, 0, 0.02, 0.02] }, { part: 'shoji', of: 'screen', panels: 4, open: 'gap', lit: 'lit', cols: 3, kick: 0.3, of2: 'screen' }, { put: [{ solid: true }], size: ['w / 4 + (1 - gap) * w / 4', null, 0.06] }, { put: [{ solid: true }], at: ['w * 0.75 - (1 - gap) * w / 4', 0, 0], size: ['w / 4 + (1 - gap) * w / 4', null, 0.06] }, { put: [{ mark: 'touch' }], at: ['w * 0.27', 0.9, 0.04], size: [0.04, 0.04, 0.04] }, { put: [{ mark: 'touch' }], at: ['w * 0.73', 0.9, 0.04], size: [0.04, 0.04, 0.04] }],
    Screens2: [{ size: [null, 'h - 0.045', null] }, { inset: [0, 0, 0, 0, 0.02, 0.02] }, { solid: true }, { part: 'shoji', of: 'screen', panels: 2, open: 'chance(0.3) * rand(0.1, 0.4)', lit: 'lit', cols: 3, kick: 0.3, of2: 'screen' }],
    LowWindow: [{ solid: true }, { split: 'y', into: [[0.46, 'EarthWall'], [0.07, 'Lintel'], ['~1', 'LowScreen']] }], LowScreen: [{ size: [null, 'h - 0.045', null] }, { inset: [0, 0, 0, 0, 0.02, 0.02] }, { part: 'shoji', of: 'screen', panels: 2, open: 0, lit: 'lit', cols: 4, kick: 0, style: 'wide', of2: 'screen' }],
    EarthWall: [{ solid: true }, { as: 'Plaster' }], RoundWindow: [{ solid: true }, { inset: [0, 0, 0, 0, 0.03, 0.03] }, { part: 'round', of: 'wall', ring: 'beam', radius: 'min(0.78, w * 0.36)', up: 1.0, lit: 'lit' }],
    // (a door that slides runs behind the wall beside it, on the inside of its posts)
    Entry: [{ put: [{ part: 'door', style: 'lattice', leaves: 1, open: 0.96, slide: true, side: 'left', of: 'door', lit: 'lit * 0.6' }], at: [0, 0, '-0.055'], size: ['w', 'h - 0.03', 0.045] }],
    // ---- the other walls. The way in from the land is through the back
    BackWall: [{ turn: 180 }, { split: 'x', into: [['p', 'PlainPost'], ['~1.7', 'EarthBay'], ['p', 'PlainPost'], ['~1.7', 'WindowBay'], ['p', 'Post'], ['ken - p + 0.12', 'EntryBay'], ['p', 'Post']] }, { put: 'EntryStep', at: ['w - ken - 0.2', 0, 'd'], size: ['ken + 0.2', 'ry', 1] }],
    EntryStep: [{ put: [{ part: 'flatstone', of: 'stone' }], at: [0.06, '-0.06', 0.04], size: ['w - 0.12', 0.47, 0.52] }, { put: [{ part: 'flatstone', of: 'stone' }], at: [0.14, '-0.06', 0.6], size: ['w - 0.3', 0.26, 0.5] }, { put: [{ mark: 'door', to: 'back' }], at: [0.1, 0, 1.15], size: ['w - 0.2', 2, 0.02] }],
    WindowBay: [{ set: { fill: 7 } }, { split: 'y', into: [['ry', null], [0.86, 'EarthWall'], [0.09, 'Lintel'], [0.72, 'Slats'], [0.09, 'Lintel'], ['~1', 'EarthWall'], [0.12, 'Lintel'], [0.33, 'Transom'], [0.15, null]] }], Slats: [{ solid: true }, { inset: [0, 0, 0, 0, 0.03, 0.02] }, { part: 'lattice', of: 'lattice', behind: 'paper', lit: 'lit * 0.8', bar: 0.022, gap: 0.06, rails: 1 }],
    LeftWall: [{ turn: -90 }, { split: 'x', into: [['~1.7', 'EarthBay'], ['p', 'PlainPost'], ['~1.7', 'PairBay']] }],
    RightWall: [{ turn: 90 }, { split: 'x', into: [['~2.6', 'RoundBay'], ['p', 'PlainPost'], ['0.91 - p', 'EarthBay']] }],
    // ---- inside: a hearth, an alcove with a picture and a vase, a table with cushions, a lamp on the floor
    Inside: [
      { set: { up: 'h - 0.08' } }, { put: [{ part: 'hearth', of: 'beam', hook: 'up' }], at: ['w * 0.3', 0, 'd * 0.36'], size: [0.72, 0.09, 0.72] }, { put: [{ part: 'lantern', style: 'floor', of: 'beam', lit: 'max(lit, 0.4)' }], at: ['w - 0.5', 0, 'd - 0.62'], size: [0.25, 0.62, 0.25] },
      { put: [{ part: 'table', of: 'beam' }], at: ['w * 0.66', 0, 'd * 0.5'], size: [0.85, 0.32, 0.55] }, { put: [{ part: 'cushion' }], at: ['w * 0.66 + 0.15', 0, 'd * 0.5 - 0.62'], size: [0.52, 0.07, 0.52] }, { put: [{ part: 'cushion' }], at: ['w * 0.66 + 0.15', 0, 'd * 0.5 + 0.64'], size: [0.52, 0.07, 0.52] }, { put: [{ part: 'jar', form: 'pot', of: 'tile #40574d' }], at: ['w * 0.66 + 0.2', 0.32, 'd * 0.5 + 0.14'], size: [0.09, 0.075, 0.09] }, { put: [{ part: 'jar', form: 'pot', of: 'tile #7a5a3e' }], at: ['w * 0.66 + 0.55', 0.32, 'd * 0.5 + 0.32'], size: [0.085, 0.07, 0.085] },
      { put: 'Alcove', at: ['w - 1.76', 0, 0], size: [1.76, 'h', 0.55] },
    ],
    Alcove: [{ put: [{ part: 'sill', of: 'floor' }], size: ['w', 0.1, 'd'] }, { put: [{ part: 'post', round: true, of: 'wood #7d5b3c' }], at: ['-0.11', 0, 'd - 0.12'], size: [0.12, 'h', 0.12] }, { put: [{ part: 'sill', of: 'beam' }], at: [0, 1.95, 'd - 0.09'], size: ['w', 0.08, 0.07] }, { put: [{ part: 'plaster', of: 'wall' }], at: [0, 2.03, 'd - 0.08'], size: ['w', 'h - 2.03', 0.05] }, { put: [{ part: 'plaster', of: 'wall' }], at: ['-0.08', 0, 0], size: [0.05, 'h', 'd - 0.1'] }, { put: [{ part: 'scroll' }], at: ['w * 0.36', 0.5, 0.03], size: [0.42, 1.3, 0.01] }, { put: [{ part: 'jar', form: 'vase', of: 'tile #4b6157' }], at: ['w * 0.76', 0.1, 0.18], size: [0.15, 0.27, 0.15] }],
  },
});

// ------------------------------------------------------------------------------------------------ what timber houses have in common
// Walls are frames of posts at the half bay with bands of timber between them, and between the bands whatever the bay is for.
const TIMBER = {
  Stone: [{ part: 'footing', of: 'stone' }],
  Post: [{ part: 'post', of: 'post', bevel: 0.008 }],
  Lintel: [{ inset: [0, 0, 0, 0, 0.01, 0.01] }, { part: 'sill', of: 'beam', bevel: 0.005 }],
  Plaster: [{ inset: [0, 0, 0, 0, 0.03, 0.03] }, { part: 'plaster', of: 'wall' }],
  Boards: [{ inset: [0, 0, 0, 0, 0.03, 0.012] }, { part: 'boards', of: 'boards', run: 'up', wide: 0.16 }],
  Lapped: [{ inset: [0, 0, 0, 0, 0.03, 0.0] }, { part: 'boards', of: 'boards', run: 'across', lap: true, wide: 0.19, battens: 0.455, of2: 'beam' }],
  Slats: [{ inset: [0, 0, 0, 0, 0.03, 0.015] }, { part: 'lattice', of: 'lattice', behind: 'paper', lit: 'chance(lit) * rand(0.6, 1)', bar: 0.026, gap: 0.036, rails: 2 }],
  DarkSlats: [{ inset: [0, 0, 0, 0, 0.03, 0.015] }, { part: 'lattice', of: 'lattice', behind: 'dark', bar: 0.026, gap: 0.03, rails: 2 }],
  Screens: [{ size: [null, 'h - 0.045', null] }, { inset: [0, 0, 0, 0, 0.015, 0.015] }, { part: 'shoji', of: 'screen', panels: 'max(2, 2 * round(w / 1.82))', open: 'chance(0.35) * rand(0.1, 0.5)', lit: 'chance(lit) * rand(0.7, 1)', cols: 3, kick: 0.32, of2: 'screen' }],
  // a stretch of foundation: dressed stone that follows the ground down
  Plinth: [{ set: { g: 'min(ground, 0)' } }, { move: [0, 'g - 0.12', 0] }, { size: [null, 'h + 0.12 - g', null] }, { part: 'block', of: 'stone', course: 0.24, long: 0.7 }],
};

// ------------------------------------------------------------------------------------------------ the townhouse
// Narrow to the street and deep behind it. Below: a way in at one side, and lattice one sees out of and not into; a tiled eave over both. Above:
// lattice again, or a plastered front with slots. Inside a passage of beaten earth runs through to the back, beside it a raised floor with mats, a
// hearth, and stairs to the room above. What stands close beside it gets a blind wall; a wall with something to see gets a window.
HOUSES.townhouse = set('townhouse', {
  name: 'Townhouse', about: 'A narrow house of lattice and tile, two storeys to the street, with a passage, a raised floor, a hearth and stairs inside.',
  settings: { width: num('Width', 5.46, 4.55, 9.1, 0.91), depth: num('Depth', 7.28, 6.37, 12.74, 0.91), storeys: int('Storeys', 2, 1, 3) },
  manners: {
    old: { ...OLD, label: 'Old timber' }, white: { ...OLD, label: 'White plaster', wall: 'plaster #e4ddcd', gablewall: 'plaster #e4ddcd', post: 'wood #46372b', beam: 'wood #413226', lattice: 'wood #3c2d22', roof: 'tile #4a5058' },
    dark: { ...OLD, label: 'Burnt boards', wall: 'plaster #cfc3a8', gablewall: 'char #2f2b28', boards: 'char #2e2a27', post: 'wood #332820', beam: 'wood #2e241c', lattice: 'wood #2c221b', roof: 'tile #43484f' }, red: { ...OLD, label: 'Red ochre', wall: 'plaster #a5614a', gablewall: 'plaster #a5614a', lattice: 'wood #7a3e2b', post: 'wood #6a3a2a', beam: 'wood #61352a' },
  },
  vars: { ken: 0.91, p: 0.12, W: 'max(5, round(width / ken)) * ken', D: 'max(7, round(depth / ken)) * ken', base: 0.14, fl: 0.48, g1: 2.95, g2: 2.35, S: 'storeys', H: 'g1 + (S - 1) * g2', way: 1.365, slots: 'chance(0.35)', wing: 'S > 1 && chance(0.4)', high: 'chance(0.5)' },
  lot: ['W', 'H', 'D'], flip: 'chance(0.5)', start: 'Lot',
  rules: { ...TIMBER,
    Lot: [
      { group: 'Foundation' }, { put: 'Footings', at: [0, 0, 0], size: ['w', 'base', 'd'] },
      { split: 'y', into: [['g1', 'Ground'], ['*', [['g2', 'Upper']]]] },
      { group: 'Main roof' }, { put: [{ part: 'roof', form: 'gable', cover: 'pan', pitch: 27, over: 0.82, verge: 'wing ? 0.16 : 0.42', curve: 0.06, of: 'roof', wood: 'rafter', wall: 'gablewall', gable: 'timber', layers: 4, pendant: true, gutter: 2 }], at: [0, 'H', 0], size: ['w', 1.6, 'd'] },
      { group: 'Inside' }, { put: 'Inside', at: ['p', 0, 'p'], size: ['w - 2 * p', 'h', 'd - 2 * p'] }, { mark: 'eave', out: 0.9 },
    ],
    Footings: [{ put: 'Plinth', at: ['-0.05', 0, 'd - 0.17'], size: ['w + 0.1', null, 0.22] }, { put: 'Plinth', at: ['-0.05', 0, '-0.05'], size: ['w + 0.1', null, 0.22] }, { put: 'Plinth', at: ['-0.05', 0, 0.17], size: [0.22, null, 'd - 0.34'] }, { put: 'Plinth', at: ['w - 0.17', 0, 0.17], size: [0.22, null, 'd - 0.34'] }, { put: [{ part: 'floor', of: 'earth #6d6353', wide: 0.6 }, { solid: true }], at: [0.1, 'base - 0.14', 0.1], size: ['w - 0.2', 0.14, 'd - 0.2'] }],
    // ---- the ground floor
    Ground: [
      { group: 'Street front' }, { put: 'Front', at: [0, 'base', 'd - p'], size: ['w', 'h - base', 'p'] }, { group: 'Garden front' }, { put: [{ turn: 180 }, { as: 'Rear' }], at: [0, 'base', 0], size: ['w', 'h - base', 'p'] },
      { group: 'Side walls' }, { put: [{ turn: -90 }, { as: 'Side' }], at: [0, 'base', 'p'], size: ['p', 'h - base', 'd - 2 * p'] }, { put: [{ turn: 90 }, { as: 'Side' }], at: ['w - p', 'base', 'p'], size: ['p', 'h - base', 'd - 2 * p'] },
      { group: 'Street eave' }, { when: 'S > 1', do: [{ put: 'Pent', at: [0, 'h - 0.12', 'd'], size: ['w', 0.4, 0.02] }] }, { put: [{ turn: 180 }, { as: 'PentPlain' }], at: [0, 'h - 0.12', '-0.02'], size: ['w', 0.4, 0.02] },
    ],
    Pent: [{ part: 'roof', form: 'shed', cover: 'pan', pitch: 21, over: 1.02, verge: 0.12, of: 'roof', wood: 'rafter', wall: 'wall', gable: 'none', crest: 'cap', gutter: 2, barge: 0.12 }, { put: [{ split: 'x', into: [['p', 'Arm'], ['*', [['~1.7', null], ['p', 'Arm']]]] }], at: [0, '-0.46', 0], size: ['w', 0.42, 0.62] }],
    PentPlain: [{ when: 'S > 1', do: [{ part: 'roof', form: 'shed', cover: 'pan', pitch: 21, over: 0.86, verge: 0.12, of: 'roof', wood: 'rafter', wall: 'wall', gable: 'none', crest: 'cap', barge: 0.12 }] }],
    Arm: [{ put: [{ turn: 90 }, { part: 'brace', of: 'beam', thick: 0.08, down: true }], at: [0.02, 0.05, 0], size: [0.08, 0.3, 'd'] }],
    Front: [{ split: 'x', into: [['p', 'Post'], ['way - p', 'Entry'], ['p', 'Post'], ['*', [['~1.7', 'ShopBay'], ['p', 'Post']]]] }],
    Entry: [{ split: 'y', into: [[1.95, 'EntryDoor'], [0.12, 'Lintel'], ['~1', 'Slats'], [0.16, 'Lintel']] }, { put: [{ mark: 'door', to: 'street' }], at: [0, 0, 'd + 0.35'], size: [null, 2, 0.02] }, { put: [{ mark: 'touch' }], at: ['w * 0.8', 0.95, 'd'], size: [0.04, 0.04, 0.04] }, { put: [{ part: 'flatstone', of: 'stone' }], at: [0.08, '-0.2', 'd + 0.06'], size: ['w - 0.16', 0.17, 0.42] }],
    EntryDoor: [{ put: [{ part: 'door', style: 'lattice', of: 'door', leaves: 1, open: 0.93, slide: true, side: 'right', lit: 'lit * 0.6' }], at: [0, 0, '-0.058'], size: [null, null, 0.05] }, { put: [{ part: 'curtain', of: '=pick(\'cloth #2f3e5c\', \'cloth #6d3328\', \'cloth #3c4a38\', \'cloth #d8ccb2\')', strips: 3, mark: '=pick(\'ring\', \'leaf\', \'wave\', \'gourd\')' }], at: [0.03, 'h - 0.62', 'd + 0.02'], size: ['w - 0.06', 0.6, 0.05] }],
    ShopBay: [{ solid: true }, { choose: [[3, 'BayOut'], [2, 'BayFlat'], [1, 'BayBoards', 'n > 2 || w > 1.5']] }],
    BayOut: [{ split: 'y', into: [[0.34, 'Boards'], [1.72, null], [0.12, 'Lintel'], ['~1', 'Plaster'], [0.16, 'Lintel']] }, { put: 'OutLattice', at: ['-0.03', 0.3, 'd - 0.02'], size: ['w + 0.06', 1.8, 0.27] }],
    OutLattice: [{ put: [{ part: 'lattice', of: 'lattice', behind: 'paper', lit: 'chance(lit) * rand(0.6, 1)', bar: 0.028, gap: 0.034, rails: 3, frame: 0.05 }], at: [0, 0, 'd - 0.06'], size: [null, null, 0.06] }, { put: [{ part: 'sill', of: 'beam' }], at: ['-0.03', '-0.05', 0], size: ['w + 0.06', 0.055, 'd + 0.03'] }, { put: [{ part: 'sill', of: 'beam' }], at: ['-0.04', 'h', 0], size: ['w + 0.08', 0.05, 'd + 0.06'] }, { put: [{ turn: -90 }, { part: 'lattice', of: 'lattice', behind: 'none', bar: 0.028, gap: 0.034, rails: 3, frame: 0.03 }], at: [0, 0, 0], size: [0.03, null, 'd - 0.05'] }, { put: [{ turn: 90 }, { part: 'lattice', of: 'lattice', behind: 'none', bar: 0.028, gap: 0.034, rails: 3, frame: 0.03 }], at: ['w - 0.03', 0, 0], size: [0.03, null, 'd - 0.05'] }, { when: 'chance(0.4)', do: [{ put: [{ part: 'sill', of: 'floor' }], at: [0.05, '-0.02', 'd + 0.02'], size: ['w - 0.1', 0.05, 0.38] }] }],
    BayFlat: [{ split: 'y', into: [[0.5, 'Boards'], [0.08, 'Lintel'], [1.42, 'Slats'], [0.12, 'Lintel'], ['~1', 'Plaster'], [0.16, 'Lintel']] }], BayBoards: [{ split: 'y', into: [[2.0, 'Boards'], [0.12, 'Lintel'], ['~1', 'DarkSlats'], [0.16, 'Lintel']] }],
    // a side is blind where the neighbour stands against it, boarded below and plastered above where the rain reaches it, and has a window where there is something to see
    Side: [{ solid: true }, { split: 'x', into: [['~1.7', 'SideBay'], ['*', [['p', 'Post'], ['~1.7', 'SideBay']]]] }], SideBay: [{ when: 'near < 1.6', do: [{ split: 'y', into: [['~1', 'Plaster'], [0.16, 'Lintel']] }], else: [{ choose: [[2, 'SideBlind'], [1, 'SideWindow']] }] }],
    SideBlind: [{ split: 'y', into: [[1.15, 'Lapped'], [0.1, 'Lintel'], ['~1', 'Plaster'], [0.16, 'Lintel']] }], SideWindow: [{ split: 'y', into: [[1.15, 'Lapped'], [0.1, 'Lintel'], [0.7, 'SmallSlats'], [0.1, 'Lintel'], ['~1', 'Plaster'], [0.16, 'Lintel']] }], SmallSlats: [{ split: 'x', into: [['~1', 'Plaster'], ['~1.4', 'Slats'], ['~1', 'Plaster']] }],
    Rear: [{ split: 'x', into: [['p', 'Post'], ['*', [['~1.7', 'RearBay'], ['p', 'Post']]], ['way - p', 'RearDoor'], ['p', 'Post']] }, { put: [{ part: 'floor', of: 'floor', run: 'along' }, { solid: true }], at: ['p', 'fl - base - 0.1', 'd'], size: ['w - way - p', 0.08, 0.86] }, { put: [{ split: 'x', into: [['*', [[0.1, 'Stub'], ['~1.7', null]]], [0.1, 'Stub']] }], at: ['p', '-0.2', 'd + 0.7'], size: ['w - way - p', 'fl - base + 0.1', 0.1] }], Stub: [{ part: 'post', of: 'post' }],
    RearBay: [{ solid: true }, { split: 'y', into: [['fl - base', 'Boards'], [1.9, 'Screens'], [0.12, 'Lintel'], ['~1', 'Plaster'], [0.16, 'Lintel']] }], RearDoor: [{ split: 'y', into: [[1.95, 'BoardDoor'], [0.12, 'Lintel'], ['~1', 'Plaster'], [0.16, 'Lintel']] }, { put: [{ mark: 'door', to: 'garden' }], at: [0, 0, 'd + 0.35'], size: [null, 2, 0.02] }], BoardDoor: [{ put: [{ part: 'door', style: 'plank', of: 'door', leaves: 1, open: 0.93, slide: true, side: 'left' }], at: [0, 0, '-0.058'], size: [null, null, 0.05] }],
    // ---- the floors above
    Upper: [
      { group: 'Upper front' }, { put: 'UpFront', at: [0, 0, 'd - p'], size: ['w', null, 'p'] }, { group: 'Upper back' }, { put: [{ turn: 180 }, { as: 'UpRear' }], size: ['w', null, 'p'] },
      { group: 'Upper sides' }, { put: [{ turn: -90 }, { as: 'UpSide' }], at: [0, 0, 'p'], size: ['p', null, 'd - 2 * p'] }, { put: [{ turn: 90 }, { as: 'UpSide' }], at: ['w - p', 0, 'p'], size: ['p', null, 'd - 2 * p'] },
      { when: 'wing && i == 0', do: [{ group: 'Fire walls' }, { put: 'Wing', at: ['-0.1', '-0.24', 'd - 0.04'], size: [0.22, 'h - 0.5', 0.5] }, { put: 'Wing', at: ['w - 0.12', '-0.24', 'd - 0.04'], size: [0.22, 'h - 0.5', 0.5] }] },
    ],
    // (a short wall that stands out at either end of the upper floor, on the lower eave and with a small roof of its own under the upper one: it keeps a fire from walking along the street)
    Wing: [{ part: 'plaster', of: 'wall' }, { put: [{ turn: 90 }, { part: 'roof', form: 'gable', cover: 'flat', pitch: 34, over: 0.1, verge: 0.05, of: 'roof', wood: 'rafter', gable: 'plaster', crest: 'cap', big: 0.5, barge: 0.06, rafters: false }], at: [0, 'h - 0.02', 0], size: ['w', 0.4, 'd + 0.06'] }],
    UpFront: [{ solid: true }, { split: 'x', into: [['p', 'Post'], ['*', [['~1.7', 'UpBay'], ['p', 'Post']]]] }], UpBay: [{ when: 'slots', do: 'SlotBay', else: [{ when: 'high', do: 'RailBay', else: 'LatticeBay' }] }],
    LatticeBay: [{ split: 'y', into: [[0.45, 'Plaster'], [0.09, 'Lintel'], [1.12, 'Slats'], [0.1, 'Lintel'], ['~1', 'Plaster'], [0.14, 'Lintel']] }], RailBay: [{ split: 'y', into: [[0.4, 'Boards'], [0.09, 'Lintel'], [1.3, 'UpScreens'], [0.1, 'Lintel'], ['~1', 'Plaster'], [0.14, 'Lintel']] }, { put: [{ part: 'railing', style: 'plain', of: 'rail', every: 0.5 }], at: ['-0.06', 0.4, 'd + 0.02'], size: ['w + 0.12', 0.62, 0.06] }], UpScreens: [{ size: [null, 'h - 0.045', null] }, { inset: [0, 0, 0, 0, 0.015, 0.015] }, { part: 'shoji', of: 'screen', panels: 'max(2, 2 * round(w / 1.82))', open: 'chance(0.4) * rand(0.2, 0.9)', lit: 'chance(lit) * rand(0.7, 1)', cols: 3, kick: 0, of2: 'screen', style: 'wide' }],
    // a thick plaster front with slots in it
    SlotBay: [{ split: 'y', into: [[0.5, 'Plaster'], [0.86, 'Slots'], ['~1', 'Plaster'], [0.14, 'Lintel']] }], Slots: [{ split: 'x', into: [['~1', 'Plaster'], [1.24, [{ inset: [0, 0, 0, 0, 0.03, 0.02] }, { part: 'lattice', of: 'wall', behind: 'dark', bar: 0.062, gap: 0.05, rails: 0, frame: 0.06 }]], ['~1', 'Plaster']] }],
    UpRear: [{ solid: true }, { split: 'x', into: [['p', 'Post'], ['*', [['~1.7', 'LatticeBay'], ['p', 'Post']]]] }], UpSide: [{ solid: true }, { split: 'x', into: [['~1.7', 'UpSideBay'], ['*', [['p', 'Post'], ['~1.7', 'UpSideBay']]]] }], UpSideBay: [{ split: 'y', into: [['~1', 'Plaster'], [0.14, 'Lintel']] }],
    // ---- inside
    Inside: [
      // the raised floor beside the passage, a step along its edge, mats, a hearth
      { put: [{ put: [{ part: 'floor', of: 'floor' }], size: [null, 'fl - 0.055', null] }, { put: [{ part: 'mats' }], at: [0.92, 'fl - 0.055', 0.02], size: ['0.91 * floor((w - 0.94) / 0.91)', 0.055, '0.91 * floor((d - 0.04) / 0.91)'] }, { put: [{ solid: true }], size: [null, 'fl', null] }], at: ['way - p + 0.06', 0, 0.07], size: ['w - way + p - 0.06', 'fl', 'd - 0.14'] },      // (a hand's breadth is left at either end for the doors to run in)
      { put: [{ part: 'sill', of: 'floor' }, { solid: true }], at: ['way - p - 0.3', 'base', 1.6], size: [0.36, 0.17, 'd - 3.2'] }, { put: [{ part: 'hearth', of: 'beam', hook: 'g1 - fl - 0.35' }], at: ['w - 1.6', 'fl', 1.1], size: [0.72, 0.08, 0.72] }, { put: [{ part: 'lantern', style: 'floor', of: 'beam', lit: 'max(lit, 0.4)' }], at: ['w - 0.5', 'fl', 'd - 0.6'], size: [0.24, 0.6, 0.24] }, { put: [{ mark: 'lamp', strength: 7, range: 7 }], at: ['w - 1', 1.8, 'd - 1.4'], size: [0.1, 0.1, 0.1] },
      { put: [{ part: 'jar', of: 'tile #5d4434' }], at: [0.1, 'base', 0.5], size: [0.42, 0.5, 0.42] }, { put: [{ part: 'jar', of: 'tile #46423a' }], at: [0.12, 'base', 1.0], size: [0.34, 0.4, 0.34] },
      { when: 'S > 1', do: [
        // the floor above, with a hole for the stairs, and a rail round it
        { set: { x0: 'way - p + 0.06', z1: 'd - 1.35', z0: 'd - 1.35 - 2.85', up: 'g1' } },
        { put: 'Deck', at: [0, 'up - 0.14', 0], size: ['w', 0.14, 'z0'] }, { put: 'Deck', at: [0, 'up - 0.14', 'z1'], size: ['w', 0.14, 'd - z1'] }, { put: 'Deck', at: [0, 'up - 0.14', 'z0'], size: ['x0', 0.14, 'z1 - z0'] }, { put: 'Deck', at: ['x0 + 0.92', 'up - 0.14', 'z0'], size: ['w - x0 - 0.92', 0.14, 'z1 - z0'] },
        { put: [{ part: 'stairs', of: 'floor', rail: true }], at: ['x0', 'fl', 'z0'], size: [0.92, 'up - fl', 'z1 - z0'] }, { put: [{ turn: 90 }, { part: 'railing', style: 'plain', of: 'rail' }, { solid: true }], at: ['x0 + 0.92', 'up', 'z0 + 0.9'], size: [0.05, 0.85, 'z1 - z0 - 0.9'] }, { put: [{ turn: 90 }, { part: 'railing', style: 'plain', of: 'rail' }, { solid: true }], at: ['x0 - 0.05', 'up', 'z0 + 0.9'], size: [0.05, 0.85, 'z1 - z0 - 0.9'] }, { put: [{ part: 'railing', style: 'plain', of: 'rail' }, { solid: true }], at: ['x0', 'up', 'z1'], size: [0.92, 0.85, 0.05] },
        { put: [{ part: 'table', of: 'beam' }], at: ['w - 1.3', 'up', 'd - 1.2'], size: [0.8, 0.32, 0.5] }, { put: [{ part: 'cushion' }], at: ['w - 1.2', 'up', 'd - 1.8'], size: [0.5, 0.07, 0.5] },
      ], else: [{ put: [{ part: 'ceiling', of: 'ceiling' }], at: [0, 'h - 0.2', 0], size: ['w', 0.05, 'd'] }] },
      { when: 'S > 1', do: [{ put: [{ part: 'ceiling', of: 'ceiling' }], at: [0, 'H - 0.16', 0], size: ['w', 0.05, 'd'] }] }, { when: 'S > 2', do: [{ put: 'Deck', at: [0, 'g1 + g2 - 0.14', 0], size: ['w', 0.14, 'd'] }] },
    ],
    Deck: [{ part: 'floor', of: 'floor', wide: 0.2 }, { solid: true }],
  },
});

// ------------------------------------------------------------------------------------------------ the shop
// Open to the street under a striped cloth: a counter, shelves behind it, jars and baskets, a board over the eave with a mark and no word.
HOUSES.shop = set('shop', {
  name: 'Shop', about: 'A shop front open to the street under a cloth awning: a counter, shelves of jars, a board with a mark on it.',
  settings: { width: num('Width', 4.55, 3.64, 8.19, 0.91), depth: num('Depth', 5.46, 4.55, 9.1, 0.91), storeys: int('Storeys', 2, 1, 2) },
  manners: { old: { ...OLD, label: 'Old timber', awning: 'cloth #a8523c', awning2: 'cloth #e6dabd' }, white: { ...OLD, label: 'White plaster', wall: 'plaster #e4ddcd', gablewall: 'plaster #e4ddcd', post: 'wood #46372b', beam: 'wood #413226', lattice: 'wood #3c2d22', awning: 'cloth #38506b', awning2: 'cloth #e2ddd0' }, green: { ...OLD, label: 'Green cloth', wall: 'plaster #d6c8a6', awning: 'cloth #4f6b4a', awning2: 'cloth #e6dcc2' } },
  vars: { ken: 0.91, p: 0.12, W: 'max(4, round(width / ken)) * ken', D: 'max(5, round(depth / ken)) * ken', base: 0.14, g1: 2.85, g2: 2.15, S: 'storeys', H: 'g1 + (S - 1) * g2' }, lot: ['W', 'H', 'D'], flip: 'chance(0.5)', start: 'Lot',
  rules: { ...TIMBER,
    Lot: [
      { group: 'Foundation' }, { put: 'Plinth', at: ['-0.05', 0, '-0.05'], size: ['w + 0.1', 'base', 'd + 0.1'] }, { put: [{ solid: true }], at: [0, 0, 0], size: ['w', 'base', 'd'] },
      { group: 'Shop front' }, { put: 'Open', at: [0, 'base', 'd - p'], size: ['w', 'g1 - base', 'p'] }, { group: 'Walls' }, { put: [{ turn: 180 }, { as: 'Rear' }], at: [0, 'base', 0], size: ['w', 'g1 - base', 'p'] }, { put: [{ turn: -90 }, { as: 'Side' }], at: [0, 'base', 'p'], size: ['p', 'g1 - base', 'd - 2 * p'] }, { put: [{ turn: 90 }, { as: 'Side' }], at: ['w - p', 'base', 'p'], size: ['p', 'g1 - base', 'd - 2 * p'] },
      { group: 'In the shop' }, { put: 'Goods', at: ['p', 'base', 'd - 2.4'], size: ['w - 2 * p', 'g1 - base', 2.4] },
      { group: 'Awning' }, { put: [{ part: 'awning', of: 'awning', of2: 'awning2', stripes: '2 * round(w / 0.62) + 1', drop: 0.5, pole: 'beam' }], at: [0.05, 0, 'd + 0.02'], size: ['w - 0.1', 2.52, 1.42] },
      { when: 'S > 1', do: [{ group: 'Street eave' }, { put: [{ part: 'roof', form: 'shed', cover: 'pan', pitch: 21, over: 0.7, verge: 0.12, of: 'roof', wood: 'rafter', wall: 'wall', gable: 'none', crest: 'cap', barge: 0.12 }], at: [0, 'g1 - 0.08', 'd'], size: ['w', 0.4, 0.02] }, { group: 'Upper floor' }, { put: 'Upper', at: [0, 'g1', 0], size: ['w', 'g2', 'd'] }] },
      { group: 'Sign' }, { put: [{ part: 'sign', of: 'sign', mark: '=pick(\'cup\', \'leaf\', \'fish\', \'gourd\')', form: '=pick(\'board\', \'round\', \'board\')', hung: false }], at: ['w / 2 - 0.55', 'S > 1 ? g1 + 0.42 : g1 - 0.2', 'S > 1 ? d + 0.2 : d + 0.03'], size: [1.1, 0.62, 0.05], tip: 'S > 1 ? 8 : 0' }, { when: 'S > 1', do: [{ put: [{ part: 'sill', of: 'beam' }], at: ['w / 2 - 0.4', 'g1 + 0.3', 'd + 0.02'], size: [0.05, 0.5, 0.2] }, { put: [{ part: 'sill', of: 'beam' }], at: ['w / 2 + 0.35', 'g1 + 0.3', 'd + 0.02'], size: [0.05, 0.5, 0.2] }] },
      { group: 'Main roof' }, { put: [{ part: 'roof', form: 'gable', cover: 'pan', pitch: 27, over: 0.8, verge: 0.4, curve: 0.05, of: 'roof', wood: 'rafter', wall: 'gablewall', gable: 'timber', layers: 3, pendant: true }], at: [0, 'H', 0], size: ['w', 1.5, 'd'] }, { put: [{ mark: 'lamp', strength: 8, range: 7 }], at: ['w / 2', 2.1, 'd - 0.9'], size: [0.1, 0.1, 0.1] }, { mark: 'eave', out: 0.8 },
    ],
    // the front is taken out board by board in the morning: a low counter to one side, the way in at the other
    Open: [{ split: 'x', into: [['p', 'FrontPost'], ['~1', 'Counter'], ['p', 'FrontPost'], [1.12, 'WayIn'], ['p', 'FrontPost']] }], FrontPost: [{ part: 'post', of: 'post', pegs: 2.1 }, { solid: true }], Head: [{ split: 'y', into: [[0.16, 'Lintel'], ['~1', 'Slats'], [0.16, 'Lintel']] }],
    Counter: [{ put: 'Head', at: [0, 2.05, 0], size: [null, 'h - 2.05', null] }, { put: [{ part: 'boards', of: 'boards', run: 'up', wide: 0.13 }], at: [0, 0, 0.02], size: ['w', 0.6, 0.05] }, { put: [{ part: 'sill', of: 'floor' }], at: ['-0.04', 0.6, '-0.42'], size: ['w + 0.08', 0.05, 0.78] }, { put: [{ solid: true }], at: [0, 0, '-0.4'], size: ['w', 0.65, 0.74] }, { put: 'OnCounter', at: [0.1, 0.65, '-0.34'], size: ['w - 0.2', 0.4, 0.62] }, { put: [{ mark: 'touch' }], at: ['w * 0.5', 0.65, 0.3], size: [0.04, 0.04, 0.04] }],
    OnCounter: [{ split: 'x', into: [['*', [['~0.42', 'Ware']]]] }], Ware: [{ choose: [[3, [{ part: 'jar', form: '=pick(\'jar\', \'pot\', \'bottle\', \'bowl\')', of: '=pick(\'tile #6b4a37\', \'tile #41574f\', \'tile #8a8371\', \'tile #75543a\')' }]], [2, 'Basket'], [1, null]] }], Basket: [{ size: ['min(w, 0.36)', 0.16, 0.36] }, { part: 'jar', form: 'pot', of: 'straw #a98f58' }, { put: [{ part: 'jar', form: 'pot', of: '=pick(\'leaf #8f3a2a\', \'leaf #c08a35\', \'leaf #5e7a3a\')' }], at: ['w * 0.12', 0.05, 'd * 0.12'], size: ['w * 0.76', 0.15, 'd * 0.76'] }],
    WayIn: [{ put: 'Head', at: [0, 2.05, 0], size: [null, 'h - 2.05', null] }, { put: [{ part: 'curtain', of: 'awning', strips: 3, mark: 'ring' }], at: [0.02, 1.42, 'd'], size: ['w - 0.04', 0.62, 0.04] }, { put: [{ mark: 'door', to: 'street' }], at: [0, 0, 'd + 0.4'], size: [null, 2, 0.02] }],
    Goods: [{ put: [{ split: 'y', into: [[0.5, 'Shelf'], [0.45, 'Shelf'], [0.45, 'Shelf'], ['~0.5', null]] }], at: [0.2, 0.25, 0], size: ['w - 0.4', 1.9, 0.32] }, { put: [{ part: 'boards', of: 'boards', run: 'up' }], at: [0, 0, '-0.04'], size: ['w', 'h - 0.1', 0.04] }, { put: [{ solid: true }], at: [0, 0, '-0.04'], size: ['w', 2, 0.4] }], Shelf: [{ put: [{ part: 'sill', of: 'floor', bevel: 0.004 }], size: ['w', 0.03, 'd'] }, { put: [{ split: 'x', into: [['*', [['~0.34', 'Jar']]]] }], at: [0.05, 0.03, 0.03], size: ['w - 0.1', 0.34, 'd - 0.06'] }], Jar: [{ when: 'chance(0.82)', do: [{ set: { k: 'rand(0.55, 1)' } }, { inset: ['w * 0.08', 'w * 0.08', 0, 'h * (1 - k)', 0, 0] }, { part: 'jar', form: '=pick(\'jar\', \'jar\', \'bottle\', \'vase\', \'pot\')', of: '=pick(\'tile #6b4a37\', \'tile #3f4a46\', \'tile #8a8371\', \'tile #75543a\', \'tile #54606a\')' }] }],
    Side: [{ solid: true }, { split: 'x', into: [['~1.7', 'SideBay'], ['*', [['p', 'Post'], ['~1.7', 'SideBay']]]] }], SideBay: [{ when: 'near < 1.6', do: 'Plaster', else: [{ split: 'y', into: [[1.05, 'Lapped'], [0.1, 'Lintel'], ['~1', 'Plaster'], [0.16, 'Lintel']] }] }], Rear: [{ solid: true }, { split: 'x', into: [['p', 'Post'], ['*', [['~1.7', 'RearBay'], ['p', 'Post']]]] }], RearBay: [{ split: 'y', into: [[0.9, 'Lapped'], [0.1, 'Lintel'], [0.8, 'Slats'], [0.1, 'Lintel'], ['~1', 'Plaster'], [0.16, 'Lintel']] }],
    Upper: [{ put: 'UpFront', at: [0, 0, 'd - p'], size: ['w', null, 'p'] }, { put: [{ turn: 180 }, { as: 'UpFront' }], size: ['w', null, 'p'] }, { put: [{ turn: -90 }, { as: 'UpSide' }], at: [0, 0, 'p'], size: ['p', null, 'd - 2 * p'] }, { put: [{ turn: 90 }, { as: 'UpSide' }], at: ['w - p', 0, 'p'], size: ['p', null, 'd - 2 * p'] }, { put: [{ part: 'floor', of: 'floor' }, { solid: true }], at: ['p', '-0.12', 'p'], size: ['w - 2 * p', 0.12, 'd - 2 * p'] }],
    UpFront: [{ solid: true }, { split: 'x', into: [['p', 'Post'], ['*', [['~1.7', 'UpBay'], ['p', 'Post']]]] }], UpBay: [{ split: 'y', into: [[0.62, 'Plaster'], [0.09, 'Lintel'], [0.95, 'Slats'], [0.1, 'Lintel'], ['~1', 'Plaster'], [0.14, 'Lintel']] }], UpSide: [{ solid: true }, { split: 'x', into: [['~1.7', 'UpBlind'], ['*', [['p', 'Post'], ['~1.7', 'UpBlind']]]] }], UpBlind: [{ split: 'y', into: [['~1', 'Plaster'], [0.14, 'Lintel']] }],
  },
});

// ------------------------------------------------------------------------------------------------ the farmhouse
// Long and low under a deep roof of reed. A third of it has a floor of beaten earth, where one comes in and works; the rest is raised, with boards
// round a hearth and mats beyond, and opens through sliding screens to a veranda under the eave.
HOUSES.farmhouse = set('farmhouse', {
  name: 'Farmhouse', about: 'A long low house under a deep roof of thatch: an earth floor to work on, boards and mats to live on, a hearth between them.',
  settings: { width: num('Width', 10.92, 8.19, 15.47, 0.91), depth: num('Depth', 6.37, 5.46, 8.19, 0.91) },
  manners: {
    earth: { ...OLD, label: 'Earth walls', wall: 'plaster #b39c77', gablewall: 'plaster #b39c77', roof: 'thatch #93805a' }, white: { ...OLD, label: 'White walls', wall: 'plaster #e2dac8', gablewall: 'plaster #e2dac8', post: 'wood #493a2d', beam: 'wood #433429', roof: 'thatch #857759' },
    grey: { ...OLD, label: 'Weathered', wall: 'plaster #a5967b', gablewall: 'plaster #a5967b', post: 'wood #6b6256', beam: 'wood #645b50', boards: 'wood #756b5d', rail: 'wood #6f665a', floor: 'wood #857862', roof: 'thatch #7d7563' },
  },
  vars: { ken: 0.91, p: 0.13, W: 'max(9, round(width / ken)) * ken', D: 'max(6, round(depth / ken)) * ken', base: 0.14, fl: 0.52, H: 2.95, yard: 'max(3, round(W * 0.32 / ken)) * ken' }, lot: ['W', 'H', 'D'], flip: 'chance(0.5)', start: 'Lot',
  rules: { ...TIMBER, ...{
    Lot: [
      { group: 'Foundation' }, { put: 'Plinth', at: ['-0.06', 0, 'd - 0.18'], size: ['w + 0.12', 'base', 0.24] }, { put: 'Plinth', at: ['-0.06', 0, '-0.06'], size: ['w + 0.12', 'base', 0.24] }, { put: 'Plinth', at: ['-0.06', 0, 0.18], size: [0.24, 'base', 'd - 0.36'] }, { put: 'Plinth', at: ['w - 0.18', 0, 0.18], size: [0.24, 'base', 'd - 0.36'] },
      { put: [{ part: 'floor', of: 'earth #6d6353', wide: 0.6 }, { solid: true }], at: [0.1, 'base - 0.14', 0.1], size: ['w - 0.2', 0.14, 'd - 0.2'] },
      { group: 'Front' }, { put: 'Front', at: [0, 'base', 'd - p'], size: ['w', 'h - base', 'p'] }, { group: 'Back wall' }, { put: [{ turn: 180 }, { as: 'Back' }], at: [0, 'base', 0], size: ['w', 'h - base', 'p'] },
      { group: 'End walls' }, { put: [{ turn: -90 }, { as: 'End' }], at: [0, 'base', 'p'], size: ['p', 'h - base', 'd - 2 * p'] }, { put: [{ turn: 90 }, { as: 'End' }], at: ['w - p', 'base', 'p'], size: ['p', 'h - base', 'd - 2 * p'] },
      { group: 'Veranda' }, { put: 'Porch', at: ['yard', 0, 'd'], size: ['w - yard', 'h', 0.88] },
      { group: 'Roof' }, { put: [{ part: 'roof', form: 'hipgable', cover: 'thatch', pitch: 42, over: 0.8, gi: 0.6, set: 0.32, thick: 0.44, of: 'roof', wood: 'rafter', wall: 'gablewall', gable: 'lattice', sag: 0.05 }], at: [0, 'h', 0], size: ['w', 3, 'd'] },
      { group: 'Inside' }, { put: 'Inside', at: ['p', 'base', 'p'], size: ['w - 2 * p', 'h - base', 'd - 2 * p'] }, { mark: 'eave', out: 0.8 },
    ],
    Front: [{ split: 'x', into: [['p', 'Post'], ['yard - p', 'YardFront'], ['p', 'Post'], ['*', [['~1.72', 'LivingBay'], ['p', 'Post']]]] }],
    YardFront: [{ split: 'x', into: [['~1', 'Side1'], ['p', 'Post'], [1.72, 'BigDoor'], ['0.001', null]] }], Side1: [{ solid: true }, { split: 'y', into: [[0.95, 'Lapped'], [0.1, 'Lintel'], [0.78, 'SmallWindow'], [0.1, 'Lintel'], ['~1', 'Plaster'], [0.16, 'Lintel']] }], SmallWindow: [{ when: 'w > 0.9', do: [{ split: 'x', into: [['~1', 'Plaster'], [0.72, 'Slats'], ['~1', 'Plaster']] }], else: 'Plaster' }],
    BigDoor: [{ split: 'y', into: [[1.98, 'Doorway'], [0.16, 'Lintel'], ['~1', 'Plaster'], [0.16, 'Lintel']] }], Doorway: [{ put: [{ part: 'door', style: 'plank', of: 'door', leaves: 1, open: 0.94, slide: true, side: 'left' }], at: [0, 0, '-0.06'], size: [null, null, 0.05] }, { put: [{ part: 'flatstone', of: 'stone' }], at: [0.3, '-0.22', 'd + 0.05'], size: ['w - 0.6', 0.2, 0.5] }, { put: [{ mark: 'door', to: 'yard' }], at: [0.2, 0, 'd + 0.5'], size: ['w - 0.4', 2, 0.02] }, { put: [{ mark: 'touch' }], at: ['w * 0.9', 1, 'd'], size: [0.04, 0.04, 0.04] }],
    LivingBay: [{ solid: true }, { split: 'y', into: [['fl - base', 'Boards'], [1.86, 'Screens'], [0.12, 'Lintel'], ['~1', 'Plaster'], [0.16, 'Lintel']] }],
    Porch: [{ put: [{ part: 'floor', of: 'floor', run: 'along' }, { solid: true }], at: [0, 'fl - 0.09', 0], size: ['w', 0.07, 'd'] }, { put: [{ part: 'sill', of: 'beam' }], at: [0, 'fl - 0.2', 'd - 0.13'], size: ['w', 0.11, 0.09] }, { put: [{ split: 'x', into: [['*', [[0.1, 'Stub'], ['~1.72', null]]], [0.1, 'Stub']] }], at: [0, 0, 'd - 0.13'], size: ['w', 'fl - 0.2', 0.1] }, { put: [{ part: 'flatstone', of: 'stone' }, { solid: true }], at: ['w * 0.4', '-0.05', 'd + 0.06'], size: [0.9, 0.3, 0.42] }, { put: [{ mark: 'door', to: 'veranda' }], at: ['w * 0.4', 0, 'd + 0.6'], size: [0.9, 2, 0.02] }],
    Stub: [{ set: { g: 'min(ground, 0)' } }, { put: [{ part: 'footing', of: 'stone' }], at: ['-0.08', 'g - 0.08', '-0.08'], size: ['w + 0.16', 0.15, 'd + 0.16'] }, { put: [{ part: 'post', of: 'post' }], at: [0, 'g + 0.06', 0], size: ['w', 'h - g - 0.06', 'd'] }],
    Back: [{ solid: true }, { split: 'x', into: [['p', 'Post'], ['*', [['~1.72', 'BackBay'], ['p', 'Post']]]] }], BackBay: [{ choose: [[3, 'Solid'], [2, 'WithWindow']] }], Solid: [{ split: 'y', into: [[0.95, 'Lapped'], [0.1, 'Lintel'], ['~1', 'Plaster'], [0.1, 'Lintel'], [0.55, 'Plaster'], [0.16, 'Lintel']] }], WithWindow: [{ split: 'y', into: [[0.95, 'Lapped'], [0.1, 'Lintel'], [0.86, 'SmallWindow'], [0.1, 'Lintel'], ['~1', 'Plaster'], [0.16, 'Lintel']] }],
    End: [{ solid: true }, { split: 'x', into: [['~1.72', 'BackBay'], ['*', [['p', 'Post'], ['~1.72', 'BackBay']]]] }],
    Inside: [
      { put: [{ part: 'floor', of: 'floor' }, { solid: true }], at: ['yard - p + 0.06', 'fl - base - 0.09', 0], size: ['w - yard + p - 0.06', 0.09, 'd'] }, { put: [{ part: 'boards', of: 'boards' }], at: ['yard - p + 0.04', 0, 0], size: [0.04, 'fl - base - 0.09', 'd'] }, { put: [{ part: 'sill', of: 'floor' }, { solid: true }], at: ['yard - p - 0.34', 0, 'd * 0.3'], size: [0.38, 0.2, 'd * 0.4'] },
      { put: [{ part: 'mats' }], at: ['w - 0.91 * 4 - 0.02', 'fl - base', 0.04], size: [3.64, 0.055, '0.91 * floor((d - 0.08) / 0.91)'] }, { put: [{ part: 'hearth', of: 'beam', hook: 'h - fl + base - 0.1' }], at: ['yard + 0.55', 'fl - base', 'd * 0.5 - 0.45'], size: [0.9, 0.09, 0.9] },
      // two big posts and the tie beams that carry the roof, dark with smoke
      { put: [{ part: 'post', of: 'dark', bevel: 0.02 }, { solid: true }], at: ['yard - p - 0.1', 0, 'd * 0.5 - 0.12'], size: [0.24, 'h', 0.24] }, { put: [{ split: 'x', into: [['~1', null], ['*', [[0.18, 'Tie'], ['~2.4', null]]]] }], at: [0, 'h - 0.3', 0], size: ['w', 0.24, 'd'] },
      // a stove of clay with two pots, jars along the back wall, firewood
      { put: 'Stove', at: [0.35, 0, 0.2], size: [1.3, 0.72, 0.66] }, { put: [{ part: 'jar', of: 'tile #5d4434' }], at: [1.85, 0, 0.25], size: [0.5, 0.6, 0.5] }, { put: [{ part: 'lantern', style: 'floor', of: 'beam', lit: 'max(lit, 0.4)' }], at: ['w - 0.6', 'fl - base + 0.055', 'd - 0.7'], size: [0.25, 0.62, 0.25] }, { put: [{ mark: 'lamp', strength: 8, range: 8 }], at: ['yard + 1', 1.7, 'd * 0.5'], size: [0.1, 0.1, 0.1] },
    ],
    Tie: [{ put: [{ turn: 90 }, { part: 'beam', of: 'dark' }], size: [0.18, 0.24, 'd'] }], Stove: [{ solid: true }, { part: 'block', of: 'plaster #8a765c', bevel: 0.06 }, { put: [{ part: 'jar', form: 'pot', of: 'metal #2c2b29' }], at: [0.16, 0.6, 0.12], size: [0.42, 0.3, 0.42] }, { put: [{ part: 'jar', form: 'pot', of: 'metal #2c2b29' }], at: [0.74, 0.6, 0.14], size: [0.38, 0.27, 0.38] }, { put: [{ part: 'block', of: 'plain #14100d', bevel: 0.02 }], at: [0.24, 0.06, 0.6], size: [0.28, 0.26, 0.07] }, { put: [{ part: 'block', of: 'plain #14100d', bevel: 0.02 }], at: [0.8, 0.06, 0.6], size: [0.26, 0.26, 0.07] }],
  } },
});

// ------------------------------------------------------------------------------------------------ the storehouse
// What must not burn is kept in it: walls a foot thick and white, tiles set cornerwise round the foot where rain splashes, doors that close in steps.
HOUSES.storehouse = set('storehouse', {
  name: 'Storehouse', about: 'A storehouse with thick white walls, tiles set cornerwise round its foot, stepped doors and a heavy roof.',
  settings: { width: num('Width', 5.46, 3.64, 9.1, 0.91), depth: num('Depth', 4.55, 3.64, 7.28, 0.91), storeys: int('Storeys', 2, 1, 2) },
  manners: { white: { ...OLD, label: 'White', wall: 'plaster #e9e5da', gablewall: 'plaster #e9e5da', dado: 'slate #3d444b', roof: 'tile #474d56', trim: 'plaster #dedacd' }, black: { ...OLD, label: 'Black plaster', wall: 'plaster #45443f', gablewall: 'plaster #45443f', dado: 'slate #33383d', roof: 'tile #3d4249', trim: 'plaster #d9d4c6' }, boards: { ...OLD, label: 'Boarded foot', wall: 'plaster #e4dfd2', gablewall: 'plaster #e4dfd2', dado: 'char #2f2c29', roof: 'tile #50565d', trim: 'plaster #dcd7c9' } },
  vars: { ken: 0.91, t: 0.28, W: 'max(4, round(width / ken)) * ken', D: 'max(4, round(depth / ken)) * ken', base: 0.42, H: 'base + (storeys > 1 ? 4.7 : 2.95)', foot: 1.3, crestmark: '\'none\'' }, lot: ['W', 'H', 'D'], start: 'Lot',
  rules: {
    Lot: [
      { group: 'Foundation' }, { put: [{ set: { g: 'min(ground, 0)' } }, { put: [{ part: 'block', of: 'stone', course: 0.27, long: 0.8, bevel: 0.016 }, { solid: true }], at: ['-0.1', 'g - 0.14', '-0.1'], size: ['w + 0.2', 'h + 0.14 - g', 'd + 0.2'] }], size: ['w', 'base', 'd'] },
      { group: 'Walls' }, { put: 'Front', at: [0, 'base', 'd - t'], size: ['w', 'h - base', 't'] }, { put: [{ turn: 180 }, { as: 'Back' }], at: [0, 'base', 0], size: ['w', 'h - base', 't'] }, { put: [{ turn: -90 }, { as: 'Gable' }], at: [0, 'base', 't'], size: ['t', 'h - base', 'd - 2 * t'] }, { put: [{ turn: 90 }, { as: 'Gable' }], at: ['w - t', 'base', 't'], size: ['t', 'h - base', 'd - 2 * t'] },
      { group: 'Eaves' }, { faces: { front: 'Bands', back: 'Bands' } },
      { group: 'Roof' }, { put: [{ part: 'roof', form: 'gable', cover: 'roll', pitch: 30, over: 0.5, verge: 0.3, curve: 0.05, of: 'roof', wood: 'wall', wall: 'gablewall', gable: 'plaster', layers: 6, big: 1.25, rafters: false, barge: 0.24 }], at: [0, 'h', 0], size: ['w', 1.8, 'd'] },
      { group: 'Gable marks' }, { put: [{ part: 'sign', of: 'wall', of2: 'dado', mark: '=pick(\'ring\', \'leaf\', \'wave\')', form: 'round', hung: false }], at: ['w', 'h + 0.05', 'd / 2 - 0.34'], size: [0.06, 0.68, 0.68], turn: 90 }, { put: [{ part: 'sign', of: 'wall', of2: 'dado', mark: '=pick(\'ring\', \'leaf\', \'wave\')', form: 'round', hung: false }], at: ['-0.06', 'h + 0.05', 'd / 2 - 0.34'], size: [0.06, 0.68, 0.68], turn: -90 },
      { group: 'Inside' }, { put: [{ part: 'floor', of: 'floor' }, { solid: true }], at: ['t', 'base - 0.03', 't'], size: ['w - 2 * t', 0.05, 'd - 2 * t'] }, { put: 'Stores', at: ['t', 'base + 0.02', 't'], size: ['w - 2 * t', 2.4, 'd - 2 * t'] }, { mark: 'eave', out: 0.5 }, { put: [{ mark: 'lamp', strength: 5, range: 5 }], at: ['w / 2', 'base + 2', 'd / 2'], size: [0.1, 0.1, 0.1] },
    ],
    // three steps of plaster under the eave, that a flame may find no edge
    Bands: [{ put: [{ part: 'plaster', of: 'trim', two: false }], at: ['-0.03', 'h - 0.62', 0], size: ['w + 0.06', 0.24, 0.03] }, { put: [{ part: 'plaster', of: 'trim', two: false }], at: ['-0.06', 'h - 0.38', 0], size: ['w + 0.12', 0.22, 0.09] }, { put: [{ part: 'plaster', of: 'trim', two: false }], at: ['-0.09', 'h - 0.16', 0], size: ['w + 0.18', 0.2, 0.16] }],
    Wall: [{ part: 'plaster', of: 'wall' }], Dado: [{ when: 'manner == \'boards\'', do: [{ part: 'boards', of: 'dado', run: 'up', wide: 0.2 }], else: [{ part: 'lattice', of: 'trim', back: 'dado', behind: 'dark', diamond: true, bar: 0.042, gap: 0.24, rails: 0, frame: 0.05 }] }],
    Footed: [{ put: 'Wall', size: ['w', 'h', 'd - 0.035'] }, { put: 'Dado', at: [0, 0, 'd - 0.035'], size: ['w', 'foot', 0.04] }, { put: [{ part: 'mould', of: 'trim', form: 'sill' }], at: [0, 'foot', 'd - 0.035'], size: ['w', 0.07, 0.09] }, { put: 'Wall', at: [0, 'foot', 'd - 0.035'], size: ['w', 'h - foot', 0.035] }],
    Back: [{ solid: true }, { as: 'Footed' }], Gable: [{ solid: true }, { as: 'Footed' }, { when: 'storeys > 1', do: [{ put: 'Hatch', at: ['w / 2 - 0.4', 'h - 1.7', 'd - 0.02'], size: [0.8, 0.86, 0.16] }] }],
    // a small window with a leaf of thick plaster either side, and a lip above
    Hatch: [{ put: [{ part: 'lattice', of: 'metal #3c3a38', behind: 'dark', bar: 0.03, gap: 0.09, rails: 0, frame: 0.05 }], at: [0.14, 0.08, 0], size: ['w - 0.28', 'h - 0.2', 0.04] }, { put: [{ part: 'block', of: 'trim', bevel: 0.012 }], at: ['-0.18', 0.02, 0], size: [0.3, 'h - 0.1', 0.13] }, { put: [{ part: 'block', of: 'trim', bevel: 0.012 }], at: ['w - 0.12', 0.02, 0], size: [0.3, 'h - 0.1', 0.13] }, { put: [{ part: 'mould', of: 'trim', form: 'cap' }], at: ['-0.24', 'h - 0.08', 0], size: ['w + 0.48', 0.1, 0.24] }, { put: [{ part: 'mould', of: 'trim', form: 'sill' }], at: ['-0.2', '-0.05', 0], size: ['w + 0.4', 0.07, 0.16] }],
    Front: [{ split: 'x', into: [['~1', 'Cheek'], [1.3, 'Doorway'], ['~1', 'Cheek']] }], Cheek: [{ solid: true }, { as: 'Footed' }],
    Doorway: [
      { split: 'y', into: [[2.05, 'Open'], ['~1', 'Wall']] }, { put: 'Steps', at: ['-0.15', '0 - base', 'd + 0.1'], size: ['w + 0.3', 'base', 0.66] },
      { put: [{ part: 'roof', form: 'shed', cover: 'pan', pitch: 22, over: 0.85, verge: 0.08, of: 'roof', wood: 'beam', wall: 'wall', gable: 'none', crest: 'cap', barge: 0.1 }], at: ['-0.5', 2.42, 'd'], size: ['w + 1', 0.4, 0.02] }, { put: 'Prop', at: ['-0.42', 1.86, 'd'], size: [0.09, 0.62, 0.62] }, { put: 'Prop', at: ['w + 0.33', 1.86, 'd'], size: [0.09, 0.62, 0.62] },
    ],
    Prop: [{ put: [{ turn: 90 }, { part: 'brace', of: 'beam', thick: 0.09, down: true }], size: ['w', 'h', 'd'] }, { put: [{ part: 'sill', of: 'beam' }], at: [0, '-0.1', 0], size: ['w', 'h + 0.1', 0.07] }], Steps: [{ set: { g: 'min(ground, 0)' } }, { put: [{ part: 'steps', of: 'stone', count: 'max(2, round((base - g) / 0.2))' }], at: [0, 'g', 0], size: ['w', 'h - g', 'd - g'] }],
    Open: [{ part: 'door', style: 'store', of: 'trim', leaves: 2, open: 0.9 }, { put: [{ part: 'door', style: 'lattice', of: 'door', leaves: 1, slide: true, open: 0.55, side: 'left' }], at: [0.02, 0, '-0.06'], size: ['w - 0.04', 'h', 0.05] }, { put: [{ mark: 'door', to: 'yard' }], at: [0.2, 0, 'd + 0.9'], size: ['w - 0.4', 2, 0.02] }, { put: [{ mark: 'touch' }], at: ['w * 0.55', 1, 'd'], size: [0.04, 0.04, 0.04] }, { put: [{ solid: true }], at: [0, 0, '-0.06'], size: ['w * 0.45', 'h', 0.06] }],
    Stores: [{ put: [{ split: 'x', into: [['*', [['~0.62', 'Jar']]]] }], at: [0.05, 0, 0.05], size: ['w - 0.1', 0.6, 0.55] }, { put: [{ part: 'block', of: 'wood #7c6344', bevel: 0.01 }], at: ['w - 0.9', 0, 'd - 1.1'], size: [0.75, 0.5, 0.5] }, { put: [{ part: 'block', of: 'wood #86694a', bevel: 0.01 }], at: ['w - 0.8', 0.5, 'd - 1.05'], size: [0.5, 0.36, 0.42] }], Jar: [{ inset: [0.05, 0.05, 0, 'rand(0, 0.2)', 0, 0] }, { part: 'jar', of: '=pick(\'tile #5d4434\', \'tile #4a4a42\', \'tile #6e533c\')' }],
  },
});

// ------------------------------------------------------------------------------------------------ the gate
HOUSES.gate = set('gate', {
  name: 'Gate', about: 'A timber gate with a tiled roof, two posts on cut stones, plank doors bound with iron.',
  settings: { width: num('Width', 2.73, 1.82, 4.55, 0.91), height: num('Height', 2.7, 2.2, 3.6, 0.1), open: num('Doors open', 0.9, 0, 1, 0.05, '') }, manners: { old: { ...OLD, label: 'Old timber' }, dark: { ...OLD, label: 'Smoked timber', post: 'wood #35291f', beam: 'wood #30251c', rafter: 'wood #3a2d22', door: 'wood #40301f', roof: 'tile #43484f' }, red: { ...OLD, label: 'Red', post: 'paint #a63d2c', beam: 'paint #a63d2c', rafter: 'paint #9c3a2a', door: 'wood #6a4a34', roof: 'tile #3f4a4a' } },
  vars: { q: 0.27, W: 'max(2, round(width / 0.91)) * 0.91 + 2 * q', D: 1.5, H: 'height' }, lot: ['W', 'H', 'D'], start: 'Lot',
  rules: {
    Lot: [
      { group: 'Posts' }, { put: 'Main', at: [0, 0, 'd * 0.58'], size: ['q', 'h', 'q'] }, { put: 'Main', at: ['w - q', 0, 'd * 0.58'], size: ['q', 'h', 'q'] }, { put: 'Back', at: [0.05, 0, 0.02], size: ['q - 0.09', 'h', 'q - 0.09'] }, { put: 'Back', at: ['w - q + 0.04', 0, 0.02], size: ['q - 0.09', 'h', 'q - 0.09'] },
      { group: 'Beams' }, { put: [{ part: 'beam', of: 'beam', nose: 0.34, pegs: 2 }], at: [0, 'h - 0.62', 'd * 0.58 + 0.03'], size: ['w', 0.3, 'q - 0.06'] }, { put: [{ part: 'beam', of: 'beam', nose: 0.2 }], at: [0, 'h - 0.17', 'd - 0.13'], size: ['w', 0.16, 0.13] }, { put: [{ part: 'beam', of: 'beam', nose: 0.2 }], at: [0, 'h - 0.17', 0], size: ['w', 0.16, 0.13] }, { put: [{ turn: 90 }, { part: 'beam', of: 'beam', nose: 0.18 }], at: [0.06, 'h - 0.35', 0], size: [0.15, 0.18, 'd'] }, { put: [{ turn: 90 }, { part: 'beam', of: 'beam', nose: 0.18 }], at: ['w - 0.21', 'h - 0.35', 0], size: [0.15, 0.18, 'd'] }, { put: [{ turn: 90 }, { part: 'sill', of: 'beam' }], at: [0.1, 0.62, 0.12], size: [0.07, 0.13, 'd * 0.58'] }, { put: [{ turn: 90 }, { part: 'sill', of: 'beam' }], at: ['w - 0.17', 0.62, 0.12], size: [0.07, 0.13, 'd * 0.58'] },
      { group: 'Doors' }, { put: [{ part: 'door', style: 'plank', of: 'door', leaves: 2, open: 'open' }], at: ['q', 0.06, 'd * 0.58 + 0.04'], size: ['w - 2 * q', 'h - 0.7', 0.07] }, { put: [{ part: 'sill', of: 'beam' }], at: ['q', 0, 'd * 0.58 + 0.03'], size: ['w - 2 * q', 0.05, 0.16] }, { when: 'open < 0.35', do: [{ put: [{ solid: true }], at: ['q', 0, 'd * 0.58 + 0.04'], size: ['w - 2 * q', 'h - 0.6', 0.1] }] },
      { group: 'Roof' }, { put: [{ part: 'roof', form: 'gable', cover: 'pan', pitch: 26, over: 0.62, verge: 0.5, curve: 0.1, lift: 0.06, of: 'roof', wood: 'rafter', wall: 'beam', gable: 'boards', layers: 4, big: 1.05, pendant: true }], at: [0, 'h', 0], size: ['w', 0.9, 'd'] }, { put: [{ part: 'flatstone', of: 'stone' }], at: ['w / 2 - 0.7', '-0.13', 'd + 0.2'], size: [1.4, 0.17, 0.7] },
      { put: [{ mark: 'door', to: 'street' }], at: ['q', 0, 'd + 0.6'], size: ['w - 2 * q', 2, 0.02] }, { put: [{ mark: 'door', to: 'yard' }, { turn: 180 }], at: ['q', 0, '-0.6'], size: ['w - 2 * q', 2, 0.02], turn: 180 }, { put: [{ mark: 'touch' }], at: ['w * 0.42', 1.05, 'd * 0.6'], size: [0.04, 0.04, 0.04] }, { mark: 'eave', out: 0.6 },
    ],
    Foot: [{ part: 'footing', of: 'stone', form: 'cut' }], Main: [{ set: { g: 'min(ground, 0)' } }, { put: 'Foot', at: ['-0.12', 'g - 0.12', '-0.12'], size: ['w + 0.24', '0.24 - g', 'd + 0.24'] }, { put: [{ part: 'post', of: 'post', bevel: 0.02, pegs: 1 }], at: [0, 0.12, 0], size: ['w', 'h - 0.29', 'd'] }, { put: [{ solid: true }], size: ['w', 'h', 'd'] }, { put: [{ part: 'block', of: 'metal #4a463f', bevel: 0.006 }], at: ['-0.012', 0.12, '-0.012'], size: ['w + 0.024', 0.16, 'd + 0.024'] }],
    Back: [{ set: { g: 'min(ground, 0)' } }, { put: 'Foot', at: ['-0.1', 'g - 0.12', '-0.1'], size: ['w + 0.2', '0.22 - g', 'd + 0.2'] }, { put: [{ part: 'post', of: 'post', bevel: 0.014 }], at: [0, 0.1, 0], size: ['w', 'h - 0.27', 'd'] }, { put: [{ solid: true }], size: ['w', 'h', 'd'] }],
  },
});

// ------------------------------------------------------------------------------------------------ walls that follow the ground
// A wall asks what the ground does under it. Where that is level enough it is one stretch with one roof; else it is halved, and each half asks again.
HOUSES.gardenwall = set('gardenwall', {
  name: 'Garden wall', about: 'A plastered wall on a stone foot with a small tiled roof of its own. On a slope it goes down in steps.',
  settings: { width: num('Length', 9.1, 1.82, 45.5, 0.91), height: num('Height', 1.85, 1.1, 2.8, 0.05) }, manners: { white: { ...OLD, label: 'White', wall: 'plaster #e4dfd2', line: 'plaster #cfc8b8' }, earth: { ...OLD, label: 'Earth', wall: 'plaster #b89a6c', line: 'plaster #a78a5e' }, lines: { ...OLD, label: 'Earth with lines', wall: 'plaster #c0a67a', line: 'plaster #ece7da' }, boards: { ...OLD, label: 'Boards', wall: 'plaster #d9d2c2', line: 'plaster #c5bdac', boards: 'char #35302c' } },
  vars: { ken: 0.91, n: 'max(2, round(width / ken))', W: 'n * ken', D: 0.3 }, lot: ['W', 'height', 'D'], start: 'Run',
  rules: {
    Run: [{ when: 'rise > 0.14 && w > 1.9', do: [{ set: { half: 'floor(round(w / ken) / 2) * ken' } }, { split: 'x', into: [['half', 'Run'], ['~1', 'Run']] }], else: 'Stretch' }],
    Stretch: [
      { set: { g: 'ground', top: 'ground + rise' } }, { put: [{ solid: true }], at: [0, 'g - 0.1', 0], size: ['w', 'top - g + h + 0.1', 'd'] },
      { group: 'Stone foot' }, { put: [{ part: 'block', of: 'stone', course: 0.22, long: 0.52, bevel: 0.02 }], at: ['-0.05', 'g - 0.16', '-0.06'], size: ['w + 0.1', 'top - g + 0.44', 'd + 0.12'] },
      { group: 'Wall' }, { put: 'Face', at: [0, 'top + 0.28', 0], size: ['w', 'h - 0.28', 'd'] }, { group: 'Roof' }, { put: [{ part: 'roof', form: 'gable', cover: 'pan', pitch: 27, over: 0.2, verge: 0.06, of: 'roof', wood: 'beam', wall: 'wall', gable: 'plaster', crest: 'cap', big: 0.55, barge: 0.06, rafters: false }], at: [0, 'top + h', 0], size: ['w', 0.4, 'd'] },
    ],
    Face: [{ split: 'x', into: [[0.11, 'Post'], ['*', [['~1.82', 'Panel'], [0.11, 'Post']]]] }], Post: [{ part: 'post', of: 'post' }], Panel: [{ when: 'manner == \'boards\'', do: [{ split: 'y', into: [['~1.2', 'Boards'], [0.09, 'Rail'], ['~0.4', 'Plaster']] }], else: 'Plaster' }], Boards: [{ inset: [0, 0, 0, 0, 0.02, 0.02] }, { part: 'boards', of: 'boards', run: 'up', wide: 0.15 }], Rail: [{ part: 'sill', of: 'beam' }],
    Plaster: [{ inset: [0, 0, 0, 0, 0.03, 0.03] }, { part: 'plaster', of: 'wall' }, { when: 'manner == \'lines\'', do: [{ put: [{ split: 'y', into: [['*', [['~0.3', null], [0.035, 'Line']]], ['~0.2', null]] }], at: [0, 0, '-0.006'], size: ['w', 'h', 'd + 0.012'] }] }], Line: [{ part: 'plaster', of: 'line' }],
  },
});
HOUSES.castlewall = set('castlewall', {
  name: 'Castle wall', about: 'A battered foot of great stones, each course set back from the one below, and on it a white wall with loopholes under a tiled roof.',
  settings: { width: num('Length', 14.56, 3.64, 45.5, 0.91), height: num('Stone foot', 2.6, 0.9, 6, 0.1), upper: num('Wall on it', 1.75, 0, 2.6, 0.05) }, manners: { white: { ...OLD, label: 'White', wall: 'plaster #e8e4d9', roof: 'tile #484e57', stone: 'stone #8b8779' }, black: { ...OLD, label: 'Black boards', wall: 'plaster #dcd7ca', boards: 'char #2d2a27', roof: 'tile #3f444b', stone: 'stone #7d7a70' } },
  vars: { ken: 0.91, n: 'max(4, round(width / ken))', W: 'n * ken', c: 0.44, k: 'max(2, round(height / c))', back: 0.05, D: '0.42 + k * 2 * back' }, lot: ['W', 'height + upper', 'D'], start: 'Run',
  rules: {
    Run: [{ when: 'rise > 0.3 && w > 3.7', do: [{ set: { half: 'floor(round(w / ken) / 2) * ken' } }, { split: 'x', into: [['half', 'Run'], ['~1', 'Run']] }], else: 'Stretch' }],
    Stretch: [
      { set: { g: 'ground', top: 'ground + rise', deep: 'round((rise + 0.3) / c + 0.5)' } }, { put: [{ solid: true }], at: ['-0.05', 'g - 0.2', 0], size: ['w + 0.1', 'top - g + height + 0.2', 'd'] }, { when: 'upper > 0.3', do: [{ put: [{ solid: true }], at: [0, 'top + height', 'd / 2 - 0.16'], size: ['w', 'upper', 0.32] }] },
      { group: 'Stones' }, { put: [{ split: 'y', into: [['*', [['~c', 'Course']]]] }], at: [0, 'top + height - (k + deep) * c * height / (k * c)', 0], size: ['w', '(k + deep) * c * height / (k * c)', 'd'] },
      { when: 'upper > 0.3', do: [{ group: 'Wall' }, { put: 'Parapet', at: [0, 'top + height', 'd / 2 - 0.14'], size: ['w', 'upper', 0.28] }, { group: 'Roof' }, { put: [{ part: 'roof', form: 'gable', cover: 'pan', pitch: 28, over: 0.26, verge: 0.08, of: 'roof', wood: 'wall', wall: 'wall', gable: 'plaster', crest: 'layers', layers: 2, big: 0.7, barge: 0.08, rafters: false }], at: [0, 'top + height + upper', 'd / 2 - 0.14'], size: ['w', 0.4, 0.28] }] },
    ],
    // a course: stones of about its own height side by side, set in by as much as it lies high
    Course: [{ set: { in: '(i - n + k) * back', long: 'rand(0.55, 0.85)' } }, { inset: ['max(in, 0 - 0.12) * 0.6', 'max(in, 0 - 0.12) * 0.6', 0, 0, 'in', 'in'] }, { part: 'block', of: 'stone', course: 'h', long: 'long', bevel: 0.034, joint: 0.012 }],
    Parapet: [{ split: 'x', into: [['*', [['~1.82', 'Bay']]]] }], Bay: [{ when: 'manner == \'black\'', do: [{ split: 'y', into: [['~1.1', 'Boards'], [0.08, 'Rail'], ['~0.6', 'Plain']] }], else: [{ split: 'x', into: [['~1', 'Plain'], [0.4, [{ split: 'y', into: [['h * 0.34', 'Plain'], ['0.4 + 0.2 * chance(0.4)', 'Loop'], ['~1', 'Plain']] }]], ['~1', 'Plain']] }] }],
    Loop: [{ part: 'loop', of: 'wall', form: '=pick(\'square\', \'three\', \'round\')' }],
    Plain: [{ part: 'plaster', of: 'wall' }], Boards: [{ part: 'boards', of: 'boards', run: 'across', lap: true, wide: 0.2, battens: 0.61, of2: 'boards' }], Rail: [{ put: [{ part: 'sill', of: 'beam' }], at: [0, 0, '-0.02'], size: ['w', 'h', 'd + 0.04'] }],
  },
});

// ------------------------------------------------------------------------------------------------ bridges
HOUSES.redbridge = set('redbridge', {
  name: 'Red bridge', about: 'An arched bridge with red rails and capped posts, its deck of planks following the bow.',
  settings: { width: num('Length', 8.4, 3.6, 24, 0.3), depth: num('Way', 2.1, 1.4, 4, 0.1), rise: num('Bow', 0.95, 0, 3, 0.05) }, manners: { red: { ...OLD, label: 'Red', rail: 'paint #a83a28', deck: 'wood #8a6f4e', cap: 'metal #4c4a40' }, dark: { ...OLD, label: 'Dark timber', rail: 'wood #4a382a', deck: 'wood #7c6448', cap: 'metal #5b5442' }, white: { ...OLD, label: 'White', rail: 'paint #ddd6c6', deck: 'wood #8d7a60', cap: 'metal #6a6a62' } },
  vars: { W: 'width', D: 'depth' }, lot: ['W', 0.4, 'D'], start: 'Lot',
  rules: { Lot: [{ group: 'Bridge' }, { put: [{ set: { deep: 'clamp(0.4 - ground, 0.5, 11)' } }, { part: 'span', of: 'deck', rail: 'rail', cap: 'cap', rise: 'rise', rails: 'capped', piers: 'max(1, round(w / 4.2) - 1)', foot: 'deep' }], size: ['w', 0.4, 'd'] }, { put: [{ mark: 'door', to: 'way' }], at: ['-0.6', 0, 0.2], size: [0.02, 2, 'd - 0.4'], turn: -90 }, { put: [{ mark: 'door', to: 'way' }], at: ['w + 0.6', 0, 0.2], size: [0.02, 2, 'd - 0.4'], turn: 90 }, { put: [{ mark: 'touch' }], at: ['w * 0.5', 'rise + 1.0', 'd'], size: [0.04, 0.04, 0.04] }] },
});
HOUSES.plankbridge = set('plankbridge', {
  name: 'Plank bridge', about: 'A plain bridge of weathered planks on low trestles, a rail on one side or none.',
  settings: { width: num('Length', 5.4, 2.1, 20, 0.3), depth: num('Way', 1.3, 0.8, 2.6, 0.1), rails: pick('Rails', 'none', ['none', 'plain']) }, manners: { grey: { ...OLD, label: 'Weathered', rail: 'wood #7a7063', deck: 'wood #8b8070' }, fresh: { ...OLD, label: 'Fresh timber', rail: 'wood #a37f55', deck: 'wood #ad895e' } },
  vars: { W: 'width', D: 'depth' }, lot: ['W', 0.3, 'D'], start: 'Lot',
  rules: { Lot: [{ group: 'Bridge' }, { put: [{ set: { deep: 'clamp(0.4 - ground, 0.5, 11)' } }, { part: 'span', of: 'deck', rail: 'rail', rise: 0.06, rails: '=rails', piers: 'max(1, round(w / 2.4) - 1)', foot: 'deep' }], size: ['w', 0.3, 'd'] }, { put: [{ mark: 'door', to: 'way' }], at: ['-0.6', 0, 0.1], size: [0.02, 2, 'd - 0.2'], turn: -90 }, { put: [{ mark: 'door', to: 'way' }], at: ['w + 0.6', 0, 0.1], size: [0.02, 2, 'd - 0.2'], turn: 90 }] },
});

// ------------------------------------------------------------------------------------------------ the well and the watch tower
HOUSES.well = set('well', {
  name: 'Well', about: 'A covered well: a curb, two posts with a wheel and a rope between them, a small roof, flagstones round it.',
  settings: { width: num('Width', 1.25, 0.9, 2, 0.05), height: num('Height', 2.35, 1.9, 3, 0.05) }, manners: { timber: { ...OLD, label: 'Timber curb', curb: 'wood #6e5a44' }, stone: { ...OLD, label: 'Stone curb', curb: 'stone #8f8b80' } }, vars: { W: 'width', D: 'width', q: 0.13 }, lot: ['W', 'height', 'D'], start: 'Lot',
  rules: {
    Lot: [
      { group: 'Ground' }, { put: [{ split: 'x', into: [['*', [['~0.62', 'Row']]]] }], at: ['-0.75', '-0.1', '-0.75'], size: ['w + 1.5', 0.14, 'd + 1.5'] }, { group: 'Curb' }, { put: [{ part: 'curb', of: 'curb', form: '=manner == \'stone\' ? \'stone\' : \'timber\'', water: 0.35 }], at: [0, 0.03, 0], size: ['w', 0.72, 'd'] },
      { group: 'Frame' }, { put: 'Leg', at: ['-0.14 - q', 0, 'd / 2 - q / 2'], size: ['q', 'h', 'q'] }, { put: 'Leg', at: ['w + 0.14', 0, 'd / 2 - q / 2'], size: ['q', 'h', 'q'] }, { put: [{ part: 'beam', of: 'beam', nose: 0.16 }], at: ['-0.27', 'h - 0.36', 'd / 2 - 0.05'], size: ['w + 0.54', 0.13, 0.1] }, { put: [{ turn: 90 }, { part: 'beam', of: 'beam', nose: 0.05 }], at: ['-0.14 - q', 'h - 0.12', 'd / 2 - 0.5'], size: ['q', 0.12, 1] }, { put: [{ turn: 90 }, { part: 'beam', of: 'beam', nose: 0.05 }], at: ['w + 0.14', 'h - 0.12', 'd / 2 - 0.5'], size: ['q', 0.12, 1] },
      { put: [{ part: 'pulley', rope: 1.0, load: 'bucket', hang: 0.08 }], at: ['w / 2 - 0.16', 'h - 0.75', 'd / 2 - 0.05'], size: [0.32, 0.32, 0.1] }, { put: [{ part: 'bucket' }], at: ['w + 0.42', 0.04, 'd * 0.7'], size: [0.3, 0.28, 0.3] },
      { group: 'Roof' }, { put: [{ part: 'roof', form: 'gable', cover: '=pick(\'pan\', \'shingle\', \'boards\')', pitch: 30, over: 0.32, verge: 0.24, of: '=pick(\'tile #50565f\', \'wood #6a5f53\')', wood: 'rafter', wall: 'beam', gable: 'none', crest: 'cap', big: 0.7, barge: 0.1 }], at: ['-0.27', 'h', 'd / 2 - 0.5'], size: ['w + 0.54', 0.6, 1] }, { put: [{ mark: 'touch' }], at: ['w / 2', 0.75, 'd'], size: [0.04, 0.04, 0.04] },
    ],
    Row: [{ split: 'z', into: [['*', [['~0.6', 'Flag']]]] }], Flag: [{ inset: [0.008, 0.008, 0, 'rand(0, 0.015)', 0.008, 0.008] }, { part: 'block', of: 'stone', bevel: 0.014 }], Leg: [{ put: [{ part: 'footing', of: 'stone' }], at: ['-0.08', '-0.06', '-0.08'], size: ['w + 0.16', 0.17, 'd + 0.16'] }, { put: [{ part: 'post', of: 'post' }, { solid: true }], at: [0, 0.09, 0], size: ['w', 'h - 0.21', 'd'] }],
  },
});
HOUSES.tower = set('tower', {
  name: 'Watch tower', about: 'Four long legs tied with rails and crossed braces, a ladder, a lookout with a railing, a bell under the roof.',
  settings: { width: num('Width', 2.73, 2.1, 4.2, 0.1), storeys: int('Stages', 3, 1, 6), stage: num('Stage height', 2.3, 1.9, 3, 0.1) }, manners: { old: { ...OLD, label: 'Old timber' }, dark: { ...OLD, label: 'Burnt boards', post: 'wood #35291f', beam: 'wood #30251c', boards: 'char #302c28', rafter: 'wood #3a2d22' }, red: { ...OLD, label: 'Red', post: 'paint #9c3b2b', beam: 'paint #9c3b2b', boards: 'wood #7b6550', rail: 'paint #9c3b2b' } },
  vars: { q: 0.2, W: 'width', D: 'width', fy: 'storeys * stage', H: 'fy + 2.45' }, lot: ['W', 'H', 'D'], start: 'Lot',
  rules: {
    Lot: [
      { group: 'Legs' }, { put: 'Leg', at: [0, 0, 0], size: ['q', 'h', 'q'] }, { put: 'Leg', at: ['w - q', 0, 0], size: ['q', 'h', 'q'] }, { put: 'Leg', at: [0, 0, 'd - q'], size: ['q', 'h', 'q'] }, { put: 'Leg', at: ['w - q', 0, 'd - q'], size: ['q', 'h', 'q'] },
      { group: 'Braces' }, { put: [{ split: 'y', into: [['*', [['~stage', 'Stage']]]] }], size: ['w', 'fy', 'd'] },
      { group: 'Lookout' }, { put: [{ part: 'floor', of: 'floor', wide: 0.17 }, { solid: true }], at: ['-0.42', 'fy - 0.05', '-0.42'], size: ['w + 0.84', 0.05, 'd + 0.84'] }, { put: [{ part: 'joists', of: 'beam', run: 'across', every: 0.6 }], at: ['-0.42', 'fy - 0.17', '-0.42'], size: ['w + 0.84', 0.12, 'd + 0.84'] },
      { put: [{ split: 'x', into: [['~1', 'Guard'], [0.7, null], ['~1', 'Guard']] }], at: ['-0.42', 'fy', 'd + 0.36'], size: ['w + 0.84', 0.95, 0.06] }, { put: 'Guard', at: ['-0.42', 'fy', '-0.42'], size: ['w + 0.84', 0.95, 0.06] }, { put: [{ turn: 90 }, { as: 'Guard' }], at: ['-0.42', 'fy', '-0.36'], size: [0.06, 0.95, 'd + 0.72'] }, { put: [{ turn: 90 }, { as: 'Guard' }], at: ['w + 0.36', 'fy', '-0.36'], size: [0.06, 0.95, 'd + 0.72'] },
      { put: [{ part: 'beam', of: 'beam', nose: 0.18 }], at: [0, 'h - 0.16', 0.02], size: ['w', 0.16, 0.14] }, { put: [{ part: 'beam', of: 'beam', nose: 0.18 }], at: [0, 'h - 0.16', 'd - 0.16'], size: ['w', 0.16, 0.14] }, { put: [{ turn: 90 }, { part: 'beam', of: 'beam', nose: 0.18 }], at: [0.02, 'h - 0.16', 0], size: [0.14, 0.155, 'd'] }, { put: [{ turn: 90 }, { part: 'beam', of: 'beam', nose: 0.18 }], at: ['w - 0.16', 'h - 0.16', 0], size: [0.14, 0.155, 'd'] },
      { group: 'Bell' }, { put: [{ part: 'beam', of: 'beam' }], at: [0, 'h - 0.3', 'd / 2 - 0.05'], size: ['w', 0.13, 0.1] }, { put: [{ part: 'bell' }], at: ['w / 2 - 0.2', 'h - 0.86', 'd / 2 - 0.2'], size: [0.4, 0.58, 0.4] }, { group: 'Ladder' }, { put: [{ part: 'ladder', of: 'post' }], at: ['w / 2 - 0.24', 0, 'd + 0.42'], size: [0.48, 'fy + 0.6', 0.75] },
      { group: 'Roof' }, { put: [{ part: 'roof', form: 'hip', cover: '=pick(\'pan\', \'boards\', \'shingle\')', pitch: 31, over: 0.72, curve: 0.1, lift: 0.08, of: '=pick(\'tile #50565f\', \'wood #6a5f53\')', wood: 'rafter', layers: 2, big: 0.8 }], at: [0, 'h', 0], size: ['w', 1.2, 'd'] }, { put: [{ mark: 'lamp', strength: 6, range: 9 }], at: ['w / 2', 'fy + 1.7', 'd / 2'], size: [0.1, 0.1, 0.1] }, { put: [{ mark: 'door', to: 'ladder' }], at: ['w / 2 - 0.4', 0, 'd + 1.4'], size: [0.8, 2, 0.02] },
    ],
    Leg: [{ set: { g: 'min(ground, 0)' } }, { put: [{ part: 'footing', of: 'stone', form: 'cut' }], at: ['-0.14', 'g - 0.14', '-0.14'], size: ['w + 0.28', '0.3 - g', 'd + 0.28'] }, { put: [{ part: 'post', of: 'post', bevel: 0.016 }], at: [0, 0.16, 0], size: ['w', 'h - 0.32', 'd'] }, { put: [{ solid: true }], size: ['w', 'h - 0.2', 'd'] }],
    Stage: [{ faces: { all: 'Side' } }], Side: [{ put: [{ part: 'sill', of: 'beam' }], at: ['q', 'h - 0.16', '-0.15'], size: ['w - 2 * q', 0.15, 0.1] }, { when: 'i > 0 || side != \'front\'', do: [{ put: [{ part: 'brace', of: 'beam', thick: 0.1 }], at: ['q - 0.04', 0.08, '-0.09'], size: ['w - 2 * q + 0.08', 'h - 0.24', 0.045] }, { put: [{ part: 'brace', of: 'beam', thick: 0.1, down: true }], at: ['q - 0.04', 0.08, '-0.145'], size: ['w - 2 * q + 0.08', 'h - 0.24', 0.045] }] }],
    Guard: [{ part: 'railing', style: 'plain', of: 'rail', every: 0.7 }, { solid: true }],
  },
});

// ------------------------------------------------------------------------------------------------ in another manner: brick
// The town house: three storeys of brick in Flemish bond, a door with a light over it up a few steps, sash windows under flat arches that grow
// smaller with height, a string course, a cornice, slate behind it and a stack at each end. All its lengths are whole numbers of half bricks.
const BRICK = { ...OLD, brick: 'brick #a4553f', trim: 'stone #cfc6b2', frame: 'paint #ece8dd', roof: 'slate #59616b', door: 'paint #2f4a43', iron: 'metal #2b2b2b', wood: 'wood #7a6249', wall: 'plaster #d8d0bf', gablewall: 'brick #a4553f' };
HOUSES.brickhouse = set('brickhouse', {
  name: 'Brick town house', about: 'A town house of brick in Flemish bond: steps to a panelled door, sash windows that grow smaller with height, a cornice, slate and chimneys.',
  settings: { width: num('Width', 5.4, 4.5, 9, 0.225), depth: num('Depth', 8.1, 5.4, 12.6, 0.225), storeys: int('Storeys', 3, 1, 4) },
  manners: { red: { ...BRICK, label: 'Red brick' }, stock: { ...BRICK, label: 'Yellow stock', brick: 'brick #b39a6d', gablewall: 'brick #b39a6d', door: 'paint #7a2f2a' }, brown: { ...BRICK, label: 'Brown brick', brick: 'brick #7d5342', gablewall: 'brick #7d5342', door: 'paint #283a55' }, painted: { ...BRICK, label: 'White paint', brick: 'paint #e2dccd', gablewall: 'paint #e2dccd', trim: 'paint #f0ebdf', door: 'paint #8a3b2c' } },
  vars: { b: 0.1125, t: 0.3375, W: 'round(width / 0.225) * 0.225', D: 'round(depth / 0.225) * 0.225', base: 0.525, n: 'max(2, round(W / 2.0))', ww: 1.0125, S: 'storeys', g1: 3.225, H: 'base + g1 + (S > 1 ? 3 : 0) + (S > 2 ? 2.7 : 0) + (S > 3 ? 2.4 : 0)' }, lot: ['W', 'H', 'D'], flip: 'chance(0.5)', start: 'Lot',
  rules: {
    Lot: [
      { group: 'Foundation' }, { put: [{ set: { g: 'min(ground, 0)' } }, { put: [{ part: 'block', of: 'trim', course: 0.2625, long: 0.9, bevel: 0.012 }, { solid: true }], at: ['-0.04', 'g - 0.15', '-0.04'], size: ['w + 0.08', 'h + 0.15 - g', 'd + 0.08'] }], size: ['w', 'base', 'd'] },
      { group: 'Front' }, { put: 'Front', at: [0, 'base', 'd - t'], size: ['w', 'h - base', 't'] }, { group: 'Back' }, { put: [{ turn: 180 }, { as: 'Rear' }], at: [0, 'base', 0], size: ['w', 'h - base', 't'] }, { group: 'Side walls' }, { put: [{ turn: -90 }, { as: 'Party' }], at: [0, 'base', 0], size: ['t', 'h - base', 'd'] }, { put: [{ turn: 90 }, { as: 'Party' }], at: ['w - t', 'base', 0], size: ['t', 'h - base', 'd'] },
      { group: 'Cornice' }, { put: [{ part: 'mould', of: 'trim', form: 'cornice', blocks: 0.225 }], at: ['-0.02', 'h - 0.3', 'd'], size: ['w + 0.04', 0.3, 0.26] }, { put: [{ turn: 180 }, { part: 'mould', of: 'trim', form: 'string' }], at: [0, 'h - 0.15', '-0.1'], size: ['w', 0.15, 0.1] },
      { group: 'Roof' }, { put: [{ part: 'roof', form: 'gable', cover: 'slate', pitch: 34, over: 0.2, verge: 0.0, of: 'roof', wood: 'wood', wall: 'gablewall', ridge: 'tile #8d5a45', gable: 'plaster', crest: 'cap', big: 0.45, rafters: false, gutter: 1, barge: 0.05 }], at: [0, 'h', 0], size: ['w', 3, 'd'] },
      { group: 'Chimneys' }, { put: [{ part: 'chimney', of: 'brick', cap: 'trim', pots: 4 }], at: ['0', 'h + 0.4', 'd / 2 - 0.675'], size: [0.45, 'd * 0.34 + 0.9', 1.35], turn: 0 }, { put: [{ part: 'chimney', of: 'brick', cap: 'trim', pots: 3 }], at: ['w - 0.45', 'h + 0.4', 'd / 2 - 0.5625'], size: [0.45, 'd * 0.34 + 0.7', 1.125] }, { group: 'Rain pipe' }, { put: [{ part: 'pipe', of: 'iron' }], at: [0.05, 0, 'd + 0.02'], size: [0.12, 'h - 0.1', 0.12] },
      { mark: 'eave', out: 0.3 }, { put: [{ mark: 'lamp', strength: 5, range: 6 }], at: ['w * 0.6', 'base + 2', 'd - 1.2'], size: [0.1, 0.1, 0.1] },
    ],
    Brick: [{ part: 'brick', of: 'brick' }],
    Front: [{ solid: true }, { split: 'y', into: [['g1', 'Ground'], ['~1', 'Above']] }, { when: 'S > 1', do: [{ put: [{ part: 'mould', of: 'trim', form: 'string' }], at: [0, 'g1 - 0.15', 'd'], size: ['w', 0.15, 0.07] }] }],
    Ground: [{ split: 'x', into: [['~1', 'Brick'], [1.0125, 'DoorCol'], ['*', [['~1', 'Brick'], ['ww', 'GroundWin']]], ['~1', 'Brick']] }],
    First: [{ set: { sill: 0.675, tall: 1.8, rows: 3 } }, { as: 'Storey' }], Second: [{ set: { sill: 0.75, tall: 1.5, rows: 2 } }, { as: 'Storey' }], Third: [{ set: { sill: 0.75, tall: 1.2, rows: 2 } }, { as: 'Storey' }],
    Storey: [{ split: 'x', into: [['*', [['~1', 'Brick'], ['ww', 'WinCol']]], ['~1', 'Brick']] }], GroundWin: [{ set: { sill: 0.825, tall: 1.8, rows: 3 } }, { as: 'WinCol' }],
    WinCol: [{ split: 'y', into: [['sill', 'Brick'], ['tall', 'Win'], [0.3, 'FlatArch'], ['~1', 'Brick']] }], Win: [{ part: 'window', of: 'frame', style: 'sash', cols: 3, rows: 'rows', deep: 0.1125, sill: 'trim', ledge: 0.06, reveal: 'brick', lit: 'chance(lit * 0.55) * rand(0.5, 1)', curtain: 'chance(0.6) * rand(0.3, 1)' }], FlatArch: [{ part: 'arch', of: 'brick', rise: 0, deep: 0.3, key: 'trim', keystone: 'chance(0.5)', wedge: 0.075, fill: 'brick' }],
    DoorCol: [
      { split: 'y', into: [[2.1, 'Door'], [0.075, 'Transom'], [0.45, 'Light'], [0.3, 'FlatArch'], ['~1', 'Brick']] }, { put: 'FrontSteps', at: ['-0.12', '0 - base', 'd'], size: ['w + 0.24', 'base', 0.9] },
      // a hood on brackets over the door
      { put: [{ part: 'mould', of: 'trim', form: 'cap' }], at: ['-0.24', 2.92, 'd'], size: ['w + 0.48', 0.16, 0.34] }, { put: [{ part: 'block', of: 'trim', bevel: 0.02 }], at: ['-0.18', 2.66, 'd'], size: [0.13, 0.26, 0.24] }, { put: [{ part: 'block', of: 'trim', bevel: 0.02 }], at: ['w + 0.05', 2.66, 'd'], size: [0.13, 0.26, 0.24] }, { put: [{ part: 'lantern', style: 'wall', of: 'iron', lit: 'lit' }], at: ['w + 0.32', 1.75, 'd'], size: [0.18, 0.34, 0.2] },
    ],
    Door: [{ put: [{ part: 'reveal', of: 'brick', drawn: true }], size: ['w', 'h + 0.525', 'd'] }, { put: [{ part: 'door', style: 'panel', of: 'door', leaves: 1, open: 0 }], at: [0, 0, 0.12], size: ['w', 'h', 0.06] }, { put: [{ part: 'block', of: 'trim' }], at: [0, '-0.03', 0.06], size: ['w', 0.05, 'd + 0.02'] }, { put: [{ mark: 'door', to: 'street' }], at: [0, 0, 'd + 1.1'], size: ['w', 2, 0.02] }, { put: [{ mark: 'touch' }], at: ['w * 0.85', 1, 'd * 0.6'], size: [0.04, 0.04, 0.04] }], Transom: [{ put: [{ part: 'sill', of: 'frame' }], at: [0, 0, 0.1], size: ['w', 'h', 0.12] }], Light: [{ part: 'window', of: 'frame', style: 'fixed', cols: 4, rows: 1, deep: 0.1125, reveal: 'brick', ledge: 0, lit: 'lit * 0.8' }],
    FrontSteps: [{ set: { g: 'min(ground, 0)' } }, { put: [{ part: 'steps', of: 'trim', count: 'max(3, round((base - g) / 0.175))' }], at: [0, 'g', 0], size: ['w', 'h - g', 'd - g'] }, { put: [{ turn: 90 }, { part: 'railing', style: 'iron', of: 'iron', every: 0.9 }], at: ['-0.08', 'base', 0.02], size: [0.05, 0.9, 0.5] }, { put: [{ turn: 90 }, { part: 'railing', style: 'iron', of: 'iron', every: 0.9 }], at: ['w + 0.03', 'base', 0.02], size: [0.05, 0.9, 0.5] }],
    Above: [{ when: 'h > 7.5', do: [{ split: 'y', into: [[3, 'First'], [2.7, 'Second'], [2.4, 'Third']] }] }, { when: 'h > 5 && h < 7.5', do: [{ split: 'y', into: [[3, 'First'], ['~1', 'Second']] }] }, { when: 'h > 1 && h < 5', do: 'First' }],
    Rear: [{ solid: true }, { split: 'y', into: [['g1', 'RearGround'], ['~1', 'Above']] }], RearGround: [{ split: 'x', into: [['~1', 'Brick'], [1.0125, 'BackDoor'], ['*', [['~1', 'Brick'], ['ww', 'GroundWin']]], ['~1', 'Brick']] }], BackDoor: [{ split: 'y', into: [[2.1, 'PlainDoor'], [0.3, 'FlatArch'], ['~1', 'Brick']] }, { put: 'BackSteps', at: [0, '0 - base', 'd'], size: ['w', 'base', 0.8] }], PlainDoor: [{ part: 'reveal', of: 'brick', drawn: true }, { put: [{ part: 'door', style: 'ledged', of: 'door', leaves: 1, open: 0 }], at: [0, 0, 0.12], size: ['w', 'h', 0.06] }, { put: [{ mark: 'door', to: 'garden' }], at: [0, 0, 'd + 1.1'], size: ['w', 2, 0.02] }], BackSteps: [{ set: { g: 'min(ground, 0)' } }, { put: [{ part: 'steps', of: 'trim', count: 'max(3, round((base - g) / 0.175))' }], at: [0, 'g', 0], size: ['w', 'h - g', 'd - g'] }],
    // the wall two houses share is blind; a free one has a window here and there
    Party: [{ solid: true }, { when: 'near < 2.4 || S < 2', do: 'Brick', else: [{ split: 'y', into: [['g1', 'Brick'], ['*', [['~2.8', 'SideStorey']]]] }] }], SideStorey: [{ set: { sill: 0.75, tall: 1.5, rows: 2 } }, { split: 'x', into: [['~1.6', 'Brick'], ['ww', 'WinCol'], ['~1', 'Brick']] }],
  },
});

// ------------------------------------------------------------------------------------------------ the harbour shed
HOUSES.shed = set('shed', {
  name: 'Harbour shed', about: 'A long shed of lapped boards, tarred or red, with great doors in its gable, a loft hatch and a beam to hoist by, under sheets of iron.',
  settings: { width: num('Width', 7.2, 4.8, 12, 0.3), depth: num('Depth', 11.4, 6, 24, 0.6), height: num('Eaves', 3.4, 2.6, 5, 0.1) },
  manners: { red: { ...OLD, label: 'Red boards', boards: 'paint #8c3b2b', trim: 'paint #e3ddcf', roof: 'metal #7b7f80', door: 'paint #7d3427', base: 'stone #85827a' }, tar: { ...OLD, label: 'Tarred', boards: 'char #2e2b28', trim: 'paint #d8d2c4', roof: 'metal #6d5648', door: 'char #37322d', base: 'stone #7d7a72' }, grey: { ...OLD, label: 'Silver boards', boards: 'wood #837a6c', trim: 'wood #6f675b', roof: 'metal #6f7a78', door: 'wood #6b6255', base: 'stone #7f7b71' }, blue: { ...OLD, label: 'Faded blue', boards: 'paint #5d7480', trim: 'paint #dfe0d8', roof: 'metal #80746a', door: 'paint #4d626d', base: 'stone #85827a' } },
  vars: { t: 0.16, base: 0.3, W: 'width', D: 'depth', H: 'height + base' }, lot: ['W', 'H', 'D'], start: 'Lot',
  rules: {
    Lot: [
      { group: 'Foundation' }, { put: [{ set: { g: 'min(ground, 0)' } }, { put: [{ part: 'block', of: 'base', course: 0.22, long: 0.6 }, { solid: true }], at: ['-0.05', 'g - 0.15', '-0.05'], size: ['w + 0.1', 'h + 0.15 - g', 'd + 0.1'] }], size: ['w', 'base', 'd'] },
      { group: 'Harbour front' }, { put: 'Front', at: [0, 'base', 'd - t'], size: ['w', 'h - base', 't'] }, { group: 'Back' }, { put: [{ turn: 180 }, { as: 'Back' }], at: [0, 'base', 0], size: ['w', 'h - base', 't'] }, { group: 'Sides' }, { put: [{ turn: -90 }, { as: 'Side' }], at: [0, 'base', 't'], size: ['t', 'h - base', 'd - 2 * t'] }, { put: [{ turn: 90 }, { as: 'Side' }], at: ['w - t', 'base', 't'], size: ['t', 'h - base', 'd - 2 * t'] },
      { group: 'Corner boards' }, { put: 'Corner', at: ['-0.04', 'base', 'd - 0.12'], size: [0.16, 'h - base', 0.16] }, { put: 'Corner', at: ['w - 0.12', 'base', 'd - 0.12'], size: [0.16, 'h - base', 0.16] }, { put: 'Corner', at: ['-0.04', 'base', '-0.04'], size: [0.16, 'h - base', 0.16] }, { put: 'Corner', at: ['w - 0.12', 'base', '-0.04'], size: [0.16, 'h - base', 0.16] },
      { group: 'Roof' }, { put: [{ turn: 90 }, { part: 'roof', form: 'gable', cover: 'iron', pitch: 33, over: 0.34, verge: 0.32, of: 'roof', wood: 'floor', wall: 'boards', ridge: 'roof', gable: 'boards', crest: 'cap', big: 0.4, barge: 0.18, rafters: true, gutter: 1 }], at: [0, 'h', 0], size: ['w', 'w * 0.4', 'd'] },
      { group: 'Loft' }, { put: 'Loft', at: ['w / 2 - 0.6', 'h - 0.1', 'd'], size: [1.2, 1.35, 0.1] }, { group: 'Hoist' }, { put: [{ part: 'sill', of: 'trim', bevel: 0.012 }], at: ['w / 2 - 0.09', 'h + w * 0.325 - 0.62', 'd - 0.4'], size: [0.18, 0.2, 1.5] }, { put: [{ part: 'pulley', rope: 1.6, load: 'hook', hang: 0.08 }], at: ['w / 2 - 0.13', 'h + w * 0.325 - 0.94', 'd + 0.78'], size: [0.26, 0.26, 0.1] },
      { group: 'Inside' }, { put: [{ part: 'floor', of: 'floor', wide: 0.24 }], at: ['t', 'base - 0.03', 't'], size: ['w - 2 * t', 0.05, 'd - 2 * t'] }, { put: 'Stock', at: ['t + 0.2', 'base + 0.02', 't + 0.2'], size: ['w - 2 * t - 0.4', 2, 2.4] }, { put: [{ mark: 'lamp', strength: 7, range: 9 }], at: ['w / 2', 'h - 0.6', 'd - 2'], size: [0.1, 0.1, 0.1] }, { mark: 'eave', out: 0.35 },
    ],
    Corner: [{ part: 'post', of: 'trim', bevel: 0.006 }], Clad: [{ part: 'boards', of: 'boards', run: 'across', lap: true, wide: 0.2 }], Trim: [{ put: [{ part: 'sill', of: 'trim' }], at: [0, 0, '0.03'], size: ['w', 'h', 'd'] }],
    // (the frame stands round every opening, a little proud of the boards)
    Framed: [{ put: 'Bar', at: ['-0.1', '-0.1', 'd - 0.04'], size: ['w + 0.2', 0.1, 0.09] }, { put: 'Bar', at: ['-0.1', 'h', 'd - 0.04'], size: ['w + 0.2', 0.12, 0.1] }, { put: 'Bar', at: ['-0.1', 0, 'd - 0.04'], size: [0.1, 'h', 0.09] }, { put: 'Bar', at: ['w', 0, 'd - 0.04'], size: [0.1, 'h', 0.09] }], Bar: [{ part: 'sill', of: 'trim' }],
    Front: [{ split: 'x', into: [['~1', 'Cheek'], ['min(3.2, w * 0.5)', 'GreatDoor'], ['~1', 'Cheek']] }], Cheek: [{ solid: true }, { when: 'w > 1.7', do: [{ split: 'x', into: [['~1', 'Clad'], [0.75, 'WinBay'], ['~1', 'Clad']] }], else: 'Clad' }],
    GreatDoor: [{ split: 'y', into: [['min(2.7, h - 0.35)', 'Leaves'], ['~1', 'Clad']] }], Leaves: [{ as: 'Framed' }, { put: [{ part: 'door', style: 'ledged', of: 'door', leaves: 2, open: 'pick(0.94, 1, 0.55)', swing: 170 }], at: [0, 0, 'd'], size: ['w', 'h', 0.07] }, { put: [{ mark: 'door', to: 'quay' }], at: [0.3, 0, 'd + 1.2'], size: ['w - 0.6', 2, 0.02] }, { put: [{ mark: 'touch' }], at: ['w * 0.48', 1, 'd'], size: [0.04, 0.04, 0.04] }, { put: 'Ramp', at: [0, '0 - base', 'd + 0.03'], size: ['w', 'base', 1.1] }],
    Ramp: [{ set: { g: 'min(ground, 0)' } }, { put: [{ part: 'steps', of: 'base', count: 'max(2, round((base - g) / 0.16))' }], at: [0, 'g', 0], size: ['w', 'h - g', 'd'] }],
    WinBay: [{ split: 'y', into: [[1.05, 'Clad'], [0.95, 'Light'], ['~1', 'Clad']] }], Light: [{ as: 'Framed' }, { part: 'window', of: 'trim', style: 'fixed', cols: 2, rows: 2, deep: 0.05, reveal: 'trim', sill: 'trim', ledge: 0, lit: 'chance(lit * 0.7) * 0.8' }],
    Side: [{ solid: true }, { split: 'x', into: [['~1.6', 'Clad'], ['*', [[0.75, 'WinBay'], ['~2.4', 'Clad']]]] }], Back: [{ solid: true }, { split: 'x', into: [['~1', 'Clad'], [0.98, 'SmallDoor'], ['~1.6', 'Clad']] }], SmallDoor: [{ split: 'y', into: [[2.05, 'Plank'], ['~1', 'Clad']] }], Plank: [{ as: 'Framed' }, { put: [{ part: 'door', style: 'ledged', of: 'door', leaves: 1, open: 0 }], at: [0, 0, 'd - 0.09'], size: ['w', 'h', 0.06] }, { put: [{ mark: 'door', to: 'yard' }], at: [0, 0, 'd + 0.8'], size: ['w', 2, 0.02] }, { put: 'Ramp', at: [0, '0 - base', 'd + 0.03'], size: ['w', 'base', 0.6] }],
    Loft: [{ as: 'Framed' }, { put: [{ part: 'door', style: 'ledged', of: 'door', leaves: 2, open: 'pick(0, 0, 0.8)' }], at: [0, 0, 0.0], size: ['w', 'h', 0.06] }],
    Stock: [{ split: 'x', into: [['*', [['~1.1', 'Pile']]]] }], Pile: [{ choose: [[3, 'Crates'], [2, 'Casks'], [1, null]] }], Crates: [{ put: 'Crate', at: [0.05, 0, 0.1], size: [0.85, 0.6, 0.7] }, { when: 'chance(0.6)', do: [{ put: 'Crate', at: [0.15, 0.6, 0.15], size: [0.6, 0.45, 0.55] }] }], Crate: [{ part: 'boards', of: 'wood #8a7252', run: 'across', wide: 0.15 }, { solid: true }], Casks: [{ put: [{ part: 'bucket', of: 'wood #7d6143' }], at: [0.05, 0, 0.1], size: [0.62, 0.85, 0.62] }, { put: [{ part: 'bucket', of: 'wood #74593d' }], at: [0.3, 0, 0.8], size: [0.62, 0.85, 0.62] }],
  },
});

// ------------------------------------------------------------------------------------------------ the stone cottage
HOUSES.cottage = set('cottage', {
  name: 'Stone cottage', about: 'Thick walls of field stone with dressed corners, small deep windows, a ledged door, slates or thatch and a stack at the gable.',
  settings: { width: num('Width', 7.6, 5.4, 12, 0.2), depth: num('Depth', 4.9, 4, 6.6, 0.1), storeys: int('Storeys', 1, 1, 2) },
  manners: { slate: { ...OLD, label: 'Grey stone and slate', stonewall: 'stone #8f8b7e', quoin: 'stone #a39c8b', mortar: 'plaster #a59e8c', roof: 'slate #5c636b', cover: 'slate', frame: 'paint #dcd8cc', door: 'paint #3f5f63' }, thatch: { ...OLD, label: 'Warm stone and thatch', stonewall: 'stone #a8936c', quoin: 'stone #b8a47e', mortar: 'plaster #b8a57f', roof: 'thatch #94815a', cover: 'thatch', frame: 'wood #6d5a45', door: 'wood #6a5138' }, white: { ...OLD, label: 'Limewashed', stonewall: 'plaster #e6e1d5', quoin: 'plaster #dfd9cb', mortar: 'plaster #e0dbce', roof: 'slate #5f666d', cover: 'slate', frame: 'paint #4b6f7a', door: 'paint #4b6f7a' } },
  vars: { t: 0.46, base: 0.15, W: 'width', D: 'depth', g1: 2.5, H: 'base + g1 + (storeys > 1 ? 2.1 : 0)' }, lot: ['W', 'H', 'D'], flip: 'chance(0.5)', start: 'Lot',
  rules: {
    Lot: [
      { group: 'Foundation' }, { put: [{ set: { g: 'min(ground, 0)' } }, { put: [{ part: 'rubble', of: 'quoin', mortar: 'mortar', unit: 0.32 }, { solid: true }], at: ['-0.07', 'g - 0.15', '-0.07'], size: ['w + 0.14', 'h + 0.15 - g', 'd + 0.14'] }, { put: [{ turn: 180 }, { part: 'rubble', of: 'quoin', mortar: 'mortar', unit: 0.32 }], at: ['-0.07', 'g - 0.15', '-0.07'], size: ['w + 0.14', 'h + 0.15 - g', 'd + 0.14'] }, { put: [{ turn: 90 }, { part: 'rubble', of: 'quoin', mortar: 'mortar', unit: 0.32 }], at: ['-0.07', 'g - 0.15', '-0.07'], size: ['w + 0.14', 'h + 0.15 - g', 'd + 0.14'] }, { put: [{ turn: -90 }, { part: 'rubble', of: 'quoin', mortar: 'mortar', unit: 0.32 }], at: ['-0.07', 'g - 0.15', '-0.07'], size: ['w + 0.14', 'h + 0.15 - g', 'd + 0.14'] }], size: ['w', 'base', 'd'] },
      { group: 'Front' }, { put: 'Front', at: [0.2, 'base', 'd - t'], size: ['w - 0.4', 'h - base', 't'] }, { group: 'Back' }, { put: [{ turn: 180 }, { as: 'Back' }], at: [0.2, 'base', 0], size: ['w - 0.4', 'h - base', 't'] }, { group: 'Gable walls' }, { put: [{ turn: -90 }, { as: 'End' }], at: [0, 'base', 0.2], size: ['t', 'h - base', 'd - 0.4'] }, { put: [{ turn: 90 }, { as: 'End' }], at: ['w - t', 'base', 0.2], size: ['t', 'h - base', 'd - 0.4'] },
      { group: 'Corner stones' }, { put: 'Quoins', at: ['-0.02', 'base', 'd - 0.44'], size: [0.46, 'h - base', 0.46] }, { put: 'Quoins', at: ['w - 0.44', 'base', 'd - 0.44'], size: [0.46, 'h - base', 0.46] }, { put: 'Quoins', at: ['-0.02', 'base', '-0.02'], size: [0.46, 'h - base', 0.46] }, { put: 'Quoins', at: ['w - 0.44', 'base', '-0.02'], size: [0.46, 'h - base', 0.46] },
      { group: 'Roof' }, { when: 'manner == \'thatch\'', do: [{ put: [{ part: 'roof', form: 'gable', cover: 'thatch', pitch: 47, over: 0.42, verge: 0.24, of: 'roof', wood: 'beam', wall: 'stonewall', gable: 'stone', mortar: 'mortar', thick: 0.36, sag: 0.05 }], at: [0, 'h', 0], size: ['w', 3, 'd'] }], else: [{ put: [{ part: 'roof', form: 'gable', cover: 'slate', pitch: 41, over: 0.24, verge: 0.06, of: 'roof', wood: 'beam', wall: 'stonewall', ridge: 'tile #6d6a63', gable: 'stone', mortar: 'mortar', crest: 'cap', big: 0.45, sag: 0.03, rafters: false }], at: [0, 'h', 0], size: ['w', 3, 'd'] }] },
      { group: 'Chimney' }, { put: [{ part: 'chimney', of: 'quoin', style: 'rubble', cap: 'quoin', pots: 2 }], at: [0.12, 'h + 0.4', 'd / 2 - 0.5'], size: [0.62, 'd * 0.44 + 0.75', 1] }, { group: 'Inside' }, { put: [{ part: 'floor', of: 'stone', wide: 0.45 }], at: ['t', 'base - 0.03', 't'], size: ['w - 2 * t', 0.05, 'd - 2 * t'] }, { put: [{ mark: 'lamp', strength: 6, range: 7 }], at: ['w / 2', 'base + 1.8', 'd / 2'], size: [0.1, 0.1, 0.1] }, { mark: 'eave', out: 0.3 },
    ],
    // stones of the corner lie long one way and then the other
    Quoins: [{ split: 'y', into: [['*', [['~0.26', 'Quoin']]]] }], Quoin: [{ set: { a: 'i % 2 == 0 ? 0 : 0.17' } }, { put: [{ part: 'block', of: 'quoin', bevel: 0.022 }], at: ['0', 0.004, '0'], size: ['w', 'h - 0.008', 'd'] }],
    Stone: [{ part: 'rubble', of: 'stonewall', mortar: 'mortar', unit: 0.25, two: true }], Lintel: [{ part: 'block', of: 'quoin', bevel: 0.02 }],
    Front: [{ when: 'storeys > 1', do: [{ split: 'y', into: [['g1', 'FrontLow'], ['~1', 'FrontHigh']] }], else: 'FrontLow' }], FrontLow: [{ split: 'x', into: [['~0.8', 'Wall'], [1.0, 'WinCol'], ['~1', 'Wall'], [0.98, 'DoorCol'], ['~1', 'Wall'], ['*', [[1.0, 'WinCol'], ['~0.8', 'Wall']]]] }], FrontHigh: [{ solid: true }, { split: 'x', into: [['~0.8', 'Stone'], [0.84, 'SmallCol'], ['~1.6', 'Stone'], [0.84, 'SmallCol'], ['~0.8', 'Stone']] }], Wall: [{ solid: true }, { as: 'Stone' }],
    WinCol: [{ solid: true }, { split: 'y', into: [[0.82, 'Stone'], [1.0, 'Win'], [0.2, 'Lintel'], ['~1', 'Stone']] }], SmallCol: [{ split: 'y', into: [[0.52, 'Stone'], [0.86, 'Win'], [0.17, 'Lintel'], ['~1', 'Stone']] }], Win: [{ part: 'window', of: 'frame', style: 'casement', cols: 2, rows: 3, deep: 0.16, sill: 'quoin', ledge: 0.06, reveal: 'mortar', lit: 'chance(lit) * rand(0.6, 1)', curtain: 'chance(0.5) * rand(0.2, 0.6)' }],
    DoorCol: [{ split: 'y', into: [[2.0, 'Door'], [0.22, 'Lintel'], ['~1', 'Stone']] }], Door: [{ part: 'reveal', of: 'mortar' }, { put: [{ part: 'door', style: 'ledged', of: 'door', leaves: 1, open: 'pick(0, 0, 0.7)', side: 'left' }], at: [0.03, 0, 'd * 0.45'], size: ['w - 0.06', 'h', 0.06] }, { put: [{ solid: true }], at: [0, 0, 'd * 0.4'], size: ['w', 'h', 0.1] }, { put: [{ part: 'flatstone', of: 'quoin' }], at: ['-0.12', '-0.21', 'd + 0.02'], size: ['w + 0.24', 0.2, 0.62] }, { put: [{ mark: 'door', to: 'garden' }], at: [0, 0, 'd + 0.7'], size: ['w', 2, 0.02] }, { put: [{ mark: 'touch' }], at: ['w * 0.85', 1, 'd * 0.6'], size: [0.04, 0.04, 0.04] }],
    Back: [{ solid: true }, { split: 'x', into: [['~1.4', 'Stone'], [0.84, 'BackWin'], ['~1', 'Stone']] }], BackWin: [{ split: 'y', into: [[1.0, 'Stone'], [0.8, 'Win'], [0.18, 'Lintel'], ['~1', 'Stone']] }], End: [{ solid: true }, { as: 'Stone' }],
  },
});

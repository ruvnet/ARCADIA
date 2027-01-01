// Models to start from, and to show what the format can say. Each is an ordinary document (model.js): open one in the store,
// change it, build it. They are written small here (only what differs from the defaults) and made whole when this file loads.
//
//   import { SAMPLES, sample } from './samples.js';
//   const doc = sample('mug');                 // a fresh copy, safe to edit
//   humanoidFor(rig)                           // the character again, laid out on another build of the skeleton (figure/rig.js: makeRig)
import { SCHEMA, repairModel, clone } from './model.js';

const model = (name, settings, shapes) => repairModel({ schema: SCHEMA, name, settings, shapes: shapes.map((s, i) => ({ ...s, id: s.id || 's' + (i + 1) })) }).doc;
const S = (kind, name, p, rest = {}) => ({ kind, name, p, ...rest });
const WOOD = '#9a6638', DARKWOOD = '#6e4424', STEEL = '#8d949c', GOLD = '#d9a93a', IRON = '#4a4f57';

const mug = () => model('Mug', { detail: 0.0025, density: 2300 }, [
  S('cylinder', 'Body', { radius: 0.042, height: 0.095, round: 0.007 }, { pos: [0, 0.0475, 0], color: '#2f6f8f', finish: 'gloss' }),
  S('torus', 'Handle', { radius: 0.027, tube: 0.0065 }, { pos: [0.049, 0.048, 0], rot: [90, 0, 0], scale: [1, 1.18, 1], blend: 0.006, color: '#2f6f8f', finish: 'gloss' }),
  S('cylinder', 'Band', { radius: 0.06, height: 0.012 }, { pos: [0, 0.071, 0], op: 'paint', color: '#f1e9d8', finish: 'gloss' }),
  S('cylinder', 'Inside', { radius: 0.0365, height: 0.095, round: 0.006 }, { pos: [0, 0.0555, 0], op: 'cut', blend: 0.0025, color: '#f4efe4', finish: 'gloss' }),
]);

const crate = () => model('Wooden crate', { detail: 0.0075, density: 420 }, [
  S('box', 'Planks', { size: [0.6, 0.6, 0.6] }, { pos: [0, 0.3, 0], color: DARKWOOD, finish: 'wood' }),
  S('box', 'Side panel', { size: [0.44, 0.44, 0.04] }, { pos: [0, 0.3, 0.3], op: 'cut', color: '#b9864c', finish: 'wood', mods: { radial: { count: 4, axis: 'y' } } }),
  S('box', 'Top and bottom panel', { size: [0.44, 0.04, 0.44] }, { pos: [0, 0.6, 0], op: 'cut', color: '#b9864c', finish: 'wood', mods: { repeat: { count: 2, axis: 'y', spacing: -0.6 } } }),
  S('box', 'Plank lines', { size: [0.014, 0.44, 0.7] }, { pos: [-0.11, 0.3, 0], op: 'paint', color: '#7a5230', finish: 'wood', mods: { repeat: { count: 3, axis: 'x', spacing: 0.11 }, radial: { count: 2, axis: 'y', angle: 90 } } }),
  S('box', 'Brace', { size: [0.07, 0.6, 0.036] }, { pos: [0, 0.3, 0.298], rot: [0, 0, 45], color: WOOD, finish: 'wood', mods: { radial: { count: 4, axis: 'y' } } }),
  S('box', 'Corner', { size: [0.1, 0.1, 0.1], round: 0.006 }, { pos: [0.258, 0.042, 0.258], color: IRON, finish: 'metal', mods: { radial: { count: 4, axis: 'y' }, repeat: { count: 2, axis: 'y', spacing: 0.516 } } }),
  S('ball', 'Rivet', { radius: 0.011 }, { pos: [0.272, 0.042, 0.311], color: '#aab0b7', finish: 'metal', mods: { radial: { count: 4, axis: 'y' }, repeat: { count: 2, axis: 'y', spacing: 0.516 } } }),
  S('ball', 'Rivet', { radius: 0.011 }, { pos: [0.311, 0.042, 0.272], color: '#aab0b7', finish: 'metal', mods: { radial: { count: 4, axis: 'y' }, repeat: { count: 2, axis: 'y', spacing: 0.516 } } }),
]);

const sword = () => model('Sword', { detail: 0.004, density: 7800 }, [
  S('extrude', 'Blade', { points: [[-0.028, 0], [0.028, 0], [0.026, 0.56], [0.014, 0.7], [0, 0.76], [-0.014, 0.7], [-0.026, 0.56]], depth: 0.012, bevel: 0.0058 }, { pos: [0, 0.626, 0], color: '#c9d1d9', finish: 'metal', rough: 0.22 }),
  S('box', 'Fuller', { size: [0.012, 0.5, 0.03] }, { pos: [0, 0.536, 0], op: 'cut', blend: 0.004, color: '#aab3bd', finish: 'metal', rough: 0.3 }),
  S('box', 'Guard', { size: [0.03, 0.24, 0.042], round: 0.011 }, { pos: [0, 0.238, 0], rot: [0, 0, 90], color: GOLD, finish: 'metal', mods: { bend: 44 } }),
  S('cylinder', 'Grip', { radius: 0.0145, height: 0.17 }, { pos: [0, 0.141, 0], scale: [1, 1, 1.25], color: '#5a3320', finish: 'fabric' }),
  S('torus', 'Wrap', { radius: 0.0155, tube: 0.0042 }, { pos: [0, 0.081, 0], scale: [1, 1, 1.25], color: '#3d2114', finish: 'fabric', mods: { repeat: { count: 5, axis: 'y', spacing: 0.03 } } }),
  S('ball', 'Pommel', { radius: 0.03 }, { pos: [0, 0.026, 0], scale: [1, 0.85, 0.8], color: GOLD, finish: 'metal' }),
  S('ball', 'Gem', { radius: 0.012 }, { pos: [0, 0.238, 0.019], color: '#c0263a', finish: 'gloss', glow: 0.25, mods: { repeat: { count: 2, axis: 'z', spacing: -0.038 } } }),
]);

const rocket = () => model('Rocket', { detail: 0.0125, density: 300 }, [
  S('lathe', 'Hull', { points: [[0.13, 0.0], [0.2, 0.18], [0.215, 0.42], [0.19, 0.68], [0.12, 0.9], [0.03, 1.04], [0, 1.06]], smooth: true }, { pos: [0, 0.71, 0], color: '#eef0f2', finish: 'gloss' }),
  S('ball', 'Nose paint', { radius: 0.3 }, { pos: [0, 1.32, 0], op: 'paint', color: '#d63a2f', finish: 'gloss' }),
  S('cylinder', 'Stripe', { radius: 0.4, height: 0.05 }, { pos: [0, 0.4, 0], op: 'paint', color: '#d63a2f', finish: 'gloss' }),
  S('extrude', 'Fin', { points: [[0, 0], [0.24, -0.2], [0.24, -0.04], [0.06, 0.34], [0, 0.4]], depth: 0.03, round: 0.012 }, { pos: [0.3, 0.3, 0], color: '#d63a2f', finish: 'gloss', mods: { radial: { count: 3, axis: 'y' } } }),
  S('cone', 'Nozzle', { radius: 0.15, top: 0.1, height: 0.14 }, { pos: [0, 0.12, 0], color: '#3b4048', finish: 'metal' }),
  S('cone', 'Nozzle bore', { radius: 0.125, top: 0.07, height: 0.14 }, { pos: [0, 0.1, 0], op: 'cut', color: '#f08a2c', finish: 'glow', glow: 0.9 }),
  S('torus', 'Porthole rim', { radius: 0.075, tube: 0.018 }, { pos: [0, 0.82, 0.196], rot: [90, 0, 0], color: '#aeb6bf', finish: 'metal' }),
  S('ball', 'Porthole glass', { radius: 0.073 }, { pos: [0, 0.82, 0.19], op: 'paint', color: '#5fb6e6', finish: 'glass' }),
]);

const mushroomHouse = () => model('Mushroom house', { detail: 0.014, density: 500 }, [
  S('lathe', 'Stem', { points: [[0.34, 0], [0.3, 0.18], [0.24, 0.42], [0.25, 0.62]], smooth: true }, { pos: [0, 0.31, 0], color: '#efe4cf', finish: 'matte' }),
  S('lathe', 'Cap', { points: [[0.0, 0.0], [0.42, 0.0], [0.6, 0.06], [0.58, 0.22], [0.4, 0.42], [0.18, 0.54], [0, 0.57]], smooth: true }, { pos: [0, 0.82, 0], color: '#c83a32', finish: 'gloss', rough: 0.45 }),
  S('cylinder', 'Gills', { radius: 0.5, height: 0.07 }, { pos: [0, 0.545, 0], blend: 0.03, color: '#f3e7cf', finish: 'matte' }),
  S('ball', 'Spot', { radius: 0.085 }, { pos: [0.3, 0.9, 0.36], op: 'paint', color: '#fbf6ea', finish: 'gloss' }),
  S('ball', 'Spot', { radius: 0.07 }, { pos: [-0.36, 0.86, 0.34], op: 'paint', color: '#fbf6ea', finish: 'gloss' }),
  S('ball', 'Spot', { radius: 0.1 }, { pos: [0.02, 1.07, 0.2], op: 'paint', color: '#fbf6ea', finish: 'gloss' }),
  S('ball', 'Spot', { radius: 0.075 }, { pos: [0.5, 0.82, -0.08], op: 'paint', color: '#fbf6ea', finish: 'gloss' }),
  S('ball', 'Spot', { radius: 0.08 }, { pos: [-0.2, 1.0, -0.3], op: 'paint', color: '#fbf6ea', finish: 'gloss' }),
  S('ball', 'Spot', { radius: 0.06 }, { pos: [-0.5, 0.8, -0.1], op: 'paint', color: '#fbf6ea', finish: 'gloss' }),
  S('extrude', 'Door', { points: [[-0.1, 0], [0.1, 0], [0.1, 0.22], [0.07, 0.3], [0, 0.34], [-0.07, 0.3], [-0.1, 0.22]], depth: 0.08, round: 0.01 }, { pos: [0, 0.17, 0.31], color: '#7a4a26', finish: 'wood' }),
  S('ball', 'Door knob', { radius: 0.018 }, { pos: [0.06, 0.16, 0.355], color: GOLD, finish: 'metal' }),
  S('torus', 'Window frame', { radius: 0.07, tube: 0.018 }, { pos: [0.235, 0.34, 0.14], rot: [90, 58, 0], color: '#7a4a26', finish: 'wood' }),
  S('ball', 'Window light', { radius: 0.068 }, { pos: [0.225, 0.34, 0.134], op: 'paint', color: '#ffd76a', finish: 'glow', glow: 0.8 }),
  S('cylinder', 'Chimney', { radius: 0.05, height: 0.3, round: 0.01 }, { pos: [-0.26, 1.2, -0.05], rot: [0, 0, 8], color: '#8c8f94', finish: 'stone' }),
  S('cylinder', 'Chimney bore', { radius: 0.032, height: 0.1 }, { pos: [-0.28, 1.34, -0.05], rot: [0, 0, 8], op: 'cut', color: '#2a2b2e', finish: 'matte' }),
]);

const robot = () => model('Robot', { detail: 0.01, density: 900 }, [
  S('box', 'Body', { size: [0.34, 0.36, 0.24], round: 0.04 }, { pos: [0, 0.52, 0], color: '#5d8fb3', finish: 'metal', rough: 0.5 }),
  S('box', 'Chest panel', { size: [0.2, 0.16, 0.05], round: 0.012 }, { pos: [0, 0.56, 0.12], op: 'cut', color: '#2c3e50', finish: 'gloss' }),
  S('ball', 'Light', { radius: 0.02 }, { pos: [-0.055, 0.59, 0.1], color: '#4cd964', finish: 'glow', glow: 1, mods: { repeat: { count: 3, axis: 'x', spacing: 0.055 } } }),
  S('box', 'Gauge', { size: [0.15, 0.03, 0.02], round: 0.006 }, { pos: [0, 0.52, 0.1], color: '#f0b43c', finish: 'glow', glow: 0.6 }),
  S('cylinder', 'Neck', { radius: 0.05, height: 0.06 }, { pos: [0, 0.72, 0], color: '#3b4048', finish: 'metal' }),
  S('box', 'Head', { size: [0.3, 0.22, 0.22], round: 0.05 }, { pos: [0, 0.85, 0], color: '#6d9fc3', finish: 'metal', rough: 0.5 }),
  S('box', 'Visor', { size: [0.22, 0.09, 0.05], round: 0.02 }, { pos: [0, 0.86, 0.11], op: 'cut', color: '#1d2733', finish: 'gloss' }),
  S('ball', 'Eye', { radius: 0.026 }, { pos: [0.055, 0.86, 0.092], color: '#7ee8ff', finish: 'glow', glow: 1.2, mirror: 'x' }),
  S('tube', 'Antenna', { points: [[0, 0, 0], [0, 0.07, 0], [0.03, 0.12, 0]], radius: 0.008 }, { pos: [0.015, 1.02, 0], color: '#3b4048', finish: 'metal' }),
  S('ball', 'Antenna tip', { radius: 0.022 }, { pos: [0.03, 1.09, 0], color: '#ff5a4d', finish: 'glow', glow: 1 }),
  S('cylinder', 'Ear', { radius: 0.045, height: 0.04, round: 0.008 }, { pos: [0.165, 0.85, 0], rot: [0, 0, 90], color: '#3b4048', finish: 'metal', mirror: 'x' }),
  S('ball', 'Shoulder', { radius: 0.055 }, { pos: [0.205, 0.64, 0], color: '#3b4048', finish: 'metal', mirror: 'x' }),
  S('capsule', 'Arm', { radius: 0.035, height: 0.26 }, { pos: [0.235, 0.51, 0], rot: [0, 0, 8], color: '#5d8fb3', finish: 'metal', rough: 0.5, mirror: 'x' }),
  S('torus', 'Claw', { radius: 0.035, tube: 0.014 }, { pos: [0.255, 0.355, 0], rot: [90, 0, 0], color: '#3b4048', finish: 'metal', mirror: 'x' }),
  S('box', 'Claw gap', { size: [0.03, 0.06, 0.06] }, { pos: [0.258, 0.315, 0], op: 'cut', color: '#3b4048', finish: 'metal', mirror: 'x' }),
  S('box', 'Hips', { size: [0.26, 0.08, 0.18], round: 0.025 }, { pos: [0, 0.31, 0], color: '#3b4048', finish: 'metal' }),
  S('cylinder', 'Leg', { radius: 0.045, height: 0.2 }, { pos: [0.08, 0.19, 0], color: '#5d8fb3', finish: 'metal', rough: 0.5, mirror: 'x' }),
  S('box', 'Foot', { size: [0.12, 0.08, 0.2], round: 0.03 }, { pos: [0.08, 0.04, 0.025], color: '#3b4048', finish: 'metal', mirror: 'x' }),
]);

const chair = () => model('Chair', { detail: 0.01, density: 650, collider: 'auto' }, [
  S('box', 'Seat', { size: [0.44, 0.04, 0.42], round: 0.012 }, { pos: [0, 0.44, 0], color: WOOD, finish: 'wood' }),
  S('box', 'Front leg', { size: [0.045, 0.43, 0.045], round: 0.006 }, { pos: [0.185, 0.215, 0.175], color: WOOD, finish: 'wood', mirror: 'x', mods: { taper: -0.3 } }),
  S('box', 'Back post', { size: [0.045, 0.94, 0.045], round: 0.006 }, { pos: [0.185, 0.47, -0.185], rot: [-4, 0, 0], color: WOOD, finish: 'wood', mirror: 'x' }),
  S('box', 'Top rail', { size: [0.42, 0.09, 0.03], round: 0.012 }, { pos: [0, 0.875, -0.215], rot: [-4, 0, 0], color: WOOD, finish: 'wood' }),
  S('box', 'Slat', { size: [0.05, 0.36, 0.018], round: 0.006 }, { pos: [-0.1, 0.65, -0.2], rot: [-4, 0, 0], color: WOOD, finish: 'wood', mods: { repeat: { count: 3, axis: 'x', spacing: 0.1 } } }),
  S('box', 'Stretcher', { size: [0.36, 0.028, 0.022], round: 0.006 }, { pos: [0, 0.16, 0.175], color: WOOD, finish: 'wood', mods: { repeat: { count: 2, axis: 'z', spacing: -0.355 } } }),
  S('box', 'Side stretcher', { size: [0.022, 0.028, 0.34], round: 0.006 }, { pos: [0.185, 0.22, -0.005], color: WOOD, finish: 'wood', mirror: 'x' }),
  S('box', 'Cushion', { size: [0.4, 0.05, 0.38], round: 0.024 }, { pos: [0, 0.48, 0], color: '#b0413e', finish: 'fabric' }),
]);

const lowTable = () => model('Low table', { detail: 0.0125, density: 700 }, [
  S('box', 'Top', { size: [1.1, 0.05, 0.6], round: 0.02 }, { pos: [0, 0.375, 0], color: '#c49a6c', finish: 'wood' }),
  S('box', 'Apron', { size: [0.9, 0.06, 0.42] }, { pos: [0, 0.32, 0], color: '#a67c52', finish: 'wood' }),
  S('box', 'Apron hollow', { size: [0.86, 0.08, 0.38] }, { pos: [0, 0.305, 0], op: 'cut', color: '#a67c52', finish: 'wood' }),
  S('cone', 'Leg', { radius: 0.02, top: 0.034, height: 0.36 }, { pos: [0.46, 0.176, 0.22], rot: [7, 0, -9], color: '#3a2a1e', finish: 'wood', mirror: 'x' }),
  S('cone', 'Leg', { radius: 0.02, top: 0.034, height: 0.36 }, { pos: [0.46, 0.176, -0.22], rot: [-7, 0, -9], color: '#3a2a1e', finish: 'wood', mirror: 'x' }),
  S('box', 'Shelf', { size: [0.8, 0.02, 0.34], round: 0.008 }, { pos: [0, 0.14, 0], color: '#c49a6c', finish: 'wood' }),
]);

const tree = () => model('Tree', { detail: 0.03, density: 500 }, [
  S('cone', 'Trunk', { radius: 0.2, top: 0.1, height: 1.5, round: 0.04 }, { pos: [0, 0.75, 0], color: '#6b4a2e', finish: 'wood', mods: { bend: 12 } }),
  S('cone', 'Root flare', { radius: 0.3, top: 0.12, height: 0.3 }, { pos: [0, 0.15, 0], blend: 0.12, color: '#6b4a2e', finish: 'wood' }),
  S('tube', 'Branch', { points: [[0, 0, 0], [0.25, 0.3, 0.05], [0.5, 0.42, 0.1]], radius: 0.07, end: 0.04 }, { pos: [0.32, 1.32, 0.05], blend: 0.06, color: '#6b4a2e', finish: 'wood' }),
  S('tube', 'Branch', { points: [[0, 0, 0], [-0.2, 0.3, -0.1], [-0.42, 0.5, -0.2]], radius: 0.07, end: 0.04 }, { pos: [-0.2, 1.2, -0.1], blend: 0.06, color: '#6b4a2e', finish: 'wood' }),
  S('ball', 'Crown', { radius: 0.62 }, { pos: [0.05, 2.25, 0], scale: [1.1, 0.9, 1.05], color: '#4f9a4a', finish: 'matte' }),
  S('ball', 'Crown', { radius: 0.48 }, { pos: [0.62, 1.95, 0.15], blend: 0.2, color: '#4f9a4a', finish: 'matte' }),
  S('ball', 'Crown', { radius: 0.46 }, { pos: [-0.55, 1.98, -0.2], blend: 0.2, color: '#458d42', finish: 'matte' }),
  S('ball', 'Crown', { radius: 0.4 }, { pos: [0.0, 1.95, 0.5], blend: 0.2, color: '#5aa652', finish: 'matte' }),
  S('ball', 'Crown', { radius: 0.4 }, { pos: [0.1, 2.0, -0.52], blend: 0.2, color: '#3f8540', finish: 'matte' }),
  S('ball', 'Crown top', { radius: 0.36 }, { pos: [-0.1, 2.72, 0.05], blend: 0.2, color: '#66b25a', finish: 'matte' }),
]);

const car = () => model('Car', { detail: 0.03, density: 180 }, [
  S('box', 'Body', { size: [1.56, 0.5, 3.5], round: 0.2 }, { pos: [0, 0.6, 0], color: '#d8452e', finish: 'gloss' }),
  S('box', 'Cabin', { size: [1.36, 0.52, 1.7], round: 0.22 }, { pos: [0, 1.03, -0.22], blend: 0.14, color: '#d8452e', finish: 'gloss', mods: { taper: 0.22 } }),
  S('box', 'Side windows', { size: [2, 0.25, 1.26], round: 0.06 }, { pos: [0, 1.1, -0.22], op: 'paint', color: '#1f2a36', finish: 'glass' }),
  S('box', 'Front and back windows', { size: [1.0, 0.26, 3], round: 0.06 }, { pos: [0, 1.1, -0.22], op: 'paint', color: '#1f2a36', finish: 'glass' }),
  S('cylinder', 'Wheel arch', { radius: 0.4, height: 0.5 }, { pos: [0.78, 0.36, 1.08], rot: [0, 0, 90], op: 'cut', color: '#26282c', finish: 'matte', mirror: 'x' }),
  S('cylinder', 'Wheel arch', { radius: 0.4, height: 0.5 }, { pos: [0.78, 0.36, -1.12], rot: [0, 0, 90], op: 'cut', color: '#26282c', finish: 'matte', mirror: 'x' }),
  S('cylinder', 'Wheel', { radius: 0.33, height: 0.24, round: 0.07 }, { pos: [0.7, 0.33, 1.08], rot: [0, 0, 90], color: '#1b1c1f', finish: 'rubber', mirror: 'x' }),
  S('cylinder', 'Wheel', { radius: 0.33, height: 0.24, round: 0.07 }, { pos: [0.7, 0.33, -1.12], rot: [0, 0, 90], color: '#1b1c1f', finish: 'rubber', mirror: 'x' }),
  S('cylinder', 'Hub', { radius: 0.17, height: 0.1, round: 0.03 }, { pos: [0.83, 0.33, 1.08], rot: [0, 0, 90], color: '#c9ced4', finish: 'metal', mirror: 'x' }),
  S('cylinder', 'Hub', { radius: 0.17, height: 0.1, round: 0.03 }, { pos: [0.83, 0.33, -1.12], rot: [0, 0, 90], color: '#c9ced4', finish: 'metal', mirror: 'x' }),
  S('ellipsoid', 'Headlight', { size: [0.3, 0.16, 0.16] }, { pos: [0.5, 0.67, 1.73], color: '#fff3c4', finish: 'glow', glow: 0.9, mirror: 'x' }),
  S('box', 'Tail light', { size: [0.3, 0.1, 0.14], round: 0.03 }, { pos: [0.5, 0.7, -1.74], color: '#b3121b', finish: 'glow', glow: 0.5, mirror: 'x' }),
  S('box', 'Bumper', { size: [1.5, 0.12, 0.12], round: 0.05 }, { pos: [0, 0.42, 1.72], color: '#2b2d31', finish: 'rubber', mods: { repeat: { count: 2, axis: 'z', spacing: -3.44 } } }),
  S('box', 'Grille', { size: [0.5, 0.1, 0.3], round: 0.02 }, { pos: [0, 0.6, 1.74], op: 'paint', color: '#2b2d31', finish: 'matte' }),
]);

const chest = () => model('Treasure chest', { detail: 0.0075, density: 600 }, [
  S('box', 'Base', { size: [0.62, 0.26, 0.4], round: 0.008 }, { pos: [0, 0.13, 0], color: '#8a5a2b', finish: 'wood' }),
  S('group', 'Lid', {}, { id: 'lid', pos: [0, 0.27, 0] }),
  S('cylinder', 'Lid barrel', { radius: 0.2, height: 0.62 }, { parent: 'lid', rot: [0, 0, 90], color: '#93622f', finish: 'wood' }),
  S('box', 'Lid half', { size: [0.7, 0.3, 0.5] }, { parent: 'lid', pos: [0, 0.15, 0], op: 'keep', color: '#93622f', finish: 'wood' }),
  S('box', 'Plank lines', { size: [0.7, 0.012, 0.5] }, { pos: [0, 0.085, 0], op: 'paint', color: '#5f3c1b', finish: 'wood', mods: { repeat: { count: 2, axis: 'y', spacing: 0.085 } } }),
  S('group', 'Bands', {}, { id: 'bands', mods: { repeat: { count: 3, axis: 'x', spacing: 0.26, center: true } } }),
  S('box', 'Band', { size: [0.05, 0.27, 0.432] }, { parent: 'bands', pos: [0, 0.135, 0], color: GOLD, finish: 'metal' }),
  S('group', 'Band arch', {}, { id: 'arch', parent: 'bands', pos: [0, 0.27, 0] }),
  S('cylinder', 'Arch barrel', { radius: 0.216, height: 0.05 }, { parent: 'arch', rot: [0, 0, 90], color: GOLD, finish: 'metal' }),
  S('box', 'Arch half', { size: [0.2, 0.3, 0.5] }, { parent: 'arch', pos: [0, 0.15, 0], op: 'keep', color: GOLD, finish: 'metal' }),
  S('box', 'Lock plate', { size: [0.09, 0.1, 0.04], round: 0.008 }, { pos: [0, 0.25, 0.212], color: '#e7bd4f', finish: 'metal' }),
  S('cylinder', 'Keyhole', { radius: 0.011, height: 0.06 }, { pos: [0, 0.255, 0.232], rot: [90, 0, 0], op: 'cut', color: '#2a1d10', finish: 'matte' }),
  S('box', 'Keyhole slot', { size: [0.012, 0.03, 0.06] }, { pos: [0, 0.237, 0.232], op: 'cut', color: '#2a1d10', finish: 'matte' }),
  S('torus', 'Handle', { radius: 0.035, tube: 0.008 }, { pos: [0.315, 0.16, 0], rot: [0, 0, 90], color: IRON, finish: 'metal', mirror: 'x' }),
]);

const potion = () => model('Potion bottle', { detail: 0.003, density: 1400 }, [
  S('lathe', 'Glass', { points: [[0.0, 0.0], [0.035, 0.0], [0.052, 0.018], [0.056, 0.05], [0.044, 0.082], [0.02, 0.1], [0.016, 0.128], [0.022, 0.136], [0.022, 0.144], [0, 0.144]], smooth: true }, { pos: [0, 0.072, 0], color: '#7fd6c2', finish: 'glass', rough: 0.08 }),
  S('ball', 'Potion', { radius: 0.2 }, { pos: [0, -0.115, 0], op: 'paint', color: '#b13fd1', finish: 'glow', glow: 0.5, blend: 0.006 }),
  S('cylinder', 'Cork', { radius: 0.0155, height: 0.03, round: 0.004 }, { pos: [0, 0.152, 0], color: '#b98b5a', finish: 'wood', mods: { taper: -0.18 } }),
  S('torus', 'Twine', { radius: 0.019, tube: 0.0035 }, { pos: [0, 0.118, 0], color: '#8b6a3e', finish: 'fabric', mods: { repeat: { count: 2, axis: 'y', spacing: 0.006 } } }),
  S('box', 'Label', { size: [0.05, 0.034, 0.03], round: 0.004 }, { pos: [0, 0.05, 0.05], op: 'paint', color: '#f3ead2', finish: 'matte' }),
  S('extrude', 'Label mark', { points: [[0, -0.011], [0.01, 0], [0.01, 0.006], [0.005, 0.01], [0, 0.006], [-0.005, 0.01], [-0.01, 0.006], [-0.01, 0]], depth: 0.03 }, { pos: [0, 0.05, 0.05], op: 'paint', color: '#b3263c', finish: 'matte' }),
]);

const trafficCone = () => model('Traffic cone', { detail: 0.007, density: 420 }, [
  S('box', 'Foot', { size: [0.36, 0.03, 0.36], round: 0.012 }, { pos: [0, 0.015, 0], color: '#26282c', finish: 'rubber' }),
  S('cone', 'Cone', { radius: 0.135, top: 0.03, height: 0.5, round: 0.006 }, { pos: [0, 0.27, 0], blend: 0.012, color: '#f26a1b', finish: 'rubber' }),
  S('cylinder', 'Band', { radius: 0.3, height: 0.07 }, { pos: [0, 0.34, 0], op: 'paint', color: '#f5f5f0', finish: 'gloss' }),
  S('cylinder', 'Band', { radius: 0.3, height: 0.05 }, { pos: [0, 0.2, 0], op: 'paint', color: '#f5f5f0', finish: 'gloss' }),
  S('cylinder', 'Top hole', { radius: 0.016, height: 0.08 }, { pos: [0, 0.51, 0], op: 'cut', color: '#b84d10', finish: 'rubber' }),
]);

const creature = () => model('Fox', { detail: 0.0085, density: 700 }, [
  S('ellipsoid', 'Body', { size: [0.3, 0.3, 0.56] }, { pos: [0, 0.36, 0], color: '#e0792c', finish: 'matte' }),
  S('ellipsoid', 'Chest', { size: [0.27, 0.3, 0.26] }, { pos: [0, 0.4, 0.2], blend: 0.06, color: '#e0792c', finish: 'matte' }),
  S('ellipsoid', 'Belly paint', { size: [0.22, 0.2, 0.6] }, { pos: [0, 0.22, 0.06], op: 'paint', blend: 0.05, color: '#f6ead8', finish: 'matte' }),
  S('capsule', 'Neck', { radius: 0.085, height: 0.26, top: 0.075 }, { pos: [0, 0.52, 0.3], rot: [40, 0, 0], blend: 0.06, color: '#e0792c', finish: 'matte' }),
  S('ellipsoid', 'Head', { size: [0.25, 0.22, 0.25] }, { pos: [0, 0.64, 0.4], blend: 0.03, color: '#e0792c', finish: 'matte' }),
  S('cone', 'Snout', { radius: 0.07, top: 0.028, height: 0.16, round: 0.02 }, { pos: [0, 0.6, 0.53], rot: [84, 0, 0], blend: 0.035, color: '#e0792c', finish: 'matte' }),
  S('ellipsoid', 'Muzzle paint', { size: [0.2, 0.12, 0.3] }, { pos: [0, 0.555, 0.52], op: 'paint', blend: 0.03, color: '#f6ead8', finish: 'matte' }),
  S('ball', 'Nose', { radius: 0.024 }, { pos: [0, 0.61, 0.615], color: '#1c1614', finish: 'gloss' }),
  S('cone', 'Ear', { radius: 0.055, top: 0.006, height: 0.14, round: 0.012 }, { pos: [0.075, 0.78, 0.36], rot: [-8, 0, -14], scale: [1, 1, 0.55], blend: 0.02, color: '#e0792c', finish: 'matte', mirror: 'x' }),
  S('cone', 'Ear tip', { radius: 0.05, top: 0.004, height: 0.07 }, { pos: [0.09, 0.84, 0.352], rot: [-8, 0, -14], op: 'paint', color: '#2a1c16', finish: 'matte', mirror: 'x' }),
  S('ball', 'Eye white', { radius: 0.03 }, { pos: [0.062, 0.672, 0.494], op: 'paint', color: '#ffffff', finish: 'gloss', mirror: 'x' }),
  S('ball', 'Pupil', { radius: 0.018 }, { pos: [0.064, 0.674, 0.512], op: 'paint', color: '#15110f', finish: 'gloss', mirror: 'x' }),
  S('capsule', 'Front leg', { radius: 0.05, height: 0.34, top: 0.062 }, { pos: [0.085, 0.17, 0.22], blend: 0.04, color: '#e0792c', finish: 'matte', mirror: 'x' }),
  S('capsule', 'Back leg', { radius: 0.05, height: 0.36, top: 0.075 }, { pos: [0.09, 0.18, -0.2], rot: [-6, 0, 0], blend: 0.05, color: '#e0792c', finish: 'matte', mirror: 'x' }),
  S('box', 'Sock paint', { size: [0.5, 0.15, 0.8] }, { pos: [0, 0.05, 0], op: 'paint', blend: 0.02, color: '#2a1c16', finish: 'matte' }),
  S('tube', 'Tail', { points: [[0, 0, 0], [0, 0.06, -0.14], [0, 0.2, -0.26], [0, 0.36, -0.28]], radii: [0.05, 0.085, 0.09, 0.04] }, { pos: [0, 0.56, -0.38], blend: 0.05, color: '#e0792c', finish: 'matte' }),
  S('ball', 'Tail tip paint', { radius: 0.11 }, { pos: [0, 0.76, -0.52], op: 'paint', blend: 0.03, color: '#f6ead8', finish: 'matte' }),
]);

// The joints of the standard adult skeleton (figure/rig.js: makeRig()), in metres. The character below is laid out on these.
export const STANDARD_JOINTS = { hips: [0, 0.8736, 0], chest: [0, 1.12, 0], neck: [0, 1.456, 0], upperArmR: [0.1904, 1.3664, 0], forearmR: [0.2156, 1.0752, 0], handR: [0.2408, 0.784, 0], upperLegR: [0.0952, 0.8736, 0], lowerLegR: [0.0952, 0.4704, 0], footR: [0.0952, 0.0784, 0] };
// a limb piece from joint a to joint b, as an upright capsule turned to lie along them
const limb = (name, a, b, r0, r1, rest) => { const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], len = Math.hypot(d[0], d[1], d[2]), roll = Math.atan2(d[0], -d[1]) * 180 / Math.PI, pitch = -Math.atan2(d[2], Math.hypot(d[0], d[1])) * 180 / Math.PI;
  return S('capsule', name, { radius: r1, top: r0, height: +(len + r0 + r1).toFixed(4) }, { pos: [0, 1, 2].map((k) => +((a[k] + b[k]) / 2 + (k === 1 ? (r0 - r1) / 2 : 0)).toFixed(4)), rot: [+pitch.toFixed(2), 0, +roll.toFixed(2)], ...rest }); };
export function humanoidFor(rig) {
  const J = rig?.joints || STANDARD_JOINTS, k = J.neck[1] / STANDARD_JOINTS.neck[1], SKIN = '#e8b792', SHIRT = '#3e7cb8', TROUSERS = '#39424e', HAIR = '#4a2f1d', SHOE = '#2a2523', y = (v) => +(v * k).toFixed(4);
  const sh = J.upperArmR, el = J.forearmR, ha = J.handR, hip = J.upperLegR, kn = J.lowerLegR, an = J.footR, ny = J.neck[1], hy = J.hips[1], cy = J.chest[1];
  // Each limb is a group: its pieces blend with one another, and the limb joins the body with a blend of its own. The legs go on
  // before the arms: a blend works against everything already there, and a thigh joined with a wide blend after the arms would
  // grow a web across to the forearm hanging beside it.
  return model('Humanoid', { detail: 0.01, density: 985 }, [
    S('ellipsoid', 'Pelvis', { size: [y(0.3), y(0.25), y(0.2)] }, { pos: [0, hy + y(0.02), 0], color: TROUSERS, finish: 'fabric', bone: 'hips' }),
    S('ellipsoid', 'Chest', { size: [y(0.27), y(0.42), y(0.205)] }, { pos: [0, cy + y(0.09), 0], blend: y(0.05), color: SHIRT, finish: 'fabric', bone: 'chest' }),
    S('cylinder', 'Belt', { radius: y(0.3), height: y(0.028) }, { pos: [0, hy + y(0.112), 0], op: 'paint', color: '#2b211b', finish: 'matte' }),
    S('ellipsoid', 'Shoulders', { size: [y(0.37), y(0.105), y(0.16)] }, { pos: [0, sh[1] - y(0.008), 0], blend: y(0.045), color: SHIRT, finish: 'fabric', bone: 'chest' }),
    S('capsule', 'Neck', { radius: y(0.048), height: y(0.16) }, { pos: [0, ny + y(0.02), y(0.005)], blend: y(0.03), color: SKIN, finish: 'skin', bone: 'neck' }),
    S('ellipsoid', 'Head', { size: [y(0.24), y(0.262), y(0.25)] }, { pos: [0, ny + y(0.156), y(0.015)], blend: y(0.025), color: SKIN, finish: 'skin', bone: 'head' }),
    S('ball', 'Ear', { radius: y(0.03) }, { pos: [y(0.12), ny + y(0.15), y(0.0)], scale: [0.5, 1, 0.8], blend: y(0.01), color: SKIN, finish: 'skin', bone: 'head', mirror: 'x' }),
    S('ball', 'Nose', { radius: y(0.019) }, { pos: [0, ny + y(0.135), y(0.14)], blend: y(0.02), color: SKIN, finish: 'skin', bone: 'head' }),
    S('ball', 'Eye white', { radius: y(0.034) }, { pos: [y(0.052), ny + y(0.166), y(0.112)], op: 'paint', color: '#fbfaf7', finish: 'gloss', mirror: 'x' }),
    S('ball', 'Iris', { radius: y(0.0135) }, { pos: [y(0.053), ny + y(0.165), y(0.135)], op: 'paint', color: '#3a2a20', finish: 'gloss', mirror: 'x' }),
    S('ellipsoid', 'Mouth', { size: [y(0.075), y(0.02), y(0.08)] }, { pos: [0, ny + y(0.085), y(0.115)], op: 'paint', color: '#a8473f', finish: 'skin' }),
    S('ellipsoid', 'Hair', { size: [y(0.266), y(0.16), y(0.285)] }, { pos: [0, ny + y(0.214), y(-0.02)], rot: [-12, 0, 0], color: HAIR, finish: 'matte', bone: 'head' }),
    S('ball', 'Hair back', { radius: y(0.118) }, { pos: [0, ny + y(0.15), y(-0.052)], blend: y(0.02), color: HAIR, finish: 'matte', bone: 'head' }),
    S('group', 'Leg', {}, { id: 'leg', blend: y(0.04), mirror: 'x' }),
    limb('Thigh', hip, kn, y(0.075), y(0.057), { parent: 'leg', color: TROUSERS, finish: 'fabric', bone: 'upperLegR' }),
    limb('Shin', kn, an, y(0.055), y(0.04), { parent: 'leg', blend: y(0.03), color: TROUSERS, finish: 'fabric', bone: 'lowerLegR' }),
    S('ellipsoid', 'Shoe', { size: [y(0.1), y(0.085), y(0.24)] }, { parent: 'leg', pos: [an[0], y(0.044), y(0.045)], blend: y(0.012), color: SHOE, finish: 'rubber', bone: 'footR' }),
    S('group', 'Arm', {}, { id: 'arm', blend: y(0.022), mirror: 'x' }),
    limb('Upper arm', sh, el, y(0.05), y(0.042), { parent: 'arm', color: SHIRT, finish: 'fabric', bone: 'upperArmR' }),
    limb('Forearm', el, ha, y(0.04), y(0.032), { parent: 'arm', blend: y(0.025), color: SKIN, finish: 'skin', bone: 'forearmR' }),
    S('ellipsoid', 'Hand', { size: [y(0.05), y(0.1), y(0.075)] }, { parent: 'arm', pos: [ha[0] + y(0.004), ha[1] - y(0.045), y(0.005)], blend: y(0.02), color: SKIN, finish: 'skin', bone: 'handR' }),
    S('box', 'Sole cut', { size: [y(0.6), y(0.1), y(0.6)] }, { pos: [0, y(-0.05), 0], op: 'cut', color: '#d8d2c4', finish: 'rubber' }),
  ]);
}

const MAKERS = { mug, crate, sword, rocket, mushroomHouse, robot, chair, lowTable, tree, car, chest, potion, trafficCone, creature, humanoid: () => humanoidFor(null) };
export const SAMPLES = Object.fromEntries(Object.entries(MAKERS).map(([k, make]) => [k, make()]));
// a fresh copy of a sample, safe to edit
export const sample = (name) => clone(SAMPLES[name]);

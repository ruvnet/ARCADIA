// The ski that tows a surfer into a wave too fast to paddle for, with whoever drives it and the sled it pulls for bringing them back: one model (engine/model), written here as a document of shapes
// and built once when it is first wanted. Its design is this project's own, and it carries no maker's name.
//   skiDoc({ color, stripe, vest, driver, sled }) -> arcadia.model/1      driver: false, sled: false: the hull alone, for somebody of the game's own to sit on (stance.js: ASTRIDE)      It faces +z, sits with its keel at y = 0 (the water lies about 0.2 above that), and is 3.3 m long without the sled.
//   SKI: what else has to know of it: where the rope is made fast, how deep it lies, how long the rope is
export const SKI = { draft: 0.2, rope: 11, cleat: [0, 0.62, -1.62], long: 3.3, wide: 1.2, seat: [0, 0.98, -0.42] };
const hex = (c) => '#' + c.map((v) => Math.round(Math.max(0, Math.min(1, v)) ** (1 / 2.2) * 255).toString(16).padStart(2, '0')).join('');
const way = (c, d) => (Array.isArray(c) ? hex(c) : c || d);

export function skiDoc(o = {}) {
  const hull = way(o.color, '#f1efe8'), stripe = way(o.stripe, '#d8502a'), vest = way(o.vest, '#e8a21c'), dark = '#18222b', seat = '#14181c', suit = '#1b242c', S = [];
  const add = (name, kind, p, pos, more = {}) => S.push({ name, kind, p, pos, rot: [0, 0, 0], op: 'add', blend: 0, color: hull, finish: 'gloss', ...more });
  // (a tube is written here by where its points lie in the model; a shape is placed by the middle of its own box, so that middle is worked out)
  const mid = (pts) => [0, 1, 2].map((k) => (Math.min(...pts.map((q) => q[k])) + Math.max(...pts.map((q) => q[k]))) / 2), tube = (name, points, radius, more = {}) => add(name, 'tube', { points, radius, end: 0, radii: [], smooth: points.length > 2 }, mid(points), more);
  // the hull: long and full, fine at the bow, cut off square at the stern, flat enough underneath to plane
  add('Hull', 'ellipsoid', { size: [1.2, 0.74, 3.7] }, [0, 0.36, 0.2], { color: hull });
  add('Bow', 'ellipsoid', { size: [0.96, 0.6, 1.7] }, [0, 0.5, 0.95], { blend: 0.12 });
  add('Stern cut', 'box', { size: [1.6, 1.4, 1.0], round: 0 }, [0, 0.5, -1.95], { op: 'cut', color: dark, finish: 'matte' });
  add('Deck cut', 'box', { size: [1.6, 0.7, 2.2], round: 0.06 }, [0, 1.0, -0.75], { op: 'cut', color: dark, finish: 'rubber' });
  add('Below the line', 'box', { size: [1.6, 0.36, 4.2], round: 0 }, [0, 0.1, 0], { op: 'paint', color: dark, finish: 'matte' });
  add('Stripe', 'box', { size: [1.6, 0.12, 4.2], round: 0 }, [0, 0.40, 0], { op: 'paint', color: stripe });
  // what one sits on and holds on to
  add('Seat', 'box', { size: [0.4, 0.3, 1.5], round: 0.12 }, [0, 0.74, -0.62], { color: seat, finish: 'rubber' });
  add('Cowl', 'ellipsoid', { size: [0.62, 0.5, 0.9] }, [0, 0.76, 0.42], { blend: 0.08 });
  add('Column', 'capsule', { radius: 0.06, height: 0.34, top: 0 }, [0, 0.98, 0.3], { rot: [-24, 0, 0], color: dark, finish: 'rubber' });
  tube('Bars', [[-0.36, 1.08, 0.2], [-0.2, 1.12, 0.26], [0, 1.13, 0.28], [0.2, 1.12, 0.26], [0.36, 1.08, 0.2]], 0.024, { color: seat, finish: 'rubber' });
  if (o.hood) { for (const x of [-1, 1]) add('Footwell', 'box', { size: [0.24, 0.5, 1.56], round: 0.05 }, [x * 0.33, 0.67, -0.56], { op: 'cut', color: dark, finish: 'rubber' });      // (a well on each side of the seat, deep enough to sit with a foot in)
    add('Hood', 'ellipsoid', { size: [0.46, 0.5, 1.5] }, [0, 0.74, 0.86], { op: 'paint', color: stripe }); add('Grab rail', 'box', { size: [0.44, 0.05, 0.07], round: 0.02 }, [0, 0.82, -1.36], { color: dark, finish: 'rubber' }); for (const x of [-1, 1]) add('Rail post', 'box', { size: [0.05, 0.16, 0.06], round: 0.02 }, [x * 0.19, 0.74, -1.35], { color: dark, finish: 'rubber' }); }
  add('Screen', 'box', { size: [0.5, 0.16, 0.05], round: 0.02 }, [0, 1.05, 0.52], { rot: [-38, 0, 0], color: '#27343f', finish: 'glass' });
  // the driver: seated, leaning to the bars, in a wetsuit, a vest and a helmet
  const limbs = (x) => { const o = { color: suit, finish: 'rubber', blend: 0.015 };
    tube('Thigh', [[x * 0.13, 0.98, -0.5], [x * 0.27, 0.9, -0.12]], 0.085, o); tube('Shin', [[x * 0.27, 0.9, -0.12], [x * 0.3, 0.52, -0.2]], 0.068, o); add('Foot', 'box', { size: [0.1, 0.07, 0.26], round: 0.03 }, [x * 0.3, 0.47, -0.14], { color: dark, finish: 'rubber' });
    tube('Upper arm', [[x * 0.21, 1.47, -0.3], [x * 0.3, 1.26, -0.06]], 0.055, o); tube('Forearm', [[x * 0.3, 1.26, -0.06], [x * 0.34, 1.1, 0.2]], 0.047, o); add('Hand', 'ball', { radius: 0.05 }, [x * 0.34, 1.09, 0.2], { color: dark, finish: 'rubber' }); };
  if (o.driver !== false) {
  add('Hips', 'ellipsoid', { size: [0.36, 0.26, 0.3] }, [0, 1.0, -0.5], { color: suit, finish: 'rubber' });
  add('Body', 'capsule', { radius: 0.155, height: 0.62, top: 0 }, [0, 1.27, -0.4], { rot: [17, 0, 0], color: suit, finish: 'rubber', blend: 0.04 });
  add('Vest', 'box', { size: [0.37, 0.36, 0.3], round: 0.1 }, [0, 1.33, -0.37], { rot: [17, 0, 0], color: vest, finish: 'fabric' });
  add('Neck', 'capsule', { radius: 0.05, height: 0.16, top: 0 }, [0, 1.58, -0.29], { rot: [14, 0, 0], color: '#c79a7c', finish: 'skin' });
  add('Helmet', 'ellipsoid', { size: [0.25, 0.26, 0.28] }, [0, 1.72, -0.25], { color: stripe });
  add('Face', 'box', { size: [0.2, 0.09, 0.1], round: 0.03 }, [0, 1.7, -0.13], { op: 'paint', color: '#1a1f24', finish: 'glass' });
  for (const x of [-1, 1]) limbs(x);
  }
  // the sled: a board on two lines, on which whoever fell is brought back
  if (o.sled !== false) {
  add('Sled', 'box', { size: [0.96, 0.11, 1.5], round: 0.05 }, [0, 0.24, -2.75], { color: '#20303a', finish: 'rubber' });
  add('Sled top', 'box', { size: [0.8, 0.02, 1.3], round: 0.01 }, [0, 0.3, -2.75], { color: vest, finish: 'fabric' });
  for (const x of [-1, 1]) tube('Line', [[x * 0.34, 0.42, -1.5], [x * 0.38, 0.28, -2.02]], 0.014, { color: '#d9d4c4', finish: 'fabric' });
  }
  return { schema: 'arcadia.model/1', name: o.driver === false ? 'Ski' : 'Tow ski', settings: { detail: o.detail || 0.03, crease: 42, collider: 'none', density: 300, mass: 0, friction: 0.5, restitution: 0.1 }, shapes: S.map((s, i) => ({ id: 's' + (i + 1), scale: 1, mirror: null, ...s })) };
}

// Tumbledown: a village street that is one long stair, on the afternoon when everything that was carried up it comes down again. Four flights
// between five landings. Barrels roll out from behind the storehouse curtain, a mill beam sweeps a landing, logs come over the edge, carts
// cross; whoever is caught goes limp and goes down with the rest, and has the stair to climb again. A bell waits at the top.
// It runs on Jolt, and lives from what only Jolt does here: people who go limp, cloth that gives way, soft balls. Everything is made of the
// kit and its behaviours: a barrel is a hidden thing that a Timer brings, a fall is counted by a Counter that Goes limp sets going.
import { newWorld, createStore } from '../../engine/world.js';

const STONE = [0.60, 0.57, 0.52], DARK = [0.42, 0.40, 0.38], TIMBER = [0.34, 0.22, 0.14], PLANK = [0.52, 0.37, 0.23], MOSS = [0.35, 0.42, 0.20], EARTH = [0.45, 0.38, 0.28], INDIGO = [0.10, 0.15, 0.30], CREAM = [0.93, 0.89, 0.79], RED = [0.66, 0.13, 0.09];
export const HALF = 2.7, RISE = 3.5, RUN = 8, STEPS = 14;
// the landings: how high, and from where to where (the street climbs towards -z)
export const LEVELS = [{ y: 0, from: 34, to: 14 }, { y: 3.5, from: 6, to: -6 }, { y: 7, from: -14, to: -30 }, { y: 10.5, from: -38, to: -50 }, { y: 14, from: -58, to: -86 }];

const shape = (id, kind, p, o = {}) => ({ id, name: id, kind, p, ...o });
const CASK = { schema: 'arcadia.model/1', name: 'Cask', settings: { detail: 0.022, collider: 'shapes', mass: 26, friction: 0.55, restitution: 0.18 }, shapes: [shape('Body', 'cylinder', { radius: 0.36, height: 0.96 }, { pos: [0, 0.48, 0], color: '#8a5a32', finish: 'wood' }),
  ...[0.1, 0.34, 0.62, 0.86].map((y, i) => shape('Hoop ' + (i + 1), 'cylinder', { radius: 0.5, height: 0.055 }, { pos: [0, y, 0], op: 'paint', color: '#2f2a27', finish: 'metal' })), shape('Lid', 'cylinder', { radius: 0.27, height: 0.03 }, { pos: [0, 0.955, 0], op: 'paint', color: '#b98a55', finish: 'wood' })] };
const PAPER = { schema: 'arcadia.model/1', name: 'Paper lantern', settings: { detail: 0.014, collider: 'none' }, shapes: [shape('Paper', 'ball', { radius: 0.2 }, { pos: [0, 0.3, 0], scale: [1, 1.15, 1], color: '#ffb454', finish: 'glow' }), shape('Foot', 'cylinder', { radius: 0.09, height: 0.05 }, { pos: [0, 0.07, 0], color: '#2a201a', finish: 'wood' }), shape('Cap', 'cylinder', { radius: 0.09, height: 0.05 }, { pos: [0, 0.53, 0], color: '#2a201a', finish: 'wood' }), shape('Loop', 'torus', { radius: 0.05, tube: 0.01 }, { pos: [0, 0.6, 0], rot: [90, 0, 0], color: '#2a201a', finish: 'metal' })] };
const LOG = { schema: 'arcadia.model/1', name: 'Log', settings: { detail: 0.03, collider: 'shapes', mass: 60, friction: 0.6, restitution: 0.12 }, shapes: [shape('Trunk', 'cylinder', { radius: 0.27, height: 2.3 }, { pos: [0, 1.15, 0], color: '#6a4a30', finish: 'wood' }), shape('End', 'cylinder', { radius: 0.23, height: 0.04 }, { pos: [0, 2.29, 0], op: 'paint', color: '#caa06a', finish: 'wood' }), shape('Other end', 'cylinder', { radius: 0.23, height: 0.04 }, { pos: [0, 0.01, 0], op: 'paint', color: '#caa06a', finish: 'wood' })] };

const DRUM = { schema: 'arcadia.model/1', name: 'Great drum', settings: { detail: 0.06, collider: 'shapes', mass: 240, friction: 0.7, restitution: 0.2, spin: 0.05 }, shapes: [shape('Drum', 'ball', { radius: 1.15 }, { pos: [0, 1.15, 0], color: '#a3281c', finish: 'gloss' }), shape('Band', 'cylinder', { radius: 2, height: 0.26 }, { pos: [0, 1.02, 0], op: 'paint', color: '#e9d9b0', finish: 'matte' }), shape('Face', 'cylinder', { radius: 0.6, height: 0.5 }, { pos: [0, 2.0, 0], op: 'paint', color: '#e9d9b0', finish: 'matte' }), shape('Other face', 'cylinder', { radius: 0.6, height: 0.5 }, { pos: [0, -0.2, 0], op: 'paint', color: '#e9d9b0', finish: 'matte' }), shape('Mark', 'cylinder', { radius: 0.24, height: 0.5 }, { pos: [0, 2.0, 0], op: 'paint', color: '#1c1a22', finish: 'matte' })] };

// an arm that turns about a post at the side of the street, with a stone at its short end
const SWEEP = { schema: 'arcadia.model/1', name: 'Mill arm', settings: { detail: 0.035, collider: 'shapes', mass: 160 }, shapes: [shape('Arm', 'box', { size: [7.1, 0.26, 0.26] }, { pos: [2.75, 0.13, 0], color: '#855f3b', finish: 'wood' }), shape('Stone', 'box', { size: [0.7, 0.6, 0.7] }, { pos: [-0.95, 0.13, 0], color: '#8f8a80', finish: 'stone' })] };

export function tumbleWorld(cat) {
  const store = createStore(newWorld('Tumbledown'), cat), ops = [], set = (path, value) => ops.push({ op: 'set', id: 'world', path, value }), add = (kind, pos, o = {}) => { if (cat.kinds[kind] || kind.startsWith('model:')) ops.push({ op: 'add', entity: { kind, pos: pos.map((n) => +n.toFixed(3)), ...o } }); };
  const block = (name, pos, size, color = STONE, mat = 'stone', o = {}) => add('shape:box', pos, { name, body: 'fixed', p: { size: size.map((n) => +n.toFixed(3)), color, mat }, ...o }), cloth = (name, pos, p, o = {}) => add('shape:cloth', pos, { name, p, ...o });
  set('models.drum', DRUM); set('models.sweep', SWEEP); set('models.cask', CASK); set('models.paper', PAPER); set('models.log', LOG);
  const quest = ['reach First landing | Up the stair. Casks come from behind the curtain: the niches are out of their way', 'reach Mill landing | More casks, and faster', 'reach High landing | Past the turning beam. Then logs, now on the left and now on the right', 'reach Bell rope | Between the carts, and up to the bell',
    'reach Street curtain | The bell has shaken everything loose. Down, and quickly: throw yourself on the planks and slide'].join('\n');
  for (const [k, v] of Object.entries({ 'physics.engine': 'jolt', 'ground.type': 'meadow', 'ground.size': 320, 'ground.land': 'hills', 'ground.level': 62, 'ground.relief': 26, 'ground.scale': 95, 'ground.seed': 7, 'ground.grass': 14000, hour: 15.9, 'look.fog': 0.0016, 'look.autumn': 0.55, 'look.mist': 0.012, 'look.mistTop': 1.6, 'look.ranges': 0.8, 'look.clouds': 0.42, 'look.bloom': 0.5, 'look.warmth': 0.16, 'look.split': 0.2, 'look.wind': 1, 'look.dof': 0.5, 'look.exposure': 1.14,
    'camera.mode': 'shoulder', 'camera.dist': 5.2, 'camera.pitch': 12, 'camera.yaw': 0, 'camera.fov': 48, 'game.goal': 'quest', 'game.quest': quest, 'game.lives': 0, 'game.fall': -6, 'game.title': 'Tumbledown', 'game.brief': 'Everything that was carried up this street is coming down it. Climb to the bell, and get down again before the great drums do. The action button throws you headlong.',
    'sound.music': 'village', 'sound.tune': 11, 'sound.air': 'meadow' })) set('settings.' + k, v);

  // ---- the hill: landings, flights, the low walls beside them, and the planted banks on either side
  LEVELS.forEach((L, i) => {
    const mid = (L.from + L.to) / 2, long = L.from - L.to; if (i) block('Landing ' + i, [0, 0, mid], [34, L.y, long]);
    if (!i) block('Lane', [0, -0.24, mid], [HALF * 2 + 1.4, 0.27, long]);
    const N = LEVELS[i + 1]; if (!N) return; const run = RUN / STEPS, up = RISE / STEPS, top = L.to;
    if (!i) block('Stair foot', [0, 0, top - RUN / 2], [HALF * 2, 0.2, RUN - 0.1]);      // (inside the lowest steps: steps are too narrow to count as a floor, and grass would grow through them)
    for (let k = 0; k < STEPS; k++) block('Step', [0, 0, top - run * (k + 0.5)], [HALF * 2, L.y + up * (k + 1) - (k === STEPS - 1 ? 0.004 : 0), run]);
    // the walls lean with the stair, and stop short of its middle: a niche to stand in on each side
    const tilt = Math.atan2(RISE, RUN) * 180 / Math.PI, part = (RUN - 2) / 2, len = part / Math.cos(tilt * Math.PI / 180);
    for (const s of [-1, 1]) { for (const e of [0, 1]) { const z = top - (e ? RUN - part / 2 : part / 2), y = L.y + RISE * (e ? 1 - part / RUN / 2 : part / RUN / 2); block('Stair wall', [s * (HALF + 0.17), y - 0.42, z], [0.34, 1.1, len], DARK, 'stone', { rot: [tilt, 0, 0] }); }
      const ny = L.y + RISE / 2; block('Niche', [s * (HALF + 1.05), 0, top - RUN / 2], [2.1, ny, 2.0]); block('Niche wall', [s * (HALF + 2.2), ny, top - RUN / 2], [0.3, 0.9, 2.3], DARK);
      // (the banks come right up to the wall, but for the niche: a gap there would be a pit nobody climbs out of)
      for (const [z, long, high] of [[top - 1.5, 3, 0.9], [top - 6.5, 3, 2.3]]) { block('Bank foot', [s * (HALF + 1.345), 0, z], [2.01, L.y + high, long], DARK); block('Bank top', [s * (HALF + 1.345), L.y + high, z], [2.0, 0.1, long - 0.1], MOSS, 'plain'); }
      block('Bank', [s * (HALF + 9.6), 0, top - 2], [14.5, L.y + 0.9, 4], DARK); block('Bank top', [s * (HALF + 9.6), L.y + 0.9, top - 2], [14.4, 0.1, 3.9], MOSS, 'plain'); block('Bank', [s * (HALF + 9.6), 0, top - 6], [14.5, L.y + 2.3, 4], DARK); block('Bank top', [s * (HALF + 9.6), L.y + 2.3, top - 6], [14.4, 0.1, 3.9], MOSS, 'plain'); }
  });
  // a kerb along the street on each landing: a step up for a foot, a wall to whatever rolls
  LEVELS.slice(1).forEach((L, i) => { const long = i === 3 ? 7.5 : L.from - L.to; for (const side of [-1, 1]) block('Kerb', [side * (HALF + 0.17), L.y, L.from - long / 2], [0.34, 0.3, long], DARK); });
  // what grows on the banks and landings
  let a = 91; const R = () => (a = (a * 16807) % 2147483647) / 2147483647, plant = (kind, x, y, z, scale) => add('plant:' + kind, [x, y, z], { rot: [0, Math.round(R() * 360), 0], p: { scale: +scale.toFixed(2), seed: 1 + Math.floor(R() * 40) } });
  LEVELS.slice(0, 4).forEach((L) => { for (const s of [-1, 1]) for (const [dz, dy] of [[-2, 0.98], [-6, 2.38]]) { for (let k = 0; k < 4; k++) plant('shrub', s * (HALF + 3.6 + R() * 12), L.y + dy, L.to + dz + (R() - 0.5) * 2.6, 0.8 + R() * 0.7); if (R() < 0.75) plant(['cherry', 'pine', 'bamboo', 'oak'][Math.floor(R() * 4)], s * (HALF + 7 + R() * 7.5), L.y + dy, L.to + dz, 0.75 + R() * 0.35); } });

  // ---- the houses, back from the street on each landing
  const house = (kind, side, i, z, x = 10.4, p) => add('hamlet:' + kind, [side * x, LEVELS[i].y, z], { rot: [0, side < 0 ? 90 : -90, 0], ...(p ? { p } : {}) });
  house('house', -1, 0, 26); house('market', 1, 0, 25); house('workshop', -1, 0, 17.5); house('store', 1, 1, 0); house('house', -1, 1, 0.5, 10.4, { tier: 2 }); house('mill', -1, 2, -18, 11); house('teahouse', 1, 2, -17, 9.5); house('house', 1, 2, -25.5, 10.4, { tier: 2 }); house('store', -1, 3, -44); house('house', 1, 3, -44, 10.4, { tier: 1 });
  add('hamlet:bellhouse', [-7.4, 14, -65.5], { name: 'Bell', p: { bell: 'bronze' } }); add('hamlet:greattree', [-10.5, 14, -75.5], {}); add('hamlet:shrine', [8.6, 14, -67], { p: { season: 'autumn', awake: true } });
  for (const [x, i, z] of [[-3.5, 0, 15.2], [3.5, 0, 15.2], [-3.4, 1, 4.6], [3.4, 1, 4.6], [-3.4, 2, -15.4], [3.4, 2, -15.4], [-3.4, 3, -39.4], [3.4, 3, -39.4], [-3.4, 4, -59.4], [3.4, 4, -59.4]]) add('hamlet:toro', [x, LEVELS[i].y, z], { p: { lit: true } });

  // ---- a frame over the street with a split curtain in it: walked through, blown through, rolled through
  const frame = (name, y, z, wide, tall, p, o = {}) => { for (const s of [-1, 1]) block(name + ' post', [s * (wide / 2 + 0.1) + (o.x || 0), y, z], [0.2, tall + 0.25, 0.2], TIMBER, 'wood'); block(name + ' beam', [o.x || 0, y + tall + 0.02, z], [wide + 0.9, 0.18, 0.24], TIMBER, 'wood'); cloth(name, [o.x || 0, y + tall - p.size[1], z + 0.02], { cloth: 'cotton', pin: 'top', ...p }); };
  frame('Street curtain', 0, 21, 5.2, 3.1, { size: [5.1, 1.15], slits: 5, color: INDIGO, trim: CREAM, pattern: 'disc' });
  const banner = (x, y, z, color, trim, pattern, tall = 2.9) => { block('Banner pole', [x, y, z], [0.09, tall + 1.7, 0.09], TIMBER, 'wood'); block('Banner arm', [x + (x < 0 ? 0.42 : -0.42), y + tall + 1.5, z], [0.95, 0.05, 0.05], TIMBER, 'wood'); cloth('Banner', [x + (x < 0 ? 0.46 : -0.46), y + 1.5, z], { size: [0.78, tall], pin: 'top', cloth: 'cotton', color, trim, pattern }); };
  banner(-3.6, 0, 18.4, RED, CREAM, 'border'); banner(3.6, 0, 18.4, [0.92, 0.72, 0.24], [0.30, 0.14, 0.10], 'border'); banner(-3.6, 3.5, -4.6, [0.16, 0.36, 0.36], CREAM, 'waves'); banner(3.6, 3.5, -4.6, RED, CREAM, 'border'); banner(-3.6, 10.5, -48.6, [0.92, 0.72, 0.24], [0.30, 0.14, 0.10], 'border'); banner(3.6, 10.5, -48.6, INDIGO, CREAM, 'waves'); banner(-3.9, 14, -61.5, RED, CREAM, 'border', 3.4); banner(3.9, 14, -61.5, RED, CREAM, 'border', 3.4);

  // ---- what comes down
  // across the head of a flight: a sloping floor behind a curtain, and casks (or logs) that a timer brings one by one, round and round
  const loose = (name, i, n, every, kind, from, waits = true) => {
    const L = LEVELS[i], z0 = L.from - 0.6; add('shape:box', [0, L.y, z0], { name: name + ' sill', body: 'none', p: { size: [0.2, 0.02, 0.2], color: STONE, mat: 'stone' }, c: { timer: { after: 0.5, every, times: n, round: true, does: 'brings', thing: name + ' {n}', waits } } });
    for (let k = 1; k <= n; k++) { const [x, dy, dz] = from(k); add(kind, [x, L.y + dy, z0 + dz], { name: `${name} ${k}`, hidden: true, rot: [0, 0, 90] }); }
  };
  // a hump of planks behind each curtain: a short way up at the back, and a long way down towards the stair. Whatever is set on its top rolls.
  const hump = (name, i, high = 0.62) => { const L = LEVELS[i], slope = (z0, z1, y0, y1) => { const l = Math.hypot(z1 - z0, y1 - y0), a = Math.atan2(y1 - y0, z0 - z1) * 180 / Math.PI; block(name, [0, (y0 + y1) / 2 + L.y - 0.1, (z0 + z1) / 2], [HALF * 2, 0.1, l], PLANK, 'wood', { rot: [a, 0, 0] }); }; slope(L.from - 0.15, L.from - 4.2, 0.02, high); slope(L.from - 4.15, L.from - 5.0, high, high + 0.03); slope(L.from - 4.95, L.from - 7.6, high + 0.02, 0.02); };
  hump('Storehouse floor', 1); hump('Mill floor', 2); hump('Log stand', 3, 0.7);
  loose('Cask', 1, 7, 3.4, 'model:cask', (k) => [[-1.2, 0.6, 1.7, -0.3][k % 4], 1.12, -3.35], false);
  loose('Barrel', 2, 9, 2.5, 'model:cask', (k) => [[1.7, -0.6, 0.6, -1.4][k % 4], 1.12, -3.35]);
  loose('Log', 3, 8, 3.0, 'model:log', (k) => [k % 2 ? 2.4 : 0.05, 1.15, -3.35]);
  // the curtains they come through
  frame('Cask curtain', 3.5, 3.4, 5.2, 2.75, { size: [5.1, 2.1], slits: 6, color: [0.62, 0.24, 0.13], trim: CREAM, pattern: 'disc' });
  frame('Barrel curtain', 7, -16.6, 5.2, 2.75, { size: [5.1, 2.1], slits: 6, color: [0.13, 0.30, 0.31], trim: CREAM, pattern: 'waves' });

  // the mill landing: an arm that sweeps the street from a post at its side at the height of a knee, and another over it, the other way, at the height of a head
  block('Mill post', [-3.7, 7, -22.5], [0.5, 2.6, 0.5], TIMBER, 'wood'); add('model:sweep', [-3.7, 7.42, -22.5], { name: 'Low arm', body: 'fixed', c: { spin: { speed: 88, axis: 'y' } } }); add('model:sweep', [-3.7, 8.42, -22.5], { name: 'High arm', body: 'fixed', rot: [0, 180, 0], c: { spin: { speed: -50, axis: 'y' } } });
  // the last landing but one: two carts that cross the street
  for (const [k, z, s, sec] of [[1, -42.2, 1, 2.2], [2, -46.2, -1, 1.8]]) add('shape:box', [s * -4.6, 10.52, z], { name: 'Cart ' + k, body: 'fixed', p: { size: [1.7, 1.25, 1.2], color: PLANK, mat: 'wood' }, c: { mover: { to: [s * 9.2, 0, 0], seconds: sec, pause: 0.9 } } });

  // ---- where each part of the climb begins, and what it sets going
  const mark = (name, i, z, thing, text) => add('shape:cylinder', [0, LEVELS[i].y, z], { name, body: 'none', p: { radius: 1.1, height: 0.03, color: [0.72, 0.66, 0.52], mat: 'stone' }, c: { trigger: { reach: 2.6, who: 'player', once: true, action: thing ? 'sets going' : 'checkpoint', thing: thing || '', text: text || '' } } });
  mark('First landing', 1, -4.4, 'Barrel sill', 'More of them, and faster.'); mark('Mill landing', 2, -28.4, 'Log sill', 'Logs. Now on the left, now on the right.'); mark('High landing', 3, -48.8, '', 'The bell is just above.');
  // the bell: rung, it lays planks over the stairs to slide down on; and two breaths later the board that holds the great drums gives
  add('shape:cylinder', [-4.6, 14, -63.6], { name: 'Bell rope', body: 'none', p: { radius: 1.1, height: 0.03, color: [0.86, 0.68, 0.30], mat: 'stone' }, c: { trigger: { reach: 2.2, who: 'player', once: true, action: 'brings', thing: 'Rung', text: 'The bell. And behind it, something begins to give.' } } });
  add('shape:box', [6, 14, -60], { name: 'Rung', hidden: true, body: 'none', p: { size: [0.1, 0.02, 0.1] }, c: { timer: { after: 2.4, does: 'takes away', thing: 'Board', text: 'The drums. Down, and headlong.' } } });
  LEVELS.slice(1).forEach((L) => { const len = Math.hypot(RUN, RISE), tilt = Math.atan2(RISE, RUN) * 180 / Math.PI; add('shape:box', [1.35, L.y - RISE / 2 + 0.005, L.from + RUN / 2 + RUN / STEPS], { name: 'Rung', hidden: true, body: 'fixed', rot: [tilt, 0, 0], p: { size: [2.2, 0.07, len], color: [0.72, 0.55, 0.36], mat: 'ice' } }); });
  // three drums in a row on a ramp behind the street's head, each leaning on the one before it
  { const y0 = 14, z0 = -66.5, long = 15.5, high = 4.4, a = Math.atan2(high, long), deg = a * 180 / Math.PI, len = Math.hypot(high, long), top = (z) => y0 + (z0 - z) / long * high; block('Drum ramp', [0, y0 + high / 2 - 0.1, z0 - long / 2], [3, 0.1, len], PLANK, 'wood', { rot: [deg, 0, 0] });
    for (const side of [-1, 1]) { block('Drum rail', [side * 1.55, y0 + high / 2 - 0.12, z0 - long / 2], [0.16, 0.62, len], TIMBER, 'wood', { rot: [deg, 0, 0] }); for (const z of [-70, -73.6, -77.2, -80.8]) block('Trestle', [side * 1.2, y0, z], [0.2, top(z) - y0 - 0.1, 0.2], TIMBER, 'wood'); }
    const board = 7; block('Board', [0, top(z0 - board) - 0.3, z0 - board + 0.1], [3, 1.9, 0.16], [0.80, 0.66, 0.30], 'wood');
    let along = board / Math.cos(a), was = 0; [1.15, 0.92, 0.75].forEach((rad, i) => { along += i ? 2 * Math.sqrt(was * rad) - 0.003 : (rad + rad * Math.sin(a) - 0.017) / Math.cos(a); was = rad; const z = z0 - along * Math.cos(a) + rad * Math.sin(a), y = y0 + along * Math.sin(a) + rad * Math.cos(a); add('model:drum', [0, y - rad, z], { name: 'Great drum', ...(rad === 1.15 ? {} : { scale: +(rad / 1.15).toFixed(3) }) }); }); }

  // ---- seven paper lanterns, each a step out of the way
  const paper = (x, y, z) => add('model:paper', [x, y, z], { name: 'Paper lantern', body: 'none', c: { pickup: { give: 'score', amount: 100, reach: 1.0, then: 'sets going', thing: 'Lanterns' }, spin: { speed: 30, axis: 'y' }, light: { color: [1, 0.72, 0.38], strength: 5, range: 5, up: 0.3 } } });
  paper(-3.75, 1.95, 10); paper(3.75, 5.45, -10); paper(-6.4, 3.7, -5); paper(6.2, 7.2, -21.5); paper(-3.7, 9.75, -22.5); paper(-3.75, 8.95, -34); paper(3.75, 12.45, -54);
  add('shape:box', [0, -3, 30], { name: 'Lanterns', body: 'none', p: { size: [0.1, 0.1, 0.1] }, c: { counter: { count: 7, does: 'says', text: 'All seven lanterns. The street is lit.', label: 'Lanterns' } } });
  add('shape:box', [0.4, -3, 30], { name: 'Tumbles', body: 'none', p: { size: [0.1, 0.1, 0.1] }, c: { counter: { count: 10000, does: 'says', text: '', again: true, label: 'Tumbles' } } });

  // ---- soft balls at the foot of the street, and who lives here
  for (const [x, z, r, c, t] of [[-1.6, 24.5, 0.32, RED, CREAM], [1.9, 23.4, 0.42, [0.16, 0.44, 0.46], CREAM], [0.6, 26.2, 0.26, [0.92, 0.72, 0.24], RED], [-2.2, 19.4, 0.36, [0.92, 0.72, 0.24], [0.16, 0.36, 0.36]], [2.2, -3.4, 0.4, RED, CREAM]]) add('shape:softball', [x, z < 10 ? 3.52 : 0.05, z], { p: { radius: r, mass: 0.7, color: c, trim: t } });
  const person = cat.kinds['figure:traveller'] ? 'figure:traveller' : 'figure:wayfarer', folk = (x, i, z, yaw, says, cl) => add(person, [x, LEVELS[i].y, z], { rot: [0, yaw, 0], ...(person === 'figure:traveller' ? { p: { cloth: cl } } : {}), c: { talk: { says, reach: 2.4 } } });
  folk(-3.6, 0, 23.2, 120, 'They built the storehouse at the top of the stair. I said so at the time. Keep to the side, and use the niches.', [0.40, 0.22, 0.15]); folk(4.4, 2, -27.6, -110, 'The mill beam does not stop for anybody. Go with it, not against it.', [0.20, 0.28, 0.20]);
  add(person, [0, 0.05, 29], { name: 'Wayfarer', rot: [0, 180, 0], c: { player: {}, walk: { pace: 5, jump: 6.4 }, ragdoll: { drop: 3, blow: 4, wait: 0.6, dive: true, then: 'sets going', thing: 'Tumbles' } } });
  const done = store.apply(ops, { label: 'Tumbledown' }); if (done?.errors?.length) console.warn('Tumbledown:', done.errors.slice(0, 5)); return store.doc;
}

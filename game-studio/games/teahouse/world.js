// The tea house: a lane of townhouses runs down to a red bridge; behind a wall and a gate lies a garden, and at its foot, on posts over the water,
// a tea house. Everything that was built here was built by rules (engine/build): each house is a rule set and a seed, the lane is one thing with a
// line that can be bent, and what lies about was put there by the rules of dressing. Take any of it apart, roll it again, or clear it.
// And an errand to walk it by: the lady of the house has asked you to tea, and is three things short.
import { newWorld, createStore } from '../../engine/world.js';
import { createTerrain } from '../../engine/terrain.js';
import { KIT } from '../../engine/kit.js';
import { dress, readWorld, streetOps } from '../../engine/build/work.js';
import { smooth } from '../../engine/build/town.js';
import { cast } from '../cast.js';

const QUEST = ['talk Ichiro | Speak with the porter in the lane', 'take Tin of tea | Fetch the tin of tea that waits further down, outside the shops', 'take Jar of water | Cross the red bridge and take the jar of water by the farm\u2019s well', 'take Bundle of charcoal | Find the charcoal by the storehouse', 'reach Garden gate | Take the path up to the gate in the garden wall', 'reach First stone | Go in, and follow the stepping stones', 'talk Rin | To the lady of the tea house, at the end of them'].join('\n');
export function teahouseWorld(cat) {
  const store = createStore(newWorld('The tea house'), cat), r2 = (v) => +v.toFixed(2), RAD = Math.PI / 180, go = (ops) => store.apply(ops, { label: 'Build' });
  const ground = { type: 'meadow', size: 200, vista: 260, grass: 26000, grassTall: 0.6, land: 'valley', relief: 13, scale: 70, level: 30, seed: 4, water: true };
  go(Object.entries({ ...Object.fromEntries(Object.entries(ground).map(([k, v]) => ['ground.' + k, v])), hour: 16.9, 'look.fog': 0.004, 'look.bloom': 0.42, 'look.skyLight': 1.5, 'look.exposure': 1.12, 'look.warmth': 0.06, 'look.autumn': 0.35, 'look.blossom': 0.5,
    'camera.mode': 'follow', 'camera.dist': 6.5, 'camera.pitch': 14, 'game.goal': 'quest', 'game.quest': QUEST, 'game.lives': 0, 'game.title': 'The tea house', 'game.brief': 'You are asked to tea, at the foot of the garden behind the wall. The lady of the house is three things short. Every house here was built by rules.', 'sound.music': 'village', 'sound.tune': 3, 'sound.air': 'meadow' }).map(([k, value]) => ({ op: 'set', id: 'world', path: 'settings.' + k, value })));
  const T = createTerrain(store.doc.settings.ground), H = (x, z) => T.heightAt(x, z), add = (kind, x, z, o = {}) => { const { up = 0, ...rest } = o; return go([{ op: 'add', entity: { kind, pos: [r2(x), r2(H(x, z) + up), r2(z)], ...rest } }])[0].id; };
  // where the water begins and ends on its way south, seen along x
  const bank = (z) => { let a = 0; while (a < 80 && H(a, z) > T.water + 0.04) a += 0.1; let b = a + 1; while (b < 95 && H(b, z) < T.water + 0.04) b += 0.1; return [a, b]; };

  // -- the tea house: its back to the garden, its veranda over the water
  const zt = -22, [shore] = bank(zt), tea = { width: 7.735, depth: 5.005, seed: 1, manner: 'earth', wear: 0.35, lit: 1 }, out = 1.75; const xt = shore + out - tea.depth / 2 - 0.7; go([{ op: 'add', entity: { kind: 'house:teahouse', name: 'Tea house', pos: [r2(xt), r2(H(xt - 3, zt) + 0.06), zt], rot: [0, 90, 0], p: tea } }]);
  // -- its garden: a wall round three sides, the gate towards the lane, stones to the door
  const gx = xt - 19, z0 = zt - 12, z1 = zt + 11.5; add('house:gate', gx + 5.6, z1, { name: 'Garden gate', p: { seed: 3, manner: 'old', width: 1.82, height: 2.5 } });
  add('house:gardenwall', gx, (z0 + z1) / 2, { name: 'Garden wall', rot: [0, 90, 0], p: { seed: 1, width: 23.66, manner: 'earth', height: 1.75 } }); add('house:gardenwall', gx + 9.1, z0, { name: 'Garden wall', p: { seed: 2, width: 18.2, manner: 'earth', height: 1.75 } });
  add('house:gardenwall', gx + 1.9, z1, { name: 'Garden wall', p: { seed: 3, width: 3.64, manner: 'earth', height: 1.75 } }); add('house:gardenwall', gx + 12.7, z1, { name: 'Garden wall', p: { seed: 4, width: 10.92, manner: 'earth', height: 1.75 } });
  const door = [xt - 4.4, zt + 2.6]; for (let i = 0; i < 12; i++) { const t = i / 11, x = gx + 5.6 + (door[0] - gx - 5.6) * t + Math.sin(t * 7) * 0.5, z = z1 - 1.8 + (door[1] - z1 + 1.8) * t; add('part:flatstone', x, z, { name: i ? 'Stepping stone' : 'First stone', rot: [0, (i * 47) % 180, 0], up: -0.1, p: { size: [0.62 + (i % 3) * 0.08, 0.15, 0.5], stuff: 'stone', color: [0.55, 0.54, 0.5] } }); }
  for (const [k, x, z, r] of [['plant:cherry', gx + 4, zt - 6, 40], ['plant:pine', gx + 14.5, z0 + 3, 10], ['plant:willow', shore - 1.6, zt + 8.6, 0], ['plant:bamboo', gx + 2.4, z0 + 2.4, 0], ['plant:shrub', gx + 9.5, zt - 4, 0], ['plant:shrub', gx + 3, zt + 5, 90]]) add(k, x, z, { rot: [0, r, 0] });

  // -- the lane down to the river, the last of it without houses, a path from there to the gate, and the bridge that takes the lane across
  const zb = 9, [b0, b1] = bank(zb), long = Math.max(6, Math.ceil((b1 - b0 + 3.4) / 0.3) * 0.3), bx = (b0 + b1) / 2, end = bx - long / 2 - 0.9, last = end - 11, way = (rules, name, line, wide) => go(streetOps(store.doc, { rules, name, line, houses: 0, way: wide, seed: 1 }).ops);
  const lane = [[-58, 13], [-34, 16], [-12, 8.5], [last, zb]]; go(streetOps(store.doc, { rules: 'street', name: 'Bridge lane', line: lane, houses: 26, sides: 'both', seed: 6, lit: 0.9 }).ops); way('street', 'Way to the bridge', [[last + 0.1, zb], [end, zb]], 4); way('hamlet', 'Path to the garden', [[last + 5, zb - 2.3], [last + 4.4, (zb + z1) / 2], [gx + 5.6, z1 + 1.4]], 1.5);
  add('house:redbridge', bx, zb, { name: 'Red bridge', p: { seed: 1, width: r2(long), depth: 2.2, rise: 1.05 }, up: Math.max(0, H(b0 - 1, zb) - H(bx, zb)) + 0.02 });
  // -- across the water: a farm, its store, a well between them, and somebody keeping watch over the valley
  const fx = b1 + 12; add('house:farmhouse', fx + 4, zb + 9, { name: 'Farmhouse', rot: [0, 190, 0], p: { seed: 5, manner: 'earth' } }); add('house:storehouse', fx + 15, zb + 4, { name: 'Storehouse', rot: [0, 235, 0], p: { seed: 2, storeys: 1, manner: 'boards' } }); add('house:well', fx + 1.5, zb - 3.5, { name: 'Well', p: { seed: 4 } }); add('house:tower', fx + 20, zb - 14, { name: 'Watch tower', rot: [0, 20, 0], p: { seed: 2, storeys: 3 } });
  add('house:plankbridge', bx, 32, { name: 'Plank bridge', p: { seed: 1, width: r2(Math.max(4.2, bank(32)[1] - bank(32)[0] + 2.4)) }, up: 0.05 }); for (const [k, x, z] of [['plant:oak', fx - 3, zb - 13], ['plant:cherry', fx + 12, zb + 16], ['plant:pine', -50, -9], ['plant:oak', -26, -12], ['plant:cherry', -8, 24]]) add(k, x, z);

  // -- whoever plays begins at the top of the lane, in the middle of it, looking down (and what lies about keeps clear of them)
  const top = smooth(lane).find((q) => q.s > 5); add('figure:wayfarer', top.x, top.z, { name: 'You', rot: [0, r2(Math.atan2(top.tx, top.tz) / RAD), 0], c: { player: {}, walk: { pace: 4.4 } } });
  go([{ op: 'set', id: 'world', path: 'settings.camera.yaw', value: r2(((Math.atan2(top.tx, top.tz) / RAD + 180 + 540) % 360) - 180) }]);      // (seen from behind from the first moment on)
  // -- the people, and what the tea still wants. at(s, off): that far down the lane, and to its right by off
  const line = smooth(lane), at = (s, off) => { const q = line.find((v) => v.s >= s) || line[line.length - 1]; return [q.x - q.tz * off, q.z + q.tx * off]; }, face = ([x, z], [tx, tz]) => r2(Math.atan2(tx - x, tz - z) / RAD);
  const folk = (who, name, [x, z], towards, o = {}) => { const c = cast(cat, who, { act: 'idle', ...o.p }); add(c.kind, x, z, { name, rot: [0, face([x, z], towards), 0], p: c.p, ...(o.c ? { c: o.c } : {}) }); };
  const says = (words, persona) => ({ talk: { says: words, reach: 2.8, persona } });
  folk('porter', 'Ichiro', at(13, 1.15), at(9, 0), { c: says('There you are. The lady expects you, but her shelf is bare: she is short of tea, of water and of charcoal. The tin stands outside the shops, further down. The rest is over the red bridge, at the farm.', 'Ichiro carries for the whole lane, knows every door in it and what stands behind it. Broad, slow and good-humoured; counts everything in trips. Knows that the lady of the tea house, Rin, has asked the visitor to tea and lacks a tin of tea (outside the shops, half way down the lane), a jar of water (by the farm\u2019s well, over the red bridge) and a bundle of charcoal (by the farm\u2019s storehouse).') });
  folk('keeper', 'O-Matsu', at(25, -1.3), at(23, 0.4), { c: says('Take the tin, take it. It is the first of this year\u2019s, and paid for.', 'O-Matsu keeps one of the shops half way down the lane and sells tea, sweets and advice. Quick, exact, and fonder of her customers than she lets on. The tin of tea outside her door is for Rin of the tea house, and is paid for. Says that the water of the farm\u2019s well is the only water worth heating.') });
  folk('farmer', 'Sae', [fx + 4.2, zb - 2.2], [fx, zb + 1], { p: { act: 'work' }, c: says('The jar is filled. Mind the bridge, it is steep on this side. The charcoal lies by the storehouse.', 'Sae farms the near fields across the river and draws water for half the lane. Dry, tired and fair. Knows that the jar by the well is for the tea house and that the charcoal lies by the storehouse next to the farm.') });
  folk('fisherman', 'Old Jin', [bx - 0.2, 32], [bx + 6, 33], { p: { act: 'sit' } });
  folk('dancer', 'Rin', [door[0] - 1.0, door[1] + 0.9], [gx + 5.6, z1], { c: says('You found all three. Then sit, and listen to the river while it comes to the boil.', 'Rin has the tea house over the water and asks one guest a day. Still, attentive, amused by hurry. Speaks little and means it. She asked the visitor to tea and is short of a tin of tea, a jar of water and a bundle of charcoal; until all three are here there will be none.') });
  const want = (kind, name, [x, z], o = {}) => add(kind, x, z, { name, body: 'none', c: { pickup: { give: 'nothing', reach: 1.7 } }, ...o }); want('asset:gen_letterbox' in cat.kinds ? 'asset:can' : 'shape:cylinder', 'Tin of tea', at(27.5, -1.35), { scale: 1.6 });
  want('asset:gen_jar' in cat.kinds ? 'asset:gen_jar' : 'prop:jars', 'Jar of water', [fx + 0.2, zb - 1.7]); want('prop:firewood', 'Bundle of charcoal', [fx + 11.4, zb + 1.2]);
  // -- what lies about: the garden by its own rules, the lane and the farm by those of a place that is lived in
  const read = readWorld(store.doc, undefined, KIT), near = (rules, x, z, r, density, seed) => go(dress(store.doc, { rules, near: { x, z, r }, density, seed, read }, undefined, KIT).ops); near('garden', xt - 6, zt, 15, 0.7, 2); near('living', -20, 13, 46, 0.7, 5); near('living', fx + 8, zb + 6, 17, 0.6, 3);
  store.undoStack.length = 0; return store.doc;
}

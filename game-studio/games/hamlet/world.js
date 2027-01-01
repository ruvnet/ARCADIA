// Kawabe hamlet: the riverside village of the game Arcadia grew out of, as a world to play and to change.
// Everything in it is a kind lifted from Kawabe (engine/hamlet: houses, the bell house, the bridge, lanterns, thorns, the animals)
// placed through the same commands the studio uses; the valley and its river are ground settings; the errand is a quest written in
// plain text in the game settings. Move a house, rewrite the quest, add a still one: it is a template, not a fixed game.
import { newWorld, createStore } from '../../engine/world.js';
import { createTerrain } from '../../engine/terrain.js';
import { cast } from '../cast.js';
import { country } from '../../engine/surround.js';

export function hamletWorld(cat) {
  const store = createStore(newWorld('Kawabe hamlet'), cat), ops = [], r1 = (v) => +v.toFixed(1);
  const ground = { type: 'meadow', size: 320, grass: 24000, land: 'valley', relief: 24, scale: 70, level: 30, seed: 4, water: true };
  const quest = ['talk Elder Sato | Speak with Elder Sato at the bell house', 'collect 8 | Gather eight coins about the hamlet', 'reach Bridge | Cross the river by the bridge',
    'clear | Break the hush thorns at the standing stones', 'reach Shrine | Bring word to the shrine'].join('\n');
  for (const [k, v] of Object.entries({ ...Object.fromEntries(Object.entries(ground).map(([k, v]) => ['ground.' + k, v])), hour: 16.2, 'look.dof': 0.18, 'look.bloom': 0.55,
    'camera.mode': 'follow', 'camera.dist': 9.5, 'camera.pitch': 22, 'camera.card': '1.7 2.3 31, -0.7 2.5 6, 50', 'game.goal': 'quest', 'game.balance': true, 'game.quest': quest, 'game.lives': 0, 'game.title': 'Kawabe hamlet',
    'game.brief': 'The hush has taken the standing stones. Find the elder, then do as you are asked.', 'sound.music': 'village', 'sound.tune': 7, 'sound.air': 'meadow' })) ops.push({ op: 'set', id: 'world', path: 'settings.' + k, value: v });
  const T = createTerrain(ground), h = (x, z) => Math.max(T.heightAt(x, z), T.water ?? -1e9);
  // the river runs north to south on the east side: where its bed is at a given z
  const river = (z) => { let bx = 30, by = 1e9; for (let x = 20; x <= 60; x += 0.5) { const y = T.heightAt(x, z); if (y < by) { by = y; bx = x; } } return bx; };
  const add = (kind, x, z, o = {}) => ops.push({ op: 'add', entity: { kind, pos: [r1(x), r1(T.heightAt(x, z) + (o.up || 0)), r1(z)], ...Object.fromEntries(Object.entries(o).filter(([k]) => k !== 'up')) } });

  // -- the street: a row of houses either side of a green, the bell house at its head
  add('hamlet:house', -13, 18, { name: 'Potter\u2019s house', rot: [0, 90, 0] }); add('hamlet:store', -13, 5, { name: 'Store', rot: [0, 90, 0] });
  add('hamlet:school', -14, -9, { name: 'School', rot: [0, 90, 0] }); add('hamlet:tower', -12, -23, { name: 'Watch tower', rot: [0, 90, 0] });
  add('hamlet:house', 14, 19, { name: 'Ferryman\u2019s house', rot: [0, -90, 0] }); add('hamlet:market', 15, 6, { name: 'Market', rot: [0, -90, 0] });
  add('hamlet:teahouse', 15, -8, { name: 'Teahouse', rot: [0, -90, 0] }); add('hamlet:workshop', 16, -22, { name: 'Workshop', rot: [0, -90, 0] });
  add('hamlet:bellhouse', 0, -36, { name: 'Bell house' }); add('hamlet:greattree', 1, -1, { name: 'The great tree', locked: true });
  add('hamlet:house', -27, -22, { name: 'Weaver\u2019s house', rot: [0, 60, 0] }); add('hamlet:kiln', 27, -31, { name: 'Kiln', rot: [0, -40, 0] });
  for (const [x, z] of [[-5, 26], [5, 12], [-5, -2], [5, -15], [-4, -27], [4, -29]]) add('hamlet:lantern', x, z);
  add('hamlet:brazier', -3.2, -31.5, { p: { lit: true } }); add('hamlet:brazier', 3.2, -31.5, { p: { lit: true } });
  add('hamlet:waymark', 2.6, 33, { name: 'South waymark', rot: [0, 180, 0] }); add('hamlet:sign', -2.4, 31, { rot: [0, 160, 0] }); add('hamlet:jizo', 6.5, 30.5, { rot: [0, 200, 0] });
  // -- the west: fields, the spring, the old mine up in the hill
  add('hamlet:field', -28, 22); add('hamlet:field', -28, 13, { rot: [0, 4, 0] }); add('hamlet:field', -37, 18, { rot: [0, -6, 0] });
  add('hamlet:spring', -26, -2, { name: 'Spring' }); add('hamlet:mine', -50, -12, { name: 'Old mine', rot: [0, 90, 0] }); add('hamlet:glass', -46, -24, { p: { crystals: 7 } });
  add('hamlet:beacon', -44, 34, { name: 'Beacon' });
  // -- the river: the mill, the pier, and the one bridge
  const zb = -4, xb = river(zb), xm = river(12), xp = river(26);
  add('hamlet:bridge', xb, zb, { name: 'Bridge', up: 0.05, p: { length: 11 } }); add('hamlet:mill', xm - 10.5, 12, { name: 'Mill', rot: [0, -90, 0] });
  add('hamlet:pier', xp - 7.2, 26, { name: 'Pier', rot: [0, 90, 0] }); add('hamlet:toro', xb - 8.2, zb - 2.4, { p: { lit: true } }); add('hamlet:toro', xb - 8.2, zb + 2.4, { p: { lit: true } });
  add('hamlet:jizo', xb - 10, zb + 6, { rot: [0, 100, 0] });
  // -- the far bank: the shrine, the graves, and the standing stones the hush has taken
  const xs = xb + 22;
  add('hamlet:shrine', xs, zb - 1, { name: 'Shrine', rot: [0, -90, 0] }); add('hamlet:toro', xs - 5.5, zb - 4, { p: { lit: true } }); add('hamlet:toro', xs - 5.5, zb + 2, { p: { lit: true } });
  add('hamlet:graves', xb + 15, 16, { name: 'Graves', rot: [0, -80, 0] });
  const sx = xb + 20, sz = -30; add('hamlet:stones', sx, sz, { name: 'Standing stones' });
  for (const [dx, dz, ry] of [[-5, 1.5, 80], [0.5, 5.2, 0], [5.2, -0.5, 95], [-0.8, -5.4, 10]]) add('hamlet:thorn', sx + dx, sz + dz, { name: 'Hush thorn', rot: [0, ry, 0] });
  for (const [dx, dz] of [[-3.6, -3.4], [3.8, 3.6]]) add('hamlet:knot', sx + dx, sz + dz, { name: 'Hush knot' });
  const quiet = (x, z, o) => { const c = cast(cat, 'stone', {}, 'figure:still'); add(c.kind, x, z, { ...o, p: c.p, ...(c.kind === 'figure:still' ? {} : { c: { walk: { pace: 2.2 }, bot: { mode: 'chase', sight: 9 }, health: { hp: 2, points: 5 } } }) }); };      // (one of the still)
  quiet(sx - 7, sz + 6, { name: 'Still one', rot: [0, 120, 0] }); quiet(sx + 6.5, sz - 5, { name: 'Still one', rot: [0, -60, 0] });
  // -- the people
  const folk = (who, x, z, o) => { const c = cast(cat, who, o.p); add(c.kind, x, z, { ...o, p: c.p }); };      // (each played by one of the cast, else by a villager of the trade)
  add('figure:wayfarer', 0, 24, { name: 'Wayfarer', rot: [0, 180, 0], c: { player: {}, walk: { pace: 5.2 }, health: { hp: 5 } } });
  folk('crane', 0, -30.5, { name: 'Elder Sato', p: { role: 'elder', act: 'idle' }, c: { talk: { says: 'You came. The stones across the river have gone quiet, and the thorns grow where no thorn grew. Gather what the hamlet can spare, cross by the bridge, and break them.', reach: 3, persona: 'Elder of the riverside hamlet of Kawabe and keeper of its bell house. Old, grave and kind; speaks in short, measured sentences and never hurries. Has watched the standing stones across the river all his life and knows they fell silent this season, when the hush thorns grew over them. Believes the wayfarer was sent for. Knows the coins are scattered about the hamlet, that the river is crossed by the bridge, that thorns break under a staff, and that word must be carried to the shrine when it is done.' } } });
  folk('weaver', 11.2, 6, { name: 'Aiko', rot: [0, -90, 0], p: { role: 'weaver', hue: 3, act: 'talk' }, c: { talk: { says: 'Coins turn up in odd corners here. Look along the street, by the mill, and out on the pier.', reach: 2.6, persona: 'The hamlet\'s weaver, quick and cheerful, fond of gossip and of her loom. Notices everything from her doorway on the street. Knows where coins tend to turn up: along the street, by the mill, out on the pier. Thinks the elder worries too much, but does not like the quiet from across the river either. Speaks lightly, teases a little, and is glad of company.' } } });
  folk('porter', 12.4, -22, { name: 'Daichi', rot: [0, -90, 0], p: { role: 'smith', hue: 1, act: 'work' }, c: { talk: { says: 'Three blows and a thorn is kindling. Try your staff on the straw men first.', reach: 2.6, persona: 'The hamlet\'s smith, broad and blunt, a man of few words who would rather be at his anvil. Set up the straw men by the forge so that people could practise a staff blow. Knows that a hush thorn takes three good blows, and that they grow thick round the standing stones across the bridge. Gruff, but he wants the wayfarer to come back in one piece.' } } });
  folk('farmer', -24, 17, { name: 'Jun', rot: [0, 70, 0], p: { role: 'farmer', hue: 2, act: 'forage' } }); folk('dancer', 3.4, 4.5, { name: 'Mei', rot: [0, 200, 0], p: { role: 'child', hue: 4, act: 'wave' } });
  folk('keeper', -9.6, 5, { name: 'Storekeeper', rot: [0, 90, 0], p: { role: 'merchant', hue: 5, act: 'idle' }, c: { talk: { says: 'A blossom mends what a thorn tears. There are some under the great tree.', reach: 2.6, persona: 'Keeps the hamlet\'s only store. Careful, polite and always counting; sees the world as what can be mended and what it costs. Knows that a blossom mends what a thorn tears, and that blossoms grow under the great tree. Has heard that a pearl lies somewhere out of the way for whoever goes looking, though not where. Would like the coins found, since the hamlet\'s errand needs them.' } } });
  for (const [x, z] of [[19.5, -17.5], [21, -19.5], [19.8, -21.6]]) add('hamlet:target', x, z, { rot: [0, -70, 0] });
  // -- what there is to find: coins along the ways people walk, blossoms where it is quiet, a pearl for going out of the way
  for (const [x, z] of [[0, 17], [-2.5, 9], [2.5, 2], [-7, -6], [7, -12], [0, -20], [-20, 6], [xm - 6, 7], [xm - 5.5, 17], [xp - 9, 26], [xb - 12, zb], [-22, -16]]) add('hamlet:coin', x, z, { up: 0.5 });
  for (const [x, z] of [[3.5, -3.5], [-1.8, 1.6], [xs - 3, zb + 5], [sx - 9, sz + 10], [-24.5, 1.5]]) add('hamlet:blossom', x, z, { up: 0.35 });
  ops.push({ op: 'add', entity: { kind: 'hamlet:pearl', pos: [r1(xp - 1.2), r1(Math.max(T.heightAt(xp - 1.2, 26), T.water) + 1.2), 26], name: 'Pearl' } });
  add('hamlet:pearl', -47.5, -12, { name: 'Pearl', up: 0.6 }); add('hamlet:pearl', xs + 4.5, zb - 1, { name: 'Pearl', up: 0.6 });
  // -- who else lives here
  add('hamlet:heron', xm - 5.2, 22, { rot: [0, 80, 0] }); add('hamlet:deer', -34, 2, { rot: [0, 40, 0], p: { stag: true } }); add('hamlet:deer', -37, 5.5, { rot: [0, 100, 0] });
  add('hamlet:fox', -31, 27, { rot: [0, -30, 0] }); add('hamlet:hare', -20, -8, { rot: [0, 150, 0] }); add('hamlet:hare', 8, 27, { rot: [0, -120, 0] });
  add('hamlet:tanuki', 19.5, -4.5, { rot: [0, 30, 0] }); add('hamlet:owl', xs - 2.6, zb + 6.5, { rot: [0, -100, 0], up: 0.1 });
  // -- what the people of the place have about them: a well on the green, a stall and a cart by the market, wood for the winter, a boat at the pier, somebody of straw in the fields
  const lake = T.water ?? 0;
  add('asset:gen_well', -7.2, 12.4, { name: 'Well' }); add('asset:gen_stall', 9.4, 10.6, { name: 'Market stall', rot: [0, -90, 0] }); add('asset:gen_cart', 9.2, 15.4, { name: 'Cart', rot: [0, 150, 0] });
  add('asset:gen_barrels', -9.2, 0.6, { name: 'Barrels', rot: [0, 40, 0] }); add('asset:gen_woodshed', -20.5, -27, { name: 'Woodshed', rot: [0, 60, 0] }); add('asset:gen_jar', 11.6, -11.4, { name: 'Water jar' }); add('asset:gen_letterbox', -4.4, 32.4, { name: 'Letterbox', rot: [0, 150, 0] });
  add('asset:gen_scarecrow', -28, 17.6, { name: 'Scarecrow', rot: [0, 70, 0] }); add('asset:gen_scarecrow', -40.5, 14, { name: 'Scarecrow', rot: [0, 20, 0] });
  add('asset:gen_guardian', xs - 7.6, zb - 3.4, { name: 'Guardian', rot: [0, -90, 0] }); add('asset:gen_guardian', xs - 7.6, zb + 1.6, { name: 'Guardian', rot: [0, -90, 0] }); add('asset:gen_basin', xs - 9.4, zb - 6.2, { name: 'Water basin', rot: [0, -60, 0] });
  add('asset:gen_lantern', 11.4, -4.6, { name: 'Stone lantern', rot: [0, -90, 0] }); add('asset:gen_shrine', -8.4, 27.6, { name: 'Wayside shrine', rot: [0, 110, 0] });
  ops.push({ op: 'add', entity: { kind: 'asset:gen_riverboat', pos: [r1(xp - 2.6), +(lake - 0.3).toFixed(2), 29.4], rot: [0, 12, 0], body: 'fixed', name: 'River boat', c: {} } });
  // -- a horse at the south end, who may be ridden; trees that somebody planted, each grown for its place
  add('animal:horse', -8.6, 36.5, { name: 'Kiso', rot: [0, 130, 0], c: { ride: { wander: 0 } } }); add('build:trough', -11.2, 38, { rot: [0, 40, 0] }); add('item:bale', -10.6, 34.4, { rot: [0, 15, 0] });
  add('tree:cherry', -6.6, 21.4, { p: { seed: 3, age: 62, size: 0.78, shed: 6 } }); add('tree:cherry', 7.4, 24.6, { p: { seed: 11, age: 50, size: 0.72, shed: 4 } }); add('tree:maple', 9.6, -13.4, { p: { seed: 2, age: 55, season: 'autumn' } });
  add('tree:willow', r1(xm - 4.6), 1.5, { p: { seed: 3, age: 60, size: 0.85 } }); add('tree:willow', r1(xp - 7), 33.5, { p: { seed: 7, age: 52, size: 0.8 } });
  add('tree:blackpine', xs - 4.2, zb - 8.4, { p: { seed: 4, age: 88, size: 1.05 } }); add('tree:bamboo', xs + 5.6, zb + 7.6, { p: { seed: 2, size: 0.85 } }); add('tree:bamboo', xs + 7.4, zb + 3.4, { p: { seed: 5, size: 0.8 } });
  // -- the country round it: the ways people walk, trodden into the grass, woods in layers, hills behind them, soft air (engine/surround.js)
  const ways = [[[0, 40], [0.5, 26], [-1.5, 12], [-3.5, 1], [-3, -10], [0, -24], [0, -33]], [[-3.5, 1], [-10, 3.5]], [[-1.5, 12], [-14, 10], [-23, 18]], [[-3, -6], [6, -5], [16, -3], [xb - 6, zb]], [[0, 19], [10, 13], [xm - 7, 12]], [[0.5, 26], [12, 27], [xp - 8, 26]], [[xb + 6, zb], [xs - 6, zb - 1]], [[xb + 10, zb - 1], [sx - 3, sz + 8]], [[-3, -10], [9, -18], [16, -18]]];
  ops.push(...country({ season: 'spring', ways, open: 50, wide: 158, seed: 9, life: 0 }));
  for (const [x, z, t] of [[-3.4, 30.5, 90], [-3.4, 33.6, 90], [3.6, 36.4, 90]]) add('road:fence', x, z, { rot: [0, t, 0], body: 'fixed' });
  add('nature:belt', 0, 0, { name: 'Woods', locked: true, p: { inner: 46, outer: 150, far: 158, trees: 0, boulders: 40, shrubs: 220, flowers: 420, farTrees: 60, seed: 9 } });
  store.apply(ops, { label: 'Raise the hamlet' });
  store.doc.meta.notes = 'Kawabe\u2019s hamlet as a template. The quest is five lines of text in the game settings; every building, lantern, animal and thorn is a thing you can move, copy or delete.';
  return store.doc;
}

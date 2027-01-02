// The templates: worlds to start from. A place is somewhere to be; a game has a goal. Each is built through the command layer,
// so a template is nothing a person or Claude could not have made in the studio, and all of it can be changed.
import { around, inhabit } from '../engine/surround.js';
import { newWorld, createStore, repair } from '../engine/world.js';
import { yardWorld } from './yard/world.js';
import { dashWorld } from './dash/world.js';
import { circuitWorld } from './circuit/world.js';
import { kestrelWorld } from './kestrel/world.js';
import { saltmarshWorld } from './saltmarsh/world.js';
import { passWorld } from './pass/world.js';
import { driftWorld, hallWorld } from './drift/world.js';
import { samplesWorld } from './samples/world.js';
import { arboretumWorld } from './arboretum/world.js';
import { snowedWorld } from './snowed/world.js';
import { warmWorld } from './warm/world.js';
import { deepWorld } from './deep/world.js';
import { powderWorld, outrunWorld } from './powder/world.js';
import { ringsWorld } from './rings/world.js';
import { workshopWorld } from './workshop/world.js';
import { alleyWorld } from './alley/world.js';
import { overlookWorld } from './overlook/world.js';
import { tollWorld } from './toll/world.js';
import { flatWorld } from './flat/world.js';
import { matWorld } from './mat/world.js';
import { hamletWorld } from './hamlet/world.js';
import { kawabeWorld } from './kawabe/world.js';
import { festivalWorld } from './festival/world.js';
import { slingWorld } from './sling/world.js';
import { arenaWorld } from './arena/world.js';
import { settleWorld } from './settle/world.js';
import { depotWorld } from './depot/world.js';
import { keeperWorld } from './keeper/world.js';
import { lockWorld } from './lock/world.js';
import { nightWorld } from './night/world.js';
import { straitWorld } from './strait/world.js';
import { lifeboatWorld } from './lifeboat/world.js';
import { surfWorld } from './surf/world.js';
import { pointWorld, reefWorld, townWorld, duskWorld, bankWorld, coveWorld } from './surf/places.js';
import { koiWorld } from './koi/world.js';
import { longroadWorld } from './longroad/world.js';
import { groveWorld } from './grove/world.js';
import { pastureWorld } from './pasture/world.js';
import { paddockWorld } from './paddock/world.js';
import { tumbleWorld } from './tumble/world.js';
import { teahouseWorld } from './teahouse/world.js';

const small = (name, things) => (cat) => { const s = createStore(newWorld(name), cat); s.apply(things.map((entity) => ({ op: 'add', entity }))); return s.doc; };

export const TEMPLATES = [
  { id: 'yard', name: 'The yard', kind: 'place', blurb: 'A loading yard at the edge of a meadow. Walk, swing the staff, knock things about.', make: yardWorld },
  { id: 'dash', name: 'Dockside dash', kind: 'game', blurb: 'A side-on run along container tops, out on a harbour mole: gaps, lifts, spikes, a still one, a flag.', make: dashWorld, bot: 'runner' },
  { id: 'circuit', name: 'Quayside circuit', kind: 'game', blurb: 'Three laps round a quay against three other cars.', make: circuitWorld, bot: 'driver' },
  { id: 'kestrel', name: 'Kestrel Ridge', kind: 'game', blurb: 'Two kilometres of road through the hills, six cars to choose from and set up, and twelve things to drive for: licence tests, races, lap times against your own ghost, a drift and a championship.', make: kestrelWorld, bot: 'driver' },
  { id: 'drift', name: 'Driftstone', kind: 'game', blurb: 'Five islands in the air with bridges between them, and no mesh in any of it: the ground is a page of maths. Twelve stars to find.', make: driftWorld, bot: 'finder' },
  { id: 'endless', name: 'The hall without end', kind: 'game', blurb: 'A floor, a column and a hole in the roof, each said once and repeated for ever. Seven lights are standing in it somewhere.', make: hallWorld, bot: 'finder' },
  { id: 'pass', name: 'Fernholt Pass', kind: 'game', blurb: 'A mountain road under old trees: two lanes, steel rails close by, broken sunlight on the asphalt and mist in the gorge. Races for three, races for six, and lap times against your own ghost.', make: passWorld, bot: 'driver' },
  { id: 'saltmarsh', name: 'Saltmarsh', kind: 'game', blurb: 'The second circuit: fast and flat between lagoons in the evening, with a straight of half a kilometre, a banked bend that never seems to end, and eleven things to drive for.', make: saltmarshWorld, bot: 'driver' },
  { id: 'longroad', name: 'The long road', kind: 'game', blurb: 'Five letters, five gates, three and a half kilometres: fields, a river, woods, a pass, and the light is going.', make: longroadWorld, bot: 'carrier' },
  { id: 'rings', name: 'Island rings', kind: 'game', blurb: 'A seaplane and eleven rings: up a channel between cliffs, round the head of an island, and home over its hills.', make: ringsWorld, bot: 'driver' },
  { id: 'surf', name: 'First light', kind: 'game', blurb: 'Surf a bay under a headland as the sun comes up behind the waves. Three minutes, your best two waves count, and the first one teaches you how.', make: surfWorld, bot: 'surfer', goals: 5 },
  { id: 'point', name: 'The long point', kind: 'game', blurb: 'A long wave that peels from the end of a headland right across the bay, late in the afternoon. A trick run: three minutes, and 40,000 points to make out of turns, flights and whatever you can join together.', make: pointWorld, bot: 'surfer', goals: 5 },
  { id: 'reef', name: 'Glass reef', kind: 'game', blurb: 'A short, fast, hollow wave over a reef, at noon, in water you can see the bottom through. Five things to do, one after another, and five minutes to do them in: most of them happen under the lip.', make: reefWorld, bot: 'surfer', goals: 5 },
  { id: 'town', name: 'Town beach', kind: 'game', blurb: 'Two peaks that break both ways before a seafront, and four others out there with you. Short rides, one after another: two and a half minutes to make 30,000 points.', make: townWorld, bot: 'surfer', goals: 5 },
  { id: 'cove', name: 'Spray cove', kind: 'game', blurb: 'A ski of your own, and a cove with waves standing up across it. Ride out at them and fly: spin it, flip it, roll it, and bring it down the way it left. Three minutes; tricks close together count many times over, and 20,000 points wins it.', make: coveWorld, bot: 'surfer', goals: 5 },
  { id: 'bank', name: 'Thunder bank', kind: 'game', blurb: 'Waves as high as a house, far out over a bank on a cold bright morning, and a ski to tow you in: nobody paddles into these. Hold the rope as the set comes, let go as the wave lifts you, and stay ahead of it. Four minutes; your best two waves count.', make: bankWorld, bot: 'surfer', goals: 5 },
  { id: 'dusk', name: 'Last light', kind: 'game', blurb: 'Low, slow rollers as the sun goes down behind the land, a long board, and a fire on the beach. Four minutes, long rides, and nothing to hurry for.', make: duskWorld, bot: 'surfer', goals: 5 },
  { id: 'strait', name: 'The strait', kind: 'game', blurb: 'Sail a small boat round a channel between two islands, through the gates and past the rocks, against two others. Late light, real waves.', make: straitWorld, bot: 'driver' },
  { id: 'lifeboat', name: 'Lifeboat', kind: 'game', blurb: 'A gale, a ship on the rocks, and her people in five rafts on the far side of an island. Take the lifeboat out round the head, steer for the orange smoke, and bring them all home.', make: lifeboatWorld, bot: 'skipper' },
  { id: 'pasture', name: 'The high pasture', kind: 'game', blurb: 'Tall summer grass that parts as you walk, a mown path to a hut, a stream. A girl has lost three things in it, and where she ran it still lies flat.', make: pastureWorld, bot: 'quester' },
  { id: 'paddock', name: 'The paddock', kind: 'game', blurb: 'A bay horse, a ring with six low fences and a clock. Mount, find your pace, and jump the round; then gallop out over the open land.', make: paddockWorld, bot: 'rider' },
  { id: 'teahouse', name: 'The tea house', kind: 'game', blurb: 'You are asked to tea: down a lane of townhouses, over a red bridge, through a garden gate. Every house was built by rules.', make: teahouseWorld, bot: 'quester' },
  { id: 'depot', name: 'The depot', kind: 'place', blurb: 'Racks of cartons, ladders, lockers, a place to sit: every model in it is one of NVIDIA’s, at its true size and weight.', make: depotWorld },
  { id: 'workshop', name: 'The workshop', kind: 'place', blurb: 'Fourteen things modelled from simple shapes: a crate, a rocket, a fox, a car. Open one and change it.', make: workshopWorld },
  { id: 'sling', name: 'Yard sling', kind: 'game', blurb: 'A sling in a farmyard, eight throws, and stacks of real cartons, crates and tyres with cones on top. Knock every one down.', make: slingWorld, bot: 'slinger' },
  { id: 'arena', name: 'Meadow ring', kind: 'game', blurb: 'Last one standing: seven round an old watch post in the hills, a wall of light that closes in, farmsteads to hide in, and walls you raise yourself.', make: arenaWorld, bot: 'fighter' },
  { id: 'settle', name: 'Kawabe settlement', kind: 'game', blurb: 'A house, a field and four people in a river valley. Build, feed and house them, and a hamlet becomes a town.', make: settleWorld, bot: 'settler' },
  { id: 'festival', name: 'Festival night', kind: 'game', blurb: 'A game made of music. The drum in the shrine court is yours: strike it in time with the flute, deep strokes and strokes on the rim. The tune is the level, and it is yours to change.', make: festivalWorld, bot: 'drummer', seconds: 120 },
  { id: 'kawabe', name: 'Kawabe', kind: 'game', blurb: 'A river valley where the year has stood still, and twelve people who live there and think for themselves. Wake four season shrines with a bell, a staff or a word, put up a house for whoever comes next, and watch the whole valley turn.', make: kawabeWorld, bot: 'wayfarer', seconds: 1200 },
  { id: 'hamlet', name: 'Kawabe hamlet', kind: 'game', blurb: 'The riverside village Arcadia grew out of. Find the elder, gather coins, cross the bridge, break the hush thorns, reach the shrine.', make: hamletWorld, bot: 'quester' },
  { id: 'keeper', name: 'The gatekeeper', kind: 'game', blurb: 'A keeper, a riddle and a gate. Inside Claude you must talk your way through; anywhere else he lets you pass.', make: keeperWorld, bot: 'quester' },
  { id: 'lock', name: 'Lock and key', kind: 'game', blurb: 'A plate that opens a door, a knot of thorn that has swallowed a key, a gate that wants it. Each thing sets off the next.', make: lockWorld, bot: 'quester' },
  { id: 'night', name: 'The long night', kind: 'game', blurb: 'Three waves come for the shrine on a clock. A bell that is a timer, a tally that is a counter, and a staff.', make: nightWorld, bot: 'quester' },
  { id: 'koi', name: 'The koi garden', kind: 'game', blurb: 'First light in a tea garden: koi, a waterfall, petals, mist in the bamboo. Find what the keeper has mislaid, and feed the fish.', make: koiWorld, bot: 'quester' },
  { id: 'mat', name: 'The mat', kind: 'game', blurb: 'Three rounds of hands and feet in a practice yard at dusk. The moves are filmed ones: hooks, kicks, ducks. Press in time and they join up.', make: matWorld, bot: 'boxer' },
  { id: 'toll', name: 'The toll', kind: 'game', blurb: 'Three people hold a misty lane at dawn, and want paying. Fight along it by lantern light, fists and feet, up to the gate.', make: tollWorld, bot: 'boxer' },
  { id: 'alley', name: 'The alley', kind: 'game', needs: 'set:alley', blurb: 'A misty village lane at dawn, built and lit beforehand: baked light, lanterns, a camera at the shoulder. Walk it to the waymark beyond the gate.', make: alleyWorld, bot: 'quester' },
  { id: 'grove', name: 'Under the cherries', kind: 'game', blurb: 'A river valley in the week the cherries fall: every tree in it is grown, and no two along the path are alike. Walk from the pine to the oldest of them.', make: groveWorld, bot: 'quester' },
  { id: 'overlook', name: 'The overlook', kind: 'game', blurb: 'A spur high on a mountainside in late light: hills in a sea of cloud, a walled town on the plain, ranges to the horizon. Walk out to the cairn and look.', make: overlookWorld, bot: 'quester' },
  { id: 'tumble', name: 'Tumbledown', kind: 'game', blurb: 'A village street that is one long stair, and everything carried up it is coming down again. Climb through curtains, barrels, beams and logs to the bell; if you are hit, you go down with them.', make: tumbleWorld, bot: 'climber' },
  { id: 'flat', name: 'The flat', kind: 'game', blurb: 'The top floor of an old town block on the day of a move, cut open like a model and lit by a low sun. Three things are still to be fetched before the van comes, and the furniture does not want you to have them. Fights are played in turns.', make: flatWorld, bot: 'housemate' },
  { id: 'deep', name: 'One breath', kind: 'game', blurb: 'A low island with a reef round it, and nine pearls on the sea\u2019s bed. Each lets you stay under a little longer, and the last lie where you need that.', make: deepWorld, bot: 'diver' },
  { id: 'warm', name: 'Leaf fall', kind: 'game', blurb: 'An autumn mountain and a wing to hang beneath. Run off the jetty, look for leaves that turn in the air and go up with them, and fly through nine stars to the field at the foot.', make: warmWorld, bot: 'glider' },
  { id: 'powder', name: 'First chair', kind: 'game', blurb: 'Down a mountain in new snow on a board: kickers, rails, turns, grabs and flips, named and counted as they run together. Ilse is ahead of you.', make: powderWorld, bot: 'snowboarder' },
  { id: 'outrun', name: 'Let go', kind: 'game', blurb: 'A loaded face, one way down, and the whole of it lets go behind you. Stay ahead of the avalanche to the arch at the foot.', make: outrunWorld, bot: 'snowboarder' },
  { id: 'snowed', name: 'The light in the window', kind: 'game', blurb: 'A winter\u2019s night, new snow a hand deep, and a house with its lamp left on. Find three logs, go up to the door; your trail stays behind you until the snow has filled it.', make: snowedWorld, bot: 'quester' },
  { id: 'arboretum', name: 'The arboretum', kind: 'game', blurb: 'Sixteen trees in a park, each grown from a page of numbers by the way of EZ-Tree. Walk the gravel, read the posts, find eight gold leaves; then open a tree and change its numbers.', make: arboretumWorld, bot: 'finder' },
  { id: 'samples', name: 'The sample room', kind: 'place', blurb: 'Twelve materials put together from blocks, on walls, balls and steps. Look at them closely, open the blocks of one, and change it.', make: samplesWorld },
  { id: 'meadow', name: 'Empty meadow', kind: 'place', blurb: 'Grass, trees and a wayfarer. Somewhere to start from nothing.',
    make: small('A meadow', [{ kind: 'nature:belt', pos: [0, 0, 0], p: { inner: 14, outer: 46 } }, { kind: 'figure:wayfarer', pos: [0, 0, 3], rot: [0, 180, 0] }]) },
  { id: 'slab', name: 'Bare slab', kind: 'place', blurb: 'A concrete slab in a meadow: a clean floor to build on.',
    make: small('A bare slab', [{ kind: 'build:slab', pos: [0, 0, 0], p: { size: [20, 14] } }, { kind: 'nature:belt', pos: [0, 0, 0], p: { inner: 18, outer: 46 } }, { kind: 'figure:wayfarer', pos: [0, 0, 4], rot: [0, 180, 0] }]) },
];
// What grows in each: blades and grown trees (engine/grass, engine/grow), by the mixture that suits the place. mix, tall and season as in settings.ground. (A world that
// says for itself how its ground is grown, such as the high pasture, is left as it is; nobody's own worlds are touched: this is only what these are made with.)
const GREEN = {
  arboretum: ['lawn', 1.1], samples: ['lawn', 1.2],  yard: ['meadow', 0.8], rings: ['pasture', 1.4], strait: ['alpine', 1.6], lifeboat: ['alpine', 1.3], paddock: ['pasture', 0.9], depot: ['pasture', 1.2], workshop: ['lawn', 1.6], sling: ['lawn', 1.8], arena: ['pasture', 1.1], settle: ['pasture', 0.8], hamlet: ['pasture', 1.3],
  keeper: ['meadow', 0.75], lock: ['meadow', 0.7], night: ['meadow', 0.8], koi: ['lawn', 1.5], teahouse: ['lawn', 1.2], mat: ['lawn', 1.3], grove: ['pasture', 1.3], overlook: ['alpine', 1.7], tumble: ['pasture', 1.2], meadow: ['meadow', 1], slab: ['meadow', 0.9],
};
for (const t of TEMPLATES) if (GREEN[t.id]) { const { make } = t, [mix, tall] = GREEN[t.id]; t.make = (cat) => { const doc = make(cat), s = doc.settings; if (s.look.grass !== 'blades') { s.look.grass = 'blades'; s.ground.mix = mix; s.ground.grassTall = tall; s.ground.grass = Math.max(s.ground.grass, 24000); } s.look.trees = 'grown'; return doc; }; }
// Who is played, where a world only says "somebody with a staff" (figure:wayfarer): one of the people who came with surfaces of their own (cast.js), staff in hand. A build
// without them keeps the wayfarer.
const WHO = { deep: 'courier', warm: 'pilot', powder: 'pilot', outrun: 'courier', snowed: 'traveller', arboretum: 'traveller', samples: 'courier', yard: 'dockhand', depot: 'dockhand', slab: 'dockhand', dash: 'reed', workshop: 'courier', pasture: 'reed', hamlet: 'traveller', keeper: 'scout', lock: 'reed', night: 'swordsman', koi: 'weaver', teahouse: 'traveller', meadow: 'traveller' };
for (const t of TEMPLATES) if (WHO[t.id]) { const { make } = t; t.make = (cat) => {
  const doc = make(cat), kind = 'figure:' + WHO[t.id], e = doc.order.map((id) => doc.entities[id]).find((x) => x.kind === 'figure:wayfarer'); if (!e || !cat.kinds[kind]?.person) return doc;
  const pace = e.p?.pace || 5.2; e.kind = kind; e.p = { ...Object.fromEntries(Object.entries(cat.kinds[kind].params).map(([k, f]) => [k, Array.isArray(f.d) ? f.d.slice() : f.d])), staff: !/^(koi|teahouse|powder|outrun|warm)$/.test(t.id) }; e.c = { player: {}, walk: { pace }, ...(e.c || {}) }; return repair(doc, cat).doc; }; }
// What lies round each: air one can see depth in, ranges on the horizon, woods in layers (engine/surround.js). woods: false: only the air. (The hamlet lays its own; the last light of the evening surf and the islands in the air keep their own skies.)
const CLEAR = { 'look.fog': 0.0026, 'look.mist': 0, 'look.contrast': 1.1 };      // (a yard is looked across, not into)
const ROAD = { 'look.fog': 0.0022, 'look.mist': 0, 'look.contrast': 1.1, 'look.keyLight': 1.9, 'look.skyLight': 1.35, 'look.ranges': 0.9 };      // (and so is a circuit, at speed)
// at sea: the sky's own light, far coasts, no mist; what was sown and how the land is grown stays as it is
const SEA = (hour, more = {}) => ({ season: 'summer', woods: false, keep: ['ground.season', 'look.trees', 'look.grass', 'look.autumn', 'look.snow'], set: { 'look.fog': 0.0016, 'look.mist': 0, 'look.ranges': 0.6, 'look.airHaze': 2.2, 'look.keyLight': 1.7, 'look.skyLight': 1.3, 'look.exposure': 1.05, 'look.contrast': 1.06, 'look.warmth': 0.08, 'look.vibrance': 0.22, hour, ...more } });
const ROUND = {
  lifeboat: SEA(17.3, { 'look.ranges': 0, 'look.airHaze': 4, 'look.fog': 0.0022, 'look.keyLight': 1.9 }),
  arena: { season: 'summer', open: 62, seed: 5 }, keeper: { season: 'autumn', open: 40, seed: 7 }, lock: { season: 'spring', open: 38, seed: 8 }, mat: { season: 'autumn', open: 34, seed: 12 }, meadow: { season: 'spring', open: 34, seed: 2 }, night: { season: 'summer', open: 34, seed: 6, set: { 'look.lampLight': 1.05 } },
  festival: { season: 'summer', open: 40, seed: 4, set: { 'look.nights': 0.45, 'look.lampLight': 0.9, 'look.exposure': 1 } }, paddock: { season: 'summer', open: 95, wide: 220, seed: 3 }, samples: { season: 'summer', open: 44, seed: 9, set: CLEAR }, slab: { season: 'spring', open: 36, seed: 11 }, sling: { season: 'autumn', open: 52, seed: 13, set: CLEAR }, yard: { season: 'summer', open: 58, seed: 14, set: CLEAR },
  workshop: { season: 'spring', open: 44, seed: 15 }, depot: { season: 'autumn', open: 62, seed: 16, set: CLEAR }, pasture: { season: 'summer', woods: false }, settle: { season: 'summer', woods: false }, tumble: { season: 'spring', woods: false }, kawabe: { season: 'spring', woods: false }, longroad: { season: 'summer', woods: false }, circuit: { season: 'summer', woods: false, set: CLEAR },
  kestrel: { season: 'summer', woods: false, set: ROAD }, saltmarsh: { season: 'autumn', woods: false, set: { ...ROAD, 'look.warmth': 0.18, 'look.autumn': 0.35 } }, pass: { season: 'summer', woods: false, set: { ...ROAD, 'look.fog': 0.006, 'look.mist': 0.004, 'look.warmth': 0.12 } },
  surf: SEA(6.9, { 'look.sunHaze': 0.9 }), point: SEA(15.6), reef: SEA(11.8, { 'look.airHaze': 1.5 }), town: SEA(9.4), cove: SEA(10.4, { 'look.airHaze': 1.5 }), bank: SEA(8.3), strait: SEA(16.4, { 'look.ranges': 0.9 }), rings: SEA(14.7, { 'look.ranges': 0.9 }), dash: SEA(7.7, { 'look.ranges': 0.5 }),
  teahouse: { season: 'spring', woods: false, set: { ...CLEAR, 'look.sunHaze': 0.7 } }, koi: { season: 'spring', woods: false, set: { 'look.fog': 0.003 } }, grove: { season: 'spring', woods: false, set: { 'look.fog': 0.0028, 'look.mist': 0.004 } }, arboretum: { season: 'autumn', woods: false, set: { 'look.autumn': 0, 'look.fog': 0.0028, 'look.mist': 0, 'look.warmth': 0.12, 'look.airHaze': 3 } },
};
// Who lives there (engine/surround.js, animalsFrom): [kind, how many, metres from where the player begins, to which side in degrees (0 straight ahead, + to the right), more]
const LIVES = {
  meadow: [['deer', 4, 17, -17, { range: 5 }], ['hare', 3, 11, 30, { range: 3 }], ['butterfly', 8, 8, -10], ['crow', 4, 24, 30, { aloft: 0.5 }]], slab: [['deer', 3, 29, 20], ['hare', 3, 19, -35]], samples: [['deer', 3, 38, -26], ['hare', 3, 30, 40]],
  yard: [['dog', 1, 8, 50], ['pigeon', 6, 14, -35], ['deer', 3, 52, -12], ['eagle', 1, 40, 0]], workshop: [['cat', 1, 7, 55], ['hare', 3, 24, -28], ['deer', 3, 36, 18]], depot: [['pigeon', 6, 16, 30], ['dog', 1, 9, -60], ['deer', 3, 55, -10]], sling: [['deer', 3, 46, 24], ['hare', 3, 20, -48], ['crow', 5, 40, -12, { aloft: 1 }]],
  arena: [['deer', 4, 34, 140], ['stag', 1, 30, -130], ['eagle', 1, 60, 0]], night: [['fox', 1, 24, -24], ['deer', 3, 28, 30]], mat: [['tanuki', 2, 20, 35], ['deer', 3, 28, -14], ['crow', 5, 20, -32, { aloft: 0.4 }]], toll: [['crow', 5, 15, 24, { aloft: 0.4 }], ['fox', 1, 26, -14]], keeper: [['stag', 1, 31, 16], ['crow', 5, 22, -24, { aloft: 0.4 }], ['fox', 1, 27, -38]], lock: [['cat', 1, 7, 50], ['deer', 3, 29, -18], ['hare', 3, 20, 30]],
  festival: [['dog', 1, 6, 60], ['cat', 1, 8, -70], ['deer', 3, 36, 12]], settle: [['sheep', 7, 22, 20], ['cow', 3, 26, -30], ['deer', 4, 60, 5], ['eagle', 1, 30, 0]],
  hamlet: [['cat', 1, 9, 38], ['dog', 1, 12, -40], ['sheep', 6, 46, 62], ['cow', 3, 48, -66], ['deer', 4, 66, 20], ['hare', 3, 34, -52], ['crow', 5, 40, 8, { aloft: 0.8 }]], kawabe: [['sheep', 6, 30, 60], ['cow', 3, 34, -66], ['dog', 1, 12, 42], ['cat', 1, 10, -50], ['crane', 3, 40, -24], ['deer', 4, 70, 30], ['crow', 5, 44, 6, { aloft: 1 }]],
  koi: [['cat', 1, 7, 70], ['crane', 2, 18, 30, { range: 4 }]], teahouse: [['deer', 3, 20, -28], ['crane', 3, 30, 24], ['monkey', 3, 40, -12]], grove: [['deer', 4, 24, -18], ['monkey', 4, 32, 28], ['crow', 4, 26, 4, { aloft: 1 }]], arboretum: [['stag', 1, 24, -22], ['deer', 3, 28, -30], ['hare', 3, 14, 30], ['crow', 5, 30, 10, { aloft: 0.6 }]],
  pasture: [['sheep', 7, 20, 26], ['cow', 3, 28, -30], ['dog', 1, 7, -60], ['butterfly', 8, 9, 12], ['eagle', 1, 40, 0]], paddock: [['sheep', 7, 34, 40], ['cow', 3, 40, -44], ['dog', 1, 7, 60], ['crow', 5, 30, 0, { aloft: 0.8 }]], tumble: [['sheep', 6, 26, 34], ['hare', 3, 18, -34], ['dog', 1, 8, 62], ['butterfly', 8, 10, -12]],
  snowed: [['snowhare', 3, 14, 28], ['fox', 1, 22, -22], ['deer', 3, 32, 12], ['crow', 4, 30, -4, { aloft: 1 }]], drift: [['crow', 4, 30, -10, { aloft: 1 }], ['eagle', 1, 40, 10]], overlook: [['crow', 6, 26, 8, { aloft: 1 }]],
  longroad: [['sheep', 5, 26, -40], ['cow', 3, 34, 40]], circuit: [['crow', 5, 60, -20, { aloft: 1 }], ['eagle', 1, 80, 20]], pass: [['deer', 4, 26, 42], ['stag', 1, 40, -34], ['eagle', 1, 90, 5]], kestrel: [['gull', 7, 50, 20, { aloft: 1 }], ['sheep', 6, 34, 44], ['eagle', 1, 90, -10]], saltmarsh: [['gull', 8, 40, -14, { aloft: 1 }], ['crane', 5, 34, 36]],
  strait: [['gull', 8, 40, 0, { aloft: 1 }]], lifeboat: [['gull', 9, 46, 0, { aloft: 1 }]], rings: [['gull', 8, 50, -12, { aloft: 1 }]], dash: [['gull', 7, 30, 10, { aloft: 1 }], ['cat', 1, 7, 60]],
};
for (const t of TEMPLATES) if (ROUND[t.id]) { const { make } = t; t.make = (cat) => around(make(cat), cat, createStore, ROUND[t.id]); }
for (const t of TEMPLATES) if (LIVES[t.id]) { const { make } = t; t.make = (cat) => inhabit(make(cat), cat, createStore, LIVES[t.id]); }
export const template = (id) => TEMPLATES.find((t) => t.id === id);
// What each is like to play, for the welcome's row of kinds (one can be of several), and in which release it came.
export const SORTS = [['adventure', 'Adventure'], ['surf', 'Surf'], ['snow', 'Snow and air'], ['drive', 'Drive, sail, fly, ride'], ['fight', 'Fight'], ['build', 'Build and tinker'], ['calm', 'Calm']];      // (surf: the seven places of the surf game, which lead on to one another)
const LIKE = { adventure: 'lifeboat deep drift hamlet teahouse pasture keeper lock overlook koi grove alley flat dash longroad night', surf: 'surf dusk point town reef bank cove', snow: 'powder outrun warm snowed', drive: 'pass kestrel saltmarsh circuit longroad rings surf point reef town bank cove dusk lifeboat strait paddock yard depot', fight: 'arena toll mat night flat keeper', build: 'samples arboretum settle workshop sling yard depot tumble meadow slab', calm: 'snowed arboretum endless grove koi teahouse pasture alley overlook dusk meadow festival' };
const SINCE = { 'alpha 34': 'lifeboat', 'alpha 32': 'deep', 'alpha 31': 'powder outrun warm', 'alpha 30': 'night', 'alpha 29': 'pasture', 'alpha 28': 'hamlet', 'alpha 27': 'snowed', 'alpha 26': 'arboretum', 'alpha 25': 'drift endless samples' };      // (what the release at hand calls new on its first card)
SORTS.find(([id]) => id === 'surf').push(LIKE.surf.split(' '));      // (a third thing in a kind: the order its cards stand in, where that is not the order of the list above. The seven places stand as they lead on)
for (const t of TEMPLATES) { t.like = SORTS.map(([id]) => id).filter((id) => LIKE[id].split(' ').includes(t.id)); t.since = Object.keys(SINCE).find((r) => SINCE[r].split(' ').includes(t.id)) || null; }
// The light each has learnt (engine/light/learn.js, docs/LIGHT.md), taken from a file. To be taught again when a world is built otherwise
const TAUGHT = 'hamlet night keeper lock mat festival yard depot workshop sling arena settle koi tumble grove arboretum snowed samples pasture paddock dash kawabe circuit'.split(' ');
for (const t of TEMPLATES) if (TAUGHT.includes(t.id)) { const { make } = t; t.make = (cat) => { const d = make(cat); d.learned = { v: 1, file: t.id }; return d; }; }
// a small picture of each, for the welcome's cards (taken by the engine itself)
for (const t of TEMPLATES) { t.thumb = `assets/thumb/world_${t.id}.jpg`; t.wide = `assets/wide/${t.id}.jpg`; }      // (wide: the same view, larger, for the screen before it: studio/ui/loading.js)

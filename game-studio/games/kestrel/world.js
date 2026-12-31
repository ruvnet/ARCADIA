// Kestrel Ridge: a circuit of two kilometres through the hills, with a garage of six cars, races, time trials, licence tests, a drift and a championship. A template: the circuit is one thing (race:course) through thirty
// places, the land lies under it by one line of its shape, and everything there is to drive is text (settings.race.events). No circuit, car or name in it belongs to anybody.
import { circuitOf, bedOf } from './build.js';

export const LINE = [[0, -150, 14], [0, -40, 14], [0, 80, 14], [-2, 170, 14.5], [-28, 238, 15.5], [-86, 264, 17.5], [-142, 240, 20], [-188, 200, 23], [-240, 192, 26], [-284, 222, 29], [-336, 226, 32], [-372, 186, 34], [-374, 112, 35], [-352, 30, 35.5], [-346, -60, 34.5], [-360, -150, 32], [-368, -226, 30], [-340, -262, 29.2], [-304, -240, 28.4], [-292, -180, 26.5], [-284, -110, 23.5], [-246, -54, 20.8], [-196, -34, 18.8], [-150, -60, 17.4], [-132, -116, 16.4], [-140, -176, 15.4], [-122, -236, 14.4], [-72, -264, 14], [-24, -242, 14], [-3, -204, 14]];
const WIDE = 12, BANK = 4, START = 170, SHAPE = bedOf(LINE, WIDE, BANK);
const GROUND = { type: 'meadow', land: 'hills', size: 1000, relief: 44, scale: 170, level: 0, seed: 12, erosion: 0.7, gullies: 60, ridges: 0.45, detail: 4, vista: 900, grass: 26000, grassTall: 0.8, mix: 'meadow', shape: SHAPE };
export const EVENTS = `test "Pull away and stop" from 60 to 300 stop in pipkin gold 13.9 silver 14.8 bronze 17 by "Full throttle, then the brakes, and stand still in the box after the line."
test "The first bend" from 330 to 640 rolling 34 in larkspur gold 15.3 silver 16.4 bronze 19 by "Brake before it, turn in from the outside, touch the inside, let it run wide."
test "Up through the esses" from 560 to 930 rolling 24 in thornback gold 12.6 silver 13.6 bronze 16 by "The way out of one bend is the way into the next: give up a little to keep the line."
test "The hairpin" from 1080 to 1420 rolling 40 in nightjar gold 12.5 silver 13.6 bronze 16 by "The hardest braking there is here. Straight first, then turn."
race "Morning cup" laps 2 cars 6 level 0.15 hour 8.5 in street by "Six small cars, two laps, the sun still low."
race "In the rain" laps 2 cars 6 level 0.35 hour 15 weather rain amount 0.8 in street sport needs 2 by "A wet road holds a quarter less. Everybody brakes earlier; the brave ones not early enough."
race "Ridge three hundred" laps 3 cars 8 level 0.6 hour 16.4 in sport race needs 4 by "Eight cars at the end of the day. Tyres and tuning begin to matter."
race "Last light" laps 3 cars 8 level 0.85 hour 17.3 in race prototype wear 2 needs 7 by "The fast ones, with tyres that wear twice as fast."
trial "Against the clock: street" laps 3 hour 11 in street gold 68 silver 72 bronze 80 by "Alone. Your best lap drives ahead of you as a ghost."
trial "Against the clock: race" laps 4 hour 11 in race prototype gold 56.5 silver 60 bronze 67 needs 3 by "Warm the tyres on the first lap; the second is the one."
drift "The long way round" from 1500 to 1790 rolling 26 in larkspur thornback gold 1400 silver 800 bronze 300 by "Sideways, fast and for long. The hand brake is gas and brake together."
cup "Kestrel cup" of "Morning cup", "In the rain", "Ridge three hundred" needs 5 by "Three races, points for each, one winner."`;

export const kestrelWorld = (cat) => circuitOf(cat, {
  name: 'Kestrel Ridge', brief: 'Two kilometres through the hills. Choose something to drive, and something to drive it in.', line: LINE, wide: WIDE, bank: BANK, start: START, ground: GROUND, events: EVENTS,
  look: { hour: 10.4, 'look.fog': 0.0011, 'look.saturation': 0.9, 'look.clouds': 0.36, 'look.warmth': 0.08, 'look.split': 0.2, 'look.skyLight': 1.2, 'look.wind': 0.9, 'look.sunHaze': 0.3, 'look.ranges': 0.5, 'sound.tune': 2 },
  stands: [[118, -1, 34, 10, 3, 0.86], [160, -1, 34, 10, 4, 0.92], [202, -1, 34, 10, 5, 0.8], [395, -1, 26, 8, 8, 0.7, 'Stand at the first bend', [0.42, 0.10, 0.07]], [1300, -1, 22, 7, 9, 0.75, 'Stand at the hairpin', [0.10, 0.26, 0.17]]], pits: 96,
  boards: [[330, -1, [0.62, 0.08, 0.05], [0.9, 0.9, 0.86]], [520, 1, [0.06, 0.20, 0.36], [0.9, 0.9, 0.86]], [905, -1, [0.86, 0.60, 0.06], [0.05, 0.05, 0.05]], [1000, 1, [0.10, 0.28, 0.18], [0.9, 0.88, 0.8]], [1440, -1, [0.62, 0.08, 0.05], [0.9, 0.9, 0.86]], [1710, 1, [0.06, 0.20, 0.36], [0.9, 0.9, 0.86]]], flags: [250, 480, 760, 1130, 1260, 1560, 1880],
  more({ C, T, at, turned, still, r2 }) {
    // the woods: spruce on the ridge, birch and oak lower down, none where somebody would drive into them
    { let q = 7, n = 0; const R = () => (q = (q * 16807) % 2147483647) / 2147483647, had = []; for (let i = 0; n < 150 && i < 4000; i++) { const x = -470 + R() * 560, z = -350 + R() * 700, k = C.near(x, z), out = C.out[k.d > 0 ? 1 : 0][k.i]; if (Math.abs(k.d) < out + 7 || (k.s > 80 && k.s < 230 && Math.abs(k.d) < 34) || had.some(([a, b]) => Math.hypot(a - x, b - z) < 8)) continue; if (Math.abs(k.d) > 75 && R() < 0.55) continue; const y = T.heightAt(x, z), high = y > 24; had.push([x, z]); n++; still(high ? (R() < 0.75 ? 'tree:spruce' : 'tree:birch') : R() < 0.5 ? 'tree:oak' : R() < 0.6 ? 'tree:birch' : 'tree:maple', [x, y - 0.1, z], { name: 'Tree', rot: [0, r2(R() * 360), 0], scale: r2(0.8 + R() * 0.5), p: { seed: 1 + Math.floor(R() * 4) } }); } }
    still('house:farmhouse', at(1600, 62), { name: 'Farmhouse', rot: turned(1600, 200), p: { manner: 'white', seed: 6, lit: 1 } }); still('house:shed', at(1640, 78), { name: 'Barn', rot: turned(1640, 120), p: { manner: 'red', width: 9, depth: 12, height: 4, seed: 12, lit: 1 } });
  },
});

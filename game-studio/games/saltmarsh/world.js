// Saltmarsh: a fast, flat circuit of two kilometres and a third between lagoons, late in the day: a straight of half a kilometre, one long banked bend that is taken nearly flat, a run of quick ones, two hairpins.
// It is made by the same builder as Kestrel Ridge (games/kestrel/build.js); what is its own is the line, the land, the light and what there is to drive. No circuit in the world is drawn here.
import { circuitOf, bedOf } from '../kestrel/build.js';

export const LINE = [[0, -330, 3], [0, -230, 3], [0, -130, 3], [0, -30, 3], [0, 70, 3], [0, 170, 3], [-6, 262, 3.2], [-44, 334, 3.6], [-112, 366, 4], [-184, 340, 4], [-222, 276, 3.8], [-228, 196, 3.4], [-232, 110, 3.2], [-262, 58, 3.2], [-300, 22, 3.2], [-308, -34, 3.2], [-278, -86, 3], [-276, -146, 3], [-304, -206, 3], [-300, -274, 3], [-252, -312, 3.2], [-198, -290, 3.4], [-170, -232, 3.4], [-164, -160, 3.2], [-138, -106, 3], [-92, -104, 3], [-72, -150, 3], [-76, -220, 3], [-84, -300, 3], [-78, -376, 3], [-40, -406, 3], [-6, -384, 3]];
const WIDE = 13, BANK = 6, START = 250;
const POOLS = [[-118, 170, 84, -11], [-112, 20, 74, -10], [118, 120, 92, -12], [132, -90, 84, -11], [100, 300, 70, -9], [-396, 120, 88, -12], [-400, -160, 80, -11], [-120, -400, 46, -8], [-330, 330, 90, -11], [60, -470, 70, -9]];
const GROUND = { type: 'meadow', land: 'hills', size: 1080, relief: 4.5, scale: 150, level: 0, seed: 31, water: true, erosion: 0, vista: 900, grass: 26000, grassTall: 1.05, mix: 'pasture', season: 'autumn', shape: `${POOLS.map((p) => 'hill ' + p.join(' ')).join('\n')}\n${bedOf(LINE, WIDE, BANK)}` };
export const EVENTS = `test "Flat out" from 40 to 620 stop in larkspur gold 22 silver 23.2 bronze 26 by "Half a kilometre of straight, and a box to stop in at the end of it."
test "The long banked one" from 640 to 1080 rolling 44 in thornback gold 15.2 silver 16.4 bronze 19 by "The road leans into it: trust it, and keep the foot steady all the way round."
test "Quick ones" from 1080 to 1560 rolling 40 in nightjar gold 16.9 silver 18.2 bronze 21 by "Three bends that are one. Lift once, not three times."
race "Evening six" laps 2 cars 6 level 0.12 hour 16.9 in street by "Small cars in a long tow: tuck in behind on the straight, and pull out late."
race "Electric hour" laps 3 cars 6 level 0.55 hour 17.3 in sport needs 2 by "Heavy cars that leave a bend like a door slammed."
race "Marsh five laps" laps 5 cars 9 level 0.8 hour 16.2 in race prototype wear 3 needs 5 by "Tyres wear three times as fast. Soft ones are quicker, for a while."
race "Salt and rain" laps 3 cars 8 level 0.7 hour 15 weather rain amount 1 in sport race needs 5 by "Standing water on the straight, and nobody can see."
trial "Against the clock: street" laps 3 hour 16.7 in street gold 73.5 silver 78 bronze 87 by "Alone. Your best lap drives ahead of you as a ghost."
trial "Against the clock: prototype" laps 4 hour 16.7 in prototype gold 58.3 silver 62 bronze 70 needs 3 by "Over three hundred on the straight, if you set it up for that and can live with it in the bends."
drift "Round the point" from 1700 to 2010 rolling 26 in larkspur thornback gold 1400 silver 800 bronze 300 by "The hairpin with water on both sides."
cup "Saltmarsh cup" of "Evening six", "Electric hour", "Salt and rain", "Marsh five laps" needs 6 by "Four races in whatever suits each of them."`;

export const saltmarshWorld = (cat) => circuitOf(cat, {
  name: 'Saltmarsh', brief: 'Fast and flat between the lagoons, late in the day. A straight long enough to think on, and one bend that never seems to end.', line: LINE, wide: WIDE, bank: BANK, start: START, ground: GROUND, events: EVENTS,
  look: { hour: 16.7, 'look.fog': 0.001, 'look.saturation': 0.92, 'look.mist': 0, 'look.clouds': 0.46, 'look.warmth': 0.16, 'look.split': 0.3, 'look.skyLight': 1.15, 'look.wind': 1.2, 'look.sunHaze': 0.5, 'look.ranges': 0.2, 'sound.tune': 4 },
  stands: [[205, -1, 34, 10, 13, 0.85], [248, -1, 34, 10, 14, 0.94], [291, -1, 34, 10, 15, 0.8], [1900, 1, 24, 8, 18, 0.7, 'Stand at the point', [0.08, 0.22, 0.34]]], pits: 180,
  boards: [[430, -1, [0.05, 0.20, 0.34], [0.92, 0.92, 0.88]], [560, 1, [0.86, 0.60, 0.06], [0.05, 0.05, 0.05]], [980, -1, [0.62, 0.08, 0.05], [0.9, 0.9, 0.86]], [1260, 1, [0.05, 0.20, 0.34], [0.92, 0.92, 0.88]], [1660, -1, [0.86, 0.60, 0.06], [0.05, 0.05, 0.05]], [2060, 1, [0.62, 0.08, 0.05], [0.9, 0.9, 0.86]]], flags: [120, 380, 640, 900, 1150, 1400, 1640, 1880, 2140],
  more({ C, T, still, at, turned, r2 }) {
    // low alders and birches in the wet, singly and in threes, none where somebody would drive into them or stand in the water
    let q = 11, n = 0; const R = () => (q = (q * 16807) % 2147483647) / 2147483647, had = []; for (let i = 0; n < 90 && i < 5000; i++) { const x = -480 + R() * 680, z = -500 + R() * 980, k = C.near(x, z), out = C.out[k.d > 0 ? 1 : 0][k.i], y = T.heightAt(x, z); if (Math.abs(k.d) < out + 8 || (k.s > 150 && k.s < 330 && Math.abs(k.d) < 36) || y < 0.1 || had.some(([a, b]) => Math.hypot(a - x, b - z) < 7)) continue; if (R() < 0.35 && Math.abs(k.d) > 60) continue; had.push([x, z]); n++; still(R() < 0.6 ? 'tree:birch' : 'tree:oak', [x, y - 0.1, z], { name: 'Tree', rot: [0, r2(R() * 360), 0], scale: r2(0.55 + R() * 0.45), p: { seed: 1 + Math.floor(R() * 4) } }); }
    still('house:shed', at(1330, -64), { name: 'Boathouse', rot: turned(1330, 70), p: { manner: 'red', width: 8, depth: 11, height: 3.6, seed: 5, lit: 1 } });
  },
});

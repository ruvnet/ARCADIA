// Fernholt Pass: a mountain road, a mile round, under old trees: two lanes with a double line, steel rails close beside it, broken sunlight on the asphalt, and a gorge with mist in it beyond.
// Made by the same builder as Kestrel Ridge (games/kestrel/build.js). The road, the mountains and everything on them are this project's own; no road in the world is drawn here.
import { circuitOf, bedOf } from '../kestrel/build.js';

export const LINE = [[0, -260, 8], [14, -165, 10], [-16, -70, 14], [14, 30, 19], [66, 112, 25], [62, 206, 31], [-4, 268, 36], [-84, 262, 40], [-132, 196, 43], [-112, 112, 42], [-150, 28, 38], [-216, -20, 33], [-238, -104, 28], [-192, -182, 23], [-208, -268, 18], [-160, -342, 13], [-78, -356, 9], [-18, -330, 7]];
const WIDE = 9.6, BANK = 3, VERGE = 1.5, START = 90;
// the mountains round it: [x, z, how far they reach, how high], the ones in the middle first
const PEAKS = [['hill', -70, 40, 95, 42], ['hill', -100, -170, 88, 40], ['crag', 175, 60, 120, 96], ['crag', 150, -190, 120, 84], ['crag', 150, 320, 150, 120], ['crag', -40, 470, 170, 135], ['crag', -270, 250, 130, 104], ['crag', -345, 40, 105, 88], ['crag', -370, -170, 130, 116], ['crag', -300, -370, 130, 92], ['crag', -80, -510, 140, 100], ['crag', 90, -450, 130, 84], ['crag', 330, -40, 170, 150], ['crag', -520, 160, 190, 170]];
const GROUND = { type: 'meadow', land: 'hills', size: 1100, relief: 14, scale: 120, level: 0, seed: 17, water: false, erosion: 0, vista: 900, grass: 22000, grassTall: 0.9, mix: 'forest', season: 'summer', shape: `${PEAKS.map((p) => p.join(' ')).join('\n')}\n${bedOf(LINE, WIDE, BANK, 15, VERGE)}` };
export const EVENTS = `test "Under the trees" from 40 to 330 rolling 24 in larkspur gold 12 silver 13 bronze 15 by "Three easy bends uphill. Look where the light is."
race "Three abreast" laps 2 cars 3 level 0.15 hour 8.8 in street sport by "You and two others on two lanes: wait for the straight."
race "Morning mist" laps 3 cars 6 level 0.4 hour 8.2 in sport needs 1 by "Six cars, and the rail is never far."
race "Down the gorge" laps 3 cars 5 level 0.65 hour 15.6 in race backwards needs 3 by "The other way round, and downhill where it matters."
race "Rain on the pass" laps 2 cars 4 level 0.5 hour 11 weather rain amount 0.7 in sport needs 3 by "Leaves, water, and no room."
trial "Against the clock" laps 3 hour 9.4 in street gold 50 silver 53 bronze 58 by "Alone with the road. Your best lap drives ahead of you as a ghost."
drift "Leaf dust" from 1150 to 1420 rolling 22 in larkspur thornback gold 1200 silver 700 bronze 250 by "Two bends that hang together."
cup "Fernholt cup" of "Three abreast", "Morning mist", "Down the gorge" needs 3 by "Three races, both ways round."`;

export const passWorld = (cat) => circuitOf(cat, {
  name: 'Fernholt Pass', brief: 'A mountain road under old trees. Two lanes, and the rail is never far.', line: LINE, wide: WIDE, bank: BANK, verge: VERGE, marks: 'double', start: START, ground: GROUND, events: EVENTS,
  look: { hour: 8.8, 'look.fog': 0.0048, 'look.hazeLight': 1.25, 'look.hazeHigh': 0.8, 'look.mist': 0, 'look.clouds': 0.5, 'look.exposure': 1.12, 'look.contrast': 1.16, 'look.saturation': 0.66, 'look.split': 0.4, 'look.skyLight': 0.9, 'look.vignette': 0.34, 'look.wind': 0.8, 'look.sunHaze': 0.6, 'look.ranges': 0.9, 'look.motion': 0.8, 'look.canopy': 0.85, 'look.keyLight': 1.45, 'look.shadowFar': 48, 'look.bloom': 0.5, 'camera.dist': 8, 'camera.pitch': 14, 'camera.fov': 50, 'sound.tune': 3 },
  stands: [], pits: null, boards: [], flags: [],
  more({ C, T, still, at, turned, r2 }) {
    // two rows of trees behind each rail, close enough for their crowns to meet over the road; a few shapes only, so that a phone can hold them all
    let q = 5; const R = () => (q = (q * 16807) % 2147483647) / 2147483647, KINDS = ['tree:oak', 'tree:camphor', 'tree:maple', 'tree:oak', 'tree:camphor']; let n = 0;
    for (const g of [-1, 1]) for (const [row, gap, off] of [[0, 6.6, 4.2], [1, 9.5, 10.5], [2, 13, 18]]) for (let s = R() * gap; s < C.long; s += gap * (0.75 + R() * 0.5)) {
      if (Math.abs(((s - START + C.long / 2) % C.long + C.long) % C.long - C.long / 2) < 9 && row === 0) continue; const d = g * (C.W + VERGE + off + R() * 2.4), p = at(s, d), k = C.near(p[0], p[2]); if (Math.abs(k.d) < C.W + VERGE + 1.7) continue;
      const kind = KINDS[Math.floor(R() * KINDS.length)]; still(kind, [p[0], p[1] - 0.15, p[2]], { name: 'Tree', rot: [0, r2(R() * 360), 0], scale: r2((row === 0 ? 1.25 : row === 1 ? 1.75 : 1.5) + R() * 0.45), p: { seed: 1 + Math.floor(R() * 2) } }); n++; }
    // further up the slopes: woods
    for (const [x, z, area, many, seed, species] of [[-70, 40, [120, 150], 90, 3, 'mixed'], [-105, -175, [110, 120], 70, 5, 'mixed'], [150, 40, [90, 260], 110, 7, 'spruce'], [120, -200, [90, 200], 80, 8, 'mixed'], [-290, 90, [100, 240], 90, 9, 'spruce'], [-300, -190, [100, 220], 80, 11, 'mixed'], [-40, 350, [240, 90], 80, 12, 'spruce'], [-90, -430, [220, 90], 70, 13, 'mixed']]) still('tree:wood', [x, T.heightAt(x, z), z], { name: 'Wood', p: { species, many, area, gap: 6, kinds: 2, season: 'summer', age: 60, seed } });
    void n; void turned;
  },
});

// Kawabe, the land: 420 m of a river valley, shaped by hand over the valley the engine makes (settings.ground.shape), and the ways people have trodden through it.
// The river runs from north to south (towards +z); the hamlet lies on its west bank, on ground that rises gently towards the great bell at its head. x is east.
import { createTerrain } from '../../engine/terrain.js';

export const GROUND = {
  type: 'meadow', size: 420, vista: 240, land: 'valley', relief: 21, scale: 100, level: 30, seed: 21, water: true, river: 2.2, snowLine: 27, grass: 26000, grassTall: 0.95, mix: 'pasture', season: 'winter', drought: 0.3,
  // the hamlet's ground, the knoll the bell stands on and the ramp under its steps; the terraces, and the way up beside them; the cherry shrine; the water garden and the shrine
  // over it; the ruined gate; the gorge, cut through a hill made for it; the hut in the bamboo; the hill where snow lies
  shape: `level -16 4 46 0
way 44 18 0 2.2 : -18 42, -18 -14
level -14 -43 8.5 7.6 13
way 4.6 2.6 2.2 7.6 : -14 -18, -14 -34.6
steps -62 -66 36 2.4
hill -150 -146 84 16
level -150 -146 8 39.6 16
level -91 -92.6 11 13 14
way 4 7 13 22.4 : -97 -97.5, -109 -94.5, -122 -92
way 3 4 0.3 5.4 : -42 -38, -50 -54, -60 -66
way 3 4 5.4 13 : -60 -66, -74 -82, -85 -88
way 3 6 0.2 14 : -31 45, -38 50, -58 57, -78 66, -95.5 75
level -106 78 11 14 7
level 96 -70 24 0.8
hill 99.5 -76 3.5 -0.8
hill 104.5 -76 3.5 -0.8
level 120 -94 9 2.8 10
level 88 62 15 1.6
hill 150 112 64 11
way 9 9 1.6 9 : 96 74, 118 88, 140 94, 160 112, 174 134
level 176 137 10 9`,
};
// where things are, [x, z]
export const AT = { square: [-14, 5], bell: [-14, -38.2], spring: [-106, 78], garden: [98, -72], summer: [120, -94], gate: [88, 62], autumn: [176, 137], hut: [-90, -93], winter: [-150, -146], crossing: 6 };
// the trodden ways. Each goes somewhere: the south road is the one the player comes up, and it leaves the valley the way it came
export const ROADS = {
  street: [[-14, -17.6], [-14, -6], [-13.6, 8], [-14, 24], [-14, 52]], south: [[-14, 52], [-13.4, 62], [-10, 80], [-4, 104], [1, 132], [5, 168], [7, 209]], bank: [[-13.6, 6], [4, 6.4], [24, 6], [35, 6]],
  cherry: [[-14, 40.4], [-26, 42.4], [-38, 50], [-58, 57], [-78, 66], [-98, 76]], north: [[-14, -14], [-25, -17.6], [-34, -26], [-43, -41], [-50, -54], [-60, -66], [-74, -82], [-86, -88]], hill: [[-86, -88], [-97, -97.5], [-109, -94.5], [-122, -92], [-133, -101], [-145, -108], [-149, -116], [-145, -126], [-139, -133], [-142.5, -140]],
  garden: [[57, 6], [64, -20], [73, -50], [92, -54], [104, -63], [113, -72], [115.6, -86]], gate: [[57, 6], [66, 28], [78, 50], [88, 62], [96, 74]], gorge: [[96, 74], [118, 88], [140, 94], [160, 112], [173, 132]],
  // from the landings, for whoever comes by water
  upper: [[46, -46], [58, -47.4], [70, -47.6]], lower: [[53, 58], [65, 54.6], [76.6, 48.6]], home: [[36, 13], [31.4, 9.6], [28, 6.4]],
};
const settings = { ...GROUND }; export const land = () => createTerrain(settings);
// a place beside one of the ways: so many metres along it, and so many to its right (or, below nothing, to its left)
export const beside = (R, along, right) => { let left = along; for (let i = 0; i + 1 < R.length; i++) { const [ax, az] = R[i], bx = R[i + 1][0] - ax, bz = R[i + 1][1] - az, l = Math.hypot(bx, bz); if (left <= l || i + 2 === R.length) return [ax + bx * left / l - bz / l * right, az + bz * left / l + bx / l * right]; left -= l; } };
// how far a place is from the nearest of the ways
export const offRoad = (x, z) => { let d = 1e9; for (const R of Object.values(ROADS)) for (let i = 0; i + 1 < R.length; i++) { const [ax, az] = R[i], bx = R[i + 1][0] - ax, bz = R[i + 1][1] - az, t = Math.max(0, Math.min(1, ((x - ax) * bx + (z - az) * bz) / (bx * bx + bz * bz))); d = Math.min(d, Math.hypot(x - ax - bx * t, z - az - bz * t)); } return d; };

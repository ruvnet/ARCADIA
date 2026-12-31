// The outline of a koi, measured off good fish: how far its back, its belly and its flanks stand from the line through the middle of it,
// at each point from the lips (0) to the root of the tail (1). Everything is in lengths of the fish without its tail.
import { curve } from './hide.js';
export const koiUp = curve([[0, 0.014], [0.03, 0.044], [0.08, 0.071], [0.15, 0.099], [0.25, 0.13], [0.35, 0.146], [0.45, 0.145], [0.55, 0.133], [0.65, 0.112], [0.75, 0.087], [0.85, 0.065], [0.93, 0.055], [1, 0.057]]);
export const koiDown = curve([[0, 0.016], [0.03, 0.042], [0.08, 0.064], [0.15, 0.087], [0.25, 0.112], [0.35, 0.125], [0.45, 0.127], [0.55, 0.121], [0.65, 0.105], [0.75, 0.083], [0.85, 0.062], [0.93, 0.052], [1, 0.054]]);
export const koiWide = curve([[0, 0.02], [0.03, 0.05], [0.08, 0.071], [0.15, 0.087], [0.25, 0.101], [0.35, 0.105], [0.45, 0.101], [0.55, 0.09], [0.65, 0.074], [0.75, 0.055], [0.85, 0.036], [0.93, 0.024], [1, 0.015]]);
// half the way round it at s: from the middle of the back to the middle of the belly
export const koiGirth = (s) => { const h = (koiUp(s) + koiDown(s)) / 2, w = koiWide(s); return Math.PI * Math.sqrt((h * h + w * w) / 2); };
// how long the tail's rays are, from the fork (0) out to the edge of a lobe (1); and how tall the sail stands along the back, front to rear
export const koiTail = curve([[0, 0.142], [0.2, 0.158], [0.42, 0.2], [0.62, 0.242], [0.78, 0.258], [0.9, 0.246], [0.97, 0.222], [1, 0.19]]);
export const koiSail = curve([[0, 0.05], [0.025, 0.098], [0.06, 0.122], [0.12, 0.13], [0.22, 0.118], [0.4, 0.094], [0.6, 0.078], [0.8, 0.067], [0.93, 0.055], [1, 0.034]]);

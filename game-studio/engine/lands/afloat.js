// The water of a landscape as what floats and swims asks for it (engine/play/float.js, engine/play/swim.js). A sea has one level everywhere; here every lake lies at its own height and every river falls
// along its way, so the answer goes by the place: how high the water stands there, how deep it is, and which way it runs. It has no waves: what is drawn has ripples only.
//
//   const W = landWater(terrain)      the same questions as engine/land/waves.js answers: W.at(x, z, t, out)   W.heightAt(x, z)   W.depthAt(x, z)      W.local: its level is not one number
const DRY = -1e9, UP = [0, 1, 0];
// has this ground water at all? (terrain.water alone is the level of the sea, and an inland country has none)
export const watery = (T) => !!T && (T.water != null || T.land === 'landscape');
// how high water stands at a place, or null where there is none
export const levelAt = (T, x, z, h) => (T?.land === 'landscape' ? T.waterAt(x, z, h) : T?.water ?? null);
export function landWater(T) {
  const top = (x, z) => T.waterAt(x, z) ?? DRY, W = { level: 0, local: true, still: true, crest: 0, height: 0, length: 6, depthAt: (x, z) => { const h = T.heightAt(x, z), y = T.waterAt(x, z, h); return y == null ? -99 : y - h; }, heightAt: top, current: (x, z) => T.runs(x, z) };
  W.at = (x, z, t, out = {}) => { const y = top(x, z), c = y > DRY ? T.runs(x, z) : null; out.y = y; out.n = UP; out.v = c ? [c[0], 0, c[1]] : [0, 0, 0]; out.fold = 0; out.white = 0; out.wave = null; return out; };
  W.normalAt = () => UP; return W;
}
// how far a river's level has gone over to a lake's, by how near it is to it (1: at the shore), 0..1
export const atLake = (q) => { const t = Math.max(0, Math.min(1, (1.45 - q) / 0.43)); return t * t * (3 - 2 * t); };

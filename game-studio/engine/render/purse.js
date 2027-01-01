// What one picture may cost on a phone, where the world says so (settings.look.phone, in thousands of triangles). Trees, houses and people each have an allowance of their
// own there, and none of them asks what the others take: in a world that has all of them together the sum is more than a phone should be given. Where a world names one
// sum, whatever can step back without being missed does so until it holds: people are counted as they are, houses may have a little under half of it, and what grows has the
// rest (a tree a little way off is a picture of itself sooner). 0, the usual, leaves everybody the allowance they had.
//
//   most(E)            how many triangles the world allows a phone, or 0: it says nothing, or this is no phone
//   forTrees(E, own)   how many of them what grows may have        forHouses(E, own)  how many buildings may
//   TWIN               how far off people still throw a shadow of their own there (metres); beyond, the dark under their feet does
export const TWIN = 20, REST = 40000;      // (REST: the ground, the water, the grass and the hills)
export const most = (E) => (E.LOW || E.tier === 'low' || E.tier === 'minimal' ? (E.look?.most || 0) * 1000 : 0);
export function forTrees(E, own) { const all = most(E); if (!all) return own; const taken = (E.buildings?.stats.triangles || 0) + (E.crowd?.stats.tris || 0) + (E.afar?.stats.tris || 0) + REST; return Math.max(Math.min(own, all * 0.18), Math.min(own, all - taken)); }
export const forHouses = (E, own) => { const all = most(E); return all ? Math.min(own, all * 0.45) : own; };

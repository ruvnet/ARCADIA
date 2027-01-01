// What somebody has done in a game, said at its end (studio/player.js) and by whoever tried it (studio/ready.js): a few lines out of what the game knows, and only those that say something.
// It is read from how things stand and not from what happened, so it is right for a game that was left and gone on with as well.
//
//   deedsOf(G) -> [{ n, text }]      n: the number, for whoever sets it large; text: the rest of the line
const few = (n, one, many) => ({ n, text: n === 1 ? one : many });
export const lasted = (t) => { const m = Math.floor(t / 60), s = Math.floor(t % 60); return m >= 60 ? `${Math.floor(m / 60)} h ${m % 60} min` : m ? `${m}:${String(s).padStart(2, '0')}` : `${s} s`; };
export function deedsOf(G) {
  const all = [...G.things.values()], out = [], put = (d) => { if (d.n) out.push(d); }, h = G.hud(), gone = (why) => all.filter((T) => T.gone && T.why === why);
  out.push({ n: lasted(h.goal === 'race' ? h.time : G.time), text: (G.alters.now('world.clock') || 0) > 0 || G.day > 1 ? `played, ${G.day} day${G.day > 1 ? 's' : ''} of it` : 'played' });
  if (G.quest?.length) out.push({ n: `${G.step} of ${G.quest.length}`, text: 'steps of the story' }); if (h.goal === 'collect' || (h.score && !G.quest)) out.push({ n: h.score, text: 'points' }); if (h.lap) out.push({ n: h.lap[1], text: h.lap[1] === 1 ? 'lap' : 'laps' });
  const met = (G.folk?.folk || []).filter((T) => T.life.mem.you.met > 0).length || all.filter((T) => T.did && T.c.talk).length; put(few(met, 'person met', 'people met'));
  put(few(gone('calmed').length, 'laid to rest without a blow', 'laid to rest without a blow')); put(few(gone('defeated').filter((T) => T.c.health?.counts || T.c.bot).length, 'beaten', 'beaten')); const found = gone('picked').length; put(few(found, 'thing found', 'things found'));
  put(few(G.raising?.up.length || 0, 'building put up', 'buildings put up')); if (G.town) { const t = G.town.state(); put(few(t.people, 'person lives there', 'people live there')); put(few(t.buildings, 'building stands', 'buildings stand')); } if (h.lives != null) put({ n: h.lives, text: h.lives === 1 ? 'life left' : 'lives left' }); return out;
}

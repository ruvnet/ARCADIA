// Parts of the music that come and go with the game. A part of the world's score may say when it plays (part.when, engine/audio/midi.js: WHEN): then it is a layer, silent
// until what it waits for holds, and silent again a little after it holds no more. The drums that come in when a foe stands before whoever plays; the bell that rings while
// their run lasts; the bass that drops out when they are nearly beaten. Nothing is composed anew: the part is written once, as any part is, and the game opens and closes it.
//
//   WHEN_SAID[when] -> what the inspector calls it      holds(when, hud, o) -> does it hold just now?   (hud: what the game tells its display, G.hud(); o.limit: its time limit)
//   const L = createLayers(G, score, { limit })      L.now() -> one number for each part, 1 or 0 (null where no part of the score waits for anything)      L.of(i) -> the same, for one part
//
// - What holds is read from what the game tells its display, four times a second: a layer is music, not a signal, and the mixer glides it in and out (engine/audio/music.js: M.mix).
// - It is the same for every kind of game, so a part's "when" needs no knowledge of the game it is put in: where a game has nothing of the kind (no health, no foe), the part is
//   simply silent, or, for "calm", always there.
import { WHEN } from '../audio/midi.js';

export const WHEN_SAID = { always: 'All the time', danger: 'While there is danger', calm: 'While there is none', streak: 'While a run is on', low: 'While little is left', last: 'Towards the end' };
export const RUN = 10;      // (notes in a row, in a song: the same ten that the track says aloud, engine/play/taps.js)

const danger = (h) => !!(h.foe || h.turns?.on || h.ring?.out);
export function holds(when, h, o = {}) {
  if (!h || h.status !== 'playing') return when === 'always' || when == null;      // (before it begins and after it is over, only what always plays)
  switch (when) {
    case 'danger': return danger(h);                                                    // somebody stands before them to fight, a fight in turns is on, or the ring has closed past them
    case 'calm': return !danger(h);
    case 'streak': return h.taps ? h.taps.combo >= RUN : h.surf ? h.surf.fire > 0 : false;      // ten notes in a row; on a wave, being stoked
    case 'low': return h.hp != null && h.maxHp ? h.hp <= h.maxHp / 3 : h.lives != null ? h.lives <= 1 : false;      // a third of their health or less; where lives are counted, the last one
    case 'last': {                                                                      // the last quarter of what there is to do, whatever is counted here
      if (h.taps) return h.taps.total > 0 && h.taps.done >= h.taps.total * 0.75;
      if (h.quest) return h.quest.of > 1 && h.quest.n >= h.quest.of;
      if (h.lap) return h.lap[1] > 1 && h.lap[0] >= h.lap[1];
      if (h.left != null && o.limit > 0) return h.left <= o.limit / 4;
      if (h.target > 0) return h.score >= h.target * 0.75;
      if (h.remaining != null) return h.remaining <= 1;
      return false; }
    default: return true;
  }
}

export function createLayers(G, score, o = {}) {
  const parts = score?.parts || [], waits = parts.map((p) => (WHEN.includes(p.when) && p.when !== 'always' ? p.when : null)); if (!waits.some(Boolean)) return null;
  const L = { waits }, out = new Float32Array(parts.length).fill(1); let at = -1;
  L.now = () => { if (at >= 0 && G.time - at < 0.25 && G.time >= at) return out; at = G.time; const h = G.hud(); for (let i = 0; i < waits.length; i++) out[i] = waits[i] ? (holds(waits[i], h, o) ? 1 : 0) : 1; return out; };
  L.of = (i) => (waits[i] ? L.now()[i] : 1);
  return L;
}

// On the beat: what whoever is played does with a button is held against the music's clock, and a trick that comes of a press on the beat is worth more. Several running are a groove, and worth
// more still. Nothing here knows what music is playing: it is given a clock ({ beat: counted from the music's start, bpm }) and the game's time.
//   const B = createBeat();   B.act(clock, t)   a button went down or was let go      B.fresh(t) -> was that just now, and on a beat?  (null: it was not just now, or there is no music to be on)
//   B.hit() -> how many times over the trick counts, and the groove grows      B.miss()   the groove is gone      B.groove      B.last: { t, on, by }: by: how far off, in beats
export const TOL = 0.13, JUST = 0.5, ON = 1.5, MORE = 0.1, MOST = 5;      // a beat's breadth either side that still counts; how long after a press a trick is still its; what a trick on the beat counts for, and what each one before it adds
export const offBeat = (clock) => (clock && Number.isFinite(clock.beat) ? Math.abs(clock.beat - Math.round(clock.beat)) : null);
export function createBeat() {
  const B = { groove: 0, best: 0, hits: 0, last: null };
  B.act = (clock, t) => { const by = offBeat(clock); B.last = by == null ? null : { t, by, on: by <= TOL }; return B.last; };
  B.fresh = (t) => (B.last && t - B.last.t <= JUST && t >= B.last.t ? B.last.on : null);
  B.hit = () => { const f = ON + MORE * Math.min(MOST, B.groove); B.groove++; B.hits++; B.best = Math.max(B.best, B.groove); return f; };
  B.miss = () => { B.groove = 0; };
  return B;
}

// How late the sound comes for whoever listens, found by their own hands. Over wireless headphones what is played is heard a fifth of a second later, or more, and nothing
// in the page can know by how much. So a click is played, steadily, and they tap with what they HEAR; how far their taps fall behind the clicks, in the middle, is the answer.
// A game that goes by the beat (engine/play/taps.js) then waits that much longer for each note: T.delay, which is the player's own setting `late` (studio/playset.js).
//
//   const F = createLateFinder({ tell(F) })      F.start() -> false where no sound can be made      F.tap()      F.stop()
//   F.Context: the kind of sound it makes its own of (the page's AudioContext where none is given; looked for each time it starts)
//   F.on, F.taps, F.of      how far it has got      F.result -> null | { ok: true, late, median, spread, n } | { ok: false, why: 'uneven' | 'few' | 'quiet' | 'silent' }
//   lateOf(offsets) -> the same, of seconds after each click      offsetOf(heard, start) -> { k, off }: which click a tap belongs to, and how long after it
//
// - The clicks are played on a clock of their own and not through the music: a game that is halted in the middle of a song stays exactly where it is.
// - What is heard is reckoned as the music reckons it (engine/audio/music.js, M.clock): the clock of the sound, less the delay the browser itself knows of. What is found here is
//   what is left over, and that is what the game needs to be told.
// - A tap is read on the next picture, as a press is in a game: so the same little wait is in both, and falls out.
// - People tap a little BEFORE a steady click, by habit. That is in what is found too, and belongs there: they will do the same in the song.
// - The first taps find the click and do not count. The middle one of the rest is taken, not their mean: one tap gone astray changes nothing. Taps that lie far apart say nothing, and that is said.
export const FIND = { bpm: 80, lead: 2, taps: 8, even: 0.045, most: 0.4, clicks: 40, early: 0.25 };
export const SPB = 60 / FIND.bpm;

// which click a tap belongs to: the one last heard, or the one about to be heard where it is less than a quarter of a beat off
export const offsetOf = (heard, start) => { const f = (heard - start) / SPB, k = Math.floor(f + FIND.early); return { k, off: (f - k) * SPB }; };

const middle = (list) => { const s = [...list].sort((a, b) => a - b), n = s.length; return n ? (n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2) : 0; };
export function lateOf(offsets) {
  const use = offsets.slice(FIND.lead).filter(Number.isFinite); if (use.length < 5) return { ok: false, why: 'few', n: use.length };
  const median = middle(use), spread = middle(use.map((o) => Math.abs(o - median))); if (spread > FIND.even) return { ok: false, why: 'uneven', spread, n: use.length };
  return { ok: true, late: Math.max(0, Math.min(FIND.most, Math.round(median * 100) / 100)), median, spread, n: use.length };
}

export function createLateFinder({ Context = null, frame = (f) => globalThis.requestAnimationFrame(f), every = (f, ms) => { const id = setInterval(f, ms); return () => clearInterval(id); }, now = () => Date.now(), tell = () => {} } = {}) {
  const F = { on: false, taps: 0, of: FIND.lead + FIND.taps, result: null, Context }; let ctx = null, start = 0, next = 0, timer = null, born = 0, offs = new Map();
  const heard = () => ctx.currentTime - (ctx.outputLatency || ctx.baseLatency || 0);
  const click = (t, strong) => { const o = ctx.createOscillator(), g = ctx.createGain(); o.type = 'triangle'; o.frequency.value = strong ? 1320 : 990; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.5, t + 0.003); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.07); o.connect(g); g.connect(ctx.destination); o.start(t); o.stop(t + 0.09); };
  // (clicks are laid down half a second ahead, a few at a time; a sound that never starts, or taps that never come, end it)
  const fill = () => { if (!ctx) return; if (ctx.state && ctx.state !== 'running' && now() - born > 3000) return F.stop('silent'); while (next < FIND.clicks && start + next * SPB < ctx.currentTime + 0.5) { click(start + next * SPB, next % 4 === 0); next++; } if (next >= FIND.clicks && ctx.currentTime > start + FIND.clicks * SPB) F.stop(offs.size >= FIND.lead + 5 ? 'done' : 'quiet'); };
  const done = () => { F.result = lateOf([...offs.entries()].sort((a, b) => a[0] - b[0]).map((e) => e[1])); };
  F.start = () => { F.stop(); const C = F.Context || globalThis.AudioContext || globalThis.webkitAudioContext; if (!C) { F.result = { ok: false, why: 'silent' }; tell(F); return false; } try { ctx = new C(); ctx.resume?.()?.catch?.(() => {}); } catch { ctx = null; F.result = { ok: false, why: 'silent' }; tell(F); return false; }
    start = ctx.currentTime + 0.5; next = 0; born = now(); offs = new Map(); F.on = true; F.taps = 0; F.result = null; fill(); timer = every(fill, 120); tell(F); return true; };
  F.tap = () => { if (!F.on) return; frame(() => { if (!F.on || !ctx) return; const { k, off } = offsetOf(heard(), start); if (k < 0 || k >= FIND.clicks || offs.has(k)) return; offs.set(k, off); F.taps = offs.size; if (F.taps >= F.of) { done(); F.stop(); } else tell(F); }); };
  F.stop = (why) => { if (timer) timer(); timer = null; const c = ctx; ctx = null; if (c) { try { c.close?.()?.catch?.(() => {}); } catch { /* it was closed already */ } } if (!F.on) return; F.on = false; if (why === 'done' && !F.result) done(); else if (why && !F.result) F.result = { ok: false, why }; tell(F); };
  // (for a test, and for the pad to show the click it hears coming: where the clicks are on the clock of what is heard)
  F.where = () => (ctx ? { heard: heard(), start, spb: SPB, state: ctx.state || 'running' } : null);
  return F;
}

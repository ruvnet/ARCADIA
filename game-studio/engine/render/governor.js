// Holding the pace. The governor is fed how long each frame took and decides what the picture is drawn with: how many pixels,
// and (where it is left to choose) which quality tier. It knows nothing of the renderer or the page, so it can be tested with
// made-up frame times: tests/governor.test.mjs.
//
//   const g = createGovernor({ soft, low, dpr, auto, tier, webgpu });
//   g.size(w, h)            the canvas changed size (CSS pixels)
//   const did = g.feed(dt)  after each frame that was not spaced out on purpose; dt in seconds: with a card the time since the
//                           frame before, on a processor what the frame cost from start to finish
//                           -> null, or { tier, why } when the tier should change (everything else is read from g)
//   g.cap                   the pixel ratio to draw with
//   g.n, g.fine, g.still    on a processor: the size of a pixel while anything moves, when nothing does, and which of the two holds
//
// With a graphics card: frames running long give up pixels first (down to 70% of a side). If that is not enough and the tier
// was left to the page, a tier is given up as well, one at a time. Whatever is given up has to buy something: pixels that change
// nothing are given back, and so is a tier, and the pace that is left is taken to be the screen's own (a browser held to thirty
// frames a second is not a slow card). The other way: a desktop on WebGPU that was started at medium and has run at full size
// with room to spare is tried at high, once. If the trial runs long it goes back and stays. Nothing here ever reaches for
// ultra: that one is asked for by hand.
//
// On a processor (soft) the unit is the size of a pixel, n: each drawn pixel covers n by n of the screen's. Frames running long
// (two windows in a row, judged by the middle frame of each, so that a frame in which something was built does not count): one
// size coarser. But much of a frame there is not pixels at all (every corner of every model is worked out whatever the size),
// so a step that does not buy a fifth is taken back and not tried again in that world: a slow sharp picture is better than a
// slow coarse one. From any two sizes measured it is known how a frame divides, and from that what a finer size would cost: it
// is taken when it would still leave a fifth to spare.
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const DOWN = { ultra: 'high', high: 'medium', medium: 'low' };

export function createGovernor(o = {}) {
  const soft = !!o.soft, dpr = o.dpr ?? 1;
  const g = { soft, cap: dpr, max: dpr, min: Math.min(dpr, 0.7), ceiling: dpr, t: 0, slow: 0, quick: 0, calm: 0, w: 0, h: 0,
    slowAt: soft ? 0.062 : 1 / 40, quickAt: soft ? 0.05 : 1 / 55,      // (a processor: a frame that costs 62 ms is shown fifteen times a second on a screen that beats sixty)
    // the tier: whether it may be changed, what it is, and what has been tried
    auto: !!o.auto && !soft, tier: o.tier || (soft ? 'minimal' : 'medium'), stuck: 0, room: 0, raised: !(o.auto && o.webgpu && !o.low && !soft && (o.tier || 'medium') === 'medium'), trial: null,
    // a processor's own
    gave: null, probe: null, paced: false, f: 0, held: 0, wait: 30, clock: 0, askAt: 0,
    n: 1, n0: 1, most: 8, tried: null, finer: null, slowRun: 0, mid: 0, model: { fixed: 0, pixels: 0, learned: false }, fine: 1, still: false, at: 0, cost: 0, hold: null, pixels: o.pixels ?? 150000, sizeAsked: o.size || 0 };

  g.size = (w, h) => {
    if (w === g.w && h === g.h) return false; g.w = w; g.h = h;
    if (soft) { g.n0 = g.sizeAsked || clamp(Math.ceil(Math.sqrt(w * h / g.pixels)), 1, 8); g.fresh(); }
    return true;
  };
  // what to draw with right now (a processor's ratio follows from its pixel size; a held value, for measuring, wins)
  g.ratio = () => (soft ? (g.cap = g.hold ?? 1 / (g.still ? Math.min(g.fine, g.n) : g.n)) : g.cap);

  // What a frame would cost at pixel size n, from what has been measured: a part that is the same at any size (corners, script)
  // and a part that goes with the number of pixels. Until two sizes have been measured, most of a frame is taken not to be pixels
  // (which is how every world here has measured on a processor).
  const costs = [];
  const median = (a) => { const s = [...a].sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
  const guess = (n) => g.model.fixed + g.model.pixels / (n * n);
  const learn = (nA, cA, nB, cB) => { const k = 1 / (nA * nA) - 1 / (nB * nB); if (Math.abs(k) < 1e-6) return; const pixels = Math.max(0, (cA - cB) / k); g.model = { fixed: Math.max(0, cB - pixels / (nB * nB)), pixels, learned: true }; };
  function soften(dt) {
    if (g.still || g.hold != null) { costs.length = 0; g.t = 0; return null; }
    costs.push(dt); g.t += dt; if (g.t < 1.2 || costs.length < 5) return null;
    // (the middle one of the window's frames, not their average: a frame in which something was being built says nothing of the pace)
    const mid = median(costs), n = g.n; costs.length = 0; g.t = 0; g.mid = mid;
    if (!g.model.learned) g.model = { fixed: mid * 0.6, pixels: mid * 0.4 * n * n, learned: false };
    else { const k = mid / Math.max(1e-6, guess(n)); g.model.fixed *= k; g.model.pixels *= k; }      // the split is kept, its size follows what is measured now
    if (g.finer) { learn(g.finer.n, g.finer.cost, n, mid); g.finer = null; }
    if (g.tried) {      // a size coarser was tried in the window just ended: did it buy a fifth?
      const T = g.tried; g.tried = null; learn(T.n, T.cost, n, mid);
      if (mid > T.cost * 0.8) { g.most = T.n; g.n = T.n; g.slowRun = 0; g.calm = 0; return null; }
    }
    if (mid > g.slowAt) {
      g.calm = 0;
      if (++g.slowRun >= 2 && n < g.most && (g.w / (n + 1)) * (g.h / (n + 1)) >= 30000 && !(g.model.learned && guess(n + 1) > mid * 0.8)) { g.tried = { n, cost: mid }; g.n = n + 1; g.slowRun = 0; }
      return null;
    }
    g.slowRun = 0;
    if (n > 1 && guess(n - 1) < g.slowAt * 0.8) { if (++g.calm >= 3) { g.finer = { n, cost: mid }; g.n = n - 1; g.calm = 0; } } else g.calm = 0;
    return null;
  }
  // another world, or the same one started again: what was learned about the last one is let go
  g.fresh = () => { costs.length = 0; g.t = g.f = 0; g.slowRun = 0; g.calm = 0; g.tried = null; g.finer = null; g.model = { fixed: 0, pixels: 0, learned: false }; if (soft) { g.most = 8; if (g.w) g.n = g.n0; } };

  // the pace the screen itself keeps (a browser held to thirty frames a second, say): from here on that is what counts as on time
  const adopt = (avg) => { g.paced = true; g.slowAt = Math.max(g.slowAt, avg * 1.3); g.quickAt = Math.max(g.quickAt, avg * 1.1); };
  // a tier is given up to see whether that buys anything (the answer comes two windows later, under g.probe)
  const giveTier = (avg) => { g.probe = { from: g.tier, before: avg, windows: 0 }; g.raised = true; g.stuck = 0; g.tier = DOWN[g.tier]; return { tier: g.tier, why: 'slow' }; };

  g.feed = (dt) => {
    if (!(dt > 0)) return null;
    if (soft) return soften(dt);
    g.t += dt; g.f++; if (dt > g.slowAt) g.slow += dt; else if (dt < g.quickAt) g.quick += dt;
    if (g.t < 1.5) return null;
    const span = g.t, avg = span / g.f, slow = g.slow > span * 0.55, quick = g.quick > span * 0.97; g.t = g.slow = g.quick = g.f = 0; g.clock += span;
    if (g.trial) {
      // a tier being tried upward: the first window is the cost of building it and is not held against it; the next two decide
      const T = g.trial; T.windows++; if (T.windows > 1 && slow) T.slow++;
      if (T.windows < 3) return null;
      g.trial = null; if (!T.slow) return null;
      g.tier = T.from; return { tier: T.from, why: 'back' };
    }
    if (g.probe) {
      // a tier given up to see whether that buys anything: one window for it to be built, one to measure
      const B = g.probe; if (++B.windows < 2) return null;
      g.probe = null; if (avg < B.before * 0.9) return null;                                  // it bought a tenth or more: kept
      g.tier = B.from; g.askAt = g.clock + 120; adopt(avg); return { tier: B.from, why: 'pace' };      // it bought nothing: nothing more can be had, this is the pace, and the question is not asked again for two minutes
    }
    if (!slow) {
      g.stuck = 0; g.gave = null;
      if (!quick) { g.calm = 0; g.room = 0; g.held = 0; return null; }
      g.calm += span;
      if (g.cap < g.max && g.calm > 9) {
        // pixels come back a tenth at a time, up to just under where they last proved too many; and that mark is itself
        // forgotten after a while (a while that doubles each time it is forgotten in vain), because what was slow may be gone
        const next = Math.min(g.max, g.ceiling, g.cap * 1.1);
        if (next > g.cap * 1.02) { g.cap = next; g.calm = 0; g.held = 0; }
        else if ((g.held += span) >= g.wait) { g.ceiling = g.max; g.wait = Math.min(240, g.wait * 2); g.held = 0; }
      }
      if (!g.raised && g.cap >= g.max && (g.room += span) >= 8) { g.raised = true; g.trial = { from: g.tier, windows: 0, slow: 0 }; g.tier = 'high'; return { tier: 'high', why: 'room' }; }
      return null;
    }
    g.room = 0; g.calm = 0; g.held = 0;
    // Pixels given up have to buy something. When the last steps changed nothing they are given back, as far as the last step
    // that did, and the question becomes whether a tier would (asked once), or whether nothing would and this is simply the pace.
    const spent = g.cap <= g.min, G = g.gave;
    if (G) { if (avg < G.before * 0.97) { G.kept = g.cap; G.none = 0; } else G.none++; G.before = avg; }
    if (G && (G.none >= 2 || (spent && G.none >= 1))) {
      g.cap = G.kept; if (G.kept >= G.cap0) g.ceiling = G.ceiling0; g.gave = null;
      if (g.auto && DOWN[g.tier] && g.clock >= g.askAt) return giveTier(avg);
      adopt(avg); return null;
    }
    if (!spent) { g.gave ||= { cap0: g.cap, kept: g.cap, ceiling0: g.ceiling, before: avg, none: 0 }; g.ceiling = g.cap * 0.97; g.cap = Math.max(g.min, g.cap * 0.84); return null; }
    if (g.auto && DOWN[g.tier] && g.clock >= g.askAt && ++g.stuck >= 2) return giveTier(avg);      // no more pixels to give, and they were buying something to the last: a tier is asked
    return null;
  };
  return g;
}

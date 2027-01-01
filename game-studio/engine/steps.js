// Work that takes long, written once and done in either of two ways: a generator that stops every few milliseconds, for a page that somebody is looking at (scene.js S.begin),
// or all at once, for whoever wants it now.
//
//   function* long(a) { for (...) { ...; yield done; } return result; }
//   const r = atOnce(long(a));                     // now
//   const r = yield* long(a);                      // as a part of something longer
export const atOnce = (it) => { for (;;) { const r = it.next(); if (r.done) return r.value; } };

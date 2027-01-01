// Waves that break come with a table of their own (waves-data.js, 175 KB), so they are fetched when a world first has some. This is all that the rest of the engine loads always.
//   hasBreaks(doc) -> does this world have any?      surf.is -> what has been fetched (breaks.js), or null      surf.need() -> it, once it is here
export const KIND = 'water:break', isBreak = (kind) => kind === KIND || (typeof kind === 'string' && kind.startsWith(KIND + '-'));      // (the one whose every setting is one's own, and the kinds of wave that are ready made: surf/kinds.js)
export const hasBreaks = (doc) => !!doc?.settings?.ground?.water && Object.values(doc.entities || {}).some((e) => isBreak(e.kind) && !e.hidden);
// (surf.shows: what draws whoever surfs (surfers.js); asked for by the scene: need(true))
let is = null, coming = null, shows = null, dressing = null;
export const surf = { get is() { return is; }, get shows() { return shows; }, need: (show) => { coming ||= import('./breaks.js').then((m) => (is = m), (err) => { coming = null; throw err; }); if (!show) return coming; dressing ||= import('./surfers.js').then((m) => (shows = m), (err) => { dressing = null; throw err; }); return Promise.all([coming, dressing]).then(() => is); } };
export const hasSurfers = (doc) => hasBreaks(doc) && Object.values(doc.entities || {}).some((e) => e.c?.surf && !e.hidden);
// the breaks of a world for whoever makes its water, as plain numbers; null where there are none, or where what works them out has not come yet
export const breaksFor = (doc) => (is && hasBreaks(doc) ? is.breaksOf(doc) : null);

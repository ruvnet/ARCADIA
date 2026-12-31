// How the sea is on a day: the same place with more or less swell, with the wind off the land or on it, and with much or little water over the bank. A place where waves break is made for one
// sea (kinds.js, games/surf/places.js), and that is what it has unless whoever plays asks for another: today's, or a big swell.
//
//   dayOf(what, place, date)  -> { what, size, wind, tide, long, words(b) } or null      what: 'made' (null) 'today' 'big'      place: a name; date: 'YYYY-MM-DD'
//   seaOn(D, e)  -> the settings of a break (breaks.js breaksOf) as they are on that day
//   saysOf(D, e) -> it in a few words: "2.1 m, wind off the land, low water: clean and hollow"
//
// Nothing is fetched: a published game can ask nobody for a forecast. Today's sea is drawn from the date and the place, so it is the same for everybody all day, and another tomorrow.
//   size   how high against what the place is made for      wind   -1 off the land (the wave stands clean, its spray blown back) .. 1 on it (it crumbles)
//   tide   -1 low water (hollower, shorter) .. 1 high (fuller, and it breaks along further)      long   how far apart the waves come
import { clamp } from '../math.js';

export const SEAS = ['made', 'today', 'big'];
const lerp = (a, b, t) => a + (b - a) * t, dice = (text) => { let h = 2166136261; for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619); return () => { h = Math.imul(h ^ (h >>> 15), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909); h ^= h >>> 16; return (h >>> 0) / 4294967296; }; };
export const dateOf = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

export function dayOf(what, place = '', date = dateOf()) {
  if (what === 'big') return { what, size: 1.3, wind: -0.7, tide: -0.3, long: 1.12 };
  if (what !== 'today') return null;
  const r = dice(`${place}|${date}`), all = dice(`sea|${date}`)(); r(); const round = (v) => +v.toFixed(2);      // (all: a swell that is up is up along the whole coast, a little more here and a little less there)
  return { what, size: round(clamp(lerp(0.78, 1.24, all) + (r() - 0.5) * 0.14, 0.74, 1.28)), wind: round(clamp(r() * 2 - 1.15, -1, 1)), tide: round(r() * 2 - 1), long: round(lerp(0.9, 1.25, r())) };
}
// What a day does to a break. Higher waves go faster, and so does the break along them, or whoever rides would be left standing before it; and it goes along no faster than it did for the size it has
export function seaOn(D, e) {
  if (!D) return e; const H0 = e.height ?? 1.8, most = H0 > 4 ? 1.12 : H0 > 2.6 ? 1.2 : 1.4, size = Math.min(D.size, most), on = Math.max(0, D.wind), off = Math.max(0, -D.wind);
  return { ...e, height: +(H0 * size).toFixed(3), peel: +((e.peel ?? 5.5) * Math.sqrt(size)).toFixed(3), character: +clamp((e.character ?? 0.5) + 0.10 * off - 0.22 * on - 0.10 * D.tide, 0, 1).toFixed(3), length: +((e.length ?? 90) * (1 + 0.10 * D.tide)).toFixed(1), period: +((e.period ?? 11) * D.long).toFixed(2), vary: +clamp((e.vary ?? 0.3) + 0.18 * on - 0.08 * off, 0.05, 1).toFixed(3), blown: +clamp((e.blown ?? 0.4) * (1 - 0.8 * on) + 0.4 * off, 0, 1).toFixed(3) };
}
export function saysOf(D, e) {
  if (!D || !e) return ''; const b = seaOn(D, e), kind = b.character > 0.78 ? 'hollow' : b.character < 0.3 ? 'soft' : 'steep', air = D.wind < -0.25 ? 'wind off the land' : D.wind > 0.25 ? 'wind on the shore' : 'hardly any wind', water = D.tide < -0.33 ? 'low water' : D.tide > 0.33 ? 'high water' : 'half tide';
  return `${b.height.toFixed(1)} m, ${air}, ${water}: ${D.wind < -0.25 ? 'clean' : D.wind > 0.25 ? 'crumbling' : 'even'} and ${kind}`;
}

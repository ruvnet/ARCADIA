// A world that changes while it is played (play/alter.js: the season, the hour, the weather, the light, the sound), as it is shown. The document stays as it is: what has changed is laid
// over its settings for as long as play goes on, and let go of when it ends. The scene reads its settings through here, and hands on what the game tells it.
//
//   const live = createTurning({ E, S, doc, apply })      apply(): the scene brings its picture up to date with the settings (engine/scene.js applySettings)
//   live.now()          the settings as they are just now      live.grass()   what the grass is and what time of year it is in, or null: as the document has it
//   live.hear(news)     { 'look.fog': 0.002, ..., season?: { from, to, u, at } }, some twelve times a second while something changes
//   live.mist(v)        how much mist to draw where the settings say v
//   live.hour(was)      the hour to show, where the game's own clock has it; else `was`, worked out as it always was      live.end()   play is over, or about to begin
//   live.sky(above)     what the settings ask of the sky (render/skies.js: skyLook), so that a closed sky comes and goes over some seconds      live.over()   those seconds; 0: at once      live.falls()   what may fall from the sky later on: 'snow petals'
//
// A season is more than its numbers. It goes out from the thing that changed it as a wave: trees turn as it reaches them (render/grown.js: turn), and the grass is laid down anew from there
// (grass/meadow.js: turn). Both are told how far it has come and see to the rest themselves, a little in every picture.
import { SEASONS, parseChanges } from './play/alter.js';
import { parseEvents } from './race/events.js';
import { skyLook } from './render/skies.js';

const put = (o, path, v) => { const k = path.split('.'); let q = o; for (let i = 0; i < k.length - 1; i++) q = q[k[i]] ||= {}; q[k.at(-1)] = Array.isArray(v) ? v.slice() : v; };
// (the wave is a little ahead of the light, so that the last tree has turned when the light has)
const FRONT = 0.88;
// how long clouds take to gather and to part, and what falls out of them to begin and to end (seconds)
const OVER = 3.2;

export function createTurning({ E, S, doc, apply }) {
  let over = null, year = null, wave = null, heard = 0, misty = false, later = null, atOnce = false, falls = '';
  const reach = (at) => { const g = doc().settings.ground, h = (g.size || 240) / 2 + (g.vista || 0); return Math.hypot(h + Math.abs(at[0]), h + Math.abs(at[2])); };
  // what the settings say of the grass; and how it is told: all of it goes over by the meadow's own turn, a few rows of the land in each picture, never the whole land in one
  const said = (s) => ({ season: s.ground.season, autumn: s.look.autumn, drought: s.ground.drought || 0, mix: s.ground.mix, tall: s.ground.grassTall ?? 1 }), far = (a, b, by) => a.season !== b.season || a.mix !== b.mix || ['autumn', 'drought', 'tall'].some((k) => Math.abs(a[k] - b[k]) > by), sow = (u, at) => { if (E.meadow?.on) E.meadow.turn(year, u, at); };
  const V = {
    on: () => !!over, now: () => over || doc().settings, grass: () => year,
    // now: it had all come about before (a game that goes on where it was left), and nobody saw how
    hear(news, now = false) {
      over ||= structuredClone(doc().settings); year ||= said(over); heard = performance.now(); atOnce = now; let loud = false; for (const [path, v] of Object.entries(news)) { if (path === 'season') continue; put(over, path, v); if (path.startsWith('sound.')) loud = true; }
      const t = news.season; if (t) { if (wave?.to !== t.to) { wave = { to: t.to, at: t.at || [0, 0, 0], far: reach(t.at || [0, 0, 0]), u: 0 }; year = { ...said(over), season: t.to, autumn: SEASONS[t.to]?.['look.autumn'] ?? 0 }; sow(0, wave.at); } wave.u = t.u; }
      else if (!wave && far(year, said(over), 0.08)) { year = said(over); sow(1, S.game?.player && !S.game.player.gone ? S.game.at(S.game.player) : null); }      // (no season, but a drought that comes, or grass that grows: in small steps)
      apply(); if (loud) S.sound?.change?.(over.sound);
    },
    // each picture, while a season is on its way: what turns late (a tree still growing its new leaves) is not hurried
    step() {
      if (!wave) { if (year && performance.now() - heard > 500 && far(year, said(over), 1e-6)) { year = said(over); sow(1, null); apply(); } return; }
      const k = Math.min(1, wave.u / FRONT), all = E.grove ? E.grove.turn(wave.to, wave.at, k >= 1 ? Infinity : wave.far * k) : true; sow(wave.u, wave.at); if (wave.u >= 1 && all) wave = null;
    },
    // Mist is part of every shader of a world that has some, and to begin or to end having it is to build all of them anew: half a second in which nothing moves. Where something in the world
    // may bring mist, or take it away, it is there from the start, at the least far too thin to be seen. So it is with a closed sky: its clouds are drawn into the picture, and their shade is
    // in every shader; where something may bring rain or snow the picture is made with them from the start, and nothing is up there (render/clouds.js: empty). Both in the editor too: then
    // to begin a game is not to build everything anew either.
    mist: (v) => (misty && !(v > 0) ? 1e-6 : v),
    know() {
      misty = false; later = null; falls = ''; const s = doc().settings, own = skyLook(s).cloud, kinds = new Set(), texts = Object.values(doc().entities || {}).map((e) => e.c?.alter?.changes).filter(Boolean); if (s.race?.events) for (const e of parseEvents(s.race.events).events) if (e.weather && e.weather !== 'clear') texts.push(`look.weather ${e.weather}\nlook.weatherAmount ${e.amount ?? 0.6}`);      // (an event on a circuit has its own weather)
      for (const text of new Set(texts)) { if (/look\.mist\b/.test(text)) misty = true; if (!/look\.weather\b|cloud\.on\b/.test(text)) continue;
        const then = structuredClone(s); for (const { path, value } of parseChanges(text).changes) if (/^(look\.weather|cloud\.)/.test(path)) { put(then, path, value); if (path === 'look.weather' && value !== 'clear') kinds.add(value); } if (later) continue; const c = own || skyLook(then).cloud; if (c) later = { ...c, cover: 0, high: 0, fog: 0, empty: true };
      } falls = [...kinds].join(' ');
    },
    falls: () => falls,
    over: () => (over && !atOnce ? OVER : 0),
    sky(above) {
      const c = above.cloud; if (!c && !later) return above; if (!over) return c ? above : { ...above, cloud: later };
      return { ...above, cloud: c ? { ...c, over: OVER, now: atOnce } : later ? { ...later, over: OVER } : null };
    },
    hour(was) { const G = S.game; return G && over && G.hour != null ? Math.round(G.hour * 100) / 100 % 24 : was; },
    end() { const was = !!over; over = year = wave = null; atOnce = false; V.know(); return was; },
  };
  return V;
}

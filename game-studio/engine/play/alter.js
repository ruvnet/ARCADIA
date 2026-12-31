// The world itself changes while it is played: the behaviour "Changes the world" (c.alter). Set going, a thing takes the settings it names from what they are now to
// what it says, over so many seconds: dusk falls, mist comes up, the year turns from spring to summer. Nothing here draws: the game is told what each setting is
// just now (G.now(path)), and whoever shows it is told of every change (host.settings). The document is left as it is: the next game begins as this one did.
//
//   parseChanges(text, season) -> { changes: [{ path, value }], season, problems: [sentence] }
//       one change a line, the setting's name and what it is to become:   look.autumn 1    ground.drought 0.4    look.weather leaves    look.airTint 0.5 0.6 1    hour 17.5
//   createAlters(G, { doc, host, fx, done }) -> { start(T), step(dt), now(path), again(season, values, hour, day) }
import { SETTINGS } from '../world.js';
import { fit } from '../kit.js';

// What a season is made of. A line in the changes says otherwise where it should. (Trees and grass are told the season itself.)
export const SEASONS = {
  spring: { 'ground.season': 'spring', 'look.autumn': 0, 'look.snow': 0, 'look.blossom': 1 }, summer: { 'ground.season': 'summer', 'look.autumn': 0, 'look.snow': 0, 'look.blossom': 0 },
  autumn: { 'ground.season': 'autumn', 'look.autumn': 1, 'look.snow': 0, 'look.blossom': 0 }, winter: { 'ground.season': 'winter', 'look.autumn': 0, 'look.snow': 0.75, 'look.blossom': 0 },
};
// What can change while a world is played: how it looks and sounds, the hour, the weather, what the grass does. Not the lie of the land, what trees and grass are
// drawn as, which physics moves it or what winning is: those are the ground a game stands on.
const CAN = /^(hour$|world\.clock$|look\.|cloud\.|water\.(?!level$|float$)|sound\.(?!track|effects)|ground\.(season|drought|mix|grassTall)$)/, NOT = new Set(['look.grass', 'look.trees', 'look.sky', 'look.lut', 'look.reach', 'look.style']);
export const canChange = (path) => Object.hasOwn(SETTINGS, path) && CAN.test(path) && !NOT.has(path);
const LINES = 24;

export function parseChanges(text, season = 'as it is') {
  const map = new Map(Object.entries(SEASONS[season] || {})), problems = []; let n = 0;
  for (const raw of String(text || '').split(/[\n;]+/)) {
    const line = raw.trim(); if (!line) continue; const at = `change ${++n}`, sp = line.search(/[\s=:]+/), path = (sp < 0 ? line : line.slice(0, sp)).replace(/^settings\./, ''), rest = sp < 0 ? '' : line.slice(sp).replace(/^[\s=:]+/, '').trim();
    if (!Object.hasOwn(SETTINGS, path)) { problems.push(`${at}: the world has no setting called "${path.slice(0, 40)}"`); continue; }
    if (!canChange(path)) { problems.push(`${at}: "${path}" cannot change while a world is played`); continue; }
    if (!rest) { problems.push(`${at}: say what "${path}" is to become, as in "${path} ${show(SETTINGS[path])}"`); continue; }
    if (map.size >= LINES) { problems.push(`${at}: ${LINES} changes at most; left out`); continue; }
    const f = SETTINGS[path], given = f.t === 'color' ? rest.split(/[\s,]+/).map(Number) : f.t === 'bool' ? /^(true|on|yes|1)$/i.test(rest) : f.t === 'num' || f.t === 'int' ? Number(rest) : rest, [v, bad] = fit(f, given);
    if (bad && !(typeof given === 'number' && Number.isFinite(given))) { problems.push(`${at}: "${path}" cannot be "${rest.slice(0, 40)}"${f.options ? `; it can be ${f.options.join(', ')}` : ''}`); continue; }
    map.set(path, v);
  }
  return { changes: [...map].map(([path, value]) => ({ path, value })), season: SEASONS[season] ? season : null, problems };
}
const show = (f) => (f.t === 'color' ? f.d.join(' ') : f.t === 'pick' ? f.options[1] ?? f.d : f.max != null ? f.max : f.d);

const at = (o, path) => path.split('.').reduce((v, k) => (v == null ? v : v[k]), o), ease = (t) => t * t * (3 - 2 * t);
const TELL = 1 / 12;      // seconds between one telling and the next: a light that turns over some seconds need not be worked out for every picture

export function createAlters(G, { doc, host, fx, done, hour }) {
  const live = new Map(), runs = []; let told = 0, news = {};
  const A = { live, runs, season: at(doc.settings, 'ground.season') || 'summer', now: (path) => (live.has(path) ? live.get(path) : at(doc.settings, path)) };
  const put = (path, value) => { live.set(path, value); news[path] = value; if (path === 'hour') hour(value); };
  // a thing begins. What another was still changing, this one takes over from where it has got to
  A.start = (T) => {
    const k = T.c.alter, { changes, season } = parseChanges(k.changes, k.season); if (runs.some((r) => r.T === T) || (!changes.length && !season)) return false; const paths = new Set(changes.map((c) => c.path)); for (const r of runs) r.items = r.items.filter((q) => !paths.has(q.path));
    const items = changes.map(({ path, value }) => { const f = SETTINGS[path], from = path === 'hour' ? G.hour : A.now(path); let to = value; if (path === 'hour' && to < from) to += 24; return { path, from, to, glide: f.t === 'num' || f.t === 'int' || f.t === 'color', whole: f.t === 'int' }; });
    runs.push({ T, t: 0, over: Math.max(0, k.over), items, season, was: A.season, half: false }); fx('alter', T, { season, over: k.over }); return true;
  };
  A.step = (dt) => {
    if (!runs.length) return; told += dt; let end = false;
    for (let i = runs.length - 1; i >= 0; i--) {
      const r = runs[i]; r.t += dt; const u = r.over > 0 ? Math.min(1, r.t / r.over) : 1, k = ease(u), half = u >= 0.5;
      if (told >= TELL || u >= 1 || (half && !r.half)) for (const q of r.items) { if (q.glide) { const v = Array.isArray(q.to) ? q.to.map((b, j) => q.from[j] + (b - q.from[j]) * k) : u >= 1 ? q.to : q.from + (q.to - q.from) * k; put(q.path, q.path === 'hour' ? v % 24 : q.whole ? Math.round(v) : v); } else if (half && !r.half) put(q.path, q.to); }      // (what cannot be half one thing and half another changes in the middle)
      if (half && !r.half) { r.half = true; if (r.season) A.season = r.season; }
      if (r.season) { news.season = { from: r.was, to: r.season, u, at: G.at(r.T) }; end ||= u >= 1; }
      if (u >= 1) { runs.splice(i, 1); fx('altered', r.T, { season: r.season }); done(r.T); end = true; }
    }
    if (told >= TELL || end) { told = 0; if (Object.keys(news).length) { const said = news; news = {}; host.settings?.(said); } }
  };
  // a game that goes on where it was left (progress.js): everything is as it had become, at once
  A.again = (season, values, hour, day) => { news = {}; for (const [path, v] of values) put(path, v); G.hour = hour; G.day = day || 1; const was = A.season; if (season && season !== was) { A.season = season; news.season = { from: was, to: season, u: 1, at: G.player ? G.at(G.player) : [0, 0, 0] }; } const said = news; news = {}; if (Object.keys(said).length) host.settings?.(said, true); };
  return A;
}

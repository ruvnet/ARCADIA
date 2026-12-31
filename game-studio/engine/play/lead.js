// What the player can do next for the step of a quest that is in hand: where to go, whom to see, what to pick up. Most steps name it. But what a step names may still wait to be brought
// (a bell that will ring only when three lanterns burn): then it is whatever brings that, and whatever sets that going, back to the things that can be done now. The screen says how far
// the nearest of them is, and a bot walks there (tools/bots.mjs: wayfarerBot).
//
//   leadOf({ step, list, player, defeated }) -> [T, ...]      step: { need, name, n }; list: every thing in the game; empty when there is nothing to go to (a step that waits)
import { setsOff, namesOf, each } from './components.js';
const low = (v) => String(v ?? '').trim().toLowerCase();

// can the player still set this one off, by coming to it, taking it, defeating it or speaking to it?
const open = (T, comp) => !T.gone && (comp === 'trigger' ? !(T.fired && T.c.trigger.once) : comp === 'pickup' ? true : comp === 'health' || comp === 'calm' ? T.hp == null || T.hp > 0 : comp === 'talk' ? !T.did : false);

// (who sets off what does not change while a game is played: it is worked out once for its list)
const known = new WeakMap(), wires = (list) => { let w = known.get(list); if (!w) known.set(list, w = list.flatMap((T) => setsOff(T.c || T.e.c).map((l) => ({ T, comp: l.comp, does: l.does, names: new Set(namesOf(l.comp, (T.c || T.e.c)[l.comp]).map(low)) })))); return w; };

export function leadOf({ step: s, list, player, defeated = 0 }) {
  if (!s) return []; const out = new Set(), seen = new Set(), here = (T) => !T.gone && T !== player, called = (name) => list.filter((T) => low(T.e.name) === low(name));
  // whatever does this to things of that name (brings them, sets them going): itself, if the player can set it off; else what sets it going in turn
  const behind = (name, does) => { const key = does + ' ' + low(name); if (seen.has(key)) return; seen.add(key);
    for (const { T, comp, does: d, names } of wires(list)) { if (d !== does || !names.has(low(name))) continue; if (open(T, comp)) out.add(T); else if (T.gone) { if (T.why === 'waits' && T.e.name) behind(T.e.name, 'brings'); } else if ((comp === 'counter' && !T.tally?.done) || (comp === 'timer' && !T.timer?.on && !T.timer?.done) || comp === 'alter') { if (T.e.name) behind(T.e.name, 'sets going'); } } };
  const find = (pool) => { const there = pool.filter(here); if (there.length) for (const T of there) out.add(T); else for (const T of pool) if (T.gone && T.why === 'waits' && T.e.name) behind(T.e.name, 'brings'); };
  if (s.need === 'talk' || s.need === 'reach') find(called(s.name)); else if (s.need === 'build') find(called(s.name).some((T) => T.gone) ? list.filter((T) => T.c.yard) : []); else if (s.need === 'take') find(called(s.name).filter((T) => T.c.pickup));
  else if (s.need === 'collect') find(list.filter((T) => T.c.pickup?.give === 'score' && T.why !== 'picked')); else if (s.need === 'clear') { const whom = s.name ? new Set(each(s.name).map(low)) : null, foes = list.filter((T) => T.c.health && (whom ? whom.has(low(T.e.name)) : T.c.health.counts) && T !== player && T.why !== 'defeated' && T.why !== 'calmed'), there = foes.filter(here); for (const T of there) out.add(T); if (!there.length || (s.n && there.length < s.n - defeated)) for (const T of foes) if (T.gone && T.why === 'waits' && T.e.name) behind(T.e.name, 'brings'); }
  return [...out];
}

// What in a world's game cannot work as it is written: names that nothing answers to. A game is wired by names (a quest step
// names who to speak with, a plate names the door it opens, a gate names its key), and a name is easy to get wrong. This reads
// the document only; nothing is played.
//
//   checkGame(doc) -> [{ id, comp, text }]      id: the thing it concerns (null for the world's own settings), comp: which behaviour
import { checkQuest, parseGoals } from './quest.js';
import { setsOff, namesOf, roundsOf, each } from './components.js';
import { parseChanges } from './alter.js';
import { parseScreen, parseKeys, partsOf, BOARD, TO } from './screen.js';

const lower = (v) => String(v ?? '').trim().toLowerCase();

export function checkGame(doc) {
  const all = (doc.order || []).map((id) => doc.entities[id]).filter(Boolean), out = [];
  const brought = new Set(); for (const e of all) for (const l of setsOff(e.c)) if (l.does === 'brings') for (const name of namesOf(l.comp, e.c[l.comp])) brought.add(lower(name)); const yards = all.filter((e) => e.c?.yard && !e.hidden), up = all.filter((e) => e.c?.raise); if (yards.length) for (const e of up) { brought.add(lower(e.name)); for (const name of each(e.c.raise.comes)) brought.add(lower(name)); }      // (what the player may put up, and who comes to live by it)
  // (a button that the game's maker put on the screen sets things off as a Trigger does: screen.js)
  const shown = parseScreen(doc.settings?.screen?.layout), knobs = shown.own.filter((b) => b.kind === 'button' && TO.includes(b.does) && b.to), hitters = knobs.map((b) => ({ name: b.text, c: { trigger: { action: b.does, thing: b.to } } })); for (const b of knobs) if (b.does === 'brings') for (const n of each(b.to)) brought.add(lower(n));
  const here = all.filter((e) => !e.hidden || brought.has(lower(e.name)));      // what is in the game at some time: everything not hidden, and what is hidden but can be brought
  const named = (name, list = here) => list.filter((e) => lower(e.name) === lower(name)), call = (e) => (e.name ? `"${e.name}"` : e.id);
  const wired = [...here, ...hitters]; for (const text of [...shown.problems, ...parseKeys(doc.settings?.controls?.keys).problems]) out.push({ id: null, comp: 'screen', text });
  for (const b of knobs) for (const n of each(b.to)) if (!all.some((e) => lower(e.name) === lower(n))) out.push({ id: null, comp: 'screen', text: `the button "${b.text}" ${b.does} "${n}", and nothing here has that name` });
  for (const b of shown.own) if (b.kind === 'button' && b.does === 'uses' && b.to && !all.some((e) => e.c?.pickup?.keep && lower(e.name) === lower(b.to))) out.push({ id: null, comp: 'screen', text: `the button "${b.text}" uses "${b.to}", and no Pickup of that name goes in the bag (Keep)` });
  if (shown.own.some((b) => b.kind === 'bag') && !all.some((e) => e.c?.pickup?.keep || e.c?.trigger?.needs)) out.push({ id: null, comp: 'screen', text: 'the screen has a bag, and nothing here can go in it: give a Pickup a name and turn its Keep on' });
  { const l = partsOf(doc); for (const [id] of shown.parts) if (!l.some((p) => p.id === id) && !['stick', 'a', 'b', 'say', 'goal', 'time', 'score', 'health', 'best wave', 'this wave', 'groove', 'ring', 'food', 'wood', 'stone', 'carrying', 'place', ...Object.keys(BOARD)].includes(id)) out.push({ id: null, comp: 'screen', text: `the screen speaks of "${id}", which this game does not show. It shows: ${l.map((p) => p.id).join(', ')}` }); }
  if ((doc.settings?.game?.goal || 'none') === 'quest') for (const text of checkQuest(doc.settings.game.quest, here).problems) out.push({ id: null, comp: 'quest', text });
  if (doc.settings?.game?.goals) { const g = parseGoals(doc.settings.game.goals); for (const text of g.problems) out.push({ id: null, comp: 'goals', text }); if (g.steps.length && !here.some((e) => e.c && e.c.surf && e.c.player)) out.push({ id: null, comp: 'goals', text: 'there are goals, but nobody who is played surfs: give whoever is played the Surfs behaviour (c.surf), and the sea "Waves that break"' }); }
  for (const e of up) { const tell = (text) => out.push({ id: e.id, comp: 'raise', text: `${call(e)}: ${text}` }); if (!e.name) tell('Can be put up, but has no name'); if (!e.hidden) tell('Can be put up, but is there already: hide it, so that it waits'); if (!yards.length) tell('Can be put up, but there is no Building yard to set going (c.yard)');
    for (const n of each(e.c.raise.comes)) { const q = named(n, all); if (!q.length) tell(`"${n}" is to come and live by it, but nothing in the world has that name`); else if (!q.some((t) => t.hidden && t.c?.lives)) tell(`"${n}" is to come and live by it: let them wait hidden, with Lives here`); } }
  for (const e of here) {
    for (const l of setsOff(e.c)) {
      const add = (text) => out.push({ id: e.id, comp: l.comp, text: `${call(e)}: its ${l.label} ${l.does} ${text}` });
      if (!l.thing) { add('nothing yet: write the name of a thing in "thing"'); continue; }
      if (l.thing.includes('{n}')) {                              // one name for each time the rule does its thing: "Wave {n}" is Wave 1, Wave 2...
        const rounds = roundsOf(l.comp, e.c[l.comp]), names = namesOf(l.comp, e.c[l.comp]), want = rounds === 99 ? names.slice(0, 1) : names, missing = want.filter((n) => !named(n, all).length);
        if (rounds === 1) add(`"${l.thing}", but {n} only counts in a rule that does its thing more than once (a Timer with "every" above nothing, a Counter that counts again)`);
        else if (missing.length) add(`"${l.thing}", but nothing in the world is named ${missing.map((n) => `"${n}"`).join(' or ')}`);
        else if (l.does === 'brings') { const there = want.filter((n) => !named(n, all).some((t) => t.hidden)); if (there.length) add(`"${l.thing}", but ${there.map((n) => `"${n}"`).join(' and ')} ${there.length > 1 ? 'are' : 'is'} already there: hide ${there.length > 1 ? 'them' : 'it'} so that ${there.length > 1 ? 'they wait' : 'it waits'} to be brought`); }
        continue;
      }
      for (const thing of each(l.thing)) {
      const hit = named(thing, all);
      if (!hit.length) { add(`"${thing}", but nothing in the world has that name`); continue; }
      if (l.does === 'brings' && !hit.some((t) => t.hidden)) add(`"${thing}", which is already there: hide it (hidden: true, the eye in the Scene list) so that it waits to be brought`);
      else if (l.does === 'sets going' && !hit.some((t) => t.c && ((t.c.mover && t.c.mover.waits) || (t.c.timer && t.c.timer.waits) || (t.c.bot && t.c.bot.waits) || t.c.light?.when === 'once set going' || t.c.counter || t.c.alter || t.c.yard || (t.c.works && t.c.works.waits)))) add(`"${thing}", which does not wait to be set going: give it the Moves to and fro behaviour with "waits" on (c.mover.waits: true), a Timer or a Bot that waits, a Gives light that is lit once set going, a Counter, Changes the world, or a Building yard`);
      else if (l.does === 'takes away' && !named(thing).length) add(`"${thing}", which is hidden and never brought, so it is never there to take away`);
      }
    }
    // a rule that says nothing and does nothing; a counter nothing ever counts; a timer that waits for something that never comes
    for (const name of ['timer', 'counter']) { const k = e.c && e.c[name]; if (!k) continue; const label = name === 'timer' ? 'Timer' : 'Counter';
      if (k.does === 'says' && !String(k.text ?? '').trim()) out.push({ id: e.id, comp: name, text: `${call(e)}: its ${label} says nothing yet: write what it says in "text", or choose something else for it to do` });
      const set = wired.some((o) => setsOff(o.c).some((l) => l.does === 'sets going' && each(l.thing).some((n) => lower(n) === lower(e.name))));
      if (name === 'counter' && !set) out.push({ id: e.id, comp: name, text: `${call(e)}: nothing sets this Counter going, so it never counts: have a Trigger, a Pickup, a defeat or a Timer "set going" ${e.name ? `"${e.name}"` : 'it (it needs a name first)'}` });
      if (name === 'timer' && k.waits && !set) out.push({ id: e.id, comp: name, text: `${call(e)}: its Timer waits, and nothing sets it going: turn "waits" off, or have something "set going" ${e.name ? `"${e.name}"` : 'it (it needs a name first)'}` });
    }
    // what changes the world: lines that cannot be read, and one that waits for ever
    if (e.c?.yard) { const tell = (text) => out.push({ id: e.id, comp: 'yard', text: `${call(e)}: ${text}` }); if (!up.length) tell('is a Building yard, but nothing here Can be put up (c.raise, on hidden things)'); if (yards[0] !== e) tell('is a second Building yard: a world has one'); if (e.name && !all.some((q) => setsOff(q.c).some((l) => l.does === 'sets going' && each(l.thing).some((n) => lower(n) === lower(e.name))))) tell('is a Building yard that nothing sets going: let something set it going by its name'); }
    if (e.c?.alter) { const k = e.c.alter, r = parseChanges(k.changes, k.season), tell = (text) => out.push({ id: e.id, comp: 'alter', text: `${call(e)}: its Changes the world: ${text}` }); for (const p of r.problems) tell(p); if (!r.changes.length) tell('it changes nothing yet: choose a season, or write what is to change, as in "look.weather rain"');
      if (k.waits && !wired.some((o) => setsOff(o.c).some((l) => l.does === 'sets going' && each(l.thing).some((n) => lower(n) === lower(e.name))))) tell(`it waits, and nothing sets it going: turn "waits" off, or have something "set going" ${e.name ? `"${e.name}"` : 'it (it needs a name first)'}`); }
    // people who live here: what they name must be there, and there must be somewhere to go
    if (e.c?.lives) { const k = e.c.lives, tell = (text) => out.push({ id: e.id, comp: 'lives', text: `${call(e)}: ${text}` }); if (!e.c.walk) tell('lives here but does not walk: give them the Walks behaviour (c.walk)'); if (String(k.home || '').trim() && !named(k.home).length) tell(`their home is "${k.home}", but nothing in the world has that name`); if (!String(k.home || '').trim()) tell('they have no home: write the name of a house in "home", or they are out all night');
      for (const w of each(k.work)) if (!named(w).some((t) => t.c?.place)) tell(`they work at "${w}", which is not A place for anything (c.place)`); if (!here.some((o) => o.c?.place)) tell('there is nowhere to go: make some things A place for work, food or company (c.place)'); }
    if (e.c?.bell && lower(e.c.bell.needs) && !named(e.c.bell.needs, all).some((t) => t.c?.pickup)) out.push({ id: e.id, comp: 'bell', text: `${call(e)}: the bell needs "${e.c.bell.needs}", but no Pickup has that name` });
    if (e.c?.calm && !here.some((o) => o.c?.bell) && !e.c.talk) out.push({ id: e.id, comp: 'calm', text: `${call(e)}: can be calmed, but nobody here rings a bell (c.bell, on the player) and they cannot be spoken to (c.talk)` });
    if (e.c?.bot?.waits && !wired.some((o) => setsOff(o.c).some((l) => l.does === 'sets going' && each(l.thing).some((n) => lower(n) === lower(e.name))))) out.push({ id: e.id, comp: 'bot', text: `${call(e)}: it waits, and nothing sets it going, so it stands there until it is hurt: turn "waits" off, or have something "set going" ${e.name ? `"${e.name}"` : 'it (it needs a name first)'}` });
    const t = e.c && e.c.trigger, needs = t ? String(t.needs ?? '').trim() : '';
    if (needs) {
      const keys = named(needs, all).filter((k) => k.c && k.c.pickup);
      if (!keys.length) out.push({ id: e.id, comp: 'trigger', text: `${call(e)}: its Trigger needs "${needs}", but no Pickup has that name` });
      else if (!keys.some((k) => here.includes(k))) out.push({ id: e.id, comp: 'trigger', text: `${call(e)}: its Trigger needs "${needs}", which is hidden and never brought` });
      else if (t.who === 'anything') out.push({ id: e.id, comp: 'trigger', text: `${call(e)}: its Trigger needs "${needs}", so only the player can set it off (things carry nothing)` });
    }
  }
  return out;
}

// A quest: steps the player takes in order. It is written as plain text in the world's game settings (game.quest), one step a
// line, so anyone can read it and change it:
//
//   talk Elder Sato | Speak with Elder Sato at the bell house
//   collect 5 | Gather five blossoms
//   take Key | Take the key from the well
//   clear | Break the hush thorns at the standing stones
//   reach Bell house | Go back to the bell
//   surf tube 3 | Stay under the lip for three seconds
//
// Before the bar is what the step needs; after it, what the player is told to do. A semicolon separates steps as a new line does.
import { each } from './components.js';

export const NEEDS = {
  talk: 'talk <name>: speak with the thing of that name (it must have the Talks behaviour)',
  reach: 'reach <name>: come to the thing of that name (if it has a Trigger: set the trigger off)',
  take: 'take <name>: take the Pickup of that name',
  collect: 'collect <n>: the score reaches n',
  clear: 'clear [n]: n of the things whose health "counts" are defeated; every one of them when no number is given; or clear <names, commas between>: everything of those names is defeated, or calmed',
  build: 'build <name>: the player has put up the thing of that name (it must have the Can be put up behaviour, and the world a Building yard)',
  wait: 'wait <seconds>: that long passes',
  surf: 'surf <what> [n]: something done on a wave by whoever is played, since the step began. ',
};
// what a step can ask of somebody who surfs: [what it is, how the player is told when the step has no words of its own, whether it needs a number]
const many = (n) => Number(n).toLocaleString('en');
export const SURFS = {
  wave: ['a wave ridden out and not fallen off', () => 'Ride a wave to its end'], score: ['a wave worth n, of ten', (n) => `Ride a wave worth ${n}`, true], long: ['a ride n metres long', (n) => `Ride ${n} metres on one wave`, true],
  tube: ['n seconds under the lip in one go', (n) => `Stay under the lip for ${n} second${n === 1 ? '' : 's'}`, true], air: ['a flight off the lip, landed', () => 'Fly off the lip and land it'], spin: ['a flight turned through n degrees (180, 360, 540 and so on), landed', (n) => `Turn ${n} degrees in the air and land it`, true],
  flip: ['a flight head over heels, landed', () => 'Go head over heels and land it'], grab: ['a flight with n different holds of the board (1 if no number is given)', (n) => (n > 1 ? `Hold the board ${n} ways in one flight` : 'Take hold of the board in the air')],
  snap: ['a snap at the top of the wave', () => 'Snap at the top of the wave'], lip: ['a hard turn off the lip', () => 'Turn hard off the lip'], cutback: ['a cutback', () => 'Cut back to where the wave breaks'], floater: ['a floater', () => 'Float along the top of the lip'],
  combo: ['a combination worth n points that became theirs', (n) => `Join tricks worth ${many(n)} points`, true], points: ['n points in all, from the start of the game', (n) => `Make ${many(n)} points`, true], dolphin: ['in the air while a dolphin is, or over one', () => 'Fly when a dolphin does'], birds: ['through the birds', () => 'Fly through the birds'],
  five: ['five toes over the nose of a long board', () => 'Walk to the nose and hang five'], ten: ['ten toes over the nose of a long board', () => 'Stay on the nose and hang ten'],
  slide: ['a tail slide at the lip (two taps)', () => 'Slide the tail at the lip: tap twice'], layback: ['n seconds laid back into the wave (both buttons)', (n) => `Lay back into the wave for ${n} second${n === 1 ? '' : 's'}`, true], stall: ['a stall that brought the tube over them (a tap of the second button)', () => 'Stall, and let the tube come over you'],
  kick: ['the board turned over in the air, landed (a tap in the air)', () => 'Land a kickflip'], shove: ['the board turned round in the air, landed (two taps of the second button)', () => 'Land a shove-it'], revert: ['a revert: a tap just after landing', () => 'Land and revert'],
  sling: ['a rope let go at the right moment, where a ski tows them in', () => 'Let go of the rope at the right moment'], late: ['a late drop: up on their feet when the wave is already steep', () => 'Take a late drop'],
};
NEEDS.surf += 'What it can be: ' + Object.entries(SURFS).map(([k, v]) => `${k}${v[2] ? ' n' : ''} (${v[0]})`).join('; ');
const words = { surf: (s) => SURFS[s.what][1](s.n || 1), talk: (s) => `Speak with ${s.name}`, reach: (s) => `Go to ${s.name}`, take: (s) => `Take the ${s.name}`, collect: (s) => `Bring the score to ${s.n}`, clear: (s) => (s.n ? `Defeat ${s.n}` : s.name ? `Defeat ${s.name}` : 'Defeat them all'), build: (s) => `Put up the ${s.name}`, wait: () => 'Wait' };

// text -> { steps: [{ need, name, n, text }], problems: [sentence, ...] }. A line that cannot be read is left out and said so.
export function parseQuest(text) {
  const steps = [], problems = [];
  for (const raw of String(text || '').split(/[\n;]+/)) {
    const line = raw.trim(); if (!line) continue;
    const bar = line.indexOf('|'), head = (bar < 0 ? line : line.slice(0, bar)).trim(), told = bar < 0 ? '' : line.slice(bar + 1).trim(), sp = head.search(/\s/);
    const need = (sp < 0 ? head : head.slice(0, sp)).toLowerCase(), arg = sp < 0 ? '' : head.slice(sp + 1).trim(), at = `quest step ${steps.length + problems.length + 1}`;
    if (!Object.hasOwn(NEEDS, need)) { problems.push(`${at}: "${need}" is not something a step can need. A step starts with one of: ${Object.keys(NEEDS).join(', ')}`); continue; }
    const named = need === 'talk' || need === 'reach' || need === 'take' || need === 'build' || (need === 'clear' && !!arg && !/^[-+\d.]/.test(arg)), n = named ? 0 : Number(arg);      // (a step that clears can say whom)
    if (named && !arg) { problems.push(`${at}: "${need}" needs the name of a thing, as in "${need} Elder | ..."`); continue; }
    if ((need === 'collect' || need === 'wait') && !(n > 0)) { problems.push(`${at}: "${need}" needs a number above zero, as in "${need} 5 | ..."`); continue; }
    if (need === 'clear' && arg && !named && !(n > 0)) { problems.push(`${at}: "clear" takes a number above zero, the names of whom to defeat, or nothing for all of them`); continue; }
    let what = ''; if (need === 'surf') { const [w, v] = arg.toLowerCase().split(/\s+/); if (!Object.hasOwn(SURFS, w)) { problems.push(`${at}: "surf ${w || ''}" is not something that is done on a wave. It is one of: ${Object.keys(SURFS).join(', ')}`); continue; } const k = Number(v); if (SURFS[w][2] && !(k > 0)) { problems.push(`${at}: "surf ${w}" needs a number above zero, as in "surf ${w} ${w === 'spin' ? 360 : w === 'combo' || w === 'points' ? 10000 : 3} | ..."`); continue; } what = w; }
    const s = { need, name: named ? arg : '', n: need === 'surf' ? Number(arg.split(/\s+/)[1]) || 0 : n > 0 ? n : 0, text: '', ...(what ? { what } : {}) }; s.text = (told || words[need](s)).slice(0, 160); steps.push(s);
  }
  return { steps, problems };
}
// Goals: things to tick off while a game is played, in any order and each once for good (settings.game.goals). They are written as a quest's steps are, and so far only what is done on a wave
// can be one. -> { steps: [{ key, what, n, text }], problems }      key: what tells one goal from another, for whoever keeps which are done
export function parseGoals(text) {
  const q = parseQuest(text), steps = [], problems = q.problems.map((p) => p.replace(/^quest step/, 'goal'));
  q.steps.forEach((s, i) => { if (s.need !== 'surf') { problems.push(`goal ${i + 1}: "${s.need}" cannot be a goal yet. A goal is something done on a wave: it starts with surf`); return; } const key = s.n ? `${s.what} ${s.n}` : s.what; if (steps.some((g) => g.key === key)) { problems.push(`goal ${i + 1}: "surf ${key}" is there twice`); return; } steps.push({ key, what: s.what, n: s.n, text: s.text }); });
  if (steps.length > 8) problems.push(`there are ${steps.length} goals: more than 8 do not fit on the card at the end`);
  return { steps: steps.slice(0, 8), problems };
}
// the same, held against a world: every thing a step names must be there (entities: the document's list)
export function checkQuest(text, entities) {
  const q = parseQuest(text), same = (a, b) => String(a || '').trim().toLowerCase() === String(b || '').trim().toLowerCase();
  q.steps.forEach((s, i) => {
    if (!s.name) return; if (s.need === 'clear') { for (const name of each(s.name)) { const foes = entities.filter((e) => same(e.name, name)); if (!foes.length) q.problems.push(`quest step ${i + 1}: nothing in the world is named "${name}"`); else if (!foes.some((e) => e.c && e.c.health)) q.problems.push(`quest step ${i + 1}: "${name}" cannot be defeated: give it the Health behaviour (c.health)`); } return; }
    const hit = entities.filter((e) => same(e.name, s.name));
    if (!hit.length) q.problems.push(`quest step ${i + 1}: nothing in the world is named "${s.name}"`);
    else if (s.need === 'talk' && !hit.some((e) => e.c && e.c.talk)) q.problems.push(`quest step ${i + 1}: "${s.name}" cannot be spoken with: give it the Talks behaviour (c.talk)`);
    else if (s.need === 'build' && !hit.some((e) => e.c && e.c.raise)) q.problems.push(`quest step ${i + 1}: "${s.name}" cannot be put up by the player: give it the Can be put up behaviour (c.raise)`);
    else if (s.need === 'take' && !hit.some((e) => e.c && e.c.pickup)) q.problems.push(`quest step ${i + 1}: "${s.name}" cannot be taken: give it the Pickup behaviour (c.pickup)`);
  });
  { const i = q.steps.findIndex((s) => s.need === 'surf'); if (i >= 0 && !entities.some((e) => e.c && e.c.surf && e.c.player)) q.problems.push(`quest step ${i + 1}: nobody who is played surfs: give whoever is played the Surfs behaviour (c.surf), and the sea "Waves that break"`); }
  if (!q.steps.length) q.problems.push('the goal is a quest, but game.quest has no steps');
  return q;
}

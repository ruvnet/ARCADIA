// What this server can say about a world and about the catalogue: the words and the data behind the tools and the resources.
// It follows the tools the page's chat gives Claude (studio/chat.js: look, catalog, behaviours, models, characters) so that a model
// reads the same things here as there. Those are closures inside the page's chat and cannot be brought in, so each is worked out
// again from the engine's own tables. Nothing in this file changes anything.
import { SCREEN_NOTE } from '../../engine/play/screen.js';
import fs from 'node:fs'; import path from 'node:path';
import { catalog, repair, summarize, SETTINGS } from '../../engine/world.js';
import { COMPONENTS, GOALS, DOES, RULE_DOES, DOES_NOTE } from '../../engine/play/components.js';
import { checkGame } from '../../engine/play/check.js';
import { parseQuest, parseGoals, NEEDS } from '../../engine/play/quest.js';
import { controls, controlsText } from '../../engine/play/controls.js';
import { catalog as modelCatalog, summarize as modelText, SAMPLES } from '../../engine/model/index.js';
import { PARTS as CHARACTER_PARTS, WEAR, PRESETS as PEOPLE } from '../../engine/character/character.js';
import { lookGuide, lookSays } from '../../engine/character/look.js';
import { FEELS, materialText } from '../../engine/material/material.js';
import { TEMPLATES } from '../../games/index.js';
import { GRADES } from '../../engine/render/grade.js';
import { STYLES } from '../../engine/render/styles.js';
import { TECHNIQUES } from '../../engine/techniques.js';
import { createTerrain } from '../../engine/terrain.js';
import { lessons } from '../../studio/learn.js';

export const LOOK_BYTES = 22000;      // a tool's answer stays small enough to read (the same figure the page's chat uses)
export const clone = (v) => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));
export const n2 = (v) => +(+v).toFixed(2);
export const uris = (id) => ({ world: `arcadia://world/${id}`, look: `arcadia://world/${id}/look`, problems: `arcadia://world/${id}/problems` });

// one setting, in a few words: what it may be and what it starts as
export const fld = (f) => (f.surfaces ? `${FEELS.join('|')}, or a surface of the library, or mat:<id> (arcadia_material_get lists them)` : f.t === 'pick' ? f.options.join('|') : `${f.t} default ${JSON.stringify(f.d)}${f.min != null ? ` min ${f.min} max ${f.max}` : ''}${f.unit ? ' ' + f.unit : ''}`);
// a kind as the catalogue lists it: briefly (about 80 bytes), or with everything that can be set on it
export const kindLine = (kind, k, brief) => (brief ? { kind, label: k.label, group: k.group, ...(k.size ? { size: k.size.map(n2) } : {}) }
  : { kind, label: k.label, group: k.group, body: k.body, scalable: !!k.scalable, ...(k.comps ? { comes_with: k.comps } : {}), ...(k.size ? { size: k.size.map(n2), ...(k.mass != null ? { mass_kg: n2(k.mass) } : {}) } : {}), ...(k.cls ? { is_a: k.cls } : {}),
    ...(k.decks ? { shelves: k.decks.map((d) => ({ y: n2(d.y), x: d.x.map(n2), z: d.z.map(n2) })) } : {}), ...(k.once ? { one_to_a_world: true } : {}), ...(k.figure ? { figure: true } : {}), ...(k.grown ? { grown_from: k.grown } : {}),
    ...(Object.keys(k.params || {}).length ? { p: Object.fromEntries(Object.entries(k.params).filter(([, f]) => !f.hide).map(([name, f]) => [name, fld(f)])) } : {}) });

// ---- a world
export const brief = (rec) => { const d = rec.store.doc; return { world: rec.id, name: d.meta.name, things: d.order.length, goal: d.settings.game.goal, template: rec.template, file: rec.file, unsaved: rec.dirty(), resources: uris(rec.id) }; };
export function worldText(doc, cat, find, bytes = LOOK_BYTES) {
  const f = String(find || '').toLowerCase(), all = summarize(doc, cat, 2000).split('\n').filter((l) => l && (!f || l.toLowerCase().includes(f))), lines = []; let size = 0;
  for (const l of all) { if (size + l.length + 1 > bytes) break; lines.push(l); size += l.length + 1; }
  return { matched: all.length, shown: lines.length, text: lines.join('\n') || '(nothing matches)' };
}
export function lookAll(rec, find) {
  const d = rec.store.doc, w = worldText(d, rec.cat, find);
  return { world: rec.id, name: d.meta.name, ...(d.meta.notes ? { notes: d.meta.notes } : {}), settings: clone(d.settings), ...(d.settings.ground?.water ? { water_lies_at_y: createTerrain(d.settings.ground, d.settings.water).water ?? undefined } : {}), models: Object.keys(d.models), characters: Object.keys(d.characters), materials: Object.entries(d.materials || {}).map(([id, m]) => materialText(m, id)), things: d.order.length, matched: w.matched, shown: w.shown,
    ...(w.shown < w.matched ? { note: 'Too many to show at once: pass find to narrow.' } : {}), lines: w.text };
}
// who the person plays, worked out as the game works it out (play/controls.js): the thing with c.player, else a wayfarer
export const playerOf = (doc) => { const es = doc.order.map((id) => doc.entities[id]).filter((e) => e && !e.hidden), me = es.find((e) => e.c && e.c.player) || es.find((e) => e.kind === 'figure:wayfarer'); return me ? `${me.id} ("${me.name}")` : null; };
// What is wrong with a world as it is written: names that nothing answers to, quest steps that cannot be read, and what the
// studio would have to mend if it opened this document now. Nothing is played. (manifest: for a catalogue of its own to mend against)
export function problemsOf(rec, manifest) {
  const d = rec.store.doc, wrong = checkGame(d), goal = d.settings.game.goal, q = goal === 'quest' ? parseQuest(d.settings.game.quest) : null;
  const now = repair(clone(d), catalog(manifest)).problems.map((p) => `${p.id} ${p.path}: ${p.message}`);
  return { world: rec.id, ok: !wrong.length && !now.length, goal, player: playerOf(d) || 'nobody: no thing has c.player and there is no figure:wayfarer', problems: wrong.map((p) => ({ id: p.id, behaviour: p.comp, text: p.text })),
    quest: q ? { steps: q.steps.map((s, i) => ({ n: i + 1, need: s.need, ...(s.name ? { name: s.name } : {}), ...(s.n ? { count: s.n } : {}), text: s.text })), unreadable: q.problems } : null,
    mended_when_opened: rec.mended.slice(0, 60).map((p) => `${p.id} ${p.path}: ${p.message}`), would_mend_now: now.slice(0, 60) };
}
// the world in words, for the resource that is read rather than called
export function lookText(rec) {
  const d = rec.store.doc, g = d.settings.game, w = worldText(d, rec.cat, '', 400000), how = controlsText(d, 'keys');
  return [`"${d.meta.name}": ${d.order.length} thing${d.order.length === 1 ? '' : 's'}, ${Object.keys(d.models).length} model${Object.keys(d.models).length === 1 ? '' : 's'} and ${Object.keys(d.characters).length} character${Object.keys(d.characters).length === 1 ? '' : 's'} of its own.`,
    `Goal: ${g.goal}. ${GOALS[g.goal] || ''}${g.title ? ` Title: ${g.title}.` : ''}${g.brief ? ` Brief: ${g.brief}` : ''}`, `Played as: ${playerOf(d) || 'nobody'}.${how ? ' ' + how : ''}`, ...(d.meta.notes ? [`Notes: ${d.meta.notes}`] : []),
    ...(g.goal === 'quest' ? ['Quest:', ...parseQuest(g.quest).steps.map((s, i) => `  ${i + 1}. ${s.need}${s.name ? ' ' + s.name : s.n ? ' ' + s.n : ''} | ${s.text}`)] : []), ...(g.goals ? ['Goals to tick off, in any order:', ...parseGoals(g.goals).steps.map((s) => `  surf ${s.key} | ${s.text}`)] : []), '', 'Things, one a line (id kind "name" pos x,y,z, then what differs from the usual):', w.text].join('\n');
}
export function howToPlay(doc) {
  const k = controls(doc), g = doc.settings.game, say = (device) => controlsText(doc, device) || 'Nobody is played in this world, so there is nothing to press.';
  return { kind: k.kind, does: { move: k.move, a: k.a, b: k.b, tap: k.tap, look: !!k.look }, keys: say('keys'), touch: say('touch'), gamepad: say('pad'), goal: g.goal, goal_means: GOALS[g.goal] || '', ...(g.title ? { title: g.title } : {}), ...(g.brief ? { brief: g.brief } : {}) };
}

// ---- the catalogue
export const templatesList = () => TEMPLATES.map((t) => ({ id: t.id, name: t.name, kind: t.kind, blurb: t.blurb, ...(t.bot ? { bot: t.bot } : {}), ...(t.needs ? { needs: t.needs } : {}) }));
const behaviour = (c) => ({ label: c.label, does: c.note, ...(c.for ? { only_for: c.for + ':*' } : {}), settings: Object.fromEntries(Object.entries(c.params).filter(([, f]) => !f.hide).map(([k, f]) => [k, fld(f)])) });
export const behavioursAll = () => ({ behaviours: Object.fromEntries(Object.entries(COMPONENTS).map(([name, c]) => [name, behaviour(c)])), sets_off: DOES, a_rule_can: RULE_DOES, how_one_thing_sets_off_another: DOES_NOTE });
export const behaviourOne = (name) => (Object.hasOwn(COMPONENTS, name) ? { behaviours: { [name]: behaviour(COMPONENTS[name]) }, sets_off: DOES, a_rule_can: RULE_DOES, how_one_thing_sets_off_another: DOES_NOTE } : null);
export const goalsAll = () => ({ goals: GOALS, quest_steps: NEEDS, quest_note: 'A quest is text in settings.game.quest, one step a line: what the step needs, a bar, then what the player is told. A semicolon separates steps as a new line does.',
  goals_note: 'Besides its goal a game where somebody surfs can have things to tick off in any order, each once for good: text in settings.game.goals, up to eight lines written as a quest\u2019s surf steps are (surf spin 360 | Turn right round in the air and land it). The page keeps which are done from one visit to the next. settings.game.next names the template its end card offers to go on to.',
  screen_note: SCREEN_NOTE,
  world_settings: Object.fromEntries(Object.entries(SETTINGS).map(([k, f]) => ['settings.' + k, `${f.label ? f.label + ': ' : ''}${fld(f)}`])) });
// how a picture is finished: finished grades and styles by name, every look setting, and what the engine draws with
export const pictureAll = (doc) => ({ finished_grades: Object.fromEntries(Object.entries(GRADES).map(([id, g]) => [id, `${g.label}: ${g.note.toLowerCase()}`])), set_a_grade_with: { op: 'set', id: 'world', path: 'settings.look.grade', value: 'golden' }, styles: Object.fromEntries(Object.entries(STYLES).map(([id, s]) => [id, s.about])),
  look_settings: Object.fromEntries(Object.entries(SETTINGS).filter(([k]) => k.startsWith('look.')).map(([k, f]) => ['settings.' + k, `${f.label ? f.label + ': ' : ''}${fld(f)}`])), techniques: Object.fromEntries(Object.entries(TECHNIQUES).map(([id, t]) => [id, `${t.label} (${t.group.toLowerCase()}): ${t.about}`])),
  note: 'A finished grade is one command and sets ten settings; change any of them afterwards. Techniques are what the engine draws with: a world asks for them by its settings, and a person can switch each one off, and measure it, on the Device page of the studio.', ...(doc ? { now: clone(doc.settings.look) } : {}) });
// how models are made, and what a world already has (the page's chat calls this "models")
export function modelGuide(doc) {
  const M = modelCatalog(), f = (x) => (x.t === 'pick' ? x.options.map((o) => o ?? 'null').join('|') : x.t === 'points' ? `list of ${x.dim === 2 ? '[a, b]' : '[x, y, z]'} points, ${x.minCount} to ${x.maxCount}, default ${JSON.stringify(x.d)}` : `${x.t} default ${JSON.stringify(x.d)}${x.min != null ? ` min ${x.min} max ${x.max}` : ''}${x.unit ? ' ' + x.unit : ''}`);
  return { kinds: Object.fromEntries(Object.entries(M.kinds).map(([k, v]) => [k, { is: v.about, p: Object.fromEntries(Object.entries(v.params).map(([n, x]) => [n, `${x.label}: ${f(x)}`])) }])),
    combine: M.ops, finishes: M.finishes, mods: Object.fromEntries(Object.entries(M.mods).map(([n, x]) => [n, `${x.label}: ${f(x)}`])), mods_note: 'mods is an object on a shape, for example { "taper": 0.4, "radial": { "count": 6, "axis": "y" } }',
    settings: Object.fromEntries(Object.entries(M.settings).map(([n, x]) => [n, `${x.label}: ${f(x)}`])), limits: M.limits,
    models_here: Object.fromEntries(Object.entries(doc.models).map(([id, d]) => [id, modelText(d).split('\n')[0]])), start_from: Object.fromEntries(Object.entries(SAMPLES).map(([id, d]) => [id, d.name])), start_from_note: 'read one of these by its id, then put your own copy under a new id' };
}
export function characterGuide(doc) {
  const f = (x) => (x.t === 'pick' ? x.options.join('|') : x.t === 'hex' ? `colour "#rrggbb", usually ${x.d}` : x.t === 'bool' ? `true|false, usually ${x.d}` : x.t === 'text' ? `text up to ${x.max} characters` : `number ${x.min} to ${x.max}, usually ${x.d}${x.unit ? ' ' + x.unit : ''}`);
  return { fields: Object.fromEntries(Object.entries(CHARACTER_PARTS).filter(([, p]) => Object.keys(p.fields).length).map(([part, p]) => [part, Object.fromEntries(Object.entries(p.fields).map(([at, x]) => [at, `${x.label}: ${f(x)}`]))])),
    fields_note: 'a field\u2019s key is its path in the document: "build.height" is { "build": { "height": 1.62 } }', worn: WEAR, start_from: Object.fromEntries(Object.entries(PEOPLE).map(([id, d]) => [id, d.name])), start_from_note: 'read one of these by its id, then put your own copy under a new id', lifelike: lookGuide(),
    models_here: Object.keys(doc.models), characters_here: Object.fromEntries(Object.entries(doc.characters).map(([id, d]) => [id, `${d.name}: ${d.lifelike?.on ? 'lifelike, ' + lookSays(d.lifelike) : `${d.hair.style} hair, ${d.outfit.top}`}, ${d.abilities.role === 'bot' ? 'a bot that ' + d.abilities.bot + 's' : d.abilities.role}`])) };
}

// ---- the world file, explained for a model. The words are the ones the page's chat is given (the RULES text in studio/chat.js),
// read from that file as text so that there is one copy of them. Its first paragraph speaks of the page and is left off.
const TOOLS_NOTE = `How to work here. Every tool that reads or changes a world takes "world": the id that arcadia_new_world and arcadia_open_world answer with. Nothing is remembered between calls but the worlds themselves, so the id is given every time.
The tools the text above names are these: look is arcadia_look, catalog is arcadia_catalog (arcadia_kind for one kind in full), apply is arcadia_apply, behaviours is arcadia_behaviours (arcadia_goals for goals and the world's own settings), models is arcadia_model_get and characters is arcadia_character_get. What the text calls check is three tools: arcadia_check reads the document for names that nothing answers to, arcadia_settle says what does not stay where it was put, and arcadia_play plays the game with no screen.
A usual errand: arcadia_new_world (from a template, or empty), arcadia_look, arcadia_catalog, arcadia_apply, arcadia_check, arcadia_settle, arcadia_play with a bot, then arcadia_save_world. arcadia_undo takes a change back. An open world lasts until it is closed or this server stops: save what should be kept.
This server draws nothing: it has no screen. It can say what is in a world and what happens when it is played, not what it looks like.`;
const FALLBACK = `The world: metres, y is up, the ground is the plane y = 0. Every thing has an id, a kind, pos [x, y, z], rot [pitch, yaw, roll] in degrees, and behaviours under c. Commands: { "op": "add", "entity": { "kind": "...", "pos": [x, y, z] } }, { "op": "set", "id": "e1", "path": "pos", "value": [0, 0, 0] }, { "op": "remove", "id": "e1" }. The resource arcadia://docs/world says all of it.`;
let rulesText = null;
export function rules(root) {
  if (rulesText != null) return rulesText;
  try {
    const m = /const RULES = `([\s\S]*?)`;/.exec(fs.readFileSync(path.join(root, 'studio/chat.js'), 'utf8'));
    rulesText = m && !m[1].includes('\\') && !m[1].includes('${') ? m[1].replace(/^[^\n]*\n\s*/, '') : FALLBACK;      // (a template with anything worked out inside it cannot be read as text: then the short form stands in)
  } catch { rulesText = FALLBACK; }
  return rulesText;
}
export const guide = (root) => `${rules(root)}\n\n${TOOLS_NOTE}`;

// ---- the lessons (studio/learn.js). Their steps point at parts of the page, and some choose their words by the device they are
// shown on; those words are worked out in the page and cannot be read here. Everything else is: what each lesson is, what it
// needs, and its steps in order.
let lessonList = null;
export function lessonsList() {
  if (lessonList) return lessonList;
  const all = lessons({ store: { list: () => [], get: () => null, doc: { settings: { game: { goal: 'none' } } } }, scene: { selected: null, game: null, mode: 'edit' }, chatOn: () => false });
  const said = (say) => { if (typeof say === 'string') return say; try { const s = say(); return typeof s === 'string' ? s : null; } catch { return null; } };
  lessonList = Object.entries(all).map(([id, l]) => {
    let needs = null; try { const r = typeof l.needs === 'function' ? l.needs() : null; if (typeof r === 'string') needs = r; } catch { /* asked of the page: not known here */ }
    return { id, name: l.name, minutes: l.minutes, blurb: l.blurb, ...(l.for ? { for_template: l.for } : {}), ...(needs ? { needs } : {}), steps: l.steps.map((s) => { const words = said(s.say); return { title: s.title, ...(words != null ? { say: words } : { say: null, words_depend_on_the_device: true }) }; }) };
  });
  return lessonList;
}

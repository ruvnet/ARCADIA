// Writes docs/WORLD.md: the world file, said in full. Every setting, every kind of thing, every behaviour and every goal, read from
// the same tables the studio and the game use (engine/world.js, engine/play/components.js), so the page cannot drift from the code.
//   node tools/world_doc.mjs
import fs from 'node:fs'; import path from 'node:path';
import { catalog, SETTINGS, FORMAT } from '../engine/world.js';
import { COMPONENTS, GOALS, DOES_NOTE } from '../engine/play/components.js';
import { NEEDS } from '../engine/play/quest.js';
import { FEELS, FIELDS as MATERIAL, GROUPS as MADE_OF, LIMITS as MANY } from '../engine/material/material.js';
import { THINGS, ROOM } from '../engine/haven/thing.js'; import { EZ_FIELDS } from '../engine/grow/ez.js'; import { EZ_PRESETS } from '../engine/grow/ezpresets.js';

const ROOT = path.resolve(import.meta.dirname, '..'), man = JSON.parse(fs.readFileSync(path.join(ROOT, 'assets/manifest.json'), 'utf8')), cat = catalog(man);
const esc = (v) => String(v).replace(/\|/g, '\\|').replace(/\n/g, ' ');
const show = (v) => (Array.isArray(v) ? `[${v.map((x) => (typeof x === 'number' ? +x.toFixed(3) : x)).join(', ')}]` : typeof v === 'string' ? (v === '' ? '(empty)' : `"${v.length > 40 ? v.slice(0, 37) + '...' : v}"`) : typeof v === 'number' ? String(+v.toFixed(4)) : String(v));
// one setting, as words: what it is and what it may be
const range = (f) => {
  if (f.surfaces) return `${FEELS.map((o) => `\`${o}\``).join(', ')}, a surface of the library or \`mat:<id>\` (see Materials)`;
  if (f.t === 'pick') return f.options.map((o) => `\`${o}\``).join(', ');
  if (f.t === 'bool') return 'true or false';
  if (f.t === 'color') return 'three numbers from 0 to 1: red, green, blue';
  if (f.t === 'text') return `text, up to ${f.max || 200} characters${f.lines ? ' (several lines)' : ''}`;
  if (f.t === 'num' || f.t === 'int') return `${f.t === 'int' ? 'a whole number' : 'a number'} from ${f.min} to ${f.max}${f.unit ? ' ' + f.unit : ''}`;
  if (f.t === 'vec3' || f.t === 'vec2') return `${f.t === 'vec3' ? 'three' : 'two'} numbers${f.min != null ? `, each from ${f.min} to ${f.max}` : ''}${f.unit ? ' ' + f.unit : ''}`;
  return f.t;
};
const params = (ps, indent = '') => Object.entries(ps || {}).filter(([, f]) => !f.hide).map(([k, f]) => `${indent}| \`${k}\` | ${esc(range(f))} | ${esc(show(f.d))} |`).join('\n');
const table = (ps) => (Object.keys(ps || {}).filter((k) => !ps[k].hide).length ? `| Setting | May be | Starts as |\n|---|---|---|\n${params(ps)}\n` : 'No settings.\n');

// ---- the world's own settings, by their first word
const groups = {}; for (const [k, f] of Object.entries(SETTINGS)) (groups[k.includes('.') ? k.split('.')[0] : 'world'] ||= []).push([k, f]);
const settings = Object.entries(groups).map(([g, list]) => `### ${g === 'world' ? 'The world itself' : '`' + g + '.`'}\n\n| Path | What it is | May be | Starts as |\n|---|---|---|---|\n${list.map(([k, f]) => `| \`settings.${k}\` | ${esc(f.label || '')} | ${esc(range(f))} | ${esc(show(f.d))} |`).join('\n')}`).join('\n\n');

// ---- kinds, by the shelf they are on. The models are many and alike: they get one line each, and docs/ASSETS.md says the rest.
const byGroup = {}; for (const [kind, k] of Object.entries(cat.kinds)) (byGroup[k.group || 'Other'] ||= []).push([kind, k]);
const kinds = Object.entries(byGroup).map(([g, list]) => {
  if (g === 'Models') return `### Models (${list.length})\n\nReal things at their true size and weight, from NVIDIA's SimReady dataset; \`docs/ASSETS.md\` lists each with its source. A model has no settings of its own but can be scaled. Some have shelves (\`decks\`): flat tops a thing can be stood on.\n\n${list.map(([kind, k]) => `\`${kind}\` ${k.label}${k.decks ? ` (${k.decks.length} shel${k.decks.length > 1 ? 'ves' : 'f'})` : ''}`).join(' · ')}\n`;
  return `### ${g} (${list.length})\n\n${list.map(([kind, k]) => { const own = Object.keys(k.params || {}).filter((p) => !k.params[p].hide), comps = k.comps ? Object.keys(k.comps) : [];
    return `**\`${kind}\`** ${k.label}. Body: ${k.body || 'none'}${k.scalable ? '; can be scaled' : ''}${comps.length ? `; comes with ${comps.map((c) => '`' + c + '`').join(', ')}` : ''}.${own.length ? '\n\n' + table(k.params) : ' No settings.\n'}`; }).join('\n')}`;
}).join('\n');

const behaviours = Object.entries(COMPONENTS).map(([name, c]) => `### \`c.${name}\`: ${c.label}\n\n${c.note}${c.for ? ` Only for a ${c.for}.` : ''}\n\n${table(c.params)}`).join('\n');
const goals = Object.entries(GOALS).map(([g, text]) => `| \`${g}\` | ${esc(text)} |`).join('\n');

const text = `# The world file

Written by \`node tools/world_doc.mjs\` from the tables the studio and the game themselves read. Do not edit by hand.

A game in Arcadia is one JSON document, \`${FORMAT}\`. The studio edits it, chat edits it, the game plays it, and the server keeps
it. Nothing else is saved: there is no script in a world, only things, their settings and their behaviours. A world that does not
fit what is written here is mended when it is opened (\`repair\` in \`engine/world.js\`), and what was wrong is said.

## Its shape

\`\`\`json
{ "format": "${FORMAT}",
  "meta": { "name": "A name", "notes": "" },
  "settings": { "hour": 10.4, "game": { "goal": "none" }, "...": "see Settings" },
  "models": { "...": "things modelled in the studio, by id" },
  "characters": { "...": "people designed in the studio, by id; one with \"lifelike\" stands as a lifelike body shaped by sliders (docs/LIFELIKE.md)" },
  "materials": { "...": "what things here are made of, by id" },
  "score": { "...": "music written down, if the world has any: docs/MUSIC.md" },
  "entities": { "e1": { "id": "e1", "kind": "asset:pallet", "name": "Pallet", "pos": [0, 0, 0], "rot": [0, 0, 0], "scale": 1, "body": "dynamic", "hidden": false, "p": {}, "c": {} } },
  "order": ["e1"] }
\`\`\`

Metres; y is up; the ground is y = 0. \`pos\` is where the middle of a thing's base sits. \`rot\` is pitch, yaw and roll in degrees
(yaw 0 faces +z). \`body\` is \`dynamic\` (falls, can be pushed), \`fixed\` (solid, never moves) or \`none\` (nothing collides with it).
\`p\` holds the settings of its kind; \`c\` holds its behaviours. A thing with \`hidden\` true is not drawn in the editor and is in no game,
unless something in the game brings it (see Behaviours): then it waits, and appears when it is brought.

## Changing it

Every change, by hand, by chat or by a test, is a list of commands that succeed or fail together and can be undone as one step:

\`\`\`json
{ "op": "add", "entity": { "kind": "item:coin", "pos": [2, 0, -3], "name": "Coin" } }
{ "op": "set", "id": "e12", "path": "pos" | "rot" | "scale" | "name" | "body" | "hidden" | "p.<setting>" | "c.<behaviour>" | "c.<behaviour>.<setting>", "value": ... }
{ "op": "set", "id": "world", "path": "settings.<path>", "value": ... }
{ "op": "set", "id": "world", "path": "groom", "value": { "do": "mow", "along": [[x, z], [x, z]], "wide": 2 } }        (one stroke over the grass, or null: docs/GRASS.md)
{ "op": "set", "id": "world", "path": "score" | "score.bpm" | "score.name" | "score.parts.<n>.voice" | "score.parts.<n>.gain" | "score.parts.<n>.when" | "score.parts.<n>", "value": ... }        (music written down, whole or in part; null takes the score or a part away; when: a part that comes and goes with the game: docs/MUSIC.md)
{ "op": "remove", "id": "e12" }
{ "op": "order", "id": "e12", "index": 0 }        (where it stands in the scene list)
\`\`\`

A behaviour set to \`null\` is taken off.

## Settings

${Object.keys(SETTINGS).length} of them. \`settings.game\` is what makes a world a game.

${settings}

## Materials

A thing with \`p.mat\` (shapes, walls, slabs), a shape's \`finish\` in a model, and \`settings.ground.surface\` (level ground only) can name a
surface of the library by its id, or one of the world's own materials as \`mat:<id>\`. A name that nothing answers to is the plain look.
A material is kept at \`materials.<id>\` and set whole, or a field at a time (\`materials.<id>.rough\`, \`materials.<id>.wear.moss\`); \`null\`
takes away one that nothing is made of. Up to ${MANY.materials} to a world, ${MANY.pictures} of them with pictures of their own. \`docs/MATERIALS.md\` says more.

| Field | What it is | May be | Starts as |
|---|---|---|---|
${Object.entries(MATERIAL).map(([k, f]) => `| \`${k}\` | ${esc(f.label)} | ${k === 'from' ? 'a surface of the library, or empty' : f.t === 'hex' ? 'a colour, `#rrggbb`' : esc(range(f))} | ${f.opt ? 'as the surface has it' : esc(show(f.d))} |`).join('\n')}

The library (${Object.keys(man.materials).length} surfaces):

${Object.entries(MADE_OF).map(([g, label]) => `- ${label}: ${Object.entries(man.materials).filter(([, m]) => m.group === g).map(([id]) => `\`${id}\``).join(', ')}`).join('\n')}

## Trees of a world's own

\`trees.<id>\` holds a tree as a short document, set whole; \`tree:<id>\` is then a kind like any other, and \`null\` takes away one that nothing is grown from.

    { "species": "cherry", "seed": 5, "age": 100, "spread": 1.2, "season": "spring" }
    { "species": "oak", "ez": "oak-large" }
    { "species": "birch", "seed": 7, "ez": { "branch": { "levels": 2, "angle": { "1": 40 }, "children": { "0": 9, "1": 5 } }, "leaves": { "count": 14 } } }

With \`ez\` its limbs grow as EZ-Tree grows them: one of its trees by name (${Object.keys(EZ_PRESETS).map((k) => `\`${k}\``).join(', ')}), or only what differs from its usual numbers. The species then gives leaves,
bark and seasons. \`docs/TREES.md\` says more.

| Number of \`ez\` | What it is | From | To |
|---|---|---|---|
${EZ_FIELDS.map(([p, name, lo, hi, , unit]) => `| \`${p}\` | ${name}${unit ? ` (${unit})` : ''} | ${lo} | ${hi} |`).join('\n')}

## Models that came from files

\`things.<id>\` holds a model the studio made of somebody's \`.glb\` or \`.gltf\`, set whole: \`{ name, by, size, mass, center, friction, bounce, collider, parts, materials }\`, its triangles and small pictures as text
(\`engine/haven/thing.js\`). \`thing:<id>\` is then a kind like any other, and \`null\` takes away one that no longer stands anywhere. Up to ${THINGS} to a world, ${ROOM.tris.toLocaleString('en')} triangles and ${ROOM.text / 1024} KB each. \`docs/HAVEN.md\` says more.

## A sky from a photograph

\`sky\` holds one, set whole: \`{ name, by, image, sun: { dir, color, strength }, fog, night }\`, where \`image\` is a JPEG of the whole sky without its sun, coded (\`engine/haven/hdr.js\`). The studio makes it
from an \`.hdr\`. \`settings.look.sky\` "photo" lights the world by it, \`settings.look.skyTurn\` turns it; \`null\` takes it away, and the hour lights the world again. \`docs/HAVEN.md\` says more.

## A country round it

Soft air, mountains, woods in layers, worn ways: ordinary settings and a few \`tree:wood\` things, laid in one step by \`lay(doc, { season, ways, woods, open })\` (\`engine/surround.js\`), by the studio's Land and water, by the chat's \`build\` tool
(\`do: "country"\`) and by \`arcadia_country\`. \`look.nights\` (0 to 2) makes nights one can see in. \`docs/COUNTRY.md\` says more.

## Ground that gives way, and cloth laid over things

\`settings.ground.soft\` "snow", "sand", "clay" or "mud" lets feet, wheels and things leave marks (\`ground.softDeep\`: how deep, in centimetres; 0 is the usual). \`shape:throw\` is a cloth that is
dropped over whatever stands at its place and keeps the folds. \`look.lens\`, \`look.halation\` and \`look.hand\` make the camera less than perfect. \`docs/SOFT.md\` says more.

## Goals

\`settings.game.goal\` is one of:

| Goal | What it means |
|---|---|
${goals}

A quest's steps are text in \`settings.game.quest\`, one a line: what the step needs, a bar, and what the player is told. A step needs one of:

${Object.values(NEEDS).map((t) => { const i = t.indexOf(': '); return `- \`${t.slice(0, i)}\`: ${esc(t.slice(i + 2))}`; }).join('\n')}

## Behaviours

Put under \`c\` on a thing. ${Object.keys(COMPONENTS).length} of them.

${DOES_NOTE}

${behaviours}

## Kinds

${Object.keys(cat.kinds).length} kinds of thing, by the shelf they are on in the studio.

${kinds}
`;
fs.writeFileSync(path.join(ROOT, 'docs/WORLD.md'), text);
console.log(`wrote docs/WORLD.md: ${Object.keys(SETTINGS).length} settings, ${Object.keys(GOALS).length} goals, ${Object.keys(COMPONENTS).length} behaviours, ${Object.keys(cat.kinds).length} kinds, ${text.length} characters`);

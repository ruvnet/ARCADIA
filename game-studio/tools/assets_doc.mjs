// Writes docs/ASSETS.md from assets/manifest.json: every model in the studio, where it came from, and what its maker says it is. The generated ones have
// a table of their own, and a part on how they were made ready (tools/models).
//   node tools/assets_doc.mjs
import fs from 'node:fs'; import path from 'node:path';
const ROOT = path.resolve(import.meta.dirname, '..'), man = JSON.parse(fs.readFileSync(path.join(ROOT, 'assets/manifest.json'), 'utf8'));
const made = Object.entries(man.assets).filter(([, a]) => /^Generated/.test(a.credit || '')), theirs = Object.entries(man.assets).filter(([, a]) => !/^Generated/.test(a.credit || ''));
const rows = theirs.map(([id, a]) => {
  const pack = path.join(ROOT, a.mesh || `assets/${id}.json`), kb = fs.existsSync(pack) ? Math.round(fs.statSync(pack).size / 1024) : 0;
  const col = a.collider.type === 'hulls' ? `${a.collider.hulls.length} hull${a.collider.hulls.length > 1 ? 's' : ''}` : a.collider.type;
  return `| ${a.label} | \`${id}\` | \`${a.source}\` | ${a.size.map((v) => v.toFixed(2)).join(' × ')} | ${a.mass != null ? (a.mass >= 10 ? a.mass.toFixed(0) : a.mass.toFixed(2)) : '?'} | ${a.triangles.toLocaleString('en')} of ${a.triangles_source.toLocaleString('en')} | ${col}${a.decks ? `, ${a.decks.length} flat top${a.decks.length > 1 ? 's' : ''}` : ''} | ${a.wikidata_class || ''} | ${kb} |`;
});
const tris = theirs.reduce((s, [, a]) => s + a.triangles, 0), count = (l) => l.reduce((s, [, a]) => s + a.triangles, 0).toLocaleString('en');
// what of a generated model moves, gives light or can be driven, in a few words
const does = (a) => { const m = Object.keys(a.moving || {}), out = []; if (m.filter((k) => k.startsWith('wheel ')).length === 4) out.push('four wheels that roll, the front two steer'); const own = m.filter((k) => !k.startsWith('wheel ') && k !== 'glass'); if (own.length) out.push(own.map((k) => (a.turns?.[k]?.swing ? `${k} swings` : a.turns?.[k]?.steer ? `${k} wheel follows` : `${k} turns`)).join(', ')); if (a.comps?.drive) out.push('drives (`drive`)'); if (a.comps?.sail) out.push(`floats and goes by its ${a.comps.sail.by} (\`sail\`)`); if (a.comps?.fly) out.push('flies (`fly`)'); if (a.comps?.light) out.push('gives light (`light`)'); if (a.water) out.push('says where water runs (`water`)'); return out.join('; '); };
const rowsMade = made.map(([id, a]) => `| ${a.label} | \`${id}\` | ${a.group} | ${a.size.map((v) => v.toFixed(2)).join(' × ')} | ${a.mass.toLocaleString('en')} | ${a.triangles.toLocaleString('en')} of ${a.triangles_source.toLocaleString('en')} | ${a.collider.type === 'hulls' ? a.collider.hulls.length : 1} | ${does(a)} | ${Math.round(a.bytes / 1000)} |`);
const text = `# The models in Arcadia

Written by \`node tools/assets_doc.mjs\` from \`assets/manifest.json\`. Do not edit by hand.

${Object.keys(man.assets).length} models. ${made.length} of them were generated and made ready here: they have [a part of their own](#the-generated-models). The other ${theirs.length},
${tris.toLocaleString('en')} triangles in all, are from **NVIDIA SimReady Assets**
(\`nvidia/simready-assets\` on Hugging Face), © NVIDIA Corporation, licensed CC BY 4.0. Each was converted for a web page: materials
rebuilt from the originals, meshes simplified to a triangle budget, textures made smaller, and collision shapes computed. Size, mass,
friction, bounce and the name of what a thing is are NVIDIA's own, carried over unchanged.

The attribution the studio shows, and that goes with any game made from these models:

> ${man.attribution}

| Model | Id | In the dataset | Size (m): wide × tall × deep | Mass (kg) | Triangles, of the original | Collision | NVIDIA says it is | Pack (KB) |
|---|---|---|---|---|---|---|---|---|
${rows.join('\n')}

## How a model gets here

\`\`\`
python3 -I tools/pipeline/build_game_assets.py <out> <id> ...     # USD -> .glb, colliders, the manifest entry (CFG in that file)
python3 -I tools/pipeline/refine_colliders.py <out>/assets/manifest.json     # flat bases and tops, exact boxes, balls on the plane
python3 -I tools/pipeline/decks.py <out>/assets/manifest.json <id> ...       # exact flat shelves and table tops, where a model has them
python3 -I tools/pipeline/pack_meshes.py <out>/assets/manifest.json          # the text form the page reads, and its textures
\`\`\`

The conversions decode textures of up to 8K and want memory to themselves: do not run them beside a browser test.

## The generated models

${made.length} models, ${count(made)} triangles in all, made by a generator from a description. They are no part of NVIDIA's dataset: each says in its
entry (\`credit\`), and in the inspector, how it was made. Their weight, friction and size were set here, by what such a thing weighs and measures.

| Model | Id | Shelf | Size (m): wide × tall × deep | Mass (kg) | Triangles, of the original | Collision pieces | What it does | Size (kB) |
|---|---|---|---|---|---|---|---|---|
${rowsMade.join('\n')}

A generator gives one closed skin round everything, about 40,000 triangles, with three pictures of 2,048: a wheel is a bulge of its car, a
bell has grown into its frame, water is a frozen thread. \`tools/models/models.json\` holds one line for each model that says what to do about it, and
three steps do it:

\`\`\`
<Blender's python> tools/models/carve.py tools/models/models.json <id> <src.glb> <folder>      # to size and facing +z; what moves cut free and closed; mistakes cut away; thinned; laid out afresh
python3 tools/models/bake.py tools/models/models.json <id> <folder>                            # its pictures, taken from the full surface: what thinning lost in shape comes back as relief
python3 tools/models/pack.py tools/models/models.json <id> <folder> <out>                      # its parts, what it collides with, its line in a manifest
python3 -I tools/pipeline/refine_colliders.py <out>/assets/manifest.json && python3 -I tools/pipeline/pack_meshes.py <out>/assets/manifest.json
python3 -I tools/pipeline/merge_batch.py <out>/assets . <id> ...                               # into this tree
\`\`\`

(The first ten, from the dinghy to the racing car, were only thinned: \`thin.py\` in place of the first two steps.) \`node tests/models.test.mjs\` holds
them to what they should be: light, true to size, standing, without a hole, turning about their own axles, solid where they look solid and open
where they look open, and at rest when left alone.

What a model tells a world, besides what every model does:

- \`turns\`: which of its pieces move and how. With the behaviour **Works** (\`c.works\`) they go round, or swing, as often in a minute as the world says: the
  water wheel at 4, the bell at 25, the record at 33. \`waits\` holds them until something "sets going" the thing. A tractor's steering wheel goes with its front wheels.
- \`driven\`: where its four wheels are and how it rides, for **Drives** (\`c.drive\`). The van is soft and tall and leans in a bend; the tractor is slow and climbs.
- \`inside\`: how far the water is to be kept out of an open boat; for **Sails** (\`c.sail\`), whose \`by\` says what moves the boat: a sail, an engine, or a pole.
- \`water\`: for the basin, where water leaves its spout (\`from\`), how high the bowl fills (\`fills\`), about which point (\`middle\`) and how wide (\`radius\`), in metres
  from the middle of its foot. Nothing is drawn there yet.
- \`words\`: what else it is found by. The chat, the MCP server and the shelf all ask \`engine/find.js\`: "something to sit on" finds the armchair.
`;
fs.writeFileSync(path.join(ROOT, 'docs/ASSETS.md'), text); console.log(`wrote docs/ASSETS.md: ${rows.length + rowsMade.length} models`);

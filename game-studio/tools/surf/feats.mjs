// What the robot does at each place where there is surfing, counted (its own moves, not those of the others in the water): for setting goals that can be reached (settings.game.goals), and for seeing what a change did to a place.
//   node tools/surf/feats.mjs [place ...] [--bold 0.9] [--runs 2]      places: surf point reef town bank cove dusk (all, unless some are named)
import fs from 'node:fs'; import { registerHooks } from 'node:module';
const V = new URL('../../vendor/three/three.webgpu.js', import.meta.url).href, NUM = new URL('../../tests/numbers.mjs', import.meta.url).href, ROOT = new URL('../../', import.meta.url).pathname;
registerHooks({ resolve(s, c, n) { return s.endsWith('render/lib.js') ? { url: 'arcadia:lib', shortCircuit: true, format: 'module' } : s === 'three' || s === 'three/webgpu' ? { url: V, shortCircuit: true, format: 'module' } : s === 'three/tsl' ? { url: NUM, shortCircuit: true, format: 'module' } : n(s, c); }, load(u, c, n) { return u === 'arcadia:lib' ? { format: 'module', shortCircuit: true, source: `export * as THREE from ${JSON.stringify(V)}; export { TSL } from ${JSON.stringify(NUM)};` } : n(u, c); } });
Object.assign(globalThis, { self: globalThis, GPUShaderStage: { VERTEX: 1, FRAGMENT: 2, COMPUTE: 4 } });
const { catalog } = await import('../../engine/world.js'), { playHeadless } = await import('../../engine/play/headless.js'), { surferBot } = await import('../bots.mjs'), { TEMPLATES } = await import('../../games/index.js');
const args = process.argv.slice(2), opt = (k, d) => { const i = args.indexOf('--' + k); return i < 0 ? d : +args.splice(i, 2)[1]; }, bold = opt('bold', 0.9), runs = opt('runs', 1), all = ['surf', 'point', 'reef', 'town', 'bank', 'cove', 'dusk'], places = args.length ? args : all;
const manifest = JSON.parse(fs.readFileSync(ROOT + 'assets/manifest.json', 'utf8')), cat = catalog(manifest), num = (n) => Math.round(n).toLocaleString('en');
for (const id of places) {
  const t = TEMPLATES.find((q) => q.id === id); if (!t) { console.log(id, ': no such place'); continue; }
  for (let run = 0; run < runs; run++) {
    const doc = t.make(cat), g = doc.settings.game, secs = g.time || 180, t0 = performance.now(), r = await playHeadless(doc, manifest, { seconds: secs + 70, input: surferBot({ bold: bold - 0.25 * run }) }), G = r.G, R = G.player.surf, Y = R.card.tally, by = {};
    for (const e of r.events) if (e.type === 'move' && e.id === G.player.id) { const k = e.k, b = by[k] ||= { n: 0, v: 0, p: 0, names: new Set() }; b.n++; b.v = Math.max(b.v, e.v); b.p = Math.max(b.p, e.points || 0); if (/\d|flip|grab|Indy|Mute|Stale|Superman|roll/i.test(e.move)) b.names.add(e.move.replace(/ \u266a.*/, '')); }
    const waves = R.card.waves, falls = r.events.filter((e) => e.type === 'wipeout').length, tube = Math.max(0, ...waves.map((w) => w.tube || 0)), long = Math.max(0, ...waves.map((w) => w.long || 0)), score = Math.max(0, ...waves.map((w) => w.score || 0));
    console.log(`\n${id} "${t.name}" (${g.goal} ${g.target}, ${secs} s, bold ${(bold - 0.25 * run).toFixed(2)}): ${G.status}; ${waves.length} waves, best ${score.toFixed(1)}, longest ${long} m, tube ${tube.toFixed(1)} s, ${falls} falls; points ${num(Y.total)}, best combination ${num(Y.best)}   (${((performance.now() - t0) / 1000).toFixed(0)} s)`);
    console.log('  ' + Object.entries(by).sort((a, b) => b[1].n - a[1].n).map(([k, b]) => `${k} ×${b.n} (most ${b.v.toFixed(2)}, ${b.p} pts)${b.names.size ? ' [' + [...b.names].slice(0, 5).join(', ') + ']' : ''}`).join('; '));
    const can = (what, n) => G.surf.feat(what, n, 0); console.log('  reached: ' + [['wave'], ['score', 5], ['score', 6], ['score', 7], ['score', 8], ['score', 9], ['long', 60], ['long', 100], ['long', 150], ['long', 200], ['tube', 1], ['tube', 2], ['tube', 3], ['air'], ['spin', 180], ['spin', 360], ['spin', 540], ['flip'], ['grab'], ['grab', 2], ['snap'], ['lip'], ['cutback'], ['floater'], ['combo', 5000], ['combo', 10000], ['combo', 20000], ['combo', 40000], ['points', 20000], ['points', 50000], ['points', 100000], ['dolphin'], ['birds'], ['sling'], ['five'], ['ten'], ['late'], ['tow']].filter(([w, n]) => can(w, n)).map((q) => q.join(' ')).join(', '));
    if (G.goals) console.log(`  goals ${G.goals.count()} of ${G.goals.list.length}: ` + G.goals.list.map((q) => `${q.done ? `\u2713 (${q.at.toFixed(0)} s)` : '\u25cb'} ${q.text}`).join('; '));
    r.free();
  }
}

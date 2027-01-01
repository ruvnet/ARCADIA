// Does a world stand still? Runs its bodies without drawing them and reports what moved.
//   node tools/settle.mjs [seconds] [world.json]      (default: the yard, built fresh)
import fs from 'node:fs';
import { catalog, repair } from '../engine/world.js';
import { settle } from '../engine/sim.js';
import { yardWorld } from '../games/yard/world.js';
const man = JSON.parse(fs.readFileSync(new URL('../assets/manifest.json', import.meta.url), 'utf8')), cat = catalog(man);
const doc = process.argv[3] ? repair(JSON.parse(fs.readFileSync(process.argv[3], 'utf8')), cat).doc : yardWorld(cat);
const r = await settle(doc, man, { seconds: +(process.argv[2] || 8), tolerance: 0.01, stopWhenStill: false });
console.log(`"${doc.meta.name}": ${doc.order.length} things, ${r.bodies} of them loose; ${r.ms} ms; all still at ${r.stillAt ?? 'never'} s`);
console.log(r.moved.length ? r.moved.map((m) => `  ${m.id}  ${m.kind}  moved ${(m.moved * 100).toFixed(1)} cm  dy ${(m.dy * 100).toFixed(1)}  turned ${m.turned} deg`).join('\n') : '  nothing moved more than 1 cm or turned more than 8 degrees');

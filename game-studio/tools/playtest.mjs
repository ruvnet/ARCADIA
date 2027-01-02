// Play a template with no screen and a simple bot at the controls, and say how it went. A level that its bot cannot finish is a
// level nobody should be handed.     node tools/playtest.mjs dash [v]
import fs from 'node:fs';
import { catalog } from '../engine/world.js';
import { playHeadless } from '../engine/play/headless.js';
import { settle } from '../engine/sim.js';

const manifest = JSON.parse(fs.readFileSync(new URL('../assets/manifest.json', import.meta.url), 'utf8')), cat = catalog(manifest), which = process.argv[2] || 'dash', loud = process.argv.includes('v');
import { template } from '../games/index.js';

export * from './bots.mjs';
import { questerBot, slingerBot, runnerBot, fighterBot, settlerBot, driverBot, boxerBot, turnerBot, riderBot, carrierBot, climberBot, wayfarerBot, surferBot, snowboarderBot, diverBot, gliderBot, skipperBot } from './bots.mjs';

if (import.meta.url === `file://${process.argv[1]}`) {
  const doc = template(which).make(cat), rest = await settle(doc, manifest, { seconds: 3 });
  console.log(`"${doc.meta.name}": ${doc.order.length} things; at rest: ${rest.ok ? 'everything stands' : rest.moved.map((m) => `${m.name} moved ${m.moved} m`).join(', ')}`);
  const bots = { skipper: () => skipperBot(), diver: diverBot, runner: runnerBot, quester: questerBot, climber: climberBot, slinger: slingerBot, fighter: fighterBot, settler: settlerBot, driver: driverBot, boxer: boxerBot, housemate: () => turnerBot({ rooms: true }), rider: riderBot, snowboarder: snowboarderBot, diverBot, glider: gliderBot, carrier: carrierBot, wayfarer: wayfarerBot, surfer: surferBot };       // the hands for each kind of template
  const run = await playHeadless(doc, manifest, { seconds: template(which).seconds ?? (template(which).bot === 'settler' ? 420 : 240), input: bots[template(which).bot || 'runner']() });
  if (loud) for (const e of run.events) if (!['score', 'strike', 'gate'].includes(e.type)) console.log('  ', e.t.toFixed(2), e.type, e.id || '', e.action || e.reason || (e.lap ? 'lap ' + e.lap : '') || (e.place ? 'place ' + e.place : '') || e.n || '');
  const count = (t) => run.events.filter((e) => e.type === t).length;
  console.log(`bot: ${run.status}${run.reason ? ' (' + run.reason + ')' : ''} at ${run.time} s; score ${run.score}; pickups ${count('pickup')}, hurts ${count('hurt')}, downs ${count('down')}, gates ${run.events.filter((e) => e.type === 'trigger' && e.action === 'checkpoint').length}; ${run.G.player ? 'player at ' + run.at(run.G.player.id) : run.G.town ? `${run.G.town.state().stage}, ${run.G.town.state().people} people, ${run.built.length} built` : ''}; ${run.ms} ms`);
  process.exit(run.status === 'won' ? 0 : 1);
}

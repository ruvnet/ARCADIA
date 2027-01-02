// Every template: its document is clean, it stands still when nothing is touching it, and (where it has a bot) the bot wins it
// with no screen.    node tests/templates.test.mjs
// ENGINE=jolt node tests/templates.test.mjs   the same, every world on the other physics (engine/physics-jolt.js) whatever it asks for.   ONLY=dash,sling   just those
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { catalog, repair } from '../engine/world.js';
import { settle } from '../engine/sim.js';
import { playHeadless } from '../engine/play/headless.js';
import { TEMPLATES } from '../games/index.js';
import { wayfarerBot, climberBot, runnerBot, questerBot, slingerBot, fighterBot, settlerBot, boxerBot, turnerBot, carrierBot, surferBot, riderBot } from '../tools/playtest.mjs'; import { drummerBot, finderBot, snowboarderBot, gliderBot, diverBot, skipperBot } from '../tools/bots.mjs';

const manifest = JSON.parse(fs.readFileSync(new URL('../assets/manifest.json', import.meta.url), 'utf8')), cat = catalog(manifest);
const BOTS = { skipper: () => skipperBot(), diver: diverBot, finder: () => finderBot(), runner: runnerBot, quester: questerBot, climber: climberBot, slinger: slingerBot, fighter: fighterBot, settler: settlerBot, boxer: boxerBot, housemate: () => turnerBot({ rooms: true }), carrier: carrierBot, rider: riderBot, wayfarer: wayfarerBot, surfer: surferBot, snowboarder: snowboarderBot, glider: gliderBot, drummer: drummerBot, driver: () => (G) => G.pilot() || {} }; let passed = 0, failed = 0;
const engine = process.env.ENGINE || undefined, only = (process.env.ONLY || '').split(',').filter(Boolean), LIST = only.length ? TEMPLATES.filter((t) => only.includes(t.id)) : TEMPLATES;
for (const t of LIST) {
  try {
    const doc = t.make(cat), again = t.make(cat), r = repair(JSON.parse(JSON.stringify(doc)), cat);
    assert.equal(JSON.stringify(doc), JSON.stringify(again), 'it is built the same every time'); assert.deepEqual(r.problems, [], 'its document needs no mending'); assert.equal(JSON.stringify(r.doc), JSON.stringify(doc), 'and reads back as it was written');
    assert.ok(doc.order.length <= 1500 && JSON.stringify(doc).length < 400000, 'it is small enough to hand to Claude');
    const rest = await settle(doc, manifest, { seconds: 3, engine }); assert.ok(rest.ok, 'it stands still: ' + rest.moved.slice(0, 3).map((m) => `${m.name} moved ${m.moved} m`).join(', '));
    const laid = await settle(doc, manifest, { seconds: 3, atRest: true, stopWhenStill: false, engine }); assert.ok(laid.ok, 'it stands still when set down the way play sets it down: ' + laid.moved.slice(0, 3).map((m) => `${m.name} moved ${m.moved} m`).join(', '));
    let line = `${doc.order.length} things, ${(JSON.stringify(doc).length / 1024).toFixed(0)} KB`;
    if (t.kind === 'game') { assert.ok(t.bot && BOTS[t.bot], 'a game has a bot that can play it'); const run = await playHeadless(doc, manifest, { seconds: t.seconds ?? 480, input: BOTS[t.bot](), engine }); run.free(); assert.equal(run.status, 'won', `the bot ${run.status} at ${run.time} s: ${run.reason}`); line += `; bot won in ${run.time} s (${run.reason})`; }
    else { const idle = await playHeadless(doc, manifest, { seconds: 5, engine }); idle.free(); assert.equal(idle.status, 'playing'); assert.ok(idle.G.player, 'there is someone to play as'); }
    passed++; console.log('  ok', t.id.padEnd(8), line);
  } catch (err) { failed++; console.log('  FAIL', t.id, '\n   ', String(err.message || err).split('\n').slice(0, 5).join('\n    ')); }
}
console.log(`${passed} of ${LIST.length} templates pass${engine ? ` on ${engine}` : ''}`); process.exit(failed ? 1 : 0);

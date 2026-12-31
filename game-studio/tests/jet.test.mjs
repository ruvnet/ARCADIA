// A ski that somebody rides (engine/surf/jet.js, jetpilot.js; engine/play/surf.js), without a screen: how it goes, turns and stops; that chop does not throw it and the face of a wave does; the hop; what is
// done in the air, what it is called and worth, and what is a fall; that it never leaves the water; and the game played on it: Spray cove to its end, the fall that loses what was in hand, the first
// minute that explains itself, a ski among surfers, and the same run twice.      node tests/jet.test.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { catalog } from '../engine/world.js';
import { playHeadless } from '../engine/play/headless.js';
import { template } from '../games/index.js';
import { createJet, JET } from '../engine/surf/jet.js';
import { createJetPilot } from '../engine/surf/jetpilot.js';
import { skiAirOf, MOVES } from '../engine/surf/tricks.js';
import { skiDoc } from '../engine/surf/skimodel.js';
import { createStance, ASTRIDE } from '../engine/surf/stance.js';
import { makeRig } from '../engine/figure/rig.js';
import { buildModel } from '../engine/model/index.js';
import { surferBot } from '../tools/bots.mjs';
import { len, sub } from '../engine/animal/turns.js';

const manifest = JSON.parse(fs.readFileSync(new URL('../assets/manifest.json', import.meta.url), 'utf8')), cat = catalog(manifest), TAU = Math.PI * 2;
let n = 0; const test = async (name, fn) => { const t = performance.now(), r = await fn(); n++; console.log('  ok', name + (r ? `: ${r}` : ''), `(${(performance.now() - t).toFixed(0)} ms)`); };
const cove = () => template('cove').make(cat), things = (d) => d.order.map((i) => d.entities[i]);
// (the cove with its waves made as low as they go, and no chop: flat water, with a sea that still knows of breaking waves)
const flat = () => { const d = cove(); for (const e of things(d)) if (e.kind.startsWith('water:break')) e.p.height = 0.3; d.settings.water.height = 0; return d; };
const seaOf = async (doc) => { const r = await playHeadless(doc, manifest, { seconds: 0.2 }), sea = r.G.surf.sea, W = sea.waves; return { r, sea, W, b: W.breaks.list[0], deep: r.G.surf.deep }; };
// a ski by itself on a sea, for so many seconds: hands(J, seconds gone, step) -> { steer, gas, pitch, a, b }
const ride = (S, o, hands, secs) => { let t = S.sea.now(); const t0 = t, ev = [], J = createJet(S.W, { t, heard: (name, d) => ev.push({ name, at: +(t - t0).toFixed(2), ...d }), ...o }); let top = 0; for (let k = 0; k < secs * 60; k++) { t += 1 / 60; J.step(1 / 60, t, hands(J, t - t0, k)); top = Math.max(top, J.speed); } return { J, ev, top, heard: (name) => ev.filter((e) => e.name === name) }; };
const FLAT = await seaOf(flat()), COVE = await seaOf(cove()), out = (S) => Math.atan2(-S.b.Fx, -S.b.Fz), open = { x: 230, z: 40 };      // (open water, well clear of the shore)
// a hop from flat water at speed, then what the hands do up there: trick(J, seconds in the air) -> hands
const hop = (trick, o = {}, water = {}) => ride(FLAT, { ...open, yaw: out(FLAT), ...o }, (J, s) => (J.state === 'air' ? { gas: 0.75, ...trick(J) } : s < 3 ? { gas: 1 } : s < 3.75 && !J.__went ? { gas: 1, a: true, ...water } : ((J.__went = true), { gas: 1, ...water })), 8);

await test('it goes by itself, as fast as its engine lets it, and stops when the hand is taken off', () => {
  const a = ride(FLAT, { ...open, yaw: out(FLAT) }, () => ({ gas: 1 }), 14), b = ride(FLAT, { ...open, yaw: out(FLAT) }, () => ({}), 14), c = ride(FLAT, { ...open, yaw: out(FLAT) }, (J, s) => ({ gas: s < 8 ? 1 : 0 }), 18);
  assert.ok(a.top > JET.top - 0.8 && a.top < JET.top + 0.3, `flat out ${a.top.toFixed(1)}`); assert.ok(b.J.speed > 12 && b.J.speed < 16, `left to itself ${b.J.speed.toFixed(1)}`); assert.ok(c.J.speed < 1.2, `ten seconds after the hand was taken off ${c.J.speed.toFixed(1)}`);
  assert.equal(a.heard('air').length, 0, 'flat water throws nothing'); return `${a.top.toFixed(1)} m/s flat out, ${b.J.speed.toFixed(1)} by itself, ${c.J.speed.toFixed(1)} ten seconds after the hand is off`; });

await test('it turns the way the stick is pushed, banks into it, and comes round harder with the second button', () => {
  const y0 = out(FLAT), turn = (steer, b) => { const r = ride(FLAT, { ...open, yaw: y0 }, (J, s) => (s < 4 ? { gas: 1 } : { gas: 1, steer, b }), 5); return { by: r.J.yaw - y0, lean: r.J.lean, v: r.J.speed, r }; }, right = turn(1, false), left = turn(-1, false), hard = turn(1, true);
  // (the way it points is told from +z round towards +x, as the land tells it: seen from above that is to the left, so to the right is less)
  assert.ok(right.by < -0.5 && left.by > 0.5, `${right.by.toFixed(2)} and ${left.by.toFixed(2)}`); assert.ok(right.lean > 0.5 && left.lean < -0.5, 'it banks to the side it turns to'); assert.ok(hard.by < right.by * 1.3, `hard ${hard.by.toFixed(2)} against ${right.by.toFixed(2)}`); assert.ok(hard.v < right.v - 1, 'and is held back for it');
  const long = ride(FLAT, { ...open, yaw: y0 }, (J, s) => (s < 4 ? { gas: 1 } : { gas: 1, steer: 1, b: true }), 9); assert.ok(long.heard('carve').length >= 1, 'thrown round hard at speed is said, once a turn');
  return `a second of stick: ${(-right.by * 57.3).toFixed(0)} degrees, ${(-hard.by * 57.3).toFixed(0)} with the second button`; });

await test('chop does not throw it; the face of a wave does', () => {
  // (the cove's own sea away from where its waves stand up, then straight out through them)
  const calm = ride(COVE, { x: 250, z: 250, yaw: out(COVE) + 1.2 }, (J, s) => ({ gas: 1, steer: s % 6 < 0.6 ? 0.5 : 0 }), 20), b = COVE.b, x = b.x + b.Fx * 95 + b.Sx * 75, z = b.z + b.Fz * 95 + b.Sz * 75, through = ride(COVE, { x, z, yaw: out(COVE) }, () => ({ gas: 1 }), 9);
  const small = calm.heard('down'), big = through.heard('down').filter((e) => e.air > 0.7); assert.ok(small.length <= 1, `${small.length} flights over open water`); assert.ok(big.length >= 1, `flights through the waves: ${through.heard('down').map((e) => e.air).join(', ') || 'none'}`);
  assert.ok(through.heard('fell').length === 0, 'and nobody falls who does nothing up there'); return `${calm.heard('air').length} take-offs in twenty seconds of open water; through the bar ${through.heard('down').map((e) => `${e.air} s, ${e.high} m`).join('; ')}`; });

await test('a hop: gathered while the first button is held, thrown when it is let go', () => {
  const full = hop(() => ({})), air = full.heard('air')[0], down = full.heard('down')[0]; assert.ok(air && air.pop && air.rise > JET.hop + JET.pop - 0.6, JSON.stringify(air)); assert.ok(down && down.air > 0.9 && down.air < 1.5 && down.clean && !down.rough, JSON.stringify(down));
  const touch = ride(FLAT, { ...open, yaw: out(FLAT) }, (J, s, k) => ({ gas: 1, a: k === 200 || k === 201 }), 6), long = ride(FLAT, { ...open, yaw: out(FLAT) }, (J, s) => ({ gas: 1, a: s > 3 && s < 6 }), 8);
  assert.equal(touch.heard('air').length, 0, 'a touch is no hop'); assert.equal(long.heard('air').length, 0, 'and a crouch held until it was gone is none either');
  // (still held as a wave throws it, what was gathered goes into the flight)
  const b = COVE.b, x = b.x + b.Fx * 95 + b.Sx * 75, z = b.z + b.Fz * 95 + b.Sz * 75, plain = ride(COVE, { x, z, yaw: out(COVE) }, () => ({ gas: 1 }), 9).heard('air')[0], held = ride(COVE, { x, z, yaw: out(COVE) }, (J) => ({ gas: 1, a: J.state === 'ride' && J.vy > 1.4 }), 9).heard('air')[0];
  assert.ok(plain && held && held.rise > plain.rise + 1 && held.gathered > 0.2, `${JSON.stringify(plain)} ${JSON.stringify(held)}`); return `from flat water ${air.rise.toFixed(1)} m/s up and ${down.air} s in the air; off the same wave ${plain.rise.toFixed(1)} without and ${held.rise.toFixed(1)} with`; });

await test('in the air: round, over, about its own length, and let go of with the feet', () => {
  const said = []; for (const [what, trick, want] of [['360', (J) => ({ steer: Math.abs(J.spin) < TAU - 0.72 ? 1 : 0 }), (d) => d.spins === 1 && !d.flips && !d.rolls], ['backflip', (J) => { const a = Math.abs(J.flip) < TAU - 0.74; return { a, pitch: a ? -1 : 0 }; }, (d) => d.flips === 1 && d.back && !d.spins],
    ['front flip', (J) => { const a = Math.abs(J.flip) < TAU - 0.74; return { a, pitch: a ? 1 : 0 }; }, (d) => d.flips === 1 && !d.back], ['barrel roll', (J) => { const b = Math.abs(J.roll) < TAU - 0.8; return { b, steer: b ? -1 : 0 }; }, (d) => d.rolls === 1 && !d.spins && !d.flips], ['superman', (J) => ({ a: J.air > 0.1 && J.air < 0.6, b: J.air > 0.1 && J.air < 0.6 }), (d) => d.superman && !d.spins]]) {
    const r = hop(trick), d = r.heard('down')[0]; assert.equal(r.heard('fell').length, 0, `${what}: ${r.heard('fell')[0]?.why}`); assert.ok(d && want(d) && !d.rough, `${what}: ${JSON.stringify(d)}`); assert.ok(d.surge && r.J.state === 'ride', `${what}: brought down well, it is paid in pace`); said.push(`${what} in ${d.air} s`); }
  return said.join(', '); });

await test('it has to come down by whole turns, and with its rider on it: else they are thrown off, and climb on again', () => {
  const half = hop((J) => { const a = Math.abs(J.flip) < 2.6; return { a, pitch: a ? -1 : 0 }; }, { ease: 0 }), across = hop((J) => ({ steer: Math.abs(J.spin) < 2.6 ? 1 : 0 }), { ease: 0 }), let0 = hop((J) => ({ a: J.air > 0.1, b: J.air > 0.1 })), askew = hop((J) => ({ steer: J.air > 0.1 && Math.abs(J.spin) < 0.75 ? 1 : 0 }), { ease: 0 });
  assert.match(half.heard('fell')[0]?.why || '', /wrong way up/); assert.match(across.heard('fell')[0]?.why || '', /across the way/); assert.match(let0.heard('fell')[0]?.why || '', /hold of it/);
  const r = askew.heard('down')[0]; assert.ok(r && r.rough && askew.heard('fell').length === 0, `askew but not backwards is kept: ${JSON.stringify(r)} ${JSON.stringify(askew.heard('fell')[0])}`);
  // (off: they come up, swim to where the ski lies, and are on it again; it has lost its way meanwhile)
  const names = half.ev.map((e) => e.name).filter((x) => x !== 'splash' && x !== 'carve'), fell = half.heard('fell')[0].at, back = half.heard('out')[0]?.at; assert.ok(names.join(' ').endsWith('fell back out'), names.join(' '));
  assert.ok(back - fell > 2 && back - fell < 4, `${(back - fell).toFixed(1)} s in the water`); assert.equal(half.J.state, 'ride'); return `thrown off for ${(back - fell).toFixed(1)} s; askew by ${(0.75 * 57.3).toFixed(0)} degrees and more, it is kept`; });

await test('a stick held as it leaves the water is no trick: it has to be let go first', () => {
  const held = hop(() => ({ steer: 0.6, pitch: 1, a: true }), {}, { steer: 0.6, pitch: 1 }), d = held.heard('down')[0]; assert.ok(d && d.spins === 0 && d.flips === 0 && !d.rough && held.heard('fell').length === 0, JSON.stringify(d || held.heard('fell')[0]));
  // (steering through the jump with the first button down for a hop: nothing; let go and pushed again: round)
  const again = hop((J) => ({ steer: J.air < 0.12 ? 0 : Math.abs(J.spin) < TAU - 0.72 ? 1 : 0 }), {}, { steer: 0.6, pitch: 1 }), e = again.heard('down')[0]; assert.ok(e && e.spins === 1, JSON.stringify(e)); return 'held: straight; let go and pushed: a 360'; });

await test('whatever its hands do, it stays on water it can float in, and in the world', () => {
  const b = COVE.b, said = []; for (const [what, hands] of [['at the beach', (J) => { let d = (Math.atan2(b.Fx, b.Fz) - J.yaw) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return { gas: 1, steer: Math.max(-1, Math.min(1, -d * 1.8)) }; }], ['straight out', () => ({ gas: 1 })], ['round to the right', () => ({ gas: 1, steer: 0.35 })], ['round to the left', () => ({ gas: 1, steer: -0.2 })], ['hopping at the rocks', (J, s) => ({ gas: 1, steer: Math.sin(s * 0.37), a: s % 3 < 0.7 })]]) {
    let t = COVE.sea.now(), least = 99, far = 0; const J = createJet(COVE.W, { x: 106, z: 176, yaw: out(COVE), t, depth: COVE.deep, reach: 296 }); for (let k = 0; k < 130 * 60; k++) { t += 1 / 60; J.step(1 / 60, t, hands(J, k / 60)); least = Math.min(least, COVE.deep(J.x, J.z)); far = Math.max(far, Math.hypot(J.x, J.z)); }
    assert.ok(least >= JET.floats - 0.01, `${what}: over ${least.toFixed(2)} m of water`); assert.ok(far <= 296 + 12.5, `${what}: ${far.toFixed(0)} m from the middle`); said.push(`${what} ${least.toFixed(2)} m`); }
  return 'the least water under it: ' + said.join(', '); });

await test('a flight is named for what was done in it, and worth more for more', () => {
  const of = (d) => skiAirOf({ air: 1.3, high: 2, clean: true, spins: 0, flips: 0, rolls: 0, back: false, superman: false, ...d }), plain = of({ air: 0.6, high: 0.4 }), big = of({}), spin = of({ spins: 1 }), flip = of({ flips: 1, back: true }), front = of({ flips: 1 }), roll = of({ rolls: 1 }), sup = of({ superman: true }), both = of({ superman: true, spins: 1 }), two = of({ flips: 2, back: true }), spun2 = of({ spins: 2 }), hopped = of({ pop: true, air: 1.18, high: 1.7 });
  assert.deepEqual([plain.name, big.name, spin.name, flip.name, front.name, roll.name, sup.name, both.name, two.name, spun2.name, hopped.name, of({ pop: true, spins: 1 }).name], ['Air', 'Big air', '360', 'Backflip', 'Front flip', 'Barrel roll', 'Superman', 'Superman 360', 'Double backflip', '720', 'Hop', '360']);
  assert.ok(!plain.trick && !big.trick && spin.trick && sup.trick, 'a flight with nothing done in it is no trick'); assert.ok(plain.weight < big.weight && big.weight < sup.weight && sup.weight < spin.weight && spin.weight < roll.weight && roll.weight < flip.weight && flip.weight < both.weight + 1 && two.weight > 2 * flip.weight - 1 && spun2.weight > spin.weight * 1.8);
  assert.ok(of({ spins: 1, clean: false }).weight < spin.weight, 'only just is worth less'); assert.ok(MOVES.powerturn && MOVES.powerturn[2] === false); return `air ${plain.weight.toFixed(2)}, big air ${big.weight.toFixed(2)}, superman ${sup.weight.toFixed(2)}, 360 ${spin.weight.toFixed(2)}, barrel roll ${roll.weight.toFixed(2)}, backflip ${flip.weight.toFixed(2)}, double backflip ${two.weight.toFixed(2)}`; });

// ---- the game
const mine = (r) => r.events.filter((e) => e.id === r.G.player.id || e.who === r.G.player.id || e.id == null);
await test('Spray cove is played to its end by the test player on a ski: flights, tricks, points, and no fall', async () => {
  const seen = { buttons: new Set(), charge: 0, kmh: 0, points: [] }, bot = surferBot(), r = await playHeadless(cove(), manifest, { seconds: 190, input: (G, t) => { const h = G.hud(); if (h.buttons) seen.buttons.add(`${h.buttons.a}/${h.buttons.b}`); seen.charge = Math.max(seen.charge, h.surf?.charge || 0); seen.kmh = Math.max(seen.kmh, h.speed || 0); return bot(G, t); } }); r.free();
  const R = r.G.player.surf, Y = R.card.tally, moves = r.events.filter((e) => e.type === 'move').map((e) => e.move), has = (re) => moves.some((m) => re.test(m)); assert.equal(r.status, 'won', r.reason); assert.ok(R.jet && r.G.score === Y.total && Y.total >= r.G.target, `${Y.total} of ${r.G.target}`);
  assert.ok(has(/360/) && has(/Backflip|Front flip/) && has(/Barrel roll/) && has(/Superman/) && has(/Power turn/), [...new Set(moves)].join(', ')); assert.ok(seen.buttons.has('Hop/Carve') && seen.buttons.has('Flip/Roll'), [...seen.buttons].join(' ')); assert.ok(seen.charge > 0.5, 'the display is told how much has been gathered'); assert.ok(seen.kmh > 50 && seen.kmh < 90, `${seen.kmh.toFixed(0)} km/h`);
  assert.match(r.reason, /Best combination/); const jets = r.G.surf.jets; assert.equal(jets.length, 2); assert.notEqual(jets[0].spot.b, jets[1].spot.b, 'each ski has waves of its own'); assert.ok(jets[1].card.tally.total > 0, 'and the other one does things too');
  return `${r.reason}; ${r.events.filter((e) => e.type === 'landed').length} landings between them; top ${seen.kmh.toFixed(0)} km/h`; });

await test('a fall loses what was in hand, says why, and the game goes on', async () => {
  const bot = surferBot(); let flights = 0, was = '', said = ''; const r = await playHeadless(cove(), manifest, { seconds: 80, input: (G, t) => { const R = G.player.surf, i = bot(G, t); if (!R) return i; if (R.state === 'air' && was !== 'air') flights++; was = R.state; const h = G.hud(); if (/wrong way up/.test(h.say || '')) said = h.say;
    // (the third flight worth the name: over, and let go half way)
    if (R.state === 'air' && flights === 3 && R.air > 0.07) { const a = Math.abs(R.flip) < 2.8; return { move: [0, a ? -1 : 0], a, b: false, camYaw: 0 }; } return i; } }); r.free();
  const fell = r.events.filter((e) => e.type === 'wipeout'), at = fell[0]?.t ?? 1e9, after = r.events.filter((e) => e.type === 'move' && e.t > at + 3); assert.ok(fell.length >= 1 && /wrong way up/.test(fell[0].why), JSON.stringify(fell[0] || flights)); assert.ok(/wrong way up/.test(said), `said: ${said}`);
  assert.ok(after.length > 0, 'and there are tricks again after it'); assert.equal(r.G.player.surf.state === 'lost', false); return `${said}; ${after.length} moves after it`; });

await test('its first minute explains itself, one thing after another', async () => {
  const bot = surferBot(), lines = []; const r = await playHeadless(cove(), manifest, { seconds: 100, input: (G, t) => { const s = G.hud().say; if (s && lines[lines.length - 1] !== s) lines.push(s); return bot(G, t); } }); r.free();
  const order = [/goes by itself/, /out to sea/, /stick to the side to spin/, /Hold Flip/, /Hold Hop/, /one combination/], at = order.map((re) => lines.findIndex((l) => re.test(l))); assert.ok(at.every((i, k) => i >= 0 && (k === 0 || i > at[k - 1])), `${at.join(' ')}: ${lines.join(' | ').slice(0, 500)}`);
  assert.ok(!/wave waits|Paddle|Stand up/.test(lines.join(' ')), 'nothing of a board is said to somebody on a ski'); return `${lines.filter((l) => order.some((re) => re.test(l))).length} lines of it, in order`; });

await test('any surfer can be given a ski, and the others go on surfing', async () => {
  const d = template('surf').make(cat), me = things(d).find((e) => e.c?.player); me.c.surf.rides = 'ski'; d.settings.game.time = 110; const bot = surferBot(), r = await playHeadless(d, manifest, { seconds: 100, input: bot }); r.free();
  const others = r.G.surf.riders.filter((T) => T !== r.G.player && T.surf && !T.surf.jet), rode = others.filter((T) => T.surf.card.waves.length > 0); assert.ok(r.G.player.surf.jet, 'they are on a ski'); assert.ok(others.length >= 1 && rode.length >= 1, `${rode.length} of ${others.length} others rode a wave`);
  assert.ok(r.G.player.surf.card.tally.total > 0, 'and it does its tricks there too'); assert.equal(r.events.filter((e) => e.type === 'error').length, 0); return `${rode.length} of ${others.length} others rode waves beside it; the ski made ${r.G.player.surf.card.tally.total.toLocaleString('en')} points`; });

await test('when the time is up, what is still in hand is theirs', async () => {
  const d = cove(); d.settings.game.time = 40; d.settings.game.target = 100; const bot = surferBot(); let hand = 0; const r = await playHeadless(d, manifest, { seconds: 50, input: (G, t) => { const Y = G.player.surf?.card.tally; if (Y && G.status === 'playing') hand = Y.now ? Y.now.sum : 0; return bot(G, t); } }); r.free();
  const Y = r.G.player.surf.card.tally; assert.notEqual(r.status, 'playing'); assert.equal(Y.now, null, 'nothing is left in hand'); assert.equal(r.G.score, Y.total); return `${r.status} with ${Y.total.toLocaleString('en')} points; ${hand ? 'something' : 'nothing'} was in hand at the last look`; });

await test('the same run twice is the same', async () => {
  const told = (r) => JSON.stringify([r.status, r.G.score, r.events.filter((e) => e.type === 'move').map((e) => [e.move, e.points])]), a = await playHeadless(cove(), manifest, { seconds: 70, input: surferBot() }), one = told(a); a.free(); const b = await playHeadless(cove(), manifest, { seconds: 70, input: surferBot() }), two = told(b); b.free();
  assert.equal(one, two); return `${JSON.parse(one)[2].length} moves, alike`; });

// ---- as it is seen
await test('who rides it sits on it: hands on its bars and feet in its wells, and flung out behind they still hold on', () => {
  const rig = makeRig({}), K = 0.82, said = []; for (const [name, o] of [['seated', {}], ['at speed', { pace: 16 }], ['in a turn', { lean: 1, pace: 12 }], ['in the air', { air: true, pace: 14 }], ['let go', { air: true, gk: 'superman' }]]) {
    const S = createStance(rig); for (let k = 0; k < 60; k++) S.step(1 / 60, { ski: K, x: 0, y: 0, z: 0, f: [0, 0, 1], n: [0, 1, 0], hand: 1, lean: 0, low: 0, prone: 0, sits: 0, stroke: 0, thrown: null, air: false, gk: null, pace: 0, look: [0, 0, 1], tall: 1, load: 1, weight: 0, deck: 0, ...o });
    const J = S.joints().at, A = ASTRIDE; for (const [h, sd] of [['handR', 1], ['handL', -1]]) { const off = len(sub(J[h], [sd * A.bars[0] * K, A.bars[1] * K, A.bars[2] * K])); assert.ok(off < 0.09, `${name}: a wrist ${off.toFixed(2)} m from the bar`); }
    if (name === 'let go') { assert.ok(J.footR[2] < -0.9 && J.footR[1] > A.seat[1] * K, 'the feet are out behind and up'); assert.ok(J.hips[1] > A.seat[1] * K + 0.15, 'and nobody sits'); } else { const off = len(sub(J.footR, [A.well[0] * K, A.well[1] * K + 0.08, A.well[2] * K])); assert.ok(off < 0.12, `${name}: an ankle ${off.toFixed(2)} m from where it stands in the well`); assert.ok(J.hips[1] > A.seat[1] * K - 0.02 && J.hips[1] < A.seat[1] * K + 0.3, `${name}: hips at ${J.hips[1].toFixed(2)}`); assert.ok(J.head[1] > J.hips[1] + 0.35, 'head up'); }
    said.push(`${name}: hips ${J.hips[1].toFixed(2)} m`); }
  return said.join(', '); });

await test('its hull is the tow ski\u2019s without the driver and the sled, with wells to put the feet in', () => {
  const tow = skiDoc({}), own = skiDoc({ driver: false, sled: false, hood: true, detail: 0.046 }), names = (d) => d.shapes.map((s) => s.name); for (const gone of ['Hips', 'Body', 'Helmet', 'Vest', 'Sled', 'Line', 'Thigh']) { assert.ok(names(tow).includes(gone), gone); assert.ok(!names(own).includes(gone), `no ${gone}`); }
  assert.equal(names(own).filter((x) => x === 'Footwell').length, 2); assert.ok(names(own).includes('Bars') && names(own).includes('Seat')); const b = buildModel(own, { collider: false }), tris = b.mesh.index.length / 3; assert.ok(tris > 4000 && tris < 26000, `${tris} triangles`); assert.equal(own.name, 'Ski'); return `${own.shapes.length} shapes, ${tris} triangles where a phone draws`; });

console.log(`jet: ${n} checks passed`); FLAT.r.free(); COVE.r.free(); process.exit(0);

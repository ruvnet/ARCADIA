// How a game is played, said before it begins: worked out from the world file by the rules the game itself uses.    node tests/controls.test.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { catalog, newWorld, createStore } from '../engine/world.js';
import { controls, controlsText } from '../engine/play/controls.js';
import { playHeadless } from '../engine/play/headless.js';
import { TEMPLATES } from '../games/index.js';

const manifest = JSON.parse(fs.readFileSync(new URL('../assets/manifest.json', import.meta.url), 'utf8')), cat = catalog(manifest);
let passed = 0; const tests = [], test = (name, fn) => tests.push([name, fn]);
const world = (things, settings = {}) => { const s = createStore(newWorld('test'), cat); s.apply([...Object.entries(settings).map(([k, v]) => ({ op: 'set', id: 'world', path: 'settings.' + k, value: v })), ...things.map((entity) => ({ op: 'add', entity }))]); return s.doc; };
const make = (id) => TEMPLATES.find((t) => t.id === id).make(cat);

test('every template is one of the kinds of game there are, and says something true of it', () => {
  const kinds = Object.fromEntries(TEMPLATES.map((t) => [t.id, controls(t.make(cat)).kind]));
  assert.deepEqual(kinds, { yard: 'walk', dash: 'walk', deep: 'walk', circuit: 'drive', kestrel: 'drive', pass: 'drive', drift: 'walk', endless: 'walk', samples: 'walk', arboretum: 'walk', warm: 'walk', powder: 'walk', outrun: 'walk', snowed: 'walk', saltmarsh: 'drive', rings: 'fly', pasture: 'walk', paddock: 'walk', strait: 'drive', lifeboat: 'drive', surf: 'walk', point: 'walk', reef: 'walk', town: 'walk', bank: 'walk', cove: 'walk', dusk: 'walk', longroad: 'drive', depot: 'walk', workshop: 'walk', sling: 'sling', arena: 'walk', settle: 'build', grove: 'walk', hamlet: 'walk', keeper: 'walk', lock: 'walk', night: 'walk', overlook: 'walk', flat: 'walk', alley: 'walk', mat: 'walk', toll: 'walk', tumble: 'walk', koi: 'walk', meadow: 'walk', slab: 'walk', teahouse: 'walk', kawabe: 'walk', festival: 'tap' });
  for (const t of TEMPLATES) for (const d of ['keys', 'touch', 'pad']) { const text = controlsText(t.make(cat), d); assert.ok(text.length > 20 && text.length < 220 && text.endsWith('.') && !/undefined|null|\.\./.test(text), `${t.id} ${d}: ${text}`); }
});

test('the words are the device\'s own', () => {
  assert.equal(controlsText(make('dash'), 'keys'), 'W A S D or the arrow keys to walk. Space to strike. Shift to jump.', 'seen from the side, there is no looking round');
  assert.equal(controlsText(make('dash'), 'touch'), 'The stick at the bottom left to walk. The big button to strike. The small button to jump.');
  assert.equal(controlsText(make('dash'), 'pad'), 'The left stick to walk. A to strike. B to jump.');
  assert.equal(controlsText(make('yard'), 'pad'), 'The left stick to walk. A to strike; beside a vehicle, to get in, and once it stands, out again. The right stick looks round.');
  assert.equal(controlsText(make('circuit'), 'touch'), 'Lean the stick to steer. Gas and Brake are under the other thumb; both at once in a bend is the hand brake. Drag to look round.');
  assert.match(controlsText(make('circuit'), 'pad'), /^The left stick steers; the right trigger is the accelerator and the left one the brake\. A to brake; in a bend/);
  assert.equal(controlsText(make('settle'), 'touch'), 'Choose a building, then tap the ground to raise it. Drag to slide the view.');
  assert.equal(controlsText(make('keeper'), 'keys'), 'W A S D or the arrow keys to walk. Space to talk to someone close by. Drag to look round.', 'where nothing can be hurt or knocked over, nothing is said of striking');
  assert.match(controlsText(make('hamlet'), 'keys'), /Space to mount a horse close by, or strike, or talk\. Shift to call a horse; in the saddle, to jump\./);
  assert.equal(controlsText(make('alley'), 'keys'), 'W A S D or the arrow keys to walk. Drag to look round.', 'the wanderer carries nothing to strike with');
  assert.equal(controlsText(make('mat'), 'keys'), 'W A S D or the arrow keys to walk. Space to strike, and again in time for the next blow. Shift to duck. Drag to look round.');
  assert.equal(controlsText(make('arena'), 'keys'), 'W A S D or the arrow keys to walk. Space to shoot. Shift to raise a wall. Drag to look round.');
});

test('a world with a horse says how to get on it, and one that begins in the saddle how to ride', () => {
  assert.equal(controlsText(make('paddock'), 'touch'), 'The stick at the bottom left to walk, and to ride. The big button to mount a horse close by, or talk. The small button to call a horse; in the saddle, to jump. Drag to look round.');
  const doc = world([{ kind: 'figure:traveller', name: 'Ada', pos: [0, 0, 0], c: { player: {}, walk: {} } }, { kind: 'animal:horse', pos: [2, 0, 0], c: { ride: { rider: 'ada' } } }]);
  assert.equal(controlsText(doc, 'keys'), 'W A S D or the arrow keys to ride: a little for a walk, all the way for a canter. Space to gallop, and to get down when it stands. Shift to jump. Drag to look round.');
});

test('a world with nobody to play as says nothing; a ball that rolls and jumps says so', () => {
  assert.equal(controlsText(world([{ kind: 'shape:box', pos: [0, 0, 0] }])), ''); assert.equal(controls(world([])).kind, 'watch');
  const ball = world([{ kind: 'shape:ball', pos: [0, 0, 0], body: 'dynamic', c: { player: {}, roll: { jump: 5 } } }]);
  assert.equal(controlsText(ball, 'keys'), 'W A S D or the arrow keys to roll. Shift to jump. Drag to look round.');
  assert.equal(controlsText(world([{ kind: 'figure:wayfarer', pos: [0, 0, 0], p: { staff: false } }]), 'keys'), 'W A S D or the arrow keys to walk. Drag to look round.');
});

test('what the card promises is what the game\'s own buttons say once it runs', async () => {
  const WORD = { Go: 'crouch', Tuck: 'tuck; in the air, to hold the board', Dive: 'throw yourself', Strike: 'strike', Shoot: 'shoot', Throw: 'throw', Brake: 'brake', Boost: 'go faster', Talk: 'talk', Jump: 'jump', Wall: 'raise a wall', Reset: 'go back on the road', Slow: 'go slower', Duck: 'duck', Mount: 'mount', Call: 'call a horse; in the saddle, to jump', Ring: 'ring a bell', Paddle: 'paddle', Tow: 'take the rope', Hop: 'hop', Carve: 'turn hard', Low: 'strike the low notes', High: 'strike the high ones' };      // (a ski's second button does another thing in the air, and its card says both: so that one may say more)
  for (const t of TEMPLATES) {
    const doc = t.make(cat), k = controls(doc); if (k.kind === 'build' || k.kind === 'watch') continue;
    const run = await playHeadless(doc, manifest, { seconds: 0.25 }), b = run.hud.buttons;
    if (b.a) assert.ok((k.a || '').startsWith(WORD[b.a] || '?') || (/^mount a horse/.test(k.a) && k.a.includes('or ' + WORD[b.a])), `${t.id}: the game's main button is "${b.a}", the card says "${k.a}"`); else assert.ok(!k.a || /talk|^beside a vehicle|^in the water, to dive/.test(k.a), `${t.id}: no main button in the game, the card says "${k.a}"`);
    if (b.b && doc.order.some((id) => doc.entities[id].c?.bell)) assert.ok(k.b.includes(WORD.Ring) && k.b.includes(WORD[b.b]), `${t.id}: the second button is "${b.b}", the card says "${k.b}"`); else if (b.b) assert.ok(k.b === WORD[b.b] || (b.b === 'Reset' && k.b === 'go back to the last gate') || (b.b === 'Carve' && (k.b || '').startsWith(WORD[b.b])) || (b.b === 'Jump' && (k.b || '').startsWith('jump; again in the air, to open the wing')) || k.b.startsWith(WORD[b.b] + '; in the water, to rise'), `${t.id}: the second button is "${b.b}", the card says "${k.b}"`); else assert.ok(k.b === null || /in the saddle|on a wave|^in the water, to rise/.test(k.b), `${t.id}: the game has no second button`);
  }
});

for (const [name, fn] of tests) { try { await fn(); passed++; console.log('  ok', name); } catch (e) { console.log('  FAIL', name, '\n   ', e.message); } }
console.log(`${passed} of ${tests.length} controls tests passed`); process.exit(passed === tests.length ? 0 : 1);

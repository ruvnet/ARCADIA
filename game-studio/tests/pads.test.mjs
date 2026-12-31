// Game controllers (engine/pads.js) with no controller: made-up ones, of the awkward kinds that exist. A controller the browser
// knows; one whose buttons are numbered its own way, with triggers and a d-pad that report as axes; one with parts that never
// keep still; one heard only as raw bytes. Each is taught by a made-up pair of hands and then read back.
//   node tests/pads.test.mjs
import assert from 'node:assert/strict';
import { BUTTONS, STANDARD, AXES, ACTIONS, USUAL, STANDARD_MAP, LESSON, padKey, read, controlsOf, stick, act, buttonsFor, createLearner, fromReport } from '../engine/pads.js';

let passed = 0; const tests = [];
const test = (name, fn) => tests.push([name, fn]);
const near = (a, b, eps = 0.02) => Math.abs(a - b) <= eps;

// ---- what hands do: every control at rest, or some of them held (buttons and triggers 0..1, sticks -1..1, y down)
const hands = (held = {}) => ({ ...Object.fromEntries(Object.keys(STANDARD).map((k) => [k, 0])), lx: 0, ly: 0, rx: 0, ry: 0, ...held });
// ---- controllers: each turns what hands do into what a browser would report
const standardPad = (h) => ({ id: 'Xbox Wireless Controller (STANDARD GAMEPAD Vendor: 045e Product: 0b13)', mapping: 'standard',
  buttons: Object.keys(STANDARD).map((k) => ({ pressed: h[k] > 0.5, value: h[k] })), axes: [h.lx, h.ly, h.rx, h.ry] });
// its own numbering; triggers on axes 3 and 4, at -1 when let go; the right stick's up and down turned round; the d-pad a hat on axis 9
const HAT = { '': 1.2857, U: -1, UR: -0.7143, R: -0.4286, DR: -0.1429, D: 0.1429, DL: 0.4286, L: 0.7143, UL: 1 };
const hatOf = (h) => (h.Up > 0.5 ? 'U' : h.Down > 0.5 ? 'D' : '') + (h.Left > 0.5 ? 'L' : h.Right > 0.5 ? 'R' : '');
const oddPad = (h, o = {}) => { const order = { Y: 0, B: 1, A: 2, X: 3, LB: 4, RB: 5, Back: 8, Start: 9, L3: 10, R3: 11 }, buttons = Array.from({ length: 13 }, () => ({ pressed: false, value: 0 }));
  for (const [k, n] of Object.entries(order)) buttons[n] = { pressed: h[k] > 0.5, value: h[k] > 0.5 ? 1 : 0 };
  if (o.flicker) buttons[12] = { pressed: o.flicker() > 0.5, value: o.flicker() > 0.5 ? 1 : 0 };
  return { id: '0079-0006-Generic USB Joystick', mapping: '', buttons, axes: [h.lx, h.ly, h.rx, h.LT * 2 - 1, h.RT * 2 - 1, -h.ry, o.gyro ? o.gyro() : 0, 0, 0, HAT[hatOf(h)]] }; };
// a d-pad on two axes (6 across, 7 up and down), triggers as buttons that give how far they are squeezed
const twoAxisPad = (h) => ({ id: 'Some pad', mapping: '', buttons: ['A', 'B', 'X', 'Y', 'LB', 'RB', 'LT', 'RT', 'Back', 'Start', 'L3', 'R3'].map((k) => ({ pressed: h[k] > 0.5, value: h[k] })),
  axes: [h.lx, h.ly, h.rx, h.ry, 0, 0, (h.Right > 0.5 ? 1 : 0) - (h.Left > 0.5 ? 1 : 0), (h.Down > 0.5 ? 1 : 0) - (h.Up > 0.5 ? 1 : 0)] });
// heard as nine raw bytes: eight buttons as the bits of the first; a d-pad in the low half of the second (8 at rest) with the two
// stick clicks above it; four sticks' worth of bytes resting at 128; two triggers; and a counter that goes up with every report
const NIB = { '': 8, U: 0, UR: 1, R: 2, DR: 3, D: 4, DL: 5, L: 6, UL: 7 };
let counter = 0;
const reportPad = (h) => { const bit = { X: 0, A: 1, B: 2, Y: 3, LB: 4, RB: 5, Back: 6, Start: 7 }; let b0 = 0; for (const [k, n] of Object.entries(bit)) if (h[k] > 0.5) b0 |= 1 << n;
  const byte = (v) => Math.max(0, Math.min(255, Math.round(128 + v * 127)));
  return fromReport(Uint8Array.from([b0, NIB[hatOf(h)] | (h.L3 > 0.5 ? 16 : 0) | (h.R3 > 0.5 ? 32 : 0), byte(h.lx), byte(h.ly), byte(h.rx), byte(h.ry), Math.round(h.LT * 255), Math.round(h.RT * 255), counter++ & 255])); };
// sticks as sixteen bits each, fine byte first: the fine byte of a stick at rest is never the same twice
let seed = 7; const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
const widePad = (h) => { const two = (v) => { const n = Math.max(0, Math.min(65535, Math.round(32768 + v * 32767 + (rnd() - 0.5) * 180))); return [n & 255, n >> 8]; }; let b = 0; ['A', 'B', 'X', 'Y', 'LB', 'RB', 'Back', 'Start'].forEach((k, n) => { if (h[k] > 0.5) b |= 1 << n; });
  return fromReport(Uint8Array.from([...two(h.lx), ...two(h.ly), ...two(h.rx), ...two(h.ry), Math.round(h.LT * 255), Math.round(h.RT * 255), b, NIB[hatOf(h)] | (h.L3 > 0.5 ? 64 : 0) | (h.R3 > 0.5 ? 128 : 0)])); };

// ---- a pair of hands that does as the learner asks: rests, works the one control named, lets go
function teach(device, o = {}) {
  const L = createLearner(o.learner); let res = L.feed(device(hands())), asked = 0;
  for (let guard = 0; guard < 400 && !res.done; guard++) {
    const [control] = res.ask; asked++;
    for (let k = 0; k < (o.rest || 34) && !res.done; k++) res = L.feed(device(hands()));
    if (!res.done && res.phase !== 'listen') continue;      // (not ready to listen yet: something will not keep still, and it is waiting to be sure which)
    if (res.done || res.ask[0] !== control) continue;
    if (o.absent?.includes(control)) { res = L.skip(); continue; }
    const wrong = o.wrong && o.wrong[control] && !o.wrong[control].done ? o.wrong[control] : null;      // (the wrong thing pressed once, noticed, and put right)
    for (const v of [0.3, 0.7, 1, 1, 1, 1, 1, 0.6, 0.2, 0, 0]) { res = L.feed(device(hands({ [wrong ? wrong.press : control]: v }))); if (res.done) break; }
    if (wrong) { wrong.done = true; res = L.back(); }
  }
  return { map: L.finish(), L, asked, done: !!res.done };
}
// every control worked in turn, and read back through a map: what comes out should be what the hands did
const proves = (device, map, o = {}) => {
  for (const k of [...BUTTONS, 'Up', 'Down', 'Left', 'Right']) { if (o.absent?.includes(k)) continue; const got = read(device(hands({ [k]: 1 })), map); assert.ok(got[k] > 0.9, `${k} pressed reads ${got[k]}`); for (const other of [...BUTTONS, 'Up', 'Down', 'Left', 'Right']) if (other !== k && !o.absent?.includes(other)) assert.ok(got[other] < 0.1, `${other} reads ${got[other]} while only ${k} is pressed`); }
  for (const [k, v] of [['lx', 1], ['lx', -1], ['ly', 1], ['ly', -0.5], ['rx', -1], ['ry', 1], ['ry', -1]]) { const got = read(device(hands({ [k]: v })), map); assert.ok(near(got[k], v, 0.03), `${k} at ${v} reads ${got[k]}`); }
  const rest = read(device(hands()), map); for (const k of Object.keys(rest)) assert.ok(Math.abs(rest[k]) < 0.05, `${k} at rest reads ${rest[k]}`);
};

// ---- 1. reading and acting
test('a controller the browser knows is read as it stands', () => {
  const s = read(standardPad(hands({ A: 1, RT: 0.4, lx: -0.5, ry: 1, Left: 1 })));
  assert.equal(s.A, 1); assert.equal(s.B, 0); assert.ok(near(s.RT, 0.4)); assert.ok(near(s.lx, -0.5)); assert.equal(s.ry, 1); assert.equal(s.Left, 1); assert.equal(s.Start, 0);
  assert.equal(Object.keys(s).length, Object.keys(STANDARD).length + Object.keys(AXES).length);
});
test('the usual controls: left stick or d-pad moves, right stick looks, A B X Y Start Back and the triggers do what they did before', () => {
  let a = act(read(standardPad(hands({ lx: 1, ly: -1 })))); assert.ok(a.move[0] > 0.6 && a.move[1] > 0.6, 'forward is up the stick: ' + a.move);
  a = act(read(standardPad(hands({ lx: 0.1, ly: -0.12 })))); assert.deepEqual(a.move, [0, 0], 'a stick at rest moves nothing');
  a = act(read(standardPad(hands({ Up: 1, Right: 1, lx: -1 })))); assert.ok(near(a.move[0], Math.SQRT1_2) && near(a.move[1], Math.SQRT1_2), 'the d-pad wins: ' + a.move);
  a = act(read(standardPad(hands({ rx: 1 })))); assert.ok(a.look[0] > 0.99 && a.look[1] === 0, 'right: ' + a.look); a = act(read(standardPad(hands({ ry: -1 })))); assert.ok(a.look[1] < -0.99, 'a push up looks up, as a drag up does: ' + a.look);
  a = act(read(standardPad(hands({ A: 1, X: 1, Y: 1, Start: 1, Back: 1 })))); assert.deepEqual([...a.buttons].sort(), ['a', 'b', 'c', 'menu', 'reset']); assert.deepEqual(a.held, { a: true, b: true, c: true });
  a = act(read(standardPad(hands({ B: 1 })))); assert.deepEqual([...a.buttons], ['b']);
  a = act(read(standardPad(hands({ RT: 0.8 })))); assert.ok(near(a.move[1], 0.8) && near(a.go, 0.8)); a = act(read(standardPad(hands({ LT: 1, ly: -1 })))); assert.ok(near(a.move[1], 0), 'brake against the stick: ' + a.move[1]);
  a = act(read(standardPad(hands({ LB: 1, RB: 1, L3: 1, R3: 1 })))); assert.equal(a.buttons.size, 0, 'four buttons do nothing unless a world gives them something');
});
test('a world can give any button any action, swap the sticks, turn looking up and down round, and set how it feels', () => {
  const c = controlsOf({ A: 'none', X: 'a', LB: 'b', RT: 'none', R3: 'go', sticks: 'swapped', invert: true, look: 2, dead: 0.4, dpad: false });
  let a = act(read(standardPad(hands({ A: 1, X: 1, LB: 1, RT: 1 }))), c); assert.deepEqual([...a.buttons].sort(), ['a', 'b']); assert.equal(a.go, 0);
  a = act(read(standardPad(hands({ R3: 1 }))), c); assert.equal(a.go, 1); assert.ok(near(a.move[1], 1));
  a = act(read(standardPad(hands({ rx: 1 }))), c); assert.ok(a.move[0] > 0.9, 'the right stick moves'); a = act(read(standardPad(hands({ lx: 1, ly: 1 }))), c); assert.ok(a.look[0] > 1.2 && a.look[1] < -1.2, 'the left one looks, twice as fast, turned round: ' + a.look);
  a = act(read(standardPad(hands({ rx: 0.35 }))), c); assert.deepEqual(a.move, [0, 0], 'inside a wider dead zone'); a = act(read(standardPad(hands({ Up: 1 }))), c); assert.deepEqual(a.move, [0, 0], 'the d-pad was turned off');
});
test('settings that are missing or make no sense are the usual ones', () => {
  assert.deepEqual(controlsOf(), USUAL); assert.deepEqual(controlsOf({ A: 'explode', sticks: 'sideways', dead: 'x', look: null, dpad: 'yes' }), USUAL);
  const c = controlsOf({ dead: 9, look: 0.01 }); assert.equal(c.dead, 0.6); assert.equal(c.look, 0.2);
  for (const b of BUTTONS) assert.ok(ACTIONS.includes(USUAL[b]), b);
});
test('which buttons a world gives an action, for telling the player', () => {
  assert.deepEqual(buttonsFor(USUAL, 'b'), ['B', 'X']); assert.deepEqual(buttonsFor(controlsOf({ X: 'a', A: 'none' }), 'a'), ['X']); assert.deepEqual(buttonsFor(controlsOf({ Y: 'none' }), 'c'), []);
});
test('a kind of controller is known by its maker and product numbers where the browser gives them', () => {
  assert.equal(padKey('Xbox Wireless Controller (STANDARD GAMEPAD Vendor: 045e Product: 0b13)'), '045e:0b13'); assert.equal(padKey('054c-09cc-Wireless Controller'), '054c:09cc');
  assert.equal(padKey('  Some   Pad '), 'some pad'); assert.equal(padKey(''), 'unknown'); assert.equal(padKey(undefined), 'unknown');
});
test('the dead zone grows from nothing at its edge', () => { assert.deepEqual(stick(0.1, 0.1, 0.18), [0, 0]); const [x] = stick(0.19, 0, 0.18); assert.ok(x > 0 && x < 0.03); assert.ok(near(stick(1, 0, 0.18)[0], 1)); });

// ---- 2. teaching
test('a controller numbered its own way, with triggers and a d-pad on axes, is taught and then reads true', () => {
  const t = teach(oddPad); assert.ok(t.done, 'the lesson came to its end'); assert.equal(t.asked, LESSON.length, 'each control was asked for once');
  proves(oddPad, t.map);
  assert.deepEqual(t.map.buttons.A, { button: 2 }); assert.deepEqual(t.map.buttons.LT, { axis: 3, from: -1, to: 1 }); assert.deepEqual(t.map.axes.ry, { axis: 5, sign: -1 }); assert.equal(t.map.buttons.Up.axis, 9);
  assert.ok(near(read(oddPad(hands({ RT: 0.5 })), t.map).RT, 0.5), 'a trigger half squeezed reads a half');
});
test('its d-pad, a hat, is right on the slant too', () => {
  const { map } = teach(oddPad); const ur = read(oddPad(hands({ Up: 1, Right: 1 })), map), dl = read(oddPad(hands({ Down: 1, Left: 1 })), map), ul = read(oddPad(hands({ Up: 1, Left: 1 })), map);
  assert.deepEqual([ur.Up, ur.Right, ur.Down, ur.Left], [1, 1, 0, 0]); assert.deepEqual([dl.Up, dl.Right, dl.Down, dl.Left], [0, 0, 1, 1]); assert.deepEqual([ul.Up, ul.Right, ul.Down, ul.Left], [1, 0, 0, 1]);
  const a = act(read(oddPad(hands({ Up: 1, Right: 1 })), map)); assert.ok(near(a.move[0], Math.SQRT1_2) && near(a.move[1], Math.SQRT1_2));
});
test('what will not keep still (a gyroscope on an axis, a button that flickers) is never taken for an answer', () => {
  let n = 0; const shaky = (h) => oddPad(h, { gyro: () => Math.sin(n++ * 1.7) * 0.9, flicker: () => (n % 3 === 0 ? 1 : 0) });
  const t = teach(shaky); assert.ok(t.done); proves(shaky, t.map); assert.ok(t.L.noisy.has('a6') && t.L.noisy.has('b12'), [...t.L.noisy].join(' '));
  for (const m of [...Object.values(t.map.buttons), ...Object.values(t.map.axes)]) assert.ok(m.axis !== 6 && m.button !== 12, JSON.stringify(m));
});
test('a control the controller does not have is passed over, and a wrong answer is put right', () => {
  const t = teach(oddPad, { absent: ['L3', 'R3'], wrong: { B: { press: 'Y' } } }); assert.ok(t.done); proves(oddPad, t.map, { absent: ['L3', 'R3'] });
  assert.equal(t.map.buttons.L3, undefined); assert.equal(read(oddPad(hands({ L3: 1 })), t.map).L3, 0); assert.deepEqual(t.map.buttons.B, { button: 1 }); assert.deepEqual(t.map.buttons.Y, { button: 0 });
});
test('a d-pad on two axes, and triggers that are buttons', () => {
  const t = teach(twoAxisPad); assert.ok(t.done); proves(twoAxisPad, t.map);
  assert.deepEqual(t.map.buttons.LT, { button: 6 }); assert.equal(t.map.buttons.Left.axis, 6); assert.equal(t.map.buttons.Up.axis, 7);
  const ur = read(twoAxisPad(hands({ Up: 1, Right: 1 })), t.map); assert.deepEqual([ur.Up, ur.Right, ur.Down, ur.Left], [1, 1, 0, 0]);
});
test('a controller the browser knows can be taught as well, and comes out as it went in', () => {
  const t = teach(standardPad); assert.ok(t.done); proves(standardPad, t.map);
  for (const k of BUTTONS) assert.deepEqual(t.map.buttons[k], { button: STANDARD[k] }, k); for (const k in AXES) assert.deepEqual(t.map.axes[k], { axis: AXES[k], sign: 1 }, k);
});
test('the learner says what it is waiting for, and what it has just heard', () => {
  const L = createLearner(); let r = L.feed(oddPad(hands())); assert.equal(r.ask[0], 'A'); assert.equal(r.phase, 'rest'); assert.equal(r.of, LESSON.length); assert.match(r.ask[2], /bottom one of the four/);
  for (let k = 0; k < 30; k++) r = L.feed(oddPad(hands())); assert.equal(r.phase, 'listen');
  r = L.feed(oddPad(hands({ A: 1 }))); assert.equal(r.heard, 'button 2'); r = L.feed(oddPad(hands())); assert.equal(r.ask[0], 'B'); assert.equal(r.n, 1);
});
test('hands that are not at rest when a control is asked for are waited for', () => {
  const L = createLearner(); let r; for (let k = 0; k < 60; k++) r = L.feed(oddPad(hands({ lx: Math.sin(k) * 0.8 }))); assert.equal(r.phase, 'rest', 'a stick being waggled is not rest');
  for (let k = 0; k < 30; k++) r = L.feed(oddPad(hands())); assert.equal(r.phase, 'listen'); assert.equal(L.noisy.has('a0'), false, 'and a waggled stick is not written off as noise');
});

// ---- 3. heard as raw bytes
test('a report becomes numbered buttons (its bits) and axes (its bytes, and each half of each byte)', () => {
  const r = fromReport(Uint8Array.from([0b00000101, 0x28, 255, 0])); assert.equal(r.buttons.length, 32); assert.deepEqual(r.buttons.slice(0, 4), [1, 0, 1, 0]); assert.equal(r.axes.length, 12);
  assert.ok(near(r.axes[2], 1) && near(r.axes[3], -1)); assert.ok(near(r.axes[4 + 1], 8 / 7.5 - 1) && near(r.axes[8 + 1], 2 / 7.5 - 1));
});
test('a controller heard only as bytes is taught the same way: bits are buttons, a half-byte is the d-pad, bytes are sticks and triggers', () => {
  counter = 0; const t = teach(reportPad, { learner: { report: true } }); assert.ok(t.done); proves(reportPad, t.map);
  assert.deepEqual(t.map.buttons.A, { button: 1 }); assert.deepEqual(t.map.buttons.L3, { button: 12 }); assert.equal(t.map.buttons.Up.axis, 9 + 1, 'the low half of the second byte'); assert.equal(t.map.axes.lx.axis, 2); assert.equal(t.map.buttons.LT.axis, 6);
  assert.ok(t.L.noisy.has('y8'), 'the counter was noticed'); assert.equal(t.map.report, true);
  const ur = read(reportPad(hands({ Up: 1, Right: 1 })), t.map); assert.deepEqual([ur.Up, ur.Right, ur.Down, ur.Left], [1, 1, 0, 0]);
  assert.ok(near(read(reportPad(hands({ LT: 0.5 })), t.map).LT, 0.5, 0.03));
});
test('sticks sent as sixteen bits: the fine byte, never still, is passed over and the coarse byte is the stick', () => {
  seed = 7; const t = teach(widePad, { learner: { report: true } }); assert.ok(t.done);
  assert.equal(t.map.axes.lx.axis, 1); assert.equal(t.map.axes.ly.axis, 3); assert.equal(t.map.axes.rx.axis, 5); assert.equal(t.map.axes.ry.axis, 7);
  for (const k of [0, 2, 4, 6]) assert.ok(t.L.noisy.has('y' + k), 'fine byte ' + k);
  const got = read(widePad(hands({ lx: 1, ry: -1, A: 1, Left: 1, R3: 1 })), t.map); assert.ok(got.lx > 0.97 && got.ry < -0.97 && got.A === 1 && got.Left === 1 && got.R3 === 1 && got.B === 0 && got.Up === 0, JSON.stringify(got));
});
test('the standard map is the standard layout, and cannot be changed by whoever is handed it', () => {
  assert.equal(STANDARD_MAP.buttons.Start.button, 9); assert.equal(STANDARD_MAP.axes.ry.axis, 3); assert.ok(Object.isFrozen(STANDARD_MAP)); assert.deepEqual(read(null), {});
});

for (const [name, fn] of tests) { try { await fn(); passed++; console.log('  ok ' + name); } catch (err) { console.log('  FAIL ' + name + '\n    ' + String(err.stack || err).split('\n').slice(0, 5).join('\n    ')); } }
console.log(`${passed} of ${tests.length} controller tests passed`); if (passed !== tests.length) process.exit(1);

// How late the sound comes, found by tapping with a click (engine/audio/latefind.js): the reckoning, and the finder itself with a sound and a picture that are faked.    node tests/latefind.test.mjs
import assert from 'node:assert/strict';
import { FIND, SPB, offsetOf, lateOf, createLateFinder } from '../engine/audio/latefind.js';
import { fitPlay } from '../studio/playset.js';
let passed = 0; const tests = [], test = (n, f) => tests.push([n, f]), near = (a, b, e = 1e-9) => assert.ok(Math.abs(a - b) <= e, `${a} is not ${b}`);
// a sound that is a clock and a list of what was asked of it
const sound = (o = {}) => { const S = { currentTime: 0, outputLatency: o.known ?? 0.02, state: o.state || 'running', clicks: [], closed: false, destination: {}, resume: () => Promise.resolve(), close() { S.closed = true; return Promise.resolve(); },
  createOscillator: () => { const osc = { type: '', frequency: { value: 0 }, connect() {}, start(t) { S.clicks.push([t, osc.frequency.value]); }, stop() {} }; return osc; }, createGain: () => ({ gain: { setValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect() {} }) }; return S; };
const rig = (o = {}) => { const R = { S: null, tick: null, told: [], clock: 0 }; R.F = createLateFinder({ Context: o.none ? null : function () { R.S = sound(o); return R.S; },  frame: (f) => f(), every: (f) => { R.tick = f; return () => { R.tick = null; }; }, now: () => R.clock, tell: (F) => R.told.push({ on: F.on, taps: F.taps, result: F.result }) });
  R.to = (t) => { R.S.currentTime = t; R.clock = t * 1000; R.tick?.(); }; R.tapAt = (k, after) => { R.to(R.start() + k * SPB + after); R.F.tap(); }; R.start = () => R.F.where().start; return R; };

test('a tap belongs to the click last heard, or to the one about to be heard where that is less than a quarter of a beat off; however late, it is still that click', () => {
  near(SPB, 0.75); const at = (s) => offsetOf(0.5 + 3 * SPB + s, 0.5); assert.equal(at(0.18).k, 3); near(at(0.18).off, 0.18); assert.equal(at(-0.05).k, 3); near(at(-0.05).off, -0.05); assert.equal(at(0.55).k, 3); near(at(0.55).off, 0.55); assert.equal(at(-0.2).k, 2); assert.ok(offsetOf(0.1, 0.5).k < 0, 'before the first click');
  assert.ok(FIND.most + 0.1 < SPB * (1 - FIND.early), 'the longest delay there can be, and a hand that is slow besides, still belong to their own click');
});
test('steady taps a fifth of a second behind are a fifth of a second; the first two find the click and do not count; one that goes astray changes nothing', () => {
  const r = lateOf([0.4, 0.33, 0.18, 0.2, 0.19, 0.21, 0.17, 0.55, 0.2, 0.19]); assert.equal(r.ok, true); assert.equal(r.late, 0.2); assert.equal(r.n, 8); assert.ok(r.spread < 0.02);
  assert.equal(lateOf([0, 0, 0.2, 0.2, 0.2, 0.2, 0.2, 0.2, 0.2, 0.2]).late, lateOf([0, 0, 0.2, 0.2, -0.15, 0.2, 0.2, 0.2, 0.2, 0.2]).late);
});
test('taps a little before the click, as hands do, are no delay at all; more than can be set is as much as can be set; and it is in hundredths', () => {
  assert.equal(lateOf([0, 0, -0.03, -0.02, -0.04, -0.03, -0.05, -0.03, -0.02, -0.04]).late, 0); assert.equal(lateOf([0, 0, 0.5, 0.52, 0.5, 0.49, 0.51, 0.5]).late, FIND.most); assert.equal(lateOf([0, 0, 0.123, 0.127, 0.124, 0.126, 0.125]).late, 0.13);
  assert.equal(fitPlay({ late: lateOf([0, 0, 0.5, 0.52, 0.5, 0.49, 0.51, 0.5]).late }).late, 0.4, 'what the setting holds');
});
test('taps that lie far apart from one another say nothing, and neither do too few: it is said which', () => {
  const far = lateOf([0, 0, 0.1, 0.3, 0.02, 0.25, 0.4, 0.15, 0.33]); assert.equal(far.ok, false); assert.equal(far.why, 'uneven'); assert.ok(far.spread > FIND.even); const few = lateOf([0.1, 0.1, 0.1, 0.1]); assert.equal(few.ok, false); assert.equal(few.why, 'few');
});
test('the finder: a click every beat, the first of four higher, laid down ahead of time; ten taps with what is heard, and it is found, less the delay the browser knows of; then the sound is let go', () => {
  const R = rig({ known: 0.02 }); assert.equal(R.F.start(), true); assert.equal(R.F.on, true); assert.equal(R.F.of, 10); const start = R.start(); near(start, 0.5); assert.ok(R.S.clicks.length <= 1, 'only what comes within half a second'); R.to(0.2); assert.equal(R.S.clicks.length, 1); near(R.S.clicks[0][0], start);
  R.to(start + 2 * SPB); assert.ok(R.S.clicks.length >= 3); near(R.S.clicks[1][0] - R.S.clicks[0][0], SPB); assert.ok(R.S.clicks[0][1] > R.S.clicks[1][1], 'the first of four is higher'); assert.equal(R.S.clicks[4]?.[1] ?? R.S.clicks[0][1], R.S.clicks[0][1]);
  for (let k = 2; k < 12; k++) { assert.equal(R.F.on, true); R.tapAt(k, 0.25); }      // (0.25 after it is played is 0.23 after it is heard, as the browser has it)
  assert.equal(R.F.on, false); assert.equal(R.F.taps, 10); assert.equal(R.F.result.ok, true); assert.equal(R.F.result.late, 0.23); assert.equal(R.S.closed, true); assert.equal(R.tick, null); assert.equal(R.F.where(), null);
  const last = R.told.at(-1); assert.equal(last.on, false); assert.equal(last.result.late, 0.23); assert.ok(R.told.some((t) => t.on && t.taps === 4));
});
test('two taps to one click are one; a tap before the first click is none; after it is over a tap does nothing', () => {
  const R = rig(); R.F.start(); R.to(0.2); R.F.tap(); assert.equal(R.F.taps, 0); R.tapAt(1, 0.1); R.tapAt(1, 0.3); assert.equal(R.F.taps, 1); R.F.stop(); assert.equal(R.F.on, false); assert.equal(R.F.result, null, 'put away, nothing was found and nothing is said'); R.F.tap(); assert.equal(R.F.taps, 1);
});
test('nobody taps: the clicks run out and it says so. Seven taps and no more: what there is, is used', () => {
  const R = rig(); R.F.start(); for (let t = 0; t < FIND.clicks * SPB + 2 && R.F.on; t += 0.3) R.to(t); assert.equal(R.F.on, false); assert.deepEqual(R.F.result, { ok: false, why: 'quiet' }); assert.equal(R.S.clicks.length, FIND.clicks); assert.equal(R.S.closed, true);
  const Q = rig(); Q.F.start(); for (let k = 3; k < 10; k++) Q.tapAt(k, 0.1); for (let t = 10 * SPB; t < FIND.clicks * SPB + 2 && Q.F.on; t += 0.3) Q.to(t); assert.equal(Q.F.on, false); assert.equal(Q.F.result.ok, true); assert.equal(Q.F.result.late, 0.08); assert.equal(Q.F.result.n, 5);
});
test('a sound that will not start is given three seconds, then it says so; and where there is no sound to be made at all, at once', () => {
  const R = rig({ state: 'suspended' }); assert.equal(R.F.start(), true); R.clock = 2000; R.tick(); assert.equal(R.F.on, true); R.clock = 3200; R.tick(); assert.equal(R.F.on, false); assert.deepEqual(R.F.result, { ok: false, why: 'silent' });
  const N = rig({ none: true }); assert.equal(N.F.start(), false); assert.equal(N.F.on, false); assert.deepEqual(N.F.result, { ok: false, why: 'silent' });
});
test('begun again, it begins from nothing: a new sound, no taps, nothing found yet', () => {
  const R = rig(); R.F.start(); const first = R.S; R.tapAt(2, 0.1); R.F.start(); assert.notEqual(R.S, first); assert.equal(first.closed, true); assert.equal(R.F.taps, 0); assert.equal(R.F.result, null); assert.equal(R.F.on, true);
});
for (const [n, f] of tests) { try { await f(); passed++; console.log('ok  ', n); } catch (e) { console.log('FAIL', n, '\n    ', String(e?.stack || e).split('\n').slice(0, 4).join('\n     ')); } }
console.log(`${passed} of ${tests.length} passed`); process.exit(passed === tests.length ? 0 : 1);

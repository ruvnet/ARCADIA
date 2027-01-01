// The governor (engine/render/governor.js) against made-up machines. No machine here has a graphics card, so the decisions are
// tested the only way they can be: a machine is a rule for how long a frame takes at a given tier and number of pixels, the
// governor is fed those times for a minute, and what it settled on is looked at.
//   node tests/governor.test.mjs
import assert from 'node:assert/strict';
import { createGovernor } from '../engine/render/governor.js';

let passed = 0; const tests = [];
const test = (name, fn) => tests.push([name, fn]);

// How much each tier costs, relative to low: its share of the work on corners (the pre-pass draws everything twice) and on pixels.
const CORNERS = { low: 1, medium: 2, high: 2, ultra: 2 }, PIXELS = { low: 1, medium: 1.6, high: 2.6, ultra: 3.4 };
// A machine with a card: `fixed` ms a frame whatever is drawn, `corners` ms of work on corners at low, `pixels` ms on pixels at low
// and full size, shown on a screen that refreshes every `screen` ms (a frame that misses a refresh waits for the next).
const card = (m) => (g) => { const work = m.fixed + m.corners * CORNERS[g.tier] + m.pixels * PIXELS[g.tier] * (g.cap / g.max) ** 2; return Math.max(1, Math.ceil(work / m.screen - 1e-9)) * m.screen / 1000; };
// A processor: `fixed` ms of corners and script, `pixels` ms to fill 150,000 pixels.
const processor = (m) => (g) => (m.fixed + m.pixels * (g.w / g.n) * (g.h / g.n) / 150000) / 1000;
// Run for `seconds`; what the governor asked for on the way is kept. `on` can change the machine part way (a hitch, a second load).
function run(g, machine, seconds, on) {
  const said = []; let t = 0;
  while (t < seconds) { let dt = machine(g); if (on) dt = on(t, dt) ?? dt; t += dt; const did = g.feed(dt); if (did) { said.push({ at: +t.toFixed(1), ...did }); } g.ratio(); }
  return said;
}
const desktop = (o = {}) => { const g = createGovernor({ dpr: 1, auto: true, tier: 'medium', webgpu: true, ...o }); g.size(1280, 800); return g; };

test('a desktop with room to spare is tried at high after eight quiet seconds, and stays there', () => {
  const g = desktop(), said = run(g, card({ fixed: 1, corners: 1, pixels: 2, screen: 16.67 }), 40);
  assert.deepEqual(said.map((d) => d.tier + ':' + d.why), ['high:room']); assert.ok(said[0].at >= 8 && said[0].at < 12, 'at ' + said[0].at);
  assert.equal(g.tier, 'high'); assert.equal(g.cap, 1);
});
test('a laptop that medium suits and high does not: tried once, taken back, never tried again', () => {
  const g = desktop(), said = run(g, card({ fixed: 1, corners: 2, pixels: 6, screen: 16.67 }), 90);      // medium: 14.6 ms; high: 20.6 ms, which misses every other refresh
  assert.deepEqual(said.map((d) => d.tier + ':' + d.why), ['high:room', 'medium:back']);
  assert.equal(g.tier, 'medium'); assert.equal(g.cap, 1, 'the trial costs no pixels');
});
test('a tier chosen by hand is never changed, only the pixels are', () => {
  const g = desktop({ auto: false, tier: 'high' }), said = run(g, card({ fixed: 1, corners: 2, pixels: 14, screen: 16.67 }), 60);      // high at full size: 41 ms
  assert.equal(said.length, 0); assert.equal(g.tier, 'high'); assert.ok(g.cap < 1 && g.cap >= 0.7, 'cap ' + g.cap);
});
test('a card bound by pixels gives up pixels and holds the pace with what is left', () => {
  const g = desktop(), m = card({ fixed: 1, corners: 1, pixels: 16, screen: 16.67 }), said = run(g, m, 60);      // medium at full size: 28.6 ms; at 70% of a side: 15.5 ms
  assert.equal(g.tier, 'medium'); assert.ok(g.cap < 0.85 && g.cap >= 0.7, 'cap ' + g.cap); assert.ok(m(g) <= 0.0167 + 1e-6, 'a frame now takes ' + m(g));
  assert.equal(said.length, 0);
});
test('when pixels are not enough a tier goes, and is kept because it bought something', () => {
  const g = desktop(), m = card({ fixed: 1, corners: 5, pixels: 22, screen: 8.33 }), said = run(g, m, 120);      // a 120 Hz screen; medium: 46 ms at full size, 28 ms at 70%; low at 70%: 17 ms
  assert.deepEqual(said.map((d) => d.tier + ':' + d.why), ['low:slow']); assert.equal(g.tier, 'low'); assert.ok(g.cap <= 0.9, 'cap ' + g.cap); assert.ok(m(g) <= 0.025, 'a frame now takes ' + m(g));
});
test('a tier that buys nothing is given back: thirty frames a second with the picture whole beats thirty without it', () => {
  const g = desktop(), m = card({ fixed: 2, corners: 9, pixels: 16, screen: 16.67 }), said = run(g, m, 120);      // medium: 50 ms at full size, 33 ms from 71% down; low never reaches 16.7 ms either
  assert.deepEqual(said.map((d) => d.tier + ':' + d.why), ['low:slow', 'medium:pace']); assert.equal(g.tier, 'medium'); assert.equal(g.paced, true);
  assert.ok(g.cap >= 0.7 && g.cap < 0.72, 'the pixels that bought the step from 50 ms to 33 ms stay given up, and no more than those: cap ' + g.cap); assert.ok(Math.abs(m(g) - 0.03334) < 1e-4, 'a frame takes ' + m(g));
  assert.equal(run(g, m, 600).length, 0, 'and the tier is left alone after that, for ten minutes of trying for pixels');
  assert.ok(g.cap >= 0.7 && g.cap < 0.85, 'cap ' + g.cap);
});
test('a browser held to thirty frames a second is not a slow card: nothing is given up for good', () => {
  const g = desktop(), m = card({ fixed: 1, corners: 1, pixels: 2, screen: 33.33 }), said = run(g, m, 90);
  assert.equal(g.tier, 'medium'); assert.equal(g.cap, 1); assert.equal(g.paced, true);
  assert.deepEqual(said.map((d) => d.tier + ':' + d.why), ['low:slow', 'medium:pace'], 'a tier is given up once to see, and given back');
  const after = run(g, m, 60); assert.equal(after.length, 0, 'and it is left alone after that');
});
test('a card that is slow because of its corners, not its pixels: the pixels come back, a tier goes and is kept', () => {
  const g = desktop(), m = card({ fixed: 2, corners: 13, pixels: 1, screen: 16.67 }), said = run(g, m, 90);      // medium: 29.6 ms whatever the size (33 on the screen); low: 16 ms
  assert.equal(g.cap, 1, 'pixels bought nothing and were given back');
  assert.deepEqual(said.map((d) => d.tier + ':' + d.why), ['low:slow']); assert.equal(g.tier, 'low'); assert.ok(m(g) <= 0.0167 + 1e-6);
});
test('a phone (already at low) on which pixels buy nothing keeps its pixels', () => {
  const g = createGovernor({ dpr: 1.5, auto: true, tier: 'low', low: true }); g.size(390, 844);
  const said = run(g, card({ fixed: 4, corners: 22, pixels: 1.5, screen: 16.67 }), 60);
  assert.equal(said.length, 0); assert.equal(g.cap, 1.5); assert.equal(g.tier, 'low'); assert.equal(g.paced, true);
});
test('a phone bound by pixels gives them up, and takes them back when the load goes', () => {
  const g = createGovernor({ dpr: 1.5, auto: true, tier: 'low', low: true }); g.size(390, 844);
  let heavy = true; const m = (gg) => card({ fixed: 2, corners: 3, pixels: heavy ? 19 : 4, screen: 16.67 })(gg);
  run(g, m, 40); const low = g.cap; assert.ok(low < 1.3 && low >= 0.7, 'cap ' + low);
  heavy = false; run(g, m, 180); assert.equal(+g.cap.toFixed(3), 1.5, `cap ${low} -> ${g.cap}`);
});
test('one long hitch changes nothing', () => {
  const g = desktop({ auto: false }), said = run(g, card({ fixed: 1, corners: 1, pixels: 2, screen: 16.67 }), 30, (t, dt) => (t > 10 && t < 10.02 ? 0.4 : dt));
  assert.equal(said.length, 0); assert.equal(g.cap, 1);
});
test('a phone is never tried at high, nor is WebGL 2, nor a tier that was asked for', () => {
  for (const o of [{ low: true, tier: 'low' }, { webgpu: false, tier: 'low' }, { auto: false }, { tier: 'low' }]) {
    const g = createGovernor({ dpr: 1, auto: true, tier: 'medium', webgpu: true, ...o }); g.size(1280, 800);
    const said = run(g, card({ fixed: 1, corners: 0.5, pixels: 1, screen: 16.67 }), 40); assert.equal(said.length, 0, JSON.stringify(o)); assert.equal(g.tier, o.tier || 'medium');
  }
});

// --- a processor
const soft = (w = 1280, h = 800, o = {}) => { const g = createGovernor({ soft: true, ...o }); g.size(w, h); return g; };
test('a processor is given whole pixels: about 150,000 of them to begin with, whatever the window', () => {
  for (const [w, h, n] of [[1280, 800, 3], [1920, 1080, 4], [390, 844, 2], [3840, 2160, 8], [640, 360, 2], [320, 200, 1]]) { const g = soft(w, h); assert.equal(g.n, n, `${w}x${h}`); assert.equal(g.ratio(), 1 / n); }
});
test('a yard on two cores holds its first size: a frame is on time, and a finer one would not be', () => {
  const g = soft(), m = processor({ fixed: 30, pixels: 25 }); run(g, m, 60);      // 49 ms at n=3; 86 ms at n=2
  assert.equal(g.n, 3); assert.ok(m(g) < 1 / 15);
});
test('a heavy place whose time is mostly corners: one size coarser is tried, buys too little, is taken back and not tried again', () => {
  const g = soft(), m = processor({ fixed: 62, pixels: 30 }); const before = m(g); run(g, m, 60);      // 85 ms at n=3, 75 ms at n=4: an eighth, not a fifth
  assert.equal(g.n, 3); assert.equal(g.most, 3); assert.equal(m(g), before);
});
test('a place bound by pixels goes coarser until it is on time', () => {
  const g = soft(), m = processor({ fixed: 12, pixels: 90 }); run(g, m, 60);      // 80 ms at n=3, 50 ms at n=4
  assert.equal(g.n, 4); assert.ok(m(g) < 1 / 15);
});
test('a processor with cores to spare works its way to finer pixels, down to every one', () => {
  const g = soft(), m = processor({ fixed: 3, pixels: 1.2 }); run(g, m, 120);
  assert.equal(g.n, 1);
});
test('it never goes below 30,000 pixels however slow the machine', () => {
  const g = soft(640, 360), m = processor({ fixed: 20, pixels: 400 }); run(g, m, 120);
  assert.ok((g.w / g.n) * (g.h / g.n) >= 30000, `${g.w / g.n} by ${g.h / g.n}`);
});
test('while the picture is still, or a size is held for measuring, nothing is decided', () => {
  const g = soft(); g.still = true; run(g, processor({ fixed: 300, pixels: 600 }), 30); assert.equal(g.n, 3); assert.equal(g.ratio(), 1, 'a still picture is drawn with every pixel');
  g.fine = 2; assert.equal(g.ratio(), 1 / 2, 'or with the finest size it can manage in most of a second');
  g.still = false; g.hold = 0.25; run(g, processor({ fixed: 300, pixels: 600 }), 30); assert.equal(g.n, 3); assert.equal(g.ratio(), 0.25);
});
test('a window that changes size starts again from what fits it', () => {
  const g = soft(); run(g, processor({ fixed: 12, pixels: 90 }), 30); assert.equal(g.n, 4); g.size(640, 400); assert.equal(g.n, 2); assert.equal(g.most, 8);
});
test('frames in which something is being built (a tenth of them, six times as long) do not make the picture coarser', () => {
  const g = soft(), m = processor({ fixed: 30, pixels: 25 }); let i = 0; run(g, (gg) => (++i % 10 === 0 ? 0.3 : m(gg)), 90);
  assert.equal(g.n, 3);
});
test('nor does a slow few seconds at the start, while everything arrives', () => {
  const g = soft(), m = processor({ fixed: 30, pixels: 25 }); let t = 0; run(g, (gg) => { const dt = t < 1.5 ? 0.25 : m(gg); t += dt; return dt; }, 60);
  assert.equal(g.n, 3, 'one slow window is not enough to step');
});
test('a finer size is taken when what was measured says it will fit, and is then held: no going back and forth', () => {
  const g = soft(), m = processor({ fixed: 14, pixels: 20 }); const sizes = []; let last = 0;
  run(g, (gg) => { if (gg.n !== last) { sizes.push(gg.n); last = gg.n; } return m(gg); }, 180);      // 29 ms at n=3, 48 ms at n=2, 134 ms at n=1
  assert.deepEqual(sizes, [3, 2]); assert.ok(g.model.learned && Math.abs(g.model.fixed - 0.014) < 0.002, JSON.stringify(g.model));
});
test('a finer size that proves too much is given up again, once', () => {
  const g = soft(); let heavy = false; const m = (gg) => processor(heavy ? { fixed: 30, pixels: 30 } : { fixed: 14, pixels: 20 })(gg); const sizes = []; let last = 0, t = 0;
  run(g, (gg) => { if (gg.n !== last) { sizes.push(gg.n); last = gg.n; } const dt = m(gg); t += dt; if (t > 40) heavy = true; return dt; }, 200);      // at n=2 the heavier load costs 81 ms; at n=3, 53 ms
  assert.deepEqual(sizes, [3, 2, 3]);
});
test('another world starts again from the size that fits the window, with nothing held over', () => {
  const g = soft(); run(g, processor({ fixed: 62, pixels: 30 }), 60); assert.equal(g.most, 3); g.n = 3; g.fresh(); assert.equal(g.most, 8); assert.equal(g.n, 3); assert.equal(g.model.learned, false);
  run(g, processor({ fixed: 12, pixels: 90 }), 60); assert.equal(g.n, 4, 'the next world may go coarser though the last could not');
});
test('a pixel size asked for in the address is the one used to begin with', () => { const g = soft(390, 844, { size: 1 }); assert.equal(g.n, 1); assert.equal(g.ratio(), 1); });

for (const [name, fn] of tests) { try { await fn(); passed++; console.log('  ok ' + name); } catch (err) { console.log('  FAIL ' + name + '\n    ' + String(err.stack || err).split('\n').slice(0, 5).join('\n    ')); } }
console.log(`${passed} of ${tests.length} governor tests passed`); if (passed !== tests.length) process.exit(1);

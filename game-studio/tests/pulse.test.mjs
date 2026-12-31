// Pulse Studio in the Sound section: the parts that are not the page (studio/pulse.js). The shapes used here are the ones
// pulse.ruv.io's public endpoint really answered with on 27 Dec 2026 (one search, four plans; nothing was made or charged).
//   node tests/pulse.test.mjs
import assert from 'node:assert/strict';
import { direction, safeUrl, songWords, pulseError, localPlan, PULSE } from '../studio/pulse.js';
import { STYLES } from '../engine/audio/music.js';
import fs from 'node:fs';
import { catalog } from '../engine/world.js';
import { TEMPLATES } from '../games/index.js';
const cat = catalog(JSON.parse(fs.readFileSync(new URL('../assets/manifest.json', import.meta.url), 'utf8')));

let n = 0; const test = async (name, fn) => { try { await fn(); n++; console.log('ok  ', name); } catch (e) { console.log('FAIL', name, '\n    ', e.message); process.exitCode = 1; } };
const OWN = { id: 'pulse:moonlight', title: 'Moonlight Sonata', artist: 'Beethoven', bpm: 58, bars: 10, genre: 'Classical', provider: 'pulse', url: 'https://pulse.ruv.io/music.html?song=pulse%3Amoonlight&profile=hybrid', rights: 'Classic arrangement from the credited Pulse Songbook scores.' };
const OUTSIDE = { id: 'bitmidi:21743', title: 'canon-3', provider: 'bitmidi', url: 'https://bitmidi.com/canon-3-mid', rights: 'Rights unverified. Check the composition and arrangement before sharing or commercial use.' };

await test('the direction says what the world is, in Pulse\u2019s limit, and asks for a loop without singing', () => {
  const doc = { meta: { name: 'Kawabe' }, settings: { game: { title: 'Kawabe hamlet', brief: 'Find the miller\u2019s lost charm' }, sound: { music: 'village', air: 'water' } } };
  const d = direction(doc, STYLES);
  assert.match(d, /called \u201cKawabe hamlet\u201d/); assert.match(d, /Find the miller\u2019s lost charm\./); assert.match(d, /Mood: village, about 84 beats a minute, with koto, flute, taiko drums, wood block\./);
  assert.match(d, /The place: beside water\./); assert.match(d, /no singing/i); assert.match(d, /loop/); assert.ok(d.length <= 700);
});
await test('a world that says little still gets a direction, and a long one is cut to 700', () => {
  assert.equal(direction({}, STYLES), 'Background music for a game. Instrumental, no singing. It must loop without a seam.');
  assert.equal(direction(null), 'Background music for a game. Instrumental, no singing. It must loop without a seam.');
  const long = direction({ settings: { game: { title: 'x'.repeat(500), brief: 'y '.repeat(900) }, sound: { music: 'calm', air: 'none' } } }, STYLES);
  assert.ok(long.length <= 700, String(long.length)); assert.ok(!/The place/.test(long));
});
await test('every template gets a direction that fits', async () => {
  for (const t of TEMPLATES) { const doc = t.make(cat), d = direction(doc, STYLES); assert.ok(d.length > 60 && d.length <= 700, t.id + ' ' + d.length); assert.ok(!/undefined|null|\[object/.test(d), t.id + ': ' + d); }
});
await test('only https addresses are links, and Pulse\u2019s own link must be on Pulse', () => {
  assert.equal(safeUrl('https://pulse.ruv.io/pro.html?studio=1&copilot=1#pulse=%7B%22mode%22%3A%22local%22%7D', [PULSE]), 'https://pulse.ruv.io/pro.html?studio=1&copilot=1#pulse=%7B%22mode%22%3A%22local%22%7D');
  for (const bad of ['javascript:alert(1)', 'http://pulse.ruv.io/x', 'data:text/html,hi', '//pulse.ruv.io/x', 'pulse.ruv.io', '', null, undefined, {}, 'https://user:pw@pulse.ruv.io/']) assert.equal(safeUrl(bad, [PULSE]), '', String(bad));
  assert.equal(safeUrl('https://pulse.ruv.io.evil.example/x', [PULSE]), ''); assert.equal(safeUrl('https://evil.example/pulse.ruv.io', [PULSE]), '');
  assert.equal(safeUrl('https://bitmidi.com/canon-3-mid'), 'https://bitmidi.com/canon-3-mid');
});
await test('a song of Pulse\u2019s own and one from outside are each told apart and worded', () => {
  const a = songWords(OWN), b = songWords(OUTSIDE);
  assert.deepEqual(a, { title: 'Moonlight Sonata', by: 'Beethoven \u00b7 Classical \u00b7 58 bpm \u00b7 Pulse', rights: OWN.rights, url: OWN.url, host: 'pulse.ruv.io', own: true });
  assert.deepEqual(b, { title: 'canon-3', by: 'bitmidi.com', rights: OUTSIDE.rights, url: OUTSIDE.url, host: 'bitmidi.com', own: false });
});
await test('a song that claims to be Pulse\u2019s from elsewhere is not marked as Pulse\u2019s, and one with a bad address has none', () => {
  const fake = songWords({ ...OWN, url: 'https://elsewhere.example/moonlight' }); assert.equal(fake.own, false); assert.match(fake.by, /elsewhere\.example$/);
  const none = songWords({ title: '<img src=x onerror=1>', provider: 'bitmidi', url: 'javascript:alert(1)', rights: 'x'.repeat(900) });
  assert.equal(none.url, ''); assert.equal(none.title, '<img src=x onerror=1>'); assert.ok(none.rights.length <= 200);       // (the title is only ever put on the page as text)
  assert.deepEqual(songWords(null), { title: 'Untitled', by: '', rights: '', url: '', host: '', own: false });
});
await test('what went wrong is said in plain words, and what Pulse itself says is passed on as text', () => {
  assert.match(pulseError({ status: 401, code: 'not_signed_in' }), /^Sign in under World, Cloud/);
  assert.equal(pulseError({ status: 503, code: 'pulse_not_configured' }), 'This server is not set up to reach Pulse.');
  assert.equal(pulseError({ status: 502, code: 'pulse_unreachable' }), 'Pulse could not be reached. Try again in a moment.');
  assert.equal(pulseError({ status: 502, code: 'pulse_tool_error', message: 'Choose Song Lab for local arrangement options.' }), 'Pulse says: Choose Song Lab for local arrangement options.');
  assert.match(pulseError({ status: 429, code: 'rate_limited' }), /Try again in a minute/); assert.equal(pulseError(new TypeError('fetch failed')), 'The server could not be reached.');
  assert.equal(pulseError({ status: 502, code: 'pulse_error' }), 'Pulse could not answer that just now.');
});
await test('with no server the page forms the link itself, exactly as Pulse\u2019s own tool answered for the same arguments, and refuses what Pulse refuses', () => {
  // (what pulse.ruv.io/api/mcp answered on 28 Dec 2026, word for word, for each shape the studio sends)
  const ASKED = [
    [{ mode: 'lab', prompt: 'A calm sea at first light, slow and open', style: 'cinematic', bars: 16 }, 'https://pulse.ruv.io/pro.html?studio=1&copilot=1#pulse=%7B%22mode%22%3A%22lab%22%2C%22prompt%22%3A%22A%20calm%20sea%20at%20first%20light%2C%20slow%20and%20open%22%2C%22style%22%3A%22cinematic%22%2C%22bars%22%3A16%7D'],
    [{ mode: 'local', prompt: 'A calm sea at first light' }, 'https://pulse.ruv.io/pro.html?studio=1&copilot=1#pulse=%7B%22mode%22%3A%22local%22%2C%22prompt%22%3A%22A%20calm%20sea%20at%20first%20light%22%7D'],
    [{ mode: 'cloud', prompt: 'A calm sea at first light', seconds: 60 }, 'https://pulse.ruv.io/pro.html?studio=1&copilot=1#pulse=%7B%22mode%22%3A%22cloud%22%2C%22prompt%22%3A%22A%20calm%20sea%20at%20first%20light%22%2C%22seconds%22%3A60%7D'],
    [{ mode: 'lab', prompt: 'A calm sea', style: 'acoustic', curve: 'Rise', bars: 32 }, 'https://pulse.ruv.io/pro.html?studio=1&copilot=1#pulse=%7B%22mode%22%3A%22lab%22%2C%22prompt%22%3A%22A%20calm%20sea%22%2C%22style%22%3A%22acoustic%22%2C%22curve%22%3A%22Rise%22%2C%22bars%22%3A32%7D'],
    [{ mode: 'lab', panel: 'hum' }, 'https://pulse.ruv.io/pro.html?studio=1&copilot=1#pulse=%7B%22mode%22%3A%22lab%22%2C%22panel%22%3A%22hum%22%7D']];
  for (const [args, url] of ASKED) { const r = localPlan(args); assert.equal(r.url, url, JSON.stringify(args)); assert.equal(r.credits, 0); assert.equal(r.local, true); assert.equal(safeUrl(r.url, [PULSE]), r.url); }
  const no = (args, code) => assert.throws(() => localPlan(args), (e) => e.code === code, JSON.stringify(args));
  no({ mode: 'local' }, 'pulse_tool_error'); no({ mode: 'lab' }, 'pulse_tool_error'); no({ mode: 'sing', prompt: 'x' }, 'invalid_parameter'); no({ mode: 'lab', prompt: 'x', style: 'polka' }, 'invalid_parameter'); no({ mode: 'lab', prompt: 'x', bars: 0 }, 'invalid_parameter'); no({ mode: 'cloud', prompt: 'x', seconds: 10 }, 'invalid_parameter'); no({ mode: 'local', prompt: 'x'.repeat(701) }, 'invalid_parameter'); no(null, 'invalid_parameter');
  assert.match(pulseError((() => { try { localPlan({ mode: 'local' }); } catch (e) { return e; } })()), /Pulse says: Enter a musical direction/);
  // (what a mode has no place for is left out, as Pulse's tool would refuse it: a style or a length belong to Song Lab only)
  assert.equal(localPlan({ mode: 'local', prompt: 'x', style: 'house', bars: 8 }).url, 'https://pulse.ruv.io/pro.html?studio=1&copilot=1#pulse=%7B%22mode%22%3A%22local%22%2C%22prompt%22%3A%22x%22%7D');
  // (words that could break an address are carried whole)
  const odd = localPlan({ mode: 'local', prompt: 'A “quoted” tune & 100% more #sharp/flat? + é' }), back = JSON.parse(decodeURIComponent(new URL(odd.url).hash.slice('#pulse='.length))); assert.equal(back.prompt, 'A “quoted” tune & 100% more #sharp/flat? + é'); assert.equal(new URL(odd.url).search, '?studio=1&copilot=1');
});
await test('a world whose music is a score says so: its tempo, its length and who plays, and asks that the tempo be kept', () => {
  const doc = { meta: { name: 'Glass reef' }, settings: { game: {}, sound: { music: 'score', air: 'water' } }, score: { format: 'arcadia.score/1', name: 'Reef', bpm: 126.4, sig: [4, 4], bars: 8, parts: [{ name: 'A', voice: 'pluck', gain: 1, notes: [] }, { name: 'B', voice: 'bass', gain: 1, notes: [] }, { name: 'C', voice: 'pluck', gain: 1, notes: [] }] } };
  const d = direction(doc, STYLES); assert.match(d, /a tune at 126 beats a minute in 4\/4, 8 bars long, for plucked strings, bass: keep that tempo/); assert.ok(!/Mood:/.test(d)); assert.ok(d.length <= 700);
  assert.ok(!/a tune at/.test(direction({ settings: { sound: { music: 'score' } } }, STYLES)), 'a world that asks for a score it does not have says nothing of one');
});
console.log(`${n} of 9 Pulse tests passed`);

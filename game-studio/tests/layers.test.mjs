// Parts of the music that come and go with the game (engine/play/layers.js, engine/audio/midi.js, music.js): what a part may say, what holds when, a real game played with no page, and the
// mixer with a sound that is faked.    node tests/layers.test.mjs
import assert from 'node:assert/strict'; import fs from 'node:fs';
import { checkScore, WHEN, layered, barOf, writeMidi, readMidi, scoreOf } from '../engine/audio/midi.js'; import { WHEN_SAID, holds, createLayers, RUN } from '../engine/play/layers.js'; import { createMusic } from '../engine/audio/music.js';
import { festivalWorld, festivalScore } from '../games/festival/world.js'; import { catalog, createStore } from '../engine/world.js'; import { playHeadless } from '../engine/play/headless.js'; import { drummerBot } from '../tools/bots.mjs';
const manifest = JSON.parse(fs.readFileSync(new URL('../assets/manifest.json', import.meta.url), 'utf8')), cat = catalog(manifest); let passed = 0; const tests = [], test = (n, f) => tests.push([n, f]);
const playing = (more = {}) => ({ status: 'playing', score: 0, target: 0, left: null, lives: null, hp: null, maxHp: null, remaining: null, lap: null, quest: null, foe: null, ring: null, turns: null, ...more });

test('a part may say when it plays: one of six words, each with a name in the inspector. "always" is the same as saying nothing, and a word that is not known is left off', () => {
  assert.deepEqual(WHEN, ['always', 'danger', 'calm', 'streak', 'low', 'last']); for (const w of WHEN) assert.ok(WHEN_SAID[w], w); assert.equal(Object.keys(WHEN_SAID).length, WHEN.length);
  const s = festivalScore(); assert.equal(s.parts[2].name, 'Small bell'); assert.equal(s.parts[2].when, 'streak'); assert.equal(layered(s), true); s.parts[0].when = 'always'; s.parts[1].when = 'sometimes'; s.parts[3].when = 'low';
  const c = checkScore(s); assert.deepEqual(c.problems, []); assert.deepEqual(c.score.parts.map((p) => p.when), [undefined, undefined, 'streak', 'low', undefined]); assert.equal('when' in c.score.parts[0], false);
  const plain = { ...s, parts: s.parts.map(({ when, ...p }) => p) }; assert.equal(layered(checkScore(plain).score), false); assert.equal(layered(null), false);
});
test('each note of a bar says which part it is of, so that a part can be opened and closed by itself', () => {
  const s = checkScore(festivalScore()).score, bar = barOf(s, 0); assert.ok(bar.length > 4); assert.ok(bar.every((e) => Number.isInteger(e.part) && s.parts[e.part])); assert.ok(bar.some((e) => e.part === 0) && bar.some((e) => e.part === 1));
  for (const e of bar) assert.equal(e.voice === 'taiko' || e.voice === 'wood' ? 'drums' : e.voice, s.parts[e.part].voice);
});
test('in the world it is one field of a part, set by a command and undone by one; "always" takes it off again; any other word is refused and nothing is changed', () => {
  const st = createStore(festivalWorld(cat), cat); assert.equal(st.doc.score.parts[2].when, 'streak'); st.apply([{ op: 'set', id: 'world', path: 'score.parts.3.when', value: 'danger' }], { label: 'When a part plays' }); assert.equal(st.doc.score.parts[3].when, 'danger');
  st.apply([{ op: 'set', id: 'world', path: 'score.parts.2.when', value: 'always' }]); assert.equal('when' in st.doc.score.parts[2], false); st.undo(); assert.equal(st.doc.score.parts[2].when, 'streak'); st.undo(); assert.equal(st.doc.score.parts[3].when, undefined);
  assert.throws(() => st.apply([{ op: 'set', id: 'world', path: 'score.parts.1.when', value: 'whenever' }]), /a part plays: always, danger, calm, streak, low, last/); assert.equal(st.doc.score.parts[1].when, undefined);
});
test('a MIDI file has no word for it: written out and read back, every part plays all the time', () => {
  const s = checkScore(festivalScore()).score, back = scoreOf(readMidi(writeMidi(s))).score; assert.equal(back.parts.length, s.parts.length); assert.equal(layered(back), false);
});
test('what holds when: before a game begins and after it is over, only what always plays', () => {
  for (const status of ['ready', 'won', 'lost']) for (const w of WHEN) assert.equal(holds(w, { ...playing({ foe: { name: 'x' }, taps: { combo: 50, total: 10, done: 10 } }), status }), w === 'always', `${w} when ${status}`);
  assert.equal(holds('always', playing()), true); assert.equal(holds(undefined, playing()), true);
});
test('danger is somebody to fight before them, a fight in turns, or the ring closed past them; calm is none of the three', () => {
  assert.equal(holds('danger', playing()), false); assert.equal(holds('calm', playing()), true);
  for (const more of [{ foe: { name: 'Oni', hp: 3 } }, { turns: { on: true } }, { ring: { out: true } }]) { assert.equal(holds('danger', playing(more)), true, JSON.stringify(more)); assert.equal(holds('calm', playing(more)), false); }
  assert.equal(holds('danger', playing({ ring: { out: false }, turns: { on: false } })), false);
});
test('a run is ten notes in a row in a song, the same ten the track says aloud; on a wave it is being stoked; elsewhere there is none', () => {
  assert.equal(RUN, 10); assert.equal(holds('streak', playing({ taps: { combo: 9 } })), false); assert.equal(holds('streak', playing({ taps: { combo: 10 } })), true); assert.equal(holds('streak', playing({ surf: { fire: 0 } })), false); assert.equal(holds('streak', playing({ surf: { fire: 2.5 } })), true); assert.equal(holds('streak', playing()), false);
});
test('little is left: a third of their health or less; where only lives are counted, the last one; where neither, never', () => {
  assert.equal(holds('low', playing({ hp: 2, maxHp: 3 })), false); assert.equal(holds('low', playing({ hp: 1, maxHp: 3 })), true); assert.equal(holds('low', playing({ hp: 3, maxHp: 10 })), true); assert.equal(holds('low', playing({ hp: 4, maxHp: 10 })), false);
  assert.equal(holds('low', playing({ lives: 2 })), false); assert.equal(holds('low', playing({ lives: 1 })), true); assert.equal(holds('low', playing({ hp: 3, maxHp: 3, lives: 1 })), false, 'health is asked first'); assert.equal(holds('low', playing()), false);
});
test('towards the end: the last quarter of a song, the last step of a story, the last lap, the last quarter of the time, three quarters of what is to be had, one left to clear', () => {
  assert.equal(holds('last', playing({ taps: { total: 100, done: 74 } })), false); assert.equal(holds('last', playing({ taps: { total: 100, done: 75 } })), true); assert.equal(holds('last', playing({ taps: { total: 0, done: 0 } })), false);
  assert.equal(holds('last', playing({ quest: { n: 16, of: 17 } })), false); assert.equal(holds('last', playing({ quest: { n: 17, of: 17 } })), true); assert.equal(holds('last', playing({ quest: { n: 1, of: 1 } })), false, 'a story of one step has no end to come towards');
  assert.equal(holds('last', playing({ lap: [2, 3, 0, 4] })), false); assert.equal(holds('last', playing({ lap: [3, 3, 0, 4] })), true);
  assert.equal(holds('last', playing({ left: 31 }), { limit: 120 }), false); assert.equal(holds('last', playing({ left: 30 }), { limit: 120 }), true); assert.equal(holds('last', playing({ left: 5 })), false, 'no limit known');
  assert.equal(holds('last', playing({ score: 7, target: 10 })), false); assert.equal(holds('last', playing({ score: 8, target: 10 })), true); assert.equal(holds('last', playing({ remaining: 2 })), false); assert.equal(holds('last', playing({ remaining: 1 })), true); assert.equal(holds('last', playing()), false);
});
test('the layers of a score: none where no part waits for anything; else a number for each part, looked at four times a second and no oftener', () => {
  const plain = checkScore({ ...festivalScore(), parts: festivalScore().parts.map(({ when, ...p }) => p) }).score; assert.equal(createLayers({ time: 0, hud: () => playing() }, plain), null); assert.equal(createLayers({ time: 0, hud: () => playing() }, null), null);
  let combo = 0, asked = 0; const G = { time: 0, hud: () => { asked++; return playing({ taps: { combo, total: 100, done: 0 } }); } }, L = createLayers(G, checkScore(festivalScore()).score);
  assert.deepEqual([...L.now()], [1, 1, 0, 1, 1]); assert.equal(asked, 1); combo = 12; assert.deepEqual([...L.now()], [1, 1, 0, 1, 1], 'not looked at again yet'); assert.equal(asked, 1); G.time = 0.3; assert.deepEqual([...L.now()], [1, 1, 1, 1, 1]); assert.equal(asked, 2);
  assert.equal(L.of(2), 1); assert.equal(L.of(0), 1); combo = 0; G.time = 0.6; assert.equal(L.of(2), 0); G.time = 0.1; assert.equal(L.of(2), 0, 'a game begun again is looked at afresh'); assert.ok(asked >= 3);
});
test('Festival night played with no page: the small bell is silent until a run of ten, plays while it lasts, and stops with the note that is let by; what glows with the bell glows only then', async () => {
  const doc = festivalWorld(cat), run = await playHeadless(doc, manifest, { seconds: 0, past: false }), G = run.G, T = G.taps, hands = drummerBot({ miss: 0, loose: 0 }), idle = { move: [0, 0], a: false, b: false, camYaw: 0 };
  assert.ok(G.layers && G.layer); assert.deepEqual([...G.layers()], [1, 1, 0, 1, 1]); const toro = createStore(doc, cat).list().find((e) => e.c?.beat?.part === 'Small bell'); assert.ok(toro, 'a stone lantern that glows with the small bell');
  let before = 0, during = 0, glowBefore = 1, glowDuring = 1, opened = -1;
  while (G.status === 'playing' && T.combo < 30 && G.time < 60) { run.step(hands(G, G.time)); const l = G.layers()[2]; if (T.combo < RUN) { before = Math.max(before, l && T.combo < RUN - 1 ? 1 : 0); glowBefore = Math.max(glowBefore, T.combo < RUN - 1 ? G.pulse(toro.id) : 1); } else { if (opened < 0 && l) opened = T.combo; during = Math.max(during, l); glowDuring = Math.max(glowDuring, G.pulse(toro.id)); } }
  assert.equal(before, 0, 'silent before the run'); assert.equal(glowBefore, 1, 'and the stone lanterns as they are'); assert.equal(during, 1); assert.ok(opened >= RUN && opened <= RUN + 3, `it opens within a quarter of a second of the tenth note: at ${opened}`); assert.ok(glowDuring > 1.2, `the stone lanterns glow with the bell: ${glowDuring}`);
  const t0 = G.time; while (G.status === 'playing' && T.combo > 0 && G.time < t0 + 20) run.step(idle); assert.equal(T.combo, 0); const t1 = G.time; while (G.time < t1 + 0.4) run.step(idle); assert.equal(G.layers()[2], 0, 'the run is over, and so is the bell'); assert.equal(G.pulse(toro.id), 1); run.free?.();
});
test('a world with a style and no score has no layers, and neither has a score in which every part always plays', async () => {
  const st = createStore(festivalWorld(cat), cat); st.apply([{ op: 'set', id: 'world', path: 'score.parts.2.when', value: 'always' }]); const a = await playHeadless(st.doc, manifest, { seconds: 1 }); assert.equal(a.G.layers(), null); assert.equal(a.G.layer(2), 1); a.free?.();
  const s2 = createStore(festivalWorld(cat), cat); s2.apply([{ op: 'set', id: 'world', path: 'settings.sound.music', value: 'calm' }]); const b = await playHeadless(s2.doc, manifest, { seconds: 1 }); assert.equal(b.G.layers(), null); b.free?.();
});
// ---- the mixer, with a sound that is faked: every node takes whatever is asked of it, and a gain remembers where it was sent
const fake = () => { const gains = []; const param = () => ({ value: 1, to: null, setValueAtTime(v) { this.value = v; return this; }, linearRampToValueAtTime() { return this; }, exponentialRampToValueAtTime() { return this; }, setTargetAtTime(v, t, k) { this.to = [v, k]; this.value = v; return this; }, cancelScheduledValues() { return this; } });
  const node = (kind) => new Proxy({ kind }, { get(t, k) { if (k in t) return t[k]; if (['gain', 'frequency', 'detune', 'Q', 'playbackRate', 'pan', 'delayTime', 'threshold', 'ratio', 'attack', 'release', 'knee'].includes(k)) return (t[k] = param()); if (k === 'connect') return (x) => x; if (k === 'then') return undefined; return () => node('made'); }, set(t, k, v) { t[k] = v; return true; } });
  const ctx = { currentTime: 0, sampleRate: 48000, state: 'running', destination: node('out'), createGain() { const n = node('gain'); gains.push(n); return n; }, createOscillator: () => node('osc'), createBiquadFilter: () => node('filter'), createBufferSource: () => node('source'), createConvolver: () => node('room'), createStereoPanner: () => node('pan'), createWaveShaper: () => node('shape'), createDynamicsCompressor: () => node('squeeze'), createDelay: () => node('delay'),
    createBuffer: (ch, len, sr) => ({ numberOfChannels: ch, length: len, sampleRate: sr, duration: len / sr, getChannelData: () => new Float32Array(len), copyToChannel() {} }) }; return { ctx, gains }; };
test('the mixer: in a game the part that waits begins silent and the rest are as written; told to, it glides open, and shut; told nothing, every part plays. In the studio, where nobody tells it, every part is heard from the first', () => {
  const s = checkScore(festivalScore()).score; { const { ctx } = fake(), M = createMusic(ctx, ctx.destination, { reverb: false }); M.start('score', { score: s, layers: true }); assert.deepEqual(M.levels(), [1, 1, 0, 1, 1]);
    M.mix([1, 1, 1, 1, 1]); assert.deepEqual(M.levels(), [1, 1, 1, 1, 1]); M.mix([1, 1, 0, 1, 1]); assert.deepEqual(M.levels(), [1, 1, 0, 1, 1]); M.mix([1, 1, 0.5, 2, -1]); assert.deepEqual(M.levels(), [1, 1, 0.5, 1, 0], 'kept between nothing and all'); M.mix(null); assert.deepEqual(M.levels(), [1, 1, 1, 1, 1]); M.stop(0); assert.equal(M.levels(), null); M.mix([0, 0, 0, 0, 0]); }
  { const { ctx } = fake(), M = createMusic(ctx, ctx.destination, { reverb: false }); M.start('score', { score: s }); assert.deepEqual(M.levels(), [1, 1, 1, 1, 1]); M.stop(0); }
  { const { ctx } = fake(), M = createMusic(ctx, ctx.destination, { reverb: false }); M.start('calm', { seed: 3 }); assert.equal(M.levels(), null); M.mix([0]); M.stop(0); }
});
test('the notes of a part that waits go through a gain of its own, which is what glides; a score with no such part is played as it always was, with not one gain more', () => {
  const s = checkScore(festivalScore()).score, plain = checkScore({ ...s, parts: s.parts.map(({ when, ...p }) => p) }).score, count = (score, o) => { const { ctx, gains } = fake(), M = createMusic(ctx, ctx.destination, { reverb: false }); M.start('score', { score, ...o }); ctx.currentTime = 3; M.tick(); const n = gains.length, sent = gains.filter((g) => g.gain?.to).length; M.mix([1, 1, 1, 1, 1]); const after = gains.filter((g) => g.gain?.to).length; M.stop(0); return { n, sent, after }; };
  const a = count(s, { layers: true }), b = count(plain, {}); assert.ok(a.n > b.n, `more gains where parts have their own: ${a.n} and ${b.n}`); assert.equal(a.sent, 0); assert.ok(a.after >= 1, 'the bell\u2019s own gain was sent somewhere'); assert.equal(b.after, 0, 'nothing to glide in a score with no layers');
});
for (const [n, f] of tests) { try { await f(); passed++; console.log('ok  ', n); } catch (e) { console.log('FAIL', n, '\n    ', String(e?.stack || e).split('\n').slice(0, 5).join('\n     ')); } }
console.log(`${passed} of ${tests.length} passed`); process.exit(passed === tests.length ? 0 : 1);

// Creative styles without a screen: the table is sound, a style is worked out into amounts the engine understands, and a world
// keeps the one it picked.   node tests/styles.test.mjs
import fs from 'node:fs'; import assert from 'node:assert/strict';
import { STYLES, STYLE_IDS, styleLook } from '../engine/render/styles.js';
import { catalog, newWorld, createStore, repair, SETTINGS } from '../engine/world.js';
let n = 0; const test = (name, fn) => { fn(); n++; console.log('  ok', name); };
const cat = catalog(JSON.parse(fs.readFileSync(new URL('../assets/manifest.json', import.meta.url), 'utf8')));

test('every style has a name and a line about it, and plain is first and changes nothing', () => {
  assert.equal(STYLE_IDS[0], 'plain'); assert.ok(STYLE_IDS.length >= 8);
  for (const [id, s] of Object.entries(STYLES)) { assert.match(id, /^[a-z]+$/); assert.ok(s.label && s.label.length <= 12, id); assert.ok(s.about && s.about.length > 20 && s.about.length < 120 && /\.$/.test(s.about), id); }
  assert.deepEqual(styleLook('plain'), { ink: 0, line: 1, band: 0, bands: 5, paint: 0, halftone: 0, paper: 0, fade: 0, twos: false, saturation: 1, contrast: 1, grain: 0, vignette: 0 });
});
test('a style is worked out into amounts within their limits, and every style but plain changes something', () => {
  for (const id of STYLE_IDS) { const k = styleLook(id);
    for (const key of ['ink', 'band', 'paint', 'halftone', 'paper', 'fade']) assert.ok(k[key] >= 0 && k[key] <= 1, `${id} ${key}`);
    assert.ok(k.line >= 0.4 && k.line <= 2.5 && Number.isInteger(k.bands) && k.bands >= 2 && k.bands <= 9 && k.saturation >= 0 && k.saturation <= 1.5 && k.contrast >= 0.8 && k.contrast <= 1.5 && k.grain >= 0 && k.grain <= 0.08 && k.vignette >= 0 && k.vignette <= 0.5, id);
    if (id !== 'plain') assert.notDeepEqual(k, styleLook('plain'), id); }
  assert.ok(styleLook('traced').ink > 0.5 && styleLook('traced').twos && styleLook('painted').ink === 0 && styleLook('painted').paint > 0.8 && styleLook('comic').halftone > 0.5 && styleLook('noir').saturation === 0 && styleLook('sketch').fade > 0.4);
});
test('how much of it: none is plain, half is half, and figures go on twos only past half', () => {
  for (const id of STYLE_IDS) assert.deepEqual({ ...styleLook(id, 0), line: 1, bands: 5 }, styleLook('plain'), id);
  const full = styleLook('comic'), half = styleLook('comic', 0.5);
  assert.equal(half.ink, full.ink / 2); assert.equal(half.halftone, full.halftone / 2); assert.ok(Math.abs(half.saturation - (1 + (full.saturation - 1) / 2)) < 1e-9); assert.equal(half.twos, false); assert.equal(styleLook('comic', 0.6).twos, true);
  assert.deepEqual(styleLook('comic', 7), full); assert.deepEqual(styleLook('comic', 'x'), full); assert.deepEqual(styleLook('nope'), styleLook('plain')); assert.deepEqual(styleLook('constructor'), styleLook('plain'));
});
test('a world picks a style as one setting: set, undone, and mended when it names none there is', () => {
  assert.deepEqual(SETTINGS['look.style'].options, STYLE_IDS); assert.equal(SETTINGS['look.style'].d, 'plain');
  const s = createStore(newWorld('Styled'), cat); assert.equal(s.doc.settings.look.style, 'plain'); assert.equal(s.doc.settings.look.styleAmount, 1);
  s.apply([{ op: 'set', id: 'world', path: 'settings.look.style', value: 'inkwash' }]); assert.equal(s.doc.settings.look.style, 'inkwash'); s.undo(); assert.equal(s.doc.settings.look.style, 'plain');
  assert.throws(() => s.apply([{ op: 'set', id: 'world', path: 'settings.look.roto', value: 1 }]), /no setting/);
  const r = repair({ ...JSON.parse(JSON.stringify(s.doc)), settings: { look: { style: 'cubist', styleAmount: 4 } } }, cat); assert.equal(r.doc.settings.look.style, 'plain'); assert.equal(r.doc.settings.look.styleAmount, 1); assert.ok(r.problems.some((p) => p.path === 'settings.look.style'));
});
console.log(`${n} style tests passed`);

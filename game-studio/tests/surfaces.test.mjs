// The programs that draw the surfaces, written out for every tier and read, without a screen (standin.mjs): that they can be written at all, how
// many pictures they ask for, and that no pass is given work it has no use for.   node tests/surfaces.test.mjs
import fs from 'node:fs'; import assert from 'node:assert/strict'; import { standIn } from './standin.mjs';
const LIB = JSON.parse(fs.readFileSync(new URL('../assets/manifest.json', import.meta.url), 'utf8')).materials, OWN = Object.fromEntries([['lacquer', { coat: 0.5 }], ['glass', { clear: 0.5 }]].map(([id, more]) => [id, { from: 'red-brick', color: '#ffffff', normal: 1, ao: 1, glow: 0, clear: 0, turn: 0, wear: {}, ...more }]));
let n = 0; const test = (name, fn) => { fn(); n++; console.log('  ok', name); }, count = (s, r) => (s.match(r) || []).length; globalThis.fetch = async () => { throw new Error('no pictures here'); };
const { THREE, TSL, renderer, codes, said } = await standIn(), GL = await standIn({ gl: true }), { createShared } = await import('../engine/render/materials.js'), { createWear } = await import('../engine/render/wear.js');

// what each thing wears, at a tier, drawn by the lit pass and by the one that measures the picture: name -> { lit, measure, shadow }, each the shader for its pixels
function written(card, tier) {
  const E = { three: { THREE, renderer: card.renderer, U: createShared() }, tier, LOW: tier === 'low', SOFT: false }, W = createWear(E), out = {}, by = {};      // (by: what each material came to; one that was written before is not written again)
  W.know(LIB, OWN); card.renderer.shadowMap.enabled = true;
  const box = () => new THREE.BoxGeometry(1, 1, 0.3).toNonIndexed(), ball = () => new THREE.SphereGeometry(0.5, 12, 8).toNonIndexed(), camera = new THREE.PerspectiveCamera(40, 1.6, 0.1, 100), sun = new THREE.DirectionalLight(0xffffff, 3); camera.position.set(0, 1, -3); camera.lookAt(0, 0.5, 0); camera.updateMatrixWorld(); sun.position.set(3, 5, -4); sun.castShadow = true;
  for (const [name, geometry, ref, form, o] of [['flat', box, 'red-brick', 'flat', {}], ['alone', box, 'mossy-rock', 'flat', { loose: true }], ['round', ball, 'mossy-rock', 'ball', {}], ['lacquer', box, 'mat:lacquer', 'flat', {}], ['glass', box, 'mat:glass', 'flat', {}]]) {
    const m = W.cover(new THREE.Mesh(geometry()), ref, form, o); m.castShadow = m.receiveShadow = true; out[name] = {};
    for (const pass of ['lit', 'measure']) {
      codes.length = GL.codes.length = 0; const scene = new THREE.Scene(), at = new THREE.RenderTarget(640, 400, { count: pass === 'measure' ? 2 : 1 }); scene.add(m, sun, sun.target, new THREE.HemisphereLight(0xffffff, 0x444444, 1)); if (pass === 'measure') { at.textures[0].name = 'output'; at.textures[1].name = 'velocity'; }
      card.renderer.setMRT(pass === 'measure' ? TSL.mrt({ output: TSL.packNormalToRGB(TSL.normalView), velocity: TSL.velocity }) : null); card.renderer.setRenderTarget(at); card.renderer.render(scene, camera); card.renderer.setMRT(null);
      for (const c of card.codes) if (c.frag) out[name][c.code.length < 2500 ? 'shadow' : pass] ??= c.code; const key = `${m.material.name} ${pass}`; out[name][pass] ??= by[key]; by[key] ??= out[name][pass];
    }
  }
  return out;
}
const TIERS = ['low', 'medium', 'high', 'ultra'], gpu = Object.fromEntries(TIERS.map((t) => [t, written({ renderer, codes }, t)])), gl = written(GL, 'low'), looks = (s) => count(s, /textureSample\w*\(|\btexture(?:Lod|Grad)?\(/g), loops = (s) => count(s, /\bfor \(/g);

test('every program can be written, for every tier and both ways of drawing, and nothing is complained of', () => {
  for (const [t, all] of [...Object.entries(gpu), ['low, WebGL 2', gl]]) for (const [name, p] of Object.entries(all)) { assert.ok(p.lit, `${t} ${name}`); assert.ok(!/undefined|NaN|\[object/.test(p.lit + (p.measure || '')), `${t} ${name}`); }
  assert.deepEqual(said.filter((s) => !/Multiple Render Targets/.test(s)), []); assert.deepEqual(GL.said.filter((s) => !/Multiple Render Targets/.test(s)), []);
});
test('no more pictures than a phone may have: three of the surface, and the height is in one of them', () => {
  for (const t of TIERS) for (const [name, p] of Object.entries(gpu[t])) { const k = count(p.lit, /var \w+ : texture/g); assert.ok(k <= 5, `${t} ${name}: ${k}`); }      // (its three, one shadow, the table lacquer and metal are lit by. The sky and the rest of the shadows are the scene's)
});
test('the relief is followed on medium and above, shaded on high and above, and on a phone only looked at once', () => {
  for (const name of ['flat', 'round']) { assert.equal(loops(gpu.low[name].lit), 0); assert.equal(loops(gpu.medium[name].lit), 1); assert.equal(loops(gpu.high[name].lit), 2); assert.equal(loops(gpu.ultra[name].lit), 2); assert.equal(loops(gl[name].lit), 0); }
  assert.equal(looks(gl.flat.lit), looks(gl.round.lit) - 5); assert.ok(looks(gl.flat.lit) <= 10, `${looks(gl.flat.lit)}`);      // (4 and 9 of the surface, the rest shadow and table)
});
test('a shadow is thrown by the form alone, and what is measured is the form: neither is given a colour to work out', () => {
  for (const t of TIERS) for (const [name, p] of Object.entries(gpu[t])) { if (p.shadow) assert.equal(looks(p.shadow), 0, `${t} ${name}`); if (p.measure && t !== 'ultra') { assert.equal(loops(p.measure), 0, `${t} ${name}`); assert.ok(p.measure.length < p.lit.length * 0.6, `${t} ${name}`); } }
});
test('only ultra writes how deep the relief ends, in the lit picture and in what is measured alike; only what stands alone is cut', () => {
  const deep = /output\.depth = |gl_FragDepth = /; for (const t of TIERS) for (const [name, p] of Object.entries(gpu[t])) { const cut = t === 'ultra' && name !== 'glass'; assert.equal(deep.test(p.lit), cut, `${t} ${name}`); if (p.measure) assert.equal(deep.test(p.measure), cut, `${t} ${name} measured`); assert.equal(count(p.lit, /\bdiscard\b/g), cut && name === 'alone' ? 1 : 0, `${t} ${name}`); }
});
test('chance is worked out in whole numbers, so that every cell of a net agrees with the next on the corner they share', () => {      // (with sines, on an NVIDIA card, neighbours disagreed in the last bit: steps in the patches of light and dark, and little blocks where the number had been added to a place on a picture)
  for (const [t, way, code] of [...['medium', 'high', 'ultra'].map((t) => [t, 'webgpu', gpu[t].flat.lit]), ['low', 'webgl2', gl.flat.lit]]) { assert.equal(count(code, /43758/g), 0, `${t} ${way}: a sine for chance`); assert.ok(count(code, /1023u/g) >= 1 && count(code, />> ?1[356]u/g) >= 3, `${t} ${way}: whole numbers`); }
});
console.log(`${n} surface tests passed`); process.exit(0);

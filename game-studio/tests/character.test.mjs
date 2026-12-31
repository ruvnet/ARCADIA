// Characters without a screen: the document is mended, every preset and a run of random people build into skinned meshes,
// and the abilities come out as behaviours.   node tests/character.test.mjs
import { newCharacter, repairCharacter, characterModel, characterComps, characterText, PRESETS, PARTS, FIELDS, randomCharacter, preset, setPath } from '../engine/character/character.js';
import { buildModel, validateModel, sample } from '../engine/model/index.js';
import { BONE_NAMES, BONE, LOOSE, makeRig } from '../engine/figure/rig.js';
let pass = 0, fail = 0; const ok = (name, cond, detail = '') => { if (cond) { pass++; console.log('  ok  ', name, detail); } else { fail++; console.log('  FAIL', name, detail); } };

const d = newCharacter('Wren');
ok('a new character has every field at its usual value', Object.entries(FIELDS).every(([p, f]) => JSON.stringify(p.split('.').reduce((o, k) => o[k], d)) === JSON.stringify(f.d)) && d.name === 'Wren' && Array.isArray(d.extras));
ok('and repairing it changes nothing and finds nothing', JSON.stringify(repairCharacter(d).doc) === JSON.stringify(d) && repairCharacter(d).problems.length === 0);
const bad = repairCharacter({ name: '  ', build: { height: 9, head: 'big' }, hair: { style: 'wig' }, colors: { skin: 'pink' }, extras: [{ model: 'sword', wear: 'hand', scale: 500 }, { wear: 'hat' }, 7], junk: 1 });
ok('a broken one is mended, and each mend is said in plain words', bad.doc.build.height === 2.4 && bad.doc.build.head === 1.28 && bad.doc.hair.style === 'short' && bad.doc.colors.skin === '#e2a878' && bad.doc.name === 'Someone' && bad.doc.extras.length === 1 && bad.doc.extras[0].scale === 20 && !('junk' in bad.doc) && bad.problems.length >= 5, bad.problems.map((p) => p.message).join(' | ').slice(0, 300));

const stats = {};
// a character is two models on one skeleton; build them and add the results up
const buildAll = (made, opts = {}) => { const out = { tris: 0, ms: 0, min: Infinity, max: -Infinity, worst: 0, bones: new Set(), problems: [], said: [], ok: true };
  for (const { name, model } of made.parts) { const t0 = performance.now(), b = buildModel(model, { rig: made.rig, collider: false, ...opts }); out.ms += performance.now() - t0; out.tris += b.stats.triangles; out[name] = b.stats.triangles; out.min = Math.min(out.min, b.bounds.min[1]); out.max = Math.max(out.max, b.bounds.max[1]); out.problems.push(...validateModel(model)); out.said.push(...b.problems.map((p) => p.message.slice(0, 90)));
    for (let v = 0; v < b.mesh.skinWeight.length; v += 4) { const s = b.mesh.skinWeight[v] + b.mesh.skinWeight[v + 1] + b.mesh.skinWeight[v + 2] + b.mesh.skinWeight[v + 3]; out.worst = Math.max(out.worst, Math.abs(s - 1)); for (let k = 0; k < 4; k++) if (b.mesh.skinWeight[v + k] > 0.01) out.bones.add(b.mesh.skinIndex[v + k]); }
    if (!b.mesh.skinIndex.every((i) => i < BONE_NAMES.length)) out.ok = false; }
  return out; };
for (const [id, ch] of Object.entries(PRESETS)) {
  const made = characterModel(ch), r = buildAll(made), h = r.max - r.min;
  stats[id] = { shapes: made.parts.map((p) => p.model.shapes.length).join('+'), body: r.body, head: r.head, ms: Math.round(r.ms), h: +h.toFixed(2), bones: r.bones.size };
  ok(`${id} builds: two sound models on one skeleton, skinned, as tall as asked`, made.parts.length === 2 && r.problems.length === 0 && r.said.length === 0 && r.body > 6000 && r.head > 6000 && r.tris < 160000 && r.worst < 1e-3 && r.ok && r.bones.size >= 14 && Math.abs(r.min) < 0.012 && h > ch.build.height * 0.9 && h < ch.build.height * 1.35, JSON.stringify({ ...stats[id], problems: r.problems.slice(0, 2), said: r.said.slice(0, 2) }));
}
let made = 0, slow = 0, tall = true; const t1 = performance.now();
for (let seed = 1; seed <= 24; seed++) { const m = characterModel(randomCharacter(seed * 7919)), r = buildAll(m, { detail: 'draft' }), h = r.max - r.min; if (r.problems.length === 0 && r.tris > 3000) made++; if (r.ms > 1500) slow++; if (!(h > 0.7 && h < 3.2)) tall = false; }
ok('two dozen random people all build as drafts', made === 24 && slow === 0 && tall, `${Math.round((performance.now() - t1) / 24)} ms each`);
ok('the same seed gives the same person', JSON.stringify(randomCharacter(42)) === JSON.stringify(randomCharacter(42)) && JSON.stringify(randomCharacter(42)) !== JSON.stringify(randomCharacter(43)));
const a = characterModel(PRESETS.wayfarer), b2 = characterModel(PRESETS.wayfarer);
ok('the same document gives the same models, byte for byte', JSON.stringify(a.parts) === JSON.stringify(b2.parts));

// what they carry: a model of the world, riding one bone as a stiff piece
const armed = preset('knight'); armed.extras.push({ model: 'sword', wear: 'hand', pos: [0, 0, 0], rot: [0, 0, 0], scale: 1 });
const all = (m) => m.parts.flatMap((p) => p.model.shapes), withSword = characterModel(armed, { sword: sample('sword') }), plain = characterModel(preset('knight')), bs = buildAll(withSword, { detail: 'draft' });
const swordShapes = withSword.parts[0].model.shapes.filter((s) => s.id.startsWith('x0'));
ok('an extra is a model of the world worn on a bone: its shapes join the character, stiff', swordShapes.length === sample('sword').shapes.length + 1 && swordShapes.filter((s) => s.kind !== 'group').every((s) => s.rigid && !s.bone) && swordShapes[0].bone === 'handR' && bs.problems.length === 0 && bs.tris > 3000 && all(withSword).length === all(plain).length + swordShapes.length, `${swordShapes.length} shapes, ${bs.tris} triangles`);
const hatted = preset('child'); hatted.extras.push({ model: 'cone', wear: 'hat', pos: [0, 0, 0], rot: [0, 0, 0], scale: 0.4 });
ok('what is worn on the head joins the head', characterModel(hatted, { cone: sample('trafficCone') }).parts[1].model.shapes.some((s) => s.id === 'x0') && !characterModel(hatted, { cone: sample('trafficCone') }).parts[0].model.shapes.some((s) => s.id === 'x0'));
ok('an extra whose model the world does not have is simply not worn', all(characterModel(armed, {})).length === all(plain).length);

const c1 = characterComps(PRESETS.wayfarer), c2 = characterComps(PRESETS.brute), c3 = characterComps(PRESETS.elder);
ok('abilities become behaviours: a player walks and has health; a bot chases; one who speaks talks', !!c1.player && c1.walk.pace === 5.2 && c1.health.hp === 3 && !c1.bot && c2.bot.mode === 'chase' && !c2.player && c2.health.hp === 5 && /river/.test(c3.talk.says) && c3.walk.pace === 2.4, JSON.stringify({ c1: Object.keys(c1), c2: Object.keys(c2), c3: Object.keys(c3) }));
ok('a character reads as a few plain lines', characterText(PRESETS.knight).split('\n').length === 7 && /helmet/.test(characterText(PRESETS.knight)));
ok('every section of the designer has fields with labels and limits', Object.values(PARTS).every((p) => p.label && p.icon) && Object.values(FIELDS).every((f) => f.label && (f.t !== 'num' || (f.min < f.max && f.d >= f.min && f.d <= f.max)) && (f.t !== 'pick' || f.options.includes(f.d))));
// what hangs loose: a cloak, long hair and a sash ride bones of their own, which the wind and the wearer's going swing (figure/body.js)
{ const rig = makeRig(), follows = (made, part) => { const b = buildModel(made.parts[part].model, { rig: made.rig, collider: false, detail: made.parts[part].model.settings.detail * 2 }), seen = new Map(); for (let v = 0; v < b.mesh.skinWeight.length; v++) if (b.mesh.skinWeight[v] > 0.25) seen.set(BONE_NAMES[b.mesh.skinIndex[v]], (seen.get(BONE_NAMES[b.mesh.skinIndex[v]]) || 0) + 1); return seen; };
  ok('the skeleton has a bone for each loose thing, each hanging from the right place', LOOSE.every((n) => BONE[n] >= 19) && BONE_NAMES.length === 24 && rig.bones[BONE.trail2].parent === BONE.trail && rig.bones[BONE.cape1].parent === BONE.chest && rig.bones[BONE.cape2].parent === BONE.cape1 && rig.bones[BONE.cape3].parent === BONE.cape2 && rig.bones[BONE.sash].parent === BONE.hips
    && rig.joints.cape1[1] > rig.joints.cape2[1] && rig.joints.cape2[1] > rig.joints.cape3[1] && rig.joints.cape3[1] > rig.joints.lowerLegR[1] && rig.joints.cape1[2] < 0, JSON.stringify([rig.joints.cape1, rig.joints.cape3].map((p) => p.map((v) => +v.toFixed(2)))));
  const roamer = follows(characterModel(preset('roamer')), 0), pilgrimHead = follows(characterModel(preset('pilgrim')), 1), knight = follows(characterModel(preset('knight')), 0);
  ok('a cloak is spread down its three bones, and a sash\u2019s tails ride theirs', ['cape1', 'cape2', 'cape3'].every((n) => (roamer.get(n) || 0) > 150) && (roamer.get('sash') || 0) > 20, JSON.stringify(Object.fromEntries(LOOSE.map((n) => [n, roamer.get(n) || 0]))));
  ok('flowing hair runs from the head down both hair bones', (pilgrimHead.get('trail') || 0) > 40 && (pilgrimHead.get('trail2') || 0) > 40 && (pilgrimHead.get('head') || 0) > 500, JSON.stringify([pilgrimHead.get('trail'), pilgrimHead.get('trail2')]));
  ok('someone who wears none of them follows none of those bones', LOOSE.every((n) => !knight.get(n)));
  const r = repairCharacter({ outfit: { top: 'longrobe', sleeves: 'wide', neck: 'cloak', sash: true }, hair: { style: 'topknot' }, colors: { cloak: '#123456' } });
  ok('long robe, wide sleeves, cloak, sash and topknot are things a character may have', r.problems.length === 0 && r.doc.outfit.top === 'longrobe' && r.doc.outfit.sleeves === 'wide' && r.doc.outfit.neck === 'cloak' && r.doc.outfit.sash === true && r.doc.hair.style === 'topknot' && r.doc.colors.cloak === '#123456');
  const tall = characterModel(preset('roamer')), eyeToTop = tall.rig.height / (0.25 * tall.rig.head * tall.rig.height / 1.75);
  ok('the three in robes are built as people are: about seven heads tall', ['roamer', 'pilgrim', 'scholar'].every((id) => PRESETS[id].build.head < 1.02 && PRESETS[id].build.head > 0.9 && PRESETS[id].build.height > 1.6) && eyeToTop > 6.6 && eyeToTop < 7.6, eyeToTop.toFixed(2) + ' heads'); }
console.log(JSON.stringify(stats));
console.log(`${pass} of ${pass + fail} character tests passed`); process.exit(fail ? 1 : 0);

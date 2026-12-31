// The Yard: the first thing built on the Arcadia runtime. A loading yard at the edge of a meadow, stocked with NVIDIA SimReady
// props at true scale and true mass. Walk the wayfarer about, swing the staff, drop things, and read what each object is.
import { createEngine, M, MB, rng, clamp, lerp, vnoise } from '../../engine/engine.js';
import { createWayfarer, angDiff } from '../../engine/figure/wayfarer.js';
import { createScenery, scatterGrass } from '../../engine/scenery.js';
import { qaxis, qmul, yawQuat } from '../../engine/math.js';
import { yardStock, START, PAD } from './stock.js';

const $ = (id) => document.getElementById(id);
const fmt = (v, d = 2) => Number(v).toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
const inPad = (x, z, m = 0) => x > PAD.x0 - m && x < PAD.x1 + m && z > PAD.z0 - m && z < PAD.z1 + m;

const boot = { card: $('boot'), line: $('bootLine'), bar: $('bootBar'), fail(msg) { boot.card.classList.add('failed'); boot.line.textContent = msg; } };

async function main() {
  const canvas = $('view');
  if (!navigator.gpu) { boot.fail('This page draws with WebGPU, which this browser does not offer. It runs in current Chrome, Edge and Safari.'); return; }
  let E;
  try { E = await createEngine({ canvas, input: { joy: $('joy') }, onError: (m) => toast(m, 6000) }); }
  catch (e) { boot.fail('The renderer could not start: ' + (e?.message || e)); return; }
  window.__arcadia = E;

  boot.line.textContent = 'Reading the manifest';
  await E.assets.loadManifest('assets/manifest.json');
  const ids = E.assets.ids(), total = ids.reduce((a, id) => a + E.assets.def(id).bytes, 0); let got = 0;
  await E.assets.preload(ids, (done, n, id) => { got += E.assets.def(id).bytes; boot.bar.style.transform = `scaleX(${got / total})`; boot.line.textContent = `Loading models: ${done} of ${n}`; });

  buildGround(E);
  const hero = createWayfarer(E, { pos: [START.x, 0, START.z], yaw: START.yaw });
  const G = { E, hero, dropped: [], picked: null, phase: 0, phases: [{ name: 'Day', hour: 10.4 }, { name: 'Golden hour', hour: 17.55 }, { name: 'Night', hour: 21.5 }] };
  stock(G);
  wire(G);
  restore(G);
  window.__yard = G;
  if (!new URLSearchParams(location.search).has('still')) E.start();      // ?still leaves the loop stopped, for tests that draw single frames
  boot.card.classList.add('done'); document.body.classList.add('live');
  setTimeout(() => boot.card.remove(), 700);
}

// ---------------------------------------------------------------------------------------------- the place
function buildGround(E) {
  const earth = [0.47, 0.41, 0.29];
  E.flatGround({ size: 240, cell: 3, color: (x, z) => {
    const n = vnoise(x * 0.08 + 11, z * 0.08 + 5), g = [lerp(0.33, 0.46, n), lerp(0.44, 0.53, n), lerp(0.20, 0.26, n)];
    const d = Math.max(PAD.x0 - x, x - PAD.x1, PAD.z0 - z, z - PAD.z1), worn = clamp(1 - d / 4, 0, 1) * 0.75;      // trodden earth round the slab
    return g.map((v, i) => lerp(v, earth[i], worn));
  } });

  // the slab: poured in 4 m bays, with yellow lines. It lies a few millimetres proud of the ground so the two never fight.
  const mb = new MB(), Y = 0.006, con = (x, z) => { const n = vnoise(x * 0.35 + 3, z * 0.35 + 8), m = vnoise(x * 1.9, z * 1.9 + 40); const v = 0.56 + 0.10 * n + 0.04 * m; return [v, v * 0.99, v * 0.955]; };
  for (let z = PAD.z0; z < PAD.z1; z++) for (let x = PAD.x0; x < PAD.x1; x++) {
    const a = [x, Y, z], b = [x, Y, z + 1], c = [x + 1, Y, z + 1], d = [x + 1, Y, z];
    mb.tri(a, b, c, [con(x, z), con(x, z + 1), con(x + 1, z + 1)]); mb.tri(a, c, d, [con(x, z), con(x + 1, z + 1), con(x + 1, z)]);
  }
  const strip = (x0, z0, x1, z1, w, col, y = Y + 0.003) => {      // a painted line from one point to another
    const dx = x1 - x0, dz = z1 - z0, l = Math.hypot(dx, dz) || 1, nx = -dz / l * w / 2, nz = dx / l * w / 2;
    mb.quad([x0 - nx, y, z0 - nz], [x0 + nx, y, z0 + nz], [x1 + nx, y, z1 + nz], [x1 - nx, y, z1 - nz], col);
  };
  const JOINT = [0.30, 0.30, 0.29], PAINT = [0.86, 0.66, 0.13], WHITE = [0.84, 0.84, 0.80];
  for (let x = PAD.x0 + 4; x < PAD.x1; x += 4) strip(x, PAD.z0, x, PAD.z1, 0.035, JOINT, Y + 0.002);
  for (let z = PAD.z0 + 3; z < PAD.z1; z += 3) strip(PAD.x0, z, PAD.x1, z, 0.035, JOINT, Y + 0.002);
  const m = 0.55; strip(PAD.x0 + m, PAD.z0 + m, PAD.x1 - m, PAD.z0 + m, 0.12, PAINT); strip(PAD.x1 - m, PAD.z0 + m, PAD.x1 - m, PAD.z1 - m, 0.12, PAINT);
  strip(PAD.x1 - m, PAD.z1 - m, PAD.x0 + m, PAD.z1 - m, 0.12, PAINT); strip(PAD.x0 + m, PAD.z1 - m, PAD.x0 + m, PAD.z0 + m, 0.12, PAINT);
  for (let i = 0; i < 4; i++) { const x = 1.6 + i * 1.75; strip(x, -6.6, x, -4.1, 0.09, WHITE); }                       // pallet bays
  strip(1.6, -4.1, 6.85, -4.1, 0.09, WHITE);
  for (let i = 0; i < 9; i++) { const x = 6.2 + i * 0.5; strip(x, -0.2, x + 1.3, -2.8, 0.16, PAINT); }                    // keep clear, where the stacker parks
  E.addMesh(mb.finish(), { mode: 3 });
  // steel boxes along the back: 20 ft containers, 6.058 x 2.438 x 2.591 m
  const cmb = new MB();
  const cbox = (cx, cz, y, col, yaw = 0) => {
    const L = 6.058, W = 2.438, H = 2.591, dark = col.map(v => v * 0.72);
    cmb.push(M.trs(cx, y, cz, yaw));
    cmb.box(0, H / 2, 0, L, H, W, col, col.map(v => v * 0.9));
    for (let i = 0; i < 30; i++) { const x = -L / 2 + 0.2 + i * (L - 0.4) / 29; for (const s of [-1, 1]) cmb.box(x, H / 2, s * (W / 2 + 0.012), 0.09, H - 0.34, 0.03, dark); }
    for (const sx of [-1, 1]) { cmb.box(sx * (L / 2 + 0.012), H / 2, 0, 0.03, H - 0.3, W - 0.3, dark); for (const sz of [-1, 1]) cmb.box(sx * (L / 2 - 0.08), H / 2, sz * (W / 2 - 0.08), 0.18, H + 0.02, 0.18, dark); }
    cmb.pop();
    E.P.block(cx, y + H / 2, cz, L / 2, H / 2, W / 2, yaw, { name: 'Shipping container', fixed: true });
  };
  cbox(-7.6, -11.2, 0, [0.56, 0.23, 0.17]); cbox(-1.2, -11.2, 0, [0.15, 0.37, 0.41]); cbox(5.3, -11.3, 0, [0.74, 0.56, 0.19], 0.03); cbox(-4.4, -11.2, 2.591, [0.80, 0.78, 0.72], -0.02);
  E.addMesh(cmb.finish());

  // the meadow: grown trees near, simple ones far, boulders, shrubs, flowers; and grass everywhere but the slab
  const S = createScenery({ seed: 4107 }), R = rng(77);
  const ring = (n, r0, r1, f) => { for (let i = 0; i < n; i++) { const a = R() * 6.2832, r = lerp(r0, r1, Math.sqrt(R())), x = Math.cos(a) * r * 1.15, z = Math.sin(a) * r - 3; if (!inPad(x, z, 5) && !(z < -8 && z > -14 && x > -12 && x < 10)) f(x, z, i); } };
  ring(E.LOW ? 12 : 20, 21, 46, (x, z, i) => { const k = i % 5; (k === 0 ? S.cherry : k < 3 ? S.pine : S.oak)(x, z); E.P.pillar(x, z, 0.26, 4); });
  ring(E.LOW ? 60 : 130, 44, 150, (x, z, i) => S.farTree(x, z, i % 6 === 0 ? 'cherry' : 'pine'));
  ring(14, 14, 44, (x, z) => { const r = 0.5 + R() * 0.9; S.boulder(x, z, r); E.P.pillar(x, z, r * 0.85, r * 1.1); });
  ring(E.LOW ? 40 : 90, 12, 42, (x, z) => S.shrub(x, z));
  ring(E.LOW ? 120 : 320, 11, 36, (x, z) => S.flower(x, z));
  E.addMesh(S.finish());
  const g = scatterGrass(E.LOW ? 9000 : 26000, { half: 46, keep: (x, z) => !inPad(x, z, 0.35) && !(z < -9 && z > -13 && x > -11.5 && x < 9) });
  E.grass(g.data, g.count);
}

// ---------------------------------------------------------------------------------------------- what is in it
function stock(G) {
  const E = G.E;
  for (const s of yardStock((id) => E.assets.def(id))) E.spawn(s.kind, { pos: s.pos, quat: s.quat, sleeping: true });      // set down at rest: nothing moves until something touches it
}

const DROPS = ['box_a', 'box_b', 'box_c', 'box_cube', 'box_blue', 'crate', 'cone', 'tire', 'drum', 'bucket', 'trashcan', 'wetsign', 'pallet', 'cereal', 'can', 'tin', 'apple', 'orange', 'banana', 'mug', 'rubiks', 'cake'];

// ---------------------------------------------------------------------------------------------- play
function wire(G) {
  const E = G.E, hero = G.hero, I = E.input, cam = E.cam;
  cam.tx = hero.x; cam.tz = hero.z; cam.ty = 1.05; cam.yaw = 0.42; cam.pitch = 0.46;
  const portrait = () => innerHeight > innerWidth * 1.1;
  cam.dist = portrait() ? 11.5 : 8.6;
  E.look.dof = 0.9; E.look.fog = 0.0052;

  I.button($('bStrike'), 'a'); I.button($('bDrop'), 'drop'); I.button($('bXray'), 'xray'); I.button($('bTime'), 'time'); I.button($('bReset'), 'reset');
  I.on('press', (name) => {
    hint.done();
    if (name === 'a') hero.strike();
    else if (name === 'drop' || name === 'b') drop(G);
    else if (name === 'xray') { E.xray = !E.xray; $('bXray').setAttribute('aria-pressed', E.xray); document.body.classList.toggle('xray', E.xray); }
    else if (name === 'time') { G.phase = (G.phase + 1) % G.phases.length; setPhase(G); }
    else if (name === 'reset') { reset(G); toast('Yard reset'); }
    else if (name === 'menu') select(G, null);
  });
  I.on('tap', (x, y) => { const hit = E.pick(x, y, hero.body.body); select(G, hit?.owner?.def ? hit.owner : null); });
  $('plateClose').addEventListener('click', () => select(G, null));
  const about = (on) => { $('about').hidden = !on; I.active = !on; if (on) { I.release(); $('aboutClose').focus(); } };
  $('bAbout').addEventListener('click', () => { hint.done(); about(true); }); $('aboutClose').addEventListener('click', () => about(false));
  $('about').addEventListener('pointerdown', (e) => { if (e.target === $('about')) about(false); }); addEventListener('keydown', (e) => { if (e.key === 'Escape') about(false); });

  // the staff: whatever stands in its arc is knocked away, as hard as its mass allows
  hero.onHit = (k, W) => {
    const fx = Math.sin(hero.yaw), fz = Math.cos(hero.yaw); let n = 0;
    for (const e of E.entities) {
      if (e.fixed) continue;
      const dx = e.pos.x - hero.x, dz = e.pos.z - hero.z, d = Math.hypot(dx, dz), rad = Math.max(e.def.size[0], e.def.size[2]) * 0.5 * e.scale;
      if (d - rad > W.reach[k] || e.pos.y - hero.y > 2.3 || e.pos.y + e.def.size[1] < hero.y - 0.3) continue;
      if (d > rad + 0.35 && Math.abs(angDiff(Math.atan2(dx, dz), hero.yaw)) > W.arc[k] / 2 + Math.atan2(rad, d)) continue;
      const m = e.body.mass(), J = Math.min(m, 42) * W.kb[k] * 2.5, nx = d > 0.05 ? dx / d : fx, nz = d > 0.05 ? dz / d : fz, ix = nx * 0.55 + fx * 0.45, iz = nz * 0.55 + fz * 0.45;
      e.body.applyImpulse({ x: ix * J, y: J * (0.30 + 0.2 * Math.random()), z: iz * J }, true);
      const tq = Math.min(m, 42) * 0.12 * W.kb[k] * Math.min(1, rad * 2 + 0.2); e.body.applyTorqueImpulse({ x: (Math.random() - 0.5) * tq, y: (Math.random() - 0.5) * tq, z: (Math.random() - 0.5) * tq }, true);
      n++;
    }
    if (n) G.hits = (G.hits || 0) + n;
  };

  E.onFixed((dt) => hero.step(dt, I.move(), cam.yaw, I.held.a));
  E.onUpdate((dt) => {
    const lk = I.look(); cam.yaw -= lk.dx * 0.0065 - I.turn() * dt * 1.9; cam.pitch = clamp(cam.pitch + lk.dy * 0.0048, 0.14, 1.3);
    cam.dist = clamp(cam.dist * I.zoom(), 1.6, 34); cam.fov = (portrait() ? 46 : 34) * Math.PI / 180;
    const a = E.alpha ?? 1, hx = lerp(hero.px, hero.x, a), hy = lerp(hero.py, hero.y, a), hz = lerp(hero.pz, hero.z, a), k = Math.min(1, dt * 7);
    cam.tx += (hx + hero.vx * 0.2 - cam.tx) * k; cam.tz += (hz + hero.vz * 0.2 - cam.tz) * k; cam.ty += (hy + 1.0 - cam.ty) * k;
    E.hero = [hx, hy, hz, 1.1];
    const night = E.night || 0; hero.lantern = night > 0.5;
    if (night > 0.02) { const f = night * (0.9 + 0.08 * Math.sin(E.time * 9) + 0.05 * Math.sin(E.time * 23)); E.lamp = [hx, hy + 1.1, hz, 9]; E.lampCol = [1.5 * f, 1.0 * f, 0.5 * f, 0]; } else { E.lamp = null; E.lampCol = null; }
    if (hero.y < -10) hero.place(START.x, 0, START.z, START.yaw);
    hud(G, dt);
  });
  E.onDraw((lists, dt) => hero.draw(lists, dt));
  setPhase(G, true);
}

function setPhase(G, now) {
  const p = G.phases[G.phase]; G.E.setHour(p.hour, now); $('bTime').querySelector('b').textContent = p.name;
  G.E.look.bloom = G.phase === 2 ? 0.75 : 0.55;
}

function drop(G) {
  const E = G.E, h = G.hero, id = DROPS[(Math.random() * DROPS.length) | 0], f = 2.1 + Math.random() * 0.8;
  const x = h.x + Math.sin(h.yaw) * f + (Math.random() - 0.5) * 0.5, z = h.z + Math.cos(h.yaw) * f + (Math.random() - 0.5) * 0.5;
  const q = qmul(yawQuat(Math.random() * 6.28), qaxis(1, 0, 0, (Math.random() - 0.5) * 1.2));
  const e = E.spawn(id, { pos: [x, 3.2 + Math.random(), z], quat: q });
  e.body.setAngvel({ x: (Math.random() - 0.5) * 3, y: (Math.random() - 0.5) * 3, z: (Math.random() - 0.5) * 3 }, true);
  G.dropped.push(e); if (G.dropped.length > 70) { const old = G.dropped.shift(); if (G.picked === old) select(G, null); E.remove(old); }
  select(G, e, true);
}

function reset(G) {
  select(G, null); G.E.clear(); G.dropped.length = 0; stock(G);
  G.hero.place(START.x, 0, START.z, START.yaw);
}

// ---------------------------------------------------------------------------------------------- the plate: what an object is
function select(G, e, quiet) {
  const E = G.E; if (G.picked && E.entities.includes(G.picked)) E.tint(G.picked, null);
  G.picked = e; const plate = $('plate'); plate.hidden = !e; document.body.classList.toggle('reading', !!e); if (!e) return;
  const d = e.def, c = d.collider || {}, sz = d.size.map(v => v * e.scale);
  $('pName').textContent = d.label; $('pClass').textContent = d.wikidata_class || d.id; $('pQ').textContent = d.wikidata_qcode || ''; $('pQ').hidden = !d.wikidata_qcode;
  $('pMass').textContent = d.mass >= 10 ? fmt(d.mass, 1) : d.mass >= 1 ? fmt(d.mass, 2) : fmt(d.mass * 1000, 0); $('pMassU').textContent = d.mass >= 1 ? 'kg' : 'g';
  $('pFric').textContent = fmt(d.friction, 2); $('pRest').textContent = fmt(d.restitution, 2);
  $('pSize').textContent = sz.map(v => v >= 1 ? fmt(v, 2) : fmt(v * 100, 1)).join(' \u00d7 '); $('pSizeU').textContent = sz.every(v => v >= 1) ? 'm' : sz.every(v => v < 1) ? 'cm' : '';
  if (!sz.every(v => v >= 1) && !sz.every(v => v < 1)) { $('pSize').textContent = sz.map(v => fmt(v, 2)).join(' \u00d7 '); $('pSizeU').textContent = 'm'; }
  $('pTris').textContent = d.triangles.toLocaleString('en-US') + (d.triangles_source > d.triangles ? ' of ' + d.triangles_source.toLocaleString('en-US') : '');
  $('pHull').textContent = c.type === 'hulls' ? `${c.hulls.length} convex hull${c.hulls.length > 1 ? 's' : ''}` : c.type === 'cylinder' ? 'cylinder' : c.type === 'ball' ? 'sphere' : 'box';
  $('pSrc').textContent = d.source;
  if (!quiet) E.tint(e, [1.0, 0.72, 0.18, 0.16]);
}

// ---------------------------------------------------------------------------------------------- the readouts
let hudT = 0;
function hud(G, dt) {
  const E = G.E; hudT -= dt;
  if (G.picked) {
    if (!E.entities.includes(G.picked)) select(G, null);
    else if (hudT <= 0) { const b = G.picked.body, v = b.linvel(), sp = Math.hypot(v.x, v.y, v.z), st = $('pState'); st.textContent = b.isSleeping() ? 'At rest' : sp > 0.05 ? `Moving ${fmt(sp, 1)} m/s` : 'Settling'; st.dataset.s = b.isSleeping() ? 'rest' : 'awake'; }
  }
  if (hudT > 0) return; hudT = 0.25;
  $('tFps').textContent = Math.round(1000 / Math.max(1, E.frameMs)); $('tAwake').textContent = E.stats.awake; $('tBodies').textContent = E.stats.bodies;
  $('tTris').textContent = E.stats.tris >= 1e6 ? fmt(E.stats.tris / 1e6, 2) + 'M' : Math.round(E.stats.tris / 1000) + 'k';
}

let toastT = 0;
function toast(msg, ms = 1800) { const t = $('toast'); t.textContent = msg; t.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), ms); }
const hint = { el: $('hint'), done() { if (hint.el) { hint.el.classList.add('gone'); hint.el = null; } } };
addEventListener('keydown', () => hint.done(), { once: true }); $('view').addEventListener('pointerdown', () => setTimeout(hint.done, 2500), { once: true });

// a republish reloads the page for whoever has it open: put them back where they were
function restore(G) {
  const hot = window.claude?.hot, apply = (s) => {
    if (!s || !s.yard) return; const y = s.yard;
    if (Number.isFinite(y.x) && Number.isFinite(y.z)) { G.hero.place(y.x, 0, y.z, y.yaw); G.E.cam.tx = y.x; G.E.cam.tz = y.z; }
    if (Number.isFinite(y.camYaw)) { G.E.cam.yaw = y.camYaw; G.E.cam.pitch = clamp(y.camPitch, 0.14, 1.3); G.E.cam.dist = clamp(y.camDist, 1.6, 34); }
    if (y.phase >= 0 && y.phase < G.phases.length) { G.phase = y.phase; setPhase(G, true); }
    if (y.xray) G.E.input.press('xray');
  };
  try { hot?.snapshot?.(() => ({ yard: { x: G.hero.x, z: G.hero.z, yaw: G.hero.yaw, camYaw: G.E.cam.yaw, camPitch: G.E.cam.pitch, camDist: G.E.cam.dist, phase: G.phase, xray: G.E.xray } })); if (hot?.ready) hot.ready(apply); else apply(hot?.data); } catch { /* a page without the host runs the same */ }
}

main().catch((e) => { console.error(e); boot.fail('Something went wrong while starting: ' + (e?.message || e)); });

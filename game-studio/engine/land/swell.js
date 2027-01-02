// The wind's sea (ocean.js) as the graphics card has it. Twenty times a second the processor hands it a sheet of heights for each square of water; here they are
// drawn finer, along the same curves the processor lays through them, into two small stacks of pictures with smaller copies of each:
//   moved    how far the water is carried: x, up, z        (the mesh asks for it: water.js)
//   leans    how it leans along x and z, how far it is drawn together, and its lean squared      (the light asks for it: surface.js)
// Far off, where many waves fall into one pixel, the smaller copies hold what they come to on the whole: how the water leans, and, from the squares, how much the leans
// that can no longer be seen differ. That is what turns a glitter of waves into a sheen, without anybody having to say where. (Slopes and their squares kept side by side: Bruneton, Neyret
// and Holzschuch 2010; so it is done in NVIDIA WaveWorks too, after which this is made: see ocean.js.)
//
// And foam that stays. Where the water is drawn together too far a crest breaks and churns; the churning is written down on a sheet that goes along with the camera,
// spreads, and dies away in a few seconds, so that a wave leaves a white trail on the water it has crossed. (WaveWorks' way of keeping it, on one sheet for all the waves instead of one for each square.)
//
//   const S = createSwell(E)      S.set(ocean, { breaks, high, white })      S.update(t, eye)      S.dispose()      works on WebGPU and on WebGL 2
//   S.shift(p, cell) -> vec3      S.lean(p) -> { lean, drawn, lost }      S.froth(p) -> vec2: how much churning is left, how sure of it (0 beyond the sheet)
//   S.stir([{ x, z, r, much }])   whatever churns the water this frame: a hull, a swimmer
import { THREE, TSL } from '../render/lib.js';
import { N, TICK, CARRY } from './ocean.js';
import { shared } from './maps.js';
const { Fn, float, int, ivec2, vec2, vec3, vec4, uniform, uniformArray, texture, textureLoad, uv, mix, smoothstep, log2, max, min, abs, dot, fract, floor, length, exp, varying } = TSL;

const STIRS = 12;
export function createSwell(E) {
  const { renderer } = E.three, low = E.LOW, plain = E.SOFT, SQUARES = 4, fine = plain ? 64 : low ? 128 : 256, coarse = plain ? 64 : low ? 128 : 256, SHEET = low ? 256 : 512, WIDE = low ? 96 : 144;
  const S = { ocean: null, t: null, wide: WIDE, drawn: 0, sheets: 0 };
  // ---- what the processor hands over: two moments, between which the picture goes from one to the other
  const sheet = (i) => { const t = new THREE.DataArrayTexture(new Float32Array(N * N * 4 * SQUARES), N, N, SQUARES); t.format = THREE.RGBAFormat; t.type = THREE.FloatType; t.minFilter = t.magFilter = THREE.NearestFilter; t.generateMipmaps = false; t.name = 'sea, moment ' + i; t.needsUpdate = true; return { t, k: NaN }; }, two = [sheet(0), sheet(1)];
  const stack = (size, name) => { const r = new THREE.RenderTarget(size, size, { depth: SQUARES, type: THREE.HalfFloatType, format: THREE.RGBAFormat, depthBuffer: false, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, anisotropy: low ? 2 : 8 }); r.texture.name = name; r.texture.mipmapsAutoUpdate = false; return r; }, moved = stack(coarse, 'sea, moved'), leans = stack(fine, 'sea, leans'); moved.texture.anisotropy = 1;
  const PLACE = Array.from({ length: SQUARES }, () => new THREE.Vector4(1, 0, 1, 0)), place = uniformArray(PLACE, 'vec4');      // for each square: how it is turned (cosine, sine), one over its width, its width
  const u = { mix: uniform(0), which: uniform(0), square: uniform(0, 'int'), per: uniform(1), raise: uniform(0), breaks: uniform(2.4), high: uniform(1), churn: uniform(0), keep: uniform(1), spread: uniform(0), from: uniform(new THREE.Vector2()), was: uniform(new THREE.Vector2()), fresh: uniform(1), many: uniform(0, 'int'), wind: uniform(new THREE.Vector2(0, 1)), time: uniform(0) };

  // ---- drawn finer. (Catmull and Rom's curve through four points each way, as ocean.js lays it, and how it rises there)
  const read = (p) => { const q = ivec2(p.x.bitAnd(int(N - 1)), p.y.bitAnd(int(N - 1))), a = textureLoad(two[0].t, q).depth(u.square), b = textureLoad(two[1].t, q).depth(u.square); return mix(a, b, u.mix); };
  const weights = (f) => { const f2 = f.mul(f), f3 = f2.mul(f); return [f3.mul(-0.5).add(f2).sub(f.mul(0.5)), f3.mul(1.5).sub(f2.mul(2.5)).add(1), f3.mul(-1.5).add(f2.mul(2)).add(f.mul(0.5)), f3.mul(0.5).sub(f2.mul(0.5))].map((v) => v.toVar()); }, rises = (f) => { const f2 = f.mul(f); return [f2.mul(-1.5).add(f.mul(2)).sub(0.5), f2.mul(4.5).sub(f.mul(5)), f2.mul(-4.5).add(f.mul(4)).add(0.5), f2.mul(1.5).sub(f)].map((v) => v.toVar()); };
  const quadOf = (node, name) => { const m = new THREE.NodeMaterial(); m.name = name; m.fragmentNode = node; m.depthTest = m.depthWrite = false; m.blending = THREE.NoBlending; return new THREE.QuadMesh(m); };
  const carrying = Fn(() => { const p = uv().mul(N).toVar(), at = ivec2(floor(p)).toVar(), f = fract(p), wx = weights(f.x), wz = weights(f.y), sum = vec3(0).toVar(); for (let j = 0; j < 4; j++) { const row = vec3(0).toVar(); for (let i = 0; i < 4; i++) row.addAssign(read(at.add(ivec2(i - 1, j - 1))).xyz.mul(wx[i])); sum.addAssign(row.mul(wz[j])); } return vec4(sum, 1); });
  const leaning = Fn(() => { const p = uv().mul(N).toVar(), at = ivec2(floor(p)).toVar(), f = fract(p), wx = weights(f.x), wz = weights(f.y), rx = rises(f.x), rz = rises(f.y), ax = vec3(0).toVar(), az = vec3(0).toVar(); for (let j = 0; j < 4; j++) { const a = vec3(0).toVar(), b = vec3(0).toVar(); for (let i = 0; i < 4; i++) { const v = read(at.add(ivec2(i - 1, j - 1))).xyz.toVar(); a.addAssign(v.mul(rx[i])); b.addAssign(v.mul(wx[i])); } ax.addAssign(a.mul(wz[j])); az.addAssign(b.mul(rz[j])); }
    const k = u.per, l = vec2(ax.y, az.y).mul(k).toVar(); return vec4(l, ax.x.add(az.z).mul(k).negate(), dot(l, l)); });
  const qMoved = quadOf(carrying(), 'sea, moved'), qLeans = quadOf(leaning(), 'sea, leans');

  // ---- what the others ask. p: where the water lies at rest
  const into = (g, p) => { const q = place.element(g); return vec2(p.x.mul(q.x).add(p.y.mul(q.y)), p.y.mul(q.x).sub(p.x.mul(q.y))).mul(q.z); }, back = (g, v) => { const q = place.element(g); return vec2(v.x.mul(q.x).sub(v.y.mul(q.y)), v.y.mul(q.x).add(v.x.mul(q.y))); };
  S.shift = (p, cell) => { let sum = vec3(0); for (let g = 0; g < CARRY; g++) { const q = place.element(g), v = texture(moved.texture, into(g, p)).depth(int(g)).level(cell ? log2(max(cell.mul(q.z).mul(coarse), 1e-3)).clamp(0, 6) : float(0)), h = back(g, v.xz); sum = sum.add(vec3(h.x, v.y, h.y)); } return sum; };
  S.lean = (p, level = null) => { let lean = vec2(0), drawn = float(0), lost = float(0); for (let g = 0; g < SQUARES; g++) { let t = texture(leans.texture, into(g, p)).depth(int(g)); if (level) t = t.level(level(place.element(g))); const v = t.toVar(); lean = lean.add(back(g, v.xy)); drawn = drawn.add(v.z); lost = lost.add(max(v.w.sub(dot(v.xy, v.xy)), 0)); } return { lean, drawn, lost }; };

  // ---- the churning. One sheet is read while the other is written
  const pair = [0, 1].map((i) => { const r = new THREE.RenderTarget(SHEET, SHEET, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false }); r.texture.name = 'sea, churned ' + i; r.texture.wrapS = r.texture.wrapT = THREE.ClampToEdgeWrapping; return r; });
  const STIR = Array.from({ length: STIRS }, () => new THREE.Vector4()), stirred = uniformArray(STIR, 'vec4'), foamT = shared(E, 'foam'), prior = texture(pair[0].texture), latest = texture(pair[0].texture);
  const churning = Fn(() => {
    const p = u.from.add(uv().mul(WIDE)).toVar(), q = p.sub(u.was).div(WIDE).toVar(), inside = smoothstep(0, 0.004, min(min(q.x, q.y), min(q.x.oneMinus(), q.y.oneMinus()))), e = u.spread, old = prior.sample(q.add(vec2(e, e.mul(0.4)))).x.add(prior.sample(q.sub(vec2(e, e.mul(0.4)))).x).add(prior.sample(q.add(vec2(e.mul(-0.4), e))).x).add(prior.sample(q.sub(vec2(e.mul(-0.4), e))).x).mul(0.25).mul(u.keep).mul(inside).mul(u.fresh.oneMinus());
    const L = S.lean(p, (w) => log2(max(w.z.mul(fine * WIDE / SHEET), 1e-3)).clamp(0, 6)), n1 = texture(foamT, p.div(29)).level(0), n2 = texture(foamT, p.yx.div(8.3).add(0.37)).level(0), F = L.drawn.div(u.high), over = F.sub(u.breaks).sub(0.3).add(n1.b.sub(0.5).mul(1.5)).add(n2.r.sub(0.4).mul(1.1));      // (a crest breaks here and there along its length)
    const sum = old.add(smoothstep(0, 0.9, over).mul(u.churn)).toVar(); for (let i = 0; i < STIRS; i++) { const s = stirred.element(i), d = length(p.sub(s.xy)).div(max(s.z, 0.01)); sum.addAssign(smoothstep(1, 0.35, d).mul(s.w).mul(n2.r.mul(0.9).add(0.45))); }
    return vec4(sum.min(1), F, 0, 1); });
  const qChurn = quadOf(churning(), 'sea, churned');
  S.froth = (p) => { const q = p.sub(u.from).div(WIDE), rim = min(min(q.x, q.y), min(q.x.oneMinus(), q.y.oneMinus())); return vec2(latest.sample(q).x, smoothstep(0.01, 0.12, rim)); };

  // ---- each frame
  let clock = null, turn = 0, stirs = 0; const set = { breaks: 2.4, high: 1, white: 0.5 };
  const into2 = (f) => { const was = renderer.getRenderTarget(), face = renderer.getActiveCubeFace?.() || 0, many = renderer.getMRT(), auto = renderer.autoClear; renderer.setMRT(null); renderer.autoClear = false; try { f(); } finally { renderer.setRenderTarget(was, face); renderer.setMRT(many); renderer.autoClear = auto; } };
  const moment = (t) => {      // the sheets for the two moments on either side of t, and the finer pictures of the sea at t
    const O = S.ocean, q = t / TICK, k = Math.floor(q + 1e-9); for (const [i, want] of [[k & 1, k], [(k + 1) & 1, k + 1]]) { const s = two[i]; if (s.k !== want || s.of !== O) { s.t.image.data.set(O.knot(want).data); s.t.needsUpdate = true; s.k = want; s.of = O; S.sheets++; } }
    const f = Math.max(0, Math.min(1, q - k)); u.mix.value = k & 1 ? 1 - f : f;
    for (let g = 0; g < SQUARES; g++) { const last = g === SQUARES - 1; u.square.value = g; u.per.value = N / O.grids[g].period; if (g < CARRY) { moved.texture.mipmapsAutoUpdate = g === CARRY - 1; renderer.setRenderTarget(moved, g); qMoved.render(renderer); } leans.texture.mipmapsAutoUpdate = last; renderer.setRenderTarget(leans, g); qLeans.render(renderer); } S.drawn++;
  };
  const churn = (dt, eye, fresh) => {
    const cell = WIDE / SHEET, from = [Math.round((eye.x - WIDE / 2) / cell) * cell, Math.round((eye.z - WIDE / 2) / cell) * cell]; u.was.value.copy(u.from.value); u.from.value.set(from[0], from[1]); u.fresh.value = fresh ? 1 : 0; u.keep.value = Math.exp(-dt / 3.4); u.spread.value = Math.min(0.9, 0.35 * dt / cell) / SHEET + 0.25 / SHEET; u.churn.value = Math.min(1, 3 * dt) * (set.white > 0 ? 1 : 0); for (let i = 0; i < STIRS; i++) if (i >= stirs) STIR[i].set(0, 0, 0.01, 0); stirs = 0;
    if (plain) return;      // (a processor draws no foam that stays)
    prior.value = pair[turn].texture; turn ^= 1; renderer.setRenderTarget(pair[turn]); qChurn.render(renderer); latest.value = pair[turn].texture;
  };
  S.stir = (x, z, r, much) => { if (stirs < STIRS && much > 0) STIR[stirs++].set(x, z, r, much); };
  S.set = (O, o = {}) => { S.ocean = O; Object.assign(set, o); u.breaks.value = set.breaks; u.high.value = Math.max(1e-4, set.high); u.raise.value = O.raise; O.grids.forEach((g, i) => PLACE[i].set(g.turn[0], g.turn[1], 1 / g.period, g.period)); clock = null; S.t = null; };
  S.update = (t, eye) => {
    if (!S.ocean || (t === S.t && Math.hypot(eye.x - u.from.value.x - WIDE / 2, eye.z - u.from.value.y - WIDE / 2) < 1)) return; const dt = clock == null ? NaN : t - clock;
    into2(() => { if (!(dt >= 0 && dt < 0.6)) { const back = set.white > 0 && !plain ? 4 : 0; for (let i = 0; i < 9 && back; i++) { const at = Math.max(0, t - back + back * i / 9); moment(at); churn(back / 9, eye, i === 0); } moment(t); churn(0, eye, !back); }      // (a sea that is looked at for the first time has been there before: the last seconds are gone through quickly)
      else { moment(t); churn(Math.min(dt, 0.1), eye, false); } }); clock = t; S.t = t;
  };
  S.textures = { moved, leans, pair, get now() { return pair[turn]; } };
  S.dispose = () => { for (const s of two) s.t.dispose(); for (const r of [moved, leans, ...pair]) r.dispose(); for (const q of [qMoved, qLeans, qChurn]) q.material.dispose(); };
  return S;
}

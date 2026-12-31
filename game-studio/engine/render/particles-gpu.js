// Specks moved by the graphics card (WebGPU): ../parts/sim.js said again in its language, with the same dice and the same six waves of moving air, so that a
// speck of a given number does here what it does there (to within the card's shorter numbers: tests/browser measures it). It is for what is many: snow, rain,
// petals, a hundred thousand and more. Each step also writes down how each speck is to be drawn, in the very records the processor's side writes.
//
//   const p = createCardPool(E, parts, compiled, { seed, cards, bits, quad, bit, how, sheets });      null where it cannot be done
//   p.step(dt, emitter, env)  p.throw(n)  p.show(on)  p.dispose()      p.read() -> { pos, vel } as they are now (for tests)
import { THREE, TSL } from './lib.js';
import { N as NUM, FROM, MEETS, WATER, LOOKS } from '../parts/recipe.js';
import { D, WAVES, cellOf } from '../parts/sim.js';
const { Fn, If, float, int, uint, vec2, vec3, vec4, uniform, instancedArray, instanceIndex, floor, min, max, abs, sin, cos, exp, sqrt, pow, round, length, cross, clamp, mix, select, bool, fract } = TSL;
const TAU = Math.PI * 2;

export function createCardPool(E, V, C, o) {
  const N = Math.max(64, C.most), P = C.P, mesh = C.mesh, per = mesh ? 3 : 4, air = P[NUM.from] === FROM.indexOf('air'), from = FROM[P[NUM.from]], seed = o.seed >>> 0, has = (k) => Math.abs(P[NUM[k]]) > 1e-6, g = (k) => float(P[NUM[k]]), meets = MEETS[P[NUM.meets]], onWater = WATER[P[NUM.water]], { renderer } = E.three;
  const A = instancedArray(N, 'vec4'), B = instancedArray(N, 'vec4'), K = instancedArray(N, 'vec4'), S = instancedArray(N, 'uint'), R = instancedArray(N * per, 'vec4');      // where and how old; how it goes and how long it lasts; how long it has lain; its number; how it is drawn
  { const b = B.value.array, k = K.value.array, s = S.value.array; for (let i = 0; i < N; i++) { b[i * 4 + 3] = -1; k[i * 4] = -1; s[i] = air ? (i + 4294967296 - N) >>> 0 : i; } }
  const cov = V.covers ||= { buf: instancedArray(64 * 64, 'vec2'), version: -1 };      // what lies overhead and the water's height, shared by all (../parts/cover.js)
  const u = { dt: uniform(0), time: uniform(0), at: uniform(new THREE.Vector3()), q: uniform(new THREE.Vector4(0, 0, 0, 1)), vel: uniform(new THREE.Vector3()), k: uniform(1), born: uniform(0, 'uint'), slot: uniform(0, 'uint'), start: uniform(0, 'uint'), want: uniform(0, 'uint'), low: uniform(0), gravity: uniform(9.81), wind: uniform(new THREE.Vector2()), eye: uniform(new THREE.Vector3()), floor: uniform(0), cell: uniform(0.4), tint: uniform(new THREE.Vector3(1, 1, 1)) };
  // ---- the dice (sim.js stir, dice)
  const stir = (v) => { const a = v.mul(uint(747796405)).add(uint(2891336453)).toVar(), w = a.shiftRight(a.shiftRight(uint(28)).add(uint(4))).bitXor(a).mul(uint(277803737)).toVar(); return w.shiftRight(uint(22)).bitXor(w); };
  const dice = (n, k) => float(stir(n.mul(uint(1597334677)).bitXor(uint(Math.imul(k + 1, 3812015801) >>> 0)).bitXor(uint(seed)))).div(4294967296);
  const gust = (p) => sin(u.time.mul(0.6).add(p.x.mul(0.07)).add(p.z.mul(0.05))).mul(0.42).add(sin(u.time.mul(1.7).add(p.x.mul(0.31)).sub(p.z.mul(0.23))).mul(0.2)).add(1);
  const swirl = (p) => { let v = vec3(0); const w = float(P[NUM.wave]).div(u.k), t = u.time.mul(sqrt(w)).mul(1.6); for (const W of WAVES) v = v.add(vec3(...W.a).mul(cos(p.x.mul(W.k[0]).add(p.y.mul(W.k[1])).add(p.z.mul(W.k[2])).mul(w).add(t.mul(W.w)).add(W.p)))); return v.mul(P[NUM.swirl]).mul(sqrt(u.k)); };
  const turned = (v) => { const t = cross(u.q.xyz, v).mul(2); return v.add(t.mul(u.q.w)).add(cross(u.q.xyz, t)); };
  const land = (p) => { const i = int(floor(p.x.div(u.cell))).bitAnd(int(63)), j = int(floor(p.z.div(u.cell))).bitAnd(int(63)); return cov.buf.element(j.mul(int(64)).add(i)); };      // (x: solid, y: water)
  const three = (a, b, c, t) => mix(mix(a, b, clamp(t.mul(2), 0, 1)), c, clamp(t.mul(2).sub(1), 0, 1));

  const kernel = Fn(() => {
    const i = instanceIndex, a0 = A.element(i).toVar(), b0 = B.element(i).toVar(), pos = a0.xyz.toVar(), age = a0.w.toVar(), vel = b0.xyz.toVar(), life = b0.w.toVar(), lie = K.element(i).x.toVar(), n = S.element(i).toVar(), fresh = bool(false).toVar(), goes = bool(true).toVar(), k = u.k;
    if (air) If(life.lessThan(0).and(i.lessThan(u.want)), () => { n.addAssign(uint(N)); fresh.assign(true); goes.assign(false); });
    else { const rel = i.add(uint(N)).sub(u.slot).mod(uint(N)).toVar(); If(rel.lessThan(u.born), () => { n.assign(u.start.add(rel)); fresh.assign(true); }); }
    const d = (w) => dice(n, w);
    If(fresh, () => {      // (sim.js birth)
      const a = d(D.a).toVar(), b = d(D.b).toVar(), c = d(D.c).toVar(), size = vec3(P[NUM.sx], P[NUM.sy], P[NUM.sz]).mul(k), root = sqrt(k), t = a.mul(TAU); let p = vec3(0);
      if (from === 'line') p = vec3(a.sub(0.5).mul(size.x), 0, 0); else if (from === 'ring') p = vec3(sin(t).mul(size.x).div(2), b.sub(0.5).mul(size.y), cos(t).mul(size.z).div(2)); else if (from === 'disc') { const r = sqrt(b); p = vec3(sin(t).mul(r).mul(size.x).div(2), c.sub(0.5).mul(size.y), cos(t).mul(r).mul(size.z).div(2)); }
      else if (from === 'box') p = vec3(a.sub(0.5), b.sub(0.5), c.sub(0.5)).mul(size); else if (from === 'ground') p = vec3(a.sub(0.5).mul(size.x), 0, c.sub(0.5).mul(size.z)); else if (from === 'ball') { const h = b.mul(2).sub(1), r = pow(c, 1 / 3), q = sqrt(float(1).sub(h.mul(h))); p = vec3(sin(t).mul(q), h, cos(t).mul(q)).mul(r).mul(size).div(2); }
      const w = [P[NUM.wx], P[NUM.wy], P[NUM.wz]], ty = Math.abs(w[1]) < 0.9, e = ty ? [w[2], 0, -w[0]] : [0, w[2], -w[1]], l = Math.hypot(...e) || 1, ex = e.map((v) => v / l), gx = [w[1] * ex[2] - w[2] * ex[1], w[2] * ex[0] - w[0] * ex[2], w[0] * ex[1] - w[1] * ex[0]];
      const cc = float(1).sub(d(D.cone).mul(1 - Math.cos(P[NUM.cone]))).toVar(), cs = sqrt(max(float(1).sub(cc.mul(cc)), 0)), f = d(D.round).mul(TAU).toVar(), sp = mix(g('speed0'), g('speed1'), d(D.speed)).mul(root); let v = vec3(...w).mul(cc).add(vec3(...ex).mul(cos(f).mul(cs))).add(vec3(...gx).mul(sin(f).mul(cs))).mul(sp);
      if (has('out')) { const pl = length(p.xz), dir = select(pl.greaterThan(1e-4), p.xz.div(max(pl, 1e-4)), vec2(sin(f), cos(f))); v = v.add(vec3(dir.x, 0, dir.y).mul(P[NUM.out]).mul(root)); }
      if (air) { const top = u.floor.add(size.y); pos.assign(vec3(u.eye.x.add(a.sub(0.5).mul(size.x)), mix(top.sub(b.mul(size.y).mul(0.08)), u.floor.add(b.mul(size.y)), u.low), u.eye.z.add(c.sub(0.5).mul(size.z)))); }
      else { pos.assign(u.at.add(turned(p.add(vec3(P[NUM.ax], P[NUM.ay], P[NUM.az]).mul(k))))); if (from === 'ground') { const L = land(pos); pos.y.assign(max(L.x, L.y).add(k.mul(P[NUM.ay]))); } v = turned(v); }
      vel.assign(v.add(u.vel)); age.assign(0); lie.assign(-1); life.assign(mix(g('life0'), g('life1'), d(D.life)));
    });
    If(life.greaterThanEqual(0).and(goes), () => {      // (sim.js move)
      If(lie.greaterThanEqual(0), () => {
        lie.addAssign(u.dt); const W = land(pos).y; If(W.greaterThan(-1e8).and(W.greaterThanEqual(pos.y.sub(0.05))), () => { const s = gust(pos).mul(0.05 * P[NUM.wind]); pos.assign(vec3(pos.x.add(u.wind.x.mul(s).mul(u.dt)), W.add(0.004), pos.z.add(u.wind.y.mul(s).mul(u.dt)))); }); If(lie.greaterThanEqual(g('rest')), () => { life.assign(-1); });
      }).Else(() => {
        age.addAssign(u.dt); const was = pos.y.toVar(); let f = vec3(0, u.gravity.mul(-P[NUM.gravity]), 0); if (has('pull')) f = f.add(u.at.add(vec3(P[NUM.ax], P[NUM.ay], P[NUM.az]).mul(k)).sub(pos).mul(P[NUM.pull]));
        let w = vec3(0); if (has('wind')) { const s = gust(pos).mul(P[NUM.wind]); w = w.add(vec3(u.wind.x.mul(s), 0, u.wind.y.mul(s))); } if (has('swirl')) w = w.add(swirl(pos));
        if (has('flutter')) { const t = d(D.round).mul(TAU), s = sin(age.mul(d(D.spin).mul(2.6).add(3.4)).add(d(D.phase).mul(TAU))).mul(P[NUM.flutter]); w = w.add(vec3(sin(t).mul(s).mul(0.75), abs(s).sub(0.5 * P[NUM.flutter]).mul(0.42), cos(t).mul(s).mul(0.75))); }
        if (P[NUM.drag] > 1e-3) { const h = P[NUM.drag], e = exp(u.dt.mul(-h)), m = float(1).sub(e).div(h), t = w.add(f.div(h)).toVar(); pos.assign(pos.add(t.mul(u.dt)).add(vel.sub(t).mul(m))); vel.assign(t.add(vel.sub(t).mul(e))); } else { pos.assign(pos.add(vel.mul(u.dt)).add(f.mul(u.dt.mul(u.dt).mul(0.5)))); vel.assign(vel.add(f.mul(u.dt))); }
        if (air) { const s = vec2(P[NUM.sx], P[NUM.sz]).mul(k), c = pos.xz.sub(round(pos.xz.sub(u.eye.xz).div(s)).mul(s)); pos.x.assign(c.x); pos.z.assign(c.y); } else If(age.greaterThanEqual(life), () => { life.assign(-1); });
        const L = land(pos).toVar(), done = bool(false).toVar();
        if (onWater !== 'nothing') If(L.y.greaterThan(-1e8).and(pos.y.lessThanEqual(L.y)).and(was.greaterThan(L.y.sub(0.4))), () => { if (onWater === 'ends') life.assign(-1); else { pos.y.assign(L.y.add(0.004)); vel.assign(vec3(0)); lie.assign(0); } done.assign(true); });
        if (meets !== 'nothing') { const r = meets === 'bounces' ? k.mul(P[NUM.big0] * 0.3) : float(0.002); If(done.not().and(pos.y.lessThan(L.x.add(r))), () => { if (meets === 'ends') life.assign(-1); else { pos.y.assign(L.x.add(r)); if (meets === 'settles') { const c = u.cell, low = min(min(land(pos.add(vec3(c, 0, 0))).x, land(pos.sub(vec3(c, 0, 0))).x), min(land(pos.add(vec3(0, 0, c))).x, land(pos.sub(vec3(0, 0, c))).x)); vel.assign(vec3(0)); lie.assign(0); If(low.lessThan(L.x.sub(0.3)), () => { life.assign(-1); }); } else { If(abs(vel.y).lessThan(0.35).and(vel.x.mul(vel.x).add(vel.z.mul(vel.z)).lessThan(0.05)), () => { vel.assign(vec3(0)); }).Else(() => { const s = 0.55 + 0.45 * P[NUM.bounce]; vel.assign(vec3(vel.x.mul(s), abs(vel.y).mul(P[NUM.bounce]), vel.z.mul(s))); }); } } }); }
        else if (air) If(pos.y.lessThan(u.floor.sub(2)), () => { life.assign(-1); });
      });
    });
    A.element(i).assign(vec4(pos, age)); B.element(i).assign(vec4(vel, life)); K.element(i).assign(vec4(lie, 0, 0, 0)); S.element(i).assign(n);
    // ---- how it is drawn (sim.js cards, meshes)
    const r0 = i.mul(uint(per)); If(life.lessThan(0), () => { R.element(r0).assign(vec4(0, -1e5, 0, 0)); }).Else(() => {
      const s = air ? min(age.div(max(life, 0.01)), 0.5) : min(age.div(life), 1), sm = (t) => t.mul(t).mul(t.mul(-2).add(3)), down = lie.greaterThanEqual(0); let f = air ? min(age.mul(mesh ? 2 : 3), 1) : (() => { let q = float(1); if (P[NUM.fadeIn] > 0) q = q.mul(sm(clamp(s.div(P[NUM.fadeIn]), 0, 1))); if (P[NUM.fadeOut] > 0) q = q.mul(sm(clamp(float(1).sub(s).div(P[NUM.fadeOut]), 0, 1))); return q; })();
      const left = min(g('rest').sub(lie).div(Math.max(0.2, P[NUM.rest] * (mesh ? 0.2 : 0.35))), 1); f = mesh ? select(down, left, f) : select(down, f.mul(left), f); if (has('blink')) { const b = fract(age.mul(P[NUM.blink]).add(d(D.phase))); f = f.mul(select(b.lessThan(0.08), b.div(0.08), select(b.lessThan(0.45), pow(max(float(0.45).sub(b).div(0.37), 0), 1.6), 0))); }
      const big = mix(g('big0'), g('big1'), d(D.big)).mul(three(g('grow0'), g('grow1'), g('grow2'), s)).mul(k), tone = d(D.tone).sub(0.5).mul(P[NUM.vary] * 1.6).add(1), warm = d(D.hue).sub(0.5).mul(P[NUM.vary] * 0.5), col = vec3(three(g('r0'), g('r1'), g('r2'), s).mul(warm.add(1)), three(g('g0'), g('g1'), g('g2'), s), three(g('b0'), g('b1'), g('b2'), s).mul(float(1).sub(warm))).mul(tone).mul(u.tint);
      if (mesh) {
        const flat = select(down, min(lie.mul(5), 1), 0), rate = mix(g('turn0'), g('turn1'), d(D.spin)), wv = d(D.spin).mul(2.6).add(3.4), rock = sin(age.mul(wv).add(d(D.phase).mul(TAU)).add(0.6)).mul(Math.min(1.2, P[NUM.flutter] * 0.9)), spin = rate.mul(age).add(d(D.turn).mul(TAU)).mul(float(1).sub(flat)), tip = rock.mul(float(1).sub(flat)).add(flat.mul(d(D.cell).sub(0.5)).mul(0.3));
        const a = d(D.phase).mul(TAU / 2), b = tip.add(spin).div(2), c = d(D.hue).sub(0.5).mul(0.2).mul(float(1).sub(flat)), sy = sin(a), cy = cos(a), sx = sin(b), cx = cos(b), sz = sin(c), cz = cos(c), q = vec4(cy.mul(sx).mul(cz).add(sy.mul(cx).mul(sz)), sy.mul(cx).mul(cz).sub(cy.mul(sx).mul(sz)), cy.mul(cx).mul(sz).sub(sy.mul(sx).mul(cz)), cy.mul(cx).mul(cz).add(sy.mul(sx).mul(sz)));
        R.element(r0).assign(vec4(pos, big.mul(f))); R.element(r0.add(uint(1))).assign(q); R.element(r0.add(uint(2))).assign(vec4(col, 1));
      } else {
        const [cell0, cells] = cellOf(P[NUM.look]), glow = P[NUM.glow], st = select(down, 0, P[NUM.stretch]), turn = select(d(D.turn).lessThan(0.5), -1, 1).mul(mix(g('turn0'), g('turn1'), d(D.spin))).mul(age).add(P[NUM.turn1] || P[NUM.look] < 2 ? d(D.phase).mul(TAU) : 0), tall = Math.abs(P[NUM.tall] - 1) > 1e-3 ? big.mul(P[NUM.tall] - 1).add(1e-3) : float(0);
        R.element(r0).assign(vec4(pos, select(f.lessThan(0.003), 0, big))); R.element(r0.add(uint(1))).assign(vec4(vel.x.mul(st), vel.y.mul(st).add(tall), vel.z.mul(st), turn)); R.element(r0.add(uint(2))).assign(vec4(col.mul(glow > 0 ? glow : 1), min(f.mul(P[NUM.cover]), 1)));
        R.element(r0.add(uint(3))).assign(vec4(float(cell0).add(floor(d(D.cell).mul(cells))), s.mul(P[NUM.wear]), glow > 0 ? Math.min(1, 0.55 + glow * 0.1) : 0, floor(k.mul(P[NUM.soft] * 64)).add(P[NUM.lit] > 0 ? 0.5 + 0.49 * P[NUM.lit] : 0)));
      }
    });
  })().compute(N);
  kernel.setName('specks ' + LOOKS[P[NUM.look]]);

  const at = instanceIndex.mul(uint(per)), src = Array.from({ length: per }, (_, i) => R.element(at.add(uint(i)))), geo = mesh ? o.bit(LOOKS[P[NUM.look]]) : o.quad(), mat = mesh ? o.bits(src, o.how) : o.cards(src, o.how), M = new THREE.Mesh(geo, mat); geo.instanceCount = N; M.frustumCulled = false; M.matrixAutoUpdate = false; M.renderOrder = mesh ? 4 : 8; M.name = 'specks: on the card'; M.visible = false; (V.apart ? V.scene : V.group).add(M);
  const S0 = { compute: true, C, P, most: N, mesh, owed: 0, next: 0, slot: 0, begun: false, cycles: 0, clock: 0, idle: 0, lives: true, pending: 0, kernel, tag: C.tag };
  // the map of what lies overhead goes over to the card when it has changed (and the water's height with it)
  const cover = (env) => { const M = V.cover, a = cov.buf.value.array; if (!M || E.benched) { if (cov.version !== -2) { for (let i = 0; i < 4096; i++) { a[i * 2] = 0; a[i * 2 + 1] = -1e9; } cov.buf.value.needsUpdate = true; cov.version = -2; } return; } u.cell.value = M.cell; if (cov.version === M.version && cov.map === M) return; const c = M.cell, ci = Math.floor(env.eye[0] / c), cj = Math.floor(env.eye[2] / c); for (let j = cj - 32; j < cj + 32; j++) for (let i = ci - 32; i < ci + 32; i++) { const q = ((j & 63) * 64 + (i & 63)) * 2, x = (i + 0.5) * c, z = (j + 0.5) * c; a[q] = M.at(x, z); a[q + 1] = V.waterAt(x, z); } cov.buf.value.needsUpdate = true; cov.version = M.version; cov.map = M; };
  const run = (dt, e, env, time) => { u.dt.value = dt; u.time.value = time; u.at.value.set(e.at[0], e.at[1], e.at[2]); if (e.q) u.q.value.set(e.q[0], e.q[1], e.q[2], e.q[3]); if (e.vel) u.vel.value.set(e.vel[0], e.vel[1], e.vel[2]); u.k.value = e.k ?? 1; u.gravity.value = env.gravity; u.wind.value.set(env.wind[0], env.wind[1]); u.eye.value.set(env.eye[0], env.eye[1], env.eye[2]); u.floor.value = env.floor; if (e.tint) u.tint.value.set(e.tint[0], e.tint[1], e.tint[2]);
    if (air) { u.want.value = e.on === false ? 0 : Math.min(N, Math.round(N * (e.amount ?? 1))); u.low.value = S0.begun ? 0 : 1; S0.begun = true; }
    else { let n = S0.pending; S0.pending = 0; if (e.on !== false) { if (C.burst && !e.waits && (S0.cycles === 0 || (C.every > 0 && S0.clock >= S0.cycles * C.every))) { S0.cycles++; n += Math.round(C.burst * Math.min(4, e.amount ?? 1)); } S0.owed += C.rate * (e.amount ?? 1) * dt; const m = Math.floor(S0.owed); S0.owed -= m; n += m; } n = Math.min(n, N); u.born.value = n; u.slot.value = S0.slot; u.start.value = S0.next >>> 0; S0.slot = (S0.slot + n) % N; S0.next += n; S0.idle = n ? 0 : S0.idle + dt; S0.lives = S0.idle < C.lasts + 0.5 || e.on !== false; }
    S0.clock += dt; renderer.compute(kernel); };
  S0.step = (dt, e, env) => { if (dt <= 0) return; cover(env); const d = Math.min(dt, 0.1), parts = Math.ceil(d / 0.034); for (let i = 0; i < parts; i++) run(d / parts, e, env, E.time - d + d * (i + 1) / parts); };
  S0.warm = (e, env) => { if (air || !(C.rate > 0)) return; cover(env); const secs = Math.min(12, C.lasts), step = 0.12; for (let s = secs; s > 0; s -= step) run(step, e, env, E.time - s); };
  S0.throw = (n) => { S0.pending += n; }; S0.clear = () => {}; S0.show = (on) => { M.visible = !!on; };
  S0.read = async () => { const a = new Float32Array(await renderer.getArrayBufferAsync(A.value)), b = new Float32Array(await renderer.getArrayBufferAsync(B.value)), n = new Uint32Array(await renderer.getArrayBufferAsync(S.value)); return { a, b, n }; };
  S0.dispose = () => { M.removeFromParent(); geo.dispose(); mat.dispose(); kernel.dispose?.(); for (const b of [A, B, K, S, R]) b.value.dispose?.(); };
  return S0;
}

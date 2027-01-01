// The maths of a page (text.js) written for a graphics card: step for step what eval.js works out on a processor. From it a surface can be found by going along a line of sight (march.js), and what it is made of can be drawn as fine as one looks.
//   const N = nodesOf(F);      N.map(p) -> metres to the nearest surface      N.look(p) -> vec4(metres, made of look a, of look b, how far over to b)      N.normal(p, e)      N.paint(p, n, from) -> { color, rough, metal, glow, normal }: Fn's of three/tsl
import { THREE, TSL } from '../render/lib.js';
import { noiseCube, OCT, N as SIDE, P as BUMPS } from './noise.js';
import { rotOf, ROUNDS } from './eval.js';
import { RAD } from './text.js';
const { Fn, If, abs, acos, atan, clamp, cos, dot, exp, float, floor, fract, length, max, min, mix, normalize, sin, smoothstep, sqrt, texture3D, vec2, vec3, vec4, select, step, cross, dFdx, dFdy } = TSL, PI = Math.PI, FAR = 1e5; void acos; void exp; void step; void cross;
let cube = null;
export function noiseTexture() { if (cube) return cube; const { data } = noiseCube(), half = new Uint16Array(data.length); for (let i = 0; i < data.length; i++) half[i] = THREE.DataUtils.toHalfFloat(data[i]); cube = new THREE.Data3DTexture(half, SIDE, SIDE, SIDE); cube.format = THREE.RedFormat; cube.type = THREE.HalfFloatType; cube.minFilter = cube.magFilter = THREE.LinearFilter; cube.wrapS = cube.wrapT = cube.wrapR = THREE.RepeatWrapping; cube.unpackAlignment = 2; cube.needsUpdate = true; return cube; }

export function nodesOf(F, cardOf = 60) {
  const tex = noiseTexture(), noise = (p) => texture3D(tex, p.div(BUMPS)).level(0).r, fbm = (p) => { let s = null; for (const [f, a, i, j, k] of OCT) { const n = noise(p.mul(f).add(vec3(i, j, k))).mul(a); s = s ? s.add(n) : n; } return s; }, fine = (p) => noise(p).mul(0.6).add(noise(p.mul(2.03).add(3.1)).mul(0.4));
  const len = (a, b) => length(vec2(a, b)), box2 = (a, b) => length(max(vec2(a, b), 0)).add(min(max(a, b), 0)), v3 = (a) => vec3(...a), rnd = (x) => floor(x.add(0.5));
  const DIST = {
    ball: ([r]) => (p) => length(p).sub(r),
    box: (v, r) => (p) => { const q = abs(p).sub(v3(v.map((s) => Math.max(0, s / 2 - r)))).toVar(); return length(max(q, 0)).add(min(max(q.x, max(q.y, q.z)), 0)).sub(r); },
    torus: ([R, t]) => (p) => len(length(p.xz).sub(R), p.y).sub(t),
    cylinder: ([R, h], r) => (p) => box2(length(p.xz).sub(Math.max(0, R - r)), abs(p.y).sub(Math.max(0, h / 2 - r))).sub(r),
    capsule: ([R, h]) => { const k = Math.max(0, h / 2 - R); return (p) => length(vec3(p.x, p.y.sub(clamp(p.y, -k, k)), p.z)).sub(R); },
    cone: ([r1, h2, r2]) => { const h = h2 / 2, kx = r2 - r1, ky = 2 * h, kk = kx * kx + ky * ky; return (p) => { const q = length(p.xz).toVar(), ca = q.sub(min(q, select(p.y.lessThan(0), float(r1), float(r2)))).toVar(), cb = abs(p.y).sub(h).toVar(), t = clamp(float(r2).sub(q).mul(kx).add(float(h).sub(p.y).mul(ky)).div(kk), 0, 1).toVar(), dx = q.sub(r2).add(t.mul(kx)).toVar(), dy = p.y.sub(h).add(t.mul(ky)).toVar(); return select(dx.lessThan(0).and(cb.lessThan(0)), float(-1), float(1)).mul(sqrt(min(ca.mul(ca).add(cb.mul(cb)), dx.mul(dx).add(dy.mul(dy))))); }; },
    egg: (v) => (p) => { const k0 = length(p.div(v3(v))).toVar(), k1 = length(p.div(v3(v.map((s) => s * s)))).toVar(); return select(k1.lessThan(1e-9), float(-Math.min(...v)), k0.mul(k0.sub(1)).div(max(k1, 1e-9))); },
    prism: ([n0, R, h], r) => { const n = Math.round(n0), s = PI / n, ap = R * Math.cos(s); return (p) => { const q = length(p.xz).toVar(), a = atan(p.x, p.z).toVar(), t = a.sub(rnd(a.div(2 * s)).mul(2 * s)).toVar(), u = q.mul(cos(t)).sub(ap - r).toVar(), v = abs(q.mul(sin(t))).sub(R * Math.sin(s)).toVar(), side = select(u.greaterThan(0).and(v.greaterThan(0)), len(u, v), u); return box2(side, abs(p.y).sub(h / 2 - r)).sub(r); }; },
    octa: ([s]) => (p) => { const q = abs(p); return q.x.add(q.y).add(q.z).sub(s).mul(0.57735); },
    link: ([le, R, t]) => (p) => len(len(p.x, max(abs(p.y).sub(le / 2), 0)).sub(R), p.z).sub(t),
    arch: ([w, h, d, t]) => { const R = w / 2 - t / 2, leg = Math.max(0, h - w / 2), y0 = -h / 2 + leg; return (p) => { const v = p.y.sub(y0).toVar(), u = select(v.greaterThan(0), abs(len(p.x, v).sub(R)).sub(t / 2), box2(abs(abs(p.x).sub(R)).sub(t / 2), v.negate().sub(leg))); return box2(u, abs(p.z).sub(d / 2)); }; },
    ground: () => (p) => p.y,
    hills: ([h, s]) => { const k = 1 / Math.sqrt(1 + (h / s * 3.2) ** 2); return (p) => p.y.sub(fbm(vec3(p.x.div(s), 0.5, p.z.div(s))).mul(h * 1.25)).mul(k); },
  };
  const m289 = (x) => x.sub(floor(x.div(289)).mul(289)), perm = (x) => { const y = x.toVar(); return m289(y.mul(34).add(10).mul(y)); };
  const spin = (x, z, a) => { const c = cos(a), q = sin(a); return [c.mul(x).sub(q.mul(z)), q.mul(x).add(c.mul(z))]; };
  // `want`: whether what it is made of is asked for as well
  const place = (e, inner) => {
    const m = e.m, at = m.at, M = m.turn ? rotOf(m.turn) : null, sc = m.scale?.[0] ?? 1, st = m.stretch, ev = m.every, tm = m.times, vr = m.vary?.[0] || 0, rg = m.ring, tw = (m.twist?.[0] || 0) * RAD, tp = m.taper?.[0] || 0, mi = m.mirror || '', sh = m.shell?.[0], ro = m.rough, rd = m.round && !ROUNDS.has(e.kind) ? m.round[0] : 0, roK = ro ? 1 / (1 + ro[0] / ro[1] * 1.6) : 1, lone = !!(ev && (vr > 0 || e.kids)), least = st ? Math.min(...st) : 1, twK = tw ? 1 / Math.sqrt(1 + (tw * Math.min(60, cardOf)) ** 2) : 1;
    if (!Object.keys(m).some((k) => k !== 'as' && k !== 'blend' && !(k === 'round' && ROUNDS.has(e.kind)))) return inner;
    return (P, want) => {
      let q = P; if (mi) q = vec3(mi.includes('x') ? abs(P.x) : P.x, mi.includes('y') ? abs(P.y) : P.y, mi.includes('z') ? abs(P.z) : P.z); if (at) q = q.sub(v3(at)); if (M) { const r = q.toVar(); q = vec3(dot(r, vec3(M[0], M[3], M[6])), dot(r, vec3(M[1], M[4], M[7])), dot(r, vec3(M[2], M[5], M[8]))); } if (sc !== 1) q = q.div(sc); const p = q.toVar(); let edge = null; const cell = ev || rg ? vec3(0).toVar() : null;
      if (ev) { const f = (v, s, n) => { if (!(s > 0)) return float(0); let i = floor(v.div(s).add(0.5 + (tm ? (n - 1) / 2 : 0))); if (tm) i = clamp(i, 0, n - 1).sub((n - 1) / 2); return i; }; cell.assign(vec3(f(p.x, ev[0], tm?.[0]), f(p.y, ev[1], tm?.[1]), f(p.z, ev[2], tm?.[2]))); p.subAssign(cell.mul(v3(ev))); if (lone) for (const [c, i] of [['x', 0], ['y', 1], ['z', 2]]) if (ev[i] > 0) { const u = float(ev[i] / 2).sub(abs(p[c])), g = tm ? select(u.lessThan(0), float(FAR), u.add(ev[i] * 0.12)) : u.add(ev[i] * 0.12); edge = edge ? min(edge, g) : g; } if (edge && tm) edge = edge.add(length(max(abs(p).sub(v3(ev.map((s) => (s > 0 ? s / 2 : 1e6)))), 0))); if (edge) edge = edge.toVar(); }
      if (rg) { const s = PI * 2 / rg[0], i = floor(atan(p.x, p.z).div(s).add(0.5)).toVar(), a = i.mul(-s).toVar(), c = cos(a).toVar(), h = sin(a).toVar(), u = c.mul(p.x).add(h.mul(p.z)).toVar(), v = c.mul(p.z).sub(h.mul(p.x)).toVar(); p.x.assign(u); p.z.assign(v.sub(rg[1])); cell.z.addAssign(i); if (e.kids || vr > 0) { const g = max(len(u, v).mul(Math.sin(s / 2)).sub(abs(u)), 0).add(rg[1] * s * 0.12); edge = (edge ? min(edge, g) : g).toVar(); } }
      let k2 = null; if (vr > 0) { const base = m289(floor((cell ? cell : vec3(0)).mul(2).add(0.5))).toVar(), b = perm(m289(perm(m289(perm(base.x).add(base.y))).add(base.z))).toVar(), R = [17, 71, 113].map((n) => perm(b.add(n)).div(289).toVar()); if (ev && ev[0] > 0) p.x.subAssign(R[1].sub(0.5).mul(0.5 * vr * ev[0])); if (ev && ev[2] > 0) p.z.subAssign(R[2].sub(0.5).mul(0.5 * vr * ev[2])); const [u, v] = spin(p.x, p.z, R[0].sub(0.5).mul(2 * PI * vr)).map((n) => n.toVar()); k2 = R[1].mul(0.6).add(R[2].mul(0.4)).sub(0.5).mul(0.9 * vr).add(1).toVar(); p.assign(vec3(u, p.y, v).div(k2)); }
      if (st) p.divAssign(v3(st)); let tk = null; if (tp) { tk = clamp(float(1).sub(p.y.mul(tp)), 0.05, 20).toVar(); p.x.divAssign(tk); p.z.divAssign(tk); } if (tw) { const [u, v] = spin(p.x, p.z, p.y.mul(tw)).map((n) => n.toVar()); p.x.assign(u); p.z.assign(v); }
      const r = inner(p, want), d = r.d.toVar(); if (tk) d.mulAssign(min(tk, 1).mul(0.9)); if (tw) d.mulAssign(twK); if (rd) d.subAssign(rd); if (sh) d.assign(abs(d).sub(sh / 2));
      if (ro) { const s = smoothstep(ro[0], ro[0] * 3.5 + 1e-9, d).toVar(); d.subAssign(s.mul(ro[0])); If(s.lessThan(1), () => { d.addAssign(fbm(p.div(ro[1])).mul(s.oneMinus()).mul(ro[0])); }); d.mulAssign(roK); } let o = least === 1 ? d : d.mul(least); if (k2) o = o.mul(k2); if (edge) o = min(o, edge); if (sc !== 1) o = o.mul(sc); return { ...r, d: o };
    };
  };
  const build = (e) => {
    if (!e.kids) { const r = e.m.round && ROUNDS.has(e.kind) ? Math.min(e.m.round[0], ...(e.kind === 'box' ? e.v.map((v) => v / 2) : e.kind === 'cylinder' ? [e.v[0], e.v[1] / 2] : [e.v[1] * 0.5, e.v[2] / 2])) : 0, g = DIST[e.kind](e.v, r), l = float(e.look); return place(e, (p) => ({ d: g(p), a: l, b: l, w: float(0) })); }
    const kids = e.kids.map((k) => ({ f: build(k), op: k.op, k: k.m.blend?.[0] || 0, own: !!k.m.as }));
    return place(e, (p, want) => {
      let d = null, L = null; const take = (r) => vec3(r.a, r.b, r.w); for (const K of kids) { if (!d && K.op !== 'add') continue; const r = K.f(p, want); if (!d) { d = r.d.toVar(); if (want) L = take(r).toVar(); continue; } const q = r.d.toVar(), k = K.k;
        if (K.op === 'add') { if (k > 0) { const h = clamp(q.sub(d).div(k).mul(0.5).add(0.5), 0, 1).toVar(); if (want) { const R = take(r).toVar(), one = select(L.z.greaterThan(0.5), L.y, L.x).toVar(), two = select(R.z.greaterThan(0.5), R.y, R.x).toVar(); If(h.lessThan(0.001), () => { L.assign(R); }).ElseIf(h.lessThan(0.999), () => { If(one.equal(two), () => { L.assign(vec3(one, one, 0)); }).ElseIf(h.greaterThan(0.5), () => { L.assign(vec3(one, two, float(1).sub(h))); }).Else(() => { L.assign(vec3(two, one, h)); }); }); } d.assign(mix(q, d, h).sub(h.mul(h.oneMinus()).mul(k))); } else { if (want) { const R = take(r); If(q.lessThan(d), () => { L.assign(R); }); } d.assign(min(d, q)); } }
        else { const g = K.op === 'cut' ? q.negate() : q; if (k > 0) { const h = clamp(float(0.5).sub(d.sub(g).div(k).mul(0.5)), 0, 1).toVar(); if (want && K.own) { const R = take(r); If(h.greaterThan(0.5), () => { L.assign(R); }); } d.assign(mix(d, g, h).add(h.mul(h.oneMinus()).mul(k))); } else { if (want && K.own) { const R = take(r); If(g.greaterThan(d), () => { L.assign(R); }); } d.assign(max(d, g)); } } }
      if (!d) d = float(FAR); return { d, a: want && L ? L.x : float(0), b: want && L ? L.y : float(0), w: want && L ? L.z : float(0) };
    });
  };
  const root = build(F.root), O = {}; O.map = Fn(([p]) => root(p.toVar(), false).d); O.look = Fn(([p]) => { const r = root(p.toVar(), true); return vec4(r.d, r.a, r.b, r.w); });
  O.normal = Fn(([p, e]) => { const a = vec3(1, -1, -1), b = vec3(-1, -1, 1), c = vec3(-1, 1, -1), d = vec3(1, 1, 1); return normalize(a.mul(O.map(p.add(a.mul(e)))).add(b.mul(O.map(p.add(b.mul(e))))).add(c.mul(O.map(p.add(c.mul(e))))).add(d.mul(O.map(p.add(d.mul(e)))))); });

  // ---- what each look is like at a place: its two colours by its pattern, how rough, how metal, how it glows; and the height of its grain, for the light to catch on
  const col = (h) => { const c = new THREE.Color(h); return vec3(c.r, c.g, c.b); };
  const pattern = (L, p, n) => {      // -> { k: 0 the first colour, 1 the second; h: how high, about 0..1 }
    const q = p.div(L.size).toVar(); if (L.kind === 'plain') return { k: fine(q).mul(0.18).add(0.25), h: float(0) };
    if (L.kind === 'grain') { const big = fbm(q.div(3)), s = fbm(q.mul(2.2)); return { k: clamp(float(0.42).sub(big.mul(0.75)).sub(s.mul(0.55)), 0, 1), h: s.add(fine(q.mul(7)).mul(0.35)) }; }
    if (L.kind === 'veins') { const w = fbm(q.div(2.4)).mul(2.6), v = abs(sin(q.x.add(q.y.mul(0.7)).add(q.z.mul(0.5)).add(w).mul(1.7))); return { k: v.oneMinus().pow(7).mul(0.9).add(fine(q).mul(0.10).add(0.06)), h: float(0) }; }
    if (L.kind === 'rings') { const r = length(vec2(q.x.add(fine(vec3(q.x, q.y.mul(0.15), q.z)).mul(0.5)), q.z.mul(0.35))), v = fract(r.mul(1.6)); return { k: smoothstep(0.1, 0.9, v).mul(0.75).add(noise(vec3(q.x.mul(9), q.y.mul(0.7), q.z.mul(9))).mul(0.22)), h: noise(vec3(q.x.mul(14), q.y.mul(0.8), q.z.mul(14))).mul(0.5) }; }
    if (L.kind === 'waves') { const w = sin(q.x.mul(1.3).add(q.z.mul(4.6)).add(fbm(q.div(2)).mul(5))).mul(0.5).add(0.5); return { k: w.mul(0.5).add(fine(q.mul(6)).mul(0.25)).add(0.15), h: w.mul(0.9).add(fine(q.mul(9)).mul(0.18)) }; }
    // bricks and tiles lie on the face one sees: along whichever two ways it is flattest
    const a = abs(n), uvw = select(a.y.greaterThan(max(a.x, a.z)), q.xz, select(a.x.greaterThan(a.z), q.zy, q.xy)).toVar(), brick = L.kind === 'bricks', S = brick ? vec2(1, 0.42) : vec2(1, 1), wide = clamp(max(length(dFdx(uvw)), length(dFdy(uvw))), 0.0001, 0.5).toVar(), row = floor(uvw.y.div(S.y)).toVar(), u = uvw.x.add(brick ? fract(row.mul(0.5)) : float(0)).toVar(), c = vec2(floor(u), row).toVar(), f = vec2(fract(u), fract(uvw.y.div(S.y))).toVar(), e = min(min(f.x, f.x.oneMinus()), min(f.y, f.y.oneMinus()).mul(S.y)), joint = mix(smoothstep(float(0.02).sub(wide.mul(0.5)), float(0.03).add(wide.mul(0.7)), e), float(0.92), smoothstep(0.12, 0.4, wide)).toVar(), own = fract(sin(dot(c, vec2(127.1, 311.7))).mul(43758.5453));
    return { k: mix(float(1.25), own.mul(0.7).add(fine(q.mul(5)).mul(0.3)), joint), h: joint.mul(brick ? 1.2 : 0.35).add(fine(q.mul(8)).mul(brick ? 0.35 : 0.04)) };
  };
  // paint(p, n, far): p where, n which way it faces, far how far off it is seen from (its grain fades before it is finer than a pixel)
  O.paint = (p, n, ids, far) => {
    const color = vec3(0.5).toVar(), more = vec3(1, 0, 0).toVar(), bump = float(0).toVar(), one = Fn(([i, up]) => { const o = vec4(0.5, 0.5, 0.5, 1).toVar(); void i; void up; return o; }); void one;
    const lay = (id, share, to) => { F.looks.forEach((L, i) => { If(id.greaterThan(i - 0.5).and(id.lessThan(i + 0.5)), () => { let top = null; if (L.top) top = smoothstep(L.top[1] - 0.12, L.top[1] + 0.12, n.y.add(fbm(p.mul(0.6)).mul(0.22)).add(fine(p.mul(5)).mul(0.10))).toVar(); const use = (l, w) => { const t = pattern(l, p, n), k = clamp(t.k, 0, 1); to.c.addAssign(mix(col(l.a), col(l.b), k).mul(l.kind === 'bricks' || l.kind === 'tiles' ? mix(float(1), float(0.55), clamp(t.k.sub(1).mul(4), 0, 1)) : 1).mul(w)); to.m.addAssign(vec3(l.rough, l.metal || 0, l.glow || 0).mul(w)); to.h.addAssign(t.h.mul(Math.min(0.05, l.size * 0.035)).mul(w)); }; if (top) { const T = F.looks[L.top[0]]; If(top.lessThan(0.999), () => use(L, top.oneMinus().mul(share))); If(top.greaterThan(0.001), () => use(T, top.mul(share))); } else use(L, share); }); }); };
    color.assign(vec3(0)); more.assign(vec3(0)); const to = { c: color, m: more, h: bump }; lay(ids.y, ids.w.oneMinus(), to); If(ids.w.greaterThan(0.01), () => lay(ids.z, ids.w, to)); void far; return { color, more, bump };
  };
  O.noise = noise; O.fbm = fbm; O.fine = fine; return O;
}

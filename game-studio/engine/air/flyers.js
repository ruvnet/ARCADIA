// Whoever flies under a wing, as they are seen: the wing, themselves hanging beneath it, the leaves that turn where the air rises, and the view of the one who is played. How it flies is wing.js, what the game
// makes of it play/air.js; this only draws it. The scene makes one of these when play starts in a world with such people (scene.js) and lets go of it when play ends.
import { createStance } from '../surf/stance.js';
import { MB } from '../mesh.js';
import { SCHEMA } from '../parts/recipe.js';
import { basis, cross, unit, dot, scale, sub, add } from '../animal/turns.js';
import { clamp, rng } from '../math.js';
const NOBODY = new Float32Array(24), lerp = (a, b, t) => a + (b - a) * t, off = (v, n) => unit(sub(v, scale(n, dot(v, n)))), RAD = Math.PI / 180, round = (a, b) => { let d = (b - a) % 6.283185; if (d > 3.141593) d -= 6.283185; if (d < -3.141593) d += 6.283185; return d; }, SPAN = 4.3;
// The wing: a hawk's outline in cloth over ribs, drawn in at the tips, a short split tail, a bar on two struts beneath. The grip is at the origin, z ahead. An original design
export function wingMesh(p = {}) {
  const mb = new MB(), A = p.color || [0.80, 0.30, 0.10], B = p.stripe || [0.95, 0.88, 0.70], D = A.map((v) => v * 0.45), POLE = [0.34, 0.24, 0.14], nt = 18, nc = 7;
  const lead = (t) => 0.95 - 0.35 * t - 1.05 * t ** 3, chord = (t) => 1.55 * (1 - t) ** 0.62 + 0.20 + 0.14 * Math.abs(Math.sin(t * Math.PI * 4.5)) * (1 - t), at = (s, t, c) => [s * SPAN * t, 1.20 + 0.42 * Math.sin(Math.min(1, t * 1.25) * 1.5708) - 0.50 * t * t + 0.16 * Math.sin(Math.PI * c ** 0.65) * (1 - 0.5 * t), lead(t) - chord(t) * c];
  const hue = (t, c) => (c < 0.16 ? D : t > 0.86 ? D : t > 0.62 && t < 0.80 ? B : t > 0.30 && t < 0.36 ? B : t < 0.10 ? D : A), nor = (a, b, c) => unit(cross(sub(b, a), sub(c, a)));
  for (const s of [-1, 1]) for (let i = 0; i < nt; i++) for (let j = 0; j < nc; j++) { const t0 = i / nt, t1 = (i + 1) / nt, c0 = j / nc, c1 = (j + 1) / nc, P = [at(s, t0, c0), at(s, t1, c0), at(s, t1, c1), at(s, t0, c1)], k = hue((t0 + t1) / 2, (c0 + c1) / 2); let n = nor(P[0], P[1], P[2]); if (n[1] < 0) n = scale(n, -1); const un = k.map((v) => Math.min(1, v * 0.8 + 0.12)); mb.sw = -6; for (const q of [[0, 1, 2], [0, 2, 3]]) { const up = s > 0 ? [q[0], q[2], q[1]] : q, dn = s > 0 ? q : [q[0], q[2], q[1]]; for (const e of up) mb.raw(P[e], n, k, -6); for (const e of dn) mb.raw([P[e][0], P[e][1] - 0.012, P[e][2]], scale(n, -1), un, -6); } }
  mb.sw = 0; const pole = (a, b, r = 0.02, c = POLE) => mb.limb(a, b, r, r * 0.85, c, 6); for (const s of [-1, 1]) { for (const t of [0.02, 0.22, 0.42, 0.62, 0.80]) for (let j = 0; j < 4; j++) { const a = at(s, t, j / 4), b = at(s, t, (j + 1) / 4); a[1] -= 0.03; b[1] -= 0.03; pole(a, b, 0.014); } for (let i = 0; i < 9; i++) pole(at(s, i / 9, 0.01), at(s, (i + 1) / 9 * 0.995, 0.01), 0.032 - 0.0016 * i); pole([s * 0.46, 0, 0.34], [s * 0.10, 1.30, 0.10], 0.018); for (const z of [0.9, -0.7]) pole([s * 0.46, 0, 0.34], at(s, 0.55, z > 0 ? 0.02 : 0.7), 0.005, [0.75, 0.72, 0.66]); const t0 = [0, 1.28, -0.75], t1 = [s * 0.62, 1.34, -1.75], t2 = [s * 0.10, 1.26, -1.42]; for (const [q, n, c] of [[s > 0 ? [t0, t2, t1] : [t0, t1, t2], [0, 1, 0], A], [s > 0 ? [t0, t1, t2] : [t0, t2, t1], [0, -1, 0], B]]) for (const v of q) mb.raw([v[0], v[1] + n[1] * 0.005, v[2]], n, c, -6); }
  pole([-0.50, 0, 0.34], [0.50, 0, 0.34], 0.022); pole([0, 1.24, 0.98], [0, 1.28, -1.30], 0.026); return mb.finish();
}
const LEAF = { schema: SCHEMA, name: 'Leaves in warm air', about: '', layers: [{ name: 'Leaves', from: 'disc', size: [7, 0.5, 7], rate: 13, most: 190, life: [7, 11], way: [0, 1, 0], spread: 10, speed: [2.2, 4.2], gravity: -0.02, drag: 0.05, wind: 0.5, swirl: 3.4, swirlSize: 9, flutter: 0.9, turn: [60, 320], look: 'leaf', big: [0.42, 0.80], color0: [0.86, 0.46, 0.12], color1: [0.80, 0.30, 0.08], color2: [0.88, 0.62, 0.20], vary: 0.35, cover: 1, fade: [0.05, 0.2] }] };

export function createFlyers(E, G) {
  const S = { list: [], calm: false }, rnd = rng(5);
  const put = (T) => { const c = T.c.wing || {}, H = T.walker, mesh = E.prop(wingMesh({ color: c.color, stripe: c.stripe })), D = { T, H, mesh, stance: null, open: 0 }; mesh.castShadow = mesh.receiveShadow = true; mesh.visible = false; S.list.push(D);
    H.drawSurf = (dt, body) => {
      const W = T.wing; if (!W) { mesh.visible = false; return; } const a = E.alpha ?? 1; if (E.paused) dt = 0; body.carry?.(false); body.hidden = H.hidden || T.gone; mesh.visible = !body.hidden; if (body.hidden) { body.pose(null); return; } D.stance ||= createStance(body.rig); if (D.seen !== W) { D.seen = W; D.open = 0; D.stance.reset(); } D.open = Math.min(1, D.open + dt * 3.4);
      const v = Array.from(W.at, (q, i) => lerp(W.was[i], q, a)), f = unit([v[3], v[4], v[5]]), n = off([v[6], v[7], v[8]], f), fast = clamp((W.v - 8) / 14, 0, 1), sway = Math.sin(E.time * 1.7) * 0.02, tall = T.e.p?.tall || 1, hang = 1 - 0.55 * fast;      // (slow, they hang more upright under it; fast, they lie out behind)
      const fb = unit(add(scale(f, 1), scale(n, 0.55 * hang - 0.06 + sway))), nb = off(n, fb), o = [v[0], v[1] + 0.95, v[2]], look = unit(add(f, scale(cross(n, f), v[9] * 0.7)));
      const at = D.stance.step(dt, { x: o[0], y: o[1], z: o[2], f: fb, n: nb, hand: 1, lean: 0, low: 0.3, prone: 0, sits: 0, stroke: 0, still: true, thrown: null, tube: false, air: true, grab: 1, gk: 'superman', up: nb, yaw: null, load: 1, weight: 0, look, tall, deck: 0, rope: 0 }); body.place(at.x, at.y, at.z, at.yaw); body.lit = null; body.pose(NOBODY, 0, D.stance);
      const q = basis(unit(cross(n, f)), n, f), g = add(o, add(scale(f, 0.02), scale(n, 0.02))), k = 0.35 + 0.65 * (1 - (1 - D.open) ** 3); mesh.position.set(g[0], g[1], g[2]); mesh.quaternion.set(q[0], q[1], q[2], q[3]); mesh.scale.set(k, 1, 0.7 + 0.3 * k);
    }; };
  G.air.flyers.forEach(put); S.add = put; S.without = (T) => { const i = S.list.findIndex((D) => D.T === T); if (i < 0) return; E.unprop(S.list[i].mesh); S.list.splice(i, 1); T.walker.drawSurf = null; };
  // ---- leaves, where the air rises; near them only, and as many as it is wide
  S.warm = G.air.warm.map((c) => ({ c, e: null }));
  S.frame = () => { for (const D of S.list) if (!D.T.wing) D.mesh.visible = false; const at = G.player ? G.at(G.player) : null; for (const w of S.warm) { const near = at && Math.hypot(at[0] - w.c.x, at[2] - w.c.z) < 260; if (near && !w.e && E.parts) w.e = E.parts.add({ ...LEAF, layers: LEAF.layers.map((l) => ({ ...l, size: [w.c.r * 0.85, w.c.high * 0.12, w.c.r * 0.85], speed: [w.c.strong * 0.6, w.c.strong * 1.1], life: [Math.min(14, w.c.high / w.c.strong * 0.55), Math.min(20, w.c.high / w.c.strong * 0.9)] })) }, { at: [w.c.x, w.c.y + 0.5, w.c.z], amount: 1 }); else if (!near && w.e) { w.e.remove(); w.e = null; } } };
  // ---- the view: behind and a little above, along the way they fly; it leans a little with them, and hangs back when they dive
  const V = { yaw: 0, d: 7, h: 2, known: null, turn: 0, pitch: 0, idle: 9, far: 1, fov: 58, over: 0, sink: 0 };
  S.view = (dt, W, cam, h) => {
    if (E.paused) dt = 0; const a = E.alpha ?? 1, x = lerp(W.was[0], W.at[0], a), y = lerp(W.was[1], W.at[1], a) + 1.3, z = lerp(W.was[2], W.at[2], a), fast = clamp((W.v - 8) / 18, 0, 1), e = 1 - Math.exp(-dt * 2.6); if (V.known !== W) { V.known = W; V.yaw = W.yaw; V.sink = 0; }
    V.yaw += round(V.yaw, W.yaw) * (1 - Math.exp(-dt * 2.9)); V.d += ((6.6 + 2.2 * fast) * (h.tall ? 1.28 : 1) - V.d) * e; V.h += ((1.5 + 0.9 * (1 - fast)) - V.h) * e; V.fov += ((h.tall ? 68 : 58) + 14 * fast - V.fov) * e; V.sink += (clamp(W.vy, -14, 7) - V.sink) * (1 - Math.exp(-dt * 3.2));
    if (h.dx || h.dy || h.turn) { V.turn = clamp(V.turn - h.dx * 0.005 - h.turn * dt * 1.7, -3, 3); V.pitch = clamp(V.pitch + h.dy * 0.004, -0.5, 1); V.idle = 0; } else if ((V.idle += dt) > 1.4) { const k = Math.exp(-dt * 2.2); V.turn *= k; V.pitch *= k; } V.far = clamp(V.far * (h.zoom || 1), 0.6, 2.2);
    const w = V.yaw + V.turn, d = V.d * V.far, ahead = 4, tx = x + Math.sin(w) * ahead * 0.5, tz = z + Math.cos(w) * ahead * 0.5, ty = y + 0.5 + V.sink * 0.16, ex = x - Math.sin(w) * d, ez = z - Math.cos(w) * d; let ey = y + V.h - V.sink * 0.22 + V.pitch * d; const least = E.heightAt(ex, ez) + 0.9, lift = Math.max(0, least - ey); V.over = lerp(V.over, lift, Math.min(1, dt * (lift > V.over ? 14 : 2))); ey = Math.max(ey + V.over, least);
    const dx = ex - tx, dy = ey - ty, dz = ez - tz, l = Math.hypot(dx, dy, dz) || 1; cam.tx = tx; cam.ty = ty; cam.tz = tz; cam.dist = l; cam.yaw = Math.atan2(dx, dz); cam.pitch = Math.asin(clamp(dy / l, -1, 1)); cam.fov = V.fov * RAD;
  };
  S.dispose = () => { for (const D of S.list) { E.unprop(D.mesh); D.H.drawSurf = null; } for (const w of S.warm) w.e?.remove(); S.list = []; }; void rnd; return S;
}

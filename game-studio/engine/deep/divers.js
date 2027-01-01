// Whoever swims, as they are seen: themselves, the bubbles they breathe out, what hangs in the water round the one who is played, and the view of that one, which stays on the same side of the surface as
// their head. How they swim is swim.js, what the game makes of it play/swim.js; this only draws it. The scene makes one of these when play starts in a world with such people (scene.js) and lets go of it after.
import { createStance } from '../surf/stance.js';
import { SCHEMA } from '../parts/recipe.js';
import { unit, sub, scale, dot } from '../animal/turns.js';
import { clamp } from '../math.js';
const NOBODY = new Float32Array(24), lerp = (a, b, t) => a + (b - a) * t, off = (v, n) => unit(sub(v, scale(n, dot(v, n)))), RAD = Math.PI / 180, round = (a, b) => { let d = (b - a) % 6.283185; if (d > 3.141593) d -= 6.283185; if (d < -3.141593) d += 6.283185; return d; };
// what hangs in the water and drifts: without it nobody sees that they move
const MOTES = { schema: SCHEMA, name: 'Motes in the water', about: '', layers: [{ name: 'Motes', from: 'box', size: [14, 7, 14], rate: 34, most: 260, life: [5, 9], way: [0, -1, 0], spread: 180, speed: [0.01, 0.07], gravity: 0, drag: 0.2, wind: 0.02, swirl: 0.12, swirlSize: 3, look: 'dot', big: [0.012, 0.035], color0: [0.75, 0.9, 0.9], color1: [0.7, 0.88, 0.88], color2: [0.6, 0.8, 0.82], vary: 0.2, cover: 0.5, fade: [0.25, 0.3] }] };
const AIR = { schema: SCHEMA, name: 'Bubbles', about: '', layers: [{ name: 'Bubbles', from: 'ball', size: [0.10, 0.06, 0.10], rate: 0, burst: 7, most: 40, life: [1.6, 3.2], way: [0, 1, 0], spread: 24, speed: [0.5, 1.1], gravity: -0.05, drag: 0.4, swirl: 0.5, swirlSize: 0.5, look: 'bubble', big: [0.015, 0.055], color0: [0.85, 1, 1], color1: [0.85, 1, 1], color2: [0.9, 1, 1], vary: 0.1, cover: 0.7, fade: [0.05, 0.2], water: 'ends' }] };
export function createDivers(E, G) {
  const S = { list: [], eye: false };
  const put = (T) => { const H = T.walker, D = { T, H, stance: null }; S.list.push(D);
    H.drawSurf = (dt, body) => {
      const W = T.swim; if (!W) return; if (E.paused) dt = 0; const a = E.alpha ?? 1; body.carry?.(false); body.hidden = H.hidden || T.gone; if (body.hidden) { body.pose(null); return; } D.stance ||= createStance(body.rig); if (D.seen !== W) { D.seen = W; D.stance.reset(); }
      const v = Array.from(W.at, (q, i) => lerp(W.was[i], q, a)), f = unit([v[3], v[4], v[5]]), n = off([v[6], v[7], v[8]], f), flat = v[9], yaw = W.yaw == null ? Math.atan2(v[3], v[5]) : W.yaw, sway = Math.sin(E.time * 1.5 + D.H.x) * 0.03 * (1 - flat);
      const way = [Math.sin(yaw), 0, Math.cos(yaw)], look = unit([way[0] * (1 - 0.35 * flat) + f[0] * 0.6 * flat, (W.under ? f[1] * 0.9 : 0.25) * flat, way[2] * (1 - 0.35 * flat) + f[2] * 0.6 * flat]);
      const at = D.stance.step(dt, { x: v[0], y: v[1] + sway, z: v[2], f, n, hand: 1, lean: 0, low: 0, prone: 0, sits: 0, thrown: null, tube: false, air: false, grab: 0, load: 1, weight: 0, look, tall: T.e.p?.tall || 1, deck: 0, rope: 0, yaw, swim: true, flat, stroke: v[10] }); body.place(at.x, at.y, at.z, at.yaw); body.lit = null; body.pose(NOBODY, 0, D.stance);
    }; };
  (G.deep?.swimmers || []).forEach(put); S.add = put; S.without = (T) => { const i = S.list.findIndex((D) => D.T === T); if (i < 0) return; S.list.splice(i, 1); T.walker.drawSurf = null; };
  // the air they let go of: at the mouth, and as many as there are to see
  S.breathes = (T, k = 1) => { const W = T.swim; if (!W || !E.parts) return; const q = W.at; E.parts.burst(AIR, [q[0] + q[3] * 0.72 - q[6] * 0.12, q[1] + q[4] * 0.72 - q[7] * 0.12 + 0.04, q[2] + q[5] * 0.72 - q[8] * 0.12], { k, amount: k }); };
  let motes = null; S.frame = () => { const c = E.three.camera.position; if (S.eye && G.player?.swim && E.parts && !E.SOFT) { motes ||= E.parts.add(MOTES, { at: [c.x, c.y, c.z], amount: E.LOW ? 0.6 : 1 }); if (motes) motes.at = [c.x, c.y, c.z]; } else if (motes) { motes.remove(); motes = null; } };
  // ---- the view
  const V = { yaw: 0, known: null, turn: 0, pitch: 0.18, d: 4.4, idle: 9, far: 1, fov: 60, side: 1, x: 0, y: 0, z: 0, tip: 0 };
  S.view = (dt, W, cam, h, level) => {
    if (E.paused) dt = 0; const a = E.alpha ?? 1, q = Array.from({ length: 6 }, (_, i) => lerp(W.was[i], W.at[i], a)), e = (r) => 1 - Math.exp(-dt * r), head = q[1] + 0.35; if (V.known !== W) { V.known = W; V.yaw = cam.yaw + Math.PI; V.turn = 0; V.x = q[0]; V.y = head; V.z = q[2]; V.pitch = 0.2; }
    // it goes round behind them as they swim, by and by; a finger or a mouse turns it, and it stays so for a while
    const go = clamp(Math.hypot(W.vx, W.vz) / 2, 0, 1); if (h.dx || h.dy || h.turn) { V.yaw -= h.dx * 0.005 + h.turn * dt * 1.8; V.pitch = clamp(V.pitch + h.dy * 0.004, -1.1, 1.2); V.idle = 0; } else if ((V.idle += dt) > 1.1) { V.yaw += round(V.yaw, W.yaw) * e(1.1 * go); V.pitch += ((W.under ? clamp(0.16 - W.pitch * 0.62, -0.5, 0.8) : 0.24) - V.pitch) * e(1.2); } V.far = clamp(V.far * (h.zoom || 1), 0.5, 2.2);
    V.x += (q[0] - V.x) * e(9); V.y += (head - V.y) * e(6); V.z += (q[2] - V.z) * e(9); V.d += ((W.under ? 4.2 : 4.8) * (h.tall ? 1.22 : 1) - V.d) * e(2); V.fov += ((h.tall ? 70 : 60) - V.fov) * e(2);
    const d = V.d * V.far, cp = Math.cos(V.pitch), tx = V.x + Math.sin(V.yaw) * 0.7, tz = V.z + Math.cos(V.yaw) * 0.7, ty = V.y + 0.1; let ex = tx - Math.sin(V.yaw) * d * cp, ez = tz - Math.cos(V.yaw) * d * cp, ey = ty + Math.sin(V.pitch) * d;
    // on the head's side of the surface, a hand's breadth or two off it, and over the bed
    if (V.side > 0 && W.under && W.deep > 0.75) V.side = -1; else if (V.side < 0 && !W.under) V.side = 1; const bed = E.heightAt(ex, ez) + 0.45; if (V.side < 0) { ey = Math.min(ey, level - 0.28); ey = Math.max(ey, Math.min(bed, level - 0.28)); } else ey = Math.max(ey, level + 0.38, bed);
    const dx = ex - tx, dy = ey - ty, dz = ez - tz, l = Math.hypot(dx, dy, dz) || 1; cam.tx = tx; cam.ty = ty; cam.tz = tz; cam.dist = l; cam.yaw = Math.atan2(dx, dz); cam.pitch = Math.asin(clamp(dy / l, -1, 1)); cam.fov = V.fov * RAD; S.eye = ey < level;
  };
  S.dispose = () => { for (const D of S.list) D.H.drawSurf = null; motes?.remove(); motes = null; S.list = []; }; return S;
}

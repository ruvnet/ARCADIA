// Swimming: how somebody goes along the top of deep water and under it, for as long as their breath lasts. No picture and no physics engine in here: play/swim.js moves them through a world with it,
// a test without one. After the swimming of Kawabe (its ADR 0069), set by what people really do: about 1.4 m/s in a good breaststroke, here somewhat more, for it is a game.
//   const W = createSwimmer({ x, y, z, yaw, breath })      y: where the soles of their feet would be if they stood upright in the water
//   W.step(dt, { go, way, down, up }, { top, move }) -> moves them      go: 0..1, how hard they swim      way: which way, radians      down, up: held
//     top: how high the water stands there      move(dx, dy, dz) -> [x, y, z, touches]: as far as they get (what is solid stops them); touches: they have something under them
//   W.kick()      one hard stroke      W.take() -> what has happened: [{ k: 'under' | 'out' | 'low' | 'spent' | 'bubbles' | 'lap' | 'kick' }]
//   W.at, W.was: [hips x, y, z, the way the body points x, y, z, its back's way x, y, z, how flat 0..1, how far the stroke has gone]: for the picture, between two steps
import { clamp } from '../math.js';
const turnTo = (a, b) => { let d = (b - a) % 6.283185; if (d > 3.141593) d -= 6.283185; if (d < -3.141593) d += 6.283185; return d; };
// upright their head is out when their feet are 1.42 below the surface; lying flat they are higher in it, and their hips nearer to where their feet are counted
export const SINKS = 1.42, LIES = 0.95, HIPS = 0.86, FLAT = 0.5, DEEP = 1.3;
export function createSwimmer(o) {
  const W = { x: o.x, y: o.y, z: o.z, yaw: o.yaw || 0, vx: o.vx || 0, vy: o.vy || 0, vz: o.vz || 0, flat: 0, pitch: 0, stroke: 0, breath: 1, lungs: o.breath || 30, under: false, t: 0, dash: 0, deep: 0, dives: 0, deepest: 0, low: 0, spent: false, dived: false, at: new Float64Array(11), was: new Float64Array(11) }, out = []; let bub = 0.5, lap = 1, first = true, lift = 0;
  const say = (k) => { if (out.length < 12) out.push({ k }); };
  const lay = () => { const A = W.at, p = W.pitch * W.flat, upright = 1 - W.flat, c = Math.cos(W.yaw), s = Math.sin(W.yaw), fy = Math.sin(p), fh = Math.cos(p), e = upright * 1.45, y = fy * Math.cos(e) + fh * Math.sin(e), h = fh * Math.cos(e) - fy * Math.sin(e); A[0] = W.x; A[1] = W.y + HIPS - FLAT * W.flat; A[2] = W.z; A[3] = s * h; A[4] = y; A[5] = c * h; A[6] = -s * y; A[7] = h; A[8] = -c * y; A[9] = W.flat; A[10] = W.stroke; };
  W.kick = () => { if (W.dash > 0.2) return false; W.dash = 1; W.stroke = Math.ceil(W.stroke) + 0.45; if (W.under) W.breath = Math.max(0, W.breath - 0.6 / W.lungs); say('kick'); return true; };
  W.step = (dt, i, world) => {
    W.was.set(W.at); W.t += dt; const go = clamp(i.go || 0, 0, 1), spent = W.breath <= 0, down = !!i.down && !spent, up = !!i.up || spent, top = world.top, rest = top - SINKS + LIES * W.flat, sunk = W.dived && W.y < rest - 0.2; if (down) W.dived = true;      // (dived: they went under of their own will. Whoever only waded in or fell in comes up by themselves)
    if (go > 0.06) W.yaw += turnTo(W.yaw, i.way) * Math.min(1, dt * (W.under ? 4.2 : 5.2));
    // a stroke: a pull and a kick, then they glide; so they go by fits, as one does
    const ph = W.stroke % 1, push = 0.66 + 0.62 * Math.exp(-(((ph - 0.72) / 0.14) ** 2)) + 0.3 * Math.exp(-(((ph - 0.18) / 0.12) ** 2)), v = go * (W.under ? 2.5 : 2.2) * push * (1 + 1.25 * W.dash); W.dash = Math.max(0, W.dash - dt * 1.3);
    const steep = Math.cos(clamp(Math.atan2(W.vy, Math.max(0.5, Math.hypot(W.vx, W.vz))), -1.2, 1.2)), k = Math.min(1, dt * 2.6); W.vx += (Math.sin(W.yaw) * v * steep - W.vx) * k; W.vz += (Math.cos(W.yaw) * v * steep - W.vz) * k;
    // up and down: on the top they are borne; under it they hardly rise by themselves (and below some ten metres they sink a little, as a diver does whose lungs the water has pressed together)
    if (!sunk && !down) W.vy += (clamp((rest - W.y) * 6, -2.5, 2.5) - W.vy) * Math.min(1, dt * 6); else { const want = up ? 2.1 : down ? -1.9 : 0.16 - 0.3 * clamp((W.deep - 7) / 6, 0, 1); W.vy += (want * (1 + 0.5 * W.dash) - W.vy) * Math.min(1, dt * 2.4); }
    const dy = W.vy * dt + lift; lift = 0; const [x, y, z, touches] = world.move(W.vx * dt, dy, W.vz * dt); if (dt > 0) { W.vx = clamp((x - W.x) / dt, -6, 6); W.vz = clamp((z - W.z) / dt, -6, 6); if (Math.abs(y - W.y - dy) > 1e-3) W.vy = clamp((y - W.y) / dt, -6, 6); } W.x = x; W.y = y; W.z = z; W.touches = !!touches;
    // the body: flat when they swim, upright when they wait; the head goes where they go
    const flat = clamp(go * 1.5 + (W.under ? 0.55 : 0) + (down ? 0.6 : 0) + Math.abs(W.vy) * 0.2, 0, 1); { const more = (flat - W.flat) * Math.min(1, dt * 2.8); W.flat += more; if (!sunk && !down) lift = more * LIES; } const tip = sunk || down ? clamp(Math.atan2(W.vy, Math.max(0.55, Math.hypot(W.vx, W.vz))), -1.25, 1.25) : 0.10; W.pitch += (tip - W.pitch) * Math.min(1, dt * 3.6); W.stroke += dt * (0.34 + 0.42 * Math.max(go, Math.min(1, Math.abs(W.vy) * 0.3)) + 0.5 * W.dash);
    lay(); if (first) { first = false; W.was.set(W.at); } const head = W.at[1] + W.at[4] * 0.66 + 0.06, was = W.under; W.deep = Math.max(0, top - W.at[1]); W.under = head < top - (was ? 0.02 : 0.12) && (was || sunk || down); if (!W.under && !down && W.y >= rest - 0.25) W.dived = false;
    if (W.under && !was) { W.dives++; W.low = 0; say('under'); } if (!W.under && was) { say(W.breath < 0.3 ? 'gasp' : 'out'); W.spent = false; }
    if (W.under) { W.deepest = Math.max(W.deepest, W.deep); W.breath = Math.max(0, W.breath - dt / W.lungs); if ((bub -= dt) <= 0) { bub = 1.5 + 1.4 * Math.abs(Math.sin(W.t * 7.3)); say('bubbles'); } if (W.breath < 0.25 && !W.low) { W.low = 1; say('low'); } if (W.breath <= 0 && !W.spent) { W.spent = true; say('spent'); } }
    else { W.breath = Math.min(1, W.breath + dt * 0.45); if (go > 0.3 && (lap -= dt) <= 0) { lap = 1.3; say('lap'); } }
  };
  W.take = () => out.splice(0); W.left = () => W.breath * W.lungs; lay(); W.was.set(W.at); return W;
}

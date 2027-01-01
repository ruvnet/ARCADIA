// An avalanche, as plain numbers: a front of snow that comes loose on a slope and runs down it after whoever set it off.
//
//   const A = createAvalanche({ x, z, yaw, wide, pace, height(x, z), seed })      yaw: the way it goes      pace: how fast its front goes when nobody is near, metres a second
//   A.go(t)      it comes loose      A.step(dt, [x, z])      whoever it runs after      A.lobes [{ x, y, z, fast, big }]      the front, from one side to the other
//   A.gap(x, z) -> metres from the front to there, measured the way it goes: less than nothing once it has gone over it      A.state 'waits' | 'runs' | 'rests'      A.power 0..1
//
// Each part of the front goes the faster the steeper it lies and the more snow it has taken up; it is held back where the ground is level, and comes to rest at the foot. It keeps within reach of whoever
// runs before it: far behind, it gains on them; close behind, it gains only a little, so that a good line is rewarded and a fall is not.
import { clamp, rng } from '../math.js';
export function createAvalanche(o) {
  const N = 9, f = [Math.sin(o.yaw), Math.cos(o.yaw)], r = [f[1], -f[0]], R = rng(41 + (o.seed | 0)), pace = o.pace ?? 17, A = { state: 'waits', t: 0, power: 0, ran: 0, lobes: [], yaw: o.yaw };
  for (let i = 0; i < N; i++) { const s = (i / (N - 1) - 0.5) * o.wide, back = Math.abs(i / (N - 1) - 0.5) * 9 + R() * 3; A.lobes.push({ x: o.x + r[0] * s - f[0] * back, z: o.z + r[1] * s - f[1] * back, y: 0, s, fast: 0, big: 0.2, way: R() * 6.28, mine: 0.9 + 0.2 * R() }); }
  const low = (l) => { l.y = o.height(l.x, l.z); }; A.lobes.forEach(low);
  A.go = () => { if (A.state === 'waits') { A.state = 'runs'; A.t = 0; } };
  const along = (x, z) => (x - o.x) * f[0] + (z - o.z) * f[1];
  A.gap = (x, z) => { const s = (x - o.x) * r[0] + (z - o.z) * r[1]; let best = 1e9, a = -1e9; for (const l of A.lobes) { const d = Math.abs(l.s - s); if (d < best) { best = d; a = along(l.x, l.z); } } return best > o.wide / 8 + 6 ? 1e3 : along(x, z) - a; };
  A.step = (dt, at) => {
    if (A.state === 'waits') return; A.t += dt; const gap = at ? A.gap(at[0], at[1]) : 60, keen = clamp(1 + (gap - 26) / 90, 0.86, 1.75); let sum = 0, a = 0;
    for (const l of A.lobes) {
      const e = 3, steep = (o.height(l.x - f[0] * e, l.z - f[1] * e) - o.height(l.x + f[0] * e, l.z + f[1] * e)) / (2 * e), want = A.state === 'rests' ? 0 : pace * l.mine * keen * clamp(0.25 + steep * 2.1, 0, 1.25);
      l.fast += (want - l.fast) * Math.min(1, dt * (want > l.fast ? 0.9 : 1.4)); l.way += dt * 1.7; const d = l.fast * dt; l.x += f[0] * d; l.z += f[1] * d; l.big += (clamp(l.fast / pace, 0, 1.3) - l.big) * Math.min(1, dt * 0.8); low(l); sum += l.fast; a += along(l.x, l.z); }
    // (the front holds together: what has run ahead waits for its neighbours)
    const mid = a / N; for (const l of A.lobes) { const q = along(l.x, l.z) - mid, k = clamp(q - 10, 0, 99) + clamp(q + 16, -99, 0); if (k) { l.x -= f[0] * k * Math.min(1, dt * 1.2); l.z -= f[1] * k * Math.min(1, dt * 1.2); } }
    A.ran = mid; A.power += (clamp(sum / N / pace, 0, 1) - A.power) * Math.min(1, dt * 1.5); if (A.state === 'runs' && A.t > 6 && sum / N < 2.5) A.state = 'rests';
  };
  return A;
}

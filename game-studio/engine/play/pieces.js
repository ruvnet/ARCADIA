// The pieces of a model that turn by themselves, as its entry in the manifest says (`turns`: the piece's name -> how; `moving` says about what
// point of the model each turns):
//   { axis: [x, y, z] }                          goes round, as often in a minute as the thing's behaviour Works says: a water wheel, a record
//   { axis, swing: degrees, late: 0..1 }         swings so far to either side, that many times a minute: a bell. late: how far behind the first it is, as a share of one swing there and back
//   { axis, steer: times }                       goes with the front wheels of what it belongs to, so many times as far: a steering wheel
// The game keeps the count (T.works, below), so that it is the same with a screen and without; the scene turns what is drawn (scene.js).
//
//   T.works = createWorks(c.works);  T.works.step(dt);  T.works.on = true      in the game
//   turnPieces(T, parts, turns)                                                in the scene: parts: name -> what is drawn of it, turns: as above
const RAD = Math.PI / 180, TAU = Math.PI * 2;

// turn: how many times round, or there and back, so far. full: how far it swings yet, 0 to 1: a bell does not start all at once
export function createWorks(k) {
  const W = { on: !k.waits, turn: 0, full: 0, step(dt) { if (!W.on) return; W.turn += k.speed / 60 * dt; W.full = Math.min(1, W.full + dt / 4); } }; return W;
}
export function turnPieces(T, parts, turns) {
  for (const name in turns) {
    const m = parts[name], t = turns[name]; if (!m) continue; let a = 0;
    if (t.steer) a = -(T.car?.steer || 0) * t.steer; else if (!T.works) continue; else if (t.swing) { const w = T.works, e = w.full * w.full * (3 - 2 * w.full); a = Math.sin((w.turn - (t.late || 0)) * TAU) * t.swing * RAD * e; } else a = (T.works.turn % 1) * TAU;
    const s = Math.sin(a / 2); m.quaternion.set(t.axis[0] * s, t.axis[1] * s, t.axis[2] * s, Math.cos(a / 2));
  }
}

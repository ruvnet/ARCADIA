// Hands for a ski with nobody at its controls: somebody else in the water of a world, and the robot that plays a demo in a check. It goes back and forth across where the waves stand up, out to sea
// over their faces and in again behind them. Going out it looks at the water ahead, as anybody would, and steers for where a face stands steepest and has not broken; it gathers as the face comes
// under it, and in the air it does what there is time for and comes down straight.
//   const hands = createJetPilot({ bold, turn, lane, out, inn, sea })      hands(J, t) -> { steer, gas, pitch, a, b }      bold: 0 only rides, 1 does a trick whenever there is time
//   turn: which lane is its own      lane: how far along the break it crosses, as a part of the break's length (else by its turn)      out, inn: how far to seaward and to shoreward of where the
//   waves begin to break it turns back, metres      sea: the sea (W: its waves), to look at; without it, it keeps to its lane      t: the sea's own time
const TAU = Math.PI * 2, wrap = (a) => { let d = a % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return d; }, clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const SIDE = [-24, -16, -8, 0, 8, 16, 24], AHEAD = [16, 24, 32];
export function createJetPilot(o = {}) {
  const bold = o.bold ?? 0.8, lane = o.turn | 0, part = o.lane ?? 0.5 + 0.14 * (lane % 3), W = o.sea || null, P = {}; let way = -1, trick = null, flights = 0, gathers = 0, looked = -9, seen = null;
  // the steepest face ahead that is still whole: how far to the side of straight on it stands, and how far off
  const look = (J, t) => { const fx = Math.sin(J.yaw), fz = Math.cos(J.yaw); let best = null, most = 0.24; for (const d of AHEAD) for (const s of SIDE) { const x = J.x + fx * d + fz * s, z = J.z + fz * d - fx * s; W.at(x + fx * 1.5, z + fz * 1.5, t, P); const a = P.y, white = P.white || 0; W.at(x - fx * 1.5, z - fz * 1.5, t, P); const steep = (a - P.y) / 3 * (1 - 0.7 * Math.min(1, white)) - Math.abs(s) * 0.004; if (steep > most) { most = steep; best = { x, z, d, s }; } } return best; };
  return (J, t) => {
    const i = { steer: 0, gas: 1, pitch: 0, a: false, b: false }, b = J.spot.b;
    if (J.state === 'air') {
      // (decided once, as it leaves the water, by how long it will be up there: round takes longest, letting go with the feet least)
      if (!trick) { const T = J.left(t), n = flights++ % 4; trick = bold < 0.35 || T < 0.8 ? 'none' : T < 1.22 ? (bold > 0.5 ? 'superman' : 'none') : n === 1 ? 'roll' : n === 3 && T > 1.3 ? 'flip' : 'spin'; }
      gathers = 0; seen = null; i.gas = 0.75; if (J.air < 0.07) return i;      // (the hand is taken off first: what it was doing on the water does not count up here)
      if (trick === 'spin') i.steer = Math.abs(J.spin) < TAU - 0.72 ? 1 : 0; else if (trick === 'roll') { i.b = Math.abs(J.roll) < TAU - 0.8; i.steer = i.b ? 1 : 0; } else if (trick === 'flip') { i.a = Math.abs(J.flip) < TAU - 0.74; i.pitch = i.a ? -1 : 0; } else if (trick === 'superman') i.a = i.b = J.left(t) > 0.42;
      return i;
    }
    trick = null; if (J.state !== 'ride') { gathers = 0; return i; }
    // where it is, told from where the waves begin to break: how far in towards the shore, and how far along
    const dx = J.x - b.x, dz = J.z - b.z, inn = dx * b.Fx + dz * b.Fz, L = b.L || 80, mine = L * part; if (inn < (o.out ?? -6)) way = 1; else if (inn > (o.inn ?? 92)) way = -1;
    // (it aims a little way ahead, at its own lane; going out, at a face worth taking if it sees one, as long as that does not turn it back)
    const ahead = 26; let tx = b.x + b.Fx * (inn + way * ahead) + b.Sx * mine, tz = b.z + b.Fz * (inn + way * ahead) + b.Sz * mine;
    if (W && way < 0 && bold > 0.35) { if (t - looked > 0.15) { looked = t; seen = look(J, t); } if (seen) { const ox = seen.x - J.x, oz = seen.z - J.z; if (-(ox * b.Fx + oz * b.Fz) > 4) { tx = seen.x; tz = seen.z; } } } else seen = null;
    const want = Math.atan2(tx - J.x, tz - J.z), by = wrap(want - J.yaw); i.steer = clamp(-by * 1.8, -1, 1); i.b = Math.abs(by) > 1.3 && J.speed > 7; i.gas = Math.abs(by) > 1.0 ? 0.7 : 1;
    // going out, with a face rising under it: it gathers, and lets the wave throw it. (Begun as the water starts to rise, held until the wave has thrown it or what was gathered is gone.)
    if (bold > 0.35 && way < 0 && Math.abs(by) < 0.6) { if (!gathers && J.vy > 1.4) gathers = t; else if (gathers && (t - gathers > 1.7 || J.vy < -1.5)) gathers = 0; i.a = !!gathers; } else gathers = 0;
    return i;
  };
}

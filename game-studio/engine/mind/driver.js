// A driver that learns. A car with a mind watches someone drive (the game's own pilot, or the person playing) and is taught to
// do the same: what was seen, what the hands did. It drives with what it has learned as far as that has earned trust, and with
// the pilot's hands for the rest. Trust is not how closely it copies (a person's hands are never the same twice, and a keyboard
// is all or nothing): it is whether, asked about a few plain cases, it turns towards the gate and keeps going when the gate is ahead. The network is ruv-FANN's (mind/net.js): six numbers in, twelve between, two out.
//   const D = createDriver(nets, { saved, seed });      nets: from createNets()
//   see(D.eye, turn, speed, top, far)                    fill what a driver sees
//   D.watch(eye, steer, throttle)                        a lesson: in this place the teacher did this
//   D.drive(eye) -> [steer, throttle]                    what it would do there
//   D.trust (0..1), D.lessons, D.mind.steps, D.dump() -> text to keep in the world, D.free()
export const SHAPE = { sizes: [6, 12, 2], acts: ['Tanh', 'Tanh'], rows: 32, keep: 2048, every: 3 };      // it remembers every third thing it is shown, two thousand of them: about four laps of a circuit
const clamp = (v, lo = -1, hi = 1) => (v < lo ? lo : v > hi ? hi : v);

// what a driver sees: the next gate as an angle off its nose (turn, radians; positive is to its left), how fast it is going
// against how fast it can go, and how far away the gate is. The sine and cosine tell "a little off" from "behind me".
export function see(out, turn, speed, top, far) { out[0] = clamp(turn / Math.PI); out[1] = Math.sin(turn); out[2] = Math.cos(turn); out[3] = clamp(Math.abs(speed) / Math.max(1, top), 0, 1.5); out[4] = clamp(far / 60, 0, 1.5); out[5] = 1; return out; }

export function createDriver(nets, o = {}) {
  let saved = null; if (o.saved) { try { saved = typeof o.saved === 'string' ? JSON.parse(o.saved) : o.saved; } catch { saved = null; } }
  const mind = nets.make(SHAPE.sizes, SHAPE.acts, { seed: o.seed ?? 7, rows: SHAPE.rows, lr: o.lr ?? 0.012, saved });
  const n = SHAPE.sizes[0], keep = SHAPE.keep, X = new Float64Array(keep * n), Y = new Float64Array(keep * 2), bx = new Float64Array(SHAPE.rows * n), by = new Float64Array(SHAPE.rows * 2);
  const D = { mind, eye: new Float64Array(n), lessons: 0, trust: 0, right: 0, taught: 0, backend: mind.backend }; let at = 0, have = 0, pick = (o.seed ?? 7) * 2654435761 >>> 0, since = 0, shown = 0;
  // how far what it has learned is to be believed: nothing until it has had some practice, then by how many of ten plain cases it
  // gets right (the gate a little, some way and far to either side: turn that way; the gate ahead, slow or fast: go, and straight)
  const probe = new Float64Array(n), CASES = [[0.25, 0.5], [-0.25, 0.5], [0.6, 0.5], [-0.6, 0.5], [1.0, 0.35], [-1.0, 0.35], [0.4, 0.8], [-0.4, 0.8], [0, 0.25], [0, 0.65]];
  const judge = () => { let right = 0; for (const [turn, sp] of CASES) { const y = mind.run(see(probe, turn, sp * 28, 28, 30)); if (turn ? y[0] * turn < 0 && Math.abs(y[0]) > 0.12 : y[1] > 0.25 && Math.abs(y[0]) < 0.35) right++; }
    D.right = right / CASES.length; D.trust = mind.steps < 60 ? 0 : D.right * D.right * clamp((mind.steps - 60) / 240, 0, 1); };
  judge();
  D.watch = (eye, steer, throttle) => {
    D.lessons++; if (shown++ % SHAPE.every === 0) { X.set(eye, at * n); Y[at * 2] = clamp(steer); Y[at * 2 + 1] = clamp(throttle); at = (at + 1) % keep; have = Math.min(keep, have + 1); }
    if (++since < 4 || have < SHAPE.rows) return; since = 0;                                   // every fourth time it is shown something, a step on thirty-two remembered lessons
    for (let r = 0; r < SHAPE.rows; r++) { pick = (Math.imul(pick, 1664525) + 1013904223) >>> 0; const k = pick % have; bx.set(X.subarray(k * n, k * n + n), r * n); by[r * 2] = Y[k * 2]; by[r * 2 + 1] = Y[k * 2 + 1]; }
    mind.train(bx, by, SHAPE.rows); D.taught++; if (D.taught % 8 === 0) { mind.refresh(); judge(); }
  };
  D.drive = (eye) => { const y = mind.run(eye); return [clamp(y[0]), clamp(y[1])]; };
  D.dump = () => { mind.refresh(); return JSON.stringify(mind.dump()); };
  D.free = () => mind.free();
  return D;
}

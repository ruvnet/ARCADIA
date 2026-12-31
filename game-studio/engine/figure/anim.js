// Movement for the valley's people. The actions themselves are keyframed in Blender (tools/blender/actions.py) and
// arrive sampled in js/actions.js; this plays them: one small player per figure, which blends standing, walking and
// running by speed, cross-fades into and out of actions, and lays a few live things on top (where the head is looking,
// a lantern held out, an old back's stoop). Its output is the 24 numbers the vertex shader poses the figure from.
import { ACT } from './actions.js';

export const NCH = ACT.channels.length;
export const CH = Object.fromEntries(ACT.channels.map((n, i) => [n, i]));
export const TOOL = 1, LAN_R = 2, LAN_L = 4, BELL = 8;                 // what is held (the flags channel)
const TAU = Math.PI * 2, FPS = ACT.fps;
const CLIPS = {};
for (const [name, c] of Object.entries(ACT.clips)) {
  const bin = atob(c.data), raw = new Int16Array(bin.length / 2), data = new Float32Array(raw.length);
  for (let i = 0; i < raw.length; i++) { const v = bin.charCodeAt(i * 2) | (bin.charCodeAt(i * 2 + 1) << 8); raw[i] = v; data[i] = raw[i] / ACT.q; }
  CLIPS[name] = { name, n: c.n, loop: c.loop, props: c.props, data, secs: c.n / FPS };
}
export const clips = () => Object.values(CLIPS).map(c => ({ name: c.name, secs: c.secs, loop: c.loop }));
export const has = (name) => !!CLIPS[name];

// add weight w of a clip at a (fractional) frame into out
function mixIn(out, clip, frame, w) {
  const n = clip.n, d = clip.data; let f0, f1, t;
  if (clip.loop) { frame = ((frame % n) + n) % n; f0 = Math.floor(frame); t = frame - f0; f1 = (f0 + 1) % n; }
  else { frame = Math.max(0, Math.min(n - 1, frame)); f0 = Math.floor(frame); t = frame - f0; f1 = Math.min(n - 1, f0 + 1); }
  const a = f0 * NCH, b = f1 * NCH, u = w * (1 - t), v = w * t;
  for (let k = 0; k < NCH - 1; k++) out[k] += d[a + k] * u + d[b + k] * v;
}
const smooth = (x) => x * x * (3 - 2 * x);

// kind: which clips this figure stands, walks and (if it can) runs with
export function createPlayer(kind = {}) {
  const idle = CLIPS[kind.idle || 'idle'], walk = CLIPS[kind.walk || 'walk'], run = kind.run ? CLIPS[kind.run] : null;
  const P = { out: new Float32Array(NCH), seed: Math.random() * 100, t: Math.random() * 4, key: null, k: 1, at: 0, look: 0, lanL: 0, lanR: 0, done: false };
  const from = new Float32Array(NCH), tgt = new Float32Array(NCH), base = new Float32Array(NCH);      // base: the blended action, before anything is laid on top
  /* s: { amp: stride 0..1 (to 1.3 where there is a run), phase: stride angle, act: clip name or null, u: 0..1 to set the action's place from outside,
          fade: seconds, props: flags, look: where the head would turn (radians from straight ahead) or null, stoop: added lean, rate: speed of the action } */
  P.pose = (dt, s = {}) => {
    const clip = s.act ? CLIPS[s.act] : null, key = clip ? clip.name : 'loco', out = P.out; out.ask = s; out.askDt = dt;      // (what was asked for goes with the numbers: a body that has moves of another making plays the same request with them. figure/body.js, figure/lifelike.js)
    P.t += dt;
    if (key !== P.key) { from.set(base); P.k = P.key === null ? 1 : 0; P.key = key; P.at = 0; P.fade = s.fade ?? (clip ? 0.12 : 0.18); P.done = false; }      // a new action: fade to it from wherever the body is
    else if (clip) P.at += dt * (s.rate || 1);
    tgt.fill(0); let props = s.props | 0;
    if (clip) {
      const frame = s.u != null ? s.u * (clip.n - 1) : P.at * FPS;
      mixIn(tgt, clip, frame, 1); props |= clip.props; P.done = !clip.loop && frame >= clip.n - 1;
    } else {
      const amp = Math.max(0, s.amp || 0), w1 = Math.min(1, amp), wr = run ? Math.max(0, Math.min(1, (amp - 1) / 0.3)) : 0, turn = ((s.phase || 0) / TAU) % 1;
      if (w1 < 1) mixIn(tgt, idle, P.t * FPS, 1 - w1);
      if (w1 > 0) { if (wr < 1) mixIn(tgt, walk, turn * walk.n, w1 * (1 - wr)); if (wr > 0) mixIn(tgt, run, turn * run.n, w1 * wr); }
      // standing still, a person looks about
      if (s.look == null && w1 < 0.2) tgt[CH.turn] += 0.34 * Math.sin(P.t * 0.55 + P.seed * 5) * (1 - w1 * 5);
    }
    if (P.k < 1) { P.k = Math.min(1, P.k + dt / Math.max(0.001, P.fade)); const w = smooth(P.k); for (let i = 0; i < NCH - 1; i++) base[i] = from[i] + (tgt[i] - from[i]) * w; }
    else base.set(tgt);
    out.set(base);
    // ---- laid on top, eased so that nothing snaps
    const e = Math.min(1, dt * 7);
    P.look += ((s.look == null ? 0 : Math.max(-1.15, Math.min(1.15, s.look))) - P.look) * Math.min(1, dt * 5); out[CH.turn] += P.look; out[CH.tilt] += P.look * 0.08;
    P.lanL += (((props & LAN_L) && !clip ? 1 : 0) - P.lanL) * e; P.lanR += (((props & LAN_R) && !clip ? 1 : 0) - P.lanR) * e;
    if (P.lanL > 0.01) { out[CH.shL] += (-0.80 - out[CH.shL]) * P.lanL; out[CH.elL] += (-0.50 - out[CH.elL]) * P.lanL; out[CH.abL] += (0.10 - out[CH.abL]) * P.lanL; }
    if (P.lanR > 0.01) { out[CH.shR] += (-0.85 - out[CH.shR]) * P.lanR; out[CH.elR] += (-0.45 - out[CH.elR]) * P.lanR; out[CH.abR] += (0.10 - out[CH.abR]) * P.lanR; }
    if (s.stoop) out[CH.lean] += s.stoop;
    out[CH.flags] = props;
    return out;
  };
  return P;
}

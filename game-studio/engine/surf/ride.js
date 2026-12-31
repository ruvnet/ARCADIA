// Riding a wave: one board and whoever is on it, moved by what moves a board. It draws nothing and knows nothing of a game: play/surf.js gives it hands and counts what it does.
//
//   const R = createRide(W, { t, ease, board })      W: the sea with its breaking waves (breaks.js withBreaks)      ease: how forgiving it is      board: GOES
//   R.step(dt, t, { along, up, a, b, pa })      before each step; t: the sea's time. along: towards where the wave is still whole (1) or back to where it breaks (-1); up: up its face or down;
//                                                a, b: the two buttons as they are held, pa: the first pressed just now
//   R.nosey: the board can be walked along (a long one); R.fore: how far towards its nose they stand, 0..1; told 'nose' { ten } when they have hung five, and ten
//   R.wet: the board does not leave the water (a long one again), so nothing is said to whoever rides it about flying
//   R.state: 'wait' (sitting or lying on the board, beyond the break) 'catch' (the wave has it) 'rise' (getting up) 'ride' 'air' 'lost' (thrown off) 'back' (going out again)
//   R.x, y, z, fx, fy, fz (the way the board points), nx, ny, nz (straight off the water), speed, lean (-1..1: on which edge), low (0..1: how far down they are), tube (metres of room under a lip that hangs over them, 0: none), ...
//   o.deft: the buttons are read by how they are pressed as well (touch.js), for somebody who plays: at the lip two taps are a tail slide; a tap of the second button is a stall; the first pressed straight after
//   the second was let go is a pump; both at once, held, lay them back into the wave (R.lay, seconds). In the air a tap of the first turns the board over under them (R.tumble, radians), two taps of the second turn
//   it round (R.shove); a hold is told how long it was and whether it was tweaked; the second pressed just as they land plants them; the first tapped just after is a revert. Told: slide stall pump layback revert
//   R.heard(name, data)      told of what happens: caught, up, spray, lip, air, down, fell, left, back, out, tow, slung, missed, letby (a wave was let go)
//   o.tows: a ski tows them in (surf/ski.js). Then the first button, held as a wave comes, is the rope: state 'tow', standing, pulled along before the wave at its own pace and in towards the shore
//   more slowly than it comes, so that it catches them up. Let go as it lifts them and it has them at speed, the more for letting go at the right moment (R.sling, 0..1, says how right it is now).
//   In the air: R.spin (how far round they have turned, in radians, with the way they go or against it), R.flip (how far over, head over heels), R.gk (which hold they have of the board, or null).
//   The stick to the side turns them, the first button held with the stick up or down takes them over, the second is a hold, of the kind the stick says as it is pressed. They come down well when they
//   have come round by half turns and over by whole ones, near enough; else they fall. R.fire: they are stoked (play/surf.js says so): the board leaves the water higher and keeps its pace.
//
// On the wave everything is reckoned in the wave's own measures: s along the crest, x before it, y up. What acts on a board:
//   weight   down the face, which moves on under it as fast as the wave goes      the water   which runs up the face towards the lip: a board that lies across it is carried up
//   drag     of a board that skims, along its length      the rail   which lets it go sideways hardly at all: so it goes where it points, and turning it is how speed is kept
// Nothing gives speed but these: down the face and hard round at the foot, up and down again; the flat before the wave and the shoulder take it away.
// What is forgiving: whoever does nothing is kept trimmed halfway up; whoever stands under a lip goes low without being told; the lip turns back a board that has not the speed to pass it.
import { AT } from './table.js';
import { createTouch } from './touch.js';
import { clamp } from '../math.js';

const G = 9.81, RAD = Math.PI / 180, TAU = Math.PI * 2, lerp = (a, b, t) => a + (b - a) * t, sm = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }, turn = (a, b) => { let d = (a - b) % 6.283185; if (d > 3.141593) d -= 6.283185; if (d < -3.141593) d += 6.283185; return d; }, dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
// how each kind of board goes against the short one: how quickly it turns, how much the water holds it back, how much sooner a wave takes it, how readily it leaves the water
export const GOES = { short: { turns: 1, drag: 1, early: 0, flies: 1 }, fish: { turns: 0.92, drag: 0.88, early: 0.2, flies: 0.85 }, long: { turns: 0.66, drag: 0.80, early: 0.6, flies: 0, nose: 1 },
  // (fun: between the short and the long one: it is taken early, turns well enough and flies a little. gun: long and narrow, for large waves: the water hardly holds it back, and it goes round wide)
  fun: { turns: 0.82, drag: 0.85, early: 0.4, flies: 0.6 }, gun: { turns: 0.74, drag: 0.76, early: 0.4, flies: 0.7 } };      // (nose: it is long enough to be walked along: the second button takes them to its nose and keeps them there)
export const TALL = 1.5, TUCKED = 0.95;      // (how high somebody reaches over the board: standing as a surfer stands, and tucked low)

export function createRide(W, o = {}) {
  const K = GOES[o.board] || GOES.short, lane = o.lane | 0, B = W.breaks, R = { state: 'wait', x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, fx: 0, fy: 0, fz: 1, nx: 0, ny: 1, nz: 0, speed: 0, lean: 0, low: 0, tube: 0, under: false, room: 9, fore: 0, nosed: 0, hung: 0, nosey: !!K.nose, wet: !K.flies, wave: null, side: o.side < 0 ? -1 : 1, t: 0, q: 90, s: 0, xl: 0, yl: 0, h: 0, theta: 0, climb: 0, load: 1, weight: 0, stroke: 0, prone: 1, sits: 1, deep: 0, spin: 0, flip: 0, spinTo: 0, gk: null, charge: 0, fire: false, push: 0, tows: !!o.tows, sling: 0, heard: o.heard || (() => {}), ease: o.ease ?? 1, lay: 0, stall: 0, tumble: 0, shove: 0, sliding: 0 };
  const H = createTouch(), deft = !!o.deft; let pair = false, again = false, openB = false, wasB = false, pumped = 9, landed = 9, kicking = 0, shoving = 0, kicks = 0, shoves = 0, tweak = 0, held1 = 0, plant = false;
  const L = {}, L1 = {}, P = {}, A = {}, C = {}, Q = {}, S = {}, C2 = [0, 0], v = [0, 0, 0], say = (n, d) => R.heard(n, d || {}); let heldB = true, turning = 0, wait = 0, spinning = 0, flipping = 0, holds = {}, order = [];      // (v: how the board goes over the ground: along the crest, forward, up)

  // ---- the surface of the wave at a place along its crest, and the point of it nearest to (x, y), looked for from column q on
  const lineAt = (s, t, out) => { B.line(R.wave, s, t, out); out.shoal = undefined; B.at(out, 60, Q); out.shoal = B.shoal(out, Q.rest); return out; };
  function nearest(l, x, y, q, reach = 5) {
    let best = 1e9, at = q; const lo = Math.max(AT.crest - 8, Math.floor(q) - reach), hi = Math.min(110, Math.ceil(q) + reach); let ax = B.at(l, lo, A).x, ay = A.y;
    for (let c = lo; c < hi; c++) { B.at(l, c + 1, A); const ex = A.x - ax, ey = A.y - ay, n = ex * ex + ey * ey, u = n > 1e-10 ? clamp(((x - ax) * ex + (y - ay) * ey) / n, 0, 1) : 0, dx = x - ax - ex * u, dy = y - ay - ey * u, d = dx * dx + dy * dy; if (d < best) { best = d; at = c + u; } ax = A.x; ay = A.y; }
    return at;
  }
  // which way the surface runs there: t down towards the foot (the way the columns go), n off the water, a along the crest, u up the face. Vectors are [along the crest, forward, up]
  const F = { tx: 1, ty: 0, n: [0, 0, 1], a: [1, 0, 0], u: [0, -1, 0] };
  function frame(s, t, q) {
    B.at(L, Math.min(110.5, q + 1.6), A); const x1 = A.x, y1 = A.y; B.at(L, Math.max(20, q - 1.6), A); let tx = x1 - A.x, ty = y1 - A.y; const m0 = Math.hypot(tx, ty) || 1; tx /= m0; ty /= m0; F.tx = tx; F.ty = ty;
    lineAt(s + 0.45, t, L1); B.at(L1, q, A); const xa = A.x, ya = A.y; lineAt(s - 0.45, t, L1); B.at(L1, q, A); const xs = clamp((xa - A.x) / 0.9, -2, 2), ys = clamp((ya - A.y) / 0.9, -2, 2), n = [ty * xs - tx * ys, -ty, tx], m = Math.hypot(...n) || 1; F.n = n.map((e) => e / m);
    const flat = (d) => { const k = dot(d, F.n), e = d.map((g, i) => g - F.n[i] * k), l = Math.hypot(...e) || 1; return e.map((g) => g / l); }; F.a = flat([1, 0, 0]); const u = [0, -tx, -ty], k = dot(u, F.a); F.u = flat(u.map((g, i) => g - F.a[i] * k)); return F;
  }

  // the wave as whoever rides it sees it: how high up its face they are (0 at the foot, 1 at the lip), how steep it is there, how much room there is under the lip
  function read() {
    const p = B.at(L, R.q, P), py = p.y, top = B.at(L, L.tau > 0.2 ? AT.deep - 6 : AT.crest + 1, C).y, foot = Math.min(py, L.tau < R.wave.table.land ? B.at(L, AT.foot + 4, C).y : 0.02 * L.A); R.top = Math.max(top, foot + 0.2); R.h = clamp((py - foot) / (R.top - foot), 0, 1.4); R.tau = L.tau; R.steep = Math.acos(clamp(F.n[2], -1, 1)) / RAD; R.tall = L.A;
    R.tube = 0; R.room = 9; R.under = false; if (L.tau > 0.05 && L.tau < R.wave.table.shut) { B.cross(L, R.xl, C); if (C.roof >= 0) { const roof = B.at(L, C.roof, A).y; if (roof > py + 0.25) { R.under = true; R.room = roof - py; if (R.room > 0.8 && B.at(L, AT.tip, A).x > R.xl + 0.2) R.tube = R.room; } } } return p;
  }

  // how much room this wave has under its lip at its best, in metres: is there a tube to be ridden?
  function roomOf(w) { if (w.room != null) return w.room; w.room = 0; const l = B.line(w, 0, w.t0 + w.slip + 1.05 * w.T, {}); l.shoal = 1; const tip = B.at(l, AT.tip, {}).x; for (let k = 1; k < 9; k++) { B.cross(l, tip - k * 0.13 * w.H, C); if (C.roof >= 0) w.room = Math.max(w.room, B.at(l, C.roof, A).y - B.at(l, C.q, A).y); } return w.room; }

  // ---- out beyond the break: where the next wave is best met, and lying or sitting there
  const spot = R.spot = { x: 0, z: 0, w: null, due: 9, b: B.list[o.b | 0] || B.list[0] };      // (b: which of the world's breaks they wait at; side: at one that runs both ways, to which hand of its peak)
  // (lane: each has a place of their own out there, some lengths further out on the shoulder than the one before: whoever takes off there is well ahead of whoever takes off deeper)
  function lineUp(t, b = spot.b) {
    const far = 4 + lane * 6.5; let next = null, due = 1e9; for (const q of B.live(t)) if (q.b === b && !(R.by && R.by.b === b && q.k <= R.by.k)) { const d = q.t0 + B.when(q, far) - 2 * q.T - t; if (d > -0.4 && d < due) { next = q; due = d; } }
    const H = next ? next.H : b.H, c = next ? next.c : 6, at = (next ? B.when(next, far) : 0.8 + (far - 4) / b.V) * c - 2 * c * Math.sqrt(H / G) + 1.35 * H, s = b.both ? R.side * far : far;      /* (the break runs along the crest as the wave comes in: further along, the place to meet it lies nearer the shore) */spot.w = next; spot.due = next ? due : 9; spot.b = b; spot.x = b.x + b.Fx * at + b.Sx * s; spot.z = b.z + b.Fz * at + b.Sz * s; return spot;
  }
  const settle = (t) => { W.at(R.x, R.z, t, S); R.y = S.y; const x = S.n[0] * 0.75, z = S.n[2] * 0.75, l = Math.hypot(x, 1, z); R.nx = x / l; R.ny = 1 / l; R.nz = z / l; };
  function yawTo(a, rate) { const y = Math.atan2(R.fx, R.fz), n = y + clamp(turn(a, y), -rate, rate), nx = Math.sin(n), nz = Math.cos(n), k = nx * R.nx + nz * R.nz, fx = nx - R.nx * k, fy = -R.ny * k, fz = nz - R.nz * k, l = Math.hypot(fx, fy, fz) || 1; R.fx = fx / l; R.fy = fy / l; R.fz = fz / l; }
  R.toLineUp = (t, b) => { R.spin = R.flip = R.spinTo = 0; R.gk = null; lineUp(t, b || spot.b); R.x = spot.x; R.z = spot.z; R.vx = R.vy = R.vz = 0; R.state = 'wait'; R.wave = null; R.prone = 0; R.sits = 1; R.deep = 0; R.t = 0; settle(t); yawTo(Math.atan2(-spot.b.Fx, -spot.b.Fz), 9); };
  function waiting(dt, t, i) {
    lineUp(t); const b = spot.b, w = spot.w, push = Math.hypot(i.along, i.up), dx = spot.x - R.x, dz = spot.z - R.z, off = Math.hypot(dx, dz), sd = b.both ? R.side : 1; let ax = 0, az = 0, go = 0, ready = null;
    // the wave that is nearly here: it takes whoever paddles for it
    if (w) { const { s, x } = B.local(w, R.x, R.z, t, C), tau = B.tau(w, s, t); if (tau > -4.2 && tau < 0.9 && x > -0.3 * w.H && x < 3.4 * w.H && Math.abs(s) < w.L * 0.8 && (b.both || s > -2)) ready = { w, s, x, tau }; } R.ready = !!ready; R.coming = !!w && spot.due < (R.tows ? 4.5 : 6) && !ready;      // (a ski sets off when the wave is four and a half seconds away: that is when it is said to be coming)
    // (whoever plays is not carried away from where the wave is met: not by paddling long before it is there, which until alpha 19.8 took them in to the shore and past every wave, and not by the stick once it is coming)
    const stay = o.deft && !R.tows, near = stay && w && spot.due < 7, astray = near && off > 2.2;
    if (push > 0.25 && !(ready && i.up < -0.2) && !(near && (astray || (ax = b.Sx * i.along * sd - b.Fx * i.up) * dx + (az = b.Sz * i.along * sd - b.Fz * i.up) * dz < 0 && off > 1.2))) { ax = b.Sx * i.along * sd - b.Fx * i.up; az = b.Sz * i.along * sd - b.Fz * i.up; const l = Math.hypot(ax, az) || 1; ax /= l; az /= l; go = 1.9 * Math.min(1, push); wait = 1.6; } else if (((wait -= dt) <= 0 || near) && off > 0.8) { ax = dx / off; az = dz / off; go = Math.min(near ? 2.6 : 1.5, off * 0.7); }
    // (one press while it comes is enough, held or not: the wave is in reach for little more than a second, and whoever pressed for it means it. The second button takes that back)
    if (!stay || !(R.coming || ready) || !w) R.means = null; else if (i.a) R.means = w; const means = !!w && R.means === w;
    const paddles = i.a || means || (ready && i.up < -0.2); let face = Math.atan2(-b.Fx, -b.Fz); if (go > 0.2 && !ready) face = Math.atan2(ax, az); if (R.coming || ready || paddles) face = Math.atan2(b.Fx, b.Fz); if (paddles && !ready && !stay) { ax = b.Fx; az = b.Fz; go = Math.max(go, 1.2); }      // (turned to the shore in time)
    R.vx += (ax * go - R.vx) * Math.min(1, dt * 2); R.vz += (az * go - R.vz) * Math.min(1, dt * 2); settle(t); R.x += (R.vx + S.v[0] * 0.6) * dt; R.z += (R.vz + S.v[2] * 0.6) * dt; settle(t); yawTo(face, dt * 2.6);
    R.prone += ((go > 0.35 || paddles || ready || R.coming ? 1 : 0) - R.prone) * Math.min(1, dt * 4); R.sits = 1 - R.prone; R.stroke += dt * (go > 0.3 || paddles ? 1.25 : 0.2) * R.prone; R.speed = Math.hypot(R.vx, R.vz); R.lean = R.low = R.tube = 0;
    // (the second button lets the wave that comes go by, for one behind it: R.by is the last that was let go. Whoever has paddled for it already does not)
    if (i.b && !heldB && w && (!paddles || (means && !i.a))) { R.means = null; R.by = w; R.ready = R.coming = false; heldB = true; say('letby', { wave: w }); return; } heldB = !!i.b;
    if (R.tows) { if (i.a && w && (ready || R.coming)) { R.state = 'tow'; R.t = 0; R.towed = w; R.sling = 0; R.prone = 0; R.sits = 0; say('tow', { wave: w }); } return; }      // (nobody paddles into a wave a ski is there for)
    if (ready && paddles) { if (ready.tau > -3.4 - K.early || (R.pull = (R.pull || 0) + dt) > 0.5) { R.pull = 0; caught(ready, t); } }
  }
  // Towed: the ski takes them along the crest at the pace the wave breaks along, faster when where it breaks is too near behind them and slower when it is still far off, and in towards
  // the shore at half the wave's own speed: so the wave comes up behind them in its own time. u: how many wave heights the crest is still behind them.
  const TAU_TOW = -1.45, slingAt = (u) => sm(2.7, 1.55, u) * (1 - sm(0.6, 0.05, u));      // (best let go when the crest is between one and a half wave heights and a little more than half of one behind: at the foot of its face)
  function towing(dt, t, i) {
    const w = R.towed, b = w.b, sd = b.both ? R.side : 1; R.t += dt; const { s, x } = B.local(w, R.x, R.z, t, C), tau = B.tau(w, s, t), u = x / w.H, up = sm(0, 1.8, R.t);
    const along = clamp(w.V * (1 + 0.7 * (tau - TAU_TOW)), 0.35 * w.V, 1.5 * w.V + 2) * up, inn = 0.5 * w.c * up, ax = b.Sx * sd * along + b.Fx * inn, az = b.Sz * sd * along + b.Fz * inn, k = Math.min(1, dt * 3.5);
    R.vx += (ax - R.vx) * k; R.vz += (az - R.vz) * k; settle(t); R.x += R.vx * dt; R.z += R.vz * dt; settle(t); R.speed = Math.hypot(R.vx, R.vz); if (R.speed > 0.5) yawTo(Math.atan2(R.vx, R.vz), dt * 5);
    R.prone = R.sits = 0; R.low += (0.22 - R.low) * Math.min(1, dt * 4); R.lean += (clamp(i.along, -1, 1) * 0.35 - R.lean) * Math.min(1, dt * 4); R.tube = 0; R.sling = slingAt(u); R.u = u; R.tau = tau;
    const gone = u < -0.25 || tau > 0.6 || !B.live(t).includes(w), lets = !i.a && R.t > 0.45;
    if (gone) { R.state = 'wait'; R.towed = null; R.sling = 0; say('missed', { wave: w }); return; }
    if (!lets) return;
    if (u > 4.2 || tau < -4.4) { R.state = 'wait'; R.towed = null; R.sling = 0; say('missed', { wave: w, early: true }); return; }      // (let go long before it is there: they sink back, and it goes by)
    const q = R.sling, pace = Math.hypot(R.vx * b.Sx + R.vz * b.Sz, 0) * (1 + 0.24 * q) + 1.2 * q; caught({ w, s, x }, t); R.state = 'rise'; R.t = 0.3; R.climb = -1; R.clean = q > 0.55; R.late = Math.max(0, tau); R.towed = null; R.sling = 0;
    v[0] = sd * pace; v[1] = Math.max(inn, w.c * sm(-3.6, -1.4, tau)); R.theta = -0.55; say('up', { clean: R.clean, late: tau > 0.35, towed: true, sling: q }); say('slung', { sling: q, pace });
  }
  function caught({ w, s, x }, t) {
    R.wave = w; R.side = w.b.both ? Math.sign(s) || 1 : 1; R.s = s; R.state = 'catch'; R.t = 0; R.late = 0; lineAt(s, t, L); let d = 1e9; for (let c = AT.crest; c < 108; c++) { const e = Math.abs(B.at(L, c, A).x - x); if (e < d) { d = e; R.q = c; } } roomOf(w); R.inside = 0;
    B.at(L, R.q, P); R.xl = P.x; R.yl = P.y; v[0] = 0; v[1] = Math.hypot(R.vx, R.vz) + 1; v[2] = P.v; R.theta = -Math.PI / 2; turning = 0; say('caught', { wave: w });
  }
  // The wave has them, still lying on the board: it lifts them and pushes them on, about two thirds up its face as that stands up, until they get up or it is too late
  function catching(dt, t, i) {
    const w = R.wave, sd = R.side; lineAt(R.s, t, L); const tau = L.tau, yh = B.at(L, AT.crest, A).y * lerp(0.62, 0.70, sm(-3, -0.6, tau)); let q = AT.crest + 2; while (q < 106 && B.at(L, q, A).y > yh) q += 0.5; R.t += dt; R.q += (q - R.q) * Math.min(1, dt * 5); R.s += dt * sd * 0.9; lineAt(R.s, t, L); B.at(L, R.q, P); R.xl = P.x; R.yl = P.y; v[0] = 0.9 * sd; v[1] = w.c * sm(-3.6, -1.4, tau); v[2] = P.v;
    R.theta = -Math.PI / 2 + 0.25; frame(R.s, t, R.q); read(); pose(t, dt); R.speed = Math.hypot(v[1], v[0]); R.prone += (1 - R.prone) * Math.min(1, dt * 6); R.sits = 0; R.stroke += dt * 1.7; R.low = 0; R.now = tau > -1.9;
    if ((i.pa && R.t > 0.12 && tau > -2.7) || (i.a && R.t > 0.3 && tau > -0.55 * R.ease)) { R.state = 'rise'; R.t = 0; R.climb = -1; R.clean = !!i.pa && tau > -1.9 && tau < -0.15; R.late = Math.max(0, tau); say('up', { clean: R.clean, late: tau > 0.35 }); return; }
    // (nothing pressed, or the button held on from paddling: with help they get up by themselves, in time, if not as well as somebody who chose the moment)
    if (o.deft && R.ease > 0 && R.t > 0.3 && tau > (i.a ? -1.15 : -0.8)) { R.state = 'rise'; R.t = 0; R.climb = -1; R.clean = false; R.late = Math.max(0, tau); say('up', { clean: false, late: false, alone: true }); return; }
    if (tau > 0.75 + 0.5 * R.ease) fall('over the falls', t);
  }

  // ---- on the wave
  function riding(dt, t, i) {
    const w = R.wave, up = R.state === 'rise', sd = R.side; R.t += dt; if (up && R.t > 0.42) { R.state = 'ride'; R.t = 0; } lineAt(R.s, t, L); frame(R.s, t, R.q); let p = read(); R.prone = up ? 1 - sm(0.02, 0.4, R.t) : 0; R.sits = 0;
    const a = F.a.map((e) => e * sd), u = F.u, push = Math.min(1, Math.hypot(i.along, i.up)), rel = [v[0], v[1] - p.u, v[2] - p.v], off = dot(rel, F.n); for (let k = 0; k < 3; k++) rel[k] -= F.n[k] * off;
    const cs = Math.cos(R.theta), sn = Math.sin(R.theta), h = a.map((e, k) => e * cs + u[k] * sn), b = a.map((e, k) => u[k] * cs - e * sn), Vh = dot(rel, h), Vb = dot(rel, b), fast = Math.hypot(Vh, Vb), pocket = L.tau;
    // Where the hands want it to point. Nothing asked: along the wave, halfway up it, a little higher the steeper it stands
    // (under the lip in the lower third, where there is the most room. The water runs up the face: a board that is to stay where it is points down it by as much as that takes)
    const deep = sm(0.1, 0.6, pocket), rises = -(F.tx * (p.u - w.c) + F.ty * p.v), wish = (lerp(lerp(0.50, 0.58, sm(-2.5, -0.4, pocket)), 0.30, deep) - R.h) * R.top * lerp(1.5, 3.2, deep) - R.climb * 0.25, trim = Math.asin(clamp((wish - rises) / Math.max(4, fast), -0.95, 0.55)); let want = trim, rate = 0.75, back = 0; R.weight += ((push > 0.2 ? i.along : 0) - R.weight) * Math.min(1, dt * 7);
    if (up) { want = lerp(-1.25, -0.72, sm(0, 0.42, R.t)); rate = 0.8; }
    else if (push >= 0.22 && i.along < -0.55 && Math.abs(i.up) < 0.75) {      // drawn back towards the break: a little, to let it come up from behind; on the shoulder, right round to it
      R.drawn = (R.drawn || 0) + dt; back = 1; if (pocket < -1.05 && fast > 3.4 && R.drawn > 0.12) { want = (R.over ||= R.h > 0.42 || i.up > 0.1 ? 1 : -1) * 2.55; rate = 1.15; } else want = trim * 0.8;
    } else if (push >= 0.22) { const far = lerp(1.0, 1.35, sm(-0.5, -1.9, pocket)); want = clamp(Math.atan2(i.up, Math.max(i.along, -0.15)), -far, far); if (Math.abs(i.up) < 0.35) want = lerp(trim, want, Math.abs(i.up) / 0.35 * 0.7); rate = 0.55 + 0.6 * push; }
    if (!(i.along < -0.55)) { R.drawn = 0; if (Math.abs(R.theta) < 1.2) R.over = 0; }
    // the lip: it turns back a board that comes up to it, softly by itself, hard when asked to
    const lip = pocket > 0 ? 0.74 : 0.88, soon = R.h + Math.max(0, R.climb) * 0.24 / R.top + sm(66, 88, R.steep) * 0.25, near = soon > lip - 0.06 && R.climb > 0.3; R.atLip = near && fast > 3.4;
    // (held up where the lip is already going over, they are let onto the top of it and along there, until it falls: a floater)
    const floats = i.up > 0.5 && pocket > 0.12 && pocket < w.table.land - 0.2 && fast > 4.2, tops = R.q < AT.tip + 3 && (R.float > 0 || floats); if (tops) { R.float = (R.float || 0) + dt; w.slip += dt * 0.6 * R.ease; if (R.float > 0.12 && (pocket > w.table.land - 0.25 || i.up < 0.2 || R.q > AT.tip - 2 && R.float > 0.5)) return drop(); }
    if (R.snap > 0) { R.snap -= dt; want = -1.05; rate = 2.2; } else if (tops) { want = -0.10; rate = 1.3; } else if (floats && soon > lip - 0.06) { want = Math.max(want, 0.35); } else if (soon > lip - 0.06) { const k = sm(lip - 0.06, lip + 0.10, soon); want = Math.min(want, lerp(want, -0.7, k)); rate = lerp(rate, 2, k); }
    // (under a lip that is only just over them they are pressed down below it)
    if (R.under && R.room < 1.15 && pocket < w.table.shut - 0.7 && !(R.snap > 0)) { want = Math.min(want, -0.7); rate = Math.max(rate, 1.5); }
    // The first button: off the lip, if they are there or will be in a moment; else a hop
    // (Held, it gathers them: they go low, and leave the water when it is let go, or by themselves at the lip: the longer it was held, the higher, and the less speed it takes. Tapped it is a snap
    // at the lip and a hop below it, as it was.)
    let mute = false; if (deft && !up) {      // (mute: this press meant something else, and is no snap and no hop)
      pumped += dt; landed += dt; const face = !R.under && !(R.float > 0);
      // laid back: both at once, on the open face, for as long as they are held. Too long, and the board is gone from under them
      if (H.both > 0.1 && face && R.h > 0.2 && fast > 3.6 && R.snap <= 0.2) { mute = true; R.armed = false; R.asked = 0; R.charge = 0; R.lay += dt; want = clamp(trim + (0.45 - R.h) * 1.3, -0.9, 0.5); rate = 1.5; if (R.lay > 2.7) { R.lay = 0; return fall('laid back too long', t); } } else if (R.lay > 0) { const secs = R.lay; R.lay = 0; if (secs > 0.3) say('layback', { secs }); }
      // a revert, just after coming down; a pump, straight out of a tuck; a second tap for the lip
      // (each is a tap: the same press held on gathers them for a flight, as any press does)
      if (i.pa) again = landed < 0.45 && !R.atLip;
      if (H.a.tap && again) { again = false; landed = 9; R.armed = false; R.asked = 0; R.charge = 0; R.spinTo = R.spinTo || TAU; if (!R.spin) R.spin = 0.001; say('revert'); }
      else if (i.pa && H.b.up < 0.32 && H.b.for > 0.14 && !R.atLip && pumped > 1.3 && fast > 2.5) { pumped = 0; R.push = Math.max(R.push, 0.42); say('pump', { fast }); }
      else if (H.a.twice && (R.asked > 0 || R.snap > 0) && !(R.sliding > 0)) { if (R.snap > 0) slide(fast); else pair = true; mute = R.snap > 0; }
      if (H.a.tap && pumped < 0.3) { R.armed = false; R.asked = 0; R.charge = 0; }
      // (a stall is asked for on the open face: a button that went down in the air, or while the lip was over them, was a hold or a tuck, however short)
      if (i.b && !wasB) openB = face && R.t > 0; wasB = i.b;
      if (H.b.tap && openB && face && R.h > 0.12 && fast > 3 && !(R.lay > 0)) { R.stall = 0.75; R.stalls = (R.stalls || 0) + 1; say('stall', { fast }); }
    }
    if (R.stall > 0) R.stall = Math.max(0, R.stall - dt); if (R.sliding > 0) { R.sliding = Math.max(0, R.sliding - dt); want = -1.5; rate = 2.6; R.spinTo = 1.25 * Math.sin(Math.PI * Math.min(1, R.sliding / 0.62)); if (!R.sliding) R.spinTo = 0; }
    const held = i.a && !up && !(R.lay > 0); if (i.pa && !up && !mute && R.t > 0.25) { R.asked = 0.45; R.charge = 0; R.armed = true; } if (R.armed && held) { R.charge = Math.min(deft ? 1.3 : 0.9, R.charge + dt); R.asked = Math.max(R.asked, 0.08); } const set = sm(0.18, 0.6, R.charge);
    if (R.asked > 0) { R.asked -= dt; if (R.atLip) { R.asked = 0; R.armed = false; if (K.flies && R.climb > lerp(3.1, 1.1, set) / K.flies && fast > lerp(7.2, 4.2, set) && pocket < lerp(0.6, 0.95, set)) return launch(1, set); R.snap = 0.42; R.charge = 0; if (pair) { pair = false; slide(fast); } else say('lip', { fast, climb: R.climb }); }
      else if (R.armed && !held) { R.armed = false; if (K.flies && R.h < 0.8 && fast > 3 && !R.under && (R.climb < 0.9 || set > 0.1)) { R.asked = 0; return launch(set > 0.5 && R.climb > 0 ? 1 : 0.45, set); } } } else if (!held) { R.armed = false; R.charge = 0; }      // (let go of after a good while, it is a flight wherever they are on the face)
    // The nose of a long board. The second button, held while the board runs in trim (between a quarter and nine tenths of the way up the face, and not under a lip), walks them forward: there in
    // nine tenths of a second, back in half of one when it is let go or the trim is lost. On the nose the board is held back a little, so that it stays near where the wave breaks, and hardly turns. A second there is five toes over the nose,
    // two and a fifth are ten; and whoever is still out there when the board drops to the foot of a wave that stands up buries the nose. Under a lip the button is what it is on any board: they tuck.
    if (K.nose) { const trims = i.b && !up && !R.under && R.h > 0.25 && R.h < 0.9 && fast > 2.6; R.fore = clamp(R.fore + dt * (trims ? 1 / 0.9 : -2), 0, 1); if (R.fore >= 1) { R.nosed += dt; if (R.hung < 1 && R.nosed > 1) { R.hung = 1; say('nose', { ten: false, secs: R.nosed }); } else if (R.hung < 2 && R.nosed > 2.2) { R.hung = 2; say('nose', { ten: true, secs: R.nosed }); } } else if (R.fore <= 0) { R.nosed = 0; R.hung = 0; }
      if (R.fore > 0.7 && R.h < 0.13 && pocket > -0.6 && R.steep > 30) return fall('the nose went under', t); }      // (R.fore, not R.nose: that name is the timer of the nose that goes under by itself, further down)
    const most = Math.min(3.6, 25 / Math.max(3, fast)) * K.turns * rate * (1 + 0.35 * Math.max(0, -R.weight)) * (i.b && (!K.nose || R.under) ? 0.8 : 1) * (1 - 0.6 * R.fore) * (up ? 0.7 : 1) * sm(1.2, 3.6, fast), ask = clamp(turn(want, R.theta) * 7.5, -most, most); turning += (ask - turning) * Math.min(1, dt * 11); R.theta = turn(R.theta + turning * dt, 0);
    if (R.spin !== R.spinTo) { const d = R.spinTo - R.spin, go = Math.sign(d) * Math.min(Math.abs(d), 11 * dt); R.spin += go; if (R.spin === R.spinTo) R.spin = R.spinTo = 0; } if (R.flip) R.flip -= R.flip * Math.min(1, dt * 14);      // (whoever came down the wrong way round slides the tail on round)
    R.lean += ((R.lay > 0 ? 1 : R.stall > 0 ? -0.3 : clamp(turning * fast / 17, -1, 1)) - R.lean) * Math.min(1, dt * 10); R.low += (((i.b && (!K.nose || R.under)) || up || R.lay > 0 ? 1 : Math.max(R.armed ? sm(0.08, 0.4, R.charge) * 0.85 : 0, clamp((TALL + 0.12 - R.room) / (TALL - TUCKED), 0, 1))) - R.low) * Math.min(1, dt * 9);
    // What acts on it: drag along the board, more with the weight back; the rail; white water, and the flat
    // (big: a wave more than head high twice over is the same wave made larger, and everything on it goes as much faster as it is faster itself: the water holds the board back by that much less. Up to 2.8 m nothing is changed)
    const big = Math.max(1, w.H / 2.8);
    // (held back, a hand in the face: they go on with the wave but less along it, and the lip comes up over them)
    const hold = R.stall > 0 ? clamp((v[0] * sd - w.V * 0.3) * 3, 0, 9) : back && !R.over ? clamp((v[0] * sd - w.V * 0.35) * 2.4, 0, 5) * (R.tube ? sm(3.4, 0.8, pocket) : w.room > 0.95 ? 1 : sm(0.75, 0.25, pocket)) : 0, drag = K.drag * (0.10 * Vh / Math.sqrt(big) + 0.026 * Vh * Math.abs(Vh) / big) * (1 - 0.16 * Math.max(0, R.weight)) * (1 - 0.13 * R.low) * (1 + 0.5 * R.fore), rail = clamp(Vb * 9, -26, 26), rough = (p.white > 0.35 ? p.white * 1.4 : 0) + sm(24, 6, R.steep) * 0.10;
    // (The wave waits a little for whoever has fallen behind: its break is held back, by up to a third of its pace.)
    // (less and less in the tube: it is a place to come out of again)
    R.inside = R.tube ? R.inside + dt : Math.max(0, R.inside - dt * 2); const kind = R.ease * (1 - 0.95 * sm(1.0, 3.2, R.inside)); if (pocket > 0.1) w.slip += dt * 0.34 * kind * sm(0.1, 0.9, pocket) * (R.tube && R.weight < -0.3 ? 0 : 1);
    // (a hand's breadth of help: whoever rides in the pocket is kept in pace with the break, as an eye for the wave would keep them)
    const pace = R.tube || (pocket > -1.6 && pocket < 0.6) ? clamp((w.V + (R.weight > 0.4 ? 1.2 : 0) - v[0] * sd) * 0.7, -0.6, 2.6) * (R.weight > 0.4 ? R.ease : kind) * (back ? 0.2 : 1) : 0, acc = [0, 1, 2].map((k) => (k === 2 ? -G : 0) - h[k] * drag - b[k] * rail - rel[k] * rough), into = dot(acc, F.n); const more = (R.fire ? 0.9 : 0) + (R.push > 0 ? 7 * Math.min(1, R.push * 3) : 0); if (R.push > 0) R.push = Math.max(0, R.push - dt); for (let k = 0; k < 3; k++) v[k] += (acc[k] - F.n[k] * into + a[k] * (pace - hold + more)) * dt;
    R.load += ((F.n[2] + Math.abs(rail) * 0.05 - R.load)) * Math.min(1, dt * 8); R.carve = Math.abs(rail);
    // and where that leaves it: on the water, wherever that has gone meanwhile
    const nx = R.xl + (v[1] - w.c) * dt, ny = R.yl + v[2] * dt, was = R.q; R.s += v[0] * dt; lineAt(R.s, t + dt, L); R.q = nearest(L, nx, ny, was); p = B.at(L, R.q, P); const k = clamp((F.n[1] * (p.x - nx) + F.n[2] * (p.y - ny)) / dt, -9, 9); R.xl = p.x; R.yl = p.y; R.rest = p.rest; v[1] += F.n[1] * k; v[2] += F.n[2] * k;
    R.climb += (-(F.tx * (v[1] - w.c) + F.ty * v[2]) - R.climb) * Math.min(1, dt * 14); R.fast = fast; R.speed = Math.hypot(v[0], v[1]); frame(R.s, t + dt, R.q); read(); pose(t + dt, dt); if (R.carve > 9 || fast > 6) say('spray', { much: clamp((R.carve - 6) / 16, 0, 1.2) + (R.snap > 0 ? 0.6 : 0), side: Math.sign(Vb) }); judge(dt, t + dt, fast);
  }
  // the tail let go of at the lip: round it comes, and is caught again
  function slide(fast) { R.sliding = 0.62; R.asked = 0; R.armed = false; v[0] *= 0.93; say('slide', { fast }); }
  // does the wave still carry them, and has it got them?
  const lasts = (key, on, dt, most) => { R[key] = on ? (R[key] || 0) + dt : 0; return R[key] > most; };
  function judge(dt, t, fast) {
    const w = R.wave, tau = L.tau, shut = w.table.shut, soft = 0.35 * R.ease, tip = B.at(L, AT.tip, C), white = P.white;
    // the lip comes down on whoever is under its edge, and not behind it
    // (a wave that has run into water too shallow for it grows small and is gone: nobody is hit by what is left of its lip. It is ridden out, and what was done on it is theirs)
    const share = P.share ?? 1, fading = share < 0.82; if (share < 0.58 && R.state === 'ride') return leave(t, 'the wave ran out');
    const under = !fading && tau > w.table.land - 0.55 && tau < shut && !R.under && tip.y < R.yl + 1.1 && R.xl > tip.x - 0.35 && R.xl < tip.x + 0.55 * w.H; if (lasts('hit', under, dt, 0.14 + soft * 0.6)) return fall('the lip came down on you', t);
    if (lasts('closing', !fading && R.under && R.room < (tau > shut - 0.8 ? TUCKED * 0.8 : 0.45), dt, 0.12 + soft)) return fall('the tube shut on you', t); if (lasts('foam', tau > shut + 0.35 && white > 0.3, dt, 0.75 + soft)) return fall('the white water caught you', t);
    // nose under: straight down a steep face onto the flat, with nothing done about it
    if (lasts('nose', R.h < 0.16 && R.theta < -1.02 && R.climb < -4.6 && R.steep < 24 && R.weight > -0.2 && turning < 0.8, dt, 0.10 + soft)) return fall('the nose went under', t); if (R.q > AT.tip + 5) R.float = 0;
    if (R.q <= AT.crest - 6) return leave(t, 'over the back'); if (lasts('dead', fast < 2.3 && R.state === 'ride', dt, 0.9 + soft)) return leave(t, tau < -1.2 ? 'the wave ran out' : 'out of speed'); if (R.tall < 0.5 || (tau < -2.4 && R.steep < 9 && fast < 5)) return leave(t, 'the wave ran out');
  }
  const leave = (t, why) => { const w = R.wave; world(t); R.state = 'back'; R.t = 0; R.why = null; say('left', { why, wave: w }); };
  function fall(why, t) { world(t); const b = R.wave.b; R.gk = null; R.armed = false; R.charge = 0; R.state = 'lost'; R.t = 0; R.why = why; R.vx = b.Fx * v[1] + b.Sx * v[0]; R.vz = b.Fz * v[1] + b.Sz * v[0]; R.vy = v[2]; say('fell', { why, wave: R.wave }); }

  // ---- through the air: from the lip, or a hop on the face; it comes down where the wave is by then
  const aloft = () => { R.airs = (R.airs || 0) + 1; R.spin = R.flip = R.spinTo = 0; spinning = flipping = 0; R.gk = null; R.grab = 0; holds = {}; order = []; R.tumble = R.shove = 0; kicking = shoving = kicks = shoves = tweak = held1 = 0; plant = false; R.lay = R.stall = R.sliding = 0; pair = openB = false; };
  function launch(hard, set = 0) { R.state = 'air'; R.floated = 0; R.t = 0; R.topped = R.from = R.yl; R.hop = hard < 1; aloft(); const far = deft ? sm(0.7, 1.25, R.charge) : 0, pop = 1 + 0.75 * set + 0.8 * far + (R.fire ? 0.4 : 0), fast = Math.hypot(v[0], v[1] - R.wave.c);
    if (R.hop) v[2] += 1.9 + 1.7 * set + (R.fire ? 0.5 : 0); else { v[2] = Math.max(v[2], 1.6) + 1.8 * pop + 0.16 * set * Math.max(0, fast - 6); v[1] = Math.max(v[1] + 1.4, lerp(v[1] + 1.4, R.wave.c + 0.6, Math.min(1, R.ease))); v[0] += R.side * 0.8; }      // (who flies slower than the wave goes comes down behind it: they are helped to land on its face)
    R.charge = 0; R.armed = false; say('air', { hop: R.hop, set }); }
  // off the top of the lip, down with it
  function drop() { const secs = R.float; R.float = 0; R.state = 'air'; R.t = 0; R.topped = R.from = R.yl; R.hop = true; aloft(); v[1] += 1.6; v[2] = Math.max(v[2], 0.6); R.xl += 0.12; R.floated = secs; say('float', { secs }); }
  function flying(dt, t, i) {
    const w = R.wave; R.t += dt; wasB = !!i.b; if (R.floated) w.slip += dt * 0.95 * R.ease; v[2] -= G * 0.86 * dt;      // (whoever drops with the lip is waited for, so that they land before the white water)
    R.s += v[0] * dt; R.xl += (v[1] - w.c) * dt; R.yl += v[2] * dt; R.topped = Math.max(R.topped, R.yl); if (!R.hop) R.theta = turn(lerp(R.theta, -0.75, Math.min(1, dt * 2.6)), 0);
    // what the hands do up there. The stick to the side: round; with the first button held, up or down: over. Let go, they come to rest on the nearest half turn, as far as there is help
    if (!R.floated) { const over = i.a && Math.abs(i.up) > 0.35 && Math.abs(i.up) >= Math.abs(i.along) * 0.8, round = !over && Math.abs(i.along) > 0.3 ? i.along : 0, quick = i.b ? 1.16 : 1, k = Math.min(1, dt * 10), help = Math.min(1, R.ease) * Math.min(1, dt * 5);
      spinning += (round * 7.0 * quick - spinning) * k; flipping += ((over ? i.up : 0) * 6.6 * quick - flipping) * k; R.spin += spinning * dt; R.flip += flipping * dt;
      if (!round && Math.abs(spinning) < 2.5) R.spin += (Math.round(R.spin / Math.PI) * Math.PI - R.spin) * help; if (!over && Math.abs(flipping) < 2.5) R.flip += (Math.round(R.flip / TAU) * TAU - R.flip) * help;
      // the second button: a hold, of the kind the stick says as it goes down (both buttons: with both hands)
      if (i.b) { if (!R.gk) { R.gk = i.a && !over ? (R.fire ? 'superman' : 'double') : Math.abs(i.up) > 0.5 && Math.abs(i.up) >= Math.abs(i.along) ? (i.up > 0 ? 'stale' : 'mute') : Math.abs(i.along) > 0.5 ? (i.along > 0 ? 'nose' : 'tail') : 'indy'; } R.grab += dt; if ((holds[R.gk] = (holds[R.gk] || 0) + dt) > 0.22 && !order.includes(R.gk)) order.push(R.gk); } else R.gk = null; } R.low += ((i.b ? 1 : 0.45) - R.low) * Math.min(1, dt * 8); R.lean += (-0.35 - R.lean) * Math.min(1, dt * 4);
    // the board by itself, under them: over about its own length for a tap of the first button, round for two taps of the second. It takes a third of a second, and has to be done before the water comes
    if (deft && !R.floated) { const time = v[2] > -3.4; if (H.a.tap && H.a.since < R.t && Math.abs(i.up) < 0.35 && !i.b && !kicking && time) { kicking = 1; } if (H.b.twice && H.b.since < R.t && R.t > 0.05 && !shoving && time) { shoving = 1; if ((holds[order[0]] || 0) < 0.35) { holds = {}; order = []; } R.gk = null; }
      if (kicking) { R.tumble += dt * TAU / 0.36; if (R.tumble >= TAU) { R.tumble = 0; kicking = 0; kicks++; } } if (shoving) { R.shove += dt * TAU / 0.34; if (R.shove >= TAU) { R.shove = 0; shoving = 0; shoves++; } }
      if (R.gk && i.b) { held1 = Math.max(held1, holds[R.gk] || 0); if (!i.a && Math.abs(i.up) > 0.45 && H.b.for > 0.32) tweak += dt; } if (H.b.hit) plant = true; }
    lineAt(R.s, t + dt, L); let q = 60, d = 1e9; for (let c = AT.crest - 6; c < 110; c++) { B.at(L, c, A); const e = Math.hypot(A.x - R.xl, A.y - R.yl); if (e < d) { d = e; q = c; } } R.q = q = nearest(L, R.xl, R.yl, q, 2); B.at(L, q, P); frame(R.s, t + dt, q); const over = (R.xl - P.x) * F.n[1] + (R.yl - P.y) * F.n[2]; R.speed = Math.hypot(v[0], v[1]); R.over = 0;
    if (R.t > 0.12 && over <= 0.02) {      // down again
      R.xl = P.x; R.yl = P.y; if (q < AT.crest + 1 && !R.hop) return leave(t + dt, 'over the back'); const hard = -(dot(v, F.n) - P.u * F.n[1] - P.v * F.n[2]); for (let k = 0; k < 3; k++) v[k] += F.n[k] * hard; read(); pose(t + dt, dt); if (hard > 9.5 + 2.5 * R.ease && F.n[2] > 0.93) return fall('came down too flat', t + dt);
      // have they come round, and over? By half turns and whole ones, near enough: else the board is not under them
      const half = Math.round(R.spin / Math.PI), offS = Math.abs(R.spin - half * Math.PI), whole = Math.round(R.flip / TAU), offF = Math.abs(R.flip - whole * TAU), loose = 0.5 + 0.4 * Math.min(1, R.ease); if (offF > loose * 1.5) return fall(offF > 2 ? 'came down on your head' : 'came down on your back', t + dt); if (offS > loose + 0.3) return fall('came down sideways', t + dt); if ((kicking && R.tumble < TAU * 0.8) || (shoving && R.shove < TAU * 0.8)) return fall('the board was not under you', t + dt); if (kicking) kicks++; if (shoving) shoves++; R.tumble = R.shove = 0; kicking = shoving = 0;
      const planted = plant && H.b.since < 0.24, secs = R.t, clean = offS < loose * 0.55 && offF < loose * 0.8, r = R.spin - Math.round(R.spin / TAU) * TAU, way = Math.sign(spinning || R.spin) || 1; R.spin = r; R.spinTo = Math.abs(r) > Math.PI / 2 ? (Math.sign(r) === way ? way * TAU : 0) : 0; R.flip -= whole * TAU; spinning = flipping = 0; R.gk = null;
      R.floated = 0; R.state = 'ride'; R.t = 0.3; R.climb = -1; R.load = 1.9; turning = 0; landed = 0; if (planted) v[0] *= 1.05; else if (!clean) for (let k = 0; k < 3; k++) v[k] -= (v[k] - (k === 1 ? w.c : 0)) * 0.22; say('down', { hop: R.hop, secs, high: R.topped - R.from, grab: R.grab > 0.18, hard, spin: half, flip: whole, grabs: order.slice(), clean: clean || planted, back: Math.abs(half) % 2 === 1, kicks, shoves, tweaked: tweak > 0.22, held: held1, planted }); return; }
    read(); pose(t + dt, dt, over); if (R.t > 3.2) leave(t + dt, 'over the back');
  }

  // ---- thrown off: down with the lip, round and round, a breath under water, and up again behind the wave
  function losing(dt, t) { R.t += dt; W.at(R.x, R.z, t, S); const k = Math.min(1, dt * 2.2), pull = S.white > 0.2 ? 0.9 : 0.35; R.vx += (S.v[0] * pull - R.vx) * k; R.vz += (S.v[2] * pull - R.vz) * k; R.x += R.vx * dt; R.z += R.vz * dt; R.deep = sm(0.15, 0.7, R.t) * (1 - sm(1.35, 2.1, R.t)); R.vy -= G * dt; const w = S.y - 0.95 * R.deep; R.y = R.t < 0.5 ? Math.max(w, R.y + R.vy * dt) : w; R.speed = Math.hypot(R.vx, R.vz); R.tube = 0; if (R.t > 2.25) { R.state = 'back'; R.t = 0; say('back'); } }
  // out again beyond the break without a wait: they are there when the picture comes back (play/surf.js draws the curtain)
  function returning(dt, t) { R.t += dt; R.vx *= 1 - Math.min(1, dt * 1.5); R.vz *= 1 - Math.min(1, dt * 1.5); R.x += R.vx * dt; R.z += R.vz * dt; settle(t); R.prone = Math.min(1, R.prone + dt * 2); R.deep = R.tube = 0; R.speed = Math.hypot(R.vx, R.vz); R.low -= R.low * Math.min(1, dt * 5); R.lean -= R.lean * Math.min(1, dt * 5); if (R.t > 0.9) { R.toLineUp(t, R.wave?.b); say('out'); } }

  // ---- from the wave's measures to the world's
  const base = (t) => { if (W.plain.still) return 0; return W.plain.speck(R.x, R.z, t, 5, W.plain.shoal(B.depthAt ? B.depthAt(R.x, R.z) : 9))[1] - W.level; };
  function world(t) { const q = B.place(R.wave, t, R.s, R.xl, C2); R.x = q[0]; R.z = q[1]; R.y = W.level + R.yl + base(t); }
  function pose(t, dt, over = 0) {
    world(t); const b = R.wave.b, out = (q) => [b.Sx * q[0] + b.Fx * q[1], q[2], b.Sz * q[0] + b.Fz * q[1]], cs = Math.cos(R.theta), sn = Math.sin(R.theta), k = Math.min(1, dt * (over > 0.05 ? 6 : 16)), n = out(F.n), f = out([0, 1, 2].map((e) => F.a[e] * R.side * cs + F.u[e] * sn)), put = (key, d) => { const l = ['x', 'y', 'z'].map((c, e) => R[key + c] + (d[e] - R[key + c]) * k), m = Math.hypot(...l) || 1; R[key + 'x'] = l[0] / m; R[key + 'y'] = l[1] / m; R[key + 'z'] = l[2] / m; };
    put('n', n); put('f', f); const d = R.fx * R.nx + R.fy * R.ny + R.fz * R.nz; R.fx -= R.nx * d; R.fy -= R.ny * d; R.fz -= R.nz * d; const l = Math.hypot(R.fx, R.fy, R.fz) || 1; R.fx /= l; R.fy /= l; R.fz /= l; [R.vx, R.vy, R.vz] = out(v);
  }
  R.knock = (why, t) => { if (R.state === 'ride' || R.state === 'rise' || R.state === 'air') fall(why, t); };      // (somebody ran into them)
  R.kick = (t) => { if (R.state === 'ride' || R.state === 'rise') leave(t, 'left the wave'); };      // (out over the shoulder, to leave the wave to whoever comes up from behind)
  R.v = v; R.frame = F; const DO = { wait: waiting, tow: towing, catch: catching, rise: riding, ride: riding, air: flying, lost: losing, back: returning };
  R.step = (dt, t, i) => { H.step(dt, i.a, i.b); if (R.fore && R.state !== 'ride') R.fore = R.nosed = R.hung = 0; DO[R.state](dt, t, i); return R; };      // (nobody is on the nose anywhere but on a wave)
  R.toLineUp(o.t || 0, spot.b); return R;
}

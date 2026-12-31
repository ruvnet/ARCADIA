// A car, as the physics sees it: a rigid body on four sprung wheels, each with a tyre that slips, driven by an engine through gears. It draws nothing, runs with
// no screen, and is the same car on either physics (Rapier or Jolt): both only carry the body and find the ground.
//
// How it goes, five times in each step of the physics (300 times a second), on the car's own copy of its motion; what it all came to is then given to the body in one push:
//   springs   each wheel is felt for with rays down from the body (two, so that a kerb is climbed and not struck). The spring pushes back as it is squeezed, the damper more on the way
//             out than on the way in, a bar ties the two wheels of an axle together, and at the end of its travel there is a stop. The weight therefore goes forward under the brakes,
//             back under the throttle and outward in a bend, and with it what each tyre can do
//   tyres     the rubber in the patch on the road is bent by however much the wheel and the road disagree, and is laid down fresh as the wheel rolls. It pushes as it is bent, most at a
//             little slip and less beyond (that is a slide); along and across share the one grip; one pressed twice as hard holds a little less than twice as much
//   engine    turns between idle and its red line, pulls hardest in the middle, holds back when the foot is off. Gears change by themselves; each axle's two wheels may turn at
//             different speeds, but not wildly so
//   the air   holds it back by the square of its speed; a little less close behind another car (car.shelter)
//   the hands steer as far as the front tyres can use at that speed, give way into a slide, let the brakes through as far as no wheel locks, and the engine as far as none spins.
//             How much of that is done for whoever drives is `help`, 0 to 1
//
//   const car = createCar(P, body, { size: [w, h, d], power, top, grip, turn, drives, help, wheel, at, ground });      body: a dynamic box whose origin is the middle of its base
//   (wheel: its radius, or one for each; at: where the four are, [x, z] each, front left, front right, rear left, rear right; both have usual values)
//   power: how hard it pulls away, m/s2; top: its top speed on the level, m/s; grip: 1 is a road car on a dry road; turn: how far the front wheels go round; drives: 'all' | 'rear' | 'front'
//   and how it rides: sag (metres its springs give under its own weight: 0.085; more is softer), damp (0.42), lean (how high up the body's weight is felt, metres: worked out if not said),
//   engine: 'car' | 'slow' (a tractor) | 'electric' (all its pull at once, and one gear)
//   and for a circuit: tyres (TYRES below), wing (0..1: how hard the air presses it down, for more drag), balance (-1 its front gives first, 1 its back does), brakes (0..1: how much of them is at the front, 0.5 as the weight has it),
//   gearing (-1 short, 1 long), stiff (-1 soft, 1 hard), hand (true: the driver changes gear: car.up(), car.down())
//   ground(x, y, z, owner) -> { grip, drag, kind }      what a wheel stands on: SURFACES below; without it, a dry road
//   car.step(dt, throttle (-1..1), steer (-1..1, right is positive), brake)       before each physics step
//   car.speed (m/s, forward positive), car.grounded (wheels touching, 0..4), car.gear (-1, 1..), car.revs (0 idle, 1 the red line), car.slide (radians it goes across the way it points),
//   car.pull [across, along] in g, car.wheels[i] { comp, contact, steer, spin, slip (1: at the limit), skid (0..1: rubber left, or earth thrown), load, on, x, y, z, nx, ny, nz }
import { clamp } from '../math.js';

// What a tyre finds on each kind of ground: grip (a dry road is 1), drag (how much of the weight on it the ground takes to roll through), loose: it is thrown up rather than marked
export const SURFACES = {
  tarmac: { grip: 1, drag: 0.012 }, concrete: { grip: 0.96, drag: 0.013 }, stone: { grip: 0.84, drag: 0.02 }, cobbles: { grip: 0.84, drag: 0.024 }, wood: { grip: 0.76, drag: 0.02 }, metal: { grip: 0.66, drag: 0.012 },
  gravel: { grip: 0.7, drag: 0.055, loose: true }, dirt: { grip: 0.74, drag: 0.045, loose: true }, grass: { grip: 0.66, drag: 0.075, loose: true }, sand: { grip: 0.6, drag: 0.14, loose: true }, mud: { grip: 0.5, drag: 0.13, loose: true },
  snow: { grip: 0.42, drag: 0.06, loose: true }, ice: { grip: 0.17, drag: 0.01 }, kerb: { grip: 0.93, drag: 0.018, rumbles: true },
};
for (const [kind, s] of Object.entries(SURFACES)) s.kind = kind;
const DRY = SURFACES.tarmac;
// Tyres for a circuit. grip, the heat at which they hold most (degrees) and how far from it before they mind, how fast they wear, and what a wet road does to them (1: as much as to any)
export const TYRES = {
  road: { label: 'Road', grip: 1, wet: 1 }, sport: { label: 'Sport', grip: 1.06, best: 72, wide: 62, wear: 0.5, wet: 1.1 }, soft: { label: 'Soft', grip: 1.20, best: 88, wide: 42, wear: 2.1, wet: 1.9 },
  medium: { label: 'Medium', grip: 1.145, best: 92, wide: 46, wear: 1.15, wet: 1.9 }, hard: { label: 'Hard', grip: 1.10, best: 98, wide: 50, wear: 0.6, wet: 1.9 }, wet: { label: 'Wet', grip: 0.98, best: 62, wide: 40, wear: 1.5, wet: 0.35 },
};

const PARTS = 5, REST = 0.30, MU = 1.28, ALONG = 0.095, ACROSS = 0.135, SLIDE = 0.82;      // MU: what a tyre on a dry road holds, of the weight on it; ALONG, ACROSS: the slip at which it holds most (a share of its speed; the tangent of an angle); SLIDE: what is left of it when it slides
// what a tyre gives by how far past its best slip it is: a round shoulder, then down to a slide
const holds = (p) => (p < 1 ? p * (2.05 - 1.1 * p + 0.05 * p * p) : SLIDE + (1 - SLIDE) / (1 + 0.7 * (p - 1) * (p - 1)));
const torque = (r) => (r < 0.12 ? 0.62 + r * 1.6 : r < 0.45 ? 0.812 + (r - 0.12) * 0.57 : r < 0.8 ? 1 : 1 - (r - 0.8) * 0.9);      // an engine's pull over its revs, 0 at idle, 1 at the red line

export function createCar(P, body, o = {}) {
  const [w, , d] = o.size || [1.8, 1.35, 4], radius = (i) => (Array.isArray(o.wheel) ? o.wheel[i] : o.wheel) ?? 0.34, R = radius(0), SAG = o.sag ?? 0.085, mass = body.mass(), g = Math.abs(P.world.gravity.y) || 9.81;
  const hx = w / 2 - 0.16, hz = d / 2 * 0.63, spots = o.at || [[-hx, hz], [hx, hz], [-hx, -hz], [hx, -hz]], front = (i) => i < 2;
  const zf = (spots[0][1] + spots[1][1]) / 2, zr = (spots[2][1] + spots[3][1]) / 2, base = zf - zr, track = (Math.abs(spots[0][0] - spots[1][0]) + Math.abs(spots[2][0] - spots[3][0])) / 2;
  const power = o.power ?? 9, top = o.top ?? 28, grip = o.grip ?? 1, turn = o.turn ?? 1, slow = o.engine === 'slow', drives = o.drives || 'all', electric = o.engine === 'electric', TY = TYRES[o.tyres] || TYRES.road, WARM = !!TY.best, WING = clamp(o.wing ?? 0, 0, 1), BAL = clamp(o.balance ?? 0, -1, 1), BIAS = clamp(o.brakes ?? 0.5, 0, 1), LONG = 1 + 0.16 * clamp(o.gearing ?? 0, -1, 1), STIFF = 1 + 0.45 * clamp(o.stiff ?? 0, -1, 1);
  const wheels = spots.map(([x, z], i) => ({ at: [x, radius(i) + REST - SAG, z], r: radius(i), front: front(i), comp: SAG, contact: true, steer: 0, spin: 0, slip: 0, skid: 0, load: mass * g / 4, heat: WARM ? Math.min(TY.best - 6, o.warm ?? 60) : 0, worn: 0, on: DRY, x: 0, y: 0, z: 0, nx: 0, ny: 1, nz: 0,
    w: 0, ex: 0, ey: 0, dist: 0, ax: [0, 0, 0], ay: [0, 0, 0], n: [0, 1, 0], p: [0, 0, 0], r0: [0, 0, 0], k: 0, c: 0 }));
  const C = { body, speed: 0, grounded: 4, steer: 0, power, top, grip, turn, radius: R, sag: SAG, engine: o.engine || 'car', wheels, up: 1, gear: 1, gears: 1, hand: !!o.hand, revs: 0, tyres: TY, wing: WING, slide: 0, pull: [0, 0], help: o.help ?? 0.8, shelter: 0, wears: o.wears ?? 1, most: 0.6, brakes: 0, gas: 0, drives, base, track };
  body.setAngularDamping(0.25); body.setLinearDamping(0);

  // -- what weighs on each axle when it stands, from where the middle of the body is; and how high up the weight is felt: not so high that it can be rolled over by its own tyres
  const mid = (() => { const q = body.rotation(), t = body.translation(), c = body.worldCom(), fw = axisZ(q); return { along: (c.x - t.x) * fw[0] + (c.y - t.y) * fw[1] + (c.z - t.z) * fw[2], high: Math.hypot(c.x - t.x, c.y - t.y, c.z - t.z) }; })();
  const share = clamp((mid.along - zr) / base, 0.3, 0.7), high = o.lean ?? clamp(mid.high * 0.72, 0.3, 0.6), HIGH = Math.min(high, track / 2 / (MU * Math.max(0.7, grip) * 1.4));
  wheels.forEach((W, i) => { const part = (front(i) ? share : 1 - share) / 2; W.rest = mass * g * part; W.k = W.rest / SAG * STIFF; W.c = 2 * Math.sqrt(W.k * mass * part) * (o.damp ?? 0.42); W.bar = W.k * (front(i) ? 0.24 - 0.14 * BAL : 0.15 + 0.14 * BAL); });

  // -- engine and gears. Each gear reaches its red line at a share of the top speed; the pull in it goes down as that goes up. The top speed is where the air holds back all that the top gear gives
  const GEARS = electric ? [1.1] : slow ? [0.5, 1.08] : top < 14 ? [0.38, 0.68, 1.1] : top < 24 ? [0.3, 0.5, 0.75, 1.08] : top < 45 ? [0.27, 0.43, 0.61, 0.82, 1.08] : [0.22, 0.34, 0.48, 0.64, 0.83, 1.07], N = GEARS.length, BACK = Math.max(0.32, 2.6 / top);
  const driven = [0, 1, 2, 3].filter((i) => drives === 'all' || (drives === 'front') === front(i)), sharesOut = (i) => (drives === 'all' ? (front(i) ? 0.21 : 0.29) : 0.5);
  const PULL = power * 1.36 * mass, force = (n, r) => PULL * torque(clamp(r, 0, 1.05)) * (electric ? (n < 0 ? 0.6 : Math.min(1, 0.40 / Math.max(0.06, r))) / torque(clamp(r, 0, 1.05)) : GEARS[0] / (n < 0 ? BACK * 0.9 : GEARS[n - 1])), roll = DRY.drag * mass * g, AIR = Math.max(0.12 * mass, force(N, 1 / GEARS[N - 1]) - roll) * 0.88 * (WING ? 0.86 + 0.36 * WING : 1) / (top * top);
  C.gears = N; if (LONG !== 1 && !electric) for (let i = 0; i < N; i++) GEARS[i] *= LONG;      // (gears made longer or shorter: a higher top speed and less pull, or the other way about)
  C.shiftUp = () => { if (C.gear > 0 && C.gear < N && since > 0.12) { C.gear++; shift = 0.09; since = 0; } }; C.shiftDown = () => { if (C.gear > 1 && since > 0.12 && Math.abs(C.speed) < vmax(C.gear - 1) * 1.06) { C.gear--; shift = 0.06; since = 0; } };
  const DOWN = WING * 1.8 * mass / 900; C.press = DOWN / mass;      // (N for each m/s squared: at 50 m/s a full wing presses a car down with half of its weight again)
  const vmax = (n) => top * (n < 0 ? BACK : GEARS[n - 1]), wheelI = (W) => 0.55 * 17 * W.r * W.r * (mass / 900), engineI = (n) => 0.09 * mass * R * R * (GEARS[0] / (n < 0 ? BACK : GEARS[n - 1])) ** 1.6;      // (an engine is heavy to turn in a low gear)
  let shift = 0, since = 1, hands = 0, way = 1, was = null;

  const q0 = { x: 0, y: 0, z: 0, w: 1 }, dn = [0, 0, 0], from = [0, 0, 0], from2 = [0, 0, 0], v = [0, 0, 0], om = [0, 0, 0], F = [0, 0, 0], M = [0, 0, 0], sum = [0, 0, 0], twist = [0, 0, 0], inv = new Float64Array(6);
  C.step = (dt, throttle = 0, steer = 0, brake = false) => {
    const q = body.rotation(), t = body.translation(), v0 = body.linvel(), o0 = body.angvel(), com = body.worldCom(), up = axisY(q), fw = axisZ(q), rt = [fw[1] * up[2] - fw[2] * up[1], fw[2] * up[0] - fw[0] * up[2], fw[0] * up[1] - fw[1] * up[0]];
    v[0] = v0.x; v[1] = v0.y; v[2] = v0.z; om[0] = o0.x; om[1] = o0.y; om[2] = o0.z; sum[0] = sum[1] = sum[2] = twist[0] = twist[1] = twist[2] = 0;
    const ahead = v[0] * fw[0] + v[1] * fw[1] + v[2] * fw[2], across = v[0] * rt[0] + v[1] * rt[1] + v[2] * rt[2], fast = Math.abs(ahead), help = C.help; C.speed = ahead; C.up = up[1]; C.slide = Math.hypot(ahead, across) > 2 ? Math.atan2(across, Math.abs(ahead)) : 0;
    // (either physics takes gravity in smaller steps than the push it is given here, so what stands on a slope would creep up it by two centimetres a second though its speed reads nothing: while it all but stands it goes by how far it has really moved)
    if (was && fast < 0.3 && Math.abs(across) < 0.3) { const mx = (t.x - was[0]) / dt, my = (t.y - was[1]) / dt, mz = (t.z - was[2]) / dt; if (Math.hypot(mx - v[0], my - v[1], mz - v[2]) < 0.2) { v[0] = mx; v[1] = my; v[2] = mz; } } (was ||= [0, 0, 0])[0] = t.x; was[1] = t.y; was[2] = t.z;
    inertia(body, mass, inv);

    // -- the wheels find the ground
    let touching = 0, mu = 0; dn[0] = -up[0]; dn[1] = -up[1]; dn[2] = -up[2]; const look = fast > 0.6 ? 0.55 * Math.sign(ahead) : 0;
    for (let i = 0; i < 4; i++) {
      const W = wheels[i], a = W.at, far = REST + W.r; W.steer = W.front ? C.steer : 0;
      for (let j = 0; j < 3; j++) from[j] = (j === 0 ? t.x : j === 1 ? t.y : t.z) - rt[j] * a[0] + up[j] * a[1] + fw[j] * a[2];      // (rt is the car's right, which is its -x)
      let hit = P.ray(from, dn, far, body, true);
      if (look) { for (let j = 0; j < 3; j++) from2[j] = from[j] + fw[j] * look * W.r; const h2 = P.ray(from2, dn, far, body, true), rise = 0.165 * W.r; if (h2 && (!hit || h2.dist + rise < hit.dist - 0.004) && h2.dist > 0.02) hit = { ...h2, dist: h2.dist + rise, point: [h2.point[0] - fw[0] * look * W.r, h2.point[1] - fw[1] * look * W.r, h2.point[2] - fw[2] * look * W.r], normal: hit ? hit.normal : h2.normal }; }
      if (!hit) { W.contact = false; W.comp += (0 - W.comp) * Math.min(1, dt * 12); W.ex = W.ey = 0; W.load = 0; W.slip = W.skid = 0; continue; }
      touching++; W.contact = true; W.comp = far - hit.dist; const n = W.n, p = W.p; for (let j = 0; j < 3; j++) { n[j] = hit.normal[j]; p[j] = hit.point[j]; } if (n[0] * up[0] + n[1] * up[1] + n[2] * up[2] < 0.35) { n[0] = up[0]; n[1] = up[1]; n[2] = up[2]; }
      W.x = p[0]; W.y = p[1]; W.z = p[2]; W.nx = n[0]; W.ny = n[1]; W.nz = n[2]; W.gives = (WARM ? holdsAt(W, TY) : 1) * (W.front ? 1 + 0.05 * BAL : 1 - 0.05 * BAL); W.on = o.ground ? o.ground(p[0], p[1], p[2], hit.owner) || DRY : DRY; mu += W.on.grip * W.gives; if (TY.wet !== 1 && W.on.wet && W.on.grip < 1) { const lost = 1 - W.on.grip; W.on = { ...W.on, grip: clamp(1 - lost * TY.wet, 0.3, 1) }; }
      W.r0[0] = p[0] - com.x; W.r0[1] = p[1] - com.y; W.r0[2] = p[2] - com.z;
    }
    C.grounded = touching; if (touching < 4 && body.isSleeping?.()) body.wakeUp(); mu = touching ? mu / touching * MU * grip : MU * grip;

    // -- the hands: how far the front wheels are worth turning at this speed (the bend the tyres can hold, and the angle they slip at while they do), more the less help there is; into a slide by as much as it slides
    hands += clamp(clamp(steer, -1, 1) - hands, -dt * (Math.abs(steer) < Math.abs(hands) || steer * hands < 0 ? 7.5 : 5), dt * (Math.abs(steer) < Math.abs(hands) || steer * hands < 0 ? 7.5 : 5));
    const LOCK = 0.6 * turn, useful = Math.atan(base * mu * 0.82 * g / Math.max(1, ahead * ahead)) + ACROSS * 0.72, most = Math.min(LOCK, useful * (1 + (1 - help) * 0.9) * (0.6 + 0.4 * turn)), into = ahead > 4 && touching > 1 ? clamp(C.slide, -0.6, 0.6) : 0;
    C.most = most; const bent = Math.max(0, Math.abs(into) - 0.05) * Math.sign(into), want = clamp(hands * most + bent * (0.25 + 0.65 * help) * (hands * into < 0 && Math.abs(hands) > 0.6 ? 0.55 : 1), -LOCK, LOCK); C.steer += clamp(want - C.steer, -dt * 5, dt * 5);

    // -- the feet. Told to go the other way it stops first; standing with nothing asked of it, it holds itself where it is
    let go = clamp(throttle, -1, 1), stop = brake ? 1 : 0; if (Math.abs(go) < 0.04) go = 0; if (go * ahead < -0.4 * Math.abs(go) && go) { stop = Math.max(stop, Math.abs(go)); go = 0; } else if (go) way = Math.sign(go);
    // the brake pulled in a bend with the foot down takes hold of the back wheels alone, and the tail comes round
    const tail = brake && throttle > 0.3 && Math.abs(steer) > 0.35 && ahead > 6; if (brake && !tail) go = 0; if (!go && !stop && fast < 0.5 && Math.abs(across) < 0.5) stop = 0.35 + 0.5 * (1 - fast); C.brakes = stop; C.gas = Math.abs(go);

    // -- which gear
    since += dt; if (way < 0) { if (C.gear > 0 && ahead < 0.5) { C.gear = -1; shift = 0; } } else if (C.gear < 0) { C.gear = 1; shift = 0; }
    let turning = 0; for (const i of driven) turning += Math.abs(wheels[i].w) * wheels[i].r / driven.length;
    if (C.gear > 0 && touching > 1 && !C.hand && !electric) { const r = Math.min(turning, fast * 1.12 + 1.5) / vmax(C.gear), low = C.gear > 1 ? Math.min(turning, fast * 1.12 + 1.5) / vmax(C.gear - 1) : 9; if (since > 0.32) { if (C.gear < N && r > 0.70 + 0.25 * Math.abs(go)) { C.gear++; shift = 0.11; since = 0; } else if (low < 0.46 + 0.34 * Math.abs(go) + (stop ? 0.12 : 0)) { C.gear--; shift = 0.07; since = 0; } } }
    shift = Math.max(0, shift - dt); const n = C.gear, vm = vmax(n), rel = 1 / driven.length;
    const revs = clamp(turning / vm, 0, 1.08), slips = !shift && go ? Math.max(revs, 0.26 + 0.12 * Math.abs(go)) : revs; C.revs += (clamp(shift ? C.revs * 0.7 : slips, 0, 1) - C.revs) * Math.min(1, dt * (shift ? 9 : 16));      // (while it pulls away the clutch slips, and the engine turns faster than the wheels)
    let pull = shift || !go ? 0 : force(n, slips) * Math.abs(go) * (n < 0 ? 0.8 : 1); if (revs > 1.03) pull = 0; if (n < 0 && fast > vm) pull = 0;
    const holdBack = !shift && !go && touching ? mass * 0.75 * Math.min(1, revs * 1.4) * GEARS[0] / (n < 0 ? BACK : GEARS[n - 1]) * 0.9 : 0;

    // -- what the air does
    const air = AIR * (1 - 0.42 * clamp(C.shelter, 0, 1)), sp = Math.hypot(v[0], v[1], v[2]); for (let j = 0; j < 3; j++) sum[j] = -v[j] * sp * air * dt; const pressed = DOWN * ahead * ahead;

    const h = dt / PARTS, spins = [0, 0, 0, 0]; let gx = 0, gz = 0;
    for (let s = 0; s < PARTS; s++) {
      F[0] = -up[0] * pressed; F[1] = -up[1] * pressed; F[2] = -up[2] * pressed; M[0] = M[1] = M[2] = 0;
      for (let i = 0; i < 4; i++) {
        const W = wheels[i], isDriven = drives === 'all' || (drives === 'front') === W.front, mate = wheels[i ^ 1]; const I = wheelI(W) + (isDriven && !shift ? engineI(n) * rel : 0);
        let push = isDriven ? (go || way) * 0 : 0; if (isDriven) { push = tail && !W.front ? 0 : pull * sharesOut(i) * Math.sign(n); const gap = W.w - mate.w; push -= gap * 26 * (mass / 900) * (slow ? 0.4 : 1) / W.r * 0.34; if (holdBack) push -= clamp(W.w * W.r * 4, -1, 1) * holdBack * sharesOut(i); }      // (the two of an axle are held to each other a little: a differential that locks as they part)
        if (!W.contact) { const b = (stop + (tail && !W.front ? 1 : 0)) * W.rest * 1.2 * W.r, w1 = W.w + push * W.r / I * h; W.w = Math.abs(w1) < b / I * h ? 0 : w1 - Math.sign(w1) * b / I * h; W.w = clamp(W.w, -vm * 1.1 / W.r, vm * 1.1 / W.r); spins[i] += W.w * h; continue; }
        const N3 = W.n, r = W.r0, vx = v[0] + om[1] * r[2] - om[2] * r[1], vy = v[1] + om[2] * r[0] - om[0] * r[2], vz = v[2] + om[0] * r[1] - om[1] * r[0], vn = vx * N3[0] + vy * N3[1] + vz * N3[2];
        // the spring, the damper (softer when it is squeezed than when it comes back), the bar across the axle and the stop at the end
        W.comp -= vn * h; const end = REST - 0.05, bar = mate.contact ? (W.comp - mate.comp) * W.bar : 0, over = Math.max(0, W.comp - end);
        const load = clamp(W.k * W.comp + over * W.k * 9 - vn * W.c * (vn < 0 ? 0.8 : 1.35) + bar, 0, mass * g * 2.4); W.load = load; F[0] += N3[0] * load; F[1] += N3[1] * load; F[2] += N3[2] * load; moment(r, N3, load, M);
        // which way the tyre points, laid on the road
        if (s === 0) { const c = Math.cos(W.steer), sn = Math.sin(W.steer), a = W.ax, b = W.ay; for (let j = 0; j < 3; j++) a[j] = fw[j] * c + rt[j] * sn; const k = a[0] * N3[0] + a[1] * N3[1] + a[2] * N3[2]; for (let j = 0; j < 3; j++) a[j] -= N3[j] * k; const l = Math.hypot(a[0], a[1], a[2]) || 1; a[0] /= l; a[1] /= l; a[2] /= l; b[0] = a[1] * N3[2] - a[2] * N3[1]; b[1] = a[2] * N3[0] - a[0] * N3[2]; b[2] = a[0] * N3[1] - a[1] * N3[0]; }
        const A = W.ax, B = W.ay, along = vx * A[0] + vy * A[1] + vz * A[2], side = vx * B[0] + vy * B[1] + vz * B[2], rolls = W.w * W.r, S = W.on;
        // the rubber: bent by what the wheel and the road disagree by, laid down fresh as it rolls
        const ground = Math.max(Math.abs(rolls), Math.abs(along)), L = 0.36, fresh = 1 / (1 + ground * h / L); W.ex = (W.ex + (rolls - along) * h) * fresh; W.ey = (W.ey - side * h) * fresh;
        const lx = W.ex / L / ALONG, ly = W.ey / L / ACROSS; let p = Math.hypot(lx, ly); const limit = 1.3 + Math.min(5, (Math.abs(rolls - along) + Math.abs(side)) * 1.2); if (p > limit) { const k = limit / p; W.ex *= k; W.ey *= k; p = limit; }
        const heavy = 1 - 0.11 * clamp(load / W.rest - 1, -0.8, 1.6), sticks = W.gives, hold = load * MU * grip * S.grip * heavy * sticks, give = p > 1e-5 ? hold * holds(p) / p : 0, calm = hold / (0.5 + ground) * (0.02 + 0.10 / (1 + ground * 6)); let fx = give * lx + (rolls - along) * calm, fy = give * ly - side * calm;
        const f = Math.hypot(fx, fy); if (f > hold) { fx *= hold / f; fy *= hold / f; } W.slip = p;
        // the wheel: turned by the engine, held by the brakes and by what it rolls through, and by the road pushing back
        let b = 0; if (stop && !(tail && W.front)) { b = stop * load * MU * grip * S.grip * sticks * (tail ? 2.2 : 1.12) * W.r * (tail ? 1 : W.front ? 0.6 + 0.8 * BIAS : 1.4 - 0.8 * BIAS); if (help > 0.05 && !tail && ground > 1.5 && lx < -1) b *= Math.max(0, 1 + (lx + 1) * (0.6 + 1.8 * help)); else if (help <= 0.05 && !tail) b *= W.front ? 1.25 : 1.05; }      // (let through as far as the tyre can use, by the weight that is on it just now)
        if (push * lx > 0 && help > 0.02 && lx * Math.sign(push) > 1.1 - 0.25 * help) push *= Math.max(0.05, 1 - (Math.abs(lx) - (1.1 - 0.25 * help)) * 2.2 * help);      // (and the engine as far as the wheel does not spin)
        b += S.drag * load * W.r; const w1 = W.w + (push - fx) * W.r / I * h, slowed = b / I * h; W.w = Math.abs(w1) <= slowed ? 0 : w1 - Math.sign(w1) * slowed; spins[i] += W.w * h;
        const X = A[0] * fx + B[0] * fy, Y = A[1] * fx + B[1] * fy, Z = A[2] * fx + B[2] * fy; F[0] += X; F[1] += Y; F[2] += Z; gx += fy; gz += fx;
        // (felt at the height the weight is felt at, whatever the body is shaped like)
        const lift = -(r[0] * up[0] + r[1] * up[1] + r[2] * up[2]) - HIGH, rx = r[0] + up[0] * lift, ry = r[1] + up[1] * lift, rz = r[2] + up[2] * lift; M[0] += ry * Z - rz * Y; M[1] += rz * X - rx * Z; M[2] += rx * Y - ry * X;
        if (WARM) { const work = Math.abs(fx * (rolls - along)) + Math.abs(fy * side); W.heat += (work * 0.00027 + load * ground * 0.0000026 - (W.heat - 24) * (0.010 + 0.0010 * ground)) * h * (900 / mass) * 1.0; W.worn = Math.min(1, W.worn + work * TY.wear * 0.9e-10 * (W.heat > TY.best + 25 ? 2.2 : 1) * C.wears * 900 / mass * h * 300); }
        W.skid = Math.max(W.skid * 0.985, clamp((p - 1.15) * 0.55, 0, 1) * clamp(Math.hypot(rolls - along, side) / 3, 0, 1) * clamp(load / W.rest, 0, 1));
      }
      // help: whoever drives catches a slide, by holding back what turns the car beyond what its tyres can bend it by
      if (help > 0 && touching > 2 && fast > 4) { const spin = om[0] * up[0] + om[1] * up[1] + om[2] * up[2], can = mu * g / fast * 1.15, asked = -ahead * Math.tan(C.steer) / base, wants = clamp(asked, -can, can), off = spin - wants, odd = Math.abs(C.slide) - 0.10 - (tail ? 0.35 : 0); if (odd > 0 && off * spin > 0) { const k = -off * help * Math.min(1, odd * 7) * 7 * mass * (w * w + d * d) / 12; M[0] += up[0] * k; M[1] += up[1] * k; M[2] += up[2] * k; } }
      for (let j = 0; j < 3; j++) { sum[j] += F[j] * h; twist[j] += M[j] * h; v[j] += F[j] / mass * h; } v[1] -= g * h;
      om[0] += (inv[0] * M[0] + inv[1] * M[1] + inv[2] * M[2]) * h; om[1] += (inv[1] * M[0] + inv[3] * M[1] + inv[4] * M[2]) * h; om[2] += (inv[2] * M[0] + inv[4] * M[1] + inv[5] * M[2]) * h;
    }
    for (let i = 0; i < 4; i++) wheels[i].spin += spins[i];
    C.pull[0] += (gx / PARTS / mass / g - C.pull[0]) * Math.min(1, dt * 12); C.pull[1] += (gz / PARTS / mass / g - C.pull[1]) * Math.min(1, dt * 12);
    // nobody wants to walk home: once it leans well beyond what its springs give, it is held back from going over
    if (touching > 0 && up[1] > 0.2) { let nx = 0, ny = 0, nz = 0; for (const W of wheels) if (W.contact) { nx += W.nx; ny += W.ny; nz += W.nz; } const l = Math.hypot(nx, ny, nz) || 1, side = (nx * rt[0] + ny * rt[1] + nz * rt[2]) / l, over = Math.abs(side) - 0.12; if (over > 0) { const rolls = om[0] * fw[0] + om[1] * fw[1] + om[2] * fw[2], k = (Math.sign(side) * Math.min(over * 5, 1) * mass * g * track * 0.55 - rolls * mass * 0.5) * dt; for (let j = 0; j < 3; j++) twist[j] += fw[j] * k; } }
    if (touching < 2) { const kk = mass * 2.4 * dt * (touching ? 1.6 : 0.9); twist[0] += -up[2] * kk; twist[2] += up[0] * kk; for (let j = 0; j < 3; j++) twist[j] -= om[j] * mass * 0.35 * dt; }      // in the air, or on its side: it eases back onto its wheels
    body.applyImpulse({ x: sum[0], y: sum[1], z: sum[2] }, true); body.applyTorqueImpulse({ x: twist[0], y: twist[1], z: twist[2] }, true);
  };
  // put it somewhere, upright, at rest
  C.place = (x, y, z, yaw = 0) => {
    body.setTranslation({ x, y: y + 0.06, z }, true); body.setRotation({ x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) }, true); body.setLinvel({ x: 0, y: 0, z: 0 }, true); body.setAngvel({ x: 0, y: 0, z: 0 }, true);
    was = null; C.steer = hands = C.speed = C.slide = 0; way = 1; C.gear = 1; for (const W of wheels) { W.w = W.ex = W.ey = W.slip = W.skid = 0; W.comp = SAG; }
  };
  C.yaw = () => { const f = axisZ(body.rotation()); return Math.atan2(f[0], f[2]); };
  return C;
}
const axisZ = (q) => [2 * (q.x * q.z + q.w * q.y), 2 * (q.y * q.z - q.w * q.x), 1 - 2 * (q.x * q.x + q.y * q.y)], axisY = (q) => [2 * (q.x * q.y - q.w * q.z), 1 - 2 * (q.x * q.x + q.z * q.z), 2 * (q.y * q.z + q.w * q.x)];
// how much of its grip a tyre has, by how warm and how worn it is
const holdsAt = (W, T) => { const d = (W.heat - T.best) / T.wide, cold = d < 0 ? d * 0.8 : d; return T.grip * (1 - 0.14 * Math.min(1, cold * cold)) * (1 - 0.13 * W.worn - 0.25 * Math.max(0, W.worn - 0.8)); };
function moment(r, n, f, M) { M[0] += (r[1] * n[2] - r[2] * n[1]) * f; M[1] += (r[2] * n[0] - r[0] * n[2]) * f; M[2] += (r[0] * n[1] - r[1] * n[0]) * f; }
// how readily the body turns about each axis of the world (one over its inertia, as xx xy xz yy yz zz)
function inertia(body, mass, out) {
  const m = body.effectiveWorldInvInertia?.() ?? null; if (m) { out[0] = m.m11; out[1] = m.m12; out[2] = m.m13; out[3] = m.m22; out[4] = m.m23; out[5] = m.m33; return; }
  const k = 1 / mass; out[0] = out[3] = out[5] = k; out[1] = out[2] = out[4] = 0;
}

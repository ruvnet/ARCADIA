// Someone who walks: the motion of Kawabe's wayfarer (quest.js) without the drawing, so it runs wherever the physics does,
// on a screen or in a check with no screen. Stand, walk and run blend by speed; a staff swings in a three-blow combo; it can jump
// if the world gives it a jump. What it stands on is a physics capsule that slides along what it meets, climbs small steps and
// shoves what is loose. The figure that is drawn for it is in figure/wayfarer.js.
import { clamp } from '../math.js';
import { createMover, MOVES } from '../figure/moves.js';

export const angDiff = (a, b) => { let d = (a - b) % 6.2832; if (d > 3.1416) d -= 6.2832; if (d < -3.1416) d += 6.2832; return d; };
export const STAFF = { name: 'Pilgrim\u2019s staff', acts: ['swing1', 'swing2', 'swing3'], dur: [0.27, 0.27, 0.40], reach: [2.4, 2.4, 2.75], arc: [1.4, 1.4, 2.1], kb: [1.7, 1.7, 3.4] };

// the order the blows of a combination come in, each if the button is pressed again in time
export const COMBO = ['hook', 'overhand', 'crescent', 'spin'];

// o: { pos [x, y, z], yaw, pace (m/s), jump (m/s, 0 = cannot), lane: 'free' | 'side', mass, owner, fights: null | { quick } }
// One who fights has a mover (figure/moves.js) and does whole moves: H.do('hook'). While a move is on, the filmed hips carry the walker,
// the stick only nudges, and onBlow(hit, name) is called at the moment a blow lands. wary: stands with the guard up.
export function createWalker(P, o = {}) {
  const p = o.pos || [0, 0, 0];
  const body = P.character({ pos: p, radius: o.radius ?? 0.3, height: o.height ?? 1.7, mass: o.mass ?? 70, owner: o.owner || { hero: true, name: 'Wayfarer' } });
  const H = { x: p[0], y: p[1], z: p[2], px: p[0], py: p[1], pz: p[2], yaw: o.yaw || 0, vx: 0, vy: 0, vz: 0, amp: 0, phase: 0, st: 'free', t: 0, dur: 0, combo: 0, comboT: 0, cdA: 0,
    queued: false, hitDone: false, pace: o.pace || 5.2, jump: o.jump || 0, lane: o.lane || 'free', laneZ: p[2], air: 0, lantern: false, emote: null, onHit: null, onStep: null, onJump: null, stepT: 0, body, weapon: STAFF,
    carry: null, armed: o.armed !== false, stun: 0 };
  const startSwing = (k) => { H.st = 'attack'; H.combo = k; H.t = 0; H.dur = STAFF.dur[k]; H.queued = false; H.hitDone = false; H.comboT = 0; H.emote = null; };
  H.mover = o.fights ? createMover() : null; H.wary = false; H.aim = null; H.onBlow = null; H.down = false; H.more = false;
  H.do = (name, opts = {}) => { if (!H.mover || !MOVES[name] || H.down) return false; H.st = 'move'; H.emote = null; H.more = false; if (opts.aim !== undefined) H.aim = opts.aim; else H.aim = null; if (name === 'fall') H.down = true; return H.mover.play(name, { rate: opts.rate ?? (MOVES[name].taken ? 1 : o.fights.quick || 1) }); };
  H.up = () => { H.down = false; H.st = 'free'; H.mover?.stop(); };
  H.free = () => H.st === 'free' && !H.down && H.stun <= 0;
  const combo = () => { const i = COMBO.indexOf(H.mover.name), on = H.comboT > 0 || H.st === 'move'; H.do(H.amp > 0.9 && H.st === 'free' ? 'flying' : on && i >= 0 && i < COMBO.length - 1 ? COMBO[i + 1] : 'hook', { aim: H.onAim?.() ?? null }); };
  H.strike = () => { if (H.mover) { if (H.down || H.stun > 0) return; if (H.st === 'free') combo(); else if (H.st === 'move' && COMBO.includes(H.mover.name)) H.more = true; return; } if (!H.armed) return; if (H.st === 'free') { if (H.cdA <= 0) startSwing(H.comboT > 0 ? (H.combo + 1) % 3 : 0); } else if (H.st === 'attack') H.queued = true; };
  // one physics step. stick: [x, y] with y forward; camYaw: where the camera stands; held: the strike button is down; jump: the jump button is down
  H.step = (dt, stick, camYaw, held, jump) => {
    H.px = H.x; H.py = H.y; H.pz = H.z;
    let mx = stick[0], my = stick[1]; if (H.stun > 0) { H.stun -= dt; mx = my = 0; }
    const mag = Math.min(1, Math.hypot(mx, my)); let tvx = 0, tvz = 0;
    H.cdA = Math.max(0, H.cdA - dt); H.comboT = Math.max(0, H.comboT - dt);
    if (H.mover) {
      const M = H.mover, guard = H.st === 'free' && H.wary && !H.down; if (guard && !(M.on && M.name === 'guard')) M.play('guard'); else if (H.st === 'free' && !guard && M.on) M.stop();
      const still = clamp(1 - H.amp * 4, 0, 1), want = M.on && M.name === 'guard' ? still : 1; M.legs += clamp(want - M.legs, -dt * 8, dt * 8);
      const go = M.step(dt);
      if (H.st === 'move') {
        if (H.aim != null && M.u < 0.4) H.yaw += angDiff(H.aim, H.yaw) * Math.min(1, dt * 16);
        const cy = Math.cos(H.yaw), sy = Math.sin(H.yaw), nudge = mag > 0.01 && !MOVES[M.name].taken ? 0.9 * mag : 0, a = nudge ? (() => { const cc = Math.cos(camYaw), cs = Math.sin(camYaw); return Math.atan2(cc * mx - cs * my, -cs * mx - cc * my); })() : 0;
        tvx = (go.x * cy + go.z * sy) / dt + Math.sin(a) * nudge; tvz = (-go.x * sy + go.z * cy) / dt + Math.cos(a) * nudge;
        for (const h of M.hits) H.onBlow?.(h, M.name);
        if (H.more && M.ripe()) combo();
        else if (!M.on && !H.down) { H.st = 'free'; H.comboT = COMBO.includes(M.name) ? 0.3 : 0; H.cdA = 0.05; }
      }
    }
    if (H.st === 'free') {
      if (H.lane === 'side') { if (Math.abs(mx) > 0.05) { const yw = mx > 0 ? Math.PI / 2 : -Math.PI / 2; H.yaw += angDiff(yw, H.yaw) * Math.min(1, dt * 14); tvx = Math.sign(mx) * H.pace * Math.min(1, Math.abs(mx)); H.emote = null; } }
      else if (mag > 0.01) { const cy = Math.cos(camYaw), sy = Math.sin(camYaw), yw = Math.atan2(cy * mx - sy * my, -sy * mx - cy * my); H.yaw += angDiff(H.face ?? yw, H.yaw) * Math.min(1, dt * 14); tvx = Math.sin(yw) * H.pace * mag * (H.face != null ? 0.78 : 1); tvz = Math.cos(yw) * H.pace * mag * (H.face != null ? 0.78 : 1); H.emote = null; }      // (someone who is aiming faces what they aim at, whichever way they go, and goes a little slower)
      else if (H.face != null) H.yaw += angDiff(H.face, H.yaw) * Math.min(1, dt * 14);
      if (held && H.armed && !H.mover && H.cdA <= 0) startSwing(H.comboT > 0 ? (H.combo + 1) % 3 : 0);      // holding the button keeps the staff moving
    } else if (H.st !== 'move') {
      H.t += dt; const u = H.t / H.dur;
      if (!H.hitDone && u >= 0.32) { H.hitDone = true; H.onHit?.(H.combo, STAFF); }
      if (u >= 1) { if (H.queued && H.combo < 2) startSwing(H.combo + 1); else { H.st = 'free'; H.comboT = H.combo < 2 ? 0.34 : 0; H.cdA = H.combo < 2 ? 0.03 : 0.2; } }
    }
    const k = H.st === 'free' && !(H.stun > 0 && H.mover) ? Math.min(1, dt * (body.grounded ? 16 : 5)) : H.stun > 0 ? Math.min(1, dt * 5) : 1; H.vx += (tvx - H.vx) * k; H.vz += (tvz - H.vz) * k;
    if (H.shove) { H.vx += H.shove[0]; H.vz += H.shove[1]; }      // (kept at arm's length from somebody they fight: game.js)
    if (H.lane === 'side') H.vz = (H.laneZ - H.z) * 8;                                             // held to its lane
    H.air = Math.max(0, H.air - dt);
    if (jump && H.jump > 0 && body.grounded && H.air <= 0 && H.stun <= 0) { H.vy = H.jump; H.air = 0.18; H.onJump?.(); }
    else if (body.grounded && H.air <= 0) H.vy = 0;                                                  // on the ground it asks for no fall: pressing down into a floor makes the controller stall (it is kept on slopes and steps by snapping)
    else H.vy = Math.max(-30, H.vy - 22 * dt);
    const m = body.move(H.vx * dt, H.vy * dt, H.vz * dt, H.carry); H.carry = null;                 // carry: the floor underfoot is moving (see physics.js)
    if (H.vy > 0 && m.y < H.vy * dt * 0.2) H.vy = 0;                                               // a head met a ceiling
    if (H.shove) { H.vx -= H.shove[0]; H.vz -= H.shove[1]; H.shove = null; }
    H.x = body.x; H.y = body.y; H.z = body.z; H.grounded = body.grounded;
    const sp = Math.hypot(m.x, m.z) / dt;                                                          // how fast it really went, over whatever it stands on: legs do not run against a wall
    H.amp += clamp((H.st === 'free' ? Math.min(1.3, sp / 4) : 0) - H.amp, -dt * 7, dt * 7); if (sp > 0.3) H.phase += dt * (6 + sp * 1.9);
    if (H.st === 'free' && sp > 2 && body.grounded && (H.stepT -= dt) <= 0) { H.stepT = 0.3; H.onStep?.(); }
  };
  // shoved: by a hazard or a blow. The walker is carried that way for a moment and cannot steer.
  H.knock = (vx, vy, vz, stun = 0.25) => { H.vx = vx; H.vz = vz; H.vy = vy; H.air = 0.18; H.stun = stun; H.st = 'free'; };
  // a blow taken by one who fights: they turn to where it came from and flinch, reel or go down
  H.takes = (kind, from) => { if (!H.mover || H.down) return; if (from != null) H.yaw += angDiff(from, H.yaw) * 0.7; H.do(kind, { aim: from }); };
  H.destroy = () => { body.destroy(); };
  H.place = (x, y, z, yaw) => { body.place(x, y, z); H.x = H.px = x; H.y = H.py = y; H.z = H.pz = z; H.vx = H.vy = H.vz = 0; H.laneZ = z; if (yaw != null) H.yaw = yaw; };
  return H;
}

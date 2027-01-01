// What a game sounds like. This listens to what the game says happened (the fx names of play/game.js) and to how its things are
// moving, and asks the mixer (audio.js) for the sounds: a coin, a blow, a footstep on grass, a carton landing on a pallet, an
// engine following its car. The scene tells it when play starts and stops and hands it each frame. It keeps no state of the game.
//   const GS = createGameSound(E, A);   GS.start(game, doc.settings.sound, { stone });   GS.event(name, T, data);   GS.frame(dt);   GS.change(sound);   GS.stop();
import { FOR_EVENT, SFX } from './sfx.js';
import { STYLES } from './music.js';
import { groundUnder } from '../animal/ground.js';

// what a thing is made of, by what it is called: the first that fits
const MADE_OF = [[/box|carton|cereal|cake|rubik/i, 'card'], [/pallet|bench|barrel|fence|plank|sling|bridge|house/i, 'wood'], [/tire|tyre|ball|shot|wheel/i, 'rubber'], [/can\b|tin|container|forklift|bicycle|car\b|plane|mug|lantern|bell/i, 'metal'],
  [/crate|drum|cone|bucket|trash|sign|coin/i, 'plastic'], [/stone|rock|boulder|slab|wall|jizo|toro|grave/i, 'stone']];
export const madeOf = (name) => { for (const [re, m] of MADE_OF) if (re.test(name)) return m; return 'card'; };

export function createGameSound(E, A) {
  const GS = { on: false, playing: null }; let score = null, game = null, snd = null, stone = false, waiting = false, t0 = 0, ended = false, air = 0, vel = new WeakMap(), struck = new WeakMap(), fall = 0, missing = null, roar = 0;
  const at = (T) => { try { return T && game ? game.at(T) : null; } catch { return null; } };
  const begin = () => {        // music and air, once sound is allowed
    waiting = false; if (!GS.on || !snd) return; A.setAmbience(snd.air || 'none');
    const own = snd.track && GS.trackOf ? GS.trackOf(snd.track) : null;         // the author's own track, if this device has it
    if (own && typeof own.then === 'function') own.then((data) => { if (!GS.on) return; if (data) { A.playTrack(data, { loop: true }).catch(() => fallback()); GS.playing = 'track:' + snd.track; } else { missing = snd.track; fallback(); } }, () => fallback()); else fallback();
  };
  const fallback = () => { if (!GS.on) return; if (snd.music === 'score' && score) { A.playMusic('score', { score, layers: !!game?.layers?.() }); GS.playing = 'score'; } else if (STYLES[snd.music] || snd.music === 'score') { const style = STYLES[snd.music] ? snd.music : 'calm'; A.playMusic(style, { seed: snd.tune || 1, intensity: 0.6 }); GS.playing = style; } else { A.stopMusic(); GS.playing = null; } };
  GS.under = (on) => A.dive?.(on);      // (an eye under water hears everything dully: audio.js)
  GS.clock = () => (GS.on ? A.clock() : null);      // where in the music whoever listens is (audio.js), for a game that counts on it
  GS.missing = () => missing;         // the name of a track the world asked for that this device does not have (so the studio can say so)

  // sound: the world's settings.sound { music, tune, musicVolume, air, airVolume, effects, track }. o.stone: the ground is hard underfoot; o.score: the world's own score, played where music is "score"
  GS.start = (G, sound, o = {}) => {
    GS.stop(0.2); game = G; snd = sound || {}; stone = !!o.stone; score = o.score || null; GS.on = true; ended = false; t0 = E.time || 0; air = 0; fall = 0; missing = null; vel = new WeakMap(); struck = new WeakMap();
    A.setVolumes({ music: snd.musicVolume ?? 0.6, ambience: snd.airVolume ?? 0.6, effects: snd.effects ?? 0.8 });
    const H = G && G.player && G.player.walker; if (H) H.onStep = () => A.play('footstep', { pos: [H.x, H.y, H.z], material: stone ? 'stone' : 'grass' });
    // whoever goes on hooves is heard by them, each as hard as it comes down, on what it comes down on
    for (const T of G?.things?.values?.() || []) if (T.steed) T.steed.onHoof = (s) => { if (GS.on && A.ready()) A.play('hoof', { pos: [s.x, s.y, s.z], material: s.on || groundUnder(E, s.x, s.y, s.z), strength: Math.min(1, 0.28 + (s.speed || 0) * 0.06) * (T.steed.size || 1), pitch: s.fore ? 1.05 : 0.95 }); };
    if (A.ready()) begin(); else waiting = true;
  };
  // the world sounds otherwise from now on (play/alter.js): the music gives way to another, the air of the place to another air. A track of the author's own plays on
  GS.change = (sound) => { if (!GS.on || !sound) return; const was = snd || {}; snd = { ...was, ...sound }; A.setVolumes({ music: snd.musicVolume ?? 0.6, ambience: snd.airVolume ?? 0.6, effects: snd.effects ?? 0.8 }); if (waiting || !A.ready()) return; if (snd.air !== was.air) A.setAmbience(snd.air || 'none', 3); if ((snd.music !== was.music || snd.tune !== was.tune) && !String(GS.playing || '').startsWith('track:')) fallback(); };
  GS.unlocked = () => { if (GS.on && waiting && A.ready()) begin(); };      // play began before the page had been touched: start now
  GS.stop = (fade = 0.4) => { if (!GS.on && !game) return; GS.on = false; waiting = false; const H = game && game.player && game.player.walker; if (H) H.onStep = null; game = null; GS.playing = null; A.layers?.(null); A.quiet(fade); };

  // the game says something happened. T: the thing it happened to (or null), data: what the game said about it
  GS.event = (name, T, data) => {
    if (!GS.on || !A.ready()) return; if (name === 'tap' && data?.mine && data.key != null) { A.note?.(data.voice, data.key); return; }      // (a note struck in a song is the note itself, in the part's own voice: play/taps.js)
    let sound = FOR_EVENT[name] ? FOR_EVENT[name](data || {}) : name, pos = data && data.pos ? data.pos : at(T), gain = 1;
    if (name === 'score') return;                                                     // (whatever gave the points has made its own sound)
    if (name === 'pickup' && T) { const k = T.e.kind || ''; if (/gem/.test(k)) sound = 'gem'; else if (/star|pearl/.test(k)) sound = 'star'; else if (/heart|blossom/.test(k)) sound = 'heart'; }
    if (name === 'hurt' && T && game && T !== game.player) sound = 'hit';
    if (name === 'win' || name === 'lose' || name === 'finish') { if (ended) return; ended = true; pos = null; A.stopMusic(1.4); A.motorStop(); }       // the last word is the game's: the music gives way to it
    if (name === 'jump' || name === 'respawn' || name === 'reset' || name === 'down') gain = 0.8;
    if (name === 'arrive' || name === 'leave' || name === 'stage') pos = null;                    // (news of the settlement: it has no place in the world)
    if (name === 'shot' && T && game && T !== game.player) gain = 0.7; if (name === 'echo') gain = 0.35;
    if (SFX[sound]) A.play(sound, { pos, gain });
  };

  // every frame while a game is played: where the listener is, engines, landings, and things striking things
  GS.frame = (dt) => {
    if (!GS.on || !game || !A.ready()) return; const cam = E.three && E.three.camera;
    if (cam) { const m = cam.matrixWorld.elements; A.listen([m[12], m[13], m[14]], [m[0], m[1], m[2]]); }
    const live = game.status === 'playing', P1 = game.player;
    { const l = GS.playing === 'score' && game.layers ? game.layers() : null; if (l) A.layers(l); }      // (parts of the score that come and go with the game: play/layers.js)
    // -- engines: every car, every boat that has one, and every aeroplane, the player's by the stick and the others at a steady pull
    for (const T of game.things.values()) { if (!T.car?.engine && !T.plane) continue; if (!live || T.gone || (T.c.enter && !T.taken && !T.c.bot && T !== P1)) { A.motorStop(T.id); continue; } const p = at(T), mine = T === P1 || (!!T.taken && T.taken === P1), mv = mine && E.input ? E.input.move() : null;
      if (T.car) A.motor(T.id, { kind: T.car.engine, voice: T.def?.driven?.ride?.voice, speed: T.car.speed, throttle: T.car.gas ?? (mine ? Math.abs(mv[1]) : 0.55), revs: T.car.revs, skid: T.car.wheels ? T.car.wheels.reduce((s, w) => Math.max(s, w.contact && !w.on?.loose ? w.skid : 0), 0) : 0, rough: T.car.wheels ? T.car.wheels.reduce((s, w) => s + (w.contact && w.on?.loose ? 0.25 : 0), 0) : 0, pos: mine ? null : p, gain: mine ? 1 : 0.7 }); else A.motor(T.id, { kind: 'plane', speed: T.plane.speed, throttle: T.plane.speed > T.plane.cruise + 2 ? 1 : 0.5, pos: mine ? null : p }); }
    // -- a ski that tows somebody into waves: idling beside them, hard at it while it pulls, and away
    // -- a ski that somebody rides: its engine as far open as their hand has it, racing while it is out of the water, silent while they swim back to it
    (game.surf?.jets || []).forEach((J, i) => { if (!live || J.state === 'lost' || J.state === 'back') { A.motorStop('jet' + i); return; } const air = J.state === 'air'; A.motor('jet' + i, { kind: 'car', speed: J.speed * 1.6 + (air ? 10 : 0) + (J.surge > 0 ? 5 : 0), throttle: air ? 0.3 : Math.max(0.1, J.gas || 0), pos: [J.x, J.y, J.z], gain: 0.55 }); });
    (game.surf?.skis || []).forEach((K, i) => { if (!live) { A.motorStop('ski' + i); return; } A.motor('ski' + i, { kind: 'car', speed: K.speed * 1.6, throttle: K.mode === 'pull' ? 0.9 : K.mode === 'by' ? 0.08 : 0.6, pos: [K.x, K.y, K.z], gain: 0.5 }); });
    // -- boards on snow, and the avalanche behind (play/slope.js)
    (game.slope?.riders || []).forEach((T, i) => { const R = T.slope; if (!live || T.gone) { A.motorStop('board' + i); return; } const mine = T === P1, back = game.slope.behind, loose = game.slope.slides.reduce((m, a) => Math.max(m, a.state === 'waits' ? 0 : a.power), 0); A.motor('board' + i, { kind: 'board', speed: R.speed, skid: R.skid, air: R.state === 'air' || R.state === 'rail', rumble: mine ? loose * Math.max(0.25, Math.min(1, 1.15 - (back ?? 120) / 110)) : 0, pos: mine ? null : [R.x, R.y, R.z], gain: mine ? 1 : 0.8 }); });
    // -- waves that break: the roar of the nearest, from where it is going over just now, swelling and sinking one over the other
    const B = E.sea?.waves?.breaks; if (B?.on && (roar -= dt) <= 0) { roar = 0.55; const t = E.sea.now(), c = cam?.matrixWorld.elements; let best = null; for (const w of B.live(t)) { const on = t - w.t0 - w.slip; if (on < -1 || on > w.last) continue; const p = B.place(w, t, Math.min(w.L, Math.max(0, w.V * (on - w.T))), 0), d = c ? Math.hypot(p[0] - c[12], p[1] - c[14]) : 0; if (!best || d < best.d) best = { d, w, p }; } if (best) A.play('roar', { pos: [best.p[0], E.sea.level + 0.5, best.p[1]], gain: Math.min(1.1, 0.35 + 0.35 * best.w.H) }); }
    // -- the player comes down: a thud, by how far
    const H = P1 && P1.walker; if (H) { if (!H.grounded) { air += dt; fall = Math.min(fall, H.vy || 0); } else { if (air > 0.28) A.play('land', { pos: [H.x, H.y, H.z], gain: Math.max(0.35, Math.min(1, -fall / 9)) }); air = 0; fall = 0; } }
    // -- things striking things: a body whose speed changes all at once has hit something. Louder the harder and the heavier.
    if ((E.time || 0) - t0 < 0.4) return; let made = 0;
    for (const e of E.entities) { const b = e.body; if (!b || !b.isDynamic || !b.isDynamic() || b.isSleeping()) { if (b) vel.delete(e); continue; } const v = b.linvel(), was = vel.get(e); vel.set(e, [v.x, v.y, v.z]); if (!was || made >= 3) continue;
      const dv = Math.hypot(v.x - was[0], v.y - was[1], v.z - was[2]); if (dv < 1.5) continue; const now = E.time || 0, last = struck.get(e); if (last != null && now - last < 0.12) continue; struck.set(e, now);
      const p = b.translation(); if (A.play('knock', { pos: [p.x, p.y, p.z], strength: Math.min(1, dv * Math.sqrt(Math.min(40, b.mass())) / 16), material: madeOf(`${e.asset || ''} ${e.kind || ''} ${e.name || ''}`) })) made++; }
  };
  return GS;
}

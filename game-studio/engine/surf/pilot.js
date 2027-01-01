// Hands for somebody who surfs with nobody at the controls: a bot in a world, and the robot that plays the demo in a check. It sees what whoever plays sees (how high up the
// face they are, how near the lip, how far behind the break) and answers with the same stick and buttons.
//   const hands = createPilot({ bold, turn, of })      hands(R, t) -> { along, up, a, b }      bold: 0 rides along, 1 goes for everything      turn, of: it takes every of-th wave, the turn-th of them
// In the air it takes hold of the board, and where there is time enough it turns: half round on a short flight, right round on a long one, and lets go of the stick in time to come down straight.
// Every third time at the top it gathers itself on the way up, and flies.
// A wave over 2.8 m that runs along nearly as fast as a board goes is raced: a line held a little above halfway up the face, where a board is fastest, no going back for the tube, and a turn at
// the top only when it has got well ahead of where the wave breaks.
export function createPilot(o = {}) {
  const bold = o.bold ?? 1, of = Math.max(1, o.of | 0), mine = (w) => !w || of < 2 || ((w.k % of) + of) % of === (o.turn | 0); let way = -1, pressed = -9, cut = -9, round = 0, tried = null, since = 0, tops = 0, turns = 0, flew = false, on = null, best = 0, rode = 0, nose = -1, nosed = -9;
  return (R, t) => {
    const i = { along: 0, up: 0, a: false, b: false };
    // (where several wait, each goes for the waves that are theirs: turn of them, of every `of`)
    if (R.state === 'tow') { i.a = !(R.sling > 0.9 || R.u < 1.1); i.along = 0; return i; }      /* (towed: holds on until the moment is right, and no longer than until the wave is nearly on them) */ if (R.state === 'wait') { const go = mine(R.spot.w); i.a = (R.tows ? R.ready || R.coming : R.ready) && go; if (!go && (R.coming || R.ready)) i.up = 1; since = t; return i; }      /* (a wave that is somebody else's: out of its way, towards the open sea, and over its back) */ if (R.state === 'catch') { i.a = R.tau > -1.05; since = t; return i; } if (R.state === 'air') { way = -1; if (!flew) { flew = true; const T = 2 * Math.max(0, R.v[2]) / 8.4; turns = R.hop || bold < 0.7 ? 0 : T > 1.2 ? 2 : T > 0.66 ? 1 : 0; } i.b = !R.hop && R.t > 0.12; if (turns && Math.abs(R.spin) < turns * Math.PI - 0.5) i.along = 1; return i; } flew = false; if (R.state !== 'ride') return i;
    // how tight a race it is: the most the board has gone along on this wave against how fast the wave breaks along (until that is known, by its height: a board does about 4.8 times the root of it)
    if (on !== R.wave) { on = R.wave; best = 0; rode = t; } best = Math.max(best, R.v?.[0] || 0); const pace = t - rode > 2.5 ? best : 4.8 * Math.sqrt(R.wave.H), tight = R.wave.H > 2.8 && R.wave.V > 0.86 * pace;
    if (tight) { const ahead = R.tau < -0.45, top = ahead && R.h > 0.5; if (!ahead) way = -1; i.along = 1; i.up = top ? 1 : Math.max(-1, Math.min(1, (0.56 - R.h) * 4)); i.b = R.under; if (top && R.atLip && t - pressed > 0.9 && bold > 0.2) { i.a = true; pressed = t; } return i; }
    // a wave with room under its lip: once on it, when some of it has been ridden, back to where it goes over, low, a while under it, and out again before it shuts
    if (bold > 0.6 && R.wave.room > 1 && R.wave.H <= 2.8 && tried !== R.wave && t - since > 3.5 && R.h < 0.75) { tried = R.wave; since = t; way = 0; }      // (not on a big one: whoever dawdles there is not let out again)
    if (way === 0) { const out = R.inside > 0.8 + 1.6 * bold || t - since > 7 || R.tau > R.wave.table.land + 0.9; i.b = true; i.along = out ? 1 : R.tau < 0.95 ? -1 : R.tau > 1.5 ? 1 : 0; if (out && !R.under && R.tau < 0.7) way = -1; if (t - since > 11) way = -1; return i; }
    // a long board: now and then, where the wave lets it run in trim and the break is not far behind, to the nose, and there for a little over four seconds; back in good time when the trim is going
    if (R.nosey && bold > 0.4) { if (nose < 0 && t - nosed > 4.5 && R.h > 0.42 && R.h < 0.68 && R.tau < 0.3 && R.tau > -0.9 && !R.under) nose = t; if (nose >= 0) { if (t - nose > 4.3 || R.h < 0.3 || R.h > 0.86 || R.tau > 0.45 || R.tau < -1.9 || R.under) { nose = -1; nosed = t; } else { i.b = true; i.along = R.tau < -1.1 ? 0.3 : 1; i.up = Math.max(-0.35, Math.min(0.35, (0.55 - R.h) * 3)); return i; } } }
    // too far back: straight along, below the lip, tucked if it is over them already
    if (R.under || R.tau > 0.5) { i.along = R.wave.H > 2.8 || R.tau > (bold > 0.6 ? 1.1 : 0.5) ? 1 : 0; i.b = R.under; way = -1; return i; }
    // too far out on the shoulder: right round and back
    if (R.tau < -1.5 && R.wave.H <= 2.8 && R.fast > 5 && t - cut > 4 && bold > 0.3) { cut = t; round = 1.05; } if (round > 0) { round -= 1 / 60; i.along = -1; i.up = 0.2; return i; }
    // up and down the face: round hard at the foot, off the lip at the top
    if (R.h < 0.30) { if (way !== 1) tops++; way = 1; } else if (R.h > 0.74) way = -1; i.up = way * (R.tau > 0.2 ? 0.7 : 1); i.along = 0.8; const fly = bold > 0.75 && tops % 3 === 2 && way === 1 && !R.under && R.tau < 0.5;      // (gathered from the foot of the wave on: held until the lip lets them go)
    if (fly) { i.a = true; return i; } if (R.atLip && t - pressed > 0.7 && bold > 0.2) { i.a = true; pressed = t; way = -1; } return i;
  };
}

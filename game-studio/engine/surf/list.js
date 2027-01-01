// Every trick a surfer has here, and how each is pressed: for the leaf called Tricks on a game's title card (studio/player.js), for the tips said between waves (play/surf.js), and for docs/SURF.md.
// The two buttons are called by what stands on them: Snap and Tuck on the wave, Flip and Grab in the air. Nothing here knows of a screen or of a game.
//
//   TRICKS: [{ id, group, name, how, tip, wet, nosey }]      how: in a sentence or two; tip: the same, short enough to be read on the way out to the next wave (no tip: the first wave teaches it)
//   tricksFor({ wet, nosey }) -> those that this board can do      wet: it does not leave the water; nosey: it is walked along to its nose
//   doneBy(k, down) -> [id]      which of them a move that was counted is: k as in tricks.js, and for a flight what was told of it as it came down
//   nextTip(known, board, n) -> { id, text } | null      the next one that has not been done yet; n goes on from one to the next, so that nobody is told the same thing twice running
export const GROUPS = [['face', 'On the wave'], ['air', 'In the air'], ['land', 'As you land']];
export const TRICKS = [
  { id: 'snap', group: 'face', name: 'Snap, or off the lip', how: 'Climb to the top and press Snap. The harder you climb, the more it is worth.' },
  { id: 'slide', group: 'face', name: 'Tail slide', how: 'At the top, tap Snap twice, quickly.', tip: 'at the top, tap Snap twice for a tail slide' },
  { id: 'layback', group: 'face', name: 'Layback', how: 'On the open face, hold both buttons. The longer you hold, the more it is worth. After about two and a half seconds you fall.', tip: 'on the open face, hold both buttons for a layback' },
  { id: 'pump', group: 'face', name: 'Pump', how: 'Hold Tuck for a moment, let go, and press Snap straight after. It gives you speed.', tip: 'hold Tuck, let go, then Snap straight after, for speed' },
  { id: 'stall', group: 'face', name: 'Stall', how: 'Tap Tuck. The board slows, and the lip catches you up: that is how you get into the tube.', tip: 'tap Tuck to slow down and let the tube catch you up' },
  { id: 'tube', group: 'face', name: 'Tube', how: 'Under the lip, hold Tuck. You see it through your own eyes until you come out.' },
  { id: 'cutback', group: 'face', name: 'Cutback', how: 'Push the stick back the way you came, then turn on again.', tip: 'push the stick back the way you came, then on again: a cutback' },
  { id: 'nose', group: 'face', name: 'Hang five, hang ten', how: 'Riding along the open face, hold Nose. You walk to the front: stay there.', nosey: true },
  { id: 'air', group: 'air', name: 'Air', how: 'Hold Snap as you climb and let go at the top. Hold it longer and you fly higher.', wet: false },
  { id: 'spin', group: 'air', name: 'Spin', how: 'Push the stick to the side. Let go to stop on the nearest half turn.', tip: 'in the air, push the stick to the side to spin', wet: false },
  { id: 'flip', group: 'air', name: 'Backflip, front flip', how: 'Hold Flip and push the stick up or down.', tip: 'in the air, hold Flip and push the stick up to go over', wet: false },
  { id: 'kick', group: 'air', name: 'Kickflip', how: 'Tap Flip. The board turns over under your feet.', tip: 'in the air, tap Flip for a kickflip', wet: false },
  { id: 'shove', group: 'air', name: 'Shove-it', how: 'Tap Grab twice. The board turns round under your feet.', tip: 'in the air, tap Grab twice for a shove-it', wet: false },
  { id: 'varial', group: 'air', name: 'Varial flip', how: 'A kickflip and a shove-it in one flight.', tip: 'a kickflip and a shove-it in one flight make a varial flip', wet: false },
  { id: 'grab', group: 'air', name: 'Grabs', how: 'Hold Grab. The stick chooses which: none for an indy, on for the nose, back for the tail, up for a stalefish, down for a mute. Both buttons: a double grab.', tip: 'hold Grab with the stick up, down, on or back: each is a different hold', wet: false },
  { id: 'tweak', group: 'air', name: 'Tweaked grab', how: 'While you hold it, push the stick up or down. A hold that is kept is worth more too.', tip: 'while you hold a grab, push the stick up or down to tweak it', wet: false },
  { id: 'stomp', group: 'land', name: 'Stomped landing', how: 'Press Grab just as the board touches down. A landing that was a little off counts as clean.', tip: 'press Grab just as you land, to stomp it', wet: false },
  { id: 'revert', group: 'land', name: 'Revert', how: 'Tap Snap straight after you land. The board turns round on the water, and your combination goes on.', tip: 'tap Snap straight after you land: a revert keeps the combination going', wet: false },
];
export const tricksFor = ({ wet = false, nosey = false } = {}) => TRICKS.filter((q) => !(wet && q.wet === false) && !(q.nosey && !nosey));
export function doneBy(k, d) {
  if (k === 'lip') return ['snap']; if (k === 'five' || k === 'ten') return ['nose']; if (k !== 'air' || !d) return TRICKS.some((q) => q.id === k) ? [k] : [];
  return [!d.hop && 'air', d.spin && 'spin', d.flip && 'flip', d.kicks && 'kick', d.shoves && 'shove', d.kicks && d.shoves && 'varial', d.grabs?.length && 'grab', d.tweaked && 'tweak', d.planted && 'stomp'].filter(Boolean);
}
export function nextTip(known, board, n = 0) { const left = tricksFor(board).filter((q) => q.tip && !known.has(q.id)); if (!left.length) return null; const q = left[n % left.length]; return { id: q.id, text: `Try this: ${q.tip}.` }; }

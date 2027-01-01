// Where notices may stand on the studio's page (toasts.js asks, a few times a second while any are there). They have the middle
// column, from the bar down: the first stretch of it that is tall enough and has nothing in it. In play that is under the row of
// chips and what hangs from it, and above whoever is played, who stands in the middle of the picture; where a phone lies on its side and that is
// too little, it is under the player's feet, between the thumbs. Never over a card, a lesson's bubble, the stick or a button.
//   A dialog covers the page: a notice then stands above it, or beside it on a wide screen, or the dialog is made that much shorter.
//
//   const eyes = { hud, stick, mirror };      const place = toastRoom(eyes);      place(height, width) -> see toasts.js
//   eyes.playing = () => 'play' | 'map' (nobody is played) | false;   eyes.touch = () => bool;   eyes.padKey = () => 'Back' | ''      (given once there is a scene to ask)
// firstGap and column are the whole of the reckoning and know nothing of a page (tests/toasts.test.mjs).
const GAP = 8;

// The first gap of at least `need` between y0 and y1 that none of these rectangles reaches into; else the widest there is, or null.
// rects: { left, top, right, bottom }; x0, x1: the column.   -> [from, to]
export function firstGap(rects, need, y0, y1, x0, x1) {
  let y = y0, best = null; const take = (a, b) => { if (b - a > (best ? best[1] - best[0] : 0)) best = [a, b]; };
  for (const r of rects.filter((q) => q.right > x0 && q.left < x1 && q.bottom - q.top > 1 && q.bottom > y0 && q.top < y1).sort((a, b) => a.top - b.top)) {
    if (r.top - GAP - y >= need) return [y, r.top - GAP]; take(y, r.top - GAP); y = Math.max(y, r.bottom + GAP);
  }
  if (y1 - y >= need) return [y, y1]; take(y, y1); return best;
}

// Everything on the page that a notice keeps clear of. (.panel.open: a sheet on a phone; the columns of a wide screen are beside the middle anyway.)
const THINGS = ['#bar', '#dock', '.toolbar', '.panel.open', '#hudTop', '#hudGoal', '#hudTalk', '#hudSay', '#hudBuild', '#pad > button', '.hud-foe', '.chud', '.tfight-order', '.tfight-bar', '.tfight-hint', '.thud-vital', '.thud-told', '#hud.introducing > #hudIntro', '#hudEnd .hud-card', '#playerMenuBtn', '#playerMenu', '#playerCard > *', '#learnBubble', '.arriving', '#buildBar', '#pubFinder'].join(', ');

export function toastRoom(eyes = {}) {
  const page = document.documentElement; let made = 0;
  const size = (name) => parseFloat(getComputedStyle(page).getPropertyValue(name)) || 0, make = (h) => { if (h === made) return; made = h; if (h) page.style.setProperty('--toasts-room', h + 'px'); else page.style.removeProperty('--toasts-room'); };
  const seen = (n) => !n.closest('[hidden]') && n.getClientRects().length > 0;
  return (need, width) => {
    const W = innerWidth, H = innerHeight, wide = W >= 900, on = eyes.playing?.() || false, touch = !!on && !!eyes.touch?.(), out = { max: wide && H >= 600 ? 4 : 3 };
    if (!need) { make(0); return out; }
    // the page is not to be seen yet, or something covers it that says so (data-quiet): they wait. A page that hides #toast (the scripts that take pictures do) is shown none
    if (!document.body.classList.contains('live') || document.querySelector('[data-quiet]:not([hidden])') || (eyes.mirror && getComputedStyle(eyes.mirror).display === 'none')) return { ...out, hold: true, top: -1000 };
    const top = size('--safe-top') + GAP, foot = H - size('--safe-bottom') - GAP, side = wide && !on && !document.body.classList.contains('player') ? size('--size-side') : 0;
    out.wide = Math.min(440, W - 2 * side - 24 - size('--safe-left') - size('--safe-right')); out.key = on ? eyes.padKey?.() || '' : ''; out.skin = on ? eyes.hud?.dataset.hud || 'yard' : '';
    const scrim = [...document.querySelectorAll('.scrim')].filter((s) => !s.hidden && !s.classList.contains('leaving')).at(-1);
    if (scrim) {      // (one at a time there: a dialog is where somebody is at work)
      const box = scrim.querySelector('.dialog') || scrim, d = box.getBoundingClientRect(), beside = W - d.right; out.skin = ''; out.max = 1; out.top = top - 2; out.room = need;
      if (d.top - 6 - out.top >= need) return out;
      if (beside >= 250) { out.x = (d.right + W) / 2 - W / 2; out.wide = beside - 28; out.top = Math.max(top, d.top, (document.getElementById('bar')?.getBoundingClientRect().bottom || 0) + GAP); out.max = 3; out.room = H * 0.6; return out; }
      for (let i = 0; i < 5; i++) { const short = need + out.top + 6 - box.getBoundingClientRect().top; if (short <= 0) break; make(made + Math.ceil(short)); } return out;      // (one that stands in the middle comes down by half of what it is made shorter: a few times over)
    }
    make(0); const half = Math.max(120, Math.min(width || 0, out.wide)) / 2, rects = [...document.querySelectorAll(THINGS)].filter(seen).map((n) => n.getBoundingClientRect());
    if (on) {
      if (on !== 'map') rects.push({ left: W / 2 - 40, right: W / 2 + 40, top: H * 0.4, bottom: H * 0.64 });      // whoever is played, and what they aim at
      if (eyes.stick && touch) { const s = eyes.stick.getBoundingClientRect(), r = 58 * (parseFloat(eyes.stick.style.getPropertyValue('--touch-size')) || 1); rects.push({ left: s.left - r, right: s.left + r, top: s.top - r, bottom: s.top + r }); }      // (the stick is drawn round a point)
    }
    const gap = firstGap(rects, need, top, foot, W / 2 - half, W / 2 + half);
    if (gap && gap[1] - gap[0] >= Math.min(need, 34)) { out.top = gap[0]; out.room = gap[1] - gap[0]; }
    else { const bar = document.getElementById('bar')?.getBoundingClientRect(); out.top = (bar?.height ? bar.bottom : top) + GAP; out.room = need; if (on) out.max = 1; }      // (nowhere at all: a sheet pulled up to the bar. Then over its head, for as long as it takes to read)
    out.through = touch && out.top + need > H * 0.28;      // (from there down the left half of the screen is the thumb's: engine/input.js)
    return out;
  };
}

// What a song to tap along with shows (engine/play/taps.js): a track across the screen on which the notes of one part come from the right to a ring, low ones on the lower line and high
// ones on the upper; a wide pad for each thumb, the low notes' under the right one; and how it is going. The track is a canvas of its own in the page, drawn again with every picture from
// where the music is at that moment, so that it runs as evenly as the picture does. Nothing here judges anything: it shows what the game says.
//   const hud = createTapsHud(document.getElementById('hud'), { button(el, 'a' | 'b'): makes el one of the game's two buttons, hands(): 'keys' | 'touch' | 'pad' });
//   hud.update(taps, playing)      taps: G.hud().taps, or nothing where the game is no song      hud.on
const WORDS = { on: 'Right on', good: 'Good', missed: 'Missed', stray: 'Nothing there' }, NAMES = { keys: ['Space', 'Shift'], touch: ['', ''], pad: ['A', 'B'] };
const LOW = '#f2b22a', HIGH = '#bfe9f2', INK = '#0d1411', PALE = 'rgb(240 232 214 / ';

export function createTapsHud(root, o = {}) {
  const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };
  const box = el('div', 'hud-taps'), cv = el('canvas', 'hud-taps-track'), said = el('div', 'hud-taps-said'), run = el('div', 'hud-taps-run'), tally = el('div', 'hud-taps-tally'), first = el('div', 'hud-taps-first', 'Listen first. Then strike each note as it reaches the ring.');
  const pads = el('div', 'hud-taps-pads'), high = el('button', 'hud-tap hud-tap--high'), low = el('button', 'hud-tap hud-tap--low'); high.type = low.type = 'button'; high.id = 'tapHigh'; low.id = 'tapLow';
  const face = (b, name) => { const s = el('span', '', name), k = el('small', ''); b.append(s, k); return k; }, keyHigh = face(high, 'High'), keyLow = face(low, 'Low');
  cv.setAttribute('aria-hidden', 'true'); said.setAttribute('aria-live', 'off'); tally.setAttribute('role', 'status'); box.hidden = pads.hidden = true; box.append(first, cv, said, run, tally); pads.append(high, low); root.append(box, pads);
  o.button?.(low, 'a'); o.button?.(high, 'b');
  const H = { on: false, el: box }, g = cv.getContext('2d'); let w = 0, h = 0, ratio = 1, lastKey = '', lastTally = '', lastHands = '', seen = 0, top = -1;
  // (the track lies just under the chips, however many rows of them there are and wherever a look puts them: looked at a few times a second)
  const place = () => { const chips = root.querySelector('.hud-top'), r = chips?.getBoundingClientRect(), mine = root.getBoundingClientRect(), y = Math.round((r && r.height ? r.bottom - mine.top : 48) + 30); if (y !== top) { top = y; root.style.setProperty('--h-taps', y + 'px'); } };
  const fit = () => { const r = cv.getBoundingClientRect(), d = Math.min(3, window.devicePixelRatio || 1); if (!r.width) return false; if (Math.round(r.width * d) !== cv.width || Math.round(r.height * d) !== cv.height) { cv.width = Math.round(r.width * d); cv.height = Math.round(r.height * d); } w = r.width; h = r.height; ratio = d; return true; };

  const draw = (t) => {
    if (!fit()) return; g.setTransform(ratio, 0, 0, ratio, 0, 0); g.clearRect(0, 0, w, h);
    const x0 = Math.max(46, Math.min(96, w * 0.15)), per = (w - x0 - 18) / (t.ahead || 4), yHigh = h * 0.3, yLow = h * 0.7, rLow = Math.min(17, h * 0.2), rHigh = rLow * 0.72, bars = t.perBar || 4;
    // the two lines, and where each beat will be when it reaches the ring: a bar's first one stands out
    g.lineWidth = 1; g.strokeStyle = PALE + '.16)'; for (const y of [yHigh, yLow]) { g.beginPath(); g.moveTo(8, y); g.lineTo(w - 8, y); g.stroke(); }
    for (let b = Math.ceil(t.beat - 0.5); b <= t.beat + (t.ahead || 4); b++) { const x = x0 + (b - t.beat) * per; if (x < 8 || x > w - 8 || b < 0) continue; const strong = b % bars === 0; g.strokeStyle = PALE + (strong ? '.34)' : '.12)'); g.beginPath(); g.moveTo(x, strong ? 6 : h * 0.18); g.lineTo(x, strong ? h - 6 : h * 0.82); g.stroke(); }
    // the ring a note is struck in, one on each line; it lights for a moment when one was
    const lit = t.last && t.last.age < 0.16 && (t.last.grade === 'on' || t.last.grade === 'good') ? t.last : null;
    for (const [lane, y, r] of [[0, yLow, rLow], [1, yHigh, rHigh]]) { const mine = lit && lit.lane === lane; g.lineWidth = mine ? 4 : 2.5; g.strokeStyle = mine ? (lit.grade === 'on' ? LOW : '#fff') : PALE + '.8)'; g.beginPath(); g.arc(x0, y, r + 5, 0, Math.PI * 2); g.stroke(); if (mine) { g.fillStyle = lit.grade === 'on' ? 'rgb(242 178 42 / .3)' : 'rgb(255 255 255 / .2)'; g.fill(); } }
    // the notes: to come, struck (a ring that opens and is gone), or let by (grey, and on its way out)
    for (const [dt, lane, state] of t.notes) { const x = x0 + dt * per, y = lane ? yHigh : yLow, r = lane ? rHigh : rLow; if (x > w + r || x < -r) continue;
      if (state === 1 || state === 2) { const age = Math.max(0, -dt); if (age > 0.6) continue; g.lineWidth = 3; g.strokeStyle = (state === 1 ? 'rgb(242 178 42 / ' : 'rgb(255 255 255 / ') + (1 - age / 0.6).toFixed(2) + ')'; g.beginPath(); g.arc(x0, y, r + 5 + age * 26, 0, Math.PI * 2); g.stroke(); continue; }
      if (state === 3) { g.fillStyle = PALE + '.22)'; g.beginPath(); g.arc(x, y, r * 0.8, 0, Math.PI * 2); g.fill(); continue; }
      g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); if (lane) { g.fillStyle = INK; g.fill(); g.lineWidth = 4; g.strokeStyle = HIGH; g.stroke(); } else { g.fillStyle = LOW; g.fill(); g.lineWidth = 2.5; g.strokeStyle = INK; g.stroke(); } }
  };

  H.update = (t, playing = true) => {
    const on = !!t && playing; if (on !== H.on) { H.on = on; box.hidden = pads.hidden = !on; lastKey = lastTally = ''; said.textContent = ''; run.textContent = ''; } if (!on) return;
    const hands = o.hands?.() || 'keys'; if (hands !== lastHands) { lastHands = hands; const n = NAMES[hands] || NAMES.keys; keyLow.textContent = n[0]; keyHigh.textContent = n[1]; pads.dataset.hands = hands; }
    if (seen++ % (seen < 90 ? 4 : 30) === 0) place(); draw(t);      // (often while the chips are still arriving, then now and again)
    // what the last press was, said once for each; how many in a row; and how far along it is
    const key = t.last ? `${t.last.grade}|${t.last.at}` : '';
    if (key !== lastKey) { lastKey = key; if (t.last) { said.textContent = WORDS[t.last.grade] || ''; said.dataset.grade = t.last.grade; said.classList.remove('is-new'); void said.offsetWidth; said.classList.add('is-new'); } }
    const many = t.combo >= 5 ? `${t.combo} in a row` : ''; if (run.textContent !== many) run.textContent = many;
    const tal = `${t.hit} of ${t.total}`; if (tal !== lastTally) { lastTally = tal; tally.textContent = tal; tally.setAttribute('aria-label', `${t.hit} of ${t.total} notes struck; ${t.need} in a hundred win it`); }
    tally.style.setProperty('--v', (t.total ? t.done / t.total : 0).toFixed(3)); first.hidden = !(t.wait > 0.4); if (pads.classList.contains('is-dull') !== !!t.dull) pads.classList.toggle('is-dull', !!t.dull);
  };
  return H;
}

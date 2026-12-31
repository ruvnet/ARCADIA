// The console HUD, for a world looked into from one fixed corner (camera.mode 'iso'; the look is chosen in shell.js): one
// instrument board along the foot of the picture, the way a role-playing game on a desk has always had one. It is drawn in the
// page, over the picture, so it costs the frame nothing.
//
// What is on the board, left to right:
//   the log       what is to be done now, and the last things done, as lines on a dark glass
//   strength      one lamp for each point, if whoever is played has any
//   pockets       what is carried: every Pickup with a name that a Trigger will ask for
//   readouts      whatever else the game counts (score, time left, a timer's label)
//   the clock     the hour in the story, on a dial
//
//   const board = createConsoleHud(document.getElementById('hud'));
//   board.show(true | false);   board.update({ quest: { n, of, text }, has: ['Clock key'], hp, maxHp, readouts: [{ label, value, low }], minutes, playing });
const NS = 'http://www.w3.org/2000/svg';
const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };
const POCKETS = 4;
// what part of the day an hour belongs to, in a word
const WORD = (h) => (h < 5 ? 'night' : h < 7 ? 'first light' : h < 11 ? 'morning' : h < 14 ? 'midday' : h < 17 ? 'afternoon' : h < 19 ? 'late afternoon' : h < 21 ? 'dusk' : 'night');

export function createConsoleHud(host) {
  const board = el('div', 'chud'); board.hidden = true; board.setAttribute('role', 'group'); board.setAttribute('aria-label', 'The game');
  // the log
  const log = el('div', 'chud-part chud-log'), step = el('span', 'chud-label', 'Task'), lines = el('ol', 'chud-lines'); lines.setAttribute('aria-live', 'polite'); log.append(step, lines);
  // strength
  const vital = el('div', 'chud-part chud-vital'), lamps = el('div', 'chud-lamps'); vital.append(el('span', 'chud-label', 'Strength'), lamps); vital.hidden = true;
  // pockets
  const pockets = el('div', 'chud-part chud-pockets'), slots = el('ol', 'chud-slots'); pockets.append(el('span', 'chud-label', 'Carrying'), slots);
  for (let i = 0; i < POCKETS; i++) slots.append(el('li', 'chud-slot'));
  // readouts
  const outs = el('div', 'chud-part chud-outs'); outs.hidden = true;
  // the clock: a dial with two hands, and the hour in figures beside it
  const clock = el('div', 'chud-part chud-clock'), dial = document.createElementNS(NS, 'svg'); dial.setAttribute('viewBox', '0 0 48 48'); dial.setAttribute('aria-hidden', 'true'); dial.setAttribute('class', 'chud-dial');
  dial.innerHTML = '<circle cx="24" cy="24" r="21.5" class="rim"/><circle cx="24" cy="24" r="18.5" class="face"/>' + Array.from({ length: 12 }, (_, i) => { const a = i * Math.PI / 6, r0 = i % 3 ? 15.6 : 14.2; return `<path d="M${(24 + Math.sin(a) * r0).toFixed(2)} ${(24 - Math.cos(a) * r0).toFixed(2)}L${(24 + Math.sin(a) * 17.4).toFixed(2)} ${(24 - Math.cos(a) * 17.4).toFixed(2)}" class="tick"/>`; }).join('')
    + '<path d="M24 24V13" class="hour"/><path d="M24 24V8.500" class="minute"/><circle cx="24" cy="24" r="1.700" class="pin"/>';
  const figures = el('span', 'chud-time'), word = el('span', 'chud-word'), read = el('div', 'chud-read'); read.append(figures, word); clock.append(dial, read);
  board.append(log, vital, pockets, outs, clock); host.append(board);
  const done = []; let last = null, nLamps = -1, shownHas = '', shownOuts = '', shownMin = -1;
  return {
    el: board, parts: { log, strength: vital, pockets, readouts: outs, clock },
    show(on) { board.hidden = !on; if (!on) { done.length = 0; last = null; } },
    update(s = {}) {
      // the log: the task in hand, with the two before it struck through above it
      const q = s.quest || null, key = q ? q.n + '|' + q.text : s.playing ? '' : 'over';
      if (key !== (last ? last.key : null)) {
        if (last && last.text && q && q.n > last.n) { done.push(last.text); while (done.length > 2) done.shift(); }
        if (!q) done.length = 0;
        last = { key, n: q ? q.n : 0, text: q ? q.text : '' };
        lines.replaceChildren(...done.map((t) => el('li', 'chud-done', t)), ...(q && q.text ? [el('li', 'chud-now', q.text)] : []));
        step.textContent = q ? `Task ${Math.min(q.n + 1, q.of)} of ${q.of}` : 'Task'; log.hidden = !q && !done.length;
      }
      // strength
      const max = Math.min(12, s.maxHp || 0); if (max !== nLamps) { nLamps = max; lamps.replaceChildren(...Array.from({ length: max }, () => el('i'))); }
      [...lamps.children].forEach((n, i) => n.classList.toggle('on', i < (s.hp ?? 0))); vital.hidden = !max; lamps.setAttribute('role', 'img'); lamps.setAttribute('aria-label', max ? `Strength ${s.hp} of ${max}` : '');
      // pockets
      const has = s.has || [], hk = has.join('|');
      if (hk !== shownHas) { shownHas = hk; [...slots.children].forEach((n, i) => { n.textContent = has[i] || ''; n.classList.toggle('full', !!has[i]); n.title = has[i] || 'Empty'; }); if (has.length > POCKETS) slots.lastChild.textContent = `${has[POCKETS - 1]} +${has.length - POCKETS}`; }
      // readouts
      const list = s.readouts || [], ok = list.map((r) => `${r.label}:${r.value}:${r.low ? 1 : 0}`).join('|');
      if (ok !== shownOuts) { shownOuts = ok; outs.replaceChildren(...list.map((r) => { const d = el('div', 'chud-out' + (r.low ? ' low' : '')); d.append(el('span', 'chud-label', r.label), el('span', 'chud-value', String(r.value))); return d; })); outs.hidden = !list.length; }
      // the clock
      const m = Math.floor(((s.minutes ?? 0) % 1440 + 1440) % 1440);
      if (m !== shownMin) { shownMin = m; const h = Math.floor(m / 60), mm = m % 60;
        dial.querySelector('.hour').setAttribute('transform', `rotate(${((h % 12) + mm / 60) * 30} 24 24)`); dial.querySelector('.minute').setAttribute('transform', `rotate(${mm * 6} 24 24)`);
        figures.textContent = `${String(h).padStart(2, '0')}:${String(mm).padStart(2, '0')}`; word.textContent = WORD(h + mm / 60); clock.setAttribute('aria-label', `${figures.textContent}, ${word.textContent}`); }
    },
  };
}

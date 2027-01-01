// What may be put up here (engine/play/raise.js), over a game that is played: one card with what lies ready and a button for each thing. One is chosen, goes before the player as a mark on the
// ground, and is put down with the main button; a tap or a click on the ground shows it there instead. The card stays out of the way: put aside it is one small button, and where nothing can be
// built it is not there at all.
//
//   const Y = createYardHud(element, () => G);      Y.update(h)      h: what the game tells the hud; asked as often as the hud is drawn
const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; if (tag === 'button') n.type = 'button'; return n; };

export function createYardHud(box, game) {
  let open = true, key = ''; const again = () => { key = ''; };
  const tab = el('button', 'hud-action yard-tab', 'Build'), card = el('div', 'hud-card yard-card'), head = el('div', 'yard-head'), title = el('strong'), stock = el('span'), away = el('button', 'yard-away', '\u00d7'), row = el('div', 'yard-row'), hint = el('p', 'yard-hint'); away.title = 'Put aside'; away.setAttribute('aria-label', 'Put the building card aside');
  head.append(title, stock, away); card.append(head, row, hint); box.append(tab, card);
  tab.addEventListener('click', () => { open = true; again(); }); away.addEventListener('click', () => { open = false; game()?.raising?.choose(null); again(); });
  const touch = () => matchMedia?.('(pointer: coarse)').matches;
  return { update(h) {
    const y = h.status === 'playing' ? h.yard : null; if (!y) { if (!box.hidden) { box.hidden = true; key = ''; } return; } const now = JSON.stringify([open, y]); if (now === key) return; key = now; box.hidden = false; tab.hidden = open; card.hidden = !open; if (!open) return;
    title.textContent = `Build in ${y.village}`; stock.textContent = `Wood ${y.wood}${y.items.some((i) => /stone/.test(i.cost)) ? ` \u00b7 Stone ${y.stone}` : ''}`;
    // (the buttons are made once and then only marked: one that is replaced under a thumb never hears the tap)
    if (row.childElementCount !== y.items.length || y.items.some((i, n) => row.children[n].dataset.id !== String(i.id))) row.replaceChildren(...y.items.map((i) => { const b = el('button', 'hud-action'); b.dataset.id = i.id; b.append(el('span', '', i.label), el('small', '', i.cost)); b.addEventListener('click', () => { const G = game(), T = G?.raising?.things.find((q) => String(q.id) === String(i.id)); if (T) { G.raising.choose(T); again(); } }); return b; }));
    y.items.forEach((i, n) => { const b = row.children[n]; b.classList.toggle('cannot', !i.can); b.setAttribute('aria-pressed', String(y.chosen === i.id)); b.title = i.why; }); const c = y.items.find((i) => i.id === y.chosen);
    hint.textContent = !c ? 'Choose what to put up.' : y.ok ? `${touch() ? 'Walk, or tap the ground' : 'Walk, or click on the ground'}, to where it should stand. Then put it there.` : `${y.why}.`; hint.classList.toggle('low', !!c && !y.ok);
  } };
}

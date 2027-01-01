// What this picture is made with, and what each part of it costs on the device in front of you. Every technique a world uses is a row with a
// switch (engine/techniques.js): off, the picture is drawn without it, for this visit only, and the world itself is not changed. "Measure"
// draws the same view over and over, with and without each of them in turn, waiting each time until the card has really finished; what
// is left over is that technique's own share of a frame.
//
//   const T = createTechniques({ E, el, toast, changed });      T.section() -> a fieldset for the Device page
//   await T.measure({ ids, say })  -> { ms, costs: { bloom: 0.41, ... } }          T.list() -> [{ id, label, group, about, used, on, ms }]
import { TECHNIQUES, GROUPS, REBUILDS } from '../engine/techniques.js';

const mid = (a) => a.slice().sort((x, y) => x - y)[a.length >> 1], ms = (v) => (v < 0.05 ? '0 ms' : v < 9.95 ? v.toFixed(1) + ' ms' : Math.round(v) + ' ms');

export function createTechniques({ E, el, toast, changed = () => {} }) {
  let costs = {}, total = null, busy = false, node = null, when = '';
  const list = () => Object.entries(TECHNIQUES).map(([id, t]) => ({ id, label: t.label, group: t.group, about: t.about, known: E.tech.known().includes(id), used: E.tech.used(id), on: E.tech.on(id), ms: costs[id] ?? null }));

  // so many frames of the view as it stands, one after the other, and how long each took once all of them were done
  async function cost(n) { const t0 = performance.now(); E.advance((n - 0.5) / 60); await E.settled(); return (performance.now() - t0) / n; }
  async function measure({ ids = null, say = () => {} } = {}) {
    if (busy || E.lost) return null; busy = true; const paused = E.paused, want = (ids || list().filter((t) => t.used && t.on).map((t) => t.id)).filter((id) => E.tech.on(id)); E.hold = true; E.paused = true; const out = {};
    try {
      await cost(3); const first = Math.max(0.2, await cost(4)), n = Math.max(2, Math.min(40, Math.round((E.SOFT ? 200 : 90) / first))), whole = [];
      for (let i = 0; i < want.length; i++) {
        const id = want[i], on = [], off = []; say(TECHNIQUES[id].label, i, want.length); await new Promise((r) => setTimeout(r, 0));      // (the page is given a breath, so that the words on it change)
        // (a technique that is part of how the frame is put together has its shaders made anew each time it is turned: once each way is enough of that)
        for (let k = 0; k < (E.SOFT || REBUILDS.has(id) ? 1 : 3); k++) { E.tech.set(id, false); await cost(k ? 2 : 4); off.push(await cost(n)); if (!k && REBUILDS.has(id)) off.push(await cost(n), await cost(n)); E.tech.set(id, true); await cost(k ? 2 : 4); on.push(await cost(n)); if (!k && REBUILDS.has(id)) on.push(await cost(n), await cost(n)); }
        out[id] = Math.max(0, mid(on) - mid(off)); whole.push(mid(on));
      }
      total = whole.length ? mid(whole) : first; costs = { ...costs, ...out }; when = `${E.tier}, ${E.canvas.width} by ${E.canvas.height}`; return { ms: total, costs: out, quality: E.tier, size: [E.canvas.width, E.canvas.height] };
    } finally { for (const id of want) E.tech.set(id, true); E.hold = false; E.paused = paused; busy = false; }
  }

  const line = (t) => { const sw = el('input', { type: 'checkbox', class: 'toggle', role: 'switch', checked: t.on, 'aria-labelledby': 'tq-' + t.id, data: { tech: t.id }, onchange: () => { E.tech.set(t.id, sw.checked); E.wake?.(); changed(t.id); } });
    return el('li', {}, sw, el('div', {}, el('b', { id: 'tq-' + t.id, text: t.label }), el('span', { text: t.about })), el('output', { text: t.ms == null ? '' : ms(t.ms) })); };
  function draw() {
    if (!node) return; const all = list(), used = all.filter((t) => t.used || !t.on), rest = all.filter((t) => !used.includes(t)), parts = GROUPS.map((g) => [g, used.filter((t) => t.group === g)]).filter(([, l]) => l.length);
    node.querySelector('.tech-list').replaceChildren(...parts.flatMap(([g, l]) => [el('h4', { text: g }), el('ul', {}, ...l.map(line))]), ...(rest.length ? [el('details', {}, el('summary', { text: `Not in this picture just now (${rest.length})` }), el('ul', { class: 'tech-rest' }, ...rest.map((t) => el('li', {}, el('div', {}, el('b', { text: t.label }), el('span', { text: t.about }))))))] : []));
    const o = node.querySelector('#techTotal'); o.textContent = total == null ? '' : `A picture takes ${ms(total)} here (${when}). ${total < 14 ? 'There is room to spare for 60 a second.' : total < 17 ? 'That is just enough for 60 a second.' : `That is about ${Math.max(1, Math.round(1000 / total))} a second. The figures say what to do without first.`}`;
  }
  function section() {
    const go = el('button', { type: 'button', class: 'tb', id: 'bMeasure', text: 'Measure on this device', onclick: async () => { if (busy) return; go.disabled = true; const o = node.querySelector('#techTotal'); try { const r = await measure({ say: (name, i, n) => { o.textContent = `Measuring ${name.toLowerCase()} (${i + 1} of ${n}). Hold still for a moment.`; } }); if (!r) toast('Nothing could be measured just now. Try again in a moment.', { kind: 'warn' }); } catch (err) { toast(err, { title: 'It could not be measured' }); } go.disabled = false; draw(); } });
    node = el('fieldset', { id: 'techSet', data: { tab: 'device' } }, el('legend', { class: 'cap', text: 'What the picture is made with' }), el('p', { class: 'hint', text: 'Switch one off to see what it does. That is for looking only: the world keeps its settings, and everything is on again when the page is opened anew.' }), el('div', { class: 'tech-list' }), el('div', { class: 'row' }, go), el('p', { class: 'hint', id: 'techTotal', role: 'status', text: '' }));
    draw(); return node;
  }
  return { section, measure, list, draw, get busy() { return busy; }, get total() { return total; } };
}

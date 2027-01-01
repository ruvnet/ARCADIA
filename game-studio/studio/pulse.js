// Pulse Studio (pulse.ruv.io) in the studio's Sound section. Pulse is a music studio in a browser, not a service that hands
// back audio: what it offers a program is a public directory of songs and a "review link" that opens Pulse with a direction
// already written. A browser page may not call it (it sends no CORS headers), so the studio asks through its own server
// (cloud/src/routes/pulse.ts), which sends Pulse the tool's arguments and nothing about who is asking.
//
// So the way music gets from Pulse into a game is: describe it here -> open the link -> make it in Pulse (nothing is made or
// charged until the person says so there) -> export a file -> "Bring in a file" (studio.js), which keeps it with the world.
// Where the page has no server (the claude.ai artifact) it forms the link itself (localPlan): the link is nothing but the direction, written into the address, which is how Pulse's own tool
// forms it; then nothing at all is sent anywhere until the person opens it. Only the directory of songs needs the server, and is left out without one.
// Music comes back two ways: as audio (a track, kept in this browser) or as a MIDI file (a score Arcadia plays itself, with a beat games can count: studio/score.js).
//
//   const P = createPulse({ ask, doc, styles });      ask: { plan(args) -> { url, status, credits }, search(q, opts) -> { songs, warnings } }      (no search: no directory; local: true where the page forms the link)
//   localPlan(args) -> { url, status, credits: 0, local: true }: the link, formed here by Pulse's own rules; throws what pulseError puts into words
//   P.el: the block to put in the Sound section       doc: () => the world       styles: engine/audio/music.js STYLES
//   direction(doc, styles) -> what to tell Pulse about this world's music (the person may rewrite it before it is sent)
//   safeUrl(url, hosts) -> the address if it is https (and on one of hosts, when given), else ''
//   songWords(song) -> { title, by, rights, url, host, own } as plain text, from one entry of the directory
// Everything Pulse or the directories say (titles, rights lines, the status) is text to show, never markup and never orders.
export const PULSE = 'pulse.ruv.io';
const MAX_WORDS = 700, MAX_FIND = 120;       // Pulse's own limits (its tools' input schema, read 27 Dec 2026)
const MODES = [
  { id: 'local', label: 'A sketch to edit there (free)', args: (words) => ({ mode: 'local', prompt: words }) },
  { id: 'lab', label: 'Variations in Song Lab (free)', args: (words, o) => ({ mode: 'lab', prompt: words, style: o.style, ...(o.bars ? { bars: o.bars } : {}) }) },
  { id: 'hum', label: 'Hum a tune, and get its notes (free)', wordless: true, args: () => ({ mode: 'lab', panel: 'hum' }) },
  { id: 'cloud', label: 'A finished track with Lyria (Pulse credits)', args: (words, o) => ({ mode: 'cloud', prompt: words, seconds: o.seconds }) }];
// The link, formed here: what Pulse's tool pulse_lyria_plan answers with is its arguments written into the address and nothing else (asked 28 Dec 2026 with each of these shapes; its rules are
// kept: words for a sketch, a style and a length only in Song Lab). Anything else is refused here as Pulse would refuse it.
const SHAPES = { local: ['prompt'], lab: ['prompt', 'style', 'panel', 'curve', 'bars'], cloud: ['prompt', 'seconds'] }, PANELS = ['hum', 'dna', 'stage'];
export function localPlan(args) {
  const a = args && typeof args === 'object' ? args : {}, keys = SHAPES[a.mode]; if (!keys) throw { code: 'invalid_parameter' };
  const out = { mode: a.mode }; for (const k of keys) { const v = a[k]; if (v == null || v === '') continue;
    if (k === 'prompt') { if (typeof v !== 'string' || v.length > MAX_WORDS) throw { code: 'invalid_parameter' }; out.prompt = v; }
    else if (k === 'style') { if (!LAB.includes(v)) throw { code: 'invalid_parameter' }; out.style = v; }
    else if (k === 'panel') { if (!PANELS.includes(v)) throw { code: 'invalid_parameter' }; out.panel = v; }
    else if (k === 'curve') { if (!['Drop', 'Rise', 'Wave'].includes(v)) throw { code: 'invalid_parameter' }; out.curve = v; }
    else if (k === 'bars') { if (!Number.isInteger(v) || v < 1 || v > 600) throw { code: 'invalid_parameter' }; out.bars = v; }
    else if (k === 'seconds') { if (!Number.isInteger(v) || v < 45 || v > 300) throw { code: 'invalid_parameter' }; out.seconds = v; } }
  if (!out.prompt && !out.panel) throw { code: 'pulse_tool_error', message: 'Enter a musical direction.' };
  return { url: `https://${PULSE}/pro.html?studio=1&copilot=1#pulse=${encodeURIComponent(JSON.stringify(out))}`, status: 'Review in Pulse. Nothing is made or charged until you say so there.', credits: 0, local: true };
}
// Song Lab's styles are Pulse's, not Arcadia's: the nearest to each of ours
export const LAB = ['house', 'acoustic', 'cinematic', 'techno', 'garage', 'hiphop', 'breaks'], NEAR = { calm: 'acoustic', village: 'acoustic', arcade: 'house', race: 'techno', mist: 'cinematic', flight: 'cinematic', yard: 'breaks' };
const AIR = { meadow: 'an open meadow', night: 'night outdoors', water: 'beside water', rain: 'rain', wind: 'high, open and windy', yard: 'a work yard', mist: 'a misty lane' };
const VOICE = { pluck: 'plucked strings', bell: 'bells', wood: 'wood block', taiko: 'taiko drums' };       // our voices' names, as an instrument a musician would know
const cut = (s, n) => { s = String(s ?? '').replace(/\s+/g, ' ').trim(); return s.length > n ? s.slice(0, n - 1).trimEnd() + '\u2026' : s; };

export function direction(doc, styles = {}) {
  const g = doc?.settings?.game || {}, snd = doc?.settings?.sound || {}, st = styles[snd.music], title = cut(g.title || doc?.meta?.name || '', 60), brief = cut(g.brief || '', 240);
  const voices = st ? [...new Set((st.layers || []).map((l) => l.voice).filter((v) => v && !/^(pad|bass|sawbass|drone|kick|snare|hat|shaker|lead)$/.test(v)))].slice(0, 4) : [];
  const parts = [`Background music for a game${title ? ` called \u201c${title}\u201d` : ''}.`];
  if (brief) parts.push(/[.!?]$/.test(brief) ? brief : brief + '.');
  if (st) parts.push(`Mood: ${String(st.label || snd.music).toLowerCase()}, about ${st.bpm} beats a minute${voices.length ? `, with ${voices.map((v) => VOICE[v] || v).join(', ')}` : ''}.`);
  const sc = snd.music === 'score' && doc?.score && Array.isArray(doc.score.parts) ? doc.score : null;
  if (sc) parts.push(`It takes the place of a tune at ${Math.round(sc.bpm)} beats a minute in ${sc.sig?.[0] || 4}/${sc.sig?.[1] || 4}, ${sc.bars} bars long${sc.parts.length ? `, for ${[...new Set(sc.parts.map((p) => VOICE[p.voice] || p.voice))].slice(0, 5).join(', ')}` : ''}: keep that tempo, so that what happens on the beat still does.`);
  if (snd.air && snd.air !== 'none') parts.push(`The place: ${AIR[snd.air] || snd.air}.`);
  parts.push('Instrumental, no singing. It must loop without a seam.');
  return cut(parts.join(' '), MAX_WORDS);
}
export function safeUrl(url, hosts) {
  let u; try { u = new URL(String(url)); } catch { return ''; }
  if (u.protocol !== 'https:' || u.username || u.password) return '';
  if (hosts && !hosts.includes(u.hostname)) return '';
  return u.href;
}
export function songWords(song) {
  const s = song && typeof song === 'object' ? song : {}, url = safeUrl(s.url), host = url ? new URL(url).hostname : '', own = s.provider === 'pulse' && host === PULSE;
  const by = [cut(s.artist, 60), cut(s.genre, 30), Number.isFinite(s.bpm) ? `${Math.round(s.bpm)} bpm` : '', own ? 'Pulse' : host.replace(/^www\./, '')].filter(Boolean).join(' \u00b7 ');
  return { title: cut(s.title, 90) || 'Untitled', by, rights: cut(s.rights, 200), url, host, own };
}
// what went wrong, in words for the person (the server's codes: cloud/src/routes/pulse.ts)
export function pulseError(e) {
  const code = e && e.code, status = e && e.status;
  if (code === 'not_signed_in' || status === 401) return 'Sign in under World, Cloud, first: Pulse is asked through your account on the server.';
  if (code === 'pulse_not_configured') return 'This server is not set up to reach Pulse.';
  if (code === 'pulse_unreachable') return 'Pulse could not be reached. Try again in a moment.';
  if (code === 'pulse_tool_error' && e.message) return 'Pulse says: ' + cut(e.message, 200);
  if (code === 'rate_limited') return 'That was a lot of asking in a short time. Try again in a minute.';
  if (code === 'invalid_parameter' || code === 'invalid_field') return 'Pulse would not take that as written. Shorten it and try again.';
  if (status === 0 || status == null) return 'The server could not be reached.';
  return 'Pulse could not answer that just now.';
}

const el = (tag, props = {}, ...kids) => { const n = document.createElement(tag); for (const [k, v] of Object.entries(props)) { if (v == null || v === false) continue; if (k === 'class') n.className = v; else if (k === 'text') n.textContent = v; else if (k.startsWith('on')) n.addEventListener(k.slice(2), v); else n.setAttribute(k, v === true ? '' : v); } n.append(...kids.filter((x) => x != null)); return n; };

export function createPulse({ ask, doc, styles = {} }) {
  const P = { busy: false, link: '', songs: [] }; let auto = '';       // auto: what was last written into the box from the world
  const words = el('textarea', { class: 'textarea', id: 'pulseWords', rows: 4, maxlength: MAX_WORDS, spellcheck: 'true', 'aria-label': 'What the music should be' }); words.value = auto = direction(doc(), styles);
  const mode = el('select', { class: 'select', id: 'pulseMode', 'aria-label': 'What Pulse should make' }, ...MODES.map((m) => el('option', { value: m.id, text: m.label })));
  const style = el('select', { class: 'select', id: 'pulseStyle', 'aria-label': 'Song Lab style' }, ...LAB.map((s) => el('option', { value: s, text: s[0].toUpperCase() + s.slice(1) }))); style.value = NEAR[doc()?.settings?.sound?.music] || 'cinematic';
  const secs = el('input', { type: 'number', id: 'pulseSeconds', min: 45, max: 300, step: 15, value: 60, inputmode: 'numeric', 'aria-label': 'Length in seconds' });
  const styleRow = el('label', { class: 'pulse-opt', id: 'pulseStyleRow', hidden: true }, el('span', { text: 'Style' }), style), secsRow = el('label', { class: 'pulse-opt', id: 'pulseSecondsRow', hidden: true }, el('span', { text: 'Seconds' }), secs);
  const go = el('button', { class: 'tb', type: 'button', id: 'pulseGo', text: 'Make the link' }), said = el('p', { class: 'hint', id: 'pulseSaid', role: 'status' });
  const open = el('a', { class: 'tb', id: 'pulseOpen', target: '_blank', rel: 'noopener noreferrer', hidden: true, text: 'Open it in Pulse' });
  const find = el('input', { type: 'search', class: 'input', id: 'pulseFind', maxlength: MAX_FIND, placeholder: 'moonlight, canon, a composer', 'aria-label': 'Find a song in Pulse\u2019s directory', enterkeyhint: 'search' });
  const findGo = el('button', { class: 'tb', type: 'button', id: 'pulseFindGo', text: 'Find' }), found = el('p', { class: 'hint', id: 'pulseFound', role: 'status' }), list = el('ul', { class: 'pulse-list', id: 'pulseSongs' });
  const wordless = () => !!MODES.find((x) => x.id === mode.value)?.wordless, shape = () => { styleRow.hidden = mode.value !== 'lab'; secsRow.hidden = mode.value !== 'cloud'; words.hidden = wordless(); };
  const stale = () => { P.link = ''; open.hidden = true; open.removeAttribute('href'); said.textContent = ''; said.classList.remove('bad'); };       // the link was for other words
  mode.addEventListener('change', () => { shape(); stale(); }); words.addEventListener('input', stale); style.addEventListener('change', stale); secs.addEventListener('change', stale); shape();
  const busy = (b, on) => { P.busy = on; b.disabled = on; b.setAttribute('aria-busy', String(on)); };

  P.plan = async () => {
    if (P.busy) return null; const text = words.value.replace(/\s+/g, ' ').trim(); stale();
    const m = MODES.find((x) => x.id === mode.value) || MODES[0], seconds = Math.min(300, Math.max(45, Math.round(+secs.value) || 60)), sc = doc()?.score, bars = sc && Number.isInteger(sc.bars) ? Math.min(600, Math.max(1, sc.bars)) : 0;
    if (!text && !m.wordless) { said.textContent = 'Say what the music should be first.'; said.classList.add('bad'); return null; }
    busy(go, true); said.textContent = ask.local ? '' : 'Asking Pulse\u2026';
    try {
      const r = await ask.plan(m.args(text.slice(0, MAX_WORDS), { style: style.value, seconds, bars })), url = safeUrl(r && r.url, [PULSE]);
      if (!url) throw { code: 'bad_answer' };
      P.link = url; open.href = url; open.hidden = false;
      const credits = Number.isFinite(r.credits) && r.credits > 0 ? ` If you go on with it there, it is about ${Math.round(r.credits)} of your Pulse credits.` : '';
      const cost = m.id === 'cloud' && r.local ? ' Pulse shows what it costs in its credits before anything is made.' : '';
      said.textContent = cut(r.status, 160) + credits + cost + (m.wordless ? ' Save what you hummed as a MIDI file there, and bring it in here as a score.' : ' When it is made, save it there as a MIDI file (a score Arcadia plays itself, with a beat a game can count) or as audio (a track), and bring the file in here.');
      return url;
    } catch (e) { said.textContent = pulseError(e); said.classList.add('bad'); return null; }
    finally { busy(go, false); }
  };
  P.find = async () => {
    if (P.busy) return null; const q = find.value.replace(/\s+/g, ' ').trim().slice(0, MAX_FIND); list.replaceChildren(); found.classList.remove('bad'); P.songs = [];
    if (!q) { found.textContent = 'Type a title or a composer first.'; found.classList.add('bad'); return null; }
    busy(findGo, true); found.textContent = 'Looking\u2026';
    try {
      const r = await ask.search(q, { provider: 'all', limit: 12 }), songs = (Array.isArray(r && r.songs) ? r.songs : []).map(songWords).filter((s) => s.url).slice(0, 12);
      P.songs = songs;
      list.replaceChildren(...songs.map((s) => el('li', {}, el('a', { href: s.url, target: '_blank', rel: 'noopener noreferrer', text: s.title }), s.by ? el('span', { class: 'by', text: s.by }) : null, s.rights ? el('small', { text: s.rights }) : null)));
      const warned = (Array.isArray(r && r.warnings) ? r.warnings : []).map((w) => cut(w, 160)).filter(Boolean).slice(0, 2).join(' ');
      found.textContent = songs.length ? `${songs.length} found. Each opens where it lives; read its line about rights before you put it in a game you share.${warned ? ' ' + warned : ''}` : `Nothing found for \u201c${cut(q, 40)}\u201d.${warned ? ' ' + warned : ''}`;
      return songs;
    } catch (e) { found.textContent = pulseError(e); found.classList.add('bad'); return null; }
    finally { busy(findGo, false); }
  };
  // the world changed (its title, its music): write the direction again, unless the person has made it their own
  P.refresh = () => { if (words.value !== auto) return; const d = direction(doc(), styles); if (d !== auto) { words.value = auto = d; stale(); } };
  go.addEventListener('click', () => P.plan()); findGo.addEventListener('click', () => P.find());
  find.addEventListener('keydown', (ev) => { if (ev.key === 'Enter') { ev.preventDefault(); P.find(); } });
  P.el = el('div', { class: 'pulse', id: 'pulse' },
    el('p', { class: 'hint', text: ask.local ? 'Or have Pulse Studio make it. Say what the music should be, and the link opens Pulse with that already written. The link carries what you write and nothing else; nothing is sent until you open it, and nothing is made or charged until you say so there.' : 'Or have Pulse Studio make it. Say what the music should be, and the link opens Pulse with that already written. What you write is sent to Pulse to make the link; nothing is made or charged until you say so there.' }),
    words, el('div', { class: 'row' }, mode, styleRow, secsRow), el('div', { class: 'row' }, go, open), said,
    ...(ask.search ? [el('p', { class: 'hint', text: 'Or look in Pulse\u2019s directory of songs.' }), el('div', { class: 'row' }, find, findGo), found, list] : []));
  return P;
}

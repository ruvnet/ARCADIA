// What the studio and its games tell of their own accord, as notices (ui/toasts.js). In a game: a thing taken that is wanted later, a
// checkpoint, a lap, a step of a quest done, a door that wants its key. In the studio: a picture made simpler, a controller that came or went, a
// new release, a browser that will not keep the world, the cloud out of reach, Claude's answer while the chat is out of sight.
// What is not told: coins, hits, and whatever the screen says already (the chips, the board of the console look, the end card).
//
//   const N = createNotices({ toast, E, scene, setQuality, ... });      it listens to the scene by itself (scene.on.fx, scene.on.mode)
//   N.eased(d)   N.cloud(state)   N.chat({ failed, words, made, undo })   N.kept(yes)   N.release(name)   N.padKey()
// momentOf knows nothing of a page (tests/toasts.test.mjs).

// One moment of a game, as the things that happened in it ({ name, T, ...data }: game.js fx), -> the one notice it is worth, or null.
// look: the look of the display; mark: the id of the last checkpoint; since: when the lap began
export function momentOf(events, G, { look = '', mark = null, since = 0 } = {}) {
  const me = G.player, of = (name, ok = () => true) => events.find((e) => e.name === name && ok(e)); if (G.status !== 'playing' || !me) return null;      // (how it ended is on the end card)
  const step = of('step'), done = step ? `${step.n} of ${step.of} done` : '', word = (v) => String(v ?? '').trim();
  const thing = of('pickup', (e) => e.give === 'nothing' && word(e.T?.e.name)); if (thing) { const name = word(thing.T.e.name); return { title: name, text: done || 'Taken', icon: /\bkey\b/i.test(name) ? 'key' : 'bag' }; }
  const shut = of('locked'); if (shut) return { text: word(shut.T.c.trigger.locked) || `You need the ${shut.needs}.`, icon: 'lock', id: 'locked', count: false };
  const flag = of('trigger', (e) => e.action === 'checkpoint' && e.by === me.id && me.gate == null && e.T.id !== mark); if (flag) return { text: word(flag.T.c.trigger.text) || 'Checkpoint', icon: 'flag', id: 'checkpoint', mark: flag.T.id };      // (gate: somebody in a race, who passes gates all the time)
  const lap = G.race ? null : of('lap', (e) => e.T === me && e.lap < G.target);      // (a race on a circuit says its own: ui/racehud.js)
  if (lap) return { title: lap.lap + 1 === G.target ? 'Last lap' : `Lap ${lap.lap + 1} of ${G.target}`, text: `${(lap.took ?? lap.time - since).toFixed(1)} s${lap.best ? ', your best' : ''}`, icon: 'flag', id: 'lap' };
  return step && look !== 'console' ? { text: done, icon: 'check', kind: 'good', id: 'step' } : null;      // (the console look keeps a list of what is done)
}

const HEARD = new Set(['pickup', 'locked', 'trigger', 'lap', 'step']), UP = { high: 'ultra', medium: 'high', low: 'medium' }, KEY = 'arcadia.release', FREE = ['Back', 'RB', 'LB', 'R3', 'L3'], LONG = 8000;

export function createNotices({ toast, E, scene, look = () => '', setQuality, pads, player = () => false, chatShown = () => true, openChat, openWorld, save, whatIsNew, patience = 4500 }) {
  const N = {};
  // ---- a game
  let now = [], mark = null, since = 0, soon = [], played = false;
  const flush = () => { const all = now, G = scene.game; now = []; if (!G || scene.mode !== 'play') return;
    for (const t of new Set(all.map((e) => e.t))) { const at = all.filter((e) => e.t === t), m = momentOf(at, G, { look: look(), mark, since }); const lap = at.find((e) => e.name === 'lap' && e.T === G.player); if (lap) since = lap.time; if (!m) continue; const { text, mark: here, ...o } = m; if (here) mark = here; toast(text, { ...o, game: true }); } };
  const fx = scene.on.fx, mode = scene.on.mode;
  scene.on.fx = (name, T, data) => { if (HEARD.has(name)) { if (!now.length) queueMicrotask(flush); now.push({ ...data, name, T, t: scene.game?.time ?? 0 }); } fx?.(name, T, data); };
  // What was said of the building does not hang over the game, nor the other way about; a fault, or something still at work, does. What
  // stays until it is answered (the offer of a lesson) is put away for the game and is back after it
  scene.on.mode = (m) => { mark = null; since = 0; now = []; if (m === 'play' || played) toast.clear((o) => { if (m === 'play' && o.sticky) soon.push(() => toast(o.text, o)); return o.kind === 'busy' || (o.kind === 'bad' && !o.sticky); }); played = m === 'play'; mode?.(m); if (m !== 'play') for (const f of soon.splice(0)) f(); };
  const calm = (f) => { if (scene.mode === 'play' || player()) soon.push(f); else f(); };      // (not in the middle of a game)

  // ---- the picture made simpler by the governor (render/governor.js). It takes a moment to see whether that helped, and gives it back if not: then nothing is said
  let easing = 0; N.eased = (d) => { clearTimeout(easing); if (d.why !== 'slow') { toast.close('quality'); return; } const was = UP[d.tier]; if (was) easing = setTimeout(() => toast('Picture made simpler to keep it smooth', { id: 'quality', icon: 'quality', action: { label: 'Put it back', run: () => { setQuality(was); toast(`The picture stays at ${was}. Inspect, Picture on this device, has the choice.`, { id: 'quality', icon: 'quality' }); } } }), patience); };

  // ---- controllers. The button that presses a notice's button is one that the world has left free
  N.padKey = () => { const c = E.input.pad.on && E.input.padControls; return c ? FREE.find((b) => c[b] === 'none' || c[b] === 'reset') || '' : ''; };
  let down = false; E.onUpdate(() => { const key = N.padKey(), on = !!key && (E.input.pad.state?.[key] || 0) > 0.5; if (on && !down) toast.act(); down = on; });
  addEventListener('gamepadconnected', () => { if (scene.mode !== 'play' && !document.querySelector('.scrim:not([hidden]) .pads-dialog')) toast('Controller connected. It is for playing: press Play.', { id: 'pad', icon: 'gamepad', ...(player() || !pads ? {} : { action: { label: 'Its buttons', run: pads } }) }); });
  addEventListener('gamepaddisconnected', () => toast('The controller has gone. Keys and touch still work.', { id: 'pad', kind: 'warn', icon: 'gamepad' }));

  // ---- a new release: one that has just been put under this page (the installed studio's service worker), and the first visit with one
  N.release = (name) => {
    const sw = globalThis.navigator?.serviceWorker; if (sw?.controller) sw.addEventListener('controllerchange', () => calm(() => toast('A new release is here. Your world is kept.', { id: 'release', icon: 'sparkle', sticky: true, action: { label: 'Reload', run: () => location.reload() } })), { once: true });
    let was = null; try { was = localStorage.getItem(KEY); localStorage.setItem(KEY, name); } catch { /* a browser that keeps nothing */ }
    if (was && was !== name) calm(() => toast(`This is a new release: ${name}`, { id: 'release', icon: 'sparkle', ...(whatIsNew ? { action: { label: 'What is new', run: whatIsNew } } : {}) }));
  };

  // ---- is the world being kept?
  let told = false; N.kept = (yes) => { if (yes) { if (told) toast.close('kept'); told = false; return; } if (told) return; told = true; toast('Save it as a file before you close the page.', { id: 'kept', kind: 'warn', title: 'This browser is not keeping your world', sticky: true, ...(save ? { action: { label: 'Save it', run: save } } : {}) }); };
  let failing = false; N.cloud = (st) => { const s = st.project ? st.status : 'off';
    if (s === 'error' && !failing) { failing = true; calm(() => failing && toast(`${st.error || 'The server could not be reached.'} Your world is kept here${st.signedIn ? ', and it is tried again by itself' : ''}.`, { id: 'cloud', kind: 'warn', title: 'Not saved to the cloud', ms: LONG, ...(!st.signedIn && openWorld ? { action: { label: 'Sign in', run: openWorld } } : {}) })); }
    else if (failing && s === 'saved') { failing = false; toast('Saved to the cloud again', { id: 'cloud', kind: 'good' }); } else if (s === 'off' || s === 'apart') failing = false; };

  // ---- Claude has answered, and nobody is looking at the chat (a phone's sheet is shut)
  N.chat = ({ failed, words, made, undo }) => calm(() => { if (chatShown()) return; const read = { label: 'Open chat', run: openChat }, some = String(words || '').slice(0, 160);
    if (failed) toast(some, { id: 'chat', kind: 'bad', title: 'Claude could not finish', action: read }); else if (made && undo) toast(some, { kind: 'good', icon: 'sparkle', title: `${made} change${made > 1 ? 's' : ''} made`, undo }); else toast(some, { id: 'chat', icon: 'chat', title: 'Claude has answered', action: read }); });
  return N;
}

// The world's own score, in the Sound part of the World panel: music written down as notes, which Arcadia's own small instruments play (engine/audio/midi.js, music.js) and a game can count the
// beat of. It comes in as a Standard MIDI file (Pulse Studio writes them, and so does almost anything else that makes music), or is written down from the style that is playing; it goes out
// as a MIDI file again. Each part can be given another instrument, made louder or softer, or left out; and it can be told when it plays: all the time, or only while something holds in the
// game (engine/play/layers.js). Such a part is a layer that comes and goes. In the studio, where no game is on, every part is heard.
//   const U = createScoreUI({ el, field, store, change, toast, save, heard });   U.block() -> what the panel shows      U.file: the hidden file field (put in the page once)
//   change(ops, opts, quiet): the studio's way of changing the world; quiet: the panel is not drawn again for it (a field that is being changed stays under the hand)
import { readMidi, scoreOf, writeMidi, SCORE_VOICES, MOST, WHEN } from '../engine/audio/midi.js';
import { WHEN_SAID } from '../engine/play/layers.js';
import { scoreOfStyle } from '../engine/audio/score.js';
import { STYLES } from '../engine/audio/music.js';

const VOICE = { pad: 'Pad', drone: 'Drone', pluck: 'Plucked strings', koto: 'Koto', flute: 'Flute', bell: 'Bells', bass: 'Bass', sawbass: 'Synth bass', lead: 'Lead', drums: 'Drums' }, WRITE_BARS = 16;
export function createScoreUI({ el, field, store, change, toast, save, heard, byHand = null }) {
  const file = el('input', { type: 'file', id: 'midiFile', accept: '.mid,.midi,audio/midi,audio/x-midi', hidden: true });
  // (a change that alters what the panel shows, a score come or gone or a part left out, has the panel drawn again; an instrument, a loudness or the tempo leaves it as it stands, under the hand)
  const WHOLE = /^(score|score\.parts\.\d+|settings\.sound\.(music|track))$/;
  const apply = (ops, label, merge) => { const again = ops.some((o) => WHOLE.test(o.path)); try { change(ops, { label, ...(merge ? { merge } : {}) }, !again); if (!merge) store.mark(); heard(); return true; } catch (err) { toast(err); return false; } };
  const take = (score, said, problems = []) => { if (!apply([{ op: 'set', id: 'world', path: 'score', value: score }, { op: 'set', id: 'world', path: 'settings.sound.music', value: 'score' }], said)) return;
    toast(`${score.parts.length} part${score.parts.length === 1 ? '' : 's'}, ${score.bars} bar${score.bars === 1 ? '' : 's'}, ${Math.round(score.bpm)} beats a minute.${problems.length ? ' ' + problems.map((p) => p[0].toUpperCase() + p.slice(1)).join('. ') + '.' : ''}`, { kind: problems.length ? 'warn' : 'good', icon: 'music', title: score.name, ms: problems.length ? 7000 : 3600 }); };
  file.addEventListener('change', async (ev) => {
    const f = ev.target.files && ev.target.files[0]; ev.target.value = ''; if (!f) return; if (f.size > MOST.bytes) { toast(`A MIDI file may be ${MOST.bytes >> 20} MB at most.`, { kind: 'bad', title: 'That file could not be brought in' }); return; }
    let midi = null; try { midi = readMidi(new Uint8Array(await f.arrayBuffer())); } catch { midi = { problems: ['it could not be read'], tracks: [] }; }
    if (!midi.tracks.length) { const why = midi.problems[0] || 'there is not a note in it'; toast(why[0].toUpperCase() + why.slice(1) + '.', { kind: 'bad', title: 'That file could not be brought in' }); return; }
    const { score, problems } = scoreOf(midi, { name: f.name }); take(score, 'Bring in a score', problems);
  });
  const write = () => { const s = store.doc.settings.sound, style = STYLES[s.music] ? s.music : 'calm', score = scoreOfStyle(style, WRITE_BARS, { seed: s.tune || 1, intensity: 0.8 }); if (score) take(score, 'Write the style down'); };
  const out = async () => { const sc = store.doc.score; if (!sc) return; const r = await save(`${sc.name || 'Score'}.mid`, new Blob([writeMidi(sc)], { type: 'audio/midi' })); if (r && !r.ok && r.why !== 'declined') toast(r.why, { kind: 'bad', title: 'The file could not be saved' }); else if (r && r.ok) toast('Saved as a file', { kind: 'good', icon: 'download', ms: 2200 }); };
  function block() {
    const doc = store.doc, sc = doc.score, s = doc.settings.sound, playing = s.music === 'score' && !s.track;
    const say = el('p', { class: 'hint', text: sc ? 'This world has music written down. Its notes are played by Arcadia\u2019s own instruments, come round again when they are over, and give a game a beat to count on.' : 'Or music written down as notes, which Arcadia\u2019s own instruments play and a game can count the beat of. Bring in a MIDI file (Pulse Studio saves them, and so does almost anything that makes music), or write down the style that is playing and change it from there.' });
    if (!sc) return el('div', { class: 'own score', id: 'scoreBox' }, say, s.music === 'score' ? el('p', { class: 'hint', id: 'scoreNone', text: 'This world asks for a score and has none, so the style \u201ccalm\u201d is played. Bring one in, write one down, or choose a style above.' }) : null, el('div', { class: 'row' }, el('button', { class: 'tb', type: 'button', id: 'bMidiIn', text: 'Bring in a MIDI file', onclick: () => file.click() }), el('button', { class: 'tb btn--quiet', type: 'button', id: 'bWrite', text: 'Write down this style', onclick: write }), byHand ? el('button', { class: 'tb btn--quiet', type: 'button', id: 'bScoreWrite', text: 'Write one by hand', onclick: () => byHand(0) }) : null));
    const about = (sc) => { const notes = sc.parts.reduce((a, p) => a + p.notes.length / 4, 0), secs = sc.bars * sc.sig[0] * 4 / sc.sig[1] * 60 / sc.bpm; return ` \u00b7 ${sc.bars} bar${sc.bars === 1 ? '' : 's'} in ${sc.sig[0]}/${sc.sig[1]} \u00b7 ${notes.toLocaleString('en')} notes \u00b7 ${secs < 90 ? Math.round(secs) + ' s' : (secs / 60).toFixed(1) + ' min'} a round`; };
    const line = el('span', { text: about(sc) }), head = el('p', { class: 'score-head', id: 'scoreHead' }, el('strong', { text: sc.name }), line);
    const parts = sc.parts.map((p, i) => el('div', { class: 'score-part', data: { part: String(i) } },
      field(p.name || `Part ${i + 1}`, { t: 'pick', options: SCORE_VOICES, labels: VOICE }, p.voice, (v) => apply([{ op: 'set', id: 'world', path: `score.parts.${i}.voice`, value: v }], 'Change an instrument')),
      field('How loud', { t: 'num', min: 0, max: 2, step: 0.05 }, p.gain, (v, done) => apply([{ op: 'set', id: 'world', path: `score.parts.${i}.gain`, value: v }], 'Change how loud a part is', `score:gain:${i}`)),
      field('Plays', { t: 'pick', options: WHEN, labels: WHEN_SAID }, p.when || 'always', (v) => apply([{ op: 'set', id: 'world', path: `score.parts.${i}.when`, value: v }], 'Change when a part plays')),
      sc.parts.length > 1 ? el('button', { class: 'tb btn--quiet score-out', type: 'button', id: `scoreOut${i}`, title: `Leave ${p.name || 'this part'} out`, 'aria-label': `Leave ${p.name || 'this part'} out`, text: 'Leave out', onclick: () => apply([{ op: 'set', id: 'world', path: `score.parts.${i}`, value: null }], 'Leave a part out') }) : null));
    return el('div', { class: 'own score', id: 'scoreBox' }, say, head,
      playing ? null : el('p', { class: 'hint', id: 'scoreIdle', text: s.track ? 'A track of your own is chosen above, and is played instead.' : 'A style is chosen above, and is played instead.' }),
      playing ? null : el('div', { class: 'row' }, el('button', { class: 'tb', type: 'button', id: 'bScorePlay', text: 'Play the score instead', onclick: () => apply([{ op: 'set', id: 'world', path: 'settings.sound.music', value: 'score' }, ...(s.track ? [{ op: 'set', id: 'world', path: 'settings.sound.track', value: '' }] : [])], 'Play the score') })),
      field('Tempo', { t: 'num', min: 20, max: 300, step: 1, unit: 'a minute' }, sc.bpm, (v, done) => { if (apply([{ op: 'set', id: 'world', path: 'score.bpm', value: v }], 'Change the tempo', 'score:bpm') && store.doc.score) line.textContent = about(store.doc.score); }),
      el('div', { class: 'score-parts' }, ...parts),
      el('div', { class: 'row' }, byHand ? el('button', { class: 'tb', type: 'button', id: 'bScoreWrite', text: 'Write it by hand', onclick: () => byHand(0) }) : null, el('button', { class: 'tb', type: 'button', id: 'bMidiOut', text: 'Save as a MIDI file', onclick: out }), el('button', { class: 'tb btn--quiet', type: 'button', id: 'bMidiIn', text: 'Bring in another', onclick: () => file.click() }),
        el('button', { class: 'tb btn--quiet', type: 'button', id: 'bScoreGone', text: 'Take it away', onclick: () => apply([{ op: 'set', id: 'world', path: 'score', value: null }, ...(s.music === 'score' ? [{ op: 'set', id: 'world', path: 'settings.sound.music', value: 'calm' }] : [])], 'Take the score away') })));
  }
  return { block, file };
}

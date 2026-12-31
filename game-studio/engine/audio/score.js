// The music that writes itself, written down: so many bars of a style as a score (midi.js), which can be kept by a world, changed part by part, or written out as a Standard MIDI file
// and opened in Pulse Studio or anything else that reads one.
//   scoreOfStyle(style, bars, { seed, intensity }) -> score
import { barEvents, STYLES } from './music.js';
import { FORMAT, Q, LEVEL, DRUM_LEVEL, DRUM_KEY, PROGRAM, MOST } from './midi.js';

const NAMES = { pad: 'Pad', drone: 'Drone', pluck: 'Plucked', koto: 'Koto', flute: 'Flute', bell: 'Bells', bass: 'Bass', sawbass: 'Synth bass', lead: 'Lead' }, clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export function scoreOfStyle(style, bars = 8, o = {}) {
  const S = STYLES[style]; if (!S) return null; const n = clamp(bars | 0, 1, MOST.bars), by = new Map(), drums = [], level = S.level || 1;
  for (let b = 0; b < n; b++) for (const e of barEvents(style, b, o.seed ?? 1, o.intensity ?? 0.6)) { const t = Math.round((b * 4 + e.beat) * Q), d = Math.max(1, Math.round(e.dur * Q)), drum = DRUM_KEY[e.voice];
    // (how hard a key is struck: from how loud the style asks for it, against what that voice is worth at full strength here)
    const full = drum ? DRUM_LEVEL[e.voice] : LEVEL[e.voice] || 0.08, v = clamp(Math.round(127 * Math.sqrt(clamp((e.gain * level / full - 0.35) / 0.65, 0.02, 1))), 1, 127);
    if (drum) drums.push([t, d, drum, v]); else { if (!by.has(e.voice)) by.set(e.voice, []); by.get(e.voice).push([t, d, clamp(e.midi | 0, 0, 127), v]); } }
  const flat = (l) => l.sort((a, b) => a[0] - b[0] || a[2] - b[2]).flat(), parts = [...by].map(([voice, l]) => ({ name: NAMES[voice] || voice, voice, gain: 1, program: PROGRAM[voice] ?? 0, drums: false, notes: flat(l) }));
  if (drums.length) parts.push({ name: 'Drums', voice: 'drums', gain: 1, program: 0, drums: true, notes: flat(drums) });
  return { format: FORMAT, name: `${S.label}, tune ${o.seed ?? 1}`, bpm: S.bpm, sig: [4, 4], bars: n, parts };
}

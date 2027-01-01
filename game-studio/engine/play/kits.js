// Ready-made designs for a game's screen, and ready-made pieces of one. A kit is a whole design (settings.screen.*: lettering, colours, corners, edges, buttons) with a place for each readout that the game has;
// a piece is something that a maker would otherwise put together by hand: a title page, a pause page with its button, a bag. The Screen tool, the wizards, the chat and MCP all offer the same ones.
//   KITS: [{ id, name, say, design, places }]      PIECES: [{ id, name, say, fits(doc) }]
//   kitOps(doc, id, pieces) -> ops for the store: the design, the layout (the maker's own things are kept), and the pieces asked for      pieceSpecs(doc, id) -> what the piece is made of (as parseScreen gives it)
import { parseScreen, writeScreen, partsOf } from './screen.js';

const NONE = { look: 'auto', color: '', ink: '', plate: '', warn: '', font: 'as the look', corner: 'as the look', edge: 'as the look', buttons: 'as the look', text: 1, plates: 'as the look' };
export const DESIGN_KEYS = Object.keys(NONE);
// (places: the part -> what is written after its name; where a part is not named it stays where the look has it)
export const KITS = [
  { id: 'arcade', name: 'Arcade', say: 'Bright and round, with a big score in the middle.', design: { look: 'yard', color: '#ffd23f', ink: '#ffffff', plate: '#3a1d5c', warn: '#ff6b6b', font: 'round', corner: 'pill', edge: 'bold', buttons: 'round' }, places: { score: 'at 50 3 size 1.35 icon "star"', health: 'at 3 3 as pips icon "heart" color #ff5a7a', lives: 'at 3 14 as pips icon "heart" color #ff5a7a', time: 'at 97 3 icon "clock"', left: 'at 97 14' } },
  { id: 'adventure', name: 'Adventure', say: 'Carved letters and gold edges, for quests and castles.', design: { look: 'yard', color: '#e0a94a', ink: '#f6e7c4', plate: '#2a1a10', warn: '#ff7b5c', font: 'old', corner: 'soft', edge: 'double', buttons: 'round' }, places: { health: 'at 3 3 as pips icon "heart" color #d8452e', lives: 'at 3 14 icon "crown"', quest: 'at 97 3 icon "scroll"', score: 'at 97 14 icon "coin"', time: 'at 97 25 icon "clock"' } },
  { id: 'action', name: 'Action', say: 'Sharp and cool, with what matters down by the thumbs.', design: { look: 'yard', color: '#5ef2ff', ink: '#e9fbff', plate: '#07161f', warn: '#ff5c7a', font: 'future', corner: 'cut', edge: 'none', buttons: 'clear' }, places: { health: 'at 3 3 as bar size 1.2', lives: 'at 3 15', score: 'at 97 3', time: 'at 50 3', left: 'at 97 15' } },
  { id: 'racing', name: 'Racing', say: 'Slanted numbers, the clock in the middle, speed as a dial.', design: { look: 'yard', color: '#ff3b30', ink: '#ffffff', plate: '#101216', warn: '#ffd23f', font: 'fast', corner: 'sharp', edge: 'none', buttons: 'pill' }, places: { time: 'at 50 3 size 1.35', lap: 'at 3 3', place: 'at 3 14', 'km/h': 'at 97 3 as ring size 1.2', gate: 'at 3 25' } },
  { id: 'toybox', name: 'Toy box', say: 'Large, soft and friendly, for young players.', design: { look: 'yard', color: '#ff8a3d', ink: '#22314a', plate: '#fff4dc', warn: '#d9304f', font: 'round', corner: 'round', edge: 'bold', buttons: 'square', text: 1.15 }, places: { health: 'at 3 3 as pips icon "heart" color #ff5a7a', lives: 'at 3 14 as pips icon "star" color #ff8a3d', score: 'at 97 3 icon "coin"', time: 'at 50 3 as ring' } },
  { id: 'storybook', name: 'Paper', say: 'Ink on paper, for tales and quiet walks.', design: { look: 'yard', color: '#a3472a', ink: '#33261a', plate: '#f4ead2', warn: '#b3261e', font: 'book', corner: 'soft', edge: 'thin', buttons: 'round' }, places: { quest: 'at 3 3 icon "book"', score: 'at 97 3 icon "leaf"', health: 'at 3 14 as pips icon "heart" color #a3472a', time: 'at 97 14' } },
  { id: 'clean', name: 'Clean', say: 'Plain words on the picture, and nothing behind them.', design: { look: 'yard', color: '#ffffff', ink: '#ffffff', font: 'plain', corner: 'round', edge: 'none', buttons: 'clear', plates: 'clear' }, places: { score: 'at 3 3', health: 'at 3 11 as pips icon "heart"', lives: 'at 3 19', time: 'at 97 3', quest: 'at 97 11' } },
  { id: 'terminal', name: 'Terminal', say: 'Typed on dark glass, for ships, labs and mysteries.', design: { look: 'yard', color: '#8df2a8', ink: '#b9f7c9', plate: '#06120c', warn: '#ffb03b', font: 'typed', corner: 'sharp', edge: 'thin', buttons: 'square' }, places: { health: 'at 3 3 as bar', lives: 'at 3 15', score: 'at 97 3', time: 'at 97 13', quest: 'at 3 27' } },
];
const titled = (doc) => String(doc.settings?.game?.title || doc.meta?.name || 'My game').replace(/["\u201c\u201d]/g, '').slice(0, 60), scores = (doc) => partsOf(doc).some((p) => p.id === 'score');
const T = {
  title: (d) => [`page "Title" as full when start`, `text "${titled(d)}" on "Title" at 50 32 size 2.2 as plain`, ...(d.settings?.game?.brief ? [`text "${String(d.settings.game.brief).replace(/["\u201c\u201d\n]/g, ' ').slice(0, 180)}" on "Title" at 50 46 as plain`] : []), 'button "Play" icon "play" does closes on "Title" at 50 64 size 1.3'],
  pause: () => ['page "Pause" as card key p', 'text "Paused" on "Pause" at 50 30 size 1.8 as plain', 'button "Go on" icon "play" does closes on "Pause" at 50 46', 'button "Start again" icon "again" does again on "Pause" at 50 60', 'button "" icon "pause" does opens to "Pause" at 97 40'],
  bag: () => ['bag "Bag" slots 5 at 50 97 tall 50 72'],
  bagpage: () => ['page "Bag" as card key i', 'text "Your bag" on "Bag" at 50 24 size 1.5 as plain', 'bag "" slots 8 as grid on "Bag" at 50 48', 'button "Close" icon "cross" does closes on "Bag" at 50 74', 'button "Bag" icon "bag" does opens to "Bag" at 3 40'],
  won: (d) => ['page "Won" as card when won', 'picture "trophy" on "Won" at 50 26 size 2 with pop', 'text "You did it" on "Won" at 50 42 size 1.8 as plain', ...(scores(d) ? ['text "Score {score}" on "Won" at 50 54 as plain'] : []), 'button "Play again" icon "again" does again on "Won" at 50 68'],
  lost: () => ['page "Lost" as card when lost', 'text "Try again?" on "Lost" at 50 36 size 1.8 as plain', 'button "Play again" icon "again" does again on "Lost" at 50 56'],
  hurry: () => ['text "Hurry!" if time < 10 with pulse color #ff5a4a at 50 24 size 1.4'],
};
export const PIECES = [
  { id: 'title', name: 'Title page', say: 'The name of the game and a Play button, before it begins.', fits: () => true }, { id: 'pause', name: 'Pause menu', say: 'A pause button. The game waits behind it.', fits: () => true },
  { id: 'bag', name: 'Bag on the screen', say: 'A row of slots with what the player has. Tap one to use it.', fits: () => true }, { id: 'bagpage', name: 'Bag as a page', say: 'A Bag button that opens everything in it.', fits: () => true },
  { id: 'won', name: 'Page for winning', say: 'Your own page when the game is won.', fits: () => true }, { id: 'lost', name: 'Page for losing', say: 'Your own page when the game is lost.', fits: () => true },
  { id: 'hurry', name: 'Last ten seconds', say: '\u201cHurry!\u201d when the time is nearly gone.', fits: (d) => (d.settings?.game?.time || 0) > 0 },
];
export const pieceSpecs = (doc, id) => (T[id] ? parseScreen(T[id](doc).join('\n')).own : []);
const low = (s) => String(s).toLowerCase(), pageOf = (id) => ({ title: 'title', pause: 'pause', bagpage: 'bag', won: 'won', lost: 'lost' })[id];
export const hasPiece = (spec, id) => (id === 'bag' ? spec.own.some((s) => s.kind === 'bag' && !s.on) : id === 'hurry' ? spec.own.some((s) => s.kind === 'text' && s.if?.what === 'time') : spec.own.some((s) => s.kind === 'page' && low(s.text) === pageOf(id)));
// put a piece in, or take it out again with whatever stands on its page and opens it
export function withPiece(doc, spec, id, on = true) {
  if (on) { if (!hasPiece(spec, id)) spec.own.push(...pieceSpecs(doc, id)); return spec; } const page = pageOf(id);
  spec.own = spec.own.filter((s) => (id === 'bag' ? !(s.kind === 'bag' && !s.on) : id === 'hurry' ? !(s.kind === 'text' && s.if?.what === 'time') : !((s.kind === 'page' && low(s.text) === page) || low(s.on || '') === page || (s.kind === 'button' && s.does === 'opens' && low(s.to || '') === page)))); return spec;
}
// readouts that the game does not have leave no holes: each corner is a column that is filled from the top
// a kit's readouts on a screen held upright are smaller, and those meant for the middle at the top go under the corners' row
export function kitLayout(doc, id, spec = { parts: new Map(), own: [] }) {
  const K = KITS.find((k) => k.id === id); if (!K) return spec; const can = new Set(partsOf(doc).map((p) => p.id)), lines = Object.entries(K.places).filter(([p]) => can.has(p)).map(([p, rest]) => `"${p}" ${rest}`), made = parseScreen(lines.join('\n')).parts, column = { 0: 3, 50: 3, 1: 3 }, row = { 0: 3, 50: 3, 1: 3 };
  for (const s of made.values()) { const [x] = s.at, k = x < 34 ? 0 : x > 66 ? 1 : 50, tall = k === 50 ? (column[0] > 3 || column[1] > 3 ? 11 : 3) : column[k]; column[k] = tall + (s.as === 'ring' ? 11 : 6); s.tall = [x, tall]; s.at = [x, row[k]]; row[k] += s.as === 'ring' ? 24 : (s.size || 1) > 1.1 ? 14 : 12; }
  const parts = new Map(spec.parts); for (const s of parts.values()) { delete s.at; delete s.tall; delete s.as; delete s.icon; delete s.color; delete s.size; } for (const [p, s] of made) parts.set(p, { ...(parts.get(p)?.called ? { called: parts.get(p).called } : {}), ...(parts.get(p)?.hidden ? { hidden: true } : {}), ...s }); return { parts, own: spec.own, problems: [] };
}
export function kitOps(doc, id, pieces = null) {
  const K = KITS.find((k) => k.id === id); if (!K) return []; const d = { ...NONE, ...K.design }; let spec = kitLayout(doc, id, parseScreen(doc.settings?.screen?.layout)); if (pieces) for (const p of PIECES) spec = withPiece(doc, spec, p.id, pieces.includes(p.id));
  return [...DESIGN_KEYS.map((k) => ({ op: 'set', id: 'world', path: `settings.screen.${k}`, value: d[k] })), { op: 'set', id: 'world', path: 'settings.screen.layout', value: writeScreen(spec) }];
}
export const kitNow = (screen) => KITS.find((k) => DESIGN_KEYS.every((key) => (screen?.[key] ?? NONE[key]) === ({ ...NONE, ...k.design })[key]))?.id || null;

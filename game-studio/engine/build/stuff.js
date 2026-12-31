// What houses are made of. A piece knows its stuff by number (solid.js), the drawing gives each number its grain (skin.js), and when the
// library of surfaces is here (engine/material) `surface` says which of its pictures a stuff may wear. Until then each is a colour with the
// grain of what it is worked out in the shader.
//
// A finish is a stuff in a colour: '#rrggbb' alone is wood in that colour; 'plaster #e9e2d2' names both. A manner (houses.js) is a list of
// finishes by what they are for: post, wall, roof ...
export const STUFF = {
  plain:   { n: 0, rough: 0.8 },
  wood:    { n: 1, rough: 0.72, surface: 'oak-boards', vary: 0.12 },
  char:    { n: 2, rough: 0.6, surface: 'charred-cedar', vary: 0.16 },      // boards burnt black against rot
  plaster: { n: 3, rough: 0.93, surface: 'lime-plaster', vary: 0.02 },
  tile:    { n: 4, rough: 0.5, surface: 'clay-tiles', vary: 0.14 },
  thatch:  { n: 5, rough: 0.97, surface: 'straw-thatch', vary: 0.1 },
  stone:   { n: 6, rough: 0.9, surface: 'flagstones', vary: 0.12 },
  brick:   { n: 7, rough: 0.9, surface: 'red-brick', vary: 0.16 },
  paper:   { n: 8, rough: 0.9, surface: 'shoji-paper', vary: 0.02 },      // extra: how much light stands behind it at dusk
  metal:   { n: 9, rough: 0.45, metal: 1, vary: 0.05 },
  cloth:   { n: 10, rough: 0.95, surface: 'linen', vary: 0.03 },      // extra: how freely it hangs
  mat:     { n: 11, rough: 0.9, surface: 'tatami', vary: 0.04 },      // rush, woven
  glass:   { n: 12, rough: 0.08, vary: 0.02 },      // extra: how much light stands behind it at dusk
  paint:   { n: 13, rough: 0.45, vary: 0.04 },      // paint and lacquer on wood
  bamboo:  { n: 14, rough: 0.5, vary: 0.12 },
  straw:   { n: 15, rough: 0.95, vary: 0.14 },      // rope, loose straw, brushes
  earth:   { n: 16, rough: 0.97, vary: 0.06 },
  leaf:    { n: 17, rough: 0.8, vary: 0.2 },
  slate:   { n: 18, rough: 0.62, surface: 'slate-roof', vary: 0.14 },
  lamp:    { n: 19, rough: 0.9, vary: 0 },      // lit from within, whatever the hour
};
export const STUFFS = Object.keys(STUFF);
export const BY_NUMBER = Object.fromEntries(Object.entries(STUFF).map(([k, v]) => [v.n, k]));
export const hex = (s) => { const v = /^#[0-9a-f]{6}$/i.test(s) ? parseInt(s.slice(1), 16) : 0x999999; return [(v >> 16 & 255) / 255, (v >> 8 & 255) / 255, (v & 255) / 255]; };
export const toHex = (c) => '#' + c.map((v) => Math.round(Math.max(0, Math.min(1, v)) * 255).toString(16).padStart(2, '0')).join('');
const kept = new Map();
// 'plaster #e9e2d2' -> { s, c, vary, name }; anything that says nothing is plain grey
export function finish(text) {
  if (text && typeof text === 'object') return text; const key = String(text || ''); let f = kept.get(key); if (f) return f;
  const parts = key.trim().split(/\s+/), name = Object.hasOwn(STUFF, parts[0]) ? parts[0] : parts[0]?.startsWith('#') ? 'wood' : 'plain', col = parts.find((p) => p.startsWith('#')) || '#9a9a94', st = STUFF[name];
  f = { s: st.n, c: hex(col), vary: st.vary ?? 0.05, name, text: `${name} ${col}` }; if (kept.size > 600) kept.clear(); kept.set(key, f); return f;
}
export const shade = (f, k, tint) => ({ ...f, c: f.c.map((v, i) => Math.min(1.2, v * k * (tint ? tint[i] : 1))) });

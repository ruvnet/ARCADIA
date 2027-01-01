// Creative styles: ways of finishing the picture, each under one name. A world picks one (settings.look.style) and says how much
// of it (look.styleAmount); everything a style does is worked out from this table, so a style is one setting and one step of Undo,
// and a world's own light, weather and grade are left as they are. Nothing here knows about a renderer.
//
//   STYLES[id] = { label, about, ...what it changes }       styleLook(id, amount) -> what the engine is told (see below)
//
// What a style may change:
//   ink        0..1  lines along the edges of things and at creases             line   their weight (1 is usual)
//   band       0..1  how far light is put into flat steps                       bands  how many steps
//   paint      0..1  how far the colours of a shape are run together (a brush)
//   halftone   0..1  dots in the shade, as a printed comic has                  paper  0..1  the tooth and warmth of paper
//   fade       0..1  how far the darks are lifted towards white (a drawing on paper is mostly paper)
//   twos       figures are drawn afresh twelve times a second and held between, as traced animation is
//   saturation, contrast   multiply the world's own;   grain, vignette   are added to the world's own
export const STYLES = {
  plain: { label: 'Plain', about: 'As the engine draws it: nothing laid over the picture.' },
  film: { label: 'Film', about: 'Deeper contrast, quieter colour, grain and darker corners.', contrast: 1.12, saturation: 0.9, grain: 0.03, vignette: 0.2 },
  traced: { label: 'Traced', about: 'A rotoscope look: ink along every edge, light in flat bands, figures moving on twos.', ink: 0.85, line: 1, band: 0.85, bands: 6, paint: 0.7, twos: true, contrast: 1.04, saturation: 1.06 },
  painted: { label: 'Painted', about: 'Brushed: the colours of each shape run together, edges kept, no lines.', paint: 1, paper: 0.3, saturation: 1.1 },
  comic: { label: 'Comic', about: 'Heavy ink, three flat tones, dots in the shade, bright colour.', ink: 1, line: 1.7, band: 1, bands: 3, paint: 0.8, halftone: 0.85, twos: true, saturation: 1.3, contrast: 1.08 },
  inkwash: { label: 'Ink wash', about: 'Almost no colour, on paper, with a thin line: brush and ink.', ink: 0.75, line: 0.7, band: 0.8, bands: 5, paint: 0.9, paper: 0.8, fade: 0.24, saturation: 0.1, contrast: 1.14 },
  sketch: { label: 'Sketch', about: 'A pencil drawing: pale shading under dark lines, on paper.', ink: 1, line: 1.15, band: 0.9, bands: 4, paint: 0.6, paper: 0.6, fade: 0.55, saturation: 0.06 },
  noir: { label: 'Noir', about: 'Black and white, hard light, grain.', ink: 0.5, line: 0.8, band: 0.6, bands: 3, paint: 0.4, saturation: 0, contrast: 1.35, grain: 0.04, vignette: 0.28 },
};
export const STYLE_IDS = Object.keys(STYLES);

// What the engine is told for a style at an amount (0 is none of it, 1 all): amounts scaled, multipliers eased from 1.
export function styleLook(id, amount = 1) {
  const s = Object.hasOwn(STYLES, id) ? STYLES[id] : STYLES.plain, a = Math.max(0, Math.min(1, Number.isFinite(+amount) ? +amount : 1)), part = (v) => (v || 0) * a, eased = (v) => 1 + ((v ?? 1) - 1) * a;
  return { ink: part(s.ink), line: s.line ?? 1, band: part(s.band), bands: s.bands ?? 5, paint: part(s.paint), halftone: part(s.halftone), paper: part(s.paper), fade: part(s.fade), twos: !!s.twos && a > 0.5,
    saturation: eased(s.saturation), contrast: eased(s.contrast), grain: part(s.grain), vignette: part(s.vignette) };
}

// Arcadia icons: one original set, drawn for this studio.
//
// How they are drawn, so new ones match:
//   - a 24 px grid, with the drawing kept inside 3..21
//   - one line weight (1.75), ends cut square (butt caps) and corners left sharp (mitre joins): drafted, not rounded off
//   - straight lines and 45 degree cuts wherever the subject allows; curves only for things that are round
//   - a plate, a card or a sheet of paper has its top right corner cut off, like a tag
//   - solid ink only for small marks (dots, a pupil, a keyhole)
//
//   import { icon, mountIcons } from './icons.js';
//   el.innerHTML = icon('play', 20);          // an <svg> string
//   mountIcons(root);                          // fills every [data-icon="name"] element under root (default: the document)
//   cssIcons(['close', 'show']);               // sets --icon-close, --icon-show on <html> as mask images, for pseudo-elements
//
// An icon takes the colour of the text around it (currentColor) and, unless told a size, the size of 1.25em.

const dot = (x, y, r = 1.3) => `<circle cx="${x}" cy="${y}" r="${r}" fill="currentColor" stroke="none"/>`;
const dash = (d, a = '2.2 2.2') => `<path d="${d}" stroke-dasharray="${a}"/>`;

export const ICONS = {
  // ---- run
  play: '<path d="M8 5v14l11-7z"/>',
  stop: '<path d="M6.5 6.5h11v11h-11z"/>',
  pause: '<path d="M7 5.5h3.5v13H7zM13.5 5.5H17v13h-3.5z"/>',
  undo: '<path d="M8.5 5 4 9.5 8.5 14M4.5 9.5H14a5 5 0 0 1 0 10H9"/>',
  redo: '<path d="M15.5 5 20 9.5 15.5 14M19.5 9.5H10a5 5 0 0 0 0 10h5"/>',
  reset: '<path d="M5 12a7 7 0 0 1 12.2-4.7M19 12a7 7 0 0 1-12.2 4.7M17.5 3v4.5H13M6.5 21v-4.5H11"/>',

  // ---- make and change
  add: '<path d="M12 5v14M5 12h14"/>',
  remove: '<path d="M5 12h14"/>',
  duplicate: '<path d="M4.5 9H15v10.5H4.5zM9 9V4.5h10.5V15H15"/>',
  delete: '<path d="M4 7h16M9.5 7V4.5h5V7M6.5 7l1 12.5h9l1-12.5M10.5 10.5v5.5M13.5 10.5v5.5"/>',
  edit: '<path d="M4.5 19.5l1-4.5L16 4.5l3.5 3.5L9 18.5zM13.5 7l3.5 3.5"/>',
  move: '<path d="M12 3.5v17M3.5 12h17M9.5 6 12 3.5 14.5 6M9.5 18l2.5 2.5 2.5-2.5M6 9.5 3.5 12 6 14.5M18 9.5l2.5 2.5-2.5 2.5"/>',
  rotate: '<path d="M19 12a7 7 0 1 1-2.05-4.95M17.5 3v4.5H13"/>',
  scale: '<path d="M4.5 13H11v6.5H4.5zM4.5 9.5v-5h15v15h-5M13 11l4.5-4.5M13.5 6.5h4v4"/>',
  lift: '<path d="M12 16V4.5M7.5 9 12 4.5 16.5 9M4.5 19.5h15"/>',
  ground: '<path d="M12 4v11M7.5 10.5 12 15l4.5-4.5M4.5 19.5h15"/>',
  snap: '<path d="M6 4.5v8a6 6 0 0 0 12 0v-8h-4v8a2 2 0 0 1-4 0v-8zM6 8.5h4M14 8.5h4"/>',
  grid: '<path d="M4.5 4.5h15v15h-15zM9.5 4.5v15M14.5 4.5v15M4.5 9.5h15M4.5 14.5h15"/>',
  select: '<path d="M6.5 3.5v15l4-3.5 2.5 5.5 2.5-1.2L13 14h5.5z"/>',
  focus: `<path d="M4.5 9V4.5H9M15 4.5h4.5V9M19.5 15v4.5H15M9 19.5H4.5V15"/>${dot(12, 12, 2)}`,
  lock: '<path d="M5.5 11h13v8.5h-13zM8.5 11V8a3.5 3.5 0 0 1 7 0v3M12 14v2.5"/>',
  unlock: '<path d="M5.5 11h13v8.5h-13zM8.5 11V8a3.5 3.5 0 0 1 6.7-1.4M12 14v2.5"/>',
  show: `<path d="M2.5 12c2.5-4 5.7-6 9.5-6s7 2 9.5 6c-2.5 4-5.7 6-9.5 6s-7-2-9.5-6z"/>${dot(12, 12, 2.6)}`,
  hide: '<path d="M2.5 12c2.5-4 5.7-6 9.5-6 1.2 0 2.3.2 3.4.6M18.6 8.6c1 .9 2 2 2.9 3.4-2.5 4-5.7 6-9.5 6-1.2 0-2.3-.2-3.4-.6M5.4 15.4C4.4 14.5 3.4 13.4 2.5 12M4.5 19.5l15-15"/>',
  group: '<path d="M3.5 7.5v-4h4M16.5 3.5h4v4M20.5 16.5v4h-4M7.5 20.5h-4v-4M7.5 7.5h6v6h-6zM10.5 10.5h6v6h-6z"/>',
  mirror: `${dash('M12 3v18')}<path d="M8.5 7.5 3.5 12l5 4.5zM15.5 7.5l5 4.5-5 4.5z"/>`,
  'boolean-add': '<path d="M4.5 4.5h10v5h5v10h-10v-5h-5z"/>',
  'boolean-cut': `<path d="M4.5 4.5h10v5h-5v5h-5z"/>${dash('M14.5 9.5h5v10h-10v-5')}`,
  'boolean-overlap': `${dash('M4.5 4.5h10v10h-10z', '2.5 2.5')}${dash('M19.5 19.5h-10v-10h10z', '2.5 2.5')}<path d="M9.5 9.5h5v5h-5z" fill="currentColor"/>`,
  paint: '<path d="M4.5 4.5h12v5h-12zM16.5 7h3v5H12v3M10.5 15h3v5.5h-3z"/>',
  colour: '<path d="M12 3.5c3.6 4.1 5.5 6.9 5.5 9.8a5.5 5.5 0 0 1-11 0c0-2.9 1.9-5.7 5.5-9.8z"/><path d="M9.5 14a2.6 2.6 0 0 0 2 2.4"/>',
  material: '<circle cx="12" cy="11" r="7.5"/><path d="M8 9.5A4.5 4.5 0 0 1 11 7M5 21h14"/>',
  wand: '<path d="M3.5 18.5 13.5 8.5l2 2-10 10zM18 3v4M16 5h4M20 11v3M18.5 12.5h3"/>',
  dice: `<path d="M4.5 4.5h12l3 3v12h-15z"/>${dot(8.5, 8.5)}${dot(12, 12)}${dot(15.5, 15.5)}${dot(8.5, 15.5)}${dot(15.5, 8.5)}`,
  sliders: '<path d="M4 7.5h9M17 7.5h3M4 16.5h3M11 16.5h9M13 5.5h4v4h-4zM7 14.5h4v4H7z"/>',
  scrub: '<path d="M3.5 12h17M7.5 8l-4 4 4 4M16.5 8l4 4-4 4"/>',
  ruler: '<path d="M3.5 15.5 15.5 3.5l5 5-12 12zM7 12l2 2M10 9l2 2M13 6l2 2"/>',
  text: '<path d="M5 7V4.5h14V7M12 4.5v15M9 19.5h6"/>',

  // ---- the scene
  camera: '<path d="M3.5 8h4L9 5.5h6L16.5 8h4v11h-17z"/><circle cx="12" cy="13" r="3.25"/>',
  sun: '<circle cx="12" cy="12" r="3.75"/><path d="M12 2.5V5M12 19v2.5M2.5 12H5M19 12h2.5M5.3 5.3l1.8 1.8M16.9 16.9l1.8 1.8M5.3 18.7l1.8-1.8M16.9 7.1l1.8-1.8"/>',
  moon: '<path d="M19.5 14.5A8 8 0 0 1 9.5 4.5a8 8 0 1 0 10 10z"/>',
  cloud: '<path d="M7 18.5a4 4 0 0 1-.6-7.95A5.5 5.5 0 0 1 17 9.5a4.5 4.5 0 0 1 0 9z"/>',
  world: '<circle cx="12" cy="12" r="8.25"/><path d="M3.75 12h16.5M12 3.75c-2.7 2.5-4 5.2-4 8.25s1.3 5.75 4 8.25c2.7-2.5 4-5.2 4-8.25s-1.3-5.75-4-8.25z"/>',
  terrain: '<path d="M2.5 19.5 9 7.5l4.2 7.3 2.3-3.3 6 8z"/>',
  water: '<path d="M3 8c1.5-1.5 3-1.5 4.5 0s3 1.5 4.5 0 3-1.5 4.5 0 3 1.5 4.5 0M3 12.5c1.5-1.5 3-1.5 4.5 0s3 1.5 4.5 0 3-1.5 4.5 0 3 1.5 4.5 0M3 17c1.5-1.5 3-1.5 4.5 0s3 1.5 4.5 0 3-1.5 4.5 0 3 1.5 4.5 0"/>',
  tree: '<path d="M12 3 6.5 11h3L5 18h14l-4.5-7h3zM12 18v3.5"/>',
  box: '<path d="M12 3.5l7.5 4.25v8.5L12 20.5l-7.5-4.25v-8.5zM4.5 7.75 12 12l7.5-4.25M12 12v8.5"/>',
  ball: '<circle cx="12" cy="12" r="8.25"/><path d="M4.2 14.5c2.4 1.3 5 2 7.8 2s5.4-.7 7.8-2"/>',
  cylinder: '<path d="M5 7c0-1.7 3.1-3 7-3s7 1.3 7 3-3.1 3-7 3-7-1.3-7-3zM5 7v10c0 1.7 3.1 3 7 3s7-1.3 7-3V7"/>',
  cone: '<path d="M12 3.5 5 17.5c0 1.5 3.1 2.75 7 2.75s7-1.25 7-2.75z"/>',
  torus: '<path d="M3 12.5c0-3.3 4-6 9-6s9 2.7 9 6-4 6-9 6-9-2.7-9-6z"/><path d="M8 11.5c0-1.1 1.8-2 4-2s4 .9 4 2-1.8 2-4 2-4-.9-4-2z"/>',
  wedge: '<path d="M3.5 18.5H15v-10zM15 8.5l5.5-3v10l-5.5 3"/>',
  ellipsoid: '<path d="M2.5 12c0-3.6 4.25-6.5 9.5-6.5s9.5 2.9 9.5 6.5-4.25 6.5-9.5 6.5-9.5-2.9-9.5-6.5z"/><path d="M3 13.5c2.5 1.1 5.5 1.7 9 1.7s6.5-.6 9-1.7"/>',
  capsule: '<path d="M7 8.5a5 5 0 0 1 10 0v7a5 5 0 0 1-10 0z"/><path d="M7 9.5c1.3.9 3 1.3 5 1.3s3.7-.4 5-1.3"/>',
  prism: '<path d="M3.5 19 8 7.5 12.5 19zM8 7.5l8-2.5 4.5 11.5-8 2.5"/>',
  pyramid: '<path d="M12 3.5 3.5 16.5l8.5 4 8.5-4zM12 3.5v17"/>',
  lathe: `${dash('M12 2.5v19')}<path d="M8.5 4.5h7M15 4.5c0 3-1.5 3.5-1.5 6s3.5 4 3.5 7.5v1.5H7V18c0-3.5 3.5-5 3.5-7.5S9 7.5 9 4.5"/>`,
  extrude: '<path d="M3.5 20.5H15l5.5-5.5H9zM12 12.5v-9M8.5 7 12 3.5 15.5 7"/>',
  tube: '<path d="M4.5 6.5H11a6.5 6.5 0 0 1 6.5 6.5v6.5M4.5 11.5H11a1.5 1.5 0 0 1 1.5 1.5v6.5M4.5 6.5v5M12.5 19.5h5"/>',
  earlier: '<path d="M12 19.5V5M6.5 10.5 12 5l5.5 5.5M5 21h14"/>',
  later: '<path d="M12 4.5V19M6.5 13.5 12 19l5.5-5.5M5 3h14"/>',
  layers: '<path d="M12 3.5 3.5 8l8.5 4.5L20.5 8zM3.5 12l8.5 4.5 8.5-4.5M3.5 16l8.5 4.5 8.5-4.5"/>',
  wire: '<path d="M12 4 3.5 19.5h17zM7.75 11.75h8.5L12 19.5z"/>',
  pin: '<path d="M12 21c4-4.5 6-7.8 6-10.5a6 6 0 0 0-12 0c0 2.7 2 6 6 10.5z"/><circle cx="12" cy="10.5" r="2"/>',
  map: '<path d="M3.5 6.5 9 4.5l6 2 5.5-2v13L15 19.5l-6-2-5.5 2zM9 4.5v13M15 6.5v13"/>',

  // ---- people
  character: '<circle cx="12" cy="5.25" r="2.25"/><path d="M12 7.5V15M7 10.5h10M12 15l-4 6M12 15l4 6"/>',
  player: '<circle cx="12" cy="8" r="3.75"/><path d="M5 20.5V19a7 7 0 0 1 14 0v1.5"/>',
  bot: `<path d="M5.5 8.5h13v10h-13zM12 8.5V5M3.5 12v3.5M20.5 12v3.5M9.5 15.5h5"/>${dot(12, 4, 1.4)}${dot(9.5, 12.25)}${dot(14.5, 12.25)}`,
  body: '<circle cx="12" cy="5.25" r="2.25"/><path d="M7.5 9.5h9v6.5h-2V21h-5v-5h-2zM12 16v5"/>',
  face: `<circle cx="12" cy="12" r="8.25"/><path d="M8.5 14.5c1 1.3 2.2 2 3.5 2s2.5-.7 3.5-2"/>${dot(9, 10)}${dot(15, 10)}`,
  hair: '<path d="M5 14v-3a7 7 0 0 1 14 0v3M5 11c3.2 0 5.6-1.3 7-4 1.4 2.7 3.8 4 7 4M7.5 14.5a4.5 4.5 0 0 0 9 0"/>',
  outfit: '<path d="M8.5 4 4 6.5 5.5 11 8 10v10h8V10l2.5 1L20 6.5 15.5 4c-.6 1.3-1.8 2-3.5 2s-2.9-.7-3.5-2z"/>',
  hat: '<path d="M7.5 15V9a4.5 4.5 0 0 1 9 0v6M3 15.5h18M7.5 12h9"/>',
  accessory: '<path d="M2.5 9.5H5M19 9.5h2.5M5 9.5h5.5v5.5H5zM13.5 9.5H19v5.5h-5.5zM10.5 11.5h3"/>',
  ability: '<path d="M13.5 3 5.5 13.5H11l-1 7.5 8.5-11H13z"/>',
  bone: '<path transform="rotate(-45 12 12)" d="M7.5 9.5h9a2.5 2.5 0 1 1 3 2.5 2.5 2.5 0 1 1-3 2.5h-9a2.5 2.5 0 1 1-3-2.5 2.5 2.5 0 1 1 3-2.5z"/>',
  shield: '<path d="M12 3.5 19 6v5.5c0 4.2-2.6 7.2-7 9-4.4-1.8-7-4.8-7-9V6z"/>',

  // ---- things in a game
  vehicle: '<path d="M5.5 16.5H3v-3.6l2.4-.9L7.8 8h7.4l3.2 4 2.6.9v3.6h-2.5M9.5 16.5h5"/><circle cx="7.5" cy="16.5" r="2"/><circle cx="16.5" cy="16.5" r="2"/>',
  plane: '<path d="M12 2.5c.9 0 1.5 1 1.5 2.5v4l7.5 4.5v2l-7.5-2.2V18l2.5 2v1.5l-4-1-4 1V20l2.5-2v-4.7L3 15.5v-2L10.5 9V5c0-1.5.6-2.5 1.5-2.5z"/>',
  coin: '<circle cx="12" cy="12" r="8.25"/><path d="M10 10h4v4h-4z"/>',
  gem: '<path d="M7 4.5h10l4 5L12 20 3 9.5zM3 9.5h18M9.5 4.5 8 9.5 12 20l4-10.5-1.5-5"/>',
  heart: '<path d="M12 20 4.6 12.6a4.6 4.6 0 0 1 6.5-6.5l.9.9.9-.9a4.6 4.6 0 0 1 6.5 6.5z"/>',
  star: '<path d="M12 3.5l2.6 5.6 6.1.7-4.5 4.2 1.2 6-5.4-3-5.4 3 1.2-6L3.3 9.8l6.1-.7z"/>',
  flag: '<path d="M6 3.5V21M6 4.5h12.5l-3 4.25 3 4.25H6"/>',
  trophy: '<path d="M7.5 4.5h9v5a4.5 4.5 0 0 1-9 0zM7.5 6h-3v1.5a3 3 0 0 0 3 3M16.5 6h3v1.5a3 3 0 0 1-3 3M12 14v5M8.5 19.5h7"/>',
  trigger: `<circle cx="12" cy="12" r="8.25" stroke-dasharray="3.2 2.56"/>${dot(12, 12, 2.6)}`,
  hazard: '<path d="M3 19.5h18M4 19.5 6.5 9 9 19.5M9.5 19.5 12 6l2.5 13.5M15 19.5 17.5 9 20 19.5"/>',
  behaviour: '<path d="M3.5 5h8v5.5h-8zM12.5 13.5h8V19h-8zM7.5 10.5v6h5"/>',
  physics: `<circle cx="17" cy="7.5" r="3"/><path d="M3 20.5h18"/>${dash('M3.5 11.5c2.2.5 3.8 3.2 4.8 8 1-5.5 2.7-9 5.2-10.5', '2.4 1.9')}`,
  target: '<circle cx="12" cy="12" r="6.5"/><path d="M12 2.5V8M12 16v5.5M2.5 12H8M16 12h5.5"/>',
  clock: '<circle cx="12" cy="12" r="8.25"/><path d="M12 7v5l3.5 2.5"/>',
  speed: `<path d="M5 17.5a8.25 8.25 0 1 1 14 0M12 13l4.5-5"/>${dot(12, 13, 1.6)}`,
  key: '<circle cx="8" cy="16" r="4"/><path d="M10.8 13.2 19.5 4.5M15.5 8.5l3 3M18.5 5.5l2 2"/>',
  bag: '<path d="M5.5 9.5h13L20 20.5H4zM8.5 12.5V7.5a3.5 3.5 0 0 1 7 0v5"/>',
  layout: `<path d="M3.5 5.5h17v13h-17zM6 8.5h4M15 8.5h3"/>${dot(16.5, 15, 1.5)}${dot(7.5, 15, 1.5)}`,
  joystick: '<circle cx="12" cy="6.5" r="3"/><path d="M12 9.5V16M7 19.5V16h10v3.5M4.5 19.5h15"/>',
  gamepad: `<path d="M7 7.5h10a4 4 0 0 1 4 4V14a3 3 0 0 1-5.6 1.5L15 14.5H9l-.4 1A3 3 0 0 1 3 14v-2.5a4 4 0 0 1 4-4zM7.5 9.5v3.5M5.75 11.25h3.5"/>${dot(16.25, 11.25, 1.4)}`,

  // ---- sound
  sound: '<path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4zM15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11"/>',
  mute: '<path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4zM15.5 9.5l5 5M20.5 9.5l-5 5"/>',
  music: '<path d="M9 17.5V5.5l10-2v12"/><circle cx="6.75" cy="17.5" r="2.25"/><circle cx="16.75" cy="15.5" r="2.25"/>',

  // ---- talk
  chat: '<path d="M4 5h16v11.5h-9L6.5 20.5v-4H4z"/>',
  send: '<path d="M3.5 11 20.5 4l-5 16.5-4-7zM11.5 13.5l9-9.5"/>',
  attach: '<path d="M19 11.5l-7.4 7.4a4.2 4.2 0 0 1-6-6L13 5.5a2.8 2.8 0 0 1 4 4l-7.3 7.3a1.4 1.4 0 0 1-2-2l6.6-6.6"/>',
  image: '<path d="M3.5 5h17v14h-17zM4 16.5 8.5 12l3.5 3.5 2.5-2.5 5.5 5.5"/><circle cx="15.5" cy="9" r="1.5"/>',
  sparkle: '<path d="M10.5 3.5 12.4 9l5.6 1.9-5.6 1.9-1.9 5.7-1.9-5.7L3 10.9 8.6 9zM18 15.5l.8 2.2 2.2.8-2.2.8-.8 2.2-.8-2.2-2.2-.8 2.2-.8z"/>',
  tool: '<path d="M14.5 4.5a4.5 4.5 0 0 0-4.3 5.9L4 16.5 7.5 20l6.1-6.2a4.5 4.5 0 0 0 5.9-4.3l-2.5 2.5-2.5-.5-.5-2.5z"/>',

  // ---- say how it went
  check: '<path d="M4.5 12.5l5 5 10-11"/>',
  warning: '<path d="M12 4 21 19.5H3zM12 10v4.5"/><path d="M11.1 15.9h1.8v1.8h-1.8z" fill="currentColor" stroke="none"/>',
  error: '<path d="M8.5 3.5h7l5 5v7l-5 5h-7l-5-5v-7zM9 9l6 6M15 9l-6 6"/>',
  info: `<circle cx="12" cy="12" r="8.25"/><path d="M12 11v5.5"/>${dot(12, 7.9, 1.2)}`,
  help: `<circle cx="12" cy="12" r="8.25"/><path d="M9.4 9.6a2.7 2.7 0 1 1 4.1 2.3c-1 .6-1.5 1.2-1.5 2.4"/>${dot(12, 16.6, 1.2)}`,

  // ---- find your way
  search: '<circle cx="10.5" cy="10.5" r="6"/><path d="M15 15l5.5 5.5"/>',
  filter: '<path d="M3.5 5h17L14 12.5V19l-4 1.5v-8z"/>',
  menu: '<path d="M4 6.5h16M4 12h16M4 17.5h16"/>',
  more: `${dot(5.5, 12, 1.6)}${dot(12, 12, 1.6)}${dot(18.5, 12, 1.6)}`,
  grip: `${dot(9, 6.5)}${dot(15, 6.5)}${dot(9, 12)}${dot(15, 12)}${dot(9, 17.5)}${dot(15, 17.5)}`,
  close: '<path d="M5.5 5.5l13 13M18.5 5.5l-13 13"/>',
  back: '<path d="M20 12H4.5M10.5 6l-6 6 6 6"/>',
  forward: '<path d="M4 12h15.5M13.5 6l6 6-6 6"/>',
  expand: '<path d="M7 9.5l5-5 5 5M7 14.5l5 5 5-5"/>',
  collapse: '<path d="M7 4.5l5 5 5-5M7 19.5l5-5 5 5"/>',
  'chevron-down': '<path d="M6 9l6 6 6-6"/>',
  'chevron-up': '<path d="M6 15l6-6 6 6"/>',
  'chevron-right': '<path d="M9 6l6 6-6 6"/>',
  'chevron-left': '<path d="M15 6l-6 6 6 6"/>',
  home: '<path d="M4 11.5 12 4l8 7.5v8.5h-5.5v-6h-5v6H4z"/>',
  link: '<path d="M10 14l4-4M11 6.5l1.5-1.5a4.2 4.2 0 0 1 6 6L17 12.5M13 17.5 11.5 19a4.2 4.2 0 0 1-6-6L7 11.5"/>',
  open: '<path d="M13.5 4.5h6v6M19.5 4.5l-8 8M10 6H4.5v13.5H18V14"/>',

  // ---- keep and share
  settings: '<path d="M12 3l7.8 4.5v9L12 21l-7.8-4.5v-9z"/><circle cx="12" cy="12" r="3.25"/>',
  share: '<circle cx="6" cy="12" r="2.25"/><circle cx="17.5" cy="6" r="2.25"/><circle cx="17.5" cy="18" r="2.25"/><path d="M8 11l7.5-4M8 13l7.5 4"/>',
  download: '<path d="M12 4v11.5M7 10.5l5 5 5-5M4.5 16.5v3h15v-3"/>',
  upload: '<path d="M12 15.5V4M7 9l5-5 5 5M4.5 16.5v3h15v-3"/>',
  save: '<path d="M4.5 4.5H16l3.5 3.5v11.5h-15zM8 4.5V9h6.5V4.5M7.5 19.5v-6h9v6"/>',
  copy: '<path d="M8.5 8.5h8l3 3v9h-11zM8.5 15.5h-4v-12h8l3 3v2"/>',
  folder: '<path d="M3.5 6h6l2 2.5h9V19h-17z"/>',
  template: '<path d="M4.5 4.5h12l3 3v12h-15zM4.5 9.5h15M10 9.5v10"/>',
  tutorial: '<path d="M12 6.5c-2-1.3-4.5-2-8-2v13c3.5 0 6 .7 8 2 2-1.3 4.5-2 8-2v-13c-3.5 0-6 .7-8 2zM12 6.5v13"/>',

  // ---- the screen
  phone: '<path d="M7.5 3.5h9v17h-9zM10.5 17.5h3"/>',
  desktop: '<path d="M3.5 5h17v11h-17zM12 16v3.5M8 19.5h8"/>',
  keyboard: '<path d="M3 7h18v10H3zM6.5 10.5H8M10 10.5h1.5M13.5 10.5H15M17 10.5h1M7.5 13.5h9"/>',
  touch: `<circle cx="12" cy="12" r="5"/><path d="M4.2 14.7A8.25 8.25 0 0 1 9.3 4.2M14.7 19.8a8.25 8.25 0 0 0 5.1-10.5"/>${dot(12, 12, 1.8)}`,
  fullscreen: '<path d="M4.5 9.5v-5h5M14.5 4.5h5v5M19.5 14.5v5h-5M9.5 19.5h-5v-5"/>',
  quality: '<path d="M7 4.5h10l4 5L12 20 3 9.5zM3 9.5h18"/><path d="M12 4.5v15.5" stroke-dasharray="2 2"/>',
};

// other spellings and second names for the same drawings
const ALIAS = { color: 'colour', behavior: 'behaviour', 'bool-add': 'boolean-add', 'bool-cut': 'boolean-cut', 'bool-overlap': 'boolean-overlap', claude: 'sparkle', eye: 'show', 'eye-off': 'hide', trash: 'delete', plus: 'add', minus: 'remove', gear: 'settings', magnet: 'snap', cursor: 'select', bolt: 'ability', user: 'player', robot: 'bot', car: 'vehicle', randomise: 'dice', 'to-ground': 'ground', draft: 'wire', final: 'quality', time: 'clock', wrench: 'tool', external: 'open' };
const ATTRS = 'fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="butt" stroke-linejoin="miter" stroke-miterlimit="3"';
const body = (name) => ICONS[name] ?? ICONS[ALIAS[name]] ?? null;

/** An icon as an <svg> string. size is in px; leave it out and the icon follows the text size (1.25em). */
export function icon(name, size) {
  const inner = body(name); if (inner == null) return '';
  const dim = size ? `width="${size}" height="${size}"` : 'width="1.25em" height="1.25em"';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" ${dim} ${ATTRS} aria-hidden="true" focusable="false">${inner}</svg>`;
}

/** Fills every [data-icon] element under root with its icon. Safe to call again after adding markup: filled elements are left alone. */
export function mountIcons(root = document) {
  const list = root.querySelectorAll ? [...root.querySelectorAll('[data-icon]')] : [];
  if (root.matches?.('[data-icon]')) list.unshift(root);
  for (const el of list) {
    const name = el.dataset.icon; if (el.dataset.iconDone === name) continue;
    const svg = icon(name, +el.dataset.size || undefined); if (!svg) continue;
    el.innerHTML = svg; el.dataset.iconDone = name; if (!el.hasAttribute('aria-label')) el.setAttribute('aria-hidden', 'true');
  }
  return root;
}

/** An icon as a CSS url(), for use as a mask: `mask: var(--icon-close) center / contain no-repeat; background: currentColor`. */
export function iconUrl(name) {
  const inner = body(name); if (inner == null) return 'none';
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" ${ATTRS}>${inner}</svg>`.replace(/currentColor/g, '#000');
  return `url("data:image/svg+xml,${encodeURIComponent(svg).replace(/'/g, '%27')}")`;
}

/** Sets --icon-<name> on an element (default <html>) for each name, so stylesheets can draw icons in ::before and ::after. */
export function cssIcons(names = Object.keys(ICONS), target = document.documentElement) {
  for (const name of names) target.style.setProperty('--icon-' + name, iconUrl(name));
}

export const iconNames = () => Object.keys(ICONS);

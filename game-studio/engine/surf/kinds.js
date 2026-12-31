// What waves put on the shelves: a line in the sea along which they break. (How they move: breaks.js; how they are drawn: wall.js; who rides them: ../play/surf.js.)
import { MB } from '../mesh.js';
import { boardMesh, BOARDS } from './boards.js';
const num = (d, min, max, step, unit, label) => ({ t: 'num', d, min, max, step, ...(unit ? { unit } : {}), ...(label ? { label } : {}) }), int = (d, min, max, label) => ({ t: 'int', d, min, max, label }), pick = (d, options, label) => ({ t: 'pick', d, options, label });

// While a world is being edited this shows where: a post where each wave begins to break, an arrow the way it goes, and the line along which it breaks from there. In play there is nothing to be seen of it.
function mark(p) {
  const mb = new MB(), col = [0.36, 0.78, 0.86], hand = p.side === 'left' ? 1 : -1, bar = (ax, az, bx, bz, w, c = col, y = 0.35) => { const dx = bx - ax, dz = bz - az, l = Math.hypot(dx, dz) || 1, ox = -dz / l * w, oz = dx / l * w; mb.sw = -1.15; mb.quad([ax - ox, y, az - oz], [ax + ox, y, az + oz], [bx + ox, y, bz + oz], [bx - ox, y, bz - oz], c); mb.quad([bx - ox, y, bz - oz], [bx + ox, y, bz + oz], [ax + ox, y, az + oz], [ax - ox, y, az - oz], c); mb.sw = 0; };
  mb.cyl(0, 0, 0, 0.09, 0.07, 1.5, 8, col); mb.ball(0, 1.6, 0, 0.2, 0.2, 0.2, [0.95, 0.55, 0.2], 0, 8, 12); bar(0, 0, 0, 5, 0.09); bar(0, 5.3, -0.8, 4.2, 0.09); bar(0, 5.3, 0.8, 4.2, 0.09);
  // (a wave goes about 3.3 metres a second for each root of a metre it is high: that is how far the line runs towards the shore for each metre along the crest)
  const go = 5.2 * Math.sqrt(p.height) / Math.max(1, p.peel); for (const h of p.side === 'both' ? [1, -1] : [hand]) for (let s = 0; s + 3 <= p.length; s += 5) bar(h * s, s * go, h * (s + 3), (s + 3) * go, 0.12, [0.95, 0.95, 0.9]);
  return { mesh: mb.finish(), def: { label: 'Waves that break', size: [0.6, 1.8, 0.6], mass: 1, friction: 0.5, restitution: 0, collider: { type: 'cylinder', axis: 'y', halfHeight: 0.9, radius: 0.3, center: [0, 0.9, 0] } } };
}
// The kinds of wave that are ready made. Each is "Waves that break" with other numbers to begin with, and every one of them can be changed afterwards. What they are like to ride was tried by the
// pilot of surf/pilot.js on the bay of First light (150 s each): how far it got, how often it fell, whether it found the tube. A wave of more than three metres is not among them: nobody stays on one yet.
export const WAVES = {
  point: ['A long point wave', 'A long, even wall that peels down a point for hundreds of metres, crumbling a little at the top: for turns, and many of them one after another.', { height: 1.7, length: 260, peel: 5.2, character: 0.38, period: 13, waves: 5, lull: 14, vary: 0.25, blown: 0.5 }],
  reef: ['A hollow reef wave', 'Short, fast and hollow, over a shallow reef: it throws its lip a long way and leaves room to stand under it.', { height: 2.3, length: 80, peel: 7.6, character: 1, period: 12, waves: 3, lull: 16, vary: 0.2, blown: 0.9 }],
  peak: ['A beach peak', 'A peak over a sandbank that breaks to both sides: short rides, one after another, and never quite the same twice.', { height: 1.3, length: 46, side: 'both', peel: 4.6, character: 0.5, period: 8, waves: 4, lull: 8, vary: 0.6, blown: 0.3 }],
  rollers: ['Rollers', 'Low, soft and slow, spilling for a long way before they are done: a first wave, and a long board\u2019s.', { height: 0.9, length: 160, peel: 4, character: 0.05, period: 9, waves: 6, lull: 10, vary: 0.2, blown: 0.1 }],
  wedge: ['A wedge', 'A short, thick peak that stands up all at once, hollow and soon over.', { height: 2.8, length: 38, peel: 5, character: 0.9, period: 10, waves: 3, lull: 12, vary: 0.5, blown: 0.6 }],
  big: ['A big wave over a bank', 'Five and a half metres, far out where the water is deep, and along its crest faster than anybody paddles: it wants a ski to tow whoever surfs it in (Towed in, in their Surfs behaviour) and a sea deeper than nine tenths of its height.', { height: 5.5, length: 150, peel: 10.5, character: 0.75, period: 17, waves: 3, lull: 24, vary: 0.15, blown: 0.8 }],
};
const kindOf = (base, [label, about, d]) => ({ ...base, label, about: `${about} It is \u201cWaves that break\u201d with these numbers to begin with: set it down in a sea and turn it the way the waves should go.`, params: Object.fromEntries(Object.entries(base.params).map(([k, f]) => [k, k in d ? { ...f, d: d[k] } : f])), make: (p) => { const m = base.make(p); m.def.label = label; return m; } });
export const BREAKS = {
  'water:break': { label: 'Waves that break', group: 'Effects', body: 'none', scalable: false, marks: true, about: 'A line in the sea along which waves stand up, curl over and break, in sets. Each begins to break where this stands and goes the way the arrow points; the break runs along it to one side or to both.',
    params: { height: num(1.8, 0.3, 6, 0.1, 'm', 'Height'), length: num(90, 10, 400, 5, 'm', 'Breaks along'), side: pick('right', ['right', 'left', 'both'], 'Runs to the'), peel: num(5.5, 1.5, 25, 0.1, 'm/s', 'Runs along at'), character: num(0.5, 0, 1, 0.05, '', 'Crumbling to hollow'),
      period: num(11, 5, 40, 0.5, 's', 'Between waves'), waves: int(4, 1, 12, 'Waves in a set'), lull: num(12, 0, 120, 1, 's', 'Between sets'), vary: num(0.3, 0, 1, 0.05, '', 'How different'), build: num(0, 0, 1, 0.05, '', 'Begins small'), blown: num(0.4, 0, 1, 0.05, '', 'Spray blown back'), dolphins: int(0, 0, 8, 'Dolphins'), whales: int(0, 0, 2, 'Whales'), birds: int(0, 0, 30, 'Seabirds'), seed: int(1, 0, 9999, 'Number') }, make: mark },
  // a board to stand in the sand, to lean on a wall or to lay on the ground; whoever surfs brings one of their own
  'prop:surfboard': { label: 'Surfboard', group: 'Lying about', body: 'fixed', scalable: false, about: 'A surfboard, stood in the sand or laid on the ground.',
    params: { board: pick('short', Object.keys(BOARDS), 'Board'), lies: pick('stood in the sand', ['stood in the sand', 'on the ground'], 'How'), color: { t: 'color', d: [0.95, 0.93, 0.86], label: 'Colour' }, stripe: { t: 'color', d: [0.86, 0.32, 0.16], label: 'Stripe' } },
    make: (p) => { const m = boardMesh({ board: p.board, color: p.color, stripe: p.stripe }), B = BOARDS[p.board] || BOARDS.short, up = p.lies !== 'on the ground', d = m.data, in_ = 0.26, lean = up ? 0.10 : 0, c = Math.cos(lean), s = Math.sin(lean);
      // (stood on its tail and sunk in a little: what pointed to the nose points up, and its deck looks towards +z; on the ground it lies on its deck, fins up)
      for (let i = 0; i < d.length; i += 10) for (const o of [0, 3]) { const x = d[i + o], y = d[i + o + 1], z = d[i + o + 2]; if (up) { const h = z + (o ? 0 : B.length / 2 - in_); d[i + o] = -x; d[i + o + 1] = h * c - y * s; d[i + o + 2] = y * c + h * s; } else { d[i + o] = -x; d[i + o + 1] = (o ? 0 : B.thick + 0.02) - y; } }
      const size = up ? [B.width, B.length - in_, 0.3] : [B.width, 0.2, B.length]; return { mesh: m, def: { label: 'Surfboard', size, mass: 4, friction: 0.5, restitution: 0.1, collider: { type: 'box', half: size.map((v) => v / 2), center: [0, size[1] / 2, 0] } } }; } },
};
for (const [id, w] of Object.entries(WAVES)) BREAKS['water:break-' + id] = kindOf(BREAKS['water:break'], w);

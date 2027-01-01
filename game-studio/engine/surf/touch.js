// How two buttons are pressed, and not only whether: tapped or held, once or twice, together or one after the other. Whoever moves something asks this once a step.
//
//   const H = createTouch();   H.step(dt, a, b)  -> H
//   H.a, H.b: { down (held now), for (seconds held; after it is let go, how long it was held), since (seconds since it went down), up (seconds since it was let go),
//               hit (went down just now), let (let go just now), tap (let go just now after no longer than TAP), twice (went down just now, no longer than TWICE after it went down before) }
//   H.both: seconds the two have been held, if they went down as good as together; 0 otherwise
export const TAP = 0.2, TWICE = 0.38, AS_ONE = 0.16;
const button = () => ({ down: false, for: 0, since: 99, up: 99, last: 99, hit: false, let: false, tap: false, twice: false });
export function createTouch() {
  const H = { a: button(), b: button(), both: 0 }; let one = false;
  const press = (K, on, dt) => { K.hit = on && !K.down; K.let = !on && K.down; K.since += dt; K.up += dt; K.twice = false; if (K.hit) { K.twice = K.since <= TWICE; K.since = 0; K.for = 0; } else if (on) K.for += dt; if (K.let) K.up = 0; K.tap = K.let && K.for <= TAP; K.down = on; };
  H.step = (dt, a, b) => { press(H.a, !!a, dt); press(H.b, !!b, dt); if (!H.a.down || !H.b.down) { one = false; H.both = 0; } else { if (H.a.hit || H.b.hit) one = Math.abs(H.a.since - H.b.since) <= AS_ONE; H.both = one ? H.both + dt : 0; } return H; };
  return H;
}

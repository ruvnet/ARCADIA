// Finding the way on foot, over hills, round houses and across bridges. The land is looked at once, a little in each step: for every square of it, how high one
// stands there, whether there is room to stand, and to which of its eight neighbours one can go on from it. For every place somebody may want to go to, the way there
// is then worked out from all squares at once (Dijkstra's flood from the goal outwards), so any number of people find the same place for nothing more.
//
//   const W = createWays({ P, terrain, size, things: () => [...], road: (x, z) => bool });      things: what stands there, { pos, size, yaw }; road: where it is trodden, which people like better
//   W.step(much)              some of the work that is left (much: pieces of about a hundredth of a millisecond).      W.look(): the land, now, and the ways later. W.finish(): all of it, now. For checks
//   W.same(x, z, X, Z)        can one walk from the one to the other at all? (known as soon as the land has been looked at)
//   W.want(key, x, z, r, soon)   somebody will want to go there (anywhere within r of it will do; soon: before the others).      W.soon(key): now they do.      W.has(key) -> is the way worked out
//   W.next(key, x, z, out)    out: [dx, dz, metres still to go], the way to walk from here; null when there is none (yet)
//   W.far(key, x, z)          about how far it is to walk from there to the place, in metres (a trodden one counts as 0.6 of one), or Infinity      W.spot(x, z, r) -> [x, z] the nearest point one can stand on, or null
//   W.changed(pos, size)      something came there, or went (a bridge, a house): the land about it is looked at again, and then the ways
export const NOWHERE = 65535;
const DX = [1, 1, 0, -1, -1, -1, 0, 1], DZ = [0, 1, 1, 1, 0, -1, -1, -1], LONG = [5, 7, 5, 7, 5, 7, 5, 7], ROAD = 3, OPEN = 5, TIGHT = 8, RINGS = 128;

// Where a thing stands on the ground, as { pos, size, yaw }: as a whole, or (a wood, a house) each part of what the physics knows of it by itself. t: { pos, size, yaw, scale, collider }
export function feet(t) {
  const parts = t.collider?.type === 'multi' ? t.collider.parts : null; if (!parts || !parts.length) return [{ pos: t.pos, size: t.size, yaw: t.yaw || 0 }];
  const k = t.scale || 1, c = Math.cos(t.yaw || 0), s = Math.sin(t.yaw || 0), out = [], wide = Math.max(t.size[0], t.size[2]) > 16;      // (wide: a wood, whose trees stand as high as the land does there)
  for (const p of parts) { const o = p.center || [0, 0, 0], h = p.half || (p.radius != null ? [p.radius, p.halfHeight ?? p.radius, p.radius] : null); if (!h) return [{ pos: t.pos, size: t.size, yaw: t.yaw || 0 }]; if (!wide && (o[1] - h[1]) * k > 2.3) continue; out.push({ pos: [t.pos[0] + (o[0] * c + o[2] * s) * k, t.pos[1], t.pos[2] + (o[2] * c - o[0] * s) * k], size: [h[0] * 2 * k, h[1] * 2 * k, h[2] * 2 * k], yaw: t.yaw || 0 }); }      // (what begins above a head is no wall)
  return out;
}

export function createWays(o) {
  const { P, terrain: T } = o, size = Math.min(o.size || 240, 960), C = size <= 170 ? 1 : Math.max(1.5, size / 400), n = Math.ceil(size / C), N = n * n, half = n * C / 2;
  const high = new Float32Array(N), cost = new Uint8Array(N), made = new Uint8Array(N), link = new Uint8Array(N), part = new Uint16Array(N), about = new Uint8Array(N), rails = new Uint8Array(N), goals = new Map(), jobs = [];      // made: one stands there on something built, not on the ground; about: something is built there or beside it; rails: between it and its next square on four sides, asked (low four bits) and in the way (high four)
  let tick = 0; const W = { cell: C, n, ready: false, work: 0 }, ix = (v) => Math.floor((v + half) / C), mid = (i) => (i + 0.5) * C - half, inside = (i, j) => i >= 0 && j >= 0 && i < n && j < n, at = (x, z) => { const i = ix(x), j = ix(z); return inside(i, j) ? i + j * n : -1; };
  const ground = (x, z) => (T ? T.heightAt(x, z) : 0), down = (x, y, z, far) => P.ray([x, y, z], [0, -1, 0], far, null, true, false), LIFT = 0.36;      // (LIFT: the highest step somebody walks up)

  // how it is to stand in one square. built: something stands about here, so the physics is asked; else the ground says it all
  function look(k, built) {
    const x = mid(k % n), z = mid((k / n) | 0), g = ground(x, z); high[k] = g; made[k] = 0; cost[k] = T?.water != null && g < T.water - 0.35 ? 0 : o.road?.(x, z) ? ROAD : OPEN; if (!built) return;
    if (cost[k] && P.room(x, g + 0.05, z, 0.3, 1.6)) { const low = down(x, g + 1.5, z, 1.5); if (low && low.point[1] > g + 0.02) { high[k] = low.point[1]; made[k] = 1; } return; }      // (what is no higher than a step is stepped on)
    // not on the ground: on what is built there, the lowest of it that one can stand on (a deck over water, a step; the bed of the water itself lies a little higher or lower to the physics than to the land; what is only a roof is let go of in sort)
    const hit = down(x, g + 12, z, 14); let y = hit ? hit.point[1] : g, on = null; for (let t = 0; t < 4 && y > g + 0.3; t++) { if (P.room(x, y + 0.05, z, 0.3, 1.6)) on = y; const under = down(x, y - 0.35, z, y - g + 1); if (!under || under.point[1] >= y - 0.36) break; y = under.point[1]; }
    if (on != null) { high[k] = on; made[k] = 1; cost[k] = OPEN; } else cost[k] = 0;
  }
  // does a rail, a low wall or a fallen beam stand between a square and the next one, higher than a step? (what is thinner than a square is seen from neither of them)
  function barred(a, d) {
    if (d > 3) { a += DX[d] + DZ[d] * n; d -= 4; } if (rails[a] & 1 << d) return (rails[a] & 16 << d) !== 0; const b = a + DX[d] + DZ[d] * n, l = d & 1 ? C * 1.4142 : C, y = Math.max(high[a], high[b]) + LIFT + 0.03, k = l / C, hit = P.ray([mid(a % n), y, mid((a / n) | 0)], [DX[d] / k, 0, DZ[d] / k], l, null, true, false), is = !!hit && hit.normal[1] < 0.5; rails[a] |= 1 << d | (is ? 16 << d : 0); return is; }
  // can one go from square a to its neighbour in direction d?
  function linked(a, d) {
    const i = a % n + DX[d], j = ((a / n) | 0) + DZ[d]; if (!inside(i, j)) return false; const b = i + j * n; if (!cost[a] || !cost[b]) return false;
    if (d & 1 && (!cost[a + DX[d]] || !cost[a + DZ[d] * n])) return false;      // (no corner is cut)
    if ((about[a] || about[b]) && barred(a, d)) return false;
    const rise = high[b] - high[a], l = d & 1 ? C * 1.414 : C; if (!made[a] && !made[b]) return Math.abs(rise) <= 0.85 * l; if (Math.abs(rise) <= LIFT) return true; if (Math.abs(rise) > 0.95 * l) return false;
    let y = high[a]; for (let q = 1; q <= 6; q++) { const t = q / 6, x = mid(a % n) + DX[d] * C * t, z = mid((a / n) | 0) + DZ[d] * C * t, hit = down(x, Math.max(y, high[b]) + 1, z, 4), to = hit ? hit.point[1] : ground(x, z); if (Math.abs(to - y) > LIFT) return false; y = to; } return true;
  }
  const join = (k) => { let m = 0; for (let d = 0; d < 8; d++) if (linked(k, d)) m |= 1 << d; link[k] = m; if (cost[k] === OPEN && m !== 255) cost[k] = TIGHT; };      // (beside a wall one walks if one must)
  // a hillside too steep to stand on is no way, and a steep one is gone up only if one must (whoever walks slides back from about forty degrees)
  const steep = (k) => { if (made[k] || !cost[k]) return; const i = k % n, j = (k / n) | 0, a = i > 0 ? k - 1 : k, b = i < n - 1 ? k + 1 : k, c = j > 0 ? k - n : k, d = j < n - 1 ? k + n : k, s = Math.hypot((high[b] - high[a]) / (b - a || 1), (high[d] - high[c]) / ((d - c) / n || 1)) / C; if (s > 0.8 && !made[a] && !made[b] && !made[c] && !made[d]) cost[k] = 0; else if (s > 0.5 && cost[k] === OPEN) cost[k] = TIGHT; };
  // the squares a thing stands in
  const under = (t, more = 0.6) => { const w = t.size[0] / 2 + more, d = t.size[2] / 2 + more, c = Math.cos(t.yaw || 0), s = Math.sin(t.yaw || 0), r = Math.hypot(w, d), out = []; for (let j = Math.max(0, ix(t.pos[2] - r)); j <= Math.min(n - 1, ix(t.pos[2] + r)); j++) for (let i = Math.max(0, ix(t.pos[0] - r)); i <= Math.min(n - 1, ix(t.pos[0] + r)); i++) { const x = mid(i) - t.pos[0], z = mid(j) - t.pos[2]; if (Math.abs(x * c - z * s) <= w + C / 2 && Math.abs(x * s + z * c) <= d + C / 2) out.push(i + j * n); } return out; };

  function* survey() {
    for (const t of o.things?.() || []) for (const k of under(t)) about[k] = 1;
    for (let k = 0; k < N; k++) { look(k, about[k] === 1); if (about[k] ? k % 2 === 0 : k % 6 === 0) yield; }
    for (let k = 0; k < N; k++) { steep(k); if (k % 64 === 0) yield; } for (let k = 0; k < N; k++) { join(k); if (k % 24 === 0) yield; }
    yield* sort(); W.ready = true;
  }
  // which part of the land each square belongs to: two squares are of one part when one can walk from the one to the other. A part with no ground in it is a roof: nobody goes there
  function* sort() { part.fill(0); const next = new Int32Array(N); let n_ = 0, work = 0; for (let k = 0; k < N; k++) { if (!cost[k] || part[k] || !link[k]) continue; if (n_ < 65535) n_++; let a = 0, b = 0, up = true; next[b++] = k; part[k] = n_; while (a < b) { const q = next[a++], m = link[q]; if (!made[q]) up = false; for (let d = 0; d < 8; d++) if (m & 1 << d) { const r = q + DX[d] + DZ[d] * n; if (!part[r]) { part[r] = n_; next[b++] = r; } } if (++work % 96 === 0) yield; } if (up) for (let q = 0; q < b; q++) { cost[next[q]] = 0; link[next[q]] = 0; part[next[q]] = 0; } } }
  function* again(list) {
    const seen = new Set(), rim = new Set(); for (const k of list) { about[k] = 1; look(k, true); seen.add(k); yield; } for (const k of seen) { rim.add(k); for (let d = 0; d < 8; d++) { const i = k % n + DX[d], j = ((k / n) | 0) + DZ[d]; if (inside(i, j)) rim.add(i + j * n); } }
    for (const k of rim) rails[k] = 0; for (const k of seen) steep(k); let q = 0; for (const k of rim) { join(k); if (++q % 8 === 0) yield; } yield* sort(); for (const G of [...goals.values()].sort((a, b) => b.asked - a.asked)) if (G.dist) flood(G);      // (those that somebody is on the way to first)
  }
  // from the goal outwards, square by square, the cheapest first (Dial's buckets: every step costs a small whole number)
  function* spread(G) {
    while (!W.ready) yield;
    const dist = new Uint16Array(N).fill(NOWHERE), rings = Array.from({ length: RINGS }, () => []); let left = 0, first = 0;
    const r = Math.max(C * 0.8, G.r); for (let j = ix(G.z - r); j <= ix(G.z + r); j++) for (let i = ix(G.x - r); i <= ix(G.x + r); i++) if (inside(i, j) && cost[i + j * n] && Math.hypot(mid(i) - G.x, mid(j) - G.z) <= r + C * 0.5) { dist[i + j * n] = 0; rings[0].push(i + j * n); left++; }
    if (!left) { const p = W.spot(G.x, G.z, 9); if (p) { const k = at(p[0], p[1]); dist[k] = 0; rings[0].push(k); left = 1; } }
    for (let q = 0; left > 0; q = (q + 1) % RINGS, first++) { const ring = rings[q]; while (ring.length) { const a = ring.pop(), da = dist[a]; left--; if (da % RINGS !== q || da > first) continue; const m = link[a]; if (++W.work % 48 === 0) yield;
      for (let d = 0; d < 8; d++) { if (!(m & 1 << d)) continue; const b = a + DX[d] + DZ[d] * n, to = da + LONG[d] * (cost[a] + cost[b]) / 2 | 0; if (to < dist[b] && to < NOWHERE) { dist[b] = to; rings[to % RINGS].push(b); left++; } } } }
    G.dist = dist; G.coming = false;
  }
  const flood = (G, soon) => { if (G.coming) { const i = jobs.findIndex((q) => q.for === G); if (i >= 0) jobs.splice(i, 1); } G.coming = true; const job = spread(G); job.for = G; if (soon) jobs.splice(land(), 0, job); else jobs.push(job); };
  const land = () => { let i = 0; while (i < jobs.length && !jobs[i].for) i++; return i; };      // (the land itself is always looked at before any way over it)
  jobs.push(survey());

  W.step = (much = 8) => { while (much-- > 0 && jobs.length) if (jobs[0].next().done) jobs.shift(); return jobs.length; };
  W.look = () => { while (!W.ready && jobs.length) if (jobs[0].next().done) jobs.shift(); return W; };
  W.finish = () => { while (jobs.length) W.step(4096); return W; };
  W.busy = () => jobs.length; W.queue = () => jobs.map((q) => q.for?.key ?? 'the land');
  W.want = (key, x, z, r = 1, soon = false) => { const G = goals.get(key); if (G && Math.hypot(G.x - x, G.z - z) < C * 0.5 && G.r === r) return; const H = { key, x, z, r, dist: G && Math.hypot(G.x - x, G.z - z) < 9 ? G.dist : null, asked: G?.asked || 0, coming: false }; if (G?.coming) { const i = jobs.findIndex((q) => q.for === G); if (i >= 0) jobs.splice(i, 1); } goals.set(key, H); flood(H, soon); };      // (one that moves: the old way does until the new one is worked out)
  W.soon = (key) => { const G = goals.get(key), i = G?.coming ? jobs.findIndex((q) => q.for === G) : -1; if (i > 0) { const [job] = jobs.splice(i, 1); jobs.splice(land(), 0, job); } };
  W.drop = (key) => { const G = goals.get(key); if (!G) return; goals.delete(key); const i = jobs.findIndex((q) => q.for === G); if (i >= 0) jobs.splice(i, 1); };
  W.has = (key) => !!goals.get(key)?.dist;
  W.changed = (pos, sz, yaw = 0) => { if (!W.ready) return; jobs.splice(land(), 0, again(under({ pos, size: sz, yaw }, 1.2))); };
  W.spot = (x, z, r = 4) => { let best = null, bd = r; for (let j = ix(z - r); j <= ix(z + r); j++) for (let i = ix(x - r); i <= ix(x + r); i++) { if (!inside(i, j) || !cost[i + j * n]) continue; const d = Math.hypot(mid(i) - x, mid(j) - z); if (d < bd && link[i + j * n]) { bd = d; best = i + j * n; } } return best == null ? null : bd < C * 0.71 && cost[at(x, z)] ? [x, z] : [mid(best % n), mid((best / n) | 0)]; };
  W.high = (x, z) => { const k = at(x, z); return k < 0 ? ground(x, z) : made[k] ? high[k] : ground(x, z); };
  W.open = (x, z) => { const k = at(x, z); return k >= 0 && cost[k] > 0 && link[k] > 0; };
  // the square somebody is in; pressed against a wall they may be in one where nobody can stand: then the best one next to it
  const here = (D, x, z) => { let k = at(x, z); if (k < 0) return -1; if (D[k] < NOWHERE) return k; let best = -1, bd = 1e9; for (let r = 1; r <= 3 && best < 0; r++) for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) { const a = k % n + i, b = ((k / n) | 0) + j; if (!inside(a, b)) continue; const q = a + b * n; if (D[q] === NOWHERE) continue; const d = D[q] + Math.hypot(mid(a) - x, mid(b) - z) * 24; if (d < bd) { bd = d; best = q; } } return best; };
  const near = (x, z) => { const k = at(x, z); if (k >= 0 && part[k]) return part[k]; const p = W.spot(x, z, 6); return p ? part[at(p[0], p[1])] : 0; };
  W.same = (x, z, X, Z) => { const a = near(x, z); return a > 0 && a === near(X, Z); };
  // can one walk in a straight line from this very place to the middle of square k? (from where one stands, not from the middle of the square one is in: near a corner that is another line)
  const straight = (x, z, k) => { const tx = mid(k % n) - x, tz = mid((k / n) | 0) - z, m = Math.max(1, Math.ceil(Math.hypot(tx, tz) / (C * 0.3))); let was = at(x, z), tight = cost[was] > OPEN || cost[k] > OPEN; for (let q = 1; q <= m; q++) { const p = at(x + tx * q / m, z + tz * q / m); if (p === was) continue; if (p < 0 || !cost[p]) return false; const dx = p % n - was % n, dz = ((p / n) | 0) - ((was / n) | 0); let d = 0; while (d < 8 && (DX[d] !== dx || DZ[d] !== dz)) d++; if (d === 8 || !(link[was] & 1 << d) || (!tight && cost[p] > OPEN)) return false; was = p; } return true; };
  W.far = (key, x, z) => { const D = goals.get(key)?.dist; if (!D) return Infinity; const k = here(D, x, z); return k < 0 || D[k] === NOWHERE ? Infinity : D[k] / (LONG[0] * OPEN) * C; };
  W.next = (key, x, z, out = [0, 0, 0]) => {
    const G = goals.get(key), D = G?.dist; if (G) G.asked = ++tick; if (!D) return null; let k = here(D, x, z); if (k < 0) return null; const start = k, off = k !== at(x, z), path = [];
    for (let s = 0; s < 7 && D[k] > 0; s++) { let best = -1, bd = D[k]; const m = link[k]; for (let d = 0; d < 8; d++) if (m & 1 << d) { const b = k + DX[d] + DZ[d] * n; if (D[b] < bd) { bd = D[b]; best = b; } } if (best < 0) break; k = best; path.push(k); }
    // as far along the way as one can walk in a straight line from here
    let to = off || !path.length ? start : -1; for (let i = path.length - 1; to < 0 && i >= 0; i--) if (straight(x, z, path[i])) to = path[i]; if (to < 0) to = Math.hypot(mid(start % n) - x, mid((start / n) | 0) - z) > C * 0.2 ? start : path[0];      // (with nothing in a straight line: to the middle of this square first)
    const near = D[to] === 0 && !off, tx = near ? G.x : mid(to % n), tz = near ? G.z : mid((to / n) | 0), dx = tx - x, dz = tz - z, l = Math.hypot(dx, dz); out[0] = l > 0.05 ? dx / l : 0; out[1] = l > 0.05 ? dz / l : 0; out[2] = near ? Math.hypot(G.x - x, G.z - z) : Math.max(l, D[start] / (LONG[0] * OPEN) * C); return out;
  };
  return W;
}

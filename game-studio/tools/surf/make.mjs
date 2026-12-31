// The table of breaking waves (engine/surf/waves-data.js), made again from nothing:   node tools/surf/make.mjs [--keep <folder>] [--look out.png]
//
// Three waves are worked out (breaker.c: about twenty seconds each on one core), one that crumbles, one that curls and one that is hollow: the same hump of water over a
// bed that rises slowly, faster and steeply. Of each the table keeps some moments (rows), from a low swell to the moment the lip lands, and at each moment the line of
// the surface as so many points (columns), always the same ones: the crest, the tip of the lip, the deepest place under it and the foot of the face each stay in a
// column of their own, so that whoever goes from one moment to the next, or from one wave to another, goes along the wave and not across it.
// What comes after the lip has landed is not in here: potential flow ends there, and engine/surf/table.js carries on with a shape of its own.
//
// Lengths in the table are in heights of the wave (its crest over still water, at the moment its front stands upright), times in roots of (height / g), and places go along
// with the wave at the speed it has at that moment. --keep: where the raw runs are kept, and found again. --look: a picture of what the table holds.
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { execFileSync } from 'node:child_process';
const here = import.meta.dirname, out = path.join(here, '../../engine/surf/waves-data.js'), arg = (k) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : null; }, dir = arg('keep') || fs.mkdtempSync(path.join(os.tmpdir(), 'surf-')); fs.mkdirSync(dir, { recursive: true });
// height and shelf against the deep part, slope of the bed, nodes, how round the bed's corners are, -, length of the shelf, where to look closely
const RUNS = { crumbling: [0.25, 0.2, 0.0125, 512, 0.5, 0, 14, 46, 1.6, 12], curling: [0.35, 0.3, 0.0333, 512, 0.5, 0, 14, 20, 1.6, 12], hollow: [0.5, 0.22, 0.125, 512, 0.5, 0, 14, 7, 1.6, 12] }, NODES = { crumbling: '0.006', curling: '0.008', hollow: '0.008' };
export const COLS = 112, BEFORE = [-48, -5, 0], ROWS = [12, 10, 18];      // (the rows: 12 from -48 to -5, 10 more to 0, 18 more to the landing)
const AT = { crest: 30, tip: 54, deep: 78, foot: 97 };      // which column each of them is in
const back = (tau) => lerp(-15, -9.5, sm(-12, -1, tau)), front = (tau) => lerp(13, 6.5, sm(-9, -1.5, tau));      // (how much of the wave is kept behind the crest and before it: a swell is wide, what stands up is short)

function run(name) {
  const file = path.join(dir, name + '.bin'); if (!fs.existsSync(file)) { const exe = path.join(dir, 'breaker'); if (!fs.existsSync(exe)) execFileSync('cc', ['-O3', '-march=native', '-ffast-math', '-fno-finite-math-only', '-o', exe, path.join(here, 'breaker.c'), '-lm']); const r = RUNS[name].map(String); execFileSync(exe, [file, ...r], { stdio: 'inherit', env: { ...process.env, FINE: NODES[name], COARSE: name === 'crumbling' ? '0.7' : name === 'curling' ? '0.6' : '0.5', TURN: '0.14' } }); }
  const b = fs.readFileSync(file), N = b.readInt32LE(4), frames = []; for (let o = 8; o + 16 + N * 40 <= b.length; o += 16 + N * 40) { const t = b.readDoubleLE(o), P = new Float64Array(b.buffer.slice(b.byteOffset + o + 16, b.byteOffset + o + 16 + N * 40)); if (P.every(Number.isFinite)) frames.push({ t, P }); }
  return { N, frames };
}
const lerp = (a, b, t) => a + (b - a) * t, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), sm = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

// one wave, in its own measures: { land, speed, rows: [{ tau, line: [[x, y, rest, u, v], ...] }] }
function measured(name) {
  const { N, frames } = run(name), over = frames.findIndex((f) => { for (let i = 0; i + 1 < N; i++) if (f.P[i * 5 + 5] < f.P[i * 5]) return true; return false; }), up = frames[over], crest = (f) => { let k = 0; for (let i = 0; i < N; i++) if (f.P[i * 5 + 1] > f.P[k * 5 + 1]) k = i; const x = f.P, a = x[k * 5 - 4], b = x[k * 5 + 1], c = x[k * 5 + 6], d = (a - c) / (2 * (a - 2 * b + c)); return [d < 0 ? lerp(x[k * 5], x[k * 5 - 5], -d) : lerp(x[k * 5], x[k * 5 + 5], d), b - (a - c) * d / 4]; };
  const [xb, H] = crest(up), T = Math.sqrt(H), early = frames.filter((f) => f.t > up.t - 2.2 * T && f.t <= up.t + 0.5 * T), a = crest(early[0]), z = crest(early[early.length - 1]), speed = (z[0] - a[0]) / (early[early.length - 1].t - early[0].t) / T;
  // the lip has landed when it touches; where the sum gave out a moment before, it falls the rest of the way as a stone does
  const last = frames[frames.length - 1]; let tl = last.t; const tipOf = (P) => { let k = 0; for (let i = 0; i + 1 < N; i++) if (P[i * 5 + 5] < P[i * 5]) { k = i; break; } let best = k, bend = 0; for (let i = k; i < k + 60; i++) { const p = P.subarray(i * 5 - 5, i * 5 + 10), t = Math.abs(Math.atan2((p[5] - p[0]) * (p[11] - p[6]) - (p[6] - p[1]) * (p[10] - p[5]), (p[5] - p[0]) * (p[10] - p[5]) + (p[6] - p[1]) * (p[11] - p[6]))) / Math.hypot(p[10] - p[0], p[11] - p[1]); if (t > bend) { bend = t; best = i; } } return best; };
  const gap = (f, dt) => { const P = f.P, k = tipOf(P), x = P[k * 5] + P[k * 5 + 2] * dt, y = P[k * 5 + 1] + P[k * 5 + 3] * dt - dt * dt / 2; let g = 9; for (let i = k + 20; i + 1 < N; i++) { const x0 = P[i * 5] + P[i * 5 + 2] * dt, x1 = P[i * 5 + 5] + P[i * 5 + 7] * dt; if (x0 <= x && x1 > x && P[i * 5 + 5] > P[i * 5]) g = y - lerp(P[i * 5 + 1] + P[i * 5 + 3] * dt, P[i * 5 + 6] + P[i * 5 + 8] * dt, (x - x0) / (x1 - x0)); } return g; };
  for (let dt = 0; dt < 1; dt += 0.004) if (gap(last, dt) < 0.004) { tl = last.t + dt; break; }
  const land = (tl - up.t) / T, c0 = crest(frames[0]), c1 = crest(frames[6]), first = (c1[0] - c0[0]) / (frames[6].t - frames[0].t);
  // the line at a moment: the nearest one that was kept, moved on by how its water goes. Before the first of them the hump came in as it is
  const lineAt = (tau) => {
    const t = up.t + tau * T, t0 = frames[0].t + 0.6; let f = frames[0], dt = 0, shift = 0; if (t < t0) { f = frames[Math.min(6, frames.length - 1)]; shift = first * (t - f.t); } else { f = frames.reduce((q, g) => (Math.abs(g.t - t) < Math.abs(q.t - t) ? g : q)); dt = t - f.t; } const P = f.P, L = [], fall = dt > 0.05 ? 1 : 0;
    for (let i = 0; i < N; i++) { const p = P.subarray(i * 5, i * 5 + 5), free = fall ? sm(0.35, 0.55, p[2] / (speed * T) - 0.75) : 0, x = p[0] + p[2] * dt + shift, y = p[1] + p[3] * dt - free * dt * dt / 2; L.push([(x - xb) / H - speed * tau, y / H, (p[4] + shift - xb) / H - speed * tau, p[2] / T, (p[3] - free * dt) / T]); }
    return L; };
  console.log(`${name}: height ${H.toFixed(3)} of the deep part, speed ${speed.toFixed(2)}, the lip in the air for ${land.toFixed(2)}`);
  return { land, speed, lineAt };
}

// ---- points along a line of points, by the length along it
const along = (L) => { const s = [0]; for (let i = 1; i < L.length; i++) s.push(s[i - 1] + Math.hypot(L[i][0] - L[i - 1][0], L[i][1] - L[i - 1][1])); return s; };
const pick = (L, s, at) => { let lo = 0, hi = s.length - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (s[m] <= at) lo = m; else hi = m; } const u = clamp((at - s[lo]) / (s[hi] - s[lo] || 1), 0, 1), i = lo, p0 = L[Math.max(0, i - 1)], p1 = L[i], p2 = L[Math.min(L.length - 1, i + 1)], p3 = L[Math.min(L.length - 1, i + 2)], h = s[hi] - s[lo] || 1, h0 = i ? s[i] - s[i - 1] : h, h2 = i + 2 < s.length ? s[i + 2] - s[i + 1] : h;
  return p1.map((v, k) => { const m1 = ((p1[k] - p0[k]) / (h0 || 1) * h + (p2[k] - p1[k]) / h * h0) / (h + h0) * h, m2 = ((p2[k] - p1[k]) / h * h2 + (p3[k] - p2[k]) / (h2 || 1) * h) / (h + h2) * h, u2 = u * u, u3 = u2 * u; return (2 * u3 - 3 * u2 + 1) * v + (u3 - 2 * u2 + u) * m1 + (3 * u2 - 2 * u3) * p2[k] + (u3 - u2) * m2; }); };

function tableOf(name) {
  const M = measured(name), taus = []; ROWS.forEach((n, k) => { const a = BEFORE[k], b = k < 2 ? BEFORE[k + 1] : M.land; for (let i = 0; i < n; i++) taus.push(lerp(a, b, k < 2 ? i / n : i / (n - 1))); });
  // where along each line the crest, the tip, the deepest place and the foot are
  const rows = taus.map((tau) => { let L = M.lineAt(tau), top = L[0]; for (const p of L) if (p[1] > top[1]) top = p; const off = top[0] * (1 - sm(-4.5, -0.3, tau)); L = L.map((p) => [p[0] - off, p[1], p[2] - off, p[3], p[4]]).filter((p) => p[0] > back(tau) - 1 && p[0] < front(tau) + 1); const s = along(L); let ic = 0; for (let i = 0; i < L.length; i++) if (L[i][1] > L[ic][1]) ic = i;
    let turn = -1; for (let i = ic; i + 1 < L.length; i++) if (L[i + 1][0] < L[i][0]) { turn = i; break; } let it, id, steep = ic, most = 0; for (let i = ic; i + 1 < L.length; i++) { const g = Math.atan2(L[i][1] - L[i + 1][1], L[i + 1][0] - L[i][0]); if (g > most && L[i][1] > 0.15) { most = g; steep = i; } }
    if (turn < 0) it = id = steep; else { let bend = 0; it = turn; for (let i = turn; i < L.length - 1 && s[i] - s[turn] < 1.4; i++) { const p = L[i - 1], q = L[i], r = L[i + 1], a = Math.abs(Math.atan2((q[0] - p[0]) * (r[1] - q[1]) - (q[1] - p[1]) * (r[0] - q[0]), (q[0] - p[0]) * (r[0] - q[0]) + (q[1] - p[1]) * (r[1] - q[1]))) / Math.max(1e-6, s[i + 1] - s[i - 1]); if (a > bend) { bend = a; it = i; } } id = it; for (let i = it; i + 1 < L.length; i++) if (L[i + 1][0] > L[i][0]) { id = i; break; } }
    let jf = id; const low = Math.min(0.09, L[ic][1] * 0.12); while (jf + 1 < L.length && L[jf][1] > low) jf++; return { tau, L, s, sc: s[ic], st: s[it], sd: s[id], sf: s[jf], turned: turn >= 0 }; });
  for (const r of rows) { const f = r.sf - r.sc; if (!r.turned) { r.st = Math.min(r.st, r.sc + f * 0.55); r.sd = r.st; } const least = 0.22 * f; r.sd = Math.max(r.sd, r.st + (r.turned ? 0 : least)); if (r.turned) { const w = sm(0, 0.7, r.tau); r.sd = lerp(Math.max(r.sd, r.st + least), r.sd, w); } }
  // (evened out from moment to moment, so that a column does not jump along the line)
  for (const k of ['sc', 'st', 'sd', 'sf']) { const rel = (r) => (k === 'sc' ? pick(r.L, r.s, r.sc)[0] : r[k] - r.sc); void rel; const v = rows.map((r) => (r[k] - r.sc)); if (k !== 'sc') { const w = v.map((q, i) => { let a = 0, n = 0; for (let j = -2; j <= 2; j++) { const x = v[i + j]; if (x === undefined) continue; const g = Math.exp(-j * j / 1.6) * (rows[i].turned === rows[i + j].turned || Math.abs(j) < 2 ? 1 : 0.4); a += x * g; n += g; } return i > rows.length - 4 ? q : a / n; }); rows.forEach((r, i) => { r['_' + k] = w[i]; }); } }
  for (const r of rows) { r.st = r.sc + r._st; r.sd = Math.max(r.sc + r._sd, r.st + 0.02); r.sf = Math.max(r.sc + r._sf, r.sd + 0.05); }
  return { name, land: M.land, speed: M.speed, rows: rows.map((r) => { const { L, s } = r, sAt = (x, from, to) => { let i = from; while (i < to && L[i][0] < x) i++; const u = (x - L[i - 1][0]) / (L[i][0] - L[i - 1][0]); return lerp(s[i - 1], s[i], u); }, s0 = sAt(Math.max(back(r.tau), L[0][0] + 0.02), 1, L.length - 1), endFrom = s.findIndex((v) => v >= r.sf), s1 = sAt(Math.min(front(r.tau), L[L.length - 1][0] - 0.02), Math.max(1, endFrom), L.length - 1), at = new Array(COLS);
    // closer together towards the crest, and round the tip of the lip
    const seg = (c0, c1, a, b, how) => { for (let c = c0; c <= c1; c++) { const t = (c - c0) / (c1 - c0); at[c] = lerp(a, b, how(t)); } }, ease = (p) => (t) => 1 - Math.pow(1 - t, p), both = (k) => (t) => t - k * Math.sin(2 * Math.PI * t) / (2 * Math.PI);
    seg(0, AT.crest, s0, r.sc, ease(1.9)); seg(AT.crest, AT.tip, r.sc, r.st, ease(1.5)); seg(AT.tip, AT.deep, r.st, r.sd, (t) => Math.pow(t, 1.5)); seg(AT.deep, AT.foot, r.sd, r.sf, both(-0.0)); seg(AT.foot, COLS - 1, r.sf, s1, (t) => 0.55 * t + 0.45 * t * t);
    return { tau: r.tau, line: at.map((v) => pick(L, s, v)) }; }) };
}

// ---- made fit to be laid into a sea: before it breaks a wave comes in a straight line, at the speed it breaks at (so the line of its crest is what a table goes along); a swell is lower
// than the wave it becomes; and at both ends the line runs out into still water, in height and in slope, and into the place where the water lay at rest. (rest: where each speck lay before
// the wave came. Behind the crest it is brought back to where the speck lies now: a wave carries water along with it a little, and the sea it leaves behind knows nothing of that.)
function fitted(T) {
  for (const { tau, line: L } of T.rows) {
    const low = L[AT.crest][1], grow = tau < -4 ? lerp(0.6, 1, sm(-44, -4, tau)) / Math.max(low, lerp(0.6, 0.86, sm(-14, -4, tau))) : 1, up = lerp(1, Math.min(1, grow), sm(-4, -6, tau)) * sm(-48, -38, tau);
    const a = L[0][0], z = L[COLS - 1][0], drift = L[AT.crest][0] - L[AT.crest][2], x0 = L[AT.crest][0];
    L.forEach((p, i) => { if (i < AT.crest) { const t = (p[0] - a) / (x0 - a); p[2] = p[0] - drift * sm(0, 1, t); } const w = sm(a, a + 5.5, p[0]) * sm(z, z - 3.5, p[0]), d = p[0] - p[2]; p[1] *= w * up; p[3] *= w * up; p[4] *= w * up; p[2] = p[0] - d * w * up; });
  }
}

// ---- how thick the water is behind each point, and how much of the sky it sees (both across the wave only)
function shade(rows) {
  for (const { line: L } of rows) { const n = L.length, normal = L.map((p, i) => { const a = L[Math.max(0, i - 1)], b = L[Math.min(n - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [-(b[1] - a[1]) / l, (b[0] - a[0]) / l]; });
    const ray = (p, i, d) => { let near = 1e9; for (let j = 0; j + 1 < n; j++) { if (Math.abs(j - i) < 2 || j + 1 === i) continue; const a = L[j], b = L[j + 1], ex = b[0] - a[0], ey = b[1] - a[1], q = d[0] * ey - d[1] * ex; if (Math.abs(q) < 1e-9) continue; const wx = a[0] - p[0], wy = a[1] - p[1], t = (wx * ey - wy * ex) / q, u = (wx * d[1] - wy * d[0]) / q; if (t > 1e-3 && u >= 0 && u <= 1 && t < near) near = t; } return near; };
    L.forEach((p, i) => { const N = normal[i]; let thick = 0, w = 0; for (const a of [-0.5, -0.25, 0, 0.25, 0.5]) { const c = Math.cos(a), s = Math.sin(a), d = [-(N[0] * c - N[1] * s), -(N[1] * c + N[0] * s)], bed = d[1] < -0.02 ? (p[1] + 1.1) / -d[1] : 9, t = Math.min(ray(p, i, d), bed, 4), k = 1 - Math.abs(a) * 0.8; thick += t * k; w += k; }
      let open = 0, all = 0; for (let k = 0; k < 24; k++) { const a = (k + 0.5) / 24 * Math.PI, d = [Math.cos(a), Math.sin(a)], c = d[0] * N[0] + d[1] * N[1]; const lit = Math.max(0, c) + 0.15 * Math.max(0, d[1]); all += lit; if (c > 0 && lit > 0 && ray(p, i, d) > 40) open += lit; } p[5] = thick / w; p[6] = all ? open / all : 0; }); }
  // (evened out a little along the line and from moment to moment)
  const S = rows.map((r) => r.line.map((p) => [p[5], p[6]])); rows.forEach((r, q) => r.line.forEach((p, i) => { for (let k = 0; k < 2; k++) { let a = 0, n = 0; for (let dq = -1; dq <= 1; dq++) for (let di = -2; di <= 2; di++) { const v = S[q + dq]?.[i + di]; if (!v) continue; const g = Math.exp(-(dq * dq + di * di * 0.5)); a += v[k] * g; n += g; } p[5 + k] = a / n; } }));
}

const tables = Object.keys(RUNS).map(tableOf); for (const T of tables) { fitted(T); shade(T.rows); }
// ---- packed: places in 2000ths of a height (two bytes), speeds in 40ths, thickness and openness in 255ths, as one text
const per = 10, n = ROWS.reduce((a, b) => a + b, 0), bytes = new Uint8Array(tables.length * n * COLS * per), view = new DataView(bytes.buffer), byte = (v) => clamp(Math.round(v), 0, 255), i16 = (v) => clamp(Math.round(v), -32767, 32767), i8 = (v) => clamp(Math.round(v), -127, 127); let o = 0;
for (const T of tables) for (const r of T.rows) { const L = r.line; for (const k of [0, 1, 2]) L.forEach((p, i) => { view.setInt16(o + (k * COLS + i) * 2, i16(p[k] * 2000), true); }); L.forEach((p, i) => { const q = o + COLS * 6 + i; view.setInt8(q, i8(p[3] * 40)); view.setInt8(q + COLS, i8(p[4] * 40)); bytes[q + COLS * 2] = byte(Math.sqrt(p[5] / 4) * 255); bytes[q + COLS * 3] = byte(p[6] * 255); }); o += COLS * per; }
const head = { cols: COLS, rows: ROWS, before: BEFORE, at: AT, waves: tables.map((T) => ({ name: T.name, land: +T.land.toFixed(4), speed: +T.speed.toFixed(4) })) };
if (!arg('dry')) { fs.mkdirSync(path.dirname(out), { recursive: true }); fs.writeFileSync(out, `// Written by tools/surf/make.mjs from what tools/surf/breaker.c works out: three waves on their way from a swell to the landing of the lip (engine/surf/table.js reads it).\nexport const HEAD = ${JSON.stringify(head)};\nexport const WAVES = '${Buffer.from(bytes).toString('base64')}';\n`); console.log(path.relative(process.cwd(), out), (fs.statSync(out).size / 1024).toFixed(0), 'KB'); }
if (arg('dump')) fs.writeFileSync(arg('dump'), JSON.stringify({ head, tables: tables.map((T) => ({ ...T, rows: T.rows.map((r) => ({ tau: r.tau, line: r.line.map((p) => p.map((v) => +v.toFixed(4))) })) })) }));
if (arg('look')) { const { profiles } = await import('./look.mjs'); profiles(arg('look')); console.log('drawn:', arg('look')); }      // (from the file that has just been written)

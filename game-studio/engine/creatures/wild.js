// Animals of field and wood: seventeen kinds with skeletons of their own, brought from the Kawabe game (ruvnet/kawabe: js/critter.js moves them, tools/critters/pack.mjs brought their bodies).
// They keep to a place, graze, look up when somebody comes, and are gone when somebody comes near; birds ride the wind or fly off. What farm and house keep is not shy. None can be hurt.
//
//   const W = createWild(E, 'deer', ctx, { count, range, size, seed, aloft })      ctx: as creatures/company.js has it      W.mind.list, W.step(dt), W.draw(), W.hide(), W.dispose()
import { createCritter } from './critter.js'; import { createHerd } from '../render/herd.js'; import { rng } from '../math.js'; import { patient } from '../net.js'; import { THREE } from '../render/lib.js'; import { createMind } from './wildmind.js'; import { WILD_DATA } from './wilddata.js';

// ---- their bodies: fetched once for each kind, when the first of it is asked for
const bodies = new Map(), S = 32767 / 2;
const gunzip = async (b) => new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
function bring(E, name, base) {
  let b = bodies.get(name); if (b) return b; const get = (f) => patient(base + 'assets/critters/' + f, { name: f }); b = (async () => {
    const d = WILD_DATA[name], [bin, pic] = await Promise.all([get(name + '.bin').then((r) => r.arrayBuffer()), get(name + '.webp')]), raw = await gunzip(bin), n = d.points, cut = n * 32, total = d.lods.reduce((p, q) => p + q, 0); if (raw.length !== cut + total * 2) throw new Error(`${name}: not the size it should be`);
    const i16 = new Int16Array(raw.buffer, 0, cut / 2), u16 = new Uint16Array(raw.buffer, 0, cut / 2), i8 = new Int8Array(raw.buffer, 0, cut), P = new Float32Array(n * 3), N = new Float32Array(n * 3), U = new Float32Array(n * 2), J = new Float32Array(n * 4), W = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) { for (let c = 0; c < 3; c++) { P[i * 3 + c] = i16[i * 16 + c] / S; N[i * 3 + c] = i8[i * 32 + 8 + c] / 127; } U[i * 2] = u16[i * 16 + 6] / 65535; U[i * 2 + 1] = u16[i * 16 + 7] / 65535; let sum = 0; for (let c = 0; c < 4; c++) { J[i * 4 + c] = raw[i * 32 + 16 + c]; sum += W[i * 4 + c] = raw[i * 32 + 20 + c] / 255; } if (sum > 0) for (let c = 0; c < 4; c++) W[i * 4 + c] /= sum; else W[i * 4] = 1; }
    const all = new Uint16Array(raw.slice(cut).buffer), lods = []; let at = 0; for (const m of d.lods) { lods.push(all.slice(at, at + m)); at += m; }
    const bmp = await createImageBitmap(pic, { colorSpaceConversion: 'none' }), T = new THREE.Texture(bmp); T.colorSpace = THREE.SRGBColorSpace; T.flipY = false; T.generateMipmaps = true; T.minFilter = THREE.LinearMipmapLinearFilter; T.anisotropy = 4; T.needsUpdate = true;
    const col = new Float32Array(n * 3).fill(1), bone = new Float32Array(n * 4); return { mesh: { position: P, normal: N, color: col, uv: U, bone, joints: J, shares: W, index: lods[0], tris: lods[0].length / 3 }, lods, picture: T, rig: d.rig, joints: Float32Array.from(d.joints), tall: d.tall };
  })(); b.catch(() => { bodies.delete(name); }); bodies.set(name, b); return b;
}

const BONES = 26;
export function createWild(E, kind, ctx, o = {}) {
  const mind = createMind(kind, ctx, o); if (!mind) return null; const K = mind.K, W = { mind, herds: [], ready: false }, crit = mind.list.map((c) => createCritter(o.seed * 3.1 + c.i * 17.7)), m = new Float32Array(16); let H = null, B = null, gone = false, clock = 0; m[15] = 1;
  bring(E, K.body || kind, o.base || '').then((b) => { if (gone) return; B = b; H = createHerd(E, { name: kind, mesh: b.mesh, lods: b.lods, bones: BONES, most: mind.list.length, rough: 0.85, picture: b.picture }); W.herds.push({ H, mine: mind.list }); if (K.tint) for (const c of mind.list) H.own(c.i, { tint: K.tint }); W.ready = true; E.wake?.(); }).catch((err) => console.error('could not bring the', kind, err));
  W.step = (dt) => { mind.step(dt); clock += dt; };
  W.draw = () => {
    if (!H) return; const dt = clock; clock = 0; H.next(); const M = H.M, eye = E.three.camera.matrixWorld.elements; let near = 1e9;
    for (const c of mind.list) {
      const k = c.k, sy = Math.sin(c.yaw) * k, cy = Math.cos(c.yaw) * k, d = Math.hypot(c.x - eye[12], c.y - eye[13], c.z - eye[14]); near = Math.min(near, d); m[0] = cy; m[1] = 0; m[2] = -sy; m[4] = 0; m[5] = k; m[6] = 0; m[8] = sy; m[9] = 0; m[10] = cy; m[12] = c.x; m[13] = c.y; m[14] = c.z;
      const C = crit[c.i], q = C.req; q.v = c.v; q.act = c.act; q.look = c.look; q.nod = 0; q.wag = c.wag; q.turn = c.turn; q.up = c.up; q.flap = c.flap; q.bank = c.bank; q.scale = k; q.dt = Math.min(0.1, dt); C.player.puppet.solve(q, B, m, { ground: ctx.ground, detail: K.bird || d > 30 ? 0 : 2 });
      const pal = C.player.puppet.pal; let w = c.i * BONES * 12;
      for (let b = 0; b < BONES; b++) { const i = b * 8, x = pal[i], y = pal[i + 1], z = pal[i + 2], s = pal[i + 3], tx = pal[i + 4], ty = pal[i + 5], tz = pal[i + 6], a0 = 1 - 2 * (y * y + z * z), a1 = 2 * (x * y - z * s), a2 = 2 * (x * z + y * s), b0 = 2 * (x * y + z * s), b1 = 1 - 2 * (x * x + z * z), b2 = 2 * (y * z - x * s), c0 = 2 * (x * z - y * s), c1 = 2 * (y * z + x * s), c2 = 1 - 2 * (x * x + y * y);
        M[w++] = cy * a0 + sy * c0; M[w++] = cy * a1 + sy * c1; M[w++] = cy * a2 + sy * c2; M[w++] = cy * tx + sy * tz + c.x; M[w++] = k * b0; M[w++] = k * b1; M[w++] = k * b2; M[w++] = k * ty + c.y; M[w++] = -sy * a0 + cy * c0; M[w++] = -sy * a1 + cy * c1; M[w++] = -sy * a2 + cy * c2; M[w++] = -sy * tx + cy * tz + c.z; }
    }
    const low = E.LOW || E.tier === 'low' || E.tier === 'minimal'; H.lod(near > (low ? 26 : 60) ? 2 : near > (low ? 5 : 16) ? 1 : 0); H.show(mind.list.length);
  };
  W.hide = () => H?.hide(); W.dispose = () => { gone = true; H?.dispose(); H = null; }; return W;
}

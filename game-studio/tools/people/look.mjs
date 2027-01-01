// Somebody in poses, drawn in a few seconds without a browser, by the engine's own skeleton, clips, walk and moves:
//   node look.mjs <id in assets/people | folder that rig.mjs wrote> <out.png> ["stand;step;up;sit;kick;punch"] ["front,side,back" | yaw,yaw] [lod 0..2] [pixels tall]
// Poses: rest, stand, step, step2, run, down, up, tee, sit, guard, punch, hook, kick, spin, flying, duck, block, fall, wave, turn, or <clip>:<frame> of the filmed ones. The pictures need sharp
// (ARCADIA_MODULES: a folder with it in node_modules); without it the figure is grey.
import fs from 'node:fs'; import path from 'node:path'; import { createRequire } from 'node:module';
import { npz, draw, line, pictureOf } from './read.mjs'; import { sheet, writePNG, text } from '../model_render.mjs';
import { posed } from './poses.js'; import { bend } from '../../engine/figure/fit.js';
import { MeshoptDecoder } from '../../vendor/three/addons/libs/meshopt_decoder.module.js';
export const ROOT = path.resolve(import.meta.dirname, '../..');

const picture = async (file) => { if (!file) return null; try { const sharp = createRequire((process.env.ARCADIA_MODULES || process.cwd()).replace(/\/?$/, '/'))('sharp'), { data, info } = await sharp(file).removeAlpha().raw().toBuffer({ resolveWithObject: true }); return { w: info.width, h: info.height, ch: info.channels, data }; } catch { return null; } };
// from rig.mjs's folder (with the thinned folder's picture), or as it is packed for a page
export async function person(who, lod = 1, thin = null) {
  if (fs.existsSync(path.join(who, 'person.json'))) { const info = JSON.parse(fs.readFileSync(path.join(who, 'person.json'), 'utf8')), d = npz(path.join(who, `lod${lod}.npz`)), L = Object.fromEntries('PNUJWI'.split('').map((k) => [k, d[k].data])); const made = thin && !pictureOf(thin); return { info, L, tex: await picture(thin && (made ? path.join(thin, 'color_s.jpg') : pictureOf(thin))), gain: made ? 1 : 1 + 0.35 * ((info.material?.lift || 1) - 1) }; }      // (bring.mjs leaves pictures that are brightened already)
  await MeshoptDecoder.ready; const info = JSON.parse(fs.readFileSync(path.join(ROOT, 'assets/manifest.json'), 'utf8')).people[who], D = info.lods[lod], all = Buffer.from(fs.readFileSync(path.join(ROOT, info.dir, D.file), 'utf8'), 'base64'), n = D.vertices, get = (k, count) => { const [at, len, stride] = D.streams[k], out = new Uint8Array(count * stride); (k === 'idx' ? MeshoptDecoder.decodeIndexBuffer : MeshoptDecoder.decodeVertexBuffer)(out, count, stride, all.subarray(at, at + len)); return out; };
  const p = new Uint16Array(get('pos', n).buffer), q = new Int8Array(get('nrm', n).buffer), u = new Uint16Array(get('uv', n).buffer), jw = get('jw', n), L = { P: new Float32Array(n * 3), N: new Float32Array(n * 3), U: new Float32Array(n * 2), J: new Uint8Array(n * 4), W: new Float32Array(n * 4), I: new Uint32Array(get('idx', D.triangles * 3).buffer) };
  for (let i = 0; i < n; i++) { for (let k = 0; k < 3; k++) L.P[i * 3 + k] = D.lo[k] + p[i * 4 + k] / 65535 * D.span; let x = q[i * 4] / 127, y = q[i * 4 + 1] / 127; const z = 1 - Math.abs(x) - Math.abs(y); if (z < 0) [x, y] = [(1 - Math.abs(y)) * (x < 0 ? -1 : 1), (1 - Math.abs(x)) * (y < 0 ? -1 : 1)]; const l = Math.hypot(x, y, z) || 1; L.N.set([x / l, y / l, z / l], i * 3); L.U[i * 2] = u[i * 2] / 65535; L.U[i * 2 + 1] = u[i * 2 + 1] / 65535; for (let k = 0; k < 4; k++) { L.J[i * 4 + k] = jw[i * 8 + k]; L.W[i * 4 + k] = jw[i * 8 + 4 + k] / 255; } }
  return { info, L, tex: await picture(path.join(ROOT, info.dir, info.small.albedo)), gain: 1 };
}

export { posed };
export function view(p, name, yaw, o = {}) { const pose = posed(p.info, name), B = bend(p.info, p.L, pose.quat, pose.move), px = o.px || 420, h = o.box || [-0.72, 0.72, -0.08, 2.25], im = draw({ P: B.P, I: B.I, N: B.N, uv: B.U, tex: p.tex }, { view: [yaw, o.pitch ?? 4], box: h, px, gain: (o.gain || 1.5) * p.gain, back: 0.3, ss: o.ss || 2 }), y0 = im.at([0, 0, 0])[1]; line(im, [0, y0], [im.w, y0], [120, 120, 130], 1, 0.35); return { im, B }; }

if (process.argv[1] === import.meta.filename) {
  const [who, out, poses = 'stand;step;up;sit;kick;punch', views = 'front,side,back', lod = '1', px = '420'] = process.argv.slice(2), p = await person(who, +lod, process.env.THIN), tiles = [], names = poses.split(';'), H = p.info.height, YAW = { front: 0, side: 90, back: 180, left: -90, three: 35 };
  for (const v of views.split(',')) for (const n of names) { const { im } = view(p, n, YAW[v] ?? +v, { px: +px, box: [-0.4 * H, 0.4 * H, -0.05 * H, n === 'up' ? 1.32 * H : 1.12 * H].map((q, i) => (i < 2 && /kick|spin|flying|punch|hook|step|run|fall|tee/.test(n) ? q * 1.35 : q)) }); text(im, 4, 4, n, [40, 40, 50], 1); tiles.push(im); }
  writePNG(out, sheet(tiles, names.length));
}

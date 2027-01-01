// A surface that comes as a set of picture files, one for each thing it is (colour, which way it leans, how rough, how high ...), told apart by their names: as Poly Haven, ambientCG
// and most others name them. Pure: no page, no network.
//
//   mapOf('brick_wall_nor_gl_1k.exr') -> { set: 'brick_wall', is: 'normal', gl: true, res: 1, ext: 'exr' } | null
//   setsOf(names) -> [{ set, title, maps: { color, normal, rough, metal, ao, height, arm }, left }]      the best file for each, of each set there is;   left: what was not used
//   sheetsFrom(maps, o) -> { size, tall, color, normal, orm, about }      three pictures as a material of this engine wears them (engine/material/material.js)
//        maps: { is: { w, h, data: RGBA bytes } } all of one size      o: { tile: metres across, deep: cm from its lowest to its highest, dx: its lean is written the other way up }
import { lean } from '../material/frompicture.js';

const WORDS = [
  ['arm', /^(arm|orm|aorm|occlusionroughnessmetallic|occlusionroughnessmetalness)$/], ['normal', /^(nor|normal|normalgl|normaldx|nrm|norm|normals)$/], ['rough', /^(rough|roughness|rgh)$/], ['metal', /^(metal|metallic|metalness|mtl)$/],
  ['ao', /^(ao|ambientocclusion|occlusion|ambient)$/], ['height', /^(disp|displacement|height|bump|heightmap)$/], ['color', /^(diff|diffuse|col|color|colour|albedo|basecolor|base|diffcol)$/],
];
const PICTURE = /\.(jpe?g|png|webp|avif|exr)$/i, RES = /^(\d{1,2})k$/i, NOT = /^(preview|thumb|thumbnail|render|sphere|cube)$/i;
export function mapOf(path) {
  const file = String(path).split(/[\\/]/).pop(), m = PICTURE.exec(file); if (!m || file.startsWith('.') || /__MACOSX/.test(path)) return null;
  const parts = file.slice(0, m.index).split(/[_\-. ]+/).filter(Boolean), dull = (p) => RES.test(p) || /^(jpg|png|exr)$/i.test(p); if (parts.some((p) => NOT.test(p))) return null; let is = null, at = parts.length, gl = null, res = 0;
  // from the end: size, file kind, a number, which way up a lean is; then the word for what it is. What stands before that is its name
  while (at > 0 && !is) { const p = parts[--at].toLowerCase(), r = RES.exec(p); if (r) { res ||= +r[1]; continue; } if (/^(gl|dx)$/.test(p)) { gl = p === 'gl'; continue; } if (/^\d+$/.test(p) || dull(p)) continue; const w = WORDS.find(([, re]) => re.test(p)); if (!w) return null; is = w[0]; if (is === 'normal' && /(gl|dx)$/.test(p)) gl = /gl$/.test(p); }
  if (!is) return null; const name = parts.slice(0, at); for (const p of name) { const r = RES.exec(p); if (r) res ||= +r[1]; } const set = name.filter((p) => !dull(p)).join('_') || 'surface';
  return { set, is, gl, res, ext: m[1].toLowerCase().replace('jpeg', 'jpg') };
}
export const titleOf = (slug) => { const t = String(slug).replace(/([a-z])([A-Z0-9])/g, '$1 $2').replace(/[_-]+/g, ' ').trim(); return t ? t[0].toUpperCase() + t.slice(1).toLowerCase() : 'Surface'; };
// (of two files for the same thing: the smaller one that still has 1K, one the browser reads by itself before an EXR, and a lean written for OpenGL before one for DirectX)
const cost = (m) => (m.res ? Math.abs(Math.log2(m.res)) * 2 : 1) + (m.ext === 'exr' ? 1 : 0) + (m.is === 'normal' && m.gl === false ? 8 : 0);
export function setsOf(names) {
  const by = new Map(), left = []; for (const name of names) { const m = mapOf(name); if (!m) { left.push(name); continue; } const key = m.set.toLowerCase(); if (!by.has(key)) by.set(key, { set: m.set, title: titleOf(m.set), maps: {} }); const S = by.get(key), was = S.maps[m.is], now = { name, ...m }; if (!was || cost(now) < cost(was)) { if (was) left.push(was.name); S.maps[m.is] = now; } else left.push(name); }
  return [...by.values()].filter((S) => { const ok = S.maps.color || (S.maps.normal && (S.maps.rough || S.maps.arm)); if (!ok) left.push(...Object.values(S.maps).map((m) => m.name)); return ok; }).map((S) => ({ ...S, left }));
}
const lin = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4), shown = (c) => (c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055), three = (x) => +x.toFixed(3);
export function sheetsFrom(maps, o = {}) {
  const any = Object.values(maps)[0], w = any.w, h = any.h, n = w * h, tile = o.tile || 1, tall = h / w, color = new Uint8ClampedArray(n * 4), normal = new Uint8ClampedArray(n * 4), orm = new Uint8ClampedArray(n * 4), { arm } = maps, H = maps.height?.data; for (const m of Object.values(maps)) if (m.w !== w || m.h !== h) throw new Error('the pictures of a surface are brought to one size first');
  // how high it stands is stretched to all there is of it: such files seldom use more than a part of the scale
  let up = null, relief = 0, face = 0.7; if (H) { let lo = 255, hi = 0; for (let i = 0; i < H.length; i += 4) { if (H[i] < lo) lo = H[i]; if (H[i] > hi) hi = H[i]; } if (hi - lo > 6) { up = { w, h, a: new Float32Array(n) }; for (let i = 0; i < n; i++) up.a[i] = (H[i * 4] - lo) / (hi - lo); relief = Math.min(12, o.deep ?? Math.min(4, tile * 1.2)); const q = Float32Array.from(up.a).sort(); face = q[Math.round(0.75 * (n - 1))]; } }
  const L = up && !maps.normal ? lean(up, relief / 100, tile, tall) : null, dx = o.dx ?? maps.normal?.gl === false, sum = [0, 0, 0]; let rs = 0, ms = 0;
  for (let p = 0, i = 0; p < n; p++, i += 4) {
    for (let c = 0; c < 3; c++) { const v = maps.color ? maps.color.data[i + c] : 180; color[i + c] = v; sum[c] += lin(v / 255); }
    if (maps.normal) { normal[i] = maps.normal.data[i]; normal[i + 1] = dx ? 255 - maps.normal.data[i + 1] : maps.normal.data[i + 1]; } else { normal[i] = L ? 127.5 + L[0].a[p] * 127.5 : 128; normal[i + 1] = L ? 127.5 + L[1].a[p] * 127.5 : 128; } normal[i + 2] = up ? up.a[p] * 255 : 128;
    const a = maps.ao ? maps.ao.data[i] : arm ? arm.data[i] : 255, r = Math.max(10, maps.rough ? maps.rough.data[i] : arm ? arm.data[i + 1] : 190), m = maps.metal ? maps.metal.data[i] : arm ? arm.data[i + 2] : 0; orm[i] = a; orm[i + 1] = r; orm[i + 2] = m; rs += r; ms += m; color[i + 3] = normal[i + 3] = orm[i + 3] = 255;
  }
  return { w, h, color, normal, orm, about: { size: w, tile: three(tile), tall: three(tall), grain: '', run: 'up', lay: 'laid', mean: '#' + sum.map((v) => Math.round(shown(v / n) * 255).toString(16).padStart(2, '0')).join(''), rough: three(rs / n / 255), metal: three(ms / n / 255), relief: three(relief), face: three(face), dark: false } };
}

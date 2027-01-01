// Baked sets: a place that was built, unwrapped and lit before the page loaded (ADR-001; tools/alley is how one is made).
// What arrives is a folder: set.json (what is in it and how it was lit), the geometry as glTF packed with Meshopt, the baked
// light as two pictures on the geometry's second UV set, tiling texture sets, and the sky it was lit by.
//
//   const sets = createSets(E, { forms });        // forms: 'binary' (.glb, .ktx2, .hdr: the forms to keep and to serve from a
//                                                 // site of one's own) or 'text' (the same bytes as text and JPEG, for hosts that
//                                                 // serve only web-page files)
//   await sets.load('alley');   const S = sets.get('alley');
//   S.object (what is drawn)   S.def (what physics is told)   S.rig (the light it was baked under)   S.info (set.json)
//   const live = sets.attach(S, node)             // lanterns and the rest that needs a place in the world: live.update(focus, dt)
import { THREE, TSL } from './lib.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { createSurfaces, kelvin } from './surfaces.js';
import { setDef } from '../setdef.js';
import { createBlades, createLeaves } from './blades.js';
import { KEY_SHADOW_ONLY, MOVING_SHADOW, LAMP_LAYER } from './sky.js';
import { patient } from '../net.js';

const { attribute, uniform, varying, vec2, vec3, vec4, float, length, smoothstep, exp, max, cameraProjectionMatrix, cameraViewMatrix, modelWorldMatrix, screenUV, viewportDepthTexture, perspectiveDepthToViewZ, cameraNear, cameraFar } = TSL;
const SILENT = /^(paper_lit|window_lit|wood_black|cloth_red|earth)$/;      // throws no shadow: the lantern round its own flame, and the ground
const lum = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];

export function createSets(E, o = {}) {
  const { renderer, U } = E.three, base = o.base || '', binary = o.forms === 'binary', known = new Map(), loading = new Map();
  const maxAniso = E.LOW ? 2 : 8;
  let ktx2 = null;

  // ---- how the arrival of a set is going, for whoever shows it: name -> { name, stage: 'fetching' | 'building' | 'done' | 'failed', got, of, bytes, total, error }
  const watch = new Map(), tell = (name) => { try { Sets.onProgress?.(name, watch.get(name) || null); } catch { /* the listener's own trouble */ } };
  // One file, asked for with patience (net.js: a request that has gone silent is given up and made again), made into what is
  // wanted of it by how(blob), and counted.
  const grab = async (url, how, track) => {
    const blob = await patient(base + url, { wait: o.patience, name: url }), body = await how(blob);
    if (track) { track.got++; track.bytes += blob.size; tell(track.name); }      // (how big it was is taken from what arrived, not from a header a host may leave out)
    return body;
  };
  const bytesOf = (url, track) => grab(url, async (blob) => {
    if (!/\.txt$/i.test(url)) return blob.arrayBuffer();
    const bin = atob((await blob.text()).trim()), out = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);      // the same bytes, sent as text
    return out.buffer;
  }, track);
  // Pictures are decoded a few at a time: forty at once is some hundreds of megabytes all in one moment, which a phone may not have.
  const slots = E.LOW ? 2 : 6, queue = []; let busy = 0;
  const turn = () => new Promise((go) => { const start = () => { busy++; go(() => { busy--; const next = queue.shift(); if (next) next(); }); }; if (busy < slots) start(); else queue.push(start); });
  // how big a JPEG is, read from its head: [width, height] or null
  const jpegSize = async (blob) => { const b = new Uint8Array(await blob.slice(0, 262144).arrayBuffer()); if (b[0] !== 0xFF || b[1] !== 0xD8) return null;
    for (let i = 2; i + 9 < b.length;) { if (b[i] !== 0xFF) { i++; continue; } const m = b[i + 1]; if (m === 0xFF) { i++; continue; } if (m >= 0xC0 && m <= 0xCF && m !== 0xC4 && m !== 0xC8 && m !== 0xCC) return [(b[i + 7] << 8) | b[i + 8], (b[i + 5] << 8) | b[i + 6]]; if (m === 0xD8 || m === 0x01 || (m >= 0xD0 && m <= 0xD7)) { i += 2; continue; } i += 2 + ((b[i + 2] << 8) | b[i + 3]); }
    return null; };
  const BITMAP = { colorSpaceConversion: 'none', premultiplyAlpha: 'none' };
  // half: the picture at half its size each way, made so as it is decoded (a quarter of the memory): what a phone is given
  const bitmapOf = (url, track, half = false) => grab(url, async (blob) => {
    const done = await turn();
    try {
      const size = half ? await jpegSize(blob) : null;
      if (size && Math.min(size[0], size[1]) >= 512) { try { const bm = await createImageBitmap(blob, { ...BITMAP, resizeWidth: size[0] >> 1, resizeHeight: size[1] >> 1, resizeQuality: 'high' }); if (bm.width === size[0] >> 1) return bm; bm.close(); } catch { /* a browser that cannot resize as it decodes: the whole picture, then */ } }
      return await createImageBitmap(blob, BITMAP);
    } finally { done(); }
  }, track);
  // a picture file in whichever form this page takes. entry: { ktx2, jpg }; srgb: whether it holds colour; tiles: whether it repeats
  async function picture(dir, entry, { srgb = false, tiles = true, mips = true, half = false } = {}, track) {
    let t;
    if (binary && entry.ktx2) {
      // (one loader for every picture: they are asked for side by side, so it is the making of it that is shared, not just the loader)
      ktx2 ||= import('three/addons/loaders/KTX2Loader.js').then(({ KTX2Loader }) => new KTX2Loader().setTranscoderPath(o.basis || base + 'vendor/three/addons/libs/basis/').detectSupport(renderer));
      t = await (await ktx2).loadAsync(base + dir + entry.ktx2); if (track) { track.got++; tell(track.name); }
    } else {
      const bm = await bitmapOf(dir + entry.jpg, track, half); t = new THREE.Texture(bm); t.flipY = false; t.generateMipmaps = mips; t.needsUpdate = true;
      if (E.LOW) t.onUpdate = () => { t.onUpdate = null; bm.close?.(); };      // on a phone the decoded picture is let go once the graphics card has its copy (three.js does not read it again unless the texture is changed)
    }
    t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.wrapS = t.wrapT = tiles ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
    t.magFilter = THREE.LinearFilter; t.minFilter = mips ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter; t.anisotropy = tiles ? maxAniso : 1;
    return t;
  }
  // the sky a set was lit by, as a picture of the whole sphere holding real brightness
  async function skyOf(dir, entry, track) {
    let t;
    if (binary && entry.hdr) { const { HDRLoader } = await import('three/addons/loaders/HDRLoader.js'); t = await new HDRLoader().loadAsync(base + dir + entry.hdr); if (track) { track.got++; tell(track.name); } }
    else {
      // square-rooted into a JPEG: read it back and square it
      const bm = await bitmapOf(dir + entry.jpg, track), cv = new OffscreenCanvas(bm.width, bm.height), cx = cv.getContext('2d', { willReadFrequently: true }); cx.drawImage(bm, 0, 0);
      const px = cx.getImageData(0, 0, bm.width, bm.height).data, n = bm.width * bm.height, out = new Uint16Array(n * 4), k = entry.range / 65025, one = THREE.DataUtils.toHalfFloat(1);
      for (let i = 0; i < n; i++) { out[i * 4] = THREE.DataUtils.toHalfFloat(px[i * 4] * px[i * 4] * k); out[i * 4 + 1] = THREE.DataUtils.toHalfFloat(px[i * 4 + 1] * px[i * 4 + 1] * k); out[i * 4 + 2] = THREE.DataUtils.toHalfFloat(px[i * 4 + 2] * px[i * 4 + 2] * k); out[i * 4 + 3] = one; }
      t = new THREE.DataTexture(out, bm.width, bm.height, THREE.RGBAFormat, THREE.HalfFloatType); t.flipY = true; t.needsUpdate = true;
    }
    t.mapping = THREE.EquirectangularReflectionMapping; t.colorSpace = THREE.LinearSRGBColorSpace; t.magFilter = t.minFilter = THREE.LinearFilter; t.wrapS = THREE.RepeatWrapping; t.generateMipmaps = false;
    return t;
  }

  async function read(name, file) {
    const track = { name, stage: 'fetching', got: 0, of: 1, bytes: 0, total: known.get(name)?.bytes?.[binary ? 'binary' : 'text'] || 0, error: null }; watch.set(name, track); tell(name);
    const dir = file.replace(/[^/]*$/, ''), info = await grab(file, async (blob) => JSON.parse(await blob.text()), track); if (info.format !== 'arcadia.set/1') throw new Error(`${file} is not an Arcadia set`);
    // how richly its surfaces are drawn: in full; 'low' (one lay of each picture in place of three); or 'bare', where a processor draws
    // the picture: colour times stored light and nothing else, so only the colour pictures are fetched (a third of the files)
    const quality = E.SOFT ? 'bare' : E.tier === 'low' || E.tier === 'minimal' ? 'low' : 'full', bare = quality === 'bare', per = bare ? 1 : 3;
    // everything the set needs, fetched side by side
    const want = info.textures || {}, names = Object.keys(want);
    track.of = 2 + (info.env ? 1 : 0) + (info.lightmap ? 2 : 0) + (info.probes ? 1 : 0) + names.length * per; tell(name);
    const half = (E.LOW || bare) && !binary;      // a phone is given the tiling pictures at half size: a quarter of their memory. The baked light stays whole.
    const [glb, probes, env, lmSky, lmAux, ...tex] = await Promise.all([
      bytesOf(dir + (binary ? info.geometry.glb : info.geometry.text), track),
      info.probes ? grab(dir + info.probes, async (blob) => JSON.parse(await blob.text()), track).catch((err) => { console.warn('the place comes without its light probes:', err?.message || err); track.got++; return null; }) : null,      // (it can be lit without them)
      info.env ? skyOf(dir, info.env, track) : null,
      info.lightmap ? picture(dir, info.lightmap.sky, { tiles: false, mips: false }, track) : null,
      info.lightmap ? picture(dir, info.lightmap.aux, { tiles: false, mips: false }, track) : null,
      ...names.flatMap((k) => (bare ? [picture(dir, want[k].albedo, { srgb: true, half }, track)] : [picture(dir, want[k].albedo, { srgb: true, half }, track), picture(dir, want[k].normal, { half }, track), picture(dir, want[k].orm, { half }, track)])),
    ]);
    track.stage = 'building'; tell(name); await new Promise((r) => setTimeout(r, 30));      // (a moment for the page to say so before the work of building holds it)
    const textures = {}; names.forEach((k, i) => { textures[k] = bare ? { albedo: tex[i], normal: null, orm: null } : { albedo: tex[i * 3], normal: tex[i * 3 + 1], orm: tex[i * 3 + 2] }; });
    const lightmap = info.lightmap ? { sky: lmSky, aux: lmAux, skyRange: info.lightmap.sky.range, auxRange: info.lightmap.aux.range, open: info.lightmap.open } : null;
    const surf = createSurfaces(U, { lightmap, textures, env, info, quality });
    const gltf = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(glb, '');
    const object = gltf.scene; object.name = 'set:' + name; let tris = 0; const cast = [], quiet = new Set(info.silent || []);      // (a set says which of its materials throw no shadow: its panes of glass, its lamps' shades)
    object.updateMatrixWorld(true);
    object.traverse((m) => {
      if (!m.isMesh) return;
      const mat = m.material?.name || 'plain'; m.material?.dispose?.(); m.material = surf.material(mat); m.name = mat; m.castShadow = false; m.receiveShadow = true; m.frustumCulled = false;
      m.matrixAutoUpdate = false; tris += m.geometry.index.count / 3; if (!SILENT.test(mat) && !quiet.has(mat)) cast.push(m); if (surf.SURFACES && (info.materials?.[mat]?.glass)) m.renderOrder = 6;
    });
    // what throws shadows: one plain mesh of everything that does, in place of twenty that each would be drawn again for every light
    // Once whole, for the key light, which lights the whole set and draws it in one go; and once for each lantern, holding only
    // what lies within its light's reach: a lantern's shadow is drawn from six sides, and each side then draws one small mesh.
    if (cast.length && !E.SOFT) {      // (nothing throws a shadow where a processor draws: there are none)
      const all = [], p = new THREE.Vector3();
      const hidden = new THREE.MeshBasicNodeMaterial(); hidden.name = 'set:shadow';      // (never seen: it lives on layers only lights look at)
      for (const m of cast) {
        // (read vertex by vertex: packed positions arrive padded, woven into a wider buffer, and as fractions of the set's size)
        const a = m.geometry.attributes.position, ix = m.geometry.index.array, W = new Float32Array(a.count * 3);
        for (let k = 0; k < a.count; k++) { p.fromBufferAttribute(a, k).applyMatrix4(m.matrixWorld); W[k * 3] = p.x; W[k * 3 + 1] = p.y; W[k * 3 + 2] = p.z; }
        for (let k = 0; k < ix.length; k++) { const t = ix[k] * 3; all.push(W[t], W[t + 1], W[t + 2]); }
      }
      const shadow = (flat, layer) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(flat), 3)); g.computeBoundingSphere(); g.computeBoundingBox(); const x = new THREE.Mesh(g, hidden); x.name = 'shadow'; x.castShadow = true; x.receiveShadow = false; x.matrixAutoUpdate = false; x.layers.set(layer); object.add(x); return x; };
      shadow(all, KEY_SHADOW_ONLY);
      (info.lamps || []).slice(0, 20).forEach((L, i) => {
        const near = [], reach = (L.range ?? 5) + 0.6, r2 = reach * reach, [lx, ly, lz] = L.pos;
        for (let k = 0; k < all.length; k += 9) { let inside = false; for (let v = 0; v < 9; v += 3) { const dx = all[k + v] - lx, dy = all[k + v + 1] - ly, dz = all[k + v + 2] - lz; if (dx * dx + dy * dy + dz * dz < r2) { inside = true; break; } } if (inside) for (let v = 0; v < 9; v++) near.push(all[k + v]); }
        if (near.length) shadow(near, LAMP_LAYER + i);
      });
    }
    // ---- the ground: how high it is at a point of the set, and where that point is in the lightmap
    const Hs = info.heights, steps = info.steps, top = info.ground?.top ?? 0, knots = info.ground_uv, LS = info.lightmap_size;
    const heightAt = (x, z) => {
      if (steps && z < steps.foot) { const along = steps.foot - z; return along >= steps.n * steps.run ? top : (Math.floor(along / steps.run) + 1) * steps.rise; }      // on the steps: the tread underfoot
      if (!Hs) return 0; const fx = (x - Hs.x0) / Hs.step, fz = (z - Hs.z0) / Hs.step; if (fx < 0 || fz < 0 || fx >= Hs.nx - 1 || fz >= Hs.nz - 1) return 0;
      const i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j, at = (a, b) => Hs.mm[b * Hs.nx + a] / 1000;
      return (at(i, j) * (1 - u) + at(i + 1, j) * u) * (1 - v) + (at(i, j + 1) * (1 - u) + at(i + 1, j + 1) * u) * v;
    };
    const ramp = (t, K) => { if (t <= K[0][0]) return K[0][1]; for (let i = 1; i < K.length; i++) if (t <= K[i][0]) { const a = K[i - 1], b = K[i]; return a[1] + (b[1] - a[1]) * (t - a[0]) / Math.max(1e-9, b[0] - a[0]); } return K[K.length - 1][1]; };
    const lightAt = (x, z) => (knots && LS ? [ramp(z, knots.along_z) / LS[0], 1 - ramp(x, knots.across_x) / LS[1]] : [0, 0]);
    // ---- what grows: grass where the set says, kept out of standing water and from under whatever stands on the ground; leaves in the trees
    const feet = (info.colliders || []).filter((c) => c.type !== 'hull' && (c.type === 'cylinder' ? c.radius < 3 : Math.max(c.half[0], c.half[2]) < 8 && c.center[1] + c.half[1] > 0.06));
    const avoid = (x, z) => { if (z > (steps?.foot ?? -1e9) && heightAt(x, z) < -0.013) return true; for (const c of feet) { if (c.type === 'cylinder') { if (Math.hypot(x - c.center[0], z - c.center[2]) < c.radius) return true; } else if (Math.abs(x - c.center[0]) < c.half[0] && Math.abs(z - c.center[2]) < c.half[2]) return true; } return false; };
    surf.heightAt = heightAt; surf.lightAt = lightAt;
    const grass = info.grass?.length && !E.SOFT ? createBlades(E, { areas: info.grass, heightAt, lightAt, avoid, surf, seed: 11 }) : null; if (grass) object.add(grass.group);
    const masses = [...(info.canopy || []), ...(info.ivy || []).map((b) => ({ ...b, shadow: false, hang: true, tone: b.tone ?? 0.62 })), ...(info.plants || []).map((b) => ({ ...b, shadow: false }))];      // (plants in pots: small masses of leaves that throw no shadow of their own)      // (crowns throw the key's shadow; ivy lies on what already does)
    // ---- the light in mid-air, for whoever walks through and whatever hangs there (baked beside the walls' light: tools/alley/bake.py)
    // the six-sided light at a point of the set, between the probes nearest it (out: six of { sky, aux }, made once by the caller's first call)
    const probeAt = (x, y, z, out) => {
      if (!probes) return null; const P = probes, [ns, nx, ny] = P.count;
      const fs = Math.max(0, Math.min(ns - 1.001, (-z - P.s[0]) / P.s[1])), is = Math.floor(fs), us = fs - is;
      const along = (v, K) => { if (K.length < 2 || v <= K[0]) return [0, 0]; for (let i = 1; i < K.length; i++) if (v <= K[i]) return [i - 1, (v - K[i - 1]) / (K[i] - K[i - 1])]; return [K.length - 2, 1]; };
      const [ix, ux] = along(x, P.x), [iy, uy] = along(y, P.y); out = out || [0, 1, 2, 3, 4, 5].map(() => ({ sky: [0, 0, 0], aux: [0, 0, 0] }));
      for (let f = 0; f < 6; f++) { for (let c = 0; c < 3; c++) { out[f].sky[c] = 0; out[f].aux[c] = 0; } }
      for (let a = 0; a < 2; a++) for (let b = 0; b < 2; b++) for (let c = 0; c < 2; c++) {
        const w = (a ? us : 1 - us) * (b ? ux : 1 - ux) * (c ? uy : 1 - uy); if (w <= 0) continue;
        const S0 = P.sky[is + a][Math.min(nx - 1, ix + b)][Math.min(ny - 1, iy + c)], A0 = P.aux[is + a][Math.min(nx - 1, ix + b)][Math.min(ny - 1, iy + c)];
        for (let f = 0; f < 6; f++) for (let k = 0; k < 3; k++) { out[f].sky[k] += S0[f][k] * w; out[f].aux[k] += A0[f][k] * w; }
      }
      return out;
    };
    // what physics is told: one fixed body of many parts
    const def = setDef(info, name);
    // the light it was baked under, in the page's own terms
    const Lt = info.light, rig = Lt ? { env, envIntensity: Lt.env.intensity, sunDir: Lt.sun.toward, sunColor: kelvin(Lt.sun.kelvin), sunIntensity: Lt.sun.intensity, lampColor: kelvin(Lt.lamp.kelvin), candela: Lt.lamp.candela, exposure: Lt.exposure ?? 1,
      shadowCenter: info.lane ? info.lane.center : null, shadowReach: info.lane ? info.lane.reach : null, fogColor: Lt.fog?.color || null, fogSun: Lt.fog?.sun || null } : null;
    // the sky's share of the light at a point, the same from every side: half from above, half from round about. Above the roofs
    // there are no probes and nothing in the way: the most open place the probes know stands for it.
    const blend = (six) => [0, 1, 2].map((k) => 0.5 * six[2].sky[k] + 0.125 * (six[0].sky[k] + six[1].sky[k] + six[4].sky[k] + six[5].sky[k]));
    let openSky = null;
    const ambientAt = (c) => {
      if (!probes) return null;
      if (c[1] > probes.y[probes.y.length - 1] + 1.6) { if (!openSky) { let best = -1; for (const row of probes.sky) for (const col of row) for (const six of col) { const b = blend(six.map((f) => ({ sky: f }))), l = lum(b); if (l > best) { best = l; openSky = b; } } } return openSky; }
      return blend(probeAt(c[0], c[1], c[2]));
    };
    const leaves = masses.length ? createLeaves(E, { blobs: masses, surf, ambientAt }) : null; if (leaves) object.add(leaves.group);
    return { name, info, object, def, tris, surf, rig, textures, lightmap, env, lamps: info.lamps || [], grass, leaves, probes, probeAt, ambientAt, heightAt, lightAt, half };
  }

  const Sets = {
    forms: binary ? 'binary' : 'text',
    know(sets) { for (const [k, v] of Object.entries(sets || {})) known.set(k, v); },
    has: (name) => known.has(name), ready: (name) => loading.get(name)?.done === true, get: (name) => loading.get(name)?.set || null,
    loaded: () => [...loading].filter(([, L]) => L.done).map(([name]) => name),
    // how the arrival of a set is going: { stage, got, of, bytes, total, error } or null. Sets.onProgress(name, that) is called as it changes.
    progress: (name) => watch.get(name) || null, onProgress: null,
    // Let a set go when nothing in the world is built from it any more (the caller sees that it is not in the world): its meshes,
    // its materials, its pictures and the light baked for it are freed. It is read again if it is wanted later.
    drop(name) {
      const L = loading.get(name); if (!L || !L.done) return false; const s = L.set; if (s.object.parent) return false; loading.delete(name); watch.delete(name);
      s.grass?.dispose(); s.leaves?.dispose(); const mats = new Set(), pics = new Set();
      s.object.traverse((m) => { if (!m.isMesh) return; m.geometry?.dispose(); if (m.material) mats.add(m.material); }); for (const m of mats) m.dispose();
      for (const t of Object.values(s.textures || {})) for (const p of [t.albedo, t.normal, t.orm]) if (p) pics.add(p);
      for (const p of [s.lightmap?.sky, s.lightmap?.aux, s.env]) if (p) pics.add(p);
      for (const p of pics) { p.dispose(); p.image?.close?.(); }      // (a picture decoded by the browser holds its pixels until it is closed)
      return true;
    },
    load(name) {
      if (!known.has(name)) return Promise.reject(new Error('no such set: ' + name));
      if (!loading.has(name)) { const L = { done: false, set: null };
        L.promise = read(name, known.get(name).file).then((s) => { L.set = s; L.done = true; const w = watch.get(name); if (w) { w.stage = 'done'; tell(name); } return s; });
        loading.set(name, L);
        L.promise.catch((err) => { loading.delete(name); const w = watch.get(name) || { name, got: 0, of: 0, bytes: 0, total: 0 }; w.stage = 'failed'; w.error = String(err?.message || err); watch.set(name, w); tell(name); }); }      // (not kept: asked for again, it is fetched again)
      return loading.get(name).promise;
    },
    // A set in the world: its lanterns, as lights. Six lights at most are ever on (ADR-001), the nearest two throwing shadows; a
    // lantern further off keeps its glow and what it bounced into the baked light. Lights are never switched: each fades.
    attach(S, node) {
      const group = new THREE.Group(); group.name = 'lamps'; node.add(group);
      // (where a processor draws there are no lights at all: the three nearest lanterns are numbers handed to the surfaces, which add their light by hand: surfaces.js)
      const slots = []; if (E.SOFT) for (const uni of S.surf.rig.lamps) slots.push({ light: null, uni, shadow: false, lamp: -1, w: 0, want: 0 });
      for (let i = 0; i < (E.SOFT ? 0 : 6); i++) {
        const l = new THREE.PointLight(0xffffff, 0, 5, 2); l.castShadow = i < 2; if (l.castShadow) { l.shadow.mapSize.set(E.LOW ? 256 : 512, E.LOW ? 256 : 512); l.shadow.camera.near = 0.12; l.shadow.camera.far = 6; l.shadow.bias = -0.004; l.shadow.normalBias = 0.02; l.shadow.radius = 2.5; E.three.casters.add(l); }
        group.add(l); slots.push({ light: l, shadow: l.castShadow, lamp: -1, w: 0, want: 0 });
      }
      // The glow of each lantern in the mist: a soft disc of its own colour that always faces the eye, added to the picture. It
      // fades where something solid comes close in front of it or behind, so it never shows an edge against a wall; all in one draw.
      const halo = (() => {
        if (!S.lamps.length) return null;
        const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
        const at = new Float32Array(S.lamps.length * 4); S.lamps.forEach((L, i) => { at.set(L.pos, i * 4); at[i * 4 + 3] = L.strength ?? 1; }); g.setAttribute('at', new THREE.InstancedBufferAttribute(at, 4)); g.instanceCount = S.lamps.length;
        const m = new THREE.MeshBasicNodeMaterial(), A = attribute('at', 'vec4'), P = attribute('position', 'vec3'), R = 1.9, u = { color: uniform(new THREE.Vector3(1, 0.4, 0.1)), amount: uniform(0.5) };
        const centre = cameraViewMatrix.mul(modelWorldMatrix).mul(vec4(A.xyz, 1)), view = centre.xyz.add(vec3(P.xy.mul(R), 0));
        m.vertexNode = cameraProjectionMatrix.mul(vec4(view, 1));
        const where = varying(view), disc = varying(P.xy), strength = varying(A.w), r = length(disc).mul(R);
        const fall = float(1).div(float(1).add(r.mul(r).mul(18))).mul(float(1).sub(smoothstep(0.55, 1.0, length(disc))));      // bright at the lantern, a long soft skirt, nothing at the rim
        const solid = perspectiveDepthToViewZ(viewportDepthTexture(screenUV), cameraNear, cameraFar), clear = E.tier === 'low' || E.tier === 'minimal' ? float(1) : smoothstep(0, 0.7, where.z.sub(solid));      // how far in front of whatever is behind
        m.colorNode = u.color.mul(u.amount).mul(strength).mul(fall).mul(clear).mul(exp(where.z.mul(0.022)));      // (and dimmer through more mist)
        m.transparent = true; m.blending = THREE.AdditiveBlending; m.depthWrite = false; m.fog = false; m.toneMapped = true; m.name = 'set:halo';
        const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = 20; mesh.name = 'halo'; group.add(mesh);
        return { mesh, u };
      })();
      const lamps = S.lamps, world = lamps.map(() => new THREE.Vector3()), order = lamps.map((_, i) => i), dist = new Float32Array(lamps.length), role = new Int8Array(lamps.length), v = new THREE.Vector3();
      const live = { group, slots, lit: 0, gate: 1 };
      live.update = (focus, dt, rig) => {
        node.updateWorldMatrix(true, false);
        for (let i = 0; i < lamps.length; i++) { world[i].fromArray(lamps[i].pos).applyMatrix4(node.matrixWorld); dist[i] = world[i].distanceTo(v.set(focus[0], focus[1] + 1, focus[2])); }
        order.sort((a, b) => dist[a] - dist[b]);
        // the far group lights nothing live until someone comes near: until then its own light is in the bake
        let near = 1e9; for (let i = 0; i < lamps.length; i++) if (lamps[i].group === 'gate') near = Math.min(near, dist[i]);
        const promote = THREE.MathUtils.smoothstep(12 - near, 0, 5); live.gate = 1 - promote;
        role.fill(0); let k = 0; for (const i of order) { if (lamps[i].group === 'gate' && promote <= 0) continue; role[i] = k < 2 && !E.SOFT ? 2 : 1; if (++k >= (E.SOFT ? slots.length : 5)) break; }      // 2 throws shadows, 1 plain
        const step = Math.min(1, dt * 2.2);
        for (const s of slots) { s.want = s.lamp >= 0 && role[s.lamp] === (s.shadow ? 2 : 1) ? 1 : 0; }
        for (let i = 0; i < lamps.length; i++) {
          if (!role[i] || slots.some((s) => s.lamp === i && s.shadow === (role[i] === 2))) continue;
          const free = slots.find((s) => s.shadow === (role[i] === 2) && (s.lamp < 0 || (s.w <= 0.001 && !s.want)));
          if (free) { free.lamp = i; free.w = 0; free.want = 1; if (free.shadow) free.light.shadow.camera.layers.mask = 1 | (1 << MOVING_SHADOW) | (1 << (LAMP_LAYER + i)); }      // (its shadow is thrown by the lantern's own small mesh, and by whatever moves)
        }
        let lit = 0;
        for (const s of slots) {
          s.w += Math.sign(s.want - s.w) * Math.min(Math.abs(s.want - s.w), step); if (dt <= 0) s.w = s.want;
          const L = s.lamp >= 0 ? lamps[s.lamp] : null, l = s.light;
          if (!L || s.w <= 0.001) { if (l) l.intensity = 0; else s.uni.col.value.set(0, 0, 0); continue; }      // (dark, not hidden: hiding a light makes every lit material be compiled again)
          const beat = 1 + 0.03 * Math.sin(E.time * 7.3 + s.lamp * 1.9) + 0.02 * Math.sin(E.time * 13.1 + s.lamp * 4.3), far = L.group === 'gate' ? promote : 1;
          if (l) { l.position.fromArray(L.pos); l.distance = L.range; l.color.setRGB(rig.lampColor[0], rig.lampColor[1], rig.lampColor[2]); l.intensity = rig.candela * L.strength * s.w * far * beat; }
          else { s.uni.pos.value.copy(world[s.lamp]); s.uni.range.value = L.range; s.uni.col.value.set(rig.lampColor[0], rig.lampColor[1], rig.lampColor[2]).multiplyScalar(rig.candela * L.strength * s.w * far * beat); }
          lit++;
        }
        live.lit = lit;
        if (halo) { const c = rig.lampColor, k = Math.max(c[0], c[1], c[2], 1e-4); halo.u.color.value.set(c[0] / k, Math.min(1, c[1] / k * 1.15), Math.min(1, c[2] / k * 1.6)); halo.u.amount.value = (rig.halo ?? 0.5) * rig.candela / 3; }
      };
      live.dispose = () => { node.remove(group); if (halo) { halo.mesh.geometry.dispose(); halo.mesh.material.dispose(); } for (const s of slots) { if (!s.light) { s.uni.col.value.set(0, 0, 0); continue; } E.three.casters.delete(s.light); s.light.dispose(); } };
      return live;
    },
  };
  return Sets;
}

// A graphics card made of paper. The whole engine runs in Node against it: three.js builds its shaders, sorts its lists and hands
// everything over as it would in a page, and the card draws nothing and counts what it was given. So what a world costs the page (how
// many separate things a frame hands over, how many triangles, in which pass) is known in a second, without a browser or a card;
// and the page's own work can be looked at with Node's profiler. It knows nothing of pixels.
//
//   import { paper } from '../tools/paper.mjs';
//   const P = await paper({ quality: 'high', width: 1920, height: 1080 });      // o: also phone, off: ['culling'], root
//   await P.open('yard'); P.play(true); P.look({ eye, target }); const f = P.frame();
//   f -> { draws, tris, ms, passes: [{ what, draws, tris }] }
//
//   node tools/paper.mjs [worlds] [quality] [off,off]      a table: each world from four sides
import fs from 'node:fs'; import path from 'node:path'; import { registerHooks } from 'node:module'; import { pathToFileURL } from 'node:url';

const HERE = path.resolve(import.meta.dirname, '..');
let hooked = null;
function hook(root) {
  if (hooked) { if (hooked !== root) throw new Error('one tree at a time'); return; } hooked = root; const V = pathToFileURL(path.join(root, 'vendor/three/')).href;
  const to = (s) => (s === 'three' || s === 'three/webgpu' ? V + 'three.webgpu.js' : s === 'three/tsl' ? V + 'three.tsl.js' : s.startsWith('three/addons/') ? V + 'addons/' + s.slice(13) : null);
  registerHooks({ resolve(s, ctx, next) { const u = to(s); return u ? { url: u, shortCircuit: true, format: 'module' } : next(s, ctx); }, load(u, ctx, next) { return u.startsWith(V) ? { format: 'module', source: fs.readFileSync(new URL(u)), shortCircuit: true } : next(u, ctx); } });
}

// ---- the card: every call is taken, nothing is done, draws are counted by pass
function card(count) {
  const flags = (names) => Object.fromEntries(names.map((n, i) => [n, 1 << i]));
  Object.assign(globalThis, { GPUBufferUsage: flags(['MAP_READ', 'MAP_WRITE', 'COPY_SRC', 'COPY_DST', 'INDEX', 'VERTEX', 'UNIFORM', 'STORAGE', 'INDIRECT', 'QUERY_RESOLVE']), GPUTextureUsage: flags(['COPY_SRC', 'COPY_DST', 'TEXTURE_BINDING', 'STORAGE_BINDING', 'RENDER_ATTACHMENT']), GPUShaderStage: flags(['VERTEX', 'FRAGMENT', 'COMPUTE']), GPUMapMode: flags(['READ', 'WRITE']), GPUColorWrite: { RED: 1, GREEN: 2, BLUE: 4, ALPHA: 8, ALL: 15 } });
  class Buffer_ { constructor(d) { this.size = d.size; this.usage = d.usage; this.label = d.label || ''; count.bytes += d.size; count.buffers++; } getMappedRange(o = 0, n = this.size - o) { return new ArrayBuffer(n); } unmap() {} async mapAsync() {} destroy() { if (!this.gone) { this.gone = true; count.bytes -= this.size; count.buffers--; } } }
  const px = (f) => (/32float|24plus|rgba8|bgra8|10a2|11b10|rgb9e5/.test(f) ? (/rgba32/.test(f) ? 16 : 4) : /rgba16/.test(f) ? 8 : /16/.test(f) ? 2 : 1);
  class Texture_ { constructor(d) { const s = Array.isArray(d.size) ? d.size : [d.size.width, d.size.height ?? 1, d.size.depthOrArrayLayers ?? 1]; this.width = s[0]; this.height = s[1] ?? 1; this.depthOrArrayLayers = s[2] ?? 1; this.format = d.format; this.label = d.label || ''; this.sampleCount = d.sampleCount || 1; this.mipLevelCount = d.mipLevelCount || 1; this.bytes = Math.round(this.width * this.height * this.depthOrArrayLayers * px(this.format) * (this.mipLevelCount > 1 ? 4 / 3 : 1)); count.texels += this.bytes; count.textures++; } createView(d = {}) { return { of: this, d }; } destroy() { if (!this.gone) { this.gone = true; count.texels -= this.bytes; count.textures--; } } }
  class Bundle_ { constructor() { this.list = []; } finish() { return this.list; } setPipeline() {} setBindGroup() {} setVertexBuffer() {} setIndexBuffer() {} drawIndexed(n, c = 1) { this.list.push([n, c]); } draw(n, c = 1) { this.list.push([n, c]); } drawIndirect() { this.list.push([0, 0]); } drawIndexedIndirect() { this.list.push([0, 0]); } }
  class Pass_ { constructor(rec) { this.rec = rec; this.sets = 0; } setPipeline() { this.rec.pipelines++; } setBindGroup() { this.rec.binds++; } setVertexBuffer() {} setIndexBuffer() {} setViewport() {} setScissorRect() {} setStencilReference() {} setBlendConstant() {} pushDebugGroup() {} popDebugGroup() {} beginOcclusionQuery() {} endOcclusionQuery() {} end() {}
    drawIndexed(n, c = 1) { this.rec.draws++; this.rec.tris += n / 3 * c; if (count.each) count.each(this.rec, n / 3 * c); } draw(n, c = 1) { this.rec.draws++; this.rec.tris += n / 3 * c; if (count.each) count.each(this.rec, n / 3 * c); } drawIndirect() { this.rec.draws++; } drawIndexedIndirect() { this.rec.draws++; } executeBundles(L) { this.rec.bundles++; for (const b of L) for (const [n, c] of b) { this.rec.drawn = (this.rec.drawn || 0) + 1; this.rec.tris += n / 3 * c; } } dispatchWorkgroups() { this.rec.dispatches++; } dispatchWorkgroupsIndirect() { this.rec.dispatches++; } }
  Object.assign(globalThis, { GPURenderBundleEncoder: Bundle_, GPURenderPassEncoder: Pass_, GPUBuffer: Buffer_, GPUTexture: Texture_ });
  const start = (kind, d) => { const c = d?.colorAttachments?.[0]?.view?.of, z = d?.depthStencilAttachment?.view?.of, t = c || z, r = { kind, what: kind === 'compute' ? 'compute ' + (d?.label || '') : `${t ? `${t.width}x${t.height} ${t.format}` : '?'}${(d?.colorAttachments?.length || 0) > 1 ? ' +' + (d.colorAttachments.length - 1) : ''}`, name: c?.label || z?.label || '', face: d?.colorAttachments?.[0]?.view?.d?.baseArrayLayer || 0, draws: 0, tris: 0, pipelines: 0, binds: 0, bundles: 0, dispatches: 0 }; count.passes.push(r); return new Pass_(r); };
  const nothing = {}, encoder = () => ({ beginRenderPass: (d) => start('draw', d), beginComputePass: (d) => start('compute', d), copyBufferToBuffer() {}, copyTextureToTexture() { count.copies++; }, copyTextureToBuffer() {}, copyBufferToTexture() {}, clearBuffer() {}, resolveQuerySet() {}, pushDebugGroup() {}, popDebugGroup() {}, finish: () => nothing });
  const features = new Set(['core-features-and-limits', 'float32-filterable', 'rg11b10ufloat-renderable', 'timestamp-query', 'depth-clip-control', 'indirect-first-instance', 'bgra8unorm-storage']), limits = { maxTextureDimension2D: 16384, maxTextureDimension3D: 2048, maxTextureArrayLayers: 256, maxBindGroups: 4, maxUniformBufferBindingSize: 65536, maxStorageBufferBindingSize: 134217728, maxColorAttachments: 8, maxVertexBuffers: 8, maxVertexAttributes: 16, maxComputeWorkgroupStorageSize: 16384, maxStorageBuffersPerShaderStage: 10, maxInterStageShaderVariables: 16, maxSampledTexturesPerShaderStage: 16, maxSamplersPerShaderStage: 16, maxUniformBuffersPerShaderStage: 12, minUniformBufferOffsetAlignment: 256, minStorageBufferOffsetAlignment: 256 };
  const queue = { submit() { count.submits++; }, writeBuffer(b, o, d, s = 0, n) { const el = d.BYTES_PER_ELEMENT || 1; count.wrote += n != null ? n * el : (d.byteLength ?? d.length * el) - s * el; count.writes++; }, writeTexture() {}, copyExternalImageToTexture() {}, async onSubmittedWorkDone() {} };
  const pipeline = () => ({ getBindGroupLayout: () => nothing }), device = { features, limits, queue, lost: new Promise(() => {}), adapterInfo: { vendor: 'paper', architecture: 'none', device: '', description: 'a card made of paper' }, createBuffer: (d) => new Buffer_(d), createTexture: (d) => new Texture_(d), createSampler: () => ({}), createShaderModule: (d) => { count.shaders++; count.each_shader?.(d); return { getCompilationInfo: async () => ({ messages: [] }) }; }, createRenderPipeline: () => { count.pipes++; return pipeline(); }, createRenderPipelineAsync: async () => { count.pipes++; return pipeline(); }, createComputePipeline: pipeline, createComputePipelineAsync: async () => pipeline(), createBindGroupLayout: () => ({}), createPipelineLayout: () => ({}), createBindGroup: () => { count.groups++; return {}; }, createCommandEncoder: encoder, createRenderBundleEncoder: () => new Bundle_(), createQuerySet: () => ({ destroy() {} }), pushErrorScope() {}, popErrorScope: async () => null, addEventListener() {}, removeEventListener() {}, destroy() {} };
  return { requestAdapter: async () => ({ features, limits, info: device.adapterInfo, isFallbackAdapter: false, requestDevice: async () => device }), getPreferredCanvasFormat: () => 'bgra8unorm', device, wgslLanguageFeatures: new Set() };
}

// ---- the page: as much of one as the engine asks for
function page(gpu, o) {
  const put = (k, v) => Object.defineProperty(globalThis, k, { value: v, configurable: true, writable: true }), nop = () => {};
  const element = (tag) => ({ tagName: String(tag).toUpperCase(), style: { setProperty: nop }, dataset: {}, classList: { add: nop, remove: nop, toggle: nop, contains: () => false }, width: o.width, height: o.height, clientWidth: o.width, clientHeight: o.height, addEventListener: nop, removeEventListener: nop, setAttribute: nop, append: nop, remove: nop, getBoundingClientRect: () => ({ left: 0, top: 0, right: o.width, bottom: o.height, width: o.width, height: o.height }),
    getContext: (kind) => (kind === 'webgpu' ? { configure: nop, unconfigure: nop, getCurrentTexture: () => (o.screen ||= gpu.device.createTexture({ size: [o.width, o.height], format: 'bgra8unorm', label: 'screen' })) } : { drawImage: nop, putImageData: nop, createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }), getImageData: (x, y, w, h) => ({ data: new Uint8ClampedArray(w * h * 4).fill(128) }) }), toDataURL: () => 'data:,' });
  put('navigator', { gpu, userAgent: 'paper', getGamepads: () => [], maxTouchPoints: 0 }); put('innerWidth', o.width); put('innerHeight', o.height); put('devicePixelRatio', o.dpr || 1);
  put('matchMedia', () => ({ matches: !!o.phone, addEventListener: nop })); put('addEventListener', nop); put('removeEventListener', nop); put('requestAnimationFrame', (f) => { o.asked.push(f); return o.asked.length; }); put('cancelAnimationFrame', nop); put('window', globalThis); put('self', globalThis);
  put('document', { createElement: element, createElementNS: (_, t) => element(t), addEventListener: nop, removeEventListener: nop, hidden: false, body: element('body'), documentElement: element('html') });
  put('OffscreenCanvas', class { constructor(w, h) { Object.assign(this, element('canvas'), { width: w, height: h }); } });
  // a picture is as big as its file says and holds nothing
  put('createImageBitmap', async (b, a = {}) => { const d = new DataView(await b.arrayBuffer()); let w = 4, h = 4; if (d.byteLength > 24 && d.getUint32(0) === 0x89504E47) { w = d.getUint32(16); h = d.getUint32(20); } else if (d.byteLength > 4 && d.getUint16(0) === 0xFFD8) for (let i = 2; i + 9 < d.byteLength;) { if (d.getUint8(i) !== 0xFF) { i++; continue; } const m = d.getUint8(i + 1); if (m >= 0xC0 && m <= 0xCF && m !== 0xC4 && m !== 0xC8 && m !== 0xCC) { h = d.getUint16(i + 5); w = d.getUint16(i + 7); break; } if (m === 0xFF) { i++; continue; } i += m === 0xD8 || (m >= 0xD0 && m <= 0xD7) ? 2 : 2 + d.getUint16(i + 2); } return { width: a.resizeWidth || w, height: a.resizeHeight || h, close: nop }; });
  const fetched = globalThis.fetch; put('fetch', async (u, q) => { const s = String(u?.url || u); if (/^(https?|data|blob):/.test(s)) return fetched(u, q); const f = path.join(o.root, s.split('?')[0]); return fs.existsSync(f) ? new Response(fs.readFileSync(f), { headers: { 'content-type': 'application/octet-stream' } }) : new Response('', { status: 404 }); });
  return element('canvas');
}

export async function paper(o = {}) {
  o = { root: HERE, width: 1920, height: 1080, quality: 'high', asked: [], ...o }; hook(o.root);
  const count = { passes: [], submits: 0, copies: 0, wrote: 0, writes: 0, bytes: 0, buffers: 0, texels: 0, textures: 0, shaders: 0, pipes: 0, groups: 0, each: null }, gpu = card(count), canvas = page(gpu, o), at = (f) => import(pathToFileURL(path.join(o.root, f)).href);
  const { createEngine } = await at('engine/engine.js'), { catalog, createStore } = await at('engine/world.js'), { createScene } = await at('engine/scene.js'), { TEMPLATES } = await at('games/index.js');
  const E = await createEngine({ canvas, quality: o.quality, off: o.off || [], soft: false, input: { mode: 'edit' }, onError: (m) => console.error(m), ...(o.engine || {}) });
  const manifest = await E.assets.loadManifest('assets/manifest.json'), cat = catalog(manifest); E.sets.know(manifest.sets); E.heroes.know(manifest.heroes); E.people.know(manifest.people);
  const store = createStore(TEMPLATES.find((t) => t.id === 'slab').make(cat), cat), scene = createScene(E, store), wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const P = { E, store, scene, count, manifest, cat, TEMPLATES,
    // a world, with everything it is made of here
    async open(id, doc) { scene.stop(); store.replace(doc || TEMPLATES.find((t) => t.id === id).make(cat)); await P.arrive(); return P; },
    async arrive() { for (let i = 0; i < 1200 && (scene.waiting().length || E.assets.held.arriving || E.people.coming() || E.entities.some((e) => !e.parts && !e.mesh)); i++) await wait(20); await wait(20); if (scene.waiting().length) throw new Error('it did not arrive: ' + JSON.stringify(E.sets.progress(scene.waiting()[0]))); },
    play(on) { if (on) scene.play(); else scene.stop(); return P.arrive(); },
    look(cam) { E.fixedCam = cam; },
    // one frame: what it handed over, and how long the page was at it
    // (three.js counts frames in a loop of its own, which is given its turn first, as in a page)
    frame(dt = 1 / 60) { for (const f of o.asked.splice(0)) f(performance.now()); count.passes = []; count.copies = count.wrote = count.writes = 0; const t = performance.now(); E.advance(dt, dt); const ms = performance.now() - t, L = count.passes; return { ms, draws: L.reduce((s, p) => s + p.draws + (p.drawn || 0), 0), tris: L.reduce((s, p) => s + p.tris, 0), copies: count.copies, wrote: count.wrote, passes: L }; } };
  return P;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [, , worlds = 'yard', quality = 'high', off = ''] = process.argv, P = await paper({ quality, off: off.split(',').filter(Boolean), root: process.env.ROOT || HERE, ...(process.env.PHONE ? { phone: true, width: 585, height: 1266 } : {}) }), { E } = P;
  for (const id of worlds.split(',')) {
    await P.open(id); await P.play(true); for (let i = 0; i < 4; i++) P.frame();
    const c = E.cam, from = { eye: null }; for (const turn of [0, 1, 2, 3]) { E.cam.yaw = (P.yaw0 ??= c.yaw) + turn * Math.PI / 2; let f; const ms = []; for (let i = 0; i < 12; i++) { f = P.frame(); if (i > 3) ms.push(f.ms); } ms.sort((a, b) => a - b);
      console.log(`${id.padEnd(9)} side ${turn}  draws ${String(f.draws).padStart(4)}  ktris ${String(Math.round(f.tris / 1000)).padStart(5)}  page ${ms[ms.length >> 1].toFixed(1)} ms  passes ${f.passes.length}`); if (process.env.PASSES) for (const p of f.passes) console.log(`     ${p.what.padEnd(34)} ${p.name.slice(0, 26).padEnd(26)} draws ${String(p.draws).padStart(4)} ktris ${(p.tris / 1000).toFixed(1).padStart(7)}`); }
    delete P.yaw0; await P.play(false);
  }
  process.exit(0);
}

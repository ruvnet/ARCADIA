// A graphics card that says yes to everything and draws nothing, for checks without a screen: three.js writes its shaders to it, and they can be
// read. It says nothing of how a picture looks, or whether a real compiler takes the code; it does find what cannot even be written down.
//   const { THREE, TSL, renderer, codes, said } = await standIn({ gl: false });     // codes: every shader as it is written, { code, frag }; said: warnings and errors
import { registerHooks } from 'node:module';
const V = new URL('../vendor/three/', import.meta.url).href, BARE = { three: 'three.webgpu.js', 'three/webgpu': 'three.webgpu.js', 'three/tsl': 'three.tsl.js' };
registerHooks({ resolve(name, ctx, next) { const at = BARE[name] || (name.startsWith('three/addons/') ? 'addons/' + name.slice(13) : null); return at ? { url: V + at, shortCircuit: true, format: 'module' } : next(name, ctx); } });

const yes = (over = {}) => new Proxy(function () {}, { get: (t, k) => (k in over ? over[k] : k === 'then' || k === Symbol.iterator ? undefined : k === Symbol.toPrimitive ? () => 0 : (over[k] = yes())), apply: () => yes(), set: (t, k, v) => { over[k] = v; return true; } });
function page() {
  const G = globalThis; G.self ??= G; G.window ??= G; G.requestAnimationFrame ??= () => 1; G.cancelAnimationFrame ??= () => {};
  for (const k of ['GPURenderBundleEncoder', 'GPUBuffer', 'GPUTexture', 'GPUTextureView', 'GPUSampler', 'GPUDevice', 'GPUExternalTexture', 'ImageBitmap', 'HTMLImageElement', 'HTMLCanvasElement', 'HTMLVideoElement', 'OffscreenCanvas', 'VideoFrame', 'ImageData']) G[k] ??= class {};
  const bits = (names) => Object.fromEntries(names.split(' ').map((k, i) => [k, 1 << i])); G.GPUShaderStage ??= bits('VERTEX FRAGMENT COMPUTE'); G.GPUBufferUsage ??= bits('MAP_READ MAP_WRITE COPY_SRC COPY_DST INDEX VERTEX UNIFORM STORAGE INDIRECT QUERY_RESOLVE'); G.GPUTextureUsage ??= bits('COPY_SRC COPY_DST TEXTURE_BINDING STORAGE_BINDING RENDER_ATTACHMENT'); G.GPUMapMode ??= { READ: 1, WRITE: 2 }; G.GPUColorWrite ??= { ALL: 15 };
}
function webgpu(codes) {
  return yes({ features: new Set(), limits: { maxUniformBufferBindingSize: 65536, maxSampledTexturesPerShaderStage: 16, maxColorAttachmentBytesPerSample: 32 }, lost: new Promise(() => {}), addEventListener() {}, pushErrorScope() {}, popErrorScope: async () => null, createRenderPipelineAsync: async () => yes(),
    createShaderModule: ({ code }) => { codes.push({ code, frag: code.includes('@fragment') }); return yes({ getCompilationInfo: async () => ({ messages: [] }) }); }, createBuffer: ({ size, label }) => yes({ size, label, getMappedRange: (a = 0, n = size - a) => new ArrayBuffer(n), unmap() {}, destroy() {} }) });
}
function webgl(codes) {
  const names = {}, has = {}; let next = 30000; const constant = (k) => typeof k === 'string' && /^[A-Z0-9_]+$/.test(k), extension = () => new Proxy({}, { get: (t, k) => (constant(k) ? (names[k] ??= next++) : () => {}) });
  const ask = { shaderSource: (s, code) => { codes.push({ code, frag: !code.includes('gl_Position') }); }, getExtension: extension, getSupportedExtensions: () => [], getContextAttributes: () => ({ alpha: true }), getShaderPrecisionFormat: () => ({ precision: 23 }), isContextLost: () => false, getShaderInfoLog: () => '', getProgramInfoLog: () => '', getUniformBlockIndex: () => 0, getAttribLocation: () => 0, checkFramebufferStatus: () => names.FRAMEBUFFER_COMPLETE,
    getShaderParameter: () => true, getProgramParameter: (p, w) => (w === names.ACTIVE_UNIFORMS || w === names.ACTIVE_ATTRIBUTES ? 0 : true), getParameter: (w) => (w === names.VERSION ? 'WebGL 2.0' : w === names.MAX_TEXTURE_IMAGE_UNITS ? 16 : w === names.SCISSOR_BOX || w === names.VIEWPORT ? [0, 0, 640, 400] : 16384) };
  return new Proxy(has, { get: (t, k) => (k in t ? t[k] : constant(k) ? (names[k] ??= next++) : typeof k !== 'string' || k === 'then' ? undefined : (t[k] = ask[k] || (/^(create|getUniformLocation|fenceSync)/.test(k) ? () => ({}) : () => undefined))), set: (t, k, v) => { t[k] = v; return true; } });
}
export async function standIn({ gl = false } = {}) {
  page(); const codes = [], said = [], text = (a) => a.map((x) => x?.stack || x).join(' '); console.warn = (...a) => { said.push(text(a)); }; console.error = (...a) => { said.push('ERROR ' + text(a)); };
  const THREE = await import('three/webgpu'), TSL = await import('three/tsl'), canvas = { width: 640, height: 400, clientWidth: 640, clientHeight: 400, style: {}, addEventListener() {}, removeEventListener() {}, getContext: () => yes({ getCurrentTexture: () => yes() }) };
  const renderer = new THREE.WebGPURenderer(gl ? { canvas, context: webgl(codes), forceWebGL: true } : { canvas, device: webgpu(codes) }); await renderer.init(); return { THREE, TSL, renderer, codes, said };
}

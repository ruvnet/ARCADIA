// three.js, as the engine sees it. THREE is the WebGPU build (it falls back to WebGL 2 by itself where there is no WebGPU); TSL is
// its shading language. The page's import map says where 'three/...' lives: vendor/three when served locally or packaged, the
// same version on a CDN when the studio runs as an artifact (MIT, (c) three.js authors).
export * as THREE from 'three/webgpu';
export * as TSL from 'three/tsl';

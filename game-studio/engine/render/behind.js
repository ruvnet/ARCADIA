// What has been drawn so far, behind the thing that is being drawn now: for water, and for whatever else is looked through. There is one
// copy of the picture and one of its depth, whoever asks. (three.js by itself keeps a copy of the depth for each place in a shader that asks
// for it, takes each of them every frame, makes new ones whenever the shader is built again, and lets go of none.)
import { TSL } from './lib.js';
const { viewportDepthTexture, viewportSharedTexture, linearDepth, screenUV } = TSL;

let depth = null;
export const depthBehind = (uv) => { if (!depth) { depth = viewportDepthTexture(); const one = depth.value; depth._cacheTextures = { has: () => true, get: () => one, set() {} }; } return depth.sample(uv); };      // 0..1, as the screen has it: perspectiveDepthToViewZ makes metres of it
export const pictureBehind = (uv) => viewportSharedTexture(uv);
// where to look for what is seen bent: there, unless what stands there is nearer than what it is seen through; then straight on
export const bentTo = (uv) => linearDepth(depthBehind(uv)).sub(linearDepth()).lessThan(0).select(screenUV, uv);
// They are as large as the window. Whoever looked through something and is gone lets go of them; if anybody still does, they are made again with the next frame.
export const letGo = () => { if (depth) { depth.value.dispose(); viewportSharedTexture().value.dispose(); } };

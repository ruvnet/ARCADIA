// The four-legged skeleton as the engine has it (engine/animal/skeleton.js), for rig.py: names and parents.
import { BONES, BONE } from '../../engine/animal/skeleton.js';
console.log(JSON.stringify({ names: BONES.map((b) => b[0]), parents: BONES.map((b) => (b[1] == null ? -1 : BONE[b[1]])) }));

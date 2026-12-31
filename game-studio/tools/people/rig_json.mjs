// The skeleton as the engine has it (engine/figure/rig.js), for rig.py: names, parents and places.
import { makeRig } from '../../engine/figure/rig.js';
const R = makeRig(); console.log(JSON.stringify({ names: R.bones.map((b) => b.name), bones: R.bones.map((b) => ({ name: b.name, parent: b.parent, pos: b.pos })) }));

// The sun's cascades are three's own (CSMShadowNode). It makes the few numbers that a surface asks them for (where one map ends and the
// next begins) anew for every surface it is built into. Three can hand all surfaces of a pass one shared block of numbers, the camera,
// the sun, the haze, but only if every surface asks for the very same ones: with one of its own, each kept a block to itself, filled
// and sent again for every one of them in every pass. Measured in the depot at high: 1,149 sends a frame, of which 1,000 were these.
// So what the cascades ask for is made once.
import { CSMShadowNode } from 'three/addons/csm/CSMShadowNode.js';

export class Cascades extends CSMShadowNode {
  _setupFade() { return (this.asked ||= super._setupFade()); }
  _setupStandard() { return (this.askedPlain ||= super._setupStandard()); }
}

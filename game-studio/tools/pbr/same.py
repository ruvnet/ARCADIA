"""The Python half of same.mjs: one picture through each step that both forms take, every result left as raw float32 for the other half to read.

  python tools/pbr/same.py <picture.png> <folder> [size]"""
import sys, os, json
import numpy as np
import cv2
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import pbr as P

a = cv2.imread(sys.argv[1], cv2.IMREAD_COLOR); to = sys.argv[2]; N = int(sys.argv[3]) if len(sys.argv) > 3 else 512; os.makedirs(to, exist_ok=True)
p = cv2.resize(a, (N, N), interpolation=cv2.INTER_AREA)[..., ::-1]; left = {}
rgba = np.dstack([p, np.full((N, N), 255, np.uint8)]).astype(np.uint8); rgba.tofile(os.path.join(to, 'in.rgba')); p = p.astype(np.float32) / 255
def keep(name, x): x = np.ascontiguousarray(x, np.float32); x.tofile(os.path.join(to, name + '.f32')); left[name] = list(x.shape)
keep('even', P.even(p, 0.85, 0.2)); keep('heal', P.heal(p)); cut, did = P.join(p, 'cut', 0.7); keep('cut', cut); keep('lift', P.lift(p, 0.4, 3.0)); v = P.luma(p)
keep('bands', P.bands(v, [0.4, 0.7, 0.7, 0.4, 0.1], 0.4)); keep('climb', P.climb(v)); h = P.settle(P.bands(v, [0.4, 0.7, 0.7, 0.4, 0.1])); keep('settle', h); keep('lean', P.lean(h, 0.006, 1.0)[..., :2]); keep('shut', P.shut(h, 0.006, 1.0))
json.dump({'size': N, 'meets': P.meets(p), 'shapes': left}, open(os.path.join(to, 'same.json'), 'w'))

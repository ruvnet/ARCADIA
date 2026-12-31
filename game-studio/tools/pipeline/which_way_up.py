# Which way up is the relief of a model's normal picture? Some makers let green point up the picture (as glTF asks), some down it. Lit the wrong way round, a groove
# looks like a ridge. The picture says it itself: it was made from one surface, so how much x-lean changes going down it must match how much y-lean changes going
# across it, with one sign for the one custom and the other for the other. This asks every model of the shelf and writes "up": 1 beside those whose green points up
# (engine/assets.js, render/materials.js). Where a picture is too smooth to say, glTF's custom is taken.      python3 tools/pipeline/which_way_up.py [--dry]
import json, os, sys
import numpy as np
from PIL import Image
root = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..'); dry = '--dry' in sys.argv; seen = {}
def lean(p):
    if p not in seen:
        im = np.asarray(Image.open(os.path.join(root, p)).convert('RGB'), dtype=np.float32) / 255 - 0.5; r, g = im[..., 0], im[..., 1]      # (at its own size: smoothed, the orange said the opposite)
        a, b = r[2:, 1:-1] - r[:-2, 1:-1], g[1:-1, 2:] - g[1:-1, :-2]; aa, bb = np.abs(a), np.abs(b); m = (aa > 0.015) & (bb > 0.015) & (aa < 0.3) & (bb < 0.3)      # (steps larger than that are where two pieces of the picture meet)
        seen[p] = 0.0 if m.sum() < 600 else float((a[m] * b[m]).sum() / np.sqrt((a[m] ** 2).sum() * (b[m] ** 2).sum()))
    return seen[p]
man = json.load(open(os.path.join(root, 'assets/manifest.json'))); turned = []; down = []; said = []
for n in sorted(man['assets']):
    f = os.path.join(root, 'assets', n + '.json')
    if not os.path.exists(f): continue
    j = json.load(open(f)); did = False
    for q in j['parts']:
        m = q['material']; t = m.get('normal')
        if t is None: continue
        v = lean(j['images'][t]); said.append((round(v, 3), n)); up = n.startswith('gen_') or v < 0.085      # (what is generated all comes from one maker, whose green points up)
        if up and not m.get('up'): m['up'] = 1; did = True
        if not up:
            down.append(n)
            if m.pop('up', None): did = True
    if did:
        turned.append(n)
        if not dry: json.dump(j, open(f, 'w'), separators=(',', ':'), ensure_ascii=False)
print('lean:', ' '.join(f'{n} {v}' for v, n in sorted(set(said)) if not n.startswith('gen_')))
print('changed:', ' '.join(turned)); print('green points down:', ' '.join(sorted(set(down))))

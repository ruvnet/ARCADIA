# Which part of a model's picture is its paint, so that it can be had in another colour (engine/render/materials.js dyed, the same way people's clothes are dyed).
# A line for each: what the paint is called, the direction its colour lies in (as a share of all its light), and from which share on it counts. The mean colour of
# what counts is worked out from the triangles, by the area they have on the model, and is written with the rest beside the material and into the list of models.
#   python3 tools/pipeline/paint.py [--look <out.jpg>]      (--look: the pictures with what is not paint made grey, to judge the bounds by)
import json, os, sys
import numpy as np
from PIL import Image
root = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..'); TEAL, RED, GREEN, GOLD = [-1, .5, .5], [1, -.5, -.5], [-.5, 1, -.5], [.5, .3, -1]
PAINT = { 'gen_racer': ('Bodywork', TEAL, .10, .22), 'gen_van': ('Lower half', TEAL, .10, .22), 'gen_tractor': ('Bodywork', RED, .42, .62), 'gen_seaplane': ('Stripe and tail', RED, .40, .60), 'gen_tug': ('Hull', GREEN, .06, .14),
  'gen_letterbox': ('Box', RED, .30, .48), 'gen_armchair': ('Cover', GOLD, .30, .46), 'gen_chest': ('Boards', TEAL, .05, .14) }
to = lambda c: np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)
man_at = os.path.join(root, 'assets/manifest.json'); man = json.load(open(man_at)); looks = []
for n, (label, axis, lo, hi) in PAINT.items():
    f = os.path.join(root, 'assets', n + '.json'); j = json.load(open(f)); im = np.asarray(Image.open(os.path.join(root, j['images'][j['parts'][0]['material']['albedo']])).convert('RGB'), dtype=np.float32) / 255; c = to(im); share = (c @ np.array(axis, np.float32)) / (c.sum(-1) + .002); k = np.clip((share - lo) / (hi - lo), 0, 1); k = k * k * (3 - 2 * k)
    used = k > 0.6; mean = c[used].mean(0) if used.sum() > 200 else None; print(n, f'{used.mean() * 100:.0f}% of the picture', None if mean is None else [round(float(v), 4) for v in mean])
    if mean is None: continue
    P = { 'label': label, 'axis': axis, 'lo': lo, 'hi': hi, 'mean': [round(float(v), 4) for v in mean] }; man['assets'][n]['paint'] = P
    for q in j['parts']: q['material']['paint'] = { a: P[a] for a in ('axis', 'lo', 'hi', 'mean') }
    if '--dry' not in sys.argv: json.dump(j, open(f, 'w'), separators=(',', ':'), ensure_ascii=False)
    g = im.mean(-1, keepdims=True) * 0.5 + 0.1; looks.append((im * k[..., None] + g * (1 - k[..., None])))
if '--dry' not in sys.argv: json.dump(man, open(man_at, 'w'), separators=(',', ':'), ensure_ascii=False)
if '--look' in sys.argv:
    s = 400; W = Image.new('RGB', (s * 4, s * ((len(looks) + 3) // 4))); [W.paste(Image.fromarray((np.clip(v, 0, 1) * 255).astype(np.uint8)).resize((s, s), Image.LANCZOS), ((i % 4) * s, i // 4 * s)) for i, v in enumerate(looks)]; W.save(sys.argv[sys.argv.index('--look') + 1], quality=85)

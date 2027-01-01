"""The figure's pictures at the sizes a page takes, and the surface's arrays as plain files for pack.mjs.   python pictures.py <thinned> <rigged> <out folder> [size]"""
import sys, os, glob, json, cv2, numpy as np
thin, rig, out = sys.argv[1:4]; size = int(sys.argv[4]) if len(sys.argv) > 4 else 2048; os.makedirs(out, exist_ok=True)
fit = lambda im, s: cv2.resize(im, (s, s), interpolation=cv2.INTER_AREA) if im.shape[0] != s else im
save = lambda name, im, q, full=False: cv2.imwrite(f'{out}/{name}', im, [1, q] + ([cv2.IMWRITE_JPEG_SAMPLING_FACTOR, 0x111111] if full else []))
info = json.load(open(rig + '/person.json')); lift = info.get('material', {}).get('lift', 1); G = np.array([.0722, .7152, .2126], np.float32)      # (b, g, r)
color, orm = cv2.imread(glob.glob(thin + '/Color*.jpg')[0]), cv2.imread(glob.glob(thin + '/ORM*.jpg')[0])
to = lambda c: np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4); back = lambda c: np.where(c <= .0031308, c * 12.92, 1.055 * np.maximum(c, 1e-9) ** (1 / 2.4) - .055)
if lift != 1:      # A generator paints its shadows into the colours, so they come out darker than the stuff is: the dark parts are raised by this much, white stays white.
    TO = to(np.arange(256, dtype=np.float32) / 255).astype(np.float32); color = fit(color, max(size, 2048)); lin = TO[color]; y = np.maximum(1e-5, lin @ G); color = np.clip(np.round(back(np.clip(lin * (lift / (1 + (lift - 1) * y))[:, :, None], 0, 1)) * 255), 0, 255).astype(np.uint8)
if info.get('cloth'):      # what colour the clothes are now, on the average of their surface
    d = np.load(rig + '/lod0.npz'); T = d['P'][d['I']].astype(float); A = np.linalg.norm(np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]), axis=1); u = d['U'][d['I']].mean(1); h = color.shape[0]
    c = to(color[np.clip((u[:, 1] * h).astype(int), 0, h - 1), np.clip((u[:, 0] * h).astype(int), 0, h - 1)][:, ::-1].astype(float) / 255); C = info['cloth']; k = c @ np.array(C['axis'], float) / (c.sum(1) + .002) > (C['lo'] + C['hi']) / 2 + .02; C['mean'] = [round(float(v), 4) for v in np.average(c[k], axis=0, weights=A[k])]; json.dump(info, open(rig + '/person.json', 'w')); print('clothes', C['mean'], round(float(A[k].sum() / A.sum()), 3), 'of the surface')
nm = thin + '/hero_normal.png'; nm = nm if os.path.exists(nm) else glob.glob(thin + '/NormalGL*.png')[0]
n = cv2.imread(nm).astype(np.float32) / 127.5 - 1      # (b, g, r: z first)
# A ray from the thinned surface to the full one can find a neighbour's back instead (between two straws, inside a fold): such a spot
# leans far over. It is better flat than wrong.
w = np.clip((n[:, :, 0] - .1) / .4, 0, 1)[:, :, None]; w = w * w * (3 - 2 * w); n = n * w + np.array([1, 0, 0], np.float32) * (1 - w); print('leaning too far', round(float((w[:, :, 0] < .5).mean()) * 100, 2), '% of the sheet')
for s, end in ((size, ''), (size // 2, '_s')):      # (_s: for a phone)
    save(f'color{end}.jpg', fit(color, s), 88); save(f'orm{end}.jpg', fit(orm, s // 2), 86); m = fit(n, s); m = m / np.maximum(1e-6, np.linalg.norm(m, axis=2, keepdims=True)); save(f'normal{end}.jpg', np.clip(np.round((m + 1) * 127.5), 0, 255).astype(np.uint8), 87, True)
for f in glob.glob(rig + '/lod?.npz'):
    d = np.load(f)
    for k in 'PNUJWI': d[k].tofile(f.replace('.npz', f'.{k}.bin'))
print(os.path.basename(nm), {f: os.path.getsize(f'{out}/{f}') for f in sorted(os.listdir(out))})

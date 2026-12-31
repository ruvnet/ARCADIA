"""The animal's pictures at the sizes a page takes, and the surface's arrays as plain files for pack.mjs.   python pictures.py <thinned> <rigged> <out folder>"""
import sys, os, glob, json, cv2, numpy as np
thin, rig, out = sys.argv[1:4]; os.makedirs(out, exist_ok=True); fit = lambda im, s: cv2.resize(im, (s, s), interpolation=cv2.INTER_AREA) if im.shape[0] != s else im
save = lambda name, im, q, full=False: cv2.imwrite(f'{out}/{name}', im, [1, q] + ([cv2.IMWRITE_JPEG_SAMPLING_FACTOR, 0x111111] if full else []))
color, orm, n = cv2.imread(thin + '/Color.jpg'), cv2.imread(thin + '/ORM.jpg'), cv2.imread(thin + '/NormalGL.png').astype(np.float32) / 127.5 - 1
for s, end, q in ((2048, '', 91), (1024, '_s', 91)):      # (_s: for a phone)
    save(f'color{end}.jpg', fit(color, s), q); save(f'orm{end}.jpg', fit(orm, s // 2), 88); m = fit(n, s); m = m / np.maximum(1e-6, np.linalg.norm(m, axis=2, keepdims=True)); save(f'normal{end}.jpg', np.clip(np.round((m + 1) * 127.5), 0, 255).astype(np.uint8), 90, s != 2048)
for f in glob.glob(rig + '/lod?.npz') + glob.glob(rig + '/bare.npz'):
    d = np.load(f)
    for k in 'PNUJWID': d[k].tofile(f.replace('.npz', f'.{k}.bin'))
print({f: os.path.getsize(f'{out}/{f}') for f in sorted(os.listdir(out))})

# bake.py: carries the paint of a picture (front and side, drawn over our own grey picture of the body) onto the body's own paint sheet.
import sys, numpy as np, cv2
sys.path.insert(0, '/home/claude/kit/tools'); from raster import *
# bake.py picture size [name]: with a name, the picture was painted over sheet.py's sheet of that name, and the body is shaped as it was there
T = int(sys.argv[2]) if len(sys.argv) > 2 else 2048; NAME = sys.argv[3] if len(sys.argv) > 3 else ''; TAG = '-' + NAME if NAME else ''; b = np.load('/home/claude/kit/build/base.npz'); V, F, pv, puv, I0, Nv = b['V'], b['F'], b['pv'], b['puv'], b['I0'], b['N']; r = np.load(f'/home/claude/kit/out/face-ref{TAG}.npz')
if NAME:
    from shape import Kit, normals
    k_ = Kit(2, ident=np.load('/home/claude/kit/out/neutral.npz')['ident']); V = k_.made(ident=r['shape'])[0]; Nv = normals(V, F)
r = r; P, Nn, Tr, Ts = r['P'], r['N'], r['T'], r['Tside']; W1, H1, half = int(r['W1']), int(r['H1']), float(r['half'])
pic = cv2.imread(sys.argv[1]).astype(np.float32)[..., ::-1] / 255; k = pic.shape[0] / H1; assert abs(pic.shape[1] / (2 * W1) - k) < .01
tri, bary, _ = raster(puv * T, np.zeros(len(puv)), I0, T, T, cull=False); on = tri >= 0; t = np.maximum(tri, 0); pos = (V[pv][I0[t]] * bary[..., None]).sum(2); nrm = (Nv[pv][I0[t]] * bary[..., None]).sum(2); nrm /= np.maximum(np.linalg.norm(nrm, axis=2, keepdims=True), 1e-9)
acc = np.zeros((T, T, 3)); wsum = np.zeros((T, T))
def take(view, tris, panel, mirror, power=2.0):
    XY, Z = view.to(P); _, _, zb = raster(XY, Z, tris, W1, H1); q = pos.reshape(-1, 3) * ([-1, 1, 1] if mirror else [1, 1, 1]); n = nrm.reshape(-1, 3) * ([-1, 1, 1] if mirror else [1, 1, 1]); xy, z = view.to(q); nz = view.dirs(n)[:, 2]
    xi = np.clip(xy[:, 0].astype(int), 0, W1 - 1); yi = np.clip(xy[:, 1].astype(int), 0, H1 - 1); inside = (xy[:, 0] > 2) & (xy[:, 0] < W1 - 3) & (xy[:, 1] > 2) & (xy[:, 1] < H1 - 3); zmax = np.maximum.reduce([zb[np.clip(yi + dy, 0, H1 - 1), np.clip(xi + dx, 0, W1 - 1)] for dy in (-1, 0, 1) for dx in (-1, 0, 1)])
    w = np.clip(nz, 0, 1) ** power * inside * (z > zmax - .0035) * (nz > .22); c = sample(pic, (xy[:, 0] + panel * W1) * k, xy[:, 1] * k); return c.reshape(T, T, 3), w.reshape(T, T)
c0, c1 = r['c0'], r['c1']; front = View(0, 0, c0, half, W1, H1); side = View(-np.pi / 2, 0, c1, half, W1, H1)
for (view, tris, panel, mirror, gate) in ((front, Tr, 0, False, None), (side, Ts, 1, False, pos[..., 0] < 0), (side, Ts, 1, True, pos[..., 0] > 0)):
    c, w = take(view, tris, panel, mirror); w = w * on * (1 if gate is None else gate); acc += c * w[..., None]; wsum += w
got = wsum > 1e-4; col = acc / np.maximum(wsum, 1e-9)[..., None]; print('texels on the body', int(on.sum()), 'painted from the picture', int((got & on).sum()))
np.savez_compressed(f'/home/claude/kit/build/bake{TAG}.npz', col=col.astype(np.float32), w=wsum.astype(np.float32), on=on, pos=pos.astype(np.float32), nrm=nrm.astype(np.float32), tri=tri, bary=bary.astype(np.float16))
vis = np.where(got[..., None], col, 0.2); cv2.imwrite(f'/home/claude/kit/out/bake-raw{TAG}.jpg', (cv2.resize(vis[:T // 2 + 60, :T // 2 + 20], None, fx=.75, fy=.75, interpolation=cv2.INTER_AREA)[..., ::-1] * 255).astype(np.uint8), [cv2.IMWRITE_JPEG_QUALITY, 86])

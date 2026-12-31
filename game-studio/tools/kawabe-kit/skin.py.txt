# skin.py: the body's paint sheet. The head and neck come from the picture carried over by bake.py; the rest of the skin is made here to match it; and an under-shirt and
# under-trousers are painted on, so that the body is never drawn bare. Beside the paint goes a sheet of masks: red = cloth, green = eyebrows, blue = lips and nails.
import sys, numpy as np, cv2
sys.path.insert(0, '/home/claude/kit/tools'); from raster import *; from shape import B
# skin.py [name]: with a name, another face (bake.py picture size name): only the head and neck are written, as a patch to lay over the first sheet, toned to match it
NAME = sys.argv[1] if len(sys.argv) > 1 else ''
d = np.load('/home/claude/kit/build/bake.npz'); col, w, on, pos, nrm, tri = d['col'].astype(np.float32), d['w'], d['on'], d['pos'], d['nrm'], d['tri']
if NAME: d2 = np.load(f'/home/claude/kit/build/bake-{NAME}.npz'); col, w = d2['col'].astype(np.float32), d2['w']
d = d; b = np.load('/home/claude/kit/build/base.npz'); V, pv, puv, I0, Wt, G = b['V'], b['pv'], b['puv'], b['I0'], b['W'], b['G']; T = col.shape[0]
got = (w > 1e-4) & on; lum = lambda c: c @ np.array([.3, .59, .11], np.float32)
# ---- the weights of a few groups of joints, at every texel (taken from the triangle's nearest corner: enough for soft masks)
t = np.maximum(tri, 0); bary = d['bary'].astype(np.float32); cors = I0[t]
bw = lambda names: (Wt[pv][:, [B[n] for n in names]].sum(1)[cors] * bary).sum(2)
ARM = bw([s + n for s in ('Left', 'Right') for n in ('Arm', 'ForeArm', 'Hand', 'Fingers', 'Tips')]); HAND = bw([s + n for s in ('Left', 'Right') for n in ('Hand', 'Fingers', 'Tips')]); LEG = bw([s + n for s in ('Left', 'Right') for n in ('UpLeg', 'Leg', 'Foot', 'ToeBase')]); FOOT = bw([s + n for s in ('Left', 'Right') for n in ('Foot', 'ToeBase')]); TIPS = bw(['LeftTips', 'RightTips']); HEAD = bw(['Head', 'neck'])
x, y, z = pos[..., 0], pos[..., 1], pos[..., 2]; sm = lambda a, b_, v: np.clip((v - a) / (b_ - a), 0, 1) ** 2 * (3 - 2 * np.clip((v - a) / (b_ - a), 0, 1))
# ---- the head: take some of the picture's own light and shade out again (the game lights the body itself)
face = spread(col, got); L = lum(face); solid = got & (w > .12)
# (its broad light and shade are found on the body itself, from point to neighbouring point, not on the flat sheet: there the back of the head is cut in two and each half would be judged alone)
nv = len(V); acc = np.zeros(nv); cnt = np.zeros(nv); tg = tri[got]; cor = pv[I0[tg]]
for c in range(3): np.add.at(acc, cor[:, c], L[got]); np.add.at(cnt, cor[:, c], 1)
has = cnt > 0; val = np.where(has, acc / np.maximum(cnt, 1), 0); Fv = pv[I0]; nb = np.zeros(nv); wsum_ = np.zeros(nv)
for it in range(70):
    nb[:] = 0; wsum_[:] = 0
    for a_, b_ in ((0, 1), (1, 2), (2, 0)):
        for p_, q_ in ((a_, b_), (b_, a_)): np.add.at(nb, Fv[:, p_], val[Fv[:, q_]] * has[Fv[:, q_]]); np.add.at(wsum_, Fv[:, p_], has[Fv[:, q_]] * 1.0)
    new = np.where(wsum_ > 0, nb / np.maximum(wsum_, 1e-9), val); val = np.where(has, .5 * val + .5 * new, new); has = has | (wsum_ > 0)
low = np.maximum((val[pv][cors] * bary).sum(2), .05).astype(np.float32)
# (and where no picture reached, the back of the head and its crown, colour flows in over the body from where one did, with the forehead's grain laid on it)
vc = np.zeros((nv, 3)); vn = np.zeros(nv); ts = tri[solid]; cs = pv[I0[ts]]
for c in range(3): np.add.at(vc, cs[:, c], face[solid]); np.add.at(vn, cs[:, c], 1)
hv = vn > 0; vc = np.where(hv[:, None], vc / np.maximum(vn, 1)[:, None], 0)
for it in range(160):
    nb3 = np.zeros((nv, 3)); ws3 = np.zeros(nv)
    for a_, b_ in ((0, 1), (1, 2), (2, 0)):
        for p_, q_ in ((a_, b_), (b_, a_)): np.add.at(nb3, Fv[:, p_], vc[Fv[:, q_]] * hv[Fv[:, q_], None]); np.add.at(ws3, Fv[:, p_], hv[Fv[:, q_]] * 1.0)
    new = np.where(ws3[:, None] > 0, nb3 / np.maximum(ws3, 1e-9)[:, None], vc); vc = np.where((vn > 0)[:, None], vc, new); hv = hv | (ws3 > 0)
flow = (vc[pv][cors] * bary[..., None]).sum(2).astype(np.float32); FLOW = flow
mean = float(L[got].mean()); FLAT = .8; mixw = np.clip((w - .04) / .22, 0, 1)[..., None] * got[..., None]; face = face * mixw + FLOW * (1 - mixw); face = face * ((mean / np.maximum(low, .05)) ** FLAT)[..., None]
neckband = got & (y > 1.49) & (y < 1.63) & (np.abs(x) < .07) & (z > .05); base = np.median(face[neckband], 0) * .97
if NAME: first = np.load('/home/claude/kit/build/skin.npz')['base']; face = face * (first / base)[None, None]; base = first
print('skin at the neck', (base * 255).round(0), 'mean light of the face', round(mean, 3))
# ---- the rest of the skin: the neck's colour, the grain of the forehead laid over it like tiles, and what a body has here and there
y0, y1, x0, x1 = int(.062 * T), int(.118 * T), int(.185 * T), int(.315 * T); patch = face[y0:y1, x0:x1]; grain = patch / np.maximum(cv2.GaussianBlur(patch, (0, 0), 9), 1e-3); grain = np.clip(grain, .8, 1.25); gh, gw = grain.shape[:2]
tile = np.vstack([np.hstack([grain, grain[:, ::-1]]), np.hstack([grain[::-1], grain[::-1, ::-1]])]); yy, xx = np.mgrid[0:T, 0:T]; tiled = tile[yy % (2 * gh), xx % (2 * gw)]
rng = np.random.default_rng(7); blot = cv2.GaussianBlur(rng.standard_normal((T, T)).astype(np.float32), (0, 0), 46); blot /= blot.std(); fine = cv2.GaussianBlur(rng.standard_normal((T, T)).astype(np.float32), (0, 0), 7); fine /= fine.std()
face = face * (mixw + (1 - mixw) * tiled); body = base[None, None] * tiled * (1 + .035 * blot + .02 * fine)[..., None]
def tint(mask, mul): global body; body = body * (1 + mask[..., None] * (np.array(mul, np.float32) - 1))
palm = HAND * sm(.15, .6, -nrm[..., 1]); tint(palm, [1.10, 1.00, .98]); sole = FOOT * sm(.3, .8, -nrm[..., 1]); tint(sole, [1.10, 1.00, .97])
for sd in (1, -1):                                              # knees, elbows and knuckles: a little redder and darker
    kn = G[B['LeftLeg']] * [sd, 1, 1]; el = G[B['LeftForeArm']] * [sd, 1, 1]; kk = G[B['LeftFingers']] * [sd, 1, 1]
    tint(np.exp(-((pos - kn) ** 2).sum(2) / .045 ** 2) * sm(0, .5, nrm[..., 2]) * LEG, [.95, .87, .85]); tint(np.exp(-((pos - el) ** 2).sum(2) / .04 ** 2) * sm(0, .5, -nrm[..., 2]) * ARM, [.94, .86, .84]); tint(np.exp(-((pos - kk) ** 2).sum(2) / .028 ** 2) * sm(.2, .7, nrm[..., 1]) * HAND, [.96, .88, .86])
far = np.clip((np.abs(x) - (G[B['LeftTips'], 0] + .012)) / .012, 0, 1); nail = TIPS * far * sm(.45, .8, nrm[..., 1]); tint(nail, [1.08, .97, .96])
# ---- head and body joined below the neck
join = sm(1.392, 1.43, y) * (1 - sm(.1, .5, ARM)); skin = body * (1 - join[..., None]) + face * join[..., None]
# ---- eyebrows and lips, found on the picture: darker than the skin round them, redder than it
eyeY = 1.5618; soft = cv2.GaussianBlur(np.where(on[..., None], face, 0), (0, 0), 24) / np.maximum(cv2.GaussianBlur(on.astype(np.float32), (0, 0), 24), 1e-4)[..., None]
zone = sm(.008, .013, y - eyeY) * (1 - sm(.034, .040, y - eyeY)) * sm(.004, .009, np.abs(x)) * (1 - sm(.056, .064, np.abs(x))) * (z > .06); brow = np.clip((lum(soft) - L * ((mean / np.maximum(low, .05)) ** FLAT)) / .16, 0, 1) * zone * on
mouth = np.load('/home/claude/kit/build/shapes.npz')['MOUTH']; lz = np.exp(-((x / .036) ** 2 + ((y - mouth[1]) / .015) ** 2)) * (z > .09); red = (face[..., 0] - face[..., 1]) / np.maximum(face[..., 0], 1e-3); redS = (soft[..., 0] - soft[..., 1]) / np.maximum(soft[..., 0], 1e-3); lips = np.clip((red - np.median(red[got & (HEAD > .5)]) - .005) / .05, 0, 1) * sm(.25, .6, lz) * on
# ---- the under-clothes: a short-sleeved shirt and trousers to below the knee, of undyed cloth
dip = .034 * np.exp(-(x / .062) ** 2) * (z > -.02); s_t = (1.374 - dip) - y; s_a = .305 - np.abs(x); s_l = y - .435; s = (1 - ARM - LEG) * s_t + ARM * np.minimum(s_a, .05) + LEG * np.minimum(s_l, .05); s = np.where(HEAD > .6, -1, s); s += .0003 * cv2.GaussianBlur(fine, (0, 0), 3)
cloth = sm(-.0012, .0012, s) * on; hem = sm(0, .002, s) * (1 - sm(.007, .009, s)); fold = cv2.GaussianBlur(rng.standard_normal((T, T)).astype(np.float32), (0, 0), 30); fold /= fold.std()
th = rng.standard_normal((T, T)).astype(np.float32); warp = cv2.GaussianBlur(th, (0, 0), sigmaX=.8, sigmaY=13) + cv2.GaussianBlur(th[::-1].copy(), (0, 0), sigmaX=13, sigmaY=.8); warp /= warp.std()
linen = np.array([.83, .80, .72], np.float32)[None, None] * (1 + .018 * fold + .03 * warp)[..., None] * (1 - .16 * hem)[..., None]; shade = 1 - .22 * sm(-.012, 0, s) * (1 - sm(-.0012, .0012, s))      # (and the skin beside a hem lies a little in its shadow)
inner = (~got) & on & (np.hypot(x / .022, (y - mouth[1]) / .006) < 1) & (z > .08) & (HEAD > .5); skin = np.where(inner[..., None], skin * np.array([.30, .16, .15], np.float32), skin)      # (inside the mouth, which no picture shows)
out = skin * shade[..., None] * (1 - cloth[..., None]) + linen * cloth[..., None]; out = spread(out, on)
stats = dict(base=base, mean=np.array([float(skin[..., c][on & (cloth < .5)].mean()) for c in range(3)]))
if NAME:
    hh = int(T * 1080 / 2048); m = np.stack([lips + nail * (cloth < .5), brow, cloth], 2); cv2.imwrite(f'/home/claude/kit/build/skin-{NAME}.png', (np.clip(out, 0, 1)[:hh, :T // 2, ::-1] * 255 + .5).astype(np.uint8)); cv2.imwrite(f'/home/claude/kit/build/mask-{NAME}.png', (np.clip(cv2.resize(m, (T // 2, T // 2), interpolation=cv2.INTER_AREA), 0, 1)[:hh // 2, :T // 4] * 255 + .5).astype(np.uint8)); print('patch written:', NAME); sys.exit()
cv2.imwrite('/home/claude/kit/build/skin.png', (np.clip(out, 0, 1)[..., ::-1] * 255 + .5).astype(np.uint8)); m = np.stack([lips + nail * (cloth < .5), brow, cloth], 2)                                      # (as OpenCV writes it: blue, green, red)
cv2.imwrite('/home/claude/kit/build/mask.png', (np.clip(cv2.resize(m, (T // 2, T // 2), interpolation=cv2.INTER_AREA), 0, 1) * 255 + .5).astype(np.uint8)); np.savez('/home/claude/kit/build/skin.npz', **stats); print('mean skin', (stats['mean'] * 255).round(0), 'cloth share', round(float(cloth[on].mean()), 3))

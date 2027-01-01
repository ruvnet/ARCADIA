# build.py out_dir: writes the kit's three files for the game: cast/kit.js (body, paint, masks), cast/kitshapes.js (tools/kit/shapes.py writes that one), cast/kitwear.js (eyes, hair, clothes)
import sys, io, re, json, gzip, base64, numpy as np, cv2
from PIL import Image
sys.path.insert(0, '/home/claude/kit/tools'); from shape import *; from pack import *; from eyes import *; from raster import raster, spread
OUT = sys.argv[1]; NEUTRAL = np.load('/home/claude/kit/out/neutral.npz')['ident']; b = np.load('/home/claude/kit/build/base.npz'); V, G, Fb, UFb, pv, puv, I0, N, C, W = [b[k_] for k_ in ('V', 'G', 'F', 'UF', 'pv', 'puv', 'I0', 'N', 'C', 'W')]
k = Kit(2, ident=NEUTRAL); skip = set(range(len(V))) - set(pv.tolist()); lists = [I0]
for lod in (3, 4, 6):
    kl = Kit(lod, ident=NEUTRAL); kl.gy, kl.S, kl.cz = k.gy, k.S, k.cz; Vl, _ = kl.made(); lists.append(coarser(V, pv, puv, Vl, kl.L.F, kl.L.UV, kl.L.UF, skip))
rec = record(V[pv], N[pv], puv, W[pv], C[pv], kit=True); PCS = list(np.load('/home/claude/kit/build/wear.npy', allow_pickle=True)); st = np.load('/home/claude/kit/build/skin.npz'); M = np.load('/home/claude/kit/build/shapes.npz')
webp = lambda im, q, **kw: (lambda f: (Image.fromarray(im).save(f, 'WEBP', quality=q, method=6, **kw), f.getvalue())[1])(io.BytesIO())
skin = cv2.imread('/home/claude/kit/build/skin.png')[..., ::-1]; mask = cv2.imread('/home/claude/kit/build/mask.png')[..., ::-1]
# ---- socks: on the mask's blue, where the feet are (the game tells lips, nails and socks apart by where on the sheet they lie)
bk = np.load('/home/claude/kit/build/bake.npz'); T = bk['on'].shape[0]; t = np.maximum(bk['tri'], 0); bary = bk['bary'].astype(np.float32); cors = I0[t]; foot = (W[pv][:, [B[s + n] for s in ('Left', 'Right') for n in ('Foot', 'ToeBase', 'Leg')]].sum(1)[cors] * bary).sum(2); yy = bk['pos'][..., 1]
sock = np.clip((.118 - yy) / .004, 0, 1) * (foot > .5) * bk['on']; sock = cv2.resize(sock.astype(np.float32), (mask.shape[1], mask.shape[0]), interpolation=cv2.INTER_AREA); mask = mask.copy(); mask[..., 2] = np.maximum(mask[..., 2], (sock * 255).astype(np.uint8))
# ---- how armour made to the old wayfarer's measure is carried over to this body: for each joint, where its flesh lies on the one and on the other, and how broad
h = open('/home/claude/game/cast/hero.js').read(); hj = json.loads(re.search(r'export const BODY = (\{.*?),mesh:', h).group(1) + '}'); raw = gzip.decompress(base64.b64decode(re.search(r"mesh:'([^']+)'", h).group(1))); hv = np.frombuffer(raw[:hj['v'] * 32], dtype=[('p', '<i2', 4), ('n', 'i1', 4), ('u', '<u2', 2), ('j', 'u1', 4), ('w', 'u1', 4), ('c', '<i2', 4)])
hi = np.frombuffer(raw[hj['v'] * 32:hj['v'] * 32 + hj['i'][0] * 2], '<u2'); hat, main, cape = hj['parts'][0]; used = np.zeros(hj['v'], bool); used[hi[hat:hat + main]] = True; HP = hv['p'][:, :3] / 32767 * 2.0; HW = np.zeros((hj['v'], 26)); [np.add.at(HW, (np.arange(hj['v']), hv['j'][:, c]), hv['w'][:, c] / 255) for c in range(4)]; HW[~used] = 0; HJ = np.array(hj['joints']).reshape(26, 3)
fit = []
for j in range(26):
    wh = HW[:, j]; wk = W[:, j]; ch = (HP * wh[:, None]).sum(0) / max(wh.sum(), 1e-9) if wh.sum() > .5 else HJ[j]; ck = (V * wk[:, None]).sum(0) / max(wk.sum(), 1e-9); sh = np.sqrt((((HP - ch) ** 2) * wh[:, None]).sum(0) / max(wh.sum(), 1e-9)) if wh.sum() > .5 else np.ones(3); sk = np.sqrt((((V - ck) ** 2) * wk[:, None]).sum(0) / max(wk.sum(), 1e-9))
    a = np.clip(sk / np.maximum(sh, 1e-4), .78, 1.22) if wh.sum() > .5 else np.ones(3)
    if BONES[j] != 'Head': ch, ck, a = HJ[j], G[j], np.ones(3)      # (a shell goes with its joint; only the head, whose shape differs most, is matched by where its flesh lies and how big it is)
    else: a = np.full(3, float(np.clip(a.mean(), .86, 1.0)))
    fit.append([round(float(v), 4) for v in (*ch, *ck, *a)])
print('armour fit, head:', fit[B['Head']], 'chest:', fit[B['Spine']])
hold = lambda f0, sd: [round(float(v), 4) for v in (G[f0] + [0, -.030, 0] + np.array([(-1 if sd == 'Left' else 1) * .012, 0, 0]))]
sole = np.where((W[:, [B[s + n] for s in ('Left', 'Right') for n in ('Foot', 'ToeBase')]].sum(1) > .5) & (V[:, 1] < .012))[0]
head = {'tall': 1.66, 'joints': [round(float(v), 4) for v in G.reshape(-1)], 'grip': [hold(24, 'Right'), hold(22, 'Left')], 'painted': 4, 'kit': {'nv': int(len(V)), 'mean': [round(float(v) * 255, 1) for v in st['mean']], 'marks': {n: M[n].round(4).tolist() for n in ('TIP', 'EYE', 'MOUTH', 'CHIN', 'EAR')}, 'fit': fit, 'parent': PARENT}}
more = gzip.compress(pv.astype('<u2').tobytes() + sole.astype('<u2').tobytes(), 9); head['kit']['sole'] = int(len(sole))
hy = (np.load('/home/claude/kit/build/hairy.npy')[cors] * bary).sum(2); scalp = np.clip((hy + .007) / .011, 0, 1) ** 1.5 * bk['on']; scalp = cv2.GaussianBlur(cv2.resize(scalp.astype(np.float32), (512, 512), interpolation=cv2.INTER_AREA), (0, 0), 1.2); px, py, pz = [bk['pos'][..., c] for c in range(3)]; nyy = bk['nrm'][..., 1]; fz = pz - (G[B['LeftFoot'], 2]); band = lambda c, w: np.clip(1 - np.abs(c) / w, 0, 1) ** .5; fx = np.abs(px) - G[B['LeftToeBase'], 0]
# the cords of the sandals: across the instep, down to the toes, and round the heel
cord = np.maximum.reduce([band(fz - .060, .007) * (nyy > -.2), band(fx + (fz - .06) * .12, .0055) * (fz > .06) * (fz < .150) * (nyy > .2), band(py - .072, .006) * (fz < .03)]) * (foot > .5) * (py < .10) * bk['on']
cord = cv2.GaussianBlur(cv2.resize(cord.astype(np.float32), (512, 512), interpolation=cv2.INTER_AREA), (0, 0), .7); sc3 = np.stack([np.clip(scalp, 0, 1), np.clip(cord * 1.4, 0, 1), np.zeros_like(scalp)], 2); sc3 = (sc3 * 255).astype(np.uint8)
extra = "export const MORE = '" + B64(more) + "';\nexport const MASK = '" + B64(webp(mask, 90)) + "';\nexport const SCALP = '" + B64(webp(sc3, 88)) + "';      // red: where hair grows on the head (the skin there is shaded with the hair's colour); green: the cords of the sandals\n"
size = write(OUT + '/cast/kit.js', "kit: the game's own open character body. Shape and skeleton from Meta's Momentum Human Rig (Apache 2.0: cast/kit-LICENSE.txt, cast/kit-NOTICE.txt), turned into the game's pose and its 26 joints by tools/kit;\n// paint, masks and everything else: ours (MIT, LICENSE-kit.txt). mesh: gzip of 32-byte points, then four lists of 16-bit corners; skin, MASK: WebP; MORE: gzip of which body point each drawn point is, and the points of the soles", head, rec, lists, webp(skin, 86), extra)
print('kit.js: points', len(rec), 'lists', [len(l) for l in lists], 'kB', len(open(OUT + '/cast/kit.js').read()) // 1000)
# ---- what is worn
blob = b''; plist = []; at = 0
for p in PCS:
    n = len(p['pos']); r = record(p['pos'], p['n'], p['uv'], p['W'], p['C'], kit=True); bind = np.zeros(n, dtype=[('a', '<u2'), ('b', '<u2'), ('t', 'u1'), ('own', 'u1'), ('off', '<i2'), ('e', '<i2', 3)]); bind['a'] = p['pts'][:, 0]; bind['b'] = p['pts'][:, 1]; bind['t'] = np.round(p['pts'][:, 2] * 255); bind['own'] = 1 if p['own'] else 0; bind['off'] = np.round(p['off'] * 20000); bind['e'] = np.clip(np.round(p['extra'] * 20000), -32767, 32767)
    idx = p['F'].astype('<u2').reshape(-1); cov = p['cover'].astype('<u2'); blob += r.tobytes() + bind.tobytes() + idx.tobytes() + cov.tobytes(); e = dict(id=p['id'], kind=p['kind'], v=n, i=int(len(idx)), cover=int(len(cov)))
    for key in ('centre', 'radius', 'rim', 'tuck', 'sheet', 'coarse', 'box'):
        if key in p: e[key] = p[key] * 3 if key == 'tuck' else p[key]
    plist.append(e)
# the jacket's own paint map, on the body's sheet: red = cloth, green = its bands (collar, cuffs, hem), blue = the sash
jk = next(p for p in PCS if p['id'] == 'jacket'); x, y, z = [bk['pos'][..., c] for c in range(3)]; sm = lambda a, b_, v: np.clip((v - a) / (b_ - a), 0, 1) ** 2 * (3 - 2 * np.clip((v - a) / (b_ - a), 0, 1)); ax = np.abs(x)
grp = lambda names: (W[pv][:, [B[n] for n in names]].sum(1)[cors] * bary).sum(2); ARM = grp([s + n for s in ('Left', 'Right') for n in ('Arm', 'ForeArm', 'Hand', 'Fingers', 'Tips')]); LEG = grp([s + n for s in ('Left', 'Right') for n in ('UpLeg', 'Leg', 'Foot', 'ToeBase')])
front = sm(-.02, .03, z); s_t = np.minimum.reduce([y - .80, (1.418 - y) * .8, ((1.262 + 2.5 * ax) * front + 1.6 * (1 - front) - y) * .42]); s = (1 - ARM - LEG) * s_t + ARM * np.minimum(.515 - ax, .06) + LEG * (y - .80)
band = (1 - sm(.016, .020, s)) * (s > -.004); sash = (1 - sm(.028, .034, np.abs(y - 1.062))) * (ARM < .3) * (LEG < .6); rng = np.random.default_rng(5); fold = cv2.GaussianBlur(rng.standard_normal((T, T)).astype(np.float32), (0, 0), 22); fold /= fold.std()
sheet = np.stack([np.clip(.78 + .07 * fold, 0, 1), band, sash], 2)
# where the body's sheet has no texel the map takes the nearest paint, flowing out from every edge: left empty there, a dark line shows along each seam of the sheet as soon as the picture is seen small
sheet = spread(sheet, bk['on'] > 0); sheet = cv2.resize(sheet.astype(np.float32), (512, 512), interpolation=cv2.INTER_AREA)
z_ = gzip.compress(blob, 9); open(OUT + '/cast/kitwear.js', 'w').write("// kitwear: what the kit's body wears, cut to its measure by tools/kit/wear.py (ours, MIT): eyeballs, hair, a straw hat, a jacket with a sash, wide trousers, sandals (each has a box: its place on the one sheet of paint they share). For each piece: its points (32 bytes each, as a body's),\n// how each point is tied to the body (14 bytes: two body points, the share between them, whether it keeps its own outward direction, how far off the skin, and a set step: 1/20 mm), its corners, and the body points it hides.\nexport const WEAR = " + json.dumps(dict(pieces=plist), separators=(',', ':'))[:-1] + ",data:'" + B64(z_) + "'};\nexport const SHEETS = { jacket: '" + B64(webp((np.clip(sheet, 0, 1) * 255).astype(np.uint8), 90)) + "' };\n")
print('kitwear.js kB', len(open(OUT + '/cast/kitwear.js').read()) // 1000, [(e['id'], e['v'], e['i'] // 3) for e in plist])
# ---- a second face: its head and neck as a patch over the first sheet, and its eyebrows and lips over the first masks (tools/kit/skin.py soft)
import os
if os.path.exists('/home/claude/kit/build/skin-soft.png'):
    f2 = cv2.imread('/home/claude/kit/build/skin-soft.png')[..., ::-1]; m2 = cv2.imread('/home/claude/kit/build/mask-soft.png')[..., ::-1]; box = [round(f2.shape[1] / skin.shape[1], 6), round(f2.shape[0] / skin.shape[0], 6)]
    open(OUT + '/cast/kitface2.js', 'w').write("// kitface2: a second face for the kit's body (ours, MIT): the paint of head and neck, to lay over the first sheet of cast/kit.js from its top left corner, and the masks that go with it.\n// Painted, like the first, by an image model (Seedream, through Higgsfield) over our own grey picture of the body, shaped softer: an invented face of no real person. BOX: how much of the sheet it covers, across and down.\nexport const BOX = " + json.dumps(box) + ";\nexport const FACE = '" + B64(webp(np.ascontiguousarray(f2), 86)) + "';\nexport const FMASK = '" + B64(webp(np.ascontiguousarray(m2), 90)) + "';\n"); print('kitface2.js kB', len(open(OUT + '/cast/kitface2.js').read()) // 1000, 'box', box)

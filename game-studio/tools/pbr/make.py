"""The library's surfaces, made from their pictures.

  python tools/pbr/make.py <folder of pictures> [id ...] [--to <folder>] [--size 1024] [--dry]

For each id in recipes.json (or only those named): <pictures>/<id>.png goes in (or the one its recipe names as "picture"), and
assets/materials/<id>/ comes out:
  color.jpg    the colour of the surface with the light taken out of it (sRGB)
  normal.jpg   r, g: which way it leans (x right, y up the picture; the third is worked out from them)   b: how high it lies, 0..1
  orm.jpg      r: how open to the sky   g: roughness   b: metal
and the same three with _s at half the size, for phones. manifest.json is told of each (label, group, tile, files, bytes ...).
--dry leaves the manifest alone; --to writes somewhere else (for looking at).

A recipe says how wide the picture is in metres and how it is to be read; everything it leaves out has a default (DEFAULT below).
pbr.py has the steps. Needs numpy and opencv."""
import sys, os, json
import numpy as np
import cv2
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
import pbr as P

ROOT = os.path.abspath(os.path.join(HERE, '..', '..'))
DEFAULT = {
    'picture': '', 'label': '', 'group': 'made', 'feel': 'plain',      # feel: what it weighs and grips like (engine/kit.js MATERIALS)
    'tile': 1.0,                                          # metres across one repeat
    'grain': '',                                          # 'up' or 'across' the picture, where it has a direction
    'run': 'up',                                          # how it lies on a thing: 'up' the right way up (bricks, slates, panelling), 'long' its grain along the longest side (floorboards, brushed metal)
    'lay': 'strewn',                                      # 'laid': bricks, boards, tiles: it must repeat as it is.  'strewn': it may be broken up and turned.  'drawn': broken up, never turned
    'crop': [0, 0, 1, 1], 'even': 0.3, 'evenAt': 0.2, 'join': ['heal', 'heal'], 'least': 0.72,
    'lift': 0.3, 'liftAt': 3.0, 'mean': '', 'meanBy': 1.0,
    'relief': 0.4,                                        # centimetres from its lowest to its highest, as they truly are: the lean is worked out from it, and the light is followed into it (engine/material/parallax.js)
    'by': [0.299, 0.587, 0.114], 'bands': [0.3, 0.6, 0.6, 0.3, 0.0], 'level': 0.0, 'fine': 1.0, 'slope': 0.0, 'slopeAt': 20.0, 'slopeWide': 5.0,
    'joint': None, 'raised': None, 'pebbles': None, 'courses': None, 'waves': None, 'flat': 0.0,
    'alike': None,                                        # { across, down, by }: what so many parts of the picture have in common is their shade (of ridges, of tiles): divided out of the colour
    'shut': 1.0, 'rough': 0.8, 'roughLight': 0.0, 'roughLow': 0.0, 'roughJoint': 0.0, 'metal': 0.0, 'bare': None, 'rust': None,
    'coat': 0.0, 'sheen': 0.0, 'grows': False,          # grows: laid over the ground, grass still comes up through it
    'credit': 'Made with Higgsfield from a written description',
}
rgb = lambda h: np.array([int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)], np.float32)
linear = lambda c: np.where(c <= 0.04045, c / 12.92, ((np.maximum(c, 0) + 0.055) / 1.055) ** 2.4).astype(np.float32)
shown = lambda c: np.where(c <= 0.0031308, c * 12.92, 1.055 * np.maximum(c, 1e-9) ** (1 / 2.4) - 0.055).astype(np.float32)


def unit(b):
    """A band-sum brought to about -1..1, its strays held in softly."""
    return np.tanh(b / (2.2 * b.std() + 1e-6))


def make(picture, R, N=1024):
    R = {**DEFAULT, **R}; a = cv2.imread(picture, cv2.IMREAD_COLOR)
    if a is None: raise SystemExit('no picture ' + picture)
    p = a[..., ::-1].astype(np.float32) / 255; H, W = p.shape[:2]; x0, y0, x1, y1 = R['crop']; p = p[int(y0 * H):int(y1 * H), int(x0 * W):int(x1 * W)]
    K = min(p.shape[:2]) / N; 
    if K > 2.02: p = cv2.resize(p, (int(p.shape[1] * 2 / K), int(p.shape[0] * 2 / K)), interpolation=cv2.INTER_AREA)
    p = P.even(p, R['even'], R['evenAt']); did = []; whole = p.shape[1]
    for axis, how in enumerate(R['join']):
        q = p if axis == 0 else p.transpose(1, 0, 2); q = P.lay_over(q, P.period(q, R['least']), ring=axis == 1) if how == 'cut' else P.heal(q) if how == 'heal' else q; did.append(f"{how} {P.meets(q):.2f}"); p = np.ascontiguousarray(q if axis == 0 else q.transpose(1, 0, 2))
    tall = p.shape[0] / p.shape[1]; kept = p.shape[1] / whole; p = np.clip(cv2.resize(p, (N, N), interpolation=cv2.INTER_AREA), 0, 1); k = N / 512; tile = R['tile'] * (x1 - x0) * kept      # (what is cut away across makes a repeat narrower)

    # ---- how high
    v = p @ np.asarray(R['by'], np.float32); h = R['fine'] * unit(P.bands(v, R['bands'], R['level']))
    if R['slope']: h = h * (1 - R['slope']) + R['slope'] * unit(P.climb(P.blur(v, 1.0 * k), R['slopeAt'], R['slopeWide']))
    J = None; M = None
    if R['joint']:
        j = {'below': 0, 'soft': 0.05, 'local': 0, 'px': 0.8, 'grow': 0, 'deep': 3.0, 'round': 0, 'fill': 0.5, **R['joint']}
        J = P.told(p, j.get('by', R['by']), j['below'], j['soft'], j['local'], j['px'], j['grow'])
        if j.get('and'): q = {'below': 0, 'soft': 0.05, 'local': 0, 'px': 0.8, 'grow': 0, **j['and']}; J = J * P.told(p, q['by'], q['below'], q['soft'], q['local'], q['px'], q['grow'])
        if j.get('line'):      # only what is long and straight, up or across: a gap between boards, not a knot
            r = int(j['line'] * k); H1, W1 = J.shape; q = cv2.copyMakeBorder(np.maximum(J, 0), r, r, r, r, cv2.BORDER_WRAP); q = P.blur(q, 0.6 * k); J = J * P.smooth(0.25, 0.6, P.blur(P.most(np.maximum(*[cv2.morphologyEx(q, cv2.MORPH_OPEN, np.ones(e, np.uint8))[r:r + H1, r:r + W1] for e in ((r, 1), (1, r))]), int(1.5 * k), cv2.dilate), 0.5 * k))
        if j.get('clean'): r = int(j['clean'] * k + 0.5); J = P.blur(P.most(P.most(J, r, cv2.erode, True), r, cv2.dilate, True), 0.6 * k)
        if j.get('close'): r = int(j['close'] * k + 0.5); J = P.blur(P.most(P.most(J, r, cv2.dilate, True), r, cv2.erode, True), 0.6 * k)
        top = P.dome(P.far(J, j['round'])) if j['round'] else 1 - J
        h = h * (1 - J * (1 - j['fill'])) + j['deep'] * (top * (1 - J) - 1)
    if R['raised']:
        j = {'below': 0, 'soft': 0.05, 'local': 0, 'px': 2.0, 'grow': 0, 'up': 2.0, 'round': 14, **R['raised']}; M = 1 - P.told(p, j['by'], j['below'], j['soft'], j['local'], j['px'], j['grow'])
        if j.get('close'): r = int(j['close'] * k + 0.5); M = P.blur(P.most(P.most(M, r, cv2.dilate, True), r, cv2.erode, True), 0.6 * k)
        if j.get('clean'): r = int(j['clean'] * k + 0.5); M = P.blur(P.most(P.most(M, r, cv2.erode, True), r, cv2.dilate, True), 0.6 * k)
        h = h + j['up'] * M * (0.45 + 0.55 * P.dome(P.far(1 - M, j['round'])))
    if R['pebbles']:      # smooth patches that stand out of what is gritty: told by how quiet they are inside
        j = {'quiet': 0.55, 'soft': 0.2, 'px': 3.0, 'clean': 2, 'loud': 1.0, 'grit': '#4f4740', 'off': 0.2, 'up': 3.0, 'round': 10, 'fine': 1.2, **R['pebbles']}; g = v - P.blur(v, j['fine'] * k); s = np.sqrt(P.blur(g * g, j['px'] * k)); s = s / np.median(s)
        off = np.sqrt(((P.blur(p, 1.8 * k) - rgb(j['grit'])) ** 2).sum(2)) if not j.get('by') else np.abs(P.blur(p @ np.asarray(j['by'], np.float32), 1.8 * k) - rgb(j['grit']) @ np.asarray(j['by'], np.float32)); near = np.maximum(1 - P.smooth(j['quiet'] - j['soft'], j['quiet'] + j['soft'], s), P.smooth(j['off'], j['off'] + 0.06, off))
        core = P.most(near, int(j['clean'] * k), cv2.erode, True) > 0.5; grit = P.most(((s > j['loud']) & (off < j['off'] * 0.75)).astype(np.float32), int(1.0 * k), cv2.erode, True) > 0.5
        if j.get('whole'):      # what is a stone as a whole is one, whatever its pixels say; and the shadow where two touch is never a stone, however blue it is
            whole, rim = patches(v, s, off < j['off'], j, k); near = lambda m, r: P.most(m.astype(np.float32), int(r * k), cv2.dilate, True) > 0.5; about = near(whole, 2.5); core, grit = whole | (core & ~about & ~near(rim, 1)), grit & ~about
        if j.get('whole'): M, up = pebbles(outlines(p, core, grit, 60 * k, P.blur(v, 0.7 * k), j.get('weak', 0.05)), 60 * k, j['round'] * k, k)
        else: M = P.blur((outlines(p, core, grit, 40 * k)[int(40 * k):int(40 * k) + N, int(40 * k):int(40 * k) + N] > 1).astype(np.float32), 0.7 * k); up = P.dome(P.far(1 - M, j['round']))
        h = h * (1 - 0.6 * M) + j['up'] * up * M
    if R['courses']:      # rows that overlap the one below, as slates do: each is highest at its lower edge, which is the darkest line near where it should be
        j = {'n': 8, 'at': 0.0, 'reach': 0.12, 'step': 2.0, 'loose': 0, **R['courses']}; n = j['n']; pitch = N / n; dark = P.blur(v, 1.2 * k); reach = int(j['reach'] * pitch); saw = np.zeros((N, N), np.float32); yy = np.arange(N, dtype=np.float32)[:, None]; lines = []
        for i in range(n):
            c = (i + j['at']) * pitch; rows = (np.arange(int(c) - reach, int(c) + reach + 1)) % N; cost = dark[rows].T.astype(np.float64); cost = cost - cost.min(1, keepdims=True); lines.append((P.path(cost + 1e-4, ring=True) if not j['loose'] else steady(P.blur(cost.astype(np.float32), 1.0 * k).argmin(1), int(4 * k))).astype(np.float32) + int(c) - reach)
        for i in range(n):
            a0 = lines[i][None, :]; a1 = lines[(i + 1) % n][None, :] + (N if i == n - 1 else 0)
            for off in (-N, 0, N): t = (yy + off - a0) / np.maximum(1, a1 - a0); saw = np.where((t >= 0) & (t < 1), t, saw)
        h = h + j['step'] * saw
        if j.get('section'):      # a wavy tile's lower edge, seen from a little below, draws its own section: what all `across` of them share is that, high where the edge runs high
            cut = np.mean([l - l.mean() for l in lines], 0); m = j['across']; one = np.interp((np.arange(m * 64) + 0.5) / 64 * N / m, np.arange(N) + 0.5, cut, period=N).reshape(m, 64).mean(0); one = (one - one.min()) / max(1e-6, one.max() - one.min()); turn = np.interp((np.arange(N) + 0.5) / N * m, (np.arange(64) + 0.5) / 64, one, period=1)
            h = h + j['section'] * (1 - turn.astype(np.float32))[None, :]
    if R['waves']: j = {'n': 10, 'at': 0.0, 'step': 2.0, **R['waves']}; h = h + j['step'] * (0.5 + 0.5 * np.cos(2 * np.pi * j['n'] * ((np.arange(N, dtype=np.float32) + 0.5) / N - j['at'])))[None, :]      # ridges up the picture, as rolled iron has: n of them, the first with its crest at `at` (0..1)
    raw = h; h = P.settle(h); 
    if R['flat']: h = h * (1 - R['flat']) + 0.5 * R['flat']
    n = P.lean(h, R['relief'] / 100, tile, tall); ao = P.shut(h, R['relief'] / 100, tile, R['shut'])

    # ---- its colour, without the light
    c = P.lift(p, R['lift'], R['liftAt'])
    if R['alike']: j = {'across': 1, 'down': 1, 'by': 0.8, **R['alike']}; c = alike(c, j['across'], j['down'], j['by'])
    if R['mean']: L = linear(c); want = linear(rgb(R['mean'])); g = (want / np.maximum(L.mean((0, 1)), 1e-4)) ** R['meanBy']; c = shown(np.clip(L * g, 0, 1))

    # ---- how rough, and what is metal
    light = unit(P.bands(P.luma(p), [0.2, 0.7, 1.0, 1.0, 0.6])); rough = R['rough'] + R['roughLight'] * light + R['roughLow'] * (0.5 - h) * 2 + (R['roughJoint'] * J if J is not None else 0); metal = np.full((N, N), float(R['metal']), np.float32)
    if R['bare']:      # where the metal shows through
        j = {'soft': 0.05, 'local': 0, 'px': 0.7, 'grow': 0, 'rough': 0.45, 'metal': 1.0, 'mean': '', **R['bare']}; B = P.told(p, j['by'], j['below'], j['soft'], j['local'], j['px'], j['grow'])
        if j.get('and'): q = {'soft': 0.05, 'local': 0, 'px': 0.7, 'grow': 0, **j['and']}; B = B * P.told(p, q['by'], q['below'], q['soft'], q['local'], q['px'], q['grow'])
        metal = metal * (1 - B) + j['metal'] * B; rough = rough * (1 - B) + (j['rough'] + 0.08 * light) * B
        if j['mean']: L = linear(c); inside = (L * B[..., None]).sum((0, 1)) / max(1, B.sum()); g = linear(rgb(j['mean'])) / np.maximum(inside, 1e-3); c = shown(np.clip(L * (1 + (g - 1) * B[..., None]), 0, 1))
    if R['rust']: j = {'soft': 0.05, 'local': 0, 'px': 1.0, 'grow': 0, 'rough': 0.92, **R['rust']}; B = P.told(p, j['by'], j['below'], j['soft'], j['local'], j['px'], j['grow']); rough = rough * (1 - B) + j['rough'] * B; metal = metal * (1 - B)
    rough = np.clip(rough, 0.04, 1)
    return {'color': c, 'normal': np.dstack([n[..., 0] * 0.5 + 0.5, n[..., 1] * 0.5 + 0.5, h]), 'orm': np.dstack([ao, rough, np.clip(metal, 0, 1)]), 'tile': tile, 'tall': tall, 'did': did, 'n': n, 'h': h, 'J': J, 'M': M, 'R': R}


def patches(v, s, like, j, k):
    """Stones told as wholes: the dark line round each cuts the picture into patches, and a patch is a stone if it is full (it fills the shape a string
    pulled round it would have), or nearly so and quiet inside or not of the grit's hue. What lies between stones is crooked. -> (in stones, on a dark line)"""
    q = {'dark': 0.035, 'local': 12, 'px': 0.7, 'full': 0.9, 'small': 9, **(j['whole'] if isinstance(j['whole'], dict) else {})}; H, W = v.shape; b = P.blur(v, q['px'] * k); rim = b - P.blur(b, q['local'] * k) < -q['dark']
    w = int(40 * k); wrap = lambda a: cv2.copyMakeBorder(a.astype(np.uint8), w, w, w, w, cv2.BORDER_WRAP); free = cv2.morphologyEx(cv2.erode(wrap(~rim), np.ones((3, 3), np.uint8)), cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * int(1.5 * k) + 1,) * 2))
    n, tags, st, _ = cv2.connectedComponentsWithStats(free, connectivity=4); S, K = cv2.copyMakeBorder(s, w, w, w, w, cv2.BORDER_WRAP), wrap(like); stone = np.zeros(free.shape, bool)
    for i in range(1, n):
        x, y, a, c, area = st[i]
        if area < (q['small'] * k) ** 2 * 0.5: continue
        at = np.s_[y:y + c, x:x + a]; inside = tags[at] == i; hull = cv2.convexHull(np.vstack(cv2.findContours(inside.astype(np.uint8), cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)[0])); full = area / max(1.0, cv2.contourArea(hull))
        if full > q['full'] or (full > q['full'] - 0.12 and (np.median(S[at][inside]) < j['quiet'] or K[at][inside].mean() < 0.35)): stone[at][inside] = True
    return cv2.erode(stone.astype(np.uint8), np.ones((3, 3), np.uint8), iterations=int(k))[w:w + H, w:w + W] > 0, rim


def outlines(p, core, grit, pad, v=None, weak=0):
    """Where each pebble ends: its middle is known (core), and so is some of what lies between (grit); each spreads until they meet at an edge in the picture.
    -> the picture with `pad` more of itself all round, each pebble by its own number from 2 on, and what is none 1 or less.
    weak: two that met where no line runs that is darker than both of them by so much are one stone after all, begun in two places."""
    H, W = core.shape; w = int(pad); wrap = lambda a: cv2.copyMakeBorder(a, w, w, w, w, cv2.BORDER_WRAP); n, tags = cv2.connectedComponents(wrap(core.astype(np.uint8)), connectivity=4); tags = tags.astype(np.int32); tags[tags > 0] += 1; tags[wrap((grit & ~core).astype(np.uint8)) > 0] = 1
    q = cv2.watershed(np.ascontiguousarray(wrap((np.clip(P.blur(p, 0.8 * W / 1024), 0, 1) * 255).astype(np.uint8))), tags)
    if v is None or not weak: return q
    e = np.ones((3, 3), np.uint8); f = q.astype(np.float32); hi = cv2.dilate(np.where(q > 1, f, 0), e); lo = -cv2.dilate(-np.where(q > 1, f, 1e6), e); at = np.nonzero((q == -1) & (hi > lo) & (lo > 1)); a, b = lo[at].astype(int), hi[at].astype(int)
    lum = wrap(v); own = np.bincount(np.maximum(q, 0).ravel(), lum.ravel(), n + 2) / np.maximum(1, np.bincount(np.maximum(q, 0).ravel(), minlength=n + 2)); line = -cv2.dilate(-lum, np.ones((5, 5), np.uint8))
    _, pair = np.unique(a * (n + 2) + b, return_inverse=True); pair = pair.ravel(); one = np.minimum(own[a], own[b]) - (np.bincount(pair, line[at]) / np.maximum(1, np.bincount(pair)))[pair] < weak
    name = np.arange(n + 2)
    def root(i):
        while name[i] != i: i = name[i]
        return i
    for x, y in {(x, y) for x, y in zip(a[one], b[one])}: name[root(y)] = root(x)
    name = np.array([root(i) for i in range(n + 2)]); q[at[0][one], at[1][one]] = a[one]; return np.where(q > 1, name[np.maximum(q, 0)], q)


def pebbles(q, pad, full, k):
    """Each pebble made round by itself: the ellipsoid that fills its outline as nearly as may be, the outline without its raggedness. full: from this half-width
    on one stands as high as any, in pixels. -> (where there are pebbles, how high they stand), of the picture without what was laid round it"""
    w = int(pad); H, W = q.shape; M = np.zeros((H, W), np.float32); up = np.zeros((H, W), np.float32); g = int(4 * k)
    ys, xs = np.nonzero(q > 1); t = q[ys, xs]; order = np.argsort(t, kind='stable'); ys, xs, t = ys[order], xs[order], t[order]; cuts = np.nonzero(np.diff(t))[0] + 1
    for y, x in zip(np.split(ys, cuts), np.split(xs, cuts)):
        if len(y) < 40: continue
        y0, x0 = y.min() - g, x.min() - g; m = np.zeros((y.max() - y0 + g + 1, x.max() - x0 + g + 1), np.float32); m[y - y0, x - x0] = 1; m = P.smooth(0.35, 0.65, P.blur(m, 1.6 * k, wrap=False)); cy, cx = y.mean(), x.mean(); C = np.cov(np.stack([x, y])) * 4 + np.eye(2) * 0.5; I = np.linalg.inv(C)
        gy, gx = np.mgrid[y0:y0 + m.shape[0], x0:x0 + m.shape[1]].astype(np.float32); gy -= cy; gx -= cx; r2 = I[0, 0] * gx * gx + 2 * I[0, 1] * gx * gy + I[1, 1] * gy * gy; high = min(1.0, (np.sqrt(np.linalg.eigvalsh(C)[0]) / full) ** 0.5); d = high * np.sqrt(np.clip(1 - 0.9 * r2, 0.03, 1))
        a, b, c, e = max(0, y0), min(H, y0 + m.shape[0]), max(0, x0), min(W, x0 + m.shape[1]); s_ = np.s_[a:b, c:e]; o = np.s_[a - y0:b - y0, c - x0:e - x0]; over = m[o] * d[o] > M[s_] * up[s_]; up[s_] = np.where(over, d[o], up[s_]); M[s_] = np.maximum(M[s_], m[o])
    return M[w:H - w, w:W - w], up[w:H - w, w:W - w]


def alike(c, across, down, by):
    """The picture divided by what across x down equal parts of it have in common in brightness (by 1: altogether). One stain does not count, one shadow on every ridge does."""
    N = c.shape[0]; L = np.maximum(P.luma(c), 0.004); w, h = max(8, round(N / across)), max(8, round(N / down)) if down > 1 else 1
    x = (np.arange(N) + 0.5) / N * across; y = (np.arange(N) + 0.5) / N * down; ix = ((x % 1) * w).astype(int); iy = ((y % 1) * h).astype(int); key = (iy[:, None] * w + ix[None, :]).ravel(); mean = (np.bincount(key, np.log(L).ravel(), w * h) / np.maximum(1, np.bincount(key, minlength=w * h))).reshape(h, w)
    m = np.exp(mean - mean.mean()).astype(np.float32); m = P.blur(np.tile(m, (1, 3)) if h == 1 else np.tile(m, (3, 3)), 1.0)[:, w:2 * w] if h == 1 else P.blur(np.tile(m, (3, 3)), 1.0)[h:2 * h, w:2 * w]; return np.clip(c / (m[iy][:, ix] ** by)[..., None], 0, 1)


def steady(x, r):
    """Each number of a ring of them replaced by the middle one of those round it."""
    return np.median(np.stack([np.roll(x, i) for i in range(-r, r + 1)]), 0)


def quiet(a, size):
    """Smaller, by the mean of what each new pixel covers."""
    return cv2.resize(a, (size, size), interpolation=cv2.INTER_AREA)


def write(to, name, a, q, fine, most):
    """One JPEG, no larger than `most` bits a pixel: a surface that is all fine detail is kept a little less exactly than a plain one, and nobody sees it."""
    b = np.clip(np.rint(a * 255), 0, 255).astype(np.uint8)[..., ::-1]; f = cv2.IMWRITE_JPEG_SAMPLING_FACTOR_444 if fine else cv2.IMWRITE_JPEG_SAMPLING_FACTOR_420
    while True:
        ok, d = cv2.imencode('.jpg', b, [cv2.IMWRITE_JPEG_QUALITY, q, cv2.IMWRITE_JPEG_OPTIMIZE, 1, cv2.IMWRITE_JPEG_SAMPLING_FACTOR, f])
        if len(d) * 8 <= most * b.shape[0] * b.shape[1] or q <= 66: break
        q -= 3
    d.tofile(os.path.join(to, name)); return len(d)


def save(m, id, to, size):
    """The six files, and what the manifest says of them."""
    d = os.path.join(to, id); os.makedirs(d, exist_ok=True); total = [0, 0]
    for i, (s, end) in enumerate(((size, ''), (size // 2, '_s'))):
        for name, q, fine, most in (('color', 88, False, 2.7), ('normal', 88, True, 3.0), ('orm', 84, m['orm'][..., 2].std() > 0.01, 1.5)):
            a = m[name]
            if s != a.shape[0]:
                if name == 'normal':      # leans are averaged as slopes, so that half the size is half as steep where it should be and not merely blurred
                    xy = m['n'][..., :2] / np.maximum(m['n'][..., 2:], 0.05); xy = quiet(xy, s); z = 1 / np.sqrt(1 + (xy ** 2).sum(-1)); a = np.dstack([xy[..., 0] * z * 0.5 + 0.5, xy[..., 1] * z * 0.5 + 0.5, quiet(m['h'], s)])
                else: a = shown(quiet(linear(a), s)) if name == 'color' else quiet(a, s)
            total[i] += write(d, f'{name}{end}.jpg', a, q, fine, most * (1 if s > 600 else 1.15))
    R = m['R']; mean = shown(linear(m['color']).mean((0, 1))); hexed = '#' + ''.join('%02x' % int(np.clip(v, 0, 1) * 255 + 0.5) for v in mean); r3 = lambda v: round(float(v), 3)
    return {'label': R['label'], 'group': R['group'], 'feel': R['feel'], 'tile': r3(m['tile']), 'tall': r3(m['tall']), 'grain': R['grain'], 'run': R['run'], 'lay': R['lay'], 'mean': hexed, 'rough': r3(m['orm'][..., 1].mean()), 'metal': r3(m['orm'][..., 2].mean()), 'relief': R['relief'], 'face': r3(np.quantile(m['h'][::2, ::2], 0.75)),      # (face: the height, 0..1, that lies level with the face of what wears it: three quarters of it are no higher, so a brick's front, a cobble's crown)
            **({'coat': R['coat']} if R['coat'] else {}), **({'sheen': R['sheen']} if R['sheen'] else {}), **({'grows': True} if R['grows'] else {}), 'dir': f'assets/materials/{id}/', 'files': ['color.jpg', 'normal.jpg', 'orm.jpg'], 'small': ['color_s.jpg', 'normal_s.jpg', 'orm_s.jpg'], 'bytes': total, 'credit': R['credit'], 'thumb': f'assets/thumb/material_{id}.jpg'}


if __name__ == '__main__':
    args = sys.argv[1:]; opt = {}; rest = []
    while args:
        a = args.pop(0)
        if a in ('--to', '--size'): opt[a[2:]] = args.pop(0)
        elif a == '--dry': opt['dry'] = True
        else: rest.append(a)
    if not rest: raise SystemExit(__doc__)
    recipes = json.load(open(os.path.join(HERE, 'recipes.json'))); recipes.pop('//', None); ids = rest[1:] or list(recipes); to = opt.get('to') or os.path.join(ROOT, 'assets', 'materials'); size = int(opt.get('size', 1024)); told = {}
    for id in ids:
        m = make(os.path.join(rest[0], recipes[id].get('picture', id) + '.png'), recipes[id], size); told[id] = save(m, id, to, size); t = told[id]
        slope = np.degrees(np.arccos(np.clip(m['n'][..., 2], 0, 1))); print(f"{id:15s} {' / '.join(m['did'])}  tall {m['tall']:.3f}  lean mean {slope.mean():4.1f} most {np.quantile(slope, .995):4.1f} deg  open {m['orm'][..., 0].mean():.2f}  rough {t['rough']:.2f}  metal {t['metal']:.2f}  {t['mean']}  {t['bytes'][0] / 1024:.0f} + {t['bytes'][1] / 1024:.0f} KB", flush=True)
    if not opt.get('dry') and not opt.get('to'):
        import manifest; manifest.tell(os.path.join(ROOT, 'assets', 'manifest.json'), told, list(recipes))
